import { fileURLToPath } from 'node:url';
import type { MapInstance } from '@flagstone-engine/sim';
import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import config from '../flagstone.config.ts';
import { ARRIVAL } from '../map-scripts/post_road.ts';
import { DUSK, YARD_GATE, YARD_PLACES, YARD_START } from '../map-scripts/yard.ts';
import type {} from '../modules/coach/shared.ts';
import { copyOf } from '../modules/shared/test_road.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const YARD = 'night-mail:yard';
const ROAD = 'night-mail:post_road';

scenario('a new character appears in the yard, and the gate takes them to the start of the road', async (t) => {
  const world = await t.startGame(game);
  expect(config.startPosition).toEqual({ x: YARD_START[0], y: YARD_START[1] });
  // One through each tile of the gate.
  for (const [i, name] of ['alice', 'bob', 'carol'].entries()) {
    const bot = await world.bot(name);
    expect(bot.mapId()).toBe(YARD);
    expect([bot.self().x, bot.self().y]).toEqual(YARD_START);
    const [x, y] = YARD_GATE[i] as (typeof YARD_GATE)[number];
    expect(await bot.moveTo(x - 1, y)).toEqual({ ok: true });
    expect(bot.mapId()).toBe(YARD);
    await bot.step('east');
    await bot.waitFor(() => bot.mapId() === ROAD);
    // On the arrival tile, or beside it if someone already stands there.
    const { x: atX, y: atY } = bot.self();
    if (i === 0) expect([atX, atY]).toEqual(ARRIVAL);
    expect(Math.max(Math.abs(atX - ARRIVAL[0]), Math.abs(atY - ARRIVAL[1]))).toBeLessThanOrEqual(1);
  }
});

scenario('R3: time in the yard starts no run; going through the gate does', async (t) => {
  const world = await t.startGame(game);
  const coach = world.server.modules.use('coach');
  const alice = await world.bot('alice');
  await world.advance({ seconds: 60 });
  // No road is open but the one that belongs to nobody.
  expect(world.server.modules.use('instances').list()).toEqual([]);
  expect(coach.status(world.instance(ROAD) as MapInstance)).toBeUndefined();
  const [x, y] = YARD_GATE[1] as (typeof YARD_GATE)[number];
  await alice.moveTo(x, y);
  await alice.waitFor(() => alice.mapId() === ROAD);
  const road = copyOf(world, alice);
  await world.advance({ seconds: 29 });
  expect(coach.status(road)).toBeUndefined();
  await world.advance({ seconds: 2 });
  expect(coach.status(road)?.state).toBe('moving');
});

scenario('a player can walk up to the inn door, each board, the notice wall and the brazier', async (t) => {
  const world = await t.startGame(game);
  const yard = world.instance(YARD) as MapInstance;
  expect(yard.map.meta.properties['lighting']).toEqual({ ambient: DUSK });
  const alice = await world.bot('alice');
  for (const [name, [x, y]] of Object.entries(YARD_PLACES)) {
    expect(yard.grid.blocksMove(x, y), name).toBe(true);
    expect(await alice.moveTo(x, y + 1), name).toEqual({ ok: true });
  }
});
