#!/usr/bin/env node
// progress: CLI do estado do plan-coordinator (progress.json, esquema progress/1).
// Uso: ver USAGE. Saída: 0 feito, 1 recusado sem alteração, 2 uso inválido ou arquivo ilegível.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import { emitPlan, buildBriefs, checkPlan } from '../../../scripts/plan-tool.mjs';
import { readDataBlock } from '../../../lib/data-block.mjs';
import { canon, fnv1a, sliceEnvelopes } from '../../../lib/plan-digest.mjs';
import { initState, applyEvent, applyEvents, nextAction, STATE_SCHEMA, EVENT_TYPES } from '../../../lib/progress-state.mjs';

const NO_DATA_BLOCK = 'plano sem bloco de dados: o coordinator não interpreta planos em prosa; adote-o com a skill plan-writer (modo de adoção), que o reescreve no formato plan/1 no mesmo caminho';

const USAGE = [
  'uso: node progress.mjs init <plan.md> [--spec <spec.md>] [--max-width <n>] [--piece <rótulo>] [--base <sha>] [--commits per-step|none] [--restart] [--json]',
  '     node progress.mjs next <progress.json> [--json]',
  '     node progress.mjs apply <progress.json> <evento> [--step <n>] [--steps <n,...>] [--value <v>] [--text <t>] [--agent-id <id>] [--sha <sha>] [--tier <t>] [--json]',
  '     node progress.mjs apply <progress.json> --events <carga> --nonce <n> [--json]',
  '     node progress.mjs read <progress.json> --nonce <n> [--page <k> | --slice <k>] [--json]',
  '     node progress.mjs brief <progress.json> --step <n> --accept [--json]',
  '     node progress.mjs token',
  '     node progress.mjs show <progress.json> [--current [--json]]',
  '     node progress.mjs report <progress.json>',
  '     node progress.mjs select [--query <texto>] [--root <pasta>] [--json]',
].join('\n');

const fail = (code, message) => Object.assign(new Error(message), { code });
const toLF = (s) => s.replace(/\r\n?/g, '\n');
const slash = (p) => String(p).replace(/\\/g, '/');

// Resumo assinado do estado sem history: o que o chamador confere em expect e stateDigest.
export const stateDigest = (state) => fnv1a(JSON.stringify(canon({ ...state, history: [] })));
const signed = (obj) => ({ ...obj, digest: fnv1a(JSON.stringify(canon(obj))) });

export function readState(file) {
  const bytes = fs.readFileSync(file);
  const text = bytes.toString('utf8').replace(/^﻿/, '');
  let state;
  try {
    state = JSON.parse(text);
  } catch (e) {
    throw fail('state-unreadable', 'progress.json ilegível: ' + e.message);
  }
  if (!state || state.schema !== STATE_SCHEMA) {
    throw fail('state-schema', 'schema ' + JSON.stringify(state && state.schema) + ' diferente de ' + STATE_SCHEMA);
  }
  return { state, bytes };
}

const stateText = (state) => JSON.stringify(state, null, 2) + '\n';

// bytes: o conteúdo esperado (null = o arquivo não devia existir).
function unchanged(file, bytes) {
  const now = fs.existsSync(file) ? fs.readFileSync(file) : null;
  return bytes === null ? now === null : now !== null && now.equals(bytes);
}

// bytesBefore: o que foi lido. Mudou no meio -> concurrent-change.
export function writeState(file, bytesBefore, state) {
  if (!unchanged(file, bytesBefore)) throw fail('concurrent-change', 'progress.json mudou desde a leitura; nada foi gravado');
  const tmp = path.join(path.dirname(file), '.progress-' + process.pid + '-' + Date.now() + '.tmp');
  fs.writeFileSync(tmp, stateText(state));
  fs.renameSync(tmp, file);
}

// Resumos dos briefs (briefs/digests.json), chaveados pelo nome do arquivo: um rerun herda o brief do passo que substitui.
const DIGEST_ALGORITHM = 'sha256-lf';
const briefDigest = (text) => crypto.createHash('sha256').update(toLF(text)).digest('hex');
const briefPath = (stateFile, step) => path.resolve(path.dirname(path.resolve(stateFile)), step.brief);
const briefKey = (step) => path.basename(step.brief);
const digestsPath = (stateFile) => path.join(path.dirname(path.resolve(stateFile)), 'briefs', 'digests.json');

function writeFileAtomic(file, text) {
  const tmp = path.join(path.dirname(file), '.' + path.basename(file) + '-' + process.pid + '-' + Date.now() + '.tmp');
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
}

// null: o arquivo não existe (estado anterior aos resumos, nada é conferido). Ilegível ou fora do formato: mapa vazio.
function readDigests(stateFile) {
  let d;
  try {
    d = JSON.parse(fs.readFileSync(digestsPath(stateFile), 'utf8'));
  } catch (e) {
    return e.code === 'ENOENT' ? null : {};
  }
  const map = d && d.algorithm === DIGEST_ALGORITHM ? d.briefs : null;
  return map && typeof map === 'object' && !Array.isArray(map) ? map : {};
}

// The accepts of brief --accept, kept beside the digests. Never throws: anything unreadable is no accept.
function readAccepted(stateFile) {
  try {
    const list = JSON.parse(fs.readFileSync(digestsPath(stateFile), 'utf8'))?.accepted;
    if (!Array.isArray(list)) return [];
    return list.filter((a) => typeof a?.brief === 'string' && a.step !== undefined && typeof a.at === 'string' && Array.isArray(a.voided));
  } catch {
    return [];
  }
}

