/**
 * How the windows look: painted signboards, and paper for what is printed. The words on them keep the page's own plain
 * lettering, and only the headings are in a slab, because small print has to be read in a hurry.
 */
const SLAB = 'Rockwell, "Rockwell Nova", "Roboto Slab", Georgia, "Liberation Serif", serif';
const INK = '#1c1a16';
const PAPER = '#f1ead6';

/** The boards and sheets, by panel: the ground, and what is painted or printed on it. Any other window is the plain board. */
export const BOARDS = {
  'run:nightBoard': { ground: '#1d2b4f', rule: '#d9b661', lettering: '#f7e3a6' },
  'run:crewsBoard': { ground: '#1d4433', rule: '#d9b661', lettering: '#f7e3a6' },
  'run:noticeWall': { ground: '#5a3d25', rule: '#3a2616', lettering: '#f7ead0' },
} as const;
/** Words on a board outside its heading. */
export const CHALK = '#f6f0df';
const SHEETS = ['run:help', 'run:result'] as const;
const window = (id: string): string => `.tw-panels .tw-window[data-panel="${id}"]`;

// ENGINE-GAP: https://github.com/djcrafter999/night-mail/issues/171. A game cannot give its windows a theme, so this
// dresses them by the engine's own class names. Remove when it can.
const WINDOWS = `
.tw-panels .tw-window {
  --ground:#2b2a33;--rule:#8f8468;--lettering:#f3ead2;
  background:var(--ground);color:${CHALK};border:3px solid #38241a;border-radius:2px;
  box-shadow:inset 0 0 0 1px var(--rule),0 3px 10px rgba(0,0,0,.5);
}
.tw-panels .tw-window-title {
  background:none;color:var(--lettering);border-radius:0;border-bottom:1px solid var(--rule);margin:0 5px;padding:4px 3px 3px;
  font:700 15px/1.2 ${SLAB};letter-spacing:.06em;text-transform:uppercase;
}
.tw-panels .tw-window-title span { flex:1;text-align:center;padding-left:20px; }
.tw-panels .tw-window-title button { color:inherit;min-width:20px;font-size:15px; }
.tw-panels .tw-window button:focus-visible { outline:2px solid var(--rule);outline-offset:1px; }
${Object.entries(BOARDS).map(([id, { ground, rule, lettering }]) => `${window(id)} { --ground:${ground};--rule:${rule};--lettering:${lettering}; }`).join('\n')}
${window('run:noticeWall')} .tw-window-body { background:repeating-linear-gradient(#0000 0 21px,#0004 21px 22px); }
${SHEETS.map(window).join()} { --ground:${PAPER};--rule:${INK};--lettering:${INK};color:${INK};border:1px solid ${INK};box-shadow:inset 0 0 0 3px ${PAPER},inset 0 0 0 4px ${INK},0 3px 10px rgba(0,0,0,.5); }
${SHEETS.map((id) => `${window(id)} .tw-window-title`).join()} { border-bottom:3px double ${INK};margin:4px 9px 0; }
${window('run:result')} { min-width:min(330px,90vw); }
${window('run:result')} .tw-window-body { padding:8px 14px 12px; }
`;

const PIECES = `
.night-mail-bill { position:relative;box-shadow:inset 0 0 0 2px ${PAPER},inset 0 0 0 3px #b3a67f,0 2px 3px rgba(0,0,0,.45); }
.night-mail-bill::before {
  --nail:radial-gradient(circle at 2px 2px,#f3dc94,#8a6420 2.6px,#0000 3px);
  content:"";position:absolute;inset:1px 1px auto;height:6px;pointer-events:none;background:var(--nail) 0 0/6px 6px no-repeat,var(--nail) 100% 0/6px 6px no-repeat;
}
.night-mail-bill strong, .night-mail-heading { font-family:${SLAB}; }
.night-mail-stamps { flex:1 0 78px;display:flex;flex-wrap:wrap;gap:2px;align-self:center; }
span:has(+ .night-mail-stamps) { flex:0 0 104px;white-space:nowrap; }
.night-mail-stamps + span { white-space:nowrap; }
.night-mail-stamps i { box-sizing:border-box;width:14px;height:14px;border:2px solid;border-radius:7px;background:radial-gradient(circle,currentcolor 2px,#0000 2.6px); }
.night-mail-stamps i.lost { border-radius:2px;background:linear-gradient(45deg,#0000 42%,currentcolor 42% 58%,#0000 58%); }
${window('run:noticeWall')} .night-mail-bill > div:first-child { font-family:${SLAB}; }
[data-panel="run:start"], [data-panel="run:crewNotice"] { box-shadow:0 0 0 1px ${INK}; }
`;

/** Puts the theme on the page, once. A headless client, as in the tests, has no page. */
export function dressPanels(): void {
  if (typeof document === 'undefined') return;
  const id = 'night-mail-theme';
  if (document.getElementById(id) !== null) return;
  const style = document.createElement('style');
  style.id = id;
  style.textContent = WINDOWS + PIECES;
  document.head.append(style);
}

/** Makes a sheet of paper a handbill: a printed border, and the nails it hangs by. */
export function handbill<T extends HTMLElement>(sheet: T): T {
  sheet.classList.add('night-mail-bill');
  return sheet;
}

/** The stamps on the way-bill, by the label of their row: a red one for a bag aboard, a blue one for a delivery, a struck box for a loss. */
export const STAMPS: Readonly<Record<string, readonly [name: string, color: string]>> = {
  'Bags aboard': ['aboard', '#8a1f11'],
  'Bags delivered': ['delivered', '#27406e'],
  'Bags lost': ['lost', INK],
};

/** A stamp for each bag of a row of the way-bill. The number beside them says the same. */
export function stamps(label: string, count: number): HTMLElement | undefined {
  const [name, color] = STAMPS[label] ?? [];
  if (name === undefined || color === undefined || count === 0) return undefined;
  const row = document.createElement('span');
  row.className = 'night-mail-stamps';
  row.style.color = color;
  row.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < count; i++) {
    const stamp = document.createElement('i');
    stamp.className = name;
    row.append(stamp);
  }
  return row;
}
