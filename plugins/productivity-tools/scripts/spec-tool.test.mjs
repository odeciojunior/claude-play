import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { checkPureSource } from './embed.mjs';
import { findDataBlocks, readDataBlock, replaceDataBlock } from '../lib/data-block.mjs';
import { checkSpec, checkRemovedTests, loadRoadmap, main, summarize, formatRecords } from './spec-tool.mjs';
import * as ST from './spec-tool.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LIB = path.join(HERE, '..', 'lib', 'data-block.mjs');
const dirs = [];
export function tmp() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'spec-tool-'));
  dirs.push(d);
  return d;
}
after(() => {
  for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
});

const F = '```';

test('reader: no block -> data-block-missing', () => {
  assert.equal(readDataBlock('# t\n').error.code, 'data-block-missing');
});

test('reader: one block parses JSON and returns prose without it', () => {
  const r = readDataBlock(`# T\n\n${F}json data\n{"a":1}\n${F}\n\nfim\n`);
  assert.deepEqual(r.data, { a: 1 });
  assert.equal(r.line, 3);
  assert.equal(r.error, null);
  assert.ok(r.prose.includes('# T') && r.prose.includes('fim'));
  assert.ok(!r.prose.includes('"a"'));
});

test('reader: two blocks -> data-block-multiple citing both lines', () => {
  const t = `${F}json data\n{}\n${F}\n\n${F}json data\n{}\n${F}\n`;
  const r = readDataBlock(t);
  assert.equal(r.error.code, 'data-block-multiple');
  assert.match(r.error.message, /1/);
  assert.match(r.error.message, /5/);
});

test('reader: block nested in a longer fence is ignored', () => {
  const nested = `\`\`\`\`markdown\n${F}json data\n{"x":1}\n${F}\n\`\`\`\`\n`;
  const top = `${F}json data\n{"a":1}\n${F}\n`;
  const both = findDataBlocks(nested + '\n' + top);
  assert.equal(both.length, 1);
  assert.equal(both[0].line, 7);
  assert.equal(readDataBlock(nested + '\n' + top).error, null);
  assert.equal(readDataBlock(nested).error.code, 'data-block-missing');
});

test('reader: info "json" alone is not a data block', () => {
  assert.equal(readDataBlock(`${F}json\n{"a":1}\n${F}\n`).error.code, 'data-block-missing');
});

test('reader: tilde fence works', () => {
  assert.deepEqual(readDataBlock('~~~json data\n{"a":1}\n~~~\n').data, { a: 1 });
});

test('reader: unclosed fence is not a data block', () => {
  assert.equal(readDataBlock(`${F}json data\n{"a":1}\n`).error.code, 'data-block-missing');
});

test('reader: CRLF and BOM', () => {
  const r = readDataBlock(`\uFEFF# T\r\n\r\n${F}json data\r\n{"a":1}\r\n${F}\r\n`);
  assert.deepEqual(r.data, { a: 1 });
  assert.equal(r.error, null);
});

test('reader: invalid JSON -> data-block-json with parser message', () => {
  const r = readDataBlock(`${F}json data\n{a:\n${F}\n`);
  assert.equal(r.error.code, 'data-block-json');
  assert.ok(r.error.message.length > 0);
});

test('replaceDataBlock keeps prose and rewrites body', () => {
  const t = `# T\n\nantes\n\n${F}json data\n{"a":1}\n${F}\n\ndepois\n`;
  const out = replaceDataBlock(t, { b: [2] });
  assert.deepEqual(readDataBlock(out).data, { b: [2] });
  assert.equal(readDataBlock(out).prose, readDataBlock(t).prose);
  assert.ok(out.startsWith('# T\n\nantes\n\n') && out.endsWith('\n\ndepois\n'));
  assert.throws(() => replaceDataBlock('# t\n', {}));
});

test('lib/data-block.mjs is pure source', () => {
  assert.equal(checkPureSource(fs.readFileSync(LIB, 'utf8'), 'data-block.mjs'), null);
});

// ---- Task 3: esquema spec/1 e check sem roadmap ----

const SCRIPT = path.join(HERE, 'spec-tool.mjs');
const FIXTURE_SPEC = path.join(HERE, 'fixtures', 'spec-tool', 'spec.md');

function mutate(fn) {
  const text = fs.readFileSync(FIXTURE_SPEC, 'utf8');
  const data = JSON.parse(JSON.stringify(readDataBlock(text).data));
  fn(data);
  return replaceDataBlock(text, data);
}
const codes = (r) => r.errors.map((e) => `${e.code}:${e.ref}`);
const find = (r, code) => r.errors.find((e) => e.code === code);
function runCli(args, text) {
  const d = tmp();
  const p = path.join(d, 'spec.md');
  if (text !== undefined) fs.writeFileSync(p, text);
  const res = spawnSync(process.execPath, [SCRIPT, ...args.map((a) => (a === '$SPEC' ? p : a))], { encoding: 'utf8' });
  return res;
}

test('AC2: fixture passes schema check with no errors', () => {
  const r = checkSpec(fs.readFileSync(FIXTURE_SPEC, 'utf8'));
  assert.deepEqual(r.errors, []);
  assert.equal(r.data.id, 'E1');
});

