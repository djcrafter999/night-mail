/**
 * The placeholder sounds: the guard's four horn calls, the lodge bell, the
 * toll gate, a bridge lamp, a branch dragged clear, a mailbag landing, the coach's hooves, a
 * player knocked down, a dog, the start and the two ends of a run, and a crew
 * member's shout. Issues 58 and 59 make the final ones.
 *
 *   sh sound-scripts/build.sh    renders them and encodes content/sounds/*.ogg
 */
import { BELL, RATE, buffer, bandpass, highpass, hz, lowpass, mix, noise, normalize, partials, reverb, rng, seamless, shape, voice, wav } from './lib/synth.mjs';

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
{ // swing_bar: a heavy pole on a dry iron pin, a long groan as it comes round, then it drops into its cradle
  const b = buffer(1.7);
  const swing = 1.05;
  const turning = (s) => Math.sin((Math.PI * Math.min(s, swing)) / swing) ** 0.8;
  mix(b, shape(bandpass(noise(swing, 291), 310, 7), (s) => turning(s) * (0.4 + 0.6 * Math.abs(Math.sin(2 * Math.PI * (9 + 5 * s) * s)))), 0, 3);
  mix(b, shape(bandpass(noise(swing, 292), 760, 9), (s) => turning(s) * Math.abs(Math.sin(2 * Math.PI * (9 + 5 * s) * s)) ** 4), 0, 1.4);
  for (const [t, gain] of [[1.05, 1], [1.2, 0.35]]) {
    mix(b, shape(lowpass(noise(0.4, 293), 260), (s) => Math.exp(-s * 24)), t, 2.4 * gain);
    partials(b, t, 98, [[1, 0.6, 0.09], [2.7, 0.25, 0.05]], { gain, attack: 0.002 });
  }
  out('swing_bar', b, 0.7);
}
{ // lamp_lit: a flint struck twice, then the wick catches with a soft puff and settles to a hiss
  const b = buffer(1.1);
  for (const [t, gain] of [[0, 0.7], [0.2, 1]]) mix(b, shape(highpass(noise(0.08, 301 + Math.round(t * 10)), 3200), (s) => Math.exp(-s * 70)), t, gain);
  mix(b, shape(lowpass(noise(0.45, 305), 620), (s) => Math.min(1, s / 0.04) * Math.exp(-s * 9)), 0.27, 2.2);
  mix(b, shape(bandpass(noise(0.75, 306), 2400, 0.8), (s) => Math.min(1, s / 0.1) * Math.exp(-s * 5)), 0.3, 0.22);
  partials(b, 0.3, hz('E5'), [[1, 0.12, 0.2], [2.4, 0.05, 0.1]], { attack: 0.02 });
  out('lamp_lit', b, 0.65);
}
{ // lamp_gutter: a flame flapping for want of oil, quicker as it goes, with a small tin rattle
  const b = buffer(1.8);
  let t = 0.02;
  for (let i = 0; i < 9; i++) {
    const gain = 1 - i * 0.06;
    mix(b, shape(lowpass(noise(0.16, 311 + i), 480), (s) => Math.sin((Math.PI * s) / 0.16) ** 2), t, 2 * gain);
    mix(b, shape(bandpass(noise(0.05, 331 + i), 2900, 2), (s) => Math.exp(-s * 80)), t + 0.05, 0.45 * gain);
    if (i % 3 === 0) partials(b, t + 0.04, 1320, [[1, 0.1, 0.05], [2.76, 0.06, 0.03]], { gain, attack: 0.001 });
    t += 0.25 - i * 0.017;
  }
  out('lamp_gutter', b, 0.65);
}
{ // branch_drag: a leafy branch scraped over chalk in two heaves, twigs snapping
  const b = buffer(1.3);
  const twig = rng(260);
  for (const [t, length, gain] of [[0, 0.5, 1], [0.48, 0.7, 0.8]]) {
    const heave = (s) => Math.sin((Math.PI * s) / length) ** 0.7;
    // The wood catching on the stones, slower as the heave runs out.
    mix(b, shape(bandpass(noise(length, 261 + Math.round(t * 10)), 520, 1.4), (s) => heave(s) * (0.35 + 0.65 * Math.abs(Math.sin(2 * Math.PI * (17 - 6 * s) * s)))), t, 1.5 * gain);
    mix(b, shape(highpass(noise(length, 271 + Math.round(t * 10)), 2600), heave), t, 0.12 * gain);
  }
  for (let i = 0; i < 9; i++)
    mix(b, shape(bandpass(noise(0.03, 280 + i), 1500 + (twig() + 1) * 500, 3), (s) => Math.exp(-s * 160)), 0.05 + (twig() + 1) * 0.5, 0.8);
  out('branch_drag', b, 0.65);
}
{ // bag_thump: a heavy canvas bag landing
  const b = buffer(0.6);
  mix(b, shape(lowpass(noise(0.5, 71), 240), (s) => Math.exp(-s * 26)), 0, 1.6);
  mix(b, shape(bandpass(noise(0.25, 72), 900, 0.8), (s) => Math.exp(-s * 45)), 0.01, 0.25);
  partials(b, 0, 72, [[1, 0.5, 0.07]]);
  out('bag_thump', b, 0.7);
}
{ // sheep_bleat: one put-out "meh", a rough voice with a quick wobble
  const b = buffer(0.95);
  const wobble = (s) => 0.55 + 0.45 * Math.sin(2 * Math.PI * 8.5 * s);
  const throat = buffer(0.75);
  voice(throat, 0, 0.7, 330, { harmonics: [[1, 0.5], [2, 0.8], [3, 1], [4, 0.7], [5, 0.5], [6, 0.35], [7, 0.2], [8, 0.12]], gain: 0.3, attack: 0.05, release: 0.2 });
  mix(throat, bandpass(noise(0.7, 75), 1300, 2), 0, 0.25);
  mix(b, shape(throat, (s) => wobble(s) * Math.min(1, s / 0.04)), 0.02, 1);
  out('sheep_bleat', lowpass(b, 3200), 0.7);
}

