# Price sources

## Where the mid comes from: one venue or several

Use `symbol = "ETHUSDC"` for a single Binance market. Use `sources` to
combine markets. For example, this pair requires two fresh sources and
gives Binance twice the weight of OKX or Kraken.

```toml
[[pairs]]
tokens  = ["0xC02aaA39...", "0xA0b86991..."]
key_env = "UPDATER_KEY_WETH_USDC"
pricing = { kind = "feed", delta = "0.0005" }
min_sources = "2"
sources = [
  { venue = "binance", symbol = "ETHUSDC", weight = "2" },
  { venue = "okx",     symbol = "ETH-USDC", weight = "1" },
  { venue = "kraken",  symbol = "ETH/USDC" },                 # weight blank is 1
]
```

The updater recomputes `Σ(weight × mid) / Σ(weight)` on every sample.
Sources reconnect independently. A source drops out after 30 seconds
without fresh data, and the remaining weights are renormalized.
`min_sources` defaults to 1. Below that count the updater withdraws the quote. With multiple sources, supply an explicit
`delta` for `feed`, or use a model that computes its own spread.

Use the same base and quote currency on every venue. The updater checks
market names against on-chain symbols, treating wrapped tokens such as WETH
as their underlying asset. A mismatch or unreadable symbol fails validation
unless `allow_symbol_mismatch` is set. In particular, mixing USD and USDC
treats them at par even during a depeg. The breaker and volatility history
both use the composite, so a source dropping out can itself create a price
step large enough to trip the breaker.

| venue | spelling | how it is read |
|---|---|---|
| `binance` | `ETHUSDC` | bookTicker stream |
| `coinbase` | `ETH-USD` | Advanced Trade ticker stream |
| `kraken` | `ETH/USD` | ticker stream (v2) |
| `okx` | `ETH-USDC` | tickers stream |
| `bybit` | `ETHUSDC` | level-1 order book stream |
| `kucoin` | `ETH-USDC` | level-1 order book stream, socket URL fetched over HTTP first |
| `bitget` | `ETHUSDC` | ticker stream |
| `gate` | `ETH_USDC` | book_ticker stream |
| `mexc` | `ETHUSDC` | REST, polled every second (its stream is protobuf-only) |
| `ondo` | `AAPLon` | Ondo's own price for one of its stock tokens, polled every second with the key in `ONDO_API_KEY` ([Tokenized stocks](/factory/pricing/stocks)) |

Use `GET /api/lookup?token0=<address>&token1=<address>` to find symbols.
An exact quote-currency match is selected. For USDC or USDT, the lookup can
suggest the most traded available USDC, USDT, or USD market as a substitute
(`stand_in: true`, `selected: false`). Suggested weights use 24-hour volume,
with 10 for the largest. You can also enter a symbol manually and check its
live price before saving. [Backoffice preview](./backoffice#the-lookup-and-the-preview)

`--check` shows each venue's price. Override endpoints for local mocks or
regional feeds in `[settings.endpoints]`. `binance_ws` also sets the Binance
endpoint. CoinGecko supplies USD prices for vault metrics only. The updater
queries it once a minute. Use `COINGECKO_API_KEY` for its paid API or
`[settings.endpoints] coingecko` for a mock.

## Late venues: prices that arrive behind the exchange

A stream can keep delivering frames while its prices fall seconds behind the
exchange. Set `max_source_lag_ms` to exclude a source until its next prompt
frame. With this example, more than 1,500 ms of excess delivery time is late.

```toml
[[pairs]]
# ...
sources = [
  { venue = "kucoin", symbol = "ETH-USDT", weight = "2" },
  { venue = "okx",    symbol = "ETH-USDT" },
]
min_sources = "1"
max_source_lag_ms = "1500"
```

Lag is the arrival time minus the exchange timestamp, less the venue's usual
lag. The baseline takes the lowest lag over the past hour, using minutes with
at least two frames. It absorbs up to one second of ordinary delay. A host
clock step resets the baseline. Keep the host on NTP. Frames dated more than
two seconds in the future count toward `quote_updater_venue_future_stamps_total`
and can mask a backlog if the clock stays behind.

Late sources drop out of the weighted average immediately. If too few remain
for `min_sources`, the updater withdraws the quote on the next tick. Quoting
resumes automatically when enough prompt sources return. Watch
`quote_updater_venue_late{pair,venue}` or the five-minute `PusherVenueLate` alert.

Binance spot bookTicker and the MEXC REST feed lack exchange timestamps.
The guard is optional and requires at least one timestamped source.

## Venues that disagree

When at least two sources are fresh, the updater compares the highest-weight
venue with every other one (first listed wins a weight tie). It measures
each gap as a fraction of the other venue's mid and uses the largest. Even
a low-weight backup counts fully in this check.

The default limit is 20 times the published half-spread, with a floor of
0.05%. If the gap exceeds the limit, the pair withdraws until the sources
agree again. This can catch a stalled or thin book even when the connection
stays live. With only one fresh source there is no comparison.

```toml
[[pairs]]
# ...
sources = [
  { venue = "binance", symbol = "ETHUSDC" },
  { venue = "okx",     symbol = "ETH-USDC", weight = "0.001" },
]
max_source_divergence = "0.0005"   # a fraction of the mid: 0.05%
```

Use `quote_updater_feed_divergence{pair}` to see typical gaps before choosing
a limit. A withdrawn tick increments
`quote_updater_price_unusable_total{reason="source_divergence"}`.
`PusherSourcesDisagree` fires after five minutes. `--check` waits up to
five seconds for all venues and evaluates the same limit.

Omit `max_source_divergence` to use the default and omit `max_source_lag_ms`
to disable lag filtering. Remove either key before downgrading to a binary
that predates it. Older parsers reject unknown keys.
