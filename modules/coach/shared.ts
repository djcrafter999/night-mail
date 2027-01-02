import { type EntityId, z } from '@flagstone-engine/schema';
import { defineComponent, defineEvent, defineModule, type FloorPoint, FloorPointSchema, type MapInstance } from '@flagstone-engine/sim';

/** The module's config, given next to it in flagstone.config.ts: [coach, { ... }]. */
export const CoachConfigSchema = z.strictObject({
  sprites: z
    .tuple([z.string(), z.string(), z.string()])
    .default(['night-mail:coach_leaders', 'night-mail:coach_wheelers', 'night-mail:coach_body'])
    .describe('Sprites of the leaders, the wheelers and the body, front to back.'),
  playerSprites: z
    .tuple([z.string(), z.string(), z.string()])
    .default(['night-mail:character', 'night-mail:character_carrying', 'night-mail:character_fallen'])
    .describe('Sprites of a player on their feet, with a bag, and knocked down. The first is the `player.sprite` of the game.'),
  alarmTiles: z.int().positive().default(12).describe('The guard sounds the alarm for a block this many tiles ahead of the leaders, or nearer.'),
  alarmEveryMs: z.int().positive().default(2000).describe('Time between two alarm calls.'),
  hornEveryMs: z.int().positive().default(8000).describe('Time between two plain horn calls, the first as the coach leaves.'),
  hornGapMs: z.int().positive().default(1000).describe('Least time from the start of one horn call to the start of the next.'),
  hornRange: z.number().positive().default(160).describe('Tiles from the coach within which a crew member hears the horn.'),
  hoovesEveryMs: z.int().positive().default(2000).describe('Length of the hooves sound, which plays again as soon as it ends.'),
  bowledMs: z.int().positive().default(2000).describe('How long a player the horses bowl over cannot move.'),
  gateCallTiles: z.int().nonnegative().default(60).describe('The gate call sounds this many road tiles before a toll gate.'),
});
export type CoachConfig = z.output<typeof CoachConfigSchema>;

/** The guard sees a block ahead and blows the alarm call (R5). `at` is the body's tile, where he sits. */
export const CoachAlarm = defineEvent({
  name: 'coach:alarm',
  schema: z.strictObject({ body: z.int(), at: FloorPointSchema, blockedTile: z.int() }),
  broadcast: true,
});

/** A block stopped the coach, for good (R4). `tile` is the leaders' tile, `place` the name of what they stopped at. */
export const CoachStopped = defineEvent({
  name: 'coach:stopped',
  schema: z.strictObject({ body: z.int(), at: FloorPointSchema, tile: z.int(), place: z.string() }),
  broadcast: true,
});

/** Sent to other modules only: the guard blows a call. `place` is what a gate or village call is for, as its landmark names it. */
export const HornBlown = defineEvent({
  name: 'coach:hornBlown',
  schema: z.strictObject({ call: z.enum(['plain', 'gate', 'village', 'alarm']), place: z.string().optional() }),
  broadcast: false,
});

/**
 * Two seconds of hooves and wheels begin (`night-mail:hooves`). `at` is the leaders' tile.
 *
 * ENGINE-GAP: https://github.com/djcrafter999/night-mail/issues/98. No sound loop can follow an entity, so a
 * short sound is replayed where the coach is by then. Remove when a positional loop can run on the leaders and be held
 * back during a horn call.
 */
export const CoachHooves = defineEvent({
  name: 'coach:hooves',
  schema: z.strictObject({ at: FloorPointSchema }),
  broadcast: true,
});

/** The leaders have come to the end of the path. `at` is the body's tile. */
export const CoachArrived = defineEvent({
  name: 'coach:arrived',
  schema: z.strictObject({ body: z.int(), at: FloorPointSchema }),
  broadcast: true,
});

/** Someone is knocked down and drops what they carry (R6, R16). `at` is the tile they end on. `night-mail:bowled` plays on it. */
export const KnockedDown = defineEvent({
  name: 'coach:knockedDown',
  schema: z.strictObject({ entity: z.int(), at: FloorPointSchema }),
  broadcast: true,
});

/** The coach runs over a bag on the road, which is lost (R6). */
export const BagTrampled = defineEvent({
  name: 'coach:bagTrampled',
  schema: z.strictObject({ at: FloorPointSchema }),
  broadcast: true,
});

/** Until when a player sees stars, on the server's clock. It stays on them afterwards, out of date. */
export const Dizzy = defineComponent({
  id: 'coach:dizzy',
  schema: z.strictObject({ untilMs: z.number() }),
  version: 1,
  persist: false,
  sync: 'observers',
});

export const coachModule = defineModule({
  id: 'coach',
  version: '0.1.0',
  configSchema: CoachConfigSchema,
  dependsOn: ['audio', 'inventory', 'lighting'],
  components: { Dizzy },
  events: { BagTrampled, CoachAlarm, CoachArrived, CoachHooves, CoachStopped, HornBlown, KnockedDown },
});

/**
 * `night-mail:light_coach_lamp`: the coach's two lamps, warm yellow.
 *
 * ENGINE-GAP: https://github.com/djcrafter999/night-mail/issues/86. An entity carries only one light, so this one
 * stands for both lamps. Remove when the engine can give an entity two.
 */
