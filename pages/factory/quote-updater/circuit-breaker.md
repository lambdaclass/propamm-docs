# Circuit breaker

The breaker withdraws a pair's quotes from every builder when its market mid
moves beyond a configured limit. Other pairs keep quoting. Check the feed
before re-arming the pair.

## Choose a guard

| Setting | What it checks |
|---|---|
| `max_deviation` | Fractional change between consecutive composite feed samples. `"0.02"` trips on a move **greater than** 2%. |
| `max_deviation_window` and `max_deviation_window_blocks` | Net change from a sliding reference. For example, `"0.20"` over 1,000 blocks trips when the net move in the span exceeds 20%. |
| `min_mid` and `max_mid` | Absolute bounds on the published mid and, when available, the market mid. The updater withdraws an out-of-band quote. A withdrawal alone clears when the price returns inside the band. |

Use the band to catch gradual drift or a depeg. For example, a USDC/USDT
pair can use bounds of 0.995 and 1.005. A gradual move can stay below both
deviation thresholds even as it leaves the band. A `fixed` pair also
withdraws whenever its market leaves its quoted spread
(`market_outside_quote`). [Fixed pricing](/factory/pricing/feed-and-fixed)

## How samples are compared

The updater checks every composite sample, including out-of-band prices.
The tick-to-tick guard compares samples up to 30 seconds apart. After a
longer gap, the first new sample becomes the reference. The window guard
can still trip across the gap, and the price band still applies. A delivery
failure at a builder has no effect on these comparisons.

The window guard measures net movement. A fall followed by a recovery
within the window can leave little net change. At startup it has no
comparison for the first second and uses the available history until the
window fills. Restarting a pair, resuming it, or re-arming it resets that
history. Changing builders restarts every quoting pair.

Thresholds use the pair's on-chain price orientation. On an inverted pair,
a 2% fall in the market price is a little more than a 2% rise in the
inverted price. A rise in the market price must exceed about 2.04% to cross
the same threshold in the other direction.

## When a pair trips

```
[USDC/USDT] circuit breaker tripped: mid moved 4.12% > 2.00% (previous 0.9998, new 1.041)
[USDC/USDT] quoting block 19999999: withdrawn (price deviation 4.12% exceeds the 2.00% limit)
[USDC/USDT]   mock-a withdrawn
[USDC/USDT] halted; this pair will not quote again until it is re-armed, once the feed is trusted (the halt notice says how)
```

The trip and halt messages go to stderr. The block summary goes to stdout
after a short wait for cancellation acknowledgments. The updater skips the
landing check for the interrupted block and repeats a halt notice every
minute. Even if all pairs stop quoting, the process stays up so you can
inspect it and use the API. `PusherNothingQuoting` alerts on that condition.
In a batch run, `--once` exits nonzero on a trip.

After checking the feed, call `POST /api/pairs/{key_env}/rearm` or
`UpdaterHandle::rearm(tokens)`. This pair starts with the current price as
its new reference. An ordinary reload preserves the trip. Without the
backoffice or an updater handle, you must restart the process, which resets
every pair's breaker. [Reload and re-arm details](./reloading#pairs-halted-by-their-circuit-breaker)

## Configuration checks

Use builder mode and a pair with a reference feed for deviation checks. Node
mode sends updates directly to the RPC and cannot recall them. A pair
without a reference feed cannot arm a deviation guard.

Write thresholds as positive fractions below 1, with at most 18 decimal
places. For 2%, use `"0.02"`. Run `--check` and inspect the `breaker` column
for each pair. A dash means it has no tick-to-tick threshold.
