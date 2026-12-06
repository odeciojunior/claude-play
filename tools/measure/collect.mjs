#!/usr/bin/env node
// Deterministic cost and time collector over Claude Code transcripts. Repo-only tool (not shipped).
// Usage: node tools/measure/collect.mjs --root <dir> --out <dir> [--runs <attempts.json>] [--prices <prices.json>]
//          [--against <metrics.json>]
// Writes <out>/collect.json (schema collect/1). --out inside the repository must be under tools/measure/out/.
// --against compares the totals with a metrics.json of session-metrics.mjs over the same root and runs, and
// prints { maxRelDiff, ok, rows } on stdout; ok means every |a - b| / |b| is at most 0.01 (a zero or missing
// reference against a different value is a full difference), at least one run and no run without tokens.
// Exit codes: 0 written (and ok with --against), 1 --against not ok, 2 usage error (including an unreadable
// --runs, --prices or --against file, an empty --root or a manifest session not found).
//
// runs[]: with --runs, one item per attempts[] entry ({ n, sessions, version? }), named attempt-<n>;
// without it, one per session, named run-<n> in listing order. Only the number of sessions is reported.
//   version     manifest version (x.y.z only), else the first plugin semver in the main session lines, else null
//   durationMs  sum over sessions of last minus first timestamp (session and its agents)
//   totals      agents: { requests, tokens, cost }; main (orchestrator, without sidechain lines):
//               the same plus avgContext and pauses
//   roles, labels  { role, agents, requests, tokens, cost, durationMs, firstRequest, pauses, findings };
//               durationMs sums the span of each agent; firstRequest holds means over the agents' first request
//   deliveries  by E<n> prefix of the agent label ("-" without one): { spawns, cost, durationMs }
// pauses: { count, lossUsd }, gaps between consecutive requests of one context above the cache TTL (300 s,
//   or 3600 s after a request that wrote only the 1 h cache) followed by a cache write; the loss is its price.
// findings: { critical, important, minor, other } of the structured returns, null when there is none.
// unpriced: model families without a price.
// No transcript text, path, folder name or session id is written: free labels and agent types are hashed.
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join, resolve, relative, isAbsolute, dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  readJsonl, requestsOf, spanOf, findingsOf, pluginVersionOf, listSessions, listAgents,
} from '../../plugins/productivity-tools/skills/roadmap-release/scripts/transcript-reader.mjs';
import { classifyRole, normalizeLabel, family, costOf, loadPrices } from './session-metrics.mjs';

const SEMVER = /^\d+\.\d+\.\d+$/;
const PLAIN_LABEL = /^[a-z0-9:_-]{1,40}$/;
const KNOWN_TYPES = /^(general|general-purpose|Explore|Plan|claude|fork|workflow-subagent|productivity-tools:[a-z-]+)$/;
// Words of the plugin's workflow labels (ROLE_RULES of session-metrics.mjs, roadmap-release.js, coordinator.js),
// each with optional trailing digits; indexes t<n>, e<n>, r<n>, g<n> and bare numbers.
const LABEL_WORDS = new Set([
  'discovery', 'slice', 'preflight', 'early', 'preparar', 'setup', 'spec', 'plan', 'load', 'review', 'fix', 'status',
  'part', 'read', 'progress', 'resume', 'log', 'report', 'impl', 'exec', 'quality', 'final', 'verify', 'revisao',
  'sync', 'test', 'integrity', 'gates', 'evidence', 'suite', 'merge', 'pre', 'effect', 'effects', 'locate', 'reuse',
  'risks', 'probe', 'cleanup', 'docs', 'measure', 'guarda', 'conferir', 'commit', 'git', 'truth', 'retry', 'reread',
  'launching', 'completed', 'awaiting', 'person', 'clear', 'prune', 'workflow', 'recheck', 'removed',
]);
const knownSegment = (s) => /^[tegr]?\d+$/.test(s) || LABEL_WORDS.has(s.replace(/\d+$/, ''));
const plainLabel = (l) => PLAIN_LABEL.test(l) && l.split(/[:_-]/).every(knownSegment);
const TTL_5M = 300_000;
const TTL_1H = 3_600_000;

const hashed = (text) => `free:${createHash('sha256').update(text).digest('hex').slice(0, 8)}`;

