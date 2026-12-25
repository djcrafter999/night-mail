import { capture } from '@flagstone-engine/cli';
import { barPost, BRANCHES, type Point } from '../../map-scripts/post_road.ts';
import { joinParty } from './party.ts';

const ROAD = 'night-mail:post_road';
const [POST_X, POST_Y] = barPost('hobbs');

/**
 * Hobb's Fork with its bar set for the washed-out Low Road: the browser's player
 * starts to swing it, a mate helps, and it comes round. Then the washout:
 *   npx flagstone capture tests/captures/forks.ts --browser /opt/pw-browsers/chromium
 */
export const swingBar = capture(async (c) => {
  const mate = await c.bot('mate');
  await joinParty(c, mate);
  await c.admin(`teleport ${c.player.name} ${POST_X} ${POST_Y + 2} 0 ${ROAD}`);
  await c.admin(`teleport mate ${POST_X - 1} ${POST_Y - 1} 0 ${ROAD}`);
  await c.waitFor(() => mate.mapId() === ROAD);
  await c.admin(`roadworks:fork ${c.player.name} fork_hobbs high_road`);
  await c.wait(1200);
  await c.shot('issue-42-bar-wrong');
  c.record({ fps: 10 });
  await c.wait(400);
  await c.player.walkTo(POST_X, POST_Y + 1);
  const hold = c.player.hold('KeyE', 2600);
  await c.wait(400);
  c.expect((await mate.intent('roadworks:action', {})).ok, 'the mate could not hold the bar');
  await hold;
  await c.wait(600);
  await c.stop('issue-42-bar');
  await c.shot('issue-42-bar-right');
  const { from, path } = BRANCHES.low_road;
  const [x, y] = path[1000 - from] as Point;
  await c.admin(`teleport ${c.player.name} ${x + 2} ${y} 0 ${ROAD}`);
  await c.wait(1200);
  await c.shot('issue-42-washout-near');
});
