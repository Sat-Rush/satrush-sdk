import { describe, expect, it } from 'vitest';
import {
  getHashrateTicketsCount,
  getHashrateUiAmount,
  HASHRATE_DECIMALS,
  HASHRATE_PER_TICKET,
  hashrateReward,
  nextStreakMultiplier,
  STRIKE_BOOST_HASHRATE_MULTIPLIER
} from '../../src';

const USD_UNIT = 1_000_000n; // 6-decimal USDC
const N = 21;

describe('redenomination constants', () => {
  it('anchors 1.01 points per $1 at max streak', () => {
    // m = 100, full coverage → 101 raw units = 1.01 points.
    const r = hashrateReward(1_000_000n, 100, N, N, USD_UNIT);
    expect(r.total).toBe(101n);
    expect(HASHRATE_DECIMALS).toBe(2);
    expect(HASHRATE_PER_TICKET).toBe(100n);
  });
});

describe('getHashrateUiAmount', () => {
  it('formats raw units as points with two decimals', () => {
    expect(getHashrateUiAmount(101n)).toBe('1.01');
    expect(getHashrateUiAmount(0n)).toBe('0.00');
    expect(getHashrateUiAmount(5n)).toBe('0.05');
    expect(getHashrateUiAmount(230n)).toBe('2.30');
    expect(getHashrateUiAmount(18446744073709551615n)).toBe('184467440737095516.15');
  });

  it('rejects values outside the u64 range', () => {
    expect(() => getHashrateUiAmount(-1n)).toThrow('u64');
    expect(() => getHashrateUiAmount(18446744073709551616n)).toThrow('u64');
  });
});

describe('getHashrateTicketsCount', () => {
  it('floors raw units to whole tickets', () => {
    expect(getHashrateTicketsCount(0n)).toBe(0n);
    expect(getHashrateTicketsCount(99n)).toBe(0n);
    expect(getHashrateTicketsCount(100n)).toBe(1n);
    expect(getHashrateTicketsCount(6_550n)).toBe(65n);
  });

  it('rejects values outside the u64 range', () => {
    expect(() => getHashrateTicketsCount(-1n)).toThrow('u64');
  });
});

describe('hashrateReward', () => {
  it('computes the worked example: $2, streak 15, 3 of 21 tiles', () => {
    const r = hashrateReward(2_000_000n, 15, 3, N, USD_UNIT);
    expect(r.total).toBe(44n);
  });

  it('doubles the total during the post-strike boost window', () => {
    const r = hashrateReward(2_000_000n, 15, 3, N, USD_UNIT, STRIKE_BOOST_HASHRATE_MULTIPLIER);
    expect(r.total).toBe(88n);
    expect(r.loyaltyPoints + r.skillPoints).toBe(r.total);
  });

  it('defaults to no boost when the multiplier is omitted', () => {
    const r = hashrateReward(2_000_000n, 15, 3, N, USD_UNIT);
    expect(r.total).toBe(44n);
  });

  it('sums the channels to the total', () => {
    const r = hashrateReward(2_000_000n, 15, 3, N, USD_UNIT);
    expect(r.loyaltyPoints + r.skillPoints).toBe(r.total);
  });

  it('has no skill bonus beyond the floor at full coverage', () => {
    // n = N → N/n = 1. Multiplier = α·m + β·1. With m = 1: 1 + 1 = 2.
    // $1 stake → 2 points; skill channel contributes β·1 = 1.
    const r = hashrateReward(1_000_000n, 1, N, N, USD_UNIT);
    expect(r.total).toBe(2n);
    expect(r.skillPoints).toBe(1n);
    expect(r.loyaltyPoints).toBe(1n);
  });

  it('rewards a single tile as max conviction', () => {
    // n = 1 → N/n = N = 21. m = 1, $1 stake.
    // Multiplier = α·1 + β·21 = 22 → 22 points.
    const r = hashrateReward(1_000_000n, 1, 1, N, USD_UNIT);
    expect(r.total).toBe(22n);
  });

  it('computes the ceiling multiplier per dollar', () => {
    // A high streak, n = 1 → α·30 + β·21 = 51. $1 stake → 51 points.
    const r = hashrateReward(1_000_000n, 30, 1, N, USD_UNIT);
    expect(r.total).toBe(51n);
  });

  it('earns nothing at zero stake', () => {
    const r = hashrateReward(0n, 30, 1, N, USD_UNIT);
    expect(r).toEqual({ loyaltyPoints: 0n, skillPoints: 0n, total: 0n });
  });

  it('earns nothing at zero coverage without dividing by zero', () => {
    const r = hashrateReward(1_000_000n, 5, 0, N, USD_UNIT);
    expect(r).toEqual({ loyaltyPoints: 0n, skillPoints: 0n, total: 0n });
  });

  it('floors a sub-unit stake to zero', () => {
    // $0.01 stake at base multiplier floors to 0 points.
    const r = hashrateReward(10_000n, 1, N, N, USD_UNIT);
    expect(r.total).toBe(0n);
  });

  it('rejects inputs outside the u64 range', () => {
    expect(() => hashrateReward(-5n, 1, N, N, USD_UNIT)).toThrow(/u64/);
    expect(() => hashrateReward(1_000_000n, 1, N, N, -1n)).toThrow(/u64/);
  });

  it('composes with nextStreakMultiplier to preview an upcoming deploy', () => {
    // Miner played round 5 last, streak 4; deploying into round 6
    // (consecutive) with full coverage.
    const streak = nextStreakMultiplier(4, 5, 6);
    expect(streak).toBe(5);
    const r = hashrateReward(1_000_000n, streak, N, N, USD_UNIT);
    expect(r.total).toBe(6n);
  });
});
