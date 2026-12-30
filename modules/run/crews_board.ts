import { type EntityId, z } from '@flagstone-engine/schema';
import type { ServerContext } from '@flagstone-engine/server';
import { type MapInstance, PlayerControlled } from '@flagstone-engine/sim';
import type {} from '../roadworks/shared.ts';
import type { NightProgress } from './night_progress.ts';
import { CREWS_BOARD_TILES, CrewClass, type CrewMember, CrewsBoardOpened, type RunScore, type runModule } from './shared.ts';

/** How many runs the board keeps for each night and class of crew (R26). */
export const BOARD_RUNS = 10;

/** The nights whose gold lamps earn a crew the silver horn. */
const HORN_NIGHTS = [1, 2, 3, 4, 5];

/** A run on the board as it is saved: the score, and who was on the crew list, under the names they had then. */
const SavedRunSchema = z.strictObject({
  score: z.int().nonnegative(),
  crew: z.array(z.strictObject({ character: z.string(), name: z.string() })),
});
export type SavedRun = z.output<typeof SavedRunSchema>;

/**
 * What the module's store holds for a night and class, best run first, under `crews:<class>:<card ID>`. A change of
 * shape needs a new version and code that reads the old one.
 */
const SavedRunsSchema = z.strictObject({ version: z.literal(1), runs: z.array(SavedRunSchema) });

/** The class a crew is listed in. A crew of one is in neither. */
export function crewClass(size: number): CrewClass | undefined {
  if (size < 2) return undefined;
  return size <= 3 ? 'small' : 'large';
}

/** The board after another run: the ten best in order. Of two equal scores the older stays ahead. */
export function boardAfter(runs: readonly SavedRun[], run: SavedRun): SavedRun[] {
  const place = runs.findIndex(({ score }) => score < run.score);
  return runs.toSpliced(place === -1 ? runs.length : place, 0, run).slice(0, BOARD_RUNS);
}

export interface CrewsBoard {
  /** A run is over: lists it if it reached the quay on a night of the night board, and is among the best. After `progress` has saved it. */
  record(instance: MapInstance, card: { readonly id: string; readonly night?: number | undefined }, result: RunScore, crew: readonly CrewMember[]): void;
}

/** The best-crews board in the yard (R26), kept in the module's store. */
export function crewsBoard(ctx: ServerContext<typeof runModule>, progress: NightProgress): CrewsBoard {
  const { store } = ctx;
  const cards = ctx.content('night_cards');
  const keyOf = (cardId: string, size: CrewClass): string => `crews:${size}:${cardId}`;
  const runsOf = (cardId: string, size: CrewClass): SavedRun[] => {
    const saved = store.get(keyOf(cardId, size));
    return saved === undefined ? [] : SavedRunsSchema.parse(saved).runs;
  };
  // Saved runs of a shape this version cannot read stop the server here, before anything is written over them.
  for (const key of store.keys('crews:')) SavedRunsSchema.parse(store.get(key));

  /** Characters with a gold lamp on each of the five nights. Kept here because a character who is away cannot be asked. */
  const hornKey = (character: string): string => `horn:${character}`;
  const hasFiveGolds = (player: EntityId): boolean =>
    HORN_NIGHTS.every((night) => [...cards].some(([id, card]) => card.night === night && progress.lamp(player, id) === 'gold'));

  const shown = (cardId: string, size: CrewClass) =>
    runsOf(cardId, size).map(({ score, crew }) => ({
      score,
      crew: crew.map(({ name }) => name),
      horn: crew.every(({ character }) => store.get(hornKey(character)) === true),
    }));
  const nights = () =>
    Object.fromEntries(
      [...cards].flatMap(([id, card]) => (card.night === undefined ? [] : [[id, { small: shown(id, 'small'), large: shown(id, 'large') }]])),
    );

  // The action key opens the board from any tile beside it.
  ctx.use('roadworks').features((instance) =>
    ctx
      .placed('crews_board')
      .filter(({ mapId }) => mapId === instance.mapId)
      .flatMap(({ entity: { x, y, floor } }) =>
        Array.from({ length: CREWS_BOARD_TILES }, (_, i) => ({
          at: { x: x + i, y, floor },
          use: (player: EntityId) => {
            ctx.notify(CrewsBoardOpened, { at: { x, y, floor }, nights: nights() }, [player]);
            return undefined;
          },
        })),
      ),
  );

  return {
    record: (instance, { id, night }, result, crew) => {
      if (!result.atQuay || night === undefined) return;
      for (const player of instance.entities.with(PlayerControlled)) {
        const character = instance.entities.get(player, PlayerControlled)?.characterId;
        if (character !== undefined && hasFiveGolds(player)) store.set(hornKey(character), true);
      }
      const size = crewClass(crew.length);
      if (size === undefined) return;
      const run = { score: result.score, crew: crew.map(({ character, name }) => ({ character, name })) };
      store.set(keyOf(id, size), { version: 1, runs: boardAfter(runsOf(id, size), run) });
    },
  };
}
