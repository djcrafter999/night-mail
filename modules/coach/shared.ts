import { type EntityId, z } from '@flagstone-engine/schema';
import { defineModule, type FloorPoint, type MapInstance } from '@flagstone-engine/sim';

/** The module's config, given next to it in flagstone.config.ts: [coach, { ... }]. */
export const CoachConfigSchema = z.strictObject({
  sprites: z
    .tuple([z.string(), z.string(), z.string()])
    .default(['night-mail:character', 'night-mail:character', 'night-mail:character'])
    .describe('Sprites of the leaders, the wheelers and the body, front to back.'),
});
export type CoachConfig = z.output<typeof CoachConfigSchema>;

export const coachModule = defineModule({
  id: 'coach',
  version: '0.1.0',
  configSchema: CoachConfigSchema,
});

/** How many entities make the coach: leaders, wheelers, body (R27). */
export const CHAIN_LENGTH = 3;

export interface CoachStart {
  /** The tiles to walk, each next to the one before. The chain starts on the first three, its body on the first. */
  readonly path: readonly FloorPoint[];
  /** Time per tile, whatever the ground costs a player (R1). Need not be a multiple of the engine's 50 ms tick. */
  readonly paceMs: number;
}

/** A coach on the road. */
export interface CoachStatus {
  /** Leaders, wheelers, body. */
  readonly entities: readonly EntityId[];
  /** Index in the path of the tile the leaders stand on; it goes up when a step ends. */
  readonly tile: number;
  /** `stopped`: the tile ahead of the leaders was not free. `arrived`: the leaders are on the last tile. */
  readonly state: 'moving' | 'stopped' | 'arrived';
}

/** What other modules and scripts get from ctx.use('coach'). */
export interface CoachApi {
  readonly config: CoachConfig;
  /**
   * Puts a coach on a running map and sets it off on the next tick, in place
   * of any coach already there. Throws if the path is too short, has a gap,
   * or its first three tiles are not free.
   */
  start(instance: MapInstance, options: CoachStart): CoachStatus;
  /** The coach on a running map, if there is one. */
  status(instance: MapInstance): CoachStatus | undefined;
}

declare module '@flagstone-engine/sim' {
  interface ModuleApis {
    coach: CoachApi;
  }
}
