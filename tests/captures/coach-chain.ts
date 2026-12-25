import { capture } from '@flagstone-engine/cli';

/**
 * The coach's chain on the test map, from beside the first bend:
 *   npx flagstone capture tests/captures/coach-chain.ts
 */
export const coachChain = capture(async (c) => {
  await c.admin(`teleport ${c.player.name} 24 8 0 night-mail:test`);
  for (const paceMs of [300, 280]) {
    await c.admin(`coach:start night-mail:test ${paceMs} 14,5 28,5 28,18 2,18`);
    await c.wait(500);
    c.record({ fps: 20 });
    await c.wait(6500);
    await c.stop(`coach-chain-${paceMs}`);
  }
});
