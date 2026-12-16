/**
 * Affiliate tag rules, the same as the program's:
 * 3-16 bytes of `a-z`, `0-9`, `_` or `-`. Checking client-side turns an
 * invalid tag into a clear error instead of an on-chain rejection.
 */
export const AFFILIATE_TAG_MIN_LEN = 3;
export const AFFILIATE_TAG_MAX_LEN = 16;
