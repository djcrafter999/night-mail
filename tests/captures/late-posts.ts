import { capture } from '@flagstone-engine/cli';
import { mailPost, office, PATH, type Point } from '../../map-scripts/post_road.ts';
import { joinParty } from './party.ts';

/**
 * Election Night for a crew of two, whose bags at Mossford and Hobb's End wait at the roadside too (R21):
 *   npx flagstone capture tests/captures/late-posts.ts --size 960x540
 */
export const latePosts = capture(async (c) => {
  const me = c.player.name;
  const ROAD = 'night-mail:post_road';
  const bob = await c.bot('bob');
  await joinParty(c, bob);
  await c.admin(`run:night ${me} 5`);
  const go = async (x: number, y: number) => {
    await c.admin(`teleport ${me} ${x} ${y} 0 ${ROAD}`);
    await c.waitFor(async () => (await c.player.attribute('self')) === `${x},${y}`);
    await c.wait(1000);
  };
  const [x, y] = PATH[0] as Point;
  await bob.waitFor(() => bob.mapId() === ROAD);
  await go(x + 4, y + 2);
  await c.waitFor(() => bob.events().some((e) => e.name === 'run:clockStrikes'), { timeoutMs: 60_000, message: 'the clock did not strike' });
  await c.wait(5000);
  for (const village of ['mossford', 'hobbs_end'] as const) {
    const [px, py] = mailPost(village);
    // On the verge between the post and the road, and then at the office door.
    await go(px, py + 1);
    await c.shot(`late-post-${village}`);
    const [dx, dy] = office(village).door;
    await go(dx, dy + 2);
    await c.shot(`late-office-${village}`);
  }
});
