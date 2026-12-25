import { defineClient } from '@flagstone-engine/client';
import { coachModule } from './shared.ts';

/** Nothing yet: the engine's client draws the chain like any other walkers. */
export const coach = defineClient(coachModule, () => ({}));
