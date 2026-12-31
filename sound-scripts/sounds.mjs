/**
 * The road's sounds: the lodge bell, the toll gate, the swing bar, a bridge
 * lamp, a branch dragged clear, a mailbag landing, sheep, the coach's hooves, a
 * player knocked down, a dog, the start and the two ends of a run, and a crew
 * member's shout. The horn is in horn.mjs and the yard's tune in music.mjs.
 *
 *   sh sound-scripts/build.sh    renders them and encodes content/sounds/*.ogg
 */
import { BELL, RATE, buffer, bandpass, highpass, hz, lowpass, mix, noise, normalize, partials, reverb, rng, seamless, shape, voice, wav } from './lib/synth.mjs';

const out = (id, buf, peak) => wav(`data/audio-out/${id}.wav`, normalize(buf, peak));

/**
 * Something stiff turning on something dry: it sticks and slips, a click each
 * time, and the wood or iron it is fixed to rings with every click. `rate(s)` is
 * the slips a second, `rings` the [hz, q, loudness] of what rings.
 */
function creak(b, t, length, rate, rings, gain, seed) {
  const clicks = buffer(length + 0.1);
  const slip = rng(seed);
  for (let s = 0; s < length; s += (1 + slip() * 0.18) / rate(s / length))
    clicks[Math.round(s * RATE)] += Math.sin((Math.PI * s) / length) ** 0.6 * (0.8 + slip() * 0.2);
  for (const [f, q, loud] of rings) mix(b, bandpass(Float32Array.from(clicks), f, q), t, gain * loud);
}
const mid = (from, over, to) => (u) => (u < 0.5 ? from + (over - from) * u * 2 : over + (to - over) * (u - 0.5) * 2);

/** A voice from a throat: a buzz at `pitch(u)` hertz shaped by `formants(u)`, a list of [hz, width, loudness]. `u` goes from 0 to 1. */
function throat(length, pitch, formants, { rough = 0, seed = 1, tilt = 0.4 } = {}) {
  const b = buffer(length);
  const r = rng(seed);
  let phase = 0;
  let shake = 0;
  for (let i = 0; i < b.length; i++) {
    const u = i / b.length;
    shake += (r() - shake) * 0.02;
    const f0 = pitch(u) * (1 + shake * rough);
    phase += (2 * Math.PI * f0) / RATE;
    const shapes = formants(u);
    for (let h = 1; h * f0 < 5000; h++) {
      let loud = 0;
      for (const [centre, width, a] of shapes) loud += a / (1 + ((h * f0 - centre) / width) ** 2);
      b[i] += (Math.sin(h * phase) * loud) / h ** tilt;
    }
  }
  return normalize(b, 0.8);
}

