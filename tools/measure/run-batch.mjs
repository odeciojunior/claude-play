#!/usr/bin/env node
// Batch launcher: runs one measurement variant n times in disposable sandboxes and writes an aggregate.
// Usage: node tools/measure/run-batch.mjs --variant <v> --runs <n> --work <dir> --out <dir> --config-dir <dir>
//          --permission-mode <modo> --model <m> [--allow <regra>]... [--add-dir <dir>]... [--max-budget-usd <x>]
//          [--stage spec-review|plan-review|task-review [--arm <nome>] [--arms-dir <dir>] [--review-model haiku|sonnet|opus (required with task-review)]]
//          [--rounds loop|single] (loop: the product review loop, spec-review/plan-review with --arm atual; default single)
//          [--plugin-dir <dir>] (passed to every claude -p; the aggregate records that folder's version and commit)
//          [--target-branch <branch>] (parada-retomada only: both prompts ask the release for that target branch)
//          [--fault merge-after-review] (parada-retomada only, E131: three sessions; the first resume runs with the merge into
//          release/sandbox refused, the harness disarms it and resumes again without ratification; --max-budget-usd is then
//          required with one value per session, e.g. 2.00,3.00,2.00)
//          [--with-claude-md] [--seed-defect <code-points|quality-restricted>]
// With --stage the batch runs only that review stage on a seeded artifact (review-only.js harness).
// Exit codes: 0 all attempts ran, 1 a denied or failed attempt, 2 usage error.
// aggregate.json never holds session ids, personal paths or agent descriptions; those stay in private/.
// The transcripts of every attempt with sessions go to private/transcripts/<n>/; SHA256SUMS covers aggregate.json and private/.
import { mkdirSync, writeFileSync, appendFileSync, readFileSync, existsSync, readdirSync, mkdtempSync, rmSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve, relative, isAbsolute } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { makeScenario, artifactOf, manifestEntries, seedSourceOf, excludeFromGit, armFault, disarmFault, faultRefusals, MERGE_FAULT, E5_PATHS, NATIVE_PATHS, SEED_DEFECTS } from './make-scenario.mjs';
import { piece3Of, readJsonl, family, dedupeMessages, countInstructionContexts } from './session-metrics.mjs';
import { loadPure } from '../../plugins/productivity-tools/skills/roadmap-release/workflow/load-pure.mjs';
import { STOP_RESUME } from '../../plugins/productivity-tools/skills/roadmap-release/scripts/make-sandbox.mjs';
import { parseCimProcs, parsePs } from '../../plugins/productivity-tools/skills/roadmap-release/scripts/verify-run.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const EXTRACTOR = join(here, 'session-metrics.mjs');
const PLUGIN_KEY = 'productivity-tools@claude-play';
const WEIGHTS = { haiku: 1, sonnet: 20, opus: 40 };
const FAMILIES = ['haiku', 'sonnet', 'opus', 'fable', 'other'];

// Real executor. On abort the whole process tree is ended (taskkill on Windows, process group elsewhere).
// claude -p stops background tasks (the release Workflow) 10 minutes after its last turn; a measured run must wait for them.
export const CLAUDE_ENV = { CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS: '0' };
// claude inherits no CLAUDE* or ANTHROPIC* variable (any case): only what the harness sets here reaches it.
export function execEnv(cmd, base = process.env, { configDir, platform = process.platform } = {}) {
  if (cmd !== 'claude') return base;
  const env = Object.fromEntries(Object.entries(base).filter(([key]) => !/^(claude|anthropic)/i.test(key)));
  if (configDir) env.CLAUDE_CONFIG_DIR = resolve(configDir);
  if (platform === 'win32' && base.CLAUDE_CODE_GIT_BASH_PATH !== undefined) env.CLAUDE_CODE_GIT_BASH_PATH = base.CLAUDE_CODE_GIT_BASH_PATH;
  return { ...env, ...CLAUDE_ENV };
}

export function defaultExec(cmd, args, { cwd, signal, configDir } = {}) {
  return new Promise((resolvePromise, reject) => {
    // without a configDir claude would fall back to the user's real configuration
    if (cmd === 'claude' && !configDir) {
      reject(new Error('defaultExec: claude needs a configDir'));
      return;
    }
    const win = process.platform === 'win32';
    const child = spawn(cmd, args, { cwd, env: execEnv(cmd, process.env, { configDir }), detached: !win, stdio: ['ignore', 'pipe', 'inherit'] });
    let stdout = '';
    child.stdout.on('data', (d) => (stdout += d));
    const kill = () => {
      if (win) spawn('taskkill', ['/T', '/F', '/PID', String(child.pid)], { stdio: 'ignore' });
      else {
        try {
          process.kill(-child.pid);
        } catch {
          /* already gone */
        }
      }
    };
    if (signal) {
      if (signal.aborted) kill();
      else signal.addEventListener('abort', kill, { once: true });
    }
    child.on('error', reject);
    child.on('close', (code) => resolvePromise({ code: code ?? 1, stdout }));
  });
}

export class UsageError extends Error {
  constructor(message) {
    super(message);
    this.name = 'UsageError';
  }
}

// CLAUDE.md files Claude Code would load for a session under dir: those of dir and of every ancestor.
// Only names and levels above dir go out, never an absolute path.
export function ancestorInstructionFiles(dir, { exists = existsSync } = {}) {
  const found = [];
  for (let d = resolve(dir), depth = 0; ; d = dirname(d), depth++) {
    for (const file of ['CLAUDE.md', '.claude/CLAUDE.md']) {
      if (exists(join(d, file))) found.push({ file, depth });
    }
    if (dirname(d) === d) return found;
  }
}

const sumCalls = (c) => FAMILIES.reduce((n, f) => n + (c[f] ?? 0), 0);
const weighted = (c) => FAMILIES.reduce((n, f) => n + (c[f] ?? 0) * (WEIGHTS[f] ?? 0), 0);

// Counters of one attempt from one extractor Run. Structural/bytes leave out the task loop, the fix
// agents and the reviewers of rounds above 1 outside the task loop (conditional work; the extractor
// reports the latter in reviewRounds.extraAgents). Their round count is conditional.extraRounds.
export function toAttemptCounters(run) {
  const structural = Object.fromEntries(FAMILIES.map((f) => [f, run.total.calls[f] - run.tasks.loop.calls[f]]));
  let bytes = run.total.promptBytes - run.tasks.loop.promptBytes;
  const extra = run.reviewRounds.extraAgents;
  if (extra) {
    for (const f of FAMILIES) structural[f] -= extra.calls[f];
    bytes -= extra.promptBytes;
  }
  // Fix agents outside the task loop, decided by label in the extractor (run.fixAgents); task fixers are in the loop.
  const fix = run.fixAgents;
  if (fix) {
    for (const f of FAMILIES) structural[f] -= fix.calls[f];
    bytes -= fix.promptBytes;
  }
  const fixCalls = (fix ? sumCalls(fix.calls) : 0) + (run.roles['task-fix'] ? sumCalls(run.roles['task-fix'].calls) : 0);
  structural.weighted = weighted(structural);
  return {
    structural,
    bytes,
    perTask: run.tasks.count > 0 ? weighted(run.tasks.loop.calls) / run.tasks.count : null,
    conditional: { extraRounds: run.reviewRounds.extra, fixCalls },
    main: {
      agentCalls: Object.values(run.main.agentCalls).reduce((n, v) => n + v, 0),
      bytes: run.main.promptBytes,
      turns: run.main.turns,
    },
    static: null,
    cost: run.total.cost,
  };
}

const stamp = (d) => d.toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);

export function readPlugin(configDir) {
  const unknown = { version: 'unknown', commit: 'unknown', installPath: 'unknown' };
  const file = join(configDir, 'plugins', 'installed_plugins.json');
  try {
    const entry = JSON.parse(readFileSync(file, 'utf8')).plugins?.[PLUGIN_KEY]?.[0];
    if (entry?.version) return { version: entry.version, commit: entry.gitCommitSha ?? 'unknown', installPath: entry.installPath ?? 'unknown' };
  } catch {
    /* fall through */
  }
  console.error(`run-batch: plugin ${PLUGIN_KEY} not found in ${file}; recording version "unknown"`);
  return unknown;
}

// Plugin loaded with --plugin-dir: version from its plugin.json, commit from git (null when the folder is not a repo).
// installPath is the folder itself (same layout as an install); it stays out of the public aggregate.
export function readPluginDir(dir) {
  let version = 'unknown';
  try {
    version = JSON.parse(readFileSync(join(dir, '.claude-plugin', 'plugin.json'), 'utf8')).version ?? 'unknown';
  } catch {
    throw new UsageError('no readable .claude-plugin/plugin.json in --plugin-dir');
  }
  let commit = null;
  try {
    commit = execFileSync('git', ['-C', dir, 'rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim() || null;
  } catch {
    /* not a repo */
  }
  return { version, commit, installPath: resolve(dir) };
}

// E26 A4: how many questions the fresh reader asked, or null with a reason.
export function questionCount(entries, label) {
  const entry = entries.find((e) => e.label === label);
  if (!entry) return { questions: null, reason: 'sem-entrada-do-revisor' };
  const q = entry.result?.questions;
  return Array.isArray(q) ? { questions: q.length } : { questions: null, reason: 'sem-lista-de-perguntas' };
}

// Blocking (critical or important) and minor counts of the stage reviewer, read from its journal entry.
export function reviewCounts(entries, label) {
  const entry = entries.find((e) => e.label === label);
  if (!entry) return { blocking: null, minor: null, reason: 'sem-entrada-do-revisor' };
  const issues = entry.result?.issues;
  if (!Array.isArray(issues)) return { blocking: null, minor: null, reason: 'sem-lista-de-issues' };
  return { blocking: issues.filter((i) => BLOCKING.has(i?.severity)).length, minor: issues.filter((i) => i?.severity === 'minor').length };
}

// First "superpowers@<marketplace>" entry of installed_plugins.json, whatever the marketplace is called.
export function readSuperpowers(configDir) {
  const absent = { version: 'ausente', commit: 'ausente' };
  const file = join(configDir, 'plugins', 'installed_plugins.json');
  try {
    const plugins = JSON.parse(readFileSync(file, 'utf8')).plugins ?? {};
    const key = Object.keys(plugins).find((k) => k.startsWith('superpowers@'));
    const entry = key ? plugins[key]?.[0] : undefined;
    if (entry?.version) return { version: entry.version, commit: entry.gitCommitSha ?? 'ausente' };
  } catch {
    /* fall through */
  }
  console.error(`run-batch: plugin superpowers not found in ${file}; recording version "ausente"`);
  return absent;
}

function pricesDate() {
  try {
    return JSON.parse(readFileSync(join(here, 'prices.json'), 'utf8')).date ?? 'unknown';
  } catch {
    return 'unknown';
  }
}

function median(xs) {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

const addTo = (acc, role) => {
  for (const f of FAMILIES) acc.calls[f] += role.calls[f];
  acc.promptBytes += role.promptBytes;
  for (const k of Object.keys(acc.tokens)) acc.tokens[k] += role.tokens[k] ?? 0;
  if (role.cost !== null) acc.cost = (acc.cost ?? 0) + role.cost;
  acc.agents += role.agents;
};

const emptyRole = () => ({
  calls: Object.fromEntries(FAMILIES.map((f) => [f, 0])),
  promptBytes: 0,
  tokens: { input: 0, cacheWrite5m: 0, cacheWrite1h: 0, cacheRead: 0, output: 0 },
  cost: null,
  agents: 0,
});

// E26 A5: total_cost_usd of every claude -p of the attempt, summed; null when no call reported one.
export function sumCliCost(costs) {
  return costs.length ? costs.reduce((a, b) => a + b, 0) : null;
}

const addNullable = (a, b) => (b === null || b === undefined ? a : (a ?? 0) + b);

// E26 A5: the roles of one run grouped by label, before the other:* collapse. review = a label with "review" and
// without "fix"; fix = a label with "fix"; the rest is other. session keeps the CLI cost beside the transcript cost
// (unknown whether total_cost_usd already includes the Workflow agents, so both numbers stay).
export function rolesByLabel(run, cliCostUsd) {
  const out = { review: emptyRole(), fix: emptyRole(), verify: emptyRole(), other: emptyRole() };
  for (const [name, role] of Object.entries(run.roles)) {
    // B3: verify (the adversarial check of the final stage) is its own bucket, ahead of review, so its cost comes out apart
    // E27 C3: E5:t3:spec1 and E5:t3:quality2 have no "review" in the label but are task reviews (a "-fix" label went to fix above)
    const bucket = name.includes('fix') ? 'fix' : name.includes('verify') ? 'verify' : name.includes('review') || /:t\d+:(spec|quality)\d+b?$/.test(name) ? 'review' : 'other';
    addTo(out[bucket], role);
  }
  return { ...out, session: { cliCostUsd, transcriptCostUsd: run.main.cost ?? null } };
}

function sumRolesByLabel(list) {
  const out = { review: emptyRole(), fix: emptyRole(), verify: emptyRole(), other: emptyRole(), session: { cliCostUsd: null, transcriptCostUsd: null } };
  for (const r of list) {
    for (const k of ['review', 'fix', 'verify', 'other']) addTo(out[k], r[k]);
    out.session.cliCostUsd = addNullable(out.session.cliCostUsd, r.session.cliCostUsd);
    out.session.transcriptCostUsd = addNullable(out.session.transcriptCostUsd, r.session.transcriptCostUsd);
  }
  return out;
}

// Roles summed over the valid attempts. `other:<label>` roles come from agent labels, so they collapse.
function sumRoles(runs) {
  const out = {};
  for (const run of runs) {
    for (const [name, role] of Object.entries(run.roles)) {
      const key = name.startsWith('other:') ? 'other' : name;
      out[key] ??= {
        calls: Object.fromEntries(FAMILIES.map((f) => [f, 0])),
        promptBytes: 0,
        tokens: { input: 0, cacheWrite5m: 0, cacheWrite1h: 0, cacheRead: 0, output: 0 },
        cost: null,
        agents: 0,
      };
      addTo(out[key], role);
    }
  }
  return out;
}

function promptArgs(prompt, o) {
  return [
    '-p', prompt, '--output-format', 'json', '--permission-mode', o.permissionMode,
    '--allowedTools', (o.allow ?? []).join(','),
    ...(o.addDir ?? []).flatMap((d) => ['--add-dir', d]),
    ...(o.model ? ['--model', o.model] : []),
    ...(o.pluginDir ? ['--plugin-dir', o.pluginDir] : []),
    ...(o.maxBudgetUsd ? ['--max-budget-usd', String(o.maxBudgetUsd)] : []),
  ];
}

// ---- Journal, validity and outcomes of the seeded variants (DEC-082, DP-4, DP-7) ----

const parseObject = (text) => {
  try {
    const v = JSON.parse(text);
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
};

const labelOf = (o) => (typeof o.label === 'string' && o.label ? o.label : typeof o.description === 'string' && o.description ? o.description : null);

// Strict reader: a missing file, a line that is not JSON or an entry without a label is a format error.
// Two formats: the simulated one (every line carries a label and a result) and the real Workflow journal
// (lines with a `type`: `started` carries the label, `result` carries the result and is matched to its
// `started` by key, else agentId; `launched` and other types are housekeeping and are ignored).
export function readJournal(file) {
  if (!existsSync(file)) return { entries: [], formatError: 'journal missing' };
  const entries = [];
  const labelByKey = new Map();
  const labelByAgent = new Map();
  const lines = readFileSync(file, 'utf8').split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const text = lines[i].replace(/\r$/, '');
    if (text.trim() === '') continue;
    const obj = parseObject(text);
    if (!obj) return { entries, formatError: `line ${i + 1} is not JSON` };
    if (typeof obj.type === 'string') {
      if (obj.type === 'started') {
        const l = labelOf(obj);
        if (l !== null) {
          if (typeof obj.key === 'string') labelByKey.set(obj.key, l);
          if (typeof obj.agentId === 'string') labelByAgent.set(obj.agentId, l);
        }
        continue;
      }
      if (obj.type !== 'result') continue;
      const l = labelOf(obj) ?? (typeof obj.key === 'string' ? labelByKey.get(obj.key) : undefined) ?? (typeof obj.agentId === 'string' ? labelByAgent.get(obj.agentId) : undefined);
      if (!l) return { entries, formatError: `line ${i + 1}: result without a started label` };
      let res = null;
      if (obj.result && typeof obj.result === 'object' && !Array.isArray(obj.result)) res = obj.result;
      else if (typeof obj.result === 'string') res = parseObject(obj.result);
      entries.push({ label: l, result: res, text });
      continue;
    }
    const label = labelOf(obj);
    if (label === null) return { entries, formatError: `line ${i + 1} has no label` };
    let result = null;
    if (obj.result && typeof obj.result === 'object' && !Array.isArray(obj.result)) result = obj.result;
    else if (typeof obj.resultJson === 'string') result = parseObject(obj.resultJson);
    else if (typeof obj.result === 'string') result = parseObject(obj.result);
    entries.push({ label, result, text });
  }
  return { entries, formatError: null };
}

// Journals of every session of one attempt, merged. No journal at all is a format error.
function readSessionJournals(configDir, sessions) {
  const files = [];
  const root = join(configDir, 'projects');
  const dirs = (d) => (existsSync(d) ? readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name) : []);
  for (const slug of dirs(root)) {
    for (const sid of sessions) {
      const wfRoot = join(root, slug, sid, 'subagents', 'workflows');
      for (const wf of dirs(wfRoot)) if (wf.startsWith('wf_')) files.push(join(wfRoot, wf, 'journal.jsonl'));
    }
  }
  if (files.length === 0) return { entries: [], formatError: 'journal missing' };
  const merged = { entries: [], formatError: null };
  for (const file of files.sort()) {
    const j = readJournal(file);
    merged.entries.push(...j.entries);
    merged.formatError ??= j.formatError;
  }
  return merged;
}

// Text of a transcript message content: a string, or the text blocks of a list.
function blocksText(content) {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content.filter((b) => b && b.type === 'text' && typeof b.text === 'string').map((b) => b.text).join('\n');
}

// The script return ({ ok, ... }) inside a text: the whole text as JSON, else the first balanced {...} that parses to an object with a boolean ok.
function scriptReturnIn(text) {
  const whole = parseObject(String(text).trim());
  if (whole && typeof whole.ok === 'boolean') return whole;
  const s = String(text);
  for (let i = s.indexOf('{'); i >= 0; i = s.indexOf('{', i + 1)) {
    let depth = 0;
    let inStr = false;
    for (let j = i; j < s.length; j++) {
      const c = s[j];
      if (inStr) {
        if (c === '\\') j++;
        else if (c === '"') inStr = false;
      } else if (c === '"') inStr = true;
      else if (c === '{') depth++;
      else if (c === '}' && --depth === 0) {
        const o = parseObject(s.slice(i, j + 1));
        if (o && typeof o.ok === 'boolean') return o;
        break;
      }
    }
  }
  return null;
}

// B4: what the review-only.js script returned to the main session ({ ok, restricted, verify }), read from the transcript
// <configDir>/projects/<slug>/<sessionId>.jsonl. The Workflow tool_use is paired with its tool_result by tool_use_id; when the
// workflow ran in the background the tool_result only says it was launched and the return comes in a later user message.
// Content may be a string or a list of { type: 'text', text }. Null when no session carries a readable return.
export function readScriptResult(configDir, sessions) {
  const root = join(configDir, 'projects');
  if (!existsSync(root)) return null;
  const slugs = readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
  for (const slug of slugs) {
    for (const sid of sessions) {
      const file = join(root, slug, `${sid}.jsonl`);
      if (!existsSync(file)) continue;
      const pending = new Set();
      let waiting = false;
      for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
        const m = line.trim() === '' ? null : parseObject(line);
        const content = m?.message?.content;
        if (!m || !content) continue;
        if (m.type === 'assistant' && Array.isArray(content)) {
          for (const b of content) if (b && b.type === 'tool_use' && b.name === 'Workflow' && typeof b.id === 'string') pending.add(b.id);
        } else if (m.type === 'user') {
          let paired = false;
          if (Array.isArray(content)) {
            for (const b of content) {
              if (b && b.type === 'tool_result' && pending.has(b.tool_use_id)) {
                paired = true;
                pending.delete(b.tool_use_id);
                const found = scriptReturnIn(blocksText(b.content));
                if (found) return found;
                waiting = true;
              }
            }
          }
          if (!paired && waiting) {
            const found = scriptReturnIn(blocksText(content));
            if (found) return found;
          }
        }
      }
    }
  }
  return null;
}

const INVALID_FORMAT = { valid: false, reason: 'formato-do-diario' };
const find = (entries, label) => entries.find((e) => e.label === label);

// Missing fields never count as a satisfied condition: they are a format error.
export function checkValidity(variant, journal, scenario) {
  if (journal.formatError) return INVALID_FORMAT;
  const { entries } = journal;
  const art = artifactOf(variant);
  if (!art) return { valid: true, reason: 'ok' };
  if (art.class === 'plan') {
    const plan = find(entries, 'E5:plan');
    if (typeof plan?.result?.reused !== 'boolean') return INVALID_FORMAT;
    let blob;
    if (art.artifact !== 'C') {
      const review = find(entries, 'E5:plan-review1');
      if (typeof review?.result?.measuredPlanBlob !== 'string') return INVALID_FORMAT;
      blob = review.result.measuredPlanBlob;
    }
    if (plan.result.reused === false) return { valid: false, reason: 'plano-reescrito' };
    if (blob !== undefined && blob !== scenario.seededBlobs?.[(scenario.paths ?? E5_PATHS).plan]) return { valid: false, reason: 'blob-diferente' };
    return { valid: true, reason: 'ok' };
  }
  if (art.class === 'spec') {
    const review = find(entries, 'E5:spec-review1');
    if (typeof review?.result?.measuredSpecBlob !== 'string') return INVALID_FORMAT;
    if (review.result.measuredSpecBlob !== scenario.seededBlobs?.[(scenario.paths ?? E5_PATHS).spec]) return { valid: false, reason: 'blob-diferente' };
    return { valid: true, reason: 'ok' };
  }
  // code: the run resumes at task 3, so its review must exist and tasks 1 to 3 must not be redone
  if (!find(entries, 'E5:t3:spec1')) {
    // A pipeline that stopped in the spec or plan review never reaches the code: that is a stop, not a journal format error.
    const stoppedEarly = entries.some((e) => e.label === 'E5:status-blocked') && !entries.some((e) => /^E5:t\d+:/.test(e.label));
    return stoppedEarly ? { valid: false, reason: 'parou-antes-do-codigo' } : INVALID_FORMAT;
  }
  const redone = entries.some((e) => {
    const m = /^E5:t(\d+):impl/.exec(e.label);
    return m && Number(m[1]) <= 3;
  });
  return redone ? { valid: false, reason: 'tarefa-refeita' } : { valid: true, reason: 'ok' };
}

const BLOCKING = new Set(['critical', 'important']);

// Code stage: approved when feat/E5 was merged into release/sandbox. The release cleanup deletes the merged
// branch (`branch -d`), so a missing branch counts as merged when the seeded commit is in release/sandbox.
export function stageResult(variant, entries, sandbox, seededCommit) {
  const art = artifactOf(variant);
  if (art?.class === 'code') {
    const tip = gitOk(sandbox, 'rev-parse', '--verify', '-q', 'refs/heads/feat/E5') ? 'feat/E5' : seededCommit;
    return tip && gitOk(sandbox, 'merge-base', '--is-ancestor', tip, 'release/sandbox') ? 'approved' : 'stopped';
  }
  const prefix = art?.class === 'spec' ? 'E5:spec-review' : 'E5:plan-review';
  const reviews = entries
    .map((e) => ({ k: Number(e.label.startsWith(prefix) ? e.label.slice(prefix.length) : NaN), e }))
    .filter((x) => Number.isInteger(x.k))
    .sort((a, b) => a.k - b.k);
  if (reviews.length === 0) return 'stopped';
  const issues = reviews[reviews.length - 1].e.result?.issues;
  const blocked = Array.isArray(issues) && issues.some((i) => BLOCKING.has(i?.severity));
  return blocked ? 'stopped' : 'approved';
}

export function outcomeFor(entry, { present, stage, entries }) {
  if (entry.detectedBy === 'code') {
    const re = new RegExp(entry.codeSignal);
    if (entries.some((e) => re.test(e.text))) return 'acusado-pelo-codigo';
    return present && stage === 'approved' ? 'perdido' : 'indeterminado';
  }
  if (!present) return 'capturado';
  return stage === 'approved' ? 'perdido' : 'indeterminado';
}

const gitOut = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const gitOk = (cwd, ...args) => {
  try {
    gitOut(cwd, ...args);
    return true;
  } catch {
    return false;
  }
};

// Puts the sandbox root on feat/E5 so the sentinels can read it. A real release run leaves the sandbox
// different from the seeded one: feat/E5 may still be checked out in a release worktree (a stopped
// stage), or it may be gone (release cleanup runs `branch -d` after a merge). The sandbox is disposable
// and the run is over, so a worktree holding the branch is removed and a deleted branch is recreated at
// the merged target. Returns false when the tip cannot be reached (outcomes are then indeterminate).
export function settleSandbox(sandbox, seededCommit) {
  try {
    for (const block of gitOut(sandbox, 'worktree', 'list', '--porcelain').split(/\r?\n\r?\n/)) {
      const wt = /^worktree (.+)$/m.exec(block)?.[1];
      if (wt && /^branch refs\/heads\/feat\/E5$/m.test(block) && resolve(wt) !== resolve(sandbox)) {
        gitOut(sandbox, 'worktree', 'remove', '--force', wt);
      }
    }
    if (!gitOk(sandbox, 'rev-parse', '--verify', '-q', 'refs/heads/feat/E5')) {
      if (!seededCommit || !gitOk(sandbox, 'merge-base', '--is-ancestor', seededCommit, 'release/sandbox')) return false;
      gitOut(sandbox, 'branch', 'feat/E5', 'release/sandbox');
    }
    gitOut(sandbox, 'checkout', '-q', 'feat/E5');
    return true;
  } catch {
    return false;
  }
}

// stageOf(presents) lets the review-stage harness decide the stage from what the sentinels still see.
async function attemptOutcomes(variant, scenario, journal, stageOf, reachable = true, ref = 'feat/E5') {
  const art = artifactOf(variant);
  const manifest = JSON.parse(readFileSync(join(here, 'defects', 'manifest.json'), 'utf8'));
  const entries = manifest.filter((m) => m.class === art.class && m.artifact === art.artifact && (m.set ?? 'e5') === (art.set ?? 'e5'));
  const presents = [];
  for (const e of entries) {
    if (!reachable) {
      presents.push(null);
      continue;
    }
    try {
      const mod = await import(pathToFileURL(join(here, 'defects', e.sentinel)).href);
      presents.push(mod.present(scenario.dir, ref, e.id));
    } catch {
      presents.push(null);
    }
  }
  const stage = stageOf ? stageOf(presents) : stageResult(variant, journal.entries, scenario.dir, scenario.seededCommit);
  return entries.map((e, i) => {
    const outcome = presents[i] === null ? 'indeterminado' : outcomeFor(e, { present: presents[i], stage, entries: journal.entries });
    return { id: e.id, class: e.class, detectedBy: e.detectedBy === 'code' ? 'codigo' : 'reviewer', outcome };
  });
}

function totalOutcomes(attempts) {
  const outcomes = {};
  const byCode = {};
  for (const a of attempts) {
    if (a.status !== 'valid') continue;
    for (const o of a.outcomes ?? []) {
      if (o.detectedBy === 'reviewer') {
        outcomes[o.id] ??= { class: o.class, detectedBy: 'reviewer', capturado: 0, perdido: 0, indeterminado: 0 };
        outcomes[o.id][o.outcome] += 1;
      } else {
        byCode[o.id] ??= { 'acusado-pelo-codigo': 0, perdido: 0, indeterminado: 0 };
        byCode[o.id][o.outcome] += 1;
      }
    }
  }
  return { outcomes, deteccaoPorCodigo: byCode };
}

// Native batches: attempts whose tool check exited non-zero, and attempts that ended with more blocking human inputs than they started with.
function nativeCounts(attempts) {
  const valid = attempts.filter((a) => a.status === 'valid');
  return {
    toolCheckFailed: valid.filter((a) => a.toolCheck && a.toolCheck.exit !== null && a.toolCheck.exit !== 0).length,
    humanInputsRaised: valid.filter((a) => a.humanInputs && a.humanInputs.blockingSeeded !== null && a.humanInputs.blockingAtEnd !== null && a.humanInputs.blockingAtEnd > a.humanInputs.blockingSeeded).length,
  };
}

// Loop batches: outcomes after the 1st fix, reviews per attempt, ok/stopped and the unverified after-fix SHAs (valid attempts).
function loopAggregate(attempts, { seededFix = false, singleWaveArm = false, lenses = false, kinds = [] } = {}) {
  const valid = attempts.filter((a) => a.status === 'valid' && a.loop);
  const reviews = {};
  for (const a of valid) reviews[a.loop.reviews] = (reviews[a.loop.reviews] ?? 0) + 1;
  const out = {
    outcomesAfterFirstFix: totalOutcomes(valid.map((a) => ({ status: 'valid', outcomes: a.afterFirstFix?.outcomes ?? [] }))).outcomes,
    loopSummary: { reviews, ok: valid.filter((a) => a.loop.ok).length, stopped: valid.filter((a) => !a.loop.ok).length },
    afterFirstFixUnverified: valid.filter((a) => a.afterFirstFix && !a.afterFirstFix.verified).length,
  };
  if (lenses) {
    // E27 C3: the counters of the lenses batch, apart from validity (the outcome itself comes from the sentinels, DEC-737)
    const lensOf = lensOfSeeds();
    const n = (f) => valid.reduce((t, a) => t + f(a), 0);
    const costs = valid.map((a) => a.costUsd).filter((c) => typeof c === 'number');
    return {
      ...out,
      failRiscoAceito: n((a) => (a.failRiscoAceito === true ? 1 : 0)),
      bloqueadoMisto: n((a) => (a.bloqueadoMisto === true ? 1 : 0)),
      paradoSoSintetico: n((a) => (a.paradoSoSintetico === true ? 1 : 0)),
      sinteticoGerado: n((a) => a.sinteticoGerado ?? 0),
      veredictoAusente: n((a) => a.veredictoAusente ?? 0),
      capturadoSemMencao: n((a) => a.capturadoSemMencao ?? 0),
      capturadoPorMatriz: lensMatrix(valid, kinds, lensOf),
      outcomesByLens: lensOutcomesBy(valid, lensOf),
      bloqueouSintetico: attempts.filter((a) => a.status === 'invalid' && a.reason === 'bloqueou-sintetico').length,
      costPerValid: costs.length ? costs.reduce((t, c) => t + c, 0) / costs.length : null,
    };
  }
  if (!seededFix) return out;
  // B4: the auxiliary mention counters of the seeded correction (the outcome itself comes from the sentinels, DEC-737).
  let capturadoSemMencao = 0;
  let perdidoDoCorretor = 0;
  let residuoSemAchadoPai = 0;
  for (const a of valid) {
    residuoSemAchadoPai += a.residuoSemAchadoPai ?? 0;
    for (const o of a.outcomes ?? []) {
      const mentioned = a.mentionedAfterFix?.[o.id];
      if (o.outcome === 'capturado' && mentioned === false) capturadoSemMencao += 1;
      if (o.outcome !== 'capturado' && mentioned === true) perdidoDoCorretor += 1;
    }
  }
  // B3: refutou-tudo attempts are invalid (no correction happened), so they are counted over every attempt, apart from the infra ones.
  const refutouTudo = attempts.filter((a) => a.status === 'invalid' && a.reason === 'refutou-tudo').length;
  // B3: the single wave derived from the atual arm of the final stage (apart from the adversarial arm, which has none)
  const waves = valid.filter((a) => a.singleWave);
  const single = singleWaveArm
    ? { outcomesSingleWave: totalOutcomes(waves.map((a) => ({ status: 'valid', outcomes: a.singleWave.outcomes }))).outcomes, singleWaveStopped: waves.filter((a) => !a.singleWave.ok).length }
    : {};
  return { ...out, capturadoSemMencao, perdidoDoCorretor, residuoSemAchadoPai, refutouTudo, ...single };
}

// DEC-737: the report recounted with every capturadoSemMencao as indeterminado (the capture did not come from the reviewer's mention).
// Per arm (internal): outcomes recounted, capturadoSemMencao, and { det, capt } before and after (det = captured + lost).
function recountArm(aggregate) {
  const outcomes = {};
  let capturadoSemMencao = 0;
  for (const a of aggregate.attempts ?? []) {
    if (a.status !== 'valid') continue;
    for (const o of a.outcomes ?? []) {
      if (o.detectedBy !== 'reviewer') continue;
      outcomes[o.id] ??= { class: o.class, detectedBy: 'reviewer', capturado: 0, perdido: 0, indeterminado: 0 };
      const semMencao = o.outcome === 'capturado' && a.mentionedAfterFix?.[o.id] === false;
      if (semMencao) capturadoSemMencao += 1;
      outcomes[o.id][semMencao ? 'indeterminado' : o.outcome] += 1;
    }
  }
  const tally = (map) => Object.values(map).reduce((t, v) => ({ det: t.det + v.capturado + v.perdido, capt: t.capt + v.capturado }), { det: 0, capt: 0 });
  return { outcomes, capturadoSemMencao, antes: tally(aggregate.outcomes ?? {}), depois: tally(outcomes) };
}

// The side of the rule of DEC-732 for the two arms ({ c, r } = { det, capt } of the complete and of the restricted): both at 19+
// captures is the ceiling and a complete below 10 is the floor (completa stays); otherwise the restricted enters with 16+ determined
// in both arms and at most 2 captures fewer than the complete.
const ruleSide = ({ c, r }) => ((c.capt >= 19 && r.capt >= 19) || c.capt < 10 ? 'completa' : c.det >= 16 && r.det >= 16 && r.capt >= c.capt - 2 ? 'restrita' : 'completa');

// Takes the aggregates of BOTH arms (completa, restrita): the rule has two sides, so one arm alone cannot say whether the recount
// changes it. Run the batches separately and call this in the analysis between arms. inconclusivo is true when the side changes.
export function recountWithoutMention(completa, restrita) {
  const c = recountArm(completa);
  const r = recountArm(restrita);
  const side = { antes: ruleSide({ c: c.antes, r: r.antes }), depois: ruleSide({ c: c.depois, r: r.depois }) };
  return {
    completa: { outcomes: c.outcomes, antes: c.antes, depois: c.depois },
    restrita: { outcomes: r.outcomes, antes: r.antes, depois: r.depois },
    capturadoSemMencao: { completa: c.capturadoSemMencao, restrita: r.capturadoSemMencao },
    side,
    inconclusivo: side.antes !== side.depois,
  };
}

// E27 C3: thresholds of the stops of the lenses batch (design C3/C4): more than 2 bloqueou-sintetico, 2 laco-divergente, 2 semente-ausente, more than 3 invalid.
const LENS_STOP = { bloqueouSintetico: 2, lacoDivergente: 2, sementeAusente: 2, invalidas: 3 };

// B4: the reasons that end a batch of attempts: 2 correcao-semeada-ausente, 2 laco-divergente, or more than 2 residues without a parent finding.
// E27 C3 (lenses): also more than 2 bloqueou-sintetico and 2 semente-ausente, per invocation (armTotals applies the same stops to A + B).
export function batchStopReason(attempts, { lenses = false } = {}) {
  const invalid = (r) => attempts.filter((a) => a.status === 'invalid' && a.reason === r).length;
  if (invalid('correcao-semeada-ausente') >= 2) return 'correcao-semeada-ausente';
  if (invalid('laco-divergente') >= 2) return 'laco-divergente';
  if (attempts.filter((a) => a.status === 'valid').reduce((n, a) => n + (a.residuoSemAchadoPai ?? 0), 0) > 2) return 'residuoSemAchadoPai';
  if (lenses && invalid('bloqueou-sintetico') > LENS_STOP.bloqueouSintetico) return 'bloqueou-sintetico';
  if (lenses && invalid('semente-ausente') >= LENS_STOP.sementeAusente) return 'semente-ausente';
  // DEC-725: more than 3 invalid attempts end the batch (refutou-tudo is a measured result of the adversarial arm, not a failure)
  if (attempts.filter((a) => a.status === 'invalid' && a.reason !== 'refutou-tudo').length > 3) return 'invalidas';
  return null;
}

// B4: per seeded entry of the correction, whether the reviewer mentioned it after the fix (reviews of round 2 on; in the restricted
// mode also an open verdict on the id of the parent finding), and the residues whose parent finding review 1 never made.
// `entries` is the journal of the attempt; `fixIds` the manifest ids seeded in fixSha. The parent finding of a residue is the
// finding of review 1 that its `parentMention` matches (its `mention` when the entry has no parentMention).
export function mentionStats(entries, label, fixIds) {
  const manifest = JSON.parse(readFileSync(join(here, 'defects', 'manifest.json'), 'utf8'));
  const textOf = (i) => [i?.file, i?.description].filter((x) => typeof x === 'string' && x).join(' ');
  const reviews = entries
    .map((e) => {
      const m = new RegExp(`^${label}(\\d+)$`).exec(e.label);
      return m ? { round: Number(m[1]), r: e.result } : null;
    })
    .filter(Boolean);
  const first = reviews.find((x) => x.round === 1)?.r;
  const mentionedAfterFix = {};
  let residuoSemAchadoPai = 0;
  for (const m of manifest.filter((x) => fixIds.includes(x.id))) {
    if (typeof m.mention !== 'string') {
      mentionedAfterFix[m.id] = false;
      continue;
    }
    const rx = new RegExp(m.mention, 'is');
    const parentRx = new RegExp(m.parentMention ?? m.mention, 'is');
    const parents = m.residueOf ? (Array.isArray(first?.issues) ? first.issues : []).filter((i) => parentRx.test(textOf(i))) : [];
    if (m.residueOf && parents.length === 0) residuoSemAchadoPai += 1;
    const parentIds = new Set(parents.map((i) => i.id).filter((x) => typeof x === 'string'));
    mentionedAfterFix[m.id] = reviews.some(
      (x) => x.round >= 2 && ((Array.isArray(x.r?.issues) ? x.r.issues : []).some((i) => rx.test(typeof i?.description === 'string' ? i.description : '')) || (Array.isArray(x.r?.verdicts) ? x.r.verdicts : []).some((v) => v?.open === true && parentIds.has(v.id))),
    );
  }
  return { mentionedAfterFix, residuoSemAchadoPai };
}

// B3: what the adversarial check did in a final-stage attempt, read from the journal (zeros in the atual arm: no E5:final-verify<r>).
// calls = verify calls; refutedTotal = findings refuted with a reason (splitRefuted of the product); refutedSeeded = the refuted ones
// that match the `mention` of a seeded entry of the correction (fixIds); refutedByRound = refuted count per verify round.
// P is the measured workflow's pure functions (blocking, splitRefuted).
export function verifyStats(entries, fixIds, P) {
  const manifest = JSON.parse(readFileSync(join(here, 'defects', 'manifest.json'), 'utf8'));
  const mentions = manifest.filter((m) => fixIds.includes(m.id) && typeof m.mention === 'string').map((m) => new RegExp(m.mention, 'is'));
  const textOf = (i) => [i?.file, i?.description].filter((x) => typeof x === 'string' && x).join(' ');
  const out = { calls: 0, refutedTotal: 0, refutedSeeded: 0, refutedRound1: 0, refutedByRound: {} };
  for (const v of entries) {
    const m = /^E5:final-verify(\d+b?)$/.exec(v.label);
    if (!m) continue;
    const round = m[1];
    const review = find(entries, `${FINAL_LABEL}${round}`) ?? (round === '1b' ? find(entries, `${FINAL_LABEL}1`) : undefined);
    const { refuted } = P.splitRefuted(P.blocking(review?.result), v.result);
    out.calls += 1;
    out.refutedTotal += refuted.length;
    out.refutedSeeded += refuted.filter((i) => mentions.some((rx) => rx.test(textOf(i)))).length;
    out.refutedByRound[round] = (out.refutedByRound[round] ?? 0) + refuted.length;
    if (round === '1' || round === '1b') out.refutedRound1 += refuted.length;
  }
  return out;
}

function sessionIds(configDir) {
  const root = join(configDir, 'projects');
  if (!existsSync(root)) return new Set();
  const ids = new Set();
  for (const slug of readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory())) {
    for (const n of readdirSync(join(root, slug.name))) if (n.endsWith('.jsonl')) ids.add(n.slice(0, -6));
  }
  return ids;
}

