import { barPost, BRANCHES, PATH, type Point } from '../map-scripts/post_road.ts';
import { bothAtPost, bothPastMossford, dashPastBiscuit, otherBag, pastBiscuit, shareDunmere } from './carrying_plan.ts';
import { along, atBell, cleanSwap, OFFICES, pastBranch, toOffice } from './crew_plan.ts';
import { COMMON, CROSSING_REACH, DOWN, LAMB_LANE, ring } from './lambing_plan.ts';
import { type Lamplighter, lightLamps } from './no_moon_plan.ts';

/** What a crew reads off the route strip and the road itself: what the night has put there. */
export interface Dealt {
  /** The way that is open at each fork. The coach goes the other way until its bar is swung. */
  readonly open: { readonly hobbs: 'high_road' | 'low_road'; readonly gallows: 'old_road' | 'new_cut' };
  /** The road tiles with a branch across them. Known once the coach has left. */
  readonly branches: () => number[];
  /** The forks with a swing bar. */
  readonly bars: readonly ('hobbs' | 'gallows')[];
  /** Whether the bridges have lamps to light. */
  readonly lamps: boolean;
  /** Whether Crumb is out on Dunmere's causeway. */
  readonly crumb: boolean;
  /** The villages whose office has two up bags now. Known once the coach has left. */
  readonly twoBagsAt: () => readonly string[];
}

/** The coach's path once both bars are swung. */
export function openPath({ hobbs, gallows }: Dealt['open']): readonly Point[] {
  const ways = [...(hobbs === 'low_road' ? [BRANCHES.low_road] : []), ...(gallows === 'new_cut' ? [BRANCHES.new_cut] : [])];
  return PATH.map((tile, n) => ways.map(({ from, path }) => path[n - from]).find((other) => other !== undefined) ?? tile);
}

/** The tile between a fork and the post of its bar, which is clear of the bar whichever way it lies. */
function atBar(fork: 'hobbs' | 'gallows', roadTile: number): Point {
  const [[x, y], [postX, postY]] = [PATH[roadTile] as Point, barPost(fork)];
  return [(x + postX) / 2, (y + postY) / 2];
}

/** Lamps burn for 166 road tiles at 240 ms: lit with the coach this near, there is time to spare. */
const LAMPS_AHEAD = 110;
/** A bell rung with the coach this near opens the bar in time and keeps it open until the coach is there. */
const BELL_AHEAD = 150;
const BARS = [['hartle_bar', 150], ['nettle_bar', 650], ['half_way_bar', 1200], ['crowle_bar', 1700], ['quay_bar', 2320]] as const;
const FORK_TILES = { hobbs: BRANCHES.low_road.from, gallows: BRANCHES.new_cut.from } as const;

/** To the bar at a fork along the road, and swings it if that night has one there. */
async function swing(r: Lamplighter, { bars }: Dealt, fork: 'hobbs' | 'gallows', from: number, side: -1 | 1): Promise<void> {
  if (!bars.includes(fork)) return r.walk(along(from, FORK_TILES[fork], side));
  await r.walk([...along(from, FORK_TILES[fork] - 2, side), atBar(fork, FORK_TILES[fork])]);
  await r.swingBar();
}

