/**
 * The yard's music: a fiddle and a squeezebox playing a tune of three parts,
 * written for this game, round and round outside The Stopped Clock.
 *
 *   sh sound-scripts/build.sh    renders it and encodes content/sounds/yard_music.ogg
 */
import { MAJOR, RATE, bandpass, buffer, deg, hz, lowpass, mix, noise, normalize, partials, play, reverb, rng, shape, triad, wav } from './lib/synth.mjs';

const G4 = hz('G4');
/** Eighth notes a minute: a jig, two easy steps to the bar. */
const TEMPO = 276;
const note = (d, octave = 0) => deg(d, MAJOR, G4) * 2 ** octave;

// Each bar is six eighths of [degree, eighths], over a chord root.
/** Setting out. */
const A = {
  melody: [
    [[5, 2], [3, 1], [1, 2], [3, 1]], [[4, 1], [5, 1], [6, 1], [6, 2], [5, 1]], [[5, 2], [3, 1], [2, 1], [3, 1], [4, 1]], [[3, 2], [2, 1], [1, 3]],
    [[5, 2], [3, 1], [1, 2], [3, 1]], [[4, 1], [6, 1], [8, 1], [6, 2], [5, 1]], [[5, 1], [6, 1], [5, 1], [4, 1], [2, 1], [0, 1]], [[1, 3], [1, 2], [2, 1]],
  ],
  chords: [1, 4, 5, 1, 1, 4, 5, 1],
};
/** Up on the hill. */
const B = {
  melody: [
    [[8, 2], [7, 1], [8, 1], [6, 1], [4, 1]], [[5, 2], [6, 1], [5, 1], [3, 1], [1, 1]], [[6, 2], [5, 1], [6, 1], [4, 1], [2, 1]], [[5, 3], [5, 1], [6, 1], [7, 1]],
    [[8, 2], [7, 1], [8, 1], [6, 1], [4, 1]], [[5, 1], [3, 1], [5, 1], [8, 2], [5, 1]], [[4, 1], [5, 1], [4, 1], [2, 1], [0, 1], [2, 1]], [[1, 3], [1, 3]],
  ],
  chords: [4, 1, 2, 5, 4, 1, 5, 1],
};
/** The road in the dark: the minor, and longer notes. */
const C = {
  melody: [
    [[6, 3], [3, 3]], [[4, 2], [3, 1], [2, 3]], [[3, 3], [1, 2], [2, 1]], [[2, 3], [0, 3]],
    [[6, 2], [7, 1], [8, 3]], [[7, 1], [6, 1], [5, 1], [4, 3]], [[4, 2], [3, 1], [2, 2], [1, 1]], [[2, 6]],
  ],
  chords: [6, 2, 6, 5, 6, 5, 2, 5],
};

/** Adds a held tone to `b`: `amps(harmonic, hz)` gives its colour and `bend(seconds)` its pitch. */
function tone(b, t, length, freq, { harmonics, amps, gain, attack, release, bend = () => 1, swell = () => 1 }) {
  const start = Math.round(t * RATE);
  const colour = Array.from({ length: harmonics }, (_, i) => ((i + 1) * freq < 9000 ? amps(i + 1, (i + 1) * freq) : 0));
  let phase = 0;
  for (let i = 0; i < (length + release) * RATE && start + i < b.length; i++) {
    const s = i / RATE;
    phase += (2 * Math.PI * freq * bend(s)) / RATE;
    let v = 0;
    for (let h = 1; h <= harmonics; h++) if (colour[h - 1] > 0) v += Math.sin(phase * h) * colour[h - 1];
    b[start + i] += v * gain * swell(s) * Math.min(1, s / attack) * (s > length ? Math.max(0, 1 - (s - length) / release) : 1);
  }
}
const peak = (f, centre, width) => 1 / (1 + ((f - centre) / width) ** 2);
const human = rng(700);

