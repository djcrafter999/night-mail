import { crewFinishes } from './dealers_choice_crew.ts';

// The other ten of the twenty seeds, in a file of their own so that both halves run at once.
crewFinishes(Array.from({ length: 10 }, (_, i) => i + 11));
