import { type CaptureContext, capture } from '@flagstone-engine/cli';
import type { Point } from '../../map-scripts/post_road.ts';
import { YARD_GATE, YARD_PLACES } from '../../map-scripts/yard.ts';
import { along, PERFECT_NIGHT_1, type Runner } from '../crew_plan.ts';
import { joinParty } from './party.ts';
import { botRunner, coachClock, playerRunner } from './runners.ts';

type Bot = Awaited<ReturnType<CaptureContext['bot']>>;

const ROAD = 'night-mail:post_road';
type Plan = (r: Runner) => Promise<void>;
const [FIRST, SECOND, THIRD] = PERFECT_NIGHT_1 as readonly [Plan, Plan, Plan];

/**
 * A crew of three plays all of night 1, the way `tests/perfect_run.test.ts`
 * does: from the yard and its night board, over the whole road, to the quay,
 * the result and the yard again. No admin command helps them. The browser's
 * player takes Hartle Bar, Mossford, the branches at 1,070 and 1,900, Hobb's End
 * and Quay Bar, then runs on to the quay to see the coach in; two bots take the rest.
 * It takes about 14 minutes. The small window keeps the GIFs smooth on a
 * machine without a graphics card:
 *   npx flagstone capture tests/captures/whole-night.ts --as alice --size 640x448 --timeout-ms 1200000
 */
export const wholeNight = capture(async (c) => {
  const bob = await c.bot('bob');
  await joinParty(c, bob);
  // The page for new characters is read and closed.
  await c.player.press('Tab');
  await c.player.press('Enter');
  await c.waitFor(async () => (await c.player.panel('run:help')) === null, { message: 'the page stayed open' });
  // Out of the next one's way.
  await bob.moveTo(38, 18);
  const carol = await c.bot('carol');
  await bob.intent('parties:invite', { name: 'carol' });
  c.expect((await carol.intent('parties:answer', { entity: bob.self().id, accept: true })).ok, 'carol could not join');
  await carol.moveTo(38, 20);

  c.record({ fps: 8 });
  const [boardX, boardY] = YARD_PLACES.nightBoard;
  await c.player.walkTo(boardX, boardY + 1);
  await c.wait(600);
  await c.shot('m2-yard');
  await c.player.press('KeyE');
  await c.waitFor(async () => ((await c.player.panel('run:nightBoard')) ?? '').includes('A Fine Night'), { message: 'the board did not open' });
  await c.wait(1500);
  await c.shot('m2-night-board', { clip: 'page' });
  await c.stop('m2-yard');

  const out = async (bot: Bot, [x, y]: Point) => {
    await bot.moveTo(x, y);
    await bot.waitFor(() => bot.mapId() === ROAD);
  };
  // Stepping away closes the board.
  await c.player.hold('KeyS', 700);
  await c.waitFor(async () => (await c.player.panel('run:nightBoard')) === null, { message: 'the board stayed open' });
  await c.player.walkTo(30, 16);
  await c.player.walkTo(38, 19);
  await Promise.all([out(bob, YARD_GATE[0] as Point), out(carol, YARD_GATE[2] as Point), c.player.hold('KeyD', 1200)]);
  await c.waitFor(async () => /\d/.test((await c.player.panel('run:start')) ?? ''), { message: 'no count showed' });
  await c.wait(1500);
  await c.shot('m2-start');
  await c.waitFor(() => bob.events().some((e) => e.name === 'run:coachLeaves'), { timeoutMs: 60_000, message: 'the coach did not leave' });

  const coachAt = coachClock(c, bob, carol);
  const toQuay = async (r: Runner) => {
    await FIRST(r);
    await c.wait(500);
    await c.shot('m2-quay-bar');
    await r.walk(along(2321, 2392, 1));
    await r.coachAt(2378);
    c.record({ fps: 8 });
  };
  await Promise.all([toQuay(playerRunner(c, coachAt)), SECOND(botRunner(c, bob, coachAt)), THIRD(botRunner(c, carol, coachAt))]);

  await c.waitFor(async () => (await c.player.panel('run:result')) !== null, { timeoutMs: 60_000, message: 'no result showed' });
  await c.wait(1500);
  await c.shot('m2-result', { clip: 'page' });
  const result = (await c.player.panel('run:result')) ?? '';
  await c.stop('m2-quay');
  c.expect(result.includes('reached the quay') && result.includes('170') && /gold/i.test(result), `the result reads: ${result}`);

  await c.waitFor(() => bob.mapId() === 'night-mail:yard', { timeoutMs: 40_000, message: 'the crew was not sent home' });
  await c.wait(2000);
  await c.shot('m2-home');
  await c.player.walkTo(boardX, boardY + 1);
  await c.wait(500);
  await c.player.press('KeyE');
  await c.waitFor(async () => /gold/i.test((await c.player.panel('run:nightBoard')) ?? ''), { message: 'the board shows no gold lamp' });
  await c.wait(500);
  await c.shot('m2-board-gold', { clip: 'page' });
});
