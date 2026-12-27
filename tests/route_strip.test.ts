import { fileURLToPath } from 'node:url';
import type { EntityId } from '@flagstone-engine/schema';
import type { MapInstance } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect, test } from 'vitest';
import { ARRIVAL, BRANCHES, office, PATH, type Point, tollBar } from '../map-scripts/post_road.ts';
import { YARD_START } from '../map-scripts/yard.ts';
import { calls } from '../modules/calls/client.ts';
import type {} from '../modules/calls/shared.ts';
import { crewLabels } from '../modules/calls/crew_labels.ts';
import { spread } from '../modules/calls/strip_view.ts';
import { coach } from '../modules/coach/client.ts';
import { roadworks } from '../modules/roadworks/client.ts';
import { run } from '../modules/run/client.ts';
import { browserOf } from '../modules/shared/test_client.ts';
import { copyOf, crewOf, sharedRoad } from '../modules/shared/test_road.ts';
import { beside } from './crew_plan.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const ROAD = 'night-mail:post_road';
type Bot = Awaited<ReturnType<TestWorld['bot']>>;

async function put(world: TestWorld, bot: Bot, [x, y]: Point, map = ROAD): Promise<void> {
  expect(world.command(`teleport ${bot.name} ${x} ${y} 0 ${map}`)).toMatchObject({ ok: true });
  await bot.waitFor(() => bot.mapId() === map && bot.self().x === x && bot.self().y === y);
}

/** What a bot's player sees on their strip, by the game's own browser code. */
function stripOf(world: TestWorld, bot: Bot) {
  const { client, catchUp } = browserOf(world, bot, [coach, run, roadworks, calls].map((part) => [part, {}]));
  return () => {
    catchUp();
    return client.use('calls').strip();
  };
}

scenario("R24: the coach's marker stands still between two horn calls, and moves on the second", async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const alice = await world.bot('alice', { history: 40_000 });
  await put(world, alice, beside(400));
  const strip = stripOf(world, alice);
  const road = world.instance(ROAD) as MapInstance;
  const driver = world.server.modules.use('coach');
  await world.advance({ ticks: 1 });
  expect(strip()?.coach).toBeNull();

  driver.startOnRoad(road, 300);
  await world.advance({ ticks: 2 });
  expect(strip()?.coach).toBe(0);
  // 8 seconds to the next call. The coach walks on, and the marker does not.
  for (let tick = 2; tick < 158; tick++) {
    await world.advance({ ticks: 1 });
    expect(strip()?.coach, `tick ${tick}`).toBe(0);
  }
  expect(driver.status(road)?.tile).toBe(26);
  await world.advance({ ticks: 4 });
  expect(strip()?.coach).toBe(26);
  await world.advance({ seconds: 7 });
  expect(driver.status(road)?.tile).toBeGreaterThan(45);
  expect(strip()?.coach).toBe(26);
});

scenario("a gate's mark changes when it is rung, when it opens and when it closes, for a player far away", async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const [alice, bob] = [await world.bot('alice'), await world.bot('bob', { history: 40_000 })];
  // Nettle Bar: no coach comes near in this time, because Hartle Bar stops it.
  const { bell } = tollBar('nettle_bar');
  await put(world, alice, [bell[0] - 1, bell[1]]);
  await put(world, bob, beside(2300));
  const strip = stripOf(world, bob);
  const states = () => strip()?.bars.map((bar) => bar.state);
  await world.advance({ ticks: 1 });
  expect(strip()?.bars.map((bar) => [bar.name, bar.roadTile])).toEqual([
    ['Hartle Bar', 150],
    ['Nettle Bar', 650],
    ['Half-Way Bar', 1200],
    ['Crowle Bar', 1700],
    ['Quay Bar', 2320],
  ]);
  expect(states()).toEqual(['closed', 'closed', 'closed', 'closed', 'closed']);
  expect(await alice.intent('roadworks:action', {})).toEqual({ ok: true });
  await world.advance({ ticks: 1 });
  expect(states()).toEqual(['closed', 'waking', 'closed', 'closed', 'closed']);
  await world.advance({ seconds: 8 });
  expect(states()).toEqual(['closed', 'open', 'closed', 'closed', 'closed']);
  await world.advance({ seconds: 45 });
  expect(states()).toEqual(['closed', 'closed', 'closed', 'closed', 'closed']);
});

scenario('the strip has the villages, forks and bridges, and is there on the road only', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const alice = await world.bot('alice');
  const strip = stripOf(world, alice);
  await world.advance({ ticks: 1 });
  expect(strip()).toBeUndefined();
  await put(world, alice, ARRIVAL);
  await world.advance({ ticks: 1 });
  expect(strip()).toMatchObject({
    length: 2400,
    villages: [
      { name: 'Mossford', near: 300, far: 360 },
      { name: 'Nettlecombe', near: 700, far: 760 },
      { name: "Hobb's End", near: 1100, far: 1160 },
      { name: 'Crowle', near: 1500, far: 1560 },
      { name: 'Thrush Hill', near: 1800, far: 1860 },
      { name: 'Dunmere', near: 2200, far: 2260 },
    ],
    washouts: [],
    forks: [
      { name: "Hobb's Fork", from: 860, to: 1040 },
      { name: 'Gallows Corner', from: 1950, to: 2100 },
    ],
    bridges: [
      { roadTile: 560, otherWay: false },
      { roadTile: 960, otherWay: true },
      { roadTile: 2150, otherWay: false },
    ],
  });
  await put(world, alice, YARD_START, 'night-mail:yard');
  await world.advance({ ticks: 1 });
  expect(strip()).toBeUndefined();
});

