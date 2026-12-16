import { getSatrushErrorMessage, type SatrushError } from '@satrush/client';

const FIRST_SATRUSH_ERROR = 6000;

const toJson = (value: unknown) =>
  JSON.stringify(value, (_key, inner: unknown) =>
    typeof inner === 'bigint' ? inner.toString() : inner
  );

/** One line for the `err` of a transaction status or a simulation. */
export function describeTransactionError(error: unknown): string {
  if (typeof error === 'string') return error;
  if (
    typeof error === 'object' &&
    error !== null &&
    'InstructionError' in error
  ) {
    const [index, reason] = error.InstructionError as [
      number | bigint,
      unknown
    ];
    if (typeof reason === 'string')
      return `instruction ${index} failed: ${reason}`;
    if (typeof reason === 'object' && reason !== null && 'Custom' in reason) {
      const code = Number(reason.Custom);
      const message =
        code >= FIRST_SATRUSH_ERROR
          ? (getSatrushErrorMessage(code as SatrushError) as string | undefined)
          : undefined;
      return message
        ? `SatRush error ${code}: ${message}`
        : `instruction ${index} failed with custom error ${code}`;
    }
  }
  return toJson(error);
}
