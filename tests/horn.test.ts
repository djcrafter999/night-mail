import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createAudio } from '@flagstone-engine/audio/client';
import { PlaySound, placeSound } from '@flagstone-engine/audio/shared';
import { headlessClient } from '@flagstone-engine/client';
import type { EntityId } from '@flagstone-engine/schema';
import { type FloorPoint, type MapInstance, Position } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect, test } from 'vitest';
import { PATH, type Point, tollBar } from '../map-scripts/post_road.ts';
import { hornPoint, SOUND_RANGE } from '../modules/coach/horn.ts';
import { behindStart } from '../modules/coach/path.ts';
import type {} from '../modules/coach/shared.ts';
import type {} from '../modules/roadworks/shared.ts';
import type {} from '../modules/run/shared.ts';
import { sharedRoad } from '../modules/shared/test_road.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const ROAD = 'night-mail:post_road';
/** 50 ms ticks. */
const SECOND = 20;
const EVERY = 8 * SECOND;
/** Ticks a road tile at night 1's 300 ms. */
const PACE = 6;
type Bot = Awaited<ReturnType<TestWorld['bot']>>;

const path: FloorPoint[] = PATH.map(([x, y]) => ({ x, y, floor: 0 }));
const [BODY_START] = behindStart(path);
const away = (a: FloorPoint, b: FloorPoint): number => Math.hypot(a.x - b.x, a.y - b.y);
/** A road tile about `distance` tiles from the coach's body at the start, as the crow flies. */
const roadTileAt = (distance: number): FloorPoint => {
  const tile = path.find((p) => Math.abs(away(p, BODY_START) - distance) < 0.5);
  if (tile === undefined) throw new Error(`No road tile is ${distance} tiles away.`);
  return tile;
};

/** The sounds the server sent a bot. */
const sounds = (bot: Bot) => bot.events().flatMap((e) => (e.name === PlaySound.name ? [PlaySound.schema.parse(e.data)] : []));
const calls = (bot: Bot): string[] => sounds(bot).map(({ id }) => id.replace('night-mail:horn_', ''));
const thumps = (bot: Bot): unknown[] => bot.events().flatMap((e) => (e.name === 'run:bagThump' ? [e.data] : []));

async function put(world: TestWorld, bot: Bot, { x, y }: FloorPoint): Promise<void> {
  expect(world.command(`teleport ${bot.name} ${x} ${y} 0 ${ROAD}`)).toMatchObject({ ok: true });
  await bot.waitFor(() => bot.mapId() === ROAD && bot.self().x === x && bot.self().y === y);
}

/** Alice near the start of a road with nothing on it, and a log of the calls she is sent. */
async function openRoad(world: TestWorld) {
  const alice = await world.bot('alice', { history: 40_000 });
  await put(world, alice, { ...(path[0] as FloorPoint), y: (path[0] as FloorPoint).y + 2 });
  const road = world.instance(ROAD) as MapInstance;
  const coach = world.server.modules.use('coach');
  const roadworks = world.server.modules.use('roadworks');
  for (const gate of roadworks.gates(road)) roadworks.clear(road, gate.tiles);
  for (const { entity } of roadworks.branches(road)) roadworks.clearBranch(road, entity);
  return {
    alice,
    road,
    coach,
    roadworks,
    /** Runs the coach until it stops, arrives or reaches a road tile. Gives each call with the ticks since the coach left. */
    logTo: async (roadTile: number, paceMs = 300, eachTick?: (leaders: number) => void) => {
      const log: { call: string; tick: number; tile: number }[] = [];
      coach.startOnRoad(road, paceMs);
      const left = road.tick + 1;
      for (;;) {
        await world.advance({ ticks: 1 });
        const { tile, state } = coach.status(road) ?? { tile: NaN, state: 'stopped' };
        for (const call of calls(alice).slice(log.length)) log.push({ call, tick: road.tick - left, tile });
        if (state !== 'moving' || tile >= roadTile) return log;
        eachTick?.(tile);
      }
    },
  };
}
type Log = Awaited<ReturnType<Awaited<ReturnType<typeof openRoad>>['logTo']>>;
const of = (log: Log, call: string) => log.filter((c) => c.call === call);
const closest = (log: Log): number => Math.min(...log.slice(1).map((c, i) => c.tick - (log[i] as Log[number]).tick));

