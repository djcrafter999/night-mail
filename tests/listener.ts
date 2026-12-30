import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { type AudioBackend, createAudio } from '@flagstone-engine/audio/client';
import { audioModule, cueTarget, placeSound } from '@flagstone-engine/audio/shared';
import type { FloorPoint } from '@flagstone-engine/sim';
import { clientContent } from '@flagstone-engine/server';
import type { TestWorld } from '@flagstone-engine/testkit';
import { browserOf } from '../modules/shared/test_client.ts';

const SOUNDS = fileURLToPath(new URL('../content/sounds/', import.meta.url));
/** The file's own name in the address a browser loads it from. */
const fileOf = (url: string): string => url.slice(url.lastIndexOf('/') + 1).replace(/\?.*/, '');
type Bot = Awaited<ReturnType<TestWorld['bot']>>;

/** How long an .ogg file plays, in seconds, read off its first and last pages. */
export function oggSeconds(file: string): number {
  const bytes = readFileSync(`${SOUNDS}${file}`);
  const rate = bytes.readUInt32LE(bytes.indexOf('\x01vorbis', 0, 'latin1') + 12);
  return Number(bytes.readBigInt64LE(bytes.lastIndexOf('OggS') + 6)) / rate;
}

/** One sound as a player hears it: from when to when, in seconds of the world's time, and how loud. */
export interface Heard {
  readonly sound: string;
  readonly from: number;
  readonly to: number;
  readonly gain: number;
}

/**
 * The ears of a bot's player: the engine's own browser code decides what plays
 * and how loudly, with no limit on how much at once, so that a count over the
 * limit shows. Call `catchUp` on every tick; a sound counts from the last one.
 */
export function listenerOf(world: TestWorld, bot: Bot): { heard: Heard[]; catchUp(): void } {
  const heard: Heard[] = [];
  const now = () => world.tick / world.server.world.tickRate;
  const backend: AudioBackend = {
    unlocked: true,
    unlock() {},
    setVolume() {},
    preload() {},
    play: (url, { gain, rate }) => {
      const file = fileOf(url);
      const from = now();
      const to = from + oggSeconds(file) / rate;
      // A sound with several recordings is one sound: call_shout_2.ogg is a call_shout.
      heard.push({ sound: file.replace(/(_\d)?\.ogg$/, ''), from, to, gain });
      return {
        setGain() {},
        stop() {},
        get ended() {
          return now() >= to;
        },
      };
    },
  };
  const { catchUp } = browserOf(world, bot, [[createAudio(() => backend), { maxVoices: 64 }]]);
  // What came before now is not listened to: its times are gone.
  heard.length = 0;
  return { heard, catchUp };
}

/** One sound the server had a crew's browsers play, with where it is, or nowhere for one heard alike all over the road. */
export interface Sent {
  readonly sound: string;
  readonly from: number;
  readonly to: number;
  readonly at?: FloorPoint;
  readonly range: number;
}

/** Every sound of a bot's copy of the road, near the bot or not. The horn is not among them: each player is sent it alone. Call `catchUp` on every tick. */
export function soundsOf(world: TestWorld, bot: Bot): { sent: Sent[]; catchUp(): void } {
  const sent: Sent[] = [];
  const { project, modules } = world.server;
  const { sounds = {} } = clientContent(project, 0, modules.contentTypes, modules.serverOnlyContent).content;
  const defs = Object.entries(sounds).map(([id, value]) => ({ sound: id.replace('night-mail:', ''), def: audioModule.contentTypes.sounds.parse(value) }));
  let read = bot.received.length;
  return {
    sent,
    catchUp: () => {
      const from = world.tick / world.server.world.tickRate;
      for (const message of bot.received.slice(read)) {
        if (message.t !== 'event') continue;
        for (const { sound, def } of defs) {
          const at = def.on.filter((cue) => cue.event === message.name).map((cue) => cueTarget(cue, message.data) as FloorPoint)[0];
          if (at === undefined) continue;
          const files = def.files ?? (def.file === undefined ? [] : [def.file]);
          const to = from + Math.max(...files.map((file) => oggSeconds(fileOf(file)))) / (1 - def.pitchSpread);
          sent.push({ sound, from, to, range: def.range, ...(def.positional && { at }) });
        }
      }
      read = bot.received.length;
    },
  };
}

/** What a player standing at a place would hear of those sounds. */
export const heardAt = (ear: FloorPoint, sent: readonly Sent[]): Heard[] =>
  sent.flatMap(({ at, range, ...sound }) => {
    const gain = at === undefined ? 1 : placeSound(at, ear, range).gain;
    return gain > 0.001 ? [{ ...sound, gain }] : [];
  });

/** The most sounds heard within any one second, counting one that began before it and still rings, and which they are. */
export function busiestSecond(heard: readonly Heard[]): Heard[] {
  let most: Heard[] = [];
  // The count can only rise where a sound begins, so it is enough to look at each second that ends just as one does.
  for (const { from: end } of heard) {
    const within = heard.filter(({ from, to }) => from <= end && to > end - 1);
    if (within.length > most.length) most = within;
  }
  return most;
}
