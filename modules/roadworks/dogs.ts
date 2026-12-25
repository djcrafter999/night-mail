import { Bag } from '@flagstone-engine/inventory/shared';
import type { EntityId } from '@flagstone-engine/schema';
import type { ServerContext } from '@flagstone-engine/server';
import {
  Blocker,
  type Direction,
  DIRECTION_OFFSETS,
  defineSystem,
  findPath,
  type FloorPoint,
  type MapInstance,
  Movement,
  Name,
  PlayerControlled,
  Position,
  Sprite,
  Unsaved,
} from '@flagstone-engine/sim';
import { roadOf, vergeNear } from '../coach/path.ts';
import { putOn } from '../shared/moves.ts';
import { DogBarked, DogPetted, type DogStatus, type RoadFeature, type RoadworksApi, type roadworksModule } from './shared.ts';

/** How far ahead of the horses a dog keeps off the coach's path, in road tiles, and how long he takes to leap aside. */
const COACH_TILES = 5;
const LEAP_MS = 200;
/** How long a dog who can get at nobody waits before he looks for a way again. */
const LOOK_MS = 500;

interface Dog {
  readonly entity: EntityId;
  readonly kennel: string;
  readonly name: string;
  /** His own place, in front of the kennel. */
  readonly home: FloorPoint;
  state: DogStatus['state'];
  /** Server time until which he sits, after a trip or a pat. */
  sitsUntilMs: number;
  /** Server time at which his step ends. Not rounded to a tick, so that his pace is exact over many steps. */
  freeAtMs: number;
  /** Server time before which he does not look for a way to a carrier again. */
  looksAtMs: number;
}

const apart = (a: FloorPoint, b: FloorPoint): number => (a.floor === b.floor ? Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) : Infinity);

