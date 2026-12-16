/**
 * Virtual share base used by the on-chain vault math (decimal offset of 3):
 * conversions behave as if `SHARE_OFFSET` extra shares and 1 extra satoshi
 * always exist, so an empty vault mints 1_000 shares per satoshi.
 */
export const SHARE_OFFSET = 1_000n;
