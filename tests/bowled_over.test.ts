import { fileURLToPath } from 'node:url';
import { GroundItem } from '@flagstone-engine/inventory/shared';
import type { EntityId } from '@flagstone-engine/schema';
import { type FloorPoint, type MapInstance, Movement, Position } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { PATH, type Point } from '../map-scripts/post_road.ts';
import { vergeNear } from '../modules/coach/path.ts';
import type {} from '../modules/coach/shared.ts';
import type {} from '../modules/run/shared.ts';
import { sharedRoad } from '../modules/shared/test_road.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const ROAD = 'night-mail:post_road';
/** Ticks a road tile at 300 ms, and in the 2 seconds of R6. */
const PACE = 6;
const HELD = 40;
const UP_BAG = 'night-mail:bag_up';
type Bot = Awaited<ReturnType<TestWorld['bot']>>;

const path: FloorPoint[] = PATH.map(([x, y]) => ({ x, y, floor: 0 }));
const roadTile = (n: number): FloorPoint => path[n] as FloorPoint;
/** How far a tile is from the middle of the road: 0 and 1 are road, 2 and more verge. */
const fromRoad = (x: number, y: number): number =>
  Math.min(...PATH.map(([px, py]: Point) => Math.max(Math.abs(px - x), Math.abs(py - y))));

async function put(world: TestWorld, bot: Bot, { x, y }: FloorPoint): Promise<void> {
  expect(world.command(`teleport ${bot.name} ${x} ${y} 0 ${ROAD}`)).toMatchObject({ ok: true });
  await bot.waitFor(() => bot.mapId() === ROAD && bot.self().x === x && bot.self().y === y);
}

/** Alice on a road tile, and the coach on its way at 300 ms a tile. */
async function inTheWay(world: TestWorld, n: number) {
  const alice = await world.bot('alice');
  await put(world, alice, roadTile(n));
  const road = world.instance(ROAD) as MapInstance;
  const [coach, inventory, run] = [world.server.modules.use('coach'), world.server.modules.use('inventory'), world.server.modules.use('run')];
  const id = alice.self().id as EntityId;
  return {
    alice,
    road,
    coach,
    inventory,
    run,
    id,
    at: () => road.entities.get(id, Position) as FloorPoint,
    lying: () =>
      road.entities.with(GroundItem, Position).map((e) => {
        const { x, y } = road.entities.get(e, Position) as FloorPoint;
        return { item: road.entities.get(e, GroundItem)?.item, x, y };
      }),
    /** Sends the coach off and runs until the tick on which the horses set out for road tile n. Gives the tick it left on. */
    meet: async () => {
      coach.startOnRoad(road, 300);
      const left = road.tick + 1;
      await world.advance({ ticks: 1 + (n - 1) * PACE });
      return left;
    },
  };
}

scenario('R6: a player in the road is bowled onto the verge with their bag beside them, held for 2 seconds, and the coach keeps time', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { alice, road, coach, inventory, id, at, lying, meet } = await inTheWay(world, 30);
  expect(inventory.give(id, UP_BAG)).toBe(0);
  const left = await meet();
  const verge = at();
  expect(fromRoad(verge.x, verge.y)).toBe(2);
  expect(Math.abs(verge.x - roadTile(30).x) + Math.abs(verge.y - roadTile(30).y)).toBe(2);
  expect(lying()).toEqual([{ item: UP_BAG, x: verge.x, y: verge.y }]);
  expect(inventory.count(id, UP_BAG)).toBe(0);
  expect(coach.status(road)).toMatchObject({ tile: 29, state: 'moving' });

  // Every way of walking is refused until the 2 seconds are over.
  for (let tick = 1; tick < HELD; tick++) {
    const [name, data] = tick % 2 ? ['core:step', { dir: 'east' }] : ['core:moveTo', { x: verge.x + 5, y: verge.y, floor: 0 }];
    expect(await alice.intent(name as string, data), `tick ${tick}`).toMatchObject({ ok: false, code: 'knocked_down' });
    expect(at()).toMatchObject({ x: verge.x, y: verge.y });
  }
  await world.advance({ ticks: 2 });
  expect(road.entities.get(id, Movement)?.speedMs).toBe(200);
  expect(await alice.step('east')).toEqual({ ok: true });
  expect(at()).toMatchObject({ x: verge.x + 1, y: verge.y });
  // To the tick: 100 tiles take 600 ticks from when it left.
  await world.advance({ ticks: left + 100 * PACE - 1 - road.tick });
  expect(coach.status(road)).toMatchObject({ tile: 99, state: 'moving' });
  await world.advance({ ticks: 1 });
  expect(coach.status(road)).toMatchObject({ tile: 100, state: 'moving' });
});

