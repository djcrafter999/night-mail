import type { EntityId } from '@flagstone-engine/schema';
import type { ServerContext } from '@flagstone-engine/server';
import { defineSystem, type FloorPoint, type MapInstance, OK, Position, reject } from '@flagstone-engine/sim';
import type {} from '@flagstone-engine/instances/shared';
import type {} from '@flagstone-engine/parties/shared';
import type {} from '../roadworks/shared.ts';
import type { NightProgress } from './night_progress.ts';
import {
  ChooseNightIntent,
  CrewNotice,
  HelpShown,
  NIGHT_BOARD_TILES,
  NightBoardOpened,
  NightBoardView,
  type runModule,
} from './shared.ts';

/**
 * The night board in the yard, where the leader picks the crew's night (R3),
 * and the page for new characters. Returns the card ID for a copy of the road:
 * its crew's pick, undefined if they have not picked one, and practice for a
 * player alone (R29).
 */
export function nightBoard(ctx: ServerContext<typeof runModule>, progress: NightProgress): (road: MapInstance) => string | undefined {
  const { config, world } = ctx;
  const parties = ctx.use('parties');
  const instances = ctx.use('instances');
  const cards = ctx.content('night_cards');
  /** Card IDs by character (`char:<ID>`), so that a pick outlives a dropped connection. */
  const picks = new Map<string, string>();
  /** Characters who have been shown the page since the server started. */
  const helped = new Set<string>();

  const playerOf = (entity: EntityId) => ctx.players().find((p) => p.entity === entity);
  /** The character's ID as the instances module writes it. */
  const characterOf = (player: EntityId): string => `char:${playerOf(player)?.characterId}`;
  /** Whoever picks for a player: their crew's leader, or the player alone. */
  const leaderOf = (player: EntityId): EntityId => parties.leader(player) ?? player;
  const pickOf = (leader: EntityId): string | undefined => picks.get(characterOf(leader));

  const boardsOn = (instance: MapInstance): FloorPoint[] =>
    ctx
      .placed('night_board')
      .filter(({ mapId }) => mapId === instance.mapId)
      .map(({ entity: { x, y, floor } }) => ({ x, y, floor }));
  const isAtBoard = (instance: MapInstance, player: EntityId): boolean => {
    const at = instance.entities.get(player, Position);
    return (
      at !== undefined &&
      boardsOn(instance).some(
        (b) => b.floor === at.floor && Math.abs(b.y - at.y) <= 1 && at.x >= b.x - 1 && at.x <= b.x + NIGHT_BOARD_TILES,
      )
    );
  };

  const show = (instance: MapInstance, player: EntityId): void => {
    const leader = leaderOf(player);
    const view: ReturnType<typeof NightBoardView.schema.parse> = {
      chosen: pickOf(leader) ?? config.card,
      leader: leader === player ? null : (playerOf(leader)?.name ?? null),
      alone: parties.partyOf(player) === undefined,
      open: [],
      lamps: {},
    };
    for (const [id, card] of cards) {
      if (card.night === undefined) continue;
      if (progress.isOpen(player, card)) view.open.push(id);
      const lamp = progress.lamp(player, id);
      if (lamp !== undefined) view.lamps[id] = lamp;
    }
    if (JSON.stringify(instance.entities.get(player, NightBoardView)) !== JSON.stringify(view))
      instance.entities.set(player, NightBoardView, view);
  };

  // The action key opens the board from any tile beside it.
  ctx.use('roadworks').features((instance) =>
    boardsOn(instance).flatMap((at) =>
      Array.from({ length: NIGHT_BOARD_TILES }, (_, i) => ({
        at: { ...at, x: at.x + i },
        use: (player: EntityId) => {
          show(instance, player);
          ctx.notify(NightBoardOpened, { at }, [player]);
          return undefined;
        },
      })),
    ),
  );

  // Crews change without an event for a new leader, so the views are compared twice a second.
  ctx.system(
    defineSystem({
      id: 'run:nightBoard',
      every: world.ticksFor(500),
      run: (instance) => {
        if (boardsOn(instance).length === 0) return;
        for (const { entity } of ctx.players()) if (world.instanceOf(entity) === instance) show(instance, entity);
      },
    }),
  );

  ctx.intent(ChooseNightIntent, (instance, player, { card: id }) => {
    const card = cards.get(id);
    if (card?.night === undefined) return reject('no_such_night');
    if (!isAtBoard(instance, player)) return reject('not_at_board');
    if (leaderOf(player) !== player) return reject('not_leader');
    if (!progress.isOpen(player, card)) return reject('night_locked');
    const changed = pickOf(player) !== id;
    picks.set(characterOf(player), id);
    show(instance, player);
    const others = parties.members(player).filter((m) => m !== player);
    if (changed && others.length > 0) ctx.notify(CrewNotice, { text: `${playerOf(player)?.name} picked ${card.name}.` }, others);
    return OK;
  });

  ctx.onPlayerArrive((instance, player) => {
    const character = characterOf(player);
    if (helped.has(character) || boardsOn(instance).length === 0) return;
    if (progress.hasFinished(player)) return;
    helped.add(character);
    ctx.notify(HelpShown, {}, [player]);
  });

  // The instances module names a copy's owner: `party:<party ID>` or `player:<character ID>`.
  return (road) => {
    const [, kind, id] = /^(party|player):(.+)$/.exec(instances.ownerOf(road) ?? '') ?? [];
    if (id === undefined) return undefined;
    if (kind === 'player') return config.practiceCard;
    const member = ctx.players().find((p) => String(parties.partyOf(p.entity)) === id);
    return member && pickOf(leaderOf(member.entity));
  };
}
