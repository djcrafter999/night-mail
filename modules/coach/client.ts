import { defineClient } from '@flagstone-engine/client';
import { CoachAlarm, CoachStopped, coachModule } from './shared.ts';

/** The engine's client draws the chain like any other walkers. */
export const coach = defineClient(coachModule, (ctx) => {
  // Seen until it can be heard: the horn's sounds come with issue 12.
  ctx.on(CoachAlarm, ({ body }) => ctx.floatText(body, 'Ta-ta-ta-ta!', '#ff9a6b', 1500));
  // Until the result panel says it (issue 14).
  ctx.on(CoachStopped, ({ body, place }) => ctx.floatText(body, `Stopped at ${place}`, '#ffd9a0', 6000));

  return {};
});
