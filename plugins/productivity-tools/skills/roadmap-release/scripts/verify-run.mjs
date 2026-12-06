#!/usr/bin/env node
// verify-run.mjs -- deterministic carrier and post-run check of the roadmap-release workflow.
//
//   node verify-run.mjs group <payload>   runs the record commands in order and commits them
//   node verify-run.mjs check <payload>   measures the git truth and lists what the run claimed against it
//   node verify-run.mjs procs <payload>   lists and ends the processes of a deliverable (worktree path in the command line, or a listener in its port range that descends from such a process)
//   node verify-run.mjs explain [--root <dir>] [--cwd <dir>] [--session <sid>] [--run <wf_id>]   summarizes a stopped run (read-only, plain arguments, no payload)
//
// <payload> is encodeURIComponent(JSON) (plus !'()* as %XX) in ONE argument. It carries `nonce` and `digest`,
// where digest = fnv1a(JSON.stringify(canon(payload without digest))) of lib/plan-digest.mjs, computed by the workflow.
// A payload whose digest does not match exits 2 and runs nothing. The output carries the same kind of digest,
// computed over the whole output without the digest field (tool and mode included).
//
//   group payload: { nonce, digest, cwd, steps: [text], finally: { commit: { add: [paths], message: [m1, m2] } } | null }
//     -> { tool: 'verify-run', mode: 'group', nonce, steps: [{ n, exit, out }], stopped: { n, exit } | null, commit, head, digest }
//   read payload: { nonce, digest, cwd, cli, folder, deliverable, piece?, slice? }  (read-only: the CLI status --deliverable, brief and pending-decisions, git rev-parse HEAD, git status --porcelain)
//     -> { tool: 'verify-run', mode: 'read', nonce, exits, status, brief, pendingDecisions, head, porcelain, clean, digest }  (under 8000 characters: a final budget in buildRead guarantees it)
//     -> with slice k (integer >= 0): the k-th envelope of sliceEnvelopes({ tool, mode, nonce }, JSON.stringify(canon(buildRead output))): { tool, mode, nonce, enc: "xor-base64", slice, slices, total: { sha256, bytes }, text, digest } (text is the base64 of a cut of the UTF-8 bytes XOR a keystream of sha256(nonce:slice:counter), obfuscation not secrecy; total covers the decoded text), up to SLICE_BYTES; nonce and mode live only in the envelope, so total.sha256 is the same across slices and across nonces; joinSlices of lib/plan-digest.mjs rebuilds the text. A slice out of range is refused with the slice count (exit 2).
//   check payload: { nonce, digest, repo, intwt, wtRoot, target, lastGood, order, claims: [{ id, commit }],
//                    reported: [{ id, merged, broken, planOnly, failKind? }], integBroken, slug?, prefix? }
//     -> { tool: 'verify-run', mode: 'check', nonce, ok, divergences, truth, digest }
//     with slug, truth.reviewsMissing = [{ id, path, ref }]: docs/plans/<slug>-<id>/reviews.md absent on the target (merged) or on the existing branch prefix + id (unmerged: only with a failKind other than 'humano')
//   procs payload: { nonce, digest, wt, ports: [lo, hi] }  (ends every process whose command line holds the worktree path followed by a boundary, and every process that listens on a port in lo..hi when it or an ancestor holds that path (a listener without that proof goes to unchecked, not ended; a port match carries no cmd; on Windows it is ended with its children (taskkill /T) only when a path match is its ancestor, never beyond that tree; on Linux every match gets SIGTERM alone); never itself or its ancestors; no marker: ending is idempotent)
//     -> { tool: 'verify-run', mode: 'procs', nonce, matched: [{ pid, why, cmd? }], ended: [pid] (port matches are ended first, then the path trees), failed: [{ pid, error }], unchecked: [text], digest }  (a listing that could not run goes to unchecked; a pid already gone, taskkill exit 128 or ESRCH, counts as ended; the exit code stays 0)
//
//   explain: --root is the transcript folder (default $CLAUDE_CONFIG_DIR/projects, else ~/.claude/projects); the project folder is
//     resolve(--cwd, default the current directory) with every character outside [A-Za-z0-9] as "-". Without --session: the newest
//     session of that folder with a Workflow run or a subagent (with --run, the one holding it); --session is looked up in every folder
//     of --root. Without --run: the latest launched run.
//     -> { tool: 'verify-run', mode: 'explain', run: { sid, id, workflow, launchedAt, endedAt, minutes, agents }, phase: { phase, label },
//          cause: { kind: 'result', status, failKinds: [{ id, failKind }], actions: [{ kind, deliverable }], error, truncated? } | { kind: 'ended' | 'no-end', status },
//          open: [label], longest: [{ label, agentType, minutes, requests }], timeouts: [{ agent, description, timeoutMs, afterMs }], digest }
//     truncated: true marks a result the harness cut: the cause comes from the values that are whole in the kept part.
//     Every text from a transcript loses --cwd, its basename, the project folder name, the home folder and absolute paths (<redacted>),
//     also after -X, $HOME or %USERPROFILE%: from where a path or a literal with a tail starts, everything up to the last separator
//     before the next quote or newline goes (brackets, commas and spaces included). It is cut at 120 characters (error at 300).
//     At most 5 longest, 20 timeouts, 10 open, 10 failKinds, 10 actions; while the line
//     would reach 8000 characters, items leave the end of timeouts, then actions, failKinds and open.
//     A session without a Workflow launch (Agent mode) is summarized from its direct subagents: run { sid, id: null, workflow: 'agent-mode' }
//     with the dates of their spans, phase { phase: null, label: description of the latest one }, cause { kind: 'agent-mode', status: null },
//     open empty. --run in such a session, or a session with neither a Workflow run nor a direct subagent, is refused.
//     Exit 0 with the summary; exit 2 with { tool, mode, error } (fixed texts, no paths) on a bad argument or nothing found.
//
// The group is idempotent by nonce (DEC-714): before any step a marker <git dir>/verify-run/<fnv1a(nonce)>.json is created with flag wx
// ({ nonce, digest }); at the end it receives the signed stdout ({ nonce, digest, output }). The same nonce and digest with output prints that output
// byte-identical and runs nothing; a marker without output or with another digest is refused. Markers older than 7 days are pruned at start.
//
// Exit codes: 0 the command ran (a failing step is reported in the output, not in the exit code), 2 refused payload or explain arguments.

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readdirSync, statSync, realpathSync, mkdirSync, writeFileSync, readFileSync, unlinkSync, renameSync } from 'node:fs';
import { join, resolve, relative, isAbsolute, basename, dirname } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { canon, fnv1a, sliceEnvelopes } from '../../../lib/plan-digest.mjs';
import { readJsonl, listSessions, listAgents, spanOf, requestsOf, workflowRunsOf, journalOf, timeoutsOf } from './transcript-reader.mjs';

const TOOL = 'verify-run';
const OUT_CHARS = 2000;
const META = new Set(['|', '&', ';', '<', '>', '(', ')', '$', '`']);

