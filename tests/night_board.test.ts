import { fileURLToPath } from 'node:url';
import { openProject } from '@flagstone-engine/server';
import type { MapInstance } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect, test } from 'vitest';
import { YARD_GATE, YARD_PLACES } from '../map-scripts/yard.ts';
import { HELP } from '../modules/run/help_text.ts';
import type { NightCard } from '../modules/run/night_card.ts';
import { NightBoardView } from '../modules/run/shared.ts';
import { FROST, startWithCards } from '../modules/shared/test_cards.ts';
import { boardIntro, boardRows } from '../modules/run/yard_panels.ts';
import { copyOf } from '../modules/shared/test_road.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const ROAD = 'night-mail:post_road';
const NIGHT_1 = 'night-mail:night_1';
const NIGHT_2 = 'night-mail:night_2';
const [BOARD_X, BOARD_Y] = YARD_PLACES.nightBoard;

type Bot = Awaited<ReturnType<TestWorld['bot']>>;

/** The data of every event of one kind a bot was sent. */
const sent = (bot: Bot, name: string): unknown[] => bot.events().filter((e) => e.name === name).map((e) => e.data);
const notices = (bot: Bot): unknown[] => sent(bot, 'run:crewNotice').map((data) => (data as { text: string }).text);
const pick = (bot: Bot, card: string) => bot.intent('run:chooseNight', { card });

/** `mates` join the crew of `leader`, by name, as players do. */
async function crew(leader: Bot, ...mates: [name: string, bot: Bot][]): Promise<void> {
  for (const [name, mate] of mates) {
    expect(await leader.intent('parties:invite', { name })).toEqual({ ok: true });
    await mate.waitFor(() => sent(mate, 'parties:invited').length > 0);
    expect(await mate.intent('parties:answer', { entity: leader.self().id, accept: true })).toEqual({ ok: true });
  }
}

/** Walks out through the yard gate, and gives the copy of the road that leads to. */
async function goOut(world: TestWorld, bot: Bot): Promise<MapInstance> {
  const [x, y] = YARD_GATE[1] as (typeof YARD_GATE)[number];
  await bot.moveTo(x, y);
  await bot.waitFor(() => bot.mapId() === ROAD);
  return copyOf(world, bot);
}

scenario('the action key opens the board from beside it, with the nights that are open and tonight’s', async (t) => {
  const world = await startWithCards(t.startGame);
  const alice = await world.bot('alice');
  await alice.intent('roadworks:action', {});
  expect(sent(alice, 'run:nightBoardOpened')).toEqual([]);
  // Either end of the board, which is two tiles wide.
  for (const x of [BOARD_X - 1, BOARD_X + 2]) {
    const before = sent(alice, 'run:nightBoardOpened').length;
    expect(await alice.moveTo(x, BOARD_Y + 1)).toEqual({ ok: true });
    expect(await alice.intent('roadworks:action', {})).toEqual({ ok: true });
    await alice.waitFor(() => sent(alice, 'run:nightBoardOpened').length > before);
  }
  expect(sent(alice, 'run:nightBoardOpened')[0]).toEqual({ at: { x: BOARD_X, y: BOARD_Y, floor: 0 } });
  expect(alice.self().get(NightBoardView)).toEqual({ chosen: NIGHT_1, leader: null, alone: true, open: [NIGHT_1, FROST], lamps: {} });
});

scenario('R3: a night that is locked, unknown or not on the board cannot be picked, and none away from the board', async (t) => {
  const world = await startWithCards(t.startGame);
  const alice = await world.bot('alice');
  expect(await pick(alice, FROST)).toEqual({ ok: false, code: 'not_at_board' });
  await alice.moveTo(BOARD_X, BOARD_Y + 1);
  expect(await pick(alice, NIGHT_2)).toEqual({ ok: false, code: 'night_locked' });
  expect(await pick(alice, 'night-mail:practice')).toEqual({ ok: false, code: 'no_such_night' });
  expect(await pick(alice, 'night-mail:nothing')).toEqual({ ok: false, code: 'no_such_night' });
  // Alone she would get the practice run.
  await crew(alice, ['bob', await world.bot('bob')]);
  const road = await goOut(world, alice);
  expect(world.server.modules.use('run').card(road).name).toBe('A Fine Night');
});

