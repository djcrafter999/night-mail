import { fileURLToPath } from 'node:url';
import type { EntityId } from '@flagstone-engine/schema';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import type { DealtCard } from '../modules/run/roll.ts';
import { Progress, UNLOCK_PERCENT } from '../modules/run/shared.ts';
import { copyOf } from '../modules/shared/test_road.ts';
import { botLamplighter, eventsOf } from './bot_runner.ts';
import { rotaFor } from './crew_rota.ts';
import { LAMBING_FOR_TWO } from './lambing_plan.ts';
import { playNight } from './play_night.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const NIGHT_2 = 'night-mail:night_2';
/** The world's seed, which decides where the sheep wander. `LAMBING_SEED=7 npx flagstone test lambing_crews` tries another. */
const SEED = Number(process.env.LAMBING_SEED ?? 1);

type Bot = Awaited<ReturnType<TestWorld['bot']>>;

for (const { names, planFor, bags } of [
  { names: ['alice', 'bob'], planFor: () => LAMBING_FOR_TWO, bags: 12 },
  { names: ['alice', 'bob', 'carol', 'dan', 'erin'], planFor: (card: DealtCard) => rotaFor(card, 5).runners.map(({ play }) => play), bags: 16 },
])
  scenario(`R15, R20, R21: a crew of ${names.length} brings Lambing Night's coach to the quay with 60 percent of its ${bags} bags`, async (t) => {
    const world = await t.startGame(game, { seed: SEED });
    const bots = await playNight(world, { id: NIGHT_2, night: 2, name: 'Lambing Night' }, names, (bot, i) => {
      const card = world.server.modules.use('run').card(copyOf(world, bot));
      return planFor(card)[i]?.(botLamplighter(world, bot, card.paceMs));
    });
    const [result] = eventsOf(bots[0] as Bot, 'run:ended') as [{ aboard: number; delivered: number; stoppedAt?: string }];
    // Each sheep and tile once, however many of the crew saw it.
    const shooed = new Set(bots.flatMap((bot) => eventsOf(bot, 'roadworks:sheepShooed')).map((data) => JSON.stringify(data)));
    console.log(`Seed ${SEED}, a crew of ${names.length}: ${shooed.size} sheep shooed, ${JSON.stringify(result)}`);
    expect(result.stoppedAt).toBeUndefined();
    expect(result.aboard + result.delivered).toBeGreaterThanOrEqual((bags * UNLOCK_PERCENT) / 100);
    for (const bot of bots)
      expect(copyOf(world, bot).entities.get(bot.self().id as EntityId, Progress)?.opened, bot.name).toContain(3);
  }, 120_000);
