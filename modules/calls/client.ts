import { defineClient, type EffectFrame } from '@flagstone-engine/client';
import { Name } from '@flagstone-engine/sim';
import { roadOf } from '../coach/path.ts';
import { Barks } from './barks.ts';
import { Barked, callsModule, StripCrew, StripRoad } from './shared.ts';
import { type RouteStrip, StripPanel } from './strip_view.ts';

/** From the top of the speaker's tile to the foot of the bark, in CSS pixels: room for the name the engine draws there. */
const ABOVE_NAME = 20;
const ABOVE_TILE = 4;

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

interface Box {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/** The windows that are open, in the pixels of the layer the barks are in. */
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

/** The calls module's browser API. */
export interface CallsClientApi {
  /** What the player's route strip shows now. Undefined on a map without a road. */
  strip(): RouteStrip | undefined;
}

declare module '@flagstone-engine/client' {
  interface ClientModuleApis {
    calls: CallsClientApi;
  }
}

export const calls = defineClient(callsModule, (ctx): CallsClientApi => {
  const barks = new Barks();
  ctx.on(Barked, (e) => barks.say(e, ctx.clock()));
  ctx.onMapEnter(() => barks.clear());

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
        layer = undefined;
      };
    },
  });

  /** Puts each bark over its speaker, wherever they are drawn this frame. */
  const place = (layer: HTMLElement, { tileSize, zoom, originX, originY, floor }: EffectFrame): void => {
    const now = barks.showing(ctx.clock());
    for (const [entity, bubble] of shown)
      if (!now.some((bark) => bark.entity === entity)) {
        bubble.remove();
        shown.delete(entity);
      }
    const windows = now.length === 0 ? [] : openWindows(layer);
    const self = ctx.self();
    const me = self === null ? undefined : ctx.where(self);
    for (const { entity, name, text } of now) {
      let bubble = shown.get(entity);
      if (bubble === undefined) {
        bubble = document.createElement('div');
        bubble.style.cssText = BARK_STYLE;
        shown.set(entity, bubble);
        layer.append(bubble);
      }
      const at = ctx.where(entity);
      bubble.hidden = at === undefined || at.floor !== floor;
      if (at === undefined) continue;
      // The guard has no name on the map, because he is part of the coach.
      const named = ctx.entity(entity)?.get(Name) !== undefined;
      const line = named || name === '' ? text : `${name}: ${text}`;
      if (bubble.textContent !== line) bubble.textContent = line;
      const x = ((at.x + 0.5) * tileSize - originX) * zoom;
      const topOf = (y: number): number => (y * tileSize - originY) * zoom;
      const height = bubble.offsetHeight;
      const foot = footOf({ top: topOf(at.y), bottom: topOf(at.y + 1), named }, me && topOf(me.y), height);
      const y = clearOf(windows, { x, foot, width: bubble.offsetWidth, height });
      bubble.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -100%)`;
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
    return { ...road, crew: (me?.get(StripCrew)?.dots ?? []).map((dot) => ({ ...dot, self: dot.entity === self })) };
  };
  ctx.panel({
    id: 'calls:strip',
    title: 'The road',
    hud: true,
    mount(el) {
      const panel = new StripPanel();
      (el.closest('.tw-panels') ?? el).append(panel.element);
      ctx.onFrame(() => panel.show(strip()));
      return () => panel.element.remove();
    },
  });

  return { strip };
});
