import { CRUMBS_KENNEL_AT, KENNEL, type Point } from '../map-scripts/post_road.ts';
import type { DealtCard } from '../modules/run/roll.ts';
import { nightLoad } from '../modules/run/crew_size.ts';
import { QUAY_POINTS } from '../modules/run/shared.ts';
import { along, atBell, atMailPost, beside, OFFICES, toOffice } from './crew_plan.ts';
import { atBar, openPath } from './late_nights_plan.ts';
import { COMMON, CROSSING_REACH, DOWN, LAMB_LANE } from './lambing_plan.ts';
import { type Lamplighter, lightLamps } from './no_moon_plan.ts';

/**
 * Deals a night's jobs out to a crew of any size, so that crews of two, three, four and five are compared by the same
 * rule (docs/balance.md) and not by how well somebody wrote each of their plans. Each job has the time it takes and the
 * time it must be started by. The rota is the one, of those a beam search finds, that scores the most and then leaves
 * the most time in hand.
 */
type Village = keyof typeof OFFICES;
type Load = ReturnType<typeof nightLoad>;

/** What one runner does at one place. Times are in seconds after the coach has left, road tiles as everywhere. */
interface Job {
  readonly name: string;
  /** The road tile it begins at. */
  readonly at: number;
  /** The latest it can begin. */
  readonly by: number;
  /** When it is over for a runner who begins it then, and the road tile it ends on. */
  readonly end: (start: number) => number;
  readonly to: number;
  /** The coach stops if it is not done. */
  readonly stops?: true;
  readonly points: number;
  readonly play: (r: Lamplighter, from: number, side: -1 | 1) => Promise<void>;
}
/** The ways to deal with one place, each a list of jobs for as many runners. */
type Place = { readonly at: number; readonly ways: readonly (readonly Job[])[] };

export interface Rota {
  /** What the run scores if nothing goes wrong, by the rules of R19. */
  readonly score: number;
  readonly runners: readonly { readonly jobs: readonly string[]; readonly play: (r: Lamplighter) => Promise<void> }[];
}

/** Seconds a tile of road takes, with the pause at each waypoint, and a tile of grass or lane. */
const [ROAD, LANE] = [0.165, 0.2];
/** What the plough on the way to Nettlecombe's office costs. */
const PLOUGH = 1.8;
const ACT = 0.15;
/** Where the spare bag of a village is thrown: before its limits, so that it does not bring the down bag with it. */
const SPARE_AT = -35;
/** The spare bag is out of the office before the coach is this near, and the other runner goes in after. */
const DOOR_FREE = -76;
/** A bag this far along the road from Hobb's End's office is out of Biscuit's sight. */
const OUT_OF_SIGHT = 9;
const BARS = [['hartle_bar', 150], ['nettle_bar', 650], ['half_way_bar', 1200], ['crowle_bar', 1700], ['quay_bar', 2320]] as const;
const BRIDGES = { mossford: 560, low_road: 960, dun: 2150 } as const;
const BRANCH_TILES: Readonly<Record<string, number>> = {
  branch_site_1: 480, branch_site_2: 620, branch_site_3: 1070, branch_site_4: 1260,
  branch_site_5: 1400, branch_site_6: 1650, branch_site_7: 1900, branch_site_8: 2290,
};
const FORK_TILES = { hobbs: 860, gallows: 1950 } as const;

