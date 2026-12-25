import { capture } from '@flagstone-engine/cli';
import { PATH, type Point } from '../../map-scripts/post_road.ts';
import { backRunner, frontRunner, type Runner } from '../crew_plan.ts';
import { joinParty } from './party.ts';
import { botRunner, coachClock, playerRunner } from './runners.ts';

/**
 * Two players run the first half of the road, from road tile 0 to Half-Way
 * Bar, the way `tests/first_half.test.ts` does. The browser's player takes
 * Nettle Bar, Nettlecombe and Half-Way Bar; a bot takes the rest. The GIF is
 * Nettle Bar: the gate opens, the coach's lamps come in out of the dark and a
 * bag is thrown aboard. The coach then goes on to Crowle Bar, which nobody
 * rings, and stops there. It takes about 10 minutes. The
 * small window keeps the GIF smooth on a machine without a graphics card:
 *   npx flagstone capture tests/captures/first-half.ts --as alice --size 640x448 --timeout-ms 900000
 */
export const firstHalf = capture(async (c) => {
  const me = c.player.name;
  const bob = await c.bot('bob');
  await joinParty(c, bob);
  const [x, y] = PATH[0] as Point;
  await c.admin(`teleport ${me} ${x} ${y + 2} 0 night-mail:post_road`);
  await c.admin(`teleport bob ${x + 1} ${y + 2} 0 night-mail:post_road`);
  await bob.waitFor(() => bob.events().some((e) => e.name === 'run:coachLeaves'));
  const coachAt = coachClock(c, bob);

  const front: Runner = {
    ...playerRunner(c, coachAt, () => c.shot('first-half-branch')),
    moment: async (name) => {
      if (name === 'gate') {
        await coachAt(630); // 2 seconds before the gate opens
        c.record({ fps: 12 });
        return;
      }
      await c.wait(400);
      await c.shot(`first-half-${name}`);
      if (name !== 'thrown') return;
      await c.wait(1200);
      await c.stop('first-half');
    },
  };

  await c.wait(1000);
  await c.shot('first-half-start');
  await Promise.all([frontRunner(front), backRunner(botRunner(c, bob, coachAt))]);
  c.expect((await c.player.panel('run:result')) === null, 'both were done before the coach came to Half-Way Bar');
  await c.waitFor(async () => (await c.player.panel('run:result')) !== null, { timeoutMs: 240_000, message: 'no result showed' });
  await c.wait(500);
  await c.shot('first-half-result');
  const text = (await c.player.panel('run:result')) ?? '';
  c.expect(text.includes('stopped at Crowle Bar') && (text.match(/3 × 10/g) ?? []).length === 2, `the result reads: ${text}`);
});
