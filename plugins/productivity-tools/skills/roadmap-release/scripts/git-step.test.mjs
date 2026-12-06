import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs';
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

    // Cleanup with --keep-branch, then without (fast-forward repo HEAD to target so safe -d accepts the merged branch)
    const clKeep = run('cleanup', '--repo', sb.repo, '--wt', wt, '--branch', 'feat/E1', '--keep-branch');
    assert.equal(clKeep.status, 0);
    assert.equal(clKeep.out.removedWorktree, true);
    assert.equal(clKeep.out.removedBranch, false);
    assert.equal(existsSync(wt), false);

    git(sb.repo, 'merge', '-q', '--ff-only', 'target');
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

test('S1 git-step: rejects flag-like or unsafe refs on --branch, --target, --ref and --from', () => {
  const sb = makeRepo();
  try {
    const wt = join(sb.base, 'wt-E1');
    const badRefs = ['--orphan', '-n', '--version', 'a..b', 'a@{0}', 'a//b', 'a/', 'a.', 'a.lock', 'a b', 'a~1', 'a^2', ''];
    for (const bad of badRefs) {
      for (const args of [
        ['setup', '--repo', sb.repo, '--wt', wt, '--branch', bad, '--target', 'target'],
        ['setup', '--repo', sb.repo, '--wt', wt, '--branch', 'feat/E1', '--target', bad],
        ['sync', '--wt', sb.repo, '--ref', bad, '--subject', 's'],
        ['sync', '--wt', sb.repo, '--ref', 'target', '--from', bad, '--subject', 's'],
        ['merge', '--intwt', sb.repo, '--branch', bad, '--subject', 's'],
        ['cleanup', '--repo', sb.repo, '--wt', wt, '--branch', bad],
      ]) {
        const r = run(...args);
        assert.equal(r.status, 2, `${args.join(' ')} (${bad})`);
        assert.equal(r.out.ok, false);
      }
    }
    assert.equal(existsSync(wt), false);
  } finally {
    sb.done();
  }
});

test('E5 git-step: cleanup preserves dirty diff and untracked files in savedPatchDir and uses safe -d unless --force-branch', () => {
  const sb = makeRepo();
  try {
    const wt = join(sb.base, 'wt-E1');
    const customDirty = join(sb.base, 'saved-dirty');
    assert.equal(run('setup', '--repo', sb.repo, '--wt', wt, '--branch', 'feat/E1', '--target', 'target').status, 0);

    // Unmerged commit + tracked edit + nested untracked file
    writeFileSync(join(wt, 'committed.txt'), 'unmerged commit\n');
    git(wt, 'add', 'committed.txt');
    git(wt, 'commit', '-q', '-m', 'E1 T1: unmerged commit');

    writeFileSync(join(wt, 'a.txt'), 'dirty tracked\n');
    mkdirSync(join(wt, 'nested'), { recursive: true });
    writeFileSync(join(wt, 'nested', 'untracked.txt'), 'keep me\n');

    // Without --force-branch, worktree is cleaned after saving patch, and unmerged branch is preserved (branch -d fails)
    const cl1 = run('cleanup', '--repo', sb.repo, '--wt', wt, '--branch', 'feat/E1', '--dirty-dir', customDirty);
    assert.equal(cl1.status, 1);
    assert.equal(cl1.out.ok, false);
    assert.equal(cl1.out.removedWorktree, true);
    assert.equal(cl1.out.removedBranch, false);
    assert.equal(cl1.out.savedPatchDir, customDirty);
    assert.equal(existsSync(wt), false);
    assert.match(readFileSync(join(customDirty, 'cleanup.patch'), 'utf8'), /dirty tracked/);
    assert.equal(readFileSync(join(customDirty, 'untracked', 'nested', 'untracked.txt'), 'utf8'), 'keep me\n');

    // Branch still exists; --force-branch deletes it
    const clForce = run('cleanup', '--repo', sb.repo, '--wt', wt, '--branch', 'feat/E1', '--force-branch');
    assert.equal(clForce.status, 0);
    assert.equal(clForce.out.ok, true);
    assert.equal(clForce.out.removedWorktree, false);
    assert.equal(clForce.out.removedBranch, true);
  } finally {
    sb.done();
  }
});

