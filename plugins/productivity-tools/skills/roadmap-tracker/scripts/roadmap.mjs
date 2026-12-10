// roadmap CLI: deterministic events for the roadmap tracker (E3).
// Usage: node roadmap.mjs <command> <folder> [arguments] [--json]
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  parseRoadmapTexts, parseStatusSegments, decisionScope, releasedDeliverable, norm, idsIn, shasIn, blockLines, splitRow, stripNote, scanComments,
} from '../../../lib/roadmap-format.mjs';
import { applyEdits, serializeRow, splitLines } from '../../../lib/roadmap-edit.mjs';
import {
  loadRoadmap, createGitAdapter, checkRoadmap, compareVersions, FORMAT_VERSION, CHECKER_VERSION,
} from './check-roadmap.mjs';

export class Refusal extends Error {
  constructor(code, message, exitCode = 1) {
    super(message);
    this.code = code;
    this.exitCode = exitCode;
  }
}

const usage = (message) => new Refusal('usage', message, 2);

// Contrato do progress.json do coordinator que o tracker lê (lib/progress-state.mjs o escreve).
export const PROGRESS_CONTRACT = {
  schema: 'progress/1',
  fields: ['schema', 'plan.id', 'plan.roadmap', 'piece', 'run.status', 'finalGate.status', 'steps[].n', 'steps[].status', 'steps[].replacedBy', 'steps[].sha'],
  statuses: ['pending', 'launched', 'review-owed', 'pass', 'skip', 'skip-manual', 'waiting-manual', 'stopped'],
};

export const COMMAND_NAMES = [
  'status', 'brief', 'next-id', 'pending-decisions', 'verify-commit',
  'log', 'set-status', 'integrate', 'block-open', 'block-close', 'prune', 'refresh-checker',
  'add-decision', 'add-pending', 'inflight-add', 'inflight-remove', 'ratify', 'reject', 'close-from-state',
  'drop-pending', 'supersede', 'measurement', 'release', 'now',
];

// Options that take a value; `true` marks the ones that may repeat.
const VALUE_OPTIONS = {
  date: false, what: false, evidence: true, next: true, deliverable: false, sha: false, only: false,
  affects: false, unblocks: false, piece: false, since: false, how: false, note: false, owner: false,
  text: false, decision: false, scope: false, discarded: false, revisit: false, contradicts: false, amend: false, state: false, act: false,
  match: true, by: false, kind: false, detail: false, recorded: false, billed: false, status: false,
  package: false, 'package-state': false, environment: false, item: true, origin: false,
};
const FLAGS = ['json', 'help', 'dry-run'];

const HELP = `roadmap: deterministic events for the roadmap tracker

Usage: node roadmap.mjs <command> <folder> [arguments] [--json]

Read commands (write nothing):
  status [--deliverable E<n>] strategy version, state header, panel, blockers, now, pending, in flight (with the flag: strategy, header and that panel row only)
  brief                       cold-start summary of the folder
  next-id <DEC|BLQ|REQ|SRC|E> next unused identifier of that kind
  pending-decisions           executor decisions still pending, with scope and dependents
  verify-commit <sha>         whether the commit exists, is on the integration branch, and the refs that contain it

Write commands:
  log --deliverable <E<n>|-> --what <text> --evidence <ref> [--date]
  set-status <E<n>> <word> [--piece <label>] [--evidence <ref>]... [--next <text>] [--note <text>]
  integrate --sha <sha> [--only E<a>,E<b>] [--date]
  block-open --what <text> --affects E<a>[,E<b>] --unblocks <condition> [--piece <label>] [--since] [--evidence <ref>]
  block-close <BLQ-n> --how <text> [--evidence <ref>] [--next E<n>=<text>]...
  prune
  refresh-checker [--date]
  add-decision --deliverable <E<n>|-> --decision <text> --scope <local|contrato> [--discarded <t>] [--revisit <t>] [--contradicts <t>] [--act <id> | --origin <text>] [--date]
  add-pending --owner <owner> --text <text>
  inflight-add <branch> [--note <text>]
  inflight-remove <branch>
  ratify <DEC-NNN>... [--amend <text> --origin <text> [--revisit <t>]] [--date] [--what]   one log row per call; --amend only with one DEC
  reject <DEC-NNN> --decision <text> --origin <text> [--discarded <t>] [--revisit <t>] [--date] [--what]
  close-from-state <folder> --state <progress.json> [--dry-run]   close the deliverable of a completed coordinator state (on-branch), else lift it to plan
  drop-pending --match <text>... [--deliverable <E<n>|->] [--evidence <ref>]... [--what] [--date]   each --match is part of exactly one pending item
  supersede <DEC-NNN> --by <DEC-NNN> [--what] [--date]   mark an in-force decision superseded by a newer in-force one
  measurement --deliverable <E<n>|-> --kind <text> --detail <text> --evidence <ref>... [--recorded] [--billed] [--status] [--what] [--date]
  release --package <id> --deliverable E<a>[,E<b>] --sha <sha> [--package-state] [--environment] [--evidence <ref>]... [--what] [--date]
  now --item <text>...        replace the whole now list, in order; writes no log row, --json returns the previous items

Flags: --json (machine output, same exit code), --help; options take the next argument or --name=value.
Exit codes: 0 done or no-op; 1 refused by rule, nothing changed; 2 usage, read or write failure.
Commands: ${COMMAND_NAMES.join(', ')}`;

// ---------- arguments ----------

const isValueOption = (name) => Object.prototype.hasOwnProperty.call(VALUE_OPTIONS, name);

// `--name` or `--name=value`, split at the first "="; `inline` is undefined without one.
function splitOption(token) {
  const at = token.indexOf('=');
  return at < 0 ? { name: token.slice(2), inline: undefined } : { name: token.slice(2, at), inline: token.slice(at + 1) };
}

// Whether a token names a known option or flag, so it cannot be the value of the option before it.
function namesOption(token) {
  if (!token.startsWith('--')) return false;
  const { name } = splitOption(token);
  return FLAGS.includes(name) || isValueOption(name);
}

function parseArgs(argv) {
  const positional = [];
  const opts = {};
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const { name, inline } = splitOption(a);
      if (FLAGS.includes(name)) {
        if (inline !== undefined) throw usage(`flag --${name} takes no value`);
        flags[name] = true;
      } else if (isValueOption(name)) {
        let value = inline;
        if (value === undefined) {
          value = argv[i + 1];
          if (value === undefined || namesOption(value)) throw usage(`option --${name} needs a value`);
          i++;
        }
        if (VALUE_OPTIONS[name]) (opts[name] = opts[name] || []).push(value);
        else if (opts[name] !== undefined) throw usage(`option --${name} given more than once`);
        else opts[name] = value;
      } else {
        throw usage(`unknown option ${a}`);
      }
    } else {
      positional.push(a);
    }
  }
  return { positional, opts, flags };
}

function validDate(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

function localIsoDate() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// ---------- next-id ----------

const ID_KINDS = {
  DEC: { re: /\bDEC-(\d+)\b/g, fmt: (n) => `DEC-${String(n).padStart(3, '0')}` },
  BLQ: { re: /\bBLQ-(\d+)\b/g, fmt: (n) => `BLQ-${n}` },
  REQ: { re: /\bREQ-(\d+)\b/g, fmt: (n) => `REQ-${String(n).padStart(3, '0')}` },
  SRC: { re: /\bSRC-(\d+)\b/g, fmt: (n) => `SRC-${String(n).padStart(2, '0')}` },
  E: { re: /\bE(\d+)\b/g, fmt: (n) => `E${n}` },
};

function* walkFiles(dir) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    if (e.name === '.git' || e.name === 'node_modules') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* walkFiles(p);
    else if (e.isFile()) yield p;
  }
}

export function nextId(folder, strategyPath, kind) {
  const spec = ID_KINDS[kind];
  if (!spec) throw usage(`unknown identifier kind "${kind}" (use ${Object.keys(ID_KINDS).join(', ')})`);
  let max = 0;
  const scan = (file) => {
    let text;
    try {
      text = fs.readFileSync(file, 'utf8');
    } catch {
      return;
    }
    for (const m of text.matchAll(spec.re)) max = Math.max(max, Number(m[1]));
  };
  // The vendored checker at the folder root is code, not a record: an id quoted in one of its comments is not a used id (owner amendment to DEC-145).
  const vendored = path.resolve(folder, 'check-roadmap.mjs');
  for (const f of walkFiles(folder)) if (path.resolve(f) !== vendored) scan(f);
  if (strategyPath && fs.existsSync(strategyPath)) scan(strategyPath);
  return spec.fmt(max + 1);
}

// ---------- helpers ----------

const idOf = (cell) => (cell.match(/\bE\d+\b/) || [cell])[0];

function integrationRefs(git, cfg) {
  const local = cfg.integrationBranch;
  return [local, `origin/${local}`].filter((b) => git.branchExists(b));
}

function readPanel(roadmap, parsed) {
  const ds = roadmap.config.vocab.deliverableStatuses;
  return parsed.blocks.state.panel.rows.map((row) => ({
    id: idOf(row[0] || ''),
    segments: parseStatusSegments(row[1]).map((s) => ({
      label: s.label, word: s.word, position: ds.indexOf(s.word) + 1, note: s.note,
    })),
    evidence: row[2] || '',
    next: row[3] || '',
  }));
}

function stateHeader(roadmap) {
  const text = roadmap.files.state;
  if (typeof text !== 'string') return null;
  const line = norm(text).split('\n').find((l) => /^(?:Strategy|Estrat[eé]gia)\b/i.test(l.trim()));
  return line ? line.trim() : null;
}

function strategyVersion(parsed) {
  const v = parsed.version;
  return v ? { version: v._0 || null, date: v._1 || null } : null;
}

function nextIds(ctx) {
  const out = {};
  for (const k of Object.keys(ID_KINDS)) out[k] = nextId(ctx.folder, ctx.roadmap.strategyPath, k);
  return out;
}

export function pendingDecisions(ctx) {
  const { roadmap, parsed } = ctx;
  const v = roadmap.config.vocab;
  const releasedWords = v.releasedStatuses || ['released', 'measured'];
  const pos = (w) => v.deliverableStatuses.indexOf(w) + 1;
  const statusOf = new Map(readPanel(roadmap, parsed).map((p) => [p.id, p.segments.map((s) => s.word)]));
  const out = [];
  for (const row of parsed.blocks.decisions.decisions.rows) {
    if (row.length !== 9 || row[7] !== 'executor' || row[8] !== v.decisionPending) continue;
    const es = idsIn(row[2], /\bE\d+\b/g);
    const scope = decisionScope(row[3]);
    const dependents = parsed.cards
      .filter((c) => c.depends.some((d) => es.includes(d)))
      .filter((c) => (statusOf.get(c.id) || []).some((w) => pos(w) >= 2 && pos(w) <= 8))
      .map((c) => c.id);
    const released = releasedDeliverable(es, statusOf, releasedWords) !== undefined;
    out.push({
      id: row[0], deliverable: row[2], scope, startedDependents: scope === 'local' ? [] : dependents, released,
    });
  }
  return out;
}

// ---------- write transaction ----------

const WRITE_ORDER = ['decisions', 'state', 'measurements', 'log', 'checkerCopy'];

function roleFile(ctx, role) {
  if (role === 'checkerCopy') return { name: 'check-roadmap.mjs', file: path.join(ctx.folder, 'check-roadmap.mjs') };
  const name = ctx.roadmap.paths[role];
  if (typeof name !== 'string') throw usage(`this roadmap has no ${role} file`);
  return { name, file: path.resolve(ctx.folder, name) };
}

// Raw bytes of a roadmap file, read once per command; the transaction compares against them before writing.
function rawBuffer(ctx, role) {
  if (!ctx.raws.has(role)) {
    const { file } = roleFile(ctx, role);
    let buf;
    try {
      buf = fs.readFileSync(file);
    } catch (e) {
      if (role === 'checkerCopy' && e.code === 'ENOENT') buf = Buffer.alloc(0);
      else throw new Refusal('usage', `cannot read ${file}: ${e.code || e.message}`, 2);
    }
    const loaded = ctx.roadmap.files[role];
    if (typeof loaded === 'string' && norm(buf.toString('utf8')) !== loaded) {
      throw new Refusal('concurrent-change', `${roleFile(ctx, role).name} changed after it was loaded; nothing was written`, 1);
    }
    ctx.raws.set(role, buf);
  }
  return ctx.raws.get(role);
}

const rawText = (ctx, role) => rawBuffer(ctx, role).toString('utf8');

const problemKey = (p) => `${p.code}\u0000${p.file}\u0000${p.message}`;
const problemText = (p) => `${p.code} (${p.file}): ${p.message}`;

// On Windows an antivirus or indexer can hold a file for an instant: retry only those codes, 3 calls in total.
const TRANSIENT_CODES = ['EPERM', 'EBUSY', 'EACCES'];
const RETRY_WAITS_MS = [50, 100];

