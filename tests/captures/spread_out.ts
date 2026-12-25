import type { CaptureContext } from '@flagstone-engine/cli';
import { tollBar } from '../../map-scripts/post_road.ts';
import { beside } from '../crew_plan.ts';
import { joinParty } from './party.ts';

/** A crew of three on the road: the player at Hartle Bar's bell, the others in Nettlecombe. */
export async function spreadOut(c: CaptureContext) {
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
  return { me, wren, robin };
}
