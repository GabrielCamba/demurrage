#!/usr/bin/env node
// docs-check — validate the normative documentation set.
//
// Checks:
//   1. Relative Markdown links resolve, and their anchors exist.
//   2. Requirement IDs are well formed, use a registered area, and are unique.
//   3. Every requirement row has an acceptance criterion and a named test.
//   4. Every spec file is listed in the spec index, with the same status.
//   5. No blocking `[NECESITA ACLARACIÓN]` marker remains in an accepted spec.
//
// Zero dependencies. Run from anywhere:
//   node infra/scripts/docs-check.mjs
//
// Exit code 0 means no findings; 1 means at least one finding.

import { execFileSync } from "node:child_process";
import { readFileSync, existsSync, statSync, readdirSync } from "node:fs";
import { dirname, join, resolve, relative, extname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SPECS_DIR = "docs/specs";
const SPEC_INDEX = "docs/specs/README.md";

const findings = [];
const add = (kind, file, line, message) =>
  findings.push({ kind, file, line, message });

// ---------------------------------------------------------------------------
// File discovery — validate exactly what git tracks, so ignored local files
// (agent tooling, build output) never influence the result.
// ---------------------------------------------------------------------------

function listMarkdownFiles() {
  try {
    const out = execFileSync(
      "git",
      ["-C", ROOT, "ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", "*.md"],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
    );
    const files = [...new Set(out.split("\0").filter(Boolean))];
    if (files.length > 0) return files.sort();
  } catch {
    // Not a git checkout: fall through to a directory walk.
  }
  return walk(ROOT, []);
}

const SKIP_DIRS = new Set([
  ".git", "node_modules", ".opencode", "out", "cache", "build", "dist",
  ".next", ".gradle", ".pnpm-store", "coverage",
]);

function walk(dir, acc) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) walk(full, acc);
    } else if (extname(entry.name) === ".md") {
      acc.push(relative(ROOT, full).split("\\").join("/"));
    }
  }
  return acc;
}

// ---------------------------------------------------------------------------
// Markdown scanning helpers
// ---------------------------------------------------------------------------

