import { capture } from '@flagstone-engine/cli';
import { spreadOut } from './spread_out.ts';

/**
 * The route strip: a crew of three spread along the road, Hartle Bar opening,
 * and the coach's lamp moving on a horn call:
 *   npx flagstone capture tests/captures/route-strip.ts
 */
export const routeStrip = capture(async (c) => {
  const { me } = await spreadOut(c);
  await c.wait(1500);
  await c.shot('issue-30-before', { clip: 'page' });
  await c.admin(`coach:road ${me} 300`);
  await c.player.press('KeyE');
  c.record({ fps: 4 });
  await c.wait(1500);
  await c.shot('issue-30-waking', { clip: 'page' });
  await c.wait(9500);
  await c.shot('issue-30-open', { clip: 'page' });
  await c.wait(6500);
  await c.stop('issue-30-strip');
});
