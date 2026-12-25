import { capture } from '@flagstone-engine/cli';
import { Position, Sprite } from '@flagstone-engine/sim';
import { PATH, type Point, tollBar } from '../../map-scripts/post_road.ts';
import { beside } from '../crew_plan.ts';
import { joinParty } from './party.ts';

/** Road tiles outside the villages, where a throw brings no down bag back. */
const THROWS = [110, 140, 170, 200, 230, 260, 410, 440, 470, 500, 530];

/**
 * A finished run earns a tin lamp: Mrs Stott speaks of it in the yard and of the night the run opened, and the
 * night board shows it. The run is staged: an admin opens the road, sends a coach
 * three times as fast as night 1's and hands a bot the bags it throws aboard. It
 * takes over 4 minutes:
 *   npx flagstone capture tests/captures/progress.ts --timeout-ms 420000
 */
export const progress = capture(async (c) => {
  const me = c.player.name;
  const mate = await c.bot('mate');
  await joinParty(c, mate);
  const at = async (name: string, [x, y]: Point, map = 'night-mail:post_road') => c.admin(`teleport ${name} ${x} ${y} 0 ${map}`);
  await at(me, [34, 26]);
  await at('mate', beside(90));
  await c.waitFor(async () => (await c.player.attribute('self')) === '34,26');
  await c.waitFor(() => mate.mapId() === 'night-mail:post_road');
  await c.admin(`roadworks:branches ${me} clear`);
  for (const bar of ['hartle_bar', 'nettle_bar', 'half_way_bar', 'crowle_bar', 'quay_bar'] as const) {
    const [x, y] = tollBar(bar).gate;
    await c.admin(`roadworks:clear ${me} ${x - 1},${y} ${x},${y} ${x + 1},${y}`);
  }
  await c.admin(`coach:road ${me} 100`);

  // Eleven bags and the quay are 130 of 170, less 5 for each flung bag that disappears before the end.
  const aboard = () => mate.events().filter((e) => e.name === 'run:bagAboard').length;
  for (const [i, n] of THROWS.entries()) {
    await at('mate', beside(n));
    await c.admin('inventory:give mate night-mail:bag_up');
    const [x, y] = PATH[n] as Point;
    const near = () =>
      mate.entities().some((e) => {
        const body = e.get(Sprite)?.spriteId === 'night-mail:coach_body' ? e.get(Position) : undefined;
        return body !== undefined && Math.abs(body.x - x) + Math.abs(body.y - y) <= 1;
      });
    for (let waited = 0; !near() && waited < 30_000; waited += 20) await c.wait(20);
    await mate.intent('roadworks:action', {});
    await c.waitFor(() => aboard() === i + 1, { message: `throw ${i + 1} missed` });
  }
  await c.waitFor(async () => (await c.player.panel('run:result')) !== null, { timeoutMs: 200_000, message: 'no result showed' });
  await c.wait(500);
  await c.shot('result');

  await at(me, [24, 11], 'night-mail:yard');
  await c.waitFor(async () => (await c.player.attribute('self')) === '24,11');
  await c.wait(1000);
  await c.shot('lamp-bark', { clip: 'page' });
  // Then she speaks of the night the run opened.
  await c.wait(4000);
  await c.shot('opened-bark', { clip: 'page' });
  await c.player.press('KeyE');
  await c.waitFor(async () => (await c.player.panel('run:nightBoard')) !== null, { message: 'the board did not open' });
  await c.wait(800);
  const board = (await c.player.panel('run:nightBoard')) ?? '';
  c.expect(/tin/i.test(board), `the board reads: ${board}`);
  await c.shot('board-lamp', { clip: 'page' });
});
