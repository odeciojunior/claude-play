#!/usr/bin/env node
// plan-tool: valida um plano com bloco de dados `json data` no esquema plan/1 contra o spec.
// Uso: node plan-tool.mjs check <plan.md> [--spec <spec.md> | --no-spec] [--json] (ver USAGE)
// Saida: 0 sem erro, 1 com erro, 2 uso invalido ou arquivo ilegivel.
// load sai 0 sempre que mediu (os codigos de check e emit vao no JSON) e 2 so em erro de uso.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { readDataBlock } from '../lib/data-block.mjs';
import { norm, parseVerifyTag, EXECUTABLE_KINDS } from '../lib/roadmap-format.mjs';
import { checkSpec, checkRecords, checkRemovedTests, proseConnector, SUMMARY_LANGS, mdTable, stopsOf, formatRecords, loadGit } from './spec-tool.mjs';
import { route } from '../lib/routing.mjs';
import { canon, fnv1a, planDigest } from '../lib/plan-digest.mjs';

export const SCHEMA = 'plan/1';
const TOP = ['schema', 'id', 'title', 'spec', 'roadmap', 'constraints', 'externalPatterns', 'tasks', 'evidence', 'rulings', 'needsPerson', 'removedTests', 'waveTest'];
const TASK_FIELDS = ['n', 'title', 'deps', 'files', 'writes', 'score', 'produces', 'consumes', 'covers', 'testFirst', 'checks', 'locks', 'external', 'externalDedupe', 'noCommit'];
const MAX_TASK_COVERS = 5;
const MAX_TASK_CHECKS = 5;
const FILE_KINDS = ['create', 'modify', 'test'];
const SCORE_KEYS = ['ambiguity', 'reasoning', 'blast', 'verifiability'];
const EVIDENCE_FIELDS = ['ac', 'kind', 'command', 'external', 'externalDedupe', 'blq'];
const EVIDENCE_KINDS = ['test', 'smoke', 'integration', 'human', 'blocked'];

// Lista padrao de efeito externo (regex, flag i).
export const EXTERNAL_PATTERNS = [
  '\\bgit\\s+push\\b',
  '\\b(npm|pnpm|yarn)\\s+publish\\b',
  '\\bdeploy\\b',
  '\\bcurl\\b.*\\s(-X\\s*|--request[\\s=]+)[\\x27"]?(POST|PUT|PATCH|DELETE)\\b',
  // curl que envia corpo ou formulário é escrita (inclui flags combinadas como -sd); GET de leitura não é efeito externo.
  // -F exige campo nome=valor, para não casar -f (fail) sob a compilação sem diferenciar caixa.
  '\\bcurl\\b.*\\s(-[a-z]*d|--data(-[a-z]+)?|--json|--form(-string)?)(\\s|=|@|\\x27|")|\\bcurl\\b.*\\s-[a-z]*F\\s*[\\x27"]?[\\w-]+=',
  // PowerShell (e aliases irm/iwr): só com método de escrita (sem -Method o padrão é GET).
  '\\b(Invoke-(RestMethod|WebRequest)|irm|iwr)\\b.*-Method[\\s:=]+[\\x27"]?(POST|PUT|PATCH|DELETE)\\b',
  '(^|[\\s;&|(])scp(\\s|$)',
  '\\bsqlcmd\\b',
  '\\bkubectl\\s+(apply|delete|create|patch|rollout)\\b',
  '\\bterraform\\s+(apply|destroy)\\b',
  '\\bdocker\\s+push\\b',
  '\\bgh\\s+(pr\\s+(create|merge)|release\\s+create|issue\\s+create)\\b',
  '\\b(sendmail|mail)\\b',
  '\\bclaude\\s+plugin\\s+(update|install|marketplace\\s+(add|update))\\b',
];

const collapse = (s) => norm(s).replace(/\s+/g, ' ').trim();
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isStr = (v) => typeof v === 'string' && v.trim() !== '';
// o id vira nome de pasta de provas e de task: só caracteres seguros, até 64
const ID_RE = /^[A-Za-z0-9._-]{1,64}$/;
const isInt = (v) => Number.isInteger(v);
const isStrList = (v) => Array.isArray(v) && v.every((x) => typeof x === 'string');
const normPath = (p) => String(p).replace(/\\/g, '/').replace(/^(\.\/)+/, '');

// E144: os arquivos de dados do roadmap, que só as etapas de registro escrevem
const ROADMAP_DATA_FILES = ['state.md', 'log.md', 'decisions.md'];

// Segmentos de um comando de shell, cada um com o separador que o fecha. Aspas e barra invertida protegem
// o separador; o & de um redirecionamento (2>&1, &>) não separa.
function shellSegments(command) {
  const segments = [];
  let from = 0;
  for (const m of command.matchAll(/\\[\s\S]|'[^']*'|"(?:\\[\s\S]|[^"\\])*"|[<>]&|&>|>\||(\|\||&&|\|&?|;|&|\n)/g)) {
    if (m[1] === undefined) continue;
    segments.push({ text: command.slice(from, m.index), sep: m[1] });
    from = m.index + m[0].length;
  }
  segments.push({ text: command.slice(from), sep: '' });
  return segments;
}

// E168: git diff, log e status só comparam histórico, a não ser que a saída vá para um pipe ou que o
// segmento peça o conteúdo (-p, --patch, --no-index) ou rode outro comando por substituição.
const comparesHistory = ({ text, sep }) =>
  /^\s*git\s+(diff|log|status)(\s|$)/.test(text) && sep !== '|' && sep !== '|&' &&
  !/\$\(|`|[<>]\(/.test(text) && !/(^|\s)(-p|--patch|--no-index)(?=[\s=]|$)/.test(text.replace(/["']/g, ''));

// Nome do arquivo de dados da pasta `root` que o comando lê, ou null. O pedaço pode vir
// relativo, absoluto ou como <ref>:<caminho> (git show).
function roadmapDataRead(command, root) {
  const read = shellSegments(command).filter((s) => !comparesHistory(s)).map((s) => s.text).join(' ');
  const pieces = read.split(/[\s"'`;|&<>()]+/).map(normPath);
  return ROADMAP_DATA_FILES.find((name) => {
    const target = root + name;
    return pieces.some((p) => p === target || p.endsWith('/' + target) || p.endsWith(':' + target));
  }) ?? null;
}

