import { fileURLToPath } from 'node:url';
import type { FloorPoint, MapInstance } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { barPost, BRANCHES, MILESTONE, PATH, type Point } from '../map-scripts/post_road.ts';
import { COUNTRYSIDE } from '../map-scripts/tiles/countryside.ts';
import { ROAD_FEATURES } from '../map-scripts/tiles/road_features.ts';
import { sharedRoad } from '../modules/shared/test_road.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const ROAD = 'night-mail:post_road';

/** What a player sees on a tile of the road, as the road feature it is and the part of it, and whether it blocks. */
function lookingAt(world: TestWorld, road: MapInstance) {
  const { tilesets } = road.map.meta;
  const count = (id: string): number => world.server.world.project.tilesets.get(id as never)?.count ?? NaN;
  const first = 1 + tilesets.slice(0, tilesets.indexOf('night-mail:road_features' as never)).reduce((sum, id) => sum + count(id), 0);
  return (tiles: readonly FloorPoint[]) =>
    tiles.map(({ x, y, floor }) => {
      const index = road.tileAt(x, y, floor, 'ground') - first;
      const [name, looks] = Object.entries(ROAD_FEATURES).find(([, at]) => [at].flat().includes(index as never)) ?? ['road', []];
      return `${name} ${[looks].flat().indexOf(index as never)} ${road.grid.blocksMove(x, y) ? 'blocks' : `costs ${road.grid.moveCost(x, y)}`}`;
    });
}
const shown = (name: keyof typeof ROAD_FEATURES, how: string, parts = [0, 1, 2]) => parts.map((part) => `${name} ${part} ${how}`);
const points = (tiles: readonly Point[]): FloorPoint[] => tiles.map(([x, y]) => ({ x, y, floor: 0 }));

async function onRoad(start: Promise<TestWorld>) {
  const world = await sharedRoad(start);
  const alice = await world.bot('alice');
  expect(world.command(`teleport alice 114 67 0 ${ROAD}`)).toMatchObject({ ok: true });
  await world.advance({ ticks: 2 });
  const road = world.instance(ROAD) as MapInstance;
  return { world, alice, road, roadworks: world.server.modules.use('roadworks'), look: lookingAt(world, road) };
}

scenario('R13: a shut toll gate looks shut and blocks, and an open one looks open and costs what the road does', async (t) => {
  const { world, alice, road, roadworks, look } = await onRoad(t.startGame(game));
  const hartle = () => roadworks.gates(road).find(({ roadTile }) => roadTile === 150);
  const tiles = hartle()?.tiles ?? [];
  expect(look(tiles)).toEqual(shown('gateClosed', 'blocks'));
  expect(await alice.intent('roadworks:action', {})).toMatchObject({ ok: true });
  await world.advance({ seconds: 9 });
  expect(hartle()?.state).toBe('open');
  expect(look(tiles)).toEqual(shown('gateOpen', 'costs 0.75'));
  await world.advance({ seconds: 45 });
  expect(hartle()?.state).toBe('closed');
  expect(look(tiles)).toEqual(shown('gateClosed', 'blocks'));
});

scenario('R14: a branch lies right across the road whichever way it runs, and leaves nothing behind', async (t) => {
  const { road, roadworks, look } = await onRoad(t.startGame(game));
  roadworks.dropBranches(road);
  const seen = new Set<string>();
  for (const { entity, tiles } of roadworks.branches(road)) {
    const name = tiles[0]?.y === tiles[1]?.y ? 'branchEast' : 'branchSouth';
    seen.add(name);
    expect(look(tiles)).toEqual(shown(name, 'blocks'));
    roadworks.clearBranch(road, entity);
    expect(look(tiles)).toEqual(tiles.map(() => 'road -1 costs 0.75'));
  }
  expect(seen).toEqual(new Set(['branchEast', 'branchSouth']));
});

scenario('R17: the swing bar and its washout are seen on the way that is shut, and the bar hangs from its post', async (t) => {
  const { road, roadworks, look } = await onRoad(t.startGame(game));
  roadworks.setFork(road, 'fork_hobbs', { open: 'high_road', bar: true });
  const bar = () => {
    const [found] = roadworks.bars(road);
    if (found === undefined) throw new Error('There is no swing bar.');
    return found;
  };
  const [x, y] = barPost('hobbs');
  expect(road.grid.blocksMove(x, y)).toBe(true);
  /** Which end of the bar is beside the post: the iron end that its picture hangs by. */
  const hungBy = () => bar().tiles.findIndex((tile) => Math.abs(tile.x - x) + Math.abs(tile.y - y) === 1);
  const before = bar().tiles;
  expect(look(before)).toEqual(shown('barSouth', 'blocks'));
  expect(hungBy()).toBe(2);
  roadworks.swingBar(road, bar().entity);
  expect(look(before)).toEqual(before.map(() => 'road -1 costs 0.75'));
  expect(look(bar().tiles)).toEqual(shown('barEast', 'blocks'));
  expect(hungBy()).toBe(0);

  // The hole, row by row from its north-west corner.
  const { from, path } = BRANCHES.low_road;
  const [first, last] = [path[1000 - from], path[1002 - from]] as [Point, Point];
  const [left, top] = [Math.min(first[0], last[0]), Math.min(first[1], last[1])];
  const corner: Point = first[0] === last[0] ? [left - 1, top] : [left, top - 1];
  const hole = Array.from({ length: 9 }, (_, i): Point => [corner[0] + (i % 3), corner[1] + Math.floor(i / 3)]);
  expect(look(points(hole))).toEqual(shown('washout', 'blocks', [0, 1, 2, 3, 4, 5, 6, 7, 8]));
});

scenario("the milestone at Hobb's Fork stands clear of the road and its verges", async (t) => {
  const { road } = await onRoad(t.startGame(game));
  const [x, y] = MILESTONE;
  expect(road.tileAt(x, y, 0, 'ground')).toBe(1 + COUNTRYSIDE.milestone);
  expect(road.grid.blocksMove(x, y)).toBe(true);
  for (const path of [PATH, BRANCHES.low_road.path])
    expect(Math.min(...path.map(([i, j]) => Math.max(Math.abs(i - x), Math.abs(j - y))))).toBeGreaterThan(2);
});
