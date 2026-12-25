import type { EffectFrame } from '@flagstone-engine/client';
import type { Carried } from './shared.ts';

/** A crew member who carries a bag. */
export interface Carrier {
  readonly entity: number;
  readonly bag: Carried;
}

/** The size of the icon, in CSS pixels: the bag's own frame, so that the initial on it reads. */
export const BAG_ICON = 32;

/** The bag over the head of everyone who carries one, in a layer of the page that lies over the view. */
export class CarrierIcons {
  private readonly shown = new Map<number, { readonly bag: Carried; readonly icon: HTMLElement }>();
  private readonly draw: (bag: Carried) => HTMLElement;

  /** `draw` makes the picture of a bag. */
  constructor(draw: (bag: Carried) => HTMLElement) {
    this.draw = draw;
  }

  /** Puts each icon over its carrier. `footOf` is where its lower edge goes, for the top of the carrier's tile. */
  place(
    layer: HTMLElement,
    carriers: readonly Carrier[],
    where: (entity: number) => { readonly x: number; readonly y: number; readonly floor: number } | undefined,
    { tileSize, zoom, originX, originY, floor }: EffectFrame,
    footOf: (top: number) => number,
  ): void {
    for (const [entity, { bag, icon }] of this.shown)
      if (!carriers.some((c) => c.entity === entity && c.bag === bag)) {
        icon.remove();
        this.shown.delete(entity);
      }
    for (const { entity, bag } of carriers) {
      let icon = this.shown.get(entity)?.icon;
      if (icon === undefined) {
        icon = this.draw(bag);
        icon.style.position = 'absolute';
        icon.style.left = icon.style.top = '0';
        icon.dataset['carrier'] = bag;
        this.shown.set(entity, { bag, icon });
        // Behind the barks and calls.
        layer.prepend(icon);
      }
      const at = where(entity);
      icon.hidden = at === undefined || at.floor !== floor;
      if (at === undefined) continue;
      const x = ((at.x + 0.5) * tileSize - originX) * zoom;
      const foot = footOf((at.y * tileSize - originY) * zoom);
      icon.style.transform = `translate(${Math.round(x)}px, ${Math.round(foot)}px) translate(-50%, -100%)`;
    }
  }

  clear(): void {
    for (const { icon } of this.shown.values()) icon.remove();
    this.shown.clear();
  }
}
