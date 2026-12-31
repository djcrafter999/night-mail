import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { EntityId } from '@flagstone-engine/schema';
import type { MapInstance } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { office, PATH, type Point } from '../map-scripts/post_road.ts';
import type { NightCard } from '../modules/run/night_card.ts';
import { MailPost, OfficeCounter } from '../modules/run/shared.ts';
import { startWithCard } from '../modules/shared/test_cards.ts';
import { copyOf, crewOf } from '../modules/shared/test_road.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const ROAD = 'night-mail:post_road';
const NAMES = ['alice', 'bob', 'carol', 'dan', 'erin'];
const SECOND = 20;
type Bot = Awaited<ReturnType<TestWorld['bot']>>;
type Start = Parameters<typeof startWithCard>[0];

const NIGHT_2 = JSON.parse(readFileSync(new URL('../content/night_cards/night_2.json', import.meta.url), 'utf8')) as NightCard;

async function put(world: TestWorld, bot: Bot, [x, y]: Point): Promise<void> {
  expect(world.command(`teleport ${bot.name} ${x} ${y} 0 ${ROAD}`)).toMatchObject({ ok: true });
  await bot.waitFor(() => bot.mapId() === ROAD && bot.self().x === x && bot.self().y === y);
}

/** What lies on a copy of the road, in the terms of the table under "Crew size" in docs/design.md. */
function loadOn(world: TestWorld, road: MapInstance) {
  const roadworks = world.server.modules.use('roadworks');
  const sheep: Record<number, number> = {};
  for (const { roadTile } of roadworks.sheep(road)) sheep[roadTile] = (sheep[roadTile] ?? 0) + 1;
  return {
    bags: Object.fromEntries(
      road.entities.with(OfficeCounter).map((id) => {
        const { village, bags } = road.entities.get(id, OfficeCounter) as { village: string; bags: number };
        return [village, bags];
      }),
    ),
    shut: road.entities.with(OfficeCounter).flatMap((id) => {
      const counter = road.entities.get(id, OfficeCounter);
      return counter?.shut ? [counter.village] : [];
    }),
    /** The up bags on each post in use. */
    posts: Object.fromEntries(
      road.entities.with(MailPost).flatMap((id) => {
        const post = road.entities.get(id, MailPost);
        return post?.inUse ? [[post.village, post.bags]] : [];
      }),
    ),
    branches: roadworks.branches(road).map((b) => b.roadTile),
    sheep,
    dogs: roadworks.dogs(road).map((d) => d.name),
  };
}

/** A crew of this many on the verge of its own road, before the coach leaves. */
async function onRoad(startGame: Start, card: Partial<NightCard>, size: number) {
  const world = await startWithCard(startGame, card);
  const bots = await crewOf(world, ...NAMES.slice(0, size));
  const [x, y] = PATH[0] as Point;
  for (const [i, bot] of bots.entries()) await put(world, bot, [x + 4 + i, y + 2]);
  const road = copyOf(world, bots[0] as Bot);
  const coach = world.server.modules.use('coach');
  const coachLeaves = async () => {
    while (coach.status(road) === undefined) await world.advance({ ticks: 1 });
  };
  return { world, bots, road, coachLeaves };
}

const offices = (bags: number, two: readonly string[] = [], posts: readonly string[] = []) =>
  Object.fromEntries(
    ['mossford', 'nettlecombe', 'hobbs_end', 'crowle', 'thrush_hill', 'dunmere'].map((v) => [v, posts.includes(v) ? 0 : two.includes(v) ? 2 : bags]),
  );
const THREE_POSTS = ['nettlecombe', 'crowle', 'dunmere'];
/** The offices with two bags for a crew of four, and of five. */
const FOUR_TWICE = ['mossford', 'crowle', 'thrush_hill'];
const FIVE_TWICE = ['mossford', 'nettlecombe', 'crowle', 'thrush_hill'];
const flock = (n: number) => ({ 440: n, 1350: n, 1760: n });

/** The table, a row for each size: bags at the offices, villages with a mail post, branches, sheep, Biscuit on night 2, one player's drag, and what the bags come to. */
const TABLE = [
  { size: 2, bags: offices(1, [], THREE_POSTS), posts: THREE_POSTS, branches: [620, 1900], sheep: flock(2), dogs: [], dragMs: 3000, total: 12, best: 170 },
  { size: 3, bags: offices(1, [], ['dunmere']), posts: ['dunmere'], branches: [620, 1070, 1900], sheep: flock(3), dogs: ['Biscuit'], dragMs: 4000, total: 12, best: 170 },
  {
    size: 4,
    bags: offices(1, FOUR_TWICE),
    posts: [],
    branches: [620, 1070, 1900, 2290],
    sheep: flock(4),
    dogs: ['Biscuit'],
    dragMs: 4000,
    total: 15,
    best: 200,
  },
  { size: 5, bags: offices(1, FIVE_TWICE), posts: [], branches: [620, 1070, 1650, 1900, 2290], sheep: flock(5), dogs: ['Biscuit'], dragMs: 4000, total: 16, best: 210 },
] as const;

