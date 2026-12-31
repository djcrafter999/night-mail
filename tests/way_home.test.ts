import { fileURLToPath } from 'node:url';
import type { EntityId } from '@flagstone-engine/schema';
import type { MapInstance } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { office, PATH, type Point } from '../map-scripts/post_road.ts';
import { YARD_START } from '../map-scripts/yard.ts';
import type {} from '../modules/coach/shared.ts';
import type {} from '../modules/roadworks/shared.ts';
import type {} from '../modules/run/shared.ts';
import { copyOf, crewOf } from '../modules/shared/test_road.ts';
import { eventsOf } from './bot_runner.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const YARD = 'night-mail:yard';
const ROAD = 'night-mail:post_road';
/** 20 seconds of 50 ms ticks. */
const RESULT = 400;
type Bot = Awaited<ReturnType<TestWorld['bot']>>;

function tools(world: TestWorld) {
  const { modules } = world.server;
  const coach = modules.use('coach');
  const run = modules.use('run');
  const inventory = modules.use('inventory');
  const idOf = (bot: Bot) => bot.self().id as EntityId;
  return {
    coach,
    run,
    give: (bot: Bot, item: string) => expect(inventory.give(idOf(bot), item)).toBe(0),
    carried: (bot: Bot) => run.carriedBag(idOf(bot)),
    copies: () => modules.use('instances').list().filter((copy) => copy.map === ROAD),
    put: async (bot: Bot, [x, y]: Point): Promise<void> => {
      expect(world.command(`teleport ${bot.name} ${x} ${y} 0 ${ROAD}`)).toMatchObject({ ok: true });
      await bot.waitFor(() => bot.mapId() === ROAD && bot.self().x === x && bot.self().y === y);
    },
    /** Sends a coach off at once. It stops at Hartle Bar, 149 tiles on. */
    stopAtHartleBar: async (road: MapInstance): Promise<void> => {
      coach.startOnRoad(road, 50);
      while (coach.status(road)?.state === 'moving') await world.advance({ ticks: 1 });
      expect(coach.status(road)).toMatchObject({ state: 'stopped', stoppedAt: 'Hartle Bar' });
    },
    /** Closes their connections, and waits until the characters have left the world, some seconds later. */
    logOut: async (...bots: Bot[]): Promise<void> => {
      const ids = bots.map(idOf);
      for (const bot of bots) bot.close();
      while (ids.some((id) => world.server.world.instanceOf(id) !== undefined)) await world.advance({ ticks: 1 });
    },
  };
}

const besideStart = (i: number): Point => [(PATH[0] as Point)[0] + 4 + i, (PATH[0] as Point)[1] + 2];

scenario('R23: a bag delivered after the coach has stopped does not change the score', async (t) => {
  const world = await t.startGame(game);
  const { run, give, carried, put, stopAtHartleBar } = tools(world);
  const [alice, bob] = (await crewOf(world, 'alice', 'bob')) as [Bot, Bot];
  const { door, counter } = office('mossford');
  const inside: Point = [door[0], (door[1] + counter[1]) / 2];
  await put(alice, inside);
  await put(bob, besideStart(0));
  const road = copyOf(world, alice);
  // One delivered in time, so that the score is not zero anyway.
  give(alice, 'night-mail:bag_mossford');
  expect(await alice.moveTo(...door)).toEqual({ ok: true });
  expect(run.deliveries(road).villages).toEqual(['mossford']);
  expect(await alice.moveTo(...inside)).toEqual({ ok: true });

  await stopAtHartleBar(road);
  const final = run.score(road);
  give(alice, 'night-mail:bag_mossford');
  expect(await alice.moveTo(...door)).toEqual({ ok: true });
  await world.advance({ seconds: 1 });
  expect([alice.self().x, alice.self().y]).toEqual(door);
  expect(run.score(road)).toEqual(final);
  expect(carried(alice)).toBe('night-mail:bag_mossford');
});

