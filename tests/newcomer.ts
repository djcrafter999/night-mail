import { PATH, type Point } from '../map-scripts/post_road.ts';
import { along, atBell, atMailPost, beside, OFFICES, toOffice } from './crew_plan.ts';

/**
 * Somebody who has never seen the game and does what the guide's line says, and nothing else. A bot in
 * `guide.test.ts`, the browser's player in `captures/first-login.ts`.
 */
export interface Newcomer {
  /** The guide's line as it stands. Empty when there is none. */
  line(): Promise<string>;
  at(): Promise<Point>;
  /** Walks through these tiles in turn. */
  walk(tiles: readonly Point[]): Promise<void>;
  act(): Promise<void>;
  /** Lets a moment go by. */
  wait(): Promise<void>;
  /** Whether the coach's body is within reach of the action key. */
  coachBeside(): Promise<boolean>;
}

const BARS = { 'Hartle Bar': 'hartle_bar', 'Nettle Bar': 'nettle_bar', 'Half-Way Bar': 'half_way_bar', 'Crowle Bar': 'crowle_bar', 'Quay Bar': 'quay_bar' } as const;
const TILE_OF_BAR = { hartle_bar: 150, nettle_bar: 650, half_way_bar: 1200, crowle_bar: 1700, quay_bar: 2320 } as const;
type Village = keyof typeof OFFICES;
const VILLAGES: Readonly<Record<string, Village>> = {
  Mossford: 'mossford',
  Nettlecombe: 'nettlecombe',
  "Hobb's End": 'hobbs_end',
  Crowle: 'crowle',
  'Thrush Hill': 'thrush_hill',
  Dunmere: 'dunmere',
};
const named = <T>(names: Readonly<Record<string, T>>, text: string): T | undefined => Object.entries(names).find(([name]) => text.includes(name))?.[1];

const roadTileOf = ([x, y]: Point): number => {
  let [best, least] = [0, Number.POSITIVE_INFINITY];
  PATH.forEach(([px, py], n) => {
    const away = (px - x) ** 2 + (py - y) ** 2;
    if (away < least) [best, least] = [n, away];
  });
  return best;
};

/** Along the edge of the road, either way. */
function onTheRoad(from: number, to: number, side: -1 | 1): Point[] {
  if (Math.abs(to - from) < 2) return [beside(Math.max(to, 1), side)];
  return to > from ? along(from, to, side) : [...along(to, from, side).reverse().slice(1), beside(to, side)];
}

/** Follows the line until there is none, which is when the run is over. Gives every different line there was. */
export async function followTheGuide(r: Newcomer): Promise<string[]> {
  const seen: string[] = [];
  /** The village whose lane the player is up. */
  let upLane: Village | undefined;
  for (;;) {
    const text = await r.line();
    if (text === '') return seen;
    if (seen.at(-1) !== text) seen.push(text);

    const bar = named(BARS, text);
    const village = named(VILLAGES, text);
    const goTo = async (roadTile: number, side: -1 | 1): Promise<void> => {
      if (upLane !== undefined) {
        await r.walk(toOffice(upLane, OFFICES[upLane].side).back);
        upLane = undefined;
      }
      const here = roadTileOf(await r.at());
      if (here !== roadTile || (await r.at()).join() !== beside(roadTile, side).join()) await r.walk(onTheRoad(here, roadTile, side));
    };

    if (text.startsWith('Now! Press E') || text.startsWith('Wait here by the bell')) {
      if (text.startsWith('Now!')) await r.act();
      await r.wait();
    } else if (bar !== undefined) {
      const tile = TILE_OF_BAR[bar];
      const here = roadTileOf(await r.at());
      // The bell is before the gate, or after it for somebody who comes back; the gate is shut.
      await goTo(here > tile ? tile + 2 : tile - 2, 1);
      const [x, y] = atBell(bar);
      await r.walk([[x, y] as Point]);
      await r.wait();
    } else if (village !== undefined) {
      const { at, side } = OFFICES[village];
      if (text.startsWith('Wait at the edge')) {
        const post = atMailPost(village);
        await goTo(/* by the post or the lane */ Math.abs(roadTileOf(await r.at()) - post.roadTile) < 2 ? post.roadTile : at, side);
        if (await r.coachBeside()) await r.act();
        await r.wait();
      } else if (text.includes('lit post')) {
        const { roadTile, verge } = atMailPost(village);
        await goTo(roadTile, side);
        await r.walk([verge]);
        await r.act();
        await r.wait();
      } else {
        // To the counter for a bag, or in at the door with one.
        if (upLane !== village) {
          await goTo(at, side);
          await r.walk(toOffice(village, side).there);
          upLane = village;
        }
        if (text.startsWith('Fetch')) await r.act();
        await r.wait();
      }
    } else {
      // On to the quay.
      const here = roadTileOf(await r.at());
      if (here < PATH.length - 10 || upLane !== undefined) await goTo(PATH.length - 6, 1);
      await r.wait();
    }
  }
}

