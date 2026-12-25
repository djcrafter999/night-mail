import { capture } from '@flagstone-engine/cli';
import { bridgeLamps, tollBar } from '../../map-scripts/post_road.ts';

const ROAD = 'night-mail:post_road';
const { first } = bridgeLamps('mossford');

/**
 * The coach comes to Mossford Water with its lamps out, and will not cross:
 *   npx flagstone capture tests/captures/dark-bridge.ts --browser /opt/pw-browsers/chromium
 */
export const darkBridge = capture(async (c) => {
  const me = c.player.name;
  await c.admin(`teleport ${me} ${first[0] - 5} ${first[1] + 3} 0 ${ROAD}`);
  await c.wait(1200);
  await c.admin(`roadworks:lamps ${me} 60`);
  await c.admin(`roadworks:branches ${me} clear`);
  const [x, y] = tollBar('hartle_bar').gate;
  await c.admin(`roadworks:clear ${me} ${x - 1},${y} ${x},${y} ${x + 1},${y}`);
  await c.wait(100);
  await c.admin(`coach:road ${me} 60`);
  await c.wait(548 * 60);
  await c.shot('issue-44-coach-near');
  await c.wait(3500);
  await c.shot('issue-44-stopped', { clip: 'page' });
});
