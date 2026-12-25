import { fileURLToPath } from 'node:url';
import type { EntityId } from '@flagstone-engine/schema';
import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import type { Point } from '../map-scripts/post_road.ts';
import { YARD_GATE } from '../map-scripts/yard.ts';
import type {} from '../modules/coach/shared.ts';
import type {} from '../modules/roadworks/shared.ts';
import { NightBoardView, Progress } from '../modules/run/shared.ts';
import { copyOf, crewOf } from '../modules/shared/test_road.ts';
import { botRunner, eventsOf } from './bot_runner.ts';
import { PERFECT_NIGHT_1 } from './crew_plan.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const ROAD = 'night-mail:post_road';
const YARD = 'night-mail:yard';
const NIGHT_1 = 'night-mail:night_1';

/** Nobody is helped, from the yard to the quay and back: no admin command, no cleared gate and no given bag. */
scenario('R19, R20, R23: a party of three plays a perfect night 1 for 170, and is back in the yard with night 2 open', async (t) => {
  const world = await t.startGame(game);
  const bots = await crewOf(world, 'alice', 'bob', 'carol');
  await Promise.all(
    bots.map(async (bot, i) => {
      // The walk ends on the road, so its own answer says nothing.
      await bot.moveTo(...(YARD_GATE[i] as Point));
      await bot.waitFor(() => bot.mapId() === ROAD);
    }),
  );
  const road = copyOf(world, bots[0] as (typeof bots)[number]);
  const coach = world.server.modules.use('coach');

  await Promise.all(bots.map((bot, i) => PERFECT_NIGHT_1[i]?.(botRunner(world, bot))));
  while (coach.status(road)?.state === 'moving') await world.advance({ ticks: 1 });
  await world.advance({ ticks: 1 });

  expect(coach.status(road)).toMatchObject({ tile: 2400, state: 'arrived' });
  for (const bot of bots)
    expect(eventsOf(bot, 'run:ended')).toEqual([{ aboard: 6, delivered: 6, cleanSwaps: 6, lost: 0, score: 170, best: 170, lamp: 'gold' }]);

  for (const bot of bots) {
    await bot.waitFor(() => bot.mapId() === YARD, { timeoutTicks: 500 });
    const player = bot.self().id as EntityId;
    expect(copyOf(world, bot).entities.get(player, Progress)).toEqual({ opened: [2], best: { [NIGHT_1]: { score: 170, lamp: 'gold' } } });
    await bot.waitFor(() => bot.self().get(NightBoardView)?.lamps[NIGHT_1] === 'gold');
  }
}, 120_000);