/** Remove fenced code blocks so their contents never match link or heading rules. */
function stripCodeFences(text) {
  return text.replace(/^(```|~~~)[\s\S]*?^\1/gm, "");
}

const HEADING = /^(#{1,6})\s+(.*?)\s*$/;

/** GitHub-style heading slug. */
function slugify(text) {
  return text
    .replace(/<[^>]+>/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[`*~]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .replace(/\s+/g, "-");
}

/** Set of anchor ids a file exposes, including GitHub's duplicate suffixes. */
function anchorsOf(text) {
  const seen = new Map();
  const anchors = new Set();
  for (const line of stripCodeFences(text).split("\n")) {
    const match = HEADING.exec(line);
    if (!match) continue;
    const base = slugify(match[2]);
    if (!base) continue;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    anchors.add(count === 0 ? base : `${base}-${count}`);
  }
  return anchors;
}

const LINK = /(!?)\[[^\]]*\]\(([^()\s]+)(?:\s+"[^"]*")?\)/g;

function checkLinks(files) {
  for (const file of files) {
    const text = stripCodeFences(readFileSync(join(ROOT, file), "utf8"));
    text.split("\n").forEach((line, index) => {
      for (const match of line.matchAll(LINK)) {
        const target = match[2];
        if (/^(https?:|mailto:|tel:|data:)/i.test(target)) continue;

        const [rawPath, rawAnchor] = target.split("#");
        const anchor = rawAnchor === undefined ? null : decodeURIComponent(rawAnchor);
        const path = rawPath ? decodeURIComponent(rawPath) : "";

        if (path === "") {
          // Same-file anchor.
          if (anchor !== null && !anchorsOf(text).has(anchor)) {
            add("broken-anchor", file, index + 1, `#${anchor}`);
          }
          continue;
        }

        const resolved = resolve(dirname(join(ROOT, file)), path);
        if (!existsSync(resolved)) {
          add("broken-link", file, index + 1, `${target} -> ${relative(ROOT, resolved)}`);
          continue;
        }
        if (anchor === null) continue;

        let targetFile = resolved;
        if (statSync(resolved).isDirectory()) {
          targetFile = join(resolved, "README.md");
          if (!existsSync(targetFile)) continue;
        }
        if (extname(targetFile) !== ".md") continue;

        const targetAnchors = anchorsOf(readFileSync(targetFile, "utf8"));
        if (!targetAnchors.has(anchor)) {
          add("broken-anchor", file, index + 1, `${target} (no anchor #${anchor})`);
        }
      }
    });
  }
}

// ---------------------------------------------------------------------------
// Requirement IDs
// ---------------------------------------------------------------------------

const ID = /\b([A-Z][A-Z0-9]{1,15})-(\d{3})\b/;
const REGISTRY_ROW = /^\|\s*`([A-Z][A-Z0-9]*)`\s*\|/gm;

function registeredAreas() {
  const text = readFileSync(join(ROOT, SPEC_INDEX), "utf8");
  const areas = new Set();
  for (const match of text.matchAll(REGISTRY_ROW)) areas.add(match[1]);
  return areas;
}

/** First-column requirement rows inside a spec: `| AREA-NNN | rule | criterion | test |`. */
const DEFINITION_ROW = /^\|\s*([A-Z][A-Z0-9]{1,15}-\d{3})\s*\|(.*)$/;

function specFiles(files) {
  return files.filter((f) => f.startsWith(`${SPECS_DIR}/`) && f.endsWith("/spec.md"));
}

function parseCells(rest) {
  // `rest` starts right after the ID cell's closing pipe.
  return rest
    .split("|")
    .map((cell) => cell.trim())
    .filter((cell) => cell !== "");
}

function checkRequirements(files) {
  const areas = registeredAreas();
  const seen = new Map();

  for (const file of specFiles(files)) {
    const text = readFileSync(join(ROOT, file), "utf8");
    text.split("\n").forEach((line, index) => {
      const match = DEFINITION_ROW.exec(line);
      if (!match) return;

      const id = match[1];
      const area = id.replace(/-\d{3}$/, "");

      if (!areas.has(area)) {
        add("unknown-area", file, index + 1, `${id} (area ${area} not in registry)`);
      }

      const first = seen.get(id);
      if (first) {
        add("duplicate-id", file, index + 1, `${id} already defined at ${first}`);
      } else {
        seen.set(id, `${file}:${index + 1}`);
      }

      const cells = parseCells(match[2]);
      // cells: [requirement, acceptance criterion, test] — the index column was
      // already removed by the split on the leading pipe.
      if (cells.length < 3 || cells[1] === "" || cells[2] === "") {
        add(
          "missing-column",
          file,
          index + 1,
          `${id} has no acceptance criterion or test`,
        );
      }
    });

    if (/^\*\*Status:\*\*\s*accepted/m.test(text) && text.includes("[NECESITA ACLARACIÓN]")) {
      add("open-marker", file, 1, "accepted spec still contains [NECESITA ACLARACIÓN]");
    }
  }
}

// ---------------------------------------------------------------------------
// Spec index coverage and status agreement
// ---------------------------------------------------------------------------

const INDEX_ROW = /^\|\s*\[`([^`]+)`\]\(\.\/([^)]+)\)\s*\|\s*([a-z]+)\s*\|/gm;

function checkIndex(files) {
  const text = readFileSync(join(ROOT, SPEC_INDEX), "utf8");
  const indexed = new Map();
  for (const match of text.matchAll(INDEX_ROW)) {
    const [, label, path, status] = match;
    const full = `${SPECS_DIR}/${path}`.replace(/\/\.\//g, "/");
    indexed.set(resolve(ROOT, full), { label, status });
  }

  for (const file of specFiles(files)) {
    const entry = indexed.get(resolve(ROOT, file));
    if (!entry) {
      add("unindexed-spec", file, 1, "spec has no row in the spec index");
      continue;
    }
    const status = /^\*\*Status:\*\*\s*([a-z]+)/m.exec(readFileSync(join(ROOT, file), "utf8"));
    if (status && status[1] !== entry.status) {
      add(
        "status-mismatch",
        file,
        1,
        `spec says ${status[1]}, index says ${entry.status}`,
      );
    }
  }
}

// ---------------------------------------------------------------------------
// Run
// ---------------------------------------------------------------------------

const files = listMarkdownFiles();
if (files.length === 0) {
  console.error("docs-check: no markdown files found");
  process.exit(1);
}

checkLinks(files);
checkRequirements(files);
checkIndex(files);

const order = {
  "broken-link": 0,
  "broken-anchor": 1,
  "duplicate-id": 2,
  "unknown-area": 3,
  "missing-column": 4,
  "unindexed-spec": 5,
  "status-mismatch": 6,
  "open-marker": 7,
};
findings.sort(
  (a, b) =>
    (order[a.kind] ?? 99) - (order[b.kind] ?? 99) ||
    a.file.localeCompare(b.file) ||
    a.line - b.line,
);

for (const finding of findings) {
  console.log(`${finding.file}:${finding.line}  ${finding.kind}  ${finding.message}`);
}

const byKind = findings.reduce((acc, f) => {
  acc[f.kind] = (acc[f.kind] ?? 0) + 1;
  return acc;
}, {});

console.log("");
console.log(`docs-check: ${files.length} markdown files, ${specFiles(files).length} specs`);
if (findings.length === 0) {
  console.log("docs-check: OK");
  process.exit(0);
}
console.log(
  `docs-check: ${findings.length} finding(s) — ${Object.entries(byKind)
    .map(([kind, count]) => `${kind}: ${count}`)
    .join(", ")}`,
);
process.exit(1);
