# Web 3 revolution

Nowadays, we are attending to the web 3 revolution. People are building software in a smart contract shape for replacing everything that we know to become a program that runs decentralized and that can not be corrupted. That’s amazing. The beauty is that everything can be tracked and everything can be audited by people. They only need some programming knowledge and that’s it. They don’t need to be the best engineer, just a bit of knowledge of how programming works and  everything will be at the tip of their fingers.

One of the greatest faces of this revolution is democracy. With decentralized finance (DeFi) web 3 allows people around the world to participate in borrowing/lending money in open markets, regardless how much money they have. They can also participate in pools in the AMM’s to obtain a fee for providing liquidity for a specific pair. That’s unbelievable a few years ago, when banks and the traditional financial institutions added tons of bureaucracy, requirements and papers to discourage you from earning money from the system.

On the other hand, we have bad news for common people. Bad news is ***we are reproducing a system that proved not to work for everybody. We need to be conscious, we live in a world where people are dying due to hunger. In my opinion if that keeps happening we are failing as a humankind.*** There should be another way of relationships where a single person doesn’t have wealth for solving the hunger problem for the people in a whole continent.

***Accumulation is power. Let’s think about borrowing money from a whale. They’ll be richer because they have more money to lend. And that’s an infinite problem that the current system can’t solve.***

# Demurrage

The answer is rust\! Let’s imagine what we can do if there’s a rusty coin.

Imagine accumulating is worthless because every coin is worth less at approximately 10 % by year. Rust accrues continuously and compounds continuously; the rate is an annual nominal rate, 10% by default, and the community can change it by proposal. A rate change takes effect when the proposal executes and is not retroactive. So, every day your money is worth less. Then, every coin will be circulating, and people who produce goods, and food will have more cash flow availability. 

Let’s think about credits. If you need a credit to produce, in the traditional markets you have to pay a fee depending on how much you are borrowing and when you’ll be able to return that amount. We can infer that it makes sense to lend some tokens at \-5 % a year. 

This kind of coin is not for everybody. People who want to be rich or want to earn their first Million won’t invest in this. So, who is it for? Well, it's mostly for workers. It’s for people who trust their community, for farmers, for breeders, those who make bread, those who transform meat in a meal, those who teach, those who heal people, and for those who produce value to their community. 

These tokens are not for being traded worldwide, they will circulate on a small community network of people in the same town or city where they can create a network of trust. I mean, it doesn't make any sense that a community producing tomatoes in Buenos Aires, Argentina can build a relationship of trust with people fishing and selling fresh fish in Sicilia, Italy. Both communities, Argentinian and Italian can trade but not by using these coins. Each one should have their own rust coin with its own name, circulating supply, and rust rate. In v1, rust accrues to the community treasury; the community decides through proposals how to spend it. 

# Decisions

It’s time to talk about decisions that need to be made by every community. 

* Pick a name and a symbol  
* Rust rate  
* Rust destination (treasury in v1)  
* Decision making way  
* Proposals amount and duration  
* Adding people to the community  
* Circulating supply

### Pick a name and a symbol:

As simple as it sounds. Every community will be different, but they need to be identifiable by themselves in a human readable way. That’s supposed to be the simplest decision, although the name and the symbol won’t be changed and it’ll remain static.

### Rust rate:

Rust rate is the annual nominal rate at which a community token loses value. It is also a way of contributing to the community: the value you produce is returning to the community for being part of it. Rust accrues continuously with continuous compounding; there is no separate settlement period. The default initial rate is 10%, the ceremony may set another non-negative value, and the community may change it by proposal. A rate change takes effect at execution and is not retroactive.

### Rust destination:

In v1, rust has exactly one destination: the community treasury. The treasury is rust-exempt. The community decides through a proposal how treasury funds are used or transferred; that spending decision is separate from rust accrual. Other rust destinations are out of scope for v1.	

### Decision making way:

In order to simplify this the first version will have direct democracy. Every active member of the community will be able to vote for every decision, and the decision will be approved by 50% of active members at the proposal snapshot. It’s a kind of referendum. Here we can introduce different models such as liquid democracy in further versions. 

### Proposals amount and duration:

The community can vote how many proposals can be done in a certain period of time. By default, each active member may create up to 2 proposals in any rolling 7-day window and must wait 24 hours after creating one before creating another. A proposal lives for 7 days by default. These values can be changed by proposal within protocol bounds: 1%–100% approval, 1 hour–30 days duration, 1–20 proposals per member per rolling window, 1 hour–30 days window, and 0–7 days cooldown. Let’s say if nobody votes the proposal there’s no interest in making that decision, so if the proposal doesn’t reach the configured threshold it’ll be discarded and will need to be proposed again for being voted on.  
That percentage is also a variable the community can discuss.

