import { capture } from '@flagstone-engine/cli';

/**
 * A player alone reads on the night board that they get a practice run, goes
 * out by the yard gate, and sees the slower coach leave:
 *   npx flagstone capture tests/captures/practice.ts
 */
export const practice = capture(async (c) => {
  await c.waitFor(async () => (await c.player.panel('run:help')) !== null, { message: 'the page did not open' });
  c.expect(((await c.player.panel('run:help')) ?? '').includes('practice run'), 'the page says nothing of practice');
  await c.wait(500);
  await c.shot('practice-help', { clip: 'page' });
  await c.admin(`teleport ${c.player.name} 24 11 0 night-mail:yard`);
  await c.waitFor(async () => (await c.player.attribute('self')) === '24,11');
  await c.wait(400);
  await c.player.press('KeyE');
  await c.waitFor(async () => ((await c.player.panel('run:nightBoard')) ?? '').includes('On your own'), {
    message: 'the board does not tell a player alone about the practice run',
  });
  await c.wait(500);
  await c.shot('practice-board', { clip: 'page' });
  await c.admin(`teleport ${c.player.name} 38 19 0 night-mail:yard`);
  await c.waitFor(async () => (await c.player.attribute('self')) === '38,19');
  await c.player.hold('KeyD', 1200);
  const count = async () => Number(/\d+/.exec((await c.player.panel('run:start')) ?? '')?.[0] ?? 0);
  await c.waitFor(async () => (await count()) > 0, { message: 'no count showed' });
  await c.admin(`teleport ${c.player.name} 8 27 0 night-mail:post_road`);
  await c.waitFor(async () => (await count()) === 1, { timeoutMs: 35_000 });
  c.record({ fps: 12 });
  await c.wait(3500);
  await c.shot('practice-coach');
  await c.wait(2000);
  await c.stop('practice-coach');
});
