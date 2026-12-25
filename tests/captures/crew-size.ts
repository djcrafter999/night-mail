import { type CaptureContext, capture } from '@flagstone-engine/cli';
import { PATH, type Point } from '../../map-scripts/post_road.ts';
import { joinParty } from './party.ts';

type Bot = Awaited<ReturnType<CaptureContext['bot']>>;

/**
 * What a crew of five has on night 1 and a crew of two has not (R21): a branch
 * at road tile 1,400, and Biscuit at Hobb's End:
 *   npx flagstone capture tests/captures/crew-size.ts
 */
export const crewSize = capture(async (c) => {
  const me = c.player.name;
  const ROAD = 'night-mail:post_road';
  const bots: Bot[] = [];
  for (const name of ['bob', 'carol', 'dan', 'erin']) {
    const bot = await c.bot(name);
    bots.push(bot);
    // Out of the next one's way.
    await bot.moveTo(34 + bots.length * 2, 22);
  }
  const [bob, ...others] = bots as [Bot, ...Bot[]];
  await joinParty(c, bob);
  for (const bot of others) {
    await bob.intent('parties:invite', { name: bot.name });
    c.expect((await bot.intent('parties:answer', { entity: bob.self().id, accept: true })).ok, `${bot.name} could not join`);
  }
  const go = async (n: number, dx: number, dy: number) => {
    const [x, y] = PATH[n] as Point;
    await c.admin(`teleport ${me} ${x + dx} ${y + dy} 0 ${ROAD}`);
    await c.waitFor(async () => (await c.player.attribute('self')) === `${x + dx},${y + dy}`);
  };
  const [x, y] = PATH[0] as Point;
  for (const [i, bot] of bots.entries()) {
    await c.admin(`teleport ${bot.name} ${x + 5 + i} ${y + 2} 0 ${ROAD}`);
    await bot.waitFor(() => bot.mapId() === ROAD);
  }
  await go(1130, 0, -2);
  await c.wait(1000);
  await c.shot('crew-size-before');
  await c.waitFor(() => bob.events().some((e) => e.name === 'run:clockStrikes'), { timeoutMs: 60_000, message: 'the clock did not strike' });
  await c.wait(6000);
  await c.shot('crew-size-biscuit');
  await go(1400, 0, 3);
  await c.wait(1000);
  await c.shot('crew-size-branch');
});
