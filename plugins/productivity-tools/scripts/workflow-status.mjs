#!/usr/bin/env node
// Read-only live status telemetry (PT-012): summarizes progress.json, run.json, journal.jsonl
// into a single JSON snapshot or concise text block without mutating any state file.
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCHEMA = {
  tool: 'workflow-status',
  commands: ['status'],
  flags: ['--progress', '--run', '--journal', '--json', '--help'],
};

// Upper bound, in UTF-8 bytes, of every free-text field the tool prints (blockers, labels, warnings),
// and of how many blockers and warnings are listed.
const MAX_FIELD_BYTES = 2000;
const MAX_LIST_ITEMS = 20;
const clip = (v) => {
  let t = typeof v === 'string' ? v : (JSON.stringify(v) ?? String(v));
  if (Buffer.byteLength(t) <= MAX_FIELD_BYTES) return t;
  let out = '';
  let bytes = 0;
  for (const ch of t) { // iterates by code point: never splits a surrogate pair
    const n = Buffer.byteLength(ch);
    if (bytes + n > MAX_FIELD_BYTES) break;
    out += ch;
    bytes += n;
  }
  return `${out}...[cut]`;
};
const clipv = (v) => (v === null || v === undefined || typeof v === 'number' || typeof v === 'boolean' ? v : clip(v));
const clipList = (list) => (list.length > MAX_LIST_ITEMS
  ? [...list.slice(0, MAX_LIST_ITEMS).map(clip), `+${list.length - MAX_LIST_ITEMS} more`]
  : list.map(clip));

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
    // Never echo e.message: a JSON parse error quotes bytes of the file.
    warnings.push(e instanceof SyntaxError ? `${label} invalid JSON` : `${label} unreadable (${e.code || 'error'})`);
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
  let text;
  try { text = readFileSync(p, 'utf8'); } catch (e) {
    warnings.push(`journal unreadable (${e.code || 'error'})`);
    return [];
  }
  const lines = text.split(/\r?\n/).filter(Boolean);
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
  const lastAgent = activeAgents.length ? activeAgents[activeAgents.length - 1] : null;
  const activeAgent = lastAgent ? (lastAgent.label || lastAgent.agentType || lastAgent.agentId || null) : null;

  const blockers = [];
  if (prog?.run?.question) blockers.push(prog.run.question);
  if (Array.isArray(prog?.manual)) {
    for (const m of prog.manual) {
      if (!m || m.open === false) continue;
      blockers.push(`manual${m.step != null ? ` T${m.step}` : ''}${m.kind ? ` [${m.kind}]` : ''}: ${m.text || 'open'}`);
    }
  }
  for (const b of blocked) blockers.push(`T${b.n}: ${b.status}${b.note ? ` (${b.note})` : ''}`);
  if (runJson?.stale?.why) blockers.push(`stale: ${runJson.stale.why}`);

  const deliverable = prog?.plan?.id || prog?.piece || runJson?.stale?.E || null;
  const currentTask = running[0]?.n ?? (blocked[0]?.n ?? null);
  const status = prog?.run?.status || (sources.length ? 'unknown' : 'no-sources');
  const phase = lastPhase || (running[0]?.status === 'review-owed' ? 'Review' : running[0] ? 'Wave' : null);
  const updatedAt = prog?.run?.updated || lastAt || null;

  return {
    tool: 'workflow-status',
    status: clipv(status),
    phase: clipv(phase),
    deliverable: clipv(deliverable),
    currentTask: clipv(currentTask),
    activeAgent: clipv(activeAgent),
    progress: {
      total: steps.length,
      done,
      running: running.length,
      blocked: blocked.length,
      pending,
    },
    blockerCount: blockers.length,
    blockers: clipList(blockers),
    updatedAt: clipv(updatedAt),
    sources,
    warnings: clipList(warnings),
  };
}

const VALUE_FLAGS = new Set(['--progress', '--run', '--journal']);

function parseCli(argv) {
  const opts = {};
  let i = argv[0] === 'status' ? 1 : 0;
  for (; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json' || a === '--help' || a === '-h') { opts[a === '-h' ? 'help' : a.slice(2)] = true; continue; }
    if (!VALUE_FLAGS.has(a)) return { error: `unknown argument: ${clip(a)}` };
    if (i + 1 >= argv.length || argv[i + 1].startsWith('--') || argv[i + 1] === '' || argv[i + 1] === '-h') {
      return { error: `missing value for ${a}` };
    }
    opts[a.slice(2)] = argv[++i];
  }
  return opts;
}

export function main(argv = process.argv.slice(2)) {
  if (argv.includes('--help') || argv.includes('-h')) {
    const out = argv.includes('--json') ? JSON.stringify(SCHEMA) : 'usage: node workflow-status.mjs [--progress <progress.json>] [--run <run.json>] [--journal <journal.jsonl>] [--json]';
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
    : `status=${res.status} phase=${res.phase ?? '-'} deliverable=${res.deliverable ?? '-'} task=${res.currentTask ?? '-'} done=${res.progress.done}/${res.progress.total} blockers=${res.blockerCount}`;
  process.stdout.write(`${text}\n`);
  return 0;
}

let isMain = false;
try { isMain = !!process.argv[1] && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url)); } catch { /* not a script run */ }
if (isMain) main();
