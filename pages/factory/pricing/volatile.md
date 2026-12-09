# `volatile`

Use `kind = "volatile"` for a pair such as WETH/USDC when you want the
spread to respond to market movement and the price to reflect vault
inventory. Set `gamma`, `k`, and `kappa` in `[pairs.pricing]`.

## Spread and mid

The updater samples the market mid once per second and estimates volatility
(σ) from the standard deviation of one-second returns. The default window
is 600 seconds (`volatility_window_secs`). Before any inventory penalty,
the model computes

```text
spread = γ·σ²·τ + (2/γ)·ln(1 + γ/k) + κ·σ·√Δ
q      = (base_share − target_share) / target_share
skew   = q·γ·σ·√τ                     (capped at half the spread)
mid    = market_mid × (1 − skew)
```

| Term | Meaning |
|---|---|
| `γ·σ²·τ` | Inventory risk over `hold_secs` (τ, default 12). Higher `gamma` increases this charge and the tilt. |
| `(2/γ)·ln(1 + γ/k)` | Baseline spread when volatility is zero. A larger `k` gives a tighter spread. With `gamma = 0.1` and `k = 2000`, this contributes about 5 basis points per side. |
| `κ·σ·√Δ` | Price movement between publication and fill. `kappa` scales this charge over `fill_delay_secs` (Δ, default 6). |

`base_share` is the fraction of vault **value** held in the base asset.
With 75% in WETH and a 50% target, `q = 0.5`. The model lowers the mid to
encourage traders to buy WETH from the vault. It raises the mid when the
vault is short of WETH. The default `target_share` is 0.5. The updater
reads token decimals at startup and refreshes the vault address and balances
every 12 seconds.

## Inventory bands

Set `inventory_aversion` (λ) to charge extra for a trade that moves the
vault farther outside its inventory band. With excess WETH, for example,
only the pool's **buy** price falls. If it would buy at 2,598 and sell at
2,600, a 0.1% charge moves the buy price to about 2,595.40.

- The inner band is `inventory_band_lower` to `inventory_band_upper`,
  expressed in base shares. The defaults are half and twice `target_share`.
  With a 50% target the default upper edge is 100%. Set a reachable upper
  edge, such as 55%, if you want the charge to apply on that side.
- Outside the band the charge is `λ·σ·√τ·q_excess`, where `q_excess` is
  the distance past the edge in units of `q`. The default λ is zero.
- To increase the charge beyond a second edge, set
  `inventory_band_hard_lower` or `inventory_band_hard_upper` and
  `inventory_aversion_hard` (at least λ). Beyond that edge add
  `(λ_hard − λ)·σ·√τ·q_excess_hard`. An omitted hard edge disables the
  second tier on that side. The total charge is capped at 5%.

The contract takes a mid and a fractional half-spread. For desired buy and
sell prices in the same units, the updater can encode them as
`mid = √(buy × sell)` and `delta = 1 − √(buy / sell)`. The contract then
buys at `mid × (1 − delta)` and sells at `mid / (1 − delta)`.

## When the model withdraws

The model needs 60 seconds of price history (`warming_up`) and vault
balances no older than 60 seconds (`no_inventory`). History stays with the
market's source set for the lifetime of the process, including across
parameter changes. `--check` previews the spread at σ = 0.

Inspect `quote_updater_diagnostic{kind="volatile",name=...}` to see what
moved a quote. The spread terms are `hold`, `edge`, `stale`, and
`inventory_penalty`. Other diagnostics include `sigma`, `q`, `skew`,
`target_share`, `inventory_base`, `inventory_quote`, and `inventory_base_share`.
