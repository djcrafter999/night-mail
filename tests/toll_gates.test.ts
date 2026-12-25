import { fileURLToPath } from 'node:url';
import type { EntityId } from '@flagstone-engine/schema';
import type { FloorPoint, MapInstance } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { PATH, type Point, tollBar } from '../map-scripts/post_road.ts';
import { CHAIN_LENGTH } from '../modules/coach/shared.ts';
import { botOnField } from '../modules/shared/test_field.ts';
import type {} from '../modules/roadworks/shared.ts';
import { sharedRoad } from '../modules/shared/test_road.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const ROAD = 'night-mail:post_road';
const HARTLE = 150;
const BARS = [
  ['hartle_bar', 'Hartle Bar', HARTLE],
  ['nettle_bar', 'Nettle Bar', 650],
  ['half_way_bar', 'Half-Way Bar', 1200],
  ['crowle_bar', 'Crowle Bar', 1700],
  ['quay_bar', 'Quay Bar', 2320],
] as const;
const WAKE = 8 * 20;
const OPEN = 45 * 20;
type Bot = Awaited<ReturnType<TestWorld['bot']>>;

const path: FloorPoint[] = PATH.map(([x, y]) => ({ x, y, floor: 0 }));

async function put(world: TestWorld, bot: Bot, [x, y]: Point): Promise<void> {
  expect(world.command(`teleport ${bot.name} ${x} ${y} 0 ${ROAD}`)).toMatchObject({ ok: true });
  await bot.waitFor(() => bot.mapId() === ROAD && bot.self().x === x && bot.self().y === y);
}

/** The tile on the verge in front of a bar's bell. */
const beside = (bar: Parameters<typeof tollBar>[0]): Point => [tollBar(bar).bell[0] - 1, tollBar(bar).bell[1]];

/** Alice beside Hartle Bar's bell, and what a test needs to follow its gate. */
async function atHartle(world: TestWorld) {
  const alice = await world.bot('alice');
  await put(world, alice, beside('hartle_bar'));
  const road = world.instance(ROAD) as MapInstance;
  const roadworks = world.server.modules.use('roadworks');
  const coach = world.server.modules.use('coach');
  const gate = () => {
    const found = roadworks.gates(road).find((g) => g.roadTile === HARTLE);
    if (found === undefined) throw new Error('Hartle Bar has no gate.');
    // The state and the three tiles must always agree.
    for (const { x, y } of found.tiles) expect(road.grid.blocksMove(x, y), `${x},${y}`).toBe(found.state !== 'open');
    return found;
  };
  return {
    alice,
    road,
    coach,
    gate,
    ring: () => alice.intent('roadworks:action', {}),
    /** Runs until the gate is in `state`, and returns the tick of the change. */
    until: async (state: string, atMost: number): Promise<number> => {
      for (let i = 0; i < atMost; i++) {
        if (gate().state === state) return road.tick;
        await world.advance({ ticks: 1 });
      }
      throw new Error(`The gate was still ${gate().state} after ${atMost} ticks.`);
    },
    /** Runs until the leaders stand on a road tile. */
    coachAt: async (tile: number): Promise<void> => {
      for (let i = 0; i < 20_000 && (coach.status(road)?.tile ?? 0) < tile; i++) await world.advance({ ticks: 1 });
      expect(coach.status(road)?.tile).toBe(tile);
    },
  };
}

scenario('R13: every toll gate is closed at the start, right across the road, with its keeper in the lodge', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const bot = await world.bot('alice');
  const road = world.instance(ROAD) as MapInstance;
  const gates = world.server.modules.use('roadworks').gates(road);
  expect(gates.map((g) => [g.name, g.roadTile, g.state])).toEqual(BARS.map(([, name, at]) => [name, at, 'closed']));
  for (const [bar, , at] of BARS) {
    const [x, y] = PATH[at] as Point;
    for (const dx of [-1, 0, 1]) expect(road.grid.blocksMove(x + dx, y), `${bar} ${dx}`).toBe(true);
    // A runner can still go round by the verge.
    for (const dx of [-2, 2]) expect(road.grid.blocksMove(x + dx, y), `${bar} ${dx}`).toBe(false);
    await put(world, bot, beside(bar));
    const { keeper } = tollBar(bar);
    expect(bot.entities().filter((e) => e.name === 'Mr Slow').map((e) => [e.x, e.y])).toEqual([keeper]);
  }
});

scenario('R13: a bell is rung from an adjacent tile only, and wakes only its own keeper', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { alice, road, gate, ring } = await atHartle(world);
  const [x, y] = beside('hartle_bar');
  await put(world, alice, [x - 1, y]);
  expect(await ring()).toEqual({ ok: false, code: 'nothing_here' });
  expect(gate().state).toBe('closed');
  await put(world, alice, [x, y + 1]);
  expect(await ring()).toEqual({ ok: true });
  expect(world.server.modules.use('roadworks').gates(road).map((g) => g.state)).toEqual(['waking', 'closed', 'closed', 'closed', 'closed']);
});

