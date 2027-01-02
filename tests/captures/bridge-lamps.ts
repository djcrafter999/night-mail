import { capture } from '@flagstone-engine/cli';
import { bridgeLamps } from '../../map-scripts/post_road.ts';
import { joinParty } from './party.ts';

const ROAD = 'night-mail:post_road';
const [near, far] = bridgeLamps('mossford').lamps;

/**
 * Mossford Water in the dark: the browser's player lights the near lamp and a mate the far one, and
 * later both gutter and go out:
 *   npx flagstone capture tests/captures/bridge-lamps.ts --browser /opt/pw-browsers/chromium
 */
export const bridgeLampsLit = capture(async (c) => {
  const mate = await c.bot('mate');
  await joinParty(c, mate);
  await c.admin(`teleport ${c.player.name} ${near[0] - 2} ${near[1] + 1} 0 ${ROAD}`);
  await c.admin(`teleport mate ${far[0] + 1} ${far[1] - 1} 0 ${ROAD}`);
  await c.waitFor(() => mate.mapId() === ROAD);
  await c.admin(`roadworks:lamps ${c.player.name} 14`);
  await c.wait(1500);
  await c.shot('issue-44-dark');
  c.record({ fps: 8 });
  await c.wait(400);
  await c.player.walkTo(near[0], near[1] + 1);
  const hold = c.player.hold('KeyE', 2400);
  await c.wait(700);
  c.expect((await mate.intent('roadworks:action', {})).ok, 'the mate could not hold the far lamp');
  await hold;
  await c.wait(1200);
  await c.stop('issue-44-lighting');
  await c.shot('issue-44-lit');
  // Their own lanterns would hide the flicker.
  await c.admin(`teleport ${c.player.name} ${near[0] - 5} ${near[1] + 1} 0 ${ROAD}`);
  await c.admin(`teleport mate ${far[0] + 9} ${far[1] - 1} 0 ${ROAD}`);
  c.record({ fps: 8 });
  await c.wait(12_500);
  await c.stop('issue-44-gutter');
});
