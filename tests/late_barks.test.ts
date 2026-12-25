import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { EntityId, z } from '@flagstone-engine/schema';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { PATH, type Point } from '../map-scripts/post_road.ts';
import { YARD_START } from '../map-scripts/yard.ts';
import { type BarkSet, Barked } from '../modules/calls/shared.ts';
import type {} from '../modules/coach/shared.ts';
import type {} from '../modules/roadworks/shared.ts';
import { Progress } from '../modules/run/shared.ts';
import { copyOf, crewOf, sharedRoad } from '../modules/shared/test_road.ts';
import { setOutOn } from './play_night.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const ROAD = 'night-mail:post_road';
const YARD = 'night-mail:yard';
type Bot = Awaited<ReturnType<TestWorld['bot']>>;

const linesOf = (set: string, speaker: string, occasion: string): readonly string[] =>
  (JSON.parse(readFileSync(new URL(`../content/bark_sets/barks_${set}.json`, import.meta.url), 'utf8')) as BarkSet).voices.find(
    (v) => v.speaker === `night-mail:${speaker}`,
  )?.lines[occasion] ?? [];

/** What a bot has been shown one speaker say. */
const said = (bot: Bot, speaker: string) =>
  bot.events().flatMap((e) => {
    const bark = e.name === Barked.name ? Barked.schema.parse(e.data) : undefined;
    return bark?.speaker === `night-mail:${speaker}` ? [bark] : [];
  });
const occasions = (bot: Bot, speaker: string): string[] => said(bot, speaker).map((b) => b.occasion);
const save = (world: TestWorld, bot: Bot, progress: z.output<typeof Progress.schema>): void =>
  copyOf(world, bot).entities.set(bot.self().id as EntityId, Progress, progress);

async function put(world: TestWorld, bot: Bot, [x, y]: Point, map: string): Promise<void> {
  expect(world.command(`teleport ${bot.name} ${x} ${y} 0 ${map}`)).toMatchObject({ ok: true });
  await bot.waitFor(() => bot.mapId() === map && bot.self().x === x && bot.self().y === y);
}

/** Opens the whole road of a crew and sends a quick coach down it. Alice throws `bags` aboard early on, and waits for it at the quay. */
async function drive(world: TestWorld, alice: Bot, bags: number): Promise<void> {
  const { modules } = world.server;
  const [coach, roadworks, run, inventory] = [modules.use('coach'), modules.use('roadworks'), modules.use('run'), modules.use('inventory')];
  const road = copyOf(world, alice);
  const clear = () => {
    for (const { entity } of roadworks.gates(road)) roadworks.removeGate(road, entity);
    for (const { entity } of roadworks.branches(road)) roadworks.clearBranch(road, entity);
    roadworks.putSheep(road, 0);
  };
  clear();
  for (const bar of roadworks.bars(road)) if (bar.otherWay === bar.washout.otherWay) roadworks.swingBar(road, bar.entity);
  coach.startOnRoad(road, 50);
  await world.advance({ ticks: 2 });
  clear();
  while ((coach.status(road)?.tile ?? 0) < 32) await world.advance({ ticks: 1 });
  for (let i = 0; i < bags; i++) {
    inventory.give(alice.self().id as EntityId, 'night-mail:bag_up');
    expect(run.throwAboard(alice.self().id as EntityId)).toBe(true);
  }
  // A bark over the coach is only for those who can see it.
  const [x, y] = PATH[2395] as Point;
  await put(world, alice, [x, y - 2], ROAD);
  while (coach.status(road)?.state === 'moving') {
    // Past every bridge as if its lamps were lit.
    for (const { entity, until } of roadworks.bridges(road).flatMap(({ lamps }) => lamps)) if (until === null) roadworks.lightLamp(road, entity);
    await world.advance({ ticks: 1 });
  }
  await world.advance({ ticks: 1 });
}

