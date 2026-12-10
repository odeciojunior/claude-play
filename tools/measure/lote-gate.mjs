#!/usr/bin/env node
// Gate of a paid measurement batch (parada-retomada runs, one at a time): reads the authorization decision and the run
// folders and says whether the next run may start, under the limits of the deliverable (BATCHES below). The budget it
// offers is per session (--max-budget-usd of run-batch): one value for every session (nextMaxBudgetUsd) or, for a batch
// with phaseBudgetUsd, one per phase (nextPhaseBudgetsUsd, a field only those batches have).
// Read only: it launches no process, uses no network and changes no file.
// Usage: node tools/measure/lote-gate.mjs --out <batch folder> --commit <candidate sha> --autorizacao <DEC-NNN> --entregavel <Ennn> --decisions <decisions.md>
// --decisions must be the decisions.md of the entry's roadmap folder in this repository (`folder` in BATCHES).
// Exit codes: 0 pode-seguir, 2 usage error, 3 fechar, 4 parar.
// The output is one JSON line without session ids or absolute paths.
import { readFileSync, readdirSync, existsSync, statSync, realpathSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname, basename, resolve, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { extract, loadPrices } from './session-metrics.mjs';

const here = dirname(fileURLToPath(import.meta.url));
// the repository of this file: tools/measure/ is two levels below it
const REPO_ROOT = join(here, '..', '..');

// Limits per deliverable: cap of the batch, cap of one run, reserve the next run must fit in, goal of valid runs and the
// number of invalid runs that closes the batch. E53 and E104 hold the constants of DEC-025 (roadmap pos-2.10.4); E121 has
// its own (spend of DEC-039, delegate decision of card E121), with a reserve of US$ 7: two sessions per run, each with the
// largest budget of US$ 3.00 plus US$ 0.50 of overshoot slack. E128 has its own too (spend of DEC-053, delegate
// complement DEC-056), with a reserve of US$ 7 for the same reason as E121. E131 has its own (spend of DEC-064): each run
// has three sessions (phases) because it is measured with the merge fault of run-batch, and the reserve of US$ 10.50 is
// three sessions of US$ 3.00 plus the same slack. Its sessions do not spend the same, so each phase has its own budget
// (phaseBudgetUsd, in sum the US$ 7 of one run). E12 is the batch of the 2.15.0 measurement: first decided with a cap of
// US$ 21 (DEC-022 of the roadmap correcoes-p0-p3), raised by the owner in person to US$ 22 so that a third valid run fits
// the reserve rule (11.25 spent + 10.50 reserve); same other limits as E131. A deliverable outside the table is refused,
// and no command-line option sets or raises a limit: a change goes back to the delegate.
// `folder` is the roadmap folder, under docs/plans/ of this repository, whose decisions.md holds the entry's
// authorization. The gate reads that file and no other, compared by real path: other tools (the planner's scaffold)
// write a decisions table with any origin, so a table anywhere else authorizes nothing.
// `spent` lists the authorizations already consumed: when a batch closes, its DEC goes into the list of its entry, with a
// test. It is keyed by the DEC id; ids restart in each roadmap folder, so a collision refuses the authorization, which
// is the safe side. E53 and E104 have the same limits and one list. The tracker CLI cannot write the two origins this
// gate accepts (ORIGINS below): its --origin refuses them, ignoring case, so spend rows are recorded by the owner in
// person.
const E104_LIMITS = { capUsd: 18, perRunUsd: 6, reserveUsd: 5.5, validGoal: 3, invalidLimit: 2, spent: Object.freeze(['DEC-025', 'DEC-031', 'DEC-040']) };
export const BATCHES = Object.freeze({
  E53: Object.freeze({ ...E104_LIMITS, folder: 'roadmap-pos-2-6-0' }),
  E104: Object.freeze({ ...E104_LIMITS, folder: 'roadmap-pos-2-10-4' }),
  E121: Object.freeze({ capUsd: 12, perRunUsd: 6, reserveUsd: 7, validGoal: 2, invalidLimit: 2, spent: Object.freeze(['DEC-041']), folder: 'roadmap-pos-2-10-4' }),
  E128: Object.freeze({ capUsd: 18, perRunUsd: 6, reserveUsd: 7, validGoal: 3, invalidLimit: 2, spent: Object.freeze(['DEC-053', 'DEC-056']), folder: 'roadmap-pos-2-10-4' }),
  E131: Object.freeze({ capUsd: 21, perRunUsd: 7, reserveUsd: 10.5, validGoal: 3, invalidLimit: 2, phases: Object.freeze(['parada', 'retomada', 'retomada2']), fault: 'merge-after-review', phaseBudgetUsd: Object.freeze({ parada: 2, retomada: 3, retomada2: 2 }), spent: Object.freeze(['DEC-064']), folder: 'roadmap-pos-2-10-4' }),
  E12: Object.freeze({ capUsd: 22, perRunUsd: 7, reserveUsd: 10.5, validGoal: 3, invalidLimit: 2, phases: Object.freeze(['parada', 'retomada', 'retomada2']), fault: 'merge-after-review', phaseBudgetUsd: Object.freeze({ parada: 2, retomada: 3, retomada2: 2 }), spent: Object.freeze(['DEC-022', 'DEC-024']), folder: 'roadmap-correcoes-p0-p3' }),
});
export const LIMITS = BATCHES.E104;
const limitsOf = (entregavel) => (Object.hasOwn(BATCHES, entregavel) ? BATCHES[entregavel] : null);

// Largest --max-budget-usd of one claude -p. An attempt has one session per phase, so without budgets per phase what is
// left of the batch and the cap of one run, each divided by that number, bound it too. The budgets per phase are fixed:
// pode-seguir already keeps the reserve, which is above their sum plus the slack.
export const SESSION_BUDGET_USD = 3;
export const ORIGINS = Object.freeze(['dono', 'dono (delegado, opus)']);
const FOLDER_PREFIX = 'parada-retomada-';
const PHASES = ['parada', 'retomada'];
const phasesOf = (limits) => limits?.phases ?? PHASES;
const STRUCTURAL = ['haiku', 'sonnet', 'opus', 'weighted'];
const USAGE = 'usage: node tools/measure/lote-gate.mjs --out <batch folder> --commit <40 hex> --autorizacao <DEC-NNN> --entregavel <Ennn> --decisions <decisions.md>';

// Money is compared and summed in whole millionths of a dollar.
const micro = (usd) => Math.round(usd * 1e6);
const money = (usd) => `US$ ${usd.toFixed(6)}`;
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isCost = (v) => Number.isFinite(v) && v >= 0;
// An error message can carry a path: only its code (or class name) reaches the output.
const codeOf = (e) => e?.code ?? e?.name ?? 'erro';

function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

const subfolders = (dir) => readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);

