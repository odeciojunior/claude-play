#!/usr/bin/env node
// Commits the files of one plan step and prints one JSON line, so that the coordinator makes a single runner call per step.
// Usage: node commit-step.mjs --root <dir> --subject <subject> --grep <regex> -- <files...>
// Exit 0: {"ok":true,"sha","subject","committed"}; subject is null when the sha is HEAD (the files matched an earlier commit).
// Exit 1: {"ok":false,"stage":"status|add|commit|log|head","error"}. Exit 2: wrong usage, no git command runs.
import { spawnSync } from 'node:child_process';

const SUBJECT_CAP = 300;
const ERROR_CAP = 400;
const SHA = /^[0-9a-f]{40,64}$/;

function usage() {
  process.stderr.write('usage: node commit-step.mjs --root <dir> --subject "<plan id> T<n>: <title>" --grep <regex> -- <files...>\n');
  process.exit(2);
}

function print(line, exit) {
  process.stdout.write(`${JSON.stringify(line)}\n`);
  process.exitCode = exit;
}

function parseArgs(argv) {
  const at = argv.indexOf('--');
  if (at < 0) usage();
  const o = { files: argv.slice(at + 1) };
  for (let i = 0; i < at; i += 2) {
    const name = /^--(root|subject|grep)$/.exec(argv[i]);
    if (!name || i + 1 >= at) usage();
    o[name[1]] = argv[i + 1];
  }
  const prefix = /^.*? T\d+:/.exec(o.subject || '');
  if (!o.root || !o.grep || !prefix || o.files.length === 0) usage();
  return { ...o, prefix: prefix[0] };
}

function run({ root, subject, grep, files, prefix }) {
  const git = (stage, args, globals = []) => {
    const r = spawnSync('git', [...globals, '-C', root, ...args], { encoding: 'utf8', maxBuffer: 1024 * 1024 * 64 });
    if (r.status === 0) return r.stdout;
    const text = `${r.stderr || ''}${r.stdout || ''}${r.error ? r.error.message : ''}`.trim();
    throw Object.assign(new Error(text.slice(-ERROR_CAP)), { stage });
  };
  // The listed files are names, never globs: `a[1].txt` must not also match `a1.txt`.
  const onFiles = (stage, args) => git(stage, args, ['--literal-pathspecs']);
  const dirty = onFiles('status', ['status', '--porcelain', '--', ...files]).trim() !== '';
  if (dirty) {
    onFiles('add', ['add', '--', ...files]);
    onFiles('commit', ['commit', '-m', subject, '--', ...files]);
  }
  // --grep also matches lines of the body: only a commit whose subject starts with the prefix of the step is its commit.
  const line = git('log', ['log', '-1', '--format=%H %s', '--grep', grep]).split(/\r?\n/)[0].trim();
  const space = line.indexOf(' ');
  const found = space > 0 && SHA.test(line.slice(0, space)) && line.slice(space + 1).startsWith(prefix);
  if (found) return { ok: true, sha: line.slice(0, space), subject: line.slice(space + 1, space + 1 + SUBJECT_CAP), committed: dirty };
  if (dirty) throw Object.assign(new Error(`the new commit was not found by its subject "${prefix}"`), { stage: 'log' });
  return { ok: true, sha: git('head', ['rev-parse', 'HEAD']).trim(), subject: null, committed: false };
}

const options = parseArgs(process.argv.slice(2));
try {
  print(run(options), 0);
} catch (e) {
  print({ ok: false, stage: e.stage, error: String(e.message).slice(-ERROR_CAP) }, 1);
}
