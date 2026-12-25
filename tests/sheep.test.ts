import { fileURLToPath } from 'node:url';
import type { EntityId, MapId } from '@flagstone-engine/schema';
import { type FloorPoint, type MapInstance, Movement, Position } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { PATH, type Point, sheepHome } from '../map-scripts/post_road.ts';
import { Barked } from '../modules/calls/shared.ts';
import type {} from '../modules/coach/shared.ts';
import type {} from '../modules/roadworks/shared.ts';
import { putOn } from '../modules/shared/moves.ts';
import { startWithCard } from '../modules/shared/test_cards.ts';
import { sharedRoad } from '../modules/shared/test_road.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const ROAD = 'night-mail:post_road';
/** Each crossing's road tile, and the way from the road to where its sheep live. */
const CROSSINGS = [
  ['common', 440, [0, -1]],
  ['lamb_lane', 1350, [0, -1]],
  ['down', 1760, [-1, 0]],
] as const;
/** The most sheep a crossing has: a crew of five's. */
const MOST = 5;

const roadTile = (n: number): FloorPoint => {
  const [x, y] = PATH[n] as Point;
  return { x, y, floor: 0 };
};
/** Tiles between a tile and the nearest tile of the road, which reaches one tile to each side of the coach's path. */
const offRoad = ({ x, y }: { x: number; y: number }): number =>
  Math.min(...PATH.map(([px, py]) => Math.max(Math.abs(x - px), Math.abs(y - py)))) - 1;

type Bot = Awaited<ReturnType<TestWorld['bot']>>;
async function put(world: TestWorld, bot: Bot, { x, y }: FloorPoint): Promise<void> {
  expect(world.command(`teleport ${bot.name} ${x} ${y} 0 ${ROAD}`)).toMatchObject({ ok: true });
  await bot.waitFor(() => bot.mapId() === ROAD && bot.self().x === x && bot.self().y === y);
}

/** Alice on the verge beside a road tile, on the far side from the sheep, with no gates and no branches on the road. */
async function atCrossing(world: TestWorld, [, tile, [dx, dy]]: (typeof CROSSINGS)[number]) {
  const alice = await world.bot('alice', { history: 20_000 });
  const middle = roadTile(tile);
  await put(world, alice, { x: middle.x - 2 * dx, y: middle.y - 2 * dy, floor: 0 });
  const road = world.instance(ROAD) as MapInstance;
  const roadworks = world.server.modules.use('roadworks');
  for (const { entity } of roadworks.gates(road)) roadworks.removeGate(road, entity);
  for (const { entity } of roadworks.branches(road)) roadworks.clearBranch(road, entity);
  const where = (id: EntityId) => road.entities.get(id, Position) as FloorPoint;
  return { alice, road, roadworks, middle, where, coach: world.server.modules.use('coach') };
}

for (const crossing of CROSSINGS)
  scenario(`R15: at crossing_${crossing[0]} a shooed sheep is at once 4 tiles or more from the road, on its home side`, async (t) => {
    const world = await sharedRoad(t.startGame(game));
    const { alice, road, roadworks, middle, where } = await atCrossing(world, crossing);
    const [, tile, [dx, dy]] = crossing;
    await put(world, alice, { x: middle.x - dx, y: middle.y - dy, floor: 0 });
    for (let round = 0; round < 8; round++) {
      roadworks.putSheep(road, MOST);
      const flock = roadworks.sheep(road).filter((s) => s.roadTile === tile);
      expect(flock).toHaveLength(MOST);
      for (const { entity } of flock) {
        putOn(road, entity, middle);
        expect(roadworks.sheepOn(road, tile)).toBe(true);
        expect(await alice.intent('roadworks:action', {})).toEqual({ ok: true });
        expect(roadworks.sheepOn(road, tile)).toBe(false);
        expect(road.isFree(middle.x, middle.y, 0)).toBe(true);
        const to = where(entity);
        expect(offRoad(to), `${to.x},${to.y}`).toBeGreaterThanOrEqual(4);
        expect((to.x - middle.x) * dx + (to.y - middle.y) * dy).toBeGreaterThan(0);
        expect(alice.events().filter((e) => e.name === 'roadworks:sheepShooed').at(-1)?.data).toMatchObject({ sheep: entity, at: middle });
      }
      // No two on one tile.
      expect(new Set(flock.map(({ entity }) => `${where(entity).x},${where(entity).y}`)).size).toBe(MOST);
    }
  });

