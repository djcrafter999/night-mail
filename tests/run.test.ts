import { fileURLToPath } from 'node:url';
import { GroundItem } from '@flagstone-engine/inventory/shared';
import type { EntityId } from '@flagstone-engine/schema';
import { type MapInstance, Position } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { office, PATH, type Point } from '../map-scripts/post_road.ts';
import type {} from '../modules/coach/shared.ts';
import type {} from '../modules/roadworks/shared.ts';
import type {} from '../modules/run/shared.ts';
import { sharedRoad } from '../modules/shared/test_road.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const ROAD = 'night-mail:post_road';
/** 30 seconds of 50 ms ticks. */
const HEAD_START = 600;
type Bot = Awaited<ReturnType<TestWorld['bot']>>;

const tile = (n: number): Point => PATH[n] as Point;
const eventsOf = (bot: Bot, name: string): unknown[] => bot.events().flatMap((e) => (e.name === name ? [e.data] : []));

function setUp(world: TestWorld) {
  const road = world.instance(ROAD) as MapInstance;
  const coach = world.server.modules.use('coach');
  const roadworks = world.server.modules.use('roadworks');
  const inventory = world.server.modules.use('inventory');
  return {
    road,
    coach,
    clearRoad: () => {
      for (const gate of roadworks.gates(road)) roadworks.clear(road, gate.tiles);
      for (const { entity } of roadworks.branches(road)) roadworks.clearBranch(road, entity);
    },
    give: (bot: Bot, item: string) => expect(inventory.give(bot.self().id as EntityId, item)).toBe(0),
    put: async (bot: Bot, [x, y]: Point): Promise<void> => {
      expect(world.command(`teleport ${bot.name} ${x} ${y} 0 ${ROAD}`)).toMatchObject({ ok: true });
      await bot.waitFor(() => bot.mapId() === ROAD && bot.self().x === x && bot.self().y === y);
    },
    bodyAt: async (n: number): Promise<void> => {
      while ((coach.status(road)?.tile ?? 0) - 2 < n && coach.status(road)?.state === 'moving') await world.advance({ ticks: 1 });
      expect(coach.status(road)?.tile).toBe(n + 2);
    },
    toTheEnd: async (): Promise<void> => {
      while (coach.status(road)?.state === 'moving') await world.advance({ ticks: 1 });
      await world.advance({ ticks: 1 });
    },
  };
}

/** The tick the coach is to leave on, as a player is told. */
const leavesOn = (bot: Bot): number => (eventsOf(bot, 'run:coachLeaves')[0] as { atMs: number }).atMs / 50;

scenario('R3: the coach leaves road tile 0 exactly 30 seconds after the first player arrives', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { road, coach, put } = setUp(world);
  const alice = await world.bot('alice');
  const bob = await world.bot('bob');
  const [x, y] = tile(0);
  await world.advance({ seconds: 40 });
  // Nobody has come to the road yet.
  expect(coach.status(road)).toBeUndefined();

  const before = world.tick;
  await put(alice, [x + 4, y + 2]);
  const leaves = leavesOn(alice);
  // Her arrival was within the few ticks the teleport took.
  expect(leaves - HEAD_START).toBeGreaterThanOrEqual(before);
  expect(leaves - HEAD_START).toBeLessThanOrEqual(world.tick);

  // A second player changes nothing, and is told the same time.
  await world.advance({ seconds: 10 });
  await put(bob, [x + 5, y + 2]);
  expect(leavesOn(bob)).toBe(leaves);

  await world.advance({ ticks: leaves - 1 - world.tick });
  expect(coach.status(road)).toBeUndefined();
  await world.advance({ ticks: 1 });
  expect(world.tick).toBe(leaves);
  expect(coach.status(road)).toMatchObject({ tile: 0, state: 'moving' });
  // 300 ms a tile: on road tile 1 after 6 ticks and not before, so it did leave on that tick.
  await world.advance({ ticks: 5 });
  expect(coach.status(road)?.tile).toBe(0);
  await world.advance({ ticks: 1 });
  expect(coach.status(road)?.tile).toBe(1);
});

scenario('R3: players standing where the coach appears are moved to the verge, and it leaves on time', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { road, coach, put } = setUp(world);
  const [x, y] = tile(0);
  const bots = [await world.bot('alice'), await world.bot('bob'), await world.bot('carol')];
  for (const [i, bot] of bots.entries()) await put(bot, [x - i, y]);
  const leaves = leavesOn(bots[0] as Bot);
  await world.advance({ ticks: leaves + 6 - world.tick });
  expect(coach.status(road)).toMatchObject({ tile: 1, state: 'moving' });
  const places = bots.map((bot) => road.entities.get(bot.self().id as EntityId, Position));
  for (const at of places) expect(Math.abs((at?.y ?? y) - y)).toBeGreaterThanOrEqual(1);
  expect(new Set(places.map((at) => `${at?.x},${at?.y}`)).size).toBe(3);
});

