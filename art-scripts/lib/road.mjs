/** The road and its verge, which tiles laid on the road (road_features.mjs) must match. */
import { noise } from './pixelkit.mjs';
import { edgedPaint, fill, GRID, ground } from './tileset.mjs';

export const CHALK = ['#d8d1bc', '#ebe5d3', '#bdb49c'];
export const VERGE = ['#5b7a41', '#7c9551', '#466336'];
export const ROAD_RULES = { moveCost: 0.75, tags: ['road'] };

export const verge = ground(VERGE, 22, 0.16);
const chalk = ground(CHALK, 1);
export const ROAD = { over: chalk, under: verge, rim: [CHALK[2], CHALK[2]], depth: 1, ragged: 2, round: 4, seed: 32 };
/** The road, ending at these sides. */
export const road = edgedPaint(ROAD);
/** The middle of the road, with the two ruts the coach's wheels have worn. */
export const ruts = (along) => (t) => {
  fill(t, chalk);
  for (let i = 0; i < GRID; i++)
    for (const across of [3, 12]) {
      const [x, y] = along === 'x' ? [i, across] : [across, i];
      t.set(x, y, noise(i, across, 5) < 0.8 ? CHALK[2] : CHALK[0]);
      if (noise(i, across, 6) < 0.35) t.set(x + (along === 'x' ? 0 : 1), y + (along === 'x' ? 1 : 0), CHALK[2]);
    }
};
