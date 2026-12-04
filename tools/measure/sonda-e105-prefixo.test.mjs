import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { ARMS, BUDGET_HEADROOM, BUDGET_PER_RUN, BUDGET_TOTAL, ORDER, main, next, prepare } from './sonda-e105-prefixo.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..', '..');

const GIT_VARS = ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR'];
function git(cwd, ...args) {
  const env = { ...process.env };
  for (const key of GIT_VARS) delete env[key];
  return execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', env, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function withTmp(fn) {
  return async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'e105-'));
    try {
      await fn(dir);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  };
}

// io de teste: guarda a saida e conta as chamadas do executor injetado.
function fakeIo(exec) {
  const io = { out: '', err: '', calls: [] };
  io.stdout = { write: (s) => (io.out += s) };
  io.stderr = { write: (s) => (io.err += s) };
  io.exec = async (...args) => {
    io.calls.push(args);
    if (!exec) throw new Error('o executor nao devia ser chamado');
    return exec(...args);
  };
  return io;
}

function tree(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === '.git') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(p + path.sep, ...tree(p));
    else out.push(p + ' ' + fs.readFileSync(p, 'utf8'));
  }
  return out.sort();
}

const key = (item) => item.arm + '-' + item.round;

function runsDir(work) {
  const dir = path.join(work, 'runs');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function writeRun(work, name, data) {
  fs.writeFileSync(path.join(runsDir(work), name + '.json'), typeof data === 'string' ? data : JSON.stringify(data));
}

const writeCosts = (work, costs) => costs.forEach((cost, i) => writeRun(work, 'abortada-' + i + '-teste', { is_error: true, total_cost_usd: cost }));

test('constantes de teto, bracos e ordem', () => {
  assert.equal(BUDGET_PER_RUN, 0.1);
  assert.equal(BUDGET_HEADROOM, 0.12);
  assert.equal(BUDGET_TOTAL, 1);
  assert.deepEqual(ARMS, [
    { name: 'commit-git', commit: true, git: true },
    { name: 'sem-commit-git', commit: false, git: true },
    { name: 'commit-semgit', commit: true, git: false },
    { name: 'sem-commit-semgit', commit: false, git: false },
  ]);
  const names = ['commit-git', 'sem-commit-git', 'commit-semgit', 'sem-commit-semgit'];
  assert.deepEqual(ORDER, [...names.map((arm) => ({ arm, round: 1 })), ...[...names].reverse().map((arm) => ({ arm, round: 2 }))]);
});

test('prepare cria oito sandboxes limpos com um commit e git-off.json fora deles', withTmp(async (dir) => {
  const work = path.join(dir, 'work');
  const io = fakeIo();
  // Herdadas de um hook do git, apontariam para outro repositorio.
  const saved = process.env.GIT_DIR;
  process.env.GIT_DIR = path.join(dir, 'outro.git');
  try {
    assert.equal(await main(['prepare', '--work', work], io), 0, io.err);
  } finally {
    if (saved === undefined) delete process.env.GIT_DIR;
    else process.env.GIT_DIR = saved;
  }
  assert.equal(fs.existsSync(path.join(dir, 'outro.git')), false);
  assert.equal(fs.statSync(path.join(work, 'runs')).isDirectory(), true);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(work, 'git-off.json'), 'utf8')), { includeGitInstructions: false });
  const boxes = fs.readdirSync(work).filter((n) => n.startsWith('s-')).sort();
  assert.deepEqual(boxes, ORDER.map((i) => 's-' + key(i)).sort());
  for (const box of boxes) {
    const cwd = path.join(work, box);
    assert.equal(git(cwd, 'rev-list', '--count', 'HEAD'), '1');
    assert.equal(git(cwd, 'status', '--porcelain'), '');
    assert.equal(git(cwd, 'branch', '--show-current'), 'main');
    assert.equal(git(cwd, 'config', '--local', 'user.email'), 'sonda@example.invalid');
    assert.notEqual(git(cwd, 'config', '--local', 'user.name'), '');
    assert.equal(git(cwd, 'config', '--local', 'commit.gpgsign'), 'false');
    assert.equal(git(cwd, 'ls-files').split('\n').length, 1);
    assert.equal(fs.existsSync(path.join(cwd, 'git-off.json')), false);
  }
  assert.equal(io.calls.length, 0);
}));

test('prepare recusa --work dentro do repositorio sem criar nada', async () => {
  const work = path.join(repo, 'tools', 'measure', 'out', 'e105-nao-criar');
  const io = fakeIo();
  assert.equal(await main(['prepare', '--work', work], io), 2);
  assert.match(io.err, /dentro do repositorio/);
  assert.equal(fs.existsSync(work), false);
  assert.equal(io.calls.length, 0);
});

test('prepare recusa --work ausente', async () => {
  const io = fakeIo();
  assert.equal(await main(['prepare'], io), 2);
  assert.match(io.err, /exige --work/);
  assert.equal(io.calls.length, 0);
  assert.throws(() => prepare({}), /exige --work/);
});