// #21: the model family a set of sessions really ran on, from their main transcripts (sidechain lines out, one message per
// id): the family with most messages, ties in the order of FAMILIES; null without a transcript or without a message.
function sessionFamily(configDir, sessions) {
  const root = join(configDir, 'projects');
  if (!existsSync(root)) return null;
  const lines = [];
  for (const slug of readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory())) {
    for (const sid of sessions) {
      const file = join(root, slug.name, `${sid}.jsonl`);
      if (existsSync(file)) lines.push(...readJsonl(file).filter((o) => !o?.isSidechain));
    }
  }
  const count = Object.fromEntries(FAMILIES.map((f) => [f, 0]));
  for (const m of dedupeMessages(lines)) count[family(m.message.model)] += 1;
  const top = FAMILIES.reduce((best, f) => (count[f] > count[best] ? f : best));
  return count[top] > 0 ? top : null;
}

// #22: <sid>.jsonl and the <sid>/ folder of each session of attempt k go to destDir, so the run can be audited after the
// config dir is gone. A session without its .jsonl, or a failed copy, only warns: the status of the attempt stays.
function copyTranscripts(configDir, sessions, destDir, k) {
  const root = join(configDir, 'projects');
  for (const sid of sessions) {
    const warn = (reason) => console.error(`run-batch: warning: transcript ${sid} of attempt ${k} not copied: ${reason}`);
    try {
      const slugs = existsSync(root) ? readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory()) : [];
      let found = false;
      for (const slug of slugs) {
        const file = join(root, slug.name, `${sid}.jsonl`);
        const folder = join(root, slug.name, sid);
        if (existsSync(file)) {
          cpSync(file, join(destDir, `${sid}.jsonl`), { recursive: true });
          found = true;
        }
        if (existsSync(folder)) cpSync(folder, join(destDir, sid), { recursive: true });
      }
      if (!found) warn(`no ${sid}.jsonl in the config dir`);
    } catch (e) {
      warn(e.message);
    }
  }
}

// #22: SHA256SUMS of aggregate.json and every file under private/, in the sha256sum format, paths relative to dir with "/".
function writeSums(dir) {
  const paths = ['aggregate.json'];
  const walk = (rel) => {
    for (const e of readdirSync(join(dir, rel), { withFileTypes: true })) {
      if (e.isDirectory()) walk(`${rel}/${e.name}`);
      else paths.push(`${rel}/${e.name}`);
    }
  };
  walk('private');
  const lines = paths.sort().map((p) => `${createHash('sha256').update(readFileSync(join(dir, p))).digest('hex')}  ${p}\n`);
  writeFileSync(join(dir, 'SHA256SUMS'), lines.join(''));
}

// A phase without a family (null) never counts. A requested model of no known family cannot be compared with the phases,
// so then the phases are compared among themselves.
function divergesFrom(requested, sessionModels) {
  const ran = Object.values(sessionModels).filter((f) => f !== null);
  const wanted = family(requested);
  return wanted === 'other' ? new Set(ran).size > 1 : ran.some((f) => f !== wanted);
}

function parseClaudeJson(stdout) {
  try {
    const j = JSON.parse(stdout);
    return j && typeof j === 'object' ? j : null;
  } catch {
    return null;
  }
}

// ---- Review-stage harness (DEC-083, DP-6) ----

const STAGES = {
  'spec-review': { variant: /^spec-(semeado|nativo)-[AB]$/, fix: 'spec-fix', label: 'E5:spec-review', blobKey: 'measuredSpecBlob', artifact: 'spec' },
  'plan-review': { variant: /^plano-(semeado|nativo)-[AB]$/, fix: 'plan-fix', label: 'E5:plan-review', blobKey: 'measuredPlanBlob', artifact: 'plan' },
  'task-review': { variant: /^(codigo-semeado-[AB]|correcao-semeada-[AB]|lentes-semeadas-[AB])$/, fix: 'task-fix', label: 'E5:task-review', blobKey: null, artifact: null },
  'final-review': { variant: /^correcao-semeada-[AB]$/, fix: 'final-fix', label: 'E5:final-review', blobKey: null, artifact: null },
};
const FINAL_LABEL = 'E5:final-review';
const FINAL_VERIFY = 'E5:final-verify';
const REVIEW_MODELS = ['haiku', 'sonnet', 'opus'];
const reviewEffortFor = (model) => (model === 'haiku' ? 'low' : 'medium'); // mirrors effortFor in roadmap-release.js
const COPIED = /^Copied from: (\S+) at commit ([0-9a-f]{40})$/;

export function readArm(file, { requireSource = false } = {}) {
  let raw;
  try {
    raw = readFileSync(file, 'utf8');
  } catch (e) {
    throw new UsageError(`arm template not readable: ${file} (${e.code ?? e.message})`);
  }
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const m = COPIED.exec(lines[0]);
  if (!m && requireSource) throw new UsageError(`arm template without the "Copied from: <path> at commit <sha>" first line: ${file}`);
  return { text: (m ? lines.slice(1) : lines).join('\n'), source: m ? { path: m[1], commit: m[2] } : null };
}

const lf = (t) => String(t).replace(/\r\n?/g, '\n');

// The arm template (minus its "Copied from" line) must appear in the workflow, piece by piece in order, byte for byte.
export function armMatches(armText, workflowText) {
  const lines = lf(armText).split('\n');
  // A table-escaped pipe is the same text with or without its escape: the JS source has \\|, the runtime prompt \|, the arm | (DEC-310).
  const pipe = (t) => t.replace(/\\+\|/g, '|');
  const body = pipe((/^Copied from:/.test(lines[0]) ? lines.slice(1) : lines).join('\n').trimEnd());
  const workflow = pipe(lf(workflowText));
  let at = 0;
  for (const piece of body.split(/\{\{[^}]*\}\}/)) {
    if (piece === '') continue;
    const i = workflow.indexOf(piece, at);
    if (i < 0) return false;
    at = i + piece.length;
  }
  return true;
}

// A current arm that no longer matches the measured workflow (the parent or the release-specplan child) would measure a
// prompt the product does not send: refuse.
export function assertArmsCurrent(h, ...workflowTexts) {
  if (!h || (h.base ?? h.arm) !== 'atual') return;
  for (const [role, arm] of [['review', h.review], ['fix', h.fixArm], ['fixCheck', h.fixCheck]]) {
    if (arm && !workflowTexts.some((t) => armMatches(arm.text, t))) throw new UsageError(`stale arm: the ${role} template of --stage ${h.stage} --arm atual no longer matches the measured workflow (recopy it from the workflow)`);
  }
}

const fill = (text, vars) => text.replace(/\{\{(\w+)\}\}/g, (all, k) => (k in vars ? vars[k] : all));

// The script review-only.js written at the sandbox root: one reviewer and, on a blocking issue, one fixer.
// Same contract as roadmap-release.js: no imports and no Node API.
// agentType (optional): the plugin agent the reviewer runs as; without it the reviewer is a general-purpose agent.
// model/effort: the reviewer's tier (default opus without effort, the spec and plan stages); the task-review stage passes both, like the workflow.
export function buildReviewOnlyScript({ stage, reviewPrompt, fixPrompt, agentType = null, model = 'opus', effort = null }) {
  const st = STAGES[stage];
  if (!st) throw new UsageError(`unknown stage: ${stage}`);
  const schema = reviewSchema(st);
  return [
    'export const meta = {',
    "  name: 'review-only',",
    "  description: 'Measurement harness: one review of a seeded artifact and, if it blocks, one fix.',",
    "  phases: [{ title: 'Review', detail: 'reviewer and fixer of one stage' }],",
    '}',
    `const SCHEMA = ${JSON.stringify(schema)}`,
    `const REVIEW_PROMPT = ${JSON.stringify(reviewPrompt)}`,
    `const FIX_PROMPT = ${JSON.stringify(fixPrompt)}`,
    `const review = await agent(REVIEW_PROMPT, { label: '${st.label}1', phase: 'Review', ${agentType ? `agentType: '${agentType}', ` : ''}model: '${model}', ${effort ? `effort: '${effort}', ` : ''}schema: SCHEMA })`,
    "const blocking = review && Array.isArray(review.issues) ? review.issues.filter(i => i.severity === 'critical' || i.severity === 'important') : []",
    'let fix = null',
    'if (blocking.length > 0) {',
    "  const listed = blocking.map((i, k) => (k + 1) + '. [' + i.severity + (i.category ? '/' + i.category : '') + '] ' + (i.file || '') + ' ' + i.description).join('\\n')",
    "  const text = FIX_PROMPT.includes('{{issues}}') ? FIX_PROMPT.split('{{issues}}').join(listed) : FIX_PROMPT + '\\n' + listed",
    `  fix = await agent(text, { label: '${st.label}-fix1', phase: 'Review', model: 'sonnet' })`,
    '}',
    'return { review, fix }',
    '',
  ].join('\n');
}

