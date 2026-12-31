import { fileURLToPath } from 'node:url';
import type { EntityId } from '@flagstone-engine/schema';
import { Position } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { PATH } from '../map-scripts/post_road.ts';
import { YARD_PLACES } from '../map-scripts/yard.ts';
import { forksOf } from '../modules/coach/path.ts';
import type {} from '../modules/coach/shared.ts';
import type {} from '../modules/roadworks/shared.ts';
import { CrewsBoardOpened, NightBoardView, Progress, RunEnded } from '../modules/run/shared.ts';
import { copyOf, crewOf } from '../modules/shared/test_road.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const YARD = 'night-mail:yard';
const ROAD = 'night-mail:post_road';
type Bot = Awaited<ReturnType<TestWorld['bot']>>;

const idOf = (bot: Bot): EntityId => bot.self().id as EntityId;
const progressOf = (world: TestWorld, bot: Bot) => copyOf(world, bot).entities.get(idOf(bot), Progress);
const resultsOf = (bot: Bot) => bot.events().flatMap((e) => (e.name === RunEnded.name ? [RunEnded.schema.parse(e.data)] : []));

/** Alice and Bob on the road for night 1, with the coach just gone and every gate and branch out of its way. */
async function onTheRoad(world: TestWorld) {
  const [alice, bob] = (await crewOf(world, 'alice', 'bob')) as [Bot, Bot];
  expect(world.command('run:night alice 1').ok).toBe(true);
  for (const bot of [alice, bob]) await bot.waitFor(() => bot.mapId() === ROAD);
  const road = copyOf(world, alice);
  const { coach, roadworks, run } = {
    coach: world.server.modules.use('coach'),
    roadworks: world.server.modules.use('roadworks'),
    run: world.server.modules.use('run'),
  };
  for (const { tiles } of roadworks.gates(road)) roadworks.clear(road, tiles);
  while (coach.status(road) === undefined) await world.advance({ ticks: 1 });
  await world.advance({ ticks: 2 });
  expect(world.command('roadworks:branches alice clear').ok).toBe(true);
  return { alice, bob, road, coach, run };
}

scenario('each admin command is refused to a player and a moderator, does nothing for them, and works for an admin', async (t) => {
  const world = await t.startGame(game);
  const { alice, bob, road, coach } = await onTheRoad(world);
  const mod = await world.bot('mod', { token: world.tokenFor('mod', 'moderator') });
  const boss = await world.bot('boss', { token: world.tokenFor('boss', 'admin') });
  // Each could be done now: Mod waits in the yard, and Alice is on a run.
  const lines = ['run:night mod 5', 'run:coach alice 1000', 'run:open alice 4', 'run:end alice'];
  for (const bot of [alice, bob, mod])
    for (const line of lines) {
      const [name] = line.split(' ');
      expect(await bot.command(line)).toMatchObject({ ok: false, output: `${name} needs the admin role.` });
    }
  await world.advance({ seconds: 1 });
  expect(mod.mapId()).toBe(YARD);
  expect(coach.status(road)).toMatchObject({ state: 'moving' });
  expect(coach.status(road)?.moved).toBeUndefined();
  expect(coach.status(road)?.tile).toBeLessThan(50);
  expect(progressOf(world, alice)?.opened ?? []).toEqual([]);
  // Nor does help tell them of the commands.
  expect((await alice.command('help')).output).not.toContain('run:');

  for (const line of lines) expect(await boss.command(line), line).toMatchObject({ ok: true });
});

