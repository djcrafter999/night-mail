import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { fitZoom } from '@flagstone-engine/client';
import { LightSource } from '@flagstone-engine/lighting/shared';
import type { EntityId } from '@flagstone-engine/schema';
import { type MapInstance, Position } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect, test } from 'vitest';
import { NIGHT, office, PATH, type Point, QUAY_LAMP, tollBar } from '../map-scripts/post_road.ts';
import { YARD_PLACES } from '../map-scripts/yard.ts';
import { COACH_LAMP } from '../modules/coach/shared.ts';
import type {} from '../modules/roadworks/shared.ts';
import { LANTERN } from '../modules/run/shared.ts';
import { sharedRoad } from '../modules/shared/test_road.ts';

type Bot = Awaited<ReturnType<TestWorld['bot']>>;

const game = fileURLToPath(new URL('..', import.meta.url));
const ROAD = 'night-mail:post_road';
const TEST = 'night-mail:test';
const [startX, startY] = PATH[0] as Point;

async function go(world: TestWorld, bot: Bot, name: string, map: string, x: number, y: number): Promise<void> {
  expect(world.command(`teleport ${name} ${x} ${y} 0 ${map}`)).toMatchObject({ ok: true });
  await bot.waitFor(() => bot.mapId() === map);
  await world.advance({ ticks: 2 });
}

/** The radius of the light a bot sees on an entity: 0 if it has none, or one that is out. */
const lightSeen = (bot: Bot, id: number): number => {
  const light = bot.see(id)?.get(LightSource);
  return light === undefined || light.intensity === 0 ? 0 : light.radius;
};

scenario('R28: each player on the road carries a light of radius 4, and a player elsewhere none', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const alice = await world.bot('alice');
  const bob = await world.bot('bob');
  const carol = await world.bot('carol');
  await go(world, alice, 'alice', ROAD, startX, startY + 2);
  await go(world, bob, 'bob', ROAD, startX + 3, startY + 2);

  const [a, b, c] = [alice, bob, carol].map((bot) => bot.self().id) as [number, number, number];
  // Their own, and each other's.
  for (const bot of [alice, bob]) expect([lightSeen(bot, a), lightSeen(bot, b)]).toEqual([4, 4]);
  expect(lightSeen(carol, c)).toBe(0);

  // It walks with her, goes out when she leaves the road, and is lit again when she is back.
  expect(await alice.step('east')).toEqual({ ok: true });
  expect(lightSeen(bob, a)).toBe(4);
  await go(world, alice, 'alice', TEST, 4, 6);
  expect(lightSeen(alice, alice.self().id)).toBe(0);
  expect(lightSeen(carol, alice.self().id)).toBe(0);
  expect(lightSeen(bob, b)).toBe(4);
  await go(world, alice, 'alice', ROAD, startX, startY + 2);
  expect(lightSeen(alice, alice.self().id)).toBe(4);
});

scenario('The road is dark, and the coach carries its lamps on the body', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const road = world.instance(ROAD) as MapInstance;
  expect(road.map.meta.properties['lighting']).toEqual({ ambient: NIGHT });
  const alice = await world.bot('alice');
  await go(world, alice, 'alice', ROAD, startX + 5, startY + 2);
  const { entities } = world.server.modules.use('coach').startOnRoad(road, 300);
  await world.advance({ seconds: 2 });
  expect(entities.map((id) => lightSeen(alice, id))).toEqual([0, 0, 6]);
  const body = road.entities.get(entities[2] as EntityId, Position);
  expect(body?.x).toBeGreaterThan(startX);
});