function retryTransient(fn) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return fn();
    } catch (e) {
      if (!TRANSIENT_CODES.includes(e.code) || attempt >= RETRY_WAITS_MS.length) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, RETRY_WAITS_MS[attempt]);
    }
  }
}

// changes: Map<role | 'checkerCopy', new raw text>. Applies the five guarantees of the spec, in order.
function commitWrites(ctx, changes) {
  const { roadmap, git } = ctx;
  if (roadmap.config.formatVersion > FORMAT_VERSION) {
    throw new Refusal('format-newer', `formatVersion ${roadmap.config.formatVersion} is newer than this CLI understands (${FORMAT_VERSION})`, 1);
  }
  const roles = [...WRITE_ORDER.filter((r) => changes.has(r)), ...[...changes.keys()].filter((r) => !WRITE_ORDER.includes(r))];
  const pending = [];
  for (const role of roles) {
    const next = changes.get(role);
    if (next === rawText(ctx, role)) continue; // no-op: not written, not listed
    pending.push({ role, next, ...roleFile(ctx, role) });
  }
  if (pending.length === 0) {
    ctx.changed = [];
    return;
  }
  // (b) the checker, before and after, in memory
  const files = { ...roadmap.files };
  for (const p of pending) if (p.role !== 'checkerCopy') files[p.role] = norm(p.next);
  const opts = { today: ctx.today };
  const before = new Set(checkRoadmap(roadmap, git, opts).map(problemKey));
  const fresh = checkRoadmap({ ...roadmap, files }, git, opts).filter((p) => !before.has(problemKey(p)));
  const freshErrors = fresh.filter((p) => p.severity === 'error');
  for (const p of fresh) if (p.severity !== 'error') ctx.warnings.push({ code: 'checker-warning', message: problemText(p) });
  if (freshErrors.length > 0) {
    const unpackaged = [...new Set(freshErrors.filter((p) => p.code === 'released-no-package').flatMap((p) => p.message.match(/^E\d+\b/) || []))];
    const hint = unpackaged.length ? `; run release for ${unpackaged.join(', ')} first (events/12-package-published.md)` : '';
    const foreign = freshErrors.some((p) => p.code === 'unknown-id')
      ? '; if it belongs to another roadmap, cite it without the hyphen and with its folder, as in "DEC 152 of roadmap-<folder>"'
      : '';
    throw new Refusal('checker-errors', `${freshErrors.map(problemText).join('; ')}${hint}${foreign}`, 1);
  }
  // (c) re-read and compare byte by byte
  for (const p of pending) {
    if (ctx.hooks.beforeWrite) ctx.hooks.beforeWrite(p.file);
    let now;
    try {
      now = fs.readFileSync(p.file);
    } catch (e) {
      if (e.code === 'ENOENT' && p.role === 'checkerCopy') now = Buffer.alloc(0);
      else throw new Refusal('concurrent-change', `${p.name} could not be re-read before writing: ${e.code || e.message}`, 1);
    }
    if (!now.equals(rawBuffer(ctx, p.role))) throw new Refusal('concurrent-change', `${p.name} changed while the command ran; nothing was written`, 1);
  }
  // (d) temporary file in the same folder, then rename, in the fixed order
  const written = [];
  for (const p of pending) {
    const tmp = `${p.file}.tmp-${process.pid}`;
    try {
      retryTransient(() => fs.writeFileSync(tmp, p.next));
      retryTransient(() => fs.renameSync(tmp, p.file));
      written.push(p.name);
    } catch (e) {
      try {
        fs.rmSync(tmp, { force: true });
      } catch { /* best effort */ }
      ctx.changed = written;
      throw new Refusal('write-failed', `could not write ${p.name} (${e.code || e.message}); already written: ${written.join(', ') || 'none'}`, 2);
    }
  }
  ctx.changed = written;
}

// Applies per-role edit lists to the raw files and commits them in one transaction.
function commitEdits(ctx, editsByRole) {
  const changes = new Map();
  for (const [role, edits] of editsByRole) changes.set(role, applyEdits(rawText(ctx, role), edits));
  commitWrites(ctx, changes);
}

const wrapTick = (v) => (v.includes('`') ? v : `\`${v}\``);

// The opening of a comment the parser reads as a block anchor. Inside a value it would open or close a block
// in the middle of a cell or list item; other comments and arrows are ordinary text.
const BLOCK_MARKER_RE = /<!--\s*\/?roadmap:/;

function refuseMarker(label, text) {
  if (text !== undefined && BLOCK_MARKER_RE.test(text)) {
    throw new Refusal('block-marker', `${label} contains a roadmap block marker ("<!-- roadmap:" or "<!-- /roadmap:"), which would break the block it is written into`);
  }
}

const sizeMessage = (label, max, length) => `${label} accepts up to ${max} characters; it has ${length}`;

function refuseBanned(ctx, label, text) {
  const lower = text.toLowerCase();
  for (const phrase of ctx.roadmap.config.vocab.bannedPhrases || []) {
    if (lower.includes(phrase.toLowerCase())) throw new Refusal('banned-phrase', `${label} contains the banned phrase "${phrase}"`);
  }
}

// `label` is the argument `what` came from and `added` the characters the CLI put around it.
function logRow(ctx, { deliverable, what, evidence, date, label = '--what', added = 0 }) {
  const cfg = ctx.roadmap.config;
  if (!/^(?:E\d+(?:,\s*E\d+)*|-)$/.test(deliverable)) throw usage(`--deliverable must be E<n> or "-", got "${deliverable}"`);
  refuseMarker(label, what);
  for (const e of evidence || []) refuseMarker('--evidence', e);
  if (what.length > cfg.limits.cellChars) throw new Refusal('cell-too-long', sizeMessage(label, cfg.limits.cellChars - added, what.length - added));
  refuseBanned(ctx, label, what);
  const ev = (evidence || []).map((e) => e.trim()).filter(Boolean).map(wrapTick).join(', ');
  if (!ev) throw new Refusal('evidence-missing', 'a log row needs evidence (--evidence <ref>)');
  if (ev.length > cfg.limits.cellChars) {
    throw new Refusal('cell-too-long', `${sizeMessage('--evidence', cfg.limits.cellChars, ev.length)} (counted with each reference in backticks, separated by commas)`);
  }
  const text = serializeRow([date, deliverable, what, ev]);
  const logText = rawText(ctx, 'log');
  const bl = blockLines(logText, 'log');
  if (!bl || bl.header === null) throw usage('log.md has no readable log table');
  const lines = logText.split(/\r\n|\r|\n/);
  const dateOf = (i) => ((splitRow(norm(lines[i]))[0] || '').match(/\d{4}-\d{2}-\d{2}/) || [])[0];
  const before = bl.rows.find((i) => (dateOf(i) || '') <= date && dateOf(i));
  if (before !== undefined) return { op: 'insertBefore', line: before, text };
  if (bl.rows.length > 0) return { op: 'insertAfter', line: bl.rows[bl.rows.length - 1], text };
  const isSep = (l) => {
    const r = splitRow(norm(l));
    return r.length > 0 && r.every((c) => /^:?-+:?$/.test(c));
  };
  let sep = bl.header;
  for (let i = bl.header + 1; i < bl.close; i++) if (isSep(lines[i])) { sep = i; break; }
  return { op: 'insertAfter', line: sep, text };
}

// Panel rows with the raw line index of each (state.md), aligned with the parsed rows.
function panelRows(ctx) {
  const bl = blockLines(rawText(ctx, 'state'), 'panel');
  const rows = ctx.parsed.blocks.state.panel.rows;
  if (!bl || bl.rows.length !== rows.length) throw usage('state.md panel block is not readable');
  return rows.map((cells, i) => ({ cells, line: bl.rows[i], id: idOf(cells[0] || '') }));
}

function segText(seg, word, note) {
  const noNote = stripNote(seg.raw);
  const tail = note !== undefined ? (note === '' ? '' : ` (${note})`) : seg.raw.slice(noNote.length);
  return `${seg.label ? `${seg.label}: ` : ''}${word}${tail}`;
}

// Appends the new items to an Evidence cell. A lone SHA is skipped when the cell already cites that
// commit in a shorter or longer form; any other item is skipped when its text is already there.
function mergeEvidence(existing, list) {
  const wrapped = list.map((e) => e.trim()).filter(Boolean).map(wrapTick);
  const e = (existing || '').trim();
  const base = e === '' || e === '-' ? [] : [e];
  for (const w of wrapped) {
    const text = base.join(', ');
    const sha = (w.match(/^`([0-9a-f]{7,40})`$/) || [])[1];
    const cited = sha ? shasIn(text).some((s) => s.startsWith(sha) || sha.startsWith(s)) : text.includes(w);
    if (!cited) base.push(w);
  }
  return base.length ? base.join(', ') : (existing || '-');
}

// New cells of a panel row after moving one segment to `word` (positions 1 to 8 of the vocabulary).
function setSegment(ctx, rowCells, { piece, word, evidence, next, note }) {
  const ds = ctx.roadmap.config.vocab.deliverableStatuses;
  const pos = ds.indexOf(word) + 1;
  if (pos < 1 || pos > 8) {
    throw new Refusal('status-not-allowed', `"${word}" is not a status set-status may write (positions 1 to 8: ${ds.slice(0, 8).join(', ')})`);
  }
  const segs = parseStatusSegments(rowCells[1]);
  const blocked = ds[8];
  const discarded = ds[9];
  let target = -1;
  if (piece === undefined) {
    if (segs.length > 1) throw new Refusal('segment-required', 'the row has several segments; name the one to change with --piece');
    target = segs.length === 1 ? 0 : -1;
  } else {
    target = segs.findIndex((s) => s.label === piece);
    if (target < 0 && segs.length === 1 && segs[0].label === '') {
      throw new Refusal('segment-required', `the row has a single unlabeled segment; --piece "${piece}" would not match it (omit --piece)`);
    }
  }
  let statusText;
  if (target >= 0) {
    const seg = segs[target];
    if (seg.word === blocked || seg.word === discarded) throw new Refusal('segment-locked', `segment "${seg.raw}" is ${seg.word}; set-status does not change it`);
    const cur = ds.indexOf(seg.word) + 1;
    if (pos < cur) throw new Refusal('status-backward', `"${word}" (position ${pos}) is earlier than the current "${seg.word}" (position ${cur})`);
    const changed = pos > cur || note !== undefined;
    const raws = segs.map((s) => s.raw);
    if (changed) raws[target] = segText(seg, word, note);
    statusText = raws.join('; ');
  } else {
    const fresh = `${piece !== undefined ? `${piece}: ` : ''}${word}${note ? ` (${note})` : ''}`;
    statusText = [...segs.map((s) => s.raw), fresh].join('; ');
  }
  const cells = [...rowCells];
  cells[1] = statusText;
  if (evidence && evidence.length) cells[2] = mergeEvidence(rowCells[2], evidence);
  if (next !== undefined) cells[3] = next;
  return cells;
}

const gitUsable = (git) => Boolean(git) && !git.unavailable;

function requireIntegrationRefs(ctx) {
  const { git } = ctx;
  if (!gitUsable(git)) {
    throw new Refusal('git-unavailable', git ? `git is unavailable (${git.reason})` : 'folder is not inside a git repository, so no commit can be shown on the integration branch');
  }
  const refs = integrationRefs(git, ctx.roadmap.config);
  if (refs.length === 0) {
    throw new Refusal('git-unavailable', `neither ${ctx.roadmap.config.integrationBranch} nor origin/${ctx.roadmap.config.integrationBranch} exists`);
  }
  return refs;
}

// ---------- blockers, prune and checker refresh (E3 T5) ----------

const normLines = (text) => norm(text).split('\n');

// Edit that appends a table row to a state.md block (after the last data row, or after the separator).
function appendRowEdit(ctx, name, text) {
  const bl = blockLines(rawText(ctx, 'state'), name);
  if (!bl || bl.header === null) throw usage(`state.md has no readable ${name} table`);
  if (bl.rows.length > 0) return { op: 'insertAfter', line: bl.rows[bl.rows.length - 1], text };
  return { op: 'insertAfter', line: bl.header + 1, text };
}

// Edit that appends a row to the table block `name` of any roadmap file (after the last data row, or
// after the separator). Without either one the row would have nowhere inside the block to go.
function appendTableRow(ctx, role, name, text) {
  const raw = rawText(ctx, role);
  const bl = blockLines(raw, name);
  const unreadable = () => usage(`${roleFile(ctx, role).name} has no readable ${name} table`);
  if (!bl || bl.header === null) throw unreadable();
  if (bl.rows.length > 0) return { op: 'insertAfter', line: bl.rows[bl.rows.length - 1], text };
  const lines = normLines(raw);
  for (let i = bl.header + 1; i < bl.close; i++) {
    const cells = splitRow(lines[i]);
    if (cells.every((c) => /^:?-+:?$/.test(c))) return { op: 'insertAfter', line: i, text };
  }
  throw unreadable();
}

