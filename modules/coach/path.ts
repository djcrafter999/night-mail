import { z } from '@flagstone-engine/schema';
import { DIRECTION_OFFSETS, type FloorPoint, type MapInstance } from '@flagstone-engine/sim';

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

/**
 * The other way at a fork, from the road tile where it leaves `road.path` to
 * the one where it joins it again: its tile n is road tile `roadTile` + n. In
 * the map's properties as `forks`.
 */
export interface Fork {
  readonly name: string;
  readonly roadTile: number;
  readonly path: readonly FloorPoint[];
}

const ForkProperties = z.object({
  forks: z.array(z.object({ name: z.string(), roadTile: z.int().nonnegative(), path: z.array(z.tuple([z.int(), z.int()])).min(3) })),
});
const forks = new WeakMap<object, readonly Fork[]>();

/** The forks in a map's properties: none if it lists none. Throws if one does not start and end on the road, as many tiles apart by either way. */
export function forksOf(properties: unknown): readonly Fork[] {
  if (typeof properties !== 'object' || properties === null) return [];
  const known = forks.get(properties);
  if (known !== undefined) return known;
  const road = roadOf(properties);
  const found = (ForkProperties.safeParse(properties).data?.forks ?? []).map((fork) => ({
    ...fork,
    path: fork.path.map(([x, y]) => ({ x, y, floor: 0 })),
  }));
  for (const { name, roadTile, path } of found)
    for (const n of [0, path.length - 1])
      if (path[n]?.x !== road?.[roadTile + n]?.x || path[n]?.y !== road?.[roadTile + n]?.y)
        throw new Error(`The other way at ${name} is not on the road at road tile ${roadTile + n}.`);
  forks.set(properties, found);
  return found;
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

/**
 * The free verge tile the fewest steps from a tile of the road, going round
 * whatever blocks the way. The road is three tiles wide with the path in the
 * middle, so the verge begins two tiles from the path. A tile with a trigger or
 * a portal is passed over: someone put there would not set it off.
 */
export function vergeNear(instance: MapInstance, from: FloorPoint, path: readonly FloorPoint[]): FloorPoint | undefined {
  const { floor } = from;
  const onRoad = (x: number, y: number): boolean =>
    path.some((p) => p.floor === floor && Math.abs(p.x - x) <= 1 && Math.abs(p.y - y) <= 1);
  const queue = [{ x: from.x, y: from.y, floor }];
  const seen = new Set([`${from.x},${from.y}`]);
  for (const tile of queue) {
    if (instance.isFree(tile.x, tile.y, floor) && !onRoad(tile.x, tile.y) && instance.featuresAt(tile.x, tile.y, floor).length === 0)
      return tile;
    for (const dir of ['north', 'east', 'south', 'west'] as const) {
      const [x, y] = [tile.x + DIRECTION_OFFSETS[dir].x, tile.y + DIRECTION_OFFSETS[dir].y];
      if (seen.has(`${x},${y}`) || instance.grid.blocksMove(x, y, floor)) continue;
      seen.add(`${x},${y}`);
      queue.push({ x, y, floor });
    }
  }
  return undefined;
}

/** Where two tiles are not neighbours (no diagonals): the index of the second, or -1 if the path has no gap. */
export function gapIn(path: readonly FloorPoint[]): number {
  return path.findIndex((p, i) => {
    const before = path[i - 1];
    return before !== undefined && (p.floor !== before.floor || Math.abs(p.x - before.x) + Math.abs(p.y - before.y) !== 1);
  });
}
