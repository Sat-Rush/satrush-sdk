# Miner

A small bot that stakes a fixed USD amount in each SatRush round, made to be changed. It picks random tiles and **has no
edge**: expect to lose money with it.

```sh
pnpm miner
```

See [Running an example](../../README.md#running-an-example) for the setup.

## How it works

1. The bot follows the board account over the websocket of your RPC endpoint. If there is no websocket, it reads the
   board every two seconds.
2. When the board moves to a new round, it deploys `DEPLOY_USD` on random tiles. The program allows one deploy per wallet
   and round. If a deploy fails and the round is still on 30 seconds later, the bot tries again.
3. The game settles the deploy after the round and credits what it won to your miner profile. The bot has nothing to do
   for that and does not wait for it: the next round is already open.

**The bot does not claim.** Winnings stay in your miner profile until you claim them, so the USD in the wallet goes down
with every round, also when you win.

If the wallet also uses SatRush's built-in autominer, only one of the two can play each round. The same goes for a round
you played before restarting the bot. The second deploy fails with `custom error 0`, which costs nothing.

## Settings

These come on top of the [settings of all examples](../../README.md#settings). Amounts are in USD with up to 6 decimals.

| Setting         | Default                      | Meaning                                          |
| --------------- | ---------------------------- | ------------------------------------------------ |
| `DEPLOY_USD`    | `1`                          | Stake per round. The program's minimum is 1 USD. |
| `TILE_COUNT`    | `5`                          | Tiles to split the stake over, 1 to 21           |
| `MAX_SPEND_USD` | none, required with `--live` | The bot stops after staking this much in one run |

`MAX_SPEND_USD` counts stakes, not losses, and starts from zero on every start.

## Playing for real

Without `--live` the bot simulates its deploys and sends none. An empty wallet is enough to watch it follow the rounds;
the simulations then fail.

To play, the wallet needs SOL for fees and account rent (at least 0.01) and the USD to stake, and you need a spending
cap:

```sh
pnpm miner --live
```

Press Ctrl-C to stop. The bot finishes a deploy that is under way; a second Ctrl-C ends it at once.

## Changing it

| File          | What it does                                               |
| ------------- | ---------------------------------------------------------- |
| `strategy.ts` | Picks the tiles. Start here.                               |
| `miner.ts`    | The loop: one deploy per round, up to the spending cap     |
| `game.ts`     | Checks the wallet, follows the board and builds the deploy |
| `settings.ts` | The settings above                                         |
