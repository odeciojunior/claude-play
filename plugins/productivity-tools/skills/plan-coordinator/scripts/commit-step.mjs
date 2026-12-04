#!/usr/bin/env node
// Commits the files of one plan step, or of several steps with their commit events, and prints one JSON line, so that the coordinator makes a single runner call.
// Usage (one step): node commit-step.mjs --root <dir> --subject <subject> --grep <regex> [--body <text>] -- <files...>
// Exit 0: {"ok":true,"sha","subject","committed"}; subject is null when the sha is HEAD (the files matched an earlier commit).
// Exit 1: {"ok":false,"stage":"status|add|commit|log|head","error"}.
// Usage (batch): node commit-step.mjs --root <dir> --batch <load> --progress <progress.mjs> --state <progress.json> --nonce <n>
// <load> is the URI-encoded JSON of { expect, events, at, body, steps: [{ n, subject, grep, files }], digest }, digest = fnv1a of the rest.
// The steps are committed in ascending order of n up to the first failure; then progress.mjs applies the events received plus one commit event per committed step.
// Prints {"ok","commits":[{"n","sha","subject","committed"}],"failed":{"n","stage","error"}|null,"apply"}; subject is cut to the prefix of the step,
// apply is the signed line of progress.mjs (null: nothing to apply, no JSON from it, or the line would pass the copy limit). Exit 0 when ok, 1 when not.
// Usage (sweep): node commit-step.mjs --root <dir> --dirty <load>, <load> the URI-encoded JSON of [{ n, files }]. One git status over all the files;
// prints {"ok":true,"dirty":[n...]}, the steps that list a changed path (both paths of a rename), or {"ok":false,"stage":"status","error"} with exit 1.
// Exit 2, in every mode: wrong usage, no git command runs.
import { spawnSync } from 'node:child_process';
import { canon, fnv1a, utf8Length, MAX_COPY_BYTES } from '../../../lib/plan-digest.mjs';

const SUBJECT_CAP = 300;
const ERROR_CAP = 400;
const SHA = /^[0-9a-f]{40,64}$/;

function usage() {
  process.stderr.write('usage: node commit-step.mjs --root <dir> --subject "<plan id> T<n>: <title>" --grep <regex> [--body <text>] -- <files...>\n'
    + '       node commit-step.mjs --root <dir> --batch <load> --progress <progress.mjs> --state <progress.json> --nonce <n>\n'
    + '       node commit-step.mjs --root <dir> --dirty <load>\n');
  process.exit(2);
}

function print(line, exit) {
  process.stdout.write(`${JSON.stringify(line)}\n`);
  process.exitCode = exit;
}

// `--name value` pairs, every name in the list.
function pairs(argv, names) {
  const o = {};
  for (let i = 0; i < argv.length; i += 2) {
    const name = argv[i].slice(2);
    if (!argv[i].startsWith('--') || !names.includes(name) || i + 1 >= argv.length) usage();
    o[name] = argv[i + 1];
  }
  return o;
}

const filled = (v) => typeof v === 'string' && v !== '';
const fileList = (v) => Array.isArray(v) && v.length > 0 && v.every(filled);

// One step ready for run(), or wrong usage.
function stepOf(o) {
  const prefix = /^.*? T\d+:/.exec(o.subject || '');
  if (!filled(o.root) || !filled(o.grep) || !prefix || !fileList(o.files)) usage();
  return { ...o, prefix: prefix[0] };
}

// A URI-encoded JSON argument, or wrong usage.
function decoded(text) {
  try {
    return JSON.parse(decodeURIComponent(text));
  } catch {
    return usage();
  }
}

// The load of the batch: a wrong copy of the command must not commit anything, so it carries its own digest.
function loadOf(text) {
  const load = decoded(text);
  if (!load || typeof load !== 'object' || Array.isArray(load)) usage();
  const { digest, ...rest } = load;
  if (digest !== fnv1a(JSON.stringify(canon(rest)))) usage();
  if (!filled(rest.expect) || !filled(rest.at) || typeof rest.body !== 'string' || !Array.isArray(rest.events)) usage();
  if (!Array.isArray(rest.steps) || rest.steps.length === 0 || !rest.steps.every((s) => s && Number.isInteger(s.n))) usage();
  return rest;
}

function parseArgs(argv) {
  const at = argv.indexOf('--');
  if (at >= 0) return { step: stepOf({ ...pairs(argv.slice(0, at), ['root', 'subject', 'grep', 'body']), files: argv.slice(at + 1) }) };
  if (argv.includes('--dirty')) {
    const { root, dirty } = pairs(argv, ['root', 'dirty']);
    const steps = filled(dirty) ? decoded(dirty) : null;
    if (!filled(root) || !Array.isArray(steps) || steps.length === 0 || !steps.every((s) => s && Number.isInteger(s.n) && fileList(s.files))) usage();
    return { sweep: { root, steps } };
  }
  const o = pairs(argv, ['root', 'batch', 'progress', 'state', 'nonce']);
  if (![o.root, o.batch, o.progress, o.state, o.nonce].every(filled)) usage();
  const load = loadOf(o.batch);
  const steps = load.steps
    .map((s) => stepOf({ root: o.root, subject: s.subject, grep: s.grep, files: s.files, body: load.body, n: s.n }))
    .sort((a, b) => a.n - b.n);
  return { batch: { ...o, load, steps } };
}

