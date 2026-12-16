//! Address Lookup Table helpers for the rotate crank.
//!
//! `rotate_round` and the crank's swap instructions reference many fixed
//! accounts; in a legacy message they alone consume most of the 1232-byte
//! budget, leaving no room for a realistic aggregator route. Storing
//! those fixed accounts in a protocol-owned lookup table shrinks each to a
//! 1-byte index in a v0 message. Route accounts stay raw in the message.

use solana_pubkey::Pubkey;

use crate::{
    get_associated_token_address, get_board_address, get_epoch_vault_address, get_event_authority_address,
    get_one_btc_vault_address, get_satrush_config_address, get_sats_vault_address, get_token_vault_address,
    get_treasury_address, ASSOCIATED_TOKEN_PROGRAM_ID, SLOT_HASHES_ID, SYSTEM_PROGRAM_ID, TOKEN_PROGRAM_ID,
};

/// The protocol's fixed accounts that belong in its lookup table: everything
/// `rotate_round` and the crank's swaps reference, plus the static singletons
/// and programs the crank paths touch.
///
/// Excluded on purpose:
/// - the round authority — signers must stay in a v0 message's static keys;
/// - the satrush program id — a top-level program id cannot be loaded from a
///   lookup table;
/// - the round PDAs — they change every round, so they stay raw in the message.
///
/// `token_mint` / `oracle_pool`: the SatRush token and the Orca pool the mint
/// program prices it on — rotation's mint CPI accounts ride the table too.
pub fn get_lookup_table_entries(
    usd_mint: Pubkey,
    btc_mint: Pubkey,
    token_mint: Pubkey,
    oracle_pool: Pubkey,
    swap_program: Pubkey,
) -> Vec<Pubkey> {
    let board = get_board_address().0;
    let epoch_vault = get_epoch_vault_address().0;
    let one_btc_vault = get_one_btc_vault_address().0;
    let treasury = get_treasury_address().0;
    let sats_vault = get_sats_vault_address().0;
    let token_vault = get_token_vault_address().0;
    vec![
        get_satrush_config_address().0,
        board,
        get_associated_token_address(&board, &usd_mint),
        get_associated_token_address(&board, &btc_mint),
        epoch_vault,
        get_associated_token_address(&epoch_vault, &usd_mint),
        get_associated_token_address(&epoch_vault, &btc_mint),
        one_btc_vault,
        get_associated_token_address(&one_btc_vault, &usd_mint),
        treasury,
        get_associated_token_address(&treasury, &usd_mint),
        usd_mint,
        btc_mint,
        SLOT_HASHES_ID,
        TOKEN_PROGRAM_ID,
        SYSTEM_PROGRAM_ID,
        get_event_authority_address().0,
        swap_program,
        token_mint,
        get_associated_token_address(&board, &token_mint),
        get_associated_token_address(&epoch_vault, &token_mint),
        crate::mint::SATRUSH_MINT_PROGRAM_ID,
        crate::mint::get_satmint_config_address().0,
        crate::mint::get_satmint_mine_address().0,
        crate::mint::get_satmint_oracle_address().0,
        crate::mint::get_satmint_authority_address().0,
        oracle_pool,
        // Static accounts the crank paths (settle, epoch distribution,
        // close_round, arming) touch, so future v0 transactions can shrink.
        crate::rng::RNG_PROGRAM_ID,
        crate::rng::get_rng_config_address().0,
        crate::rng::get_rotor_address(crate::rng::ROUND_ROTOR_TAG).0,
        crate::rng::get_rotor_address(crate::rng::EPOCH_ROTOR_TAG).0,
        crate::rng::get_rotor_address(crate::rng::BTC_ROTOR_TAG).0,
        sats_vault,
        get_associated_token_address(&sats_vault, &btc_mint),
        token_vault,
        get_associated_token_address(&token_vault, &token_mint),
        get_associated_token_address(&treasury, &btc_mint),
        get_associated_token_address(&one_btc_vault, &btc_mint),
        ASSOCIATED_TOKEN_PROGRAM_ID,
    ]
}

/// Decode a raw lookup-table account into the form `MessageV0::try_compile`
/// consumes.
pub fn decode_address_lookup_table(
    address: Pubkey,
    data: &[u8],
) -> Result<solana_message::AddressLookupTableAccount, std::io::Error> {
    let table = solana_address_lookup_table_interface::state::AddressLookupTable::deserialize(data)
        .map_err(|e| std::io::Error::other(format!("account {address} is not an address lookup table: {e:?}")))?;
    Ok(solana_message::AddressLookupTableAccount {
        key: address,
        addresses: table.addresses.to_vec(),
    })
}

/// Fetch and decode the lookup table at `address`.
#[cfg(feature = "fetch")]
pub fn fetch_address_lookup_table(
    rpc: &solana_rpc_client::rpc_client::RpcClient,
    address: &Pubkey,
) -> Result<solana_message::AddressLookupTableAccount, std::io::Error> {
    let account = rpc
        .get_account(address)
        .map_err(|e| std::io::Error::other(format!("lookup table {address} not found: {e}")))?;
    decode_address_lookup_table(*address, &account.data)
}

#[cfg(test)]
mod tests {
    use super::*;
    use solana_address_lookup_table_interface::state::{AddressLookupTable, LookupTableMeta};
    use std::borrow::Cow;
    use std::collections::HashSet;

    #[test]
    fn entries_are_unique_and_keep_signers_and_program_ids_static() {
        let btc_mint = Pubkey::new_unique();
        let entries = get_lookup_table_entries(
            Pubkey::new_unique(),
            btc_mint,
            Pubkey::new_unique(),
            Pubkey::new_unique(),
            Pubkey::new_unique(),
        );
        let unique: HashSet<_> = entries.iter().collect();
        assert_eq!(unique.len(), entries.len(), "duplicate entries waste table slots");
        assert_eq!(entries.len(), 39);
        // rotate_round takes the epoch vault's BTC ATA: a fixed address that
        // belongs in the table.
        assert!(entries.contains(&get_associated_token_address(&get_epoch_vault_address().0, &btc_mint)));
        // A v0 message cannot load a top-level program id from a lookup table,
        // and the round PDAs change every round — none of them belong here.
        assert!(!entries.contains(&crate::SATRUSH_ID));
        assert!(!entries.contains(&crate::get_round_address(0).0));
    }

    #[test]
    fn decodes_a_serialized_lookup_table() {
        let address = Pubkey::new_unique();
        let stored = vec![Pubkey::new_unique(), Pubkey::new_unique()];
        let data = AddressLookupTable {
            meta: LookupTableMeta::default(),
            addresses: Cow::Owned(stored.clone()),
        }
        .serialize_for_tests()
        .unwrap();

        let decoded = decode_address_lookup_table(address, &data).unwrap();
        assert_eq!(decoded.key, address);
        assert_eq!(decoded.addresses, stored);
    }

    #[test]
    fn rejects_non_lookup_table_data() {
        assert!(decode_address_lookup_table(Pubkey::new_unique(), &[0u8; 8]).is_err());
    }
}