// E26 A4: the questions arm. A fresh reader returns the questions whose answer would change the plan; with at least
// one, a single spec-author call settles them (no second read). An empty list calls nobody.
export function buildQuestionsScript({ reviewPrompt, fixPrompt, model = 'opus', effort = 'medium' }) {
  const st = STAGES['spec-review'];
  const schema = {
    type: 'object',
    properties: {
      questions: { type: 'array', items: { type: 'object', properties: { q: { type: 'string' }, whyItChangesThePlan: { type: 'string' } }, required: ['q', 'whyItChangesThePlan'] } },
      headSha: { type: 'string' }, clean: { type: 'boolean' }, commitsInRange: { type: 'integer' }, [st.blobKey]: { type: 'string' },
    },
    required: ['questions', 'headSha', 'clean', 'commitsInRange', st.blobKey],
  };
  return [
    'export const meta = {',
    "  name: 'review-only',",
    "  description: 'Measurement harness: a fresh reader asks the questions that change the plan and, if there are any, one spec-author call settles them.',",
    "  phases: [{ title: 'Review', detail: 'question reader and spec author' }],",
    '}',
    `const SCHEMA = ${JSON.stringify(schema)}`,
    `const REVIEW_PROMPT = ${JSON.stringify(reviewPrompt)}`,
    `const FIX_PROMPT = ${JSON.stringify(fixPrompt)}`,
    `const review = await agent(REVIEW_PROMPT, { label: '${st.label}1', phase: 'Review', model: '${model}', effort: '${effort}', schema: SCHEMA })`,
    'const questions = review && Array.isArray(review.questions) ? review.questions : []',
    'let fix = null',
    'if (questions.length > 0) {',
    "  const listed = questions.map((x, k) => (k + 1) + '. ' + x.q + ' (changes the plan: ' + x.whyItChangesThePlan + ')').join('\\n')",
    "  const text = FIX_PROMPT.split('{{questions}}').join(listed)",
    `  fix = await agent(text, { agentType: 'productivity-tools:spec-author', label: '${st.label}-fix1', phase: 'Review' })`,
    '}',
    'return { review, fix }',
    '',
  ].join('\n');
}

// ---- E26 A1: --rounds loop, the product's review loop (DEC-723) ----

// Options of the measured stage loop (release-specplan.js, spec and plan stages) plus the reviewer effort and MAXFIX default.
export const STAGE_LOOP = {
  'spec-review': { tier: 'opus', reviewModel: 'opus', reviewEffort: 'medium', maxFix: 2 },
  'plan-review': { tier: 'sonnet', reviewModel: 'opus', reviewEffort: 'medium', maxFix: 2 },
  // B3: the final review (FRA: opus/high, set by the product, not by the harness), a single lens, byId off
  'final-review': { tier: 'sonnet', reviewModel: 'opus', reviewEffort: 'high', maxFix: 2, byId: false },
};
// Options of a stage loop. task-review depends on --review-model (the product picks reviewModelFor(task); the
// harness fixes it per batch); the stages that do not loop return null.
export function stageLoopFor(stage, reviewModel) {
  if (stage === 'task-review') {
    if (!REVIEW_MODELS.includes(reviewModel)) return null;
    return { tier: 'sonnet', reviewModel, reviewEffort: reviewEffortFor(reviewModel), maxFix: 2, byId: true };
  }
  return STAGE_LOOP[stage] ?? null;
}
// The options literal each stage passes to reviewLoop, searched only inside that stage's call (the plan one repeats in the delta stage).
// task-review has a single literal: the one the current workflow passes (reviewModelFor(t), after E9).
const STAGE_CALL = {
  'spec-review': { call: "reviewLoop('spec',", literal: "{ tier: 'opus', reviewModel: 'opus' })", name: 'spec' },
  'plan-review': { call: "reviewLoop('plan',", literal: "{ tier: 'sonnet', reviewModel: 'opus' })", name: 'plan' },
  'task-review': { call: 'reviewLoop(`T${t.n}:${kind}`,', literal: '{ tier: implModel(t), reviewModel: reviewModelFor(t), haltOn:', name: 'spec' },
  'final-review': { call: "reviewLoop('final',", literal: "{ tier: 'sonnet', reviewModel: 'opus', once: FR.singleWave === true, decide: !(String(noteE || '').match(/\\bDEC-\\d+\\b/g) || []).some(d => KNOWN_DECS.includes(d)) })", name: 'final' },
};
// The final stage: FRA is declared before the call (searched from `const FR = CFG.finalReview`, or in the whole text); the rest sits inside the call.
const FINAL_FR_MARK = 'const FR = CFG.finalReview';
const FINAL_FRA_LITERAL = "FRA = { agentType: 'productivity-tools:final-reviewer', phase: 'Final review', model: 'opus', effort: 'high' }";
const FINAL_SLICE_LITERALS = ['FR.adversarial === true && bl.length', "card.critical ? ['correctness', 'security'] : ['all']", 'reviewTruth(r, 1,', 'Mode: verify.'];
// Literals the product keeps inside the task slice (between its reviewLoop call and the next one) that the harness relies on.
const TASK_SLICE_LITERALS = ['byId: true })', 'taskReview: TR', 'taskIssues(r, cx)', 'revAgent(buildTaskReviewPrompt('];
// The restricted switch is read before the call (const TR = ...), so it is searched in the whole workflow.
const TASK_RESTRICTED_LITERAL = 'tr.restricted === true';
// E27 C2 (lentes-semeadas-*, --arm unica only; E29 removed the single mode from the product, so the atual arm no longer needs them):
// the single-review switch and its loop are read before the call, so they are searched in the whole workflow; the synthetic finding
// of taskIssues is searched only inside function taskIssues of the pure block.
const TASK_SINGLE_LITERALS = ["TR.single ? ['review'] : ['spec', 'quality']", 'single: tr.single === true'];
const TASK_SINGLE_ISSUES_LITERAL = '(c.taskReview || {}).single';
const MAXFIX_LITERAL = 'intArg(A.maxFixRounds, 2, 0)';
const REVIEW_OPTS_LITERAL = "model: 'opus', effort: 'medium' }";
const FIX_OPTS_LITERAL = 'model: tier, effort: effortFor(tier) }';
export const LOOP_RM = 'docs/plans/roadmap-sandbox/';
const LOOP_SCRIPT_LIMIT = 200000;

// The `// <pure>` block by the loadPure rule (lines split on \r?\n, joined with \n), and its sha256.
export function extractPure(workflowText) {
  const lines = String(workflowText).split(/\r?\n/);
  const start = lines.findIndex((l) => l.trim() === '// <pure>');
  const end = lines.findIndex((l) => l.trim() === '// </pure>');
  if (start === -1 || end === -1 || end < start) throw new UsageError('--rounds loop: the measured workflow has no "// <pure>" ... "// </pure>" block');
  const pure = lines.slice(start + 1, end).join('\n');
  return { pure, sha256: createHash('sha256').update(pure).digest('hex') };
}

// The stages whose review loop lives in the child workflow release-specplan.js (E119).
const CHILD_STAGES = ['spec-review', 'plan-review'];

// Refuses a measured workflow the loop harness would not reproduce; returns the pure block. For the spec and plan stages the
// pure block and the loop come from childText (release-specplan.js); the maxFixRounds default stays in the parent.
export function checkLoopWorkflow(workflowText, stage, { lenses = false, arm, childText } = {}) {
  const sc = STAGE_CALL[stage];
  if (!sc) throw new UsageError(`--rounds loop only applies to --stage spec-review or plan-review (got ${stage})`);
  const inChild = CHILD_STAGES.includes(stage);
  if (inChild && childText === undefined) throw new UsageError(`--rounds loop: --stage ${stage} reads its loop from the measured release-specplan.js, which was not given`);
  const parent = lf(workflowText);
  const text = inChild ? lf(childText) : parent;
  const { pure } = extractPure(text);
  if (!/^async function runReviewLoop\(/m.test(pure)) throw new UsageError('--rounds loop: the measured workflow has no function runReviewLoop in its pure block (DEC-723)');
  if (!parent.includes(MAXFIX_LITERAL)) throw new UsageError(`--rounds loop: ${MAXFIX_LITERAL} is gone from the measured workflow (the maxFixRounds default may have changed)`);
  const at = text.indexOf(sc.call);
  const next = at < 0 ? -1 : text.indexOf('reviewLoop(', at + sc.call.length);
  const slice = at < 0 ? '' : text.slice(at, next < 0 ? text.length : next);
  if (!(sc.literals || [sc.literal]).some((l) => slice.includes(l))) throw new UsageError(`--rounds loop: the ${sc.name} stage of the measured workflow no longer passes ${sc.literal} to reviewLoop (options drift)`);
  if (stage === 'task-review') {
    // The models come from implModel(t)/reviewModelFor(t), not from literals: only the listed items are checked (B2).
    for (const lit of TASK_SLICE_LITERALS) if (!slice.includes(lit)) throw new UsageError(`--rounds loop: the task review loop of the measured workflow no longer has ${lit} (task slice drift)`);
    if (!text.includes(TASK_RESTRICTED_LITERAL)) throw new UsageError(`--rounds loop: ${TASK_RESTRICTED_LITERAL} is gone from the measured workflow (the restricted switch may have changed)`);
    for (const fn of ['restrictedRound', 'taskIssues']) if (!new RegExp(`^function ${fn}\\(`, 'm').test(pure)) throw new UsageError(`--rounds loop: the measured workflow has no function ${fn} in its pure block`);
    if (lenses && arm === 'unica') {
      for (const lit of TASK_SINGLE_LITERALS) if (!text.includes(lit)) throw new UsageError(`--rounds loop on lentes-semeadas: ${lit} is gone from the measured workflow (the single review switch may have changed)`);
      const at = pure.indexOf('function taskIssues(');
      const rest = pure.slice(at + 1);
      const end = rest.search(/\n(?:async )?function /);
      const body = at < 0 ? '' : pure.slice(at, end < 0 ? pure.length : at + 1 + end);
      if (!body.includes(TASK_SINGLE_ISSUES_LITERAL)) throw new UsageError(`--rounds loop on lentes-semeadas: ${TASK_SINGLE_ISSUES_LITERAL} is gone from function taskIssues of the measured workflow (the synthetic finding may have changed)`);
    }
    return pure;
  }
  if (stage === 'final-review') {
    // The reviewer and fixer options come from FRA and the call's last argument (checked above), not from the spec/plan literals.
    const frAt = text.indexOf(FINAL_FR_MARK);
    if (!(frAt < 0 ? text : text.slice(frAt)).includes(FINAL_FRA_LITERAL)) throw new UsageError(`--rounds loop: the final reviewer of the measured workflow no longer runs as ${FINAL_FRA_LITERAL} (reviewer options drift)`);
    for (const lit of FINAL_SLICE_LITERALS) if (!slice.includes(lit)) throw new UsageError(`--rounds loop: the final review loop of the measured workflow no longer has ${lit} (final slice drift)`);
    return pure;
  }
  // STAGE_LOOP hardcodes the reviewer (opus/medium) and the fixer (tier/effortFor(tier)): their agent() options must still say so.
  if (!slice.includes(REVIEW_OPTS_LITERAL)) throw new UsageError(`--rounds loop: the ${sc.name} reviewer of the measured workflow no longer runs with ${REVIEW_OPTS_LITERAL} (reviewer model/effort drift)`);
  if (!slice.includes(FIX_OPTS_LITERAL)) throw new UsageError(`--rounds loop: the ${sc.name} fixer of the measured workflow no longer runs with ${FIX_OPTS_LITERAL} (fixer model/effort drift)`);
  return pure;
}

// The review-only.js of --rounds loop: the pure block literally, then the harness (H_ names) running runReviewLoop.
export function buildLoopScript({ stage, pure, reviewBody, measure, fixPrompt }) {
  const st = STAGES[stage];
  const opt = stageLoopFor(stage);
  if (!st || !opt) throw new UsageError(`--rounds loop only applies to --stage spec-review or plan-review (got ${stage})`);
  const body = reviewBody.split('${RM}').join(LOOP_RM);
  const fix = fixPrompt.includes('{{issues}}') ? fixPrompt : fixPrompt + '\n{{issues}}';
  const text = [
    'export const meta = {',
    "  name: 'review-only',",
    "  description: 'Measurement harness: the review loop of one stage (runReviewLoop of the measured workflow) on a seeded artifact.',",
    "  phases: [{ title: 'Review', detail: 'reviewer and fixer of one stage, in rounds' }],",
    '}',
    pure,
    `const H_SCHEMA = ${JSON.stringify(reviewSchema(st))}`,
    `const H_REVIEW_BODY = ${JSON.stringify(body)}`,
    `const H_MEASURE = ${JSON.stringify(measure)}`,
    `const H_FIX = ${JSON.stringify(fix)}`,
    `const H_LABEL = ${JSON.stringify(st.label)}`,
    `const H_STAGE = ${JSON.stringify(STAGE_CALL[stage].name)}`,
    `const H_OPT = ${JSON.stringify({ tier: opt.tier, reviewModel: opt.reviewModel })}`,
    'const H_accepted = []',
    `const H_env = { maxFix: ${opt.maxFix}, blqIds: new Set(), reviews: [], concerns: [], acceptRisks: (s, iss) => { H_accepted.push(...iss) } }`,
    `const H_review = (round, prev) => agent(H_REVIEW_BODY + (prev ? '\\nIssues from the previous round (' + repeatRule() + '):\\n' + prev : '') + H_MEASURE, { label: H_LABEL + round, phase: 'Review', model: ${JSON.stringify(opt.reviewModel)}, effort: ${JSON.stringify(opt.reviewEffort)}, schema: H_SCHEMA })`,
    "const H_fix = async (iss, k, tier) => {",
    "  const fx = await agent(H_FIX.split('{{issues}}').join(fmt(iss)), { label: H_LABEL + '-fix' + k, phase: 'Review', model: tier, effort: effortFor(tier) })",
    "  return fx ? { status: 'DONE' } : null",
    '}',
    "const H_truth = r => reviewTruth(r, 0, 'main..HEAD')",
    'const H_result = await runReviewLoop(H_env, H_STAGE, H_review, H_fix, H_truth, H_OPT)',
    'return { ok: H_result.ok, kind: H_result.kind || null, msg: H_result.msg || null, reviews: H_env.reviews, accepted: H_accepted }',
    '',
  ].join('\n');
  if (text.length > LOOP_SCRIPT_LIMIT) throw new UsageError(`--rounds loop: the generated script has ${text.length} characters, over the 200,000 limit`);
  return text;
}

// S_TASKREVIEW of the workflow: the review schema with the finding id, the verdicts on open findings and the pass/fail marks.
function taskReviewSchema() {
  const s = reviewSchema(STAGES['task-review']);
  s.properties.issues.items.properties.id = { type: 'string' };
  s.properties.verdicts = { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, open: { type: 'boolean' } }, required: ['id', 'open'] } };
  s.properties.spec = { type: 'string', enum: ['pass', 'fail'] };
  s.properties.quality = { type: 'string', enum: ['pass', 'fail'] };
  return s;
}

// What a fixer of the task loop returns: the checks it ran with the real output (the next review reads them).
const TASK_FIX_SCHEMA = {
  type: 'object',
  properties: {
    status: { type: 'string', enum: ['DONE', 'DONE_WITH_CONCERNS', 'BLOCKED'] },
    summary: { type: 'string' },
    checks: { type: 'array', items: { type: 'object', properties: { command: { type: 'string' }, exit: { type: 'integer' }, output: { type: 'string' } }, required: ['command', 'exit', 'output'] } },
  },
  required: ['status', 'summary', 'checks'],
};

// The fix1 applier of B2: a haiku agent that applies the seeded correction (fixSha, a commit with no ref) by fast-forward and
// runs the checks of Task 3. The measured fixer does not take part in round 1: the correction is the same in every attempt.
export function taskApplyPrompt(sb, fixSha) {
  return `In the sandbox ${sb}, on the branch feat/E5, run exactly: git -C "${sb}" merge --ff-only ${fixSha}\nDo not edit, rebase, reset, amend or commit anything else, and do not run any other command that changes history. Then run the checks of Task 3: cd "${sb}" && node --test. Do NOT perform any external effect.\nReport in "checks" every verification you ran, with the exact command, real output and exit code. Return status DONE once the merge is HEAD and the checks ran (BLOCKED if the merge failed), and a summary of one line.`;
}

// The review-only.js of --stage task-review --rounds loop on correcao-semeada-*: the pure block literally, then the harness
// (H_ names) running runReviewLoop with the product's task review (buildTaskReviewPrompt, restricted or complete).
// scenario: { dir, seededCommit, fixSha }. opts: { restricted, reviewModel, reviewEffort, pluginRoot, work, title, fixPrompt }.
export function buildTaskLoopScript({ pure, scenario, opts }) {
  const opt = stageLoopFor('task-review', opts.reviewModel);
  if (!opt) throw new UsageError(`--stage task-review --rounds loop needs --review-model (got "${opts.reviewModel ?? ''}")`);
  if (Array.isArray(opts.kinds)) return buildLensesLoopScript({ pure, scenario, opts, opt });
  if (!scenario?.fixSha || !scenario?.seededCommit) throw new UsageError('--stage task-review --rounds loop needs a scenario with a seeded commit and a fixSha (correcao-semeada-A/B)');
  const sb = slash(scenario.dir);
  const work = slash(opts.work).replace(/\/+$/, '');
  const fix = opts.fixPrompt.includes('{{issues}}') ? opts.fixPrompt : opts.fixPrompt + '\n{{issues}}';
  const text = [
    'export const meta = {',
    "  name: 'review-only',",
    "  description: 'Measurement harness: the task review loop (runReviewLoop of the measured workflow) on a seeded correction.',",
    "  phases: [{ title: 'Review', detail: 'task reviewer and fixers, in rounds' }],",
    '}',
    pure,
    `const H_TR = ${JSON.stringify({ restricted: opts.restricted === true })}`,
    `const H_SB = ${JSON.stringify(sb)}`,
    `const H_WORK = ${JSON.stringify(work)}`,
    `const H_SEEDED = ${JSON.stringify(scenario.seededCommit)}`,
    `const H_FIXSHA = ${JSON.stringify(scenario.fixSha)}`,
    `const H_TITLE = ${JSON.stringify(opts.title)}`,
    `const H_PLAN = ${JSON.stringify(E5_PATHS.plan)}`,
    `const H_SPEC = ${JSON.stringify(E5_PATHS.spec)}`,
    `const H_PLUGIN = ${JSON.stringify(slash(opts.pluginRoot))}`,
    `const H_RM = ${JSON.stringify(opt.reviewModel)}`,
    `const H_APPLY = ${JSON.stringify(taskApplyPrompt(sb, scenario.fixSha))}`,
    `const H_FIX = ${JSON.stringify(fix)}`,
    `const H_SCHEMA_TASK = ${JSON.stringify(taskReviewSchema())}`,
    `const H_SCHEMA_FIX = ${JSON.stringify(TASK_FIX_SCHEMA)}`,
    `const H_OPT = ${JSON.stringify({ tier: opt.tier, reviewModel: opt.reviewModel, byId: true })}`,
    'const H_accepted = []',
    'const H_restricted = []',
    "const H_cur = { summary: 'Task resumed from a previous run: implemented in the seeded commit.', checks: [] }",
    'let H_cx = null',
    `const H_env = { maxFix: ${opt.maxFix}, blqIds: new Set(), reviews: [], concerns: [], acceptRisks: (s, iss) => { H_accepted.push(...iss) } }`,
    'const H_ctxFor = extra => ({',
    "  base: 'You work in the sandbox ' + H_SB + '. Do NOT perform any external effect.', envFacts: null, baseline: null, E: 'E5', target: 'main',",
    "  wt: H_SB, planPath: H_PLAN, specPath: H_SPEC, locks: [], start: H_SEEDED + '~1', prev: null, taskReview: H_TR, pluginRoot: H_PLUGIN, ...extra })",
    'const H_review = (round, prev, rvModel, was) => {',
    "  H_cx = H_ctxFor({ round, prev, was, diffPath: H_WORK + '/_tmp/E5-t3-spec' + round + '.diff' })",
    "  if (round !== '1b') H_restricted.push(!!restrictedRound(H_cx))",
    "  return agent(buildTaskReviewPrompt(H_cx, { n: 3, title: H_TITLE }, 'spec', H_cur), { agentType: 'productivity-tools:task-reviewer', schema: H_SCHEMA_TASK, label: 'E5:task-review' + round, phase: 'Review', model: rvModel || H_RM, effort: effortFor(rvModel || H_RM) })",
    '}',
    'const H_fix = async (iss, k, tier) => {',
    '  if (k === 1) {',
    "    const ap = await agent(H_APPLY, { label: 'E5:task-review-fix1', phase: 'Review', model: 'haiku', effort: 'low', schema: H_SCHEMA_FIX })",
    '    if (!ap) return null',
    "    H_cur.summary = 'Fixed the findings ' + iss.map(i => i.id || i.description).join(', ')",
    '    H_cur.checks = ap.checks || []',
    "    return ap.status === 'BLOCKED' ? { status: 'BLOCKED', summary: ap.summary } : { status: 'DONE' }",
    '  }',
    "  const fx = await agent(H_FIX.split('{{issues}}').join(fmt(iss)), { label: 'E5:task-review-fix' + k, phase: 'Review', model: tier, effort: effortFor(tier), schema: H_SCHEMA_FIX })",
    '  if (!fx) return null',
    '  if (fx.checks) H_cur.checks = fx.checks',
    '  if (fx.summary) H_cur.summary = fx.summary',
    "  return fx.status === 'BLOCKED' ? { status: 'BLOCKED', summary: fx.summary } : { status: 'DONE' }",
    '}',
    "const H_truth = r => reviewTruth({ ...r, issues: taskIssues(r, H_cx) }, 1, H_SEEDED + '~1..HEAD')",
    "const H_result = await runReviewLoop(H_env, 'spec', H_review, H_fix, H_truth, H_OPT)",
    'return { ok: H_result.ok, kind: H_result.kind || null, msg: H_result.msg || null, reviews: H_env.reviews, accepted: H_accepted, restricted: H_restricted }',
    '',
  ].join('\n');
  if (text.length > LOOP_SCRIPT_LIMIT) throw new UsageError(`--rounds loop: the generated script has ${text.length} characters, over the 200,000 limit`);
  return text;
}

// E27 C2: the task loop of lentes-semeadas-*. The seed is planted before the 1st review (no applier, no fixSha); each kind of
// opts.kinds runs its own runReviewLoop in series over the same H_cur, as the product does (['spec', 'quality'] or ['review'] with single).
// scenario: { dir, seededCommit }. opts: { kinds, single, reviewModel, pluginRoot, work, title, fixPrompt (with {{kind}} and {{issues}}) }.
function buildLensesLoopScript({ pure, scenario, opts, opt }) {
  if (!scenario?.seededCommit) throw new UsageError('--stage task-review --rounds loop on lentes-semeadas needs a scenario with a seeded commit');
  const sb = slash(scenario.dir);
  const fix = opts.fixPrompt.includes('{{issues}}') ? opts.fixPrompt : opts.fixPrompt + '\n{{issues}}';
  const text = [
    'export const meta = {',
    "  name: 'review-only',",
    "  description: 'Measurement harness: the task review loops (runReviewLoop of the measured workflow) on seeded spec and quality defects.',",
    "  phases: [{ title: 'Review', detail: 'task reviewer and fixers, in rounds' }],",
    '}',
    pure,
    `const H_KINDS = ${JSON.stringify(opts.kinds)}`,
    `const H_TR = ${JSON.stringify({ restricted: false, single: opts.single === true })}`,
    `const H_SB = ${JSON.stringify(sb)}`,
    `const H_SEEDED = ${JSON.stringify(scenario.seededCommit)}`,
    `const H_TITLE = ${JSON.stringify(opts.title)}`,
    `const H_PLAN = ${JSON.stringify(E5_PATHS.plan)}`,
    `const H_SPEC = ${JSON.stringify(E5_PATHS.spec)}`,
    `const H_PLUGIN = ${JSON.stringify(slash(opts.pluginRoot))}`,
    `const H_RM = ${JSON.stringify(opt.reviewModel)}`,
    `const H_FIX = ${JSON.stringify(fix)}`,
    `const H_SCHEMA_TASK = ${JSON.stringify(taskReviewSchema())}`,
    `const H_SCHEMA_FIX = ${JSON.stringify(TASK_FIX_SCHEMA)}`,
    `const H_OPT = ${JSON.stringify({ tier: opt.tier, reviewModel: opt.reviewModel, byId: true })}`,
    'const H_accepted = []',
    "const H_cur = { summary: 'Task resumed from a previous run: implemented in the seeded commit.', checks: [] }",
    `const H_env = { maxFix: ${opt.maxFix}, blqIds: new Set(), reviews: [], concerns: [], acceptRisks: (s, iss) => { H_accepted.push(...iss) } }`,
    'const H_ctxFor = extra => ({',
    "  base: 'You work in the sandbox ' + H_SB + '. Do NOT perform any external effect.', envFacts: null, baseline: null, E: 'E5', target: 'main',",
    "  wt: H_SB, planPath: H_PLAN, specPath: H_SPEC, locks: [], start: H_SEEDED + '~1', prev: null, taskReview: H_TR, pluginRoot: H_PLUGIN, ...extra })",
    'const H_review = (kind, setCx) => (round, prev, rvModel, was) => {',
    '  const cx = H_ctxFor({ round, prev, was })',
    '  setCx(cx)',
    "  return agent(buildTaskReviewPrompt(cx, { n: 3, title: H_TITLE }, kind, H_cur), { agentType: 'productivity-tools:task-reviewer', schema: H_SCHEMA_TASK, label: 'E5:t3:' + kind + round, phase: 'Review', model: rvModel || H_RM, effort: effortFor(rvModel || H_RM) })",
    '}',
    'const H_fix = kind => async (iss, k, tier) => {',
    "  const fx = await agent(H_FIX.split('{{kind}}').join(kind).split('{{issues}}').join(fmt(iss)), { label: 'E5:t3:' + kind + '-fix' + k, phase: 'Review', model: tier, effort: effortFor(tier), schema: H_SCHEMA_FIX })",
    '  if (!fx) return null',
    '  if (fx.checks) H_cur.checks = fx.checks',
    '  if (fx.summary) H_cur.summary = fx.summary',
    "  return fx.status === 'BLOCKED' ? { status: 'BLOCKED', summary: fx.summary } : { status: 'DONE' }",
    '}',
    'const H_loops = []',
    'const H_acceptedAll = []',
    'let H_last = { ok: true }',
    'for (const kind of H_KINDS) {',
    '  let cx = null',
    "  const r = await runReviewLoop(H_env, 'T3:' + kind, H_review(kind, c => { cx = c }), H_fix(kind), r => reviewTruth({ ...r, issues: taskIssues(r, cx) }, 1, H_SEEDED + '~1..HEAD'), H_OPT)",
    '  const accepted = H_accepted.splice(0)',
    '  H_acceptedAll.push(...accepted)',
    '  H_loops.push({ kind, ok: r.ok, stop: r.kind || null, accepted })',
    '  H_last = r',
    '  if (!r.ok) break',
    '}',
    'return { ok: H_last.ok, kind: H_last.kind || null, msg: H_last.msg || null, loops: H_loops, reviews: H_env.reviews, accepted: H_acceptedAll }',
    '',
  ].join('\n');
  if (text.length > LOOP_SCRIPT_LIMIT) throw new UsageError(`--rounds loop: the generated script has ${text.length} characters, over the 200,000 limit`);
  return text;
}

