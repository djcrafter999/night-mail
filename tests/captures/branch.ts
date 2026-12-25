import { capture } from '@flagstone-engine/cli';

/**
 * Branch site 1: a hold let go after 2 seconds, then a full one that clears
 * the road, and a walk across where the branch lay:
 *   npx flagstone capture tests/captures/branch.ts
 */
export const branch = capture(async (c) => {
  await c.admin(`teleport ${c.player.name} 65 172 0 night-mail:post_road`);
  await c.admin(`roadworks:branches ${c.player.name} drop`);
  await c.wait(1200);
  await c.shot('branch-lying');
  c.record({ fps: 12 });
  await c.wait(400);
  await c.player.walkTo(66, 172);
  await c.player.hold('KeyE', 2000); // let go: the ring goes, the branch stays
  await c.wait(600);
  const hold = c.player.hold('KeyE', 4400);
  await c.wait(2700);
  await c.shot('branch-ring');
  await hold;
  await c.shot('branch-cleared');
  await c.player.walkTo(66, 176);
  await c.wait(500);
  await c.stop('branch');
});
