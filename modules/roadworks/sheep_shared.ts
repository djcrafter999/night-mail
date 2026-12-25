import type { EntityId } from '@flagstone-engine/schema';
import { z } from '@flagstone-engine/schema';
import { defineComponent, defineEvent, FloorPointSchema, type MapInstance } from '@flagstone-engine/sim';

/** The NPC that grazes at the crossings. */
export const SHEEP = 'night-mail:sheep';

/**
 * A placed sheep crossing (R15). It is placed on the field where the sheep
 * graze, straight across from `roadTile` of the map's `road.path`: that is
 * their home side of the road.
 */
export const SheepCrossingProps = z.strictObject({
  name: z.string().describe('The name of the place.'),
  roadTile: z.int().positive().describe('The road tile the sheep cross at.'),
});

/** On each sheep: where it was put, and the road tile of its crossing. */
export const Sheep = defineComponent({
  id: 'roadworks:sheep',
  schema: z.strictObject({ home: FloorPointSchema, roadTile: z.int() }),
  version: 1,
  persist: false,
  sync: 'none',
});

/** A player shooed a sheep; `at` is where it stood. */
export const SheepShooed = defineEvent({
  name: 'roadworks:sheepShooed',
  schema: z.strictObject({ sheep: z.int(), at: FloorPointSchema }),
  broadcast: true,
});

/** The sheep on running copies of a map. */
export interface SheepApi {
  /** Puts this many sheep at each crossing of a copy, in place of any that are there. */
  putSheep(instance: MapInstance, perCrossing: number): void;
  /** The sheep on a copy, each with the road tile of its crossing. */
  sheep(instance: MapInstance): { readonly entity: EntityId; readonly roadTile: number }[];
  /** The crossings of a copy that have sheep: the name and the road tile of each. */
  crossings(instance: MapInstance): { readonly name: string; readonly roadTile: number }[];
  /** Whether a sheep stands on a road tile of the coach's path, or is stepping onto it. */
  sheepOn(instance: MapInstance, roadTile: number): boolean;
}