// ---- Authorization ----

const cellsOf = (line) =>
  line
    .trim()
    .replace(/^\|/, '')
    .replace(/(?<!\\)\|$/, '')
    .split(/(?<!\\)\|/)
    .map((c) => c.replaceAll('\\|', '|').trim());

// Rows of the decisions table (the one between the roadmap:decisions marks) keyed by header, or null without a table.
function decisionRows(text) {
  const block = /<!-- roadmap:decisions -->([\s\S]*?)<!-- \/roadmap:decisions -->/.exec(String(text))?.[1];
  const lines = (block ?? '').split(/\r?\n/).filter((l) => l.trim().startsWith('|'));
  if (lines.length < 2) return null;
  const header = cellsOf(lines[0]);
  const columns = ['ID', 'Entregável', 'Decisão', 'Origem', 'Status'].map((name) => [name, header.indexOf(name)]);
  if (columns.some(([, i]) => i < 0)) return null;
  return lines
    .slice(1)
    .map(cellsOf)
    .map((cells) => Object.fromEntries(columns.map(([name, i]) => [name, cells[i] ?? ''])));
}

export function checkAuthorization({ decisionsText, id, commit, entregavel }) {
  const no = (why) => ({ ok: false, why });
  const limits = limitsOf(entregavel);
  if (!limits) return no(`entregável sem limites de lote: ${entregavel}`);
  if (limits.spent.includes(id)) return no(`${id}: autorização já consumida`);
  const rows = decisionRows(decisionsText);
  if (!rows) return no('tabela de decisões ausente ou sem as colunas esperadas');
  const found = rows.filter((r) => r.ID === id);
  if (found.length !== 1) return no(`${id}: ${found.length} linhas na tabela, esperada exatamente uma`);
  const [row] = found;
  if (row.Entregável !== entregavel) return no(`${id}: entregável diferente de ${entregavel}`);
  if (row.Status !== 'vigente') return no(`${id}: status diferente de vigente`);
  if (!ORIGINS.includes(row.Origem)) return no(`${id}: origem diferente de ${ORIGINS.join(' ou ')}`);
  const sha = String(commit).toLowerCase();
  const tokens = row.Decisão.match(/(?<![\p{L}\p{N}_])[0-9a-fA-F]{7,40}(?![\p{L}\p{N}_])/gu) ?? [];
  if (!tokens.some((t) => sha.startsWith(t.toLowerCase()))) return no(`${id}: a decisão não cita o SHA do candidato`);
  // US$ 18 or US$ 18,00; a final period is fine, a further digit (180, 18,50, 18.5) is another amount
  const cap = new RegExp(`US\\$ ${limits.capUsd}(?:,00)?(?!\\d|[.,]\\d)`);
  if (!cap.test(row.Decisão)) return no(`${id}: a decisão não cita o teto US$ ${limits.capUsd}`);
  return { ok: true, why: 'ok' };
}

