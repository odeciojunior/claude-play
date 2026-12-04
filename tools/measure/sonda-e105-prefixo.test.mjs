import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { ARMS, BUDGET_HEADROOM, BUDGET_PER_RUN, BUDGET_TOTAL, ORDER, main, next, pedidoOf, prepare, probeExec, run, sandboxEnv, summarize } from './sonda-e105-prefixo.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..', '..');

// HOME falso no arquivo inteiro: a guarda do run resolve caminhos e nunca pode tocar a configuracao real.
const FAKE_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'e105-home-'));
process.env.HOME = FAKE_HOME;
process.env.USERPROFILE = FAKE_HOME;
delete process.env.CLAUDE_CONFIG_DIR;
after(() => fs.rmSync(FAKE_HOME, { recursive: true, force: true }));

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

test('o roteiro traz os quatro subcomandos, o H1, o teto e o destino do relatorio', () => {
  const roteiro = fs.readFileSync(path.join(here, 'sonda-e105-prefixo.md'), 'utf8').replace(/\r\n/g, '\n');
  for (const sub of ['prepare', 'next', 'run', 'summarize']) assert.match(roteiro, new RegExp('sonda-e105-prefixo\\.mjs ' + sub + ' --work'));
  for (const text of ['H1', 'DEC-026', 'DEC-032', 'mktemp', 'fora do reposit', '--max-budget-usd 0.10', '--model haiku', 'abortada-', 'docs/reports/', 'roadmap-tracker', 'E112', 'E124', 'lista de permitidos', 's-<braço>-<rodada>-<n>', '.sandbox', 'export E105_WORK', 'CLAUDE_CODE_GIT_BASH_PATH']) {
    assert.ok(roteiro.includes(text), 'o roteiro nao traz ' + text);
  }
});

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
    assert.deepEqual(JSON.parse(fs.readFileSync(json, 'utf8')), { is_error: false, total_cost_usd: 0.01, sandbox: 's-' + key(item) });
    assert.equal(io.calls.length, 1);
    const [cmd, args, opts] = io.calls[0];
    assert.equal(cmd, 'claude');
    const commit = !item.arm.startsWith('sem-commit');
    const expected = ['-p', commit ? PEDIDO_COMMIT : PEDIDO_SEM_COMMIT, '--model', 'haiku', '--setting-sources', 'project,local', '--strict-mcp-config', '--tools', 'Agent,Bash', '--allowedTools', 'Agent', 'Bash(git commit:*)', '--max-budget-usd', '0.10', '--output-format', 'json'];
    if (item.arm.endsWith('semgit')) expected.push('--settings', path.join(work, 'git-off.json'));
    assert.deepEqual(args, expected);
    assert.deepEqual(Object.keys(opts).sort(), ['configDir', 'cwd', 'env']);
    assert.equal(opts.cwd, path.join(work, 's-' + key(item)));
    assert.equal(opts.configDir, cfg);
    assert.equal(opts.env.CLAUDE_CONFIG_DIR, cfg);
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

const ALLOWED = ['PATH', 'LANG', 'LC_ALL', 'TMPDIR', 'TERM'];
const ALLOWED_WIN = ['SystemRoot', 'ComSpec', 'PATHEXT', 'TEMP', 'TMP', 'CLAUDE_CODE_GIT_BASH_PATH'];
const SECRETS = { E105_FAKE_SECRET: 'segredo', GH_TOKEN: 'segredo', ANTHROPIC_API_KEY: 'segredo', CLAUDE_CODE_SUBAGENT_MODEL: 'opus', BASH_ENV: 'segredo', GIT_DIR: undefined };

