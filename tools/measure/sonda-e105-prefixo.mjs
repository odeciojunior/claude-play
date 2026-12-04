#!/usr/bin/env node
// Sonda E105 do prefixo de cache compartilhado: pares de agentes haiku em quatro bracos
// (roteiro em sonda-e105-prefixo.md). Repo-only (nao publicado).
//   prepare --work <dir>
//   next    --work <dir>
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';

const here = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(here, '..', '..');
export const BUDGET_PER_RUN = 0.1;
// Folga exigida antes de cada sessao: a ultima requisicao pode passar do --max-budget-usd.
export const BUDGET_HEADROOM = 0.12;
export const BUDGET_TOTAL = 1;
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
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
};
const keyOf = (item) => item.arm + '-' + item.round;
const money = (n) => Math.round(n * 1e6) / 1e6;
const sandboxOf = (work, item) => path.join(path.resolve(work), 's-' + keyOf(item));
const runsOf = (work) => path.join(path.resolve(work), 'runs');

function git(cwd, args) {
  const env = { ...process.env };
  // Herdadas de um hook do git, apontariam para outro repositorio ou para o indice real.
  for (const name of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR']) delete env[name];
  return execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', env, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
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
    fs.mkdirSync(dir);
    git(dir, ['init', '-b', 'main']);
    git(dir, ['config', 'user.name', 'sonda']);
    git(dir, ['config', 'user.email', 'sonda@example.invalid']);
    git(dir, ['config', 'commit.gpgsign', 'false']);
    fs.writeFileSync(path.join(dir, 'leia-me.txt'), 'sandbox da sonda\n');
    git(dir, ['add', 'leia-me.txt']);
    git(dir, ['commit', '-m', 'sonda: inicial']);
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

const USAGE = 'uso: sonda-e105-prefixo.mjs prepare --work <dir> | next --work <dir>\n';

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
  } catch (e) {
    io.stderr.write(e.message + '\n');
    return 2;
  }
  io.stderr.write(USAGE);
  return 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = await main(process.argv.slice(2));
