#!/usr/bin/env node
// Preflight for the roadmap-release skill: validates (or derives) release.config.json
// and checks permission rules. It writes only two things: the permission declaration (--declare-permissions),
// in the git common dir (--forget-permissions removes it), and rerere.enabled in the repository config (recheck).
// It never writes a Claude setting or a file of the working tree.
import { readFileSync, existsSync, readdirSync, statSync, lstatSync, writeFileSync, renameSync, rmSync, unlinkSync, realpathSync } from 'node:fs';
import { join, resolve, isAbsolute, relative, sep, dirname, posix, win32 } from 'node:path';
import { homedir } from 'node:os';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { pendingDecisions } from '../../roadmap-tracker/scripts/roadmap.mjs';
import { loadRoadmap, checkRoadmap, createGitAdapter } from '../../roadmap-tracker/scripts/check-roadmap.mjs';
import { norm, parseRoadmapTexts, parseStatusSegments, EXECUTABLE_KINDS, idsIn, shasIn } from '../../../lib/roadmap-format.mjs';
import { canon, fnv1a, sliceEnvelopes } from '../../../lib/plan-digest.mjs';
import { parseAuthorizeExternal } from '../../../lib/external-auth.mjs';
import { readDataBlock } from '../../../lib/data-block.mjs';

const KINDS = ['exit', 'tests'];

const asList = (v) => (v == null || v === '' ? [] : Array.isArray(v) ? v : [v]);

export function validateReleaseConfig(cfg) {
  const errors = [];
  if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) return ['config must be a JSON object'];
  if (typeof cfg.projectContext !== 'string') errors.push('projectContext must be a string');
  if (typeof cfg.install !== 'string') errors.push('install must be a string');
  for (const f of ['setup', 'beforeEvidence']) {
    if (cfg[f] != null && !asList(cfg[f]).every((c) => typeof c === 'string')) errors.push(`${f} must be a string or a list of strings`);
  }
  if (cfg.taskReview != null) {
    if (typeof cfg.taskReview !== 'object' || Array.isArray(cfg.taskReview)) errors.push('taskReview must be an object');
    else {
      for (const k of Object.keys(cfg.taskReview)) {
        if (k === 'single') errors.push('taskReview.single was removed: the per-task review always runs the spec and quality loops; delete the key from release.config.json');
        else if (k !== 'restricted') errors.push(`taskReview.${k} is not a supported key (only taskReview.restricted)`);
        else if (cfg.taskReview[k] != null && typeof cfg.taskReview[k] !== 'boolean') errors.push('taskReview.restricted must be a boolean');
      }
    }
  }
  if (cfg.finalReview != null) {
    if (typeof cfg.finalReview !== 'object' || Array.isArray(cfg.finalReview)) errors.push('finalReview must be an object');
    else {
      for (const k of Object.keys(cfg.finalReview)) if (k !== 'adversarial' && k !== 'singleWave') errors.push(`finalReview.${k} is not a supported key (only finalReview.adversarial and finalReview.singleWave)`);
      for (const k of ['adversarial', 'singleWave']) if (cfg.finalReview[k] != null && typeof cfg.finalReview[k] !== 'boolean') errors.push(`finalReview.${k} must be a boolean`);
    }
  }
  const locks = Array.isArray(cfg.locks) ? cfg.locks : [];
  if (cfg.locks != null && !Array.isArray(cfg.locks)) errors.push('locks must be a list of names');
  if (locks.includes('merge')) errors.push('locks cites the reserved lock name: merge (the workflow always owns it)');
  if (!Array.isArray(cfg.gates) || cfg.gates.length === 0) {
    errors.push('gates must be a non-empty list');
    return errors;
  }
  const seen = new Set();
  cfg.gates.forEach((g, i) => {
    const at = `gates[${i}]`;
    if (!g || typeof g !== 'object') { errors.push(`${at} must be an object`); return; }
    if (typeof g.name !== 'string' || !g.name) errors.push(`${at}.name is required`);
    else {
      if (g.restricted === true && /\s/.test(g.name)) errors.push(`${at}.name must not contain spaces: ${g.name} (a restricted gate becomes an authorizeExternal item)`);
      if (seen.has(g.name)) errors.push(`${at}.name duplicate: ${g.name}`);
      else seen.add(g.name);
    }
    if (typeof g.cmd !== 'string' || !g.cmd.trim()) errors.push(`${at}.cmd is required`);
    const system = typeof g.cmd === 'string' ? proseEnvironment(g.cmd) : null;
    if (system) errors.push(`${at}.cmd carries its environment in prose ("${system}" outside quotes): put only the command in the Command column (or cmd) and the system in the Environment column; quote the word if it is an argument`);
    if (!KINDS.includes(g.kind)) errors.push(`${at}.kind must be one of ${KINDS.join(', ')}`);
    if (g.restricted != null && typeof g.restricted !== 'boolean') errors.push(`${at}.restricted must be a boolean`);
    for (const l of asList(g.needsLock)) {
      if (l === 'merge') { errors.push(`${at}.needsLock cites the reserved lock name: merge`); continue; }
      if (!locks.includes(l)) errors.push(`${at}.needsLock cites undeclared lock: ${l}`);
    }
  });
  if (cfg.gates.every((g) => g && g.restricted === true)) errors.push('every gate is restricted: the preflight needs at least one gate that is not restricted (on one row of the gates table, leave no restriction mark and make both its Environment and When cells free: empty, a dash or a local mark such as local; or set restricted to false in release.config.json)');
  return errors;
}

// Columns are read by position (ID, Command, Environment, When, Baseline); header words are ignored.
// A row with another number of columns is skipped and reported in `warnings`.
export function parseGatesTable(markdown, warnings = []) {
  const g = parseRoadmapTexts({ strategy: String(markdown || ''), files: {} }).blocks.strategy.gates;
  if (!g.present || !g.closed || g.malformed > 0) return [];
  return g.rows.filter((r) => {
    if (r.length === 1 && r[0] === '') return false;
    if (r.length !== 5) {
      warnings.push(`gates table row "${r[0] || '(empty)'}" has ${r.length} columns, expected 5 (ID, Command, Environment, When, Baseline): row skipped, so that gate is missing from the derived config (write a pipe inside a cell as \\|)`);
      return false;
    }
    return !['', '-', '—'].includes(r[1]);
  }).map(([ID, Command, Environment, When, Baseline]) => ({ ID, Command, Environment, When, Baseline }));
}

// Reads a roadmap folder (config, strategy, state files) and returns the same structure as the checker's parseRoadmap.
export function readRoadmapStructure(folder) {
  const read = (p) => readFileSync(p, 'utf8').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const config = JSON.parse(read(join(folder, 'roadmap.config.json')));
  const strategy = read(resolve(folder, config.strategy));
  const files = {};
  for (const [role, name] of Object.entries(config.files || {})) files[role] = name === null ? null : read(resolve(folder, name));
  return parseRoadmapTexts({ strategy, files });
}

// A derived gate is a tests gate only when its command names a test runner: anything else has no test count to read.
const TEST_RUNNER = /\b(jest|vitest|mocha|ava|pytest|tox|phpunit|rspec|ctest|playwright|cypress)\b|\bnode\s+--test\b|\b(npm|pnpm|yarn|bun|make|go|cargo|dotnet|mvn|gradle|gradlew|deno|mix|rake)\s+(run\s+)?test\b|\bnpm\s+t\b/;

const LOCKFILES = [
  ['package-lock.json', 'npm ci'], ['pnpm-lock.yaml', 'pnpm install --frozen-lockfile'], ['yarn.lock', 'yarn install --frozen-lockfile'],
  ['bun.lock', 'bun install --frozen-lockfile'], ['bun.lockb', 'bun install --frozen-lockfile'], ['poetry.lock', 'poetry install'], ['uv.lock', 'uv sync'],
  ['Cargo.lock', 'cargo fetch'], ['go.sum', 'go mod download'], ['composer.lock', 'composer install'], ['Gemfile.lock', 'bundle install'],
];

function detectInstall(root) {
  const hit = LOCKFILES.find(([file]) => existsSync(join(root, file)));
  return hit ? hit[1] : '';
}

// The prod family fails toward restricted: any token starting with "prod" restricts (prods, produções, proddb), except words that are
// really something else (product, produto, produce, produzir). Staging, owner and dono match by prefix.
const NOT_PROD = /^(product(?!ion)|produto|produtiv|produce|produz)/;
const RESTRICT_MARKS = ['staging', 'owner', 'dono'];
const LOCAL_MARKS = ['local', 'every', 'each', 'before', 'merge', 'task', 'cada', 'todo', 'antes', 'always', 'sempre'];

const SYSTEM_NAMES = ['windows', 'macos', 'linux'];

// The first whole shell word of a command that names a system, as written but without the punctuation around it, or null. Quotes and
// backslash follow findClose; the word keeps them, so a quoted or escaped name never matches, and neither does a name inside a path.
export function proseEnvironment(cmd) {
  const s = `${cmd} `;
  let word = '';
  let q = null;
  for (let i = 0; i < s.length; i += 1) {
    const c = s[i];
    if (c === '\\' && q !== "'") { word += c + (s[i + 1] ?? ''); i += 1; continue; }
    if (!q && /\s/.test(c)) {
      const bare = word.replace(/^\(+/, '').replace(/[),.:;!?]+$/, '');
      if (SYSTEM_NAMES.includes(bare.toLowerCase())) return bare;
      word = '';
      continue;
    }
    if (q) { if (c === q) q = null; } else if (c === "'" || c === '"') q = c;
    word += c;
  }
  return null;
}

// Classifies a gate row by its Environment and When cells, cell by cell. A restriction mark in either cell wins;
// otherwise both cells must be free (empty, a dash, or a local mark): anything else is unknown, treated as restricted.
export function classifyGate(environment, when) {
  const cells = [environment, when].map((c) => String(c ?? '').normalize('NFC').trim().toLowerCase());
  const tokens = (c) => c.split(/[^\p{L}]+/u).filter(Boolean);
  const starts = (c, marks) => tokens(c).some((t) => marks.some((m) => t.startsWith(m)));
  const restrictedCell = (c) => tokens(c).some((t) => t.startsWith('prod') && !NOT_PROD.test(t)) || starts(c, RESTRICT_MARKS);
  if (cells.some((c) => restrictedCell(c) || /(^|[^\p{L}])release\s+only(?![\p{L}])/u.test(c))) return 'restricted';
  const isFree = (c) => ['', '-', '—'].includes(c) || starts(c, LOCAL_MARKS);
  return cells.every(isFree) ? 'free' : 'unknown';
}

// Which of the two cells is not recognized: neither free nor a restriction mark. Used only to tell the person which cell to edit.
function unknownCells(environment, when) {
  const names = [['Environment', environment], ['When', when]];
  const bad = names.filter(([, c]) => classifyGate(c, '') === 'unknown').map(([n]) => n);
  return bad;
}

export function deriveConfig({ gatesBlockRows = [], projectContext = '', install = '', warnings = [] } = {}) {
  const gates = gatesBlockRows
    .map((r) => ({ name: String(r.ID ?? '').trim(), cmd: String(r.Command ?? '').trim().replace(/^`+|`+$/g, '').trim(), cls: classifyGate(r.Environment, r.When), row: r }))
    .filter((g) => g.name && g.cmd)
    .map(({ cls, row, ...g }) => {
      if (cls === 'unknown') {
        const bad = unknownCells(row.Environment, row.When);
        const cell = bad.length === 2 ? 'both the Environment and When cells' : `the ${bad[0]} cell`;
        warnings.push(`gate ${g.name}: Environment/When not recognized, treated as restricted (runs only with authorizeExternal ["gate:${g.name}"]); if it is local, write local in ${cell} of the gates table, or set restricted to false in release.config.json`);
      }
      return { ...g, kind: TEST_RUNNER.test(g.cmd) ? 'tests' : 'exit', ...(cls === 'free' ? {} : { restricted: true }) };
    });
  return { generated: true, projectContext, install, locks: [], conflictRules: '', gates };
}

