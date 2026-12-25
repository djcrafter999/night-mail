import { BRANCH_SITES, office, PATH, type Point, tollBar } from '../map-scripts/post_road.ts';

/**
 * One of the two who run the first half of the road: a bot in the scenario
 * test (`first_half.test.ts`), the browser's player in the capture
 * (`captures/first-half.ts`). Both play the same plan, below.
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
export function beside(n: number, side: -1 | 1 = 1): Point {
  const [x, y] = PATH[n] as Point;
  const [px, py] = PATH[n - 1] ?? [x - 1, y];
  return [x - side * (y - py), y + side * (x - px)];
}

/** Along the edge of the road from one road tile to another. */
export function along(from: number, to: number, side: -1 | 1 = 1): Point[] {
  const blocked = new Set([...GATES, ...BRANCH_SITES]);
  const tiles: Point[] = [];
  for (let n = from + HOP; n < to; n += HOP) tiles.push(beside(blocked.has(n) ? n - 1 : n, side));
  return [...tiles, beside(to, side)];
}

/** Straight up or down a column, from one row to another. */
function column(x: number, from: number, to: number): Point[] {
  const tiles: Point[] = [];
  const step = Math.sign(to - from) * HOP;
  for (let y = from + step; Math.sign(to - y) === Math.sign(step); y += step) tiles.push([x, y]);
  return [...tiles, [x, to]];
}

/** From the road at a village's office to the tile inside its door, and the way back. */
function toOffice(village: 'mossford' | 'nettlecombe' | 'hobbs_end', side: -1 | 1): { road: Point; inside: Point; there: Point[]; back: Point[] } {
  const { door, counter } = office(village);
  const roadTile = { mossford: 330, nettlecombe: 730, hobbs_end: 1130 }[village];
  const road = beside(roadTile, side);
  const inside: Point = [door[0], (door[1] + counter[1]) / 2];
  return { road, inside, there: column(door[0], road[1], inside[1]), back: column(door[0], inside[1], road[1]) };
}

/** The tile the bell is rung from. */
const atBell = (bar: Parameters<typeof tollBar>[0]): Point => {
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
 * The branch at 480, Nettle Bar with an up bag fetched from Nettlecombe
 * beforehand, Nettlecombe's own bag, and Half-Way Bar.
 */
export async function frontRunner(r: Runner): Promise<void> {
  const side = 1; // Nettlecombe's office is south of a road that runs east
  const { there, back } = toOffice('nettlecombe', side);
  await r.walk(along(0, 479, side));
  await r.dragBranch();
  await r.walk([...along(481, 730, side), ...there]);
  await r.act(); // takes the up bag
  await r.walk([...back, ...along(647, 730, side).reverse(), atBell('nettle_bar')]);

  // The bar opens 27 road tiles after the bell, with the leaders 14 tiles off.
  await r.coachAt(609);
  await r.act();
  const [gateX, gateY] = tollBar('nettle_bar').gate;
  await r.walk([[gateX + 1, gateY + 1]]);
  await r.moment?.('gate');
  await r.coachAt(649, 'body');
  await r.act(); // throws the bag aboard in the gateway
  await r.moment?.('thrown');

  await r.walk(along(647, 730, side));
  await r.coachAt(730, 'body');
  await r.act(); // catches the Nettlecombe bag with empty hands
  await r.moment?.('swap');
  await r.walk(there);
  await r.moment?.('delivered');
  await r.walk([...back, ...along(730, 1198, side), atBell('half_way_bar')]);
  await r.coachAt(1100);
  await r.act();
}