// Role and label of an agent, with every piece of free text replaced by its hash.
function namesOf({ meta, workflow }) {
  const role = classifyRole(meta.description, { workflow, agentType: meta.agentType });
  const normalized = normalizeLabel(meta.description);
  const ruled = !/^(other|agent):/.test(role);
  const label = normalized === '' || (ruled && plainLabel(normalized)) ? normalized : hashed(normalized);
  if (ruled) return { role, label };
  if (role.startsWith('other:')) return { role: `other:${label}`, label };
  const type = role.slice('agent:'.length);
  return { role: KNOWN_TYPES.test(type) ? role : `agent:${hashed(type)}`, label };
}

const deliveryOf = (description) => {
  const m = /^e(\d+)\b/i.exec(description ?? '');
  return m ? `E${m[1]}` : '-';
};

const emptyTokens = () => ({ input: 0, cacheWrite5m: 0, cacheWrite1h: 0, cacheRead: 0, output: 0 });
const contextOf = (t) => t.input + t.cacheWrite5m + t.cacheWrite1h + t.cacheRead;
const writeOf = (t) => t.cacheWrite5m + t.cacheWrite1h;

// null means "not measured": it never turns into zero by being added.
const plus = (a, b) => (b === null ? a : (a ?? 0) + b);

function addTokens(into, tokens) {
  for (const k of Object.keys(into)) into[k] += tokens[k];
}

const newPauses = () => ({ count: 0, priced: 0, lossUsd: 0 });

function addPauses(into, from) {
  for (const k of Object.keys(into)) into[k] += from[k];
}

const pausesOut = ({ count, priced, lossUsd }) => ({ count, lossUsd: count > 0 && priced === 0 ? null : lossUsd });

// Counters of one context (an agent, or a main session): requests, tokens, cost and pauses above the TTL.
function measure(requests, prices, unpriced) {
  const acc = { requests: requests.length, tokens: emptyTokens(), cost: null, context: 0, pauses: newPauses() };
  requests.forEach((r, i) => {
    const fam = family(r.model);
    const cost = costOf(r.tokens, fam, prices);
    if (cost === null) unpriced.add(fam);
    acc.cost = plus(acc.cost, cost);
    addTokens(acc.tokens, r.tokens);
    acc.context += contextOf(r.tokens);
    const prev = requests[i - 1];
    if (!prev || prev.t === null || r.t === null || writeOf(r.tokens) === 0) return;
    const ttl = prev.tokens.cacheWrite1h > 0 && prev.tokens.cacheWrite5m === 0 ? TTL_1H : TTL_5M;
    if (r.t - prev.t <= ttl) return;
    const loss = costOf({ ...emptyTokens(), cacheWrite5m: r.tokens.cacheWrite5m, cacheWrite1h: r.tokens.cacheWrite1h }, fam, prices);
    acc.pauses.count += 1;
    if (loss !== null) {
      acc.pauses.priced += 1;
      acc.pauses.lossUsd += loss;
    }
  });
  return acc;
}

const newTotal = () => ({ requests: 0, tokens: emptyTokens(), cost: null });

function addTotal(into, m) {
  into.requests += m.requests;
  addTokens(into.tokens, m.tokens);
  into.cost = plus(into.cost, m.cost);
}

const newGroup = (role) => ({
  role, agents: 0, ...newTotal(), durationMs: null,
  first: { agents: 0, context: 0, cacheRead: 0, cacheWrite: 0 }, pauses: newPauses(), findings: null,
});

function addAgent(group, agent) {
  group.agents += 1;
  addTotal(group, agent);
  group.durationMs = plus(group.durationMs, agent.durationMs);
  if (agent.first) {
    group.first.agents += 1;
    group.first.context += contextOf(agent.first);
    group.first.cacheRead += agent.first.cacheRead;
    group.first.cacheWrite += writeOf(agent.first);
  }
  addPauses(group.pauses, agent.pauses);
  if (agent.findings) {
    group.findings ??= { critical: 0, important: 0, minor: 0, other: 0 };
    addTokens(group.findings, agent.findings);
  }
}

function groupOut({ role, agents, requests, tokens, cost, durationMs, first, pauses, findings }) {
  const mean = (n) => n / first.agents;
  const firstRequest = first.agents
    ? { context: mean(first.context), cacheRead: mean(first.cacheRead), cacheWrite: mean(first.cacheWrite) }
    : null;
  return { role, agents, requests, tokens, cost, durationMs, firstRequest, pauses: pausesOut(pauses), findings };
}

