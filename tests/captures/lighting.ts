import { capture } from '@flagstone-engine/cli';
import { bridgeLamps, office, PATH, type Point, QUAY_LAMP, tollBar } from '../../map-scripts/post_road.ts';
import { YARD_PLACES } from '../../map-scripts/yard.ts';
import { joinParty } from './party.ts';

const ROAD = 'night-mail:post_road';
const VILLAGES = ['mossford', 'nettlecombe', 'hobbs_end', 'crowle', 'thrush_hill', 'dunmere'] as const;
const BARS = ['hartle_bar', 'nettle_bar', 'half_way_bar', 'crowle_bar', 'quay_bar'] as const;

/**
 * The night's lights (issue 60): the lone player's road, the yard, and every village, toll bar and bridge:
 *   npx flagstone capture tests/captures/lighting.ts --size 800x608 --browser /opt/pw-browsers/chromium
 */
export const lighting = capture(async (c) => {
  const me = c.player.name;
  const mate = await c.bot('mate');
  await joinParty(c, mate);
  const go = async ([x, y]: Point, map = ROAD): Promise<void> => {
    await c.admin(`teleport ${me} ${x} ${y} 0 ${map}`);
    await c.waitFor(async () => (await c.player.attribute('self')) === `${x},${y}`);
    await c.wait(700);
  };

  await go([YARD_PLACES.brazier[0] + 3, YARD_PLACES.brazier[1] - 4], 'night-mail:yard');
  await c.shot('light-yard');
  await go(PATH[40] as Point);
  await c.shot('light-road-alone');
  for (const village of VILLAGES) {
    // In front of the office door, where the player's own lantern does not reach it.
    const { door, counter } = office(village);
    await go([door[0], door[1] + 5 * Math.sign(door[1] - counter[1])]);
    await c.shot(`light-village-${village}`);
  }
  await go([QUAY_LAMP[0] - 7, QUAY_LAMP[1]]);
  await c.shot('light-quay');
  for (const bar of BARS) {
    const { bell } = tollBar(bar);
    await go([bell[0] - 1, bell[1]]);
    await c.player.press('KeyE');
    await c.wait(700);
    await c.shot(`light-bar-${bar}`);
  }
  await go(PATH[555] as Point);
  await c.admin(`roadworks:lamps ${me} 60`);
  await c.admin(`roadworks:fork ${me} fork_hobbs low_road`);
  for (const bridge of ['mossford', 'low_road', 'dun'] as const) {
    const [near, far] = bridgeLamps(bridge).lamps;
    await c.admin(`teleport mate ${far[0] - 1} ${far[1] - 1} 0 ${ROAD}`);
    await go([near[0] + 1, near[1] + 1]);
    const both = c.player.hold('KeyE', 2300);
    await c.wait(200);
    c.expect((await mate.intent('roadworks:action', {})).ok, `the mate could not light the far lamp at ${bridge}`);
    await both;
    await c.wait(300);
    await c.shot(`light-bridge-${bridge}`);
  }
});
