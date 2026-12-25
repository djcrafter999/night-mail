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
import { NightBoardView, OfficeCounter, Progress, RunEnded } from '../modules/run/shared.ts';
import { copyOf } from '../modules/shared/test_road.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const ROAD = 'night-mail:post_road';
const YARD = 'night-mail:yard';
const NIGHT_1 = 'night-mail:night_1';
const LATER = 'night-mail:later';
const VILLAGES = ['mossford', 'nettlecombe', 'hobbs_end', 'crowle', 'thrush_hill', 'dunmere'];

type Bot = Awaited<ReturnType<TestWorld['bot']>>;
type Start = Parameters<Parameters<typeof scenario>[1]>[0]['startGame'];

/** The game with a night 2 to open, which only this test has. A player alone gets `practiceCard`. */
async function startWithLater(startGame: Start, practiceCard = 'night-mail:practice'): Promise<TestWorld> {
  const { project, scripts } = await openProject(game);
  const cards = project?.content.get('night_cards');
  const night1 = cards?.get(NIGHT_1);
  if (project === null || cards === undefined || night1 === undefined) throw new Error('The game has no night 1.');
  cards.set(LATER, { ...night1, id: LATER, value: { ...(night1.value as NightCard), name: 'A Later Night', night: 2 } });
  const modules = (project.config.modules as [{ def: { id: string } }, object][]).map(([module, config]) =>
    module.def.id === 'run' ? [module, { ...config, practiceCard }] : [module, config],
  );
  project.config = { ...project.config, modules } as typeof project.config;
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

/** A player alone runs the whole road with all 12 bags in, and is back in the yard. Gives the ticks the coach took. */
async function runAlone(world: TestWorld, alice: Bot): Promise<number> {
  const road = await goOut(world, alice);
  const player = alice.self().id as EntityId;
  const { coach, inventory, roadworks, run } = {
    coach: world.server.modules.use('coach'),
    inventory: world.server.modules.use('inventory'),
    roadworks: world.server.modules.use('roadworks'),
    run: world.server.modules.use('run'),
  };
  for (const { entity } of roadworks.gates(road)) roadworks.removeGate(road, entity);
  for (const { entity } of roadworks.branches(road)) roadworks.clearBranch(road, entity);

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
  const took = world.tick - left;
  await alice.waitFor(() => alice.mapId() === YARD, { timeoutTicks: 500 });
  // The board's view is compared twice a second, and until then it is the one from before the run.
  await world.advance({ seconds: 1 });
  return took;
}

const saved = (world: TestWorld, bot: Bot) => copyOf(world, bot).entities.get(bot.self().id as EntityId, Progress);

scenario('R29: a lone coach takes 360 ms a tile all the way to the quay, and a practice run with every bag opens nothing', async (t) => {
  const world = await startWithLater(t.startGame);
  const alice = await world.bot('alice');
  // 360 ms are 7.2 ticks of 50.
  expect(await runAlone(world, alice)).toBe(Math.ceil((PATH.length - 1) * 7.2));
  // Every point there is, and still no lamp: the way-bill says why.
  const ended = RunEnded.schema.parse(alice.events().find((e) => e.name === RunEnded.name)?.data);
  expect(ended).toMatchObject({ practice: true, delivered: 6 });
  expect(ended.lamp).toBeUndefined();
  expect(resultLines(ended).at(-1)).toEqual(['Lamp', 'none in practice']);
  expect(alice.self().get(NightBoardView)).toMatchObject({ open: [NIGHT_1], lamps: {} });
  expect(saved(world, alice)).toBeUndefined();
  expect(world.server.modules.use('run').hasFinished(alice.self().id as EntityId)).toBe(false);

  world.restart();
  const again = await world.bot('alice');
  await again.waitFor(() => again.self().get(NightBoardView) != null);
  expect(again.self().get(NightBoardView)).toMatchObject({ open: [NIGHT_1], lamps: {} });
  expect(saved(world, again)).toBeUndefined();
});

scenario('R29: a practice run leaves the progress a character already has as it was', async (t) => {
  const world = await startWithLater(t.startGame);
  const alice = await world.bot('alice');
  const before = { opened: [], best: { [NIGHT_1]: { score: 110, lamp: 'tin' as const } } };
  copyOf(world, alice).entities.set(alice.self().id as EntityId, Progress, before);
  await runAlone(world, alice);
  expect(saved(world, alice)).toEqual(before);
  expect(alice.self().get(NightBoardView)).toMatchObject({ open: [NIGHT_1], lamps: { [NIGHT_1]: 'tin' } });
});

scenario('the same run on a card with a night does open the next one, so the practice card is what saves nothing', async (t) => {
  const world = await startWithLater(t.startGame, NIGHT_1);
  const alice = await world.bot('alice');
  await runAlone(world, alice);
  expect(saved(world, alice)).toMatchObject({ opened: [2], best: { [NIGHT_1]: { lamp: expect.any(String) } } });
  expect(alice.self().get(NightBoardView)?.open).toEqual([NIGHT_1, LATER]);
});
