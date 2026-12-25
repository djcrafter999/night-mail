import type { EntityId } from '@flagstone-engine/schema';
import type { TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import type { Point } from '../map-scripts/post_road.ts';
import { YARD_GATE, YARD_PLACES } from '../map-scripts/yard.ts';
import type {} from '../modules/coach/shared.ts';
import { Progress } from '../modules/run/shared.ts';
import { copyOf, crewOf } from '../modules/shared/test_road.ts';

const ROAD = 'night-mail:post_road';
type Bot = Awaited<ReturnType<TestWorld['bot']>>;

/** A new crew whose leader has a night open, picks it at the board and takes them out by the yard gate. */
export async function setOutOn(world: TestWorld, { id, night, name }: { id: string; night: number; name: string }, names: string[]): Promise<Bot[]> {
  const bots = await crewOf(world, ...names);
  const leader = bots[0] as Bot;
  const opened = Array.from({ length: night - 1 }, (_, i) => i + 2);
  copyOf(world, leader).entities.set(leader.self().id as EntityId, Progress, { opened, best: {} });
  // Four mates stand all round her where they came in, so one makes way.
  await bots.at(-1)?.moveTo(26, 18);
  expect(await leader.moveTo(YARD_PLACES.nightBoard[0], YARD_PLACES.nightBoard[1] + 1)).toEqual({ ok: true });
  expect(await leader.intent('run:chooseNight', { card: id })).toEqual({ ok: true });
  // The last one through ends on the road, so a walk's own answer says nothing.
  for (const [i, bot] of bots.entries()) {
    await bot.moveTo(...(YARD_GATE[i % YARD_GATE.length] as Point));
    await bot.waitFor(() => bot.mapId() === ROAD);
  }
  expect(world.server.modules.use('run').card(copyOf(world, leader)).name).toBe(name);
  return bots;
}

/** The same crew plays the night to its end, each by a plan, with nothing given and nothing cleared for them. */
export async function playNight(
  world: TestWorld,
  night: Parameters<typeof setOutOn>[1],
  names: string[],
  play: (bot: Bot, i: number) => Promise<void> | undefined,
): Promise<Bot[]> {
  const bots = await setOutOn(world, night, names);
  const road = copyOf(world, bots[0] as Bot);
  const coach = world.server.modules.use('coach');
  await Promise.all(bots.map(play));
  while (coach.status(road)?.state === 'moving') await world.advance({ ticks: 1 });
  await world.advance({ ticks: 1 });
  return bots;
}