test('E5 git-step: cleanup default savedPatchDir uses git-common-dir and aborts when status or patch saving fails', () => {
  const sb = makeRepo();
  try {
    const wt = join(sb.base, 'wt-E2');
    assert.equal(run('setup', '--repo', sb.repo, '--wt', wt, '--branch', 'feat/E2', '--target', 'target').status, 0);
    writeFileSync(join(wt, 'a.txt'), 'dirty\n');

    // If --dirty-dir points to an existing regular file, saving fails -> worktree is NOT removed!
    const fileBlocker = join(sb.base, 'not-a-dir');
    writeFileSync(fileBlocker, 'blocker');
    const failSave = run('cleanup', '--repo', sb.repo, '--wt', wt, '--branch', 'feat/E2', '--dirty-dir', fileBlocker);
    assert.equal(failSave.status, 1);
    assert.equal(failSave.out.ok, false);
    assert.equal(failSave.out.removedWorktree, false);
    assert.equal(existsSync(wt), true);

    // Default patchDir under <git-common-dir>/pt-cleanup/<safeBranch>-dirty
    const ok = run('cleanup', '--repo', sb.repo, '--wt', wt, '--branch', 'feat/E2');
    assert.equal(ok.status, 0);
    assert.equal(ok.out.ok, true);
    assert.equal(ok.out.removedWorktree, true);
    assert.ok(ok.out.savedPatchDir && ok.out.savedPatchDir.includes('pt-cleanup'));
    assert.match(readFileSync(join(ok.out.savedPatchDir, 'cleanup.patch'), 'utf8'), /dirty/);

    // Corrupt index in a new worktree causes git status to fail -> aborts without removing worktree
    const wt3 = join(sb.base, 'wt-E3');
    assert.equal(run('setup', '--repo', sb.repo, '--wt', wt3, '--branch', 'feat/E3', '--target', 'target').status, 0);
    const wtGitDir = git(wt3, 'rev-parse', '--git-dir');
    writeFileSync(join(wtGitDir, 'index'), 'not-an-index');
    const failStatus = run('cleanup', '--repo', sb.repo, '--wt', wt3, '--branch', 'feat/E3');
    assert.equal(failStatus.status, 1);
    assert.equal(failStatus.out.ok, false);
    assert.equal(failStatus.out.removedWorktree, false);
    assert.equal(existsSync(wt3), true);
  } finally {
    sb.done();
  }
});

test('E5 git-step: merge conflict aborts cleanly and leaves intwt clean', () => {
  const sb = makeRepo();
  try {
    const wt = join(sb.base, 'wt-E1');
    const intwt = join(sb.base, 'wt-int');
    git(sb.repo, 'worktree', 'add', '-q', intwt, 'target');
    run('setup', '--repo', sb.repo, '--wt', wt, '--branch', 'feat/E1', '--target', 'target');
    writeFileSync(join(wt, 'a.txt'), 'feat\n');
    git(wt, 'add', 'a.txt');
    git(wt, 'commit', '-q', '-m', 'E1 T1: edit a');

    writeFileSync(join(intwt, 'a.txt'), 'target\n');
    git(intwt, 'add', 'a.txt');
    git(intwt, 'commit', '-q', '-m', 'target edit a');

    const mg = run('merge', '--intwt', intwt, '--branch', 'feat/E1', '--subject', 'merge: E1 in target');
    assert.equal(mg.status, 1);
    assert.equal(mg.out.ok, false);
    assert.equal(mg.out.clean, true);
    assert.equal(git(intwt, 'status', '--porcelain'), '');
  } finally {
    sb.done();
  }
});
