/** The miner: one deploy in every round, until the spending cap is reached. */
import { setTimeout as sleep } from 'node:timers/promises';

import { messageOf, type Log } from '../shared/cli';
import { describeResult, type SendResult } from '../shared/connection';
import { formatUsd } from '../shared/usd';
import type { Settings } from './settings';
import { pickTiles } from './strategy';

const ATTEMPTS = 3;
/** After an RPC error. */
const RETRY_MS = 1_000;
/** After a failed deploy, if the round is still on. */
const RETRY_ROUND_MS = 30_000;

/** The board's current round, as seen at `slot`. */
export type BoardUpdate = { roundId: number; slot: bigint };

/** If it throws, nothing was sent. */
export type Deploy = (
  roundId: number,
  tiles: number[],
  amount: bigint,
  slot: bigint
) => Promise<SendResult>;

/**
 * A new round can be entered as soon as the board shows it. The game settles
 * the deploys of the round before by itself, so there is nothing to wait for.
 *
 * A round starts with its first deploy. If ours failed and nobody else enters,
 * the round stays open, so it is tried again after a while. That is safe: the
 * program allows one deploy per wallet and round.
 */
export async function mine(
  rounds: AsyncIterable<BoardUpdate>,
  deploy: Deploy,
  settings: Pick<Settings, 'deployUsd' | 'tileCount' | 'maxSpendUsd'>,
  log: Log
): Promise<void> {
  const { deployUsd, tileCount, maxSpendUsd } = settings;
  /** The latest round with a successful deploy. */
  let playedRound = -1;
  /** The latest round that counts as staked. */
  let stakedRound = -1;
  let staked = 0n;
  let lastTry = { roundId: -1, time: 0 };

  for await (const { roundId, slot } of rounds) {
    if (roundId <= playedRound || roundId < stakedRound) continue;
    if (
      roundId === lastTry.roundId &&
      Date.now() - lastTry.time < RETRY_ROUND_MS
    )
      continue;
    if (
      roundId !== stakedRound &&
      maxSpendUsd !== null &&
      staked + deployUsd > maxSpendUsd
    ) {
      log(`${formatUsd(staked)} staked, the spending cap is reached`);
      return;
    }

    lastTry = { roundId, time: Date.now() };
    const tiles = pickTiles(tileCount);
    for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
      try {
        const result = await deploy(roundId, tiles, deployUsd, slot);
        const on = [...tiles].sort((a, b) => a - b).join(', ');
        log(
          `round ${roundId}: deploy ${formatUsd(deployUsd)} on tiles ${on}: ${describeResult(result)}`
        );
        // An unknown outcome counts: the stake may have been taken.
        if (result.status !== 'failed' && roundId !== stakedRound) {
          stakedRound = roundId;
          staked += deployUsd;
        }
        if (result.status === 'confirmed' || result.status === 'simulated')
          playedRound = roundId;
        break;
      } catch (error) {
        log(`round ${roundId}: ${messageOf(error)}`);
        await sleep(RETRY_MS);
      }
    }
  }
}
