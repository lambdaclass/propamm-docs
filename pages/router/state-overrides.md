# Quoting with state overrides

To quote a pending maker price, fetch a snapshot from Titan with
`titan_getPammVenues`. Then send the simulation to your Ethereum node.
The example uses an [Anvil fork of mainnet](/router/deployment) with Kipseli
listed on the router.

Each snapshot entry identifies a maker's quote address, the addresses it
prices, and the block and storage overrides it targets.

```json
{
  "result": {
    "venues": [
      {
        "maker": "Metric",
        "quoteAddress": "0xe844701934d9c6085b292e428f41b911cc0b3872",
        "pricedAddresses": ["0xe844701934d9c6085b292e428f41b911cc0b3872", "0x99ab7c1c5eab47801f7937075998527a550fba8a", "..."],
        "slot": 15445995,
        "blockNumber": 26206948,
        "stateOverride": {}
      }
    ]
  }
}
```

1. Merge the entries' `stateOverride` objects by account and storage slot.
   Titan includes only venues with fresh state. One venue can use several
   quote addresses, and makers can update different slots on the same contract.
2. Pass the merged state as the third argument to `eth_call`. For Kipseli,
   also give the router an input-token balance for the simulated swap.
3. Pass block overrides as the fourth argument. Use the snapshot's block
   number and target slot timestamp (`1606824023 + 12 × slot` on mainnet).

## Quote 1 WETH for USDC

Set `ROUTER` to the proxy on your fork. The final call returns the quoted
USDC amount in atomic units and the address of the venue.

```bash
RPC_URL=http://127.0.0.1:8545
ROUTER=0x...  # proxy address on your fork
WETH=0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2
USDC=0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48

VENUE_ADDR=0x71e790dd841c8a9061487cb3e78c288e75ce0b3d    # Kipseli

# WETH stores balances in storage slot 3 (mapping(address => uint)).
# balanceOf[ROUTER] lives at keccak256(abi.encode(ROUTER, 3)).
WETH_BAL_SLOT=$(cast index address $ROUTER 3)

# 1. Fetch Titan's overrides, merge every maker's entry, and fund the router with
#    10 WETH; then pin the block number and time they target.
TITAN=$(curl -s -X POST https://eu.data.titanbuilder.xyz/data \
    -H "Content-Type: application/json" \
    -d '{"jsonrpc":"2.0","id":1,"method":"titan_getPammVenues","params":[]}')
OVERRIDES=$(echo "$TITAN" | jq -c --arg weth "$WETH" --arg slot "$WETH_BAL_SLOT" '
      reduce .result.venues[].stateOverride as $o ({}; . * $o)
    * { ($weth): { stateDiff: { ($slot): "0x0000000000000000000000000000000000000000000000008ac7230489e80000" } } }
  ')
NUMBER=$(echo "$TITAN" | jq '.result.venues | max_by(.slot) | .blockNumber')
SLOT=$(echo "$TITAN" | jq '.result.venues | max_by(.slot) | .slot')
BLOCK="{\"number\":\"$(cast to-hex $NUMBER)\",\"time\":\"$(cast to-hex $((1606824023 + 12 * SLOT)))\"}"

# 2. eth_call PropAMMRouter.quoteVenueV1(venue, WETH, USDC, 1e18) with the overrides.
DATA=$(cast calldata "quoteVenueV1(address,address,address,uint256)" $VENUE_ADDR $WETH $USDC 1000000000000000000)

curl -s -X POST $RPC_URL -H "Content-Type: application/json" \
    -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"eth_call\",\"params\":[{\"to\":\"$ROUTER\",\"data\":\"$DATA\"},\"latest\",$OVERRIDES,$BLOCK]}" \
    | jq -r .result \
    | xargs cast abi-decode "f()(uint256,address)"
```

To compare another pAMM, change `VENUE_ADDR`. For Uniswap V3, use the
configured SwapRouter02 address and send only the call object and `"latest"`
to `eth_call`. Its quoter reads the pool state directly. [Venue addresses](/router/contract#deployed-contracts)