// git in root; a failure throws with the stage.
function gitIn(root, stage, args, globals = []) {
  const r = spawnSync('git', [...globals, '-C', root, ...args], { encoding: 'utf8', maxBuffer: 1024 * 1024 * 64 });
  if (r.status === 0) return r.stdout;
  const text = `${r.stderr || ''}${r.stdout || ''}${r.error ? r.error.message : ''}`.trim();
  throw Object.assign(new Error(text.slice(-ERROR_CAP)), { stage });
}

// The listed files are names, never globs: `a[1].txt` must not also match `a1.txt`.
const LITERAL = ['--literal-pathspecs'];

function run({ root, subject, body, grep, files, prefix }) {
  const git = (stage, args, globals) => gitIn(root, stage, args, globals);
  const onFiles = (stage, args) => git(stage, args, LITERAL);
  const dirty = onFiles('status', ['status', '--porcelain', '--', ...files]).trim() !== '';
  if (dirty) {
    onFiles('add', ['add', '--', ...files]);
    onFiles('commit', ['commit', '-m', subject, ...(body ? ['-m', body] : []), '--', ...files]);
  }
  // --grep also matches lines of the body: only a commit whose subject starts with the prefix of the step is its commit.
  const line = git('log', ['log', '-1', '--format=%H %s', '--grep', grep]).split(/\r?\n/)[0].trim();
  const space = line.indexOf(' ');
  const found = space > 0 && SHA.test(line.slice(0, space)) && line.slice(space + 1).startsWith(prefix);
  if (found) return { ok: true, sha: line.slice(0, space), subject: line.slice(space + 1, space + 1 + SUBJECT_CAP), committed: dirty };
  if (dirty) throw Object.assign(new Error(`the new commit was not found by its subject "${prefix}"`), { stage: 'log' });
  return { ok: true, sha: git('head', ['rev-parse', 'HEAD']).trim(), subject: null, committed: false };
}

const failureOf = (e) => ({ stage: e.stage, error: String(e.message).slice(-ERROR_CAP) });

// The signed line of progress.mjs apply, or null if the child printed no JSON.
function applyEventsOf({ progress, state, nonce }, expect, events) {
  const rest = { expect, events };
  const payload = encodeURIComponent(JSON.stringify({ ...rest, digest: fnv1a(JSON.stringify(canon(rest))) }));
  const r = spawnSync(process.execPath, [progress, 'apply', state, '--events', payload, '--nonce', nonce, '--json'], { encoding: 'utf8', maxBuffer: 1024 * 1024 * 64 });
  try {
    const out = JSON.parse(r.stdout);
    return out && typeof out === 'object' ? out : null;
  } catch {
    return null;
  }
}

function runBatch(batch) {
  const { load } = batch;
  const commits = [];
  let failed = null;
  for (const step of batch.steps) {
    try {
      const r = run(step);
      // A found subject starts with the prefix, so cut to its size it is the prefix: taken from the step, since run() caps the subject at SUBJECT_CAP.
      commits.push({ n: step.n, sha: r.sha, subject: r.subject === null ? null : step.prefix, committed: r.committed });
    } catch (e) {
      failed = { n: step.n, ...failureOf(e) };
      break;
    }
  }
  const events = [...load.events, ...commits.map((c) => ({ type: 'commit', step: c.n, sha: c.sha, at: load.at }))];
  const apply = events.length === 0 ? null : applyEventsOf(batch, load.expect, events);
  const ok = !failed && (events.length === 0 || apply?.ok === true);
  const line = { ok, commits, failed, apply };
  // The coordinator needs the commits: the apply object, of unbounded size, is dropped and the state is read again.
  if (utf8Length(JSON.stringify(line)) > MAX_COPY_BYTES) line.apply = null;
  print(line, ok ? 0 : 1);
}

// The paths of `git status --porcelain -z`: "XY path" entries; a rename or copy is followed by its source path, bare.
function changedPaths(text) {
  const fields = text.split('\0');
  const paths = new Set();
  for (let i = 0; i < fields.length; i++) {
    if (fields[i] === '') continue;
    paths.add(fields[i].slice(3));
    if (/[RC]/.test(fields[i].slice(0, 2))) paths.add(fields[++i]);
  }
  return paths;
}

function runSweep({ root, steps }) {
  // Every untracked file by name: a folder summed up in one entry would match no listed file.
  const args = ['status', '--porcelain', '-z', '--untracked-files=all', '--', ...new Set(steps.flatMap((s) => s.files))];
  const changed = changedPaths(gitIn(root, 'status', args, LITERAL));
  const dirty = steps.filter((s) => s.files.some((f) => changed.has(f))).map((s) => s.n);
  print({ ok: true, dirty: [...new Set(dirty)].sort((a, b) => a - b) }, 0);
}

const options = parseArgs(process.argv.slice(2));
if (options.batch) {
  runBatch(options.batch);
} else {
  try {
    if (options.sweep) runSweep(options.sweep);
    else print(run(options.step), 0);
  } catch (e) {
    print({ ok: false, ...failureOf(e) }, 1);
  }
}
