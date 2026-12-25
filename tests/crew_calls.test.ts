import { fileURLToPath } from 'node:url';
import type { EntityId } from '@flagstone-engine/schema';
import type { MapInstance } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect, test } from 'vitest';
import { office, PATH, type Point, tollBar } from '../map-scripts/post_road.ts';
import { stripText } from '../modules/calls/barks.ts';
import { calls } from '../modules/calls/client.ts';
import { nearestPlace } from '../modules/calls/crew_calls.ts';
import { Called } from '../modules/calls/shared.ts';
import { rowsOf } from '../modules/calls/strip_view.ts';
import { coach } from '../modules/coach/client.ts';
import { roadworks } from '../modules/roadworks/client.ts';
import { run } from '../modules/run/client.ts';
import { browserOf } from '../modules/shared/test_client.ts';
import { copyOf, crewOf } from '../modules/shared/test_road.ts';
import { beside } from './crew_plan.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const ROAD = 'night-mail:post_road';
type Bot = Awaited<ReturnType<TestWorld['bot']>>;

async function put(world: TestWorld, bot: Bot, [x, y]: Point): Promise<void> {
  expect(world.command(`teleport ${bot.name} ${x} ${y} 0 ${ROAD}`)).toMatchObject({ ok: true });
  await bot.waitFor(() => bot.mapId() === ROAD && bot.self().x === x && bot.self().y === y);
}
const shout = (bot: Bot, call: string) => bot.intent('calls:call', { call: `night-mail:call_${call}` });
/** The last call a bot has heard. */
const heard = (bot: Bot) => bot.events().filter((e) => e.name === Called.name).map((e) => Called.schema.parse(e.data)).at(-1);

/** Wren beside Hartle Bar's bell and Robin far down the road, in one crew, and what each sees in their browser. */
async function twoOnTheRoad(world: TestWorld) {
  const [wren, robin] = (await crewOf(world, 'Wren', 'Robin')) as [Bot, Bot];
  const { bell } = tollBar('hartle_bar');
  await put(world, wren, [bell[0] - 1, bell[1]]);
  await put(world, robin, beside(2000));
  const seenBy = (bot: Bot) => {
    const { client, catchUp } = browserOf(world, bot, [coach, run, roadworks, calls].map((part) => [part, {}]));
    return () => {
      catchUp();
      const { strip, said } = client.use('calls');
      return { over: said().filter((s) => s.shout).map((s) => [s.entity, s.text]), strip: strip()?.calls ?? [] };
    };
  };
  const [wrens, robins] = [seenBy(wren), seenBy(robin)] as const;
  await world.advance({ ticks: 10 });
  return { wren, robin, wrens, robins, road: copyOf(world, wren) };
}
scenario('R25: a call shows over the caller for 4 seconds and on a crew mate\'s strip for 6, and the next is refused for 3', async (t) => {
  const world = await t.startGame(game);
  const { wren, wrens, robins } = await twoOnTheRoad(world);
  const id = wren.self().id;
  expect([...wrens().over, ...robins().strip]).toEqual([]);
  expect(await shout(wren, 'mine')).toEqual({ ok: true });
  const start = world.tick;
  const at = async (ms: number): Promise<void> => world.advance({ ticks: start + ms / 50 - world.tick });
  await world.advance({ ticks: 1 });
  expect(wrens().over).toEqual([[id, 'Mine!']]);
  // Robin is 1,850 road tiles away, and has it on the strip all the same.
  expect(robins().strip).toMatchObject([{ text: 'Hartle Bar: Wren', roadTile: 150 }]);

  expect(await shout(wren, 'coach')).toEqual({ ok: false, code: 'too_soon' });
  await at(2800);
  expect(await shout(wren, 'coach')).toEqual({ ok: false, code: 'too_soon' });
  await at(3900);
  expect(wrens().over).toEqual([[id, 'Mine!']]);
  await at(4100);
  expect(wrens().over).toEqual([]);
  await at(5900);
  expect(robins().strip).toHaveLength(1);
  await at(6100);
  expect(robins().strip).toEqual([]);
  expect(await shout(wren, 'coach')).toEqual({ ok: true });
});

scenario('R25: a call goes through once 3 seconds have passed, and one player does not hold up another', async (t) => {
  const world = await t.startGame(game);
  const { wren, robin, robins } = await twoOnTheRoad(world);
  expect(await shout(wren, 'mine')).toEqual({ ok: true });
  expect(await shout(robin, 'help')).toEqual({ ok: true });
  await world.advance({ seconds: 3 });
  expect(await shout(wren, 'clear')).toEqual({ ok: true });
  await world.advance({ ticks: 1 });
  expect(robins().strip.map((c) => c.text)).toEqual(['✓ Hartle Bar: Wren', 'Robin: Help here!']);
});

