import { address } from '@solana/kit';
import { describe, expect, it } from 'vitest';
import {
  buildDeployPublicInstruction,
  buildExecutePublicAutomationInstruction
} from '../src/builders';
import {
  getRngRemainingAccounts,
  getRotorAddress,
  ROUND_ROTOR_TAG
} from '../src';

const AUTHORITY = address('7EqQdEULxWcraVx3mXKFjc84LhCkMGZCkRuDpvcMwJeK');
const USD_MINT = address('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v');

/**
 * `deploy_public` and `execute_public_automation` arm the round rotor via CPI
 * on a round's first entry, which requires the four rng accounts as remaining
 * accounts. A builder that omits them produces an instruction that can never
 * activate a round.
 */
describe('rng remaining accounts', () => {
  it('deploy_public carries the four rng arming accounts', async () => {
    const instruction = await buildDeployPublicInstruction(
      AUTHORITY,
      USD_MINT,
      1,
      0b1,
      1_000_000
    );

    const expected = await getRngRemainingAccounts();
    const tail = instruction.accounts!.slice(-expected.length);
    expect(tail.map((a) => a.address)).toEqual(
      expected.map((a) => a.address)
    );
    expect(tail.map((a) => a.role)).toEqual(expected.map((a) => a.role));

    const [rotor] = await getRotorAddress(ROUND_ROTOR_TAG);
    expect(tail[0].address).toBe(rotor);
  });

  it('execute_public_automation carries the four rng arming accounts', async () => {
    const instruction = await buildExecutePublicAutomationInstruction(
      AUTHORITY,
      AUTHORITY,
      USD_MINT,
      1,
      null
    );

    const expected = await getRngRemainingAccounts();
    const tail = instruction.accounts!.slice(-expected.length);
    expect(tail.map((a) => a.address)).toEqual(
      expected.map((a) => a.address)
    );
  });
});
