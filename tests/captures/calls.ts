import { capture } from '@flagstone-engine/cli';
import { beside } from '../crew_plan.ts';
import { spreadOut } from './spread_out.ts';

/**
 * "Mine!" at Hartle Bar, and what the crew call back:
 *   npx flagstone capture tests/captures/calls.ts
 */
export const calls = capture(async (c) => {
  const { wren, robin } = await spreadOut(c);
  const call = async (bot: typeof wren, name: string): Promise<void> => {
    const { ok } = await bot.intent('calls:call', { call: `night-mail:call_${name}` });
    c.expect(ok, `${bot.name} could not call ${name}`);
  };
  await c.wait(1200);
  c.record({ fps: 6 });
  await c.wait(500);
  await c.player.press('Digit1');
  await c.wait(1200);
  await call(robin, 'help');
  await c.wait(400);
  await c.shot('issue-31-mine', { clip: 'page' });
  await call(wren, 'mine');
  await c.wait(1500);
  await c.player.press('Digit3');
  await c.wait(600);
  await c.shot('issue-31-clear', { clip: 'page' });
  await c.wait(3500);
  await c.stop('issue-31-calls');

  // Two of the crew side by side, from close by.
  const [x, y] = beside(145);
  await c.admin(`teleport wren ${x - 2} ${y} 0 night-mail:post_road`);
  await c.wait(1500);
  await call(wren, 'bag');
  await c.player.press('Digit5');
  await c.wait(500);
  await c.shot('issue-31-together', { clip: 'page' });
});
