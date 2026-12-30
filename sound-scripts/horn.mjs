/**
 * The guard's four horn calls (R24): one post horn on one pitch, told apart
 * by rhythm alone, so that they read at any volume.
 *
 *   sh sound-scripts/build.sh    renders them and encodes content/sounds/*.ogg
 */
import { bandpass, buffer, hz, mix, noise, normalize, RATE, rng, shape, wav } from './lib/synth.mjs';

/** The horn's one pitch. */
const HORN_HZ = hz('Bb4');
/** Every call is over within this, because two calls can start a second apart (R24). */
const SECONDS = 1;
/** Loudness of the answer from the hedges, low enough to leave the gaps between notes clear. */
const ECHO = 0.09;

/** Each call as [start, length] of its notes in seconds. A long note is at least four times a short one. */
export const HORN_CALLS = {
  horn_plain: [[0, 0.84]],
  horn_gate: [[0, 0.28], [0.395, 0.06], [0.53, 0.32]],
  horn_village: [[0, 0.06], [0.155, 0.06], [0.31, 0.53]],
  horn_alarm: [0, 1, 2, 3, 4, 5, 6].map((i) => [i * 0.135, 0.05]),
};

const HARMONICS = 14;
/** The bell of a short brass horn favours what lies around 1,500 Hz, which is also where the ear is keen. */
const bell = (f) => 0.35 + 1 / (1 + ((f - 1500) / 900) ** 2);

/** One blown note. Lips start a touch flat, and brass is brighter the harder it is blown: the upper harmonics come last and go first. */
function note(b, t, length, seed) {
  const [attack, release] = [0.016, 0.045];
  const n = Math.round((length + release) * RATE);
  const start = Math.round(t * RATE);
  const lips = rng(seed);
  let phase = 0;
  let drift = 0;
  for (let i = 0; i < n && start + i < b.length; i++) {
    const s = i / RATE;
    const blow = Math.min(1, s / attack) * (s > length ? Math.max(0, 1 - (s - length) / release) : 1);
    // A long note is leaned on: it sinks a little after the tongue, then swells.
    const push = blow * (0.84 + 0.16 * Math.exp(-s / 0.05) + 0.12 * Math.min(1, Math.max(0, (s - 0.15) / 0.5)));
    drift += (lips() - drift) * 0.002;
    const waver = 0.0035 * Math.sin(2 * Math.PI * 5.4 * s) * Math.min(1, Math.max(0, (s - 0.25) / 0.3));
    phase += (2 * Math.PI * HORN_HZ * (1 - 0.035 * Math.exp(-s / 0.012) + waver + drift * 0.05)) / RATE;
    const dull = 0.2 + 0.5 * (1 - Math.min(1, push));
    let v = 0;
    for (let h = 1; h <= HARMONICS; h++) v += Math.sin(phase * h) * Math.exp(-dull * (h - 1)) * bell(h * HORN_HZ);
    b[start + i] += v * push * 0.2;
  }
  // The tongue, and the breath that goes round the mouthpiece.
  mix(b, shape(bandpass(noise(0.05, seed + 1), 1700, 1), (s) => Math.exp(-s * 80)), t, 0.35);
  mix(b, shape(bandpass(noise(length, seed + 2), 2600, 0.8), (s) => Math.min(1, s / 0.03) * (1 - s / length)), t, 0.03);
}

/** A call as samples, exactly a second long. */
export function hornCall(id) {
  const dry = buffer(SECONDS);
  HORN_CALLS[id].forEach(([t, length], i) => note(dry, t, length, 40 + i * 5));
  // Blown hard: the loudest peaks are rounded off, so that more of the call carries.
  normalize(dry, 1.5, 0).forEach((v, i) => (dry[i] = Math.tanh(v)));
  const b = Float32Array.from(dry);
  mix(b, dry, 0.071, ECHO);
  mix(b, dry, 0.113, ECHO * 0.6);
  return normalize(b, 0.89, 0.004);
}

if (import.meta.main) for (const id of Object.keys(HORN_CALLS)) wav(`data/audio-out/${id}.wav`, hornCall(id));
