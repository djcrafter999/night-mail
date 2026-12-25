import { fileURLToPath } from 'node:url';
import type { EntityId, z } from '@flagstone-engine/schema';
import { openProject } from '@flagstone-engine/server';
import { Position } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { PATH, type Point } from '../map-scripts/post_road.ts';
import { YARD_PLACES } from '../map-scripts/yard.ts';
import type {} from '../modules/coach/shared.ts';
import type {} from '../modules/roadworks/shared.ts';
import type { NightCard } from '../modules/run/night_card.ts';
import { type CrewsBoardOpened, Progress } from '../modules/run/shared.ts';
import { copyOf, crewOf } from '../modules/shared/test_road.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const YARD = 'night-mail:yard';
const ROAD = 'night-mail:post_road';
const NIGHT_1 = 'night-mail:night_1';
const VILLAGES = ['mossford', 'nettlecombe', 'hobbs_end', 'crowle', 'thrush_hill', 'dunmere'];
const [BOARD_X, BOARD_Y] = YARD_PLACES.crewsBoard;
type Bot = Awaited<ReturnType<TestWorld['bot']>>;
type Board = z.output<typeof CrewsBoardOpened.schema>['nights'];

async function put(world: TestWorld, bot: Bot, [x, y]: Point, map: string): Promise<void> {
  expect(world.command(`teleport ${bot.name} ${x} ${y} 0 ${map}`)).toMatchObject({ ok: true });
  await bot.waitFor(() => bot.mapId() === map);
}

interface Night {
  readonly crew: readonly Bot[];
  /** How many bags the first of the crew throws aboard or delivers. */
  readonly bags: number;
  /** Quay Bar stays shut, which stops the coach. */
  readonly stopped?: boolean;
}

/** Runs of several crews at the same time, each on its own road with a quick coach. */
async function runNights(world: TestWorld, nights: readonly Night[]): Promise<void> {
  const { modules } = world.server;
  const [coach, roadworks, run, inventory] = [modules.use('coach'), modules.use('roadworks'), modules.use('run'), modules.use('inventory')];
  const [x, y] = PATH[30] as Point;
  for (const { crew } of nights) for (const [i, bot] of crew.entries()) await put(world, bot, [x + i, y + 1], ROAD);
  const runs = nights.map(({ crew, ...night }) => {
    const [runner] = crew as [Bot];
    return { ...night, player: runner.self().id as EntityId, road: copyOf(world, runner) };
  });
  for (const { road, stopped } of runs) {
    const gates = roadworks.gates(road);
    for (const gate of stopped ? gates.slice(0, -1) : gates) roadworks.clear(road, gate.tiles);
    for (const { entity } of roadworks.branches(road)) roadworks.clearBranch(road, entity);
    coach.startOnRoad(road, 100);
  }
  // A bigger crew has more branches on the road once the coach has left.
  await world.advance({ ticks: 2 });
  for (const { road } of runs) for (const { entity } of roadworks.branches(road)) roadworks.clearBranch(road, entity);
  while (runs.some(({ road }) => (coach.status(road)?.tile ?? 0) < 32)) await world.advance({ ticks: 1 });
  for (const { player, bags } of runs) {
    for (let i = 0; i < Math.min(bags, 6); i++) {
      inventory.give(player, 'night-mail:bag_up');
      expect(run.throwAboard(player)).toBe(true);
    }
    for (const village of VILLAGES.slice(0, Math.max(0, bags - 6))) {
      inventory.give(player, `night-mail:bag_${village}`);
      expect(run.deliver(player, village)).toBe('delivered');
    }
  }
  while (runs.some(({ road }) => coach.status(road)?.state === 'moving')) await world.advance({ ticks: 1 });
  await world.advance({ ticks: 1 });
  for (const { road, stopped } of runs) expect(coach.status(road)?.state).toBe(stopped ? 'stopped' : 'arrived');
}

/** Steps up to the board and presses the action key. */
async function readBoard(world: TestWorld, bot: Bot): Promise<Board> {
  await put(world, bot, [BOARD_X, BOARD_Y + 1], YARD);
  await bot.waitFor(() => bot.self().get(Position)?.y === BOARD_Y + 1);
  const opened = () => bot.events().filter((e) => e.name === 'run:crewsBoardOpened');
  const before = opened().length;
  expect(await bot.intent('roadworks:action', {})).toEqual({ ok: true });
  await bot.waitFor(() => opened().length > before);
  const data = opened().at(-1)?.data as z.output<typeof CrewsBoardOpened.schema>;
  expect(data.at).toEqual({ x: BOARD_X, y: BOARD_Y, floor: 0 });
  return data.nights;
}