scenario('R3: a coach that is already on the road is left alone', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { road, coach, put } = setUp(world);
  const alice = await world.bot('alice');
  await put(alice, [tile(20)[0], tile(20)[1] + 2]);
  await world.advance({ seconds: 10 });
  const { entities } = coach.startOnRoad(road, 300);
  await world.advance({ seconds: 25 });
  expect(coach.status(road)?.entities).toEqual(entities);
  expect(coach.status(road)?.tile).toBeGreaterThan(80);
});

scenario('R4, R19: a run stopped at Hartle Bar with nothing done scores 0 and says where, once', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { put, road, coach } = setUp(world);
  const alice = await world.bot('alice');
  const bob = await world.bot('bob');
  await put(alice, [tile(0)[0] + 4, tile(0)[1] + 2]);
  await put(bob, [tile(148)[0] + 3, tile(148)[1]]);
  // 30 seconds, and 149 tiles at 300 ms are 44.7 more.
  await world.advance({ seconds: 74 });
  expect(eventsOf(alice, 'run:ended')).toEqual([]);
  await world.advance({ seconds: 10 });
  expect(coach.status(road)?.state).toBe('stopped');
  // Everyone on the road hears of it, near or far.
  for (const bot of [alice, bob])
    expect(eventsOf(bot, 'run:ended')).toEqual([
      { aboard: 0, delivered: 0, cleanSwaps: 0, lost: 0, score: 0, best: 170, stoppedAt: 'Hartle Bar' },
    ]);
});

scenario('R19: the end message counts 10 for each bag aboard or delivered, 5 for a clean swap and 20 for the quay, and 5 off for each lost', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { road, coach, clearRoad, give, put, bodyAt, toTheEnd } = setUp(world);
  clearRoad();
  const alice = await world.bot('alice');
  const bob = await world.bot('bob');
  const act = (bot: Bot) => bot.intent('roadworks:action', {});
  const [x, y] = tile(30);
  await put(alice, [x, y + 1]);
  give(alice, 'night-mail:bag_up');
  await world.advance({ ticks: leavesOn(alice) - world.tick });
  await bodyAt(30);
  expect(await act(alice)).toEqual({ ok: true });

  // A clean swap in Mossford, and its bag delivered.
  const [mx, my] = tile(330);
  await put(bob, [mx, my - 1]);
  give(bob, 'night-mail:bag_up');
  await bodyAt(330);
  expect(await act(bob)).toEqual({ ok: true });
  const { door } = office('mossford');
  expect(await bob.moveTo(door[0], door[1])).toEqual({ ok: true });

  await toTheEnd();
  expect(coach.status(road)).toMatchObject({ tile: 2400, state: 'arrived' });
  // Nobody took the four flung bags between Mossford and Dunmere from the verge, so they disappeared: 5 off each.
  expect(eventsOf(alice, 'run:ended')).toEqual([{ aboard: 2, delivered: 1, cleanSwaps: 1, lost: 4, score: 35, best: 170 }]);
});

scenario('R19: a run with one bag left to disappear and no other points scores 0, and a bag picked up again is not lost', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { road, give, put } = setUp(world);
  const run = world.server.modules.use('run');
  const alice = await world.bot('alice');
  const [x, y] = tile(100);
  // Out of the coach's way: if she stopped it, the run would be over and nothing more would count.
  await put(alice, [x + 3, y + 2]);
  give(alice, 'night-mail:bag_up');
  await world.advance({ ticks: leavesOn(alice) - world.tick });
  // Dropped and picked up: nothing lost.
  expect(await alice.intent('inventory:drop', { bag: 0 })).toEqual({ ok: true });
  const [dropped] = road.entities.with(GroundItem);
  expect(await alice.intent('inventory:pickUp', { entity: dropped })).toEqual({ ok: true });
  await world.advance({ ticks: 40 });
  expect(run.score(road)).toMatchObject({ lost: 0 });

  // Hartle Bar would stop the coach before the 90 seconds are over.
  for (const gate of world.server.modules.use('roadworks').gates(road).slice(0, 1))
    world.server.modules.use('roadworks').clear(road, gate.tiles);
  expect(await alice.intent('inventory:drop', { bag: 0 })).toEqual({ ok: true });
  await world.advance({ seconds: 88 });
  expect(run.score(road)).toMatchObject({ lost: 0 });
  await world.advance({ seconds: 3 });
  expect(run.score(road)).toMatchObject({ lost: 1, score: 0 });
  // A branch at 480 ends the run.
  while (world.server.modules.use('coach').status(road)?.state === 'moving') await world.advance({ ticks: 1 });
  await world.advance({ ticks: 1 });
  expect(eventsOf(alice, 'run:ended')).toMatchObject([{ aboard: 0, delivered: 0, cleanSwaps: 0, score: 0 }]);
});

scenario('a new coach on the same road is a new run, with its own result', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { road, coach, put, toTheEnd } = setUp(world);
  const alice = await world.bot('alice');
  await put(alice, [tile(0)[0] + 4, tile(0)[1] + 2]);
  coach.startOnRoad(road, 100);
  await toTheEnd();
  coach.startOnRoad(road, 100);
  await toTheEnd();
  expect(eventsOf(alice, 'run:ended')).toHaveLength(2);
});