/** Every place of a night, and the ways a crew can do what is wanted there. */
function placesOf(card: DealtCard, load: Load, crew: number): Place[] {
  const pace = card.paceMs / 1000;
  /** When the leaders are due on a road tile, and the body. */
  const leaders = (n: number) => n * pace;
  const body = (n: number) => (n + 2) * pace;
  const path = openPath(card.forks);
  const go = (r: Lamplighter, from: number, to: number, side: -1 | 1) => r.walk(along(from, to, side, path));
  const places: Place[] = [];
  const must = (job: Omit<Job, 'points' | 'stops'>) => places.push({ at: job.at, ways: [[{ ...job, points: 0, stops: true }]] });

  for (const [bar, gate] of BARS) {
    const rings = leaders(gate - 130);
    must({
      name: bar, at: gate - 2, by: leaders(gate - 75), to: gate + 1,
      end: (start) => Math.max(start + 0.6, rings) + 1,
      play: async (r, from, side) => {
        await r.walk([...along(from, gate - 2, side, path), atBell(bar)]);
        await r.coachAt(Math.max(0, gate - 130));
        await r.act();
      },
    });
  }
  for (const site of load.branchSites) {
    const n = BRANCH_TILES[site] as number;
    const seconds = load.dragMs / 1000 + 0.3;
    must({
      name: `branch ${n}`, at: n - 1, by: leaders(n - 12) - seconds, to: n + 1,
      end: (start) => Math.max(start, 0) + seconds,
      play: async (r, from, side) => {
        await go(r, from, n - 1, side);
        // It falls when the coach leaves.
        await r.coachAt(1);
        await r.dragBranch();
      },
    });
  }
  if (load.sheepPerCrossing > 0)
    for (const [name, crossing] of [['Mossford Common', COMMON], ['Lamb Lane', LAMB_LANE], ['Crowle Down', DOWN]] as const) {
      const minds = (second?: 'second'): Job => ({
        name: `sheep at ${name}`, at: crossing.at - 5, by: leaders(crossing.at - 15), to: crossing.at + CROSSING_REACH, stops: true,
        // A second pair of eyes is worth a little time in hand, and no bag.
        points: second ? 1 : 0,
        end: () => leaders(crossing.at + CROSSING_REACH + 1) + 2,
        play: async (r, from) => {
          // One on each side of the road, out of the other's way.
          await go(r, from, crossing.at - 5, second ? 1 : -1);
          await r.mindSheep(crossing, second);
        },
      });
      places.push({ at: crossing.at, ways: crew > 2 ? [[minds()], [minds(), minds('second')]] : [[minds()]] });
    }
  for (const fork of card.swingBars ?? []) {
    const n = FORK_TILES[fork];
    must({
      name: `${fork} fork`, at: n - 2, by: leaders(n - 12) - 3.5, to: n + 4,
      end: (start) => start + 4.2,
      play: async (r, from, side) => {
        await r.walk([...along(from, n - 2, side, path), atBar(fork, n)]);
        await r.swingBar();
      },
    });
  }
  if (card.features.includes('bridge_lamps'))
    for (const [bridge, n] of Object.entries(BRIDGES) as [keyof typeof BRIDGES, number][]) {
      if (bridge === 'low_road' && card.forks.hobbs !== 'low_road') continue;
      must({
        name: `${bridge} bridge`, at: n - 2, by: leaders(n - 60), to: n + 6,
        end: (start) => Math.max(start, leaders(n - 120)) + 6.5,
        play: async (r, from, side) => {
          await go(r, from, n - 2, side);
          await lightLamps(r, bridge, 120);
        },
      });
    }

  for (const village of Object.keys(OFFICES) as Village[]) {
    const two = load.upBags(village) === 2;
    places.push(load.mailPosts.includes(village) && !(village === 'hobbs_end' && load.biscuit) ? atPost(village, two) : atOffice(village, two));
  }
  return places.sort((a, b) => a.at - b.at);

  function atPost(village: Village, two: boolean): Place {
    const { roadTile, road, verge } = atMailPost(village);
    const { side } = OFFICES[village];
    const swap: Job = {
      name: `${village} post`, at: roadTile, by: body(roadTile) - 1.5, to: roadTile, points: 25,
      end: () => body(roadTile) + 1.5,
      play: async (r, from) => {
        await r.walk([...along(from, roadTile, side, path), verge]);
        await r.act();
        await r.walk([road]);
        await r.coachAt(roadTile, 'body');
        await r.act();
        await r.walk([verge]);
        await r.act();
        await r.walk([road]);
      },
    };
    const early = roadTile + SPARE_AT;
    const both: Job = {
      ...swap, name: `${village} post, both bags`, by: body(early) - 37 * ROAD - 1.5, points: 35,
      play: async (r, from) => {
        await r.walk([...along(from, roadTile, side, path), verge]);
        await r.act();
        await r.walk([road, ...along(early, roadTile, side, path).reverse(), beside(early, side, path)]);
        await r.coachAt(early, 'body');
        await r.act();
        await swap.play(r, early, side);
      },
    };
    return { at: roadTile, ways: two ? [[both], [swap]] : [[swap], []] };
  }

  /** The post at Hobb's End is in Biscuit's sight, so it is worked like the office when he is out. */
  function atOffice(village: Village, two: boolean): Place {
    const { at, side } = OFFICES[village];
    const post = load.mailPosts.includes(village) ? atMailPost(village) : undefined;
    const { there, back } = post ? { there: [post.verge], back: [post.road] } : toOffice(village, side);
    const dog = village === 'hobbs_end' && load.biscuit ? KENNEL : village === 'dunmere' && load.crumb ? CRUMBS_KENNEL_AT : undefined;
    const besideDog = dog && ([dog[0] + 1, dog[1] + 1] as Point);
    const trip = there.length * 0.05 + Math.abs((there.at(-1) as Point)[1] - (beside(at, side)[1])) * LANE + (village === 'nettlecombe' ? PLOUGH : 0);
    const inAndOut = 2 * trip + ACT + (dog ? 0.7 : 0);
    /** Where the bag changes hands. */
    const meets = village === 'hobbs_end' && dog ? at + OUT_OF_SIGHT : at;
    const alongTo = (meets - at) * ROAD;
    /** Where a bag is left lying while its runner pets the dog: out of his sight, on the way to the door. */
    const lane = there.map(([, y]) => y);
    const leaves: Point = village === 'hobbs_end' ? beside(meets, side) : [there[0]?.[0] as number, (lane[0] as number) + Math.sign((lane[1] as number) - (lane[0] as number)) * 3];
    const toDog = dog ? alongTo + Math.max(Math.abs(leaves[1] - dog[1]), 6) * LANE + 0.3 : 0;
    const pet = async (r: Lamplighter) => {
      if (besideDog === undefined) return;
      await r.walk([besideDog]);
      await r.act();
    };
    /** From the road at the office, out with a bag to the road again. */
    const fetch = async (r: Lamplighter) => {
      await pet(r);
      // From the dog straight on to the door: he sits for 10 seconds.
      await r.walk(besideDog === undefined || post ? there : there.filter(([, y]) => (y - besideDog[1]) * side > 0));
      await r.act();
      await r.walk(back);
    };
    const swapAndDeliver = async (r: Lamplighter) => {
      await r.coachAt(meets, 'body');
      await r.act();
      if (dog) {
        await r.walk([leaves]);
        await r.drop();
        await r.walk([beside(at, side)]);
        await pet(r);
        await r.walk([leaves]);
        await r.pickUp();
        await r.walk([beside(at, side)]);
      }
      await r.walk(there);
      if (post) await r.act();
      await r.walk(back);
    };
    const after = () => body(meets) + alongTo + 2 * trip + 2 * toDog + 0.6;
    const swap = (shares: boolean): Job => ({
      name: `${village} office`, at, by: body(meets) - inAndOut - alongTo - 0.5, to: at, points: 25, end: after,
      play: async (r, from) => {
        await go(r, from, at, side);
        if (shares) await r.coachAt(at + DOOR_FREE);
        await fetch(r);
        await r.walk([beside(meets, side)]);
        await swapAndDeliver(r);
      },
    });
    if (!two) return { at, ways: [[swap(false)], []] };
    const early = at + SPARE_AT;
    const toEarly = -SPARE_AT * ROAD;
    const throwSpare = async (r: Lamplighter) => {
      await r.walk([...along(early, at, side, path).reverse(), beside(early, side, path)]);
      await r.coachAt(early, 'body');
      await r.act();
    };
    const spare: Job = {
      name: `${village} spare`, at, by: Math.min(body(early) - toEarly, leaders(at + DOOR_FREE)) - inAndOut - 0.5, to: at, points: 10,
      end: () => body(early) + toEarly,
      play: async (r, from) => {
        await go(r, from, at, side);
        await fetch(r);
        await throwSpare(r);
        await go(r, early, at - 3, side === 1 ? -1 : 1);
      },
    };
    const both: Job = {
      name: `${village} office, both bags`, at, by: body(early) - toEarly - 2 * inAndOut - 2 * alongTo - 1, to: at, points: 35, end: after,
      play: async (r, from) => {
        await go(r, from, at, side);
        await fetch(r);
        await r.walk([beside(meets, side)]);
        // A bag on the ground is gone after 90 seconds (R7).
        await r.coachAt(Math.max(0, Math.ceil(meets - 75 / pace)));
        await r.drop();
        await r.walk([beside(at, side)]);
        await fetch(r);
        await throwSpare(r);
        await go(r, early, meets, side);
        await r.pickUp();
        await swapAndDeliver(r);
      },
    };
    return { at, ways: [[both], [spare, swap(true)], [swap(false)], []] };
  }
}

