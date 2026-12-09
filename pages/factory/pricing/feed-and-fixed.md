# `feed` and `fixed`

Both models express the half-spread (`delta`) as a fraction of the mid.
For example, `"0.0005"` is 5 basis points in either token orientation.

## Follow the market with `feed`

| Configuration | Published half-spread |
|---|---|
| `delta = "0.0005"` | Exactly 5 basis points. Use an explicit spread when averaging multiple markets. |
| Single source, no `delta` | The greater of the book's half-spread, `(ask - bid) / (ask + bid)`, and `min_delta`. |

The default `min_delta` is `"0.0001"` (1 basis point). Choose a floor that
accounts for how far the market can move while a quote stands. The floor must
be positive and can only be set when using the book's spread.

## Hold a price with `fixed`

Set both `mid` and `delta`, and supply a market through `symbol` or `sources`.
The updater quotes while the market mid is fresh and within
`mid × (1 − delta)` to `mid × (1 + delta)`. For a smoke test without a market,
set `unguarded = true`.

Both models require a half-spread below 1. The updater rejects an invalid
configured spread at startup and withdraws a live quote if the book widens
that far. Run `--check` to see the effective mid and delta.
