# Testing

## End-to-end test against mocks

From the factory checkout, run the end-to-end test.

```bash
make e2e
```

The test runs `examples/tilted.rs` against a local mock chain, two builders,
and a Binance feed. Over seven blocks it checks signed updates for two
pairs, nonces, landings, builder failover, cancellation on shutdown, and
metrics. It takes about 30 seconds and writes results to `target/e2e/`.
The child binary inherits only `PATH`, `HOME`, and `TMPDIR`.

For the underlying script, use `make shell` or install Python 3.9+,
`e2e/requirements.txt`, and Foundry's `cast`. To exercise the built-in
pricing kinds, run the minimal example.

```bash
cargo build -p quote-updater --example minimal
python3 e2e/run.py --binary target/debug/examples/minimal
```

Add `--baseline /path/to/other/binary` to compare two versions. The script
compares their `--check` output, signed bytes, and logs under the same inputs.

## Running a binary of your own against the mocks

`make mocks` starts the same mocks on fixed ports and keeps them up, mining a block every
3s: the chain at `127.0.0.1:8545` (which also answers CoinGecko's token prices), Binance at
`:8546`, two builders at `:8547` and `:8548`. Point a config at them:

```toml
target = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8"

[settings]
rpc_url      = "http://127.0.0.1:8545"
metrics_addr = "127.0.0.1:9464"
binance_ws   = "ws://127.0.0.1:8546/ws"

[settings.endpoints]
coingecko = "http://127.0.0.1:8545"

[[builder]]
name     = "mock-a"
endpoint = "ws://127.0.0.1:8547/ws/sendquoteupdate"
api_key  = "key-a"

[[builder]]
name     = "mock-b"
endpoint = "ws://127.0.0.1:8548/ws/sendquoteupdate"
api_key  = "key-b"

[[pairs]]
tokens  = ["0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2", "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48"]
symbol  = "ETHUSDC"
key_env = "UPDATER_KEY_WETH_USDC"
pricing = { kind = "feed" }
```

The mock registry accepts any updater, so any key works; the e2e uses anvil's public dev
keys (`e2e/common.py`, `KEYS`), for example
`UPDATER_KEY_WETH_USDC=0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a`.
Unlike `make e2e`, this binary runs with your shell's environment, and its env vars beat
the config's `[settings]`: run it from a shell that has not sourced a real `.env`, or an
`RPC_WS_URL` or `RECORD_DB_URL` there points it at a real node or a real Postgres.
The chain's control endpoint drives a scenario by hand:
`/control/price?symbol=ETHUSDC&bid=4100.00&ask=4100.20` moves the market, `/control/mine`
mines a block now, `/control/kill-builder?name=mock-a` drops a builder, and `/control/dump`
returns everything the mocks saw (every update decoded, every RPC call, any `eth_call` they
could not answer).

## Smoke-testing without an API key

The bundled mock endpoint (`builder_mock_server`, an `#[ignore]`d test) acks every update
and prints what it receives, so the wiring can be exercised without a builder account and
— run against a plain anvil with a stubbed registry — without any network access either:

```bash
anvil --order fifo &
# Stub the registry: 10 bytes of EVM that return 32 bytes of 0x..01 for any call, so the
# get_code check and preflight's isUpdater both pass without deploying the real registry.
cast rpc anvil_setCode 0xDa7AfEeD021EAFC1c1Af9C362dE477DaD0396B81 \
  0x600160005260206000F3 --rpc-url http://localhost:8545

(cd quote-updater && BUILDER_MOCK_PORT=8560 cargo test builder_mock_server -- --ignored --nocapture) &
(cd quote-updater && BUILDER_MOCK_PORT=8561 cargo test builder_mock_server -- --ignored --nocapture) &

cd quote-updater && cat > mock-config.toml <<'TOML'
target = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8"

[[pairs]]
tokens  = ["0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", "0xdAC17F958D2ee523a2206206994597C13D831ec7"]
key_env = "UPDATER_KEY_USDC_USDT"
pricing = { kind = "fixed", mid = "5", delta = "0", unguarded = true }

[[builder]]
name = "mock-a"
endpoint = "ws://127.0.0.1:8560/ws/sendquoteupdate"
api_key = "test"

[[builder]]
name = "mock-b"
endpoint = "ws://127.0.0.1:8561/ws/sendquoteupdate"
api_key = "test"
TOML
UPDATER_KEY_USDC_USDT=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80 \
  my-quote-updater --config mock-config.toml --rpc-url http://localhost:8545
```

The startup table lists `mock-a` and `mock-b` as connected and `quoting with 2/2 builders
live`; both mock terminals print the identical update they were sent (same block, same
byte length); and the per-block line shows one ack column per builder. This anvil is never
sent a transaction (builder mode only reads from it), so the quoted block only rolls
forward when a block is mined by hand: `cast rpc anvil_mine --rpc-url http://localhost:8545`.
Ctrl-C ends the run and cancels the live quote at both mocks, each printing a `CANCEL`
line. Killing one mock leaves the other quoting at cadence with its column still filling
in, and the dead one's column reads `down: <reason>` — reported once per redial, not once
per requote.

The same mock setup exercises the circuit breaker end to end, live prices included. Point a
pair at a real Binance `symbol` and give it an absurdly tight `max_deviation` — `0.00001`,
one thousandth of a percent — so it trips within seconds on any liquid pair instead of
waiting for a real dislocation. Because the trip is permanent, this run ends with the updater
sitting there quoting nothing, which is the behaviour being demonstrated:

```bash
(cd quote-updater && BUILDER_MOCK_PORT=8560 cargo test builder_mock_server -- --ignored --nocapture) &

cd quote-updater && cat > mock-breaker.toml <<'TOML'
target = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8"

[[pairs]]
tokens  = ["0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2", "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48"]
symbol  = "ETHUSDC"
key_env = "UPDATER_KEY_WETH_USDC"
pricing = { kind = "feed" }
max_deviation = "0.00001"

[[builder]]
name = "mock-a"
endpoint = "ws://127.0.0.1:8560/ws/sendquoteupdate"
api_key = "test"
TOML
UPDATER_KEY_WETH_USDC=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80 \
  my-quote-updater --config mock-breaker.toml --rpc-url http://localhost:8545
```

The pair quotes for a few seconds, then the log reports the trip, the mock prints a
`CANCEL` line, and the run keeps going with nothing to quote until ctrl-c. Bringing it back
is its re-arm (`POST /api/pairs/UPDATER_KEY_WETH_USDC/rearm`) once the feed is trusted again;
this config sets no `backoffice_addr`, so here that is a restart instead.