scenario('every member of the crew has a dot at the road tile nearest to them, wherever they are, and no stranger has', async (t) => {
  const world = await t.startGame(game);
  const [alice, bob] = (await crewOf(world, 'alice', 'bob')) as [Bot, Bot];
  const stranger = await world.bot('stranger');
  for (const [i, bot] of [alice, bob, stranger].entries()) await put(world, bot, [ARRIVAL[0] + i, ARRIVAL[1]]);
  const strip = stripOf(world, alice);
  const dots = () => strip()?.crew.map((c) => [c.name, c.roadTile, c.otherWay, c.self, c.seat]);
  await world.advance({ ticks: 10 });
  expect(dots()).toEqual([
    ['alice', 0, false, true, 0],
    ['bob', 1, false, false, 1],
  ]);
  // Bob at the counter in Crowle, on the hill: the road is nearest where the hill path leaves it. Then on the Low Road.
  const { counter, door } = office('crowle');
  await put(world, bob, [door[0], (door[1] + counter[1]) / 2]);
  await world.advance({ ticks: 10 });
  expect(dots()?.[1]).toEqual(['bob', 1440, false, false, 1]);
  await put(world, bob, BRANCHES.low_road.path[70] as Point);
  await world.advance({ ticks: 10 });
  expect(dots()?.[1]).toEqual(['bob', 930, true, false, 1]);

  // Whoever logs out has no dot until they are back, and keeps their colour.
  const road = copyOf(world, alice);
  alice.close();
  await world.advance({ ticks: 30 });
  const bobs = stripOf(world, bob);
  expect(bobs()?.crew.map((c) => [c.name, c.self, c.seat])).toEqual([['bob', true, 1]]);
  const back = await world.bot('alice');
  await world.advance({ ticks: 12 });
  expect(copyOf(world, back)).toBe(road);
  expect(bobs()?.crew.map((c) => [c.name, c.seat]).sort()).toEqual([['alice', 0], ['bob', 1]]);
  expect(stripOf(world, back)()?.crew.find((c) => c.self)?.entity).toBe(back.self().id as EntityId);
});

test('dots that would lie on each other are spread about their middle, in the order of the road', () => {
  expect(spread([100, 200], 10)).toEqual([100, 200]);
  expect(spread([100, 100, 100], 10)).toEqual([90, 100, 110]);
  expect(spread([104, 100], 10)).toEqual([107, 97]);
  // Spreading two reaches a third.
  expect(spread([100, 100, 112], 10)).toEqual([94, 104, 114]);
  expect(spread([], 10)).toEqual([]);
});

test('dots near an end of the strip are spread within it', () => {
  expect(spread([2, 2, 2], 10, 0, 100)).toEqual([5, 15, 25]);
  expect(spread([99, 100], 10, 0, 100)).toEqual([85, 95]);
  // The one with a bag takes more room on its right.
  expect(spread([50, 50, 50], [{ left: 5, right: 5 }, { left: 5, right: 11 }, { left: 5, right: 5 }])).toEqual([38, 48, 64]);
  expect(spread([50], 10, 0, 100)).toEqual([50]);
});

scenario('two of a crew with the same initial have two different labels on the strip, and one letter again when alone with it', async (t) => {
  const world = await t.startGame(game);
  const [wilhelmina, wren, robin] = (await crewOf(world, 'Wilhelmina', 'Wren', 'Robin')) as [Bot, Bot, Bot];
  for (const [i, bot] of [wilhelmina, wren, robin].entries()) await put(world, bot, [ARRIVAL[0] + i, ARRIVAL[1]]);
  await world.advance({ ticks: 10 });
  const labels = () => stripOf(world, robin)()?.crew.map((c) => [c.name, c.label]);
  expect(labels()).toEqual([
    ['Wilhelmina', 'Wi'],
    ['Wren', 'Wr'],
    ['Robin', 'R'],
  ]);
  wilhelmina.close();
  await world.advance({ ticks: 30 });
  expect(labels()).toEqual([
    ['Wren', 'W'],
    ['Robin', 'R'],
  ]);
});

test('no two of a crew have the same label, however alike their names are', () => {
  expect(crewLabels(['alice', 'bob'])).toEqual(['A', 'B']);
  expect(crewLabels(['Alice', 'alina', 'Arthur'])).toEqual(['Ac', 'An', 'Ar']);
  expect(crewLabels(['player_1', 'player_2'])).toEqual(['P1', 'P2']);
  expect(crewLabels(['Wren', 'Wrenna'])).toEqual(['Wr', 'Wn']);
  expect(crewLabels(['W', 'Wren'])).toEqual(['W1', 'Wr']);
  for (const crew of [['aa', 'aaa', 'aaaa', 'a', 'a_a'], ['_', '__', '___'], ['ab', 'abc', 'acb', 'abcb', 'acbc']]) {
    const labels = crewLabels(crew);
    expect(new Set(labels).size, labels.join()).toBe(crew.length);
    expect(Math.max(...labels.map((l) => l.length))).toBeLessThanOrEqual(2);
  }
});
