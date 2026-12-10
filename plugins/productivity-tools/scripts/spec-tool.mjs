#!/usr/bin/env node
// spec-tool: valida um spec com bloco de dados `json data` no esquema spec/1.
// Uso: node spec-tool.mjs check|emit|summary|load <spec.md> (ver USAGE)
// Saida: 0 sem erro, 1 com erro, 2 uso invalido ou arquivo ilegivel.
// load sai 0 sempre que mediu (os codigos de check e emit vao no JSON) e 2 so em erro de uso.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readDataBlock } from '../lib/data-block.mjs';
import { norm, parseVerifyTag, parseRoadmapTexts, EXECUTABLE_KINDS } from '../lib/roadmap-format.mjs';

export const SCHEMA = 'spec/1';
const MODES = ['unattended', 'interactive'];
const COSTS = ['low', 'medium', 'high'];
const SCOPES = ['local', 'contract'];
const KINDS = ['data', 'credential', 'acceptance', 'decision'];

const collapse = (s) => norm(s).replace(/\s+/g, ' ').trim();
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isStr = (v) => typeof v === 'string' && v.trim() !== '';
// o id vira nome de pasta de provas e de task: só caracteres seguros, até 64
const ID_RE = /^[A-Za-z0-9._-]{1,64}$/;

const RECORDS = {
  rulings: { prefix: 'R', fields: ['id', 'question', 'decision', 'basis', 'alternative', 'costIfWrong', 'reversible', 'scope', 'contradicts'] },
  needsPerson: { prefix: 'H', fields: ['id', 'kind', 'what', 'why', 'blocking', 'workaround', 'blq'] },
  externalEffects: { prefix: 'X', fields: ['id', 'what', 'target'] },
  edgeCases: { prefix: 'C', fields: ['id', 'input', 'expected'] },
};
const TOP = ['schema', 'id', 'title', 'mode', 'acceptance', 'rulings', 'needsPerson', 'externalEffects', 'edgeCases', 'removedTests'];

// Le a pasta do roadmap: config, estrategia e arquivos de estado existentes.
export function loadRoadmap(dir) {
  const cfgPath = path.join(dir, 'roadmap.config.json');
  let cfg;
  try {
    cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
  } catch (e) {
    throw new Error(`roadmap ilegível em ${dir}: ${e.message}`);
  }
  const readIf = (rel) => {
    try {
      return fs.readFileSync(path.join(dir, rel), 'utf8');
    } catch {
      return null;
    }
  };
  const files = {};
  for (const [role, rel] of Object.entries(cfg.files || {})) {
    if (typeof rel === 'string') files[role] = readIf(rel);
  }
  const strategy = typeof cfg.strategy === 'string' ? readIf(cfg.strategy) : null;
  if (strategy === null) throw new Error(`estratégia não encontrada em ${dir} (${cfg.strategy})`);
  const parsed = parseRoadmapTexts({ strategy, files });
  const rows = parsed.blocks.state && parsed.blocks.state.blockers ? parsed.blocks.state.blockers.rows : [];
  return { cards: parsed.cards, openBlockers: new Set(rows.map((r) => r[0])) };
}

