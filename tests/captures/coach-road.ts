import { capture } from '@flagstone-engine/cli';

/**
 * The coach leaves Hartle Cross, then comes through the first bend, at road
 * tile 60, 18 seconds later:
 *   npx flagstone capture tests/captures/coach-road.ts
 */
export const coachRoad = capture(async (c) => {
  await c.admin(`teleport ${c.player.name} 6 27 0 night-mail:post_road`);
  await c.wait(1200);
  await c.admin(`coach:road ${c.player.name}`);
  await c.wait(100);
  await c.shot('coach-road-start');
  await c.wait(2000);
  await c.admin(`teleport ${c.player.name} 61 27`);
  await c.wait(12_500);
  c.record({ fps: 15 });
  await c.wait(3500);
  await c.shot('coach-road-east');
  await c.wait(2500);
  await c.shot('coach-road-south');
  await c.wait(1500);
  await c.stop('coach-road-bend');
});
