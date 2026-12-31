import type {} from '@flagstone-engine/inventory/shared';
import type {} from '@flagstone-engine/npc/shared';
import type { EntityId } from '@flagstone-engine/schema';
import { defineServer } from '@flagstone-engine/server';
import { defineSystem, type MapInstance, Position } from '@flagstone-engine/sim';
import { CHAIN_LENGTH, CoachAlarm, HornBlown } from '../coach/shared.ts';
import { BellRung, BISCUITS_KENNEL, GateMoved, RungAgain } from '../roadworks/shared.ts';
import { BagAboard, BagDelivered, BagFlung, BagTaken, type Lamp, NightOpened, NoBagsLeft, RunEnded, WrongBag } from '../run/shared.ts';
import { crewCalls } from './crew_calls.ts';
import { guide } from './guide.ts';
import { pickets } from './pickets.ts';
import { type Bark, Barked, type CallsApi, callsModule } from './shared.ts';
import { routeStrip } from './strip_server.ts';
import { villagers } from './villagers.ts';

const GUARD = 'night-mail:guard';
const KEEPER = 'night-mail:toll_keeper';
const LANDLADY = 'night-mail:landlady';
/** Night 5, after which the guard and the Widow Yeo have something else to say. */
const ELECTION_NIGHT = 5;

