import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { extractTests, allTestNames, stripAnsi } from './test-extract.mjs';
import { MAX_COPY_BYTES, canon, fnv1a, checkRun } from '../lib/plan-digest.mjs';

const SUITE = [
  "const { describe, it } = require('node:test');",
  "const assert = require('node:assert');",
  "describe('grupo', () => {",
  "  for (let i = 0; i < 30; i++) it('ok grupo ' + i, () => {});",
  "  it('FAIL_C', () => { assert.fail('c'); });",
  "  describe('interno', () => {",
  "    for (let i = 0; i < 30; i++) it('ok interno ' + i, () => {});",
  "    it('FAIL_A', () => { assert.fail('a'); });",
  "  });",
  "});",
  "it('FAIL_B', () => { assert.fail('b'); });",
  "",
].join('\n');

function run(reporter, source = SUITE) {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'test-extract-'));
  try {
    fs.mkdirSync(path.join(dir, 'suite'));
    const file = path.join(dir, 'suite', 'big.test.js');
    fs.writeFileSync(file, source);
    const r = spawnSync(process.execPath, ['--test', `--test-reporter=${reporter}`, file], { encoding: 'utf8', env });
    return { text: r.stdout, exit: r.status };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

for (const [reporter, format] of [['tap', 'node-tap'], ['spec', 'node-spec']]) {
  test(`suite real de 63 testes em ${reporter}`, () => {
    const { text, exit } = run(reporter);
    assert.equal(exit, 1);
    assert.deepEqual(extractTests(text, exit), {
      format, exit: 1, total: 63, pass: 60, fail: 3, skipped: 0,
      failedNames: ['FAIL_A', 'FAIL_B', 'FAIL_C'],
    });
  });
}

test('tap: suite nao conta, SKIP/TODO nao sao falha, sem repeticao e ordenado', () => {
  const text = [
    'TAP version 13',
    '# Subtest: s',
    '    not ok 1 - zeta # SKIP motivo',
    '    not ok 2 - alfa # TODO x',
    '    not ok 3 - alfa',
    'not ok 1 - s',
    '  ---',
    "  type: 'suite'",
    '  ...',
    '1..1',
    '# tests 3',
    '# pass 0',
    '# fail 3',
    '# skipped 0',
  ].join('\n');
  const r = extractTests(text, 1);
  assert.equal(r.format, 'node-tap');
  assert.deepEqual(r.failedNames, ['alfa']);
  assert.equal(r.total, 3);
});

test('tap: todo que falha sai 0 com fail 0 e failedNames vazio', () => {
  const text = [
    'TAP version 13',
    'not ok 1 - quebrado # TODO',
    '  ---',
    '  duration_ms: 1',
    '  ...',
    'ok 2 - bom',
    '1..2',
    '# tests 2',
    '# pass 1',
    '# fail 0',
    '# skipped 0',
    '# todo 1',
  ].join('\n');
  const r = extractTests(text, 0);
  assert.equal(r.exit, 0);
  assert.equal(r.fail, 0);
  assert.deepEqual(r.failedNames, []);
});

test('spec: secao failing tests nao duplica e a duracao sai do nome', () => {
  const text = [
    '✖ falha um (1.2ms)',
    '✖ falha dois (0.5ms)',
    'ℹ tests 2',
    'ℹ suites 0',
    'ℹ pass 0',
    'ℹ fail 2',
    'ℹ skipped 0',
    '',
    '✖ failing tests:',
    '',
    '✖ falha um (1.2ms)',
    '  Error: x',
    '✖ falha dois (0.5ms)',
  ].join('\n');
  const r = extractTests(text, 1);
  assert.equal(r.format, 'node-spec');
  assert.deepEqual(r.failedNames, ['falha dois', 'falha um']);
  assert.equal(r.fail, 2);
});

test('C3: texto que nao e node:test', () => {
  assert.deepEqual(extractTests('hello world', 1), {
    format: 'unknown', exit: 1, total: null, pass: null, fail: null, skipped: null, failedNames: [],
  });
});

// E44: resumo do vitest e saida colorida. As linhas SGR reproduzem o que o vitest 4.1.12 imprime.
const VITEST_PASS = [
  ' Test Files  2 passed (2)',
  '      Tests  97 passed (97)',
].join('\n');
const VITEST_PASS_SGR = [
  '\x1b[2m Test Files \x1b[22m \x1b[1m\x1b[32m2 passed\x1b[39m\x1b[22m\x1b[90m (2)\x1b[39m',
  '\x1b[2m      Tests \x1b[22m \x1b[1m\x1b[32m97 passed\x1b[39m\x1b[22m\x1b[90m (97)\x1b[39m',
].join('\n');
const VITEST_MIXED = '      Tests  1 failed | 2 passed | 1 skipped | 1 todo (5)';
const SEP_SGR = '\x1b[2m | \x1b[22m';
const VITEST_MIXED_SGR = '\x1b[2m      Tests \x1b[22m ' + [
  '\x1b[1m\x1b[31m1 failed\x1b[39m\x1b[22m',
  '\x1b[1m\x1b[32m2 passed\x1b[39m\x1b[22m',
  '\x1b[33m1 skipped\x1b[39m',
  '\x1b[90m1 todo\x1b[39m',
].join(SEP_SGR) + '\x1b[90m (5)\x1b[39m';
const VITEST_XFAIL = '      Tests  1 failed | 2 passed | 1 expected fail | 1 skipped | 1 todo (6)';
const VITEST_XFAIL_SGR = '\x1b[2m      Tests \x1b[22m ' + [
  '\x1b[1m\x1b[31m1 failed\x1b[39m\x1b[22m',
  '\x1b[1m\x1b[32m2 passed\x1b[39m\x1b[22m',
  '\x1b[36m1 expected fail\x1b[39m',
  '\x1b[33m1 skipped\x1b[39m',
  '\x1b[90m1 todo\x1b[39m',
].join(SEP_SGR) + '\x1b[90m (6)\x1b[39m';
const SPEC_PLAIN = [
  '▶ grupo',
  '  ✔ passa (0.4ms)',
  '  ✖ falha um (1.2ms)',
  '✖ grupo (2.1ms)',
  '✖ falha dois (0.5ms)',
  'ℹ tests 3',
  'ℹ suites 1',
  'ℹ pass 1',
  'ℹ fail 2',
  'ℹ skipped 0',
  '',
  '✖ failing tests:',
  '',
  '✖ falha um (1.2ms)',
].join('\n');
const SPEC_SGR = [
  '▶ grupo',
  '  \x1b[32m✔ passa \x1b[90m(0.4ms)\x1b[39m\x1b[39m',
  '  \x1b[31m✖ falha um \x1b[90m(1.2ms)\x1b[39m\x1b[39m',
  '\x1b[31m✖ grupo \x1b[90m(2.1ms)\x1b[39m\x1b[39m',
  '\x1b[31m✖ falha dois \x1b[90m(0.5ms)\x1b[39m\x1b[39m',
  '\x1b[34mℹ tests 3\x1b[39m',
  '\x1b[34mℹ suites 1\x1b[39m',
  '\x1b[34mℹ pass 1\x1b[39m',
  '\x1b[34mℹ fail 2\x1b[39m',
  '\x1b[34mℹ skipped 0\x1b[39m',
  '',
  '\x1b[31m✖ failing tests:\x1b[39m',
  '',
  '\x1b[31m✖ falha um \x1b[90m(1.2ms)\x1b[39m\x1b[39m',
].join('\n');

test('E44 stripAnsi: remove SGR e outras sequencias CSI', () => {
  const text = '\x1b[2K\x1b[1G\x1b[1m\x1b[32mverde\x1b[39m\x1b[22m um\r\n\x1b[?25l\x1b[38;5;196mdois\x1b[0m\n\x1b[3Atres [4] x';
  assert.equal(stripAnsi(text), 'verde um\r\ndois\ntres [4] x');
});

test('E44 AC1: resumo do vitest 4 sem cor informa total 97', () => {
  assert.deepEqual(extractTests(VITEST_PASS, 0), {
    format: 'vitest', exit: 0, total: 97, pass: 97, fail: 0, skipped: 0, failedNames: [],
  });
});

test('E44 C1: partes failed, passed, skipped e todo', () => {
  assert.deepEqual(extractTests(VITEST_MIXED, 1), {
    format: 'vitest', exit: 1, total: 5, pass: 2, fail: 1, skipped: 1, failedNames: null,
  });
  assert.deepEqual(extractTests(VITEST_XFAIL, 1), {
    format: 'vitest', exit: 1, total: 6, pass: 2, fail: 1, skipped: 1, failedNames: null,
  });
});

test('E44 C2: saida colorida da o mesmo extrato do texto sem cor', () => {
  for (const [colored, plain, exit] of [[VITEST_PASS_SGR, VITEST_PASS, 0], [VITEST_MIXED_SGR, VITEST_MIXED, 1], [VITEST_XFAIL_SGR, VITEST_XFAIL, 1]]) {
    const got = extractTests(colored, exit);
    assert.equal(got.format, 'vitest');
    assert.deepEqual(got, extractTests(plain, exit));
  }
  const spec = extractTests(SPEC_SGR, 1);
  assert.equal(spec.format, 'node-spec');
  assert.deepEqual(spec.failedNames, ['falha dois', 'falha um']);
  assert.deepEqual(spec, extractTests(SPEC_PLAIN, 1));
});

test('E44 C3: so a linha Test Files nao reconhece o formato', () => {
  const r = extractTests(' Test Files  2 passed (2)\n   Duration  1.20s', 0);
  assert.equal(r.format, 'unknown');
  assert.equal(r.total, null);
});

test('E44 allTestNames: saida colorida lista os nomes; vitest devolve lista vazia', () => {
  assert.deepEqual([...allTestNames(SPEC_SGR)].sort(), ['falha dois', 'falha um', 'passa']);
  assert.deepEqual(allTestNames(VITEST_MIXED), []);
  assert.deepEqual(allTestNames(VITEST_MIXED_SGR), []);
});

test('CLI imprime o JSON', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'test-extract-cli-'));
  try {
    const f = path.join(dir, 'out.txt');
    fs.writeFileSync(f, 'nada');
    const script = path.join(path.dirname(fileURLToPath(import.meta.url)), 'test-extract.mjs');
    const r = spawnSync(process.execPath, [script, f, '--exit', '1'], { encoding: 'utf8' });
    assert.equal(JSON.parse(r.stdout).exit, 1);
    assert.equal(JSON.parse(r.stdout).format, 'unknown');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('CLI lê o arquivo sem --exit e com o arquivo depois da opção', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'test-extract-cli-'));
  try {
    const f = path.join(dir, 'out.txt');
    fs.writeFileSync(f, 'nada');
    const script = path.join(path.dirname(fileURLToPath(import.meta.url)), 'test-extract.mjs');
    const bare = spawnSync(process.execPath, [script, f], { encoding: 'utf8' });
    assert.equal(bare.status, 0, bare.stderr);
    assert.equal(JSON.parse(bare.stdout).exit, null);
    assert.equal(JSON.parse(bare.stdout).format, 'unknown');
    const after = spawnSync(process.execPath, [script, '--exit', '1', f], { encoding: 'utf8' });
    assert.equal(after.status, 0, after.stderr);
    assert.equal(JSON.parse(after.stdout).exit, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

const ALL_SUITE = [
  "const { describe, it } = require('node:test');",
  "describe('grupo', () => {",
  "  it('p1', () => {});",
  "  it('s1', { skip: true }, () => {});",
  "  it('t1', { todo: true }, () => {});",
  "  it('f1', () => { throw new Error('x'); });",
  "});",
  "",
].join('\n');

for (const reporter of ['tap', 'spec']) {
  test(`allTestNames em ${reporter}: todos os nomes, sem suite, duracao ou repeticao`, () => {
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'test-extract-all-'));
    try {
      const file = path.join(dir, 'a.test.js');
      fs.writeFileSync(file, ALL_SUITE);
      const r = spawnSync(process.execPath, ['--test', `--test-reporter=${reporter}`, file], { encoding: 'utf8', env });
      assert.deepEqual([...allTestNames(r.stdout)].sort(), ['f1', 'p1', 's1', 't1']);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
}

test('allTestNames: texto desconhecido devolve lista vazia', () => {
  assert.deepEqual(allTestNames('hello world'), []);
  assert.deepEqual(allTestNames(undefined), []);
});

// E36 T3: subcomando removed (repositorio git temporario com base e HEAD, saida TAP gravada).
const SELF = fileURLToPath(new URL('./test-extract.mjs', import.meta.url));
const GITARGS = ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false'];
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const sh = (cwd, ...args) => {
  const r = spawnSync('git', [...GITARGS, ...args], { cwd, encoding: 'utf8' });
  assert.equal(r.status, 0, args.join(' ') + ': ' + r.stderr);
  return r.stdout.trim();
};
const T = (name) => `test('${name}', () => {});`;
const BASE_A = [
  "import { test, describe, it } from 'node:test';",
  T('single removed'),
  'for (const i of [1, 2]) test(`loop ${i}`, () => {});',
  T('dup'),
  T('dup'),
  "describe('grupo', () => {",
  "  it('g1', () => {});",
  "  it.skip('g2', () => {});",
  "  it('g3', () => {});",
  '});',
  T('stays'),
  String.raw`test('com "aspas" e \\ barra', () => {});`,
  T('moved'),
  '',
].join('\n');
const HEAD_A = [
  "import { test } from 'node:test';",
  T('stays'),
  '',
].join('\n');
const BASE_B = ["import { test } from 'node:test';", T('crlf one'), ''].join('\r\n');
const HEAD_C = ["import { test } from 'node:test';", T('moved'), ''].join('\n');
const TAP = ['TAP version 13', 'ok 1 - stays', 'ok 2 - moved', '1..2', '# tests 2', '# pass 2', '# fail 0', '# skipped 0', ''].join('\n');
const dataFile = (obj) => 'texto\n\n```json data\n' + JSON.stringify(obj, null, 2) + '\n```\n';
const ENTRY = (file, name, extra = {}) => ({ file, name, why: 'obsoleto', ...extra });

function removedRepo(specObj, planObj, { output = TAP } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'te-removed-'));
  const repo = path.join(dir, 'repo');
  fs.mkdirSync(path.join(repo, 'tests'), { recursive: true });
  sh(repo, 'init', '-q');
  fs.writeFileSync(path.join(repo, 'tests', 'a.test.mjs'), BASE_A);
  fs.writeFileSync(path.join(repo, 'tests', 'b.test.mjs'), BASE_B);
  sh(repo, 'add', '.');
  sh(repo, 'commit', '-q', '-m', 'base');
  const base = sh(repo, 'rev-parse', 'HEAD');
  fs.writeFileSync(path.join(repo, 'tests', 'a.test.mjs'), HEAD_A);
  fs.writeFileSync(path.join(repo, 'tests', 'c.test.mjs'), HEAD_C);
  fs.rmSync(path.join(repo, 'tests', 'b.test.mjs'));
  sh(repo, 'add', '-A');
  sh(repo, 'commit', '-q', '-m', 'head');
  const spec = path.join(dir, 'spec.md');
  const plan = path.join(dir, 'plan.md');
  const out = path.join(dir, 'out.tap');
  fs.writeFileSync(spec, typeof specObj === 'string' ? specObj : dataFile(specObj));
  fs.writeFileSync(plan, typeof planObj === 'string' ? planObj : dataFile(planObj));
  fs.writeFileSync(out, output);
  const args = (extra = []) => [SELF, 'removed', '--nonce', 'n-1', '--spec', spec, '--plan', plan, '--base', base, '--cwd', repo, '--output', out, '--sha', sha256(fs.readFileSync(out)), '--gate', 'tests', ...extra];
  const call = (extra = []) => {
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT;
    const r = spawnSync(process.execPath, args(extra), { encoding: 'utf8', env });
    return { code: r.status, stdout: r.stdout, json: JSON.parse(r.stdout) };
  };
  return { dir, base, args, call };
}

// E47: repositorio com merge de dois pais. A branch apaga ou muda testes e versiona spec e plano em docs/plans/x/;
// o ramo principal ganha um commit proprio antes do git merge --no-ff. Em `branch`, null apaga o arquivo.
const SPEC_REL = 'docs/plans/x/spec.md';
const PLAN_REL = 'docs/plans/x/plan.md';

function mergeRepo({ base, branch, spec = [], plan = [] }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'te-merge-'));
  const repo = path.join(dir, 'repo');
  fs.mkdirSync(repo);
  const put = (files) => {
    for (const [rel, text] of Object.entries(files)) {
      const file = path.join(repo, rel);
      if (text === null) { fs.rmSync(file); continue; }
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, text);
    }
  };
  const commit = (message) => {
    sh(repo, 'add', '-A');
    sh(repo, 'commit', '-q', '-m', message);
    return sh(repo, 'rev-parse', 'HEAD');
  };
  const doc = (v) => (typeof v === 'string' ? v : dataFile({ removedTests: v }));
  sh(repo, 'init', '-q');
  put({ 'README.md': 'x\n', ...base });
  const root = commit('base');
  const main = sh(repo, 'symbolic-ref', '--short', 'HEAD');
  sh(repo, 'checkout', '-q', '-b', 'feat');
  put({ ...branch, [SPEC_REL]: doc(spec), [PLAN_REL]: doc(plan) });
  commit('branch');
  sh(repo, 'checkout', '-q', main);
  put({ 'main.txt': 'main\n' });
  commit('main');
  sh(repo, 'merge', '-q', '--no-ff', '-m', 'merge', 'feat');
  const merge = sh(repo, 'rev-parse', 'HEAD');
  const call = ({ extra = [], ...over } = {}) => {
    const opt = { merge, nonce: 'n-1', spec: SPEC_REL, plan: PLAN_REL, cwd: repo, ...over };
    const args = Object.entries(opt).flatMap(([k, v]) => [`--${k}`, v]);
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT;
    const r = spawnSync(process.execPath, [SELF, 'removed', ...args, ...extra], { encoding: 'utf8', env });
    return { code: r.status, stdout: r.stdout, json: JSON.parse(r.stdout) };
  };
  return { dir, root, merge, call };
}

