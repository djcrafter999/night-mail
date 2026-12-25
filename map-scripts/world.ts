import type { MapBuilder } from '@flagstone-engine/schema';
import { buildPostRoad } from './post_road.ts';

/**
 * Builds the maps: the post road (post_road.ts) and the test map, a small
 * field with a road that bends twice, where modules are tried out.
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

export default (b: MapBuilder): string => {
  const test = b.newMap('test', {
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

  return `Built the test map (a road with two bends). ${buildPostRoad(b)}`;
};
