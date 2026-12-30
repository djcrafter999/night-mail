#!/usr/bin/env node
// Runs beside the shared privacy check (.github/privacy-check.mjs) and covers
// only what that one misses in text: some email addresses, such as one with an
// underscore right after it, and some short secrets in quotes, such as one after
// the plain word "secret". It reads what a pull request adds: each
// commit's lines, file names and messages, and the pull request's branch name,
// title and description. It names the place and the rule, never the text.
//
//   node .github/scripts/public-text-check.mjs <base> <head>   check a range of commits
//   node .github/scripts/public-text-check.mjs --self-test     prove the rules
//
// The pull request's text is read from GitHub's event file (GITHUB_EVENT_PATH),
// because GitHub prints a step's environment in the public log. PR_TITLE and
// PR_BODY give the same text for a try on your own machine.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const RULES = [
  ['a password or secret written out', /(password|passwd|secret|api[_-]?key|auth[_-]?token)["']?\s*[:=]\s*["'][^"'$<{\s]{8,}["']/i],
];
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
const ALLOWED_EMAIL = /@users\.noreply\.github\.com$|^noreply@(github|anthropic)\.com$|@example\.(com|org|net)$/i;
/** Endings that no domain has: art@2x.png and zod@4.1.0-beta.rc are not addresses. */
const NOT_A_DOMAIN = /\.(png|jpe?g|gif|webp|rc)$/i;
/** Machine-made, and full of package authors. */
const NO_EMAIL_RULE = /(^|\/)package-lock\.json$/;

/** What one line of text breaks. `file` is where it stands, or null for a message. */
export function problemsIn(line, file = null) {
  const found = RULES.filter(([, re]) => re.test(line)).map(([name]) => name);
  if (!(file && NO_EMAIL_RULE.test(file)) && (line.match(EMAIL) ?? []).some((a) => !ALLOWED_EMAIL.test(a) && !NOT_A_DOMAIN.test(a))) found.push('an email address');
  return found;
}

const git = (...args) => execFileSync('git', ['-c', 'core.quotePath=false', ...args], { encoding: 'utf8', maxBuffer: 1 << 28 });

/** The added lines in a diff made with --unified=0, each with its commit (if the diff names one), file and line number. */
export function addedLines(diff) {
  const out = [];
  let commit = null;
  let file = null;
  let n = 0;
  let inHunk = false;
  for (const line of diff.split('\n')) {
    if (line.startsWith('commit ')) { commit = line.slice(7, 14); inHunk = false; }
    else if (line.startsWith('diff --git ')) inHunk = false;
    else if (line.startsWith('@@')) { inHunk = true; n = Number(/\+(\d+)/.exec(line)?.[1] ?? 0); }
    else if (!inHunk && line.startsWith('+++ ')) file = line.slice(6);
    else if (inHunk && line.startsWith('+')) out.push({ commit, file, n: n++, text: line.slice(1) });
  }
  return out;
}

/** The pull request's own text: from GitHub's event file, or from the environment on your own machine. */
function pullRequestText() {
  const { GITHUB_EVENT_PATH: path, PR_TITLE, PR_BODY } = process.env;
  const pr = path ? JSON.parse(readFileSync(path, 'utf8')).pull_request : null;
  return { title: pr?.title ?? PR_TITLE ?? '', body: pr?.body ?? PR_BODY ?? '', branch: pr?.head?.ref ?? '' };
}

function check(base, head) {
  const problems = new Set();
  const report = (where, line, file) => {
    for (const what of problemsIn(line, file)) problems.add(`${where}: ${what}`);
  };
  // A file name that breaks a rule is not printed either.
  const place = (file) => (problemsIn(file).length ? 'a file whose name is not shown' : file);

  const DIFF = ['--no-color', '--no-ext-diff', '--unified=0'];
  const seen = new Set();
  for (const { file, n, text } of addedLines(git('diff', ...DIFF, `${base}...${head}`))) {
    seen.add(`${file}\n${text}`);
    report(`${place(file)}:${n}`, text, file);
  }
  // A line that a later commit takes out again still stays in the public history.
  for (const { commit, file, n, text } of addedLines(git('log', '-p', '--format=commit %H', ...DIFF, `${base}..${head}`))) {
    if (!seen.has(`${file}\n${text}`)) report(`commit ${commit}, ${place(file)}:${n}`, text, file);
  }
  for (const file of git('log', '--name-only', '--diff-filter=AR', '--format=', `${base}..${head}`).split('\n')) {
    report('the name of a new file', file);
  }
  for (const sha of git('rev-list', `${base}..${head}`).split('\n').filter(Boolean)) {
    git('show', '-s', '--format=%B', sha).split('\n').forEach((line, i) => report(`commit ${sha.slice(0, 7)}, message line ${i + 1}`, line));
  }
  const pr = pullRequestText();
  report('the branch name', pr.branch);
  report('the pull request title', pr.title);
  pr.body.split('\n').forEach((line, i) => report(`the pull request description, line ${i + 1}`, line));

  for (const p of problems) console.log(`::error::${p}`);
  if (problems.size) {
    console.log('The text itself is not shown. Fix the commit or the description that holds it. See CLAUDE.md, "Public text".');
    process.exit(1);
  }
  console.log('The public-text check passed.');
}

function selfTest() {
  const j = (...parts) => parts.join('');
  const cases = [
    ['plain game text', 'The coach leaves in 30 s', null, []],
    ['a password', j('pass', 'word = "hunter-two"'), null, ['a password or secret written out']],
    ['a plain secret', j('sec', 'ret: "hunterhunter"'), null, ['a password or secret written out']],
    ['an address in italics', j('_someone', '@', 'mail.com_'), null, ['an email address']],
    ['an address', j('write to someone', '@', 'mail.test'), null, ['an email address']],
    ['a picture name', 'art@2x.png', null, []],
    ['a no-reply address', 'Co-Authored-By: Claude <noreply@anthropic.com>', null, []],
    ['an address in the lock file', j('"email": "dev', '@', 'pkg.test"'), 'package-lock.json', []],
  ];
  let failed = 0;
  for (const [name, line, file, want] of cases) {
    if (JSON.stringify(problemsIn(line, file)) !== JSON.stringify(want)) { failed++; console.log(`FAIL ${name}`); }
  }
  // An added line that looks like a diff header is still a line, and hides nothing after it.
  const diff = ['commit 0123456789', 'diff --git a/x b/x', '--- a/x', '+++ b/x', '@@ -0,0 +1,2 @@', '+++ y', '+z'].join('\n');
  const lines = addedLines(diff).map((l) => `${l.commit} ${l.file}:${l.n} ${l.text}`);
  if (lines.join('|') !== '0123456 x:1 ++ y|0123456 x:2 z') { failed++; console.log('FAIL reading a diff'); }
  console.log(failed ? `${failed} self-test(s) failed` : `${cases.length + 1} self-tests passed`);
  process.exit(failed ? 1 : 0);
}

const [a, b] = process.argv.slice(2);
if (a === '--self-test') selfTest();
else if (a && b) check(a, b);
else { console.error('usage: public-text-check.mjs <base> <head> | --self-test'); process.exit(2); }
