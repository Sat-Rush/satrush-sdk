import {
  address,
  createSolanaRpcFromTransport,
  getBase58Encoder,
  type Address,
  type ReadonlyUint8Array,
  type RpcTransport
} from '@solana/kit';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  fetchEpochVaultEntriesByAuthority,
  fetchGrubstakeAirdropsByAuthority,
  fetchOneBtcVaultEntriesByAuthority,
  fetchPublicDeploymentsByAuthority,
  getEpochVaultEntryEncoder,
  getGrubstakeAirdropEncoder,
  getOneBtcVaultEntryEncoder,
  getPublicDeploymentEncoder,
  SATRUSH_PROGRAM_ADDRESS
} from '../src';

const ME = address('7EqQdEULxWcraVx3mXKFjc84LhCkMGZCkRuDpvcMwJeK');
const SOMEONE = address('SysvarC1ock11111111111111111111111111111111');
const NOBODY = address('SysvarRent111111111111111111111111111111111');

type Filter = { memcmp: { offset: number; bytes: string; encoding: string } };
type Config = { encoding: string; commitment?: string; filters: Filter[] };

/** The program's accounts, and the requests made for them. */
let accounts: Map<Address, ReadonlyUint8Array>;
let requests: { method: string; params: [string, Config] }[];

/** Answers `getProgramAccounts` as an RPC node does: an account has to pass every filter. */
const transport: RpcTransport = async <T>({
  payload,
  signal
}: Parameters<RpcTransport>[0]) => {
  signal?.throwIfAborted();
  const { id, method, params } = payload as {
    id: string;
    method: string;
    params: [string, Config];
  };
  requests.push({ method, params });
  const passes = (data: ReadonlyUint8Array) =>
    params[1].filters.every(({ memcmp }) => {
      const bytes = getBase58Encoder().encode(memcmp.bytes);
      const offset = Number(memcmp.offset);
      return bytes.every((byte, i) => data[offset + i] === byte);
    });
  const result = [...accounts]
    .filter(([, data]) => passes(data))
    .map(([pubkey, data]) => ({
      pubkey,
      account: {
        data: [Buffer.from(data).toString('base64'), 'base64'],
        executable: false,
        lamports: 5_000_000n,
        owner: SATRUSH_PROGRAM_ADDRESS,
        space: BigInt(data.length)
      }
    }));
  return { jsonrpc: '2.0', id, result } as T;
};
const rpc = createSolanaRpcFromTransport(transport);

const zeros = (length: number) => new Uint8Array(length);
const deployment = (authority: Address, roundId: number) =>
  getPublicDeploymentEncoder().encode({
    bump: 255,
    padding: zeros(7),
    authority,
    automation: NOBODY,
    deployedUsdAmount: 1_000_000n,
    totalStakeUsdAmount: 1_000_000n,
    affiliatePointsUsdAmount: 0n,
    roundId,
    selectionMask: 1,
    streakMultiplier: 1,
    hasAutomation: false,
    isGrubstakeFunded: false,
    reserved: zeros(18)
  });
const epochEntry = (authority: Address, iterationId: number, tickets: bigint) =>
  getEpochVaultEntryEncoder().encode({
    bump: 255,
    padding: zeros(7),
    authority,
    iterationId,
    pageIndex: 0,
    tickets,
    reserved: zeros(24)
  });
const btcEntry = (authority: Address, iterationId: number, start: bigint) =>
  getOneBtcVaultEntryEncoder().encode({
    authority,
    startTicketId: start,
    ticketsCount: 5n,
    iterationId,
    reserved: zeros(28)
  });
const airdrop = (authority: Address, usdAmount: bigint) =>
  getGrubstakeAirdropEncoder().encode({
    authority,
    usdAmount,
    expirationTimestamp: 1_800_000_000n,
    reserved: zeros(16)
  });

beforeEach(() => {
  requests = [];
  const data = [
    deployment(ME, 7),
    deployment(SOMEONE, 7),
    deployment(ME, 9),
    epochEntry(ME, 3, 40n),
    epochEntry(SOMEONE, 3, 50n),
    epochEntry(ME, 4, 60n),
    btcEntry(ME, 3, 0n),
    btcEntry(ME, 4, 5n),
    btcEntry(SOMEONE, 4, 10n),
    btcEntry(ME, 4, 15n),
    airdrop(SOMEONE, 1n),
    airdrop(ME, 2n)
  ];
  // Any valid addresses do: each is the base58 of a distinct ending.
  accounts = new Map(
    data.map((bytes, i) => [
      address(`SysvarC1ock1111111111111111111111111111111${'ABCDEFGHJKLM'[i]}`),
      bytes
    ])
  );
});

describe('account queries', () => {
  it('finds the open deployments of a wallet', async () => {
    const found = await fetchPublicDeploymentsByAuthority(rpc, ME);

    expect(found.map(({ data }) => data.roundId)).toEqual([7, 9]);
    expect(found.every(({ data }) => data.authority === ME)).toBe(true);
    expect(found[0]?.address).toBe([...accounts.keys()][0]);
    expect(found[0]?.programAddress).toBe(SATRUSH_PROGRAM_ADDRESS);
  });

  it('finds the epoch tickets of a wallet in every iteration', async () => {
    const found = await fetchEpochVaultEntriesByAuthority(rpc, ME);

    expect(found.map(({ data }) => [data.iterationId, data.tickets])).toEqual([
      [3, 40n],
      [4, 60n]
    ]);
  });

  it('finds the 1 BTC tickets a wallet bought in one iteration', async () => {
    const found = await fetchOneBtcVaultEntriesByAuthority(rpc, ME, 4);

    expect(found.map(({ data }) => data.startTicketId)).toEqual([5n, 15n]);
  });

  it('finds the grubstake airdrops of a wallet', async () => {
    const found = await fetchGrubstakeAirdropsByAuthority(rpc, ME);

    expect(found.map(({ data }) => data.usdAmount)).toEqual([2n]);
  });

  it('returns an empty list for a wallet without accounts', async () => {
    expect(await fetchPublicDeploymentsByAuthority(rpc, NOBODY)).toEqual([]);
    expect(await fetchEpochVaultEntriesByAuthority(rpc, NOBODY)).toEqual([]);
    expect(await fetchOneBtcVaultEntriesByAuthority(rpc, NOBODY, 4)).toEqual(
      []
    );
    expect(await fetchGrubstakeAirdropsByAuthority(rpc, NOBODY)).toEqual([]);
  });

  it('passes the commitment and the abort signal on', async () => {
    await fetchEpochVaultEntriesByAuthority(rpc, ME, {
      commitment: 'processed'
    });

    expect(requests[0]?.method).toBe('getProgramAccounts');
    expect(requests[0]?.params[0]).toBe(SATRUSH_PROGRAM_ADDRESS);
    expect(requests[0]?.params[1].commitment).toBe('processed');

    await expect(
      fetchEpochVaultEntriesByAuthority(rpc, ME, {
        abortSignal: AbortSignal.abort(new Error('stopped'))
      })
    ).rejects.toThrow('stopped');
  });
});
