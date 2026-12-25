/**
 * pixelkit: draw pixel art in code and write it as PNG. No dependencies,
 * Node 24.11 or later (the Flagstone engine's floor). Taken from
 * Cinderwatch's art-scripts/ash.mjs.
 *
 *   import { Canvas, noise, mirror, tileSheet, frameSheet, scaleFor } from './pixelkit.mjs';
 *
 * Draw on a grid and save at a whole-number scale, so one drawn pixel is
 * scale x scale in the PNG: scale 1 keeps every drawn pixel as it is,
 * scale 2 (the default) doubles it. `scaleFor(tileSize, grid)` gives the
 * scale for a grid. Output is the same bytes on every run.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';

/** '#rrggbb' or '#rrggbbaa' to [r, g, b, a]. */
export const rgba = (hex) => {
  const n = (i) => Number.parseInt(hex.slice(i, i + 2), 16);
  return [n(1), n(3), n(5), hex.length > 7 ? n(7) : 255];
};

export class Canvas {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.data = new Uint8Array(width * height * 4);
  }
  set(x, y, hex) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    this.data.set(rgba(hex), (y * this.width + x) * 4);
  }
  /** [r, g, b, a] at x, y; transparent outside the canvas. */
  get(x, y) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return [0, 0, 0, 0];
    const i = (y * this.width + x) * 4;
    return [...this.data.subarray(i, i + 4)];
  }
  rect(x, y, w, h, hex) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, hex);
  }
  ellipse(cx, cy, rx, ry, hex) {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++)
      for (let x = Math.floor(cx - rx); x <= cx + rx; x++)
        if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) this.set(x, y, hex);
  }
  /** Rows of characters; each names a colour of `palette`, '.' (or a missing key) is empty. */
  art(x, y, rows, palette) {
    rows.forEach((row, j) => {
      [...row].forEach((c, i) => {
        if (c !== '.' && palette[c]) this.set(x + i, y + j, palette[c]);
      });
    });
  }
  /**
   * Fill a w x h area with `base`, and a few `dark` and `light` pixels from
   * seeded noise. `clump` makes each speck clump x clump pixels: on a big
   * grid (64 px or more) single pixels read as static, not texture.
   */
  speckle(x, y, w, h, base, light, dark, seed, amount = 0.07, clump = 1) {
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const n = noise(Math.floor(i / clump), Math.floor(j / clump), seed);
        this.set(x + i, y + j, n < amount ? dark : n > 1 - amount ? light : base);
      }
  }
  /** Copy a w x h block of `from` (at sx, sy) to dx, dy here, transparent pixels included. */
  blit(from, sx, sy, w, h, dx, dy) {
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        if (dx + i < 0 || dy + j < 0 || dx + i >= this.width || dy + j >= this.height) continue;
        this.data.set(from.get(sx + i, sy + j), ((dy + j) * this.width + dx + i) * 4);
      }
  }
  /** The PNG bytes, each pixel scaled up to scale x scale. */
  png(scale = 2) {
    if (!Number.isInteger(scale) || scale < 1) throw new Error(`scale must be a whole number, 1 or more (got ${scale})`);
    const w = this.width * scale;
    const h = this.height * scale;
    const raw = Buffer.alloc((w * 4 + 1) * h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const from = (Math.floor(y / scale) * this.width + Math.floor(x / scale)) * 4;
        raw.set(this.data.subarray(from, from + 4), y * (w * 4 + 1) + 1 + x * 4);
      }
    const chunk = (type, data) => {
      const body = Buffer.concat([Buffer.from(type), data]);
      const out = Buffer.alloc(body.length + 8);
      out.writeUInt32BE(data.length, 0);
      body.copy(out, 4);
      out.writeUInt32BE(crc32(body), body.length + 4);
      return out;
    };
    const header = Buffer.alloc(13);
    header.writeUInt32BE(w, 0);
    header.writeUInt32BE(h, 4);
    header.set([8, 6, 0, 0, 0], 8); // 8-bit RGBA
    const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    return Buffer.concat([signature, chunk('IHDR', header), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
  }
  /** Write the PNG to `file`, making its folder. Prints the size. */
  save(file, scale = 2) {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, this.png(scale));
    console.log(`${file}: ${this.width * scale}x${this.height * scale}`);
  }
}

/**
 * The save scale for art drawn on a `grid`-pixel grid in a game whose tiles
 * are `tileSize` pixels: scaleFor(128, 128) is 1, scaleFor(128, 32) is 4.
 * Throws when the grid doesn't divide the tile evenly.
 */
export const scaleFor = (tileSize, grid) => {
  const scale = tileSize / grid;
  if (!Number.isInteger(scale) || scale < 1)
    throw new Error(`a ${grid} px grid doesn't fit a ${tileSize} px tile a whole number of times; pick a grid that divides it (${divisors(tileSize).join(', ')})`);
  return scale;
};

const divisors = (n) => Array.from({ length: n }, (_, i) => i + 1).filter((d) => n % d === 0 && d >= Math.min(8, n));

/** Repeatable noise in [0, 1): the same x, y and seed give the same value on every run. */
export const noise = (x, y, seed) => {
  let n = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(seed + 1, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1103515245);
  return ((n ^ (n >>> 16)) >>> 0) / 2 ** 32;
};

/** Rows flipped left to right: draw west, get east. */
export const mirror = (rows) => rows.map((row) => [...row.padEnd(Math.max(...rows.map((r) => r.length)), '.')].reverse().join(''));

/**
 * A tileset sheet of `size`-pixel tiles, `columns` per row. `tile(paint)`
 * draws the next tile; `paint` has set, rect, ellipse, art and speckle in
 * tile coordinates, and the tile's index. Returns the canvas and the count.
 */
export const tileSheet = ({ size = 16, columns = 8, rows = 8 } = {}) => {
  const canvas = new Canvas(size * columns, size * rows);
  let index = 0;
  const tile = (paint) => {
    const ox = (index % columns) * size;
    const oy = Math.floor(index / columns) * size;
    if (oy >= canvas.height) throw new Error(`tileSheet is full (${columns * rows} tiles): give it more rows`);
    paint({
      index,
      set: (x, y, c) => canvas.set(ox + x, oy + y, c),
      rect: (x, y, w, h, c) => canvas.rect(ox + x, oy + y, w, h, c),
      ellipse: (x, y, rx, ry, c) => canvas.ellipse(ox + x, oy + y, rx, ry, c),
      art: (rows, palette, x = 0, y = 0) => canvas.art(ox + x, oy + y, rows, palette),
      speckle: (base, light, dark, seed, amount, clump) => canvas.speckle(ox, oy, size, size, base, light, dark, seed, amount, clump),
    });
    return index++;
  };
  return { canvas, tile, get count() { return index; } };
};

/**
 * A sprite sheet: `frames` is a list of rows of frames (one row per
 * direction, or one row), each frame a list of art rows. Every frame is
 * `size` pixels square, drawn at `offsetY` from its top.
 */
export const frameSheet = (frames, palette, { size = 16, offsetY = 0 } = {}) => {
  const columns = Math.max(...frames.map((row) => row.length));
  const canvas = new Canvas(size * columns, size * frames.length);
  frames.forEach((row, j) => row.forEach((rows, i) => canvas.art(i * size, j * size + offsetY, rows, palette)));
  return canvas;
};
