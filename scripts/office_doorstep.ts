import type { EntityId } from '@flagstone-engine/schema';
import { defineScript } from '@flagstone-engine/sim';
import type {} from '../modules/run/shared.ts';

/** R12: a post office doorstep takes its village's down bag. The trigger's ID is `doorstep_<village>`. */
export const officeDoorstep = defineScript<{ entity: EntityId; trigger: string }>(
  'night-mail:office_doorstep',
  (ctx, { entity, trigger }) => ctx.use('run').stepOnDoorstep(entity, trigger.replace('doorstep_', '')),
);