for (const field of ['basis', 'costIfWrong', 'reversible', 'scope']) {
  test(`AC2: ruling without ${field} -> ruling-incomplete naming R1`, () => {
    const r = checkSpec(mutate((d) => { delete d.rulings[0][field]; }));
    const e = find(r, 'ruling-incomplete');
    assert.ok(e, JSON.stringify(r.errors));
    assert.equal(e.ref, 'R1');
    assert.ok(e.message.includes(field));
  });
}
for (const [field, bad] of [['basis', ''], ['costIfWrong', 'huge'], ['reversible', 'no'], ['scope', 'global']]) {
  test(`AC2: ruling with ${field} out of domain -> ruling-incomplete naming R1`, () => {
    const r = checkSpec(mutate((d) => { d.rulings[0][field] = bad; }));
    const e = find(r, 'ruling-incomplete');
    assert.ok(e, JSON.stringify(r.errors));
    assert.equal(e.ref, 'R1');
    assert.ok(e.message.includes(field));
  });
}

test('AC2: needsPerson without blocking -> needs-person-blocking naming H1', () => {
  let r = checkSpec(mutate((d) => { delete d.needsPerson[0].blocking; }));
  assert.equal(find(r, 'needs-person-blocking').ref, 'H1');
  r = checkSpec(mutate((d) => { d.needsPerson[0].blocking = 'yes'; }));
  assert.equal(find(r, 'needs-person-blocking').ref, 'H1');
});

test('AC2: non-blocking item without workaround -> needs-person-workaround', () => {
  const r = checkSpec(mutate((d) => { d.needsPerson[1].workaround = ''; }));
  assert.equal(find(r, 'needs-person-workaround').ref, 'H2');
});

test('needsPerson kind out of domain -> needs-person-kind', () => {
  const r = checkSpec(mutate((d) => { d.needsPerson[0].kind = 'other'; }));
  assert.equal(find(r, 'needs-person-kind').ref, 'H1');
});

test('schema: wrong version -> schema-version', () => {
  const r = checkSpec(mutate((d) => { d.schema = 'spec/2'; }));
  assert.ok(find(r, 'schema-version'));
});

test('missing acceptance -> field-missing', () => {
  const r = checkSpec(mutate((d) => { delete d.acceptance; }));
  const e = find(r, 'field-missing');
  assert.equal(e.ref, 'acceptance');
});

test('rulings item not object -> field-type', () => {
  const r = checkSpec(mutate((d) => { d.rulings[1] = 'x'; }));
  assert.equal(find(r, 'field-type').ref, 'rulings[2]');
});

test('id R1 repeated -> id-duplicate', () => {
  const r = checkSpec(mutate((d) => { d.rulings[1].id = 'R1'; }));
  assert.equal(find(r, 'id-duplicate').ref, 'R1');
});

test('acceptance id AC2 at position 1 -> id-invalid', () => {
  const r = checkSpec(mutate((d) => { d.acceptance[0].id = 'AC2'; }));
  assert.ok(codes(r).includes('id-invalid:AC2'), JSON.stringify(r.errors));
});

test('invalid verify tag -> acceptance-tag-invalid', () => {
  const r = checkSpec(mutate((d) => { d.acceptance[0].text = 'Algo. {verify: maybe}'; }));
  assert.equal(find(r, 'acceptance-tag-invalid').ref, 'AC1');
});

// ---- E56: evidencia executavel e um comando so (varios unidos por &&) ----

const tagged = (evidence, kind = 'test') => mutate((d) => { d.acceptance[0].text = `Algo. {verify: ${kind}; evidence: ${evidence}}`; });
const TWO = (c) => `node --test a.test.mjs ${c} node --test b.test.mjs`;

for (const [evidence, connector] of [
  ...['e', 'and', 'AND', 'Or', 'ou', '+'].map((c) => [TWO(c), c]),
  [`\`${TWO('e')}\``, 'e'],
  ['`node --test a.test.mjs` e `node --test b.test.mjs`', 'e'],
  ['node x.mjs and "y"', 'and'],
]) {
  test(`E56: conector em prosa -> evidence-connector em AC1: ${evidence}`, () => {
    const r = checkSpec(tagged(evidence));
    const e = find(r, 'evidence-connector');
    assert.ok(e, JSON.stringify(r.errors));
    assert.equal(e.ref, 'AC1');
    assert.ok(e.message.includes(`"${connector}"`), e.message);
  });
}

test('E56: a mensagem de evidence-connector cita o conector, &&, as aspas e o card da estratégia', () => {
  const e = find(checkSpec(tagged(TWO('and'))), 'evidence-connector');
  assert.ok(e);
  assert.ok(e.message.includes('"and"'), e.message);
  assert.ok(e.message.includes('&&'), e.message);
  assert.ok(e.message.includes("entre aspas ('or', '+')"), e.message);
  assert.ok(e.message.includes('card da estratégia'), e.message);
});

test('E56: proseConnector direto: vazio, escape e aspa sem fechamento', () => {
  assert.equal(ST.proseConnector(''), null);
  assert.equal(ST.proseConnector('   '), null);
  assert.equal(ST.proseConnector('cmd \\'), null);
  assert.equal(ST.proseConnector('node "a and b'), null);
  assert.equal(ST.proseConnector('node x and "y'), 'and');
});

test('E56: CLI check com conector em AC1 sai 1 com evidence-connector', () => {
  const r = runCli(['check', '$SPEC'], tagged(TWO('e')));
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stdout, /^ERROR evidence-connector AC1:/m);
});

for (const evidence of [
  TWO('&&'),
  'node -e "console.log(\'a e b\')"',
  'node -e "console.log(\\"a and b\\")"',
  'echo `printf \'a or b\'`',
  'grep -e x f',
  'node x.mjs E y',
]) {
  test(`E56: sem evidence-connector: ${evidence}`, () => {
    assert.deepEqual(checkSpec(tagged(evidence)).errors, []);
  });
}

