import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(here, 'git-step.mjs');

const run = (...args) => {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });
  return { status: r.status, out: r.stdout.trim() ? JSON.parse(r.stdout.trim()) : null, stderr: r.stderr };
};

const git = (cwd, ...args) => execFileSync('git', ['-C', cwd, '-c', 'user.email=t@t.invalid', '-c', 'user.name=T', ...args], { encoding: 'utf8' }).trim();

function makeRepo() {
  const base = mkdtempSync(join(tmpdir(), 'gs-'));
  const repo = join(base, 'repo');
  mkdirSync(repo, { recursive: true });
  git(repo, 'init', '-q', '-b', 'main');
  writeFileSync(join(repo, 'a.txt'), 'init\n');
  git(repo, 'add', 'a.txt');
  git(repo, 'commit', '-q', '-m', 'init');
  git(repo, 'branch', 'target');
  return { base, repo, done: () => rmSync(base, { recursive: true, force: true }) };
}

test('P1.2 git-step: --help --json prints schema and exits 0', () => {
  const r = run('--help', '--json');
  assert.equal(r.status, 0);
  assert.equal(r.out.tool, 'git-step');
  assert.deepEqual(Object.keys(r.out.commands).sort(), ['cleanup', 'merge', 'setup', 'sync']);
});

test('P1.2 git-step: setup, sync (with and without trailer), merge and cleanup lifecycle', () => {
  const sb = makeRepo();
  try {
    const wt = join(sb.base, 'wt-E1');
    const intwt = join(sb.base, 'wt-int');
    git(sb.repo, 'worktree', 'add', '-q', intwt, 'target');

    const s1 = run('setup', '--repo', sb.repo, '--wt', wt, '--branch', 'feat/E1', '--target', 'target');
    assert.equal(s1.status, 0);
    assert.equal(s1.out.ok, true);
    assert.equal(s1.out.created, true);
    assert.equal(s1.out.clean, true);
    assert.match(s1.out.head, /^[0-9a-f]{40}$/);

    // Second setup on existing worktree is idempotent (created: false)
    const s2 = run('setup', '--repo', sb.repo, '--wt', wt, '--branch', 'feat/E1', '--target', 'target');
    assert.equal(s2.status, 0);
    assert.equal(s2.out.created, false);

    // Feature commit on wt, and target commit on intwt
    writeFileSync(join(wt, 'feat.txt'), 'hello\n');
    git(wt, 'add', 'feat.txt');
    git(wt, 'commit', '-q', '-m', 'E1 T1: add feat');

    writeFileSync(join(intwt, 'target.txt'), 'upstream\n');
    git(intwt, 'add', 'target.txt');
    git(intwt, 'commit', '-q', '-m', 'upstream change');
    const tip = git(intwt, 'rev-parse', 'HEAD');

    // Sync with trailer
    const sy = run('sync', '--wt', wt, '--ref', 'target', '--subject', 'E1: sync with target', '--trailer', 'Co-Authored-By: Test <t@t.invalid>');
    assert.equal(sy.status, 0);
    assert.equal(sy.out.ok, true);
    assert.equal(sy.out.targetTip, tip);
    assert.deepEqual(sy.out.deltaFiles, ['target.txt']);
    assert.match(git(wt, 'log', '-1', '--format=%B'), /Co-Authored-By: Test/);

    // Nothing to merge when already up to date
    const sy2 = run('sync', '--wt', wt, '--ref', 'target', '--subject', 'E1: sync with target');
    assert.equal(sy2.status, 0);
    assert.equal(sy2.out.details, 'already up to date');

    // Merge into intwt without trailer
    const mg = run('merge', '--intwt', intwt, '--branch', 'feat/E1', '--subject', 'merge: E1 in target');
    assert.equal(mg.status, 0);
    assert.equal(mg.out.ok, true);
    assert.equal(mg.out.clean, true);
    assert.equal(mg.out.firstParent, tip);
    assert.equal(mg.out.secondParent, sy.out.head);
    assert.doesNotMatch(git(intwt, 'log', '-1', '--format=%B'), /Co-Authored-By/);

    // Cleanup with --keep-branch, then without
    const clKeep = run('cleanup', '--repo', sb.repo, '--wt', wt, '--branch', 'feat/E1', '--keep-branch');
    assert.equal(clKeep.status, 0);
    assert.equal(clKeep.out.removedWorktree, true);
    assert.equal(clKeep.out.removedBranch, false);
    assert.equal(existsSync(wt), false);

    const clDrop = run('cleanup', '--repo', sb.repo, '--wt', wt, '--branch', 'feat/E1');
    assert.equal(clDrop.status, 0);
    assert.equal(clDrop.out.removedWorktree, false);
    assert.equal(clDrop.out.removedBranch, true);
  } finally {
    sb.done();
  }
});

test('P1.2 git-step: conflict aborts cleanly and reports ok:false', () => {
  const sb = makeRepo();
  try {
    const wt = join(sb.base, 'wt-E1');
    run('setup', '--repo', sb.repo, '--wt', wt, '--branch', 'feat/E1', '--target', 'target');
    writeFileSync(join(wt, 'a.txt'), 'feat line\n');
    git(wt, 'add', 'a.txt');
    git(wt, 'commit', '-q', '-m', 'E1 T1: edit a');

    git(sb.repo, 'checkout', '-q', 'target');
    writeFileSync(join(sb.repo, 'a.txt'), 'target line\n');
    git(sb.repo, 'add', 'a.txt');
    git(sb.repo, 'commit', '-q', '-m', 'target edit a');
    git(sb.repo, 'checkout', '-q', 'main');

    const sy = run('sync', '--wt', wt, '--ref', 'target', '--subject', 'E1: sync');
    assert.equal(sy.status, 1);
    assert.equal(sy.out.ok, false);
    assert.equal(git(wt, 'status', '--porcelain'), '');
  } finally {
    sb.done();
  }
});