scenario('R26: after eleven finished runs the board holds the best ten in order, still does after a restart, and never lists practice', async (t) => {
  const world = await t.startGame(game);
  const crews: Night[] = [];
  // Out of order, so that the board has to sort them.
  for (const bags of [4, 9, 0, 7, 10, 2, 5, 1, 8, 3, 6]) crews.push({ crew: await crewOf(world, `lead${bags}`, `mate${bags}`), bags });
  const four = await crewOf(world, 'ann', 'ben', 'cat', 'dan');
  const halted = await crewOf(world, 'eve', 'fay', 'gus');
  const alone = await world.bot('hal');
  await runNights(world, [...crews, { crew: four, bags: 3 }, { crew: halted, bags: 12, stopped: true }, { crew: [alone], bags: 12 }]);
  // The run nobody else could beat was practice.
  expect(world.server.modules.use('run').card(copyOf(world, alone)).name).toBe('Practice Run');

  const board = await readBoard(world, alone);
  // Every night of the night board, and no practice.
  expect(Object.keys(board)).toEqual(expect.arrayContaining([NIGHT_1, 'night-mail:night_2']));
  expect(board).not.toHaveProperty('night-mail:practice');
  expect(board['night-mail:night_2']).toEqual({ small: [], large: [] });
  const small = board[NIGHT_1]?.small ?? [];
  expect(small.map(({ crew }) => crew)).toEqual([10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((bags) => [`lead${bags}`, `mate${bags}`]));
  const scores = small.map(({ score }) => score);
  expect(scores).toEqual([...new Set(scores)].sort((a, b) => b - a));
  expect(board[NIGHT_1]?.large.map(({ crew }) => crew)).toEqual([['ann', 'ben', 'cat', 'dan']]);
  expect([...small, ...(board[NIGHT_1]?.large ?? [])].filter(({ horn }) => horn)).toEqual([]);

  world.restart();
  expect(await readBoard(world, await world.bot('ivy'))).toEqual(board);
});

scenario('the board lists the whole crew, also who logged out on the way, and nobody who runs a night without a crew', async (t) => {
  const world = await t.startGame(game);
  const [alice, bob, carol] = (await crewOf(world, 'alice', 'bob', 'carol')) as [Bot, Bot, Bot];
  // Dan's mate never leaves the yard, so his is a crew of one: neither class.
  const [dan] = (await crewOf(world, 'dan', 'erin')) as [Bot];
  const coach = world.server.modules.use('coach');
  const done = runNights(world, [{ crew: [alice, bob, carol], bags: 2 }, { crew: [dan], bags: 9 }]);
  const road = () => copyOf(world, alice);
  await alice.waitFor(() => alice.mapId() === ROAD && (coach.status(road())?.tile ?? 0) > 100, { timeoutTicks: 2000 });
  bob.close();
  await done;
  const board = await readBoard(world, alice);
  expect(board[NIGHT_1]).toMatchObject({ small: [{ crew: ['alice', 'bob', 'carol'] }], large: [] });
});

scenario('the silver horn stands beside a crew once every member holds gold on nights 1 to 5', async (t) => {
  const { project, scripts } = await openProject(game);
  const cards = project?.content.get('night_cards');
  const night1 = cards?.get(NIGHT_1);
  if (project === null || cards === undefined || night1 === undefined) throw new Error('The game has no night 1.');
  // The later nights' cards come with their issues (43 to 46).
  for (const night of [3, 4, 5]) {
    const id = `night-mail:night_${night}`;
    cards.set(id, { ...night1, id, value: { ...(night1.value as NightCard), night } });
  }
  const world = await t.startGame(project, { scripts });
  const golds = (nights: number[]) => ({
    opened: [2, 3, 4, 5],
    best: Object.fromEntries(nights.map((n) => [`night-mail:night_${n}`, { score: 170, lamp: 'gold' as const }])),
  });
  const [alice, bob] = (await crewOf(world, 'alice', 'bob')) as [Bot, Bot];
  const give = (bot: Bot, nights: number[]) =>
    copyOf(world, bot).entities.set(bot.self().id as EntityId, Progress, golds(nights));
  give(alice, [1, 2, 3, 4, 5]);
  give(bob, [1, 2, 3, 4]);
  await runNights(world, [{ crew: [alice, bob], bags: 1 }]);
  const horns = async (reader: Bot) => (await readBoard(world, reader))[NIGHT_1]?.small.map(({ horn }) => horn);
  expect(await horns(alice)).toEqual([false]);

  // Bob's fifth gold counts for the runs the two have on the board already.
  give(bob, [1, 2, 3, 4, 5]);
  await runNights(world, [{ crew: [alice, bob], bags: 2 }]);
  expect(await horns(alice)).toEqual([true, true]);
  world.restart();
  expect(await horns(await world.bot('carol'))).toEqual([true, true]);
});
