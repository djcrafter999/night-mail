/** What the panels of the yard are made of: handbills pinned to a board. */
export const PAPER = 'background:#f1ead6;color:#1c1a16;border-radius:3px;padding:6px 10px';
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
    // Or the next Space or Enter would press it again.
    el.blur();
    onClick();
  });
  return el;
}