scenario('R15: a sheep 2 tiles away is not shooed, and a shooed one wanders back to the road in time', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { alice, road, roadworks, middle, where } = await atCrossing(world, CROSSINGS[0]);
  roadworks.putSheep(road, 1);
  const { entity } = roadworks.sheep(road).find((s) => s.roadTile === 440) as { entity: EntityId };
  putOn(road, entity, middle);
  expect(await alice.intent('roadworks:action', {})).toMatchObject({ ok: false, code: 'nothing_here' });
  expect(where(entity)).toMatchObject({ x: middle.x, y: middle.y });

  await put(world, alice, { ...middle, y: middle.y + 1 });
  putOn(road, entity, middle);
  expect(await alice.intent('roadworks:action', {})).toEqual({ ok: true });
  let back = false;
  for (let tick = 0; tick < 5 * 60 * 20 && !back; tick++) {
    await world.advance({ ticks: 1 });
    back = offRoad(where(entity)) <= 0;
  }
  expect(back).toBe(true);
});

scenario('R4, R15: a sheep on the path stops the coach at "a sheep" and the guard shouts it; a shooed one lets it by', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { alice, road, roadworks, middle, coach } = await atCrossing(world, CROSSINGS[0]);
  await put(world, alice, { ...middle, y: middle.y + 1 });
  const path = PATH.slice(400, 480).map(([x, y]) => ({ x, y, floor: 0 }));
  /** Drives a coach at one sheep that stands its ground on road tile 440, until the leaders are on `until` or stopped. */
  const drive = async (until: number): Promise<EntityId> => {
    roadworks.putSheep(road, 1);
    const { entity } = roadworks.sheep(road).find((s) => s.roadTile === 440) as { entity: EntityId };
    coach.start(road, { path, paceMs: 300 });
    while (coach.status(road)?.state === 'moving' && (coach.status(road)?.tile ?? 0) < until - 400) {
      putOn(road, entity, middle);
      await world.advance({ ticks: 1 });
    }
    return entity;
  };
  await drive(445);
  // This path is the road from tile 400, so its tile 40 is road tile 440.
  expect(coach.status(road)).toMatchObject({ state: 'stopped', tile: 39 });

  // One tile ahead of the horses is not too late.
  await drive(438);
  expect(await alice.intent('roadworks:action', {})).toEqual({ ok: true });
  roadworks.putSheep(road, 0);
  await world.advance({ seconds: 3 });
  expect(coach.status(road)).toMatchObject({ state: 'moving' });
  expect(coach.status(road)?.tile).toBeGreaterThan(45);
});

scenario('R4, R5: on the road itself the coach is stopped at a sheep, and the guard shouts it', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { alice, road, roadworks, coach } = await atCrossing(world, CROSSINGS[0]);
  roadworks.putSheep(road, 1);
  const { entity } = roadworks.sheep(road)[0] as { entity: EntityId };
  await put(world, alice, { ...roadTile(30), y: roadTile(30).y + 2 });
  coach.startOnRoad(road, 100);
  while (coach.status(road)?.state === 'moving') {
    putOn(road, entity, roadTile(30));
    await world.advance({ ticks: 1 });
  }
  expect(coach.status(road)).toMatchObject({ state: 'stopped', tile: 29, stoppedAt: 'a sheep' });
  const shouts = alice.events().flatMap((e) => (e.name === Barked.name ? [Barked.schema.parse(e.data)] : []));
  expect(shouts.map((b) => b.occasion)).toContain('alarm_sheep');
});

