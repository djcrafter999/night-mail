import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { EntityId } from '@flagstone-engine/schema';
import { type MapInstance, Movement, Position, Sprite } from '@flagstone-engine/sim';
import { scenario } from '@flagstone-engine/testkit';
import { expect, test } from 'vitest';
import { ARRIVAL, PATH, type Point, villagers } from '../map-scripts/post_road.ts';
import type {} from '../modules/coach/shared.ts';
import type {} from '../modules/roadworks/shared.ts';
import { putOn } from '../modules/shared/moves.ts';
import { sharedRoad } from '../modules/shared/test_road.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const ROAD = 'night-mail:post_road';
const content = new URL('../content/', import.meta.url);
const json = (path: string) => JSON.parse(readFileSync(new URL(path, content), 'utf8')) as Record<string, string>;

test('no NPC type is drawn with a placeholder, and no two people look alike', () => {
  const sprites = readdirSync(new URL('npcs/', content)).map((file) => json(`npcs/${file}`).sprite?.replace('night-mail:', ''));
  expect(new Set(sprites).size).toBe(sprites.length);
  for (const sprite of sprites) expect(json(`sprites/${sprite}.sprite.json`).image, sprite).not.toMatch(/placeholder/);
});

test('no placeholder is left in the content', () => {
  const files = readdirSync(content, { recursive: true, encoding: 'utf8' });
  expect(files.filter((file) => file.includes('placeholder'))).toEqual([]);
  const naming = files.filter((file) => file.endsWith('.json') && readFileSync(new URL(file, content), 'utf8').includes('placeholder'));
  expect(naming).toEqual([]);
});

test('CREDITS.md names every picture', () => {
  const credits = readFileSync(new URL('../CREDITS.md', import.meta.url), 'utf8');
  const names = [...credits.matchAll(/`((?:sprites|tilesets)\/[^`]+)`/g)].map(([, name]) => new RegExp(`^${(name as string).replaceAll('.', '\\.').replaceAll('*', '.*')}$`));
  const pictures = readdirSync(content, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.png'));
  expect(pictures.filter((file) => !names.some((name) => name.test(file)))).toEqual([]);
});

scenario('a player is drawn with a bag while they carry one, and flat on their back while they are down', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const alice = await world.bot('alice');
  const id = alice.self().id as EntityId;
  const look = () => alice.self().get(Sprite)?.spriteId;
  const inventory = world.server.modules.use('inventory');
  await world.advance({ ticks: 2 });
  expect(look()).toBe('night-mail:character');

  expect(inventory.give(id, 'night-mail:bag_up')).toBe(0);
  await world.advance({ ticks: 2 });
  expect(look()).toBe('night-mail:character_carrying');

  // Tripped for 1.5 seconds, as by the dog: the bag is dropped at once.
  world.server.modules.use('coach').knockDown(world.instance() as MapInstance, id, 1500);
  await world.advance({ ticks: 2 });
  expect(look()).toBe('night-mail:character_fallen');
  await world.advance({ ticks: 26 });
  expect(look()).toBe('night-mail:character_fallen');
  await world.advance({ ticks: 4 });
  expect(look()).toBe('night-mail:character');
});

scenario('every village has villagers of both looks, and a shooed sheep is drawn bolting until it stands', async (t) => {
  const world = await sharedRoad(t.startGame(game));
  const alice = await world.bot('alice');
  const go = async ([x, y]: Point) => {
    expect(world.command(`teleport alice ${x} ${y} 0 ${ROAD}`)).toMatchObject({ ok: true });
    await alice.waitFor(() => alice.mapId() === ROAD && alice.self().x === x && alice.self().y === y);
  };
  await go(ARRIVAL);
  const road = world.instance(ROAD) as MapInstance;
  const npc = world.server.modules.use('npc');
  const people = npc.list(road).filter((id) => npc.npcOf(id) === 'night-mail:villager');
  for (const village of ['mossford', 'nettlecombe', 'hobbs_end', 'crowle', 'thrush_hill', 'dunmere'] as const) {
    const near = people.filter((id) => {
      const at = road.entities.get(id, Position);
      return at !== undefined && villagers(village).some(([x, y]) => Math.abs(at.x - x) <= 3 && Math.abs(at.y - y) <= 3);
    });
    const looks = near.map((id) => road.entities.get(id, Sprite)?.spriteId);
    expect(new Set(looks), village).toEqual(new Set(['night-mail:villager', 'night-mail:villager_bonnet']));
  }

  const roadworks = world.server.modules.use('roadworks');
  roadworks.putSheep(road, 2);
  const flock = roadworks.sheep(road);
  const sheep = flock[0]?.entity as EntityId;
  const [x, y] = PATH[flock[0]?.roadTile as number] as Point;
  await go([x, y + 2]);
  const look = () => road.entities.get(sheep, Sprite)?.spriteId;
  expect(look()).toBe('night-mail:sheep');
  putOn(road, sheep, { x, y: y + 1, floor: 0 });
  expect(await alice.intent('roadworks:action', {})).toEqual({ ok: true });
  expect(look()).toBe('night-mail:sheep_bolt');
  expect(road.entities.get(sheep, Movement)?.step).not.toBeNull();
  // It runs for 400 ms.
  await world.advance({ ticks: 10 });
  expect(look()).toBe('night-mail:sheep');
});
