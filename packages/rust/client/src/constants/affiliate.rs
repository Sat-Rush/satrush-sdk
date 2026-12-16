/// Affiliate tag rules, the same as the program's:
/// 3–16 bytes of `a-z`, `0-9`, `_` or `-`. Checking client-side turns an
/// invalid tag into an error here instead of an on-chain rejection — or, past
/// the 32-byte seed limit, a panic inside `find_program_address`.
pub const AFFILIATE_TAG_MIN_LEN: usize = 3;
pub const AFFILIATE_TAG_MAX_LEN: usize = 16;
