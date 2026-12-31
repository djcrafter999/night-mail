import { fileURLToPath } from 'node:url';
import { Bag, GroundItem } from '@flagstone-engine/inventory/shared';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { UNLOCK_PERCENT, UP_BAG } from '../modules/run/shared.ts';
import { copyOf } from '../modules/shared/test_road.ts';
import { botDrover, eventsOf } from './bot_runner.ts';
import { along, cleanSwap, cleanSwapAtPost, pastBranch, toOffice } from './crew_plan.ts';
import { FORK_FOR_TWO } from './fork_plan.ts';
import { CROSSING_REACH, LAMBING_FOR_FIVE, LAMBING_FOR_TWO, ring } from './lambing_plan.ts';
import { dealtOn } from './dealt.ts';
import { CREW, ELECTION_NIGHT, NO_MOON, THE_FORK } from './late_nights_crew.ts';
import { type Dealt, ELECTION_FOR_TWO, lateNightForFive } from './late_nights_plan.ts';
import { type Lamplighter, NO_MOON_FOR_TWO } from './no_moon_plan.ts';
import { playNight } from './play_night.ts';

/**
 * Crews that make mistakes, for tuning the nights (docs/balance.md). Each bot has its part of a crew plan, and
 * `chance` of a fumble at every job done with the action key. Half of the fumbles are jobs missed: the bot goes on as if
 * it were done. The other half are late, by 5 to 15 seconds. Nobody does a mate's job for them.
 */
type Bot = Awaited<ReturnType<TestWorld['bot']>>;
type Plan = readonly ((r: Lamplighter) => Promise<void>)[];

/** Thrown inside a plan once the coach has stopped or arrived. */
class RunOver extends Error {}

/** Night 1 for a crew of two, who use the mail posts of Nettlecombe, Crowle and Dunmere (R21). */
const FINE_NIGHT_FOR_TWO: Plan = [
  async (r) => {
    await ring(r, 'hartle_bar', 0, 150, 0);
    await r.walk(along(151, 330, -1));
    await cleanSwap(r, 'mossford');
    await r.walk(toOffice('mossford', -1).back);
    await pastBranch(r, 330, 1070, 1130, -1);
    await cleanSwap(r, 'hobbs_end');
    await r.walk(toOffice('hobbs_end', -1).back);
    await cleanSwapAtPost(r, 'crowle', 1130);
    await r.walk(along(1532, 1830, 1));
    await cleanSwap(r, 'thrush_hill');
    await r.walk(toOffice('thrush_hill', 1).back);
    await ring(r, 'quay_bar', 1830, 2320, 2200);
  },
  async (r) => {
    await pastBranch(r, 0, 480, 640, 1);
    await ring(r, 'nettle_bar', 640, 650, 500);
    await cleanSwapAtPost(r, 'nettlecombe', 651);
    await ring(r, 'half_way_bar', 732, 1200, 1100);
    await ring(r, 'crowle_bar', 1201, 1700, 1600);
    await cleanSwapAtPost(r, 'dunmere', 1701);
  },
];
/** Night 1 for a crew of five: Lambing Night's plan, with the branches where they fell. */
const fineNightForFive = (dealt: Dealt): Plan => [...LAMBING_FOR_FIVE.slice(0, 4), ...lateNightForFive(dealt).slice(0, 1)];

/** The five nights, and the plans of a crew of two and of five. */
const NIGHTS = [
  { id: 'night-mail:night_1', night: 1, name: 'A Fine Night', paceMs: 300, two: () => FINE_NIGHT_FOR_TWO, five: fineNightForFive },
  { id: 'night-mail:night_2', night: 2, name: 'Lambing Night', paceMs: 300, two: () => LAMBING_FOR_TWO, five: () => LAMBING_FOR_FIVE },
  { ...THE_FORK, two: () => FORK_FOR_TWO, five: lateNightForFive },
  { ...NO_MOON, two: () => NO_MOON_FOR_TWO, five: lateNightForFive },
  { ...ELECTION_NIGHT, two: () => ELECTION_FOR_TWO, five: lateNightForFive },
] as const;

