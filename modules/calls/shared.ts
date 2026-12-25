import { type EntityId, ref, z } from '@flagstone-engine/schema';
import { defineEvent, defineModule, type MapInstance } from '@flagstone-engine/sim';

/** The module's config, given next to it in flagstone.config.ts: [calls, { ... }]. */
export const CallsConfigSchema = z.strictObject({
  barkMs: z.int().positive().default(4000).describe('How long a bark shows, and the least time before its speaker says the same kind of line again.'),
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
          .describe('For each occasion, the lines one is picked from at random. `{bag}` stands for the name of the bag spoken of.'),
      }),
    )
    .min(1)
    .refine((voices) => new Set(voices.map((v) => v.speaker)).size === voices.length, 'A speaker is listed twice.'),
});
export type BarkSet = z.output<typeof BarkSetSchema>;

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

export const callsModule = defineModule({
  id: 'calls',
  version: '0.1.0',
  configSchema: CallsConfigSchema,
  dependsOn: ['coach', 'inventory', 'npc', 'roadworks', 'run'],
  contentTypes: { bark_sets: BarkSetSchema },
  events: { Barked },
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
