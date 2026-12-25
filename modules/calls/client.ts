import { defineClient, type EffectFrame } from '@flagstone-engine/client';
import { Name } from '@flagstone-engine/sim';
import { Barks } from './barks.ts';
import { Barked, callsModule } from './shared.ts';

/** From the top of the speaker's tile to the foot of the bark, in CSS pixels: room for the name the engine draws there. */
const ABOVE_NAME = 20;
const ABOVE_TILE = 4;

const BARK_STYLE =
  'position:absolute;left:0;top:0;width:max-content;max-width:210px;padding:2px 7px 3px;border-radius:4px;text-align:center;' +
  'background:#f1ead6;color:#1c1a16;font-size:13px;line-height:1.25;font-weight:600;box-shadow:0 0 0 1px #1c1a16';

export const calls = defineClient(callsModule, (ctx) => {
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
      const y = (at.y * tileSize - originY) * zoom - (named ? ABOVE_NAME : ABOVE_TILE);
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

  return {};
});
