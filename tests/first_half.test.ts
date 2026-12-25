import { fileURLToPath } from 'node:url';
import type { MapInstance } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { PATH, type Point } from '../map-scripts/post_road.ts';
import type {} from '../modules/coach/shared.ts';
import type {} from '../modules/roadworks/shared.ts';
import type {} from '../modules/run/shared.ts';
import { backRunner, frontRunner, type Runner } from './crew_plan.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const ROAD = 'night-mail:post_road';
/** 300 ms a road tile, in ticks. */
const TICKS_A_TILE = 6;
type Bot = Awaited<ReturnType<TestWorld['bot']>>;

const eventsOf = (bot: Bot, name: string): unknown[] => bot.events().flatMap((e) => (e.name === name ? [e.data] : []));

function runner(world: TestWorld, bot: Bot): Runner {
  const act = async () => expect(await bot.intent('roadworks:action', {}), `${bot.name} at ${bot.self().x},${bot.self().y}`).toEqual({ ok: true });
  const leaves = (eventsOf(bot, 'run:coachLeaves')[0] as { atMs: number }).atMs / 50;
  const until = (tick: number) => bot.waitFor(() => world.tick >= tick, { timeoutTicks: 10_000, what: `tick ${tick}` });
  return {
    walk: async (tiles) => {
      for (const [x, y] of tiles) expect(await bot.moveTo(x, y), `${bot.name} to ${x},${y}`).toEqual({ ok: true });
    },
    act,
    dragBranch: async () => {
      await act();
      await until(world.tick + 81);
      await bot.intent('roadworks:release', {});
    },
    coachAt: (roadTile, part = 'leaders') => until(leaves + (roadTile + (part === 'body' ? 2 : 0)) * TICKS_A_TILE),
  };
}

/**
 * Nobody is helped: after the start no admin command, no cleared gate and no
 * given bag. The two bots play it all with the action key and their feet.
 */
scenario('two bots run from road tile 0 to Half-Way Bar ahead of the coach, with three gates, two branches and three villages', async (t) => {
  const world = await t.startGame(game);
  const alice = await world.bot('alice', { history: 20_000 });
  const bob = await world.bot('bob', { history: 20_000 });
  const [x, y] = PATH[0] as Point;
  for (const [i, bot] of [alice, bob].entries()) {
    expect(world.command(`teleport ${bot.name} ${x + i} ${y + 2} 0 ${ROAD}`)).toMatchObject({ ok: true });
    await bot.waitFor(() => bot.mapId() === ROAD);
  }
  const road = world.instance(ROAD) as MapInstance;
  const { coach, run, roadworks } = {
    coach: world.server.modules.use('coach'),
    run: world.server.modules.use('run'),
    roadworks: world.server.modules.use('roadworks'),
  };
  expect(roadworks.gates(road).map((g) => g.state)).toEqual(['closed', 'closed', 'closed', 'closed', 'closed']);
  expect(roadworks.branches(road).map((b) => b.roadTile)).toEqual([480, 1070]);

  await Promise.all([frontRunner(runner(world, alice)), backRunner(runner(world, bob))]);
  while (coach.status(road)?.state === 'moving') await world.advance({ ticks: 1 });
  await world.advance({ ticks: 1 });

  // Through all three gates and on, until the first one nobody rang.
  expect(coach.status(road)).toMatchObject({ tile: 1699, state: 'stopped', stoppedAt: 'Crowle Bar' });
  expect(roadworks.branches(road)).toEqual([]);
  expect(run.coachBags(road)).toEqual({ waiting: ['thrush_hill', 'dunmere'], thrown: 3, cleanSwaps: 2, points: 40 });
  expect(run.deliveries(road)).toEqual({ villages: ['mossford', 'nettlecombe', 'hobbs_end'], points: 30 });
  for (const bot of [alice, bob]) expect(eventsOf(bot, 'run:ended')).toEqual([{ aboard: 3, delivered: 3, score: 60, stoppedAt: 'Crowle Bar' }]);
}, 60_000);
