// Testes do portao Linux isolado (E167) e dos relatores. Os do portao so rodam em Linux, porque ele
// usa unshare, setpriv e montagens; os da foto da worktree (E100), dos identificadores de execucao,
// dos globs padrao e do relator das falhas rodam em qualquer sistema, dentro ou fora do portao.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { DEFAULT_GLOBS, PROBES, assertIsolated, newRunId, run, snapshotWorktree } from './isolated-run.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const SCRIPT = path.join(HERE, 'isolated-run.mjs');
const REPORTER = path.join(HERE, 'failures-reporter.mjs');
const SKIPS_REPORTER = path.join(HERE, 'skips-reporter.mjs');
const SKIP = process.platform === 'linux' ? false : 'o portão isolado só roda em Linux';
// Dentro do portao, um namespace aninhado e sem capacidades nao e o caso a provar: o portao de fora
// ja fez a mesma conferencia antes da suite.
const INSIDE_GATE = await assertIsolated().then(() => true, () => false);
const SKIP_NESTED = SKIP || (INSIDE_GATE && 'já dentro do portão isolado, que fez a mesma conferência');
const GATE_TIMEOUT_MS = 120_000;

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gate-isolated-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  return dir;
}

/** Repositorio temporario com um commit e os arquivos dados. */
function tempRepo(t, files) {
  const repo = path.join(tempDir(t), 'repo');
  fs.mkdirSync(repo);
  const git = (...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' });
  git('init', '-q');
  git('config', 'user.name', 'gate');
  git('config', 'user.email', 'gate@example.invalid');
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(repo, name), text);
  git('add', '-A');
  git('commit', '-q', '-m', 'base');
  return repo;
}

const trivialRepo = (t) => tempRepo(t, { 'a.test.mjs': "import test from 'node:test';\ntest('trivial', () => {});\n" });

function gateEnv(tmp, extra = {}) {
  const env = { ...process.env, TMPDIR: tmp, ...extra };
  delete env.NODE_TEST_CONTEXT;
  return env;
}

const leftovers = (tmp) => {
  const runs = path.join(tmp, 'gate-isolated');
  return fs.existsSync(runs) ? fs.readdirSync(runs) : [];
};

/** Roda o portao com um TMPDIR novo e confere que nenhuma pasta de execucao ficou para tras. */
function gate(t, { cwd, globs, env = {}, node = process.execPath }) {
  const tmp = tempDir(t);
  const result = spawnSync(node, [SCRIPT, ...globs], {
    cwd, encoding: 'utf8', env: gateEnv(tmp, env), timeout: GATE_TIMEOUT_MS,
  });
  assert.deepEqual(leftovers(tmp), []);
  return { status: result.status, output: result.stdout + result.stderr };
}

function fakeBinary(t, text) {
  const file = path.join(tempDir(t), 'fake-unshare');
  fs.writeFileSync(file, `#!/bin/sh\n${text}\n`);
  fs.chmodSync(file, 0o755);
  return file;
}

function git(cwd, ...args) {
  return execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8' }).trim();
}

/** Repositorio com um commit, mudanca staged, mudanca nao staged, arquivo novo e arquivo ignorado. */
function dirtyRepo(t) {
  const repo = path.join(tempDir(t), 'repo');
  fs.mkdirSync(repo);
  git(repo, 'init', '-q');
  git(repo, 'config', 'user.name', 'gate');
  git(repo, 'config', 'user.email', 'gate@example.invalid');
  git(repo, 'config', 'core.autocrlf', 'false');
  const write = (name, text) => fs.writeFileSync(path.join(repo, name), text);
  write('.gitignore', 'ignored.txt\n');
  write('tracked.txt', 'one\n');
  write('staged.txt', 'one\n');
  write('gone.txt', 'one\n');
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', 'base');
  write('staged.txt', 'staged\n');
  git(repo, 'add', 'staged.txt');
  write('tracked.txt', 'two\n');
  write('untracked.txt', 'new\n');
  write('ignored.txt', 'secret\n');
  fs.rmSync(path.join(repo, 'gone.txt'));
  return repo;
}

function hostState(repo) {
  return {
    head: git(repo, 'rev-parse', 'HEAD'),
    branch: git(repo, 'symbolic-ref', 'HEAD'),
    refs: git(repo, 'for-each-ref'),
    status: git(repo, '--no-optional-locks', 'status', '--porcelain=v1', '--untracked-files=all'),
    index: fs.readFileSync(path.join(repo, '.git', 'index')).toString('base64'),
    tracked: fs.readFileSync(path.join(repo, 'tracked.txt'), 'utf8'),
  };
}

