import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { EntityId } from '@flagstone-engine/schema';
import { openProject } from '@flagstone-engine/server';
import { type MapInstance, Position } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect, test } from 'vitest';
import { PATH, type Point, villagers } from '../map-scripts/post_road.ts';
import { YARD_GATE, YARD_PEOPLE, YARD_PLACES, YARD_START } from '../map-scripts/yard.ts';
import { tipsFor } from '../modules/calls/pickets.ts';
import { type BarkSet, Barked } from '../modules/calls/shared.ts';
import { Progress } from '../modules/run/shared.ts';
import { copyOf, crewOf, sharedRoad } from '../modules/shared/test_road.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const ROAD = 'night-mail:post_road';
const YARD = 'night-mail:yard';
const NIGHT_2 = 'night-mail:night_2';
type Bot = Awaited<ReturnType<TestWorld['bot']>>;

const { voices } = JSON.parse(readFileSync(new URL('../content/bark_sets/barks_pickets.json', import.meta.url), 'utf8')) as BarkSet;
const linesOf = (speaker: string) => voices.find((v) => v.speaker === `night-mail:${speaker}`)?.lines ?? {};
/** What only night 2 has. */
const LAMBING = /sheep|ewe|lamb|mutton|flock|dog|hound|biscuit|kennel|\bpet\b/i;

/** The barks a bot has been shown by the speakers named. */
const said = (bot: Bot, ...speakers: string[]) =>
  bot.events().flatMap((e) => {
    const bark = e.name === Barked.name ? Barked.schema.parse(e.data) : undefined;
    return bark !== undefined && speakers.includes(bark.speaker.replace('night-mail:', '')) ? [bark] : [];
  });
const advice = (bot: Bot) => said(bot, 'picket_leader', 'picket');

/** Opens nights to a character, as finished runs do. */
const open = (world: TestWorld, bot: Bot, nights: number[]): void =>
  copyOf(world, bot).entities.set(bot.self().id as EntityId, Progress, { opened: nights, best: {} });

async function put(world: TestWorld, bot: Bot, [x, y]: Point, map: string): Promise<void> {
  expect(world.command(`teleport ${bot.name} ${x} ${y} 0 ${map}`)).toMatchObject({ ok: true });
  await bot.waitFor(() => bot.mapId() === map && bot.self().x === x && bot.self().y === y);
}

test('there are two lines or more for each tip and none of night 1 gives away the sheep or the dog', () => {
  const tips = linesOf('picket_leader');
  expect(tipsFor(Object.keys(tips), [1])).toEqual(['tip_1_gates', 'tip_1_branches', 'tip_1_bags']);
  expect(tipsFor(Object.keys(tips), [1, 2])).toEqual(['tip_2_sheep', 'tip_2_dog', 'tip_1_gates', 'tip_1_branches', 'tip_1_bags']);
  // Every occasion is a tip that a night opens.
  expect(tipsFor(Object.keys(tips), [1, 2, 3, 4, 5])).toHaveLength(Object.keys(tips).length);
  for (const [occasion, lines] of [...Object.entries(tips), ...Object.entries(linesOf('picket'))]) {
    expect(new Set(lines).size, occasion).toBeGreaterThanOrEqual(2);
    if (!occasion.startsWith('tip_2')) for (const line of lines) expect(line, occasion).not.toMatch(LAMBING);
  }
});

scenario('the leader who has night 2 open takes a crew to Lambing Night, with its sheep', async (t) => {
  const world = await t.startGame(game);
  const [alice, bob] = (await crewOf(world, 'alice', 'bob')) as [Bot, Bot];
  await alice.moveTo(YARD_PLACES.nightBoard[0], YARD_PLACES.nightBoard[1] + 1);
  expect(await alice.intent('run:chooseNight', { card: NIGHT_2 })).toEqual({ ok: false, code: 'night_locked' });
  open(world, alice, [2]);
  expect(await alice.intent('run:chooseNight', { card: NIGHT_2 })).toEqual({ ok: true });
  const [x, y] = YARD_GATE[1] as Point;
  await bob.moveTo(x, y);
  await bob.waitFor(() => bob.mapId() === ROAD);
  const road = copyOf(world, bob);
  expect(world.server.modules.use('run').card(road)).toMatchObject({ name: 'Lambing Night', night: 2 });
  expect(world.server.modules.use('roadworks').crossings(road).map((c) => c.roadTile).sort((a, b) => a - b)).toEqual([440, 1350, 1760]);
});

