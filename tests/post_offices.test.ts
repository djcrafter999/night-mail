import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Bag } from '@flagstone-engine/inventory/shared';
import type { EntityId } from '@flagstone-engine/schema';
import { type MapInstance, Sprite } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { office, type Point } from '../map-scripts/post_road.ts';
import { type BarkSet, Barked } from '../modules/calls/shared.ts';
import { OfficeCounter } from '../modules/run/shared.ts';
import { sharedRoad } from '../modules/shared/test_road.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const ROAD = 'night-mail:post_road';
const VILLAGES = ['mossford', 'nettlecombe', 'hobbs_end', 'crowle', 'thrush_hill', 'dunmere'] as const;
type Village = (typeof VILLAGES)[number];
type Bot = Awaited<ReturnType<TestWorld['bot']>>;

const NAMES: Record<Village, string> = {
  mossford: 'Miss Agnew',
  nettlecombe: 'Old Josiah Crabb',
  hobbs_end: 'The Widow Yeo',
  crowle: 'Mr Wren',
  thrush_hill: 'Dot and Dash Pargeter',
  dunmere: 'Captain Loveday',
};

/** The tiles of an office a customer uses: outside the door, the doorstep, and just inside at the counter. */
function tiles(village: Village): { outside: Point; doorstep: Point; inside: Point } {
  const { door, counter } = office(village);
  const inward = Math.sign(counter[1] - door[1]);
  return { outside: [door[0], door[1] - inward], doorstep: door, inside: [door[0], door[1] + inward] };
}

async function put(world: TestWorld, bot: Bot, [x, y]: Point): Promise<void> {
  expect(world.command(`teleport ${bot.name} ${x} ${y} 0 ${ROAD}`)).toMatchObject({ ok: true });
  await bot.waitFor(() => bot.mapId() === ROAD && bot.self().x === x && bot.self().y === y);
}

const carried = (bot: Bot): string | undefined => bot.self().get(Bag)?.slots[0]?.item;
const eventsOf = (bot: Bot, name: string): unknown[] =>
  bot.events().flatMap((e) => (e.name === name ? [e.data] : []));
/** A postmaster's lines for an occasion, as written. */
const linesFor = (village: Village, occasion: string): string[] => {
  const set = JSON.parse(readFileSync(new URL('../content/bark_sets/barks_postmasters.json', import.meta.url), 'utf8')) as BarkSet;
  return set.voices.find((v) => v.speaker === `night-mail:postmaster_${village}`)?.lines[occasion] ?? [];
};
/** What postmasters said to a bot. */
const barks = (bot: Bot) =>
  bot.events().flatMap((e) => {
    const { entity, speaker, occasion, text } = e.name === Barked.name ? Barked.schema.parse(e.data) : { speaker: '' };
    return speaker.startsWith('night-mail:postmaster_') ? [{ entity, speaker, occasion, text }] : [];
  });
const counterSeenBy = (bot: Bot) => bot.entities().find((e) => e.get(OfficeCounter) !== undefined);

function setUp(world: TestWorld) {
  const inventory = world.server.modules.use('inventory');
  return {
    run: world.server.modules.use('run'),
    road: world.instance(ROAD) as MapInstance,
    give: (bot: Bot, item: string) => expect(inventory.give(bot.self().id as EntityId, item)).toBe(0),
    empty: (bot: Bot) => {
      const item = carried(bot);
      if (item !== undefined) expect(inventory.take(bot.self().id as EntityId, item)).toBe(true);
    },
  };
}

for (const village of VILLAGES)
  scenario(`R8: ${village} office gives its one up bag, then has none left`, async (t) => {
    const world = await sharedRoad(t.startGame(game));
    const { empty } = setUp(world);
    const alice = await world.bot('alice');
    const bob = await world.bot('bob');
    const { outside, doorstep, inside } = tiles(village);

    // From the doorstep the counter is out of reach.
    await put(world, alice, doorstep);
    expect(await alice.intent('roadworks:action', {})).toEqual({ ok: false, code: 'nothing_here' });
    expect(await alice.moveTo(...inside)).toEqual({ ok: true });
    const postmaster = alice.find(NAMES[village]);
    expect(postmaster).toMatchObject({ x: office(village).postmaster[0], y: office(village).postmaster[1] });
    expect(counterSeenBy(alice)?.get(OfficeCounter)).toEqual({ village, bags: 1 });
    expect(counterSeenBy(alice)?.get(Sprite)).toMatchObject({ animation: 'up' });

    expect(await alice.intent('roadworks:action', {})).toEqual({ ok: true });
    await world.advance({ ticks: 1 });
    expect(carried(alice)).toBe('night-mail:bag_up');
    expect(eventsOf(alice, 'run:bagTaken')).toEqual([{ entity: alice.self().id, village }]);
    expect(counterSeenBy(alice)?.get(OfficeCounter)).toEqual({ village, bags: 0 });
    expect(counterSeenBy(alice)?.get(Sprite)).toMatchObject({ animation: 'bell' });

    // Leaving over the doorstep with an up bag is nothing to the office.
    expect(await alice.moveTo(...outside)).toEqual({ ok: true });
    expect(carried(alice)).toBe('night-mail:bag_up');
    expect(barks(alice).filter((b) => b.occasion !== 'take')).toEqual([]);

    // None left, for anyone: bob, or alice with empty hands again.
    empty(alice);
    for (const [bot, dx] of [
      [bob, 0],
      [alice, 1],
    ] as const) {
      // Bob straight in front of the counter, alice at its corner.
      await put(world, bot, [inside[0] + dx, inside[1]]);
      expect(await bot.intent('roadworks:action', {})).toEqual({ ok: false, code: 'none_left' });
      await world.advance({ ticks: 1 });
      expect(carried(bot)).toBeUndefined();
      expect(barks(bot).filter((b) => b.occasion !== 'take')).toEqual([
        { entity: postmaster?.id, speaker: `night-mail:postmaster_${village}`, occasion: 'none_left', text: expect.toBeOneOf(linesFor(village, 'none_left')) },
      ]);
    }
  });

