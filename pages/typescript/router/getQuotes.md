# getQuotes

Quote each whitelisted venue for the same input amount, using one maker
state snapshot. Supply `venues` to check a smaller set.

```ts
getQuotes(tokenIn: Address, tokenOut: Address, amountIn: bigint, opts?: QuoteOptions): Promise<Quote[]>
```

## Usage

::: code-group

```ts [example.ts]
import { parseEther } from "propamm/common/helpers";
import { ETH_SENTINEL, USDC } from "propamm/common/tokens";
import { router } from "./config";

const quotes = await router.getQuotes(ETH_SENTINEL, USDC, parseEther("1"));
const venues = quotes.map((quote) => quote.venue);
```

```ts [config.ts]
import { ContractClient } from "propamm/client";
import { PropAmmRouter } from "propamm/router";
import { mainnet } from "propamm/common/chains";

const client = ContractClient.fromRpc({ rpcUrl: "https://...", chain: mainnet });
export const router = new PropAmmRouter(client);
```

:::

## Returns

[`Quote`](/typescript/types#quote)`[]`

Results are sorted by output, highest first. Venues that revert or quote zero
are omitted. The result is empty if none can quote the amount. Transport and
node errors propagate. Pass the returned venue addresses to [swap](/typescript/router/swap)
to limit its on-chain search.

## Parameters

### tokenIn

- **Type:** `Address`

Address of the token being sold, or `ETH_SENTINEL` for native ETH.

### tokenOut

- **Type:** `Address`

Address of the token being bought, or `ETH_SENTINEL` for native ETH.

### amountIn

- **Type:** `bigint`

Exact input amount, in atomic units. Venues quote against depth, so the set
that answers depends on the size.

### opts (optional)

- **Type:** [`QuoteOptions`](/typescript/types#quoteoptions)

Per-call quote options, with the same `overrides` and `bebopDefault`
semantics as [`quote`](/typescript/router/quote).

`venues` narrows the candidates instead of restricting a single quote: each
listed venue is still quoted on its own.

```ts
import { BEBOP, FERMI } from "propamm/common/pamms";

const quotes = await router.getQuotes(ETH_SENTINEL, USDC, parseEther("1"), {
  venues: [FERMI, BEBOP],
});
```
