import { capture } from '@flagstone-engine/cli';
import { beside } from '../crew_plan.ts';
import { spreadOut } from './spread_out.ts';

/**
 * Who carries what, over their heads and on the strip. The player picks up
 * and drops a bag beside a crew mate with Mossford's, and a third is far off with
 * an up bag:
 *   npx flagstone capture tests/captures/carriers.ts
 */
export const carriers = capture(async (c) => {
  const { me, wren } = await spreadOut(c);
  await c.wait(1000);
  const [x, y] = beside(330);
  await c.admin(`teleport ${me} ${x} ${y} 0 night-mail:post_road`);
  await c.admin(`teleport wren ${x + 3} ${y} 0 night-mail:post_road`);
  await c.admin(`inventory:give wren night-mail:bag_mossford`);
  await c.admin(`inventory:give robin night-mail:bag_up`);
  await c.wait(1200);
  c.record({ fps: 6 });
  await c.wait(600);
  await c.admin(`inventory:give ${me} night-mail:bag_up`);
  await c.wait(700);
  await wren.intent('calls:call', { call: 'night-mail:call_bag' });
  await c.wait(700);
  await c.shot('issue-39-carriers', { clip: 'page' });
  await c.player.hold('KeyA', 900);
  await c.player.press('KeyQ');
  await c.wait(900);
  await c.shot('issue-39-dropped', { clip: 'page' });
  await c.stop('issue-39-carriers');
});