// accepted defaults to the list already in the file; init passes an empty one.
function writeDigests(stateFile, map, accepted = readAccepted(stateFile)) {
  const data = { algorithm: DIGEST_ALGORITHM, briefs: map, ...(accepted.length ? { accepted } : {}) };
  writeFileAtomic(digestsPath(stateFile), JSON.stringify(data, null, 2) + '\n');
}

function readBrief(stateFile, step) {
  try {
    return fs.readFileSync(briefPath(stateFile, step), 'utf8');
  } catch {
    return null;
  }
}

// Pergunta quando o brief de um passo que ainda pode executar difere do resumo; texto curto: cabe no read assinado.
function briefDrift(state, stateFile) {
  const map = readDigests(stateFile);
  if (map === null) return null;
  const drifted = state.steps.filter((s) => {
    if (s.status === 'pass' || s.status === 'skip') return false;
    const text = readBrief(stateFile, s);
    return text === null || map[briefKey(s)] !== briefDigest(text);
  }).map((s) => 'T' + s.n);
  if (!drifted.length) return null;
  const list = drifted.slice(0, 5).join(', ') + (drifted.length > 5 ? ' (' + drifted.length + ' no total)' : '');
  return 'briefs mudados fora da CLI: ' + list + '; confira o texto e rode progress.mjs brief <progress.json> --step <n> --accept para cada um (passo externo refaz revisão prévia e autorização), depois relance sem answers';
}

// Anexa ao brief o texto das respostas já gravadas no estado. Devolve null ou a mensagem da falha.
function appendAnswers(stateFile, state, events) {
  const failed = [];
  for (const ev of events) {
    if (ev.type !== 'answer' || (ev.value !== 'value' && ev.value !== 'rerun') || typeof ev.text !== 'string' || ev.text === '') continue;
    const step = state.steps.find((s) => s.n === ev.step);
    const key = briefKey(step);
    let written = false;
    try {
      const before = fs.readFileSync(briefPath(stateFile, step), 'utf8');
      const after = before + (before.endsWith('\n') ? '' : '\n') + '\n## Texto recebido em answers (T' + step.n + ', valor ' + ev.value + ', ' + (ev.at ?? state.run.updated) + '): origem não conferida\n\n' + ev.text + '\n';
      writeFileAtomic(briefPath(stateFile, step), after);
      written = true;
      // Só atualiza o resumo de um brief que conferia: o anexo não aceita uma edição feita por fora.
      // Outro passo externo no mesmo arquivo com revisão ou autorização que ainda pode lançar: o resumo
      // fica antigo, read pergunta e brief --accept anula ou recusa.
      const reviewedElsewhere = state.steps.some((s) => s.n !== step.n && s.external && briefKey(s) === key && !NEVER_RELAUNCH.includes(s.status) && (s.preLaunchReview || s.authorized));
      const map = readDigests(stateFile);
      if (!reviewedElsewhere && map !== null && map[key] === briefDigest(before)) writeDigests(stateFile, { ...map, [key]: briefDigest(after) });
    } catch (e) {
      failed.push((written
        ? 'o texto da resposta foi anexado ao brief de T' + step.n + ', mas o resumo não foi atualizado (o próximo read pergunta; não envie o texto de novo)'
        : 'o texto da resposta não foi anexado ao brief de T' + step.n + ': o brief não foi gravado') + ' (' + e.message + ')');
      // Sem a entrada, o brief conta como diferente e o próximo read pergunta.
      const map = readDigests(stateFile);
      if (map !== null && Object.hasOwn(map, key)) {
        delete map[key];
        try {
          writeDigests(stateFile, map);
        } catch (e2) {
          failed.push('digests.json não foi gravado (' + e2.message + ')');
        }
      }
    }
  }
  return failed.length ? 'o progress.json foi gravado, mas ' + failed.join('; ') : null;
}

// brief --accept: card-changed anula o que pode ser anulado; os outros destes status nunca relançam.
const VOIDABLE = ['pending', 'skip-manual'];
const NEVER_RELAUNCH = ['launched', 'review-owed', 'pass', 'skip', 'stopped'];

function git(cwd, args) {
  try {
    const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
    if (r.status === 0) return r.stdout.trim();
  } catch {
    // sem git
  }
  return null;
}

// Git reads of the report: bounded in time, raw output (trim would drop the tab of a commit with an empty subject).
function gitRead(cwd, args) {
  try {
    const r = spawnSync('git', args, { cwd, encoding: 'utf8', timeout: 10000, maxBuffer: 64 * 1024 * 1024 });
    if (r.status === 0) return r.stdout;
  } catch {
    // sem git
  }
  return null;
}

// Nothing read from the state may reach git as an option: the sha is checked by format, a base starting
// with a hyphen is refused, and --end-of-options comes before every revision.
const SHA_FORMAT = /^[0-9a-f]{40,64}$/;

function stepMark(root, planId, step, unchecked) {
  if (!step.sha) return 'sem commit';
  if (unchecked) return 'git não conferido: ' + unchecked;
  if (typeof step.sha !== 'string' || !SHA_FORMAT.test(step.sha)) return 'sha inválido';
  const subject = gitRead(root, ['log', '-1', '--no-show-signature', '--format=%s', '--end-of-options', step.sha, '--']);
  if (subject === null) return 'sha desconhecido do git';
  const line = subject.replace(/\r?\n$/, '');
  return line.startsWith(planId + ' T' + step.n + ':') ? 'assunto do passo' : 'ASSUNTO DE OUTRO COMMIT: ' + line;
}

