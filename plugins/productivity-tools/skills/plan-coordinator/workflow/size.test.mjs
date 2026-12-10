import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { workflowChars } from '../../roadmap-release/workflow/size.test.mjs';
import { loadPure } from '../../roadmap-release/workflow/load-pure.mjs';
import { embedFile, embedText } from '../../../scripts/embed.mjs';
import * as ps from '../../../lib/progress-state.mjs';
import * as pd from '../../../lib/plan-digest.mjs';
import * as ea from '../../../lib/external-auth.mjs';

// Teto próprio do coordinator, bem abaixo dos 524.288 bytes do lançamento pelo nome
// (docs/reports/2026-11-13-E8-limite-lancamento-workflow.md).
export const MAX_COORDINATOR_CHARS = 120000;

const FILE = fileURLToPath(new URL('./coordinator.js', import.meta.url));
const P = loadPure(FILE);

test('the coordinator workflow stays within its own size cap', () => {
  const size = workflowChars(readFileSync(FILE, 'utf8'));
  assert.ok(size <= MAX_COORDINATOR_CHARS, `coordinator.js has ${size} chars, cap is ${MAX_COORDINATOR_CHARS}`);
});

test('embedded blocks are not stale', () => {
  assert.equal(embedFile(FILE, { check: true }).stale, false);
});

test('embedded functions behave like the ones in lib/', () => {
  const state = {
    schema: 'progress/1',
    run: { status: 'map-ready' },
    steps: [],
    history: [],
  };
  const ev = [{ type: 'no-such-event' }];
  assert.deepEqual(P.applyEvents(state, ev, '2026-11-13T00:00:00.000Z'), ps.applyEvents(state, ev, '2026-11-13T00:00:00.000Z'));
  assert.deepEqual(P.applyEvents(state, [{ type: 'approve-map' }], 'n'), ps.applyEvents(state, [{ type: 'approve-map' }], 'n'));
  assert.deepEqual(P.nextAction(state), ps.nextAction(state));
  const v = { b: [3, { y: 1, x: 2 }], a: 'z' };
  assert.deepEqual(P.canon(v), pd.canon(v));
  assert.equal(P.fnv1a('abc'), pd.fnv1a('abc'));
  const items = ['gate:G1', 'plan:T3@0123abcd', 'bad item'];
  assert.deepEqual(P.parseAuthorizeExternal(items), ea.parseAuthorizeExternal(items));
  assert.deepEqual(P.parseAuthorizeExternal(['plan:T3@0123abcd']), ea.parseAuthorizeExternal(['plan:T3@0123abcd']));
  const task = { n: 3, external: true };
  assert.equal(P.externalHold(task, 'plan', ['plan:T3@0123abcd'], '0123abcd'), ea.externalHold(task, 'plan', ['plan:T3@0123abcd'], '0123abcd'));
  assert.equal(P.externalHold(task, 'plan', [], '0123abcd'), ea.externalHold(task, 'plan', [], '0123abcd'));
});

const EMBED = fileURLToPath(new URL('../../../scripts/embed.mjs', import.meta.url));
const target = (extra) => `// <embed src="fake.mjs" exports="strip"${extra}>\n// </embed>\n`;
const embedded = (source, extra = ' comments="strip"') => embedText(target(extra), () => source);
const wrapped = (body, extra = ' comments="strip"') => [
  `// <embed src="fake.mjs" exports="strip"${extra}>`,
  '// Gerado de fake.mjs por plugins/productivity-tools/scripts/embed.mjs; não editar aqui.',
  ...body,
  '// </embed>',
  '',
].join('\n');

