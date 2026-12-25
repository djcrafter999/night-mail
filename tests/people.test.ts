import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { EntityId } from '@flagstone-engine/schema';
import { type MapInstance, Movement, Position } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { ARRIVAL, BRANCHES, HILL_PATH, office, PATH, type Point, signs, villagers } from '../map-scripts/post_road.ts';
import { YARD_PEOPLE, YARD_PLACES } from '../map-scripts/yard.ts';
import { sharedRoad } from '../modules/shared/test_road.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const ROAD = 'night-mail:post_road';
const YARD = 'night-mail:yard';
const VILLAGES = ['mossford', 'nettlecombe', 'hobbs_end', 'crowle', 'thrush_hill', 'dunmere'] as const;
/** How far a villager wanders from home, each way. */
const WANDER = 3;

const key = (x: number, y: number): string => `${x},${y}`;
/** Every tile of the road, three wide, by either way at each fork. */
const ROAD_TILES = new Set(
  [PATH, ...Object.values(BRANCHES).map((b) => b.path)].flatMap((path) =>
    path.flatMap(([x, y]) => [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => key(x + dx, y + dy)))),
  ),
);

function npcsOn(world: TestWorld, map: MapInstance, id: string): EntityId[] {
  const npc = world.server.modules.use('npc');
  return npc.list(map).filter((entity) => npc.npcOf(entity) === `night-mail:${id}`);
}

async function botOnRoad(world: TestWorld): Promise<MapInstance> {
  const bot = await world.bot('alice');
  expect(world.command(`teleport alice ${ARRIVAL[0]} ${ARRIVAL[1]} 0 ${ROAD}`)).toMatchObject({ ok: true });
  await bot.waitFor(() => bot.mapId() === ROAD);
  return world.instance(ROAD) as MapInstance;
}

scenario('no NPC can be attacked, and none is hostile', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const npc = world.server.modules.use('npc');
  const ids = readdirSync(new URL('../content/npcs/', import.meta.url)).map((file) => file.replace('.json', ''));
  expect(ids).toEqual(expect.arrayContaining(['landlady', 'picket', 'picket_leader', 'toll_keeper', 'villager']));
  for (const id of ids) {
    const def = npc.npc(`night-mail:${id}`);
    expect(def?.attackable, id).toBe(false);
    expect(npc.hostile(def?.faction ?? '', 'players'), id).toBe(false);
  }
});

scenario('Mrs Stott and Ned Farthing stand still, the pickets stay round the brazier, and nobody is in the way', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const alice = await world.bot('alice');
  const yard = world.instance(YARD) as MapInstance;
  for (const [name, count] of [
    ['Mrs Stott', 1],
    ['Ned Farthing', 1],
    ['Picket', 4],
  ] as const)
    expect(alice.entities().filter((e) => e.name === name), name).toHaveLength(count);

  const used = new Set(Object.values(YARD_PLACES).map(([x, y]) => key(x, y + 1)));
  const moved = new Set<EntityId>();
  for (let second = 0; second < 120; second++) {
    await world.advance({ seconds: 1 });
    for (const [id, homes] of Object.entries(YARD_PEOPLE)) {
      const people = npcsOn(world, yard, id);
      expect(people, id).toHaveLength(homes.length);
      people.forEach((entity, i) => {
        const { x, y } = yard.entities.get(entity, Position) as { x: number; y: number };
        const [homeX, homeY] = homes[i] as Point;
        const away = Math.max(Math.abs(x - homeX), Math.abs(y - homeY));
        expect(away, `${id} ${i + 1}`).toBeLessThanOrEqual(id === 'picket' ? 1 : 0);
        expect(used.has(key(x, y)), `${id} ${i + 1} at ${x},${y}`).toBe(false);
        if (away > 0) moved.add(entity);
      });
    }
  }
  expect(moved.size).toBe(4);
});