scenario('R13: the gate opens 8 seconds after the bell, closes after 45 more, and can be rung again', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { alice, road, ring, until } = await atHartle(world);
  // The run's coach would come by and close the gate for good: it is stopped far down the road.
  const [stopX, stopY] = PATH[50] as Point;
  world.server.modules.use('roadworks').block(road, [{ x: stopX, y: stopY, floor: 0 }]);
  for (let round = 0; round < 2; round++) {
    expect(await ring()).toEqual({ ok: true });
    const rung = road.tick;
    // A second pull changes nothing.
    expect(await ring()).toEqual({ ok: false, code: 'gate_waking' });
    const opened = await until('open', WAKE + 5);
    // The bell was rung in the tick that has just run.
    expect(opened - rung).toBe(WAKE);
    expect(await ring()).toEqual({ ok: false, code: 'gate_open' });
    expect((await until('closed', OPEN + 5)) - opened).toBe(OPEN);
  }
  await world.advance({ ticks: 1 });
  const seen = alice.events().filter((e) => e.name.startsWith('roadworks:'));
  expect(seen.map((e) => e.name)).toEqual(
    [0, 1].flatMap(() => ['roadworks:bellRung', 'roadworks:gateMoved', 'roadworks:gateMoved']),
  );
  const [x, y] = PATH[HARTLE] as Point;
  expect(seen[1]?.data).toMatchObject({ open: true, at: { x, y, floor: 0 } });
});

scenario('R13: the gate waits for the coach within 10 road tiles, and closes for good once the body has passed', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { road, coach, gate, ring, until, coachAt } = await atHartle(world);
  // At a tile a second, 8 + 45 seconds from road tile 87 end with the leaders on road tile 140.
  coach.start(road, { path, paceMs: 1000 });
  await coachAt(HARTLE - 63);
  expect(await ring()).toEqual({ ok: true });
  const opened = await until('open', WAKE + 5);
  await world.advance({ ticks: opened + OPEN + 1 - road.tick });
  expect(coach.status(road)?.tile).toBe(HARTLE - 10);
  expect(gate().state).toBe('open');

  // Open while any of the three is on it, and closed on the tick the body has left it.
  const body = CHAIN_LENGTH - 1;
  await coachAt(HARTLE + body);
  expect(gate().state).toBe('open');
  while (coach.status(road)?.tile === HARTLE + body) {
    expect(gate().state).toBe('open');
    await world.advance({ ticks: 1 });
  }
  expect(gate().state).toBe('closed');
  expect(await ring()).toEqual({ ok: false, code: 'coach_has_passed' });
  await world.advance({ seconds: 10 });
  expect(gate().state).toBe('closed');
  // The coach went on unharmed.
  expect(coach.status(road)?.state).toBe('moving');
});

scenario('R13: the gate closes on time while the coach is 11 road tiles away, and stops it', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { road, coach, gate, ring, until } = await atHartle(world);
  expect(await ring()).toEqual({ ok: true });
  const opened = await until('open', WAKE + 5);
  // The leaders stand on road tile 139 from 137 steps on: be there when the 45 seconds end.
  const pace = 300;
  const steps = HARTLE - 11 - (CHAIN_LENGTH - 1);
  await world.advance({ ticks: opened + OPEN - 3 - (steps * pace) / 50 - road.tick });
  coach.start(road, { path, paceMs: pace });
  expect((await until('closed', OPEN)) - opened).toBe(OPEN);
  expect(coach.status(road)?.tile).toBe(HARTLE - 11);
  await world.advance({ seconds: 5 });
  expect(gate().state).toBe('closed');
  expect(coach.status(road)).toMatchObject({ tile: HARTLE - 1, state: 'stopped' });
});

scenario('R13: a gate opened early is closed as soon as the body has passed, before its 45 seconds are up', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { road, coach, gate, ring, until, coachAt } = await atHartle(world);
  coach.start(road, { path, paceMs: 300 });
  await coachAt(HARTLE - 40);
  expect(await ring()).toEqual({ ok: true });
  const opened = await until('open', WAKE + 5);
  await coachAt(HARTLE + CHAIN_LENGTH);
  expect(gate().state).toBe('closed');
  expect(road.tick - opened).toBeLessThan(OPEN);
});

scenario('R13: each copy of the road has its own gates', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { road, ring, until } = await atHartle(world);
  const copy = world.server.world.instances.create(ROAD as MapInstance['mapId'], 'crew');
  const states = (instance: MapInstance) => world.server.modules.use('roadworks').gates(instance).map((g) => g.state);
  expect(states(copy)).toEqual(['closed', 'closed', 'closed', 'closed', 'closed']);
  expect(await ring()).toEqual({ ok: true });
  await until('open', WAKE + 5);
  expect(states(road)).toEqual(['open', 'closed', 'closed', 'closed', 'closed']);
  expect(states(copy)).toEqual(['closed', 'closed', 'closed', 'closed', 'closed']);
  const [x, y] = PATH[HARTLE] as Point;
  expect(copy.grid.blocksMove(x, y)).toBe(true);
});

scenario('the action key uses the nearest feature, and only within 1 tile', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const alice = await botOnField(world, 'alice');
  const used: [string, EntityId][] = [];
  const feature = (name: string, x: number, y: number, code?: string) => ({
    at: { x, y, floor: 0 },
    use: (player: EntityId) => {
      used.push([name, player]);
      return code;
    },
  });
  world.server.modules.use('roadworks').features((instance) =>
    instance.mapId === 'night-mail:test' ? [feature('corner', 5, 6), feature('side', 5, 5, 'worn_out')] : [],
  );
  const self = alice.self().id as EntityId;
  expect(await alice.intent('roadworks:action', {})).toEqual({ ok: false, code: 'nothing_here' });
  expect(await alice.moveTo(4, 5)).toEqual({ ok: true });
  expect(await alice.intent('roadworks:action', {})).toEqual({ ok: false, code: 'worn_out' });
  expect(await alice.moveTo(4, 7)).toEqual({ ok: true });
  expect(await alice.intent('roadworks:action', {})).toEqual({ ok: true });
  expect(used).toEqual([
    ['side', self],
    ['corner', self],
  ]);
});
