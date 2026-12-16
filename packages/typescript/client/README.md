# @satrush/client

TypeScript client for the [SatRush](https://satrush.io) on-chain program, for use with `@solana/kit`.

```sh
pnpm add @satrush/client @solana/kit
```

## Read the board

```ts
import { fetchBoard, getBoardAddress } from '@satrush/client';
import { createSolanaRpc } from '@solana/kit';

const rpc = createSolanaRpc('https://api.devnet.solana.com');
const [address] = await getBoardAddress();
const board = await fetchBoard(rpc, address);

console.log(`round ${board.data.roundId} ends at slot ${board.data.endSlot}`);
```

Until somebody enters a round, its `startSlot` and `endSlot` are both 2^64 - 1.

## Build a deploy

Stakes 2 USD on tiles 3 and 8 of the current round, 1 USD each before fees:

```ts
import {
  buildDeployPublicInstruction,
  fetchBoard,
  fetchSatrushConfig,
  getBoardAddress,
  getSatrushConfigAddress,
  selectionMaskFromTiles,
  TILE_COUNT
} from '@satrush/client';
import { address, createSolanaRpc } from '@solana/kit';

const rpc = createSolanaRpc('https://api.devnet.solana.com');
const [boardAddress] = await getBoardAddress();
const [configAddress] = await getSatrushConfigAddress();
const board = await fetchBoard(rpc, boardAddress);
const config = await fetchSatrushConfig(rpc, configAddress);

const wallet = address('11111111111111111111111111111111'); // your wallet
const tiles = Array.from({ length: TILE_COUNT }, (_, tile) => [3, 8].includes(tile));

const instruction = await buildDeployPublicInstruction(
  wallet,
  config.data.usdMint,
  board.data.roundId,
  selectionMaskFromTiles(tiles),
  2_000_000n // USD has 6 decimals
);

console.log(`deploy with ${instruction.accounts?.length} accounts`);
```

The [miner example](https://github.com/Sat-Rush/satrush-sdk/tree/main/examples/typescript/src/miner) shows the rest:
following the rounds, signing and sending.

## Find a wallet's accounts

These queries find accounts by their owner, for example the epoch tickets of a wallet:

```ts
import { fetchEpochVaultEntriesByAuthority } from '@satrush/client';
import { address, createSolanaRpc } from '@solana/kit';

const rpc = createSolanaRpc('https://api.devnet.solana.com');
const wallet = address('11111111111111111111111111111111'); // your wallet

for (const { data } of await fetchEpochVaultEntriesByAuthority(rpc, wallet)) {
  console.log(`${data.tickets} tickets in iteration ${data.iterationId}`);
}
```

`fetchPublicDeploymentsByAuthority`, `fetchOneBtcVaultEntriesByAuthority` and `fetchGrubstakeAirdropsByAuthority` work
the same way. They are all newer than release 1.0.2. They scan the program's accounts with `getProgramAccounts`, which
some RPC providers limit or refuse.

## Versions

A client release matches one version of the on-chain program. The decoders do not check the layout version of an
account: with the wrong release they can return wrong values without an error. The miner example shows how to check it.

The source in this folder can differ from the published release of the same version. `src/generated` is not kept in git:
run `pnpm install` and `pnpm generate` at the root of the repository to create it.
