import { fileURLToPath } from 'node:url';
import type { EntityId } from '@flagstone-engine/schema';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { PATH, type Point } from '../map-scripts/post_road.ts';
import { YARD_PLACES, YARD_START } from '../map-scripts/yard.ts';
import type {} from '../modules/coach/shared.ts';
import type {} from '../modules/roadworks/shared.ts';
import { NightBoardView, Progress } from '../modules/run/shared.ts';
import { copyOf, crewOf } from '../modules/shared/test_road.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const YARD = 'night-mail:yard';
const ROAD = 'night-mail:post_road';
const NIGHT_1 = 'night-mail:night_1';
const NIGHT_2 = 'night-mail:night_2';
const VILLAGES = ['mossford', 'nettlecombe', 'hobbs_end', 'crowle', 'thrush_hill', 'dunmere'];
type Bot = Awaited<ReturnType<TestWorld['bot']>>;

const saved = (world: TestWorld, bot: Bot) => copyOf(world, bot).entities.get(bot.self().id as EntityId, Progress);

async function put(world: TestWorld, bot: Bot, [x, y]: Point, map: string): Promise<void> {
  expect(world.command(`teleport ${bot.name} ${x} ${y} 0 ${map}`)).toMatchObject({ ok: true });
  await bot.waitFor(() => bot.mapId() === map);
}

/**
 * A crew's run on night 1's road (a player with no party may get practice), with a quick coach: `bags` of the 12 are
 * thrown aboard or delivered by the first of the crew. It reaches the quay unless
 * `stopped`, when Quay Bar stays shut.
 */
async function runNight(world: TestWorld, crew: Bot[], { bags, stopped = false }: { bags: number; stopped?: boolean }): Promise<void> {
  const { coach, roadworks, run, inventory } = {
    coach: world.server.modules.use('coach'),
    roadworks: world.server.modules.use('roadworks'),
    run: world.server.modules.use('run'),
    inventory: world.server.modules.use('inventory'),
  };
  const [x, y] = PATH[30] as Point;
  for (const [i, bot] of crew.entries()) await put(world, bot, [x + i, y + 1], ROAD);
  const [runner] = crew as [Bot];
  const road = copyOf(world, runner);
  const player = runner.self().id as EntityId;
  const gates = roadworks.gates(road);
  for (const gate of stopped ? gates.slice(0, -1) : gates) roadworks.clear(road, gate.tiles);
  for (const { entity } of roadworks.branches(road)) roadworks.clearBranch(road, entity);

  coach.startOnRoad(road, 100);
  while ((coach.status(road)?.tile ?? 0) < 32) await world.advance({ ticks: 1 });
  for (let i = 0; i < Math.min(bags, 6); i++) {
    expect(inventory.give(player, 'night-mail:bag_up')).toBe(0);
    expect(run.throwAboard(player)).toBe(true);
  }
  for (const village of VILLAGES.slice(0, Math.max(0, bags - 6))) {
    expect(inventory.give(player, `night-mail:bag_${village}`)).toBe(0);
    expect(run.deliver(player, village)).toBe('delivered');
  }
  while (coach.status(road)?.state === 'moving') await world.advance({ ticks: 1 });
  await world.advance({ ticks: 1 });
  expect(coach.status(road)?.state).toBe(stopped ? 'stopped' : 'arrived');
  expect(run.score(road)).toMatchObject({ bags: 12 });
  expect((run.score(road)?.aboard ?? 0) + (run.score(road)?.delivered ?? 0)).toBe(bags);
}