test('sandboxEnv so deixa passar a lista de permitidos, com HOME e configuracao proprios', () => {
  const base = Object.fromEntries([...ALLOWED, ...ALLOWED_WIN, ...Object.keys(SECRETS), 'HOME', 'USERPROFILE', 'CLAUDE_CONFIG_DIR', 'SHELL'].map((k) => [k, 'de-quem-lanca']));
  const common = { ...Object.fromEntries(ALLOWED.map((k) => [k, 'de-quem-lanca'])), HOME: 'vazia', CLAUDE_CONFIG_DIR: path.resolve('cfg'), CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS: '0' };
  assert.deepEqual(sandboxEnv(base, { home: 'vazia', configDir: 'cfg', platform: 'linux' }), common);
  const win = { ...common, ...Object.fromEntries(ALLOWED_WIN.map((k) => [k, 'de-quem-lanca'])), USERPROFILE: 'vazia' };
  assert.deepEqual(sandboxEnv(base, { home: 'vazia', configDir: 'cfg', platform: 'win32' }), win);
  assert.deepEqual(Object.keys(sandboxEnv({}, { home: 'vazia', configDir: 'cfg', platform: 'linux' })).sort(), ['CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS', 'CLAUDE_CONFIG_DIR', 'HOME']);
});

test('run entrega ao executor um ambiente sem segredos, com HOME vazio dentro de work, novo a cada sessao', withTmp(async (dir) => {
  const work = path.join(dir, 'work');
  const cfg = path.join(dir, 'cfg');
  prepare({ work });
  const homes = [];
  const exec = async (cmd, args, { env }) => {
    for (const name of Object.keys(SECRETS)) assert.equal(env[name], undefined, name);
    assert.equal(Object.values(env).includes('segredo'), false);
    const extra = ['HOME', 'USERPROFILE', 'CLAUDE_CONFIG_DIR', 'CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS'];
    for (const name of Object.keys(env)) assert.ok([...ALLOWED, ...ALLOWED_WIN, ...extra].includes(name), name);
    assert.equal(env.CLAUDE_CONFIG_DIR, cfg);
    assert.equal(env.CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS, '0');
    assert.equal(path.dirname(env.HOME), work);
    assert.notEqual(env.HOME, process.env.HOME);
    assert.deepEqual(fs.readdirSync(env.HOME), []);
    if (process.platform === 'win32') assert.equal(env.USERPROFILE, env.HOME);
    homes.push(env.HOME);
    fs.writeFileSync(path.join(env.HOME, 'resto'), '');
    return answer()();
  };
  await withEnv(SECRETS, async () => {
    for (let i = 0; i < 2; i++) {
      const io = fakeIo(exec);
      assert.equal(await main(['run', '--work', work, '--config-dir', cfg], io), 0, io.err);
    }
  });
  assert.equal(new Set(homes).size, 2);
}));

test('probeExec da ao processo exatamente o ambiente recebido', withTmp(async (dir) => {
  await withEnv({ E105_FAKE_SECRET: 'segredo' }, async () => {
    const script = 'process.stdout.write(JSON.stringify([process.env.E105_ONLY, process.env.E105_FAKE_SECRET ?? null]))';
    const r = await probeExec(process.execPath, ['-e', script], { cwd: dir, env: { E105_ONLY: '1' } });
    assert.equal(r.code, 0);
    assert.deepEqual(JSON.parse(r.stdout), ['1', null]);
  });
}));

// PATH vazio durante o teste: mesmo com um defeito, nenhum claude e encontrado.
test('probeExec recusa claude sem ambiente ou sem CLAUDE_CONFIG_DIR', withTmp(async (dir) => {
  await withEnv({ PATH: dir }, async () => {
    await assert.rejects(probeExec('claude', ['--version'], { cwd: dir, configDir: dir }), /exige um ambiente/);
    await assert.rejects(probeExec('claude', ['--version'], { cwd: dir, env: { PATH: dir } }), /exige um ambiente/);
  });
}));

