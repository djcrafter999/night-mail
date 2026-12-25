import { type CaptureContext, capture } from '@flagstone-engine/cli';
import { type Point, tollBar } from '../../map-scripts/post_road.ts';
import { YARD_PLACES } from '../../map-scripts/yard.ts';
import { beside } from '../crew_plan.ts';

type Bot = Awaited<ReturnType<CaptureContext['bot']>>;

/** Road tiles outside the villages, where a throw brings no down bag back. */
const THROWS = [110, 140, 170, 200, 230, 260, 410, 440, 470];
/** The crews, and how many bags each gets aboard. */
const CREWS: readonly (readonly [names: readonly string[], bags: number])[] = [
  [['wren', 'tansy'], 5],
  [['hob', 'nell', 'ursula'], 9],
  [['pip', 'maud'], 2],
  [['rook', 'fern', 'jem', 'olive'], 6],
  [['bess', 'tom', 'ivy', 'kit', 'sorrel'], 8],
];

/**
 * Five crews finish night 1 at the same time, each on its own road, and the player
 * reads the best-crews board after it (R26). The runs are staged: an admin opens the roads,
 * sends quick coaches and hands out the bags thrown aboard. It takes about 3 minutes:
 *   npx flagstone capture tests/captures/crews-board.ts --timeout-ms 480000
 */
export const crewsBoard = capture(async (c) => {
  const teleport = (name: string, [x, y]: Point, map = 'night-mail:post_road') => c.admin(`teleport ${name} ${x} ${y} 0 ${map}`);
  const crews: { readonly bots: readonly Bot[]; readonly bags: number }[] = [];
  for (const [names, bags] of CREWS) {
    const bots: Bot[] = [];
    for (const name of names) {
      const bot = await c.bot(name);
      const [lead] = bots;
      if (lead !== undefined) {
        await lead.intent('parties:invite', { name });
        c.expect((await bot.intent('parties:answer', { entity: lead.self().id, accept: true })).ok, `${name} could not join`);
      }
      bots.push(bot);
    }
    for (const [i, bot] of bots.entries()) {
      const [x, y] = beside(60);
      await teleport(bot.name, [x + i, y]);
      await bot.waitFor(() => bot.mapId() === 'night-mail:post_road');
    }
    crews.push({ bots, bags });
  }

  const drive = async ({ bots, bags }: (typeof crews)[number]): Promise<void> => {
    const [lead] = bots as [Bot];
    const aboard = () => lead.events().filter((e) => e.name === 'run:bagAboard').length;
    for (const bar of ['hartle_bar', 'nettle_bar', 'half_way_bar', 'crowle_bar', 'quay_bar'] as const) {
      const [x, y] = tollBar(bar).gate;
      await c.admin(`roadworks:clear ${lead.name} ${x - 1},${y} ${x},${y} ${x + 1},${y}`);
    }
    await c.admin(`coach:road ${lead.name} 60`);
    await c.wait(500);
    // Once the coach has left, a big crew has more of them.
    await c.admin(`roadworks:branches ${lead.name} clear`);
    for (const [i, n] of THROWS.slice(0, bags).entries()) {
      await teleport(lead.name, beside(n));
      await c.admin(`inventory:give ${lead.name} night-mail:bag_up`);
      // The key does nothing until the coach's body is beside them.
      for (let waited = 0; aboard() === i && waited < 30_000; waited += 30) {
        await lead.intent('roadworks:action', {});
        await c.wait(30);
      }
      c.expect(aboard() === i + 1, `${lead.name} missed throw ${i + 1}`);
    }
    await c.waitFor(() => lead.events().some((e) => e.name === 'run:ended'), { timeoutMs: 300_000, message: `${lead.name}'s run did not end` });
  };
  await Promise.all(crews.map(drive));

  const [x, y] = YARD_PLACES.crewsBoard;
  await teleport(c.player.name, [x, y + 1], 'night-mail:yard');
  await c.waitFor(async () => (await c.player.attribute('self')) === `${x},${y + 1}`);
  await c.wait(400);
  await c.player.press('KeyE');
  await c.waitFor(async () => (await c.player.panel('run:crewsBoard')) !== null, { message: 'the board did not open' });
  await c.wait(500);
  const board = (await c.player.panel('run:crewsBoard')) ?? '';
  const order = ['hob, nell, ursula', 'wren, tansy', 'pip, maud', 'bess, tom, ivy, kit, sorrel', 'rook, fern, jem, olive'].map((crew) => board.indexOf(crew));
  c.expect(order.every((at, i) => at > (order[i - 1] ?? -1)), `the board reads: ${board}`);
  await c.shot('crews-board', { clip: 'page' });
  await c.player.hold('KeyS', 700);
  await c.waitFor(async () => (await c.player.panel('run:crewsBoard')) === null, { message: 'the board stayed open' });
});
