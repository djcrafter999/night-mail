import type { EntityId, MapId } from '@flagstone-engine/schema';
import type { MapInstance } from '@flagstone-engine/sim';
import type { TestWorld } from '@flagstone-engine/testkit';
import type {} from '@flagstone-engine/parties/shared';

type Bot = Awaited<ReturnType<TestWorld['bot']>>;

const ROAD = 'night-mail:post_road' as MapId;

/**
 * The game with one road for everybody, `world.instance('night-mail:post_road')`,
 * for tests of what is on the road rather than of who shares it. In the game
 * each crew has its own (see `crewOf` and tests/crews.test.ts).
 */
export async function sharedRoad(start: Promise<TestWorld>): Promise<TestWorld> {
  const world = await start;
  const road = world.server.world.project.maps.get(ROAD);
  if (road === undefined) throw new Error(`There is no map ${ROAD}.`);
  Object.assign(road.meta, { instancePolicy: 'shared' });
  return world;
}

/** New bots in the yard, in one party led by the first. */
export async function crewOf(world: TestWorld, ...names: string[]): Promise<Bot[]> {
  const bots: Bot[] = [];
  // Long enough to keep every event of a run.
  for (const name of names) bots.push(await world.bot(name, { history: 40_000 }));
  const parties = world.server.modules.use('parties');
  const [leader, ...others] = bots.map((bot) => bot.self().id as EntityId);
  for (const member of others) {
    if (leader === undefined) break;
    for (const result of [parties.invite(leader, member), parties.answer(member, leader, true)])
      if (!result.ok) throw new Error(`The party could not be formed: ${result.code}`);
  }
  return bots;
}

/** The running copy of a map a bot is on. */
export function copyOf(world: TestWorld, bot: Bot): MapInstance {
  const instance = world.server.world.instanceOf(bot.self().id as EntityId);
  if (instance === undefined) throw new Error(`${bot.name} is on no map.`);
  return instance;
}
