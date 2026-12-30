import type { EntityId } from '@flagstone-engine/schema';
import type { ServerContext } from '@flagstone-engine/server';
import { type FloorPoint, type MapInstance, Position, Unsaved } from '@flagstone-engine/sim';
import { forksOf, roadOf } from '../coach/path.ts';
import { type BarStatus, BarSwung, type ForksApi, SwingBar } from './forks_shared.ts';
import type { RoadworksApi, roadworksModule } from './shared.ts';

/** The bar lies this many tiles along a way from the fork's road tile, so that it clears the coach on the other. */
const BAR_AT = 2;
/** A washout is this many road tiles long. */
const WASHOUT_TILES = 3;

/** The three tiles of a road across its tile `n`, the coach's path in the middle. */
function across(path: readonly FloorPoint[], n: number): FloorPoint[] {
  const [before, at] = [path[n - 1], path[n]];
  if (before === undefined || at === undefined) throw new Error(`The way has no tile ${n}.`);
  const [dx, dy] = [Math.abs(at.y - before.y), Math.abs(at.x - before.x)];
  return [-1, 0, 1].map((i) => ({ x: at.x + i * dx, y: at.y + i * dy, floor: at.floor }));
}

/** Whether something across the road lies west to east, or north to south. */
export const liesEast = (tiles: readonly FloorPoint[]): boolean => tiles[0]?.y === tiles[1]?.y;

/** The forks with their swing bars and washouts (R17). */
export function forks(
  ctx: ServerContext<typeof roadworksModule>,
  features: RoadworksApi['features'],
  block: RoadworksApi['block'],
  clear: RoadworksApi['clear'],
): ForksApi {
  const { config } = ctx;
  const coach = ctx.use('coach');
  /** The forks without a bar where the coach leaves `road.path`, by road tile. */
  const fixedOtherWay = new WeakMap<MapInstance, Set<number>>();

  /** Both ways at a fork, `road.path`'s first: tile n of each is road tile `roadTile` + n. */
  const waysAt = (instance: MapInstance, roadTile: number): [readonly FloorPoint[], readonly FloorPoint[]] | undefined => {
    const { properties } = instance.map.meta;
    const other = forksOf(properties).find((fork) => fork.roadTile === roadTile)?.path;
    const main = other && roadOf(properties)?.slice(roadTile, roadTile + other.length);
    return main && [main, other];
  };

  /** Lays the bar across the way the coach is not to take, and gives the tiles it blocks. */
  const lay = (instance: MapInstance, ways: readonly [readonly FloorPoint[], readonly FloorPoint[]], otherWay: boolean): FloorPoint[] => {
    const tiles = across(ways[otherWay ? 0 : 1], BAR_AT);
    block(instance, tiles, liesEast(tiles) ? config.barTiles[0] : config.barTiles[1]);
    return tiles;
  };

  const bars = (instance: MapInstance): BarStatus[] =>
    instance.entities.with(SwingBar, Position).flatMap((entity) => {
      const bar = instance.entities.get(entity, SwingBar);
      const at = instance.entities.get(entity, Position);
      return bar === undefined || at === undefined ? [] : [{ entity, ...bar, post: { x: at.x, y: at.y, floor: at.floor } }];
    });

  const api: ForksApi = {
    bars,
    setFork: (instance, id, { open, bar }) => {
      const placed = ctx.placed('fork').find(({ mapId, entity }) => mapId === instance.mapId && entity.id === id);
      if (placed === undefined) return;
      const { name, roadTile, ways: names, washoutTile } = placed.props;
      const ways = waysAt(instance, roadTile);
      if (ways === undefined || !names.includes(open))
        throw new Error(`${instance.mapId} has no way '${open}' at ${id}: it has ${names.join(' and ')}.`);
      if (bars(instance).some(({ fork }) => fork === id)) throw new Error(`${id} has its swing bar already.`);
      const openIsOther = open === names[1];
      const fixed = fixedOtherWay.get(instance) ?? new Set<number>();
      fixedOtherWay.set(instance, fixed);
      fixed.delete(roadTile);
      if (!bar) {
        if (openIsOther) fixed.add(roadTile);
        return;
      }
      const washed = ways[openIsOther ? 0 : 1];
      const hole = Array.from({ length: WASHOUT_TILES }, (_, n) => across(washed, washoutTile - roadTile + n)).flat();
      // Row by row from the north-west, whichever way the road runs.
      block(instance, hole.sort((a, b) => a.y - b.y || a.x - b.x), config.washoutTiles);
      const { x, y, floor } = placed.entity;
      block(instance, [{ x, y, floor }], config.barPostTile);
      const entity = instance.entities.create();
      instance.entities.set(entity, Unsaved, {});
      instance.entities.set(entity, Position, { x, y, floor, facing: 'south' });
      instance.entities.set(entity, SwingBar, {
        fork: id,
        name,
        roadTile,
        otherWay: !openIsOther,
        tiles: lay(instance, ways, !openIsOther),
        washout: { roadTile: washoutTile, otherWay: !openIsOther },
      });
    },
    swingBar: (instance, entity) => {
      const bar = instance.entities.get(entity, SwingBar);
      const at = instance.entities.get(entity, Position);
      const ways = bar && waysAt(instance, bar.roadTile);
      if (bar === undefined || at === undefined || ways === undefined) return;
      clear(instance, bar.tiles);
      instance.entities.set(entity, SwingBar, { ...bar, otherWay: !bar.otherWay, tiles: lay(instance, ways, !bar.otherWay) });
      instance.events.emit(BarSwung, { bar: entity, at: { x: at.x, y: at.y, floor: at.floor } });
    },
  };

  coach.forks(
    (instance, roadTile) => bars(instance).find((bar) => bar.roadTile === roadTile)?.otherWay ?? fixedOtherWay.get(instance)?.has(roadTile),
  );

  /** R4: a washout only ever stops a coach that was sent to it. */
  coach.places((instance, roadTile) => {
    const washed = bars(instance).find(({ otherWay, washout }) => washout.roadTile === roadTile && washout.otherWay === otherWay);
    return washed && `the washout at ${washed.name}`;
  });

  // The post and each tile of the bar can be held on. Once the leaders are on the fork's tile the way is settled, and the bar is no use.
  features((instance) =>
    bars(instance)
      .filter(({ roadTile }) => (coach.status(instance)?.tile ?? 0) < roadTile)
      .flatMap(({ entity, post, tiles }: { entity: EntityId; post: FloorPoint; tiles: readonly FloorPoint[] }) =>
        [post, ...tiles].map((at) => ({
          at,
          holdMs: config.barHoldMs,
          togetherMs: config.barTogetherMs,
          entity,
          use: () => {
            api.swingBar(instance, entity);
            return undefined;
          },
        })),
      ),
  );

  return api;
}
