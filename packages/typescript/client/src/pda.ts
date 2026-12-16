import {
  Address,
  getAddressEncoder,
  getProgramDerivedAddress,
  getU16Encoder,
  getU32Encoder,
  ProgramDerivedAddress
} from '@solana/kit';
import { SATRUSH_PROGRAM_ADDRESS } from './generated';
import { validateAffiliateTag } from './utils/affiliate';

export async function getSatrushConfigAddress(): Promise<ProgramDerivedAddress> {
  return await getProgramDerivedAddress({
    programAddress: SATRUSH_PROGRAM_ADDRESS,
    seeds: ['satrush_config']
  });
}

/**
 * Anchor's event-CPI authority PDA — the extra account every `#[event_cpi]`
 * instruction takes alongside the program account.
 */
export async function getEventAuthorityAddress(): Promise<ProgramDerivedAddress> {
  return await getProgramDerivedAddress({
    programAddress: SATRUSH_PROGRAM_ADDRESS,
    seeds: ['__event_authority']
  });
}

export async function getBoardAddress(): Promise<ProgramDerivedAddress> {
  return await getProgramDerivedAddress({
    programAddress: SATRUSH_PROGRAM_ADDRESS,
    seeds: ['board']
  });
}

export async function getRoundAddress(
  roundId: number
): Promise<ProgramDerivedAddress> {
  return await getProgramDerivedAddress({
    programAddress: SATRUSH_PROGRAM_ADDRESS,
    seeds: ['round', getU32Encoder().encode(roundId)]
  });
}

export async function getPublicDeploymentAddress(
  authority: Address,
  roundId: number
): Promise<ProgramDerivedAddress> {
  return await getProgramDerivedAddress({
    programAddress: SATRUSH_PROGRAM_ADDRESS,
    seeds: [
      'public_deployment',
      getAddressEncoder().encode(authority),
      getU32Encoder().encode(roundId)
    ]
  });
}

export async function getMinerAddress(
  authority: Address
): Promise<ProgramDerivedAddress> {
  return await getProgramDerivedAddress({
    programAddress: SATRUSH_PROGRAM_ADDRESS,
    seeds: ['miner', getAddressEncoder().encode(authority)]
  });
}

export async function getSatsVaultAddress(): Promise<ProgramDerivedAddress> {
  return await getProgramDerivedAddress({
    programAddress: SATRUSH_PROGRAM_ADDRESS,
    seeds: ['sats_vault']
  });
}

export async function getTokenVaultAddress(): Promise<ProgramDerivedAddress> {
  return await getProgramDerivedAddress({
    programAddress: SATRUSH_PROGRAM_ADDRESS,
    seeds: ['token_vault']
  });
}

export async function getEpochVaultAddress(): Promise<ProgramDerivedAddress> {
  return await getProgramDerivedAddress({
    programAddress: SATRUSH_PROGRAM_ADDRESS,
    seeds: ['epoch_vault']
  });
}

export async function getEpochVaultIterationAddress(
  iterationId: number
): Promise<ProgramDerivedAddress> {
  return await getProgramDerivedAddress({
    programAddress: SATRUSH_PROGRAM_ADDRESS,
    seeds: ['epoch_vault_iteration', getU32Encoder().encode(iterationId)]
  });
}

export async function getEpochVaultEntryAddress(
  iterationId: number,
  authority: Address
): Promise<ProgramDerivedAddress> {
  return await getProgramDerivedAddress({
    programAddress: SATRUSH_PROGRAM_ADDRESS,
    seeds: [
      'epoch_vault_entry',
      getU32Encoder().encode(iterationId),
      getAddressEncoder().encode(authority)
    ]
  });
}

export async function getEpochVaultPageAddress(
  iterationId: number,
  pageIndex: number
): Promise<ProgramDerivedAddress> {
  return await getProgramDerivedAddress({
    programAddress: SATRUSH_PROGRAM_ADDRESS,
    seeds: [
      'epoch_vault_page',
      getU32Encoder().encode(iterationId),
      getU16Encoder().encode(pageIndex)
    ]
  });
}

export async function getOneBtcVaultAddress(): Promise<ProgramDerivedAddress> {
  return await getProgramDerivedAddress({
    programAddress: SATRUSH_PROGRAM_ADDRESS,
    seeds: ['one_btc_vault']
  });
}

export async function getOneBtcVaultIterationAddress(
  iterationId: number
): Promise<ProgramDerivedAddress> {
  return await getProgramDerivedAddress({
    programAddress: SATRUSH_PROGRAM_ADDRESS,
    seeds: ['one_btc_vault_iteration', getU32Encoder().encode(iterationId)]
  });
}

export async function getTreasuryAddress(): Promise<ProgramDerivedAddress> {
  return await getProgramDerivedAddress({
    programAddress: SATRUSH_PROGRAM_ADDRESS,
    seeds: ['treasury']
  });
}

export async function getPublicAutomationAddress(
  authority: Address
): Promise<ProgramDerivedAddress> {
  return await getProgramDerivedAddress({
    programAddress: SATRUSH_PROGRAM_ADDRESS,
    seeds: ['public_automation', getAddressEncoder().encode(authority)]
  });
}

/** Derive the Affiliate PDA from its authority wallet (one per wallet). */
export async function getAffiliateAddress(
  authority: Address
): Promise<ProgramDerivedAddress> {
  return await getProgramDerivedAddress({
    programAddress: SATRUSH_PROGRAM_ADDRESS,
    seeds: ['affiliate', getAddressEncoder().encode(authority)]
  });
}

/**
 * Derive the AffiliateTag registry PDA, which resolves a referral link's tag
 * to the claiming authority.
 */
export async function getAffiliateTagAddress(
  tag: string
): Promise<ProgramDerivedAddress> {
  validateAffiliateTag(tag);
  return await getProgramDerivedAddress({
    programAddress: SATRUSH_PROGRAM_ADDRESS,
    seeds: ['affiliate_tag', tag]
  });
}