test('E56: kind human não é executável: sem evidence-connector', () => {
  assert.deepEqual(checkSpec(tagged('dono e revisor confirmam', 'human')).errors, []);
});

test('unknown field -> field-unknown warning', () => {
  const r = checkSpec(mutate((d) => { d.extra = 1; d.rulings[0].zzz = 2; }));
  assert.deepEqual(r.errors, []);
  assert.equal(r.warnings.filter((w) => w.code === 'field-unknown').length, 2);
});

test('six edge cases -> edge-cases-limit warning', () => {
  const r = checkSpec(mutate((d) => {
    d.edgeCases = [1, 2, 3, 4, 5, 6].map((n) => ({ id: `C${n}`, input: 'i', expected: 'e' }));
  }));
  assert.deepEqual(r.errors, []);
  assert.ok(r.warnings.some((w) => w.code === 'edge-cases-limit'));
});

test('id-invalid (espaço, "/", 65 caracteres, "$")', () => {
  for (const id of ['E 41', 'a/b', 'a'.repeat(65), 'E$41']) {
    const r = checkSpec(mutate((d) => (d.id = id)));
    assert.equal(find(r, 'id-invalid').ref, 'id', id);
  }
});

test('ids E41, correcoes-2.0.1, pos-2-3-0-E41 e 64 caracteres passam o formato', () => {
  for (const id of ['E41', 'correcoes-2.0.1', 'pos-2-3-0-E41', 'a'.repeat(64)]) {
    assert.equal(find(checkSpec(mutate((d) => (d.id = id))), 'id-invalid'), undefined, id);
  }
});

test('missing mode -> field-missing; mode "batch" -> field-type', () => {
  let r = checkSpec(mutate((d) => { delete d.mode; }));
  assert.equal(find(r, 'field-missing').ref, 'mode');
  r = checkSpec(mutate((d) => { d.mode = 'batch'; }));
  assert.equal(find(r, 'field-type').ref, 'mode');
});

test('falsy values are not missing', () => {
  const r = checkSpec(mutate((d) => {
    d.rulings[0].reversible = false;
    d.rulings[0].alternative = '';
    d.rulings[0].contradicts = null;
    d.needsPerson[1].blocking = false;
  }));
  assert.deepEqual(r.errors, []);
});

test('reader error becomes the same code with ref "-"', () => {
  const r = checkSpec('# nada\n');
  assert.deepEqual(r.errors.map((e) => [e.code, e.ref]), [['data-block-missing', '-']]);
  assert.equal(r.data, null);
});

test('CLI check: fixture exits 0 without --roadmap', () => {
  const r = runCli(['check', FIXTURE_SPEC]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Result: 0 errors, 1 warnings/);
});

test('CLI check: ruling without basis exits 1 with ERROR line; --json agrees', () => {
  const text = mutate((d) => { delete d.rulings[0].basis; });
  const t = runCli(['check', '$SPEC'], text);
  assert.equal(t.status, 1);
  assert.match(t.stdout, /^ERROR ruling-incomplete R1:/m);
  const n = t.stdout.split('\n').filter((l) => l.startsWith('ERROR ')).length;
  const j = runCli(['check', '$SPEC', '--json'], text);
  assert.equal(j.status, 1);
  const out = JSON.parse(j.stdout);
  assert.equal(out.tool, 'spec-tool');
  assert.equal(out.schema, 'spec/1');
  assert.equal(out.summary.errors, n);
  assert.equal(out.summary.exitCode, 1);
});

test('CLI check: invalid usage exits 2', () => {
  assert.equal(runCli([]).status, 2);
  assert.equal(runCli(['bogus', FIXTURE_SPEC]).status, 2);
  assert.equal(runCli(['check', path.join(os.tmpdir(), 'nao-existe-spec.md')]).status, 2);
  assert.equal(runCli(['check']).status, 2);
});

// ---- Task 4: check --roadmap contra o card ----

const FIXTURE_ROADMAP = path.join(HERE, 'fixtures', 'spec-tool', 'roadmap');
const STRATEGY_TEXT = fs.readFileSync(path.join(FIXTURE_ROADMAP, 'strategy.md'), 'utf8');
const STATE_TEXT = fs.readFileSync(path.join(FIXTURE_ROADMAP, 'state.md'), 'utf8');

function roadmapFrom(strategy, state = STATE_TEXT) {
  const d = tmp();
  fs.writeFileSync(path.join(d, 'strategy.md'), strategy);
  fs.writeFileSync(path.join(d, 'state.md'), state);
  fs.copyFileSync(path.join(FIXTURE_ROADMAP, 'roadmap.config.json'), path.join(d, 'roadmap.config.json'));
  return d;
}
const FIX = () => fs.readFileSync(FIXTURE_SPEC, 'utf8');

test('loadRoadmap reads cards and open blockers', () => {
  const r = loadRoadmap(FIXTURE_ROADMAP);
  assert.equal(r.cards.length, 1);
  assert.equal(r.cards[0].acceptance.length, 3);
  assert.deepEqual([...r.openBlockers], ['BLQ-1']);
  assert.throws(() => loadRoadmap(path.join(os.tmpdir(), 'nao-existe-roadmap')), /roadmap/);
  const d = tmp();
  fs.writeFileSync(path.join(d, 'roadmap.config.json'), '{nope');
  assert.throws(() => loadRoadmap(d), /roadmap/);
});

