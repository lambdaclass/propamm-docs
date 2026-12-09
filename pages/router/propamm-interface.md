# PropAMM interface rationale

A venue implements `IPropAMM` so the router can discover its pairs, request
a quote, and execute a swap. Direct callers use the same interface.

## Swap results and deadlines

`swap` accepts a Unix timestamp deadline and returns the amount of output
delivered to the recipient. A venue can enforce the deadline for direct
callers. The router checks the deadline itself and verifies delivery from
the change in the recipient's balance.

Each venue emits this event after a successful swap.

```solidity
event Swapped(
    address indexed sender,
    address indexed tokenIn,
    address indexed tokenOut,
    uint256 amountIn,
    uint256 amountOut,
    address recipient
);
```

Indexers can use the venue event for trades that bypass the router. The router
emits its own swap event with the executing venue.

## Pair discovery

- `getPairs()` lists supported token addresses. Resolve symbols off-chain so
  clients can refresh token metadata independently.
- `isActive(tokenIn, tokenOut)` tells the router whether to consider the pair
  in the current block. A venue can track trading and oracle-update status
  separately. Only swap availability matters to the router.
- Activity can depend on current chain state. Check it at quote time.
  A listing event alone could miss a change in availability.

## Caller identity

`quote` and `swap` omit a caller-supplied sender argument. A venue can use
`msg.sender` for the immediate caller. An address passed as an argument
would require a separate trust check.
