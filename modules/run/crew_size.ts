import type { DealtCard } from './roll.ts';

/** A row of the table under "Crew size" in docs/design.md (R21). */
interface CrewLoad {
  /** The villages whose office has two up bags; the others have one. */
  readonly twoBagsAt: readonly string[];
  /** The villages whose office is shut and whose bags go by the mail post on the road. */
  readonly postsAt: readonly string[];
  /** The same from night 5 on, Dealer's Choice too: with two bags at every office, two runners have no time for these lanes. */
  readonly latePostsAt?: readonly string[];
  readonly branches: number;
  readonly sheepPerCrossing: number;
  /** The first night Biscuit is out. */
  readonly biscuitFrom: number;
  /** How long one player alone takes to drag a branch clear (R14). */
  readonly dragMs: number;
}

/** The smallest crew. Its load is also the practice run's (R29). */
export const SMALLEST_CREW = 2;
/** The night from which a crew has the mail posts of `latePostsAt`. */
const LATE_NIGHT = 5;
/** The most branches a crew gets, so how many sites a card with branches lists. */
export const MOST_BRANCHES = 5;

const CREW_SIZES: Readonly<Record<2 | 3 | 4 | 5, CrewLoad>> = {
  2: {
    twoBagsAt: [], postsAt: ['nettlecombe', 'crowle', 'dunmere'], latePostsAt: ['mossford', 'nettlecombe', 'hobbs_end', 'crowle', 'dunmere'],
    branches: 2, sheepPerCrossing: 2, biscuitFrom: 3, dragMs: 3000,
  },
  3: { twoBagsAt: [], postsAt: ['dunmere'], branches: 3, sheepPerCrossing: 3, biscuitFrom: 2, dragMs: 4000 },
  4: { twoBagsAt: ['mossford', 'crowle', 'thrush_hill'], postsAt: [], branches: 4, sheepPerCrossing: 4, biscuitFrom: 2, dragMs: 4000 },
  5: { twoBagsAt: ['mossford', 'nettlecombe', 'crowle', 'thrush_hill'], postsAt: [], branches: MOST_BRANCHES, sheepPerCrossing: 5, biscuitFrom: 1, dragMs: 4000 },
};

/** What a night puts on the road for a crew. */
export interface NightLoad {
  /** The up bags a village's office opens with. */
  readonly upBags: (village: string) => number;
  /** The villages that use their mail post. A bigger crew has fewer. */
  readonly mailPosts: readonly string[];
  readonly branchSites: readonly string[];
  readonly sheepPerCrossing: number;
  readonly biscuit: boolean;
  readonly crumb: boolean;
  readonly dragMs: number;
}

/**
 * The load of a night for this many characters (R21). One alone gets a crew of
 * two's. A bigger crew's load has everything a smaller one's has, but for mail posts.
 */
export function nightLoad(
  { night, features, branchSites, twoBagsAt: rolled }: Pick<DealtCard, 'night' | 'features' | 'branchSites' | 'twoBagsAt'>,
  crewSize: number,
): NightLoad {
  const { twoBagsAt: bySize, postsAt, latePostsAt = postsAt, branches, sheepPerCrossing, biscuitFrom, dragMs } =
    CREW_SIZES[Math.min(5, Math.max(SMALLEST_CREW, crewSize)) as keyof typeof CREW_SIZES];
  // R21, but on a rolled night the roll says which offices, for every size.
  const twoBagsAt = rolled ?? bySize;
  return {
    upBags: (village) => {
      if (!features.includes('bags')) return 0;
      return features.includes('two_bags') || twoBagsAt.includes(village) ? 2 : 1;
    },
    mailPosts: !features.includes('bags') ? [] : night !== undefined && night >= LATE_NIGHT ? latePostsAt : postsAt,
    branchSites: features.includes('branches') ? branchSites.slice(0, branches) : [],
    sheepPerCrossing: features.includes('sheep') ? sheepPerCrossing : 0,
    // Practice has no number, and no dog.
    biscuit: night !== undefined && night >= biscuitFrom,
    crumb: features.includes('crumb'),
    dragMs,
  };
}
