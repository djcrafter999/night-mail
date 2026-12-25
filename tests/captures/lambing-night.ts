import { capture } from '@flagstone-engine/cli';
import { PATH, type Point } from '../../map-scripts/post_road.ts';
import { joinParty } from './party.ts';

/**
 * Lambing Night on the night board, Ned Farthing's tips in the yard, and the
 * villagers of Mossford as the coach comes by. An admin's coach on night 1's road:
 *   npx flagstone capture tests/captures/lambing-night.ts
 */
export const lambingNight = capture(async (c) => {
  const me = c.player.name;
  const go = async ([x, y]: Point, map = 'post_road', who = me): Promise<void> => {
    await c.admin(`teleport ${who} ${x} ${y} 0 night-mail:${map}`);
  };
  const mate = await c.bot('mate');
  await go([24, 11], 'yard');
  await c.waitFor(async () => (await c.player.attribute('self')) === '24,11');
  await c.wait(500);
  await c.player.press('KeyE');
  await c.waitFor(async () => ((await c.player.panel('run:nightBoard')) ?? '').includes('Lambing Night'), { message: 'the board has no Lambing Night' });
  await c.wait(500);
  await c.shot('issue-38-board', { clip: 'page' });
  // By the brazier. Walking away closes the board.
  await go([19, 23], 'yard');
  const heard = (): string[] => mate.events().flatMap((e) => (e.name === 'calls:barked' ? [(e.data as { occasion: string }).occasion] : []));
  await go([20, 22], 'yard', 'mate');
  await c.waitFor(() => heard().includes('tip_1_gates'), { timeoutMs: 30_000, message: 'Ned said nothing' });
  await c.wait(400);
  await c.shot('issue-38-tip', { clip: 'page' });
  await c.waitFor(() => heard().includes('jeer'), { timeoutMs: 40_000, message: 'nobody jeered' });
  await c.wait(400);
  await c.shot('issue-38-jeer', { clip: 'page' });
  c.expect(!heard().some((o) => o.startsWith('tip_2')), 'a character with only night 1 open heard of night 2');

  await joinParty(c, mate);
  const [x, y] = PATH[317] as Point;
  await go([x, y + 2]);
  await go([x + 2, y + 2], 'post_road', 'mate');
  await c.waitFor(() => mate.mapId() === 'night-mail:post_road');
  const [gateX, gateY] = PATH[150] as Point;
  await c.admin(`roadworks:clear ${me} ${gateX - 1},${gateY} ${gateX},${gateY} ${gateX + 1},${gateY}`);
  await c.admin(`coach:road ${me} 200`);
  await c.waitFor(() => heard().includes('coach_passing'), { timeoutMs: 100_000, message: 'nobody cheered' });
  await c.wait(500);
  await c.shot('issue-38-cheer');
});