test('AC1: fixture passes check --roadmap with exit 0 and no warnings', () => {
  const r = runCli(['check', FIXTURE_SPEC, '--roadmap', FIXTURE_ROADMAP]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout.trim().split('\n').pop(), /^Result: 0 errors, 0 warnings$/);
});

test('AC1: changed criterion text -> acceptance-text naming AC1', () => {
  const r = checkSpec(mutate((d) => { d.acceptance[0].text = d.acceptance[0].text.replace('stored', 'deleted'); }), { roadmap: loadRoadmap(FIXTURE_ROADMAP) });
  const e = find(r, 'acceptance-text');
  assert.ok(e, JSON.stringify(r.errors));
  assert.equal(e.ref, 'AC1');
  assert.ok(e.message.includes('Given an empty system'));
});

test('AC1: tag removed -> acceptance-tag-missing', () => {
  const r = checkSpec(mutate((d) => { d.acceptance[0].text = d.acceptance[0].text.replace(/\s*\{verify:.*$/, ''); }), { roadmap: loadRoadmap(FIXTURE_ROADMAP) });
  assert.equal(find(r, 'acceptance-tag-missing').ref, 'AC1');
});

test('AC1: evidence changed -> acceptance-tag-differs and kind changed -> acceptance-tag-differs', () => {
  const rm = loadRoadmap(FIXTURE_ROADMAP);
  let r = checkSpec(mutate((d) => { d.acceptance[0].text = d.acceptance[0].text.replace('tests/e1.test.mjs', 'tests/outro.test.mjs'); }), { roadmap: rm });
  assert.equal(find(r, 'acceptance-tag-differs').ref, 'AC1');
  r = checkSpec(mutate((d) => { d.acceptance[1].text = d.acceptance[1].text.replace('BLQ-1', 'BLQ-2'); }), { roadmap: rm });
  assert.equal(find(r, 'acceptance-tag-differs').ref, 'AC2');
  r = checkSpec(mutate((d) => { d.acceptance[0].text = d.acceptance[0].text.replace('verify: test', 'verify: smoke'); }), { roadmap: rm });
  assert.equal(find(r, 'acceptance-tag-differs').ref, 'AC1');
});

test('AC1: one criterion fewer -> acceptance-count', () => {
  const r = checkSpec(mutate((d) => { d.acceptance.pop(); }), { roadmap: loadRoadmap(FIXTURE_ROADMAP) });
  assert.ok(find(r, 'acceptance-count'), JSON.stringify(r.errors));
});

test('AC1: whitespace, line-ending and NFD-only differences pass', () => {
  const nfc = STRATEGY_TEXT.replace('shown back', 'shown baçk'); // precomposed (NFC) on the spec side
  const rm = loadRoadmap(roadmapFrom(nfc));
  const r = checkSpec(mutate((d) => {
    d.acceptance[0].text = d.acceptance[0].text.replace('when a user', 'when  a\nuser').replace('shown back', 'shown baçk'); // decomposed (NFD) on the card side
  }), { roadmap: rm });
  assert.deepEqual(r.errors, []);
  const changed = checkSpec(mutate((d) => { d.acceptance[0].text = d.acceptance[0].text.replace('shown back', 'shown away'); }), { roadmap: loadRoadmap(FIXTURE_ROADMAP) });
  assert.ok(find(changed, 'acceptance-text'));
});

test('CRLF copy of the fixture passes check', () => {
  const crlf = (t) => t.replace(/\r?\n/g, '\r\n');
  const d = roadmapFrom(crlf(STRATEGY_TEXT), crlf(STATE_TEXT));
  const r = checkSpec(crlf(FIX()), { roadmap: loadRoadmap(d) });
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.warnings, []);
});

test('AC2: closed blq -> needs-person-blq', () => {
  const r = checkSpec(mutate((d) => { d.needsPerson[0].blq = 'BLQ-9'; }), { roadmap: loadRoadmap(FIXTURE_ROADMAP) });
  const e = find(r, 'needs-person-blq');
  assert.ok(e, JSON.stringify(r.errors));
  assert.equal(e.ref, 'H1');
});

test('E147: needsPerson with blq null is not an error', () => {
  const text = mutate((d) => { d.needsPerson[0].blq = null; });
  assert.deepEqual(checkSpec(text).errors, []);
  assert.deepEqual(checkSpec(text, { roadmap: loadRoadmap(FIXTURE_ROADMAP) }).errors, []);
});

test('E147: empty or malformed blq is still field-type', () => {
  for (const blq of ['', 'X-1']) {
    const r = checkSpec(mutate((d) => { d.needsPerson[0].blq = blq; }));
    const e = find(r, 'field-type');
    assert.ok(e, JSON.stringify(r.errors));
    assert.equal(e.ref, 'H1');
  }
});

test('card id not in roadmap -> card-not-found', () => {
  const r = checkSpec(mutate((d) => { d.id = 'E9'; }), { roadmap: loadRoadmap(FIXTURE_ROADMAP) });
  assert.ok(find(r, 'card-not-found'));
});

test('E<n> without --roadmap -> card-not-checked warning, exit 0; kebab-case id -> zero warnings', () => {
  let r = runCli(['check', FIXTURE_SPEC]);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /^WARN card-not-checked/m);
  r = runCli(['check', '$SPEC'], mutate((d) => { d.id = 'spec-writer'; }));
  assert.equal(r.status, 0, r.stdout);
  assert.match(r.stdout, /Result: 0 errors, 0 warnings/);
});

