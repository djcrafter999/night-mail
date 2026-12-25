import { capture } from '@flagstone-engine/cli';

/**
 * Tiles blocked and cleared on one private copy of the test map, while a bot
 * in another copy walks straight through:
 *   npx flagstone capture tests/captures/roadworks-tile.ts
 */
export const roadworksTile = capture(async (c) => {
  const me = c.player.name;
  const other = await c.bot('other');
  await c.admin(`teleport ${me} 8 5 0 night-mail:test_private`);
  await c.admin('teleport other 8 5 0 night-mail:test_private');
  await c.waitFor(async () => (await c.player.attribute('self')) === '8,5');
  await c.wait(800);
  c.expect(other.find(me) === undefined, 'the two players are in different copies');
  c.record({ fps: 20 });
  await c.wait(400);
  await c.admin(`roadworks:block ${me} 12,3 12,4 12,5 12,6`);
  await c.wait(600);
  const otherWalk = other.moveTo(16, 5);
  await c.player.walkTo(16, 5);
  c.expect((await otherWalk).ok, 'the other copy is open');
  await c.wait(400);
  await c.shot('roadworks-blocked');
  await c.admin(`roadworks:clear ${me} 12,3 12,4 12,5 12,6`);
  await c.wait(600);
  await c.player.walkTo(8, 5);
  await c.wait(300);
  await c.stop('roadworks-tile');
});
