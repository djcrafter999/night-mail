import type { ClientContext, PanelHandle } from '@flagstone-engine/client';
import type { z } from '@flagstone-engine/schema';
import { HELP, HELP_INTRO } from './help_text.ts';
import type { NightCard } from './night_card.ts';
import { ChooseNightIntent, CrewNotice, HelpShown, type Lamp, NIGHT_BOARD_TILES, NightBoardOpened, NightBoardView, type runModule } from './shared.ts';

/** Why a night could not be picked. */
const REFUSED: Readonly<Record<string, string>> = {
  night_locked: 'That night is not open to you yet.',
  not_leader: 'Only the leader picks the night.',
  not_at_board: 'Step up to the board to pick a night.',
};

/** How long a line about the crew stays. */
const NOTICE_MS = 5000;

/** One card on the board, as a player reads it. */
export interface BoardRow {
  readonly id: string;
  readonly name: string;
  readonly text: readonly [string, string];
  readonly open: boolean;
  readonly chosen: boolean;
  readonly lamp: Lamp | undefined;
}

/** The cards on the board, in the order of the nights. */
export function boardRows(cards: ReadonlyMap<string, NightCard>, view: z.output<typeof NightBoardView.schema>): BoardRow[] {
  return [...cards]
    .filter(([, card]) => card.night !== undefined)
    .sort(([, a], [, b]) => (a.night ?? 0) - (b.night ?? 0))
    .map(([id, card]) => ({
      id,
      name: card.name,
      text: card.text,
      open: view.open.includes(id),
      chosen: view.chosen === id,
      lamp: view.lamps[id],
    }));
}

const LAMP_COLORS: Readonly<Record<Lamp, string>> = { tin: '#7d858c', brass: '#a8741a', gold: '#d99a00' };
const PAPER = 'background:#f1ead6;color:#1c1a16;border-radius:3px;padding:6px 10px';
const BUTTON = 'background:#1c1a16;color:#f1ead6;border:0;border-radius:3px;padding:3px 10px;font:inherit;font-weight:600;cursor:pointer';

function element<K extends keyof HTMLElementTagNameMap>(tag: K, css: string, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  el.style.cssText = css;
  el.append(...children);
  return el;
}

function button(label: string, onClick: () => void): HTMLButtonElement {
  const el = element('button', BUTTON, label);
  el.type = 'button';
  el.addEventListener('click', () => {
    // Or the next Space or Enter would press it again.
    el.blur();
    onClick();
  });
  return el;
}

/** The line at the top of the board: who picks, or what a player alone gets (R29). */
export function boardIntro({ leader, alone }: Pick<z.output<typeof NightBoardView.schema>, 'leader' | 'alone'>): string {
  if (alone) return 'On your own, the yard gate takes you on a practice run. For a night on this board, press P and make a crew.';
  return leader === null ? 'Pick the night, then go out by the yard gate.' : `${leader} leads the crew and picks the night.`;
}