test('prepare recusa preparo repetido sem mexer no que existe', withTmp(async (dir) => {
  const work = path.join(dir, 'work');
  prepare({ work });
  const before = tree(work);
  const io = fakeIo();
  assert.equal(await main(['prepare', '--work', work], io), 2);
  assert.match(io.err, /preparo ja existe/);
  assert.deepEqual(tree(work), before);
  assert.equal(io.calls.length, 0);
}));

test('next indica a primeira sessao com soma zero', withTmp(async (dir) => {
  runsDir(dir);
  assert.deepEqual(next({ work: dir }), { ok: true, arm: 'commit-git', round: 1, reason: null, costUsd: 0 });
  const io = fakeIo();
  assert.equal(await main(['next', '--work', dir], io), 0, io.err);
  assert.equal(io.out, 'braço: commit-git\nrodada: 1\nsoma: US$ 0.0000\n');
  assert.equal(io.calls.length, 0);
}));

test('next segue ORDER, com a rodada 2 na ordem inversa, e recusa quando os oito tem JSON', withTmp(async (dir) => {
  runsDir(dir);
  const seen = [];
  for (let i = 0; i < ORDER.length; i++) {
    const r = next({ work: dir });
    assert.equal(r.ok, true, r.reason);
    seen.push(r.arm + '-' + r.round);
    writeRun(dir, r.arm + '-' + r.round, { is_error: false, total_cost_usd: 0.01 });
  }
  assert.deepEqual(seen.slice(4), ['sem-commit-semgit-2', 'commit-semgit-2', 'sem-commit-git-2', 'commit-git-2']);
  assert.deepEqual(seen, ORDER.map(key));
  await refused(dir, 'completo');
}));

// Toda recusa: codigo 1, motivo, nenhum braco impresso, nenhum arquivo criado, executor nao chamado.
async function refused(work, reason) {
  const before = tree(work);
  const r = next({ work });
  assert.equal(r.ok, false);
  assert.equal(r.reason, reason);
  assert.equal(r.arm, null);
  const io = fakeIo();
  assert.equal(await main(['next', '--work', work], io), 1);
  assert.equal(io.out, '');
  assert.ok(io.err.includes(reason), io.err);
  assert.doesNotMatch(io.err, /commit-(sem)?git/);
  assert.equal(io.calls.length, 0);
  assert.deepEqual(tree(work), before);
}

test('next aceita soma 0,88', withTmp(async (dir) => {
  writeCosts(dir, Array(8).fill(0.11));
  const r = next({ work: dir });
  assert.equal(r.ok, true, r.reason);
  assert.equal(r.costUsd, 0.88);
  assert.equal(r.arm, 'commit-git');
}));

test('next recusa soma 0,89 por falta de folga', withTmp(async (dir) => {
  writeCosts(dir, [...Array(7).fill(0.11), 0.12]);
  assert.equal(next({ work: dir }).costUsd, 0.89);
  await refused(dir, 'sem-folga');
}));

test('next recusa um arquivo com custo 0,121', withTmp(async (dir) => {
  writeCosts(dir, [0.121]);
  await refused(dir, 'custo-acima-da-folga');
}));

test('next soma o arquivo abortada-*.json', withTmp(async (dir) => {
  writeCosts(dir, Array(7).fill(0.11));
  writeRun(dir, 'commit-git-1', { is_error: false, total_cost_usd: 0.11 });
  assert.equal(next({ work: dir }).ok, true);
  writeRun(dir, 'abortada-commit-git-1-limite', { is_error: true, total_cost_usd: 0.01 });
  assert.equal(next({ work: dir }).costUsd, 0.89);
  await refused(dir, 'sem-folga');
}));

test('next recusa .pending sem o JSON e aceita com ele', withTmp(async (dir) => {
  fs.writeFileSync(path.join(runsDir(dir), 'commit-git-1.pending'), '');
  await refused(dir, 'pendente-sem-json');
  writeRun(dir, 'commit-git-1', { is_error: false, total_cost_usd: 0.01 });
  assert.equal(next({ work: dir }).arm, 'sem-commit-git');
}));

test('next recusa quando a ultima sessao de ORDER com JSON terminou com is_error', withTmp(async (dir) => {
  writeRun(dir, 'commit-git-1', { is_error: false, total_cost_usd: 0.01 });
  writeRun(dir, 'sem-commit-git-1', { is_error: true, total_cost_usd: 0.01 });
  await refused(dir, 'is-error');
}));

for (const [label, data] of [['sem total_cost_usd', { is_error: false }], ['custo em texto', { total_cost_usd: '0.01' }], ['ilegivel', '{']]) {
  test('next recusa JSON ' + label, withTmp(async (dir) => {
    writeRun(dir, 'commit-git-1', data);
    await refused(dir, 'custo-ilegivel');
  }));
}

test('next num --work sem preparo sai com 2 sem criar nada', withTmp(async (dir) => {
  const io = fakeIo();
  assert.equal(await main(['next', '--work', path.join(dir, 'nada')], io), 2);
  assert.match(io.err, /sem preparo/);
  assert.equal(io.out, '');
  assert.deepEqual(tree(dir), []);
  assert.equal(io.calls.length, 0);
}));

test('subcomando desconhecido sai com 2', async () => {
  const io = fakeIo();
  assert.equal(await main(['outro'], io), 2);
  assert.match(io.err, /uso:/);
  assert.equal(io.calls.length, 0);
});