function foreignCommits(root, state, unchecked) {
  const skipped = (why) => ['commits não conferidos: ' + why];
  if (unchecked) return skipped(unchecked);
  const base = state.run.base;
  if (typeof base !== 'string' || base.startsWith('-')) return skipped('base inválida');
  const log = gitRead(root, ['log', '--no-show-signature', '--format=%H%x09%s', '--end-of-options', base + '..HEAD', '--']);
  if (log === null) return skipped('o git log falhou');
  const prefix = new RegExp('^' + String(state.plan.id).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' T(\\d+):');
  const numbers = new Set(state.steps.map((s) => s.n));
  const lines = [];
  for (const row of log.split('\n')) {
    const tab = row.indexOf('\t');
    if (tab < 0) continue;
    const subject = row.slice(tab + 1);
    const m = subject.match(prefix);
    if (!m || !numbers.has(Number(m[1]))) lines.push(row.slice(0, tab) + ' ' + subject);
  }
  return lines.length ? lines : ['nenhum'];
}

// The headings appendAnswers writes; the text of one runs to the next heading or the end of the brief.
const ANSWER_HEADING = /^## Texto recebido em answers \(T\d+, valor (?:value|rerun), [^)\n]*\): origem não conferida$/gm;

function receivedTexts(state, stateFile) {
  const lines = [];
  const seen = new Set();
  for (const step of state.steps) {
    // A hand-edited step may lack the brief: it has no text to show, and must not cost the other sections.
    if (typeof step.brief !== 'string') continue;
    const key = briefKey(step);
    if (seen.has(key)) continue;
    seen.add(key);
    const raw = readBrief(stateFile, step);
    if (raw === null) continue;
    const text = toLF(raw);
    const found = [...text.matchAll(ANSWER_HEADING)];
    if (!found.length) continue;
    lines.push(step.brief);
    found.forEach((m, i) => {
      const next = found[i + 1];
      // Drops only what appendAnswers adds around the text: the blank line after the heading and the closing newlines.
      const body = text.slice(m.index + m[0].length, next ? next.index : text.length).replace(/^\n\n/, '').replace(next ? /\n\n$/ : /\n$/, '');
      lines.push(m[0], body, '');
    });
  }
  return lines.length ? lines : ['nenhum texto recebido', ''];
}

const ANSWER_EVENTS = ['answer', 'unblock', 'release', 'hold', 'refuse', 'authorize'];
const stepList = (steps) => steps.map((n) => 'T' + n).join(', ');

function answerLine(h) {
  const parts = [h.event];
  if (h.steps !== undefined) parts.push(Array.isArray(h.steps) ? stepList(h.steps) : String(h.steps));
  else if (h.step !== undefined) parts.push('T' + h.step);
  if (h.value !== undefined) parts.push('valor ' + h.value);
  parts.push(h.at);
  return '- ' + parts.join(', ');
}

// Final report of a run, from the state, the briefs and git. Reads only.
export function reportText(state, stateFile) {
  const dir = path.dirname(path.resolve(stateFile));
  const top = gitRead(dir, ['rev-parse', '--show-toplevel']);
  const root = top ? path.resolve(top.replace(/\r?\n$/, '')) : null;
  const unchecked = root === null ? 'sem repositório git' : !state.run.base ? 'run.base ausente' : null;
  const out = ['# Relatório da execução ' + state.plan.id, 'Execução: ' + state.run.status];

  out.push('', '## Passos', '');
  for (const s of state.steps) {
    // The gate says whether the step had a per-step review (DEC-008).
    const route = ['nível ' + (s.tier ?? '-'), ...(s.reviewTier ? ['revisor ' + s.reviewTier] : []), 'portão ' + (s.gate ? 'sim' : 'não')];
    out.push(['T' + s.n, s.title ?? '-', s.status, ...route, 'tentativas ' + (s.attempts ?? '-'), 'sha ' + (s.sha ?? '-'), stepMark(root, state.plan.id, s, unchecked)].join(' | '));
  }

  out.push('', '## Ressalvas', '');
  const concerned = state.steps.filter((s) => s.note?.startsWith('CONCERNS: '));
  out.push(...(concerned.length ? concerned.map((s) => '- T' + s.n + ': ' + s.note) : ['nenhuma']));

  out.push('', '## Commits fora dos passos','', ...foreignCommits(root, state, unchecked));

  out.push('', '## Entradas manuais abertas', '');
  const open = (state.manual ?? []).filter((m) => m.open);
  for (const m of open) out.push('- ' + m.kind + ' (T' + m.step + ')', m.text);
  if (!open.length) out.push('nenhuma');

  out.push('', '## Briefs que receberam texto ou aceite', '', 'Textos:', ...receivedTexts(state, stateFile), 'Aceites:');
  const accepted = readAccepted(stateFile);
  for (const a of accepted) out.push('- ' + a.brief + ', T' + a.step + ', ' + a.at + ', passos anulados: ' + (a.voided.length ? stepList(a.voided) : 'nenhum'));
  if (!accepted.length) out.push('nenhum aceite registrado');

  out.push('', '## Respostas gravadas', '');
  const answers = (state.history ?? []).filter((h) => ANSWER_EVENTS.includes(h.event));
  out.push(...(answers.length ? answers.map(answerLine) : ['nenhuma']));

  return out.join('\n');
}