/** One hoof on a chalk road: a dull knock with a click on top. No two are quite alike. */
const hoof = (b, t, gain, seed) => {
  const r = rng(seed);
  partials(b, t, 150 + r() * 18, [[1, 0.6, 0.03], [2.3, 0.3, 0.016]], { gain, attack: 0.002 });
  mix(b, shape(bandpass(noise(0.08, seed + 1), 850 + r() * 150, 1.6), (s) => Math.exp(-s * 55)), t, gain * 1.1);
};
/** A pair of horses trotting: two beats close together, four times a second. */
const trot = (b, from, beats, every, gain, seed) => {
  for (let i = 0; i < beats; i++) {
    hoof(b, from + i * every, gain * (i % 2 ? 0.8 : 1), seed + i * 4);
    hoof(b, from + i * every + 0.055, gain * 0.55, seed + i * 4 + 2);
  }
};
/** Iron tyres on chalk. */
const wheels = (seconds, seed) => mix(lowpass(noise(seconds, seed, 'brown'), 260), bandpass(noise(seconds, seed + 1), 520, 0.7), 0, 0.08);

{ // hooves: exactly two seconds and eight beats, so that one follows on from the last
  const b = seamless(wheels(3, 81), 1);
  shape(b, () => 0.3);
  trot(b, 0.02, 8, 0.25, 0.8, 90);
  out('hooves', b, 0.7);
}
{ // run_start: the yard clock strikes four, a second apart; the guard's first call comes on the fifth second
  const b = buffer(5.5);
  const clock = BELL.map(([ratio, amp, decay, detune]) => [ratio, amp, decay * 0.45, detune]);
  for (const t of [0, 1, 2, 3]) {
    partials(b, t, hz('F4'), clock, { gain: 0.4, attack: 0.003 });
    mix(b, shape(lowpass(noise(0.06, 140 + t), 900), (s) => Math.exp(-s * 60)), t, 0.4);
  }
  shape(b, (s) => (s < 4 ? 1 : Math.exp(-(s - 4) * 3)));
  out('run_start', reverb(b, { wet: 0.2 }), 0.75);
}
{ // run_finish: the packet's bell, rung in two pairs, and a cheer from the quay
  const b = buffer(4.6);
  const ship = BELL.map(([ratio, amp, decay, detune]) => [ratio, amp, decay * 0.3, detune]);
  for (const t of [0, 0.28, 1, 1.28]) partials(b, t, hz('D5'), ship, { gain: 0.32, attack: 0.002 });
  const cheer = buffer(3.6);
  const r = rng(160);
  for (let i = 0; i < 150; i++) {
    const t = (r() + 1) * 1.35;
    const length = 0.35 + (r() + 1) * 0.2;
    const f = 420 + (r() + 1) * 230; // an open "ay"
    const shout = shape(noise(length, 170 + i), (s) => Math.sin((Math.PI * s) / length));
    mix(cheer, bandpass(Float32Array.from(shout), f, 5), t, 0.5);
    mix(cheer, bandpass(shout, f * 2.6, 5), t, 0.3);
  }
  shape(cheer, (s) => Math.min(1, s / 0.5) * Math.exp(-Math.max(0, s - 1.4) * 1.3));
  mix(b, cheer, 0.5, 0.5);
  out('run_finish', reverb(b, { wet: 0.25 }), 0.8);
}
{ // coach_stopped: the hooves slow and halt, a breath of nothing, then one slow tick of a clock
  const b = buffer(3.6);
  [0, 0.27, 0.58, 0.95, 1.4].forEach((t, i) => {
    hoof(b, t, 0.8 - i * 0.12, 400 + i * 4);
    hoof(b, t + 0.07, 0.4 - i * 0.06, 402 + i * 4);
  });
  mix(b, shape(wheels(1.5, 430), (s) => Math.max(0, 1 - s / 1.5) ** 2), 0, 0.5);
  mix(b, shape(bandpass(noise(0.1, 440), 1900, 5), (s) => Math.exp(-s * 70)), 2.6, 3);
  partials(b, 2.6, 330, [[1, 0.5, 0.06], [2.7, 0.3, 0.03]], { attack: 0.001 });
  out('coach_stopped', reverb(b, { wet: 0.22 }), 0.75);
}
{ // bowled: a body hits the grass, and a short yelp that jumps up and falls away
  const b = buffer(0.75);
  mix(b, shape(lowpass(noise(0.4, 501), 300), (s) => Math.exp(-s * 24)), 0, 1.5);
  partials(b, 0, 85, [[1, 0.6, 0.08]]);
  const yelp = buffer(0.32);
  let phase = 0;
  for (let i = 0; i < yelp.length; i++) {
    const s = i / RATE;
    const f = s < 0.07 ? 420 + (s / 0.07) * 330 : 750 - ((s - 0.07) / 0.25) * 370;
    phase += (2 * Math.PI * f) / RATE;
    for (const [n, a] of [[1, 1], [2, 0.6], [3, 0.35], [4, 0.15]]) yelp[i] += Math.sin(phase * n) * a;
  }
  shape(yelp, (s) => Math.min(1, s / 0.015) * Math.max(0, 1 - s / 0.32) ** 1.3);
  mix(b, bandpass(yelp, 1000, 0.8), 0.09, 0.4);
  out('bowled', b, 0.7);
}
{ // dog_bark: two gruff barks from a dog who is pleased to see a bag
  const b = buffer(0.8);
  for (const [t, gain, pitch] of [[0, 1, 1], [0.3, 0.85, 1.08]]) {
    const bark = buffer(0.2);
    let phase = 0;
    for (let i = 0; i < bark.length; i++) {
      const s = i / RATE;
      phase += (2 * Math.PI * pitch * (s < 0.04 ? 260 + s * 5000 : 460 - (s - 0.04) * 1500)) / RATE;
      for (let n = 1; n <= 7; n++) bark[i] += Math.sin(phase * n) / n;
    }
    mix(bark, bandpass(noise(0.2, 520 + Math.round(t * 10)), 1100, 0.9), 0, 0.9);
    shape(bark, (s) => Math.min(1, s / 0.01) * Math.exp(-s * 18));
    mix(b, bandpass(bark, 800, 0.7), t, gain);
  }
  out('dog_bark', b, 0.7);
}
{ // call_shout: a short "hoy". A buzzing voice whose two formants move from "o" to "ee", with a breath in front
  const b = buffer(0.6);
  const length = 0.42;
  const peakAt = (f, centre, width) => 1 / (1 + ((f - centre) / width) ** 2);
  let phase = 0;
  for (let i = 0; i < length * RATE; i++) {
    const s = i / (length * RATE);
    const pitch = 185 + 55 * Math.sin(Math.PI * Math.min(1, s * 1.2));
    phase += (2 * Math.PI * pitch) / RATE;
    const turn = Math.min(1, Math.max(0, (s - 0.4) / 0.35));
    let sum = 0;
    for (let h = 1; h * pitch < 4000; h++) {
      const f = h * pitch;
      const formants = peakAt(f, 500 - 150 * turn, 90) + 0.7 * peakAt(f, 850 + 1250 * turn, 130) + 0.2 * peakAt(f, 2700, 250);
      sum += (Math.sin(h * phase) * formants) / h ** 0.4;
    }
    b[Math.round(0.06 * RATE) + i] = sum * Math.min(1, s * 12) * (1 - s) ** 0.7;
  }
  normalize(b, 0.8);
  mix(b, shape(bandpass(noise(0.1, 210), 1100, 1), (s) => Math.sin((Math.PI * s) / 0.1)), 0, 0.2);
  out('call_shout', reverb(b, { wet: 0.12 }), 0.75);
}
