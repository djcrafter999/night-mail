import { capture } from '@flagstone-engine/cli';

/**
 * A bag and a player on one tile (issue 128): a down bag the player
 * has just dropped, the same bag with nobody on it, and the bag window:
 *   npx flagstone capture tests/captures/bag-underfoot.ts --size 640x448
 */
export const bagUnderfoot = capture(async (c) => {
  const me = c.player.name;
  const [x, y] = [60, 26]; // on the verge
  const at = async (tx: number, ty: number) => c.waitFor(async () => (await c.player.attribute('self')) === `${tx},${ty}`);
  await c.admin(`teleport ${me} ${x} ${y} 0 night-mail:post_road`);
  await at(x, y);
  await c.wait(1000);
  await c.admin(`inventory:give ${me} night-mail:bag_mossford`);
  await c.player.press('KeyI');
  await c.wait(600);
  await c.shot('bag-window');
  await c.player.press('KeyI');
  await c.player.press('KeyQ');
  await c.wait(1500);
  await c.shot('bag-underfoot');
  await c.player.walkTo(x - 2, y);
  await c.wait(600);
  await c.shot('bag-alone');
});
