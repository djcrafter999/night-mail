import type { MapBuilder } from '@flagstone-engine/schema';
import { buildPostRoad } from './post_road.ts';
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

/** Global tile IDs of the placeholder tileset (`flagstone docs content`). */
const GRASS = 1;
const DIRT = 2;
const WALL = 5;
const WATER = 6;
const TREE = 7;

function field(b: MapBuilder, name: string) {
  const test = b.newMap(name, {
    width: 32,
    height: 24,
    tilesets: ['night-mail:placeholder'],
    layers: [{ id: 'ground', pass: 'ground' }],
  });
  test.fill(GRASS).rect(0, 0, 32, 24, WALL, { outline: true });
  // The road, one tile wide: east along the top, south, then back west.
  test.rect(2, 5, 27, 1, DIRT).rect(28, 5, 1, 14, DIRT).rect(2, 18, 27, 1, DIRT);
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
