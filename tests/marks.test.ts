import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { pictureOf } from '../modules/calls/barks.ts';
import { GateState } from '../modules/roadworks/shared.ts';
import { Lamp } from '../modules/run/shared.ts';

const content = new URL('../content/', import.meta.url);
const pictures = (sheet: string): string[] =>
  Object.keys((JSON.parse(readFileSync(new URL(`sprites/${sheet}.sprite.json`, content), 'utf8')) as { animations: object }).animations);

// The engine shows the first picture of a sheet for a name that is not on it, so a missing one would go unseen.
test('every call, lamp and state of a toll bar has its picture', () => {
  const calls = readdirSync(new URL('calls/', content)).map((file) => pictureOf(`night-mail:${file.replace('.json', '')}`));
  expect(calls).toHaveLength(5);
  expect(pictures('marks')).toEqual(
    expect.arrayContaining([
      ...calls,
      ...Lamp.options.map((lamp) => `lamp_${lamp}`),
      ...GateState.options.map((state) => `bar_${state}`),
      ...['star', 'silver_horn', 'village', 'fork', 'bridge', 'washout', 'coach'],
    ]),
  );
});

test('every mailbag has a picture of its own on both sheets', () => {
  const bags = readdirSync(new URL('items/', content)).map((file) => file.replace(/^bag_|\.json$/g, ''));
  expect(bags).toHaveLength(7);
  for (const sheet of ['bags', 'bag_lying']) expect(pictures(sheet)).toEqual(expect.arrayContaining(bags));
});
