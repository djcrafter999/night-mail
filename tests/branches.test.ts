import { fileURLToPath } from 'node:url';
import type { EntityId } from '@flagstone-engine/schema';
import type { FloorPoint, MapInstance } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { BRANCH_SITES, PATH, type Point } from '../map-scripts/post_road.ts';
import { Hold } from '../modules/roadworks/shared.ts';
import { sharedRoad } from '../modules/shared/test_road.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const ROAD = 'night-mail:post_road';
/** Branch site 1. The road runs east there, so the branch lies north to south. */
const SITE = 480;
const [X, Y] = PATH[SITE] as Point;
const SECOND = 20;
type Bot = Awaited<ReturnType<TestWorld['bot']>>;

async function put(world: TestWorld, bot: Bot, [x, y]: Point): Promise<void> {
  // A teleport to the tile it stands on would land it beside that tile.
  if (bot.mapId() === ROAD && bot.self().x === x && bot.self().y === y) return;
  expect(world.command(`teleport ${bot.name} ${x} ${y} 0 ${ROAD}`)).toMatchObject({ ok: true });
  await bot.waitFor(() => bot.mapId() === ROAD && bot.self().x === x && bot.self().y === y);
}

/** Alice on the verge beside the branch at site 1, with a branch on every site. */
async function atBranch(world: TestWorld) {
  const alice = await world.bot('alice');
  const road = world.instance(ROAD) as MapInstance;
  const roadworks = world.server.modules.use('roadworks');
  roadworks.dropBranches(road);
  await put(world, alice, [X, Y - 2]);
  return {
    alice,
    road,
    roadworks,
    /** Whether the branch is there. The branch and its three tiles must always agree. */
    blocked: (): boolean => {
      const there = roadworks.branches(road).some((b) => b.roadTile === SITE);
      for (const y of [Y - 1, Y, Y + 1]) expect(road.grid.blocksMove(X, y), `${X},${y}`).toBe(there);
      return there;
    },
    holding: (bot: Bot) => road.entities.get(bot.self().id as EntityId, Hold)?.now ?? undefined,
  };
}
const press = (bot: Bot) => bot.intent('roadworks:action', {});
const release = (bot: Bot) => bot.intent('roadworks:release', {});

scenario('R14: a hold of 3.9 seconds leaves the branch, and one of 4 seconds clears the road', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { alice, road, blocked, holding } = await atBranch(world);
  expect(blocked()).toBe(true);

  expect(await press(alice)).toEqual({ ok: true });
  let pressed = road.tick;
  await world.advance({ ticks: 3.9 * SECOND - 1 });
  expect(await release(alice)).toEqual({ ok: true });
  expect(road.tick - pressed).toBe(3.9 * SECOND);
  await world.advance({ seconds: 5 });
  expect(blocked()).toBe(true);

  expect(await press(alice)).toEqual({ ok: true });
  pressed = road.tick;
  await world.advance({ ticks: 4 * SECOND - 1 });
  expect(blocked()).toBe(true);
  await world.advance({ ticks: 1 });
  expect(road.tick - pressed).toBe(4 * SECOND);
  expect(blocked()).toBe(false);
  expect(holding(alice)).toBeUndefined();
  // Straight over where it lay, and there is nothing left to drag.
  expect(await press(alice)).toEqual({ ok: false, code: 'nothing_here' });
  for (let i = 0; i < 4; i++) expect(await alice.step('south')).toEqual({ ok: true });
});

scenario('R14: letting go after 2 seconds and starting again takes a further 4', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { alice, blocked } = await atBranch(world);
  await press(alice);
  await world.advance({ ticks: 2 * SECOND - 1 });
  await release(alice);
  await press(alice);
  await world.advance({ ticks: 4 * SECOND - 1 });
  expect(blocked()).toBe(true);
  await world.advance({ ticks: 1 });
  expect(blocked()).toBe(false);
});

scenario('R14: walking out of reach ends the hold, and coming back does not carry on with it', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { alice, blocked, holding } = await atBranch(world);
  await press(alice);
  await world.advance({ seconds: 2 });
  expect(holding(alice)).toBeDefined();
  expect(await alice.step('north')).toEqual({ ok: true });
  await world.advance({ ticks: 5 });
  expect(holding(alice)).toBeUndefined();
  expect(await press(alice)).toEqual({ ok: false, code: 'nothing_here' });
  expect(await alice.step('south')).toEqual({ ok: true });
  await world.advance({ seconds: 5 });
  expect(blocked()).toBe(true);
});

