import type {} from '@flagstone-engine/inventory/shared';
import { type EntityId, z } from '@flagstone-engine/schema';
import { defineComponent, defineEvent, defineModule, type MapInstance } from '@flagstone-engine/sim';

/** The tag in `content/items/` that makes an item a mailbag. */
export const MAILBAG_TAG = 'mailbag';

/** What every office hands over its counter (R8). */
export const UP_BAG = 'night-mail:bag_up';

/** What one delivered down bag scores (R12). */
export const DELIVERY_POINTS = 10;

/** `night-mail:light_lantern`: what every player on the road carries (R28), pale yellow. */
export const LANTERN = { radius: 4, color: '#ffeeb0', intensity: 0.9, flicker: 0 } as const;

/**
 * The branch sites that have a branch when a copy of the road opens (R14): one
 * before Nettlecombe and one before Hobb's End. The night card and the crew's
 * size choose them later (issues 19 and 36).
 */
export const BRANCH_SITES_USED = ['branch_site_1', 'branch_site_3'];

/** Placed in a map as `office_counter`. */
export const OfficeCounterSchema = z.strictObject({
  village: z.string().describe("The village's short name, as in its bag `night-mail:bag_<village>`."),
  bags: z.int().min(0).default(1).describe('Up bags on the counter when the copy of the map opens.'),
});

/** A post office counter on a running map, and the up bags it has left. */
export const OfficeCounter = defineComponent({
  id: 'run:officeCounter',
  version: 1,
  schema: z.strictObject({ village: z.string(), bags: z.int().min(0) }),
  sync: 'observers',
  persist: false,
});

/** The module's config, given next to it in flagstone.config.ts: [run, { ... }]. */
export const RunConfigSchema = z.strictObject({});
export type RunConfig = z.output<typeof RunConfigSchema>;

/** Sent to a player whose pick-up was refused because they already carry a bag (R7). */
export const SecondBagRefused = defineEvent({
  name: 'run:secondBagRefused',
  schema: z.strictObject({ text: z.string() }),
  broadcast: false,
});

/** A character took an up bag from an office's counter (R8). */
export const BagTaken = defineEvent({
  name: 'run:bagTaken',
  schema: z.strictObject({ entity: z.number(), village: z.string() }),
  broadcast: true,
});

/** A character brought a village its down bag (R12). */
export const BagDelivered = defineEvent({
  name: 'run:bagDelivered',
  schema: z.strictObject({ entity: z.number(), village: z.string(), points: z.int() }),
  broadcast: true,
});

/** Something a postmaster says to one player. `entity` is the speaker. */
export const PostmasterSays = defineEvent({
  name: 'run:postmasterSays',
  schema: z.strictObject({ entity: z.number(), text: z.string() }),
  broadcast: false,
});

export const runModule = defineModule({
  id: 'run',
  version: '0.1.0',
  configSchema: RunConfigSchema,
  dependsOn: ['coach', 'inventory', 'lighting', 'npc', 'roadworks'],
  components: { OfficeCounter },
  entityTypes: { office_counter: OfficeCounterSchema },
  events: { SecondBagRefused, BagTaken, BagDelivered, PostmasterSays },
});

/** What other modules and scripts get from ctx.use('run'). */
export interface RunApi {
  /** The item ID of the mailbag a character carries, if any. */
  carriedBag(entity: EntityId): string | undefined;
  /**
   * A character is on a village's doorstep (R12). Its own down bag is taken
   * and scored, another village's is refused by the postmaster, and anything
   * else is let by.
   */
  deliver(entity: EntityId, village: string): 'delivered' | 'wrong_village' | 'no_down_bag';
  /** The villages that have had their down bag on this copy of the map, in order, and what that scored. */
  deliveries(instance: MapInstance): { readonly villages: readonly string[]; readonly points: number };
}

declare module '@flagstone-engine/sim' {
  interface ModuleApis {
    run: RunApi;
  }
}
