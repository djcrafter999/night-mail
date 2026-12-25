import { capture } from '@flagstone-engine/cli';
import { bridgeLamps } from '../../map-scripts/post_road.ts';
import { joinParty } from './party.ts';

/**
 * The night board in a low window, then the Low Road's bridge lit, with the High Road washed out on the strip:
 *   npx flagstone capture tests/captures/no-moon.ts --browser /opt/pw-browsers/chromium
 */
export const noMoon = capture(async (c) => {
  const me = c.player.name;
  await c.admin(`teleport ${me} 24 11 0 night-mail:yard`);
  await c.waitFor(async () => (await c.player.attribute('self')) === '24,11');
  await c.wait(500);
  await c.player.press('KeyE');
  await c.waitFor(async () => ((await c.player.panel('run:nightBoard')) ?? '').includes('No Moon'), { message: 'the board has no No Moon' });
  await c.wait(500);
  await c.shot('issue-45-board', { clip: 'page' });
  const mate = await c.bot('mate');
  await joinParty(c, mate);
  const [[nearX, nearY], [farX, farY]] = bridgeLamps('low_road').lamps;
  await c.admin(`teleport ${me} ${nearX} ${nearY + 1} 0 night-mail:post_road`);
  await c.admin(`teleport mate ${farX} ${farY - 1} 0 night-mail:post_road`);
  await c.waitFor(() => mate.mapId() === 'night-mail:post_road');
  await c.wait(1200);
  await c.admin(`roadworks:fork ${me} fork_hobbs low_road`);
  await c.admin(`roadworks:lamps ${me} 60`);
  await c.wait(500);
  await mate.intent('roadworks:action', {});
  await c.player.hold('KeyE', 2400);
  await c.wait(1000);
  await c.shot('issue-45-low-road', { clip: 'page' });
});
