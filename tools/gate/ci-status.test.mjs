// Testes do leitor do resultado da CI (E167). Sem rede e sem gh: o binario e injetado, entao rodam
// tambem no job Windows.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { REQUIRED_JOBS, run } from './ci-status.mjs';

const URL_BASE = 'https://github.com/example/repo/actions/runs';
const WORKFLOW = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '.github', 'workflows', 'tests.yml');
const ACTIONS = [
  'actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1',
  'actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce',
];

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ci-status-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  return dir;
}

function tempRepo(t) {
  const repo = tempDir(t);
  const git = (...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' }).trim();
  git('init', '-q');
  git('config', 'user.name', 'gate');
  git('config', 'user.email', 'gate@example.invalid');
  fs.writeFileSync(path.join(repo, 'a.txt'), 'a\n');
  git('add', '-A');
  git('commit', '-q', '-m', 'base');
  return { repo, sha: git('rev-parse', 'HEAD') };
}

const ciRun = (databaseId, extra = {}) => ({
  databaseId, status: 'completed', conclusion: 'success', url: `${URL_BASE}/${databaseId}`, event: 'push', ...extra,
});

const jobs = (overrides = {}) => REQUIRED_JOBS.map((name) => ({ name, status: 'completed', conclusion: overrides[name] ?? 'success' }));

/** gh falso: registra cada argv e responde `run list` e `run view` a partir de um plano. */
function fakeGh(t, { runs = [ciRun(10)], views = { 10: jobs() }, exit = 0 } = {}) {
  const dir = tempDir(t);
  const log = path.join(dir, 'calls.jsonl');
  const script = path.join(dir, 'fake-gh.mjs');
  fs.writeFileSync(script, `
import fs from 'node:fs';
const plan = ${JSON.stringify({ runs, views, exit })};
const args = process.argv.slice(2);
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify(args) + '\\n');
if (plan.exit) { process.stderr.write('HTTP 401: Bad credentials\\n'); process.exitCode = plan.exit; }
else if (args[1] === 'list') process.stdout.write(JSON.stringify(plan.runs));
else if (args[1] === 'view') process.stdout.write(JSON.stringify({ jobs: plan.views[args[2]] ?? [] }));
`);
  return {
    gh: [process.execPath, script],
    calls: () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n').map((line) => JSON.parse(line)) : []),
  };
}

async function status(t, plan, options = {}) {
  const { repo, sha } = tempRepo(t);
  const fake = fakeGh(t, plan);
  const lines = [];
  const code = await run({ cwd: repo, gh: fake.gh, log: (line) => lines.push(String(line)), ...options });
  return { code, text: lines.join('\n'), calls: fake.calls(), sha };
}

test('os jobs exigidos sao os quatro de Linux e Windows', () => {
  assert.deepEqual(REQUIRED_JOBS, ['linux (node 24)', 'linux (node 26)', 'windows (node 24)', 'windows (node 26)']);
});

test('E167 AC3: quatro jobs em success saem com 0, com uma linha por job e o URL', async (t) => {
  const result = await status(t, {});
  assert.equal(result.code, 0, result.text);
  for (const name of REQUIRED_JOBS) assert.ok(result.text.split('\n').includes(`${name}: success`), result.text);
  assert.ok(result.text.includes(`${URL_BASE}/10`));
});

test('E167 AC3: so le o GitHub, com o SHA completo e pedindo o evento', async (t) => {
  const result = await status(t, {});
  assert.deepEqual(result.calls.map((args) => args.slice(0, 2)), [['run', 'list'], ['run', 'view']]);
  const [list, view] = result.calls;
  assert.equal(list[list.indexOf('--commit') + 1], result.sha);
  assert.match(list[list.indexOf('--commit') + 1], /^[0-9a-f]{40}$/);
  assert.equal(list[list.indexOf('--workflow') + 1], 'tests.yml');
  assert.ok(list[list.indexOf('--json') + 1].split(',').includes('event'));
  assert.deepEqual(view, ['run', 'view', '10', '--json', 'jobs']);
});

test('E167 AC3: um job em failure ou cancelled sai com 1', async (t) => {
  for (const conclusion of ['failure', 'cancelled']) {
    const result = await status(t, { views: { 10: jobs({ 'windows (node 26)': conclusion }) } });
    assert.equal(result.code, 1, result.text);
    assert.ok(result.text.includes(`windows (node 26): ${conclusion}`), result.text);
  }
});

test('E167 AC3: um job faltando sai com 1', async (t) => {
  const result = await status(t, { views: { 10: jobs().slice(1) } });
  assert.equal(result.code, 1, result.text);
  assert.ok(result.text.includes('linux (node 24): faltando'), result.text);
});

test('E167 AC3: execucao que nao terminou em success sai com 1 mesmo com os quatro jobs verdes', async (t) => {
  for (const conclusion of ['failure', 'cancelled']) {
    const result = await status(t, { runs: [ciRun(10, { conclusion })] });
    assert.equal(result.code, 1, result.text);
    assert.ok(result.text.includes(`a execução terminou com ${conclusion}`), result.text);
  }
});

test('E167 AC3: um nome de job exigido que aparece duas vezes sai com 1', async (t) => {
  const result = await status(t, {
    views: { 10: [...jobs(), { name: 'linux (node 24)', status: 'completed', conclusion: 'failure' }] },
  });
  assert.equal(result.code, 1, result.text);
  assert.ok(result.text.includes('linux (node 24): duplicado (2 jobs)'), result.text);
});

test('E167 AC3: execucao nao terminada sai com 3', async (t) => {
  const result = await status(t, { runs: [ciRun(10, { status: 'in_progress', conclusion: '' })] });
  assert.equal(result.code, 3, result.text);
  assert.ok(result.text.includes(`${URL_BASE}/10`));
});

test('E167 AC3: nenhuma execucao para o SHA sai com 1', async (t) => {
  const result = await status(t, { runs: [] });
  assert.equal(result.code, 1, result.text);
  assert.equal(result.calls.length, 1);
});

test('E167 C4: com dois runs vale o de maior databaseId', async (t) => {
  const result = await status(t, {
    runs: [ciRun(10), ciRun(12, { event: 'workflow_dispatch' })],
    views: { 10: jobs(), 12: jobs({ 'linux (node 24)': 'failure' }) },
  });
  assert.equal(result.code, 1, result.text);
  assert.ok(result.text.includes(`${URL_BASE}/12`));
});

test('E167 AC3: um run de pull_request mais novo nao substitui o de push', async (t) => {
  const result = await status(t, {
    runs: [ciRun(15, { event: 'pull_request' }), ciRun(10)],
    views: { 10: jobs(), 15: jobs({ 'linux (node 24)': 'failure' }) },
  });
  assert.equal(result.code, 0, result.text);
  assert.equal(result.calls[1][2], '10');
});

test('E167 AC3: so runs de pull_request saem com 1', async (t) => {
  const result = await status(t, { runs: [ciRun(15, { event: 'pull_request' })], views: { 15: jobs() } });
  assert.equal(result.code, 1, result.text);
  assert.equal(result.calls.length, 1);
});

test('E167 AC3: gh inexistente sai com 2', async (t) => {
  const result = await status(t, {}, { gh: [path.join(tempDir(t), 'no-such-gh')] });
  assert.equal(result.code, 2, result.text);
});

test('E167 AC3: gh com erro sai com 2 e mostra o erro', async (t) => {
  const result = await status(t, { exit: 1 });
  assert.equal(result.code, 2, result.text);
  assert.match(result.text, /Bad credentials/);
});

test('E167 AC3: commit que nao existe sai com 2, sem chamar o gh', async (t) => {
  const result = await status(t, {}, { sha: 'nao-existe' });
  assert.equal(result.code, 2, result.text);
  assert.deepEqual(result.calls, []);
});

test('E167 AC3: argumento comecado por - sai com 2, sem chamar o gh', async (t) => {
  const result = await status(t, {}, { sha: '--all' });
  assert.equal(result.code, 2, result.text);
  assert.deepEqual(result.calls, []);
});

const workflow = () => fs.readFileSync(WORKFLOW, 'utf8').replace(/\r\n/g, '\n');

/** O texto de um job: da linha `  <id>:` ate o proximo job. */
function job(id) {
  const body = workflow().split(/^jobs:\n/m)[1];
  const found = body.split(/^(?=  [\w-]+:\n)/m).find((block) => block.startsWith(`  ${id}:\n`));
  assert.ok(found, `job ${id} ausente`);
  return found;
}

test('E167 AC3: o workflow so le o repositorio, sem segredos nem o gatilho com permissao de escrita', () => {
  assert.match(workflow(), /^permissions:\n  contents: read$/m);
  assert.equal(workflow().match(/permissions:/g).length, 1);
  assert.doesNotMatch(workflow(), /pull_request_target|secrets[.]/);
});

test('E167 AC3: toda action esta fixada num SHA conhecido', () => {
  const uses = workflow().split('\n').filter((line) => /\buses:/.test(line));
  assert.ok(uses.length);
  const pinned = uses.map((line) => /^\s*(?:- )?uses: (\S+@[0-9a-f]{40})(?: # v\d+\.\d+\.\d+)?$/.exec(line)?.[1]);
  for (const [i, action] of pinned.entries()) assert.ok(action, `sem SHA fixo: ${uses[i]}`);
  assert.deepEqual([...new Set(pinned)].sort(), ACTIONS);
});

test('E167 AC3: os nomes dos jobs com a matriz sao os exigidos pelo ci-status', () => {
  const names = ['linux', 'windows'].flatMap((id) => {
    const text = job(id);
    const name = /^    name: (.+)$/m.exec(text)[1];
    assert.equal(name, `${id} (node \${{ matrix.node }})`);
    const versions = [...(/^        node: \[(.+)\]$/m.exec(text)[1]).matchAll(/'(\d+)'/g)].map((found) => found[1]);
    assert.deepEqual(versions, ['24', '26']);
    return versions.map((version) => name.replace('${{ matrix.node }}', version));
  });
  assert.deepEqual(names, REQUIRED_JOBS);
});

test('E167 AC3: o checkout dos dois jobs nao guarda o token e traz o historico', () => {
  for (const id of ['linux', 'windows']) {
    const step = job(id).split(/^(?=      - )/m).find((block) => block.includes('uses: actions/checkout@'));
    assert.ok(step, `${id} sem checkout`);
    assert.match(step, /^          persist-credentials: false$/m, id);
    assert.match(step, /^          fetch-depth: 0$/m, id);
  }
});

test('E167 AC4: o job Linux roda o portao isolado e o Windows a suite inteira', () => {
  assert.match(job('linux'), /^        run: node tools\/gate\/isolated-run\.mjs$/m);
  assert.match(job('windows'), /^        run: node --test "plugins\/\*\*\/\*\.test\.mjs" "\.claude\/hooks\/\*\.test\.mjs" "tools\/\*\*\/\*\.test\.mjs"$/m);
});