function defaultBranch(cwd) {
  const head = git(cwd, ['symbolic-ref', '--short', 'refs/remotes/origin/HEAD']);
  if (head) return head.replace(/^origin\//, '');
  for (const b of ['main', 'master']) if (git(cwd, ['rev-parse', '--verify', '--quiet', 'refs/heads/' + b]) !== null) return b;
  return null;
}

function defaultBase(cwd) {
  const def = defaultBranch(cwd);
  if (!def) return null;
  const sha = git(cwd, ['rev-parse', 'HEAD']);
  if (sha === null) return null;
  const cur = git(cwd, ['symbolic-ref', '--short', 'HEAD']);
  if (cur === def) return sha;
  return git(cwd, ['merge-base', def, 'HEAD']);
}

// Groups steps in pages whose compact JSON stays under READ_PAGE_CHARS (a step alone above it gets a page of its own).
export const READ_PAGE_CHARS = 20000;
// baseSize is what page 0 already carries (the state without steps): it counts only for the first page, which may stay empty.
export function readPages(steps, baseSize = 0) {
  const pages = [[]];
  let size = baseSize;
  for (const st of steps) {
    const n = JSON.stringify(st).length + 1;
    if (size + n > READ_PAGE_CHARS && (pages.length > 1 || baseSize > 0 || pages[0].length > 0)) { pages.push([]); size = 0; }
    pages[pages.length - 1].push(st);
    size += n;
  }
  return pages;
}

function parseArgs(rest, valued, flags) {
  const opts = {};
  const pos = [];
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (flags.includes(a)) opts[a.slice(2)] = true;
    else if (valued.includes(a)) {
      if (i + 1 >= rest.length) throw fail('usage', a + ' exige um valor');
      opts[a.slice(2)] = rest[++i];
    } else if (a.startsWith('--')) throw fail('usage', 'opção desconhecida: ' + a);
    else pos.push(a);
  }
  return { opts, pos };
}

const waveLine = (state, w) => 'Onda ' + w.n + ': ' + w.tasks.map((n) => {
  const s = state.steps.find((x) => x.n === n);
  return 'T' + n + ' (' + s.tier + '/' + s.effort + (s.gate ? ', portão' : '') + (s.external ? ', externo' : '') + ')';
}).join(', ');

// O plano mudou desde o init? Recalcula o resumo com a mesma largura e o mesmo spec.
function planChanged(state, stateFile) {
  const base = path.dirname(path.resolve(stateFile));
  const g = git(base, ['rev-parse', '--show-toplevel']);
  const root = g ? path.resolve(g) : base;
  const planAbs = path.resolve(root, state.plan.path);
  const text = fs.readFileSync(planAbs, 'utf8');
  const specPath = state.plan.spec ? path.resolve(root, state.plan.spec) : null;
  const e = emitPlan(text, { planPath: planAbs, root, specPath, maxWidth: state.plan.maxWidth });
  if (e.out === null) return { changed: true, ask: invalidPlanAsk(e.errors) };
  return { changed: e.out.digest !== state.plan.digest, ask: null };
}

// Plano antigo (id fora da regra, ou regra que entrou no check a partir da 2.8.0): o dono precisa corrigir o plano, não é "plano mudou".
// Outros erros do check seguem como plan-changed. Texto curto: cabe no read assinado.
const NEW_RULES = ['evidence-connector', 'external-test-first', 'test-first-no-test', 'dep-forward', 'evidence-roadmap-folder', 'file-placeholder'];

function invalidPlanAsk(errors) {
  const ids = errors.filter((x) => (x.code === 'id-invalid' && x.top === true) || (x.code === 'spec-invalid' && Array.isArray(x.inner) && x.inner.some((i) => i.code === 'id-invalid' && i.top === true)));
  const list = (items, max) => items.slice(0, 3).map((x) => x.code + ': ' + String(x.message).slice(0, max)).join('; ');
  if (ids.length) return 'o plano não passa no check (' + list(ids, 160) + '); renomeie o id em plan.md e spec.md (mesmo valor, ^[A-Za-z0-9._-]{1,64}$), rode init --restart e relance sem answers';
  // Dentro de spec-invalid o inner só tem código e ref: a mensagem é a do erro de fora.
  const rules = errors.flatMap((x) => (x.code === 'spec-invalid' ? (x.inner || []).map((i) => ({ code: i.code, message: x.message })) : [x])).filter((x) => NEW_RULES.includes(x.code));
  if (!rules.length) return null;
  return 'o plano não passa numa regra nova do check (' + list(rules, 100) + '); corrija plan.md (ou spec.md), rode init --restart e relance sem answers';
}

const NO_PLAN_QUESTION = 'não há plano em docs/plans/ que corresponda; quer escrever o plano agora com a skill plan-writer?';

// Sufixo de pasta só conta como ID quando o texto tem forma de ID (letras e número, como E7).
const ID_SHAPE = /^[a-z]+[0-9]+$/;

function findPlans(dir, out = []) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    if (e.isDirectory()) {
      if (e.name === 'node_modules' || e.name === '.git') continue;
      findPlans(path.join(dir, e.name), out);
    } else if (e.isFile() && e.name === 'plan.md') out.push(path.join(dir, e.name));
  }
  return out;
}