test('--roadmap on missing folder -> exit 2', () => {
  assert.equal(runCli(['check', FIXTURE_SPEC, '--roadmap', path.join(os.tmpdir(), 'nao-existe-roadmap')]).status, 2);
  assert.equal(runCli(['check', FIXTURE_SPEC, '--roadmap']).status, 2);
});

// ---- Task 5: emit e summary ----

test('emit: fixture prints data with parsed verify', () => {
  const r = runCli(['emit', FIXTURE_SPEC, '--roadmap', FIXTURE_ROADMAP]);
  assert.equal(r.status, 0, r.stderr);
  const j = JSON.parse(r.stdout);
  assert.equal(j.tool, 'spec-tool');
  assert.equal(j.schema, 'spec/1');
  assert.equal(j.path, FIXTURE_SPEC);
  const ac = j.data.acceptance;
  assert.deepEqual(ac[0].verify, { kind: 'test', blq: null, evidence: 'node --test tests/e1.test.mjs' });
  assert.equal(ac[1].verify.blq, 'BLQ-1');
  assert.equal(ac[2].verify, null);
  for (const a of ac) assert.ok(!a.textWithoutTag.includes('{verify:'), a.textWithoutTag);
  assert.ok(ac[0].textWithoutTag.startsWith('Given an empty system'));
});

// The workflow load agent copies emit's stdout; the Bash tool moves output above ~30 KB to a file,
// so emit prints compact JSON on one line, like plan-tool emit.
test('emit CLI prints compact one-line JSON', () => {
  const r = runCli(['emit', FIXTURE_SPEC, '--roadmap', FIXTURE_ROADMAP]);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim().split('\n').length, 1);
  assert.equal(r.stdout.trim(), JSON.stringify(JSON.parse(r.stdout)));
});

test('emit: spec with an error exits 1 and prints nothing on stdout', () => {
  const r = runCli(['emit', '$SPEC'], mutate((d) => { delete d.mode; }));
  assert.equal(r.status, 1);
  assert.equal(r.stdout, '');
  assert.match(r.stderr, /^ERROR field-missing mode/m);
});

test('summary: marks para on blocking item and high irreversible ruling', () => {
  const r = runCli(['summary', FIXTURE_SPEC]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /\| ID \| Decisão \| Custo se errada \| Reversível \| Alcance \| Contradiz \| Para \|/);
  assert.match(r.stdout, /\| ID \| Tipo \| O quê \| Bloqueia \| Contorno \| BLQ \| Para \|/);
  assert.match(r.stdout, /\| ID \| O quê \| Alvo \|/);
  const line = (id) => r.stdout.split('\n').find((l) => l.startsWith(`| ${id} |`));
  assert.match(line('H1'), /\| para \|$/);
  assert.match(line('R2'), /\| para \|$/);
  assert.doesNotMatch(line('H2'), /\| para \|$/);
  assert.doesNotMatch(line('R1'), /\| para \|$/);
  const j = JSON.parse(runCli(['summary', FIXTURE_SPEC, '--json']).stdout);
  assert.deepEqual(j.stops, ['R2', 'H1']);
  assert.equal(j.externalEffects.length, 1);
});

test('summary: contradicts marks stop and pipes are escaped', () => {
  const r = runCli(['summary', '$SPEC', '--json'], mutate((d) => { d.rulings[0].contradicts = 'DEC-001'; }));
  assert.deepEqual(JSON.parse(r.stdout).stops, ['R1', 'R2', 'H1']);
  const t = runCli(['summary', '$SPEC'], mutate((d) => { d.externalEffects[0].what = 'a|b'; }));
  assert.match(t.stdout, /a\\|b/);
});

test('summary: no data block -> exit 1 with data-block-missing', () => {
  const r = runCli(['summary', '$SPEC'], '# sem bloco\n');
  assert.equal(r.status, 1);
  assert.match(r.stderr, /data-block-missing/);
});

test('emit/summary: invalid usage -> exit 2', () => {
  for (const c of ['emit', 'summary']) {
    assert.equal(runCli([c]).status, 2);
    assert.equal(runCli([c, FIXTURE_SPEC, '--bogus']).status, 2);
    assert.equal(runCli([c, path.join(os.tmpdir(), 'nao-existe-spec.md')]).status, 2);
  }
  assert.equal(runCli(['emit', FIXTURE_SPEC, '--roadmap']).status, 2);
  assert.equal(runCli(['summary', FIXTURE_SPEC, '--roadmap', FIXTURE_ROADMAP]).status, 2);
});

function runMain(args) {
  let stdout = '';
  let stderr = '';
  const status = main(args, { stdout: { write: (s) => { stdout += s; } }, stderr: { write: (s) => { stderr += s; } } });
  return { status, stdout, stderr };
}

test('E147: --help exits 0', () => {
  for (const flag of ['--help', '-h']) {
    const r = runMain([flag]);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /uso: node spec-tool\.mjs/);
  }
});

test('E20: summary without --lang is byte-identical to --lang pt and keeps the Portuguese headers', () => {
  const a = runMain(['summary', FIXTURE_SPEC]);
  const b = runMain(['summary', FIXTURE_SPEC, '--lang', 'pt']);
  assert.equal(a.status, 0, a.stderr);
  assert.equal(a.stdout, b.stdout);
  assert.ok(a.stdout.includes('| ID | Decisão | Custo se errada | Reversível | Alcance | Contradiz | Para |'));
  assert.ok(a.stdout.includes('## Efeitos externos'));
});