interface Runner { readonly free: number; readonly at: number; readonly jobs: readonly Job[] }
interface Dealing { readonly runners: readonly Runner[]; readonly worth: number }

const KEEP = 1500;
/** The least time in hand worth planning on, in seconds. */
const LEAST = 0.5;

/** What a job adds to a rota: its points, less what it risks by having little time in hand. */
const worthOf = ({ points, stops }: Job, inHand: number) => points - (stops ? 12 : 4) * Math.exp(-inHand / 6);

/** Who does what on a night, for a crew of this size. */
export function rotaFor(card: DealtCard, size: number, load: Load = nightLoad(card, size)): Rota {
  let dealings: Dealing[] = [{ runners: Array.from({ length: size }, () => ({ free: -29, at: 0, jobs: [] })), worth: 0 }];
  for (const { ways } of placesOf(card, load, size)) {
    const next = new Map<string, Dealing>();
    for (const dealing of dealings)
      for (const way of ways)
        for (const { runners, worth } of give(dealing, way, [])) {
          const key = runners.map(({ at, free }) => `${at},${Math.round(free)}`).sort().join(' ');
          const known = next.get(key);
          if (known === undefined || known.worth < worth) next.set(key, { runners, worth });
        }
    dealings = [...next.values()].sort((a, b) => b.worth - a.worth).slice(0, KEEP);
  }
  const [best] = dealings;
  if (best === undefined) throw new Error(`A crew of ${size} cannot do all that would stop the coach on ${card.name}.`);
  const bagPoints = best.runners.flatMap(({ jobs }) => jobs).reduce((sum, { points, stops }) => sum + (stops ? 0 : points), 0);
  const runners = best.runners.map(({ jobs }, i) => ({
    jobs: jobs.map(({ name }) => name),
    play: async (r: Lamplighter) => {
      let from = 0;
      for (const job of jobs) {
        await job.play(r, from, i % 2 === 0 ? 1 : -1);
        from = job.to;
      }
    },
  }));
  return { score: bagPoints + QUAY_POINTS, runners };
}

/** Every way to give each of these jobs to a runner of its own. */
function give(dealing: Dealing, [job, ...rest]: readonly Job[], taken: readonly number[]): Dealing[] {
  if (job === undefined) return [dealing];
  return dealing.runners.flatMap((runner, i) => {
    if (taken.includes(i) || runner.at > job.at) return [];
    const start = runner.free + (job.at - runner.at) * ROAD;
    const inHand = job.by - start;
    if (inHand < LEAST) return [];
    const runners = dealing.runners.with(i, { free: job.end(start), at: job.to, jobs: [...runner.jobs, job] });
    return give({ runners, worth: dealing.worth + worthOf(job, inHand) }, rest, [...taken, i]);
  });
}
