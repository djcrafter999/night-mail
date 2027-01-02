import type { z } from '@flagstone-engine/schema';
import { MARK } from '../shared/marks.ts';
import { besidePicture, pictureOf } from './barks.ts';
import type { StripCrew, StripRoad } from './shared.ts';

type Road = z.output<typeof StripRoad.schema>;
type Dot = z.output<typeof StripCrew.schema>['dots'][number];

/** A call on the strip (R25), for 6 seconds. */
export interface StripCall {
  /** The caller. */
  readonly entity: number;
  readonly text: string;
  /** The call's ID. */
  readonly call: string;
  readonly roadTile: number;
  readonly otherWay: boolean;
  /** Whether it is wherever the caller is. */
  readonly follows: boolean;
}

/** What a player's route strip shows. */
export interface RouteStrip extends Road {
  /** `label` is what stands on the dot. No two of a crew have the same. */
  readonly crew: readonly (Dot & { readonly self: boolean; readonly label: string })[];
  readonly calls: readonly StripCall[];
}

/** A colour for each seat, told apart on the pale strip. Crews are 5 at most. */
export const SEAT_COLORS = ['#1f5fbf', '#b3361f', '#1d7a4a', '#7a3a9c', '#8a5a00'] as const;

/** The height of a dot, and its width with one letter and with two, in pixels. */
const DOT = 17;
const WIDE_DOT = 25;
/** How far a bag reaches out from the right of its dot. */
const BAG_REACH = 13;
const widthOf = ({ label }: { readonly label: string }): number => (label.length > 1 ? WIDE_DOT : DOT);

const INK = '#1c1a16';
const PAPER = '#f1ead6';
const CLOSED = '#b3261e';
// The names of the bars are written in these too, so each has a contrast of at least 4.5 to 1 on the paper.
const WAKING = '#955200';
const OPEN = '#1a7044';

/** The strip's rows, from its top, in pixels: village names, the line and the other way at a fork, bar names. */
const HEIGHT = 50;
/** Where the strip ends, from the top of the view, with a little room under it. */
export const STRIP_BOTTOM = 60;
const LINE_Y = 25;
const OTHER_WAY_Y = 34;
/** From the ends of the strip to the ends of the road. */
const MARGIN = 14;
/** From this width there is room for the names at 12 px. On a narrower strip they are 10 px, or they would run into each other. */
const WIDE = 750;
/** The calls hang under the strip, in rows of this height. The first is clear of the docks at the top. */
const CALL_ROW = 20;

/** The room a dot takes to the left and right of its middle, in pixels. */
interface Room {
  readonly left: number;
  readonly right: number;
}

/**
 * Spreads dots that would lie on each other along the strip, side by side
 * about the middle of where they are, and all between `min` and `max`. `room`
 * is what each takes, or a width that all have. Returns the middles, in the
 * order the dots were given.
 */
export function spread(at: readonly number[], room: number | readonly Room[], min = -Infinity, max = Infinity): number[] {
  const roomOf = (i: number): Room => (typeof room === 'number' ? { left: room / 2, right: room / 2 } : (room[i] as Room));
  /** Dots side by side: where the first begins and the last ends, and the middle of each from there. */
  const sideBySide = (members: readonly number[]) => {
    let width = 0;
    const middles = members.map((m) => {
      const { left, right } = roomOf(m);
      width += left + right;
      return width - right;
    });
    const wanted = members.reduce((sum, m, n) => sum + (at[m] as number) - (middles[n] as number), 0) / members.length;
    const start = Math.max(min, Math.min(max - width, wanted));
    return { members, middles, start, end: start + width };
  };
  const groups: ReturnType<typeof sideBySide>[] = [];
  for (const i of at.map((_, i) => i).sort((a, b) => (at[a] as number) - (at[b] as number) || a - b)) {
    let group = sideBySide([i]);
    // Joining two groups can push the result into the one before.
    for (let last = groups.at(-1); last !== undefined && group.start < last.end; last = groups.at(-1)) {
      group = sideBySide([...last.members, ...group.members]);
      groups.pop();
    }
    groups.push(group);
  }
  const out = [...at];
  for (const { members, middles, start } of groups) members.forEach((m, n) => (out[m] = start + (middles[n] as number)));
  return out;
}

