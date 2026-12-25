import type { EntityId } from '@flagstone-engine/schema';
import type { ServerContext } from '@flagstone-engine/server';
import { defineSystem, type MapInstance, Position } from '@flagstone-engine/sim';
import type { Bark, callsModule } from './shared.ts';

const LEADER = 'night-mail:picket_leader';
const PICKET = 'night-mail:picket';
/** Who hears the pickets: a player this near to Ned Farthing, who then has him in view, also on a laptop's screen. */
const HEARD = { across: 12, down: 7 };
/** A jeer comes after this many tips. */
const TIPS_BEFORE_JEER = 2;

/** `tip_<night>_<problem>`: a tip for whoever has that night open. */
const TIP = /^tip_(\d+)_/;

/** The tips for the nights a player has open, the newest night's first. */
export function tipsFor(occasions: readonly string[], open: readonly number[]): string[] {
  return occasions
    .flatMap((occasion) => {
      const night = Number(TIP.exec(occasion)?.[1]);
      return open.includes(night) ? [{ occasion, night }] : [];
    })
    .sort((a, b) => b.night - a.night)
    .map(({ occasion }) => occasion);
}

/**
 * The yard's advice: Ned Farthing gives a player in earshot one tip for each
 * problem of the nights they have open, and his pickets jeer in between. Each
 * player hears their own, and each tip once. When they have had them all, he
 * is quiet until they next come into the yard, and then begins again.
 */
export function pickets(
  ctx: ServerContext<typeof callsModule>,
  bark: (instance: MapInstance, bark: Bark) => boolean,
  /** How long Mrs Stott speaks to a player who has just come into the yard. */
  welcomeMs: (player: EntityId) => number,
): void {
  const { config, world } = ctx;
  const npc = ctx.use('npc');
  const run = ctx.use('run');
  const sets = ctx.content('bark_sets');

  const occasions = (): string[] =>
    [...sets.values()].flatMap(({ voices }) => voices.flatMap(({ speaker, lines }) => (speaker === LEADER ? Object.keys(lines) : [])));

  /** What each player has been told, and the tick the next line may come. */
  const listeners = new Map<EntityId, { told: Set<string>; sinceJeer: number; next: number }>();
  ctx.onPlayerLeave((_instance, player) => void listeners.delete(player));
  ctx.onPlayerArrive((instance, player) => {
    const told = listeners.get(player)?.told ?? new Set<string>();
    if (tipsFor(occasions(), run.nightsOpen(player)).every((tip) => told.has(tip))) told.clear();
    // Mrs Stott speaks first.
    listeners.set(player, { told, sinceJeer: 0, next: instance.tick + instance.ticksFor(welcomeMs(player) + 1000) });
  });

  ctx.system(
    defineSystem({
      id: 'calls:pickets',
      every: world.ticksFor(500),
      run: (instance) => {
        const people = npc.list(instance);
        const ned = people.find((id) => npc.npcOf(id) === LEADER);
        const his = ned === undefined ? undefined : instance.entities.get(ned, Position);
        if (ned === undefined || his === undefined) return;
        for (const { entity: player } of ctx.players()) {
          const listener = listeners.get(player);
          const at = instance.entities.get(player, Position);
          if (listener === undefined || at === undefined || world.instanceOf(player) !== instance || instance.tick < listener.next) continue;
          if (Math.abs(at.x - his.x) > HEARD.across || Math.abs(at.y - his.y) > HEARD.down) continue;
          const tip = tipsFor(occasions(), run.nightsOpen(player)).find((occasion) => !listener.told.has(occasion));
          if (tip === undefined) continue;
          listener.next = instance.tick + instance.ticksFor(config.tipEveryMs);
          const [picket] = people
            .flatMap((id) => {
              const p = npc.npcOf(id) === PICKET ? instance.entities.get(id, Position) : undefined;
              return p === undefined ? [] : [{ id, away: Math.abs(p.x - at.x) + Math.abs(p.y - at.y) }];
            })
            .sort((a, b) => a.away - b.away);
          if (listener.sinceJeer >= TIPS_BEFORE_JEER && picket !== undefined) {
            listener.sinceJeer = 0;
            bark(instance, { over: picket.id, speaker: PICKET, occasion: 'jeer', to: player });
            continue;
          }
          listener.sinceJeer++;
          listener.told.add(tip);
          bark(instance, { over: ned, speaker: LEADER, occasion: tip, to: player });
        }
      },
    }),
  );
}
