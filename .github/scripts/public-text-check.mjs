#!/usr/bin/env node
// The public-text check. It reads what a pull request adds (lines, each commit's
// own lines too, file names, commit messages, authors, its branch name, title and
// description) and fails when any of it is something this repository must never
// hold. Old text is not judged.
//
// It never prints the text it matched, only where it is and which rule it broke,
// so that the log stays clean too.
//
//   node .github/scripts/public-text-check.mjs <base> <head>   check a range of commits
//   node .github/scripts/public-text-check.mjs --self-test     prove the rules
//
// Environment:
//   GITHUB_EVENT_PATH    the event file GitHub writes. The pull request's title,
//                        description and branch name are read from it, because
//                        GitHub prints a step's environment in the public log.
//   PR_TITLE, PR_BODY    the same text for a try on your own machine
//   PUBLIC_CHECK_WORDS   the private list, one word or /regex/ a line. It comes
//                        from a repository secret and is never written in a file.
//   PUBLIC_CHECK_EMAILS  more addresses a commit may use, one a line, from a
//                        repository secret too.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

/** Rules that are safe to read in public: each names a shape, not a private word. */
const RULES = [
  ['a key or token', /AKIA[0-9A-Z]{16}|ASIA[0-9A-Z]{16}/],
  ['a key or token', /gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{20,}/],
  ['a key or token', /sk-[A-Za-z0-9_-]{20,}|xox[abpsr]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{35}/],
  ['a key or token', /npm_[A-Za-z0-9]{36}|glpat-[A-Za-z0-9_-]{20}|eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/],
  ['a private key', /-----BEGIN [A-Z ]*PRIVATE KEY/],
  ['a webhook address', /hooks\.slack\.com\/services\/|discord(app)?\.com\/api\/webhooks\//],
  ['a password or secret written out', /(password|passwd|secret|api[_-]?key|auth[_-]?token)["']?\s*[:=]\s*["'][^"'$<{\s]{8,}["']/i],
  ['a link to a private chat, thread, session or page', /claude\.ai\/(code\/)?(project|session|artifact|chat|share|public)s?[/_]/i],
  ['a "Requested by" line', /Requested by \*\*/],
  ['a session trailer', /^\s*Claude-Session:/i],
];

/** The only addresses a commit's author or committer may use, apart from PUBLIC_CHECK_EMAILS. */
const COMMIT_EMAIL = /^([0-9]+\+)?[A-Za-z0-9-]+@users\.noreply\.github\.com$|^noreply@github\.com$/i;
/** Addresses that may appear in text, such as a co-author line. */
const ALLOWED_EMAIL = /^([0-9]+\+)?[A-Za-z0-9-]+@users\.noreply\.github\.com$|^noreply@github\.com$|^noreply@anthropic\.com$|@example\.(com|org|net)$/i;
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
/** Files whose lines are machine-made and full of package authors. */
const NO_EMAIL_RULE = /(^|\/)package-lock\.json$/;
/** The one place a private word may stand: the plugin setting. */
const WORDS_EXEMPT = /^\.claude\/settings\.json$/;

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The private list as regexes. A plain word matches whole words, whatever the case. */
export function privateWords(text = '') {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => {
      const asRegex = /^\/(.+)\/([a-z]*)$/.exec(line);
      if (asRegex) return new RegExp(asRegex[1], asRegex[2].includes('i') ? 'i' : '');
      return new RegExp(`(^|[^A-Za-z0-9])${escape(line)}($|[^A-Za-z0-9])`, 'i');
    });
}

/** The extra addresses a commit may use, in lower case. */
export function extraEmails(text = '') {
  return text.split(/\r?\n/).map((line) => line.trim().toLowerCase()).filter(Boolean);
}

/** May a commit's author or committer use this address? */
export function commitEmailAllowed(email, extra) {
  return COMMIT_EMAIL.test(email) || extra.includes(email.toLowerCase());
}

/** What one line of text breaks. `file` is where it stands, or null for a message. */
export function problemsIn(line, file, words, extra = []) {
  const found = [];
  for (const [name, re] of RULES) if (re.test(line)) found.push(name);
  if (!(file && NO_EMAIL_RULE.test(file))) {
    for (const address of line.match(EMAIL) ?? []) {
      if (!ALLOWED_EMAIL.test(address) && !extra.includes(address.toLowerCase())) { found.push('an email address'); break; }
    }
  }
  if (!(file && WORDS_EXEMPT.test(file)) && words.some((re) => re.test(line))) {
    found.push('a word on the private list');
  }
  return [...new Set(found)];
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
  const words = privateWords(process.env.PUBLIC_CHECK_WORDS);
  const extra = extraEmails(process.env.PUBLIC_CHECK_EMAILS);
  const problems = [];
  const report = (where, line, file = null) => {
    for (const what of problemsIn(line, file, words, extra)) problems.push(`${where}: ${what}`);
  };

  // A file name that breaks a rule is not printed either.
  const place = (file) => (problemsIn(file, null, words, extra).length ? 'a file whose name is not shown' : file);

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

  const names = git('log', '--name-only', '--diff-filter=AR', '--format=', `${base}..${head}`)
    + git('diff', '--name-only', '--diff-filter=AR', `${base}...${head}`);
  for (const file of new Set(names.split('\n').filter(Boolean))) report('the name of a new file', file);

  for (const sha of git('rev-list', `${base}..${head}`).split('\n').filter(Boolean)) {
    const short = sha.slice(0, 7);
    const [an, ae, cn, ce, ...body] = git('show', '-s', '--format=%an%n%ae%n%cn%n%ce%n%B', sha).split('\n');
    for (const [role, name, email] of [['author', an, ae], ['committer', cn, ce]]) {
      if (!commitEmailAllowed(email, extra)) problems.push(`commit ${short}: the ${role}'s address is not an allowed one`);
      if (words.some((re) => re.test(name))) problems.push(`commit ${short}: the ${role}'s name is on the private list`);
    }
    body.forEach((line, i) => report(`commit ${short}, message line ${i + 1}`, line));
  }

  const pr = pullRequestText();
  report('the branch name', pr.branch);
  report('the pull request title', pr.title);
  pr.body.split('\n').forEach((line, i) => report(`the pull request description, line ${i + 1}`, line));

  if (!words.length) {
    console.log('::notice::The private word list is not set (PUBLIC_CHECK_WORDS), so only the built-in rules ran.');
  }
  if (problems.length) {
    console.log(`The public-text check found ${problems.length} problem(s). The text itself is not shown here.`);
    for (const p of [...new Set(problems)]) console.log(`::error::${p}`);
    console.log('Fix each one (reword it, or amend the commit) and push again. See CLAUDE.md, "Public text".');
    process.exit(1);
  }
  console.log('The public-text check passed: nothing this pull request adds is on the list.');
}

function selfTest() {
  const words = privateWords('# a comment\nOakfield\n/acme[- ]corp/i\n');
  const j = (...parts) => parts.join('');
  const cases = [
    ['plain game text', 'The coach leaves in 30 s', null, []],
    ['a token', j('token ', 'ghp_', 'a'.repeat(36)), null, ['a key or token']],
    ['a private key', j('-----BEGIN RSA ', 'PRIVATE KEY-----'), null, ['a private key']],
    ['a session link', j('https://claude', '.ai/code/', 'session_01ABC'), null, ['a link to a private chat, thread, session or page']],
    ['a project link', j('https://claude', '.ai/code/', 'project/chan_1?thread=x'), null, ['a link to a private chat, thread, session or page']],
    ['a private page', j('https://claude', '.ai/artifact/', 'abc'), null, ['a link to a private chat, thread, session or page']],
    ['a private page under code', j('https://claude', '.ai/code/', 'artifact/abc'), null, ['a link to a private chat, thread, session or page']],
    ['the tool\'s own footer', '_Generated by [Claude Code](https://claude.ai/code)_', null, []],
    ['a requested-by line', j('_Requested by ', '**Someone**_'), null, ['a "Requested by" line']],
    ['a session trailer', j('Claude-', 'Session: x'), null, ['a session trailer']],
    ['a password', j('pass', 'word = "hunter2hunter2"'), null, ['a password or secret written out']],
    ['an address', j('write to someone', '@', 'mail.test'), null, ['an email address']],
    ['a no-reply address', 'Co-Authored-By: Claude <noreply@anthropic.com>', null, []],
    ['an address in the lock file', j('"email": "dev', '@', 'pkg.test"'), 'package-lock.json', []],
    ['a private word', 'as oakfield said', null, ['a word on the private list']],
    ['a private word inside another', 'the oakfields road', null, []],
    ['a private regex', 'made at Acme Corp', null, ['a word on the private list']],
    ['a private word in the plugin setting', '"repo": "x/oakfield"', '.claude/settings.json', []],
  ];
  let failed = 0;
  for (const [name, line, file, want] of cases) {
    const got = problemsIn(line, file, words);
    if (JSON.stringify(got) !== JSON.stringify(want)) { failed++; console.log(`FAIL ${name}: got ${JSON.stringify(got)}`); }
  }
  const extra = extraEmails(j('Owner', '@', 'Public.test\n'));
  const emailCases = [
    ['1+someone@users.noreply.github.com', true], ['noreply@github.com', true],
    ['noreply@anthropic.com', false], [j('a', '@', 'b.test'), false], [j('owner', '@', 'public.test'), true],
  ];
  for (const [email, want] of emailCases) {
    if (commitEmailAllowed(email, extra) !== want) { failed++; console.log(`FAIL commit address case ${emailCases.findIndex((c) => c[0] === email) + 1}`); }
  }
  // An added line that looks like a diff header is still a line, and hides nothing after it.
  const diff = ['commit 0123456789', 'diff --git a/x b/x', '--- a/x', '+++ b/x', '@@ -0,0 +1,2 @@', '+++ y', '+z'].join('\n');
  const lines = addedLines(diff).map((l) => `${l.commit} ${l.file}:${l.n} ${l.text}`);
  if (lines.join('|') !== '0123456 x:1 ++ y|0123456 x:2 z') { failed++; console.log('FAIL reading a diff'); }
  console.log(failed ? `${failed} self-test(s) failed` : `${cases.length + emailCases.length + 1} self-tests passed`);
  process.exit(failed ? 1 : 0);
}

const [a, b] = process.argv.slice(2);
if (a === '--self-test') selfTest();
else if (a && b) check(a, b);
else { console.error('usage: public-text-check.mjs <base> <head> | --self-test'); process.exit(2); }
