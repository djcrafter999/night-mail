import type { CaptureContext } from '@flagstone-engine/cli';
import type { Point } from '../../map-scripts/post_road.ts';
import type {} from '../../modules/run/shared.ts';
import type { Runner } from '../crew_plan.ts';

type Bot = Awaited<ReturnType<CaptureContext['bot']>>;

/** 300 ms a road tile, in ticks of 50 ms. */
const TICKS_A_TILE = 6;

/**
 * Waits for night 1's coach by the server's clock, which writing a GIF holds up
 * for a moment. A bot hears the tick only when something near it changes, so
 * between two updates the time since the last one is added. The bots must have
 * seen the coach leave.
 */
export function coachClock(c: CaptureContext, ...bots: [Bot, ...Bot[]]): Runner['coachAt'] {
  const [bot] = bots;
  const { atMs } = bot.events().find((e) => e.name === 'run:coachLeaves')?.data as { atMs: number };
  const leaves = atMs / 50;
  let heard = { tick: 0, at: Date.now() };
  const listen = () => {
    const tick = Math.max(...bots.map((b) => b.mirror.tick));
    if (tick !== heard.tick) heard = { tick, at: Date.now() };
  };
  listen();
  setInterval(listen, 20).unref();
  const now = () => heard.tick + (Date.now() - heard.at) / 50;
  return async (roadTile, part = 'leaders') => {
    const ended = () => bot.events().find((e) => e.name === 'run:ended')?.data;
    await c.waitFor(() => ended() !== undefined || now() >= leaves + (roadTile + (part === 'body' ? 2 : 0)) * TICKS_A_TILE, {
      timeoutMs: 800_000,
      message: `the coach was never due on road tile ${roadTile}`,
    });
    c.expect(ended() === undefined, `the run ended before the coach came to road tile ${roadTile}: ${JSON.stringify(ended())}`);
  };
}

/** A bot that plays a crew plan. */
export function botRunner(c: CaptureContext, bot: Bot, coachAt: Runner['coachAt']): Runner {
  const checked = async (what: string, result: Promise<{ readonly ok: boolean; readonly code?: string }>) => {
    const { ok, code } = await result;
    c.expect(ok, `${bot.name}: ${what} was refused with ${code}`);
  };
  return {
    walk: async (tiles) => {
      for (const [x, y] of tiles) await checked(`walking to ${x},${y}`, bot.moveTo(x, y));
    },
    act: () => checked('the action key', bot.intent('roadworks:action', {})),
    dragBranch: async () => {
      await checked('dragging', bot.intent('roadworks:action', {}));
      await c.wait(4400);
      await bot.intent('roadworks:release', {});
    },
    coachAt,
  };
}

/** The browser's player on the same plan, with the mouse and the action key. `dragging` is called halfway through a branch. */
export function playerRunner(c: CaptureContext, coachAt: Runner['coachAt'], dragging?: () => Promise<unknown>): Runner {
  const me = c.player.name;
  return {
    // Clicks the farthest of the tiles in view, again and again, so as never to stand still.
    walk: async (tiles) => {
      const last = tiles.length - 1;
      const [lastX, lastY] = tiles[last] as Point;
      let [next, clicked] = [0, -1];
      let moved = { at: '', since: Date.now() };
      for (;;) {
        const at = await c.player.at();
        if (at.x === lastX && at.y === lastY) {
          // A click while the view scrolls can land a tile further on, so it only counts once the player stands still there.
          await c.wait(400);
          const still = await c.player.at();
          if (still.x === lastX && still.y === lastY) return;
          clicked = -1;
          continue;
        }
        const here = `${at.x},${at.y}`;
        if (here !== moved.at) moved = { at: here, since: Date.now() };
        const stuckMs = Date.now() - moved.since;
        c.expect(stuckMs < 10_000, `${me} stood still at ${here} on the way to ${lastX},${lastY}`);
        const inView = ([x, y]: Point) => Math.abs(x - at.x) <= 8 && Math.abs(y - at.y) <= 6;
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
      await dragging?.();
      await hold;
    },
    coachAt,
  };
}