/** The dogs of the road (R16). Each comes out of a placed kennel on the copies that let him out. */
export function dogs(
  ctx: ServerContext<typeof roadworksModule>,
  features: RoadworksApi['features'],
): Pick<RoadworksApi, 'letDogsOut' | 'dogs'> {
  const { config, world } = ctx;
  const coach = ctx.use('coach');
  const packs = new WeakMap<MapInstance, Dog[]>();
  const nowMs = (): number => (world.tick * 1000) / world.tickRate;

  /** The only things to carry in this game are mailbags. */
  const carries = (instance: MapInstance, player: EntityId): boolean =>
    instance.entities.get(player, Bag)?.slots.some((s) => s !== null) ?? false;
  const placeOf = (instance: MapInstance, dog: Dog): FloorPoint => {
    const { x, y, floor } = instance.entities.get(dog.entity, Position) as FloorPoint;
    return { x, y, floor };
  };
  /** Where a player is, or is about to be. */
  const standing = (instance: MapInstance, player: EntityId): FloorPoint | undefined => {
    const at = instance.entities.get(player, Position);
    return at && { ...(instance.entities.get(player, Movement)?.step?.to ?? { x: at.x, y: at.y }), floor: at.floor };
  };

  /** The tiles the horses are about to run over. */
  const underHoof = (instance: MapInstance): readonly FloorPoint[] => {
    const status = coach.status(instance);
    if (status?.state !== 'moving') return [];
    return roadOf(instance.map.meta.properties)?.slice(Math.max(0, status.tile), status.tile + COACH_TILES + 1) ?? [];
  };

  /** A way for a dog, never further from his kennel than his leash, nor through a door. The last tile may be taken. */
  const wayTo = (instance: MapInstance, dog: Dog, to: FloorPoint, keepOff: readonly FloorPoint[]): FloorPoint[] | null =>
    findPath(placeOf(instance, dog), to, {
      width: instance.grid.width,
      height: instance.grid.height,
      allowDiagonal: false,
      isBlocked: (x, y, floor) =>
        !(x === to.x && y === to.y) &&
        (!instance.isFree(x, y, floor) ||
          apart({ x, y, floor }, dog.home) > config.dogLeashTiles ||
          instance.featuresAt(x, y, floor).some((f) => f.type === 'trigger' || f.type === 'portal') ||
          keepOff.some((p) => p.x === x && p.y === y)),
    });

  const step = (instance: MapInstance, dog: Dog, to: FloorPoint): void => {
    const { x, y, floor } = placeOf(instance, dog);
    const facing =
      (['north', 'east', 'south', 'west'] as const).find(
        (d: Direction) => DIRECTION_OFFSETS[d].x === to.x - x && DIRECTION_OFFSETS[d].y === to.y - y,
      ) ?? 'south';
    // A step that follows on from another starts when that one was due to end, not on the tick it was seen to.
    const tickMs = 1000 / world.tickRate;
    const from = nowMs() - dog.freeAtMs < tickMs ? dog.freeAtMs : nowMs();
    dog.freeAtMs = from + config.dogPaceMs;
    instance.entities.set(dog.entity, Position, { x, y, floor, facing });
    instance.entities.set(dog.entity, Movement, {
      speedMs: config.dogPaceMs,
      path: [],
      step: { from: { x, y }, to: { x: to.x, y: to.y }, startTick: instance.tick, ticks: Math.ceil(dog.freeAtMs / tickMs) - instance.tick },
    });
  };

  const sit = (instance: MapInstance, dog: Dog, state: 'sitting' | 'petted', ms: number): void => {
    dog.state = state;
    dog.sitsUntilMs = nowMs() + ms;
    const sprite = instance.entities.get(dog.entity, Sprite);
    if (sprite !== undefined) instance.entities.set(dog.entity, Sprite, { ...sprite, animation: 'sit' });
  };

  const think = (instance: MapInstance, dog: Dog): void => {
    if (nowMs() < dog.freeAtMs) return;
    const at = placeOf(instance, dog);
    const hooves = underHoof(instance);
    if (hooves.some((p) => apart(p, at) === 0)) {
      const verge = vergeNear(instance, at, roadOf(instance.map.meta.properties) ?? []);
      if (verge !== undefined) putOn(instance, dog.entity, verge, LEAP_MS);
      dog.freeAtMs = nowMs() + LEAP_MS;
      return;
    }
    if (dog.state === 'sitting' || dog.state === 'petted') {
      if (nowMs() < dog.sitsUntilMs) return;
      dog.state = 'home';
      const sprite = instance.entities.get(dog.entity, Sprite);
      if (sprite !== undefined) instance.entities.set(dog.entity, Sprite, { ...sprite, animation: 'idle' });
    }

    const near =
      nowMs() < dog.looksAtMs
        ? []
        : instance.entities
            .with(PlayerControlled)
            .flatMap((player) => {
              const there = carries(instance, player) ? standing(instance, player) : undefined;
              return there !== undefined && apart(at, there) <= config.dogSightTiles ? [{ player, there }] : [];
            })
            .sort((a, b) => Math.hypot(a.there.x - at.x, a.there.y - at.y) - Math.hypot(b.there.x - at.x, b.there.y - at.y));
    for (const { player, there } of near) {
      const way = wayTo(instance, dog, there, hooves);
      if (way === null) continue;
      if (dog.state !== 'chasing') instance.events.emit(DogBarked, { dog: dog.entity, at });
      dog.state = 'chasing';
      // Beside them, and not with a corner of a wall between.
      if (apart(at, there) <= 1 && way.length <= 2) {
        coach.knockDown(instance, player, config.dogTripMs);
        sit(instance, dog, 'sitting', config.dogSitMs);
      } else step(instance, dog, way[0] as FloorPoint);
      return;
    }
    if (near.length > 0) dog.looksAtMs = nowMs() + LOOK_MS;
    dog.state = 'home';
    const [first] = apart(at, dog.home) === 0 ? [] : (wayTo(instance, dog, dog.home, hooves) ?? []);
    if (first !== undefined && instance.isFree(first.x, first.y, first.floor)) step(instance, dog, first);
  };

  ctx.system(
    defineSystem({
      id: 'roadworks:dogs',
      // After players have moved, and before the coach looks at its next tile.
      after: ['core:movement'],
      before: ['coach:drive'],
      run: (instance) => {
        for (const dog of packs.get(instance) ?? []) think(instance, dog);
      },
    }),
  );

  // R16: empty hands beside a dog pet him. For someone with a bag he is not there, so that the key still throws it aboard.
  features((instance) =>
    (packs.get(instance) ?? []).map(
      (dog): RoadFeature => ({
        at: placeOf(instance, dog),
        offeredTo: (player) => !carries(instance, player),
        use: () => {
          sit(instance, dog, 'petted', config.dogPetMs);
          instance.events.emit(DogPetted, { dog: dog.entity });
          return undefined;
        },
      }),
    ),
  );

  return {
    dogs: (instance) =>
      (packs.get(instance) ?? []).map((dog) => ({
        entity: dog.entity,
        kennel: dog.kennel,
        name: dog.name,
        state: dog.state,
        home: dog.home,
      })),
    letDogsOut: (instance, kennels) => {
      const pack = packs.get(instance) ?? [];
      packs.set(instance, pack);
      for (const { mapId, entity: placed, props } of ctx.placed('kennel')) {
        if (mapId !== instance.mapId || pack.some((dog) => dog.kennel === placed.id)) continue;
        if (kennels !== undefined && !kennels.includes(placed.id)) continue;
        const kennel = instance.entities.create();
        instance.entities.set(kennel, Unsaved, {});
        instance.entities.set(kennel, Position, { x: placed.x, y: placed.y, floor: placed.floor, facing: 'south' });
        instance.entities.set(kennel, Sprite, { spriteId: 'night-mail:kennel', animation: 'idle' });
        instance.entities.set(kennel, Blocker, { movement: true, sight: false });
        const home = { x: placed.x, y: placed.y + 1, floor: placed.floor };
        const entity = instance.entities.create();
        instance.entities.set(entity, Unsaved, {});
        instance.entities.set(entity, Position, { ...home, facing: 'south' });
        // He blocks nobody's way, the coach's least of all.
        instance.entities.set(entity, Movement, { speedMs: config.dogPaceMs, path: [], step: null });
        instance.entities.set(entity, Sprite, { spriteId: 'night-mail:dog', animation: 'idle' });
        instance.entities.set(entity, Name, { name: props.name });
        pack.push({ entity, kennel: placed.id, name: props.name, home, state: 'home', sitsUntilMs: 0, freeAtMs: 0, looksAtMs: 0 });
      }
    },
  };
}