for (const { size, bags, posts, branches, sheep, dogs, dragMs, total, best } of TABLE)
  scenario(`R21: night 2 with ${size} bots has the load of the table, and one of them drags a branch in ${dragMs / 1000} seconds`, async (t) => {
    const { world, bots, road, coachLeaves } = await onRoad(t.startGame, NIGHT_2, size);
    await coachLeaves();
    const load = loadOn(world, road);
    expect({ ...load, branches: [...load.branches].sort((a, b) => a - b) }).toEqual({
      bags,
      shut: posts,
      posts: Object.fromEntries(posts.map((v) => [v, 1])),
      branches,
      sheep,
      dogs,
    });
    expect(world.server.modules.use('run').score(road)).toMatchObject({ bags: total, best });

    const [alice] = bots as [Bot];
    const lies = () => world.server.modules.use('roadworks').branches(road).some((b) => b.roadTile === 620);
    const [x, y] = PATH[620] as Point;
    await put(world, alice, [x - 2, y]);
    expect(await alice.intent('roadworks:action', {})).toEqual({ ok: true });
    await world.advance({ ticks: (dragMs / 1000) * SECOND - 1 });
    expect(lies()).toBe(true);
    await world.advance({ ticks: 1 });
    expect(lies()).toBe(false);
  });

scenario('R21: Biscuit is out from night 3 for a crew of 2, night 2 for 3 or 4, and night 1 for 5', async (t) => {
  for (const [size, first] of [[2, 3], [3, 2], [4, 2], [5, 1]] as const)
    for (const night of [first - 1, first]) {
      if (night === 0) continue;
      const { world, road, coachLeaves } = await onRoad(t.startGame, { night }, size);
      await coachLeaves();
      expect(loadOn(world, road).dogs, `${size} on night ${night}`).toEqual(night === first ? ['Biscuit'] : []);
    }
});

scenario("R21: from night 5 a crew of two uses the posts of Mossford and Hobb's End too, and a crew of three does not", async (t) => {
  for (const [size, night, posts] of [
    [2, 4, THREE_POSTS],
    [2, 5, ['mossford', 'nettlecombe', 'hobbs_end', 'crowle', 'dunmere']],
    [2, 6, ['mossford', 'nettlecombe', 'hobbs_end', 'crowle', 'dunmere']],
    [3, 5, ['dunmere']],
  ] as const) {
    const { world, road, coachLeaves } = await onRoad(t.startGame, { night }, size);
    await coachLeaves();
    const load = loadOn(world, road);
    expect(load.shut, `${size} on night ${night}`).toEqual(posts);
    expect(load.posts, `${size} on night ${night}`).toEqual(Object.fromEntries(posts.map((v) => [v, 1])));
  }
});

scenario('R21: the size counts as the coach leaves, and stays when someone logs out', async (t) => {
  const { world, bots, road, coachLeaves } = await onRoad(t.startGame, NIGHT_2, 5);
  expect(loadOn(world, road)).toMatchObject({ bags: offices(1), shut: [], posts: {}, branches: [620, 1900], sheep: flock(2), dogs: [] });
  const logOut = async (bot: Bot) => {
    const id = bot.self().id as EntityId;
    bot.close();
    while (world.server.world.instanceOf(id) !== undefined) await world.advance({ ticks: 1 });
  };
  // One goes before the coach does, so four are the crew.
  await logOut(bots[4] as Bot);
  await coachLeaves();
  const four = loadOn(world, road);
  expect(four).toMatchObject({ bags: offices(1, FOUR_TWICE), sheep: flock(4) });
  await logOut(bots[3] as Bot);
  await world.advance({ seconds: 2 });
  expect(loadOn(world, road)).toEqual(four);
});

scenario('R21: a bag taken before the coach leaves is not put back, and a second coach adds nothing', async (t) => {
  const { world, bots, road, coachLeaves } = await onRoad(t.startGame, NIGHT_2, 5);
  const [alice] = bots as [Bot];
  const [x, y] = office('mossford').counter;
  await put(world, alice, [x, y + 1]);
  expect(await alice.intent('roadworks:action', {})).toEqual({ ok: true });
  await coachLeaves();
  const load = loadOn(world, road);
  expect(load.bags).toEqual({ ...offices(1, FIVE_TWICE), mossford: 1 });
  expect(world.server.modules.use('run').score(road)?.bags).toBe(16);

  expect(world.command('coach:road alice')).toMatchObject({ ok: true });
  await world.advance({ ticks: 2 });
  expect(loadOn(world, road)).toEqual(load);
});

scenario('R21, R29: a player alone gets the load of two, and what a card leaves out stays out for five', async (t) => {
  const { world, road, coachLeaves } = await onRoad(t.startGame, {}, 1);
  await coachLeaves();
  expect(world.server.modules.use('run').card(road).name).toBe('Practice Run');
  expect(loadOn(world, road)).toEqual({
    bags: offices(1, [], THREE_POSTS),
    shut: THREE_POSTS,
    posts: { nettlecombe: 1, crowle: 1, dunmere: 1 },
    branches: [],
    sheep: {},
    dogs: [],
  });

  const five = await onRoad(t.startGame, { features: ['toll_gates'], branchSites: [], night: undefined }, 5);
  await five.coachLeaves();
  expect(loadOn(five.world, five.road)).toEqual({ bags: offices(0), shut: [], posts: {}, branches: [], sheep: {}, dogs: [] });

  // Without bags no office is shut, however small the crew.
  const two = await onRoad(t.startGame, { features: ['toll_gates'], branchSites: [] }, 2);
  await two.coachLeaves();
  expect(loadOn(two.world, two.road)).toMatchObject({ bags: offices(0), shut: [], posts: {} });
});
