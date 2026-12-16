/** Not exported from the package. */
export const U64_MAX = 18446744073709551615n;

/** Throws unless `value` fits in a u64, like the program's account fields. */
export function assertU64(value: bigint, name: string): void {
  if (value < 0n || value > U64_MAX) {
    throw new Error(`${name} is outside the u64 range`);
  }
}
