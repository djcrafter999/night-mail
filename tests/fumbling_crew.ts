import { fileURLToPath } from 'node:url';
import { Bag, GroundItem } from '@flagstone-engine/inventory/shared';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { type RunScore, UNLOCK_PERCENT, UP_BAG } from '../modules/run/shared.ts';
import type { Point } from '../map-scripts/post_road.ts';
import { copyOf } from '../modules/shared/test_road.ts';
import { botDrover, eventsOf } from './bot_runner.ts';
import { along, atBell } from './crew_plan.ts';
import { type Rota, rotaFor } from './crew_rota.ts';
import { CROSSING_REACH } from './lambing_plan.ts';
import { CREW, DEALERS_CHOICE, ELECTION_NIGHT, NO_MOON, THE_FORK } from './late_nights_crew.ts';
import { openPath } from './late_nights_plan.ts';
import type { Lamplighter } from './no_moon_plan.ts';
import { playNight } from './play_night.ts';

/**
 * Crews that make mistakes, for tuning the nights (docs/balance.md). Each bot has its part of a crew plan, and
 * `chance` of a fumble at every job done with the action key. Half of the fumbles are jobs missed: the bot goes on as if
 * it were done. The other half are late, by 5 to 15 seconds. A mate who comes by a branch, bell, lamp or swing bar that
 * was missed, while it is of use, sees it in the lantern's light and does it. Nobody waits or turns back for one.
 */
type Bot = Awaited<ReturnType<TestWorld['bot']>>;

/** Thrown inside a plan once the coach has stopped or arrived. */
class RunOver extends Error {}

/** The five nights, and Dealer's Choice, which only the comparison of crew sizes plays. */
const NIGHTS = [
  { id: 'night-mail:night_1', night: 1, name: 'A Fine Night' },
  { id: 'night-mail:night_2', night: 2, name: 'Lambing Night' },
  THE_FORK,
  NO_MOON,
  ELECTION_NIGHT,
  DEALERS_CHOICE,
] as const;
export type CrewSize = 2 | 3 | 4 | 5;

