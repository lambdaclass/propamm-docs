# Pausing and upgrades

## Pausing the contract

A new router starts unpaused. A guardian can call `pause()` immediately.
Swaps then revert with `EnforcedPause`. Quote functions remain callable.
To resume, the resumer schedules `unpause()` and executes it once ready.
[Roles and delays](/router/access-manager#roles-and-delays)

## Upgrading the contract

The upgrader schedules `upgradeToAndCall` on the access manager. Before
scheduling, check which configuration your proxy already has.

- **Proxy from the enum-based router.** Its venue whitelist is empty and
  its global fee may be zero. A zero fee makes the Uniswap fallback unusable.
  If swaps could arrive during migration, pause across the upgrade and
  configuration window. The upgrader sets `setFallbackFee(3000)` and uses
  `setPairFees` for USDT/USDC (100), USDT/WETH and USDC/WETH (500).
  The listing-role holder adds the [venue addresses](/router/contract#deployed-contracts).
- **Version 2 proxy moving to split routing.** Pass `initializeV3()` as the
  upgrade payload to set `maxSplitVenues = 20` atomically. Without it the
  new slot reads as zero and split swaps revert while any venue is listed.
  Version 3 is already initialized on a fresh deployment.
- **Manager configured before the split-cap setter existed.** An admin must
  [assign its selector to the upgrader](/router/access-manager#managers-configured-before-setmaxsplitvenues-existed)
  before that role can change the cap.

## Writing a new implementation

Place the new implementation under `src/` (for example `src/PropAMMRouterV2.sol`). It must:

1. **Preserve the storage layout.** Only append new storage variables at the end. Never reorder, rename, or remove existing storage slots.
2. **Include the `@custom:oz-upgrades-from` annotation** pointing to the previous contract name. This is what triggers automatic storage-layout validation by `openzeppelin-foundry-upgrades`.
3. **Use `reinitializer(n)`** (not `initializer`) if the new version needs to initialize new state, where `n` is the next version number. The router is at version 3 (`initializeV3`), so the next one is `reinitializer(4)`. Also raise `initialize`'s own `reinitializer(3)` to `n` and have it seed the new state, so a fresh deploy lands on the latest version and the upgrade-only reinitializer can never run on it.

Example skeleton:

```solidity
/// @custom:oz-upgrades-from PropAMMRouter
contract PropAMMRouterV4 {
    uint256 private _newField; // appended at the end of storage

    function initializeV4(uint256 newField_) public reinitializer(4) {
        _newField = newField_;
    }
}
```

## Running the upgrade

Because upgrades carry an execution delay, the flow is two steps:

**1. Schedule** with `scripts/Upgrade.s.sol`. It deploys and upgrade-safety-validates the new implementation via `Upgrades.prepareUpgrade` (without applying it), then schedules the `upgradeToAndCall` on the manager. It logs the new implementation address, the operation id, the timestamp at which it becomes executable, and the exact `EXEC_TARGET` / `EXEC_DATA` to use in step 2.

It reads:
- `ACCESS_MANAGER`: the `RouterAccessManager` address (logged by `Deploy.s.sol`).
- `ROUTER_PROXY`: address of the deployed proxy to upgrade.
- `ROUTER_IMPL_NAME`: filename of the new implementation in `src/` (e.g. `"PropAMMRouterV2.sol"`).
- `ROUTER_IMPL_REFERENCE` (optional): reference contract for storage-layout validation, unless the new implementation carries an `@custom:oz-upgrades-from` annotation.
- `UPGRADE_CALLDATA` (optional): the reinitializer call to run as part of the upgrade, as 0x-prefixed calldata. Default: empty. **Required for the upgrade of the live proxy to this release:** `UPGRADE_CALLDATA=$(cast calldata "initializeV3()")`.

```bash
export ACCESS_MANAGER=<manager address logged by Deploy.s.sol>
export ROUTER_PROXY=<proxy address logged by Deploy.s.sol>
export ROUTER_IMPL_NAME=PropAMMRouterV2.sol
export UPGRADE_CALLDATA=$(cast calldata "initializeV3()")   # live proxy -> this release only
forge clean && forge script scripts/Upgrade.s.sol \
    --broadcast --rpc-url $RPC_URL --private-key $UPGRADER_KEY
```

**2. Execute** with `scripts/Execute.s.sol` once the delay has elapsed, using the `EXEC_TARGET` / `EXEC_DATA` logged in step 1:

```bash
export ACCESS_MANAGER=<manager address>
export EXEC_TARGET=<proxy address>
export EXEC_DATA=<calldata logged by Upgrade.s.sol>
forge script scripts/Execute.s.sol \
    --broadcast --rpc-url $RPC_URL --private-key $UPGRADER_KEY
```

`$UPGRADER_KEY` must hold `UPGRADER_ROLE`, and **the same account must run both steps** — the scheduled operation is keyed by `(caller, target, data)`. Alternatively, after the delay the upgrader can call `upgradeToAndCall(newImpl, payload)` on the proxy directly, with the exact `payload` that was scheduled; the `restricted` modifier consumes the schedule.