function withMergeRepo(setup, body) {
  const r = mergeRepo(setup);
  try {
    body(r);
  } finally {
    fs.rmSync(r.dir, { recursive: true, force: true });
  }
}

const src = (...lines) => [...lines, ''].join('\n');
const IMPORT_TEST = "import { test } from 'node:test';";
const MERGE_KEYS = ['tool', 'command', 'nonce', 'merge', 'verified', 'deletedCovered', 'unverified', 'unverifiedCut', 'digest'];
const reasons = (list) => Object.fromEntries(list.map((u) => [`${u.file}::${u.name}`, u.reason]));
const partial = (why) => `cobertura parcial: ${why}`;
const uncovered = (n, line) => partial(`${n} chamada(s) de teste sem par verificado (1ª na linha ${line})`);

test('E47 (a): arquivo apagado e inteiro coberto sai em deletedCovered, com digest que confere', () => {
  withMergeRepo({
    base: {
      'tests/z.test.mjs': src(IMPORT_TEST, T('z one')),
      'tests/gone.test.mjs': [
        "import { test, after } from 'node:test';",
        'after(() => {});',
        T('gone one'),
        'test("gone two", () => {});',
        '',
      ].join('\r\n'),
      'tests/kept.test.mjs': src(IMPORT_TEST, T('kept'), T('dropped')),
    },
    branch: {
      'tests/z.test.mjs': null,
      'tests/gone.test.mjs': null,
      'tests/kept.test.mjs': src(IMPORT_TEST, T('kept')),
    },
    spec: [
      ENTRY('tests/z.test.mjs', 'z one'),
      ENTRY('tests/gone.test.mjs', 'gone one'),
      ENTRY('tests/kept.test.mjs', 'dropped'),
    ],
    plan: [
      ENTRY('tests/gone.test.mjs', 'gone one', { gate: 'tests' }),
      ENTRY('tests/gone.test.mjs', 'gone two', { gate: 'integration' }),
    ],
  }, (r) => {
    const { code, json, stdout } = r.call();
    assert.equal(code, 0, stdout);
    assert.deepEqual(Object.keys(json), MERGE_KEYS);
    assert.equal(json.tool, 'test-extract');
    assert.equal(json.command, 'removed');
    assert.equal(json.nonce, 'n-1');
    assert.equal(json.merge, r.merge);
    assert.equal(json.verified, 4);
    assert.deepEqual(json.deletedCovered, ['tests/gone.test.mjs', 'tests/z.test.mjs']);
    assert.deepEqual(json.unverified, []);
    assert.equal(json.unverifiedCut, 0);
    const c = checkRun(stdout, 'test-extract', 'n-1');
    assert.equal(c.ok, true, c.why);
    const { digest, ...rest } = json;
    assert.equal(digest, fnv1a(JSON.stringify(canon(rest))));
    assert.equal(checkRun(stdout, 'test-extract', 'outro').ok, false);
    const short = r.call({ merge: r.merge.slice(0, 8) });
    assert.equal(short.code, 0, short.stdout);
    assert.equal(short.json.merge, r.merge.slice(0, 8));
    assert.deepEqual(short.json.deletedCovered, json.deletedCovered);
  });
});