export const signDigest = (obj) => fnv1a(JSON.stringify(canon(obj)));

// What the agents claimed against git itself. slim = [{ id, merged, broken }], claims = [{ id, commit }].
export function truthDivergences(truth, slim, claims, target, lastGood, integBroken) {
  if (!truth) return ['the git truth agent returned nothing: verify the target branch by hand'];
  const out = [];
  if (truth.clean === false && !integBroken) out.push('the target ' + target + ' has uncommitted files');
  if (truth.lastGoodReachable !== true) out.push('the validated tip claimed by the run (' + lastGood + ') is not confirmed as an ancestor of ' + target);
  const onTarget = truth.mergedIds || [];
  for (const r of slim) {
    if (r.merged && !r.broken && !onTarget.includes(r.id)) out.push(r.id + ': the result says merged, but there is no "merge: ' + r.id + ' in ' + target + '" in the history');
    if (!r.merged && !r.planOnly && onTarget.includes(r.id)) out.push(r.id + ': the result says not merged, but its merge commit is on ' + target);
  }
  for (const c of claims) {
    const t = (truth.claims || []).find((x) => x.id === c.id);
    if (!t || t.reachable !== true) out.push(c.id + ': the claimed merge commit ' + c.commit + ' is not on ' + target);
  }
  for (const m of truth.reviewsMissing || []) out.push(m.id + ': the review log ' + m.path + ' cited by the report is not on ' + m.ref);
  for (const rl of truth.reviewLogChecks || []) {
    if (!rl.ok) out.push(`${rl.deliverable}: review log ${rl.path} (${rl.kind}): ${rl.detail}`);
  }
  return out;
}

// Minimal POSIX tokenizer: single quotes (with '\''), double quotes (\" and \\ only), whitespace.
// Throws on a metacharacter outside quotes, "$" or a backtick inside double quotes, a backslash outside quotes (except the one of the '\'' idiom) or an open quote.
export function tokenize(text) {
  const s = String(text);
  const out = [];
  let cur = '';
  let has = false;
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === "'") {
      const j = s.indexOf("'", i + 1);
      if (j < 0) throw new Error('unterminated single quote');
      cur += s.slice(i + 1, j); has = true; i = j + 1;
    } else if (c === '"') {
      i++; has = true;
      for (;;) {
        if (i >= s.length) throw new Error('unterminated double quote');
        const d = s[i];
        if (d === '"') { i++; break; }
        if (d === '$' || d === '`') throw new Error(`"${d}" inside double quotes is not allowed`);
        if (d === '\\' && (s[i + 1] === '"' || s[i + 1] === '\\')) { cur += s[i + 1]; i += 2; continue; }
        cur += d; i++;
      }
    } else if (c === ' ' || c === '\t' || c === '\n' || c === '\r') {
      if (has) { out.push(cur); cur = ''; has = false; }
      i++;
    } else if (META.has(c)) {
      throw new Error(`shell metacharacter "${c}" is not allowed`);
    } else if (c === '\\' && s[i + 1] === "'") {
      cur += "'"; has = true; i += 2;
    } else if (c === '\\') {
      throw new Error("backslash outside quotes is only allowed before a single quote");
    } else { cur += c; has = true; i++; }
  }
  if (has) out.push(cur);
  if (!out.length) throw new Error('empty command');
  if (out[0] !== 'node' && out[0] !== 'git') throw new Error(`only node and git are accepted, got "${out[0]}"`);
  return out;
}

const exec = (prog, args, cwd) => {
  const r = spawnSync(prog === 'node' ? process.execPath : prog, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 });
  return { exit: r.status === null ? 127 : r.status, stdout: r.stdout || '', stderr: r.stderr || '' };
};
const git = (cwd, args) => exec('git', args, cwd);

// stdout reduced to what recordVerdict reads: the CLI JSON keeps tool, summary.exitCode, errors, result.id and changed.
export function reduceOut(stdout) {
  const s = String(stdout == null ? '' : stdout);
  try {
    const o = JSON.parse(s);
    if (o && typeof o === 'object' && o.tool === 'roadmap') {
      const r = { tool: o.tool };
      if (o.summary && typeof o.summary === 'object') r.summary = { exitCode: o.summary.exitCode };
      if ('errors' in o) r.errors = o.errors;
      if (o.result && typeof o.result === 'object' && typeof o.result.id === 'string') r.result = { id: o.result.id };
      if ('changed' in o) r.changed = o.changed;
      return JSON.stringify(r);
    }
  } catch { /* not JSON */ }
  return s.slice(0, OUT_CHARS);
}

export function runGroup(p) {
  const parsed = p.steps.map((t) => tokenize(t)); // refuses everything before anything runs
  const steps = [];
  let stopped = null;
  for (let i = 0; i < parsed.length; i++) {
    const r = exec(parsed[i][0], parsed[i].slice(1), p.cwd);
    steps.push({ n: i + 1, exit: r.exit, out: reduceOut(r.stdout) });
    if (r.exit !== 0) { stopped = { n: i + 1, exit: r.exit }; break; }
  }
  let commit = false;
  const c = p.finally && p.finally.commit;
  if (c) {
    git(p.cwd, ['add', '--', ...(c.add || [])]);
    if (git(p.cwd, ['diff', '--cached', '--quiet']).exit === 1) {
      commit = git(p.cwd, ['commit', ...(c.message || []).flatMap((m) => ['-m', m])]).exit === 0;
    }
  }
  const h = git(p.cwd, ['rev-parse', 'HEAD']);
  return { tool: TOOL, mode: 'group', nonce: p.nonce, steps, stopped, commit, head: h.exit === 0 ? h.stdout.trim() : '' };
}

