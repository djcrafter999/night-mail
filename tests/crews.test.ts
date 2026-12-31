import { fileURLToPath } from 'node:url';
import { openProject } from '@flagstone-engine/server';
import type { EntityId } from '@flagstone-engine/schema';
import { type MapInstance, Sprite } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { PATH, type Point } from '../map-scripts/post_road.ts';
import { YARD_GATE, YARD_START } from '../map-scripts/yard.ts';
import type {} from '../modules/coach/shared.ts';
import type {} from '../modules/roadworks/shared.ts';
import { RunEnded } from '../modules/run/shared.ts';
import { copyOf, crewOf } from '../modules/shared/test_road.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const YARD = 'night-mail:yard';
const ROAD = 'night-mail:post_road';
type Bot = Awaited<ReturnType<TestWorld['bot']>>;

const eventsOf = (bot: Bot, name: string): unknown[] => bot.events().flatMap((e) => (e.name === name ? [e.data] : []));
const told = (bot: Bot): unknown[] => eventsOf(bot, 'run:turnedAway').map((e) => (e as { text: string }).text);

/** Walks bots from the yard through its gate, side by side. */
async function throughGate(...bots: Bot[]): Promise<void> {
  await Promise.all(
    bots.map(async (bot, i) => {
      const [x, y] = YARD_GATE[i % YARD_GATE.length] as Point;
      // The walk ends on the road, so its own answer says nothing.
      await bot.moveTo(x, y);
      await bot.waitFor(() => bot.mapId() === ROAD);
    }),
  );
}

function tools(world: TestWorld) {
  const { coach, run, roadworks, instances } = {
    coach: world.server.modules.use('coach'),
    run: world.server.modules.use('run'),
    roadworks: world.server.modules.use('roadworks'),
    instances: world.server.modules.use('instances'),
  };
  return {
    coach,
    names: (copy: MapInstance) => run.crew(copy).map((member) => member.name).sort(),
    /** The parties' copies of the road that are running. */
    copies: () => instances.list().filter((copy) => copy.map === ROAD),
    coachLeaves: async (copy: MapInstance) => {
      while (coach.status(copy) === undefined) await world.advance({ ticks: 1 });
    },
    /** Opens the first gate for good, so that the coach drives on for the next few minutes. */
    clearGate: (copy: MapInstance) => {
      const [gate] = roadworks.gates(copy);
      if (gate !== undefined) roadworks.clear(copy, gate.tiles);
    },
    /** Closes a bot's connection, and waits until its character has left the world. */
    logOut: async (bot: Bot) => {
      const id = bot.self().id as EntityId;
      bot.close();
      while (world.server.world.instanceOf(id) !== undefined) await world.advance({ ticks: 1 });
    },
  };
}

scenario('R3: two parties entering together get two copies of the road, each with its own coach and crew', async (t) => {
  const world = await t.startGame(game);
  const { coach, names, copies, coachLeaves, clearGate } = tools(world);
  const [alice, bob] = (await crewOf(world, 'alice', 'bob')) as [Bot, Bot];
  const [carol, dave] = (await crewOf(world, 'carol', 'dave')) as [Bot, Bot];
  await throughGate(alice, carol, bob, dave);

  const [first, second] = [copyOf(world, alice), copyOf(world, carol)];
  expect(copyOf(world, bob)).toBe(first);
  expect(copyOf(world, dave)).toBe(second);
  expect(second).not.toBe(first);
  expect(copies()).toHaveLength(2);
  expect(names(first)).toEqual([]);

  await coachLeaves(first);
  await coachLeaves(second);
  await world.advance({ ticks: 1 });
  expect([names(first), names(second)]).toEqual([['alice', 'bob'], ['carol', 'dave']]);

  // All four stand by the same start, and each sees only their own crew and the one coach that is theirs.
  const seen = (bot: Bot, spriteId: string) => bot.entities().filter((e) => e.get(Sprite)?.spriteId === spriteId).map((e) => e.id);
  const crews = [[alice, bob], [carol, dave]] as const;
  const coaches = crews.map(([one, other]) => {
    const bodies = seen(one, 'night-mail:coach_body');
    expect(bodies).toHaveLength(1);
    expect(seen(other, 'night-mail:coach_body')).toEqual(bodies);
    return bodies[0];
  });
  expect(coaches[0]).not.toBe(coaches[1]);
  for (const [crew, others] of [crews, [crews[1], crews[0]]] as const)
    for (const bot of crew) {
      for (const mate of crew) expect(bot.find(mate.name)).toBeDefined();
      for (const stranger of others) expect(bot.find(stranger.name)).toBeUndefined();
    }

  // One crew's gate stays shut and the other's does not: one coach stops, and only its crew hears of it.
  clearGate(second);
  while (coach.status(first)?.state === 'moving') await world.advance({ ticks: 1 });
  await world.advance({ seconds: 2 });
  expect(coach.status(first)).toMatchObject({ state: 'stopped', stoppedAt: 'Hartle Bar' });
  expect(coach.status(second)?.state).toBe('moving');
  expect([alice, bob, carol, dave].map((bot) => eventsOf(bot, 'run:ended').length)).toEqual([1, 1, 0, 0]);
});