// ---- Cost of the copied transcripts ----

// `dir` holds the <sid>.jsonl files: private/transcripts/<k>/ in the harness layout, private/transcripts/ in the flat one.
// usd is null (with the reason in why) whenever part of the spending cannot be priced. No session id or path is returned.
export function costOfTranscripts(dir, { prices = loadPrices(join(here, 'prices.json')) } = {}) {
  const base = resolve(dir);
  const entries = existsSync(base) ? readdirSync(base, { withFileTypes: true }) : [];
  const sids = entries.filter((e) => e.isFile() && e.name.endsWith('.jsonl')).map((e) => e.name.slice(0, -'.jsonl'.length));
  const orphan = entries.some((e) => e.isDirectory() && !sids.includes(e.name) && existsSync(join(base, e.name, 'subagents')));
  const { runs, unpriced } = sids.length
    ? extract({ root: dirname(base), prices, runs: sids.map((sid) => ({ run: sid, sessions: [sid] })) })
    : { runs: [], unpriced: [] };
  let usd = 0;
  let why = orphan ? 'pasta de sessão com subagents e sem o .jsonl' : null;
  for (const run of runs) {
    const agents = Object.values(run.total.calls).reduce((n, v) => n + v, 0);
    if (run.main.cost === null) why ??= 'sessão sem custo na conversa principal';
    else if (agents > 0 && run.total.cost === null) why ??= 'sessão com agentes sem custo';
    else usd += run.main.cost + (run.total.cost ?? 0);
  }
  if (unpriced.length) why ??= `modelo sem preço (${unpriced.join(', ')})`;
  return { usd: why === null ? usd : null, sessions: sids.length, unpriced, why };
}

// Incomplete folder: the attempt number is unknown, so every private/transcripts/<k>/ that exists is summed.
function costOfAllSubfolders(transcripts, prices) {
  if (!existsSync(transcripts)) return { usd: null, why: 'sem pasta de transcrições' };
  let total = 0;
  let why = null;
  for (const name of subfolders(transcripts)) {
    const c = costOfTranscripts(join(transcripts, name), { prices });
    if (c.usd === null) why ??= c.why;
    else total += micro(c.usd);
  }
  return { usd: why === null ? total / 1e6 : null, why };
}

const describeCost = (c) => (c.usd === null ? `custo das transcrições desconhecido (${c.why})` : `custo das transcrições: ${money(c.usd)}`);

// ---- SHA256SUMS ----

const leavesFolder = (path) => path.includes('\\') || isAbsolute(path) || /^[A-Za-z]:/.test(path) || path.split('/').some((s) => s === '' || s === '.' || s === '..');

function filesUnder(root, rel) {
  return readdirSync(join(root, rel), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? filesUnder(root, `${rel}/${e.name}`) : [`${rel}/${e.name}`]));
}