// Escolhe o plano sem perguntar quando há um candidato forte; senão devolve a pergunta (nunca escolhe no empate).
export function selectPlan({ root, query = null }) {
  const plansDir = path.join(root, 'docs', 'plans');
  const items = findPlans(plansDir).map((abs) => {
    let id = null;
    try {
      const d = readDataBlock(fs.readFileSync(abs, 'utf8')).data;
      if (d && typeof d.id === 'string') id = d.id;
    } catch {
      // plano ilegível: candidato sem id
    }
    const stateFile = path.join(path.dirname(abs), 'progress.json');
    let hasState = false;
    let status = null;
    if (fs.existsSync(stateFile)) {
      hasState = true;
      try {
        status = JSON.parse(fs.readFileSync(stateFile, 'utf8').replace(/^﻿/, ''))?.run?.status ?? null;
      } catch {
        // estado ilegível: não é candidato forte
      }
    }
    return { rel: slash(path.relative(root, abs)), folder: path.basename(path.dirname(abs)), id, hasState, status };
  }).sort((a, b) => (a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0));

  const ask = (list, text) => ({ question: text, candidates: list.map((i) => i.rel) });
  const names = (list) => list.map((i) => i.rel).join(', ');

  if (query !== null && String(query).trim() !== '') {
    const q = String(query).trim().toLowerCase();
    // O caminho do plano (relativo, com ./ ou absoluto dentro da raiz) é escolha forte.
    let qRel = q;
    if (path.isAbsolute(String(query).trim())) {
      qRel = slash(path.relative(root, path.resolve(String(query).trim()))).toLowerCase();
    } else {
      qRel = slash(q).replace(/^(\.\/)+/, '');
    }
    const byPath = items.find((i) => i.rel.toLowerCase() === qRel);
    if (byPath) return { choice: byPath.rel };
    const strong = items.filter((i) => {
      const folder = i.folder.toLowerCase();
      return folder === q || (ID_SHAPE.test(q) && folder.endsWith('-' + q)) || (i.id !== null && i.id.toLowerCase() === q);
    });
    if (strong.length === 1) return { choice: strong[0].rel };
    if (strong.length > 1) return ask(strong, 'mais de um plano corresponde a "' + query + '": ' + names(strong) + '. Qual deles?');
    const weak = items.filter((i) => i.rel.toLowerCase().includes(q));
    if (weak.length) return ask(weak, 'nenhum plano corresponde exatamente a "' + query + '"; parecidos: ' + names(weak) + '. Qual deles?');
    return ask([], NO_PLAN_QUESTION);
  }

  if (items.length === 0) return ask([], NO_PLAN_QUESTION);
  const running = items.filter((i) => i.hasState && i.status !== null && i.status !== 'completed');
  if (running.length === 1) return { choice: running[0].rel };
  if (running.length === 0) {
    const fresh = items.filter((i) => !i.hasState);
    if (fresh.length === 1 && items.length === 1) return { choice: fresh[0].rel };
    if (fresh.length === 1 && items.every((i) => i.hasState === false || i.status === 'completed')) return { choice: fresh[0].rel };
  }
  const list = running.length > 1 ? running : items;
  return ask(list, 'qual plano executar? ' + names(list));
}

function runSelect(rest, io) {
  let parsed;
  try {
    parsed = parseArgs(rest, ['--query', '--root'], ['--json']);
  } catch (e) {
    io.stderr.write(e.message + '\n' + USAGE + '\n');
    return 2;
  }
  if (parsed.pos.length) {
    io.stderr.write('argumento extra: ' + parsed.pos[0] + '\n' + USAGE + '\n');
    return 2;
  }
  const g = parsed.opts.root ? null : git(process.cwd(), ['rev-parse', '--show-toplevel']);
  const root = path.resolve(parsed.opts.root ?? g ?? process.cwd());
  const r = selectPlan({ root, query: parsed.opts.query ?? null });
  if (parsed.opts.json) io.stdout.write(JSON.stringify({ tool: 'progress', command: 'select', ok: true, ...r, errors: [], warnings: [] }, null, 2) + '\n');
  else if (r.choice) io.stdout.write(r.choice + '\n');
  else {
    io.stdout.write(r.question + '\n');
    for (const c of r.candidates) io.stdout.write('  ' + c + '\n');
  }
  return 0;
}

