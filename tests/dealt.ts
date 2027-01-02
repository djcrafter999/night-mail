import type { TestWorld } from '@flagstone-engine/testkit';
import { OfficeCounter } from '../modules/run/shared.ts';
import { copyOf } from '../modules/shared/test_road.ts';
import type { Dealt } from './late_nights_plan.ts';

type Bot = Awaited<ReturnType<TestWorld['bot']>>;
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