scenario('R14: the rest of the crew sees who is holding, and a second hold ends when the branch goes', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { alice, blocked, holding } = await atBranch(world);
  const bob = await world.bot('bob');
  await put(world, bob, [X, Y + 2]);
  await press(alice);
  await world.advance({ seconds: 1 });
  await press(bob);
  await world.advance({ ticks: 1 });
  const seen = bob.entities().find((e) => e.name === 'alice')?.get(Hold)?.now;
  expect(seen).toMatchObject({ at: { x: X, y: Y - 1 }, ms: 1500, together: true });
  await world.advance({ seconds: 3 });
  expect(blocked()).toBe(false);
  expect(holding(bob)).toBeUndefined();
});

/** Alice and Bob on either side of the branch at site 1, so that they reach different tiles of it. */
async function twoAtBranch(world: TestWorld) {
  const at = await atBranch(world);
  const bob = await world.bot('bob');
  await put(world, bob, [X, Y + 2]);
  return { ...at, bob };
}
/** Both keys go down on one tick, which this returns. */
async function pressBoth(road: MapInstance, alice: Bot, bob: Bot): Promise<number> {
  expect(await Promise.all([press(alice), press(bob)])).toEqual([{ ok: true }, { ok: true }]);
  return road.tick;
}

scenario('R14: two holding together clear a branch in 1.5 seconds, and not a tick sooner', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { alice, bob, road, blocked, holding } = await twoAtBranch(world);
  const pressed = await pressBoth(road, alice, bob);
  await world.advance({ ticks: 1.5 * SECOND - 1 });
  expect(blocked()).toBe(true);
  expect([holding(alice)?.together, holding(bob)?.together]).toEqual([true, true]);
  await world.advance({ ticks: 1 });
  expect(road.tick - pressed).toBe(1.5 * SECOND);
  expect(blocked()).toBe(false);
  expect([holding(alice), holding(bob)]).toEqual([undefined, undefined]);
});

scenario('R14: a third pair of hands is no faster than two', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { alice, bob, road, blocked } = await twoAtBranch(world);
  const carol = await world.bot('carol');
  await put(world, carol, [X - 1, Y]);
  const pressed = await Promise.all([press(carol), pressBoth(road, alice, bob)]);
  expect(pressed[0]).toEqual({ ok: true });
  await world.advance({ ticks: 1.5 * SECOND - 1 });
  expect(blocked()).toBe(true);
  await world.advance({ ticks: 1 });
  expect(blocked()).toBe(false);
});

scenario('R14: help that comes after 2 of the 4 seconds clears the branch in half of 1.5', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { alice, bob, blocked } = await twoAtBranch(world);
  await press(alice);
  await world.advance({ ticks: 2 * SECOND - 1 });
  await press(bob);
  await world.advance({ ticks: 0.75 * SECOND - 1 });
  expect(blocked()).toBe(true);
  await world.advance({ ticks: 1 });
  expect(blocked()).toBe(false);
});

scenario('R14: when one of two lets go, the other keeps their share and goes on at the slow speed', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { alice, bob, road, blocked, holding } = await twoAtBranch(world);
  const pressed = await pressBoth(road, alice, bob);
  // Half done together, then 2 seconds alone for the other half.
  await world.advance({ ticks: 0.75 * SECOND - 1 });
  await release(bob);
  expect(road.tick - pressed).toBe(0.75 * SECOND);
  await world.advance({ ticks: 2 * SECOND - 1 });
  expect(holding(alice)).toMatchObject({ ms: 4000, together: false });
  expect(blocked()).toBe(true);
  await world.advance({ ticks: 1 });
  expect(blocked()).toBe(false);
});

scenario('R14: whoever lets go starts from nothing, even if the other held on meanwhile', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { alice, bob, road, blocked } = await twoAtBranch(world);
  await pressBoth(road, alice, bob);
  await world.advance({ ticks: SECOND - 1 });
  await release(bob);
  // Alice lets go of her two thirds as Bob starts again, so he has all 4 seconds before him.
  await Promise.all([release(alice), press(bob)]);
  await world.advance({ ticks: 4 * SECOND - 1 });
  expect(blocked()).toBe(true);
  await world.advance({ ticks: 1 });
  expect(blocked()).toBe(false);
});