// Valida os registros de uma lista (rulings, needsPerson, externalEffects, edgeCases): usada por spec-tool e plan-tool.
export function checkRecords(name, items, { roadmap = null } = {}) {
  const errors = [];
  const warnings = [];
  const err = (code, ref, message) => errors.push({ code, ref, message });
  const warn = (code, ref, message) => warnings.push({ code, ref, message });
  const spec = RECORDS[name];
  const pat = new RegExp(`^${spec.prefix}\\d+$`);
  const seen = new Set();
  items.forEach((item, i) => {
    const pos = i + 1;
    if (!isObj(item)) return err('field-type', `${name}[${pos}]`, 'item deve ser um objeto');
    let ref = `${name}[${pos}]`;
    if (!('id' in item)) err('field-missing', ref, 'campo "id" ausente');
    else if (typeof item.id !== 'string' || !pat.test(item.id)) {
      ref = String(item.id);
      err('id-invalid', ref, `id ${JSON.stringify(item.id)} fora do padrão ${spec.prefix}<n>`);
    } else {
      ref = item.id;
      if (seen.has(ref)) err('id-duplicate', ref, `id "${ref}" repetido`);
      seen.add(ref);
    }
    for (const k of Object.keys(item)) {
      if (!spec.fields.includes(k)) warn('field-unknown', `${name}[${pos}].${k}`, `campo desconhecido "${k}"`);
    }
    const need = (k, ok, what) => {
      if (!(k in item)) err('field-missing', ref, `campo "${k}" ausente`);
      else if (!ok(item[k])) err('field-type', ref, `"${k}" deve ser ${what}`);
    };
    if (name === 'rulings') {
      for (const k of ['question', 'decision']) need(k, isStr, 'uma string não vazia');
      need('alternative', (v) => typeof v === 'string', 'uma string (pode ser vazia)');
      need('contradicts', (v) => v === null || (typeof v === 'string' && /^(DEC-\d+|G\d+)$/.test(v)), 'null ou DEC-<n>/G<n>');
      const bad = [];
      if (!isStr(item.basis)) bad.push('basis');
      if (!COSTS.includes(item.costIfWrong)) bad.push('costIfWrong');
      if (typeof item.reversible !== 'boolean') bad.push('reversible');
      if (!SCOPES.includes(item.scope)) bad.push('scope');
      if (bad.length) err('ruling-incomplete', ref, `campos ausentes ou fora do domínio: ${bad.join(', ')}`);
    } else if (name === 'needsPerson') {
      for (const k of ['what', 'why']) need(k, isStr, 'uma string não vazia');
      if (!KINDS.includes(item.kind)) err('needs-person-kind', ref, `"kind" deve ser ${KINDS.join(', ')}`);
      if (typeof item.blocking !== 'boolean') err('needs-person-blocking', ref, '"blocking" é obrigatório e booleano');
      need('workaround', (v) => typeof v === 'string', 'uma string');
      if (item.blocking === false && !isStr(item.workaround)) err('needs-person-workaround', ref, 'item não bloqueante precisa de "workaround" não vazio');
      if (item.blq !== undefined && item.blq !== null && !(typeof item.blq === 'string' && /^BLQ-\d+$/.test(item.blq))) err('field-type', ref, '"blq" deve ser BLQ-<n>');
      else if (roadmap && typeof item.blq === 'string' && !roadmap.openBlockers.has(item.blq)) err('needs-person-blq', ref, `${item.blq} não está aberto no roadmap`);
    } else if (name === 'externalEffects') {
      for (const k of ['what', 'target']) need(k, isStr, 'uma string não vazia');
    } else {
      for (const k of ['input', 'expected']) need(k, isStr, 'uma string não vazia');
    }
  });
  if (name === 'edgeCases' && items.length > 5) warn('edge-cases-limit', 'edgeCases', `${items.length} casos de borda; o limite é 5`);
  return { errors, warnings };
}

// E36: removedTests (opcional): testes removidos de propósito, declarados com motivo; (file, name, gate) é a chave.
const REMOVED_FIELDS = ['file', 'name', 'why', 'gate'];
export function checkRemovedTests(list, err, warn, ref = 'removedTests') {
  if (!Array.isArray(list)) return err('field-type', ref, `"${ref}" deve ser uma lista`);
  const keys = new Map();
  list.forEach((item, i) => {
    const at = `${ref}[${i + 1}]`;
    if (!isObj(item)) return err('field-type', at, 'item deve ser um objeto');
    for (const k of Object.keys(item)) {
      if (!REMOVED_FIELDS.includes(k)) warn('field-unknown', `${at}.${k}`, `campo desconhecido "${k}"`);
    }
    let ok = true;
    for (const k of ['file', 'name', 'why']) {
      if (!isStr(item[k])) {
        ok = false;
        err('field-type', at, `"${k}" deve ser uma string não vazia`);
      }
    }
    if ('gate' in item && typeof item.gate !== 'string') {
      ok = false;
      err('field-type', at, '"gate" deve ser uma string');
    }
    if (!ok) return;
    const pair = JSON.stringify([item.file, item.name]);
    const gates = keys.get(pair) || new Set();
    const g = 'gate' in item ? item.gate : null;
    if (gates.has(g) || (g === null && gates.size) || (g !== null && gates.has(null))) {
      err('removed-duplicate', at, `teste removido "${item.name}" de ${item.file} repetido`);
    }
    gates.add(g);
    keys.set(pair, gates);
  });
}