// Index of the closer matching an opener at `from` (just after it), quote-aware; -1 when unbalanced.
function findClose(s, from, open, close) {
  let depth = 1;
  let q = null;
  for (let i = from; i < s.length; i += 1) {
    const c = s[i];
    if (c === '\\' && q !== "'") { i += 1; continue; }
    if (q) { if (c === q) q = null; continue; }
    if (c === "'" || c === '"') q = c;
    else if (open !== close && c === open) depth += 1;
    else if (c === close) { depth -= 1; if (depth === 0) return i; }
  }
  return -1;
}

// Splits a shell line into the subcommands Claude Code evaluates separately: separators are
// newline ; & && | || |& outside quotes, subshell parens are dropped, and the contents of
// $(...) and backticks are extracted as their own subcommands.
export function subcommands(cmd) {
  const s = String(cmd);
  const out = [];
  let cur = '';
  let q = null;
  const flush = () => { const t = cur.trim(); if (t) out.push(t); cur = ''; };
  for (let i = 0; i < s.length; i += 1) {
    const c = s[i];
    if (q === "'") { cur += c; if (c === "'") q = null; continue; }
    if (c === '\\') { cur += c + (s[i + 1] ?? ''); i += 1; continue; }
    if (c === '$' && s[i + 1] === '(') {
      const end = findClose(s, i + 2, '(', ')');
      const stop = end === -1 ? s.length : end;
      out.push(...subcommands(s.slice(i + 2, stop)));
      cur += '_';
      i = stop;
      continue;
    }
    if (c === '`') {
      const end = findClose(s, i + 1, '`', '`');
      const stop = end === -1 ? s.length : end;
      out.push(...subcommands(s.slice(i + 1, stop)));
      cur += '_';
      i = stop;
      continue;
    }
    if (q === '"') { cur += c; if (c === '"') q = null; continue; }
    if (c === "'" || c === '"') { q = c; cur += c; continue; }
    if (c === '&' && (s[i - 1] === '>' || s[i - 1] === '<' || s[i + 1] === '>')) { cur += c; continue; }
    if ('\n;&|()'.includes(c)) { flush(); continue; }
    cur += c;
  }
  flush();
  return out;
}
const ENV_PREFIX = /^([A-Za-z_]\w*=\S*\s+)+/;

// Scripts of the plugin that the workflow runs through Bash with an exact path (DEC-060): the rule is narrower than Bash(node:*).
export const WORKFLOW_SCRIPTS = ['roadmap.mjs', 'review-package.mjs', 'run-record.mjs', 'preflight.mjs', 'verify-run.mjs'];

// The release workflow is launched by name; its permission rule is only warned about (never required), because the skill's own
// allowed-tools or the dialog grants the launch and only a run without the interface needs the rule.
export const RELEASE_WORKFLOW = 'productivity-tools:release-workflow';

export function releaseWorkflowRule() {
  return `Workflow(${RELEASE_WORKFLOW})`;
}

// True when some permissions.allow has exactly the workflow rule or bare Workflow. Wildcards do not count: an extra warning blocks nothing.
export function workflowRuleCovered(settingsList) {
  const rule = releaseWorkflowRule();
  return (Array.isArray(settingsList) ? settingsList : []).some((s) => {
    const allow = s?.permissions?.allow;
    return Array.isArray(allow) && allow.some((r) => { const t = String(r).trim(); return t === rule || t === 'Workflow'; });
  });
}

// Absolute path (with /) of a workflow script, derived from the tracker CLI path (<plugin root>/skills/roadmap-tracker/scripts/roadmap.mjs).
const SKILL_SCRIPTS = ['preflight.mjs', 'verify-run.mjs'];
function scriptPath(name, trackerPath) {
  if (name === 'roadmap.mjs') return trackerPath;
  const pluginRoot = dirname(dirname(dirname(dirname(trackerPath))));
  return SKILL_SCRIPTS.includes(name) ? `${pluginRoot}/skills/roadmap-release/scripts/${name}` : `${pluginRoot}/scripts/${name}`;
}

export function scriptRule(name) {
  return `Bash(node *${name}" *)`;
}

const idOf = (cell) => (String(cell || '').match(/\bE\d+\b/) || [String(cell || '').trim()])[0];

// {verify} commands (executable kinds only) of the cards that are not on the branch yet: the workflow runs them as evidence.
// Open card: some status segment before deliverableStatuses[4], or blocked, or the card has no panel row.
export function openCardCommands(parsed, vocab) {
  const ds = vocab?.deliverableStatuses || [];
  if (ds.length < 5) return [];
  const blocked = new Set(['blocked', ds[8], vocab.blockedStatus].filter(Boolean));
  const rows = parsed?.blocks?.state?.panel?.rows || [];
  const statusOf = new Map(rows.map((r) => [idOf(r[0]), parseStatusSegments(r[1]).map((s) => s.word)]));
  const out = [];
  for (const card of parsed?.cards || []) {
    const words = statusOf.get(card.id);
    const open = !words || words.length === 0 || words.some((w) => blocked.has(w) || ds.indexOf(w) < 4);
    if (!open) continue;
    for (const item of card.acceptance || []) {
      const t = item.tag;
      if (t && EXECUTABLE_KINDS.includes(t.kind) && t.evidence && !out.includes(t.evidence)) out.push(t.evidence);
    }
  }
  return out;
}

export function requiredCommands(cfg, extras = {}) {
  const cmds = [];
  for (const g of cfg?.gates || []) if (g.restricted !== true) cmds.push(g.cmd);
  cmds.push(cfg?.install, ...asList(cfg?.setup), ...asList(cfg?.beforeEvidence), ...asList(extras?.cards));
  const out = {};
  const add = (rule, sub) => {
    out[rule] ||= [];
    if (sub && !out[rule].includes(sub)) out[rule].push(sub);
  };
  for (const c of cmds) {
    if (typeof c !== 'string') continue;
    for (const raw of subcommands(c)) {
      const sub = raw.replace(ENV_PREFIX, '').trim();
      const w = sub.split(/\s+/)[0];
      if (w) add(`Bash(${w}:*)`, sub);
    }
  }
  for (const { name, path } of extras?.scripts || []) add(scriptRule(name), `node "${path}" status`);
  // The workflow itself runs git and node (temporary Node programs, docs measure, test integrity): a narrower rule is not enough.
  out['Bash(git:*)'] = [];
  out['Bash(node:*)'] = [];
  return out;
}

export function requiredRules(cfg) {
  return Object.keys(requiredCommands(cfg));
}

export function missingRules(required, settingsList, commandsByRule = {}) {
  const allow = new Set();
  for (const s of settingsList || []) {
    for (const r of s?.permissions?.allow || []) {
      const rule = String(r).trim();
      allow.add(rule);
      // `Bash(git *)` and `Bash(git:*)` are the same prefix rule.
      const sp = /^Bash\((.+?) \*\)$/.exec(rule);
      if (sp) allow.add(`Bash(${sp[1]}:*)`);
    }
  }
  if (allow.has('Bash') || allow.has('Bash(*)')) return [];
  return required.filter((rule) => {
    if (allow.has(rule)) return false;
    const cmds = commandsByRule[rule] || [];
    if (cmds.length === 0) return true;
    return !cmds.every((c) => {
      if (allow.has(`Bash(${c})`)) return true;
      for (const a of allow) {
        const m = /^Bash\((.+):\*\)$/.exec(a);
        if (m && (c === m[1] || c.startsWith(m[1] + ' '))) return true;
      }
      return false;
    });
  });
}