scenario('R22: a member who logs out mid-run stays in the crew, and is back on the road and gets the result', async (t) => {
  const world = await t.startGame(game);
  const { names, coachLeaves, logOut } = tools(world);
  const [alice, bob] = (await crewOf(world, 'alice', 'bob')) as [Bot, Bot];
  await throughGate(alice, bob);
  const road = copyOf(world, alice);
  await coachLeaves(road);
  await world.advance({ seconds: 5 });
  await logOut(bob);
  // The party is gone with him; the crew is not.
  expect(world.server.modules.use('parties').partyOf(alice.self().id as EntityId)).toBeUndefined();
  expect(names(road)).toEqual(['alice', 'bob']);

  const again = await world.bot('bob');
  expect(copyOf(world, again)).toBe(road);
  expect(names(road)).toEqual(['alice', 'bob']);
  // Only the two of them were in it, so it ended when he went. He is back in it too.
  expect(world.server.modules.use('parties').together(alice.self().id as EntityId, again.self().id as EntityId)).toBe(true);
  await world.advance({ seconds: 45 });
  const result = eventsOf(alice, 'run:ended');
  expect(result).toHaveLength(1);
  expect(eventsOf(again, 'run:ended')).toEqual(result);
  expect(told(again)).toEqual([]);
});

scenario('R22: a member whose connection drops for 24 seconds keeps their place, their bag and their party', async (t) => {
  const world = await t.startGame(game);
  const { coachLeaves, clearGate } = tools(world);
  const parties = world.server.modules.use('parties');
  const [alice, bob] = (await crewOf(world, 'alice', 'bob')) as [Bot, Bot];
  await throughGate(alice, bob);
  const road = copyOf(world, alice);
  clearGate(road);
  await coachLeaves(road);
  const id = bob.self().id as EntityId;
  expect(world.server.modules.use('inventory').give(id, 'night-mail:bag_up')).toBe(0);
  bob.close();
  // The browser's sixth try comes 23.5 seconds after the connection went.
  await world.advance({ seconds: 24 });
  expect(parties.together(alice.self().id as EntityId, id)).toBe(true);
  const again = await world.bot('bob');
  expect(again.self().id).toBe(id);
  expect(copyOf(world, again)).toBe(road);
  expect(world.server.modules.use('run').carriedBag(id)).toBe('night-mail:bag_up');
  expect(parties.together(alice.self().id as EntityId, id)).toBe(true);
});

