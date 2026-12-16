/// Cap on the streak multiplier credited toward the hashrate reward. The miner's live streak
/// (`Miner::current_streak_count`) is uncapped; only the multiplier frozen
/// onto a deployment is clamped here.
pub const REWARD_MAX_STREAK: u32 = 100;

/// Rounds a miner may skip without losing their streak.
pub const STREAK_GRACE_ROUNDS: u32 = 2;
