import type { Rng } from '@flagstone-engine/sim';
import type { z } from '@flagstone-engine/schema';
import { type NightCard, OTHER_WAY } from './night_card.ts';
import type { RunEnded } from './shared.ts';

/** How many offices have two up bags on a rolled night. Always as many, so that every run has the same best score. */
export const ROLLED_TWO_BAGS = 3;

/** The card one copy of the road is set up from. */
export interface DealtCard extends NightCard {
  /** On a rolled night: the villages whose office has two up bags, for a crew of any size. */
  readonly twoBagsAt?: readonly string[];
}

function shuffled<T>(all: readonly T[], rng: Pick<Rng, 'int'>): T[] {
  const left = [...all];
  return all.map(() => left.splice(rng.int(0, left.length - 1), 1)[0] as T);
}

/** Rolls a card with `rolled` for one copy of the road. Any other card is dealt as it is, and takes nothing from `rng`. */
export function dealCard(card: NightCard, villages: readonly string[], rng: Pick<Rng, 'int'>): DealtCard {
  if (card.rolled === undefined) return card;
  return {
    ...card,
    forks: {
      hobbs: rng.int(0, 1) === 0 ? 'high_road' : 'low_road',
      gallows: rng.int(0, 1) === 0 ? 'old_road' : 'new_cut',
    },
    branchSites: shuffled(card.branchSites, rng),
    twoBagsAt: shuffled(villages, rng).slice(0, ROLLED_TWO_BAGS),
  };
}

/** What the result says was rolled, or undefined for a night that is always the same. */
export function rollOf(
  card: DealtCard,
  /** The road tiles where a branch fell for this crew. */
  branches: readonly number[],
  /** The villages in the order the road comes to them. */
  villages: readonly { readonly village: string; readonly name: string; readonly roadTile: number }[],
): NonNullable<z.output<typeof RunEnded.schema>['roll']> | undefined {
  const { twoBagsAt } = card;
  if (twoBagsAt === undefined) return undefined;
  const near = (tile: number): string =>
    villages.reduce((a, b) => (Math.abs(b.roadTile - tile) < Math.abs(a.roadTile - tile) ? b : a)).name;
  return {
    washedOut: [OTHER_WAY[card.forks.hobbs], OTHER_WAY[card.forks.gallows]],
    branchesNear: [...branches].sort((a, b) => a - b).map(near),
    twoBagsAt: villages.filter(({ village }) => twoBagsAt.includes(village)).map(({ name }) => name),
  };
}
