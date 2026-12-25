import { fileURLToPath } from 'node:url';
import { Bag, GroundItem } from '@flagstone-engine/inventory/shared';
import type { EntityId } from '@flagstone-engine/schema';
import { type MapInstance, Name, Position } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { PATH, type Point, signs } from '../map-scripts/post_road.ts';
import type {} from '../modules/coach/shared.ts';
import type {} from '../modules/roadworks/shared.ts';
import type {} from '../modules/run/shared.ts';
import { sharedRoad } from '../modules/shared/test_road.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const ROAD = 'night-mail:post_road';
const UP = 'night-mail:bag_up';
const MOSSFORD = 'night-mail:bag_mossford';
type Bot = Awaited<ReturnType<TestWorld['bot']>>;

const tile = (n: number): Point => PATH[n] as Point;
const carried = (bot: Bot): string | undefined => bot.self().get(Bag)?.slots[0]?.item;
const eventsOf = (bot: Bot, name: string): unknown[] => bot.events().flatMap((e) => (e.name === name ? [e.data] : []));

/** The coach on the open road, and what the tests do with it. */
function setUp(world: TestWorld) {
  const road = world.instance(ROAD) as MapInstance;
  const { coach, roadworks, run, inventory } = {
    coach: world.server.modules.use('coach'),
    roadworks: world.server.modules.use('roadworks'),
    run: world.server.modules.use('run'),
    inventory: world.server.modules.use('inventory'),
  };
  for (const gate of roadworks.gates(road)) roadworks.clear(road, gate.tiles);
  for (const { entity } of roadworks.branches(road)) roadworks.clearBranch(road, entity);
  const bodyTile = () => (coach.status(road)?.tile ?? 0) - 2;
  return {
    road,
    run,
    coach,
    bodyTile,
    /** Runs until the body stands on a road tile. */
    bodyAt: async (n: number): Promise<void> => {
      while (bodyTile() < n && coach.status(road)?.state === 'moving') await world.advance({ ticks: 1 });
      expect(bodyTile()).toBe(n);
    },
    give: (bot: Bot, item: string) => expect(inventory.give(bot.self().id as EntityId, item)).toBe(0),
    put: async (bot: Bot, [x, y]: Point): Promise<void> => {
      expect(world.command(`teleport ${bot.name} ${x} ${y} 0 ${ROAD}`)).toMatchObject({ ok: true });
      await bot.waitFor(() => bot.mapId() === ROAD && bot.self().x === x && bot.self().y === y);
    },
    lying: () =>
      road.entities.with(GroundItem).map((id) => {
        const { x, y } = road.entities.get(id, Position) as { x: number; y: number };
        return { item: road.entities.get(id, GroundItem)?.item, x, y };
      }),
  };
}
const act = (bot: Bot) => bot.intent('roadworks:action', {});

scenario('R9: an up bag goes aboard outside any village, from within 1 tile of the body only', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { road, run, coach, bodyAt, give, put } = setUp(world);
  const alice = await world.bot('alice');
  const bob = await world.bot('bob');
  // The road runs east here: alice stands on its edge, bob on the verge behind her.
  const [x, y] = tile(30);
  await put(alice, [x, y + 1]);
  await put(bob, [x, y + 2]);
  give(alice, UP);
  give(bob, UP);
  expect(run.coachBags(road)).toBeUndefined();
  coach.startOnRoad(road, 300);

  // The leaders are beside her, the body is not.
  await bodyAt(28);
  expect(await act(alice)).toEqual({ ok: false, code: 'nothing_here' });
  await bodyAt(30);
  expect(await act(bob)).toEqual({ ok: false, code: 'nothing_here' });
  expect(await act(alice)).toEqual({ ok: true });
  await world.advance({ ticks: 1 });
  expect(carried(alice)).toBeUndefined();
  expect(carried(bob)).toBe(UP);
  expect(eventsOf(alice, 'run:bagAboard')).toEqual([{ entity: alice.self().id, cleanSwap: false, points: 10 }]);
  expect(eventsOf(alice, 'run:bagCaught')).toEqual([]);
  expect(run.coachBags(road)).toEqual({
    waiting: ['mossford', 'nettlecombe', 'hobbs_end', 'crowle', 'thrush_hill', 'dunmere'],
    loaded: 6,
    thrown: 1,
    cleanSwaps: 0,
    points: 10,
  });
  // Nothing to catch here with empty hands.
  expect(await act(alice)).toEqual({ ok: false, code: 'nothing_to_catch' });
});

