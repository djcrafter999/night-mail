import { fileURLToPath } from 'node:url';
import type { EntityId } from '@flagstone-engine/schema';
import { type MapInstance, Position } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { PATH, type Point } from '../map-scripts/post_road.ts';
import type {} from '../modules/coach/shared.ts';
import type {} from '../modules/roadworks/shared.ts';
import { Progress } from '../modules/run/shared.ts';
import { copyOf, crewOf } from '../modules/shared/test_road.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const ROAD = 'night-mail:post_road';
const [NIGHT_1, NIGHT_2] = ['night-mail:night_1', 'night-mail:night_2'];
const PACE_MS = 100;
type Bot = Awaited<ReturnType<TestWorld['bot']>>;

interface Run {
  readonly names: readonly string[];
  readonly card?: string;
  /** What is left on the road to stop the coach. */
  readonly stop?: 'Quay Bar' | 'branch';
  readonly aboard: number;
}

function log(world: TestWorld): string {
  const { ok, output } = world.command('run:log') as { ok: boolean; output: string };
  expect(ok).toBe(true);
  return output;
}

/** The cells of the table's row for a night and crew size, after those two. */
const rowOf = (text: string, night: string, crew: number): number[] | undefined => {
  const line = text.split('\n\n')[0]?.split('\n').find((l) => new RegExp(`^${night} +${crew} `).test(l));
  return line?.slice(night.length).trim().split(/ +/).slice(1).map(Number);
};

/** Crews go out at the same time, each on its own road with a quick coach. Resolves when all the runs are over. */
async function play(world: TestWorld, runs: readonly Run[]): Promise<void> {
  const { modules } = world.server;
  const [coach, roadworks, run, inventory] = [modules.use('coach'), modules.use('roadworks'), modules.use('run'), modules.use('inventory')];
  const [x, y] = PATH[30] as Point;
  const out: { bots: Bot[]; road: MapInstance; stop: Run['stop']; aboard: number }[] = [];
  for (const { names, card, stop, aboard } of runs) {
    const bots = await crewOf(world, ...names);
    const [leader] = bots as [Bot];
    if (card !== undefined) {
      copyOf(world, leader).entities.set(leader.self().id as EntityId, Progress, { opened: [2], best: {} });
      const board = world.server.world.project.maps.get('night-mail:yard' as never)?.entities.find((e) => e.type === 'night_board');
      expect(world.command(`teleport ${leader.name} ${board?.x} ${(board?.y ?? 0) + 1}`)).toMatchObject({ ok: true });
      await leader.waitFor(() => leader.self().get(Position)?.x === board?.x);
      expect(await leader.intent('run:chooseNight', { card })).toEqual({ ok: true });
    }
    for (const [i, bot] of bots.entries()) {
      expect(world.command(`teleport ${bot.name} ${x + i} ${y + 1} 0 ${ROAD}`)).toMatchObject({ ok: true });
      await bot.waitFor(() => bot.mapId() === ROAD);
    }
    out.push({ bots, road: copyOf(world, leader), stop, aboard });
  }
  for (const { road, stop } of out) {
    for (const { name, tiles } of roadworks.gates(road)) if (name !== stop) roadworks.clear(road, tiles);
    coach.startOnRoad(road, PACE_MS);
  }
  await world.advance({ ticks: 2 });
  for (const { road, stop } of out) {
    for (const { entity } of roadworks.branches(road).slice(stop === 'branch' ? 1 : 0)) roadworks.clearBranch(road, entity);
    roadworks.putSheep(road, 0);
  }
  while (out.some(({ road }) => (coach.status(road)?.tile ?? 0) < 32)) await world.advance({ ticks: 1 });
  for (const { bots, aboard } of out) {
    const player = (bots[0] as Bot).self().id as EntityId;
    for (let i = 0; i < aboard; i++) {
      inventory.give(player, 'night-mail:bag_up');
      expect(run.throwAboard(player)).toBe(true);
    }
  }
  while (out.some(({ road }) => coach.status(road)?.state === 'moving')) await world.advance({ ticks: 1 });
  await world.advance({ ticks: 1 });
}