// Same columns, per language, as the releases block the roadmap-planner scaffold writes.
const RELEASES_COLUMNS = {
  en: ['Package', 'Deliverables', 'State', 'Stamped SHA', 'Date', 'Environment'],
  pt: ['Pacote', 'Entregáveis', 'Estado', 'SHA carimbado', 'Data', 'Ambiente'],
};

// Edits that create the releases block at the end of state.md with its first row, after one blank line.
function newReleasesBlock(ctx, row) {
  const { lines } = splitLines(rawText(ctx, 'state'));
  const line = lines.length - 1;
  const cols = RELEASES_COLUMNS[ctx.lang];
  const block = ['<!-- roadmap:releases -->', serializeRow(cols), `|${cols.map(() => '---').join('|')}|`, row, '<!-- /roadmap:releases -->'];
  if (lines[line].text.trim() !== '') block.unshift('');
  return block.map((text) => ({ op: 'insertAfter', line, text }));
}

// The items of a state.md list block, with raw line range and text; null when the block is absent.
function listItems(ctx, name) {
  const bl = blockLines(rawText(ctx, 'state'), name);
  if (!bl) return null;
  const lines = normLines(rawText(ctx, 'state'));
  return { bl, items: bl.items.map((it) => ({ ...it, text: lines.slice(it.start, it.end + 1).join('\n') })) };
}

const ITEM_START_RE = /^(?:\d+[.)]|[-*+])\s+/;

// The lines of a list block that hold its list: all that are neither blank nor comment, indented or not. A
// comment that shares a line with such text goes whole, so no half comment stays behind.
function listLines(ctx, bl) {
  const lines = normLines(rawText(ctx, 'state'));
  const inner = lines.slice(bl.open + 1, bl.close).join('\n');
  const comments = scanComments(inner).filter((c) => !c.malformed);
  let visible = '';
  let at = 0;
  for (const c of comments) {
    visible += inner.slice(at, c.start) + inner.slice(c.start, c.after).replace(/[^\n]/g, '');
    at = c.after;
  }
  const taken = (visible + inner.slice(at)).split('\n').map((l) => l.trim() !== '');
  const lineAt = (pos) => inner.slice(0, pos).split('\n').length - 1;
  const spans = comments.map((c) => [lineAt(c.start), lineAt(c.after - 1) + 1]);
  for (let grew = true; grew;) {
    grew = false;
    for (const [from, to] of spans) {
      const part = taken.slice(from, to);
      if (part.includes(true) && part.includes(false)) {
        taken.fill(true, from, to);
        grew = true;
      }
    }
  }
  return taken.flatMap((yes, i) => (yes ? [{ line: bl.open + 1 + i, text: lines[bl.open + 1 + i] }] : []));
}

function blockerRows(ctx) {
  const bl = blockLines(rawText(ctx, 'state'), 'blockers');
  const rows = ctx.parsed.blocks.state.blockers.rows;
  if (!bl || bl.rows.length !== rows.length) throw usage('state.md blockers block is not readable');
  return rows.map((cells, i) => ({ cells, line: bl.rows[i], id: cells[0] }));
}

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const statusWordRe = (w) => new RegExp(`(?<![\\p{L}\\p{N}-])${escapeRegExp(w)}(?![\\p{L}\\p{N}-])`, 'u');

function restorePhrase(ctx, id, label, word) {
  const who = label ? `${id} (${label})` : id;
  return ctx.lang === 'pt' ? `restaura ${who} para ${word}` : `restores ${who} to ${word}`;
}

// Status word the "Unblocks when" cell says a blocked segment returns to (the reading of blocker-no-restore).
function readRestoreWord(ctx, unblocks, id, label) {
  const ds = ctx.roadmap.config.vocab.deliverableStatuses;
  const blocked = ds[8];
  const re = new RegExp(`(?<![\\p{L}\\p{N}-])${id}(?![\\p{L}\\p{N}])`, 'gu');
  const hits = [...unblocks.matchAll(re)];
  for (let k = hits.length - 1; k >= 0; k--) {
    let rest = unblocks.slice(hits[k].index + id.length);
    const lab = /^\s*\(([^)]*)\)/.exec(rest);
    if (label) {
      if (!lab || lab[1].trim() !== label) continue;
      rest = rest.slice(lab[0].length);
    } else if (lab && !ds.some((w) => statusWordRe(w).test(lab[1]))) {
      rest = rest.slice(lab[0].length);
    }
    const next = rest.search(/\bE\d+\b/);
    if (next >= 0) rest = rest.slice(0, next);
    let best = null;
    for (const w of ds) {
      if (w === blocked) continue;
      const m = statusWordRe(w).exec(rest);
      if (m && (best === null || m.index < best.index)) best = { index: m.index, word: w };
    }
    if (best) return best.word;
  }
  return null;
}

const CHECKER_PENDING_RE = /\bchecker\b.*\b(?:available|dispon[ií]vel)\b/i;

function pluginChecker() {
  const file = fileURLToPath(new URL('./check-roadmap.mjs', import.meta.url));
  return { file, buf: fs.readFileSync(file) };
}

function headerVersion(buf) {
  const m = /^﻿?\/\/ check-roadmap (\d+\.\d+\.\d+) format (\d+)/.exec(buf.toString('utf8').split(/\r?\n/, 1)[0]);
  return m ? m[1] : null;
}

// ---------- decisions, pending and in-flight (E3 T6) ----------

const collapse = (s) => norm(String(s)).replace(/\s+/g, ' ').trim();
const SCOPE_TAIL_RE = /\s*(?:Alcance|Scope):\s*(?:local|contrato|contract)\.?\s*$/i;
const stripScope = (s) => collapse(s).replace(SCOPE_TAIL_RE, '');
const withPeriod = (s) => (/[.!?]$/.test(s) ? s : `${s}.`);
const LIST_MARKER_RE = /^\s*(?:\d+[.)]|[-*+])\s+/;
const itemText = (it) => collapse(it.text.replace(LIST_MARKER_RE, ''));

// The origins a paid-spend gate accepts: the CLI never writes them, so that a spend row is the owner's own act.
export const SPEND_ORIGINS = Object.freeze(['dono', 'dono (delegado, opus)']);

// --origin says who decided, written as given in the Origin cell. `command` names the caller that requires it; falsy makes it optional.
function originArg(opts, command) {
  if (opts.origin === undefined) {
    if (command) throw new Refusal('origin-required', `${command} needs --origin <text>: who decided`, 2);
    return undefined;
  }
  const origin = collapse(opts.origin);
  if (origin === '') throw usage('--origin is empty');
  const lower = origin.toLowerCase();
  if (lower === 'executor') throw usage('--origin cannot be "executor": add-decision without --origin writes that row');
  if (SPEND_ORIGINS.includes(lower)) throw usage(`--origin cannot be "${origin}": spend rows are recorded by the owner in person`);
  return origin;
}

// A default --what too long for a cell is cut at the last space that leaves room for the ellipsis, so no id is split.
function fitWhat(ctx, text) {
  const max = ctx.roadmap.config.limits.cellChars;
  if (text.length <= max) return text;
  const space = text.lastIndexOf(' ', max - 1);
  return `${text.slice(0, space > 0 ? space : max - 1)}…`;
}

function checkCell(ctx, label, text) {
  refuseMarker(label, text);
  const max = ctx.roadmap.config.limits.cellChars;
  if (text.length > max) throw new Refusal('cell-too-long', sizeMessage(label, max, text.length));
}

function scopePhrase(ctx, scope) {
  const s = String(scope).trim().toLowerCase();
  if (s !== 'local' && s !== 'contrato' && s !== 'contract') throw usage(`--scope must be local or contrato (contract), got "${scope}"`);
  const word = s === 'local' ? 'local' : (ctx.lang === 'pt' ? 'contrato' : 'contract');
  return `${ctx.lang === 'pt' ? 'Alcance' : 'Scope'}: ${word}.`;
}

function deliverableArg(value) {
  if (!/^(?:E\d+|-)$/.test(value)) throw usage(`--deliverable must be E<n> or "-", got "${value}"`);
  return value;
}

// Decision rows with the raw line index of each (decisions.md), aligned with the parsed rows.
function decisionRows(ctx) {
  const bl = blockLines(rawText(ctx, 'decisions'), 'decisions');
  const rows = ctx.parsed.blocks.decisions.decisions.rows;
  if (!bl || bl.header === null || bl.rows.length !== rows.length) throw usage('decisions.md decisions block is not readable');
  return { bl, rows: rows.map((cells, i) => ({ cells, line: bl.rows[i] })) };
}

function appendDecisionEdit(bl, text) {
  return { op: 'insertAfter', line: bl.rows.length ? bl.rows[bl.rows.length - 1] : bl.header + 1, text };
}

// DEC ids cited in a text, with "DEC-a a DEC-b" / "DEC-a to DEC-b" ranges expanded to every id in between.
function decIdsIn(text) {
  const ids = new Set(idsIn(text, /\bDEC-\d+\b/g));
  for (const m of (text || '').matchAll(/\bDEC-(\d+)\s+(?:a|to)\s+DEC-(\d+)\b/gi)) {
    const [lo, hi] = [Number(m[1]), Number(m[2])];
    const width = Math.max(m[1].length, m[2].length);
    if (hi >= lo && hi - lo <= 1000) for (let n = lo; n <= hi; n++) ids.add(`DEC-${String(n).padStart(width, '0')}`);
  }
  return [...ids];
}

// Pending items that cite only decisions in `decs` go away; items citing others too stay and are reported.
function dropPendingFor(ctx, decs) {
  const set = new Set([].concat(decs));
  const pend = listItems(ctx, 'pending');
  const edits = [];
  if (!pend) return edits;
  for (const it of pend.items) {
    const cited = decIdsIn(it.text);
    if (!cited.some((d) => set.has(d))) continue;
    if (cited.every((d) => set.has(d))) edits.push({ op: 'remove', line: it.start, end: it.end });
    else ctx.warnings.push({ code: 'pending-multi-cite', message: `pending item cites ${cited.join(', ')}; left in place: ${collapse(it.text).slice(0, 80)}` });
  }
  return edits;
}

// The text of each pending item that the edits of dropPendingFor take out.
function removedItems(ctx, edits) {
  const lines = new Set(edits.map((e) => e.line));
  const pend = listItems(ctx, 'pending');
  return pend ? pend.items.filter((it) => lines.has(it.start)).map(itemText) : [];
}

function executorPending(ctx, dec) {
  if (!/^DEC-\d+$/.test(dec || '')) throw usage('expected exactly one DEC-<NNN>');
  const v = ctx.roadmap.config.vocab;
  const { bl, rows } = decisionRows(ctx);
  const row = rows.find((r) => r.cells[0] === dec);
  if (!row) throw new Refusal('not-found', `${dec} is not in the decisions block`);
  if (row.cells[7] !== 'executor') throw new Refusal('not-executor', `${dec} has origin "${row.cells[7]}"; only executor decisions are ratified or rejected here`);
  if (row.cells[8] !== v.decisionPending) throw new Refusal('not-pending', `${dec} has status "${row.cells[8]}", expected "${v.decisionPending}"`);
  return { bl, row };
}

const logDeliverable = (cell) => (/^(?:E\d+(?:,\s*E\d+)*|-)$/.test(cell) ? cell : '-');

