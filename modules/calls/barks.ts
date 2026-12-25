import type { z } from '@flagstone-engine/schema';
import type { Barked } from './shared.ts';

type Said = z.output<typeof Barked.schema>;

/** The barks a browser is showing: one over each speaker, the newest. */
export class Barks {
  private readonly said = new Map<number, Said & { readonly untilMs: number }>();

  say(bark: Said, nowMs: number): void {
    this.said.set(bark.entity, { ...bark, untilMs: nowMs + bark.ms });
  }

  /** What shows now, in the order it was first said. */
  showing(nowMs: number): Said[] {
    for (const [entity, { untilMs }] of this.said) if (nowMs >= untilMs) this.said.delete(entity);
    return [...this.said.values()];
  }

  clear(): void {
    this.said.clear();
  }
}
