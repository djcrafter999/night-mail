import type { ClientContext } from '@flagstone-engine/client';
import { type callsModule, Guide } from './shared.ts';

const INK = '#1c1a16';
const STYLE = `display:flex;align-items:center;gap:9px;box-sizing:border-box;width:max-content;max-width:min(330px,44vw);padding:5px 10px;background:#f1ead6;color:${INK};border-radius:3px;font-size:14px;line-height:1.3;font-weight:600;box-shadow:0 0 0 1px ${INK};pointer-events:none`;
/** An arrow that points east until it is turned. Drawn, because a page's lettering may lack one. */
const ARROW = 'M1 7h10V2l8 7-8 7v-5H1z';

/** The line at the top left that tells a new player what to do next, with an arrow that points the way. */
export function guidePanel(ctx: ClientContext<typeof callsModule>): void {
  ctx.panel({
    id: 'calls:guide',
    title: 'What to do next',
    hud: true,
    position: 'top-left',
    mount(el) {
      const box = document.createElement('div');
      box.style.cssText = STYLE;
      box.setAttribute('role', 'status');
      const arrow = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      arrow.setAttribute('viewBox', '0 0 20 18');
      arrow.setAttribute('aria-hidden', 'true');
      arrow.style.cssText = 'flex:none;width:22px;height:20px';
      const shape = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      shape.setAttribute('d', ARROW);
      shape.setAttribute('fill', '#8a1f11');
      arrow.append(shape);
      const words = document.createElement('span');
      box.append(arrow, words);
      el.append(box);
      el.hidden = true;
      ctx.onFrame(() => {
        const self = ctx.self();
        const { text = '', toward = null } = (self === null ? undefined : ctx.entity(self)?.get(Guide)) ?? {};
        // The page for new characters says it all first, and in a small window it lies where the line would.
        const reading = el.closest('.tw-panels')?.querySelector('.tw-window[data-panel="run:help"]:not([hidden])') != null;
        const hidden = text === '' || reading;
        if (el.hidden !== hidden) el.hidden = hidden;
        if (words.textContent !== text) words.textContent = text;
        const [display, turn] = toward === null ? ['none', ''] : ['block', `rotate(${toward * 45}deg)`];
        if (arrow.style.display !== display) arrow.style.display = display;
        if (arrow.style.transform !== turn) arrow.style.transform = turn;
      });
      return undefined;
    },
  });
}