// why never names a file: the paths under private/ carry session ids.
export function checkSums(runDir) {
  const no = (why) => ({ ok: false, why });
  let text;
  try {
    text = readFileSync(join(runDir, 'SHA256SUMS'), 'utf8');
  } catch (e) {
    return no(`SHA256SUMS ausente ou ilegível (${codeOf(e)})`);
  }
  const listed = new Set();
  for (const line of text.split(/\r?\n/)) {
    if (line === '') continue;
    const m = /^([0-9a-f]{64}) {2}(.+)$/.exec(line);
    if (!m) return no('linha fora do formato');
    const [, hash, path] = m;
    if (leavesFolder(path)) return no('caminho que sai da pasta');
    let content;
    try {
      content = readFileSync(join(runDir, path));
    } catch (e) {
      return no(`arquivo listado ausente ou ilegível (${codeOf(e)})`);
    }
    if (createHash('sha256').update(content).digest('hex') !== hash) return no('hash diferente do arquivo');
    listed.add(path);
  }
  let present;
  try {
    present = ['aggregate.json', ...(existsSync(join(runDir, 'private')) ? filesUnder(runDir, 'private') : [])];
  } catch (e) {
    return no(`private/ ilegível (${codeOf(e)})`);
  }
  const uncovered = present.filter((p) => !listed.has(p)).length;
  return uncovered ? no(`${uncovered} arquivo(s) sem linha na lista`) : { ok: true, why: 'ok' };
}

// ---- One run folder ----

// Every phase ran with a budget above zero and not above the offered one.
const withinBudgets = (given, offered) => isObject(given) && Object.entries(offered).every(([phase, usd]) => Number.isFinite(given[phase]) && given[phase] > 0 && given[phase] <= usd);

function contractFaults(aggregate, commit, limits) {
  const faults = [];
  if (aggregate.variant !== 'parada-retomada') faults.push('variant diferente de parada-retomada');
  if (limits?.fault && aggregate.fault !== limits.fault) faults.push(`fault diferente de ${limits.fault}`);
  if (limits?.phaseBudgetUsd && !withinBudgets(aggregate.maxBudgetUsd, limits.phaseBudgetUsd)) faults.push('maxBudgetUsd por fase ausente ou acima do oferecido');
  if (aggregate.requested !== 1) faults.push('requested diferente de 1');
  if (aggregate.requestedModel !== 'opus') faults.push('requestedModel diferente de opus');
  if (String(aggregate.plugin?.commit).toLowerCase() !== String(commit).toLowerCase()) faults.push('plugin.commit diferente de --commit');
  // measured sessions that received CLAUDE.md instructions without the batch asking for it; older batches lack the field
  const contexts = aggregate.instructionsContexts;
  if (contexts !== undefined) {
    if (!Number.isInteger(contexts) || contexts < 0) faults.push('instructionsContexts não é uma contagem');
    else if (contexts > 0 && aggregate.withClaudeMd !== true) faults.push(`instructionsContexts ${contexts} > 0 sem withClaudeMd`);
  }
  return faults;
}

// Fields that must be the same in every aggregate of the batch.
const environmentOf = (aggregate) => ({
  cli: aggregate.cli,
  'superpowers.version': aggregate.superpowers?.version,
  'superpowers.commit': aggregate.superpowers?.commit,
  permissionMode: aggregate.permissionMode,
});

// private/attempts.json (not written for a denied run) must not list a session whose transcript was not copied.
// `k` is the transcripts folder that is read; null (incomplete folder) takes the folder of each listed attempt.
function listedSessionsFault(runDir, k) {
  const file = join(runDir, 'private', 'attempts.json');
  if (!existsSync(file)) return null;
  const list = readJson(file)?.attempts;
  if (!Array.isArray(list) || list.some((a) => !Array.isArray(a?.sessions))) return 'private/attempts.json ilegível';
  const copied = (a, sid) => typeof sid === 'string' && basename(sid) === sid && existsSync(join(runDir, 'private', 'transcripts', String(k ?? a.n), `${sid}.jsonl`));
  return list.every((a) => a.sessions.every((sid) => copied(a, sid))) ? null : 'private/attempts.json lista sessão sem transcrição copiada';
}

