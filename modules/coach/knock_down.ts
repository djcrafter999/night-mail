import { Bag } from '@flagstone-engine/inventory/shared';
import type { EntityId } from '@flagstone-engine/schema';
import type { ServerContext } from '@flagstone-engine/server';
import { defineSystem, type FloorPoint, type MapInstance, Movement, MoveToIntent, Position, StepIntent } from '@flagstone-engine/sim';
import { putOn } from '../shared/moves.ts';
import { type CoachApi, type coachModule, Dizzy, KnockedDown } from './shared.ts';

/** How long someone knocked onto another tile takes to slide there. */
const SLIDE_MS = 200;

/**
 * The speed of a player who is held in place.
 *
 * ENGINE-GAP: https://github.com/djcrafter999/night-mail/issues/122. The engine cannot hold a player: the browser does
 * not know that a guard refuses their steps, so it draws the start of each one and takes it back. At this speed that
 * start is too short to see. Remove when the engine can hold a player in place.
 */
const HELD_SPEED_MS = 10_000;

/** Knocks players down (R6, R16): they drop what they carry and cannot move for a while. */
export function knockDowns(ctx: ServerContext<typeof coachModule>): CoachApi['knockDown'] {
  const { world } = ctx;
  const inventory = ctx.use('inventory');
  /** Who cannot move, until which tick, and the speed they get back then. */
  const down = new Map<EntityId, { readonly until: number; readonly speedMs: number }>();

  ctx.guard((_instance, entity, intent) =>
    down.has(entity) && (intent === StepIntent.name || intent === MoveToIntent.name) ? 'knocked_down' : undefined,
  );
  ctx.onPlayerLeave((_instance, entity) => void down.delete(entity));

  ctx.system(
    defineSystem({
      id: 'coach:getUp',
      before: ['coach:drive'],
      run: (instance) => {
        for (const [entity, { until, speedMs }] of down) {
          const movement = instance.entities.get(entity, Movement);
          if (movement === undefined || instance.tick < until) continue;
          // The speed and the guard go together: a step at the slow speed would take 10 seconds.
          instance.entities.set(entity, Movement, { ...movement, speedMs });
          down.delete(entity);
        }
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
    down.set(entity, { until, speedMs: down.get(entity)?.speedMs ?? movement.speedMs });
    instance.entities.set(entity, Movement, { ...movement, path: [], speedMs: HELD_SPEED_MS });
    if (to !== undefined) putOn(instance, entity, at, SLIDE_MS);
    dropAll(instance, entity, at);
    instance.entities.set(entity, Dizzy, { untilMs: (until * 1000) / world.tickRate });
    instance.events.emit(KnockedDown, { entity, at });
  };
}