/** A row for each label, 0 the highest, so that no two in a row overlap. Those given first get the higher rows. */
export function rowsOf(labels: readonly { readonly left: number; readonly width: number }[], gap: number): number[] {
  const rows: { left: number; width: number }[][] = [];
  return labels.map((label) => {
    const free = rows.findIndex((row) => row.every((l) => label.left >= l.left + l.width + gap || l.left >= label.left + label.width + gap));
    const row = free < 0 ? rows.length : free;
    (rows[row] ??= []).push(label);
    return row;
  });
}

function piece(css: string, text = ''): HTMLElement {
  const el = document.createElement('div');
  el.style.cssText = `position:absolute;${css}`;
  el.textContent = text;
  return el;
}
/** A label whose middle is at `x`. */
const label = (x: number, top: number, text: string, size: number, css = ''): HTMLElement =>
  piece(`left:${x}px;top:${top}px;transform:translateX(-50%);white-space:nowrap;font-size:${size}px;line-height:12px;font-weight:600;${css}`, text);

/** Makes a picture for the strip. */
type Draw = (name: string) => HTMLElement;

/** A picture with its middle at `x` and `y`. */
function put(picture: HTMLElement, x: number, y: number): HTMLElement {
  picture.style.position = 'absolute';
  picture.style.left = `${x - MARK / 2}px`;
  picture.style.top = `${y - MARK / 2}px`;
  return picture;
}

/** The marks that lie still: the line, villages, forks, bridges, washouts and toll bars. `x` turns a road tile into pixels, and `mark` gives the picture of a thing by the thing's own name and the picture's. */
function drawRoad({ length, bars, villages, forks, bridges, washouts }: Road, x: (roadTile: number) => number, nameSize: number, mark: (of: string, name: string) => HTMLElement): HTMLElement[] {
  const line = `background:${INK};height:3px`;
  return [
    piece(`left:${x(0)}px;width:${x(length) - x(0)}px;top:${LINE_Y - 1}px;${line}`),
    ...forks.flatMap(({ name, from, to }) => {
      const loop = piece(
        `left:${x(from)}px;width:${x(to) - x(from)}px;top:${LINE_Y}px;height:${OTHER_WAY_Y - LINE_Y}px;box-sizing:border-box;` +
          `border:solid ${INK};border-width:0 2px 2px;border-radius:0 0 6px 6px`,
      );
      loop.dataset['fork'] = name;
      return [loop, put(mark(name, 'fork'), x(from), LINE_Y)];
    }),
    ...bridges.map(({ name, roadTile, otherWay }) => {
      const bridge = put(mark(name, 'bridge'), x(roadTile), otherWay ? OTHER_WAY_Y : LINE_Y);
      bridge.dataset['bridge'] = name;
      return bridge;
    }),
    ...washouts.map(({ name, roadTile, otherWay }) => {
      const washout = put(mark(name, 'washout'), x(roadTile), otherWay ? OTHER_WAY_Y : LINE_Y);
      washout.dataset['washout'] = name;
      return washout;
    }),
    ...villages.flatMap(({ name, near, far }) => {
      const limits = piece(`left:${x(near)}px;width:${Math.max(4, x(far) - x(near))}px;top:${LINE_Y - 4}px;height:9px;background:${INK};border-radius:2px`);
      limits.dataset['village'] = name;
      const middle = (x(near) + x(far)) / 2;
      return [limits, put(mark(name, 'village'), Math.round(middle), LINE_Y), label(middle, 3, name, nameSize)];
    }),
    ...bars.flatMap(({ name, roadTile, state }) => {
      const color = state === 'open' ? OPEN : state === 'waking' ? WAKING : CLOSED;
      const bar = put(mark(name, `bar_${state}`), x(roadTile), LINE_Y);
      bar.dataset['bar'] = name;
      bar.dataset['state'] = state;
      return [bar, label(x(roadTile), 37, name, nameSize, `color:${color}`)];
    }),
  ];
}

