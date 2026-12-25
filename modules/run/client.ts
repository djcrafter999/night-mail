import { defineClient } from '@flagstone-engine/client';
import { Bag, DropIntent } from '@flagstone-engine/inventory/shared';
import { runModule, SecondBagRefused } from './shared.ts';

export const run = defineClient(runModule, (ctx) => {
  ctx.on(SecondBagRefused, (e) => {
    const self = ctx.self();
    if (self !== null) ctx.floatText(self, e.text, '#ffd9a0', 2000);
  });

  // R7: Q drops the bag on the player's tile.
  ctx.bind('KeyQ', 'Drop the bag', () => {
    const self = ctx.self();
    const slots = self === null ? undefined : ctx.entity(self)?.get(Bag)?.slots;
    const slot = slots?.findIndex((s) => s !== null) ?? -1;
    if (slot >= 0) void ctx.send(DropIntent, { bag: slot });
  });

  return {};
});
