import type {} from '@flagstone-engine/instances/shared';
import type {} from '@flagstone-engine/inventory/shared';
import { type EntityId, ref, z } from '@flagstone-engine/schema';
import { defineComponent, defineEvent, defineIntent, defineModule, type FloorPoint, FloorPointSchema, type MapInstance } from '@flagstone-engine/sim';
import { type NightCard, NightCardSchema } from './night_card.ts';
import { NoticeSchema } from './notice.ts';

/** The tag in `content/items/` that makes an item a mailbag. */
export const MAILBAG_TAG = 'mailbag';

/** What every office hands over its counter (R8). */
export const UP_BAG = 'night-mail:bag_up';

/** What one delivered down bag scores (R12). */
export const DELIVERY_POINTS = 10;

/** What an up bag thrown aboard the coach scores (R9), and what a clean swap adds (R10). */
export const ABOARD_POINTS = 10;
export const CLEAN_SWAP_POINTS = 5;

/** What the coach reaching the quay scores, and what each bag trampled or left to disappear costs (R19). */
export const QUAY_POINTS = 20;
export const LOST_POINTS = 5;

/** The time from the first player's arrival on the road to the coach leaving (R3). */
export const HEAD_START_MS = 30_000;

/** How long before the coach leaves the yard clock begins to strike: four strokes, a second apart, and then the horn. */
export const CLOCK_STRIKES_MS = 4000;

/** How long the result shows before the crew goes home (R23). */
export const RESULT_MS = 20_000;

/** Placed in a map as `village_sign`, one at each end of a village's limits (R10, R11). */
export const VillageSignSchema = z.strictObject({
  village: z.string().describe("The village's short name, as in its bag `night-mail:bag_<village>`."),
  name: z.string().describe('The name shown on the sign.'),
  roadTile: z.int().nonnegative().describe('The road tile the sign stands across from.'),
});

/** `night-mail:light_lantern`: what every player on the road carries (R28), pale yellow. Its radius is on the night card. */
export const LANTERN = { color: '#ffeeb0', intensity: 0.75, flicker: 0 } as const;

/** Placed in a map as `office_counter`. */
export const OfficeCounterSchema = z.strictObject({
  village: z.string().describe("The village's short name, as in its bag `night-mail:bag_<village>`."),
});

/** Placed in a map as `mail_post`: the post at a village's roadside (R21). */
export const MailPostSchema = z.strictObject({
  village: z.string().describe("The village's short name, as in its bag `night-mail:bag_<village>`."),
});

/** `night-mail:light_mail_post`: on a mail post in use, the pale blue of an office door. */
export const POST_LANTERN = { radius: 3, color: '#8fb4ff', intensity: 1, flicker: 0 } as const;

/** A post office counter on a running map, and the up bags it has left. `shut`: the village uses its mail post for this run. */
export const OfficeCounter = defineComponent({
  id: 'run:officeCounter',
  version: 1,
  schema: z.strictObject({ village: z.string(), bags: z.int().min(0), shut: z.literal(true).optional() }),
  sync: 'observers',
  persist: false,
});

/** A roadside mail post on a running map: whether this run uses it, and the up bags left on it (R21). */
export const MailPost = defineComponent({
  id: 'run:mailPost',
  version: 1,
  schema: z.strictObject({ village: z.string(), inUse: z.boolean(), bags: z.int().min(0) }),
  sync: 'observers',
  persist: false,
});

/** The module's config, given next to it in flagstone.config.ts: [run, { ... }]. */
export const RunConfigSchema = z.strictObject({
  card: ref('night_cards', 'The night card of a copy of the road whose crew has not picked a night at the board.').default(
    'night-mail:night_1',
  ),
  practiceCard: ref('night_cards', 'The night card of a player who goes out without a party (R29).').default('night-mail:practice'),
});
export type RunConfig = z.output<typeof RunConfigSchema>;

/** Placed in a map as `night_board`: the left tile of the board, which is `NIGHT_BOARD_TILES` wide. */
export const NightBoardSchema = z.strictObject({});
export const NIGHT_BOARD_TILES = 2;

