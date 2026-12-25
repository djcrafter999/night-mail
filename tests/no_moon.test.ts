import { fileURLToPath } from 'node:url';
import { LightSource } from '@flagstone-engine/lighting/shared';
import type { EntityId } from '@flagstone-engine/schema';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { Progress, UNLOCK_PERCENT } from '../modules/run/shared.ts';
import { copyOf } from '../modules/shared/test_road.ts';
import { botLamplighter, eventsOf } from './bot_runner.ts';
import { along } from './crew_plan.ts';
import { IN_TIME, lightLamps, NO_MOON_FOR_TWO } from './no_moon_plan.ts';
import { playNight, setOutOn } from './play_night.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const NO_MOON = { id: 'night-mail:night_4', night: 4, name: 'No Moon' };
const PACE_MS = 280;
/** The world's seed, which decides where the sheep wander. `MOON_SEED=7 npx flagstone test no_moon` tries another. */
const SEED = Number(process.env.MOON_SEED ?? 1);
type Bot = Awaited<ReturnType<TestWorld['bot']>>;

scenario('R17, R18, R20: a crew of two that times the lamps and swings the bar brings No Moon to the quay', async (t) => {
  const world = await t.startGame(game, { seed: SEED });
  const bots = await playNight(world, NO_MOON, ['alice', 'bob'], (bot, i) => NO_MOON_FOR_TWO[i]?.(botLamplighter(world, bot, PACE_MS)));
  const [result] = eventsOf(bots[0] as Bot, 'run:ended') as [{ aboard: number; delivered: number; stoppedAt?: string }];
  console.log(`Seed ${SEED}: ${JSON.stringify(result)}`);
  expect(result.stoppedAt).toBeUndefined();
  expect(result.aboard + result.delivered).toBeGreaterThanOrEqual((12 * UNLOCK_PERCENT) / 100);
  for (const bot of bots) expect(copyOf(world, bot).entities.get(bot.self().id as EntityId, Progress)?.opened, bot.name).toContain(5);
}, 120_000);

for (const [when, ahead, stoppedAt] of [
  ['too early', 300, 'Mossford Water, in the dark'],
  ['in time', IN_TIME, "the washout at Hobb's Fork"],
] as const)
  scenario(`R18: on No Moon a crew that lights Mossford's lamps ${when} is stopped at ${stoppedAt}`, async (t) => {
    const world = await t.startGame(game);
    const [alice] = (await setOutOn(world, NO_MOON, ['alice', 'bob'])) as [Bot, Bot];
    // R28: the lanterns are smaller.
    expect(alice.self().get(LightSource)?.radius).toBe(3);
    const road = copyOf(world, alice);
    // Gates, branches and sheep are done for them. Nobody goes near the bar at the fork.
    const roadworks = world.server.modules.use('roadworks');
    for (const { entity } of roadworks.gates(road)) roadworks.removeGate(road, entity);
    await alice.waitFor(() => eventsOf(alice, 'run:coachLeaves').length > 0, { timeoutTicks: 20 * 60, what: 'the coach to leave' });
    for (const { entity } of roadworks.branches(road)) roadworks.clearBranch(road, entity);
    roadworks.putSheep(road, 0);
    const runner = botLamplighter(world, alice, PACE_MS);
    await runner.walk(along(0, 558, -1));
    await lightLamps(runner, 'mossford', ahead);
    await alice.waitFor(() => eventsOf(alice, 'run:ended').length > 0, { timeoutTicks: 20 * 400, what: 'the end of the run' });
    expect(eventsOf(alice, 'run:ended')).toMatchObject([{ stoppedAt }]);
  }, 60_000);
