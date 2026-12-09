# Contracts

## PropAMMFactory

`PropAMMFactory` creates PropAMM instances. One call does it:

```solidity
createPropAMM(owner, oracle, updaters, pairs)
```

`owner` manages the instance afterwards, `oracle` is the priority update registry it reads
prices from, `updaters` are the addresses allowed to publish prices, and `pairs` is a list of
`(token0, token1, vault)`: the two tokens and the wallet that holds the inventory for that
pair. Each pair can have its own vault.

The factory has an owner of its own, set when it is deployed, whose one power is
`disableCreation`: it stops `createPropAMM` for good and emits `CreationDisabled`. Nothing turns
creation back on. Instances already created keep working, and the factory's owner has no say
over them.

## PropAMM

`PropAMM` is the instance. The owner can add and remove pairs (`addPair`, `setPairVault`),
add and remove updaters (`addUpdater`, `removeUpdater`, and `removeUpdaterFrom` for a registry
the instance has moved away from), point it at another registry (`setOracle`) and pause it. Traders call `swap`;
anyone can call `quote` and `isActive` to see what a trade would get.

## Pausers

The owner can also add pausers (`addPauser`, `removePauser`): accounts that can `pause`, and
do nothing else. They are meant for an owner that is slow to act, such as a multisig, so any one
of several keys can stop quotes and swaps at once. Only the owner can `unpause`. `isPauser`
answers for one account; there is no on-chain list, so the instance's `PauserAdded` and
`PauserRemoved` logs are the record of who holds the role.

Pausers retain their role after an ownership transfer. Review them before a
handoff and revoke them before renouncing ownership, since only an owner can
lift a pause. Older implementations, including the one the documented mainnet
factory deploys, require an owner upgrade before `addPauser` is available.

## Changing registries

From the owner account, list the authorized signers on the old registry,
call `setOracle(newRegistry)`, then authorize each signer on the new registry
with `addUpdater`. Changing registries leaves the old authorizations in place.
Revoke them with `removeUpdaterFrom(oldRegistry, signer)`. The first mainnet
registry (`0xDa7AfeeD01fe…8C5F`) has a known vulnerability. Keep the pool
pointed at the new registry when revoking old signers.

Set `registry` in the updater config, run `--check`, and restart the updater
with the new settings. Quotes resume when a fresh update lands on the new
registry.

## Prices

A price is good for one block. The instance asks the registry for the update stamped with the
current block's timestamp and checks the stamp on the answer, so a registry that keeps no such
window and hands back an older update is refused rather than priced from. The check is only as
good as the stamp: a registry that misreports its timestamps is believed, as the registry is for
the price itself. One block means one timestamp: on a chain whose blocks can share a timestamp
an update is good for all of them, and before deploying on one the updater should publish the
block number in an extra slot for the instance to require. The registry keeps timestamps in 32
bits, which run out on 7 February 2106; this implementation is not meant to quote past that date.

## Swaps and quotes

`swap` reverts rather than settle a trade that moves nothing or loses its output: an `amountIn`
of zero, an input worth less than one wei of the output token, and a `recipient` that is the zero
address or the pair's own vault. The instance itself is a valid recipient: a router taking two
hops on one instance names it for the first hop, and the output is then in place as the second
hop's input. `swap` cannot be re-entered from a token's transfer; one swap after another in the
same transaction is fine.

`isActive` answers true when `quote` has what it needs to price the pair: the instance is not
paused, the pair is listed, the registry holds this block's update for it with a `delta` below
one and a `mid` that is not zero, and the vault holds some of the output token. It never reverts
and is not told a size, so a quote for a real amount can still fail on the vault's balance, and a
swap on its allowance.

Keep inventory in the vault. A standalone transfer to the pool leaves tokens
any caller can swap. Transfer fees can reduce what the vault receives, and
tokens that round transfers (such as stETH) can deliver a few wei less than
the quoted amount.

## Events

An instance logs the configuration it starts with: `initialize` emits `OracleChanged`, an
`UpdaterAuthorized` per updater and a `PairAdded` per pair, the events later changes emit. The
exception is an instance created by an earlier implementation and upgraded to this one, which
never logged its oracle or its first updaters; for it the registry's own log is the record.
`setOracle` moves no updaters, which is why each updater event names the registry it was made
on. The factory's `PropAMMCreated` names the instance, its creator, its owner, the oracle and the
updaters. `setPairVault` to the vault a pair already has reverts, and so do `setOracle` to
the registry the instance already reads, `addPauser` of a pauser it already has and
`removePauser` of an account that is not one, like `removePair` of a pair that is not listed: no
event reports a change that did not happen.

## Split routing: `IPropAMMFillable`

Instances also implement `IPropAMMFillable`, advertised through ERC-165, which
`PropAMMRouter`'s split routing (`swapSplitV1`) prices a venue with in one call:
`quoteFillable(tokenIn, tokenOut, amountIn)` answers with how much of the order the pair's vault
can fill (the lesser of its output-token balance and its allowance to the instance) and what that
part pays, so an order larger than the vault still routes its fillable part here. The router
reads every capacity before any leg fills, so two instances it lists must not fill the same
output token from the same vault: when one instance replaces another, take the old one off the
router's venue list first.

## Source and tests

Sources and tests are in [`contracts/`](https://github.com/lambdaclass/propamm-factory/tree/main/contracts/). `make test` runs the tests, and
`make mutants` checks the tests themselves: it plants one bug at a time in the contracts and
fails if any of them goes unnoticed.
