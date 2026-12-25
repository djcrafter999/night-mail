import { capture } from '@flagstone-engine/cli';

/**
 * The coach's lamps slide in from the left edge of the screen on an east-west
 * stretch. Run it at a laptop's window size, which shows the most road:
 *   npx flagstone capture tests/captures/coach-lamps.ts --size 1280x720
 */
export const coachLamps = capture(async (c) => {
  await c.admin(`teleport ${c.player.name} 53 27 0 night-mail:post_road`);
  await c.wait(1500);
  await c.admin(`coach:road ${c.player.name}`);
  await c.wait(6000);
  c.record({ fps: 8 });
  await c.wait(8000);
  await c.stop('coach-lamps');
});
