import { describe, expect, it } from 'vitest';
import { REWARD_MAX_STREAK, nextStreakMultiplier } from '../../src';

describe('nextStreakMultiplier', () => {
  it('starts the streak at one on the very first ever play', () => {
    // No prior play: currentStreakCount = 0, lastMinedRoundId = 0, matching a
    // freshly created Miner.
    expect(nextStreakMultiplier(0, 0, 1)).toBe(1);
  });

  it('starts at one for a first play into a later round', () => {
    expect(nextStreakMultiplier(0, 0, 42)).toBe(1);
  });

  it('increments the streak across consecutive rounds', () => {
    expect(nextStreakMultiplier(1, 5, 6)).toBe(2);
    expect(nextStreakMultiplier(2, 6, 7)).toBe(3);
  });

  it('keeps the streak across a gap within the grace', () => {
    // Last play was round 6; skipping round 7 to deploy into round 8.
    expect(nextStreakMultiplier(2, 6, 8)).toBe(3);
    // Skipping rounds 7 and 8 to deploy into round 9 — the grace limit.
    expect(nextStreakMultiplier(2, 6, 9)).toBe(3);
  });

  it('resets the streak after a gap past the grace', () => {
    // Last play was round 6; skipping rounds 7-9 to deploy into round 10.
    expect(nextStreakMultiplier(2, 6, 10)).toBe(1);
  });

  it('caps the streak at REWARD_MAX_STREAK', () => {
    expect(nextStreakMultiplier(REWARD_MAX_STREAK, 10, 11)).toBe(
      REWARD_MAX_STREAK
    );
    expect(nextStreakMultiplier(REWARD_MAX_STREAK - 1, 10, 11)).toBe(
      REWARD_MAX_STREAK
    );
  });
});
