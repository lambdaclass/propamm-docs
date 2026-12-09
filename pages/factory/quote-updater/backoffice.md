# Backoffice API

The quote updater serves a JSON API under `/api` in builder mode. Use it to
manage pairs, builders, pricing, and guards. Changes to pairs and builders are
written to `config.toml`. You can use `curl` or the [backoffice UI](https://github.com/lambdaclass/propamm-factory/blob/main/backoffice-ui/README.md).

## Enable the API

Bind to loopback or a private address. By default anyone who can reach the API
can change what the pool quotes. The updater refuses `0.0.0.0` and `::`.

```toml
[settings]
backoffice_addr = "100.64.1.2:8088"
```

Alternatively, set `--backoffice-ip` or `--backoffice-port`
(`BACKOFFICE_IP`, `BACKOFFICE_PORT`). Either flag enables the API and overrides
that part of the address. The defaults are `127.0.0.1` and `8088`.
Use `GET /api/pairs` to check the service. The root path returns 404.

With the API enabled, you can start with `pairs = []` and no builders, then
add them through the API. Each pair's signing key must already be in the
process environment. Restart the service to load a new key.

## HTTPS

For HTTPS and `wss://` previews, supply a certificate and key. Connect using
the hostname on the certificate and allow that hostname with `--backoffice-host`.

```bash
tailscale cert pusher.your-tailnet.ts.net    # writes pusher.your-tailnet.ts.net.crt and .key
quote-updater --config config.toml --backoffice-ip 100.64.1.2 \
  --backoffice-host pusher.your-tailnet.ts.net \
  --backoffice-tls-cert pusher.your-tailnet.ts.net.crt \
  --backoffice-tls-key pusher.your-tailnet.ts.net.key
```

Supply both files via flags or `BACKOFFICE_TLS_CERT` and `BACKOFFICE_TLS_KEY`.
The certificate file is a PEM chain, server certificate first. The key must
be a matching, unencrypted PKCS#8, SEC1, or PKCS#1 PEM key. Startup and
`--check` validate both. The server supports TLS 1.2 and 1.3 without client
certificates. Omitting both files enables plain HTTP.

Renewal takes effect on new connections when a file's modification time or
size changes. If the new files fail validation, the server logs a warning
and keeps serving the last valid certificate. Open connections continue.

## Routes

| Route | What it does |
|---|---|
| `GET /api/pairs` | every pair, with what the updater is doing with it |
| `POST /api/pairs` | adds a pair (its `[[pairs]]` stanza, as JSON) |
| `GET /api/pairs/{key_env}` | one pair |
| `PUT /api/pairs/{key_env}` | replaces a pair's stanza |
| `DELETE /api/pairs/{key_env}` | removes a pair |
| `POST /api/pairs/{key_env}/halt` | stops a pair quoting, keeping it |
| `POST /api/pairs/{key_env}/resume` | clears a pair's halt |
| `POST /api/pairs/{key_env}/rearm` | brings back a pair its circuit breaker halted, trusting the current price |
| `POST /api/halt` | halts every pair |
| `POST /api/reload` | resumes the pairs halted through the API, then converges; a tripped pair stays halted |
| `GET /api/builders` | every builder, never with its `api_key` |
| `POST /api/builders` | adds a builder |
| `DELETE /api/builders/{name}` | removes a builder |
| `GET /api/settings` | `config_path`, `target` and `[settings]`, read-only |
| `GET /api/kinds` | the registered pricing kinds and their fields |
| `GET /api/guards` | the registered guard kinds and their fields |
| `GET /api/venues` | the venues a pair can read |
| `GET /api/lookup?token0=&token1=` | which exchanges list a token pair; saves nothing |
| `GET /api/preview?token0=&token1=` | a websocket of live venue mids; saves nothing |
| `GET /api/auth` | the Google client ID a page signs in with, or `null`; needs no sign-in |

## Pairs

`GET /api/pairs` returns each pair's config (`pair`), runtime `status`
(`live`, `halted`, `breaker_tripped`, or `not_running`), and a one-line
`pricing` summary.

- **Create** with `POST /api/pairs`. Send the `[[pairs]]` entry as JSON,
  including its tokens, unique `key_env`, pricing settings, sources, and
  any guards. New pairs start quoting. Omit `halted` and `halt_reason`.
- **Replace** with `PUT /api/pairs/{key_env}`. Edit the `pair` object from
  GET and send it in full. Omitted fields are cleared. Preserve `halted`
  and `halt_reason`. To change `tokens` or `key_env`, delete and recreate
  the pair.

```bash
curl -X POST -H 'Content-Type: application/json' http://100.64.1.2:8088/api/pairs -d '{
  "tokens": ["0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2", "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48"],
  "symbol": "ETHUSDC",
  "key_env": "UPDATER_KEY_WETH_USDC",
  "min_mid": "0.0001",
  "max_mid": "0.001",
  "max_deviation": "0.02",
  "pricing": {"kind": "feed", "delta": "0.0005"}
}'
curl -X POST -H 'Content-Type: application/json' http://100.64.1.2:8088/api/pairs/UPDATER_KEY_WETH_USDC/halt
curl -X DELETE http://100.64.1.2:8088/api/pairs/UPDATER_KEY_WETH_USDC
```

## Builders

`POST /api/builders` takes `name`, `endpoint`, `api_key`, and optionally
`disable_cross_region`. GET omits the key. Changing the list restarts
quoting pairs. At least one builder on the new list must connect.
[Builder changes and partial failures](./reloading#changing-the-builders)

## Kinds and venues

`GET /api/kinds` and `GET /api/guards` describe forms for registered kinds.
Each entry includes `kind`, `help_html`, and `fields`. Each field has a
`name`, `placeholder`, `hint`, and `type`. The legacy boolean `number` is true
when `type` is `number`.

| Field type | Send as |
|---|---|
| `text` | String, including numeric settings that a kind reads as strings |
| `number` | JSON number |
| `list` | Array of strings |
| `choices` | Array drawn from the field's `options` |
| `env` | Environment reference such as `{"env":"ONDO_API_KEY"}`. An inline value returns 422. |

`GET /api/venues` returns `venue`, `example`, `default_endpoint`, `polled`,
and `note` for each supported price source.

## Responses

A successful change returns `{"status":"applied","message":"..."}`. Adding a
pair or builder returns 201. A change already in progress finishes even if
the client disconnects.

A `partial` response means the new config was kept, but some pairs could
not start or switch feeds. Affected pairs may still use the old settings,
or be stopped if the old builder list is no longer safe to use. Check the
message, correct the problem, and reload. A rejected change restores the
previous file. [Reload behavior](./reloading)

Errors return `{"error":"..."}`.

| HTTP status | Cause |
|---|---|
| 400 / 415 | Malformed JSON / missing or incorrect JSON content type |
| 401 / 403 | Missing or invalid credentials / disallowed account, host, or origin |
| 404 | Unknown pair, builder, or route |
| 409 | Conflict, such as a duplicate key or a re-arm with no trip to clear |
| 422 | Unknown field, invalid setting, or rejected reload |
| 500 | Config write or rollback failed, or the updater is stopping. Check the message for the file's state. |
| 502 | Lookup could not read token symbols or reach an exchange |
| 503 | Sign-in is enabled and verification keys are still unavailable |

## Browser clients

- **Host.** All requests must use an IP address, `localhost`, or a hostname
  allowed by `--backoffice-host`, `BACKOFFICE_HOSTS` (comma-separated), or
  `[settings] backoffice_hosts`. List hostnames without scheme or port.
  A reverse proxy must forward the original `Host` and `Origin`.
- **Content type.** Every POST and PUT requires `Content-Type: application/json`,
  including requests with an empty body.
- **Origin.** A non-GET request with an `Origin` header must come from the
  API's own origin or an allowed UI origin. Scripts such as `curl` can omit
  the header. The preview WebSocket also checks its origin.
- **CORS.** Serve the UI at the API's origin, or allow its exact scheme,
  hostname, and port with `--backoffice-cors-origin` (repeatable) or
  `BACKOFFICE_CORS_ORIGINS` (comma-separated). Wildcards are rejected.
  Approved origins can use GET, POST, PUT, and DELETE with `Content-Type`
  and `Authorization`. An HTTPS UI needs an HTTPS API.

```bash
curl -X POST -H 'Content-Type: application/json' http://100.64.1.2:8088/api/reload
```

## Google sign-in (optional)

Create a dedicated Google OAuth client of type **Web application**. Register
the UI's HTTPS origin by hostname under **Authorized JavaScript origins**
(`http://localhost` works for development). This flow uses ID tokens and
requires neither a redirect URI nor a client secret.

Enable `--backoffice-google-client-id` (`BACKOFFICE_GOOGLE_CLIENT_ID`) and
allow at least one Workspace domain or verified email. Use
`--backoffice-allow-domain` / `BACKOFFICE_ALLOW_DOMAINS` for the token's
managed-domain claim (`hd`), or `--backoffice-allow-email` /
`BACKOFFICE_ALLOW_EMAILS` for individual addresses. The environment lists
are comma-separated. The updater rejects `gmail.com` as a Workspace domain
and requires the client ID and allowlist together.

```bash
quote-updater --config config.toml --backoffice-ip 100.64.1.2 \
  --backoffice-host pusher.your-tailnet.ts.net \
  --backoffice-tls-cert pusher.your-tailnet.ts.net.crt \
  --backoffice-tls-key pusher.your-tailnet.ts.net.key \
  --backoffice-cors-origin https://ui.your-tailnet.ts.net \
  --backoffice-google-client-id 1234-abc.apps.googleusercontent.com \
  --backoffice-allow-domain example.com
```

Clients can read `GET /api/auth` anonymously to discover the Google client
ID (`google_client_id` is null when disabled). For other requests, send the
ID token as `Authorization: Bearer <token>`, including for reads and local
scripts. A browser preview sends WebSocket subprotocols `["backoffice",
"bearer.<token>"]`. The server selects `backoffice` and validates the token
when the connection opens. An open preview may outlive the token.

The updater verifies the Google issuer, audience, RS256 signature, expiry,
and verified email. It needs outbound HTTPS to fetch Google's signing keys.
It caches them and retries failed refreshes. A token signed with a cached key
works during an outage. If no operator can authenticate, stopping the updater
withdraws all quotes. Change logs include the peer and signed-in email.

## The lookup and the preview

`GET /api/lookup?token0=&token1=` finds markets for a pair of token addresses.
See [price source selection](./price-sources#where-the-mid-comes-from-one-venue-or-several).

Open `/api/preview?token0=&token1=` as a WebSocket to see venue mids and the
weighted composite twice a second. Send a message with `type: "set"`, `venue`,
`symbol`, and `weight` to add or edit a source. Send `type: "remove"` and
`venue` to disconnect it. A weight change reuses the connection. Previews
connect from the updater host and never save changes. The limit is four
concurrent previews and one connection attempt per venue per preview every
two seconds.

## Halt, resume, and re-arm

A halt wakes the pair immediately and withdraws quotes from all its builders.
It proceeds even if the RPC is down or another change is pending. The updater
then persists `halted = true` and stops the pair. A halt during a concurrent
resume wins. The pair's settings and vault metrics remain available.

| What stopped quoting | How to start again |
|---|---|
| API halt | Resume the pair, or call `POST /api/reload` to resume all pairs halted through the API. |
| Application halt with a `halt_reason` | Resume that pair explicitly. A reload reports its reason and leaves it halted. |
| Circuit breaker | Verify the feed, then call the pair's `rearm` endpoint. The response identifies the trip and the new reference price when available. |

## Reload monitoring

`quote_updater_config_reloads_total` counts `rejected` and `partial` results.
They trigger `PusherConfigReloadFailed` and `PusherConfigReloadPartial`
respectively. `quote_updater_config_generation` advances only when all
configured pairs adopt the change. Removing a pair sets its gauges to NaN
and stops its counters. A shutdown during reload still withdraws quotes.
