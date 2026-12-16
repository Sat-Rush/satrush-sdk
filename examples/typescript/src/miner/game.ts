/** Everything the miner needs from the chain. */
import {
  buildDeployPublicInstruction,
  getBoardAddress,
  getSatrushConfigAddress,
  selectionMaskFromTiles,
  TILE_COUNT
} from '@satrush/client';
import {
  findAssociatedTokenPda,
  getTokenDecoder,
  TOKEN_PROGRAM_ADDRESS
} from '@solana-program/token';

import type { Log } from '../shared/cli';
import type { Connection } from '../shared/connection';
import { BOARD, CONFIG } from '../shared/layout';
import { formatUsd } from '../shared/usd';
import { watchAccount } from '../shared/watch';
import type { BoardUpdate, Deploy } from './miner';

/** Enough SOL for the accounts a deploy creates, and fees. */
const MIN_WALLET_LAMPORTS = 10_000_000n;

export type Game = {
  /** What the wallet lacks for a deploy, or null. */
  walletProblem: string | null;
  /** The current round, then every change of the board. */
  rounds(signal: AbortSignal, log: Log): AsyncIterableIterator<BoardUpdate>;
  deploy: Deploy;
};

export async function openGame(
  connection: Connection,
  deployUsd: bigint
): Promise<Game> {
  const { wallet, readAccounts, decode, send } = connection;
  const [[configAddress], [boardAddress]] = await Promise.all([
    getSatrushConfigAddress(),
    getBoardAddress()
  ]);

  const first = await readAccounts([configAddress, wallet]);
  const { usdMint, minDeployUsdAmount } = decode(
    'config',
    first.accounts[0],
    CONFIG
  );
  if (deployUsd < minDeployUsdAmount)
    throw new Error(
      `DEPLOY_USD is below the program's minimum of ${formatUsd(minDeployUsdAmount)}`
    );

  const [usdAddress] = await findAssociatedTokenPda({
    owner: wallet,
    tokenProgram: TOKEN_PROGRAM_ADDRESS,
    mint: usdMint
  });
  const usd = (await readAccounts([usdAddress])).accounts[0];

  return {
    walletProblem: walletProblem(
      first.accounts[1]?.lamports ?? 0n,
      usd && usd.data.length > 0
        ? getTokenDecoder().decode(usd.data).amount
        : null,
      deployUsd
    ),

    async *rounds(signal, log) {
      for await (const { account, slot } of watchAccount(
        connection,
        boardAddress,
        signal,
        log
      ))
        yield { roundId: decode('board', account, BOARD).roundId, slot };
    },

    async deploy(roundId, tiles, amount, slot) {
      const selected = Array.from({ length: TILE_COUNT }, (_, tile) =>
        tiles.includes(tile)
      );
      const instruction = await buildDeployPublicInstruction(
        wallet,
        usdMint,
        roundId,
        selectionMaskFromTiles(selected),
        amount
      );
      return send(instruction, slot);
    }
  };
}

function walletProblem(
  lamports: bigint,
  usd: bigint | null,
  stake: bigint
): string | null {
  if (lamports < MIN_WALLET_LAMPORTS)
    return 'the wallet needs at least 0.01 SOL for fees and account rent';
  if (usd === null)
    return 'the wallet has no USD token account: send it some USD first';
  if (usd < stake)
    return `the wallet holds ${formatUsd(usd)}, less than the ${formatUsd(stake)} stake`;
  return null;
}
