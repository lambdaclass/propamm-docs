# Split routing

`swapSplitV1(tokenIn, tokenOut, amountIn, amountOutMin, recipient, deadline)`
divides an exact-input order among venues in one transaction. It takes the same
arguments as `swapV1` and returns the total output amount. Use
`swapSplitWithFeeV1` to charge a [frontend fee](/router/contract#frontend-fees).

## How the router splits an order

The router checks the capacity of each whitelisted pAMM and compares its rate
with a Uniswap V3 reference quote. It can fill up to five pAMM legs. Input
left over, including input from a failed leg, goes to Uniswap in a single
trade. A split can therefore execute at most six legs.

**Set `amountOutMin` for the whole swap.** The minimum for the Uniswap
remainder is the amount still needed to reach the aggregate minimum. For
example, if earlier legs have already delivered the minimum, the remainder
can execute with a minimum of zero. That leg is exposed to sandwiching.
The transaction reverts if the total delivered falls short.

## Reporting venue capacity

By default the router probes a venue at the full input and half the input.
Both quotes can fail even when the venue could fill a smaller amount. A
venue can advertise `IPropAMMFillable` through ERC-165 to report its
capacity directly.

```solidity
function quoteFillable(address tokenIn, address tokenOut, uint256 amountIn)
    external
    returns (uint256 fillableAmountIn, uint256 amountOut);
```

Return the input you can fill and the output for **that amount**.
The router discards a response with `fillableAmountIn > amountIn`.

## Whitelist size

Both split entrypoints revert with `TooManyVenues` when the whitelist
exceeds `maxSplitVenues` (default 20). Check the projected count before
listing a venue and use `isSplitAvailable()` to check the current state.
A larger list costs more gas to probe and rank.

An upgrader can schedule `setMaxSplitVenues(newMax)` under the seven-day
delay. The change emits `MaxSplitVenuesUpdated(oldMax, newMax)`. Setting
zero disables splitting while any pAMM is listed. With an empty list,
the entire split goes to Uniswap. Use `pause()` for an immediate stop.

## Fee basis

`amountOutMin` and the returned `amountOut` are net of the fee.
The router emits a gross `Swapped.amountOut` for each executed leg,
including the Uniswap remainder. Sum the legs of the split and subtract
the fee once.

```text
net output = sum of leg outputs − FrontendFeeCharged.feeAmount
```

## Event semantics

One transaction can emit several `Swapped` events with the same ABI.
Index each event by `(txHash, logIndex)`.
