import { fileURLToPath } from 'node:url';
import { LightSource } from '@flagstone-engine/lighting/shared';
import { loadGame, openProject, readProjectSource } from '@flagstone-engine/server';
import type { MapInstance } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect, test } from 'vitest';
import { PATH, type Point } from '../map-scripts/post_road.ts';
import type {} from '../modules/coach/shared.ts';
import type { NightCard } from '../modules/run/night_card.ts';
import { OfficeCounter } from '../modules/run/shared.ts';
import { copyOf, crewOf } from '../modules/shared/test_road.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const ROAD = 'night-mail:post_road';
const NIGHT_1 = 'content/night_cards/night_1.json';
const FIVE_CLOSED = Array.from({ length: 5 }, () => 'closed');

/** The problems `flagstone validate` finds with night 1's card changed, as "code path message". */
async function problemsWith(change: Record<string, unknown>): Promise<string[]> {
  const read = await readProjectSource(game);
  if ('problems' in read) throw new Error('The game could not be read.');
  const files = new Map(read.source.files);
  files.set(NIGHT_1, JSON.stringify({ ...JSON.parse(files.get(NIGHT_1) ?? ''), ...change }));
  // The scripts named by content are not loaded here, so only this file's problems count.
  return loadGame({ ...read.source, files }, new Set())
    .problems.filter((p) => p.file === NIGHT_1)
    .map((p) => `${p.severity} ${p.path} ${p.message}`);
}

test('validate accepts the cards as they are and rejects what a card cannot say', async () => {
  expect(await problemsWith({})).toEqual([]);
  expect(await problemsWith({ features: ['swing_bars'], branchSites: [], forks: { hobbs: 'low_road', gallows: 'new_cut' }, swingBars: ['gallows'] })).toEqual([]);
  expect(await problemsWith({ features: ['bridge_lamps'], branchSites: [], lampMs: 60_000 })).toEqual([]);
  for (const [change, field] of [
    [{ features: ['toll_gates', 'dragons'], branchSites: [] }, '/features'],
    [{ features: ['bags', 'bags'], branchSites: [] }, '/features'],
    [{ features: ['bags'] }, '/branchSites'],
    [{ branchSites: [] }, '/branchSites'],
    // A crew of five needs five.
    [{ branchSites: ['branch_site_1', 'branch_site_3'] }, '/branchSites'],
    [{ paceMs: 0 }, '/paceMs'],
    [{ forks: { hobbs: 'canal', gallows: 'old_road' } }, '/forks'],
    [{ features: ['toll_gates', 'swing_bars'], branchSites: [] }, '/swingBars'],
    [{ swingBars: ['hobbs'] }, '/swingBars'],
    [{ features: ['toll_gates', 'bridge_lamps'], branchSites: [] }, '/lampMs'],
    [{ lampMs: 60_000 }, '/lampMs'],
    [{ features: ['bridge_lamps'], branchSites: [], lampMs: -1 }, '/lampMs'],
    [{ lanternRadius: 'wide' }, '/lanternRadius'],
    // Night 1 has no swing bars to roll.
    [{ rolled: true }, '/rolled'],
    [{ weather: 'rain' }, '/'],
  ] as const) {
    const problems = await problemsWith(change);
    expect(problems, JSON.stringify(change)).toHaveLength(1);
    expect(problems[0]).toMatch(/^error /);
    expect(problems[0]).toContain(field);
  }
});

type Bot = Awaited<ReturnType<TestWorld['bot']>>;
type Start = Parameters<Parameters<typeof scenario>[1]>[0]['startGame'];