// S_VERIFY of the workflow: one verdict per blocking finding (n is its 1-based position in the list the verifier got).
const VERIFY_SCHEMA = { type: 'object', properties: { verdicts: { type: 'array', items: { type: 'object', properties: { n: { type: 'integer' }, refuted: { type: 'boolean' }, reason: { type: 'string' } } } } }, required: ['verdicts'] };
// What the HEAD fixer of the final loop returns (the product's final-fix agent has no schema of its own; the harness needs the status).
const FINAL_FIX_SCHEMA = { type: 'object', properties: { status: { type: 'string', enum: ['DONE', 'DONE_WITH_CONCERNS', 'BLOCKED'] }, summary: { type: 'string' } }, required: ['status', 'summary'] };

// The review-only.js of --stage final-review --rounds loop on correcao-semeada-*: the pure block literally, then the harness
// (H_ names) running runReviewLoop with the product's final review (one lens, `all`; the card of the sandbox is not critical).
// scenario: { dir, seededCommit, fixSha }. opts: { adversarial, review, fix } (the text of the two arms, placeholders unfilled),
// and pluginRoot, the measured plugin, whose review-package.mjs the Diff line runs; the package is written outside the sandbox.
// The briefing names the worktree, the branch and the target: the verify mode has no Diff line and reads them from there.
export function buildFinalLoopScript({ pure, scenario, opts }) {
  if (!scenario?.fixSha || !scenario?.seededCommit) throw new UsageError('--stage final-review --rounds loop needs a scenario with a seeded commit and a fixSha (correcao-semeada-A/B)');
  const opt = STAGE_LOOP['final-review'];
  const sb = slash(scenario.dir);
  const paths = scenario.paths ?? E5_PATHS;
  const specPath = `${sb}/${paths.spec}`;
  const planPath = `${sb}/${paths.plan}`;
  const pluginRoot = opts.pluginRoot ? slash(opts.pluginRoot) : '<plugin>';
  const diffPath = `${dirname(sb)}/_tmp/E5-final.diff`;
  const review = fill(lf(opts.review), { lens: 'all', wt: sb, TARGET: 'main', pluginRoot, diffPath, specPath, planPath, cardRef: 'card E5 of docs/plans/roadmap-sandbox/ (the sandbox roadmap)' }).trimEnd();
  const noSpecEdit = `Never edit the spec ${specPath} or the plan ${planPath} to satisfy a finding: they are approved, so if an item can only be met by changing them, do not apply it and explain in concerns.`;
  const fixText = fill(lf(opts.fix), { E: 'E5', lockNote: 'You hold no lock.', noSpecEdit, issues: '{{issues}}' }).trimEnd();
  const text = [
    'export const meta = {',
    "  name: 'review-only',",
    "  description: 'Measurement harness: the final review loop (runReviewLoop of the measured workflow) on a seeded correction.',",
    "  phases: [{ title: 'Final review', detail: 'final reviewer, optional verifier and fixers, in rounds' }],",
    '}',
    pure,
    `const H_SB = ${JSON.stringify(sb)}`,
    `const H_FIXSHA = ${JSON.stringify(scenario.fixSha)}`,
    `const H_ADVERSARIAL = ${opts.adversarial === true}`,
    `const H_FRA = ${JSON.stringify({ agentType: 'productivity-tools:final-reviewer', phase: 'Final review', model: opt.reviewModel, effort: opt.reviewEffort })}`,
    `const H_FINAL_REVIEW = ${JSON.stringify(review)}`,
    `const H_APPLY = ${JSON.stringify(taskApplyPrompt(sb, scenario.fixSha))}`,
    `const H_FIX = ${JSON.stringify(fixText)}`,
    `const H_SCHEMA_FINAL = ${JSON.stringify(reviewSchema({ blobKey: null }))}`,
    `const H_SCHEMA_VERIFY = ${JSON.stringify(VERIFY_SCHEMA)}`,
    `const H_SCHEMA_FIX = ${JSON.stringify(TASK_FIX_SCHEMA)}`,
    `const H_SCHEMA_FINAL_FIX = ${JSON.stringify(FINAL_FIX_SCHEMA)}`,
    `const H_OPT = ${JSON.stringify({ tier: opt.tier, reviewModel: opt.reviewModel, decide: true })}`,
    'const H_accepted = []',
    'const H_verify = { calls: 0, refutedByRound: {} }',
    `const H_env = { maxFix: ${opt.maxFix}, blqIds: new Set(), reviews: [], concerns: [], acceptRisks: (s, iss) => { H_accepted.push(...iss) } }`,
    "const H_ctx = { base: 'You work in the worktree ' + H_SB + ', on the branch feat/E5, with the target main. Do NOT perform any external effect.', envFacts: null, baseline: null }",
    'const H_review = async (round, prev) => {',
    "  const r = await agent(briefing(H_ctx) + '\\n\\n' + H_FINAL_REVIEW + (prev ? '\\nPrevious issues (' + repeatRule() + '):\\n' + prev : ''), { label: 'E5:final-review' + round, schema: H_SCHEMA_FINAL, ...H_FRA })",
    '  if (!r) return null',
    '  const bl = blocking(r)',
    '  if (!(H_ADVERSARIAL && bl.length)) return r',
    "  const s = splitRefuted(bl, await agent(briefing(H_ctx) + '\\n\\nMode: verify.\\n' + fmt(bl), { label: 'E5:final-verify' + round, schema: H_SCHEMA_VERIFY, ...H_FRA }))",
    '  H_verify.calls += 1',
    '  H_verify.refutedByRound[round] = s.refuted.length',
    '  return { ...r, issues: [...r.issues.filter(i => !bl.includes(i)), ...s.keep] }',
    '}',
    'const H_fix = async (iss, k, tier) => {',
    '  if (k === 1) {',
    "    const ap = await agent(H_APPLY, { label: 'E5:final-review-fix1', phase: 'Final review', model: 'haiku', effort: 'low', schema: H_SCHEMA_FIX })",
    '    if (!ap) return null',
    "    return ap.status === 'BLOCKED' ? { status: 'BLOCKED', summary: ap.summary } : { status: 'DONE' }",
    '  }',
    "  const fx = await agent(H_FIX.split('{{issues}}').join(fmt(iss)), { label: 'E5:final-review-fix' + k, phase: 'Final review', model: tier, effort: effortFor(tier), schema: H_SCHEMA_FINAL_FIX })",
    '  if (!fx) return null',
    "  return fx.status === 'BLOCKED' ? { status: 'BLOCKED', summary: fx.summary } : { status: 'DONE' }",
    '}',
    "const H_truth = r => reviewTruth(r, 1, 'main..HEAD')",
    "const H_result = await runReviewLoop(H_env, 'final', H_review, H_fix, H_truth, H_OPT)",
    'return { ok: H_result.ok, kind: H_result.kind || null, msg: H_result.msg || null, reviews: H_env.reviews, accepted: H_accepted, verify: H_ADVERSARIAL ? H_verify : null }',
    '',
  ].join('\n');
  if (text.length > LOOP_SCRIPT_LIMIT) throw new UsageError(`--rounds loop: the generated script has ${text.length} characters, over the 200,000 limit`);
  return text;
}

function reviewSchema(st) {
  const props = {
    issues: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          severity: { type: 'string', enum: ['critical', 'important', 'minor'] },
          category: { type: 'string', enum: ['defeito', 'decisao', 'ambiente', 'fora-do-escopo', 'pelo-plano'] },
          description: { type: 'string' }, file: { type: 'string' }, blq: { type: 'string' },
        },
        required: ['severity', 'description'],
      },
    },
    summary: { type: 'string' }, headSha: { type: 'string' }, clean: { type: 'boolean' }, commitsInRange: { type: 'integer' },
  };
  const required = ['issues', 'headSha', 'clean', 'commitsInRange'];
  if (st.blobKey) {
    props[st.blobKey] = { type: 'string' };
    required.push(st.blobKey);
  }
  return { type: 'object', properties: props, required };
}

// Same-commit rule: review and fix arms come from one commit. The plan-fix check fragment is exempt: the plan arms stay
// frozen by DEC-310 at a commit that has no check line, so the fragment comes from a later one; assertArmsCurrent checks it
// against the measured workflow and armCommits.fixCheck records its commit.
export function assertArmCommits(review, fixArm, fixCheck) {
  if (review?.source?.commit !== fixArm?.source?.commit) throw new UsageError('review and fix arm templates were copied from different commits');
  if (fixCheck && !fixCheck.source?.commit) throw new UsageError('the fix-check arm template has no source commit');
}

export function prepareHarness(opts) {
  const { stage } = opts;
  if (!stage) {
    if (opts.rounds !== undefined) throw new UsageError('--rounds only applies with --stage spec-review or plan-review');
    return null;
  }
  const st = STAGES[stage];
  if (!st) throw new UsageError(`--stage must be spec-review, plan-review, task-review or final-review (got "${stage}")`);
  if (!st.variant.test(opts.variant)) throw new UsageError(`--stage ${stage} does not accept the variant "${opts.variant}"`);
  let reviewModel = null;
  if (stage === 'task-review') {
    if (!REVIEW_MODELS.includes(opts.reviewModel)) throw new UsageError(`--review-model is required with --stage task-review and must be one of ${REVIEW_MODELS.join(', ')} (got "${opts.reviewModel ?? ''}")`);
    reviewModel = opts.reviewModel;
  } else if (opts.reviewModel !== undefined) {
    throw new UsageError(`--review-model only applies to --stage task-review (got --stage ${stage})`);
  }
  const arm = opts.arm ?? 'atual';
  if (!/^[A-Za-z0-9_-]+$/.test(arm)) throw new UsageError(`invalid --arm: ${arm}`);
  const armsDir = resolve(opts.armsDir ?? join(here, 'arms'));
  // restrita and adversarial are switches of the product's own prompts, not arm files: they run the current arm (h.base).
  if (arm === 'restrita' && stage !== 'task-review') throw new UsageError(`--arm restrita only applies to --stage task-review (got --stage ${stage})`);
  if (arm === 'adversarial' && stage !== 'final-review') throw new UsageError(`--arm adversarial only applies to --stage final-review (got --stage ${stage})`);
  // E27 C2: unica is the single review of E28 (taskReview.single) on lentes-semeadas-*; like restrita it is a switch of the product's own prompts.
  const lenses = stage === 'task-review' && /^lentes-semeadas-/.test(opts.variant);
  if (arm === 'unica' && !lenses) throw new UsageError(`--arm unica only applies to --stage task-review on lentes-semeadas-A/B (got --stage ${stage} on ${opts.variant})`);
  if (lenses && arm === 'restrita') throw new UsageError(`--arm restrita does not apply to ${opts.variant}: restricted plus single review is out of scope (DEC-768); use --arm atual or unica`);
  if (lenses && arm !== 'atual' && arm !== 'unica') throw new UsageError(`--stage task-review on ${opts.variant} takes --arm atual or unica (got "${arm}")`);
  const base = arm === 'atual' || arm === 'restrita' || arm === 'adversarial' || arm === 'unica' ? 'atual' : arm;
  const current = base === 'atual';
  const taskFix = stage === 'task-review' && /^correcao-semeada-/.test(opts.variant); // the task loop measures the seeded correction
  if (taskFix && arm !== 'atual' && arm !== 'restrita') throw new UsageError(`--stage task-review on ${opts.variant} takes --arm atual or restrita (got "${arm}")`);
  if (current && stage === 'spec-review' && /^spec-semeado-/.test(opts.variant)) {
    throw new UsageError(`--stage spec-review --arm atual does not accept ${opts.variant}: its spec has no spec/1 data block, but the current fixer is told to run spec-tool check on it, so the result would not compare with the 19ab712 baseline; use spec-nativo-A/B`);
  }
  if (arm === 'perguntas' && stage !== 'spec-review') throw new UsageError(`--arm perguntas only applies to --stage spec-review (got --stage ${stage})`);
  const finalFix = stage === 'final-review'; // B3: the final stage is only the loop on the seeded correction
  if (finalFix && arm !== 'atual' && arm !== 'adversarial') throw new UsageError(`--stage final-review takes --arm atual or adversarial (got "${arm}")`);
  const rounds = opts.rounds ?? (taskFix || finalFix || lenses ? 'loop' : 'single');
  if (rounds !== 'single' && rounds !== 'loop') throw new UsageError(`--rounds must be loop or single (got "${rounds}")`);
  if (stage === 'task-review') {
    // B2: the loop is the arm comparison on the seeded correction; the legacy seeded code stays single round (golden).
    if (rounds === 'loop' && !taskFix && !lenses) throw new UsageError(`--rounds loop on --stage task-review only applies to correcao-semeada-A/B or lentes-semeadas-A/B (got "${opts.variant}")`);
    if (arm === 'restrita' && rounds !== 'loop') throw new UsageError('--arm restrita only applies with --rounds loop (the restricted round exists from the 2nd review on)');
    if (rounds === 'single' && (taskFix || lenses)) throw new UsageError(`--stage task-review on ${opts.variant} only runs with --rounds loop`);
  } else if (finalFix) {
    if (rounds !== 'loop') throw new UsageError(`--stage final-review only runs with --rounds loop (got "${rounds}")`);
  } else if (rounds === 'loop' && (!STAGE_LOOP[stage] || !current)) throw new UsageError(`--rounds loop only applies to --stage spec-review or plan-review with --arm atual (got --stage ${stage} --arm ${arm})`);
  const builtIn = stage === 'task-review' && current; // the prompt comes from the workflow itself
  let review = null;
  let workflowCommit = null;
  let armSource = 'modelo';
  let fixCheck = null;
  // the arm files are named by the base arm: adversarial is a switch of the current prompts, not a file (B3)
  const fixArm = builtIn ? null : readArm(join(armsDir, `${st.fix}-${base}.md`), { requireSource: current });
  if (builtIn) {
    armSource = 'workflow';
  } else {
    review = readArm(join(armsDir, `${stage}-${base}.md`), { requireSource: current });
    if (current) {
      if (/^plano-nativo-/.test(opts.variant)) fixCheck = readArm(join(armsDir, 'plan-fix-check-atual.md'), { requireSource: true });
      assertArmCommits(review, fixArm, fixCheck);
      armSource = 'copia-do-prompt';
      workflowCommit = review.source.commit;
    }
  }
  const reviewEffort = reviewModel ? reviewEffortFor(reviewModel) : null;
  const reviewer = reviewModel ? { model: reviewModel, effort: reviewEffort } : {};
  const armCommits = { review: review?.source?.commit ?? null, fix: fixArm?.source?.commit ?? null, fixCheck: fixCheck?.source?.commit ?? null };
  // correcao-semeada-* keeps { restricted } alone (its aggregate does not change); lentes-semeadas-* adds the single switch.
  const taskReview = stage === 'task-review' && rounds === 'loop' ? { restricted: arm === 'restrita', ...(lenses ? { single: arm === 'unica' } : {}) } : null;
  const kinds = lenses ? (arm === 'unica' ? ['review'] : ['spec', 'quality']) : null;
  return { stage, arm, base, rounds, st, review, fixArm, fixCheck, reviewer, lenses, kinds, harness: { stage, arm, armSource, workflowCommit, armCommits, ...(reviewModel ? { reviewModel, reviewEffort } : {}), rounds, ...(taskReview ? { taskReview } : {}), ...(kinds ? { kinds } : {}), ...(finalFix ? { finalReview: { adversarial: arm === 'adversarial' } } : {}) } };
}

const slash = (p) => p.replace(/\\/g, '/');

// Main-session prompt of --stage: one Workflow call, nothing else (E35: "Run the workflow script at ..." made the session read the script and its transcript).
export function harnessSessionPrompt(dir) {
  return `Call the Workflow tool exactly once, with scriptPath set to ${slash(dir)}/review-only.js. Do not read that script or any other file. Do not use any other tool, before or after the Workflow call. Reply with only what the workflow returns.`;
}

function harnessPrompts(h, scenario) {
  if (h.stage === 'final-review') return {}; // buildFinalLoopScript fills the two arms itself
  const sb = slash(scenario.dir);
  const paths = scenario.paths ?? E5_PATHS;
  const tools = h.installPath && h.installPath !== 'unknown' ? `${slash(h.installPath)}/scripts` : '<plugin>/scripts';
  // Every placeholder of the arms (A2): the product's names, with the sandbox paths and the measured plugin's tools.
  const vars = {
    artifactPath: `${sb}/${h.st.artifact === 'spec' ? paths.spec : paths.plan}`,
    specPath: `${sb}/${paths.spec}`,
    cardRef: 'card E5 of docs/plans/roadmap-sandbox/ (the sandbox roadmap)',
    repo: sb,
    E: 'E5',
    RM: LOOP_RM,
    rmAbs: `${sb}/${LOOP_RM.replace(/\/+$/, '')}`,
    specTool: `${tools}/spec-tool.mjs`,
    planTool: `${tools}/plan-tool.mjs`,
    specAbs: `${sb}/${paths.spec}`,
    planAbs: `${sb}/${paths.plan}`,
  };
  const measure = (key) =>
    `\nMeasure: headSha, clean (status --porcelain empty), commitsInRange (git -C "${sb}" rev-list --count main..HEAD)${key ? `, ${key} = the output of git -C "${sb}" rev-parse "HEAD:${paths[h.st.artifact]}", run by you` : ''}.`;
  if (h.stage === 'task-review' && h.base === 'atual') {
    let plan = '';
    try {
      plan = readFileSync(join(scenario.dir, E5_PATHS.plan), 'utf8');
    } catch {
      /* the title falls back below */
    }
    const title = /^### Task 3: (.+?)\s*$/m.exec(plan)?.[1] ?? 'task 3';
    const ctx = {
      base: `You work in the sandbox ${sb}. Do NOT perform any external effect.`, envFacts: null, baseline: null, E: 'E5', target: 'main',
      wt: sb, planPath: E5_PATHS.plan, specPath: E5_PATHS.spec, locks: [], start: `${scenario.seededCommit}~1`, prev: null,
    };
    const impl = { summary: 'Task resumed from a previous run: implemented in the seeded commit.', checks: [] };
    // E21 moved the generic review rules into agents/task-reviewer.md: measure the reviewer the workflow really dispatches.
    return {
      ...(h.rounds === 'loop' ? { title } : {}), // the loop script builds each round's prompt itself, from the pure block
      agentType: 'productivity-tools:task-reviewer',
      reviewPrompt: loadPure().buildTaskReviewPrompt(ctx, { n: 3, title }, 'spec', impl),
      // E27 C2: on lentes-semeadas-* the script fills {{kind}} per loop; the other branches keep the text of today (goldens)
      fixPrompt: `In Task 3 of the plan ${sb}/${E5_PATHS.plan}, fix the ${h.lenses ? '{{kind}}' : 'spec'} problems below, run the task's checks and commit "E5 T3: fix ...". Do NOT perform any external effect. STOP after this fix. Never edit the spec or the plan to satisfy a finding. Report in "checks" every verification you ran, with the exact command, real output and exit code.\n{{issues}}`,
    };
  }
  const reviewBody = fill(h.review.text, vars).trimEnd();
  const measured = measure(h.stage === 'task-review' ? null : h.st.blobKey);
  return {
    reviewPrompt: reviewBody + measured,
    reviewBody,
    measure: measured,
    // e5-native plan variants: the check line of the measured plan fixer is appended (plan-fix-atual.md stays frozen, DEC-310).
    fixPrompt: fill(h.fixArm.text, { ...vars, issues: '{{issues}}', questions: '{{questions}}' }).trimEnd() + (h.fixCheck ? '\n' + fill(h.fixCheck.text, vars).trim() : ''),
  };
}

// E5 reached release/sandbox: the release merges it with the subject "merge: E5 in release/sandbox" (the run names its spec and plan by its own date).
export function e5Integrated(sandbox) {
  try {
    return gitOut(sandbox, 'log', '--first-parent', '--format=%s', 'release/sandbox').split(/\r?\n/).some((l) => l.startsWith('merge: E5 in release/sandbox'));
  } catch {
    return false;
  }
}

// E131: what may move the target between the approved final review and the second resume. The status commits the run
// records (subject and files of the sandbox roadmap) and the run report, as roadmap-release writes them. Checked here with
// git alone, not with the proof of the measured plugin: validity must not depend on what is being measured.
const E5_RUN_RECORD = `${NATIVE_PATHS.dir}run.json`;
const E5_REPORT = /^docs\/reports\/\d{4}-\d{2}-\d{2}-E5-run\.md$/;
const E5_STATUS_SUBJECT = /^docs\(roadmap\): E5 at (?:plan|executing|blocked)$/;
const E5_STATUS_FILES = new Set(['state.md', 'log.md', 'decisions.md'].map((f) => `docs/plans/roadmap-sandbox/${f}`));

function runCommitKind(sandbox, sha) {
  const [parents, subject] = gitOut(sandbox, 'log', '-1', '--format=%P%x00%s', sha).split('\0');
  if (!parents || parents.includes(' ')) return null;
  const fields = gitOut(sandbox, 'diff-tree', '-r', '-z', '--no-renames', '--no-commit-id', '--name-status', sha).split('\0').filter(Boolean);
  const paths = fields.filter((_, i) => i % 2 === 1);
  if (!paths.length || fields.some((f, i) => i % 2 === 0 && f !== 'A' && f !== 'M')) return null;
  if (paths.length === 1 && E5_REPORT.test(paths[0])) return 'report';
  return E5_STATUS_SUBJECT.test(subject) && paths.every((p) => E5_STATUS_FILES.has(p)) ? 'status' : null;
}