scenario('in 12 minutes no villager sets foot on a road tile', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const road = await botOnRoad(world);
  const homes = VILLAGES.flatMap((village) => villagers(village));
  const people = npcsOn(world, road, 'villager');
  expect(people).toHaveLength(homes.length);
  const moved = new Set<EntityId>();
  for (let tick = 0; tick < 12 * 60 * 20; tick++) {
    await world.advance({ ticks: 1 });
    for (const entity of people) {
      // A step counts from its first tick: the position is already the new tile.
      const { x, y } = road.entities.get(entity, Position) as { x: number; y: number };
      if (ROAD_TILES.has(key(x, y))) expect.fail(`villager ${entity} is on the road at ${x},${y}`);
      if (road.entities.get(entity, Movement)?.step) moved.add(entity);
    }
  }
  expect(moved.size).toBe(people.length);
}, 60_000);

/** The least cost to walk from one tile to every tile up to `reach` away. */
function costsFrom(map: MapInstance, [fromX, fromY]: Point, reach: number): Map<string, number> {
  const costs = new Map([[key(fromX, fromY), 0]]);
  const open: { x: number; y: number; cost: number }[] = [{ x: fromX, y: fromY, cost: 0 }];
  for (let at = open.shift(); at !== undefined; at = open.shift()) {
    if (at.cost > (costs.get(key(at.x, at.y)) as number)) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const [x, y] = [at.x + dx, at.y + dy];
      if (Math.max(Math.abs(x - fromX), Math.abs(y - fromY)) > reach || map.grid.blocksMove(x, y)) continue;
      const cost = at.cost + map.grid.moveCost(x, y);
      if (cost >= (costs.get(key(x, y)) ?? Number.POSITIVE_INFINITY)) continue;
      costs.set(key(x, y), cost);
      open.push({ x, y, cost });
    }
    open.sort((a, b) => a.cost - b.cost);
  }
  return costs;
}

// The run above is one roll of the dice. This is every walk a villager can choose.
scenario("no way between two tiles of a villager's ground is shortest by the road, a lane or a doorstep", async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const road = await botOnRoad(world);
  for (const village of VILLAGES) {
    const { door } = office(village);
    const roadY = signs(village)[0]?.at[1] as number;
    const homes = villagers(village);
    expect(homes.length, village).toBeGreaterThanOrEqual(2);
    expect(homes.length, village).toBeLessThanOrEqual(4);
    // Off the road and its verge, a runner's narrow ways are the hill path and the straight way to the door.
    const kept = new Set([...HILL_PATH, door, [door[0], door[1] + 1], [door[0], door[1] - 1]].map(([x, y]) => key(x as number, y as number)));
    for (const [homeX, homeY] of homes) {
      const ground: Point[] = [];
      for (let y = homeY - WANDER; y <= homeY + WANDER; y++)
        for (let x = homeX - WANDER; x <= homeX + WANDER; x++) if (!road.grid.blocksMove(x, y)) ground.push([x, y]);
      expect(ground).toContainEqual([homeX, homeY]);
      for (const [x, y] of ground) {
        expect(ROAD_TILES.has(key(x, y)) || kept.has(key(x, y)), `${village}: ${x},${y}`).toBe(false);
        const wayToOffice = x === door[0] && (y - roadY) * (y - door[1]) <= 0;
        expect(wayToOffice, `${village}: ${x},${y} is on the way to the office`).toBe(false);
      }
      const costs = new Map(ground.map((tile) => [tile, costsFrom(road, tile, 12)]));
      for (const from of ground) {
        const there = costs.get(from) as Map<string, number>;
        for (const to of ground) {
          const direct = there.get(key(...to));
          expect(direct, `${village}: ${from} to ${to}`).toBeDefined();
          const back = costs.get(to) as Map<string, number>;
          const into = road.grid.moveCost(...to);
          for (const [tile, cost] of there) {
            if (!ROAD_TILES.has(tile) && !kept.has(tile)) continue;
            // `back` was reckoned from `to`, so it counts entering the tile where the way on counts entering `to`.
            const [x, y] = tile.split(',').map(Number) as [number, number];
            const via = cost + (back.get(tile) ?? Number.POSITIVE_INFINITY) - road.grid.moveCost(x, y) + into;
            if (via <= (direct as number)) expect.fail(`${village}: ${from} to ${to} may go by ${tile}`);
          }
        }
      }
    }
  }
}, 60_000);