// Esquema de uma tarefa. Devolve nada; os erros vao para `err`.
function checkTaskSchema(t, pos, err, warn) {
  const ref = `T${pos}`;
  if (!isObj(t)) return err('field-type', `tasks[${pos}]`, 'tarefa deve ser um objeto');
  for (const k of Object.keys(t)) {
    if (!TASK_FIELDS.includes(k)) warn('field-unknown', ref, `campo desconhecido "${k}" na tarefa`);
  }
  const missing = (k) => err('field-missing', ref, `campo "${k}" ausente`);
  const wrong = (k, what) => err('field-type', ref, `"${k}" deve ser ${what}`);
  const need = (k, ok, what) => {
    if (!(k in t)) missing(k);
    else if (!ok(t[k])) wrong(k, what);
  };

  if (!('n' in t)) missing('n');
  else if (!isInt(t.n)) wrong('n', 'um inteiro');
  else if (t.n !== pos) err('task-number', ref, `"n" é ${t.n} na posição ${pos}; as tarefas são numeradas 1..N na ordem`);
  need('title', isStr, 'uma string não vazia');
  need('deps', (v) => Array.isArray(v) && v.every(isInt), 'uma lista de inteiros');
  need('writes', isStrList, 'uma lista de caminhos');
  need('produces', isStrList, 'uma lista de strings');
  need('covers', isStrList, 'uma lista de ids');
  need('locks', isStrList, 'uma lista de strings');
  need('external', (v) => typeof v === 'boolean', 'booleano');
  need('noCommit', (v) => typeof v === 'boolean', 'booleano');
  if ('externalDedupe' in t && t.externalDedupe !== null && typeof t.externalDedupe !== 'string') wrong('externalDedupe', 'string ou null');
  need('testFirst', (v) => v === true || (isObj(v) && isStr(v.exempt)), 'true ou { exempt: "<motivo>" }');
  need('consumes', (v) => Array.isArray(v) && v.every((c) => isObj(c) && isInt(c.task) && isStr(c.sig)), 'uma lista de { task, sig }');
  need('checks', (v) => Array.isArray(v) && v.every((c) => isObj(c) && isStr(c.cmd) && isStr(c.expect)), 'uma lista de { cmd, expect }');

  // files
  let filesOk = false;
  if (!('files' in t)) missing('files');
  else if (!isObj(t.files)) wrong('files', 'um objeto { create, modify, test }');
  else {
    filesOk = true;
    for (const k of FILE_KINDS) {
      if (!(k in t.files)) {
        filesOk = false;
        err('field-missing', ref, `campo "files.${k}" ausente`);
      } else if (!isStrList(t.files[k])) {
        filesOk = false;
        err('field-type', ref, `"files.${k}" deve ser uma lista de caminhos`);
      } else {
        // E157: o commit do passo usa o nome literal; writes não passa por aqui
        for (const p of t.files[k].filter((f) => /[<>*?]/.test(f))) {
          err('file-placeholder', ref, `files.${k}: "${p}" tem marcador ou curinga; o commit usa o nome literal e nunca casa. Use um nome fixo (a data vai no conteúdo do arquivo)`);
        }
      }
    }
    for (const k of Object.keys(t.files)) {
      if (!FILE_KINDS.includes(k)) warn('field-unknown', ref, `campo desconhecido "files.${k}"`);
    }
  }
  if (filesOk && t.noCommit === false && FILE_KINDS.every((k) => t.files[k].length === 0)) {
    err('field-missing', ref, 'tarefa com noCommit false precisa de ao menos um arquivo em "files"');
  }

  // score: todos obrigatorios, inteiros 0..2
  if (!('score' in t)) missing('score');
  else if (!isObj(t.score)) wrong('score', 'um objeto { ambiguity, reasoning, blast, verifiability }');
  else {
    for (const k of SCORE_KEYS) {
      if (!(k in t.score)) err('field-missing', ref, `campo "score.${k}" ausente`);
      else if (!isInt(t.score[k]) || t.score[k] < 0 || t.score[k] > 2) err('field-type', ref, `"score.${k}" deve ser um inteiro de 0 a 2`);
    }
    for (const k of Object.keys(t.score)) {
      if (!SCORE_KEYS.includes(k)) warn('field-unknown', ref, `campo desconhecido "score.${k}"`);
    }
  }
}

function checkEvidenceSchema(row, pos, err, warn) {
  let ref = `evidence[${pos}]`;
  if (!isObj(row)) return err('field-type', ref, 'linha de evidência deve ser um objeto');
  if (!('ac' in row)) err('field-missing', ref, 'campo "ac" ausente');
  else if (!isStr(row.ac)) err('field-type', ref, '"ac" deve ser uma string não vazia');
  else ref = row.ac;
  for (const k of Object.keys(row)) {
    if (!EVIDENCE_FIELDS.includes(k)) warn('field-unknown', ref, `campo desconhecido "${k}" na linha de evidência`);
  }
  if (!('kind' in row)) err('field-missing', ref, 'campo "kind" ausente');
  else if (!EVIDENCE_KINDS.includes(row.kind)) err('field-type', ref, `"kind" deve ser ${EVIDENCE_KINDS.join(', ')}`);
  if (!('command' in row)) err('field-missing', ref, 'campo "command" ausente');
  else if (row.command !== null && !isStr(row.command)) err('field-type', ref, '"command" deve ser string ou null');
  else if (typeof row.command === 'string') {
    if (!('external' in row)) err('field-missing', ref, 'campo "external" ausente (obrigatório quando há comando)');
    else if (typeof row.external !== 'boolean') err('field-type', ref, '"external" deve ser booleano');
  } else if ('external' in row && typeof row.external !== 'boolean') err('field-type', ref, '"external" deve ser booleano');
  if ('externalDedupe' in row && row.externalDedupe !== null && typeof row.externalDedupe !== 'string') err('field-type', ref, '"externalDedupe" deve ser string ou null');
  if ('blq' in row && row.blq !== null && !(typeof row.blq === 'string' && /^BLQ-\d+$/.test(row.blq))) err('field-type', ref, '"blq" deve ser null ou BLQ-<n>');
}