scenario('with only night 1 open a character hears its three tips, each once a visit, and never of sheep or the dog', async (t) => {
  const world = await t.startGame(game);
  // Bob has night 2 open and stands beside her: what he is told is not for her.
  const [alice, bob] = [await world.bot('alice', { history: 20_000 }), await world.bot('bob', { history: 20_000 })];
  open(world, bob, [2]);
  // Mrs Stott has her say first.
  await world.advance({ seconds: 4 });
  expect(advice(alice)).toEqual([]);
  await world.advance({ seconds: 80 });
  const occasions = ['tip_1_gates', 'tip_1_branches', 'jeer', 'tip_1_bags'];
  expect(advice(alice).map((b) => b.occasion)).toEqual(occasions);
  expect(advice(alice)[0]).toMatchObject({ entity: alice.find('Ned Farthing')?.id, name: 'Ned Farthing' });
  expect(advice(bob).map((b) => b.occasion)).toEqual(['tip_2_sheep', 'tip_2_dog', 'jeer', 'tip_1_gates', 'tip_1_branches', 'jeer', 'tip_1_bags']);

  // She hears them again each time she comes back, and never the others.
  for (let visit = 0; visit < 6; visit++) {
    await put(world, alice, PATH[30] as Point, ROAD);
    await put(world, alice, YARD_START, YARD);
    await world.advance({ seconds: 40 });
  }
  expect(advice(alice).map((b) => b.occasion)).toEqual(Array.from({ length: 7 }, () => occasions).flat());
  for (const { text } of advice(alice)) expect(text).not.toMatch(LAMBING);

  // Night 2 opens while she is on the road: its tips come first.
  open(world, alice, [2]);
  const before = advice(alice).length;
  await put(world, alice, PATH[30] as Point, ROAD);
  await put(world, alice, YARD_START, YARD);
  await world.advance({ seconds: 16 });
  expect(advice(alice).slice(before).map((b) => b.occasion)).toEqual(['tip_2_sheep', 'tip_2_dog']);
}, 60_000);

scenario('a night the game has no card for yet gives no tip, and nobody hears one out of sight of the brazier', async (t) => {
  const { project, scripts } = await openProject(game);
  if (project === null) throw new Error('The game could not be read.');
  // As it was before the night was built.
  expect(project.content.get('night_cards')?.delete('night-mail:night_5')).toBe(true);
  const world = await t.startGame(project, { scripts });
  const alice = await world.bot('alice', { history: 20_000 });
  open(world, alice, [2, 5]);
  const [nedX, nedY] = YARD_PEOPLE.picket_leader[0];
  await put(world, alice, [nedX + 20, nedY], YARD);
  await world.advance({ seconds: 20 });
  expect(advice(alice)).toEqual([]);
  await put(world, alice, YARD_START, YARD);
  await world.advance({ seconds: 80 });
  const nights = advice(alice).flatMap(({ occasion }) => /^tip_(\d)/.exec(occasion)?.[1] ?? []);
  expect(nights).toEqual(['2', '2', '1', '1', '1']);
});

/** Alice and Bob in Mossford, and a coach at 300 ms a tile that nothing stops, from Hartle Cross to just short of the village. */
async function mossford(startGame: Promise<TestWorld>) {
  const world = await sharedRoad(startGame);
  const [alice, bob] = [await world.bot('alice', { history: 20_000 }), await world.bot('bob', { history: 20_000 })];
  const [x, y] = PATH[330] as Point;
  await put(world, bob, [x, y + 2], ROAD);
  await put(world, alice, [x + 1, y + 2], ROAD);
  const road = world.instance(ROAD) as MapInstance;
  const coach = world.server.modules.use('coach');
  const roadworks = world.server.modules.use('roadworks');
  for (const { entity } of roadworks.gates(road)) roadworks.removeGate(road, entity);
  for (const { entity } of roadworks.branches(road)) roadworks.clearBranch(road, entity);
  const leadersAt = async (tile: number): Promise<void> => {
    while ((coach.status(road)?.tile ?? 0) < tile) await world.advance({ ticks: 1 });
  };
  coach.startOnRoad(road, 300);
  return { world, road, alice, bob, leadersAt };
}

scenario('each villager of Mossford cheers the coach by, once', async (t) => {
  const { road, alice, bob, leadersAt } = await mossford(t.startGame(game));
  await leadersAt(290);
  expect(said(alice, 'villager')).toEqual([]);
  await leadersAt(370);
  const cheers = said(alice, 'villager');
  expect(cheers.map((b) => b.occasion)).toEqual(villagers('mossford').map(() => 'coach_passing'));
  expect(new Set(cheers.map((b) => b.entity)).size).toBe(4);
  for (const { entity } of cheers) {
    const at = road.entities.get(entity as EntityId, Position);
    expect(villagers('mossford').some(([x, y]) => at !== undefined && Math.abs(at.x - x) <= 3 && Math.abs(at.y - y) <= 3)).toBe(true);
  }
  expect(said(bob, 'villager')).toEqual(cheers);
}, 60_000);

scenario('a villager warns the player the coach is about to bowl over, and nobody else', async (t) => {
  const { world, alice, bob, leadersAt } = await mossford(t.startGame(game));
  await leadersAt(320);
  await put(world, alice, PATH[340] as Point, ROAD);
  await leadersAt(330);
  expect(said(alice, 'villager').filter((b) => b.occasion === 'mind_out')).toEqual([]);
  // Eight tiles ahead of the leaders, 2.4 seconds before they come.
  await leadersAt(334);
  expect(said(alice, 'villager').filter((b) => b.occasion === 'mind_out')).toHaveLength(1);
  expect(alice.events().some((e) => e.name === 'coach:knockedDown')).toBe(false);
  await leadersAt(345);
  expect(alice.events().some((e) => e.name === 'coach:knockedDown')).toBe(true);
  const warnings = said(alice, 'villager').filter((b) => b.occasion === 'mind_out');
  expect(warnings).toHaveLength(1);
  // Whoever warned her does not cheer over it, though he may have cheered before.
  const his = said(alice, 'villager').filter((b) => b.entity === warnings[0]?.entity);
  expect(his.at(-1)?.occasion).toBe('mind_out');
  expect(said(bob, 'villager').map((b) => b.occasion)).not.toContain('mind_out');
}, 60_000);
