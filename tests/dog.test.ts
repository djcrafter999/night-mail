import { fileURLToPath } from 'node:url';
import { GroundItem } from '@flagstone-engine/inventory/shared';
import type { EntityId } from '@flagstone-engine/schema';
import { type FloorPoint, type MapInstance, Position } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { KENNEL, office, PATH, type Point } from '../map-scripts/post_road.ts';
import type { NightCard } from '../modules/run/night_card.ts';
import { sharedRoad } from '../modules/shared/test_road.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const ROAD = 'night-mail:post_road';
const UP_BAG = 'night-mail:bag_up';
/** Where Biscuit lies, the road's row, and the column of the lane. */
const HOME = { x: KENNEL[0], y: KENNEL[1] + 1 };
const [LANE_X, ROAD_Y] = PATH[1130] as Point;
type Bot = Awaited<ReturnType<TestWorld['bot']>>;
type At = { readonly x: number; readonly y: number };

const apart = (a: At, b: At): number => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

async function put(world: TestWorld, bot: Bot, { x, y }: At): Promise<void> {
  expect(world.command(`teleport ${bot.name} ${x} ${y} 0 ${ROAD}`)).toMatchObject({ ok: true });
  await bot.waitFor(() => bot.mapId() === ROAD && bot.self().x === x && bot.self().y === y);
}

/** Alice on the verge a long way down the road, and Biscuit at his kennel. */
async function withBiscuit(world: TestWorld) {
  const alice = await world.bot('alice');
  await put(world, alice, { x: LANE_X + 30, y: ROAD_Y + 2 });
  const road = world.instance(ROAD) as MapInstance;
  const roadworks = world.server.modules.use('roadworks');
  const inventory = world.server.modules.use('inventory');
  expect(roadworks.dogs(road)).toEqual([]);
  roadworks.letDogsOut(road);
  const biscuit = () => {
    const [dog] = roadworks.dogs(road);
    if (dog === undefined) throw new Error('There is no dog.');
    const { x, y } = road.entities.get(dog.entity, Position) as FloorPoint;
    return { ...dog, at: { x, y } };
  };
  return {
    alice,
    road,
    biscuit,
    giveBag: (bot: Bot) => expect(inventory.give(bot.self().id as EntityId, UP_BAG)).toBe(0),
    hasBag: (bot: Bot) => inventory.count(bot.self().id as EntityId, UP_BAG) > 0,
    lying: () =>
      road.entities.with(GroundItem, Position).map((e) => {
        const { x, y } = road.entities.get(e, Position) as FloorPoint;
        return { x, y };
      }),
    barks: () => alice.events().filter((e) => e.name === 'roadworks:dogBarked').length,
  };
}

