import { capture } from '@flagstone-engine/cli';

/**
 * The lights of the villages, a toll lodge, the quay and the yard:
 *   npx flagstone capture tests/captures/village-lights.ts
 */
export const villageLights = capture(async (c) => {
  const go = async (x: number, y: number, map = 'post_road') => {
    await c.admin(`teleport ${c.player.name} ${x} ${y} 0 night-mail:${map}`);
    await c.wait(1500);
  };
  await c.wait(1000);
  await go(20, 16, 'yard');
  await c.shot('lights-yard');
  await go(71, 114); // Mossford's street, by road tile 330
  await c.shot('lights-mossford');
  // Hartle Bar from down the road, out of reach of the player's own lantern.
  await go(112, 73);
  await c.shot('lights-lodge-dark');
  await go(114, 67);
  await c.player.press('KeyE');
  await c.wait(500);
  await go(112, 73);
  await c.shot('lights-lodge-lit');
  await go(631, 62); // the end of the road
  await c.shot('lights-quay');
});
