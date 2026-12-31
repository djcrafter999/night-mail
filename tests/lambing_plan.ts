import { PATH, type Point, sheepHome } from '../map-scripts/post_road.ts';
import { along, atBell, cleanSwap, cleanSwapAtPost, pastBranch, type Runner, toOffice } from './crew_plan.ts';

/**
 * Lambing Night (night 2) for a crew of two, played by bots in
 * `lambing_crews.test.ts`. Gates, bags and branches go by the coach's timetable. Sheep
 * wander as they please, so whoever minds a crossing looks where they are.
 */
export interface Drover extends Runner {
  /**
   * Minds a crossing until the coach is over it: shoos whichever sheep is on the road, or next to it, and that the coach
   * comes to first. With a mate there, one of the two takes the `second` instead.
   */
  mindSheep(crossing: Crossing, second?: 'second'): Promise<void>;
}

/** A sheep crossing's stretch of the road, which is straight there. */
export interface Crossing {
  /** The road tile its middle is across from. */
  readonly at: number;
  /** The tile this many road tiles past the middle, and this many towards the sheep's homes from the coach's path. */
  tile(past: number, depth: number): Point;
  /** The same two numbers for a tile. */
  from(tile: Point): { past: number; depth: number };
}

function crossing(name: Parameters<typeof sheepHome>[0], at: number): Crossing {
  const [x, y] = PATH[at] as Point;
  const [nextX, nextY] = PATH[at + 1] as Point;
  const [homeX, homeY] = sheepHome(name);
  const on = [nextX - x, nextY - y] as const;
  const home = [Math.sign(homeX - x), Math.sign(homeY - y)] as const;
  return {
    at,
    tile: (past, depth) => [x + past * on[0] + depth * home[0], y + past * on[1] + depth * home[1]],
    from: ([tx, ty]) => ({ past: (tx - x) * on[0] + (ty - y) * on[1], depth: (tx - x) * home[0] + (ty - y) * home[1] }),
  };
}
export const COMMON = crossing('common', 440);
export const LAMB_LANE = crossing('lamb_lane', 1350);
export const DOWN = crossing('down', 1760);
/** Road tiles to each side of a crossing's middle that its sheep can stand on: homes up to 4 along, and 6 of wandering. */
export const CROSSING_REACH = 10;

type Bar = Parameters<typeof atBell>[0];

/** Goes to a toll bar along the road and rings when the coach's leaders are due on a road tile, 27 to 176 before the gate. */
export async function ring(r: Runner, bar: Bar, from: number, gate: number, when: number, side: -1 | 1 = 1): Promise<void> {
  await r.walk([...along(from, gate - 2, side), atBell(bar)]);
  await r.coachAt(when);
  await r.act();
}

/** Every gate, branch, crossing and bag for a crew of two, who leapfrog each other. Nettlecombe, Crowle and Dunmere use their mail posts (R21). */
export const LAMBING_FOR_TWO: readonly ((r: Drover) => Promise<void>)[] = [
  // Hartle Bar, Mossford, Mossford Common, Hobb's End, Crowle, Thrush Hill and Quay Bar.
  async (r) => {
    await ring(r, 'hartle_bar', 0, 150, 0);
    await r.walk(along(151, 330, -1));
    await cleanSwap(r, 'mossford');
    await r.walk([...toOffice('mossford', -1).back, ...along(330, COMMON.at - 5, -1)]);
    await r.mindSheep(COMMON);
    await r.walk(along(COMMON.at + CROSSING_REACH, 1130, -1));
    await cleanSwap(r, 'hobbs_end');
    await r.walk(toOffice('hobbs_end', -1).back);
    await cleanSwapAtPost(r, 'crowle', 1130);
    await r.walk(along(1532, 1830, 1));
    await cleanSwap(r, 'thrush_hill');
    await r.walk(toOffice('thrush_hill', 1).back);
    await ring(r, 'quay_bar', 1830, 2320, 2200);
  },
  // The branches, Nettle Bar, Nettlecombe, Half-Way Bar, Lamb Lane, Crowle Bar, Crowle Down and Dunmere.
  async (r) => {
    await pastBranch(r, 0, 620, 648, 1);
    await ring(r, 'nettle_bar', 640, 650, 500);
    await cleanSwapAtPost(r, 'nettlecombe', 651);
    await ring(r, 'half_way_bar', 732, 1200, 1100);
    await r.walk(along(1201, LAMB_LANE.at - 5, 1));
    await r.mindSheep(LAMB_LANE);
    await ring(r, 'crowle_bar', LAMB_LANE.at + CROSSING_REACH, 1700, 1600);
    await r.walk(along(1701, DOWN.at - 5, 1));
    await r.mindSheep(DOWN);
    await pastBranch(r, DOWN.at + CROSSING_REACH, 1900, 1950, -1);
    await cleanSwapAtPost(r, 'dunmere', 1950);
  },
];