// Para cada linha, true quando ela esta dentro (ou e a cerca de) um bloco de codigo cercado; titulos so valem fora de cercas.
function fencedLines(lines) {
  const flags = [];
  let open = null;
  for (const line of lines) {
    const m = /^ {0,3}(`{3,}|~{3,})/.exec(line);
    if (open === null) {
      flags.push(m !== null);
      if (m) open = m[1];
    } else {
      flags.push(true);
      if (m && m[1][0] === open[0] && m[1].length >= open.length && /^ {0,3}[`~]+\s*$/.test(line)) open = null;
    }
  }
  return flags;
}

// Cabecalhos de tarefa na prosa: n -> { title, line }.
function taskHeadings(prose) {
  const found = new Map();
  const re = /^### (?:Tarefa|Task) (\d+):\s*(.+)$/;
  const lines = prose.split('\n');
  const fenced = fencedLines(lines);
  for (const [i, line] of lines.entries()) {
    if (fenced[i]) continue;
    const m = re.exec(line);
    if (m && !found.has(Number(m[1]))) found.set(Number(m[1]), m[2]);
  }
  return found;
}

// Ciclos por DFS em ordem de n; cada ciclo e nomeado na ordem achada. Dependencias desconhecidas sao ignoradas aqui.
function findCycles(tasks) {
  const known = new Set(tasks.map((_, i) => i + 1));
  const depsOf = (n) => tasks[n - 1].deps.filter((d) => known.has(d));
  const state = new Map(); // 1 = na pilha, 2 = concluida
  const stack = [];
  const cycles = [];
  const seen = new Set();
  const visit = (n) => {
    state.set(n, 1);
    stack.push(n);
    for (const d of depsOf(n)) {
      if (state.get(d) === 1) {
        const cyc = [...stack.slice(stack.indexOf(d)), d];
        const key = [...new Set(cyc)].sort((a, b) => a - b).join(',');
        if (!seen.has(key)) {
          seen.add(key);
          cycles.push(cyc);
        }
      } else if (!state.has(d)) visit(d);
    }
    stack.pop();
    state.set(n, 2);
  };
  for (const n of known) if (!state.has(n)) visit(n);
  return cycles;
}

// Nivel topologico: 0 sem dependencia; senao 1 + o maior nivel das dependencias. Fora do mapa: ciclo ou dep desconhecida.
function topoLevels(tasks) {
  const known = new Set(tasks.map((_, i) => i + 1));
  const levels = new Map();
  const bad = new Set();
  const visiting = new Set();
  const level = (n) => {
    if (levels.has(n)) return levels.get(n);
    if (bad.has(n)) return null;
    if (visiting.has(n)) return null;
    visiting.add(n);
    let max = -1;
    let ok = true;
    for (const d of tasks[n - 1].deps) {
      if (!known.has(d)) {
        ok = false;
        continue;
      }
      const l = level(d);
      if (l === null) ok = false;
      else max = Math.max(max, l);
    }
    visiting.delete(n);
    if (!ok) {
      bad.add(n);
      return null;
    }
    levels.set(n, max + 1);
    return max + 1;
  };
  for (const n of known) level(n);
  return new Map([...levels].sort((a, b) => a[0] - b[0]));
}

const writeSet = (t) => new Set([...t.files.create, ...t.files.modify, ...t.files.test, ...t.writes].map(normPath));

