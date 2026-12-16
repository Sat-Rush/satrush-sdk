import { REWARD_MAX_STREAK, STREAK_GRACE_ROUNDS } from '../constants';

/**
 * Streak multiplier a deploy into `nextRoundId` would freeze onto its
 * `PublicDeployment`, computed from the miner's live state without
 * submitting a transaction. Feed the result into {@link hashrateReward} to preview the points a deploy would earn.
 *
 * `currentStreakCount` / `lastMinedRoundId` are the miner's live fields
 * (`Miner.currentStreakCount`, `Miner.lastMinedRoundId`); pass `0` for both
 * when the `Miner` account does not exist yet (a miner's first ever play),
 * matching the program's zeroed initial state.
 */
export function nextStreakMultiplier(
  currentStreakCount: number,
  lastMinedRoundId: number,
  nextRoundId: number
): number {
  // A round at or before the last mined one counts as a gap of 0, as on chain.
  const gap = Math.max(nextRoundId - lastMinedRoundId, 0);
  const streak =
    gap >= 1 && gap <= STREAK_GRACE_ROUNDS + 1 ? currentStreakCount + 1 : 1;
  return Math.min(streak, REWARD_MAX_STREAK);
}