function withTempTarget(source, targetText, run) {
  const dir = mkdtempSync(join(tmpdir(), 'e161-'));
  try {
    writeFileSync(join(dir, 'fake.mjs'), source);
    const file = join(dir, 'target.js');
    writeFileSync(file, targetText);
    run(file);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('E161: comments="strip" drops whole-line comments and keeps code and trailing comments', () => {
  const source = [
    '// leading comment',
    'export const a = 1; // trailing comment',
    '   // indented comment',
    '/*',
    '// inside a block comment',
    '*/',
    'const url = "http://x"; /* inline */',
    '//',
    'export function f() {',
    '  // body comment',
    '  return a;',
    '}',
    '',
  ].join('\n');
  const expected = wrapped([
    'const a = 1; // trailing comment',
    '/*',
    '// inside a block comment',
    '*/',
    'const url = "http://x"; /* inline */',
    'function f() {',
    '  return a;',
    '}',
  ]);
  assert.equal(embedded(source), expected);
  withTempTarget(source, target(' comments="strip"').replace(/\n/g, '\r\n'), (file) => {
    assert.equal(embedFile(file).stale, true);
    assert.equal(readFileSync(file, 'utf8'), expected.replace(/\n/g, '\r\n'));
  });
});

test('E161: a comment-looking line inside a template literal is an error', () => {
  const source = ['const t = `first', '// not a comment', '`;', ''].join('\n');
  const message = /fake\.mjs: linha 2 parece comentário mas está dentro de um template literal/;
  assert.throws(() => embedded(source), message);
  const nested = ['const t = `a ${f({ b: { c: `d ${e}` } })} g', '// still inside', '`;', ''].join('\n');
  assert.throws(() => embedded(nested), message);
  withTempTarget(source, target(' comments="strip"'), (file) => {
    assert.throws(() => embedFile(file), /linha 2/);
    const cli = spawnSync(process.execPath, [EMBED, file], { encoding: 'utf8', input: '' });
    assert.equal(cli.status, 2);
    assert.match(cli.stderr, /fake\.mjs: linha 2/);
    assert.equal(readFileSync(file, 'utf8'), target(' comments="strip"'));
  });
  const ticks = [
    '// a comment with one ` backtick',
    "const q = '`';",
    'const d = "`\\"`";',
    '/* ` */',
    'const x = 1; // ` trailing',
    'const y = `${ {',
    '// a real comment inside an interpolation',
    "k: '}' }.k } \\` ${`z`}`;",
    '// last',
    '',
  ].join('\n');
  assert.equal(embedded(ticks), wrapped([
    "const q = '`';",
    'const d = "`\\"`";',
    '/* ` */',
    'const x = 1; // ` trailing',
    'const y = `${ {',
    "k: '}' }.k } \\` ${`z`}`;",
  ]));
  for (const open of ['const t = `open', "const s = 'open", 'const s = "open', '/* open', 'const t = `${a']) {
    assert.throws(() => embedded(`${open}\n`), /fake\.mjs: .*não fechad/, open);
  }
});

test('E161: without the attribute the embed is byte for byte the source', () => {
  const body = ['// leading comment', 'const a = 1; // trailing', '  // indented'];
  const source = `${body.join('\n')}\n`;
  assert.equal(embedded(source, ''), wrapped(body, ''));
  assert.notEqual(embedded(source).replace(' comments="strip"', ''), embedded(source, ''));
  assert.throws(() => embedded(source, ' comments="keep"'), /fake\.mjs: comments deve ser "strip"/);
});

test('E161: only the three coordinator markers carry comments="strip"', () => {
  const markers = readFileSync(FILE, 'utf8').replace(/\r\n/g, '\n').split('\n')
    .filter((l) => /^\s*\/\/ <embed [^>]*\bcomments="strip"[^>]*>\s*$/.test(l));
  assert.deepEqual(
    markers.map((l) => /src="[^"]*\/([^"/]+)"/.exec(l)[1]),
    ['progress-state.mjs', 'plan-digest.mjs', 'external-auth.mjs'],
  );
});

test('the coordinator source has no forbidden APIs', () => {
  const src = readFileSync(FILE, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(src, /\b(?:crypto|process|Buffer|subagent_type)\b|^\s*import\b|\brequire\s*\(|\breadFile/m);
});