test('E20: summary --lang en prints English headers', () => {
  const r = runMain(['summary', FIXTURE_SPEC, '--lang', 'en']);
  assert.equal(r.status, 0, r.stderr);
  assert.ok(r.stdout.includes('## Decisions'));
  assert.ok(r.stdout.includes('| ID | Decision | Cost if wrong | Reversible | Scope | Contradicts | Stop |'));
  assert.ok(r.stdout.includes('## People'));
  assert.ok(r.stdout.includes('## External effects'));
  assert.ok(!r.stdout.includes('Decisões'));
});

test('E20: summary --lang with an unknown or missing value is a usage error', () => {
  for (const args of [['summary', FIXTURE_SPEC, '--lang', 'fr'], ['summary', FIXTURE_SPEC, '--lang']]) {
    const r = runMain(args);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /--lang/);
  }
});

test('E20: --lang is refused outside summary', () => {
  assert.equal(runMain(['check', FIXTURE_SPEC, '--lang', 'en']).status, 2);
  assert.equal(runMain(['emit', FIXTURE_SPEC, '--lang', 'en']).status, 2);
});

test('E20: summary --json ignores --lang', () => {
  const a = runMain(['summary', FIXTURE_SPEC, '--json']);
  const b = runMain(['summary', FIXTURE_SPEC, '--json', '--lang', 'en']);
  assert.equal(b.status, 0, b.stderr);
  assert.equal(a.stdout, b.stdout);
});

test('E20: formatRecords holds decisions and people only', () => {
  const out = formatRecords(summarize(fs.readFileSync(FIXTURE_SPEC, 'utf8')), { lang: 'en' });
  assert.ok(out.includes('## Decisions'));
  assert.ok(out.includes('## People'));
  assert.ok(!out.includes('## External effects'));
});

const AGENT_FILE = path.join(HERE, '..', 'agents', 'spec-author.md');
const readAgent = () => fs.readFileSync(AGENT_FILE, 'utf8').replace(/\r\n/g, '\n');
function splitAgent() {
  const m = readAgent().match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  assert.ok(m, 'agent has frontmatter');
  return { fm: m[1], body: m[2] };
}

test('E19: spec-author frontmatter pins opus, medium effort and tools without asking', () => {
  const { fm } = splitAgent();
  assert.match(fm, /^name: spec-author$/m);
  assert.match(fm, /^model: opus$/m);
  assert.match(fm, /^effort: medium$/m);
  const tools = fm.match(/^tools: (.*)$/m)[1].split(',').map((s) => s.trim());
  assert.deepEqual(tools, ['Read', 'Grep', 'Glob', 'Bash', 'Write', 'Edit']);
  assert.ok(!tools.includes('AskUserQuestion'));
  assert.ok(!tools.includes('Agent'));
});

test('E19: spec-author body names the call contract', () => {
  const { body } = splitAgent();
  for (const w of ['mode', 'output', 'specTool', 'language', 'roadmap', 'card', 'ownerNote', 'topic', 'intake', 'unattended', 'interactive']) {
    assert.ok(body.includes(w), `body names ${w}`);
  }
});

test('E19: spec-author closes with a quoted spec-tool check and returns emit', () => {
  const { body } = splitAgent();
  assert.match(body, /node "<specTool>" check "<output>"/);
  assert.ok(body.includes('--json'));
  assert.ok(body.includes('emit'));
  assert.match(body, /three|3/);
});

test('E19: spec-author records a credential as needsPerson by variable name', () => {
  const { body } = splitAgent();
  for (const w of ['needsPerson', 'credential', 'environment variable']) assert.ok(body.includes(w), `body has ${w}`);
  assert.match(body, /never ask/i);
  assert.match(body, /never commit/i);
});

test('E19: shipped spec texts never mention bypassPermissions', () => {
  assert.ok(!readAgent().includes('bypassPermissions'));
});

const WRITER_FILE = path.join(HERE, '..', 'skills', 'spec-writer', 'SKILL.md');
const readWriter = () => fs.readFileSync(WRITER_FILE, 'utf8').replace(/\r\n/g, '\n');
function splitWriter() {
  const m = readWriter().match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  assert.ok(m, 'skill has frontmatter');
  return { fm: m[1], body: m[2] };
}

test('E19: spec-writer frontmatter keeps name, description and argument-hint only', () => {
  const { fm } = splitWriter();
  const keys = fm.split('\n').filter((l) => /^[A-Za-z-]+:/.test(l)).map((l) => l.split(':')[0]);
  assert.deepEqual(keys, ['name', 'description', 'argument-hint']);
  assert.match(fm, /^name: spec-writer$/m);
  assert.ok(!fm.includes('allowed-tools'));
  const desc = fm.match(/^description: (.*)$/m)[1];
  for (const w of ['roadmap', 'plan-writer', 'one round']) assert.ok(desc.includes(w), `description has ${w}`);
});

test('E19: spec-writer dispatches spec-author with the call fields', () => {
  const { body } = splitWriter();
  for (const w of ['subagent_type', 'productivity-tools:spec-author', 'mode: interactive', 'docs/plans/<topic>/spec.md', '${CLAUDE_SKILL_DIR}/../../scripts/spec-tool.mjs', 'topic', 'language']) {
    assert.ok(body.includes(w), `body has ${w}`);
  }
});

