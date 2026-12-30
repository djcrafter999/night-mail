# Night Mail

A Flagstone game (top-down, tile-based, multiplayer, in the browser).

## Read first

1. `docs/design.md`: what the game is. Keep it current.
2. `AUTHORING.md`: the folder, the content formats, scripts and tests.
   `npx flagstone docs` has the full reference.
3. The open issues of this repository that the task touches: they are
   the backlog.

## How to work

- Change the game in small steps. After each: `npx flagstone validate`,
  then `npx flagstone test`. Both must pass before you move on.
- Look at your maps (`npx flagstone map ascii <map>`) and, for art and UI,
  take a screenshot (`npx flagstone screenshot --out shot.png`) and look at it.
- Start new content from existing objects (`npx flagstone content new
  <type> <name> --from <id>`); add art with `npx flagstone art`.
- Write a scenario test in `tests/` for every rule a script implements.
- Use `--json` when you parse a command's output.
- When a rule, map or system changes, update `docs/design.md` in the same
  commit. Ideas and bugs for later become issues, not notes.
- Commits are small, one change each, with an imperative subject
  (`maps: add the mill`). Work on a branch and open a pull request;
  CI (`.github/workflows/ci.yml`) runs validate, test and build, and
  the privacy checks run beside it (see "Public text").
- Commit `package-lock.json`: CI installs from it with `npm ci`.

## Team rules

- Merging and approvals follow the project instructions.
- Every pull request that changes what players see or hear shows it in the description: screenshots taken after the work is done, or a capture where motion matters.
- End each milestone with a visual HTML report: what was built, screenshots and captures, test results, and what is next. Don't wait for it to be viewed.
- Keep every @flagstone-engine package at the same exact version, with no ^ range.
- Write each known engine problem and any stand-in for it in docs/engine-notes.md, and open an issue here labelled "engine" to remove the stand-in later.

## Public text

Treat everything here as public: files, pictures, commit messages and
authors, branches, pull requests, issues, comments and logs. Never put any
of these in it:

- keys, tokens or passwords;
- the owner's name, email addresses, or anything about their work, home,
  money or health. Write "the owner";
- links to private chats, threads, sessions or pages, or text from them;
- names, links, issue numbers or code from private repositories. The one
  exception is the plugin setting in `.claude/settings.json`;
- security problems that aren't meant to be public.

A commit's author and committer use GitHub's no-reply address of the
owner's account (`git config user.name djcrafter999` and `user.email
93595449+djcrafter999@users.noreply.github.com`), never another one. Check
them before each push.

- Before every push: `node .github/privacy-check.mjs`. Before posting a
  pull request, issue or comment: `node .github/privacy-check.mjs --text <file>`.
  A match is fixed, not skipped. Loosening the check needs the owner's yes.
- The `privacy` workflow runs it on what each pull request adds, and on every
  file at each push to `main`. The `check` job of `ci.yml` runs it on pull
  requests too. It is the shared check of the Flagstone repositories, from
  the studio plugin's `privacy-check` skill: don't change the script here.
  Its private words are the repository secret `PRIVATE_WORDS`, never in a
  file or a log. `.github/privacy-check.json` holds its public settings.
- The `Public text` workflow runs beside it, for what the shared check misses
  in text: some email addresses and some short secrets in quotes. On your
  machine: `node .github/scripts/public-text-check.mjs origin/main HEAD`.
- Neither reads pictures: look at those yourself.

## Rules

- Content is JSON in `content/`; logic is TypeScript in `scripts/`.
- Scripts are deterministic: use `ctx.rng` and ticks, never `Math.random`
  or `Date`.
- IDs are `night-mail:<name>`.
- `data/` holds the database and generated files: never commit it.
- Art packs as bought go in `art-source/`, which git ignores. Only what
  `npx flagstone art` imports into `content/` is committed. List every
  art, sound and music source with its license in `CREDITS.md`. A
  repository holding paid art stays private.

## The engine

- Do not edit `node_modules/` or the engine, and do not work around an
  engine bug in the game. Stop and report it instead.
- Report engine problems to the flagstone-engine project as a message, with
  the plugin's engine-bug-report skill. Don't file them on the engine's
  repository. Search its open and closed issues first: a closed one may name
  the release that fixes it. Include the engine version (from
  `package-lock.json`), the command and its full output with the problem
  code, and a failing scenario test that shows the problem as the
  smallest repro. Never push to that repository.
- A module only this game needs lives here (`npx flagstone module new
  <id>`). One that any game could use is proposed to
  flagstone-engine as a message, not filed on its repository.
- Upgrade the engine only in a round the director starts, with that round's
  version: read the
  [CHANGELOG](https://github.com/djcrafter999/flagstone-engine/blob/main/CHANGELOG.md),
  run `npm install --save-exact @flagstone-engine/cli@<version>` and the same for each
  `@flagstone-engine/*` package in `package.json` (all at one version),
  then validate and test.
