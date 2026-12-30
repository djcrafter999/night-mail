import { type CaptureContext, capture } from '@flagstone-engine/cli';
import { Position, Sprite } from '@flagstone-engine/sim';
import { barPost, BRANCHES, bridgeLamps, PATH, type Point, tollBar } from '../../map-scripts/post_road.ts';
import { beside } from '../crew_plan.ts';
import { joinParty } from './party.ts';

type Bot = Awaited<ReturnType<CaptureContext['bot']>>;
const ROAD = 'night-mail:post_road';
const { from: FORK, path: LOW_ROAD } = BRANCHES.low_road;

/** The road tile at each place of the road No Moon's coach takes, as far as the Low Road's end. */
const TILE_AT = new Map([
  ...PATH.slice(0, FORK).map((at, n) => [at.join(','), n] as const),
  ...LOW_ROAD.map((at, i) => [at.join(','), FORK + i] as const),
]);

/**
 * No Moon at its own pace, in one take of about 5 minutes: Mossford Water lit just before the coach,
 * the bar at Hobb's Fork swung in front of it, and the Low Road's bridge, where the lamps were lit too
 * early and go out. Its lamps, bar, washout and pace are the night's own. An admin opens the toll bars,
 * takes branches and sheep off the road and carries the players from place to place.
 * Nobody here has opened the night, so set `card: 'night-mail:night_4'` for the run module in flagstone.config.ts while it films:
 *   npx flagstone capture tests/captures/late-moments.ts --size 640x448 --timeout-ms 420000
 */
export const lateMoments = capture(async (c) => {
  const me = c.player.name;
  const mate = await c.bot('mate');
  await joinParty(c, mate);
  const scout = await c.bot('scout');
  await mate.intent('parties:invite', { name: 'scout' });
  c.expect((await scout.intent('parties:answer', { entity: mate.self().id, accept: true })).ok, 'the scout could not join');
  const place = (name: string, [x, y]: Point) => c.admin(`teleport ${name} ${x} ${y} 0 ${ROAD}`);
  const go = async (to: Point) => {
    await place(me, to);
    await c.waitFor(async () => (await c.player.attribute('self')) === to.join(','), { message: `${me} is not at ${to}` });
  };
  /** Where the lead horses are, while a bot is near enough to see them. */
  const coachTile = (bot: Bot): number => {
    const at = bot.entities().find((e) => e.get(Sprite)?.spriteId === 'night-mail:coach_leaders')?.get(Position);
    return at === undefined ? -1 : (TILE_AT.get(`${at.x},${at.y}`) ?? -1);
  };
  const coachAt = (bot: Bot, tile: number) =>
    c.waitFor(() => coachTile(bot) >= tile, { timeoutMs: 180_000, message: `the coach never came to road tile ${tile}` });
  const both = async (holdMs: number, what: string) => {
    const hold = c.player.hold('KeyE', holdMs);
    await c.wait(300);
    c.expect((await mate.intent('roadworks:action', {})).ok, `the mate could not hold ${what}`);
    await hold;
  };

  const mossford = bridgeLamps('mossford').lamps;
  await place(me, [mossford[0][0], mossford[0][1] + 1]);
  await place('mate', [mossford[1][0], mossford[1][1] - 1]);
  await place('scout', beside(500));
  await c.waitFor(() => mate.mapId() === ROAD && scout.mapId() === ROAD);
  for (const bar of ['hartle_bar', 'nettle_bar'] as const) {
    const [x, y] = tollBar(bar).gate;
    await c.admin(`roadworks:clear ${me} ${x - 1},${y} ${x},${y} ${x + 1},${y}`);
  }
  await c.admin(`coach:road ${me} 280`);
  await c.wait(500);
  await c.admin(`roadworks:branches ${me} clear`);
  await c.admin(`roadworks:sheep ${me} 0`);

  // Mossford Water, lit with the horses 25 tiles off.
  await coachAt(mate, 535);
  c.record({ fps: 8 });
  await both(2400, 'the far lamp at Mossford');
  await coachAt(mate, 561);
  await c.shot('m4-bridge');
  await c.wait(2500);
  await c.stop('m4-bridge');
  console.log('Mossford Water crossed');

  // The Low Road's bridge, lit too early: a lamp burns 60 seconds, which is 214 tiles.
  const low = bridgeLamps('low_road').lamps;
  await go([low[0][0], low[0][1] + 1]);
  await place('mate', [low[1][0], low[1][1] - 1]);
  await place('scout', beside(745));
  await coachAt(scout, 728);
  await both(2400, "the far lamp at the Low Road's bridge");
  console.log(`The Low Road's bridge is lit with the coach at ${coachTile(scout)}`);

  // Hobb's Fork, set for the washed-out High Road until the last moment.
  const [postX, postY] = barPost('hobbs');
  await go([postX, postY + 2]);
  await place('mate', [postX - 1, postY - 1]);
  await place('scout', beside(835));
  await c.shot('m4-strip', { clip: 'page' });
  await coachAt(scout, 836);
  c.record({ fps: 8 });
  await c.player.walkTo(postX, postY + 1);
  await both(1700, "the bar at Hobb's Fork");
  await coachAt(mate, FORK + 1);
  await c.shot('m4-fork');
  await coachAt(mate, FORK + 7);
  await c.stop('m4-fork');
  console.log('The coach took the Low Road');

  // Back at the bridge as its lamps gutter.
  await place('mate', [low[1][0], low[1][1] - 1]);
  await go([low[0][0], low[0][1] + 1]);
  await coachAt(mate, 932);
  c.record({ fps: 8 });
  await coachAt(mate, 959);
  await c.wait(1200);
  await c.shot('m4-dark-bridge');
  await c.wait(1800);
  await c.stop('m4-dark-bridge');
  await c.waitFor(async () => ((await c.player.panel('run:result')) ?? '').includes('Low Road Bridge'), { message: 'the coach was not stopped at the bridge' });
  await c.shot('m4-stopped', { clip: 'page' });
});
