import { defineClient } from '@flagstone-engine/client';
import { Bag, DropIntent } from '@flagstone-engine/inventory/shared';
import { startAndResult } from './result_panel.ts';
import {
  BagAboard,
  BagCaught,
  BagDelivered,
  BagFlung,
  BagTaken,
  PostmasterSays,
  runModule,
  SecondBagRefused,
  ThrowRefused,
  TurnedAway,
} from './shared.ts';
import { yardPanels } from './yard_panels.ts';

export const run = defineClient(runModule, (ctx) => {
  startAndResult(ctx);
  yardPanels(ctx);

  for (const refusal of [SecondBagRefused, ThrowRefused])
    ctx.on(refusal, (e) => {
      const self = ctx.self();
      if (self !== null) ctx.floatText(self, e.text, '#ffd9a0', 2000);
    });

  ctx.on(TurnedAway, (e) => {
    const self = ctx.self();
    if (self !== null) ctx.floatText(self, e.text, '#ffd9a0', 4000);
  });

  ctx.on(PostmasterSays, (e) => ctx.floatText(e.entity, e.text, '#ffffff', 2500));
  ctx.on(BagTaken, (e) => ctx.floatText(e.entity, '+Up bag', '#9fe870', 1200));
  ctx.on(BagDelivered, (e) => ctx.floatText(e.entity, `+${e.points}`, '#9fe870', 2000));

  ctx.on(BagAboard, (e) => ctx.floatText(e.entity, e.cleanSwap ? `Clean swap! +${e.points}` : `+${e.points}`, '#9fe870', 2000));
  // In a clean swap the line above says it.
  ctx.on(BagCaught, (e) => {
    if (!e.cleanSwap) ctx.floatText(e.entity, 'Caught!', '#9fe870', 1500);
  });
  ctx.on(BagFlung, (e) => ctx.floatText(e.at, 'Thump!', '#ffe38a', 2000));

  // R7: Q drops the bag on the player's tile.
  ctx.bind('KeyQ', 'Drop the bag', () => {
    const self = ctx.self();
    const slots = self === null ? undefined : ctx.entity(self)?.get(Bag)?.slots;
    const slot = slots?.findIndex((s) => s !== null) ?? -1;
    if (slot >= 0) void ctx.send(DropIntent, { bag: slot });
  });

  return {};
});
