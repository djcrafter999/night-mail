import { capture } from '@flagstone-engine/cli';
import { Position, Sprite } from '@flagstone-engine/sim';
import { tollBar } from '../../map-scripts/post_road.ts';
import { beside } from '../crew_plan.ts';
import { joinParty } from './party.ts';

const ROAD = 'night-mail:post_road';

/**
 * The coach passes through Mossford at night 1's pace, and the player swaps an up bag for the village's own.
 * It takes about 2 minutes:
 *   npx flagstone capture tests/captures/coach-village.ts --size 480x448 --timeout-ms 200000 --browser /opt/pw-browsers/chromium
 */
export const coachVillage = capture(async (c) => {
  const me = c.player.name;
  const mate = await c.bot('mate');
  await joinParty(c, mate);
  const [x, y] = beside(330);
  const [mateX, mateY] = beside(336);
  await c.admin(`teleport ${me} ${x} ${y} 0 ${ROAD}`);
  await c.admin(`teleport mate ${mateX} ${mateY} 0 ${ROAD}`);
  await c.waitFor(async () => (await c.player.attribute('self')) === `${x},${y}`);
  const [gateX, gateY] = tollBar('hartle_bar').gate;
  await c.admin(`roadworks:clear ${me} ${gateX - 1},${gateY} ${gateX},${gateY} ${gateX + 1},${gateY}`);
  await c.admin(`coach:road ${me} 240`);
  await c.wait(500);
  await c.admin(`roadworks:branches ${me} clear`);
  await c.admin(`inventory:give ${me} night-mail:bag_up`);
  const coachX = () => mate.entities().find((e) => e.get(Sprite)?.spriteId === 'night-mail:coach_body')?.get(Position)?.x ?? Number.NEGATIVE_INFINITY;
  await c.waitFor(() => coachX() >= x - 12, { timeoutMs: 120_000, message: 'the coach never came' });
  c.record({ fps: 12 });
  await c.waitFor(() => coachX() >= x - 1, { timeoutMs: 20_000, message: 'the coach did not reach the player' });
  await c.player.press('KeyE');
  await c.wait(600);
  await c.shot('coach-village');
  await c.wait(3000);
  await c.stop('coach-village');
  c.expect((await c.admin(`inventory:show ${me}`)).includes('bag_mossford'), 'the guard threw no bag back');
});