function inflightRows(ctx) {
  const bl = blockLines(rawText(ctx, 'state'), 'inflight');
  const rows = ctx.parsed.blocks.state.inflight.rows;
  if (!bl || bl.header === null || bl.rows.length !== rows.length) throw usage('state.md inflight block is not readable');
  return { bl, rows: rows.map((cells, i) => ({ cells, line: bl.rows[i], branch: cells[0].replace(/`/g, '').trim() })) };
}

// ---------- commands ----------

// Passos efetivos: o último de cada cadeia replacedBy.
function effectiveSteps(steps) {
  const byN = new Map(steps.map((st) => [st.n, st]));
  const out = new Map();
  for (const st of steps) {
    let cur = st;
    const seen = new Set();
    while (cur && cur.replacedBy !== null && cur.replacedBy !== undefined && !seen.has(cur.n)) {
      seen.add(cur.n);
      cur = byN.get(cur.replacedBy) || { n: cur.replacedBy, status: 'missing', sha: null, replacedBy: null };
    }
    out.set(cur.n, cur);
  }
  return [...out.values()];
}

function realOrResolved(p) {
  try {
    return fs.realpathSync.native(p);
  } catch {
    return path.resolve(p);
  }
}

// Top folder of the repository that holds the roadmap folder; empty text when git cannot say.
function repoTop(ctx) {
  const r = spawnSync('git', ['-C', ctx.folder, 'rev-parse', '--show-toplevel'], { encoding: 'utf8' });
  return !r.error && r.status === 0 ? r.stdout.trim() : '';
}

const gitFailed = (what, r) => new Refusal('git-unavailable', `git ${what} failed: ${r.error ? r.error.code || r.error.message : (r.stderr || '').trim().split('\n')[0] || `exit ${r.status}`}`);

// The branch tips among `shas`: those that are not ancestors of another one. Every SHA must exist.
function independentTips(dir, shas) {
  if (shas.length === 0) return [];
  const r = spawnSync('git', ['-C', dir, 'merge-base', '--independent', ...shas], { encoding: 'utf8' });
  if (r.error || r.status !== 0) throw gitFailed('merge-base --independent', r);
  return r.stdout.split(/\s+/).filter((s) => /^[0-9a-f]{40}$/.test(s));
}

// Branches, remote branches and tags that contain `sha`; null when git cannot answer.
function refsContaining(dir, sha) {
  const r = spawnSync('git', ['-C', dir, 'for-each-ref', '--contains', sha, '--format=%(refname:short)', 'refs/heads', 'refs/remotes', 'refs/tags'], { encoding: 'utf8' });
  if (r.error || r.status !== 0) return null;
  return r.stdout.split(/\r?\n/).filter(Boolean);
}

// check-ignore exits 0 for ignored and 1 for not ignored; anything else is a failure.
function gitIgnores(topDir, rel) {
  const r = spawnSync('git', ['-C', topDir, 'check-ignore', '-q', '--', rel], { encoding: 'utf8' });
  if (r.error || (r.status !== 0 && r.status !== 1)) throw gitFailed('check-ignore', r);
  return r.status === 0;
}

const once = (fn) => {
  let value;
  return () => (value === undefined ? (value = fn()) : value);
};

const loneSha = (item) => (item.match(/^`([0-9a-f]{7,40})`$/) || [])[1];
// A "+K SHAs in|em `file`" evidence item; `own` is the file as cited, between backticks.
const isMarkerOf = (item, own) => /^\+\d+ SHAs (?:in|em) /.test(item) && item.endsWith(` ${own}`);
const samePrefix = (a, b) => a.startsWith(b) || b.startsWith(a);

// Evidence text of `existing` plus the new items, within cellChars. When the plain union is too long, long
// SHAs are cut to 12 hex; then the SHAs listed in a file of `covered()` (file -> SHAs read from it), except
// those of `keep()`, are replaced by a "+K SHAs in `file`" marker.
function fitEvidence(ctx, existing, refs, shas, covered, keep, label) {
  const max = ctx.roadmap.config.limits.cellChars;
  const merged = mergeEvidence(existing, [...refs, ...shas]);
  if (merged.length <= max) return merged;

  const seen = new Set();
  let items = merged
    .replace(/`([0-9a-f]{13,40})`/g, (all, sha) => (ctx.git.commitExists(sha) ? `\`${sha.slice(0, 12)}\`` : all))
    .split(', ')
    .filter((item) => {
      if (!loneSha(item)) return true;
      if (seen.has(item)) return false;
      seen.add(item);
      return true;
    });
  let text = items.join(', ');
  if (text.length <= max) return text;

  const files = covered();
  const kept = files.size ? keep() : [];
  for (const [file, listed] of files) {
    // a listed SHA that is a prefix of another listed one names the same commit
    const commits = [...new Set(listed)].filter((s, i, all) => !all.some((o) => o !== s && o.startsWith(s)));
    const hits = items.map((item) => {
      const sha = loneSha(item);
      return sha && !kept.some((k) => samePrefix(k, sha)) ? commits.find((c) => c.startsWith(sha)) : undefined;
    });
    const removed = new Set(hits.filter(Boolean));
    if (removed.size === 0) continue;
    const next = items.filter((item, i) => !hits[i]);
    const own = wrapTick(file);
    let count = removed.size;
    let at = next.findIndex((item) => isMarkerOf(item, own));
    if (at >= 0) {
      const visible = shasIn(next.join(', '));
      const hidden = commits.filter((c) => !visible.some((s) => samePrefix(s, c))).length;
      count = Math.min(Number(next[at].match(/\d+/)[0]) + removed.size, hidden);
    } else {
      at = next.indexOf(own);
      if (at < 0) at = next.length;
    }
    next[at] = `+${count} SHAs ${ctx.lang === 'pt' ? 'em' : 'in'} ${own}`;
    const candidate = next.filter((item) => item !== own);
    if (candidate.join(', ').length >= text.length) continue;
    items = candidate;
    text = items.join(', ');
    if (text.length <= max) return text;
  }
  throw new Refusal('cell-too-long', `${label} has ${text.length} characters, limit ${max}`);
}

// The coordinator state files cited between backticks in `cell`: file -> SHAs of its steps. Only a file
// git tracks counts, so a marker never points at a list that is not in the repository.
function citedStates(ctx, topDir, cell) {
  const out = new Map();
  if (!topDir) return out;
  for (const [, file] of cell.matchAll(/`([^`]+)`/g)) {
    if (!file.endsWith('.json') || out.has(file)) continue;
    const r = spawnSync('git', ['-C', topDir, '--literal-pathspecs', 'ls-files', '--error-unmatch', '--', file], { encoding: 'utf8' });
    if (r.error || r.status !== 0) continue;
    let state;
    try {
      state = JSON.parse(fs.readFileSync(path.resolve(topDir, file), 'utf8').replace(/^\uFEFF/, ''));
    } catch {
      continue;
    }
    if (!state || state.schema !== PROGRESS_CONTRACT.schema) continue;
    const steps = Array.isArray(state.steps) ? state.steps : [];
    out.set(file, steps.map((st) => st && st.sha).filter((x) => typeof x === 'string' && x !== '').map((x) => x.toLowerCase()));
  }
  return out;
}

function closeFromState(ctx) {
  const { opts, git } = ctx;
  if (ctx.args.length) throw usage('close-from-state takes options only');
  if (opts.state === undefined) throw usage('close-from-state needs --state <progress.json>');
  const stateFile = path.resolve(process.cwd(), opts.state);
  let state;
  try {
    state = JSON.parse(fs.readFileSync(stateFile, 'utf8').replace(/^\uFEFF/, ''));
  } catch (e) {
    throw new Refusal('usage', `cannot read ${opts.state}: ${e.code || String(e.message).split(/\r?\n/)[0]}`, 2);
  }
  if (!state || typeof state !== 'object' || state.schema !== PROGRESS_CONTRACT.schema) {
    throw new Refusal('state-schema', `schema is not ${PROGRESS_CONTRACT.schema}`);
  }
  if (!gitUsable(git)) throw new Refusal('git-unavailable', 'close-from-state needs a git repository to resolve plan.roadmap');
  const topDir = repoTop(ctx);
  const planRoadmap = state.plan && typeof state.plan.roadmap === 'string' ? state.plan.roadmap : '';
  if (!topDir || !planRoadmap
    || path.relative(realOrResolved(path.resolve(topDir, planRoadmap)), realOrResolved(ctx.folder)) !== '') {
    throw new Refusal('roadmap-mismatch', `plan.roadmap "${planRoadmap}" is not this folder`);
  }
  const id = state.plan.id;
  const row = panelRows(ctx).find((r) => r.id === id);
  if (!row) throw new Refusal('deliverable-unknown', `${id} is not in the panel`);
  const steps = Array.isArray(state.steps) ? state.steps : [];
  const piece = typeof state.piece === 'string' && state.piece !== '' ? state.piece : undefined;
  const reasons = [];
  if (!state.run || state.run.status !== 'completed') reasons.push(`run.status is "${state.run && state.run.status}", not completed`);
  if (!state.finalGate || state.finalGate.status !== 'pass') reasons.push(`finalGate.status is "${state.finalGate && state.finalGate.status}", not pass`);
  const effective = effectiveSteps(steps);
  for (const st of effective) {
    if (st.status !== 'pass' && st.status !== 'skip') reasons.push(`step ${st.n} is ${st.status}`);
  }
  const closed = reasons.length === 0;
  const ds = ctx.roadmap.config.vocab.deliverableStatuses;
  const word = closed ? ds[4] : ds[2];
  const dry = Boolean(ctx.flags && ctx.flags['dry-run']);
  ctx.result = { decision: closed ? 'closed' : 'not-closed', deliverable: id, piece: piece === undefined ? null : piece, word, reasons: closed ? [] : [reasons[0]], summarized: false };
  if (dry) {
    commitWrites(ctx, new Map());
    return;
  }
  if (closed) {
    const rel = path.relative(realOrResolved(topDir), realOrResolved(stateFile)).split(path.sep).join('/');
    const stateRef = rel && !rel.startsWith('..') ? rel : opts.state;
    const shas = [...new Set(effective.map((st) => st.sha).filter((x) => typeof x === 'string' && x !== ''))];
    for (const sha of shas) if (!git.commitExists(sha)) throw new Refusal('sha-missing', `commit ${sha} does not exist in this repository`);
    const short = [...new Set(shas.map((sha) => sha.slice(0, 12).toLowerCase()))];
    // Only a state file git would track can stand for the SHAs it lists.
    const covered = once(() => {
      const inside = rel && !rel.startsWith('..') && !path.isAbsolute(rel);
      return new Map(inside && !gitIgnores(topDir, rel) ? [[stateRef, shas.map((sha) => sha.toLowerCase())]] : []);
    });
    const keep = once(() => independentTips(topDir, shas));
    const cells = setSegment(ctx, row.cells, { piece, word });
    cells[2] = fitEvidence(ctx, row.cells[2], [stateRef], short, covered, keep, `${id} evidence`);
    const what = ctx.lang === 'pt'
      ? `${id}${piece ? ` (${piece})` : ''} fechada pelo estado do coordinator: plano concluído e portão final aprovado`
      : `${id}${piece ? ` (${piece})` : ''} closed from the coordinator state: plan completed, final gate passed`;
    const evidence = [fitEvidence(ctx, '', [stateRef], short, covered, keep, `${id} log evidence`)];
    const logEdit = logRow(ctx, { deliverable: id, what, evidence, date: ctx.today });
    commitEdits(ctx, new Map([['state', [{ op: 'replace', line: row.line, text: serializeRow(cells) }]], ['log', [logEdit]]]));
    // the recorded evidence points at this state file instead of listing SHAs: the caller must commit it too
    const own = wrapTick(stateRef);
    ctx.result.summarized = [cells[2], evidence[0]].some((text) => text.split(', ').some((item) => isMarkerOf(item, own)));
    return;
  }
  // Não fechado: só sobe para plan, nunca rebaixa nem grava a posição 6.
  const segs = parseStatusSegments(row.cells[1]);
  const idx = piece === undefined ? (segs.length === 1 ? 0 : -1) : segs.findIndex((sg) => sg.label === piece);
  const cur = idx >= 0 ? ds.indexOf(segs[idx].word) + 1 : 0;
  if (idx < 0 || cur < 1 || cur >= 3) {
    commitWrites(ctx, new Map());
    return;
  }
  const cells = setSegment(ctx, row.cells, { piece, word });
  commitEdits(ctx, new Map([['state', [{ op: 'replace', line: row.line, text: serializeRow(cells) }]]]));
}

const COMMANDS = {
  'close-from-state': closeFromState,

  status(ctx) {
    const { roadmap, parsed } = ctx;
    const b = parsed.blocks.state;
    const only = ctx.opts.deliverable;
    if (only !== undefined) {
      if (!/^E\d+$/.test(only)) throw usage(`--deliverable must be E<n>, got "${only}"`);
      const row = readPanel(roadmap, parsed).find((p) => p.id === only);
      if (!row) throw new Refusal('deliverable-unknown', `${only} is not in the panel`);
      ctx.result = { strategy: strategyVersion(parsed), stateHeader: stateHeader(roadmap), panel: [row] };
      return;
    }
    ctx.result = {
      strategy: strategyVersion(parsed),
      stateHeader: stateHeader(roadmap),
      panel: readPanel(roadmap, parsed),
      blockers: b.blockers.rows.map((r) => ({ id: r[0], blocker: r[1], affects: r[2], since: r[3], unblocksWhen: r[4] })),
      now: b.now.items,
      pending: b.pending.items,
      inflight: b.inflight.rows.map((r) => ({ branch: r[0], kind: r[1], note: r[2] })),
    };
  },

  brief(ctx) {
    const { roadmap, parsed, git } = ctx;
    const cfg = roadmap.config;
    const problems = checkRoadmap(roadmap, git);
    const errs = problems.filter((p) => p.severity === 'error');
    const warns = problems.filter((p) => p.severity !== 'error');
    let folderChecker = null;
    try {
      const first = fs.readFileSync(path.join(ctx.folder, 'check-roadmap.mjs'), 'utf8').split(/\r?\n/, 1)[0];
      const m = /^\/\/ check-roadmap (\d+\.\d+\.\d+) format (\d+)/.exec(first);
      folderChecker = m ? m[1] : null;
    } catch {
      folderChecker = null;
    }
    const byStatus = {};
    const panel = readPanel(roadmap, parsed);
    for (const p of panel) for (const s of p.segments) (byStatus[s.word] = byStatus[s.word] || []).push(p.id);
    ctx.result = {
      strategy: strategyVersion(parsed),
      formatVersion: cfg.formatVersion,
      checker: {
        folder: folderChecker,
        plugin: CHECKER_VERSION,
        stale: folderChecker === null ? true : compareVersions(CHECKER_VERSION, folderChecker) > 0,
        errors: errs.length,
        warnings: warns.length,
        errorCodes: [...new Set(errs.map((p) => p.code))],
        warningCodes: [...new Set(warns.map((p) => p.code))],
      },
      deliverablesByStatus: byStatus,
      openBlockers: parsed.blocks.state.blockers.rows.map((r) => r[0]),
      now: parsed.blocks.state.now.items,
      pendingCount: parsed.blocks.state.pending.items.length,
      nextIds: nextIds(ctx),
      pendingDecisions: pendingDecisions(ctx),
    };
  },

  'next-id'(ctx) {
    if (ctx.args.length !== 1) throw usage('next-id needs exactly one kind: DEC, BLQ, REQ, SRC or E');
    ctx.result = { id: nextId(ctx.folder, ctx.roadmap.strategyPath, ctx.args[0]) };
  },

  'pending-decisions'(ctx) {
    ctx.result = { decisions: pendingDecisions(ctx) };
  },

  'verify-commit'(ctx) {
    if (ctx.args.length !== 1) throw usage('verify-commit needs exactly one sha');
    const sha = ctx.args[0];
    const { git } = ctx;
    if (!git || git.unavailable) {
      const reason = !git ? 'folder is not inside a git repository' : `git unavailable: ${git.reason}`;
      ctx.result = { exists: null, integrated: null, containing: null, reason };
      return;
    }
    if (!/^[0-9a-fA-F]{4,64}$/.test(sha)) throw usage(`"${sha}" is not a commit sha`);
    const exists = git.commitExists(sha);
    const refs = integrationRefs(git, ctx.roadmap.config);
    const containing = exists ? refsContaining(ctx.folder, sha) : [];
    ctx.result = { exists, integrated: exists && refs.some((ref) => git.isAncestor(sha, ref)), refs, containing };
  },

  log(ctx) {
    const { opts } = ctx;
    if (ctx.args.length) throw usage('log takes options only');
    if (opts.deliverable === undefined) throw usage('log needs --deliverable <E<n>|->');
    if (opts.what === undefined) throw usage('log needs --what <text>');
    const edit = logRow(ctx, { deliverable: opts.deliverable, what: opts.what, evidence: opts.evidence, date: ctx.today });
    commitEdits(ctx, new Map([['log', [edit]]]));
    ctx.result = { date: ctx.today };
  },

  'set-status'(ctx) {
    const { opts, git } = ctx;
    if (ctx.args.length !== 2) throw usage('set-status needs <E<n>> <word>');
    const [id, word] = ctx.args;
    const row = panelRows(ctx).find((r) => r.id === id);
    if (!row) throw new Refusal('not-found', `${id} is not in the panel`);
    if (opts.piece !== undefined && /[;:()]/.test(opts.piece)) throw usage('--piece must not contain ";", ":", "(" or ")"');
    if (opts.note !== undefined && /[;)]/.test(opts.note)) throw usage('--note must not contain ";" or ")"');
    refuseMarker('--note', opts.note);
    refuseMarker('--next', opts.next);
    for (const e of opts.evidence || []) refuseMarker('--evidence', e);
    const cells = setSegment(ctx, row.cells, {
      piece: opts.piece, word, evidence: opts.evidence, next: opts.next, note: opts.note,
    });
    const ds = ctx.roadmap.config.vocab.deliverableStatuses;
    const pos = ds.indexOf(word) + 1;
    const oldShas = shasIn(row.cells[2]);
    const newShas = shasIn(cells[2]).filter((s) => !oldShas.includes(s));
    if (newShas.length && gitUsable(git)) {
      for (const s of newShas) if (!git.commitExists(s)) throw new Refusal('sha-missing', `commit ${s} does not exist in this repository`);
    }
    const statusChanged = cells[1] !== row.cells[1];
    if (pos >= 6 && statusChanged) {
      const refs = requireIntegrationRefs(ctx);
      const existing = shasIn(cells[2]).filter((s) => git.commitExists(s));
      if (!existing.some((s) => refs.some((ref) => git.isAncestor(s, ref)))) {
        throw new Refusal('sha-not-integrated', `no commit in Evidence (${existing.join(', ') || 'none'}) is an ancestor of ${refs.join(' or ')}; cite the SHA that entered it with --evidence`);
      }
    }
    ctx.result = { id, cells };
    if (cells.every((c, i) => c === row.cells[i])) {
      commitWrites(ctx, new Map());
      return;
    }
    commitEdits(ctx, new Map([['state', [{ op: 'replace', line: row.line, text: serializeRow(cells) }]]]));
  },

  integrate(ctx) {
    const { opts, git } = ctx;
    if (ctx.args.length) throw usage('integrate takes options only');
    if (opts.sha === undefined) throw usage('integrate needs --sha <sha>');
    const sha = opts.sha;
    if (!/^[0-9a-fA-F]{7,40}$/.test(sha)) throw usage(`"${sha}" is not a commit sha`);
    const refs = requireIntegrationRefs(ctx);
    if (!git.commitExists(sha)) throw new Refusal('sha-missing', `commit ${sha} does not exist in this repository`);
    if (!refs.some((ref) => git.isAncestor(sha, ref))) throw new Refusal('sha-not-integrated', `${sha} is not an ancestor of ${refs.join(' or ')}`);
    const cfg = ctx.roadmap.config;
    const ds = cfg.vocab.deliverableStatuses;
    const onBranch = ds[4];
    const integrated = ds[5];
    const only = opts.only === undefined ? null : opts.only.split(',').map((s) => s.trim()).filter(Boolean);
    const work = sha.toLowerCase().slice(0, 12); // the form written to Evidence and to the log
    const top = once(() => repoTop(ctx));
    const edits = [];
    const ids = [];
    for (const row of panelRows(ctx)) {
      if (only && !only.includes(row.id)) continue;
      const segs = parseStatusSegments(row.cells[1]);
      if (segs.length === 0 || !segs.every((s) => s.word === onBranch)) continue;
      const existing = shasIn(row.cells[2]).filter((s) => git.commitExists(s));
      if (existing.length === 0 || !existing.every((s) => refs.some((ref) => git.isAncestor(s, ref)))) continue;
      const cells = [...row.cells];
      cells[1] = segs.map((s) => segText(s, integrated)).join('; ');
      // the integration SHA descends from the others, so it stays out of the tips calculation
      cells[2] = fitEvidence(
        ctx, row.cells[2], [], [work],
        () => citedStates(ctx, top(), row.cells[2]),
        () => [work, ...independentTips(top(), existing)],
        `${row.id} evidence`,
      );
      edits.push({ op: 'replace', line: row.line, text: serializeRow(cells) });
      ids.push(row.id);
    }
    ctx.result = { integrated: ids, sha };
    if (ids.length === 0) {
      commitWrites(ctx, new Map());
      return;
    }
    const via = cfg.releaseBranch ? ` via ${cfg.releaseBranch}` : '';
    const list = ids.join(', ');
    const what = opts.what !== undefined
      ? opts.what
      : fitWhat(ctx, ctx.lang === 'pt' ? `${list} integrada(s) em ${cfg.integrationBranch}${via}` : `${list} integrated into ${cfg.integrationBranch}${via}`);
    const logEdit = logRow(ctx, { deliverable: list, what, evidence: [work], date: ctx.today });
    commitEdits(ctx, new Map([['state', edits], ['log', [logEdit]]]));
  },

  'block-open'(ctx) {
    const { opts } = ctx;
    if (ctx.args.length) throw usage('block-open takes options only');
    for (const k of ['what', 'affects', 'unblocks']) if (opts[k] === undefined) throw usage(`block-open needs --${k}`);
    checkCell(ctx, '--what', opts.what);
    // checked whole here: logRow only sees the log copy, which may be cut
    refuseBanned(ctx, '--what', opts.what);
    refuseMarker('--unblocks', opts.unblocks);
    const since = opts.since === undefined ? ctx.today : opts.since;
    if (!validDate(since)) throw usage(`--since must be a valid YYYY-MM-DD date, got "${opts.since}"`);
    const ids = [...new Set(opts.affects.split(',').map((s) => s.trim()).filter(Boolean))];
    if (ids.length === 0 || ids.some((s) => !/^E\d+$/.test(s))) throw usage(`--affects must be E<n>[,E<n>], got "${opts.affects}"`);
    const ds = ctx.roadmap.config.vocab.deliverableStatuses;
    const [blocked, discarded] = [ds[8], ds[9]];
    const blq = nextId(ctx.folder, ctx.roadmap.strategyPath, 'BLQ');
    const panel = panelRows(ctx);
    const stateEdits = [];
    const phrases = [];
    for (const id of ids) {
      const row = panel.find((r) => r.id === id);
      if (!row) throw new Refusal('not-found', `${id} is not in the panel`);
      const segs = parseStatusSegments(row.cells[1]);
      let target;
      if (opts.piece === undefined) {
        if (segs.length !== 1) throw new Refusal('segment-required', `${id} has ${segs.length} segments; name the one to block with --piece`);
        target = 0;
      } else {
        target = segs.findIndex((s) => s.label === opts.piece);
        if (target < 0) throw new Refusal('not-found', `${id} has no segment "${opts.piece}"`);
      }
      const seg = segs[target];
      if (seg.word === blocked || seg.word === discarded) throw new Refusal('segment-locked', `segment "${seg.raw}" is ${seg.word}; block-open does not change it`);
      const raws = segs.map((s) => s.raw);
      raws[target] = segText(seg, blocked, blq);
      const cells = [...row.cells];
      cells[1] = raws.join('; ');
      stateEdits.push({ op: 'replace', line: row.line, text: serializeRow(cells) });
      phrases.push(restorePhrase(ctx, id, seg.label, seg.word));
    }
    // as linhas inflight vivas que citam um afetado passam a dizer o bloqueio
    const { cellChars } = ctx.roadmap.config.limits;
    const citesAffected = new RegExp(`\\b(?:${ids.join('|')})\\b`);
    const mark = ctx.lang === 'pt' ? `bloqueado por ${blq}; ` : `blocked by ${blq}; `;
    for (const row of inflightRows(ctx).rows) {
      if (row.cells[1] !== ctx.roadmap.config.vocab.branchLive || !citesAffected.test(row.cells[2])) continue;
      const cells = [...row.cells];
      cells[2] = `${mark}${cells[2]}`.slice(0, cellChars);
      stateEdits.push({ op: 'replace', line: row.line, text: serializeRow(cells) });
    }
    const unblocks = `${opts.unblocks.replace(/[\s;.]+$/, '')}; ${phrases.join('; ')}`;
    stateEdits.push(appendRowEdit(ctx, 'blockers', serializeRow([blq, opts.what, ids.join(', '), since, unblocks])));
    // the blocker cell keeps the whole text; only the prefixed copy in the log is cut
    const what = fitWhat(ctx, ctx.lang === 'pt' ? `${blq} aberto: ${opts.what}` : `${blq} opened: ${opts.what}`);
    const evidence = opts.evidence && opts.evidence.length ? opts.evidence : ['state.md'];
    const logEdit = logRow(ctx, { deliverable: ids.join(', '), what, evidence, date: ctx.today });
    commitEdits(ctx, new Map([['state', stateEdits], ['log', [logEdit]]]));
    ctx.result = { id: blq, affects: ids };
  },

  'block-close'(ctx) {
    const { opts } = ctx;
    if (ctx.args.length !== 1 || !/^BLQ-\d+$/.test(ctx.args[0])) throw usage('block-close needs exactly one BLQ-<n>');
    if (opts.how === undefined) throw usage('block-close needs --how <text>');
    const blq = ctx.args[0];
    const blocker = blockerRows(ctx).find((r) => r.id === blq);
    if (!blocker) throw new Refusal('not-found', `${blq} is not in the blockers block`);
    const panel = panelRows(ctx);
    const nexts = new Map();
    for (const n of opts.next || []) {
      const m = /^(E\d+)=([\s\S]+)$/.exec(n);
      if (!m) throw usage(`--next must be E<n>=<text>, got "${n}"`);
      refuseMarker('--next', m[2]);
      if (!panel.some((r) => r.id === m[1])) throw new Refusal('not-found', `${m[1]} is not in the panel`);
      nexts.set(m[1], m[2]);
    }
    const blockedWord = ctx.roadmap.config.vocab.deliverableStatuses[8];
    const citeRe = new RegExp(`\\b${blq}\\b`);
    const stateEdits = [];
    const affected = [];
    for (const row of panel) {
      const segs = parseStatusSegments(row.cells[1]);
      const hit = segs.filter((s) => s.word === blockedWord && citeRe.test(s.note));
      if (hit.length === 0 && !nexts.has(row.id)) continue;
      const raws = segs.map((s) => s.raw);
      for (const seg of hit) {
        const word = readRestoreWord(ctx, blocker.cells[4] || '', row.id, seg.label);
        if (!word) throw new Refusal('restore-unreadable', `"Unblocks when" of ${blq} does not say which status ${row.id}${seg.label ? ` (${seg.label})` : ''} returns to`);
        raws[segs.indexOf(seg)] = segText(seg, word, '');
      }
      const cells = [...row.cells];
      cells[1] = raws.join('; ');
      if (nexts.has(row.id)) cells[3] = nexts.get(row.id);
      if (hit.length) affected.push(row.id);
      if (cells.some((c, i) => c !== row.cells[i])) stateEdits.push({ op: 'replace', line: row.line, text: serializeRow(cells) });
    }
    stateEdits.push({ op: 'remove', line: blocker.line });
    const donot = listItems(ctx, 'donot');
    if (donot) {
      for (const it of donot.items) {
        const blqs = idsIn(it.text, /\bBLQ-\d+\b/g);
        if (blqs.length === 1 && blqs[0] === blq && idsIn(it.text, /\bDEC-\d+\b/g).length === 0) stateEdits.push({ op: 'remove', line: it.start, end: it.end });
      }
    }
    // the note prefix block-open wrote comes off; any other citation of the blocker is still refused below
    const marks = [`bloqueado por ${blq}; `, `blocked by ${blq}; `];
    for (const row of inflightRows(ctx).rows) {
      const mark = marks.find((m) => row.cells[2].startsWith(m));
      if (!mark) continue;
      const cells = [...row.cells];
      cells[2] = cells[2].slice(mark.length);
      stateEdits.push({ op: 'replace', line: row.line, text: serializeRow(cells) });
    }
    const cited = [];
    normLines(applyEdits(rawText(ctx, 'state'), stateEdits)).forEach((l, i) => {
      if (citeRe.test(l)) cited.push(`${ctx.roadmap.paths.state}:${i + 1}`);
    });
    const cp = ctx.roadmap.files.criticalPath;
    if (typeof cp === 'string') {
      normLines(cp).forEach((l, i) => {
        if (citeRe.test(l)) cited.push(`${ctx.roadmap.paths.criticalPath}:${i + 1}`);
      });
    }
    if (cited.length) throw new Refusal('blocker-cited', `${blq} is still cited in ${cited.join(', ')}; rewrite that text and run block-close again`);
    const prefix = ctx.lang === 'pt' ? `${blq} resolvido: ` : `${blq} closed: `;
    const evidence = opts.evidence && opts.evidence.length ? opts.evidence : ['state.md'];
    const logEdit = logRow(ctx, {
      deliverable: affected.length ? affected.join(', ') : '-', what: `${prefix}${opts.how}`, evidence, date: ctx.today, label: '--how', added: prefix.length,
    });
    commitEdits(ctx, new Map([['state', stateEdits], ['log', [logEdit]]]));
    ctx.result = { id: blq, restored: affected };
  },

  prune(ctx) {
    if (ctx.args.length) throw usage('prune takes options only');
    const v = ctx.roadmap.config.vocab;
    const edits = [];
    const removed = { inflight: [], donot: [] };
    const inflight = blockLines(rawText(ctx, 'state'), 'inflight');
    const irows = ctx.parsed.blocks.state.inflight.rows;
    if (!inflight || inflight.rows.length !== irows.length) throw usage('state.md inflight block is not readable');
    irows.forEach((cells, i) => {
      if (cells[1] === v.branchDeleted) {
        edits.push({ op: 'remove', line: inflight.rows[i] });
        removed.inflight.push(cells[0]);
      }
    });
    const donot = listItems(ctx, 'donot');
    if (donot) {
      const open = new Set(ctx.parsed.blocks.state.blockers.rows.map((r) => r[0]));
      const superseded = new Set(ctx.parsed.blocks.decisions.decisions.rows
        .filter((r) => String(r[r.length - 1]).startsWith(v.decisionSupersededBy)).map((r) => r[0]));
      for (const it of donot.items) {
        const blqs = idsIn(it.text, /\bBLQ-\d+\b/g);
        const decs = idsIn(it.text, /\bDEC-\d+\b/g);
        if (blqs.length + decs.length === 0) continue;
        if (blqs.some((b) => open.has(b)) || decs.some((d) => !superseded.has(d))) continue;
        edits.push({ op: 'remove', line: it.start, end: it.end });
        removed.donot.push([...blqs, ...decs].join(', '));
      }
    }
    ctx.result = { removed };
    commitEdits(ctx, new Map([['state', edits]]));
  },

  'refresh-checker'(ctx) {
    if (ctx.args.length) throw usage('refresh-checker takes options only');
    const plugin = pluginChecker();
    const folderBuf = rawBuffer(ctx, 'checkerCopy');
    const old = folderBuf.length ? headerVersion(folderBuf) : null;
    if (old !== null && compareVersions(CHECKER_VERSION, old) <= 0) {
      ctx.result = { refreshed: false, reason: 'up-to-date', folder: old, plugin: CHECKER_VERSION };
      commitWrites(ctx, new Map());
      return;
    }
    const pt = ctx.lang === 'pt';
    let errorCount = 0;
    let internal = false;
    try {
      errorCount = checkRoadmap(ctx.roadmap, ctx.git).filter((p) => p.severity === 'error').length;
    } catch {
      internal = true;
    }
    const state = rawText(ctx, 'state');
    const lines = normLines(state);
    const pend = listItems(ctx, 'pending');
    const existing = pend ? pend.items.filter((it) => CHECKER_PENDING_RE.test(it.text)) : [];
    const edits = [];
    if (errorCount > 0 || internal) {
      const tail = internal
        ? (pt ? 'erro interno, ver saída' : 'internal error, see output')
        : (pt ? `${errorCount} erros a corrigir` : `${errorCount} errors to fix`);
      const body = pt ? `(mantenedor) checker ${CHECKER_VERSION} disponível: ${tail}` : `(maintainer) checker ${CHECKER_VERSION} available: ${tail}`;
      if (!pend) throw usage('state.md has no readable pending block');
      if (existing.length) {
        const first = existing[0];
        const marker = (/^\s*(?:\d+[.)]|[-*+])\s+/.exec(lines[first.start]) || ['- '])[0];
        edits.push({ op: 'replace', line: first.start, text: `${marker}${body}` });
        if (first.end > first.start) edits.push({ op: 'remove', line: first.start + 1, end: first.end });
      } else if (pend.items.length) {
        edits.push({ op: 'insertAfter', line: pend.items[pend.items.length - 1].end, text: `- ${body}` });
      } else {
        edits.push({ op: 'insertAfter', line: pend.bl.open, text: `- ${body}` });
      }
      ctx.result = { refreshed: false, reason: internal ? 'internal-error' : 'checker-errors', errors: errorCount, plugin: CHECKER_VERSION };
      commitEdits(ctx, new Map([['state', edits]]));
      return;
    }
    const text = plugin.buf.toString('utf8');
    if (!Buffer.from(text, 'utf8').equals(plugin.buf)) throw new Refusal('write-failed', `${plugin.file} is not valid UTF-8; cannot copy it byte for byte`, 2);
    const changes = new Map([['checkerCopy', text]]);
    for (const it of existing) edits.push({ op: 'remove', line: it.start, end: it.end });
    if (edits.length) changes.set('state', applyEdits(state, edits));
    const what = pt ? `checker atualizado ${old || 'ausente'} -> ${CHECKER_VERSION}` : `checker updated ${old || 'none'} -> ${CHECKER_VERSION}`;
    const logEdit = logRow(ctx, { deliverable: '-', what, evidence: ['check-roadmap.mjs'], date: ctx.today });
    changes.set('log', applyEdits(rawText(ctx, 'log'), [logEdit]));
    ctx.result = { refreshed: true, from: old, to: CHECKER_VERSION };
    commitWrites(ctx, changes);
  },

  'add-decision'(ctx) {
    const { opts } = ctx;
    if (ctx.args.length) throw usage('add-decision takes options only');
    for (const k of ['deliverable', 'decision', 'scope']) if (opts[k] === undefined) throw usage(`add-decision needs --${k}`);
    const deliverable = deliverableArg(opts.deliverable);
    const base = withPeriod(stripScope(opts.decision));
    if (base === '.') throw usage('--decision is empty');
    // --act names the act (a ruling) the row records; its marker sits before the scope phrase, so SCOPE_TAIL_RE still matches.
    const { act } = opts;
    if (act !== undefined && !/^[A-Za-z0-9_.-]+$/.test(act)) throw usage(`--act takes letters, digits, ".", "_" and "-", got "${act}"`);
    if (act !== undefined && opts.origin !== undefined) throw usage('--origin cannot be used with --act');
    const origin = originArg(opts, false);
    const marker = act === undefined ? '' : ` [${act}]`;
    const text = `${base}${marker} ${scopePhrase(ctx, opts.scope)}`;
    const discarded = opts.discarded !== undefined ? collapse(opts.discarded) : 'none stated';
    const { bl, rows } = decisionRows(ctx);
    const mine = rows.filter((r) => r.cells[7] === 'executor' && r.cells[2] === deliverable);
    const sameText = (r) => withPeriod(stripScope(r.cells[3])) === base;
    const v = ctx.roadmap.config.vocab;
    let dup;
    // with --origin only a row still in force is a repeat: deciding again what was superseded is a new decision
    if (origin !== undefined) dup = rows.find((r) => r.cells[7] === origin && r.cells[2] === deliverable && r.cells[8] === v.decisionInForce && sameText(r));
    else if (act === undefined) dup = mine.find(sameText);
    else {
      // An unmarked row, in any position, is the same ruling when the text is the same, or when it is a cut one (<body> [...] <source>)
      // with the same suffix whose body starts with the new body (40+ characters) up to a word boundary. It stays unmarked.
      const unmarked = mine.filter((r) => !/\[[A-Za-z0-9_.-]+\]$/.test(stripScope(r.cells[3])));
      const cut = (s) => {
        const t = withPeriod(stripScope(s));
        const at = t.lastIndexOf(' [...] ');
        return at < 0 ? null : { body: t.slice(0, at), suffix: t.slice(at) };
      };
      const fresh = cut(base);
      const sameCut = (r) => {
        const old = cut(r.cells[3]);
        return old !== null && old.suffix === fresh.suffix && `${old.body} `.startsWith(`${fresh.body} `);
      };
      dup = mine.find((r) => stripScope(r.cells[3]) === base + marker) || unmarked.find(sameText)
        || (fresh && fresh.body.length >= 40 ? unmarked.find(sameCut) : undefined);
    }
    if (dup) {
      ctx.result = { id: dup.cells[0], existing: true };
      commitWrites(ctx, new Map());
      return;
    }
    // A new text for an act whose row is still pending rewrites that row; a decided row stays and the text gets its own DEC.
    const open = act !== undefined && mine.find((r) => r.cells[8] === v.decisionPending && stripScope(r.cells[3]).endsWith(marker));
    if (open) {
      const cells = [...open.cells];
      cells[3] = text;
      cells[4] = discarded;
      if (opts.contradicts !== undefined) cells[5] = collapse(opts.contradicts);
      if (opts.revisit !== undefined) cells[6] = collapse(opts.revisit);
      cells.forEach((c, i) => checkCell(ctx, `decision cell ${i + 1}`, c));
      commitEdits(ctx, new Map([['decisions', [{ op: 'replace', line: open.line, text: serializeRow(cells) }]]]));
      ctx.result = { id: open.cells[0], existing: true };
      return;
    }
    const id = nextId(ctx.folder, ctx.roadmap.strategyPath, 'DEC');
    const cells = [
      id, ctx.today, deliverable, text, discarded,
      opts.contradicts !== undefined ? collapse(opts.contradicts) : '-',
      opts.revisit !== undefined ? collapse(opts.revisit) : '-',
      ...(origin === undefined ? ['executor', v.decisionPending] : [origin, v.decisionInForce]),
    ];
    cells.forEach((c, i) => checkCell(ctx, `decision cell ${i + 1}`, c));
    commitEdits(ctx, new Map([['decisions', [appendDecisionEdit(bl, serializeRow(cells))]]]));
    ctx.result = { id, existing: false };
  },

  'add-pending'(ctx) {
    const { opts } = ctx;
    if (ctx.args.length) throw usage('add-pending takes options only');
    if (opts.owner === undefined) throw usage('add-pending needs --owner <owner>');
    if (opts.text === undefined) throw usage('add-pending needs --text <text>');
    const owner = collapse(opts.owner);
    if (owner === '') throw new Refusal('owner-missing', 'a pending item needs an owner (--owner <owner>)');
    const text = collapse(opts.text);
    // an empty item is skipped, not refused: the commands queued after it in the same record still run
    if (text === '') {
      ctx.warnings.push({ code: 'pending-empty', message: 'empty pending text; nothing written' });
      ctx.result = { item: null, skipped: 'empty-text' };
      commitWrites(ctx, new Map());
      return;
    }
    const item = `(${owner}) ${text}`;
    checkCell(ctx, 'pending item', item);
    const pend = listItems(ctx, 'pending');
    if (!pend) throw usage('state.md has no readable pending block');
    const marker = /^\s*(?:\d+[.)]|[-*+])\s+/;
    ctx.result = { item };
    const normPending = (s) => collapse(s).toLowerCase();
    if (pend.items.some((it) => normPending(it.text.replace(marker, '')) === normPending(item))) {
      commitWrites(ctx, new Map());
      return;
    }
    const edit = pend.items.length
      ? { op: 'insertAfter', line: pend.items[pend.items.length - 1].end, text: `- ${item}` }
      : { op: 'insertAfter', line: pend.bl.open, text: `- ${item}` };
    commitEdits(ctx, new Map([['state', [edit]]]));
  },

  'inflight-add'(ctx) {
    const { opts } = ctx;
    if (ctx.args.length !== 1) throw usage('inflight-add needs exactly one <branch>');
    const branch = ctx.args[0];
    const v = ctx.roadmap.config.vocab;
    const { bl, rows } = inflightRows(ctx);
    const row = rows.find((r) => r.branch === branch);
    ctx.result = { branch };
    if (row) {
      if (row.cells[1] === v.branchLive) {
        commitWrites(ctx, new Map());
        return;
      }
      refuseMarker('--note', opts.note);
      const cells = [...row.cells];
      cells[1] = v.branchLive;
      if (opts.note !== undefined) cells[2] = collapse(opts.note);
      commitEdits(ctx, new Map([['state', [{ op: 'replace', line: row.line, text: serializeRow(cells) }]]]));
      return;
    }
    const cells = [branch, v.branchLive, opts.note !== undefined ? collapse(opts.note) : '-'];
    cells.forEach((c) => checkCell(ctx, 'in-flight cell', c));
    const line = bl.rows.length ? bl.rows[bl.rows.length - 1] : bl.header + 1;
    commitEdits(ctx, new Map([['state', [{ op: 'insertAfter', line, text: serializeRow(cells) }]]]));
  },

  'inflight-remove'(ctx) {
    if (ctx.args.length !== 1) throw usage('inflight-remove needs exactly one <branch>');
    const branch = ctx.args[0];
    const row = inflightRows(ctx).rows.find((r) => r.branch === branch);
    ctx.result = { branch };
    if (!row) {
      commitWrites(ctx, new Map());
      return;
    }
    commitEdits(ctx, new Map([['state', [{ op: 'remove', line: row.line }]]]));
  },

  ratify(ctx) {
    const { opts } = ctx;
    const decs = ctx.args;
    if (decs.length < 1) throw usage('ratify needs at least one DEC-<NNN>');
    if (new Set(decs).size !== decs.length) throw usage('ratify got a repeated DEC-<NNN>');
    if (opts.amend !== undefined && decs.length !== 1) throw usage('--amend works with exactly one DEC-<NNN>');
    if (opts.revisit !== undefined && opts.amend === undefined) throw usage('--revisit needs --amend');
    if (opts.origin !== undefined && opts.amend === undefined) throw usage('--origin needs --amend');
    const origin = opts.amend === undefined ? undefined : originArg(opts, 'ratify --amend');
    const v = ctx.roadmap.config.vocab;
    const pt = ctx.lang === 'pt';
    const found = decs.map((dec) => ({ dec, ...executorPending(ctx, dec) })); // any refusal here writes nothing
    const { bl } = found[0];
    const edits = new Map();
    const decisionEdits = found.map(({ row }) => {
      const cells = [...row.cells];
      cells[8] = v.decisionInForce;
      return { op: 'replace', line: row.line, text: serializeRow(cells) };
    });
    let amendment = null;
    if (opts.amend !== undefined) {
      const { dec, row } = found[0];
      const text = collapse(opts.amend);
      if (text === '') throw usage('--amend is empty');
      amendment = nextId(ctx.folder, ctx.roadmap.strategyPath, 'DEC');
      const fresh = [
        amendment, ctx.today, row.cells[2],
        pt ? `Emenda do dono a ${dec}, ao ratificá-la: ${text}` : `Owner amendment to ${dec}, on ratifying it: ${text}`,
        pt ? `O texto original de ${dec}.` : `The original text of ${dec}.`,
        '-',
        opts.revisit !== undefined ? collapse(opts.revisit) : '-',
        origin, v.decisionInForce,
      ];
      fresh.forEach((c, i) => checkCell(ctx, `decision cell ${i + 1}`, c));
      decisionEdits.push(appendDecisionEdit(bl, serializeRow(fresh)));
    }
    edits.set('decisions', decisionEdits);
    const nums = decs.map((d) => +d.slice(4));
    const consecutive = decs.length > 2 && nums.every((n, i) => i === 0 || n === nums[i - 1] + 1);
    const cite = decs.length === 1 ? decs[0] : consecutive ? `${decs[0]} ${pt ? 'a' : 'to'} ${decs[decs.length - 1]}` : decs.join(', ');
    const what = opts.what !== undefined ? opts.what
      : fitWhat(ctx, pt ? `${cite} ${decs.length === 1 ? 'ratificada' : 'ratificadas'} pelo dono` : `${cite} ratified by the owner`);
    const ds = [...new Set(found.flatMap(({ row }) => idsIn(row.cells[2], /\bE\d+\b/g)))];
    const deliverable = ds.length ? ds.join(', ') : '-';
    edits.set('log', [logRow(ctx, { deliverable: logDeliverable(deliverable), what, evidence: [ctx.roadmap.paths.decisions], date: ctx.today })]);
    const stateEdits = dropPendingFor(ctx, decs);
    if (stateEdits.length) edits.set('state', stateEdits);
    commitEdits(ctx, edits);
    ctx.result = { ids: decs, ...(decs.length === 1 ? { id: decs[0] } : {}), ...(amendment ? { amendment } : {}) };
  },

  reject(ctx) {
    const { opts } = ctx;
    if (ctx.args.length !== 1) throw usage('reject needs exactly one DEC-<NNN>');
    if (opts.decision === undefined) throw usage('reject needs --decision <text>');
    const origin = originArg(opts, 'reject');
    const dec = ctx.args[0];
    const { bl, row } = executorPending(ctx, dec);
    const text = collapse(opts.decision);
    if (text === '') throw usage('--decision is empty');
    const v = ctx.roadmap.config.vocab;
    const pt = ctx.lang === 'pt';
    const id = nextId(ctx.folder, ctx.roadmap.strategyPath, 'DEC');
    const fresh = [
      id, ctx.today, row.cells[2], text,
      opts.discarded !== undefined ? collapse(opts.discarded) : (pt ? `a escolha do executor em ${dec}` : `the executor's choice in ${dec}`),
      '-',
      opts.revisit !== undefined ? collapse(opts.revisit) : '-',
      origin, v.decisionInForce,
    ];
    fresh.forEach((c, i) => checkCell(ctx, `decision cell ${i + 1}`, c));
    const old = [...row.cells];
    old[8] = `${v.decisionSupersededBy} ${id}`;
    const what = opts.what !== undefined ? opts.what : (pt ? `${dec} rejeitada pelo dono; ${id} a substitui` : `${dec} rejected by the owner; ${id} supersedes it`);
    const stateEdits = dropPendingFor(ctx, [dec]);
    const dropped = removedItems(ctx, stateEdits);
    const logEdit = logRow(ctx, { deliverable: logDeliverable(row.cells[2]), what, evidence: [ctx.roadmap.paths.decisions], date: ctx.today });
    const edits = new Map([
      ['decisions', [{ op: 'replace', line: row.line, text: serializeRow(old) }, appendDecisionEdit(bl, serializeRow(fresh))]],
      ['log', [logEdit]],
    ]);
    if (stateEdits.length) edits.set('state', stateEdits);
    commitEdits(ctx, edits);
    ctx.result = { id, supersedes: dec, dropped };
  },

  'drop-pending'(ctx) {
    const { opts } = ctx;
    if (ctx.args.length) throw usage('drop-pending takes options only');
    const matches = (opts.match || []).map(collapse);
    if (matches.length === 0) throw usage('drop-pending needs --match <text>');
    if (matches.includes('')) throw usage('--match is empty');
    const deliverable = deliverableArg(opts.deliverable === undefined ? '-' : opts.deliverable);
    const pend = listItems(ctx, 'pending');
    if (!pend) throw usage('state.md has no readable pending block');
    const texts = pend.items.map(itemText);
    const chosen = new Set();
    for (const m of matches) {
      const hits = texts.flatMap((text, i) => (text.includes(m) ? [i] : []));
      if (hits.length === 0) throw new Refusal('not-found', `no pending item contains "${m}"`);
      if (hits.length > 1) {
        throw new Refusal('ambiguous', `"${m}" is in ${hits.length} pending items: ${hits.map((i) => `"${texts[i].slice(0, 80)}"`).join('; ')}`);
      }
      if (chosen.has(hits[0])) throw usage(`two --match name the same pending item: "${texts[hits[0]].slice(0, 80)}"`);
      chosen.add(hits[0]);
    }
    const picked = [...chosen].sort((a, b) => a - b);
    const dropped = picked.map((i) => texts[i]);
    const pt = ctx.lang === 'pt';
    const lead = dropped.length === 1
      ? (pt ? 'pendência retirada' : 'pending item dropped')
      : `${dropped.length} ${pt ? 'pendências retiradas' : 'pending items dropped'}`;
    const what = opts.what !== undefined ? opts.what : fitWhat(ctx, `${lead}: ${dropped.join('; ')}`);
    const evidence = opts.evidence && opts.evidence.length ? opts.evidence : [ctx.roadmap.paths.state];
    const logEdit = logRow(ctx, { deliverable, what, evidence, date: ctx.today });
    const stateEdits = picked.map((i) => ({ op: 'remove', line: pend.items[i].start, end: pend.items[i].end }));
    commitEdits(ctx, new Map([['state', stateEdits], ['log', [logEdit]]]));
    ctx.result = { dropped };
  },

  supersede(ctx) {
    const { opts } = ctx;
    const [dec] = ctx.args;
    const { by } = opts;
    if (ctx.args.length !== 1 || !/^DEC-\d+$/.test(dec)) throw usage('supersede needs exactly one DEC-<NNN>');
    if (by === undefined || !/^DEC-\d+$/.test(by)) throw usage('supersede needs --by <DEC-NNN>');
    if (dec === by) throw usage(`${dec} cannot supersede itself`);
    const { rows } = decisionRows(ctx);
    const [old, next] = [dec, by].map((id) => {
      const row = rows.find((r) => r.cells[0] === id);
      if (!row) throw new Refusal('not-found', `${id} is not in the decisions block`);
      return row;
    });
    const v = ctx.roadmap.config.vocab;
    const status = old.cells[8] || '';
    const superseded = `${v.decisionSupersededBy} ${by}`;
    ctx.result = { id: by, supersedes: dec, dropped: [] };
    if (status === superseded) {
      commitWrites(ctx, new Map());
      return;
    }
    if (Number(by.slice(4)) <= Number(dec.slice(4))) throw new Refusal('order', `${by} is not newer than ${dec}`);
    if (next.cells[8] !== v.decisionInForce) throw new Refusal('superseding-not-in-force', `${by} has status "${next.cells[8]}", expected "${v.decisionInForce}"`);
    if (status.startsWith(v.decisionSupersededBy)) throw new Refusal('already-superseded', `${dec} already has status "${status}"`);
    if (status !== v.decisionInForce) {
      const hint = old.cells[7] === 'executor' && status === v.decisionPending ? `; reject a pending executor decision with: reject <folder> ${dec} --decision <text> --origin <text>` : '';
      throw new Refusal('not-in-force', `${dec} has status "${status}", expected "${v.decisionInForce}"${hint}`);
    }
    const cells = [...old.cells];
    cells[8] = superseded;
    const stateEdits = dropPendingFor(ctx, [dec]);
    const dropped = removedItems(ctx, stateEdits);
    ctx.result.dropped = dropped;
    const pt = ctx.lang === 'pt';
    const n = dropped.length;
    const count = n === 0 ? '' : `; ${n} ${pt ? (n === 1 ? 'pendência retirada' : 'pendências retiradas') : `pending item${n === 1 ? '' : 's'} dropped`}`;
    const what = opts.what !== undefined ? opts.what : fitWhat(ctx, `${pt ? `${dec} substituída por ${by}` : `${dec} superseded by ${by}`}${count}`);
    const logEdit = logRow(ctx, { deliverable: logDeliverable(old.cells[2]), what, evidence: [ctx.roadmap.paths.decisions], date: ctx.today });
    const edits = new Map([['decisions', [{ op: 'replace', line: old.line, text: serializeRow(cells) }]], ['log', [logEdit]]]);
    if (stateEdits.length) edits.set('state', stateEdits);
    commitEdits(ctx, edits);
  },

  measurement(ctx) {
    const { opts } = ctx;
    if (ctx.args.length) throw usage('measurement takes options only');
    if (ctx.roadmap.files.measurements === null) {
      throw new Refusal('measurements-disabled', 'files.measurements is null in roadmap.config.json; enabling the file is the owner\'s call');
    }
    for (const k of ['deliverable', 'kind', 'detail']) if (opts[k] === undefined) throw usage(`measurement needs --${k}`);
    const deliverable = deliverableArg(opts.deliverable);
    const [kind, detail] = ['kind', 'detail'].map((k) => {
      const text = collapse(opts[k]);
      if (text === '') throw usage(`--${k} is empty`);
      return text;
    });
    // a value nobody supplied is a dash, never an estimate
    const given = (k) => (opts[k] === undefined ? '' : collapse(opts[k])) || '-';
    const row = [ctx.today, deliverable, kind, detail, given('recorded'), given('billed'), given('status')];
    row.forEach((c, i) => checkCell(ctx, `measurement cell ${i + 1}`, c));
    const edit = appendTableRow(ctx, 'measurements', 'measurements', serializeRow(row));
    const what = opts.what !== undefined ? opts.what
      : (ctx.lang === 'pt' ? `medição ${kind} registrada para ${deliverable}` : `${kind} recorded for ${deliverable}`);
    const logEdit = logRow(ctx, { deliverable, what, evidence: opts.evidence, date: ctx.today });
    commitEdits(ctx, new Map([['measurements', [edit]], ['log', [logEdit]]]));
    ctx.result = { row };
  },

  release(ctx) {
    const { opts, git } = ctx;
    if (ctx.args.length) throw usage('release takes options only');
    for (const k of ['package', 'deliverable', 'sha']) if (opts[k] === undefined) throw usage(`release needs --${k}`);
    const pkg = collapse(opts.package);
    if (pkg === '') throw usage('--package is empty');
    const ids = opts.deliverable.split(',').map((s) => s.trim()).filter(Boolean);
    if (ids.length === 0 || ids.some((s) => !/^E\d+$/.test(s))) throw usage(`--deliverable must be E<n>[,E<n>], got "${opts.deliverable}"`);
    if (new Set(ids).size !== ids.length) throw usage(`--deliverable repeats an id: "${opts.deliverable}"`);
    const sha = opts.sha.toLowerCase(); // the checker only reads lowercase SHAs
    // shasIn is the checker's reading of the cell (7 to 40 hex): a SHA it skips would never be verified
    if (shasIn(`\`${sha}\``)[0] !== sha) throw usage(`"${opts.sha}" is not a commit sha of 7 to 40 hexadecimal characters`);
    if (gitUsable(git) && !git.commitExists(sha)) throw new Refusal('sha-unknown', `commit ${sha} does not exist in this repository`);
    const panelRows = readPanel(ctx.roadmap, ctx.parsed);
    const panel = new Set(panelRows.map((p) => p.id));
    for (const id of ids) if (!panel.has(id)) throw new Refusal('deliverable-unknown', `${id} is not in the panel`);
    const hasBlock = Boolean(blockLines(rawText(ctx, 'state'), 'releases'));
    if (!hasBlock) {
      // an opener that cannot be read is not a missing block: creating one would leave two
      const { present, malformed } = ctx.parsed.blocks.state.releases;
      if (present || malformed) {
        throw new Refusal('releases-missing', 'the <!-- roadmap:releases --> block in state.md is broken (no closer, or a malformed marker); nothing was written. Repair the block, then run release again');
      }
      // a new block starts with this package only: any other released deliverable would need a row nobody can invent
      const releasedWords = ctx.roadmap.config.vocab.releasedStatuses || ['released', 'measured'];
      const others = panelRows
        .filter((p) => !ids.includes(p.id) && p.segments.some((s) => releasedWords.includes(s.word)))
        .map((p) => p.id);
      if (others.length) {
        throw new Refusal('releases-missing', `state.md has no releases block and these deliverables are already released: ${others.join(', ')}; nothing was written. Add the block by hand with one row per released deliverable, citing the evidence (events/12-package-published.md), then run release again`);
      }
    }
    const environment = opts.environment === undefined ? '' : collapse(opts.environment);
    const state = opts['package-state'] === undefined ? '' : collapse(opts['package-state']);
    // whole, because the log text that carries them may be cut before the phrase
    refuseBanned(ctx, '--environment', environment);
    refuseBanned(ctx, '--package-state', state);
    const row = [pkg, ids.join(' '), state || '-', `\`${sha}\``, ctx.today, environment || '-'];
    row.forEach((c, i) => checkCell(ctx, `releases cell ${i + 1}`, c));
    const text = serializeRow(row);
    const bare = (cell) => (cell || '').replace(/`/g, '').trim();
    const existing = hasBlock ? ctx.parsed.blocks.state.releases.rows.filter((r) => bare(r[0]) === bare(pkg)) : [];
    ctx.result = hasBlock ? { row } : { row, blockCreated: true };
    if (existing.length) {
      if (!existing.some((r) => serializeRow(r) === text)) {
        throw new Refusal('package-exists', `package ${pkg} is already in the releases block with a different row: ${serializeRow(existing[0])}`);
      }
      commitWrites(ctx, new Map());
      return;
    }
    const stateEdits = hasBlock ? [appendTableRow(ctx, 'state', 'releases', text)] : newReleasesBlock(ctx, text);
    const pt = ctx.lang === 'pt';
    const published = pt ? `pacote ${pkg} publicado` : `package ${pkg} published`;
    const what = opts.what !== undefined ? opts.what
      : fitWhat(ctx, `${published}${environment ? ` ${pt ? 'em' : 'to'} ${environment}` : ''}`);
    const evidence = opts.evidence && opts.evidence.length ? opts.evidence : [sha];
    const logEdit = logRow(ctx, { deliverable: ids.join(', '), what, evidence, date: ctx.today });
    commitEdits(ctx, new Map([['state', stateEdits], ['log', [logEdit]]]));
  },

  now(ctx) {
    if (ctx.args.length) throw usage('now takes options only');
    const items = (ctx.opts.item || []).map(collapse);
    if (items.length === 0) throw usage('now needs --item <text>');
    if (items.includes('')) throw usage('--item is empty');
    const max = ctx.roadmap.config.limits.nowItems;
    if (items.length > max) throw new Refusal('now-limit', `Now would have ${items.length} items, limit ${max}`);
    items.forEach((t, i) => checkCell(ctx, `now item ${i + 1}`, t));
    const bl = blockLines(rawText(ctx, 'state'), 'now');
    if (!bl) throw usage('state.md has no readable now block');
    const old = listLines(ctx, bl);
    const previous = [];
    for (const { text } of old) {
      if (previous.length === 0 || ITEM_START_RE.test(text)) previous.push([text]);
      else previous[previous.length - 1].push(text);
    }
    const edits = [
      ...old.map(({ line }) => ({ op: 'remove', line })),
      ...items.map((t, i) => ({ op: 'insertAfter', line: bl.open, text: `${i + 1}. ${t}` })),
    ];
    ctx.result = { now: items, previous: previous.map((group) => itemText({ text: group.join('\n') })) };
    commitEdits(ctx, new Map([['state', edits]]));
  },
};

export { COMMANDS };

// ---------- run ----------

function emptyOutput(command, folder) {
  return {
    tool: 'roadmap', command, folder, changed: [], result: {}, errors: [], warnings: [],
    summary: { errors: 0, warnings: 0, exitCode: 0 },
  };
}

function finish(output, exitCode) {
  output.summary = { errors: output.errors.length, warnings: output.warnings.length, exitCode };
  return { exitCode, output: orderKeys(output) };
}

function orderKeys(o) {
  return {
    tool: o.tool, command: o.command, folder: o.folder, changed: o.changed, result: o.result,
    errors: o.errors, warnings: o.warnings, summary: o.summary,
  };
}

export function run(argv, io = {}) {
  const cwd = io.cwd || process.cwd();
  let command = '';
  let folderArg = '';
  let ctx = null;
  const output = emptyOutput('', '');
  try {
    const { positional, opts, flags } = parseArgs(argv);
    command = positional[0] || '';
    output.command = command;
    if (flags.help || command === 'help' || command === '') {
      output.command = 'help';
      output.result = { commands: COMMAND_NAMES, text: HELP };
      return finish(output, 0);
    }
    if (!COMMAND_NAMES.includes(command) || !COMMANDS[command]) throw usage(`unknown command "${command}" (see --help)`);
    // refused before the folder is read: every other command would ignore the flag and write
    if (flags['dry-run'] && command !== 'close-from-state') throw usage('--dry-run is accepted only by close-from-state; nothing was written');
    if (positional.length < 2) throw usage(`${command} needs a roadmap folder`);
    folderArg = positional[1];
    const folder = path.resolve(cwd, folderArg);
    output.folder = folder;
    const args = positional.slice(2);
    let date = io.today || localIsoDate();
    if (opts.date !== undefined) {
      if (!validDate(opts.date)) throw usage(`--date must be a valid YYYY-MM-DD date, got "${opts.date}"`);
      date = opts.date;
    }
    if (!fs.existsSync(path.join(folder, 'roadmap.config.json'))) {
      throw new Refusal('not-found', `no roadmap.config.json in ${folder}`, 2);
    }
    let roadmap;
    try {
      roadmap = loadRoadmap(folder);
    } catch (e) {
      throw usage(String((e && e.message) || e).replace(/^config:\s*/, ''));
    }
    if (roadmap.config.formatVersion > FORMAT_VERSION) {
      throw new Refusal('format-newer', `formatVersion ${roadmap.config.formatVersion} is newer than this CLI understands (${FORMAT_VERSION}); refresh the plugin`, 1);
    }
    const git = createGitAdapter(folder);
    const warnings = [];
    if (!git) warnings.push({ code: 'no-git', message: 'folder is not inside a git repository; commit checks are skipped' });
    else if (git.unavailable) warnings.push({ code: 'no-git', message: `git is unavailable (${git.reason}); commit checks are skipped` });
    const parsed = parseRoadmapTexts({ strategy: roadmap.strategy, files: roadmap.files });
    const lang = String(roadmap.config.language || '').toLowerCase().startsWith('pt') ? 'pt' : 'en';
    ctx = {
      folder, args, opts, flags, roadmap, parsed, git, lang, today: date, result: {}, warnings, hooks: io.hooks || {}, raws: new Map(), changed: [],
    };
    if (ctx.hooks.afterLoad) ctx.hooks.afterLoad(folder);
    COMMANDS[command](ctx);
    output.result = ctx.result;
    output.changed = ctx.changed || [];
    output.warnings = ctx.warnings;
    return finish(output, 0);
  } catch (e) {
    if (ctx) {
      output.changed = ctx.changed || [];
      output.warnings = ctx.warnings;
    }
    if (e instanceof Refusal) {
      output.errors.push({ code: e.code, message: e.message });
      return finish(output, e.exitCode);
    }
    output.errors.push({ code: 'usage', message: String((e && e.message) || e).split('\n')[0] });
    return finish(output, 2);
  }
}

const errorLine = (e) => `ERROR ${e.code}: ${e.message}`;

export function formatText(output) {
  const lines = [];
  if (output.command === 'help' && output.result && output.result.text) lines.push(output.result.text);
  for (const f of output.changed) lines.push(`changed ${f}`);
  for (const e of output.errors) lines.push(errorLine(e));
  for (const w of output.warnings) lines.push(`WARN ${w.code}: ${w.message}`);
  const { id, ids, existing } = output.result || {};
  if (id) lines.push(`id ${id}${existing === true ? ' (existing)' : ''}`);
  if (ids && ids.length > 1) lines.push(`ids ${ids.join(', ')}`);
  // the codes go in the last line too, so they survive a caller that keeps only that one
  const codes = output.errors.length ? ` [${[...new Set(output.errors.map((e) => e.code))].join(', ')}]` : '';
  lines.push(`roadmap ${output.command}: changed ${output.changed.length} file(s), ${output.errors.length} error(s)${codes}, ${output.warnings.length} warning(s)`);
  return lines.join('\n');
}

function isMain() {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync.native(process.argv[1]) === fs.realpathSync.native(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isMain()) {
  const argv = process.argv.slice(2);
  const { exitCode, output } = run(argv);
  if (argv.includes('--json')) {
    console.log(JSON.stringify(output, null, 2));
  } else {
    const readResult = output.command !== 'help' && output.changed.length === 0 && output.errors.length === 0
      && output.result && Object.keys(output.result).length > 0;
    if (readResult) console.log(JSON.stringify(output.result, null, 2));
    console.log(formatText(output));
    if (exitCode !== 0) for (const e of output.errors) console.error(errorLine(e));
  }
  process.exitCode = exitCode;
}
