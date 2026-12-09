# PropAMM Factory

A maker runs two components. `PropAMMFactory` deploys the contract that fills
swaps from your vault. A Rust quote updater prices each pair, signs updates,
and sends them to your builders. Both live in
[propamm-factory](https://github.com/lambdaclass/propamm-factory).

| To | Start here |
|---|---|
| Launch a pool and start quoting on mainnet | [Deploy a PropAMM](/factory/production) |
| Manage pools, pairs, and permissions | [Contracts](/factory/contracts) |
| Configure builders and feeds or monitor quotes | [Quote updater](/factory/quote-updater/) |
| Choose a pricing model or implement one | [Pricing models](/factory/pricing/) |
| Quote tokenized stocks or add an issuer | [Tokenized stocks](/factory/pricing/stocks) |

## Mainnet addresses

| Contract | Address |
|---|---|
| `PropAMMFactory` | `0xb5bD6AbeaDc61ea6E9E73ce15B66dE156BB80B8d` |
| Priority update registry | `0xDa7AfEeD021EAFC1c1Af9C362dE477DaD0396B81` |

## PropAMMs using the factory

| PropAMM | Address | Created |
|---|---|---|
| elzorro | [`0x79D282a9e14a9ed1F30F458f9529822448d09B01`](https://etherscan.io/address/0x79D282a9e14a9ed1F30F458f9529822448d09B01) | 2026-12-01 |
| Blazar | [`0xB405eFF42177073Ec145515E67E1ADCA8144C44C`](https://etherscan.io/address/0xB405eFF42177073Ec145515E67E1ADCA8144C44C) | 2026-12-07 |