test('E19: spec-writer asks one round of at most five questions and one approval', () => {
  const { body } = splitWriter();
  assert.ok(body.includes('AskUserQuestion'));
  assert.match(body, /(five|5) questions/i);
  assert.match(body, /one approval/i);
  assert.match(body, /recommended/i);
  assert.match(body, /does not commit|never commits/i);
  const withoutRule = body.replace(/does not commit|never commits/gi, '');
  assert.ok(!/commit/i.test(withoutRule), 'commit appears only in the no-commit rule');
});

test('E19: spec-writer refusals show the exact rule and reload', () => {
  const { body } = splitWriter();
  assert.ok(body.includes('Bash(node *spec-tool.mjs" *)'));
  assert.ok(body.includes('/reload-plugins'));
  assert.match(body, /node "(<specTool>|[^"]*spec-tool[^"]*)" (summary|check)/);
});

test('E19: shipped spec texts never mention bypassPermissions (skill)', () => {
  assert.ok(!readWriter().includes('bypassPermissions'));
});

test('E19: spec-writer stays under 500 lines', () => {
  assert.ok(readWriter().split('\n').length < 500);
});

test('spec-author contract: absolute output, multiline last field, topic as given', () => {
  const { body } = splitAgent();
  const row = (name) => body.split('\n').find((l) => l.startsWith(`| \`${name}\``)) || '';
  assert.match(row('output'), /absolute path of the spec to write/);
  assert.match(row('ownerNote'), /last field, may span several lines to the end of the prompt/);
  assert.match(row('intake') || body.split('\n').find((l) => /^\| `topic`, `intake`/.test(l)) || '', /last field, may span several lines to the end of the prompt/);
  const topicRow = body.split('\n').find((l) => /^\| `topic`/.test(l)) || '';
  assert.match(topicRow, /used as given/);
  assert.match(topicRow, /E<n>/);
});

test('spec-author step 5 asks for the verify tag in both modes', () => {
  const { body } = splitAgent();
  const step = body.split('\n').find((l) => /^5\. /.test(l)) || '';
  assert.match(step, /\{verify: \.\.\.\}/);
  assert.match(step, /both modes/);
  assert.doesNotMatch(step, /in unattended mode they are identical/);
});

test('spec-author keeps ruling ids when merging an owner note', () => {
  const { body } = splitAgent();
  assert.match(body, /ruling ids/i);
  assert.match(body, /ownerNote/);
});

// ---- E36 T1: removedTests ----
function removedCheck(list) {
  const errors = [];
  const warnings = [];
  checkRemovedTests(list, (code, ref, message) => errors.push({ code, ref, message }), (code, ref, message) => warnings.push({ code, ref, message }), 'removedTests');
  return { errors, warnings };
}
const rt = (extra = {}) => ({ file: 'a.test.mjs', name: 'caso', why: 'motivo', ...extra });

test('E36 removedTests: accepts empty list and entries with or without gate', () => {
  for (const l of [[], [rt()], [rt({ gate: 'unit' })]]) {
    const r = removedCheck(l);
    assert.deepEqual([r.errors, r.warnings], [[], []]);
  }
});

test('E36 removedTests: field-type for bad list, entry, file, name, why, gate', () => {
  const bad = [
    'x',
    ['x'],
    [rt({ file: '' })],
    [rt({ name: 3 })],
    [rt({ why: '' })],
    [rt({ gate: 5 })],
  ];
  for (const l of bad) {
    const r = removedCheck(l);
    assert.ok(r.errors.length >= 1 && r.errors.every((e) => e.code === 'field-type'), JSON.stringify(l));
  }
});

test('E36 removedTests: removed-duplicate rules', () => {
  const codesOf = (l) => removedCheck(l).errors.map((e) => e.code);
  assert.deepEqual(codesOf([rt(), rt()]), ['removed-duplicate']);
  assert.deepEqual(codesOf([rt({ gate: 'g' }), rt({ gate: 'g' })]), ['removed-duplicate']);
  assert.deepEqual(codesOf([rt(), rt({ gate: 'g' })]), ['removed-duplicate']);
  assert.deepEqual(codesOf([rt({ gate: 'g' }), rt()]), ['removed-duplicate']);
  assert.deepEqual(codesOf([rt({ gate: 'g1' }), rt({ gate: 'g2' })]), []);
});

test('E36 removedTests: unknown key warns field-unknown', () => {
  const r = removedCheck([rt({ extra: 1 })]);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.warnings.map((w) => w.code), ['field-unknown']);
});

test('E36 removedTests: checkSpec with valid removedTests has no top-level warning', () => {
  const ok = checkSpec(mutate((d) => { d.removedTests = [rt()]; }));
  assert.ok(!ok.warnings.some((w) => w.code === 'field-unknown' && w.ref === 'removedTests'));
  assert.deepEqual(ok.errors, []);
  const bad = checkSpec(mutate((d) => { d.removedTests = 'x'; }));
  assert.ok(bad.errors.some((e) => e.code === 'field-type' && e.ref === 'removedTests'));
});

// ---- E125: load (check, emit e os três comandos git numa saída só) ----

