import { capture } from '@flagstone-engine/cli';
import { barPost, BRANCH_SITES, BRANCHES, bridgeLamps, KENNEL, mailPost, MILESTONE, PATH, type Point, signs } from '../../map-scripts/post_road.ts';
import { joinParty } from './party.ts';

const ROAD = 'night-mail:post_road';

/**
 * Everything that stands or lies on the road, open and shut, for a look at
 * its art (issue 54):
 *   npx flagstone capture tests/captures/road-features.ts --size 640x448 --browser /opt/pw-browsers/chromium
 */
export const roadFeatures = capture(async (c) => {
  const me = c.player.name;
  await joinParty(c, await c.bot('mate'));
  const look = async (name: string, [x, y]: Point): Promise<void> => {
    await c.admin(`teleport ${me} ${x} ${y} 0 ${ROAD}`);
    await c.waitFor(async () => (await c.player.attribute('self')) === `${x},${y}`);
    await c.wait(700);
    await c.shot(`feature-${name}`);
  };
  const beside = (roadTile: number, dx: number, dy: number): Point => {
    const [x, y] = PATH[roadTile] as Point;
    return [x + dx, y + dy];
  };

  await look('gate-shut', [114, 67]);
  await c.player.press('KeyE'); // rings the bell
  await c.wait(8600);
  await c.shot('feature-gate-open');

  await c.admin(`roadworks:fork ${me} fork_hobbs high_road`);
  const [px, py] = barPost('hobbs');
  await look('bar-low-road-open', [px + 1, py - 1]);
  await c.player.hold('KeyE', 3300);
  await c.wait(400);
  await c.shot('feature-bar-high-road-open');
  await look('milestone', [MILESTONE[0] - 1, MILESTONE[1] + 1]);
  const { from, path } = BRANCHES.low_road;
  const [wx, wy] = path[1000 - from] as Point;
  await look('washout', [wx + 2, wy]);

  await c.admin(`roadworks:lamps ${me} 60`);
  const [lamp] = bridgeLamps('mossford').lamps;
  await look('lamp-out', [lamp[0], lamp[1] + 1]);
  await c.player.hold('KeyE', 2300);
  await c.wait(400);
  await c.shot('feature-lamp-lit');

  const [sign] = signs('mossford').map(({ at }) => at) as [Point];
  await look('sign', [sign[0] + 1, sign[1] + 1]);
  await c.admin(`roadworks:dogs ${me}`);
  await look('kennel', [KENNEL[0] + 1, KENNEL[1] + 1]);
  // The posts are in use once the coach has left. That night's branches lie then too, so the rest are dropped after it.
  await c.wait(8000);
  await c.admin(`roadworks:branches ${me} drop`);
  await look('branch-across-an-east-road', beside(BRANCH_SITES[0] as number, 2, 0));
  await look('branch-across-a-south-road', beside(BRANCH_SITES[1] as number, 0, 2));
  const [mx, my] = mailPost('nettlecombe');
  await look('mail-post', [mx, my - 1]);
});
