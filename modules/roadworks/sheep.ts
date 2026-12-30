import type {} from '@flagstone-engine/npc/shared';
import type { EntityId } from '@flagstone-engine/schema';
import type { ServerContext } from '@flagstone-engine/server';
import { defineSystem, type Direction, type FloorPoint, type MapInstance, Movement, Position, Sprite } from '@flagstone-engine/sim';
import { roadOf } from '../coach/path.ts';
import { putOn } from '../shared/moves.ts';
import type { RoadFeature, roadworksModule } from './shared.ts';
import { Sheep, SHEEP, type SheepApi, SheepShooed } from './sheep_shared.ts';

/** A shooed sheep ends at least this far from the coach's path: 4 tiles from the road, which is one tile wider each side (R15). */
const BOLT_DEPTH = 5;
/** It runs nearly straight away from the road: this many tiles to either side at most. */
const BOLT_ASIDE = 3;
/** How long players see it run. The way is free at once. */
const BOLT_MS = 400;
/** What it is drawn as while it runs. */
const BOLTING = 'night-mail:sheep_bolt';
/** A sheep does not step onto the coach's path with the lead horses this near, so that none blocks it too late to be shooed. */
const WARY_TILES = 6;
/** No sheep comes onto the road further than this many road tiles from its crossing. */
const NEAR_CROSSING = 20;
/** Tiles between the homes of two sheep of a crossing. */
const HOME_GAP = 2;

/** 0, 1, -1, 2, -2, ... */
const eitherSide = (i: number): number => (i % 2 === 1 ? 1 : -1) * Math.ceil(i / 2);

