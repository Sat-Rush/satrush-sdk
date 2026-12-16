//! `getProgramAccounts` queries: scan the program's accounts by discriminator
//! (account type) plus field filters, returning decoded accounts.
//!
//! A scan is slow, and some RPC providers limit or refuse it. Where the
//! address of an account can be derived, fetch that address instead.

use crate::accounts::{
    EpochVaultEntry, GrubstakeAirdrop, OneBtcVaultEntry, PublicDeployment, Round, EPOCH_VAULT_ENTRY_DISCRIMINATOR,
    GRUBSTAKE_AIRDROP_DISCRIMINATOR, ONE_BTC_VAULT_ENTRY_DISCRIMINATOR, PUBLIC_DEPLOYMENT_DISCRIMINATOR,
    ROUND_DISCRIMINATOR,
};
pub use crate::constants::gpa::*;
use crate::shared::DecodedAccount;
use crate::SATRUSH_ID;
use borsh::BorshDeserialize;
use solana_account_decoder::UiAccountEncoding;
use solana_pubkey::Pubkey;
use solana_rpc_client::rpc_client::RpcClient;
use solana_rpc_client_api::config::{RpcAccountInfoConfig, RpcProgramAccountsConfig};
use solana_rpc_client_api::filter::{Memcmp, RpcFilterType};

/// The program's accounts that hold each of the given bytes at its offset.
fn fetch_program_accounts<T: BorshDeserialize>(
    rpc: &RpcClient,
    fields: &[(usize, &[u8])],
) -> Result<Vec<DecodedAccount<T>>, std::io::Error> {
    let filters = fields
        .iter()
        .map(|(offset, bytes)| RpcFilterType::Memcmp(Memcmp::new_base58_encoded(*offset, bytes)))
        .collect();
    let config = RpcProgramAccountsConfig {
        filters: Some(filters),
        account_config: RpcAccountInfoConfig {
            encoding: Some(UiAccountEncoding::Base64),
            ..Default::default()
        },
        ..Default::default()
    };

    let accounts = rpc
        .get_program_ui_accounts_with_config(&SATRUSH_ID, config)
        .map_err(|e| std::io::Error::other(e.to_string()))?;

    accounts
        .into_iter()
        .map(|(address, ui_account)| {
            let account: solana_account::Account = ui_account
                .to_account()
                .ok_or_else(|| std::io::Error::other(format!("failed to decode account {address}")))?;
            let data = T::deserialize(&mut account.data.as_slice())?;
            Ok(DecodedAccount { address, account, data })
        })
        .collect()
}

/// Fetch every open `PublicDeployment` owned by `authority` (claiming closes a
/// deployment, so what remains is exactly the open set).
pub fn fetch_public_deployments_by_authority(
    rpc: &RpcClient,
    authority: &Pubkey,
) -> Result<Vec<DecodedAccount<PublicDeployment>>, std::io::Error> {
    fetch_program_accounts(
        rpc,
        &[
            (0, &PUBLIC_DEPLOYMENT_DISCRIMINATOR),
            (PUBLIC_DEPLOYMENT_AUTHORITY_OFFSET, authority.as_ref()),
        ],
    )
}

/// Fetch the epoch vault tickets of `authority`: one entry per iteration it
/// bought tickets in, with their total. Entries of past iterations are closed
/// over time and then no longer found. For a single iteration, fetch the
/// address from [`crate::get_epoch_vault_entry_address`] instead.
pub fn fetch_epoch_vault_entries_by_authority(
    rpc: &RpcClient,
    authority: &Pubkey,
) -> Result<Vec<DecodedAccount<EpochVaultEntry>>, std::io::Error> {
    fetch_program_accounts(
        rpc,
        &[
            (0, &EPOCH_VAULT_ENTRY_DISCRIMINATOR),
            (EPOCH_ENTRY_AUTHORITY_OFFSET, authority.as_ref()),
        ],
    )
}

/// Fetch every 1 BTC ticket receipt `authority` bought in `iteration_id`.
/// Receipts are non-PDA accounts created per purchase, so a scan is the only
/// way to enumerate them.
pub fn fetch_one_btc_vault_entries_by_authority(
    rpc: &RpcClient,
    authority: &Pubkey,
    iteration_id: u32,
) -> Result<Vec<DecodedAccount<OneBtcVaultEntry>>, std::io::Error> {
    fetch_program_accounts(
        rpc,
        &[
            (0, &ONE_BTC_VAULT_ENTRY_DISCRIMINATOR),
            (ONE_BTC_ENTRY_ITERATION_OFFSET, &iteration_id.to_le_bytes()),
            (ONE_BTC_ENTRY_AUTHORITY_OFFSET, authority.as_ref()),
        ],
    )
}