// The reduced read-back: what recordVerdict and the docs measurement need, in the shape of the CLI JSON they already parse (null when the command failed or is not CLI JSON).
// Every list and string is capped so that the whole output stays under 8000 characters; a cut list carries its total.
const cap = (s, n) => { const t = String(s == null ? '' : s); return t.length > n ? t.slice(0, n) + '...' : t; };
const capList = (a, n, f = (x) => x) => (Array.isArray(a) ? a.slice(0, n).map(f) : []);
// At most 4 segments, the piece's included (the first 3 plus it when it sits past them). Notes are cut at 200; blqIds (at most 5, each <= 20 chars) come from the full note.
const pickSegments = (segs, piece) => { const a = Array.isArray(segs) ? segs : []; const hit = piece ? a.findIndex((s) => s && s.label === piece) : -1; return a.filter((_, i) => i === hit || i < (hit >= 4 ? 3 : 4)); };
const cliJson = (r) => { try { const o = JSON.parse(r.stdout); return r.exit === 0 && o && typeof o === 'object' && o.tool === 'roadmap' ? o : null; } catch { return null; } };
export function buildRead({ status, brief, pending, head, porcelain }, E, piece, nonce = '') {
  const refusedJson = (r) => { try { const o = JSON.parse(r.stdout); return r.exit !== 0 && o && typeof o === 'object' && o.tool === 'roadmap' ? o : null; } catch { return null; } };
  const ro = cliJson(status) ? null : refusedJson(status);
  const so = cliJson(status), bo = cliJson(brief), po = cliJson(pending);
  const num = (v) => (v == null || typeof v === 'number' || typeof v === 'boolean' ? v : cap(v, 20)); // a non-number stays a non-number, bounded
  const sum = (o) => ({ exitCode: num(o.summary && typeof o.summary === 'object' ? o.summary.exitCode : undefined) });
  let st = null;
  if (so) {
    const panel = so.result && Array.isArray(so.result.panel) ? so.result.panel : null;
    const row = panel && panel.find((p) => p && p.id === E);
    st = { tool: 'roadmap', summary: sum(so), result: panel ? { panel: row ? [{ id: row.id, segments: pickSegments(row.segments, piece).map((s) => ({ label: cap(s && s.label, 40), word: cap(s && s.word, 40), note: cap(s && s.note, 200), blqIds: [...new Set(String((s && s.note) || '').match(/\bBLQ-\d+\b/g) || [])].filter((x) => x.length <= 20).slice(0, 5) })), evidence: cap(row.evidence, 200), next: cap(row.next, 200) }] : [] } : {} };
  }
  if (ro) st = { tool: 'roadmap', summary: sum(ro), errors: capList(ro.errors, 3, (e) => ({ code: String((e && e.code) == null ? '' : e.code).slice(0, 40) })), result: {} };
  let br = null;
  if (bo) {
    const c = bo.result && bo.result.checker;
    br = { tool: 'roadmap', summary: sum(bo), result: c && typeof c === 'object' ? { checker: { folder: c.folder == null ? null : cap(c.folder, 200), plugin: c.plugin == null ? null : cap(c.plugin, 40), stale: num(c.stale), errors: num(c.errors), warnings: num(c.warnings), errorCodes: capList(c.errorCodes, 10, (x) => cap(x, 40)), warningCodes: capList(c.warningCodes, 10, (x) => cap(x, 40)) } } : {} };
  }
  let pd = null;
  if (po) {
    const ds = po.result && Array.isArray(po.result.decisions) ? po.result.decisions : null;
    pd = { tool: 'roadmap', summary: sum(po), result: ds ? { decisions: ds.slice(-100).map((d) => ({ id: cap(d && d.id, 20) })), total: ds.length } : {} };
  }
  const pt = String(porcelain.stdout || '').replace(/\s+$/, ''); // the first line keeps its leading space
  const clean = porcelain.exit === 0 && pt === '';
  const lines = pt.split('\n');
  const porc = (n) => (porcelain.exit === 0 ? lines.slice(0, n).map((l) => cap(l, 100)).join('\n') + (lines.length > n ? `\n[+${lines.length - n} lines cut]` : '') : `(git status exit ${porcelain.exit})`);
  const d = {
    exits: { status: status.exit, brief: brief.exit, pendingDecisions: pending.exit, head: head.exit, porcelain: porcelain.exit },
    status: st, brief: br, pendingDecisions: pd,
    head: head.exit === 0 ? cap(head.stdout.trim(), 64) : '',
    porcelain: porc(20),
    clean,
  };
  // Final budget (DEC-711): while the whole output, envelope included, would reach 7900 chars, cut (1) porcelain down to its first line,
  // (2) the OLDEST pending ids (total stays, so recordVerdict's truncated fail-safe applies), (3) segment notes to 80 chars.
  // The piece segment, blqIds, head, exits and the brief's error count are never touched.
  const over = () => JSON.stringify({ tool: TOOL, mode: 'read', nonce, ...d, digest: signDigest({}) }).length >= 7900;
  for (let n = Math.min(lines.length, 20) - 1; n >= 1 && over(); n--) d.porcelain = porc(n);
  const decs = pd && pd.result && pd.result.decisions;
  while (decs && decs.length && over()) decs.shift();
  if (over() && st && st.result && st.result.panel && st.result.panel[0]) for (const g of st.result.panel[0].segments) g.note = cap(g.note, 80);
  return d;
}

export function runRead(p) {
  const cli = (verb, extra = []) => exec('node', [p.cli, verb, p.folder, ...extra, '--json'], p.cwd);
  const sliced = p.slice !== undefined;
  const r = buildRead({ status: cli('status', ['--deliverable', p.deliverable]), brief: cli('brief'), pending: cli('pending-decisions'), head: git(p.cwd, ['rev-parse', 'HEAD']), porcelain: git(p.cwd, ['--no-optional-locks', 'status', '--porcelain']) }, p.deliverable, p.piece, sliced ? '' : p.nonce);
  if (sliced) return { slicedRead: r };
  return { tool: TOOL, mode: 'read', nonce: p.nonce, ...r };
}

const norm = (x) => resolve(String(x)).replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();

