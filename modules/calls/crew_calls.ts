import type { EntityId } from '@flagstone-engine/schema';
import type { ServerContext } from '@flagstone-engine/server';
import { type FloorPoint, type MapInstance, OK, Position, reject } from '@flagstone-engine/sim';
import { roadOf } from '../coach/path.ts';
import { BranchDragged } from '../roadworks/shared.ts';
import { OfficeCounter } from '../run/shared.ts';
import { forksAndBridges, nearestOnRoad, type OnLine } from './road_line.ts';
import { CallIntent, Called, type callsModule } from './shared.ts';

/** A sheep crossing is this many road tiles long to each side of its middle, about as far as the sheep wander. */
const CROSSING_REACH = 6;

/** Something a call can be about. */
interface Place extends OnLine {
  readonly name: string;
  /** The tiles it is at: the nearest counts. */
  readonly tiles: readonly { readonly x: number; readonly y: number }[];
}

/** The nearest place with a tile no more than `reach` tiles away, as the crow flies. The first listed, if two are as near. */
export function nearestPlace<P extends Pick<Place, 'tiles'>>(places: readonly P[], me: { readonly x: number; readonly y: number }, reach: number): P | undefined {
  let best: P | undefined;
  let least = reach;
  for (const place of places) {
    const away = Math.min(...place.tiles.map(({ x, y }) => Math.hypot(x - me.x, y - me.y)));
    if (away > reach || (best !== undefined && away >= least)) continue;
    best = place;
    least = away;
  }
  return best;
}

/** The five calls (R25): what a player shouts, and what it is about. */
export function crewCalls(ctx: ServerContext<typeof callsModule>): void {
  const { config, world } = ctx;
  const roadworks = ctx.use('roadworks');
  const run = ctx.use('run');
  const calls = ctx.content('calls');
  /** The tick each player last called. */
  const calledAt = new Map<EntityId, number>();
  ctx.onPlayerLeave((_instance, player) => void calledAt.delete(player));

  /** Branches the crew has dragged clear: "Clear!" comes after the work is done. */
  const dragged = new WeakMap<MapInstance, FloorPoint[]>();
  ctx.on(BranchDragged, (instance, { at }) => void dragged.set(instance, [...(dragged.get(instance) ?? []), at]));

  const onRoad = (instance: MapInstance, road: readonly FloorPoint[], at: FloorPoint): OnLine =>
    nearestOnRoad(road, forksAndBridges(instance.map.meta.properties).forks, at);

  const features = (instance: MapInstance, road: readonly FloorPoint[]): Place[] => [
    ...roadworks.gates(instance).map(({ entity, name, roadTile, tiles }) => {
      const bell = instance.entities.get(entity, Position);
      return { name, roadTile, otherWay: false, tiles: bell === undefined ? tiles : [...tiles, bell] };
    }),
    ...roadworks.branches(instance).map(({ roadTile, tiles }) => ({ name: 'Branch', roadTile, otherWay: false, tiles })),
    ...roadworks.crossings(instance).map(({ name, roadTile }) => ({
      name,
      roadTile,
      otherWay: false,
      tiles: road.slice(Math.max(0, roadTile - CROSSING_REACH), roadTile + CROSSING_REACH + 1),
    })),
    ...roadworks.bars(instance).map(({ name, roadTile, post, tiles }) => ({ name, roadTile, otherWay: false, tiles: [post, ...tiles] })),
    ...roadworks.bridges(instance).map(({ name, roadTile, otherWay, lamps }) => ({ name, roadTile, otherWay, tiles: lamps.map(({ at }) => at) })),
    ...(dragged.get(instance) ?? []).map((at) => ({ name: 'Branch', ...onRoad(instance, road, at), tiles: [at] })),
  ];
  const villages = (instance: MapInstance, road: readonly FloorPoint[]): Place[] => {
    const counters = instance.entities.with(OfficeCounter, Position);
    return run.villages(instance).map(({ village, name, near, far }) => ({
      name,
      roadTile: Math.round((near + far) / 2),
      otherWay: false,
      tiles: [
        ...road.slice(near, far + 1),
        ...counters.flatMap((id) => (instance.entities.get(id, OfficeCounter)?.village === village ? [instance.entities.get(id, Position) as FloorPoint] : [])),
      ],
    }));
  };

  ctx.intent(CallIntent, (instance, player, { call: id }) => {
    const call = calls.get(id);
    if (call === undefined) return reject('no_such_call');
    const road = roadOf(instance.map.meta.properties);
    const me = instance.entities.get(player, Position);
    if (road === undefined || me === undefined) return reject('not_on_road');
    const last = calledAt.get(player);
    if (last !== undefined && world.tick - last < world.ticksFor(config.callEveryMs)) return reject('too_soon');
    calledAt.set(player, world.tick);

    const at = { x: me.x, y: me.y, floor: me.floor };
    const near =
      call.at === 'feature'
        ? features(instance, road)
        : call.at === 'feature_or_village'
          ? [...features(instance, road), ...villages(instance, road)]
          : [];
    const place = nearestPlace(near, me, config.callReach);
    const { roadTile, otherWay } = place ?? onRoad(instance, road, at);
    instance.events.emit(Called, {
      entity: player,
      name: ctx.players().find(({ entity }) => entity === player)?.name ?? '',
      call: id,
      text: call.text,
      at,
      roadTile,
      otherWay,
      ...(place !== undefined && { place: place.name }),
      follows: call.at === 'caller',
      overMs: config.callOverMs,
      stripMs: config.callStripMs,
    });
    return OK;
  });
}
