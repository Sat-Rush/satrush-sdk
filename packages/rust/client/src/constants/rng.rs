use solana_pubkey::Pubkey;

/// The satrush-rng entropy program.
pub const RNG_PROGRAM_ID: Pubkey = Pubkey::from_str_const("SatRngpc6hC9uMXqS4dRk4trqhySktoxMXYSSRbjemd");

/// The rounds rotor tag — PDA `[b"rotor", b"round"]`.
pub const ROUND_ROTOR_TAG: &[u8] = b"round";

/// The epoch draw rotor tag — PDA `[b"rotor", b"epoch"]`.
pub const EPOCH_ROTOR_TAG: &[u8] = b"epoch";

/// The 1 BTC draw rotor tag — PDA `[b"rotor", b"btc"]`.
pub const BTC_ROTOR_TAG: &[u8] = b"btc";
