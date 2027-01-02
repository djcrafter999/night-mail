import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const game = new URL('../', import.meta.url);
const read = (path: string): string => readFileSync(new URL(path, game), 'utf8');

/** `file issue` for each stand-in marked in the code. A mark without a link to an issue here has no number. */
function marked(): string[] {
  const files = ['modules/', 'scripts/', 'map-scripts/'].flatMap((folder) =>
    readdirSync(new URL(folder, game), { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.ts'))
      .map((file) => `${folder}${file.replaceAll('\\', '/')}`),
  );
  return ['flagstone.config.ts', ...files].flatMap((file) =>
    [...read(file).matchAll(/ENGINE-GAP(?:: https:\/\/github\.com\/djcrafter999\/night-mail\/issues\/(\d+))?/g)].map(
      ([, issue]) => `${file} ${issue ?? 'without an issue'}`,
    ),
  );
}

test('docs/engine-notes.md lists every stand-in marked in the code, and no other', () => {
  const table = read('docs/engine-notes.md').split('### Stand-ins in the code')[1]?.split('\n### ')[0] ?? '';
  const listed = [...table.matchAll(/^\| (\d+) \|[^|]*\| `([^`]+)` \|/gm)].map(([, issue, file]) => `${file} ${issue}`);
  expect(listed.sort()).toEqual(marked().sort());
});