scenario('R3: only the leader picks, the crew sees it, and it is the card of their road', async (t) => {
  const world = await startWithCards(t.startGame);
  const alice = await world.bot('alice');
  const bob = await world.bot('bob');
  const carol = await world.bot('carol');
  await alice.moveTo(BOARD_X, BOARD_Y + 1);
  await bob.moveTo(BOARD_X + 1, BOARD_Y + 1);
  await crew(alice, ['bob', bob]);

  expect(await pick(bob, FROST)).toEqual({ ok: false, code: 'not_leader' });
  expect(await pick(alice, FROST)).toEqual({ ok: true });
  await bob.waitFor(() => bob.self().get(NightBoardView)?.chosen === FROST);
  expect(bob.self().get(NightBoardView)?.leader).toBe('alice');
  expect(notices(bob)).toEqual(['alice picked A Hard Frost.']);
  expect(carol.self().get(NightBoardView)?.chosen).toBe(NIGHT_1);

  // Whoever goes first, it is the leader's pick. A player alone gets the practice run (R29).
  const run = world.server.modules.use('run');
  const road = await goOut(world, bob);
  expect(run.card(road).name).toBe('A Hard Frost');
  expect(await goOut(world, alice)).toBe(road);
  expect(run.card(await goOut(world, carol)).name).toBe('Practice Run');
});

scenario('a new leader picks for the crew, and a player who leaves keeps their own pick for their next crew', async (t) => {
  const world = await startWithCards(t.startGame);
  const alice = await world.bot('alice');
  const bob = await world.bot('bob');
  await alice.moveTo(BOARD_X, BOARD_Y + 1);
  await bob.moveTo(BOARD_X + 1, BOARD_Y + 1);
  expect(await pick(alice, FROST)).toEqual({ ok: true });
  await crew(alice, ['bob', bob]);
  await alice.waitFor(() => bob.self().get(NightBoardView)?.chosen === FROST);
  expect(await alice.intent('parties:promote', { entity: bob.self().id })).toEqual({ ok: true });
  await alice.waitFor(() => alice.self().get(NightBoardView)?.leader === 'bob');
  expect(alice.self().get(NightBoardView)?.chosen).toBe(NIGHT_1);
  expect(await pick(alice, FROST)).toEqual({ ok: false, code: 'not_leader' });
  expect(await pick(bob, NIGHT_1)).toEqual({ ok: true });

  await alice.intent('parties:leave', {});
  await alice.waitFor(() => alice.self().get(NightBoardView)?.alone === true);
  expect(alice.self().get(NightBoardView)).toMatchObject({ chosen: FROST, leader: null });
  await crew(alice, ['carol', await world.bot('carol')]);
  expect(world.server.modules.use('run').card(await goOut(world, alice)).name).toBe('A Hard Frost');
});

scenario('"How the mail runs" opens once for a character with no finished run', async (t) => {
  const world = await t.startGame(game);
  const alice = await world.bot('alice');
  await alice.waitFor(() => sent(alice, 'run:helpShown').length === 1);
  // Out to the road and home again.
  await goOut(world, alice);
  expect(world.command('teleport alice 28 16 0 night-mail:yard')).toMatchObject({ ok: true });
  await alice.waitFor(() => alice.mapId() === 'night-mail:yard');
  await world.advance({ seconds: 1 });
  expect(sent(alice, 'run:helpShown')).toHaveLength(1);
});