/// Fetch every grubstake airdrop granted to `authority` that is neither claimed
/// nor reclaimed. An expired one is included until the issuer reclaims it, so
/// check `expiration_timestamp`.
pub fn fetch_grubstake_airdrops_by_authority(
    rpc: &RpcClient,
    authority: &Pubkey,
) -> Result<Vec<DecodedAccount<GrubstakeAirdrop>>, std::io::Error> {
    fetch_program_accounts(
        rpc,
        &[
            (0, &GRUBSTAKE_AIRDROP_DISCRIMINATOR),
            (GRUBSTAKE_AIRDROP_AUTHORITY_OFFSET, authority.as_ref()),
        ],
    )
}

/// Fetch every `Round` account still on chain (closing a round removes its
/// account, so what remains is exactly the not-yet-closed set).
pub fn fetch_rounds(rpc: &RpcClient) -> Result<Vec<DecodedAccount<Round>>, std::io::Error> {
    fetch_program_accounts(rpc, &[(0, &ROUND_DISCRIMINATOR)])
}

#[cfg(test)]
mod tests {
    use super::*;
    use borsh::{to_vec, BorshDeserialize};
    use serde_json::{json, Value};
    use solana_account::Account;
    use solana_rpc_client::rpc_client::RpcClientConfig;
    use solana_rpc_client::rpc_sender::{RpcSender, RpcTransportStats};
    use solana_rpc_client_api::client_error::Result as RpcResult;
    use solana_rpc_client_api::request::RpcRequest;

    const ME: Pubkey = Pubkey::new_from_array([1; 32]);
    const SOMEONE: Pubkey = Pubkey::new_from_array([2; 32]);
    const NOBODY: Pubkey = Pubkey::new_from_array([3; 32]);

    /// Answers `getProgramAccounts` as an RPC node does: an account has to
    /// pass every filter.
    struct FakeNode(Vec<Vec<u8>>);

    #[async_trait::async_trait]
    impl RpcSender for FakeNode {
        async fn send(&self, request: RpcRequest, params: Value) -> RpcResult<Value> {
            assert!(matches!(request, RpcRequest::GetProgramAccounts));
            assert_eq!(params[0], SATRUSH_ID.to_string());
            let filters: Vec<RpcFilterType> = serde_json::from_value(params[1]["filters"].clone()).unwrap();
            let passes = |data: &[u8]| {
                filters.iter().all(|filter| match filter {
                    RpcFilterType::Memcmp(memcmp) => memcmp.bytes_match(data),
                    other => panic!("unexpected filter {other:?}"),
                })
            };
            let found = self
                .0
                .iter()
                .enumerate()
                .filter(|(_, data)| passes(data))
                .map(|(i, data)| {
                    let address = account_address(i);
                    let account = Account {
                        lamports: 5_000_000,
                        data: data.clone(),
                        owner: SATRUSH_ID,
                        ..Default::default()
                    };
                    let account = solana_account_decoder::encode_ui_account(
                        &address,
                        &account,
                        UiAccountEncoding::Base64,
                        None,
                        None,
                    );
                    json!({ "pubkey": address.to_string(), "account": account })
                });
            Ok(found.collect())
        }

        fn get_transport_stats(&self) -> RpcTransportStats {
            RpcTransportStats::default()
        }

        fn url(&self) -> String {
            "fake".to_string()
        }
    }

    fn account_address(index: usize) -> Pubkey {
        Pubkey::new_from_array([100 + index as u8; 32])
    }

    fn zeroed<T: BorshDeserialize>(len: usize) -> T {
        T::deserialize(&mut vec![0; len].as_slice()).unwrap()
    }

    fn deployment(authority: Pubkey, round_id: u32) -> Vec<u8> {
        let zeroed: PublicDeployment = zeroed(PublicDeployment::LEN);
        to_vec(&PublicDeployment {
            discriminator: PUBLIC_DEPLOYMENT_DISCRIMINATOR,
            authority,
            automation: NOBODY,
            round_id,
            ..zeroed
        })
        .unwrap()
    }