/** The night board (R3), the page "How the mail runs", and lines about the crew. */
export function yardPanels(ctx: ClientContext<typeof runModule>): void {
  /** The left tile of the board that is being read. */
  let boardAt: { readonly x: number; readonly y: number } | undefined;
  let refused = '';
  /** The board has just been opened, so the night that is picked is to be in view. */
  let fresh = false;

  const help: PanelHandle = ctx.panel({
    id: 'run:help',
    title: 'How the mail runs',
    position: 'center',
    mount(el) {
      el.append(
        element(
          'div',
          // On a small window the page scrolls, so that its title and its button stay in reach.
          `${PAPER};width:min(640px, 90vw);max-height:calc(100vh - 60px);overflow-y:auto;box-sizing:border-box;font-size:13px;line-height:1.35`,
          element('p', 'margin:0 0 6px', HELP_INTRO),
          ...HELP.map(([heading, text]) => element('p', 'margin:0 0 6px', element('strong', '', `${heading}. `), text)),
          button('Right you are', () => help.close()),
        ),
      );
      return undefined;
    },
  });

  const row = ({ id, name, text, open, chosen, lamp }: BoardRow, leads: boolean, alone: boolean): HTMLElement => {
    const mark = !open
      ? element('span', 'font-weight:600', 'Locked')
      : chosen
        ? element('span', 'font-weight:700;color:#8a1f11', alone ? 'Your pick' : "Tonight's run")
        : leads
          ? button('Pick', () => {
              refused = '';
              void ctx.send(ChooseNightIntent, { card: id }).then((result) => {
                if (!result.ok) refused = REFUSED[result.code] ?? 'The night could not be picked.';
              });
            })
          : '';
    const lampText = lamp === undefined ? 'No lamp yet' : `${lamp[0]?.toUpperCase()}${lamp.slice(1)} lamp`;
    const el = element(
      'div',
      `${PAPER};margin-bottom:6px;border:2px solid ${chosen ? '#8a1f11' : '#f1ead6'};${open ? '' : 'opacity:0.6;'}`,
      element('div', 'display:flex;justify-content:space-between;gap:16px;font-size:15px', element('strong', '', name), mark),
      element('div', 'font-style:italic', text[0]),
      element('div', '', text[1]),
    );
    if (open) {
      // The lamp's colour is on a dot beside its name: as the colour of the words it is too pale to read on paper.
      const dot = lamp && element('span', `display:inline-block;width:9px;height:9px;margin-right:5px;border-radius:50%;border:1px solid #1c1a16;background:${LAMP_COLORS[lamp]}`);
      el.append(element('div', `margin-top:2px;font-weight:600;${lamp ? '' : 'color:#6b6555'}`, ...(dot ? [dot] : []), lampText));
    }
    return el;
  };

  const board: PanelHandle = ctx.panel({
    id: 'run:nightBoard',
    title: 'The night board',
    position: 'center',
    mount(el) {
      const list = element('div', 'width:min(400px, 90vw);font-size:13px');
      // Six nights are higher than a small window, so the cards scroll between the line above them and the button below.
      const cards = element('div', 'max-height:calc(100vh - 150px);overflow-y:auto;margin-bottom:6px');
      el.append(list);
      const helpButton = button('How the mail runs', () => {
        board.close();
        help.open();
      });
      // On the window's own dark ground, not on paper.
      helpButton.style.background = '#f1ead6';
      helpButton.style.color = '#1c1a16';
      let drawn = '';
      ctx.onFrame(() => {
        if (boardAt === undefined) return;
        const self = ctx.self();
        const me = self === null ? undefined : ctx.entity(self);
        const at = me?.position;
        // Someone who walks off has done reading.
        const near = at && Math.abs(at.y - boardAt.y) <= 1 && at.x >= boardAt.x - 1 && at.x <= boardAt.x + NIGHT_BOARD_TILES;
        if (!near) {
          boardAt = undefined;
          board.close();
          return;
        }
        const view = me?.get(NightBoardView);
        const key = JSON.stringify([view, refused]);
        if (view === undefined || (key === drawn && !fresh)) return;
        drawn = key;
        const scrolled = cards.scrollTop;
        const rows = boardRows(ctx.content('night_cards'), view);
        cards.replaceChildren(...rows.map((r) => row(r, view.leader === null, view.alone)));
        list.replaceChildren(
          element('p', 'margin:0 0 6px', boardIntro(view)),
          cards,
          ...(refused === '' ? [] : [element('p', 'margin:0 0 6px;color:#ff9a8a', refused)]),
          helpButton,
        );
        cards.scrollTop = scrolled;
        if (fresh) cards.children[rows.findIndex(({ chosen }) => chosen)]?.scrollIntoView({ block: 'nearest' });
        fresh = false;
      });
      return undefined;
    },
  });

  // In the corner of the party window, where whoever invited someone is looking.
  ctx.panel({
    id: 'run:crewNotice',
    title: 'Your crew',
    hud: true,
    position: 'top-left',
    mount(el) {
      el.style.cssText = `${PAPER};font-size:14px;font-weight:600`;
      el.hidden = true;
      let untilMs = 0;
      ctx.on(CrewNotice, ({ text }) => {
        el.textContent = text;
        el.hidden = false;
        untilMs = ctx.clock() + NOTICE_MS;
      });
      ctx.onFrame(() => {
        if (!el.hidden && ctx.clock() >= untilMs) el.hidden = true;
      });
      return undefined;
    },
  });

  ctx.on(HelpShown, () => help.open());
  ctx.on(NightBoardOpened, ({ at }) => {
    boardAt = at;
    refused = '';
    fresh = true;
    help.close();
    board.open();
  });
  // Neither belongs to the next map. The page for a new character is sent after the map is entered.
  ctx.onMapEnter(() => {
    boardAt = undefined;
    board.close();
    help.close();
  });
}
