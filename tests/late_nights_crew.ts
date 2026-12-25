import { fileURLToPath } from 'node:url';
import type { EntityId } from '@flagstone-engine/schema';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { Progress, OfficeCounter, UNLOCK_PERCENT } from '../modules/run/shared.ts';
import { copyOf } from '../modules/shared/test_road.ts';
import { botLamplighter, eventsOf } from './bot_runner.ts';
import { type Dealt, lateNightForFive } from './late_nights_plan.ts';
import type { Lamplighter } from './no_moon_plan.ts';
import { playNight } from './play_night.ts';

export const THE_FORK = { id: 'night-mail:night_3', night: 3, name: 'The Fork', paceMs: 280 };
export const NO_MOON = { id: 'night-mail:night_4', night: 4, name: 'No Moon', paceMs: 280 };
export const ELECTION_NIGHT = { id: 'night-mail:night_5', night: 5, name: 'Election Night', paceMs: 240 };
export const DEALERS_CHOICE = { id: 'night-mail:night_wild', night: 6, name: "Dealer's Choice", paceMs: 240 };
export const CREW = ['alice', 'bob', 'carol', 'dan', 'erin'];
type Bot = Awaited<ReturnType<TestWorld['bot']>>;

const game = fileURLToPath(new URL('..', import.meta.url));
const VILLAGES = ['mossford', 'nettlecombe', 'hobbs_end', 'crowle', 'thrush_hill', 'dunmere'];

/** What a crew finds on its copy of the road, read off the road itself. */
export function dealtOn(world: TestWorld, bot: Bot): Dealt {
  const road = copyOf(world, bot);
  const roadworks = world.server.modules.use('roadworks');
  const bars = (['hobbs', 'gallows'] as const).flatMap((name) => {
    const bar = roadworks.bars(road).find(({ fork }) => fork === `fork_${name}`);
    return bar === undefined ? [] : [{ name, otherWayIsOpen: bar.washout?.otherWay === false }];
  });
  // Where no bar stands the coach goes straight on.
  const otherWay = (fork: 'hobbs' | 'gallows') => bars.some(({ name, otherWayIsOpen }) => name === fork && otherWayIsOpen);
  return {
    open: { hobbs: otherWay('hobbs') ? 'low_road' : 'high_road', gallows: otherWay('gallows') ? 'new_cut' : 'old_road' },
    branches: () => roadworks.branches(road).map(({ roadTile }) => roadTile),
    bars: bars.map(({ name }) => name),
    lamps: roadworks.bridges(road).length > 0,
    crumb: roadworks.dogs(road).some(({ name }) => name === 'Crumb'),
    twoBagsAt: () => {
      const bags = new Map(road.entities.with(OfficeCounter).map((id) => [road.entities.get(id, OfficeCounter)?.village, road.entities.get(id, OfficeCounter)?.bags]));
      return VILLAGES.filter((village) => bags.get(village) === 2);
    },
  };
}

/** A crew plays a late night from each of these seeds of the world, brings the coach to the quay and opens the next night (R20). */
export function crewFinishes(
  { paceMs, ...night }: typeof THE_FORK,
  size: 2 | 5,
  seeds: readonly number[],
  planFor: (dealt: Dealt) => readonly ((r: Lamplighter) => Promise<void>)[] = lateNightForFive,
): void {
  for (const seed of seeds)
    scenario(`R1 to R21: a crew of ${size} brings ${night.name} to the quay with 60 percent of its bags, seed ${seed}`, async (t) => {
      const world = await t.startGame(game, { seed });
      let plans: ReturnType<typeof planFor> | undefined;
      const bots = await playNight(world, night, CREW.slice(0, size), (bot, i) => {
        plans ??= planFor(dealtOn(world, bot));
        return plans[i]?.(botLamplighter(world, bot, paceMs));
      });
      const [leader] = bots as [Bot];
      const [result] = eventsOf(leader, 'run:ended') as [{ stoppedAt?: string; aboard: number; delivered: number }];
      const bags = world.server.modules.use('run').score(copyOf(world, leader))?.bags ?? 0;
      console.log(`${night.name}, a crew of ${size}, seed ${seed}: ${result.aboard} aboard and ${result.delivered} delivered of ${bags}, ${JSON.stringify(result)}`);
      expect(result.stoppedAt).toBeUndefined();
      expect(result.aboard + result.delivered).toBeGreaterThanOrEqual((bags * UNLOCK_PERCENT) / 100);
      for (const bot of bots) expect(copyOf(world, bot).entities.get(bot.self().id as EntityId, Progress)?.opened, bot.name).toContain(night.night + 1);
    }, 120_000);
}