test('R24: the horn fades evenly to silence at 160 tiles, from the side the coach is on', () => {
  const ear = { x: 300, y: 90, floor: 0 };
  for (const [dx, dy] of [[1, 0], [-1, 0], [0.6, 0.8], [-0.8, -0.6]] as const)
    for (const distance of [0, 5, 20, 80, 120, 150, 160]) {
      const point = hornPoint(ear, { x: ear.x + dx * distance, y: ear.y + dy * distance, floor: 0 }, 160);
      const heard = placeSound(point as FloorPoint, ear, SOUND_RANGE);
      expect(heard.gain, `${distance} tiles`).toBeCloseTo(1 - distance / 160, 6);
      expect(Math.sign(heard.pan)).toBe(distance === 0 ? 0 : Math.sign(dx));
    }
  expect(hornPoint(ear, { ...ear, x: ear.x + 161 }, 160)).toBeUndefined();
});

scenario('R24: a run has a plain call every 8 seconds, a gate call 60 tiles before each gate and a village call at each near sign', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { alice, coach, road, logTo } = await openRoad(world);
  const log = await logTo(Infinity, 300, (leaders) => {
    // She keeps up with the coach, on the grass, so that she hears it all.
    if (leaders % 80 !== 40 || leaders + 40 >= path.length) return;
    const { x, y } = path[leaders + 40] as FloorPoint;
    const beside = road.findFreeTile({ x: x + 3, y: y + 3, floor: 0 });
    if (beside === null || alice.self().x === beside.x) return;
    expect(world.command(`teleport alice ${beside.x} ${beside.y} 0 ${ROAD}`)).toMatchObject({ ok: true });
  });
  expect(coach.status(road)).toMatchObject({ tile: 2400, state: 'arrived' });
  expect(of(log, 'gate').map((c) => c.tile)).toEqual([90, 590, 1140, 1640, 2260]);
  expect(of(log, 'village').map((c) => c.tile)).toEqual([300, 700, 1100, 1500, 1800, 2200]);
  // At 300 ms a tile no other call comes within a second of a plain one, so none is left out.
  expect(of(log, 'plain').map((c) => c.tick)).toEqual(Array.from({ length: (2400 * PACE) / EVERY }, (_, i) => i * EVERY));
  expect(of(log, 'alarm')).toEqual([]);
  expect(closest(log)).toBeGreaterThanOrEqual(SECOND);
});

scenario('R24: a plain call is left out when another call falls within a second of it', async (t) => {
  for (const [block, expected] of [
    // The third plain call is due as the leaders reach tile 80. The alarm sounds 12 tiles before the block.
    [90, ['plain', 'plain', 'plain', 'alarm']], // from tile 78: 0.6 s before
    [92, ['plain', 'plain', 'plain', 'alarm']], // the same tick
    [95, ['plain', 'plain', 'plain', 'alarm']], // 0.9 s after
    [96, ['plain', 'plain', 'plain', 'plain', 'alarm']], // 1.2 s after
  ] as const) {
    const world = await sharedRoad(t.startGame(game));
    const { roadworks, road, logTo } = await openRoad(world);
    roadworks.block(road, [path[block] as FloorPoint]);
    const log = await logTo(block - 8);
    expect(log.map((c) => c.call), `a block at ${block}`).toEqual(expected);
    expect(closest(log)).toBeGreaterThanOrEqual(SECOND);
  }
});

