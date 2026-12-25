import { capture } from '@flagstone-engine/cli';
import { CRUMBS_KENNEL_AT } from '../../map-scripts/post_road.ts';
import { joinParty } from './party.ts';

const ROAD = 'night-mail:post_road';
const [X, Y] = CRUMBS_KENNEL_AT;

/**
 * Election Night on the board, and Crumb on Dunmere's causeway, who goes after a mate with a bag:
 *   npx flagstone capture tests/captures/crumb.ts --browser /opt/pw-browsers/chromium --size 960x800
 */
export const crumb = capture(async (c) => {
  const me = c.player.name;
  await c.admin(`teleport ${me} 24 11 0 night-mail:yard`);
  await c.waitFor(async () => (await c.player.attribute('self')) === '24,11');
  await c.wait(500);
  await c.player.press('KeyE');
  await c.waitFor(async () => ((await c.player.panel('run:nightBoard')) ?? '').includes('Election Night'), { message: 'the board has no Election Night' });
  await c.wait(500);
  await c.shot('issue-46-board', { clip: 'page' });
  const mate = await c.bot('mate');
  await joinParty(c, mate);
  await c.admin(`teleport ${me} ${X + 3} ${Y + 3} 0 ${ROAD}`);
  await c.admin(`teleport mate ${X + 2} ${Y + 8} 0 ${ROAD}`);
  await c.waitFor(() => mate.mapId() === ROAD);
  await c.admin(`roadworks:dogs ${me}`);
  await c.wait(1000);
  await c.shot('issue-46-crumb');
  c.record({ fps: 10 });
  await c.wait(300);
  await c.admin('inventory:give mate night-mail:bag_up');
  await c.waitFor(() => mate.events().some((e) => e.name === 'coach:knockedDown'), { message: 'Crumb never caught the mate' });
  await c.wait(900);
  await c.stop('issue-46-chase');
});
