import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium } from 'playwright';
import type { Point } from '../../map-scripts/post_road.ts';
import { YARD_GATE } from '../../map-scripts/yard.ts';
import { followTheGuide } from '../newcomer.ts';

/**
 * The first evening of somebody who has never seen the game, in a real browser: from the login page, with a new
 * account and a new character, through the yard and a whole practice run, to the yard again. They read the page
 * at a reader's pace and then do only what the line at the top left says. It takes about 18 minutes, and fails if the
 * coach has not set off 10 minutes after the login page, or if a bag is missing at the end:
 *   PLAYWRIGHT_EXECUTABLE_PATH=/opt/pw-browsers/chromium node tests/captures/first-login.ts [folder for the pictures]
 * It saves stills and `times.json`, and a picture each second in `film/`. `flagstone capture` cannot do this: its player is logged in already.
 */
const out = process.argv[2] ?? 'data/captures/first-login';
const PORT = Number(process.env['PORT'] ?? 3127);
const NAME = 'Newcomer';
/** Words a minute, for someone who reads with care. */
const READING = 200;
const SIZE = { width: 1280, height: 720 };
/** A tile on the page at that size, where the view is centred on the player. */
const TILE = 32;

mkdirSync(`${out}/film`, { recursive: true });
const game = fileURLToPath(new URL('../..', import.meta.url));
const server = spawn('npx', ['flagstone', 'dev', '--port', String(PORT), '--db', ':memory:', '--no-watch'], { cwd: game, detached: true, stdio: 'ignore' });
const url = `http://127.0.0.1:${PORT}/`;
let browser: Browser | undefined;
let filming: NodeJS.Timeout | undefined;
try {
  for (let tries = 0; !(await fetch(url).then((r) => r.ok, () => false)); tries++) {
    if (tries > 120) throw new Error('The server did not start.');
    await new Promise((done) => setTimeout(done, 500));
  }
  const path = process.env['PLAYWRIGHT_EXECUTABLE_PATH'];
  browser = await chromium.launch(path ? { executablePath: path } : {});
  const page = await browser.newPage({ viewport: SIZE });
  await page.goto(url);
  await page.waitForSelector('[name=username]');

  const began = Date.now();
  const times: { readonly at: string; readonly what: string }[] = [];
  const clock = (): string => {
    const s = Math.round((Date.now() - began) / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };
  const note = (what: string): void => {
    times.push({ at: clock(), what });
    console.log(clock(), what);
  };
  let pictures = 0;
  const still = async (name: string): Promise<void> => void (await page.screenshot({ path: `${out}/${name}.png` }));
  let busy = false;
  filming = setInterval(() => {
    if (busy) return;
    busy = true;
    page
      .screenshot({ path: `${out}/film/${String(pictures++).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 70 })
      .catch(() => undefined)
      .finally(() => (busy = false));
  }, 1000);

  const at = async (): Promise<Point> => ((await page.getAttribute('#app', 'data-self')) ?? '0,0').split(',').map(Number) as unknown as Point;
  const panel = (id: string) => page.locator(`[data-panel="${id}"]`);
  const line = async (): Promise<string> => ((await panel('calls:guide').isVisible()) ? await panel('calls:guide').innerText() : '').trim();

  note('login page');
  await still('1-login');
  await page.getByText('New here?').click();
  await page.locator('[name=username]').pressSequentially('newcomer', { delay: 150 });
  await page.locator('[name=password]').pressSequentially('a-long-password', { delay: 150 });
  await page.click('button[type=submit]');
  await page.locator('[name=character]').pressSequentially(NAME, { delay: 150 });
  await still('2-character');
  await page.getByRole('button', { name: 'Create' }).click();
  await page.getByRole('button', { name: 'Play' }).click();
  await panel('run:help').waitFor({ state: 'visible' });
  note('in the yard, with the page open');
  await page.waitForTimeout(1200);
  await still('3-help');
  const words = (await panel('run:help').innerText()).split(/\s+/).length;
  await page.waitForTimeout((words / READING) * 60_000);
  await page.getByText('Right you are').click();
  note(`the page read, ${words} words`);
  await page.waitForTimeout(1000);
  await still('4-yard');

  /** Clicks the farthest of the tiles in view, again and again, until the player stands still on the last. */
  const walk = async (tiles: readonly Point[], there = async (): Promise<boolean> => false): Promise<void> => {
    const goal = tiles.at(-1) as Point;
    let [next, clicked] = [0, -1];
    let moved = { at: '', since: Date.now() };
    for (;;) {
      if (await there()) return;
      const [x, y] = await at();
      if (x === goal[0] && y === goal[1]) {
        await page.waitForTimeout(400);
        if ((await at()).join() === goal.join()) return;
        clicked = -1;
        continue;
      }
      if (moved.at !== `${x},${y}`) moved = { at: `${x},${y}`, since: Date.now() };
      const stuck = Date.now() - moved.since;
      if (stuck > 15_000) throw new Error(`Stood still at ${x},${y} on the way to ${goal}: ${await line()}`);
      const inView = ([tx, ty]: Point): boolean => Math.abs(tx - x) <= 14 && Math.abs(ty - y) <= 7;
      while (next < tiles.length - 1 && inView(tiles[next + 1] as Point)) next++;
      if (next !== clicked || stuck > 1000) {
        const [tx, ty] = tiles[next] as Point;
        await page.mouse.click(SIZE.width / 2 + (tx - x) * TILE, SIZE.height / 2 + (ty - y) * TILE);
        clicked = next;
      }
      await page.waitForTimeout(50);
    }
  };

  if (!(await line()).includes('yard gate')) throw new Error(`The yard's line says: ${await line()}`);
  await walk([YARD_GATE[1] as Point], async () => (await line()).includes('Hartle Bar'));
  note('on the road');
  await page.waitForTimeout(700);
  await still('5-road');
  const count = panel('run:start');
  const leaves = count.waitFor({ state: 'hidden', timeout: 60_000 }).then(() => {
    note('the coach sets off');
    if (Date.now() - began > 600_000) throw new Error('The coach set off more than 10 minutes after the login page.');
  });

  const told = new Set<string>();
  await followTheGuide({
    line: async () => {
      const text = await line();
      if (text !== '' && !told.has(text)) {
        told.add(text);
        note(text);
        await still(`step-${String(told.size).padStart(2, '0')}`);
      }
      return text;
    },
    at,
    walk,
    act: () => page.keyboard.press('KeyE'),
    wait: () => page.waitForTimeout(150),
    // Nobody tells the page where the coach is, so the key is pressed until it does something, as people do.
    coachBeside: async () => true,
  });
  await leaves;
  await panel('run:result').waitFor({ state: 'visible', timeout: 5000 });
  await page.waitForTimeout(1000);
  note('the way-bill');
  await still('6-way-bill');
  const bill = await panel('run:result').innerText();
  await page.waitForFunction(() => document.querySelector('[data-panel="calls:guide"]')?.textContent?.includes('make a crew'), undefined, { timeout: 40_000 });
  await page.waitForTimeout(1500);
  note('back in the yard');
  await still('7-yard-again');
  writeFileSync(`${out}/times.json`, JSON.stringify({ times, bill }, null, 2));
  if (!bill.includes('170 of 170')) throw new Error(`The way-bill reads: ${bill}`);
} finally {
  clearInterval(filming);
  await browser?.close();
  if (server.pid !== undefined) process.kill(-server.pid);
}
