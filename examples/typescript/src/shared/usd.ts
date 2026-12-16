/** USD amounts on chain have 6 decimals. */
const USD_DECIMALS = 6;
export const U64_MAX = 2n ** 64n - 1n;

/** Decimal dollars to base units: "1.5" -> 1500000n. `name` is the setting, for the error. */
export function parseUsd(name: string, text: string): bigint {
  const match = /^(\d+)(?:\.(\d{1,6}))?$/.exec(text);
  const amount =
    match && BigInt(match[1] + (match[2] ?? '').padEnd(USD_DECIMALS, '0'));
  if (amount === null || amount > U64_MAX) {
    throw new Error(
      `${name} must be a USD amount with up to ${USD_DECIMALS} decimals, got "${text}"`
    );
  }
  return amount;
}

export function formatUsd(amount: bigint): string {
  const digits = amount.toString().padStart(USD_DECIMALS + 1, '0');
  const cents = digits.slice(-USD_DECIMALS).replace(/0{1,4}$/, '');
  return `${digits.slice(0, -USD_DECIMALS)}.${cents} USD`;
}
