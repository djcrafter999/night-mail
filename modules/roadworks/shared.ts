import { z } from '@flagstone-engine/schema';
import { defineModule, type FloorPoint, type MapInstance } from '@flagstone-engine/sim';

/** The module's config, given next to it in flagstone.config.ts: [roadworks, { ... }]. */
export const RoadworksConfigSchema = z.strictObject({
  blockTile: z
    .string()
    .regex(/^[a-z0-9_-]+:[a-z0-9_-]+\/\d+$/)
    .default('night-mail:placeholder/4')
    .describe('The tile that blocks a road tile, as <tileset ID>/<index>. The map must use the tileset.'),
  layer: z.string().default('ground').describe('The map layer it is set on, in place of the tile there.'),
});
export type RoadworksConfig = z.output<typeof RoadworksConfigSchema>;

export const roadworksModule = defineModule({
  id: 'roadworks',
  version: '0.1.0',
  configSchema: RoadworksConfigSchema,
});

/** What other modules and scripts get from ctx.use('roadworks'). */
export interface RoadworksApi {
  readonly config: RoadworksConfig;
  /**
   * Blocks tiles on one running copy of a map; other copies and the map itself
   * keep theirs. Whoever stands on one is moved to the nearest free tile, the
   * coach too, so a caller keeps it clear of the coach.
   */
  block(instance: MapInstance, tiles: readonly FloorPoint[]): void;
  /** Gives the tiles back what the map has there. */
  clear(instance: MapInstance, tiles: readonly FloorPoint[]): void;
}

declare module '@flagstone-engine/sim' {
  interface ModuleApis {
    roadworks: RoadworksApi;
  }
}