/** Placed in a map as `crews_board`: the left tile of the best-crews board, which is `CREWS_BOARD_TILES` wide (R26). */
export const CrewsBoardSchema = z.strictObject({});
export const CREWS_BOARD_TILES = 2;

/** Placed in a map as `notice_wall`: the left tile of the wall, which is `NOTICE_WALL_TILES` wide. */
export const NoticeWallSchema = z.strictObject({});
export const NOTICE_WALL_TILES = 3;

/** Whether somebody stands beside a thing on a wall that is `tiles` wide, whose left tile is `left`. */
export function isBeside(at: FloorPoint | undefined, left: FloorPoint, tiles: number): boolean {
  return at !== undefined && at.floor === left.floor && Math.abs(at.y - left.y) <= 1 && at.x >= left.x - 1 && at.x <= left.x + tiles;
}

export const Lamp = z.enum(['tin', 'brass', 'gold']);
export type Lamp = z.output<typeof Lamp>;

/** The share of a night's bags aboard or delivered that opens the next night (R20), in percent. */
export const UNLOCK_PERCENT = 60;

/**
 * A character's progress, saved on the character. Data that does not match the schema is dropped when it loads, so a
 * change of shape needs a new version and a `migrate`.
 */
export const Progress = defineComponent({
  id: 'run:progress',
  version: 1,
  schema: z.strictObject({
    /** The numbers of the nights opened (the cards' `night`). Night 1 is open to everyone and is not listed. */
    opened: z.array(z.int().positive()),
    /** For each card ID with a finished run: the best score, and the best lamp if there is one. */
    best: z.record(z.string(), z.strictObject({ score: z.int().nonnegative(), lamp: Lamp.optional() })),
  }),
  sync: 'none',
  persist: true,
});

/**
 * The notices a character has read, by ID, saved on the character. Which ones they have earned is not saved: `Progress`
 * says which nights they have finished. The same rule for a change of shape holds as for `Progress`.
 */
export const NoticesRead = defineComponent({
  id: 'run:noticesRead',
  version: 1,
  schema: z.strictObject({ read: z.array(z.string()) }),
  sync: 'none',
  persist: true,
});

/** What the night board shows a player. Kept up to date while they are on a map with a board. */
export const NightBoardView = defineComponent({
  id: 'run:nightBoard',
  version: 1,
  schema: z.strictObject({
    /** The card ID of the night their crew runs next. */
    chosen: z.string(),
    /** The name of the leader who picks it, or null if that is this player. */
    leader: z.string().nullable(),
    /** Whether the player has no party, and so gets the practice run whatever they pick (R29). */
    alone: z.boolean(),
    /** The card IDs of the nights open to this player. */
    open: z.array(z.string()),
    /** The player's best lamp for each card ID that has one. */
    lamps: z.record(z.string(), Lamp),
  }),
  sync: 'owner',
  persist: false,
});

/** The leader picks the crew's night at the board (R3). `card` is a card ID. */
export const ChooseNightIntent = defineIntent({ name: 'run:chooseNight', schema: z.strictObject({ card: z.string().max(100) }) });

/** Sent to a player who used the night board, whose left tile is `at`. */
export const NightBoardOpened = defineEvent({
  name: 'run:nightBoardOpened',
  schema: z.strictObject({ at: FloorPointSchema }),
  broadcast: false,
});

/** The player has a notice open on the wall. `notice` is its ID. */
export const ReadNoticeIntent = defineIntent({ name: 'run:readNotice', schema: z.strictObject({ notice: z.string().max(100) }) });

/** Sent to a player who used the notice wall, whose left tile is `at`: the notices they have earned, in the order of the nights. */
export const NoticeWallOpened = defineEvent({
  name: 'run:noticeWallOpened',
  schema: z.strictObject({
    at: FloorPointSchema,
    notices: z.array(NoticeSchema.omit({ night: true }).extend({ id: z.string(), read: z.boolean() })),
  }),
  broadcast: false,
});

/** The two classes of crew on the best-crews board (R26): 2 or 3 at the start of the run, and 4 or 5. */
export const CrewClass = z.enum(['small', 'large']);
export type CrewClass = z.output<typeof CrewClass>;

