import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import type { NightCard } from '../modules/run/night_card.ts';
import { nightLoad } from '../modules/run/crew_size.ts';
import { dealCard } from '../modules/run/roll.ts';
import { bestScore, lampOf } from '../modules/run/score.ts';
import { rotaFor } from './crew_rota.ts';

const VILLAGES = ['mossford', 'nettlecombe', 'hobbs_end', 'crowle', 'thrush_hill', 'dunmere'];
const card = (name: string) => JSON.parse(readFileSync(new URL(`../content/night_cards/${name}.json`, import.meta.url), 'utf8')) as NightCard;

/** The lamp a crew earns that makes no mistake, on a road as it was dealt. */
function lampFor(dealt: ReturnType<typeof dealCard>, size: number) {
  const load = nightLoad(dealt, size);
  const best = bestScore({ upBags: VILLAGES.reduce((sum, village) => sum + load.upBags(village), 0), downBags: VILLAGES.length });
  return lampOf({ score: rotaFor(dealt, size).score, best, atQuay: true });
}

for (const size of [2, 3, 4, 5]) {
  test(`R21: a crew of ${size} has the time to earn a gold lamp on each of the five nights`, () => {
    for (const night of [1, 2, 3, 4, 5]) expect(lampFor(card(`night_${night}`), size), `night ${night}`).toBe('gold');
  });

  test(`R21: a crew of ${size} has the time to earn a gold lamp on any road of Dealer's Choice`, () => {
    let n = size;
    const rng = { int: (min: number, max: number) => min + ((n = (n * 48_271) % 2_147_483_647) % (max - min + 1)) };
    for (let roll = 1; roll <= 12; roll++) expect(lampFor(dealCard(card('night_wild'), VILLAGES, rng), size), `roll ${roll}`).toBe('gold');
  });
}
