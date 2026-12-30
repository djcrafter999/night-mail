import { type EntityId, z } from '@flagstone-engine/schema';
import {
  defineComponent,
  defineEvent,
  defineIntent,
  defineModule,
  type FloorPoint,
  FloorPointSchema,
  type MapInstance,
} from '@flagstone-engine/sim';
import { ROAD_FEATURES } from '../../map-scripts/tiles/road_features.ts';
import { BridgeLamp, BridgeProps, type BridgesApi, LampGuttered, LampLit } from './bridges_shared.ts';
import { BarSwung, ForkProps, type ForksApi, SwingBar } from './forks_shared.ts';
import { Sheep, type SheepApi, SheepCrossingProps, SheepShooed } from './sheep_shared.ts';

/** `night-mail:light_lodge`: at a toll lodge while its keeper is awake, from the bell until the gate closes (R13). */
export const LODGE_LIGHT = { radius: 3, color: '#ffa040', intensity: 1, flicker: 0 } as const;

/** The road features' tiles, by name (art-scripts/road_features.mjs). */
const feature = (index: number): string => `night-mail:road_features/${index}`;
const TileRef = z.string().regex(/^[a-z0-9_-]+:[a-z0-9_-]+\/\d+$/);

/** The three tiles of something that lies across the road, from the west or from the north. */
const AcrossRef = z.array(TileRef).length(3);

/** The module's config, given next to it in flagstone.config.ts: [roadworks, { ... }]. */
export const RoadworksConfigSchema = z.strictObject({
  blockTile: TileRef.default(feature(ROAD_FEATURES.block)).describe(
    'The tile that blocks a road tile, as <tileset ID>/<index>. The map must use the tileset.',
  ),
  layer: z.string().default('ground').describe('The map layer it is set on, in place of the tile there.'),
  gateTiles: AcrossRef.default(ROAD_FEATURES.gateClosed.map(feature)).describe(
    'The tiles of a closed toll gate, on a road that runs north to south; they must block.',
  ),
  gateOpenTiles: AcrossRef.default(ROAD_FEATURES.gateOpen.map(feature)).describe(
    'The tiles of an open one; they must not block, and cost what the road costs.',
  ),
  branchTiles: z
    .tuple([AcrossRef, AcrossRef])
    .default([ROAD_FEATURES.branchEast.map(feature), ROAD_FEATURES.branchSouth.map(feature)])
    .describe('The tiles of a fallen branch lying west to east, and north to south; they must block.'),
  branchHoldMs: z.int().positive().default(4000).describe('Time one player holds the action key to drag a branch clear, unless `setBranchHold` gave the copy another.'),
  branchTogetherMs: z
    .int()
    .positive()
    .default(1500)
    .describe('Time two or more players holding it together take to drag a branch clear.'),
  barTiles: z
    .tuple([AcrossRef, AcrossRef])
    .default([ROAD_FEATURES.barEast.map(feature), ROAD_FEATURES.barSouth.map(feature)])
    .describe('The tiles of a swing bar lying west to east, and north to south; they must block.'),
  barPostTile: TileRef.default(feature(ROAD_FEATURES.barPost)).describe('The tile of the post a swing bar hangs on; it must block.'),
  washoutTiles: z
    .array(TileRef)
    .length(9)
    .default(ROAD_FEATURES.washout.map(feature))
    .describe('The tiles of a washed-out road, three by three, row by row from the north-west; they must block.'),
  barHoldMs: z.int().positive().default(3000).describe('Time one player holds the action key to swing a bar.'),
  barTogetherMs: z.int().positive().default(1000).describe('Time two or more players holding it together take to swing a bar.'),
  lampHoldMs: z.int().positive().default(2000).describe('Time one player holds the action key to light a bridge lamp.'),
  lampGutterMs: z.int().positive().default(10_000).describe('How long before it goes out a bridge lamp gutters.'),
  gateWakeMs: z.int().positive().default(8000).describe('Time from the bell until the gate opens.'),
  gateOpenMs: z.int().positive().default(45_000).describe('Time an opened gate stays open.'),
  gateHoldTiles: z
    .int()
    .nonnegative()
    .default(10)
    .describe('An open gate waits for the coach once its leaders are this many road tiles away.'),
  dogPaceMs: z.int().positive().default(180).describe('Time a dog takes for a tile, whatever the ground.'),
  dogSightTiles: z.int().positive().default(8).describe('A dog goes after a bag carrier this near, or nearer.'),
  dogLeashTiles: z.int().positive().default(14).describe('The furthest a dog goes from his kennel.'),
  dogTripMs: z.int().positive().default(1500).describe('How long a carrier a dog trips cannot move.'),
  dogSitMs: z.int().positive().default(6000).describe('How long a dog sits after tripping someone.'),
  dogPetMs: z.int().positive().default(10_000).describe('How long a dog stays where he is when petted.'),
});
export type RoadworksConfig = z.output<typeof RoadworksConfigSchema>;