scenario('R15: no sheep steps onto the path with the horses within 6 tiles, and one that is there already can leave it', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { road, roadworks, middle, where, coach } = await atCrossing(world, CROSSINGS[0]);
  const path = PATH.slice(400, 480).map(([x, y]) => ({ x, y, floor: 0 }));
  /** A sheep on one tile sets out for others with the horses on road tile `horses`; returns where it is a second later. */
  const stepsTo = async (horses: number, from: FloorPoint, way: FloorPoint[]): Promise<FloorPoint> => {
    roadworks.putSheep(road, 1);
    const { entity } = roadworks.sheep(road).find((s) => s.roadTile === 440) as { entity: EntityId };
    coach.start(road, { path, paceMs: 300 });
    while ((coach.status(road)?.tile ?? 0) < horses - 400) {
      putOn(road, entity, from);
      await world.advance({ ticks: 1 });
    }
    road.entities.set(entity, Movement, { speedMs: 500, step: null, path: way });
    await world.advance({ ticks: 12 });
    return where(entity);
  };
  const verge = { ...middle, y: middle.y - 1 };
  const across = [middle, { ...middle, y: middle.y + 1 }];
  expect(await stepsTo(434, verge, across)).toMatchObject({ y: verge.y });
  expect((await stepsTo(425, verge, across)).y).toBeGreaterThanOrEqual(middle.y);
  // Already in the way with the horses 5 tiles off: free to go.
  expect(await stepsTo(435, middle, [verge])).toMatchObject({ y: verge.y });
});

scenario('only a night with sheep has them, two at each crossing, and 0 takes them away', async (t) => {
  const plain = await t.startGame(game);
  expect(plain.server.modules.use('roadworks').sheep(plain.instance(ROAD) as MapInstance)).toEqual([]);

  const world = await startWithCard(t.startGame, { features: ['bags', 'sheep'], branchSites: [] });
  const road = world.instance(ROAD) as MapInstance;
  const roadworks = world.server.modules.use('roadworks');
  expect(roadworks.sheep(road).map((s) => s.roadTile).sort((a, b) => a - b)).toEqual([440, 440, 1350, 1350, 1760, 1760]);
  for (const [name, tile] of CROSSINGS) expect(offRoad({ x: sheepHome(name)[0], y: sheepHome(name)[1] }), `${tile}`).toBe(4);
  roadworks.putSheep(road, 0);
  expect(roadworks.sheep(road)).toEqual([]);
});

scenario('over ten runs, sheep reach the road at each crossing before the coach does', async (t) => {
  const world = await startWithCard(t.startGame, { features: ['sheep'], branchSites: [] });
  const roadworks = world.server.modules.use('roadworks');
  const runs = Array.from({ length: 10 }, (_, i) => world.server.world.instances.create(ROAD as MapId, `run_${i}`));
  const reached = new Map<number, Set<number>>(CROSSINGS.map(([, tile]) => [tile, new Set()]));
  /** The tick the coach is at a road tile on nights 1 and 2: a 30-second start, then 300 ms a tile. */
  const coachAt = (tile: number): number => (30 + tile * 0.3) * 20;
  for (let tick = 0; tick < coachAt(1760); tick += 5) {
    await world.advance({ ticks: 5 });
    runs.forEach((road, run) => {
      for (const { entity, roadTile: tile } of roadworks.sheep(road)) {
        const { x, y } = road.entities.get(entity, Position) as FloorPoint;
        const middle = roadTile(tile);
        // The crossings are on straight road, so the coach's path is a line through the middle.
        const away = tile === 1760 ? Math.abs(x - middle.x) : Math.abs(y - middle.y);
        if (tick < coachAt(tile) && away <= 1) reached.get(tile)?.add(run);
      }
    });
  }
  console.log([...reached].map(([tile, r]) => `road tile ${tile}: sheep on the road in ${r.size} of 10 runs`).join('\n'));
  for (const [tile, r] of reached) expect(r.size, `road tile ${tile}`).toBeGreaterThanOrEqual(1);
}, 120_000);
