import type { EntityId } from '@flagstone-engine/schema';
import type { NightCard } from './night_card.ts';
import type { Lamp } from './shared.ts';

/** What the yard needs to know of a character's saved progress. */
export interface NightProgress {
  /** Whether a night on the board is open to the character (R20). */
  isOpen(player: EntityId, card: NightCard): boolean;
  /** The best lamp the character has earned on a card. */
  lamp(player: EntityId, cardId: string): Lamp | undefined;
  /** Whether the character has ever finished a run. */
  hasFinished(player: EntityId): boolean;
}

/** Nothing is saved until issue 23, which replaces this: night 1 is open, and nobody has finished a run. */
export const NO_PROGRESS: NightProgress = {
  isOpen: (_player, card) => card.night === 1,
  lamp: () => undefined,
  hasFinished: () => false,
};