const safeGitRef = (r) => typeof r === 'string' && r !== '' && !r.startsWith('-')
  && !/[\x00-\x1f\x7f\s~^:?*[\\]|\.\.|@\{|\/\//.test(r)
  && !r.endsWith('/') && !r.endsWith('.') && !r.endsWith('.lock');

function validateReviewPath(rawPath, intwt) {
  if (typeof rawPath !== 'string' || !rawPath) return null;
  if (rawPath.includes('\0') || /^[A-Za-z]:/.test(rawPath) || rawPath.startsWith('\\\\') || isAbsolute(rawPath)) return null;
  const normalized = rawPath.replace(/\\/g, '/');
  if (normalized.startsWith('/')) return null;
  if (normalized.split('/').some((s) => s === '' || s === '.' || s === '..')) return null;
  if (/^[A-Za-z]:/.test(normalized)) return null;
  if (intwt) {
    const base = resolve(intwt);
    const resolved = resolve(base, normalized);
    const relCheck = relative(base, resolved);
    if (!relCheck || relCheck.startsWith('..') || isAbsolute(relCheck)) return null;
  }
  return normalized;
}

export function measureTruth(p) {
  const safeRef = (r) => typeof r === 'string' && r !== '' && !r.startsWith('-');
  const head = safeRef(p.target) ? git(p.repo, ['rev-parse', p.target]) : { exit: 1, stdout: '' };
  const status = git(p.intwt, ['status', '--porcelain']);
  const ancestor = (a) => safeRef(a) && safeRef(p.target) && git(p.repo, ['merge-base', '--is-ancestor', a, p.target]).exit === 0;
  const log = safeRef(p.target) ? git(p.repo, ['log', '--first-parent', '--format=%s', p.target]) : { stdout: '' };
  const subjects = log.stdout.split('\n');
  const merged = (id) => subjects.some((s) => s.startsWith(`merge: ${id} in ${p.target}`));
  const order = p.order || [];
  const wl = git(p.repo, ['worktree', 'list']);
  const worktrees = wl.stdout.split('\n').map((l) => l.trim()).filter(Boolean);
  const registered = new Set(git(p.repo, ['worktree', 'list', '--porcelain']).stdout.split('\n').filter((l) => l.startsWith('worktree ')).map((l) => norm(l.slice(9))));
  let strays = [];
  if (p.wtRoot && existsSync(p.wtRoot)) {
    strays = readdirSync(p.wtRoot).sort().filter((name) => {
      const full = join(p.wtRoot, name);
      if (registered.has(norm(full))) return false;
      if (name === '_tmp' && statSync(full).isDirectory() && !readdirSync(full).length) return false;
      return true;
    });
  }
  // The report cites the review log of every deliverable: on the target once merged, on its branch before that (a branch never created is not accused).
  // Unmerged without a failKind (it did not run) or stopped for a person (nothing is written then) is not accused.
  const reviewsMissing = !p.slug ? null : (p.reported || []).filter((r) => r.merged || (r.failKind && r.failKind !== 'humano')).map((r) =>({ id: r.id, path: `docs/plans/${p.slug}-${r.id}/reviews.md`, ref: r.merged ? p.target : p.prefix + r.id }))
    .filter((m) => safeRef(m.ref) && git(p.repo, ['rev-parse', '--verify', '-q', m.ref]).exit === 0 && git(p.repo, ['cat-file', '-e', `${m.ref}:${m.path}`]).exit !== 0);
  return {
    ...(reviewsMissing ? { reviewsMissing } : {}),
    targetHead: head.exit === 0 ? head.stdout.trim() : '',
    clean: status.exit === 0 && status.stdout.trim() === '',
    lastGoodReachable: ancestor(p.lastGood),
    mergedIds: order.filter(merged),
    notMergedIds: order.filter((id) => !merged(id)),
    claims: (p.claims || []).map((c) => ({ id: c.id, commit: c.commit, reachable: ancestor(c.commit) })),
    worktrees,
    strays,
  };
}

export function runCheck(p) {
  const truth = measureTruth(p);
  if (Array.isArray(p.reviewLogs)) {
    const reviewLogChecks = [];
    for (const entry of p.reviewLogs) {
      if (!entry || typeof entry !== 'object') continue;
      const deliverable = entry.deliverable || entry.id || '?';
      const rawPath = typeof entry.path === 'string' ? entry.path : '';
      const relPath = validateReviewPath(entry.path, p.intwt);
      if (!relPath) {
        reviewLogChecks.push({ deliverable, path: rawPath, kind: 'review-log-invalid-path', ok: false, detail: 'unsafe review log path' });
        continue;
      }
      const ref = entry.ref || p.target;
      let bytes = null;
      if (p.repo && ref) {
        if (safeGitRef(ref)) {
          const blob = spawnSync('git', ['-C', p.repo, 'show', `${ref}:${relPath}`], { maxBuffer: 16 * 1024 * 1024, windowsHide: true });
          if (blob.status === 0 && blob.stdout) bytes = blob.stdout;
        }
      } else if (!ref && !p.target && p.intwt) {
        const candidate = join(p.intwt, relPath);
        let cur = resolve(p.intwt);
        let unsafeDisk = false;
        let leafIsFile = false;
        const segs = relPath.split('/');
        for (let i = 0; i < segs.length; i++) {
          cur = join(cur, segs[i]);
          let lst;
          try { lst = lstatSync(cur); } catch { lst = null; }
          if (!lst) break;
          if (lst.isSymbolicLink()) { unsafeDisk = true; break; }
          if (i === segs.length - 1) leafIsFile = lst.isFile();
        }
        if (!unsafeDisk && leafIsFile) {
          try {
            const realBase = realpathSync(p.intwt);
            const realTarget = realpathSync(candidate);
            const relReal = relative(realBase, realTarget);
            if (!relReal || relReal.startsWith('..') || isAbsolute(relReal)) unsafeDisk = true;
          } catch {
            unsafeDisk = true;
          }
        }
        if (unsafeDisk) {
          reviewLogChecks.push({ deliverable, path: rawPath, kind: 'review-log-invalid-path', ok: false, detail: 'unsafe review log path' });
          continue;
        }
        if (leafIsFile) bytes = readFileSync(candidate);
      }
      if (!bytes) {
        reviewLogChecks.push({ deliverable, path: relPath, kind: 'review-log-missing', ok: false, detail: `not found on ${ref || p.intwt}` });
      } else if (entry.sha256) {
        const actual = createHash('sha256').update(bytes).digest('hex');
        if (actual !== entry.sha256) {
          reviewLogChecks.push({ deliverable, path: relPath, kind: 'review-log-mismatch', ok: false, detail: `sha256 mismatch (${actual} !== ${entry.sha256})` });
        } else reviewLogChecks.push({ deliverable, path: relPath, kind: 'ok', ok: true });
      } else reviewLogChecks.push({ deliverable, path: relPath, kind: 'ok', ok: true });
    }
    truth.reviewLogChecks = reviewLogChecks;
  }
  const divergences = truthDivergences(truth, p.reported || [], p.claims || [], p.target, p.lastGood, !!p.integBroken);
  return { tool: TOOL, mode: 'check', nonce: p.nonce, ok: divergences.length === 0, divergences, truth };
}

// ---- procs: list and end the processes of a deliverable (command line carries the worktree path, or it listens in the port range and descends from one that does) ----

const asList = (x) => (Array.isArray(x) ? x : x == null ? [] : [x]);
export function parseCreationDate(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  const s = v.trim();
  if (!s) return null;
  const ms = /^\/Date\((-?\d+)(?:[+-]\d{4})?\)\/$/.exec(s);
  if (ms) return Number(ms[1]);
  const dmtf = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})\.(\d{6})([+-]\d{3})$/.exec(s);
  if (dmtf) return Date.UTC(+dmtf[1], +dmtf[2] - 1, +dmtf[3], +dmtf[4], +dmtf[5], +dmtf[6], Math.floor(+dmtf[7] / 1000)) - Number(dmtf[8]) * 60000;
  const t = Date.parse(s);
  return Number.isFinite(t) ? t : null;
}
const validParent = (child, parent) => !(child && parent && Number.isFinite(child.created) && Number.isFinite(parent.created) && parent.created > child.created);
export function parseCimProcs(text) {
  // A raw control character is never valid inside JSON: the console codepage can emit one (0x1A) for a character it cannot encode.
  const s = String(text == null ? '' : text).replace(/[\u0000-\u001f]/g, ' ').trim();
  if (!s) return [];
  return asList(JSON.parse(s)).filter((o) => o && Number.isInteger(o.ProcessId)).map((o) => {
    const created = parseCreationDate(o.CreationDate);
    return {
      pid: o.ProcessId,
      ppid: Number.isInteger(o.ParentProcessId) ? o.ParentProcessId : 0,
      cmd: typeof o.CommandLine === 'string' ? o.CommandLine : '',
      ...(created !== null ? { created } : {}),
    };
  });
}
export function parsePs(text) {
  const out = [];
  for (const line of String(text == null ? '' : text).split(/\r?\n/)) {
    const m = /^\s*(\d+)\s+(\d+)\s*(.*)$/.exec(line);
    if (m) out.push({ pid: Number(m[1]), ppid: Number(m[2]), cmd: m[3].trim() });
  }
  return out;
}
// Get-NetTCPConnection -State Listen as JSON: IPv4 and IPv6 alike, no localized state word. Text that is not that JSON throws (-> unchecked).
export function parseNetTcpListen(text) {
  const s = String(text == null ? '' : text).replace(/[\u0000-\u001f]/g, ' ').trim();
  if (!s) return [];
  const rows = asList(JSON.parse(s));
  const out = rows.filter((o) => o && Number.isInteger(o.LocalPort) && Number.isInteger(o.OwningProcess)).map((o) => ({ pid: o.OwningProcess, port: o.LocalPort }));
  if (rows.length && !out.length) throw new Error('no LocalPort/OwningProcess in the listing');
  return out;
}
export function parseLsofListen(text) {
  const out = [];
  for (const line of String(text == null ? '' : text).split(/\r?\n/)) {
    const m = /^\S+\s+(\d+)\s.*:(\d+)\s+\(LISTEN\)\s*$/.exec(line);
    if (m) out.push({ pid: Number(m[1]), port: Number(m[2]) });
  }
  return out;
}