scenario('R22: a member who logs back in mid-run is in the party again, whoever else logged out', async (t) => {
  const world = await t.startGame(game);
  const { coachLeaves, clearGate, logOut } = tools(world);
  const parties = world.server.modules.use('parties');
  const id = (bot: Bot) => bot.self().id as EntityId;
  const [alice, bob, carol] = (await crewOf(world, 'alice', 'bob', 'carol')) as [Bot, Bot, Bot];
  await throughGate(alice, bob, carol);
  const road = copyOf(world, alice);
  clearGate(road);
  await coachLeaves(road);
  await world.advance({ seconds: 1 });

  // The party goes on without one of three.
  await logOut(carol);
  const carolAgain = await world.bot('carol');
  expect(parties.members(id(alice))).toEqual([id(alice), id(bob), id(carolAgain)]);
  // The leader goes: the next in line leads, and still does when the leader is back.
  await logOut(alice);
  const aliceAgain = await world.bot('alice');
  expect(parties.members(id(aliceAgain))).toEqual([id(bob), id(carolAgain), id(aliceAgain)]);
  // Two go, which ends the party: each finds it again.
  await logOut(bob);
  await logOut(carolAgain);
  expect(parties.partyOf(id(aliceAgain))).toBeUndefined();
  const [bobBack, carolBack] = [await world.bot('bob'), await world.bot('carol')];
  expect(parties.members(id(aliceAgain))).toEqual([id(aliceAgain), id(bobBack), id(carolBack)]);
  expect(copyOf(world, carolBack)).toBe(road);

  // Whoever left by choice stays out.
  expect(await bobBack.intent('parties:leave', {})).toEqual({ ok: true });
  await logOut(bobBack);
  expect(parties.partyOf(id(await world.bot('bob')))).toBeUndefined();
});

scenario('R22: a member who was away when the coach stopped gets the result on coming back', async (t) => {
  const world = await t.startGame(game);
  const { coach, coachLeaves, logOut } = tools(world);
  const [alice, bob] = (await crewOf(world, 'alice', 'bob')) as [Bot, Bot];
  await throughGate(alice, bob);
  const road = copyOf(world, alice);
  await coachLeaves(road);
  await logOut(bob);
  while (coach.status(road)?.state === 'moving') await world.advance({ ticks: 1 });
  await world.advance({ seconds: 5 });
  const again = await world.bot('bob');
  await world.advance({ ticks: 1 });
  expect(eventsOf(again, 'run:ended')).toEqual(eventsOf(alice, 'run:ended'));
  expect(eventsOf(again, 'run:ended')).toHaveLength(1);
});

scenario('R22: a run left empty for 60 seconds is closed with no score, and its crew comes back to the yard', async (t) => {
  const world = await t.startGame(game);
  const { copies, coachLeaves, clearGate, logOut } = tools(world);
  const ended: unknown[] = [];
  world.server.world.onEvent(RunEnded, (_road, data) => void ended.push(data));
  const [alice, bob] = (await crewOf(world, 'alice', 'bob')) as [Bot, Bot];
  await throughGate(alice, bob);
  const road = copyOf(world, alice);
  clearGate(road);
  await coachLeaves(road);
  expect(world.server.modules.use('inventory').give(bob.self().id as EntityId, 'night-mail:bag_up')).toBe(0);
  await logOut(alice);
  await logOut(bob);
  await world.advance({ seconds: 58 });
  expect(copies()).toHaveLength(1);
  await world.advance({ seconds: 4 });
  expect(copies()).toEqual([]);
  expect(ended).toEqual([]);

  const again = await world.bot('bob');
  await again.waitFor(() => again.mapId() === YARD);
  await world.advance({ seconds: 2 });
  expect([again.self().x, again.self().y]).toEqual(YARD_START);
  expect(told(again)).toEqual(['That run is over.']);
  // The bag he had belongs to that run, and coming back opened no road.
  expect(world.server.modules.use('run').carriedBag(again.self().id as EntityId)).toBeUndefined();
  expect(copies()).toEqual([]);
  // The gate is open to him as ever.
  await throughGate(again);
  expect(eventsOf(again, 'run:coachLeaves')).toHaveLength(1);
}, 60_000);

scenario('R22: a run with one member left goes on past 60 seconds', async (t) => {
  const world = await t.startGame(game);
  const { coach, coachLeaves, clearGate, logOut } = tools(world);
  const [alice, bob] = (await crewOf(world, 'alice', 'bob')) as [Bot, Bot];
  await throughGate(alice, bob);
  const road = copyOf(world, alice);
  clearGate(road);
  await coachLeaves(road);
  await logOut(bob);
  await world.advance({ seconds: 65 });
  expect(copyOf(world, alice)).toBe(road);
  expect(coach.status(road)?.state).toBe('moving');
  expect(copyOf(world, await world.bot('bob'))).toBe(road);
});

