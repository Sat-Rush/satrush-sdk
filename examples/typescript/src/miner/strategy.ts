import { TILE_COUNT } from '@satrush/client';

/**
 * The tiles (0 to 20) to stake on in the next round. This is the function to
 * change: it picks random tiles, which has no edge.
 */
export function pickTiles(count: number): number[] {
  const tiles = Array.from({ length: TILE_COUNT }, (_, tile) => tile);
  for (let i = 0; i < count; i++) {
    const j = i + Math.floor(Math.random() * (tiles.length - i));
    [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
  }
  return tiles.slice(0, count);
}
