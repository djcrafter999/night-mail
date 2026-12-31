import type {} from '@flagstone-engine/audio';
import { GroundItem } from '@flagstone-engine/inventory/shared';
import type {} from '@flagstone-engine/lighting/shared';
import type { EntityId, MapId } from '@flagstone-engine/schema';
import { defineServer } from '@flagstone-engine/server';
import {
  Blocker,
  type Direction,
  DIRECTION_OFFSETS,
  DirectionSchema,
  defineSystem,
  type FloorPoint,
  type MapInstance,
  Movement,
  PlayerControlled,
  Position,
  Sprite,
  Unsaved,
} from '@flagstone-engine/sim';
import { putOn, queueStep } from '../shared/moves.ts';
import { hornPoint } from './horn.ts';
import { knockDowns } from './knock_down.ts';
import { poses } from './poses.ts';
import { behindStart, type Fork, forksOf, gapIn, roadOf, tilesThrough, vergeNear } from './path.ts';
import {
  BagTrampled,
  CHAIN_LENGTH,
  COACH_LAMP,
  CoachAlarm,
  type CoachApi,
  CoachArrived,
  CoachHooves,
  type CoachStart,
  type CoachStatus,
  CoachStopped,
  coachModule,
  HornBlown,
  type HornCall,
  type Landmark,
} from './shared.ts';

/**
 * The coach: the leaders, the wheelers and the body, on tiles in a row.
 *
 * ENGINE-GAP: https://github.com/djcrafter999/night-mail/issues/181. An entity stands on one tile, so three are
 * stepped as one. Remove when an entity can take up a row of tiles.
 */
interface Chain {
  readonly entities: readonly EntityId[];
  /** The tiles behind the start, if any, and then the path, by the ways at the forks as they stand. */
  path: readonly FloorPoint[];
  /** The forks on the path, and which way the path takes at each. */
  readonly forks: { readonly fork: Fork; otherWay: boolean; settled: boolean }[];
  /** How many of them are behind the start. */
  readonly behind: number;
  readonly paceMs: number;
  /** The tick the first step starts; set when it does. */
  departed: number | undefined;
  /** Steps started so far. */
  steps: number;
  state: CoachStatus['state'];
  stoppedAt: string | undefined;
  /** The tick of the last alarm call. */
  alarmed: number | undefined;
  /** The tick of the last horn call. */
  blown: number | undefined;
  /** The tick the hooves last began to sound. */
  hooves: number | undefined;
  /** Calls held back until the one before is a second old, each with the place it is for. */
  readonly held: Map<HornCall, string | undefined>;
  /** The road tile up to which the guard has blown for landmarks. */
  passed: number;
  /** Whether an admin has moved it. */
  readonly moved: boolean;
}

function facing(from: FloorPoint, to: FloorPoint): Direction {
  for (const dir of ['north', 'east', 'south', 'west'] as const)
    if (DIRECTION_OFFSETS[dir].x === to.x - from.x && DIRECTION_OFFSETS[dir].y === to.y - from.y) return dir;
  return 'south';
}