scenario('R3: whoever joins the party after the coach has left is sent back to the yard', async (t) => {
  const world = await t.startGame(game);
  const { names, coachLeaves } = tools(world);
  const [alice, bob, carol] = (await crewOf(world, 'alice', 'bob', 'carol')) as [Bot, Bot, Bot];
  await throughGate(alice, bob);
  const road = copyOf(world, alice);
  await coachLeaves(road);
  await throughGate(carol);
  await carol.waitFor(() => carol.mapId() === YARD);
  await world.advance({ ticks: 1 });
  expect(told(carol)).toEqual(['Your crew is already on the road.']);
  expect(names(road)).toEqual(['alice', 'bob']);
});

scenario('R3: if everyone logs out during the count no coach leaves, and the next to come back starts a new count', async (t) => {
  const world = await t.startGame(game);
  const { coach, names, coachLeaves, logOut } = tools(world);
  const [alice] = (await crewOf(world, 'alice')) as [Bot];
  await throughGate(alice);
  const road = copyOf(world, alice);
  await logOut(alice);
  await world.advance({ seconds: 30 });
  expect(coach.status(road)).toBeUndefined();
  const again = await world.bot('alice');
  expect(copyOf(world, again)).toBe(road);
  const back = world.tick;
  await coachLeaves(road);
  expect(world.tick - back).toBeGreaterThanOrEqual(595);
  await world.advance({ ticks: 1 });
  expect(names(road)).toEqual(['alice']);
});

scenario('R3: after a server restart mid-run the crew starts again from the yard', async (t) => {
  const world = await t.startGame(game);
  const { coachLeaves } = tools(world);
  const [alice, bob] = (await crewOf(world, 'alice', 'bob')) as [Bot, Bot];
  await throughGate(alice, bob);
  await coachLeaves(copyOf(world, alice));
  world.restart();
  for (const name of ['alice', 'bob']) {
    const again = await world.bot(name);
    await again.waitFor(() => again.mapId() === YARD);
    await world.advance({ ticks: 1 });
    expect(told(again)).toEqual(['That run is over.']);
  }
  await world.advance({ seconds: 2 });
  expect(tools(world).copies()).toEqual([]);
});

scenario('R30: with room for 2 copies, a third party is refused at the gate until a copy closes', async (t) => {
  const { project, scripts } = await openProject(game);
  if (project === null) throw new Error('The game could not be read.');
  const modules = (project.config.modules as [{ def: { id: string } }, object][]).map(([module, config]) =>
    module.def.id === 'instances' ? [module, { ...config, maxInstances: 2 }] : [module, config],
  );
  project.config = { ...project.config, modules } as typeof project.config;
  const world = await t.startGame(project, { scripts });
  const { copies, logOut } = tools(world);
  const [alice, bob] = (await crewOf(world, 'alice', 'bob')) as [Bot, Bot];
  await throughGate(alice);
  const [carol, dave] = (await crewOf(world, 'carol', 'dave')) as [Bot, Bot];
  await throughGate(carol, dave);
  const [erin, frank] = (await crewOf(world, 'erin', 'frank')) as [Bot, Bot];

  const [x, y] = YARD_GATE[0] as Point;
  expect(await erin.moveTo(x - 1, y)).toEqual({ ok: true });
  await erin.intent('core:step', { dir: 'east' });
  await world.advance({ seconds: 1 });
  // Put back out of the gateway.
  expect([erin.mapId(), erin.self().x, erin.self().y]).toEqual([YARD, x - 1, y]);
  expect(told(erin)).toEqual(['The road is full tonight.']);
  expect(told(frank)).toEqual([]);
  // Pushing at it does not say so again at every step.
  for (let i = 0; i < 3; i++) await erin.intent('core:step', { dir: 'east' }).then(() => world.advance({ ms: 500 }));
  expect(told(erin)).toHaveLength(1);
  expect(await erin.moveTo(x - 3, y)).toEqual({ ok: true });
  // A full road still has room for the rest of a crew that is on it.
  await throughGate(bob);
  expect(copyOf(world, bob)).toBe(copyOf(world, alice));

  await logOut(carol);
  await logOut(dave);
  while (copies().length === 2) await world.advance({ seconds: 1 });
  await throughGate(erin);
  expect(told(erin)).toHaveLength(1);
}, 60_000);
