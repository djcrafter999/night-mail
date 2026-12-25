import { fileURLToPath } from 'node:url';
import type { MapInstance } from '@flagstone-engine/sim';
import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { PATH, type Point } from '../map-scripts/post_road.ts';
import type {} from '../modules/coach/shared.ts';
import type {} from '../modules/roadworks/shared.ts';
import type {} from '../modules/run/shared.ts';
import { botRunner, eventsOf } from './bot_runner.ts';
import { PERFECT_NIGHT_1 } from './crew_plan.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const ROAD = 'night-mail:post_road';

/** Nobody is helped: after the start no admin command, no cleared gate and no given bag. */
scenario('R19: a perfect night 1 with three bots scores 170, the best there is', async (t) => {
  const world = await t.startGame(game);
  const bots = [];
  for (const name of ['alice', 'bob', 'carol']) bots.push(await world.bot(name, { history: 40_000 }));
  const [x, y] = PATH[0] as Point;
  for (const [i, bot] of bots.entries()) {
    expect(world.command(`teleport ${bot.name} ${x + i} ${y + 2} 0 ${ROAD}`)).toMatchObject({ ok: true });
    await bot.waitFor(() => bot.mapId() === ROAD);
  }
  const road = world.instance(ROAD) as MapInstance;
  const coach = world.server.modules.use('coach');

  await Promise.all(bots.map((bot, i) => PERFECT_NIGHT_1[i]?.(botRunner(world, bot))));
  while (coach.status(road)?.state === 'moving') await world.advance({ ticks: 1 });
  await world.advance({ ticks: 1 });

  expect(coach.status(road)).toMatchObject({ tile: 2400, state: 'arrived' });
  for (const bot of bots)
    expect(eventsOf(bot, 'run:ended')).toEqual([{ aboard: 6, delivered: 6, cleanSwaps: 6, lost: 0, score: 170, best: 170 }]);
}, 120_000);