export const coach = defineServer(coachModule, (ctx): CoachApi => {
  const { config, world } = ctx;
  const lighting = ctx.use('lighting');
  const audio = ctx.use('audio');
  const knockDown = knockDowns(ctx);
  poses(ctx);
  const chains = new WeakMap<MapInstance, Chain>();

  /**
   * Ticks from departure until `steps` steps are done. Counted from the
   * departure and not added up step by step, so that a pace which is not a
   * multiple of the tick keeps its average: 280 ms gives steps of 6, 6, 5, 6
   * and 5 ticks, 28 for five tiles, and no arrival is a full tick late.
   */
  const due = (chain: Chain, steps: number): number => Math.ceil((steps * chain.paceMs * world.tickRate) / 1000);

  /** Index in `chain.path` of the tile the leaders stand on. */
  const leadTile = (chain: Chain): number => {
    const ended = chain.departed === undefined || world.tick >= chain.departed + due(chain, chain.steps);
    return CHAIN_LENGTH - 1 + chain.steps - (ended ? 0 : 1);
  };
  const statusOf = (chain: Chain): CoachStatus => {
    const tile = leadTile(chain) - chain.behind;
    return {
      entities: chain.entities,
      tile,
      state: chain.state,
      otherWay: chain.forks.some(
        ({ fork: { roadTile, path }, otherWay }) => otherWay && tile > roadTile && tile < roadTile + path.length - 1,
      ),
      ...(chain.stoppedAt !== undefined && { stoppedAt: chain.stoppedAt }),
      ...(chain.moved && { moved: true as const }),
    };
  };
  /** The body and the tile it is on, for events: the guard rides there. */
  const bodyOf = (chain: Chain) => ({
    body: chain.entities[CHAIN_LENGTH - 1] as EntityId,
    at: chain.path[leadTile(chain) - (CHAIN_LENGTH - 1)] as FloorPoint,
  });

  const placeNames: Parameters<CoachApi['places']>[0][] = [];
  const nameOf = (instance: MapInstance, roadTile: number): string => {
    for (const name of placeNames) {
      const place = name(instance, roadTile);
      if (place !== undefined) return place;
    }
    return `road tile ${roadTile}`;
  };

  const forkWays: Parameters<CoachApi['forks']>[0][] = [];
  /** R17: turns the path ahead the way each fork stands, until the leaders are on its tile. That settles it. */
  const readForks = (instance: MapInstance, chain: Chain): void => {
    for (const at of chain.forks) {
      if (at.settled) continue;
      const { roadTile, path } = at.fork;
      let otherWay: boolean | undefined;
      for (const ask of forkWays) otherWay ??= ask(instance, roadTile);
      if ((otherWay ?? false) !== at.otherWay) {
        at.otherWay = !at.otherWay;
        const from = chain.behind + roadTile;
        const stretch = at.otherWay ? path : (roadOf(instance.map.meta.properties) ?? []).slice(roadTile, roadTile + path.length);
        chain.path = [...chain.path.slice(0, from), ...stretch, ...chain.path.slice(from + path.length)];
      }
      at.settled = leadTile(chain) - chain.behind >= roadTile;
    }
  };

  const balks: Parameters<CoachApi['balks']>[0][] = [];
  const balksAt = (instance: MapInstance, tile: FloorPoint): boolean => balks.some((at) => at(instance, tile));

  /**
   * Something the guard warns of: a blocking tile or thing, or one the horses balk at. Not a player, who
   * is no block to the coach (R6), nor the leaders, who hold the tile they are
   * stepping onto.
   */
  const isBlock = (instance: MapInstance, chain: Chain, { x, y, floor }: FloorPoint): boolean =>
    balksAt(instance, { x, y, floor }) ||
    instance.grid.blocksMove(x, y, floor) ||
    instance.index
      .at(x, y, floor)
      .some(
        (id) =>
          instance.entities.get(id, Blocker)?.movement === true &&
          !instance.entities.has(id, PlayerControlled) &&
          !chain.entities.includes(id),
      );

  /** R6: the horses are about to enter a tile. Players on it are bowled over onto the verge, and bags on it are lost. */
  const sweep = (instance: MapInstance, chain: Chain, tile: FloorPoint): void => {
    for (const id of [...instance.index.at(tile.x, tile.y, tile.floor)]) {
      if (instance.entities.has(id, PlayerControlled)) {
        const aside = vergeNear(instance, tile, chain.path) ?? instance.findFreeTile(tile);
        if (aside !== null) knockDown(instance, id, config.bowledMs, aside);
      } else if (instance.entities.has(id, GroundItem)) {
        instance.entities.destroy(id);
        instance.events.emit(BagTrampled, { at: tile });
      }
    }
  };

  const stop = (instance: MapInstance, chain: Chain, place: string): void => {
    chain.state = 'stopped';
    chain.stoppedAt = place;
    instance.events.emit(CoachStopped, { ...bodyOf(chain), tile: leadTile(chain) - chain.behind, place });
  };

  ctx.system(
    defineSystem({
      id: 'coach:drive',
      // The engine ends a step in core:movement; the next one starts in the same tick, so the chain never stands still.
      after: ['core:movement'],
      run: (instance) => {
        const chain = chains.get(instance);
        if (chain === undefined || chain.state !== 'moving') return;
        chain.departed ??= instance.tick;
        readForks(instance, chain);
        if (instance.tick < chain.departed + due(chain, chain.steps)) return;
        const lead = leadTile(chain);
        const next = chain.path[lead + 1];
        if (next === undefined) {
          chain.state = 'arrived';
          instance.events.emit(CoachArrived, bodyOf(chain));
          return;
        }
        if (!isBlock(instance, chain, next)) sweep(instance, chain, next);
        if (balksAt(instance, next) || !instance.isFree(next.x, next.y, next.floor)) {
          stop(instance, chain, nameOf(instance, lead - chain.behind + 1));
          return;
        }
        const ticks = due(chain, chain.steps + 1) - due(chain, chain.steps);
        // All three step at once. The module writes the steps itself: the engine's own step refuses a tile that
        // another entity is still leaving, which would leave gaps in the chain, and it multiplies by the ground's cost.
        chain.entities.forEach((id, i) => {
          const from = chain.path[lead - i] as FloorPoint;
          const to = chain.path[lead - i + 1] as FloorPoint;
          instance.entities.set(id, Position, { ...from, facing: facing(from, to) });
          instance.entities.set(id, Movement, {
            speedMs: chain.paceMs,
            path: [],
            step: { from: { x: from.x, y: from.y }, to: { x: to.x, y: to.y }, startTick: instance.tick, ticks },
          });
        });
        chain.steps += 1;
      },
    }),
  );

  // R5: the alarm call, while a block lies close ahead of a coach on the move.
  ctx.system(
    defineSystem({
      id: 'coach:alarm',
      after: ['coach:drive'],
      run: (instance) => {
        const chain = chains.get(instance);
        if (chain === undefined || chain.state !== 'moving') return;
        if (chain.alarmed !== undefined && instance.tick < chain.alarmed + instance.ticksFor(config.alarmEveryMs)) return;
        const ahead = leadTile(chain) + 1;
        const block = chain.path.slice(ahead, ahead + config.alarmTiles).findIndex((tile) => isBlock(instance, chain, tile));
        if (block < 0) return;
        chain.alarmed = instance.tick;
        instance.events.emit(CoachAlarm, { ...bodyOf(chain), blockedTile: ahead + block - chain.behind });
      },
    }),
  );

  const landmarkLists: Parameters<CoachApi['landmarks']>[0][] = [];
  /** The road tiles at which the leaders set off a gate or village call. */
  const callsOn = (instance: MapInstance): { call: Landmark['kind']; roadTile: number; place: string | undefined }[] =>
    landmarkLists
      .flatMap((list) => list(instance))
      .map(({ kind, roadTile, place }) => ({ call: kind, roadTile: kind === 'gate' ? roadTile - config.gateCallTiles : roadTile, place }));

  /** Whether the guard will have a call other than the plain one to blow in less than `withinMs` from now, as far as he can see. */
  const callIsNear = (instance: MapInstance, chain: Chain, departed: number, withinMs: number): boolean => {
    const soon = instance.tick + instance.ticksFor(withinMs) - 1;
    const lead = leadTile(chain);
    const leadSoon = CHAIN_LENGTH - 1 + Math.floor(((soon - departed) * 1000) / (chain.paceMs * world.tickRate));
    if (callsOn(instance).some(({ roadTile }) => roadTile > lead - chain.behind && roadTile <= leadSoon - chain.behind)) return true;
    if (chain.alarmed !== undefined && chain.alarmed + instance.ticksFor(config.alarmEveryMs) > soon) return false;
    return chain.path.slice(lead + 1, leadSoon + 1 + config.alarmTiles).some((tile) => isBlock(instance, chain, tile));
  };

  /** Sounds a call at the coach for the players on its copy of the map who are in range, and nobody else. */
  const blow = (instance: MapInstance, chain: Chain, call: HornCall, place?: string): void => {
    chain.blown = instance.tick;
    instance.events.emit(HornBlown, { call, ...(place !== undefined && { place }) });
    const { at } = bodyOf(chain);
    for (const { entity, online } of ctx.players()) {
      const ear = online ? instance.entities.get(entity, Position) : undefined;
      const point = ear && hornPoint(ear, at, config.hornRange);
      if (point !== undefined) audio.play(`night-mail:horn_${call}`, { ...point, map: instance.mapId }, [entity]);
    }
  };

  // R24: one call at a time, a second apart. The alarm goes first, then the gate and the village call, which wait their
  // turn. The plain call keeps its beat of 8 seconds and is left out when another call falls within a second of it.
  ctx.system(
    defineSystem({
      id: 'coach:horn',
      after: ['coach:alarm'],
      run: (instance) => {
        const chain = chains.get(instance);
        if (chain === undefined || chain.state !== 'moving' || chain.departed === undefined) return;
        const lead = leadTile(chain) - chain.behind;
        if (lead > chain.passed) {
          for (const { call, roadTile, place } of callsOn(instance))
            if (roadTile > chain.passed && roadTile <= lead) chain.held.set(call, place);
          chain.passed = lead;
        }
        if (chain.alarmed === instance.tick) chain.held.set('alarm', undefined);
        if (chain.blown !== undefined && instance.tick < chain.blown + instance.ticksFor(config.hornGapMs)) return;
        const held = (['alarm', 'gate', 'village'] as const).find((call) => chain.held.has(call));
        if (held !== undefined) {
          blow(instance, chain, held, chain.held.get(held));
          chain.held.delete(held);
        } else if (
          (instance.tick - chain.departed) % instance.ticksFor(config.hornEveryMs) === 0 &&
          !callIsNear(instance, chain, chain.departed, config.hornGapMs)
        )
          blow(instance, chain, 'plain');
      },
    }),
  );

  // The hooves are held back while a horn call plays. A sound cannot be cut short once it has begun, so they begin only
  // when the last call is over and no call is due before they end.
  ctx.system(
    defineSystem({
      id: 'coach:hooves',
      after: ['coach:horn'],
      run: (instance) => {
        const chain = chains.get(instance);
        if (chain === undefined || chain.state !== 'moving' || chain.departed === undefined) return;
        const length = instance.ticksFor(config.hoovesEveryMs);
        if (chain.hooves !== undefined && instance.tick < chain.hooves + length) return;
        if (chain.held.size > 0) return;
        if (chain.blown !== undefined && instance.tick < chain.blown + instance.ticksFor(config.hornGapMs)) return;
        const beat = instance.ticksFor(config.hornEveryMs);
        const plainIn = beat - ((instance.tick - chain.departed) % beat);
        if (plainIn < length || callIsNear(instance, chain, chain.departed, config.hoovesEveryMs)) return;
        chain.hooves = instance.tick;
        instance.events.emit(CoachHooves, { at: chain.path[leadTile(chain)] as FloorPoint });
      },
    }),
  );

  /** Puts a coach on its path. `forks` are those on it, with the path going by none of them yet. */
  const setOff = (instance: MapInstance, options: CoachStart, forks: readonly Fork[]): CoachStatus => {
    const { path: ahead, paceMs } = options;
    const behind: readonly FloorPoint[] = options.behind ?? [];
    if (!Number.isInteger(paceMs) || paceMs < 1000 / world.tickRate)
      throw new Error(`A coach cannot take ${paceMs} ms a tile: use a whole number, at least one tick.`);
    const path = [...behind, ...ahead];
    if (path.length <= CHAIN_LENGTH) throw new Error(`A coach needs a path of more than ${CHAIN_LENGTH} tiles.`);
    const gap = gapIn(path);
    if (gap >= 0) throw new Error(`The coach's path has a gap before its tile ${gap - behind.length}.`);
    const old = chains.get(instance)?.entities ?? [];
    const standing = path.slice(0, CHAIN_LENGTH).reverse();
    for (const { x, y, floor } of standing)
      if (
        instance.grid.blocksMove(x, y, floor) ||
        instance.index.at(x, y, floor).some((id) => !old.includes(id) && instance.entities.get(id, Blocker)?.movement)
      )
        throw new Error(`The coach cannot start: (${x}, ${y}) is not free.`);
    for (const id of old) instance.entities.destroy(id);
    const entities = standing.map((tile, i) => {
      const id = instance.entities.create();
      instance.entities.set(id, Unsaved, {});
      instance.entities.set(id, Position, { ...tile, facing: facing(tile, path[CHAIN_LENGTH - i] as FloorPoint) });
      instance.entities.set(id, Movement, { speedMs: paceMs, path: [], step: null });
      instance.entities.set(id, Sprite, { spriteId: config.sprites[i] as string, animation: 'idle' });
      instance.entities.set(id, Blocker, { movement: true, sight: false });
      return id;
    });
    lighting.setLight(entities[CHAIN_LENGTH - 1] as EntityId, COACH_LAMP);
    const chain: Chain = {
      entities,
      path,
      forks: forks.map((fork) => ({ fork, otherWay: false, settled: false })),
      behind: behind.length,
      paceMs,
      departed: undefined,
      steps: 0,
      state: 'moving',
      stoppedAt: undefined,
      alarmed: undefined,
      blown: undefined,
      hooves: undefined,
      held: new Map(),
      passed: -1,
      moved: false,
    };
    chains.set(instance, chain);
    return statusOf(chain);
  };

  const moveTo: CoachApi['moveTo'] = (instance, roadTile) => {
    const old = chains.get(instance);
    if (old?.state !== 'moving') throw new Error('No coach is on the move there.');
    const [first, last] = [CHAIN_LENGTH - 1 - old.behind, old.path.length - 1 - old.behind];
    if (!Number.isInteger(roadTile) || roadTile < first || roadTile > last)
      throw new Error(`Name a road tile from ${first} to ${last}.`);
    const steps = roadTile - first;
    const chain: Chain = {
      ...old,
      forks: old.forks.map((at) => ({ ...at, settled: at.settled && at.fork.roadTile <= roadTile })),
      // As if it had driven there from the start without a pause.
      departed: instance.tick - due(old, steps),
      steps,
      alarmed: undefined,
      blown: undefined,
      hooves: undefined,
      held: new Map(),
      // What it was moved past gets no call.
      passed: roadTile,
      moved: true,
    };
    readForks(instance, chain);
    const lead = leadTile(chain);
    const standing = chain.path.slice(lead - (CHAIN_LENGTH - 1), lead + 1).reverse();
    const blocked = standing.findIndex((tile) => isBlock(instance, chain, tile));
    if (blocked >= 0) throw new Error(`Something blocks the coach there: ${nameOf(instance, roadTile - blocked)}.`);
    chains.set(instance, chain);
    for (const tile of standing) sweep(instance, chain, tile);
    chain.entities.forEach((id, i) => {
      const tile = standing[i] as FloorPoint;
      const [from, to] = i === 0 ? [standing[1] as FloorPoint, tile] : [tile, standing[i - 1] as FloorPoint];
      instance.entities.set(id, Position, { ...tile, facing: facing(from, to) });
      instance.entities.set(id, Movement, { speedMs: chain.paceMs, path: [], step: null });
    });
    return statusOf(chain);
  };

  const api: CoachApi = {
    config,
    status: (instance) => {
      const chain = chains.get(instance);
      return chain && statusOf(chain);
    },
    knockDown,
    places: (name) => {
      placeNames.push(name);
    },
    balks: (at) => {
      balks.push(at);
    },
    landmarks: (list) => {
      landmarkLists.push(list);
    },
    forks: (otherWay) => {
      forkWays.push(otherWay);
    },
    way: (instance, from, to) => {
      const chain = chains.get(instance);
      return chain === undefined ? [] : chain.path.slice(chain.behind + Math.max(0, from), chain.behind + Math.max(0, to));
    },
    moveTo,
    halt: (instance, place) => {
      const chain = chains.get(instance);
      if (chain?.state !== 'moving') return false;
      stop(instance, chain, place);
      return true;
    },
    start: (instance, options) => setOff(instance, options, []),
    startOnRoad: (instance, paceMs) => {
      const path = roadOf(instance.map.meta.properties);
      if (path === undefined) throw new Error(`Map ${instance.mapId} has no road.path property.`);
      return setOff(instance, { path, paceMs, behind: behindStart(path) }, forksOf(instance.map.meta.properties));
    },
  };

  ctx.command({
    name: 'coach:start',
    role: 'admin',
    usage: '<map> <paceMs> <x,y> <x,y> [x,y ...]',
    description: 'Runs a coach along straight lines between the given corners, on the shared copy of a map.',
    run: ([map, pace, ...corners]) => {
      const instance = map === undefined ? undefined : world.instance(map as MapId);
      if (instance === undefined) return { ok: false, output: `No map '${map ?? ''}' is running.` };
      const points = corners.map((c) => c.split(',').map(Number));
      if (points.some((p) => p.length !== 2 || !p.every(Number.isInteger)))
        return { ok: false, output: 'Write each corner as x,y.' };
      try {
        const path = tilesThrough(points.map(([x, y]) => ({ x: x as number, y: y as number, floor: 0 })));
        api.start(instance, { path, paceMs: Number(pace) });
        return { ok: true, output: `The coach sets off along ${path.length} tiles.` };
      } catch (error) {
        return { ok: false, output: error instanceof Error ? error.message : String(error) };
      }
    },
  });

  ctx.command({
    name: 'coach:road',
    role: 'admin',
    usage: '<player> [paceMs]',
    description: "Runs the coach along the road from road tile 0, on the player's copy of the map, at 300 ms a tile or the pace given.",
    run: ([player = '', pace = '300']) => {
      const entity = ctx.findPlayer(player)?.entity;
      const instance = entity === undefined ? undefined : world.instanceOf(entity);
      if (instance === undefined) return { ok: false, output: `'${player}' is not playing.` };
      try {
        api.startOnRoad(instance, Number(pace));
        return { ok: true, output: `The coach leaves road tile 0 of ${instance.key}.` };
      } catch (error) {
        return { ok: false, output: error instanceof Error ? error.message : String(error) };
      }
    },
  });

  ctx.command({
    name: 'coach:put',
    role: 'admin',
    usage: '<player> <x,y> [slideMs]',
    description: 'Puts a player on a tile of the map they are on, as when bowled over. They jump there, or slide.',
    run: ([player = '', at = '', slideMs = '0']) => {
      const entity = ctx.findPlayer(player)?.entity;
      const instance = entity === undefined ? undefined : world.instanceOf(entity);
      if (entity === undefined || instance === undefined) return { ok: false, output: `'${player}' is not playing.` };
      const [x = NaN, y = NaN] = at.split(',').map(Number);
      if (!Number.isInteger(x) || !Number.isInteger(y) || !(Number(slideMs) >= 0) || !instance.isFree(x, y, 0, entity))
        return { ok: false, output: `Cannot put ${player} on '${at}': write a free tile as x,y.` };
      putOn(instance, entity, { x, y, floor: 0 }, Number(slideMs));
      return { ok: true, output: `${player} is on (${x}, ${y}).` };
    },
  });

  ctx.command({
    name: 'coach:step',
    role: 'admin',
    usage: '<player> <north|east|south|west>',
    description: 'Queues one ordinary step for a player.',
    run: ([player = '', to]) => {
      const entity = ctx.findPlayer(player)?.entity;
      const instance = entity === undefined ? undefined : world.instanceOf(entity);
      const dir = DirectionSchema.safeParse(to);
      if (entity === undefined || instance === undefined) return { ok: false, output: `'${player}' is not playing.` };
      if (!dir.success) return { ok: false, output: 'Name a direction, such as north.' };
      queueStep(instance, entity, dir.data);
      return { ok: true, output: `${player} takes a step ${dir.data} if the way is free.` };
    },
  });

  return api;
});