/** A job on the road that somebody missed. */
interface Undone {
  /** Where it is done from. */
  readonly at: Point;
  readonly by: Bot;
  /** The ticks the action key is held for. None for a bell. */
  readonly ticks: number;
  /** The world's ticks between which doing it is of use. */
  readonly from: number;
  readonly to: number;
}
/** A lantern lights this many tiles on the darkest nights (R28). */
const IN_SIGHT = 3;
/** A lamp takes 2 seconds to light. */
const LAMP_TICKS = 42;
/** The tiles the bells are rung from. */
const BELLS = new Set((['hartle_bar', 'nettle_bar', 'half_way_bar', 'crowle_bar', 'quay_bar'] as const).map((bar) => atBell(bar).join()));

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
function fumbler(world: TestWorld, bot: Bot, paceMs: number, path: readonly Point[], chance: number, random: () => number, tally: Tally, undone: Set<Undone>): Lamplighter {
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
  /** The road tile nearest to where the bot is. */
  const roadTile = () => {
    const { x, y } = bot.self();
    const away = ([px, py]: Point) => Math.abs(px - x) + Math.abs(py - y);
    return path.reduce((best, tile, n) => (away(tile) < away(path[best] as Point) ? n : best), 0);
  };
  /** Leaves a job for whoever comes by. A bell or a lamp is of use only with the coach near, a branch or a swing bar at any time. */
  const miss = (ticks: number) => {
    const { x, y } = bot.self();
    const due = leaves + roadTile() * (paceMs / 50);
    const [first, last] = ticks === 0 ? [140, 40] : ticks === LAMP_TICKS ? [130, 15] : [Infinity, 15];
    undone.add({ at: [x, y], by: bot, ticks, from: due - first * (paceMs / 50), to: due - last * (paceMs / 50) - ticks });
  };
  /** Holds the action key for a job, and again if somebody or something broke the hold. */
  const hold = async (ticks: number) => {
    if (!(await tries())) return miss(ticks);
    for (let i = 0; i < 2; i++) {
      if (await press()) {
        await until(world.tick + ticks);
        await bot.intent('roadworks:release', {});
        return;
      }
      await until(world.tick + 10);
    }
  };
  /** Does what a mate missed, if it is in sight and of use. */
  const helpOut = async () => {
    const { x, y } = bot.self();
    for (const job of undone) {
      if (job.by === bot || Math.max(Math.abs(job.at[0] - x), Math.abs(job.at[1] - y)) > IN_SIGHT) continue;
      if (world.tick < job.from || world.tick > job.to) continue;
      undone.delete(job);
      await bot.moveTo(...job.at);
      if (job.ticks > 0) await hold(job.ticks);
      else if (await tries()) await press();
      else miss(0);
    }
  };
  const walk: Lamplighter['walk'] = async (tiles) => {
    for (const [i, [x, y]] of tiles.entries()) {
      check();
      await helpOut();
      let result = await bot.moveTo(x, y);
      for (let n = 0; !result.ok && i === tiles.length - 1 && n < 20; n++) {
        await until(world.tick + 5);
        result = await bot.moveTo(x, y);
      }
    }
    check();
  };
  const act = async () => {
    if (!(await tries())) {
      if (BELLS.has(`${bot.self().x},${bot.self().y}`)) miss(0);
      return;
    }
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
    lightLamp: () => hold(LAMP_TICKS),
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
  readonly score: number;
  readonly best: number;
  readonly lamp?: string;
}

/** A crew plays a night once. It has finished if the coach is at the quay with 60 percent of the bags aboard or delivered (R20). */
async function fumbledRun(world: TestWorld, night: (typeof NIGHTS)[number], size: CrewSize, chance: number, seed: number): Promise<FumbledRun> {
  const run = world.server.modules.use('run');
  const tally: Tally = { jobs: 0, missed: 0, late: 0 };
  const random = randoms(seed * 7919 + night.night * 101 + size);
  const undone = new Set<Undone>();
  let rota: Rota | undefined;
  const bots = await playNight(world, night, CREW.slice(0, size), async (bot, i) => {
    // On a rolled night this is the card as it was dealt to this copy of the road.
    const card = run.card(copyOf(world, bot));
    rota ??= rotaFor(card, size);
    try {
      await rota.runners[i]?.play(fumbler(world, bot, card.paceMs, openPath(card.forks), chance, random, tally, undone));
    } catch (error) {
      if (!(error instanceof RunOver)) throw error;
    }
  });
  const leader = bots[0] as Bot;
  const [{ stoppedAt }] = eventsOf(leader, 'run:ended') as [{ stoppedAt?: string }];
  const { aboard, delivered, bags, score, best, lamp } = run.score(copyOf(world, leader)) as RunScore;
  return {
    ...tally,
    finished: stoppedAt === undefined && (100 * (aboard + delivered)) / bags >= UNLOCK_PERCENT,
    ...(stoppedAt !== undefined && { stoppedAt }),
    ...(lamp !== undefined && { lamp }),
    score,
    best,
  };
}

const game = fileURLToPath(new URL('..', import.meta.url));
/** One job in ten goes wrong, unless `FUMBLE_CHANCE` says otherwise. */
const CHANCE = Number(process.env.FUMBLE_CHANCE ?? 0.1);
/** `FUMBLE_RUNS=60` plays that many runs a night and prints what came of them, for the tables in docs/balance.md. */
const RUNS = Number(process.env.FUMBLE_RUNS ?? 0);
const FROM = Number(process.env.FUMBLE_FROM ?? 1);
const MOST_RUNS = 12;
/** `FUMBLE_NIGHTS=4,5` plays only those. 6 is Dealer's Choice. */
const ONLY = (process.env.FUMBLE_NIGHTS ?? '1,2,3,4,5').split(',').map(Number);

/**
 * Tries needed are runs for each one finished: 3 at most on night 1 and 6 on the others (design.md, "Pacing targets").
 * So of 12 runs 4 or 2 have to finish, and no more are played once they have. The seeds are fixed, but any change to the
 * road deals the fumbles anew: if this fails after one, measure with `FUMBLE_RUNS` before changing a number.
 */
export function finishesInTime(size: CrewSize): void {
  for (const night of NIGHTS.filter(({ night: n }) => ONLY.includes(n))) {
    const tries = night.night === 1 ? 3 : 6;
    scenario(`a crew of ${size} that fumbles one job in ten finishes ${night.name} within ${tries} tries`, async (t) => {
      const needed = MOST_RUNS / tries;
      const runs: FumbledRun[] = [];
      const finished = () => runs.filter((run) => run.finished).length;
      while (RUNS > 0 ? runs.length < RUNS : finished() < needed && runs.length < MOST_RUNS) {
        const seed = FROM + runs.length;
        runs.push(await fumbledRun(await t.startGame(game, { seed }), night, size, CHANCE, seed));
      }
      const ends = new Map<string, number>();
      for (const { finished: ok, stoppedAt } of runs) {
        const end = stoppedAt ?? (ok ? 'finished' : 'at the quay with too few bags');
        ends.set(end, (ends.get(end) ?? 0) + 1);
      }
      const told = [...ends].sort((a, b) => b[1] - a[1]).map(([end, n]) => `${n} ${end}`).join(', ');
      const lamps = (['gold', 'brass', 'tin'] as const).map((lamp) => `${runs.filter((run) => run.lamp === lamp).length} ${lamp}`).join(', ');
      const most = Math.max(...runs.map(({ score }) => score));
      console.log(`${night.name}, a crew of ${size}, chance ${CHANCE}: ${finished()} of ${runs.length} runs finished (${told}); ${lamps}; best ${most} of ${runs[0]?.best}, ${Math.round(runs.reduce((n, { jobs }) => n + jobs, 0) / runs.length)} jobs`);
      if (RUNS === 0) expect(finished()).toBeGreaterThanOrEqual(needed);
    }, RUNS > 0 ? 3_600_000 : 180_000);
  }
}
