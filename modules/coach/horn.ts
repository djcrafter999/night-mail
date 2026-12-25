import type { FloorPoint } from '@flagstone-engine/sim';

/** The `range` of the horn's sounds in `content/sounds/`, the longest the engine allows. */
export const SOUND_RANGE = 100;

/**
 * Where to play a horn call for one listener, so that it fades evenly from
 * full loudness at the coach to silence `range` tiles away, and comes from the
 * coach's side. Undefined if the coach is out of range.
 *
 * ENGINE-GAP: https://github.com/djcrafter999/night-mail/issues/90. A sound
 * carries 100 tiles at most, and its loudness falls with the square of the
 * distance. So the call is played on the line to the coach but nearer: `near`
 * is the distance at which the engine's (1 - near / 100)² equals the
 * 1 - distance / range wanted. Remove when a sound can carry 160 tiles and fade
 * evenly, and play it at the coach's body.
 */
export function hornPoint(ear: FloorPoint, coach: FloorPoint, range: number): FloorPoint | undefined {
  const [dx, dy] = [coach.x - ear.x, coach.y - ear.y];
  const distance = Math.hypot(dx, dy);
  if (distance > range) return undefined;
  const near = SOUND_RANGE * (1 - Math.sqrt(1 - distance / range));
  const share = distance === 0 ? 0 : near / distance;
  return { x: ear.x + dx * share, y: ear.y + dy * share, floor: coach.floor };
}
