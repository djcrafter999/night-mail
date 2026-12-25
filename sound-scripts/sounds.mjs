/**
 * The placeholder sounds of milestone 1: the guard's four horn calls, the
 * lodge bell, the toll gate and a mailbag landing. Issues 58 and 59 make the
 * final ones.
 *
 *   sh sound-scripts/build.sh    renders them and encodes content/sounds/*.ogg
 */
import { BELL, buffer, bandpass, highpass, hz, lowpass, mix, noise, normalize, partials, reverb, shape, voice, wav } from './lib/synth.mjs';

const out = (id, buf, peak) => wav(`data/audio-out/${id}.wav`, normalize(buf, peak));

/** The post horn's one pitch: the calls are told apart by rhythm alone. */
const HORN_HZ = hz('Bb4');
const BRASS = [[1, 1], [2, 0.8], [3, 0.62], [4, 0.4], [5, 0.26], [6, 0.16], [7, 0.09], [8, 0.05]];

/** A call from [start, length] notes. Every call is over within a second, because two calls can start a second apart (R24). */
const horn = (id, notes) => {
  const b = buffer(1);
  notes.forEach(([t, length], i) => {
    voice(b, t, length, HORN_HZ, { harmonics: BRASS, gain: 0.2, attack: 0.018, release: 0.05 });
    // The breath at the front of each note.
    mix(b, shape(bandpass(noise(0.06, 40 + i), 1400, 1), (s) => Math.exp(-s * 60)), t, 0.25);
  });
  out(id, lowpass(b, 4200), 0.89);
};
horn('horn_plain', [[0, 0.9]]);
horn('horn_gate', [[0, 0.32], [0.41, 0.07], [0.57, 0.32]]);
horn('horn_village', [[0, 0.07], [0.16, 0.07], [0.32, 0.58]]);
horn('horn_alarm', [0, 1, 2, 3, 4, 5, 6].map((i) => [i * 0.135, 0.055]));

{ // gate_bell: a small hand bell rung twice
  const b = buffer(3.4);
  const small = BELL.map(([ratio, amp, decay, detune]) => [ratio, amp, decay * 0.22, detune]);
  for (const [t, gain] of [[0, 0.5], [0.38, 0.42]]) {
    partials(b, t, hz('A5'), small, { gain, attack: 0.002 });
    mix(b, shape(highpass(noise(0.03, 50 + Math.round(t * 100)), 2500), (s) => Math.exp(-s * 140)), t, 0.3);
  }
  out('gate_bell', reverb(b, { wet: 0.15 }), 0.8);
}
{ // gate_creak: a dry hinge, then the bar knocking home
  const b = buffer(1.6);
  for (const [t, length, freq] of [[0, 0.45, 196], [0.5, 0.4, 233]])
    mix(b, shape(bandpass(noise(length, Math.round(freq)), freq * 4, 6), (s) => Math.sin((Math.PI * s) / length) * (0.5 + 0.5 * Math.sin(2 * Math.PI * (24 + 20 * s) * s)) ** 3), t, 2.2);
  mix(b, shape(lowpass(noise(0.4, 61), 320), (s) => Math.exp(-s * 28)), 1.0, 2.2);
  out('gate_creak', b, 0.65);
}
{ // bag_thump: a heavy canvas bag landing
  const b = buffer(0.6);
  mix(b, shape(lowpass(noise(0.5, 71), 240), (s) => Math.exp(-s * 26)), 0, 1.6);
  mix(b, shape(bandpass(noise(0.25, 72), 900, 0.8), (s) => Math.exp(-s * 45)), 0.01, 0.25);
  partials(b, 0, 72, [[1, 0.5, 0.07]]);
  out('bag_thump', b, 0.7);
}
