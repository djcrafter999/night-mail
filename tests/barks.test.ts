import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { EntityId } from '@flagstone-engine/schema';
import { type MapInstance, Position } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect, test } from 'vitest';
import { PATH, type Point, tollBar } from '../map-scripts/post_road.ts';
import { YARD_START } from '../map-scripts/yard.ts';
import { Barks } from '../modules/calls/barks.ts';
import { besideOf, clearOf, footOf } from '../modules/calls/client.ts';
import { type BarkSet, Barked } from '../modules/calls/shared.ts';
import { sharedRoad } from '../modules/shared/test_road.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const ROAD = 'night-mail:post_road';
const YARD = 'night-mail:yard';
type Bot = Awaited<ReturnType<TestWorld['bot']>>;

const setOf = (name: string): BarkSet =>
  JSON.parse(readFileSync(new URL(`../content/bark_sets/barks_${name}.json`, import.meta.url), 'utf8')) as BarkSet;
const linesOf = (set: string, speaker: string, occasion: string): readonly string[] =>
  setOf(set).voices.find((v) => v.speaker === `night-mail:${speaker}`)?.lines[occasion] ?? [];

/** What a bot has been shown one speaker say. */
const said = (bot: Bot, speaker: string) =>
  bot.events().flatMap((e) => {
    const bark = e.name === Barked.name ? Barked.schema.parse(e.data) : undefined;
    return bark?.speaker === `night-mail:${speaker}` ? [bark] : [];
  });
const occasions = (bot: Bot, speaker: string): string[] => said(bot, speaker).map((b) => b.occasion);

async function put(world: TestWorld, bot: Bot, [x, y]: Point, map = ROAD): Promise<void> {
  expect(world.command(`teleport ${bot.name} ${x} ${y} 0 ${map}`)).toMatchObject({ ok: true });
  await bot.waitFor(() => bot.mapId() === map && bot.self().x === x && bot.self().y === y);
}

/** Alice on the verge beside a road tile, on a road with no gates and no branches. */
async function openRoad(world: TestWorld, roadTile: number) {
  const alice = await world.bot('alice', { history: 20_000 });
  const [x, y] = PATH[roadTile] as Point;
  await put(world, alice, [x, y + 1]);
  const road = world.instance(ROAD) as MapInstance;
  const coach = world.server.modules.use('coach');
  const roadworks = world.server.modules.use('roadworks');
  for (const { entity } of roadworks.gates(road)) roadworks.removeGate(road, entity);
  for (const { entity } of roadworks.branches(road)) roadworks.clearBranch(road, entity);
  return {
    alice,
    road,
    coach,
    roadworks,
    leadersAt: async (tile: number): Promise<void> => {
      while ((coach.status(road)?.tile ?? 0) < tile && coach.status(road)?.state === 'moving') await world.advance({ ticks: 1 });
    },
  };
}

