import { fileURLToPath } from 'node:url';
import type { MapInstance } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { office, PATH, type Point } from '../map-scripts/post_road.ts';
import type {} from '../modules/roadworks/shared.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const ROAD = 'night-mail:post_road';

const roadTile = (n: number): Point => PATH[n] as Point;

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

scenario('the road runs unbroken, three tiles wide, from road tile 0 to 1,200', async (t) => {
  const world = await t.startGame(game);
  const { road } = await botOnRoad(world, roadTile(0));
  expect(road.map.meta.properties['road']).toEqual({ path: PATH });
  expect(PATH).toHaveLength(1201);
  expect(new Set(PATH.map(String)).size).toBe(1201);
  PATH.forEach(([x, y], n) => {
    const [px, py] = PATH[n - 1] ?? [x - 1, y];
    expect(Math.abs(x - px) + Math.abs(y - py), `step to road tile ${n}`).toBe(1);
    for (let j = y - 1; j <= y + 1; j++)
      for (let i = x - 1; i <= x + 1; i++) {
        expect(road.grid.blocksMove(i, j), `(${i}, ${j}) at road tile ${n}`).toBe(false);
        expect(road.grid.moveCost(i, j), `(${i}, ${j}) at road tile ${n}`).toBe(0.75);
      }
  });
});

scenario('a player walks the whole road', async (t) => {
  const world = await t.startGame(game);
  const { bot } = await botOnRoad(world, roadTile(0));
  for (let n = 50; n <= 1200; n += 50) expect(await bot.moveTo(...roadTile(n)), `road tile ${n}`).toEqual({ ok: true });
});

scenario('each office is reachable from its village and back', async (t) => {
  const world = await t.startGame(game);
  const { bot, put } = await botOnRoad(world, roadTile(0));
  for (const [village, at, away] of [
    ['mossford', 330, 14],
    ['nettlecombe', 730, 22],
    ['hobbs_end', 1130, 10],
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
  const world = await t.startGame(game);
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

scenario('R2: ten tiles take 1.5 s on road, 2 s on grass, 3 s on plough and 4 s in a ford', async (t) => {
  const world = await t.startGame(game);
  const { bot, put, road } = await botOnRoad(world, roadTile(0));
  const [bridgeX, bridgeY] = roadTile(560);
  const [villageX, villageY] = roadTile(730);
  for (const [ground, cost, from, step, seconds] of [
    ['road', 0.75, roadTile(10), [1, 0], 1.5],
    ['bridge and road', 0.75, [bridgeX, bridgeY], [1, 0], 1.5],
    ['grass', 1, [10, 28], [1, 0], 2],
    ['plough', 1.5, [villageX - 5, villageY + 10], [1, 0], 3],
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

scenario('fields cut corners but never skip a loop of the road', async (t) => {
  const world = await t.startGame(game);
  const { road } = await botOnRoad(world, roadTile(0));
  let most = 0;
  for (let from = 0; from < 1200; from += 20) {
    const times = walkingTimes(road, roadTile(from));
    // Every loop is shorter than 300 road tiles. Over a longer run the corners add up.
    for (let to = from + 1; to <= Math.min(1200, from + 300); to++) {
      const [x, y] = roadTile(to);
      most = Math.max(most, (to - from) * 150 - (times[y * road.grid.width + x] as number));
    }
  }
  // Going straight over between two stretches of road would save more than 10 seconds.
  expect(most).toBeLessThanOrEqual(8000);
});
