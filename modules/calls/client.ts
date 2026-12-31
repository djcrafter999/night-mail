import { defineClient, type EffectFrame } from '@flagstone-engine/client';
import { Name } from '@flagstone-engine/sim';
import { roadOf } from '../coach/path.ts';
import { floatOverhead } from '../shared/overhead.ts';
import { IN_TEXT, MARK, mark } from '../shared/marks.ts';
import { Barks, pictureOf, type Said, stripText } from './barks.ts';
import { BAG_ICON, type Carrier, CarrierIcons } from './carrier_icons.ts';
import { crewLabels } from './crew_labels.ts';
import { guidePanel } from './guide_panel.ts';
import { Barked, Called, CallIntent, callsModule, StripCrew, StripRoad } from './shared.ts';
import { type RouteStrip, STRIP_BOTTOM, type StripCall, StripPanel } from './strip_view.ts';

/** From the top of the speaker's tile to the foot of the bark, in CSS pixels: room for the name the engine draws there. */
const ABOVE_NAME = 20;
const ABOVE_TILE = 4;
/** How far the coach's body is drawn above its tile, in art pixels: the guard speaks from over the hats. */
const COACH_RISE = 14;

/** Between a bark and the window it was moved clear of. */
const WINDOW_GAP = 4;

const BARK_STYLE =
  'position:absolute;left:0;top:0;width:max-content;max-width:210px;padding:2px 7px 3px;border-radius:4px;text-align:center;' +
  'background:#f1ead6;color:#1c1a16;font-size:13px;line-height:1.25;font-weight:600;box-shadow:0 0 0 1px #1c1a16';

/**
 * The foot of a bark in the view's pixels. It hangs over the speaker, except
 * that the guard's goes under the coach for a player north of it: over the
 * coach is where they stand to swap a bag.
 */
export function footOf(
  { top, bottom, named }: { readonly top: number; readonly bottom: number; readonly named: boolean },
  playerTop: number | undefined,
  height: number,
): number {
  if (named) return top - ABOVE_NAME;
  return playerTop !== undefined && playerTop < top ? bottom + ABOVE_TILE + height : top - ABOVE_TILE;
}

/** A call is on black, so that it is not taken for something a character says. */
const SHOUT_STYLE = `${BARK_STYLE};background:#1c1a16;color:#ffe9a8;font-size:15px;font-weight:700;box-shadow:0 0 0 1px #ffe9a8`;

