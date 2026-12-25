import { fileURLToPath } from 'node:url';
import type { EntityId } from '@flagstone-engine/schema';
import { type MapInstance, Position } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { BRANCHES, barPost, PATH, type Point } from '../map-scripts/post_road.ts';
import type {} from '../modules/calls/shared.ts';
import { calls } from '../modules/calls/client.ts';
import { coach as coachClient } from '../modules/coach/client.ts';
import { roadworks as roadworksClient } from '../modules/roadworks/client.ts';
import { run } from '../modules/run/client.ts';
import type { NightCard } from '../modules/run/night_card.ts';
import { startWithCard } from '../modules/shared/test_cards.ts';
import { browserOf } from '../modules/shared/test_client.ts';
import { sharedRoad } from '../modules/shared/test_road.ts';
import { eventsOf } from './bot_runner.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const ROAD = 'night-mail:post_road';
const SECOND = 20;
type Bot = Awaited<ReturnType<TestWorld['bot']>>;
type Start = Parameters<Parameters<typeof scenario>[1]>[0]['startGame'];

/** Nothing on the road but forks, and a coach at one tile a tick. */
const BARE: Partial<NightCard> = { features: ['swing_bars'], branchSites: [], paceMs: 50, swingBars: ['hobbs'] };

/** The two forks. By road tile, `ways` has the tiles of each way, the coach's usual one first. */
const FORKS = {
  hobbs: { from: BRANCHES.low_road.from, washout: 1000, names: ['high_road', 'low_road'], other: BRANCHES.low_road.path },
  gallows: { from: BRANCHES.new_cut.from, washout: 2050, names: ['old_road', 'new_cut'], other: BRANCHES.new_cut.path },
} as const;
type ForkId = keyof typeof FORKS;
const tileOf = (fork: ForkId, otherWay: boolean, n: number): Point =>
  (otherWay ? FORKS[fork].other[n - FORKS[fork].from] : PATH[n]) as Point;

async function onRoad(startGame: Start, card: Partial<NightCard> = {}) {
  const world = await sharedRoad(startWithCard(startGame, { ...BARE, ...card }));
  const alice = await world.bot('alice', { history: 40_000 });
  const road = world.instance(ROAD) as MapInstance;
  const [roadworks, coach] = [world.server.modules.use('roadworks'), world.server.modules.use('coach')];
  const put = async (bot: Bot, [x, y]: Point): Promise<void> => {
    expect(world.command(`teleport ${bot.name} ${x} ${y} 0 ${ROAD}`)).toMatchObject({ ok: true });
    await bot.waitFor(() => bot.mapId() === ROAD && bot.self().x === x && bot.self().y === y);
  };
  /** Which way a fork's bar would send the coach. */
  const otherWay = (fork: ForkId = 'hobbs') => roadworks.bars(road).find((bar) => bar.fork === `fork_${fork}`)?.otherWay;
  /** Sends the coach off and waits until its leaders are on a road tile. */
  const coachTo = async (tile: number): Promise<void> => {
    if (coach.status(road) === undefined) coach.startOnRoad(road, 50);
    while ((coach.status(road)?.tile ?? 0) < tile && coach.status(road)?.state === 'moving') await world.advance({ ticks: 1 });
    expect(coach.status(road)?.tile).toBe(tile);
  };
  const leadersAt = (): Point => {
    const at = road.entities.get(coach.status(road)?.entities[0] as EntityId, Position);
    return [at?.x ?? NaN, at?.y ?? NaN];
  };
  const swing = (fork: ForkId = 'hobbs'): void => {
    for (const bar of roadworks.bars(road)) if (bar.fork === `fork_${fork}`) roadworks.swingBar(road, bar.entity);
  };
  return { world, alice, road, roadworks, coach, put, otherWay, coachTo, leadersAt, swing };
}
const press = (bot: Bot) => bot.intent('roadworks:action', {});
const release = (bot: Bot) => bot.intent('roadworks:release', {});

/** Tiles beside the post: one to the west of it and one to the south. */
const [POST_X, POST_Y] = barPost('hobbs');
const BESIDE_POST: Point = [POST_X - 1, POST_Y];
const BELOW_POST: Point = [POST_X, POST_Y + 1];