/** A bowed string: it slides a hair up into the note, and a long one is given a slow shake. */
function fiddle(b, t, length, freq, gain = 1) {
  const late = human() * 0.008 + 0.008;
  const body = (f) => 0.3 + peak(f, 480, 160) + 0.8 * peak(f, 1100, 350) + 0.9 * peak(f, 2700, 700);
  tone(b, t + late, length * 0.9, freq, {
    harmonics: 14, amps: (h, f) => (body(f) / h) * 0.7, gain: 0.085 * gain, attack: 0.045, release: 0.07,
    bend: (s) => 1 - 0.012 * Math.exp(-s / 0.025) + 0.005 * Math.sin(2 * Math.PI * 5.6 * s) * Math.min(1, Math.max(0, (s - 0.18) / 0.25)),
    swell: (s) => 0.8 + 0.2 * Math.sin(Math.PI * Math.min(1, s / length)),
  });
  // Rosin.
  mix(b, shape(bandpass(noise(0.07, 710 + Math.round(t * 50)), 3000, 1), (s) => Math.exp(-s * 45)), t + late, 0.035 * gain);
}
/** Two free reeds a shade apart, which beat against each other. */
function reeds(b, t, length, freq, gain = 1) {
  for (const cents of [-5, 6])
    tone(b, t, length, freq * 2 ** (cents / 1200), {
      harmonics: 9, amps: (h, f) => (h % 2 ? 1 : 0.55) * h ** -0.9 * (0.5 + peak(f, 1300, 900)), gain: 0.055 * gain, attack: 0.022, release: 0.05,
      swell: (s) => 0.9 + 0.1 * Math.min(1, s / 0.2),
    });
}
/** The left hand: root and chord, then the fifth and chord. */
function leftHand(b, t, root, beat, gain = 1) {
  const chord = triad(root).map((d) => note(d > 7 ? d - 7 : d, -1));
  const low = note(root > 4 ? root - 7 : root, -2);
  for (const [at, f] of [[0, low], [3, low * 1.5]]) reeds(b, t + at * beat, beat * 1.3, f, 1.1 * gain);
  for (const at of [2, 5]) for (const f of chord) reeds(b, t + at * beat, beat * 0.55, f, 0.42 * gain);
}
/** A boot on the cobbles. */
const boot = (b, t, gain) => {
  partials(b, t, 95, [[1, 0.5, 0.045], [2.1, 0.2, 0.02]], { gain, attack: 0.003 });
  mix(b, shape(lowpass(noise(0.08, 730 + Math.round(t * 20)), 900), (s) => Math.exp(-s * 70)), t, gain * 0.5);
};

/** Who plays each time round: the tune, what goes under it, and how hard the boot taps. */
const ROUNDS = [
  { part: A, tune: ['reeds'], boot: 0 },
  { part: A, tune: ['fiddle'], boot: 0.12 },
  { part: B, tune: ['fiddle', 'reeds'], boot: 0.16 },
  { part: B, tune: ['fiddle', 'under'], boot: 0.16 },
  { part: C, tune: ['fiddle'], boot: 0, soft: 0.6 },
  { part: C, tune: ['reeds', 'drone'], boot: 0, soft: 0.6 },
  { part: A, tune: ['fiddle', 'under'], boot: 0.12 },
  { part: B, tune: ['fiddle', 'reeds'], boot: 0.16 },
];

const seconds = play(ROUNDS.map((r) => r.part), TEMPO);
const b = buffer(seconds + 2);
let t0 = 0;
for (const { part, tune, boot: tap, soft = 1 } of ROUNDS) {
  const length = play([part], TEMPO, {
    note: (t, d, long) => {
      if (tune.includes('fiddle')) fiddle(b, t0 + t, long, note(d), 1.1);
      if (tune.includes('reeds')) reeds(b, t0 + t, long * 0.86, note(d), tune.length > 1 && tune[0] === 'fiddle' ? 0.55 : 1.1);
      // A third below, on the long notes only.
      if (tune.includes('under') && long > 0.4) reeds(b, t0 + t, long * 0.8, note(d - 2), 0.5);
    },
    bar: (t, root, beat) => {
      leftHand(b, t0 + t, root, beat, soft);
      if (tune.includes('drone')) fiddle(b, t0 + t, beat * 5.8, note(root > 4 ? root - 7 : root), 0.45);
      if (tap > 0) for (const at of [0, 3]) boot(b, t0 + t + at * beat, tap);
    },
  });
  t0 += length;
}
reverb(b, { size: 1.1, wet: 0.16 });
// What still rings at the end rings on over the start, so the loop has no seam.
const loop = b.slice(0, Math.round(seconds * RATE));
mix(loop, b.subarray(loop.length));
wav('data/audio-out/yard_music.wav', normalize(loop, 0.8, 0));
