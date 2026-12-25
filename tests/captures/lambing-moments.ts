import { type CaptureContext, capture } from '@flagstone-engine/cli';
import { Position, Sprite } from '@flagstone-engine/sim';
import { KENNEL, office, PATH, type Point, sheepHome, tollBar } from '../../map-scripts/post_road.ts';
import { YARD_GATE, YARD_PLACES } from '../../map-scripts/yard.ts';
import { atBell, beside } from '../crew_plan.ts';
import { joinParty } from './party.ts';

type Bot = Awaited<ReturnType<CaptureContext['bot']>>;
const ROAD = 'night-mail:post_road';
const YARD = 'night-mail:yard';

/** Road tiles outside the villages for a throw each: more than the 60 percent of night 1's 12 bags that opens night 2. */
const THROWS = [110, 140, 170, 200, 230, 260, 410, 440, 470, 500];

/**
 * Lambing Night, picked at the board by a crew of three: a call on the route strip,
 * Biscuit taking a bag, a player bowled over in Mossford and the sheep on the
 * common. The night, its sheep, its dog and its coach are the real ones; an admin
 * only carries the player from place to place. The night 1 that opens it is staged.
 *   npx flagstone capture tests/captures/lambing-moments.ts --size 640x448 --timeout-ms 600000
 */
