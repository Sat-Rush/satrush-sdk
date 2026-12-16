/**
 * satrush-rng addresses the satrush instructions need: the config and rotor
 * PDAs, and the remaining-accounts set for the arming CPIs.
 */

import {
  AccountRole,
  getProgramDerivedAddress,
  type AccountMeta,
  type ProgramDerivedAddress
} from '@solana/kit';

import {
  RNG_PROGRAM_ADDRESS,
  ROUND_ROTOR_TAG,
  SLOT_HASHES_ADDRESS
} from '../constants';

/** The rng program's config singleton, PDA `['config']`. */
export async function getRngConfigAddress(): Promise<ProgramDerivedAddress> {
  return await getProgramDerivedAddress({
    programAddress: RNG_PROGRAM_ADDRESS,
    seeds: ['config']
  });
}

/** A rotor PDA, `['rotor', tag]` (the trimmed tag, not the padded array). */
export async function getRotorAddress(
  tag: string
): Promise<ProgramDerivedAddress> {
  return await getProgramDerivedAddress({
    programAddress: RNG_PROGRAM_ADDRESS,
    seeds: ['rotor', tag]
  });
}

/**
 * The `[rotor, rng config, rng program, slot hashes sysvar]` accounts the
 * satrush arming instructions expect as remaining accounts, so they can arm
 * the tagged rotor via CPI. The deploy instructions arm the `round` rotor.
 */
export async function getRngRemainingAccountsFor(
  tag: string
): Promise<AccountMeta[]> {
  const [rotor] = await getRotorAddress(tag);
  const [config] = await getRngConfigAddress();
  return [
    { address: rotor, role: AccountRole.WRITABLE },
    { address: config, role: AccountRole.READONLY },
    { address: RNG_PROGRAM_ADDRESS, role: AccountRole.READONLY },
    { address: SLOT_HASHES_ADDRESS, role: AccountRole.READONLY }
  ];
}

/** The round-rotor arming accounts the deploy instructions expect. */
export async function getRngRemainingAccounts(): Promise<AccountMeta[]> {
  return await getRngRemainingAccountsFor(ROUND_ROTOR_TAG);
}

/**
 * Append `remaining` to an instruction's account list — the generated
 * builders only emit the declared accounts.
 */
export function withRemainingAccounts<
  T extends { accounts?: readonly unknown[] }
>(instruction: T, remaining: AccountMeta[]): T {
  return {
    ...instruction,
    accounts: [...(instruction.accounts ?? []), ...remaining]
  } as unknown as T;
}
