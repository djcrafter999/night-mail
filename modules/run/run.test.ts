import { fileURLToPath } from 'node:url';
import { Bag, GroundItem } from '@flagstone-engine/inventory/shared';
import type { EntityId } from '@flagstone-engine/schema';
import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { botOnField } from '../shared/test_field.ts';
import type {} from './shared.ts';

const game = fileURLToPath(new URL('../..', import.meta.url));
const at = { x: 4, y: 5, floor: 0 };

function must<T>(value: T | undefined): T {
  if (value === undefined) throw new Error('missing');
  return value;
}

scenario('R7: a second bag is refused, and a dropped bag can be picked up by someone else', async (t) => {
  const world = await t.startGame(game);
  const alice = await botOnField(world, 'alice');
  const bob = await botOnField(world, 'bob');
  const inventory = world.server.modules.use('inventory');
  const run = world.server.modules.use('run');
  const test = must(world.instance('night-mail:test'));
  const ground = (item: string) => test.entities.with(GroundItem).filter((id) => test.entities.get(id, GroundItem)?.item === item);
  const [up] = inventory.spawnGround(test, at, 'night-mail:bag_up', 1);
  const [mossford] = inventory.spawnGround(test, at, 'night-mail:bag_mossford', 1);
  await world.advance({ ticks: 2 });

  expect(await alice.intent('inventory:pickUp', { entity: up })).toEqual({ ok: true });
  expect(alice.self().get(Bag)?.slots).toEqual([{ item: 'night-mail:bag_up', count: 1 }]);

  expect(await alice.intent('inventory:pickUp', { entity: mossford })).toEqual({ ok: false, code: 'one_bag' });
  await world.advance({ ticks: 2 });
  const refusals = (bot: typeof alice) => bot.events().filter((e) => e.name === 'run:secondBagRefused').map((e) => e.data);
  expect(refusals(alice)).toEqual([{ text: "You've only two arms." }]);
  expect(refusals(bob)).toEqual([]);
  // The guard is asked only about a pick-up whose data is right, whatever a browser sends.
  for (const data of [null, 7, 'bag', {}, { entity: null }, { entity: 'x' }])
    expect(await alice.intent('inventory:pickUp', data), JSON.stringify(data)).toEqual({ ok: false, code: 'invalid_data' });
  await world.advance({ ticks: 2 });
  expect(refusals(alice)).toHaveLength(1);
  expect(alice.self().get(Bag)?.slots).toEqual([{ item: 'night-mail:bag_up', count: 1 }]);
  expect(ground('night-mail:bag_mossford')).toEqual([mossford]);

  expect(await alice.intent('inventory:drop', { bag: 0 })).toEqual({ ok: true });
  expect(run.carriedBag(alice.self().id as EntityId)).toBeUndefined();
  const [dropped] = ground('night-mail:bag_up');
  expect(await bob.intent('inventory:pickUp', { entity: dropped })).toEqual({ ok: true });
  expect(run.carriedBag(bob.self().id as EntityId)).toBe('night-mail:bag_up');
  // With empty hands again, alice may take the other bag.
  expect(await alice.intent('inventory:pickUp', { entity: mossford })).toEqual({ ok: true });
});

for (const name of ['bag_up', 'bag_mossford', 'bag_nettlecombe', 'bag_hobbs_end', 'bag_crowle', 'bag_thrush_hill', 'bag_dunmere'])
  scenario(`R7: a dropped ${name} is gone after 90 seconds`, async (t) => {
    const world = await t.startGame(game);
    const alice = await botOnField(world, 'alice');
    const item = `night-mail:${name}`;
    expect(world.server.modules.use('inventory').give(alice.self().id as EntityId, item)).toBe(0);
    expect(world.server.modules.use('run').carriedBag(alice.self().id as EntityId)).toBe(item);
    expect(await alice.intent('inventory:drop', { bag: 0 })).toEqual({ ok: true });
    const lying = () => must(world.instance('night-mail:test')).entities.with(GroundItem).length;
    await world.advance({ seconds: 88 });
    expect(lying()).toBe(1);
    await world.advance({ seconds: 2 });
    expect(lying()).toBe(0);
  });
