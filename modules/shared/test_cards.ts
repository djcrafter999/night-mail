import { fileURLToPath } from 'node:url';
import { openProject } from '@flagstone-engine/server';
import type { scenario, TestWorld } from '@flagstone-engine/testkit';
import type { NightCard } from '../run/night_card.ts';

const game = fileURLToPath(new URL('../..', import.meta.url));
const NIGHT_1 = 'night-mail:night_1';
/** Two cards only tests have: a second one that is open to everyone, and a later night. */
export const FROST = 'night-mail:frost';
export const LATER = 'night-mail:later';
type Start = Parameters<Parameters<typeof scenario>[1]>[0]['startGame'];

/** The game with those two cards on the night board as well. */
export async function startWithCards(startGame: Start): Promise<TestWorld> {
  const { project, scripts } = await openProject(game);
  const cards = project?.content.get('night_cards');
  const night1 = cards?.get(NIGHT_1);
  if (project === null || cards === undefined || night1 === undefined) throw new Error('The game has no night 1.');
  const card = night1.value as NightCard;
  cards.set(FROST, { ...night1, id: FROST, value: { ...card, name: 'A Hard Frost' } });
  cards.set(LATER, { ...night1, id: LATER, value: { ...card, name: 'A Later Night', night: 2 } });
  return startGame(project, { scripts });
}

/** The game with its roads set up from night 1's card with a change. */
export async function startWithCard(startGame: Start, change: Partial<NightCard>): Promise<TestWorld> {
  const { project, scripts } = await openProject(game);
  const cards = project?.content.get('night_cards');
  const night1 = cards?.get(NIGHT_1);
  if (project === null || cards === undefined || night1 === undefined) throw new Error('The game has no night 1.');
  cards.set(NIGHT_1, { ...night1, value: { ...(night1.value as NightCard), ...change } });
  return startGame(project, { scripts });
}