// E56: acha o conector em prosa de uma evidência executável ("cmd a e cmd b"): o shell entregaria o resto
// como argumento do primeiro comando. Devolve o token como está escrito, ou null.
export function proseConnector(evidence) {
  // par de crases externo: só quando envolve a evidência inteira
  const wrapped = evidence.length > 1 && evidence.startsWith('`') && evidence.indexOf('`', 1) === evidence.length - 1;
  const src = wrapped ? evidence.slice(1, -1) : evidence;
  // varredura de shell simples: trecho entre aspas ou crases e caractere escapado ficam no token em que estão
  const tokens = [];
  let token = '';
  let quote = null;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (ch === '\\' && quote !== "'") {
      token += src.slice(i, i + 2);
      i++;
    } else if (quote === null && /\s/.test(ch)) {
      if (token) tokens.push(token);
      token = '';
    } else {
      token += ch;
      if (ch === quote) quote = null;
      else if (quote === null && (ch === "'" || ch === '"' || ch === '`')) quote = ch;
    }
  }
  if (token) tokens.push(token);
  const isConnector = (t) => t === 'e' || t === '+' || /^(and|or|ou)$/i.test(t);
  return tokens.slice(1, -1).find(isConnector) ?? null;
}

export function checkSpec(text, { roadmap = null } = {}) {
  const errors = [];
  const warnings = [];
  const err = (code, ref, message, extra) => errors.push({ code, ref, message, ...extra });
  const warn = (code, ref, message) => warnings.push({ code, ref, message });

  const read = readDataBlock(text);
  if (read.error) {
    err(read.error.code, '-', read.error.message);
    return { data: null, errors, warnings };
  }
  const data = read.data;
  if (!isObj(data)) {
    err('field-type', '-', 'o bloco de dados deve ser um objeto JSON');
    return { data, errors, warnings };
  }

  // campos de topo
  if (!('schema' in data)) err('field-missing', 'schema', 'campo obrigatório "schema" ausente');
  else if (data.schema !== SCHEMA) err('schema-version', 'schema', `esperado "${SCHEMA}", encontrado ${JSON.stringify(data.schema)}`);
  if (!('id' in data)) err('field-missing', 'id', 'campo obrigatório "id" ausente');
  else if (!isStr(data.id)) err('field-type', 'id', '"id" deve ser uma string não vazia');
  else if (!ID_RE.test(data.id)) err('id-invalid', 'id', `"id" deve casar com ${ID_RE.source} (letras, dígitos, ".", "_" e "-", de 1 a 64 caracteres), encontrado ${JSON.stringify(data.id)}`, { top: true });
  if ('title' in data && typeof data.title !== 'string') err('field-type', 'title', '"title" deve ser string');
  if (!('mode' in data)) err('field-missing', 'mode', 'campo obrigatório "mode" ausente');
  else if (!MODES.includes(data.mode)) err('field-type', 'mode', `"mode" deve ser ${MODES.map((m) => `"${m}"`).join(' ou ')}`);
  for (const k of Object.keys(data)) {
    if (!TOP.includes(k)) warn('field-unknown', k, `campo desconhecido "${k}" (o esquema cresce por versão)`);
  }

  const list = (name) => {
    if (!(name in data)) {
      err('field-missing', name, `campo obrigatório "${name}" ausente`);
      return null;
    }
    if (!Array.isArray(data[name])) {
      err('field-type', name, `"${name}" deve ser uma lista`);
      return null;
    }
    return data[name];
  };

  const acceptance = list('acceptance');
  if (acceptance) {
    if (acceptance.length === 0) err('field-missing', 'acceptance', '"acceptance" precisa de ao menos um item');
    const seen = new Set();
    acceptance.forEach((item, i) => {
      const pos = i + 1;
      if (!isObj(item)) return err('field-type', `acceptance[${pos}]`, 'item deve ser um objeto');
      const want = `AC${pos}`;
      let ref = want;
      if (!('id' in item)) err('field-missing', `acceptance[${pos}]`, 'campo "id" ausente');
      else if (item.id !== want) {
        ref = String(item.id);
        err('id-invalid', ref, `id ${JSON.stringify(item.id)} na posição ${pos}; esperado "${want}"`);
      } else if (seen.has(item.id)) err('id-duplicate', ref, `id "${ref}" repetido`);
      seen.add(item.id);
      if (!('text' in item)) err('field-missing', ref, 'campo "text" ausente');
      else if (!isStr(item.text)) err('field-type', ref, '"text" deve ser uma string não vazia');
      else {
        const p = parseVerifyTag(item.text);
        if (p.problem) err('acceptance-tag-invalid', ref, `marca {verify: ...} inválida: ${p.problem}`);
        if (p.tag && !p.problem && EXECUTABLE_KINDS.includes(p.tag.kind)) {
          const found = proseConnector(p.tag.evidence);
          if (found !== null) {
            err('evidence-connector', ref, `evidência com o conector "${found}" fora de aspas: o comando depois dele não rodaria; una os comandos com &&; um conector que é argumento vai entre aspas ('or', '+'); se a marca vem do card, corrija o card da estratégia`);
          }
        }
      }
      for (const k of Object.keys(item)) {
        if (k !== 'id' && k !== 'text') warn('field-unknown', `acceptance[${pos}].${k}`, `campo desconhecido "${k}"`);
      }
    });
  }

  if ('removedTests' in data) checkRemovedTests(data.removedTests, err, warn, 'removedTests');

  const card = roadmap && isStr(data.id) ? roadmap.cards.find((c) => c.id === data.id) : null;
  if (roadmap && isStr(data.id) && !card) err('card-not-found', 'id', `card "${data.id}" não existe no roadmap`);
  if (!roadmap && typeof data.id === 'string' && /^E\d+$/.test(data.id)) {
    warn('card-not-checked', 'id', 'id de deliverable sem --roadmap: critérios não conferidos contra o card');
  }
  if (card && acceptance) {
    const want = card.acceptance;
    if (want.length !== acceptance.length) {
      err('acceptance-count', 'acceptance', `o card ${card.id} tem ${want.length} critérios; o spec tem ${acceptance.length}`);
    }
    const n = Math.min(want.length, acceptance.length);
    for (let i = 0; i < n; i++) {
      const item = acceptance[i];
      if (!isObj(item) || !isStr(item.text)) continue;
      const ref = `AC${i + 1}`;
      const c = want[i];
      const s = parseVerifyTag(item.text);
      const head = `${ref}: `;
      const tail = ` (card: "${collapse(c.text).slice(0, 60)}...")`;
      if (collapse(s.text) !== collapse(c.text)) {
        err('acceptance-text', ref, `${head}texto diferente do card${tail}`);
        continue;
      }
      if (s.problem) continue; // ja reportado como acceptance-tag-invalid
      if (c.tag && !s.tag) err('acceptance-tag-missing', ref, `${head}falta a marca {verify: ...} do card${tail}`);
      else if (c.tag && s.tag) {
        const f = (t) => [t.kind, t.blq || '', collapse(t.evidence || '')].join('|');
        if (f(c.tag) !== f(s.tag)) err('acceptance-tag-differs', ref, `${head}marca {verify: ...} diferente da do card${tail}`);
      }
    }
  }

  for (const name of Object.keys(RECORDS)) {
    const items = list(name);
    if (!items) continue;
    const r = checkRecords(name, items, { roadmap });
    errors.push(...r.errors);
    warnings.push(...r.warnings);
  }

  return { data, errors, warnings };
}

