import type { MapBuilder } from '@flagstone-engine/schema';
import { buildPostRoad } from './post_road.ts';
import { COUNTRYSIDE } from './tiles/countryside.ts';
import { buildYard } from './yard.ts';

/**
 * Builds the maps: the yard (yard.ts), the post road (post_road.ts) and the
 * test maps, a small field with a road that bends twice, where modules are
 * tried out. `test_private` is the same field, but each party gets its own copy of it.
 *
 * The files in content/maps/ are this script's output. To change the map,
 * edit this script, delete content/maps/ and run:
 *   flagstone map script map-scripts/world.ts
 */

const GRASS = `countryside/${COUNTRYSIDE.grass[0]}`;
const LANE = `countryside/${COUNTRYSIDE.lane[0]}`;
const HEDGE = `countryside/${COUNTRYSIDE.hedge[0]}`;
const WATER = `countryside/${COUNTRYSIDE.water[0]}`;
const TREE = `countryside/${COUNTRYSIDE.tree[0]}`;

function field(b: MapBuilder, name: string) {
  const test = b.newMap(name, {
    width: 32,
    height: 24,
    tilesets: ['night-mail:countryside', 'night-mail:road_features'],
    layers: [{ id: 'ground', pass: 'ground' }],
  });
  test.fill(GRASS).rect(0, 0, 32, 24, HEDGE, { outline: true });
  // The road, one tile wide: east along the top, south, then back west.
  test.rect(2, 5, 27, 1, LANE).rect(28, 5, 1, 14, LANE).rect(2, 18, 27, 1, LANE);
  test.rect(12, 10, 6, 3, WATER);
  for (const [x, y] of [
    [6, 2],
    [21, 3],
    [7, 9],
    [23, 14],
    [10, 21],
    [25, 21],
  ] as const)
    test.set(x, y, TREE);
  test.place({ id: 'start', type: 'spawn_point', x: 3, y: 5 });
  return test;
}

export default (b: MapBuilder): string => {
  field(b, 'test');
  field(b, 'test_private').props({ instancePolicy: 'perParty' });

  return `Built the test maps (a road with two bends). ${buildYard(b)} ${buildPostRoad(b)}`;
};
