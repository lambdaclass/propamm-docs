# Configuration

Pass the TOML file with `--config` or set `CONFIG`. Start from
`quote-updater/config.example.toml`. It lists the settings for the pool,
pairs, and builders.

```toml
target = "0xYourPropAMM"      # one PropAMM; every lane below belongs to it

[settings]                    # every key optional; a flag or env var beats the file
mode = "builder"
rpc_url = "https://<your-mainnet-rpc>"
requote_ms = 50
metrics_addr = "127.0.0.1:9464"

[[pairs]]
tokens  = ["0xC02aaA39...", "0xA0b86991..."]   # [base, quote], market orientation
symbol  = "ETHUSDC"                            # one Binance market; or `sources`
key_env = "UPDATER_KEY_WETH_USDC"              # names this pair's key variable
pricing = { kind = "feed", delta = "0.0005" }  # the pricing kind and its keys; delta optional
```

## Tokens and signing keys

List tokens as `[base, quote]`, in market order. The updater sorts their
addresses to derive the on-chain pair identifier (the *lane*),
`keccak256(token0 ++ token1)`. If sorting reverses the pair, it inverts
the feed or fixed mid. For example, ETHUSDC is quoted in USDC per ETH, but
the WETH/USDC lane stores WETH per USDC. Log labels use on-chain token symbols.

Give each pair its own signer. Two pairs sharing a wallet would compete for
the same nonce. Startup rejects duplicate signer addresses. Authorize each
wallet with `addUpdater` and fund it with ETH for the base fee. Builder-mode
updates pay no priority fee.

## Environment and overrides

Keep signing keys in an untracked `.env` file and refer to them through
`key_env`. The binary reads exported variables. From the factory checkout:

```bash
cd quote-updater
set -a
. ./.env
set +a
my-quote-updater --config config.toml --check
```

Precedence is **command-line flag → environment → TOML → default**. A
blank variable is unset. For `ONCE`, `NO_PIN`, `MINE`, `DISABLE_CROSS_REGION`,
and `QUOTE_ID`, the values `false`, `f`, `no`, `n`, `off`, `0`, and blank
mean off. Other values mean on. Use `--help` for flag and environment names.

| Option | Use |
|---|---|
| `MODE` | `builder` (default) streams signed updates to configured builders. `node` sends `updateState` transactions to `RPC_URL`. |
| `RPC_URL` | Node used for chain reads. Its latency affects the requote loop. In node mode it also receives transactions. |
| `RPC_WS_URL` | Optional WebSocket on the same node. Builder mode subscribes to new heads and falls back to polling. |
| `BUILDERS` | Path to a separate TOML file that replaces the config's builder list. Legacy `TITAN_WS` and `TITAN_API_KEY` variables cause a startup error. |
| `REQUOTE_MS` | Requote interval. The default of 50 ms leaves room before Titan's roughly 400 ms eviction interval. |
| `QUOTE_ID` | Adds the signing time in Unix nanoseconds to a publicly readable third slot. Costs one extra storage write per landed update. Off by default. |
| `REGISTRY`, `BINANCE_WS` | Override the mainnet registry or the default Binance endpoint. |
| `PRICE_DECIMALS` | Must be 18, the scale the contract uses. |
| `INTERVAL`, `MINE`, `NO_PIN` | `INTERVAL` controls node-mode pushes. The other two options are for local Anvil runs in node mode. |

Set price bounds and deviation thresholds **per pair**, in lane orientation.
An out-of-band mid skips a node-mode push or withdraws the builder quote.
Startup warns if a feed-priced pair has neither bound or a fixed pair runs
with `unguarded = true`. [Circuit breaker settings](./circuit-breaker)

## Check before quoting

`--check` validates the config and reports the lane, price orientation,
feed, breaker threshold, signer authorization, and ETH runway for each pair.
It prints missing `addUpdater` calls and previews the live mid and half-spread.
It sends nothing and exits nonzero if a check fails. To start quoting after
a successful check, run the same command without `--check`.
