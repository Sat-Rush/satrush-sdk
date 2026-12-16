/** Follows one account: over a websocket if the endpoint has one, else by polling. */
import { setTimeout as sleep } from 'node:timers/promises';

import { getBase64Encoder, type Address } from '@solana/kit';

import { messageOf, type Log } from './cli';
import { COMMITMENT, type Connection, type RawAccount } from './connection';

/** Null: the account does not exist. */
export type AccountUpdate = { slot: bigint; account: RawAccount | null };

/** Between two reads without a websocket, and before connecting again. */
const POLL_MS = 2_000;
/** A connection can die without a sign, so it is replaced after this time. */
const RENEW_MS = 60_000;
const SUBSCRIBE_TIMEOUT_MS = 10_000;

/**
 * Yields the account as it is now, then after every change, until `signal` is
 * aborted. Updates can repeat, and after a reconnect an older one can come in.
 */
export async function* watchAccount(
  { readAccounts, rpcSubscriptions }: Connection,
  address: Address,
  signal: AbortSignal,
  log: Log
): AsyncGenerator<AccountUpdate, void> {
  let reported: string | null = null;
  const report = (problem: string | null) => {
    if (problem !== null && problem !== reported) log(problem);
    reported = problem;
  };

  while (!signal.aborted) {
    const period = new AbortController();
    const lifetime = AbortSignal.any([signal, period.signal]);
    const renewal = setTimeout(() => period.abort(), RENEW_MS);
    let problem: string | null = null;
    let renewed: boolean;
    try {
      // Subscribed before reading, so that no change falls in between.
      const changes = await Promise.race([
        rpcSubscriptions
          .accountNotifications(address, {
            commitment: COMMITMENT,
            encoding: 'base64'
          })
          .subscribe({ abortSignal: lifetime })
          .catch(() => null),
        sleep(SUBSCRIBE_TIMEOUT_MS, null, { signal: lifetime }).catch(
          () => null
        )
      ]);
      if (signal.aborted) return;
      if (changes === null)
        problem = 'no websocket connection to the RPC endpoint, polling it';

      const { slot, accounts } = await readAccounts([address]);
      report(problem);
      yield { slot, account: accounts[0] };

      if (changes !== null) {
        for await (const { context, value } of changes) {
          yield {
            slot: context.slot,
            account: {
              programAddress: value.owner,
              data: getBase64Encoder().encode(value.data[0]),
              lamports: value.lamports
            }
          };
        }
      }
    } catch (error) {
      if (!lifetime.aborted) problem = messageOf(error);
      report(problem);
    } finally {
      renewed = period.signal.aborted;
      clearTimeout(renewal);
      period.abort();
    }
    if (!renewed && !signal.aborted)
      await sleep(POLL_MS, undefined, { signal }).catch(() => undefined);
  }
}
