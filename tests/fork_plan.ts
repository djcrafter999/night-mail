import { type Point, PATH } from '../map-scripts/post_road.ts';
import { along, cleanSwap, cleanSwapAtPost, pastBranch, toOffice } from './crew_plan.ts';
import { type Carrier, pastBiscuit } from './carrying_plan.ts';
import { COMMON, CROSSING_REACH, DOWN, LAMB_LANE, ring } from './lambing_plan.ts';

/** One of a crew on a night with a swing bar, played by bots in `fork_night.test.ts`. */
export interface ForkRunner extends Carrier {
  /** Holds the action key until the bar beside them has swung. */
  swingBar(): Promise<void>;
}

export const HOBBS_FORK = 860;
/** The corner of the road at Hobb's Fork next to the post of its bar, clear of the bar whichever way it lies. */
export const AT_BAR: Point = [(PATH[HOBBS_FORK]?.[0] as number) - 1, (PATH[HOBBS_FORK]?.[1] as number) + 1];

/**
 * The Fork (night 3) for a crew of two: every gate, branch and crossing, the swing bar,
 * and every bag. From this night Biscuit is out for them at Hobb's End.
 */
export const FORK_FOR_TWO: readonly ((r: ForkRunner) => Promise<void>)[] = [
  // Hartle Bar, Mossford, Mossford Common, the swing bar, Hobb's End, Crowle, Thrush Hill, the branch at 2,290 and Quay Bar.
  async (r) => {
    await ring(r, 'hartle_bar', 0, 150, 0);
    await r.walk(along(151, 330, -1));
    await cleanSwap(r, 'mossford');
    await r.walk([...toOffice('mossford', -1).back, ...along(330, COMMON.at - 5, -1)]);
    await r.mindSheep(COMMON);
    await r.walk([...along(COMMON.at + CROSSING_REACH, HOBBS_FORK - 2, -1), AT_BAR]);
    await r.swingBar();
    await r.walk(along(HOBBS_FORK, 1130, -1));
    await pastBiscuit(r);
    await r.walk(toOffice('hobbs_end', -1).back);
    await cleanSwapAtPost(r, 'crowle', 1130);
    await r.walk(along(1532, 1830, 1));
    await cleanSwap(r, 'thrush_hill');
    await r.walk(toOffice('thrush_hill', 1).back);
    await pastBranch(r, 1830, 2290, 2300, 1);
    await ring(r, 'quay_bar', 2300, 2320, 2200);
  },
  // Nettle Bar, Nettlecombe, Half-Way Bar, the branch at 1,260, Lamb Lane, Crowle Bar, Crowle Down and Dunmere.
  async (r) => {
    await ring(r, 'nettle_bar', 0, 650, 500);
    await cleanSwapAtPost(r, 'nettlecombe', 651);
    await ring(r, 'half_way_bar', 732, 1200, 1100);
    await pastBranch(r, 1201, 1260, LAMB_LANE.at - 5, 1);
    await r.mindSheep(LAMB_LANE);
    await ring(r, 'crowle_bar', LAMB_LANE.at + CROSSING_REACH, 1700, 1600);
    await r.walk(along(1701, DOWN.at - 5, 1));
    await r.mindSheep(DOWN);
    await cleanSwapAtPost(r, 'dunmere', DOWN.at + CROSSING_REACH);
  },
];
