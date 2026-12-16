/** One wallet's connection to the chain: reads accounts and sends transactions. */
import { readFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';

import clientPackage from '@satrush/client/package.json';
import { getSetComputeUnitPriceInstruction } from '@solana-program/compute-budget';
import {
  appendTransactionMessageInstructions,
  compileTransaction,
  createKeyPairFromBytes,
  createSolanaRpc,
  createSolanaRpcSubscriptions,
  createTransactionMessage,
  getAddressFromPublicKey,
  getBase64EncodedWireTransaction,
  getBase64Encoder,
  getSignatureFromTransaction,
  pipe,
  setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransaction,
  type Address,
  type Instruction,
  type ReadonlyUint8Array,
  type RpcSubscriptions,
  type Signature,
  type SolanaRpcSubscriptionsApi
} from '@solana/kit';

import { describeTransactionError } from './errors';
import { decodeChecked, LayoutError, type Layout } from './layout';
import type { SharedSettings } from './settings';

export const COMMITMENT = 'confirmed';
const MAX_STATUS_ERRORS = 5;

/** Without a limit, an endpoint that stops answering would hang the example. */
const REQUEST_TIMEOUT_MS = 15_000;
const STATUS_POLL_MS = 1_000;

export type RawAccount = {
  programAddress: Address;
  data: ReadonlyUint8Array;
  lamports: bigint;
};

export type SendResult =
  | { status: 'confirmed'; signature: string }
  /** Sent, but it is not certain what became of it. */
  | { status: 'unknown'; signature: string }
  | { status: 'simulated' }
  /** It did not and will not take effect. */
  | { status: 'failed'; reason: string };

export function describeResult(result: SendResult): string {
  switch (result.status) {
    case 'confirmed':
      return `confirmed, ${result.signature}`;
    case 'unknown':
      return `outcome unknown, ${result.signature}`;
    case 'simulated':
      return 'simulated, not sent';
    case 'failed':
      return `failed: ${result.reason}`;
  }
}

export type Connection = {
  wallet: Address;
  rpcSubscriptions: RpcSubscriptions<SolanaRpcSubscriptionsApi>;
  /** Null: the account does not exist. `slot` is the one they were read at. */
  readAccounts(
    addresses: Address[]
  ): Promise<{ slot: bigint; accounts: (RawAccount | null)[] }>;
  /** Decodes a SatRush account. Throws a `LayoutError` if it is not what the client expects. */
  decode<T>(name: string, raw: RawAccount | null, layout: Layout<T>): T;
  /**
   * Simulates the transaction, then sends it if the example runs live. If it
   * throws, nothing was sent. With `minSlot`, an RPC node that has not reached
   * that slot refuses, instead of simulating on old data.
   */
  send(instruction: Instruction, minSlot?: bigint): Promise<SendResult>;
};

export async function connect(settings: SharedSettings): Promise<Connection> {
  const keyPair = await createKeyPairFromBytes(
    await readKeypair(settings.keypairPath)
  );
  const wallet = await getAddressFromPublicKey(keyPair.publicKey);
  const rpc = createSolanaRpc(settings.rpcUrl);
  const rpcSubscriptions = createSolanaRpcSubscriptions(settings.wsUrl);
  const limited = () => ({
    abortSignal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  });
  // Only the host: RPC URLs often contain an API key.
  const context = `client ${clientPackage.version}, RPC ${new URL(settings.rpcUrl).host}`;

  async function readAccounts(
    addresses: Address[]
  ): Promise<{ slot: bigint; accounts: (RawAccount | null)[] }> {
    const { context: at, value } = await rpc
      .getMultipleAccounts(addresses, {
        commitment: COMMITMENT,
        encoding: 'base64'
      })
      .send(limited());
    const accounts = value.map(
      account =>
        account && {
          programAddress: account.owner,
          data: getBase64Encoder().encode(account.data[0]),
          lamports: account.lamports
        }
    );
    return { slot: at.slot, accounts };
  }

  function decode<T>(
    name: string,
    account: RawAccount | null,
    layout: Layout<T>
  ): T {
    if (account === null)
      throw new LayoutError(
        `SatRush is not set up on this cluster (${context})`
      );
    return decodeChecked(name, account, layout, context);
  }

  async function send(
    instruction: Instruction,
    minSlot?: bigint
  ): Promise<SendResult> {
    const { value: blockhash } = await rpc
      .getLatestBlockhash({ commitment: COMMITMENT, minContextSlot: minSlot })
      .send(limited());
    const instructions = [instruction];
    if (settings.priorityFeeMicroLamports > 0n) {
      instructions.unshift(
        getSetComputeUnitPriceInstruction({
          microLamports: settings.priorityFeeMicroLamports
        })
      );
    }
    const transaction = pipe(
      createTransactionMessage({ version: 0 }),
      message => setTransactionMessageFeePayer(wallet, message),
      message =>
        setTransactionMessageLifetimeUsingBlockhash(blockhash, message),
      message => appendTransactionMessageInstructions(instructions, message),
      message => compileTransaction(message)
    );

    const { value: simulation } = await rpc
      .simulateTransaction(getBase64EncodedWireTransaction(transaction), {
        commitment: COMMITMENT,
        encoding: 'base64',
        minContextSlot: minSlot,
        replaceRecentBlockhash: true,
        sigVerify: false
      })
      .send(limited());
    if (simulation.err)
      return {
        status: 'failed',
        reason: describeTransactionError(simulation.err)
      };
    if (!settings.live) return { status: 'simulated' };

    // The client's builders mark the wallet with a placeholder signer, so the
    // compiled transaction is signed directly instead of through kit's signers.
    const signed = await signTransaction([keyPair], transaction);
    const signature = getSignatureFromTransaction(signed);
    try {
      await rpc
        .sendTransaction(getBase64EncodedWireTransaction(signed), {
          encoding: 'base64',
          preflightCommitment: COMMITMENT,
          skipPreflight: true
        })
        .send(limited());
    } catch {
      // It may have been accepted all the same: the signature's status tells.
    }
    return confirm(signature, blockhash.lastValidBlockHeight);
  }

  async function confirm(
    signature: Signature,
    lastValidBlockHeight: bigint
  ): Promise<SendResult> {
    let errors = 0;
    while (errors < MAX_STATUS_ERRORS) {
      await sleep(STATUS_POLL_MS);
      try {
        const height = await rpc
          .getBlockHeight({ commitment: COMMITMENT })
          .send(limited());
        const { value } = await rpc
          .getSignatureStatuses([signature])
          .send(limited());
        const status = value[0];
        if (
          status?.confirmationStatus === 'confirmed' ||
          status?.confirmationStatus === 'finalized'
        ) {
          return status.err
            ? {
                status: 'failed',
                reason: describeTransactionError(status.err)
              }
            : { status: 'confirmed', signature };
        }
        // Its blockhash expired, so it can no longer land. But it may have
        // landed already, if the node that answered lags behind.
        if (!status && height > lastValidBlockHeight) break;
        errors = 0;
      } catch {
        errors += 1;
      }
    }
    return { status: 'unknown', signature };
  }

  return { wallet, rpcSubscriptions, readAccounts, decode, send };
}

/** Reads a Solana CLI keypair file. Error messages never include its contents. */
async function readKeypair(path: string): Promise<Uint8Array> {
  let bytes: unknown;
  try {
    bytes = JSON.parse(await readFile(path, 'utf8'));
  } catch (error) {
    const missing = (error as NodeJS.ErrnoException).code === 'ENOENT';
    // No `cause`: a JSON syntax error quotes the text it failed on, here a key.
    // eslint-disable-next-line preserve-caught-error
    throw new Error(
      `KEYPAIR_PATH: ${missing ? 'no such file' : 'cannot read'}: ${path}`
    );
  }
  if (!Array.isArray(bytes) || bytes.length !== 64) {
    throw new Error(`KEYPAIR_PATH: not a Solana CLI keypair file: ${path}`);
  }
  return Uint8Array.from(bytes as number[]);
}
