# What is a PropAMM?

A proprietary automated market maker (PropAMM or pAMM) is an on-chain pool
whose prices a market maker sets. The maker signs price updates and sends
them to a block builder. Anyone can swap against the pool at its published
price, including a router or solver executing a larger trade.

## Why the order matters

The market can move between Ethereum blocks. If a pool still quotes
3,000 USDC per ETH after ETH rises elsewhere, traders can buy ETH from the
pool at the old price. The maker bears the difference. A trader comparing
venues also needs to know which price the pool will offer when the swap lands.

## How pAMMs work on Ethereum

A participating builder can order the maker's latest eligible update before a
swap in the same block. This sequencing, sometimes called application-controlled
execution (ACE), works as follows.

1. The maker streams updates for a target block. A newer update replaces the
   previous one.
2. The builder checks which swaps may use the update. A maker can set a
   freshness buffer based on when the builder received the swap and the update.
3. If a taker submits several routes, the builder compares them against the
   available state and checks again when a price changes.
4. The builder places the selected update before the swap. With conditional
   inclusion, the update lands only if a trade uses it.

[Makers](/propamms/makers) covers replacement, cancellation, and freshness.
[Takers](/propamms/takers) covers route selection and how to simulate a trade
with the maker's latest price.
