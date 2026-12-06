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
import { parseStatusSegments } from '../lib/roadmap-format.mjs';
import { runPreflight, discoverRoadmap } from '../skills/roadmap-release/scripts/preflight.mjs';
import { signDigest } from '../skills/roadmap-release/scripts/verify-run.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const VERIFY_RUN = join(HERE, '..', 'skills', 'roadmap-release', 'scripts', 'verify-run.mjs');
const ROADMAP_CLI = join(HERE, '..', 'skills', 'roadmap-tracker', 'scripts', 'roadmap.mjs');
const GIT_STEP = join(HERE, '..', 'skills', 'roadmap-release', 'scripts', 'git-step.mjs');

const BOOL_FLAGS = new Set([
  '--routed-review',
  '--parallel-tasks',
  '--fast-resync',
  '--record-pre-setup-abort',
  '--manage-worktrees',
  '--json',
  '--help',
  '-h',
]);
const VALUE_FLAGS = new Set([
  '--roadmap',
  '--deliverables',
  '--mode',
  '--target',
  '--base',
  '--wt-root',
  '--branch-prefix',
  '--state-file',
  '--author-model',
  '--authorize-external',
  '--cognitive-runner',
  '--last-good',
  '--intwt',
  '--nonce',
]);
const VALID_MODES = new Set(['dry-run', 'plan-only', 'run']);

const SCHEMA = {
  tool: 'orchestrate',
  commands: ['plan-run', 'run'],
  flags: [
    '--roadmap', '--deliverables', '--mode', '--target', '--base',
    '--wt-root', '--branch-prefix', '--state-file', '--author-model',
    '--authorize-external', '--cognitive-runner', '--last-good', '--intwt', '--nonce',
    '--routed-review', '--parallel-tasks', '--fast-resync', '--record-pre-setup-abort',
    '--manage-worktrees', '--json', '--help',
  ],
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
  const repo = git(roadmapDir, ['rev-parse', '--show-toplevel']).stdout || resolve(roadmapDir, '..');
  const wtRoot = resolve(opts.wtRoot || `${repo}-wt`);
  const pre = runPreflight(roadmapDir, { ref: target, wtRoot, base: opts.base || null });
  const relRoadmap = fwd(relative(repo, roadmapDir));
  const disc = pre.errors.length ? null : discoverRoadmap({ repo, roadmap: relRoadmap, ref: target, base: opts.base || rm.integrationBranch });
  const wanted = typeof opts.deliverables === 'string' && !['next', 'ready', 'all'].includes(opts.deliverables)
    ? opts.deliverables.split(',').map((s) => s.trim()).filter(Boolean)
    : opts.deliverables;
  const selected = resolveDeliverables(disc?.cards || [], wanted);
  return {
    tool: 'orchestrate',
    command: 'plan-run',
    ok: pre.errors.length === 0,
    mode: opts.mode || 'dry-run',
    repo,
    wtRoot,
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
      branchPrefix: opts.branchPrefix || 'feat/',
      manageWorktrees: opts.manageWorktrees === true,
    },
  };
}