test('E47 (b): arquivo apagado com uma chamada não declarada fica fora de deletedCovered', () => {
  withMergeRepo({
    base: { 'tests/half.test.mjs': src(IMPORT_TEST, T('half one'), T('half two')) },
    branch: { 'tests/half.test.mjs': null },
    spec: [ENTRY('tests/half.test.mjs', 'half one')],
  }, (r) => {
    const { code, json, stdout } = r.call();
    assert.equal(code, 0, stdout);
    assert.equal(json.verified, 1);
    assert.deepEqual(json.deletedCovered, []);
    assert.deepEqual(json.unverified, [{ file: 'tests/half.test.mjs', name: '*', reason: uncovered(1, 3) }]);
  });
});

test('E47 (c): cada checagem do par vai para unverified com o seu motivo', () => {
  const f = 'tests/kept.test.mjs';
  withMergeRepo({
    base: {
      [f]: src(
        "import { test, describe } from 'node:test';",
        T('stays'),
        T('dup'),
        T('dup'),
        "describe('grupo', () => {});",
        "test('pre ' + 'fixo', () => {});",
        "test('sem mais'  );",
      ),
    },
    branch: { [f]: src(IMPORT_TEST, T('stays')) },
    spec: [
      ENTRY('tests/nao-existe.test.mjs', 'qualquer'),
      ENTRY(f, 'never there'),
      ENTRY(f, 'dup'),
      ENTRY(f, 'grupo'),
      ENTRY(f, 'pre '),
      ENTRY(f, 'stays'),
      ENTRY(f, 'sem mais'),
    ],
  }, (r) => {
    const { code, json, stdout } = r.call();
    assert.equal(code, 0, stdout);
    assert.equal(json.verified, 1);
    assert.deepEqual(json.deletedCovered, []);
    assert.deepEqual(reasons(json.unverified), {
      'tests/nao-existe.test.mjs::qualquer': 'arquivo ausente em merge^1',
      [`${f}::never there`]: 'nenhum literal do nome em merge^1 (teste gerado em laço ou nome diferente)',
      [`${f}::dup`]: 'o nome aparece 2 vezes em merge^1',
      [`${f}::grupo`]: 'o literal não é o 1º argumento de test( ou it(',
      [`${f}::pre `]: 'o literal não é o argumento inteiro (depois dele só , ou ))',
      [`${f}::stays`]: 'o nome continua no arquivo em merge',
    });
  });
});

