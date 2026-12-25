import type { EntityId } from '@flagstone-engine/schema';
import { z } from '@flagstone-engine/schema';
import { defineComponent, defineEvent, type FloorPoint, FloorPointSchema, type MapInstance } from '@flagstone-engine/sim';

/**
 * A placed fork (R17), at the post its swing bar hangs on: the corner between
 * the two ways, two tiles along each from the fork's road tile. The other way
 * is the one of that road tile in the map's `forks` property.
 */
export const ForkProps = z.strictObject({
  name: z.string().describe('The name of the fork.'),
  roadTile: z.int().positive().describe('The road tile where the two ways part.'),
  ways: z
    .tuple([z.string(), z.string()])
    .describe("What night cards call the two ways: first the one the map's `road.path` takes, then the other."),
  washoutTile: z.int().positive().describe('The road tile, on either way, where a washout begins.'),
});

/** On the entity that stands for a swing bar, at its post, on the nights it swings. */
export const SwingBar = defineComponent({
  id: 'roadworks:swingBar',
  schema: z.strictObject({
    /** The ID of the placed fork. */
    fork: z.string(),
    name: z.string(),
    roadTile: z.int(),
    /** Whether the coach would leave the map's `road.path` here: the bar lies across the way it does not take. */
    otherWay: z.boolean(),
    /** The tiles the bar blocks now. */
    tiles: z.array(FloorPointSchema),
    washout: z.strictObject({
      roadTile: z.int(),
      /** Whether it is on the way that `road.path` does not take. */
      otherWay: z.boolean(),
    }),
  }),
  version: 1,
  persist: false,
  sync: 'observers',
});

/** A swing bar was swung; `at` is its post. `night-mail:swing_bar` plays on it. */
export const BarSwung = defineEvent({
  name: 'roadworks:barSwung',
  schema: z.strictObject({ bar: z.int(), at: FloorPointSchema }),
  broadcast: true,
});

/** A swing bar on a running copy of a map. */
export interface BarStatus {
  readonly entity: EntityId;
  /** The ID of the placed fork. */
  readonly fork: string;
  readonly name: string;
  readonly roadTile: number;
  /** Its post, which the bar hangs on whichever way it lies. */
  readonly post: FloorPoint;
  /** The tiles it blocks now, across the way the coach would not take. */
  readonly tiles: readonly FloorPoint[];
  /** Whether the coach would leave the map's `road.path` here. */
  readonly otherWay: boolean;
  /** The road tile where the washout begins, and which way it is on. */
  readonly washout: { readonly roadTile: number; readonly otherWay: boolean };
}

/** The forks' part of ctx.use('roadworks'). */
export interface ForksApi {
  /**
   * Sets up a placed fork on a running copy of a map. `open` is the way the
   * coach can take, as the fork's `ways` name it. With `bar`, the other is
   * washed out and the swing bar starts set to send the coach there; without, the coach takes the
   * open way and nothing stands at the fork. A fork nobody sets up is open by the map's `road.path`.
   */
  setFork(instance: MapInstance, fork: string, how: { readonly open: string; readonly bar: boolean }): void;
  /** The swing bars on a running copy of a map. */
  bars(instance: MapInstance): BarStatus[];
  /** Swings a bar over to the other way. */
  swingBar(instance: MapInstance, bar: EntityId): void;
}
