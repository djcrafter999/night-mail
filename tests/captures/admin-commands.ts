import { capture } from '@flagstone-engine/cli';
import { beside } from '../crew_plan.ts';
import { joinParty } from './party.ts';

const ROAD = 'night-mail:post_road';

/**
 * The admin commands of the run, through the server's own admin console: night 4 for a crew that has not opened it, the
 * coach moved to Mossford and the run ended.
 *   npx flagstone capture tests/captures/admin-commands.ts
 */
export const adminCommands = capture(async (c) => {
  const me = c.player.name;
  const mate = await c.bot('wren');
  await joinParty(c, mate);
  await c.admin(`run:night ${me} 4`);
  await c.waitFor(() => mate.mapId() === ROAD, { message: 'the crew is not on the road' });
  await c.admin(`coach:road ${me} 280`);
  await c.wait(1000);
  await c.admin(`roadworks:branches ${me} clear`);
  const [x, y] = beside(330);
  await c.admin(`teleport ${me} ${x} ${y} 0 ${ROAD}`);
  await c.wait(1500);
  await c.admin(`run:coach ${me} 322`);
  await c.wait(1500);
  await c.shot('admin-coach-moved');
  await c.admin(`run:end ${me}`);
  await c.waitFor(async () => (await c.player.panel('run:result')) !== null, { message: 'no result showed' });
  await c.wait(1000);
  await c.shot('admin-run-ended');
});