test('every occasion in story.md for the four sets has at least two lines', () => {
  const expected: Record<string, readonly string[]> = {
    guard: [
      ...['mossford', 'nettlecombe', 'hobbs_end', 'crowle', 'thrush_hill', 'dunmere'].map((v) => `village_${v}`),
      ...['swap', 'fling', 'alarm_gate', 'alarm_sheep', 'alarm_branch', 'alarm_bar', 'alarm_washout', 'alarm_bridge', 'quay', 'quay_night_5'],
    ],
    toll_keeper: ['bell', 'second_ring', 'open', 'close'],
    landlady: ['hiring', 'lamp_tin', 'lamp_brass', 'lamp_gold', 'stopped', ...[2, 3, 4, 5, 6].map((night) => `opened_${night}`)],
    picket_leader: ['tip_3_washout', 'tip_4_lamps', 'tip_4_washout', 'tip_5_election', 'tip_5_gallows', 'tip_5_lamps', 'tip_5_crumb'],
    postmaster_mossford: ['take', 'delivery', 'wrong_bag', 'none_left'],
    postmaster_nettlecombe: ['take', 'delivery', 'wrong_bag', 'none_left'],
    postmaster_hobbs_end: ['take', 'delivery', 'wrong_bag', 'none_left', 'take_dog', 'delivery_dog', 'none_left_dog', 'delivery_late'],
    postmaster_crowle: ['take', 'delivery', 'wrong_bag', 'none_left'],
    postmaster_thrush_hill: ['take', 'delivery', 'wrong_bag', 'none_left'],
    postmaster_dunmere: ['take', 'delivery', 'wrong_bag', 'none_left'],
  };
  for (const [speaker, wanted] of Object.entries(expected))
    for (const occasion of wanted) {
      const lines = linesOf(speaker.startsWith('postmaster') ? 'postmasters' : speaker === 'picket_leader' ? 'pickets' : speaker, speaker, occasion);
      expect(new Set(lines).size, `${speaker}, ${occasion}`).toBeGreaterThanOrEqual(2);
      if (occasion === 'wrong_bag') for (const line of lines) expect(line).toContain('{bag}');
      if (occasion.startsWith('village_')) for (const line of lines) expect(line.toLowerCase()).toContain(occasion.slice(8).replace('_', ' ').replace('hobbs', "hobb's"));
      // The Widow Yeo never speaks of the coach before night 5 is finished.
      if (speaker === 'postmaster_hobbs_end' && occasion !== 'delivery_late') for (const line of lines) expect(line).not.toMatch(/coach|Thrale/i);
    }
});

test('the Widow Yeo speaks of the dog only in the lines for nights he is on the road', () => {
  for (const occasion of ['take', 'delivery', 'wrong_bag', 'none_left'])
    for (const line of linesOf('postmasters', 'postmaster_hobbs_end', occasion)) expect(line).not.toMatch(/\b(dog|he|him|his)\b/i);
});

test("the guard's line goes under the coach for a player north of it, and over it for the rest", () => {
  const body = { top: 320, bottom: 352, named: false };
  // North of the coach: the line starts below it.
  expect(footOf(body, 288, 20)).toBe(376);
  for (const player of [320, 352, undefined]) expect(footOf(body, player, 20)).toBe(316);
  // Everyone else speaks from over their name.
  expect(footOf({ ...body, named: true }, 288, 20)).toBe(300);
});

scenario('the guard shouts "Mossford" from the coach on the village call, once', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { alice, road, coach, leadersAt } = await openRoad(world, 300);
  coach.startOnRoad(road, 100);
  await leadersAt(299);
  expect(said(alice, 'guard')).toEqual([]);
  await leadersAt(320);
  const barks = said(alice, 'guard');
  expect(barks).toHaveLength(1);
  expect(barks[0]).toMatchObject({ entity: coach.status(road)?.entities[2], name: 'Mr Pellow', occasion: 'village_mossford', ms: 4000 });
  expect(linesOf('guard', 'guard', 'village_mossford')).toContain(barks[0]?.text);
  expect(barks[0]?.text).toContain('Mossford');
});

scenario('the guard praises a clean swap, scorns a flung bag and says so at the quay', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const { alice, road, coach, leadersAt } = await openRoad(world, 330);
  const id = alice.self().id as EntityId;
  expect(world.server.modules.use('inventory').give(id, 'night-mail:bag_up')).toBe(0);
  coach.startOnRoad(road, 50);
  await leadersAt(332);
  expect(await alice.intent('roadworks:action', {})).toEqual({ ok: true });
  await leadersAt(Infinity);
  await world.advance({ ticks: 2 });
  expect(coach.status(road)?.state).toBe('arrived');
  expect(occasions(alice, 'guard')).toEqual([
    'village_mossford',
    'swap',
    ...['nettlecombe', 'hobbs_end', 'crowle', 'thrush_hill', 'dunmere'].flatMap((village) => [`village_${village}`, 'fling']),
    'quay',
  ]);
}, 60_000);

