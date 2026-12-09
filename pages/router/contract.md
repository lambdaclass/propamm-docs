# Contract reference

## Deployed contracts

Ethereum mainnet router proxy: `0x4ddf368080cd7946db5b459ad591c350158175e1`.
Pass a venue's address when quoting or swapping through it. Read
`fallbackSwapRouter()` for the configured Uniswap V3 address.

| Venue | Mainnet address |
|---|---|
| Bebop | `0xB09AAA8933626d7E4C48D65dAd2D77021CFBCA9a` |
| Fermi | `0xf6d5b2fefec7b420d9990b95790adfd3d4c4f977` |
| Kipseli | `0x71e790dd841c8a9061487cb3e78c288e75ce0b3d` |
| Tempest | `0x00000003f1ec2379e79F58E12EC6C4F51Ee92149` |
| TaurusFi | `0x20861433D9119B866EEB398cb1ad46652A3cF953` |
| Metric | `0x99Ab7c1C5eab47801F7937075998527a550fbA8a` |
| El Zorro | `0xCF211B4dD0D2be5C173Ea57Bcf938FC61d1d3bd3` |
| Stelaxis | `0x77047Af6CD8f7f84d96A020a2833d24916b75FDE` |
| Goliath | `0x4367985A63063fc970b009c6E599e9225181f551` |
| Kaliber | `0xb8D4E06E3038B07B4376ba3020EABCE69F673463` |
| Wilbrr | `0x6E27bB694393840e253262361B79187d4899e9CF` |
| Jolt | `0xc72F21E158B62658fdCb745D786A43A205030f3c` |
| Uniswap V3 (SwapRouter02 at deployment) | `0x68b3465833fb72a70ecdf485e0e4c7bd8665fc45` |

## Entrypoints

### Swaps

The common arguments, in order, are `tokenIn, tokenOut, amountIn,
amountOutMin, recipient, deadline`. Single-venue fills return
`(amountOut, executedVenue)`, including the Uniswap router address when
the fallback fills. The router checks the deadline and enforces the minimum
against the recipient's balance change. Swaps revert while paused.

| Call | How it selects venues |
|---|---|
| `swapV1(...)` | Tries the best quoted pAMM. Goes to Uniswap V3 if none meets the minimum or the chosen venue fails to deliver it. |
| `swapViaVenueV1(venue, ...)` | Tries one listed venue, with Uniswap as fallback. Pass SwapRouter02 to go directly to Uniswap. An unknown address reverts with `UnknownVenue`. |
| `swapViaSelectedVenuesV1(venues, ...)` | Compares only the supplied venues. Include SwapRouter02 to compare its price. The execution fallback still applies if no listed venue can fill at the minimum. |
| `swapSplitV1(...)` | Divides the input across venues and returns only the aggregate `amountOut`. [Split routing](/router/split-routing) |

### Quotes

The common arguments are `tokenIn, tokenOut, amountIn`. Each call returns
the output amount and venue address. Run quotes through `eth_call`. They
remain callable while swaps are paused.

| Call | What it returns |
|---|---|
| `quoteV1(...)` | Best quote across the whitelist and Uniswap V3. Reverts with `NoQuotesAvailable` if none produces a positive quote. |
| `quoteVenueV1(venue, ...)` | Quote from one venue. An unknown address reverts with `UnknownVenue`. A venue revert propagates to the caller. |
| `quoteSelectedVenuesV1(venues, ...)` | Best quote from the list, skipping reverting or unknown venues. Reverts with `NoQuotesAvailable` if none can be priced. |

[Solidity interface and signatures](https://github.com/lambdaclass/propamm-router-contracts/blob/main/src/interfaces/IPropAMMRouter.sol)

## Fallback fees and venue listings

Uniswap quotes and swaps use `resolvedFee(tokenIn, tokenOut)`. This is the
pair's override, or the global `fallbackFee` if there is none. A fresh
deployment sets the global tier to 3000 (0.30%), USDT/USDC to 100, and
USDT/WETH and USDC/WETH to 500.

An upgrader can set the default with `setFallbackFee`. Use
`setPairFee(tokenA, tokenB, fee)` or `setPairFees(tokenA[], tokenB[], fee[])`
for overrides. Token order is interchangeable. Zero clears an override.
`getPairFee(tokenA, tokenB)` returns the raw override.

The initializer leaves the venue list empty. A listing-role holder must
call `addVenue` for each pAMM. Until then, only the fallback can fill.
Upgrading a proxy preserves its existing configuration. [Deployment](/router/deployment)
· [Upgrade configuration](/router/operations)

## Kipseli quote caveat

Kipseli prices a trade by simulating a swap that transfers input from the
router. Its simulation returns the result through a revert. Give the router
a sufficient input-token balance in the call's state overrides. Otherwise
Kipseli can fail a direct quote or be skipped during a venue comparison.
Uniswap QuoterV2 also uses swap simulation. [State override example](/router/state-overrides)

## Frontend fees

Each swap has a variant that takes `fee` as its last argument:
`swapWithFeeV1`, `swapViaVenueWithFeeV1`, `swapViaSelectedVenuesWithFeeV1`,
and `swapSplitWithFeeV1`. The `FrontendFee` struct contains a `uint16 bps`
capped at `MAX_FEE_BPS` (100 basis points = 1%) and a nonzero `address recipient`.
The fee recipient is paid in the output token.

Quotes are gross. On a swap, `amountOutMin` and the returned `amountOut`
are net of the fee. The router emits `FrontendFeeCharged` when it takes a
nonzero fee. A single-venue `Swapped` event reports net output. Split swaps
report gross amounts per leg. [Split fee accounting](/router/split-routing#fee-basis)