scenario('"Mine!" is about the nearest feature or village within 20 tiles, "Clear!" about the nearest feature', async (t) => {
  const world = await t.startGame(game);
  const { wren, road } = await twoOnTheRoad(world);
  const about = async (call: string, at: Point) => {
    await world.advance({ seconds: 3 });
    await put(world, wren, at);
    expect(await shout(wren, call)).toEqual({ ok: true });
    await world.advance({ ticks: 1 });
    const { place, roadTile } = heard(wren) ?? {};
    return [place, roadTile];
  };
  // The road runs straight south through Hartle Bar from road tile 116 to 162.
  const [x, y] = PATH[150] as Point;
  expect(await about('mine', [x, y - 20])).toEqual(['Hartle Bar', 150]);
  expect(await about('mine', [x, y - 21])).toEqual([undefined, 129]);
  expect(await about('clear', [x, y - 20])).toEqual(['Hartle Bar', 150]);
  // At Mossford's counter there is a village and no feature.
  const { counter, door } = office('mossford');
  const inside: Point = [door[0], (door[1] + counter[1]) / 2];
  expect(await about('mine', inside)).toEqual(['Mossford', 330]);
  expect(await about('clear', inside)).toEqual([undefined, 330]);

  // A branch, and the place where it lay once it has been dragged clear.
  expect(await about('mine', beside(475))).toEqual(['Branch', 480]);
  const lying = () => world.server.modules.use('roadworks').branches(road).some((b) => b.roadTile === 480);
  expect(lying()).toBe(true);
  await put(world, wren, beside(479));
  await wren.intent('roadworks:action', {});
  await world.advance({ seconds: 4.5 });
  expect(lying()).toBe(false);
  expect(await about('clear', beside(478))).toEqual(['Branch', 480]);

  // A sheep crossing, on a night that has sheep.
  expect((await about('mine', beside(435)))[0]).not.toBe('Mossford Common');
  world.server.modules.use('roadworks').putSheep(road, 1);
  expect(await about('mine', beside(435))).toEqual(['Mossford Common', 440]);
  expect(await about('clear', beside(435))).toEqual(['Mossford Common', 440]);
});

scenario('"Coach!" moves along the strip with the caller, and "Help here!" stays where it was called', async (t) => {
  const world = await t.startGame(game);
  const { wren, robin, robins } = await twoOnTheRoad(world);
  await put(world, wren, beside(20));
  await put(world, robin, beside(30));
  await world.advance({ ticks: 10 });
  expect(robins().strip).toEqual([]);
  expect(await shout(wren, 'coach')).toEqual({ ok: true });
  expect(await shout(robin, 'help')).toEqual({ ok: true });
  expect(await wren.moveTo(...beside(28))).toEqual({ ok: true });
  expect(await robin.moveTo(...beside(38))).toEqual({ ok: true });
  await world.advance({ ticks: 11 });
  expect(robins().strip).toMatchObject([
    { text: 'Wren: Coach!', roadTile: 28 },
    { text: 'Robin: Help here!', roadTile: 30 },
  ]);
});

scenario('nobody calls in the yard, a made-up call is refused, and another crew hears nothing', async (t) => {
  const world = await t.startGame(game);
  const { wren } = await twoOnTheRoad(world);
  const stranger = await world.bot('stranger');
  expect(await shout(stranger, 'mine')).toEqual({ ok: false, code: 'not_on_road' });
  expect(await shout(wren, 'names')).toEqual({ ok: false, code: 'no_such_call' });
  await put(world, stranger, beside(145));
  expect((copyOf(world, stranger) as MapInstance).key).not.toBe(copyOf(world, wren).key);
  expect(await shout(wren, 'bag')).toEqual({ ok: true });
  await world.advance({ ticks: 2 });
  expect(heard(wren)).toMatchObject({ entity: wren.self().id as EntityId, text: "Bag's coming!", follows: true });
  expect(heard(stranger)).toBeUndefined();
});

test('the nearest place wins, up to and including the reach', () => {
  const place = (name: string, ...tiles: [number, number][]) => ({ name, tiles: tiles.map(([x, y]) => ({ x, y })) });
  const places = [place('far', [30, 0]), place('long', [21, 0], [12, 0]), place('near', [10, 0])];
  expect(nearestPlace(places, { x: 0, y: 0 }, 20)?.name).toBe('near');
  expect(nearestPlace(places, { x: 16, y: 0 }, 20)?.name).toBe('long');
  expect(nearestPlace(places, { x: 50, y: 0 }, 20)?.name).toBe('far');
  expect(nearestPlace(places, { x: 51, y: 0 }, 20)).toBeUndefined();
});

test('a call reads as the place and the caller, or as what the caller shouts', () => {
  const said = { name: 'Wren', text: 'Mine!' };
  expect(stripText({ ...said, call: 'night-mail:call_mine', place: 'Mossford' })).toBe('Mossford: Wren');
  expect(stripText({ ...said, call: 'night-mail:call_mine', place: undefined })).toBe('Wren: Mine!');
});

test('calls that would overlap hang in rows', () => {
  const at = (left: number) => ({ left, width: 100 });
  expect(rowsOf([at(0), at(50), at(200), at(120)], 4)).toEqual([0, 1, 0, 2]);
});
