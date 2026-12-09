# Deploy a PropAMM

This guide deploys a WETH/USDC pool on Ethereum mainnet and starts its quote
updater. You'll need Foundry's `cast`, a mainnet RPC endpoint, a builder API
key, and a server with Docker Compose.

## 1. Create and fund the pool

Set `RPC_URL` to your mainnet endpoint and choose three addresses:

- `OWNER` manages the pool. This can be a multisig.
- `VAULT` holds the WETH and USDC used to fill trades.
- `UPDATER` signs price updates for this pair. Use a dedicated wallet and fund it with ETH for gas.

Run the following command with a funded deployer account. It creates the pool
and authorizes the updater in the same transaction.

```bash
FACTORY=0xb5bD6AbeaDc61ea6E9E73ce15B66dE156BB80B8d
REGISTRY=0xDa7AfEeD021EAFC1c1Af9C362dE477DaD0396B81
WETH=0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2
USDC=0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48

cast send "$FACTORY" "createPropAMM(address,address,address[],(address,address,address)[])" \
  "$OWNER" "$REGISTRY" "[$UPDATER]" "[($WETH,$USDC,$VAULT)]" \
  --rpc-url "$RPC_URL" --interactive
```

Copy `propAmm` from the factory's `PropAMMCreated` event in the receipt.
Keep the trading inventory in the vault. **From the vault**, approve this
pool address to spend both WETH and USDC up to the amounts you intend to trade.

## 2. Configure the quote updater

On the server, start from a clone of [propamm-factory](https://github.com/lambdaclass/propamm-factory).

```bash
cd deploy
cp .env.example .env
cp config.example.toml config/config.toml
cp alertmanager/slack-webhook.example alertmanager/slack-webhook
```

| File | What to set |
|---|---|
| `.env` | Set `RPC_URL` and `UPDATER_KEY_WETH_USDC` (the private key for `UPDATER`). Set the Postgres and Grafana passwords. Keep the backoffice and Grafana on loopback or a private IP. Clear `RPC_WS_URL` if you use HTTP polling. |
| `config/config.toml` | Set `target` to the new pool address. Enter your builder's endpoint and API key. Keep the WETH/USDC pair, review its spread and price limits, and remove the sample USDC/USDT pair. |
| `alertmanager/slack-webhook` | Enter the Slack webhook that should receive alerts. |

## 3. Start quoting

```bash
docker compose build
docker compose run --rm updater --check
```

The check previews the WETH/USDC price and reports the signer's authorization
and ETH balance. Once it passes, start the services.

```bash
docker compose up -d
docker compose logs --tail=50 updater
```

Look for `quoting with N/M builders live` with at least one connected builder.
Open Grafana on port 3000 at `GRAFANA_BIND` to follow quotes and landings.
A builder acknowledgment confirms receipt. A landing means an update made it
on-chain.