/** A run on the best-crews board, as players see it. `horn`: everyone in the crew holds a gold lamp on each of nights 1 to 5. */
const BoardRun = z.strictObject({ score: z.int(), crew: z.array(z.string()), horn: z.boolean() });

/** Sent to a player who used the best-crews board, whose left tile is `at`: for each card on the night board, its best runs in order. */
export const CrewsBoardOpened = defineEvent({
  name: 'run:crewsBoardOpened',
  schema: z.strictObject({ at: FloorPointSchema, nights: z.record(z.string(), z.record(CrewClass, z.array(BoardRun))) }),
  broadcast: false,
});

/** Sent to a player who has no finished run: show "How the mail runs". */
export const HelpShown = defineEvent({ name: 'run:helpShown', schema: z.strictObject({}), broadcast: false });

/** A line for one player about their crew: a refused invitation, or the night the leader picked. */
export const CrewNotice = defineEvent({
  name: 'run:crewNotice',
  schema: z.strictObject({ text: z.string() }),
  broadcast: false,
});

/** Sent to a player whose pick-up was refused because they already carry a bag (R7). */
export const SecondBagRefused = defineEvent({
  name: 'run:secondBagRefused',
  schema: z.strictObject({ text: z.string() }),
  broadcast: false,
});

/** Sent to a player whom a shut office or a mail post could not serve, and why. */
export const OfficeNotice = defineEvent({
  name: 'run:officeNotice',
  schema: z.strictObject({ text: z.string() }),
  broadcast: false,
});

/** In the two events below: it was at the roadside mail post, where no postmaster is. */
const atPost = z.literal(true).optional();

/** A character took an up bag from an office's counter (R8), or its mail post (R21). */
export const BagTaken = defineEvent({
  name: 'run:bagTaken',
  schema: z.strictObject({ entity: z.number(), village: z.string(), atPost }),
  broadcast: true,
});

/** A character brought a village its down bag (R12). */
export const BagDelivered = defineEvent({
  name: 'run:bagDelivered',
  schema: z.strictObject({ entity: z.number(), village: z.string(), points: z.int(), atPost }),
  broadcast: true,
});

/** A character threw an up bag aboard the coach (R9). In a clean swap they got the village's down bag for it (R10). */
export const BagAboard = defineEvent({
  name: 'run:bagAboard',
  schema: z.strictObject({ entity: z.number(), cleanSwap: z.boolean(), points: z.int() }),
  broadcast: true,
});

/** A character got a village's down bag from the coach (R10), with empty hands or in a clean swap. */
export const BagCaught = defineEvent({
  name: 'run:bagCaught',
  schema: z.strictObject({ entity: z.number(), village: z.string(), cleanSwap: z.boolean() }),
  broadcast: true,
});

/** The guard flung a down bag nobody caught onto the verge, at `at` (R11). */
export const BagFlung = defineEvent({
  name: 'run:bagFlung',
  schema: z.strictObject({ village: z.string(), at: FloorPointSchema }),
  broadcast: true,
});

/** A mailbag was thrown, caught, dropped, delivered or flung at `at`: its thump. */
export const BagThump = defineEvent({
  name: 'run:bagThump',
  schema: z.strictObject({ at: FloorPointSchema }),
  broadcast: true,
});

/** Sent to a player who used an up bag too far from the coach. */
export const ThrowRefused = defineEvent({
  name: 'run:throwRefused',
  schema: z.strictObject({ text: z.string() }),
  broadcast: false,
});

/** Sent to other modules only, just before `run:ended`: the run opened a night on the board to a character (R20). `night` is its number. */
export const NightOpened = defineEvent({
  name: 'run:nightOpened',
  schema: z.strictObject({ entity: z.number(), night: z.int() }),
  broadcast: false,
});

/** Sent to other modules only: a character asked at a counter that has no bags left (R8). */
export const NoBagsLeft = defineEvent({
  name: 'run:noBagsLeft',
  schema: z.strictObject({ entity: z.number(), village: z.string() }),
  broadcast: false,
});

/** Sent to other modules only: a character brought `village` a down bag that is another village's (R12). `bag` is its item ID. */
export const WrongBag = defineEvent({
  name: 'run:wrongBag',
  schema: z.strictObject({ entity: z.number(), village: z.string(), bag: z.string() }),
  broadcast: false,
});

