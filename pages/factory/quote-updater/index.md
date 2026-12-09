# Quote updater

The quote updater reads market prices, signs a price update for each pair,
sends it to your block builders, and checks what landed on-chain. A pricing
model supplies the mid and half-spread. You can use a [built-in model](/factory/pricing/)
or [write one in Rust](/factory/pricing/custom).

## Configure and run

1. Set the pool address, RPC endpoint, builders, and pairs in TOML. For each
   pair, name the environment variable that holds its signing key. [Configuration](./configuration)
2. Select the exchanges that supply each price and the guards that can stop
   quoting. [Price sources](./price-sources) · [Circuit breaker](./circuit-breaker)
3. Run your binary with `--check` to validate against the chain and preview
   its quotes. Then start it with your chosen builders. [Builders](./builders)

## Operate the updater

- Add pairs, change pricing, or halt quoting through the [backoffice API](./backoffice).
- Check which edits take effect live and which require a restart in [Changing the config](./reloading).
- Inspect metrics, alerts, and recorded quotes in [Monitoring](./monitoring).
- Exercise the updater against local mock feeds and builders with the [test recipes](./testing).
