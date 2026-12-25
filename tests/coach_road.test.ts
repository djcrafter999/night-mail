import { fileURLToPath } from 'node:url';
import { type MapInstance, Position, Sprite } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { PATH, type Point } from '../map-scripts/post_road.ts';
import type {} from '../modules/coach/shared.ts';
import type {} from '../modules/roadworks/shared.ts';
import { sharedRoad } from '../modules/shared/test_road.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const ROAD = 'night-mail:post_road';
const TICK_MS = 50;

/** The index of each tile of the road, and -1 and -2 for the two behind road tile 0. */
const [startX, startY] = PATH[0] as Point;
const roadTileAt = new Map<string, number>([
  ...PATH.map(([x, y], n) => [`${x},${y}`, n] as const),
  [`${startX - 1},${startY}`, -1],
  [`${startX - 2},${startY}`, -2],
]);

/** The road with every toll gate and branch cleared away, so that nothing stops the coach. */
function openRoad(world: TestWorld) {
  const road = world.instance(ROAD) as MapInstance;
  const roadworks = world.server.modules.use('roadworks');
  for (const gate of roadworks.gates(road)) roadworks.clear(road, gate.tiles);
  for (const { entity } of roadworks.branches(road)) roadworks.clearBranch(road, entity);
  return { road, coach: world.server.modules.use('coach') };
}

for (const paceMs of [300, 280, 240])
  scenario(`R1, R27: at ${paceMs} ms a tile the coach runs from road tile 0 to 2,400 together and to time`, async (t) => {
    const world = await sharedRoad(t.startGame(game));
    const { road, coach } = openRoad(world);
    const { entities, tile } = coach.startOnRoad(road, paceMs);
    expect(tile).toBe(0);
    expect(entities.map((id) => road.entities.get(id, Sprite)?.spriteId)).toEqual([
      'night-mail:coach_leaders',
      'night-mail:coach_wheelers',
      'night-mail:coach_body',
    ]);
    await world.advance({ ticks: 1 }); // it leaves on this tick
    const left = world.tick;
    const reached: number[] = [0];
    while (reached.length < PATH.length) {
      const [leaders = NaN, ...others] = entities.map((id) => {
        const at = road.entities.get(id, Position);
        return roadTileAt.get(`${at?.x},${at?.y}`);
      });
      // Consecutive road tiles, on every tick of the run.
      if (others[0] !== leaders - 1 || others[1] !== leaders - 2 || coach.status(road)?.tile !== leaders)
        throw new Error(`After ${world.tick - left} ticks the chain is on ${leaders}, ${others.join(', ')}.`);
      if (leaders === reached.length) reached.push(world.tick - left);
      else if (leaders !== reached.length - 1) throw new Error(`The leaders jumped to road tile ${leaders}.`);
      // Late already, or stopped: the next tile is overdue by a whole tick.
      if ((world.tick - left - 1) * TICK_MS >= reached.length * paceMs) throw new Error(`Late for road tile ${reached.length}.`);
      if (reached.length < PATH.length) await world.advance({ ticks: 1 });
    }
    // Never early either.
    reached.forEach((ticks, n) => expect(ticks * TICK_MS, `road tile ${n}`).toBeGreaterThanOrEqual(n * paceMs));
    expect((reached[1000] as number) * TICK_MS).toBe(1000 * paceMs); // at 300 ms, exactly 300 seconds
    await world.advance({ ticks: 1 });
    expect(coach.status(road)).toMatchObject({ tile: 2400, state: 'arrived' });
  });

scenario('R27: a player beside the road cannot step onto a tile of the coach, and can once it is by', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { road, coach } = openRoad(world);
  const alice = await world.bot('alice');
  // Beside a bend, at road tile 60, where the coach turns south.
  const [x, y] = PATH[60] as Point;
  expect(world.command(`teleport alice ${x} ${y - 1} 0 ${ROAD}`)).toMatchObject({ ok: true });
  await alice.waitFor(() => alice.mapId() === ROAD && alice.self().x === x && alice.self().y === y - 1);
  const { entities } = coach.startOnRoad(road, 300);
  const refusedBy = new Set<number>();
  while ((coach.status(road)?.tile ?? 0) < 63) {
    const there = entities.findIndex((id) => {
      const at = road.entities.get(id, Position);
      return at?.x === x && at.y === y;
    });
    if (there < 0) await world.advance({ ticks: 1 });
    else {
      expect(await alice.step('south')).toEqual({ ok: false, code: 'occupied' });
      refusedBy.add(there);
    }
  }
  expect([...refusedBy]).toEqual([0, 1, 2]);
  await world.advance({ seconds: 1 });
  expect(await alice.step('south')).toEqual({ ok: true });
});

scenario('R1: only the copy of the map a player is in gets the coach, and only a map with a road has one', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { road, coach } = openRoad(world);
  await world.bot('alice');
  expect(world.command('coach:road alice')).toMatchObject({ ok: false, output: expect.stringContaining('no road.path') });
  expect(world.command(`teleport alice ${startX} ${startY + 2} 0 ${ROAD}`)).toMatchObject({ ok: true });
  await world.advance({ seconds: 1 });
  expect(world.command('coach:road alice')).toMatchObject({ ok: true });
  await world.advance({ seconds: 4 });
  expect(coach.status(road)?.tile).toBe(13);
  expect(coach.status(world.instance('night-mail:test') as MapInstance)).toBeUndefined();
});
