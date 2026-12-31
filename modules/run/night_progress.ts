import type { EntityId } from '@flagstone-engine/schema';
import type { ServerContext } from '@flagstone-engine/server';
import type { MapInstance } from '@flagstone-engine/sim';
import type { NightCard } from './night_card.ts';
import { type Lamp, NightOpened, Progress, type RunScore, type runModule, UNLOCK_PERCENT } from './shared.ts';

/** What a character has finished, opened and earned (R20), saved on the character as `run:progress`. */
export interface NightProgress {
  /** Whether a night on the board is open to the character (R20). */
  isOpen(player: EntityId, card: NightCard): boolean;
  /** The best lamp the character has earned on a card. */
  lamp(player: EntityId, cardId: string): Lamp | undefined;
  /** Whether the character has ever finished a night on the board. */
  hasFinished(player: EntityId): boolean;
  /** Whether the character has finished the night with this number. */
  hasFinishedNight(player: EntityId, night: number): boolean;
  /** Opens the night with this number to a character for good, for an admin. False if it was open. */
  open(player: EntityId, night: number): boolean;
  /** The run on a copy of the road is over: saves what it earned on every character there. */
  finish(instance: MapInstance, card: { readonly id: string; readonly night?: number | undefined }, result: RunScore): void;
}

type Saved = ReturnType<typeof Progress.schema.parse>;
const NOTHING: Saved = { opened: [], best: {} };
const LAMPS: readonly (Lamp | undefined)[] = [undefined, 'tin', 'brass', 'gold'];

/** A character's progress after a run that reached the quay. The better score and the better lamp may be from different runs. */
export function progressAfter(saved: Saved, card: { readonly id: string; readonly night: number }, result: RunScore): Saved {
  const before = saved.best[card.id];
  const lamp = LAMPS[Math.max(LAMPS.indexOf(before?.lamp), LAMPS.indexOf(result.lamp))];
  const next = card.night + 1;
  const opens = (result.aboard + result.delivered) * 100 >= result.bags * UNLOCK_PERCENT && !saved.opened.includes(next);
  return {
    opened: opens ? [...saved.opened, next].sort((a, b) => a - b) : saved.opened,
    best: { ...saved.best, [card.id]: { score: Math.max(before?.score ?? 0, result.score), ...(lamp !== undefined && { lamp }) } },
  };
}

export function nightProgress(ctx: ServerContext<typeof runModule>): NightProgress {
  const { world } = ctx;
  const cards = ctx.content('night_cards');
  const of = (player: EntityId): Saved => world.instanceOf(player)?.entities.get(player, Progress) ?? NOTHING;
  return {
    isOpen: (player, { night }) => night !== undefined && (night === 1 || of(player).opened.includes(night)),
    lamp: (player, cardId) => of(player).best[cardId]?.lamp,
    hasFinished: (player) => Object.keys(of(player).best).length > 0,
    hasFinishedNight: (player, night) => Object.keys(of(player).best).some((id) => cards.get(id)?.night === night),
    open: (player, night) => {
      const before = of(player);
      if (night === 1 || before.opened.includes(night)) return false;
      world.instanceOf(player)?.entities.set(player, Progress, { ...before, opened: [...before.opened, night].sort((a, b) => a - b) });
      ctx.saveNow([player]);
      return true;
    },
    finish: (instance, { id, night }, result) => {
      // A stopped run opens and earns nothing, and a card that is not on the board (practice) saves nothing.
      if (!result.atQuay || night === undefined) return;
      const here = ctx.players().flatMap(({ entity }) => (world.instanceOf(entity) === instance ? [entity] : []));
      const onBoard = [...cards.values()].map((card) => card.night);
      for (const player of here) {
        const before = of(player);
        const after = progressAfter(before, { id, night }, result);
        instance.entities.set(player, Progress, after);
        for (const opened of after.opened)
          if (!before.opened.includes(opened) && onBoard.includes(opened)) instance.events.emit(NightOpened, { entity: player, night: opened });
      }
      ctx.saveNow(here);
    },
  };
}
