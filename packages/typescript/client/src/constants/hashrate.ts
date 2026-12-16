/** Display decimals of hashrate points: 1 raw unit = 0.01 point. */
export const HASHRATE_DECIMALS = 2;

/** Raw hashrate units per vault ticket (10^HASHRATE_DECIMALS): one ticket costs 1.00 point. */
export const HASHRATE_PER_TICKET = 100n;

/** Loyalty channel weight (α) in the hashrate reward formula. */
export const LOYALTY_WEIGHT = 1n;

/** Skill channel weight (β) in the hashrate reward formula. */
export const SKILL_WEIGHT = 1n;

/** Rounds after a Sat Strike during which settled plays earn boosted hashrate. */
export const STRIKE_BOOST_ROUNDS = 240;

/** Hashrate multiplier during the post-strike boost window. Pass it as {@link hashrateReward}'s `hashrateMultiplier` when `Round.isHashrateBoosted` is set. */
export const STRIKE_BOOST_HASHRATE_MULTIPLIER = 2n;