    fn btc_entry(authority: Pubkey, iteration_id: u32, start_ticket_id: u64) -> Vec<u8> {
        let zeroed: OneBtcVaultEntry = zeroed(OneBtcVaultEntry::LEN);
        to_vec(&OneBtcVaultEntry {
            discriminator: ONE_BTC_VAULT_ENTRY_DISCRIMINATOR,
            authority,
            iteration_id,
            start_ticket_id,
            ..zeroed
        })
        .unwrap()
    }

    fn round(id: u32) -> Vec<u8> {
        let zeroed: Round = zeroed(Round::LEN);
        to_vec(&Round {
            discriminator: ROUND_DISCRIMINATOR,
            id,
            ..zeroed
        })
        .unwrap()
    }

    fn epoch_entry(authority: Pubkey, iteration_id: u32, tickets: u64) -> Vec<u8> {
        let zeroed: EpochVaultEntry = zeroed(EpochVaultEntry::LEN);
        to_vec(&EpochVaultEntry {
            discriminator: EPOCH_VAULT_ENTRY_DISCRIMINATOR,
            authority,
            iteration_id,
            tickets,
            ..zeroed
        })
        .unwrap()
    }

    fn airdrop(authority: Pubkey, usd_amount: u64) -> Vec<u8> {
        let zeroed: GrubstakeAirdrop = zeroed(GrubstakeAirdrop::LEN);
        to_vec(&GrubstakeAirdrop {
            discriminator: GRUBSTAKE_AIRDROP_DISCRIMINATOR,
            authority,
            usd_amount,
            ..zeroed
        })
        .unwrap()
    }

    fn node() -> RpcClient {
        let accounts = vec![
            deployment(ME, 7),
            deployment(SOMEONE, 7),
            deployment(ME, 9),
            btc_entry(ME, 3, 0),
            btc_entry(ME, 4, 5),
            btc_entry(SOMEONE, 4, 10),
            btc_entry(ME, 4, 15),
            round(7),
            round(8),
            epoch_entry(ME, 3, 40),
            epoch_entry(SOMEONE, 3, 50),
            epoch_entry(ME, 4, 60),
            airdrop(SOMEONE, 1),
            airdrop(ME, 2),
        ];
        RpcClient::new_sender(FakeNode(accounts), RpcClientConfig::default())
    }

    #[test]
    fn finds_the_open_deployments_of_a_wallet() {
        let found = fetch_public_deployments_by_authority(&node(), &ME).unwrap();
        assert_eq!(found.iter().map(|entry| entry.data.round_id).collect::<Vec<_>>(), [7, 9]);
        assert_eq!(found[1].address, account_address(2));
        assert_eq!(found[1].account.owner, SATRUSH_ID);
        assert_eq!(found[1].account.data, deployment(ME, 9));
    }

    #[test]
    fn finds_the_one_btc_tickets_a_wallet_bought_in_one_iteration() {
        let found = fetch_one_btc_vault_entries_by_authority(&node(), &ME, 4).unwrap();
        assert_eq!(found.iter().map(|entry| entry.data.start_ticket_id).collect::<Vec<_>>(), [5, 15]);
    }

    #[test]
    fn finds_every_round() {
        let found = fetch_rounds(&node()).unwrap();
        assert_eq!(found.iter().map(|entry| entry.data.id).collect::<Vec<_>>(), [7, 8]);
    }

    #[test]
    fn finds_the_epoch_tickets_of_a_wallet_in_every_iteration() {
        let found = fetch_epoch_vault_entries_by_authority(&node(), &ME).unwrap();
        let tickets: Vec<_> = found
            .iter()
            .map(|entry| (entry.data.iteration_id, entry.data.tickets))
            .collect();
        assert_eq!(tickets, [(3, 40), (4, 60)]);
    }

    #[test]
    fn finds_the_grubstake_airdrops_of_a_wallet() {
        let found = fetch_grubstake_airdrops_by_authority(&node(), &ME).unwrap();
        assert_eq!(found.iter().map(|entry| entry.data.usd_amount).collect::<Vec<_>>(), [2]);
    }

    #[test]
    fn finds_nothing_for_a_wallet_without_accounts() {
        let rpc = node();
        assert!(fetch_public_deployments_by_authority(&rpc, &NOBODY).unwrap().is_empty());
        assert!(fetch_one_btc_vault_entries_by_authority(&rpc, &NOBODY, 4)
            .unwrap()
            .is_empty());
        assert!(fetch_epoch_vault_entries_by_authority(&rpc, &NOBODY)
            .unwrap()
            .is_empty());
        assert!(fetch_grubstake_airdrops_by_authority(&rpc, &NOBODY).unwrap().is_empty());
    }
}
