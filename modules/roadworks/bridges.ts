import type {} from '@flagstone-engine/lighting/shared';
import type { EntityId } from '@flagstone-engine/schema';
import type { ServerContext } from '@flagstone-engine/server';
import { Blocker, defineSystem, type FloorPoint, type MapInstance, Position, Sprite, Unsaved } from '@flagstone-engine/sim';
import { BRIDGE_LAMP, BridgeLamp, type BridgesApi, type BridgeStatus, LampGuttered, LampLit } from './bridges_shared.ts';
import type { RoadworksApi, roadworksModule } from './shared.ts';

const SPRITE = 'night-mail:bridge_lamp';
/** How much a lamp flickers at the very end. */
const LAST_FLICKER = 0.8;

type LampedBridge = Omit<BridgeStatus, 'lamps'> & { readonly lamps: readonly EntityId[] };

/** The bridges and their lamps (R18). */
export function bridges(ctx: ServerContext<typeof roadworksModule>, features: RoadworksApi['features']): BridgesApi {
  const { config, world } = ctx;
  const coach = ctx.use('coach');
  const lighting = ctx.use('lighting');
  /** The bridges with lamps on each copy, and how long a lamp burns there. */
  const lampsOn = new WeakMap<MapInstance, { burnMs: number; readonly bridges: readonly LampedBridge[] }>();

  const placeOf = (instance: MapInstance, lamp: EntityId): FloorPoint => {
    const { x, y, floor } = instance.entities.get(lamp, Position) as FloorPoint;
    return { x, y, floor };
  };
  const untilOf = (instance: MapInstance, lamp: EntityId): number | null => instance.entities.get(lamp, BridgeLamp)?.until ?? null;

  const standLamp = (instance: MapInstance, at: FloorPoint): EntityId => {
    const lamp = instance.entities.create();
    instance.entities.set(lamp, Unsaved, {});
    instance.entities.set(lamp, Position, { ...at, facing: 'south' });
    instance.entities.set(lamp, Sprite, { spriteId: SPRITE, animation: 'idle' });
    instance.entities.set(lamp, Blocker, { movement: true, sight: false });
    instance.entities.set(lamp, BridgeLamp, { until: null, guttering: false });
    return lamp;
  };

  /** The bridge whose first tile this is, if one of its lamps is out. The coach asks for every tile ahead of it, so the tile is looked at first. */
  const darkAt = (instance: MapInstance, { x, y, floor }: FloorPoint): LampedBridge | undefined =>
    lampsOn
      .get(instance)
      ?.bridges.find(({ at, lamps }) => at.x === x && at.y === y && at.floor === floor && lamps.some((lamp) => untilOf(instance, lamp) === null));

  const api: BridgesApi = {
    bridges: (instance) =>
      (lampsOn.get(instance)?.bridges ?? []).map((bridge) => ({
        ...bridge,
        lamps: bridge.lamps.map((entity) => ({ entity, at: placeOf(instance, entity), until: untilOf(instance, entity) })),
      })),
    putLamps: (instance, burnMs) => {
      const there = lampsOn.get(instance);
      if (there !== undefined) {
        there.burnMs = burnMs;
        return;
      }
      const lamped = ctx
        .placed('bridge')
        .filter(({ mapId }) => mapId === instance.mapId)
        .map(({ entity: { id, x, y, floor }, props: { lamps, ...props } }) => ({
          bridge: id,
          ...props,
          at: { x, y, floor },
          lamps: lamps.map(([lampX, lampY]) => standLamp(instance, { x: lampX, y: lampY, floor })),
        }));
      lampsOn.set(instance, { burnMs, bridges: lamped });
    },
    lightLamp: (instance, entity) => {
      const lamp = instance.entities.get(entity, BridgeLamp);
      const burnMs = lampsOn.get(instance)?.burnMs;
      if (lamp === undefined || lamp.until !== null || burnMs === undefined) return;
      instance.entities.set(entity, BridgeLamp, { until: instance.tick + instance.ticksFor(burnMs), guttering: false });
      instance.entities.set(entity, Sprite, { spriteId: SPRITE, animation: 'lit' });
      lighting.setLight(entity, BRIDGE_LAMP);
      instance.events.emit(LampLit, { lamp: entity, at: placeOf(instance, entity) });
    },
  };

  // Only the horses mind the dark: a runner can cross. They balk at the first tile, so a lamp that goes out behind them stops nobody.
  coach.balks((instance, tile) => darkAt(instance, tile) !== undefined);
  coach.places((instance, roadTile) => {
    const [tile] = coach.way(instance, roadTile, roadTile + 1);
    const bridge = tile && darkAt(instance, tile);
    return bridge && `${bridge.name}, in the dark`;
  });

  // A lit lamp cannot be topped up. Once the leaders are on the bridge, or past it, its lamps are no more use.
  features((instance) => {
    const leaders = coach.status(instance)?.tile ?? 0;
    return api
      .bridges(instance)
      .filter(({ roadTile }) => leaders < roadTile)
      .flatMap(({ lamps }) => lamps)
      .filter(({ until }) => until === null)
      .map(({ entity, at }) => ({
        at,
        holdMs: config.lampHoldMs,
        entity,
        use: () => {
          api.lightLamp(instance, entity);
          return undefined;
        },
      }));
  });

  ctx.system(
    defineSystem({
      id: 'roadworks:lamps',
      // Before the coach looks at its next tile, so that a lamp lights and goes out on the tick it is due.
      after: ['roadworks:holds'],
      before: ['coach:drive'],
      run: (instance) => {
        if (!lampsOn.has(instance)) return;
        const gutter = world.ticksFor(config.lampGutterMs);
        for (const entity of instance.entities.with(BridgeLamp)) {
          const lamp = instance.entities.get(entity, BridgeLamp);
          if (lamp === undefined || lamp.until === null) continue;
          const left = lamp.until - instance.tick;
          if (left <= 0) {
            instance.entities.set(entity, BridgeLamp, { until: null, guttering: false });
            instance.entities.set(entity, Sprite, { spriteId: SPRITE, animation: 'idle' });
            lighting.setLight(entity, null);
            continue;
          }
          if (left > gutter) continue;
          if (!lamp.guttering) {
            instance.entities.set(entity, BridgeLamp, { ...lamp, guttering: true });
            instance.events.emit(LampGuttered, { lamp: entity, at: placeOf(instance, entity) });
          }
          // Once a second is often enough for a flicker that grows.
          if (!lamp.guttering || left % world.tickRate === 0)
            lighting.setLight(entity, { ...BRIDGE_LAMP, flicker: BRIDGE_LAMP.flicker + (LAST_FLICKER - BRIDGE_LAMP.flicker) * (1 - left / gutter) });
        }
      },
    }),
  );

  ctx.command({
    name: 'roadworks:lamps',
    role: 'admin',
    usage: '<player> <burn seconds>',
    description: 'Puts unlit lamps at the bridges of the copy of the map a player is in, and sets how long a lit one burns.',
    run: ([player = '', seconds]) => {
      const entity = ctx.findPlayer(player)?.entity;
      const instance = entity === undefined ? undefined : world.instanceOf(entity);
      if (instance === undefined) return { ok: false, output: `No player called '${player}' is playing.` };
      const burnMs = Number(seconds) * 1000;
      if (!(burnMs > 0)) return { ok: false, output: 'Say how many seconds a lamp burns.' };
      api.putLamps(instance, burnMs);
      return { ok: true, output: `Lamps at ${api.bridges(instance).length} bridge(s) on ${instance.key}.` };
    },
  });

  return api;
}
