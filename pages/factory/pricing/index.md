# Pricing models

A pricing model returns the mid and half-spread to publish for one pair, or
declines to quote on that tick. Set the model's `kind` and parameters in the
pair's `pricing` table. For example, this pair follows the feed mid and
charges a half-spread of 5 basis points.

```toml
[pairs.pricing]
kind  = "feed"
delta = "0.0005"
```

| Model | When to use it |
|---|---|
| [`feed`](/factory/pricing/feed-and-fixed) | Follow the exchange mid. Choose a half-spread, or use a single exchange's spread with a floor. For a stablecoin pair, set a price band to stop quoting during a depeg. |
| [`fixed`](/factory/pricing/feed-and-fixed) | Hold the mid and spread constant. The updater withdraws the quote if its reference market goes stale or moves outside the spread. |
| [`volatile`](/factory/pricing/volatile) | Widen the spread as volatility rises and tilt the mid to bring vault inventory back toward its target. |
| [`inventory_skew` example](https://github.com/lambdaclass/propamm-factory/blob/main/example/src/main.rs) | Use a fixed half-spread and shift the mid according to vault balances. The example exposes `half_spread`, `strength`, and `max_inventory_age_secs`. |

Run your updater with `--check` to preview a pair's quote. Change its settings
live through the [backoffice API](/factory/quote-updater/backoffice). To add
a model, see [Building your own quote updater](/factory/pricing/custom) and the
[complete Rust example](https://github.com/lambdaclass/propamm-factory/blob/main/quote-updater/examples/custom_pricer.rs).

For [tokenized stocks](/factory/pricing/stocks), use Ondo as the price source with a registered pricing model and the stock guards.
