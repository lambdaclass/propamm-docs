# Monitoring

The factory deployment includes a Grafana dashboard, Prometheus scrape
configuration, and Alertmanager routing to Slack. [Deployment files](https://github.com/lambdaclass/propamm-factory/tree/main/deploy/)
· [Alert rules](https://github.com/lambdaclass/propamm-factory/tree/main/deploy/alerts/)

## Metrics

Set `--metrics-addr 127.0.0.1:9464` or `METRICS_ADDR` to expose the updater's
Prometheus registry. The listener is disabled by default and during
`--check` and `--once`.

```bash
curl http://127.0.0.1:9464/metrics
```

| What to check | Metric and interpretation |
|---|---|
| Are pairs quoting? | A live process can have every pair halted. Check `quote_updater_pairs_halted` and `quote_updater_breaker_tripped`. A latched breaker needs [operator recovery](./circuit-breaker). |
| Is a price near the breaker threshold? | `quote_updater_breaker_deviation_ratio` is the last tick-to-tick move divided by the threshold. A value above 1 trips the breaker. `quote_updater_breaker_rearms_total` counts re-arms. |
| Is the updater following the chain? | Watch `quote_updater_head_number` advance. One head watcher serves all pairs in builder mode. A stalled head prevents every pair from quoting the next block. |
| Did a lookup of a landed update fail? | `quote_updater_consecutive_landing_misses` counts failed registry reads. A block with no trade normally has no included update. `PusherLandingUnverified` alerts on failed verification. |
| Is the published price tracking the feed? | Compare `quote_updater_feed_mid` with `quote_updater_published_mid`. During a withdrawal the feed can continue moving. Check the refusal reason and the breaker flag. |
| Is a venue late? | `quote_updater_venue_source_lag_ms` measures excess lag (NaN without exchange timestamps). `quote_updater_venue_late` identifies excluded venues. `quote_updater_venue_future_stamps_total` counts timestamps over two seconds ahead of arrival. |
| Do venues agree? | `quote_updater_feed_divergence` is the largest gap from the primary venue as a fraction. [Lag and divergence limits](./price-sources#venues-that-disagree) |
| Did a config change take effect? | `quote_updater_config_reloads_total` distinguishes rejected and partial reloads. `quote_updater_config_generation` advances on full success. [Reload monitoring](./backoffice#reload-monitoring) |

**Unexpected registry writes.** `PusherForeignLaneWrite` fires on the first
`quote_updater_landings_total{result="foreign"}`. The updater checks the
stored price against every version it signed for that block, including on
blocks where the pair did not quote. A price it cannot match still counts
as landed if the pair's own key sent a transaction in the block, for
example before a restart. Otherwise another authorized key priced the lane.
The log identifies the block. Writes by both keys in one block can escape
this check.

Node mode tracks unusable prices, signer balance and runway, and transaction
receipts (`node_pushes_total`). Builder connections, the head watcher,
and landing verification run in builder mode.

### Vault alerts

| Alert | Meaning |
|---|---|
| `PusherVaultLosingValue` / `PusherVaultDraining` | Balances lost 0.5% / 2% of vault value in an hour, valuing both snapshots at current prices. Withdrawals can look like losses and deposits can hide them. |
| `PusherVaultUnpriced` | A token has no USD price, so value and concentration alerts cannot evaluate the whole vault. |
| `PusherVaultOneSided` | More than 90% of vault value is in one token. Works with any pricing kind. The `PusherPoolImbalanced` rules use volatile-model diagnostics. |
| `PusherQuoteThroughMarket` | The market mid is outside the pair's published half-spread. Applies in builder mode. |

These rules use `quote_updater_vault_balance`, `quote_updater_token_price_usd`,
and `quote_updater_vault_value_usd`, plus the feed and published prices.
CoinGecko supplies the USD prices.

To exercise the dashboard and alerts locally, run the fixture and point
Prometheus at port 9464. It includes builder metrics and gauges without a
recorded value.

```bash
cd quote-updater && cargo test metrics_fixture_server -- --ignored --nocapture
```

## Recording the feed

Set `RECORD_DB_URL` to a Postgres connection URL. The updater creates the
`feed` schema from `quote-updater/sql/feed.sql` on connection. Its P&L
functions can join the PropAMM indexer's tables in the same database.

| Table | What it records |
|---|---|
| `feed.quotes` | Feed mid, published mid and spread, model diagnostics in `terms`, and the vault holdings and market mid at quote time. |
| `feed.mids` | Market and composite mids. Binance uses the bare symbol, other venues use `VENUE:SYMBOL`, and the composite uses the pair label. |
| `feed.vault_balances` | Vault holdings at a specific block and timestamp. For a fill, use the latest snapshot at or before its block. |
| `feed.config_changes`, `feed.pairs` | Config history with credentials redacted, and the pairs in those configurations. |

The writer samples once a second. It records changed values and heartbeats
(one minute for mids, five minutes for balances). As a guide, one pair can
produce about a million mid rows per month. A database outage leaves quoting
running. Writes retry with backoff and queue up to an hour of data. Older
rows are dropped and counted. Recording is disabled in `--check` and `--once`.

Set `RECORD_RETENTION_DAYS` or `--record-retention-days` to expire mids,
quotes, and vault balances. The default retains all rows. Cleanup runs at
startup and hourly on a separate connection, oldest first, in batches of
10,000. Config history and token metadata are retained. On a large existing
database, the first connection that builds timestamp indexes can delay
recording until the indexes are ready.