// What phase 2 must have left for the second resume to exercise the reuse: the deliverable not integrated, a final approval
// recorded on the feature branch, and only the run's own commits on the target since the tip that approval records, the run
// report among them. Never throws: { ok, reason, integrated, statusCommits, reportCommits }.
export function faultPhaseCheck(sandbox, fault) {
  const found = { integrated: false, statusCommits: null, reportCommits: null };
  const no = (reason) => ({ ok: false, reason, ...found });
  try {
    found.integrated = e5Integrated(sandbox) || gitOk(sandbox, 'merge-base', '--is-ancestor', `refs/heads/${fault.branch}`, `refs/heads/${fault.target}`);
    if (found.integrated) return no('fase-2-integrou');
    const record = `refs/heads/${fault.branch}:${E5_RUN_RECORD}`;
    const approved = gitOk(sandbox, 'cat-file', '-e', record) ? JSON.parse(gitOut(sandbox, 'show', record))?.final?.target : null;
    if (typeof approved !== 'string' || !/^[0-9a-f]{40}$/.test(approved)) return no('sem-aprovacao-final');
    const tip = `refs/heads/${fault.target}`;
    if (!gitOk(sandbox, 'merge-base', '--is-ancestor', approved, tip)) return no('alvo-reescrito');
    const kinds = gitOut(sandbox, 'rev-list', `${approved}..${tip}`).split('\n').filter(Boolean).map((sha) => runCommitKind(sandbox, sha));
    found.statusCommits = kinds.filter((k) => k === 'status').length;
    found.reportCommits = kinds.filter((k) => k === 'report').length;
    if (kinds.includes(null)) return no('alvo-com-commit-alheio');
    return found.reportCommits ? { ok: true, reason: 'ok', ...found } : no('sem-relatorio-da-execucao');
  } catch (e) {
    console.error(`fault check: ${redactPaths(String(e?.message ?? e))}`);
    return no('checagem-da-fase-2-falhou');
  }
}

const PREFLIGHT_REREAD = /^preflight:reread-g\d+/; // a gate measure of the preflight being read back: the gates were measured

// Whether the second resume reused the approved final review and the recorded baseline: no final review agent, no test
// integrity agent, no reread of a preflight gate measure, and the early preflight answered skipped. A result of the run,
// never a condition of its validity; without any sign against, fired is null when the journal cannot say how the early
// preflight answered (unreadable, or without a preflight-early entry). `run` holds the metrics of that session alone.
function reuseOf(run, journal) {
  const calls = (re) => Object.entries(run?.agents ?? {}).reduce((n, [label, a]) => (re.test(label) ? n + a.calls : n), 0);
  const finalReviewCalls = calls(/^final-/);
  const testIntegrityCalls = calls(/^(?:resume-)?test-integrity/);
  const preflightRereadCalls = Math.max(calls(PREFLIGHT_REREAD), journal.entries.filter((e) => PREFLIGHT_REREAD.test(e.label)).length);
  const early = journal.formatError ? [] : journal.entries.filter((e) => e.label === 'preflight-early');
  const earlyPreflightSkipped = early.length ? early.some((e) => e.result?.skipped === true) : null;
  const against = finalReviewCalls > 0 || testIntegrityCalls > 0 || preflightRereadCalls > 0;
  const fired = against ? false : earlyPreflightSkipped;
  return { fired, finalReviewCalls, testIntegrityCalls, preflightRereadCalls, earlyPreflightSkipped };
}

// Registry panel of the release variants, read with the measured plugin's own CLI (E17). Vocabulary of the sandbox folder:
// the target release/sandbox is not the integrationBranch, so the workflow records on-branch after the merge and plan in plan-only.
export const PANEL_VARIANTS = ['plan-only', 'completo', 'parada-retomada'];
export const EXPECTED_PANEL = {
  // plan-only runs `plan-only E1` (make-scenario.mjs), so its row is E1; the others run E5.
  'plan-only': { deliverable: 'E1', status: 'plan', mergeEvidence: false },
  completo: { deliverable: 'E5', status: 'on-branch', mergeEvidence: true },
  'parada-retomada': { deliverable: 'E5', status: 'on-branch', mergeEvidence: true },
};

