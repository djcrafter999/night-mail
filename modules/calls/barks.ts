import type { z } from '@flagstone-engine/schema';
import type { Barked, Called } from './shared.ts';

/** A line over somebody's head: a character's bark, or a player's call. */
export type Said = Pick<z.output<typeof Barked.schema>, 'entity' | 'name' | 'text' | 'ms'> & { readonly shout?: true };

/** The lines a browser is showing: one over each speaker, the newest. */
export class Barks<Line extends Said = Said> {
  private readonly said = new Map<number, Line & { readonly untilMs: number }>();

  say(bark: Line, nowMs: number): void {
    this.said.set(bark.entity, { ...bark, untilMs: nowMs + bark.ms });
  }

  /** What shows now, in the order it was first said. */
  showing(nowMs: number): Line[] {
    for (const [entity, { untilMs }] of this.said) if (nowMs >= untilMs) this.said.delete(entity);
    return [...this.said.values()];
  }

  clear(): void {
    this.said.clear();
  }
}

type Call = z.output<typeof Called.schema>;

/** The call as the crew's strips have it: "Hartle Bar: Wren", with a tick for "Clear!", or "Wren: Help here!" about no place. */
export function stripText({ call, name, place, text }: Pick<Call, 'call' | 'name' | 'place' | 'text'>): string {
  if (place === undefined) return `${name}: ${text}`;
  return `${call === 'night-mail:call_clear' ? '\u2713 ' : ''}${place}: ${name}`;
}
