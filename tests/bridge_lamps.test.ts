import { fileURLToPath } from 'node:url';
import { LightSource } from '@flagstone-engine/lighting/shared';
import type { EntityId } from '@flagstone-engine/schema';
import type { MapInstance } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { bridgeLamps, type Point } from '../map-scripts/post_road.ts';
import type {} from '../modules/calls/shared.ts';
import type { NightCard } from '../modules/run/night_card.ts';
import { startWithCard } from '../modules/shared/test_cards.ts';
import { sharedRoad } from '../modules/shared/test_road.ts';
import { eventsOf } from './bot_runner.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const ROAD = 'night-mail:post_road';
const SECOND = 20;
type Bot = Awaited<ReturnType<TestWorld['bot']>>;
type Start = Parameters<Parameters<typeof scenario>[1]>[0]['startGame'];

/** Nothing on the road but bridge lamps, and a coach at one tile a tick. */
const BARE: Partial<NightCard> = { features: ['bridge_lamps'], branchSites: [], paceMs: 50, lampMs: 60_000 };

const BRIDGES = {
  mossford: { name: 'Mossford Water', roadTile: 560 },
  low_road: { name: 'Low Road Bridge', roadTile: 960 },
  dun: { name: 'Dun Bridge', roadTile: 2150 },
} as const;
type BridgeId = keyof typeof BRIDGES;
const LOW_ROAD: Partial<NightCard> = { forks: { hobbs: 'low_road', gallows: 'old_road' } };

async function onRoad(startGame: Start, card: Partial<NightCard> = {}) {
  const world = await sharedRoad(startWithCard(startGame, { ...BARE, ...card }));
  const alice = await world.bot('alice', { history: 40_000 });
  const road = world.instance(ROAD) as MapInstance;
  const [roadworks, coach] = [world.server.modules.use('roadworks'), world.server.modules.use('coach')];
  const put = async (bot: Bot, [x, y]: Point): Promise<void> => {
    expect(world.command(`teleport ${bot.name} ${x} ${y} 0 ${ROAD}`)).toMatchObject({ ok: true });
    await bot.waitFor(() => bot.mapId() === ROAD && bot.self().x === x && bot.self().y === y);
  };
  const lampsAt = (bridge: BridgeId) => {
    const found = roadworks.bridges(road).find((b) => b.bridge === `bridge_${bridge}`);
    if (found === undefined) throw new Error(`No lamps at ${bridge}.`);
    return found.lamps;
  };
  const isLit = (bridge: BridgeId, lamp: 0 | 1): boolean => lampsAt(bridge)[lamp]?.until !== null;
  const light = (bridge: BridgeId, ...lamps: (0 | 1)[]): void => {
    for (const lamp of lamps) roadworks.lightLamp(road, lampsAt(bridge)[lamp]?.entity as EntityId);
  };
  /** Sends the coach off, if none is on the road, and waits until its leaders are on a road tile. */
  const coachTo = async (tile: number): Promise<void> => {
    if (coach.status(road) === undefined) coach.startOnRoad(road, 50);
    while ((coach.status(road)?.tile ?? 0) < tile && coach.status(road)?.state === 'moving') await world.advance({ ticks: 1 });
    expect(coach.status(road)?.tile).toBe(tile);
  };
  return { world, alice, road, roadworks, coach, put, lampsAt, isLit, light, coachTo };
}
const press = (bot: Bot) => bot.intent('roadworks:action', {});
const release = (bot: Bot) => bot.intent('roadworks:release', {});
/** On the road beside a bridge's near lamp (north of it) or its far one (south of it). */
const beside = (bridge: BridgeId, lamp: 0 | 1): Point => {
  const [x, y] = bridgeLamps(bridge).lamps[lamp];
  return [x, y + (lamp === 0 ? 1 : -1)];
};

scenario('R18: each of the three bridges has two lamps, unlit at the start, standing clear of the road', async (t) => {
  const { road, roadworks } = await onRoad(t.startGame);
  const bridges = roadworks.bridges(road);
  expect(bridges.map(({ bridge, name, roadTile, otherWay }) => ({ bridge, name, roadTile, otherWay }))).toEqual([
    { bridge: 'bridge_mossford', ...BRIDGES.mossford, otherWay: false },
    { bridge: 'bridge_low_road', ...BRIDGES.low_road, otherWay: true },
    { bridge: 'bridge_dun', ...BRIDGES.dun, otherWay: false },
  ]);
  for (const { bridge, at, lamps } of bridges) {
    expect(lamps.map(({ until }) => until)).toEqual([null, null]);
    for (const lamp of lamps) {
      expect(road.entities.get(lamp.entity, LightSource) ?? null).toBeNull();
      expect(road.isFree(lamp.at.x, lamp.at.y, 0)).toBe(false);
      // The road is three tiles wide.
      expect(Math.abs(lamp.at.y - at.y)).toBe(2);
    }
  }
});

