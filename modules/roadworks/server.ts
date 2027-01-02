import type {} from '@flagstone-engine/lighting/shared';
import { type EntityId, firstGids } from '@flagstone-engine/schema';
import { defineServer, followPlaced } from '@flagstone-engine/server';
import { defineSystem, type FloorPoint, type MapInstance, OK, Position, reject, Unsaved } from '@flagstone-engine/sim';
import { CHAIN_LENGTH } from '../coach/shared.ts';
import { bridges } from './bridges.ts';
import { dogs } from './dogs.ts';
import { forks, liesEast } from './forks.ts';
import {
  ActionIntent,
  BellRung,
  Branch,
  BranchDragged,
  GateMoved,
  Hold,
  LODGE_LIGHT,
  ReleaseIntent,
  type RoadFeature,
  type RoadworksApi,
  roadworksModule,
  RungAgain,
  TollGate,
} from './shared.ts';
import { sheepAt } from './sheep.ts';

/** The road three tiles wide at a road tile, the coach's path in the middle. Undefined if the map has no such tile. */
function acrossRoad(instance: MapInstance, roadTile: number, floor: number): FloorPoint[] | undefined {
  const road = instance.map.meta.properties['road'] as { path?: [number, number][] } | undefined;
  const before = road?.path?.[roadTile - 1];
  const at = road?.path?.[roadTile];
  if (before === undefined || at === undefined) return undefined;
  const [dx, dy] = [at[1] - before[1], at[0] - before[0]].map(Math.abs) as [number, number];
  return [-1, 0, 1].map((i) => ({ x: at[0] + i * dx, y: at[1] + i * dy, floor }));
}

