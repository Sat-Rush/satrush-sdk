import { address } from '@solana/kit';

/** The satrush-rng entropy program. */
export const RNG_PROGRAM_ADDRESS = address(
  'SatRngpc6hC9uMXqS4dRk4trqhySktoxMXYSSRbjemd'
);

/** The SlotHashes sysvar: the rng program gates missed-round rearms on it. */
export const SLOT_HASHES_ADDRESS = address(
  'SysvarS1otHashes111111111111111111111111111'
);

/** The rounds rotor tag — PDA `['rotor', 'round']`. */
export const ROUND_ROTOR_TAG = 'round';

/** The epoch draw rotor tag — PDA `['rotor', 'epoch']`. */
export const EPOCH_ROTOR_TAG = 'epoch';

/** The 1 BTC draw rotor tag — PDA `['rotor', 'btc']`. */
export const BTC_ROTOR_TAG = 'btc';
