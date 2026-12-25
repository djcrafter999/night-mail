import { capture } from '@flagstone-engine/cli';
import { barPost } from '../../map-scripts/post_road.ts';

/**
 * The Fork on the night board, and its washout on the route strip, seen from Hobb's Fork:
 *   npx flagstone capture tests/captures/fork-night.ts --browser /opt/pw-browsers/chromium
 */
export const forkNight = capture(async (c) => {
  const me = c.player.name;
  await c.admin(`teleport ${me} 24 11 0 night-mail:yard`);
  await c.waitFor(async () => (await c.player.attribute('self')) === '24,11');
  await c.wait(500);
  await c.player.press('KeyE');
  await c.waitFor(async () => ((await c.player.panel('run:nightBoard')) ?? '').includes('The Fork'), { message: 'the board has no Fork' });
  await c.wait(500);
  await c.shot('issue-43-board', { clip: 'page' });
  const [x, y] = barPost('hobbs');
  await c.admin(`teleport ${me} ${x} ${y + 1} 0 night-mail:post_road`);
  await c.wait(1200);
  await c.admin(`roadworks:fork ${me} fork_hobbs high_road`);
  await c.wait(1000);
  await c.shot('issue-43-strip', { clip: 'page' });
});