/** The coach's lamp, where it was at the last horn call, with its glow. */
function drawCoach(at: number, otherWay: boolean, x: (roadTile: number) => number, lamp: HTMLElement): HTMLElement {
  const glow = piece(
    `left:${x(at) - 6}px;top:${(otherWay ? OTHER_WAY_Y : LINE_Y) - 6}px;width:12px;height:12px;border-radius:50%;box-shadow:0 0 7px 6px rgba(255,176,0,.75)`,
  );
  glow.append(put(lamp, 6, 6));
  glow.dataset['coach'] = `${at}`;
  if (otherWay) glow.dataset['otherWay'] = 'true';
  return glow;
}

/** The bag on the shoulder of a dot. */
function hangBag(sack: HTMLElement, bag: string): HTMLElement {
  sack.style.position = 'absolute';
  sack.style.right = `${-1 - BAG_REACH}px`;
  sack.style.top = '3px';
  sack.dataset['bag'] = bag;
  return sack;
}

function drawDot({ name, seat, self }: RouteStrip['crew'][number]): HTMLElement {
  const dot = piece(
    `height:${DOT}px;box-sizing:border-box;border-radius:${DOT / 2}px;background:${SEAT_COLORS[seat % SEAT_COLORS.length]};color:#fff;` +
      `border:1px solid ${PAPER};box-shadow:0 0 0 ${self ? 2 : 1}px ${INK};text-align:center;font-size:12px;line-height:${DOT - 2}px;font-weight:700;` +
      'transition:left .5s linear,top .2s linear',
  );
  // The label, which changes when somebody with the same initial comes or goes.
  dot.append(document.createElement('span'));
  dot.dataset['crew'] = name;
  return dot;
}

/** The route strip on the page. */
export class StripPanel {
  readonly element = document.createElement('div');
  private readonly still = piece('inset:0');
  private readonly dots = new Map<number, HTMLElement>();
  private readonly bags = new Map<number, { readonly bag: string; readonly sack: HTMLElement }>();
  private readonly calls = piece('inset:0');
  /** The pictures drawn so far. A new one is blank until its sheet has loaded, so each is kept for the next time. */
  private readonly pictures = new Map<string, HTMLElement>();
  private readonly mark: Draw;
  private readonly bag: Draw;
  private drawn = '';

  /** `mark` makes a picture of `night-mail:marks`, and `bag` one of a bag. */
  constructor(mark: Draw, bag: Draw) {
    this.mark = mark;
    this.bag = bag;
    this.element.className = 'night-mail-strip';
    this.element.hidden = true;
    this.element.style.cssText =
      `position:absolute;left:8px;right:8px;top:6px;height:${HEIGHT}px;background:${PAPER};color:${INK};border-radius:3px;` +
      `box-shadow:0 0 0 1px ${INK};pointer-events:none`;
    // ENGINE-GAP: https://github.com/djcrafter999/night-mail/issues/124. A panel can only be docked in a corner or in
    // the middle, and no wider than 45% of the view. So the strip is put beside the docks, and those at the top are
    // moved down clear of it, and so are the engine's window buttons on a touch screen. By a margin, because the engine
    // sets `top` itself. Remove when a module can ask for a panel along an edge.
    const style = document.createElement('style');
    style.textContent = `.night-mail-strip[hidden]{display:none}
      .tw-panels:has(>.night-mail-strip:not([hidden])) :is(.tw-dock-top-left,.tw-dock-top-right,.tw-window-buttons){margin-top:${HEIGHT + 6 + CALL_ROW}px}`;
    this.element.append(style, this.still, this.calls);
  }

  /** The one picture of this name that belongs to a place on the road or to a caller. */
  private picture(of: string, name: string): HTMLElement {
    const key = `${of}/${name}`;
    const picture = this.pictures.get(key) ?? this.mark(name);
    this.pictures.set(key, picture);
    return picture;
  }