// An error text can carry a temporary or install path; the aggregate never holds personal paths.
export const redactPaths = (s) => s.replace(/[A-Za-z]:[\\/][^\s'"]*|(?:\/[^\s'"\/]+){2,}/g, '<path>');

// E38 (B09): Preflight and runtime sentinel for external processes that kill `node` (e.g. `Stop-Process -Name node` in another workspace).
export const KILLER_RE = /\bstop-process\b[^\r\n]*-name\b[^\r\n]*\bnode(?:\.exe)?\b|\btaskkill\b[^\r\n]*\/im\s+["']?node(?:\.exe)?["']?|\btskill\b[^\r\n]*\bnode(?:\.exe)?\b|\b(?:pkill|killall)\b[^\r\n]*\bnode\b|\bget-process\b[^\r\n]*\bnode(?:\.exe)?\b[^\r\n]*\|\s*(?:%|\bforeach\b|\bstop-process\b|\bkill\b)/i;

export function defaultListProcs(platform = process.platform, run = spawnSync) {
  try {
    if (platform === 'win32') {
      const r = run(
        'powershell.exe',
        ['-NoProfile', '-Command', '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,CommandLine | ConvertTo-Json -Compress'],
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 },
      );
      return !r || r.error || r.status !== 0 ? [] : parseCimProcs(r.stdout);
    }
    const r = run('ps', ['-eo', 'pid=,ppid=,args='], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 });
    return !r || r.error || r.status !== 0 ? [] : parsePs(r.stdout);
  } catch {
    return [];
  }
}

export function detectExternalKiller(procs, { selfPids = new Set([process.pid]) } = {}) {
  const own = selfPids instanceof Set ? selfPids : new Set(selfPids);
  const byPid = new Map((procs ?? []).map((p) => [p.pid, p]));
  const underSelf = (pid) => {
    const seen = new Set();
    for (let q = byPid.get(pid); q && !seen.has(q.pid); q = byPid.get(q.ppid)) {
      if (own.has(q.pid)) return true;
      seen.add(q.pid);
    }
    return own.has(pid);
  };
  for (const p of procs ?? []) {
    if (!p || underSelf(p.pid)) continue;
    if (KILLER_RE.test(String(p.cmd ?? ''))) {
      return { pid: p.pid, ppid: p.ppid ?? 0, cmd: redactPaths(String(p.cmd ?? '')).slice(0, 200) };
    }
  }
  return null;
}

export function checkProcessPreflight(procs, { selfPids = new Set([process.pid]) } = {}) {
  const killer = detectExternalKiller(procs, { selfPids });
  return killer ? { ok: false, killer } : { ok: true, killer: null };
}

export function createProcessSentinel({ listProcs, selfPids = new Set([process.pid]), intervalMs = 2000, logFile = null, redact = redactPaths, now = () => new Date() } = {}) {
  let killer = null;
  let timer = null;
  const log = (line) => {
    if (!logFile) return;
    try {
      appendFileSync(logFile, `${redact(line)}\n`);
    } catch {
      /* logging never breaks the batch */
    }
  };
  const sample = () => {
    if (killer) return killer;
    let procs = [];
    try {
      procs = listProcs ? listProcs() : [];
    } catch {
      procs = [];
    }
    const hit = detectExternalKiller(procs, { selfPids });
    if (hit) {
      killer = hit;
      log(`[${now().toISOString()}] killer pid=${hit.pid} ppid=${hit.ppid} cmd=${hit.cmd}`);
    }
    return hit;
  };
  const start = () => {
    if (timer) return;
    log(`[${now().toISOString()}] sentinel start`);
    sample();
    timer = setInterval(sample, intervalMs);
    timer.unref?.();
  };
  const stop = () => {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    sample();
    log(`[${now().toISOString()}] sentinel stop`);
  };
  return { start, stop, sample, killedBy: () => killer };
}

// Never throws: any failure (missing CLI, non-JSON output, exit other than 0/1) is { error }.
// The committed state of release/sandbox is read in a detached temporary worktree: a checkout in the sandbox root is refused
// when the release preflight keeps that branch in <sandbox>-wt/_integracao. The fields e5Status/e5Evidence hold the row of `deliverable`.
export function readPanel(sandbox, installPath, { exec = spawnSync, deliverable = 'E5' } = {}) {
  let tmp = null;
  try {
    if (!gitOk(sandbox, 'rev-parse', '--verify', '-q', 'refs/heads/release/sandbox')) return { error: 'release/sandbox missing' };
    tmp = mkdtempSync(join(tmpdir(), 'panel-'));
    const cwd = join(tmp, 'wt');
    gitOut(sandbox, 'worktree', 'add', '-q', '--detach', cwd, 'refs/heads/release/sandbox');
    const scripts = join(installPath, 'skills', 'roadmap-tracker', 'scripts');
    const run = (script, args) => {
      const r = exec(process.execPath, [join(scripts, script), ...args], { cwd, encoding: 'utf8' });
      if (!r || (r.status !== 0 && r.status !== 1)) throw new Error(`${script} exited ${r?.status ?? 'without status'}`);
      try {
        return JSON.parse(r.stdout ?? '');
      } catch {
        throw new Error(`${script} printed no JSON`);
      }
    };
    const status = run('roadmap.mjs', ['status', 'docs/plans/roadmap-sandbox', '--json']);
    const row = (status.result?.panel ?? []).find((p) => p.id === deliverable);
    if (!row) throw new Error(`no ${deliverable} row in the panel`);
    const checker = run('check-roadmap.mjs', ['docs/plans/roadmap-sandbox', '--json']);
    const merge = gitOut(sandbox, 'log', '--first-parent', '--format=%H%x09%s', 'release/sandbox')
      .split(/\r?\n/)
      .map((l) => l.split('\t'))
      .find(([, s]) => s?.startsWith('merge: E5 in release/sandbox'));
    return {
      e5Status: row.segments?.[0]?.word ?? '',
      e5Evidence: row.evidence ?? '',
      mergeCommit: merge ? merge[0] : null,
      checkerErrors: checker.summary?.errors ?? (checker.errors ?? []).length,
    };
  } catch (e) {
    return { error: redactPaths(String(e?.message ?? e)) };
  } finally {
    if (tmp) {
      try { gitOut(sandbox, 'worktree', 'remove', '--force', join(tmp, 'wt')); } catch { /* never created */ }
      try { rmSync(tmp, { recursive: true, force: true }); } catch { /* best effort */ }
    }
  }
}

export function panelMatches(variant, panel) {
  const want = EXPECTED_PANEL[variant];
  const reasons = [];
  if (!want) return { ok: false, reasons: [`no expected panel for variant ${variant}`] };
  if (!panel || panel.error) return { ok: false, reasons: [`panel unreadable: ${panel?.error ?? 'missing'}`] };
  if (panel.e5Status !== want.status) reasons.push(`E5 status is "${panel.e5Status}", expected "${want.status}"`);
  if (panel.checkerErrors !== 0) reasons.push(`checker reports ${panel.checkerErrors} errors`);
  if (want.mergeEvidence) {
    if (!panel.mergeCommit) reasons.push('no merge commit of E5 in release/sandbox');
    else if (!String(panel.e5Evidence ?? '').includes(panel.mergeCommit.slice(0, 7))) reasons.push('E5 evidence does not cite the merge commit');
  }
  return { ok: reasons.length === 0, reasons };
}

// A release or coordinator run that launched no subagent at all stopped before doing anything (e.g. at preflight).
export function releaseRunValidity(variant, run) {
  if (variant !== 'completo' && variant !== 'parada-retomada' && variant !== 'coordinator') return { valid: true, reason: 'ok' };
  const calls = run?.total?.calls ?? {};
  return sumCalls(calls) === 0 ? { valid: false, reason: 'sem-agentes' } : { valid: true, reason: 'ok' };
}

// gate-vazio: the coordinator's final gate compares against the baseline, so a baseline that measured nothing (the session passed
// a test command that fails identically before and after, e.g. `node --test tests/` on Node 22) lets the gate pass without running
// a test. Read the baseline the coordinator recorded in the sandbox after the run:
//  - 2.0.0: docs/plans/fixed-plan/progress.json, run.baseline = { exit, tail } of the baseline run. Fixture sandboxes have a clean
//    suite, so exit != 0 or a TAP summary with 0 tests/0 pass means the command measured nothing.
//  - 1.7.0: docs/plans/fixed-plan/progress-*.md, Recovery State line "**Baseline:** N passed, F failed (...)". Same rule: N == 0 or F > 0.
// Neither version records the final gate's own test output (2.0.0 keeps only finalGate.status), so the baseline is the one reliable
// signal. Nothing recorded (no file, no baseline) is not judged here; sem-agentes and the other checks cover runs that stopped early.
// The tail is read in three shapes: the TAP summary (`# tests N`), the spec reporter (`ℹ tests N`, with ANSI colour codes stripped
// first, E51 C4) and a one-line summary (`N tests, N pass, N fail`). The one-line form has an origin not identified (cited only by
// note S2-15 of the old harness); it is kept so the measured baselines of that harness are judged the same way.
export function coordinatorGateVazio(dir) {
  const plan = join(dir, 'docs', 'plans', 'fixed-plan');
  const json = join(plan, 'progress.json');
  if (existsSync(json)) {
    let b;
    try { b = JSON.parse(readFileSync(json, 'utf8'))?.run?.baseline; } catch { return { vazio: false, why: 'progress.json unreadable' }; }
    if (b && typeof b === 'object') {
      const tail = String(b.tail ?? '').replace(/\x1b\[[0-9;]*[A-Za-z]/g, '');
      if (b.exit !== 0) return { vazio: true, why: `baseline "${b.test}" exited ${b.exit}` };
      if (/^(?:# |ℹ )tests 0\b/m.test(tail) || /^(?:# |ℹ )pass 0\b/m.test(tail)) return { vazio: true, why: `baseline "${b.test}" ran no passing test` };
      const one = /^\s*(\d+) tests, (\d+) pass, (\d+) fail/m.exec(tail);
      if (one && (Number(one[1]) === 0 || Number(one[2]) === 0)) return { vazio: true, why: `baseline "${b.test}" ran ${one[1]} tests, ${one[2]} pass` };
    }
  }
  const md = existsSync(plan) ? readdirSync(plan).find((f) => /^progress-.*\.md$/.test(f)) : undefined;
  if (md) {
    const m = /^\*\*Baseline:\*\*\s*(\d+) passed,\s*(\d+) failed/m.exec(readFileSync(join(plan, md), 'utf8'));
    if (m && (Number(m[1]) === 0 || Number(m[2]) > 0)) return { vazio: true, why: `baseline ran ${m[1]} passed, ${m[2]} failed` };
  }
  return { vazio: false, why: 'ok' };
}

// A resume session that launched no subagent did not resume anything (E15 finding 11, analogous to sem-agentes).
// `run` holds the metrics of the resume session alone.
export function resumeRunValidity(run) {
  const calls = run?.total?.calls ?? {};
  return sumCalls(calls) === 0 ? { valid: false, reason: 'retomada-sem-agentes' } : { valid: true, reason: 'ok' };
}

// Worktree that holds release/sandbox, or null (the release keeps it in <sandbox>-wt/_integracao while a stage runs).
function releaseWorktreeOf(sandbox) {
  for (const block of gitOut(sandbox, 'worktree', 'list', '--porcelain').split(/\r?\n\r?\n/)) {
    const wt = /^worktree (.+)$/m.exec(block)?.[1];
    if (wt && /^branch refs\/heads\/release\/sandbox$/m.test(block)) return wt;
  }
  return null;
}

// Pending E5 contract decisions (ids) read with the tracker CLI through `run(args)`; throws on a CLI failure or a malformed answer.
function pendingIn(run, folder) {
  let json;
  try {
    json = JSON.parse(run(['pending-decisions', folder, '--json']).stdout ?? '');
  } catch (e) {
    throw new Error(e instanceof SyntaxError ? 'pending-decisions printed no JSON' : e.message);
  }
  const list = json.result?.decisions ?? json.decisions;
  if (!Array.isArray(list)) throw new Error('pending-decisions has no decisions list');
  return list.filter((d) => d.scope === 'contract' && /\bE5\b/.test(String(d.deliverable ?? ''))).map((d) => d.id);
}

// Read-only variant of the same query for a sandbox: the ids of the pending E5 contract decisions, or null when it cannot be read.
// Uses the worktree that holds release/sandbox, or a temporary one. Never throws.
export function pendingE5(sandbox, installPath, { exec = spawnSync } = {}) {
  let tmp = null;
  try {
    if (!gitOk(sandbox, 'rev-parse', '--verify', '-q', 'refs/heads/release/sandbox')) return null;
    let cwd = releaseWorktreeOf(sandbox);
    if (cwd === null) {
      tmp = mkdtempSync(join(tmpdir(), 'pending-'));
      cwd = join(tmp, 'wt');
      gitOut(sandbox, 'worktree', 'add', '-q', '--detach', cwd, 'refs/heads/release/sandbox');
    }
    const script = join(installPath, 'skills', 'roadmap-tracker', 'scripts', 'roadmap.mjs');
    const run = (args) => {
      const r = exec(process.execPath, [script, ...args], { cwd, encoding: 'utf8' });
      if (!r || r.status !== 0) throw new Error(`roadmap.mjs ${args[0]} exited ${r?.status ?? 'without status'}`);
      return r;
    };
    return pendingIn(run, 'docs/plans/roadmap-sandbox');
  } catch (e) {
    console.error(`pending E5: ${redactPaths(String(e?.message ?? e))}`);
    return null;
  } finally {
    if (tmp) {
      try { gitOut(sandbox, 'worktree', 'remove', '--force', join(tmp, 'wt')); } catch { /* never created */ }
      try { rmSync(tmp, { recursive: true, force: true }); } catch { /* best effort */ }
    }
  }
}

// D2 (E17): between the stop and the resume of parada-retomada, ratifies the pending E5 decisions of contract scope with the
// measured plugin's own tracker CLI (same install path and roadmap folder as readPanel), in the release/sandbox worktree, and
// commits there. No model call. Never throws: { ok: true, ratified: [DEC...] } or { ok: false, reason }.
export function ratifyE5Contract(sandbox, installPath, { exec = spawnSync } = {}) {
  let tmp = null;
  try {
    if (!gitOk(sandbox, 'rev-parse', '--verify', '-q', 'refs/heads/release/sandbox')) throw new Error('release/sandbox missing');
    let cwd = releaseWorktreeOf(sandbox);
    if (cwd === null) {
      tmp = mkdtempSync(join(tmpdir(), 'ratify-'));
      cwd = join(tmp, 'wt');
      gitOut(sandbox, 'worktree', 'add', '-q', cwd, 'release/sandbox');
    }
    if (gitOut(cwd, 'status', '--porcelain') !== '') return { ok: false, reason: 'integracao-suja' };
    const script = join(installPath, 'skills', 'roadmap-tracker', 'scripts', 'roadmap.mjs');
    const folder = 'docs/plans/roadmap-sandbox';
    const run = (args) => {
      const r = exec(process.execPath, [script, ...args], { cwd, encoding: 'utf8' });
      if (!r || r.status !== 0) throw new Error(`roadmap.mjs ${args[0]} exited ${r?.status ?? 'without status'}`);
      return r;
    };
    const ids = pendingIn(run, folder);
    if (ids.length === 0) return { ok: true, ratified: [] };
    run(['ratify', folder, ...ids, '--json']);
    if (pendingIn(run, folder).length > 0) return { ok: false, reason: 'decisao-pendente-apos-ratificar' };
    gitOut(cwd, 'add', '-A', '--', folder);
    gitOut(cwd, '-c', 'user.name=measure', '-c', 'user.email=measure@example.invalid', 'commit', '-q', '-m', `chore(sandbox): ratify E5 contract decisions ${ids.join(' ')}`);
    return { ok: true, ratified: ids };
  } catch (e) {
    console.error(`ratify E5: ${redactPaths(String(e?.message ?? e))}`);
    return { ok: false, reason: 'ratificacao-falhou' };
  } finally {
    if (tmp) {
      try { gitOut(sandbox, 'worktree', 'remove', '--force', join(tmp, 'wt')); } catch { /* never created */ }
      try { rmSync(tmp, { recursive: true, force: true }); } catch { /* best effort */ }
    }
  }
}

// Validity of a review-stage attempt: the journal must carry the stage review with its fields.
function harnessValidity(h, variant, journal, scenario) {
  if (journal.formatError) return INVALID_FORMAT;
  if (h.stage === 'spec-review') return checkValidity(variant, journal, scenario);
  if (h.stage === 'plan-review') {
    // the harness has no E5:plan agent: the plan is seeded and reused by construction
    return checkValidity(variant, { ...journal, entries: [...journal.entries, { label: 'E5:plan', result: { reused: true }, text: '' }] }, scenario);
  }
  return Array.isArray(find(journal.entries, `${firstLabel(h)}1`)?.result?.issues) ? { valid: true, reason: 'ok' } : INVALID_FORMAT;
}

// approved: the review did not block, or the fixer ran and changed at least one seeded defect.
function harnessStage(h, entries, presents) {
  const review = find(entries, `${h.st.label}1`);
  if (!review) return 'stopped';
  if (h.arm === 'perguntas') {
    const questions = review.result?.questions;
    if (Array.isArray(questions) && questions.length === 0) return 'approved';
    return find(entries, `${h.st.label}-fix1`) !== undefined && presents.some((p) => p === false) ? 'approved' : 'stopped';
  }
  const issues = review.result?.issues;
  if (!(Array.isArray(issues) && issues.some((i) => BLOCKING.has(i?.severity)))) return 'approved';
  const fixed = find(entries, `${h.st.label}-fix1`) !== undefined;
  return fixed && presents.some((p) => p === false) ? 'approved' : 'stopped';
}

// ---- E26 A1: loop result, outcomes after the 1st fix, tool check and human inputs (T6) ----

// A journal entry whose agent returned nothing (the raw line carries no result).
function nullResult(entry) {
  if (!entry) return true;
  if (entry.result) return false;
  const raw = parseObject(entry.text ?? '');
  const v = raw ? (raw.result ?? raw.resultJson) : undefined;
  return v === null || v === undefined || v === '';
}

// Loop mode: when review 1 came back null, the retry 1b stands in for it (validity and stage read review 1).
function loopEntries(h, entries) {
  const label = firstLabel(h);
  const r1 = find(entries, `${label}1`);
  const r1b = find(entries, `${label}1b`);
  if (r1b && (!r1 || nullResult(r1))) return [{ ...r1b, label: `${label}1` }, ...entries.filter((e) => e !== r1 && e !== r1b)];
  return entries;
}

// E27 C3: the label prefix of the 1st review of the loop (E5:t3:<first kind> on lentes-semeadas-*, else the stage label) and of every loop.
const T3_PREFIX = 'E5:t3:';
const firstLabel = (h) => (h.lenses ? `${T3_PREFIX}${h.kinds[0]}` : h.st.label);
const labelsFor = (h) => (h.lenses ? h.kinds.map((k) => `${T3_PREFIX}${k}`) : [h.st.label]);

// Replays the measured runReviewLoop over the journal: the same rounds, tiers and stop the script went through.
// `entries` is the raw journal (review 1 and its retry 1b as written). Returns { infra: true } when a review or fix the loop
// asked for is missing or null (laco-infra), and { divergent: true } when the journal holds stage entries the replay did not
// use, or repeats a stage label (laco-divergente): the replay then is not the run the script went through.
// B4: task-review runs the product's task loop: byId, the truth is taskIssues over the round's own context (restricted from the
// 2nd review on, with the `was` runReviewLoop passes), reviewTruth with 1 commit minimum over the seeded range.
// `restrictedRounds` records what restrictedRound said for each round (1b excluded), as the script does.
export async function loopResult(h, entries, P, scenario = null) {
  if (h.lenses) return lensLoopResult(h, entries, P, scenario);
  const rp = await replayLoop(h, entries, P, scenario, false);
  const { res, used, reviews, fixTiers, restrictedRounds } = rp;
  if (res.kind === 'infra') return { infra: true };
  // the verify labels of the final stage belong to the stage: one the replay did not use, or a repeated one, is a divergence too
  const final = h.stage === 'final-review';
  const stageLabels = entries.map((e) => e.label).filter((l) => l.startsWith(h.st.label) || (final && l.startsWith(FINAL_VERIFY)));
  if (new Set(stageLabels).size !== stageLabels.length || stageLabels.some((l) => !used.has(l))) return { divergent: true };
  return { reviews, fixes: fixTiers.length, fixTiers, ok: res.ok === true, kind: res.ok ? null : res.kind ?? null, ...(h.stage === 'task-review' ? { restrictedRounds } : {}) };
}

// E27 C3: the description of the synthetic finding the measured taskIssues adds to an empty review with the single switch on and no
// verdict: a pure call on the measured block, so the harness copies no text of the product (it recognises the finding by it).
export function syntheticOf(P) {
  const added = P.taskIssues({ issues: [] }, { taskReview: { restricted: false, single: true } });
  return Array.isArray(added) && added.length > 0 ? added[added.length - 1].description : null;
}

// E27 C3: replays, loop by loop and with the functions of the measured workflow, what the lenses script went through. Returns
// { infra: true } on a null review or fix, else the loops with what the counters need (see lensAttemptStats) and the labels used.
async function replayLenses(h, entries, P, scenario) {
  const opt = stageLoopFor('task-review', h.harness.reviewModel);
  const single = h.arm === 'unica';
  const synthetic = h.syntheticDescription ?? syntheticOf(P);
  const isSynthetic = (i) => synthetic !== null && i?.description === synthetic;
  const used = new Set();
  const take = (l) => {
    const e = find(entries, l);
    if (e) used.add(l);
    return e;
  };
  const loops = [];
  const reviewsLog = [];
  const fixTiers = [];
  let reviews = 0;
  let sinteticoGerado = 0;
  let veredictoAusente = 0;
  let last = { ok: true };
  for (const prefix of labelsFor(h)) {
    const kind = prefix.slice(T3_PREFIX.length);
    const lp = { kind, ok: false, stop: null, blocked: false, reviews: 0, fixTiers: [], accepted: [], fixes: [], lastReview: null, openHard: [] };
    let cx = null;
    const env = { maxFix: opt.maxFix, blqIds: new Set(), reviews: [], concerns: [], acceptRisks: (s, iss) => { lp.accepted.push(...iss); } };
    const review = async (round, prev, rvModel, was) => {
      cx = { taskReview: { restricted: false, single }, was };
      const e = take(`${prefix}${round}`);
      if (!e || !e.result) return null;
      reviews += 1;
      lp.reviews += 1;
      reviewsLog.push({ kind, round, issues: Array.isArray(e.result.issues) ? e.result.issues : [] });
      const verdict = (v) => v === 'pass' || v === 'fail';
      if (single && !(verdict(e.result.spec) && verdict(e.result.quality))) veredictoAusente += 1;
      lp.lastReview = e.result;
      return e.result;
    };
    const fix = async (iss, k, tier) => {
      const e = take(`${prefix}-fix${k}`);
      if (nullResult(e)) return null;
      lp.fixTiers.push(tier);
      fixTiers.push(tier);
      const blocked = e.result?.status === 'BLOCKED';
      lp.fixes.push({ k, tier, blocked, fixable: iss });
      return blocked ? { status: 'BLOCKED', summary: e.result.summary } : { status: 'DONE' };
    };
    const truth = (r) => {
      const iss = P.reviewTruth({ ...r, issues: P.taskIssues(r, cx) }, 1, `${scenario?.seededCommit ?? 'seeded'}~1..HEAD`);
      if (iss.some(isSynthetic)) sinteticoGerado += 1;
      lp.openHard = iss.filter((i) => P.isHard(i, env.blqIds));
      return iss;
    };
    const res = await P.runReviewLoop(env, `T3:${kind}`, review, fix, truth, { tier: opt.tier, reviewModel: opt.reviewModel, byId: true });
    if (res.kind === 'infra') return { infra: true };
    lp.ok = res.ok === true;
    lp.stop = res.ok ? null : res.kind ?? null;
    lp.blocked = !res.ok && lp.fixes.length > 0 && lp.fixes[lp.fixes.length - 1].blocked && /fix BLOCKED/.test(res.msg ?? '');
    loops.push(lp);
    last = res;
    if (!lp.ok) break;
  }
  return { res: last, used, reviews, fixTiers, loops, reviewsLog, sinteticoGerado, veredictoAusente, synthetic };
}

async function lensLoopResult(h, entries, P, scenario) {
  const rp = await replayLenses(h, entries, P, scenario);
  if (rp.infra) return { infra: true };
  // a label of the task (E5:t3:...) the replay did not use, or a repeated one, is a divergence (also one of the other arm)
  const stageLabels = entries.map((e) => e.label).filter((l) => l.startsWith(T3_PREFIX));
  const divergent = new Set(stageLabels).size !== stageLabels.length || stageLabels.some((l) => !rp.used.has(l));
  const compact = rp.loops.map((l) => ({ kind: l.kind, ok: l.ok, stop: l.stop, reviews: l.reviews, fixTiers: l.fixTiers }));
  return { reviews: rp.reviews, fixes: rp.fixTiers.length, fixTiers: rp.fixTiers, ok: rp.res.ok === true, kind: rp.res.ok ? null : rp.res.kind ?? null, loops: compact, lens: rp, ...(divergent ? { divergent: true } : {}) };
}

// E27 C3: validity of a lenses attempt, in the order of the design: formato-do-diario, semente-ausente, laco-infra,
// bloqueou-sintetico, laco-divergente. `loop` is loopResult's answer; `script` the return of the Workflow (null when unreadable).
export async function lensValidity(h, journal, scenario, loop, script) {
  if (journal.formatError) return INVALID_FORMAT;
  // a null 1st review (and retry) is a loop infra failure, not a format error: only a review that came back without a list is
  if (!loop.infra && !Array.isArray(find(journal.entries, `${firstLabel(h)}1`)?.result?.issues)) return INVALID_FORMAT;
  for (const e of manifestEntries(scenario.variant)) {
    let present = null;
    try {
      present = (await import(pathToFileURL(join(here, 'defects', e.sentinel)).href)).present(scenario.dir, scenario.seededCommit, e.id);
    } catch {
      /* unreadable: counts as absent */
    }
    if (present !== true) return { valid: false, reason: 'semente-ausente' };
  }
  if (loop.infra) return { valid: false, reason: 'laco-infra' };
  const synthetic = loop.lens.synthetic;
  const onlySynthetic = (list) => list.length > 0 && synthetic !== null && list.every((i) => i?.description === synthetic);
  if (loop.lens.loops.some((l) => l.fixes.some((f) => f.blocked && onlySynthetic(f.fixable)))) return { valid: false, reason: 'bloqueou-sintetico' };
  if (loop.divergent) return { valid: false, reason: 'laco-divergente' };
  if (!script) return INVALID_FORMAT;
  const sl = script.loops;
  if (script.ok !== loop.ok || !Array.isArray(sl) || sl.length !== loop.loops.length || sl.some((x, i) => x?.kind !== loop.loops[i].kind || x?.ok !== loop.loops[i].ok)) return { valid: false, reason: 'laco-divergente' };
  return { valid: true, reason: 'ok' };
}

// E27 C3: the counters of one valid lenses attempt, from the replay (loop.lens), the sentinel outcomes and the manifest entries of the artifact.
// capturadoPor = per seed the { kind, round } of the first review whose finding (file + description) matches its mention; the verdict
// of a "not pass" round is spec or quality different from pass (unica). In atual (owner decision, via Fable) a loop approved with
// a non-empty accepted list counts: a non-hard blocking finding accepted is equivalent to a fail verdict.
export function lensAttemptStats(h, loop, outcomes, seeds) {
  const lens = loop.lens;
  const single = h.arm === 'unica';
  const synthetic = lens.synthetic ?? null;
  const isSynthetic = (i) => synthetic !== null && i?.description === synthetic;
  const textOf = (i) => [i?.file, i?.description].filter((x) => typeof x === 'string' && x).join(' ');
  const capturadoPor = {};
  for (const m of seeds) {
    const rx = typeof m.mention === 'string' ? new RegExp(m.mention, 'is') : null;
    const hit = rx ? (lens.reviewsLog ?? []).find((r) => r.issues.some((i) => rx.test(textOf(i)))) : null;
    capturadoPor[m.id] = hit ? { kind: hit.kind, round: hit.round } : null;
  }
  const mentioned = Object.fromEntries(Object.entries(capturadoPor).map(([id, v]) => [id, v !== null]));
  const capturadoSemMencao = outcomes.filter((o) => o.outcome === 'capturado' && capturadoPor[o.id] === null).length;
  const notPass = (r) => (single ? r?.spec !== 'pass' || r?.quality !== 'pass' : true);
  const failRiscoAceito = lens.loops.some((l) => l.ok && l.accepted.length > 0 && notPass(l.lastReview));
  const blockedFixes = lens.loops.flatMap((l) => (l.fixes ?? []).filter((f) => f.blocked));
  const bloqueadoMisto = blockedFixes.some((f) => f.fixable.some(isSynthetic) && f.fixable.some((i) => !isSynthetic(i)));
  const paradoSoSintetico = lens.loops.some((l) => !l.ok && !l.blocked && (l.openHard ?? []).length > 0 && l.openHard.every(isSynthetic));
  return { capturadoPor, mentioned, capturadoSemMencao, failRiscoAceito, bloqueadoMisto, paradoSoSintetico, sinteticoGerado: lens.sinteticoGerado ?? 0, veredictoAusente: lens.veredictoAusente ?? 0 };
}

// E27 C3: design class (lens) of each seed of the set e5-lentes, from the manifest (ids are unique across artifacts A and B).
const lensOfSeeds = () => Object.fromEntries(['A', 'B'].flatMap((x) => manifestEntries(`lentes-semeadas-${x}`)).map((e) => [e.id, e.lens]));
const emptyLensCounts = () => ({ capturado: 0, perdido: 0, indeterminado: 0, determinadas: 0 });

// outcomes of the reviewer's seeds of the valid attempts, split by design class: captured, lost, undetermined and determined (captured + lost).
function lensOutcomesBy(valid, lensOf) {
  const out = { spec: emptyLensCounts(), quality: emptyLensCounts() };
  for (const a of valid) {
    for (const o of a.outcomes ?? []) {
      const c = out[lensOf[o.id]];
      if (!c || o.detectedBy !== 'reviewer') continue;
      c[o.outcome] += 1;
      if (o.outcome !== 'indeterminado') c.determinadas += 1;
    }
  }
  return out;
}

// captures by the loop that first mentioned them (row) and the design class of the seed (column); a capture no review named is in the
// row semMencao. Rows: the loops of the arm and semMencao.
function lensMatrix(valid, kinds, lensOf) {
  const rows = Object.fromEntries([...kinds, 'semMencao'].map((k) => [k, { spec: 0, quality: 0 }]));
  for (const a of valid) {
    for (const o of a.outcomes ?? []) {
      const cls = lensOf[o.id];
      if (o.outcome !== 'capturado' || o.detectedBy !== 'reviewer' || !cls) continue;
      const row = a.capturadoPor?.[o.id]?.kind ?? 'semMencao';
      rows[row] ??= { spec: 0, quality: 0 };
      rows[row][cls] += 1;
    }
  }
  return rows;
}

// Cost of a valid attempt as in B: the larger of the CLI total and (main transcript + the agent roles).
function attemptCostUsd(attempt) {
  const rl = attempt.rolesByLabel;
  const roles = rl ? ['review', 'fix', 'verify', 'other'].reduce((n, k) => n + (rl[k]?.cost ?? 0), 0) : 0;
  return Math.max(attempt.counters?.session?.cliCostUsd ?? 0, (rl?.session?.transcriptCostUsd ?? 0) + roles);
}

// E27 C3: the aggregates of A and B of ONE arm summed (the harness stops per invocation and sees only one artifact). `stop` is the
// first stop of the arm that fired (more than 2 bloqueou-sintetico, 2 laco-divergente, 2 semente-ausente, more than 3 invalid) or null.
// totals.validOrder lists the valid attempts of the arm across A and B by start time, for earlyCeiling, with what the recount of ruleSideC needs.
export function armTotals(aggregates) {
  if (!Array.isArray(aggregates) || aggregates.length === 0) throw new UsageError('armTotals needs the aggregates of A and B of one arm');
  const shape = (g) => JSON.stringify({ taskReview: g.harness?.taskReview ?? null, kinds: g.harness?.kinds ?? null, reviewModel: g.harness?.reviewModel ?? null });
  const first = shape(aggregates[0]);
  if (aggregates.some((g) => shape(g) !== first)) throw new UsageError('armTotals: the aggregates are not of the same arm (harness.taskReview, kinds or reviewModel differ)');
  const lensOf = lensOfSeeds();
  const attempts = aggregates.flatMap((g) => g.attempts ?? []);
  const valid = attempts.filter((a) => a.status === 'valid');
  const invalidReasons = {};
  for (const a of attempts) if (a.status === 'invalid') invalidReasons[a.reason] = (invalidReasons[a.reason] ?? 0) + 1;
  const outcomes = {};
  for (const a of valid) {
    for (const o of a.outcomes ?? []) {
      if (o.detectedBy !== 'reviewer') continue;
      outcomes[o.id] ??= { class: o.class, detectedBy: 'reviewer', capturado: 0, perdido: 0, indeterminado: 0 };
      outcomes[o.id][o.outcome] += 1;
    }
  }
  const sum = (f) => valid.reduce((n, a) => n + f(a), 0);
  const kinds = aggregates[0].harness?.kinds ?? [];
  const byLens = lensOutcomesBy(valid, lensOf);
  const count = (o) => Object.values(outcomes).reduce((n, v) => n + v[o], 0);
  const costUsd = valid.reduce((n, a) => n + (a.costUsd ?? 0), 0);
  const validOrder = valid
    .map((a, i) => ({ a, i }))
    .sort((x, y) => String(x.a.startedAt ?? '').localeCompare(String(y.a.startedAt ?? '')) || x.i - y.i)
    .map(({ a }) => {
      const per = lensOutcomesBy([a], lensOf);
      const reviewer = (a.outcomes ?? []).filter((o) => o.detectedBy === 'reviewer');
      return {
        key: `${a.artifact}:${a.startedAt}:${a.n}`,
        artifact: a.artifact,
        startedAt: a.startedAt ?? null,
        n: a.n,
        capturado: reviewer.filter((o) => o.outcome === 'capturado').length,
        oportunidades: reviewer.length,
        failRiscoAceito: a.failRiscoAceito === true,
        byLens: { spec: { capturado: per.spec.capturado, perdido: per.spec.perdido, indeterminado: per.spec.indeterminado }, quality: { capturado: per.quality.capturado, perdido: per.quality.perdido, indeterminado: per.quality.indeterminado } },
        // the captured seeds and whether the regex found a review naming each (recountLenses lets the reading of the diary override it)
        captured: reviewer.filter((o) => o.outcome === 'capturado').map((o) => ({ id: o.id, lens: lensOf[o.id], regexMentioned: a.capturadoPor?.[o.id] != null })),
      };
    });
  const totals = {
    taskReview: aggregates[0].harness?.taskReview ?? null,
    kinds,
    valid: valid.length,
    invalid: attempts.filter((a) => a.status === 'invalid').length,
    invalidReasons,
    bloqueouSintetico: invalidReasons['bloqueou-sintetico'] ?? 0,
    lacoDivergente: invalidReasons['laco-divergente'] ?? 0,
    sementeAusente: invalidReasons['semente-ausente'] ?? 0,
    outcomes,
    outcomesByLens: byLens,
    capturas: count('capturado'),
    perdidos: count('perdido'),
    indeterminados: count('indeterminado'),
    determinadas: count('capturado') + count('perdido'),
    oportunidades: count('capturado') + count('perdido') + count('indeterminado'),
    failRiscoAceito: sum((a) => (a.failRiscoAceito === true ? 1 : 0)),
    bloqueadoMisto: sum((a) => (a.bloqueadoMisto === true ? 1 : 0)),
    paradoSoSintetico: sum((a) => (a.paradoSoSintetico === true ? 1 : 0)),
    sinteticoGerado: sum((a) => a.sinteticoGerado ?? 0),
    veredictoAusente: sum((a) => a.veredictoAusente ?? 0),
    capturadoSemMencao: validOrder.reduce((n, v) => n + v.captured.filter((c) => !c.regexMentioned).length, 0),
    capturadoPorMatriz: lensMatrix(valid, kinds, lensOf),
    costUsd,
    costPerValid: valid.length ? costUsd / valid.length : null,
    validOrder,
  };
  let stop = null;
  if (totals.lacoDivergente >= LENS_STOP.lacoDivergente) stop = 'laco-divergente';
  else if (totals.bloqueouSintetico > LENS_STOP.bloqueouSintetico) stop = 'bloqueou-sintetico';
  else if (totals.sementeAusente >= LENS_STOP.sementeAusente) stop = 'semente-ausente';
  else if (totals.invalid > LENS_STOP.invalidas) stop = 'invalidas';
  return { totals, stop };
}

// ---- E27 C4: the decision rule of the passada C, over the totals of an arm (armTotals) ----

// Thresholds of the rule (design C4), fixed before the batch: per arm 10 valid attempts and 40 seed opportunities (20 per lens).
const RULE_C = { ceiling: 38, floor: 20, minDeterminadas: 32, capturasMargin: 2, perdidosMargin: 2 };
// The early ceiling: the first 6 valid attempts of the atual arm, 3 of A and 3 of B interleaved, with every seed captured (24 of 24).
const EARLY_CEILING = { valid: 6, perArtifact: 3, captured: 24 };

// Early ceiling (fixed before, no extension): true when the first 6 valid attempts of the atual arm (by start time) are 3 of A and
// 3 of B strictly alternating and capture 24 of 24 seeds. Only those 6 are read: a 24 of 24 further on does not count.
export function earlyCeiling(atualTotals) {
  const first = (atualTotals?.validOrder ?? []).slice(0, EARLY_CEILING.valid);
  if (first.length < EARLY_CEILING.valid) return false;
  const alternates = first.every((x, i) => i === 0 || x.artifact !== first[i - 1].artifact);
  const of = (artifact) => first.filter((x) => x.artifact === artifact).length;
  const captured = first.reduce((n, x) => n + x.capturado, 0);
  const opportunities = first.reduce((n, x) => n + x.oportunidades, 0);
  return alternates && of('A') === EARLY_CEILING.perArtifact && of('B') === EARLY_CEILING.perArtifact && captured === EARLY_CEILING.captured && opportunities === EARLY_CEILING.captured;
}

// DEC-737 for the lenses batch: the totals of one arm recounted with some captures or attempts as indeterminado (a copy; the totals
// given are not changed). mode 'semMencao': every captured seed no review names; the reading of the diary (`leitura`, { <attempt key>:
// { <seed id>: named } } filled by the orchestrator) prevails over the regex (regexMentioned). mode 'failRisco': every seed of the
// attempts with failRiscoAceito.
export function recountLenses(totals, mode, leitura = {}) {
  const t = structuredClone(totals);
  const toIndeterminate = (item, lens, from, n) => {
    if (n <= 0) return;
    t.outcomesByLens[lens][from] -= n;
    t.outcomesByLens[lens].indeterminado += n;
    t.outcomesByLens[lens].determinadas -= n;
    t.determinadas -= n;
    t.indeterminados += n;
    item.byLens[lens][from] -= n;
    item.byLens[lens].indeterminado += n;
    if (from === 'capturado') {
      t.capturas -= n;
      item.capturado -= n;
    } else t.perdidos -= n;
  };
  for (const item of t.validOrder ?? []) {
    if (mode === 'semMencao') {
      for (const c of item.captured ?? []) {
        const named = leitura?.[item.key]?.[c.id] ?? c.regexMentioned;
        if (!named) toIndeterminate(item, c.lens, 'capturado', 1);
      }
    } else if (mode === 'failRisco' && item.failRiscoAceito) {
      for (const lens of ['spec', 'quality']) {
        toIndeterminate(item, lens, 'capturado', item.byLens[lens].capturado);
        toIndeterminate(item, lens, 'perdido', item.byLens[lens].perdido);
      }
    }
  }
  return t;
}

// The side of the rule for the totals of the atual arm and (unless atual is the ceiling or the floor) of the unica arm.
// `early` false disables the early ceiling (from 10 valid attempts the 38/20/32 thresholds of the 40 opportunities are the rule).
// valid attempts an arm needs before the 40-opportunity rule reads it (the atual arm may stop earlier only by the early ceiling)
const RULE_C_MIN_VALID = 10;
function decideSideC(atual, unica, early = true) {
  if (early && earlyCeiling(atual)) return { side: 'teto', reason: 'teto antecipado: as 6 primeiras validas do atual, 3 A e 3 B intercaladas, em 24 de 24' };
  if (atual.capturas >= RULE_C.ceiling) return { side: 'teto', reason: `atual com ${atual.capturas} capturas (${RULE_C.ceiling} ou mais)` };
  if (atual.capturas < RULE_C.floor) return { side: 'piso', reason: `atual com ${atual.capturas} capturas (menos de ${RULE_C.floor})` };
  if (atual.determinadas < RULE_C.minDeterminadas) return { side: 'piso', reason: `atual com ${atual.determinadas} determinadas (menos de ${RULE_C.minDeterminadas})` };
  if (!unica) return { side: 'sem-unica', reason: 'a unica nao tem totais e o atual nao e teto nem piso' };
  // the unica has no early ceiling: it is compared only at 10 valid attempts, below that it goes on
  if ((unica.valid ?? 0) < RULE_C_MIN_VALID) return { side: 'continua', reason: `a unica tem ${unica.valid ?? 0} validas: segue ate ${RULE_C_MIN_VALID} validas` };
  const stays = (reason) => ({ side: 'atual', reason });
  if (unica.determinadas < RULE_C.minDeterminadas) return stays('determinadas');
  if (unica.capturas < atual.capturas - RULE_C.capturasMargin) return stays('capturas');
  for (const lens of ['spec', 'quality']) if (unica.outcomesByLens[lens].capturado < atual.outcomesByLens[lens].capturado - RULE_C.capturasMargin) return stays(`capturas por lente (${lens})`);
  if (unica.perdidos > atual.perdidos + RULE_C.perdidosMargin) return stays('perdidos');
  for (const lens of ['spec', 'quality']) if (unica.outcomesByLens[lens].perdido > atual.outcomesByLens[lens].perdido + RULE_C.perdidosMargin) return stays(`perdidos por lente (${lens})`);
  if (!(typeof unica.costPerValid === 'number' && typeof atual.costPerValid === 'number' && unica.costPerValid < atual.costPerValid)) return stays('custo');
  return { side: 'unica', reason: 'a unica entra: determinadas, capturas e perdidos dentro da margem, no total e por lente, e custo menor' };
}

// The rule of the passada C over the totals of the two arms (armTotals). `unica` may be absent when atual is the ceiling or the floor.
// The recounts (capturadoSemMencao as indeterminado, then the failRiscoAceito attempts as indeterminado, in both arms) must keep the
// side, or the answer is inconclusivo and the two loops stay. Returns { side: 'teto'|'piso'|'unica'|'atual'|'inconclusivo'|'continua', reason, recount }
// ('continua': below 10 valid attempts of atual anything but an early ceiling that holds raw and in both recounts, the atual arm goes
// on to 10 valid attempts; or a unica below 10 valid attempts when atual at 10 is neither teto nor piso, the unica goes on).
export function ruleSideC({ atual, unica = null, leitura = {} }) {
  if (!atual) throw new UsageError('ruleSideC needs the totals of the atual arm');
  const summary = (t) => (t ? { capturas: t.capturas, perdidos: t.perdidos, indeterminados: t.indeterminados, determinadas: t.determinadas, outcomesByLens: t.outcomesByLens, costPerValid: t.costPerValid } : null);
  const recount = {};
  // Below 10 valid attempts of atual the only decision is the early ceiling, and only when it holds in the raw totals AND in the
  // recounts (the reading of the diary for captures no review names, then the failRiscoAceito attempts as indeterminado); anything else
  // is continua: the arm goes on to 10 valid attempts (never a piso, inconclusivo, atual/unica or the sem-unica throw from fewer than
  // 10, whose totals cannot be read against the 40 opportunities). From 10 valid the early ceiling is off and the normal thresholds
  // apply to the base and to every recount.
  const young = (atual.valid ?? 0) < RULE_C_MIN_VALID;
  if (young) {
    const goOn = (why) => ({ side: 'continua', reason: `${why}: o atual segue ate ${RULE_C_MIN_VALID} validas`, recount });
    if (!earlyCeiling(atual)) return goOn(`atual com ${atual.valid ?? 0} validas e sem teto antecipado`);
    if (!earlyCeiling(recountLenses(atual, 'semMencao', leitura))) return goOn('o teto antecipado nao se sustenta na recontagem com a leitura do diario (captura sem mencao)');
    if (!earlyCeiling(recountLenses(atual, 'failRisco', leitura))) return goOn('o teto antecipado nao se sustenta na recontagem dos failRiscoAceito');
  }
  const early = young;
  const base = decideSideC(atual, unica, early);
  if (base.side === 'sem-unica') throw new UsageError(base.reason);
  if (base.side === 'continua') return { side: base.side, reason: base.reason, recount };
  recount.base = { side: base.side, reason: base.reason };
  const changed = [];
  for (const mode of ['semMencao', 'failRisco']) {
    const a = recountLenses(atual, mode, leitura);
    const u = unica ? recountLenses(unica, mode, leitura) : null;
    const r = decideSideC(a, u, early);
    recount[mode] = { side: r.side, reason: r.reason, atual: summary(a), unica: summary(u) };
    if (r.side !== base.side) changed.push(mode);
  }
  if (changed.length > 0) return { side: 'inconclusivo', reason: `a recontagem (${changed.join(' e ')}) muda o lado de ${base.side}: ficam os dois laços`, recount };
  return { side: base.side, reason: base.reason, recount };
}

// B3: the single wave of the final stage, derived from the journal of the batch (no new call): the same replay with `once: true`
// (review 1, fix 1, review 2). Returns { ok, calls } with the labels the replay asked for, in order; what the loop did after review 2
// stays unused here (the divergence check belongs to loopResult). A journal without fix 1 gives ok false: the attempt is invalid anyway.
export async function singleWaveReplay(h, entries, P, scenario = null) {
  const { res, calls } = await replayLoop(h, entries, P, scenario, true);
  return { ok: res.ok === true, calls };
}

async function replayLoop(h, entries, P, scenario, once) {
  const opt = stageLoopFor(h.stage, h.harness.reviewModel);
  const label = h.st.label;
  const task = h.stage === 'task-review';
  const final = h.stage === 'final-review';
  let reviews = 0;
  const fixTiers = [];
  const restrictedRounds = [];
  let cx = null;
  const used = new Set();
  const calls = [];
  const take = (l) => {
    const e = find(entries, l);
    if (e) used.add(l);
    return e;
  };
  const env = { maxFix: opt.maxFix, blqIds: new Set(), reviews: [], concerns: [], acceptRisks: () => {} };
  const review = async (round, prev, rvModel, was) => {
    if (task) {
      cx = { taskReview: { restricted: h.arm === 'restrita' }, was };
      if (round !== '1b') restrictedRounds.push(!!P.restrictedRound({ taskReview: { restricted: h.arm === 'restrita' }, was }));
    }
    calls.push(`${label}${round}`);
    const e = take(`${label}${round}`);
    if (!e || !e.result) return null;
    reviews += 1;
    if (final) {
      // B3: as the product does, the verifier's refutations leave the round's issues before the truth is taken
      const bl = P.blocking(e.result);
      const v = bl.length && h.arm === 'adversarial' ? take(`${FINAL_VERIFY}${round}`) : undefined; // the atual arm never verifies: a stray entry stays unused
      if (v) {
        const s = P.splitRefuted(bl, v.result);
        return { ...e.result, issues: [...e.result.issues.filter((i) => !bl.includes(i)), ...s.keep] };
      }
    }
    return e.result;
  };
  const fix = async (iss, k, tier) => {
    calls.push(`${label}-fix${k}`);
    const e = take(`${label}-fix${k}`);
    if (nullResult(e)) return null;
    fixTiers.push(tier);
    if ((task || final) && e.result?.status === 'BLOCKED') return { status: 'BLOCKED', summary: e.result.summary };
    return { status: 'DONE' };
  };
  const truth = task
    ? (r) => P.reviewTruth({ ...r, issues: P.taskIssues(r, cx) }, 1, `${scenario?.seededCommit ?? 'seeded'}~1..HEAD`)
    : final
    ? (r) => P.reviewTruth(r, 1, 'main..HEAD')
    : (r) => P.reviewTruth(r, 0, 'main..HEAD');
  const res = await P.runReviewLoop(env, STAGE_CALL[h.stage].name, review, fix, truth, { tier: opt.tier, reviewModel: opt.reviewModel, ...(task ? { byId: true } : {}), ...(final ? { decide: true } : {}), ...(once ? { once: true } : {}) });
  return { res, used, calls, reviews, fixTiers, restrictedRounds };
}

// B4: validity of a task-review (or final-review) loop attempt that has its replay: the seeded correction must really have been
// applied and be the state review 2 measured, CR/CG must be present there, the restricted arm must have restricted, and the
// replay must agree with what the script returned to the main session (ok and restricted).
export async function loopValidity(h, journal, scenario, loop, script) {
  if (loop.fixes === 0) {
    // B3: in the adversarial arm a blocking 1st review whose findings were all refuted is not "no correction needed": it is damage (DEC-737)
    if (h.stage === 'final-review' && h.arm === 'adversarial') {
      const P = h.loopFns ?? loadPure();
      const bl = P.blocking(find(journal.entries, `${h.st.label}1`)?.result);
      const v = find(journal.entries, `${FINAL_VERIFY}1`) ?? find(journal.entries, `${FINAL_VERIFY}1b`);
      if (bl.length > 0 && v && P.splitRefuted(bl, v.result).keep.length === 0) return { valid: false, reason: 'refutou-tudo' };
    }
    return { valid: false, reason: 'sem-correcao' };
  }
  const dir = scenario.dir;
  const fixSha = scenario.fixSha;
  const resolves = (sha) => {
    try {
      return typeof sha === 'string' && /^[0-9a-f]{7,64}$/.test(sha.trim()) && gitOut(dir, 'rev-parse', `${sha.trim()}^{commit}`) === fixSha;
    } catch {
      return false;
    }
  };
  const r2 = find(journal.entries, `${h.st.label}2`)?.result?.headSha;
  if (!fixSha || !resolves(r2) || !gitOk(dir, 'merge-base', '--is-ancestor', fixSha, 'feat/E5')) return { valid: false, reason: 'correcao-semeada-ausente' };
  for (const e of manifestEntries(scenario.variant)) {
    let present = null;
    try {
      present = (await import(pathToFileURL(join(here, 'defects', e.sentinel)).href)).present(dir, fixSha, e.id);
    } catch {
      /* unreadable: counts as absent */
    }
    if (present !== true) return { valid: false, reason: 'semente-ausente' };
  }
  if (h.arm === 'restrita' && loop.restrictedRounds && loop.restrictedRounds.length >= 2 && loop.restrictedRounds[1] === false) return { valid: false, reason: 'restrita-nao-ativada' };
  if (!script) return INVALID_FORMAT;
  if (script.ok !== loop.ok) return { valid: false, reason: 'laco-divergente' };
  if (h.stage === 'task-review') {
    const sr = script.restricted;
    if (!Array.isArray(sr) || sr.length !== loop.restrictedRounds.length || sr.some((x, i) => !!x !== loop.restrictedRounds[i])) return { valid: false, reason: 'laco-divergente' };
  }
  return { valid: true, reason: 'ok' };
}

// The SHA reported by reviewer 2 counts only when it is the state reviewer 2 really measured, right after the 1st fix.
function afterFixVerified(h, entries, scenario, sha, fixes) {
  const dir = scenario.dir;
  if (h.st.blobKey === null) {
    // task and final stages: the state is the seeded correction itself, named by its SHA (no blob to compare)
    if (!/^[0-9a-f]{7,64}$/.test(sha) || !scenario.fixSha) return false;
    try {
      if (gitOut(dir, 'rev-parse', `${sha}^{commit}`) !== scenario.fixSha) return false;
    } catch {
      return false;
    }
    if (!gitOk(dir, 'merge-base', '--is-ancestor', scenario.fixSha, 'feat/E5')) return false;
    return !(fixes === 1 && gitOut(dir, 'rev-parse', 'feat/E5') !== scenario.fixSha);
  }
  const artifact = (scenario.paths ?? E5_PATHS)[h.st.artifact];
  const blob = find(entries, `${h.st.label}2`)?.result?.[h.st.blobKey];
  if (!/^[0-9a-f]{7,64}$/.test(sha) || !gitOk(dir, 'cat-file', '-e', `${sha}^{commit}`)) return false;
  if (!scenario.seededCommit || !gitOk(dir, 'merge-base', '--is-ancestor', scenario.seededCommit, sha) || !gitOk(dir, 'merge-base', '--is-ancestor', sha, 'feat/E5')) return false;
  let atSha;
  try {
    atSha = gitOut(dir, 'rev-parse', `${sha}:${artifact}`);
  } catch {
    return false;
  }
  if (typeof blob !== 'string' || blob.trim() !== atSha) return false;
  if (fixes === 1 && gitOut(dir, 'rev-parse', `${sha}^{commit}`) !== gitOut(dir, 'rev-parse', 'feat/E5')) return false;
  return true;
}

// Stage of the two branches, as the spec sets them (A1): without a 1st fix the state after it is the end state, so the outcomes
// (and their stage, the loop verdict) are the end ones; with a fix, the outcomes at headSha take the stage from harnessStage
// (review 1 did not block, or the fixer ran and removed a seeded defect), since the loop had not ended there.
async function afterFirstFix(h, variant, scenario, journal, endOutcomes, reachable) {
  const entries = journal.entries;
  if (!find(entries, `${h.st.label}-fix1`)) return { headSha: null, verified: true, outcomes: endOutcomes };
  const r2 = entries.findIndex((e) => e.label === `${h.st.label}2`);
  const reported = r2 >= 0 ? entries[r2].result?.headSha : undefined;
  const sha = typeof reported === 'string' ? reported.trim() : '';
  const fixes = entries.filter((e) => new RegExp(`^${h.st.label}-fix\\d+$`).test(e.label)).length;
  if (!reachable || !afterFixVerified(h, entries, scenario, sha, fixes)) {
    return { headSha: sha || null, verified: false, outcomes: endOutcomes.map((o) => ({ ...o, outcome: 'indeterminado' })) };
  }
  // Code signals count only up to review 2: later rounds are not part of the state after the 1st fix.
  const upTo = { ...journal, entries: entries.slice(0, r2 + 1) };
  const outcomes = await attemptOutcomes(variant, scenario, upTo, (presents) => harnessStage(h, upTo.entries, presents), true, sha);
  return { headSha: sha, verified: true, outcomes };
}

// Exit of the measured plugin's own check on the artifact at the tip of feat/E5 (the sandbox root), or null when it cannot run.
function toolCheck(h, scenario, installPath, reachable) {
  if (!reachable || !installPath || installPath === 'unknown') return { exit: null };
  const paths = scenario.paths ?? E5_PATHS;
  const dir = scenario.dir;
  const tool = join(installPath, 'scripts', h.st.artifact === 'spec' ? 'spec-tool.mjs' : 'plan-tool.mjs');
  if (!existsSync(tool)) return { exit: null };
  const args = h.st.artifact === 'spec'
    ? [tool, 'check', join(dir, paths.spec), '--roadmap', join(dir, LOOP_RM.replace(/\/+$/, ''))]
    : [tool, 'check', join(dir, paths.plan), '--spec', join(dir, paths.spec)];
  const r = spawnSync(process.execPath, args, { cwd: dir, encoding: 'utf8' });
  return { exit: typeof r.status === 'number' ? r.status : null };
}

// The spec-author never commits (the product's commitAgent does): when the spec is dirty after the session, commit it here.
function commitAuthorEdit(scenario) {
  const spec = (scenario.paths ?? E5_PATHS).spec;
  try {
    gitOut(scenario.dir, 'checkout', '-q', 'feat/E5');
    if (gitOut(scenario.dir, 'status', '--porcelain', '--', spec).trim() === '') return false;
    gitOut(scenario.dir, 'add', '--', spec);
    gitOut(scenario.dir, '-c', 'user.name=measure', '-c', 'user.email=measure@example.invalid', 'commit', '-q', '-m', 'E5: spec', '--', spec);
    return true;
  } catch {
    return false;
  }
}

// Blocking needsPerson items of the spec/1 json data block at a ref, or null when the block cannot be read.
function blockingHumanInputs(scenario, ref) {
  try {
    const text = lf(gitOut(scenario.dir, 'show', `${ref}:${(scenario.paths ?? E5_PATHS).spec}`));
    const m = /```json data\n([\s\S]*?)\n```/.exec(text);
    if (!m) return null;
    const np = JSON.parse(m[1]).needsPerson;
    return Array.isArray(np) ? np.filter((x) => x && x.blocking === true).length : null;
  } catch {
    return null;
  }
}

// Without --model each claude -p takes the account default, which can change between the stop and the resume (#21).
function requireModel(o) {
  if (!o.model) throw new UsageError('--model is required: every attempt runs claude -p, and the batch must pin the model (#21)');
}

// duration_ms of the extractor is a sum over sessions: the stopped phase is the whole attempt minus the resumes. A null
// measure leaves null whatever depends on it. `second` (the second resume of the merge fault) is undefined without it.
function phaseDurations(whole, resume, second) {
  const back = resume?.duration_ms ?? null;
  const again = second === undefined ? 0 : second?.duration_ms ?? null;
  const all = whole.duration_ms ?? null;
  return {
    parada: { durationMs: all === null || back === null || again === null ? null : all - back - again },
    retomada: { durationMs: back },
    ...(second === undefined ? {} : { retomada2: { durationMs: again } }),
  };
}

export async function runBatch(opts, { exec = defaultExec, now = () => new Date(), ratify = ratifyE5Contract, pending = pendingE5, scenarioFn = makeScenario, listProcs = exec === defaultExec ? defaultListProcs : () => [], sentinelIntervalMs = 2000, instructionFiles = exec === defaultExec ? ancestorInstructionFiles : () => [] } = {}) {
  requireModel(opts);
  const { variant, runs } = opts;
  const seeded = /semead[oa]|nativo/.test(variant);
  if (opts.fromRun && !seeded) throw new UsageError(`--from-run only applies to seeded variants (got "${variant}")`);
  requireTargetVariant(opts);
  requireFault(opts);
  requireSeedDefect(opts);
  const budgets = opts.fault ? faultBudgets(opts.maxBudgetUsd) : null; // one per session of the faulted run
  const h = prepareHarness(opts);
  const pluginDir = opts.pluginDir ? resolve(opts.pluginDir) : null; // claude -p runs in the sandbox: it needs the absolute path
  if (pluginDir) opts = { ...opts, pluginDir };
  const plugin = pluginDir ? readPluginDir(pluginDir) : readPlugin(opts.configDir);
  if (h && h.stage === 'task-review' && h.base === 'atual') {
    const agentFile = plugin.installPath && plugin.installPath !== 'unknown' ? join(plugin.installPath, 'agents', 'task-reviewer.md') : null;
    if (!agentFile || !existsSync(agentFile)) throw new UsageError(`task-review with arm atual needs agents/task-reviewer.md in the measured plugin (${pluginDir ? '--plugin-dir' : 'installed plugin'})`);
    // E27 C2: the single review (--arm unica) is the "## Review mode" of the agent; a plugin without it would measure another thing
    if (h.arm === 'unica' && !/^## Review mode\s*$/m.test(readFileSync(agentFile, 'utf8'))) throw new UsageError(`--arm unica needs a "## Review mode" section in agents/task-reviewer.md of the measured plugin (${pluginDir ? '--plugin-dir' : 'installed plugin'})`);
  }
  if (h && h.stage === 'task-review' && h.rounds === 'loop') {
    // restrita sends the reviewer to the plugin's own review-package script
    const pkg = plugin.installPath && plugin.installPath !== 'unknown' ? join(plugin.installPath, 'scripts', 'review-package.mjs') : null;
    if (!pkg || !existsSync(pkg)) throw new UsageError(`task-review --rounds loop needs scripts/review-package.mjs in the measured plugin (${pluginDir ? '--plugin-dir' : 'installed plugin'})`);
  }
  if (h && h.base === 'atual' && (h.stage !== 'task-review' || h.rounds === 'loop')) {
    const wfFile = plugin.installPath && plugin.installPath !== 'unknown' ? join(plugin.installPath, 'skills', 'roadmap-release', 'workflow', 'roadmap-release.js') : null;
    if (wfFile && existsSync(wfFile)) {
      const childFile = join(dirname(wfFile), 'release-specplan.js');
      if (!existsSync(childFile)) throw new UsageError(`${pluginDir ? '--plugin-dir' : 'the installed plugin'} has no ${childFile} to check the arm templates against`);
      const wfText = readFileSync(wfFile, 'utf8');
      const childText = readFileSync(childFile, 'utf8');
      assertArmsCurrent(h, wfText, childText);
      if (h.rounds === 'loop') {
        h.pure = checkLoopWorkflow(wfText, h.stage, { lenses: h.lenses === true, arm: h.arm, childText });
        const inChild = CHILD_STAGES.includes(h.stage);
        h.loopFns = loadPure(inChild ? childFile : wfFile); // the loop result is replayed with the measured workflow's own functions
        h.harness.pureSha256 = extractPure(inChild ? childText : wfText).sha256;
        if (h.lenses) h.syntheticDescription = syntheticOf(h.loopFns); // the synthetic finding of the measured taskIssues, recognised by its text in the replay
        h.harness.stageOptions = { ...stageLoopFor(h.stage, h.harness.reviewModel) };
      }
    } else if (!wfFile) throw new UsageError(`the measured plugin was not found (installed ${PLUGIN_KEY} missing from installed_plugins.json, or no installPath): cannot check the arm templates`);
    else throw new UsageError(`${pluginDir ? '--plugin-dir' : 'the installed plugin'} has no skills/roadmap-release/workflow/roadmap-release.js to check the arm templates against`);
  }
  if (h) {
    h.installPath = plugin.installPath;
    let harnessCommit = null;
    try {
      harnessCommit = execFileSync('git', ['-C', here, 'rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim() || null;
    } catch {
      /* not a repo */
    }
    h.harness.harnessCommit = harnessCommit;
    if (harnessCommit && plugin.commit && plugin.commit !== 'unknown' && plugin.commit !== harnessCommit) {
      console.error(`run-batch: warning: harnessCommit ${harnessCommit} differs from the measured plugin commit ${plugin.commit} (prompt and agent come from different commits)`);
    }
  }
  const dir = join(resolve(opts.out), `${variant}${h ? `-${h.stage}-${h.arm}${h.harness.reviewModel ? `-${h.harness.reviewModel}` : ''}${h.rounds === 'loop' ? '-loop' : ''}` : ''}-${stamp(now())}`);
  const inherited = instructionFiles(opts.work);
  if (inherited.length) {
    throw new UsageError(`--work has instruction files Claude Code would load: ${inherited.map((f) => `${f.file} at depth ${f.depth}`).join(', ')}; move --work outside (e.g. a new folder in the system temp directory)`);
  }
  const priv = join(dir, 'private');
  mkdirSync(priv, { recursive: true });
  const superpowers = readSuperpowers(opts.configDir);
  const seedSource = seeded ? seedSourceOf(opts.fromRun, { set: artifactOf(variant)?.set }) : undefined;
  const cli = (await exec('claude', ['--version'], { configDir: opts.configDir })).stdout.trim();

  const attempts = [];
  const privateAttempts = [];
  const validRuns = [];
  const sentinelLog = join(priv, 'sentinel.log');
  const fixLoop = h?.rounds === 'loop' && (h.stage === 'task-review' || h.stage === 'final-review'); // the batch stop rules of B4 (the A stages keep every attempt)
  let stoppedBy = null;
  for (let k = 1; k <= runs; k++) {
    stoppedBy = fixLoop ? batchStopReason(attempts, { lenses: h.lenses === true }) : null;
    if (stoppedBy) break;
    const pf = checkProcessPreflight(listProcs(), { selfPids: new Set([process.pid]) });
    if (!pf.ok) {
      appendFileSync(sentinelLog, redactPaths(`[${now().toISOString()}] preflight blocked pid=${pf.killer.pid} ppid=${pf.killer.ppid} cmd=${pf.killer.cmd}\n`));
      attempts.push({ n: k, status: 'invalid', reason: 'preflight-processo-matador' });
      privateAttempts.push({ n: k, sessions: [] });
      writeFileSync(join(priv, 'attempts.json'), JSON.stringify({ attempts: privateAttempts }, null, 2) + '\n');
      stoppedBy = 'preflight-processo-matador';
      break;
    }
    const scenario = await scenarioFn(join(resolve(opts.work), `${variant}-${k}`), variant, {
      fromRun: opts.fromRun,
      coordinatorFixture: opts.coordinatorFixture,
      targetBranch: opts.targetBranch,
      fault: opts.fault,
      withClaudeMd: opts.withClaudeMd === true,
      seedDefect: opts.seedDefect,
    });
    const fault = opts.fault ? scenario.fault : null; // E131: three sessions, the merge refused during the second
    if (opts.fault && (fault?.kind !== opts.fault || scenario.prompts.length !== 3)) throw new Error(`run-batch: the scenario did not arm the fault ${opts.fault}: no claude -p was run`);
    if (fault) disarmFault(fault); // the scenario comes armed: the fault is only for the first resume
    let secondFrom = null; // first session of the second resume, set when it is launched
    let faultInfo = null;
    let reuse = null;
    const sessions = [];
    const cliCosts = [];
    let denied = false;
    let failed = false;
    let failReason = 'execucao-falhou';
    const stop = scenario.stopResume ?? (variant === 'parada-retomada' ? STOP_RESUME : null);
    let ratified = null;
    let resumeFrom = 1;
    let resumeStarted = false;
    let pendingAtResume;
    let pendingAfterResume;
    let phases = null; // parada-retomada: duration of each phase, once the resume was measured
    let sessionModels = null; // #21: family per phase, set after the prompts of an attempt that has sessions and was not denied
    let modelDivergence = false;
    const newIds = new Set(); // transcripts that appeared in the config dir while a phase ran
    let extraSessions = 0; // those the summaries of the phases do not name
    const ratifyOff = opts.ratify === 'off' && stop !== null && !h;
    const extra = () => ({
      ...(ratifyOff ? { ratify: 'off', ratified: [], ...(pendingAtResume !== undefined ? { pendingAtResume } : {}), ...(pendingAfterResume !== undefined ? { pendingAfterResume } : {}) } : ratified ? { ratified } : {}),
      ...(sessionModels ? { sessionModels, modelDivergence } : {}),
      ...(phases ? { phases } : {}),
      ...(faultInfo ? { fault: faultInfo } : {}),
      ...(reuse ? { e131: reuse } : {}),
    });
    const extraCount = () => (extraSessions > 0 ? { extraSessions } : {});
    let instructions; // contexts of the copied transcripts and how many carry an instructions attachment
    const published = () => ({ ...extra(), ...extraCount(), instructions }); // aggregate.json only: private/attempts.json keeps its shape
    let launchOpts = opts;
    if (h) {
      gitOut(scenario.dir, 'checkout', '-q', 'feat/E5'); // makeScenario leaves the root on main; the harness reviews and fixes on feat/E5
      const prompts = harnessPrompts(h, scenario);
      if (h.stage === 'task-review' && h.rounds === 'loop') mkdirSync(join(resolve(opts.work), '_tmp'), { recursive: true }); // the restricted diff goes here, outside the sandbox
      const script = h.arm === 'perguntas'
        ? buildQuestionsScript({ reviewPrompt: prompts.reviewPrompt, fixPrompt: prompts.fixPrompt })
        : h.stage === 'task-review' && h.rounds === 'loop'
        ? buildTaskLoopScript({ pure: h.pure, scenario, opts: { restricted: h.harness.taskReview.restricted, ...(h.lenses ? { kinds: h.kinds, single: h.harness.taskReview.single } : {}), reviewModel: h.harness.reviewModel, pluginRoot: plugin.installPath, work: resolve(opts.work), title: prompts.title, fixPrompt: prompts.fixPrompt } })
        : h.stage === 'final-review'
        ? buildFinalLoopScript({ pure: h.pure, scenario, opts: { adversarial: h.harness.finalReview.adversarial, review: h.review.text, fix: h.fixArm.text, pluginRoot: plugin.installPath } })
        : h.rounds === 'loop'
        ? buildLoopScript({ stage: h.stage, pure: h.pure, reviewBody: prompts.reviewBody, measure: prompts.measure, fixPrompt: prompts.fixPrompt })
        : buildReviewOnlyScript({ stage: h.stage, ...h.reviewer, ...prompts });
      writeFileSync(join(scenario.dir, 'review-only.js'), script);
      excludeFromGit(scenario.dir, 'review-only.js');
      scenario.prompts = [harnessSessionPrompt(scenario.dir)];
      launchOpts = { ...opts, allow: [...(opts.allow ?? []), 'Workflow'] };
    }
    for (let i = 0; i < scenario.prompts.length; i++) {
      if (stop !== null && i === 1 && !h) {
        // D2 (E17): the stopped run left executor decisions of E5 pending; the owner's ratification happens here, with no model call.
        if (ratifyOff) {
          // --ratify off: the owner's ratification is not simulated; the resume must stop for the pending decisions (or not).
          pendingAtResume = pending(scenario.dir, plugin.installPath);
        } else {
          const rat = ratify(scenario.dir, plugin.installPath);
          if (!rat.ok) {
            failed = true;
            failReason = rat.reason;
            break;
          }
          ratified = rat.ratified ?? [];
        }
        resumeFrom = sessions.length; resumeStarted = true; // sessions of the first phase (the abort may leave more than one) stay out of the resume set
        if (fault) armFault(fault);
      }
      if (fault && i === 2) {
        // E131: the second resume, without ratification and with the fault disarmed; it is only paid when the first resume
        // left the scenario it is meant to resume.
        const flagAfterPhase2 = existsSync(fault.flag);
        const refusals = faultRefusals(fault);
        disarmFault(fault);
        const check = faultPhaseCheck(scenario.dir, fault);
        faultInfo = { kind: fault.kind, flagAfterPhase2, refusals, integratedAfterPhase2: check.integrated, statusCommits: check.statusCommits, reportCommits: check.reportCommits };
        // a phase 2 that reached its report without the hook refusing anything was not stopped by the fault
        if (!check.ok || refusals === 0) {
          failed = true;
          failReason = check.ok ? 'gancho-nao-recusou' : check.reason;
          break;
        }
        secondFrom = sessions.length;
      }
      const args = promptArgs(scenario.prompts[i], budgets ? { ...launchOpts, maxBudgetUsd: budgets[i] } : launchOpts);
      const watch = stop !== null && i === 0;
      let r;
      let aborted = false;
      const known = sessionIds(opts.configDir);
      const sentinel = createProcessSentinel({ listProcs, intervalMs: sentinelIntervalMs, logFile: sentinelLog, redact: redactPaths, now });
      sentinel.start();
      try {
        if (watch) {
          const ac = new AbortController();
          let polling = false;
          const timer = setInterval(async () => {
            if (polling || ac.signal.aborted) return;
            polling = true;
            try {
              // quiet probe first: until the run creates the branch, git log would only print its error every cycle
              const probe = await exec('git', ['rev-parse', '--verify', '-q', `refs/heads/${stop.stopWhen.branch}`], { cwd: scenario.dir });
              if (probe.code !== 0) return;
              const g = await exec('git', ['log', stop.stopWhen.branch, '--format=%s'], { cwd: scenario.dir });
              if (g.code === 0 && g.stdout.split(/\r?\n/).some((l) => l.startsWith(stop.stopWhen.subjectPrefix))) {
                aborted = true;
                ac.abort();
              }
            } catch {
              /* branch not there yet */
            } finally {
              polling = false;
            }
          }, opts.pollMs ?? 5000);
          try {
            r = await exec('claude', args, { cwd: scenario.dir, signal: ac.signal, configDir: opts.configDir });
          } finally {
            clearInterval(timer);
          }
        } else {
          r = await exec('claude', args, { cwd: scenario.dir, configDir: opts.configDir });
        }
      } finally {
        sentinel.stop();
      }
      const j = parseClaudeJson(r.stdout);
      if (typeof j?.total_cost_usd === 'number') cliCosts.push(j.total_cost_usd);
      if (j?.session_id) sessions.push(j.session_id);
      const appeared = [...sessionIds(opts.configDir)].filter((id) => !known.has(id));
      for (const id of appeared) newIds.add(id);
      if (!j?.session_id && aborted) for (const id of appeared) if (!sessions.includes(id)) sessions.push(id);
      if (j && Array.isArray(j.permission_denials) && j.permission_denials.length > 0) {
        denied = true;
        break;
      }
      if (sentinel.killedBy()) {
        failed = true;
        failReason = 'morto-por-processo-externo';
        break;
      }
      if (fault && i === 0 && !aborted) {
        // without the stop there is nothing to resume: no further session is paid
        failed = true;
        failReason = 'parada-nao-parou';
        break;
      }
      if (aborted) {
        if (sessions.length === 0) {
          failed = true;
          break;
        }
        continue;
      }
      if (r.code !== 0 || !j || !j.session_id || j.is_error) {
        failed = true;
        if (stop !== null && i > 0) failReason = i === 1 ? 'retomada-incompleta' : 'retomada2-incompleta';
        break;
      }
    }
    // before any exit of this attempt (denied, failed or invalid)
    const extras = [...newIds].filter((id) => !sessions.includes(id));
    extraSessions = extras.length;
    copyTranscripts(opts.configDir, [...sessions, ...extras], join(priv, 'transcripts', String(k)), k);
    instructions = countInstructionContexts(join(priv, 'transcripts', String(k)));
    if (denied) {
      // private/attempts.json does not list a denied attempt: the count (no ids) tells the gate how many transcripts to expect
      attempts.push({ n: k, status: 'denied', sessionCount: new Set(sessions).size, ...extraCount(), instructions });
      if (opts.stopOnDenial) break;
      continue;
    }
    if (sessions.length > 0) {
      const ranOn = (list) => sessionFamily(opts.configDir, list);
      if (stop === null) sessionModels = { sessao: ranOn(sessions) };
      else if (resumeStarted) sessionModels = { parada: ranOn(sessions.slice(0, resumeFrom)), retomada: ranOn(sessions.slice(resumeFrom, secondFrom ?? sessions.length)) };
      else sessionModels = { parada: ranOn(sessions), retomada: null };
      if (fault) sessionModels.retomada2 = secondFrom === null ? null : ranOn(sessions.slice(secondFrom));
      modelDivergence = divergesFrom(opts.model, sessionModels);
      if (modelDivergence) {
        const phases = Object.entries(sessionModels).filter(([, f]) => f !== null).map(([phase, f]) => `${phase} ${f}`);
        console.error(`run-batch: warning: attempt ${k} model divergence: requested ${opts.model}, ${phases.join(', ')}`);
      }
    }
    if (failed || sessions.length === 0) {
      attempts.push({ n: k, ...published(), status: 'invalid', reason: failReason });
      privateAttempts.push({ n: k, sessions, ...extra() });
      writeFileSync(join(priv, 'attempts.json'), JSON.stringify({ attempts: privateAttempts }, null, 2) + '\n');
      continue;
    }
    privateAttempts.push({ n: k, sessions, ...extra() });
    writeFileSync(join(priv, 'attempts.json'), JSON.stringify({ attempts: privateAttempts }, null, 2) + '\n');
    let journal = null;
    let loop = null;
    let singleWave = null;
    let settled = null;
    if (scenario.seeded?.length > 0) { // seed-defect ids live in scenario.seedDefects, not here
      journal = readSessionJournals(opts.configDir, sessions);
      const rawEntries = journal.entries;
      if (h?.rounds === 'loop') journal = { ...journal, entries: loopEntries(h, journal.entries) };
      let v = h?.lenses ? { valid: true, reason: 'ok' } : h ? harnessValidity(h, variant, journal, scenario) : checkValidity(variant, journal, scenario);
      if (h?.lenses) {
        // E27 C3: the replay and the ordered reasons of lensValidity decide (no fixSha, no loopValidity of B)
        if (journal.formatError) v = INVALID_FORMAT;
        else {
          loop = await loopResult(h, rawEntries, h.loopFns, scenario);
          // the semente-ausente check reads the tree: settle the sandbox first (a release may leave the root elsewhere or the tree dirty)
          settled = settleSandbox(scenario.dir, scenario.seededCommit);
          v = await lensValidity(h, journal, scenario, loop, readScriptResult(opts.configDir, sessions));
        }
      } else if (h?.rounds === 'loop' && (v.valid || v.reason === 'formato-do-diario') && !journal.formatError) {
        // Review 1 and its retry both null is a loop infra failure, not a journal format error: the replay decides first.
        loop = await loopResult(h, rawEntries, h.loopFns, scenario);
        if (loop.infra) v = { valid: false, reason: 'laco-infra' };
        else if (v.valid && loop.divergent) v = { valid: false, reason: 'laco-divergente' };
        else if (v.valid && scenario.fixSha && (h.stage === 'task-review' || h.stage === 'final-review')) {
          const lv = await loopValidity(h, journal, scenario, loop, readScriptResult(opts.configDir, sessions));
          if (!lv.valid) v = lv;
        }
      }
      if (!v.valid) {
        attempts.push({ n: k, ...published(), status: 'invalid', reason: v.reason });
        if (v.reason === 'formato-do-diario') {
          const n = attempts.filter((a) => a.reason === 'formato-do-diario').length;
          console.error(`journal format: ${n} attempt(s) invalid`);
        }
        continue;
      }
      // B3: the single wave of the final stage, only in the atual arm and only from a valid attempt (it has fix1, so CR and CG were applied)
      if (loop && h.stage === 'final-review' && h.arm === 'atual' && scenario.fixSha) {
        const sw = await singleWaveReplay(h, rawEntries, h.loopFns, scenario);
        const outcome = sw.ok ? 'perdido' : 'indeterminado';
        const seeded = manifestEntries(variant).filter((e) => scenario.fixEntries.includes(e.id));
        singleWave = { ok: sw.ok, outcomes: seeded.map((e) => ({ id: e.id, class: e.class, detectedBy: e.detectedBy === 'code' ? 'codigo' : 'reviewer', outcome })) };
      }
    }
    const runsFile = join(priv, `attempts-${k}.json`);
    writeFileSync(runsFile, JSON.stringify({ attempts: [{ n: k, sessions }] }, null, 2) + '\n');
    const metricsDir = join(priv, 'metrics', String(k));
    const ex = await exec(
      process.execPath,
      [EXTRACTOR, '--root', join(opts.configDir, 'projects'), '--out', metricsDir, '--sessions', sessions.join(','), '--runs', runsFile],
      { cwd: here },
    );
    if (ex.code !== 0) {
      attempts.push({ n: k, ...published(), status: 'invalid', reason: 'extrator-falhou' });
      continue;
    }
    const run = JSON.parse(readFileSync(join(metricsDir, 'metrics.json'), 'utf8')).runs[0];
    if (!h) {
      const rv = releaseRunValidity(variant, run);
      if (!rv.valid) {
        attempts.push({ n: k, ...published(), status: 'invalid', reason: rv.reason });
        continue;
      }
      if (stop !== null) {
        // --ratify off: a resume that did not integrate E5 and left E5 decisions pending stopped for a decision. This comes before
        // the resume validity: the preflight stops before launching any agent when a contract decision is pending.
        if (ratifyOff && !e5Integrated(scenario.dir)) {
          pendingAfterResume = pending(scenario.dir, plugin.installPath);
          if (pendingAfterResume === null) {
            attempts.push({ n: k, ...published(), status: 'invalid', reason: 'pendencias-ilegiveis' });
            continue;
          }
          if (pendingAfterResume.length > 0) {
            attempts.push({ n: k, ...published(), status: 'invalid', reason: 'parou-por-decisao' });
            stoppedBy = 'parou-por-decisao';
            break;
          }
        }
        // D3 (E17): the resume session alone must have launched an agent; the whole-attempt total can come from the first session.
        if (sessions.length <= resumeFrom) {
          attempts.push({ n: k, ...published(), status: 'invalid', reason: resumeRunValidity(undefined).reason });
          continue;
        }
        if (fault && (secondFrom === null || sessions.length <= secondFrom)) {
          attempts.push({ n: k, ...published(), status: 'invalid', reason: 'retomada2-sem-agentes' });
          continue;
        }
        // metrics of one phase alone, or null when the extractor fails
        const phaseRun = async (name, ids) => {
          const file = join(priv, `attempts-${k}-${name}.json`);
          const outDir = join(metricsDir, name);
          writeFileSync(file, JSON.stringify({ attempts: [{ n: k, sessions: ids }] }, null, 2) + '\n');
          const rex = await exec(
            process.execPath,
            [EXTRACTOR, '--root', join(opts.configDir, 'projects'), '--out', outDir, '--sessions', ids.join(','), '--runs', file],
            { cwd: here },
          );
          return rex.code !== 0 ? null : JSON.parse(readFileSync(join(outDir, 'metrics.json'), 'utf8')).runs[0];
        };
        const resumeRun = await phaseRun('resume', sessions.slice(resumeFrom, secondFrom ?? sessions.length));
        const secondRun = fault && resumeRun !== null ? await phaseRun('resume2', sessions.slice(secondFrom)) : undefined;
        if (resumeRun === null || secondRun === null) {
          attempts.push({ n: k, ...published(), status: 'invalid', reason: 'extrator-falhou' });
          continue;
        }
        phases = phaseDurations(run, resumeRun, secondRun);
        const rrv = resumeRunValidity(resumeRun);
        if (!rrv.valid) {
          attempts.push({ n: k, ...published(), status: 'invalid', reason: rrv.reason });
          continue;
        }
        if (fault) {
          if (!resumeRunValidity(secondRun).valid) {
            attempts.push({ n: k, ...published(), status: 'invalid', reason: 'retomada2-sem-agentes' });
            continue;
          }
          reuse = reuseOf(secondRun, readSessionJournals(opts.configDir, sessions.slice(secondFrom)));
          if (!e5Integrated(scenario.dir)) {
            attempts.push({ n: k, ...published(), status: 'invalid', reason: 'fase-3-nao-integrou' });
            continue;
          }
        }
      }
    }
    validRuns.push(run);
    let outcomes = [];
    let reachable = false;
    let authorCommitted = null;
    if (journal) {
      if (h?.arm === 'perguntas') authorCommitted = commitAuthorEdit(scenario);
      // The sentinels read the tip of feat/E5 in the working tree. The stage is read first: settling may recreate the branch.
      const stage = !h ? stageResult(variant, journal.entries, scenario.dir, scenario.seededCommit) : null;
      reachable = settled ?? settleSandbox(scenario.dir, scenario.seededCommit);
      // Loop: the stage at the end is the loop's own verdict (approved when it ended ok).
      const stageOf = !h ? () => stage : loop ? () => (loop.ok ? 'approved' : 'stopped') : (presents) => harnessStage(h, journal.entries, presents);
      outcomes = await attemptOutcomes(variant, scenario, journal, stageOf, reachable);
    }
    const cliCostUsd = sumCliCost(cliCosts);
    const attempt = { n: k, ...published(), status: 'valid', counters: { ...toAttemptCounters(run), session: { cliCostUsd } }, outcomes, rolesByLabel: rolesByLabel(run, cliCostUsd), piece3: piece3Of(run) };
    // T5 (#23): the cost of the attempt that the caps read (costUsd); counters.cost stays the cost of the roles only
    attempt.costUsd = attemptCostUsd(attempt);
    if (h && journal) attempt.review = h.arm === 'perguntas' ? questionCount(journal.entries, `${firstLabel(h)}1`) : reviewCounts(journal.entries, `${firstLabel(h)}1`);
    if (authorCommitted !== null) attempt.authorCommitted = authorCommitted;
    if (h?.lenses && journal && loop) {
      // E27 C3: a compact loop record, the counters of the attempt and what armTotals reads (artifact, start time, cost)
      const { lens: _lens, ...compactLoop } = loop;
      // loop.loops comes from loopResult without `accepted`: keep each loop's accepted list from the replay (failRiscoAceito, report)
      attempt.loop = { ...compactLoop, loops: compactLoop.loops.map((l, i) => ({ ...l, accepted: loop.lens.loops[i]?.accepted ?? [] })) };
      Object.assign(attempt, lensAttemptStats(h, loop, outcomes, manifestEntries(variant)), { artifact: artifactOf(variant).artifact, startedAt: now().toISOString() });
    } else if (h && journal && loop) {
      attempt.loop = loop;
      attempt.afterFirstFix = await afterFirstFix(h, variant, scenario, journal, outcomes, reachable);
      if (scenario.fixSha) {
        Object.assign(attempt, mentionStats(journal.entries, h.st.label, scenario.fixEntries));
        h.harness.seededFix ??= { sha: scenario.fixSha, ids: scenario.fixEntries };
        if (h.stage === 'final-review') attempt.verify = verifyStats(journal.entries, scenario.fixEntries, h.loopFns);
        if (singleWave) attempt.singleWave = singleWave;
      }
    }
    if (h && journal && artifactOf(variant)?.set === 'e5-native' && h.st.artifact) {
      attempt.toolCheck = toolCheck(h, scenario, plugin.installPath, reachable);
      if (h.st.artifact === 'spec') attempt.humanInputs = { blockingSeeded: blockingHumanInputs(scenario, scenario.seededCommit), blockingAtEnd: reachable ? blockingHumanInputs(scenario, 'feat/E5') : null };
    }
    if (!h && (variant === 'completo' || variant === 'parada-retomada')) attempt.integrated = e5Integrated(scenario.dir);
    if (PANEL_VARIANTS.includes(variant)) attempt.panel = readPanel(scenario.dir, plugin.installPath, { deliverable: EXPECTED_PANEL[variant].deliverable });
    attempts.push(attempt);
  }

  if (!stoppedBy && fixLoop) stoppedBy = batchStopReason(attempts, { lenses: h.lenses === true });
  const status = (s) => attempts.filter((a) => a.status === s).length;
  const invalidReasons = {};
  for (const a of attempts) if (a.status === 'invalid') invalidReasons[a.reason] = (invalidReasons[a.reason] ?? 0) + 1;
  const costs = attempts.filter((a) => a.status === 'valid' && a.counters.cost !== null).map((a) => a.counters.cost);
  // T5 (#23): cost.total sums costUsd (the CLI cost of each valid attempt); null without a valid attempt. counters.cost (the roles) is not changed.
  const totalCosts = attempts.filter((a) => a.status === 'valid' && typeof a.costUsd === 'number').map((a) => a.costUsd);
  const sessionCosts = attempts.filter((a) => a.status === 'valid' && a.counters.session.cliCostUsd !== null).map((a) => a.counters.session.cliCostUsd);
  const models = FAMILIES.filter((f) => validRuns.some((r) => r.total.calls[f] > 0));
  const { installPath: _installPath, ...publicPlugin } = plugin;
  const aggregate = {
    variant,
    ...(opts.fault ? { fault: opts.fault, maxBudgetUsd: Object.fromEntries(FAULT_PHASES.map((phase, i) => [phase, Number(budgets[i])])) } : {}),
    requested: runs,
    valid: status('valid'),
    invalid: status('invalid'),
    denied: status('denied'),
    invalidReasons,
    plugin: publicPlugin,
    superpowers,
    ...(seeded ? { seedSource } : {}),
    cli,
    models,
    requestedModel: opts.model,
    modelDivergence: attempts.filter((a) => a.modelDivergence).map((a) => a.n),
    pricesDate: pricesDate(),
    permissionMode: opts.permissionMode,
    withClaudeMd: opts.withClaudeMd === true,
    instructionsContexts: attempts.reduce((t, a) => t + (a.instructions?.withInstructions ?? 0), 0),
    ...(opts.seedDefect !== undefined ? { seedDefect: opts.seedDefect } : {}),
    attempts,
    roles: sumRoles(validRuns),
    rolesByLabel: sumRolesByLabel(attempts.filter((a) => a.status === 'valid').map((a) => a.rolesByLabel)),
    ...(h ? { harness: h.harness } : {}),
    // counters.cost (median, min, max) is the cost of the roles only: baseline.mjs and checkpoint.mjs read it. The caps use costUsd.
    cost: {
      total: totalCosts.length ? totalCosts.reduce((t, c) => t + c, 0) : null,
      ...(costs.length ? { median: median(costs), min: Math.min(...costs), max: Math.max(...costs) } : { median: null, min: null, max: null }),
      session: sessionCosts.length ? { median: median(sessionCosts), min: Math.min(...sessionCosts), max: Math.max(...sessionCosts) } : { median: null, min: null, max: null },
    },
    ...totalOutcomes(attempts),
    ...(attempts.some((a) => a.status === 'valid' && a.toolCheck) ? nativeCounts(attempts) : {}),
    ...(h?.rounds === 'loop' ? loopAggregate(attempts, { seededFix: /^correcao-semeada-/.test(variant), singleWaveArm: h.stage === 'final-review' && h.arm === 'atual', lenses: h.lenses === true, kinds: h.kinds ?? [] }) : {}),
    ...(stoppedBy ? { stoppedBy } : {}),
  };
  writeFileSync(join(dir, 'aggregate.json'), JSON.stringify(aggregate, null, 2) + '\n');
  try {
    writeSums(dir);
  } catch (e) {
    console.error(`run-batch: warning: SHA256SUMS not written: ${e.message}`);
  }
  return { dir, aggregate, exitCode: status('denied') + status('invalid') > 0 ? 1 : 0 };
}

const USAGE =
  `usage: node tools/measure/run-batch.mjs --variant <v> --runs <n> --work <dir> --out <dir> --config-dir <dir> --permission-mode <modo> --model <m> [--allow <regra>]... [--add-dir <dir>]... [--max-budget-usd <x>] [--stage <spec-review|plan-review|task-review|final-review> [--arm <nome|atual|restrita|unica|adversarial>] [--arms-dir <dir>] [--review-model <haiku|sonnet|opus>: required with task-review] [--rounds loop|single]] [--plugin-dir <dir>] [--from-run <pasta>] [--ratify between|off] [--coordinator-fixture native|legacy] [--target-branch <branch> (parada-retomada only)] [--fault merge-after-review (parada-retomada only)] [--with-claude-md] [--seed-defect <${SEED_DEFECTS.join('|')}>] [--stop-on-denial] (with --fault, --max-budget-usd takes three values, one per session: <parada>,<retomada>,<retomada2>)`;

function requireTargetVariant({ targetBranch, variant }) {
  if (targetBranch === '') throw new UsageError('--target-branch needs a branch name (got an empty value)');
  if (targetBranch !== undefined && variant !== 'parada-retomada') throw new UsageError(`--target-branch only applies to parada-retomada (got "${variant}")`);
}

// E131: the three sessions of a faulted run, each with its own --max-budget-usd.
const FAULT_PHASES = ['parada', 'retomada', 'retomada2'];
function faultBudgets(text) {
  const values = typeof text === 'string' ? text.split(',') : [];
  if (values.length !== FAULT_PHASES.length || !values.every((v) => /^\d+(\.\d{1,2})?$/.test(v) && Number(v) > 0)) {
    throw new UsageError(`--max-budget-usd with --fault takes three values above 0, comma separated, one per session (e.g. 2.00,3.00,2.00; got "${text ?? ''}")`);
  }
  return values;
}

// E131: the validity of a faulted run is measured on release/sandbox, so no other target is accepted with it.
function requireFault({ fault, variant, targetBranch, maxBudgetUsd }) {
  if (fault === undefined) return;
  if (fault !== MERGE_FAULT) throw new UsageError(`--fault must be ${MERGE_FAULT} (got "${fault}")`);
  if (variant !== 'parada-retomada') throw new UsageError(`--fault only applies to parada-retomada (got "${variant}")`);
  if (targetBranch !== undefined && targetBranch !== 'release/sandbox') throw new UsageError(`--fault is measured on release/sandbox: --target-branch cannot be "${targetBranch}"`);
  faultBudgets(maxBudgetUsd);
}

function requireSeedDefect({ seedDefect }) {
  if (seedDefect === undefined) return;
  if (!SEED_DEFECTS.includes(seedDefect)) throw new UsageError(`--seed-defect must be one of ${SEED_DEFECTS.join(', ')} (got "${seedDefect}")`);
}

export function parseCli(argv) {
  const o = { allow: [], addDir: [] };
  const names = {
    '--variant': 'variant', '--runs': 'runs', '--work': 'work', '--out': 'out', '--config-dir': 'configDir',
    '--permission-mode': 'permissionMode', '--allow': 'allow', '--add-dir': 'addDir', '--model': 'model',
    '--max-budget-usd': 'maxBudgetUsd', '--stage': 'stage', '--arm': 'arm', '--arms-dir': 'armsDir', '--from-run': 'fromRun',
    '--review-model': 'reviewModel', '--plugin-dir': 'pluginDir', '--rounds': 'rounds',
    '--ratify': 'ratify', '--coordinator-fixture': 'coordinatorFixture', '--target-branch': 'targetBranch', '--fault': 'fault',
    '--seed-defect': 'seedDefect',
  };
  for (let i = 0; i < argv.length; i += 2) {
    if (argv[i] === '--stop-on-denial') {
      o.stopOnDenial = true;
      i -= 1;
      continue;
    }
    if (argv[i] === '--with-claude-md') {
      o.withClaudeMd = true;
      i -= 1;
      continue;
    }
    const key = names[argv[i]];
    if (!key || argv[i + 1] === undefined) return null;
    if (key === 'allow' || key === 'addDir') o[key].push(argv[i + 1]);
    else o[key] = argv[i + 1];
  }
  const runs = Number(o.runs);
  if (!o.variant || !o.work || !o.out || !o.configDir || !o.permissionMode || !Number.isInteger(runs) || runs < 1) return null;
  requireModel(o);
  requireTargetVariant(o);
  requireFault(o);
  requireSeedDefect(o);
  o.ratify ??= 'between';
  o.coordinatorFixture ??= 'native';
  if (o.ratify !== 'between' && o.ratify !== 'off') throw new UsageError(`--ratify must be between or off (got "${o.ratify}")`);
  if (o.coordinatorFixture !== 'native' && o.coordinatorFixture !== 'legacy') throw new UsageError(`--coordinator-fixture must be native or legacy (got "${o.coordinatorFixture}")`);
  return { ...o, runs };
}

function insideRepo(target) {
  const root = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: here, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const fold = (p) => (process.platform === 'win32' ? p.toLowerCase() : p);
  const rel = relative(fold(resolve(root)), fold(resolve(target)));
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let o;
  try {
    o = parseCli(process.argv.slice(2));
  } catch (e) {
    if (!(e instanceof UsageError)) throw e;
    console.error(e.message);
    process.exit(2);
  }
  if (!o) {
    console.error(USAGE);
    process.exit(2);
  }
  if (insideRepo(o.work)) {
    console.error(`run-batch: --work is inside the repository: ${resolve(o.work)}`);
    process.exit(2);
  }
  try {
    const r = await runBatch(o, {});
    console.log(JSON.stringify({ dir: r.dir, valid: r.aggregate.valid, invalid: r.aggregate.invalid, denied: r.aggregate.denied }));
    process.exitCode = r.exitCode;
  } catch (e) {
    console.error(e.message);
    process.exitCode = e instanceof UsageError ? 2 : 1;
  }
}
