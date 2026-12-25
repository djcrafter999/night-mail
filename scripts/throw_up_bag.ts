import type { EntityId } from '@flagstone-engine/schema';
import { defineScript } from '@flagstone-engine/sim';
import type {} from '../modules/run/shared.ts';

/** R9: using an up bag from the bag window throws it aboard, as the action key does beside the coach. */
export const throwUpBag = defineScript<{ user: EntityId }>('night-mail:throw_up_bag', (ctx, { user }) =>
  ctx.use('run').throwAboard(user),
);