scenario('the guard shouts what blocks the road, no more than once in 4 seconds', async (t) => {
  for (const [what, occasion] of [
    ['gate', 'alarm_gate'],
    ['branch', 'alarm_branch'],
  ] as const) {
    const world = await sharedRoad(t.startGame(game));
    const alice = await world.bot('alice', { history: 20_000 });
    const [x, y] = PATH[what === 'gate' ? 150 : 480] as Point;
    await put(world, alice, [x + 2, y + 2]);
    const road = world.instance(ROAD) as MapInstance;
    const coach = world.server.modules.use('coach');
    const roadworks = world.server.modules.use('roadworks');
    if (what === 'branch') roadworks.removeGate(road, roadworks.gates(road).find((g) => g.roadTile === 150)?.entity as EntityId);
    coach.startOnRoad(road, 400);
    // 12 tiles at 400 ms are 4.8 seconds: three alarm calls, and two shouts.
    while (coach.status(road)?.state === 'moving') await world.advance({ ticks: 1 });
    expect(alice.events().filter((e) => e.name === 'coach:alarm')).toHaveLength(3);
    expect(occasions(alice, 'guard').filter((o) => o.startsWith('alarm'))).toEqual([occasion, occasion]);
    expect(occasions(alice, 'guard')).not.toContain('quay');
  }
}, 60_000);

scenario('a keeper answers the bell, a second ring, the opening and the closing, from his own lodge', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const alice = await world.bot('alice', { history: 20_000 });
  for (const bar of ['hartle_bar', 'nettle_bar'] as const) {
    const before = said(alice, 'toll_keeper').length;
    const { bell, keeper } = tollBar(bar);
    await put(world, alice, [bell[0] - 1, bell[1]]);
    const barks = () => said(alice, 'toll_keeper').slice(before);
    expect(await alice.intent('roadworks:action', {})).toEqual({ ok: true });
    await world.advance({ ticks: 1 });
    expect(barks().map((b) => b.occasion)).toEqual(['bell']);
    expect(linesOf('toll_keeper', 'toll_keeper', 'bell')).toContain(barks()[0]?.text);
    expect(world.instance(ROAD)?.entities.get(barks()[0]?.entity as EntityId, Position)).toMatchObject({ x: keeper[0], y: keeper[1] });
    // However often it is rung, he says it once while the line shows.
    for (let i = 0; i < 3; i++) expect(await alice.intent('roadworks:action', {})).toEqual({ ok: false, code: 'gate_waking' });
    await world.advance({ ticks: 1 });
    expect(barks().map((b) => b.occasion)).toEqual(['bell', 'second_ring']);
    await world.advance({ seconds: 9 });
    expect(barks().map((b) => b.occasion)).toEqual(['bell', 'second_ring', 'open']);
    // Far from any coach: this one bar's 45 seconds. The coach that starts by itself stops at the closed gate behind.
    if (bar === 'nettle_bar') {
      await world.advance({ seconds: 46 });
      expect(barks().map((b) => b.occasion)).toContain('close');
    }
  }
});

scenario('a postmaster has a line for the player who takes a bag and the one who delivers, and nobody else sees it', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const [alice, bob] = [await world.bot('alice'), await world.bot('bob')];
  const road = world.instance(ROAD) as MapInstance;
  await put(world, alice, [68, 107]);
  await put(world, bob, [69, 110]);
  const agnew = 'postmaster_mossford';
  expect(await alice.intent('roadworks:action', {})).toEqual({ ok: true });
  await world.advance({ ticks: 1 });
  expect(said(alice, agnew)).toMatchObject([{ entity: alice.find('Miss Agnew')?.id, name: 'Miss Agnew', occasion: 'take' }]);
  const { inventory, run } = { inventory: world.server.modules.use('inventory'), run: world.server.modules.use('run') };
  const id = alice.self().id as EntityId;
  inventory.take(id, 'night-mail:bag_up');
  inventory.give(id, 'night-mail:bag_mossford');
  expect(run.deliver(id, 'mossford')).toBe('delivered');
  await world.advance({ ticks: 1 });
  expect(occasions(alice, agnew)).toEqual(['take', 'delivery']);
  expect(run.deliveries(road).villages).toEqual(['mossford']);
  expect(said(bob, agnew)).toEqual([]);
});

