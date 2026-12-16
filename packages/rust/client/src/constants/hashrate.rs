/// Display decimals of hashrate points: 1 raw unit = 0.01 point.
pub const HASHRATE_DECIMALS: u8 = 2;

/// Raw hashrate units per vault ticket (10^HASHRATE_DECIMALS): one ticket costs 1.00 point.
pub const HASHRATE_PER_TICKET: u64 = 100;

/// Loyalty channel weight (α) in the hashrate reward formula.
pub const LOYALTY_WEIGHT: u64 = 1;

/// Skill channel weight (β) in the hashrate reward formula.
pub const SKILL_WEIGHT: u64 = 1;

/// Rounds after a Sat Strike during which settled plays earn boosted hashrate.
pub const STRIKE_BOOST_ROUNDS: u32 = 240;

/// Hashrate multiplier during the post-strike boost window. Pass it as
/// [`hashrate_reward`](crate::hashrate_reward)'s `hashrate_multiplier` when
/// `Round::is_hashrate_boosted` is set; pass 1 otherwise.
pub const STRIKE_BOOST_HASHRATE_MULTIPLIER: u64 = 2;