scenario('R20: night 1 with 8 of 12 bags opens night 2 for every crew member there at the end, through a restart', async (t) => {
  const world = await t.startGame(game);
  const [alice, bob, carol] = (await crewOf(world, 'alice', 'bob', 'carol')) as [Bot, Bot, Bot];
  const dave = await world.bot('dave');
  // Carol is of the crew, but still in the yard when the coach comes in.
  await runNight(world, [alice, bob], { bags: 8 });
  const best = { [NIGHT_1]: { score: expect.any(Number) } };
  for (const bot of [alice, bob]) expect(saved(world, bot)).toMatchObject({ opened: [2], best });
  for (const bot of [carol, dave]) expect(saved(world, bot)).toBeUndefined();
  const before = saved(world, alice);

  world.restart();
  const again = await world.bot('alice');
  await again.waitFor(() => again.mapId() === YARD);
  expect(saved(world, again)).toEqual(before);
  // The board has Lambing Night open, and she can pick it.
  await put(world, again, [YARD_PLACES.nightBoard[0], YARD_PLACES.nightBoard[1] + 1], YARD);
  await again.waitFor(() => again.self().get(NightBoardView)?.open.includes(NIGHT_2) === true);
  expect(await again.intent('run:chooseNight', { card: NIGHT_2 })).toEqual({ ok: true });
  // A finished run is remembered, so she is not shown the page for new characters.
  expect(again.events().filter((e) => e.name === 'run:helpShown')).toEqual([]);
  const eve = await world.bot('eve');
  await eve.waitFor(() => eve.events().some((e) => e.name === 'run:helpShown'));
});

scenario('R20: 7 of 12 bags open nothing, but the finished run keeps its score', async (t) => {
  const world = await t.startGame(game);
  const [alice] = (await crewOf(world, 'alice', 'bob')) as [Bot];
  await runNight(world, [alice], { bags: 7 });
  const score = world.server.modules.use('run').score(copyOf(world, alice))?.score;
  expect(saved(world, alice)).toMatchObject({ opened: [], best: { [NIGHT_1]: { score } } });
});

scenario('R20: a stopped run saves nothing, however many bags it has', async (t) => {
  const world = await t.startGame(game);
  const [alice] = (await crewOf(world, 'alice', 'bob')) as [Bot];
  await runNight(world, [alice], { bags: 12, stopped: true });
  expect(saved(world, alice)).toBeUndefined();
  expect(world.server.modules.use('run').hasFinished(alice.self().id as EntityId)).toBe(false);
});

scenario('a perfect haul earns a lamp the board shows, and a worse run after it takes nothing away', async (t) => {
  const world = await t.startGame(game);
  const [alice] = (await crewOf(world, 'alice', 'bob')) as [Bot];
  await runNight(world, [alice], { bags: 12 });
  const first = saved(world, alice);
  expect(first).toMatchObject({ opened: [2], best: { [NIGHT_1]: { lamp: expect.any(String) } } });
  await put(world, alice, YARD_START, YARD);
  await alice.waitFor(() => alice.self().get(NightBoardView)?.lamps[NIGHT_1] === first?.best[NIGHT_1]?.lamp);
  await runNight(world, [alice], { bags: 1 });
  expect(saved(world, alice)).toEqual(first);
});

scenario('Mrs Stott speaks of the lamp a run earned, once, and never hires a character who has finished one', async (t) => {
  const world = await t.startGame(game);
  const [alice] = (await crewOf(world, 'alice', 'bob')) as [Bot];
  const landlady = (bot: Bot) =>
    bot.events().flatMap((e) => {
      const { speaker, occasion } = e.data as { speaker?: string; occasion?: string };
      return e.name === 'calls:barked' && speaker === 'night-mail:landlady' ? [occasion] : [];
    });
  await alice.waitFor(() => landlady(alice).length === 1);
  expect(landlady(alice)).toEqual(['hiring']);
  await runNight(world, [alice], { bags: 12 });
  const lamp = saved(world, alice)?.best[NIGHT_1]?.lamp;
  for (let i = 0; i < 2; i++) {
    await put(world, alice, YARD_START, YARD);
    await world.advance({ seconds: 5 });
    // The run opened night 2 as well.
    expect(landlady(alice)).toEqual(['hiring', `lamp_${lamp}`, 'opened_2']);
    await put(world, alice, PATH[30] as Point, ROAD);
  }

  world.restart();
  const again = await world.bot('alice');
  await put(world, again, YARD_START, YARD);
  await world.advance({ seconds: 5 });
  expect(landlady(again)).toEqual([]);
});