/** The game with its roads set up from another card: one of its own, or night 1 with a change. */
async function startWith(startGame: Start, card: string | Partial<NightCard>): Promise<TestWorld> {
  const { project, scripts } = await openProject(game);
  const cards = project?.content.get('night_cards');
  const night1 = cards?.get('night-mail:night_1');
  if (project === null || cards === undefined || night1 === undefined) throw new Error('The game has no night 1.');
  if (typeof card === 'string') {
    const modules = (project.config.modules as [{ def: { id: string } }, object][]).map(([module, config]) =>
      module.def.id === 'run' ? [module, { ...config, card }] : [module, config],
    );
    project.config = { ...project.config, modules } as typeof project.config;
  } else cards.set(night1.id, { ...night1, value: { ...(night1.value as NightCard), ...card } });
  return startGame(project, { scripts });
}

/** What was set out on a copy of the road. */
function setOutOn(world: TestWorld, road = world.instance(ROAD) as MapInstance) {
  const roadworks = world.server.modules.use('roadworks');
  return {
    branches: roadworks.branches(road).map((b) => b.roadTile),
    gates: roadworks.gates(road).map((g) => g.state),
    bags: road.entities.with(OfficeCounter).map((id) => road.entities.get(id, OfficeCounter)?.bags),
  };
}

/** A bot at the start of its crew's road, once the coach has left. Its mate stays in the yard: alone it would get the practice run (R29). */
async function ride(world: TestWorld) {
  const [alice] = (await crewOf(world, 'alice', 'bob')) as [Bot, Bot];
  const [x, y] = PATH[0] as Point;
  expect(world.command(`teleport alice ${x + 4} ${y + 2} 0 ${ROAD}`)).toMatchObject({ ok: true });
  await alice.waitFor(() => alice.mapId() === ROAD);
  const road = copyOf(world, alice);
  const coach = world.server.modules.use('coach');
  while (coach.status(road) === undefined) await world.advance({ ticks: 1 });
  return { alice, road, coach };
}

scenario('night 1 places 2 branches, closes 5 gates and stocks 6 offices, on each copy of the road', async (t) => {
  const world = await t.startGame(game);
  await world.bot('alice');
  const crew = world.server.world.instances.create(ROAD as MapInstance['mapId'], 'crew');
  for (const road of [world.instance(ROAD) as MapInstance, crew]) {
    expect(world.server.modules.use('run').card(road).name).toBe('A Fine Night');
    expect(setOutOn(world, road)).toEqual({ branches: [480, 1070], gates: FIVE_CLOSED, bags: [1, 1, 1, 1, 1, 1] });
  }
});

scenario('R29: the practice card has gates and bags, no branches, and a coach at 360 ms a tile', async (t) => {
  const world = await startWith(t.startGame, 'night-mail:practice');
  expect(setOutOn(world)).toEqual({ branches: [], gates: FIVE_CLOSED, bags: [1, 1, 1, 1, 1, 1] });
  const { road, coach } = await ride(world);
  // 100 tiles of 360 ms are 720 ticks of 50.
  await world.advance({ ticks: 719 });
  expect(coach.status(road)?.tile).toBe(99);
  await world.advance({ ticks: 1 });
  expect(coach.status(road)?.tile).toBe(100);
});

scenario('a card sets the lantern, the pace and the branch sites', async (t) => {
  const world = await startWith(t.startGame, { lanternRadius: 3, paceMs: 200, branchSites: ['branch_site_2'] });
  expect(setOutOn(world).branches).toEqual([620]);
  const { alice, road, coach } = await ride(world);
  expect(alice.self().get(LightSource)?.radius).toBe(3);
  await world.advance({ ticks: 40 });
  expect(coach.status(road)?.tile).toBe(10);
});

scenario('what a card leaves out is not on the road: no gate stops the coach and it has no bags', async (t) => {
  const world = await startWith(t.startGame, { features: [], branchSites: [], paceMs: 50 });
  expect(setOutOn(world)).toEqual({ branches: [], gates: [], bags: [0, 0, 0, 0, 0, 0] });
  const { road, coach } = await ride(world);
  expect(world.server.modules.use('run').coachBags(road)).toMatchObject({ waiting: [] });
  while (coach.status(road)?.state === 'moving') await world.advance({ ticks: 1 });
  expect(coach.status(road)).toMatchObject({ state: 'arrived', tile: PATH.length - 1 });
});
