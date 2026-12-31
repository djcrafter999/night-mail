import { rotaFor } from './crew_rota.ts';
import { crewFinishes, ELECTION_NIGHT, NO_MOON, THE_FORK } from './late_nights_crew.ts';

/** The world's seeds, which decide where the sheep wander. `NIGHT_SEEDS=7,8 npx flagstone test late_nights` tries others. */
const SEEDS = process.env.NIGHT_SEEDS?.split(',').map(Number) ?? [1];

// The crews of two for nights 3 and 4 are in fork_night.test.ts and no_moon.test.ts.
crewFinishes(THE_FORK, 5, SEEDS);
crewFinishes(NO_MOON, 5, SEEDS);
crewFinishes(ELECTION_NIGHT, 5, SEEDS);
crewFinishes(ELECTION_NIGHT, 2, SEEDS, (_, card) => rotaFor(card, 2).runners.map(({ play }) => play));
