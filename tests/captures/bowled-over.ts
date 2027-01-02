import { capture } from '@flagstone-engine/cli';
import { Position, Sprite } from '@flagstone-engine/sim';
import { joinParty } from './party.ts';

/**
 * A player with a bag stands in the road and is bowled over while they hold a
 * walking key down, then a bag left on the road is trampled:
 *   npx flagstone capture tests/captures/bowled-over.ts
 */
export const bowledOver = capture(async (c) => {
  const me = c.player.name;
  const mate = await c.bot('mate');
  await joinParty(c, mate);
  const [x, y] = [30, 24]; // road tile 26
  await c.admin(`teleport ${me} ${x} ${y} 0 night-mail:post_road`);
  await c.admin(`teleport mate ${x + 2} ${y + 3} 0 night-mail:post_road`);
  await c.waitFor(async () => (await c.player.attribute('self')) === `${x},${y}`);
  await c.admin(`inventory:give ${me} night-mail:bag_up`);
  await c.admin(`coach:road ${me} 300`);
  /** Waits until the leaders, coming from the west, are this near to a column. */
  const leadersWithin = (tiles: number, column: number) =>
    c.waitFor(
      () => {
        const leaders = mate.entities().find((e) => e.get(Sprite)?.spriteId === 'night-mail:coach_leaders');
        return column - (leaders?.get(Position)?.x ?? -Infinity) <= tiles;
      },
      { timeoutMs: 30_000, message: `the horses never came within ${tiles} tiles of ${column}` },
    );

  await leadersWithin(6, x);
  c.record({ fps: 12 });
  await c.waitFor(async () => (await c.player.attribute('self')) !== `${x},${y}`, { message: 'the player was not bowled over' });
  const verge = await c.player.attribute('self');
  const walking = c.player.hold('KeyD', 2900);
  // Once the slide is over they are held still on the screen too: a step that the server refuses must not be drawn.
  await c.wait(400);
  const drawn = new Set<string | null>();
  const until = Date.now() + 700;
  while (Date.now() < until) drawn.add(await c.player.attribute('self-drawn'));
  c.expect((await c.player.attribute('self')) === verge, 'the player cannot walk yet');
  c.expect(drawn.size === 1, `who is down shakes: drawn at ${[...drawn].join(' ')}`);
  await c.shot('bowled-over');
  await walking;
  c.expect((await c.player.attribute('self')) !== verge, 'the player walks again');
  await c.stop('bowled-over');

  // Another bag, dropped in the road ahead.
  const ahead = 58; // road tile 54
  await c.admin(`teleport ${me} ${ahead} ${y} 0 night-mail:post_road`);
  await c.admin(`teleport mate ${ahead + 2} ${y + 3} 0 night-mail:post_road`);
  await c.waitFor(async () => (await c.player.attribute('self')) === `${ahead},${y}`);
  await c.admin(`inventory:give ${me} night-mail:bag_up`);
  await c.wait(300);
  await c.player.press('KeyQ');
  await c.player.hold('KeyS', 500);
  await leadersWithin(3, ahead);
  c.record({ fps: 12 });
  await leadersWithin(0, ahead);
  await c.wait(400);
  await c.shot('bag-trampled');
  await c.wait(1200);
  await c.stop('bag-trampled');
});