scenario('R6: a player walking into the horses is bowled over too, and everyone on the crew is told', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { alice, at, meet, road, coach } = await inTheWay(world, 30);
  const bob = await world.bot('bob');
  await put(world, bob, { ...roadTile(30), y: roadTile(30).y + 4 });
  await meet();
  await world.advance({ seconds: 3 });
  // Now ahead of the coach again, walking towards it along the middle of the road.
  await put(world, alice, roadTile(60));
  expect(await alice.intent('core:moveTo', { ...roadTile(40) })).toEqual({ ok: true });
  await alice.waitFor(() => alice.events().filter((e) => e.name === 'coach:knockedDown').length === 2);
  expect(fromRoad(at().x, at().y)).toBe(2);
  expect(coach.status(road)?.state).toBe('moving');
  expect(bob.events().filter((e) => e.name === 'coach:knockedDown')).toHaveLength(2);
});

scenario('R6, R19: a bag on the path is trampled when the horses reach it, and costs 5', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { alice, road, coach, run, id, inventory, lying } = await inTheWay(world, 30);
  expect(inventory.give(id, UP_BAG)).toBe(0);
  expect(await alice.intent('inventory:drop', { bag: 0 })).toEqual({ ok: true });
  // One bag aboard first, so that there are points to lose.
  const { x, y } = roadTile(20);
  await put(world, alice, { x, y: y + 1, floor: 0 });
  expect(inventory.give(id, UP_BAG)).toBe(0);
  coach.startOnRoad(road, 300);
  await alice.waitFor(() => (coach.status(road)?.tile ?? 0) >= 22);
  expect(await alice.intent('roadworks:action', {})).toEqual({ ok: true });
  expect(run.score(road)).toMatchObject({ score: 10, lost: 0 });
  await alice.waitFor(() => (coach.status(road)?.tile ?? 0) >= 28);
  expect(lying()).toHaveLength(1);
  await alice.waitFor(() => (coach.status(road)?.tile ?? 0) >= 30);
  expect(lying()).toEqual([]);
  expect(run.score(road)).toMatchObject({ score: 5, lost: 1 });
  expect(alice.events().filter((e) => e.name === 'coach:bagTrampled').map((e) => e.data)).toEqual([{ at: roadTile(30) }]);
});

scenario('R4, R6: nobody is bowled over by a coach that stops in front of them', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { road, coach, at, meet } = await inTheWay(world, 30);
  world.server.modules.use('roadworks').block(road, [roadTile(29)]);
  await meet();
  await world.advance({ seconds: 2 });
  expect(coach.status(road)).toMatchObject({ tile: 28, state: 'stopped' });
  expect(at()).toMatchObject(roadTile(30));
});

scenario('R6: every tile of the road has a verge close by, and no wall between', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const road = world.instance(ROAD) as MapInstance;
  // The furthest is from the middle of Dun Bridge.
  const far = path.flatMap((tile, n) => {
    const verge = vergeNear(road, tile, path);
    const steps = verge === undefined ? Infinity : Math.abs(verge.x - tile.x) + Math.abs(verge.y - tile.y);
    return steps > 5 ? [{ n, steps }] : [];
  });
  expect(far).toEqual([]);
});
