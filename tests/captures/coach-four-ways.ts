import { capture } from '@flagstone-engine/cli';

/**
 * The coach on a loop of the test map, seen on a straight and round a bend in all four directions (issue 55):
 *   npx flagstone capture tests/captures/coach-four-ways.ts --size 640x448
 */
export const coachFourWays = capture(async (c) => {
  await c.admin(`teleport ${c.player.name} 15 12 0 night-mail:test`);
  await c.wait(1000);
  await c.admin('coach:start night-mail:test 300 9,9 21,9 21,16 9,16 9,2');
  await c.wait(200);
  c.record({ fps: 12 });
  for (const [name, ms] of [['east', 1900], ['bend', 1600], ['south', 1100], ['west', 3300], ['north', 2300]] as const) {
    await c.wait(ms);
    await c.shot(`coach-${name}`);
  }
  await c.stop('coach-four-ways');
});