/** Sheep (R15). The npc module makes them wander; this puts them at the crossings and lets the action key shoo them. */
export function sheepAt(
  ctx: ServerContext<typeof roadworksModule>,
  features: (list: (instance: MapInstance) => readonly RoadFeature[]) => void,
): SheepApi {
  const npc = ctx.use('npc');
  const coach = ctx.use('coach');

  const api: SheepApi = {
    sheep: (instance) =>
      instance.entities.with(Sheep).flatMap((entity) => {
        const sheep = instance.entities.get(entity, Sheep);
        return sheep === undefined ? [] : [{ entity, roadTile: sheep.roadTile }];
      }),
    crossings: (instance) => {
      const used = new Set(api.sheep(instance).map(({ roadTile }) => roadTile));
      return ctx.placed('sheep_crossing').flatMap(({ mapId, props }) => (mapId === instance.mapId && used.has(props.roadTile) ? [{ ...props }] : []));
    },
    sheepOn: (instance, roadTile) => {
      const tile = roadOf(instance.map.meta.properties)?.[roadTile];
      return tile !== undefined && instance.index.at(tile.x, tile.y, tile.floor).some((id) => instance.entities.has(id, Sheep));
    },
    putSheep: (instance, perCrossing) => {
      for (const { entity } of api.sheep(instance)) npc.despawn(entity);
      const path = roadOf(instance.map.meta.properties);
      for (const { mapId, entity: placed, props } of ctx.placed('sheep_crossing')) {
        if (mapId !== instance.mapId) continue;
        const road = path?.[props.roadTile];
        if (road === undefined) {
          ctx.log(`${mapId} has no road tile ${props.roadTile}, so ${placed.id} is left out.`);
          continue;
        }
        // Their homes are in a row along the road.
        const along = road.x === placed.x ? { x: 1, y: 0 } : { x: 0, y: 1 };
        for (let i = 0; i < perCrossing; i++) {
          const aside = eitherSide(i) * HOME_GAP;
          const entity = npc.spawn(instance, SHEEP, { x: placed.x + aside * along.x, y: placed.y + aside * along.y, floor: placed.floor });
          const at = entity === null ? undefined : instance.entities.get(entity, Position);
          if (entity === null || at === undefined) throw new Error(`There is no room for a sheep at ${placed.id}.`);
          instance.entities.set(entity, Sheep, { home: { x: at.x, y: at.y, floor: at.floor }, roadTile: props.roadTile });
        }
      }
    },
  };

  /** Steps from a tile near a crossing to the coach's path. */
  const fromPath = (instance: MapInstance, roadTile: number, { x, y }: { x: number; y: number }): number =>
    Math.min(
      ...(roadOf(instance.map.meta.properties) ?? [])
        .slice(Math.max(0, roadTile - NEAR_CROSSING), roadTile + NEAR_CROSSING)
        .map((tile) => Math.abs(tile.x - x) + Math.abs(tile.y - y)),
    );

  /** Where a sheep bolts to: a free tile well off the road, on its home side and inside the ground it wanders. */
  const boltFrom = (instance: MapInstance, sheep: EntityId): { to: FloorPoint; facing: Direction } | undefined => {
    const at = instance.entities.get(sheep, Position);
    const its = instance.entities.get(sheep, Sheep);
    const road = its && roadOf(instance.map.meta.properties)?.[its.roadTile];
    if (at === undefined || its === undefined || road === undefined) return undefined;
    const { home } = its;
    const wander = npc.npc(SHEEP)?.behaviour.wander ?? 0;
    const away = { x: Math.sign(home.x - road.x), y: Math.sign(home.y - road.y) };
    // The crossings lie on straight road, so one of the two axes leads away from it and the other along it.
    const northSouth = Math.abs(home.y - road.y) >= BOLT_DEPTH;
    const tiles: FloorPoint[] = [];
    for (let y = home.y - wander; y <= home.y + wander; y++)
      for (let x = home.x - wander; x <= home.x + wander; x++) {
        const depth = northSouth ? (y - road.y) * away.y : (x - road.x) * away.x;
        const aside = Math.abs(northSouth ? x - at.x : y - at.y);
        if (depth >= BOLT_DEPTH && aside <= BOLT_ASIDE && instance.isFree(x, y, home.floor)) tiles.push({ x, y, floor: home.floor });
      }
    const to = tiles[instance.rng.int(0, Math.max(0, tiles.length - 1))];
    const facing: Direction = northSouth ? (away.y < 0 ? 'north' : 'south') : away.x < 0 ? 'west' : 'east';
    return to && { to, facing };
  };

  features((instance) =>
    api.sheep(instance).flatMap(({ entity }) => {
      const pos = instance.entities.get(entity, Position);
      if (pos === undefined) return [];
      const at = { x: pos.x, y: pos.y, floor: pos.floor };
      return [
        {
          at,
          use: () => {
            const bolt = boltFrom(instance, entity);
            if (bolt === undefined) return 'no_room';
            instance.entities.set(entity, Position, { ...pos, facing: bolt.facing });
            putOn(instance, entity, bolt.to, BOLT_MS);
            instance.entities.set(entity, Sprite, { spriteId: BOLTING, animation: 'idle' });
            instance.events.emit(SheepShooed, { sheep: entity, at });
            return undefined;
          },
        },
      ];
    }),
  );

  // One that has done running looks like a sheep again.
  ctx.system(
    defineSystem({
      id: 'roadworks:boltedSheep',
      after: ['core:movement'],
      run: (instance) => {
        for (const { entity } of api.sheep(instance)) {
          if (instance.entities.get(entity, Sprite)?.spriteId !== BOLTING || instance.entities.get(entity, Movement)?.step) continue;
          const spriteId = npc.npc(SHEEP)?.sprite;
          if (spriteId !== undefined) instance.entities.set(entity, Sprite, { spriteId, animation: 'idle' });
        }
      },
    }),
  );

  // R15: a sheep beside the coach's path stands still while the horses are near. One on the path already may stay or go.
  ctx.system(
    defineSystem({
      id: 'roadworks:warySheep',
      after: ['npc:think'],
      before: ['core:movement'],
      run: (instance) => {
        const chain = coach.status(instance);
        const horses = chain?.state === 'moving' ? instance.entities.get(chain.entities[0] as EntityId, Position) : undefined;
        if (horses === undefined) return;
        for (const { entity, roadTile } of api.sheep(instance)) {
          const walk = instance.entities.get(entity, Movement);
          const here = walk?.step?.to ?? instance.entities.get(entity, Position);
          if (walk === undefined || here === undefined || walk.path.length === 0) continue;
          if (Math.max(Math.abs(here.x - horses.x), Math.abs(here.y - horses.y)) > WARY_TILES) continue;
          // Its whole walk goes, not only a step onto the path: the engine may lead a walker round another by that way.
          if (fromPath(instance, roadTile, here) === 1) instance.entities.set(entity, Movement, { ...walk, path: [] });
        }
      },
    }),
  );

  // R4: what a coach that meets one is stopped at.
  coach.places((instance, roadTile) => (api.sheepOn(instance, roadTile) ? 'a sheep' : undefined));

  ctx.command({
    name: 'roadworks:sheep',
    role: 'admin',
    usage: '<player> <number>',
    description: 'Puts this many sheep at each crossing of the copy of the map a player is in, in place of those there. 0 takes them away.',
    run: ([player = '', number = '']) => {
      const entity = ctx.findPlayer(player)?.entity;
      const instance = entity === undefined ? undefined : ctx.world.instanceOf(entity);
      if (instance === undefined) return { ok: false, output: `No player called '${player}' is playing.` };
      if (!/^[0-5]$/.test(number)) return { ok: false, output: 'Say how many, 0 to 5.' };
      api.putSheep(instance, Number(number));
      return { ok: true, output: `${api.sheep(instance).length} sheep on ${instance.key}.` };
    },
  });

  return api;
}
