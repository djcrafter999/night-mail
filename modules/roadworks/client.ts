import { defineClient } from '@flagstone-engine/client';
import { ActionIntent, BellRung, roadworksModule } from './shared.ts';

/** Why the action key did nothing, for the player who pressed it. Other codes stay silent. */
const REFUSED: Readonly<Record<string, string>> = {
  gate_waking: 'The keeper is on his way.',
  gate_open: 'The gate is open.',
  coach_has_passed: 'The coach has gone by.',
};

export const roadworks = defineClient(roadworksModule, (ctx) => {
  ctx.bind('KeyE', 'Use what is beside you', () => {
    void ctx.send(ActionIntent, {}).then((result) => {
      const self = ctx.self();
      const text = result.ok ? undefined : REFUSED[result.code];
      if (self !== null && text !== undefined) ctx.floatText(self, text, '#ffd9a0', 2000);
    });
  });

  // Seen until it can be heard: the bell's sound comes with issue 12.
  ctx.on(BellRung, ({ at }) => ctx.floatText(at, 'Ding! Ding!', '#ffe38a', 1500));

  return {};
});
