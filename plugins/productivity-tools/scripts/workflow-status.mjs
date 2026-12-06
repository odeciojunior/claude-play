#!/usr/bin/env node
// Read-only live status telemetry (PT-012): summarizes progress.json, run.json, journal.jsonl and orchestrate state
// into a single JSON snapshot or concise text block without mutating any state file.
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCHEMA = {
  tool: 'workflow-status',
  commands: ['status'],
  flags: ['--progress', '--run', '--journal', '--state', '--json', '--help'],
};

function readJsonSafe(file, label, warnings, sources) {
  if (!file) return null;
  const p = resolve(file);
  if (!existsSync(p)) {
    warnings.push(`${label} missing: ${p}`);
    return null;
  }
  try {
    const data = JSON.parse(readFileSync(p, 'utf8'));
    sources.push(label);
    return data;
  } catch (e) {
    warnings.push(`${label} invalid JSON: ${e.message}`);
    return null;
  }
}

function readJournalSafe(file, warnings, sources) {
  if (!file) return [];
  const p = resolve(file);
  if (!existsSync(p)) {
    warnings.push(`journal missing: ${p}`);
    return [];
  }
  const lines = readFileSync(p, 'utf8').split(/\r?\n/).filter(Boolean);
  const events = [];
  let bad = 0;
  for (const line of lines) {
    try { events.push(JSON.parse(line)); } catch { bad++; }
  }
  if (bad) warnings.push(`journal truncated/malformed lines skipped: ${bad}`);
  sources.push('journal');
  return events;
}

export function collectWorkflowStatus(opts = {}) {
  const warnings = [];
  const sources = [];
  const prog = readJsonSafe(opts.progress, 'progress', warnings, sources);
  const runJson = readJsonSafe(opts.run, 'run', warnings, sources);
  const orch = readJsonSafe(opts.state, 'state', warnings, sources);
  const journal = readJournalSafe(opts.journal, warnings, sources);

  const steps = Array.isArray(prog?.steps) ? prog.steps : [];
  const done = steps.filter((s) => s.status === 'pass' || s.status === 'skip' || s.status === 'skip-manual').length;
  const running = steps.filter((s) => s.status === 'launched' || s.status === 'review-owed');
  const blocked = steps.filter((s) => s.status === 'waiting-manual' || s.status === 'stopped');
  const pending = steps.filter((s) => s.status === 'pending').length;

  const activeStarts = new Map();
  let lastPhase = null;
  let lastAt = null;
  for (const ev of journal) {
    if (ev.phase) lastPhase = ev.phase;
    if (ev.at || ev.ts || ev.timestamp) lastAt = ev.at || ev.ts || ev.timestamp;
    const evType = ev.type || ev.event || ev.kind;
    const key = ev.agentId || ev.callId || ev.label;
    if (!key) continue;
    if (evType === 'started' || evType === 'start') activeStarts.set(key, ev);
    else if (evType === 'result' || evType === 'end' || evType === 'done') activeStarts.delete(key);
  }
  const activeAgents = [...activeStarts.values()];
  const activeAgent = activeAgents.length
    ? (activeAgents[activeAgents.length - 1].label || activeAgents[activeAgents.length - 1].agentType || activeAgents[activeAgents.length - 1].agentId || null)
    : null;

  const blockers = [];
  if (prog?.run?.question) blockers.push(prog.run.question);
  if (Array.isArray(prog?.manual)) {
    for (const m of prog.manual) {
      if (!m || m.open === false) continue;
      blockers.push(`manual${m.step != null ? ` T${m.step}` : ''}${m.kind ? ` [${m.kind}]` : ''}: ${m.text || 'open'}`);
    }
  }
  for (const b of blocked) blockers.push(`T${b.n}: ${b.status}${b.note ? ` (${b.note})` : ''}`);
  if (orch?.latest?.aborts?.length) {
    for (const a of orch.latest.aborts) blockers.push(`${a.stage}: ${a.reason}`);
  }
  if (runJson?.stale?.why) blockers.push(`stale: ${runJson.stale.why}`);

  const deliverable = prog?.plan?.id || prog?.piece || orch?.latest?.selected?.[0] || runJson?.stale?.E || null;
  const currentTask = running[0]?.n ?? (blocked[0]?.n ?? null);
  const status = orch?.latest?.status || prog?.run?.status || (sources.length ? 'unknown' : 'no-sources');
  const phase = lastPhase || (running[0]?.status === 'review-owed' ? 'Review' : running[0] ? 'Wave' : orch?.latest?.status || null);
  const updatedAt = orch?.latest?.startedAt || prog?.run?.updated || lastAt || null;

  return {
    tool: 'workflow-status',
    status,
    phase,
    deliverable,
    currentTask,
    activeAgent,
    progress: {
      total: steps.length,
      done,
      running: running.length,
      blocked: blocked.length,
      pending,
    },
    blockers,
    updatedAt,
    sources,
    warnings,
  };
}

const VALUE_FLAGS = new Set(['--progress', '--run', '--journal', '--state']);

function parseCli(argv) {
  const opts = {};
  let i = argv[0] === 'status' ? 1 : 0;
  for (; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json' || a === '--help' || a === '-h') { opts[a === '-h' ? 'help' : a.slice(2)] = true; continue; }
    if (!VALUE_FLAGS.has(a)) return { error: `unknown argument: ${a}` };
    if (i + 1 >= argv.length || argv[i + 1].startsWith('--') || argv[i + 1] === '' || argv[i + 1] === '-h') {
      return { error: `missing value for ${a}` };
    }
    opts[a.slice(2)] = argv[++i];
  }
  return opts;
}

export function main(argv = process.argv.slice(2)) {
  if (argv.includes('--help') || argv.includes('-h')) {
    const out = argv.includes('--json') ? JSON.stringify(SCHEMA) : 'usage: node workflow-status.mjs [--progress <progress.json>] [--run <run.json>] [--journal <journal.jsonl>] [--state <state.json>] [--json]';
    process.stdout.write(`${out}\n`);
    return 0;
  }
  const opts = parseCli(argv);
  if (opts.error) {
    process.stdout.write(`${JSON.stringify({ tool: 'workflow-status', error: opts.error })}\n`);
    process.exitCode = 2;
    return 2;
  }
  const res = collectWorkflowStatus(opts);
  const text = opts.json
    ? JSON.stringify(res)
    : `status=${res.status} phase=${res.phase ?? '-'} deliverable=${res.deliverable ?? '-'} task=${res.currentTask ?? '-'} done=${res.progress.done}/${res.progress.total} blockers=${res.blockers.length}`;
  process.stdout.write(`${text}\n`);
  return 0;
}

let isMain = false;
try { isMain = !!process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url); } catch { /* */ }
if (isMain) main();
