# PropAMMRouter

`PropAMMRouter` executes single-hop swaps on Ethereum. It chooses a venue
inside the transaction, so a maker update earlier in the block can change
where the swap fills.

## Swap execution

By default, `swapV1` asks each whitelisted pAMM how much output it can
deliver for the input. It tries the best pAMM that meets your
`amountOutMin`. If none qualifies, or if that venue reverts or delivers too
little, the router tries Uniswap V3 at the pair's configured fee tier.

The router checks the deadline and measures how much the recipient actually
received. If the swap cannot meet the minimum, it reverts. With a frontend
fee, the minimum applies to the user's output after the fee.

You can also choose one venue, compare a specified list, or split an order
across several venues. For a list, include the Uniswap V3 router address if
you want its quote compared with the others. [Contract entrypoints](/router/contract#entrypoints)
· [Split routing](/router/split-routing)

## Quoting before a swap

`quoteV1` compares both the listed pAMMs and Uniswap V3. Call it with
`eth_call` so venues can simulate swaps. A plain call sees only the last
on-chain update. The SDKs apply the maker's pending state, block number,
and timestamp when available. [Raw RPC example](/router/state-overrides)

To quote and swap in your language, start with the [TypeScript](/typescript/getting-started),
[Rust](/rust/getting-started), or [Python](/python/getting-started) SDK.

## Operations

The access manager controls venue listings, fallback settings, and upgrades.
A guardian can pause swaps immediately. Quotes remain available during a
pause. [Roles and delays](/router/access-manager) · [Pausing and upgrades](/router/operations)
· [Safe multisig procedures](/router/safe-operations)
