import { capture } from '@flagstone-engine/cli';

/**
 * Nobody rings the bell at Hartle Bar: the guard sounds the alarm from 12
 * road tiles away, and the coach is stopped at the gate:
 *   npx flagstone capture tests/captures/coach-blocked.ts
 */
export const coachBlocked = capture(async (c) => {
  await c.admin(`teleport ${c.player.name} 115 59 0 night-mail:post_road`);
  await c.wait(1200);
  await c.admin(`coach:road ${c.player.name}`);
  // At 300 ms a tile the leaders are 12 tiles from the gate, on road tile 138, after 41.4 seconds.
  await c.wait(40_000);
  c.record({ fps: 12 });
  await c.wait(3400);
  await c.shot('coach-alarm');
  await c.wait(2200);
  await c.shot('coach-stopped');
  await c.wait(2200);
  await c.stop('coach-blocked');
});