### Adding people to the community:

They need to think about how they will be adding people to the community. First version will be approved by the community. A member of the community will add the proposal of adding someone to that community containing how much value that person adds to it. The proposal will be voted and the person will be approved or disapproved as a new member. 

All community members may add value to the community? Well, it depends on the community, but not necessarily. For example, a community can add a disabled member who can’t work, the community is supporting them.

### Circulating supply:

At this point is where trust and community building is very important. Each member will be able to determine how much value they can add to the community. That value will be approved by the rest of them, and can be put into a referendum where the rest of the community will validate that amount. The total value the community approved will be the circulating supply.

People tend to peg tokens to the local asset or U.S. dollars or something like that. Every community will decide when they’re creating the supply.

## Use case

To start creating a new community there will be a wallet to install on cell phones on different operating systems. (let’s start with android) Once you download the app, you’ll start creating a wallet with 12 words mnemonic and that’s it. At the beginning of the creation process the wallet won’t be associated with any token. It’ll show a 0 balance but there’s nothing you can do with that.

If 3 people do the same process they will be able to scan each other. So every wallet will scan 2 QRs and then a new token will be created And also a DAO will be created by the same factory contract. With that process we can assure all 3 parties are at the same location. Randomly one of them will be selected as a creator. There they’ll have to choose the name, the token symbol, the first rust rate, and all the first decisions made at the very beginning. The other 2 wallets will validate the information added and the factory will create the DAO for decision making processes and the token that represents that community. They also have to consider the amount of value each member will add to the community for creating the first circulating supply of the token, already added to each wallet. That amount is the amount they think they can pay to the community. And the community will trust each other's members.

Every member in the dao can choose to be anonymous or to have an identifier to be found in the dao. That alias will be modeled as a mapping to the address for finding and paying people in a more personalized way. Let’s say it’ll be easier to find “Charlie the butcher” or “Eric the blacksmith” than scanning a QR every time you want to pay someone in the community.

For adding a new member, there will be a proposal (as a regular proposal) by a community member. The proposed person will download the wallet, adding an optional alias, and a mandatory amount that the proposed person will add to the community. If that person reaches 50% of active members at the proposal snapshot, the community automatically will have that new member, and will increase the members in the DAO and the circulating supply will add that person's proposed value.

The DAO will be created for the decision making process in the community. When the community starts, every decision requires 50% of active members at the proposal snapshot. Based on the participation of the people in the community, they can propose to change that percentage within the 1%–100% protocol range.

There will also be a landing page with a dashboard, where people can visualize different graphics and information about the decision making process, the distribution of the tokens and a proposal making form. All the information will be provided to all community members and not members in order to make better decisions. Not only for proposing things, but also for allowing people outside the community to have as much information as they can for deciding entering the community or not.

A person outside of the community is able to download the wallet, and scan another QR code form a member of the community that will allow that person to start trading with people inside the community. That action will not add value to the community (there’s no circulating supply increasing) but will allow outsiders to participate in the transactions. Those people will not be part of the community, so they will not be able to participate in the DAO and the community decision making process.

On each member there will be a selector for the community token to use. A wallet can participate in multiple communities and hold each community's token. The v1 protocol does not swap, bridge, or convert one community's token into another's. Any exchange between community tokens happens outside the protocol and is not enabled or guaranteed by it.

For paying the network fees, each community has a funding pool that holds native gas. Anyone can add native gas to it; community members may sell value to outsiders and add part of the proceeds to the pool, which is consumed by sponsored transactions. The community sets the per-transaction and per-member sponsorship limits and the initial relayer allowlist at creation, and may change them by proposal. A protocol-level genesis gas treasury may seed a new community’s funding pool when the community is created; it is funded by anyone who wants to collaborate with the cause.

What happens when someone is not adding the value that was compromised when entering the community? Well, every member of the community can add a new proposal for changing that member value. If it is approved, the approved value changes and the circulating supply target changes with it. Raising a value mints the difference to the member; lowering it burns the difference, first from the member's balance and then proportionally from all positive balances if the member's balance is insufficient. If the positive balances are also insufficient, all available balances are burned and the remainder is forgiven.

The same proposal process is used to remove a member who is not behaving trustfully or is doing something wrong. Removal burns the member's approved value under the same rule: first from the member's balance, then proportionally from all positive balances, including the treasury. If the positive balances are also insufficient, all available balances are burned and the remainder is forgiven; removal still completes. The community decides whether to exclude the person.   
