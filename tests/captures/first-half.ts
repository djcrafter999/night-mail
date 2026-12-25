import { capture } from '@flagstone-engine/cli';
import { PATH, type Point } from '../../map-scripts/post_road.ts';
import type {} from '../../modules/run/shared.ts';
import { backRunner, frontRunner, type Runner } from '../crew_plan.ts';
import { joinParty } from './party.ts';

/** 300 ms a road tile, in ticks of 50 ms. */
const TICKS_A_TILE = 6;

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
  const { atMs } = bob.events().find((e) => e.name === 'run:coachLeaves')?.data as { atMs: number };
  const leaves = atMs / 50;

  /** Both runners go by the server's clock, which writing a GIF holds up for a moment. */
  const coachAt: Runner['coachAt'] = (roadTile, part = 'leaders') =>
    c.waitFor(() => bob.mirror.tick >= leaves + (roadTile + (part === 'body' ? 2 : 0)) * TICKS_A_TILE, {
      timeoutMs: 400_000,
      message: `the coach was never due on road tile ${roadTile}`,
    });
  const checked = async (what: string, result: Promise<{ readonly ok: boolean; readonly code?: string }>) => {
    const { ok, code } = await result;
    c.expect(ok, `bob: ${what} was refused with ${code}`);
  };

  const back: Runner = {
    walk: async (tiles) => {
      for (const [tx, ty] of tiles) await checked(`walking to ${tx},${ty}`, bob.moveTo(tx, ty));
    },
    act: () => checked('the action key', bob.intent('roadworks:action', {})),
    dragBranch: async () => {
      await checked('dragging', bob.intent('roadworks:action', {}));
      await c.wait(4400);
      await bob.intent('roadworks:release', {});
    },
    coachAt,
  };

  const front: Runner = {
    // Clicks the farthest of the tiles in view, again and again, so as never to stand still.
    walk: async (tiles) => {
      const last = tiles.length - 1;
      const [lastX, lastY] = tiles[last] as Point;
      let [next, clicked] = [0, -1];
      let moved = { at: '', since: Date.now() };
      for (;;) {
        const at = await c.player.at();
        if (at.x === lastX && at.y === lastY) return;
        const here = `${at.x},${at.y}`;
        if (here !== moved.at) moved = { at: here, since: Date.now() };
        const stuckMs = Date.now() - moved.since;
        c.expect(stuckMs < 10_000, `${me} stood still at ${here} on the way to ${lastX},${lastY}`);
        const inView = ([tx, ty]: Point) => Math.abs(tx - at.x) <= 8 && Math.abs(ty - at.y) <= 6;
        while (next < last && inView(tiles[next + 1] as Point)) next++;
        // A click is lost when somebody stands in the way for a moment, so it is given again.
        if (next !== clicked || stuckMs > 1000) {
          await c.player.click(...(tiles[next] as Point)).catch(() => undefined);
          clicked = next;
        }
        await c.wait(50);
      }
    },
    act: () => c.player.press('KeyE'),
    dragBranch: async () => {
      const hold = c.player.hold('KeyE', 4400);
      await c.wait(2500);
      await c.shot('first-half-branch');
      await hold;
    },
    coachAt,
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
  await Promise.all([frontRunner(front), backRunner(back)]);
  c.expect((await c.player.panel('run:result')) === null, 'both were done before the coach came to Half-Way Bar');
  await c.waitFor(async () => (await c.player.panel('run:result')) !== null, { timeoutMs: 240_000, message: 'no result showed' });
  await c.wait(500);
  await c.shot('first-half-result');
  const text = (await c.player.panel('run:result')) ?? '';
  c.expect(text.includes('stopped at Crowle Bar') && (text.match(/3 × 10/g) ?? []).length === 2, `the result reads: ${text}`);
});
