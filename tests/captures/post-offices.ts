import { capture } from '@flagstone-engine/cli';

/**
 * Mossford's counter and doorstep, and Nettlecombe's doorstep refusing Mossford's bag:
 *   npx flagstone capture tests/captures/post-offices.ts
 */
export const postOffices = capture(async (c) => {
  const go = async (x: number, y: number) => {
    await c.admin(`teleport ${c.player.name} ${x} ${y} 0 night-mail:post_road`);
    await c.wait(800);
  };
  await go(68, 109);
  c.record({ fps: 12 });
  await c.wait(400);
  await c.player.walkTo(68, 107);
  await c.wait(400);
  await c.player.press('KeyE'); // takes the up bag
  await c.wait(900);
  await c.shot('office-counter-taken');
  await c.player.press('KeyE'); // refused: already carrying one
  await c.wait(1300);
  await c.player.walkTo(67, 107);
  await c.player.press('KeyQ'); // drops it
  await c.wait(400);
  await c.player.walkTo(68, 107);
  await c.player.press('KeyE'); // refused: none left
  await c.wait(500);
  await c.shot('office-counter-empty');
  await c.wait(1500);
  await c.stop('office-counter');

  await go(192, 71);
  await c.admin(`inventory:give ${c.player.name} night-mail:bag_mossford`);
  c.record({ fps: 12 });
  await c.wait(500);
  await c.player.walkTo(192, 72);
  await c.wait(700);
  await c.shot('office-doorstep-refused');
  await c.wait(1500);
  await c.stop('office-doorstep-refused');

  await go(68, 109);
  c.record({ fps: 12 });
  await c.wait(500);
  await c.player.walkTo(68, 108);
  await c.wait(500);
  await c.shot('office-doorstep-delivered');
  await c.wait(1500);
  await c.stop('office-doorstep-delivered');
});
