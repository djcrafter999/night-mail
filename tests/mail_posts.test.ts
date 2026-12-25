import { fileURLToPath } from 'node:url';
import { Bag } from '@flagstone-engine/inventory/shared';
import { LightSource } from '@flagstone-engine/lighting/shared';
import type { EntityId } from '@flagstone-engine/schema';
import { type MapInstance, Sprite } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { mailPost, office, PATH, type Point } from '../map-scripts/post_road.ts';
import { Barked } from '../modules/calls/shared.ts';
import { MailPost } from '../modules/run/shared.ts';
import { copyOf, crewOf } from '../modules/shared/test_road.ts';
import { eventsOf } from './bot_runner.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const ROAD = 'night-mail:post_road';
const VILLAGES = ['mossford', 'nettlecombe', 'hobbs_end', 'crowle', 'thrush_hill', 'dunmere'] as const;
type Village = (typeof VILLAGES)[number];
type Bot = Awaited<ReturnType<TestWorld['bot']>>;

const SHUT = { text: 'Shut: use the road post.' };

async function put(world: TestWorld, bot: Bot, [x, y]: Point): Promise<void> {
  expect(world.command(`teleport ${bot.name} ${x} ${y} 0 ${ROAD}`)).toMatchObject({ ok: true });
  await bot.waitFor(() => bot.mapId() === ROAD && bot.self().x === x && bot.self().y === y);
}

/** The verge tile a post is used from: the next one towards the road. */
function verge(village: Village): Point {
  const [x, y] = mailPost(village);
  const { door } = office(village);
  return [x, y - Math.sign(door[1] - y)];
}

/** The tiles of an office a customer uses: outside the door, the doorstep, and just inside at the counter. */
function tiles(village: Village): { outside: Point; doorstep: Point; inside: Point } {
  const { door, counter } = office(village);
  const inward = Math.sign(counter[1] - door[1]);
  return { outside: [door[0], door[1] - inward], doorstep: door, inside: [door[0], door[1] + inward] };
}

const carried = (bot: Bot): string | undefined => bot.self().get(Bag)?.slots[0]?.item;
const act = (bot: Bot) => bot.intent('roadworks:action', {});
/** What postmasters said to a bot. The guard speaks up too as the coach goes by. */
const postmasters = (bot: Bot) =>
  eventsOf(bot, Barked.name).filter((e) => Barked.schema.parse(e).speaker.startsWith('night-mail:postmaster_'));

/** A crew of this many on its own road, on the tick after the coach left. */
async function setUp(startGame: (dir: string) => Promise<TestWorld>, size: number) {
  const world = await startGame(game);
  const bots = await crewOf(world, ...['alice', 'bob', 'carol', 'dan', 'erin'].slice(0, size));
  const [x, y] = PATH[0] as Point;
  for (const [i, bot] of bots.entries()) await put(world, bot, [x + 4 + i, y + 2]);
  const road = copyOf(world, bots[0] as Bot);
  const coach = world.server.modules.use('coach');
  while (coach.status(road) === undefined) await world.advance({ ticks: 1 });
  const inventory = world.server.modules.use('inventory');
  return {
    world,
    bots,
    road,
    run: world.server.modules.use('run'),
    give: (bot: Bot, item: string) => expect(inventory.give(bot.self().id as EntityId, item)).toBe(0),
    take: (bot: Bot, item: string) => expect(inventory.take(bot.self().id as EntityId, item)).toBe(true),
  };
}

const lightAt = (road: MapInstance, [x, y]: Point) =>
  road.index.at(x, y, 0).flatMap((id) => road.entities.get(id, LightSource)?.radius ?? []);
const postSeenBy = (bot: Bot, village: Village) => bot.entities().find((e) => e.get(MailPost)?.village === village);

for (const [size, posts] of [
  [2, ['nettlecombe', 'crowle', 'dunmere']],
  [3, ['dunmere']],
  [4, []],
  [5, []],
] as const)
  scenario(`R21: with ${size} bots, ${posts.length === 0 ? 'no village uses its post' : `${posts.join(', ')} use the post`}, and there the office serves nobody`, async (t) => {
    const { world, bots, road, run, give, take } = await setUp(t.startGame, size);
    const [alice] = bots as [Bot];
    for (const village of VILLAGES) {
      const inUse = (posts as readonly string[]).includes(village);
      const bag = `night-mail:bag_${village}`;
      // The light is where the bag is.
      expect(lightAt(road, office(village).door), village).toEqual([inUse ? 0 : 4]);
      expect(lightAt(road, mailPost(village)), village).toEqual(inUse ? [3] : []);

      const notices = () => eventsOf(alice, 'run:officeNotice').length;
      const [before, delivered] = [notices(), run.deliveries(road).villages.length];
      await put(world, alice, verge(village));
      expect(postSeenBy(alice, village)?.get(Sprite), village).toMatchObject({ animation: inUse ? 'up' : 'idle' });
      expect(await act(alice), village).toEqual(inUse ? { ok: true } : { ok: false, code: 'nothing_here' });
      await world.advance({ ticks: 1 });
      expect(carried(alice), village).toBe(inUse ? 'night-mail:bag_up' : undefined);
      if (inUse) take(alice, 'night-mail:bag_up');

      const { outside, doorstep, inside } = tiles(village);
      await put(world, alice, inside);
      expect(await act(alice), village).toEqual(inUse ? { ok: false, code: 'office_shut' } : { ok: true });
      await world.advance({ ticks: 1 });
      if (!inUse) take(alice, 'night-mail:bag_up');

      await put(world, alice, outside);
      give(alice, bag);
      expect(await alice.moveTo(...doorstep)).toEqual({ ok: true });
      await world.advance({ ticks: 1 });
      expect(carried(alice), village).toBe(inUse ? bag : undefined);
      expect(run.deliveries(road).villages.length, village).toBe(delivered + (inUse ? 0 : 1));
      expect(eventsOf(alice, 'run:officeNotice').slice(before), village).toEqual(inUse ? [SHUT, SHUT] : []);
      if (inUse) take(alice, bag);
    }
  });