export const lambingMoments = capture(async (c) => {
  const me = c.player.name;
  const bob = await c.bot('bob');
  await joinParty(c, bob);
  await bob.moveTo(38, 18);
  const carol = await c.bot('carol');
  await bob.intent('parties:invite', { name: 'carol' });
  c.expect((await carol.intent('parties:answer', { entity: bob.self().id, accept: true })).ok, 'carol could not join');

  const place = (name: string, [x, y]: Point, map = ROAD) => c.admin(`teleport ${name} ${x} ${y} 0 ${map}`);
  const go = async (to: Point, map = ROAD) => {
    await place(me, to, map);
    await c.waitFor(async () => (await c.player.attribute('self')) === to.join(','), { message: `${me} is not at ${to}` });
  };
  const count = (bot: Bot, name: string) => bot.events().filter((e) => e.name === name).length;
  const holds = async () => (await c.admin(`inventory:show ${me}`)).includes('bag_');

  // Night 1, staged and fast, to open Lambing Night for all three.
  await go(beside(60, -1));
  await place('bob', beside(80));
  await place('carol', beside(60));
  await c.waitFor(() => bob.mapId() === ROAD && carol.mapId() === ROAD);
  await c.admin(`roadworks:branches ${me} clear`);
  for (const bar of ['hartle_bar', 'nettle_bar', 'half_way_bar', 'crowle_bar', 'quay_bar'] as const) {
    const [x, y] = tollBar(bar).gate;
    await c.admin(`roadworks:clear ${me} ${x - 1},${y} ${x},${y} ${x + 1},${y}`);
  }
  await c.admin(`coach:road ${me} 100`);
  await c.wait(300);
  // A third branch for a crew of three comes as the coach leaves.
  await c.admin(`roadworks:branches ${me} clear`);
  for (const [i, n] of THROWS.entries()) {
    await place('bob', beside(n));
    await c.admin('inventory:give bob night-mail:bag_up');
    const [x, y] = PATH[n] as Point;
    const near = () =>
      bob.entities().some((e) => {
        const body = e.get(Sprite)?.spriteId === 'night-mail:coach_body' ? e.get(Position) : undefined;
        return body !== undefined && Math.abs(body.x - x) + Math.abs(body.y - y) <= 1;
      });
    for (let waited = 0; !near() && waited < 40_000; waited += 20) await c.wait(20);
    const threw = await bob.intent('roadworks:action', {});
    c.expect(threw.ok, `throw ${i + 1} was refused: ${JSON.stringify(threw)}`);
    await c.waitFor(() => count(bob, 'run:bagAboard') === i + 1, { message: `throw ${i + 1} missed` });
  }
  await c.waitFor(() => count(bob, 'run:ended') === 1, { timeoutMs: 200_000, message: 'night 1 did not end' });
  await c.waitFor(() => bob.mapId() === YARD && carol.mapId() === YARD, { timeoutMs: 40_000, message: 'the crew was not sent home' });
  console.log('Night 1 is done.');

  // The leader picks the night, and all three go out by the gate.
  const [boardX, boardY] = YARD_PLACES.nightBoard;
  await place('bob', [boardX, boardY + 1], YARD);
  await go([boardX + 1, boardY + 1], YARD);
  await c.wait(500);
  const chosen = await bob.intent('run:chooseNight', { card: 'night-mail:night_2' });
  c.expect(chosen.ok, `the leader could not pick Lambing Night: ${JSON.stringify(chosen)}`);
  await c.player.press('KeyE');
  await c.waitFor(async () => ((await c.player.panel('run:nightBoard')) ?? '').includes('Lambing Night'), { message: 'the board did not open' });
  await c.wait(800);
  await c.shot('m3-night-board', { clip: 'page' });
  const [gateX, gateY] = YARD_GATE[1] as Point;
  await go([gateX - 4, gateY], YARD);
  const strikes = count(bob, 'run:clockStrikes');
  const out = async (bot: Bot, [x, y]: Point) => {
    await bot.moveTo(x, y);
    await bot.waitFor(() => bot.mapId() === ROAD);
  };
  await Promise.all([out(bob, YARD_GATE[0] as Point), out(carol, YARD_GATE[2] as Point), c.player.hold('KeyD', 1200)]);
  await c.waitFor(async () => /\d/.test((await c.player.panel('run:start')) ?? ''), { message: 'no count showed' });

  // Hartle Bar: calls on the strip, and the bell as the coach leaves.
  await go(atBell('hartle_bar'));
  await place('bob', beside(330));
  await place('carol', beside(730));
  await c.waitFor(() => count(bob, 'run:clockStrikes') > strikes, { timeoutMs: 40_000, message: 'the coach did not leave' });
  const left = Date.now();
  const time = (what: string) => console.log(`${what}: ${((Date.now() - left) / 1000).toFixed(1)} s after the coach`);
  c.record({ fps: 8 });
  await c.player.press('KeyE');
  await c.wait(500);
  await c.player.press('Digit1');
  await c.wait(1200);
  c.expect((await carol.intent('calls:call', { call: 'night-mail:call_help' })).ok, 'carol could not call');
  await c.wait(800);
  await c.shot('m3-calls', { clip: 'page' });
  await c.wait(6500);
  await c.player.press('Digit3');
  await c.wait(1500);
  await c.stop('m3-calls');
  time('Calls');

  // Hobb's End: the bag from the counter, and Biscuit on the lane.
  const hobbs = office('hobbs_end');
  await go([hobbs.counter[0], hobbs.counter[1] + 1]);
  await c.player.press('KeyE');
  await c.waitFor(holds, { message: "no bag at Hobb's End" });
  c.record({ fps: 8 });
  // Out by the door and down the lane, a few tiles at a time so that each is in view. Biscuit cuts it short.
  const lane = (async () => {
    for (let y = hobbs.counter[1] + 3; y <= KENNEL[1] + 5; y += 3) await c.player.walkTo(hobbs.door[0], y, { timeoutMs: 4000 });
  })().catch(() => undefined);
  await c.waitFor(async () => !(await holds()), { timeoutMs: 15_000, message: 'Biscuit never caught the player' });
  await c.wait(400);
  await c.shot('m3-dog');
  await lane;
  await c.wait(1500);
  await c.stop('m3-dog');
  time('Biscuit');

  // Mossford: out of the office with a bag, and into the road too late.
  const mossford = office('mossford');
  await go([mossford.counter[0], mossford.counter[1] + 1]);
  await c.player.press('KeyE');
  await c.waitFor(holds, { message: 'no bag at Mossford' });
  const spot = PATH[330] as Point;
  await go([spot[0], spot[1] - 2]);
  const leaders = () => bob.entities().find((e) => e.get(Sprite)?.spriteId === 'night-mail:coach_leaders')?.get(Position)?.x ?? -Infinity;
  await place('bob', [spot[0] + 5, spot[1] + 3]);
  await c.waitFor(() => spot[0] - leaders() <= 14, { timeoutMs: 100_000, message: 'the coach never came to Mossford' });
  c.record({ fps: 8 });
  await c.waitFor(() => spot[0] - leaders() <= 8, { message: 'the coach stopped short' });
  await c.player.walkTo(...spot);
  await c.waitFor(async () => (await c.player.attribute('self')) !== spot.join(','), { message: 'the player was not bowled over' });
  await c.wait(700);
  await c.shot('m3-bowled-over');
  await c.wait(2300);
  await c.stop('m3-bowled-over');
  time('Bowled over');

  // Mossford Common, with the coach on its way.
  const [homeX] = sheepHome('common');
  const roadY = (PATH[440] as Point)[1];
  await place('bob', [homeX + 8, roadY + 3]);
  await go([homeX, roadY + 2]);
  const shooed = () => count(bob, 'roadworks:sheepShooed');
  const stray = () => bob.entities().find((e) => e.name === 'Sheep' && Math.abs(e.y - roadY) <= 1 && Math.abs(e.x - homeX) <= 7);
  await c.shot('m3-crossing');
  c.record({ fps: 8 });
  for (let tries = 0; tries < 60 && shooed() < 1; tries++) {
    const at = stray();
    if (at !== undefined) await c.player.walkTo(at.x, at.y + 1, { timeoutMs: 3000 }).catch(() => undefined);
    await c.player.press('KeyE');
    await c.wait(150);
  }
  c.expect(shooed() >= 1, 'no sheep was shooed');
  await c.shot('m3-sheep');
  await c.wait(2500);
  await c.stop('m3-sheep');
  time('Sheep');
});
