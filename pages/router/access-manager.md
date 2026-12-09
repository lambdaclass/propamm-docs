# Access manager

`RouterAccessManager` assigns a role to each administrative router function.
A grant sets the account's execution delay for that role. With zero delay,
call the router directly. With a delay, schedule the call on the manager,
wait, then execute it from the same account with identical calldata.
[Manager contract](https://github.com/lambdaclass/propamm-router-contracts/blob/main/src/RouterAccessManager.sol)
· [OpenZeppelin AccessManager](https://docs.openzeppelin.com/contracts/5.x/access-control#access-management)

## Roles and delays

Role IDs are `uint64`. Two are inherited from OpenZeppelin: `ADMIN_ROLE = 0` (can manage the policy itself) and `PUBLIC_ROLE = 2**64-1` (everyone; unused here). The router-specific catalog:

| Role | ID | Execution delay | Governs (selectors on the router) |
|---|---|---|---|
| `UPGRADER_ROLE` | 1 | `UPGRADE_DELAY` = **7 days** | `upgradeToAndCall`, `setFallbackSwapRouter`, `setFallbackQuoter`, `setFallbackFee`, `setPairFee`, `setPairFees`, `setMaxSplitVenues`, `rescueTokens` |
| `GUARDIAN_ROLE` | 2 | **0 (instant)** | `pause` |
| `RESUMER_ROLE` | 3 | `RESUME_DELAY` = **1 day** | `unpause` |
| `LISTING_ROLE` | 4 | `LISTING_DELAY` = **1 day** | `addVenue`, `removeVenue` |
| `ADMIN_ROLE` | 0 | per-grant (bootstrap admin: 0; governance: `ADMIN_EXEC_DELAY`, default 7 days) | the manager itself: `grantRole`, `revokeRole`, `setTargetFunctionRole`, `setTargetAdminDelay`, `configureRouter`, … |

The table shows constructor grants. On an existing deployment, use the
account's actual grant and the scheduled ready time. Changing the router's
selector mappings or target admin delay is itself subject to its seven-day
`ADMIN_DELAY`.

Initializers use OpenZeppelin's version checks. An upgrade that needs
`initializeV3()` runs it as the payload of the restricted `upgradeToAndCall`.
[Upgrade procedure](/router/operations)

### Managers configured before `setMaxSplitVenues` existed

`configureRouter` is one-shot, so a manager that ran it before v2 (the live mainnet one) has **no mapping for `setMaxSplitVenues`**. An unmapped selector falls back to `ADMIN_ROLE`, so the `UPGRADER_ROLE` holder cannot even schedule it. To bring such a manager in line with the codified policy, an `ADMIN_ROLE` holder schedules and then executes, on the manager itself:

```bash
SEL=$(cast sig "setMaxSplitVenues(uint256)")
WIRE=$(cast calldata "setTargetFunctionRole(address,bytes4[],uint64)" $ROUTER_PROXY "[$SEL]" 1)
cast send $ACCESS_MANAGER "schedule(address,bytes,uint48)" $ACCESS_MANAGER $WIRE 0 --private-key $ADMIN_KEY
# ... ≥ max(admin's execution delay, router's ADMIN_DELAY = 7 days) later:
cast send $ACCESS_MANAGER "execute(address,bytes)" $ACCESS_MANAGER $WIRE --private-key $ADMIN_KEY
cast call $ACCESS_MANAGER "getTargetFunctionRole(address,bytes4)(uint64)" $ROUTER_PROXY $SEL   # 1
```

The wiring can be scheduled alongside the upgrade: mapping a selector the live implementation does not have yet is harmless.

## How to call each function

### Instant path (zero execution delay)

Only `pause()` qualifies. The `GUARDIAN_ROLE` holder calls the router directly:

```solidity
PropAMMRouter(proxy).pause();
```

The pause takes effect in that transaction.

### Delayed path (everything else)

Every other restricted function is held by a role with a non-zero execution delay, so a direct call to the router **reverts** with `AccessManagedRequiredDelay`. The flow is always the same two steps, both **from the same account** (the role holder):

**1. Schedule** the exact call on the manager:

```solidity
bytes memory data = abi.encodeCall(PropAMMRouter.unpause, ());
// when = 0 means "earliest allowed": block.timestamp + the caller's execution delay.
(bytes32 operationId, uint32 nonce) = manager.schedule(address(proxy), data, 0);
```

`when` may also be an explicit timestamp, as long as it is at least `block.timestamp + delay`. `manager.getSchedule(operationId)` returns the timestamp at which the operation becomes executable.

**2. Execute** once the delay has elapsed. Two equivalent options:

```solidity
// (a) through the manager, with the identical calldata:
manager.execute(address(proxy), data);

// (b) directly on the router — the `restricted` modifier detects and
//     consumes the matching schedule:
PropAMMRouter(proxy).unpause();
```

Key mechanics to be aware of:

- **Operations are keyed by `(caller, target, data)`** — `operationId = keccak256(abi.encode(caller, target, data))`. The account that schedules **must** be the account that executes, and the calldata must match byte-for-byte. Argument changes mean a different operation.
- **Operations expire.** An operation is executable from its `when` timestamp until `when + expiration()` (OpenZeppelin default: **1 week**). Past that, execution reverts with `AccessManagerExpired` and the call must be re-scheduled.
- **Scheduling is not consent by anyone else.** Anything a role holder schedules will be executable after the delay unless cancelled. Monitoring `OperationScheduled` events on the manager is how the public (and the team) audits pending changes.
- **Cancelling:** `manager.cancel(caller, target, data)` can be called by the scheduler themselves, an `ADMIN_ROLE` holder, or a *guardian of the scheduler's role* (`setRoleGuardian`; none configured by default — admins and the scheduler are the cancellers in practice).
- **One pending instance per operation id.** Re-scheduling the same `(caller, target, data)` while one is pending reverts with `AccessManagerAlreadyScheduled`; cancel first or wait for expiry.

### Command-line example

A listing-role holder can add a venue with the same two calls. For an upgrade
or a multisig, see [Pausing and upgrades](/router/operations) or
[Safe operations](/router/safe-operations).

```bash
DATA=$(cast calldata "addVenue(address)" $VENUE)
cast send $ACCESS_MANAGER "schedule(address,bytes,uint48)" $ROUTER_PROXY $DATA 0 \
  --private-key $LISTER_KEY
# ... ≥ 1 day later:
cast send $ACCESS_MANAGER "execute(address,bytes)" $ROUTER_PROXY $DATA \
  --private-key $LISTER_KEY
```

## Managing the policy itself (`ADMIN_ROLE`)

The manager is its own target: role and policy management go through `ADMIN_ROLE`, subject to that holder's own execution delay (so a governance admin granted with a 7-day delay must also schedule-then-execute its `grantRole` / `setTargetFunctionRole` calls on the manager).

- **Granting / revoking roles:** `grantRole(roleId, account, executionDelay)` / `revokeRole(roleId, account)`. The `executionDelay` passed at grant time is what gates that account's restricted calls. Multiple accounts can hold the same role with different delays.
- **Changing an account's delay:** re-`grantRole` with the new delay. *Decreasing* a delay does not take effect immediately — it phases in after the old delay's worth of setback, so a compromised holder can't shorten their own waiting period instantly. Increases apply immediately.
- **Re-gating the router:** `setTargetFunctionRole(router, selectors, role)` and `setTargetAdminDelay(router, delay)` are themselves subject to the router's target admin delay (`ADMIN_DELAY` = 7 days; delay changes phase in after `minSetback()` = 5 days).
- **Role labels:** the constructor emits `RoleLabel` for UPGRADER/GUARDIAN/RESUMER/LISTING — cosmetic, for explorer and dashboard discoverability.

## Deployment and bootstrap

[`scripts/Deploy.s.sol`](https://github.com/lambdaclass/propamm-router-contracts/blob/main/scripts/Deploy.s.sol) runs the deployment in this order.

1. **Deploy the manager.** The constructor takes the five role holders (`initialAdmin`, `upgrader`, `guardian`, `resumer`, `lister`) and grants the four router roles immediately (grant delay 0) with their codified execution delays. `initialAdmin` gets `ADMIN_ROLE` with **zero** delay — a temporary master key used only for bootstrap.
2. **Deploy the router proxy** with the manager as its authority (`initialize(..., address(manager))`).
3. **`configureRouter(proxy)`** — one-shot. Wires every restricted selector to its role (using internal setters, so the bootstrap is instant) and sets the router's `ADMIN_DELAY`. The `routerConfigured` flag guarantees it can never be re-run to re-gate around the delay; all later policy changes go through the standard delayed `AccessManager` interface.
4. **Governance handoff (optional but required for production).** If `GOV_ADMIN` is set, it receives `ADMIN_ROLE` with `ADMIN_EXEC_DELAY` (default 7 days), and with `RENOUNCE_BOOTSTRAP=true` the bootstrap admin renounces. Until it renounces the role, the bootstrap account retains administrator privileges without a per-grant execution delay. Hand off and renounce as soon as the deployment is verified.