const groupsOut = (map) => Object.fromEntries([...map].map(([key, g]) => [key, groupOut(g)]));

function collectRun({ run, sessions, version }, bySid, prices, unpriced) {
  const main = { ...newTotal(), context: 0, pauses: newPauses() };
  const agentsTotal = newTotal();
  const roles = new Map();
  const labels = new Map();
  const deliveries = new Map();
  let found = typeof version === 'string' && SEMVER.test(version) ? version : null;
  let durationMs = null;
  const groupIn = (map, key, role) => map.get(key) ?? map.set(key, newGroup(role)).get(key);

  for (const sid of sessions) {
    const session = bySid.get(sid);
    if (!session) continue;
    const lines = readJsonl(session.file);
    const own = lines.filter((o) => !o?.isSidechain);
    found ??= pluginVersionOf(own);
    const m = measure(requestsOf(own), prices, unpriced);
    addTotal(main, m);
    main.context += m.context;
    addPauses(main.pauses, m.pauses);
    let span = spanOf(lines);

    for (const agent of listAgents(session.dir)) {
      const agentLines = readJsonl(agent.file);
      const agentSpan = spanOf(agentLines);
      if (agentSpan) {
        span = span ? { min: Math.min(span.min, agentSpan.min), max: Math.max(span.max, agentSpan.max) } : agentSpan;
      }
      const requests = requestsOf(agentLines);
      const measured = {
        ...measure(requests, prices, unpriced),
        durationMs: agentSpan ? agentSpan.max - agentSpan.min : null,
        first: requests[0]?.tokens ?? null,
        findings: findingsOf(agentLines),
      };
      const { role, label } = namesOf(agent);
      addTotal(agentsTotal, measured);
      addAgent(groupIn(roles, role, role), measured);
      const labelGroup = groupIn(labels, label, role);
      if (labelGroup.role !== role) labelGroup.role = 'mixed';
      addAgent(labelGroup, measured);
      const id = deliveryOf(agent.meta.description);
      const delivery = deliveries.get(id) ?? deliveries.set(id, { spawns: 0, cost: null, durationMs: null }).get(id);
      delivery.spawns += 1;
      delivery.cost = plus(delivery.cost, measured.cost);
      delivery.durationMs = plus(delivery.durationMs, measured.durationMs);
    }
    if (span) durationMs = plus(durationMs, span.max - span.min);
  }

  return {
    run,
    sessions: sessions.length,
    version: found,
    durationMs,
    totals: {
      agents: agentsTotal,
      main: {
        requests: main.requests,
        tokens: main.tokens,
        cost: main.cost,
        avgContext: main.requests ? main.context / main.requests : null,
        pauses: pausesOut(main.pauses),
      },
    },
    roles: groupsOut(roles),
    labels: groupsOut(labels),
    deliveries: Object.fromEntries(deliveries),
  };
}

// `runs` (optional): [{ run, sessions: [sid], version? }]. Without it, each session is a run.
export function collect({ root, runs, prices }) {
  const all = listSessions(root);
  const bySid = new Map(all.map((s) => [s.sid, s]));
  const plan = runs ?? all.map((s, i) => ({ run: `run-${i + 1}`, sessions: [s.sid] }));
  const unpriced = new Set();
  const result = plan.map((r) => collectRun(r, bySid, prices, unpriced));
  return { schema: 'collect/1', runs: result, unpriced: [...unpriced] };
}

const FIELDS = [...Object.keys(emptyTokens()), 'cost'];
const MAX_REL_DIFF = 0.01;

// |a - b| / |b|, the card's 1%. Equal values (null included) differ by 0; a missing, non-finite or zero
// reference against a different value counts as a full difference.
function relDiffOf(a, b) {
  if (a === b) return 0;
  if (!Number.isFinite(a) || !Number.isFinite(b) || b === 0) return 1;
  return Math.abs(a - b) / Math.abs(b);
}

const noTokens = (t) => Object.keys(emptyTokens()).every((k) => !(t[k] > 0));

