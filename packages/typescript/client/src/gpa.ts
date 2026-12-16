/**
 * `getProgramAccounts` queries: scan the program's accounts by discriminator
 * (account type) plus field filters, returning decoded accounts.
 *
 * A scan is slow, and some RPC providers limit or refuse it. Where the address
 * of an account can be derived, fetch that address instead.
 */

import {
  getAddressEncoder,
  getBase58Decoder,
  getU32Encoder,
  parseBase64RpcAccount,
  type Account,
  type Address,
  type Base58EncodedBytes,
  type EncodedAccount,
  type FetchAccountsConfig,
  type GetProgramAccountsApi,
  type ReadonlyUint8Array,
  type Rpc
} from '@solana/kit';

import {
  EPOCH_ENTRY_AUTHORITY_OFFSET,
  GRUBSTAKE_AIRDROP_AUTHORITY_OFFSET,
  ONE_BTC_ENTRY_AUTHORITY_OFFSET,
  ONE_BTC_ENTRY_ITERATION_OFFSET,
  PUBLIC_DEPLOYMENT_AUTHORITY_OFFSET
} from './constants';
import {
  decodeEpochVaultEntry,
  decodeGrubstakeAirdrop,
  decodeOneBtcVaultEntry,
  decodePublicDeployment,
  EPOCH_VAULT_ENTRY_DISCRIMINATOR,
  GRUBSTAKE_AIRDROP_DISCRIMINATOR,
  ONE_BTC_VAULT_ENTRY_DISCRIMINATOR,
  PUBLIC_DEPLOYMENT_DISCRIMINATOR,
  SATRUSH_PROGRAM_ADDRESS,
  type EpochVaultEntry,
  type GrubstakeAirdrop,
  type OneBtcVaultEntry,
  type PublicDeployment
} from './generated';

/** The program's accounts that hold each of the given bytes at its offset. */
async function fetchProgramAccounts(
  rpc: Rpc<GetProgramAccountsApi>,
  fields: [offset: bigint, bytes: ReadonlyUint8Array][],
  { abortSignal, ...config }: FetchAccountsConfig
): Promise<EncodedAccount[]> {
  const accounts = await rpc
    .getProgramAccounts(SATRUSH_PROGRAM_ADDRESS, {
      ...config,
      encoding: 'base64',
      filters: fields.map(([offset, bytes]) => ({
        memcmp: {
          offset,
          bytes: getBase58Decoder().decode(bytes) as Base58EncodedBytes,
          encoding: 'base58'
        }
      }))
    })
    .send({ abortSignal });
  return accounts.map(({ pubkey, account }) =>
    parseBase64RpcAccount(pubkey, account)
  ) as EncodedAccount[];
}

/**
 * Fetch every open `PublicDeployment` owned by `authority` (claiming closes a
 * deployment, so what remains is exactly the open set).
 */
export async function fetchPublicDeploymentsByAuthority(
  rpc: Rpc<GetProgramAccountsApi>,
  authority: Address,
  config: FetchAccountsConfig = {}
): Promise<Account<PublicDeployment>[]> {
  const accounts = await fetchProgramAccounts(
    rpc,
    [
      [0n, PUBLIC_DEPLOYMENT_DISCRIMINATOR],
      [
        PUBLIC_DEPLOYMENT_AUTHORITY_OFFSET,
        getAddressEncoder().encode(authority)
      ]
    ],
    config
  );
  return accounts.map(account => decodePublicDeployment(account));
}

/**
 * Fetch the epoch vault tickets of `authority`: one entry per iteration it
 * bought tickets in, with their total. Entries of past iterations are closed
 * over time and then no longer found. For a single iteration, fetch the address
 * from {@link getEpochVaultEntryAddress} instead.
 */
export async function fetchEpochVaultEntriesByAuthority(
  rpc: Rpc<GetProgramAccountsApi>,
  authority: Address,
  config: FetchAccountsConfig = {}
): Promise<Account<EpochVaultEntry>[]> {
  const accounts = await fetchProgramAccounts(
    rpc,
    [
      [0n, EPOCH_VAULT_ENTRY_DISCRIMINATOR],
      [EPOCH_ENTRY_AUTHORITY_OFFSET, getAddressEncoder().encode(authority)]
    ],
    config
  );
  return accounts.map(account => decodeEpochVaultEntry(account));
}

/**
 * Fetch every 1 BTC ticket receipt `authority` bought in `iterationId`.
 * Receipts are non-PDA accounts created per purchase, so a scan is the only
 * way to enumerate them.
 */
export async function fetchOneBtcVaultEntriesByAuthority(
  rpc: Rpc<GetProgramAccountsApi>,
  authority: Address,
  iterationId: number,
  config: FetchAccountsConfig = {}
): Promise<Account<OneBtcVaultEntry>[]> {
  const accounts = await fetchProgramAccounts(
    rpc,
    [
      [0n, ONE_BTC_VAULT_ENTRY_DISCRIMINATOR],
      [ONE_BTC_ENTRY_ITERATION_OFFSET, getU32Encoder().encode(iterationId)],
      [ONE_BTC_ENTRY_AUTHORITY_OFFSET, getAddressEncoder().encode(authority)]
    ],
    config
  );
  return accounts.map(account => decodeOneBtcVaultEntry(account));
}

/**
 * Fetch every grubstake airdrop granted to `authority` that is neither claimed
 * nor reclaimed. An expired one is included until the issuer reclaims it, so
 * check `expirationTimestamp`.
 */
export async function fetchGrubstakeAirdropsByAuthority(
  rpc: Rpc<GetProgramAccountsApi>,
  authority: Address,
  config: FetchAccountsConfig = {}
): Promise<Account<GrubstakeAirdrop>[]> {
  const accounts = await fetchProgramAccounts(
    rpc,
    [
      [0n, GRUBSTAKE_AIRDROP_DISCRIMINATOR],
      [
        GRUBSTAKE_AIRDROP_AUTHORITY_OFFSET,
        getAddressEncoder().encode(authority)
      ]
    ],
    config
  );
  return accounts.map(account => decodeGrubstakeAirdrop(account));
}