export const roadworks = defineServer(roadworksModule, (ctx): RoadworksApi => {
  const { config, world } = ctx;
  const coach = ctx.use('coach');
  const lighting = ctx.use('lighting');

  /** A tile's ID on this map, which depends on the order of the map's tilesets. */
  const tileOn = (instance: MapInstance, ref: string): number => {
    const [tileset, index] = ref.split('/') as [string, string];
    const { tilesets } = instance.map.meta;
    const first = firstGids(world.project, tilesets)[tilesets.findIndex((t) => t === tileset)];
    if (first === undefined) throw new Error(`Map ${instance.mapId} does not use the tileset ${tileset}.`);
    return first + Number(index);
  };

  /** How long one player holds on a branch, on the copies where it is not the config's time. */
  const branchHolds = new WeakMap<MapInstance, number>();
  const lists: ((instance: MapInstance) => readonly RoadFeature[])[] = [];

  const features: RoadworksApi['features'] = (list) => {
    lists.push(list);
  };

  const block: RoadworksApi['block'] = (instance, tiles, look = config.blockTile) => {
    tiles.forEach(({ x, y, floor }, i) => {
      const ref = typeof look === 'string' ? look : look[i];
      if (ref === undefined) throw new Error(`There is no tile for number ${i} of the ${tiles.length} to block.`);
      instance.setTile(x, y, floor, config.layer, tileOn(instance, ref));
    });
  };
  const clear: RoadworksApi['clear'] = (instance, tiles) => {
    for (const { x, y, floor } of tiles) instance.clearTile(x, y, floor, config.layer);
  };

  const api: RoadworksApi = {
    ...sheepAt(ctx, features),
    ...forks(ctx, features, block, clear),
    ...bridges(ctx, features),
    features,
    config,
    ...dogs(ctx, features),
    block,
    clear,
    gates: (instance) =>
      instance.entities.with(TollGate).map((entity) => {
        const { name, roadTile, tiles, state } = gateOf(instance, entity);
        return { entity, name, roadTile, tiles, state };
      }),
    removeGate: (instance, id) => {
      const gate = instance.entities.get(id, TollGate);
      if (gate === undefined) return;
      api.clear(instance, gate.tiles);
      instance.entities.destroy(id);
    },
    branches: (instance) =>
      instance.entities.with(Branch).flatMap((entity) => {
        const branch = instance.entities.get(entity, Branch);
        return branch === undefined ? [] : [{ entity, ...branch }];
      }),
    dropBranches: (instance, sites) => {
      const taken = new Set(api.branches(instance).map((b) => b.roadTile));
      for (const site of ctx.placed('branch_site')) {
        if (site.mapId !== instance.mapId || taken.has(site.props.roadTile)) continue;
        if (sites !== undefined && !sites.includes(site.entity.id)) continue;
        const { roadTile } = site.props;
        const tiles = acrossRoad(instance, roadTile, site.entity.floor);
        if (tiles === undefined) {
          ctx.log(`${instance.mapId} has no road tile ${roadTile}, so ${site.entity.id} is left out.`);
          continue;
        }
        const id = instance.entities.create();
        instance.entities.set(id, Unsaved, {});
        instance.entities.set(id, Position, { ...(tiles[1] as FloorPoint), facing: 'south' });
        instance.entities.set(id, Branch, { roadTile, tiles });
        api.block(instance, tiles, liesEast(tiles) ? config.branchTiles[0] : config.branchTiles[1]);
      }
    },
    setBranchHold: (instance, ms) => void branchHolds.set(instance, ms),
    clearBranch: (instance, id) => {
      const branch = instance.entities.get(id, Branch);
      if (branch === undefined) return;
      api.clear(instance, branch.tiles);
      instance.entities.destroy(id);
    },
  };

  /** The features within 1 tile of a player, the nearest first, and in the order listed if two are as near. */
  const within = (instance: MapInstance, player: EntityId): RoadFeature[] => {
    const me = instance.entities.get(player, Position);
    if (me === undefined) return [];
    const away = ({ at }: RoadFeature): number => Math.abs(at.x - me.x) + Math.abs(at.y - me.y);
    return lists
      .flatMap((list) => list(instance))
      .filter(({ offeredTo }) => offeredTo?.(player) ?? true)
      .filter(({ at }) => at.floor === me.floor && Math.abs(at.x - me.x) <= 1 && Math.abs(at.y - me.y) <= 1)
      .sort((a, b) => away(a) - away(b));
  };
  const endHold = (instance: MapInstance, player: EntityId): void => {
    if (instance.entities.get(player, Hold)?.now) instance.entities.set(player, Hold, { now: null });
  };
  const nowMs = (): number => (world.tick * 1000) / world.tickRate;

  ctx.intent(ActionIntent, (instance, player) => {
    endHold(instance, player);
    const [nearest] = within(instance, player);
    if (nearest === undefined) return reject('nothing_here');
    if (nearest.holdMs !== undefined) {
      const { at, holdMs: ms, togetherMs, entity } = nearest;
      const shared = togetherMs === undefined ? null : (entity ?? null);
      // Whether it is held together is settled by the system below, on this same tick.
      instance.entities.set(player, Hold, { now: { at, entity: shared, startMs: nowMs(), ms, together: false } });
      return OK;
    }
    const refused = nearest.use(player);
    return refused === undefined ? OK : reject(refused);
  });
  ctx.intent(ReleaseIntent, (instance, player) => {
    endHold(instance, player);
    return OK;
  });
  ctx.system(
    defineSystem({
      id: 'roadworks:holds',
      // After players have moved, so that walking away ends a hold at once, and before the coach looks at its next tile.
      after: ['core:movement'],
      before: ['coach:drive'],
      run: (instance) => {
        const holding = (player: EntityId) => instance.entities.get(player, Hold)?.now;
        const heldBy = (player: EntityId): RoadFeature | undefined => {
          const hold = holding(player);
          if (!hold) return undefined;
          return within(instance, player).find(
            ({ at, holdMs }) => holdMs !== undefined && at.x === hold.at.x && at.y === hold.at.y,
          );
        };
        // Those out of reach let go first, so that they no longer count as helping.
        const hands = new Map<number, number>();
        for (const player of instance.entities.with(Hold)) {
          const hold = holding(player);
          if (!hold) continue;
          if (heldBy(player) === undefined) endHold(instance, player);
          else if (hold.entity !== null) hands.set(hold.entity, (hands.get(hold.entity) ?? 0) + 1);
        }
        for (const player of instance.entities.with(Hold)) {
          let hold = holding(player);
          if (!hold) continue;
          const feature = heldBy(player);
          // Someone else finished it on this tick.
          if (feature?.holdMs === undefined) {
            endHold(instance, player);
            continue;
          }
          const together = hold.entity !== null && (hands.get(hold.entity) ?? 0) > 1;
          if (together !== hold.together) {
            // The share already done is kept, and the rest goes at the new speed.
            const ms = together ? (feature.togetherMs ?? feature.holdMs) : feature.holdMs;
            const startMs = Math.floor(nowMs() - ((nowMs() - hold.startMs) / hold.ms) * ms);
            hold = { ...hold, startMs, ms, together };
            instance.entities.set(player, Hold, { now: hold });
          }
          if (nowMs() < hold.startMs + hold.ms) continue;
          // Everyone who held it is done, or a bar swung by one would be swung back by the next.
          if (hold.entity !== null)
            for (const other of instance.entities.with(Hold)) if (holding(other)?.entity === hold.entity) endHold(instance, other);
          endHold(instance, player);
          feature.use(player);
        }
      },
    }),
  );

  // Branches (R14): each of a branch's tiles can be held on, and whoever is on any of them is dragging it with the others.
  api.features((instance) =>
    api.branches(instance).flatMap(({ entity, tiles }) =>
      tiles.map((at) => ({
        at,
        holdMs: branchHolds.get(instance) ?? config.branchHoldMs,
        togetherMs: config.branchTogetherMs,
        entity,
        use: () => {
          api.clearBranch(instance, entity);
          instance.events.emit(BranchDragged, { at: tiles[1] as FloorPoint });
          return undefined;
        },
      })),
    ),
  );

  // Toll gates (R13). Each is an entity at its bell, on every copy of the map.
  type Gate = ReturnType<typeof gateOf>;
  const gateOf = (instance: MapInstance, id: EntityId) => {
    const gate = instance.entities.get(id, TollGate);
    if (gate === undefined) throw new Error(`Entity ${id} is not a toll gate.`);
    return gate;
  };
  const bodyHasPassed = (instance: MapInstance, gate: Gate): boolean => {
    const leaders = coach.status(instance)?.tile;
    return leaders !== undefined && leaders - (CHAIN_LENGTH - 1) > gate.roadTile;
  };
  /** The coach is close in front of the gate or on it. */
  const coachIsNear = (instance: MapInstance, gate: Gate): boolean => {
    const leaders = coach.status(instance)?.tile;
    return leaders !== undefined && leaders >= gate.roadTile - config.gateHoldTiles && !bodyHasPassed(instance, gate);
  };
  const swing = (instance: MapInstance, id: EntityId, gate: Gate, open: boolean): void => {
    if (open) api.block(instance, gate.tiles, config.gateOpenTiles);
    else {
      api.block(instance, gate.tiles, config.gateTiles);
      lighting.setLight(id, null);
    }
    const until = open ? instance.tick + instance.ticksFor(config.gateOpenMs) : 0;
    instance.entities.set(id, TollGate, { ...gate, state: open ? 'open' : 'closed', until });
    instance.events.emit(GateMoved, { gate: id, open, at: gate.tiles[1] as FloorPoint });
  };

  // R4: what a coach that is stopped here is stopped at.
  coach.places(
    (instance, roadTile) =>
      api.gates(instance).find((gate) => gate.roadTile === roadTile)?.name ??
      (api.branches(instance).some((branch) => branch.roadTile === roadTile) ? 'a fallen branch' : undefined),
  );

  // R24: the guard blows the gate call before each toll gate, open or not.
  coach.landmarks((instance) => api.gates(instance).map(({ roadTile }) => ({ kind: 'gate', roadTile })));

  // An edited or removed gate leaves the road open; followPlaced then puts the new one up. This listener must be added first.
  ctx.onPlacedChanged('toll_gate', ({ mapId, removed, updated }) => {
    for (const { entity, props } of [...removed, ...updated.map((u) => u.before)])
      for (const instance of world.instances.list())
        if (instance.mapId === mapId) api.clear(instance, acrossRoad(instance, props.roadTile, entity.floor) ?? []);
  });
  followPlaced(ctx, 'toll_gate', (instance, { entity: { id: placedId, x, y, floor }, props }) => {
    const tiles = acrossRoad(instance, props.roadTile, floor);
    if (tiles === undefined) {
      ctx.log(`${instance.mapId} has no road tile ${props.roadTile}, so ${placedId} is left out.`);
      return null;
    }
    const id = instance.entities.create();
    instance.entities.set(id, Unsaved, {});
    instance.entities.set(id, Position, { x, y, floor, facing: 'south' });
    instance.entities.set(id, TollGate, { ...props, tiles, state: 'closed', until: 0 });
    api.block(instance, tiles, config.gateTiles);
    return id;
  });

  api.features((instance) =>
    instance.entities.with(TollGate, Position).map((id) => {
      const { x, y, floor } = instance.entities.get(id, Position) as FloorPoint;
      const at = { x, y, floor };
      return {
        at,
        use: () => {
          const gate = gateOf(instance, id);
          if (bodyHasPassed(instance, gate)) return 'coach_has_passed';
          if (gate.state === 'waking') instance.events.emit(RungAgain, { gate: id });
          if (gate.state !== 'closed') return `gate_${gate.state}`;
          const until = instance.tick + instance.ticksFor(config.gateWakeMs);
          instance.entities.set(id, TollGate, { ...gate, state: 'waking', until });
          lighting.setLight(id, LODGE_LIGHT);
          instance.events.emit(BellRung, { gate: id, at });
          return undefined;
        },
      };
    }),
  );

  ctx.system(
    defineSystem({
      id: 'roadworks:gates',
      // After the coach's step, so that a gate sees where the coach is now.
      after: ['coach:drive'],
      run: (instance) => {
        for (const id of instance.entities.with(TollGate)) {
          const gate = gateOf(instance, id);
          if (gate.state === 'closed') continue;
          const due = instance.tick >= gate.until;
          if (bodyHasPassed(instance, gate)) swing(instance, id, gate, false);
          else if (gate.state === 'waking' && due) swing(instance, id, gate, true);
          else if (gate.state === 'open' && due && !coachIsNear(instance, gate)) swing(instance, id, gate, false);
        }
      },
    }),
  );

  for (const [name, what] of [
    ['block', 'Blocks tiles on the copy of the map a player is in.'],
    ['clear', 'Clears tiles blocked with roadworks:block.'],
  ] as const)
    ctx.command({
      name: `roadworks:${name}`,
      role: 'admin',
      usage: '<player> <x,y> [x,y ...]',
      description: what,
      run: ([player, ...at]) => {
        const entity = player === undefined ? undefined : ctx.findPlayer(player)?.entity;
        const instance = entity === undefined ? undefined : world.instanceOf(entity);
        if (instance === undefined) return { ok: false, output: `No player called '${player ?? ''}' is playing.` };
        const tiles = at.map((c) => c.split(',').map(Number)).map(([x = NaN, y = NaN]) => ({ x, y, floor: 0 }));
        if (tiles.length === 0 || tiles.some((t) => !Number.isInteger(t.x) || !Number.isInteger(t.y) || !instance.grid.inBounds(t.x, t.y)))
          return { ok: false, output: 'Write each tile as x,y, inside the map.' };
        api[name](instance, tiles);
        return { ok: true, output: `${name === 'block' ? 'Blocked' : 'Cleared'} ${tiles.length} tile(s) on ${instance.key}.` };
      },
    });

  ctx.command({
    name: 'roadworks:branches',
    role: 'admin',
    usage: '<player> <drop|clear>',
    description: 'Drops a branch on every branch site of the copy of the map a player is in, or clears them all.',
    run: ([player = '', what]) => {
      const entity = ctx.findPlayer(player)?.entity;
      const instance = entity === undefined ? undefined : world.instanceOf(entity);
      if (instance === undefined) return { ok: false, output: `No player called '${player}' is playing.` };
      if (what === 'drop') api.dropBranches(instance);
      else if (what === 'clear') for (const { entity: branch } of api.branches(instance)) api.clearBranch(instance, branch);
      else return { ok: false, output: 'Say drop or clear.' };
      return { ok: true, output: `${api.branches(instance).length} branch(es) on ${instance.key}.` };
    },
  });

  ctx.command({
    name: 'roadworks:dogs',
    role: 'admin',
    usage: '<player>',
    description: 'Lets the dogs out of every kennel on the copy of the map a player is in.',
    run: ([player = '']) => {
      const entity = ctx.findPlayer(player)?.entity;
      const instance = entity === undefined ? undefined : world.instanceOf(entity);
      if (instance === undefined) return { ok: false, output: `No player called '${player}' is playing.` };
      api.letDogsOut(instance);
      return { ok: true, output: `${api.dogs(instance).length} dog(s) on ${instance.key}.` };
    },
  });

  ctx.command({
    name: 'roadworks:fork',
    role: 'admin',
    usage: '<player> <fork> <open way>',
    description: 'Puts the swing bar and the washout at a fork on the copy of the map a player is in: roadworks:fork Wren fork_hobbs high_road.',
    run: ([player = '', fork = '', open = '']) => {
      const entity = ctx.findPlayer(player)?.entity;
      const instance = entity === undefined ? undefined : world.instanceOf(entity);
      if (instance === undefined) return { ok: false, output: `No player called '${player}' is playing.` };
      try {
        api.setFork(instance, fork, { open, bar: true });
      } catch (error) {
        return { ok: false, output: error instanceof Error ? error.message : String(error) };
      }
      const there = api.bars(instance).some((bar) => bar.fork === fork);
      return { ok: there, output: there ? `The bar is up at ${fork} on ${instance.key}.` : `There is no fork '${fork}' here.` };
    },
  });

  return api;
});