scenario('R7, R8: a counter refuses a player who already carries a bag, and keeps its own', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { give } = setUp(world);
  const alice = await world.bot('alice');
  await put(world, alice, tiles('mossford').inside);
  give(alice, 'night-mail:bag_nettlecombe');
  expect(await alice.intent('roadworks:action', {})).toEqual({ ok: false, code: 'one_bag' });
  await world.advance({ ticks: 1 });
  expect(eventsOf(alice, 'run:secondBagRefused')).toEqual([{ text: "You've only two arms." }]);
  expect(carried(alice)).toBe('night-mail:bag_nettlecombe');
  expect(counterSeenBy(alice)?.get(OfficeCounter)).toEqual({ village: 'mossford', bags: 1 });
});

scenario("R12: the Mossford bag is refused on Nettlecombe's doorstep and scores 10 on Mossford's", async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { run, road, give } = setUp(world);
  const alice = await world.bot('alice');
  const bob = await world.bot('bob');
  await put(world, alice, tiles('nettlecombe').outside);
  await put(world, bob, [tiles('nettlecombe').outside[0] + 1, tiles('nettlecombe').outside[1]]);
  give(alice, 'night-mail:bag_mossford');

  expect(await alice.moveTo(...tiles('nettlecombe').doorstep)).toEqual({ ok: true });
  await world.advance({ ticks: 1 });
  expect(carried(alice)).toBe('night-mail:bag_mossford');
  const crabb = alice.find(NAMES.nettlecombe);
  expect(crabb).toBeDefined();
  expect(barks(alice)).toEqual([
    {
      entity: crabb?.id,
      speaker: 'night-mail:postmaster_nettlecombe',
      occasion: 'wrong_bag',
      text: expect.toBeOneOf(linesFor('nettlecombe', 'wrong_bag').map((line) => line.replace('{bag}', 'Mossford bag'))),
    },
  ]);
  expect(barks(bob)).toEqual([]);
  expect(run.deliveries(road)).toEqual({ villages: [], points: 0 });

  await put(world, alice, tiles('mossford').outside);
  expect(await alice.moveTo(...tiles('mossford').doorstep)).toEqual({ ok: true });
  await world.advance({ ticks: 1 });
  expect(carried(alice)).toBeUndefined();
  expect(eventsOf(alice, 'run:bagDelivered')).toEqual([{ entity: alice.self().id, village: 'mossford', points: 10 }]);
  expect(run.deliveries(road)).toEqual({ villages: ['mossford'], points: 10 });

  // Stepping on it again with empty hands scores nothing.
  expect(await alice.moveTo(...tiles('mossford').outside)).toEqual({ ok: true });
  expect(await alice.moveTo(...tiles('mossford').doorstep)).toEqual({ ok: true });
  expect(run.deliveries(road)).toEqual({ villages: ['mossford'], points: 10 });
});

scenario("R12: every other village takes its own bag", async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { run, road, give } = setUp(world);
  const alice = await world.bot('alice');
  for (const village of VILLAGES.slice(1)) {
    await put(world, alice, tiles(village).outside);
    give(alice, `night-mail:bag_${village}`);
    expect(await alice.moveTo(...tiles(village).doorstep)).toEqual({ ok: true });
    expect(carried(alice)).toBeUndefined();
  }
  expect(run.deliveries(road)).toEqual({ villages: VILLAGES.slice(1), points: 50 });
});

scenario('R8: each copy of the road has its own bags and its own score', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { run, road } = setUp(world);
  const copy = world.server.world.instances.create(ROAD as MapInstance['mapId'], 'crew');
  const bags = (instance: MapInstance) =>
    instance.entities.with(OfficeCounter).map((id) => instance.entities.get(id, OfficeCounter)?.bags);
  const alice = await world.bot('alice');
  await put(world, alice, tiles('mossford').inside);
  expect(await alice.intent('roadworks:action', {})).toEqual({ ok: true });
  expect(bags(road)).toEqual([0, 1, 1, 1, 1, 1]);
  expect(bags(copy)).toEqual([1, 1, 1, 1, 1, 1]);
  expect(run.deliveries(copy)).toEqual({ villages: [], points: 0 });
});
