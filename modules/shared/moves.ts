import type { EntityId } from '@flagstone-engine/schema';
import { type Direction, type FloorPoint, type MapInstance, Movement, Position, StepIntent } from '@flagstone-engine/sim';

/**
 * Puts a player or an animal on a tile of its map, ending whatever walk it is
 * on. It stands there, and its old tile is free, before the next line of code
 * runs. Players see it slide there over `slideMs`, or jump with 0. The caller
 * picks a free tile (`instance.findFreeTile`).
 */
export function putOn(instance: MapInstance, id: EntityId, tile: FloorPoint, slideMs = 0): void {
  const pos = instance.entities.get(id, Position);
  const mov = instance.entities.get(id, Movement);
  if (pos === undefined || mov === undefined) throw new Error(`Entity ${id} cannot be moved: it is not a walker here.`);
  const { x, y, floor } = tile;
  instance.entities.set(id, Position, { ...pos, x, y, floor });
  // The step is only for show: the entity is already on the tile it leads to. The engine ends it like any other.
  // Between ticks (an admin command) it starts on the next one, which is when players hear of it.
  const startTick = instance.world.stepping ? instance.tick : instance.tick + 1;
  const slide = slideMs > 0 && floor === pos.floor && (x !== pos.x || y !== pos.y);
  instance.entities.set(id, Movement, {
    ...mov,
    path: [],
    step: slide
      ? { from: { x: pos.x, y: pos.y }, to: { x, y }, startTick, ticks: instance.ticksFor(slideMs) }
      : null,
  });
}

/**
 * Queues one ordinary step, as if the player had pressed the key. It is tried
 * on the next tick, takes a step's normal time, and does nothing if the way is
 * blocked or taken or a guard refuses it.
 */
export function queueStep(instance: MapInstance, id: EntityId, dir: Direction): void {
  // The answer goes to the player's client. Clients number their own requests from 1, so they take 0 for nobody's.
  instance.queueIntent({ entity: id, seq: 0, name: StepIntent.name, data: { dir } });
}
