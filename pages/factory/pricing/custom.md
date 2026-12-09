# Building your own quote updater

Implement `Pricer` to choose the mid and half-spread for a pair. The
`quote-updater` library handles feeds, signing, delivery, and monitoring.

## Register a pricing model

Pin the factory revision in your binary's `Cargo.toml`.

```toml
[dependencies]
quote-updater = { git = "https://github.com/lambdaclass/propamm-factory", rev = "<commit>" }
serde = { version = "1", features = ["derive"] }   # a stanza's `Deserialize`
# For `run(args)`/`start(args)` in a runtime of your own, and for an observer that logs:
tokio = { version = "1", features = ["macros", "rt-multi-thread"] }
tracing = "0.1"
```

The library creates one pricer per pair configuration and calls `price` on
each tick. This model takes the market in the pair's declared orientation
(e.g. USDC per WETH), shifts its mid, and records the book's half-spread.
A positive `skew` moves the quoted mid below the market.

```rust
use quote_updater::prelude::*;
use serde::Deserialize;

#[derive(Clone, Deserialize)]
#[serde(deny_unknown_fields)]
struct Skewed {
    half_spread: f64,
    skew: f64,
}

struct SkewedPricer {
    cfg: Skewed,
    book: DiagHandle,
}

impl Pricer for SkewedPricer {
    fn price(&mut self, tick: &TickCtx, out: &mut Diagnostics) -> Result<PricerOutput, Refusal> {
        let market = tick.market()?;
        out.set(&self.book, market.half_spread());
        let half_spread = self.cfg.half_spread;
        let delta = market.scaled_fraction(half_spread)?;
        // Past the half-spread the quote is through the market: we would sell below its
        // mid or buy above it, and a taker unwinds that on the market at our cost.
        let skew = self.cfg.skew.clamp(-half_spread, half_spread);
        Ok(PricerOutput::new(delta, market.shift(skew)?))
    }
}
```

Register the model under the name operators will put in TOML.

```rust
fn main() -> std::process::ExitCode {
    Updater::builder()
        .pricer_fn("skewed", |cfg: Skewed, ctx: &mut BuildCtx| {
            let book = ctx.diagnostic("book_half_spread")?;
            Ok(SkewedPricer { cfg, book })
        })
        .run_from_env()
}
```

Select it for a pair through `[pairs.pricing]`.

```toml
[[pairs]]
tokens  = ["0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2", "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48"]
symbol  = "ETHUSDC"
key_env = "UPDATER_KEY_WETH_USDC"

[pairs.pricing]
kind        = "skewed"
half_spread = 0.0005
skew        = 0.0002
```

