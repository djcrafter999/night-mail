import { BRANCH_SITES, mailPost, office, PATH, type Point, tollBar } from '../map-scripts/post_road.ts';

/**
 * One of a crew on the road. Two run the first half: a bot in the scenario
 * test (`first_half.test.ts`), the browser's player in the capture
 * (`captures/first-half.ts`). Both play the same plan, below. Three bots run
 * the whole of it (`perfect_run.test.ts`).
 */
export interface Runner {
  /** Walks through these tiles in turn, and stands on the last. */
  walk(tiles: readonly Point[]): Promise<void>;
  /** Presses the action key. */
  act(): Promise<void>;
  /** Holds the action key down until a branch is clear. */
  dragBranch(): Promise<void>;
  /** Waits until the coach's leaders are due on a road tile, or its body with `body`. */
  coachAt(roadTile: number, part?: 'leaders' | 'body'): Promise<void>;
  /** What the capture films. */
  moment?(name: 'gate' | 'thrown' | 'swap' | 'delivered'): Promise<void>;
}

/** Tiles from one waypoint to the next: near enough to be in view and clicked. */
const HOP = 5;
const GATES = [150, 650, 1200, 1700, 2320];

/** The road tile's neighbour on one side of the coach's path, where a runner is not in its way. */
export function beside(n: number, side: -1 | 1 = 1, path: readonly Point[] = PATH): Point {
  const [x, y] = path[n] as Point;
  const [px, py] = path[n - 1] ?? [x - 1, y];
  return [x - side * (y - py), y + side * (x - px)];
}

/** Along the edge of the road from one road tile to another. `path` is another way than the map's `road.path`. */
export function along(from: number, to: number, side: -1 | 1 = 1, path: readonly Point[] = PATH): Point[] {
  const blocked = new Set([...GATES, ...BRANCH_SITES]);
  const tiles: Point[] = [];
  for (let n = from + HOP; n < to; n += HOP) tiles.push(beside(blocked.has(n) ? n - 1 : n, side, path));
  return [...tiles, beside(to, side, path)];
}

/** Straight up or down a column, from one row to another. */
function column(x: number, from: number, to: number): Point[] {
  const tiles: Point[] = [];
  const step = Math.sign(to - from) * HOP;
  for (let y = from + step; Math.sign(to - y) === Math.sign(step); y += step) tiles.push([x, y]);
  return [...tiles, [x, to]];
}

/** The road tile across from each office, and the side of the road it is on. */
export const OFFICES = {
  mossford: { at: 330, side: -1 },
  nettlecombe: { at: 730, side: 1 },
  hobbs_end: { at: 1130, side: -1 },
  crowle: { at: 1530, side: -1 },
  thrush_hill: { at: 1830, side: 1 },
  dunmere: { at: 2230, side: -1 },
} as const;

/** From the road at a village's office to the tile inside its door, and the way back. */
export function toOffice(village: keyof typeof OFFICES, side: -1 | 1): { road: Point; inside: Point; there: Point[]; back: Point[] } {
  const { door, counter } = office(village);
  const { at: roadTile } = OFFICES[village];
  const road = beside(roadTile, side);
  const inside: Point = [door[0], (door[1] + counter[1]) / 2];
  return { road, inside, there: column(door[0], road[1], inside[1]), back: column(door[0], inside[1], road[1]) };
}

/** The verge tile a village's mail post is used from, the road tile across from it, and the way between them. */
export function atMailPost(village: keyof typeof OFFICES): { roadTile: number; road: Point; verge: Point } {
  const { at, side } = OFFICES[village];
  const [x, y] = mailPost(village);
  // Every village's road runs east.
  const roadTile = at + x - (PATH[at] as Point)[0];
  return { roadTile, road: beside(roadTile, side), verge: [x, y - side] };
}

/** The tile the bell is rung from. */
export const atBell = (bar: Parameters<typeof tollBar>[0]): Point => {
  const [x, y] = tollBar(bar).bell;
  return [x - 1, y];
};

/** Hartle Bar, a clean swap in Mossford, the branch at 1,070 and a clean swap at Hobb's End. */
export async function backRunner(r: Runner): Promise<void> {
  await r.walk([...along(0, 148), atBell('hartle_bar')]);
  await r.coachAt(0);
  await r.act();

  for (const [village, from, at] of [
    ['mossford', 151, 330],
    ['hobbs_end', 330, 1130],
  ] as const) {
    const side = -1; // both offices are north of a road that runs east
    if (village === 'hobbs_end') {
      await r.walk(along(from, 1069, side));
      await r.dragBranch();
      await r.walk(along(1071, at, side));
    } else await r.walk(along(from, at, side));
    const { there, back } = toOffice(village, side);
    await r.walk(there);
    await r.act(); // takes the up bag
    await r.walk(back);
    await r.coachAt(at, 'body');
    await r.act(); // a clean swap
    await r.walk(there); // over the doorstep
    if (village === 'mossford') await r.walk(back);
  }
}