scenario('R9: using the up bag from the bag window throws it too, and is refused away from the coach', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { road, run, coach, bodyAt, give, put } = setUp(world);
  const alice = await world.bot('alice');
  const [x, y] = tile(30);
  await put(alice, [x, y + 1]);
  give(alice, UP);
  coach.startOnRoad(road, 300);
  await alice.intent('inventory:use', { bag: 0 });
  await world.advance({ ticks: 1 });
  expect(carried(alice)).toBe(UP);
  expect(eventsOf(alice, 'run:throwRefused')).toEqual([{ text: 'Get beside the coach first.' }]);
  await bodyAt(30);
  expect(await alice.intent('inventory:use', { bag: 0 })).toEqual({ ok: true });
  await world.advance({ ticks: 1 });
  expect(carried(alice)).toBeUndefined();
  expect(run.coachBags(road)).toMatchObject({ thrown: 1, points: 10 });
});

scenario('R9: standing still beside the road, a player has the body in reach for at least 3 tiles of its way', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { road, run, coach, bodyAt, give, put } = setUp(world);
  const alice = await world.bot('alice');
  const [x, y] = tile(30);
  await put(alice, [x, y + 1]);
  coach.startOnRoad(road, 300);
  await bodyAt(27);
  let inReach = 0;
  // Pressing on every tick, with a new bag each time.
  for (let tick = 0; tick < 40; tick++) {
    if (carried(alice) === undefined) give(alice, UP);
    if ((await act(alice)).ok) inReach += 1;
  }
  expect(run.coachBags(road)?.thrown).toBe(inReach);
  // 300 ms a tile is 6 ticks.
  expect(inReach).toBeGreaterThanOrEqual(18);
  expect(inReach).toBeLessThanOrEqual(24);
});

scenario("R10: an empty-handed player catches the Mossford bag inside Mossford's limits, and only once", async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { road, run, coach, bodyAt, give, put, lying } = setUp(world);
  const alice = await world.bot('alice');
  const bob = await world.bot('bob');
  const carol = await world.bot('carol');
  const beside = ([x, y]: Point): Point => [x, y + 1];
  await put(alice, beside(tile(300)));
  await put(carol, beside(tile(301)));
  give(carol, 'night-mail:bag_nettlecombe');
  await put(bob, beside(tile(303)));
  coach.startOnRoad(road, 300);
  // Within reach of alice, but a tile short of the near sign.
  await bodyAt(299);
  expect(await act(alice)).toEqual({ ok: false, code: 'nothing_to_catch' });
  await bodyAt(300);
  // R7: carol has her arms full.
  expect(await act(carol)).toEqual({ ok: false, code: 'one_bag' });
  expect(await act(alice)).toEqual({ ok: true });
  await world.advance({ ticks: 1 });
  expect(carried(alice)).toBe(MOSSFORD);
  expect(carried(carol)).toBe('night-mail:bag_nettlecombe');
  expect(eventsOf(carol, 'run:secondBagRefused')).toEqual([{ text: "You've only two arms." }]);
  expect(eventsOf(alice, 'run:bagCaught')).toEqual([{ entity: alice.self().id, village: 'mossford', cleanSwap: false }]);
  expect(run.coachBags(road)).toEqual({ waiting: ['nettlecombe', 'hobbs_end', 'crowle', 'thrush_hill', 'dunmere'], loaded: 6, thrown: 0, cleanSwaps: 0, points: 0 });

  await bodyAt(303);
  expect(await act(bob)).toEqual({ ok: false, code: 'nothing_to_catch' });
  // It is off the coach, so nothing is flung at the far sign.
  await bodyAt(363);
  expect(lying()).toEqual([]);
});

scenario('R10, R12: throwing an up bag in Mossford gives its bag in the same action, a clean swap, and the bag is delivered', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { road, run, coach, bodyAt, give, put } = setUp(world);
  const alice = await world.bot('alice');
  const bob = await world.bot('bob');
  const [x, y] = tile(330);
  await put(alice, [x, y - 1]);
  await put(bob, [x, y + 1]);
  give(alice, UP);
  give(bob, UP);
  coach.startOnRoad(road, 300);
  await bodyAt(330);
  expect(await act(alice)).toEqual({ ok: true });
  await world.advance({ ticks: 1 });
  expect(carried(alice)).toBe(MOSSFORD);
  expect(eventsOf(alice, 'run:bagAboard')).toEqual([{ entity: alice.self().id, cleanSwap: true, points: 15 }]);
  // The village has one down bag: the second throw is only a throw.
  expect(await act(bob)).toEqual({ ok: true });
  await world.advance({ ticks: 1 });
  expect(carried(bob)).toBeUndefined();
  expect(run.coachBags(road)).toEqual({ waiting: ['nettlecombe', 'hobbs_end', 'crowle', 'thrush_hill', 'dunmere'], loaded: 6, thrown: 2, cleanSwaps: 1, points: 25 });

  expect(await alice.moveTo(x, y - 14)).toEqual({ ok: true });
  expect(run.deliveries(road)).toEqual({ villages: ['mossford'], points: 10 });
});