scenario("the Widow Yeo's delivery line changes for a player who has finished night 5, and for nobody else", async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const [alice, bob] = [await world.bot('alice'), await world.bot('bob')];
  const best = Object.fromEntries([1, 2, 3, 4].map((n) => [`night-mail:night_${n}`, { score: 100 }]));
  save(world, alice, { opened: [2, 3, 4, 5, 6], best: { ...best, 'night-mail:night_5': { score: 100 } } });
  // Bob has it open, but has not finished it.
  save(world, bob, { opened: [2, 3, 4, 5], best });
  const { inventory, run } = { inventory: world.server.modules.use('inventory'), run: world.server.modules.use('run') };
  // On the road by Hobb's End, near enough to see her.
  const [x, y] = PATH[1130] as Point;
  await put(world, alice, [x, y - 3], ROAD);
  await put(world, bob, [x + 1, y - 3], ROAD);
  for (const [bot, occasion] of [[bob, 'delivery'], [alice, 'delivery_late']] as const) {
    const id = bot.self().id as EntityId;
    expect(inventory.give(id, 'night-mail:bag_hobbs_end')).toBe(0);
    expect(run.deliver(id, 'hobbs_end')).toBe('delivered');
    await world.advance({ ticks: 1 });
    const barks = said(bot, 'postmaster_hobbs_end');
    expect(barks.map((b) => b.occasion)).toEqual([occasion]);
    expect(linesOf('postmasters', 'postmaster_hobbs_end', occasion)).toContain(barks[0]?.text);
  }
  expect(linesOf('postmasters', 'postmaster_hobbs_end', 'delivery_late')).toContain('Tell him it came.');
});

scenario("on night 5 the guard has his own line at the quay, and Mrs Stott speaks of the night it opened, once", async (t) => {
  const world = await t.startGame(game);
  const [alice, bob] = (await setOutOn(world, { id: 'night-mail:night_5', night: 5, name: 'Election Night' }, ['alice', 'bob'])) as [Bot, Bot];
  const [x, y] = PATH[30] as Point;
  await put(world, alice, [x, y + 1], ROAD);
  await put(world, bob, [x + 1, y + 1], ROAD);
  // Enough of the 18 bags to open Dealer's Choice, but too few points for a lamp.
  await drive(world, alice, 11);
  await put(world, alice, YARD_START, YARD);
  await world.advance({ seconds: 6 });
  expect(copyOf(world, alice).entities.get(alice.self().id as EntityId, Progress)?.opened).toContain(6);
  expect(occasions(alice, 'landlady').slice(1)).toEqual(['opened_6']);
  await put(world, alice, PATH[30] as Point, ROAD);
  await put(world, alice, YARD_START, YARD);
  await world.advance({ seconds: 6 });
  expect(occasions(alice, 'landlady').filter((o) => o.startsWith('opened'))).toEqual(['opened_6']);
  expect(occasions(alice, 'guard')).toContain('quay_night_5');
  expect(occasions(alice, 'guard')).not.toContain('quay');
}, 60_000);

scenario('the guard shouts at the washout itself', async (t) => {
  const world = await t.startGame(game);
  const [alice] = (await setOutOn(world, { id: 'night-mail:night_3', night: 3, name: 'The Fork' }, ['alice', 'bob'])) as [Bot];
  const { modules } = world.server;
  const [coach, roadworks] = [modules.use('coach'), modules.use('roadworks')];
  const road = copyOf(world, alice);
  for (const { entity } of roadworks.gates(road)) roadworks.removeGate(road, entity);
  for (const { entity } of roadworks.branches(road)) roadworks.clearBranch(road, entity);
  roadworks.putSheep(road, 0);
  coach.startOnRoad(road, 100);
  while ((coach.status(road)?.tile ?? 0) < 900) await world.advance({ ticks: 1 });
  const [near] = coach.way(road, 990, 991);
  await put(world, alice, [near?.x ?? 0, (near?.y ?? 0) + 3], ROAD);
  while (coach.status(road)?.state === 'moving') await world.advance({ ticks: 1 });
  await world.advance({ ticks: 1 });
  expect(coach.status(road)?.stoppedAt).toBe("the washout at Hobb's Fork");
  expect(occasions(alice, 'guard')).toContain('alarm_washout');
}, 60_000);
