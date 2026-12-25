import { fileURLToPath } from 'node:url';
import type { MapInstance } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { BRANCHES, HILL_PATH, office, PATH, type Point } from '../map-scripts/post_road.ts';
import type {} from '../modules/roadworks/shared.ts';
import { sharedRoad } from '../modules/shared/test_road.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const ROAD = 'night-mail:post_road';

const roadTile = (n: number): Point => PATH[n] as Point;

/** The whole road by one way at a fork: the coach's path with that stretch put in its place. */
const by = ({ from, path }: (typeof BRANCHES)[keyof typeof BRANCHES]): Point[] => [
  ...PATH.slice(0, from),
  ...path,
  ...PATH.slice(from + path.length),
];
const ROUTES: readonly (readonly [string, readonly Point[]])[] = [
  ['the High Road and the Old Road', PATH],
  ['the Low Road', by(BRANCHES.low_road)],
  ['the New Cut', by(BRANCHES.new_cut)],
];

/** A bot standing on the road map at `at`, and the map, with every toll gate and branch out of the way. */
async function botOnRoad(world: TestWorld, at: Point) {
  const bot = await world.bot('alice');
  const put = async ([x, y]: Point): Promise<void> => {
    expect(world.command(`teleport alice ${x} ${y} 0 ${ROAD}`)).toMatchObject({ ok: true });
    await bot.waitFor(() => bot.mapId() === ROAD && bot.self().x === x && bot.self().y === y);
  };
  await put(at);
  const road = world.instance(ROAD) as MapInstance;
  const roadworks = world.server.modules.use('roadworks');
  for (const { tiles } of roadworks.gates(road)) roadworks.clear(road, tiles);
  for (const { entity } of roadworks.branches(road)) roadworks.clearBranch(road, entity);
  return { bot, put, road };
}

/** The least time to walk from `from` to every tile, in milliseconds at 200 ms a normal tile. */
function walkingTimes(road: MapInstance, from: Point): Float64Array {
  const { grid } = road;
  const { width, height } = grid;
  const times = new Float64Array(width * height).fill(Number.POSITIVE_INFINITY);
  // Every step takes 150, 200, 300 or 400 ms, so 50 ms buckets visit tiles in order of time.
  const buckets: number[][] = [[from[1] * width + from[0]]];
  times[from[1] * width + from[0]] = 0;
  for (let b = 0; b < buckets.length; b++)
    for (const cell of buckets[b] ?? []) {
      if (times[cell] !== b * 50) continue;
      const x = cell % width;
      const y = (cell - x) / width;
      for (const [i, j] of [
        [x + 1, y],
        [x - 1, y],
        [x, y + 1],
        [x, y - 1],
      ] as const) {
        if (grid.blocksMove(i, j)) continue;
        const time = b * 50 + grid.moveCost(i, j) * 200;
        const next = j * width + i;
        if (time >= (times[next] as number)) continue;
        times[next] = time;
        const bucket = time / 50;
        (buckets[bucket] ??= []).push(next);
      }
    }
  return times;
}

scenario('the road runs unbroken, three tiles wide, from road tile 0 to 2,400 by either way at each fork', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { road } = await botOnRoad(world, roadTile(0));
  expect(road.map.meta.properties['road']).toEqual({ path: PATH });
  for (const [route, path] of ROUTES) {
    expect(path, route).toHaveLength(2401);
    expect(new Set(path.map(String)).size, route).toBe(2401);
    path.forEach(([x, y], n) => {
      const [px, py] = path[n - 1] ?? [x - 1, y];
      expect(Math.abs(x - px) + Math.abs(y - py), `step to road tile ${n} by ${route}`).toBe(1);
      for (let j = y - 1; j <= y + 1; j++)
        for (let i = x - 1; i <= x + 1; i++) {
          expect(road.grid.blocksMove(i, j), `(${i}, ${j}) at road tile ${n} by ${route}`).toBe(false);
          expect(road.grid.moveCost(i, j), `(${i}, ${j}) at road tile ${n} by ${route}`).toBe(0.75);
        }
    });
  }
});

