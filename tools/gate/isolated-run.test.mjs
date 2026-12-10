// Testes do portao Linux isolado (E167) e do relator dos testes pulados. So rodam em Linux: o portao
// usa unshare, setpriv e montagens.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { PROBES, assertIsolated, run } from './isolated-run.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const SCRIPT = path.join(HERE, 'isolated-run.mjs');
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
function gate(t, { cwd, globs, env = {} }) {
  const tmp = tempDir(t);
  const result = spawnSync(process.execPath, [SCRIPT, ...globs], {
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

test('o relator imprime cada teste pulado com o motivo, e nada para o que passa', { skip: SKIP }, (t) => {
  const dir = tempDir(t);
  fs.writeFileSync(path.join(dir, 'sample.test.mjs'), `
import test from 'node:test';
test('pulado com motivo', { skip: 'motivo' }, () => {});
test('pulado sem motivo', (t) => { t.skip(); });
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

test('as sondas sao oito', { skip: SKIP }, () => {
  assert.equal(PROBES.length, 8);
  for (const probe of PROBES) {
    assert.equal(typeof probe.name, 'string');
    assert.equal(typeof probe.check, 'function');
  }
});

test('E167 AC1: o arquivo de sonda passa inteiro dentro do portao', { skip: SKIP_NESTED }, (t) => {
  const result = gate(t, { cwd: ROOT, globs: ['tools/gate/isolation-probe.mjs'] });
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /^# pass 8$/m);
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
  const result = gate(t, { cwd: trivialRepo(t), globs: ['a.test.mjs'], env: { GATE_UNSHARE: unshare } });
  assert.equal(result.status, 2, result.output);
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
