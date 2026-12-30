import { capture } from '@flagstone-engine/cli';
import { office, PATH, type Point, sheepHome, tollBar, villagers } from '../../map-scripts/post_road.ts';

/**
 * Everybody in the game, where they stand: the yard, a toll keeper, the six
 * postmasters, a villager, the sheep, and Biscuit tripping a player with a bag:
 *   npx flagstone capture tests/captures/looks.ts --size 480x320
 */
export const looks = capture(async (c) => {
  const me = c.player.name;
  const go = async ([x, y]: Point, map = 'post_road') => {
    await c.admin(`teleport ${me} ${x} ${y} 0 night-mail:${map}`);
    await c.waitFor(async () => (await c.player.attribute('self')) === `${x},${y}`);
    await c.wait(700);
  };
  await go([20, 12], 'yard');
  await c.shot('looks-landlady');
  await go([19, 22], 'yard');
  await c.shot('looks-pickets');
  const { bell } = tollBar('hartle_bar');
  await go([bell[0] - 1, bell[1]]);
  await c.player.press('KeyE');
  await c.wait(500);
  await c.shot('looks-toll-keeper');
  for (const village of ['mossford', 'nettlecombe', 'hobbs_end', 'crowle', 'thrush_hill', 'dunmere'] as const) {
    const { counter, door } = office(village);
    // Just inside the door, on the players' side of the counter.
    await go([counter[0], counter[1] + Math.sign(door[1] - counter[1])]);
    await c.shot(`looks-${village}`);
  }
  const [x, y] = villagers('mossford')[1] as Point;
  await go([x + 1, y + 1]);
  await c.shot('looks-villager');
  const [homeX, homeY] = sheepHome('common');
  await go([homeX, homeY + 2]);
  await c.admin(`roadworks:sheep ${me} 5`);
  await c.wait(1500);
  await c.shot('looks-sheep');

  const [laneX, roadY] = PATH[1130] as Point;
  await go([laneX, roadY - 2]);
  await c.admin(`roadworks:dogs ${me}`);
  await c.wait(800);
  c.record({ fps: 10 });
  await c.admin(`inventory:give ${me} night-mail:bag_up`);
  await c.wait(300);
  await c.shot('looks-carrying');
  await c.waitFor(async () => !(await c.admin(`inventory:show ${me}`)).includes('bag_up'), { message: 'he never caught the player' });
  await c.wait(400);
  await c.shot('looks-fallen');
  await c.wait(2000);
  await c.stop('looks-dog');
});