// The transcripts folder of attempt k must hold one .jsonl per listed session plus one per session outside the summaries
// (extraSessions): a copy that failed only warned in run-batch, and its spending would be missing from the total.
// private/attempts.json does not list a denied run: its entry in aggregate.json carries the count (sessionCount).
function missingTranscriptsFault(runDir, entry, copied) {
  const extra = entry.extraSessions ?? 0;
  if (!Number.isInteger(extra) || extra < 0) return 'extraSessions não é uma contagem';
  const denied = entry.status === 'denied';
  if (denied && !(Number.isInteger(entry.sessionCount) && entry.sessionCount > 0)) return 'sessionCount ausente ou não é um inteiro positivo na execução negada';
  const list = readJson(join(runDir, 'private', 'attempts.json'))?.attempts;
  const own = Array.isArray(list) ? list.find((a) => a?.n === entry.n)?.sessions : null;
  const listed = denied ? entry.sessionCount : Array.isArray(own) ? new Set(own).size : 0;
  const expected = listed + extra;
  return copied < expected ? `transcrições: ${copied} .jsonl, menos que ${expected} (sessões listadas e extraSessions)` : null;
}

// Labels that show a step done again: -retry<n>, a 2nd to 5th load, or a reread.
const isRepeat = (label) => /-retry\d+$|load[2-5]$|reread/.test(label);

function describeValid(runDir, k, entry, item, limits, stop) {
  const s = entry.counters?.structural;
  if (STRUCTURAL.every((f) => Number.isFinite(s?.[f]))) {
    item.counters = { haiku: s.haiku, sonnet: s.sonnet, opus: s.opus, weighted: s.weighted, weightedNoHaiku: s.weighted - s.haiku };
  } else stop('válida sem contadores');
  const models = entry.sessionModels;
  if (!isObject(models)) stop('válida sem sessionModels');
  const phases = phasesOf(limits);
  // a batch that names its phases does not count a run that did not go through all of them
  if (limits?.phases && phases.some((p) => typeof models?.[p] !== 'string')) stop('válida sem as três fases em sessionModels');
  const outside = phases.filter((p) => (models?.[p] ?? null) !== null && models[p] !== 'opus');
  item.sessionModels = models ?? null;
  item.modelDivergence = entry.modelDivergence ?? null;
  item.caveat = outside.length > 0;
  if (outside.length === phases.length) stop(`as ${phases.length === 2 ? 'duas' : 'três'} fases rodaram fora de opus`);
  const agents = readJson(join(runDir, 'private', 'metrics', String(k), 'metrics.json'))?.runs?.[0]?.agents;
  if (isObject(agents)) item.repeatLabels = Object.keys(agents).filter(isRepeat).sort();
  else stop('private/metrics/<n>/metrics.json ilegível ou sem agentes');
}