/** A list of colours that a drawing script names, such as `CHALK`: its middle, light and dark ones. */
function paint(script: string, name: string): string[] {
  const list = new RegExp(`const ${name} = \\[(.*?)\\]`).exec(readFileSync(`${game}art-scripts/${script}`, 'utf8'))?.[1];
  return list?.match(/#[0-9a-f]{6}/g) ?? [];
}

/** The luminance of a colour of the art under a light, whose colour multiplies it. */
function luminance(paint: string, light: string, intensity = 1): number {
  const [of, by] = [paint, light].map((hex) => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255)) as [number[], number[]];
  const [r, g, b] = of.map((v, i) => {
    const lit = v * (by[i] as number) * intensity;
    return lit <= 0.04045 ? lit / 12.92 : ((lit + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The WCAG contrast of two colours of the art under the night's ambient alone. */
function nightContrast(a: string, b: string): number {
  const [dark, light] = [luminance(a, NIGHT), luminance(b, NIGHT)].sort((x, y) => x - y) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

test('with no light on it the pale road still shows against its verge, and the grass is hard to read', () => {
  const [[chalk], [verge], [, light, dark]] = [paint('lib/road.mjs', 'CHALK'), paint('lib/road.mjs', 'VERGE'), paint('countryside.mjs', 'GRASS')];
  expect(nightContrast(chalk as string, verge as string)).toBeGreaterThan(1.15);
  expect(nightContrast(light as string, dark as string)).toBeLessThan(1.05);
});

test("the coach's lamps are brighter than a lantern, even at the bottom of their flicker", () => {
  const lamps = luminance('#ffffff', COACH_LAMP.color, COACH_LAMP.intensity * (1 - COACH_LAMP.flicker));
  expect(lamps).toBeGreaterThan(luminance('#ffffff', LANTERN.color, LANTERN.intensity));
});

scenario("the coach's lamps are sent before their light can touch the screen", async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const road = world.instance(ROAD) as MapInstance;
  const alice = await world.bot('alice');
  const [x, y] = PATH[55] as Point;
  await go(world, alice, 'alice', ROAD, x, y + 2);
  const { entities } = world.server.modules.use('coach').startOnRoad(road, 300);
  const body = entities[2] as EntityId;
  expect(lightSeen(alice, body)).toBe(0);
  await alice.waitFor(() => lightSeen(alice, body) > 0, { timeoutTicks: 400, what: "the coach's lamps" });
  // The browser draws the step it is on from the tile behind.
  const drawnAway = x - (road.entities.get(body, Position)?.x as number) + 1;
  const { tileSize } = world.server.world.project.config;
  for (const [width, height] of [[960, 540], [1280, 720], [1366, 650], [1536, 730], [1600, 760], [1920, 1080]] as const) {
    const halfScreen = width / fitZoom(width, height, tileSize) / tileSize / 2;
    expect(drawnAway - COACH_LAMP.radius, `${width} by ${height}`).toBeGreaterThanOrEqual(halfScreen);
  }
});

scenario("R13: a lodge's light comes on at the bell and goes off when the gate closes", async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const alice = await world.bot('alice');
  const road = world.instance(ROAD) as MapInstance;
  const roadworks = world.server.modules.use('roadworks');
  const gate = () => roadworks.gates(road).find((g) => g.name === 'Hartle Bar');
  const id = gate()?.entity as EntityId;
  // The run's coach would close the gate for good: it is stopped far down the road.
  const [stopX, stopY] = PATH[50] as Point;
  roadworks.block(road, [{ x: stopX, y: stopY, floor: 0 }]);
  const [x, y] = tollBar('hartle_bar').bell;
  await go(world, alice, 'alice', ROAD, x - 1, y);
  expect(lightSeen(alice, id)).toBe(0);
  // Twice, because the bell can be rung again.
  for (let round = 0; round < 2; round++) {
    expect(await alice.intent('roadworks:action', {})).toEqual({ ok: true });
    await world.advance({ ticks: 1 });
    expect([gate()?.state, lightSeen(alice, id)]).toEqual(['waking', 3]);
    const lit = new Set<string | undefined>();
    while (gate()?.state !== 'closed') {
      await world.advance({ ticks: 1 });
      if (lightSeen(alice, id) === 3) lit.add(gate()?.state);
    }
    expect(lit).toEqual(new Set(['waking', 'open']));
    await world.advance({ ticks: 1 });
    expect(lightSeen(alice, id)).toBe(0);
  }
  // No other lodge woke up.
  for (const { entity, name } of roadworks.gates(road))
    if (name !== 'Hartle Bar') expect(road.entities.get(entity, LightSource), name).toBeUndefined();
});

scenario('every office door has a pale blue light, and the quay a green one', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const road = world.instance(ROAD) as MapInstance;
  const lightAt = ([x, y]: Point) =>
    road.index.at(x, y, 0).flatMap((id) => {
      const light = road.entities.get(id, LightSource);
      return light === undefined ? [] : [[light.radius, light.color]];
    });
  for (const village of ['mossford', 'nettlecombe', 'hobbs_end', 'crowle', 'thrush_hill', 'dunmere'] as const)
    expect(lightAt(office(village).door), village).toEqual([[4, '#8fb4ff']]);
  expect(lightAt(QUAY_LAMP)).toEqual([[7, '#5cff8c']]);
});

scenario('windows in the villages and the yard are lit, and so is the brazier', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const alice = await world.bot('alice');
  /** The radius of the light each lit tile near the bot gives, by the tile's name. */
  const tileLight = (x: number, y: number): unknown => {
    const { map } = world.instance(alice.mapId() as MapInstance['mapId']) as MapInstance;
    const gid = alice.mirror.tileAt(x, y);
    let first = 1;
    for (const id of map.meta.tilesets) {
      const set = world.server.world.project.tilesets.get(id);
      if (set !== undefined && gid < first + set.count) return set.tiles[String(gid - first)]?.properties?.['light'];
      first += set?.count ?? 0;
    }
    return undefined;
  };
  const [bx, by] = YARD_PLACES.brazier;
  expect(tileLight(bx, by)).toMatchObject({ radius: 5 });
  expect(tileLight(18, 10)).toMatchObject({ radius: 2 });
  // The first cottage east of Mossford's street: windows at its second and fourth tiles.
  const [mx, my] = PATH[330] as Point;
  await go(world, alice, 'alice', ROAD, mx + 7, my - 3);
  expect([7, 8, 9, 10, 11].map((dx) => tileLight(mx + dx, my - 5) !== undefined)).toEqual([false, true, false, true, false]);
});
