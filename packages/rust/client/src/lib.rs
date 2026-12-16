// Codama-generated code is excluded from linting: rustfmt is skipped and all
// clippy/rustc warnings are allowed, so regenerating the client can never break
// `pnpm lint` even if Codama emits a newly-lintable construct.
#[rustfmt::skip]
#[allow(clippy::all, warnings)]
mod generated;
mod builders;
mod constants;
#[cfg(feature = "fetch")]
pub mod gpa;
mod pda;
mod utils;

pub use builders::*;
pub use constants::*;
pub use pda::*;
pub use utils::*;
pub use utils::{mint, rng};

pub use generated::accounts;
pub use generated::errors::*;
pub use generated::instructions;
pub use generated::programs::*;
pub use generated::types;

#[cfg(feature = "fetch")]
pub use generated::shared::*;

#[cfg(feature = "fetch")]
pub(crate) use generated::*;
