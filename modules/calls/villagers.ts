import type { EntityId } from '@flagstone-engine/schema';
import type { ServerContext } from '@flagstone-engine/server';
import { defineSystem, type FloorPoint, type MapInstance, Position, Sprite } from '@flagstone-engine/sim';
import type { Bark, callsModule } from './shared.ts';

const VILLAGER = 'night-mail:villager';
/** What every second villager is drawn as, so that a village has both looks. The others have their type's sprite. */
const OTHER_LOOK = 'night-mail:villager_bonnet';
/** A villager cheers when the leaders are this near. */
const CHEER_TILES = 10;
/** A player on the coach's path is warned with the leaders this many road tiles away: 2.4 seconds at 300 ms a tile. */
const WARN_TILES = 8;
/** The villager who warns them is the nearest one within this many tiles. */
const WARN_REACH = 12;

const between = (a: FloorPoint, b: FloorPoint): number => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

/** The villagers cheer the coach by, once each, and warn a player who is about to be bowled over (R6). */
export function villagers(ctx: ServerContext<typeof callsModule>, bark: (instance: MapInstance, bark: Bark) => boolean): void {
  const { world } = ctx;
  const coach = ctx.use('coach');
  const npc = ctx.use('npc');
  /** Who has had their say about the coach on each copy of the road. `coach` is its leaders. */
  const spoken = new WeakMap<MapInstance, { readonly coach: EntityId; readonly who: Set<EntityId> }>();

  // Every other one as they were placed, which goes village by village. The npc module has put them there by now.
  const dress = (instance: MapInstance): void =>
    npc
      .list(instance)
      .filter((id) => npc.npcOf(id) === VILLAGER)
      .forEach((id, i) => {
        if (i % 2 === 1) instance.entities.set(id, Sprite, { spriteId: OTHER_LOOK, animation: 'idle' });
      });
  for (const instance of world.instances.list()) dress(instance);
  ctx.onInstanceCreated(dress);

  ctx.system(
    defineSystem({
      id: 'calls:villagers',
      every: world.ticksFor(250),
      run: (instance) => {
        const status = coach.status(instance);
        const leaders = status?.entities[0];
        if (status?.state !== 'moving' || leaders === undefined) return;
        const [lead, ...ahead] = coach.way(instance, status.tile, status.tile + 1 + WARN_TILES);
        if (lead === undefined) return;
        const people = npc.list(instance).flatMap((id) => {
          const at = npc.npcOf(id) === VILLAGER ? instance.entities.get(id, Position) : undefined;
          return at === undefined || between(at, lead) > WARN_TILES + WARN_REACH ? [] : [{ id, at }];
        });
        if (people.length === 0) return;
        let said = spoken.get(instance);
        if (said?.coach !== leaders) spoken.set(instance, (said = { coach: leaders, who: new Set() }));

        for (const { entity: player } of ctx.players()) {
          const at = world.instanceOf(player) === instance ? instance.entities.get(player, Position) : undefined;
          if (at === undefined || !ahead.some((tile) => between(tile, at) === 0 && tile.floor === at.floor)) continue;
          const [nearest] = people.filter((p) => between(p.at, at) <= WARN_REACH).sort((a, b) => between(a.at, at) - between(b.at, at));
          if (nearest === undefined) continue;
          // A cheer would take the place of the warning.
          said.who.add(nearest.id);
          bark(instance, { over: nearest.id, speaker: VILLAGER, occasion: 'mind_out', to: player });
        }
        for (const { id, at } of people) {
          if (said.who.has(id) || between(at, lead) > CHEER_TILES) continue;
          said.who.add(id);
          bark(instance, { over: id, speaker: VILLAGER, occasion: 'coach_passing' });
        }
      },
    }),
  );
}
