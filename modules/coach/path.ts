import type { FloorPoint } from '@flagstone-engine/sim';

/** Every tile along straight lines from corner to corner, both ends included. Throws if a line is not straight. */
export function tilesThrough(corners: readonly FloorPoint[]): FloorPoint[] {
  const tiles = corners.slice(0, 1);
  for (const to of corners.slice(1)) {
    let at = tiles[tiles.length - 1] as FloorPoint;
    if ((at.x !== to.x && at.y !== to.y) || at.floor !== to.floor)
      throw new Error(`(${at.x}, ${at.y}) to (${to.x}, ${to.y}) is not a straight line.`);
    while (at.x !== to.x || at.y !== to.y) {
      at = { x: at.x + Math.sign(to.x - at.x), y: at.y + Math.sign(to.y - at.y), floor: at.floor };
      tiles.push(at);
    }
  }
  return tiles;
}

/** Where two tiles are not neighbours (no diagonals): the index of the second, or -1 if the path has no gap. */
export function gapIn(path: readonly FloorPoint[]): number {
  return path.findIndex((p, i) => {
    const before = path[i - 1];
    return before !== undefined && (p.floor !== before.floor || Math.abs(p.x - before.x) + Math.abs(p.y - before.y) !== 1);
  });
}
