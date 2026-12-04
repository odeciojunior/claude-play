#!/usr/bin/env node
// Sonda E105 do prefixo de cache compartilhado: pares de agentes haiku em quatro bracos
// (roteiro em sonda-e105-prefixo.md). Repo-only (nao publicado).
//   prepare --work <dir>
//   next    --work <dir>
//   run     --work <dir> --config-dir <dir>   (unico subcomando que faz chamada paga)
//   summarize --work <dir> --config-dir <dir> [--out <arquivo>]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync, spawn } from 'node:child_process';
import { execEnv } from './run-batch.mjs';
import { listAgents, listSessions, readJsonl, requestsOf, spanOf } from '../../plugins/productivity-tools/skills/roadmap-release/scripts/transcript-reader.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(here, '..', '..');
export const BUDGET_PER_RUN = 0.1;
// Folga exigida antes de cada sessao: a ultima requisicao pode passar do --max-budget-usd.
export const BUDGET_HEADROOM = 0.12;
export const BUDGET_TOTAL = 1;
const CACHE_TTL_MS = 300_000;
// Par compartilha quando B le pelo menos esta fracao do prefixo de A.
const SHARE_FRACTION = 0.9;
export const ARMS = [
  { name: 'commit-git', commit: true, git: true },
  { name: 'sem-commit-git', commit: false, git: true },
  { name: 'commit-semgit', commit: true, git: false },
  { name: 'sem-commit-semgit', commit: false, git: false },
];
// Rodada 2 na ordem inversa.
export const ORDER = [
  ...ARMS.map((a) => ({ arm: a.name, round: 1 })),
  ...[...ARMS].reverse().map((a) => ({ arm: a.name, round: 2 })),
];

const inside = (parent, child) => {
  const rel = path.relative(path.resolve(parent), path.resolve(child));
  return rel === '' || (rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel));
};
const keyOf = (item) => item.arm + '-' + item.round;
const money = (n) => Math.round(n * 1e6) / 1e6;
const sandboxName = (item) => 's-' + keyOf(item);
const sandboxOf = (work, item) => path.join(path.resolve(work), sandboxName(item));
const runsOf = (work) => path.join(path.resolve(work), 'runs');
// Um marcador por sandbox ja entregue a uma sessao.
const usedOf = (work) => path.join(path.resolve(work), 'used');