test('E47 (d): cobertura parcial reprova o arquivo apagado; /re/.test(s) não conta como chamada', () => {
  const cases = {
    'tests/each.test.mjs': {
      text: src("import { test, it } from 'node:test';", T('each ok'), "it.each([1, 2])('each %s', () => {});"),
      names: ['each ok'],
      reason: uncovered(1, 3),
    },
    'tests/tpl.test.mjs': {
      text: src(IMPORT_TEST, T('tpl ok'), 'test(`tpl ${process.pid}`, () => {});'),
      names: ['tpl ok'],
      reason: uncovered(1, 3),
    },
    'tests/for.test.mjs': {
      text: src(IMPORT_TEST, T('for ok'), 'for (const i of [1, 2]) {', "  test('caso ' + i, () => {});", '}'),
      names: ['for ok', 'caso '],
      reason: partial('o arquivo tem laço'),
    },
    'tests/foreach.test.mjs': {
      text: src(IMPORT_TEST, '[1].forEach(() => {', "  test('unico no forEach', () => {});", '});'),
      names: ['unico no forEach'],
      reason: partial('o arquivo tem laço'),
    },
    'tests/sub.test.mjs': {
      text: src(IMPORT_TEST, "test('outer sub', async (t) => {", "  await t.test('sub', () => {});", '});'),
      names: ['outer sub'],
      reason: uncovered(1, 3),
    },
    'tests/subvar.test.mjs': {
      text: src(IMPORT_TEST, "test('outer var', async (t) => {", '  await t.test(name, () => {});', '});'),
      names: ['outer var'],
      reason: uncovered(1, 3),
    },
    'tests/renamed.test.mjs': {
      text: src("import { test as check, it } from 'node:test';", "it('it declarado', () => {});", "check('outro', () => {});"),
      names: ['it declarado'],
      reason: partial('o arquivo não importa test ou it de node:test sem renomear'),
    },
    'tests/xit.test.mjs': {
      text: src(IMPORT_TEST, T('xit ok'), "xit('desligado', () => {});"),
      names: ['xit ok'],
      reason: partial('o arquivo chama xit, fit ou specify'),
    },
    'tests/none.test.mjs': {
      text: src(IMPORT_TEST, "const nome = 'sem chamada';"),
      names: ['sem chamada'],
      reason: partial('nenhuma chamada de teste'),
    },
  };
  const regex = 'tests/regex.test.mjs';
  const files = Object.keys(cases);
  withMergeRepo({
    base: {
      ...Object.fromEntries(files.map((f) => [f, cases[f].text])),
      [regex]: src(
        "const test = require('node:test');",
        '// for (const x of y) em comentário de linha não é laço',
        "test('usa regex', () => { const s = 'abc'; /re/.test(s); });",
      ),
    },
    branch: Object.fromEntries([...files, regex].map((f) => [f, null])),
    spec: [...files.flatMap((f) => cases[f].names.map((n) => ENTRY(f, n))), ENTRY(regex, 'usa regex')],
  }, (r) => {
    const { code, json, stdout } = r.call();
    assert.equal(code, 0, stdout);
    assert.deepEqual(json.deletedCovered, [regex]);
    assert.equal(json.unverifiedCut, 0);
    const why = reasons(json.unverified);
    for (const f of files) assert.equal(why[`${f}::*`], cases[f].reason, f);
    assert.equal(why['tests/for.test.mjs::caso '], 'o literal não é o argumento inteiro (depois dele só , ou ))');
    assert.deepEqual(json.unverified.slice(0, files.length).map((u) => u.name), files.map(() => '*'));
    assert.equal(json.unverified.length, files.length + 2);
    assert.equal(why['tests/none.test.mjs::sem chamada'], 'o literal não é o 1º argumento de test( ou it(');
    assert.equal(json.verified, files.length);
  });
});

test('E47 (d): cláusula de import de node:test, aceita e recusada', () => {
  const make = (i, line) => [`tests/imp${i}.test.mjs`, src(line, T(`imp ${i}`).replace(/^test/, line.includes(' it ') ? 'it' : 'test'))];
  const good = [
    "import test from 'node:test';",
    "import test, { describe, mock as fake } from 'node:test';",
    "import { default as test, before } from 'node:test';",
    "const { test, after: depois } = require('node:test');",
    "const { it } = require('node:test');",
  ];
  const bad = [
    "import * as test from 'node:test';",
    "import runner, { test } from 'node:test';",
    "import { default as runner, test } from 'node:test';",
    "import { it as test } from 'node:test';",
    "const { test, describe: it } = require('node:test');",
    "import { describe } from 'node:test';",
    "import { test } from 'vitest';",
  ];
  const all = [...good, ...bad].map((line, i) => make(i, line));
  withMergeRepo({
    base: Object.fromEntries(all),
    branch: Object.fromEntries(all.map(([f]) => [f, null])),
    spec: all.map(([f], i) => ENTRY(f, `imp ${i}`)),
  }, (r) => {
    const { code, json, stdout } = r.call();
    assert.equal(code, 0, stdout);
    assert.deepEqual(json.deletedCovered, all.slice(0, good.length).map(([f]) => f).sort());
    assert.deepEqual(
      reasons(json.unverified),
      Object.fromEntries(all.slice(good.length).map(([f]) => [`${f}::*`, partial('o arquivo não importa test ou it de node:test sem renomear')])),
    );
  });
});

test('E47 (e): recusas assinadas com nonce, sem digest e exit 2', () => {
  withMergeRepo({
    base: { 'tests/gone.test.mjs': src(IMPORT_TEST, T('gone one')) },
    branch: { 'tests/gone.test.mjs': null },
    spec: [ENTRY('tests/gone.test.mjs', 'gone one')],
  }, (r) => {
    const refused = (opts, error) => {
      const { code, json, stdout } = r.call(opts);
      assert.equal(code, 2, stdout);
      assert.deepEqual(Object.keys(json), ['tool', 'command', 'nonce', 'error']);
      assert.equal(json.tool, 'test-extract');
      assert.equal(json.command, 'removed');
      assert.equal(json.nonce, 'n-1');
      assert.match(json.error, error);
    };
    for (const name of ['output', 'sha', 'base', 'gate']) {
      refused({ extra: [`--${name}`, 'x'] }, new RegExp(`^--${name} não vale com --merge$`));
    }
    for (const name of ['spec', 'plan', 'cwd']) refused({ [name]: '' }, new RegExp(`^falta --${name}$`));
    refused({ merge: '' }, /^falta --merge$/);
    const invalid = /^merge inválido \(não resolve para um commit com primeiro pai\)$/;
    refused({ merge: 'nao-existe' }, invalid);
    refused({ merge: r.root }, invalid);
    refused({ spec: 'docs/plans/x/nao.md' }, /^spec ausente no merge$/);
    refused({ plan: 'docs/plans/x/nao.md' }, /^plano ausente no merge$/);
  });
});

test('E47 (e): --merge sem valor entra no modo novo e recusa', () => {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const p = spawnSync(process.execPath, [SELF, 'removed', '--nonce', 'n-1', '--merge'], { encoding: 'utf8', env });
  assert.equal(p.status, 2, p.stdout);
  assert.deepEqual(JSON.parse(p.stdout), { tool: 'test-extract', command: 'removed', nonce: 'n-1', error: 'falta --merge' });
});

test('E47 (e): bloco removedTests ilegível ou inválido no merge recusa', () => {
  for (const [setup, error] of [
    [{ spec: dataFile({ removedTests: 'x' }) }, /^spec: field-type removedTests: /],
    [{ plan: dataFile({ removedTests: [{ file: 'a' }] }) }, /^plano: field-type removedTests\[1\]: /],
    [{ spec: 'sem bloco' }, /^spec: nenhum bloco/],
  ]) {
    withMergeRepo({ base: {}, branch: {}, ...setup }, (r) => {
      const { code, json } = r.call();
      assert.equal(code, 2);
      assert.deepEqual(Object.keys(json), ['tool', 'command', 'nonce', 'error']);
      assert.match(json.error, error);
    });
  }
});

