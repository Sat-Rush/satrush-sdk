import type { Address } from '@solana/kit';

import type {
  EpochVaultIteration,
  PublicDeployment,
  Round
} from '../generated';

/**
 * Conveniences over the generated account types.
 *
 * The on-chain layouts hold no optional fields: every field sits at a fixed
 * offset, and an optional value is a plain field plus a presence flag. Lists
 * of records are stored as parallel arrays. These helpers give the natural
 * view back.
 */

/** The winning tile of a round, or `null` until the round is revealed. */
export function getRoundWinningTile(
  round: Pick<Round, 'winningTile' | 'isWinningTileRevealed'>
): number | null {
  return round.isWinningTileRevealed ? round.winningTile : null;
}

/**
 * The `PublicAutomation` account that created a deployment, or `null` for a
 * manual deploy.
 */
export function getDeploymentAutomation(
  deployment: Pick<PublicDeployment, 'automation' | 'hasAutomation'>
): Address | null {
  return deployment.hasAutomation ? deployment.automation : null;
}

/** One selected winner of an epoch draw. */
export type EpochWinner = {
  /** Position in the draw, from 0; also the `rank` argument of `distributeEpochReward`. */
  rank: number;
  authority: Address;
  /** The page the winner's entry is on. */
  pageIndex: number;
  tickets: bigint;
  /** Whether the winner's reward has been paid into their miner profile. */
  distributed: boolean;
};

/** The winners selected so far in an epoch iteration, in rank order. */
export function getEpochWinners(
  iteration: Pick<
    EpochVaultIteration,
    | 'winnersSelected'
    | 'winnersAuthorities'
    | 'winnersPageIndexes'
    | 'winnersTickets'
    | 'winnersDistributed'
  >
): EpochWinner[] {
  return Array.from({ length: iteration.winnersSelected }, (_, rank) => ({
    rank,
    authority: iteration.winnersAuthorities[rank],
    pageIndex: iteration.winnersPageIndexes[rank],
    tickets: iteration.winnersTickets[rank],
    distributed: iteration.winnersDistributed[rank]
  }));
}
