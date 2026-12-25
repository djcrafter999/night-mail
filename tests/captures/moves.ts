import { capture } from '@flagstone-engine/cli';

/**
 * A player moved by a module while standing, then while holding a key: put on
 * a tile with a jump, put there with a slide (being bowled over), and one
 * queued step:
 *   npx flagstone capture tests/captures/moves.ts
 */
export const moves = capture(async (c) => {
  const me = c.player.name;
  const ways = [
    ['jump', (x: number) => `coach:put ${me} ${x},6`],
    ['slide', (x: number) => `coach:put ${me} ${x},6 200`],
    ['step', () => `coach:step ${me} south`],
  ] as const;
  for (const [name, command] of ways) {
    await c.admin(`teleport ${me} 8 5 0 night-mail:test`);
    await c.wait(600);
    c.record({ fps: 20 });
    await c.wait(500);
    await c.admin(command(8));
    await c.wait(900);
    c.expect((await c.player.attribute('self')) === '8,6', `${name}: the player is off the road`);
    await c.admin(`teleport ${me} 8 5 0 night-mail:test`);
    await c.wait(400);
    const walking = c.player.hold('KeyD', 1600);
    await c.wait(800);
    await c.admin(command((await c.player.at()).x));
    await walking;
    await c.wait(500);
    await c.stop(`moves-${name}`);
  }
});
