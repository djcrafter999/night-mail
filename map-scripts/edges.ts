/** Picks the tile of an edged ground (art-scripts/lib/tileset.mjs): 16 by the sides that meet another ground, then one for each corner. */

const SIDES = [[0, -1, 1], [1, 0, 2], [0, 1, 4], [-1, 0, 8]] as const;
const CORNERS = [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const;

/** `meets` says whether the ground ends at the neighbour this far east and south. */
export function edgeTile(tiles: readonly number[], meets: (dx: number, dy: number) => boolean): number {
  const sides = SIDES.reduce((sum, [dx, dy, bit]) => sum + (meets(dx, dy) ? bit : 0), 0);
  const corner = sides === 0 ? CORNERS.findIndex(([dx, dy]) => meets(dx, dy)) : -1;
  return tiles[corner === -1 ? sides : 16 + corner] as number;
}

/** Repeatable noise in [0, 1) for a cell, so a map is the same on every run. */
export function noise(x: number, y: number, seed: number): number {
  let n = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(seed + 1, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1103515245);
  return ((n ^ (n >>> 16)) >>> 0) / 2 ** 32;
}
