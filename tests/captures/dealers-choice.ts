import { capture } from '@flagstone-engine/cli';
import { joinParty } from './party.ts';

/**
 * Dealer's Choice on the board, a rolled road on the strip, and the roll on the result of a run that ends at Hartle Bar.
 * Nobody here has opened the night, so set `card: 'night-mail:night_wild'` for the run module in flagstone.config.ts while it films:
 *   npx flagstone capture tests/captures/dealers-choice.ts --browser /opt/pw-browsers/chromium --size 960x800
 */
export const dealersChoice = capture(async (c) => {
  const me = c.player.name;
  await c.admin(`teleport ${me} 24 11 0 night-mail:yard`);
  await c.waitFor(async () => (await c.player.attribute('self')) === '24,11');
  await c.wait(500);
  await c.player.press('KeyE');
  await c.waitFor(async () => ((await c.player.panel('run:nightBoard')) ?? '').includes("Dealer's Choice"), { message: "the board has no Dealer's Choice" });
  await c.wait(500);
  await c.shot('issue-47-board', { clip: 'page' });
  const mate = await c.bot('mate');
  await joinParty(c, mate);
  await c.admin(`teleport ${me} 34 25 0 night-mail:post_road`);
  await c.admin('teleport mate 35 21 0 night-mail:post_road');
  await c.waitFor(async () => (await c.player.attribute('self')) === '34,25');
  await c.admin(`coach:road ${me} 240`);
  await c.wait(1500);
  await c.admin(`teleport ${me} 115 63 0 night-mail:post_road`);
  await c.waitFor(async () => (await c.player.panel('run:result')) !== null, { timeoutMs: 60_000, message: 'no result showed' });
  await c.wait(1000);
  const text = (await c.player.panel('run:result')) ?? '';
  c.expect(text.includes('Washed out'), `the result reads: ${text}`);
  await c.shot('issue-47-result', { clip: 'page' });
});