for (const fork of ['hobbs', 'gallows'] as const)
  for (const open of [0, 1] as const) {
    const { from, washout, names, other } = FORKS[fork];
    const card: Partial<NightCard> = {
      swingBars: [fork],
      forks: { hobbs: 'high_road', gallows: 'old_road', [fork]: names[open] },
    };
    const openIsOther = open === 1;

    scenario(`R17: with only the ${names[open]} open, a bar left alone sends the coach to the washout, which stops it`, async (t) => {
      const { world, alice, road, coach, put, otherWay, coachTo, leadersAt } = await onRoad(t.startGame, card);
      await put(alice, [PATH[0]?.[0] as number, (PATH[0]?.[1] as number) + 3]);
      expect(otherWay(fork)).toBe(!openIsOther);
      await coachTo(washout - 1);
      expect(leadersAt()).toEqual(tileOf(fork, !openIsOther, washout - 1));
      await world.advance({ ticks: 2 });
      const place = `the washout at ${fork === 'hobbs' ? "Hobb's Fork" : 'Gallows Corner'}`;
      expect(coach.status(road)).toMatchObject({ state: 'stopped', tile: washout - 1, otherWay: !openIsOther, stoppedAt: place });
      expect(eventsOf(alice, 'run:ended')).toMatchObject([{ stoppedAt: place }]);
    });

    scenario(`R17: once the bar is swung the coach takes the ${names[open]}, and comes to the quay`, async (t) => {
      const { road, coach, otherWay, coachTo, leadersAt, swing } = await onRoad(t.startGame, card);
      swing(fork);
      expect(otherWay(fork)).toBe(openIsOther);
      await coachTo(from);
      const seen: Point[] = [];
      const until = from + other.length - 1;
      for (let n = from; n <= until; n++) {
        await coachTo(n);
        seen.push(leadersAt());
        expect(coach.status(road)?.otherWay, `road tile ${n}`).toBe(openIsOther && n > from && n < until);
      }
      expect(seen).toEqual(Array.from({ length: other.length }, (_, i) => tileOf(fork, openIsOther, from + i)));
      await coachTo(2400);
    });
  }

scenario('R17: the bar can be swung up to the tick the leaders are on the fork, and not after', async (t) => {
  const { world, alice, put, otherWay, coachTo, leadersAt, swing } = await onRoad(t.startGame);
  await put(alice, BESIDE_POST);
  await coachTo(859);
  expect(otherWay()).toBe(true);
  swing();
  await coachTo(860);
  // Too late: nobody can move it, and even if it moved the coach would not turn.
  expect(await press(alice)).toEqual({ ok: false, code: 'nothing_here' });
  swing();
  expect(otherWay()).toBe(true);
  await coachTo(880);
  expect(leadersAt()).toEqual(tileOf('hobbs', false, 880));
  await world.advance({ ticks: 1 });
});

scenario('R17: a hold that is not done when the leaders come to the fork is lost', async (t) => {
  const { world, alice, put, otherWay, coachTo } = await onRoad(t.startGame);
  await put(alice, BESIDE_POST);
  await coachTo(830);
  expect(await press(alice)).toEqual({ ok: true });
  await world.advance({ seconds: 5 });
  expect(otherWay()).toBe(true);
});

scenario('R17: one player swings the bar in 3 seconds, and not a tick sooner', async (t) => {
  const { world, alice, road, put, otherWay } = await onRoad(t.startGame);
  await put(alice, BESIDE_POST);
  expect(await press(alice)).toEqual({ ok: true });
  const pressed = road.tick;
  await world.advance({ ticks: 3 * SECOND - 1 });
  expect(otherWay()).toBe(true);
  await world.advance({ ticks: 1 });
  expect(road.tick - pressed).toBe(3 * SECOND);
  expect(otherWay()).toBe(false);
  expect(eventsOf(alice, 'roadworks:barSwung')).toMatchObject([{ at: { x: POST_X, y: POST_Y } }]);
  // One hold swings it once. Another puts it back.
  await world.advance({ seconds: 4 });
  expect(otherWay()).toBe(false);
  await release(alice);
  await press(alice);
  await world.advance({ ticks: 3 * SECOND });
  expect(otherWay()).toBe(true);
});

scenario('R17: letting go of the bar loses the count', async (t) => {
  const { world, alice, put, otherWay } = await onRoad(t.startGame);
  await put(alice, BESIDE_POST);
  await press(alice);
  await world.advance({ ticks: 3 * SECOND - 2 });
  await release(alice);
  await world.advance({ seconds: 3 });
  expect(otherWay()).toBe(true);
});

scenario('R17: two together swing the bar in 1 second, one at its post and one at its far end', async (t) => {
  const { world, alice, road, roadworks, put, otherWay } = await onRoad(t.startGame);
  const bob = await world.bot('bob');
  const far = roadworks.bars(road)[0]?.tiles.reduce((a, b) => (Math.hypot(b.x - POST_X, b.y - POST_Y) > Math.hypot(a.x - POST_X, a.y - POST_Y) ? b : a));
  if (far === undefined) throw new Error('There is no bar.');
  await put(alice, BESIDE_POST);
  // Beyond the end of the bar, out of reach of the post.
  await put(bob, [far.x + Math.sign(far.x - POST_X), far.y + Math.sign(far.y - POST_Y)]);
  expect(await Promise.all([press(alice), press(bob)])).toEqual([{ ok: true }, { ok: true }]);
  await world.advance({ ticks: SECOND - 1 });
  expect(otherWay()).toBe(true);
  await world.advance({ ticks: 1 });
  expect(otherWay()).toBe(false);
});

