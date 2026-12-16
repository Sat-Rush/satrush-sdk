# SatRush SDK

On-chain program clients for [SatRush](https://satrush.io) in TypeScript and Rust, and examples to build your own miner
from.

SatRush is a game on Solana played in rounds. The board has 21 tiles. In each round miners stake USD on the tiles they
choose, one tile wins, and the miners on it share the round's rewards.

> [!WARNING]
> **A miner stakes real money and can lose all of it.** The miner example picks random tiles. It has no edge
> and is there to be replaced. The program takes a fee from every stake, and further fees from the stakes on losing
> tiles; the current rates are in the on-chain config account. The examples only simulate transactions unless you start
> them with `--live`.

## What is here

| Path                                                       | What it is                                        |
| ---------------------------------------------------------- | ------------------------------------------------- |
| [`examples/typescript`](examples/typescript)               | Examples in TypeScript, starting with a miner bot |
| [`packages/typescript/client`](packages/typescript/client) | Source of the npm package `@satrush/client`       |
| [`packages/rust/client`](packages/rust/client)             | Source of the crate `satrush-client`              |
| [`idl/satrush.json`](idl/satrush.json)                     | The program's IDL, for clients in other languages |

The program's address is `satRushGBRY2vgapeTAkoxz26vL2cYqyPi6CnBj7Tco`.

## Quick start

Watch the miner bot play on devnet without sending anything. You need a Solana CLI keypair file;
`solana-keygen new -o ~/.config/solana/miner.json` creates one. Keep it outside this folder, so that it never ends up in
a commit.

Part of the client code is generated and not kept in git, so set the repository up first. This needs Node.js 22 or later
and [pnpm](https://pnpm.io):

```sh
pnpm install
pnpm build
cp .env.example .env    # set KEYPAIR_PATH
```

All examples share this `.env`. Then start the bot:

```sh
cd examples/typescript
pnpm miner
```

To make it your own, open [`src/miner/strategy.ts`](examples/typescript/src/miner/strategy.ts) and pick your own
tiles. The `examples/typescript` folder also works on its own: copy it out of this repository and start your project
from it.

## Working on this repository

```sh
pnpm build && pnpm lint && pnpm test
cargo test --workspace
```

The second line needs Rust; [rustup](https://rustup.rs) picks the right version by itself.

Most of the client code is generated from [the IDL](idl/satrush.json) by `pnpm generate`, which `pnpm build` runs. The
hand-written parts are the builders, address helpers, constants and utilities next to it.

## License

[Apache License 2.0](LICENSE), copyright 2026 WhiteWhaleLabs.