scenario('run:night takes the whole crew to the road for a night that is not open to them, and only that once', async (t) => {
  const world = await t.startGame(game);
  const [alice, bob] = (await crewOf(world, 'alice', 'bob')) as [Bot, Bot];
  const carol = await world.bot('carol');
  // Bob does not lead: any member's name will do.
  expect(world.command('run:night bob 4')).toMatchObject({ ok: true, output: expect.stringContaining("bob's crew of 2") });
  for (const bot of [alice, bob]) await bot.waitFor(() => bot.mapId() === ROAD);
  const { card } = world.server.modules.use('run');
  expect(card(copyOf(world, alice)).night).toBe(4);
  expect(copyOf(world, bob)).toBe(copyOf(world, alice));
  expect(carol.mapId()).toBe(YARD);
  expect(progressOf(world, alice)?.opened ?? []).toEqual([]);

  expect(world.command('run:night alice 2')).toMatchObject({ ok: false, output: expect.stringContaining('on the road') });
  expect(world.command('run:night carol 7')).toMatchObject({ ok: false, output: expect.stringContaining('Name a night: 1 (') });
  expect(world.command('run:night nobody 1')).toMatchObject({ ok: false });

  // Called off before the coach has left: straight home, without a result.
  expect(world.command('run:end alice').ok).toBe(true);
  for (const bot of [alice, bob]) await bot.waitFor(() => bot.mapId() === YARD);
  expect(resultsOf(alice)).toEqual([]);
  await world.advance({ seconds: 1 });
  // The next run is the board's again, and a player alone can be sent out on a night too.
  expect(alice.self().get(NightBoardView)?.chosen).toBe('night-mail:night_1');
  expect(world.command('run:night carol 2').ok).toBe(true);
  await carol.waitFor(() => carol.mapId() === ROAD);
  expect(card(copyOf(world, carol)).night).toBe(2);
});

scenario('run:coach moves the coach on and back, and it drives on from there', async (t) => {
  const world = await t.startGame(game);
  const { alice, road, coach, run } = await onTheRoad(world);
  const chain = () => (coach.status(road)?.entities ?? []).map((id) => road.entities.get(id, Position));
  const at = (tile: number) => ({ x: PATH[tile]?.[0], y: PATH[tile]?.[1] });
  for (const tile of [500, 200]) {
    expect(world.command(`run:coach alice ${tile}`).ok).toBe(true);
    expect(chain()).toMatchObject([at(tile), at(tile - 1), at(tile - 2)]);
    await world.advance({ seconds: 3 });
    expect(coach.status(road)).toMatchObject({ state: 'moving', tile: tile + 10, moved: true });
  }
  expect(run.crew(road).map(({ name }) => name).sort()).toEqual(['alice', 'bob']);

  // Whoever stands there is bowled over (R6).
  const [x, y] = PATH[300] as readonly [number, number];
  expect(world.command(`coach:put alice ${x},${y}`).ok).toBe(true);
  expect(world.command('run:coach alice 300').ok).toBe(true);
  await world.advance({ seconds: 1 });
  expect(alice.events().some((e) => e.name === 'coach:knockedDown')).toBe(true);

  // A block refuses it, and the coach stays on its way.
  const [bx, by] = PATH[700] as readonly [number, number];
  expect(world.command(`roadworks:block alice ${bx},${by}`).ok).toBe(true);
  const before = coach.status(road)?.tile;
  expect(world.command('run:coach alice 701')).toMatchObject({ ok: false, output: expect.stringContaining('blocks the coach') });
  for (const tile of ['-1', '2401', '1.5', 'x', '']) expect(world.command(`run:coach alice ${tile}`).ok, tile).toBe(false);
  expect(coach.status(road)).toMatchObject({ state: 'moving', tile: before });
});

scenario('run:coach settles the forks it passes as they stand, and opens those ahead again', async (t) => {
  const world = await t.startGame(game);
  const { road, coach } = await onTheRoad(world);
  expect(world.command('roadworks:fork alice fork_hobbs low_road').ok).toBe(true);
  const [fork] = forksOf(road.map.meta.properties);
  if (fork === undefined) throw new Error('The road has no fork.');
  const inside = fork.roadTile + 10;
  const leaders = () => road.entities.get(coach.status(road)?.entities[0] as EntityId, Position);
  const ways: unknown[] = [];
  const roadworks = world.server.modules.use('roadworks');
  for (let i = 0; i < 2; i++) {
    // Back before the fork, so that the new bar counts.
    expect(world.command(`run:coach alice ${fork.roadTile - 50}`)).toMatchObject({ ok: true });
    for (const { entity } of roadworks.bars(road)) roadworks.swingBar(road, entity);
    expect(world.command(`run:coach alice ${inside}`)).toMatchObject({ ok: true });
    ways.push(coach.status(road)?.otherWay);
    expect(leaders()).toMatchObject(ways.at(-1) ? { x: fork.path[10]?.x, y: fork.path[10]?.y } : { x: PATH[inside]?.[0], y: PATH[inside]?.[1] });
    await world.advance({ seconds: 2 });
    expect(coach.status(road)?.state).toBe('moving');
  }
  expect([...ways].sort()).toEqual([false, true]);
});

