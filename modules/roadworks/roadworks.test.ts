import { fileURLToPath } from 'node:url';
import type { EntityId, MapId } from '@flagstone-engine/schema';
import { type MapInstance, Position } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { COUNTRYSIDE } from '../../map-scripts/tiles/countryside.ts';
import { ROAD_FEATURES } from '../../map-scripts/tiles/road_features.ts';
import type {} from './shared.ts';

const game = fileURLToPath(new URL('../..', import.meta.url));
const PRIVATE = 'night-mail:test_private';
/** Tile IDs on the test maps: those of the countryside tileset from 1, then those of the road features. */
const LANE = 1 + COUNTRYSIDE.lane[0];
const BLOCK = 1 + COUNTRYSIDE.planksEast + 1 + ROAD_FEATURES.block;
type Bot = Awaited<ReturnType<TestWorld['bot']>>;

/** A tile on the road, with free grass beside it. */
const GATE = { x: 12, y: 5, floor: 0 };
const ACROSS = Array.from({ length: 22 }, (_, i) => ({ x: 12, y: i + 1, floor: 0 }));

async function party(world: TestWorld, ...names: [string, ...string[]]): Promise<Bot[]> {
  const bots = await world.bots(...names);
  const parties = world.server.modules.use('parties');
  const [leader, ...rest] = bots.map((b) => b.self().id as EntityId) as [EntityId, ...EntityId[]];
  for (const id of rest) {
    parties.invite(leader, id);
    expect(parties.answer(id, leader, true)).toEqual({ ok: true });
  }
  return bots;
}

/** Takes a bot into its party's copy of the private test map, near (x, y). */
async function enter(world: TestWorld, bot: Bot, x: number, y: number): Promise<MapInstance> {
  expect(world.command(`teleport ${bot.name} ${x} ${y} 0 ${PRIVATE}`)).toMatchObject({ ok: true });
  await bot.waitFor(() => bot.mapId() === PRIVATE && bot.mirror.tileAt(x, y) > 0);
  return copyOf(world, bot);
}
const copyOf = (world: TestWorld, bot: Bot): MapInstance =>
  world.server.world.instanceOf(bot.self().id as EntityId) as MapInstance;

/** Walks to (x, y) and returns every tile the bot stood on, as `x,y`. */
async function walk(world: TestWorld, bot: Bot, x: number, y: number): Promise<string[]> {
  const seen: string[] = [];
  let done = false;
  const arrived = bot.moveTo(x, y).then((r) => {
    done = true;
    return r;
  });
  while (!done) {
    await world.nextTick();
    const at = `${bot.self().x},${bot.self().y}`;
    if (seen.at(-1) !== at) seen.push(at);
  }
  expect(await arrived).toEqual({ ok: true });
  return seen;
}

scenario('roadworks: a tile blocked for one party is open for another, and for everyone else', async (t) => {
  const world = await t.startGame(game);
  const roadworks = world.server.modules.use('roadworks');
  const [ann, abe] = (await party(world, 'ann', 'abe')) as [Bot, Bot];
  const [bea, ben] = (await party(world, 'bea', 'ben')) as [Bot, Bot];
  const copyA = await enter(world, ann, 11, 5);
  expect(await enter(world, abe, 11, 6)).toBe(copyA);
  const copyB = await enter(world, bea, 11, 5);
  expect(await enter(world, ben, 11, 6)).toBe(copyB);
  expect(copyB).not.toBe(copyA);

  roadworks.block(copyA, [GATE]);
  await world.advance({ ticks: 1 });
  // Seen by that crew on the next tick, and by nobody else.
  expect([ann, abe, bea, ben].map((b) => b.mirror.tileAt(12, 5))).toEqual([BLOCK, BLOCK, LANE, LANE]);
  expect(await ann.step('east')).toEqual({ ok: false, code: 'blocked' });
  expect(await bea.step('east')).toEqual({ ok: true });
  expect(world.server.world.instance(PRIVATE as MapId)?.grid.blocksMove(12, 5)).toBe(false);

  // Cleared: ann walks through, and someone who joins the copy later sees the road as it is.
  roadworks.clear(copyA, [GATE]);
  await world.advance({ ticks: 1 });
  expect(ann.mirror.tileAt(12, 5)).toBe(LANE);
  expect(await ann.step('east')).toEqual({ ok: true });
});

scenario('roadworks: someone who enters the copy later finds the tile blocked', async (t) => {
  const world = await t.startGame(game);
  const [ann, abe] = (await party(world, 'ann', 'abe')) as [Bot, Bot];
  const copy = await enter(world, ann, 11, 5);
  world.server.modules.use('roadworks').block(copy, [GATE]);
  await world.advance({ ticks: 5 });
  expect(await enter(world, abe, 11, 6)).toBe(copy);
  expect(abe.mirror.tileAt(12, 5)).toBe(BLOCK);
  expect(await abe.step('east')).toEqual({ ok: true });
  expect(await abe.step('north')).toEqual({ ok: false, code: 'blocked' });
});

scenario('roadworks: a path goes round a blocked tile, and through it once cleared', async (t) => {
  const world = await t.startGame(game);
  const roadworks = world.server.modules.use('roadworks');
  const ann = await world.bot('ann');
  const copy = await enter(world, ann, 6, 5);
  roadworks.block(copy, [GATE]);
  const round = await walk(world, ann, 18, 5);
  expect(round).not.toContain('12,5');
  expect(round.some((p) => p === '12,4' || p === '12,6')).toBe(true);
  roadworks.clear(copy, [GATE]);
  expect(await walk(world, ann, 6, 5)).toContain('12,5');
});

scenario('roadworks: no path leads past a road blocked right across', async (t) => {
  const world = await t.startGame(game);
  const ann = await world.bot('ann');
  const copy = await enter(world, ann, 6, 5);
  world.server.modules.use('roadworks').block(copy, ACROSS);
  expect(await ann.moveTo(18, 5)).toEqual({ ok: false, code: 'no_path' });
});

scenario('roadworks: a walker whose way is blocked stops in front of the tile', async (t) => {
  const world = await t.startGame(game);
  const ann = await world.bot('ann');
  const copy = await enter(world, ann, 6, 5);
  expect(await ann.intent('core:moveTo', { x: 18, y: 5, floor: 0 })).toEqual({ ok: true });
  await world.advance({ ticks: 8 });
  world.server.modules.use('roadworks').block(copy, [GATE]);
  await world.advance({ seconds: 5 });
  expect(ann.self().get(Position)).toMatchObject({ x: 11, y: 5 });
});

scenario('roadworks: a player on a tile that gets blocked is put on a free tile beside it', async (t) => {
  const world = await t.startGame(game);
  const ann = await world.bot('ann');
  const copy = await enter(world, ann, 12, 5);
  world.server.modules.use('roadworks').block(copy, [GATE]);
  await world.advance({ ticks: 2 });
  expect(ann.self().get(Position)).toMatchObject({ x: 12, y: 4 });
  expect(await ann.step('north')).toEqual({ ok: true });
});

scenario('roadworks: a new copy of the map starts with nothing blocked', async (t) => {
  const world = await t.startGame(game);
  const ann = await world.bot('ann');
  const copy = await enter(world, ann, 11, 5);
  world.server.modules.use('roadworks').block(copy, [GATE]);
  world.command('teleport ann 3 5 0 night-mail:test');
  // Copies are kept for 60 seconds after the last player leaves.
  await world.advance({ seconds: 63 });
  const again = await enter(world, ann, 11, 5);
  expect(again).not.toBe(copy);
  expect(ann.mirror.tileAt(12, 5)).toBe(LANE);
});
