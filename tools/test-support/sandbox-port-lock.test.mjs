// Unit test of the sandbox-port lock helper. It uses its own lock directories: no port 48731, no sandbox suite.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync, readdirSync, utimesSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, basename } from 'node:path';
import { spawnSync } from 'node:child_process';
import { withSandboxPortLock, removeIfStale } from './sandbox-port-lock.mjs';

function withRoot(fn) {
  const root = mkdtempSync(join(tmpdir(), 'port-lock-test-'));
  try { return fn(join(root, 'lock'), root); } finally { rmSync(root, { recursive: true, force: true }); }
}

const pidOf = (dir) => Number(readFileSync(join(dir, 'pid'), 'utf8'));
const deadPid = () => spawnSync(process.execPath, ['-e', '0']).pid;
const age = (dir, ms) => { const t = new Date(Date.now() - ms); utimesSync(dir, t, t); };
const leftovers = (root) => readdirSync(root).filter((n) => n !== basename(join(root, 'lock')));

test('acquire writes the owner pid and release removes the lock', () => withRoot((dir) => {
  const out = withSandboxPortLock(() => {
    assert.equal(pidOf(dir), process.pid);
    return 'value';
  }, dir);
  assert.equal(out, 'value');
  assert.equal(existsSync(dir), false);
}));

test('release also happens when fn throws', () => withRoot((dir) => {
  assert.throws(() => withSandboxPortLock(() => { throw new Error('boom'); }, dir), /boom/);
  assert.equal(existsSync(dir), false);
}));

test('nested use in one process is re-entrant and keeps the lock until the outer call ends', () => withRoot((dir) => {
  withSandboxPortLock(() => {
    withSandboxPortLock(() => assert.equal(pidOf(dir), process.pid), dir);
    assert.equal(existsSync(dir), true);
  }, dir);
  assert.equal(existsSync(dir), false);
}));

test('a lock left by a dead pid is cleaned and taken', () => withRoot((dir, root) => {
  mkdirSync(dir);
  writeFileSync(join(dir, 'pid'), String(deadPid()));
  let ran = false;
  withSandboxPortLock(() => { ran = true; assert.equal(pidOf(dir), process.pid); }, dir);
  assert.equal(ran, true);
  assert.equal(existsSync(dir), false);
  assert.deepEqual(leftovers(root), []);
}));

test('a lock without pid file is stale only after 10 s', () => withRoot((dir) => {
  mkdirSync(dir);
  removeIfStale(dir);
  assert.equal(existsSync(dir), true, 'fresh and ownerless: still being created');
  age(dir, 60_000);
  removeIfStale(dir);
  assert.equal(existsSync(dir), false);
}));

test('a lock held by a live pid for more than 120 s is stale; a recent one is not', () => withRoot((dir) => {
  mkdirSync(dir);
  writeFileSync(join(dir, 'pid'), String(process.ppid));
  removeIfStale(dir);
  assert.equal(existsSync(dir), true, 'live and recent');
  age(dir, 300_000);
  removeIfStale(dir);
  assert.equal(existsSync(dir), false, 'live but held far too long');
}));

test('release does not delete a lock that another live pid took over meanwhile', () => withRoot((dir) => {
  withSandboxPortLock(() => {
    writeFileSync(join(dir, 'pid'), String(process.ppid)); // someone else stole the lock after it went stale
  }, dir);
  assert.equal(existsSync(dir), true);
  assert.equal(pidOf(dir), process.ppid);
}));

test('a fresh lock that replaces the stale one while it is being cleaned is not deleted (ownerless)', () => withRoot((dir, root) => {
  mkdirSync(dir);
  age(dir, 60_000); // stale: no pid file for more than 10 s
  removeIfStale(dir, {
    afterCheck: () => {
      renameSync(dir, `${dir}-old`); // moved, not deleted: the new directory cannot reuse its inode number
      mkdirSync(dir); // a new owner has just created its lock and not written the pid yet
    },
  });
  rmSync(`${dir}-old`, { recursive: true });
  assert.equal(existsSync(dir), true, 'the new lock survives');
  assert.deepEqual(leftovers(root), []);
}));

test('a fresh lock that replaces the stale one while it is being cleaned is not deleted (same dead pid text)', () => withRoot((dir, root) => {
  const dead = String(deadPid());
  mkdirSync(dir);
  writeFileSync(join(dir, 'pid'), dead);
  removeIfStale(dir, {
    afterCheck: () => {
      renameSync(dir, `${dir}-old`);
      mkdirSync(dir);
      writeFileSync(join(dir, 'pid'), dead); // same owner text, different directory
    },
  });
  rmSync(`${dir}-old`, { recursive: true });
  assert.equal(existsSync(dir), true, 'the replacement lock survives');
  assert.deepEqual(leftovers(root), []);
}));
