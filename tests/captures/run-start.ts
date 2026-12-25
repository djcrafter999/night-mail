import { capture } from '@flagstone-engine/cli';

/**
 * A player arrives on the road, sees the count and steps in the coach's way;
 * 30 seconds after they came they are moved aside and the coach leaves:
 *   npx flagstone capture tests/captures/run-start.ts
 */
export const runStart = capture(async (c) => {
  await c.admin(`teleport ${c.player.name} 4 24 0 night-mail:post_road`);
  const count = async () => Number(/\d+/.exec((await c.player.panel('run:start')) ?? '')?.[0] ?? 0);
  await c.waitFor(async () => (await count()) > 0, { message: 'no count showed' });
  await c.wait(1000);
  await c.shot('run-start-count');
  await c.waitFor(async () => (await count()) === 3, { timeoutMs: 35_000 });
  c.record({ fps: 12 });
  await c.wait(4000);
  await c.shot('run-start-leaves');
  c.expect((await count()) === 0, 'the count is gone');
  c.expect((await c.player.attribute('self')) !== '4,24', 'the player was moved off road tile 0');
  await c.wait(2000);
  await c.stop('run-start');
});