scenario('R16: Biscuit goes after a bag carrier within 8 tiles at 180 ms a tile, trips them, and sits for 6 seconds', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { alice, road, biscuit, giveBag, hasBag, lying, barks } = await withBiscuit(world);
  expect(biscuit()).toMatchObject({ name: 'Biscuit', state: 'home', at: HOME });

  // 9 tiles off with a bag, and 8 tiles off without: he stays where he is.
  await put(world, alice, { x: HOME.x + 9, y: ROAD_Y - 2 });
  giveBag(alice);
  await world.advance({ seconds: 2 });
  expect(biscuit()).toMatchObject({ state: 'home', at: HOME });
  expect(await alice.intent('inventory:drop', { bag: 0 })).toEqual({ ok: true });
  const spot = { x: HOME.x + 8, y: ROAD_Y - 2 };
  await put(world, alice, spot);
  await world.advance({ seconds: 2 });
  expect(biscuit()).toMatchObject({ state: 'home', at: HOME });
  expect(barks()).toBe(0);

  giveBag(alice);
  await world.advance({ ticks: 1 });
  expect(biscuit().state).toBe('chasing');
  const began = road.tick;
  let steps = 0;
  let at = biscuit().at;
  while (biscuit().state === 'chasing') {
    await world.advance({ ticks: 1 });
    const now = biscuit().at;
    if (now.x === at.x && now.y === at.y) continue;
    at = now;
    steps += 1;
    // Step n ends on the first tick after n times 180 ms: never early, never a whole tick late.
    expect(road.tick - began, `step ${steps}`).toBe(Math.ceil((steps * 180) / 50));
  }
  // She is 12 steps away, and he stops beside her.
  expect(steps).toBe(11);
  const tripped = road.tick;
  expect(barks()).toBe(1);
  expect(apart(biscuit().at, spot)).toBe(1);
  expect(biscuit().state).toBe('sitting');
  expect(hasBag(alice)).toBe(false);
  expect(lying()).toContainEqual(spot);

  // She cannot move for 1.5 seconds.
  while (road.tick < tripped + 29)
    expect(await alice.intent('core:step', { dir: 'east' })).toMatchObject({ ok: false, code: 'knocked_down' });
  await world.advance({ ticks: 2 });
  // The bag is still there to pick up, and he sits for 6 seconds whatever she does with it.
  giveBag(alice);
  await world.advance({ ticks: tripped + 119 - road.tick });
  expect(biscuit().state).toBe('sitting');
  expect(hasBag(alice)).toBe(true);
  await world.advance({ ticks: 2 });
  expect(hasBag(alice)).toBe(false);
  expect(biscuit().state).toBe('sitting');
});

scenario('R16: of two carriers he goes after the nearer, and never one with empty hands', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { alice, biscuit, giveBag, hasBag } = await withBiscuit(world);
  const [bob, carol] = [await world.bot('bob'), await world.bot('carol')];
  await put(world, alice, { x: HOME.x + 7, y: ROAD_Y - 2 });
  await put(world, bob, { x: HOME.x - 5, y: ROAD_Y - 2 });
  await put(world, carol, { x: HOME.x + 1, y: HOME.y + 1 }); // right beside him
  giveBag(alice);
  giveBag(bob);
  await bob.waitFor(() => biscuit().state === 'sitting');
  expect([hasBag(alice), hasBag(bob)]).toEqual([true, false]);
  expect(await carol.step('east')).toEqual({ ok: true });
});

scenario('R16: he never goes more than 14 tiles from his kennel, and goes home when there is nobody left to chase', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { alice, biscuit, giveBag, hasBag } = await withBiscuit(world);
  // She keeps a few tiles ahead of him, eastwards along the verge, then stops where he can only just reach her.
  giveBag(alice);
  for (let x = HOME.x + 6; x <= HOME.x + 15; x++) {
    await put(world, alice, { x, y: ROAD_Y - 2 });
    for (let tick = 0; tick < 60 && x - biscuit().at.x > 3; tick++) await world.advance({ ticks: 1 });
  }
  await alice.waitFor(() => biscuit().state === 'sitting');
  expect(apart(biscuit().at, HOME)).toBe(14);
  // One tile further on, right in front of his nose, she is safe.
  await put(world, alice, { x: HOME.x + 16, y: ROAD_Y - 2 });
  giveBag(alice);
  await world.advance({ seconds: 11 });
  expect(hasBag(alice)).toBe(true);
  expect(biscuit()).toMatchObject({ state: 'home', at: HOME });
});