  /** Shows a strip, or hides it without one. */
  show(strip: RouteStrip | undefined): void {
    this.element.hidden = strip === undefined;
    if (strip === undefined) return;
    const width = this.element.clientWidth;
    const { crew, calls, ...road } = strip;
    const x = (roadTile: number): number => Math.round(MARGIN + (roadTile / road.length) * (width - 2 * MARGIN));
    const key = JSON.stringify([width, strip]);
    if (key === this.drawn) return;
    this.drawn = key;
    this.still.replaceChildren(
      ...drawRoad(road, x, width < WIDE ? 10 : 12, (of, name) => this.picture(of, name)),
      ...(road.coach === null ? [] : [drawCoach(road.coach, road.coachOtherWay, x, this.picture('coach', 'coach'))]),
    );

    for (const [entity, dot] of this.dots)
      if (!crew.some((c) => c.entity === entity)) {
        dot.remove();
        this.dots.delete(entity);
        this.bags.delete(entity);
      }
    const room = crew.map((c) => ({ left: widthOf(c) / 2, right: widthOf(c) / 2 + (c.bag === null ? 0 : BAG_REACH) }));
    const middles = spread(crew.map((c) => x(c.roadTile)), room, 0, width);
    crew.forEach((member, i) => {
      let dot = this.dots.get(member.entity);
      if (dot === undefined) {
        dot = drawDot(member);
        this.dots.set(member.entity, dot);
        this.element.append(dot);
      }
      if (dot.dataset['label'] !== member.label) {
        (dot.firstElementChild as HTMLElement).textContent = member.label;
        dot.dataset['label'] = member.label;
        dot.style.width = `${widthOf(member)}px`;
      }
      const carried = this.bags.get(member.entity);
      if ((carried?.bag ?? null) !== member.bag) {
        carried?.sack.remove();
        this.bags.delete(member.entity);
        if (member.bag !== null) {
          const sack = hangBag(this.bag(member.bag), member.bag);
          dot.append(sack);
          this.bags.set(member.entity, { bag: member.bag, sack });
        }
      }
      dot.style.left = `${Math.round((middles[i] as number) - widthOf(member) / 2)}px`;
      dot.style.top = `${(member.otherWay ? OTHER_WAY_Y : LINE_Y) - Math.floor(DOT / 2)}px`;
      // The player is in front of the rest.
      dot.style.zIndex = member.self ? '2' : '1';
    });
    this.drawCalls(calls, crew, x, width);
  }

  /** Each call in its caller's colour, on a stem from its place on the line. */
  private drawCalls(calls: RouteStrip['calls'], crew: RouteStrip['crew'], x: (roadTile: number) => number, width: number): void {
    this.calls.replaceChildren();
    const labels = calls.map(({ entity, text, call }) => {
      const seat = crew.find((c) => c.entity === entity)?.seat ?? 0;
      const el = piece(
        `background:${SEAT_COLORS[seat % SEAT_COLORS.length]};color:#fff;font-size:12px;line-height:16px;font-weight:700;padding:0 7px 0 4px;border-radius:3px;` +
          `display:flex;gap:4px;white-space:nowrap;box-shadow:0 0 0 1px ${PAPER}`,
      );
      el.append(this.picture(`${entity}`, pictureOf(call)), besidePicture(text));
      el.dataset['call'] = text;
      this.calls.append(el);
      return el;
    });
    const places = calls.map(({ roadTile }, i) => {
      const own = (labels[i] as HTMLElement).offsetWidth;
      return { left: Math.max(0, Math.min(width - own, x(roadTile) - own / 2)), width: own };
    });
    const rows = rowsOf(places, 4);
    labels.forEach((el, i) => {
      const { roadTile, otherWay } = calls[i] as StripCall;
      const top = HEIGHT + 5 + (rows[i] as number) * CALL_ROW;
      const from = otherWay ? OTHER_WAY_Y : LINE_Y;
      el.style.left = `${(places[i] as { left: number }).left}px`;
      el.style.top = `${top}px`;
      this.calls.prepend(piece(`left:${x(roadTile) - 1}px;width:2px;top:${from}px;height:${top - from}px;background:${el.style.background}`));
    });
  }
}