// [{ pid, why, cmd? }]: why is 'path' (the command line holds the worktree path followed by a boundary) or 'port <n>' (listens in the range
// AND the listener or one of its ancestors holds the path; a port match carries no cmd, it may be someone else's command line).
// A listener in the range without that proof goes to `unchecked`, never ended. The caller (self) and its ancestors are never picked nor taken as proof.
export function selectProcs(procs, listens, { wt, ports, self, platform, unchecked = [] }) {
  const fold = (s) => { const t = String(s).replace(/\\/g, '/'); return platform === 'win32' ? t.toLowerCase() : t; };
  const root = fold(wt).replace(/\/+$/, '');
  const byPid = new Map(procs.map((q) => [q.pid, q]));
  const skip = new Set();
  for (let pid = self; Number.isInteger(pid) && pid > 0 && !skip.has(pid); ) {
    skip.add(pid);
    const cur = byPid.get(pid);
    if (!cur) break;
    const parent = byPid.get(cur.ppid);
    pid = validParent(cur, parent) ? cur.ppid : 0;
  }
  const holdsPath = (cmd) => {
    if (!root) return false;
    const c = fold(cmd);
    for (let i = c.indexOf(root); i >= 0; i = c.indexOf(root, i + 1)) {
      const next = c[i + root.length];
      if (next === undefined || next === '/' || next === '"' || next === "'" || /\s/.test(next)) return true;
    }
    return false;
  };
  const out = new Map();
  const cut = (cmd) => String(cmd || '').slice(0, 200);
  for (const q of procs) if (!skip.has(q.pid) && holdsPath(q.cmd)) out.set(q.pid, { pid: q.pid, why: 'path', cmd: cut(q.cmd) });
  const inWt = (pid) => {
    const seen = new Set();
    for (let q = byPid.get(pid); q && !seen.has(q.pid) && !skip.has(q.pid); ) {
      seen.add(q.pid);
      if (holdsPath(q.cmd)) return true;
      const parent = byPid.get(q.ppid);
      q = validParent(q, parent) ? parent : null;
    }
    return false;
  };
  const told = new Set();
  for (const l of listens) {
    if (skip.has(l.pid) || out.has(l.pid) || !(l.port >= ports[0] && l.port <= ports[1])) continue;
    if (inWt(l.pid)) out.set(l.pid, { pid: l.pid, why: `port ${l.port}` });
    else if (!told.has(l.pid)) { told.add(l.pid); unchecked.push(`pid ${l.pid} listens on port ${l.port} in the range, but neither it nor an ancestor carries the worktree path: not ended`); }
  }
  return [...out.values()];
}