export const calls = defineServer(callsModule, (ctx): CallsApi => {
  const { config, world } = ctx;
  const coach = ctx.use('coach');
  const inventory = ctx.use('inventory');
  const npc = ctx.use('npc');
  const roadworks = ctx.use('roadworks');
  const run = ctx.use('run');
  const sets = ctx.content('bark_sets');

  /** The tick each line still showing goes, by speaker, occasion and listener. */
  const showing = new WeakMap<MapInstance, Map<string, number>>();

  const bark = (instance: MapInstance, { over, speaker, occasion, to, bag }: Bark): boolean => {
    const lines = [...sets.values()].flatMap((set) => set.voices.find((v) => v.speaker === speaker)?.lines[occasion] ?? []);
    if (lines.length === 0) return false;
    const until = showing.get(instance) ?? new Map<string, number>();
    showing.set(instance, until);
    for (const [key, tick] of until) if (instance.tick >= tick) until.delete(key);
    const key = `${over} ${occasion} ${to ?? 'all'}`;
    if (until.has(key)) return false;
    until.set(key, instance.tick + instance.ticksFor(config.barkMs));
    const line = lines[instance.rng.nextUint32() % lines.length] as string;
    const said = {
      entity: over,
      speaker,
      name: npc.npc(speaker)?.name ?? '',
      occasion,
      text: line.replaceAll('{bag}', bag ?? 'wrong bag'),
      ms: config.barkMs,
    };
    if (to === undefined) instance.events.emit(Barked, said);
    else ctx.notify(Barked, said, [to]);
    return true;
  };

  // Mr Pellow, on the coach's body.
  const guard = (instance: MapInstance, occasion: string): void => {
    const body = coach.status(instance)?.entities[CHAIN_LENGTH - 1];
    if (body !== undefined) bark(instance, { over: body, speaker: GUARD, occasion });
  };
  ctx.on(HornBlown, (instance, { call, place }) => {
    if (call === 'village' && place !== undefined) guard(instance, `village_${place}`);
  });
  ctx.on(BagAboard, (instance, { cleanSwap }) => {
    if (cleanSwap) guard(instance, 'swap');
  });
  ctx.on(BagFlung, (instance) => guard(instance, 'fling'));
  // He shouts what he sees.
  ctx.on(CoachAlarm, (instance, { blockedTile }) => {
    const [ahead] = coach.way(instance, blockedTile, blockedTile + 1);
    if (roadworks.gates(instance).some((gate) => gate.roadTile === blockedTile)) guard(instance, 'alarm_gate');
    else if (roadworks.branches(instance).some((branch) => branch.roadTile === blockedTile)) guard(instance, 'alarm_branch');
    else if (roadworks.bars(instance).some(({ otherWay, washout }) => washout.roadTile === blockedTile && washout.otherWay === otherWay)) guard(instance, 'alarm_washout');
    else if (roadworks.sheepOn(instance, blockedTile)) guard(instance, 'alarm_sheep');
    else if (roadworks.bridges(instance).some(({ at }) => at.x === ahead?.x && at.y === ahead.y)) guard(instance, 'alarm_bridge');
  });
  // By the washout it is too late, so he shouts at the bar: nearing a fork that would send them there.
  ctx.system(
    defineSystem({
      id: 'calls:bars',
      every: world.ticksFor(250),
      run: (instance) => {
        const status = coach.status(instance);
        if (status?.state !== 'moving') return;
        const wrong = roadworks
          .bars(instance)
          .some(
            ({ roadTile, otherWay, washout }) =>
              otherWay === washout.otherWay && status.tile < roadTile && status.tile >= roadTile - coach.config.alarmTiles,
          );
        if (wrong) guard(instance, 'alarm_bar');
      },
    }),
  );

  // The Slows. A gate's keeper is the one nearest its bell.
  const keeper = (instance: MapInstance, gate: number, occasion: string): void => {
    const bell = instance.entities.get(gate as EntityId, Position);
    if (bell === undefined) return;
    const [nearest] = npc
      .list(instance)
      .flatMap((id) => {
        const at = npc.npcOf(id) === KEEPER ? instance.entities.get(id, Position) : undefined;
        return at === undefined ? [] : [{ id, away: Math.abs(at.x - bell.x) + Math.abs(at.y - bell.y) }];
      })
      .sort((a, b) => a.away - b.away);
    if (nearest !== undefined) bark(instance, { over: nearest.id, speaker: KEEPER, occasion });
  };
  ctx.on(BellRung, (instance, { gate }) => keeper(instance, gate, 'bell'));
  ctx.on(RungAgain, (instance, { gate }) => keeper(instance, gate, 'second_ring'));
  ctx.on(GateMoved, (instance, { gate, open }) => keeper(instance, gate, open ? 'open' : 'close'));

  // The postmasters, each to the player they serve.
  const postmaster = (instance: MapInstance, village: string, player: number, what: string, bag?: string): void => {
    const speaker = `night-mail:postmaster_${village}`;
    // The Widow Yeo has other lines for the nights Biscuit is out.
    const dogIsOut = village === 'hobbs_end' && roadworks.dogs(instance).some(({ kennel }) => kennel === BISCUITS_KENNEL);
    // And one for a player who has read, in the notice for night 5, whose letter came late.
    const isLate = village === 'hobbs_end' && what === 'delivery' && run.hasFinishedNight(player as EntityId, ELECTION_NIGHT);
    const occasion = isLate ? 'delivery_late' : dogIsOut && what !== 'wrong_bag' ? `${what}_dog` : what;
    const over = npc.list(instance).find((id) => npc.npcOf(id) === speaker);
    if (over !== undefined) bark(instance, { over, speaker, occasion, to: player as EntityId, ...(bag !== undefined && { bag }) });
  };
  // Nobody is at a roadside mail post to say anything.
  ctx.on(BagTaken, (instance, { village, entity, atPost }) => {
    if (!atPost) postmaster(instance, village, entity, 'take');
  });
  ctx.on(BagDelivered, (instance, { village, entity, atPost }) => {
    if (!atPost) postmaster(instance, village, entity, 'delivery');
  });
  ctx.on(NoBagsLeft, (instance, { village, entity }) => postmaster(instance, village, entity, 'none_left'));
  ctx.on(WrongBag, (instance, { village, entity, bag }) =>
    postmaster(instance, village, entity, 'wrong_bag', inventory.item(bag)?.name),
  );

  // Mrs Stott, to whoever comes into her yard: about the run they are back from, once, or to hire them until they have
  // finished one. Then about the night that run opened, which is news once. What she has to say of a run is forgotten when they log out.
  const lastRun = new Map<EntityId, 'stopped' | 'finished' | 'told' | `lamp_${Lamp}`>();
  ctx.on(RunEnded, (instance, { stoppedAt, lamp }) => {
    if (stoppedAt === undefined) guard(instance, run.card(instance).night === ELECTION_NIGHT ? 'quay_night_5' : 'quay');
    // Only a night on the board has lamps: practice has none.
    const last = lamp !== undefined && run.card(instance).night !== undefined ? (`lamp_${lamp}` as const) : stoppedAt === undefined ? 'finished' : 'stopped';
    for (const { entity } of ctx.players()) if (world.instanceOf(entity) === instance) lastRun.set(entity, last);
  });
  const opened = new Map<EntityId, { readonly night: number; due?: number }>();
  ctx.on(NightOpened, (_instance, { entity, night }) => void opened.set(entity as EntityId, { night }));
  ctx.onPlayerLeave((_instance, player) => {
    lastRun.delete(player);
    opened.delete(player);
  });
  ctx.onPlayerArrive((instance, player) => {
    const over = npc.list(instance).find((id) => npc.npcOf(id) === LANDLADY);
    const last = lastRun.get(player);
    const news = opened.get(player);
    // After her line about the lamp, if she has one.
    if (over !== undefined && news !== undefined) news.due = instance.tick + (last?.startsWith('lamp_') ? instance.ticksFor(config.barkMs) : 0);
    if (over === undefined || last === 'finished' || last === 'told') return;
    if (last === undefined && run.hasFinished(player)) return;
    bark(instance, { over, speaker: LANDLADY, occasion: last ?? 'hiring', to: player });
    if (last !== undefined) lastRun.set(player, 'told');
  });

  ctx.system(
    defineSystem({
      id: 'calls:nightOpened',
      every: world.ticksFor(250),
      run: (instance) => {
        for (const [player, { night, due }] of opened) {
          if (due === undefined || instance.tick < due || world.instanceOf(player) !== instance) continue;
          const over = npc.list(instance).find((id) => npc.npcOf(id) === LANDLADY);
          if (over === undefined) continue;
          opened.delete(player);
          bark(instance, { over, speaker: LANDLADY, occasion: `opened_${night}`, to: player });
        }
      },
    }),
  );

  pickets(ctx, bark, (player) => (opened.has(player) ? 2 : 1) * config.barkMs);
  villagers(ctx, bark);
  routeStrip(ctx);
  crewCalls(ctx);
  guide(ctx);

  return { config, bark };
});
