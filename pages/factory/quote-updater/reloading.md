# Changing the config

The updater reads `config.toml` at startup. To change pairs or builders while
it runs, use the [backoffice API](./backoffice). An embedded updater can also
halt or resume a pair through `UpdaterHandle`.

The updater writes each config change to disk with mode `0600`. A rewrite
removes TOML comments. If validation or preflight fails, the updater restores
the previous file byte for byte. If only some pairs start successfully, it
keeps the change, reports `partial`, and retries the others on the next reload.

## Hand edits

Hand edits take effect at the next start. An API write preserves edits to
`target` and `[settings]` if the file still parses. It overwrites hand edits
to `[[pairs]]` and `[[builder]]`. If the file is unreadable as TOML, the updater
rewrites it from memory and reports that in its response.

```bash
$EDITOR config.toml
my-quote-updater --config config.toml --check
```

## Reloading

`POST /api/reload` applies the **in-memory** configuration again. It also
resumes pairs halted through the API that have no `halt_reason`. A binary
can trigger convergence with `UpdaterHandle::reload()`. The updater ignores
SIGHUP, including a systemd `ExecReload` that sends it.

| Pair configuration | Effect on a running pair |
|---|---|
| Unchanged | Keeps quoting without reconnecting. |
| Added or changed | Starts the new feed before replacing a running one. If the feed fails, an existing pair normally keeps its old config. |
| Removed | Withdraws the quote at every builder and stops the pair. |
| Tripped | Stays halted until that pair is re-armed. |

## Changing the builders

Each pair owns its builder connections. Changing the builder list restarts
every quoting pair. The updater tests the new list first and rejects the
change if no builder connects.

If a pair cannot rebuild after a builder was removed or edited, the updater
withdraws its old quotes and stops it. The response names the stopped pair.
If the change only added builders, the pair can keep using the old list.

## Pairs halted by their circuit breaker

A trip survives a reload, a builder change, and removal and re-addition of
the pair within the same process. A pair that trips during a rebuild stays
halted too. The backoffice reports `breaker_tripped`. Its alert remains
active while the configuration calls for that pair to quote.

After verifying the feed, call `POST /api/pairs/{key_env}/rearm` or
`UpdaterHandle::rearm(tokens)`. This runs preflight and starts that pair
from its current settings. The response and journal identify the trip and,
for a pair with a reference market, the mid it now trusts.

```text
reload: 1 restarted; [WETH/USDC] re-armed, trusting mid 0.000261, clearing the halt it took 14m ago on a 4.10% move from previous 0.000251 to 0.000261 (limit 2.00%)
```

Re-arming leaves the config file untouched. The API returns 409 for a pair
that has no trip or is halted with `halted = true`. Resume a manual halt
through the pair's `resume` endpoint. The handle also refuses a manual halt
and reports zero restarts for a healthy pair. Without a backoffice or handle,
recovery requires a process restart, which resets **all** breakers.

## What needs a restart

Restart for changes to `target`, any `[settings]` key, command-line options,
or environment variables. In particular, systemd reads `EnvironmentFile` at
process start. Adding a pair live works only if its signing key is already
in the process environment. `GET /api/settings` shows the startup settings.
