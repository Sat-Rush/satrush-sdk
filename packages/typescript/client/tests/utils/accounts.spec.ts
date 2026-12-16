import { address } from '@solana/kit';
import { describe, expect, it } from 'vitest';

import { getDeploymentAutomation, getEpochWinners, getRoundWinningTile } from '../../src';

const SOMEONE = address('11111111111111111111111111111112');
const NOBODY = address('11111111111111111111111111111111');

describe('getRoundWinningTile', () => {
  it('is null until the round is revealed, whatever the tile field holds', () => {
    expect(getRoundWinningTile({ winningTile: 7, isWinningTileRevealed: false })).toBeNull();
  });

  it('returns the tile once revealed, tile 0 included', () => {
    expect(getRoundWinningTile({ winningTile: 7, isWinningTileRevealed: true })).toBe(7);
    expect(getRoundWinningTile({ winningTile: 0, isWinningTileRevealed: true })).toBe(0);
  });
});

describe('getDeploymentAutomation', () => {
  it('is null for a manual deploy', () => {
    expect(getDeploymentAutomation({ automation: SOMEONE, hasAutomation: false })).toBeNull();
  });

  it('returns the automation that created the deployment', () => {
    expect(getDeploymentAutomation({ automation: SOMEONE, hasAutomation: true })).toBe(SOMEONE);
  });
});

describe('getEpochWinners', () => {
  const iteration = {
    winnersSelected: 2,
    winnersAuthorities: [SOMEONE, SOMEONE, NOBODY],
    winnersPageIndexes: [0, 5, 0],
    winnersTickets: [10n, 77n, 0n],
    winnersDistributed: [true, false, false],
  };

  it('reads each selected rank across the parallel arrays, in rank order', () => {
    expect(getEpochWinners(iteration)).toEqual([
      { rank: 0, authority: SOMEONE, pageIndex: 0, tickets: 10n, distributed: true },
      { rank: 1, authority: SOMEONE, pageIndex: 5, tickets: 77n, distributed: false },
    ]);
  });

  it('is empty before any winner is selected', () => {
    expect(getEpochWinners({ ...iteration, winnersSelected: 0 })).toEqual([]);
  });
});
