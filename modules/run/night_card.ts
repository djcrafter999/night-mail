import { z } from '@flagstone-engine/schema';
import { MOST_BRANCHES } from './crew_size.ts';

/**
 * What a night card can switch on. The issue that builds a new problem adds
 * its name here, so a card cannot ask for one the game does not have yet.
 * Biscuit is not one of them: the night's number and the crew's size let him out (R21).
 */
export const NIGHT_FEATURES = ['toll_gates', 'branches', 'bags', 'sheep'] as const;
export type NightFeature = (typeof NIGHT_FEATURES)[number];

/**
 * The branch of each fork that can be open. The coach's path takes the High
 * Road and the Old Road; the low road and the new cut join these lists when the
 * coach can take them (issue 42).
 */
const HOBBS_ROADS = ['high_road'] as const;
const GALLOWS_ROADS = ['old_road'] as const;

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
        hobbs: z.enum(HOBBS_ROADS).describe("The branch the coach takes at Hobb's Fork."),
        gallows: z.enum(GALLOWS_ROADS).describe('The branch the coach takes at Gallows Corner.'),
      })
      .describe('Which branch of each fork is open (R17).'),
    lampMs: z
      .int()
      .positive()
      .optional()
      .describe('How long a bridge lamp burns (R18). Leave it out on a night without bridge lamps. Nothing uses it until issue 44.'),
    lanternRadius: z.int().positive().describe("The radius of each player's lantern, in tiles (R28)."),
  })
  .refine((card) => (card.features.includes('branches') ? card.branchSites.length >= MOST_BRANCHES : card.branchSites.length === 0), {
    path: ['branchSites'],
    message: `List ${MOST_BRANCHES} branch sites or more if the features include branches, and none if they do not.`,
  });
export type NightCard = z.output<typeof NightCardSchema>;
