import { Bag } from '@flagstone-engine/inventory/shared';
import type { EntityId } from '@flagstone-engine/schema';
import type { ServerContext } from '@flagstone-engine/server';
import { defineSystem, type FloorPoint, type MapInstance, Movement, MoveToIntent, Position, StepIntent } from '@flagstone-engine/sim';
import { putOn } from '../shared/moves.ts';
import { type CoachApi, type coachModule, Dizzy, KnockedDown } from './shared.ts';

/** How long someone knocked onto another tile takes to slide there. */
const SLIDE_MS = 200;

/**
 * Knocks players down (R6, R16): they drop what they carry and cannot move for a while. The guard here is the rule; the
 * module's browser part asks for no step meanwhile, so that none is drawn and taken back.
 */
export function knockDowns(ctx: ServerContext<typeof coachModule>): CoachApi['knockDown'] {
  const { world } = ctx;
  const inventory = ctx.use('inventory');
  /** Who cannot move, and until which tick. */
  const down = new Map<EntityId, number>();

  ctx.guard((_instance, entity, intent) =>
    down.has(entity) && (intent === StepIntent.name || intent === MoveToIntent.name) ? 'knocked_down' : undefined,
  );
  ctx.onPlayerLeave((_instance, entity) => void down.delete(entity));

  ctx.system(
    defineSystem({
      id: 'coach:getUp',
      before: ['coach:drive'],
      run: (instance) => {
        for (const [entity, until] of down) if (instance.entities.exists(entity) && instance.tick >= until) down.delete(entity);
      },
    }),
  );

  const dropAll = (instance: MapInstance, entity: EntityId, at: FloorPoint): void => {
    for (const stack of instance.entities.get(entity, Bag)?.slots ?? [])
      if (stack !== null && inventory.take(entity, stack.item, stack.count)) inventory.spawnGround(instance, at, stack.item, stack.count);
  };

  return (instance, entity, ms, to) => {
    const before = instance.entities.get(entity, Position);
    const movement = instance.entities.get(entity, Movement);
    if (before === undefined || movement === undefined) return;
    // Someone caught in mid-step ends up on the tile they are stepping onto.
    const { x, y } = to ?? movement.step?.to ?? before;
    const at = { x, y, floor: before.floor };
    const until = instance.tick + instance.ticksFor(ms);
    down.set(entity, until);
    instance.entities.set(entity, Movement, { ...movement, path: [] });
    if (to !== undefined) putOn(instance, entity, at, SLIDE_MS);
    dropAll(instance, entity, at);
    instance.entities.set(entity, Dizzy, { untilMs: (until * 1000) / world.tickRate });
    instance.events.emit(KnockedDown, { entity, at });
  };
}
