import { fileURLToPath } from 'node:url';
import type { EntityId, MapId } from '@flagstone-engine/schema';
import { type MapInstance, Movement, Position } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import type {} from '../coach/shared.ts';
import { putOn, queueStep } from './moves.ts';
import { botOnField } from './test_field.ts';

const game = fileURLToPath(new URL('../..', import.meta.url));

/** A bot standing on (10, 8), open grass of the test map. */
async function standing(world: TestWorld, name = 'alice') {
  const bot = await botOnField(world, name);
  expect(await bot.moveTo(10, 8)).toEqual({ ok: true });
  const instance = world.instance('night-mail:test') as MapInstance;
  const id = bot.self().id as EntityId;
  return { bot, instance, id, onServer: () => instance.entities.get(id, Position) };
}

for (const slideMs of [0, 200])
  scenario(`moves: putOn moves a player at once and ends their walk (slide ${slideMs} ms)`, async (t) => {
    const world = await t.startGame(game);
    const { bot, instance, id, onServer } = await standing(world);
    expect(await bot.intent('core:moveTo', { x: 20, y: 8, floor: 0 })).toEqual({ ok: true });
    await world.advance({ ticks: 6 });
    const from = onServer() as { x: number; y: number };
    expect(from.x).toBeGreaterThan(10);

    putOn(instance, id, { x: 11, y: 7, floor: 0 }, slideMs);
    expect(onServer()).toMatchObject({ x: 11, y: 7 });
    expect(instance.isFree(from.x, from.y, 0)).toBe(true);
    expect(instance.isFree(from.x + 1, from.y, 0)).toBe(true); // the tile she was stepping onto
    await world.advance({ ticks: 1 });
    expect(bot.self().get(Position)).toMatchObject({ x: 11, y: 7 });
    expect(bot.self().get(Movement)?.step?.ticks ?? 0).toBe(slideMs / 50);
    await world.advance({ seconds: 2 });
    expect(onServer()).toMatchObject({ x: 11, y: 7 });
    expect(await bot.step('west')).toEqual({ ok: true });
    expect(onServer()).toMatchObject({ x: 10, y: 7 });
  });

scenario('moves: the coach drives on, on time, over a tile a player was just put off', async (t) => {
  const world = await t.startGame(game);
  const { bot, instance, id, onServer } = await standing(world);
  const coach = world.server.modules.use('coach');
  expect(await bot.moveTo(12, 5)).toEqual({ ok: true });
  const path = Array.from({ length: 26 }, (_, i) => ({ x: i + 2, y: 5, floor: 0 }));
  coach.start(instance, { path, paceMs: 300 });
  await world.advance({ ticks: 1 + 7 * 6 - 1 }); // the leaders enter (12, 5), tile 10, on the next tick
  expect(coach.status(instance)).toMatchObject({ tile: 8 });
  putOn(instance, id, { x: 12, y: 6, floor: 0 }, 200);
  await world.advance({ ticks: 1 + 9 * 6 });
  expect(coach.status(instance)).toMatchObject({ tile: 18, state: 'moving' });
  expect(onServer()).toMatchObject({ x: 12, y: 6 });
});

scenario('moves: queueStep walks a player one tile, at their own speed', async (t) => {
  const world = await t.startGame(game);
  const { bot, instance, id, onServer } = await standing(world);
  queueStep(instance, id, 'north');
  await world.advance({ ticks: 1 });
  expect(onServer()).toMatchObject({ x: 10, y: 8, facing: 'north' });
  await world.advance({ ticks: 3 });
  expect(onServer()).toMatchObject({ x: 10, y: 8 });
  await world.advance({ ticks: 1 });
  expect(onServer()).toMatchObject({ x: 10, y: 7 });
  await world.advance({ seconds: 1 });
  expect(bot.self().get(Position)).toMatchObject({ x: 10, y: 7 });
});

scenario('moves: a queued step is lost when the way is blocked, or when the player presses a key', async (t) => {
  const world = await t.startGame(game);
  const { bot, instance, id, onServer } = await standing(world);
  expect(await bot.moveTo(7, 8)).toEqual({ ok: true });
  queueStep(instance, id, 'south'); // a tree
  await world.advance({ seconds: 1 });
  expect(onServer()).toMatchObject({ x: 7, y: 8 });

  // Mid-step both wait for the step to end, and the later one replaces the earlier.
  expect(await bot.intent('core:step', { dir: 'east' })).toEqual({ ok: true });
  queueStep(instance, id, 'north');
  await world.advance({ ticks: 1 });
  expect(await bot.intent('core:step', { dir: 'east' })).toEqual({ ok: true });
  await world.advance({ seconds: 1 });
  expect(onServer()).toMatchObject({ x: 9, y: 8 });
});

scenario('moves: requestTransfer sends a crew from its own copy to another map', async (t) => {
  const world = await t.startGame(game);
  const bots = await world.bots('alice', 'bob');
  for (const bot of bots) {
    world.command(`teleport ${bot.name} 20 8 0 night-mail:test_private`);
    await bot.waitFor(() => bot.mapId() === 'night-mail:test_private');
  }
  const ids = bots.map((b) => b.self().id as EntityId);
  for (const id of ids)
    world.server.world
      .instanceOf(id)
      ?.requestTransfer(id, { map: 'night-mail:test' as MapId, x: 3, y: 5, floor: 0 });
  await world.advance({ ticks: 2 });
  expect(bots.map((b) => b.mapId())).toEqual(['night-mail:test', 'night-mail:test']);
  // Side by side: the second takes the nearest free tile.
  expect(bots.map((b) => [b.self().x, b.self().y])).toEqual([[3, 5], [3, 4]]);
});