test('E100 criterio 1: a foto inclui mudancas nao commitadas e arquivos novos nao ignorados', (t) => {
  const repo = dirtyRepo(t);
  const shot = snapshotWorktree(repo);
  const files = git(repo, 'ls-tree', '-r', '--name-only', shot.commit).split('\n').sort();
  assert.deepEqual(files, ['.gitignore', 'staged.txt', 'tracked.txt', 'untracked.txt']);
  assert.equal(git(repo, 'show', `${shot.commit}:tracked.txt`), 'two');
  assert.equal(git(repo, 'show', `${shot.commit}:staged.txt`), 'staged');
  assert.equal(git(repo, 'show', `${shot.commit}:untracked.txt`), 'new');
  assert.equal(git(repo, 'rev-parse', `${shot.commit}^`), git(repo, 'rev-parse', 'HEAD'));
});

test('E100 criterio 1: a foto nao mexe no branch, nas refs, no indice real nem na working tree', (t) => {
  const repo = dirtyRepo(t);
  const before = hostState(repo);
  snapshotWorktree(repo);
  assert.deepEqual(hostState(repo), before);
});

test('E100 criterio 1: a foto de uma worktree ligada aponta o repositorio principal', (t) => {
  const repo = dirtyRepo(t);
  const linked = path.join(path.dirname(repo), 'linked');
  git(repo, 'worktree', 'add', '-q', '--detach', linked);
  fs.writeFileSync(path.join(linked, 'only-here.txt'), 'x\n');
  const shot = snapshotWorktree(linked);
  assert.equal(fs.realpathSync.native(shot.mainRepo), fs.realpathSync.native(repo));
  assert.equal(git(repo, 'show', `${shot.commit}:only-here.txt`), 'x');
});

test('E100 criterio 1: o commit sem ref da foto chega a um clone proprio por fetch do SHA', (t) => {
  const repo = dirtyRepo(t);
  const shot = snapshotWorktree(repo);
  const clone = path.join(path.dirname(repo), 'clone');
  execFileSync('git', ['clone', '-q', '--no-local', '--no-checkout', repo, clone]);
  git(clone, 'fetch', '-q', '--no-tags', 'origin', shot.commit);
  git(clone, 'checkout', '-q', '--detach', shot.commit);
  assert.equal(fs.readFileSync(path.join(clone, 'untracked.txt'), 'utf8').trim(), 'new');
});

test('E100 criterio 1: os globs padrao cobrem os plugins, os ganchos e as ferramentas', () => {
  assert.deepEqual(DEFAULT_GLOBS, ['plugins/**/*.test.mjs', '.claude/hooks/*.test.mjs', 'tools/**/*.test.mjs']);
});

test('E100 criterio 5: identificadores de execucao nao se repetem', () => {
  const ids = new Set(Array.from({ length: 500 }, () => newRunId()));
  assert.equal(ids.size, 500);
  for (const id of ids) assert.match(id, /^[a-z0-9-]+$/);
});