// Fills `item` (class, status, costUsd and the data of a valid run) and reports every reason to stop.
// Returns { sumsOk, environment } (environment null without a readable aggregate). limits is null for a deliverable
// outside BATCHES (already a stop of the authorization).
function evaluateRun(runDir, item, { commit, prices, limits, stop }) {
  const transcripts = join(runDir, 'private', 'transcripts');
  const raw = readJson(join(runDir, 'aggregate.json'));
  const aggregate = isObject(raw) ? raw : null;
  const attempts = Array.isArray(aggregate?.attempts) ? aggregate.attempts : [];
  const entry = attempts.length === 1 && Number.isInteger(attempts[0]?.n) && attempts[0].n >= 1 ? attempts[0] : null;
  const sums = aggregate ? checkSums(runDir) : { ok: false };
  if (aggregate) for (const fault of contractFaults(aggregate, commit, limits)) stop(fault);

  if (!entry) {
    const all = costOfAllSubfolders(transcripts, prices);
    item.costUsd = all.usd;
    stop(`${aggregate ? 'aggregate.json sem exatamente uma tentativa numerada' : 'sem aggregate.json legível'}; ${describeCost(all)}`);
    if (aggregate && !sums.ok) stop(`SHA256SUMS não confere: ${sums.why}`);
    const fault = listedSessionsFault(runDir, null);
    if (fault) stop(fault);
    return { sumsOk: sums.ok, environment: aggregate && environmentOf(aggregate) };
  }

  const k = entry.n;
  item.status = typeof entry.status === 'string' ? entry.status : null;
  const cost = costOfTranscripts(join(transcripts, String(k)), { prices });
  if (!sums.ok) stop(`SHA256SUMS não confere: ${sums.why}; ${describeCost(cost)}`);
  const fault = listedSessionsFault(runDir, k);
  if (fault) stop(fault);
  const short = missingTranscriptsFault(runDir, entry, cost.sessions);
  if (short) stop(short);
  if (cost.usd === null) stop(describeCost(cost));

  if (item.status === 'valid') {
    item.class = entry.integrated === true ? 'valida' : 'valida-sem-integracao';
    if (entry.integrated !== true) stop('válida no arnês sem E5 integrado');
    // costUsd does not see the sessions outside the summaries (extraSessions); their transcripts do
    if (isCost(entry.costUsd)) item.costUsd = entry.extraSessions > 0 && cost.usd !== null ? Math.max(entry.costUsd, cost.usd) : entry.costUsd;
    else stop(`costUsd ausente ou não numérico; ${describeCost(cost)}`);
    if (cost.sessions === 0) stop('válida sem sessão nas transcrições');
    if (limits && cost.usd !== null && micro(cost.usd) > micro(limits.perRunUsd)) stop(`custo das transcrições ${money(cost.usd)} acima de US$ ${limits.perRunUsd.toFixed(2)}`);
    describeValid(runDir, k, entry, item, limits, stop);
  } else {
    item.costUsd = cost.usd;
    if (item.status === 'invalid' || item.status === 'denied') {
      // a recorded costUsd counts when larger; an unknown transcript cost stays unknown (already a stop)
      if (cost.usd !== null && isCost(entry.costUsd)) item.costUsd = Math.max(entry.costUsd, cost.usd);
      item.class = cost.sessions > 0 ? 'invalida' : 'invalida-sem-sessao';
      if (cost.sessions === 0) stop('inválida ou negada sem sessão');
    } else {
      item.class = 'status-desconhecido';
      stop('status da tentativa fora de valid, invalid e denied');
    }
  }
  return { sumsOk: sums.ok, environment: environmentOf(aggregate) };
}

// ---- The batch ----

