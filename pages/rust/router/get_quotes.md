# get_quotes

Quote each whitelisted venue for the same input amount, using one maker
state snapshot. Supply `venues` to check a smaller set.

```rust
pub async fn get_quotes(&self, token_in: Address, token_out: Address, amount_in: U256) -> Result<Vec<Quote>>
pub async fn get_quotes_with(&self, token_in: Address, token_out: Address, amount_in: U256, opts: &QuoteOptions) -> Result<Vec<Quote>>
```

## Usage

::: code-group

```rust [example.rs]
use propamm::common::helpers::parse_ether;
use propamm::common::tokens::{ETH_SENTINEL, USDC};

let quotes = router
    .get_quotes(ETH_SENTINEL, USDC, parse_ether("1")?)
    .await?;
let venues: Vec<_> = quotes.iter().map(|quote| quote.venue).collect();
```

```rust [setup.rs]
use propamm::common::helpers::parse_address;
use propamm::{ContractClient, PropAmmRouter};

let client = ContractClient::connect("https://...")?;
let router = PropAmmRouter::new(client, parse_address("0x...")?);
```

:::

## Returns

`Vec<`[`Quote`](/rust/types#quote)`>`

Results are sorted by output, highest first. Venues that revert or quote zero
are omitted. The result is empty if none can quote the amount. Transport and
node errors propagate. Pass the returned venue addresses to [swap](/rust/router/swap)
to limit its on-chain search.

## Parameters

### token_in

- **Type:** `Address`

Address of the token being sold, or `ETH_SENTINEL` for native ETH.

### token_out

- **Type:** `Address`

Address of the token being bought, or `ETH_SENTINEL` for native ETH.

### amount_in

- **Type:** `U256`

Exact input amount, in atomic units. Venues quote against depth, so the set
that answers depends on the size.

### opts

- **Type:** [`QuoteOptions`](/rust/types#quoteoptions)

Per-call quote options on `get_quotes_with`, with the same `overrides` and
`skip_bebop_default` semantics as [`quote`](/rust/router/quote).

`venues` narrows the candidates instead of restricting a single quote: each
listed venue is still quoted on its own.

```rust
use propamm::common::pamms::{BEBOP, FERMI};
use propamm::QuoteOptions;

let opts = QuoteOptions {
    venues: Some(vec![FERMI, BEBOP]),
    ..Default::default()
};
let quotes = router
    .get_quotes_with(ETH_SENTINEL, USDC, parse_ether("1")?, &opts)
    .await?;
```
