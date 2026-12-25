import { type CaptureContext, capture } from '@flagstone-engine/cli';
import { Position, Sprite } from '@flagstone-engine/sim';
import { office, PATH, type Point, tollBar } from '../../map-scripts/post_road.ts';
import { beside } from '../crew_plan.ts';
import { joinParty } from './party.ts';

type Bot = Awaited<ReturnType<CaptureContext['bot']>>;

const ROAD = 'night-mail:post_road';
const PACE_MS = 50;

/**
 * The result of a run that reaches the quay and earns a tin lamp. A coach six
 * times as fast as night 1's, so that it takes two minutes, with bots who are
 * given their bags and moved from place to place:
 *   npx flagstone capture tests/captures/run-quay.ts
 */
export const runQuay = capture(async (c) => {
  const me = c.player.name;
  const put = async (bot: Bot, [x, y]: Point): Promise<void> => {
    await c.admin(`teleport ${bot.name} ${x} ${y} 0 ${ROAD}`);
    await c.waitFor(() => bot.mapId() === ROAD && bot.self().x === x && bot.self().y === y, { message: `${bot.name} is not at ${x},${y}` });
  };
  const give = (bot: Bot, item: string) => c.admin(`inventory:give ${bot.name} night-mail:${item}`);

  const west = await c.bot('west');
  await joinParty(c, west);
  // A bot that stands idle in the yard is in the next one's way.
  await put(west, beside(140));
  const partner = async (name: string, at: number): Promise<Bot> => {
    const bot = await c.bot(name);
    await west.intent('parties:invite', { name });
    await bot.intent('parties:answer', { entity: west.self().id, accept: true });
    await put(bot, beside(at));
    return bot;
  };
  const east = await partner('east', 640);
  const thrower = await partner('thrower', 300);
  const postman = await partner('postman', 320);
  const [quayX, quayY] = PATH[2395] as Point;
  await c.admin(`teleport ${me} ${quayX} ${quayY + 2} 0 ${ROAD}`);
  await c.waitFor(async () => (await c.player.attribute('self')) === `${quayX},${quayY + 2}`, { message: 'the player is not at the quay' });
  await c.admin(`roadworks:branches ${me} clear`);

  // Hartle Bar is 7 seconds from the start, so its bell is rung first.
  const [bellX, bellY] = tollBar('hartle_bar').bell;
  await put(west, [bellX - 1, bellY]);
  c.expect((await west.intent('roadworks:action', {})).ok, 'west could not ring at Hartle Bar');
  await c.wait(4000);

  await c.admin(`coach:road ${me} ${PACE_MS}`);
  const left = Date.now();
  /** Waits until the leaders are due on a road tile. */
  const due = (roadTile: number) => c.wait(Math.max(0, left + roadTile * PACE_MS - Date.now()));

  /** Rings a bar's bell 20 seconds before the coach is there: the gate opens after 8 and stays open for 45. */
  const ring = async (bot: Bot, bar: Parameters<typeof tollBar>[0], roadTile: number): Promise<void> => {
    const [x, y] = tollBar(bar).bell;
    await put(bot, [x - 1, y]);
    await due(roadTile - 400);
    const rung = await bot.intent('roadworks:action', {});
    c.expect(rung.ok, `${bot.name} could not ring at ${bar}: ${JSON.stringify(rung)}, at ${bot.self().x},${bot.self().y}`);
  };
  const throwAt = async (roadTile: number): Promise<void> => {
    await put(thrower, beside(roadTile));
    await give(thrower, 'bag_up');
    // The server may run behind the clock here, so the thrower waits until the coach is in sight.
    const [x, y] = PATH[roadTile] as Point;
    const away = (): number => {
      const at = thrower.entities().find((e) => e.get(Sprite)?.spriteId === 'night-mail:coach_body')?.get(Position);
      return at === undefined ? Infinity : Math.abs(at.x - x) + Math.abs(at.y - y);
    };
    await c.waitFor(() => away() <= 8, { timeoutMs: 90_000, message: `the coach never came to ${roadTile}` });
    // It is beside them for a fifth of a second, so they press on every tick without waiting for the answer.
    let thrown = false;
    for (let press = 0; press < 40 && !thrown; press++) {
      const answer = thrower.intent('roadworks:action', {});
      answer.then(({ ok }) => { thrown ||= ok; }).catch(() => undefined);
      await c.wait(50);
    }
    c.expect(thrown, `no throw at ${roadTile}`);
  };

  await Promise.all([
    (async () => {
      await ring(west, 'half_way_bar', 1200);
      await ring(west, 'quay_bar', 2320);
    })(),
    (async () => {
      await ring(east, 'nettle_bar', 650);
      await ring(east, 'crowle_bar', 1700);
    })(),
    (async () => {
      for (const roadTile of [450, 900, 1300]) await throwAt(roadTile);
    })(),
    (async () => {
      for (const village of ['mossford', 'nettlecombe', 'hobbs_end', 'crowle', 'thrush_hill', 'dunmere'] as const) {
        const { door, counter } = office(village);
        await put(postman, [door[0], (door[1] + counter[1]) / 2]);
        await give(postman, `bag_${village}`);
        await postman.moveTo(...door);
      }
    })(),
  ]);

  const body = () => west.entities().some((e) => e.get(Sprite)?.spriteId === 'night-mail:coach_body' && e.get(Position) !== undefined);
  await c.waitFor(body, { timeoutMs: 120_000, message: 'the coach never came to Quay Bar' });
  await c.waitFor(async () => (await c.player.panel('run:result')) !== null, { timeoutMs: 30_000, message: 'no result showed' });
  await c.wait(1500);
  await c.shot('run-result-quay');
  const text = (await c.player.panel('run:result')) ?? '';
  c.expect(text.includes('reached the quay') && text.includes('6 × 10') && text.includes('tin'), `the result reads: ${text}`);
});
