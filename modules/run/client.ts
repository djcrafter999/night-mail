import { defineClient } from '@flagstone-engine/client';
import { Bag, DropIntent } from '@flagstone-engine/inventory/shared';
import { floatOverhead } from '../shared/overhead.ts';
import { crewsBoardPanel } from './crews_board_panel.ts';
import { noticeWallPanel } from './notice_wall_panel.ts';
import { startAndResult } from './result_panel.ts';
import {
  BagAboard,
  BagCaught,
  BagDelivered,
  BagFlung,
  BagTaken,
  OfficeNotice,
  runModule,
  SecondBagRefused,
  ThrowRefused,
  TurnedAway,
} from './shared.ts';
import { dressPanels } from './theme.ts';
import { yardPanels } from './yard_panels.ts';

export const run = defineClient(runModule, (ctx) => {
  dressPanels();
  startAndResult(ctx);
  yardPanels(ctx);
  crewsBoardPanel(ctx);
  noticeWallPanel(ctx);

  for (const refusal of [SecondBagRefused, ThrowRefused])
    ctx.on(refusal, (e) => floatOverhead(ctx, ctx.self(), e.text, '#ffd9a0', 2000));

  for (const notice of [TurnedAway, OfficeNotice])
    ctx.on(notice, (e) => floatOverhead(ctx, ctx.self(), e.text, '#ffd9a0', 4000));

  ctx.on(BagTaken, (e) => floatOverhead(ctx, e.entity, '+Up bag', '#9fe870', 1200));
  ctx.on(BagDelivered, (e) => floatOverhead(ctx, e.entity, `+${e.points}`, '#9fe870', 2000));

  ctx.on(BagAboard, (e) => floatOverhead(ctx, e.entity, e.cleanSwap ? `Clean swap! +${e.points}` : `+${e.points}`, '#9fe870', 2000));
  // In a clean swap the line above says it.
  ctx.on(BagCaught, (e) => {
    if (!e.cleanSwap) floatOverhead(ctx, e.entity, 'Caught!', '#9fe870', 1500);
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
