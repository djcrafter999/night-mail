import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createAudio } from '@flagstone-engine/audio/client';
import { PlaySound } from '@flagstone-engine/audio/shared';
import { headlessClient } from '@flagstone-engine/client';
import { type FloorPoint, type MapInstance, Position } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect, test } from 'vitest';
import { PATH, type Point } from '../map-scripts/post_road.ts';
import type {} from '../modules/coach/shared.ts';
import type {} from '../modules/roadworks/shared.ts';
import { CLOCK_STRIKES_MS } from '../modules/run/shared.ts';
import { sharedRoad } from '../modules/shared/test_road.ts';

type Bot = Awaited<ReturnType<TestWorld['bot']>>;

const game = fileURLToPath(new URL('..', import.meta.url));
const ROAD = 'night-mail:post_road';
/** 50 ms ticks. */
const SECOND = 20;
const HOOVES = 2 * SECOND;
/** No horn call is longer than this. */
const CALL = SECOND;

const roadTile = (n: number): Point => PATH[n] as Point;
const count = (bot: Bot, name: string): number => bot.events().filter((e) => e.name === name).length;
const horns = (bot: Bot): string[] =>
  bot.events().flatMap((e) => (e.name === PlaySound.name ? [PlaySound.schema.parse(e.data).id.replace('night-mail:horn_', '')] : []));

/** Alice beside road tile `at`, on a road with no gates or branches. */
async function openRoad(world: TestWorld, at: number) {
  const alice = await world.bot('alice', { history: 40_000 });
  const road = world.instance(ROAD) as MapInstance;
  const coach = world.server.modules.use('coach');
  const roadworks = world.server.modules.use('roadworks');
  for (const gate of roadworks.gates(road)) roadworks.clear(road, gate.tiles);
  for (const { entity } of roadworks.branches(road)) roadworks.clearBranch(road, entity);
  const [x, y] = roadTile(at);
  expect(world.command(`teleport alice ${x} ${y + 3} 0 ${ROAD}`)).toMatchObject({ ok: true });
  await alice.waitFor(() => alice.mapId() === ROAD);
  return { alice, road, coach, roadworks };
}

scenario('the hooves are held back while a horn call plays, and sound at the leaders the rest of the time', async (t) => {
  for (const paceMs of [300, 240]) {
    const world = await sharedRoad(t.startGame(game));
    const { alice, road, coach, roadworks } = await openRoad(world, 200);
    // On the way are the gate call for Hartle Bar, at tile 90, the village call for Mossford, at 300, and at last a block.
    const [bx, by] = roadTile(400);
    roadworks.block(road, [{ x: bx, y: by, floor: 0 }]);
    const calls: { call: string; tick: number }[] = [];
    const hooves: number[] = [];
    coach.startOnRoad(road, paceMs);
    const left = road.tick + 1;
    while (coach.status(road)?.state === 'moving') {
      await world.advance({ ticks: 1 });
      const tick = road.tick - left;
      for (const call of horns(alice).slice(calls.length)) calls.push({ call, tick });
      if (count(alice, 'coach:hooves') === hooves.length) continue;
      hooves.push(tick);
      const [x, y] = roadTile(coach.status(road)?.tile ?? NaN);
      expect(alice.events().findLast((e) => e.name === 'coach:hooves')?.data).toEqual({ at: { x, y, floor: 0 } });
    }
    expect(new Set(calls.map((c) => c.call))).toEqual(new Set(['plain', 'gate', 'village', 'alarm']));
    for (const { call, tick } of calls)
      expect(hooves.filter((h) => h < tick + CALL && h + HOOVES > tick), `hooves over the ${call} call at ${tick}`).toEqual([]);
    // They never overlap one another, and fill six of the eight seconds between two plain calls.
    expect(Math.min(...hooves.slice(1).map((h, i) => h - (hooves[i] as number)))).toBe(HOOVES);
    expect(hooves.filter((h) => h < 8 * SECOND)).toEqual([1, 3, 5].map((s) => s * SECOND));
  }
});

