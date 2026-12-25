import { KENNEL, office, PATH, type Point, sheepHome } from '../map-scripts/post_road.ts';
import { along, atBell, beside, cleanSwap, cleanSwapAtPost, OFFICES, pastBranch, type Runner, toOffice } from './crew_plan.ts';

/**
 * Lambing Night (night 2) for a crew of two and a crew of five, played by bots in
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

type Village = keyof typeof OFFICES;
type Bar = Parameters<typeof atBell>[0];

/** Goes to a toll bar along the road and rings when the coach's leaders are due on a road tile, 27 to 176 before the gate. */
export async function ring(r: Runner, bar: Bar, from: number, gate: number, when: number, side: -1 | 1 = 1): Promise<void> {
  await r.walk([...along(from, gate - 2, side), atBell(bar)]);
  await r.coachAt(when);
  await r.act();
}

/**
 * Half the work of two at an office with two bags. Each takes one, and they throw
 * them aboard one after the other. The first throw brings the village's bag, which
 * that runner delivers. Ends on the doorstep, or on the road for the other.
 */
export async function shareOffice(r: Runner, village: Village, part: 'delivers' | 'throws'): Promise<void> {
  const { at, side } = OFFICES[village];
  const { inside, there, back } = toOffice(village, side);
  const first = part === 'delivers';
  // Beside each other at the counter, so that neither shuts the other in.
  await r.walk([...there, [inside[0] + (first ? -1 : 1), inside[1]]]);
  await r.act();
  // Out one after the other, once both are in: the door is one tile wide.
  await r.coachAt(first ? at - 55 : at - 60);
  const waitsAt = first ? at : at + 3;
  await r.walk([inside, ...back, beside(waitsAt, side)]);
  await r.coachAt(waitsAt, 'body');
  await r.act();
  if (first) await r.walk(there);
}

/**
 * The same at Hobb's End with Biscuit out (R16). One pets him, and both are in and out
 * within his 10 seconds. They wait for the coach out of his sight, and he is petted
 * again before the village's bag goes by.
 */
async function shareHobbsEnd(r: Runner, part: 'delivers' | 'throws'): Promise<void> {
  const { at, side } = OFFICES.hobbs_end;
  const { inside, there, back } = toOffice('hobbs_end', side);
  const first = part === 'delivers';
  const besideBiscuit: Point = [KENNEL[0] + 1, KENNEL[1] + 1];
  await r.coachAt(at - 200);
  if (first) await r.walk([[office('hobbs_end').door[0], KENNEL[1] + 1]]);
  else {
    await r.walk([besideBiscuit]);
    await r.act();
  }
  await r.walk([[inside[0] + (first ? -1 : 1), inside[1]]]);
  await r.act();
  await r.coachAt(first ? at - 190 : at - 192);
  const waitsAt = first ? at + 15 : at + 18;
  await r.walk([inside, ...back, beside(waitsAt, side)]);
  await r.coachAt(waitsAt, 'body');
  await r.act();
  if (first) {
    await r.coachAt(waitsAt + 14, 'body');
    await r.walk([beside(at, side), ...there]);
  } else {
    await r.walk([beside(at, side), besideBiscuit]);
    await r.act();
  }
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

/** The same for a crew of five: two pairs share the offices, where there are two bags each, and mind the sheep. The fifth goes ahead for the gates and branches. */
export const LAMBING_FOR_FIVE: readonly ((r: Drover) => Promise<void>)[] = [
  // Mossford, Mossford Common, Hobb's End, Lamb Lane and Thrush Hill.
  ...(['delivers', 'throws'] as const).map((part) => async (r: Drover) => {
    const second = part === 'throws' ? 'second' : undefined;
    // One on each side of the road, out of the other's way.
    const side = second ? 1 : -1;
    await r.walk(along(0, 330, side));
    await shareOffice(r, 'mossford', part);
    if (!second) await r.walk(toOffice('mossford', -1).back);
    await r.walk(along(330, COMMON.at - 5, side));
    await r.mindSheep(COMMON, second);
    await r.walk(along(COMMON.at + CROSSING_REACH, 1130, side));
    await shareHobbsEnd(r, part);
    await r.walk([beside(1130, side), ...along(1130, LAMB_LANE.at - 5, side)]);
    await r.mindSheep(LAMB_LANE, second);
    await r.walk(along(LAMB_LANE.at + CROSSING_REACH, 1830, side));
    await shareOffice(r, 'thrush_hill', part);
  }),
  // Nettlecombe, Crowle, Crowle Down and Dunmere.
  ...(['delivers', 'throws'] as const).map((part) => async (r: Drover) => {
    const second = part === 'throws' ? 'second' : undefined;
    const side = second ? 1 : -1;
    await r.walk(along(0, 730, side));
    await shareOffice(r, 'nettlecombe', part);
    if (!second) await r.walk(toOffice('nettlecombe', 1).back);
    await r.walk(along(730, 1530, side));
    await shareOffice(r, 'crowle', part);
    if (!second) await r.walk(toOffice('crowle', -1).back);
    await r.walk(along(1530, DOWN.at - 5, side));
    await r.mindSheep(DOWN, second);
    await r.walk(along(DOWN.at + CROSSING_REACH, 2230, side));
    await shareOffice(r, 'dunmere', part);
  }),
  // The five bars and the five branches.
  async (r) => {
    await ring(r, 'hartle_bar', 0, 150, 0);
    await pastBranch(r, 151, 620, 640, 1);
    await ring(r, 'nettle_bar', 640, 650, 500);
    await pastBranch(r, 651, 1070, 1100, 1);
    await ring(r, 'half_way_bar', 1100, 1200, 1100);
    await pastBranch(r, 1201, 1650, 1670, 1);
    await ring(r, 'crowle_bar', 1670, 1700, 1560);
    await pastBranch(r, 1701, 1900, 1950, 1);
    await pastBranch(r, 1950, 2290, 2300, 1);
    await ring(r, 'quay_bar', 2300, 2320, 2200);
  },
];