interface Box {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/**
 * The windows that are open, in the pixels of the layer the barks are in.
 *
 * ENGINE-GAP: https://github.com/djcrafter999/night-mail/issues/182. The engine does not say where its windows are, and
 * has no panel over the whole view. So this finds them by the engine's own class name, and the barks' layer is put
 * beside the docks. Remove when a module can ask for both.
 */
function openWindows(layer: HTMLElement): Box[] {
  const from = layer.getBoundingClientRect();
  return [...(layer.parentElement?.querySelectorAll<HTMLElement>('.tw-window:not([hidden])') ?? [])].map((window) => {
    const { left, right, top, bottom } = window.getBoundingClientRect();
    return { left: left - from.left, right: right - from.left, top: top - from.top, bottom: bottom - from.top };
  });
}

/**
 * Where the foot of a bark goes, so that it does not lie across a window that
 * somebody is reading: just over the window. It stays over its speaker if
 * there is no room above.
 */
export function clearOf(
  windows: readonly Box[],
  { x, foot, width, height }: { readonly x: number; readonly foot: number; readonly width: number; readonly height: number },
): number {
  const over = windows.filter((w) => x + width / 2 > w.left && x - width / 2 < w.right && foot > w.top && foot - height < w.bottom);
  const y = Math.min(foot, ...over.map((w) => w.top - WINDOW_GAP));
  return y - height < 0 ? foot : y;
}

/**
 * Where the middle of a bark goes when there is no room for it over the window
 * it lies across: beside the window, on its speaker's side. It stays over its
 * speaker if there is no room there either.
 */
export function besideOf(
  windows: readonly Box[],
  { x, foot, width, height }: { readonly x: number; readonly foot: number; readonly width: number; readonly height: number },
  viewWidth: number,
): number {
  const over = windows.filter((w) => x + width / 2 > w.left && x - width / 2 < w.right && foot > w.top && foot - height < w.bottom);
  if (over.length === 0) return x;
  const [left, right] = [Math.min(...over.map((w) => w.left)), Math.max(...over.map((w) => w.right))];
  const onLeft = x < (left + right) / 2;
  const middle = onLeft ? left - WINDOW_GAP - width / 2 : right + WINDOW_GAP + width / 2;
  return middle - width / 2 < 0 || middle + width / 2 > viewWidth ? x : middle;
}

/** The calls module's browser API. */
export interface CallsClientApi {
  /** What the player's route strip shows now. Undefined on a map without a road. */
  strip(): RouteStrip | undefined;
  /** The crew members in sight who carry a bag: each has its icon over their head. */
  carriers(): readonly Carrier[];
  /** The lines that show over somebody's head now. */
  said(): readonly Said[];
}

declare module '@flagstone-engine/client' {
  interface ClientModuleApis {
    calls: CallsClientApi;
  }
}

export const calls = defineClient(callsModule, (ctx): CallsClientApi => {
  const barks = new Barks();
  ctx.on(Barked, (e) => barks.say(e, ctx.clock()));
  /** The calls on the strip, the newest of each caller. */
  const calls = new Barks<StripCall & Said>();
  ctx.on(Called, (e) => {
    const { entity, name, text, roadTile, otherWay, follows } = e;
    barks.say({ entity, name, text, ms: e.overMs, shout: true, call: e.call }, ctx.clock());
    calls.say({ entity, name, text: stripText(e), roadTile, otherWay, follows, call: e.call, ms: e.stripMs }, ctx.clock());
  });
  ctx.onMapEnter(() => {
    barks.clear();
    calls.clear();
  });
  for (const [id, { key, text }] of ctx.content('calls'))
    ctx.bind(`Digit${key}`, `Shout "${text}" to your crew`, () => {
      void ctx.send(CallIntent, { call: id }).then((result) => {
        if (!result.ok && result.code === 'too_soon') floatOverhead(ctx, ctx.self(), 'Catch your breath.', '#ffd9a0', 1500);
      });
    });

  let layer: HTMLElement | undefined;
  const shown = new Map<number, HTMLElement>();
  ctx.panel({
    id: 'calls:barks',
    title: 'What people say',
    hud: true,
    mount(el) {
      // Over the whole view and in front of any window, for Mrs Stott hires a new player behind the page that opens for them. Never in the way of a click.
      const over = document.createElement('div');
      over.style.cssText = 'position:absolute;inset:0;z-index:2;overflow:hidden;pointer-events:none';
      (el.closest('.tw-panels') ?? el).append(over);
      layer = over;
      return () => {
        over.remove();
        shown.clear();
        icons.clear();
        layer = undefined;
      };
    },
  });

  const icons = new CarrierIcons((bag) => ctx.icon('night-mail:bags', bag, BAG_ICON));
  const carriers = (): Carrier[] =>
    (strip()?.crew ?? []).flatMap(({ entity, bag }) => (bag === null || ctx.where(entity) === undefined ? [] : [{ entity, bag }]));

  /** Puts each bark over its speaker, wherever they are drawn this frame. */
  const place = (layer: HTMLElement, frame: EffectFrame): void => {
    const { tileSize, zoom, originX, originY, floor } = frame;
    const carrying = carriers();
    icons.place(layer, carrying, (entity) => ctx.where(entity), frame, (top) => top - ABOVE_NAME);
    const now = barks.showing(ctx.clock());
    for (const [entity, bubble] of shown)
      if (!now.some((bark) => bark.entity === entity)) {
        bubble.remove();
        shown.delete(entity);
      }
    const onRoad = roadOf(ctx.map()?.properties) !== undefined;
    const windows = now.length === 0 ? [] : openWindows(layer);
    const self = ctx.self();
    const me = self === null ? undefined : ctx.where(self);
    for (const { entity, name, text, shout, call } of now) {
      let bubble = shown.get(entity);
      if (bubble === undefined) {
        bubble = document.createElement('div');
        bubble.style.cssText = shout ? SHOUT_STYLE : BARK_STYLE;
        shown.set(entity, bubble);
        layer.append(bubble);
      }
      const at = ctx.where(entity);
      bubble.hidden = at === undefined || at.floor !== floor;
      if (at === undefined) continue;
      // The guard has no name on the map, because he is part of the coach.
      const named = ctx.entity(entity)?.get(Name) !== undefined;
      const line = named || name === '' ? text : `${name}: ${text}`;
      if (bubble.textContent !== line || bubble.dataset['call'] !== call) {
        bubble.replaceChildren(...(call === undefined ? [] : [mark(ctx, pictureOf(call), IN_TEXT)]), line);
        if (call === undefined) delete bubble.dataset['call'];
        else bubble.dataset['call'] = call;
      }
      const x = ((at.x + 0.5) * tileSize - originX) * zoom;
      const topOf = (y: number): number => (y * tileSize - originY) * zoom;
      const height = bubble.offsetHeight;
      // Over the bag, for someone who carries one.
      const bag = carrying.some((c) => c.entity === entity) ? BAG_ICON : 0;
      const rise = named ? bag : COACH_RISE * zoom;
      const foot = footOf({ top: topOf(at.y) - rise, bottom: topOf(at.y + 1), named }, me && topOf(me.y), height);
      // Not over the route strip, for a speaker near the top of the view. One who is out of view keeps their line there.
      const under = onRoad && topOf(at.y + 1) > 0 ? Math.max(foot, STRIP_BOTTOM + height) : foot;
      const width = bubble.offsetWidth;
      const y = clearOf(windows, { x, foot: under, width, height });
      const middle = besideOf(windows, { x, foot: y, width, height }, layer.clientWidth);
      bubble.style.transform = `translate(${Math.round(middle)}px, ${Math.round(y)}px) translate(-50%, -100%)`;
    }
  };
  // Nothing is drawn in the canvas: this is where a module learns how the view lies.
  ctx.effect({
    id: 'calls:barks',
    slot: 'screen',
    draw: (frame) => {
      if (layer !== undefined) place(layer, frame);
      return [];
    },
  });

  const strip = (): RouteStrip | undefined => {
    const self = ctx.self();
    const me = self === null ? undefined : ctx.entity(self);
    const road = me?.get(StripRoad);
    // The components stay on a player who goes back to the yard.
    if (road === undefined || roadOf(ctx.map()?.properties) === undefined) return undefined;
    const dots = me?.get(StripCrew)?.dots ?? [];
    const labels = crewLabels(dots.map((dot) => dot.name));
    const crew = dots.map((dot, i) => ({ ...dot, self: dot.entity === self, label: labels[i] as string }));
    const showing = calls.showing(ctx.clock()).map(({ entity, text, call: id, follows, ...call }): StripCall => {
      const { roadTile, otherWay } = (follows ? crew.find((c) => c.entity === entity) : undefined) ?? call;
      return { entity, text, call: id, follows, roadTile, otherWay };
    });
    return { ...road, crew, calls: showing };
  };
  ctx.panel({
    id: 'calls:strip',
    title: 'The road',
    hud: true,
    mount(el) {
      const panel = new StripPanel(
        (name) => mark(ctx, name),
        (bag) => ctx.icon('night-mail:bags', bag, MARK),
      );
      (el.closest('.tw-panels') ?? el).append(panel.element);
      ctx.onFrame(() => panel.show(strip()));
      return () => panel.element.remove();
    },
  });

  guidePanel(ctx);

  return { strip, carriers, said: () => barks.showing(ctx.clock()) };
});
