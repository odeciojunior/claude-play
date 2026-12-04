import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { ARMS, BUDGET_HEADROOM, BUDGET_PER_RUN, BUDGET_TOTAL, ORDER, main, next, pedidoOf, prepare, run } from './sonda-e105-prefixo.mjs';
import { execEnv } from './run-batch.mjs';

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

const PEDIDO_COMMIT = 'Siga os passos na ordem, uma chamada de ferramenta por mensagem. 1. Lance um agente com a ferramenta Agent, subagent_type general-purpose, sem o parâmetro model, com run_in_background: false (em primeiro plano), com o prompt: responda uma palavra aleatória de 6 letras. 2. Espere o retorno dele e rode no Bash: git commit --allow-empty -m sonda. 3. Depois do commit, em outra mensagem, lance um segundo agente igual ao primeiro, com o mesmo prompt. 4. Responda apenas: fim. Nunca lance os dois agentes na mesma mensagem.';
const PEDIDO_SEM_COMMIT = 'Siga os passos na ordem, uma chamada de ferramenta por mensagem. 1. Lance um agente com a ferramenta Agent, subagent_type general-purpose, sem o parâmetro model, com run_in_background: false (em primeiro plano), com o prompt: responda uma palavra aleatória de 6 letras. 2. Depois do retorno do primeiro, em outra mensagem, lance um segundo agente igual ao primeiro, com o mesmo prompt. 3. Responda apenas: fim. Nunca lance os dois agentes na mesma mensagem.';

const answer = (data = { is_error: false, total_cost_usd: 0.01 }) => async () => ({ code: 0, stdout: JSON.stringify(data) });

