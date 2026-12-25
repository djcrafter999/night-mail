import { fileURLToPath } from 'node:url';
import { GroundItem } from '@flagstone-engine/inventory/shared';
import type { EntityId } from '@flagstone-engine/schema';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { office, type Point } from '../map-scripts/post_road.ts';
import { calls } from '../modules/calls/client.ts';
import { coach } from '../modules/coach/client.ts';
import { roadworks } from '../modules/roadworks/client.ts';
import { run } from '../modules/run/client.ts';
import { browserOf } from '../modules/shared/test_client.ts';
import { copyOf, crewOf } from '../modules/shared/test_road.ts';
import { beside } from './crew_plan.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const ROAD = 'night-mail:post_road';
type Bot = Awaited<ReturnType<TestWorld['bot']>>;

async function put(world: TestWorld, bot: Bot, [x, y]: Point): Promise<void> {
  expect(world.command(`teleport ${bot.name} ${x} ${y} 0 ${ROAD}`)).toMatchObject({ ok: true });
  await bot.waitFor(() => bot.mapId() === ROAD && bot.self().x === x && bot.self().y === y);
}

/** Wren, who carries, Robin beside them, and Jay far away: what each of the three sees Wren carry. */
async function threeOnTheRoad(world: TestWorld, wrenAt: Point, robinAt: Point) {
  const [wren, robin, jay] = (await crewOf(world, 'Wren', 'Robin', 'Jay')) as [Bot, Bot, Bot];
  await put(world, wren, wrenAt);
  await put(world, robin, robinAt);
  await put(world, jay, beside(2000));
  const id = wren.self().id as EntityId;
  const views = [wren, robin, jay].map((bot) => browserOf(world, bot, [coach, run, roadworks, calls].map((part) => [part, {}])));
  return {
    wren,
    robin,
    id,
    road: copyOf(world, wren),
    /** On the strips of Wren, Robin and Jay, and over Wren's head as each sees it. */
    seen: async () => {
      await world.advance({ ticks: 1 });
      const all = views.map(({ client, catchUp }) => {
        catchUp();
        const { strip, carriers } = client.use('calls');
        return { strip: strip()?.crew.find((c) => c.entity === id)?.bag, over: carriers().find((c) => c.entity === id)?.bag };
      });
      return { strips: all.map((v) => v.strip), over: all.map((v) => v.over) };
    },
  };
}
/** Everyone has it on the strip, and those who can see Wren have it over their head too. */
const shows = (bag: string) => ({ strips: [bag, bag, bag], over: [bag, bag, undefined] });
const NOTHING = { strips: [null, null, null], over: [undefined, undefined, undefined] };

scenario('the bag shows for every crew member on pick-up and goes on a drop', async (t) => {
  const world = await t.startGame(game);
  const { door, counter } = office('mossford');
  const { wren, robin, seen } = await threeOnTheRoad(world, [door[0], (door[1] + counter[1]) / 2], [door[0], door[1] + 2]);
  expect(await seen()).toEqual(NOTHING);
  // From the counter.
  expect(await wren.intent('roadworks:action', {})).toEqual({ ok: true });
  expect(await seen()).toEqual(shows('up'));
  expect(await wren.intent('inventory:drop', { bag: 0 })).toEqual({ ok: true });
  expect(await seen()).toEqual(NOTHING);
  // And from the ground.
  const bag = wren.entities().find((e) => e.get(GroundItem) !== undefined);
  expect(await wren.intent('inventory:pickUp', { entity: bag?.id })).toEqual({ ok: true });
  expect(await seen()).toEqual(shows('up'));
  expect(robin.self().name).toBe('Robin');
});

scenario('it goes when the bag is thrown aboard, and a clean swap puts the village\'s bag in its place until it is delivered', async (t) => {
  const world = await t.startGame(game);
  const { wren, id, road, seen } = await threeOnTheRoad(world, beside(200, -1), beside(202, -1));
  const { inventory, coach: driver, roadworks: works } = {
    inventory: world.server.modules.use('inventory'),
    coach: world.server.modules.use('coach'),
    roadworks: world.server.modules.use('roadworks'),
  };
  for (const { entity } of works.gates(road)) works.removeGate(road, entity);
  const bodyAt = async (tile: number): Promise<void> => {
    while ((driver.status(road)?.tile ?? 0) < tile + 2) await world.advance({ ticks: 1 });
  };
  inventory.give(id, 'night-mail:bag_up');
  driver.startOnRoad(road, 100);
  expect(await seen()).toEqual(shows('up'));
  await bodyAt(200);
  expect(await wren.intent('roadworks:action', {})).toEqual({ ok: true });
  expect(await seen()).toEqual(NOTHING);

  await put(world, wren, beside(330, -1));
  inventory.give(id, 'night-mail:bag_up');
  await bodyAt(330);
  expect(await wren.intent('roadworks:action', {})).toEqual({ ok: true });
  expect((await seen()).strips).toEqual(['mossford', 'mossford', 'mossford']);
  expect(world.server.modules.use('run').deliver(id, 'mossford')).toBe('delivered');
  expect((await seen()).strips).toEqual([null, null, null]);
});
