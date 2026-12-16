# SatRush examples in TypeScript

Examples to start your own project from. Each one has its folder in `src`, and they share the code in `src/shared`.

| Example                  | Run it with  | What it does                                       |
| ------------------------ | ------------ | -------------------------------------------------- |
| [`src/miner`](src/miner) | `pnpm miner` | A bot that stakes a fixed USD amount in each round |

Without `--live` the examples simulate their transactions and send none.

## Running an example

Inside the repository, follow the [setup steps](../../README.md#quick-start) once, then run an example from this folder.

On its own, this folder uses the published client and needs no setup beyond a wallet:

```sh
cp .env.example .env    # set KEYPAIR_PATH
pnpm install
pnpm miner
```

You need Node.js 22 or later.

## Settings

`RPC_URL` and `KEYPAIR_PATH` come from the shared `.env` at the root of the repository. For the other settings, copy
`.env.example` to `.env` in this folder. If something is set in several places, environment variables win, then the
`.env` in this folder, then the shared one.

These apply to every example. The README of an example lists its own.

| Setting                      | Default                         | Meaning                                       |
| ---------------------------- | ------------------------------- | --------------------------------------------- |
| `RPC_URL`                    | `https://api.devnet.solana.com` | RPC endpoint. Public ones are rate limited.   |
| `WS_URL`                     | made from `RPC_URL`             | Websocket endpoint, if it has another address |
| `KEYPAIR_PATH`               | required                        | The wallet: a Solana CLI keypair file         |
| `PRIORITY_FEE_MICROLAMPORTS` | `0`                             | Priority fee per compute unit                 |

## Shared code

| File                                           | What it does                                                                  |
| ---------------------------------------------- | ----------------------------------------------------------------------------- |
| `src/shared/connection.ts`                     | Reads accounts, and simulates, sends and confirms transactions for one wallet |
| `src/shared/watch.ts`                          | Follows an account over a websocket, or by polling if there is none           |
| `src/shared/layout.ts`                         | Refuses accounts of a program version this client was not made for            |
| `src/shared/settings.ts`                       | Loads `.env` files and reads settings                                         |
| `src/shared/usd.ts`                            | USD amounts from and to text                                                  |
| `src/shared/errors.ts`                         | Readable messages for failed transactions                                     |
| `src/shared/cli.ts`, `src/shared/interrupt.ts` | Logging, exit codes and Ctrl-C                                                |

To add an example, create a folder in `src` with a `main.ts`, and a script for it in `package.json`.

## Keeping up with the program

The client matches one version of the on-chain program. When a new client release is announced, update `@satrush/client`
in `package.json`. The examples check the layout version of every account they read and stop if it does not match. That
does not catch every change, so do not rely on it instead of updating.
