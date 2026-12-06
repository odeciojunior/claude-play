// Testes do executor de testes em container Linux (E100). Nenhum precisa de Docker: o binario
// docker e injetado, entao rodam no G1 do Windows e dentro do proprio container.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { DEFAULT_GLOBS, newRunId, run, snapshotWorktree } from './linux-run.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.join(HERE, 'linux-run.mjs');
const REPORTER = path.join(HERE, 'failures-reporter.mjs');

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gate-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  return dir;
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

/**
 * Docker falso: um programa Node que registra cada chamada num log e responde ao minimo que o
 * executor usa. `plan.testExit` e `plan.testOutput` descrevem a execucao do node --test.
 */
function fakeDocker(t, plan = {}) {
  const dir = tempDir(t);
  const log = path.join(dir, 'calls.jsonl');
  const script = path.join(dir, 'fake-docker.mjs');
  const settings = {
    versionExit: 0,
    hang: false,
    testExit: 0,
    testOutput: '# tests 1\n# pass 1\n# fail 0\n',
    cloneExit: 0,
    ...plan,
  };
  fs.writeFileSync(script, `
import fs from 'node:fs';
const plan = ${JSON.stringify(settings)};
const args = process.argv.slice(2);
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify(args) + '\\n');
if (plan.hang) { setInterval(() => {}, 1000); }
else if (args[0] === 'version') {
  if (plan.versionExit) { process.stderr.write('Cannot connect to the Docker daemon\\n'); process.exitCode = plan.versionExit; }
  else process.stdout.write('29.0.0\\n');
} else if (args[0] === 'container') { process.stdout.write('true\\n'); }
else if (args[0] === 'exec') {
  if (args.includes('-i')) process.stdin.resume();
  if (args.includes('clone')) process.exitCode = plan.cloneExit;
  if (args.includes('--test')) { process.stdout.write(plan.testOutput); process.exitCode = plan.testExit; }
}
`);
  return {
    docker: [process.execPath, script],
    calls: () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : []),
  };
}

function capture() {
  const lines = [];
  return { log: (line) => lines.push(String(line)), text: () => lines.join('\n') };
}

const testCall = (calls) => calls.find((args) => args[0] === 'exec' && args.includes('--test'));
const removedDirs = (calls) => calls.filter((args) => args[0] === 'exec' && args.includes('rm')).map((args) => args.at(-1));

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

test('E100 criterio 1: sai com o exit do node --test, na foto da worktree, com os globs padrao', async (t) => {
  const repo = dirtyRepo(t);
  const fake = fakeDocker(t, { testExit: 1, testOutput: 'FAIL a.test.mjs:1 quebrou\n# tests 2\n# pass 1\n# fail 1\n' });
  const out = capture();
  const code = await run({ worktree: repo, docker: fake.docker, log: out.log });
  assert.equal(code, 1);
  assert.match(out.text(), /FAIL a\.test\.mjs:1 quebrou/);
  assert.match(out.text(), /# fail 1/);
  const calls = fake.calls();
  assert.deepEqual(testCall(calls).slice(-DEFAULT_GLOBS.length), DEFAULT_GLOBS);
  assert.deepEqual(DEFAULT_GLOBS, ['plugins/**/*.test.mjs', '.claude/hooks/*.test.mjs', 'tools/**/*.test.mjs']);
  assert.ok(calls.some((args) => args.includes('checkout') && /^[0-9a-f]{40}$/.test(args.at(-1))));
});

test('E100 criterio 1: um escopo de globs substitui o padrao e o sucesso sai com 0', async (t) => {
  const repo = dirtyRepo(t);
  const fake = fakeDocker(t);
  const code = await run({ worktree: repo, globs: ['tools/x.test.mjs'], docker: fake.docker, log: () => {} });
  assert.equal(code, 0);
  assert.equal(testCall(fake.calls()).at(-1), 'tools/x.test.mjs');
  assert.ok(!testCall(fake.calls()).includes(DEFAULT_GLOBS[0]));
});

test('E100 criterio 1: exit 0 sem nenhum teste executado nao e sucesso', async (t) => {
  const repo = dirtyRepo(t);
  for (const testOutput of ['# tests 0\n# pass 0\n# fail 0\n', '']) {
    const fake = fakeDocker(t, { testOutput });
    const out = capture();
    assert.notEqual(await run({ worktree: repo, docker: fake.docker, log: out.log }), 0);
    assert.match(out.text(), /nenhum teste/i);
  }
});

test('E100 criterio 2: binario docker ausente falha dizendo que o Docker não responde', async (t) => {
  const repo = dirtyRepo(t);
  const out = capture();
  const code = await run({ worktree: repo, docker: [path.join(repo, 'no-such-docker')], log: out.log });
  assert.notEqual(code, 0);
  assert.match(out.text(), /Docker não responde/);
});

test('E100 criterio 2: daemon parado falha com o erro do docker e nada mais e tentado', async (t) => {
  const repo = dirtyRepo(t);
  const fake = fakeDocker(t, { versionExit: 1 });
  const out = capture();
  assert.notEqual(await run({ worktree: repo, docker: fake.docker, log: out.log }), 0);
  assert.match(out.text(), /Docker não responde/);
  assert.match(out.text(), /Cannot connect to the Docker daemon/);
  assert.equal(fake.calls().length, 1);
});

test('E100 criterio 2: docker travado falha no tempo limite', async (t) => {
  const repo = dirtyRepo(t);
  const fake = fakeDocker(t, { hang: true });
  const out = capture();
  assert.notEqual(await run({ worktree: repo, docker: fake.docker, log: out.log, probeTimeoutMs: 1500 }), 0);
  assert.match(out.text(), /Docker não responde/);
});

test('E100 criterio 2: a linha de comando sai com erro quando o docker apontado nao existe', (t) => {
  const repo = dirtyRepo(t);
  const result = spawnSync(process.execPath, [SCRIPT, '--worktree', repo], {
    encoding: 'utf8',
    env: { ...process.env, GATE_DOCKER: path.join(repo, 'no-such-docker') },
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stdout + result.stderr, /Docker não responde/);
});

test('E100 criterio 5: identificadores de execucao nao se repetem', () => {
  const ids = new Set(Array.from({ length: 500 }, () => newRunId()));
  assert.equal(ids.size, 500);
  for (const id of ids) assert.match(id, /^[a-z0-9-]+$/);
});

test('E100 criterio 5: duas execucoes ao mesmo tempo usam diretorios distintos e cada uma apaga o seu', async (t) => {
  const repo = dirtyRepo(t);
  const fakes = [fakeDocker(t), fakeDocker(t)];
  await Promise.all(fakes.map((fake) => run({ worktree: repo, docker: fake.docker, log: () => {} })));
  const dirs = fakes.map((fake) => {
    const call = testCall(fake.calls());
    return call[call.indexOf('-w') + 1].replace(/\/repo$/, '');
  });
  assert.notEqual(dirs[0], dirs[1]);
  fakes.forEach((fake, i) => assert.deepEqual(removedDirs(fake.calls()), [dirs[i]]));
});

test('E100 criterio 5: o diretorio da execucao e apagado tambem quando o preparo falha', async (t) => {
  const repo = dirtyRepo(t);
  const fake = fakeDocker(t, { cloneExit: 128 });
  const out = capture();
  assert.notEqual(await run({ worktree: repo, docker: fake.docker, log: out.log }), 0);
  assert.equal(testCall(fake.calls()), undefined);
  assert.equal(removedDirs(fake.calls()).length, 1);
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
