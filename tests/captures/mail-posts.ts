import { capture } from '@flagstone-engine/cli';
import { mailPost, office, PATH, type Point } from '../../map-scripts/post_road.ts';
import { joinParty } from './party.ts';

/**
 * A crew of two at Nettlecombe, where the roadside mail post stands in for the
 * office (R21): the post bare and in use, a bag taken and one handed in, and the
 * shut office:
 *   npx flagstone capture tests/captures/mail-posts.ts --size 960x540
 */
export const mailPosts = capture(async (c) => {
  const me = c.player.name;
  const ROAD = 'night-mail:post_road';
  const bob = await c.bot('bob');
  await joinParty(c, bob);
  const go = async (x: number, y: number) => {
    await c.admin(`teleport ${me} ${x} ${y} 0 ${ROAD}`);
    await c.waitFor(async () => (await c.player.attribute('self')) === `${x},${y}`);
    await c.wait(1000);
  };
  const [x, y] = PATH[0] as Point;
  await c.admin(`teleport bob ${x + 5} ${y + 2} 0 ${ROAD}`);
  await bob.waitFor(() => bob.mapId() === ROAD);
  // The post is south of the road here, and used from the verge north of it.
  const [px, py] = mailPost('nettlecombe');
  await go(px, py - 1);
  await c.shot('mail-post-bare');
  await c.waitFor(() => bob.events().some((e) => e.name === 'run:clockStrikes'), { timeoutMs: 60_000, message: 'the clock did not strike' });
  await c.wait(5000);
  await c.shot('mail-post-in-use');
  // As it shows to somebody who comes along the road.
  await go(px - 8, py - 2);
  await c.shot('mail-post-from-the-road');
  await go(px, py - 1);

  c.record({ fps: 8 });
  await c.wait(400);
  await c.player.press('KeyE'); // takes the up bag
  await c.wait(700);
  await c.shot('mail-post-taken');
  await c.wait(800);
  // An admin plays the guard's part: the player puts the up bag down and has the village's own bag.
  await c.player.walkTo(px - 3, py - 1);
  await c.player.press('KeyQ');
  await c.wait(300);
  await c.player.walkTo(px, py - 1);
  await c.admin(`inventory:give ${me} night-mail:bag_nettlecombe`);
  await c.wait(1000);
  await c.player.press('KeyE'); // hangs it on the post
  await c.wait(600);
  await c.shot('mail-post-delivered');
  await c.wait(1200);
  await c.stop('mail-post');

  const { door, counter } = office('nettlecombe');
  await go(door[0], (door[1] + counter[1]) / 2);
  await c.player.press('KeyE');
  await c.wait(200);
  await c.shot('mail-post-office-shut');
});
