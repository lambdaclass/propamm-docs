# Tokenized stocks

A stock pair trades an issuer's ERC-20 token against USDC. Use the
`ondo` source to read the Ondo Global Markets token price, which includes
its share multiplier and timestamp. A pricing model such as `feed` sets the
spread. A stock pair also needs guards for events a price feed alone cannot
show.

| Guard | When it withdraws |
|---|---|
| `ondo` | Disallowed trading session, active asset event, stale status, or an upcoming corporate action. For tokens in `SyntheticSharesOracle`, it also checks scheduled on-chain actions and multiplier disagreement. |
| `us_market_hours` | Outside the configured NYSE trading calendar, including holidays and early closes, or after `listed_through`. |
| `ondo_token` | Token paused, vault or pool blocked or sanctioned, or a simulated `transferFrom(vault, vault, 0)` from the pool reverts. |

The `ondo` guard checks events under both token symbol and stock ticker.
Supply `ticker` if the API omits it. For multiplier changes the guard
withdraws `pause_lead_secs` before the start, or immediately if no start
is given. Other listed events block quoting from their start. The config
also sets `max_status_age_secs` and `max_multiplier_gap`. If the on-chain
oracle has no entry for a token, the build reports it and skips those two
on-chain checks until the next reload.

The default Ondo session is `regular`. With the calendar guard this means
09:30–16:00 New York time on trading days (13:00 on early closes). To quote
extended sessions, omit the calendar guard and explicitly allow supported
sessions in `sessions` (`premarket`, `postmarket`, `overnight`, or
`offhours`). After a gap longer than 30 seconds, the tick-to-tick breaker takes the
first new price as its reference.

## Registering the kinds

```rust
Updater::builder()
    .us_market_hours()                                        // the NYSE calendar guard
    .stock_issuer(quote_updater::stocks::issuers::ondo::Ondo)  // "ondo" and "ondo_token"
```