scenario('R3, R4: the clock strikes before the coach leaves, and halting hooves are heard once when it is stopped', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { alice, road, coach, roadworks } = await openRoad(world, 20);
  const [bx, by] = roadTile(40);
  roadworks.block(road, [{ x: bx, y: by, floor: 0 }]);
  while (count(alice, 'run:clockStrikes') === 0) await world.advance({ ticks: 1 });
  const struck = road.tick;
  expect(coach.status(road)).toBeUndefined();
  while (horns(alice).length === 0) await world.advance({ ticks: 1 });
  expect(road.tick - struck).toBe((CLOCK_STRIKES_MS / 1000) * SECOND);

  await world.advance({ seconds: 30 });
  expect(coach.status(road)?.state).toBe('stopped');
  const heard = ['run:clockStrikes', 'coach:stopped', 'coach:arrived'].map((name) => count(alice, name));
  expect(heard).toEqual([1, 1, 0]);
  const hooves = count(alice, 'coach:hooves');
  await world.advance({ seconds: 5 });
  expect(count(alice, 'coach:hooves')).toBe(hooves);
});

scenario('a coach that reaches the end of its road is cheered once', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { alice, road, coach } = await openRoad(world, 20);
  const path: FloorPoint[] = PATH.slice(0, 30).map(([x, y]) => ({ x, y, floor: 0 }));
  coach.start(road, { path, paceMs: 300 });
  await world.advance({ seconds: 15 });
  expect(coach.status(road)?.state).toBe('arrived');
  expect([count(alice, 'coach:arrived'), count(alice, 'coach:stopped')]).toEqual([1, 0]);
});

test("the run's sounds are heard all over the road, and the hooves only near the coach", () => {
  const names = ['hooves', 'run_start', 'run_finish', 'coach_stopped'];
  const sounds = Object.fromEntries(
    names.map((name) => [`night-mail:${name}`, JSON.parse(readFileSync(`${game}/content/sounds/${name}.json`, 'utf8')) as unknown]),
  );
  /** What a browser plays, and how loudly, for an event `distance` tiles away. */
  const heard = (event: string, distance: number): [file: string, gain: number][] => {
    const played: [string, number][] = [];
    const audio = createAudio(() => ({
      unlocked: true,
      unlock() {},
      play: (file, { gain }) => {
        played.push([file, gain]);
        return { setGain() {}, stop() {}, ended: true };
      },
      setVolume() {},
      preload() {},
    }));
    const client = headlessClient({ content: { tickRate: 20, content: { sounds } } as never, modules: [[audio, {}]] });
    client.receive({
      t: 'enter',
      mapId: ROAD,
      instance: ROAD,
      self: 1,
      tick: 1,
      map: { width: 640, height: 192, tileSize: 32, floors: [0], tilesets: [], layers: [], properties: {} },
      entities: [{ id: 1, c: { [Position.id]: { x: 20, y: 20, floor: 0, facing: 'south' } } }],
      chunkRefs: [],
    });
    client.receive({ t: 'event', name: event, data: { at: { x: 20 + distance, y: 20, floor: 0 } } });
    return played;
  };
  for (const [event, file] of [
    ['run:clockStrikes', 'run_start.ogg'],
    ['coach:arrived', 'run_finish.ogg'],
    ['coach:stopped', 'coach_stopped.ogg'],
  ] as const)
    expect(heard(event, 500), event).toEqual([[file, 1]]);
  const [[file, near = 0] = []] = heard('coach:hooves', 2);
  const [[, far = 0] = []] = heard('coach:hooves', 18);
  expect(file).toBe('hooves.ogg');
  expect(near).toBeGreaterThan(far);
  expect(far).toBeGreaterThan(0);
  expect(heard('coach:hooves', 24)).toEqual([]);
});
