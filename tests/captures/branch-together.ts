import { capture } from '@flagstone-engine/cli';
import { joinParty } from './party.ts';

/**
 * Branch site 1 with two players: the browser's player starts alone (a gold
 * ring), a mate joins in from the other side (blue rings) and the rest goes
 * at more than twice the speed:
 *   npx flagstone capture tests/captures/branch-together.ts
 */
export const branchTogether = capture(async (c) => {
  const mate = await c.bot('mate');
  await joinParty(c, mate);
  await c.admin(`teleport ${c.player.name} 65 172 0 night-mail:post_road`);
  await c.admin('teleport mate 66 176 0 night-mail:post_road');
  await c.wait(1200);
  await c.player.walkTo(66, 172);
  c.record({ fps: 12 });
  await c.wait(500);
  const hold = c.player.hold('KeyE', 3200);
  await c.wait(900);
  await c.shot('branch-alone');
  c.expect((await mate.intent('roadworks:action', {})).ok, 'the mate could not hold the branch');
  await c.wait(250);
  await c.shot('branch-together');
  await hold;
  await c.shot('branch-together-cleared');
  await c.stop('branch-together');
});