test('o relator imprime as falhas reais, sem as suites que so as contem, e os totais', (t) => {
  const dir = tempDir(t);
  fs.writeFileSync(path.join(dir, 'sample.test.mjs'), `
import test, { describe, it } from 'node:test';
import assert from 'node:assert';
test('passa', (t) => { t.diagnostic('tests 999'); });
describe('suite', () => { it('quebra', () => assert.equal(1, 2, 'um nao e dois')); });
test('pendente', { todo: true }, () => assert.fail('todo'));
`);
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const result = spawnSync(process.execPath, [
    '--test', `--test-reporter=${pathToFileURL(REPORTER).href}`, '--test-reporter-destination=stdout', 'sample.test.mjs',
  ], { cwd: dir, encoding: 'utf8', env });
  assert.equal(result.status, 1);
  assert.match(result.stdout, /^FAIL sample\.test\.mjs:\d+ quebra$/m);
  assert.match(result.stdout, /um nao e dois/);
  assert.equal(result.stdout.match(/^FAIL /gm).length, 1);
  assert.match(result.stdout, /^# tests 3$/m);
  assert.match(result.stdout, /^# fail 1$/m);
  assert.doesNotMatch(result.stdout, /tests 999/);
});

/**
 * Roda o portao com um unshare falso, que devolve o plano pelo stderr e falha: mostra o que seria
 * executado sem montar nada, entao vale tambem dentro do portao.
 */
async function plannedRun(t, options = {}) {
  const unshare = fakeBinary(t, 'for last; do :; done\ncat "$last" >&2\nexit 1');
  const tmpRoot = tempDir(t);
  const lines = [];
  const code = await run({
    worktree: dirtyRepo(t), unshare, ip: '/bin/true', tmpRoot, log: (line) => lines.push(line), ...options,
  });
  const output = lines.join('\n');
  assert.equal(code, 2, output);
  const plan = JSON.parse(/^\{.*\}$/m.exec(output)[0]);
  return { plan, tmpRoot };
}

test('E100 criterio 1: sem globs o portao usa o padrao, e um escopo de globs o substitui', { skip: SKIP }, async (t) => {
  assert.deepEqual((await plannedRun(t)).plan.globs, DEFAULT_GLOBS);
  assert.deepEqual((await plannedRun(t, { globs: ['tools/x.test.mjs'] })).plan.globs, ['tools/x.test.mjs']);
});

test('E100 criterio 5: duas execucoes ao mesmo tempo usam pastas distintas e cada uma apaga a sua', { skip: SKIP }, async (t) => {
  const runs = await Promise.all([plannedRun(t), plannedRun(t)]);
  assert.notEqual(runs[0].plan.runDir, runs[1].plan.runDir);
  for (const { plan, tmpRoot } of runs) {
    assert.ok(!fs.existsSync(plan.runDir), plan.runDir);
    assert.deepEqual(leftovers(tmpRoot), []);
  }
});

test('o relator imprime cada teste pulado com o motivo, e nada para o que passa', { skip: SKIP }, (t) => {
  const dir = tempDir(t);
  fs.writeFileSync(path.join(dir, 'sample.test.mjs'), `
import test from 'node:test';
test('pulado com motivo', { skip: 'motivo' }, () => {});
test('pulado sem motivo', { skip: true }, () => {});
test('passa', () => {});
`);
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const result = spawnSync(process.execPath, [
    '--test', `--test-reporter=${pathToFileURL(SKIPS_REPORTER).href}`, '--test-reporter-destination=stdout',
    'sample.test.mjs',
  ], { cwd: dir, encoding: 'utf8', env });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^SKIP sample\.test\.mjs:3 pulado com motivo -- motivo$/m);
  assert.match(result.stdout, /^SKIP sample\.test\.mjs:4 pulado sem motivo -- sem motivo$/m);
  assert.equal(result.stdout.match(/^SKIP /gm).length, 2);
});

test('as sondas sao doze', { skip: SKIP }, () => {
  assert.equal(PROBES.length, 12);
  for (const probe of PROBES) {
    assert.equal(typeof probe.name, 'string');
    assert.equal(typeof probe.check, 'function');
  }
});

test('E167 AC1: o arquivo de sonda passa inteiro dentro do portao', { skip: SKIP_NESTED }, (t) => {
  const result = gate(t, { cwd: ROOT, globs: ['tools/gate/isolation-probe.mjs'] });
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /^# pass 12$/m);
  assert.match(result.output, /^# fail 0$/m);
});

test('E167 AC1, C3: unshare, setpriv ou ip ausentes fazem o portao sair com 2', { skip: SKIP }, (t) => {
  const repo = trivialRepo(t);
  for (const name of ['GATE_UNSHARE', 'GATE_SETPRIV', 'GATE_IP']) {
    const result = gate(t, { cwd: repo, globs: ['a.test.mjs'], env: { [name]: '/nao/existe' } });
    assert.equal(result.status, 2, `${name}: ${result.output}`);
    assert.match(result.output, /\/nao\/existe/);
    assert.doesNotMatch(result.output, /^# tests/m);
  }
});

test('E167 AC1: um unshare que nao isola nada faz o portao sair com 2 sem rodar a suite', { skip: SKIP }, (t) => {
  // Descarta so as opcoes iniciais do unshare; o --inside e o plano chegam intactos ao Node.
  const unshare = fakeBinary(t, 'while [ "${1#-}" != "$1" ]; do shift; done\nexec "$@"');
  // GATE_IP=/bin/true: o ip pode nao estar no PATH, e o que se prova e a guarda do namespace.
  const result = gate(t, {
    cwd: trivialRepo(t), globs: ['a.test.mjs'], env: { GATE_UNSHARE: unshare, GATE_IP: '/bin/true' },
  });
  assert.equal(result.status, 2, result.output);
  assert.match(result.output, /sem um namespace de montagem próprio/);
  assert.doesNotMatch(result.output, /^# tests/m);
});

test('E167 AC1: isolamento pela metade (sem rede propria) e barrado pela sonda de rede', { skip: SKIP_NESTED }, (t) => {
  const unshare = fakeBinary(t, '[ "$1" = "--net" ] && shift\nexec unshare "$@"');
  const result = gate(t, {
    cwd: trivialRepo(t), globs: ['a.test.mjs'], env: { GATE_UNSHARE: unshare, GATE_IP: '/bin/true' },
  });
  assert.equal(result.status, 2, result.output);
  assert.match(result.output, /sonda "rede: interfaces" falhou/);
  assert.doesNotMatch(result.output, /^# tests/m);
});

test('E167 C1: fora do Linux o portao sai com 2', { skip: SKIP }, async () => {
  const lines = [];
  assert.equal(await run({ platform: 'win32', log: (line) => lines.push(line) }), 2);
  assert.match(lines.join('\n'), /só roda em Linux/);
});

test('E167 C2: pasta temporaria dentro do HOME real faz o portao sair com 2', { skip: SKIP }, async (t) => {
  const realHome = tempDir(t);
  const tmpRoot = path.join(realHome, 'tmp');
  fs.mkdirSync(tmpRoot);
  const lines = [];
  assert.equal(await run({ tmpRoot, realHome, log: (line) => lines.push(line) }), 2);
  assert.match(lines.join('\n'), /dentro do HOME/);
  assert.ok(!fs.existsSync(path.join(tmpRoot, 'gate-isolated')));
});

test('E167: pasta temporaria sob um caminho que o portao cobre sai com 2', { skip: SKIP }, async (t) => {
  for (const tmpRoot of ['/mnt/gate-nao-existe', `/run/user/${process.getuid()}/gate-nao-existe`]) {
    const lines = [];
    assert.equal(await run({ tmpRoot, realHome: tempDir(t), log: (line) => lines.push(line) }), 2);
    assert.match(lines.join('\n'), /que o portão cobre/);
  }
});

/** Pula quando o host nao tem o canal: nao haveria o que provar fechado. */
const channel = (present, reason) => ({ skip: SKIP_NESTED || (!present() && reason) });

/** Roda dentro do portao um unico teste, que so tenta acessar: no host ele nao grava nada. */
function provesInside(t, source, options = {}) {
  const repo = tempRepo(t, { 'a.test.mjs': `import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import test from 'node:test';
${source}
` });
  const result = gate(t, { cwd: repo, globs: ['a.test.mjs'], ...options });
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /^# pass 1$/m);
}

const DOCKER_SOCKETS = ['/var/run/docker.sock', '/run/docker.sock', '/run/docker-cli.sock'];
const CMD_EXE = '/mnt/c/Windows/System32/cmd.exe';
const USER_RUNTIME = SKIP ? '' : `/run/user/${process.getuid()}`;

test('E167: de dentro do portao o socket do Docker recusa conexao',
  channel(() => DOCKER_SOCKETS.some((file) => fs.existsSync(file)), 'sem socket do Docker neste host'), (t) => {
    provesInside(t, `test('docker', async () => {
  for (const path of ${JSON.stringify(DOCKER_SOCKETS)}) {
    const connected = await new Promise((resolve) => {
      const socket = net.connect({ path });
      socket.once('connect', () => { socket.destroy(); resolve(true); });
      socket.once('error', () => resolve(false));
    });
    assert.equal(connected, false, path);
  }
});`);
  });

test('E167: de dentro do portao um cmd.exe copiado para fora de /mnt nao roda',
  channel(() => fs.existsSync(CMD_EXE), 'sem interop do WSL neste host'), (t) => {
    // O interop vale para qualquer executavel do Windows, entao esconder /mnt nao basta.
    const copy = path.join(tempDir(t), 'cmd.exe');
    fs.copyFileSync(CMD_EXE, copy);
    fs.chmodSync(copy, 0o755);
    assert.equal(spawnSync(copy, ['/c', 'exit 7'], { stdio: 'ignore', timeout: 30_000 }).status, 7, 'o interop nao responde no host');
    provesInside(t, `test('cmd.exe', () => {
  assert.notEqual(spawnSync(${JSON.stringify(copy)}, ['/c', 'exit 7'], { stdio: 'ignore', timeout: 30000 }).status, 7);
  assert.notEqual(spawnSync(${JSON.stringify(CMD_EXE)}, ['/c', 'exit 7'], { stdio: 'ignore', timeout: 30000 }).status, 7);
});`);
  });

test('E167: de dentro do portao /mnt/c nao aceita escrita',
  channel(() => fs.existsSync('/mnt/c'), 'sem /mnt/c neste host'), (t) => {
    provesInside(t, `test('/mnt/c', () => {
  assert.throws(() => fs.accessSync('/mnt/c', fs.constants.W_OK));
  assert.deepEqual(fs.readdirSync('/mnt'), []);
});`);
  });

test('E167: de dentro do portao a pasta de runtime do usuario esta vazia',
  channel(() => fs.existsSync(USER_RUNTIME), 'sem /run/user/<uid> neste host'), (t) => {
    provesInside(t, `test('runtime', () => {
  assert.deepEqual(fs.readdirSync(${JSON.stringify(USER_RUNTIME)}), []);
});`);
  });

test('E167: um Node instalado fora do HOME fica so para leitura tambem no caminho original', { skip: SKIP_NESTED }, (t) => {
  const prefix = fs.realpathSync(tempDir(t));
  const node = path.join(prefix, 'bin', 'node');
  fs.mkdirSync(path.dirname(node));
  fs.copyFileSync(process.execPath, node);
  fs.chmodSync(node, 0o755);
  provesInside(t, `test('prefixo do Node', () => {
  assert.throws(() => fs.accessSync(${JSON.stringify(prefix)}, fs.constants.W_OK), { code: 'EROFS' });
  assert.throws(() => fs.accessSync(${JSON.stringify(node)}, fs.constants.W_OK), { code: 'EROFS' });
});`, { node });
});

test('E167 C5: SIGINT durante a suite apaga a pasta da execucao e sai com 130', { skip: SKIP_NESTED }, async (t) => {
  const repo = tempRepo(t, {
    'slow.test.mjs': `import fs from 'node:fs';
import test from 'node:test';
test('dorme', async () => {
  fs.writeFileSync(process.env.TMPDIR + '/started', '');
  await new Promise((resolve) => setTimeout(resolve, 60_000));
});
`,
  });
  const tmp = tempDir(t);
  const child = spawn(process.execPath, [SCRIPT, 'slow.test.mjs'], { cwd: repo, env: gateEnv(tmp), stdio: 'pipe' });
  let output = '';
  child.stdout.on('data', (chunk) => { output += chunk; });
  child.stderr.on('data', (chunk) => { output += chunk; });
  const closed = new Promise((resolve) => child.on('close', resolve));
  t.after(() => child.kill('SIGKILL'));
  const deadline = Date.now() + 40_000;
  const started = () => leftovers(tmp).some((id) => fs.existsSync(path.join(tmp, 'gate-isolated', id, 'tmp', 'started')));
  while (!started()) {
    assert.ok(Date.now() < deadline && child.exitCode === null, `o teste lento nao comecou: ${output}`);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  child.kill('SIGINT');
  assert.equal(await closed, 130, output);
  assert.deepEqual(leftovers(tmp), []);
});

test('E167 AC2: teste que falha sai com 1, com a falha, os totais e os pulados', { skip: SKIP_NESTED }, (t) => {
  const repo = tempRepo(t, {
    'a.test.mjs': `import assert from 'node:assert';
import test from 'node:test';
test('quebra', () => assert.fail('de proposito'));
test('adiado', { skip: 'depois' }, () => {});
`,
  });
  const result = gate(t, { cwd: repo, globs: ['a.test.mjs'] });
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /^FAIL a\.test\.mjs:3 quebra$/m);
  assert.match(result.output, /^# tests 2$/m);
  assert.match(result.output, /^Testes pulados \(1\):$/m);
  assert.match(result.output, /^SKIP a\.test\.mjs:4 adiado -- depois$/m);
  assert.match(result.output, /^exit 1 em [\d.]+ s$/m);
});

test('E167 AC2: arquivo sem nenhum teste nao e sucesso', { skip: SKIP_NESTED }, (t) => {
  const result = gate(t, { cwd: tempRepo(t, { 'a.test.mjs': '// sem testes\n' }), globs: ['a.test.mjs'] });
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /nenhum teste rodou/);
});
