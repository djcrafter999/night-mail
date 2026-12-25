import type { TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import type { Point } from '../map-scripts/post_road.ts';
import { Bag, GroundItem } from '@flagstone-engine/inventory/shared';
import type { Carrier } from './carrying_plan.ts';
import { along, type Runner } from './crew_plan.ts';
import type { ForkRunner } from './fork_plan.ts';
import { CROSSING_REACH, type Drover } from './lambing_plan.ts';
import type { Lamplighter } from './no_moon_plan.ts';

type Bot = Awaited<ReturnType<TestWorld['bot']>>;

/** The data of every event with a name that a bot has seen. */
export const eventsOf = (bot: Bot, name: string): unknown[] => bot.events().flatMap((e) => (e.name === name ? [e.data] : []));

/** A bot that plays a crew plan with the action key and its feet, ahead of a coach at this pace: night 1's, unless given. */
export function botRunner(world: TestWorld, bot: Bot, paceMs = 300): Runner {
  const act = async () => expect(await bot.intent('roadworks:action', {}), `${bot.name} at ${bot.self().x},${bot.self().y}`).toEqual({ ok: true });
  const leaves = (eventsOf(bot, 'run:coachLeaves')[0] as { atMs: number }).atMs / 50;
  const until = (tick: number) => bot.waitFor(() => world.tick >= tick, { timeoutTicks: 10_000, what: `tick ${tick}` });
  return {
    walk: async (tiles) => {
      for (const [x, y] of tiles) expect(await bot.moveTo(x, y), `${bot.name} to ${x},${y}`).toEqual({ ok: true });
    },
    act,
    dragBranch: async () => {
      await act();
      await until(world.tick + 81);
      await bot.intent('roadworks:release', {});
    },
    coachAt: (roadTile, part = 'leaders') => until(leaves + (roadTile + (part === 'body' ? 2 : 0)) * (paceMs / 50)),
  };
}

/** Road tiles before a crossing at which the coach is near enough for its sheep to matter: a sheep shooed sooner is back again. */
const WATCH_FROM = 20;

/** A bot for a night with sheep. It goes round whoever stands in its way, and minds a crossing by what it sees there. */
export function botDrover(world: TestWorld, bot: Bot, paceMs = 300): Drover {
  const runner = botRunner(world, bot, paceMs);
  const leaves = (eventsOf(bot, 'run:coachLeaves')[0] as { atMs: number }).atMs / 50;
  const walk = async (tiles: readonly Point[]): Promise<void> => {
    for (const [i, [x, y]] of tiles.entries()) {
      let result = await bot.moveTo(x, y);
      // A sheep on a tile on the way is no matter, but on the last one it has to be waited for.
      for (let tries = 0; !result.ok && i === tiles.length - 1 && tries < 20; tries++) {
        await world.advance({ ticks: 5 });
        result = await bot.moveTo(x, y);
      }
      if (i === tiles.length - 1) expect(result, `${bot.name} to ${x},${y}`).toEqual({ ok: true });
    }
  };
  return {
    ...runner,
    walk,
    coachAt: async (roadTile, part) => {
      await runner.coachAt(roadTile, part);
      // Said here, or the failure would be of whatever comes next on a road that is over.
      expect(eventsOf(bot, 'run:ended'), `${bot.name}, with the coach due on road tile ${roadTile}`).toEqual([]);
    },
    mindSheep: async (crossing, second) => {
      const { at, tile, from } = crossing;
      /** How far past the crossing's middle the coach's leaders are. */
      const coach = () => (world.tick - leaves) / (paceMs / 50) - at;
      await runner.coachAt(at - CROSSING_REACH - WATCH_FROM);
      let goal = '';
      while (coach() < CROSSING_REACH + 1) {
        const others = bot.entities().filter((e) => e.id !== bot.self().id);
        const me = from([bot.self().x, bot.self().y]);
        const near = others
          .filter((e) => e.name === 'Sheep')
          .map((e) => from([e.x, e.y]))
          .filter(({ past, depth }) => Math.abs(depth) <= 2 && past > coach() && past <= CROSSING_REACH)
          // The one that can soonest be in the horses' way: a sheep takes a tile in the time they take nearly two.
          .sort((a, b) => a.past + 2 * Math.abs(a.depth) - (b.past + 2 * Math.abs(b.depth)));
        if (near.some(({ past, depth }) => Math.abs(past - me.past) <= 1 && Math.abs(depth - me.depth) <= 1)) {
          await bot.intent('roadworks:action', {});
          goal = '';
          continue;
        }
        const sheep = near[second && near.length > 1 ? 1 : 0];
        // Beside the sheep, or a little ahead of the horses, and never on the coach's path.
        const ahead = Math.round(Math.min(CROSSING_REACH, Math.max(-CROSSING_REACH, coach()) + (second ? 9 : 4)));
        const goals = sheep
          ? [-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j) => ({ past: sheep.past + i, depth: sheep.depth + j })))
          : [{ past: ahead, depth: 1 }];
        const away = (to: { past: number; depth: number }) => Math.abs(to.past - me.past) + Math.abs(to.depth - me.depth);
        const [best] = goals
          .filter(({ past, depth }) => depth !== 0 && !others.some((e) => e.x === tile(past, depth)[0] && e.y === tile(past, depth)[1]))
          .sort((a, b) => away(a) - away(b));
        if (best !== undefined && `${best.past},${best.depth}` !== goal) {
          // Without waiting to be there: the sheep may be somewhere else by then.
          goal = `${best.past},${best.depth}`;
          const [x, y] = tile(best.past, best.depth);
          await bot.intent('core:moveTo', { x, y, floor: 0 });
        } else await world.advance({ ticks: 1 });
      }
    },
  };
}

