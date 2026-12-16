/**
 * Byte offset of `PublicDeployment.authority`: after the 8-byte account
 * header and the 8 bytes of bump and padding every derived account starts
 * with.
 */
export const PUBLIC_DEPLOYMENT_AUTHORITY_OFFSET = 16n;

/** Byte offset of `EpochVaultEntry.authority`, also after the bump and padding. */
export const EPOCH_ENTRY_AUTHORITY_OFFSET = 16n;

/** Byte offset of `OneBtcVaultEntry.authority`: the first field after the 8-byte account header. */
export const ONE_BTC_ENTRY_AUTHORITY_OFFSET = 8n;
/**
 * Byte offset of `OneBtcVaultEntry.iterationId`: `authority` (32 bytes),
 * `startTicketId` and `ticketsCount` (8 bytes each) precede it.
 */
export const ONE_BTC_ENTRY_ITERATION_OFFSET =
  ONE_BTC_ENTRY_AUTHORITY_OFFSET + 32n + 8n + 8n;

/** Byte offset of `GrubstakeAirdrop.authority`: the first field after the 8-byte account header. */
export const GRUBSTAKE_AIRDROP_AUTHORITY_OFFSET = 8n;