function git(wt, ...args) {
  const r = spawnSync('git', ['-C', wt, '-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { encoding: 'utf8' });
  assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
}

const LOAD_REL = 'docs/plans/x/spec.md';

// Repositório temporário com o spec commitado numa subpasta.
function loadRepo(text = FIX()) {
  const wt = tmp();
  git(wt, 'init', '-q');
  const file = path.join(wt, ...LOAD_REL.split('/'));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  git(wt, 'add', LOAD_REL);
  git(wt, 'commit', '-q', '-m', 'spec');
  return { wt, file };
}

function runLoad(argv) {
  const r = runMain(['load', ...argv]);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, JSON.stringify(JSON.parse(r.stdout)) + '\n');
  return JSON.parse(r.stdout);
}

test('E125 AC2: spec-tool load devolve check, emit, blob, head e porcelain iguais aos comandos separados', () => {
  const { wt, file } = loadRepo();
  const j = runLoad([file, '--worktree', wt]);
  assert.deepEqual(Object.keys(j), ['tool', 'command', 'path', 'check', 'emit', 'blob', 'head', 'porcelain']);
  assert.equal(j.tool, 'spec-tool');
  assert.equal(j.command, 'load');
  assert.equal(j.path, file);
  const check = runMain(['check', file, '--json']);
  assert.deepEqual(j.check, { exit: check.status, out: JSON.parse(check.stdout) });
  const emit = runMain(['emit', file]);
  assert.deepEqual(j.emit, { exit: emit.status, out: JSON.parse(emit.stdout), errors: [] });
  assert.equal(j.blob, git(wt, 'rev-parse', `HEAD:${LOAD_REL}`));
  assert.equal(j.head, git(wt, 'rev-parse', 'HEAD'));
  assert.deepEqual(j.porcelain, { exit: 0, bytes: 0 });

  const withRoadmap = runLoad([file, '--roadmap', FIXTURE_ROADMAP, '--worktree', wt]);
  const check2 = runMain(['check', file, '--roadmap', FIXTURE_ROADMAP, '--json']);
  assert.deepEqual(withRoadmap.check, { exit: check2.status, out: JSON.parse(check2.stdout) });
  const emit2 = runMain(['emit', file, '--roadmap', FIXTURE_ROADMAP]);
  assert.deepEqual(withRoadmap.emit, { exit: emit2.status, out: JSON.parse(emit2.stdout), errors: [] });

  fs.writeFileSync(path.join(wt, 'solto.txt'), 'x');
  const dirty = runLoad([file, '--worktree', wt]);
  assert.equal(dirty.porcelain.exit, 0);
  assert.ok(dirty.porcelain.bytes > 0);
});

test('E125 AC2: spec-tool load com check reprovado deixa check.exit 1 e o JSON válido', () => {
  const { wt, file } = loadRepo(mutate((d) => { delete d.mode; }));
  const j = runLoad([file, '--worktree', wt]);
  assert.equal(j.check.exit, 1);
  assert.ok(j.check.out.errors.length > 0);
  assert.equal(j.emit.exit, 1);
  assert.equal(j.emit.out, null);
  assert.ok(j.emit.errors.some((l) => /^ERROR field-missing mode/.test(l)), JSON.stringify(j.emit.errors));
  assert.ok(j.emit.errors.every((l) => !l.includes('\n')));
  assert.equal(j.emit.errors.join('\n') + '\n', runMain(['emit', file]).stderr);
  assert.equal(spawnSync(process.execPath, [SCRIPT, 'load', file, '--worktree', wt], { encoding: 'utf8' }).status, 0);
});

test('E125 C2: spec-tool load de arquivo não commitado dá blob vazio', () => {
  const { wt } = loadRepo();
  const file = path.join(wt, 'novo.md');
  fs.writeFileSync(file, FIX());
  const j = runLoad([file, '--worktree', wt]);
  assert.equal(j.blob, '');
  assert.equal(j.head, git(wt, 'rev-parse', 'HEAD'));
  assert.equal(j.check.exit, 0);
  assert.equal(j.porcelain.exit, 0);
  assert.ok(j.porcelain.bytes > 0);
});

test('E125 AC2: spec-tool load sem --worktree, com --json ou com opção desconhecida sai 2', () => {
  const { wt, file } = loadRepo();
  for (const argv of [
    [file],
    [file, '--worktree'],
    ['--worktree', wt],
    [file, '--worktree', wt, '--json'],
    [file, '--worktree', wt, '--nope'],
  ]) {
    const r = runMain(['load', ...argv]);
    assert.equal(r.status, 2, JSON.stringify(argv));
    assert.equal(r.stdout, '');
    assert.ok(r.stderr.includes('node spec-tool.mjs load <spec.md> [--roadmap <pasta>] --worktree <wt>'), r.stderr);
  }
  assert.equal(runMain(['check', file, '--worktree', wt]).status, 2);
});

test('E125 AC2: spec-tool load de arquivo ilegível ou com --roadmap inválido sai 0 com check { exit: 2, out: null } e emit { exit: 2, out: null, errors: [mensagem] }', () => {
  const { wt, file } = loadRepo();
  const head = git(wt, 'rev-parse', 'HEAD');
  const missingFile = path.join(wt, 'nao-existe.md');
  const missingRoadmap = path.join(wt, 'nao-existe-roadmap');
  for (const [argv, target, blob] of [
    [[missingFile], missingFile, ''],
    [[file, '--roadmap', missingRoadmap], file, git(wt, 'rev-parse', `HEAD:${LOAD_REL}`)],
  ]) {
    const j = runLoad([...argv, '--worktree', wt]);
    const message = runMain(['emit', ...argv]).stderr.replace(/\n$/, '');
    assert.equal(j.path, target);
    assert.deepEqual(j.check, { exit: 2, out: null });
    assert.deepEqual(j.emit, { exit: 2, out: null, errors: [message] });
    assert.equal(j.blob, blob);
    assert.equal(j.head, head);
    assert.deepEqual(j.porcelain, { exit: 0, bytes: 0 });
  }
});
