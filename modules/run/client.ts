import { defineClient } from '@flagstone-engine/client';
import { Bag, DropIntent } from '@flagstone-engine/inventory/shared';
import { BagDelivered, BagTaken, PostmasterSays, runModule, SecondBagRefused } from './shared.ts';

export const run = defineClient(runModule, (ctx) => {
  ctx.on(SecondBagRefused, (e) => {
    const self = ctx.self();
    if (self !== null) ctx.floatText(self, e.text, '#ffd9a0', 2000);
  });

  ctx.on(PostmasterSays, (e) => ctx.floatText(e.entity, e.text, '#ffffff', 2500));
  ctx.on(BagTaken, (e) => ctx.floatText(e.entity, '+Up bag', '#9fe870', 1200));
  ctx.on(BagDelivered, (e) => ctx.floatText(e.entity, `+${e.points}`, '#9fe870', 2000));

  // R7: Q drops the bag on the player's tile.
  ctx.bind('KeyQ', 'Drop the bag', () => {
    const self = ctx.self();
    const slots = self === null ? undefined : ctx.entity(self)?.get(Bag)?.slots;
    const slot = slots?.findIndex((s) => s !== null) ?? -1;
    if (slot >= 0) void ctx.send(DropIntent, { bag: slot });
  });

  return {};
});
