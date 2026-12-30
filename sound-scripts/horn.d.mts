/** Each call as [start, length] of its notes in seconds. */
export const HORN_CALLS: Record<'horn_plain' | 'horn_gate' | 'horn_village' | 'horn_alarm', [number, number][]>;
/** A call as samples at 44,100 a second. */
export function hornCall(id: keyof typeof HORN_CALLS): Float32Array;
