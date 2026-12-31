import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { type AudioBackend, createAudio } from '@flagstone-engine/audio/client';
import { scenario } from '@flagstone-engine/testkit';
import { expect, test } from 'vitest';
import { YARD_GATE } from '../map-scripts/yard.ts';
import { browserOf } from '../modules/shared/test_client.ts';
import { oggSeconds } from './listener.ts';

const game = fileURLToPath(new URL('..', import.meta.url));
const sounds = `${game}content/sounds/`;

test('every sound file is played by a sound, and every one is credited to this repository', () => {
  const files = readdirSync(sounds);
  const named = files
    .filter((file) => file.endsWith('.json'))
    .flatMap((file) => {
      const def = JSON.parse(readFileSync(`${sounds}${file}`, 'utf8')) as { file?: string; files?: string[] };
      return def.files ?? [def.file];
    });
  expect(named.toSorted()).toEqual(files.filter((file) => file.endsWith('.ogg')).toSorted());
  const credits = readFileSync(`${game}CREDITS.md`, 'utf8').split('\n').filter((line) => line.includes('.ogg`'));
  for (const line of credits) {
    expect(line).toContain('sound-scripts/');
    expect(line.toLowerCase()).not.toContain('placeholder');
  }
  expect(credits).toHaveLength(3);
});

scenario('the yard has its tune, round and round, and the road has no music', async (t) => {
  const world = await t.startGame(game);
  const alice = await world.bot('alice');
  const playing = new Set<string>();
  const backend: AudioBackend = {
    unlocked: true,
    unlock() {},
    setVolume() {},
    preload() {},
    play: (url, { channel, loop }) => {
      const name = `${url.slice(url.lastIndexOf('/') + 1).replace(/\?.*/, '')} ${channel}`;
      if (loop) playing.add(name);
      return { setGain() {}, stop: () => void playing.delete(name), ended: false };
    },
  };
  const { catchUp } = browserOf(world, alice, [[createAudio(() => backend), {}]]);
  expect([...playing]).toEqual(['yard_music.ogg music']);
  expect(oggSeconds('yard_music.ogg')).toBeGreaterThan(60);
  await alice.moveTo(...(YARD_GATE[0] as [number, number]));
  await alice.waitFor(() => alice.mapId() === 'night-mail:post_road');
  catchUp();
  expect([...playing]).toEqual([]);
});
