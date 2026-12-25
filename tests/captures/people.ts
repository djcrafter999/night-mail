import { capture } from '@flagstone-engine/cli';
import { type Point, villagers } from '../../map-scripts/post_road.ts';

/**
 * The people of the yard, and villagers in two villages seen by a runner's lantern:
 *   npx flagstone capture tests/captures/people.ts
 */
export const people = capture(async (c) => {
  await c.wait(1000);
  await c.shot('issue-26-inn-door');
  const goTo = async ([x, y]: Point, map: string): Promise<void> => {
    await c.admin(`teleport ${c.player.name} ${x} ${y} 0 night-mail:${map}`);
    await c.wait(1500);
  };
  await goTo([19, 23], 'yard');
  c.record({ fps: 6 });
  await c.wait(8000);
  await c.stop('issue-26-pickets');
  for (const village of ['mossford', 'dunmere'] as const) {
    const [x, y] = villagers(village)[1] as Point;
    await goTo([x + 1, y + 1], 'post_road');
    await c.shot(`issue-26-${village}`);
  }
});