test('E47 corte: unverified é cortado do fim para caber em MAX_COPY_BYTES', () => {
  const names = Array.from({ length: 80 }, (_, i) => 'inexistente '.repeat(8) + i);
  withMergeRepo({
    base: { 'tests/a.test.mjs': src(IMPORT_TEST, T('stays')) },
    branch: {},
    spec: names.map((n) => ENTRY('tests/a.test.mjs', n)),
  }, (r) => {
    const { code, json, stdout } = r.call();
    assert.equal(code, 0, stdout);
    assert.equal(json.verified, 0);
    assert.ok(Buffer.byteLength(stdout.trim()) <= MAX_COPY_BYTES, String(Buffer.byteLength(stdout)));
    assert.ok(json.unverifiedCut > 0);
    assert.equal(json.unverified.length + json.unverifiedCut, 80);
    assert.deepEqual(json.unverified.map((u) => u.name), names.slice(0, json.unverified.length));
    assert.equal(checkRun(stdout, 'test-extract', 'n-1').ok, true);
  });
});

test('E47 corte: deletedCovered que sozinho passa do limite recusa', () => {
  const files = Array.from({ length: 60 }, (_, i) => `tests/${'longo-'.repeat(10)}${i}.test.mjs`);
  assert.ok(Buffer.byteLength(JSON.stringify(files)) > MAX_COPY_BYTES);
  withMergeRepo({
    base: Object.fromEntries(files.map((f, i) => [f, src(IMPORT_TEST, T(`longo ${i}`))])),
    branch: Object.fromEntries(files.map((f) => [f, null])),
    spec: files.map((f, i) => ENTRY(f, `longo ${i}`)),
  }, (r) => {
    const { code, json } = r.call();
    assert.equal(code, 2);
    assert.deepEqual(json, { tool: 'test-extract', command: 'removed', nonce: 'n-1', error: 'a linha passa do limite de cópia' });
  });
});

const SPEC_ENTRIES = {
  removedTests: [
    ENTRY('tests/a.test.mjs', 'single removed'),
    ENTRY('tests/a.test.mjs', 'loop ${i}'),
    ENTRY('tests/a.test.mjs', 'dup'),
    ENTRY('tests/a.test.mjs', 'grupo'),
    ENTRY('tests/a.test.mjs', 'g1', { gate: 'tests' }),
    ENTRY('tests/a.test.mjs', 'g2', { gate: 'tests' }),
    ENTRY('tests/a.test.mjs', 'g3', { gate: 'tests' }),
    ENTRY('tests/a.test.mjs', 'stays'),
    ENTRY('tests/a.test.mjs', 'com "aspas" e \\ barra'),
    ENTRY('tests/b.test.mjs', 'crlf one'),
    ENTRY('tests/a.test.mjs', 'moved'),
    ENTRY('tests/a.test.mjs', 'outro gate', { gate: 'integration' }),
  ],
};
const PLAN_ENTRIES = { removedTests: [ENTRY('tests/a.test.mjs', 'single removed', { gate: 'tests' })] };

