import { fileURLToPath } from 'node:url';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect, test } from 'vitest';
import type { Point } from '../map-scripts/post_road.ts';
import { YARD_GATE } from '../map-scripts/yard.ts';
import { nextStep, type Practice, RING_FROM, towards } from '../modules/calls/guide_steps.ts';
import { Guide } from '../modules/calls/shared.ts';
import { CHAIN_LENGTH } from '../modules/coach/shared.ts';
import { RunEnded } from '../modules/run/shared.ts';
import { copyOf, crewOf } from '../modules/shared/test_road.ts';
import { followTheGuide } from './newcomer.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const ROAD = 'night-mail:post_road';
const YARD = 'night-mail:yard';
type Bot = Awaited<ReturnType<TestWorld['bot']>>;
const lineOf = (bot: Bot) => bot.self().get(Guide);

/** Walks out through the yard gate. */
async function goOut(bot: Bot): Promise<void> {
  await bot.moveTo(...(YARD_GATE[1] as Point));
  await bot.waitFor(() => bot.mapId() === ROAD);
}

scenario('R29: a new player who only does what the line says brings in every bag, and is told how to go on', async (t) => {
  const world = await t.startGame(game);
  const alice = await world.bot('alice', { history: 40_000 });
  await world.advance({ seconds: 1 });
  // East and a little south of where she stands.
  expect(lineOf(alice)).toMatchObject({ text: expect.stringContaining('Go out by the yard gate'), toward: 0 });
  await goOut(alice);
  await world.advance({ seconds: 1 });
  expect(lineOf(alice)?.text).toContain('Run on to Hartle Bar');

  const road = copyOf(world, alice);
  const coach = world.server.modules.use('coach');
  const seen = await followTheGuide({
    line: async () => lineOf(alice)?.text ?? '',
    at: async () => [alice.self().x, alice.self().y],
    walk: async (tiles) => {
      for (const [x, y] of tiles) expect(await alice.moveTo(x, y), `to ${x},${y}: ${lineOf(alice)?.text}`).toEqual({ ok: true });
    },
    act: async () => void (await alice.intent('roadworks:action', {})),
    wait: async () => void (await world.advance({ ticks: 5 })),
    coachBeside: async () => {
      const body = alice.entities().find((e) => e.id === coach.status(road)?.entities[CHAIN_LENGTH - 1]);
      return body !== undefined && Math.abs(body.x - alice.self().x) <= 1 && Math.abs(body.y - alice.self().y) <= 1;
    },
  });
  const ended = RunEnded.schema.parse(alice.events().find((e) => e.name === RunEnded.name)?.data);
  expect(ended, seen.join('\n')).toMatchObject({ practice: true, aboard: 6, delivered: 6, cleanSwaps: 6, lost: 0, score: 170 });

  await alice.waitFor(() => alice.mapId() === YARD, { timeoutTicks: 500 });
  await world.advance({ seconds: 1 });
  expect(lineOf(alice)?.text).toContain('make a crew');
});

scenario('the line is for new players: a crew is sent to the board and is told nothing on the road', async (t) => {
  const world = await t.startGame(game);
  const [alice, bob] = (await crewOf(world, 'alice', 'bob')) as [Bot, Bot];
  await world.advance({ seconds: 1 });
  expect(lineOf(alice)?.text).toMatch(/^Pick the night/);
  expect(lineOf(bob)?.text).toMatch(/^alice picks the night/);
  await goOut(alice);
  await world.advance({ seconds: 1 });
  expect(lineOf(alice)).toEqual({ text: '', toward: null });
});

const village = { village: 'mossford', name: 'Mossford', near: 300, far: 360, waiting: true, bags: 1, atPost: false, at: { x: 330, y: -14 } };
const bar = { name: 'Hartle Bar', roadTile: 150, state: 'closed', at: { x: 153, y: 1 } } as const;
const START: Practice = { me: { x: 0, y: 1 }, roadTile: 0, bag: undefined, heard: undefined, coach: undefined, gates: [bar], villages: [village], dropped: [] };
/** A straight road east. */
const STRAIGHT = Array.from({ length: 601 }, (_, x) => ({ x, y: 0 }));

test('at a bell the line says to wait until the coach is near enough, by the last horn call and not by where the coach is', () => {
  const late = { ...bar, roadTile: 400, at: { x: 403, y: 1 } };
  const there = { ...START, me: { x: 402, y: 1 }, roadTile: 402, gates: [late], villages: [], coach: 390 - RING_FROM };
  expect(nextStep({ ...there, heard: 399 - RING_FROM }).text).toMatch(/^Wait here by the bell/);
  expect(nextStep({ ...there, heard: 400 - RING_FROM }).text).toMatch(/^Now! Press E/);
  // The coach is close and has not been heard so near yet: nothing gives it away.
  expect(nextStep({ ...there, coach: 380, heard: 200 }).text).toMatch(/^Wait here by the bell/);
});

test('a bag that was flung is worth fetching from near by, and a shut gate with the coach close comes before any bag', () => {
  const flung = { village: 'mossford', at: { x: 361, y: 2 } };
  const passed = { ...START, me: { x: 335, y: 1 }, roadTile: 335, coach: 370, heard: 362, gates: [], villages: [{ ...village, waiting: false, bags: 0 }], dropped: [flung] };
  expect(nextStep(passed).text).toContain("Mossford's bag lies on the ground");
  expect(nextStep({ ...passed, me: { x: 100, y: 1 }, roadTile: 100 }).text).toContain('Saltwick Quay');
  expect(nextStep({ ...passed, bag: 'up', dropped: [] }).text).toContain('throw your bag aboard');
  expect(nextStep({ ...passed, bag: 'mossford', gates: [{ ...bar, roadTile: 400 }] }).text).toContain('Hartle Bar');
  expect(nextStep({ ...passed, bag: 'mossford', gates: [{ ...bar, roadTile: 500 }] }).text).toContain('post office, in at the door');
});

test('the arrow follows the road to a place far off, points straight at one near by, and is gone when the player is there', () => {
  expect(towards(STRAIGHT, START, nextStep(START))).toBe(0);
  const near = { ...START, gates: [], me: { x: 330, y: 0 }, roadTile: 330 };
  // The office is north of the road.
  expect(towards(STRAIGHT, near, nextStep(near))).toBe(6);
  const carrying = { ...near, bag: 'up' };
  expect(towards(STRAIGHT, carrying, nextStep(carrying))).toBeUndefined();
  const over = { ...near, me: { x: 390, y: 0 }, roadTile: 390 };
  expect(towards(STRAIGHT, over, nextStep(over))).toBe(4);
});