/** The ticks a runner takes for a tile. */
const STEP_TICKS = 4;

/** The same with what one runner needs for a dog, or for two bags at an office. */
export function botCarrier(world: TestWorld, bot: Bot, paceMs: number): Carrier {
  const drover = botDrover(world, bot, paceMs);
  const leaves = (eventsOf(bot, 'run:coachLeaves')[0] as { atMs: number }).atMs / 50;
  const ticksPerTile = paceMs / 50;
  return {
    ...drover,
    drop: async () => {
      const slot = bot.self().get(Bag)?.slots.findIndex((s) => s !== null) ?? -1;
      expect(await bot.intent('inventory:drop', { bag: slot }), `${bot.name} drops a bag`).toEqual({ ok: true });
    },
    pickUp: async () => {
      const { x, y } = bot.self();
      const [bag] = bot.entities().filter((e) => e.get(GroundItem) != null && Math.max(Math.abs(e.x - x), Math.abs(e.y - y)) <= 1);
      expect(await bot.intent('inventory:pickUp', { entity: bag?.id }), `${bot.name} picks a bag up at ${x},${y}`).toEqual({ ok: true });
    },
    chaseCoach: async (from, side, path) => {
      let at = from;
      for (;;) {
        // The body is two road tiles behind the leaders. Half a second to spare.
        const bodyAt = (n: number) => leaves + (n + 2) * ticksPerTile;
        let level = at + 1;
        while (world.tick + (level - at) * STEP_TICKS + 10 > bodyAt(level)) level++;
        await drover.walk(along(at, level, side, path));
        at = level;
        if (world.tick <= bodyAt(level) + 2) break;
      }
      await drover.coachAt(at, 'body');
      await drover.act();
      return at;
    },
  };
}

/** The same for a night with a swing bar. */
export function botForkRunner(world: TestWorld, bot: Bot, paceMs: number): ForkRunner {
  return {
    ...botCarrier(world, bot, paceMs),
    swingBar: async () => {
      const swung = () => eventsOf(bot, 'roadworks:barSwung').length;
      const before = swung();
      expect(await bot.intent('roadworks:action', {}), `${bot.name} at the swing bar`).toEqual({ ok: true });
      await bot.waitFor(() => swung() > before, { timeoutTicks: 80, what: 'the bar to swing' });
      await bot.intent('roadworks:release', {});
    },
  };
}

/** The same for a night with bridge lamps. */
export function botLamplighter(world: TestWorld, bot: Bot, paceMs: number): Lamplighter {
  return {
    ...botForkRunner(world, bot, paceMs),
    lightLamp: async () => {
      const lit = () => eventsOf(bot, 'roadworks:lampLit').length;
      const before = lit();
      expect(await bot.intent('roadworks:action', {}), `${bot.name} at a bridge lamp`).toEqual({ ok: true });
      await bot.waitFor(() => lit() > before, { timeoutTicks: 60, what: 'the lamp to light' });
      await bot.intent('roadworks:release', {});
    },
  };
}
