/**
 * Builds a whole tileset: draws its tiles, gives each its rules, and names it.
 *
 *   const set = tileSet('countryside');
 *   set.tile('counter', (t) => t.rect(...), { blocksMove: true });
 *   set.save();
 *
 * `save` writes content/tilesets/<name>.png and .tileset.json, and
 * map-scripts/tiles/<name>.ts, which gives the map scripts each tile's index
 * by name. So a tile can be added anywhere without counting. The maps store
 * indices: rebuild them afterwards (AUTHORING.md, "Our tiles").
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { noise, scaleFor, tileSheet } from './pixelkit.mjs';

const TILE = 32; // flagstone.config.ts tileSize
export const GRID = 16;
const COLUMNS = 16;

/** Which sides of a tile meet another kind of ground. */
export const NORTH = 1;
export const EAST = 2;
export const SOUTH = 4;
export const WEST = 8;
/** The corners where only the tile across the corner is another kind: tiles 16 to 19 of an edged ground. */
const CORNERS = [[0, 0], [1, 0], [0, 1], [1, 1]];

/** A texture: a colour for each pixel, mostly the first tone, with a few of the second and third. */
export const ground = ([base, light, dark], seed, amount = 0.07) => (x, y) => {
  const n = noise(x, y, seed);
  return n < amount ? dark : n > 1 - amount ? light : base;
};
/** Paints a whole tile from a texture. */
export const fill = (t, texture) => {
  for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) t.set(x, y, texture(x, y));
};

/** A tile's painter that takes the coordinates of a larger drawing, and draws only what falls on the tile at (left, top). */
const within = (t, left, top) => {
  const set = (x, y, colour) => {
    const [i, j] = [x - left, y - top];
    if (i >= 0 && j >= 0 && i < GRID && j < GRID) t.set(i, j, colour);
  };
  const rect = (x, y, w, h, colour) => {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) set(i, j, colour);
  };
  const ellipse = (cx, cy, rx, ry, colour) => {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++)
      for (let x = Math.floor(cx - rx); x <= cx + rx; x++) if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) set(x, y, colour);
  };
  return { set, rect, ellipse };
};

/** Paints an edged ground (see `edged` below): the painter for the sides that meet another, or for one corner. */
export function edgedPaint({ over, under, rim, depth = 2, ragged = 2, round = 5, seed = 1, detail }) {
  const edge = (along, side) => depth + Math.floor(noise(along, side, seed) * (ragged + 1));
  const last = GRID - 1;
  const outside = (sides, corner) => (x, y) => {
    if (corner !== undefined) {
      const [cx, cy] = corner;
      return (cx ? last - x : x) < depth + 1 && (cy ? last - y : y) < depth + 1;
    }
    if (sides & NORTH && y < edge(x, NORTH)) return true;
    if (sides & SOUTH && last - y < edge(x, SOUTH)) return true;
    if (sides & WEST && x < edge(y, WEST)) return true;
    if (sides & EAST && last - x < edge(y, EAST)) return true;
    const inX = sides & WEST && x < round + depth ? round + depth - x : sides & EAST && last - x < round + depth ? round + depth - (last - x) : 0;
    const inY = sides & NORTH && y < round + depth ? round + depth - y : sides & SOUTH && last - y < round + depth ? round + depth - (last - y) : 0;
    return inX > 0 && inY > 0 && Math.hypot(inX, inY) > round + 0.5;
  };
  return (sides, corner) => (t) => {
    const out = outside(sides, corner);
    const isOut = (x, y) => x >= 0 && y >= 0 && x < GRID && y < GRID && out(x, y);
    for (let y = 0; y < GRID; y++)
      for (let x = 0; x < GRID; x++) {
        if (out(x, y)) t.set(x, y, under(x, y));
        else if (rim && isOut(x, y - 1)) t.set(x, y, rim[0]);
        else if (rim && (isOut(x, y + 1) || isOut(x - 1, y) || isOut(x + 1, y))) t.set(x, y, rim[1]);
        else t.set(x, y, over(x, y));
      }
    detail?.(t, sides, isOut);
  };
}

export function tileSet(name, rows = 16) {
  const sheet = tileSheet({ size: GRID, columns: COLUMNS, rows });
  const names = {};
  const tiles = {};

  const add = (paint, rules) => {
    const index = sheet.tile(paint);
    if (rules && Object.keys(rules).length > 0) tiles[index] = rules;
    return index;
  };
  return {
    /** One tile. */
    tile: (id, paint, rules) => (names[id] = add(paint, rules)),
    /**
     * A drawing of several tiles, `columns` by `rows`: their indices, row by
     * row. `paint` has the whole drawing's coordinates; `under(column, row)`,
     * if given, first paints the ground of each tile in its own.
     */
    drawing: (id, columns, rows, paint, rules, under) =>
      (names[id] = Array.from({ length: columns * rows }, (_, n) => {
        const [column, row] = [n % columns, Math.floor(n / columns)];
        return add((t) => {
          under?.(column, row)(t);
          paint(within(t, column * GRID, row * GRID));
        }, rules);
      })),
    /** Looks of one kind of tile, which a map mixes. */
    looks: (id, paints, rules) => (names[id] = paints.map((paint) => add(paint, rules))),
    /** A tile that plays through several pictures. Maps use the first. */
    animated: (id, paints, ms, rules) => {
      const frames = paints.map((paint) => add(paint, rules));
      tiles[frames[0]] = { ...tiles[frames[0]], animation: frames.map((tile) => ({ tile, ms })) };
      return (names[id] = frames[0]);
    },
    /**
     * A ground that ends raggedly where it meets another: 16 tiles by the
     * sides that do (`NORTH` + `EAST` + ...), then one for each corner. The
     * edge depends only on how far along it a pixel is, so neighbours join up.
     */
    edged: (id, spec, rules) => {
      const paint = edgedPaint(spec);
      names[id] = [
        ...Array.from({ length: 16 }, (_, sides) => add(paint(sides), rules)),
        ...CORNERS.map((corner) => add(paint(0, corner), rules)),
      ];
    },
    save: () => {
      mkdirSync('content/tilesets', { recursive: true });
      mkdirSync('map-scripts/tiles', { recursive: true });
      const used = Math.ceil(sheet.count / COLUMNS) * GRID;
      const { canvas } = sheet;
      canvas.data = canvas.data.subarray(0, canvas.width * used * 4);
      canvas.height = used;
      canvas.save(`content/tilesets/${name}.png`, scaleFor(TILE, GRID));
      const meta = { image: `${name}.png`, columns: COLUMNS, count: sheet.count, tiles };
      writeFileSync(`content/tilesets/${name}.tileset.json`, `${JSON.stringify(meta, null, 2)}\n`);
      const lines = Object.entries(names).map(([id, at]) => `  ${id}: ${Array.isArray(at) ? `[${at.join(', ')}]` : at},`);
      writeFileSync(
        `map-scripts/tiles/${name}.ts`,
        `/** The tiles of \`night-mail:${name}\` by name. Written by art-scripts/${name}.mjs: change that, not this. */\nexport const ${name.toUpperCase()} = {\n${lines.join('\n')}\n} as const;\n`,
      );
    },
  };
}