export function main(argv, io = { stdout: process.stdout, stderr: process.stderr }) {
  const out = (s) => io.stdout.write(s + '\n');
  const err = (s) => io.stderr.write(s + '\n');
  const bad = (s) => {
    err(s);
    return 2;
  };
  const [cmd, ...rest] = argv;
  if (!cmd) return bad(USAGE);
  if (!['init', 'next', 'apply', 'show', 'select', 'read', 'token', 'brief', 'report'].includes(cmd)) return bad('comando desconhecido: ' + cmd + '\n' + USAGE);
  if (cmd === 'select') return runSelect(rest, io);
  if (cmd === 'token') {
    if (rest.length) return bad('argumento extra: ' + rest[0] + '\n' + USAGE);
    out(crypto.randomBytes(16).toString('hex'));
    return 0;
  }

  let parsed;
  try {
    if (cmd === 'init') parsed = parseArgs(rest, ['--spec', '--max-width', '--piece', '--base', '--commits'], ['--restart', '--json']);
    else if (cmd === 'apply') parsed = parseArgs(rest, ['--step', '--steps', '--value', '--text', '--agent-id', '--sha', '--tier', '--events', '--nonce'], ['--json']);
    else if (cmd === 'read') parsed = parseArgs(rest, ['--nonce', '--page', '--slice'], ['--json']);
    else if (cmd === 'next') parsed = parseArgs(rest, [], ['--json']);
    else if (cmd === 'brief') parsed = parseArgs(rest, ['--step'], ['--accept', '--json']);
    else if (cmd === 'report') parsed = parseArgs(rest, [], []);
    else parsed = parseArgs(rest, [], ['--current', '--json']);
  } catch (e) {
    return bad(e.message + '\n' + USAGE);
  }
  const { opts, pos } = parsed;
  const json = opts.json === true;
  if (cmd === 'show' && json && !opts.current) return bad('show --json exige --current\n' + USAGE);
  if (cmd === 'brief' && (!opts.accept || !/^\d+$/.test(opts.step ?? ''))) return bad('brief exige --step <n> e --accept\n' + USAGE);
  const batch = cmd === 'apply' && opts.events !== undefined;
  const want = cmd === 'apply' && !batch ? 2 : 1;
  if (pos.length < want) return bad(USAGE);
  if (pos.length > want) return bad('argumento extra: ' + pos[want] + '\n' + USAGE);
  const file = pos[0];

  // show answers in one line; the other commands keep the indented form.
  const result = (code, extra) => {
    out(JSON.stringify({ tool: 'progress', command: cmd, path: file, ok: code === 0, ...extra, errors: extra.errors ?? [], warnings: extra.warnings ?? [] }, null, cmd === 'show' ? 0 : 2));
    return code;
  };
  const refuse = (code, message) => {
    if (json) result(1, { code, errors: [{ code, message }] });
    else err('ERROR ' + code + ': ' + message);
    return 1;
  };

  if (cmd === 'init') {
    let maxWidth = 4;
    if (opts['max-width'] !== undefined) {
      if (!/^\d+$/.test(opts['max-width']) || Number(opts['max-width']) < 1) return bad('--max-width exige um inteiro >= 1\n' + USAGE);
      maxWidth = Number(opts['max-width']);
    }
    const commits = opts.commits ?? 'none';
    if (!['per-step', 'none'].includes(commits)) return bad('--commits exige per-step ou none\n' + USAGE);
    let text;
    try {
      text = fs.readFileSync(file, 'utf8');
    } catch (e) {
      return bad('não foi possível ler ' + file + ': ' + e.message);
    }
    const planAbs = path.resolve(file);
    const dir = path.dirname(planAbs);
    const block = readDataBlock(text);
    if (block.data === null && block.error.code === 'data-block-missing') return refuse('plan-no-data-block', NO_DATA_BLOCK);
    const g = git(dir, ['rev-parse', '--show-toplevel']);
    const root = g ? path.resolve(g) : dir;
    const rel = (p) => slash(path.relative(root, path.resolve(p)));
    const specPath = opts.spec ?? null;
    const e = emitPlan(text, { planPath: file, specPath, maxWidth });
    if (e.errors.length) {
      const codes = [...new Set(e.errors.map((x) => x.code))].join(', ');
      if (json) result(1, { code: 'plan-invalid', errors: e.errors.map((x) => ({ code: x.code, ref: x.ref, message: x.message })), warnings: e.warnings });
      else {
        err('ERROR plan-invalid: ' + codes);
        for (const x of e.errors) err('ERROR ' + x.code + ' ' + x.ref + ': ' + x.message);
      }
      return 1;
    }
    const stateFile = path.join(dir, 'progress.json');
    if (fs.existsSync(stateFile)) {
      // Unreadable or other-schema state: owner unknown, so --restart may rebuild it.
      let owner = null;
      try {
        const found = readState(stateFile).state.plan?.path;
        if (typeof found === 'string') owner = found;
      } catch {}
      if (owner !== null && owner !== rel(planAbs)) {
        return refuse('state-other-plan', stateFile + ' é do plano ' + owner + ', não de ' + rel(planAbs) + '; cada plano precisa de pasta própria');
      }
      if (!opts.restart) return refuse('state-exists', 'já existe ' + stateFile + (owner === null ? '' : ' do plano ' + owner) + '; use --restart para recriar');
    }

    const now = new Date().toISOString();
    const defaults = [];
    let base = opts.base ?? null;
    if (base === null) {
      base = defaultBase(dir);
      if (base !== null) defaults.push({ event: 'default', what: 'base', value: base, at: now });
    }
    const state = initState(e.out, {
      planPath: rel(planAbs),
      spec: specPath === null ? null : rel(specPath),
      piece: opts.piece ?? null,
      base,
      commits,
      now,
    });
    state.history.push(...defaults);

    const c = checkPlan(text, { planPath: file, specPath });
    const waves = new Map(state.steps.map((s) => [s.n, s.wave]));
    const briefs = buildBriefs(e.out.plan, { spec: c.spec ?? null, prose: block.prose, waves });
    fs.mkdirSync(path.join(dir, 'briefs'), { recursive: true });
    for (const b of briefs) fs.writeFileSync(path.join(dir, 'briefs', b.name), toLF(b.text));
    writeDigests(stateFile, Object.fromEntries(briefs.map((b) => [b.name, briefDigest(b.text)])), []);
    writeState(stateFile, fs.existsSync(stateFile) ? fs.readFileSync(stateFile) : null, state);

    if (json) result(0, { stateFile, waves: state.waves, warnings: e.warnings });
    else {
      for (const w of state.waves) out(waveLine(state, w));
      out('Estado gravado em ' + stateFile);
    }
    return 0;
  }

  let st;
  try {
    st = readState(file);
  } catch (e) {
    if (e.code === 'state-schema') return refuse(e.code, e.message);
    return bad(e.code === 'state-unreadable' ? e.message : 'não foi possível ler ' + file + ': ' + e.message);
  }
  const { state, bytes } = st;

  if (cmd === 'report') {
    out(reportText(state, file));
    return 0;
  }

  if (cmd === 'show') {
    // --current: the steps of the current wave, and those in progress or held in another one.
    const steps = opts.current ? state.steps.filter((s) => s.wave === state.run.wave || ['launched', 'review-owed', 'waiting-manual'].includes(s.status)) : state.steps;
    if (json) {
      return result(0, { run: { status: state.run.status, wave: state.run.wave }, current: steps.map((s) => ({ n: s.n, title: s.title, wave: s.wave, status: s.status, attempts: s.attempts, sha: s.sha ?? null })) });
    }
    out('Execução: ' + state.run.status + ' (onda ' + state.run.wave + ')');
    out(['n', 'título', 'onda', 'nível/effort', 'portão', 'externo', 'status', 'tentativas', 'sha'].join(' | '));
    for (const s of steps) {
      out([s.n, s.title, s.wave, s.tier + '/' + s.effort, s.gate ? 'sim' : 'não', s.external ? 'sim' : 'não', s.status, s.attempts, s.sha ?? '-'].join(' | '));
    }
    return 0;
  }

  if (cmd === 'next') {
    let action;
    try {
      const pc = planChanged(state, file);
      const ask = pc.ask ?? (pc.changed ? null : briefDrift(state, file));
      action = ask ? { action: 'ask', question: ask } : pc.changed ? { action: 'plan-changed' } : nextAction(state);
    } catch (e) {
      return bad('não foi possível conferir o plano: ' + e.message);
    }
    if (json) result(0, { action });
    else out('Próxima ação: ' + JSON.stringify(action));
    return 0;
  }

  if (cmd === 'read') {
    if (opts.nonce === undefined) return bad('read exige --nonce\n' + USAGE);
    let changed;
    try {
      changed = planChanged(state, file);
    } catch (e) {
      return bad('não foi possível conferir o plano: ' + e.message);
    }
    const base = path.dirname(path.resolve(file));
    const g = git(base, ['rev-parse', '--show-toplevel']);
    const planAsk = changed.ask ?? (changed.changed ? null : briefDrift(state, file));
    if (opts.slice !== undefined) {
      if (opts.page !== undefined) return bad('--slice e --page não se combinam');
      // Deterministic payload (no clock): sliced by sliceEnvelopes; nothing is written.
      const text = JSON.stringify(canon({ root: g ? path.resolve(g) : base, planChanged: changed.changed, ...(planAsk ? { planAsk } : {}), stateDigest: stateDigest(state), state: { ...state, history: [] } }));
      const envs = sliceEnvelopes({ tool: 'progress', command: 'read', nonce: opts.nonce, now: new Date().toISOString() }, text);
      const k = /^[0-9]+$/.test(opts.slice) ? Number(opts.slice) : -1;
      if (k < 0 || k >= envs.length) return bad('--slice deve ser um inteiro de 0 a ' + (envs.length - 1));
      out(JSON.stringify(envs[k]));
      return 0;
    }
    // The output stays under 30 KB (the Bash tool spills more to a file): compact JSON, and the steps split into pages of READ_PAGE_CHARS.
    // Page 0 carries the state without its steps' tail; the other pages carry only steps. stateDigest is of the whole state, the same on every page.
    const page = opts.page === undefined ? 0 : Number(opts.page);
    const headBase = { tool: 'progress', command: 'read', nonce: opts.nonce, now: new Date().toISOString(), root: g ? path.resolve(g) : base, planChanged: changed.changed, ...(planAsk ? { planAsk } : {}), stateDigest: stateDigest(state) };
    const baseSize = JSON.stringify({ ...headBase, nonce: '', page: 0, pages: 0, state: { ...state, history: [], steps: [] } }).length + 400;
    const pages = readPages(state.steps, baseSize);
    if (!Number.isInteger(page) || page < 0 || page >= pages.length) return bad('--page deve ser um inteiro de 0 a ' + (pages.length - 1));
    const head = { ...headBase, page, pages: pages.length };
    const body = page === 0 ? { ...head, state: { ...state, history: [], steps: pages[0] } } : { ...head, steps: pages[page] };
    out(JSON.stringify(signed(body)));
    return 0;
  }

  if (cmd === 'brief') {
    const n = Number(opts.step);
    const target = state.steps.find((s) => s.n === n);
    if (!target) return refuse('unknown-step', 'passo inexistente: ' + n);
    const text = readBrief(file, target);
    if (text === null) return refuse('brief-missing', 'brief do passo ' + n + ' não pode ser lido: ' + target.brief + '; nada foi gravado');
    const key = briefKey(target);
    const sharing = state.steps.filter((s) => s.external && briefKey(s) === key);
    const held = sharing.filter((s) => !VOIDABLE.includes(s.status) && !NEVER_RELAUNCH.includes(s.status) && (s.preLaunchReview || s.authorized));
    if (held.length) {
      return refuse('external-not-voidable', 'revisão prévia ou autorização não podem ser anuladas agora em ' + held.map((s) => 'T' + s.n + ' (' + s.status + ')').join(', ') + '; restaure o texto do brief; ou, para ficar com o texto novo, responda ou libere o passo retido de que ele depende '
        + '(progress.mjs apply <progress.json> release --step <passo retido> se ele estiver skip-manual, ou answer --step <passo retido> --value <resposta>): o passo que espera volta a pending sozinho, e então aceite o brief de novo; nada foi gravado');
    }
    const voided = sharing.filter((s) => VOIDABLE.includes(s.status)).map((s) => s.n);
    let expected = bytes;
    if (voided.length) {
      const r = applyEvents(state, voided.map((step) => ({ type: 'card-changed', step })), new Date().toISOString());
      if (!r.ok) return refuse(r.code, r.message);
      try {
        writeState(file, bytes, r.state);
      } catch (e) {
        if (e.code === 'concurrent-change') return refuse(e.code, e.message);
        return bad('não foi possível gravar ' + file + ': ' + e.message);
      }
      expected = Buffer.from(stateText(r.state));
    }
    // Sem digests.json, aceitar liga a conferência com o conteúdo atual de todos os briefs.
    let map = readDigests(file);
    if (map === null) {
      map = {};
      for (const s of state.steps) {
        const t = readBrief(file, s);
        if (t !== null) map[briefKey(s)] = briefDigest(t);
      }
    }
    map[key] = briefDigest(text);
    // O aceite vale para o estado conferido acima: um passo revisado nesse meio tempo não pode ficar com o resumo novo.
    if (!unchanged(file, expected)) return refuse('concurrent-change', 'progress.json mudou desde a leitura; o resumo do brief não foi gravado');
    try {
      writeDigests(file, map, [...readAccepted(file), { brief: target.brief, step: n, at: new Date().toISOString(), voided }]);
    } catch (e) {
      return bad('não foi possível gravar ' + digestsPath(file) + ': ' + e.message);
    }
    const message = 'resumo de ' + target.brief + ' atualizado; ' + (voided.length
      ? 'revisão prévia e autorização anuladas em: ' + voided.map((x) => 'T' + x).join(', ')
      : 'revisão prévia e autorização não foram tocadas');
    if (json) result(0, { voided, message });
    else out(message);
    return 0;
  }

  if (batch) {
    if (opts.nonce === undefined) return bad('apply --events exige --nonce\n' + USAGE);
    let load;
    try {
      load = JSON.parse(decodeURIComponent(opts.events));
    } catch (e) {
      return bad('--events ilegível: ' + e.message);
    }
    if (!load || typeof load !== 'object' || Array.isArray(load)) return bad('--events exige um objeto { expect, events, digest }');
    const { digest, ...rest } = load;
    if (digest !== fnv1a(JSON.stringify(canon(rest)))) return bad('--events: digest da carga não confere; nada foi gravado');
    const now = new Date().toISOString();
    const reply = (ok, code, extra) => {
      out(JSON.stringify(signed({ tool: 'progress', command: 'apply', nonce: opts.nonce, now, ok, code, ...extra, action: ok ? nextAction(extra.finalState) : null, stateDigest: stateDigest(extra.finalState), finalState: undefined })));
      return ok ? 0 : 1;
    };
    if (rest.expect !== stateDigest(state)) return reply(false, 'concurrent-change', { finalState: state });
    const r = applyEvents(state, rest.events, now);
    if (!r.ok) return reply(false, r.code, { index: r.index, finalState: state });
    try {
      writeState(file, bytes, r.state);
    } catch (e) {
      if (e.code === 'concurrent-change') return reply(false, 'concurrent-change', { finalState: state });
      return bad('não foi possível gravar ' + file + ': ' + e.message);
    }
    const lost = appendAnswers(file, r.state, rest.events);
    // Resposta assinada, para a execução em curso parar: o estado já foi gravado e o próximo read pergunta.
    if (lost) return reply(false, 'answer-not-appended', { message: lost.slice(0, 300), finalState: r.state });
    return reply(true, null, { finalState: r.state });
  }

  // apply
  const type = pos[1];
  if (!EVENT_TYPES.includes(type)) return bad('evento desconhecido: ' + type + '\n' + USAGE);
  const event = { type };
  if (opts.step !== undefined) {
    if (!/^\d+$/.test(opts.step)) return bad('--step exige um inteiro\n' + USAGE);
    event.step = Number(opts.step);
  }
  if (opts.steps !== undefined) {
    if (!/^\d+(,\d+)*$/.test(opts.steps)) return bad('--steps exige números separados por vírgula\n' + USAGE);
    event.steps = opts.steps.split(',').map(Number);
  }
  if (opts.value !== undefined) event.value = opts.value;
  if (opts.text !== undefined) event.text = opts.text;
  if (opts['agent-id'] !== undefined) event.agentId = opts['agent-id'];
  if (opts.sha !== undefined) event.sha = opts.sha;
  if (opts.tier !== undefined) event.tier = opts.tier;

  const r = applyEvent(state, event, new Date().toISOString());
  if (!r.ok) return refuse(r.code, r.message);
  try {
    writeState(file, bytes, r.state);
  } catch (e) {
    if (e.code === 'concurrent-change') return refuse(e.code, e.message);
    return bad('não foi possível gravar ' + file + ': ' + e.message);
  }
  const lost = appendAnswers(file, r.state, [event]);
  if (lost) return bad(lost);
  const action = nextAction(r.state);
  if (json) result(0, { action });
  else out('Próxima ação: ' + JSON.stringify(action));
  return 0;
}

function isMainModule() {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isMainModule()) process.exitCode = main(process.argv.slice(2));