// `root` exists for the unit tests only: no command-line option or environment variable sets it.
export function gate({ out, commit, autorizacao, entregavel, decisions }, { root = REPO_ROOT } = {}) {
  const stops = [];
  const limits = limitsOf(entregavel);
  // relative, because the output carries no absolute path
  const expected = limits && `docs/plans/${limits.folder}/decisions.md`;
  try {
    const file = realpathSync.native(decisions);
    // only the root is resolved on this side, so a linked folder or file at the expected place does not pass
    if (limits && file !== join(realpathSync.native(root), expected)) {
      stops.push(`autorização: arquivo de decisões diferente de ${expected} do repositório do lote-gate`);
    } else {
      const auth = checkAuthorization({ decisionsText: readFileSync(file, 'utf8'), id: autorizacao, commit, entregavel });
      if (!auth.ok) stops.push(`autorização: ${auth.why}`);
    }
  } catch (e) {
    stops.push(`autorização: arquivo de decisões ilegível (${codeOf(e)})${expected ? `; esperado ${expected}` : ''}`);
  }
  let folders = [];
  let prices;
  try {
    prices = loadPrices(join(here, 'prices.json'));
    const all = subfolders(out).sort();
    folders = all.filter((n) => n.startsWith(FOLDER_PREFIX));
    // a run outside the prefix would spend without entering the total
    for (const name of all.filter((n) => !n.startsWith(FOLDER_PREFIX) && existsSync(join(out, n, 'aggregate.json')))) {
      stops.push(`${name}: subpasta sem o prefixo ${FOLDER_PREFIX} com aggregate.json`);
    }
  } catch (e) {
    stops.push(`pasta do lote ou tabela de preços ilegível (${codeOf(e)})`);
  }

  const executions = [];
  let valid = 0;
  let invalid = 0;
  let spent = 0; // millionths of a dollar
  let reference = null;
  for (const folder of folders) {
    const stop = (why) => stops.push(`${folder}: ${why}`);
    const item = { folder, class: 'incompleta', status: null, costUsd: null };
    let sumsOk = false;
    try {
      const run = evaluateRun(join(out, folder), item, { commit, prices, limits, stop });
      sumsOk = run.sumsOk;
      if (run.environment) {
        reference ??= run.environment;
        for (const [field, value] of Object.entries(run.environment)) {
          if (typeof value !== 'string') stop(`${field} ausente no aggregate.json`);
          else if (value !== reference[field]) stop(`${field} difere das demais execuções do lote`);
        }
      }
    } catch (e) {
      stop(`erro de leitura (${codeOf(e)})`);
    }
    executions.push(item);
    if (item.costUsd !== null) {
      spent += micro(item.costUsd);
      if (limits && micro(item.costUsd) > micro(limits.perRunUsd)) stop(`custo ${money(item.costUsd)} acima de US$ ${limits.perRunUsd.toFixed(2)}`);
    }
    // a run whose SHA256SUMS does not match never counts as valid (the delegate settles it first)
    if (item.class === 'valida' && sumsOk) valid += 1;
    if (item.class === 'invalida') invalid += 1;
  }

  const accumulatedUsd = spent / 1e6;
  const cap = limits ? micro(limits.capUsd) : 0;
  const closes = [];
  if (limits) {
    if (spent > cap) stops.push(`acumulado ${money(accumulatedUsd)} acima de US$ ${limits.capUsd.toFixed(2)}`);
    if (valid >= limits.validGoal) closes.push(`meta de válidas atingida (${valid} de ${limits.validGoal})`);
    if (invalid >= limits.invalidLimit) closes.push(`inválidas (${invalid}) no limite de ${limits.invalidLimit}`);
    if (spent + micro(limits.reserveUsd) > cap) closes.push(`acumulado ${money(accumulatedUsd)} mais a reserva de US$ ${limits.reserveUsd.toFixed(2)} passa de US$ ${limits.capUsd.toFixed(2)}`);
  }

  // without limits the authorization has already stopped the batch
  const verdict = stops.length || !limits ? 'parar' : closes.length ? 'fechar' : 'pode-seguir';
  const reasons = stops.length ? stops : closes;
  // whole cents, rounded down
  const sessions = phasesOf(limits).length;
  const perSession = (amount) => Math.floor(amount / sessions / 10000);
  const cents = Math.min(SESSION_BUDGET_USD * 100, perSession(cap - spent), perSession(micro(limits?.perRunUsd ?? 0)));
  const byPhase = limits?.phaseBudgetUsd;
  const offer = verdict === 'pode-seguir';
  return {
    executions,
    valid,
    invalid,
    accumulatedUsd,
    verdict,
    reason: reasons.join('; ') || 'ok',
    nextMaxBudgetUsd: offer && !byPhase ? (cents / 100).toFixed(2) : null,
    ...(byPhase ? { nextPhaseBudgetsUsd: offer ? Object.fromEntries(Object.entries(byPhase).map(([phase, usd]) => [phase, usd.toFixed(2)])) : null } : {}),
  };
}

// ---- Command line ----

const OPTIONS = { '--out': 'out', '--commit': 'commit', '--autorizacao': 'autorizacao', '--entregavel': 'entregavel', '--decisions': 'decisions' };
const EXIT = { 'pode-seguir': 0, fechar: 3, parar: 4 };

function parseArgs(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i += 2) {
    const key = Object.hasOwn(OPTIONS, argv[i]) ? OPTIONS[argv[i]] : null;
    if (!key || key in o || argv[i + 1] === undefined) return null;
    o[key] = argv[i + 1];
  }
  if (Object.keys(o).length !== Object.keys(OPTIONS).length) return null;
  if (!/^[0-9a-fA-F]{40}$/.test(o.commit) || !/^DEC-\d{3,}$/.test(o.autorizacao) || !/^E\d+$/.test(o.entregavel)) return null;
  try {
    return statSync(o.out).isDirectory() ? o : null;
  } catch {
    return null;
  }
}

// `root`: see gate.
export function main(argv, { root } = {}) {
  const o = parseArgs(argv);
  if (!o) {
    console.error(USAGE);
    return 2;
  }
  const result = gate(o, { root });
  console.log(JSON.stringify(result));
  return EXIT[result.verdict];
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
