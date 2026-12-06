// E74: pre-merge do modo Agent. Repositorio temporario com evidencia gravada pelo proprio capture.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findDataBlocks, readDataBlock } from '../lib/data-block.mjs';
import { commandDigest } from '../lib/plan-digest.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..');
const SCRIPT = path.join(HERE, 'pre-merge.mjs');
const CAPTURE = path.join(HERE, 'capture.mjs');
const PLAN_TOOL = path.join(HERE, 'plan-tool.mjs');
const ROADMAP_CLI = path.join(HERE, '..', 'skills', 'roadmap-tracker', 'scripts', 'roadmap.mjs');
const VALID_ROADMAP = path.join(HERE, '..', 'skills', 'roadmap-tracker', 'scripts', 'fixtures', 'valid');
const RELEASE_JS = path.join(HERE, '..', 'skills', 'roadmap-release', 'workflow', 'roadmap-release.js');
const GATES = path.join(ROOT, 'docs', 'plans', 'pos-2-8-0-pre-merge-gates.json');
const RESERVE = path.join(ROOT, 'docs', 'plans', 'pos-2-8-0-pre-merge-gates-reserva.json');
const STRATEGY = path.join(ROOT, 'docs', 'plans', '2026-11-30-roadmap-pos-2-8-0.md');

const ENV = { ...process.env };
for (const key of ['NODE_TEST_CONTEXT', 'GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR']) delete ENV[key];

function node(script, args, cwd) {
  const r = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', env: ENV, cwd });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

function preMerge(...args) {
  const r = node(SCRIPT, args);
  const lines = r.stdout.trim().split('\n');
  assert.equal(lines.length, 1, `esperava uma linha JSON, veio (exit ${r.code}):\n${r.stdout}\n${r.stderr}`);
  return { code: r.code, out: JSON.parse(lines[0]) };
}

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pre-merge-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  return dir;
}

const git = (cwd, ...args) => execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', env: ENV }).trim();