test('removed: C1-C5, CRLF, escape, arquivo apagado e par repetido com --single-tests-gate', () => {
  const r = removedRepo(SPEC_ENTRIES, PLAN_ENTRIES);
  try {
    const { code, json, stdout } = r.call(['--single-tests-gate']);
    assert.equal(code, 0, stdout);
    assert.equal(json.verified, 6);
    assert.equal(json.gate, 'tests');
    assert.equal(json.base, r.base);
    assert.equal(json.unverifiedCut, 0);
    const why = Object.fromEntries(json.unverified.map((u) => [u.name, u.reason]));
    assert.deepEqual(Object.keys(why).sort(), ['dup', 'grupo', 'loop ${i}', 'moved', 'stays']);
    assert.match(why['loop ${i}'], /nenhum literal/);
    assert.match(why.dup, /2 vezes/);
    assert.match(why.grupo, /test\( ou it\(/);
    assert.match(why.stays, /continua no arquivo em HEAD/);
    assert.match(why.moved, /ainda roda/);
  } finally {
    fs.rmSync(r.dir, { recursive: true, force: true });
  }
});

test('removed: entradas sem gate sem --single-tests-gate saem com "gate obrigatório"', () => {
  const r = removedRepo(SPEC_ENTRIES, PLAN_ENTRIES);
  try {
    const { code, json } = r.call();
    assert.equal(code, 0);
    assert.equal(json.verified, 4);
    const why = Object.fromEntries(json.unverified.map((u) => [u.name, u.reason]));
    assert.equal(why['com "aspas" e \\ barra'], 'gate obrigatório');
    assert.equal(why['crlf one'], 'gate obrigatório');
    assert.equal(why['outro gate'], undefined);
  } finally {
    fs.rmSync(r.dir, { recursive: true, force: true });
  }
});

test('removed: a linha passa por checkRun e o describe com 3 testes dá verified 3, não 4', () => {
  const only = { removedTests: ['grupo', 'g1', 'g2', 'g3'].map((n) => ENTRY('tests/a.test.mjs', n)) };
  const r = removedRepo(only, { removedTests: [] });
  try {
    const { stdout, json } = r.call(['--single-tests-gate']);
    assert.equal(json.verified, 3);
    assert.deepEqual(json.unverified.map((u) => u.name), ['grupo']);
    const c = checkRun(stdout, 'test-extract', 'n-1');
    assert.equal(c.ok, true, c.why);
    const { digest, ...rest } = json;
    assert.equal(digest, fnv1a(JSON.stringify(canon(rest))));
    assert.equal(checkRun(stdout, 'test-extract', 'outro').ok, false);
  } finally {
    fs.rmSync(r.dir, { recursive: true, force: true });
  }
});

test('removed: unverified é cortado para caber em MAX_COPY_BYTES, com unverifiedCut', () => {
  const many = { removedTests: Array.from({ length: 80 }, (_, i) => ENTRY('tests/a.test.mjs', 'inexistente '.repeat(8) + i)) };
  const r = removedRepo(many, { removedTests: [] });
  try {
    const { stdout, json } = r.call(['--single-tests-gate']);
    assert.equal(json.verified, 0);
    assert.ok(Buffer.byteLength(stdout.trim()) <= MAX_COPY_BYTES, String(Buffer.byteLength(stdout)));
    assert.ok(json.unverifiedCut > 0);
    assert.equal(json.unverified.length + json.unverifiedCut, 80);
    assert.equal(checkRun(stdout, 'test-extract', 'n-1').ok, true);
  } finally {
    fs.rmSync(r.dir, { recursive: true, force: true });
  }
});

test('removed: recusas assinadas com nonce e exit 2 (sha divergente, lista inválida, bloco ausente, base inválida)', () => {
  const r = removedRepo(SPEC_ENTRIES, PLAN_ENTRIES);
  try {
    const args = r.args(['--single-tests-gate']);
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT;
    const run = (a) => {
      const p = spawnSync(process.execPath, a, { encoding: 'utf8', env });
      return { code: p.status, json: JSON.parse(p.stdout) };
    };
    const setArg = (name, value) => {
      const a = args.slice();
      a[a.indexOf(name) + 1] = value;
      return a;
    };
    const bad = run(setArg('--sha', 'f'.repeat(64)));
    assert.equal(bad.code, 2);
    assert.deepEqual(Object.keys(bad.json), ['tool', 'command', 'nonce', 'error']);
    assert.equal(bad.json.tool, 'test-extract');
    assert.equal(bad.json.command, 'removed');
    assert.equal(bad.json.nonce, 'n-1');
    assert.match(bad.json.error, /sha256/);
    assert.equal(checkRun(JSON.stringify(bad.json), 'test-extract', 'n-1').ok, false);

    const specPath = args[args.indexOf('--spec') + 1];
    fs.writeFileSync(specPath, dataFile({ removedTests: 'x' }));
    const inv = run(args);
    assert.equal(inv.code, 2);
    assert.match(inv.json.error, /field-type/);
    fs.writeFileSync(specPath, 'sem bloco');
    assert.equal(run(args).code, 2);
    assert.equal(run(setArg('--base', 'nao-existe')).code, 2);
  } finally {
    fs.rmSync(r.dir, { recursive: true, force: true });
  }
});

test('allTestNames: TAP real desfaz o escape de # e barra invertida nos nomes', () => {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'test-extract-esc-'));
  try {
    const file = path.join(dir, 'a.test.js');
    fs.writeFileSync(file, [
      "const { test } = require('node:test');",
      "test('issue #12 fix', () => {});",
      "test('path a\\\\b', () => {});",
      "test('falha #7 x', () => { throw new Error('x'); });",
      '',
    ].join('\n'));
    const r = spawnSync(process.execPath, ['--test', '--test-reporter=tap', file], { encoding: 'utf8', env });
    assert.match(r.stdout, /issue \\#12 fix/, 'a saida TAP escapa o #');
    assert.deepEqual([...allTestNames(r.stdout)].sort(), ['falha #7 x', 'issue #12 fix', 'path a\\b']);
    assert.deepEqual(extractTests(r.stdout, 1).failedNames, ['falha #7 x']);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// E60: formato e contagens saem do resumo do runner, nao da primeira linha que parece um resumo.
const SPEC_BLOCK_2 = [
  '✔ um (0.4ms)',
  '✔ dois (0.2ms)',
  'ℹ tests 2',
  'ℹ suites 0',
  'ℹ pass 2',
  'ℹ fail 0',
  'ℹ skipped 0',
];
const TAP_BLOCK_2 = [
  'TAP version 13',
  'ok 1 - um',
  'ok 2 - dois',
  '1..2',
  '# tests 2',
  '# suites 0',
  '# pass 2',
  '# fail 0',
  '# skipped 0',
];
const SPEC_WITH_TAP_LINE = [
  '# tests 999',
  '✔ um (0.4ms)',
  '✔ dois (0.2ms)',
  '✔ tres (0.1ms)',
  'ℹ tests 3',
  'ℹ suites 0',
  'ℹ pass 3',
  'ℹ fail 0',
  'ℹ skipped 0',
].join('\n');
const GREEN_2 = { exit: 0, total: 2, pass: 2, fail: 0, skipped: 0, failedNames: [] };

test('E60 AC1 tap: linhas de contagem antes do resumo nao valem', () => {
  const text = [
    'TAP version 13',
    '# tests 999',
    '# pass 999',
    '# Subtest: um',
    'ok 1 - um',
    '# pass 999',
    'ok 2 - dois',
    '1..2',
    '# tests 2',
    '# suites 0',
    '# pass 2',
    '# fail 0',
    '# skipped 0',
  ].join('\n');
  assert.deepEqual(extractTests(text, 0), { format: 'node-tap', ...GREEN_2 });
});

test('E60 AC1 spec: linhas de contagem antes do resumo nao valem', () => {
  const text = ['ℹ tests 999', 'ℹ pass 999', ...SPEC_BLOCK_2].join('\n');
  assert.deepEqual(extractTests(text, 0), { format: 'node-spec', ...GREEN_2 });
});

test('E60 AC1 real: console.log de um teste em tap nao infla o total', () => {
  const { text, exit } = run('tap', [
    "const { test } = require('node:test');",
    "test('imprime', () => { console.log('tests 998'); });",
    "test('outro', () => {});",
    '',
  ].join('\n'));
  assert.match(text, /^# tests 998$/m, 'a linha impressa pelo teste sai antes do resumo');
  assert.deepEqual(extractTests(text, exit), { format: 'node-tap', ...GREEN_2 });
});

test('E60 AC3 (a): linha crua # tests 999 numa saida spec nao troca o formato', () => {
  assert.deepEqual(extractTests(SPEC_WITH_TAP_LINE, 0), {
    format: 'node-spec', exit: 0, total: 3, pass: 3, fail: 0, skipped: 0, failedNames: [],
  });
});

test('E60 AC3 (b): linha # tests 999 antes do resumo do vitest', () => {
  const text = ['# tests 999', VITEST_PASS].join('\n');
  assert.deepEqual(extractTests(text, 0), {
    format: 'vitest', exit: 0, total: 97, pass: 97, fail: 0, skipped: 0, failedNames: [],
  });
});

for (const message of ['saída:\n      Tests  5 passed (5)', 'saída:\n      ℹ tests 50']) {
  test(`E60 AC3 (c): spec real com ${JSON.stringify(message)} na mensagem do erro`, () => {
    const { text, exit } = run('spec', [
      "const { test } = require('node:test');",
      "test('passa', () => {});",
      `test('quebra', () => { throw new Error(${JSON.stringify(message)}); });`,
      '',
    ].join('\n'));
    const echoed = message.split('\n')[1].trim();
    assert.ok(stripAnsi(text).split('\n').some((l) => /^\s/.test(l) && l.trim() === echoed), 'a mensagem sai recuada');
    assert.deepEqual(extractTests(text, exit), {
      format: 'node-spec', exit: 1, total: 2, pass: 1, fail: 1, skipped: 0, failedNames: ['quebra'],
    });
    assert.deepEqual([...allTestNames(text)].sort(), ['passa', 'quebra']);
  });
}

test('E60 AC3 (d): allTestNames de uma saida spec com linha # tests devolve os nomes do spec', () => {
  assert.deepEqual([...allTestNames(SPEC_WITH_TAP_LINE)].sort(), ['dois', 'tres', 'um']);
});

test('E60 AC4: com varias linhas Tests do vitest vale a ultima', () => {
  const text = ['      Tests  3 passed (3)', '      Tests  1 failed | 4 passed (5)'].join('\n');
  assert.deepEqual(extractTests(text, 1), {
    format: 'vitest', exit: 1, total: 5, pass: 4, fail: 1, skipped: 0, failedNames: null,
  });
});

for (const [format, block] of [['node-spec', SPEC_BLOCK_2], ['node-tap', TAP_BLOCK_2]]) {
  test(`E60 C5 ${format}: linhas soltas tests depois do resumo nao valem`, () => {
    const text = [...block, '# tests 800', 'ℹ tests 800'].join('\n');
    assert.deepEqual(extractTests(text, 0), { format, ...GREEN_2 });
  });
}

// Spec R2: the block goes on until the first line that does not match, and the first occurrence of each key counts.
for (const [format, p, other] of [['node-spec', 'ℹ', '#'], ['node-tap', '#', 'ℹ']]) {
  test(`E60 F1 ${format}: o bloco passa por outro tests e vale a 1a ocorrencia de cada chave`, () => {
    const text = ['tests 2', 'pass 2', 'tests 800', 'fail 1', 'skipped 3', 'fail 9', 'skipped 9'].map((l) => `${p} ${l}`).join('\n');
    assert.deepEqual(extractTests(text, 0), { format, ...GREEN_2, fail: 1, skipped: 3 });
    // The header 800 has no pass of its own: a blank line or the other prefix ends its block.
    for (const end of ['', `${other} suites 0`]) {
      const cut = [`${p} tests 2`, `${p} pass 2`, '', `${p} tests 800`, end, `${p} pass 800`].join('\n');
      assert.deepEqual(extractTests(cut, 0), { format, ...GREEN_2, fail: null, skipped: null }, JSON.stringify(end));
    }
  });
}

// Quadratic cost takes tens of seconds here; linear takes milliseconds, so the limit has slack for a loaded machine.
test('E60 F1: 40 mil cabecalhos sem pass saem em tempo linear', () => {
  const text = Array.from({ length: 40000 }, (_, i) => `# tests ${i}`).join('\n');
  const start = performance.now();
  const r = extractTests(text, 1);
  const ms = performance.now() - start;
  assert.equal(r.format, 'unknown');
  assert.ok(ms < 5000, `${ms.toFixed(0)} ms`);
});

for (const [format, p, block] of [['node-spec', 'ℹ', SPEC_BLOCK_2], ['node-tap', '#', TAP_BLOCK_2]]) {
  test(`E60 R3 ${format}: linha recuada depois do resumo nao e cabecalho nem entrada`, () => {
    for (const [headIndent, entryIndent] of [['    ', '    '], ['    ', ''], ['', '    ']]) {
      const fake = [`${headIndent}${p} tests 800`, `${entryIndent}${p} pass 800`, `${entryIndent}${p} fail 0`];
      const text = [...block, '', ...fake].join('\n');
      assert.deepEqual(extractTests(text, 0), { format, ...GREEN_2 }, JSON.stringify(fake));
    }
  });
}

// E115: o node --test nao muda com a leitura dos nomes do vitest, mesmo com texto com cara de vitest na saida.
test('E115 AC2: extrato do node --test fixo, com texto de vitest na mensagem de erro', () => {
  const fixed = { format: 'node-spec', exit: 1, total: 3, pass: 1, fail: 2, skipped: 0, failedNames: ['falha dois', 'falha um'] };
  for (const text of [SPEC_PLAIN, SPEC_SGR]) assert.deepEqual(extractTests(text, 1), fixed);
  const message = ['c', '⎯⎯ Failed Tests 1 ⎯⎯', ' FAIL  x > y'].join('\n');
  const source = SUITE.replace("assert.fail('c')", () => `assert.fail(${JSON.stringify(message)})`);
  assert.notEqual(source, SUITE);
  for (const [reporter, format] of [['tap', 'node-tap'], ['spec', 'node-spec']]) {
    const { text, exit } = run(reporter, source);
    assert.match(stripAnsi(text), /FAIL  x > y/, reporter);
    assert.deepEqual(extractTests(text, exit), {
      format, exit: 1, total: 63, pass: 60, fail: 3, skipped: 0,
      failedNames: ['FAIL_A', 'FAIL_B', 'FAIL_C'],
    }, reporter);
  }
});

// E115: no vitest so a execucao verde da lista vazia. Toda saida abaixo e sintetica, escrita a mao no formato do vitest 4.
const vtHeader = (title) => `⎯⎯⎯⎯⎯⎯⎯ ${title} ⎯⎯⎯⎯⎯⎯⎯`;
const vtFail = (name) => ` FAIL  ${name}`;
const VT_UM = 'src/soma.test.ts > soma > falha um';
const VT_DOIS = 'src/soma.test.ts > soma > falha dois';
const VT_AC1 = [
  ' RUN  v4.1.12 /proj',
  '',
  ' ❯ src/soma.test.ts (5 tests | 2 failed) 8ms',
  '     ✓ passa um 1ms',
  '     × falha um 3ms',
  '     × falha dois 1ms',
  '     ✓ passa dois 0ms',
  '     ✓ passa três 0ms',
  '',
  vtHeader('Failed Tests 2'),
  '',
  vtFail(VT_UM),
  'AssertionError: expected 2 to be 3',
  ' ❯ src/soma.test.ts:8:20',
  '',
  '⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/2]⎯',
  '',
  vtFail(VT_DOIS),
  'AssertionError: expected 1 to be 0',
  ' ❯ src/soma.test.ts:12:20',
  '',
  vtFail(VT_DOIS),
  'Error: segundo erro do mesmo teste',
  ' ❯ src/soma.test.ts:13:11',
  '',
  '⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[2/2]⎯',
  '',
  ' Test Files  1 failed (1)',
  '      Tests  2 failed | 3 passed (5)',
  '   Start at  10:00:00',
  '   Duration  200ms',
];
const vtFailSgr = (test) => `\x1b[41m\x1b[1m FAIL \x1b[22m\x1b[49m src/soma.test.ts\x1b[2m > \x1b[22msoma\x1b[2m > \x1b[22m${test}`;
const vtSepSgr = (n) => `\x1b[31m\x1b[2m⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[${n}/2]⎯\x1b[22m\x1b[39m`;
const VT_AC1_SGR = [
  ' RUN  v4.1.12 /proj',
  '',
  ' ❯ src/soma.test.ts (5 tests | \x1b[31m2 failed\x1b[39m) 8ms',
  '     \x1b[32m✓\x1b[39m passa um 1ms',
  '     \x1b[31m×\x1b[39m falha um 3ms',
  '     \x1b[31m×\x1b[39m falha dois 1ms',
  '     \x1b[32m✓\x1b[39m passa dois 0ms',
  '     \x1b[32m✓\x1b[39m passa três 0ms',
  '',
  '\x1b[31m⎯⎯⎯⎯⎯⎯⎯\x1b[39m\x1b[1m\x1b[41m Failed Tests 2 \x1b[49m\x1b[22m\x1b[31m⎯⎯⎯⎯⎯⎯⎯\x1b[39m',
  '',
  vtFailSgr('falha um'),
  '\x1b[31m\x1b[1mAssertionError\x1b[22m: expected 2 to be 3\x1b[39m',
  '\x1b[36m ❯ src/soma.test.ts:\x1b[2m8:20\x1b[22m\x1b[39m',
  '',
  vtSepSgr(1),
  '',
  vtFailSgr('falha dois'),
  '\x1b[31m\x1b[1mAssertionError\x1b[22m: expected 1 to be 0\x1b[39m',
  '\x1b[36m ❯ src/soma.test.ts:\x1b[2m12:20\x1b[22m\x1b[39m',
  '',
  vtFailSgr('falha dois'),
  '\x1b[31m\x1b[1mError\x1b[22m: segundo erro do mesmo teste\x1b[39m',
  '\x1b[36m ❯ src/soma.test.ts:\x1b[2m13:11\x1b[22m\x1b[39m',
  '',
  vtSepSgr(2),
  '',
  '\x1b[2m Test Files \x1b[22m \x1b[1m\x1b[31m1 failed\x1b[39m\x1b[22m\x1b[90m (1)\x1b[39m',
  '\x1b[2m      Tests \x1b[22m \x1b[1m\x1b[31m2 failed\x1b[39m\x1b[22m' + SEP_SGR + '\x1b[1m\x1b[32m3 passed\x1b[39m\x1b[22m\x1b[90m (5)\x1b[39m',
  '\x1b[2m   Start at \x1b[22m 10:00:00',
  '\x1b[2m   Duration \x1b[22m 200ms',
];
const VT_AC1_EXTRACT = { format: 'vitest', exit: 1, total: 5, pass: 3, fail: 2, skipped: 0, failedNames: null };

// Saida curta: secoes de falha, resumo e as linhas extras do resumo (Errors).
const vtOutput = ({ sections = [], tests, summary = [] }) => [
  ' RUN  v4.1.12 /proj',
  '',
  ...sections,
  ' Test Files  1 failed (1)',
  `      Tests  ${tests}`,
  ...summary,
  '   Start at  10:00:00',
  '   Duration  200ms',
].join('\n');
const vtSection = (title, ...names) => [vtHeader(title), '', ...names.flatMap((name) => [vtFail(name), 'Error: x', ''])];
const vtCounts = (total, pass, fail) => ({ format: 'vitest', exit: 1, total, pass, fail, skipped: 0 });
const VT_ONE = '1 failed | 2 passed (3)';
// Vitest verde (exit 0, nenhum teste falhou) e o extrato dele sem failedNames.
const VT_GREEN = vtOutput({ tests: '3 passed (3)' });
const vtGreen = (total) => ({ format: 'vitest', exit: 0, total, pass: total, fail: 0, skipped: 0 });
const VT_RED = vtOutput({ sections: vtSection('Failed Tests 1', VT_UM), tests: VT_ONE });

test('E115 AC1: vitest verde da lista vazia e vitest com falhas da null, sem cor e com SGR', () => {
  const plain = VT_AC1.join('\n');
  const colored = VT_AC1_SGR.join('\n');
  assert.equal(stripAnsi(colored), plain);
  for (const text of [plain, colored]) assert.deepEqual(extractTests(text, 1), VT_AC1_EXTRACT);
  assert.equal(stripAnsi(VITEST_PASS_SGR), VITEST_PASS);
  for (const text of [VITEST_PASS, VITEST_PASS_SGR]) assert.deepEqual(extractTests(text, 0), { ...vtGreen(97), failedNames: [] });
  assert.deepEqual(extractTests(VT_GREEN, 0), { ...vtGreen(3), failedNames: [] });
});

test('E115 C1: com teste que falhou a lista e null, por mais completa que seja a secao Failed Tests', () => {
  assert.deepEqual(extractTests(VT_RED, 1), { ...vtCounts(3, 2, 1), failedNames: null });
  assert.deepEqual(extractTests(VT_RED, 0), { ...vtCounts(3, 2, 1), exit: 0, failedNames: null });
  assert.deepEqual(extractTests(VT_RED, null), { ...vtCounts(3, 2, 1), exit: null, failedNames: null });
  const twice = vtOutput({ sections: vtSection('Failed Tests 1', VT_UM, VT_UM), tests: VT_ONE });
  assert.deepEqual(extractTests(twice, 1), { ...vtCounts(3, 2, 1), failedNames: null });
  const two = vtOutput({ sections: vtSection('Failed Tests 2', VT_UM, VT_DOIS), tests: '2 failed | 1 passed (3)' });
  assert.deepEqual(extractTests(two, 1), { ...vtCounts(3, 1, 2), failedNames: null });
});

test('E115 C2: suite que nao carrega com todos os testes passando da null', () => {
  const output = (sections) => vtOutput({ sections, tests: '3 passed (3)' });
  assert.deepEqual(extractTests(output([]), 0).failedNames, []);
  const broken = output(vtSection('Failed Suites 1', 'src/quebrada.test.ts [ src/quebrada.test.ts ]'));
  assert.deepEqual(extractTests(broken, 1), { ...vtCounts(3, 3, 0), failedNames: null });
  assert.equal(extractTests(broken, 0).failedNames, null);
});

test('E115 C6: erro nao tratado da null mesmo com exit 0, pelo cabecalho ou pela linha Errors', () => {
  const header = [vtHeader('Unhandled Errors'), '', 'Error: solto', ''];
  const errors = ['     Errors  1 error'];
  assert.deepEqual(extractTests(VT_GREEN, 0), { ...vtGreen(3), failedNames: [] });
  for (const [label, sections, summary] of [['os dois', header, errors], ['so o cabecalho', header, []], ['so a linha Errors', [], errors]]) {
    const text = vtOutput({ sections, tests: '3 passed (3)', summary });
    assert.deepEqual(extractTests(text, 0), { ...vtGreen(3), failedNames: null }, label);
  }
});

test('E115 R1: exit diferente de 0 com fail 0 da null; com exit 0 a lista e vazia', () => {
  const text = vtOutput({ tests: '3 passed (3)' });
  assert.deepEqual(extractTests(text, 0).failedNames, []);
  assert.deepEqual(extractTests(text, 1), { ...vtCounts(3, 3, 0), failedNames: null });
});

test('E115 C7: mais de uma execucao do vitest na mesma captura da null', () => {
  assert.deepEqual(extractTests(VT_GREEN, 0), { ...vtGreen(3), failedNames: [] });
  const before = {
    'duas execucoes inteiras': vtOutput({ tests: '10 passed (10)' }),
    'so outra linha Tests': '      Tests  10 passed (10)',
    'so outra linha Test Files': ' Test Files  4 passed (4)',
    'so outro cabecalho RUN': [' RUN  v4.1.12 /outro', '', 'Error: configuracao invalida'].join('\n'),
  };
  for (const [label, first] of Object.entries(before)) {
    assert.deepEqual(extractTests([first, VT_GREEN].join('\n'), 0), { ...vtGreen(3), failedNames: null }, label);
  }
});

test('E115 C8: resumo do node --test na mesma captura do vitest verde da null', () => {
  const spec = ['✔ passa no node (1ms)', 'ℹ tests 2', 'ℹ suites 0', 'ℹ pass 2', 'ℹ fail 0', 'ℹ skipped 0'];
  const tap = ['TAP version 13', 'ok 1 - passa no node', '1..1', '# tests 1', '# pass 1', '# fail 0'];
  for (const [label, node] of [['spec', spec], ['tap', tap]]) {
    assert.deepEqual(extractTests([...node, VT_GREEN].join('\n'), 0), { ...vtGreen(3), failedNames: null }, label);
  }
});

test('E115 C12: captura com exit diferente de 0 por causa que a linha Tests nao conta da null', () => {
  const npmErr = ['npm error Lifecycle script `test` failed with error:', 'npm error code 1', ''];
  const startup = ['> a@1.0.0 test', '> vitest run', '', vtHeader('Startup Error'), 'Error: Cannot find module "x"', '', ...npmErr];
  const config = ['> a@1.0.0 test', '> vitest run', '', 'failed to load config from /repo/a/vitest.config.ts', ...npmErr];
  const jest = ['FAIL src/a.test.js', '  ● a › nova falha', '', 'Tests:       1 failed, 9 passed, 10 total', 'Test Suites: 1 failed, 1 total', ...npmErr];
  const coverage = ['ERROR: Coverage for lines (50%) does not meet global threshold (80%)'];
  const inside = VT_RED.split('\n');
  inside.splice(2, 0, ...jest);
  const cases = [
    ['partida do vitest falha num workspace, vitest vermelho no seguinte', [...startup, VT_RED], vtCounts(3, 2, 1)],
    ['partida do vitest falha num workspace, vitest verde no seguinte', [...startup, VT_GREEN], vtCounts(3, 3, 0)],
    ['config que nao carrega num workspace, vitest vermelho no seguinte', [...config, VT_RED], vtCounts(3, 2, 1)],
    ['jest que falha antes do vitest vermelho', [...jest, VT_RED], vtCounts(3, 2, 1)],
    ['jest que falha depois do vitest vermelho', [VT_RED, ...jest], vtCounts(3, 2, 1)],
    ['jest que falha no meio do vitest vermelho', inside, vtCounts(3, 2, 1)],
    ['jest que falha antes do vitest verde', [...jest, VT_GREEN], vtCounts(3, 3, 0)],
    ['limite de cobertura depois do vitest vermelho', [VT_RED, ...coverage], vtCounts(3, 2, 1)],
    ['limite de cobertura depois do vitest verde', [VT_GREEN, ...coverage], vtCounts(3, 3, 0)],
  ];
  for (const [label, lines, counts] of cases) {
    assert.deepEqual(extractTests(lines.join('\n'), 1), { ...counts, failedNames: null }, label);
  }
});

test('E115 C11: removed com saida do vitest marca cada par como nao verificado', () => {
  const green = vtOutput({ tests: '2 passed (2)' });
  const r = removedRepo(SPEC_ENTRIES, PLAN_ENTRIES, { output: green });
  try {
    const { code, json, stdout } = r.call(['--single-tests-gate']);
    assert.equal(code, 0, stdout);
    assert.equal(json.verified, 0);
    const why = Object.fromEntries(json.unverified.map((u) => [u.name, u.reason]));
    const notListed = 'a saída gravada não lista os testes que rodam (só node --test lista)';
    for (const name of ['single removed', 'g1', 'g2', 'g3', 'com "aspas" e \\ barra', 'crlf one', 'moved']) assert.equal(why[name], notListed, name);
    assert.match(why.stays, /continua no arquivo em HEAD/);
    assert.match(why.dup, /2 vezes/);
  } finally {
    fs.rmSync(r.dir, { recursive: true, force: true });
  }
});