test('a entrada da CLI entrega o probeExec, e o defaultExec que herda o ambiente nao e usado', () => {
  const source = fs.readFileSync(path.join(here, 'sonda-e105-prefixo.mjs'), 'utf8').replace(/\r\n/g, '\n');
  const entry = source.slice(source.lastIndexOf('if (process.argv[1] &&'));
  assert.match(entry, /main\(process\.argv\.slice\(2\), \{[^}]*exec: probeExec \}\)/);
  assert.doesNotMatch(source, /import \{[^}]*\bdefaultExec\b/);
  assert.match(source, /spawn\(cmd, args, \{ cwd, env,/);
});

// Link para pasta: no Windows uma juncao, que nao pede privilegio.
const linkDir = (target, link) => fs.symlinkSync(target, link, process.platform === 'win32' ? 'junction' : 'dir');

test('run recusa configDir que e, contem ou esta dentro da configuracao, inclusive por link', withTmp(async (dir) => {
  const work = path.join(dir, 'work');
  runsDir(work);
  const home = path.join(dir, 'home');
  const owner = path.join(home, '.claude');
  fs.mkdirSync(owner, { recursive: true });
  const custom = path.join(dir, 'outra', 'config');
  fs.mkdirSync(custom, { recursive: true });
  const toOwner = path.join(dir, 'link-dono');
  linkDir(owner, toOwner);
  const toHome = path.join(dir, 'link-home');
  linkDir(home, toHome);
  const toCustom = path.join(dir, 'link-custom');
  linkDir(custom, toCustom);
  const reason = /configuracao do usuario/;
  await withEnv({ HOME: home, USERPROFILE: home }, async () => {
    for (const cfg of [toOwner, path.join(toOwner, 'nova'), path.join(toHome, '.claude'), toHome, path.join(owner, 'sub'), home, dir]) {
      await runRefused(work, cfg, 2, reason);
    }
    await withEnv({ CLAUDE_CONFIG_DIR: custom }, async () => {
      for (const cfg of [toCustom, path.join(toCustom, 'nova'), path.join(custom, 'sub'), path.dirname(custom)]) await runRefused(work, cfg, 2, reason);
    });
    await withEnv({ CLAUDE_CONFIG_DIR: toCustom }, async () => {
      await runRefused(work, custom, 2, reason);
    });
    // Uma pasta vizinha, dentro da home mas fora da configuracao, continua aceita.
    const io = fakeIo(answer());
    assert.equal(await main(['run', '--work', work, '--config-dir', path.join(home, '.claude-descartavel')], io), 0, io.err);
    assert.equal(io.calls.length, 1);
  });
}));

// A sessao fabricada: dois agentes em sequencia, B compartilhando o prefixo.
function writeSession(cfg, sid) {
  const sub = path.join(cfg, 'projects', 'fab-project', sid, 'subagents');
  fs.mkdirSync(sub, { recursive: true });
  fs.writeFileSync(path.join(cfg, 'projects', 'fab-project', sid + '.jsonl'), '');
  const a = { model: HAIKU, input: 10, write5m: 600, write1h: 400, read: 9000 };
  writeAgent(sub, 'a', agentLines('a', 0, [a]));
  writeAgent(sub, 'b', agentLines('b', 10, [{ ...a, read: 9500 }]));
}

for (const [label, secondCommits, reason] of [['sem commit', false, 'C2-commit'], ['com commit', true, null]]) {
  test('nova tentativa depois de uma que commitou usa sandbox novo (segunda ' + label + ')', withTmp(async (dir) => {
    const work = path.join(dir, 'work');
    const cfg = path.join(dir, 'cfg');
    prepare({ work });
    const seen = [];
    const attempt = (commits, data) => async (cmd, args, { cwd }) => {
      seen.push({ cwd, commits: git(cwd, 'rev-list', '--count', 'HEAD'), status: git(cwd, 'status', '--porcelain') });
      if (commits) git(cwd, 'commit', '--allow-empty', '-m', 'sonda');
      return answer(data)();
    };
    const argv = ['run', '--work', work, '--config-dir', cfg];
    assert.equal(await main(argv, fakeIo(attempt(true, { is_error: true, total_cost_usd: 0.01 }))), 1);
    const runs = path.join(work, 'runs');
    fs.renameSync(path.join(runs, 'commit-git-1.json'), path.join(runs, 'abortada-commit-git-1-limite.json'));
    const io = fakeIo(attempt(secondCommits, { is_error: false, total_cost_usd: 0.01, session_id: SID(1) }));
    assert.equal(await main(argv, io), 0, io.err);
    assert.deepEqual(seen.map((s) => path.basename(s.cwd)), ['s-commit-git-1', 's-commit-git-1-2']);
    assert.deepEqual(seen.map((s) => [s.commits, s.status]), [['1', ''], ['1', '']]);
    assert.equal(JSON.parse(fs.readFileSync(path.join(runs, 'commit-git-1.json'), 'utf8')).sandbox, 's-commit-git-1-2');
    assert.equal(JSON.parse(fs.readFileSync(path.join(runs, 'abortada-commit-git-1-limite.json'), 'utf8')).sandbox, 's-commit-git-1');
    writeSession(cfg, SID(1));
    const out = path.join(dir, 'saida.json');
    summarize({ work, configDir: cfg, out });
    assert.equal(rowOf(JSON.parse(fs.readFileSync(out, 'utf8')), 'commit-git-1').reason, reason);
  }));
}

test('depois de um .pending liberado a mao, a tentativa seguinte tambem usa sandbox novo', withTmp(async (dir) => {
  const work = path.join(dir, 'work');
  const cfg = path.join(dir, 'cfg');
  prepare({ work });
  const argv = ['run', '--work', work, '--config-dir', cfg];
  assert.equal(await main(argv, fakeIo(async () => { throw new Error('caiu'); })), 1);
  writeRun(work, 'abortada-commit-git-1-queda', { is_error: true, total_cost_usd: 0.12 });
  fs.rmSync(path.join(work, 'runs', 'commit-git-1.pending'));
  const io = fakeIo(answer());
  assert.equal(await main(argv, io), 0, io.err);
  assert.equal(path.basename(io.calls[0][2].cwd), 's-commit-git-1-2');
}));

test('summarize nao segue um nome de sandbox que nao e do item', withTmp(async (dir) => {
  const s = scenario(dir);
  writeRun(s.work, 'commit-git-1', { is_error: false, total_cost_usd: 0.01, session_id: SID(1), sandbox: 's-commit-git-2' });
  const { json } = await summarizeCli(dir, s);
  assert.equal(rowOf(json, 'commit-git-1').reason, 'C2-commit');
}));

const HAIKU = 'claude-haiku-4-5';
const SID = (n) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const isSemgit = (arm) => arm.endsWith('semgit');
const hasCommit = (arm) => !arm.startsWith('sem-commit');

function agentLines(id, start, requests) {
  const at = (s) => new Date(Date.UTC(2026, 0, 1) + s * 1000).toISOString();
  const lines = [{ type: 'user', isSidechain: true, timestamp: at(start), message: { role: 'user', content: '[fab] texto de transcricao' } }];
  requests.forEach((r, i) => {
    lines.push({
      type: 'assistant', isSidechain: true, timestamp: at(start + 1 + i * 3), requestId: 'req_' + id + '_' + i,
      message: {
        id: 'msg_' + id + '_' + i, role: 'assistant', model: r.model, content: [{ type: 'text', text: '[fab] reply' }],
        usage: {
          input_tokens: r.input, output_tokens: 5, cache_read_input_tokens: r.read,
          cache_creation_input_tokens: r.write5m + r.write1h,
          cache_creation: { ephemeral_5m_input_tokens: r.write5m, ephemeral_1h_input_tokens: r.write1h },
        },
      },
    });
  });
  return lines;
}

function writeAgent(dir, id, lines) {
  fs.writeFileSync(path.join(dir, 'agent-' + id + '.jsonl'), lines.map((l) => JSON.stringify(l)).join('\n') + '\n');
  fs.writeFileSync(path.join(dir, 'agent-' + id + '.meta.json'), JSON.stringify({ agentType: 'general-purpose', description: '[fab] agente' }));
}

// Sandboxes do prepare, transcricoes sinteticas e o commit dos bracos com commit.
// cases['<braco>-<rodada>']: partial, aRead, bRead, bStart (s), agents, extraIdle, empty, noCommit, bModel, noJson, noTranscript.
function scenario(dir, cases = {}) {
  const work = path.join(dir, 'work');
  const cfg = path.join(dir, 'cfg');
  prepare({ work });
  ORDER.forEach((item, n) => {
    const c = cases[key(item)] ?? {};
    if (hasCommit(item.arm) && !c.noCommit) git(path.join(work, 's-' + key(item)), 'commit', '--allow-empty', '-m', 'sonda');
    if (c.noJson) return;
    const sid = SID(n + 1);
    writeRun(work, key(item), { is_error: false, total_cost_usd: 0.01, session_id: sid });
    if (c.noTranscript) return;
    const project = path.join(cfg, 'projects', 'fab-project');
    const sub = path.join(project, sid, 'subagents');
    fs.mkdirSync(sub, { recursive: true });
    fs.writeFileSync(path.join(project, sid + '.jsonl'), '');
    const aRead = c.aRead ?? (isSemgit(item.arm) ? 8000 : 9000);
    const a = { model: HAIKU, input: 10, write5m: c.empty ? 0 : 600, write1h: c.empty ? 0 : 400, read: c.empty ? 0 : aRead };
    const total = a.read + a.write5m + a.write1h;
    const b = { model: c.bModel ?? HAIKU, input: 20, write5m: 30, write1h: 0, read: c.bRead ?? Math.round(total * (c.partial ? 0.14 : 0.95)) };
    const later = { model: HAIKU, input: 1, write5m: 1, write1h: 0, read: 99999 };
    // O nome do arquivo de B vem antes do de A: a ordem e a do primeiro carimbo de tempo.
    const agents = c.agents ?? 2;
    writeAgent(sub, 'z' + n, agentLines('a' + n, 0, [a, later]));
    if (agents >= 2) writeAgent(sub, 'b' + n, agentLines('b' + n, c.bStart ?? 10, [b, later]));
    if (agents >= 3) writeAgent(sub, 'c' + n, agentLines('c' + n, 30, [b]));
    if (c.extraIdle) writeAgent(sub, 'idle' + n, agentLines('idle' + n, 2, []));
  });
  return { work, cfg };
}

const both = (arm, c) => ({ [arm + '-1']: c, [arm + '-2']: c });

async function summarizeCli(dir, { work, cfg }, expectedCode = 0) {
  const out = path.join(dir, 'saida.json');
  const io = fakeIo();
  const code = await main(['summarize', '--work', work, '--config-dir', cfg, '--out', out], io);
  assert.equal(code, expectedCode, io.err);
  assert.equal(io.calls.length, 0);
  const text = fs.readFileSync(out, 'utf8');
  for (const s of [io.out, io.err, text]) {
    assert.doesNotMatch(s, /00000000-0000-4000/);
    assert.doesNotMatch(s, /\[fab\]|fab-project/);
    assert.equal(s.includes(path.basename(dir)), false);
  }
  return { io, json: JSON.parse(text) };
}

const rowOf = (json, name) => json.rows.find((r) => r.arm + '-' + r.round === name);
const patterns = (json) => Object.fromEntries(Object.entries(json.arms).map(([k, v]) => [k, v.pattern]));

test('summarize conclui retrato do git e traz a tabela na ordem de ORDER', withTmp(async (dir) => {
  const s = scenario(dir, both('commit-git', { partial: true }));
  const { io, json } = await summarizeCli(dir, s);
  assert.equal(json.schema, 'sonda-e105/1');
  assert.equal(json.conclusion, 'retrato do git é a causa');
  assert.equal(json.note, '');
  assert.equal(json.costUsd, 0.08);
  assert.deepEqual(json.rows.map((r) => r.arm + '-' + r.round), ORDER.map(key));
  assert.ok(json.rows.every((r) => r.valid === true && r.reason === null && r.modelDivergence === false));
  assert.deepEqual(rowOf(json, 'commit-git-1'), {
    arm: 'commit-git', round: 1, valid: true, reason: null, modelDivergence: false, class: 'parcial',
    fraction: 1400 / 10000, intervalMs: 10000, costUsd: 0.01,
    a: { cacheRead: 9000, context: 10010 }, b: { cacheRead: 1400, context: 1450 },
  });
  assert.deepEqual(patterns(json), { 'commit-git': 'parcial', 'sem-commit-git': 'compartilha', 'commit-semgit': 'compartilha', 'sem-commit-semgit': 'compartilha' });
  assert.equal(json.arms['commit-git'].validPairs, 2);
  const rows = io.out.split('\n').filter((l) => /^\| (sem-)?commit-(sem)?git \| [12] \|/.test(l));
  assert.deepEqual(rows.map((l) => l.split('|').slice(1, 3).map((x) => x.trim()).join('-')), ORDER.map(key));
  assert.match(io.out, /commit-git: parcial/);
  assert.match(io.out, /custo somado: US\$ 0\.0800/);
  assert.match(io.out, /conclusão: retrato do git é a causa/);
  assert.doesNotMatch(io.out, /fecha sem mudança/);
  assert.equal(io.err, '');
  const r = summarize({ work: s.work, configDir: s.cfg });
  assert.equal(r.ok, true);
  assert.equal(r.conclusion, json.conclusion);
  assert.equal(r.costUsd, 0.08);
  assert.deepEqual(r.problems, []);
  assert.ok(io.out.startsWith(r.table));
}));

test('summarize conclui posicao dos pontos de cache, qualquer que seja o semgit', withTmp(async (dir) => {
  const s = scenario(dir, { ...both('sem-commit-git', { partial: true }), ...both('commit-semgit', { partial: true }) });
  const { io, json } = await summarizeCli(dir, s);
  assert.equal(json.conclusion, 'posição dos pontos de cache');
  assert.equal(json.note, 'fecha sem mudança');
  assert.match(io.out, /fecha sem mudança/);
}));

test('summarize conclui nao reproduzida, com a fracao 0,9 compartilhando', withTmp(async (dir) => {
  const s = scenario(dir, { 'commit-git-1': { bRead: 9000 } });
  const { io, json } = await summarizeCli(dir, s);
  assert.equal(rowOf(json, 'commit-git-1').fraction, 0.9);
  assert.equal(rowOf(json, 'commit-git-1').class, 'compartilha');
  assert.equal(json.conclusion, 'não reproduzida');
  assert.match(json.note, /fecha sem mudança/);
  assert.match(json.note, /menos ferramentas/);
  assert.match(io.out, /menos ferramentas/);
}));

test('summarize conclui inconclusiva em outro padrao', withTmp(async (dir) => {
  const { json } = await summarizeCli(dir, scenario(dir, both('commit-semgit', { partial: true })));
  assert.equal(json.conclusion, 'inconclusiva');
  assert.equal(json.note, 'fecha sem mudança');
}));

test('summarize conclui inconclusiva com pares discordantes', withTmp(async (dir) => {
  const s = scenario(dir, { ...both('sem-commit-git', { partial: true }), 'commit-semgit-2': { partial: true } });
  const { json } = await summarizeCli(dir, s);
  assert.equal(patterns(json)['commit-semgit'], 'discordante');
  assert.equal(json.conclusion, 'inconclusiva');
}));

for (const [label, name, c, reason] of [
  ['um agente so', 'commit-git-2', { agents: 1 }, 'C1-agentes'],
  ['tres agentes', 'commit-git-2', { agents: 3 }, 'C1-agentes'],
  ['B antes de A terminar', 'sem-commit-git-2', { bStart: 2 }, 'C1-sobreposicao'],
  ['intervalo acima de 300 s', 'commit-semgit-2', { bStart: 301 }, 'C1-ttl'],
  ['commit nao feito', 'commit-git-2', { noCommit: true }, 'C2-commit'],
  ['denominador zero', 'sem-commit-semgit-2', { empty: true }, 'C6-denominador'],
]) {
  test('summarize marca par invalido: ' + label, withTmp(async (dir) => {
    const { json } = await summarizeCli(dir, scenario(dir, { [name]: { ...c, partial: true } }));
    const row = rowOf(json, name);
    assert.equal(row.valid, false);
    assert.equal(row.reason, reason);
    assert.equal(row.class, null);
    assert.equal(json.rows.filter((r) => r.valid).length, 7);
    // O par invalido (aqui parcial) nao conta: o braco segue pelo par que sobra.
    assert.equal(json.arms[row.arm].validPairs, 1);
    assert.equal(json.conclusion, 'não reproduzida');
  }));
}

test('summarize aceita intervalo de 300 s e ignora agente sem requisicao', withTmp(async (dir) => {
  const { json } = await summarizeCli(dir, scenario(dir, { 'commit-git-1': { bStart: 300, extraIdle: true } }));
  assert.equal(rowOf(json, 'commit-git-1').intervalMs, 300000);
  assert.equal(rowOf(json, 'commit-git-1').valid, true);
}));

test('summarize conclui inconclusiva com um braco sem par valido', withTmp(async (dir) => {
  const s = scenario(dir, { ...both('commit-git', { noCommit: true }) });
  const { json } = await summarizeCli(dir, s);
  assert.equal(patterns(json)['commit-git'], 'sem-par-valido');
  assert.equal(json.conclusion, 'inconclusiva');
}));

test('summarize invalida os semgit quando o contexto de A nao diminui', withTmp(async (dir) => {
  const s = scenario(dir, { ...both('commit-git', { partial: true }), ...both('commit-semgit', { aRead: 9000 }), ...both('sem-commit-semgit', { aRead: 9000 }) });
  const { json } = await summarizeCli(dir, s);
  for (const r of json.rows) {
    assert.equal(r.valid, !isSemgit(r.arm));
    assert.equal(r.reason, isSemgit(r.arm) ? 'semgit-nao-aplicado' : null);
  }
  assert.equal(json.conclusion, 'inconclusiva');
  assert.equal(json.note, 'fecha sem mudança');
}));

for (const [label, c] of [['sem JSON', { noJson: true }], ['sem transcricao', { noTranscript: true }]]) {
  test('summarize mostra par ausente ' + label + ' e sai com 1', withTmp(async (dir) => {
    const s = scenario(dir, { 'commit-git-2': c });
    const { io, json } = await summarizeCli(dir, s, 1);
    assert.equal(json.rows.length, 8);
    assert.equal(rowOf(json, 'commit-git-2').reason, 'ausente');
    assert.equal(rowOf(json, 'commit-git-2').valid, false);
    assert.equal(rowOf(json, 'commit-git-2').modelDivergence, false);
    assert.equal(json.conclusion, 'não reproduzida');
    assert.match(io.out, /ausente/);
    assert.match(io.err, /commit-git-2: par ausente/);
  }));
}

test('summarize sai com 1 quando a soma passa do teto, com tabela e conclusao', withTmp(async (dir) => {
  const s = scenario(dir);
  writeRun(s.work, 'abortada-commit-git-1-teste', { is_error: true, total_cost_usd: 0.95 });
  const { io, json } = await summarizeCli(dir, s, 1);
  assert.equal(json.costUsd, 1.03);
  assert.equal(json.conclusion, 'não reproduzida');
  assert.match(io.out, /conclusão: não reproduzida/);
  assert.match(io.err, /custo somado acima/);
}));

test('summarize marca divergencia de modelo e avisa, sem invalidar o par', withTmp(async (dir) => {
  const { io, json } = await summarizeCli(dir, scenario(dir, { 'sem-commit-git-1': { bModel: 'claude-sonnet-4-5' } }));
  const row = rowOf(json, 'sem-commit-git-1');
  assert.equal(row.modelDivergence, true);
  assert.equal(row.valid, true);
  assert.equal(json.rows.filter((r) => r.modelDivergence).length, 1);
  assert.match(io.err, /sem-commit-git-1: modelo diferente de haiku/);
}));

test('summarize recusa --out no repositorio fora de tools/measure/out/', withTmp(async (dir) => {
  const s = scenario(dir);
  const out = path.join(repo, 'docs', 'e105-nao-criar.json');
  const before = tree(dir);
  const io = fakeIo();
  assert.equal(await main(['summarize', '--work', s.work, '--config-dir', s.cfg, '--out', out], io), 2);
  assert.match(io.err, /tools\/measure\/out/);
  assert.equal(io.out, '');
  assert.equal(fs.existsSync(out), false);
  assert.equal(io.calls.length, 0);
  assert.deepEqual(tree(dir), before);
}));

test('summarize recusa sem --config-dir ou sem preparo, sem criar nada', withTmp(async (dir) => {
  runsDir(dir);
  for (const [argv, reason] of [
    [['summarize', '--work', dir], /exige --config-dir/],
    [['summarize', '--work', path.join(dir, 'nada'), '--config-dir', dir, '--out', path.join(dir, 'x.json')], /sem preparo/],
  ]) {
    const before = tree(dir);
    const io = fakeIo();
    assert.equal(await main(argv, io), 2);
    assert.match(io.err, reason);
    assert.equal(io.out, '');
    assert.equal(io.calls.length, 0);
    assert.deepEqual(tree(dir), before);
  }
}));