function write(repo, name, text) {
  const file = path.join(repo, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

function commit(repo, message) {
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '--allow-empty', '-m', message);
  return git(repo, 'rev-parse', 'HEAD');
}

function initRepo(dir) {
  fs.mkdirSync(dir, { recursive: true });
  git(dir, 'init', '-q', '-b', 'alvo');
  git(dir, 'config', 'user.name', 'pre-merge');
  git(dir, 'config', 'user.email', 'pre-merge@example.invalid');
  git(dir, 'config', 'core.autocrlf', 'false');
  return dir;
}

// Reescreve o bloco de dados de uma fixture.
function withData(source, change) {
  const text = fs.readFileSync(source, 'utf8').replace(/\r\n?/g, '\n');
  const [block] = findDataBlocks(text);
  const data = readDataBlock(text).data;
  change(data);
  return `${text.slice(0, block.start)}\`\`\`json data\n${JSON.stringify(data, null, 2)}\n\`\`\`\n${text.slice(block.end)}`;
}

const SYNTH_GATES = [
  { name: 'T1', cmd: 'sh runner.sh' },
  { name: 'L1', cmd: 'echo lint ok' },
];

const RUNNER = "printf 'ok 1 - kept\\n# tests 1\\n# suites 0\\n# pass 1\\n# fail 0\\n'\n";

const BASE_TEST = [
  "import test from 'node:test';",
  "import assert from 'node:assert/strict';",
  "test('old behaviour', () => {",
  '  assert.equal(1, 1);',
  '});',
  '',
].join('\n');

const KEPT_TEST = [
  "import test from 'node:test';",
  "import assert from 'node:assert/strict';",
  "test('kept behaviour', () => {",
  '  assert.equal(1, 1);',
  '  assert.equal(2, 2);',
  '});',
  '',
].join('\n');

/**
 * Branch pronta para o pre-merge: alvo com dois testes, branch com um commit e os documentos fora do
 * repositorio. `testFirst` lista as tarefas test-first; `removed` vira removedTests da spec.
 */
function fixture(t, { testFirst = [1], removed = null, branch = () => {} } = {}) {
  const dir = tempDir(t);
  const repo = initRepo(path.join(dir, 'repo'));
  write(repo, 'runner.sh', RUNNER);
  write(repo, 'tests/old.test.mjs', BASE_TEST);
  write(repo, 'tests/kept.test.mjs', KEPT_TEST);
  commit(repo, 'base');
  git(repo, 'checkout', '-q', '-b', 'entrega');
  write(repo, 'src/feature.mjs', 'export const feature = 1;\n');
  branch(repo);
  commit(repo, 'entrega');

  const spec = path.join(dir, 'spec.md');
  const plan = path.join(dir, 'plan.md');
  fs.writeFileSync(spec, withData(path.join(HERE, 'fixtures', 'spec-tool', 'spec.md'), (d) => {
    if (removed) d.removedTests = removed;
  }));
  fs.writeFileSync(plan, withData(path.join(HERE, 'fixtures', 'plan-tool', 'plan.md'), (d) => {
    d.spec = 'spec.md';
    for (const task of d.tasks) task.testFirst = testFirst.includes(task.n) ? true : { exempt: 'fora deste teste' };
  }));
  const gates = path.join(dir, 'gates.json');
  fs.writeFileSync(gates, JSON.stringify(SYNTH_GATES));

  const f = { dir, repo, spec, plan, gates, releaseJs: RELEASE_JS, base: 'alvo' };
  f.tree = () => git(repo, 'rev-parse', 'HEAD^{tree}');
  f.pair = (n) => {
    const flag = path.join(repo, '.git', `green-${n}`);
    const args = ['run', '--task', `E1-T${n}`, '--cwd', repo, '--bash', `test -f .git/green-${n}`];
    assert.equal(node(CAPTURE, [...args, '--nonce', `E1:T${n}:red`]).code, 1);
    fs.writeFileSync(flag, '');
    assert.equal(node(CAPTURE, [...args, '--nonce', `E1:T${n}:green`]).code, 0);
  };
  f.gate = (name, cmd = SYNTH_GATES.find((g) => g.name === name).cmd) => node(CAPTURE, [
    'run', '--nonce', `E1:${f.tree()}`, '--task', `E1-gate-${name}`, '--cwd', repo, '--tests', '--brief', '--bash', cmd,
  ]);
  f.check = () => preMerge('check', '--repo', repo, '--base', f.base, '--card', 'E1', '--gates', gates,
    '--spec', spec, '--plan', plan, '--release-js', f.releaseJs);
  f.evidence = () => {
    for (const n of testFirst) f.pair(n);
    for (const g of SYNTH_GATES) assert.equal(f.gate(g.name).code, 0);
  };
  return f;
}

const pieces = (result) => [...new Set(result.out.missing.map((m) => m.piece))];

function failsOnly(result, piece) {
  assert.equal(result.code, 1, JSON.stringify(result.out));
  assert.equal(result.out.ok, false);
  assert.deepEqual(pieces(result), [piece], JSON.stringify(result.out.missing));
}

test('check passa com as quatro pecas presentes, lendo o literal do roadmap-release.js real', (t) => {
  const f = fixture(t);
  f.evidence();
  const r = f.check();
  assert.equal(r.code, 0, JSON.stringify(r.out));
  assert.equal(r.out.tool, 'pre-merge');
  assert.equal(r.out.command, 'check');
  assert.deepEqual(r.out.missing, []);
  assert.equal(r.out.tree, f.tree());
  assert.deepEqual(r.out.review.map((p) => path.basename(p)), ['E1-premerge.diff']);
  assert.match(fs.readFileSync(r.out.review[0], 'utf8'), /src\/feature\.mjs/);
  assert.deepEqual(r.out.integrity.deletedTests, []);
  assert.equal(r.out.integrity.removedAsserts, 0);
});

test('check falha com mudanca nao commitada e grava o diff do worktree para o revisor', (t) => {
  const f = fixture(t);
  f.evidence();
  write(f.repo, 'src/feature.mjs', 'export const feature = 2;\n');
  const r = f.check();
  failsOnly(r, 'gate');
  assert.match(r.out.missing[0].detail, /não commitada/);
  assert.deepEqual(r.out.review.map((p) => path.basename(p)), ['E1-premerge.diff', 'E1-worktree.diff']);
  assert.match(fs.readFileSync(r.out.review[1], 'utf8'), /\+export const feature = 2;/);
});

test('check falha com arquivo novo nao rastreado, que o gate mediria fora da arvore de HEAD', (t) => {
  const f = fixture(t);
  f.evidence();
  write(f.repo, 'tests/new.test.mjs', KEPT_TEST);
  const r = f.check();
  failsOnly(r, 'gate');
  assert.match(r.out.missing[0].detail, /não commitada/);
});

test('check falha com teste pulado acrescentado na entrega', (t) => {
  const f = fixture(t, { branch: (repo) => write(repo, 'tests/kept.test.mjs', KEPT_TEST + "test.skip('depois', () => {});\n") });
  f.evidence();
  const r = f.check();
  failsOnly(r, 'integrity');
  assert.equal(r.out.integrity.skipsAdded, 1);
  assert.match(r.out.missing[0].detail, /pulados/);
});

test('check falha sem o par vermelho e verde de uma tarefa test-first', (t) => {
  const f = fixture(t, { testFirst: [1, 2] });
  f.pair(1);
  for (const g of SYNTH_GATES) f.gate(g.name);
  const r = f.check();
  failsOnly(r, 'pair');
  assert.equal(r.out.missing.length, 1);
  assert.match(r.out.missing[0].detail, /E1-T2/);
});

test('check falha sem o pacote de revisao (alvo que nao e ancestral)', (t) => {
  const f = fixture(t);
  f.evidence();
  git(f.repo, 'checkout', '-q', 'alvo');
  write(f.repo, 'other.txt', 'avancou\n');
  commit(f.repo, 'alvo avancou');
  git(f.repo, 'checkout', '-q', 'entrega');
  const r = f.check();
  failsOnly(r, 'review');
  assert.match(r.out.missing[0].detail, /ancestral/);
});

test('check falha com assercao removida sem declaracao', (t) => {
  const f = fixture(t, { branch: (repo) => write(repo, 'tests/kept.test.mjs', KEPT_TEST.replace('  assert.equal(2, 2);\n', '')) });
  f.evidence();
  const r = f.check();
  failsOnly(r, 'integrity');
  assert.equal(r.out.integrity.removedAsserts, 1);
});

test('check falha com arquivo de teste apagado sem declaracao', (t) => {
  const f = fixture(t, { branch: (repo) => fs.rmSync(path.join(repo, 'tests/old.test.mjs')) });
  f.evidence();
  const r = f.check();
  failsOnly(r, 'integrity');
  assert.deepEqual(r.out.integrity.deletedTests, ['tests/old.test.mjs']);
});

test('check passa com a remocao declarada em removedTests e confirmada pelo test-extract', (t) => {
  const f = fixture(t, {
    branch: (repo) => fs.rmSync(path.join(repo, 'tests/old.test.mjs')),
    removed: [{ file: 'tests/old.test.mjs', name: 'old behaviour', why: 'comportamento retirado' }],
  });
  f.evidence();
  const r = f.check();
  assert.equal(r.code, 0, JSON.stringify(r.out));
  assert.equal(r.out.integrity.verified, 1);
});

test('check falha quando a remocao declarada nao e confirmada', (t) => {
  const f = fixture(t, {
    branch: (repo) => fs.rmSync(path.join(repo, 'tests/old.test.mjs')),
    removed: [{ file: 'tests/old.test.mjs', name: 'nome que nao existe', why: 'engano' }],
  });
  f.evidence();
  failsOnly(f.check(), 'integrity');
});

test('check falha sem gate e com gate vermelho', (t) => {
  const f = fixture(t);
  f.pair(1);
  f.gate('T1');
  let r = f.check();
  failsOnly(r, 'gate');
  assert.deepEqual(r.out.missing.map((m) => m.gate), ['L1']);

  fs.writeFileSync(f.gates, JSON.stringify([...SYNTH_GATES, { name: 'R1', cmd: 'exit 3' }]));
  f.gate('L1');
  assert.equal(f.gate('R1', 'exit 3').code, 3);
  r = f.check();
  failsOnly(r, 'gate');
  assert.deepEqual(r.out.missing.map((m) => m.gate), ['R1']);
  assert.match(r.out.missing[0].detail, /exit 3/);
});

test('check recusa gate de outra arvore (C3) e gate de outro comando', (t) => {
  const f = fixture(t);
  f.evidence();
  write(f.repo, 'src/sync.mjs', 'export const sync = 1;\n');
  commit(f.repo, 'sync depois dos gates');
  let r = f.check();
  failsOnly(r, 'gate');
  assert.deepEqual(r.out.missing.map((m) => m.gate), ['T1', 'L1']);

  f.gate('T1');
  f.gate('L1', 'echo outro comando');
  r = f.check();
  failsOnly(r, 'gate');
  assert.deepEqual(r.out.missing.map((m) => m.gate), ['L1']);
  assert.match(r.out.missing[0].detail, /comando/);
});

test('check diz que a test-integrity nao foi medida sem o literal no --release-js (C4)', (t) => {
  const f = fixture(t);
  f.evidence();
  f.releaseJs = path.join(f.dir, 'sem-literal.js');
  fs.writeFileSync(f.releaseJs, 'const OUTRA = 1\n');
  const r = f.check();
  failsOnly(r, 'integrity');
  assert.match(r.out.missing[0].detail, /não foi medida/);
  assert.equal(r.out.integrity, null);
});

test('check de plano sem tarefa test-first nao exige par (C5)', (t) => {
  const f = fixture(t, { testFirst: [] });
  f.evidence();
  const r = f.check();
  assert.equal(r.code, 0, JSON.stringify(r.out));
  assert.deepEqual(r.out.pairs, []);
});

test('check junta tudo que falta numa so lista', (t) => {
  const f = fixture(t, { branch: (repo) => fs.rmSync(path.join(repo, 'tests/old.test.mjs')) });
  fs.writeFileSync(f.plan, 'sem bloco de dados\n');
  const r = f.check();
  assert.equal(r.code, 1);
  assert.deepEqual(pieces(r).sort(), ['gate', 'integrity', 'pair']);
});

test('contrato com o plan-tool: campos lidos do emit e o nome <E>-T<n> na linha do par', (t) => {
  const f = fixture(t);
  const emitted = JSON.parse(node(PLAN_TOOL, ['emit', f.plan, '--spec', f.spec]).stdout);
  const task = emitted.plan.tasks[0];
  assert.deepEqual([task.n, task.testFirst, task.noCommit], [1, true, false]);
  assert.equal(emitted.plan.removedTests, undefined);
  f.evidence();
  const r = f.check();
  assert.deepEqual(r.out.pairs, [{ task: 'E1-T1', pair: true }]);
});

// Repositorio com a lista do G8, para o diff que escolhe os gates.
function gatesRepo(t) {
  const repo = initRepo(path.join(tempDir(t), 'repo'));
  write(repo, 'docs/nota.md', 'linha um\nlinha dois\nlinha tres\n');
  write(repo, 'README.md', 'base\n');
  commit(repo, 'base');
  git(repo, 'checkout', '-q', '-b', 'entrega');
  return repo;
}

function chosen(repo, file) {
  const r = preMerge('gates', '--repo', repo, '--base', 'alvo', '--card', 'E74', '--gates', file);
  assert.equal(r.code, 0, JSON.stringify(r.out));
  return { ...r.out, names: r.out.gates.map((g) => g.name) };
}

test('gates: diff vazio devolve so os gates sem paths, com arvore e nonce (C1)', (t) => {
  const repo = gatesRepo(t);
  const main = chosen(repo, GATES);
  assert.deepEqual(main.names, ['G2', 'G4', 'G6', 'G10']);
  assert.deepEqual(main.changed, []);
  assert.equal(main.tree, git(repo, 'rev-parse', 'HEAD^{tree}'));
  assert.equal(main.nonce, `E74:${main.tree}`);
  assert.ok(main.gates.every((g) => g.cmd && g.why));
  assert.deepEqual(chosen(repo, RESERVE).names, ['G2', 'G4', 'G6', 'G7']);
});

test('gates: o arquivo principal soma G3 e G5 pelo caminho', (t) => {
  const repo = gatesRepo(t);
  write(repo, 'plugins/marketplace-tools/x.md', 'x\n');
  commit(repo, 'marketplace');
  assert.deepEqual(chosen(repo, GATES).names, ['G2', 'G3', 'G4', 'G6', 'G10']);
  write(repo, 'plugins/productivity-tools/lib/x.mjs', 'x\n');
  commit(repo, 'lib');
  assert.deepEqual(chosen(repo, GATES).names, ['G2', 'G3', 'G4', 'G5', 'G6', 'G10']);
});

test('gates: sem Docker, G7 sozinho, troca para G8 e G9 somado', (t) => {
  const repo = gatesRepo(t);
  write(repo, 'plugins/sql-server-tools/x.md', 'x\n');
  commit(repo, 'fora da lista');
  assert.deepEqual(chosen(repo, RESERVE).names, ['G2', 'G4', 'G6', 'G7']);
  write(repo, 'tools/measure/x.mjs', 'x\n');
  commit(repo, 'measure');
  assert.deepEqual(chosen(repo, RESERVE).names, ['G2', 'G4', 'G6', 'G7', 'G9']);
  write(repo, 'plugins/productivity-tools/scripts/x.mjs', 'x\n');
  commit(repo, 'lista do G8');
  assert.deepEqual(chosen(repo, RESERVE).names, ['G2', 'G4', 'G6', 'G8', 'G9']);
});

test('gates: cada caminho da linha do G8 troca o G7', (t) => {
  const paths = [
    'plugins/productivity-tools/lib/a.mjs',
    'plugins/productivity-tools/agents/a.md',
    'plugins/productivity-tools/skills/roadmap-release/workflow/a.js',
    'plugins/productivity-tools/skills/plan-coordinator/scripts/a.mjs',
    'plugins/productivity-tools/skills/roadmap-tracker/scripts/a.mjs',
    'docs/plans/nota-agy.md',
  ];
  const repo = gatesRepo(t);
  for (const file of paths) {
    write(repo, file, 'x\n');
    assert.ok(!chosen(repo, RESERVE).names.includes('G8'), 'arquivo nao rastreado nao entra');
    git(repo, 'add', '-A');
    const r = chosen(repo, RESERVE);
    assert.ok(r.names.includes('G8') && !r.names.includes('G7'), `${file}: ${r.names}`);
    git(repo, 'rm', '-q', '-f', file);
  }
});

test('gates: arquivo renomeado para dentro da lista conta pelo caminho novo (C2)', (t) => {
  const repo = gatesRepo(t);
  fs.mkdirSync(path.join(repo, 'plugins/productivity-tools/lib'), { recursive: true });
  git(repo, 'mv', 'docs/nota.md', 'plugins/productivity-tools/lib/nota.md');
  commit(repo, 'renomeia');
  const r = chosen(repo, RESERVE);
  assert.ok(r.changed.includes('plugins/productivity-tools/lib/nota.md'));
  assert.deepEqual(r.names, ['G2', 'G4', 'G5', 'G6', 'G8']);
});

test('gates: mudanca nao commitada entra no diff, sem repetir caminho', (t) => {
  const repo = gatesRepo(t);
  write(repo, 'README.md', 'commitada\n');
  commit(repo, 'readme');
  write(repo, 'README.md', 'de novo\n');
  write(repo, 'docs/nota.md', 'outra\n');
  assert.deepEqual(chosen(repo, GATES).changed, ['README.md', 'docs/nota.md']);
});

test('os comandos dos dois arquivos de gates sao os da tabela da estrategia', () => {
  const table = new Map();
  for (const line of fs.readFileSync(STRATEGY, 'utf8').split(/\r?\n/)) {
    const m = /^\| (G\d+) \| `([^`]+)` \|/.exec(line);
    if (m) table.set(m[1], m[2]);
  }
  for (const file of [GATES, RESERVE]) {
    for (const g of JSON.parse(fs.readFileSync(file, 'utf8'))) assert.equal(g.cmd, table.get(g.name), g.name);
  }
  assert.equal(commandDigest({ bash: table.get('G10') }).length, 8);
});

test('reuse: arvore igual reusa e arvore diferente manda medir', (t) => {
  const repo = gatesRepo(t);
  write(repo, 'feature.txt', 'feature\n');
  const validated = commit(repo, 'feature');
  git(repo, 'checkout', '-q', 'alvo');
  git(repo, 'merge', '-q', '--no-ff', '-m', 'merge: E1', 'entrega');
  const merge = git(repo, 'rev-parse', 'HEAD');
  let r = preMerge('reuse', '--repo', repo, '--merge', merge, '--validated', validated);
  assert.equal(r.code, 0);
  assert.deepEqual(r.out, {
    tool: 'pre-merge', command: 'reuse', reuse: true,
    mergeTree: git(repo, 'rev-parse', `${merge}^{tree}`), validatedTree: git(repo, 'rev-parse', `${validated}^{tree}`),
  });

  write(repo, 'merge-fix.txt', 'conserto\n');
  const fixed = commit(repo, 'merge-fix');
  r = preMerge('reuse', '--repo', repo, '--merge', fixed, '--validated', validated);
  assert.equal(r.code, 1);
  assert.equal(r.out.reuse, false);
  assert.notEqual(r.out.mergeTree, r.out.validatedTree);
});

// E99 (DEC-047): com --record-dir so <dir>reviews.md e <dir>run.json ficam fora da comparacao.
const CARD_DIR = 'docs/plans/x-E1/';
const REVIEWS = `${CARD_DIR}reviews.md`;
const RUN_JSON = `${CARD_DIR}run.json`;

// Um commit "medido" com os arquivos do card; o caso escreve o que o commit de merge muda.
function recordRepo(t) {
  const repo = gatesRepo(t);
  write(repo, `${CARD_DIR}spec.md`, 'spec\n');
  write(repo, `${CARD_DIR}notes.md`, 'notas\n');
  return repo;
}

const reuseWith = (repo, merge, validated, dir = CARD_DIR) => preMerge('reuse', '--repo', repo, '--merge', merge, '--validated', validated, '--record-dir', dir);

test('reuse --record-dir: reusa quando so reviews.md e run.json diferem, e ignored lista os dois', (t) => {
  const repo = recordRepo(t);
  const validated = commit(repo, 'medido');
  write(repo, REVIEWS, 'log\n');
  write(repo, RUN_JSON, '{}\n');
  const merge = commit(repo, 'registro');
  const trees = { mergeTree: git(repo, 'rev-parse', `${merge}^{tree}`), validatedTree: git(repo, 'rev-parse', `${validated}^{tree}`) };
  assert.notEqual(trees.mergeTree, trees.validatedTree);
  const r = reuseWith(repo, 'HEAD', validated.slice(0, 12));
  assert.equal(r.code, 0, JSON.stringify(r.out));
  assert.deepEqual(r.out, { tool: 'pre-merge', command: 'reuse', reuse: true, merge, validated, ...trees, ignored: [REVIEWS, RUN_JSON] });

  // so um dos dois muda: so ele aparece em ignored
  write(repo, REVIEWS, 'log 2\n');
  const next = commit(repo, 'mais log');
  assert.deepEqual(reuseWith(repo, next, merge).out.ignored, [REVIEWS]);
  // arvore igual: nada ignorado
  const same = reuseWith(repo, next, next);
  assert.equal(same.code, 0);
  assert.deepEqual(same.out.ignored, []);
  // sem a opcao a mesma dupla manda medir, com a saida de sempre
  const strict = preMerge('reuse', '--repo', repo, '--merge', next, '--validated', validated);
  assert.equal(strict.code, 1);
  assert.deepEqual(Object.keys(strict.out), ['tool', 'command', 'reuse', 'mergeTree', 'validatedTree']);
});

test('reuse --record-dir: qualquer outra diferenca manda medir (C2)', (t) => {
  const cases = {
    'spec.md do mesmo diretorio': (repo) => write(repo, `${CARD_DIR}spec.md`, 'outra\n'),
    'arquivo fora do diretorio': (repo) => write(repo, 'src/a.js', 'x\n'),
    'reviews.md de outro card': (repo) => write(repo, 'docs/plans/x-E10/reviews.md', 'x\n'),
    'reviews.md num subdiretorio do card': (repo) => write(repo, `${CARD_DIR}sub/reviews.md`, 'x\n'),
    'reviews.md vira diretorio': (repo) => write(repo, `${REVIEWS}/dentro.md`, 'x\n'),
    'rename para dentro de reviews.md': (repo) => git(repo, 'mv', `${CARD_DIR}notes.md`, REVIEWS),
    'rename para dentro de run.json': (repo) => git(repo, 'mv', `${CARD_DIR}notes.md`, RUN_JSON),
  };
  for (const [name, change] of Object.entries(cases)) {
    const repo = recordRepo(t);
    const validated = commit(repo, 'medido');
    change(repo);
    const merge = commit(repo, name);
    const r = reuseWith(repo, merge, validated);
    assert.equal(r.code, 1, `${name}: ${JSON.stringify(r.out)}`);
    assert.equal(r.out.reuse, false, name);
    assert.equal(r.out.merge, merge, name);
    assert.equal(r.out.validated, validated, name);
  }
  for (const from of [REVIEWS, RUN_JSON]) {
    const repo = recordRepo(t);
    write(repo, from, 'registro\n');
    const validated = commit(repo, 'medido');
    git(repo, 'mv', from, `${CARD_DIR}guardado.md`);
    const merge = commit(repo, 'sai do registro');
    assert.equal(reuseWith(repo, merge, validated).code, 1, `rename para fora de ${from}`);
  }
});

test('reuse --record-dir: reviews.md e run.json so valem como blob 100644, nos dois commits (C2)', (t) => {
  for (const file of [REVIEWS, RUN_JSON]) {
    for (const mode of ['100644', '120000', '100755', '160000']) {
      for (const side of ['validated', 'merge', 'os dois']) {
        const repo = recordRepo(t);
        write(repo, file, 'registro\n');
        const base = commit(repo, 'base');
        const object = mode === '160000' ? base : git(repo, 'rev-parse', `HEAD:${file}`);
        const put = (m, message) => {
          git(repo, 'update-index', '--add', '--cacheinfo', `${m},${m === '160000' ? base : git(repo, 'rev-parse', `${base}:${file}`)},${file}`);
          git(repo, 'commit', '-q', '--allow-empty', '-m', message);
          git(repo, 'reset', '-q', '--hard');
          return git(repo, 'rev-parse', 'HEAD');
        };
        const validated = put(side === 'merge' ? '100644' : mode, 'medido');
        const merge = put(side === 'validated' ? '100644' : mode, 'merge');
        const at = `${file} ${mode} em ${side}`;
        const asked = side === 'merge' ? merge : validated;
        assert.equal(git(repo, 'ls-tree', asked, '--', file).split(/\s+/).slice(0, 3).join(' '), `${mode} ${mode === '160000' ? 'commit' : 'blob'} ${object}`, at);
        assert.equal(git(repo, 'status', '--porcelain'), '', at);
        const r = reuseWith(repo, merge, validated);
        assert.equal(r.code, mode === '100644' ? 0 : 1, `${at}: ${JSON.stringify(r.out)}`);
        assert.equal(r.out.reuse, mode === '100644', at);
      }
    }
  }
});

test('reuse --record-dir: caminhos que so diferem em bytes fora do UTF-8 nao se confundem', (t) => {
  const repo = recordRepo(t);
  const base = commit(repo, 'base');
  const blob = git(repo, 'rev-parse', `${base}:${CARD_DIR}spec.md`);
  // So no indice, com skip-worktree: o nome nao precisa existir no disco.
  const named = (byte, drop) => {
    const name = (b) => Buffer.concat([Buffer.from('bin-'), Buffer.from([b])]);
    const lines = [Buffer.from(`100644 ${blob}\t`), name(byte), Buffer.from('\0')];
    if (drop) lines.unshift(Buffer.from(`0 ${'0'.repeat(40)}\t`), name(drop), Buffer.from('\0'));
    execFileSync('git', ['-C', repo, 'update-index', '-z', '--index-info'], { input: Buffer.concat(lines), env: ENV });
    execFileSync('git', ['-C', repo, 'update-index', '--skip-worktree', '-z', '--stdin'], { input: Buffer.concat([name(byte), Buffer.from('\0')]), env: ENV });
    git(repo, 'commit', '-q', '-m', `nome ${byte}`);
    return git(repo, 'rev-parse', 'HEAD');
  };
  const validated = named(0xff);
  const merge = named(0xfe, 0xff);
  assert.equal(git(repo, 'status', '--porcelain'), '');
  assert.equal(reuseWith(repo, merge, merge).code, 0);
  const r = reuseWith(repo, merge, validated);
  assert.equal(r.code, 1, JSON.stringify(r.out));
});

test('reuse --record-dir: HEAD fora do merge ou worktree suja manda medir (R10)', (t) => {
  const repo = recordRepo(t);
  const validated = commit(repo, 'medido');
  write(repo, REVIEWS, 'log\n');
  const merge = commit(repo, 'registro');
  assert.equal(reuseWith(repo, merge, validated).code, 0);
  const measure = (why) => {
    const r = reuseWith(repo, merge, validated);
    assert.equal(r.code, 1, `${why}: ${JSON.stringify(r.out)}`);
    assert.equal(r.out.reuse, false, why);
  };
  write(repo, 'solto.txt', 'x\n');
  measure('arquivo nao rastreado');
  git(repo, 'config', 'status.showUntrackedFiles', 'no');
  measure('arquivo nao rastreado escondido pela configuracao');
  git(repo, 'config', '--unset', 'status.showUntrackedFiles');
  fs.rmSync(path.join(repo, 'solto.txt'));
  write(repo, REVIEWS, 'sem commit\n');
  measure('mudanca nao commitada no registro');
  git(repo, 'checkout', '-q', '--', REVIEWS);
  commit(repo, 'HEAD anda');
  measure('HEAD alem do merge');
  git(repo, 'checkout', '-q', '--detach', validated);
  measure('HEAD antes do merge');
});

test('reuse --record-dir: diretorio fora de docs/plans/<segmento>/ sai com 2', (t) => {
  const repo = recordRepo(t);
  const head = commit(repo, 'medido');
  const bad = [
    `/${CARD_DIR}`, `${repo}/${CARD_DIR}`, 'docs/plans/', 'docs/x-E1/', 'plugins/x/', `${CARD_DIR}sub/`, 'docs/plans/x-E1',
    'docs\\plans\\x-E1\\', 'docs/plans/x\\E1/', 'docs/plans/./', 'docs/plans/../', 'docs/plans//', `./${CARD_DIR}`, 'docs/plans/x-E1//', '',
  ];
  for (const dir of bad) {
    const r = reuseWith(repo, head, head, dir);
    assert.equal(r.code, 2, `${JSON.stringify(dir)}: ${JSON.stringify(r.out)}`);
    assert.equal(r.out.tool, 'pre-merge');
    assert.ok(r.out.error);
    assert.equal(r.out.reuse, undefined);
  }
  assert.equal(reuseWith(repo, 'nao-existe', head).code, 2);
  assert.equal(preMerge('gates', '--repo', repo, '--base', 'alvo', '--card', 'E1', '--gates', GATES, '--record-dir', CARD_DIR).code, 2, 'a opcao e so do reuse');
});

test('uso errado sai com 2', (t) => {
  const f = fixture(t);
  const bad = (...args) => {
    const r = preMerge(...args);
    assert.equal(r.code, 2, `${args.join(' ')}: ${JSON.stringify(r.out)}`);
    assert.equal(r.out.tool, 'pre-merge');
    assert.ok(r.out.error);
  };
  const ok = ['gates', '--repo', f.repo, '--base', 'alvo', '--card', 'E1', '--gates', f.gates];
  const swap = (flag, value) => ok.map((a, i) => (ok[i - 1] === flag ? value : a));
  bad('outro');
  bad(...ok.slice(0, -2));
  bad(...ok, '--extra', 'x');
  bad(...swap('--base', 'nao-existe'));
  bad(...swap('--card', 'E1/..'));
  bad(...swap('--gates', path.join(f.dir, 'ausente.json')));
  for (const list of ['{', '{}', '[{"name":"a b","cmd":"x"}]', '[{"name":"A","cmd":""}]', '[{"name":"A","cmd":"x","paths":["("]}]', '[{"name":"A","cmd":"x"},{"name":"A","cmd":"y"}]']) {
    fs.writeFileSync(f.gates, list);
    bad(...ok);
  }
  bad('reuse', '--repo', f.repo, '--merge', 'HEAD', '--validated', 'nao-existe');
  bad('check', '--repo', f.repo, '--base', 'alvo', '--card', 'E1', '--gates', f.gates);
});

test('P1.4: pre-merge --help --json returns schema and exits 0', () => {
  const r = preMerge('--help', '--json');
  assert.equal(r.code, 0);
  assert.equal(r.out.tool, 'pre-merge');
  assert.deepEqual(r.out.commands.map((c) => c.name), ['gates', 'check', 'reuse', 'verify-and-integrate']);
});

test('P2.2: verify-and-integrate validates flags strictly, executes real merge + tracker update on --dry-run false, and rolls back on reuse failure', (t) => {
  const f = fixture(t);
  const intDir = tempDir(t);
  const intRepo = path.join(intDir, 'integrate');
  execFileSync('git', ['clone', '-q', '--branch', 'alvo', f.repo, intRepo], { env: ENV });
  git(intRepo, 'config', 'user.name', 'pre-merge');
  git(intRepo, 'config', 'user.email', 'pre-merge@example.invalid');
  git(intRepo, 'config', 'core.autocrlf', 'false');

  // Strict --dry-run validation -> exit 2
  const badDry = preMerge('verify-and-integrate', '--repo', f.repo, '--base', f.base, '--card', 'E1', '--gates', f.gates,
    '--spec', f.spec, '--plan', f.plan, '--release-js', f.releaseJs, '--dry-run', 'maybe');
  assert.equal(badDry.code, 2);
  assert.match(badDry.out.error, /--dry-run/);

  // --dry-run false without --integrate-repo -> exit 2
  const noInt = preMerge('verify-and-integrate', '--repo', f.repo, '--base', f.base, '--card', 'E1', '--gates', f.gates,
    '--spec', f.spec, '--plan', f.plan, '--release-js', f.releaseJs, '--dry-run', 'false');
  assert.equal(noInt.code, 2);
  assert.match(noInt.out.error, /--integrate-repo/);

  // Incomplete check fails closed before touching integrate-repo
  const headBefore = git(intRepo, 'rev-parse', 'HEAD');
  const failRes = preMerge('verify-and-integrate', '--repo', f.repo, '--base', f.base, '--card', 'E1', '--gates', f.gates,
    '--spec', f.spec, '--plan', f.plan, '--release-js', f.releaseJs, '--integrate-repo', intRepo, '--dry-run', 'false');
  assert.equal(failRes.code, 1);
  assert.equal(failRes.out.ok, false);
  assert.equal(failRes.out.stage, 'check');
  assert.equal(failRes.out.integrated, false);
  assert.equal(git(intRepo, 'rev-parse', 'HEAD'), headBefore, 'zero mutations on failed check');

  f.evidence();
  // --dry-run true never mutates integrate-repo and returns integrated: false
  const dryRes = preMerge('verify-and-integrate', '--repo', f.repo, '--base', f.base, '--card', 'E1', '--gates', f.gates,
    '--spec', f.spec, '--plan', f.plan, '--release-js', f.releaseJs, '--integrate-repo', intRepo, '--dry-run', 'true');
  assert.equal(dryRes.code, 0, JSON.stringify(dryRes.out));
  assert.equal(dryRes.out.ok, true);
  assert.equal(dryRes.out.stage, 'verified');
  assert.equal(dryRes.out.integrated, false);
  assert.equal(git(intRepo, 'rev-parse', 'HEAD'), headBefore);

  // Add a real roadmap inside integrate-repo matching integrationBranch: 'alvo'
  const rmDir = path.join(intRepo, 'docs', 'plans', 'roadmap-sample');
  fs.cpSync(VALID_ROADMAP, rmDir, { recursive: true });
  const rmCfg = JSON.parse(fs.readFileSync(path.join(rmDir, 'roadmap.config.json'), 'utf8'));
  rmCfg.integrationBranch = 'alvo';
  rmCfg.releaseBranch = 'alvo';
  fs.writeFileSync(path.join(rmDir, 'roadmap.config.json'), JSON.stringify(rmCfg, null, 2));
  commit(intRepo, 'add roadmap');
  const targetBeforeRm = git(intRepo, 'rev-parse', 'HEAD');

  // Rebase/align f.repo's entrega on top of targetBeforeRm? No, test divergent integrateRepo FIRST so reuse === false triggers rollback!
  const divRes = preMerge('verify-and-integrate', '--repo', f.repo, '--base', f.base, '--card', 'E1', '--gates', f.gates,
    '--spec', f.spec, '--plan', f.plan, '--release-js', f.releaseJs, '--integrate-repo', intRepo, '--dry-run', 'false');
  assert.equal(divRes.code, 1, JSON.stringify(divRes.out));
  assert.equal(divRes.out.ok, false);
  assert.equal(divRes.out.stage, 'reuse');
  assert.equal(divRes.out.reuse.reuse, false);
  assert.equal(divRes.out.integrated, false);
  assert.equal(git(intRepo, 'rev-parse', 'HEAD'), targetBeforeRm, 'integrate-repo HEAD rolled back on reuse failure');

  // Now test real live integration where intRepo has the exact base commit of f.repo + roadmap added BEFORE branching entrega.
  const f2 = fixture(t, {
    branch: () => {},
  });
  // Put roadmap on base ('alvo') of f2.repo BEFORE creating entrega so trees match after merge!
  git(f2.repo, 'checkout', '-q', 'alvo');
  const rm2 = path.join(f2.repo, 'docs', 'plans', 'roadmap-sample');
  fs.cpSync(VALID_ROADMAP, rm2, { recursive: true });
  const rmCfg2 = JSON.parse(fs.readFileSync(path.join(rm2, 'roadmap.config.json'), 'utf8'));
  rmCfg2.integrationBranch = 'alvo';
  rmCfg2.releaseBranch = 'alvo';
  fs.writeFileSync(path.join(rm2, 'roadmap.config.json'), JSON.stringify(rmCfg2, null, 2));
  commit(f2.repo, 'add roadmap on base');
  git(f2.repo, 'checkout', '-q', '-b', 'entrega2', 'alvo');
  write(f2.repo, 'src/feature2.mjs', 'export const feature2 = 2;\n');
  commit(f2.repo, 'entrega2');
  f2.pair(1);
  for (const g of SYNTH_GATES) assert.equal(f2.gate(g.name).code, 0);

  const intDir2 = tempDir(t);
  const intRepo2 = path.join(intDir2, 'integrate2');
  execFileSync('git', ['clone', '-q', '--branch', 'alvo', f2.repo, intRepo2], { env: ENV });
  git(intRepo2, 'config', 'user.name', 'pre-merge');
  git(intRepo2, 'config', 'user.email', 'pre-merge@example.invalid');
  git(intRepo2, 'config', 'core.autocrlf', 'false');

  const liveRes = preMerge('verify-and-integrate', '--repo', f2.repo, '--base', f2.base, '--card', 'E1', '--gates', f2.gates,
    '--spec', f2.spec, '--plan', f2.plan, '--release-js', f2.releaseJs,
    '--integrate-repo', intRepo2, '--roadmap-dir', path.join(intRepo2, 'docs', 'plans', 'roadmap-sample'), '--roadmap-cli', ROADMAP_CLI,
    '--dry-run', 'false');
  assert.equal(liveRes.code, 0, JSON.stringify(liveRes.out));
  assert.equal(liveRes.out.ok, true);
  assert.equal(liveRes.out.stage, 'integrated');
  assert.equal(liveRes.out.integrated, true);
  assert.equal(liveRes.out.reuse.reuse, true);
  assert.match(liveRes.out.mergeCommit, /^[0-9a-f]{40}$/);
  assert.equal(liveRes.out.tracker.word, 'integrated');
  assert.equal(git(intRepo2, 'status', '--porcelain'), '', 'integrate-repo clean after tracker commit');
  const stateMd = fs.readFileSync(path.join(intRepo2, 'docs', 'plans', 'roadmap-sample', 'state.md'), 'utf8');
  assert.match(stateMd, /\|\s*E1\s*\|\s*integrated\s*\|/);
});