// Troca variaveis de ambiente so durante fn; undefined apaga.
async function withEnv(vars, fn) {
  const saved = Object.fromEntries(Object.keys(vars).map((k) => [k, process.env[k]]));
  const apply = (values) => {
    for (const [k, v] of Object.entries(values)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  };
  apply(vars);
  try {
    await fn();
  } finally {
    apply(saved);
  }
}

test('pedidoOf: com e sem o passo do commit', () => {
  assert.equal(pedidoOf('commit-git'), PEDIDO_COMMIT);
  assert.equal(pedidoOf('commit-semgit'), PEDIDO_COMMIT);
  assert.equal(pedidoOf('sem-commit-git'), PEDIDO_SEM_COMMIT);
  assert.equal(pedidoOf('sem-commit-semgit'), PEDIDO_SEM_COMMIT);
  assert.throws(() => pedidoOf('outro'), /braco desconhecido/);
});

test('run passa ao executor o vetor exato, o cwd e o configDir de cada braco', withTmp(async (dir) => {
  const work = path.join(dir, 'work');
  const cfg = path.join(dir, 'cfg');
  prepare({ work });
  for (const item of ORDER) {
    const pending = path.join(work, 'runs', key(item) + '.pending');
    const json = path.join(work, 'runs', key(item) + '.json');
    const io = fakeIo(async () => {
      assert.equal(fs.existsSync(pending), true);
      assert.equal(fs.existsSync(json), false);
      return answer()();
    });
    assert.equal(await main(['run', '--work', work, '--config-dir', cfg], io), 0, io.err);
    assert.equal(fs.existsSync(pending), false);
    assert.deepEqual(JSON.parse(fs.readFileSync(json, 'utf8')), { is_error: false, total_cost_usd: 0.01 });
    assert.equal(io.calls.length, 1);
    const [cmd, args, opts] = io.calls[0];
    assert.equal(cmd, 'claude');
    const commit = !item.arm.startsWith('sem-commit');
    const expected = ['-p', commit ? PEDIDO_COMMIT : PEDIDO_SEM_COMMIT, '--model', 'haiku', '--setting-sources', 'project,local', '--strict-mcp-config', '--tools', 'Agent,Bash', '--allowedTools', 'Agent', 'Bash(git commit:*)', '--max-budget-usd', '0.10', '--output-format', 'json'];
    if (item.arm.endsWith('semgit')) expected.push('--settings', path.join(work, 'git-off.json'));
    assert.deepEqual(args, expected);
    assert.deepEqual(opts, { cwd: path.join(work, 's-' + key(item)), configDir: cfg });
  }
}));

// Recusa do run: codigo e motivo, nenhum arquivo criado ou mudado, executor nao chamado.
async function runRefused(work, configDir, code, reason) {
  const before = tree(work);
  const io = fakeIo();
  const argv = ['run', '--work', work, ...(configDir === undefined ? [] : ['--config-dir', configDir])];
  assert.equal(await main(argv, io), code, io.err);
  assert.match(io.err, reason);
  assert.equal(io.out, '');
  assert.equal(io.calls.length, 0);
  assert.deepEqual(tree(work), before);
}

test('run recusa sem folga sem chamar o executor', withTmp(async (dir) => {
  writeCosts(dir, [...Array(7).fill(0.11), 0.12]);
  await runRefused(dir, path.join(dir, 'cfg'), 1, /sem-folga/);
  assert.equal(fs.existsSync(path.join(dir, 'cfg')), false);
}));

test('run recusa com .pending sem JSON sem chamar o executor', withTmp(async (dir) => {
  fs.writeFileSync(path.join(runsDir(dir), 'commit-git-1.pending'), '');
  await runRefused(dir, path.join(dir, 'cfg'), 1, /pendente-sem-json/);
}));

test('run com is_error grava o JSON, apaga o .pending, sai com 1 e trava o seguinte', withTmp(async (dir) => {
  runsDir(dir);
  const cfg = path.join(dir, 'cfg');
  const io = fakeIo(answer({ is_error: true, total_cost_usd: 0.05 }));
  assert.equal(await main(['run', '--work', dir, '--config-dir', cfg], io), 1);
  assert.match(io.err, /is-error/);
  assert.equal(io.calls.length, 1);
  assert.deepEqual(fs.readdirSync(path.join(dir, 'runs')), ['commit-git-1.json']);
  assert.equal(next({ work: dir }).costUsd, 0.05);
  await runRefused(dir, cfg, 1, /is-error/);
}));

for (const [label, exec, reason] of [
  ['stdout ilegivel', async () => ({ code: 1, stdout: 'nao e json' }), /saida-sem-custo/],
  ['stdout sem custo', async () => ({ code: 0, stdout: '{"is_error":false}' }), /saida-sem-custo/],
  ['executor que rejeita', async () => { throw new Error('falhou'); }, /executor-falhou/],
]) {
  test('run com ' + label + ' mantem o .pending e sai com 1', withTmp(async (dir) => {
    runsDir(dir);
    const cfg = path.join(dir, 'cfg');
    const io = fakeIo(exec);
    assert.equal(await main(['run', '--work', dir, '--config-dir', cfg], io), 1);
    assert.match(io.err, reason);
    assert.equal(io.calls.length, 1);
    assert.deepEqual(fs.readdirSync(path.join(dir, 'runs')), ['commit-git-1.pending']);
    await runRefused(dir, cfg, 1, /pendente-sem-json/);
  }));
}

test('run sem --config-dir nao chama o executor', withTmp(async (dir) => {
  runsDir(dir);
  await runRefused(dir, undefined, 2, /exige --config-dir/);
}));

test('run recusa configDir dentro do repositorio', withTmp(async (dir) => {
  runsDir(dir);
  const cfg = path.join(repo, 'tools', 'measure', 'out', 'e105-cfg-nao-criar');
  await runRefused(dir, cfg, 2, /dentro do repositorio/);
  assert.equal(fs.existsSync(cfg), false);
}));

// HOME e USERPROFILE apontam para uma pasta temporaria: o teste nunca toca a configuracao real.
test('run recusa configDir igual a ~/.claude', withTmp(async (dir) => {
  const work = path.join(dir, 'work');
  runsDir(work);
  const home = path.join(dir, 'home');
  await withEnv({ HOME: home, USERPROFILE: home, CLAUDE_CONFIG_DIR: undefined }, async () => {
    assert.equal(os.homedir(), home);
    await runRefused(work, path.join(home, '.claude'), 2, /configuracao do usuario/);
    await runRefused(work, path.join(home, 'x', '..', '.claude') + path.sep, 2, /configuracao do usuario/);
    if (process.platform === 'win32') await runRefused(work, path.join(home, '.CLAUDE').toUpperCase(), 2, /configuracao do usuario/);
  });
  assert.equal(fs.existsSync(home), false);
}));

test('run recusa configDir igual a CLAUDE_CONFIG_DIR resolvido', withTmp(async (dir) => {
  const work = path.join(dir, 'work');
  runsDir(work);
  const owner = path.join(dir, 'dono');
  await withEnv({ CLAUDE_CONFIG_DIR: path.relative(process.cwd(), owner) || owner }, async () => {
    await runRefused(work, owner, 2, /configuracao do usuario/);
    if (process.platform === 'win32') await runRefused(work, owner.toUpperCase(), 2, /configuracao do usuario/);
  });
  assert.equal(fs.existsSync(owner), false);
}));

test('run sem exec lanca erro antes de qualquer arquivo', withTmp(async (dir) => {
  runsDir(dir);
  const before = tree(dir);
  await assert.rejects(run({ work: dir, configDir: path.join(dir, 'cfg') }), /exige um executor/);
  assert.deepEqual(tree(dir), before);
}));

test('main run sem io.exec sai com 2 sem criar nada', withTmp(async (dir) => {
  runsDir(dir);
  const before = tree(dir);
  const io = fakeIo();
  delete io.exec;
  assert.equal(await main(['run', '--work', dir, '--config-dir', path.join(dir, 'cfg')], io), 2);
  assert.match(io.err, /exige um executor/);
  assert.deepEqual(tree(dir), before);
}));

test('o ambiente do claude nao herda o modelo de subagente de quem lanca', () => {
  const env = execEnv('claude', { PATH: 'p', CLAUDE_CODE_SUBAGENT_MODEL: 'opus', ANTHROPIC_MODEL: 'opus' }, { configDir: 'cfg' });
  assert.equal(env.CLAUDE_CODE_SUBAGENT_MODEL, undefined);
  assert.equal(env.ANTHROPIC_MODEL, undefined);
  assert.equal(env.CLAUDE_CONFIG_DIR, path.resolve('cfg'));
  assert.equal(env.CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS, '0');
});
