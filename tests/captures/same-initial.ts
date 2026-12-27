import { capture } from '@flagstone-engine/cli';
import { beside } from '../crew_plan.ts';
import { joinParty } from './party.ts';

/**
 * A crew of five on the route strip, with Wilhelmina and Wren, and Robin and
 * Rosa: side by side, then with bags:
 *   npx flagstone capture tests/captures/same-initial.ts
 */
export const sameInitial = capture(async (c) => {
  const me = c.player.name;
  const names = ['Wilhelmina', 'Wren', 'Robin', 'Rosa'];
  const bots = [];
  for (const name of names) {
    const bot = await c.bot(name);
    bots.push(bot);
    // Out of the next one's way.
    await bot.moveTo(34 + bots.length * 2, 22);
  }
  const [first, ...others] = bots;
  if (first === undefined) return;
  await joinParty(c, first);
  for (const bot of others) {
    await first.intent('parties:invite', { name: bot.name });
    c.expect((await bot.intent('parties:answer', { entity: first.self().id, accept: true })).ok, `${bot.name} could not join`);
  }
  const put = async (name: string, tile: number, dx = 0) => {
    const [x, y] = beside(tile);
    await c.admin(`teleport ${name} ${x + dx} ${y} 0 night-mail:post_road`);
  };
  await put(me, 330);
  for (const [i, name] of names.entries()) await put(name, 330, i + 1);
  await c.wait(2000);
  await c.shot('issue-154-together', { clip: 'page' });
  await c.admin('inventory:give Wren night-mail:bag_mossford');
  await c.admin('inventory:give Rosa night-mail:bag_up');
  await put('Wilhelmina', 1400);
  await put('Rosa', 1900);
  await c.wait(2000);
  await c.shot('issue-154-bags', { clip: 'page' });
  // Everyone at the very start of the road.
  await put(me, 2);
  for (const [i, name] of names.entries()) await put(name, 2, i + 1);
  await c.wait(2000);
  await c.shot('issue-154-start', { clip: 'page' });
});