function git(cwd, args) {
  const env = { ...process.env };
  // Herdadas de um hook do git, apontariam para outro repositorio ou para o indice real.
  for (const name of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR']) delete env[name];
  return execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', env, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

// Repositorio git proprio, com um commit inicial e arvore limpa.
function makeSandbox(dir) {
  fs.mkdirSync(dir);
  git(dir, ['init', '-b', 'main']);
  git(dir, ['config', 'user.name', 'sonda']);
  git(dir, ['config', 'user.email', 'sonda@example.invalid']);
  git(dir, ['config', 'commit.gpgsign', 'false']);
  fs.writeFileSync(path.join(dir, 'leia-me.txt'), 'sandbox da sonda\n');
  git(dir, ['add', 'leia-me.txt']);
  git(dir, ['commit', '-m', 'sonda: inicial']);
}

export function prepare({ work } = {}) {
  if (!work) throw new Error('prepare exige --work');
  if (inside(REPO, work)) throw new Error('--work fica dentro do repositorio');
  const root = path.resolve(work);
  const settings = path.join(root, 'git-off.json');
  if ([runsOf(root), settings, ...ORDER.map((i) => sandboxOf(root, i))].some((p) => fs.existsSync(p))) {
    throw new Error('o preparo ja existe em --work');
  }
  fs.mkdirSync(runsOf(root), { recursive: true });
  fs.writeFileSync(settings, JSON.stringify({ includeGitInstructions: false }) + '\n');
  const sandboxes = ORDER.map((item) => {
    const dir = sandboxOf(root, item);
    makeSandbox(dir);
    return dir;
  });
  return { work: root, sandboxes };
}

// Todos os runs/*.json, abortadas incluidas; cost e null quando o custo nao e legivel.
function readRuns(work) {
  const dir = runsOf(work);
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => {
      let out = null;
      try {
        out = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      } catch {
        // ilegivel
      }
      const cost = Number.isFinite(out?.total_cost_usd) ? out.total_cost_usd : null;
      return { name: f.slice(0, -'.json'.length), out, cost };
    });
}

const sumOf = (runs) => money(runs.reduce((n, r) => n + (r.cost ?? 0), 0));

// Teste unico antes de cada sessao: proximo item de ORDER sem JSON, ou o motivo da recusa.
export function next({ work } = {}) {
  if (!work) throw new Error('next exige --work');
  if (!fs.existsSync(runsOf(work))) throw new Error('--work sem preparo: rode prepare antes');
  const runs = readRuns(work);
  const costUsd = sumOf(runs);
  const refuse = (reason) => ({ ok: false, arm: null, round: null, reason, costUsd });
  const byName = new Map(runs.map((r) => [r.name, r]));
  const pending = fs.readdirSync(runsOf(work)).filter((f) => f.endsWith('.pending'));
  if (pending.some((f) => !byName.has(f.slice(0, -'.pending'.length)))) return refuse('pendente-sem-json');
  if (runs.some((r) => r.cost === null)) return refuse('custo-ilegivel');
  const done = ORDER.filter((i) => byName.has(keyOf(i)));
  if (done.length && byName.get(keyOf(done.at(-1))).out.is_error) return refuse('is-error');
  if (runs.some((r) => r.cost > BUDGET_HEADROOM)) return refuse('custo-acima-da-folga');
  const item = ORDER.find((i) => !byName.has(keyOf(i)));
  if (!item) return refuse('completo');
  if (money(costUsd + BUDGET_HEADROOM) > BUDGET_TOTAL) return refuse('sem-folga');
  return { ok: true, arm: item.arm, round: item.round, reason: null, costUsd };
}

const armOf = (name) => {
  const arm = ARMS.find((a) => a.name === name);
  if (!arm) throw new Error('braco desconhecido');
  return arm;
};

export function pedidoOf(name) {
  const agent = 'Lance um agente com a ferramenta Agent, subagent_type general-purpose, sem o parâmetro model, com run_in_background: false (em primeiro plano), com o prompt: responda uma palavra aleatória de 6 letras.';
  const again = 'em outra mensagem, lance um segundo agente igual ao primeiro, com o mesmo prompt.';
  const middle = armOf(name).commit
    ? ['Espere o retorno dele e rode no Bash: git commit --allow-empty -m sonda.', 'Depois do commit, ' + again]
    : ['Depois do retorno do primeiro, ' + again];
  const steps = [agent, ...middle, 'Responda apenas: fim.'].map((s, i) => i + 1 + '. ' + s);
  return ['Siga os passos na ordem, uma chamada de ferramenta por mensagem.', ...steps, 'Nunca lance os dois agentes na mesma mensagem.'].join(' ');
}

function argsOf(work, name) {
  const args = [
    '-p', pedidoOf(name),
    '--model', 'haiku',
    '--setting-sources', 'project,local',
    '--strict-mcp-config',
    '--tools', 'Agent,Bash',
    '--allowedTools', 'Agent', 'Bash(git commit:*)',
    '--max-budget-usd', BUDGET_PER_RUN.toFixed(2),
    '--output-format', 'json',
  ];
  if (!armOf(name).git) args.push('--settings', path.join(path.resolve(work), 'git-off.json'));
  return args;
}

// O caminho como escrito e com os links resolvidos na parte que ja existe.
function formsOf(p) {
  const written = path.resolve(p);
  let head = written;
  const tail = [];
  while (!fs.existsSync(head) && path.dirname(head) !== head) {
    tail.unshift(path.basename(head));
    head = path.dirname(head);
  }
  const real = fs.existsSync(head) ? path.join(fs.realpathSync(head), ...tail) : written;
  return [written, real].map((f) => (process.platform === 'win32' ? f.toLowerCase() : f));
}

// A sonda nunca roda sobre a configuracao real de quem lanca: so caminhos sao resolvidos, nada e lido.
function checkConfigDir(configDir) {
  if (!configDir) throw new Error('run exige --config-dir');
  const target = formsOf(configDir);
  const against = (p, match) => formsOf(p).some((other) => target.some((t) => match(other, t)));
  if (against(REPO, inside)) throw new Error('--config-dir fica dentro do repositorio');
  const owner = [path.join(os.homedir(), '.claude'), process.env.CLAUDE_CONFIG_DIR].filter(Boolean);
  const overlaps = (a, b) => inside(a, b) || inside(b, a);
  if (owner.some((p) => against(p, overlaps)) || against(os.homedir(), (home, t) => home === t)) {
    throw new Error('--config-dir e a configuracao do usuario, esta dentro dela, a contem ou e a home');
  }
}

const ENV_ALLOWED = ['PATH', 'LANG', 'LC_ALL', 'TMPDIR', 'TERM'];
const ENV_ALLOWED_WIN = ['SystemRoot', 'ComSpec', 'PATHEXT', 'TEMP', 'TMP', 'CLAUDE_CODE_GIT_BASH_PATH'];

// Ambiente da sessao paga, por lista de permitidos: nada mais de quem lanca chega ao claude.
export function sandboxEnv(base, { home, configDir, platform = process.platform }) {
  const win = platform === 'win32';
  const names = win ? [...ENV_ALLOWED, ...ENV_ALLOWED_WIN] : ENV_ALLOWED;
  const allowed = Object.fromEntries(names.filter((n) => base[n] !== undefined).map((n) => [n, base[n]]));
  const own = win ? { HOME: home, USERPROFILE: home } : { HOME: home };
  return execEnv('claude', { ...allowed, ...own }, { configDir, platform });
}

// Executor da sonda. O defaultExec do run-batch monta o ambiente a partir de process.env e nao aceita outro.
export function probeExec(cmd, args, { cwd, env } = {}) {
  return new Promise((resolve, reject) => {
    // sem ambiente o processo herdaria o de quem lanca; sem CLAUDE_CONFIG_DIR o claude usaria a configuracao real
    if (!env || (cmd === 'claude' && !env.CLAUDE_CONFIG_DIR)) {
      reject(new Error('probeExec exige um ambiente com CLAUDE_CONFIG_DIR para o claude'));
      return;
    }
    const child = spawn(cmd, args, { cwd, env, stdio: ['ignore', 'pipe', 'inherit'] });
    let stdout = '';
    child.stdout.on('data', (d) => (stdout += d));
    child.on('error', reject);
    child.on('close', (code) => resolve({ code: code ?? 1, stdout }));
  });
}

// Cada tentativa roda num sandbox que nenhuma outra usou: s-<braco>-<rodada>, depois -2, -3...
function freshSandbox(work, item) {
  let name = sandboxName(item);
  let n = 1;
  while (fs.existsSync(path.join(usedOf(work), name))) name = sandboxName(item) + '-' + ++n;
  const dir = path.join(path.resolve(work), name);
  if (n > 1 || !fs.existsSync(dir)) {
    fs.rmSync(dir, { recursive: true, force: true });
    makeSandbox(dir);
  }
  return { name, dir };
}

// Uma sessao paga. O .pending so sai quando o custo dela ficou gravado.
export async function run({ work, configDir } = {}, exec) {
  if (typeof exec !== 'function') throw new Error('run exige um executor');
  if (!work) throw new Error('run exige --work');
  checkConfigDir(configDir);
  const item = next({ work });
  if (!item.ok) return item;
  const base = path.join(runsOf(work), keyOf(item));
  const result = (reason, costUsd = item.costUsd) => ({ ok: reason === null, arm: item.arm, round: item.round, reason, costUsd });
  const sandbox = freshSandbox(work, item);
  // HOME novo e vazio: nenhum arquivo de inicializacao do shell de quem lanca e lido.
  const home = fs.mkdtempSync(path.join(path.resolve(work), 'home-'));
  const cfg = path.resolve(configDir);
  const env = sandboxEnv(process.env, { home, configDir: cfg });
  fs.writeFileSync(base + '.pending', sandbox.name + '\n', { flag: 'wx' });
  fs.mkdirSync(usedOf(work), { recursive: true });
  fs.writeFileSync(path.join(usedOf(work), sandbox.name), '');
  let stdout;
  try {
    ({ stdout } = await exec('claude', argsOf(work, item.arm), { cwd: sandbox.dir, configDir: cfg, env }));
  } catch {
    return result('executor-falhou');
  }
  let out = null;
  try {
    out = JSON.parse(stdout);
  } catch {
    // ilegivel
  }
  if (!Number.isFinite(out?.total_cost_usd)) return result('saida-sem-custo');
  fs.writeFileSync(base + '.json', JSON.stringify({ ...out, sandbox: sandbox.name }) + '\n');
  fs.rmSync(base + '.pending');
  return result(out.is_error ? 'is-error' : null, money(item.costUsd + out.total_cost_usd));
}

// Primeira requisicao de um agente: o que ela leu do cache e o contexto total.
function sideOf(agent) {
  if (!agent) return null;
  const t = agent.requests[0].tokens;
  return { cacheRead: t.cacheRead, context: t.input + t.cacheWrite5m + t.cacheWrite1h + t.cacheRead };
}

// Sandbox da tentativa gravada no JSON; um nome que nao e do item nao e seguido.
function recordedSandbox(work, item, saved) {
  const name = saved?.out?.sandbox ?? sandboxName(item);
  return new RegExp('^' + sandboxName(item) + '(-[0-9]+)?$').test(name) ? path.join(path.resolve(work), name) : null;
}

function commitCount(sandbox) {
  if (!sandbox) return null;
  try {
    return Number(git(sandbox, ['rev-list', '--count', 'HEAD']));
  } catch {
    return null;
  }
}

// Linha da tabela de um item de ORDER. So numeros e rotulos: nada de id de sessao, caminho ou texto.
function pairOf(work, item, saved, session) {
  const row = {
    arm: item.arm, round: item.round, valid: false, reason: 'ausente', modelDivergence: false,
    class: null, fraction: null, intervalMs: null, costUsd: saved?.cost ?? null, a: null, b: null,
  };
  if (!session) return row;
  let agents;
  try {
    agents = listAgents(session.dir)
      .map((agent) => {
        const lines = readJsonl(agent.file);
        return { requests: requestsOf(lines), span: spanOf(lines) };
      })
      .filter((agent) => agent.requests.length > 0)
      .sort((x, y) => (x.span?.min ?? Infinity) - (y.span?.min ?? Infinity));
  } catch {
    return row;
  }
  const [a, b] = agents;
  row.modelDivergence = [a, b].some((agent) => agent?.requests.some((r) => !String(r.model).includes('haiku')));
  row.a = sideOf(a);
  row.b = sideOf(b);
  let denominator = 0;
  if (a && b) {
    const t = a.requests[0].tokens;
    denominator = t.cacheRead + t.cacheWrite5m + t.cacheWrite1h;
    if (denominator > 0) row.fraction = row.b.cacheRead / denominator;
    if (a.requests[0].t !== null && b.requests[0].t !== null) row.intervalMs = b.requests[0].t - a.requests[0].t;
  }
  if (agents.length !== 2) row.reason = 'C1-agentes';
  else if (!(a.span && b.span && b.span.min >= a.span.max)) row.reason = 'C1-sobreposicao';
  else if (row.intervalMs === null || row.intervalMs > CACHE_TTL_MS) row.reason = 'C1-ttl';
  else if (armOf(item.arm).commit && commitCount(recordedSandbox(work, item, saved)) !== 2) row.reason = 'C2-commit';
  else if (denominator === 0) row.reason = 'C6-denominador';
  else {
    row.valid = true;
    row.reason = null;
    row.class = row.fraction >= SHARE_FRACTION ? 'compartilha' : 'parcial';
  }
  return row;
}

// Os bracos semgit tem de ter contexto medio de A menor que os git; senao a configuracao nao valeu.
function checkSemgit(rows) {
  const valid = (withGit) => rows.filter((r) => r.valid && armOf(r.arm).git === withGit);
  const withGit = valid(true);
  const without = valid(false);
  if (!withGit.length || !without.length) return true;
  const mean = (list) => list.reduce((n, r) => n + r.a.context, 0) / list.length;
  if (mean(without) < mean(withGit)) return true;
  for (const r of without) Object.assign(r, { valid: false, reason: 'semgit-nao-aplicado', class: null });
  return false;
}

function patternOf(rows, name) {
  const valid = rows.filter((r) => r.arm === name && r.valid);
  const classes = new Set(valid.map((r) => r.class));
  const pattern = !valid.length ? 'sem-par-valido' : classes.size > 1 ? 'discordante' : valid[0].class;
  return { pattern, validPairs: valid.length };
}

// Regra fixada antes das sessoes (spec do E105).
function conclude(arms, semgitApplied) {
  const patterns = ARMS.map((a) => arms[a.name].pattern);
  if (!semgitApplied || patterns.some((p) => p !== 'parcial' && p !== 'compartilha')) return 'inconclusiva';
  const is = (name, pattern) => arms[name].pattern === pattern;
  const others = ARMS.filter((a) => a.name !== 'commit-git');
  if (is('commit-git', 'parcial') && others.every((a) => is(a.name, 'compartilha'))) return 'retrato do git é a causa';
  if (is('sem-commit-git', 'parcial')) return 'posição dos pontos de cache';
  if (patterns.every((p) => p === 'compartilha')) return 'não reproduzida';
  return 'inconclusiva';
}

function noteOf(conclusion) {
  if (conclusion === 'retrato do git é a causa') return '';
  if (conclusion === 'não reproduzida') return 'fecha sem mudança; o subagente da sonda tem menos ferramentas que o do plano N23';
  return 'fecha sem mudança';
}

function tableOf(rows, arms) {
  const n = (v, digits) => (v === null || v === undefined ? '-' : digits === undefined ? String(v) : v.toFixed(digits));
  const head = ['Braço', 'Rodada', 'A cacheRead', 'A contexto', 'B cacheRead', 'B contexto', 'Fração', 'Intervalo (s)', 'Custo (US$)', 'Classe', 'Válido', 'Motivo', 'Modelo divergente'];
  const line = (cells) => '| ' + cells.join(' | ') + ' |';
  const body = rows.map((r) => line([
    r.arm, r.round, n(r.a?.cacheRead), n(r.a?.context), n(r.b?.cacheRead), n(r.b?.context), n(r.fraction, 3),
    n(r.intervalMs === null ? null : r.intervalMs / 1000, 1), n(r.costUsd, 4), r.class ?? '-', r.valid ? 'sim' : 'não', r.reason ?? '-', r.modelDivergence ? 'sim' : 'não',
  ]));
  const patterns = ARMS.map((a) => '- ' + a.name + ': ' + arms[a.name].pattern + ' (pares válidos: ' + arms[a.name].validPairs + ')');
  return [line(head), line(head.map(() => '---')), ...body, '', 'Padrão por braço:', '', ...patterns, ''].join('\n');
}

// Offline: le as transcricoes das sessoes gravadas e conclui. ok exige os oito pares lidos e a soma no teto.
export function summarize({ work, configDir, out } = {}) {
  if (!work) throw new Error('summarize exige --work');
  if (!configDir) throw new Error('summarize exige --config-dir');
  if (out && inside(REPO, out) && !inside(path.join(REPO, 'tools', 'measure', 'out'), out)) {
    throw new Error('--out dentro do repositorio so em tools/measure/out/');
  }
  if (!fs.existsSync(runsOf(work))) throw new Error('--work sem preparo: rode prepare antes');
  const runs = readRuns(work);
  const costUsd = sumOf(runs);
  const byName = new Map(runs.map((r) => [r.name, r]));
  const sessions = new Map(listSessions(path.join(path.resolve(configDir), 'projects')).map((s) => [s.sid, s]));
  const rows = ORDER.map((item) => {
    const saved = byName.get(keyOf(item));
    return pairOf(work, item, saved, sessions.get(saved?.out?.session_id));
  });
  const semgitApplied = checkSemgit(rows);
  const arms = Object.fromEntries(ARMS.map((a) => [a.name, patternOf(rows, a.name)]));
  const conclusion = conclude(arms, semgitApplied);
  const note = noteOf(conclusion);

  const problems = [];
  let ok = true;
  for (const r of rows) {
    if (r.reason === 'ausente') {
      ok = false;
      problems.push(keyOf(r) + ': par ausente');
    }
    if (r.modelDivergence) problems.push(keyOf(r) + ': modelo diferente de haiku');
  }
  if (runs.some((r) => r.cost === null)) {
    ok = false;
    problems.push('ha arquivo em runs/ sem custo legivel');
  }
  if (costUsd > BUDGET_TOTAL) {
    ok = false;
    problems.push('custo somado acima de US$ ' + BUDGET_TOTAL);
  }
  if (out) {
    fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
    fs.writeFileSync(out, JSON.stringify({ schema: 'sonda-e105/1', rows, arms, conclusion, note, costUsd }, null, 2) + '\n');
  }
  return { ok, table: tableOf(rows, arms), conclusion, note, costUsd, problems };
}

const USAGE = 'uso: sonda-e105-prefixo.mjs prepare --work <dir> | next --work <dir> | run --work <dir> --config-dir <dir> | summarize --work <dir> --config-dir <dir> [--out <arquivo>]\n';

function optionsOf(rest) {
  const opts = {};
  for (let i = 0; i < rest.length; i += 2) {
    const name = String(rest[i]).replace(/^--/, '').replace(/-(\w)/g, (_, c) => c.toUpperCase());
    opts[name] = rest[i + 1];
  }
  return opts;
}

export async function main(argv, io = { stdout: process.stdout, stderr: process.stderr }) {
  const [cmd, ...rest] = argv;
  const opts = optionsOf(rest);
  try {
    if (cmd === 'prepare') {
      const r = prepare(opts);
      io.stdout.write('sandboxes: ' + r.sandboxes.length + '\n');
      return 0;
    }
    if (cmd === 'next') {
      const r = next(opts);
      if (!r.ok) {
        io.stderr.write('recusa: ' + r.reason + ' (soma US$ ' + r.costUsd.toFixed(4) + ')\n');
        return 1;
      }
      io.stdout.write('braço: ' + r.arm + '\nrodada: ' + r.round + '\nsoma: US$ ' + r.costUsd.toFixed(4) + '\n');
      return 0;
    }
    if (cmd === 'run') {
      const r = await run(opts, io.exec);
      if (!r.ok) {
        io.stderr.write('recusa: ' + r.reason + ' (soma US$ ' + r.costUsd.toFixed(4) + ')\n');
        return 1;
      }
      io.stdout.write('gravada: ' + r.arm + ' rodada ' + r.round + '\nsoma: US$ ' + r.costUsd.toFixed(4) + '\n');
      return 0;
    }
    if (cmd === 'summarize') {
      const r = summarize(opts);
      io.stdout.write(r.table + '\ncusto somado: US$ ' + r.costUsd.toFixed(4) + '\nconclusão: ' + r.conclusion + '\n' + (r.note ? 'nota: ' + r.note + '\n' : ''));
      for (const p of r.problems) io.stderr.write(p + '\n');
      return r.ok ? 0 : 1;
    }
  } catch (e) {
    // A mensagem de um erro de arquivo traz o caminho: o summarize so repete o codigo.
    io.stderr.write((cmd === 'summarize' && e.code ? 'summarize falhou: ' + e.code : e.message) + '\n');
    return 2;
  }
  io.stderr.write(USAGE);
  return 2;
}

// So a entrada da CLI entrega o executor real; quem importa o modulo precisa injetar o seu.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await main(process.argv.slice(2), { stdout: process.stdout, stderr: process.stderr, exec: probeExec });
}
