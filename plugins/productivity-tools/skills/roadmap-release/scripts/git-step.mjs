#!/usr/bin/env node
// Composite git operations (setup, sync, merge, cleanup) returning single-line JSON for roadmap-release.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SHA_RE = /^[0-9a-f]{40,64}$/;

const SCHEMA = {
  tool: 'git-step',
  commands: {
    setup: { flags: ['--repo', '--wt', '--branch', '--target'], output: ['tool', 'command', 'ok', 'head', 'created', 'clean', 'error'] },
    sync: { flags: ['--wt', '--ref', '--subject', '--trailer', '--from', '--rr', '--dir'], output: ['tool', 'command', 'ok', 'headBefore', 'head', 'targetTip', 'conflictsResolved', 'deltaFiles', 'record', 'details'] },
    merge: { flags: ['--intwt', '--branch', '--subject', '--trailer'], output: ['tool', 'command', 'ok', 'mergeCommit', 'firstParent', 'secondParent', 'conflicts', 'clean', 'details'] },
    cleanup: { flags: ['--repo', '--wt', '--branch', '--keep-branch'], output: ['tool', 'command', 'ok', 'removedWorktree', 'removedBranch', 'details'] },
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
  const boolFlags = new Set(['--keep-branch', '--help', '--json']);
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
  if (!f.repo || !f.wt || !f.branch || !f.target) return out({ tool: 'git-step', command: 'setup', ok: false, error: 'missing required flags: --repo --wt --branch --target' }, 2);
  let created = false;
  if (!existsSync(f.wt)) {
    const hasBranch = git(f.repo, ['show-ref', '--verify', '--quiet', `refs/heads/${f.branch}`]).ok;
    const args = hasBranch
      ? ['worktree', 'add', f.wt, f.branch]
      : ['worktree', 'add', '-b', f.branch, f.wt, f.target];
    const r = git(f.repo, args);
    if (!r.ok) return out({ tool: 'git-step', command: 'setup', ok: false, head: '', created: false, clean: false, error: r.stderr || r.stdout || 'worktree add failed' }, 1);
    created = true;
  }
  const h = git(f.wt, ['rev-parse', 'HEAD']);
  const st = git(f.wt, ['status', '--porcelain']);
  if (!h.ok || !SHA_RE.test(h.stdout)) {
    return out({ tool: 'git-step', command: 'setup', ok: false, head: '', created, clean: false, error: h.stderr || 'rev-parse HEAD failed' }, 1);
  }
  return out({ tool: 'git-step', command: 'setup', ok: true, head: h.stdout, created, clean: st.ok && st.stdout === '' });
}

function runSync(f) {
  if (!f.wt || !f.ref || !f.subject) return out({ tool: 'git-step', command: 'sync', ok: false, error: 'missing required flags: --wt --ref --subject' }, 2);
  const hb = git(f.wt, ['rev-parse', 'HEAD']);
  const tip = git(f.wt, ['rev-parse', f.ref]);
  if (!hb.ok || !tip.ok) return out({ tool: 'git-step', command: 'sync', ok: false, headBefore: hb.stdout || '', head: '', targetTip: tip.stdout || '', conflictsResolved: 0, deltaFiles: [], record: '', details: hb.stderr || tip.stderr || 'rev-parse failed' }, 1);

  const mbBase = f.from ? null : git(f.wt, ['merge-base', hb.stdout, tip.stdout]);
  const from = f.from || (mbBase && mbBase.ok && mbBase.stdout ? mbBase.stdout : hb.stdout);
  const deltaR = git(f.wt, ['diff', '--name-only', `${from}..${f.ref}`]);
  const deltaFiles = deltaR.ok && deltaR.stdout ? deltaR.stdout.split(/\r?\n/).filter(Boolean) : [];
  const mb = git(f.wt, ['merge-base', '--is-ancestor', tip.stdout, hb.stdout]);
  let conflictsResolved = 0;
  let head = hb.stdout;

  if (!mb.ok) {
    const mergeArgs = ['merge', '--no-ff', f.ref, '-m', f.subject];
    if (f.trailer) mergeArgs.push('-m', f.trailer);
    const mg = git(f.wt, mergeArgs);
    if (!mg.ok) {
      git(f.wt, ['merge', '--abort']);
      return out({ tool: 'git-step', command: 'sync', ok: false, headBefore: hb.stdout, head: hb.stdout, targetTip: tip.stdout, conflictsResolved: 0, deltaFiles, record: '', details: mg.stderr || mg.stdout || 'merge conflict' }, 1);
    }
    const ha = git(f.wt, ['rev-parse', 'HEAD']);
    head = ha.ok ? ha.stdout : hb.stdout;
  }

  let record = '';
  if (f.rr && f.dir) {
    try {
      record = execFileSync(process.execPath, [f.rr, 'key', f.wt, f.dir, f.ref], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
    } catch {
      record = '';
    }
  }
  return out({ tool: 'git-step', command: 'sync', ok: true, headBefore: hb.stdout, head, targetTip: tip.stdout, conflictsResolved, deltaFiles, record, details: mb.ok ? 'already up to date' : 'merged' });
}

function runMerge(f) {
  if (!f.intwt || !f.branch || !f.subject) return out({ tool: 'git-step', command: 'merge', ok: false, error: 'missing required flags: --intwt --branch --subject' }, 2);
  const mergeArgs = ['merge', '--no-ff', f.branch, '-m', f.subject];
  if (f.trailer) mergeArgs.push('-m', f.trailer);
  const mg = git(f.intwt, mergeArgs);
  if (!mg.ok) {
    git(f.intwt, ['merge', '--abort']);
    const st = git(f.intwt, ['status', '--porcelain']);
    return out({ tool: 'git-step', command: 'merge', ok: false, mergeCommit: '', firstParent: '', secondParent: '', conflicts: 0, clean: st.ok && st.stdout === '', details: mg.stderr || mg.stdout || 'merge failed' }, 1);
  }
  const mc = git(f.intwt, ['rev-parse', 'HEAD']);
  const p1 = git(f.intwt, ['rev-parse', 'HEAD^1']);
  const p2 = git(f.intwt, ['rev-parse', 'HEAD^2']);
  const st = git(f.intwt, ['status', '--porcelain']);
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

function runCleanup(f) {
  if (!f.repo || !f.wt || !f.branch) return out({ tool: 'git-step', command: 'cleanup', ok: false, error: 'missing required flags: --repo --wt --branch' }, 2);
  let removedWorktree = false;
  let removedBranch = false;
  if (existsSync(f.wt)) {
    const rw = git(f.repo, ['worktree', 'remove', '--force', f.wt]);
    if (!rw.ok) return out({ tool: 'git-step', command: 'cleanup', ok: false, removedWorktree: false, removedBranch: false, details: rw.stderr || rw.stdout || 'worktree remove failed' }, 1);
    removedWorktree = true;
  }
  if (!f['keep-branch']) {
    const hasBranch = git(f.repo, ['show-ref', '--verify', '--quiet', `refs/heads/${f.branch}`]).ok;
    if (hasBranch) {
      const rb = git(f.repo, ['branch', '-D', f.branch]);
      if (!rb.ok) return out({ tool: 'git-step', command: 'cleanup', ok: false, removedWorktree, removedBranch: false, details: rb.stderr || rb.stdout || 'branch delete failed' }, 1);
      removedBranch = true;
    }
  }
  return out({ tool: 'git-step', command: 'cleanup', ok: true, removedWorktree, removedBranch, details: 'cleaned' });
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
