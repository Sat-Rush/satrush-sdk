import { TILE_COUNT } from '@satrush/client';

import {
  loadSharedSettings,
  settingsReader,
  type Env,
  type SharedSettings
} from '../shared/settings';

export type Settings = SharedSettings & {
  /** Stake per round, in base units. */
  deployUsd: bigint;
  tileCount: number;
  /** Most the bot stakes in one run; null only in a dry run. */
  maxSpendUsd: bigint | null;
};

export function loadSettings(env: Env, argv: string[]): Settings {
  const shared = loadSharedSettings(env, argv);
  const { usd, whole } = settingsReader(env);

  const tileCount = whole('TILE_COUNT', '5');
  if (tileCount < 1n || tileCount > BigInt(TILE_COUNT)) {
    throw new Error(
      `TILE_COUNT must be between 1 and ${TILE_COUNT}, got ${tileCount}`
    );
  }

  const deployUsd = usd('DEPLOY_USD') ?? 1_000_000n;
  const maxSpendUsd = usd('MAX_SPEND_USD');
  if (shared.live && maxSpendUsd === null)
    throw new Error(
      '--live needs MAX_SPEND_USD, the most the bot may stake in one run'
    );
  if (maxSpendUsd !== null && maxSpendUsd < deployUsd)
    throw new Error('MAX_SPEND_USD is less than DEPLOY_USD, one deploy');

  return { ...shared, deployUsd, tileCount: Number(tileCount), maxSpendUsd };
}
