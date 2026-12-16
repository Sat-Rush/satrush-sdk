import { log, runExample } from '../shared/cli';
import { connect } from '../shared/connection';
import { createInterruptHandler } from '../shared/interrupt';
import { loadEnv } from '../shared/settings';
import { formatUsd } from '../shared/usd';
import { openGame } from './game';
import { mine } from './miner';
import { loadSettings } from './settings';

async function main(): Promise<void> {
  const settings = loadSettings(loadEnv(), process.argv.slice(2));
  const { live, deployUsd, maxSpendUsd } = settings;
  const connection = await connect(settings);

  log(
    live
      ? 'LIVE: transactions are sent'
      : 'dry run: transactions are simulated, not sent (--live sends)'
  );
  log(`wallet ${connection.wallet}, RPC ${new URL(settings.rpcUrl).host}`);
  log(
    `stake per round: ${formatUsd(deployUsd)}, ` +
      (maxSpendUsd === null
        ? 'no spending cap'
        : `spending cap ${formatUsd(maxSpendUsd)}`)
  );

  const game = await openGame(connection, deployUsd);
  if (game.walletProblem !== null) {
    if (live) throw new Error(game.walletProblem);
    log(`${game.walletProblem}, so the simulations will fail`);
  }

  const stopped = new AbortController();
  const stop = () => {
    log('stopping after the current step, press Ctrl-C again to exit now');
    stopped.abort();
  };
  process.on(
    'SIGINT',
    createInterruptHandler(stop, () => process.exit(130))
  );

  await mine(game.rounds(stopped.signal, log), game.deploy, settings, log);
  log('stopped');
}

runExample(main);
