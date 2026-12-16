/// Flag bit pausing `deploy_public` and `execute_public_automation`.
pub const FLAG_DEPLOYS_PAUSED: u8 = 1 << 0;
/// Flag bit pausing `settle_deploy_public`.
pub const FLAG_SETTLEMENTS_PAUSED: u8 = 1 << 1;
/// Flag bit pausing `rotate_round`.
pub const FLAG_ROTATIONS_PAUSED: u8 = 1 << 2;