scenario('a night without bridge lamps has none, and the coach crosses every bridge', async (t) => {
  const { road, roadworks, coachTo } = await onRoad(t.startGame, { features: [], lampMs: undefined, ...LOW_ROAD });
  expect(roadworks.bridges(road)).toEqual([]);
  await coachTo(2400);
});

for (const bridge of ['mossford', 'low_road', 'dun'] as const)
  for (const lit of [[], [0], [1]] as const)
    scenario(`R18: the ${bridge} bridge stops the coach with ${lit.length === 0 ? 'both lamps' : `lamp ${lit[0] === 0 ? 2 : 1}`} unlit`, async (t) => {
      const { world, alice, road, coach, put, light, coachTo } = await onRoad(t.startGame, { ...LOW_ROAD, lampMs: 600_000 });
      const { name, roadTile } = BRIDGES[bridge];
      await put(alice, beside(bridge, 1));
      for (const other of ['mossford', 'low_road', 'dun'] as const) if (other !== bridge) light(other, 0, 1);
      light(bridge, ...lit);
      await coachTo(roadTile - 1);
      await world.advance({ ticks: 2 });
      const stoppedAt = `${name}, in the dark`;
      expect(coach.status(road)).toMatchObject({ state: 'stopped', tile: roadTile - 1, otherWay: bridge === 'low_road', stoppedAt });
      expect(eventsOf(alice, 'run:ended')).toMatchObject([{ stoppedAt }]);
      // R5: the alarm sounds, and the guard says why.
      const shouts = (eventsOf(alice, 'calls:barked') as { occasion: string }[]).map(({ occasion }) => occasion);
      expect(shouts).toContain('alarm_bridge');
    });

scenario('R18: the coach crosses all three bridges with both lamps of each lit', async (t) => {
  const { light, coachTo } = await onRoad(t.startGame, { ...LOW_ROAD, lampMs: 600_000 });
  for (const bridge of ['mossford', 'low_road', 'dun'] as const) light(bridge, 0, 1);
  await coachTo(2400);
});

scenario('R18: the dark Low Road bridge does not stop a coach that takes the High Road', async (t) => {
  const { isLit, light, coachTo } = await onRoad(t.startGame, { lampMs: 600_000 });
  light('mossford', 0, 1);
  light('dun', 0, 1);
  await coachTo(2400);
  expect(isLit('low_road', 0)).toBe(false);
});

scenario('R18: a 2-second hold lights a lamp, and not a tick sooner; letting go loses the count', async (t) => {
  const { world, alice, road, put, lampsAt, isLit } = await onRoad(t.startGame);
  await put(alice, beside('mossford', 0));
  await press(alice);
  await world.advance({ ticks: 2 * SECOND - 2 });
  await release(alice);
  await world.advance({ seconds: 2 });
  expect(isLit('mossford', 0)).toBe(false);

  expect(await press(alice)).toEqual({ ok: true });
  const pressed = road.tick;
  await world.advance({ ticks: 2 * SECOND - 1 });
  expect(isLit('mossford', 0)).toBe(false);
  await world.advance({ ticks: 1 });
  expect(road.tick - pressed).toBe(2 * SECOND);
  expect(isLit('mossford', 0)).toBe(true);
  expect(isLit('mossford', 1)).toBe(false);
  const lamp = lampsAt('mossford')[0];
  expect(road.entities.get(lamp?.entity as EntityId, LightSource)).toMatchObject({ radius: 4 });
  expect(eventsOf(alice, 'roadworks:lampLit')).toMatchObject([{ lamp: lamp?.entity, at: lamp?.at }]);
});

