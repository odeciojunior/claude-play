#!/usr/bin/env node
// Deterministic composite git helper (setup, sync, merge, cleanup) returning single-line JSON.
// Contract:
//   - Used by orchestrate.mjs / CLI automation (roadmap-release.js keeps its own pinned LLM prompts).
//   - Validates all branch/ref names against leading '-' and git metacharacters (safeRef) and resolves path flags.
//   - Conflict-abort semantics: sync and merge abort failed merges (`git merge --abort`) and return ok:false (exit 1).
//   - Safe cleanup: aborts if `git status` fails, saves `git diff --binary HEAD` + untracked files into
//     `--dirty-dir` or `<git-common-dir>/pt-cleanup/<safeBranch>-dirty` before removing a dirty worktree,
//     and uses safe merged-only `git branch -d` by default unless `--force-branch` is explicitly passed.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SHA_RE = /^[0-9a-f]{40,64}$/;

export function safeRef(v) {
  if (typeof v !== 'string' || v === '') return false;
  if (v.startsWith('-')) return false;
  if (v.includes('..') || v.includes('@{') || v.includes('//')) return false;
  if (v.endsWith('/') || v.endsWith('.') || v.endsWith('.lock')) return false;
  if (/[\x00-\x1f\x7f\s~^:?*[\\]/.test(v)) return false;
  return true;
}

const isNonEmptyStr = (v) => typeof v === 'string' && v.trim() !== '';

const SCHEMA = {
  tool: 'git-step',
  commands: {
    setup: { flags: ['--repo', '--wt', '--branch', '--target'], output: ['tool', 'command', 'ok', 'head', 'created', 'clean', 'error'] },
    sync: { flags: ['--wt', '--ref', '--subject', '--trailer', '--from', '--rr', '--dir'], output: ['tool', 'command', 'ok', 'headBefore', 'head', 'targetTip', 'conflictsResolved', 'deltaFiles', 'record', 'details'] },
    merge: { flags: ['--intwt', '--branch', '--subject', '--trailer'], output: ['tool', 'command', 'ok', 'mergeCommit', 'firstParent', 'secondParent', 'conflicts', 'clean', 'details'] },
    cleanup: { flags: ['--repo', '--wt', '--branch', '--keep-branch', '--force-branch', '--dirty-dir'], output: ['tool', 'command', 'ok', 'removedWorktree', 'removedBranch', 'savedPatchDir', 'details'] },
  },
};

function out(obj, code = 0) {
  process.stdout.write(`${JSON.stringify(obj)}\n`);
  process.exitCode = code;
}

function git(cwd, args) {
  try {
    const stdout = execFileSync('git', ['-C', cwd, ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { ok: true, stdout: stdout.trim(), stderr: '' };
  } catch (e) {
    return {
      ok: false,
      stdout: String(e.stdout ?? '').trim(),
      stderr: String(e.stderr ?? e.message ?? '').trim(),
    };
  }
}

function parseFlags(argv) {
  const flags = {};
  const boolFlags = new Set(['--keep-branch', '--force-branch', '--help', '--json']);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) return { error: `unexpected argument: ${a}` };
    const k = a.slice(2);
    if (boolFlags.has(a)) {
      flags[k] = true;
    } else {
      if (i + 1 >= argv.length) return { error: `missing value for ${a}` };
      flags[k] = argv[++i];
    }
  }
  return { flags };
}

function runSetup(f) {
  if (!isNonEmptyStr(f.repo) || !isNonEmptyStr(f.wt) || !isNonEmptyStr(f.branch) || !isNonEmptyStr(f.target)) {
    return out({ tool: 'git-step', command: 'setup', ok: false, error: 'missing required flags: --repo --wt --branch --target' }, 2);
  }
  if (!safeRef(f.branch)) return out({ tool: 'git-step', command: 'setup', ok: false, error: `invalid --branch: ${f.branch}` }, 2);
  if (!safeRef(f.target)) return out({ tool: 'git-step', command: 'setup', ok: false, error: `invalid --target: ${f.target}` }, 2);
  const repo = resolve(f.repo);
  const wt = resolve(f.wt);
  let created = false;
  if (!existsSync(wt)) {
    const hasBranch = git(repo, ['show-ref', '--verify', '--quiet', `refs/heads/${f.branch}`]).ok;
    const args = hasBranch
      ? ['worktree', 'add', wt, f.branch]
      : ['worktree', 'add', '-b', f.branch, wt, f.target];
    const r = git(repo, args);
    if (!r.ok) return out({ tool: 'git-step', command: 'setup', ok: false, head: '', created: false, clean: false, error: r.stderr || r.stdout || 'worktree add failed' }, 1);
    created = true;
  }
  const h = git(wt, ['rev-parse', 'HEAD']);
  const st = git(wt, ['status', '--porcelain']);
  if (!h.ok || !SHA_RE.test(h.stdout)) {
    return out({ tool: 'git-step', command: 'setup', ok: false, head: '', created, clean: false, error: h.stderr || 'rev-parse HEAD failed' }, 1);
  }
  return out({ tool: 'git-step', command: 'setup', ok: true, head: h.stdout, created, clean: st.ok && st.stdout === '' });
}

function runSync(f) {
  if (!isNonEmptyStr(f.wt) || !isNonEmptyStr(f.ref) || !isNonEmptyStr(f.subject)) {
    return out({ tool: 'git-step', command: 'sync', ok: false, error: 'missing required flags: --wt --ref --subject' }, 2);
  }
  if (!safeRef(f.ref)) return out({ tool: 'git-step', command: 'sync', ok: false, error: `invalid --ref: ${f.ref}` }, 2);
  if (f.from !== undefined && !safeRef(f.from)) return out({ tool: 'git-step', command: 'sync', ok: false, error: `invalid --from: ${f.from}` }, 2);
  if (f.rr !== undefined && !isNonEmptyStr(f.rr)) return out({ tool: 'git-step', command: 'sync', ok: false, error: 'invalid --rr: empty' }, 2);
  if (f.dir !== undefined && !isNonEmptyStr(f.dir)) return out({ tool: 'git-step', command: 'sync', ok: false, error: 'invalid --dir: empty' }, 2);
  const wt = resolve(f.wt);
  const hb = git(wt, ['rev-parse', 'HEAD']);
  const tip = git(wt, ['rev-parse', f.ref]);
  if (!hb.ok || !tip.ok) return out({ tool: 'git-step', command: 'sync', ok: false, headBefore: hb.stdout || '', head: '', targetTip: tip.stdout || '', conflictsResolved: 0, deltaFiles: [], record: '', details: hb.stderr || tip.stderr || 'rev-parse failed' }, 1);

  const mbBase = f.from ? null : git(wt, ['merge-base', hb.stdout, tip.stdout]);
  const from = f.from || (mbBase && mbBase.ok && mbBase.stdout ? mbBase.stdout : hb.stdout);
  const deltaR = git(wt, ['diff', '--name-only', `${from}..${f.ref}`, '--']);
  const deltaFiles = deltaR.ok && deltaR.stdout ? deltaR.stdout.split(/\r?\n/).filter(Boolean) : [];
  const mb = git(wt, ['merge-base', '--is-ancestor', tip.stdout, hb.stdout]);
  const conflictsResolved = 0;
  let head = hb.stdout;

  if (!mb.ok) {
    const mergeArgs = ['merge', '--no-ff', '-m', f.subject];
    if (f.trailer) mergeArgs.push('-m', f.trailer);
    mergeArgs.push('--', f.ref);
    const mg = git(wt, mergeArgs);
    if (!mg.ok) {
      git(wt, ['merge', '--abort']);
      return out({ tool: 'git-step', command: 'sync', ok: false, headBefore: hb.stdout, head: hb.stdout, targetTip: tip.stdout, conflictsResolved: 0, deltaFiles, record: '', details: mg.stderr || mg.stdout || 'merge conflict' }, 1);
    }
    const ha = git(wt, ['rev-parse', 'HEAD']);
    head = ha.ok ? ha.stdout : hb.stdout;
  }

  let record = '';
  if (f.rr && f.dir) {
    try {
      record = execFileSync(process.execPath, [resolve(f.rr), 'key', wt, f.dir, f.ref], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
    } catch {
      record = '';
    }
  }
  return out({ tool: 'git-step', command: 'sync', ok: true, headBefore: hb.stdout, head, targetTip: tip.stdout, conflictsResolved, deltaFiles, record, details: mb.ok ? 'already up to date' : 'merged' });
}

function runMerge(f) {
  if (!isNonEmptyStr(f.intwt) || !isNonEmptyStr(f.branch) || !isNonEmptyStr(f.subject)) {
    return out({ tool: 'git-step', command: 'merge', ok: false, error: 'missing required flags: --intwt --branch --subject' }, 2);
  }
  if (!safeRef(f.branch)) return out({ tool: 'git-step', command: 'merge', ok: false, error: `invalid --branch: ${f.branch}` }, 2);
  const intwt = resolve(f.intwt);
  const mergeArgs = ['merge', '--no-ff', '-m', f.subject];
  if (f.trailer) mergeArgs.push('-m', f.trailer);
  mergeArgs.push('--', f.branch);
  const mg = git(intwt, mergeArgs);
  if (!mg.ok) {
    git(intwt, ['merge', '--abort']);
    const st = git(intwt, ['status', '--porcelain']);
    return out({ tool: 'git-step', command: 'merge', ok: false, mergeCommit: '', firstParent: '', secondParent: '', conflicts: 0, clean: st.ok && st.stdout === '', details: mg.stderr || mg.stdout || 'merge failed' }, 1);
  }
  const mc = git(intwt, ['rev-parse', 'HEAD']);
  const p1 = git(intwt, ['rev-parse', 'HEAD^1']);
  const p2 = git(intwt, ['rev-parse', 'HEAD^2']);
  const st = git(intwt, ['status', '--porcelain']);
  return out({
    tool: 'git-step', command: 'merge', ok: true,
    mergeCommit: mc.ok ? mc.stdout : '',
    firstParent: p1.ok ? p1.stdout : '',
    secondParent: p2.ok ? p2.stdout : '',
    conflicts: 0,
    clean: st.ok && st.stdout === '',
    details: 'merged',
  });
}

function saveDirtyState(repo, wt, branch, dirtyDirOpt) {
  let patchDir;
  if (dirtyDirOpt) {
    patchDir = resolve(dirtyDirOpt);
  } else {
    const cd = git(repo, ['rev-parse', '--path-format=absolute', '--git-common-dir']);
    if (!cd.ok || !cd.stdout) throw new Error(cd.stderr || 'cannot resolve git common dir');
    const safeBranch = branch.replace(/[^A-Za-z0-9._-]+/g, '_');
    patchDir = join(cd.stdout, 'pt-cleanup', `${safeBranch}-dirty`);
  }
  mkdirSync(patchDir, { recursive: true });
  const diffBuf = execFileSync('git', ['-C', wt, 'diff', '--binary', 'HEAD'], {
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 64 * 1024 * 1024,
  });
  writeFileSync(join(patchDir, 'cleanup.patch'), diffBuf);
  const untrackedRaw = execFileSync('git', ['-C', wt, 'ls-files', '--others', '--exclude-standard', '-z'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 16 * 1024 * 1024,
  });
  const untrackedFiles = untrackedRaw.split('\0').filter(Boolean);
  if (untrackedFiles.length > 0) {
    const untrackedRoot = resolve(patchDir, 'untracked');
    mkdirSync(untrackedRoot, { recursive: true });
    for (const relFile of untrackedFiles) {
      const src = resolve(wt, relFile);
      const relSrc = relative(wt, src);
      if (!relSrc || relSrc.startsWith('..') || isAbsolute(relSrc)) {
        throw new Error(`unsafe untracked source path: ${relFile}`);
      }
      const dest = resolve(untrackedRoot, relFile);
      const relDest = relative(untrackedRoot, dest);
      if (!relDest || relDest.startsWith('..') || isAbsolute(relDest)) {
        throw new Error(`unsafe untracked destination path: ${relFile}`);
      }
      mkdirSync(dirname(dest), { recursive: true });
      copyFileSync(src, dest);
    }
  }
  return patchDir;
}

function runCleanup(f) {
  if (!isNonEmptyStr(f.repo) || !isNonEmptyStr(f.wt) || !isNonEmptyStr(f.branch)) {
    return out({ tool: 'git-step', command: 'cleanup', ok: false, error: 'missing required flags: --repo --wt --branch' }, 2);
  }
  if (!safeRef(f.branch)) return out({ tool: 'git-step', command: 'cleanup', ok: false, error: `invalid --branch: ${f.branch}` }, 2);
  if (f['dirty-dir'] !== undefined && !isNonEmptyStr(f['dirty-dir'])) {
    return out({ tool: 'git-step', command: 'cleanup', ok: false, error: 'invalid --dirty-dir: empty' }, 2);
  }
  const repo = resolve(f.repo);
  const wt = resolve(f.wt);
  let removedWorktree = false;
  let removedBranch = false;
  let savedPatchDir = null;
  if (existsSync(wt)) {
    const st = git(wt, ['status', '--porcelain', '--untracked-files=all']);
    if (!st.ok) {
      return out({ tool: 'git-step', command: 'cleanup', ok: false, removedWorktree: false, removedBranch: false, savedPatchDir: null, details: st.stderr || st.stdout || 'status check failed' }, 1);
    }
    if (st.stdout !== '') {
      try {
        savedPatchDir = saveDirtyState(repo, wt, f.branch, f['dirty-dir']);
      } catch (e) {
        return out({ tool: 'git-step', command: 'cleanup', ok: false, removedWorktree: false, removedBranch: false, savedPatchDir: null, details: `failed to save dirty state: ${e.message}` }, 1);
      }
    }
    const rw = git(repo, ['worktree', 'remove', '--force', wt]);
    if (!rw.ok) return out({ tool: 'git-step', command: 'cleanup', ok: false, removedWorktree: false, removedBranch: false, savedPatchDir, details: rw.stderr || rw.stdout || 'worktree remove failed' }, 1);
    removedWorktree = true;
  }
  if (!f['keep-branch']) {
    const hasBranch = git(repo, ['show-ref', '--verify', '--quiet', `refs/heads/${f.branch}`]).ok;
    if (hasBranch) {
      const delFlag = f['force-branch'] ? '-D' : '-d';
      const rb = git(repo, ['branch', delFlag, '--', f.branch]);
      if (!rb.ok) return out({ tool: 'git-step', command: 'cleanup', ok: false, removedWorktree, removedBranch: false, savedPatchDir, details: rb.stderr || rb.stdout || 'branch delete failed' }, 1);
      removedBranch = true;
    }
  }
  return out({ tool: 'git-step', command: 'cleanup', ok: true, removedWorktree, removedBranch, savedPatchDir, details: 'cleaned' });
}

export function main(argv = process.argv.slice(2)) {
  if (argv.includes('--help')) {
    if (argv.includes('--json')) return out(SCHEMA, 0);
    process.stdout.write('usage: node git-step.mjs <setup|sync|merge|cleanup> [flags] | --help --json\n');
    return;
  }
  const cmd = argv[0];
  const { flags, error } = parseFlags(argv.slice(1));
  if (error || !cmd) return out({ tool: 'git-step', ok: false, error: error || 'missing subcommand' }, 2);
  if (cmd === 'setup') return runSetup(flags);
  if (cmd === 'sync') return runSync(flags);
  if (cmd === 'merge') return runMerge(flags);
  if (cmd === 'cleanup') return runCleanup(flags);
  return out({ tool: 'git-step', ok: false, error: `unknown subcommand: ${cmd}` }, 2);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
