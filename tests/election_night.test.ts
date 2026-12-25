import { fileURLToPath } from 'node:url';
import type { EntityId } from '@flagstone-engine/schema';
import { type MapInstance, Sprite } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { CRUMBS_KENNEL_AT, office } from '../map-scripts/post_road.ts';
import { MailPost, OfficeCounter } from '../modules/run/shared.ts';
import { copyOf } from '../modules/shared/test_road.ts';
import { eventsOf } from './bot_runner.ts';
import { setOutOn } from './play_night.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const ROAD = 'night-mail:post_road';
const ELECTION = { id: 'night-mail:night_5', night: 5, name: 'Election Night' };
const NAMES = ['alice', 'bob', 'carol', 'dan', 'erin'];
type Bot = Awaited<ReturnType<TestWorld['bot']>>;

/** A crew on night 5's road, just after the coach has left. */
async function coachLeft(world: TestWorld, size: number): Promise<{ alice: Bot; road: MapInstance }> {
  const [alice] = (await setOutOn(world, ELECTION, NAMES.slice(0, size))) as [Bot];
  const road = copyOf(world, alice);
  await alice.waitFor(() => world.server.modules.use('coach').status(road) !== undefined, { timeoutTicks: 20 * 60, what: 'the coach to leave' });
  return { alice, road };
}

for (const size of [2, 3, 4, 5])
  scenario(`R19, R21: Election Night has 18 bags and a best score of 230 for a crew of ${size}, and both dogs are out`, async (t) => {
    const world = await t.startGame(game);
    const { road } = await coachLeft(world, size);
    expect(world.server.modules.use('run').score(road)).toMatchObject({ bags: 18, best: 230 });
    // Two at every village, at its office or on its mail post.
    const bags = new Map<string, number>();
    for (const [component, ids] of [[OfficeCounter, road.entities.with(OfficeCounter)], [MailPost, road.entities.with(MailPost)]] as const)
      for (const id of ids) {
        const at = road.entities.get(id, component);
        if (at !== undefined) bags.set(at.village, (bags.get(at.village) ?? 0) + at.bags);
      }
    expect([...bags.values()]).toEqual([2, 2, 2, 2, 2, 2]);
    expect(world.server.modules.use('roadworks').dogs(road).map(({ name }) => name).sort()).toEqual(['Biscuit', 'Crumb']);
  });

scenario('R1, R17, R18: with both bars swung and the lamps lit, night 5 comes to the quay 576 seconds after the coach left', async (t) => {
  const world = await t.startGame(game);
  const { alice, road } = await coachLeft(world, 2);
  const [roadworks, coach] = [world.server.modules.use('roadworks'), world.server.modules.use('coach')];
  for (const { entity } of roadworks.gates(road)) roadworks.removeGate(road, entity);
  for (const { entity } of roadworks.branches(road)) roadworks.clearBranch(road, entity);
  roadworks.putSheep(road, 0);
  expect(roadworks.bars(road).map(({ name, washout }) => [name, washout])).toEqual([
    ["Hobb's Fork", { roadTile: 1000, otherWay: false }],
    ['Gallows Corner', { roadTile: 2050, otherWay: false }],
  ]);
  for (const { entity } of roadworks.bars(road)) roadworks.swingBar(road, entity);
  // Lamps burn 40 seconds: 166 road tiles.
  for (const { roadTile, lamps } of roadworks.bridges(road)) {
    await alice.waitFor(() => (coach.status(road)?.tile ?? 0) >= roadTile - 100, { timeoutTicks: 20 * 400, what: `the coach near ${roadTile}` });
    for (const { entity } of lamps) roadworks.lightLamp(road, entity);
    expect((roadworks.bridges(road).find((b) => b.roadTile === roadTile)?.lamps[0]?.until ?? 0) - road.tick).toBe(40 * 20);
  }
  while ((coach.status(road)?.tile ?? 0) < 2400 && coach.status(road)?.state === 'moving') await world.advance({ ticks: 1 });
  const [{ atMs }] = eventsOf(alice, 'run:coachLeaves') as [{ atMs: number }];
  expect(coach.status(road)?.tile).toBe(2400);
  expect(world.tick * 50 - atMs).toBe(576_000);
}, 60_000);

scenario("R16: Crumb guards Dunmere's causeway, in a coat of his own", async (t) => {
  const world = await t.startGame(game);
  const { alice, road } = await coachLeft(world, 4);
  const crumb = world.server.modules.use('roadworks').dogs(road).find(({ name }) => name === 'Crumb');
  const [x, y] = CRUMBS_KENNEL_AT;
  expect(crumb).toMatchObject({ kennel: 'kennel_dunmere', home: { x, y: y + 1 }, state: 'home' });
  expect(road.entities.get(crumb?.entity as EntityId, Sprite)?.spriteId).toBe('night-mail:dog_crumb');
  const [planks] = office('dunmere').door;
  expect(world.command(`teleport alice ${planks} ${y + 7} 0 ${ROAD}`)).toMatchObject({ ok: true });
  await alice.waitFor(() => alice.self().y === y + 7);
  world.server.modules.use('inventory').give(alice.self().id as EntityId, 'night-mail:bag_up');
  await alice.waitFor(() => eventsOf(alice, 'coach:knockedDown').length > 0, { timeoutTicks: 100, what: 'Crumb to trip her' });
  expect(eventsOf(alice, 'roadworks:dogBarked')).toMatchObject([{ dog: crumb?.entity }]);
});