The [complete example](https://github.com/lambdaclass/propamm-factory/blob/main/quote-updater/examples/custom_pricer.rs)
runs from the factory checkout with
`cargo run -p quote-updater --example custom_pricer -- --config config.toml`.

## Price validation

Keep a mid shift within the half-spread. A larger shift can put the pool's
buy price above the market or its sell price below it. Validate the spread
before passing it to `clamp`, which panics on a negative or NaN bound.

A pricer can decline a tick with `Refusal::new(handle, reason)`. The updater
also withdraws a quote if the spread reaches a whole unit, the mid is zero
or exceeds 216 bits, or the mid falls outside the pair's configured band.
For pairs with a reference market, the band checks both market and published
mids in lane orientation.

Startup, reload, and `--check` validate the kind and its settings.
`--check` also builds guards, so a missing diagnostic fails the check.
A build that fails during reload is reported for that pair. [Reload behavior](/factory/quote-updater/reloading)

## Read inventory, history, or external data

Use a synchronous `pricer_fn` for local setup. Blocking I/O there stalls
the update and cannot be interrupted by the 30-second build timeout.
Implement `Factory` for asynchronous setup or pair-specific validation.
Its `validate` runs before changes take effect and `build` can await data.

| Build context | Available data |
|---|---|
| `ctx.inventory().await` | Both vault balances. The initial read validates the target, then balances refresh every 12 seconds. |
| `ctx.history()` | Market samples retained across reloads. History is empty under `--check`. Override `preview` to show a meaningful quote, as the volatile model does at zero volatility. |
| `ctx.chain()` | Time-bounded RPC reads. `call_sig` encodes a call, and `calldata::decode_return_data` decodes its result. `call_sig_as` can return `CallOutcome::Reverted`. |
| `ctx.http()` | The shared HTTP client from the re-exported `quote_updater::reqwest`. |
| `ctx.landings()` | The latest landing outcome for the pair. Use `next()` in a task started with `ctx.spawn` to follow each result. |
| `ctx.diagnostic(name)` / `ctx.refusal(name)` | Named handles for a per-tick value or a reason to decline a quote. |

[`examples/tilted.rs`](https://github.com/lambdaclass/propamm-factory/blob/main/quote-updater/examples/tilted.rs)
uses the vault's base share to tilt a fixed-spread quote. `make e2e` exercises
it against mocks.

## Guards

Register custom guards with `market_guard_fn` or `quote_guard_fn`. Operators
list them in evaluation order as `[[pairs.guards]]` entries in builder mode.

- **Market guards** run on every composite sample after the built-in
  deviation check. They return `Pass` or `Trip`. A market guard needs a
  pair with a market feed.
- **Quote guards** run after pricing and the core checks, including on refused
  ticks. `no_sample` and `stale` ticks have no market or diagnostics. A guard
  returns `Allow`, `Withdraw`, or `Halt`. All quote guards run and the most
  severe outcome wins. A guard can escalate a refusal. Use
  `ctx.read_diagnostic(name)` at build time to bind a pricer diagnostic.

Implement `MarketGuardFactory` or `QuoteGuardFactory` to expose `fields()`
and `form_help()` to the backoffice. Closure-based guards take a raw stanza.
Use `FormField::env` and `EnvSecret` for credentials, supplied as
`{ env = "NAME" }`. The recorder stores config history with credentials
redacted. [Form field types](/factory/quote-updater/backoffice#kinds-and-venues)
· [Stock guards](/factory/pricing/stocks)

A guard trip, a runtime panic in a component or its task, or an explicit
`ctx.latch().trip(..)` withdraws the pair until re-armed. A persistent kill
switch uses `UpdaterHandle::halt(tokens, reason)` and requires an explicit
resume. [Recovery procedures](/factory/quote-updater/backoffice#halt-resume-and-re-arm)

## Metrics and testing

- `quote_updater_diagnostic{pair,kind,name}` holds a declared diagnostic.
  It reads NaN until the first value and after the lane stops.
- `quote_updater_guards{pair,kind}` identifies active guards.
  `quote_updater_trip_source{pair,source,cause}` identifies a latched trip.
- `quote_updater_extension_duration_seconds` measures execution time,
  `quote_updater_extension_task_exits_total` counts background task exits,
  and `price_unusable_total{reason="panic"}` counts pricer panics.

Use `quote_updater::testing` to test without a node or runtime.
`build_ctx_with` seeds build inputs, and `backstop(out, &tick)` applies the
same bounds as a live quote. For guards, use `pair_for`, `source_sample`,
and `composite_sample_with`. Use `assert_fields_round_trip` to check a
backoffice form against its config. See the [pricer tests](https://github.com/lambdaclass/propamm-factory/blob/main/quote-updater/tests/pricer_without_runtime.rs)
and [guard tests](https://github.com/lambdaclass/propamm-factory/blob/main/quote-updater/tests/guard_without_runtime.rs).

## Observers

Register an observer with `Updater::builder().observer(o)`. In builder mode
it receives lane lifecycle, block summary, landing, and reload events in
order. Block summaries include the pricer diagnostics and are sent once per
completed block. Match non-exhaustive events with a wildcard and `..` for
variant fields.

Each observer needs a unique name. Its task buffers up to 1,024 events.
Overflow increments `quote_updater_observer_dropped_total{observer}`. A panic
removes the observer and sets `quote_updater_observer_running{observer}` to
zero. Normal shutdown allows two seconds to drain the queue. Use the recorder
for an audit trail. To include an observer's logs, register its crate with
`.log_target(env!("CARGO_CRATE_NAME"))`.

## Embed the updater

Use `run_from_env()` for a standalone binary. In a multithreaded Tokio
runtime, parse `Args::from_env()` and call `run(args).await` to receive an
`Outcome`. Print a returned `clap::Error` and use its exit code so `--help`
exits successfully. A binary with its own CLI can flatten `Args` into a
parser using the re-exported `quote_updater::clap`. `Args::config_path()`
gives the selected config path.

Use `shutdown_on(future)` for custom shutdown or `start(args)` to run other
work alongside the updater. The returned handle supports `reload`, `halt`,
`resume`, and `rearm` in builder mode. Wire Ctrl-C to `shutdown()` and use
`wait()` for the final outcome. [Config changes and restarts](/factory/quote-updater/reloading)

If your process installs a tracing subscriber, add
`quote_updater::output::layer()` or `layer_for(..)` before starting the updater.
Copy the factory workspace's `[profile.release]` into your binary's workspace
root. The updater requires unwinding on panic so a failing pair can stop
independently. Keep `overflow-checks = true` for release builds.