/**
 * The branch at 480, Nettle Bar with an up bag fetched from Nettlecombe's
 * mail post beforehand, Nettlecombe's own bag, and Half-Way Bar. A crew of two uses the post there (R21).
 */
export async function frontRunner(r: Runner): Promise<void> {
  const side = 1; // Nettlecombe's post is south of a road that runs east
  const { roadTile, road, verge } = atMailPost('nettlecombe');
  await r.walk(along(0, 479, side));
  await r.dragBranch();
  await r.walk([...along(481, roadTile, side), verge]);
  await r.act(); // takes the up bag
  await r.walk([road, ...along(647, roadTile, side).reverse(), atBell('nettle_bar')]);

  // The bar opens 27 road tiles after the bell, with the leaders 14 tiles off.
  await r.coachAt(609);
  await r.act();
  const [gateX, gateY] = tollBar('nettle_bar').gate;
  await r.walk([[gateX + 1, gateY + 1]]);
  await r.moment?.('gate');
  await r.coachAt(649, 'body');
  await r.act(); // throws the bag aboard in the gateway
  await r.moment?.('thrown');

  await r.walk(along(647, roadTile, side));
  await r.coachAt(roadTile, 'body');
  await r.act(); // catches the Nettlecombe bag with empty hands
  await r.moment?.('swap');
  await r.walk([verge]);
  await r.act(); // hangs it on the post
  await r.moment?.('delivered');
  await r.walk([road, ...along(roadTile, 1198, side), atBell('half_way_bar')]);
  await r.coachAt(1100);
  await r.act();
}

/** From the road at an office: takes the up bag, swaps it for the village's bag as the coach goes by, and delivers that. */
export async function cleanSwap(r: Runner, village: keyof typeof OFFICES): Promise<void> {
  const { at, side } = OFFICES[village];
  const { there, back } = toOffice(village, side);
  await r.walk(there);
  await r.act();
  await r.walk(back);
  await r.coachAt(at, 'body');
  await r.act();
  await r.walk(there);
}

/** The same at a village whose mail post is in use, from the road anywhere before it. */
export async function cleanSwapAtPost(r: Runner, village: keyof typeof OFFICES, from: number): Promise<void> {
  const { roadTile, road, verge } = atMailPost(village);
  await r.walk([...along(from, roadTile, OFFICES[village].side), verge]);
  await r.act();
  await r.walk([road]);
  await r.coachAt(roadTile, 'body');
  await r.act();
  await r.walk([verge]);
  await r.act();
}

/** Drags a branch at a road tile clear, on the way from one road tile to another. */
export async function pastBranch(r: Runner, from: number, branch: number, to: number, side: -1 | 1): Promise<void> {
  await r.walk(along(from, branch - 1, side));
  await r.dragBranch();
  await r.walk(along(branch + 1, to, side));
}

/**
 * The perfect night 1 for a crew of three: every gate and branch, and a clean
 * swap and a delivery in every village. Each runner does two villages.
 */
export const PERFECT_NIGHT_1: readonly ((r: Runner) => Promise<void>)[] = [
  // Hartle Bar, Mossford, the branches at 1,070 and 1,900, Hobb's End and Quay Bar.
  async (r) => {
    await r.walk([...along(0, 148), atBell('hartle_bar')]);
    await r.coachAt(0);
    await r.act();
    await r.walk(along(151, 330, -1));
    await cleanSwap(r, 'mossford');
    await r.walk(toOffice('mossford', -1).back);
    await pastBranch(r, 330, 1070, 1130, -1);
    await cleanSwap(r, 'hobbs_end');
    // On the far side of the road from whoever waits at Crowle, Thrush Hill and Dunmere.
    await r.walk([...toOffice('hobbs_end', -1).back, ...along(1130, 1720, 1)]);
    await pastBranch(r, 1720, 1900, 2000, -1);
    await r.walk([...along(2000, 2318, 1), atBell('quay_bar')]);
    await r.coachAt(2280);
    await r.act();
  },
  // The branch at 480, Nettle Bar, Nettlecombe, Half-Way Bar and Thrush Hill.
  async (r) => {
    await pastBranch(r, 0, 480, 648, 1);
    await r.walk([atBell('nettle_bar')]);
    await r.coachAt(609);
    await r.act();
    await r.walk(along(651, 730, 1));
    await cleanSwap(r, 'nettlecombe');
    await r.walk([...toOffice('nettlecombe', 1).back, ...along(730, 1198, 1), atBell('half_way_bar')]);
    await r.coachAt(1100);
    await r.act();
    await r.walk(along(1201, 1830, 1));
    await cleanSwap(r, 'thrush_hill');
  },
  // Crowle, Crowle Bar and Dunmere, where a crew of three uses the mail post (R21). Another rings Quay Bar.
  async (r) => {
    await r.walk(along(0, 1530, -1));
    await cleanSwap(r, 'crowle');
    await r.walk([...toOffice('crowle', -1).back, ...along(1530, 1698, -1), atBell('crowle_bar')]);
    await r.act();
    await cleanSwapAtPost(r, 'dunmere', 1701);
  },
];
