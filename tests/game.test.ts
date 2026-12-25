import { fileURLToPath } from 'node:url';
import { Bag, Equipment } from '@flagstone-engine/inventory/shared';
import { scenario } from '@flagstone-engine/testkit';
import { expect, test } from 'vitest';
import config from '../flagstone.config.ts';
import { botOnField } from '../modules/shared/test_field.ts';

const game = fileURLToPath(new URL('..', import.meta.url));

test("only the six engine modules and the game's own are on", () => {
  const ids = (config.modules ?? []).map((entry) => (entry as [{ def: { id: string } }, unknown])[0].def.id);
  expect(ids.sort()).toEqual(['audio', 'calls', 'coach', 'instances', 'inventory', 'lighting', 'npc', 'parties', 'roadworks', 'run']);
});

scenario('a new character has one bag slot and no equipment slots', async (t) => {
  const world = await t.startGame(game);
  const alice = await world.bot('alice');
  expect(alice.self().get(Bag)?.slots).toEqual([null]);
  expect(alice.self().get(Equipment)?.slots ?? {}).toEqual({});
  const refused = { ok: false, code: 'bad_slot' };
  // The starter's slots are gone, not just empty.
  for (const equip of ['head', 'chest', 'legs', 'feet', 'main_hand', 'off_hand'])
    expect(await alice.intent('inventory:move', { from: { bag: 0 }, to: { equip } })).toMatchObject(refused);
  expect(await alice.intent('inventory:move', { from: { bag: 0 }, to: { bag: 1 } })).toMatchObject(refused);
});

scenario('a player walks the test map from one end of its road to the other', async (t) => {
  const world = await t.startGame(game);
  const alice = await botOnField(world, 'alice');
  for (const [x, y] of [
    [28, 5],
    [28, 18],
    [2, 18],
  ] as const)
    expect(await alice.moveTo(x, y)).toEqual({ ok: true });
});
