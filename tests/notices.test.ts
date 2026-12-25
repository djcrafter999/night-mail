import { fileURLToPath } from 'node:url';
import type { EntityId, z } from '@flagstone-engine/schema';
import { openProject } from '@flagstone-engine/server';
import { Position } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect, test } from 'vitest';
import { YARD_PLACES } from '../map-scripts/yard.ts';
import type {} from '../modules/roadworks/shared.ts';
import type { NightCard } from '../modules/run/night_card.ts';
import type { NoticeSchema } from '../modules/run/notice.ts';
import { type NoticeWallOpened, Progress } from '../modules/run/shared.ts';
import { copyOf } from '../modules/shared/test_road.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const [WALL_X, WALL_Y] = YARD_PLACES.noticeWall;
type Bot = Awaited<ReturnType<TestWorld['bot']>>;
const notice = (n: number) => `night-mail:notice_${n}`;
const read = (bot: Bot, n: number) => bot.intent('run:readNotice', { notice: notice(n) });

/** The game with cards for nights 3 to 5, which come with their issues (43 to 46). */
async function startWithFiveNights(startGame: Parameters<Parameters<typeof scenario>[1]>[0]['startGame']): Promise<TestWorld> {
  const { project, scripts } = await openProject(game);
  const cards = project?.content.get('night_cards');
  const night1 = cards?.get('night-mail:night_1');
  if (project === null || cards === undefined || night1 === undefined) throw new Error('The game has no night 1.');
  for (const night of [3, 4, 5]) {
    const id = `night-mail:night_${night}`;
    cards.set(id, { ...night1, id, value: { ...(night1.value as NightCard), night } });
  }
  return startGame(project, { scripts });
}

/** Saves the nights as finished, with no lamp and no night opened. */
const finish = (world: TestWorld, bot: Bot, nights: number[]): void =>
  copyOf(world, bot).entities.set(bot.self().id as EntityId, Progress, {
    opened: [],
    best: Object.fromEntries(nights.map((n) => [`night-mail:night_${n}`, { score: 20 }])),
  });

async function goToWall(world: TestWorld, bot: Bot): Promise<void> {
  expect(world.command(`teleport ${bot.name} ${WALL_X + 1} ${WALL_Y + 1} 0 night-mail:yard`)).toMatchObject({ ok: true });
  await bot.waitFor(() => bot.self().get(Position)?.y === WALL_Y + 1);
}

/** Presses the action key at the wall: the notices on it, and whether each is read. */
async function readWall(bot: Bot): Promise<[id: string, read: boolean][]> {
  const opened = () => bot.events().filter((e) => e.name === 'run:noticeWallOpened');
  const before = opened().length;
  expect(await bot.intent('roadworks:action', {})).toEqual({ ok: true });
  await bot.waitFor(() => opened().length > before);
  const { at, notices } = opened().at(-1)?.data as z.output<typeof NoticeWallOpened.schema>;
  expect(at).toEqual({ x: WALL_X, y: WALL_Y, floor: 0 });
  return notices.map((n) => [n.id, n.read]);
}

scenario('a character sees exactly the notices for the nights it has finished', async (t) => {
  const world = await startWithFiveNights(t.startGame);
  const alice = await world.bot('alice');
  await goToWall(world, alice);
  expect(await readWall(alice)).toEqual([]);
  for (const nights of [[1], [1, 2], [1, 2, 4], [1, 2, 3, 4, 5]]) {
    finish(world, alice, nights);
    expect(await readWall(alice)).toEqual(nights.map((n) => [notice(n), false]));
  }
  const bob = await world.bot('bob');
  await goToWall(world, bob);
  expect(await readWall(bob)).toEqual([]);
});

scenario('a notice stays marked until it is read, also after a restart', async (t) => {
  const world = await t.startGame(game);
  const alice = await world.bot('alice');
  finish(world, alice, [1, 2]);
  expect(await read(alice, 1)).toEqual({ ok: false, code: 'not_at_wall' });
  await goToWall(world, alice);
  // One not earned is answered like one that does not exist.
  for (const n of [3, 99]) expect(await read(alice, n)).toEqual({ ok: false, code: 'no_such_notice' });
  for (let i = 0; i < 2; i++) expect(await read(alice, 1)).toEqual({ ok: true });
  const wall = [[notice(1), true], [notice(2), false]];
  expect(await readWall(alice)).toEqual(wall);

  world.restart();
  const again = await world.bot('alice');
  await goToWall(world, again);
  expect(await readWall(again)).toEqual(wall);
});

test('the first five notices are pages of about 120 words that tell the story', async () => {
  const { project } = await openProject(game);
  const text = (n: number): string => {
    const page = project?.content.get('notices')?.get(notice(n))?.value as z.output<typeof NoticeSchema>;
    expect(page.night).toBe(n);
    return page.text.join(' ');
  };
  for (const n of [1, 2, 3, 4, 5]) {
    const words = text(n).split(/\s+/).length;
    expect(words).toBeGreaterThanOrEqual(100);
    expect(words).toBeLessThanOrEqual(140);
  }
  expect(text(1)).toContain('never once required assistance');
  expect(text(3)).toContain('last moved in haste eleven years ago');
  expect(text(4)).toContain("Stopped, Hobb's Fork, four minutes, a ewe.");
  expect(text(5)).toContain("O. Thrale to Miss T. Penhale, Hobb's End.");
  expect(text(5)).toContain('Delivered a month late. Addressee by then married (Yeo).');
});
