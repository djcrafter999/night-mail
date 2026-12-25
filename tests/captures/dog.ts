import { capture } from '@flagstone-engine/cli';

/**
 * Biscuit runs down the lane at Hobb's End and trips a player with a bag, who
 * then pets him:
 *   npx flagstone capture tests/captures/dog.ts
 */
export const dog = capture(async (c) => {
  const me = c.player.name;
  const at = async () => {
    const [x = NaN, y = NaN] = ((await c.player.attribute('self')) ?? '').split(',').map(Number);
    return { x, y };
  };
  const go = async (x: number, y: number) => {
    await c.admin(`teleport ${me} ${x} ${y} 0 night-mail:post_road`);
    await c.waitFor(async () => (await c.player.attribute('self')) === `${x},${y}`);
  };
  const holds = async () => (await c.admin(`inventory:show ${me}`)).includes('bag_up');
  await go(278, 173); // the foot of the lane to the office
  await c.admin(`roadworks:dogs ${me}`);
  await c.wait(800);
  await c.shot('dog-kennel');
  c.record({ fps: 12 });
  await c.admin(`inventory:give ${me} night-mail:bag_up`);
  await c.waitFor(async () => !(await holds()), { message: 'he never caught the player' });
  const down = await at();
  await c.wait(500);
  await c.shot('dog-tripped');
  await c.player.hold('KeyD', 500);
  const now = await at();
  c.expect(now.x === down.x && now.y === down.y, 'the player cannot walk yet');
  await c.wait(900);
  await c.player.press('KeyE');
  await c.wait(500);
  await c.shot('dog-petted');
  await c.wait(700);
  await c.stop('dog');
});