Register both guards from your binary as shown. The issuer registration adds
`ondo` and `ondo_token`, and its price source is already available. Keep the
`us_market_hours` name for the calendar alerts. See
[`examples/stocks.rs`](https://github.com/lambdaclass/propamm-factory/blob/main/quote-updater/examples/stocks.rs).

## Run a stock pair

You need:

- an Ondo GM API key (partner-only, through Ondo's onboarding) in `ONDO_API_KEY`, which the
  `ondo` venue reads and the `ondo` guard's stanza names;
- the pair's updater key in the variable its `key_env` names, registered on your PropAMM;
- a vault holding the stock token and USDC, with approvals for the PropAMM on both;
- the pair on the PropAMM (`addPair`), as for any pair ([Deploy a PropAMM](/factory/production)).

Start with [the stock pair config](https://github.com/lambdaclass/propamm-factory/blob/main/example/config.stocks.toml).
Enter the Ondo market symbol manually and confirm its price in the preview.
Set the pricing kind, price band, breaker, and guards. In the Ondo guard,
reference the secret as `{ env = "ONDO_API_KEY" }`. Validate the file before
starting the updater. To add a pair live, send the pair entry as JSON to
`POST /api/pairs`.

```bash
cd example && cargo run --release -- --config config.toml --check
```

`min_mid`/`max_mid` are in the lane's orientation, the number `--check`'s mid column prints:
USDC per token when the stock token's address sorts before USDC's, as AAPLon's does, and
token per USDC when it sorts after.

Keep the `holidays`/`early_closes` lists current from
[NYSE's calendar](https://www.nyse.com/markets/hours-calendars), and `listed_through` with
them. The example lists them through 2027; `PusherStockCalendarEnding` warns a month out,
and `PusherStockCalendarEnded` says when the pair has stopped quoting for it.

## Layout

In `quote-updater/src/stocks/`, `ports.rs` defines the issuer inputs
(`PriceSource`, `Valuation`, optional `MarketStatus`, and `Restrictions`).
Use constructors such as `Price::new` and `Shares::new` for their
non-exhaustive result types. The `Issuer` trait is in `mod.rs`.

`status.rs`, `guard.rs`, and `hours.rs` implement the shared checks.
`issuers/ondo/` contains Ondo's adapters. Its price feed lives alongside the
other venues in `src/venues/ondo.rs`. Mock contract reads in `chain.rs` with
`testing::FakeChain` and HTTP reads with `testing::MockApi`. The
`quote_updater::poll` module provides polling intervals, timestamps, and
rate-limited failure logging.

## Adding another issuer

The safety checks are the same for every issuer; only where each answer comes from changes.
[`quote-updater/examples/issuer.rs`](https://github.com/lambdaclass/propamm-factory/blob/main/quote-updater/examples/issuer.rs) is a whole one,
`acme`, written against the public API alone the way a crate of your own is, and compiled
with the workspace, so that path cannot close unnoticed. An issuer is:

1. its price as a venue, a module under `quote-updater/src/venues/` (`ondo.rs` is the
   template: a polled connection and a parser answering `Quote::Mid` with the issuer's
   stamp) and a `VenueId` variant, which lives in the library since the venues are an enum;
2. its adapters, one per port it answers, under `quote-updater/src/stocks/issuers/<issuer>/`
   or in a crate of your own: a `PriceSource` answering `Fetched::new(Price::new(..))`, a
   `Valuation` answering `Some(Shares::new(k))` (its `action` set for a scheduled corporate
   action), or `None` for a token it does not list, a `MarketStatus` if the issuer reports one, whose reader a task of yours keeps
   current (built from `quote_updater::poll`'s `every` and `Failures`, so it reads and logs
   like the core's own), and `Restrictions` answering the token's rules. Reads of the chain
   go through `stocks::chain::Calls` and its helpers; a test answers them with
   `testing::FakeChain`, and an HTTP API with `testing::MockApi`;
3. a config struct for its `[[pairs.guards]]` stanza, `#[serde(deny_unknown_fields)]`, that
   fills the core's `Stanza` (`Stanza::new(kind, source, symbol)` carries the core's
   defaults; set the keys your kind lets the operator change) and is checked with
   `Settings::new` plus its own rules;
4. a unit struct implementing `QuoteGuardFactory` over that config (its `build` hands
   `Adapters::new(prices, valuation)`, with `status` set when the issuer reports one, to
   `status::build`) and `Issuer`, which names its two kinds and gives the token guard:
   `RestrictionGuardFactory::new(issuer, closure)` for a design whose rules the core's guard
   reads through `Restrictions`, the closure carrying any setting the rules need;
5. `fields()` and `form_help()` on the factory, which the backoffice API lists
   (`GET /api/guards`) for a front end to draw the guard's form from. The round-trip test
   beside `Ondo` is the template (`testing::assert_fields_round_trip`): every declared
   field is a key the config reads, and the example stanza survives the fields unchanged;
6. for a token design of its own, a Solidity test of PropAMM against it. In this repository
   that is a mock under `contracts/test/mocks/` and a test inheriting
   `PropAMMStockTokenTest` (`PropAMMOndoToken.t.sol` is the template); from another
   repository, copy that suite. It takes a token on either side of USDC's address and of any
   decimals, and assumes a plain ERC-20 with no transfer fee and no rebasing, like Ondo's; a
   token that isn't one needs a look at PropAMM itself first.

Then one line in the binary, `.stock_issuer(Yours)` after `.us_market_hours()`. Nothing in
the core or the builder changes.

A design whose answers the ports cannot carry yet extends the port first, with a fake of the
new answer in the core's tests. Two cases we already expect: a token whose corporate actions
take effect at an instant rather than under a pause the issuer lifts, and a source that prices
only the stock.

## Smoke test

`e2e/stocks/run.sh` runs the example binary against anvil, mock Ondo contracts
(`contracts/test/mocks/MockOndoStack.sol`, one contract per role, each answering only for what
it holds) and a mock of Ondo's API (`e2e/stocks/ondo_api.py`). It checks that:

1. `--check` passes on the example config, and with the pair halted;
2. it fails on a wrong key, and passes, saying so, on a token the oracle does not list;
3. it names each refusal Ondo's stack holds (the token paused, the vault blocklisted, the
   PropAMM sanctioned), found where Ondo keeps them, and withdraws on a refusal none of
   them holds, which only the transfer the guard tries finds;
4. one node-mode push lands and PropAMM quotes Ondo's price less the delta;
5. an event Ondo files under the stock's ticker withdraws the quote, which `--check` says
   since the guard judges once at its build.

It needs Foundry and Python 3, and no network. CI runs it in the `stocks-smoke` job.

```bash
bash e2e/stocks/run.sh
```