for (const apart of [0, 10])
  scenario(`R17: two beside the post swing the bar once, ${apart === 0 ? 'pressing at the same time' : 'one pressing half a second after the other'}`, async (t) => {
    const { world, alice, put, otherWay } = await onRoad(t.startGame);
    const bob = await world.bot('bob');
    await put(alice, BESIDE_POST);
    await put(bob, BELOW_POST);
    await press(alice);
    await world.advance({ ticks: apart });
    await press(bob);
    await world.advance({ ticks: SECOND });
    expect(otherWay()).toBe(false);
    // Both still hold the key, and that does not put it back.
    await world.advance({ seconds: 4 });
    expect(otherWay()).toBe(false);
    expect(eventsOf(alice, 'roadworks:barSwung')).toHaveLength(1);
  });

scenario('R17: the bar lies right across the way the coach does not take, and leaves the other clear', async (t) => {
  const { road, roadworks, swing } = await onRoad(t.startGame, { swingBars: ['hobbs', 'gallows'] });
  for (const fork of ['hobbs', 'gallows'] as const)
    for (const swung of [false, true]) {
      if (swung) swing(fork);
      const bar = roadworks.bars(road).find((b) => b.fork === `fork_${fork}`);
      if (bar === undefined) throw new Error(`No bar at ${fork}.`);
      expect(bar.otherWay).toBe(!swung);
      const closed = tileOf(fork, !bar.otherWay, FORKS[fork].from + 2);
      expect(bar.tiles[1]).toMatchObject({ x: closed[0], y: closed[1] });
      for (const { x, y } of [...bar.tiles, bar.post]) expect(road.grid.blocksMove(x, y)).toBe(true);
      const [ox, oy] = tileOf(fork, bar.otherWay, FORKS[fork].from + 2);
      for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as const)
        expect(road.grid.blocksMove(ox + dx, oy + dy), `${fork} ${ox + dx},${oy + dy}`).toBe(false);
    }
});

scenario('R17: a washout cannot be cleared, and a runner can go round it', async (t) => {
  const { world, alice, road, put } = await onRoad(t.startGame);
  const { low_road } = BRANCHES;
  const [x, y] = low_road.path[1000 - low_road.from] as Point;
  const lies = () => [-1, 0, 1].map((i) => road.grid.blocksMove(x, y + i));
  expect(lies()).toEqual([true, true, true]);
  await put(alice, [x + 1, y]);
  expect(await press(alice)).toEqual({ ok: false, code: 'nothing_here' });
  await world.advance({ seconds: 5 });
  expect(lies()).toEqual([true, true, true]);
  expect(await alice.moveTo(x - 5, y)).toEqual({ ok: true });
});

scenario('R17: a fork without a bar is fixed: nothing stands there, and the coach takes the open way', async (t) => {
  const { road, roadworks, coachTo, leadersAt } = await onRoad(t.startGame, {
    features: [],
    swingBars: [],
    forks: { hobbs: 'low_road', gallows: 'new_cut' },
  });
  expect(roadworks.bars(road)).toEqual([]);
  for (const fork of ['hobbs', 'gallows'] as const) {
    const [x, y] = barPost(fork);
    expect(road.grid.blocksMove(x, y)).toBe(false);
    await coachTo(FORKS[fork].washout);
    expect(leadersAt()).toEqual(tileOf(fork, true, FORKS[fork].washout));
  }
  await coachTo(2400);
});

scenario("the strip shows the coach's lamp on the way it took, and a call at the bar names the fork", async (t) => {
  const { world, alice, put, coachTo } = await onRoad(t.startGame);
  await put(alice, BELOW_POST);
  const { client, catchUp } = browserOf(world, alice, [coachClient, run, roadworksClient, calls].map((part) => [part, {}]));
  const strip = () => {
    catchUp();
    return client.use('calls').strip();
  };
  expect(await alice.intent('calls:call', { call: 'night-mail:call_mine' })).toEqual({ ok: true });
  await world.advance({ ticks: 1 });
  expect(strip()?.calls).toMatchObject([{ text: "Hobb's Fork: alice", roadTile: 860, otherWay: false }]);
  await coachTo(998);
  const { coach, coachOtherWay } = strip() ?? {};
  // The alarm for the washout began 12 tiles before it.
  expect(coach).toBeGreaterThanOrEqual(988);
  expect(coachOtherWay).toBe(true);
});

scenario('the guard shouts for the bar as he nears a fork that is set wrong, and not when it is right', async (t) => {
  for (const right of [false, true]) {
    const { alice, put, coachTo, swing } = await onRoad(t.startGame);
    await put(alice, [POST_X + 6, POST_Y - 6]);
    if (right) swing();
    await coachTo(870);
    const shouts = (eventsOf(alice, 'calls:barked') as { occasion: string }[]).filter(({ occasion }) => occasion === 'alarm_bar');
    expect(shouts).toHaveLength(right ? 0 : 1);
  }
});