for (const lampMs of [60_000, 40_000])
  scenario(`R18: a lamp burns the card's ${lampMs / 1000} seconds, gutters 10 seconds before the end, and can be lit again`, async (t) => {
    const { world, alice, road, put, lampsAt, isLit } = await onRoad(t.startGame, { lampMs });
    await put(alice, beside('dun', 1));
    await press(alice);
    await world.advance({ ticks: 2 * SECOND });
    expect(isLit('dun', 1)).toBe(true);
    const lamp = lampsAt('dun')[1];
    const flicker = (): number => road.entities.get(lamp?.entity as EntityId, LightSource)?.flicker ?? 0;
    const steady = flicker();
    // A lit lamp cannot be topped up.
    await release(alice);
    expect(await press(alice)).toEqual({ ok: false, code: 'nothing_here' });

    const guttered = () => eventsOf(alice, 'roadworks:lampGuttered');
    const burn = (lampMs / 1000) * SECOND;
    await world.advance({ ticks: burn - 10 * SECOND - 1 - (road.tick - ((lamp?.until ?? 0) - burn)) });
    expect(guttered()).toEqual([]);
    expect(flicker()).toBe(steady);
    await world.advance({ ticks: 1 });
    expect(guttered()).toMatchObject([{ lamp: lamp?.entity, at: lamp?.at }]);
    await world.advance({ seconds: 5 });
    const later = flicker();
    expect(later).toBeGreaterThan(steady);
    await world.advance({ ticks: 5 * SECOND - 1 });
    expect(flicker()).toBeGreaterThan(later);
    expect(isLit('dun', 1)).toBe(true);
    await world.advance({ ticks: 1 });
    expect(isLit('dun', 1)).toBe(false);
    // A light put out stays on its entity with nothing in it.
    expect(road.entities.get(lamp?.entity as EntityId, LightSource)).toMatchObject({ radius: 0, intensity: 0 });
    expect(guttered()).toHaveLength(1);

    await press(alice);
    await world.advance({ ticks: 2 * SECOND });
    expect(isLit('dun', 1)).toBe(true);
  });

scenario('the lamp sounds play on their events, at the lamp', async (t) => {
  const world = await t.startGame(game);
  const sounds = world.server.project.content.get('sounds');
  for (const [sound, event] of [['lamp_lit', 'roadworks:lampLit'], ['lamp_gutter', 'roadworks:lampGuttered']])
    expect(sounds?.get(`night-mail:${sound}`)?.value).toMatchObject({ on: [{ event, at: 'at' }] });
});

scenario('R18: a lamp that goes out before the coach comes stops it, and one that goes out as it crosses does not', async (t) => {
  const early = await onRoad(t.startGame, { lampMs: 20_000 });
  early.light('mossford', 0, 1);
  await early.coachTo(559);
  await early.world.advance({ ticks: 2 });
  expect(early.coach.status(early.road)?.state).toBe('stopped');

  const crossing = await onRoad(t.startGame, { lampMs: 20_000 });
  await crossing.coachTo(561 - 20 * SECOND);
  crossing.light('mossford', 0, 1);
  await crossing.coachTo(563);
  expect(crossing.isLit('mossford', 0)).toBe(false);
  await crossing.coachTo(600);
});

scenario('a lamp can be lit until the leaders are on the bridge, and is no use after', async (t) => {
  const { world, alice, put, light, isLit, coachTo } = await onRoad(t.startGame, { lampMs: 20_000 });
  await put(alice, beside('mossford', 0));
  light('mossford', 0, 1);
  await world.advance({ seconds: 20 });
  expect(isLit('mossford', 0)).toBe(false);
  await coachTo(100);
  expect(await press(alice)).toEqual({ ok: true });
  await release(alice);
  await coachTo(500);
  light('mossford', 0, 1);
  await coachTo(570);
  await world.advance({ seconds: 20 });
  expect(isLit('mossford', 0)).toBe(false);
  expect(await press(alice)).toEqual({ ok: false, code: 'nothing_here' });
});

scenario('a runner crosses a dark bridge', async (t) => {
  const { alice, put, roadworks, road } = await onRoad(t.startGame, LOW_ROAD);
  for (const { bridge, at } of roadworks.bridges(road)) {
    const heading = bridge === 'bridge_low_road' ? -1 : 1;
    await put(alice, [at.x - 2 * heading, at.y]);
    expect(await alice.moveTo(at.x + 8 * heading, at.y), bridge).toEqual({ ok: true });
  }
});

scenario('R25: "Mine!" beside a lamp names the bridge, on the way it is on', async (t) => {
  const { alice, put } = await onRoad(t.startGame);
  await put(alice, beside('low_road', 1));
  expect(await alice.intent('calls:call', { call: 'night-mail:call_mine' })).toEqual({ ok: true });
  await alice.waitFor(() => eventsOf(alice, 'calls:called').length > 0);
  expect(eventsOf(alice, 'calls:called')).toMatchObject([{ place: 'Low Road Bridge', roadTile: 960, otherWay: true }]);
});
