import type { TestWorld } from '@flagstone-engine/testkit';

type Bot = Awaited<ReturnType<TestWorld['bot']>>;

/** The test map: a small field with a road that bends twice, for tests that need no real place. */
export const FIELD = 'night-mail:test';

/** A new bot on the test map, on the west end of its road (3, 5). Characters start in the yard, so it is taken there. */
export async function botOnField(world: TestWorld, name: string): Promise<Bot> {
  const bot = await world.bot(name);
  const { ok, output } = world.command(`teleport ${name} 3 5 0 ${FIELD}`);
  if (!ok) throw new Error(output);
  await bot.waitFor(() => bot.mapId() === FIELD);
  return bot;
}
