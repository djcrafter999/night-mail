import { fileURLToPath } from 'node:url';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { OfficeCounter } from '../modules/run/shared.ts';
import { copyOf } from '../modules/shared/test_road.ts';
import { botLamplighter, eventsOf } from './bot_runner.ts';
import { dealersChoice } from './dealers_choice_plan.ts';
import { playNight } from './play_night.ts';

export const DEALERS_CHOICE = { id: 'night-mail:night_wild', night: 6, name: "Dealer's Choice" };
export const CREW = ['alice', 'bob', 'carol', 'dan', 'erin'];
type Bot = Awaited<ReturnType<TestWorld['bot']>>;

const game = fileURLToPath(new URL('..', import.meta.url));
const VILLAGES = ['mossford', 'nettlecombe', 'hobbs_end', 'crowle', 'thrush_hill', 'dunmere'];

/** What a copy of the road was dealt, read off the road itself. */
export function dealtOn(world: TestWorld, bot: Bot) {
  const road = copyOf(world, bot);
  const roadworks = world.server.modules.use('roadworks');
  const [hobbs, gallows] = roadworks.bars(road).map(({ washout }) => washout?.otherWay);
  const bags = new Map(road.entities.with(OfficeCounter).map((id) => [road.entities.get(id, OfficeCounter)?.village, road.entities.get(id, OfficeCounter)?.bags]));
  return {
    open: { hobbs: hobbs ? 'high_road' : 'low_road', gallows: gallows ? 'old_road' : 'new_cut' } as const,
    branches: () => roadworks.branches(road).map(({ roadTile }) => roadTile),
    twoBagsAt: VILLAGES.filter((village) => bags.get(village) === 2),
  };
}

/** A crew of five plays Dealer's Choice from each of these seeds of the world, by what the road shows them. */
export function crewFinishes(seeds: readonly number[]): void {
  for (const seed of seeds)
    scenario(`R1 to R18: a crew of five that reads the roll brings Dealer's Choice to the quay, seed ${seed}`, async (t) => {
      const world = await t.startGame(game, { seed });
      let dealt: ReturnType<typeof dealtOn> | undefined;
      const bots = await playNight(world, DEALERS_CHOICE, CREW, (bot, i) => {
        dealt ??= dealtOn(world, bot);
        return dealersChoice(dealt, dealt.twoBagsAt)[i]?.(botLamplighter(world, bot, 240));
      });
      const [result] = eventsOf(bots[0] as Bot, 'run:ended') as [{ stoppedAt?: string; delivered: number }];
      expect(result.stoppedAt).toBeUndefined();
      expect(result.delivered).toBeGreaterThan(0);
    }, 120_000);
}