scenario('R5, R24: the alarm sounds every 2 seconds for a block, and a gate call waits its turn', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { roadworks, road, logTo } = await openRoad(world);
  roadworks.block(road, [path[100] as FloorPoint]);
  const log = await logTo(Infinity);
  const alarm = 88 * PACE;
  // The gate call is due on tile 90, 0.6 seconds after the first alarm.
  expect(log.slice(-3).map(({ call, tick }) => [call, tick])).toEqual([
    ['alarm', alarm],
    ['gate', alarm + SECOND],
    ['alarm', alarm + 2 * SECOND],
  ]);
});

scenario('R24: a block nobody could foresee sounds the alarm a second after the call before it', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { alice, roadworks, road, logTo } = await openRoad(world);
  const [x, y] = PATH[34] as Point;
  // The leaders are on tile 26 when a block drops close ahead, right after the second plain call.
  const log = await logTo(Infinity, 300, () => {
    if (calls(alice).length === 2 && !road.grid.blocksMove(x, y)) roadworks.block(road, [{ x, y, floor: 0 }]);
  });
  expect(log.slice(1, 3).map(({ call, tick }) => [call, tick])).toEqual([
    ['plain', EVERY],
    ['alarm', EVERY + SECOND],
  ]);
});

scenario('R24: a player 150 tiles from the coach hears it, and one 170 tiles away does not', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const [near, far] = [await world.bot('near'), await world.bot('far')];
  await put(world, near, roadTileAt(150));
  await put(world, far, roadTileAt(170));
  world.server.modules.use('coach').startOnRoad(world.instance(ROAD) as MapInstance, 300);
  await world.advance({ ticks: 3 });
  expect(calls(near)).toEqual(['plain']);
  expect(calls(far)).toEqual([]);
  // What her browser makes of it: faint, and from the coach's side.
  const at = sounds(near)[0]?.at as FloorPoint;
  const { gain, pan } = placeSound(at, roadTileAt(150), SOUND_RANGE);
  expect(gain).toBeCloseTo(1 - away(roadTileAt(150), BODY_START) / 160, 3);
  expect(Math.sign(pan)).toBe(Math.sign(BODY_START.x - roadTileAt(150).x));
});

scenario('R24: with two copies of the road running, nobody hears the coach of the other copy', async (t) => {
  const world = await t.startGame(game);
  const coach = world.server.modules.use('coach');
  const [alice, bob] = [await world.bot('alice'), await world.bot('bob')];
  for (const bot of [alice, bob]) await put(world, bot, { ...(path[0] as FloorPoint), y: (path[0] as FloorPoint).y + 2 });
  const [hers, his] = [alice, bob].map((bot) => world.server.world.instanceOf(bot.self().id as EntityId) as MapInstance) as [MapInstance, MapInstance];
  expect(hers).not.toBe(his);
  coach.startOnRoad(hers, 300);
  await world.advance({ seconds: 4 });
  expect([calls(alice), calls(bob)]).toEqual([['plain'], []]);
  coach.startOnRoad(his, 300);
  await world.advance({ seconds: 6 });
  expect([calls(alice), calls(bob)]).toEqual([['plain', 'plain'], ['plain']]);
});

/** The sound files a player's browser plays for the events a bot was sent, standing where the bot stands. */
function played(bot: Bot): string[] {
  const files: string[] = [];
  const names = ['gate_bell', 'gate_creak', 'branch_drag', 'bag_thump'];
  const read = (name: string) => JSON.parse(readFileSync(`${game}/content/sounds/${name}.json`, 'utf8')) as { file: string };
  const voice = { setGain() {}, stop() {}, ended: true };
  const audio = createAudio(() => ({
    unlocked: true,
    unlock() {},
    play: (file) => {
      files.push(file);
      return voice;
    },
    setVolume() {},
    preload() {},
  }));
  const sounds = Object.fromEntries(names.map((name) => [`night-mail:${name}`, read(name)]));
  const client = headlessClient({ content: { tickRate: 20, content: { sounds } } as never, modules: [[audio, {}]] });
  const { x, y } = bot.self();
  client.receive({
    t: 'enter',
    mapId: ROAD,
    instance: ROAD,
    self: 1,
    tick: 1,
    map: { width: 640, height: 192, tileSize: 32, floors: [0], tilesets: [], layers: [], properties: {} },
    entities: [{ id: 1, c: { [Position.id]: { x, y, floor: 0, facing: 'south' } } }],
    chunkRefs: [],
  });
  for (const { name, data } of bot.events()) client.receive({ t: 'event', name, data });
  return files;
}

