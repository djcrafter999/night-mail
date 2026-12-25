import type { EntityId } from '@flagstone-engine/schema';
import { z } from '@flagstone-engine/schema';
import { defineComponent, defineEvent, type FloorPoint, FloorPointSchema, type MapInstance } from '@flagstone-engine/sim';

/** `night-mail:light_bridge_lamp`: a lit bridge lamp (R18). Its flicker rises once it gutters. */
export const BRIDGE_LAMP = { radius: 4, color: '#f4f6ff', intensity: 1, flicker: 0.05 } as const;

const At = z.tuple([z.int().nonnegative(), z.int().nonnegative()]);

/** A placed bridge (R18), on the first tile of it that the coach comes to. */
export const BridgeProps = z.strictObject({
  name: z.string().describe('The name of the bridge.'),
  roadTile: z.int().positive().describe('The road tile of its first tile.'),
  otherWay: z.boolean().describe("Whether it is on the way at a fork that the map's `road.path` does not take."),
  lamps: z.tuple([At, At]).describe('The tiles of its two lamps, each [x, y].'),
});

/** On the entity that stands for a bridge lamp, lit or not. */
export const BridgeLamp = defineComponent({
  id: 'roadworks:bridgeLamp',
  schema: z.strictObject({
    /** The tick at which it goes out, or null while it is not lit. */
    until: z.int().nullable(),
    /** Whether it is about to go out. */
    guttering: z.boolean(),
  }),
  version: 1,
  persist: false,
  sync: 'observers',
});

/** A player lit a bridge lamp. `night-mail:lamp_lit` plays on it. */
export const LampLit = defineEvent({
  name: 'roadworks:lampLit',
  schema: z.strictObject({ lamp: z.int(), at: FloorPointSchema }),
  broadcast: true,
});

/** A bridge lamp is about to go out. `night-mail:lamp_gutter` plays on it. */
export const LampGuttered = defineEvent({
  name: 'roadworks:lampGuttered',
  schema: z.strictObject({ lamp: z.int(), at: FloorPointSchema }),
  broadcast: true,
});

/** A bridge with lamps on a running copy of a map. */
export interface BridgeStatus {
  /** The ID of the placed bridge. */
  readonly bridge: string;
  readonly name: string;
  readonly roadTile: number;
  readonly otherWay: boolean;
  /** Its first tile, which the horses do not step onto while a lamp is out. */
  readonly at: FloorPoint;
  readonly lamps: readonly {
    readonly entity: EntityId;
    readonly at: FloorPoint;
    /** The tick at which it goes out, or null while it is not lit. */
    readonly until: number | null;
  }[];
}

/** The bridges' part of ctx.use('roadworks'). */
export interface BridgesApi {
  /** Puts two unlit lamps at every bridge of a running copy, if it has none yet. One lit from now on burns for `burnMs`. Without lamps, any coach crosses. */
  putLamps(instance: MapInstance, burnMs: number): void;
  /** The bridges that have lamps on a running copy of a map. */
  bridges(instance: MapInstance): BridgeStatus[];
  /** Lights a lamp that is out. */
  lightLamp(instance: MapInstance, lamp: EntityId): void;
}