scenario('a run whose coach was moved reaches the quay with a result, but saves nothing and is not on the board or in the log', async (t) => {
  const world = await t.startGame(game);
  const { alice, bob } = await onTheRoad(world);
  expect(world.command('run:coach alice 2390').ok).toBe(true);
  await alice.waitFor(() => resultsOf(alice).length > 0);
  expect(resultsOf(alice)[0]?.stoppedAt).toBeUndefined();
  expect(resultsOf(alice)[0]?.lamp).toBeUndefined();
  for (const bot of [alice, bob]) expect(progressOf(world, bot)?.best ?? {}).toEqual({});
  expect(world.command('run:log').output).toBe('No run has ended yet.');
  expect(world.command('run:coach alice 100').ok).toBe(false);
  expect(world.command('run:end alice')).toMatchObject({ ok: false, output: expect.stringContaining('already over') });
  await alice.waitFor(() => alice.mapId() === YARD, { timeoutTicks: 500 });
  const [x, y] = YARD_PLACES.crewsBoard;
  expect(world.command(`teleport alice ${x} ${y + 1}`).ok).toBe(true);
  await alice.waitFor(() => alice.self().get(Position)?.y === y + 1);
  expect(await alice.intent('roadworks:action', {})).toEqual({ ok: true });
  const boards = () => alice.events().flatMap((e) => (e.name === CrewsBoardOpened.name ? [CrewsBoardOpened.schema.parse(e.data)] : []));
  await alice.waitFor(() => boards().length > 0);
  expect(Object.values(boards()[0]?.nights ?? {}).flatMap((classes) => Object.values(classes).flat())).toEqual([]);
});

scenario('run:end stops the coach where it is, shows the result and sends the crew home', async (t) => {
  const world = await t.startGame(game);
  const { alice, bob, road, coach } = await onTheRoad(world);
  expect(world.command('run:end bob').ok).toBe(true);
  await world.advance({ seconds: 1 });
  expect(coach.status(road)).toMatchObject({ state: 'stopped', stoppedAt: 'the roadside' });
  for (const bot of [alice, bob]) expect(resultsOf(bot)).toMatchObject([{ stoppedAt: 'the roadside' }]);
  // The log counts it, as a run that was stopped.
  expect(world.command('run:log').output).toContain('the roadside, road tile');
  for (const bot of [alice, bob]) await bot.waitFor(() => bot.mapId() === YARD, { timeoutTicks: 500 });
  expect(world.command('run:end bob')).toMatchObject({ ok: false, output: expect.stringContaining('not on the road') });
});

scenario('run:open opens one night to one character for good, also after a restart', async (t) => {
  const world = await t.startGame(game);
  const alice = await world.bot('alice');
  const bob = await world.bot('bob');
  expect(world.command('run:open alice 3').ok).toBe(true);
  expect(world.command('run:open alice 3')).toMatchObject({ ok: false, output: expect.stringContaining('already open') });
  expect(world.command('run:open alice 1').ok).toBe(false);
  expect(world.command('run:open alice 9').ok).toBe(false);
  await world.advance({ seconds: 1 });
  expect(alice.self().get(NightBoardView)?.open).toEqual(['night-mail:night_1', 'night-mail:night_3']);
  expect(bob.self().get(NightBoardView)?.open).toEqual(['night-mail:night_1']);
  world.restart();
  const again = await world.bot('alice');
  expect(progressOf(world, again)).toEqual({ opened: [3], best: {} });
});
