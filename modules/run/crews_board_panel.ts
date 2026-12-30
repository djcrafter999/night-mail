import type { ClientContext, PanelHandle } from '@flagstone-engine/client';
import type { z } from '@flagstone-engine/schema';
import type { FloorPoint } from '@flagstone-engine/sim';
import type { NightCard } from './night_card.ts';
import { button, COLUMN, element, PAPER } from './paper.ts';
import { CREWS_BOARD_TILES, type CrewClass, CrewsBoardOpened, isBeside, NightBoardView, type runModule } from './shared.ts';

type Nights = z.output<typeof CrewsBoardOpened.schema>['nights'];
type Run = Nights[string][CrewClass][number];

const CLASSES: readonly (readonly [size: CrewClass, heading: string])[] = [
  ['small', 'Crews of 2 or 3'],
  ['large', 'Crews of 4 or 5'],
];
const HORN_MEANS = 'Gold lamps on all five nights, every one of them';

/** The nights of the board in order, by card ID and name. */
export function boardNights(cards: ReadonlyMap<string, NightCard>, nights: Nights): (readonly [id: string, name: string])[] {
  return [...cards]
    .filter(([id]) => nights[id] !== undefined)
    .sort(([, a], [, b]) => (a.night ?? 0) - (b.night ?? 0))
    .map(([id, { name }]) => [id, name] as const);
}

/** The silver horn: a straight coach horn, mouthpiece on the left. */
function silverHorn(): SVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 26 10');
  svg.setAttribute('width', '26');
  svg.setAttribute('height', '10');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Silver horn');
  svg.style.cssText = 'margin-left:6px;vertical-align:middle';
  const title = document.createElementNS(svg.namespaceURI, 'title');
  title.textContent = HORN_MEANS;
  const horn = document.createElementNS(svg.namespaceURI, 'path');
  horn.setAttribute('d', 'M1 3h2v1h13q5 0 8-3h1v8h-1q-3-3-8-3H3v1H1z');
  horn.setAttribute('fill', '#c3cad3');
  horn.setAttribute('stroke', '#4e565f');
  svg.append(title, horn);
  return svg;
}

function column(heading: string, runs: readonly Run[]): HTMLElement {
  const rows = runs.map(({ score, crew, horn }, i) =>
    element(
      'div',
      'display:flex;gap:8px;padding:2px 0;border-top:1px solid #d5cbb0',
      element('span', 'width:18px;text-align:right;color:#6b6555', `${i + 1}`),
      element('strong', 'width:28px;text-align:right', `${score}`),
      element('span', 'flex:1;min-width:0;overflow-wrap:anywhere', crew.join(', '), ...(horn ? [silverHorn()] : [])),
    ),
  );
  return element(
    'div',
    `${PAPER};flex:1;min-width:0;box-sizing:border-box`,
    element('div', 'font-weight:700;margin-bottom:4px', heading),
    ...(rows.length > 0 ? rows : [element('div', 'font-style:italic', 'Nobody yet.')]),
  );
}

/** What the board shows for one night: a button for each night, and the best runs of both classes. */
export function crewsBoardPage(names: ReturnType<typeof boardNights>, nights: Nights, night: string, turnTo: (night: string) => void): HTMLElement {
  const tabs = names.map(([id, name]) => {
    const tab = button(name, () => turnTo(id));
    // On the window's own dark ground, not on paper.
    if (id !== night) tab.style.cssText += ';background:#f1ead6;color:#1c1a16';
    else tab.style.cssText += ';background:#8a1f11';
    tab.setAttribute('aria-pressed', `${id === night}`);
    return tab;
  });
  const board = nights[night];
  const anyHorn = CLASSES.some(([size]) => board?.[size].some(({ horn }) => horn));
  // Ten crews of five are higher than a small window, so the rows scroll below the nights.
  return element(
    'div',
    `${COLUMN};width:min(640px, 90vw);font-size:13px`,
    element('div', 'display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px', ...tabs),
    element('div', 'display:flex;gap:6px;align-items:flex-start;min-height:0;overflow-y:auto', ...CLASSES.map(([size, heading]) => column(heading, board?.[size] ?? []))),
    ...(anyHorn ? [element('div', 'margin-top:6px', silverHorn(), ` ${HORN_MEANS}`)] : []),
  );
}

/** The best-crews board in the yard (R26). */
export function crewsBoardPanel(ctx: ClientContext<typeof runModule>): void {
  /** The left tile of the board that is being read. */
  let boardAt: FloorPoint | undefined;
  const me = () => {
    const self = ctx.self();
    return self === null ? undefined : ctx.entity(self);
  };
  const board: PanelHandle = ctx.panel({
    id: 'run:crewsBoard',
    title: 'The best crews',
    position: 'center',
    mount(el) {
      el.style.cssText = COLUMN;
      ctx.onFrame(() => {
        // Someone who walks off has done reading.
        if (boardAt === undefined || isBeside(me()?.position, boardAt, CREWS_BOARD_TILES)) return;
        boardAt = undefined;
        board.close();
      });
      return undefined;
    },
  });
  ctx.on(CrewsBoardOpened, ({ at, nights }) => {
    boardAt = at;
    const names = boardNights(ctx.content('night_cards'), nights);
    const turnTo = (night: string): void => board.element.replaceChildren(crewsBoardPage(names, nights, night, turnTo));
    // The night the crew runs next is the one they care about.
    const chosen = me()?.get(NightBoardView)?.chosen;
    turnTo(names.find(([id]) => id === chosen)?.[0] ?? names[0]?.[0] ?? '');
    board.open();
  });
  ctx.onMapEnter(() => {
    boardAt = undefined;
    board.close();
  });
}
