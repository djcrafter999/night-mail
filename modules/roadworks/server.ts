import { firstGids } from '@flagstone-engine/schema';
import { defineServer } from '@flagstone-engine/server';
import type { MapInstance } from '@flagstone-engine/sim';
import { type RoadworksApi, roadworksModule } from './shared.ts';

export const roadworks = defineServer(roadworksModule, (ctx): RoadworksApi => {
  const { config, world } = ctx;

  /** The blocking tile's ID on this map, which depends on the order of the map's tilesets. */
  const blockTileOn = (instance: MapInstance): number => {
    const [tileset, index] = config.blockTile.split('/') as [string, string];
    const { tilesets } = instance.map.meta;
    const first = firstGids(world.project, tilesets)[tilesets.findIndex((t) => t === tileset)];
    if (first === undefined) throw new Error(`Map ${instance.mapId} does not use the tileset ${tileset}.`);
    return first + Number(index);
  };

  const api: RoadworksApi = {
    config,
    block: (instance, tiles) => {
      const tile = blockTileOn(instance);
      for (const { x, y, floor } of tiles) instance.setTile(x, y, floor, config.layer, tile);
    },
    clear: (instance, tiles) => {
      for (const { x, y, floor } of tiles) instance.clearTile(x, y, floor, config.layer);
    },
  };

  for (const [name, what] of [
    ['block', 'Blocks tiles on the copy of the map a player is in.'],
    ['clear', 'Clears tiles blocked with roadworks:block.'],
  ] as const)
    ctx.command({
      name: `roadworks:${name}`,
      role: 'admin',
      usage: '<player> <x,y> [x,y ...]',
      description: what,
      run: ([player, ...at]) => {
        const entity = player === undefined ? undefined : ctx.findPlayer(player)?.entity;
        const instance = entity === undefined ? undefined : world.instanceOf(entity);
        if (instance === undefined) return { ok: false, output: `No player called '${player ?? ''}' is playing.` };
        const tiles = at.map((c) => c.split(',').map(Number)).map(([x = NaN, y = NaN]) => ({ x, y, floor: 0 }));
        if (tiles.length === 0 || tiles.some((t) => !Number.isInteger(t.x) || !Number.isInteger(t.y) || !instance.grid.inBounds(t.x, t.y)))
          return { ok: false, output: 'Write each tile as x,y, inside the map.' };
        api[name](instance, tiles);
        return { ok: true, output: `${name === 'block' ? 'Blocked' : 'Cleared'} ${tiles.length} tile(s) on ${instance.key}.` };
      },
    });

  return api;
});