scenario("R12, R21: a post gives its one up bag, takes its village's bag for 10, and refuses another's", async (t) => {
  const { world, bots, road, run, give, take } = await setUp(t.startGame, 2);
  const [alice, bob] = bots as [Bot, Bot];
  const id = alice.self().id;
  const score = () => run.score(road)?.score;
  await put(world, alice, verge('nettlecombe'));
  await put(world, bob, [verge('nettlecombe')[0] + 1, verge('nettlecombe')[1]]);

  expect(await act(alice)).toEqual({ ok: true });
  // R7: one bag each, here too.
  expect(await act(alice)).toEqual({ ok: false, code: 'one_bag' });
  await world.advance({ ticks: 1 });
  expect(eventsOf(alice, 'run:bagTaken')).toEqual([{ entity: id, village: 'nettlecombe', atPost: true }]);
  expect(eventsOf(alice, 'run:secondBagRefused')).toHaveLength(1);
  expect(postSeenBy(alice, 'nettlecombe')?.get(Sprite)).toMatchObject({ animation: 'empty' });
  expect(await act(bob)).toEqual({ ok: false, code: 'none_left' });

  take(alice, 'night-mail:bag_up');
  give(alice, 'night-mail:bag_mossford');
  expect(await act(alice)).toEqual({ ok: false, code: 'wrong_village' });
  expect(run.deliveries(road)).toEqual({ villages: [], points: 0 });
  take(alice, 'night-mail:bag_mossford');

  give(alice, 'night-mail:bag_nettlecombe');
  expect(score()).toBe(0);
  expect(await act(alice)).toEqual({ ok: true });
  await world.advance({ ticks: 1 });
  expect(carried(alice)).toBeUndefined();
  expect(run.deliveries(road)).toEqual({ villages: ['nettlecombe'], points: 10 });
  expect(score()).toBe(10);
  expect(eventsOf(alice, 'run:bagDelivered')).toEqual([{ entity: id, village: 'nettlecombe', points: 10, atPost: true }]);

  // Each is told alone what went wrong, and no postmaster speaks up from his office.
  expect(eventsOf(alice, 'run:officeNotice')).toEqual([{ text: 'Wrong post for that bag.' }]);
  expect(eventsOf(bob, 'run:officeNotice')).toEqual([{ text: 'No more bags here.' }]);
  expect([...postmasters(alice), ...postmasters(bob)]).toEqual([]);
});

scenario('R21, R23: the post has only what the office had left, and takes nothing once the coach has stopped', async (t) => {
  const world = await t.startGame(game);
  const [alice, bob] = (await crewOf(world, 'alice', 'bob')) as [Bot, Bot];
  // Before the coach leaves, the crew is not known: the office is open and the post is not in use.
  await put(world, alice, verge('nettlecombe'));
  expect(await act(alice)).toEqual({ ok: false, code: 'nothing_here' });
  await put(world, alice, tiles('nettlecombe').inside);
  expect(await act(alice)).toEqual({ ok: true });
  const [x, y] = PATH[0] as Point;
  await put(world, bob, [x + 4, y + 2]);
  const road = copyOf(world, alice);
  const { coach, run } = { coach: world.server.modules.use('coach'), run: world.server.modules.use('run') };
  while (coach.status(road) === undefined) await world.advance({ ticks: 1 });
  await put(world, bob, verge('nettlecombe'));
  expect(await act(bob)).toEqual({ ok: false, code: 'none_left' });
  // Hartle Bar is shut, and that is the end of the run.
  while (coach.status(road)?.state === 'moving') await world.advance({ ticks: 1 });
  world.server.modules.use('inventory').give(bob.self().id as EntityId, 'night-mail:bag_nettlecombe');
  expect(await act(bob)).toEqual({ ok: false, code: 'run_over' });
  expect(run.deliveries(road).villages).toEqual([]);
});
