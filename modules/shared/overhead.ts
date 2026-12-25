import type { ClientContext } from '@flagstone-engine/client';

/** Half a tile clear of the name the engine draws over a character. */
const ABOVE_NAME_TILES = 0.5;

/** A short line that rises from over a character's name, instead of across it. */
export function floatOverhead(
  ctx: Pick<ClientContext<never>, 'floatText' | 'where'>,
  entity: number | null,
  text: string,
  color: string,
  ms: number,
): void {
  const at = entity === null ? undefined : ctx.where(entity);
  if (at !== undefined) ctx.floatText({ ...at, y: at.y - ABOVE_NAME_TILES }, text, color, ms);
}
