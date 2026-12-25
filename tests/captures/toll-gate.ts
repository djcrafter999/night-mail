import { capture } from '@flagstone-engine/cli';

/**
 * Hartle Bar: the bell is rung with the coach on its way, the gate opens in
 * time, the coach goes through and the gate closes behind it:
 *   npx flagstone capture tests/captures/toll-gate.ts
 */
export const tollGate = capture(async (c) => {
  await c.admin(`teleport ${c.player.name} 114 67 0 night-mail:post_road`);
  await c.wait(1200);
  await c.shot('toll-gate-closed');
  // 200 ms a tile: the leaders reach the gate, road tile 150, after 30 seconds.
  await c.admin('coach:start night-mail:post_road 200 4,24 64,24 64,32 112,32 112,78 60,78');
  await c.wait(19_500);
  c.record({ fps: 8 });
  await c.wait(500);
  await c.player.press('KeyE'); // rings the bell
  await c.wait(600);
  await c.shot('toll-gate-bell');
  await c.wait(1400);
  await c.player.press('KeyE'); // refused: the keeper is on his way
  await c.wait(7000);
  await c.shot('toll-gate-open');
  await c.wait(3500);
  await c.player.press('KeyE'); // refused: the coach has passed
  await c.wait(1000);
  await c.stop('toll-gate');
});
