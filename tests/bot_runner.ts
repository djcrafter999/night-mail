import type { TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import type { Runner } from './crew_plan.ts';

/** 300 ms a road tile, in ticks. */
const TICKS_A_TILE = 6;
type Bot = Awaited<ReturnType<TestWorld['bot']>>;

/** The data of every event with a name that a bot has seen. */
export const eventsOf = (bot: Bot, name: string): unknown[] => bot.events().flatMap((e) => (e.name === name ? [e.data] : []));

/** A bot that plays a crew plan with the action key and its feet, ahead of night 1's coach. */
export function botRunner(world: TestWorld, bot: Bot): Runner {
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
