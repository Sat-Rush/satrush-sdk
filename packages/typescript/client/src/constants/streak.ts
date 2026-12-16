/**
 * Cap on the streak multiplier credited toward the hashrate reward. The miner's live streak
 * (`Miner.currentStreakCount`) is uncapped; only the multiplier frozen onto a
 * deployment is clamped here.
 */
export const REWARD_MAX_STREAK = 100;

/** Rounds a miner may skip without losing their streak. */
export const STREAK_GRACE_ROUNDS = 2;
