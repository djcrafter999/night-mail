import { fileURLToPath } from 'node:url';
import type { EntityId } from '@flagstone-engine/schema';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import type { Point } from '../map-scripts/post_road.ts';
import { YARD_GATE, YARD_PLACES } from '../map-scripts/yard.ts';
import type {} from '../modules/coach/shared.ts';
import type {} from '../modules/roadworks/shared.ts';
import { Progress, UNLOCK_PERCENT } from '../modules/run/shared.ts';
import { copyOf, crewOf } from '../modules/shared/test_road.ts';
import { botDrover, eventsOf } from './bot_runner.ts';
import { type Drover, LAMBING_FOR_FIVE, LAMBING_FOR_TWO } from './lambing_plan.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const ROAD = 'night-mail:post_road';
const NIGHT_2 = 'night-mail:night_2';
/** The world's seed, which decides where the sheep wander. `LAMBING_SEED=7 npx flagstone test lambing_crews` tries another. */
const SEED = Number(process.env.LAMBING_SEED ?? 1);

type Bot = Awaited<ReturnType<TestWorld['bot']>>;

/** A crew whose leader picks Lambing Night plays it from the yard to the quay, with nothing given and nothing cleared for them. */
async function playNight2(world: TestWorld, names: string[], plans: readonly ((r: Drover) => Promise<void>)[]): Promise<Bot[]> {
  const bots = await crewOf(world, ...names);
  const leader = bots[0] as Bot;
  copyOf(world, leader).entities.set(leader.self().id as EntityId, Progress, { opened: [2], best: {} });
  // Four mates stand all round her where they came in, so one makes way.
  await bots.at(-1)?.moveTo(26, 18);
  expect(await leader.moveTo(YARD_PLACES.nightBoard[0], YARD_PLACES.nightBoard[1] + 1)).toEqual({ ok: true });
  expect(await leader.intent('run:chooseNight', { card: NIGHT_2 })).toEqual({ ok: true });
  // The last one through ends on the road, so a walk's own answer says nothing.
  for (const [i, bot] of bots.entries()) {
    await bot.moveTo(...(YARD_GATE[i % YARD_GATE.length] as Point));
    await bot.waitFor(() => bot.mapId() === ROAD);
  }
  const road = copyOf(world, leader);
  const coach = world.server.modules.use('coach');
  expect(world.server.modules.use('run').card(road).name).toBe('Lambing Night');

  await Promise.all(bots.map((bot, i) => plans[i]?.(botDrover(world, bot))));
  while (coach.status(road)?.state === 'moving') await world.advance({ ticks: 1 });
  await world.advance({ ticks: 1 });
  return bots;
}

for (const { names, plans, bags } of [
  { names: ['alice', 'bob'], plans: LAMBING_FOR_TWO, bags: 12 },
  { names: ['alice', 'bob', 'carol', 'dan', 'erin'], plans: LAMBING_FOR_FIVE, bags: 18 },
])
  scenario(`R15, R20, R21: a crew of ${names.length} brings Lambing Night's coach to the quay with 60 percent of its ${bags} bags`, async (t) => {
    const world = await t.startGame(game, { seed: SEED });
    const bots = await playNight2(world, names, plans);
    const [result] = eventsOf(bots[0] as Bot, 'run:ended') as [{ aboard: number; delivered: number; stoppedAt?: string }];
    // Each sheep and tile once, however many of the crew saw it.
    const shooed = new Set(bots.flatMap((bot) => eventsOf(bot, 'roadworks:sheepShooed')).map((data) => JSON.stringify(data)));
    console.log(`Seed ${SEED}, a crew of ${names.length}: ${shooed.size} sheep shooed, ${JSON.stringify(result)}`);
    expect(result.stoppedAt).toBeUndefined();
    expect(result.aboard + result.delivered).toBeGreaterThanOrEqual((bags * UNLOCK_PERCENT) / 100);
    for (const bot of bots)
      expect(copyOf(world, bot).entities.get(bot.self().id as EntityId, Progress)?.opened, bot.name).toContain(3);
  }, 120_000);
