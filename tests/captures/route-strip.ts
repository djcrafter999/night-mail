import { capture } from '@flagstone-engine/cli';
import { beside } from '../crew_plan.ts';
import { tollBar } from '../../map-scripts/post_road.ts';
import { joinParty } from './party.ts';

/**
 * The route strip: a crew of three spread along the road, Hartle Bar opening,
 * and the coach's lamp moving on a horn call:
 *   npx flagstone capture tests/captures/route-strip.ts
 */
export const routeStrip = capture(async (c) => {
  const me = c.player.name;
  const [wren, robin] = [await c.bot('wren'), await c.bot('robin')];
  await joinParty(c, wren);
  await wren.intent('parties:invite', { name: 'robin' });
  await robin.intent('parties:answer', { entity: wren.self().id, accept: true });
  const put = async (name: string, [x, y]: readonly [number, number]): Promise<void> => {
    await c.admin(`teleport ${name} ${x} ${y} 0 night-mail:post_road`);
  };
  const [x, y] = tollBar('hartle_bar').bell;
  await put(me, [x - 1, y]);
  await put('wren', beside(730));
  await put('robin', beside(760));
  await c.wait(1500);
  await c.shot('issue-30-before', { clip: 'page' });
  await c.admin(`coach:road ${me} 300`);
  await c.player.press('KeyE');
  c.record({ fps: 4 });
  await c.wait(1500);
  await c.shot('issue-30-waking', { clip: 'page' });
  await c.wait(9500);
  await c.shot('issue-30-open', { clip: 'page' });
  await c.wait(6500);
  await c.stop('issue-30-strip');
});
