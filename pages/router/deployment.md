# Deployment

## Prerequisites

- [Foundry](https://book.getfoundry.sh/getting-started/installation) installed.
- Node.js installed (required by `openzeppelin-foundry-upgrades` for storage layout validation during upgrades).
- A mainnet RPC URL (Infura, Alchemy, etc.) exported as `MAINNET_RPC_URL`.

## Deploying the router

For local development, fork mainnet so the router can call the deployed
pAMMs and Uniswap V3. Start Anvil with your mainnet RPC endpoint.

```bash
anvil --fork-url "$MAINNET_RPC_URL"
```

In a second terminal, set `RPC_URL` to `http://127.0.0.1:8545` for the fork.
Run `scripts/Deploy.s.sol` from the router repository. It deploys the proxy
and access manager, then calls `configureRouter(proxy)` once to assign
permissions. [Roles and delays](/router/access-manager#roles-and-delays)

Set these accounts before running the script.

- `ROUTER_ADMIN` — bootstrap admin of the manager; **must be the account you broadcast from**, since `configureRouter` and the handoff are admin-gated.
- `ROUTER_UPGRADER` — holder of `UPGRADER_ROLE`.
- `ROUTER_GUARDIAN` — holder of `GUARDIAN_ROLE`.

Optional (with defaults): `ROUTER_RESUMER` (defaults to `ROUTER_UPGRADER`), `ROUTER_LISTER` (defaults to `ROUTER_UPGRADER`), `GOV_ADMIN` (governance multisig to receive `ADMIN_ROLE`), `ADMIN_EXEC_DELAY` (7 days), and `RENOUNCE_BOOTSTRAP` (when `true`, the bootstrap admin renounces `ADMIN_ROLE` after the handoff). If `GOV_ADMIN` is omitted, `ROUTER_ADMIN` remains a delay-0 master key — hand it off and renounce it for production.

For a production handoff, set `GOV_ADMIN` and `RENOUNCE_BOOTSTRAP=true`.

```bash
export ROUTER_ADMIN=0x...      # broadcaster
export ROUTER_UPGRADER=0x...   # upgrader multisig
export ROUTER_GUARDIAN=0x...   # guardian multisig
export GOV_ADMIN=0x...         # governance multisig
export RENOUNCE_BOOTSTRAP=true
forge clean && forge script scripts/Deploy.s.sol \
    --broadcast \
    --rpc-url $RPC_URL \
    --private-key $DEPLOYER_KEY
```

`$DEPLOYER_KEY` must correspond to `ROUTER_ADMIN`.

A new router starts with an empty venue whitelist. Have a listing-role holder add each pAMM before routing trades to it. [Venue addresses](/router/contract#deployed-contracts)
