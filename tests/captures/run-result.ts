import { capture } from '@flagstone-engine/cli';
import { Position, Sprite } from '@flagstone-engine/sim';
import { joinParty } from './party.ts';

/**
 * One bag goes aboard, the coach is stopped at Hartle Bar, the result shows
 * for 20 seconds and both players are back in the yard:
 *   npx flagstone capture tests/captures/run-result.ts
 */
export const runResult = capture(async (c) => {
  const me = c.player.name;
  const mate = await c.bot('mate');
  await joinParty(c, mate);
  await c.admin(`teleport ${me} 34 25 0 night-mail:post_road`); // beside road tile 30
  await c.admin('teleport mate 35 21 0 night-mail:post_road');
  await c.waitFor(async () => (await c.player.attribute('self')) === '34,25');
  await c.admin(`inventory:give ${me} night-mail:bag_up`);
  await c.admin(`coach:road ${me} 240`);
  await c.waitFor(
    () => (mate.entities().find((e) => e.get(Sprite)?.spriteId === 'night-mail:coach_body')?.get(Position)?.x ?? 0) >= 34,
    { timeoutMs: 20_000, message: 'the coach never came by' },
  );
  await c.player.press('KeyE');
  await c.wait(500);
  await c.admin(`teleport ${me} 115 63 0 night-mail:post_road`);
  const shows = async () => (await c.player.panel('run:result')) !== null;
  await c.waitFor(shows, { timeoutMs: 45_000, message: 'no result showed' });
  await c.wait(1500);
  await c.shot('run-result-stopped');
  const text = (await c.player.panel('run:result')) ?? '';
  c.expect(
    text.includes('stopped at Hartle Bar') && text.includes('10 of 170') && text.includes('Back to the yard in'),
    `the result reads: ${text}`,
  );
  // The last seconds of the result, and the way home.
  await c.wait(14_000);
  c.record({ fps: 12 });
  await c.waitFor(async () => !(await shows()) && mate.mapId() === 'night-mail:yard', { timeoutMs: 21_000, message: 'nobody went home' });
  await c.wait(1500);
  await c.shot('run-result-yard');
  await c.stop('run-result');
});