/** Nights 3 to 5 and Dealer's Choice for a crew of five, on any road they are dealt. */
export function lateNightForFive(dealt: Dealt): readonly ((r: Lamplighter) => Promise<void>)[] {
  const path = openPath(dealt.open);
  const two = (village: string) => dealt.twoBagsAt().includes(village);
  const crossings = async (r: Lamplighter, side: -1 | 1, second?: 'second') => {
    await r.mindSheep(LAMB_LANE, second);
    await r.walk(along(LAMB_LANE.at + CROSSING_REACH, DOWN.at - 5, side));
    await r.mindSheep(DOWN, second);
    await r.walk(along(DOWN.at + CROSSING_REACH, OFFICES.dunmere.at, side, path));
  };
  return [
    // The five bars, and every branch wherever it fell.
    async (r) => {
      let from = 0;
      for (const [bar, gate] of BARS) {
        for (const branch of dealt.branches().filter((n) => n > from && n < gate).sort((a, b) => a - b)) {
          await r.walk(along(from, branch - 1, 1, path));
          await r.dragBranch();
          from = branch + 1;
        }
        await r.walk([...along(from, gate - 2, 1, path), atBell(bar)]);
        await r.coachAt(Math.max(0, gate - BELL_AHEAD));
        await r.act();
        from = gate + 1;
      }
    },
    // The bridges, the forks, and Crowle's bags between them.
    async (r) => {
      await r.walk(along(0, 558, -1));
      if (dealt.lamps) await lightLamps(r, 'mossford', LAMPS_AHEAD);
      await swing(r, dealt, 'hobbs', 566, -1);
      if (dealt.lamps && dealt.open.hobbs === 'low_road') {
        await r.walk(along(FORK_TILES.hobbs + 4, 958, 1, path));
        await lightLamps(r, 'low_road', LAMPS_AHEAD);
        await r.walk(along(966, 1050, 1, path));
      } else await r.walk(along(FORK_TILES.hobbs + 4, 1050, 1, path));
      await r.walk(along(1050, OFFICES.crowle.at, -1, path));
      await cleanSwap(r, 'crowle');
      await r.walk(toOffice('crowle', -1).back);
      await swing(r, dealt, 'gallows', OFFICES.crowle.at, 1);
      if (!dealt.lamps) return;
      await r.walk(along(FORK_TILES.gallows + 4, 2148, -1, path));
      await lightLamps(r, 'dun', LAMPS_AHEAD);
    },
    // The bags of Mossford, Hobb's End and Thrush Hill.
    async (r) => {
      await r.walk(along(0, OFFICES.mossford.at, -1));
      // Before anybody has taken one.
      const [atMossford, atThrushHill] = [two('mossford'), two('thrush_hill')];
      await cleanSwap(r, 'mossford');
      let at: number = OFFICES.mossford.at;
      if (atMossford) at = await otherBag(r, 'mossford');
      else await r.walk(toOffice('mossford', -1).back);
      await r.walk(along(at, OFFICES.hobbs_end.at, -1, path));
      await pastBiscuit(r);
      await r.walk([...toOffice('hobbs_end', -1).back, ...along(OFFICES.hobbs_end.at, OFFICES.thrush_hill.at, 1)]);
      await cleanSwap(r, 'thrush_hill');
      if (atThrushHill) await otherBag(r, 'thrush_hill', path);
    },
    // The sheep of all three crossings with a mate, Nettlecombe's bags between the first two, and Dunmere's.
    async (r) => {
      await r.walk(along(0, COMMON.at - 5, 1));
      await r.mindSheep(COMMON, 'second');
      const twoAtDunmere = two('dunmere');
      await r.walk(along(COMMON.at + CROSSING_REACH, OFFICES.nettlecombe.at, 1));
      await cleanSwap(r, 'nettlecombe');
      await r.walk([...toOffice('nettlecombe', 1).back, ...along(OFFICES.nettlecombe.at, LAMB_LANE.at - 5, 1, path)]);
      await crossings(r, 1, 'second');
      await shareDunmere(r, twoAtDunmere ? 'throws' : 'pets', dealt.crumb);
    },
    async (r) => {
      await r.walk(along(0, COMMON.at - 5, -1));
      await r.mindSheep(COMMON);
      await r.walk(along(COMMON.at + CROSSING_REACH, LAMB_LANE.at - 5, -1, path));
      await crossings(r, -1);
      await shareDunmere(r, 'delivers', dealt.crumb);
    },
  ];
}

/** The way that is open on Election Night, once both bars are swung. */
const ELECTION_PATH = openPath({ hobbs: 'low_road', gallows: 'new_cut' });

/**
 * Election Night (night 5) for a crew of two. At 240 ms a runner gains one step on the coach in six, so whoever has
 * waited for it has no time in hand for a while: one keeps ahead of it as far as Crowle Down, the other stays with it.
 */
export const ELECTION_FOR_TWO: readonly ((r: Lamplighter) => Promise<void>)[] = [
  // Hartle Bar, and then with the coach: two crossings, and the bags of every village.
  async (r) => {
    await ring(r, 'hartle_bar', 0, 150, 0);
    await r.walk(along(151, OFFICES.mossford.at, -1));
    let at = await bothPastMossford(r);
    await r.walk(along(at, COMMON.at - 5, -1));
    await r.mindSheep(COMMON);
    at = await bothAtPost(r, 'nettlecombe', COMMON.at + CROSSING_REACH, ELECTION_PATH);
    await r.walk(along(at, OFFICES.hobbs_end.at, -1, ELECTION_PATH));
    at = await dashPastBiscuit(r);
    await r.walk(along(at, LAMB_LANE.at - 5, -1));
    await r.mindSheep(LAMB_LANE);
    at = await bothAtPost(r, 'crowle', LAMB_LANE.at + CROSSING_REACH);
    await r.walk(along(at, OFFICES.thrush_hill.at, 1));
    await cleanSwap(r, 'thrush_hill');
    await r.walk([...toOffice('thrush_hill', 1).back, ...along(OFFICES.thrush_hill.at, 2160, -1, ELECTION_PATH)]);
    await bothAtPost(r, 'dunmere', 2160);
  },
  // The bridges, the other four bars, both forks and branches, and Crowle Down.
  async (r) => {
    await r.walk(along(0, 558, 1));
    await lightLamps(r, 'mossford', 145);
    await ring(r, 'nettle_bar', 566, 650, 450);
    await r.walk([...along(651, FORK_TILES.hobbs - 2, -1), atBar('hobbs', FORK_TILES.hobbs)]);
    await r.swingBar();
    await r.walk(along(FORK_TILES.hobbs + 4, 958, 1, ELECTION_PATH));
    await lightLamps(r, 'low_road', 145);
    await r.walk(along(966, 1045, 1, ELECTION_PATH));
    await pastBranch(r, 1045, 1070, 1100, 1);
    await ring(r, 'half_way_bar', 1100, 1200, 1000);
    await pastBranch(r, 1201, 1400, 1430, 1);
    await ring(r, 'crowle_bar', 1430, 1700, 1500);
    await r.walk(along(1701, DOWN.at - 5, 1));
    await r.mindSheep(DOWN);
    await r.walk([...along(DOWN.at + CROSSING_REACH, FORK_TILES.gallows - 2, 1), atBar('gallows', FORK_TILES.gallows)]);
    await r.swingBar();
    await r.walk(along(FORK_TILES.gallows + 4, 2148, -1, ELECTION_PATH));
    await lightLamps(r, 'dun', 145);
    await ring(r, 'quay_bar', 2156, 2320, 2150);
  },
];
