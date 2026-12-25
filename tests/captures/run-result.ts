import { capture } from '@flagstone-engine/cli';
import { Position, Sprite } from '@flagstone-engine/sim';
import { joinParty } from './party.ts';

/**
 * One bag goes aboard, and then the coach is stopped at Hartle Bar and the
 * result shows for 20 seconds. Then a coach that nothing stops:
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
  // The leaders come to the gate, on road tile 149, 120 tiles further on.
  await c.wait(23_500);
  c.record({ fps: 12 });
  await c.waitFor(async () => (await c.player.panel('run:result')) !== null, { timeoutMs: 20_000, message: 'no result showed' });
  await c.wait(1500);
  await c.shot('run-result-stopped');
  await c.stop('run-result');
  const text = (await c.player.panel('run:result')) ?? '';
  c.expect(text.includes('stopped at Hartle Bar') && text.includes('10 of 170'), `the result reads: ${text}`);
  await c.waitFor(async () => (await c.player.panel('run:result')) === null, { timeoutMs: 21_000, message: 'the result stayed' });

  // A coach on a short road that comes to its end, as at the quay.
  await c.admin('coach:start night-mail:post_road 200 8,24 45,24');
  await c.waitFor(async () => (await c.player.panel('run:result')) !== null, { timeoutMs: 20_000, message: 'no second result showed' });
  await c.wait(500);
  await c.shot('run-result-quay');
  const quay = (await c.player.panel('run:result')) ?? '';
  c.expect(quay.includes('reached the quay') && quay.includes('20 of 170'), `the result reads: ${quay}`);
});
