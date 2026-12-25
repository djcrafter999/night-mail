import { capture } from '@flagstone-engine/cli';
import { barPost, BRANCHES, type Point, tollBar } from '../../map-scripts/post_road.ts';

const ROAD = 'night-mail:post_road';
const [POST_X, POST_Y] = barPost('hobbs');

/**
 * Nobody swings the bar: the coach turns down the Low Road, and the washout stops it:
 *   npx flagstone capture tests/captures/washout.ts --browser /opt/pw-browsers/chromium
 */
export const washout = capture(async (c) => {
  const { from, path } = BRANCHES.low_road;
  const me = c.player.name;
  await c.admin(`teleport ${me} ${POST_X + 7} ${POST_Y - 3} 0 ${ROAD}`);
  await c.wait(1200);
  await c.admin(`roadworks:fork ${me} fork_hobbs high_road`);
  await c.admin(`roadworks:branches ${me} clear`);
  for (const bar of ['hartle_bar', 'nettle_bar'] as const) {
    const [x, y] = tollBar(bar).gate;
    await c.admin(`roadworks:clear ${me} ${x - 1},${y} ${x},${y} ${x + 1},${y}`);
  }
  await c.admin(`coach:road ${me} 60`);
  // Its last road tiles before the fork.
  await c.wait(840 * 60);
  c.record({ fps: 8 });
  await c.wait(3200);
  await c.stop('issue-42-low-road');
  const [x, y] = path[1000 - from] as Point;
  await c.admin(`teleport ${me} ${x + 1} ${y + 3} 0 ${ROAD}`);
  await c.wait(7000);
  await c.shot('issue-42-washout', { clip: 'page' });
});