// tree: end the process with its children (taskkill /T); a path match asks for it, and a port match only under a matched path ancestor.
const defaultKill = (platform, run) => (pid, tree) => {
  if (platform === 'win32') {
    const r = run('taskkill', ['/PID', String(pid), ...(tree ? ['/T'] : []), '/F'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    if (r.error) throw r.error;
    // 128: the process is not there (already ended with the tree of an earlier match); the message itself is localized
    if (r.status === 128) throw Object.assign(new Error(`pid ${pid} not found`), { code: 'ESRCH' });
    if (r.status !== 0) throw new Error(cap((r.stderr || r.stdout || `taskkill exit ${r.status}`).trim(), 200));
  } else process.kill(pid, 'SIGTERM');
};

export function runProcs(p, { platform = process.platform, run = spawnSync, kill } = {}) {
  const unchecked = [];
  const list = (label, cmd, args, parse, okEmptyExit1 = false) => {
    let r;
    try { r = run(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 }); } catch (e) { r = { error: e }; }
    if (!r || r.error) { unchecked.push(`${label}: not run (${cap((r && r.error && (r.error.code || r.error.message)) || 'no result', 100)})`); return []; }
    const stdout = typeof r.stdout === 'string' ? r.stdout : '';
    if (r.status !== 0 && !(okEmptyExit1 && r.status === 1 && !stdout.trim())) { unchecked.push(`${label}: exit ${r.status}`); return []; }
    try { return parse(stdout); } catch (e) { unchecked.push(`${label}: output not readable (${cap(e.message, 100)})`); return []; }
  };
  const win = platform === 'win32';
  const procs = win
    ? list('powershell.exe', 'powershell.exe', ['-NoProfile', '-Command', '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,CreationDate,CommandLine | ConvertTo-Json -Compress'], parseCimProcs)
    : list('ps', 'ps', ['-eo', 'pid=,ppid=,args='], parsePs);
  const listens = win
    // "none found" becomes [] with exit 0; any other error (cmdlet missing, CIM failure) is thrown, so exit != 0 -> unchecked
    ? list('Get-NetTCPConnection', 'powershell.exe', ['-NoProfile', '-Command', "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; try { $r = @(Get-NetTCPConnection -State Listen -ErrorAction Stop) } catch { if ($_.FullyQualifiedErrorId -notlike 'CmdletizationQuery_NotFound*') { throw }; $r = @() }; ConvertTo-Json -Compress -InputObject @($r | Select-Object LocalPort,OwningProcess)"], parseNetTcpListen)
    : list('lsof', 'lsof', ['-nP', '-iTCP', '-sTCP:LISTEN'], parseLsofListen, true);
  const matched = selectProcs(procs, listens, { wt: p.wt, ports: p.ports, self: process.pid, platform, unchecked });
  const end = kill || defaultKill(platform, run);
  const ended = [];
  const failed = [];
  // Port matches first: a path tree killed before would take the listener with it unseen. A port match with a path ancestor in matched
  // is ended with its subtree (/T): that subtree is inside the ancestor's tree anyway, and ending the listener alone would orphan its children
  // (their parent pid then points to a dead process, out of reach of the ancestor's /T). Without such an ancestor (defensive) it is ended alone.
  const paths = new Set(matched.filter((x) => x.why === 'path').map((x) => x.pid));
  const byPid = new Map(procs.map((q) => [q.pid, q]));
  const underPath = (pid) => {
    const seen = new Set();
    for (let q = byPid.get(pid); q && !seen.has(q.pid); ) {
      seen.add(q.pid);
      const parent = byPid.get(q.ppid);
      if (!validParent(q, parent)) return false;
      if (parent && paths.has(parent.pid)) return true;
      q = parent;
    }
    return false;
  };
  for (const m of [...matched.filter((x) => x.why !== 'path'), ...matched.filter((x) => x.why === 'path')]) {
    try { end(m.pid, m.why === 'path' || underPath(m.pid)); ended.push(m.pid); } catch (e) { if (e && e.code === 'ESRCH') ended.push(m.pid); else failed.push({ pid: m.pid, error: cap(e && e.message ? e.message : String(e), 200) }); }
  }
  return { tool: TOOL, mode: 'procs', nonce: p.nonce, matched, ended, failed, unchecked };
}

const MARKER_TTL_MS = 7 * 86400000;
// Returns { replay: string } | { file } | { error }. Creates the marker with wx; never throws.
const alive = (pid) => { if (!Number.isInteger(pid) || pid <= 0) return false; try { process.kill(pid, 0); return true; } catch (e) { return !!e && e.code === 'EPERM'; } };
function openMarker(p) {
  try {
    const g = git(p.cwd, ['rev-parse', '--absolute-git-dir']);
    if (g.exit !== 0 || !g.stdout.trim()) return { error: 'the git dir of the payload cwd cannot be resolved: nothing was run' };
    const dir = join(g.stdout.trim(), 'verify-run');
    mkdirSync(dir, { recursive: true });
    try {
      const now = Date.now();
      for (const f of readdirSync(dir)) { try { const fp = join(dir, f); if (now - statSync(fp).mtimeMs > MARKER_TTL_MS) unlinkSync(fp); } catch { /* prune never fails the run */ } }
    } catch { /* prune never fails the run */ }
    const file = join(dir, fnv1a(p.nonce) + '.json');
    try { writeFileSync(file, JSON.stringify({ nonce: p.nonce, digest: p.digest, pid: process.pid }), { flag: 'wx' }); } catch (e) {
      if (!e || e.code !== 'EEXIST') return { error: 'the marker of this group cannot be written (' + (e && e.message) + '): nothing was run' };
      const load = () => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };
      let m = load();
      if (!m || m.nonce !== p.nonce || m.digest !== p.digest) return { error: 'a group with this nonce already ran with another payload, or its marker is unreadable: nothing was run' };
      // Output missing: DEC-714 runs synchronously inside runGroup(), so wait boundedly (VERIFY_RUN_WAIT_MS, 500 ms step)
      // only while a live PID holds the lock; a dead owner is refused at once.
      const limit = Date.now() + (Number(process.env.VERIFY_RUN_WAIT_MS) || 60000);
      while ((typeof m.output !== 'string' || !m.output) && alive(m.pid) && Date.now() < limit) {
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 500);
        m = load() || m;
      }
      if (typeof m.output !== 'string' || !m.output) return { error: 'a group with this nonce started and left no output (the process died mid-run, or is still running): nothing was run' };
      return { replay: m.output };
    }
    return { file };
  } catch (e) { return { error: 'the marker of this group cannot be created (' + e.message + '): nothing was run' }; }
}

// ---- explain: a stopped run summarized from its transcripts (all reading is done by transcript-reader.mjs) ----

const EXPLAIN_FLAGS = ['--root', '--cwd', '--session', '--run'];
const EXPLAIN_USAGE = 'usage: node verify-run.mjs explain [--root <dir>] [--cwd <dir>] [--session <sid>] [--run <wf_id>]';
const LIST_MAX = { longest: 5, timeouts: 20, open: 10, failKinds: 10, actions: 10 };
const LINE_CHARS = 8000;
const TEXT_CHARS = 120;
const ERROR_CHARS = 300;