// DEC-719: wtRoot (where worktrees are created, outside the session dir) must be in permissions.additionalDirectories,
// or acceptEdits denies the agents writes there. entries = [{ settings }]
// (absolute paths only; `~` expands to home; relative entries never count). Covered = an entry equals wtRoot or is an ancestor of it.
const normDir = (p, win) => { let n = String(p).replace(/\\/g, '/').replace(/\/+$/, ''); if (n === '') n = '/'; return win ? n.toLowerCase() : n; };
export function missingDirs(wtRoot, entries, { platform = process.platform, home = null } = {}) {
  const win = platform === "win32";
  const target = normDir((win ? win32 : posix).normalize(String(wtRoot)), win);
  const covered = (entries || []).some((e) => {
    const list = e?.settings?.permissions?.additionalDirectories;
    if (!Array.isArray(list)) return false;
    return list.some((raw) => {
      if (typeof raw !== "string" || raw.trim() === "") return false;
      let d = raw.trim();
      // `~` always means home, in any settings file.
      if (d === '~' || d.startsWith('~/') || d.startsWith('~\\')) { if (!home) return false; d = home + d.slice(1); }
      // Relative entries never count: how Claude Code resolves them from a subfolder is unverified.
      const isAbs = win ? /^([A-Za-z]:[\\/]|[\\/])/.test(d) : d.startsWith('/');
      if (!isAbs) return false;
      const abs = normDir((win ? win32 : posix).normalize(d), win);
      return target === abs || abs === '/' || /^[a-z]:\/$/i.test(abs) && target.startsWith(abs) || target.startsWith(abs.endsWith('/') ? abs : abs + '/');
    });
  });
  return covered ? [] : [String(wtRoot).replace(/\\/g, '/').replace(/(.)\/+$/, '$1')];
}
function gitCommonDir(from, env = process.env) {
  try {
    return execFileSync("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd: from, env, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch { return null; }
}
function mainCheckout(from) {
  const common = gitCommonDir(from);
  return common === null ? repoRoot(from) : dirname(common);
}

// The permission declaration kept between runs (DEC-050): one file in the git common dir, never a Claude setting nor a repository
// file. The file is untrusted input and its digest only detects corruption or a careless edit: any doubt asks for a new declaration,
// and a stored one never covers a rule or folder that was not already missing when it was made.
const DECLARATION_FILE = 'pt-declared-permissions.json';
const DECLARATION_SCHEMA = 'declared-permissions/1';
const DECLARATION_MAX_AGE_MS = 7 * 24 * 3600 * 1000;
const DECLARATION_SKEW_MS = 5 * 60 * 1000;
const NO_REPOSITORY = 'not inside a git repository';
const NOT_COMPUTED = 'the permission rules were not computed in this run';

const digestOf = (record) => fnv1a(JSON.stringify(canon(record)));

// Where the file lives and what ties it to this repository and environment; null outside git. Variables that point git elsewhere
// are dropped, so the folder alone decides where the file is.
function declarationPlace(from, { platform, userBase }) {
  const env = { ...process.env };
  for (const key of ['GIT_DIR', 'GIT_COMMON_DIR', 'GIT_WORK_TREE']) delete env[key];
  const common = gitCommonDir(from, env);
  // A git too old for --path-format echoes it back: not an absolute path, so nothing is read or written.
  if (common === null || !isAbsolute(common)) return null;
  return { file: join(common, DECLARATION_FILE), repo: fnv1a(common.replace(/\\/g, '/')), env: { platform, config: fnv1a(resolve(userBase)) } };
}

// Atomic: a temporary file in the same folder, then rename. Returns the cause of a failure, or null.
function storeDeclaration(place, { text, unmet, now }) {
  const record = { schema: DECLARATION_SCHEMA, declaredAt: new Date(now).toISOString(), text, repo: place.repo, env: place.env, unmet };
  const tmp = `${place.file}.${randomBytes(6).toString('hex')}.tmp`;
  try {
    writeFileSync(tmp, `${JSON.stringify({ ...record, digest: digestOf(record) }, null, 2)}\n`, { flag: 'wx' });
    renameSync(tmp, place.file);
    return null;
  } catch (e) {
    try { rmSync(tmp, { force: true }); } catch { /* nothing to remove */ }
    return e.message;
  }
}

// Removes that one file (a link itself, never its target; never a folder). Returns the cause of a failure, or null.
function forgetDeclaration(place) {
  if (place === null) return NO_REPOSITORY;
  try { unlinkSync(place.file); return null; } catch (e) { return e.code === 'ENOENT' ? null : e.message; }
}

const isTextList = (v) => Array.isArray(v) && v.every((x) => typeof x === 'string');

// Why a parsed record does not hold now, or null when every check passes. Comparisons are written so that anything unexpected fails.
function declarationDoubt(record, place, { computed, missing, missingFolders, now }) {
  if (record?.schema !== DECLARATION_SCHEMA) return 'unknown schema';
  const { digest, ...rest } = record;
  if (digest !== digestOf(rest)) return 'digest does not match';
  const { text, declaredAt, unmet } = record;
  if (typeof text !== 'string' || text.trim() === '') return 'it holds no usable text';
  const at = typeof declaredAt === 'string' ? Date.parse(declaredAt) : NaN;
  if (!Number.isFinite(at) || new Date(at).toISOString() !== declaredAt) return 'declaredAt is not a valid date';
  const age = now - at;
  if (!(age <= DECLARATION_MAX_AGE_MS)) return `it is older than 7 days (declared ${declaredAt})`;
  if (!(age >= -DECLARATION_SKEW_MS)) return `declaredAt is in the future (${declaredAt})`;
  if (record.repo !== place.repo) return 'it was made for another repository';
  if (record.env?.platform !== place.env.platform || record.env?.config !== place.env.config) return 'it was made in another environment (platform or Claude configuration folder)';
  if (!isTextList(unmet?.rules) || !isTextList(unmet?.dirs)) return 'unknown schema';
  if (!computed) return NOT_COMPUTED;
  const rules = missing.filter((r) => !unmet.rules.includes(r));
  if (rules.length) return `it does not cover the missing rule(s) ${rules.join(', ')}`;
  const folders = missingFolders.filter((d) => !unmet.dirs.includes(d));
  if (folders.length) return `it does not cover the missing folder(s) ${folders.join(', ')}`;
  return null;
}

// The stored declaration: null when there is no file, { text, declaredAt } when it holds, else { doubt }. It only reads.
function readDeclaration(place, current) {
  const unreadable = { doubt: 'the file is not readable JSON' };
  try {
    if (!lstatSync(place.file).isFile()) return unreadable;
  } catch (e) {
    return e.code === 'ENOENT' ? null : unreadable;
  }
  try {
    const record = JSON.parse(readFileSync(place.file, 'utf8'));
    const doubt = declarationDoubt(record, place, current);
    return doubt === null ? { text: record.text, declaredAt: record.declaredAt } : { doubt };
  } catch { return unreadable; }
}

// The declaration of this run: from the flag (stored for the next ones), from the stored file, or none.
function resolveDeclaration({ declarePermissions, forgetPermissions, place, computed, missing, missingFolders, now, warnings }) {
  const none = { permissionsDeclared: null, permissionsSource: null, permissionsDeclaredAt: null };
  const flagged = declarePermissions !== null;
  if (forgetPermissions) {
    const cause = forgetDeclaration(place);
    if (cause !== null) warnings.push(`stored permission declaration not removed: ${cause}`);
    else if (flagged) warnings.push('--forget-permissions wins over --declare-permissions: the stored declaration was removed and none applies to this run');
    return none;
  }
  if (flagged) {
    // An empty flag declares nothing, and neither reads nor writes the file.
    if (typeof declarePermissions !== 'string' || declarePermissions.trim() === '') return none;
    const cause = place === null ? NO_REPOSITORY
      : !computed ? NOT_COMPUTED
        : storeDeclaration(place, { text: declarePermissions, unmet: { rules: missing, dirs: missingFolders }, now });
    if (cause !== null) warnings.push(`permission declaration not stored: ${cause}; it applies to this run only`);
    return { ...none, permissionsDeclared: declarePermissions, permissionsSource: 'flag' };
  }
  const stored = place === null ? null : readDeclaration(place, { computed, missing, missingFolders, now });
  if (stored === null) return none;
  if (stored.doubt !== undefined) {
    warnings.push(`stored permission declaration ignored: ${stored.doubt}; declare again with --declare-permissions "<text>"`);
    return none;
  }
  return { permissionsDeclared: stored.text, permissionsSource: 'stored', permissionsDeclaredAt: stored.declaredAt };
}

function readJson(p) {
  try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; }
}

// The folders named tests/ or test/ that a command cites: the first segment of each such word, once each.
function citedTestDirs(cmd) {
  const words = String(cmd).split(/\s+/).map((w) => w.replace(/^["']+|["']+$/g, '').replace(/^(\.\/)+/, ''));
  return [...new Set(words.filter((w) => w === 'tests' || /^tests?\//.test(w)).map((w) => w.split('/')[0]))];
}

function isDirectory(p) {
  try { return statSync(p).isDirectory(); } catch { return false; }
}

const TEST_DIR_NAMES = new Set(['tests', 'test', '__tests__']);
const TEST_FILE_RE = /(\.test\.|\.spec\.|_test\.|^test_[^/]*\.py$)/i;
export function hasRecognizableTests(root, maxDepth = 3) {
  const walk = (dir, depth) => {
    let entries;
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return false; }
    for (const e of entries) {
      if (e.name === '.git' || e.name === 'node_modules') continue;
      if (e.isDirectory()) {
        if (TEST_DIR_NAMES.has(e.name)) return true;
        if (depth < maxDepth && walk(join(dir, e.name), depth + 1)) return true;
      } else if (e.isFile() && TEST_FILE_RE.test(e.name)) {
        return true;
      }
    }
    return false;
  };
  return walk(root, 0);
}

function repoRoot(from) {
  try {
    return execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: from, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch { return from; }
}

const HERE = dirname(fileURLToPath(import.meta.url));

// Launch-by-name runtime limit measured in docs/reports/2026-11-13-E8-limite-lancamento-workflow.md: above 524,288 bytes (512 KiB)
// on disk (including CRLF on Windows), the workflow disappears from the plugin registry and launching by name fails with 'not found'.
export const MAX_WORKFLOW_LAUNCH_BYTES = 524288;

export function workflowFilePath(from = HERE) {
  return resolve(from, '../workflow/roadmap-release.js').split(sep).join('/');
}

// Which copy of the workflow a launch by name loads: 'clone' (the marketplace clone), 'cache' (the version folder of the plugin
// cache) or 'both' (not confirmed). Measured in one headless session: docs/plans/pos-2-6-0-E45/confirmacao.md (CLI 2.1.332,
// productivity-tools 2.6.0 installed from git).
export const LOADED_BY_NAME = 'cache';

// A path (with /) inside a version folder of the plugin cache; group 1 is the marketplace.
const CACHE_VERSION_DIR = /\/plugins\/cache\/([^/]+)\/productivity-tools\/[^/]+(?=\/|$)/;

// Compares each marketplace clone of the workflow with the copy in `wfPath`: a different one is a warning, and one over the launch
// limit is an error unless the cache copy is the one loaded by name. From a cache install only that marketplace is measured.
// The warning calls `wfPath` the cache copy only when it is in the plugin cache; else it is the local copy, not the one loaded.
function checkMarketplaceClones({ userBase, trackerFrom, wfPath, loadedByName, errors, warnings }) {
  const marketplaces = join(userBase, 'plugins', 'marketplaces');
  const cached = CACHE_VERSION_DIR.exec(resolve(trackerFrom).split(sep).join('/'));
  const names = cached ? [cached[1]] : existsSync(marketplaces) ? readdirSync(marketplaces).sort() : [];
  const measure = (p) => {
    const bytes = readFileSync(p);
    return { size: bytes.length, sha: createHash('sha256').update(bytes).digest('hex') };
  };
  const cache = measure(wfPath);
  const inCache = CACHE_VERSION_DIR.test(wfPath);
  for (const name of names) {
    const path = join(marketplaces, name, 'plugins', 'productivity-tools', 'skills', 'roadmap-release', 'workflow', 'roadmap-release.js').split(sep).join('/');
    if (!existsSync(path)) continue;
    const clone = measure(path);
    if (clone.size === cache.size && clone.sha === cache.sha) continue;
    const loads = loadedByName === 'clone' ? `the clone copy ${path}`
      : loadedByName === 'cache' ? (inCache ? `the cache copy ${wfPath}` : 'the installed cache copy (not measured here)')
        : `either copy (not confirmed): ${path} or ${inCache ? wfPath : 'the installed cache copy'}`;
    warnings.push(`the release workflow clone ${path} differs from the ${inCache ? 'cache' : 'local'} copy ${wfPath} (${clone.size} vs ${cache.size} bytes, sha256 ${clone.sha} vs ${cache.sha}); launching by name loads ${loads}`);
    if (clone.size <= MAX_WORKFLOW_LAUNCH_BYTES) continue;
    const over = `release workflow clone exceeds 524.288 bytes (512 KiB): ${path} has ${clone.size} bytes (limit is ${MAX_WORKFLOW_LAUNCH_BYTES} bytes)`;
    if (loadedByName === 'cache') warnings.push(`${over}; launching by name loads the cache copy`);
    else errors.push(`${over}; launching ${RELEASE_WORKFLOW} by name ${loadedByName === 'clone' ? 'will' : 'may'} fail with 'not found'`);
  }
}

// Every other file listed in "workflows" of the plugin.json of `wfPath`'s plugin has the same launch limit, in bytes on disk.
// The plugin root is three levels above the folder of `wfPath`. An unreadable manifest, or one without the list, adds nothing.
function checkListedWorkflows({ wfPath, errors }) {
  const root = resolve(dirname(wfPath), '../../..');
  const listed = readJson(join(root, '.claude-plugin', 'plugin.json'))?.workflows;
  if (!Array.isArray(listed)) return;
  for (const entry of listed) {
    if (typeof entry !== 'string') continue;
    const path = resolve(root, entry).split(sep).join('/');
    if (path === wfPath || !existsSync(path)) continue;
    const size = statSync(path).size;
    if (size <= MAX_WORKFLOW_LAUNCH_BYTES) continue;
    const name = /export const meta\s*=\s*\{[\s\S]*?\bname:\s*['"]([\w-]+)['"]/.exec(readFileSync(path, 'utf8'))?.[1] ?? posix.basename(path, '.js');
    errors.push(`plugin workflow file exceeds 524.288 bytes (512 KiB): ${path} has ${size} bytes (limit is ${MAX_WORKFLOW_LAUNCH_BYTES} bytes); launching productivity-tools:${name} by name will fail with 'not found'`);
  }
}

// Absolute path (with /) of the tracker CLI shipped next to this skill; an error when it is missing or has a double quote
// (the workflow wraps the path in double quotes).
export function trackerCliPath(from = HERE) {
  const path = resolve(from, '../../roadmap-tracker/scripts/roadmap.mjs').split(sep).join('/');
  if (path.includes('"') || String(from).includes('"')) return { path, error: `tracker CLI path contains a double quote: ${path}` };
  if (!existsSync(path)) return { path, error: `tracker CLI not found: ${path}` };
  return { path, error: '' };
}

// Config, strategy and state/decisions texts of the roadmap folder: from `ref` when it has the folder, else from the working tree.
// Throws when the config or the strategy is not readable.
function readRoadmapTexts(root, dir, ref, warnings) {
  const norm = (t) => t.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const rel = relative(root, dir).split(sep).join('/');
  // normalize: the strategy path is relative to the folder and may climb out of it (../strategy.md); git show wants a clean path.
  const at = (name) => posix.normalize(rel ? `${rel}/${name}` : name);
  let text = (name) => { try { return norm(readFileSync(join(dir, name), 'utf8')); } catch { return null; } };
  const onRef = ref ? readRef(root, ref, at('roadmap.config.json')) : null;
  if (onRef !== null) text = (name) => { const t = readRef(root, ref, at(name)); return t === null ? null : norm(t); };
  else warnings.push(ref ? `roadmap cards read from the working tree (${ref} has no ${rel || '.'})` : 'roadmap cards read from the working tree (no --ref given)');
  const configText = text('roadmap.config.json');
  if (configText === null) throw new Error(`roadmap.config.json not readable in ${rel || '.'}`);
  const config = JSON.parse(configText);
  const strategy = text(config.strategy);
  if (strategy === null) throw new Error(`strategy not readable: ${config.strategy}`);
  const files = {};
  for (const role of ['state', 'decisions']) if (typeof config.files?.[role] === 'string') files[role] = text(config.files[role]);
  return { config, strategy, files, from: onRef !== null ? ref : 'working tree' };
}

// Executor decisions still pending, as the tracker CLI lists them (pending-decisions); a failure is a warning.
function readPendingDecisions(texts, warnings) {
  // A config without a vocab (a stub) has no decisions vocabulary to read: nothing to list, not a failure.
  if (!texts || !texts.config?.vocab) return [];
  if (typeof texts.files.decisions !== 'string') {
    warnings.push(`pending executor decisions not read: ${texts.config.files?.decisions || 'decisions file'} missing (${texts.from})`);
    return [];
  }
  try {
    const parsed = parseRoadmapTexts({ strategy: texts.strategy, files: texts.files });
    return pendingDecisions({ roadmap: { config: texts.config }, parsed });
  } catch (e) {
    warnings.push(`pending executor decisions not read: ${e.message}`);
    return [];
  }
}

// Ids of the decisions table of the roadmap, whatever their status: only a DEC listed here turns off the final decision stop.
export function decisionIdsOf(parsed) {
  const rows = parsed?.blocks?.decisions?.decisions?.rows || [];
  return [...new Set(rows.map((r) => r[0] || '').filter((id) => /^DEC-\d+$/.test(id)))];
}

// The decision named by mergePushDecision of roadmap.config.json, following "superseded by" up to the one in force, as
// "<id>: <text>"; else ''. A key with no decision in force is a warning. It only feeds a sentence of the final report.
export function mergePushOf(texts, warnings) {
  const key = texts?.config?.mergePushDecision;
  if (key === undefined) return '';
  try {
    const vocab = texts.config.vocab || {};
    const { rows } = parseRoadmapTexts({ strategy: texts.strategy, files: texts.files }).blocks.decisions.decisions;
    let id = key;
    // One hop per row at most: a cycle of "superseded by" ends here.
    for (let hop = 0; hop <= rows.length; hop += 1) {
      const row = rows.find((r) => r[0] === id);
      if (!row) break;
      const status = String(row[8] || '');
      if (status === vocab.decisionInForce) return `${id}: ${row[3]}`;
      if (!vocab.decisionSupersededBy || !status.startsWith(vocab.decisionSupersededBy)) break;
      id = (status.match(/DEC-\d+/) || [])[0];
    }
  } catch (e) {
    warnings.push(`mergePushDecision ${key} not read: ${e.message}`);
  }
  warnings.push(`mergePushDecision ${key} has no decision in force on the roadmap: the report keeps the fixed merge and push sentence`);
  return '';
}

function readRef(root, ref, relFile) {
  try {
    return execFileSync('git', ['show', `${ref}:${relFile}`], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch { return null; }
}

function gitTry(root, args) {
  try { return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return null; }
}
const refExists = (root, ref) => Boolean(ref) && gitTry(root, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`]) !== null;
const isAncestor = (root, a, b) => gitTry(root, ['merge-base', '--is-ancestor', a, b]) !== null;
// SHA of the commit a revision names now, or '' when it names none.
const commitOf = (root, rev) => (gitTry(root, ['rev-parse', '--verify', '--quiet', `${rev}^{commit}`]) || '').trim();

// Why a slice past the end was asked: each call reads the discovery again, so its slice count changed since the first one.
// at = [{ ref, sha }] of this read. X is only the previous reflog entry; without one, the SHA read first is the `at` of slice 0.
function changedBetweenSlices(root, at) {
  if (at.length === 0) return 'the discovery changed between slices (read from the working tree); do not edit or commit while roadmap-release runs, then run again';
  const clause = (ref, detail) => `the branch ${ref} changed during the discovery (${detail}); do not commit to it while roadmap-release runs, then run again`;
  const moved = at.map((a) => ({ ...a, was: commitOf(root, `${a.ref}@{1}`) })).filter((a) => a.was && a.was !== a.sha);
  const clauses = moved.length
    ? moved.map((a) => clause(a.ref, `from ${a.was} (previous reflog entry) to ${a.sha}`))
    : at.map((a) => clause(a.ref, `now at ${a.sha}; the SHA read first is in slice 0`));
  return clauses.join('. ');
}

// The status word of the code piece of a Status cell: the segment labeled "code", or the only segment without a label.
// A cell with several other pieces (piece 1, piece 2) or no segment has none.
function codeWord(cell) {
  const segs = parseStatusSegments(cell);
  const code = segs.find((s) => s.label === 'code');
  if (code) return code.word;
  return segs.length === 1 && segs[0].label === '' ? segs[0].word : null;
}

// A card out of candidacy (finished on the target, or discarded in every segment with no merge) keeps only what the
// workflow reads of it; any other card is returned as is. vocab: integratedStatuses, deliverableStatuses, discardedStatus.
export function compactCard(card, vocab) {
  const word = codeWord(card.status);
  const finished = card.onTarget && ((vocab.integratedStatuses || []).includes(word) || word === (vocab.deliverableStatuses || [])[4]);
  const segs = parseStatusSegments(card.status);
  // Not by codeWord: the workflow reads "code: discarded; docs: executing" as executing, so every segment must agree.
  const discarded = !card.mergeFound && segs.length > 0 && segs.every((s) => s.word === (vocab.discardedStatus || 'discarded'));
  if (!finished && !discarded) return card;
  const { id, deps, status, onTarget, mergeFound, mergeSha } = card;
  return { id, deps, status, onTarget, mergeFound, mergeSha, acceptance: [], acceptanceOmitted: true };
}

const localDate = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// First-parent commit of `ref` that brought <rel>/roadmap.config.json, following renames back to the original creation.
// '' without ref, when no such commit is found, or on a shallow clone (its grafted commit shows as an addition).
// Not --follow: it also follows copies, and the configs of different roadmaps are nearly equal; --no-follow and --root
// override log.follow and log.showRoot of the user.
// Known limit: deleting an old folder and creating a similar one in the same commit reads as a rename.
export function roadmapStartOf(root, ref, rel) {
  if (!ref || (gitTry(root, ['rev-parse', '--is-shallow-repository']) || '').trim() === 'true') return '';
  let start = '';
  let from = ref;
  let path = posix.join(rel, 'roadmap.config.json');
  for (let renames = 0; renames < 20; renames++) {
    const log = gitTry(root, ['log', '--no-follow', '--root', '--first-parent', '--diff-filter=A', '--format=%H', from, '--', path]);
    const added = (log || '').split('\n').filter(Boolean).pop();
    if (!added) break;
    start = added;
    from = `${added}^1`;
    // -z fields of a rename: status, source, destination. Fails, and ends the loop, when the commit has no parent.
    const fields = (gitTry(root, ['diff-tree', '-r', '-z', '-M', '--name-status', '--diff-filter=R', from, added]) || '').split('\0');
    const at = fields.findIndex((f, i) => i % 3 === 2 && f === path);
    if (at < 0) break;
    path = fields[at - 1];
  }
  return start;
}

// Merge commit of a card on `ref`: `merge: <id> in <target>` first-parent commit with no later `Revert "merge: <id> in <target>` commit.
// The target scope keeps the merges to other targets out; `since` (roadmapStartOf) keeps out the merges of older roadmaps
// (same ids, same target), and `ignored` names the one left out.
function mergeOf(root, ref, id, target, since = '') {
  const log = ref ? gitTry(root, ['log', '--first-parent', '--format=%H%x09%s', ref]) : null;
  const all = (log || '').split('\n').filter(Boolean).map((l) => { const t = l.indexOf('\t'); return { sha: l.slice(0, t), subject: l.slice(t + 1) }; });
  const start = since ? all.findIndex((l) => l.sha === since) : -1;
  const lines = start < 0 ? all : all.slice(0, start + 1);
  const subject = `merge: ${id} in ${target}`;
  const isMerge = (l) => l.subject === subject || l.subject.startsWith(`${subject} `);
  const at = lines.findIndex(isMerge);
  if (at < 0) return { found: false, reverted: false, sha: '', ignored: all.slice(lines.length).find(isMerge)?.sha || '' };
  const revert = `Revert "${subject}`;
  if (lines.slice(0, at).some((l) => l.subject.startsWith(`${revert}"`) || l.subject.startsWith(`${revert} `))) return { found: false, reverted: true, sha: '' };
  const sha = (gitTry(root, ['rev-parse', lines[at].sha]) || '').trim();
  return { found: /^[0-9a-f]{40}$/.test(sha), reverted: false, sha };
}

// Read-only discovery of the roadmap for the release workflow: the same parser as the checker, the git rules in code.
// Throws an Error when the folder or the strategy is not readable.
// seen (out): seen.refs = the refs this read depended on (texts, then merges); empty when the texts came from the working tree.
export function discoverRoadmap({ repo, roadmap, ref, base, today, prefix, compact } = {}, seen = {}) {
  void prefix; // the delivery branch <prefix><id> is born from the target and never counts as evidence
  const root = repoRoot(resolve(repo || '.')).split(sep).join('/');
  let dir;
  if (roadmap) dir = resolve(root, String(roadmap).replace(/\\/g, '/'));
  else {
    const plans = join(root, 'docs', 'plans');
    const found = existsSync(plans) ? readdirSync(plans).filter((n) => existsSync(join(plans, n, 'roadmap.config.json'))).sort() : [];
    if (found.length !== 1) throw new Error(found.length ? `several roadmap folders under docs/plans/: ${found.join(', ')}` : 'no roadmap folder with roadmap.config.json under docs/plans/');
    dir = join(plans, found[0]);
  }
  const rel = relative(root, dir).split(sep).join('/');
  const warnings = [];
  let texts = null;
  let firstError = null;
  for (const r of [null, ref, base]) {
    if (r === undefined) continue;
    try { texts = readRoadmapTexts(root, dir, r, warnings); break; } catch (e) { firstError ||= e; }
  }
  if (!texts) throw firstError;
  const cfg = texts.config;
  const vocab = cfg.vocab || {};
  const slug = (dir.split(/[\\/]/).filter(Boolean).pop() || '').replace(/^roadmap-/, '');
  const target = ref || cfg.releaseBranch || `integracao/${slug}`;
  const integrationBranch = cfg.integrationBranch || '';
  const baseBranch = base || integrationBranch;
  const targetExists = refExists(root, target);
  // Texts: from the target when it has the folder, else from the base branch, else from the working tree.
  for (const r of [target, baseBranch]) {
    if (!refExists(root, r)) continue;
    try {
      const t = readRoadmapTexts(root, dir, r, warnings);
      if (t.from === r) { texts = t; break; }
    } catch { /* try the next source */ }
  }
  const parsed = parseRoadmapTexts({ strategy: texts.strategy, files: texts.files });
  const dirPath = `${rel}/`;
  const gitRef = targetExists ? target : refExists(root, baseBranch) ? baseBranch : null;
  seen.refs = texts.from === 'working tree' ? [] : [...new Set([texts.from, gitRef].filter(Boolean))];
  const integrated = vocab.integratedStatuses || [];
  const discarded = vocab.discardedStatus || 'discarded';
  const panel = new Map(parsed.blocks.state.panel.rows.map((r) => [(String(r[0] || '').match(/\bE\d+\b/) || [String(r[0] || '').trim()])[0], r]));
  const since = roadmapStartOf(root, gitRef, rel);
  const cards = parsed.cards.map((c) => {
    const row = panel.get(c.id);
    const status = row ? row[1] || '' : '';
    const mergeCommit = row ? shasIn(row[2])[0] || '' : '';
    const word = codeWord(status);
    const merge = mergeOf(root, gitRef, c.id, target, since);
    let onTarget = false;
    let why;
    if (merge.found) { onTarget = true; why = `merge commit ${merge.sha} on ${gitRef}`; }
    else if (merge.reverted) why = `merge: ${c.id} was reverted on ${gitRef}`;
    else if (!gitRef) why = 'no target or base branch to check';
    else if (word === null) {
      const pieces = parseStatusSegments(status).length;
      why = pieces === 0 ? 'no status on the panel' : pieces > 1 ? 'status without a code segment (several pieces)' : 'status without a code segment';
    }
    else if (integrated.includes(word) && integrationBranch && isAncestor(root, integrationBranch, gitRef)) { onTarget = true; why = `code segment ${word} and ${integrationBranch} is an ancestor of ${gitRef}`; }
    else if ((integrated.includes(word) || word === (vocab.deliverableStatuses || [])[4]) && mergeCommit && refExists(root, mergeCommit) && isAncestor(root, mergeCommit, gitRef)) { onTarget = true; why = `code segment ${word} and ${mergeCommit} is an ancestor of ${gitRef}`; }
    else why = `no merge commit and no finished code segment with an ancestor on ${gitRef}`;
    if (!onTarget && merge.ignored) {
      const note = `merge commit ${merge.ignored} is older than the roadmap folder and does not count`;
      why += `; ${note}`;
      warnings.push(`${c.id} is not on the target: ${note}`);
    }
    const omitted = word !== null && (integrated.includes(word) || word === discarded);
    const title = (c.body.match(/^###\s+(.*)$/m) || ['', ''])[1].replace(/^\S+\s+--\s+/, '').trim();
    return {
      id: c.id, title, phase: c.attrs.phase || '', track: c.attrs.track || '', priority: c.attrs.priority || '',
      deps: c.depends, reqs: c.reqs, critical: c.critical, criticalMissing: c.attrs.critical === undefined,
      status, mergeCommit, mergeFound: merge.found, mergeSha: merge.sha, onTarget, onTargetEvidence: why,
      acceptance: omitted ? [] : c.acceptance.map((a, i) => ({
        id: `AC${i + 1}`,
        text: a.tag ? `${a.text} {verify: ${a.tag.kind}${a.tag.blq ? ` ${a.tag.blq}` : ''}${a.tag.evidence ? `; evidence: ${a.tag.evidence}` : ''}}` : a.text,
      })),
      acceptanceOmitted: omitted,
    };
  });
  const CHECKER_ROLES = ['readme', 'state', 'decisions', 'log', 'criticalPath', 'measurements', 'sources', 'requirements'];
  let checkerSummary = null;
  try {
    let roadmapObj = null;
    let stale = true;
    if (texts.from === 'working tree') {
      if (existsSync(join(dir, 'roadmap.config.json'))) {
        roadmapObj = loadRoadmap(dir);
        stale = !existsSync(join(dir, 'check-roadmap.mjs'));
      }
    } else if (texts.config) {
      const at = (name) => posix.normalize(rel ? `${rel}/${name}` : name);
      const loadedFiles = {};
      const paths = {};
      let missingRequired = false;
      for (const role of CHECKER_ROLES) {
        const name = texts.config.files?.[role];
        if (role === 'measurements' && name === null) {
          paths[role] = null;
          loadedFiles[role] = null;
          continue;
        }
        if (typeof name !== 'string' || !name) {
          missingRequired = true;
          break;
        }
        paths[role] = name;
        const txt = Object.hasOwn(texts.files, role) ? texts.files[role] : readRef(root, texts.from, at(name));
        if (txt === null) {
          missingRequired = true;
          break;
        }
        loadedFiles[role] = norm(txt);
      }
      if (!missingRequired) {
        roadmapObj = {
          folder: dir,
          config: texts.config,
          strategyPath: at(texts.config.strategy),
          strategy: norm(texts.strategy),
          files: loadedFiles,
          paths,
          invalidUtf8: [],
        };
        stale = readRef(root, texts.from, at('check-roadmap.mjs')) === null;
      }
    }
    if (roadmapObj) {
      const problems = checkRoadmap(roadmapObj, createGitAdapter(root));
      const errs = problems.filter((p) => p.severity === 'error');
      const warns = problems.filter((p) => p.severity !== 'error');
      checkerSummary = {
        folder: dirPath,
        errors: errs.length,
        warnings: warns.length,
        errorCodes: [...new Set(errs.map((p) => p.code))],
        warningCodes: [...new Set(warns.map((p) => p.code))],
        stale,
      };
    }
  } catch { checkerSummary = null; }
  const data = {
    repo: root, today: today || localDate(), roadmapDir: dirPath, roadmapSlug: slug,
    strategy: posix.normalize(`${rel}/${cfg.strategy}`), checker: `${dirPath}check-roadmap.mjs`,
    checkerExists: existsSync(join(dir, 'check-roadmap.mjs')) || (refExists(root, gitRef) && readRef(root, gitRef, `${dirPath}check-roadmap.mjs`) !== null),
    checkerSummary,
    integrationBranch, releaseBranch: cfg.releaseBranch || '', target, targetExists, readFrom: texts.from,
    deliverableStatuses: vocab.deliverableStatuses || [], integratedStatuses: integrated, discardedStatus: discarded, blockedStatus: vocab.blockedStatus || 'blocked',
    language: cfg.language || '',
    ...(typeof cfg.limits?.cellChars === 'number' ? { cellChars: cfg.limits.cellChars } : {}),
    cards,
    blockers: parsed.blocks.state.blockers.rows.map((r) => ({ id: r[0] || '', text: r[1] || '', affects: idsIn(r[2], /\bE\d+\b/g) })),
    donot: parsed.blocks.state.donot.items,
    pendingDecisions: readPendingDecisions(texts, warnings),
    decisionIds: decisionIdsOf(parsed),
    mergePush: mergePushOf(texts, warnings),
  };
  if (warnings.length) data.warnings = warnings;
  if (compact) data.cards = data.cards.map((c) => compactCard(c, data));
  return data;
}

// One warning line when the release.config.json reviewed on `ref` and the one in the working tree differ in some top-level key
// (key order does not count), else null. The one on `ref` applies. The fast-forward hint, given only when `ref` is a strict
// ancestor of the base, is text: nothing runs it.
function configDivergence(root, ref, refCfg, treeCfg, base) {
  const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  if (!isObject(refCfg) || !isObject(treeCfg)) return null;
  const text = (cfg, k) => (Object.hasOwn(cfg, k) ? JSON.stringify(canon(cfg[k])) : undefined);
  const keys = [...new Set([...Object.keys(refCfg), ...Object.keys(treeCfg)])].filter((k) => text(refCfg, k) !== text(treeCfg, k)).sort();
  if (keys.length === 0) return null;
  let line = `release.config.json on ${ref} differs from the working tree in: ${keys.join(', ')}; the one on ${ref} applies`;
  const refSha = commitOf(root, ref);
  const baseSha = base ? commitOf(root, base) : '';
  if (refSha && baseSha && refSha !== baseSha && isAncestor(root, refSha, baseSha)) {
    const behind = (gitTry(root, ['rev-list', '--count', `${refSha}..${baseSha}`]) || '').trim();
    if (behind) line += `; ${ref} is ${behind} commits behind ${base}; fast-forward it to take the working-tree config`;
  }
  return line;
}

// The trailer reaches a shell command and agent prompts, and settings can be versioned in the target repository. So only lines of the
// git trailer shape "Token: value" pass, without control characters, double quotes (straight or typographic), dollar, backtick or
// backslash. The same rule as the one roadmap-release.js applies to args.trailer: change both together.
const TRAILER_MAX_CHARS = 500;
const TRAILER_SHAPE = /^([\w-]+: [^"$\x60\\\x00-\x1f“-„]+(\r?\n|$))+$/;

// Commit trailer of the settings: attribution.commit of the last one that defines it as text; null when none does.
// An empty text (attribution off) returns null without warning (trailerDisabledOf returns true; when no settings define
// attribution.commit or attribution.pr as text, it also returns true if the last boolean includeCoAuthoredBy, a deprecated key, is false);
// a non-empty text outside the rule above returns null with a warning, because the workflow then adds its default trailer.
export function commitTrailerOf(settings, warnings) {
  const commit = settings.map((s) => s?.attribution?.commit).filter((c) => typeof c === 'string').pop();
  if (commit === undefined || commit.trim() === '') return null;
  if (commit.length > TRAILER_MAX_CHARS || !TRAILER_SHAPE.test(commit)) warnings.push(`attribution.commit is not a safe commit trailer (every line "Token: value", at most ${TRAILER_MAX_CHARS} characters, no double quote, dollar, backtick, backslash or control character): the workflow adds its default commit trailer`);
  else return commit;
  return null;
}

export function trailerDisabledOf(settings) {
  const list = Array.isArray(settings) ? settings : [];
  const commit = list.map((s) => s?.attribution?.commit).filter((c) => typeof c === 'string').pop();
  if (commit !== undefined) return commit.trim() === '';
  if (list.some((s) => typeof s?.attribution?.pr === 'string')) return false;
  return list.map((s) => s?.includeCoAuthoredBy).filter((v) => typeof v === 'boolean').pop() === false;
}

export function includeGitInstructionsOf(settings, warnings) {
  const vals = (Array.isArray(settings) ? settings : []).map((s) => s?.includeGitInstructions).filter((v) => typeof v === 'boolean');
  const val = vals.length ? vals[vals.length - 1] : null;
  if (val !== false && Array.isArray(warnings)) {
    warnings.push('includeGitInstructions is not set to false in settings.json: git instructions in system prompts break prompt cache prefixes after git commit (cache hit rate drops); set "includeGitInstructions": false in settings.json');
  }
  return val;
}

// ---- environment and health probes: only git, jq and flock, with a fixed input and no effect ----
const PROBE_TIMEOUT_MS = 10000;
const SPAWN_SAMPLES = 10;
const SPAWN_LIMIT_MS = 100;
const TOOL_PROBES = [['flock', ['--version']], ['jq', ['-n', '-r', '"x"']]];
const SLOW_ADVICE = 'run in WSL, or restart the machine';

// The default executor of the probes: no shell, no input, a deadline per call, and Windows is told not to look for the program
// in the current folder.
function runTool(cmd, args, { cwd } = {}) {
  const from = performance.now();
  const env = { ...process.env, NoDefaultCurrentDirectoryInExePath: '1' };
  const r = spawnSync(cmd, args, { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: PROBE_TIMEOUT_MS, killSignal: 'SIGKILL', windowsHide: true });
  return { status: r.status, stdout: r.stdout || '', error: r.error || null, ms: performance.now() - from };
}

const answered = (r) => !r.error && r.status === 0;

// ok: true healthy, false broken, null not measured.
function judgeTool(r, platform) {
  const code = r.error?.code;
  if (code === 'ETIMEDOUT') return { ok: null, why: `no answer within ${PROBE_TIMEOUT_MS / 1000} s` };
  // The probe resolves names as Windows does: a tool that only Git Bash finds is not proof that a gate cannot run it.
  if (code === 'ENOENT') return platform === 'win32' ? { ok: null, why: 'not found by the probe, which does not use the PATH of Git Bash' } : { ok: false, why: 'not found (ENOENT)' };
  if (r.error) return { ok: false, why: `could not run (${code || r.error.message})` };
  if (r.status !== 0) return { ok: false, why: r.status === null ? 'ended by a signal' : `exit ${r.status}` };
  if (String(r.stdout).includes('\r')) return { ok: false, why: 'its output has a carriage return (\\r)' };
  return { ok: true, why: null };
}

// The facts of this machine. core.fileMode and the process creation rate were only measured to matter on Windows.
// Only core.fileMode is asked in `root`: the other probes run from the folder of this script, never from the consumer's.
export function probeEnvironment({ platform = process.platform, root, run = runTool } = {}) {
  const tools = TOOL_PROBES.map(([name, args]) => ({ name, ...judgeTool(run(name, args, { cwd: HERE }), platform) }));
  let fileMode = null;
  let spawnMedianMs = null;
  if (platform === 'win32') {
    const mode = run('git', ['config', '--type=bool', 'core.fileMode'], { cwd: root });
    const word = answered(mode) ? String(mode.stdout).trim() : '';
    if (word === 'true' || word === 'false') fileMode = word === 'true';
    const times = [];
    // The first call without an answer ends the measure: the others would each wait for the same deadline.
    while (times.length < SPAWN_SAMPLES) {
      const r = run('git', ['--version'], { cwd: HERE });
      if (!answered(r)) break;
      times.push(r.ms);
    }
    if (times.length === SPAWN_SAMPLES) {
      times.sort((a, b) => a - b);
      spawnMedianMs = (times[SPAWN_SAMPLES / 2 - 1] + times[SPAWN_SAMPLES / 2]) / 2;
    }
  }
  return { platform, tools, fileMode, spawnMedianMs };
}

// A tool is used by a gate when its name is a command word of the cmd: a name inside a path or a compound name is not.
const usesTool = (cmd, name) => new RegExp(`(^|[\\s|;&(])${name}($|[\\s|;&)])`).test(String(cmd));

// Pure: what the facts mean for the configured gates. Only a broken tool that a gate runs is an error.
export function environmentFindings(facts, gates) {
  const errors = [];
  const warnings = [];
  const tools = facts.tools.map((t) => ({ ...t, usedBy: (gates || []).filter((g) => usesTool(g.cmd, t.name)).map((g) => g.name) }));
  for (const t of tools) {
    if (t.ok === true) continue;
    const users = t.usedBy.length ? `used by gate(s) ${t.usedBy.join(', ')}` : 'no gate command uses it';
    if (t.ok === false) (t.usedBy.length ? errors : warnings).push(`environment: ${t.name} is broken: ${t.why}; ${users}`);
    else warnings.push(`environment: ${t.name} not measured: ${t.why}; ${users}`);
  }
  if (facts.platform === 'win32') {
    if (facts.fileMode === true) warnings.push(`environment: core.fileMode is true on Windows, so file modes can show as changes: ${SLOW_ADVICE}`);
    if (facts.spawnMedianMs === null) warnings.push('environment: process creation rate not measured: git --version did not answer every call');
    else if (facts.spawnMedianMs > SPAWN_LIMIT_MS) warnings.push(`environment: process creation is slow (median ${Math.round(facts.spawnMedianMs)} ms per process, limit ${SPAWN_LIMIT_MS} ms): ${SLOW_ADVICE}`);
  }
  return { errors, warnings, environment: { platform: facts.platform, tools, fileMode: facts.fileMode, spawnMedianMs: facts.spawnMedianMs } };
}

// The release configuration of a roadmap folder: the file reviewed on `ref`, else the working-tree one, else derived from the
// gates table; then validated. Problems are pushed to `errors` and `warnings`.
function loadReleaseConfig({ dir, root, ref, base, errors, warnings }) {
  const configPath = join(dir, 'release.config.json');
  let config = null;
  let generated = false;
  const relFile = relative(root, configPath).split(sep).join('/');
  const onRef = ref ? readRef(root, ref, relFile) : null;
  if (onRef !== null) {
    try { config = JSON.parse(onRef); generated = config.generated === true; } catch { errors.push(`release.config.json on ${ref} is not valid JSON`); }
    // readJson gives null for an absent or unreadable working-tree file: nothing to compare then.
    const diverged = configDivergence(root, ref, config, readJson(configPath), base || readJson(join(dir, 'roadmap.config.json'))?.integrationBranch);
    if (diverged) warnings.push(diverged);
  } else if (existsSync(configPath)) {
    config = readJson(configPath);
    if (config === null) errors.push('release.config.json is not valid JSON');
    else generated = config.generated === true;
  } else {
    const rc = readJson(join(dir, 'roadmap.config.json'));
    if (!rc || typeof rc.strategy !== 'string') errors.push('roadmap.config.json missing or has no "strategy"');
    else {
      const sp = isAbsolute(rc.strategy) ? rc.strategy : resolve(dir, rc.strategy);
      let md = '';
      try { md = readFileSync(sp, 'utf8'); } catch { errors.push(`strategy not readable: ${sp}`); }
      const rows = parseGatesTable(md, warnings);
      if (md && rows.length === 0) errors.push('strategy has no roadmap:gates table rows');
      // A pointer, not a copy: CLAUDE.md is already in the agents' context and a copy would bloat the config and every return.
      const ctx = existsSync(join(root, 'CLAUDE.md')) ? 'Project rules: CLAUDE.md at the repository root (already in your context; if not, read it).' : '';
      const install = detectInstall(root);
      if (!install) warnings.push('no lockfile at the repository root, so the derived install is empty and worktrees get no dependencies: set "install" in release.config.json if the project needs one');
      config = deriveConfig({ gatesBlockRows: rows, projectContext: ctx, install, warnings });
      generated = true;
    }
  }
  if (config) errors.push(...validateReleaseConfig(config));
  return { configPath, config, generated };
}

export function runPreflight(folder,{ home = homedir(), ref = null, configDir = process.env.CLAUDE_CONFIG_DIR || null, trackerFrom = HERE, declarePermissions = null, forgetPermissions = false, now = Date.now(), wtRoot = null, platform = process.platform, workflowPath = null, base = null, loadedByName = LOADED_BY_NAME, probe = runTool } = {}) {
  const dir = resolve(folder);
  const root = repoRoot(dir);
  const errors = [];
  const warnings = [];
  const { configPath, config, generated } = loadReleaseConfig({ dir, root, ref, base, errors, warnings });
  const tracker = trackerCliPath(trackerFrom);
  if (tracker.error) errors.push(tracker.error);
  const wfPath = workflowPath ? resolve(workflowPath).split(sep).join('/') : (existsSync(workflowFilePath(trackerFrom)) ? workflowFilePath(trackerFrom) : workflowFilePath(HERE));
  const userBase = configDir || join(home, '.claude');
  if (existsSync(wfPath)) {
    const wfSize = statSync(wfPath).size;
    if (wfSize > MAX_WORKFLOW_LAUNCH_BYTES) {
      errors.push(`release workflow file exceeds 524.288 bytes (512 KiB): ${wfPath} has ${wfSize} bytes (limit is ${MAX_WORKFLOW_LAUNCH_BYTES} bytes); launching ${RELEASE_WORKFLOW} by name will fail with 'not found'`);
    }
    checkMarketplaceClones({ userBase, trackerFrom, wfPath, loadedByName, errors, warnings });
  }
  checkListedWorkflows({ wfPath, errors });
  let missing = [];
  let pending = [];
  // User, project and local settings, lowest precedence first.
  const settings = [join(userBase, 'settings.json'), join(root, '.claude', 'settings.json'), join(root, '.claude', 'settings.local.json')].map(readJson);
  const trailer = commitTrailerOf(settings, warnings);
  const trailerDisabled = trailerDisabledOf(settings);
  const includeGitInstructions = includeGitInstructionsOf(settings, warnings);
  // Whether missingRules below is the whole list: only then can a stored permission declaration be compared with it.
  let rulesComputed = false;
  // What the environment probes measured; null when the config is not valid and they did not run.
  let environment = null;
  if (config && errors.length === 0) {
    rulesComputed = true;
    // Declared locks release the maxParallel 1 of a generated config, but only a gate that cites one serializes on it.
    if (generated && asList(config.locks).length && !config.gates.some((g) => asList(g.needsLock).length)) {
      warnings.push(`locks of the generated release.config.json (${config.locks.join(', ')}) are cited by no gate in needsLock, so gates run unlocked at the maxParallel in use: add needsLock to each gate that uses one`);
    }
    // The same gates the workflow's zeroTestGates measures: warned here, before a run is spent on the baseline.
    let anyTests = null;
    for (const g of config.gates.filter((x) => x.kind === 'tests' && !x.invariant)) {
      const cited = citedTestDirs(g.cmd);
      for (const seg of cited) {
        if (!isDirectory(join(root, seg))) warnings.push(`gate ${g.name}: its command cites ${seg}/, but ${root.split(sep).join('/')}/${seg} does not exist, so the gate would measure 0 tests and fail any deliverable that adds none`);
      }
      if (cited.length === 0) {
        if (anyTests === null) anyTests = hasRecognizableTests(root);
        if (!anyTests) warnings.push(`gate ${g.name}: no test directory or test file was found under ${root.split(sep).join('/')}, so this tests gate would measure 0 tests and fail any deliverable that adds none`);
      }
    }
    let texts = null;
    try { texts = readRoadmapTexts(root, dir, ref, warnings); } catch (e) {
      rulesComputed = false;
      warnings.push(`roadmap cards not read, so the {verify} commands of open cards are not in the permission list: ${e.message}`);
      warnings.push(`pending executor decisions not read: ${e.message}`);
    }
    // Without a start commit the discovery reads the whole history of the target (roadmapStartOf).
    if (refExists(root, ref)) {
      const rel = relative(root, dir).split(sep).join('/');
      if (!roadmapStartOf(root, ref, rel)) warnings.push(`merge discovery is not limited to this roadmap: no first-parent commit of ${ref} adds ${rel}/roadmap.config.json (folder not committed there, or shallow clone), so a merge: <id> in ${ref} of an older roadmap with the same id counts`);
    }
    let cards = [];
    if (texts) {
      try { cards = openCardCommands(parseRoadmapTexts({ strategy: texts.strategy, files: texts.files }), texts.config.vocab || {}); } catch (e) {
        rulesComputed = false;
        warnings.push(`roadmap cards not read, so the {verify} commands of open cards are not in the permission list: ${e.message}`);
      }
    }
    pending = readPendingDecisions(texts, warnings);
    mergePushOf(texts, warnings); // only for its warning: the value goes to the workflow through discover
    const extras = {
      cards,
      // roadmap.mjs lives in the tracker skill; review-package.mjs and run-record.mjs in <plugin root>/scripts; preflight.mjs and verify-run.mjs in <plugin root>/skills/roadmap-release/scripts; review-package.mjs is required only with taskReview.restricted.
      scripts: WORKFLOW_SCRIPTS.filter((name) => name !== 'review-package.mjs' || config.taskReview?.restricted === true)
        .map((name) => ({ name, path: scriptPath(name, tracker.path) })),
    };
    const cmds = requiredCommands(config, extras);
    missing = missingRules(Object.keys(cmds), settings, cmds);
    if (!workflowRuleCovered(settings)) warnings.push(`release workflow: no permission rule covers it; a run launched by this skill needs no rule, which is only needed to launch the workflow outside this skill (for example claude -p); to allow that, add to permissions.allow in .claude/settings.local.json: ${releaseWorkflowRule()}`);
    for (const g of config.gates.filter((x) => x.restricted === true)) {
      const extra = Object.keys(requiredCommands({ gates: [{ ...g, restricted: false }] })).filter((r) => !(r in cmds));
      const rulesTxt = `if authorized, add permission rule(s): ${extra.length ? extra.join(', ') : '(none beyond the required ones)'}`;
      // A gate the derivation already warned about as unrecognized gets one combined warning.
      const at = warnings.findIndex((w) => w.startsWith(`gate ${g.name}: Environment/When not recognized`));
      if (at >= 0) warnings[at] += `; ${rulesTxt}`;
      else warnings.push(`gate ${g.name} is restricted and runs only with authorizeExternal ["gate:${g.name}"]; ${rulesTxt}`);
    }
    // Last in the block: an environment error stops the run, but the permission rules above are still the whole list.
    const findings = environmentFindings(probeEnvironment({ platform, root, run: probe }), config.gates);
    errors.push(...findings.errors);
    warnings.push(...findings.warnings);
    environment = findings.environment;
  }
  const wt = (wtRoot ? resolve(wtRoot) : `${mainCheckout(dir)}-wt`).split(sep).join("/");
  const dirEntries = [{ settings: readJson(join(userBase, "settings.json")) }, { settings: readJson(join(root, ".claude", "settings.json")) }, { settings: readJson(join(root, ".claude", "settings.local.json")) }];
  // Claude Code grants an additional directory only if it exists when the session starts, so a covered but absent wtRoot is still missing. Read-only: never created here.
  const wtExists = existsSync(wt);
  const missingD = missingDirs(wt, dirEntries, { platform, home });
  const covered = missingD.length === 0;
  if (!wtExists) missingD.splice(0, missingD.length, wt);
  const missingDirsHint = wtExists && covered ? null : (wtExists ? `add the absolute path ${wt} to permissions.additionalDirectories in .claude/settings.local.json, or state in the request how it is granted (for example --add-dir)` : `create ${wt} before starting Claude Code: a folder granted by additionalDirectories or --add-dir counts only if it exists when the session starts${covered ? "" : `, and add the absolute path ${wt} to permissions.additionalDirectories in .claude/settings.local.json`}`);
  const declaration = resolveDeclaration({ declarePermissions, forgetPermissions, place: declarationPlace(dir, { platform, userBase }), computed: rulesComputed, missing, missingFolders: missingD, now, warnings });
  // New on every call, never inside config: the workflow puts it in its first agent call (the early measure when it runs, otherwise the discovery read), so a resume reads git again instead of a cached answer.
  const runToken = `${new Date().toISOString()}-${randomBytes(6).toString('hex')}`;
  return { configPath, generated, errors, missingRules: missing, missingDirs: missingD, missingDirsHint, warnings, environment, config, runToken, trackerCli: tracker.path, pendingDecisions: pending, ...declaration, trailer, trailerDisabled, includeGitInstructions };
}

// ---- the list of authorizations of a written plan: it reads and prints; it never authorizes and never writes ----
const LIST_PURE = ['planFingerprint', 'tasksFromPlan', 'externalHold', 'normalizePlanAc', 'evidenceHolds', 'evidenceGaps'];
const PLAN_BLOB = /^[0-9a-f]{40,64}$/;

// The functions of the release workflows themselves (parent and child of spec and plan), from the copy of the plugin this script belongs to: the same fingerprint, no copy to drift.
async function loadWorkflowPure() {
  const { loadReleasePure } = await import('../workflow/load-pure.mjs');
  return loadReleasePure();
}

async function requirePure(load) {
  let pure;
  try { pure = await load(); } catch (e) { throw new Error(`the pure functions of the release workflow did not load: ${e.message}`); }
  const absent = LIST_PURE.filter((n) => typeof pure?.[n] !== 'function');
  if (absent.length) throw new Error(`the release workflow does not provide ${absent.join(', ')}`);
  return pure;
}

const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isPlanData = (d) => d?.schema === 'plan/1' && Array.isArray(d.tasks) && d.tasks.every((t) => isRecord(t) && Number.isInteger(t.n) && t.n >= 1)
  && (d.evidence === undefined || (Array.isArray(d.evidence) && d.evidence.every(isRecord)));

// The plan of a deliverable and its blob: on the first revision of `sources` that has the file, else in the working tree.
// Gives { blob, text, from }, or { problem } when there is no plan or no valid blob.
function findPlan({ root, path, sources, git, warnings, E }) {
  const checked = (out) => {
    const blob = String(out || '').trim();
    return PLAN_BLOB.test(blob) ? blob : null;
  };
  for (const s of sources) {
    const found = git(root, ['rev-parse', '--verify', '--quiet', `${s.commit}:${path}`]);
    if (found === null) {
      if (s.given) warnings.push(`${E}: ${s.from} has no ${path}; looking at the next source`);
      continue;
    }
    const blob = checked(found);
    if (blob === null) return { problem: `no valid blob for ${path} on ${s.from}` };
    const text = git(root, ['cat-file', 'blob', blob]);
    return text === null ? { problem: `${path} on ${s.from} is not readable` } : { blob, text, from: s.from };
  }
  const file = join(root, path);
  if (!existsSync(file)) return { problem: `plan ${path} not found` };
  // Without -w nothing is stored; --path applies the filters of the repository, as a commit of the file would.
  const blob = checked(git(root, ['hash-object', `--path=${path}`, '--', path]));
  if (blob === null) return { problem: `no valid blob for ${path} in the working tree` };
  let text;
  try { text = readFileSync(file, 'utf8'); } catch (e) { return { problem: `${path} is not readable: ${e.message}` }; }
  warnings.push(`${E}: plan read from the working tree (${path}): the fingerprint holds only if the file is committed without change`);
  return { blob, text, from: 'working tree' };
}

// The criteria of a card as the workflow receives them. The tag is the one of the parser; one with a problem is invalid.
const cardCriteria = (card) => card.acceptance.map((a, i) => ({
  id: `AC${i + 1}`,
  text: a.tag ? `${a.text} {verify: ${a.tag.kind}${a.tag.blq ? ` ${a.tag.blq}` : ''}${a.tag.evidence ? `; evidence: ${a.tag.evidence}` : ''}}` : a.text,
  tag: a.problem ? { invalid: true } : a.tag,
}));

function listDeliverable({ E, card, plan, pure, current, blqIds, warnings }) {
  const none = { id: E, fingerprint: null, planSource: null, items: [], stops: [] };
  if (plan.problem) {
    warnings.push(`${E}: ${plan.problem}; no item listed for it`);
    return none;
  }
  const fingerprint = pure.planFingerprint([], plan.blob);
  const out = { ...none, fingerprint, planSource: plan.from };
  const { data } = readDataBlock(plan.text);
  if (!isPlanData(data)) {
    warnings.push(`${E}: the plan on ${plan.from} has no readable plan/1 data block; no item listed for it`);
    return out;
  }
  const criteria = cardCriteria(card);
  const evidence = data.evidence || [];
  for (const task of pure.tasksFromPlan(data)) {
    const item = pure.externalHold(task, E, current, fingerprint);
    if (item) out.items.push({ item, kind: 'task', title: String(task.title || ''), dedupe: task.externalDedupe ? [String(task.externalDedupe)] : [], commands: [] });
  }
  for (const held of pure.evidenceHolds(pure.normalizePlanAc(criteria, evidence), E, current, fingerprint)) {
    // The item names a criterion: a row that resolves to none has nothing a person can authorize.
    if (!/^AC[1-9]\d*$/.test(held.ac) || !criteria.some((c) => c.id === held.ac)) {
      warnings.push(`${E}: external evidence row with ac ${JSON.stringify(held.ac)} does not name a criterion of the card (AC<n>), so it gives no item`);
      continue;
    }
    out.items.push({ item: held.item, kind: 'evidence', ac: held.ac, dedupe: held.dedupe, commands: held.commands });
  }
  out.stops = pure.evidenceGaps(criteria, evidence, blqIds).map((g) => g.description);
  return out;
}

// For the plans already written of `deliverables`, the items a run will ask to be authorized and that `current` does not hold.
// Rejects, with no list, on a bad argument or on anything that cannot be read.
export async function listAuthorizations(folder, { current, deliverables, planRef = null, branchPrefix = 'feat/', ref = null, load = loadWorkflowPure, git = gitTry } = {}) {
  const auth = parseAuthorizeExternal(current);
  if (auth.error) throw new Error(auth.error);
  const ids = [...new Set(Array.isArray(deliverables) ? deliverables : [])];
  if (ids.length === 0) throw new Error('at least one deliverable is required (--deliverable E<n>)');
  const pure = await requirePure(load);
  const dir = resolve(folder);
  const root = repoRoot(dir);
  const errors = [];
  const configWarnings = [];
  const { config } = loadReleaseConfig({ dir, root, ref, base: null, errors, warnings: configWarnings });
  if (errors.length) throw new Error(errors.join('; '));
  // The warning of a derived gate quotes how to authorize it: this output offers nothing ready to paste.
  const warnings = configWarnings.map((w) => w.replace(/ \(runs only with authorizeExternal \[".*?"\]\)/, ''));
  const texts = readRoadmapTexts(root, dir, ref, warnings);
  const parsed = parseRoadmapTexts({ strategy: texts.strategy, files: texts.files });
  const cards = new Map(parsed.cards.map((c) => [c.id, c]));
  const unknown = ids.filter((id) => !cards.has(id));
  if (unknown.length) throw new Error(`not a card of the roadmap: ${unknown.join(', ')}`);
  const blqIds = parsed.blocks.state.blockers.rows.map((r) => r[0] || '');
  const commitAt = (rev) => (String(rev).startsWith('-') ? '' : (git(root, ['rev-parse', '--verify', '--quiet', `${rev}^{commit}`]) || '').trim());
  const given = planRef === null ? null : { from: planRef, commit: commitAt(planRef), given: true };
  if (given && !given.commit) throw new Error(`--plan-ref does not resolve to a commit: ${planRef}`);
  const slug = (dir.split(/[\\/]/).filter(Boolean).pop() || '').replace(/^roadmap-/, '');
  const list = ids.map((E) => {
    const branch = `refs/heads/${branchPrefix || 'feat/'}${E}`;
    const tip = commitAt(branch);
    const sources = [...(given ? [given] : []), ...(tip ? [{ from: branch, commit: tip }] : [])];
    const plan = findPlan({ root, path: `docs/plans/${slug}-${E}/plan.md`, sources, git, warnings, E });
    return listDeliverable({ E, card: cards.get(E), plan, pure, current: auth.items, blqIds, warnings });
  });
  const gates = config.gates.filter((g) => g.restricted === true && !auth.items.includes(`gate:${g.name}`))
    .map((g) => ({ item: `gate:${g.name}`, name: g.name, cmd: g.cmd }));
  return { tool: 'release-authorizations', authorizes: false, deliverables: list, gates, warnings };
}

// discover --repo <r> [--roadmap <p>] [--ref <t>] [--base <b>] [--today <d>] --prefix <x> --nonce <n> [--slice <k>] [--compact]
function discoverCli(argv) {
  // No process.exit: a large JSON on a pipe must be flushed before the process ends.
  const out = (obj, code) => { process.exitCode = code; process.stdout.write(`${JSON.stringify(obj)}\n`); };
  const usage = 'usage: node preflight.mjs discover --repo <r> [--roadmap <p>] [--ref <t>] [--base <b>] [--today <d>] --prefix <x> --nonce <n> [--slice <k>] [--compact]';
  // --compact takes no value: it leaves argv before the pairs are read.
  const pairs = argv.filter((a) => a !== '--compact');
  const opts = { compact: pairs.length < argv.length };
  for (let i = 0; i < pairs.length; i += 2) {
    if (!/^--(repo|roadmap|ref|base|today|prefix|nonce|slice)$/.test(pairs[i] || '') || pairs[i + 1] === undefined) return out({ tool: 'release-discovery', error: `${usage} (bad argument: ${pairs[i]})` }, 2);
    opts[pairs[i].slice(2)] = pairs[i + 1];
  }
  if (!opts.repo || opts.prefix === undefined || !opts.nonce) return out({ tool: 'release-discovery', error: `${usage} (--repo, --prefix and --nonce are required)` }, 2);
  const slice = opts.slice === undefined ? null : Number(opts.slice);
  if (slice !== null && (!Number.isInteger(slice) || slice < 0)) return out({ tool: 'release-discovery', error: `${usage} (--slice must be a whole number from 0)` }, 2);
  if (slice !== null) {
    let envs;
    let root;
    let at;
    try {
      const seen = {};
      const data = discoverRoadmap(opts, seen);
      root = data.repo;
      at = seen.refs.map((ref) => ({ ref, sha: commitOf(root, ref) }));
      envs = sliceEnvelopes({ tool: 'release-discovery', command: 'discover', nonce: opts.nonce, at }, JSON.stringify(canon(data)));
    } catch (e) { return out({ tool: 'release-discovery', error: e.message }, 1); }
    if (slice >= envs.length) return out({ tool: 'release-discovery', error: changedBetweenSlices(root, at) }, 1);
    return out(envs[slice], 0);
  }
  let data;
  try { data = discoverRoadmap(opts); } catch (e) { return out({ tool: 'release-discovery', error: e.message }, 1); }
  return out({ tool: 'release-discovery', nonce: opts.nonce, digest: fnv1a(JSON.stringify(canon({ nonce: opts.nonce, data }))), data }, 0);
}

// recheck --repo <repo> --worktree <wt> --branch <name> --expect <sha>
// Says whether a gate measure taken at --expect still holds, in place of the full preflight. ok only when nothing refuses;
// why names the first refusal. Exit 0 when measured, 1 when the head or the status cannot be read.
const RECHECK_USAGE = 'node preflight.mjs recheck --repo <repo> --worktree <wt> --branch <name> --expect <sha>';
function recheckCli(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i += 2) {
    if (!/^--(repo|worktree|branch|expect)$/.test(argv[i]) || !argv[i + 1]) { opts.bad = true; break; }
    opts[argv[i].slice(2)] = argv[i + 1];
  }
  if (opts.bad || !opts.repo || !opts.worktree || !opts.branch || !opts.expect) {
    process.exitCode = 2;
    return console.error(`usage: ${RECHECK_USAGE}`);
  }
  // As in declarationPlace: the folders given alone decide what is measured.
  const env = { ...process.env };
  for (const key of ['GIT_DIR', 'GIT_COMMON_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE']) delete env[key];
  const run = (dir, ...args) => spawnSync('git', ['-C', dir, ...args], { env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  // The real paths of what rev-parse answers for dir, or null when git or a path fails.
  const realPlaces = (dir, ...asked) => {
    const r = run(dir, 'rev-parse', '--path-format=absolute', ...asked);
    if (r.status !== 0) return null;
    try { return r.stdout.replace(/\n$/, '').split('\n').map((p) => realpathSync.native(p)); } catch { return null; }
  };
  const isWorktreeTop = () => {
    const wt = realPlaces(opts.worktree, '--git-common-dir', '--show-toplevel');
    const repo = realPlaces(opts.repo, '--git-common-dir');
    return wt !== null && repo !== null && wt[0] === repo[0] && wt[1] === realpathSync.native(opts.worktree);
  };
  const out = ({ ok = false, targetHead = '', clean = false, merging = false, why = '' }, code = 0) => {
    process.exitCode = code;
    process.stdout.write(`${JSON.stringify({ tool: 'release-preflight', command: 'recheck', ok, targetHead, clean, merging, why })}\n`);
  };
  // The first step of the preflight this recheck stands for.
  const rerere = run(opts.repo, 'config', 'rerere.enabled', 'true').status === 0;
  const head = run(opts.worktree, 'rev-parse', 'HEAD');
  if (head.status !== 0) return out({ why: 'git rev-parse HEAD failed' }, 1);
  const targetHead = head.stdout.trim();
  const top = isWorktreeTop();
  // Fails on a detached head, and so during a rebase. The full name, since --short changes when a tag shares it.
  const ref = run(opts.worktree, 'symbolic-ref', '-q', 'HEAD');
  // Explicit, so that no configuration hides an untracked file or a dirty submodule.
  const status = run(opts.worktree, 'status', '--porcelain', '--untracked-files=normal', '--ignore-submodules=none');
  if (status.status !== 0) return out({ targetHead, why: 'git status --porcelain failed' }, 1);
  const clean = status.stdout === '';
  // Only the exit 1 of --verify says there is no MERGE_HEAD.
  const merging = run(opts.worktree, 'rev-parse', '-q', '--verify', 'MERGE_HEAD').status !== 1;
  const branch = ref.status === 0 ? ref.stdout.trim().replace(/^refs\/heads\//, '') : null;
  const why = [
    [!rerere, 'cannot set rerere.enabled'],
    [!top, `${opts.worktree} is not the top of a worktree of ${opts.repo}`],
    [targetHead !== opts.expect, `HEAD is ${targetHead}, expected ${opts.expect}`],
    [branch === null, 'detached HEAD'],
    [branch !== opts.branch, `branch is ${branch}, expected ${opts.branch}`],
    [!clean, 'worktree not clean'],
    [merging, 'merge in progress'],
  ].find(([refused]) => refused)?.[1] ?? '';
  return out({ ok: why === '', targetHead, clean, merging, why });
}

// The options of the list of authorizations: the last three mean nothing without the first.
const LIST_FLAGS = ['--authorize-external', '--deliverable', '--plan-ref', '--branch-prefix'];
const USAGE = 'usage: node preflight.mjs <roadmap-folder> [--ref <target-branch>] [--base <base-branch>] [--declare-permissions "<text>"] [--forget-permissions] [--wt-root <path>]\n'
  + '   or: node preflight.mjs <roadmap-folder> --authorize-external <json list> --deliverable <E>[,<E>...] [--plan-ref <rev>] [--branch-prefix <p>] [--ref <target-branch>]\n'
  + `   or: ${RECHECK_USAGE}`;
const flagValue = (v) => (v === undefined || v.startsWith('--') ? null : v);

// args = what is left of the command line; flags = the list options given, each with its value or null.
async function authorizationsCli({ args, flags, ref, refMissing, declaring }) {
  // No process.exit: the list must be flushed before the process ends.
  const out = (obj, code) => { process.exitCode = code; process.stdout.write(`${JSON.stringify(obj, null, 2)}\n`); };
  try {
    if (declaring) throw new Error('--authorize-external only reads: it does not go with --declare-permissions or --forget-permissions');
    const bare = [...(refMissing ? ['--ref'] : []), ...Object.keys(flags).filter((f) => flags[f] === null)];
    if (bare.length) throw new Error(`${bare.join(', ')} needs a value`);
    if (args.length !== 1) throw new Error(args.length ? `unexpected argument(s): ${args.slice(1).join(' ')}` : 'the roadmap folder is required');
    let current;
    try { current = JSON.parse(flags['--authorize-external']); } catch (e) { throw new Error(`--authorize-external is not JSON: ${e.message}`); }
    const deliverables = (flags['--deliverable'] ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    out(await listAuthorizations(args[0], { current, deliverables, planRef: flags['--plan-ref'] ?? null, branchPrefix: flags['--branch-prefix'], ref }), 0);
  } catch (e) {
    out({ tool: 'release-authorizations', error: e.message }, 1);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url) && process.argv[2] === 'discover') discoverCli(process.argv.slice(3));
else if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url) && process.argv[2] === 'recheck') recheckCli(process.argv.slice(3));
else if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  if (argv.includes('--help') || argv.includes('-h')) {
    if (argv.includes('--json')) {
      console.log(JSON.stringify({
        tool: 'release-preflight',
        commands: ['preflight', 'discover', 'recheck'],
        flags: ['--ref', '--base', '--wt-root', '--declare-permissions', '--forget-permissions', '--authorize-external', '--deliverable', '--plan-ref', '--branch-prefix', '--worktree', '--branch', '--expect', '--help', '--json'],
      }));
    } else console.log(USAGE);
    process.exit(0);
  }
  // Read before anything is taken out: a flag swallowed as the value of another one still asked for the list.
  const listing = argv.includes('--authorize-external');
  const ri = argv.indexOf('--ref');
  const ref = ri >= 0 ? argv[ri + 1] : null;
  const refMissing = ri >= 0 && flagValue(ref) === null;
  if (ri >= 0) argv.splice(ri, 2);
  const di = argv.indexOf('--declare-permissions');
  // A flag of this script is never the text of a declaration whose text is missing: it would be stored, and the flag ignored.
  const text = di >= 0 && !['--declare-permissions', '--forget-permissions', '--ref', '--base', '--wt-root', ...LIST_FLAGS].includes(argv[di + 1]) ? argv[di + 1] : undefined;
  const declarePermissions = di >= 0 ? (text ?? '') : null;
  if (di >= 0) argv.splice(di, text === undefined ? 1 : 2);
  const fi = argv.indexOf('--forget-permissions');
  if (fi >= 0) argv.splice(fi, 1);
  const wi = argv.indexOf("--wt-root");
  const wtRoot = wi >= 0 ? (argv[wi + 1] ?? "") : null;
  if (wi >= 0) argv.splice(wi, 2);
  const bi = argv.indexOf('--base');
  const base = bi >= 0 ? (argv[bi + 1] ?? null) : null;
  if (bi >= 0) argv.splice(bi, 2);
  const flags = {};
  for (const flag of LIST_FLAGS) {
    const i = argv.indexOf(flag);
    if (i < 0) continue;
    flags[flag] = flagValue(argv[i + 1]);
    argv.splice(i, flags[flag] === null ? 1 : 2);
  }
  if (listing) authorizationsCli({ args: argv, flags, ref, refMissing, declaring: di >= 0 || fi >= 0 });
  else {
    const folder = argv[0];
    if (!folder || Object.keys(flags).length) {
      console.error(USAGE);
      process.exit(2);
    }
    const result = runPreflight(folder, { ref, base, declarePermissions, forgetPermissions: fi >= 0, wtRoot: wtRoot || null });
    console.log(JSON.stringify(result, null, 2));
    process.exit(result.errors.length ? 1 : 0);
  }
}
