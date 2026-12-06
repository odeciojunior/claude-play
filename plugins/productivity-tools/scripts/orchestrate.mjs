#!/usr/bin/env node
// Node CLI Orchestrator (P2.1): executes deterministic release orchestration directly in Node
// (preflight, discovery, git, plan/spec validation, verify-run --payload-file, state persistence)
// with zero LLM tokens for IO, invoking an injectable cognitive dispatcher only for cognitive stages.
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canon } from '../lib/plan-digest.mjs';
import { parseAuthorizeExternal, dropStaleBoundCommitted } from '../lib/external-auth.mjs';
import { runPreflight, discoverRoadmap } from '../skills/roadmap-release/scripts/preflight.mjs';
import { signDigest } from '../skills/roadmap-release/scripts/verify-run.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const VERIFY_RUN = join(HERE, '..', 'skills', 'roadmap-release', 'scripts', 'verify-run.mjs');
const ROADMAP_CLI = join(HERE, '..', 'skills', 'roadmap-tracker', 'scripts', 'roadmap.mjs');

const SCHEMA = {
  tool: 'orchestrate',
  commands: ['plan-run', 'run'],
  flags: ['--roadmap', '--deliverables', '--mode', '--target', '--base', '--wt-root', '--state-file', '--routed-review', '--author-model', '--parallel-tasks', '--fast-resync', '--json', '--help'],
};

const fwd = (p) => String(p).replace(/\\/g, '/');

function readJsonSafe(file) {
  try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; }
}