const MARK = String.fromCharCode(0); // stands for a removed text until the end, so no later step reads inside "<redacted>"
const REST = String.raw`[^\s"'\x60<>|,;()\[\]{}\x00]`; // a character of a path (\x60 is the backtick)
const VARIABLE = String.raw`(?:\$HOME|\$\{HOME\}|%(?:USERPROFILE|UserProfile|userprofile)%)[\\/]`;
const FLAG = String.raw`(?<=(?<![^\s"'\x60=(\[{])-[A-Za-z])`; // right after a one-letter option, as in -C/srv
const BEGINS = String.raw`(?![\s"'\x60])`;
// Where an absolute path starts: home variables, <letter>:\ or <letter>:/, ~/, \\server and /. One that continues a relative name (a/b) does not.
const PATH_START = new RegExp(String.raw`${VARIABLE}|(?:(?<![\p{L}\p{N}_])|${FLAG})[A-Za-z]:[\\/]|(?:(?<![\p{L}\p{N}_.~\-/\\])|${FLAG})(?:~[\\/]|\\\\${BEGINS}|/${BEGINS})`, 'u');
// A removed literal also starts one when something other than the next path follows it.
const LITERAL_START = new RegExp(String.raw`\x00(?![ \t]+(?:\x00|~?[\\/]${BEGINS}|[A-Za-z]:[\\/]|${VARIABLE}))`);
const PATH_REST = new RegExp(`${REST}*`, 'y');
const LINE_BREAKS = /(["'`\r\n])/;

// Folder names hold spaces, brackets, commas and semicolons: from where a path starts, everything up to the last
// separator before the next quote or newline goes, with the rest of that last name. Merging two paths is accepted.
// One search of each kind per piece keeps it linear.
function redactPaths(piece) {
  const last = Math.max(piece.lastIndexOf('/'), piece.lastIndexOf('\\'));
  if (last === -1) return piece;
  const literal = LITERAL_START.exec(piece)?.index ?? Infinity;
  const from = Math.min(PATH_START.exec(piece)?.index ?? Infinity, literal < last ? literal : Infinity);
  if (from === Infinity) return piece;
  PATH_REST.lastIndex = last + 1;
  PATH_REST.exec(piece);
  return piece.slice(0, from) + MARK + piece.slice(PATH_REST.lastIndex);
}

// The one cleaner of every text that comes from a transcript: known private literals (longest first),
// then absolute paths, then the cut.
function cleanerOf({ cwdArg, cwd, project, home, platform }) {
  const literals = [cwdArg, cwd, home, basename(cwd), project]
    .filter((s) => typeof s === 'string' && s.length >= 2)
    .flatMap((s) => [s, s.replace(/\\/g, '/'), s.replace(/\//g, '\\')]);
  const patterns = [...new Set(literals)].sort((a, b) => b.length - a.length).map((s) => {
    const escaped = s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return platform === 'win32' ? new RegExp(escaped.replace(/\\\\|\//g, '[\\\\/]'), 'gi') : new RegExp(escaped, 'g');
  });
  return (value, max = TEXT_CHARS) => {
    if (typeof value !== 'string') return null;
    let s = value.split(MARK).join(' ');
    for (const p of patterns) s = s.replace(p, MARK);
    return s.split(LINE_BREAKS).map(redactPaths).join('').replace(/\u0000+/g, '<redacted>').slice(0, max);
  };
}

function explainArgs(argv) {
  const flags = {};
  for (let i = 0; i < argv.length; i += 2) {
    const value = argv[i + 1];
    if (!EXPLAIN_FLAGS.includes(argv[i]) || !value || value.startsWith('--')) return null;
    flags[argv[i].slice(2)] = value;
  }
  return flags;
}

const lastTime = (spans) => spans.reduce((max, s) => (s && (max === null || s.max > max) ? s.max : max), null);
const isoOf = (t) => (t === null ? null : new Date(t).toISOString());
const minutesOf = (from, to) => (from === null || to === null ? null : Math.round((to - from) / 6000) / 10);
const hasRun = (runs, runId) => runs.some((r) => r.runId === runId);

// { session, lines, runs } | { error }. Without --session: the newest session of the project folder that ran
// a workflow or a subagent (with --run, the one that holds that run), so the clean session asking is skipped.
function pickSession(root, project, flags) {
  const open = (session) => { const lines = readJsonl(session.file); return { session, lines, runs: workflowRunsOf(lines) }; };
  if (flags.session) {
    const found = listSessions(root).filter((s) => s.sid === flags.session);
    if (!found.length) return { error: 'the session was not found' };
    if (found.length > 1) return { error: 'more than one project folder holds that session' };
    return open(found[0]);
  }
  const folder = join(root, project);
  const sessions = listSessions(root).filter((s) => dirname(s.file) === folder);
  if (!sessions.length) return { error: 'no session found in the project folder derived from --cwd' };
  const newest = sessions.map((s) => ({ s, t: spanOf(readJsonl(s.file))?.max ?? 0 })).sort((a, b) => b.t - a.t);
  for (const { s } of newest) {
    const picked = open(s);
    if (flags.run ? hasRun(picked.runs, flags.run) : picked.runs.length || listAgents(s.dir).some((a) => !a.workflow)) return picked;
  }
  return { error: flags.run ? 'the run was not found' : 'no session with a workflow run or a subagent was found' };
}

const measured = (a) => {
  const lines = readJsonl(a.file);
  return { id: a.id, meta: a.meta, lines, span: spanOf(lines) };
};

const longestOf = (agents, nameOf, clean) => agents
  .map((a) => ({ a, ms: a.span ? a.span.max - a.span.min : -1 }))
  .sort((x, y) => y.ms - x.ms)
  .slice(0, LIST_MAX.longest)
  .map(({ a }) => ({ label: clean(nameOf(a)), agentType: clean(a.meta.agentType), minutes: a.span ? minutesOf(a.span.min, a.span.max) : null, requests: requestsOf(a.lines).length }));

// The main session first (only what ran inside the window of the run), then each agent.
function timeoutList(mainLines, [from, to], agents, nameOf, clean) {
  const entry = (agent) => (x) => ({ agent, description: clean(x.description), timeoutMs: x.timeoutMs, afterMs: x.afterMs });
  const main = from === null || to === null ? [] : timeoutsOf(mainLines).filter((x) => x.t !== null && x.t >= from && x.t <= to);
  return [...main.map(entry('main')), ...agents.flatMap((a) => timeoutsOf(a.lines).map(entry(clean(nameOf(a)))))].slice(0, LIST_MAX.timeouts);
}

function causeOf(end, clean) {
  if (!end) return { kind: 'no-end', status: null };
  const r = end.result;
  if (!r) return { kind: 'ended', status: clean(end.status) };
  return {
    kind: 'result',
    status: clean(r.status),
    failKinds: asList(r.results).filter((x) => x && x.failKind).slice(0, LIST_MAX.failKinds).map((x) => ({ id: clean(x.id), failKind: clean(x.failKind) })),
    actions: asList(r.operatorActions).filter(Boolean).slice(0, LIST_MAX.actions).map((x) => ({ kind: clean(x.kind), deliverable: clean(x.deliverable) })),
    error: clean(r.error, ERROR_CHARS),
    ...(end.truncated ? { truncated: true } : {}),
  };
}

function explainRun({ session, lines }, run, clean) {
  const runDir = join(session.dir, 'subagents', 'workflows', run.runId);
  const agents = listAgents(session.dir).filter((a) => dirname(a.file) === runDir).map(measured);
  const journal = journalOf(join(runDir, 'journal.jsonl'));
  const startOf = new Map(journal.started.flatMap((s) => [[s.agentId, s], [`agent-${s.agentId}`, s]]));
  const nameOf = (a) => a.meta.description ?? startOf.get(a.id)?.label ?? a.id;
  const endedAt = run.end?.t ?? lastTime(agents.map((a) => a.span));
  const last = journal.started.at(-1);
  const done = new Set(journal.finished);
  const open = new Map(journal.started.filter((s) => !done.has(s.agentId)).map((s) => [s.agentId, s.label ?? s.agentId]));
  return {
    run: { sid: clean(session.sid), id: clean(run.runId), workflow: clean(run.workflowName), launchedAt: isoOf(run.launchedAt), endedAt: isoOf(endedAt), minutes: minutesOf(run.launchedAt, endedAt), agents: agents.length },
    phase: { phase: clean(last?.phase), label: clean(last?.label) },
    cause: causeOf(run.end, clean),
    open: [...open.values()].slice(0, LIST_MAX.open).map((label) => clean(label)),
    longest: longestOf(agents, nameOf, clean),
    timeouts: timeoutList(lines, [run.launchedAt, endedAt], agents, nameOf, clean),
  };
}

// A session without a Workflow launch (a delivery in Agent mode): its direct subagents stand for the run.
function explainAgents({ session, lines }, agents, clean) {
  const spans = agents.map((a) => a.span).filter(Boolean);
  const from = spans.length ? Math.min(...spans.map((s) => s.min)) : null;
  const to = lastTime(spans);
  const latest = agents.filter((a) => a.span).sort((a, b) => a.span.max - b.span.max).at(-1);
  const nameOf = (a) => a.meta.description ?? a.id;
  return {
    run: { sid: clean(session.sid), id: null, workflow: 'agent-mode', launchedAt: isoOf(from), endedAt: isoOf(to), minutes: minutesOf(from, to), agents: agents.length },
    phase: { phase: null, label: clean(latest?.meta.description) },
    cause: { kind: 'agent-mode', status: null },
    open: [],
    longest: longestOf(agents, nameOf, clean),
    timeouts: timeoutList(lines, [from, to], agents, nameOf, clean),
  };
}

// Drops items from the end of the lists, in this order, until the signed line is under LINE_CHARS.
function fitLine(result) {
  const tooLong = () => JSON.stringify({ ...result, digest: signDigest(result) }).length + 1 >= LINE_CHARS;
  for (const list of [result.timeouts, result.cause.actions, result.cause.failKinds, result.open]) {
    while (list?.length && tooLong()) list.pop();
  }
  return result;
}

// { result } | { error }; the error texts are fixed, since system messages carry paths.
function explain(argv, { env = process.env, platform = process.platform } = {}) {
  const flags = explainArgs(argv);
  if (!flags) return { error: EXPLAIN_USAGE };
  try {
    const root = resolve(flags.root ?? join(env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude'), 'projects'));
    const cwd = resolve(flags.cwd ?? process.cwd());
    const project = cwd.replace(/[^A-Za-z0-9]/g, '-');
    const picked = pickSession(root, project, flags);
    if (picked.error) return picked;
    const clean = cleanerOf({ cwdArg: flags.cwd, cwd, project, home: homedir(), platform });
    const run = flags.run
      ? picked.runs.find((r) => r.runId === flags.run)
      : [...picked.runs].sort((a, b) => (a.launchedAt ?? 0) - (b.launchedAt ?? 0)).at(-1);
    if (!run && flags.run) return { error: 'the run was not found' };
    const direct = run ? [] : listAgents(picked.session.dir).filter((a) => !a.workflow).map(measured);
    if (!run && !direct.length) return { error: 'the session has no Workflow run and no subagent' };
    const summary = run ? explainRun(picked, run, clean) : explainAgents(picked, direct, clean);
    return { result: fitLine({ tool: TOOL, mode: 'explain', ...summary }) };
  } catch {
    return { error: 'the transcripts could not be read' };
  }
}

const REQUIRED = {
  group: (p) => typeof p.cwd === 'string' && p.cwd && Array.isArray(p.steps) && p.steps.every((t) => typeof t === 'string'),
  read: (p) => ['cwd', 'cli', 'folder', 'deliverable'].every((k) => typeof p[k] === 'string' && p[k]) && (p.piece === undefined || typeof p.piece === 'string') && (p.slice === undefined || (Number.isInteger(p.slice) && p.slice >= 0)) && /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(p.deliverable),
  check: (p) => ['repo', 'intwt', 'target'].every((k) => typeof p[k] === 'string' && p[k]) && (p.order === undefined || Array.isArray(p.order)),
  procs: (p) => typeof p.wt === 'string' && !!p.wt && Array.isArray(p.ports) && p.ports.length === 2 && p.ports.every(Number.isInteger),
};

function cli(argv) {
  const out = (obj, code) => {
    process.exitCode = code;
    const o = obj.error === undefined ? { ...obj, digest: signDigest(obj) } : obj;
    process.stdout.write(`${JSON.stringify(o)}\n`);
  };
  if (argv.includes('--help') || argv.includes('-h')) {
    const schema = {
      tool: TOOL,
      commands: ['group', 'read', 'check', 'procs', 'explain'],
      flags: ['--payload-file', '--root', '--cwd', '--session', '--run', '--help', '--json'],
    };
    process.exitCode = 0;
    process.stdout.write(argv.includes('--json') ? `${JSON.stringify(schema)}\n` : 'usage: node verify-run.mjs group|read|check|procs (<payload: encodeURIComponent(JSON)> | --payload-file <path>) | explain [--root <dir>] [--cwd <dir>] [--session <sid>] [--run <wf_id>]\n');
    return;
  }
  const [mode, arg, arg2] = argv;
  const refuse = (error, nonce) => out({ tool: TOOL, mode, ...(nonce === undefined ? {} : { nonce }), error }, 2);
  if (mode === 'explain') {
    const e = explain(argv.slice(1));
    return e.error ? refuse(e.error) : out(e.result, 0);
  }
  const byFile = argv.length === 3 && arg === '--payload-file' && typeof arg2 === 'string' && arg2 !== '';
  if (!REQUIRED[mode] || (!byFile && argv.length !== 2)) return refuse('usage: node verify-run.mjs group|read|check|procs (<payload: encodeURIComponent(JSON)> | --payload-file <path>) | explain [--root <dir>] [--cwd <dir>] [--session <sid>] [--run <wf_id>]');
  let p;
  if (byFile) {
    let raw;
    try { raw = readFileSync(arg2, 'utf8').trim(); } catch (e) { return refuse(`cannot read payload file ${arg2}: ${e.message}`); }
    try { p = raw.startsWith('{') ? JSON.parse(raw) : JSON.parse(decodeURIComponent(raw)); } catch (e) { return refuse(`invalid payload file JSON: ${e.message}`); }
  } else {
    try { p = JSON.parse(decodeURIComponent(arg)); } catch (e) { return refuse(`the payload is not encodeURIComponent(JSON): ${e.message}`); }
  }
  if (!p || typeof p !== 'object' || Array.isArray(p) || typeof p.nonce !== 'string' || !p.nonce || typeof p.digest !== 'string') return refuse('the payload needs nonce and digest');
  const { digest, ...rest } = p;
  if (signDigest(rest) !== digest) return refuse('the payload digest does not match: nothing was run');
  if (!REQUIRED[mode](p)) return refuse(`the ${mode} payload is missing a required field`, p.nonce);
  let marker = null;
  if (mode === 'group') {
    marker = openMarker(p);
    if (marker.error) return refuse(marker.error, p.nonce);
    if (marker.replay !== undefined) { process.exitCode = 0; process.stdout.write(marker.replay); return; }
  }
  let result;
  try { result = mode === 'group' ? runGroup(p) : mode === 'read' ? runRead(p) : mode === 'procs' ? runProcs(p) : runCheck(p); } catch (e) { if (marker) { try { unlinkSync(marker.file); } catch { /* best effort */ } } return refuse(e.message, p.nonce); }
  if (marker) {
    const line = `${JSON.stringify({ ...result, digest: signDigest(result) })}\n`;
    const body = JSON.stringify({ nonce: p.nonce, digest: p.digest, pid: process.pid, output: line });
    const tmp = marker.file + '.' + process.pid + '.tmp'; // atomic: a replay never reads half a file
    try { writeFileSync(tmp, body); try { renameSync(tmp, marker.file); } catch { writeFileSync(marker.file, body); try { unlinkSync(tmp); } catch { /* */ } } } catch { /* the output is still printed; a replay then refuses: the marker has no output */ }
  }
  if (result.slicedRead) {
    const envs = sliceEnvelopes({ tool: TOOL, mode: 'read', nonce: p.nonce }, JSON.stringify(canon(result.slicedRead)));
    if (p.slice >= envs.length) return refuse(`slice ${p.slice} is out of range: the read has ${envs.length} slices (0 to ${envs.length - 1})`, p.nonce);
    process.exitCode = 0;
    process.stdout.write(`${JSON.stringify(envs[p.slice])}
`);
    return;
  }
  return out(result, 0);
}

let isMain = false;
try { isMain = !!process.argv[1] && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url)); } catch { /* not a script run */ }
if (isMain) cli(process.argv.slice(2));
