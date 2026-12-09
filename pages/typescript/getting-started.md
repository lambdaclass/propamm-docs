# Getting started

[Install the SDK](/typescript/installation) and connect to an Ethereum RPC endpoint.
This example quotes 1 ETH for USDC, allows 0.5% slippage, and waits for the swap receipt.

## Quote and swap

```ts
import { ContractClient } from "propamm/client";
import { PropAmmRouter } from "propamm/router";
import { ETH_SENTINEL, USDC } from "propamm/common/tokens";
import { applySlippage, deadlineIn, formatUnits, parseEther } from "propamm/common/helpers";
import { mainnet } from "propamm/common/chains";
import { privateKeyToAccount } from "propamm/common/accounts";

const account = privateKeyToAccount("0x...");
const client = ContractClient.fromRpc({
  rpcUrl: "https://...",
  chain: mainnet,
  account, // omit for a read-only client (quotes and views still work)
});
const router = new PropAmmRouter(client);

const amountIn = parseEther("1");
const { amountOut } = await router.quote(ETH_SENTINEL, USDC, amountIn);

const result = await router.swapAndWait({
  tokenIn: ETH_SENTINEL,
  tokenOut: USDC,
  amountIn,
  amountOutMin: applySlippage(amountOut, 50), // quote - 0.5%
  recipient: account.address,
  deadline: deadlineIn(300), // now + 5 min
});
console.log(`received ${formatUnits(result.amountOut, 6)} USDC via ${result.executedVenue}`);
```

`PropAmmRouter`'s second argument is optional: it defaults to the mainnet
`PropAMMRouter` deployment (exported as `MAINNET_ROUTER`). Pass an explicit
address to target a testnet or local-fork deployment.

The SDK applies maker state overrides when quoting. With `ETH_SENTINEL` as input,
it attaches the ETH to the transaction. For ERC-20 input, [approve the router](/typescript/router/approve) first.

## Browser wallets

Use `ContractClient.fromClients` with the connected wallet's viem clients.
The public client reads and quotes. The wallet client signs swaps.

```ts
import { ContractClient } from "propamm/client";
import { usePublicClient, useWalletClient } from "wagmi";

const publicClient = usePublicClient();

const { data: walletClient } = useWalletClient();

const client = ContractClient.fromClients({ publicClient, walletClient });
```

`walletClient` is `undefined` until a wallet connects; omit it (pass only
`publicClient`) for a read-only client that can still quote and read views.
