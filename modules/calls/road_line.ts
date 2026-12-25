import { z } from '@flagstone-engine/schema';
import type { FloorPoint } from '@flagstone-engine/sim';

/**
 * The other way at a fork, from the road tile where it leaves the coach's
 * path to the one where it joins it again: its tile n is road tile
 * `roadTile` + n. In the map's properties as `forks`.
 */
export interface Fork {
  readonly name: string;
  readonly roadTile: number;
  readonly path: readonly (readonly [x: number, y: number])[];
}

/** A bridge, in the map's properties as `bridges`. `otherWay`: it is on the way at a fork that the coach's path does not take. */
export interface Bridge {
  readonly name: string;
  readonly roadTile: number;
  readonly otherWay: boolean;
}

const Forks = z.array(z.object({ name: z.string(), roadTile: z.int().nonnegative(), path: z.array(z.tuple([z.int(), z.int()])).min(2) }));
const Bridges = z.array(z.object({ name: z.string(), roadTile: z.int().nonnegative(), otherWay: z.boolean() }));

/** The forks and bridges in a map's properties: none if it lists none. */
export function forksAndBridges(properties: Readonly<Record<string, unknown>>): { forks: readonly Fork[]; bridges: readonly Bridge[] } {
  return {
    forks: Forks.safeParse(properties['forks']).data ?? [],
    bridges: Bridges.safeParse(properties['bridges']).data ?? [],
  };
}

/** A place on the route strip: a road tile, on the coach's path or on the other way at a fork. */
export interface OnLine {
  readonly roadTile: number;
  readonly otherWay: boolean;
}

/** The road tile nearest to a tile of the map, as the crow flies: where somebody off the road is on the strip. */
export function nearestOnRoad(road: readonly FloorPoint[], forks: readonly Fork[], { x, y }: { readonly x: number; readonly y: number }): OnLine {
  let best: OnLine = { roadTile: 0, otherWay: false };
  let least = Number.POSITIVE_INFINITY;
  const look = (tx: number, ty: number, roadTile: number, otherWay: boolean): void => {
    const away = (tx - x) ** 2 + (ty - y) ** 2;
    if (away >= least) return;
    least = away;
    best = { roadTile, otherWay };
  };
  road.forEach((tile, n) => look(tile.x, tile.y, n, false));
  for (const { roadTile, path } of forks) path.forEach(([tx, ty], n) => look(tx, ty, roadTile + n, true));
  return best;
}
