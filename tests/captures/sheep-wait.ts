import { capture } from '@flagstone-engine/cli';
import { PATH, type Point, sheepHome } from '../../map-scripts/post_road.ts';

/**
 * Five sheep at Mossford Common as the coach goes by, faster than on any night:
 * one that comes to the road waits until it is past.
 *   npx flagstone capture tests/captures/sheep-wait.ts --browser /opt/pw-browsers/chromium
 */
export const sheepWait = capture(async (c) => {
  const me = c.player.name;
  const [x] = sheepHome('common');
  const [, roadY] = PATH[440] as Point;
  const PACE = 120;
  await c.admin(`teleport ${me} ${x} ${roadY + 3} 0 night-mail:post_road`);
  await c.wait(1000);
  const [gateX, gateY] = PATH[150] as Point;
  await c.admin(`roadworks:clear ${me} ${gateX - 1},${gateY} ${gateX},${gateY} ${gateX + 1},${gateY}`);
  await c.admin(`coach:road ${me} ${PACE}`);
  await c.wait(410 * PACE - 12_000);
  await c.admin(`roadworks:sheep ${me} 5`);
  await c.wait(12_000);
  c.record({ fps: 10 });
  await c.wait(28 * PACE);
  await c.shot('issue-34-sheep-wait');
  await c.wait(25 * PACE);
  await c.stop('issue-34-sheep-wait');
});
