/// Byte offset of `PublicDeployment.authority`: after the 8-byte account
/// header and the 8 bytes of bump and padding every derived account starts
/// with.
pub const PUBLIC_DEPLOYMENT_AUTHORITY_OFFSET: usize = 16;

/// Byte offset of `OneBtcVaultEntry.authority`: the first field after the
/// 8-byte account header.
pub const ONE_BTC_ENTRY_AUTHORITY_OFFSET: usize = 8;
/// Byte offset of `OneBtcVaultEntry.iteration_id`: `authority`,
/// `start_ticket_id: u64` and `tickets_count: u64` precede it.
pub const ONE_BTC_ENTRY_ITERATION_OFFSET: usize = ONE_BTC_ENTRY_AUTHORITY_OFFSET + 32 + 8 + 8;

/// Byte offset of `EpochVaultEntry.authority`, after the header, bump and
/// padding, as in `PublicDeployment`.
pub const EPOCH_ENTRY_AUTHORITY_OFFSET: usize = 16;

/// Byte offset of `GrubstakeAirdrop.authority`: the first field after the
/// 8-byte account header.
pub const GRUBSTAKE_AIRDROP_AUTHORITY_OFFSET: usize = 8;
