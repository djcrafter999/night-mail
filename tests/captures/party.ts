import type { CaptureContext } from '@flagstone-engine/cli';

type Bot = Awaited<ReturnType<CaptureContext['bot']>>;

/** Puts the browser's player in a bot's party, so that both are on the same copy of the road: the bot invites, the player presses Join. */
export async function joinParty(c: CaptureContext, bot: Bot): Promise<void> {
  const { ok } = await bot.intent('parties:invite', { name: c.player.name });
  c.expect(ok, `${bot.name} could not invite ${c.player.name}`);
  await c.waitFor(async () => (await c.player.panel('parties:invites')) !== null, { message: 'no invitation showed' });
  await c.player.press('Tab');
  await c.player.press('Enter');
  await c.waitFor(() => bot.events().some((e) => e.name === 'parties:joined'), { message: 'the player did not join' });
}
