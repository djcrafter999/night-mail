import { z } from '@flagstone-engine/schema';
import type { FloorPoint } from '@flagstone-engine/sim';

const RoadProperties = z.object({ road: z.object({ path: z.array(z.tuple([z.int(), z.int()])).min(2) }) });

/** The roads read so far. Modules ask every tick, and checking 2,400 tiles takes most of a millisecond. */
const roads = new WeakMap<object, readonly FloorPoint[] | undefined>();

/** The coach's road from a map's properties: road tile n is at index n. Undefined if the map has none. */
export function roadOf(properties: unknown): readonly FloorPoint[] | undefined {
  if (typeof properties !== 'object' || properties === null) return undefined;
  if (!roads.has(properties))
    roads.set(properties, RoadProperties.safeParse(properties).data?.road.path.map(([x, y]) => ({ x, y, floor: 0 })));
  return roads.get(properties);
}

/** The two tiles in a straight line behind a path's first tile, the far one first. */
export function behindStart([first, second]: readonly FloorPoint[]): [FloorPoint, FloorPoint] {
  if (first === undefined || second === undefined) throw new Error('The path is too short.');
  const back = (n: number): FloorPoint => ({ ...first, x: first.x - n * (second.x - first.x), y: first.y - n * (second.y - first.y) });
  return [back(2), back(1)];
}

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