scenario('after ten bot runs run:log prints a table by night and crew size, without a name, also after a restart', async (t) => {
  const world = await t.startGame(game);
  expect(log(world)).toBe('No run has ended yet.');
  // Players without the admin role cannot read it.
  expect(await (await world.bot('zed')).command('run:log')).toMatchObject({ ok: false });
  const runs: Run[] = [
    { names: ['ada', 'abe'], aboard: 2 },
    { names: ['bea', 'bob'], aboard: 3 },
    { names: ['cat', 'cal'], aboard: 1, stop: 'Quay Bar' },
    { names: ['dot', 'dan'], aboard: 0, stop: 'Quay Bar' },
    { names: ['eve', 'eli'], aboard: 0, stop: 'branch' },
    { names: ['fay', 'fox', 'flo', 'fin', 'fred'], aboard: 4 },
    { names: ['gus', 'gil', 'gem', 'gwen', 'glen'], aboard: 1 },
    { names: ['hal', 'hob'], aboard: 5, card: NIGHT_2 },
    { names: ['ivy', 'ida'], aboard: 1, card: NIGHT_2, stop: 'Quay Bar' },
    { names: ['jo'], aboard: 2 },
  ];
  await play(world, runs);
  const text = log(world);
  console.log(text);

  // Runs, at the quay, stopped, bags, aboard, delivered. What the guard flung may be lost by the end or not yet.
  expect(rowOf(text, 'A Fine Night', 2)?.slice(0, 6)).toEqual([5, 2, 3, 60, 6, 0]);
  expect(rowOf(text, 'A Fine Night', 5)?.slice(0, 6)).toEqual([2, 2, 0, 36, 5, 0]);
  expect(rowOf(text, 'Lambing Night', 2)?.slice(0, 6)).toEqual([2, 1, 1, 24, 6, 0]);
  expect(rowOf(text, 'Practice Run', 1)?.slice(0, 6)).toEqual([1, 1, 0, 12, 2, 0]);
  for (const [night, crew] of [['A Fine Night', 2], ['A Fine Night', 5], ['Lambing Night', 2], ['Practice Run', 1]] as const) {
    const [, , , bags = 0, aboard = 0, delivered = 0, lost = 0, left = 0] = rowOf(text, night, crew) ?? [];
    expect(aboard + delivered + lost + left).toBe(bags);
    expect(left).toBeGreaterThanOrEqual(0);
  }
  expect(text).toMatch(/A Fine Night +2 +2 {2}Quay Bar, road tile 2320\n/);
  expect(text).toMatch(/A Fine Night +2 +1 {2}a fallen branch, road tile 480\n/);
  expect(text).toMatch(/Lambing Night +2 +1 {2}Quay Bar, road tile 2320/);

  for (const { names } of runs) for (const name of names) expect(text).not.toMatch(new RegExp(`\\b${name}\\b`, 'i'));

  world.restart();
  expect(log(world)).toBe(text);
});

scenario('run:log keeps the shortest time a gate had stood open before the horses came to it', async (t) => {
  const world = await t.startGame(game);
  const { modules } = world.server;
  const [coach, roadworks] = [modules.use('coach'), modules.use('roadworks')];
  const tightest = async (names: string[], leadAt: number): Promise<number> => {
    const [bot] = (await crewOf(world, ...names)) as [Bot];
    const [bar] = world.server.world.project.maps.get(ROAD as never)?.entities.filter((e) => e.type === 'toll_gate') ?? [];
    for (const name of names) {
      expect(world.command(`teleport ${name} ${(bar?.x ?? 0) + (name === bot.name ? 0 : 1)} ${(bar?.y ?? 0) + 1} 0 ${ROAD}`)).toMatchObject({ ok: true });
    }
    await bot.waitFor(() => bot.mapId() === ROAD);
    const road = copyOf(world, bot);
    const gate = () => roadworks.gates(road).find(({ name }) => name === 'Hartle Bar');
    coach.startOnRoad(road, PACE_MS);
    while ((coach.status(road)?.tile ?? 0) < leadAt) await world.advance({ ticks: 1 });
    expect(await bot.intent('roadworks:action', {})).toEqual({ ok: true });
    while (gate()?.state !== 'open') await world.advance({ ticks: 1 });
    const openedAt = road.tick;
    while ((coach.status(road)?.tile ?? 0) < 149) await world.advance({ ticks: 1 });
    const seconds = (road.tick - openedAt) / world.server.world.tickRate;
    // Nettle Bar stays shut and ends the run.
    while (coach.status(road)?.state === 'moving') await world.advance({ ticks: 1 });
    await world.advance({ ticks: 1 });
    return seconds;
  };
  const shown = () => Number(/Hartle Bar\n.* (\S+)$/.exec(log(world))?.[1]);
  const easy = await tightest(['alice', 'bob'], 5);
  expect(Math.abs(shown() - easy)).toBeLessThanOrEqual(0.1);
  // The keeper takes 8 seconds, which is 80 road tiles for this coach.
  const tight = await tightest(['carol', 'dan'], 62);
  expect(tight).toBeLessThan(easy);
  expect(Math.abs(shown() - tight)).toBeLessThanOrEqual(0.1);
  const again = await tightest(['erin', 'finn'], 20);
  expect(again).toBeGreaterThan(tight);
  expect(Math.abs(shown() - tight)).toBeLessThanOrEqual(0.1);
  expect(rowOf(log(world), 'A Fine Night', 2)?.slice(0, 3)).toEqual([3, 0, 3]);
});
