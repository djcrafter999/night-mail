import { Bag, PickUpIntent } from '@flagstone-engine/inventory/shared';
import { defineServer } from '@flagstone-engine/server';
import { MAILBAG_TAG, type RunApi, runModule, SecondBagRefused } from './shared.ts';

export const run = defineServer(runModule, (ctx): RunApi => {
  const inventory = ctx.use('inventory');

  const carriedBag: RunApi['carriedBag'] = (entity) =>
    ctx.world
      .instanceOf(entity)
      ?.entities.get(entity, Bag)
      ?.slots.find((s) => s !== null && inventory.item(s.item)?.tags.includes(MAILBAG_TAG))?.item;

  // R7: one bag each. The only things to pick up in this game are mailbags.
  ctx.guard((_instance, entity, intent) => {
    if (intent !== PickUpIntent.name || carriedBag(entity) === undefined) return undefined;
    ctx.notify(SecondBagRefused, { text: "You've only two arms." }, [entity]);
    return 'one_bag';
  });

  return { carriedBag };
});
