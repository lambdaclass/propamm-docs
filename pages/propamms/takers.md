# Takers

A taker trades against a maker's pool, directly or through a router. A maker
can update the price between your simulation and execution. You can account
for that change when submitting bundles, simulating a route, or executing a swap.

## Multi-candidate bundle submission

Build a route through constant-function AMMs and variants that replace one
or more hops with pAMMs. Submit the alternatives for the same trade through a
participating builder's bundle endpoint. The builder compares the candidates
against the latest maker quotes and re-evaluates them as updates arrive.

## pAMM state streams

Some makers publish pending prices as Ethereum state overrides. For example,
a stream message can identify the target block, pool, and oracle storage to
use in a simulation.

```json
{
  "blockNumber": 25051224,
  "0x<pamm-address>": {
    "stateOverride": {
      "0x<oracle-address>": {
        "stateDiff": {
          "0x<storage-slot>": "0x<value>"
        }
      }
    }
  }
}
```

Each account override can supply `balance`, `nonce`, `code`, `state`, or
`stateDiff`. Merge overrides by account and storage slot, then pass the
result as the third parameter to `eth_call`. The [worked example](/router/state-overrides)
also sets the block number and timestamp for the quote.

The SDKs apply overrides automatically. Use a WebSocket feed to follow every
update or an RPC snapshot to fetch the latest state on demand. Some feeds
require permission from the maker.

## On-chain routing

An on-chain router chooses the venue inside the swap transaction. If a price
update lands earlier in the block, the router sees it before choosing where
to trade. [PropAMMRouter](/router/) uses this approach for single-hop swaps
and can fall back to Uniswap V3 when a pAMM cannot fill.
