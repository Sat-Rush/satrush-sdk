import { SHARE_OFFSET } from '../constants';
import { assertU64, U64_MAX } from './u64';

const BPS_DENOMINATOR = 10_000;

/** BTC value of a sats-vault share amount, as computed by {@link satsToBtc}. */
export type BtcSharesValue = {
  /** Value at the current exchange rate, before the claim fee. */
  gross: bigint;
  /** Fee withheld on claim; the payout is `gross - fee`. */
  fee: bigint;
};

/**
 * BTC value of `shares` against a vault holding `vaultAmount` BTC with
 * `vaultShares` shares issued (`SatsVault.btcAmount` / `SatsVault.btcShares`).
 * `claimFeeBps` is `SatrushConfig.vaultExitFeeBps`; pass `0` when only
 * the gross value matters. Zero `shares` value to zero without error;
 * `shares` exceeding `vaultShares` throws.
 */
export function satsToBtc(
  shares: bigint,
  vaultAmount: bigint,
  vaultShares: bigint,
  claimFeeBps: number
): BtcSharesValue {
  assertU64(shares, 'shares');
  assertU64(vaultAmount, 'vaultAmount');
  assertU64(vaultShares, 'vaultShares');
  if (
    !Number.isInteger(claimFeeBps) ||
    claimFeeBps < 0 ||
    claimFeeBps > BPS_DENOMINATOR
  ) {
    throw new Error(
      `claimFeeBps must be an integer between 0 and ${BPS_DENOMINATOR}`
    );
  }

  if (shares === 0n) {
    return { gross: 0n, fee: 0n };
  }
  if (shares > vaultShares) {
    throw new Error("shares exceed the vault's issued shares");
  }

  const gross = (shares * (vaultAmount + 1n)) / (vaultShares + SHARE_OFFSET);
  const fee = (gross * BigInt(claimFeeBps)) / BigInt(BPS_DENOMINATOR);
  return { gross, fee };
}

/**
 * Shares minted for depositing `btcAmount` BTC into a vault holding
 * `vaultAmount` BTC with `vaultShares` shares issued (`SatsVault.btcAmount` /
 * `SatsVault.btcShares`): scaled by the vault's virtual
 * `(shares + SHARE_OFFSET) / (assets + 1)` ratio and floored, so an empty
 * vault mints {@link SHARE_OFFSET} shares per satoshi. Throws when the result
 * exceeds `u64::MAX`.
 */
export function btcToSats(
  btcAmount: bigint,
  vaultAmount: bigint,
  vaultShares: bigint
): bigint {
  assertU64(btcAmount, 'btcAmount');
  assertU64(vaultAmount, 'vaultAmount');
  assertU64(vaultShares, 'vaultShares');

  const shares =
    (btcAmount * (vaultShares + SHARE_OFFSET)) / (vaultAmount + 1n);
  if (shares > U64_MAX) {
    throw new Error('share amount is not computable for the vault state');
  }
  return shares;
}
