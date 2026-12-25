import type { EntityId } from '@flagstone-engine/schema';
import type { ServerContext } from '@flagstone-engine/server';
import { InviteIntent } from '@flagstone-engine/parties/shared';
import { CrewNotice, type runModule } from './shared.ts';

/**
 * ENGINE-GAP: https://github.com/djcrafter999/night-mail/issues/102. The parties
 * module says why an invitation was refused only in the chat window,
 * and chat is off. This tells the player instead, and leaves the refusing to
 * the engine. Remove it when the party window shows its own refusals.
 */
export function crewNotices(ctx: ServerContext<typeof runModule>): void {
  const parties = ctx.use('parties');

  /** Why the engine will refuse an invitation, in the order it checks. */
  const refusal = (from: EntityId, name: string): string | undefined => {
    const to = ctx.findPlayer(name);
    if (to === undefined) return `Nobody called ${name} is about.`;
    if (to.entity === from) return "That's you.";
    if (parties.partyOf(to.entity) !== undefined) return `${to.name} is already in a crew.`;
    if (parties.partyOf(from) === undefined) return undefined;
    if (parties.leader(from) !== from) return 'Only the leader can invite.';
    if (parties.members(from).length >= parties.config.maxSize) return 'The crew is full.';
    return undefined;
  };

  // The world-level guard, because only that one sees the name. It runs on whatever a browser sent.
  ctx.world.intents.guard((_instance, intent) => {
    if (intent.name !== InviteIntent.name) return undefined;
    const invite = InviteIntent.schema.safeParse(intent.data);
    const text = invite.success ? refusal(intent.entity, invite.data.name) : undefined;
    if (text !== undefined) ctx.notify(CrewNotice, { text }, [intent.entity]);
    return undefined;
  });
}
