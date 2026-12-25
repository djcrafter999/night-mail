import { z } from '@flagstone-engine/schema';
import { MOST_BRANCHES } from './crew_size.ts';

/**
 * What a night card can switch on. The issue that builds a new problem adds
 * its name here, so a card cannot ask for one the game does not have yet.
 * Biscuit is not one of them: the night's number and the crew's size let him out (R21).
 * `two_bags` puts two up bags at every office and `crumb` lets out Dunmere's dog, both for a crew of any size.
 */
export const NIGHT_FEATURES = ['toll_gates', 'branches', 'bags', 'sheep', 'swing_bars', 'bridge_lamps', 'two_bags', 'crumb'] as const;
export type NightFeature = (typeof NIGHT_FEATURES)[number];

/** The two ways at each fork, as the placed forks name them (`ways`). */
const HOBBS_ROADS = ['high_road', 'low_road'] as const;
const GALLOWS_ROADS = ['old_road', 'new_cut'] as const;
type Way = (typeof HOBBS_ROADS)[number] | (typeof GALLOWS_ROADS)[number];
/** The other way at the same fork: the one that is washed out when this one is open. */
export const OTHER_WAY: Readonly<Record<Way, Way>> = { high_road: 'low_road', low_road: 'high_road', old_road: 'new_cut', new_cut: 'old_road' };

/** A night: `content/night_cards/<name>.json`. */
export const NightCardSchema = z
  .strictObject({
    name: z.string().min(1).describe('The name of the night, as players read it.'),
    text: z
      .tuple([z.string().min(1), z.string().min(1)])
      .describe('The two lines under the name on the night board: the joke, and what is new that night.'),
    night: z
      .int()
      .positive()
      .optional()
      .describe('Its place on the night board. Night 1 is open to everyone; finishing a night opens the next (R20). Without it the card is not on the board.'),
    paceMs: z.int().positive().describe('Time the coach takes for a road tile (R1). Need not be a multiple of 50.'),
    features: z
      .array(z.enum(NIGHT_FEATURES))
      .refine((names) => new Set(names).size === names.length, 'A feature is listed twice.')
      .describe('The problems on the road that night. One that is not listed is not there.'),
    branchSites: z
      .array(z.string())
      .refine((sites) => new Set(sites).size === sites.length, 'A site is listed twice.')
      .default([])
      .describe('With branches: placed `branch_site`s in the order they are used. A crew of two has a branch on the first 2, a crew of five on the first 5 (R14, R21).'),
    forks: z
      .strictObject({
        hobbs: z.enum(HOBBS_ROADS).describe("The branch that is open at Hobb's Fork."),
        gallows: z.enum(GALLOWS_ROADS).describe('The branch that is open at Gallows Corner.'),
      })
      .describe('Which branch of each fork is open (R17). The coach takes it, unless the fork is one of `swingBars`.'),
    swingBars: z
      .array(z.enum(['hobbs', 'gallows']))
      .refine((names) => new Set(names).size === names.length, 'A fork is listed twice.')
      .default([])
      .describe('With swing_bars: the forks with a swing bar that night. The branch that is not open is washed out, and the bar starts set to send the coach there (R17). Any other fork is fixed.'),
    lampMs: z
      .int()
      .positive()
      .optional()
      .describe('With bridge_lamps: how long a bridge lamp burns (R18). Leave it out on a night without them.'),
    rolled: z
      .literal(true)
      .optional()
      .describe('Each run rolls which way at each fork is washed out, which of `branchSites` come first, and which three offices have two up bags. `forks` then counts for nothing.'),
    lanternRadius: z.int().positive().describe("The radius of each player's lantern, in tiles (R28)."),
  })
  .refine((card) => (card.features.includes('branches') ? card.branchSites.length >= MOST_BRANCHES : card.branchSites.length === 0), {
    path: ['branchSites'],
    message: `List ${MOST_BRANCHES} branch sites or more if the features include branches, and none if they do not.`,
  })
  .refine((card) => card.features.includes('swing_bars') === card.swingBars.length > 0, {
    path: ['swingBars'],
    message: 'List a fork or both if the features include swing_bars, and none if they do not.',
  })
  .refine((card) => card.features.includes('bridge_lamps') === (card.lampMs !== undefined), {
    path: ['lampMs'],
    message: 'Say how long a lamp burns if the features include bridge_lamps, and leave it out if they do not.',
  })
  .refine(({ rolled, features, swingBars }) => rolled === undefined || (features.includes('branches') && features.includes('bags') && !features.includes('two_bags') && swingBars.length === 2), {
    path: ['rolled'],
    message: 'A rolled night needs branches, bags and both swing bars, and rolls its own offices with two bags in place of two_bags.',
  });
export type NightCard = z.output<typeof NightCardSchema>;