/** Sent to a player the road has no place for, in the yard: it is full (R30), or the run is another crew's or over (R22). */
export const TurnedAway = defineEvent({
  name: 'run:turnedAway',
  schema: z.strictObject({ text: z.string() }),
  broadcast: false,
});

/** Sent to a player who arrives on the road before the coach has left (R3). `atMs` is in the server's time, as `ctx.clock()` gives it. */
export const CoachLeaves = defineEvent({
  name: 'run:coachLeaves',
  schema: z.strictObject({ atMs: z.number() }),
  broadcast: false,
});

/** The yard clock begins to strike (`night-mail:run_start`): the coach leaves in `CLOCK_STRIKES_MS`. `at` is road tile 0. */
export const ClockStrikes = defineEvent({
  name: 'run:clockStrikes',
  schema: z.strictObject({ at: FloorPointSchema }),
  broadcast: true,
});

/** The coach has stopped or come to the end of the road, and this is the result (R19). */
export const RunEnded = defineEvent({
  name: 'run:ended',
  schema: z.strictObject({
    aboard: z.int().describe('Up bags thrown aboard.'),
    delivered: z.int().describe('Down bags delivered.'),
    cleanSwaps: z.int().describe('Throws that got the down bag of the village in the same action.'),
    lost: z.int().describe('Bags trampled or left to disappear.'),
    score: z.int(),
    best: z.int().describe('The best score that night allowed.'),
    lamp: Lamp.optional().describe('The lamp the run earned. Absent if it earned none.'),
    practice: z.literal(true).optional().describe('It was a practice run (R29), which earns no lamp.'),
    stoppedAt: z.string().optional().describe('The place that stopped the coach. Absent if nothing did.'),
    roll: z
      .strictObject({
        washedOut: z.array(z.string()).describe("The washed out way at Hobb's Fork and at Gallows Corner, by its name on the night card."),
        branchesNear: z.array(z.string()).describe('For each branch that fell, along the road: the name of the nearest village.'),
        twoBagsAt: z.array(z.string()).describe('The names of the villages whose office had two up bags.'),
      })
      .optional()
      .describe('What the run rolled. Absent on a night that is always the same.'),
  }),
  broadcast: true,
});

/** Sent with the result to a crew on its own road: when everyone there goes back to the yard (R23). `atMs` is in the server's time. */
export const CrewGoesHome = defineEvent({
  name: 'run:crewGoesHome',
  schema: z.strictObject({ atMs: z.number() }),
  broadcast: true,
});

export const runModule = defineModule({
  id: 'run',
  version: '0.1.0',
  configSchema: RunConfigSchema,
  dependsOn: ['coach', 'instances', 'inventory', 'lighting', 'parties', 'roadworks'],
  components: { OfficeCounter, MailPost, NightBoardView, NoticesRead, Progress },
  contentTypes: { night_cards: NightCardSchema, notices: NoticeSchema },
  // A browser gets a notice when its player has earned it.
  serverOnlyContent: ['notices'],
  intents: { ChooseNightIntent, ReadNoticeIntent },
  entityTypes: {
    night_board: NightBoardSchema,
    crews_board: CrewsBoardSchema,
    notice_wall: NoticeWallSchema,
    office_counter: OfficeCounterSchema,
    mail_post: MailPostSchema,
    village_sign: VillageSignSchema,
  },
  events: {
    SecondBagRefused,
    OfficeNotice,
    BagTaken,
    BagDelivered,
    BagAboard,
    BagCaught,
    BagFlung,
    BagThump,
    ThrowRefused,
    NightOpened,
    NoBagsLeft,
    WrongBag,
    TurnedAway,
    CoachLeaves,
    ClockStrikes,
    RunEnded,
    CrewGoesHome,
    NightBoardOpened,
    CrewsBoardOpened,
    NoticeWallOpened,
    HelpShown,
    CrewNotice,
  },
});