scenario('R14: two players at two branches do not help each other', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { alice, bob, road, blocked, holding } = await twoAtBranch(world);
  const [x, y] = PATH[BRANCH_SITES[1] as number] as Point;
  const [px, py] = PATH[(BRANCH_SITES[1] as number) - 1] as Point;
  await put(world, bob, [px, py]);
  expect(Math.abs(x - px) + Math.abs(y - py)).toBe(1);
  await pressBoth(road, alice, bob);
  await world.advance({ ticks: 4 * SECOND - 1 });
  expect([holding(alice)?.together, holding(bob)?.together]).toEqual([false, false]);
  expect(blocked()).toBe(true);
  await world.advance({ ticks: 1 });
  expect(blocked()).toBe(false);
});

scenario('R14: two clear every one of the eight sites in 1.5 seconds, from both ends of the branch', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { alice, bob, road, roadworks } = await twoAtBranch(world);
  for (const roadTile of BRANCH_SITES) {
    const lies = () => roadworks.branches(road).some((b) => b.roadTile === roadTile);
    const [first, , last] = roadworks.branches(road).find((b) => b.roadTile === roadTile)?.tiles ?? [];
    if (first === undefined || last === undefined) throw new Error(`No branch at ${roadTile}.`);
    // One step on from each end, along the way the branch lies: the verges.
    const [dx, dy] = [(last.x - first.x) / 2, (last.y - first.y) / 2];
    await put(world, alice, [first.x - dx, first.y - dy]);
    await put(world, bob, [last.x + dx, last.y + dy]);
    await pressBoth(road, alice, bob);
    await world.advance({ ticks: 1.5 * SECOND - 1 });
    expect(lies(), `${roadTile}`).toBe(true);
    await world.advance({ ticks: 1 });
    expect(lies(), `${roadTile}`).toBe(false);
  }
  expect(roadworks.branches(road)).toEqual([]);
});

scenario('R14: a branch stops the coach, and a cleared one lets it by', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { road, roadworks, blocked } = await atBranch(world);
  const coach = world.server.modules.use('coach');
  const path: FloorPoint[] = PATH.slice(SITE - 10, SITE + 10).map(([x, y]) => ({ x, y, floor: 0 }));
  coach.start(road, { path, paceMs: 100 });
  await world.advance({ seconds: 5 });
  expect(coach.status(road)).toMatchObject({ state: 'stopped', tile: 9 });
  for (const { entity } of roadworks.branches(road)) roadworks.clearBranch(road, entity);
  expect(blocked()).toBe(false);
  coach.start(road, { path, paceMs: 100 });
  await world.advance({ seconds: 5 });
  expect(coach.status(road)).toMatchObject({ state: 'arrived' });
});

scenario('R14: each copy of the road opens with branches on two of its sites, and clears its own only', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  await world.bot('alice');
  const roadworks = world.server.modules.use('roadworks');
  const [ours, theirs] = ['ours', 'theirs'].map((crew) =>
    world.server.world.instances.create(ROAD as MapInstance['mapId'], crew),
  ) as [MapInstance, MapInstance];
  for (const { entity } of roadworks.branches(ours)) roadworks.clearBranch(ours, entity);
  expect(roadworks.branches(ours)).toEqual([]);
  expect(roadworks.branches(theirs).map((b) => b.roadTile)).toEqual([480, 1070]);
  expect(ours.grid.blocksMove(X, Y)).toBe(false);
  expect(theirs.grid.blocksMove(X, Y)).toBe(true);
});

scenario('R14: every branch lies right across the road, and a runner can go round it', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { road, roadworks } = await atBranch(world);
  const branches = roadworks.branches(road);
  expect(branches.map((b) => b.roadTile).sort((a, b) => a - b)).toEqual(BRANCH_SITES);
  for (const { roadTile, tiles } of branches) {
    const [x, y] = PATH[roadTile] as Point;
    const [px, py] = PATH[roadTile - 1] as Point;
    // Across the way the road runs.
    const [dx, dy] = [Math.abs(y - py), Math.abs(x - px)];
    expect(tiles).toEqual([-1, 0, 1].map((i) => ({ x: x + i * dx, y: y + i * dy, floor: 0 })));
    for (const i of [-1, 0, 1]) expect(road.grid.blocksMove(x + i * dx, y + i * dy)).toBe(true);
    for (const i of [-2, 2]) expect(road.grid.blocksMove(x + i * dx, y + i * dy)).toBe(false);
  }
});