scenario('Mrs Stott hires a new player, and blames a crew whose coach was stopped, once', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const alice = await world.bot('alice', { history: 20_000 });
  await world.advance({ ticks: 1 });
  expect(said(alice, 'landlady')).toMatchObject([{ entity: alice.find('Mrs Stott')?.id, occasion: 'hiring' }]);
  const bob = await world.bot('bob');
  await world.advance({ ticks: 1 });
  expect(occasions(bob, 'landlady')).toEqual(['hiring']);
  expect(occasions(alice, 'landlady')).toEqual(['hiring']);

  await put(world, alice, [(PATH[145] as Point)[0] + 2, (PATH[145] as Point)[1]]);
  const road = world.instance(ROAD) as MapInstance;
  const coach = world.server.modules.use('coach');
  coach.startOnRoad(road, 50);
  while (coach.status(road)?.state === 'moving') await world.advance({ ticks: 1 });
  await world.advance({ ticks: 1 });
  for (const expected of [['hiring', 'stopped'], ['hiring', 'stopped']]) {
    await put(world, alice, YARD_START, YARD);
    await world.advance({ ticks: 1 });
    expect(occasions(alice, 'landlady')).toEqual(expected);
    await put(world, alice, [(PATH[145] as Point)[0] + 2, (PATH[145] as Point)[1]]);
    await world.advance({ seconds: 5 });
  }
  // Bob never left the yard, so it was not his run.
  expect(occasions(bob, 'landlady')).toEqual(['hiring']);
});

test('a bark shows for 4 seconds, and a new one takes the place of its speaker\'s last', () => {
  const barks = new Barks();
  const line = (entity: number, text: string) => ({ entity, speaker: 'night-mail:guard', name: 'Mr Pellow', occasion: 'swap', text, ms: 4000 });
  const texts = (nowMs: number) => barks.showing(nowMs).map((b) => b.text);
  barks.say(line(1, 'one'), 0);
  barks.say(line(2, 'two'), 1000);
  expect(texts(3999)).toEqual(['one', 'two']);
  barks.say(line(1, 'three'), 3999);
  expect(texts(4999)).toEqual(['three', 'two']);
  expect(texts(5000)).toEqual(['three']);
  expect(texts(7999)).toEqual([]);
});

test('a bark moves up clear of a window that is being read, if there is room', () => {
  const page = { left: 220, right: 740, top: 60, bottom: 480 };
  const bark = { x: 256, foot: 74, width: 210, height: 38 };
  expect(clearOf([page], bark)).toBe(56);
  // Beside the window, or with no window open, it stays over its speaker.
  expect(clearOf([page], { ...bark, x: 100 })).toBe(74);
  expect(clearOf([], bark)).toBe(74);
  // No room above.
  expect(clearOf([{ ...page, top: 30 }], bark)).toBe(74);
});

test('a bark with no room above a window moves beside it, on its speaker\'s side', () => {
  const board = { left: 475, right: 891, top: 20, bottom: 746 };
  const bark = { x: 491, foot: 333, width: 226, height: 40 };
  expect(besideOf([board], bark, 1366)).toBe(358);
  expect(besideOf([board], { ...bark, x: 850 }, 1366)).toBe(1008);
  // Clear of the window, or with no room beside it, it stays over its speaker.
  expect(besideOf([board], { ...bark, x: 200 }, 1366)).toBe(200);
  expect(besideOf([], bark, 1366)).toBe(491);
  expect(besideOf([{ ...board, left: 100 }], { ...bark, x: 120 }, 1366)).toBe(120);
});
