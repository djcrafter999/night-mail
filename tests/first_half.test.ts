import { fileURLToPath } from 'node:url';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { PATH, type Point } from '../map-scripts/post_road.ts';
import type {} from '../modules/coach/shared.ts';
import type {} from '../modules/roadworks/shared.ts';
import type {} from '../modules/run/shared.ts';
import { copyOf, crewOf } from '../modules/shared/test_road.ts';
import { botRunner, eventsOf } from './bot_runner.ts';
import { backRunner, frontRunner } from './crew_plan.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const ROAD = 'night-mail:post_road';
type Bot = Awaited<ReturnType<TestWorld['bot']>>;

/**
 * Nobody is helped: after the start no admin command, no cleared gate and no
 * given bag. The two bots play it all with the action key and their feet.
 */
scenario('two bots run from road tile 0 to Half-Way Bar ahead of the coach, with three gates, two branches and three villages', async (t) => {
  const world = await t.startGame(game);
  const [alice, bob] = (await crewOf(world, 'alice', 'bob')) as [Bot, Bot];
  const [x, y] = PATH[0] as Point;
  for (const [i, bot] of [alice, bob].entries()) {
    expect(world.command(`teleport ${bot.name} ${x + i} ${y + 2} 0 ${ROAD}`)).toMatchObject({ ok: true });
    await bot.waitFor(() => bot.mapId() === ROAD);
  }
  const road = copyOf(world, alice);
  const { coach, run, roadworks } = {
    coach: world.server.modules.use('coach'),
    run: world.server.modules.use('run'),
    roadworks: world.server.modules.use('roadworks'),
  };
  expect(roadworks.gates(road).map((g) => g.state)).toEqual(['closed', 'closed', 'closed', 'closed', 'closed']);
  expect(roadworks.branches(road).map((b) => b.roadTile)).toEqual([480, 1070]);

  await Promise.all([frontRunner(botRunner(world, alice)), backRunner(botRunner(world, bob))]);
  while (coach.status(road)?.state === 'moving') await world.advance({ ticks: 1 });
  await world.advance({ ticks: 1 });

  // Through all three gates and on, until the first one nobody rang.
  expect(coach.status(road)).toMatchObject({ tile: 1699, state: 'stopped', stoppedAt: 'Crowle Bar' });
  expect(roadworks.branches(road)).toEqual([]);
  expect(run.coachBags(road)).toEqual({ waiting: ['thrush_hill', 'dunmere'], loaded: 6, thrown: 3, cleanSwaps: 2, points: 40 });
  expect(run.deliveries(road)).toEqual({ villages: ['mossford', 'nettlecombe', 'hobbs_end'], points: 30 });
  // Crowle's bag was flung at road tile 1,560 and lay there less than 90 seconds.
  for (const bot of [alice, bob])
    expect(eventsOf(bot, 'run:ended')).toEqual([
      { aboard: 3, delivered: 3, cleanSwaps: 2, lost: 0, score: 70, best: 170, stoppedAt: 'Crowle Bar' },
    ]);
}, 60_000);
