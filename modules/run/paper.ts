/** What the panels of the yard are made of: handbills pinned to a board. */
export const PAPER = 'background:#f1ead6;color:#1c1a16;border-radius:3px;padding:6px 10px';
/**
 * For a window's element and the one part in it, so that a list in that part with `min-height:0` and `overflow-y:auto`
 * scrolls. The engine ends a window inside the page, and without this it scrolls all of it, headings and buttons too.
 */
export const COLUMN = 'display:flex;flex-direction:column;min-height:0';
const BUTTON = 'background:#1c1a16;color:#f1ead6;border:0;border-radius:3px;padding:3px 10px;font:inherit;font-weight:600;cursor:pointer';

export function element<K extends keyof HTMLElementTagNameMap>(tag: K, css: string, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  el.style.cssText = css;
  el.append(...children);
  return el;
}

export function button(label: string, onClick: () => void): HTMLButtonElement {
  const el = element('button', BUTTON, label);
  el.type = 'button';
  el.addEventListener('click', () => {
    // Or the next Space would press it again. Whoever pressed it with the keyboard goes on from there.
    if (!el.matches(':focus-visible')) el.blur();
    onClick();
  });
  return el;
}