{ // gate_bell: a small hand bell rung twice
  const b = buffer(3.4);
  const small = BELL.map(([ratio, amp, decay, detune]) => [ratio, amp, decay * 0.22, detune]);
  for (const [t, gain] of [[0, 0.5], [0.38, 0.42]]) {
    partials(b, t, hz('A5'), small, { gain, attack: 0.002 });
    mix(b, shape(highpass(noise(0.03, 50 + Math.round(t * 100)), 2500), (s) => Math.exp(-s * 140)), t, 0.3);
  }
  out('gate_bell', reverb(b, { wet: 0.15 }), 0.8);
}
{ // gate_creak: two dry hinges, one after the other, then the bar knocking home
  const b = buffer(1.6);
  creak(b, 0, 0.5, mid(38, 120, 70), [[620, 9, 1], [1240, 12, 0.7], [2300, 10, 0.35]], 26, 601);
  creak(b, 0.46, 0.48, mid(60, 165, 90), [[740, 9, 1], [1510, 12, 0.7], [2700, 10, 0.3]], 20, 602);
  for (const [t, gain] of [[1.0, 1], [1.13, 0.3]]) {
    mix(b, shape(lowpass(noise(0.4, 61 + Math.round(t * 10)), 420), (s) => Math.exp(-s * 28)), t, 2 * gain);
    partials(b, t, 165, [[1, 0.4, 0.05], [2.7, 0.25, 0.03]], { gain, attack: 0.002 });
  }
  out('gate_creak', b, 0.65);
}
{ // swing_bar: a heavy pole on a dry iron pin, a long groan as it comes round, then it drops into its cradle
  const b = buffer(1.7);
  creak(b, 0, 1.08, mid(16, 48, 22), [[240, 6, 0.4], [560, 8, 1], [1180, 10, 0.9], [2100, 10, 0.4]], 26, 291);
  mix(b, shape(lowpass(noise(1.05, 292, 'brown'), 300), (s) => Math.sin((Math.PI * s) / 1.05)), 0, 0.2);
  for (const [t, gain] of [[1.05, 1], [1.2, 0.35]]) {
    mix(b, shape(lowpass(noise(0.4, 293), 420), (s) => Math.exp(-s * 24)), t, 2.4 * gain);
    partials(b, t, 112, [[1, 0.6, 0.09], [2.7, 0.35, 0.06], [5.2, 0.12, 0.03]], { gain, attack: 0.002 });
  }
  out('swing_bar', b, 0.75);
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
  // The slap of the canvas, so that it carries on small speakers too, and the buckle after it.
  mix(b, shape(bandpass(noise(0.25, 72), 900, 0.8), (s) => Math.exp(-s * 38)), 0.004, 0.7);
  partials(b, 0, 72, [[1, 0.5, 0.07], [2.3, 0.35, 0.05]]);
  for (const [t, f] of [[0.09, 2350], [0.13, 2900]]) partials(b, t, f, [[1, 0.05, 0.03], [1.52, 0.03, 0.02]], { attack: 0.001 });
  out('bag_thump', b, 0.7);
}
// sheep_bleat: one put-out "meh". Three sheep: a ewe, a lamb and an old one.
[
  ['sheep_bleat', 0.72, 300, 8.5, 1, 751],
  ['sheep_bleat_2', 0.55, 430, 10, 1.22, 752],
  ['sheep_bleat_3', 0.85, 215, 7, 0.9, 753],
].forEach(([id, length, pitch, wobble, size, seed]) => {
  const b = buffer(1);
  // The lips open from "m" to "eh", and the whole voice shakes.
  const voiced = throat(
    length,
    (u) => pitch * (0.92 + 0.16 * Math.sin(Math.PI * Math.min(1, u * 1.4))) * (1 + 0.035 * Math.sin(2 * Math.PI * wobble * u * length)),
    (u) => {
      const open = Math.min(1, u / 0.14);
      return [[(330 + 330 * open) * size, 130, 1], [1750 * size, 220, 0.8 * open], [2600 * size, 300, 0.35 * open]];
    },
    { rough: 0.5, seed },
  );
  mix(voiced, bandpass(noise(length, seed + 10), 1600 * size, 1.2), 0, 0.22);
  shape(voiced, (s) => (0.62 + 0.38 * Math.sin(2 * Math.PI * wobble * s)) * Math.min(1, s / 0.05) * Math.min(1, (length - s) / 0.18));
  mix(b, voiced, 0.02);
  out(id, b, 0.7);
});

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
  // The harness, shaken a little at each stride, and never quite the same.
  const shake = rng(85);
  for (let i = 0; i < 8; i++) partials(b, 0.05 + i * 0.25 + (shake() + 1) * 0.02, 3100 + shake() * 500, [[1, 0.05, 0.04], [1.47, 0.04, 0.03], [2.1, 0.02, 0.02]], { gain: 0.7 + shake() * 0.3, attack: 0.001 });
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
// dog_bark: two gruff barks from a dog who is pleased to see a bag, two ways
[
  ['dog_bark', [[0, 1, 1], [0.3, 0.85, 1.08]], 520],
  ['dog_bark_2', [[0, 0.8, 1.12], [0.22, 1, 0.96]], 540],
].forEach(([id, barks, seed]) => {
  const b = buffer(0.8);
  barks.forEach(([t, gain, pitch], i) => {
    // "Wuff": the pitch and the jaw jump open together and fall shut.
    const jaw = (u) => Math.sin(Math.PI * Math.min(1, u * 1.15) ** 0.55);
    const bark = throat(0.2, (u) => pitch * (190 + 190 * jaw(u)), (u) => [[420 + 480 * jaw(u), 170, 1], [1150 + 650 * jaw(u), 260, 0.8], [2700, 400, 0.3]], { rough: 1.2, seed: seed + i, tilt: 0.25 });
    mix(bark, bandpass(noise(0.2, seed + 5 + i), 1300, 0.8), 0, 0.5);
    shape(bark, (s) => Math.min(1, s / 0.008) * Math.exp(-s * 13) * Math.min(1, (0.2 - s) / 0.03));
    mix(b, bark, t, gain);
  });
  out(id, b, 0.7);
});
// call_shout: a short "hoy". A buzzing voice that moves from "o" to "ee", with a breath in front. Three people.
[
  ['call_shout', 0.42, 185, 1, 210],
  ['call_shout_2', 0.36, 265, 1.16, 220],
  ['call_shout_3', 0.46, 135, 0.92, 230],
].forEach(([id, length, pitch, size, seed]) => {
  const b = buffer(0.7);
  const turn = (u) => Math.min(1, Math.max(0, (u - 0.4) / 0.35));
  const voiced = throat(
    length,
    (u) => pitch * (1 + 0.3 * Math.sin(Math.PI * Math.min(1, u * 1.2))),
    (u) => [[(500 - 150 * turn(u)) * size, 90, 1], [(850 + 1250 * turn(u)) * size, 130, 0.7], [2700 * size, 250, 0.25]],
    { rough: 0.35, seed },
  );
  shape(voiced, (s) => Math.min(1, s / 0.035) * Math.max(0, 1 - s / length) ** 0.7);
  mix(b, voiced, 0.06);
  mix(b, shape(bandpass(noise(0.1, seed + 1), 1100, 1), (s) => Math.sin((Math.PI * s) / 0.1)), 0, 0.2);
  out(id, reverb(b, { wet: 0.1 }), 0.75);
});
