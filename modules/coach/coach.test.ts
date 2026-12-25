import { fileURLToPath } from 'node:url';
import type { MapInstance } from '@flagstone-engine/sim';
import { Blocker, Position } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { botOnField } from '../shared/test_field.ts';
import { tilesThrough } from './path.ts';
import type {} from './shared.ts';

const game = fileURLToPath(new URL('../..', import.meta.url));

/** The test map's road: east, south round the first bend, west round the second. 66 tiles. */
const ROAD = tilesThrough([
  { x: 2, y: 5, floor: 0 },
  { x: 28, y: 5, floor: 0 },
  { x: 28, y: 18, floor: 0 },
  { x: 2, y: 18, floor: 0 },
]);

/** The path index of each entity's tile, leaders first (-1: off the path). */
function tilesOf(instance: MapInstance, entities: readonly number[]): number[] {
  return entities.map((id) => {
    const p = instance.entities.get(id as never, Position);
    return ROAD.findIndex((t) => t.x === p?.x && t.y === p.y);
  });
}

const setUp = (world: TestWorld) => ({
  coach: world.server.modules.use('coach'),
  instance: world.instance('night-mail:test') as MapInstance,
});

for (const [paceMs, fiftyTiles] of [
  [300, 300],
  [280, 280],
  [240, 240],
  [360, 360],
] as const)
  scenario(`coach: at ${paceMs} ms a tile the chain keeps together and to time for 50 tiles, round two bends`, async (t) => {
    const world = await t.startGame(game);
    const { coach, instance } = setUp(world);
    const { entities } = coach.start(instance, { path: ROAD, paceMs });
    expect(tilesOf(instance, entities)).toEqual([2, 1, 0]);
    await world.advance({ ticks: 1 }); // it sets off on this tick
    for (let tick = 1; tick <= fiftyTiles; tick++) {
      await world.advance({ ticks: 1 });
      // The tile it should be on by the exact time: never early, never a whole tick late.
      const lead = 2 + Math.floor((tick * 50) / paceMs);
      expect(tilesOf(instance, entities), `after ${tick} ticks`).toEqual([lead, lead - 1, lead - 2]);
    }
    expect(coach.status(instance)).toMatchObject({ tile: 52, state: 'moving' });
  });

scenario('coach: it arrives at the end of its path and stands there', async (t) => {
  const world = await t.startGame(game);
  const { coach, instance } = setUp(world);
  const { entities } = coach.start(instance, { path: ROAD, paceMs: 300 });
  await world.advance({ seconds: 25 });
  expect(coach.status(instance)).toMatchObject({ tile: 65, state: 'arrived' });
  expect(tilesOf(instance, entities)).toEqual([65, 64, 63]);
});

scenario('coach: a player cannot step onto a tile of the chain, and sees it move (R27)', async (t) => {
  const world = await t.startGame(game);
  const { coach, instance } = setUp(world);
  const alice = await botOnField(world, 'alice');
  expect(await alice.moveTo(10, 6)).toEqual({ ok: true });
  const { entities } = coach.start(instance, { path: ROAD, paceMs: 300 });
  const onTile = () => entities.findIndex((id) => instance.entities.get(id, Position)?.x === 10);
  const refusedBy = new Set<number>();
  while ((coach.status(instance)?.tile ?? 0) < 11) {
    // Beside the road, she tries for (10, 5) all the time that one of the three stands there.
    const there = onTile();
    if (there < 0) {
      await world.advance({ ticks: 1 });
      continue;
    }
    expect(alice.see(entities[there] as number)?.get(Position)).toMatchObject({ x: 10, y: 5 });
    expect(await alice.step('north')).toEqual({ ok: false, code: 'occupied' });
    refusedBy.add(there);
  }
  expect([...refusedBy]).toEqual([0, 1, 2]);
  await world.advance({ seconds: 1 });
  expect(await alice.step('north')).toEqual({ ok: true });
});

scenario('coach: it stops short of a tile that is taken', async (t) => {
  const world = await t.startGame(game);
  const { coach, instance } = setUp(world);
  // Not a player: they are bowled over (R6).
  const sheep = instance.entities.create();
  instance.entities.set(sheep, Position, { x: 12, y: 5, floor: 0, facing: 'south' });
  instance.entities.set(sheep, Blocker, { movement: true, sight: false });
  const { entities } = coach.start(instance, { path: ROAD, paceMs: 280 });
  await world.advance({ seconds: 5 });
  expect(coach.status(instance)).toMatchObject({ tile: 9, state: 'stopped' });
  expect(tilesOf(instance, entities)).toEqual([9, 8, 7]);
  expect(instance.entities.get(sheep, Position)).toMatchObject({ x: 12, y: 5 });
});

scenario('coach: a path it cannot walk is refused', async (t) => {
  const world = await t.startGame(game);
  const { coach, instance } = setUp(world);
  const start = (path: typeof ROAD) => () => coach.start(instance, { path, paceMs: 300 });
  expect(start(ROAD.slice(0, 3))).toThrow('more than 3 tiles');
  expect(start(ROAD.filter((_, i) => i !== 9))).toThrow('gap before its tile 9');
  expect(start(tilesThrough([{ x: 0, y: 5, floor: 0 }, { x: 9, y: 5, floor: 0 }]))).toThrow('(0, 5) is not free');
  expect(coach.status(instance)).toBeUndefined();
});
