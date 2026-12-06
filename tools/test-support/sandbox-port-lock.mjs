// Test helper (not shipped, not a test): serializes, across processes, every run of the generated sandbox's own
// suite. The sandbox ships a test (baseline.test.mjs 'sandbox-port can be bound and released') that binds
// 127.0.0.1:48731; `node --test` runs test files in separate processes, so two files that execute that suite at
// once collide with EADDRINUSE. The lock is an exclusive directory under os.tmpdir() (mkdirSync is atomic on Linux
// and on Windows), taken with retry and backoff, cleaned when stale (owner pid gone, or held far longer than a
// suite takes) and always released in finally.
import childProcess from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
import { mkdirSync, rmSync, writeFileSync, readFileSync, statSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const LOCK_DIR = join(tmpdir(), 'claude-play-sandbox-port.lock');
const STALE_MS = 120_000; // a sandbox suite takes seconds; a live owner past this is hung
const NO_OWNER_MS = 10_000; // a lock directory that never got its pid file (owner died between mkdir and write)
const WAIT_MS = 600_000;

const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

const alive = (pid) => {
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
};

function ownerOf(dir) {
  try {
    const pid = Number(readFileSync(join(dir, 'pid'), 'utf8'));
    return Number.isInteger(pid) && pid > 0 ? pid : null;
  } catch { return null; }
}

// Removes the lock when its owner is gone or it has been held too long. The directory is first renamed to a unique
// name, so only one cleaner wins and a lock taken meanwhile by someone else is not deleted by a late cleaner.
function removeIfStale(dir) {
  let age;
  try { age = Date.now() - statSync(dir).mtimeMs; } catch { return; }
  const pid = ownerOf(dir);
  const stale = pid === null ? age > NO_OWNER_MS : !alive(pid) || age > STALE_MS;
  if (!stale) return;
  const grave = `${dir}.stale-${process.pid}-${Date.now()}`;
  try { renameSync(dir, grave); } catch { return; }
  if (ownerOf(grave) !== pid) {
    // took a lock that was not the stale one: put it back if the name is free, otherwise drop it
    try { renameSync(grave, dir); return; } catch { /* the name is taken again: nothing left to protect */ }
  }
  rmSync(grave, { recursive: true, force: true });
}

let depth = 0;

// Runs fn (synchronous) while holding the cross-process lock. Re-entrant inside one process.
export function withSandboxPortLock(fn, dir = LOCK_DIR) {
  if (depth > 0) return fn();
  const start = Date.now();
  for (let attempt = 0; ; attempt++) {
    try {
      mkdirSync(dir);
      break;
    } catch (e) {
      if (e.code !== 'EEXIST' && e.code !== 'EPERM' && e.code !== 'EACCES') throw e;
      removeIfStale(dir);
      if (Date.now() - start > WAIT_MS) throw new Error(`sandbox-port lock still held after ${WAIT_MS} ms: ${dir}`);
      sleep(Math.min(250, 15 * (attempt + 1)) + Math.floor(Math.random() * 15));
    }
  }
  depth++;
  try {
    writeFileSync(join(dir, 'pid'), String(process.pid));
    return fn();
  } finally {
    depth--;
    rmSync(dir, { recursive: true, force: true });
  }
}

const isWholeSuite = (args) => Array.isArray(args) && args.length === 1 && args[0] === '--test';

// Makes every `node --test` (no file arguments: the whole sandbox suite) started through spawnSync in this process
// take the lock, whatever test or library function starts it. Call once, at the top of a test file.
export function serializeSandboxSuites() {
  if (childProcess.spawnSync.serializesSandboxSuites) return;
  const real = childProcess.spawnSync;
  const wrapped = function spawnSync(command, args, ...rest) {
    if (isWholeSuite(args)) return withSandboxPortLock(() => real.call(this, command, args, ...rest));
    return real.call(this, command, args, ...rest);
  };
  wrapped.serializesSandboxSuites = true;
  childProcess.spawnSync = wrapped;
  syncBuiltinESMExports();
}
