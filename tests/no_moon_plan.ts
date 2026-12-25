import { bridgeLamps, BRANCHES, PATH, type Point } from '../map-scripts/post_road.ts';
import { along, cleanSwap, cleanSwapAtPost, pastBranch, toOffice } from './crew_plan.ts';
import { pastBiscuit } from './carrying_plan.ts';
import { AT_BAR, type ForkRunner, HOBBS_FORK } from './fork_plan.ts';
import { COMMON, CROSSING_REACH, DOWN, LAMB_LANE, ring } from './lambing_plan.ts';

/** One of a crew on a night with bridge lamps, played by bots in `no_moon.test.ts`. */
export interface Lamplighter extends ForkRunner {
  /** Holds the action key until the lamp beside them is lit. */
  lightLamp(): Promise<void>;
}

/** The coach's path when it takes the Low Road. */
export const BY_LOW_ROAD: readonly Point[] = PATH.map((tile, n) => BRANCHES.low_road.path[n - HOBBS_FORK] ?? tile);

const BRIDGES = { mossford: 560, low_road: 960, dun: 2150 } as const;
/** A lamp burns for 214 road tiles at 280 ms: lit with the coach this many short of the bridge, both have time to spare. */
export const IN_TIME = 120;

/** From the road just before a bridge: waits until the coach is `ahead` road tiles short of it, and lights both lamps. */
export async function lightLamps(r: Lamplighter, bridge: keyof typeof BRIDGES, ahead: number = IN_TIME): Promise<void> {
  const [[nearX, nearY], [farX, farY]] = bridgeLamps(bridge).lamps;
  await r.walk([[nearX, nearY + 1]]);
  await r.coachAt(BRIDGES[bridge] - ahead);
  await r.lightLamp();
  await r.walk([[farX, farY - 1]]);
  await r.lightLamp();
}

/** No Moon (night 4) for a crew of two: everything on the road, and every bag. */
export const NO_MOON_FOR_TWO: readonly ((r: Lamplighter) => Promise<void>)[] = [
  // Hartle Bar, Mossford, Mossford Common, two bridges, the branch at 620, the swing bar, Hobb's End, Crowle, Thrush Hill and Quay Bar.
  async (r) => {
    await ring(r, 'hartle_bar', 0, 150, 0);
    await r.walk(along(151, 330, -1));
    await cleanSwap(r, 'mossford');
    await r.walk([...toOffice('mossford', -1).back, ...along(330, COMMON.at - 5, -1)]);
    await r.mindSheep(COMMON);
    await r.walk(along(COMMON.at + CROSSING_REACH, 558, -1));
    await lightLamps(r, 'mossford');
    await pastBranch(r, 566, 620, HOBBS_FORK - 2, -1);
    await r.walk([AT_BAR]);
    await r.swingBar();
    await r.walk(along(HOBBS_FORK + 4, 958, 1, BY_LOW_ROAD));
    await lightLamps(r, 'low_road');
    await r.walk(along(966, 1045, -1, BY_LOW_ROAD));
    await r.walk(along(1045, 1130, -1));
    await pastBiscuit(r);
    await r.walk(toOffice('hobbs_end', -1).back);
    await cleanSwapAtPost(r, 'crowle', 1130);
    await r.walk(along(1532, 1830, 1));
    await cleanSwap(r, 'thrush_hill');
    await r.walk(toOffice('thrush_hill', 1).back);
    await ring(r, 'quay_bar', 1830, 2320, 2200);
  },
  // Nettle Bar, Nettlecombe, Half-Way Bar, Lamb Lane, the branch at 1,650, Crowle Bar, Crowle Down, Dun Bridge and Dunmere.
  async (r) => {
    await ring(r, 'nettle_bar', 0, 650, 500);
    await cleanSwapAtPost(r, 'nettlecombe', 651);
    await ring(r, 'half_way_bar', 732, 1200, 1100);
    await r.walk(along(1201, LAMB_LANE.at - 5, 1));
    await r.mindSheep(LAMB_LANE);
    await pastBranch(r, LAMB_LANE.at + CROSSING_REACH, 1650, 1690, 1);
    await ring(r, 'crowle_bar', 1690, 1700, 1600);
    await r.walk(along(1701, DOWN.at - 5, 1));
    await r.mindSheep(DOWN);
    await r.walk(along(DOWN.at + CROSSING_REACH, 2148, -1));
    await lightLamps(r, 'dun');
    await cleanSwapAtPost(r, 'dunmere', 2156);
  },
];
