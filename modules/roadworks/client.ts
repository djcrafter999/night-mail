import { defineClient } from '@flagstone-engine/client';
import { roadworksModule } from './shared.ts';

/** Nothing yet: the engine's client draws changed tiles by itself. */
export const roadworks = defineClient(roadworksModule, () => ({}));