function sanitizeCell(text, bannedPhrases = []) {
  let out = String(text ?? '')
    .replace(/<!--\s*\/?roadmap:[^>]*-->/gi, '')
    .replace(/<!--\s*\/?roadmap:/gi, '');
  for (const phrase of bannedPhrases || []) {
    if (!phrase) continue;
    const re = new RegExp(String(phrase).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    out = out.replace(re, '[omitted]');
  }
  return out.replace(/\s+/g, ' ').trim() || '-';
}

function truncateCell(text, maxChars = 300) {
  const s = String(text ?? '');
  if (s.length <= maxChars) return s;
  if (maxChars <= 1) return s.slice(0, Math.max(0, maxChars));
  return `${s.slice(0, maxChars - 1)}…`;
}

function pickPiece(statusCell) {
  const segs = parseStatusSegments(statusCell || '');
  if (segs.length <= 1) return segs.length === 1 && segs[0].label ? segs[0].label : null;
  const codeSeg = segs.find((s) => /^(code|c[oó]digo)$/i.test(s.label));
  if (codeSeg) return codeSeg.label;
  return segs.find((s) => s.label)?.label || null;
}

function updateTracker(roadmapDir, argv, runCli) {
  if (typeof runCli === 'function') return runCli(roadmapDir, argv);
  const r = spawnSync(process.execPath, [ROADMAP_CLI, ...argv], { encoding: 'utf8', windowsHide: true });
  return { exitCode: r.status ?? 1, stdout: r.stdout || '', stderr: r.stderr || '' };
}

function runGitStep(argv, runner) {
  if (typeof runner === 'function') return runner(argv);
  const r = spawnSync(process.execPath, [GIT_STEP, ...argv], { encoding: 'utf8', windowsHide: true });
  let parsed = null;
  try {
    const line = String(r.stdout || '').trim().split(/\r?\n/).filter(Boolean).at(-1);
    if (line) parsed = JSON.parse(line);
  } catch { parsed = null; }
  return { exitCode: r.status ?? 1, stdout: r.stdout || '', stderr: r.stderr || '', parsed };
}

function buildCognitiveRunner(scriptPath) {
  const resolved = resolve(scriptPath);
  return async (stage, ctx) => {
    const dir = mkdtempSync(join(tmpdir(), 'orch-cog-'));
    const payloadFile = join(dir, 'payload.json');
    try {
      writeFileSync(payloadFile, JSON.stringify({ stage, ...ctx }));
      const r = spawnSync(process.execPath, [resolved, payloadFile], { encoding: 'utf8', windowsHide: true });
      const lines = String(r.stdout || '').trim().split(/\r?\n/).filter(Boolean);
      let parsed = null;
      if (lines.length) {
        try { parsed = JSON.parse(lines[lines.length - 1]); } catch { parsed = null; }
      }
      if (r.status !== 0 || !parsed || typeof parsed !== 'object') {
        const detail = String(r.stderr || r.stdout || `exit ${r.status ?? 1}`).trim();
        return { stop: true, reason: `cognitive runner failed at ${stage}: ${detail || 'invalid JSON output'}` };
      }
      return parsed;
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };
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
  if (!VALID_MODES.has(mode)) {
    return { tool: 'orchestrate', command: 'run', status: 'error', error: `invalid mode: ${mode}`, llmIoCalls: 0 };
  }
  const auth = parseAuthorizeExternal(opts.authorizeExternal);
  if (auth.error) return { tool: 'orchestrate', command: 'run', status: 'error', error: auth.error, llmIoCalls: 0 };

  const plan = planOrchestration({ ...opts, mode });
  const rm = readJsonSafe(join(plan.roadmapDir, 'roadmap.config.json')) || {};
  const statuses = plan.discovery?.deliverableStatuses?.length ? plan.discovery.deliverableStatuses : (rm?.vocab?.deliverableStatuses || []);
  const executingWord = statuses[3] || 'executing';
  const cellChars = plan.discovery?.cellChars ?? rm?.limits?.cellChars ?? 300;
  const bannedPhrases = rm?.vocab?.bannedPhrases || [];
  const lang = plan.discovery?.language || rm?.language || '';
  const ownerLabel = /^pt/i.test(lang) ? 'dono' : 'owner';
  const evidenceRef = truncateCell(plan.roadmap ? `${plan.roadmap}/roadmap.config.json` : 'orchestrate', cellChars);

  const activeAuthorizations = dropStaleBoundCommitted(auth.items, opts.approvedBounds || {}, opts.committedFps || {});
  const activeSet = new Set(activeAuthorizations);
  const prunedAuthorizations = auth.items.filter((i) => !activeSet.has(i));

  const gitCommon = git(plan.repo, ['rev-parse', '--path-format=absolute', '--git-common-dir']).stdout;
  const stateFile = opts.stateFile || join(gitCommon || plan.wtRoot, 'pt-orchestrate', `${plan.discovery?.roadmapSlug || 'run'}-state.json`);
  const existing = readJsonSafe(stateFile) || { schema: 'orchestrate/1', runs: [] };
  const record = {
    startedAt: opts.now || new Date().toISOString(),
    mode,
    target: plan.target,
    selected: plan.selected,
    policySummary: plan.policySummary,
    pendingDecisions: plan.preflight.pendingDecisions || [],
    activeAuthorizations,
    prunedAuthorizations,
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
  const persistTrackerFailure = (deliverable, msg) => {
    const cleanMsg = sanitizeCell(msg, bannedPhrases);
    const maxPendingText = Math.max(1, cellChars - (ownerLabel.length + 3));
    const addPending = updateTracker(
      plan.roadmapDir,
      ['add-pending', plan.roadmapDir, '--owner', ownerLabel, '--text', truncateCell(cleanMsg, maxPendingText), '--json'],
      opts.runTrackerCli,
    );
    const log = updateTracker(
      plan.roadmapDir,
      ['log', plan.roadmapDir, '--deliverable', deliverable, '--what', truncateCell(cleanMsg, cellChars), '--evidence', evidenceRef, '--json'],
      opts.runTrackerCli,
    );
    record.trackerRollback = { deliverable, addPending, log };
  };

  if (plan.preflight.errors.length || !plan.selected.length) {
    const why = plan.preflight.errors.length ? plan.preflight.errors.join('; ') : 'no eligible deliverable selected';
    record.aborts.push({ stage: 'pre-setup', reason: why, pendingDecisions: record.pendingDecisions });
    if (opts.recordPreSetupAbort && existsSync(join(plan.roadmapDir, 'roadmap.config.json'))) {
      const what = truncateCell(`orchestrate pre-setup abort: ${sanitizeCell(why, bannedPhrases)}`, cellChars);
      const logRes = updateTracker(
        plan.roadmapDir,
        ['log', plan.roadmapDir, '--deliverable', plan.selected.length ? plan.selected[0] : '-', '--what', what, '--evidence', evidenceRef, '--json'],
        opts.runTrackerCli,
      );
      if (logRes && logRes.exitCode !== 0) {
        record.trackerError = { stage: 'pre-setup', exitCode: logRes.exitCode, stderr: logRes.stderr, stdout: logRes.stdout };
        record.aborts.push({ stage: 'pre-setup-tracker', reason: logRes.stderr || logRes.stdout || `exit ${logRes.exitCode}` });
      }
    }
    const saved = saveState('aborted-pre-setup', { error: why });
    return { tool: 'orchestrate', command: 'run', status: 'aborted-pre-setup', stateFile, ...saved };
  }

  if (mode === 'dry-run') {
    const saved = saveState('dry-run');
    return { tool: 'orchestrate', command: 'run', status: 'dry-run', stateFile, ...saved };
  }

  let dispatch = typeof opts.dispatchCognitive === 'function' ? opts.dispatchCognitive : null;
  if (!dispatch && opts.cognitiveRunner) {
    const runnerPath = resolve(opts.cognitiveRunner);
    if (!existsSync(runnerPath)) {
      const err = `cognitive runner not found: ${runnerPath}`;
      record.aborts.push({ stage: 'pre-setup', reason: err, pendingDecisions: record.pendingDecisions });
      const saved = saveState('error', { error: err });
      return { tool: 'orchestrate', command: 'run', status: 'error', stateFile, ...saved };
    }
    dispatch = buildCognitiveRunner(runnerPath);
  }
  if (!dispatch) {
    const err = 'cognitive runner (--cognitive-runner <script.mjs>) or JS dispatchCognitive is required for plan-only or run mode; plan-run and --mode dry-run run standalone';
    record.aborts.push({ stage: 'pre-setup', reason: err, pendingDecisions: record.pendingDecisions });
    const saved = saveState('error', { error: err });
    return { tool: 'orchestrate', command: 'run', status: 'error', stateFile, ...saved };
  }

  const branchPrefix = opts.branchPrefix || 'feat/';
  const cardsById = new Map((plan.discovery?.cards || []).map((c) => [c.id, c]));
  const reviewLogs = [];
  for (const id of plan.selected) {
    const wt = join(plan.wtRoot, id);
    const branch = `${branchPrefix}${id}`;
    if (mode === 'run') {
      const card = cardsById.get(id);
      const piece = pickPiece(card?.status);
      const argv = ['set-status', plan.roadmapDir, id, executingWord, ...(piece ? ['--piece', piece] : []), '--json'];
      const ex = updateTracker(plan.roadmapDir, argv, opts.runTrackerCli);
      if (ex && ex.exitCode !== 0) {
        const msg = `executing status write failed for ${id}: ${ex.stderr || ex.stdout || 'exit ' + ex.exitCode}`;
        record.aborts.push({ stage: 'executing', deliverable: id, reason: msg, pendingDecisions: record.pendingDecisions });
        persistTrackerFailure(id, msg);
        const saved = saveState('failed-pre-merge', { error: msg });
        return { tool: 'orchestrate', command: 'run', status: 'failed-pre-merge', stateFile, ...saved };
      }
      if (opts.manageWorktrees === true) {
        const setup = runGitStep(['setup', '--repo', plan.repo, '--wt', wt, '--branch', branch, '--target', plan.target], opts.runGitStep);
        if (setup.exitCode !== 0 || !setup.parsed?.ok) {
          const msg = `worktree setup failed for ${id}: ${setup.parsed?.error || setup.stderr || setup.stdout || 'exit ' + setup.exitCode}`;
          record.aborts.push({ stage: 'setup', deliverable: id, reason: msg, pendingDecisions: record.pendingDecisions });
          persistTrackerFailure(id, msg);
          const saved = saveState('failed-pre-merge', { error: msg });
          return { tool: 'orchestrate', command: 'run', status: 'failed-pre-merge', stateFile, ...saved };
        }
      }
    }

    const cogStages = mode === 'plan-only' ? ['spec-author', 'plan-author'] : ['spec-author', 'plan-author', 'implementer', 'task-reviewer', 'final-reviewer'];
    const stagesOut = {};
    for (const st of cogStages) {
      record.cognitiveCalls.push({ deliverable: id, stage: st });
      let out;
      try {
        out = await dispatch(st, {
          deliverable: id,
          roadmapDir: plan.roadmapDir,
          wt,
          branch,
          mode,
          options: plan.options,
          activeAuthorizations,
        });
      } catch (e) {
        out = { stop: true, reason: e?.message || String(e) };
      }
      stagesOut[st] = out;
      if (out?.stop) {
        const msg = out.reason || `${id} stopped at ${st}`;
        record.aborts.push({ stage: st, deliverable: id, reason: msg, pendingDecisions: record.pendingDecisions });
        if (mode === 'run') {
          if (opts.manageWorktrees === true) {
            runGitStep(['cleanup', '--repo', plan.repo, '--wt', wt, '--branch', branch, '--keep-branch'], opts.runGitStep);
          }
          persistTrackerFailure(id, msg);
        }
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
      const merged = stagesOut['final-reviewer']?.merged === true;
      if (opts.manageWorktrees === true) {
        runGitStep(['cleanup', '--repo', plan.repo, '--wt', wt, '--branch', branch, ...(merged ? [] : ['--keep-branch'])], opts.runGitStep);
      }
      const revRel = stagesOut['final-reviewer']?.reviewLogPath;
      if (revRel && existsSync(join(plan.repo, revRel))) {
        const bytes = readFileSync(join(plan.repo, revRel));
        reviewLogs.push({ deliverable: id, path: fwd(revRel), sha256: createHash('sha256').update(bytes).digest('hex'), ref: plan.target });
      }
      record.results.push({ id, merged, broken: false, planOnly: false, commit: stagesOut['final-reviewer']?.commit || null });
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
    wtRoot: plan.wtRoot,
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
  const toCamel = (flag) => (flag === '-h' ? 'help' : flag.slice(2).replace(/-([a-z])/g, (_, c) => c.toUpperCase()));
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (BOOL_FLAGS.has(a)) { opts[toCamel(a)] = true; continue; }
    if (!VALUE_FLAGS.has(a)) return { error: `invalid argument: ${a}` };
    if (i + 1 >= rest.length) return { error: `missing value for ${a}` };
    const val = rest[++i];
    if (val === '' || val.startsWith('--') || val === '-h') return { error: `missing value for ${a}` };
    const key = toCamel(a);
    if (key === 'authorizeExternal') {
      let parsed;
      try {
        const raw = val.startsWith('@') ? readFileSync(resolve(val.slice(1)), 'utf8') : val;
        parsed = JSON.parse(raw);
      } catch (e) {
        return { error: `invalid JSON for --authorize-external: ${e.message}` };
      }
      const checked = parseAuthorizeExternal(parsed);
      if (checked.error) return { error: checked.error };
      opts[key] = parsed;
    } else {
      opts[key] = val;
    }
  }
  if (opts.mode !== undefined && !VALID_MODES.has(opts.mode)) {
    return { error: `invalid --mode: ${opts.mode} (expected dry-run, plan-only, or run)` };
  }
  return opts;
}

export async function main(argv = process.argv.slice(2)) {
  if (!argv.length || argv.includes('--help') || argv.includes('-h')) {
    const out = argv.includes('--json') ? JSON.stringify(SCHEMA) : `usage: node orchestrate.mjs plan-run|run --roadmap <dir> [--deliverables <ids|next|ready|all>] [--mode <dry-run|plan-only|run>] [--target <branch>] [--wt-root <dir>] [--branch-prefix <prefix>] [--cognitive-runner <script.mjs>] [--manage-worktrees] [--record-pre-setup-abort] [--json]`;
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
