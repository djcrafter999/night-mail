import { defineClient } from '@flagstone-engine/client';
import { CoachAlarm, coachModule } from './shared.ts';

/** The engine's client draws the chain like any other walkers. */
export const coach = defineClient(coachModule, (ctx) => {
  // Seen until it can be heard: the horn's sounds come with issue 12.
  ctx.on(CoachAlarm, ({ body }) => ctx.floatText(body, 'Ta-ta-ta-ta!', '#ff9a6b', 1500));

  return {};
});
