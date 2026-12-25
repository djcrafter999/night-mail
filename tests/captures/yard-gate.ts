import { capture } from '@flagstone-engine/cli';

/**
 * A new character in the yard of The Stopped Clock walks out through the yard
 * gate and arrives at the start of the road, where the count to the coach
 * begins:
 *   npx flagstone capture tests/captures/yard-gate.ts
 */
export const yardGate = capture(async (c) => {
  await c.wait(1000);
  c.expect((await c.player.attribute('self')) === '28,16', 'a new character stands at the start');
  await c.shot('yard-start');
  await c.player.hold('KeyS', 550);
  c.record({ fps: 8 });
  await c.player.hold('KeyD', 3500);
  await c.waitFor(async () => /\d/.test((await c.player.panel('run:start')) ?? ''), { message: 'no count showed' });
  await c.wait(1500);
  await c.shot('yard-gate-arrived');
  await c.stop('yard-gate');
});
