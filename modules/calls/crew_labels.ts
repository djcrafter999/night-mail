/**
 * What stands on each crew member's dot, given and returned in the same order:
 * the initial, or two letters for those who share one, so that no two are the
 * same. The second letter is the first in which a name differs from all that
 * share its initial: "Wi" and "Wr" for Wilhelmina and Wren, "Ac" and "An" for
 * Alice and Alina, "P1" and "P2" for player1 and player2.
 */
export function crewLabels(names: readonly string[]): string[] {
  const letters = names.map((name) => [...(name.replaceAll('_', '') || name).toLowerCase()]);
  const given = new Set<string>();
  return letters.map((own, i) => {
    const initial = own[0]?.toUpperCase() ?? '?';
    const rivals = letters.filter((other, n) => n !== i && other[0] === own[0]);
    if (rivals.length === 0) return initial;
    const rest = own.map((letter, at) => ({ letter, at })).slice(1);
    const telling = rest.filter(({ letter, at }) => rivals.every((other) => other[at] !== letter));
    // A name that is the start of another has no such letter ("Wren", "Wrenna"), and gets one of its others, or a number.
    const label = [...telling, ...rest, ...names.map((_, n) => ({ letter: `${n + 1}` }))]
      .map(({ letter }) => initial + letter)
      .find((l) => !given.has(l)) as string;
    given.add(label);
    return label;
  });
}
