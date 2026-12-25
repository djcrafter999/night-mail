import { barPost, BRANCHES, PATH, type Point } from '../map-scripts/post_road.ts';
import { along, atBell, cleanSwap, OFFICES, toOffice } from './crew_plan.ts';
import { COMMON, CROSSING_REACH, DOWN, LAMB_LANE, shareOffice } from './lambing_plan.ts';
import { type Lamplighter, lightLamps } from './no_moon_plan.ts';

/** What a crew reads off the route strip and the road itself: what this run rolled. */
export interface Dealt {
  /** The way that is open at each fork. The coach goes the other way until its bar is swung. */
  readonly open: { readonly hobbs: 'high_road' | 'low_road'; readonly gallows: 'old_road' | 'new_cut' };
  /** The road tiles with a branch across them. Known once the coach has left. */
  readonly branches: () => readonly number[];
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

/** Lamps burn for 166 road tiles at 240 ms, and the body has to be off the bridge: lit with the coach this near, there is time to spare. */
const LAMPS_AHEAD = 110;
/** A bell rung with the coach this near opens the bar in time and keeps it open until the coach is there. */
const BELL_AHEAD = 150;

const BARS = [['hartle_bar', 150], ['nettle_bar', 650], ['half_way_bar', 1200], ['crowle_bar', 1700], ['quay_bar', 2320]] as const;
const [HOBBS_FORK, GALLOWS_CORNER] = [BRANCHES.low_road.from, BRANCHES.new_cut.from];

/** Dealer's Choice for a crew of five, on any road it deals. `twoBagsAt` are the villages whose office has two bags. */
export function dealersChoice(dealt: Dealt, twoBagsAt: readonly string[]): readonly ((r: Lamplighter) => Promise<void>)[] {
  const path = openPath(dealt.open);
  const mossfordForTwo = twoBagsAt.includes('mossford');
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
    // The bridges and the forks.
    async (r) => {
      await r.walk(along(0, 558, -1));
      await lightLamps(r, 'mossford', LAMPS_AHEAD);
      await r.walk([...along(566, HOBBS_FORK - 2, -1), atBar('hobbs', HOBBS_FORK)]);
      await r.swingBar();
      if (dealt.open.hobbs === 'low_road') {
        await r.walk(along(HOBBS_FORK + 4, 958, 1, path));
        await lightLamps(r, 'low_road', LAMPS_AHEAD);
        await r.walk(along(966, 1050, 1, path));
      } else await r.walk(along(HOBBS_FORK + 4, 1050, 1, path));
      await r.walk([...along(1050, GALLOWS_CORNER - 2, 1), atBar('gallows', GALLOWS_CORNER)]);
      await r.swingBar();
      await r.walk(along(GALLOWS_CORNER + 4, 2148, -1, path));
      await lightLamps(r, 'dun', LAMPS_AHEAD);
    },
    // The bags of Mossford and Crowle.
    async (r) => {
      await r.walk(along(0, OFFICES.mossford.at, -1));
      if (mossfordForTwo) await shareOffice(r, 'mossford', 'delivers');
      else await cleanSwap(r, 'mossford');
      await r.walk([...toOffice('mossford', -1).back, ...along(OFFICES.mossford.at, OFFICES.crowle.at, -1, path)]);
      await cleanSwap(r, 'crowle');
    },
    // The sheep of all three crossings with a mate, and Nettlecombe's bags between the first two.
    async (r) => {
      await r.walk(along(0, COMMON.at - 5, 1));
      await r.mindSheep(COMMON, 'second');
      await r.walk(along(COMMON.at + CROSSING_REACH, OFFICES.nettlecombe.at, 1));
      await cleanSwap(r, 'nettlecombe');
      await r.walk([...toOffice('nettlecombe', 1).back, ...along(OFFICES.nettlecombe.at, LAMB_LANE.at - 5, 1, path)]);
      await r.mindSheep(LAMB_LANE, 'second');
      await r.walk(along(LAMB_LANE.at + CROSSING_REACH, DOWN.at - 5, 1));
      await r.mindSheep(DOWN, 'second');
    },
    // The sheep of all three crossings, and Mossford's other bag when there is one.
    async (r) => {
      if (mossfordForTwo) {
        await r.walk(along(0, OFFICES.mossford.at, 1));
        await shareOffice(r, 'mossford', 'throws');
        await r.walk(along(OFFICES.mossford.at + 3, COMMON.at - 5, -1));
      } else await r.walk(along(0, COMMON.at - 5, -1));
      await r.mindSheep(COMMON);
      await r.walk(along(COMMON.at + CROSSING_REACH, LAMB_LANE.at - 5, -1, path));
      await r.mindSheep(LAMB_LANE);
      await r.walk(along(LAMB_LANE.at + CROSSING_REACH, DOWN.at - 5, -1));
      await r.mindSheep(DOWN);
    },
  ];
}