// The engine's window should say why, and does not without chat: issue 102. The game does not say it in its place.
scenario('a refused invitation gets the answer of the engine, and no notice from the game', async (t) => {
  const world = await t.startGame(game);
  expect(world.server.modules.has('chat')).toBe(false);
  const alice = await world.bot('alice');
  const bob = await world.bot('bob');
  const carol = await world.bot('carol');
  const invite = (bot: Bot, name: string) => bot.intent('parties:invite', { name });

  expect(await invite(alice, 'Nobby')).toEqual({ ok: false, code: 'not_a_player' });
  expect(await invite(alice, 'alice')).toEqual({ ok: false, code: 'not_a_player' });
  await crew(alice, ['bob', bob]);
  expect(await invite(carol, 'BOB')).toEqual({ ok: false, code: 'in_party' });
  expect(await invite(bob, 'carol')).toEqual({ ok: false, code: 'not_leader' });
  for (const name of ['dan', 'eve', 'fay']) await crew(alice, [name, await world.bot(name)]);
  expect(await invite(alice, 'carol')).toEqual({ ok: false, code: 'party_full' });
  await world.advance({ ticks: 2 });
  for (const bot of [alice, bob, carol]) expect(notices(bot)).toEqual([]);
});

scenario('an invitation of any shape is refused by the engine', async (t) => {
  const world = await t.startGame(game);
  const alice = await world.bot('alice');
  for (const data of [null, 7, 'bob', [], {}, { name: null }, { name: 7 }, { name: '' }, { name: { toLowerCase: 1 } }, { name: 'x'.repeat(41) }])
    expect(await alice.intent('parties:invite', data), JSON.stringify(data)).toMatchObject({ ok: false });
  expect(await alice.step('east')).toMatchObject({ ok: true });
});

test('"How the mail runs" says how to spell a name, and who can be invited', () => {
  const crewText = HELP.find(([heading]) => heading === 'Your crew')?.[1] ?? '';
  for (const words of ['as it stands over their head', 'both be online', 'in no crew yet']) expect(crewText).toContain(words);
});

test('the board lists the nights in order, without practice, each open or locked and with its best lamp', async () => {
  const { project } = await openProject(game);
  const cards = new Map([...(project?.content.get('night_cards') ?? [])].map(([id, { value }]) => [id, value as NightCard]));
  const night1 = cards.get(NIGHT_1) as NightCard;
  const night2 = cards.get(NIGHT_2) as NightCard;
  // By the night's number, whatever the order of the files.
  const rows = boardRows(new Map([...cards].reverse()), { chosen: NIGHT_1, leader: null, alone: false, open: [NIGHT_1], lamps: { [NIGHT_1]: 'brass' } });
  expect(rows).toEqual([
    { id: NIGHT_1, name: 'A Fine Night', text: night1.text, open: true, chosen: true, lamp: 'brass' },
    { id: NIGHT_2, name: 'Lambing Night', text: night2.text, open: false, chosen: false, lamp: undefined },
    { id: 'night-mail:night_3', name: 'The Fork', text: cards.get('night-mail:night_3')?.text, open: false, chosen: false, lamp: undefined },
    { id: 'night-mail:night_4', name: 'No Moon', text: cards.get('night-mail:night_4')?.text, open: false, chosen: false, lamp: undefined },
    { id: 'night-mail:night_5', name: 'Election Night', text: cards.get('night-mail:night_5')?.text, open: false, chosen: false, lamp: undefined },
    { id: 'night-mail:night_wild', name: "Dealer's Choice", text: cards.get('night-mail:night_wild')?.text, open: false, chosen: false, lamp: undefined },
  ]);
});

test('R29: the board tells a player alone about the practice run, and a crew who picks', () => {
  expect(boardIntro({ leader: null, alone: true })).toContain('practice run');
  expect(boardIntro({ leader: null, alone: false })).toBe('Pick the night, then go out by the yard gate.');
  expect(boardIntro({ leader: 'wren', alone: false })).toBe('wren leads the crew and picks the night.');
});