export function checkPlan(text, { planPath, specText = null, specPath = null, noSpec = false } = {}) {
  const errors = [];
  const warnings = [];
  const err = (code, ref, message, extra) => errors.push({ code, ref, message, ...extra });
  const warn = (code, ref, message) => warnings.push({ code, ref, message });
  const levels = new Map();

  const read = readDataBlock(text);
  if (read.error) {
    err(read.error.code, '-', read.error.message);
    return { data: null, spec: null, errors, warnings, levels };
  }
  const data = read.data;
  if (!isObj(data)) {
    err('field-type', '-', 'o bloco de dados deve ser um objeto JSON');
    return { data, spec: null, errors, warnings, levels };
  }

  // campos de topo
  if (!('schema' in data)) err('field-missing', 'schema', 'campo obrigatório "schema" ausente');
  else if (data.schema !== SCHEMA) err('schema-version', 'schema', `esperado "${SCHEMA}", encontrado ${JSON.stringify(data.schema)}`);
  if (!('id' in data)) err('field-missing', 'id', 'campo obrigatório "id" ausente');
  else if (!isStr(data.id)) err('field-type', 'id', '"id" deve ser uma string não vazia');
  else if (!ID_RE.test(data.id)) err('id-invalid', 'id', `"id" deve casar com ${ID_RE.source} (letras, dígitos, ".", "_" e "-", de 1 a 64 caracteres), encontrado ${JSON.stringify(data.id)}`, { top: true });
  if ('title' in data && typeof data.title !== 'string') err('field-type', 'title', '"title" deve ser string');
  if (!('spec' in data)) err('field-missing', 'spec', 'campo obrigatório "spec" ausente');
  else if (!isStr(data.spec)) err('field-type', 'spec', '"spec" deve ser uma string não vazia');
  if (!('roadmap' in data)) err('field-missing', 'roadmap', 'campo obrigatório "roadmap" ausente');
  else if (data.roadmap !== null && !isStr(data.roadmap)) err('field-type', 'roadmap', '"roadmap" deve ser string ou null');
  if (!('constraints' in data)) err('field-missing', 'constraints', 'campo obrigatório "constraints" ausente');
  else if (!isStrList(data.constraints)) err('field-type', 'constraints', '"constraints" deve ser uma lista de strings');
  // E73: suíte de cada onda; {files} recebe os arquivos de teste das tarefas da onda.
  if ('waveTest' in data && !(typeof data.waveTest === 'string' && data.waveTest.includes('{files}'))) err('field-type', 'waveTest', '"waveTest" deve ser um comando (string) com o marcador {files}');
  const extra = [];
  if ('externalPatterns' in data) {
    if (!isStrList(data.externalPatterns)) err('field-type', 'externalPatterns', '"externalPatterns" deve ser uma lista de strings');
    else {
      for (const src of data.externalPatterns) {
        try {
          extra.push(new RegExp(src, 'i'));
        } catch (e) {
          err('field-type', 'externalPatterns', `expressão regular inválida ${JSON.stringify(src)}: ${e.message}`);
        }
      }
    }
  }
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

  // tarefas
  const tasks = list('tasks');
  let tasksOk = false;
  if (tasks) {
    if (tasks.length === 0) err('field-missing', 'tasks', '"tasks" precisa de ao menos uma tarefa');
    const before = errors.length;
    tasks.forEach((t, i) => checkTaskSchema(t, i + 1, err, warn));
    tasksOk = tasks.length > 0 && errors.length === before;
  }

  // evidencia
  const evidence = list('evidence');
  let evidenceOk = false;
  if (evidence) {
    const beforeEv = errors.length;
    evidence.forEach((row, i) => checkEvidenceSchema(row, i + 1, err, warn));
    evidenceOk = errors.length === beforeEv;
  }

  // registros do esquema de spec
  for (const name of ['rulings', 'needsPerson']) {
    const items = list(name);
    if (!items) continue;
    const r = checkRecords(name, items);
    errors.push(...r.errors);
    warnings.push(...r.warnings);
  }

  if ('removedTests' in data) checkRemovedTests(data.removedTests, err, warn, 'removedTests');

  // spec
  let spec = null;
  let resolvedSpec = null;
  if (specText === null && !noSpec) {
    if (specPath !== null) resolvedSpec = specPath;
    else if (isStr(data.spec)) resolvedSpec = path.resolve(planPath ? path.dirname(planPath) : '.', data.spec);
  }
  let specSource = specText;
  if (specSource === null && resolvedSpec !== null) {
    try {
      specSource = fs.readFileSync(resolvedSpec, 'utf8');
    } catch (e) {
      err('spec-invalid', 'spec', `spec ilegível em ${resolvedSpec}: ${e.message}`);
    }
  }
  if (specSource !== null) {
    const s = checkSpec(specSource);
    if (s.errors.length) {
      const first = s.errors[0];
      err('spec-invalid', 'spec', `spec com erro (${s.errors.length}): ${first.code} ${first.ref}: ${first.message}`, { inner: s.errors.slice().sort((x, y) => (y.top ? 1 : 0) - (x.top ? 1 : 0)).slice(0, 5).map((x) => (x.top ? { code: x.code, ref: x.ref, top: true } : { code: x.code, ref: x.ref })) });
    } else {
      spec = s.data;
      if (isStr(data.id) && spec.id !== data.id) err('spec-id-mismatch', 'id', `o plano é de "${data.id}" e o spec é de "${spec.id}"`);
    }
  }

  // prosa
  if (tasks) {
    const headings = taskHeadings(read.prose);
    tasks.forEach((t, i) => {
      const pos = i + 1;
      if (!headings.has(pos)) return err('task-heading-missing', `T${pos}`, `a prosa não tem a seção "### Tarefa ${pos}: <título>"`);
      const titleKey = (s) => collapse(s.replace(/`/g, ''));
      if (isObj(t) && isStr(t.title) && titleKey(t.title) !== titleKey(headings.get(pos))) {
        err('task-title-differs', `T${pos}`, `título do bloco "${collapse(t.title)}" difere do da seção "${collapse(headings.get(pos))}"`);
      }
    });
    for (const n of headings.keys()) {
      if (n < 1 || n > tasks.length) err('task-heading-orphan', `T${n}`, `a seção "### Tarefa ${n}:" não tem tarefa no bloco de dados`);
    }
  }

  // grafo e conflito de escrita: só com o esquema das tarefas íntegro
  if (tasksOk) {
    tasks.forEach((t, i) => {
      for (const d of t.deps) {
        if (d < 1 || d > tasks.length) err('dep-unknown', `T${i + 1}`, `depende de T${d}, que não existe`);
        else if (d > i + 1) err('dep-forward', `T${i + 1}`, `depende de T${d}, de número maior; renumere as tarefas para que toda dependência aponte para uma tarefa anterior`);
      }
    });
    for (const cyc of findCycles(tasks)) {
      err('dependency-cycle', `T${cyc[0]}`, `ciclo de dependências: ${cyc.map((n) => `T${n}`).join(' -> ')}`);
    }
    for (const [n, l] of topoLevels(tasks)) levels.set(n, l);
    const byLevel = new Map();
    for (const [n, l] of levels) {
      if (!byLevel.has(l)) byLevel.set(l, []);
      byLevel.get(l).push(n);
    }
    for (const group of byLevel.values()) {
      for (let a = 0; a < group.length; a++) {
        const wa = writeSet(tasks[group[a] - 1]);
        for (let b = a + 1; b < group.length; b++) {
          const shared = [...writeSet(tasks[group[b] - 1])].filter((p) => wa.has(p));
          if (shared.length) {
            err('write-conflict', `T${group[a]}/T${group[b]}`, `T${group[a]} e T${group[b]} rodam na mesma onda e escrevem ${shared.join(', ')}; ordene com uma dependência`);
          }
        }
      }
    }
  }

  // cobertura, interfaces, efeito externo, pasta do roadmap e largura: só com o esquema das tarefas íntegro
  if (tasksOk) {
    const patterns = [...EXTERNAL_PATTERNS.map((src) => new RegExp(src, 'i')), ...extra];
    const hit = (cmd) => patterns.find((re) => re.test(cmd));
    const known = new Set(tasks.map((_, i) => i + 1));

    // ancestrais pelo fecho transitivo de deps (dependências desconhecidas ignoradas)
    const ancestors = (n) => {
      const seen = new Set();
      const walk = (m) => {
        for (const d of tasks[m - 1].deps) {
          if (known.has(d) && !seen.has(d)) {
            seen.add(d);
            walk(d);
          }
        }
      };
      walk(n);
      return seen;
    };

    tasks.forEach((t, i) => {
      const ref = `T${i + 1}`;
      for (const c of t.consumes) {
        const sig = collapse(c.sig);
        const producer = known.has(c.task) ? tasks[c.task - 1] : null;
        if (!producer || !producer.produces.some((p) => collapse(p) === sig)) {
          err('interface-unproduced', ref, `consome "${sig}" de T${c.task}, que não produz essa assinatura`);
        } else if (!ancestors(i + 1).has(c.task)) {
          err('interface-not-upstream', ref, `consome "${sig}" de T${c.task}, que não é ancestral de ${ref} pelas dependências`);
        }
      }
      if (t.external === false) {
        for (const ch of t.checks) {
          const re = hit(ch.cmd);
          if (re) err('external-undeclared', ref, `o comando "${ch.cmd}" casa com o padrão de efeito externo ${re.source} e a tarefa é interna`);
        }
      } else if (!isStr(t.externalDedupe)) {
        err('external-dedupe-missing', ref, 'tarefa externa sem "externalDedupe" (como evitar repetir o efeito)');
      }
      if (t.external === true && t.testFirst === true) {
        err('external-test-first', ref, 'tarefa externa com "testFirst": true: o efeito roda uma vez, então não há execução vermelha antes da verde; declare "testFirst": { "exempt": "<motivo>" }; se a tarefa entrega código, ele e o teste dele vão numa tarefa interna anterior');
      }
      if (t.testFirst === true && t.files.test.length === 0) {
        err('test-first-no-test', ref, 'tarefa com "testFirst": true sem teste em "files.test": liste o teste que falha antes do código ou declare "testFirst": { "exempt": "<verificação|medição|conformidade>: <motivo>" }');
      }
      if (isStr(data.roadmap)) {
        const root = normPath(data.roadmap).replace(/\/+$/, '') + '/';
        const inside = [...writeSet(t)].filter((p) => (p + '/').startsWith(root));
        if (inside.length) err('roadmap-edit', ref, `a tarefa escreve na pasta do roadmap (${inside.join(', ')}); isso é feito só nas etapas de registro`);
      }
      const distinct = new Set([...t.files.create, ...t.files.modify, ...t.files.test].map(normPath));
      if (distinct.size > 4) warn('task-too-wide', ref, `${distinct.size} arquivos em "files" (mais de 4); divida a tarefa`);
      if (distinct.size > 0) {
        const parts = [];
        if (t.covers.length > MAX_TASK_COVERS) parts.push(`${t.covers.length} critérios em "covers" (mais de ${MAX_TASK_COVERS})`);
        if (t.checks.length > MAX_TASK_CHECKS) parts.push(`${t.checks.length} checagens em "checks" (mais de ${MAX_TASK_CHECKS})`);
        if (parts.length) warn('task-too-big', ref, `tarefa grande demais: ${parts.join(' e ')}; divida a tarefa`);
      }
    });

    if (evidenceOk) {
      for (const row of evidence) {
        if (typeof row.command === 'string' && row.external === false) {
          const re = hit(row.command);
          if (re) err('external-undeclared', row.ac, `o comando "${row.command}" casa com o padrão de efeito externo ${re.source} e a linha é interna`);
        }
        if (typeof row.command === 'string' && row.external === true && !isStr(row.externalDedupe)) {
          err('external-dedupe-missing', row.ac, 'linha de evidência externa sem "externalDedupe"');
        }
        // E56: linhas de caso de borda e de efeito externo levam comando livre, sem marca do spec que as confira
        if (typeof row.command === 'string' && EXECUTABLE_KINDS.includes(row.kind)) {
          const found = proseConnector(row.command);
          if (found !== null) {
            err('evidence-connector', row.ac, `evidência com o conector "${found}" fora de aspas: o comando depois dele não rodaria; una os comandos com &&; um conector que é argumento vai entre aspas ('or', '+')`);
          }
          if (isStr(data.roadmap)) {
            const name = roadmapDataRead(row.command, normPath(data.roadmap).replace(/\/+$/, '') + '/');
            if (name) err('evidence-roadmap-folder', row.ac, `a evidência lê ${name} da pasta do roadmap, que a branch da entrega não edita, então o critério nunca passa nela; use a evidência num arquivo da entrega ou kind: human com item H<n> (a correção vai no critério do spec)`);
          }
        }
      }
    }

    if (spec && evidenceOk) {
      const accs = Array.isArray(spec.acceptance) ? spec.acceptance : [];
      const edges = Array.isArray(spec.edgeCases) ? spec.edgeCases : [];
      const effects = Array.isArray(spec.externalEffects) ? spec.externalEffects : [];
      const specIds = new Set([...accs, ...edges, ...effects].map((x) => x.id));
      const coveredBy = (id) => tasks.filter((t) => t.covers.includes(id));
      for (const a of accs) {
        const row = evidence.find((r) => r.ac === a.id);
        const { tag } = parseVerifyTag(String(a.text));
        if (!row) err('acceptance-uncovered', a.id, `o critério ${a.id} do spec não tem linha de evidência`);
        const executable = !tag || EXECUTABLE_KINDS.includes(tag.kind);
        if (executable && coveredBy(a.id).length === 0) err('acceptance-uncovered', a.id, `nenhuma tarefa cobre o critério ${a.id}`);
        const covA = coveredBy(a.id);
        const hasAnyTestFile = covA.some((t) => (t.files?.test?.length ?? 0) > 0);
        const hasNonExemptNoTest = covA.some((t) => (t.files?.test?.length ?? 0) === 0 && t.noCommit !== true && t.external !== true && !(t.testFirst && typeof t.testFirst === 'object' && t.testFirst.exempt));
        if (executable && covA.length > 0 && !hasAnyTestFile && hasNonExemptNoTest) {
          warn('acceptance-no-test-file', a.id, `o critério executável ${a.id} só é coberto por tarefas sem arquivo em files.test`);
        }
        if (row && tag) {
          if (row.kind !== tag.kind) err('evidence-kind-differs', a.id, `a linha de evidência é "${row.kind}" e a marca do spec é "${tag.kind}"`);
          if (EXECUTABLE_KINDS.includes(tag.kind) && collapse(row.command ?? '') !== collapse(tag.evidence)) {
            err('evidence-command-differs', a.id, `o comando da linha difere do da marca do spec ("${collapse(tag.evidence)}"); o da marca é mantido`);
          }
        }
      }
      for (const row of evidence) {
        if (!specIds.has(row.ac)) err('cover-unknown', row.ac, `a linha de evidência cita ${row.ac}, que não existe no spec`);
      }
      tasks.forEach((t, i) => {
        for (const id of t.covers) {
          if (!specIds.has(id)) err('cover-unknown', `T${i + 1}`, `"covers" cita ${id}, que não existe no spec`);
        }
      });
      for (const c of edges) {
        const cov = coveredBy(c.id);
        if (cov.length === 0) err('edge-case-uncovered', c.id, `nenhuma tarefa cobre o caso de borda ${c.id}`);
        else if (!cov.some((t) => (t.files?.test?.length ?? 0) > 0 || ((t.noCommit === true || (t.testFirst && typeof t.testFirst === 'object' && t.testFirst.exempt)) && (t.checks?.length ?? 0) > 0))) {
          warn('edge-case-untested', c.id, `nenhuma tarefa que cobre o caso de borda ${c.id} declara files.test (ou checks em tarefa isenta/noCommit)`);
        }
      }
      for (const x of effects) {
        if (!coveredBy(x.id).some((t) => t.external === true)) err('external-effect-unperformed', x.id, `nenhuma tarefa externa cobre o efeito ${x.id}`);
      }
    }
  }

  return { data, spec, errors, warnings, levels };
}

// Texto normalizado antes do resumo: BOM removido, fim de linha LF, NFC.
const normalizeText = (t) => String(t).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').normalize('NFC');

const routeOf = (data, t) => route(t, { hasDependents: data.tasks.some((o) => o.deps.includes(t.n)) });

// Ondas: cada nivel topologico, em ordem de n, repartido em sub-ondas de ate maxWidth tarefas sem trava em comum.
export function buildMap(plan, levels, { maxWidth = 4 } = {}) {
  const byLevel = new Map();
  for (const t of plan.tasks) {
    const l = levels.get(t.n);
    if (!byLevel.has(l)) byLevel.set(l, []);
    byLevel.get(l).push(t);
  }
  const waves = [];
  for (const l of [...byLevel.keys()].sort((a, b) => a - b)) {
    const subs = [];
    for (const t of byLevel.get(l).sort((a, b) => a.n - b.n)) {
      let sub = subs.find((s) => s.length < maxWidth && !s.some((o) => o.locks.some((k) => t.locks.includes(k))));
      if (!sub) {
        sub = [];
        subs.push(sub);
      }
      sub.push(t);
    }
    for (const sub of subs) {
      waves.push({
        n: waves.length + 1,
        tasks: sub.map((t) => {
          const r = routeOf(plan, t);
          return { n: t.n, title: t.title, tier: r.tier, effort: r.effort, reviewTier: r.reviewTier, gate: r.gate, external: t.external, locks: t.locks };
        }),
      });
    }
  }
  const all = waves.flatMap((w) => w.tasks).sort((a, b) => a.n - b.n);
  return {
    maxWidth,
    waves,
    external: all.filter((t) => t.external).map((t) => t.n),
    gates: all.filter((t) => t.gate).map((t) => t.n),
  };
}

// DEC-206: gate verdadeiro significa revisor opus no coordinator, qualquer que seja reviewTier.
const reviewLabel = (t) => `revisor ${t.reviewTier}${t.gate ? '; portão opus' : ''}`;

const waveLine = (w) =>
  `Onda ${w.n}: ` + w.tasks.map((t) => `T${t.n} (${t.tier}/${t.effort}, ${reviewLabel(t)}${t.external ? ', externa' : ''})`).join(', ');

// Seção "### Tarefa n:" da prosa, sem o título, até o próximo título de nível 1 a 3.
function proseSection(prose, n) {
  const lines = prose.replace(/\r\n?/g, '\n').split('\n');
  const re = new RegExp('^### (?:Tarefa|Task) ' + n + ':');
  const fenced = fencedLines(lines);
  const start = lines.findIndex((l, i) => !fenced[i] && re.test(l));
  if (start === -1) return '';
  let end = lines.findIndex((l, i) => i > start && !fenced[i] && /^#{1,3} /.test(l));
  if (end === -1) end = lines.length;
  return lines.slice(start + 1, end).join('\n').trim();
}

export function buildBriefs(plan, { spec = null, prose = '', waves = new Map() } = {}) {
  const records = new Map();
  if (spec) {
    for (const a of spec.acceptance ?? []) records.set(a.id, parseVerifyTag(String(a.text)).text);
    for (const c of spec.edgeCases ?? []) records.set(c.id, c.input + ' -> ' + c.expected);
    for (const x of spec.externalEffects ?? []) records.set(x.id, x.what + ' (' + x.target + ')');
  }
  const list = (items) => (items.length ? items.join(', ') : 'nenhum');
  return plan.tasks.map((t) => {
    const r = t.route ?? routeOf(plan, t);
    const out = [];
    out.push('## Restrições', '');
    out.push(...(plan.constraints.length ? plan.constraints.map((c) => '- ' + c) : ['nenhuma']));
    out.push('', '## Tarefa', '');
    out.push('- Número: T' + t.n, '- Título: ' + t.title);
    out.push('- Onda: ' + (waves.get(t.n) ?? t.wave ?? '-'));
    out.push('- Roteamento: tier ' + r.tier + ', effort ' + r.effort + ', reviewTier ' + r.reviewTier + ', gate ' + r.gate + (r.gate ? ' (portão do coordinator: opus)' : ''));
    out.push('- Arquivos a criar: ' + list(t.files.create), '- Arquivos a modificar: ' + list(t.files.modify), '- Arquivos de teste: ' + list(t.files.test));
    out.push('- Escritas implícitas (writes): ' + list(t.writes));
    out.push('- Dependências: ' + list(t.deps.map((d) => 'T' + d)));
    out.push('- Cobre:');
    if (t.covers.length) for (const id of t.covers) out.push('  - ' + id + ': ' + (records.get(id) ?? '(texto do spec indisponível)'));
    else out.push('  - nenhum');
    out.push('- Verificações:');
    if (t.checks.length) for (const c of t.checks) out.push('  - `' + c.cmd + '` -> ' + c.expect);
    else out.push('  - nenhuma');
    out.push('- Travas (locks): ' + list(t.locks));
    out.push('- Externa: ' + t.external, '- externalDedupe: ' + (t.externalDedupe ?? 'nenhum'), '- noCommit: ' + t.noCommit);
    out.push('- testFirst: ' + (t.testFirst === true ? 'true' : 'isento (' + t.testFirst.exempt + ')'));
    out.push('', '## Interfaces consumidas', '');
    out.push(...(t.consumes.length ? t.consumes.map((c) => '- T' + c.task + ': ' + c.sig) : ['nenhuma']));
    out.push('', '## Passos', '', proseSection(prose, t.n), '');
    return { n: t.n, name: 'T' + t.n + '.md', text: out.join('\n') };
  });
}

// Raiz do repositório git que contém a pasta do plano; null fora de git.
function gitRoot(dir) {
  try {
    const r = spawnSync('git', ['rev-parse', '--show-toplevel'], { cwd: dir, encoding: 'utf8' });
    if (r.status === 0 && r.stdout.trim()) return path.resolve(r.stdout.trim());
  } catch {
    // sem git: cai para a pasta do plano
  }
  return null;
}

// DEC-205: source.path é relativo à raiz do repositório (fora de git, à pasta do plano), nunca ao cwd.
// Junção, symlink, subst e nomes 8.3 mudariam o resumo: ambos os lados passam por realpath.
function realOf(p) {
  try {
    return fs.realpathSync.native(p);
  } catch {
    return path.resolve(p);
  }
}

function sourcePath(planPath, root) {
  const abs = realOf(path.resolve(planPath));
  const base = root ? realOf(path.resolve(root)) : (gitRoot(path.dirname(abs)) ?? path.dirname(abs));
  return normPath(path.relative(base, abs));
}

export function emitPlan(text, { planPath, root = null, specText = null, specPath = null, maxWidth = 4, noSpec = false } = {}) {
  const r = checkPlan(text, { planPath, specText, specPath, noSpec });
  if (r.errors.length) return { errors: r.errors, warnings: r.warnings, out: null };
  const data = r.data;
  const waveOf = new Map(buildMap(data, r.levels, { maxWidth }).waves.flatMap((w) => w.tasks.map((t) => [t.n, w.n])));
  const tasks = data.tasks.map((t) => ({
    ...t,
    route: routeOf(data, t),
    wave: waveOf.get(t.n),
    fileCount: new Set([...t.files.create, ...t.files.modify, ...t.files.test].map(normPath)).size,
  }));
  const plan = { ...data, tasks, maxWidth };
  const source = {
    path: sourcePath(planPath, root),
    textDigest: fnv1a(normalizeText(text)),
  };
  return {
    errors: r.errors,
    warnings: r.warnings,
    out: { tool: 'plan-tool', schema: SCHEMA, path: planPath, source, plan, digest: planDigest({ plan, source }) },
  };
}

// DEC-640: the lean emit holds only what the workflow loader reads (id, roadmap, tasks and evidence rows; per task the
// fields of tasksFromPlan and of the route recalculation). `authored` hashes the author fields left out (writes, produces,
// consumes, checks), so a change in a frozen task still shows. `covers` is only traceability and stays out: a committed task
// may drop a criterion the spec removed. The digest covers exactly what is printed.
export function leanEmit(full) {
  const { plan, source } = full;
  const lean = {
    schema: plan.schema,
    id: plan.id,
    roadmap: plan.roadmap,
    tasks: plan.tasks.map((t) => ({
      n: t.n, title: t.title, deps: t.deps, files: t.files, score: t.score, testFirst: t.testFirst, locks: t.locks,
      external: t.external, externalDedupe: t.externalDedupe, noCommit: t.noCommit, route: t.route,
      authored: fnv1a(JSON.stringify(canon({ writes: t.writes, produces: t.produces, consumes: t.consumes, checks: t.checks }))),
    })),
    evidence: plan.evidence,
  };
  if (Array.isArray(plan.removedTests) && plan.removedTests.length) lean.removedTests = plan.removedTests;
  if (plan.waveTest !== undefined) lean.waveTest = plan.waveTest;
  return { tool: full.tool, schema: full.schema, path: full.path, source, plan: lean, digest: planDigest({ plan: lean, source }) };
}

export function summarizePlan(data) {
  const tasks = data.tasks.map((t) => {
    const r = routeOf(data, t);
    return { n: t.n, title: t.title, deps: t.deps, tier: r.tier, effort: r.effort, reviewTier: r.gate ? r.reviewTier : null, external: t.external };
  });
  const evidence = data.evidence.map((e) => ({ ac: e.ac, kind: e.kind, command: e.command }));
  const rulings = Array.isArray(data.rulings) ? data.rulings : [];
  const needsPerson = Array.isArray(data.needsPerson) ? data.needsPerson : [];
  return { tasks, evidence, rulings, needsPerson, stops: stopsOf(rulings, needsPerson) };
}

const PLAN_LABELS = {
  pt: {
    tasks: 'Tarefas',
    taskCols: ['N', 'Título', 'Dependências', 'Nível', 'Effort', 'Revisão', 'Externo'],
    evidence: 'Evidência',
    evidenceCols: ['Critério', 'Tipo', 'Comando'],
  },
  en: {
    tasks: 'Tasks',
    taskCols: ['N', 'Title', 'Deps', 'Tier', 'Effort', 'Review', 'External'],
    evidence: 'Evidence',
    evidenceCols: ['Criterion', 'Kind', 'Command'],
  },
};

export function formatPlanSummary(s, { lang = 'pt' } = {}) {
  const L = PLAN_LABELS[lang];
  return [
    `## ${L.tasks}`,
    '',
    mdTable(L.taskCols, s.tasks.map((t) => [t.n, t.title, t.deps.join(', '), t.tier, t.effort, t.reviewTier ?? '-', t.external])),
    '',
    `## ${L.evidence}`,
    '',
    mdTable(L.evidenceCols, s.evidence.map((e) => [e.ac, e.kind, e.command])),
    '',
    formatRecords(s, { lang }),
  ].join('\n');
}

// O objeto que check --json imprime.
function checkReport(file, r) {
  return {
    tool: 'plan-tool', schema: SCHEMA, path: file, errors: r.errors, warnings: r.warnings,
    summary: { errors: r.errors.length, warnings: r.warnings.length, exitCode: r.errors.length ? 1 : 0 },
  };
}

// O que emit produz: o objeto do stdout (enxuto, salvo `full`) ou, com erro, as linhas do stderr.
function emitReport(text, opts, full = false) {
  const e = emitPlan(text, opts);
  if (e.errors.length) return { exit: 1, out: null, errors: e.errors.map((x) => `ERROR ${x.code} ${x.ref}: ${x.message}`) };
  return { exit: 0, out: full ? e.out : leanEmit(e.out), errors: [] };
}

// check e emit de load; `failure` é a mensagem de arquivo ilegível (código 2).
function loadReport(file, text, opts, failure) {
  if (failure !== null) return { check: { exit: 2, out: null }, emit: { exit: 2, out: null, errors: [failure] } };
  const out = checkReport(file, checkPlan(text, opts));
  return { check: { exit: out.summary.exitCode, out }, emit: emitReport(text, opts) };
}

const USAGE = 'uso: node plan-tool.mjs check <plan.md> [--spec <spec.md> | --no-spec] [--json]\n     node plan-tool.mjs emit <plan.md> [--spec <spec.md> | --no-spec] [--max-width <n>] [--full] [--json]\n     node plan-tool.mjs map <plan.md> [--spec <spec.md> | --no-spec] [--max-width <n>] [--json]\n     node plan-tool.mjs brief <plan.md> [--spec <spec.md> | --no-spec] [--max-width <n>] [--out <pasta>] [--task <n>]\n     node plan-tool.mjs summary <plan.md> [--spec <spec.md> | --no-spec] [--lang pt|en] [--json]\n     node plan-tool.mjs load <plan.md> [--spec <spec.md> | --no-spec] --worktree <wt>';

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
  if (!['check', 'emit', 'map', 'brief', 'summary', 'load'].includes(cmd)) return bad(`comando desconhecido: ${cmd}\n${USAGE}`);
  let file = null;
  let json = false;
  let specPath = null;
  let noSpec = false;
  let maxWidth = 4;
  let outDir = null;
  let only = null;
  let lang = 'pt';
  let full = false;
  let worktree = null;
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (a === '--json' && cmd !== 'load') json = true;
    else if (a === '--worktree' && cmd === 'load') {
      if (i + 1 >= rest.length) return bad(`--worktree exige uma pasta\n${USAGE}`);
      worktree = rest[++i];
    }
    else if (a === '--full' && cmd === 'emit') full = true;
    else if (a === '--no-spec') noSpec = true;
    else if (a === '--spec') {
      if (i + 1 >= rest.length) return bad(`--spec exige um caminho\n${USAGE}`);
      specPath = rest[++i];
    } else if (a === '--max-width' && cmd !== 'check' && cmd !== 'load') {
      const v = rest[++i];
      if (v === undefined || !/^\d+$/.test(v) || Number(v) < 1) return bad('--max-width exige um inteiro >= 1\n' + USAGE);
      maxWidth = Number(v);
    } else if (a === '--lang' && cmd === 'summary') {
      const v = rest[i + 1];
      if (!SUMMARY_LANGS.includes(v)) return bad(`--lang exige um de: ${SUMMARY_LANGS.join(', ')}\n${USAGE}`);
      lang = v;
      i++;
    } else if (a === '--out' && cmd === 'brief') {
      if (i + 1 >= rest.length) return bad('--out exige um caminho\n' + USAGE);
      outDir = rest[++i];
    } else if (a === '--task' && cmd === 'brief') {
      const v = rest[++i];
      if (v === undefined || !/^\d+$/.test(v)) return bad('--task exige um número de tarefa\n' + USAGE);
      only = Number(v);
    } else if (a.startsWith('--')) return bad(`opção desconhecida: ${a}\n${USAGE}`);
    else if (file === null) file = a;
    else return bad(`argumento extra: ${a}\n${USAGE}`);
  }
  if (!file || (cmd === 'load' && !worktree)) return bad(USAGE);
  if (noSpec && specPath !== null) return bad(`--no-spec não combina com --spec
${USAGE}`);
  let text;
  let failure = null;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (e) {
    failure = `não foi possível ler ${file}: ${e.message}`;
  }
  if (cmd === 'load') {
    const opts = { planPath: file, specPath, noSpec };
    out(JSON.stringify({ tool: 'plan-tool', command: 'load', path: file, ...loadReport(file, text, opts, failure), ...loadGit(worktree, file) }));
    return 0;
  }
  if (failure !== null) return bad(failure);
  if (cmd === 'map' || cmd === 'brief') {
    const r = checkPlan(text, { planPath: file, specPath, noSpec });
    if (r.errors.length) {
      for (const x of r.errors) io.stderr.write('ERROR ' + x.code + ' ' + x.ref + ': ' + x.message + '\n');
      return 1;
    }
    const m = buildMap(r.data, r.levels, { maxWidth });
    if (cmd === 'map') {
      if (json) out(JSON.stringify({ tool: 'plan-tool', schema: SCHEMA, path: file, ...m }, null, 2));
      else for (const w of m.waves) out(waveLine(w));
      return 0;
    }
    if (only !== null && (only < 1 || only > r.data.tasks.length)) return bad('--task ' + only + ': o plano tem ' + r.data.tasks.length + ' tarefas');
    const waves = new Map(m.waves.flatMap((w) => w.tasks.map((t) => [t.n, w.n])));
    const briefs = buildBriefs(r.data, { spec: r.spec, prose: readDataBlock(text).prose, waves }).filter((b) => only === null || b.n === only);
    const dir = outDir ?? path.join(path.dirname(path.resolve(file)), 'briefs');
    fs.mkdirSync(dir, { recursive: true });
    for (const b of briefs) {
      const p = path.join(dir, b.name);
      fs.writeFileSync(p, b.text.replace(/\r\n?/g, '\n'));
      out(p);
    }
    return 0;
  }
  if (cmd === 'summary') {
    const r = checkPlan(text, { planPath: file, specPath, noSpec });
    if (r.errors.length) {
      for (const e of r.errors) out(`ERROR ${e.code} ${e.ref}: ${e.message}`);
      for (const w of r.warnings) out(`WARN ${w.code} ${w.ref}: ${w.message}`);
      out(`Result: ${r.errors.length} errors, ${r.warnings.length} warnings`);
      return 1;
    }
    const sm = summarizePlan(r.data);
    out(json ? JSON.stringify(sm, null, 2) : formatPlanSummary(sm, { lang }));
    return 0;
  }
  if (cmd === 'emit') {
    const e = emitReport(text, { planPath: file, specPath, maxWidth, noSpec }, full);
    if (e.exit) {
      io.stderr.write(e.errors.join('\n') + '\n');
      return e.exit;
    }
    out(JSON.stringify(e.out)); // compact and lean (DEC-640): the workflow load agent copies this stdout whole
    return 0;
  }
  const r = checkPlan(text, { planPath: file, specPath, noSpec });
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