scenario('R23: 20 seconds after the end the whole crew is in the yard without bags, and the road is closed', async (t) => {
  const world = await t.startGame(game);
  const { copies, give, carried, put, stopAtHartleBar } = tools(world);
  const crew = await crewOf(world, 'alice', 'bob', 'carol', 'dave', 'erin');
  // Two at the start, the others far apart along the road.
  const places: Point[] = [besideStart(0), besideStart(1), ...[330, 900, 2000].map((n): Point => PATH[n] as Point)];
  for (const [i, bot] of crew.entries()) await put(bot, places[i] as Point);
  const [alice, bob] = crew as [Bot, Bot];
  const road = copyOf(world, alice);
  await stopAtHartleBar(road);
  const ended = world.tick;
  give(alice, 'night-mail:bag_up');
  await world.advance({ ticks: 1 });
  for (const bot of crew) {
    expect(eventsOf(bot, 'run:ended')).toHaveLength(1);
    expect(eventsOf(bot, 'run:crewGoesHome')).toEqual([{ atMs: (ended + RESULT) * 50 }]);
  }

  // Still there for as long as the result shows. Bob is on the move when it closes.
  await world.advance({ ticks: ended + RESULT - 8 - world.tick });
  expect(crew.map((bot) => bot.mapId())).toEqual(crew.map(() => ROAD));
  await bob.intent('core:step', { dir: 'east' });
  await world.advance({ ticks: ended + RESULT + 3 - world.tick });

  expect(copies()).toEqual([]);
  expect(crew.map((bot) => bot.mapId())).toEqual(crew.map(() => YARD));
  expect(new Set(crew.map((bot) => `${bot.self().x},${bot.self().y}`)).size).toBe(5);
  for (const bot of crew) {
    expect(Math.max(Math.abs(bot.self().x - YARD_START[0]), Math.abs(bot.self().y - YARD_START[1]))).toBeLessThanOrEqual(3);
    expect(carried(bot)).toBeUndefined();
    expect(eventsOf(bot, 'run:turnedAway')).toEqual([]);
  }

  // The crew is still a party, and its next road is a new one with a new count.
  await put(alice, besideStart(0));
  await put(bob, besideStart(1));
  expect(copyOf(world, bob)).toBe(copyOf(world, alice));
  expect(copyOf(world, alice)).not.toBe(road);
  expect(eventsOf(alice, 'run:coachLeaves')).toHaveLength(2);
}, 60_000);

scenario('R23: a member whose connection has just dropped when the road closes is not lost', async (t) => {
  const world = await t.startGame(game);
  const { copies, put, stopAtHartleBar } = tools(world);
  const [alice, bob] = (await crewOf(world, 'alice', 'bob')) as [Bot, Bot];
  for (const [i, bot] of [alice, bob].entries()) await put(bot, besideStart(i));
  await stopAtHartleBar(copyOf(world, alice));
  await world.advance({ ticks: RESULT - 5 });
  bob.close();
  await world.advance({ ticks: 10 });
  expect(copies()).toEqual([]);
  const again = await world.bot('bob');
  await world.advance({ ticks: 1 });
  expect([alice.mapId(), again.mapId()]).toEqual([YARD, YARD]);
  expect(eventsOf(again, 'run:turnedAway')).toEqual([]);
});

scenario('R22, R23: who comes back while the result shows goes home with the others, and who comes later wakes in the yard', async (t) => {
  const world = await t.startGame(game);
  const { copies, put, stopAtHartleBar, logOut } = tools(world);
  const [alice, bob, carol] = (await crewOf(world, 'alice', 'bob', 'carol')) as [Bot, Bot, Bot];
  for (const [i, bot] of [alice, bob, carol].entries()) await put(bot, besideStart(i));
  const stopped = stopAtHartleBar(copyOf(world, alice));
  await world.advance({ ticks: 2 });
  // Their characters stay for longer than the result shows, so they go as soon as they are of the crew.
  for (const bot of [bob, carol]) bot.close();
  await stopped;
  const ended = world.tick;
  await world.advance({ ticks: 1 });
  await logOut(bob, carol);
  expect(world.tick).toBeLessThan(ended + RESULT);
  const again = await world.bot('bob');
  await world.advance({ ticks: 1 });
  expect(eventsOf(again, 'run:ended')).toEqual(eventsOf(alice, 'run:ended'));
  // The same moment for everyone, however late they came.
  expect(eventsOf(again, 'run:crewGoesHome')).toEqual([{ atMs: (ended + RESULT) * 50 }]);

  await world.advance({ ticks: ended + RESULT + 3 - world.tick });
  expect([alice.mapId(), again.mapId()]).toEqual([YARD, YARD]);
  expect(copies()).toEqual([]);

  const late = await world.bot('carol');
  await late.waitFor(() => late.mapId() === YARD);
  await world.advance({ seconds: 2 });
  expect(eventsOf(late, 'run:turnedAway')).toEqual([{ text: 'That run is over.' }]);
  expect(copies()).toEqual([]);
});
