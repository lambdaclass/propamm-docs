# Makers

A maker funds a pool and sends signed price updates to participating block
builders. Each builder specifies its endpoint, message format, authentication,
and fees.

## Quote lifecycle

Target each update at a specific block. Within a quote stream, reuse the
replacement identifier and increase the sequence number on each update. The
builder considers the latest applicable update. To cancel it, send the same
identifier with a higher sequence number and an empty payload.

## Sequencing and freshness

When a builder includes a swap against the pool, it places the latest eligible
update before the swap in the same block. A maker can also set a freshness
buffer `b` on the builder's receipt times. A taker is eligible only when

```text
taker_recv + b < quote_update_recv
```

With a 50 ms buffer and an update received at time `T`, the taker must have
arrived before `T − 50 ms`. If the maker's stream stops, later arrivals cannot
trade against the last update under this rule.

## Inclusion and fees

A maker can request an update every block or only in blocks where a taker
trades against the pool. Conditional inclusion avoids paying to publish unused
updates. Builder terms vary. One model charges a volume-based fee per pair on
filled trades.

Makers arrange sequencing with individual builders. The
[priority update registry proposal](https://github.com/flashbots/priority-update-registry)
describes a permissionless registration model.

To run your own pool, follow [Deploy a PropAMM](/factory/production).
