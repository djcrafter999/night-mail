import type {} from '@flagstone-engine/inventory/shared';
import { type EntityId, z } from '@flagstone-engine/schema';
import { defineEvent, defineModule } from '@flagstone-engine/sim';

/** The tag in `content/items/` that makes an item a mailbag. */
export const MAILBAG_TAG = 'mailbag';

/** The module's config, given next to it in flagstone.config.ts: [run, { ... }]. */
export const RunConfigSchema = z.strictObject({});
export type RunConfig = z.output<typeof RunConfigSchema>;

/** Sent to a player whose pick-up was refused because they already carry a bag (R7). */
export const SecondBagRefused = defineEvent({
  name: 'run:secondBagRefused',
  schema: z.strictObject({ text: z.string() }),
  broadcast: false,
});

export const runModule = defineModule({
  id: 'run',
  version: '0.1.0',
  configSchema: RunConfigSchema,
  dependsOn: ['inventory'],
  events: { SecondBagRefused },
});

/** What other modules and scripts get from ctx.use('run'). */
export interface RunApi {
  /** The item ID of the mailbag a character carries, if any. */
  carriedBag(entity: EntityId): string | undefined;
}

declare module '@flagstone-engine/sim' {
  interface ModuleApis {
    run: RunApi;
  }
}
