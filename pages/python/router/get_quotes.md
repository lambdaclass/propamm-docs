# get_quotes

Quote each whitelisted venue for the same input amount, using one maker
state snapshot. Supply `venues` to check a smaller set.

```python
async def get_quotes(
    self,
    token_in: str,
    token_out: str,
    amount_in: int,
    opts: QuoteOptions | None = None,
) -> list[Quote]
```

## Usage

::: code-group

```python [example.py]
from propamm.common.helpers import parse_ether
from propamm.common.tokens import ETH_SENTINEL, USDC
from config import router

quotes = await router.get_quotes(ETH_SENTINEL, USDC, parse_ether("1"))
venues = [quote.venue for quote in quotes]
```

```python [config.py]
from propamm import ContractClient, PropAmmRouter

client = ContractClient("https://...")
router = PropAmmRouter(client, "0x...")  # router proxy
```

:::

## Returns

`list[`[`Quote`](/python/types#quote)`]`

Results are sorted by output, highest first. Venues that revert or quote zero
are omitted. The result is empty if none can quote the amount. Transport and
node errors propagate. Pass the returned venue addresses to [swap](/python/router/swap)
to limit its on-chain search.

## Parameters

### token_in

- **Type:** `str`

Address of the token being sold, or `ETH_SENTINEL` for native ETH.

### token_out

- **Type:** `str`

Address of the token being bought, or `ETH_SENTINEL` for native ETH.

### amount_in

- **Type:** `int`

Exact input amount, in atomic units. Venues quote against depth, so the set
that answers depends on the size.

### opts (optional)

- **Type:** [`QuoteOptions`](/python/types#quoteoptions)

Per-call quote options, with the same `overrides` and `bebop_default`
semantics as [`quote`](/python/router/quote).

`venues` narrows the candidates instead of restricting a single quote: each
listed venue is still quoted on its own.

```python
from propamm import QuoteOptions
from propamm.common.pamms import BEBOP, FERMI

quotes = await router.get_quotes(
    ETH_SENTINEL, USDC, parse_ether("1"), QuoteOptions(venues=[FERMI, BEBOP])
)
```
