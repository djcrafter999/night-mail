import { capture } from '@flagstone-engine/cli';
import { tollBar } from '../../map-scripts/post_road.ts';
import { YARD_PLACES } from '../../map-scripts/yard.ts';
import { joinParty } from './party.ts';

/**
 * A crew finishes night 1, and the player reads the notice it earned. The run is staged: an
 * admin opens the road and sends a quick coach. It takes about 3 minutes:
 *   npx flagstone capture tests/captures/notices.ts --timeout-ms 300000
 */
export const notices = capture(async (c) => {
  const me = c.player.name;
  const mate = await c.bot('mate');
  await joinParty(c, mate);
  await c.admin(`teleport ${me} 34 26 0 night-mail:post_road`);
  await c.waitFor(async () => (await c.player.attribute('self')) === '34,26');
  await c.admin(`roadworks:branches ${me} clear`);
  for (const bar of ['hartle_bar', 'nettle_bar', 'half_way_bar', 'crowle_bar', 'quay_bar'] as const) {
    const [x, y] = tollBar(bar).gate;
    await c.admin(`roadworks:clear ${me} ${x - 1},${y} ${x},${y} ${x + 1},${y}`);
  }
  await c.admin(`coach:road ${me} 50`);
  await c.waitFor(async () => (await c.player.panel('run:result')) !== null, { timeoutMs: 200_000, message: 'no result showed' });

  const [x, y] = YARD_PLACES.noticeWall;
  await c.admin(`teleport ${me} ${x + 1} ${y + 1} 0 night-mail:yard`);
  await c.waitFor(async () => (await c.player.attribute('self')) === `${x + 1},${y + 1}`);
  await c.wait(400);
  const wall = async () => (await c.player.panel('run:noticeWall')) ?? '';
  await c.player.press('KeyE');
  await c.waitFor(async () => (await wall()).includes('New'), { message: 'no unread notice showed' });
  await c.wait(400);
  await c.shot('wall', { clip: 'page' });
  // Past the panel's close button, to Read.
  for (const key of ['Tab', 'Tab', 'Enter']) await c.player.press(key);
  await c.waitFor(async () => (await wall()).includes('never once required assistance'), { message: 'the notice did not open' });
  await c.wait(400);
  await c.shot('notice', { clip: 'page' });
  await c.player.press('KeyE');
  await c.waitFor(async () => (await wall()).includes('Read'), { message: 'the wall did not open again' });
  await c.wait(400);
  c.expect(!(await wall()).includes('New'), 'the notice is still marked');
  await c.shot('wall-read', { clip: 'page' });
});
