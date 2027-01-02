import type { ClientContext } from '@flagstone-engine/client';

/** The size of a mark on the page, in CSS pixels: half its frame, which is one pixel for each that was drawn. */
export const MARK = 16;

/** A picture for a panel, drawn by `art-scripts/marks.mjs`: an animation of `night-mail:marks`. The words beside it say the same. */
export function mark(ctx: Pick<ClientContext<never>, 'icon'>, name: string, css = ''): HTMLCanvasElement {
  const icon = ctx.icon('night-mail:marks', name, MARK);
  icon.style.cssText += `;${css}`;
  icon.dataset['mark'] = name;
  icon.setAttribute('aria-hidden', 'true');
  return icon;
}

/** The style of a mark in a line of text. */
export const IN_TEXT = 'display:inline-block;vertical-align:-3px;margin-right:5px';
