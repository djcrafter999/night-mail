import { fileURLToPath } from 'node:url';
import { Blocker, type FloorPoint, type MapInstance, Position } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { PATH, type Point } from '../map-scripts/post_road.ts';
import type {} from '../modules/coach/shared.ts';
import type {} from '../modules/roadworks/shared.ts';
import { sharedRoad } from '../modules/shared/test_road.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const ROAD = 'night-mail:post_road';
const BLOCK = 100;
/** 2 seconds. */
const EVERY = 2 * 20;

const roadTile = (n: number): FloorPoint => {
  const [x, y] = PATH[n] as Point;
  return { x, y, floor: 0 };
};

/** Alice on the verge at road tile 0, and every event of the coach she is sent, with the leaders' tile at that moment. */
async function watchedRoad(world: TestWorld) {
  const alice = await world.bot('alice');
  const [x, y] = PATH[0] as Point;
  expect(world.command(`teleport alice ${x} ${y + 2} 0 ${ROAD}`)).toMatchObject({ ok: true });
  await alice.waitFor(() => alice.mapId() === ROAD);
  const road = world.instance(ROAD) as MapInstance;
  const coach = world.server.modules.use('coach');
  const roadworks = world.server.modules.use('roadworks');
  const seen: { name: string; data: unknown; tick: number; tile: number }[] = [];
  const told = () => alice.events().filter((e) => e.name.startsWith('coach:'));
  return {
    alice,
    road,
    coach,
    roadworks,
    seen,
    alarms: () => seen.filter((e) => e.name === 'coach:alarm'),
    /** Runs until the leaders reach a road tile or the coach stops, and notes each event on its tick. */
    runTo: async (tile: number): Promise<void> => {
      for (let i = 0; i < 20_000; i++) {
        const now = coach.status(road);
        if (now === undefined || now.state !== 'moving' || now.tile >= tile) return;
        await world.advance({ ticks: 1 });
        for (const { name, data } of told().slice(seen.length))
          seen.push({ name, data, tick: road.tick, tile: coach.status(road)?.tile ?? NaN });
      }
      throw new Error(`The coach never reached road tile ${tile}.`);
    },
  };
}

scenario('R4, R5: a block at road tile 100 sounds the alarm from tile 88 every 2 seconds and stops the coach at 99', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { road, coach, roadworks, seen, alarms, runTo } = await watchedRoad(world);
  roadworks.block(road, [roadTile(BLOCK)]);
  coach.startOnRoad(road, 300);
  await runTo(200);
  expect(coach.status(road)).toMatchObject({ tile: 99, state: 'stopped', stoppedAt: 'road tile 100' });
  // 11 tiles at 300 ms are 3.3 seconds: time for two calls.
  const [first, second] = alarms();
  expect(alarms()).toHaveLength(2);
  expect(first).toMatchObject({ tile: 88, data: { at: roadTile(86), blockedTile: BLOCK } });
  expect((second?.tick ?? 0) - (first?.tick ?? 0)).toBe(EVERY);
  expect(seen.at(-1)).toMatchObject({ name: 'coach:stopped', data: { at: roadTile(97), tile: 99, place: 'road tile 100' } });

  // It is over: no more calls, and clearing the road does not set it off again.
  const events = seen.length;
  roadworks.clear(road, [roadTile(BLOCK)]);
  await world.advance({ seconds: 5 });
  expect(coach.status(road)).toMatchObject({ tile: 99, state: 'stopped' });
  await runTo(200);
  expect(seen).toHaveLength(events);
});

scenario('R5: the alarm stops when the block is cleared, and sounds again for the next one', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { road, coach, roadworks, seen, alarms, runTo } = await watchedRoad(world);
  roadworks.block(road, [roadTile(BLOCK)]);
  coach.startOnRoad(road, 300);
  await runTo(87);
  expect(alarms()).toHaveLength(0);
  await runTo(90);
  expect(alarms()).toHaveLength(1);
  roadworks.clear(road, [roadTile(BLOCK)]);
  await runTo(110);
  expect(alarms()).toHaveLength(1);
  roadworks.block(road, [roadTile(120)]);
  await runTo(112);
  expect(alarms().map((e) => e.data)).toMatchObject([{ blockedTile: BLOCK }, { blockedTile: 120 }]);
  roadworks.clear(road, [roadTile(120)]);
  await runTo(130);
  expect(coach.status(road)).toMatchObject({ tile: 130, state: 'moving' });
  expect(coach.status(road)?.stoppedAt).toBeUndefined();
  expect(seen.filter((e) => e.name === 'coach:stopped')).toHaveLength(0);
});

scenario('R4, R5: a closed toll gate sounds the alarm, and the coach is stopped at that toll bar', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { road, coach, seen, alarms, runTo } = await watchedRoad(world);
  coach.startOnRoad(road, 240);
  await runTo(200);
  expect(alarms()[0]).toMatchObject({ tile: 138, data: { blockedTile: 150 } });
  expect(coach.status(road)).toMatchObject({ tile: 149, state: 'stopped', stoppedAt: 'Hartle Bar' });
  expect(seen.at(-1)).toMatchObject({ name: 'coach:stopped', data: { tile: 149, place: 'Hartle Bar' } });
});

scenario('R4: a coach that meets a branch is stopped at a fallen branch', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { road, coach, roadworks, runTo } = await watchedRoad(world);
  for (const { tiles } of roadworks.gates(road)) roadworks.clear(road, tiles);
  roadworks.dropBranches(road, ['branch_site_1']);
  coach.startOnRoad(road, 50);
  await runTo(600);
  expect(coach.status(road)).toMatchObject({ tile: 479, state: 'stopped', stoppedAt: 'a fallen branch' });
});

scenario('R4, R5: something standing on the road, as a sheep will, sounds the alarm and stops the coach too', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { road, coach, alarms, runTo } = await watchedRoad(world);
  const sheep = road.entities.create();
  road.entities.set(sheep, Position, { ...roadTile(30), facing: 'south' });
  road.entities.set(sheep, Blocker, { movement: true, sight: false });
  coach.startOnRoad(road, 300);
  await runTo(200);
  expect(alarms()[0]).toMatchObject({ tile: 18, data: { blockedTile: 30 } });
  expect(coach.status(road)).toMatchObject({ tile: 29, state: 'stopped' });
});

scenario('R5, R6: a player on the road ahead sets off no alarm', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { alice, road, coach, alarms, runTo } = await watchedRoad(world);
  const { x, y } = roadTile(30);
  expect(world.command(`teleport alice ${x} ${y} 0 ${ROAD}`)).toMatchObject({ ok: true });
  await alice.waitFor(() => alice.self().x === x && alice.self().y === y);
  coach.startOnRoad(road, 300);
  await runTo(28);
  expect(coach.status(road)).toMatchObject({ tile: 28, state: 'moving' });
  expect(alarms()).toHaveLength(0);
});

scenario('R4: a block on one copy of the road neither stops nor alarms the coach on another', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { road, coach, roadworks, alarms, runTo } = await watchedRoad(world);
  const copy = world.server.world.instances.create(ROAD as MapInstance['mapId'], 'crew');
  roadworks.block(copy, [roadTile(20)]);
  coach.startOnRoad(copy, 300);
  coach.startOnRoad(road, 300);
  await runTo(25);
  expect(coach.status(copy)).toMatchObject({ tile: 19, state: 'stopped' });
  expect(coach.status(road)).toMatchObject({ tile: 25, state: 'moving' });
  expect(alarms()).toHaveLength(0);
});
