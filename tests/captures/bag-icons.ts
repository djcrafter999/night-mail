import { capture } from '@flagstone-engine/cli';
import { beside } from '../crew_plan.ts';
import { joinParty } from './party.ts';

const VILLAGES = ['mossford', 'nettlecombe', 'hobbs_end', 'crowle', 'thrush_hill', 'dunmere'] as const;

/**
 * The six down bags at icon size: five of the crew side by side with a bag each, on the strip and over their
 * heads. Then the player drops theirs and has the sixth:
 *   npx flagstone capture tests/captures/bag-icons.ts
 */
export const bagIcons = capture(async (c) => {
  const me = c.player.name;
  const names = ['bess', 'jem', 'kit', 'olive'];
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
  const crew = [me, ...names];
  for (const [i, name] of crew.entries()) {
    const [x, y] = beside(320 + i * 2);
    await c.admin(`teleport ${name} ${x} ${y} 0 night-mail:post_road`);
  }
  await c.wait(1200);
  for (const [i, name] of crew.entries()) await c.admin(`inventory:give ${name} night-mail:bag_${VILLAGES[i]}`);
  await c.wait(1500);
  await c.shot('issue-57-five-bags', { clip: 'page' });
  await c.player.press('KeyQ');
  await c.wait(500);
  await c.player.hold('KeyA', 500);
  await c.admin(`inventory:give ${me} night-mail:bag_dunmere`);
  await c.wait(1500);
  await c.shot('issue-57-sixth-bag', { clip: 'page' });
});