scenario('R16: empty hands beside him hold him for 10 seconds while someone else carries the bag past', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { alice, road, biscuit, giveBag, hasBag } = await withBiscuit(world);
  const bob = await world.bot('bob');
  await put(world, alice, { x: HOME.x + 1, y: HOME.y + 1 });
  await put(world, bob, { x: LANE_X, y: ROAD_Y - 2 });
  expect(await alice.intent('roadworks:action', {})).toEqual({ ok: true });
  const petted = road.tick;
  expect(biscuit().state).toBe('petted');
  giveBag(bob);
  await world.advance({ ticks: petted + 199 - road.tick });
  expect(biscuit()).toMatchObject({ state: 'petted', at: HOME });
  expect(hasBag(bob)).toBe(true);
  await world.advance({ seconds: 3 });
  expect(hasBag(bob)).toBe(false);

  // With a bag in her arms she cannot pet him: for her he is not there.
  await put(world, alice, { x: biscuit().at.x, y: biscuit().at.y - 1 });
  giveBag(alice);
  expect(await alice.intent('roadworks:action', {})).toMatchObject({ ok: false, code: 'nothing_here' });
});

scenario('R16: he does not follow a carrier into the post office', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { alice, biscuit, giveBag, hasBag } = await withBiscuit(world);
  const [x, door] = office('hobbs_end').door;
  await put(world, alice, { x: x + 1, y: door - 1 });
  giveBag(alice);
  await world.advance({ seconds: 5 });
  expect(hasBag(alice)).toBe(true);
  expect(biscuit()).toMatchObject({ state: 'home', at: HOME });
});

scenario('R4, R16: he leaps out of the way of the horses, and the coach neither stops nor sounds the alarm', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { alice, road, biscuit, giveBag } = await withBiscuit(world);
  const coach = world.server.modules.use('coach');
  const roadworks = world.server.modules.use('roadworks');
  for (const gate of roadworks.gates(road)) roadworks.clear(road, gate.tiles);
  for (const { entity } of roadworks.branches(road)) roadworks.clearBranch(road, entity);
  await put(world, alice, { x: LANE_X + 40, y: ROAD_Y + 2 });
  coach.startOnRoad(road, 50);
  while ((coach.status(road)?.tile ?? 0) < 1070) await world.advance({ ticks: 1 });
  // A carrier on the far side of the road draws him, and he sits down in the middle of the road.
  await put(world, alice, { x: LANE_X, y: ROAD_Y + 1 });
  giveBag(alice);
  await alice.waitFor(() => biscuit().state === 'sitting');
  expect(biscuit().at).toEqual({ x: LANE_X, y: ROAD_Y });
  let near = Infinity;
  while ((coach.status(road)?.tile ?? 0) < 1170) {
    await world.advance({ ticks: 1 });
    const leaders = coach.status(road)?.entities[0] as EntityId;
    near = Math.min(near, apart(road.entities.get(leaders, Position) as FloorPoint, biscuit().at));
  }
  expect(near).toBeGreaterThan(0);
  expect(coach.status(road)?.state).toBe('moving');
});

scenario('R16: Biscuit is not out for a small crew on night 1, and when he is the Widow Yeo speaks of him', async (t) => {
  for (const out of [false, true]) {
    const world = await sharedRoad(t.startGame(game));
    const card = world.server.world.project.content.get('night_cards')?.get('night-mail:night_1')?.value as NightCard;
    // From night 3 he is out for every crew (R21); tests/crew_size.test.ts has the smaller nights.
    if (out) Object.assign(card, { night: 3 });
    const alice = await world.bot('alice');
    const copy = world.server.world.instances.create(ROAD as MapInstance['mapId'], 'crew');
    const roadworks = world.server.modules.use('roadworks');
    expect(roadworks.dogs(copy).map((d) => d.name)).toEqual(out ? ['Biscuit'] : []);
    const [x, y] = office('hobbs_end').counter;
    await put(world, alice, { x, y: y + 1 });
    const road = world.instance(ROAD) as MapInstance;
    if (out) roadworks.letDogsOut(road);
    expect(await alice.intent('roadworks:action', {})).toEqual({ ok: true });
    await world.advance({ ticks: 2 });
    const said = alice.events().filter((e) => e.name === 'calls:barked').map((e) => (e.data as { occasion: string }).occasion);
    expect(said).toContain(out ? 'take_dog' : 'take');
  }
});