/** Numbers from 0 to 1 that only depend on the seed (mulberry32). */
function randoms(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Tally { jobs: number; missed: number; late: number }

/** One of the crew. Unlike the bots of the other tests it takes no as an answer: what cannot be done any more is left. */
function fumbler(world: TestWorld, bot: Bot, paceMs: number, chance: number, random: () => number, tally: Tally): Lamplighter {
  const road = copyOf(world, bot);
  const coach = world.server.modules.use('coach');
  const drover = botDrover(world, bot, paceMs);
  const leaves = (eventsOf(bot, 'run:coachLeaves')[0] as { atMs: number }).atMs / 50;
  const over = () => (coach.status(road)?.state ?? 'moving') !== 'moving';
  const check = () => {
    if (over()) throw new RunOver();
  };
  const until = async (tick: number) => {
    await bot.waitFor(() => over() || world.tick >= tick, { timeoutTicks: 20_000, what: `tick ${tick}` });
    check();
  };
  const press = async () => (await bot.intent('roadworks:action', {})).ok;
  const held = () => {
    const slots = bot.self().get(Bag)?.slots ?? [];
    const slot = slots.findIndex((s) => s !== null);
    return { slot, item: slots[slot]?.item as string | undefined };
  };
  const drop = async () => {
    const { slot } = held();
    if (slot >= 0) await bot.intent('inventory:drop', { bag: slot });
  };
  /** Whether the bot does the job at all, after losing the time a late one costs. */
  const tries = async (): Promise<boolean> => {
    check();
    tally.jobs++;
    if (random() >= chance) return true;
    if (random() < 0.5) {
      tally.missed++;
      return false;
    }
    tally.late++;
    await until(world.tick + Math.round((5 + 10 * random()) * 20));
    return true;
  };
  /** Holds the action key for a job, and again if somebody or something broke the hold. */
  const hold = async (ticks: number) => {
    if (!(await tries())) return;
    for (let i = 0; i < 2; i++) {
      if (await press()) {
        await until(world.tick + ticks);
        await bot.intent('roadworks:release', {});
        return;
      }
      await until(world.tick + 10);
    }
  };
  const walk: Lamplighter['walk'] = async (tiles) => {
    for (const [i, [x, y]] of tiles.entries()) {
      check();
      let result = await bot.moveTo(x, y);
      for (let n = 0; !result.ok && i === tiles.length - 1 && n < 20; n++) {
        await until(world.tick + 5);
        result = await bot.moveTo(x, y);
      }
    }
    check();
  };
  const act = async () => {
    if (!(await tries())) return;
    for (let i = 0; i < 3; i++) {
      if (await press()) return;
      // A village's bag that missed its village is no good to anyone, and fills the hands.
      const { item } = held();
      if (item !== undefined && item !== UP_BAG) await drop();
      await until(world.tick + 5);
    }
  };
  const coachAt: Lamplighter['coachAt'] = (roadTile, part = 'leaders') => until(leaves + (roadTile + (part === 'body' ? 2 : 0)) * (paceMs / 50));
  return {
    walk,
    act,
    coachAt,
    drop,
    dragBranch: () => hold(81),
    swingBar: () => hold(62),
    lightLamp: () => hold(42),
    pickUp: async () => {
      const { x, y } = bot.self();
      const bag = bot.entities().find((e) => e.get(GroundItem) != null && Math.max(Math.abs(e.x - x), Math.abs(e.y - y)) <= 1);
      if (bag !== undefined) await bot.intent('inventory:pickUp', { entity: bag.id });
    },
    mindSheep: async (crossing, second) => {
      await until(leaves + (crossing.at - CROSSING_REACH - 20) * (paceMs / 50));
      if (await tries()) await drover.mindSheep(crossing, second);
      check();
    },
    chaseCoach: async (from, side, path) => {
      const bodyAt = (n: number) => leaves + (n + 2) * (paceMs / 50);
      let at = from;
      do {
        let level = at + 1;
        while (world.tick + (level - at) * 4 + 10 > bodyAt(level) && level < 2390) level++;
        // Too far behind to be worth it before the next job.
        if (level - at > 400) return at;
        await walk(along(at, level, side, path));
        at = level;
      } while (world.tick > bodyAt(at) + 2);
      await coachAt(at, 'body');
      await act();
      return at;
    },
  };
}

interface FumbledRun extends Tally {
  readonly finished: boolean;
  readonly stoppedAt?: string;
  readonly percent: number;
  readonly seconds: number;
}

/** A new crew plays a night once. It has finished if the coach is at the quay with 60 percent of the bags aboard or delivered (R20). */
async function fumbledRun(world: TestWorld, night: (typeof NIGHTS)[number], size: 2 | 5, chance: number, seed: number): Promise<FumbledRun> {
  const { paceMs, two, five, ...card } = night;
  const planFor: (dealt: Dealt) => Plan = size === 2 ? two : five;
  const tally: Tally = { jobs: 0, missed: 0, late: 0 };
  const random = randoms(seed * 7919 + night.night * 101 + size);
  let plans: Plan | undefined;
  const bots = await playNight(world, card, CREW.slice(0, size), async (bot, i) => {
    plans ??= planFor(dealtOn(world, bot));
    try {
      await plans[i]?.(fumbler(world, bot, paceMs, chance, random, tally));
    } catch (error) {
      if (!(error instanceof RunOver)) throw error;
    }
  });
  const leader = bots[0] as Bot;
  const [result] = eventsOf(leader, 'run:ended') as [{ stoppedAt?: string; aboard: number; delivered: number }];
  const [{ atMs }] = eventsOf(leader, 'run:coachLeaves') as [{ atMs: number }];
  const bags = world.server.modules.use('run').score(copyOf(world, leader))?.bags ?? 0;
  const percent = (100 * (result.aboard + result.delivered)) / bags;
  return {
    ...tally,
    finished: result.stoppedAt === undefined && percent >= UNLOCK_PERCENT,
    ...(result.stoppedAt === undefined ? {} : { stoppedAt: result.stoppedAt }),
    percent,
    seconds: world.tick / 20 - atMs / 1000,
  };
}

const game = fileURLToPath(new URL('..', import.meta.url));
/** One job in ten goes wrong, unless `FUMBLE_CHANCE` says otherwise. */
const CHANCE = Number(process.env.FUMBLE_CHANCE ?? 0.1);
/** `FUMBLE_RUNS=60` plays that many runs a night and prints what came of them, for the tables in docs/balance.md. */
const RUNS = Number(process.env.FUMBLE_RUNS ?? 0);
const MOST_RUNS = 12;

/**
 * Tries needed are runs for each one finished: 3 at most on night 1 and 6 on the others (design.md, "Pacing targets").
 * So of 12 runs 4 or 2 have to finish, and no more are played once they have. The seeds are fixed, but any change to the
 * road deals the fumbles anew: if this fails after one, measure with `FUMBLE_RUNS` before changing a number.
 */
export function finishesInTime(size: 2 | 5): void {
  for (const night of NIGHTS) {
    const tries = night.night === 1 ? 3 : 6;
    scenario(`a crew of ${size} that fumbles one job in ten finishes ${night.name} within ${tries} tries`, async (t) => {
      const needed = MOST_RUNS / tries;
      const runs: FumbledRun[] = [];
      const finished = () => runs.filter((run) => run.finished).length;
      while (RUNS > 0 ? runs.length < RUNS : finished() < needed && runs.length < MOST_RUNS) {
        const seed = runs.length + 1;
        runs.push(await fumbledRun(await t.startGame(game, { seed }), night, size, CHANCE, seed));
      }
      const ends = new Map<string, number>();
      for (const { finished: ok, stoppedAt } of runs) {
        const end = stoppedAt ?? (ok ? 'finished' : 'at the quay with too few bags');
        ends.set(end, (ends.get(end) ?? 0) + 1);
      }
      const told = [...ends].sort((a, b) => b[1] - a[1]).map(([end, n]) => `${n} ${end}`).join(', ');
      console.log(`${night.name}, a crew of ${size}, chance ${CHANCE}: ${finished()} of ${runs.length} runs finished (${told})`);
      if (RUNS === 0) expect(finished()).toBeGreaterThanOrEqual(needed);
    }, RUNS > 0 ? 3_600_000 : 180_000);
  }
}