scenario('a player walks the whole road', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { bot } = await botOnRoad(world, roadTile(0));
  for (let n = 50; n <= 2400; n += 50) expect(await bot.moveTo(...roadTile(n)), `road tile ${n}`).toEqual({ ok: true });
});

scenario('a player walks the Low Road and the New Cut', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { bot, put } = await botOnRoad(world, roadTile(0));
  for (const { path } of Object.values(BRANCHES)) {
    await put(path[0] as Point);
    for (let i = 10; i < path.length; i += 10) expect(await bot.moveTo(...(path[i] as Point))).toEqual({ ok: true });
    expect([bot.self().x, bot.self().y]).toEqual(path[path.length - 1]);
  }
});

scenario('each office is reachable from its village and back', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { bot, put } = await botOnRoad(world, roadTile(0));
  for (const [village, at, away] of [
    ['mossford', 330, 14],
    ['nettlecombe', 730, 22],
    ['hobbs_end', 1130, 10],
    ['crowle', 1530, 26],
    ['thrush_hill', 1830, 18],
    ['dunmere', 2230, 30],
  ] as const) {
    const { door, counter, postmaster } = office(village);
    const [x, y] = roadTile(at);
    expect([door[0], Math.abs(door[1] - y)], village).toEqual([x, away]);
    await put([x, y]);
    // The tile between the door and the counter, where a bag is taken.
    expect(await bot.moveTo(x, (door[1] + counter[1]) / 2), village).toEqual({ ok: true });
    // Round the end of the counter, right up to the postmaster, who stands on the tile behind it.
    expect(await bot.moveTo(postmaster[0] + 1, postmaster[1]), village).toEqual({ ok: true });
    expect(await bot.step('west'), village).toEqual({ ok: false, code: 'occupied' });
    expect(await bot.moveTo(x, y), village).toEqual({ ok: true });
  }
});

scenario('the lane to Nettlecombe office is 34 tiles', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { bot } = await botOnRoad(world, roadTile(742));
  const { door } = office('nettlecombe');
  const [x, y] = roadTile(742);
  const front = door[1] - 1;
  const start = world.tick;
  for (const to of [[x, front], [door[0], front], door] satisfies Point[]) expect(await bot.moveTo(...to)).toEqual({ ok: true });
  expect(Math.abs(x - door[0]) + Math.abs(y - door[1])).toBe(34);
  // One road tile at 150 ms, 33 at 200 ms, and up to a tick to start each of the three walks.
  expect(world.tick - start).toBeGreaterThanOrEqual(135);
  expect(world.tick - start).toBeLessThanOrEqual(141);
});

scenario("the hill path is 70 tiles of normal ground, past Crowle's office door, and saves 10 seconds on the road", async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { bot, put, road } = await botOnRoad(world, roadTile(0));
  expect(HILL_PATH).toHaveLength(71);
  expect([HILL_PATH[0], HILL_PATH[70]]).toEqual([roadTile(1440), roadTile(1600)]);
  const { door } = office('crowle');
  expect(HILL_PATH).toContainEqual([door[0], door[1] + 1]);
  // The road and its verge are three tiles at each end.
  for (const [x, y] of HILL_PATH.slice(2, -2)) expect(road.grid.moveCost(x, y), `(${x}, ${y})`).toBe(1);
  await put(roadTile(1440));
  const start = world.tick;
  for (const n of [11, 25, 40, 55, 70]) expect(await bot.moveTo(...(HILL_PATH[n] as Point))).toEqual({ ok: true });
  // 14 seconds against the road's 24, a little less for the road at each end, and up to a tick to start each walk.
  expect(world.tick - start).toBeGreaterThanOrEqual(276);
  expect(world.tick - start).toBeLessThanOrEqual(285);
});