function writeJsonAtomic(file, data) {
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(canon(data), null, 2)}\n`);
  try { renameSync(tmp, file); } catch { writeFileSync(file, `${JSON.stringify(canon(data), null, 2)}\n`); rmSync(tmp, { force: true }); }
}

function git(cwd, args) {
  try {
    return {
      ok: true,
      stdout: execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(),
      stderr: '',
    };
  } catch (e) {
    return { ok: false, stdout: String(e.stdout ?? '').trim(), stderr: String(e.stderr ?? e.message ?? '').trim() };
  }
}

export function formatPolicyReport({ target, integrationBranch, mergePush }) {
  const policy = typeof mergePush === 'string' && mergePush.trim() ? mergePush.trim() : null;
  if (policy) {
    return `Target ${target} -> ${integrationBranch}: follow configured policy (${policy}); this run did neither merge nor push.`;
  }
  return `Target ${target} -> ${integrationBranch}: merging into ${integrationBranch} and pushing are only for the owner to decide.`;
}

function resolveDeliverables(cards, wanted) {
  const list = Array.isArray(cards) ? cards : [];
  if (Array.isArray(wanted) && wanted.length) {
    const map = new Map(list.map((c) => [c.id, c]));
    return wanted.filter((id) => map.has(id)).map((id) => map.get(id));
  }
  if (wanted === 'all') return list.filter((c) => !c.onTarget);
  if (wanted === 'ready') return list.filter((c) => !c.onTarget && c.ready !== false);
  const selected = new Set();
  for (const c of list) {
    if (!c.onTarget && (!c.deps?.length || c.deps.every((d) => selected.has(d) || list.find((x) => x.id === d)?.onTarget))) {
      selected.add(c.id);
    }
  }
  return list.filter((c) => selected.has(c.id));
}

export function planOrchestration(opts = {}) {
  const roadmapDir = resolve(opts.roadmap || '.');
  const rc = readJsonSafe(join(roadmapDir, 'release.config.json')) || {};
  const rm = readJsonSafe(join(roadmapDir, 'roadmap.config.json')) || {};
  const target = opts.target || rc.releaseBranch || rm.releaseBranch || 'main';
  const pre = runPreflight(roadmapDir, { ref: target, wtRoot: opts.wtRoot || null, base: opts.base || null });
  const repo = git(roadmapDir, ['rev-parse', '--show-toplevel']).stdout || resolve(roadmapDir, '..');
  const relRoadmap = fwd(relative(repo, roadmapDir));
  const disc = pre.errors.length ? null : discoverRoadmap({ repo, roadmap: relRoadmap, ref: target, base: opts.base || rm.integrationBranch });
  const selected = resolveDeliverables(disc?.cards || [], opts.deliverables);
  return {
    tool: 'orchestrate',
    command: 'plan-run',
    ok: pre.errors.length === 0,
    mode: opts.mode || 'dry-run',
    repo,
    roadmap: relRoadmap,
    roadmapDir,
    target,
    integrationBranch: disc?.integrationBranch || rm.integrationBranch || 'main',
    mergePush: disc?.mergePush ?? rm.mergePush ?? null,
    policySummary: formatPolicyReport({
      target,
      integrationBranch: disc?.integrationBranch || rm.integrationBranch || 'main',
      mergePush: disc?.mergePush ?? rm.mergePush ?? null,
    }),
    preflight: pre,
    discovery: disc,
    selected: selected.map((c) => c.id),
    options: {
      routedReview: opts.routedReview === true,
      authorModel: opts.authorModel || null,
      parallelTasks: opts.parallelTasks === true,
      fastResync: opts.fastResync === true,
    },
  };
}

function updateTracker(roadmapDir, argv, runCli) {
  if (typeof runCli === 'function') return runCli(roadmapDir, argv);
  const r = spawnSync(process.execPath, [ROADMAP_CLI, ...argv], { encoding: 'utf8', windowsHide: true });
  return { exitCode: r.status ?? 1, stdout: r.stdout || '', stderr: r.stderr || '' };
}

function verifyCheckWithPayloadFile(payload) {
  const dir = mkdtempSync(join(tmpdir(), 'orch-check-'));
  const pf = join(dir, 'check-payload.json');
  try {
    const signed = { ...payload, digest: signDigest(payload) };
    writeFileSync(pf, JSON.stringify(signed));
    const r = spawnSync(process.execPath, [VERIFY_RUN, 'check', '--payload-file', pf], { encoding: 'utf8', windowsHide: true });
    const parsed = JSON.parse(r.stdout || '{}');
    return { exit: r.status ?? 2, result: parsed };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export async function orchestrateRun(opts = {}) {
  const mode = opts.mode || 'run';
  const auth = parseAuthorizeExternal(opts.authorizeExternal);
  if (auth.error) return { tool: 'orchestrate', command: 'run', status: 'error', error: auth.error, llmIoCalls: 0 };

  const plan = planOrchestration({ ...opts, mode });
  const gitCommon = git(plan.repo, ['rev-parse', '--path-format=absolute', '--git-common-dir']).stdout;
  const stateFile = opts.stateFile || join(gitCommon || plan.wtRoot || `${plan.repo}-wt`, 'pt-orchestrate', `${plan.discovery?.roadmapSlug || 'run'}-state.json`);
  const existing = readJsonSafe(stateFile) || { schema: 'orchestrate/1', runs: [] };
  const record = {
    startedAt: opts.now || new Date().toISOString(),
    mode,
    target: plan.target,
    selected: plan.selected,
    policySummary: plan.policySummary,
    pendingDecisions: plan.preflight.pendingDecisions || [],
    prunedAuthorizations: dropStaleBoundCommitted(auth.items, opts.approvedBounds || {}, opts.committedFps || {}),
    results: [],
    aborts: [],
    llmIoCalls: 0,
    cognitiveCalls: [],
    verification: null,
  };
  const saveState = (status, extra = {}) => {
    const next = { ...existing, latest: { ...record, status, ...extra }, runs: [...(existing.runs || []), { ...record, status, ...extra }] };
    writeJsonAtomic(stateFile, next);
    return next.latest;
  };

  if (plan.preflight.errors.length || !plan.selected.length) {
    const why = plan.preflight.errors.length ? plan.preflight.errors.join('; ') : 'no eligible deliverable selected';
    record.aborts.push({ stage: 'pre-setup', reason: why, pendingDecisions: record.pendingDecisions });
    if (opts.recordPreSetupAbort && existsSync(join(plan.roadmapDir, 'roadmap.config.json'))) {
      updateTracker(plan.roadmapDir, ['log', plan.roadmapDir, '--deliverable', plan.selected[0] || 'all', '--what', `orchestrate pre-setup abort: ${why}`], opts.runTrackerCli);
    }
    const saved = saveState('aborted-pre-setup', { error: why });
    return { tool: 'orchestrate', command: 'run', status: 'aborted-pre-setup', stateFile, ...saved };
  }

  if (mode === 'dry-run') {
    const saved = saveState('dry-run');
    return { tool: 'orchestrate', command: 'run', status: 'dry-run', stateFile, ...saved };
  }

  if (typeof opts.dispatchCognitive !== 'function') {
    const err = 'dispatchCognitive callback is required for plan-only or run mode (no automatic paid CLI calls)';
    record.aborts.push({ stage: 'pre-setup', reason: err, pendingDecisions: record.pendingDecisions });
    const saved = saveState('error', { error: err });
    return { tool: 'orchestrate', command: 'run', status: 'error', stateFile, ...saved };
  }

  const reviewLogs = [];
  for (const id of plan.selected) {
    if (mode === 'run') {
      const ex = updateTracker(plan.roadmapDir, ['set-status', plan.roadmapDir, id, 'executing', '--json'], opts.runTrackerCli);
      if (ex && ex.exitCode !== 0) {
        const msg = `executing status write failed for ${id}: ${ex.stderr || ex.stdout || 'exit ' + ex.exitCode}`;
        record.aborts.push({ stage: 'executing', deliverable: id, reason: msg, pendingDecisions: record.pendingDecisions });
        const saved = saveState('failed-pre-merge', { error: msg });
        return { tool: 'orchestrate', command: 'run', status: 'failed-pre-merge', stateFile, ...saved };
      }
    }

    const cogStages = mode === 'plan-only' ? ['spec-author', 'plan-author'] : ['spec-author', 'plan-author', 'implementer', 'task-reviewer', 'final-reviewer'];
    const stagesOut = {};
    for (const st of cogStages) {
      record.cognitiveCalls.push({ deliverable: id, stage: st });
      stagesOut[st] = await opts.dispatchCognitive(st, { deliverable: id, roadmapDir: plan.roadmapDir, mode, options: plan.options });
      if (stagesOut[st]?.stop) {
        const msg = stagesOut[st].reason || `${id} stopped at ${st}`;
        record.aborts.push({ stage: st, deliverable: id, reason: msg, pendingDecisions: record.pendingDecisions });
        const saved = saveState('failed-pre-merge', { error: msg });
        return { tool: 'orchestrate', command: 'run', status: 'failed-pre-merge', stateFile, ...saved };
      }
    }

    if (mode === 'plan-only') {
      const slug = plan.discovery?.roadmapSlug || 'x';
      const specPath = join(plan.repo, `docs/plans/${slug}-${id}/spec.md`);
      const planPath = join(plan.repo, `docs/plans/${slug}-${id}/plan.md`);
      record.results.push({ id, planOnly: true, verified: existsSync(specPath) || existsSync(planPath), specExists: existsSync(specPath), planExists: existsSync(planPath) });
    } else {
      const revRel = stagesOut['final-reviewer']?.reviewLogPath;
      if (revRel && existsSync(join(plan.repo, revRel))) {
        const bytes = readFileSync(join(plan.repo, revRel));
        reviewLogs.push({ deliverable: id, path: fwd(revRel), sha256: createHash('sha256').update(bytes).digest('hex'), ref: plan.target });
      }
      record.results.push({ id, merged: stagesOut['final-reviewer']?.merged === true, broken: false, planOnly: false, commit: stagesOut['final-reviewer']?.commit || null });
    }
  }

  if (mode === 'plan-only') {
    record.verification = { kind: 'plan-only', checked: record.results.length, passed: record.results.every((r) => r.verified) };
    const saved = saveState('plan-only-done');
    return { tool: 'orchestrate', command: 'run', status: 'plan-only-done', stateFile, ...saved };
  }

  const targetHead = git(plan.repo, ['rev-parse', plan.target]).stdout || '';
  const check = verifyCheckWithPayloadFile({
    nonce: opts.nonce || 'orch-1',
    repo: plan.repo,
    intwt: opts.intwt || plan.repo,
    wtRoot: opts.wtRoot || `${plan.repo}-wt`,
    target: plan.target,
    lastGood: opts.lastGood || targetHead,
    order: plan.selected,
    claims: record.results.filter((r) => r.commit).map((r) => ({ id: r.id, commit: r.commit })),
    reported: record.results.map(({ id, merged, broken, planOnly }) => ({ id, merged, broken, planOnly })),
    integBroken: false,
    ...(reviewLogs.length ? { reviewLogs } : {}),
  });
  record.verification = check;
  const finalStatus = check.exit === 0 && check.result?.ok ? 'done' : 'diverged';
  const saved = saveState(finalStatus);
  return { tool: 'orchestrate', command: 'run', status: finalStatus, stateFile, ...saved };
}

function parseCli(argv) {
  const [command, ...rest] = argv;
  const opts = { command };
  const boolFlags = new Set(['--routed-review', '--parallel-tasks', '--fast-resync', '--json', '--help', '-h']);
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (boolFlags.has(a)) { opts[a.replace(/^--?/, '')] = true; continue; }
    if (!a.startsWith('--') || i + 1 >= rest.length) return { error: `invalid argument: ${a}` };
    const key = a.slice(2).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    opts[key] = rest[++i];
  }
  return opts;
}

export async function main(argv = process.argv.slice(2)) {
  if (!argv.length || argv.includes('--help') || argv.includes('-h')) {
    const out = argv.includes('--json') ? JSON.stringify(SCHEMA) : `usage: node orchestrate.mjs plan-run|run --roadmap <dir> [--deliverables <ids|next|ready|all>] [--mode <dry-run|plan-only|run>] [--target <branch>] [--wt-root <dir>] [--json]`;
    process.stdout.write(`${out}\n`);
    return 0;
  }
  const opts = parseCli(argv);
  if (opts.error || !['plan-run', 'run'].includes(opts.command)) {
    process.stdout.write(`${JSON.stringify({ tool: 'orchestrate', error: opts.error || 'unknown command' })}\n`);
    process.exitCode = 2;
    return 2;
  }
  if (opts.deliverables && !['next', 'ready', 'all'].includes(opts.deliverables)) {
    opts.deliverables = opts.deliverables.split(',').map((s) => s.trim()).filter(Boolean);
  }
  const res = opts.command === 'plan-run' ? planOrchestration(opts) : await orchestrateRun(opts);
  process.stdout.write(`${JSON.stringify(res)}\n`);
  const code = res.ok === false || res.status === 'error' || res.status === 'failed-pre-merge' || res.status === 'diverged' ? 1 : 0;
  process.exitCode = code;
  return code;
}

let isMain = false;
try { isMain = !!process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url); } catch { /* */ }
if (isMain) await main();