export function emitSpec(text, { roadmap = null } = {}) {
  const { data, errors, warnings } = checkSpec(text, { roadmap });
  if (errors.length || !isObj(data)) return { errors, warnings, data };
  const out = JSON.parse(JSON.stringify(data));
  out.acceptance = out.acceptance.map((item) => {
    const p = parseVerifyTag(item.text);
    const verify = p.tag ? { kind: p.tag.kind, blq: p.tag.blq || null, evidence: p.tag.evidence } : null;
    return { ...item, verify, textWithoutTag: p.text };
  });
  return { errors, warnings, data: out };
}

export function summarize(text) {
  const read = readDataBlock(text);
  if (read.error) return { error: read.error, rulings: [], needsPerson: [], externalEffects: [], stops: [] };
  const d = isObj(read.data) ? read.data : {};
  const arr = (k) => (Array.isArray(d[k]) ? d[k].filter(isObj) : []);
  const rulings = arr('rulings');
  const needsPerson = arr('needsPerson');
  const externalEffects = arr('externalEffects');
  return { error: null, rulings, needsPerson, externalEffects, stops: stopsOf(rulings, needsPerson) };
}

export function stopsOf(rulings, needsPerson) {
  const filled = (v) => v !== null && v !== undefined && v !== '';
  return [
    ...rulings.filter((r) => (r.costIfWrong === 'high' && r.reversible === false) || filled(r.contradicts)).map((r) => r.id),
    ...needsPerson.filter((h) => h.blocking === true).map((h) => h.id),
  ];
}