// Compares collect/1 totals with a metrics.json of session-metrics.mjs, runs matched by position:
// totals.agents against total and totals.main against main. rows carry no run name or session id.
export function compareTotals(collected, metrics) {
  const rows = [];
  const count = Math.min(collected.runs.length, metrics.runs.length);
  let maxRelDiff = count > 0 && collected.runs.length === metrics.runs.length ? 0 : 1;
  for (let run = 0; run < count; run++) {
    const { totals } = collected.runs[run];
    const { total, main: orchestrator } = metrics.runs[run];
    // A run without a single token on either side measured nothing: it cannot confirm the totals.
    if ([totals.agents, totals.main, total, orchestrator].every((side) => noTokens(side.tokens))) {
      maxRelDiff = Math.max(maxRelDiff, 1);
    }
    for (const [scope, theirs] of [['agents', 'total'], ['main', 'main']]) {
      const ours = collected.runs[run].totals[scope];
      const reference = metrics.runs[run][theirs];
      for (const field of FIELDS) {
        const a = field === 'cost' ? ours.cost : ours.tokens[field];
        const b = field === 'cost' ? reference.cost : reference.tokens[field];
        const relDiff = relDiffOf(a, b);
        maxRelDiff = Math.max(maxRelDiff, relDiff);
        rows.push({ run, scope, field, collected: a, metrics: b, relDiff });
      }
    }
  }
  return { maxRelDiff, ok: maxRelDiff <= MAX_REL_DIFF, rows };
}

const USAGE =
  'usage: node tools/measure/collect.mjs --root <dir> --out <dir> [--runs <attempts.json>] [--prices <prices.json>] [--against <metrics.json>]';
const FLAGS = ['--root', '--out', '--runs', '--prices', '--against'];

function parseArgs(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i += 2) {
    const k = argv[i];
    if (!FLAGS.includes(k) || argv[i + 1] === undefined) return null;
    opts[k.slice(2)] = argv[i + 1];
  }
  return opts;
}

// Repository root from the script location; null outside a git checkout.
function repoRootOf() {
  try {
    return execFileSync('git', ['rev-parse', '--show-toplevel'], {
      cwd: dirname(fileURLToPath(import.meta.url)),
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return null;
  }
}

const fold = (p) => (process.platform === 'win32' ? p.toLowerCase() : p);
const isInside = (base, target) => {
  const rel = relative(fold(resolve(base)), fold(resolve(target)));
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
};

// --out inside the repository is accepted only under tools/measure/out/.
function outAllowed(out) {
  const repo = repoRootOf();
  if (!repo || !isInside(repo, out)) return true;
  return isInside(join(repo, 'tools', 'measure', 'out'), out);
}

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));

function readMetrics(file) {
  const metrics = readJson(file);
  if (!metrics.runs.every((r) => r.total.tokens && r.main.tokens)) throw new Error('not a metrics.json');
  return metrics;
}

// Inputs named on the command line; null when one of them cannot be read.
function readInputs(opts) {
  try {
    return {
      against: opts.against ? readMetrics(opts.against) : undefined,
      prices: loadPrices(opts.prices ?? join(dirname(fileURLToPath(import.meta.url)), 'prices.json')),
      runs: opts.runs
        ? readJson(opts.runs).attempts.map((a) => {
          if (!Array.isArray(a.sessions) || !a.sessions.every((s) => typeof s === 'string')) throw new Error('bad manifest');
          return { run: `attempt-${a.n}`, sessions: a.sessions, version: a.version };
        })
        : undefined,
    };
  } catch {
    return null;
  }
}

export async function main(argv) {
  const opts = parseArgs(argv);
  if (!opts || !opts.root || !opts.out) {
    console.error(USAGE);
    return 2;
  }
  if (!outAllowed(opts.out)) {
    console.error('collect: --out inside the repository must be under tools/measure/out/');
    return 2;
  }
  const inputs = readInputs(opts);
  if (!inputs) {
    console.error('collect: unreadable --runs, --prices or --against file');
    return 2;
  }
  const { against, ...given } = inputs;
  const known = new Set(listSessions(opts.root).map((s) => s.sid));
  const missing = (given.runs ? given.runs.flatMap((r) => r.sessions) : []).filter((sid) => !known.has(sid)).length;
  if (known.size === 0 || missing > 0) {
    console.error(known.size === 0 ? 'collect: no session found under --root' : `collect: ${missing} manifest session(s) not found under --root`);
    return 2;
  }
  const result = collect({ root: opts.root, ...given });
  mkdirSync(opts.out, { recursive: true });
  writeFileSync(join(opts.out, 'collect.json'), JSON.stringify(result, null, 2) + '\n');
  if (!against) return 0;
  const comparison = compareTotals(result, against);
  console.log(JSON.stringify(comparison, null, 2));
  return comparison.ok ? 0 : 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
