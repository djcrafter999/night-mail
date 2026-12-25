import { capture } from '@flagstone-engine/cli';
import { office, PATH, type Point, tollBar } from '../../map-scripts/post_road.ts';

/**
 * The places of the road from Half-Way Bar to Saltwick Quay, one shot each:
 *   npx flagstone capture tests/captures/second-half.ts
 */
export const secondHalf = capture(async (c) => {
  const outside = (village: Parameters<typeof office>[0], side: -1 | 1): Point => {
    const { door } = office(village);
    return [door[0], door[1] - side];
  };
  const [bellX, bellY] = tollBar('crowle_bar').bell;
  const shots: [string, Point][] = [
    ['crowle-office', outside('crowle', -1)],
    ['crowle-bar', [bellX - 1, bellY]],
    ['thrush-hill-office', outside('thrush_hill', 1)],
    ['gallows-corner', PATH[1950] as Point],
    ['dun-bridge', PATH[2152] as Point],
    ['dunmere-office', outside('dunmere', -1)],
    ['quay', PATH[2400] as Point],
  ];
  for (const [name, [x, y]] of shots) {
    await c.admin(`teleport ${c.player.name} ${x} ${y} 0 night-mail:post_road`);
    await c.wait(1500);
    await c.shot(`issue-17-${name}`);
  }
});
