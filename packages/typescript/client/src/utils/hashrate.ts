import {
  HASHRATE_DECIMALS,
  HASHRATE_PER_TICKET,
  LOYALTY_WEIGHT,
  SKILL_WEIGHT
} from '../constants';
import { assertU64 } from './u64';

/**
 * Format raw hashrate units as the UI points amount with 2 decimals
 * ({@link HASHRATE_DECIMALS}): raw 101 → `"1.01"`. Lossless for the full
 * u64 range, unlike a number conversion.
 */
export function getHashrateUiAmount(hashrate: bigint): string {
  assertU64(hashrate, 'hashrate');
  const whole = hashrate / HASHRATE_PER_TICKET;
  const fraction = hashrate % HASHRATE_PER_TICKET;
  return `${whole}.${fraction.toString().padStart(HASHRATE_DECIMALS, '0')}`;
}

/**
 * Whole vault tickets purchasable with `hashrate` raw units, flooring at
 * {@link HASHRATE_PER_TICKET} raw units (1.00 point) per ticket.
 */
export function getHashrateTicketsCount(hashrate: bigint): bigint {
  assertU64(hashrate, 'hashrate');
  return hashrate / HASHRATE_PER_TICKET;
}

/**
 * The reward one settled play would credit, split into its channels, as
 * computed by {@link hashrateReward}. `loyaltyPoints + skillPoints ===
 * total` by construction.
 */
export type HashrateReward = {
  /** α·m channel contribution (absorbs the rounding remainder). */
  loyaltyPoints: bigint;
  /** β·N/n channel contribution. */
  skillPoints: bigint;
  /** Total points that would be added to `Miner.hashrateAmount`. */
  total: bigint;
};

const ZERO_REWARD: HashrateReward = {
  loyaltyPoints: 0n,
  skillPoints: 0n,
  total: 0n
};

/**
 * Hashrate points a play would credit, computed as the program
 * does, so a caller can preview them before deploying or
 * settling.
 *
 * - `stake` — net USD stake in the mint's native units
 *   (`PublicDeployment.deployedUsdAmount` for an existing deployment).
 * - `streak` — the streak multiplier `m`, already capped
 *   (`PublicDeployment.streakMultiplier` for an existing deployment, or
 *   {@link nextStreakMultiplier} to preview an upcoming one).
 * - `covered` / `totalTiles` — tiles selected (`n`) out of the board (`N`,
 *   {@link TILE_COUNT}); `covered` is in `1..=totalTiles`.
 * - `usdUnit` — `10^decimals` of the USD mint.
 *
 * The returned points are raw units with 2 display decimals
 * ({@link HASHRATE_DECIMALS}): raw 101 = 1.01 points.
 *
 * Returns an all-zero reward when `stake === 0n` or `covered === 0`.
 */
export function hashrateReward(
  stake: bigint,
  streak: number,
  covered: number,
  totalTiles: number,
  usdUnit: bigint,
  hashrateMultiplier: bigint = 1n
): HashrateReward {
  assertU64(stake, 'stake');
  assertU64(usdUnit, 'usdUnit');
  assertU64(hashrateMultiplier, 'hashrateMultiplier');

  // No stake or no coverage → no points (also guards the `covered` divisor).
  if (stake === 0n || covered === 0) {
    return ZERO_REWARD;
  }

  const coveredBig = BigInt(covered);
  const denom = coveredBig * usdUnit;

  // Channel numerators share `stake`; clearing the `N/n` division in the
  // single final divide keeps rounding to one floor.
  const skillNum = stake * (SKILL_WEIGHT * BigInt(totalTiles));
  const loyaltyNum = stake * (LOYALTY_WEIGHT * BigInt(streak) * coveredBig);

  // The boost scales the floored base total, and both channels with it so they keep summing to
  // `total`.
  const total = ((loyaltyNum + skillNum) / denom) * hashrateMultiplier;
  assertU64(total, 'hashrate reward total');
  // `total >= skillPoints` since `loyaltyNum >= 0n`, so `loyaltyPoints` never
  // goes negative. Loyalty absorbs the rounding remainder so the channels
  // sum to `total`.
  const skillPoints = (skillNum / denom) * hashrateMultiplier;
  const loyaltyPoints = total - skillPoints;

  return { loyaltyPoints, skillPoints, total };
}