export const COACH_LAMP = { radius: 6, color: '#ffd27a', intensity: 1, flicker: 0.12 } as const;

/** The guard's calls; the sound of each is `night-mail:horn_<call>`. */
export type HornCall = 'plain' | 'gate' | 'village' | 'alarm';

/** Something on the road the guard blows for: a toll gate's road tile, or the first tile of a village's limits. */
export interface Landmark {
  readonly kind: 'gate' | 'village';
  /** Which one it is, for `coach:hornBlown`: a village's short name. */
  readonly place?: string;
  readonly roadTile: number;
}

/** How many entities make the coach: leaders, wheelers, body (R27). */
export const CHAIN_LENGTH = 3;

export interface CoachStart {
  /**
   * The tiles to walk, each next to the one before. Without `behind`, the
   * chain starts on the first three, its body on the first.
   */
  readonly path: readonly FloorPoint[];
  /** The tiles the body and the wheelers start on, in that order, so that the leaders start on the path's first tile. */
  readonly behind?: readonly [body: FloorPoint, wheelers: FloorPoint];
  /** Time per tile, whatever the ground costs a player (R1). Need not be a multiple of the engine's 50 ms tick. */
  readonly paceMs: number;
}

/** A coach on the road. */
export interface CoachStatus {
  /** Leaders, wheelers, body. */
  readonly entities: readonly EntityId[];
  /** Index in the path (on the road: the road tile) of the tile the leaders stand on; it goes up when a step ends. */
  readonly tile: number;
  /** `stopped`: the tile ahead of the leaders was not free. `arrived`: the leaders are on the last tile. */
  readonly state: 'moving' | 'stopped' | 'arrived';
  /** Whether that tile is on the way at a fork that the map's `road.path` does not take (R17). */
  readonly otherWay: boolean;
  /** Once stopped: the name of the place whose block stopped it (R4). */
  readonly stoppedAt?: string;
  /** Set once `moveTo` has moved it: its run is not a fair one. */
  readonly moved?: true;
}

/** What other modules and scripts get from ctx.use('coach'). */
export interface CoachApi {
  readonly config: CoachConfig;
  /**
   * Puts a coach on a running map and sets it off on the next tick, in place
   * of any coach already there. Throws if the path is too short, has a gap,
   * or the three tiles the chain starts on are not free.
   */
  start(instance: MapInstance, options: CoachStart): CoachStatus;
  /**
   * The same along the map's own road, its `road.path` property: the leaders
   * start on road tile 0 with the wheelers and the body straight behind them.
   * Throws as `start` does, and if the map has no road.
   */
  startOnRoad(instance: MapInstance, paceMs: number): CoachStatus;
  /**
   * The tiles of a coach's path from one road tile up to another, which is not
   * included, by the ways at the forks that it has taken or would take as things stand. Empty without a coach.
   */
  way(instance: MapInstance, from: number, to: number): readonly FloorPoint[];
  /**
   * Settles the forks (R17). `otherWay(instance, roadTile)` says of the fork at
   * a road tile whether a coach there now would leave the map's `road.path`;
   * the first answer that is not undefined wins, and without one it stays on
   * it. Asked until the leaders are on the fork's tile. Call it during setup.
   */
  forks(otherWay: (instance: MapInstance, roadTile: number) => boolean | undefined): void;
  /**
   * Moves a coach on the move to another road tile, for an admin: it drives on from there on the next tick, and has
   * `moved` in its status. Whoever stands there is bowled over. Forks behind it are settled as they stand, and those
   * ahead are open again. Throws if no coach is moving, the tile is not on its way, or something blocks it there.
   */
  moveTo(instance: MapInstance, roadTile: number): CoachStatus;
  /** Stops a coach on the move where it is, for an admin, as a block at `place` would. False if none is moving. */
  halt(instance: MapInstance, place: string): boolean;
  /** The coach on a running map, if there is one. */
  status(instance: MapInstance): CoachStatus | undefined;
  /**
   * Names places on the road: `nameOf` gives the name of what can block a
   * road tile, or undefined if it knows none. The first name given is the one
   * the coach is stopped at. Call it during setup.
   */
  places(nameOf: (instance: MapInstance, roadTile: number) => string | undefined): void;
  /**
   * Adds something only the horses mind (R18): a tile of the path they will not step
   * onto now, though players can. It stops the coach, and sounds the alarm, as
   * a blocking tile does. Call it during setup.
   */
  balks(at: (instance: MapInstance, tile: FloorPoint) => boolean): void;
  /** Adds things the guard blows the gate or village call for (R24): `list` gives the ones on a copy. Call it during setup. */
  landmarks(list: (instance: MapInstance) => readonly Landmark[]): void;
  /**
   * Knocks a player down: they drop what they carry and cannot move for `ms`.
   * With `to`, a free tile, they slide there first; without it their walk ends
   * with the step they are taking. Call it from a system or an intent.
   */
  knockDown(instance: MapInstance, player: EntityId, ms: number, to?: FloorPoint): void;
}

declare module '@flagstone-engine/sim' {
  interface ModuleApis {
    coach: CoachApi;
  }
}
