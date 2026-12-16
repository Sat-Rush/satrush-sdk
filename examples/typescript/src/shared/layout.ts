/**
 * Every account starts with an 8-byte header that includes its layout version.
 * The generated decoders do not check it: they would turn an account of
 * another version into plausible nonsense. So the examples read accounts
 * only through `decodeChecked`.
 */
import {
  BOARD_DISCRIMINATOR,
  getBoardDecoder,
  getBoardSize,
  getSatrushConfigDecoder,
  getSatrushConfigSize,
  SATRUSH_CONFIG_DISCRIMINATOR,
  SATRUSH_PROGRAM_ADDRESS
} from '@satrush/client';
import type { Address, Decoder, ReadonlyUint8Array } from '@solana/kit';

/** The program on this cluster is not the one this client was made for. Never retried. */
export class LayoutError extends Error {}

export type Layout<T> = {
  discriminator: ReadonlyUint8Array;
  size: number;
  decoder: Decoder<T>;
};

export const CONFIG = {
  discriminator: SATRUSH_CONFIG_DISCRIMINATOR,
  size: getSatrushConfigSize(),
  decoder: getSatrushConfigDecoder()
};
export const BOARD = {
  discriminator: BOARD_DISCRIMINATOR,
  size: getBoardSize(),
  decoder: getBoardDecoder()
};

/** `context` names the client version and the RPC endpoint in the error message. */
export function decodeChecked<T>(
  name: string,
  account: { programAddress: Address; data: ReadonlyUint8Array },
  layout: Layout<T>,
  context: string
): T {
  const matches =
    account.programAddress === SATRUSH_PROGRAM_ADDRESS &&
    account.data.length === layout.size &&
    layout.discriminator.every((byte, i) => account.data[i] === byte);
  if (!matches) {
    throw new LayoutError(
      `The ${name} account does not have the layout this client expects (${context}). ` +
        'Use the client release that matches the program on this cluster.'
    );
  }
  return layout.decoder.decode(account.data);
}
