import { describe, expect, it } from 'vitest';
import {
  TILE_COUNT,
  selectionMaskFromTiles,
  tilesFromSelectionMask
} from '../../src';

/** Build a `TILE_COUNT`-long tile array with the given indices set to `true`. */
function tilesWith(...indices: number[]): boolean[] {
  const tiles = new Array<boolean>(TILE_COUNT).fill(false);
  for (const i of indices) {
    tiles[i] = true;
  }
  return tiles;
}

describe('selectionMaskFromTiles', () => {
  it('sets bit i for each selected tile', () => {
    // bits 0, 3, 20 set
    expect(selectionMaskFromTiles(tilesWith(0, 3, 20))).toBe(
      (1 << 0) | (1 << 3) | (1 << 20)
    );
  });

  it('maps the empty selection to mask 0', () => {
    expect(selectionMaskFromTiles(tilesWith())).toBe(0);
  });

  it('maps the full selection to the low TILE_COUNT bits', () => {
    expect(
      selectionMaskFromTiles(new Array<boolean>(TILE_COUNT).fill(true))
    ).toBe((1 << TILE_COUNT) - 1);
  });

  it('returns an unsigned 32-bit value with the top selectable bit set', () => {
    const mask = selectionMaskFromTiles(tilesWith(TILE_COUNT - 1));
    expect(mask).toBe(1 << (TILE_COUNT - 1));
    expect(mask).toBeGreaterThan(0);
  });

  it('throws when the tile array length is not TILE_COUNT', () => {
    expect(() =>
      selectionMaskFromTiles(new Array<boolean>(20).fill(false))
    ).toThrow(`Expected exactly ${TILE_COUNT} tiles, received 20.`);
    expect(() =>
      selectionMaskFromTiles(new Array<boolean>(22).fill(false))
    ).toThrow(`Expected exactly ${TILE_COUNT} tiles, received 22.`);
  });
});

describe('tilesFromSelectionMask', () => {
  it('unpacks each set bit into its tile', () => {
    expect(tilesFromSelectionMask((1 << 1) | (1 << 7) | (1 << 19))).toEqual(
      tilesWith(1, 7, 19)
    );
  });

  it('always returns exactly TILE_COUNT tiles', () => {
    expect(tilesFromSelectionMask(0)).toHaveLength(TILE_COUNT);
    expect(tilesFromSelectionMask(0)).toEqual(tilesWith());
  });

  it('ignores bits at or above TILE_COUNT', () => {
    // Only bit 2 is within range; the high bits must not leak into any tile.
    const mask = (1 << 2) | (1 << TILE_COUNT) | (1 << (TILE_COUNT + 5));
    expect(tilesFromSelectionMask(mask)).toEqual(tilesWith(2));
  });
});

describe('round trips', () => {
  it('tiles -> mask -> tiles is the identity', () => {
    const tiles = tilesWith(1, 7, 19);
    expect(tilesFromSelectionMask(selectionMaskFromTiles(tiles))).toEqual(
      tiles
    );
  });

  it('mask -> tiles -> mask is the identity for in-range masks', () => {
    const mask = (1 << 0) | (1 << 5) | (1 << 20);
    expect(selectionMaskFromTiles(tilesFromSelectionMask(mask))).toBe(mask);
  });
});
