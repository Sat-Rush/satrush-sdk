import { describe, expect, it } from 'vitest';
import { btcToSats, satsToBtc, SHARE_OFFSET } from '../../src';

/** 10% claim fee, matching the program's default `SatrushConfig::vault_exit_fee_bps`. */
const CLAIM_FEE_BPS = 1_000;

describe('satsToBtc', () => {
  it('values shares at the current exchange rate', () => {
    // 100 BTC / 100k shares (offset parity): 50k shares -> gross 50, fee 5 (10%).
    expect(satsToBtc(50_000n, 100n, 100_000n, CLAIM_FEE_BPS)).toEqual({
      gross: 50n,
      fee: 5n
    });
  });

  it('matches the on-chain payout for a full drain of an appreciated vault', () => {
    // 55 BTC / 50k shares (appreciated): all shares -> gross 54, fee 5,
    // matching the on-chain redeem payout of 49 (the vault keeps the
    // remaining 6 as `leftovers`).
    expect(satsToBtc(50_000n, 55n, 50_000n, CLAIM_FEE_BPS)).toEqual({
      gross: 54n,
      fee: 5n
    });
  });

  it('floors gross and fee', () => {
    // 1k shares of 10 BTC / 3k shares: gross floor(1000*11/4000) = 2,
    // fee floor(200/10000) = 0.
    expect(satsToBtc(1_000n, 10n, 3_000n, CLAIM_FEE_BPS)).toEqual({
      gross: 2n,
      fee: 0n
    });
  });

  it('yields gross only at zero fee bps', () => {
    expect(satsToBtc(50_000n, 100n, 100_000n, 0)).toEqual({
      gross: 50n,
      fee: 0n
    });
  });

  it('values zero shares at zero', () => {
    expect(satsToBtc(0n, 100n, 100_000n, CLAIM_FEE_BPS)).toEqual({
      gross: 0n,
      fee: 0n
    });
    // Even against an empty vault.
    expect(satsToBtc(0n, 0n, 0n, CLAIM_FEE_BPS)).toEqual({
      gross: 0n,
      fee: 0n
    });
  });

  it('rejects an invalid claimFeeBps', () => {
    // Fractional bps (easy to produce with float math upstream).
    expect(() => satsToBtc(50n, 100n, 100_000n, 10.5)).toThrow(/claimFeeBps/);
    expect(() => satsToBtc(50n, 100n, 100_000n, -1000)).toThrow(/claimFeeBps/);
    expect(() => satsToBtc(50n, 100n, 100_000n, 10_001)).toThrow(/claimFeeBps/);
  });

  it('withholds the entire gross at the full 10000 bps fee', () => {
    expect(satsToBtc(50_000n, 100n, 100_000n, 10_000)).toEqual({
      gross: 50n,
      fee: 50n
    });
  });

  it('rejects overdraw', () => {
    expect(() => satsToBtc(100_001n, 100n, 100_000n, CLAIM_FEE_BPS)).toThrow(
      /exceed/
    );
    // Any nonzero claim against an empty vault is an overdraw.
    expect(() => satsToBtc(1n, 5n, 0n, CLAIM_FEE_BPS)).toThrow(/exceed/);
  });

  it('handles u64-scale values without precision loss', () => {
    // shares == vaultShares at u64::MAX: gross is the whole vault minus the
    // sliver absorbed by the virtual base.
    const max = 18446744073709551615n;
    const gross = satsToBtc(max, max, max, CLAIM_FEE_BPS).gross;
    expect(gross <= max && gross > max - SHARE_OFFSET).toBe(true);
  });
});

describe('btcToSats', () => {
  it('mints the first deposit at the offset rate', () => {
    expect(btcToSats(100n, 0n, 0n)).toBe(100n * SHARE_OFFSET);
  });

  it('mints later deposits at the exchange rate, floored', () => {
    // 55 BTC / 50k shares: 11 BTC -> floor(11 * 51_000 / 56) = 10_017 shares,
    // matching the on-chain deposit.
    expect(btcToSats(11n, 55n, 50_000n)).toBe(10_017n);
    // 10 BTC -> floor(10 * 51_000 / 56) = 9_107 shares.
    expect(btcToSats(10n, 55n, 50_000n)).toBe(9_107n);
  });

  it('mints shares for a small deposit into an appreciated vault', () => {
    // 2x appreciated: 1 satoshi mints ~SHARE_OFFSET/2 shares instead of
    // flooring to zero like the pre-offset math did.
    expect(btcToSats(1n, 2_000n, 1_000_000n)).toBe(500n);
  });

  it('mints zero shares for a zero deposit', () => {
    expect(btcToSats(0n, 100n, 100_000n)).toBe(0n);
    expect(btcToSats(0n, 0n, 0n)).toBe(0n);
  });

  it('values deposits against shares issued without BTC', () => {
    // The virtual satoshi keeps the on-chain denominator nonzero, so this
    // (unreachable post-reset) state values deposits instead of throwing.
    expect(btcToSats(1n, 0n, 100n)).toBe(1_100n);
  });

  it('throws where the on-chain math fails', () => {
    // Result exceeds u64: MAX BTC against a nearly-empty vault.
    expect(() => btcToSats(18446744073709551615n, 1n, 2n)).toThrow(
      /not computable/
    );
  });

  it('rejects inputs outside the u64 range', () => {
    // Negative bigints slip past the overdraw check (-5n > 100n is false).
    expect(() => satsToBtc(-5n, 100n, 100_000n, 0)).toThrow(/u64/);
    expect(() => satsToBtc(50n, 2n ** 70n, 100_000n, 0)).toThrow(/u64/);
    expect(() => btcToSats(-1n, 100n, 100_000n)).toThrow(/u64/);
    expect(() => btcToSats(1n, 2n ** 70n, 100_000n)).toThrow(/u64/);
  });

  it('round-trips with satsToBtc at zero fee', () => {
    // Deposit at offset parity, then value the minted shares against the
    // post-deposit vault state: exact round trip.
    const deposit = 11n;
    const vaultAmount = 100n;
    const vaultShares = 100_000n;
    const shares = btcToSats(deposit, vaultAmount, vaultShares);
    expect(shares).toBe(11_000n);
    expect(
      satsToBtc(shares, vaultAmount + deposit, vaultShares + shares, 0).gross
    ).toBe(deposit);
  });
});
