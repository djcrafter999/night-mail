import { fileURLToPath } from 'node:url';
import type { EntityId } from '@flagstone-engine/schema';
import { openProject } from '@flagstone-engine/server';
import type { MapInstance } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { PATH, type Point } from '../map-scripts/post_road.ts';
import { YARD_GATE, YARD_PLACES } from '../map-scripts/yard.ts';
import type {} from '../modules/coach/shared.ts';
import type {} from '../modules/roadworks/shared.ts';
import type { NightCard } from '../modules/run/night_card.ts';
import { resultLines } from '../modules/run/result_panel.ts';
import { NightBoardView, OfficeCounter, RunEnded } from '../modules/run/shared.ts';
import { copyOf } from '../modules/shared/test_road.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const ROAD = 'night-mail:post_road';
const YARD = 'night-mail:yard';
const NIGHT_1 = 'night-mail:night_1';
const LATER = 'night-mail:later';
const VILLAGES = ['mossford', 'nettlecombe', 'hobbs_end', 'crowle', 'thrush_hill', 'dunmere'];

type Bot = Awaited<ReturnType<TestWorld['bot']>>;
type Start = Parameters<Parameters<typeof scenario>[1]>[0]['startGame'];

/** The game with a night 2 to open, which only this test has. */
async function startWithLater(startGame: Start): Promise<TestWorld> {
  const { project, scripts } = await openProject(game);
  const cards = project?.content.get('night_cards');
  const night1 = cards?.get(NIGHT_1);
  if (project === null || cards === undefined || night1 === undefined) throw new Error('The game has no night 1.');
  cards.set(LATER, { ...night1, id: LATER, value: { ...(night1.value as NightCard), name: 'A Later Night', night: 2 } });
  return startGame(project, { scripts });
}

/** Walks out through the yard gate, and gives the copy of the road that leads to. */
async function goOut(world: TestWorld, bot: Bot): Promise<MapInstance> {
  const [x, y] = YARD_GATE[1] as (typeof YARD_GATE)[number];
  await bot.moveTo(x, y);
  await bot.waitFor(() => bot.mapId() === ROAD);
  return copyOf(world, bot);
}

scenario('R29: a player alone gets the practice run whatever they picked: gates, a bag at each office and no branches', async (t) => {
  const world = await t.startGame(game);
  const alice = await world.bot('alice');
  const [x, y] = YARD_PLACES.nightBoard;
  await alice.moveTo(x, y + 1);
  expect(await alice.intent('run:chooseNight', { card: NIGHT_1 })).toEqual({ ok: true });
  const road = await goOut(world, alice);
  const { run, roadworks } = { run: world.server.modules.use('run'), roadworks: world.server.modules.use('roadworks') };
  expect(run.card(road)).toMatchObject({ name: 'Practice Run', paceMs: 360 });
  // No number: not on the board, and nothing to save.
  expect(run.card(road).night).toBeUndefined();
  expect(roadworks.branches(road)).toEqual([]);
  expect(roadworks.gates(road)).toHaveLength(5);
  expect(road.entities.with(OfficeCounter).map((id) => road.entities.get(id, OfficeCounter)?.bags)).toEqual([1, 1, 1, 1, 1, 1]);
});

scenario('R29: a lone coach takes 360 ms a tile all the way to the quay, and a practice run with every bag opens nothing', async (t) => {
  const world = await startWithLater(t.startGame);
  const alice = await world.bot('alice');
  const road = await goOut(world, alice);
  const player = alice.self().id as EntityId;
  const { coach, inventory, roadworks, run } = {
    coach: world.server.modules.use('coach'),
    inventory: world.server.modules.use('inventory'),
    roadworks: world.server.modules.use('roadworks'),
    run: world.server.modules.use('run'),
  };
  for (const { entity } of roadworks.gates(road)) roadworks.removeGate(road, entity);

  const [x, y] = PATH[30] as Point;
  expect(world.command(`teleport alice ${x} ${y + 1} 0 ${ROAD}`)).toMatchObject({ ok: true });
  await alice.waitFor(() => alice.self().x === x);
  expect(copyOf(world, alice)).toBe(road);

  while (coach.status(road) === undefined) await world.advance({ ticks: 1 });
  const left = world.tick;
  // She stands on the verge, or she would stop the coach. All 12 bags are handed to her.
  while ((coach.status(road)?.tile ?? 0) < 32) await world.advance({ ticks: 1 });
  for (let i = 0; i < 6; i++) {
    expect(inventory.give(player, 'night-mail:bag_up')).toBe(0);
    expect(run.throwAboard(player)).toBe(true);
  }
  for (const village of VILLAGES) {
    expect(inventory.give(player, `night-mail:bag_${village}`)).toBe(0);
    expect(run.deliver(player, village)).toBe('delivered');
  }
  while (coach.status(road)?.state === 'moving') await world.advance({ ticks: 1 });
  expect(coach.status(road)).toMatchObject({ state: 'arrived', tile: PATH.length - 1 });
  expect(run.score(road)).toMatchObject({ aboard: 6, delivered: 6, atQuay: true });
  // 360 ms are 7.2 ticks of 50.
  expect(world.tick - left).toBe(Math.ceil((PATH.length - 1) * 7.2));

  // Every point there is, and still no lamp: the way-bill says why.
  const ended = RunEnded.schema.parse(alice.events().find((e) => e.name === RunEnded.name)?.data);
  expect(ended).toMatchObject({ practice: true, delivered: 6 });
  expect(ended.lamp).toBeUndefined();
  expect(resultLines(ended).at(-1)).toEqual(['Lamp', 'none in practice']);
  await alice.waitFor(() => alice.mapId() === YARD, { timeoutTicks: 500 });
  await alice.waitFor(() => alice.self().get(NightBoardView) != null);
  expect(alice.self().get(NightBoardView)).toMatchObject({ open: [NIGHT_1], lamps: {} });
});
