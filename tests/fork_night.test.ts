import { fileURLToPath } from 'node:url';
import type { EntityId } from '@flagstone-engine/schema';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { calls } from '../modules/calls/client.ts';
import { coach as coachClient } from '../modules/coach/client.ts';
import { roadworks as roadworksClient } from '../modules/roadworks/client.ts';
import { run } from '../modules/run/client.ts';
import { Progress, UNLOCK_PERCENT } from '../modules/run/shared.ts';
import { browserOf } from '../modules/shared/test_client.ts';
import { copyOf } from '../modules/shared/test_road.ts';
import { botForkRunner, eventsOf } from './bot_runner.ts';
import { FORK_FOR_TWO } from './fork_plan.ts';
import { playNight, setOutOn } from './play_night.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const THE_FORK = { id: 'night-mail:night_3', night: 3, name: 'The Fork' };
const PACE_MS = 280;
/** The world's seed, which decides where the sheep wander. `FORK_SEED=7 npx flagstone test fork_night` tries another. */
const SEED = Number(process.env.FORK_SEED ?? 1);
type Bot = Awaited<ReturnType<TestWorld['bot']>>;

scenario('R1, R17, R20: a crew of two that swings the bar brings night 3 to the quay, 672 seconds after the coach left', async (t) => {
  const world = await t.startGame(game, { seed: SEED });
  const bots = await playNight(world, THE_FORK, ['alice', 'bob'], (bot, i) => FORK_FOR_TWO[i]?.(botForkRunner(world, bot, PACE_MS)));
  const leader = bots[0] as Bot;
  const [result] = eventsOf(leader, 'run:ended') as [{ aboard: number; delivered: number; stoppedAt?: string }];
  console.log(`Seed ${SEED}: ${JSON.stringify(result)}`);
  expect(result.stoppedAt).toBeUndefined();
  expect(result.aboard + result.delivered).toBeGreaterThanOrEqual((12 * UNLOCK_PERCENT) / 100);
  const [{ atMs }] = eventsOf(leader, 'run:coachLeaves') as [{ atMs: number }];
  // The world has gone one tick on since.
  expect((world.tick - 1) * 50 - atMs).toBe(672_000);
  for (const bot of bots) expect(copyOf(world, bot).entities.get(bot.self().id as EntityId, Progress)?.opened, bot.name).toContain(4);
}, 120_000);

scenario('R17: on night 3 the strip shows the washout on the Low Road, and a crew that leaves the bar alone is stopped there', async (t) => {
  const world = await t.startGame(game);
  const [alice] = (await setOutOn(world, THE_FORK, ['alice', 'bob'])) as [Bot, Bot];
  const road = copyOf(world, alice);
  const { client, catchUp } = browserOf(world, alice, [coachClient, run, roadworksClient, calls].map((part) => [part, {}]));
  await world.advance({ ticks: 1 });
  catchUp();
  expect(client.use('calls').strip()?.washouts).toEqual([{ name: "Hobb's Fork", roadTile: 1000, otherWay: true }]);
  // Everything else on the road is done for them.
  const roadworks = world.server.modules.use('roadworks');
  for (const { entity } of roadworks.gates(road)) roadworks.removeGate(road, entity);
  for (const { entity } of roadworks.branches(road)) roadworks.clearBranch(road, entity);
  roadworks.putSheep(road, 0);
  await alice.waitFor(() => eventsOf(alice, 'run:ended').length > 0, { timeoutTicks: 20 * 400, what: 'the end of the run' });
  expect(eventsOf(alice, 'run:ended')).toMatchObject([{ stoppedAt: "the washout at Hobb's Fork" }]);
}, 60_000);
