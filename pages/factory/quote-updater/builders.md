# Builders

In builder mode (the default), the updater signs transactions locally and
streams them to block builders as Protocol Buffers messages over authenticated
WebSockets. The RPC node supplies the chain head, base fee, and signer nonce.
[Maker protocol](https://docs.titanbuilder.xyz/propamms/makers)

## Configure a builder

Get an API key from each builder. Add a `[[builder]]` entry with a unique
`name`, a `ws://` or `wss://` endpoint, and its `api_key`. The key is sent
verbatim in the `Authorization` header. Keep the file out of Git with mode
`0600`. Unknown fields fail validation.

```bash
UPDATER_KEY_USDC_USDT=0x... my-quote-updater \
  --config config.toml \
  --rpc-url https://your-mainnet-rpc
```

Use separate entries for regional endpoints. Each entry can override the
global `disable_cross_region` setting. To load builders from another TOML
file, pass `--builders <path>`. That list replaces the one in the main config.

## Delivery and cancellation

1. For the next block, each pair signs an `updateState` transaction stamped
   `parent.timestamp + 12`. All builders receive identical signed bytes.
   The shared nonce allows only one version to land. Each pair uses its own
   signer so its nonce is independent.
2. The updater requotes every `--requote-ms` (50 ms by default), re-signing
   when the price moves. Each connection reuses a 16-byte `replacement_uuid`
   and increments the sequence number. Titan evicts idle quotes after
   roughly 400 ms.
3. A builder acknowledges receipt with the matching ID and sequence number
   and an empty error. It includes the update before a matching taker.
   Updates sent through this endpoint pay no priority fee. The updater checks
   the registry with `getState` after each block and reports 50 consecutive
   blocks without a landing.
4. A stale or unusable price triggers an empty-transaction cancellation at
   every builder. Ctrl-C cancels outstanding quotes before exit. After a
   missed slot, the updater re-stamps and signs for the following slot.

**Builder trust.** All versions signed for the same slot remain valid for
that slot. A cancellation asks the builder to discard a version, but the
builder can still include it. Only send quotes to builders and regions you
trust to honor replacements and cancellations. The registry checks the
timestamp, so a quote expires when its slot passes.

## Connections and chain head

A pair needs at least one connected builder to start. The startup table
reports `quoting with N/M builders live`. If none connects, check endpoints
and keys. The supervisor retries. During a run, a dropped connection retries
every two seconds while the others keep receiving updates. The block summary
shows an acknowledgment or `down: <reason>` for each builder.

By default the updater polls the head at the requote interval, with at least
250 ms between polls. Set `--rpc-ws-url` or `RPC_WS_URL` on the same node
to receive `newHeads`. The updater keeps a slower liveness poll and resumes
polling if the subscription drops.

A head behind the current one or over 32 blocks ahead must persist for
36 seconds before the updater switches. A far-ahead chain must also keep
advancing. Isolated replies separated by an outage do not qualify. If the
accepted head moves backward, affected pairs log `the chain head moved back`,
withdraw their outstanding quotes, and follow the new head.
