import { fileURLToPath } from 'node:url';
import { LightSource } from '@flagstone-engine/lighting/shared';
import type { EntityId } from '@flagstone-engine/schema';
import { type MapInstance, Position } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { NIGHT, PATH, type Point } from '../map-scripts/post_road.ts';
import type {} from '../modules/coach/shared.ts';
import { sharedRoad } from '../modules/shared/test_road.ts';

type Bot = Awaited<ReturnType<TestWorld['bot']>>;

const game = fileURLToPath(new URL('..', import.meta.url));
const ROAD = 'night-mail:post_road';
const TEST = 'night-mail:test';
const [startX, startY] = PATH[0] as Point;

async function go(world: TestWorld, bot: Bot, name: string, map: string, x: number, y: number): Promise<void> {
  expect(world.command(`teleport ${name} ${x} ${y} 0 ${map}`)).toMatchObject({ ok: true });
  await bot.waitFor(() => bot.mapId() === map);
  await world.advance({ ticks: 2 });
}

/** The radius of the light a bot sees on an entity: 0 if it has none, or one that is out. */
const lightSeen = (bot: Bot, id: number): number => {
  const light = bot.see(id)?.get(LightSource);
  return light === undefined || light.intensity === 0 ? 0 : light.radius;
};

scenario('R28: each player on the road carries a light of radius 4, and a player elsewhere none', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const alice = await world.bot('alice');
  const bob = await world.bot('bob');
  const carol = await world.bot('carol');
  await go(world, alice, 'alice', ROAD, startX, startY + 2);
  await go(world, bob, 'bob', ROAD, startX + 3, startY + 2);

  const [a, b, c] = [alice, bob, carol].map((bot) => bot.self().id) as [number, number, number];
  // Their own, and each other's.
  for (const bot of [alice, bob]) expect([lightSeen(bot, a), lightSeen(bot, b)]).toEqual([4, 4]);
  expect(lightSeen(carol, c)).toBe(0);

  // It walks with her, goes out when she leaves the road, and is lit again when she is back.
  expect(await alice.step('east')).toEqual({ ok: true });
  expect(lightSeen(bob, a)).toBe(4);
  await go(world, alice, 'alice', TEST, 4, 6);
  expect(lightSeen(alice, alice.self().id)).toBe(0);
  expect(lightSeen(carol, alice.self().id)).toBe(0);
  expect(lightSeen(bob, b)).toBe(4);
  await go(world, alice, 'alice', ROAD, startX, startY + 2);
  expect(lightSeen(alice, alice.self().id)).toBe(4);
});

scenario('The road is dark, and the coach carries its lamps on the body', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const road = world.instance(ROAD) as MapInstance;
  expect(road.map.meta.properties['lighting']).toEqual({ ambient: NIGHT });
  const alice = await world.bot('alice');
  await go(world, alice, 'alice', ROAD, startX + 5, startY + 2);
  const { entities } = world.server.modules.use('coach').startOnRoad(road, 300);
  await world.advance({ seconds: 2 });
  expect(entities.map((id) => lightSeen(alice, id))).toEqual([0, 0, 6]);
  const body = road.entities.get(entities[2] as EntityId, Position);
  expect(body?.x).toBeGreaterThan(startX);
});
