import { z } from '@flagstone-engine/schema';
import type { FloorPoint } from '@flagstone-engine/sim';
import { type Fork, forksOf } from '../coach/path.ts';

/** A bridge, in the map's properties as `bridges`. `otherWay`: it is on the way at a fork that the coach's path does not take. */
export interface Bridge {
  readonly name: string;
  readonly roadTile: number;
  readonly otherWay: boolean;
}

const Bridges = z.array(z.object({ name: z.string(), roadTile: z.int().nonnegative(), otherWay: z.boolean() }));

/** The forks and bridges in a map's properties: none if it lists none. */
export function forksAndBridges(properties: Readonly<Record<string, unknown>>): { forks: readonly Fork[]; bridges: readonly Bridge[] } {
  return {
    forks: forksOf(properties),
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
  for (const { roadTile, path } of forks) path.forEach((tile, n) => look(tile.x, tile.y, roadTile + n, true));
  return best;
}
