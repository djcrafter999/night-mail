import { expect, test } from 'vitest';
import { type FloorPoint } from '@flagstone-engine/sim';
import { placeSound } from '@flagstone-engine/audio/shared';
import { hornPoint, SOUND_RANGE } from '../modules/coach/horn.ts';
import { HORN_CALLS, hornCall } from '../sound-scripts/horn.mjs';
import { oggSeconds } from './listener.ts';

const RATE = 44_100;
const IDS = Object.keys(HORN_CALLS) as (keyof typeof HORN_CALLS)[];
/** Loudness in decibels of each hundredth of a second. */
const loudness = (samples: Float32Array): number[] =>
  Array.from({ length: Math.floor(samples.length / (RATE / 100)) }, (_, i) => {
    const part = samples.subarray((i * RATE) / 100, ((i + 1) * RATE) / 100);
    return 10 * Math.log10(part.reduce((sum, v) => sum + v * v, 0) / part.length + 1e-12);
  });
/** What the engine makes of a call blown this many tiles away. */
const gainAt = (distance: number): number => {
  const ear = { x: 300, y: 90, floor: 0 };
  return placeSound(hornPoint(ear, { ...ear, x: ear.x + distance }, 160) as FloorPoint, ear, SOUND_RANGE).gain;
};

/** The quietest thing counted as heard, in decibels under the loudest a computer plays. The road has no steady sound of its own. */
const HEARD_DB = -32;
/** The rhythm as an ear gets it: every stretch louder than that, as a long or a short note. */
const rhythm = (samples: Float32Array): string =>
  loudness(samples)
    .map((db) => (db > HEARD_DB ? '#' : ' '))
    .join('')
    .split(/ +/)
    .filter((note) => note !== '')
    .map((note) => (note.length >= 20 ? 'long' : 'short'))
    .join(' ');

test('R24: from 120 tiles away the four horn calls still have four rhythms', () => {
  const gain = gainAt(120);
  expect(gain).toBeCloseTo(0.25, 6);
  const heard = Object.fromEntries(IDS.map((id) => [id, rhythm(hornCall(id).map((v) => v * gain))]));
  expect(heard).toEqual({
    horn_plain: 'long',
    horn_gate: 'long short long',
    horn_village: 'short short long',
    horn_alarm: Array(7).fill('short').join(' '),
  });
});

test('the four horn calls are equally loud, and each is over within a second', () => {
  const loudest = IDS.map((id) => Math.max(...loudness(hornCall(id))));
  expect(Math.max(...loudest) - Math.min(...loudest)).toBeLessThan(1.5);
  for (const id of IDS) expect(oggSeconds(`${id}.ogg`), id).toBeCloseTo(1, 2);
});
