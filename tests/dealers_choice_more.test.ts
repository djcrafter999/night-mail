import { crewFinishes, DEALERS_CHOICE } from './late_nights_crew.ts';

// The other ten of the twenty seeds, in a file of their own so that both halves run at once.
crewFinishes(DEALERS_CHOICE, 5, Array.from({ length: 10 }, (_, i) => i + 11));