const cell = (v) => (v === null || v === undefined ? '' : String(v)).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');

export const SUMMARY_LANGS = ['pt', 'en'];

export const SUMMARY_LABELS = {
  pt: {
    decisions: 'Decisões',
    people: 'Pessoas',
    effects: 'Efeitos externos',
    rulingCols: ['ID', 'Decisão', 'Custo se errada', 'Reversível', 'Alcance', 'Contradiz', 'Para'],
    personCols: ['ID', 'Tipo', 'O quê', 'Bloqueia', 'Contorno', 'BLQ', 'Para'],
    effectCols: ['ID', 'O quê', 'Alvo'],
    stop: 'para',
  },
  en: {
    decisions: 'Decisions',
    people: 'People',
    effects: 'External effects',
    rulingCols: ['ID', 'Decision', 'Cost if wrong', 'Reversible', 'Scope', 'Contradicts', 'Stop'],
    personCols: ['ID', 'Kind', 'What', 'Blocking', 'Workaround', 'BLQ', 'Stop'],
    effectCols: ['ID', 'What', 'Target'],
    stop: 'stop',
  },
};

export function mdTable(head, rows) {
  return [
    `| ${head.join(' | ')} |`,
    `|${head.map(() => '---').join('|')}|`,
    ...rows.map((r) => `| ${r.map(cell).join(' | ')} |`),
  ].join('\n');
}

export function formatRecords(s, { lang = 'pt' } = {}) {
  const L = SUMMARY_LABELS[lang];
  const stop = (id) => (s.stops.includes(id) ? L.stop : '');
  return [
    `## ${L.decisions}`,
    '',
    mdTable(L.rulingCols,
      s.rulings.map((r) => [r.id, r.decision, r.costIfWrong, r.reversible, r.scope, r.contradicts, stop(r.id)])),
    '',
    `## ${L.people}`,
    '',
    mdTable(L.personCols,
      s.needsPerson.map((h) => [h.id, h.kind, h.what, h.blocking, h.workaround, h.blq, stop(h.id)])),
    '',
  ].join('\n');
}

export function formatSummary(s, { lang = 'pt' } = {}) {
  const L = SUMMARY_LABELS[lang];
  return [
    formatRecords(s, { lang }),
    `## ${L.effects}`,
    '',
    mdTable(L.effectCols, s.externalEffects.map((x) => [x.id, x.what, x.target])),
    '',
  ].join('\n');
}

// Os três comandos git da carga: blob do arquivo em HEAD, HEAD e estado do worktree.
export function loadGit(wt, file) {
  const rel = path.relative(wt, file).split(path.sep).join('/');
  const run = (...args) => spawnSync('git', ['-C', wt, ...args], { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 });
  const line = (r) => (r.status === 0 ? r.stdout.toString('utf8').trim() : '');
  const blob = line(run('rev-parse', `HEAD:${rel}`));
  const head = line(run('rev-parse', 'HEAD'));
  const st = run('status', '--porcelain');
  return { blob, head, porcelain: { exit: st.status ?? 1, bytes: st.stdout ? st.stdout.length : 0 } };
}

// O objeto que check --json imprime.
function checkReport(file, r) {
  return {
    tool: 'spec-tool', schema: SCHEMA, path: file, errors: r.errors, warnings: r.warnings,
    summary: { errors: r.errors.length, warnings: r.warnings.length, exitCode: r.errors.length ? 1 : 0 },
  };
}

// O que emit produz: o objeto do stdout ou, com erro, as linhas do stderr.
function emitReport(file, text, roadmap) {
  const r = emitSpec(text, { roadmap });
  if (!r.errors.length) return { exit: 0, out: { tool: 'spec-tool', schema: SCHEMA, path: file, data: r.data }, errors: [] };
  const errors = r.errors.map((e) => `ERROR ${e.code} ${e.ref}: ${e.message}`);
  errors.push(`Result: ${r.errors.length} errors, ${r.warnings.length} warnings`);
  return { exit: 1, out: null, errors };
}

// check e emit de load; `failure` é a mensagem de arquivo ilegível ou roadmap recusado (código 2).
function loadReport(file, text, roadmap, failure) {
  if (failure !== null) return { check: { exit: 2, out: null }, emit: { exit: 2, out: null, errors: [failure] } };
  const out = checkReport(file, checkSpec(text, { roadmap }));
  return { check: { exit: out.summary.exitCode, out }, emit: emitReport(file, text, roadmap) };
}

