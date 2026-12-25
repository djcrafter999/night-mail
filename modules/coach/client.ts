import { defineClient } from '@flagstone-engine/client';
import { coachModule } from './shared.ts';

/** The engine's client draws the chain like any other walkers, and its audio module plays the horn. */
export const coach = defineClient(coachModule, () => ({}));