scenario('R11: with nobody near, each down bag is flung onto the verge by the far sign once the body has passed it', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { road, coach, bodyAt, bodyTile, put, lying } = setUp(world);
  coach.startOnRoad(road, 100);
  const seen: unknown[] = [];
  for (const village of ['mossford', 'nettlecombe', 'hobbs_end', 'crowle', 'thrush_hill', 'dunmere'] as const) {
    const far = signs(village)[1] as { roadTile: number; at: Point };
    const [px, py] = tile(far.roadTile);
    await bodyAt(far.roadTile);
    expect(lying()).not.toContainEqual(expect.objectContaining({ item: `night-mail:bag_${village}` }));
    await bodyAt(far.roadTile + 1);
    // The verge is the second tile from the coach's path; the sign is on the next one.
    const verge = { x: px, y: py + 2 * Math.sign(far.at[1] - py) };
    expect(Math.abs(far.at[1] - verge.y)).toBe(1);
    expect(road.grid.blocksMove(verge.x, verge.y)).toBe(false);
    expect(lying()).toContainEqual({ item: `night-mail:bag_${village}`, ...verge });
    seen.push(verge);
  }
  expect(bodyTile()).toBe(2261);

  // It lies there like any dropped bag.
  const alice = await world.bot('alice');
  const last = seen[5] as { x: number; y: number };
  await put(alice, [last.x + 1, last.y]);
  const id = road.entities.with(GroundItem).find((e) => road.entities.get(e, GroundItem)?.item === 'night-mail:bag_dunmere');
  expect(await alice.intent('inventory:pickUp', { entity: id })).toEqual({ ok: true });
});

scenario('R23: a coach that has stopped takes no bags and gives none', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { road, run, coach, give, put } = setUp(world);
  const alice = await world.bot('alice');
  const [x, y] = tile(30);
  world.server.modules.use('roadworks').block(road, [{ x: tile(33)[0], y: tile(33)[1], floor: 0 }]);
  await put(alice, [x, y + 1]);
  give(alice, UP);
  coach.startOnRoad(road, 300);
  await world.advance({ seconds: 12 });
  expect(coach.status(road)).toMatchObject({ tile: 32, state: 'stopped' });
  expect(await act(alice)).toEqual({ ok: false, code: 'nothing_here' });
  expect(run.coachBags(road)).toMatchObject({ thrown: 0, points: 0 });
});

scenario("R10: a sign with the village's name stands at each end of every village's limits", async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { road } = setUp(world);
  for (const [village, name] of [
    ['mossford', 'Mossford'],
    ['nettlecombe', 'Nettlecombe'],
    ['hobbs_end', "Hobb's End"],
    ['crowle', 'Crowle'],
    ['thrush_hill', 'Thrush Hill'],
    ['dunmere', 'Dunmere'],
  ] as const)
    for (const { at } of signs(village)) {
      const here = road.index.at(at[0], at[1], 0).map((id) => road.entities.get(id, Name)?.name);
      expect(here).toEqual([name]);
    }
});

scenario('each copy of the road has its own coach and bags, and a new coach has a full load', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { road, run, coach, bodyAt, give, put } = setUp(world);
  const copy = world.server.world.instances.create(ROAD as MapInstance['mapId'], 'crew');
  const alice = await world.bot('alice');
  const [x, y] = tile(30);
  await put(alice, [x, y + 1]);
  give(alice, UP);
  coach.startOnRoad(road, 300);
  coach.startOnRoad(copy, 300);
  await bodyAt(30);
  expect(await act(alice)).toEqual({ ok: true });
  expect(run.coachBags(road)?.thrown).toBe(1);
  expect(run.coachBags(copy)?.thrown).toBe(0);
  coach.startOnRoad(road, 300);
  expect(run.coachBags(road)).toMatchObject({ thrown: 0, waiting: ['mossford', 'nettlecombe', 'hobbs_end', 'crowle', 'thrush_hill', 'dunmere'] });
});