scenario('the lodge bell and the toll gate are heard', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const alice = await world.bot('alice');
  const [x, y] = tollBar('hartle_bar').bell;
  await put(world, alice, { x: x - 1, y, floor: 0 });
  expect(await alice.intent('roadworks:action', {})).toEqual({ ok: true });
  await world.advance({ seconds: 1 });
  expect(played(alice)).toEqual(['gate_bell.ogg']);
  await world.advance({ seconds: 8 });
  expect(played(alice)).toEqual(['gate_bell.ogg', 'gate_creak.ogg']);
});

scenario('R14: a branch is heard once as it is dragged clear, and not before', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const alice = await world.bot('alice');
  const roadworks = world.server.modules.use('roadworks');
  const road = world.instance(ROAD) as MapInstance;
  roadworks.dropBranches(road);
  const [middle] = roadworks.branches(road).map((b) => b.tiles[1]);
  if (middle === undefined) throw new Error('There is no branch.');
  await put(world, alice, { ...middle, x: middle.x - 1 });
  expect(await alice.intent('roadworks:action', {})).toEqual({ ok: true });
  await world.advance({ seconds: 3.5 });
  expect(played(alice)).toEqual([]);
  await world.advance({ seconds: 1 });
  expect(played(alice)).toEqual(['branch_drag.ogg']);
});

scenario('a bag thumps once when it is dropped, thrown, caught, swapped, delivered or flung', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { alice, road, coach } = await openRoad(world);
  const { inventory, run } = { inventory: world.server.modules.use('inventory'), run: world.server.modules.use('run') };
  const id = alice.self().id as EntityId;
  const count = async (): Promise<number> => {
    await world.advance({ ticks: 2 });
    return thumps(alice).length;
  };
  expect(inventory.give(id, 'night-mail:bag_up')).toBe(0);
  expect(await count()).toBe(0);
  expect(await alice.intent('inventory:drop', { bag: 0 })).toEqual({ ok: true });
  expect(await count()).toBe(1);
  const { x, y } = alice.self();
  expect(thumps(alice)[0]).toEqual({ at: { x, y, floor: 0 } });
  expect(played(alice)).toEqual(['bag_thump.ogg']);

  coach.startOnRoad(road, 50);
  const bodyAt = async (n: number): Promise<void> => {
    while ((coach.status(road)?.tile ?? 0) - 2 < n) await world.advance({ ticks: 1 });
  };
  /** Puts alice beside road tile n before the coach comes, and acts as its body goes by. */
  const actAt = async (n: number): Promise<void> => {
    const [tx, ty] = PATH[n] as Point;
    await put(world, alice, { x: tx, y: ty + 1, floor: 0 });
    await bodyAt(n);
    expect(await alice.intent('roadworks:action', {})).toEqual({ ok: true });
  };
  await actAt(310); // Mossford's bag, caught with empty hands
  expect(await count()).toBe(2);
  expect(run.deliver(id, 'mossford')).toBe('delivered');
  expect(await count()).toBe(3);
  expect(inventory.give(id, 'night-mail:bag_up')).toBe(0);
  await actAt(710); // a clean swap in Nettlecombe
  expect(await count()).toBe(4);
  // Nobody takes the bag for Hobb's End.
  await bodyAt(1165);
  expect(await count()).toBe(5);
});
