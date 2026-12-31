# Night Mail: how hard a night is

Measured on 2026-12-31 with bot crews (issues 64 and 65). The targets
are night 1 in two or three tries and each later night in three to six
(`design.md`, "Pacing targets"), and on no night a crew size that earns a gold
lamp more than twice as often as another (issue 65).

## How it is measured

`tests/crew_rota.ts` deals a night's jobs out to a crew of any size: it knows
what each job takes and when it must be done, and searches for the rota that
scores the most with the most time in hand. So every size plays by the same rule,
and not by how well somebody wrote its plan.

`tests/fumbling_crew.ts` plays that rota with the action key and feet only.
Every job done with the action key (a bell, a branch, a lamp, a swing bar, a
crossing, a bag taken, thrown, caught or hung up) has a set chance of a
fumble. Half the fumbles are jobs missed: the bot runs on as if it were done.
Half are 5 to 15 seconds late. A mate who comes by a missed branch, bell, lamp or
swing bar in time does it. A run is finished when the coach is at the quay with 60
percent of the bags (R20). Tries are runs for each one finished.

The bots are not people. They know the whole rota, never talk, and do not learn
from one try to the next. How often real crews fumble is a guess until some
have played: compare with `run:log` then.

## Gold lamps by crew size

One job in ten fumbled, 80 runs for each number, 160 on Election Night. The gap is
the best size's rate over the worst's.

| Night | Two | Three | Four | Five | Gap |
|-------|-----|-------|------|------|-----|
| 1 A Fine Night | 28 % | 32 % | 24 % | 21 % | 1.5 |
| 2 Lambing Night | 21 % | 24 % | 19 % | 16 % | 1.5 |
| 3 The Fork | 25 % | 18 % | 22 % | 12 % | 2.0 |
| 4 No Moon | 22 % | 16 % | 22 % | 11 % | 2.0 |
| 5 Election Night | 7 % | 9 % | 14 % | 8 % | 2.0 |

No size earns gold more than twice as often as another, but nights 3, 4 and 5 are
right at that line. These are rough: 10 gold lamps in 80 runs mean a
true rate of anything from 7 to 21 %. Election Night's gap was 2.4 after its first
80 runs, so it got 80 more.

Dealer's Choice, 40 runs each: 8 % for two, 5 % for three, 25 % for four and 15 % for
five. Every size has the same 15 bags there, so more hands help. The best-crews
board keeps crews of two and three apart from crews of four and five (R26), and
no lamp of that night counts for the silver horn. It was left as it is.

### What was changed in the table, and why

- **Two players, from night 5: mail posts at Mossford and Hobb's End too.** With
  three posts, the best rota found for Election Night scores 160 of 230, and
  between 130 and 175 of 200 on 40 roads of Dealer's Choice, where gold takes 219
  and 190. So gold was out of reach. (An older plan, written by hand, got 170 on
  Election Night.) With five posts a crew of two that makes no
  mistake has time for every bag. One bag at each office instead of two did
  not do it: 120 of 170.
- **Five players: two bags at four offices, not six.** Hobb's End and Dunmere
  have one now.
- **Four players: two bags at three offices, not two.** With 14 bags one bag
  missed cost the gold lamp; with 15 it does not.

Before, with 40 runs for each number:

| Night | Two | Three | Four | Five |
|-------|-----|-------|------|------|
| 1 A Fine Night | 25 % | 35 % | 15 % | 10 % |
| 2 Lambing Night | 28 % | 30 % | 25 % | 15 % |
| 3 The Fork | 22 % | 18 % | 8 % | 8 % |
| 4 No Moon | 15 % | 15 % | 18 % | 8 % |

`tests/crew_rota.test.ts` checks on every pull request that each size has the
time for a gold lamp on each night, and on twelve roads of Dealer's Choice.

## Tries by crew size

The same runs, with one job in ten fumbled:

| Night | Wanted | Two | Three | Four | Five |
|-------|--------|-----|-------|------|------|
| 1 A Fine Night | 3 at most | 1.3 | 1.2 | 1.2 | 1.3 |
| 2 Lambing Night | 6 at most | 1.3 | 1.3 | 1.4 | 1.4 |
| 3 The Fork | 6 at most | 1.6 | 1.5 | 1.4 | 1.5 |
| 4 No Moon | 6 at most | 1.4 | 2.0 | 1.5 | 1.6 |
| 5 Election Night | 6 at most | 1.7 | 1.5 | 1.5 | 1.5 |

Every night is within its limit for every size, and all are easier than the
three to six tries the design wants of nights 2 to 5. These crews know their
rota from the first try, which a new crew does not.

## Paces, burn times and the 60 percent line

Measured for issue 64 with older plans for crews of two and five, in which
nobody did a mate's missed job. The numbers are not to be compared with those above, only
with each other. Three jobs in twenty fumbled, 60 runs each, tries needed:

| Change | Two before | Two after | Five before | Five after |
|--------|------------|-----------|-------------|------------|
| Night 2 at 280 ms | 2.1 | 2.1 | 2.6 | 2.4 |
| Night 3 at 260 ms | 2.2 | 2.3 | 2.4 | 2.5 |
| Night 4 at 300 ms | 6.7 | 5.5 | 3.8 | 5.5 |
| Night 5 at 260 ms | 7.5 | 8.6 | 15.0 | 12.0 |
| Night 5's lamps burn 60 s | 7.5 | 7.5 | 15.0 | 15.0 |
| Night 5 opens the next at 50 percent | 7.5 | 5.0 | 15.0 | 7.5 |

None of the paces or burn times makes a difference that 60 runs can tell from
chance, so none was changed. A night is lost to a job nobody did, not to one
done a little late, so what decides is how many jobs a night has.

## Measuring again

```bash
FUMBLE_RUNS=40 FUMBLE_NIGHTS=5 npx flagstone test tries_
```

plays 40 runs of night 5 at each crew size and prints how they ended and the
lamps they earned, in about 5 minutes. 6 is Dealer's Choice. `FUMBLE_FROM=41` plays
the next 40, and `FUMBLE_CHANCE=0.15` changes how often a job is fumbled. Keep
to one night at a time: the runs of a test stay in memory. Without the variables
the same tests check the limits on tries on every pull request, with at most 12 runs a night.