/**
 * A placed toll gate (R13). It is placed where its lodge bell hangs; the gate
 * itself lies across the road at `roadTile` of the map's `road.path`.
 */
export const TollGateProps = z.strictObject({
  name: z.string().describe('The name of the toll bar.'),
  roadTile: z.int().positive().describe('The road tile the gate lies across.'),
});

/** `waking`: the bell has rung and the keeper is on his way. */
export const GateState = z.enum(['closed', 'waking', 'open']);
export type GateState = z.output<typeof GateState>;

/** On the entity that stands for a toll gate's bell. */
export const TollGate = defineComponent({
  id: 'roadworks:tollGate',
  schema: z.strictObject({
    name: z.string(),
    roadTile: z.int(),
    /** The tiles it blocks, the coach's path in the middle. */
    tiles: z.array(FloorPointSchema),
    state: GateState,
    /** The tick at which a waking gate opens, or an open one may close. */
    until: z.int(),
  }),
  version: 1,
  persist: false,
  sync: 'observers',
});

/** A place where a branch can fall (R14), across the road at `roadTile` of the map's `road.path`. */
export const BranchSiteProps = z.strictObject({
  roadTile: z.int().positive().describe('The road tile a branch falls across.'),
});

/** The placed kennel in the lane to Hobb's End post office. */
export const BISCUITS_KENNEL = 'kennel_hobbs_end';
/** The placed kennel at the head of Dunmere's causeway. */
export const CRUMBS_KENNEL = 'kennel_dunmere';

/** A placed kennel (R16). Its dog lies on the tile south of it, on the nights he is let out. */
export const KennelProps = z.strictObject({
  name: z.string().describe("The dog's name."),
  sprite: z.string().default('night-mail:dog').describe('The sprite he is drawn with.'),
});

/** On the entity that stands for a fallen branch, until it is cleared. */
export const Branch = defineComponent({
  id: 'roadworks:branch',
  schema: z.strictObject({
    roadTile: z.int(),
    /** The tiles it blocks, the coach's path in the middle. */
    tiles: z.array(FloorPointSchema),
  }),
  version: 1,
  persist: false,
  sync: 'observers',
});

/** On a player who has held the action key on a feature that takes time. `now` is null once they let go. */
export const Hold = defineComponent({
  id: 'roadworks:hold',
  schema: z.strictObject({
    now: z
      .strictObject({
        /** The feature's tile. */
        at: FloorPointSchema,
        /** The entity being held, for one that several players can hold together; otherwise null. */
        entity: z.int().nullable(),
        /**
         * Server time at which the hold would have begun had it always gone at its
         * present speed. It moves when `ms` changes, so the share done stays the same.
         */
        startMs: z.number(),
        /** How long the whole of it takes at its present speed. */
        ms: z.int(),
        /** Whether someone else holds the same entity now. */
        together: z.boolean(),
      })
      .nullable(),
  }),
  version: 1,
  persist: false,
  sync: 'observers',
});

/** The action key goes down: use the nearest road feature within 1 tile, or start holding on it. */
export const ActionIntent = defineIntent({ name: 'roadworks:action', schema: z.strictObject({}) });

/** The action key comes up: a hold that is not finished is lost. */
export const ReleaseIntent = defineIntent({ name: 'roadworks:release', schema: z.strictObject({}) });

/** Someone rang the bell at `at`. */
export const BellRung = defineEvent({
  name: 'roadworks:bellRung',
  schema: z.strictObject({ gate: z.int(), at: FloorPointSchema }),
  broadcast: true,
});

/** A player dragged a branch clear; `at` is where its middle lay. */
export const BranchDragged = defineEvent({
  name: 'roadworks:branchDragged',
  schema: z.strictObject({ at: FloorPointSchema }),
  broadcast: true,
});

/** Sent to other modules only: someone rang a bell whose keeper is already on his way. */
export const RungAgain = defineEvent({
  name: 'roadworks:rungAgain',
  schema: z.strictObject({ gate: z.int() }),
  broadcast: false,
});

/** A toll gate opened or closed; `at` is the middle of the gate. */
export const GateMoved = defineEvent({
  name: 'roadworks:gateMoved',
  schema: z.strictObject({ gate: z.int(), open: z.boolean(), at: FloorPointSchema }),
  broadcast: true,
});

/** A dog sets off after someone with a bag. `night-mail:dog_bark` plays on it. */
export const DogBarked = defineEvent({
  name: 'roadworks:dogBarked',
  schema: z.strictObject({ dog: z.int(), at: FloorPointSchema }),
  broadcast: true,
});