scenario('R2: ten tiles take 1.5 s on road, 2 s on grass, 3 s on plough and marsh and 4 s in a ford', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { bot, put, road } = await botOnRoad(world, roadTile(0));
  const [bridgeX, bridgeY] = roadTile(560);
  const [villageX, villageY] = roadTile(730);
  const [marshX, marshY] = roadTile(2230);
  for (const [ground, cost, from, step, seconds] of [
    ['road', 0.75, roadTile(10), [1, 0], 1.5],
    ['bridge and road', 0.75, [bridgeX, bridgeY], [1, 0], 1.5],
    ['grass', 1, [10, 28], [1, 0], 2],
    ['plough', 1.5, [villageX - 5, villageY + 10], [1, 0], 3],
    ['marsh', 1.5, [marshX - 14, marshY - 6], [1, 0], 3],
    ['causeway', 1, [marshX, marshY - 4], [0, -1], 2],
    ['ford', 2, [bridgeX + 2, bridgeY - 2], [0, -1], 4],
  ] as const) {
    const [x, y] = from;
    const [dx, dy] = step;
    for (let i = 0; i <= 10; i++) expect(road.grid.moveCost(x + dx * i, y + dy * i), `${ground}, tile ${i}`).toBe(cost);
    await put([x, y]);
    const start = world.tick;
    expect(await bot.moveTo(x + dx * 10, y + dy * 10), ground).toEqual({ ok: true });
    // 50 ms a tick; the request itself takes one.
    expect(world.tick - start - 1, ground).toBe(seconds * 20);
  }
});

/** What the best way over the fields saves on any stretch of a route of up to `longest` road tiles, in milliseconds. */
function mostSaved(road: MapInstance, route: readonly Point[], first: number, last: number, longest = 300): number {
  let most = 0;
  for (let from = first; from < last; from += 20) {
    const times = walkingTimes(road, route[from] as Point);
    for (let to = from + 1; to <= Math.min(last, from + longest); to++) {
      const [x, y] = route[to] as Point;
      most = Math.max(most, (to - from) * 150 - (times[y * road.grid.width + x] as number));
    }
  }
  return most;
}

// Longer than any one loop there. Over a longer run the corners add up.
for (const [stretch, route, first, last, longest] of [
  ['road tiles 0 to 1,200', PATH, 0, 1200, 300],
  ['road tiles 1,000 to 1,440', PATH, 1000, 1440, 300],
  ['road tiles 1,600 to 2,400', PATH, 1600, 2400, 250],
  ['the Low Road', by(BRANCHES.low_road), 700, 1200, 300],
  ['the New Cut', by(BRANCHES.new_cut), 1800, 2260, 250],
] as const)
  scenario(`fields cut corners but never skip a loop of the road: ${stretch}`, async (t) => {
    const world = await sharedRoad(t.startGame(game));
    const { road } = await botOnRoad(world, roadTile(0));
    // Going straight over between two stretches of road would save more than 10 seconds.
    expect(mostSaved(road, route, first, last, longest)).toBeLessThanOrEqual(8000);
  });

scenario('the hill path is the only way to cut off the Crowle loop', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { road } = await botOnRoad(world, roadTile(0));
  const best = mostSaved(road, PATH, 1200, 1900);
  expect(best).toBeGreaterThanOrEqual(10_000);
  // With it, a stretch saves what the path does and a corner or two.
  expect(best).toBeLessThanOrEqual(14_000);
  world.server.modules.use('roadworks').block(road, HILL_PATH.slice(5, -5).map(([x, y]) => ({ x, y, floor: 0 })));
  expect(mostSaved(road, PATH, 1200, 1900)).toBeLessThanOrEqual(8000);
});

scenario('no field leads from one stretch of road to another hundreds of tiles further on', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { road } = await botOnRoad(world, roadTile(0));
  world.server.modules.use('roadworks').block(road, HILL_PATH.slice(5, -5).map(([x, y]) => ({ x, y, floor: 0 })));
  // 600 road tiles take 90 seconds. All the corners on the way save less than 15 of them.
  expect(mostSaved(road, PATH, 0, 2400, 600)).toBeLessThanOrEqual(15_000);
});
