import { type EntityId, ref, z } from '@flagstone-engine/schema';
import { defineComponent, defineEvent, defineIntent, defineModule, FloorPointSchema, type MapInstance } from '@flagstone-engine/sim';
import { GateState } from '../roadworks/shared.ts';

/** The module's config, given next to it in flagstone.config.ts: [calls, { ... }]. */
export const CallsConfigSchema = z.strictObject({
  barkMs: z.int().positive().default(4000).describe('How long a bark shows, and the least time before its speaker says the same kind of line again.'),
  tipEveryMs: z.int().positive().default(8000).describe('The time from one line of the pickets in the yard to the next, for each player.'),
  callOverMs: z.int().positive().default(4000).describe("How long a call shows over the caller's head (R25)."),
  callStripMs: z.int().positive().default(6000).describe("How long a call shows on the crew's route strips."),
  callEveryMs: z.int().positive().default(3000).describe('The least time between two calls of one player.'),
  callReach: z.number().positive().default(20).describe('A call is about the nearest thing within this many tiles.'),
});
export type CallsConfig = z.output<typeof CallsConfigSchema>;

/** What characters say: `content/bark_sets/<name>.json`. */
export const BarkSetSchema = z.strictObject({
  voices: z
    .array(
      z.strictObject({
        speaker: ref('npcs', 'Who says these lines.'),
        lines: z
          .record(z.string().regex(/^[a-z0-9_]+$/), z.array(z.string().min(1).max(60)).min(2))
          .describe('For each occasion, the lines one is picked from at random. `{bag}` stands for the name of the bag spoken of. `tip_<night>_<problem>` of the pickets\' leader is only for players with that night open.'),
      }),
    )
    .min(1)
    .refine((voices) => new Set(voices.map((v) => v.speaker)).size === voices.length, 'A speaker is listed twice.'),
});
export type BarkSet = z.output<typeof BarkSetSchema>;

/** One of the calls a crew shouts to each other (R25): `content/calls/<name>.json`. */
export const CallSchema = z.strictObject({
  key: z.int().min(1).max(9).describe('The number key that shouts it.'),
  text: z.string().min(1).max(20).describe('What is shouted.'),
  at: z
    .enum(['feature_or_village', 'feature', 'here', 'caller'])
    .describe(
      'Where it shows on the route strip: at the nearest road feature or village, at the nearest feature, where the caller stands, or with the caller as they move. With no feature or village near, where the caller stands.',
    ),
});

/** The player shouts a call. Refused with `not_on_road`, `too_soon` or `no_such_call`. */
export const CallIntent = defineIntent({ name: 'calls:call', schema: z.strictObject({ call: z.string().max(100) }) });

/** A player shouts a call. It is sent to everyone on their copy of the road, and `night-mail:call_shout` plays on it. */
export const Called = defineEvent({
  name: 'calls:called',
  schema: z.strictObject({
    entity: z.int(),
    /** The caller's name. */
    name: z.string(),
    /** The call's ID. */
    call: z.string(),
    text: z.string(),
    /** The caller's tile. */
    at: FloorPointSchema,
    /** What the call is about, such as "Hartle Bar". Absent if it is about nothing but the caller. */
    place: z.string().optional(),
    /** The road tile of that place, or the one nearest to the caller. */
    roadTile: z.int(),
    otherWay: z.boolean(),
    /** Whether it moves along the strip with the caller. */
    follows: z.boolean(),
    overMs: z.int(),
    stripMs: z.int(),
  }),
  broadcast: true,
});

/** A character says a line. It is sent to everyone on the copy of the map, or to the one player spoken to. */
export const Barked = defineEvent({
  name: 'calls:barked',
  schema: z.strictObject({
    /** The entity the line shows over: for the guard, the coach's body. */
    entity: z.number(),
    /** The speaker's NPC ID and name. */
    speaker: z.string(),
    name: z.string(),
    occasion: z.string(),
    text: z.string(),
    ms: z.int(),
  }),
  broadcast: true,
});

