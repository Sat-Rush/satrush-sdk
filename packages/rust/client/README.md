# satrush-client

Rust client for the [SatRush](https://satrush.io) on-chain program.

```toml
[dependencies]
satrush-client = "1.0.2"
solana-rpc-client = "~4.2.2"
solana-rpc-client-api = "~4.2.2"
```

Keep the `~` on the two Solana crates, also if you do not use them yourself: the client does not compile with 4.4 or
later.

## Read the board

```rust
use satrush_client::{accounts::Board, get_board_address};
use solana_rpc_client::rpc_client::RpcClient;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let rpc = RpcClient::new("https://api.devnet.solana.com".to_string());
    let board = Board::from_bytes(&rpc.get_account_data(&get_board_address().0)?)?;

    println!("round {} ends at slot {}", board.round_id, board.end_slot);
    Ok(())
}
```

Until somebody enters a round, its `start_slot` and `end_slot` are both `u64::MAX`.

## Build a deploy

Stakes 2 USD on tiles 3 and 8 of the current round, 1 USD each before fees:

```rust
use satrush_client::{
    accounts::{Board, SatrushConfig},
    get_board_address, get_deploy_public_instruction, get_satrush_config_address, selection_mask_from_tiles,
};
use solana_rpc_client::rpc_client::RpcClient;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let rpc = RpcClient::new("https://api.devnet.solana.com".to_string());
    let board = Board::from_bytes(&rpc.get_account_data(&get_board_address().0)?)?;
    let config = SatrushConfig::from_bytes(&rpc.get_account_data(&get_satrush_config_address().0)?)?;

    let wallet = "11111111111111111111111111111111".parse()?; // your wallet
    let tiles = std::array::from_fn(|tile| [3, 8].contains(&tile));
    let instruction = get_deploy_public_instruction(
        wallet,
        config.usd_mint,
        board.round_id,
        selection_mask_from_tiles(tiles),
        2_000_000, // USD has 6 decimals
    );

    println!("deploy with {} accounts", instruction.accounts.len());
    Ok(())
}
```

The [miner example](https://github.com/Sat-Rush/satrush-sdk/tree/main/examples/typescript/src/miner) shows the rest in
TypeScript: following the rounds, signing and sending.

## Find a wallet's accounts

The `gpa` module finds accounts by their owner, for example the epoch tickets of a wallet:

```rust
use satrush_client::gpa::fetch_epoch_vault_entries_by_authority;
use solana_rpc_client::rpc_client::RpcClient;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let rpc = RpcClient::new("https://api.devnet.solana.com".to_string());
    let wallet = "11111111111111111111111111111111".parse()?; // your wallet

    for entry in fetch_epoch_vault_entries_by_authority(&rpc, &wallet)? {
        println!("{} tickets in iteration {}", entry.data.tickets, entry.data.iteration_id);
    }
    Ok(())
}
```

`fetch_public_deployments_by_authority`, `fetch_one_btc_vault_entries_by_authority` and
`fetch_grubstake_airdrops_by_authority` work the same way. The queries for epoch tickets and airdrops are newer than
release 1.0.2. All of them scan the program's accounts with `getProgramAccounts`, which some RPC providers limit or
refuse.

## Versions

A client release matches one version of the on-chain program. The decoders do not check the layout version of an
account: with the wrong release they can return wrong values without an error. The miner example shows how to check it.

The source in this folder can differ from the published release of the same version. `src/generated` is not kept in git:
run `pnpm install` and `pnpm generate` at the root of the repository to create it.
