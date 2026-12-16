import { TILE_COUNT } from '../constants';

/**
 * Convert a fixed-length array of tile selections into the packed `u32` selection
 * mask expected by `deploy_public`: bit `i` is set when `tiles[i]` is `true`.
 *
 * Because the array is exactly {@link TILE_COUNT} long, the result always fits in
 * the low {@link TILE_COUNT} bits. Note the program still rejects an all-`false`
 * selection (mask `0`), so callers should pick at least one tile.
 */
export function selectionMaskFromTiles(tiles: boolean[]): number {
  if (tiles.length !== TILE_COUNT) {
    throw new Error(
      `Expected exactly ${TILE_COUNT} tiles, received ${tiles.length}.`
    );
  }
  let mask = 0;
  for (let i = 0; i < TILE_COUNT; i++) {
    if (tiles[i]) {
      mask |= 1 << i;
    }
  }
  return mask >>> 0;
}

/**
 * Inverse of {@link selectionMaskFromTiles}: unpack a `u32` selection mask into a
 * per-tile boolean array. Bits above {@link TILE_COUNT} are ignored.
 */
export function tilesFromSelectionMask(mask: number): boolean[] {
  const tiles: boolean[] = new Array(TILE_COUNT).fill(false);
  for (let i = 0; i < TILE_COUNT; i++) {
    tiles[i] = (mask & (1 << i)) !== 0;
  }
  return tiles;
}
