import { type HeadlessClient, headlessClient } from '@flagstone-engine/client';
import { clientContent } from '@flagstone-engine/server';
import type { TestWorld } from '@flagstone-engine/testkit';

type Bot = Awaited<ReturnType<TestWorld['bot']>>;

/**
 * The game's own browser code for one bot's player, without a page: it is
 * given every message the server has sent that bot, and `catchUp` gives it
 * those that have come since and moves its clock on. What comes in the meantime
 * counts from the last `catchUp`, so call it before something that is timed. `modules` are the client parts it runs.
 */
export function browserOf(world: TestWorld, bot: Bot, modules: readonly unknown[]): { client: HeadlessClient; catchUp(): void } {
  const { project, modules: enabled } = world.server;
  const client = headlessClient({ content: clientContent(project, 0, enabled.contentTypes, enabled.serverOnlyContent), modules });
  let read = 0;
  const catchUp = (): void => {
    for (const message of bot.received.slice(read)) client.receive(message);
    read = bot.received.length;
    client.setClock((world.tick * 1000) / world.server.world.tickRate);
  };
  catchUp();
  return { client, catchUp };
}