/** The bags of the coach on a copy of the map. */
export interface CoachBags {
  /** The villages whose down bag is still aboard. */
  readonly waiting: readonly string[];
  /** The down bags it left with. */
  readonly loaded: number;
  /** Up bags thrown aboard, and how many of those throws were clean swaps. */
  readonly thrown: number;
  readonly cleanSwaps: number;
  /** What the throws and clean swaps scored. */
  readonly points: number;
}

/** A village on the road. Its limits are the road tiles from its near sign to its far one, both included (R10). */
export interface VillageLimits {
  /** Its short name, as in its bag `night-mail:bag_<village>`. */
  readonly village: string;
  /** The name on its signs. */
  readonly name: string;
  readonly near: number;
  readonly far: number;
}

/** A character on a run's crew list. */
export interface CrewMember {
  /** The character's ID, as in `PlayerControlled`: it stays the same through a logout, unlike the entity. */
  readonly character: string;
  readonly name: string;
}

/** The score of a run and what it is made of (R19). */
export interface RunScore {
  /** Up bags aboard, down bags delivered, clean swaps, and bags trampled or left to disappear. */
  readonly aboard: number;
  readonly delivered: number;
  readonly cleanSwaps: number;
  readonly lost: number;
  /** Whether the coach has reached the end of the road. */
  readonly atQuay: boolean;
  readonly score: number;
  /** The best score the bags on that copy of the road allow. */
  readonly best: number;
  /** The lamp the score earns. Only a coach that has reached the quay earns one. */
  readonly lamp?: Lamp;
  /** All the bags on that copy of the road, up and down. */
  readonly bags: number;
}

/** What came of handing in a bag. */
export type Delivery = 'delivered' | 'wrong_village' | 'no_down_bag' | 'run_over';

/** What other modules and scripts get from ctx.use('run'). */
export interface RunApi {
  /** The night card this copy of the map was set up from when it opened. Its load follows the size of the crew (R21). */
  card(instance: MapInstance): NightCard;
  /**
   * The crew of the run on this copy of the map (R3): the characters who were
   * there when the coach left. Whoever logs out stays on it (R22). Empty
   * before a coach starts; a new coach has a new crew.
   */
  crew(instance: MapInstance): readonly CrewMember[];
  /** The villages on this copy of the map, in the order the coach comes to them. */
  villages(instance: MapInstance): readonly VillageLimits[];
  /** Whether a character has ever finished a night on the board, as saved on them. */
  hasFinished(player: EntityId): boolean;
  /** Whether a character has ever finished the night with this number, a card's `night`. */
  hasFinishedNight(player: EntityId, night: number): boolean;
  /** The numbers of the nights on the board that a character may run (R20). A night the game has no card for is not among them. */
  nightsOpen(player: EntityId): readonly number[];
  /** The item ID of the mailbag a character carries, if any. */
  carriedBag(entity: EntityId, on?: MapInstance): string | undefined;
  /** A character steps on a village's doorstep (R12): `deliver`, unless the office is shut and its mail post serves instead (R21). */
  stepOnDoorstep(entity: EntityId, village: string): Delivery | 'shut';
  /**
   * A character hands a village's post a bag (R12). Its own down bag is taken
   * and scored, another village's is refused by the postmaster, and anything
   * else is let by, as is every bag once the coach has stopped or arrived (R23).
   */
  deliver(entity: EntityId, village: string): Delivery;
  /** The villages that have had their down bag on this copy of the map, in order, and what that scored. */
  deliveries(instance: MapInstance): { readonly villages: readonly string[]; readonly points: number };
  /**
   * Throws the up bag a character carries aboard the coach, if the coach's
   * body is within 1 tile (R9), with a clean swap where there is one (R10).
   * Tells the player and returns false if it is not.
   */
  throwAboard(entity: EntityId): boolean;
  /** The bags of the coach on this copy of the map. Undefined before a coach has started; a new coach starts afresh. */
  coachBags(instance: MapInstance): CoachBags | undefined;
  /**
   * The score so far on this copy of the map (R19), and the final one once
   * `run:ended` is sent. Undefined before a coach has started; a new coach
   * starts afresh.
   */
  score(instance: MapInstance): RunScore | undefined;
}

declare module '@flagstone-engine/sim' {
  interface ModuleApis {
    run: RunApi;
  }
}