/**
 * The road on a player's route strip, all places as road tiles. The server keeps it up to date while they are on a
 * map with a road, and it stays on them, out of date, on other maps.
 */
export const StripRoad = defineComponent({
  id: 'calls:stripRoad',
  version: 1,
  schema: z.strictObject({
    /** The last road tile. */
    length: z.int().positive(),
    /** Where the leaders were when the guard last blew a call (R24). Null before his first. */
    coach: z.int().nullable(),
    /** Whether that was on the other way at a fork. */
    coachOtherWay: z.boolean(),
    bars: z.array(z.strictObject({ gate: z.int(), name: z.string(), roadTile: z.int(), state: GateState })),
    villages: z.array(z.strictObject({ name: z.string(), near: z.int(), far: z.int() })),
    /** Where the two ways at a fork part and meet again. */
    forks: z.array(z.strictObject({ name: z.string(), from: z.int(), to: z.int() })),
    /** Where the road is washed out that night (R17), and at which fork. */
    washouts: z.array(z.strictObject({ name: z.string(), roadTile: z.int(), otherWay: z.boolean() })),
    /** `otherWay`: on the way at a fork that the coach's path does not take. */
    bridges: z.array(z.strictObject({ name: z.string(), roadTile: z.int(), otherWay: z.boolean() })),
  }),
  sync: 'owner',
  persist: false,
});

/** What a crew member carries: `up` for an up bag, or the short name of the village whose down bag it is. Also the bag's animation in `night-mail:bags`. */
export type Carried = string;

/** The crew on a player's route strip: whoever of them is on that copy of the road now, the player too. */
export const StripCrew = defineComponent({
  id: 'calls:stripCrew',
  version: 1,
  schema: z.strictObject({
    dots: z.array(
      z.strictObject({
        entity: z.int(),
        name: z.string(),
        /** 0 for the first who came to that copy, and so on: it gives them their colour. */
        seat: z.int().nonnegative(),
        /** The road tile nearest to them, wherever they are. */
        roadTile: z.int(),
        otherWay: z.boolean(),
        /** The bag they carry: `up`, or a village's short name for its down bag. Null with empty hands. */
        bag: z.string().nullable(),
      }),
    ),
  }),
  sync: 'owner',
  persist: false,
});

/**
 * What a new player is told to do next, in the yard until they have finished a night and on a practice run. Empty when
 * there is nothing to say. `toward`: which way it is, in eighths of a turn clockwise from east.
 */
export const Guide = defineComponent({
  id: 'calls:guide',
  version: 1,
  schema: z.strictObject({ text: z.string(), toward: z.int().min(0).max(7).nullable() }),
  sync: 'owner',
  persist: false,
});

export const callsModule = defineModule({
  id: 'calls',
  version: '0.1.0',
  configSchema: CallsConfigSchema,
  dependsOn: ['coach', 'inventory', 'npc', 'roadworks', 'run'],
  contentTypes: { bark_sets: BarkSetSchema, calls: CallSchema },
  intents: { CallIntent },
  components: { Guide, StripRoad, StripCrew },
  events: { Barked, Called },
});

export interface Bark {
  /** The entity the line shows over. */
  readonly over: EntityId;
  /** The speaker's NPC ID. */
  readonly speaker: string;
  readonly occasion: string;
  /** The one player who sees it. Without it, everyone on the copy of the map does. */
  readonly to?: EntityId;
  /** The name of the bag spoken of, for lines with `{bag}`. */
  readonly bag?: string;
}

/** What other modules and scripts get from ctx.use('calls'). */
export interface CallsApi {
  readonly config: CallsConfig;
  /**
   * A character says one of their lines for an occasion, picked at random.
   * Returns false if they have none, or have said one for this occasion, to
   * the same listener, that is still showing.
   */
  bark(instance: MapInstance, bark: Bark): boolean;
}

declare module '@flagstone-engine/sim' {
  interface ModuleApis {
    calls: CallsApi;
  }
}
