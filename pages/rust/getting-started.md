# Getting started

[Install the SDK](/rust/installation) and connect to an Ethereum RPC endpoint.
This example quotes 1 ETH for USDC, allows 0.5% slippage, and waits for the swap receipt.

## Quote and swap

```rust
use propamm::common::helpers::{
    apply_slippage, deadline_in, format_units, parse_address, parse_ether,
};
use propamm::common::tokens::{ETH_SENTINEL, USDC};
use propamm::router::SwapParams;
use propamm::{ContractClient, PropAmmRouter};

let client = ContractClient::connect_with_signer("https://...", "0x<private key>")?;
// ContractClient::connect("https://...") for a read-only client
let me = client.signer_address().unwrap();
let router = PropAmmRouter::new(client, parse_address("0x...")?); // deployed router proxy

let amount_in = parse_ether("1")?;
let quote = router.quote(ETH_SENTINEL, USDC, amount_in).await?;

let result = router
    .swap_and_wait(&SwapParams {
        token_in: ETH_SENTINEL,
        token_out: USDC,
        amount_in,
        amount_out_min: apply_slippage(quote.amount_out, 50)?, // quote - 0.5%
        recipient: me,
        deadline: deadline_in(300), // now + 5 min
    })
    .await?;
println!(
    "received {} USDC via {:#x}",
    format_units(result.amount_out, 6),
    result.executed_venue
);
```

The SDK applies maker state overrides when quoting. With `ETH_SENTINEL` as input,
it attaches the ETH to the transaction. For ERC-20 input, [approve the router](/rust/router/approve) first.