const USAGE = [
  'uso: node spec-tool.mjs check <spec.md> [--roadmap <pasta>] [--json]',
  '     node spec-tool.mjs emit <spec.md> [--roadmap <pasta>]',
  '     node spec-tool.mjs summary <spec.md> [--lang pt|en] [--json]',
  '     node spec-tool.mjs load <spec.md> [--roadmap <pasta>] --worktree <wt>',
].join('\n');

export function main(argv, io = { stdout: process.stdout, stderr: process.stderr }) {
  const out = (s) => io.stdout.write(s + '\n');
  const bad = (s) => {
    io.stderr.write(s + '\n');
    return 2;
  };
  const [cmd, ...rest] = argv;
  if (!cmd) return bad(USAGE);
  if (cmd === '--help' || cmd === '-h') {
    out(USAGE);
    return 0;
  }
  if (!['check', 'emit', 'summary', 'load'].includes(cmd)) return bad(`comando desconhecido: ${cmd}\n${USAGE}`);
  const takesRoadmap = cmd !== 'summary';
  const takesJson = cmd === 'check' || cmd === 'summary';
  let file = null;
  let json = false;
  let roadmapDir = null;
  let lang = 'pt';
  let worktree = null;
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (a === '--json' && takesJson) json = true;
    else if (a === '--roadmap' && takesRoadmap) {
      if (i + 1 >= rest.length) return bad(`--roadmap exige uma pasta\n${USAGE}`);
      roadmapDir = rest[++i];
    }
    else if (a === '--worktree' && cmd === 'load') {
      if (i + 1 >= rest.length) return bad(`--worktree exige uma pasta\n${USAGE}`);
      worktree = rest[++i];
    }
    else if (a === '--lang' && cmd === 'summary') {
      const v = rest[i + 1];
      if (!SUMMARY_LANGS.includes(v)) return bad(`--lang exige um de: ${SUMMARY_LANGS.join(', ')}\n${USAGE}`);
      lang = v;
      i++;
    }
    else if (a.startsWith('--')) return bad(`opção desconhecida: ${a}\n${USAGE}`);
    else if (file === null) file = a;
    else return bad(`argumento extra: ${a}\n${USAGE}`);
  }
  if (!file || (cmd === 'load' && !worktree)) return bad(USAGE);
  let text;
  let roadmap = null;
  let failure = null;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (e) {
    failure = `não foi possível ler ${file}: ${e.message}`;
  }
  if (failure === null && roadmapDir !== null) {
    try {
      roadmap = loadRoadmap(roadmapDir);
    } catch (e) {
      failure = e.message;
    }
  }
  if (cmd === 'load') {
    out(JSON.stringify({ tool: 'spec-tool', command: 'load', path: file, ...loadReport(file, text, roadmap, failure), ...loadGit(worktree, file) }));
    return 0;
  }
  if (failure !== null) return bad(failure);
  if (cmd === 'summary') {
    const s = summarize(text);
    if (s.error) {
      io.stderr.write(`ERROR ${s.error.code} -: ${s.error.message}\n`);
      return 1;
    }
    if (json) out(JSON.stringify({ rulings: s.rulings, needsPerson: s.needsPerson, externalEffects: s.externalEffects, stops: s.stops }, null, 2));
    else out(formatSummary(s, { lang }));
    return 0;
  }
  if (cmd === 'emit') {
    const e = emitReport(file, text, roadmap);
    if (e.exit) {
      io.stderr.write(e.errors.join('\n') + '\n');
      return e.exit;
    }
    out(JSON.stringify(e.out)); // compact: the workflow load agent copies this stdout whole
    return 0;
  }
  const r = checkSpec(text, { roadmap });
  const code = r.errors.length ? 1 : 0;
  if (json) {
    out(JSON.stringify(checkReport(file, r), null, 2));
  } else {
    for (const e of r.errors) out(`ERROR ${e.code} ${e.ref}: ${e.message}`);
    for (const w of r.warnings) out(`WARN ${w.code} ${w.ref}: ${w.message}`);
    out(`Result: ${r.errors.length} errors, ${r.warnings.length} warnings`);
  }
  return code;
}

function isMainModule() {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isMainModule()) {
  process.exit(main(process.argv.slice(2)));
}