/** Someone petted a dog. */
export const DogPetted = defineEvent({
  name: 'roadworks:dogPetted',
  schema: z.strictObject({ dog: z.int() }),
  broadcast: true,
});

export const roadworksModule = defineModule({
  id: 'roadworks',
  version: '0.1.0',
  configSchema: RoadworksConfigSchema,
  dependsOn: ['coach', 'inventory', 'lighting', 'npc'],
  components: { TollGate, Branch, Hold, Sheep, SwingBar, BridgeLamp },
  entityTypes: { toll_gate: TollGateProps, branch_site: BranchSiteProps, sheep_crossing: SheepCrossingProps, kennel: KennelProps, fork: ForkProps, bridge: BridgeProps },
  intents: { ActionIntent, ReleaseIntent },
  events: { BellRung, BranchDragged, GateMoved, RungAgain, SheepShooed, DogBarked, DogPetted, BarSwung, LampLit, LampGuttered },
});

/** Something on the road that the action key works on. */
export interface RoadFeature {
  readonly at: FloorPoint;
  /** How long the key must be held before `use` runs. Without it, `use` runs when the key goes down. */
  readonly holdMs?: number;
  /**
   * How long the hold takes while two or more players are on the same `entity`,
   * at any of its features. Without either, everyone holds alone.
   */
  readonly togetherMs?: number;
  /** The entity this feature is a part of. */
  readonly entity?: EntityId;
  /** Whether the key finds it for this player. Without it, it does for everyone. */
  offeredTo?(player: EntityId): boolean;
  /** Uses it for a player within 1 tile. Returns a reject code if it cannot be used now. */
  use(player: EntityId): string | undefined;
}

/** A toll gate on a running copy of a map. */
export interface GateStatus {
  /** The entity at its bell. */
  readonly entity: EntityId;
  readonly name: string;
  readonly roadTile: number;
  readonly tiles: readonly FloorPoint[];
  readonly state: GateState;
}

/** A fallen branch on a running copy of a map. */
export interface BranchStatus {
  readonly entity: EntityId;
  readonly roadTile: number;
  readonly tiles: readonly FloorPoint[];
}

/** A dog on a running copy of a map. */
export interface DogStatus {
  readonly entity: EntityId;
  /** The ID of the placed kennel he comes from. */
  readonly kennel: string;
  readonly name: string;
  /** `home`: at his kennel or on his way there. `sitting`: he has just tripped someone. */
  readonly state: 'home' | 'chasing' | 'sitting' | 'petted';
  /** The tile he lies on. */
  readonly home: FloorPoint;
}

/** What other modules and scripts get from ctx.use('roadworks'). */
export interface RoadworksApi extends SheepApi, ForksApi, BridgesApi {
  readonly config: RoadworksConfig;
  /**
   * Blocks tiles on one running copy of a map; other copies and the map itself
   * keep theirs. Whoever stands on one is moved to the nearest free tile, the
   * coach too, so a caller keeps it clear of the coach. `look` is the tile to
   * set, as <tileset ID>/<index>, or one for each of `tiles`; without it, the
   * config's `blockTile`.
   */
  block(instance: MapInstance, tiles: readonly FloorPoint[], look?: string | readonly string[]): void;
  /** Gives the tiles back what the map has there. */
  clear(instance: MapInstance, tiles: readonly FloorPoint[]): void;
  /** The toll gates on a running copy of a map. */
  gates(instance: MapInstance): GateStatus[];
  /** Takes a toll gate away for good, with its bell, and leaves the road open: for a night without gates. */
  removeGate(instance: MapInstance, gate: EntityId): void;
  /** The branches lying on a running copy of a map. */
  branches(instance: MapInstance): BranchStatus[];
  /** Drops a branch on each of these branch sites (IDs of placed `branch_site`s) that has none; without a list, on every site. */
  dropBranches(instance: MapInstance, sites?: readonly string[]): void;
  /** Sets how long one player holds to clear a branch on this copy, in place of the config's `branchHoldMs`. */
  setBranchHold(instance: MapInstance, ms: number): void;
  /** Clears a branch off the road. */
  clearBranch(instance: MapInstance, branch: EntityId): void;
  /** Puts out the kennels with these IDs and their dogs, if they are not out yet; without a list, every one. */
  letDogsOut(instance: MapInstance, kennels?: readonly string[]): void;
  /** The dogs out on a running copy of a map. */
  dogs(instance: MapInstance): DogStatus[];
  /** Adds features the action key works on: `list` gives the ones now on a copy. Call it during setup. */
  features(list: (instance: MapInstance) => readonly RoadFeature[]): void;
}

declare module '@flagstone-engine/sim' {
  interface ModuleApis {
    roadworks: RoadworksApi;
  }
}
