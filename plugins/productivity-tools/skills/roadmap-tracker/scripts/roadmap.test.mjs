import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStatusSegments, parseStatus, decisionScope, blockLines, splitRow } from '../../../lib/roadmap-format.mjs';
import { splitLines, joinLines, serializeRow, applyEdits } from '../../../lib/roadmap-edit.mjs';
import { checkPureSource } from '../../../scripts/embed.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const validDir = path.join(here, 'fixtures', 'valid');
const stateLf = fs.readFileSync(path.join(validDir, 'state.md'), 'utf8').replace(/\r\n?/g, '\n');

test('parseStatusSegments separa segmentos, rótulo, palavra e nota', () => {
  assert.deepEqual(parseStatusSegments('piece 1: integrated (`abc1234`); piece 2: spec'), [
    { raw: 'piece 1: integrated (`abc1234`)', label: 'piece 1', word: 'integrated', note: '`abc1234`' },
    { raw: 'piece 2: spec', label: 'piece 2', word: 'spec', note: '' },
  ]);
  const b = parseStatusSegments('blocked (BLQ-2 (see log))')[0];
  assert.equal(b.word, 'blocked');
  assert.equal(b.note, 'BLQ-2 (see log)');
  assert.equal(b.label, '');
});

test('parseStatus mantém a saída anterior', () => {
  assert.deepEqual(parseStatus('piece 1: integrated (`abc1234`); piece 2: spec'), ['integrated', 'spec']);
  assert.deepEqual(parseStatus('blocked (BLQ-2 (see log))'), ['blocked']);
});

test('decisionScope', () => {
  assert.equal(decisionScope('X. Alcance: local.'), 'local');
  assert.equal(decisionScope('X. Scope: local'), 'local');
  assert.equal(decisionScope('X. Alcance: contrato.'), 'contract');
  assert.equal(decisionScope('local scope'), 'contract');
});

test('blockLines é igual em LF, CRLF com BOM e NFD fora do bloco', () => {
  const lf = stateLf;
  const crlf = '﻿' + stateLf.replace(/\n/g, '\r\n');
  const nfd = stateLf.replace('# State', '# Café');
  assert.notEqual(nfd, stateLf);
  const results = [lf, crlf, nfd].map((t) => ({
    t,
    panel: blockLines(t, 'panel'),
    blockers: blockLines(t, 'blockers'),
    pending: blockLines(t, 'pending'),
  }));
  for (const r of results.slice(1)) {
    assert.deepEqual(r.panel, results[0].panel);
    assert.deepEqual(r.blockers, results[0].blockers);
    assert.deepEqual(r.pending, results[0].pending);
  }
  for (const r of results) {
    assert.equal(r.panel.rows.length, 3);
    const raw = r.t.split(/\r\n|\r|\n/);
    assert.ok(raw[r.panel.rows[0]].startsWith('| E1 |'));
    assert.deepEqual(r.blockers.rows, []);
    assert.ok(raw[r.blockers.header].startsWith('| ID | Blocker |'));
    assert.equal(r.pending.items.length, 1);
    assert.equal(blockLines(r.t, 'nope'), null);
  }
});

test('blockLines: itens de lista com continuação', () => {
  const t = 'a\n<!-- roadmap:now -->\n1. um\n   cont\n2. dois\n<!-- /roadmap:now -->\n';
  const b = blockLines(t, 'now');
  assert.deepEqual(b.items, [{ start: 2, end: 3 }, { start: 4, end: 4 }]);
  assert.equal(b.open, 1);
  assert.equal(b.close, 5);
});

test('lib/roadmap-format.mjs continua puro', () => {
  const src = fs.readFileSync(path.join(here, '..', '..', '..', 'lib', 'roadmap-format.mjs'), 'utf8');
  assert.equal(checkPureSource(src, 'lib/roadmap-format.mjs'), null);
});

test('splitLines/joinLines são inversas exatas', () => {
  for (const x of ['a\r\nb\r\n', '\uFEFFa\nb', 'a\rb\r\n', '', 'só uma']) {
    assert.equal(joinLines(splitLines(x)), x);
  }
  assert.equal(splitLines('\uFEFFa\nb').bom, '\uFEFF');
});

test('applyEdits insertAfter mantém BOM e terminador CRLF', () => {
  assert.equal(
    applyEdits('\uFEFFh\r\nx\r\ny\r\n', [{ op: 'insertAfter', line: 1, text: 'n' }]),
    '\uFEFFh\r\nx\r\nn\r\ny\r\n',
  );
});

test('applyEdits não acrescenta terminador ao fim do arquivo', () => {
  assert.equal(applyEdits('h\nx\ny', [{ op: 'insertAfter', line: 2, text: 'n' }]), 'h\nx\ny\nn');
  assert.equal(applyEdits('h\nx\ny', [{ op: 'insertBefore', line: 2, text: 'n' }]), 'h\nx\nn\ny');
});

test('applyEdits replace mantém terminador próprio e linhas intocadas em NFD', () => {
  assert.equal(applyEdits('a\nb\r\nc\n', [{ op: 'replace', line: 1, text: 'B' }]), 'a\nB\r\nc\n');
  const nfd = 'Cafe\u0301';
  const out = applyEdits(`${nfd}\nb\n`, [{ op: 'replace', line: 1, text: 'B' }]);
  assert.equal(out, `${nfd}\nB\n`);
  assert.notEqual(out.slice(0, 5), 'Café');
});

test('applyEdits remove intervalo de item com continuação', () => {
  assert.equal(
    applyEdits('- a\n- b\n  cont\n- c\n', [{ op: 'remove', line: 1, end: 2 }]),
    '- a\n- c\n',
  );
});

test('applyEdits com várias edições equivale a aplicá-las de baixo para cima', () => {
  const raw = 'l0\nl1\nl2\nl3\nl4\nl5\nl6\n';
  const edits = [
    { op: 'remove', line: 5 },
    { op: 'insertBefore', line: 1, text: 'N' },
    { op: 'replace', line: 3, text: 'R' },
  ];
  let seq = raw;
  for (const e of [edits[0], edits[2], edits[1]]) seq = applyEdits(seq, [e]);
  assert.equal(applyEdits(raw, edits), seq);
  assert.equal(seq, 'l0\nN\nl1\nl2\nR\nl4\nl6\n');
});

test('serializeRow escapa, achata e normaliza; ida e volta com splitRow', () => {
  const cells = ['a|b', 'x\r\ny', 'Cafe\u0301'];
  assert.equal(serializeRow(cells), '| a\\|b | x y | Caf\u00e9 |');
  assert.deepEqual(splitRow(serializeRow(cells)), ['a|b', 'x y', 'Caf\u00e9']);
  const nested = ['(BLQ-2 (ver log))', '`c|d`'];
  assert.deepEqual(splitRow(serializeRow(nested)), nested);
});

test('lib/roadmap-edit.mjs é puro', () => {
  const src = fs.readFileSync(path.join(here, '..', '..', '..', 'lib', 'roadmap-edit.mjs'), 'utf8');
  assert.equal(checkPureSource(src, 'roadmap-edit'), null);
});

// ---------- CLI (Tarefa 3): núcleo e comandos de leitura ----------

import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { run, nextId, formatText } from './roadmap.mjs';
import { renderFiles, applyDefaults } from '../../roadmap-planner/scripts/scaffold.mjs';

const ROADMAP = path.join(here, 'roadmap.mjs');
const GIT_ID = ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false'];

function sh(cwd, ...args) {
  const r = spawnSync('git', [...GIT_ID, ...args], { cwd, encoding: 'utf8' });
  assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
}

// Copia fixtures/valid/ para base/roadmap (base é temporário e some no fim).
function makeFolder(t, { eol = '\n', bom = false, nfdLine = false, git = false, mutate = {} } = {}) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'roadmap-cli-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const dir = path.join(base, 'roadmap');
  fs.cpSync(validDir, dir, { recursive: true });
  for (const name of fs.readdirSync(dir).filter((n) => n.endsWith('.md'))) {
    let text = fs.readFileSync(path.join(dir, name), 'utf8').replace(/\r\n?/g, '\n');
    if (nfdLine && name === 'state.md') text = text.replace('# State', '# State Café');
    if (mutate[name]) text = mutate[name](text);
    text = text.replace(/\n/g, eol);
    if (bom && name === 'state.md') text = '﻿' + text;
    fs.writeFileSync(path.join(dir, name), text);
  }
  const shas = {};
  if (git) {
    sh(dir, 'init', '-q', '-b', 'main');
    sh(dir, 'add', '.');
    sh(dir, 'commit', '-q', '-m', 'init');
    shas.main = sh(dir, 'rev-parse', 'HEAD');
    sh(dir, 'checkout', '-q', '-b', 'side');
    sh(dir, 'commit', '-q', '--allow-empty', '-m', 'side');
    shas.side = sh(dir, 'rev-parse', 'HEAD');
    sh(dir, 'checkout', '-q', 'main');
  }
  return {
    base,
    dir,
    shas,
    read: (name) => fs.readFileSync(path.join(dir, name), 'utf8'),
    write: (name, text) => fs.writeFileSync(path.join(dir, name), text),
  };
}

const cli = (dir, ...args) => run([args[0], dir, ...args.slice(1), '--json']);
const spawnCli = (...args) => spawnSync(process.execPath, [ROADMAP, ...args], { encoding: 'utf8' });

function snapshot(dir) {
  const out = {};
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.name === '.git') continue;
      if (e.isDirectory()) walk(p);
      else out[path.relative(dir, p)] = fs.readFileSync(p).toString('base64');
    }
  };
  walk(dir);
  return out;
}

test('status lê o painel da fixture sem gravar', (t) => {
  const f = makeFolder(t);
  const before = snapshot(f.dir);
  const { exitCode, output } = cli(f.dir, 'status');
  assert.equal(exitCode, 0);
  assert.equal(output.tool, 'roadmap');
  assert.equal(output.command, 'status');
  assert.deepEqual(output.changed, []);
  assert.equal(output.result.panel.length, 3);
  assert.deepEqual(output.result.panel[0].segments[0], { label: '', word: 'spec', position: 2, note: '' });
  assert.equal(output.result.panel[0].id, 'E1');
  assert.equal(output.result.strategy.version, '1.0');
  assert.equal(output.result.now.length, 3);
  assert.equal(output.result.pending.length, 1);
  assert.deepEqual(output.result.blockers, []);
  assert.deepEqual(snapshot(f.dir), before);
});

test('status --deliverable E1 devolve só strategy, stateHeader e a linha do painel, sem gravar', (t) => {
  const f = makeFolder(t);
  const before = snapshot(f.dir);
  const full = cli(f.dir, 'status');
  const one = cli(f.dir, 'status', '--deliverable', 'E1');
  assert.equal(one.exitCode, 0);
  assert.deepEqual(Object.keys(one.output.result).sort(), ['panel', 'stateHeader', 'strategy']);
  assert.equal(one.output.result.panel.length, 1);
  assert.deepEqual(one.output.result.panel[0], full.output.result.panel.find((p) => p.id === 'E1'));
  assert.deepEqual(one.output.changed, []);
  assert.deepEqual(snapshot(f.dir), before);
});

test('status --deliverable de id fora do painel: deliverable-unknown, exit 1', (t) => {
  const f = makeFolder(t);
  const before = snapshot(f.dir);
  const r = cli(f.dir, 'status', '--deliverable', 'E99');
  assert.equal(r.exitCode, 1);
  assert.equal(r.output.errors[0].code, 'deliverable-unknown');
  assert.deepEqual(snapshot(f.dir), before);
});

test('contrato: status --deliverable E99 recusa com JSON tool roadmap, summary.exitCode 1 e sem result.panel', (t) => {
  const f = makeFolder(t);
  const r = cli(f.dir, 'status', '--deliverable', 'E99');
  assert.equal(r.output.tool, 'roadmap');
  assert.equal(r.output.summary.exitCode, 1);
  assert.equal(r.output.errors[0].code, 'deliverable-unknown');
  assert.equal(r.output.result && r.output.result.panel, undefined);
});

test('status --deliverable malformado sai 2 (usage)', (t) => {
  const f = makeFolder(t);
  for (const bad of ['-', 'X1']) {
    const r = cli(f.dir, 'status', '--deliverable', bad);
    assert.equal(r.exitCode, 2, bad);
    assert.equal(r.output.errors[0].code, 'usage', bad);
  }
});

test('regressão: status completo passa de 30000 bytes e com --deliverable fica abaixo de 2000', (t) => {
  const f = makeFolder(t, {
    mutate: {
      'state.md': (text) => text.replace(
        '- (owner) Confirm the storage choice.\n',
        '- (owner) Confirm the storage choice.\n' + Array.from({ length: 90 }, (_, i) => `- (owner) item ${i} ${'x'.repeat(330)}`).join('\n') + '\n',
      ),
    },
  });
  const full = spawnCli('status', f.dir, '--json');
  assert.equal(full.status, 0, full.stderr);
  assert.ok(Buffer.byteLength(full.stdout) > 30000, `full ${Buffer.byteLength(full.stdout)}`);
  const one = spawnCli('status', f.dir, '--deliverable', 'E1', '--json');
  assert.equal(one.status, 0, one.stderr);
  assert.ok(Buffer.byteLength(one.stdout) < 2000, `one ${Buffer.byteLength(one.stdout)}`);
});

function maxIn(dir, strategy, re) {
  let max = 0;
  const files = Object.keys(snapshot(dir)).map((n) => path.join(dir, n));
  for (const file of [...files, strategy]) {
    for (const m of fs.readFileSync(file, 'utf8').matchAll(re)) max = Math.max(max, Number(m[1]));
  }
  return max;
}

test('brief resume a pasta e calcula os próximos identificadores', (t) => {
  const f = makeFolder(t);
  const strategy = path.join(f.dir, 'strategy.md');
  const { exitCode, output } = cli(f.dir, 'brief');
  assert.equal(exitCode, 0);
  const pad = (n, w) => String(n).padStart(w, '0');
  assert.deepEqual(output.result.nextIds, {
    DEC: 'DEC-002',
    BLQ: 'BLQ-1',
    REQ: `REQ-${pad(maxIn(f.dir, strategy, /\bREQ-(\d+)\b/g) + 1, 3)}`,
    SRC: `SRC-${pad(maxIn(f.dir, strategy, /\bSRC-(\d+)\b/g) + 1, 2)}`,
    E: `E${maxIn(f.dir, strategy, /\bE(\d+)\b/g) + 1}`,
  });
  assert.equal(output.result.checker.errors, 0);
  assert.equal(output.result.formatVersion, 1);
  assert.deepEqual(output.result.deliverablesByStatus, { spec: ['E1'], 'not-started': ['E2', 'E3'] });
  assert.equal(output.result.pendingCount, 1);
  assert.deepEqual(output.result.openBlockers, []);
});

test('next-id varre qualquer arquivo da pasta, não só os acompanhados', (t) => {
  const f = makeFolder(t);
  fs.mkdirSync(path.join(f.dir, 'notes'));
  fs.writeFileSync(path.join(f.dir, 'notes', 'extra.txt'), 'um bloqueio antigo: BLQ-7\n');
  assert.equal(cli(f.dir, 'next-id', 'BLQ').output.result.id, 'BLQ-8');
  assert.equal(nextId(f.dir, path.join(f.dir, 'strategy.md'), 'DEC'), 'DEC-002');
  assert.equal(cli(f.dir, 'next-id', 'XYZ').exitCode, 2);
  assert.equal(cli(f.dir, 'next-id').exitCode, 2);
});

test('next-id lê a estratégia fora da pasta', (t) => {
  const f = makeFolder(t);
  const outside = path.join(f.base, 'strategy.md');
  fs.writeFileSync(outside, `${fs.readFileSync(path.join(f.dir, 'strategy.md'), 'utf8')}\nBLQ-9 fechado.\n`);
  fs.rmSync(path.join(f.dir, 'strategy.md'));
  const cfgFile = path.join(f.dir, 'roadmap.config.json');
  const cfg = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
  cfg.strategy = '../strategy.md';
  fs.writeFileSync(cfgFile, JSON.stringify(cfg, null, 2));
  const { exitCode, output } = cli(f.dir, 'next-id', 'BLQ');
  assert.equal(exitCode, 0, JSON.stringify(output.errors));
  assert.equal(output.result.id, 'BLQ-10');
});

test('pending-decisions lista decisão do executor pendente com alcance', (t) => {
  const row = '| DEC-002 | 2026-01-03 | E2 | Use SQLite. Scope: contract. | - | - | - | executor | pending |';
  const f = makeFolder(t, {
    mutate: { 'decisions.md': (x) => x.replace('<!-- /roadmap:decisions -->', `${row}\n<!-- /roadmap:decisions -->`) },
  });
  const { exitCode, output } = cli(f.dir, 'pending-decisions');
  assert.equal(exitCode, 0);
  assert.equal(output.result.decisions.length, 1);
  const d = output.result.decisions[0];
  assert.equal(d.id, 'DEC-002');
  assert.equal(d.deliverable, 'E2');
  assert.equal(d.scope, 'contract');
  assert.equal(d.released, false);
  assert.equal(cli(f.dir, 'brief').output.result.pendingDecisions[0].id, 'DEC-002');
});

test('pending-decisions: Entregável "-" conta como liberada quando algum entregável do painel está liberado (DEC-198)', (t) => {
  const row = '| DEC-002 | 2026-01-03 | - | Use SQLite. Scope: contract. | - | - | - | executor | pending |';
  const mutate = (extra) => ({
    'decisions.md': (x) => x.replace('<!-- /roadmap:decisions -->', `${row}
<!-- /roadmap:decisions -->`),
    ...extra,
  });
  const a = makeFolder(t, { mutate: mutate() });
  assert.equal(cli(a.dir, 'pending-decisions').output.result.decisions[0].released, false);
  const b = makeFolder(t, {
    mutate: mutate({ 'state.md': (x) => x.replace('| E1 | spec | `docs/spec-e1.md` |', '| E1 | released | `docs/spec-e1.md` abc1234def |') }),
  });
  assert.equal(cli(b.dir, 'pending-decisions').output.result.decisions[0].released, true);
});

test('verify-commit separa existência e integração', (t) => {
  const f = makeFolder(t, { git: true });
  const main = cli(f.dir, 'verify-commit', f.shas.main);
  assert.equal(main.exitCode, 0);
  assert.equal(main.output.result.exists, true);
  assert.equal(main.output.result.integrated, true);
  const side = cli(f.dir, 'verify-commit', f.shas.side);
  assert.equal(side.output.result.exists, true);
  assert.equal(side.output.result.integrated, false);
  const none = cli(f.dir, 'verify-commit', '0000000');
  assert.equal(none.exitCode, 0);
  assert.equal(none.output.result.exists, false);
  assert.equal(none.output.result.integrated, false);
});

test('E114 AC3: verify-commit devolve em containing as branches e tags que contêm o commit', (t) => {
  const f = makeFolder(t, { git: true });
  sh(f.dir, 'tag', 'fab-tag', f.shas.side);
  const main = cli(f.dir, 'verify-commit', f.shas.main).output.result;
  assert.ok(Array.isArray(main.containing), JSON.stringify(main));
  assert.ok(main.containing.includes('main') && main.containing.includes('side'), JSON.stringify(main.containing));
  const side = cli(f.dir, 'verify-commit', f.shas.side).output.result;
  assert.ok(side.containing.includes('side'), JSON.stringify(side.containing));
  assert.ok(side.containing.includes('fab-tag'), JSON.stringify(side.containing));
  assert.ok(!side.containing.includes('main'), JSON.stringify(side.containing));
  assert.deepEqual(side.refs, ['main']);
  const none = cli(f.dir, 'verify-commit', '0000000');
  assert.equal(none.exitCode, 0);
  assert.equal(none.output.result.exists, false);
  assert.equal(none.output.result.integrated, false);
  assert.deepEqual(none.output.result.containing, []);
});

test('sem git: leitura funciona com aviso no-git e verify-commit não é erro', (t) => {
  const f = makeFolder(t);
  const st = cli(f.dir, 'status');
  assert.equal(st.exitCode, 0);
  assert.ok(st.output.warnings.some((w) => w.code === 'no-git'));
  const v = cli(f.dir, 'verify-commit', 'abcdef1');
  assert.equal(v.exitCode, 0);
  assert.equal(v.output.result.exists, null);
  assert.equal(v.output.result.integrated, null);
  assert.equal(v.output.result.containing, null);
  assert.ok(v.output.result.reason);
  assert.ok(v.output.warnings.some((w) => w.code === 'no-git'));
});

test('uso inválido sai 2 sem alterar a pasta', (t) => {
  const f = makeFolder(t);
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'roadmap-cli-'));
  t.after(() => fs.rmSync(empty, { recursive: true, force: true }));
  const before = snapshot(f.dir);
  const cases = [
    [cli(f.dir, 'nope'), 'usage'],
    [cli(f.dir, 'status', '--bogus', 'x'), 'usage'],
    [run(['status', empty, '--json']), 'not-found'],
    [run(['log', f.dir, '--what']), 'usage'],
    [cli(f.dir, 'status', '--date', '2026-13-40'), 'usage'],
  ];
  for (const [r, code] of cases) {
    assert.equal(r.exitCode, 2);
    assert.equal(r.output.errors[0].code, code);
    assert.equal(r.output.summary.exitCode, 2);
    assert.deepEqual(r.output.changed, []);
  }
  assert.deepEqual(snapshot(f.dir), before);
  assert.deepEqual(snapshot(empty), {});
});

test('formatVersion maior que o do plugin: format-newer, exit 1', (t) => {
  const f = makeFolder(t);
  const cfgFile = path.join(f.dir, 'roadmap.config.json');
  const cfg = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
  cfg.formatVersion = 99;
  fs.writeFileSync(cfgFile, JSON.stringify(cfg, null, 2));
  const r = cli(f.dir, 'status');
  assert.equal(r.exitCode, 1);
  assert.equal(r.output.errors[0].code, 'format-newer');
});

test('processo: status em texto e em JSON, mesmo código de saída', (t) => {
  const f = makeFolder(t);
  const txt = spawnCli('status', f.dir);
  assert.equal(txt.status, 0, txt.stderr);
  const last = txt.stdout.trim().split('\n').pop();
  assert.match(last, /^roadmap status: changed 0 file\(s\), 0 error\(s\), \d+ warning\(s\)$/);
  const js = spawnCli('status', f.dir, '--json');
  assert.equal(js.status, 0, js.stderr);
  assert.equal(JSON.parse(js.stdout).tool, 'roadmap');
  assert.equal(spawnCli('status', f.dir, '--bogus').status, 2);
  assert.equal(spawnCli('status', f.dir, '--bogus', '--json').status, 2);
});

test('processo: --help lista os 19 comandos', () => {
  const r = spawnCli('--help');
  assert.equal(r.status, 0, r.stderr);
  const names = ['status', 'brief', 'next-id', 'pending-decisions', 'verify-commit', 'log', 'set-status', 'integrate',
    'block-open', 'block-close', 'prune', 'refresh-checker', 'add-decision', 'add-pending', 'inflight-add',
    'inflight-remove', 'ratify', 'reject', 'close-from-state'];
  assert.equal(names.length, 19);
  for (const n of names) assert.ok(r.stdout.includes(n), n);
});

// ---------- CLI (Tarefa 4): transação de escrita, log, set-status, integrate ----------

const lineSplit = (s) => s.split(/\r\n|\r|\n/);

// Linhas de `after` menos as de `before`: devem ser exatamente as linhas inseridas/trocadas.
function lineDiff(before, after) {
  const b = lineSplit(before);
  const a = lineSplit(after);
  let i = 0;
  while (i < b.length && i < a.length && b[i] === a[i]) i++;
  let j = 0;
  while (j < b.length - i && j < a.length - i && b[b.length - 1 - j] === a[a.length - 1 - j]) j++;
  return { removed: b.slice(i, b.length - j), added: a.slice(i, a.length - j) };
}

const refused = (r, code, exit = 1) => {
  assert.equal(r.exitCode, exit, JSON.stringify(r.output.errors));
  assert.equal(r.output.errors[0].code, code);
  assert.deepEqual(r.output.changed, []);
  assert.equal(r.output.summary.exitCode, exit);
};

test('log insere a linha no lugar da data, com crase na evidência', (t) => {
  const f = makeFolder(t);
  const before = f.read('log.md');
  const r = cli(f.dir, 'log', '--deliverable', 'E1', '--what', 'Spec written', '--evidence', 'docs/spec-e1.md', '--date', '2026-01-03');
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  assert.deepEqual(r.output.changed, ['log.md']);
  const d = lineDiff(before, f.read('log.md'));
  assert.deepEqual(d.removed, []);
  assert.deepEqual(d.added, ['| 2026-01-03 | E1 | Spec written | `docs/spec-e1.md` |']);
  const lines = lineSplit(f.read('log.md'));
  assert.equal(lines.indexOf(d.added[0]), lines.findIndex((l) => l.startsWith('| 2026-01-02')) - 1);
  // data mais antiga: entra antes da linha de 2026-01-01
  const r2 = cli(f.dir, 'log', '--deliverable', '-', '--what', 'Earlier note', '--evidence', '`strategy.md`', '--date', '2026-01-01');
  assert.equal(r2.exitCode, 0, JSON.stringify(r2.output.errors));
  const l2 = lineSplit(f.read('log.md'));
  const iNew = l2.findIndex((l) => l.includes('Earlier note'));
  const iOld = l2.findIndex((l) => l.includes('Roadmap created'));
  assert.equal(iNew, iOld - 1);
  assert.ok(l2[iNew].includes('`strategy.md`') && !l2[iNew].includes('``'));
});

test('log recusa frase banida, célula longa e evidência vazia sem gravar', (t) => {
  const f = makeFolder(t);
  const before = snapshot(f.dir);
  refused(cli(f.dir, 'log', '--deliverable', 'E1', '--evidence', 'x.md', '--what', 'see this commit'), 'banned-phrase');
  refused(cli(f.dir, 'log', '--deliverable', 'E1', '--evidence', 'x.md', '--what', 'a'.repeat(301)), 'cell-too-long');
  refused(cli(f.dir, 'log', '--deliverable', 'E1', '--what', 'ok', '--evidence', ''), 'evidence-missing');
  assert.deepEqual(snapshot(f.dir), before);
});

test('log com tabela vazia insere depois do separador', (t) => {
  const f = makeFolder(t, {
    mutate: { 'log.md': (x) => x.replace(/^\| 2026.*\n/gm, '') },
  });
  const r = cli(f.dir, 'log', '--deliverable', 'E1', '--what', 'First', '--evidence', 'a.md', '--date', '2026-02-01');
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  const l = lineSplit(f.read('log.md'));
  assert.equal(l[l.findIndex((x) => x.startsWith('|---')) + 1], '| 2026-02-01 | E1 | First | `a.md` |');
});

// A SHA só existe depois do git init: grava a linha E2 por cima da pasta já commitada.
function withSegmentedE2(t, opts = {}) {
  const f = makeFolder(t, { git: true, ...opts });
  const sha = f.shas.main;
  const eol = opts.eol || '\n';
  const text = f.read('state.md').replace(/\r\n/g, '\n').replace(
    '| E2 | not-started | - | Wait for E1 |',
    `| E2 | piece 1: integrated (\`${sha}\`); piece 2: spec | \`${sha}\` | Plan piece 2 |`,
  );
  f.write('state.md', (opts.bom ? '﻿' : '') + text.replace(/^﻿/, '').replace(/\n/g, eol));
  return f;
}

test('AC3: status anterior e linha segmentada sem --piece são recusados sem alterar bytes', (t) => {
  const f = withSegmentedE2(t);
  const before = snapshot(f.dir);
  refused(cli(f.dir, 'set-status', 'E2', 'spec', '--piece', 'piece 1'), 'status-backward');
  assert.deepEqual(snapshot(f.dir), before);
  refused(cli(f.dir, 'set-status', 'E2', 'plan'), 'segment-required');
  assert.deepEqual(snapshot(f.dir), before);
  assert.equal(spawnCli('set-status', f.dir, 'E2', 'spec', '--piece', 'piece 1', '--json').status, 1);
  assert.equal(spawnCli('set-status', f.dir, 'E2', 'spec', '--piece', 'piece 1').status, 1);
  assert.deepEqual(snapshot(f.dir), before);
});

test('set-status troca só o segmento pedido e junta a evidência; repetir é no-op', (t) => {
  const f = withSegmentedE2(t);
  const before = f.read('state.md');
  const r = cli(f.dir, 'set-status', 'E2', 'plan', '--piece', 'piece 2', '--evidence', 'docs/plan.md');
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  assert.deepEqual(r.output.changed, ['state.md']);
  const d = lineDiff(before, f.read('state.md'));
  assert.equal(d.removed.length, 1);
  assert.equal(d.added.length, 1);
  assert.equal(d.added[0], `| E2 | piece 1: integrated (\`${f.shas.main}\`); piece 2: plan | \`${f.shas.main}\`, \`docs/plan.md\` | Plan piece 2 |`);
  const after = f.read('state.md');
  const again = cli(f.dir, 'set-status', 'E2', 'plan', '--piece', 'piece 2', '--evidence', 'docs/plan.md');
  assert.equal(again.exitCode, 0);
  assert.deepEqual(again.output.changed, []);
  assert.equal(f.read('state.md'), after);
  // rótulo novo acrescenta segmento; --next troca o próximo passo
  const r3 = cli(f.dir, 'set-status', 'E2', 'spec', '--piece', 'piece 3', '--next', 'Draft piece 3');
  assert.equal(r3.exitCode, 0, JSON.stringify(r3.output.errors));
  assert.match(f.read('state.md'), /piece 2: plan; piece 3: spec \| `[0-9a-f]+`, `docs\/plan.md` \| Draft piece 3 \|/);
});

test('set-status para integrado confere a SHA na ancestralidade', (t) => {
  const f = makeFolder(t, { git: true });
  const before = snapshot(f.dir);
  refused(cli(f.dir, 'set-status', 'E1', 'integrated', '--evidence', f.shas.side), 'sha-not-integrated');
  refused(cli(f.dir, 'set-status', 'E1', 'integrated', '--evidence', '1234567'), 'sha-missing');
  refused(cli(f.dir, 'set-status', 'E1', 'blocked'), 'status-not-allowed');
  refused(cli(f.dir, 'set-status', 'E1', 'nonsense'), 'status-not-allowed');
  refused(cli(f.dir, 'set-status', 'E9', 'plan'), 'not-found');
  assert.deepEqual(snapshot(f.dir), before);
  const ok = cli(f.dir, 'set-status', 'E1', 'integrated', '--evidence', f.shas.main);
  assert.equal(ok.exitCode, 0, JSON.stringify(ok.output.errors));
  assert.match(f.read('state.md'), new RegExp(`\\| E1 \\| integrated \\| \`docs/spec-e1.md\`, \`${f.shas.main}\` \\|`));
});

test('set-status para integrado sem git recusa e não grava (Foco 4)', (t) => {
  const f = makeFolder(t);
  const before = snapshot(f.dir);
  const r = cli(f.dir, 'set-status', 'E1', 'integrated', '--evidence', 'abcdef1');
  assert.equal(r.exitCode, 1);
  assert.ok(['git-unavailable', 'sha-not-integrated'].includes(r.output.errors[0].code));
  assert.deepEqual(snapshot(f.dir), before);
});

test('set-status mantém nota aninhada com barra escapada byte a byte (Foco 1)', (t) => {
  const f = makeFolder(t, {
    mutate: { 'state.md': (x) => x.replace('| E1 | spec |', '| E1 | spec (draft (v2) \\| wip) |') },
  });
  const before = f.read('state.md');
  const r = cli(f.dir, 'set-status', 'E1', 'plan');
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  const d = lineDiff(before, f.read('state.md'));
  assert.deepEqual(d.added, ['| E1 | plan (draft (v2) \\| wip) | `docs/spec-e1.md` | Write the plan |']);
});

test('set-status não mexe em segmento bloqueado', (t) => {
  const f = makeFolder(t, {
    mutate: { 'state.md': (x) => x.replace('| E3 | not-started |', '| E3 | blocked (BLQ-1) |') },
  });
  refused(cli(f.dir, 'set-status', 'E3', 'spec'), 'segment-locked');
});

test('integrate vira só as linhas na-branch cuja SHA já entrou, e registra um log', (t) => {
  const f = makeFolder(t, { git: true });
  const st = f.read('state.md')
    .replace('| E1 | spec | `docs/spec-e1.md` |', `| E1 | on-branch | \`${f.shas.main}\` |`)
    .replace('| E3 | not-started | - |', `| E3 | on-branch | \`${f.shas.side}\` |`);
  f.write('state.md', st);
  const logBefore = f.read('log.md');
  const r = cli(f.dir, 'integrate', '--sha', f.shas.main, '--date', '2026-01-04');
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  assert.deepEqual(r.output.changed, ['state.md', 'log.md']);
  assert.deepEqual(r.output.result.integrated, ['E1']);
  const d = lineDiff(st, f.read('state.md'));
  assert.deepEqual(d.added, [`| E1 | integrated | \`${f.shas.main}\` | Write the plan |`]);
  const ld = lineDiff(logBefore, f.read('log.md'));
  assert.equal(ld.added.length, 1);
  assert.match(ld.added[0], /^\| 2026-01-04 \| E1 \| E1 integrated into main via release\/sample \|/);
  const stAfter = f.read('state.md');
  const logAfter = f.read('log.md');
  const again = cli(f.dir, 'integrate', '--sha', f.shas.main, '--date', '2026-01-04');
  assert.equal(again.exitCode, 0);
  assert.deepEqual(again.output.changed, []);
  assert.equal(f.read('state.md'), stAfter);
  assert.equal(f.read('log.md'), logAfter);
  refused(cli(f.dir, 'integrate', '--sha', f.shas.side), 'sha-not-integrated');
});

test('integrate --only filtra e sem git recusa', (t) => {
  const f = makeFolder(t, { git: true });
  f.write('state.md', f.read('state.md')
    .replace('| E1 | spec | `docs/spec-e1.md` |', `| E1 | on-branch | \`${f.shas.main}\` |`)
    .replace('| E2 | not-started | - |', `| E2 | on-branch | \`${f.shas.main}\` |`));
  const r = cli(f.dir, 'integrate', '--sha', f.shas.main, '--only', 'E2');
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  assert.deepEqual(r.output.result.integrated, ['E2']);
  const g = makeFolder(t);
  refused(cli(g.dir, 'integrate', '--sha', 'abcdef1'), 'git-unavailable');
});

// Célula de evidência (coluna 3) da linha do painel.
const evidenceOf = (f, id) => splitRow(lineSplit(f.read('state.md')).find((l) => l.startsWith(`| ${id} |`)))[2];
const okRun = (r) => {
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  return r;
};

test('evidência: o SHA completo de um commit já citado curto não entra de novo', (t) => {
  const f = makeFolder(t, { git: true });
  const short = f.shas.main.slice(0, 7);
  okRun(cli(f.dir, 'set-status', 'E1', 'plan', '--evidence', short));
  const cell = `\`docs/spec-e1.md\`, \`${short}\``;
  assert.equal(evidenceOf(f, 'E1'), cell);
  const after = f.read('state.md');
  const again = okRun(cli(f.dir, 'set-status', 'E1', 'plan', '--evidence', f.shas.main));
  assert.equal(evidenceOf(f, 'E1'), cell);
  assert.deepEqual(again.output.changed, []);
  assert.equal(f.read('state.md'), after);
});

test('evidência: ordem inversa e as duas formas na mesma chamada deixam só a que entrou primeiro', (t) => {
  const f = makeFolder(t, { git: true });
  const full = f.shas.main;
  const short = full.slice(0, 7);
  okRun(cli(f.dir, 'set-status', 'E1', 'plan', '--evidence', full));
  const again = okRun(cli(f.dir, 'set-status', 'E1', 'plan', '--evidence', short));
  assert.equal(evidenceOf(f, 'E1'), `\`docs/spec-e1.md\`, \`${full}\``);
  assert.deepEqual(again.output.changed, []);
  okRun(cli(f.dir, 'set-status', 'E2', 'spec', '--evidence', short, '--evidence', full));
  assert.equal(evidenceOf(f, 'E2'), `\`${short}\``);
  okRun(cli(f.dir, 'set-status', 'E3', 'spec', '--evidence', full, '--evidence', short));
  assert.equal(evidenceOf(f, 'E3'), `\`${full}\``);
});

test('C3: integrate com o SHA completo não repete o SHA curto da célula', (t) => {
  const f = makeFolder(t, { git: true });
  const short = f.shas.main.slice(0, 7);
  f.write('state.md', f.read('state.md').replace('| E1 | spec | `docs/spec-e1.md` |', `| E1 | on-branch | \`${short}\` |`));
  const r = okRun(cli(f.dir, 'integrate', '--sha', f.shas.main, '--date', '2026-01-04'));
  assert.deepEqual(r.output.result.integrated, ['E1']);
  assert.match(f.read('state.md'), /\| E1 \| integrated \|/);
  assert.equal(evidenceOf(f, 'E1'), `\`${short}\``);
});

test('C4: célula com traço recebe o SHA e o traço some', (t) => {
  const f = makeFolder(t, { git: true });
  assert.equal(evidenceOf(f, 'E2'), '-');
  okRun(cli(f.dir, 'set-status', 'E2', 'spec', '--evidence', f.shas.main));
  assert.equal(evidenceOf(f, 'E2'), `\`${f.shas.main}\``);
});

test('evidência: commits diferentes ficam os dois e um caminho não se repete', (t) => {
  const f = makeFolder(t, { git: true });
  const main = f.shas.main;
  const side = f.shas.side.slice(0, 7);
  okRun(cli(f.dir, 'set-status', 'E1', 'plan',
    '--evidence', main, '--evidence', side, '--evidence', 'docs/plan.md', '--evidence', 'docs/plan.md', '--evidence', 'docs/spec-e1.md'));
  assert.equal(evidenceOf(f, 'E1'), `\`docs/spec-e1.md\`, \`${main}\`, \`${side}\`, \`docs/plan.md\``);
});

test('garantia: erro de checker novo recusa e nada é gravado', (t) => {
  const f = makeFolder(t);
  const before = snapshot(f.dir);
  const r = cli(f.dir, 'set-status', 'E1', 'plan', '--next', 'x'.repeat(301));
  refused(r, 'checker-errors');
  assert.match(r.output.errors[0].message, /cell-limit/);
  assert.deepEqual(snapshot(f.dir), before);
});

test('garantia: arquivo alterado entre leitura e gravação dá concurrent-change', (t) => {
  const f = makeFolder(t);
  const hook = (file) => fs.appendFileSync(file, 'x');
  const before = f.read('state.md');
  const r = run(['set-status', f.dir, 'E1', 'plan', '--json'], { hooks: { beforeWrite: hook } });
  refused(r, 'concurrent-change');
  assert.equal(f.read('state.md'), `${before}x`);
  assert.deepEqual(fs.readdirSync(f.dir).filter((n) => n.includes('.tmp-')), []);
});

test('garantia: arquivo alterado entre o carregamento e a leitura bruta dá concurrent-change', (t) => {
  const f = makeFolder(t);
  const hook = () => f.write('state.md', f.read('state.md').replace('Wait for E1', 'CONCURRENT NEXT STEP'));
  const r = run(['set-status', f.dir, 'E2', 'spec', '--evidence', 'docs/s.md', '--json'], { hooks: { afterLoad: hook } });
  refused(r, 'concurrent-change');
  assert.match(f.read('state.md'), /CONCURRENT NEXT STEP/);
  assert.deepEqual(r.output.changed, []);
});

test('set-status recusa --piece com separador, dois-pontos ou parênteses', (t) => {
  const f = makeFolder(t);
  const before = snapshot(f.dir);
  for (const bad of ['piece 3: discarded; piece 4', 'a;b', 'a:b', 'a(b', 'a)b']) {
    refused(cli(f.dir, 'set-status', 'E1', 'spec', '--piece', bad), 'usage', 2);
  }
  assert.deepEqual(snapshot(f.dir), before);
});

test('set-status recusa --note com ponto e vírgula ou parêntese de fechamento', (t) => {
  const f = makeFolder(t);
  const before = snapshot(f.dir);
  for (const bad of ['x); discarded (y', 'a;b', 'a)b']) {
    refused(cli(f.dir, 'set-status', 'E1', 'plan', '--note', bad), 'usage', 2);
  }
  assert.deepEqual(snapshot(f.dir), before);
});

test('garantia: format-newer em comando de escrita sai 1 sem gravar', (t) => {
  const f = makeFolder(t);
  const cfgFile = path.join(f.dir, 'roadmap.config.json');
  const cfg = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
  cfg.formatVersion = 99;
  fs.writeFileSync(cfgFile, JSON.stringify(cfg, null, 2));
  const before = snapshot(f.dir);
  refused(cli(f.dir, 'set-status', 'E1', 'plan'), 'format-newer');
  refused(cli(f.dir, 'log', '--deliverable', 'E1', '--what', 'x', '--evidence', 'y'), 'format-newer');
  assert.deepEqual(snapshot(f.dir), before);
});

for (const [name, opts] of [['LF', {}], ['CRLF com BOM e NFD', { eol: '\r\n', bom: true, nfdLine: true }]]) {
  test(`bytes fora das linhas tocadas ficam iguais (${name})`, (t) => {
    const f = withSegmentedE2(t, opts);
    const raw = Object.fromEntries(['state.md', 'log.md', 'decisions.md'].map((n) => [n, fs.readFileSync(path.join(f.dir, n))]));
    const cmds = [
      ['log', '--deliverable', 'E1', '--what', 'Note', '--evidence', 'a.md', '--date', '2026-01-05'],
      ['set-status', 'E2', 'plan', '--piece', 'piece 2', '--evidence', 'docs/plan.md'],
    ];
    for (const c of cmds) {
      const r = cli(f.dir, ...c);
      assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
    }
    assert.equal(cli(f.dir, 'brief').output.result.checker.errors, 0);
    const state = fs.readFileSync(path.join(f.dir, 'state.md'));
    const log = fs.readFileSync(path.join(f.dir, 'log.md'));
    const eol = opts.eol || '\n';
    const keep = (buf, drop) => buf.toString('utf8').split(eol).filter((l) => !drop(l)).join(eol);
    assert.equal(keep(state, (l) => l.startsWith('| E2 |')), keep(raw['state.md'], (l) => l.startsWith('| E2 |')));
    assert.equal(keep(log, (l) => l.includes('| Note |')), raw['log.md'].toString('utf8'));
    assert.equal(Buffer.compare(fs.readFileSync(path.join(f.dir, 'decisions.md')), raw['decisions.md']), 0);
    if (opts.bom) assert.equal(state.subarray(0, 3).toString('hex'), 'efbbbf');
    if (opts.eol) {
      assert.equal(state.toString('utf8').replace(/\r\n/g, '').includes('\n'), false);
      assert.equal(log.toString('utf8').replace(/\r\n/g, '').includes('\n'), false);
    }
  });
}

// ---------- CLI (Tarefa 5): bloqueios, prune e refresh-checker ----------

const readChecker = () => fs.readFileSync(path.join(here, 'check-roadmap.mjs'));
const pluginVersion = /^\/\/ check-roadmap (\d+\.\d+\.\d+)/.exec(readChecker().toString('utf8'))[1];
const DONOT = (items) => (x) => x.replace('<!-- /roadmap:inflight -->\n', `<!-- /roadmap:inflight -->\n\n## Do not do now\n\n<!-- roadmap:donot -->\n${items.join('\n')}\n<!-- /roadmap:donot -->\n`);

function allFilesText(dir) {
  return Object.values(snapshot(dir)).map((b) => Buffer.from(b, 'base64').toString('utf8')).join('\n');
}

test('block-open grava bloqueio, status bloqueado, restauração e log', (t) => {
  const f = makeFolder(t);
  const st = f.read('state.md');
  const lg = f.read('log.md');
  const r = cli(f.dir, 'block-open', '--what', 'Vendor API down', '--affects', 'E1', '--unblocks', 'vendor answers', '--since', '2026-01-05', '--date', '2026-01-05');
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  assert.equal(r.output.result.id, 'BLQ-1');
  assert.deepEqual(r.output.changed, ['state.md', 'log.md']);
  const bl = lineSplit(st);
  const al = lineSplit(f.read('state.md'));
  const d = { removed: bl.filter((l) => !al.includes(l)), added: al.filter((l) => !bl.includes(l)) };
  assert.deepEqual(d.removed, ['| E1 | spec | `docs/spec-e1.md` | Write the plan |']);
  assert.equal(d.added.length, 2);
  assert.ok(d.added.includes('| E1 | blocked (BLQ-1) | `docs/spec-e1.md` | Write the plan |'));
  const row = d.added.find((l) => l.startsWith('| BLQ-1 |'));
  assert.ok(row.endsWith('restores E1 to spec |'), row);
  assert.ok(row.includes('| 2026-01-05 |'));
  const ld = lineDiff(lg, f.read('log.md'));
  assert.equal(ld.added.length, 1);
  assert.match(ld.added[0], /^\| 2026-01-05 \| E1 \| BLQ-1 opened: Vendor API down \| `state\.md` \|$/);
  assert.equal(cli(f.dir, 'brief').output.result.checker.errors, 0);
});

test('block-open em linha segmentada exige --piece e bloqueia só o segmento', (t) => {
  const f = withSegmentedE2(t);
  const before = snapshot(f.dir);
  refused(cli(f.dir, 'block-open', '--what', 'X', '--affects', 'E2', '--unblocks', 'ok'), 'segment-required');
  assert.deepEqual(snapshot(f.dir), before);
  const r = cli(f.dir, 'block-open', '--what', 'X down', '--affects', 'E2', '--unblocks', 'ok', '--piece', 'piece 2');
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  const state = f.read('state.md');
  assert.ok(state.includes(`piece 1: integrated (\`${f.shas.main}\`); piece 2: blocked (BLQ-1)`));
  assert.ok(state.includes('restores E2 (piece 2) to spec |'));
  assert.equal(cli(f.dir, 'brief').output.result.checker.errors, 0);
});

test('AC2: block-open e block-close; next-id não reaproveita o BLQ fechado', (t) => {
  const f = makeFolder(t);
  const state0 = f.read('state.md');
  assert.equal(cli(f.dir, 'block-open', '--what', 'Vendor API down', '--affects', 'E1', '--unblocks', 'vendor answers', '--date', '2026-01-05').exitCode, 0);
  const r = cli(f.dir, 'block-close', 'BLQ-1', '--how', 'vendor answered', '--date', '2026-01-06');
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  assert.deepEqual(r.output.changed, ['state.md', 'log.md']);
  assert.equal(f.read('state.md'), state0);
  const logLines = lineSplit(f.read('log.md'));
  assert.ok(logLines.some((l) => l.includes('BLQ-1 opened')));
  assert.ok(logLines.some((l) => l.includes('BLQ-1 closed: vendor answered')));
  assert.equal(cli(f.dir, 'next-id', 'BLQ').output.result.id, 'BLQ-2');
  assert.ok(!allFilesText(f.dir).includes('BLQ-2'));
  assert.ok(!fs.readFileSync(path.join(f.dir, 'strategy.md'), 'utf8').includes('BLQ-2'));
  // BLQ-7 só num arquivo avulso
  const g = makeFolder(t);
  fs.mkdirSync(path.join(g.dir, 'notes'));
  fs.writeFileSync(path.join(g.dir, 'notes', 'extra.txt'), 'old BLQ-7\n');
  assert.equal(cli(g.dir, 'next-id', 'BLQ').output.result.id, 'BLQ-8');
  assert.ok(!allFilesText(g.dir).includes('BLQ-8'));
});

test('block-close aplica --next e remove item donot que cita só esse bloqueio', (t) => {
  const f = makeFolder(t, { mutate: { 'state.md': DONOT(['- Do not start E2 before DEC-001 is read.']) } });
  assert.equal(cli(f.dir, 'block-open', '--what', 'Vendor', '--affects', 'E1', '--unblocks', 'ok', '--date', '2026-01-05').exitCode, 0);
  f.write('state.md', f.read('state.md').replace('<!-- /roadmap:donot -->', '- Do not ship E1 while BLQ-1 is open.\n<!-- /roadmap:donot -->'));
  const r = cli(f.dir, 'block-close', 'BLQ-1', '--how', 'done', '--next', 'E1=Plan it now', '--date', '2026-01-06');
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  const state = f.read('state.md');
  assert.ok(state.includes('| E1 | spec | `docs/spec-e1.md` | Plan it now |'));
  assert.ok(state.includes('Do not start E2 before DEC-001'));
  assert.ok(!state.includes('BLQ-1'));
});

test('block-close recusa BLQ ainda citado e frase de restauração ilegível, sem gravar', (t) => {
  const f = makeFolder(t);
  assert.equal(cli(f.dir, 'block-open', '--what', 'Vendor', '--affects', 'E1', '--unblocks', 'ok', '--date', '2026-01-05').exitCode, 0);
  const cp = fs.readFileSync(path.join(f.dir, 'critical-path.md'), 'utf8');
  f.write('critical-path.md', `${cp}\nBlocked by BLQ-1.\n`);
  const before = snapshot(f.dir);
  const r = cli(f.dir, 'block-close', 'BLQ-1', '--how', 'done');
  refused(r, 'blocker-cited');
  assert.match(r.output.errors[0].message, /critical-path\.md/);
  assert.deepEqual(snapshot(f.dir), before);
  // palavra de restauração ausente
  f.write('critical-path.md', cp);
  f.write('state.md', f.read('state.md').replace('restores E1 to spec', 'when ready'));
  const before2 = snapshot(f.dir);
  refused(cli(f.dir, 'block-close', 'BLQ-1', '--how', 'done'), 'restore-unreadable');
  assert.deepEqual(snapshot(f.dir), before2);
  refused(cli(f.dir, 'block-close', 'BLQ-9', '--how', 'done'), 'not-found');
});

test('block-open com vários afetados escreve uma frase por afetado e block-close lê cada uma', (t) => {
  const f = makeFolder(t, { mutate: { 'state.md': (x) => x.replace('| E2 | not-started |', '| E2 | plan |') } });
  const state0 = f.read('state.md');
  assert.equal(cli(f.dir, 'block-open', '--what', 'Shared', '--affects', 'E1,E2', '--unblocks', 'E1 and E2 are free', '--date', '2026-01-05').exitCode, 0);
  assert.ok(f.read('state.md').includes('restores E1 to spec; restores E2 to plan |'));
  assert.equal(cli(f.dir, 'block-close', 'BLQ-1', '--how', 'free', '--date', '2026-01-06').exitCode, 0);
  assert.equal(f.read('state.md'), state0);
});

test('block-open em pasta pt escreve a frase em português', (t) => {
  const f = makeFolder(t);
  const cfgFile = path.join(f.dir, 'roadmap.config.json');
  const cfg = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
  cfg.language = 'pt-BR';
  fs.writeFileSync(cfgFile, JSON.stringify(cfg, null, 2));
  const r = cli(f.dir, 'block-open', '--what', 'Fornecedor fora', '--affects', 'E1', '--unblocks', 'fornecedor responde', '--date', '2026-01-05');
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  assert.ok(f.read('state.md').includes('restaura E1 para spec |'));
  assert.equal(cli(f.dir, 'block-close', 'BLQ-1', '--how', 'respondeu', '--date', '2026-01-06').exitCode, 0);
});

const INFLIGHT = (rows) => (x) => x.replace('|---|---|---|\n<!-- /roadmap:inflight -->', `|---|---|---|\n${rows.join('\n')}\n<!-- /roadmap:inflight -->`);

test('E81 AC4/C2: block-open muda a nota só das linhas inflight vivas que citam o id como palavra inteira', (t) => {
  const others = ['| feat/E10 | live | E10 em execução pelo release |', '| feat/old | deleted | E1 old work |', '| feat/E1-side | live | - |'];
  const f = makeFolder(t, {
    mutate: { 'state.md': INFLIGHT(['| feat/E1 | live | E1 em execução pelo release |', '| feat/both | live | E1 and E2 together |', ...others]) },
  });
  const r = cli(f.dir, 'block-open', '--what', 'Shared', '--affects', 'E1,E2', '--unblocks', 'free', '--date', '2026-01-05');
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  assert.deepEqual(r.output.changed, ['state.md', 'log.md']);
  const state = f.read('state.md');
  assert.ok(state.includes('| feat/E1 | live | blocked by BLQ-1; E1 em execução pelo release |'), state);
  assert.ok(state.includes('| feat/both | live | blocked by BLQ-1; E1 and E2 together |'), 'o prefixo entra uma vez');
  for (const row of others) assert.ok(state.includes(row), row);
});

test('E81 AC4/C3: block-open em pasta pt prefixa em português e corta a nota anterior no cellChars', (t) => {
  const old = `E1 ${'x'.repeat(297)}`;
  const f = makeFolder(t, { mutate: { 'state.md': INFLIGHT([`| feat/E1 | live | ${old} |`]) } });
  const cfgFile = path.join(f.dir, 'roadmap.config.json');
  const cfg = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
  cfg.language = 'pt-BR';
  fs.writeFileSync(cfgFile, JSON.stringify(cfg, null, 2));
  const r = cli(f.dir, 'block-open', '--what', 'Fornecedor fora', '--affects', 'E1', '--unblocks', 'fornecedor responde', '--date', '2026-01-05');
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  const line = lineSplit(f.read('state.md')).find((l) => l.startsWith('| feat/E1 |'));
  assert.equal(splitRow(line)[2], `bloqueado por BLQ-1; ${old}`.slice(0, cfg.limits.cellChars));
  assert.equal(cli(f.dir, 'brief').output.result.checker.errors, 0);
});

const openE1 = (dir) => {
  const r = cli(dir, 'block-open', '--what', 'Vendor', '--affects', 'E1', '--unblocks', 'ok', '--date', '2026-01-05');
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
};
const closeBlq1 = (dir) => cli(dir, 'block-close', 'BLQ-1', '--how', 'x', '--date', '2026-01-06');
const inflightNote = (f, branch) => splitRow(lineSplit(f.read('state.md')).find((l) => l.startsWith(`| ${branch} |`)))[2];

test('E93 peça 4: block-close tira o prefixo do próprio BLQ da nota inflight', (t) => {
  const f = makeFolder(t, { mutate: { 'state.md': INFLIGHT(['| feat/E1 | live | E1 em execução pelo release |']) } });
  openE1(f.dir);
  assert.equal(inflightNote(f, 'feat/E1'), 'blocked by BLQ-1; E1 em execução pelo release');
  const r = closeBlq1(f.dir);
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  assert.deepEqual(r.output.result, { id: 'BLQ-1', restored: ['E1'] });
  assert.equal(inflightNote(f, 'feat/E1'), 'E1 em execução pelo release');
});

test('E93 peça 4: em pasta pt o prefixo em português também sai', (t) => {
  const f = makeFolder(t, { mutate: { 'state.md': INFLIGHT(['| feat/E1 | live | E1 em execução pelo release |']) } });
  const cfgFile = path.join(f.dir, 'roadmap.config.json');
  const cfg = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
  cfg.language = 'pt-BR';
  fs.writeFileSync(cfgFile, JSON.stringify(cfg, null, 2));
  openE1(f.dir);
  assert.equal(inflightNote(f, 'feat/E1'), 'bloqueado por BLQ-1; E1 em execução pelo release');
  const r = closeBlq1(f.dir);
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  assert.equal(inflightNote(f, 'feat/E1'), 'E1 em execução pelo release');
});

// Linha inflight escrita depois do block-open: antes dele, a citação mudaria o número do BLQ aberto.
const appendInflight = (f, row) =>f.write('state.md', f.read('state.md').replace('<!-- /roadmap:inflight -->', `${row}\n<!-- /roadmap:inflight -->`));

test('E93 peça 4: o prefixo sai também de linha com status deleted', (t) => {
  const f = makeFolder(t);
  openE1(f.dir);
  appendInflight(f, '| feat/old | deleted | blocked by BLQ-1; E1 old work |');
  const r = closeBlq1(f.dir);
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  assert.equal(inflightNote(f, 'feat/old'), 'E1 old work');
});

test('E93 peça 4/C5: o prefixo de BLQ-10 fica; só o prefixo exato de BLQ-1 sai', (t) => {
  const other = 'blocked by BLQ-10; E2 waits';
  const f = makeFolder(t, { mutate: { 'state.md': INFLIGHT(['| feat/E1 | live | E1 work |']) } });
  openE1(f.dir);
  appendInflight(f, `| feat/E2 | live | ${other} |`);
  const r = closeBlq1(f.dir);
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  assert.equal(inflightNote(f, 'feat/E1'), 'E1 work');
  assert.equal(inflightNote(f, 'feat/E2'), other);
});

test('E93 peça 4: BLQ-1 no meio de uma nota continua blocker-cited e nada muda', (t) => {
  const f = makeFolder(t);
  openE1(f.dir);
  appendInflight(f, '| feat/side | live | waits, blocked by BLQ-1; later |');
  const before = snapshot(f.dir);
  refused(closeBlq1(f.dir), 'blocker-cited');
  assert.deepEqual(snapshot(f.dir), before);
});

test('prune remove ramo removido e item donot de bloqueio inexistente, sem log; repetir é no-op', (t) => {
  const f = makeFolder(t, {
    mutate: {
      'state.md': (x) => DONOT(['- Do not start E2 while BLQ-3 is open.', '- Do not touch main (DEC-001).'])(
        x.replace('|---|---|---|\n<!-- /roadmap:inflight -->', '|---|---|---|\n| feat/x | deleted | - |\n| feat/y | live | - |\n<!-- /roadmap:inflight -->')),
    },
  });
  const log = f.read('log.md');
  const r = cli(f.dir, 'prune');
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  assert.deepEqual(r.output.changed, ['state.md']);
  const state = f.read('state.md');
  assert.ok(!state.includes('feat/x') && !state.includes('BLQ-3'));
  assert.ok(state.includes('feat/y') && state.includes('DEC-001).'));
  assert.equal(f.read('log.md'), log);
  const again = cli(f.dir, 'prune');
  assert.equal(again.exitCode, 0);
  assert.deepEqual(again.output.changed, []);
});

test('refresh-checker copia o checker do plugin byte a byte e registra o log', (t) => {
  const f = makeFolder(t);
  const copy = path.join(f.dir, 'check-roadmap.mjs');
  const logBefore = f.read('log.md');
  const r = cli(f.dir, 'refresh-checker', '--date', '2026-01-07');
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  assert.deepEqual(r.output.changed, ['log.md', 'check-roadmap.mjs']);
  assert.ok(fs.readFileSync(copy).equals(readChecker()));
  const ld = lineDiff(logBefore, f.read('log.md'));
  assert.equal(ld.added.length, 1);
  assert.match(ld.added[0], new RegExp(`^\\| 2026-01-07 \\| - \\| checker updated none -> ${pluginVersion.replace(/\./g, '\\.')} \\| \`check-roadmap\\.mjs\` \\|$`));
  const again = cli(f.dir, 'refresh-checker');
  assert.equal(again.exitCode, 0);
  assert.deepEqual(again.output.changed, []);
});

test('refresh-checker: cópia de versão maior ou igual é no-op; cópia velha é trocada e tira o pendente', (t) => {
  const f = makeFolder(t);
  const copy = path.join(f.dir, 'check-roadmap.mjs');
  fs.writeFileSync(copy, '// check-roadmap 9.9.9 format 1\n// newer\n');
  const before = snapshot(f.dir);
  const r = cli(f.dir, 'refresh-checker');
  assert.equal(r.exitCode, 0);
  assert.deepEqual(r.output.changed, []);
  assert.deepEqual(snapshot(f.dir), before);
  // cópia velha + pendente
  fs.writeFileSync(copy, '// check-roadmap 0.1.0 format 1\n// old\n');
  f.write('state.md', f.read('state.md').replace('<!-- /roadmap:pending -->', '- (maintainer) checker 1.0.0 available: 2 errors to fix\n<!-- /roadmap:pending -->'));
  const r2 = cli(f.dir, 'refresh-checker', '--date', '2026-01-07');
  assert.equal(r2.exitCode, 0, JSON.stringify(r2.output.errors));
  assert.deepEqual(r2.output.changed, ['state.md', 'log.md', 'check-roadmap.mjs']);
  assert.ok(fs.readFileSync(copy).equals(readChecker()));
  assert.ok(!f.read('state.md').includes('checker 1.0.0'));
  assert.ok(f.read('log.md').includes(`checker updated 0.1.0 -> ${pluginVersion}`));
});

test('refresh-checker: pasta com erro mantém a cópia e grava ou atualiza o pendente sem duplicar', (t) => {
  const f = makeFolder(t, { mutate: { 'state.md': (x) => x.replace('Write the plan', 'x'.repeat(301)) } });
  const copy = path.join(f.dir, 'check-roadmap.mjs');
  const logBefore = f.read('log.md');
  const r = cli(f.dir, 'refresh-checker');
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  assert.deepEqual(r.output.changed, ['state.md']);
  assert.ok(!fs.existsSync(copy));
  assert.equal(f.read('log.md'), logBefore);
  const re = new RegExp(`\\(maintainer\\) checker ${pluginVersion.replace(/\./g, '\\.')} available: (\\d+) errors to fix`, 'g');
  const first = [...f.read('state.md').matchAll(re)];
  assert.equal(first.length, 1);
  assert.ok(Number(first[0][1]) >= 1);
  f.write('state.md', f.read('state.md').replace('Wait for E1', 'y'.repeat(301)));
  const r2 = cli(f.dir, 'refresh-checker');
  assert.equal(r2.exitCode, 0, JSON.stringify(r2.output.errors));
  const second = [...f.read('state.md').matchAll(re)];
  assert.equal(second.length, 1);
  assert.ok(Number(second[0][1]) > Number(first[0][1]));
  assert.ok(!fs.existsSync(copy));
});

// ---------- CLI (Tarefa 6): acréscimo, ratificação e rejeição ----------

const DEC2_ROW = '| DEC-002 | 2026-01-06 | E1 | Use SQLite. Scope: local. | none stated | - | - | executor | pending |';
const withDec2 = (extra = {}) => ({
  'decisions.md': (x) => x.replace('<!-- /roadmap:decisions -->', `${DEC2_ROW}\n<!-- /roadmap:decisions -->`),
  'state.md': (x) => x.replace('<!-- /roadmap:pending -->', '- (owner) Ratify DEC-002\n<!-- /roadmap:pending -->'),
  ...extra,
});
const decLines = (text) => lineSplit(text).filter((l) => l.startsWith('| DEC-'));
const cellsOf = (line) => splitRow(line);

test('AC4: add-decision grava a linha do executor e repetir é no-op com o mesmo id', (t) => {
  const f = makeFolder(t);
  const r = cli(f.dir, 'add-decision', '--deliverable', 'E1', '--decision', 'Use SQLite', '--scope', 'local', '--date', '2026-01-06');
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  assert.equal(r.output.result.id, 'DEC-002');
  assert.deepEqual(r.output.changed, ['decisions.md']);
  const row = cellsOf(decLines(f.read('decisions.md'))[1]);
  assert.equal(row.length, 9);
  assert.equal(row[2], 'E1');
  assert.ok(row[3].endsWith('Scope: local.'), row[3]);
  assert.equal(row[4], 'none stated');
  assert.equal(row[7], 'executor');
  assert.equal(row[8], 'pending');
  const bytes = snapshot(f.dir);
  const again = cli(f.dir, 'add-decision', '--deliverable', 'E1', '--decision', 'Use  SQLite', '--scope', 'local');
  assert.equal(again.exitCode, 0, JSON.stringify(again.output.errors));
  assert.deepEqual(again.output.changed, []);
  assert.equal(again.output.result.id, 'DEC-002');
  assert.equal(f.read('decisions.md').split('DEC-002').length - 1, 1);
  assert.deepEqual(snapshot(f.dir), bytes);
  assert.equal(cli(f.dir, 'brief').output.result.checker.errors, 0);
});

test('E114 AC3: formatText mostra o ID criado por add-decision antes da linha de resumo', (t) => {
  const f = makeFolder(t);
  const args = ['add-decision', '--deliverable', 'E1', '--decision', 'Use SQLite', '--scope', 'local', '--date', '2026-01-06'];
  const r = cli(f.dir, ...args);
  const lines = formatText(r.output).split('\n');
  assert.ok(lines.includes(`id ${r.output.result.id}`), lines.join('\n'));
  assert.match(lines.at(-1), /^roadmap add-decision: changed 1 file\(s\)/);
  const again = cli(f.dir, ...args);
  assert.equal(again.output.result.existing, true);
  const repeated = formatText(again.output).split('\n');
  assert.ok(repeated.includes(`id ${again.output.result.id} (existing)`), repeated.join('\n'));
  assert.match(repeated.at(-1), /^roadmap add-decision: changed 0 file\(s\)/);
});

test('E114 AC3: formatText mostra ids quando há mais de um e não ganha linha sem id', () => {
  const base = { command: 'x', changed: [], errors: [], warnings: [] };
  const summary = 'roadmap x: changed 0 file(s), 0 error(s), 0 warning(s)';
  assert.equal(formatText({ ...base, result: { ids: ['DEC-002', 'DEC-003'] } }), `ids DEC-002, DEC-003\n${summary}`);
  assert.equal(formatText({ ...base, result: { ids: ['DEC-002'] } }), summary);
  assert.equal(formatText({ ...base, result: {} }), summary);
  assert.equal(formatText(base), summary);
});

test('add-decision: --discarded, --contradicts, --revisit, scope contrato e recusas de uso', (t) => {
  const f = makeFolder(t);
  const r = cli(f.dir, 'add-decision', '--deliverable', '-', '--decision', 'Pick X.', '--scope', 'contrato',
    '--discarded', 'Y', '--contradicts', 'E2', '--revisit', 'later');
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  const row = cellsOf(decLines(f.read('decisions.md'))[1]);
  assert.deepEqual([row[2], row[3], row[4], row[5], row[6]], ['-', 'Pick X. Scope: contract.', 'Y', 'E2', 'later']);
  assert.equal(cli(f.dir, 'add-decision', '--deliverable', 'E1', '--decision', 'Z', '--scope', 'wide').exitCode, 2);
  assert.equal(cli(f.dir, 'add-decision', '--deliverable', 'X1', '--decision', 'Z', '--scope', 'local').exitCode, 2);
  assert.equal(cli(f.dir, 'add-decision', '--deliverable', 'E1', '--scope', 'local').exitCode, 2);
  refused(cli(f.dir, 'add-decision', '--deliverable', 'E1', '--decision', 'x'.repeat(301), '--scope', 'local'), 'cell-too-long');
});

test('E93 AC2: --discarded aceita valor que começa com --, em dois tokens ou em --discarded=valor', (t) => {
  const base = ['add-decision', '--deliverable', 'E1', '--decision', 'Usar X', '--scope', 'local'];
  const value = '--no-spec sozinho';
  for (const form of [['--discarded', value], [`--discarded=${value}`]]) {
    const f = makeFolder(t);
    const r = cli(f.dir, ...base, ...form);
    assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
    assert.equal(cellsOf(decLines(f.read('decisions.md'))[1])[4], value, form.join(' '));
  }
  const f = makeFolder(t);
  const bytes = snapshot(f.dir);
  const refusals = [
    [['add-decision', f.dir, '--discarded', '--json'], 'option --discarded needs a value'],
    [['add-decision', f.dir, '--json', '--discarded'], 'option --discarded needs a value'],
    [['add-decision', f.dir, '--json', '--discarded', '--evidence=x'], 'option --discarded needs a value'],
    [['add-decision', f.dir, '--json=1'], 'flag --json takes no value'],
    [['add-decision', f.dir, '--json', '--desconhecido=x'], 'unknown option --desconhecido=x'],
    [['add-decision', f.dir, '--json', '--discarded=--x', '--discarded', '--x'], 'option --discarded given more than once'],
  ];
  for (const [argv, message] of refusals) {
    const r = run(argv);
    assert.equal(r.exitCode, 2, argv.join(' '));
    assert.equal(r.output.errors[0].message, message, argv.join(' '));
  }
  assert.deepEqual(snapshot(f.dir), bytes);
});

// ---------- E90 T2: add-decision --act, uma decisão por ato ----------

const addAct = (dir, text, extra = [], deliverable = 'E1') =>
  cli(dir, 'add-decision', '--deliverable', deliverable, '--decision', text, '--scope', 'local', '--act', 'R1', ...extra);

test('E90 AC3: add-decision --act grava o marcador antes da frase de alcance e o mesmo ato com o mesmo texto é no-op', (t) => {
  const f = makeFolder(t);
  const r = addAct(f.dir, 'Use SQLite', ['--date', '2026-01-06', '--discarded', 'Postgres']);
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  assert.deepEqual(r.output.result, { id: 'DEC-002', existing: false });
  assert.deepEqual(r.output.changed, ['decisions.md']);
  assert.equal(cellsOf(decLines(f.read('decisions.md'))[1])[3], 'Use SQLite. [R1] Scope: local.');
  assert.equal(cli(f.dir, 'brief').output.result.checker.errors, 0);
  const bytes = snapshot(f.dir);
  const again = addAct(f.dir, 'Use  SQLite. Scope: local.', ['--discarded', 'MySQL']);
  assert.equal(again.exitCode, 0, JSON.stringify(again.output.errors));
  assert.deepEqual(again.output.result, { id: 'DEC-002', existing: true });
  assert.deepEqual(again.output.changed, []);
  assert.deepEqual(snapshot(f.dir), bytes);
});

test('E90 AC3: add-decision --act com texto novo reescreve a linha pendente do ato', (t) => {
  const f = makeFolder(t);
  addAct(f.dir, 'Use SQLite', ['--date', '2026-01-06', '--discarded', 'Postgres', '--revisit', 'later']);
  const before = cellsOf(decLines(f.read('decisions.md'))[1]);
  const r = addAct(f.dir, 'Use DuckDB', ['--discarded', 'SQLite', '--date', '2026-01-09']);
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  assert.deepEqual(r.output.result, { id: 'DEC-002', existing: true });
  assert.deepEqual(r.output.changed, ['decisions.md']);
  const lines = decLines(f.read('decisions.md'));
  assert.equal(lines.length, 2);
  const after = cellsOf(lines[1]);
  assert.deepEqual(after, before.map((c, i) => (i === 3 ? 'Use DuckDB. [R1] Scope: local.' : i === 4 ? 'SQLite' : c)));
  assert.equal(cli(f.dir, 'brief').output.result.checker.errors, 0);
  addAct(f.dir, 'Use LMDB');
  assert.equal(cellsOf(decLines(f.read('decisions.md'))[1])[4], 'none stated');
});

test('E90 AC3: a reescrita da linha pendente do ato grava --contradicts e --revisit quando dados e mantém as células sem eles', (t) => {
  const f = makeFolder(t);
  addAct(f.dir, 'Use SQLite', ['--date', '2026-01-06']);
  const r = addAct(f.dir, 'Use DuckDB', ['--contradicts', 'DEC-001', '--revisit', 'after  E2']);
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  assert.deepEqual(r.output.result, { id: 'DEC-002', existing: true });
  const cells = () => cellsOf(decLines(f.read('decisions.md'))[1]);
  assert.deepEqual([cells()[5], cells()[6]], ['DEC-001', 'after E2']);
  assert.equal(addAct(f.dir, 'Use LMDB').exitCode, 0);
  assert.deepEqual([cells()[3], cells()[5], cells()[6]], ['Use LMDB. [R1] Scope: local.', 'DEC-001', 'after E2']);
});

test('E90 AC3: linha ratificada ou rejeitada do ato recebe DEC nova para texto novo e devolve a existente para o mesmo texto', (t) => {
  for (const verb of [['ratify', 'DEC-002'], ['reject', 'DEC-002', '--decision', 'Use files', '--origin', 'user']]) {
    const f = makeFolder(t);
    addAct(f.dir, 'Use SQLite');
    const done = cli(f.dir, ...verb);
    assert.equal(done.exitCode, 0, JSON.stringify(done.output.errors));
    const bytes = snapshot(f.dir);
    const same = addAct(f.dir, 'Use SQLite');
    assert.deepEqual(same.output.result, { id: 'DEC-002', existing: true }, verb[0]);
    assert.deepEqual(same.output.changed, [], verb[0]);
    assert.deepEqual(snapshot(f.dir), bytes, verb[0]);
    const old = decLines(f.read('decisions.md')).find((l) => l.startsWith('| DEC-002 '));
    const fresh = addAct(f.dir, 'Use DuckDB');
    assert.equal(fresh.exitCode, 0, JSON.stringify(fresh.output.errors));
    assert.equal(fresh.output.result.existing, false, verb[0]);
    assert.notEqual(fresh.output.result.id, 'DEC-002', verb[0]);
    assert.ok(decLines(f.read('decisions.md')).includes(old), verb[0]);
    // a pendente nova é a que se reescreve; o texto antigo continua achando a linha antiga
    assert.deepEqual(addAct(f.dir, 'Use LMDB').output.result, { id: fresh.output.result.id, existing: true }, verb[0]);
    assert.deepEqual(addAct(f.dir, 'Use SQLite').output.result, { id: 'DEC-002', existing: true }, verb[0]);
  }
});

test('E90 AC3/E101: o ato vale por entrega, devolve a linha sem marca de mesmo texto, e --act inválido ou célula longa são recusados', (t) => {
  const f = makeFolder(t);
  assert.equal(addAct(f.dir, 'Use SQLite').output.result.id, 'DEC-002');
  assert.deepEqual(addAct(f.dir, 'Use SQLite', [], 'E2').output.result, { id: 'DEC-003', existing: false });
  const plain = () => cli(f.dir, 'add-decision', '--deliverable', 'E1', '--decision', 'Use SQLite', '--scope', 'local').output.result;
  assert.deepEqual(plain(), { id: 'DEC-004', existing: false });
  assert.deepEqual(plain(), { id: 'DEC-004', existing: true });
  const other = cli(f.dir, 'add-decision', '--deliverable', 'E1', '--decision', 'Use SQLite', '--scope', 'local', '--act', 'R2.a_b-c');
  assert.deepEqual(other.output.result, { id: 'DEC-004', existing: true });
  const bytes = snapshot(f.dir);
  for (const bad of ['R 1', 'R1]', 'a|b', '', 'R1\n']) {
    const r = cli(f.dir, 'add-decision', '--deliverable', 'E1', '--decision', 'Z', '--scope', 'local', '--act', bad);
    assert.equal(r.exitCode, 2, JSON.stringify(bad));
  }
  // 298 sem o marcador, 303 com ele: recusado na linha nova (R3) e na reescrita da pendente (R1)
  const long = 'x'.repeat(283);
  for (const id of ['R3', 'R1']) refused(cli(f.dir, 'add-decision', '--deliverable', 'E1', '--decision', long, '--scope', 'local', '--act', id), 'cell-too-long');
  assert.deepEqual(snapshot(f.dir), bytes);
  assert.equal(cli(f.dir, 'add-decision', '--deliverable', 'E1', '--decision', long, '--scope', 'local').exitCode, 0);
});

// A linha sem --act tem o formato que a 2.9.0 gravava para uma ruling.
const addLegacy = (dir, text, deliverable = 'E1', extra = []) =>
  cli(dir, 'add-decision', '--deliverable', deliverable, '--decision', text, '--scope', 'local', ...extra);

test('E97: add-decision --act reconhece a linha pendente sem marca gravada antes, sem alterar nada', (t) => {
  const f = makeFolder(t);
  assert.equal(addLegacy(f.dir, 'Use SQLite').output.result.id, 'DEC-002');
  assert.equal(addLegacy(f.dir, 'Use tabs').output.result.id, 'DEC-003');
  const bytes = snapshot(f.dir);
  const first = addAct(f.dir, 'Use SQLite');
  assert.equal(first.exitCode, 0, JSON.stringify(first.output.errors));
  assert.deepEqual(first.output.result, { id: 'DEC-002', existing: true });
  assert.deepEqual(first.output.changed, []);
  // a segunda ruling do mesmo entregável também é reconhecida
  const second = cli(f.dir, 'add-decision', '--deliverable', 'E1', '--decision', 'Use  tabs.', '--scope', 'local', '--act', 'R2');
  assert.deepEqual(second.output.result, { id: 'DEC-003', existing: true });
  assert.deepEqual(snapshot(f.dir), bytes);
  // outra entrega não casa; a linha marcada nova não esconde as antigas
  assert.deepEqual(addAct(f.dir, 'Use SQLite', [], 'E2').output.result, { id: 'DEC-004', existing: false });
  assert.deepEqual(addAct(f.dir, 'Use tabs', [], 'E2').output.result, { id: 'DEC-004', existing: true });
  const third = cli(f.dir, 'add-decision', '--deliverable', 'E1', '--decision', 'Use spaces', '--scope', 'local', '--act', 'R3');
  assert.deepEqual(third.output.result, { id: 'DEC-005', existing: false });
  assert.deepEqual(addAct(f.dir, 'Use SQLite').output.result, { id: 'DEC-002', existing: true });
});

test('E97: add-decision --act reconhece a linha ratificada sem marca, e texto diferente cria linha nova', (t) => {
  const f = makeFolder(t);
  assert.equal(addLegacy(f.dir, 'Use SQLite').output.result.id, 'DEC-002');
  const done = cli(f.dir, 'ratify', 'DEC-002');
  assert.equal(done.exitCode, 0, JSON.stringify(done.output.errors));
  const bytes = snapshot(f.dir);
  const same = addAct(f.dir, 'Use SQLite');
  assert.deepEqual(same.output.result, { id: 'DEC-002', existing: true });
  assert.deepEqual(same.output.changed, []);
  assert.deepEqual(snapshot(f.dir), bytes);
  const old = decLines(f.read('decisions.md')).find((l) => l.startsWith('| DEC-002 '));
  const other = addAct(f.dir, 'Use DuckDB');
  assert.equal(other.exitCode, 0, JSON.stringify(other.output.errors));
  assert.equal(other.output.result.existing, false);
  assert.notEqual(other.output.result.id, 'DEC-002');
  assert.ok(decLines(f.read('decisions.md')).includes(old));
  assert.deepEqual(addAct(f.dir, 'Use SQLite').output.result, { id: 'DEC-002', existing: true });
});

test('E101: add-decision --act devolve a linha sem marca escrita depois de uma marcada da mesma entrega', (t) => {
  const f = makeFolder(t);
  assert.equal(addAct(f.dir, 'Use SQLite').output.result.id, 'DEC-002');
  assert.equal(addLegacy(f.dir, 'Use tabs').output.result.id, 'DEC-003');
  const bytes = snapshot(f.dir);
  const r = cli(f.dir, 'add-decision', '--deliverable', 'E1', '--decision', 'Use tabs', '--scope', 'local', '--act', 'R2');
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  assert.deepEqual(r.output.result, { id: 'DEC-003', existing: true });
  assert.deepEqual(r.output.changed, []);
  assert.deepEqual(snapshot(f.dir), bytes);
});

// Ruling cortada no formato de fitCell: <corpo> [...] texto completo em <fonte>.
const CUT_SOURCE = 'docs/plans/exemplo-E1/spec.md';
const cutRuling = (body, source = CUT_SOURCE, phrase = 'texto completo em') => `${body} [...] ${phrase} ${source}`;
const BODY40 = 'Manter o formato da tabela de eventos pq';
const OLD_BODY = `${BODY40} o leitor antigo depende da ordem das colunas`;
const NEW_BODY = `${BODY40} o leitor antigo depende`;

test('E101: add-decision --act reconhece a ruling cortada que a 2.9.0 gravou sem marca', (t) => {
  assert.equal(BODY40.length, 40);
  for (const [name, body, ratified] of [['pendente', NEW_BODY, false], ['ratificada', NEW_BODY, true], ['piso de 40', BODY40, false]]) {
    const f = makeFolder(t);
    assert.equal(addLegacy(f.dir, cutRuling(OLD_BODY)).output.result.id, 'DEC-002', name);
    if (ratified) assert.equal(cli(f.dir, 'ratify', 'DEC-002').exitCode, 0, name);
    const bytes = snapshot(f.dir);
    const r = addAct(f.dir, cutRuling(body));
    assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
    assert.deepEqual(r.output.result, { id: 'DEC-002', existing: true }, name);
    assert.deepEqual(r.output.changed, [], name);
    assert.deepEqual(snapshot(f.dir), bytes, name);
  }
});

test('E101: o casamento por corte respeita piso, sufixo, marca, fronteira de palavra, comprimento e entrega', (t) => {
  const body39 = 'Manter o formato da tabela de eventos p';
  assert.equal(body39.length, 39);
  const legacy = (text) => (dir) => addLegacy(dir, text);
  const cases = [
    ['corpo de 39 caracteres', legacy(cutRuling(`${body39} o leitor antigo depende`)), cutRuling(body39)],
    ['outra fonte', legacy(cutRuling(OLD_BODY)), cutRuling(NEW_BODY, 'docs/plans/exemplo-E2/spec.md')],
    ['outro idioma', legacy(cutRuling(OLD_BODY)), cutRuling(NEW_BODY, CUT_SOURCE, 'full text in')],
    ['meio de palavra', legacy(cutRuling(OLD_BODY)), cutRuling(`${BODY40} o leitor ant`)],
    ['linha marcada por outro ato', (dir) => addLegacy(dir, cutRuling(OLD_BODY), 'E1', ['--act', 'R2']), cutRuling(NEW_BODY)],
    ['corpo novo mais longo', legacy(cutRuling(NEW_BODY)), cutRuling(OLD_BODY)],
    ['ruling nova sem corte', legacy(cutRuling(OLD_BODY)), NEW_BODY],
    ['outra entrega', legacy(cutRuling(OLD_BODY)), cutRuling(NEW_BODY), 'E2'],
  ];
  for (const [name, write, text, deliverable] of cases) {
    const f = makeFolder(t);
    assert.equal(write(f.dir).output.result.id, 'DEC-002', name);
    const r = addAct(f.dir, text, [], deliverable);
    assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
    assert.deepEqual(r.output.result, { id: 'DEC-003', existing: false }, name);
  }
});

test('AC4: add-pending e inflight-add são idempotentes; inflight-remove tira a linha; nenhum grava log', (t) => {
  const f = makeFolder(t, { mutate: { 'decisions.md': withDec2()['decisions.md'] } });
  const log = f.read('log.md');
  const p = cli(f.dir, 'add-pending', '--owner', 'owner', '--text', 'Ratify DEC-002');
  assert.equal(p.exitCode, 0, JSON.stringify(p.output.errors));
  assert.deepEqual(p.output.changed, ['state.md']);
  const lines = lineSplit(f.read('state.md'));
  const at = lines.indexOf('- (owner) Ratify DEC-002');
  assert.ok(at > 0);
  assert.equal(lines[at - 1], '- (owner) Confirm the storage choice.');
  assert.equal(lines[at + 1], '<!-- /roadmap:pending -->');
  const p2 = cli(f.dir, 'add-pending', '--owner', 'owner', '--text', 'Ratify  DEC-002');
  assert.equal(p2.exitCode, 0);
  assert.deepEqual(p2.output.changed, []);
  const p3 = cli(f.dir, 'add-pending', '--owner', 'owner', '--text', '  ratify   dec-002 ');
  assert.equal(p3.exitCode, 0);
  assert.deepEqual(p3.output.changed, []);
  refused(cli(f.dir, 'add-pending', '--owner', '', '--text', 'x'), 'owner-missing');
  const a = cli(f.dir, 'inflight-add', 'feat/e1', '--note', 'E1 work');
  assert.equal(a.exitCode, 0, JSON.stringify(a.output.errors));
  assert.ok(f.read('state.md').includes('| feat/e1 | live | E1 work |'));
  assert.deepEqual(cli(f.dir, 'inflight-add', 'feat/e1', '--note', 'E1 work').output.changed, []);
  assert.equal(f.read('state.md').split('feat/e1').length - 1, 1);
  const rm = cli(f.dir, 'inflight-remove', 'feat/e1');
  assert.equal(rm.exitCode, 0);
  assert.ok(!f.read('state.md').includes('feat/e1'));
  assert.deepEqual(cli(f.dir, 'inflight-remove', 'feat/e1').output.changed, []);
  assert.equal(f.read('log.md'), log);
  assert.equal(cli(f.dir, 'brief').output.result.checker.errors, 0);
});

test('E93 AC1: pendência vazia é filtrada com aviso e o inflight-add do mesmo lote é gravado', (t) => {
  // dentro de um repositório git: sem o aviso no-git, o pending-empty é o único
  const f = makeFolder(t, { git: true });
  sh(f.dir, 'branch', 'feat/E1'); // o ramo que o inflight-add registra tem de existir
  const bytes = snapshot(f.dir);
  const r = cli(f.dir, 'add-pending', '--owner', 'owner', '--text', '   ');
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  assert.equal(r.output.summary.warnings, 1);
  assert.deepEqual(r.output.warnings.map((w) => w.code), ['pending-empty']);
  assert.deepEqual(r.output.result, { item: null, skipped: 'empty-text' });
  assert.deepEqual(r.output.changed, []);
  assert.deepEqual(snapshot(f.dir), bytes);
  const a = cli(f.dir, 'inflight-add', 'feat/E1', '--note', 'x');
  assert.equal(a.exitCode, 0, JSON.stringify(a.output.errors));
  assert.ok(f.read('state.md').includes('| feat/E1 | live | x |'));
  const missing = cli(f.dir, 'add-pending', '--owner', 'owner');
  assert.equal(missing.exitCode, 2);
  assert.match(missing.output.errors[0].message, /add-pending needs --text <text>/);
});

test('inflight-add: linha deleted volta a live', (t) => {
  const f = makeFolder(t, {
    mutate: { 'state.md': (x) => x.replace('|---|---|---|\n<!-- /roadmap:inflight -->', '|---|---|---|\n| feat/e1 | deleted | old |\n<!-- /roadmap:inflight -->') },
  });
  const r = cli(f.dir, 'inflight-add', 'feat/e1');
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  assert.ok(f.read('state.md').includes('| feat/e1 | live | old |'));
});

test('AC5: ratify muda só a célula Status, tira o pendente e grava uma linha de log', (t) => {
  const f = makeFolder(t, { mutate: withDec2() });
  const dec0 = f.read('decisions.md');
  const log0 = f.read('log.md');
  const r = cli(f.dir, 'ratify', 'DEC-002', '--date', '2026-01-07');
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  assert.deepEqual(r.output.changed, ['decisions.md', 'state.md', 'log.md']);
  const before = cellsOf(DEC2_ROW);
  const after = cellsOf(decLines(f.read('decisions.md'))[1]);
  after.forEach((c, i) => { if (i !== 8) assert.equal(c, before[i]); });
  assert.equal(after[8], 'in-force');
  assert.equal(decLines(f.read('decisions.md')).length, decLines(dec0).length);
  assert.ok(!f.read('state.md').includes('Ratify DEC-002'));
  const ld = lineDiff(log0, f.read('log.md'));
  assert.equal(ld.added.length, 1);
  assert.match(ld.added[0], /^\| 2026-01-07 \| E1 \| DEC-002 ratified by the owner \| `decisions\.md` \|$/);
  assert.equal(cli(f.dir, 'brief').output.result.checker.errors, 0);
});

test('ratify: item pendente que cita outras decisões fica e gera aviso', (t) => {
  const f = makeFolder(t, {
    mutate: withDec2({
      'state.md': (x) => x.replace('<!-- /roadmap:pending -->', '- (owner) Ratify DEC-002\n- (owner) Review DEC-002 and DEC-001\n<!-- /roadmap:pending -->'),
    }),
  });
  const r = cli(f.dir, 'ratify', 'DEC-002');
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  assert.ok(f.read('state.md').includes('- (owner) Review DEC-002 and DEC-001'));
  assert.ok(!f.read('state.md').includes('- (owner) Ratify DEC-002'));
  assert.ok(r.output.warnings.some((w) => w.code === 'pending-multi-cite'));
});

test('AC5: ratify e reject recusam inexistente, origem diferente e não pendente, sem tocar bytes', (t) => {
  const f = makeFolder(t, { mutate: withDec2() });
  assert.equal(cli(f.dir, 'ratify', 'DEC-002').exitCode, 0);
  const before = snapshot(f.dir);
  for (const cmd of ['ratify', 'reject']) {
    const extra = cmd === 'reject' ? ['--decision', 'Use Postgres', '--origin', 'user'] : [];
    refused(cli(f.dir, cmd, 'DEC-001', ...extra), 'not-executor');
    refused(cli(f.dir, cmd, 'DEC-002', ...extra), 'not-pending');
    refused(cli(f.dir, cmd, 'DEC-099', ...extra), 'not-found');
  }
  assert.deepEqual(snapshot(f.dir), before);
  assert.equal(cli(f.dir, 'ratify').exitCode, 2);
  assert.equal(cli(f.dir, 'reject', 'DEC-002', '--origin', 'user').exitCode, 2);
});

const DEC3_ROW = '| DEC-003 | 2026-01-06 | E1 | Use JSON. Scope: local. | none stated | - | - | executor | pending |';
const withDec23 = (extra = {}) => withDec2({
  'decisions.md': (x) => x.replace('<!-- /roadmap:decisions -->', `${DEC2_ROW}
${DEC3_ROW}
<!-- /roadmap:decisions -->`),
  ...extra,
});

test('DEC-200: ratify aceita vários DEC, grava uma só linha de log e lista os ids', (t) => {
  const f = makeFolder(t, { mutate: withDec23() });
  const log0 = f.read('log.md');
  const r = cli(f.dir, 'ratify', 'DEC-002', 'DEC-003', '--date', '2026-01-07');
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  assert.deepEqual(r.output.result.ids, ['DEC-002', 'DEC-003']);
  const rows = decLines(f.read('decisions.md')).map(cellsOf);
  assert.equal(rows[1][8], 'in-force');
  assert.equal(rows[2][8], 'in-force');
  const ld = lineDiff(log0, f.read('log.md'));
  assert.equal(ld.added.length, 1);
  assert.match(ld.added[0], /DEC-002 a DEC-003|DEC-002, DEC-003/);
  assert.match(ld.added[0], /ratified by the owner/);
  assert.ok(!f.read('state.md').includes('Ratify DEC-002'));
  assert.equal(cli(f.dir, 'brief').output.result.checker.errors, 0);
});

test('DEC-200: --what substitui o texto do log de ratify', (t) => {
  const f = makeFolder(t, { mutate: withDec23() });
  const log0 = f.read('log.md');
  assert.equal(cli(f.dir, 'ratify', 'DEC-002', 'DEC-003', '--what', 'lote ratificado').exitCode, 0);
  const ld = lineDiff(log0, f.read('log.md'));
  assert.equal(ld.added.length, 1);
  assert.ok(ld.added[0].includes('lote ratificado'));
});

test('DEC-200: ratify com um id já vigente recusa a lista inteira sem gravar nada', (t) => {
  const f = makeFolder(t, { mutate: withDec23() });
  assert.equal(cli(f.dir, 'ratify', 'DEC-003').exitCode, 0);
  const before = snapshot(f.dir);
  refused(cli(f.dir, 'ratify', 'DEC-002', 'DEC-003'), 'not-pending');
  assert.deepEqual(snapshot(f.dir), before);
});

test('DEC-200: ratify --amend acrescenta a decisão do dono e ratifica a original', (t) => {
  const f = makeFolder(t, { mutate: withDec2() });
  const r = cli(f.dir, 'ratify', 'DEC-002', '--amend', 'Use SQLite 3.45 or later', '--revisit', 'Volume grows', '--date', '2026-01-07', '--origin', 'user');
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  assert.deepEqual(r.output.result.ids, ['DEC-002']);
  assert.equal(r.output.result.amendment, 'DEC-003');
  const rows = decLines(f.read('decisions.md')).map(cellsOf);
  assert.equal(rows.length, 3);
  assert.equal(rows[1][8], 'in-force');
  assert.deepEqual(rows[2], [
    'DEC-003', '2026-01-07', 'E1', 'Owner amendment to DEC-002, on ratifying it: Use SQLite 3.45 or later',
    'The original text of DEC-002.', '-', 'Volume grows', 'user', 'in-force',
  ]);
  assert.equal(cli(f.dir, 'brief').output.result.checker.errors, 0);
});

test('DEC-200: --amend em português e só com um DEC', (t) => {
  const f = makeFolder(t, { mutate: withDec23() });
  const cfgFile = path.join(f.dir, 'roadmap.config.json');
  const cfg = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
  cfg.language = 'pt-BR';
  fs.writeFileSync(cfgFile, JSON.stringify(cfg, null, 2));
  const before = snapshot(f.dir);
  assert.equal(cli(f.dir, 'ratify', 'DEC-002', 'DEC-003', '--amend', 'x', '--origin', 'user').exitCode, 2);
  assert.deepEqual(snapshot(f.dir), before);
  const r = cli(f.dir, 'ratify', 'DEC-002', '--amend', 'Usar SQLite 3.45', '--origin', 'user');
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  const row = decLines(f.read('decisions.md')).map(cellsOf)[3];
  assert.equal(row[3], 'Emenda do dono a DEC-002, ao ratificá-la: Usar SQLite 3.45');
  assert.equal(row[4], 'O texto original de DEC-002.');
});

test('AC6: reject cria a linha do dono, substitui a antiga e tira o pendente', (t) => {
  const f = makeFolder(t, { mutate: withDec2() });
  const dec0 = decLines(f.read('decisions.md'));
  const log0 = f.read('log.md');
  const r = cli(f.dir, 'reject', 'DEC-002', '--decision', 'Use Postgres', '--date', '2026-01-08', '--origin', 'user');
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  assert.equal(r.output.result.id, 'DEC-003');
  const rows = decLines(f.read('decisions.md'));
  assert.equal(rows.length, 3);
  assert.equal(rows[0], dec0[0]);
  const fresh = cellsOf(rows[2]);
  assert.deepEqual([fresh[0], fresh[2], fresh[3], fresh[5], fresh[7], fresh[8]], ['DEC-003', 'E1', 'Use Postgres', '-', 'user', 'in-force']);
  assert.equal(fresh[4], "the executor's choice in DEC-002");
  const before = cellsOf(DEC2_ROW);
  const old = cellsOf(rows[1]);
  old.forEach((c, i) => { if (i !== 8) assert.equal(c, before[i]); });
  assert.equal(old[8], 'superseded by DEC-003');
  assert.ok(!f.read('state.md').includes('Ratify DEC-002'));
  const ld = lineDiff(log0, f.read('log.md'));
  assert.equal(ld.added.length, 1);
  assert.match(ld.added[0], /DEC-002 rejected by the owner; DEC-003 supersedes it/);
  assert.equal(cli(f.dir, 'brief').output.result.checker.errors, 0);
});

test('pasta pt: add-decision escreve Alcance e ratify/reject escrevem em português', (t) => {
  const setPt = (f) => {
    const cfgFile = path.join(f.dir, 'roadmap.config.json');
    const cfg = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
    cfg.language = 'pt-BR';
    fs.writeFileSync(cfgFile, JSON.stringify(cfg, null, 2));
  };
  const f = makeFolder(t);
  setPt(f);
  assert.equal(cli(f.dir, 'add-decision', '--deliverable', 'E1', '--decision', 'Usar SQLite', '--scope', 'contrato').exitCode, 0);
  assert.ok(f.read('decisions.md').includes('Usar SQLite. Alcance: contrato. |'));
  const g = makeFolder(t, { mutate: withDec2() });
  setPt(g);
  assert.equal(cli(g.dir, 'ratify', 'DEC-002').exitCode, 0);
  assert.ok(g.read('log.md').includes('DEC-002 ratificada pelo dono'));
  const h = makeFolder(t, { mutate: withDec2() });
  setPt(h);
  const r = cli(h.dir, 'reject', 'DEC-002', '--decision', 'Usar Postgres', '--origin', 'user');
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  assert.ok(h.read('log.md').includes('DEC-002 rejeitada pelo dono; DEC-003 a substitui'));
  assert.ok(h.read('decisions.md').includes('a escolha do executor em DEC-002'));
});

for (const [name, opts] of [['LF', {}], ['CRLF com BOM e NFD', { eol: '\r\n', bom: true, nfdLine: true }]]) {
  test(`T6: bytes fora das linhas tocadas ficam iguais em ratify e reject (${name})`, (t) => {
    for (const cmd of [['ratify', 'DEC-002'], ['reject', 'DEC-002', '--decision', 'Use Postgres', '--origin', 'user']]) {
      const f = makeFolder(t, { ...opts, mutate: withDec2() });
      const raw = Object.fromEntries(['state.md', 'log.md', 'decisions.md'].map((n) => [n, fs.readFileSync(path.join(f.dir, n))]));
      const r = cli(f.dir, ...cmd);
      assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
      const eol = opts.eol || '\n';
      const now = (n) => fs.readFileSync(path.join(f.dir, n));
      const keep = (buf, drop) => buf.toString('utf8').split(eol).filter((l) => !drop(l)).join(eol);
      const dropDec = (l) => l.startsWith('| DEC-002 |') || l.startsWith('| DEC-003 |');
      assert.equal(keep(now('decisions.md'), dropDec), keep(raw['decisions.md'], dropDec));
      const dropPend = (l) => l.includes('Ratify DEC-002');
      assert.equal(keep(now('state.md'), dropPend), keep(raw['state.md'], dropPend));
      const dropLog = (l) => l.includes('DEC-002');
      assert.equal(keep(now('log.md'), dropLog), keep(raw['log.md'], dropLog));
      if (opts.bom) assert.equal(now('state.md').subarray(0, 3).toString('hex'), 'efbbbf');
      if (opts.eol) for (const n of ['state.md', 'log.md', 'decisions.md']) assert.equal(now(n).toString('utf8').replace(/\r\n/g, '').includes('\n'), false);
    }
  });
}

// ---------- E151: --origin, quem decidiu ----------

const usageRefused = (r, message) => {
  refused(r, 'usage', 2);
  assert.equal(r.output.errors[0].message, message);
};
const REJECT = ['reject', 'DEC-002', '--decision', 'Use Postgres'];
const AMEND = ['ratify', 'DEC-002', '--amend', 'Use SQLite 3.45'];
const addOrigin = (dir, origin, extra = []) =>
  cli(dir, 'add-decision', '--deliverable', 'E1', '--decision', 'Use SQLite', '--scope', 'local', '--origin', origin, ...extra);

test('E151: reject without --origin is refused', (t) => {
  const f = makeFolder(t, { mutate: withDec2() });
  const before = snapshot(f.dir);
  const r = cli(f.dir, ...REJECT);
  refused(r, 'origin-required', 2);
  assert.equal(r.output.errors[0].message, 'reject needs --origin <text>: who decided');
  refused(cli(f.dir, 'reject', 'DEC-099', '--decision', 'Use Postgres'), 'origin-required', 2);
  refused(cli(f.dir, 'reject', 'DEC-099', '--decision', 'Use Postgres', '--origin', 'user'), 'not-found');
  assert.deepEqual(snapshot(f.dir), before);
});

test('E151: reject writes the --origin text in the new row', (t) => {
  const f = makeFolder(t, { mutate: withDec2() });
  const r = cli(f.dir, ...REJECT, '--origin', '  delegado   ao opus ');
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  const fresh = cellsOf(decLines(f.read('decisions.md'))[2]);
  assert.deepEqual([fresh[0], fresh[7], fresh[8]], ['DEC-003', 'delegado ao opus', 'in-force']);
  assert.equal(cli(f.dir, 'brief').output.result.checker.errors, 0);
});

test('E151: add-decision --origin writes an in-force row', (t) => {
  const f = makeFolder(t);
  const r = addOrigin(f.dir, 'dono em pessoa');
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  assert.deepEqual(r.output.result, { id: 'DEC-002', existing: false });
  const cells = cellsOf(decLines(f.read('decisions.md'))[1]);
  assert.deepEqual([cells[3], cells[7], cells[8]], ['Use SQLite. Scope: local.', 'dono em pessoa', 'in-force']);
  assert.equal(cli(f.dir, 'brief').output.result.checker.errors, 0);
});

test('E151: add-decision --origin repeated returns the existing row without writing', (t) => {
  const f = makeFolder(t);
  assert.equal(addOrigin(f.dir, 'dono em pessoa').exitCode, 0);
  const bytes = snapshot(f.dir);
  const again = addOrigin(f.dir, 'dono em pessoa');
  assert.equal(again.exitCode, 0, JSON.stringify(again.output.errors));
  assert.deepEqual(again.output.result, { id: 'DEC-002', existing: true });
  assert.deepEqual(again.output.changed, []);
  assert.deepEqual(snapshot(f.dir), bytes);
  assert.deepEqual(addOrigin(f.dir, 'delegado ao opus').output.result, { id: 'DEC-003', existing: false });
});

test('E151 amend: ratify --amend without --origin is refused', (t) => {
  const f = makeFolder(t, { mutate: withDec2() });
  const before = snapshot(f.dir);
  const r = cli(f.dir, ...AMEND);
  refused(r, 'origin-required', 2);
  assert.equal(r.output.errors[0].message, 'ratify --amend needs --origin <text>: who decided');
  assert.deepEqual(snapshot(f.dir), before);
});

test('E151 amend: the amendment row carries the --origin text', (t) => {
  const f = makeFolder(t, { mutate: withDec2() });
  const r = cli(f.dir, ...AMEND, '--origin', 'dono em pessoa');
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  const row = cellsOf(decLines(f.read('decisions.md'))[2]);
  assert.deepEqual([row[0], row[7], row[8]], ['DEC-003', 'dono em pessoa', 'in-force']);
  assert.equal(cli(f.dir, 'brief').output.result.checker.errors, 0);
});

test('E151: --origin executor, empty or blank is a usage error and writes nothing (C1)', (t) => {
  const f = makeFolder(t, { mutate: withDec2() });
  const before = snapshot(f.dir);
  for (const cmd of [REJECT, AMEND]) {
    usageRefused(cli(f.dir, ...cmd, '--origin', 'executor'), '--origin cannot be "executor": add-decision without --origin writes that row');
    usageRefused(cli(f.dir, ...cmd, '--origin', ''), '--origin is empty');
    usageRefused(cli(f.dir, ...cmd, '--origin', '   '), '--origin is empty');
  }
  assert.deepEqual(snapshot(f.dir), before);
});

test('E151: --origin executor is refused in any case and writes nothing', (t) => {
  const f = makeFolder(t, { mutate: withDec2() });
  const before = snapshot(f.dir);
  const message = '--origin cannot be "executor": add-decision without --origin writes that row';
  for (const origin of ['Executor', 'EXECUTOR', '  eXecutor ']) {
    usageRefused(addOrigin(f.dir, origin), message);
    usageRefused(cli(f.dir, ...REJECT, '--origin', origin), message);
    usageRefused(cli(f.dir, ...AMEND, '--origin', origin), message);
  }
  assert.deepEqual(snapshot(f.dir), before);
});

test('E151: ratify --origin without --amend is a usage error (C2)', (t) => {
  const f = makeFolder(t, { mutate: withDec2() });
  const before = snapshot(f.dir);
  usageRefused(cli(f.dir, 'ratify', 'DEC-002', '--origin', 'dono em pessoa'), '--origin needs --amend');
  assert.deepEqual(snapshot(f.dir), before);
});

test('E151: --origin dono or dono (delegado, opus) is refused in any case and writes nothing', (t) => {
  const f = makeFolder(t, { mutate: withDec2() });
  const before = snapshot(f.dir);
  for (const origin of ['dono', 'DONO', '  Dono ', 'dono (delegado, opus)', 'Dono  (Delegado,  OPUS)']) {
    const message = `--origin cannot be "${origin.replace(/\s+/g, ' ').trim()}": spend rows are recorded by the owner in person`;
    usageRefused(addOrigin(f.dir, origin), message);
    usageRefused(cli(f.dir, ...REJECT, '--origin', origin), message);
    usageRefused(cli(f.dir, ...AMEND, '--origin', origin), message);
  }
  assert.deepEqual(snapshot(f.dir), before);
});

test('E151: add-decision --origin writes a new id when the row with the same text is superseded', (t) => {
  const f = makeFolder(t);
  const add = (text) => cli(f.dir, 'add-decision', '--deliverable', 'E1', '--decision', text, '--scope', 'local', '--origin', 'dono em pessoa');
  assert.deepEqual(add('Use SQLite').output.result, { id: 'DEC-002', existing: false });
  assert.deepEqual(add('Use Postgres').output.result, { id: 'DEC-003', existing: false });
  assert.equal(cli(f.dir, 'supersede', 'DEC-002', '--by', 'DEC-003').exitCode, 0);
  const again = add('Use SQLite');
  assert.equal(again.exitCode, 0, JSON.stringify(again.output.errors));
  assert.deepEqual(again.output.result, { id: 'DEC-004', existing: false });
  assert.equal(cellsOf(decLines(f.read('decisions.md'))[3])[8], 'in-force');
});

test('E151: add-decision --origin with --act is a usage error (C3)', (t) => {
  const f = makeFolder(t);
  const before = snapshot(f.dir);
  usageRefused(addOrigin(f.dir, 'dono em pessoa', ['--act', 'R1']), '--origin cannot be used with --act');
  assert.deepEqual(snapshot(f.dir), before);
});

// ---------- CLI (Tarefa 7): AC1, varredura de bytes por comando de escrita ----------

const CHECKER = path.join(here, 'check-roadmap.mjs');

// Reescreve um arquivo da pasta preservando o final de linha e o BOM da variante.
function editFile(f, opts, name, fn) {
  const eol = opts.eol || '\n';
  const had = f.read(name).startsWith('﻿');
  const text = fn(f.read(name).replace(/^﻿/, '').replace(/\r\n/g, '\n'));
  f.write(name, (had ? '﻿' : '') + text.replace(/\n/g, eol));
}

function snapshotBuf(dir) {
  const out = {};
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isFile()) out[e.name] = fs.readFileSync(path.join(dir, e.name));
  }
  return out;
}

// Alinha antes e depois pelas linhas exatas (texto + terminador); o resto é o que o comando tocou.
function changedLines(beforeBuf, afterBuf) {
  const b = splitLines(beforeBuf.toString('utf8')).lines.map((l) => l.text + l.eol);
  const a = splitLines(afterBuf.toString('utf8')).lines.map((l) => l.text + l.eol);
  const dp = Array.from({ length: b.length + 1 }, () => new Array(a.length + 1).fill(0));
  for (let i = b.length - 1; i >= 0; i--) {
    for (let j = a.length - 1; j >= 0; j--) {
      dp[i][j] = b[i] === a[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const removed = [];
  const added = [];
  let i = 0;
  let j = 0;
  while (i < b.length && j < a.length) {
    if (b[i] === a[j]) { i++; j++; } else if (dp[i + 1][j] >= dp[i][j + 1]) removed.push(b[i++]); else added.push(a[j++]);
  }
  while (i < b.length) removed.push(b[i++]);
  while (j < a.length) added.push(a[j++]);
  return { removed, added, after: a };
}

const MD_FILES = ['state.md', 'log.md', 'decisions.md', 'strategy.md', 'measurements.md'];
const MEASUREMENTS_MD = [
  '# Measurements', '', '<!-- roadmap:measurements -->',
  '| Date | Deliverable | Kind | Detail | Recorded | Billed | Status |', '|---|---|---|---|---|---|---|',
  '<!-- /roadmap:measurements -->', '',
].join('\n');

const RELEASES_BLOCK = [
  '<!-- roadmap:releases -->', '| Package | Deliverables | State | Stamped SHA | Date | Environment |', '|---|---|---|---|---|---|',
  '<!-- /roadmap:releases -->', '',
].join('\n');
const addReleases = (x) => `${x}\n${RELEASES_BLOCK}`;

// Liga files.measurements e cria o arquivo com o bloco vazio no final de linha da variante.
function enableMeasurements(f, opts = {}, text = MEASUREMENTS_MD) {
  const cfg = f.read('roadmap.config.json');
  const next = cfg.replace('"measurements": null', '"measurements": "measurements.md"');
  assert.notEqual(next, cfg);
  f.write('roadmap.config.json', next);
  f.write('measurements.md', text.replace(/\n/g, opts.eol || '\n'));
}
const decRow = (id, origin, status) => `| ${id} | 2026-01-06 | E1 | Choice ${id}. Scope: contract. | - | - | - | ${origin} | ${status} |`;
const addInflight = (x) => x.replace('|---|---|---|\n<!-- /roadmap:inflight -->', '|---|---|---|\n| side | live | E1 work |\n<!-- /roadmap:inflight -->');
const addDeleted = (x) => x.replace('|---|---|---|\n<!-- /roadmap:inflight -->', '|---|---|---|\n| feat/x | deleted | - |\n<!-- /roadmap:inflight -->');
const prepDec2 = (f, o) => {
  editFile(f, o, 'decisions.md', withDec2()['decisions.md']);
  editFile(f, o, 'state.md', withDec2()['state.md']);
};

// prep(f, opts) deixa a pasta pronta para o comando gravar algo; args(f) é o argv do comando;
// expect: por arquivo, [máximo de linhas removidas, máximo de acrescentadas, regex que cada linha tocada cumpre].
const AC1_CASES = [
  { name: 'log', args: () => ['log', '--deliverable', 'E1', '--what', 'Note', '--evidence', 'a.md', '--date', '2026-01-05'], expect: { 'log.md': [0, 1, /\| Note \|/] } },
  { name: 'set-status', args: () => ['set-status', 'E2', 'plan', '--piece', 'piece 2', '--evidence', 'docs/plan.md'], expect: { 'state.md': [1, 1, /^\| E2 \|/] } },
  {
    name: 'integrate',
    prep: (f, o) => editFile(f, o, 'state.md', (x) => x.replace('| E1 | spec | `docs/spec-e1.md` |', `| E1 | on-branch | \`${f.shas.main}\` |`)),
    args: (f) => ['integrate', '--sha', f.shas.main, '--date', '2026-01-05'],
    expect: { 'state.md': [1, 1, /^\| E1 \|/], 'log.md': [0, 1, /E1 integrated/] },
  },
  {
    name: 'block-open',
    args: () => ['block-open', '--what', 'Vendor down', '--affects', 'E1', '--unblocks', 'vendor answers', '--date', '2026-01-05'],
    expect: { 'state.md': [1, 2, /^\| (E1|BLQ-1) \|/], 'log.md': [0, 1, /BLQ-1 opened/] },
  },
  {
    name: 'block-close',
    prep: (f) => assert.equal(cli(f.dir, 'block-open', '--what', 'Vendor down', '--affects', 'E1', '--unblocks', 'vendor answers', '--date', '2026-01-05').exitCode, 0),
    args: () => ['block-close', 'BLQ-1', '--how', 'vendor answered', '--date', '2026-01-06'],
    expect: { 'state.md': [2, 1, /^\| (E1|BLQ-1) \|/], 'log.md': [0, 1, /BLQ-1 closed/] },
  },
  { name: 'prune', prep: (f, o) => editFile(f, o, 'state.md', addDeleted), args: () => ['prune'], expect: { 'state.md': [1, 0, /feat\/x/] } },
  { name: 'refresh-checker', args: () => ['refresh-checker', '--date', '2026-01-07'], expect: { 'log.md': [0, 1, /checker updated/] } },
  {
    name: 'add-decision',
    args: () => ['add-decision', '--deliverable', 'E1', '--decision', 'Use SQLite', '--scope', 'local', '--date', '2026-01-06'],
    expect: { 'decisions.md': [0, 1, /^\| DEC-002 \|/] },
  },
  { name: 'add-pending', args: () => ['add-pending', '--owner', 'owner', '--text', 'Check the plan'], expect: { 'state.md': [0, 1, /Check the plan/] } },
  { name: 'inflight-add', args: () => ['inflight-add', 'side', '--note', 'E1 work'], expect: { 'state.md': [0, 1, /side/] } },
  { name: 'inflight-remove', prep: (f, o) => editFile(f, o, 'state.md', addInflight), args: () => ['inflight-remove', 'side'], expect: { 'state.md': [1, 0, /side/] } },
  {
    name: 'ratify',
    prep: prepDec2,
    args: () => ['ratify', 'DEC-002', '--date', '2026-01-07'],
    expect: { 'decisions.md': [1, 1, /^\| DEC-002 \|/], 'state.md': [1, 0, /Ratify DEC-002/], 'log.md': [0, 1, /DEC-002 ratified/] },
  },
  {
    name: 'reject',
    prep: prepDec2,
    args: () => ['reject', 'DEC-002', '--decision', 'Use Postgres', '--date', '2026-01-08', '--origin', 'user'],
    expect: { 'decisions.md': [1, 2, /^\| DEC-00[23] \|/], 'state.md': [1, 0, /Ratify DEC-002/], 'log.md': [0, 1, /DEC-002 rejected/] },
  },
  {
    name: 'drop-pending',
    args: () => ['drop-pending', '--match', 'storage choice', '--date', '2026-01-05'],
    expect: { 'state.md': [1, 0, /storage choice/], 'log.md': [0, 1, /pending item dropped/] },
  },
  {
    name: 'supersede',
    prep: (f, o) => editFile(f, o, 'decisions.md', (x) => x.replace('<!-- /roadmap:decisions -->', `${decRow('DEC-002', 'user', 'in-force')}\n<!-- /roadmap:decisions -->`)),
    args: () => ['supersede', 'DEC-001', '--by', 'DEC-002', '--date', '2026-01-07'],
    expect: { 'decisions.md': [1, 1, /^\| DEC-001 \|/], 'log.md': [0, 1, /DEC-001 superseded by DEC-002/] },
  },
  {
    name: 'measurement',
    prep: (f, o) => enableMeasurements(f, o),
    args: () => ['measurement', '--deliverable', 'E1', '--kind', 'run', '--detail', 'nightly run', '--evidence', 'a.md', '--date', '2026-01-05'],
    expect: { 'measurements.md': [0, 1, /nightly run/], 'log.md': [0, 1, /run recorded for E1/] },
  },
  {
    name: 'release',
    prep: (f, o) => editFile(f, o, 'state.md', addReleases),
    args: (f) => ['release', '--package', 'p1', '--deliverable', 'E1', '--sha', f.shas.main, '--date', '2026-01-05'],
    expect: { 'state.md': [0, 1, /^\| p1 \|/], 'log.md': [0, 1, /package p1 published/] },
  },
  { name: 'now', args: () => ['now', '--item', 'First thing', '--item', 'Second thing'], expect: { 'state.md': [3, 2, /^\d\. /] } },
];

for (const [variant, opts] of [['LF', { eol: '\n' }], ['CRLF com BOM e NFD', { eol: '\r\n', bom: true, nfdLine: true }]]) {
  for (const c of AC1_CASES) {
    test(`AC1: ${c.name} grava só as linhas tocadas, checker sem erro (${variant})`, (t) => {
      const f = withSegmentedE2(t, opts);
      if (c.prep) c.prep(f, opts);
      const eol = opts.eol;
      const before = snapshotBuf(f.dir);
      const r = cli(f.dir, ...c.args(f));
      assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
      assert.ok(r.output.changed.length > 0, 'changed vazio');
      const chk = spawnSync(process.execPath, [CHECKER, f.dir, '--json'], { encoding: 'utf8' });
      assert.equal(JSON.parse(chk.stdout).summary.errors, 0, chk.stdout);
      const after = snapshotBuf(f.dir);
      for (const name of new Set([...Object.keys(before), ...Object.keys(after)])) {
        if (!r.output.changed.includes(name)) {
          assert.ok(before[name] && after[name] && before[name].equals(after[name]), `${name} fora de changed mudou`);
          continue;
        }
        if (!before[name]) {
          assert.equal(name, 'check-roadmap.mjs');
          assert.ok(after[name].equals(fs.readFileSync(CHECKER)));
          continue;
        }
        assert.ok(MD_FILES.includes(name), `arquivo inesperado em changed: ${name}`);
        const [maxRemoved, maxAdded, touch] = c.expect[name] || [0, 0, /^$/];
        const d = changedLines(before[name], after[name]);
        assert.ok(d.removed.length <= maxRemoved, `${name}: ${d.removed.length} removidas`);
        assert.ok(d.added.length <= maxAdded, `${name}: ${d.added.length} acrescentadas`);
        for (const l of [...d.removed, ...d.added]) assert.match(l.replace(/[\r\n]+$/, ''), touch);
        // toda linha do arquivo gravado, as novas também, usa o terminador da variante
        d.after.forEach((l, i) => {
          const end = /\r\n$|\n$/.exec(l);
          if (end) assert.equal(end[0], eol, `${name} linha ${i}`);
          else assert.equal(i, d.after.length - 1);
        });
        assert.equal(after[name].subarray(0, 3).toString('hex') === 'efbbbf', before[name].subarray(0, 3).toString('hex') === 'efbbbf', `${name}: BOM`);
      }
      if (opts.bom) assert.equal(after['state.md'].subarray(0, 3).toString('hex'), 'efbbbf');
      if (opts.nfdLine) assert.ok(after['state.md'].toString('utf8').includes('# State Café' + eol));
      for (const name of Object.keys(c.expect)) assert.ok(r.output.changed.includes(name), `${name} não está em changed`);
    });
  }
}

test('ratify: item pendente escrito como intervalo DEC-a a DEC-b fica enquanto um id do meio segue pendente', (t) => {
  const row = (n) => DEC3_ROW.replace('DEC-003', `DEC-00${n}`);
  for (const word of ['a', 'to']) {
    const f = makeFolder(t, {
      mutate: {
        'decisions.md': (x) => x.replace('<!-- /roadmap:decisions -->', `${[DEC2_ROW, row(3), row(4)].join('\n')}\n<!-- /roadmap:decisions -->`),
        'state.md': (x) => x.replace('<!-- /roadmap:pending -->', `- (owner) Review DEC-002 ${word} DEC-004\n<!-- /roadmap:pending -->`),
      },
    });
    const r = cli(f.dir, 'ratify', 'DEC-002', 'DEC-004');
    assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
    assert.ok(f.read('state.md').includes(`- (owner) Review DEC-002 ${word} DEC-004`));
    assert.ok(r.output.warnings.some((w) => w.code === 'pending-multi-cite'));
  }
});

test('next-id ignora a cópia vendorizada do checker na raiz da pasta (emenda a DEC-145)', (t) => {
  const f = makeFolder(t);
  fs.writeFileSync(path.join(f.dir, 'check-roadmap.mjs'), '// cita DEC-198 e BLQ-40 num comentário\n');
  assert.equal(nextId(f.dir, path.join(f.dir, 'strategy.md'), 'DEC'), 'DEC-002');
  assert.equal(cli(f.dir, 'next-id', 'BLQ').output.result.id, 'BLQ-1');
  fs.mkdirSync(path.join(f.dir, 'notes'));
  fs.writeFileSync(path.join(f.dir, 'notes', 'check-roadmap.mjs'), '// DEC-50\n');
  assert.equal(nextId(f.dir, path.join(f.dir, 'strategy.md'), 'DEC'), 'DEC-051');
});

// ---------- close-from-state (E7 T6): o tracker fecha pelo progress.json do coordinator ----------

import { initState, applyEvent, STATE_SCHEMA, STEP_STATUSES } from '../../../lib/progress-state.mjs';
import { emitPlan } from '../../../scripts/plan-tool.mjs';
import { PROGRESS_CONTRACT } from './roadmap.mjs';

const PLAN_PATH = path.join(here, '..', '..', '..', 'scripts', 'fixtures', 'plan-tool', 'plan.md');
const NOW6 = '2026-11-12T10:00:00.000Z';

// Estado do plano de exemplo levado a completed só com applyEvent.
function completedState(sha) {
  const emitted = emitPlan(fs.readFileSync(PLAN_PATH, 'utf8'), { planPath: PLAN_PATH });
  assert.deepEqual(emitted.errors, []);
  let s = initState(emitted.out, { planPath: 'plan.md', now: NOW6 });
  const ev = (event) => {
    const r = applyEvent(s, event, NOW6);
    assert.equal(r.ok, true, `${JSON.stringify(event)}: ${r.code} ${r.message}`);
    s = r.state;
  };
  ev({ type: 'approve-map' });
  const waves = s.waves.map((w) => w.n);
  for (const w of waves) {
    for (const n of s.waves.find((x) => x.n === w).tasks) {
      const st = s.steps.find((x) => x.n === n);
      if (st.external) {
        ev({ type: 'prelaunch-review', step: n, value: 'pass' });
        ev({ type: 'authorize', step: n });
      }
      ev({ type: 'launch', steps: [n] });
      ev({ type: 'report', step: n, value: 'pass' });
      if (s.steps.find((x) => x.n === n).status === 'review-owed') ev({ type: 'review-result', step: n, value: 'pass' });
      ev({ type: 'commit', step: n, sha });
    }
    if (s.run.waveGateOwed !== null) ev({ type: 'wave-gate', value: 'pass' });
    if (w !== waves[waves.length - 1]) ev({ type: 'advance' });
  }
  ev({ type: 'final-gate', value: 'pass' });
  assert.equal(s.run.status, 'completed');
  return s;
}

// Repositório temporário com a fixture valid/ em <tmp>/docs/plans/roadmap-exemplo/ e um commit em main.
function makeRepo6(t, { status } = {}) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'roadmap-close-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const dir = path.join(base, 'docs', 'plans', 'roadmap-exemplo');
  fs.cpSync(validDir, dir, { recursive: true });
  if (status) {
    const f = path.join(dir, 'state.md');
    fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('| E1 | spec |', `| E1 | ${status} |`));
  }
  sh(base, 'init', '-q', '-b', 'main');
  sh(base, 'add', '.');
  sh(base, 'commit', '-q', '-m', 'init');
  const sha = sh(base, 'rev-parse', 'HEAD');
  const stateFile = path.join(dir, 'progress.json');
  const writeState = (s, { bom = false, eol = '\n' } = {}) => {
    const text = JSON.stringify(s, null, 2).replace(/\n/g, eol);
    fs.writeFileSync(stateFile, (bom ? '﻿' : '') + text);
  };
  return { base, dir, sha, stateFile, writeState, read: (n) => fs.readFileSync(path.join(dir, n), 'utf8') };
}

const closeCli = (r, ...extra) => run(['close-from-state', r.dir, '--state', r.stateFile, ...extra, '--json']);
const e1Row = (text) => lineSplit(text).find((l) => l.startsWith('| E1 |'));

test('AC5: close-from-state closes a completed plan from the JSON', (t) => {
  const r = makeRepo6(t);
  const state = completedState(r.sha);
  assert.equal(state.plan.id, 'E1');
  assert.equal(state.plan.roadmap, 'docs/plans/roadmap-exemplo/');
  r.writeState(state, { bom: true, eol: '\r\n' });
  const logBefore = lineSplit(r.read('log.md')).length;
  const out = closeCli(r, '--date', '2026-01-05');
  assert.equal(out.exitCode, 0, JSON.stringify(out.output.errors));
  assert.equal(out.output.result.decision, 'closed');
  assert.equal(out.output.result.word, 'on-branch');
  assert.equal(out.output.result.deliverable, 'E1');
  assert.equal(out.output.result.summarized, false, 'E93 AC3');
  const cells = splitRow(e1Row(r.read('state.md')));
  assert.equal(cells[1], 'on-branch');
  assert.ok(cells[2].includes('docs/plans/roadmap-exemplo/progress.json'), cells[2]);
  assert.ok(cells[2].includes(`\`${r.sha.slice(0, 12)}\``), cells[2]);
  const log = r.read('log.md');
  assert.equal(lineSplit(log).length, logBefore + 1);
  assert.ok(lineSplit(log).some((l) => l.includes('| E1 |') && l.includes(`\`${r.sha.slice(0, 12)}\``) && l.includes('2026-01-05')));
});

test('AC5: contract -- STATE_SCHEMA and statuses match PROGRESS_CONTRACT', () => {
  assert.equal(STATE_SCHEMA, PROGRESS_CONTRACT.schema);
  assert.deepEqual(STEP_STATUSES, PROGRESS_CONTRACT.statuses);
  const state = completedState('a'.repeat(40));
  for (const field of PROGRESS_CONTRACT.fields) {
    const walk = (node, rest, where) => {
      if (rest.length === 0) return;
      let [key] = rest;
      const many = key.endsWith('[]');
      if (many) key = key.slice(0, -2);
      assert.ok(node !== null && typeof node === 'object' && key in node, `${field}: missing "${key}" at ${where}`);
      if (many) {
        assert.ok(Array.isArray(node[key]) && node[key].length > 0, `${field}: ${key} is not a non-empty array`);
        node[key].forEach((item, i) => walk(item, rest.slice(1), `${where}.${key}[${i}]`));
      } else {
        walk(node[key], rest.slice(1), `${where}.${key}`);
      }
    };
    walk(state, field.split('.'), '$');
  }
});

test('close-from-state not closed moves only to plan', (t) => {
  const r = makeRepo6(t);
  const state = completedState(r.sha);
  state.steps[1].status = 'skip-manual';
  r.writeState(state);
  const out = closeCli(r);
  assert.equal(out.exitCode, 0, JSON.stringify(out.output.errors));
  assert.equal(out.output.result.decision, 'not-closed');
  assert.equal(out.output.result.summarized, false, 'E93 AC3');
  assert.equal(out.output.result.reasons.length, 1);
  assert.equal(splitRow(e1Row(r.read('state.md')))[1], 'plan');
  assert.equal(r.read('log.md'), fs.readFileSync(path.join(validDir, 'log.md'), 'utf8'));
  // já em executing: não muda, nunca rebaixa
  const r2 = makeRepo6(t, { status: 'executing' });
  r2.writeState(state);
  const before = snapshot(r2.dir);
  const out2 = closeCli(r2);
  assert.equal(out2.exitCode, 0, JSON.stringify(out2.output.errors));
  assert.equal(out2.output.result.decision, 'not-closed');
  assert.deepEqual(snapshot(r2.dir), before);
});

test('close-from-state --dry-run decides and writes nothing', (t) => {
  const r = makeRepo6(t);
  r.writeState(completedState(r.sha));
  const before = snapshot(r.dir);
  const out = closeCli(r, '--dry-run');
  assert.equal(out.exitCode, 0, JSON.stringify(out.output.errors));
  assert.equal(out.output.result.decision, 'closed');
  assert.equal(out.output.result.summarized, false, 'E93 AC3');
  assert.deepEqual(out.output.changed, []);
  assert.deepEqual(snapshot(r.dir), before);
});

test('close-from-state refuses state-schema, roadmap-mismatch and deliverable-unknown', (t) => {
  const cases = [
    ['state-schema', (s) => { s.schema = 'progress/2'; }],
    ['roadmap-mismatch', (s) => { s.plan.roadmap = 'docs/plans/outro/'; }],
    ['deliverable-unknown', (s) => { s.plan.id = 'E9'; }],
  ];
  for (const [code, mutate] of cases) {
    const r = makeRepo6(t);
    const state = completedState(r.sha);
    mutate(state);
    r.writeState(state);
    const before = snapshot(r.dir);
    refused(closeCli(r), code);
    assert.deepEqual(snapshot(r.dir), before, code);
  }
});

// ---------- close-from-state (E61): evidência com 12 hex, resumida dentro do limite ----------

const STATE_REF = 'docs/plans/roadmap-exemplo/progress.json';
const tick12 = (sha) => `\`${sha.slice(0, 12)}\``;
const marker = (count, word = 'in', ref = STATE_REF) => `+${count} SHAs ${word} \`${ref}\``;

// n commits vazios em sequência no ramo atual; devolve os SHAs completos, do mais antigo ao mais novo.
const commitMany = (r, n, tag = 'c') => Array.from({ length: n }, (_, i) => {
  sh(r.base, 'commit', '-q', '--allow-empty', '-m', `${tag}${i + 1}`);
  return sh(r.base, 'rev-parse', 'HEAD');
});

// Estado concluído cujos passos são cópias sintéticas do primeiro, um por SHA.
function stateWith(shas) {
  const s = completedState(shas[0]);
  s.steps = shas.map((sha, i) => ({ ...s.steps[0], n: i + 1, sha, status: 'pass', replacedBy: null }));
  return s;
}

// Fecha e devolve a célula de evidência do painel e a da linha que o fecho acrescentou ao log.
function closedEvidence(r) {
  const before = new Set(lineSplit(r.read('log.md')));
  const out = closeCli(r, '--date', '2026-01-05');
  assert.equal(out.exitCode, 0, JSON.stringify(out.output.errors));
  assert.equal(out.output.result.decision, 'closed');
  const cells = splitRow(e1Row(r.read('state.md')));
  assert.equal(cells[1], 'on-branch');
  const added = lineSplit(r.read('log.md')).filter((l) => !before.has(l));
  assert.equal(added.length, 1);
  return { cell: cells[2], log: splitRow(added[0])[3], result: out.output.result };
}

test('E61 AC1: close-from-state summarizes 20 commits within the cell limit, panel and log', (t) => {
  const r = makeRepo6(t);
  const shas = commitMany(r, 20);
  r.writeState(stateWith(shas));
  const { cell, log, result } = closedEvidence(r);
  assert.equal(result.summarized, true, 'E93 AC3');
  const tip = tick12(shas[19]);
  assert.equal(cell, `\`docs/spec-e1.md\`, ${marker(19)}, ${tip}`);
  assert.ok(cell.length <= 300, cell);
  assert.equal(cell.split(STATE_REF).length, 2, cell);
  assert.equal(log, `${marker(19)}, ${tip}`);
  assert.ok(log.length <= 300, log);
  assert.equal(log.split(STATE_REF).length, 2, log);
  const chk = spawnSync(process.execPath, [CHECKER, r.dir, '--json'], { encoding: 'utf8' });
  assert.equal(JSON.parse(chk.stdout).summary.errors, 0, chk.stdout);
});

test('E93 AC3/C4: marcador de outro estado na célula não conta quando a evidência nova cabe sem resumir', (t) => {
  const r = makeRepo6(t);
  const other = marker(3, 'in', 'docs/plans/outro/progress.json');
  const file = path.join(r.dir, 'state.md');
  fs.writeFileSync(file, r.read('state.md').replace('| E1 | spec | `docs/spec-e1.md` |', `| E1 | spec | \`docs/spec-e1.md\`, ${other} |`));
  r.writeState(completedState(r.sha));
  const { cell, result } = closedEvidence(r);
  assert.ok(cell.includes(other) && cell.includes(tick12(r.sha)), cell);
  assert.equal(result.summarized, false);
});

test('E61: a second close-from-state leaves state.md as it is, the count does not double', (t) => {
  const r = makeRepo6(t);
  r.writeState(stateWith(commitMany(r, 20)));
  const first = closedEvidence(r);
  assert.ok(first.cell.includes(marker(19)), first.cell);
  const state = r.read('state.md');
  const again = closeCli(r, '--date', '2026-01-05');
  assert.equal(again.exitCode, 0, JSON.stringify(again.output.errors));
  assert.ok(!again.output.changed.includes('state.md'), JSON.stringify(again.output.changed));
  assert.equal(r.read('state.md'), state);
});

test('E61 C5: the tip of a replacement step stays in the cell, the replaced SHA is never used', (t) => {
  const r = makeRepo6(t);
  const shas = commitMany(r, 20);
  const state = stateWith(shas);
  const missing = 'f'.repeat(40);
  const newest = shas[19];
  // passo 1 substituído pelo passo 20, que passa a valer na posição do 1: o último na ordem é o commit 19
  state.steps = [
    { ...state.steps[0], status: 'skip-manual', sha: missing, replacedBy: 21 },
    ...shas.slice(0, 19).map((sha, i) => ({ ...state.steps[0], n: i + 2, sha })),
    { ...state.steps[0], n: 21, sha: newest },
  ];
  r.writeState(state);
  const { cell, log } = closedEvidence(r);
  assert.equal(cell, `\`docs/spec-e1.md\`, ${marker(19)}, ${tick12(newest)}`);
  assert.equal(log, `${marker(19)}, ${tick12(newest)}`);
});

test('E61: with two branch tips both stay in the cell', (t) => {
  const r = makeRepo6(t);
  sh(r.base, 'checkout', '-q', '-b', 'piece-a');
  const a = commitMany(r, 10, 'a');
  sh(r.base, 'checkout', '-q', '-b', 'piece-b', r.sha);
  const b = commitMany(r, 10, 'b');
  r.writeState(stateWith([...a, ...b]));
  const { cell, log } = closedEvidence(r);
  assert.equal(cell, `\`docs/spec-e1.md\`, ${marker(18)}, ${tick12(a[9])}, ${tick12(b[9])}`);
  assert.equal(log, `${marker(18)}, ${tick12(a[9])}, ${tick12(b[9])}`);
});

test('E61: a Portuguese folder writes the marker with "em"', (t) => {
  const r = makeRepo6(t);
  const config = path.join(r.dir, 'roadmap.config.json');
  fs.writeFileSync(config, fs.readFileSync(config, 'utf8').replace('"language": "en"', '"language": "pt-BR"'));
  const shas = commitMany(r, 20);
  r.writeState(stateWith(shas));
  const { cell, log } = closedEvidence(r);
  assert.equal(cell, `\`docs/spec-e1.md\`, ${marker(19, 'em')}, ${tick12(shas[19])}`);
  assert.equal(log, `${marker(19, 'em')}, ${tick12(shas[19])}`);
});

// Casos em que o estado não prova os SHAs: `place` prepara o repositório e devolve o caminho do estado.
const UNSUMMARIZABLE = [
  ['ignored by git', (r) => {
    fs.writeFileSync(path.join(r.base, '.gitignore'), 'progress.json\n');
    return r.stateFile;
  }],
  ['outside the repository', (r, t) => {
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'roadmap-state-'));
    t.after(() => fs.rmSync(out, { recursive: true, force: true }));
    return path.join(out, 'progress.json');
  }],
];

for (const [name, place] of UNSUMMARIZABLE) {
  test(`E61: a state ${name} is not summarized: cell-too-long writes nothing, one commit closes`, (t) => {
    const r = makeRepo6(t);
    const file = place(r, t);
    const shas = commitMany(r, 20);
    const close = () => run(['close-from-state', r.dir, '--state', file, '--json']);
    fs.writeFileSync(file, JSON.stringify(stateWith(shas)));
    const before = snapshot(r.dir);
    const refusal = close();
    refused(refusal, 'cell-too-long');
    assert.match(refusal.output.errors[0].message, /^E1 evidence has \d+ characters, limit 300$/);
    assert.deepEqual(snapshot(r.dir), before);
    fs.writeFileSync(file, JSON.stringify(stateWith([shas[19]])));
    const out = close();
    assert.equal(out.exitCode, 0, JSON.stringify(out.output.errors));
    const cell = splitRow(e1Row(r.read('state.md')))[2];
    assert.ok(cell.includes(tick12(shas[19])), cell);
    assert.ok(!cell.includes(' SHAs '), cell);
  });
}

test('E61: check-ignore exiting 128 refuses with git-unavailable and writes nothing', (t) => {
  const r = makeRepo6(t);
  const sub = path.join(r.base, 'sub');
  fs.mkdirSync(sub);
  sh(sub, 'init', '-q', '-b', 'main');
  sh(sub, 'commit', '-q', '--allow-empty', '-m', 'sub');
  sh(r.base, 'add', 'sub');
  const file = path.join(sub, 'progress.json');
  fs.writeFileSync(file, JSON.stringify(stateWith(commitMany(r, 20))));
  const before = snapshot(r.dir);
  const refusal = run(['close-from-state', r.dir, '--state', file, '--json']);
  refused(refusal, 'git-unavailable');
  assert.match(refusal.output.errors[0].message, /check-ignore/);
  assert.deepEqual(snapshot(r.dir), before);
});

test('E61 R6: long SHAs already in the cell are shortened when that is enough, no marker', (t) => {
  const r = makeRepo6(t);
  const shas = commitMany(r, 6);
  const old = shas.slice(0, 5);
  const missing = 'e'.repeat(40); // o git não resolve: fica como está
  const start = ['`docs/spec-e1.md`', ...[...old, missing].map((s) => `\`${s}\``)].join(', ');
  assert.ok(start.length <= 300 && `${start}, \`${STATE_REF}\`, ${tick12(shas[5])}`.length > 300, String(start.length));
  const file = path.join(r.dir, 'state.md');
  fs.writeFileSync(file, r.read('state.md').replace('| E1 | spec | `docs/spec-e1.md` |', `| E1 | spec | ${start} |`));
  r.writeState(stateWith([shas[5]]));
  const { cell } = closedEvidence(r);
  assert.equal(cell, ['`docs/spec-e1.md`', ...old.map(tick12), `\`${missing}\``, `\`${STATE_REF}\``, tick12(shas[5])].join(', '));
});

// ---------- integrate (E61): SHA de 12 hex e resumo pelos estados citados ----------

const tick = (text) => `\`${text}\``;
const SPEC_ITEM = tick('docs/spec-e1.md');
const e1Cells = (r) => splitRow(e1Row(r.read('state.md')));
const integrateCli = (r, sha) => run(['integrate', r.dir, '--sha', sha, '--date', '2026-01-06', '--json']);
const headOf = (r) => sh(r.base, 'rev-parse', 'HEAD');
const checkerErrors = (r) => JSON.parse(spawnSync(process.execPath, [CHECKER, r.dir, '--json'], { encoding: 'utf8' }).stdout).summary.errors;
const addedLogEvidence = (r, before) => {
  const added = lineSplit(r.read('log.md')).filter((l) => !before.includes(l));
  assert.equal(added.length, 1);
  return splitRow(added[0])[3];
};

// n commits num ramo novo a partir de `from`; volta para main.
function branchCommits(r, name, n, from = r.sha) {
  sh(r.base, 'checkout', '-q', '-b', name, from);
  const shas = commitMany(r, n, name);
  sh(r.base, 'checkout', '-q', 'main');
  return shas;
}

function mergeInto(r, branch) {
  sh(r.base, 'merge', '-q', '--no-ff', '-m', `merge ${branch}`, branch);
  return headOf(r);
}

// Grava um estado na pasta do roadmap; com `commit`, ele passa a ser rastreado. Devolve o caminho relativo à raiz.
function putState(r, name, shas, { commit = true } = {}) {
  const ref = `docs/plans/roadmap-exemplo/${name}`;
  fs.writeFileSync(path.join(r.dir, name), JSON.stringify(stateWith(shas)));
  if (commit) {
    sh(r.base, 'add', ref);
    sh(r.base, 'commit', '-q', '-m', name);
  }
  return ref;
}

function setE1(r, cell, status = 'on-branch') {
  const before = r.read('state.md');
  const next = before.replace('| E1 | spec | `docs/spec-e1.md` |', `| E1 | ${status} | ${cell} |`);
  assert.notEqual(next, before);
  fs.writeFileSync(path.join(r.dir, 'state.md'), next);
}

// Célula montada à mão: cabe no limite e deixa de caber quando entra mais um SHA de 12 hex.
function nearLimit(r, items, status) {
  const cell = items.join(', ');
  assert.ok(cell.length <= 300, `start ${cell.length}`);
  assert.ok(`${cell}, ${tick12(r.sha)}`.length > 300, `union ${cell.length}`);
  setE1(r, cell, status);
}

// Acrescenta um item que não é SHA, do tamanho que leva a célula a `length` caracteres.
const padded = (items, length = 298) => [...items, tick('n'.repeat(length - items.join(', ').length - 4))];

test('E61 AC4: 20 commits, close-from-state then integrate stay within the limit and keep the ancestry check', (t) => {
  const r = makeRepo6(t);
  sh(r.base, 'checkout', '-q', '-b', 'work');
  const shas = commitMany(r, 20);
  r.writeState(stateWith(shas));
  const closed = closedEvidence(r);
  assert.ok(closed.log.length <= 300, closed.log);
  assert.ok(closed.log.includes(marker(19)), closed.log);
  sh(r.base, 'add', 'docs/plans/roadmap-exemplo/state.md', 'docs/plans/roadmap-exemplo/log.md', STATE_REF);
  sh(r.base, 'commit', '-q', '-m', 'close E1');
  // ainda no ramo: a ponta não está em main
  assert.equal(e1Cells(r)[1], 'on-branch');
  const before = snapshot(r.dir);
  const early = okRun(integrateCli(r, r.sha));
  assert.deepEqual(early.output.result.integrated, []);
  assert.deepEqual(early.output.changed, []);
  assert.deepEqual(snapshot(r.dir), before);
  sh(r.base, 'checkout', '-q', 'main');
  const merge = mergeInto(r, 'work');
  const logBefore = lineSplit(r.read('log.md'));
  const out = okRun(integrateCli(r, merge));
  assert.deepEqual(out.output.result.integrated, ['E1']);
  const cells = e1Cells(r);
  assert.equal(cells[1], 'integrated');
  assert.ok(cells[2].length <= 300, cells[2]);
  for (const part of [STATE_REF, tick12(shas[19]), tick12(merge)]) assert.ok(cells[2].includes(part), `${part} in ${cells[2]}`);
  const logEvidence = addedLogEvidence(r, logBefore);
  assert.equal(logEvidence, tick12(merge));
  const closeRow = lineSplit(r.read('log.md')).find((l) => l.includes('closed from the coordinator state'));
  assert.equal(splitRow(closeRow)[3], closed.log);
  assert.equal(checkerErrors(r), 0);
});

test('E61 AC2: integrate near the limit summarizes the SHAs of a tracked state and keeps the integration SHA', (t) => {
  const r = makeRepo6(t);
  const shas = commitMany(r, 14);
  const ref = putState(r, 'progress.json', shas);
  const head = headOf(r);
  const items = padded([SPEC_ITEM, tick(ref), ...shas.map(tick12)]);
  nearLimit(r, items);
  const out = okRun(integrateCli(r, head));
  assert.deepEqual(out.output.result.integrated, ['E1']);
  assert.equal(e1Cells(r)[2], [SPEC_ITEM, marker(13, 'in', ref), tick12(shas[13]), items.at(-1), tick12(head)].join(', '));
  assert.equal(checkerErrors(r), 0);
});

test('E61 AC2: when shortening the long SHAs is enough, integrate writes no marker', (t) => {
  const r = makeRepo6(t);
  const shas = commitMany(r, 5);
  const ref = putState(r, 'progress.json', shas);
  const head = headOf(r);
  const items = padded([SPEC_ITEM, tick(ref), ...shas.map(tick)]);
  nearLimit(r, items);
  okRun(integrateCli(r, head));
  assert.equal(e1Cells(r)[2], [SPEC_ITEM, tick(ref), ...shas.map(tick12), items.at(-1), tick12(head)].join(', '));
});

test('E61 C1: an uppercase full --sha is written lowercase at 12 hex, result.sha as passed', (t) => {
  const r = makeRepo6(t);
  const [work] = branchCommits(r, 'work', 1);
  const merge = mergeInto(r, 'work');
  setE1(r, tick12(work));
  const logBefore = lineSplit(r.read('log.md'));
  const out = okRun(integrateCli(r, merge.toUpperCase()));
  assert.equal(out.output.result.sha, merge.toUpperCase());
  assert.equal(e1Cells(r)[2], `${tick12(work)}, ${tick12(merge)}`);
  assert.equal(addedLogEvidence(r, logBefore), tick12(merge));
});

test('E61 C2: a previous marker counts only the SHAs of its own file', (t) => {
  const r = makeRepo6(t);
  const a = branchCommits(r, 'a', 9);
  const [tip] = branchCommits(r, 'a-fix', 1, a[8]); // descende dos commits de A e não está no arquivo
  const b = branchCommits(r, 'b', 2);
  mergeInto(r, 'a-fix');
  mergeInto(r, 'b');
  const refA = putState(r, 'progress-a.json', a);
  const refB = putState(r, 'progress-b.json', b);
  const head = headOf(r);
  // a[0..4] já resumidos; a[5] e a[6] escritos na célula
  const items = padded([SPEC_ITEM, tick(refB), marker(5, 'in', refA), ...[a[5], a[6], tip, ...b].map(tick12)]);
  nearLimit(r, items);
  okRun(integrateCli(r, head));
  assert.equal(e1Cells(r)[2], [
    SPEC_ITEM, marker(1, 'in', refB), marker(7, 'in', refA), tick12(tip), tick12(b[1]), items.at(-1), tick12(head),
  ].join(', '));
});

test('E61: two pieces with two tracked states get one marker each and keep both branch tips', (t) => {
  const r = makeRepo6(t);
  const piece = (name, n) => {
    sh(r.base, 'checkout', '-q', '-b', name, r.sha);
    const shas = commitMany(r, n, name);
    const ref = putState(r, `progress-${name}.json`, shas);
    sh(r.base, 'checkout', '-q', 'main');
    return { shas, ref };
  };
  const a = piece('a', 2);
  const b = piece('b', 3);
  mergeInto(r, 'a');
  const head = mergeInto(r, 'b');
  const items = padded([SPEC_ITEM, tick(a.ref), ...a.shas.map(tick12), tick(b.ref), ...b.shas.map(tick12)]);
  nearLimit(r, items, 'piece 1: on-branch; piece 2: on-branch');
  okRun(integrateCli(r, head));
  const cells = e1Cells(r);
  assert.equal(cells[1], 'piece 1: integrated; piece 2: integrated');
  assert.equal(cells[2], [
    SPEC_ITEM, marker(1, 'in', a.ref), tick12(a.shas[1]), marker(2, 'in', b.ref), tick12(b.shas[2]), items.at(-1), tick12(head),
  ].join(', '));
});

test('E61: a fix SHA added by set-status that is not a tip stays out of the marker', (t) => {
  const r = makeRepo6(t);
  const [s1, fix, s2, s3] = commitMany(r, 4);
  const ref = putState(r, 'progress.json', [s1, s2, s3]);
  const head = headOf(r);
  const items = padded([SPEC_ITEM, tick(ref), ...[s1, s2, s3].map(tick12)], 282);
  setE1(r, items.join(', '));
  okRun(cli(r.dir, 'set-status', 'E1', 'on-branch', '--evidence', fix.slice(0, 12)));
  const start = e1Cells(r)[2];
  assert.ok(start.length <= 300 && `${start}, ${tick12(head)}`.length > 300, String(start.length));
  okRun(integrateCli(r, head));
  assert.equal(e1Cells(r)[2], [SPEC_ITEM, marker(2, 'in', ref), tick12(s3), items.at(-1), tick12(fix), tick12(head)].join(', '));
});

test('E61: too many fix SHAs outside the state refuse with cell-too-long and write nothing', (t) => {
  const r = makeRepo6(t);
  const shas = commitMany(r, 14);
  const ref = putState(r, 'progress.json', [shas[0], shas[13]]);
  const head = headOf(r);
  nearLimit(r, padded([SPEC_ITEM, tick(ref), ...shas.map(tick12)]));
  const before = snapshot(r.dir);
  const out = integrateCli(r, head);
  refused(out, 'cell-too-long');
  assert.match(out.output.errors[0].message, /^E1 evidence has \d+ characters, limit 300$/);
  assert.deepEqual(snapshot(r.dir), before);
});

test('E61: plan.md is not a list of commits: nothing is summarized, cell-too-long writes nothing', (t) => {
  const r = makeRepo6(t);
  const shas = commitMany(r, 19);
  nearLimit(r, [tick('plan.md'), ...shas.slice(0, 18).map(tick12)]);
  const before = snapshot(r.dir);
  refused(integrateCli(r, shas[18]), 'cell-too-long');
  assert.deepEqual(snapshot(r.dir), before);
});

test('E61: a cited state that git does not track summarizes nothing; once committed it does', (t) => {
  const r = makeRepo6(t);
  const shas = commitMany(r, 17);
  const cited = shas.slice(0, 16);
  const ref = putState(r, 'progress.json', cited, { commit: false });
  nearLimit(r, [tick(ref), ...cited.map(tick12)]);
  const before = snapshot(r.dir);
  refused(integrateCli(r, shas[16]), 'cell-too-long');
  assert.deepEqual(snapshot(r.dir), before);
  sh(r.base, 'add', ref);
  sh(r.base, 'commit', '-q', '-m', 'state');
  okRun(integrateCli(r, shas[16]));
  assert.equal(e1Cells(r)[2], [marker(15, 'in', ref), tick12(cited[15]), tick12(shas[16])].join(', '));
});

test('E61: a missing SHA goes to the marker only when the tracked state lists it', (t) => {
  const r = makeRepo6(t);
  const [c1, c2] = commitMany(r, 2);
  const listed = 'f'.repeat(40);
  const unlisted = 'e'.repeat(12);
  const ref = putState(r, 'progress.json', [c1, c2, listed]);
  const head = headOf(r);
  const items = padded([SPEC_ITEM, tick(ref), ...[c1, c2, listed, unlisted].map(tick12)]);
  nearLimit(r, items);
  assert.ok(checkerErrors(r) > 0);
  okRun(integrateCli(r, head));
  assert.equal(e1Cells(r)[2], [SPEC_ITEM, marker(2, 'in', ref), tick12(c2), tick(unlisted), items.at(-1), tick12(head)].join(', '));
});

test('E32: SKILL.md names status --deliverable for one card', () => {
  const skill = fs.readFileSync(path.join(here, '..', 'SKILL.md'), 'utf8');
  const line = skill.split(/\r?\n/).find((l) => l.startsWith('Read-only query'));
  assert.ok(line, 'linha "Read-only query" ausente');
  assert.ok(line.includes('roadmap.mjs status "<folder>" --deliverable E<n>'), line);
});

// ---------- E95 T1: drop-pending ----------

import { COMMAND_NAMES } from './roadmap.mjs';

const logAdded = (before, after) => lineDiff(before, after).added;
const listsCommand = (name) => {
  assert.ok(COMMAND_NAMES.includes(name), name);
  const r = spawnCli('--help');
  assert.ok(r.stdout.split(/\r?\n/).some((l) => l.startsWith(`  ${name} `)), `--help sem a linha de ${name}`);
};
const addPendingItems = (...items) => ({
  'state.md': (x) => x.replace('<!-- /roadmap:pending -->', `${items.map((i) => `- ${i}`).join('\n')}\n<!-- /roadmap:pending -->`),
});

test('E95 AC1: drop-pending tira o item de state.md e o log o cita', (t) => {
  const f = makeFolder(t);
  const state = f.read('state.md');
  const log = f.read('log.md');
  const r = cli(f.dir, 'drop-pending', '--match', 'storage   choice', '--date', '2026-01-05');
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  assert.deepEqual(r.output.changed, ['state.md', 'log.md']);
  assert.deepEqual(r.output.result, { dropped: ['(owner) Confirm the storage choice.'] });
  assert.deepEqual(lineDiff(state, f.read('state.md')), { removed: ['- (owner) Confirm the storage choice.'], added: [] });
  assert.deepEqual(logAdded(log, f.read('log.md')), [
    '| 2026-01-05 | - | pending item dropped: (owner) Confirm the storage choice. | `state.md` |',
  ]);
  assert.equal(checkerErrors(f), 0);
});

test('E95 AC1: drop-pending com dois --match tira os dois com uma linha de log; opções e pt', (t) => {
  const f = makeFolder(t, { mutate: addPendingItems('(owner) Pick the vendor.', '(owner) Keep this one.\n  with a continuation') });
  const log = f.read('log.md');
  const r = cli(f.dir, 'drop-pending', '--match', 'vendor', '--match', 'storage choice', '--date', '2026-01-05');
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  assert.deepEqual(r.output.result.dropped, ['(owner) Confirm the storage choice.', '(owner) Pick the vendor.']);
  assert.ok(!/vendor|storage choice\./.test(f.read('state.md').split('<!-- roadmap:pending -->')[1]));
  assert.ok(f.read('state.md').includes('(owner) Keep this one.\n  with a continuation'));
  assert.deepEqual(logAdded(log, f.read('log.md')), [
    '| 2026-01-05 | - | 2 pending items dropped: (owner) Confirm the storage choice.; (owner) Pick the vendor. | `state.md` |',
  ]);
  assert.equal(checkerErrors(f), 0);
  // continuação sai junto; --deliverable, --evidence e --what dados vencem o padrão
  const log2 = f.read('log.md');
  const r2 = cli(f.dir, 'drop-pending', '--match', 'with a continuation', '--deliverable', 'E1', '--evidence', 'docs/x.md', '--what', 'Done elsewhere', '--date', '2026-01-06');
  assert.equal(r2.exitCode, 0, JSON.stringify(r2.output.errors));
  assert.ok(!f.read('state.md').includes('Keep this one'));
  assert.ok(!f.read('state.md').includes('with a continuation'));
  assert.deepEqual(logAdded(log2, f.read('log.md')), ['| 2026-01-06 | E1 | Done elsewhere | `docs/x.md` |']);
  const pt = makeFolder(t, { mutate: addPendingItems('(owner) Escolher o fornecedor.') });
  const cfg = path.join(pt.dir, 'roadmap.config.json');
  fs.writeFileSync(cfg, fs.readFileSync(cfg, 'utf8').replace('"language": "en"', '"language": "pt-BR"'));
  const ptLog = pt.read('log.md');
  okRun(cli(pt.dir, 'drop-pending', '--match', 'fornecedor', '--date', '2026-01-05'));
  assert.ok(logAdded(ptLog, pt.read('log.md'))[0].includes('| pendência retirada: (owner) Escolher o fornecedor. |'));
  const pt2 = makeFolder(t, { mutate: addPendingItems('(owner) Escolher o fornecedor.') });
  fs.writeFileSync(path.join(pt2.dir, 'roadmap.config.json'), fs.readFileSync(cfg, 'utf8'));
  const pt2Log = pt2.read('log.md');
  okRun(cli(pt2.dir, 'drop-pending', '--match', 'fornecedor', '--match', 'storage', '--date', '2026-01-05'));
  assert.ok(logAdded(pt2Log, pt2.read('log.md'))[0].includes('| 2 pendências retiradas: '));
});

test('E95 C1: drop-pending recusa sem escrever', (t) => {
  const f = makeFolder(t, { mutate: addPendingItems('(owner) Confirm the vendor choice.') });
  const before = snapshot(f.dir);
  refused(cli(f.dir, 'drop-pending', '--match', 'nothing like this'), 'not-found');
  const amb = cli(f.dir, 'drop-pending', '--match', 'Confirm the');
  refused(amb, 'ambiguous');
  assert.ok(amb.output.errors[0].message.includes('Confirm the storage choice.'), amb.output.errors[0].message);
  assert.ok(amb.output.errors[0].message.includes('Confirm the vendor choice.'), amb.output.errors[0].message);
  refused(cli(f.dir, 'drop-pending', '--match', 'vendor', '--match', 'the vendor choice'), 'usage', 2);
  refused(cli(f.dir, 'drop-pending'), 'usage', 2);
  refused(cli(f.dir, 'drop-pending', '--match', '   '), 'usage', 2);
  refused(cli(f.dir, 'drop-pending', 'vendor', '--match', 'vendor'), 'usage', 2);
  refused(cli(f.dir, 'drop-pending', '--match', 'vendor', '--deliverable', 'X1'), 'usage', 2);
  // um segundo --match que não casa derruba a chamada inteira
  refused(cli(f.dir, 'drop-pending', '--match', 'vendor', '--match', 'nothing like this'), 'not-found');
  assert.deepEqual(snapshot(f.dir), before);
});

test('E95 AC1: o What padrão longo cabe em cellChars, termina em reticências e não parte um id', (t) => {
  const item = `(owner) ${'a'.repeat(265)} DEC-001 tail`;
  const f = makeFolder(t, { mutate: addPendingItems(item) });
  const log = f.read('log.md');
  const r = cli(f.dir, 'drop-pending', '--match', 'DEC-001 tail', '--date', '2026-01-05');
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  const what = splitRow(logAdded(log, f.read('log.md'))[0])[2];
  assert.ok(what.length <= 300, String(what.length));
  assert.equal(what, `pending item dropped: (owner) ${'a'.repeat(265)}…`);
  assert.equal(checkerErrors(f), 0);
});

test('E95: drop-pending está em COMMAND_NAMES e no --help', () => listsCommand('drop-pending'));

// ---------- E95 T2: supersede ----------

const addDecisions = (...rows) => (x) => x.replace('<!-- /roadmap:decisions -->', `${rows.join('\n')}\n<!-- /roadmap:decisions -->`);

test('E95 AC2: supersede troca só o Status da antiga, escreve o log e tira a pendência que cita só ela', (t) => {
  const f = makeFolder(t, {
    mutate: {
      'decisions.md': addDecisions(decRow('DEC-002', 'user', 'in-force')),
      ...addPendingItems('(owner) Apply DEC-001 to the docs', '(owner) Compare DEC-001 with DEC-002'),
    },
  });
  const [old, fresh] = decLines(f.read('decisions.md'));
  const state = f.read('state.md');
  const log = f.read('log.md');
  const r = cli(f.dir, 'supersede', 'DEC-001', '--by', 'DEC-002', '--date', '2026-01-07');
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  assert.deepEqual(r.output.changed, ['decisions.md', 'state.md', 'log.md']);
  assert.deepEqual(r.output.result, { id: 'DEC-002', supersedes: 'DEC-001', dropped: ['(owner) Apply DEC-001 to the docs'] });
  const [oldAfter, freshAfter] = decLines(f.read('decisions.md'));
  assert.equal(freshAfter, fresh);
  assert.equal(oldAfter, old.replace('| in-force |', '| superseded by DEC-002 |'));
  assert.deepEqual(cellsOf(oldAfter).slice(0, 8), cellsOf(old).slice(0, 8));
  assert.deepEqual(lineDiff(state, f.read('state.md')), { removed: ['- (owner) Apply DEC-001 to the docs'], added: [] });
  assert.ok(r.output.warnings.some((w) => w.code === 'pending-multi-cite'), JSON.stringify(r.output.warnings));
  assert.deepEqual(logAdded(log, f.read('log.md')), ['| 2026-01-07 | E2 | DEC-001 superseded by DEC-002; 1 pending item dropped | `decisions.md` |']);
  assert.equal(checkerErrors(f), 0);
  // repetir é no-op
  const bytes = snapshot(f.dir);
  const again = cli(f.dir, 'supersede', 'DEC-001', '--by', 'DEC-002');
  assert.equal(again.exitCode, 0, JSON.stringify(again.output.errors));
  assert.deepEqual(again.output.changed, []);
  assert.deepEqual(snapshot(f.dir), bytes);
});

test('E95 AC2: supersede em pasta pt escreve o What em português e aceita --what', (t) => {
  for (const [extra, what] of [[[], 'DEC-001 substituída por DEC-002'], [['--what', 'Ordem trocada'], 'Ordem trocada']]) {
    const f = makeFolder(t, { mutate: { 'decisions.md': addDecisions(decRow('DEC-002', 'user', 'in-force')) } });
    const cfg = path.join(f.dir, 'roadmap.config.json');
    fs.writeFileSync(cfg, fs.readFileSync(cfg, 'utf8').replace('"language": "en"', '"language": "pt-BR"'));
    const log = f.read('log.md');
    okRun(cli(f.dir, 'supersede', 'DEC-001', '--by', 'DEC-002', '--date', '2026-01-07', ...extra));
    assert.equal(splitRow(logAdded(log, f.read('log.md'))[0])[2], what);
  }
});

test('E95 AC2/C2: supersede recusa sem escrever', (t) => {
  const f = makeFolder(t, {
    mutate: {
      'decisions.md': (x) => addDecisions(
        decRow('DEC-002', 'user', 'in-force'),
        decRow('DEC-003', 'executor', 'pending'),
        decRow('DEC-004', 'user', 'in-force'),
        decRow('DEC-005', 'user', 'pending'),
        decRow('DEC-006', 'user', 'in-force'),
      )(x.replace(/^(\| DEC-001 .*)\| in-force \|$/m, '$1| superseded by DEC-002 |')),
    },
  });
  const before = snapshot(f.dir);
  const sup = (...args) => cli(f.dir, 'supersede', ...args);
  refused(sup('DEC-009', '--by', 'DEC-004'), 'not-found');
  refused(sup('DEC-002', '--by', 'DEC-009'), 'not-found');
  refused(sup('DEC-002', '--by', 'DEC-002'), 'usage', 2);
  refused(sup('DEC-002'), 'usage', 2);
  refused(sup('--by', 'DEC-002'), 'usage', 2);
  refused(sup('DEC-002', 'DEC-004', '--by', 'DEC-005'), 'usage', 2);
  refused(sup('DEC-002', '--by', 'E1'), 'usage', 2);
  refused(sup('DEC-004', '--by', 'DEC-002'), 'order');
  refused(sup('DEC-002', '--by', 'DEC-003'), 'superseding-not-in-force');
  refused(sup('DEC-001', '--by', 'DEC-004'), 'already-superseded');
  const executor = sup('DEC-003', '--by', 'DEC-004');
  refused(executor, 'not-in-force');
  assert.match(executor.output.errors[0].message, /reject/);
  const owner = sup('DEC-005', '--by', 'DEC-006');
  refused(owner, 'not-in-force');
  assert.doesNotMatch(owner.output.errors[0].message, /reject/);
  assert.deepEqual(snapshot(f.dir), before);
});

test('E95: supersede está em COMMAND_NAMES e no --help', () => listsCommand('supersede'));

// ---------- E95 T3: measurement ----------

const measureRows = (f) => lineSplit(f.read('measurements.md')).filter((l) => /^\| \d{4}-/.test(l));
const MEASURE = ['measurement', '--deliverable', 'E1', '--kind', 'run', '--detail', 'nightly run'];

test('E95 AC3: measurement acrescenta a linha de 7 células, o log a anuncia e o checker segue com 0 erros', (t) => {
  const f = makeFolder(t);
  enableMeasurements(f);
  const log = f.read('log.md');
  const r = cli(f.dir, ...MEASURE, '--evidence', 'docs/report.md', '--date', '2026-01-05');
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  assert.deepEqual(r.output.changed, ['measurements.md', 'log.md']);
  const row = ['2026-01-05', 'E1', 'run', 'nightly run', '-', '-', '-'];
  assert.deepEqual(r.output.result, { row });
  assert.deepEqual(measureRows(f), [serializeRow(row)]);
  const lines = lineSplit(f.read('measurements.md'));
  assert.equal(lines.indexOf(serializeRow(row)), lines.findIndex((l) => l.startsWith('|---')) + 1);
  assert.deepEqual(logAdded(log, f.read('log.md')), ['| 2026-01-05 | E1 | run recorded for E1 | `docs/report.md` |']);
  assert.equal(checkerErrors(f), 0);
  // a segunda entra depois da primeira; --recorded, --billed, --status e --what
  const log2 = f.read('log.md');
  const r2 = cli(f.dir, 'measurement', '--deliverable', '-', '--kind', ' cost ', '--detail', 'vendor | invoice',
    '--recorded', '12 USD', '--billed', '   ', '--status', 'final', '--evidence', 'a.md', '--what', 'Invoice in', '--date', '2026-01-06');
  assert.equal(r2.exitCode, 0, JSON.stringify(r2.output.errors));
  const second = ['2026-01-06', '-', 'cost', 'vendor | invoice', '12 USD', '-', 'final'];
  assert.deepEqual(r2.output.result, { row: second });
  assert.deepEqual(measureRows(f), [serializeRow(row), serializeRow(second)]);
  assert.deepEqual(logAdded(log2, f.read('log.md')), ['| 2026-01-06 | - | Invoice in | `a.md` |']);
  assert.equal(checkerErrors(f), 0);
});

test('E95 AC3: measurement em pasta pt escreve o What em português', (t) => {
  const f = makeFolder(t);
  enableMeasurements(f);
  const cfg = path.join(f.dir, 'roadmap.config.json');
  fs.writeFileSync(cfg, fs.readFileSync(cfg, 'utf8').replace('"language": "en"', '"language": "pt-BR"'));
  const log = f.read('log.md');
  okRun(cli(f.dir, ...MEASURE, '--evidence', 'a.md', '--date', '2026-01-05'));
  assert.equal(splitRow(logAdded(log, f.read('log.md'))[0])[2], 'medição run registrada para E1');
});

test('E95 AC3/C3: measurement recusa sem escrever nem criar arquivo', (t) => {
  const off = makeFolder(t);
  const offBytes = snapshot(off.dir);
  refused(cli(off.dir, ...MEASURE, '--evidence', 'a.md'), 'measurements-disabled');
  assert.deepEqual(snapshot(off.dir), offBytes);
  assert.ok(!fs.existsSync(path.join(off.dir, 'measurements.md')));

  const noBlock = makeFolder(t);
  enableMeasurements(noBlock, {}, '# Measurements\n');
  const noBlockBytes = snapshot(noBlock.dir);
  refused(cli(noBlock.dir, ...MEASURE, '--evidence', 'a.md'), 'usage', 2);
  assert.deepEqual(snapshot(noBlock.dir), noBlockBytes);

  // cabeçalho sem separador: a linha cairia fora do bloco
  const noSep = makeFolder(t);
  enableMeasurements(noSep, {}, MEASUREMENTS_MD.replace('|---|---|---|---|---|---|---|\n', ''));
  const noSepBytes = snapshot(noSep.dir);
  refused(cli(noSep.dir, ...MEASURE, '--evidence', 'a.md'), 'usage', 2);
  assert.deepEqual(snapshot(noSep.dir), noSepBytes);

  const f = makeFolder(t);
  enableMeasurements(f);
  const before = snapshot(f.dir);
  const without = (name) => {
    const argv = [...MEASURE, '--evidence', 'a.md'];
    argv.splice(argv.indexOf(name), 2);
    return argv;
  };
  const blank = (name) => {
    const argv = [...MEASURE, '--evidence', 'a.md'];
    argv[argv.indexOf(name) + 1] = '   ';
    return argv;
  };
  for (const name of ['--deliverable', '--kind', '--detail']) {
    refused(cli(f.dir, ...without(name)), 'usage', 2);
    refused(cli(f.dir, ...blank(name)), 'usage', 2);
  }
  refused(cli(f.dir, ...MEASURE), 'evidence-missing');
  refused(cli(f.dir, ...MEASURE, '--evidence', 'a.md', '--recorded', 'x'.repeat(301)), 'cell-too-long');
  refused(cli(f.dir, 'measurement', 'E1', ...MEASURE.slice(1), '--evidence', 'a.md'), 'usage', 2);
  assert.deepEqual(snapshot(f.dir), before);
});

test('E95: measurement está em COMMAND_NAMES e no --help', () => listsCommand('measurement'));

// ---------- E95 T4: release e now ----------

const releaseLines = (f) => lineSplit(f.read('state.md').split('<!-- roadmap:releases -->')[1].split('<!-- /roadmap:releases -->')[0])
  .filter((l) => l.startsWith('| ')).slice(1);
const releaseFolder = (t) => makeFolder(t, { git: true, mutate: { 'state.md': addReleases } });
const releaseArgs = (sha, { pkg = 'p1', deliverable = 'E1' } = {}) => ['release', '--package', pkg, '--deliverable', deliverable, '--sha', sha];
const toPortuguese = (f) => {
  const cfg = path.join(f.dir, 'roadmap.config.json');
  fs.writeFileSync(cfg, fs.readFileSync(cfg, 'utf8').replace('"language": "en"', '"language": "pt-BR"'));
};

test('E95 AC4: release grava a linha do pacote, o log a cita e o checker segue com 0 erros', (t) => {
  const f = releaseFolder(t);
  const state = f.read('state.md');
  const log = f.read('log.md');
  const r = cli(f.dir, ...releaseArgs(f.shas.main), '--date', '2026-01-05');
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  assert.deepEqual(r.output.changed, ['state.md', 'log.md']);
  const row = `| p1 | E1 | - | \`${f.shas.main}\` | 2026-01-05 | - |`;
  assert.deepEqual(lineDiff(state, f.read('state.md')), { removed: [], added: [row] });
  assert.deepEqual(releaseLines(f), [row]);
  assert.deepEqual(logAdded(log, f.read('log.md')), [`| 2026-01-05 | E1 | package p1 published | \`${f.shas.main}\` |`]);
  assert.equal(checkerErrors(f), 0);
  // repetir com a mesma data é no-op; linha diferente para o mesmo pacote é recusa
  const bytes = snapshot(f.dir);
  const again = cli(f.dir, ...releaseArgs(f.shas.main), '--date', '2026-01-05');
  assert.equal(again.exitCode, 0, JSON.stringify(again.output.errors));
  assert.deepEqual(again.output.changed, []);
  refused(cli(f.dir, ...releaseArgs(f.shas.main), '--date', '2026-01-06'), 'package-exists');
  refused(cli(f.dir, ...releaseArgs(f.shas.main), '--date', '2026-01-05', '--environment', 'prod'), 'package-exists');
  refused(cli(f.dir, ...releaseArgs(f.shas.main, { pkg: '`p1`', deliverable: 'E2' }), '--date', '2026-01-05'), 'package-exists');
  assert.deepEqual(snapshot(f.dir), bytes);
  // dois ids, opções de coluna e --environment no What
  const log2 = f.read('log.md');
  const r2 = cli(f.dir, ...releaseArgs(f.shas.main.toUpperCase(), { pkg: 'p2', deliverable: 'E1, E2' }),
    '--package-state', 'shipped', '--environment', 'prod', '--date', '2026-01-06');
  assert.equal(r2.exitCode, 0, JSON.stringify(r2.output.errors));
  assert.equal(releaseLines(f)[1], `| p2 | E1 E2 | shipped | \`${f.shas.main}\` | 2026-01-06 | prod |`);
  assert.deepEqual(logAdded(log2, f.read('log.md')), [`| 2026-01-06 | E1, E2 | package p2 published to prod | \`${f.shas.main}\` |`]);
  assert.equal(checkerErrors(f), 0);
});

test('E95 AC4: release em pasta pt, com --evidence e --what', (t) => {
  const f = releaseFolder(t);
  toPortuguese(f);
  const cases = [
    [['--package', 'a'], 'pacote a publicado', `\`${f.shas.main}\``],
    [['--package', 'b', '--environment', 'produção'], 'pacote b publicado em produção', `\`${f.shas.main}\``],
    [['--package', 'c', '--what', 'Enviado', '--evidence', 'docs/rel.md'], 'Enviado', '`docs/rel.md`'],
  ];
  for (const [extra, what, evidence] of cases) {
    const log = f.read('log.md');
    okRun(cli(f.dir, 'release', ...extra, '--deliverable', 'E1', '--sha', f.shas.main, '--date', '2026-01-05'));
    assert.deepEqual(splitRow(logAdded(log, f.read('log.md'))[0]).slice(2), [what, evidence]);
  }
});

test('E95 AC4/C4: release recusa sem escrever', (t) => {
  // sem bloco e com outro entregável já publicado: recusa citando-o
  const missing = publishedWithoutBlock(t);
  const missingBytes = snapshot(missing.dir);
  const r = cli(missing.dir, ...releaseArgs(missing.shas.main, { deliverable: 'E2' }));
  refused(r, 'releases-missing');
  assert.match(r.output.errors[0].message, /already released: E1; nothing was written/);
  assert.deepEqual(snapshot(missing.dir), missingBytes);

  const f = releaseFolder(t);
  const before = snapshot(f.dir);
  for (const bad of ['xyz1234', 'abc', 'a'.repeat(65), 'main']) refused(cli(f.dir, ...releaseArgs(bad)), 'usage', 2);
  refused(cli(f.dir, ...releaseArgs('0000000')), 'sha-unknown');
  refused(cli(f.dir, ...releaseArgs(f.shas.main, { deliverable: 'E1,E9' })), 'deliverable-unknown');
  for (const deliverable of ['E1,E1', 'X1', '-', ' ']) refused(cli(f.dir, ...releaseArgs(f.shas.main, { deliverable })), 'usage', 2);
  refused(cli(f.dir, ...releaseArgs(f.shas.main, { pkg: '  ' })), 'usage', 2);
  for (const name of ['--package', '--deliverable', '--sha']) {
    const argv = releaseArgs(f.shas.main);
    argv.splice(argv.indexOf(name), 2);
    refused(cli(f.dir, ...argv), 'usage', 2);
  }
  refused(cli(f.dir, ...releaseArgs(f.shas.main), 'E1'), 'usage', 2);
  refused(cli(f.dir, ...releaseArgs(f.shas.main), '--environment', 'x'.repeat(301)), 'cell-too-long');
  assert.deepEqual(snapshot(f.dir), before);
});

// ---------- E150: o bloco releases que falta ----------

const RELEASES_SEPARATOR = '|---|---|---|---|---|---|';
const MODEL_FULL = path.join(here, '..', '..', 'roadmap-planner', 'scripts', 'fixtures', 'model-full.json');
// Linha de cabeçalho do bloco releases que o scaffold gera nessa língua.
const scaffoldReleasesHeader = (language) => {
  const full = JSON.parse(fs.readFileSync(MODEL_FULL, 'utf8').replace(/^﻿/, ''));
  const state = renderFiles(applyDefaults({ ...full, language: language || full.language }).model)['state.md'];
  return lineSplit(state.split('<!-- roadmap:releases -->')[1])[1];
};
// Pasta com git, sem bloco releases e com E1 já publicado no painel.
function publishedWithoutBlock(t) {
  const f = makeFolder(t, { git: true });
  okRun(cli(f.dir, 'set-status', 'E1', 'released', '--evidence', f.shas.main));
  return f;
}
const createdBlock = (header, row) => ['', '<!-- roadmap:releases -->', header, RELEASES_SEPARATOR, row, '<!-- /roadmap:releases -->'];

test('E150: release creates the missing releases block', (t) => {
  const f = makeFolder(t, { git: true });
  const state = f.read('state.md');
  assert.ok(!state.includes('roadmap:releases'));
  const args = [...releaseArgs(f.shas.main), '--date', '2026-01-05'];
  const r = cli(f.dir, ...args);
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  assert.deepEqual(r.output.changed, ['state.md', 'log.md']);
  assert.equal(r.output.result.blockCreated, true);
  const row = `| p1 | E1 | - | \`${f.shas.main}\` | 2026-01-05 | - |`;
  const header = scaffoldReleasesHeader();
  assert.equal(f.read('state.md'), `${state}${createdBlock(header, row).join('\n')}\n`);
  assert.equal(checkerErrors(f), 0);
  // C5: repetir o mesmo comando é no-op
  const bytes = snapshot(f.dir);
  const again = cli(f.dir, ...args);
  assert.equal(again.exitCode, 0, JSON.stringify(again.output.errors));
  assert.deepEqual(again.output.changed, []);
  assert.ok(!('blockCreated' in again.output.result));
  assert.deepEqual(snapshot(f.dir), bytes);

  // C2: o entregável carregado já está publicado
  const published = publishedWithoutBlock(t);
  const c2 = okRun(cli(published.dir, ...releaseArgs(published.shas.main)));
  assert.equal(c2.output.result.blockCreated, true);
  assert.equal(releaseLines(published).length, 1);
  assert.equal(checkerErrors(published), 0);

  // última linha já vazia: nenhuma segunda linha em branco
  const blank = makeFolder(t, { git: true, mutate: { 'state.md': (x) => `${x}\n` } });
  const blankState = blank.read('state.md');
  okRun(cli(blank.dir, ...releaseArgs(blank.shas.main), '--date', '2026-01-05'));
  const blankRow = `| p1 | E1 | - | \`${blank.shas.main}\` | 2026-01-05 | - |`;
  assert.equal(blank.read('state.md'), `${blankState}${createdBlock(header, blankRow).slice(1).join('\n')}\n`);

  // C3: CRLF
  const crlf = makeFolder(t, { git: true, eol: '\r\n' });
  const crlfState = crlf.read('state.md');
  okRun(cli(crlf.dir, ...releaseArgs(crlf.shas.main), '--date', '2026-01-05'));
  const crlfRow = `| p1 | E1 | - | \`${crlf.shas.main}\` | 2026-01-05 | - |`;
  assert.equal(crlf.read('state.md'), `${crlfState}${createdBlock(header, crlfRow).join('\r\n')}\r\n`);
  assert.doesNotMatch(crlf.read('state.md'), /(?<!\r)\n/);
  assert.equal(checkerErrors(crlf), 0);

  // C3: pasta em português
  const pt = makeFolder(t, { git: true });
  toPortuguese(pt);
  const ptState = pt.read('state.md');
  okRun(cli(pt.dir, ...releaseArgs(pt.shas.main), '--date', '2026-01-05'));
  const ptRow = `| p1 | E1 | - | \`${pt.shas.main}\` | 2026-01-05 | - |`;
  const ptHeader = scaffoldReleasesHeader('pt-BR');
  assert.notEqual(ptHeader, header);
  assert.equal(pt.read('state.md'), `${ptState}${createdBlock(ptHeader, ptRow).join('\n')}\n`);
  assert.equal(checkerErrors(pt), 0);
});

test('E150 broken block: release refuses without writing a second block', (t) => {
  const variants = {
    'no closer': RELEASES_BLOCK.replace('<!-- /roadmap:releases -->\n', ''),
    'opener without -->': RELEASES_BLOCK.replace('<!-- roadmap:releases -->', '<!-- roadmap:releases'),
  };
  for (const [name, broken] of Object.entries(variants)) {
    assert.notEqual(broken, RELEASES_BLOCK, name);
    const f = makeFolder(t, { git: true, mutate: { 'state.md': (x) => `${x}\n${broken}` } });
    const before = snapshot(f.dir);
    const r = cli(f.dir, ...releaseArgs(f.shas.main));
    refused(r, 'releases-missing');
    assert.match(r.output.errors[0].message, /<!-- roadmap:releases --> block in state\.md is broken/, name);
    assert.deepEqual(snapshot(f.dir), before, name);
  }
});

test('E150: set-status publicado before release names release', (t) => {
  const f = releaseFolder(t);
  const before = snapshot(f.dir);
  const r = cli(f.dir, 'set-status', 'E1', 'released', '--evidence', f.shas.main);
  refused(r, 'checker-errors', 1);
  const { message } = r.output.errors[0];
  assert.match(message, /released-no-package/);
  assert.ok(message.endsWith('; run release for E1 first (events/12-package-published.md)'), message);
  assert.deepEqual(snapshot(f.dir), before);
});

const nowBlock = (text) => text.replace(/\r\n/g, '\n').split('<!-- roadmap:now -->\n')[1].split('<!-- /roadmap:now -->')[0];
const OLD_NOW = ['Write the spec for E1.', 'Confirm the storage choice with the owner.', 'Prepare the integration branch.'];

test('E95 AC5: now troca a lista inteira, sem log, e o checker segue com 0 erros', (t) => {
  const f = makeFolder(t);
  const state = f.read('state.md');
  const log = f.read('log.md');
  const r = cli(f.dir, 'now', '--item', 'A', '--item', ' B ');
  assert.equal(r.exitCode, 0, JSON.stringify(r.output.errors));
  assert.deepEqual(r.output.changed, ['state.md']);
  assert.deepEqual(r.output.result, { now: ['A', 'B'], previous: OLD_NOW });
  assert.equal(f.read('state.md'), state.replace(nowBlock(state), '1. A\n2. B\n'));
  assert.equal(f.read('log.md'), log);
  assert.equal(checkerErrors(f), 0);
  const bytes = snapshot(f.dir);
  const again = cli(f.dir, 'now', '--item', 'A', '--item', 'B');
  assert.equal(again.exitCode, 0, JSON.stringify(again.output.errors));
  assert.deepEqual(again.output.changed, []);
  assert.deepEqual(snapshot(f.dir), bytes);
});

test('E95 AC5: now preenche um bloco vazio na ordem dada e leva as continuações dos itens antigos', (t) => {
  const empty = makeFolder(t, { mutate: { 'state.md': (x) => x.replace(nowBlock(x), '') } });
  const r = okRun(cli(empty.dir, 'now', '--item', 'Z last', '--item', 'M middle', '--item', 'A first'));
  assert.deepEqual(r.output.result.previous, []);
  assert.equal(nowBlock(empty.read('state.md')), '1. Z last\n2. M middle\n3. A first\n');
  const cont = makeFolder(t, { mutate: { 'state.md': (x) => x.replace('1. Write the spec for E1.\n', '1. Write the spec\n   for E1.\n') } });
  const c = okRun(cli(cont.dir, 'now', '--item', 'Only'));
  assert.deepEqual(c.output.result.previous, OLD_NOW);
  assert.equal(nowBlock(cont.read('state.md')), '1. Only\n');
});

test('E95 AC5/C5: now recusa sem escrever', (t) => {
  const f = makeFolder(t);
  const before = snapshot(f.dir);
  const six = Array.from({ length: 6 }, (_, i) => ['--item', `item ${i}`]).flat();
  refused(cli(f.dir, 'now', ...six), 'now-limit');
  refused(cli(f.dir, 'now'), 'usage', 2);
  refused(cli(f.dir, 'now', '--item', 'A', '--item', '   '), 'usage', 2);
  refused(cli(f.dir, 'now', 'A', '--item', 'B'), 'usage', 2);
  refused(cli(f.dir, 'now', '--item', 'x'.repeat(301)), 'cell-too-long');
  assert.deepEqual(snapshot(f.dir), before);
  const none = makeFolder(t, { mutate: { 'state.md': (x) => x.replace(/<!-- roadmap:now -->[\s\S]*<!-- \/roadmap:now -->\n/, '') } });
  const noneBytes = snapshot(none.dir);
  refused(cli(none.dir, 'now', '--item', 'A'), 'usage', 2);
  assert.deepEqual(snapshot(none.dir), noneBytes);
});

test('E95: os cinco comandos novos fecham o COMMAND_NAMES e têm linha no --help', () => {
  const added = ['drop-pending', 'supersede', 'measurement', 'release', 'now'];
  assert.deepEqual(COMMAND_NAMES.slice(-5), added);
  for (const name of added) listsCommand(name);
});

// ---------- E95: correções da revisão ----------

const replaceNow = (body) => ({ 'state.md': (x) => x.replace(nowBlock(x), body) });

test('E95 fix: now troca toda linha que não é comentário nem vazia, inclusive continuação sem recuo', (t) => {
  const body = [
    '1. Write the spec', 'for E1 lazily.', '<!-- keep me -->', '2. Confirm the storage choice with the owner.', '',
    'stray tail', '<!--', 'multi line note', '-->', '3. Prepare the integration branch.', '',
  ].join('\n');
  const f = makeFolder(t, { mutate: replaceNow(body) });
  const r = okRun(cli(f.dir, 'now', '--item', 'Only'));
  assert.deepEqual(r.output.result.previous, [
    'Write the spec for E1 lazily.', 'Confirm the storage choice with the owner. stray tail', 'Prepare the integration branch.',
  ]);
  assert.equal(nowBlock(f.read('state.md')), '1. Only\n<!-- keep me -->\n\n<!--\nmulti line note\n-->\n');
  assert.equal(checkerErrors(f), 0);
  const bytes = snapshot(f.dir);
  assert.deepEqual(okRun(cli(f.dir, 'now', '--item', 'Only')).output.changed, []);
  assert.deepEqual(snapshot(f.dir), bytes);
  // texto antes do primeiro item sai e volta em previous; um comentário aberto numa linha de item sai inteiro
  const g = makeFolder(t, { mutate: replaceNow('Lead prose\n1. a <!-- start\nend -->\n') });
  const s = okRun(cli(g.dir, 'now', '--item', 'Only'));
  assert.deepEqual(s.output.result.previous, ['Lead prose', 'a <!-- start end -->']);
  assert.equal(nowBlock(g.read('state.md')), '1. Only\n');
  assert.equal(checkerErrors(g), 0);
});

const fullFolder = (t) => {
  const f = makeFolder(t, { git: true, mutate: { 'state.md': (x) => addReleases(addInflight(x)) } });
  enableMeasurements(f);
  return f;
};

test('E95 fix: marcador de bloco dentro de um valor é recusado com block-marker sem gravar', (t) => {
  const f = fullFolder(t);
  const before = snapshot(f.dir);
  const bad = 'x <!-- /roadmap:now --> y';
  const measure = (...extra) => ['measurement', '--deliverable', 'E1', '--kind', 'run', '--detail', 'd', '--evidence', 'a.md', ...extra];
  const rel = (...extra) => [...releaseArgs(f.shas.main), ...extra];
  const calls = [
    ['now', '--item', 'fine', '--item', bad],
    ['now', '--item', '<!--roadmap:now'],
    ['add-pending', '--owner', 'owner', '--text', bad],
    ['add-pending', '--owner', '<!-- roadmap:pending -->', '--text', 'ok'],
    releaseArgs(f.shas.main, { pkg: bad }),
    rel('--environment', 'x <!-- /roadmap:releases -->'),
    rel('--package-state', bad),
    rel('--what', bad),
    measure('--status', 'x <!-- /roadmap:measurements -->'),
    measure('--recorded', bad),
    measure('--what', bad),
    measure('--evidence', bad),
    ['measurement', '--deliverable', 'E1', '--kind', bad, '--detail', 'd', '--evidence', 'a.md'],
    ['log', '--deliverable', '-', '--what', bad, '--evidence', 'a.md'],
    ['log', '--deliverable', '-', '--what', 'ok', '--evidence', bad],
    ['set-status', 'E1', 'plan', '--next', bad],
    ['set-status', 'E1', 'plan', '--evidence', bad],
    ['block-open', '--what', bad, '--affects', 'E1', '--unblocks', 'later'],
    ['block-open', '--what', 'ok', '--affects', 'E1', '--unblocks', bad],
    ['add-decision', '--deliverable', 'E1', '--decision', bad, '--scope', 'local'],
    ['add-decision', '--deliverable', 'E1', '--decision', 'ok', '--scope', 'local', '--discarded', bad],
    ['inflight-add', 'other', '--note', bad],
  ];
  for (const argv of calls) refused(cli(f.dir, ...argv), 'block-marker');
  assert.deepEqual(snapshot(f.dir), before);
  // reativar uma linha inflight e fechar um bloqueio também escrevem células
  f.write('state.md', f.read('state.md').replace('| side | live |', '| side | deleted |'));
  okRun(cli(f.dir, 'block-open', '--what', 'Vendor down', '--affects', 'E1', '--unblocks', 'vendor answers'));
  const blocked = snapshot(f.dir);
  refused(cli(f.dir, 'inflight-add', 'side', '--note', bad), 'block-marker');
  refused(cli(f.dir, 'block-close', 'BLQ-1', '--how', 'ok', '--next', `E1=${bad}`), 'block-marker');
  refused(cli(f.dir, 'block-close', 'BLQ-1', '--how', bad), 'block-marker');
  assert.deepEqual(snapshot(f.dir), blocked);
});

test('E95 fix: seta e comentário HTML comum continuam aceitos nos escritores', (t) => {
  const f = fullFolder(t);
  const text = 'a --> b <!-- note -->';
  okRun(cli(f.dir, 'now', '--item', 'a --> b', '--item', text));
  okRun(cli(f.dir, 'add-pending', '--owner', 'owner', '--text', text));
  okRun(cli(f.dir, ...releaseArgs(f.shas.main), '--environment', text, '--what', 'a --> b'));
  okRun(cli(f.dir, 'measurement', '--deliverable', 'E1', '--kind', 'run', '--detail', 'a --> b', '--status', text, '--evidence', 'a.md'));
  assert.ok(f.read('state.md').includes('1. a --> b\n'));
  assert.ok(f.read('measurements.md').includes(`| a --> b | - | - | ${text} |`));
  assert.equal(releaseLines(f).length, 1);
  assert.equal(checkerErrors(f), 0);
});

test('E95 fix: supersede devolve as pendências retiradas e conta no What padrão; reject só ganha o campo', (t) => {
  const mutate = {
    'decisions.md': addDecisions(decRow('DEC-002', 'user', 'in-force')),
    ...addPendingItems('(owner) Apply DEC-001 to the docs', '(owner) Retest DEC-001'),
  };
  const dropped = ['(owner) Apply DEC-001 to the docs', '(owner) Retest DEC-001'];
  for (const [portuguese, what] of [[false, 'DEC-001 superseded by DEC-002; 2 pending items dropped'], [true, 'DEC-001 substituída por DEC-002; 2 pendências retiradas']]) {
    const f = makeFolder(t, { mutate });
    if (portuguese) toPortuguese(f);
    const log = f.read('log.md');
    const r = okRun(cli(f.dir, 'supersede', 'DEC-001', '--by', 'DEC-002', '--date', '2026-01-07'));
    assert.deepEqual(r.output.result.dropped, dropped);
    assert.equal(splitRow(logAdded(log, f.read('log.md'))[0])[2], what);
    assert.deepEqual(okRun(cli(f.dir, 'supersede', 'DEC-001', '--by', 'DEC-002')).output.result.dropped, []);
  }
  const one = makeFolder(t, { mutate: { ...mutate, ...addPendingItems('(owner) Retest DEC-001') } });
  toPortuguese(one);
  const oneLog = one.read('log.md');
  okRun(cli(one.dir, 'supersede', 'DEC-001', '--by', 'DEC-002', '--date', '2026-01-07'));
  assert.equal(splitRow(logAdded(oneLog, one.read('log.md'))[0])[2], 'DEC-001 substituída por DEC-002; 1 pendência retirada');
  // --what dado fica como está
  const own = makeFolder(t, { mutate });
  const ownLog = own.read('log.md');
  okRun(cli(own.dir, 'supersede', 'DEC-001', '--by', 'DEC-002', '--what', 'Swapped', '--date', '2026-01-07'));
  assert.equal(splitRow(logAdded(ownLog, own.read('log.md'))[0])[2], 'Swapped');
  const rej = makeFolder(t, { mutate: withDec2() });
  const rejLog = rej.read('log.md');
  const r = okRun(cli(rej.dir, 'reject', 'DEC-002', '--decision', 'Use Postgres', '--date', '2026-01-08', '--origin', 'user'));
  assert.deepEqual(r.output.result, { id: 'DEC-003', supersedes: 'DEC-002', dropped: ['(owner) Ratify DEC-002'] });
  assert.equal(splitRow(logAdded(rejLog, rej.read('log.md'))[0])[2], 'DEC-002 rejected by the owner; DEC-003 supersedes it');
});

test('E95 fix: release aceita de 7 a 40 hexadecimais, o intervalo que o checker confere', (t) => {
  const f = makeFolder(t, { mutate: { 'state.md': addReleases } });
  const before = snapshot(f.dir);
  for (const bad of ['abcdef', 'abcd', 'a'.repeat(41), 'a'.repeat(64)]) refused(cli(f.dir, ...releaseArgs(bad)), 'usage', 2);
  assert.deepEqual(snapshot(f.dir), before);
  okRun(cli(f.dir, ...releaseArgs('abcdef1', { pkg: 'short' })));
  okRun(cli(f.dir, ...releaseArgs('A'.repeat(40), { pkg: 'long' })));
  assert.equal(releaseLines(f).length, 2);
});

test('E95 fix: as receitas citam now e drop-pending em vez de edição à mão', () => {
  const recipe = (name) => fs.readFileSync(path.join(here, '..', 'references', 'events', name), 'utf8');
  for (const [name, commands] of [
    ['02-piece-closed.md', ['roadmap.mjs" now "<folder>"']],
    ['05-blocker.md', ['roadmap.mjs" now "<folder>"', 'drop-pending']],
    ['09-revision.md', ['drop-pending "<folder>"']],
    ['18-executor-decision.md', ['drop-pending', '`now`']],
  ]) {
    const text = recipe(name);
    for (const c of commands) assert.ok(text.includes(c), `${name}: ${c}`);
    assert.doesNotMatch(text, /no command (covers|removes)|pending item by hand/, name);
  }
});

const fsError = (code) => Object.assign(new Error(`${code}: simulated`), { code });
const tmpLeft = (dir) => fs.readdirSync(dir).filter((n) => n.includes('.tmp-'));

test('pos-2.15.0 T3.4: EPERM uma vez e depois grava', (t) => {
  const f = makeFolder(t);
  const before = f.read('state.md');
  const rename = fs.renameSync;
  let calls = 0;
  t.mock.method(fs, 'renameSync', (from, to) => {
    calls += 1;
    if (calls === 1) throw fsError('EPERM');
    return rename(from, to);
  });
  okRun(cli(f.dir, 'set-status', 'E1', 'plan'));
  assert.notEqual(f.read('state.md'), before);
  assert.match(e1Row(f.read('state.md')), /\| plan \|/);
  assert.deepEqual(tmpLeft(f.dir), []);
});

test('pos-2.15.0 T3.4: EPERM em todas as tentativas dá write-failed', (t) => {
  const f = makeFolder(t);
  const before = fs.readFileSync(path.join(f.dir, 'state.md'));
  const mock = t.mock.method(fs, 'renameSync', () => { throw fsError('EPERM'); });
  refused(cli(f.dir, 'set-status', 'E1', 'plan'), 'write-failed', 2);
  assert.deepEqual(fs.readFileSync(path.join(f.dir, 'state.md')), before);
  assert.deepEqual(tmpLeft(f.dir), []);
  assert.equal(mock.mock.callCount(), 3);
});

test('pos-2.15.0 T3.4: EBUSY na escrita do temporário repete e grava', (t) => {
  const f = makeFolder(t);
  const before = f.read('state.md');
  const write = fs.writeFileSync;
  let tmpCalls = 0;
  t.mock.method(fs, 'writeFileSync', (file, ...rest) => {
    if (String(file).includes('.tmp-')) {
      tmpCalls += 1;
      if (tmpCalls === 1) throw fsError('EBUSY');
    }
    return write(file, ...rest);
  });
  okRun(cli(f.dir, 'set-status', 'E1', 'plan'));
  assert.notEqual(f.read('state.md'), before);
  assert.match(e1Row(f.read('state.md')), /\| plan \|/);
  assert.deepEqual(tmpLeft(f.dir), []);
});

test('pos-2.15.0 T3.4: ENOSPC não repete', (t) => {
  const f = makeFolder(t);
  const mock = t.mock.method(fs, 'renameSync', () => { throw fsError('ENOSPC'); });
  refused(cli(f.dir, 'set-status', 'E1', 'plan'), 'write-failed', 2);
  assert.equal(mock.mock.callCount(), 1);
  assert.deepEqual(tmpLeft(f.dir), []);
});

test('pos-2.15.0 T3.4: EPERM sempre no segundo arquivo mantém already written', (t) => {
  const f = makeFolder(t, { mutate: withDec2() });
  const bytes = (name) => fs.readFileSync(path.join(f.dir, name));
  const [decisions, state, log] = ['decisions.md', 'state.md', 'log.md'].map(bytes);
  const rename = fs.renameSync;
  const mock = t.mock.method(fs, 'renameSync', (from, to) => {
    if (path.basename(to) === 'state.md') throw fsError('EPERM');
    return rename(from, to);
  });
  const r = cli(f.dir, 'ratify', 'DEC-002', '--date', '2026-01-07');
  assert.equal(r.exitCode, 2, JSON.stringify(r.output.errors));
  assert.equal(r.output.errors[0].code, 'write-failed');
  assert.deepEqual(r.output.changed, ['decisions.md']); // refused() exige changed vazio
  assert.match(r.output.errors[0].message, /already written: decisions\.md/);
  assert.notDeepEqual(bytes('decisions.md'), decisions);
  assert.match(decLines(f.read('decisions.md')).find((l) => l.startsWith('| DEC-002 |')), /\| in-force \|$/);
  assert.deepEqual(bytes('state.md'), state);
  assert.deepEqual(bytes('log.md'), log);
  assert.deepEqual(tmpLeft(f.dir), []);
  assert.equal(mock.mock.callCount(), 4);
});

// ---------- E149: refusals say why, and a dry run never writes ----------

test('E149 dry-run: log --dry-run exits 2 and writes nothing', (t) => {
  const f = makeFolder(t);
  const before = snapshot(f.dir);
  const r = cli(f.dir, 'log', '--deliverable', 'E1', '--what', 'x', '--evidence', 'a.md', '--dry-run');
  refused(r, 'usage', 2);
  assert.equal(r.output.errors[0].message, '--dry-run is accepted only by close-from-state; nothing was written');
  assert.deepEqual(snapshot(f.dir), before);
});

test('E149 stderr: a refusal names its code in the summary and on stderr', (t) => {
  const f = makeFolder(t);
  const args = ['log', f.dir, '--deliverable', 'E1', '--what', 'x'];
  const message = 'a log row needs evidence (--evidence <ref>)';

  const txt = spawnCli(...args);
  assert.equal(txt.status, 1, txt.stderr);
  const stdout = txt.stdout.trim().split('\n');
  assert.match(stdout.at(-1), /1 error\(s\) \[evidence-missing\]/);
  assert.ok(stdout.includes(`ERROR evidence-missing: ${message}`), txt.stdout);
  assert.ok(txt.stderr.includes(`ERROR evidence-missing: ${message}`), txt.stderr);

  const js = spawnCli(...args, '--json');
  assert.equal(js.status, 1);
  const out = JSON.parse(js.stdout);
  assert.equal(out.summary.exitCode, 1);
  assert.deepEqual(out.errors, [{ code: 'evidence-missing', message }]);
  assert.equal(js.stderr, '');

  // two different codes, in order of appearance and without repetition
  const errors = ['b-code', 'a-code', 'b-code'].map((code) => ({ code, message: 'm' }));
  const summary = formatText({ command: 'x', changed: [], result: {}, errors, warnings: [] }).split('\n').at(-1);
  assert.equal(summary, 'roadmap x: changed 0 file(s), 3 error(s) [b-code, a-code], 0 warning(s)');

  // a call without error writes nothing to stderr
  const ok = spawnCli('status', f.dir);
  assert.equal(ok.status, 0, ok.stderr);
  assert.equal(ok.stderr, '');
});

test('E149 max: a size refusal states the argument maximum', (t) => {
  const f = makeFolder(t);
  const tooLong = (r, ...parts) => {
    refused(r, 'cell-too-long');
    const { message } = r.output.errors[0];
    for (const part of parts) assert.ok(message.includes(part), message);
  };
  tooLong(cli(f.dir, 'log', '--deliverable', 'E1', '--evidence', 'a.md', '--what', 'a'.repeat(301)), '--what accepts up to 300', 'it has 301');
  tooLong(cli(f.dir, 'log', '--deliverable', 'E1', '--what', 'ok', '--evidence', 'a'.repeat(299)), 'accepts up to 300', 'it has 301', 'backticks');
  tooLong(cli(f.dir, 'add-decision', '--deliverable', 'E1', '--decision', 'x'.repeat(301), '--scope', 'local'), 'accepts up to 300');

  okRun(cli(f.dir, 'block-open', '--what', 'Vendor', '--affects', 'E1', '--unblocks', 'ok', '--date', '2026-01-05'));
  const before = snapshot(f.dir);
  const added = 'BLQ-1 closed: '.length;
  tooLong(cli(f.dir, 'block-close', 'BLQ-1', '--how', 'h'.repeat(300)), `--how accepts up to ${300 - added} characters`, 'it has 300');
  const marked = cli(f.dir, 'block-close', 'BLQ-1', '--how', 'see <!-- roadmap:log -->');
  refused(marked, 'block-marker');
  assert.match(marked.output.errors[0].message, /^--how contains/);
  assert.deepEqual(snapshot(f.dir), before);
  okRun(cli(f.dir, 'block-close', 'BLQ-1', '--how', 'h'.repeat(300 - added), '--date', '2026-01-06'));
});

test('E149 block-open: block-open accepts a --what that fits the blocker cell', (t) => {
  const f = makeFolder(t);
  const open = (what) => cli(f.dir, 'block-open', '--what', what, '--affects', 'E1', '--unblocks', 'ok', '--date', '2026-01-05');
  const what = `${'abcd '.repeat(59)}abcde`;
  assert.equal(what.length, 300);

  const before = snapshot(f.dir);
  const long = open(`${what}f`);
  refused(long, 'cell-too-long');
  assert.equal(long.output.errors[0].message, '--what accepts up to 300 characters; it has 301');
  assert.deepEqual(snapshot(f.dir), before);

  okRun(open(what));
  const rowOf = (name, text) => lineSplit(f.read(name)).find((l) => l.includes(text));
  assert.equal(cellsOf(rowOf('state.md', '| BLQ-1 |'))[1], what);
  const logged = cellsOf(rowOf('log.md', 'BLQ-1 opened'))[2];
  assert.ok(logged.length <= 300 && logged.endsWith('…'), logged);
  assert.equal(cli(f.dir, 'brief').output.result.checker.errors, 0);

  // the default --what of release is cut to fit; one given by the caller is measured whole
  const r = releaseFolder(t);
  okRun(cli(r.dir, ...releaseArgs(r.shas.main), '--environment', 'x'.repeat(300), '--date', '2026-01-05'));
  const published = cellsOf(lineSplit(r.read('log.md')).find((l) => l.includes('package p1 published')))[2];
  assert.ok(published.length <= 300 && published.endsWith('…'), published);
  const released = snapshot(r.dir);
  refused(cli(r.dir, ...releaseArgs(r.shas.main, { pkg: 'p2' }), '--what', 'y'.repeat(301)), 'cell-too-long');
  assert.deepEqual(snapshot(r.dir), released);
});

test('E168 T1: release refuses a banned phrase past the cut of the log text in --environment or --package-state', (t) => {
  const f = releaseFolder(t);
  // fits the cell, and ends past the point where "package p1 published to ..." is cut
  const long = `${'abcd '.repeat(57)}ab this commit`;
  assert.equal(long.length, 299);
  const before = snapshot(f.dir);
  for (const arg of ['--environment', '--package-state']) {
    const r = cli(f.dir, ...releaseArgs(f.shas.main), arg, long, '--date', '2026-01-05');
    refused(r, 'banned-phrase');
    assert.equal(r.output.errors[0].message, `${arg} contains the banned phrase "this commit"`);
    assert.deepEqual(snapshot(f.dir), before);
  }
});

test('E149 banned: a banned phrase is refused even where the log copy would be cut, under the argument name', (t) => {
  const f = makeFolder(t);
  const open = (what) => cli(f.dir, 'block-open', '--what', what, '--affects', 'E1', '--unblocks', 'ok', '--date', '2026-01-05');
  // the phrase ends at character 300, past the point where the prefixed log copy is cut
  const what = `${'abcd '.repeat(57)}ab this commit`;
  assert.equal(what.length, 299);
  const before = snapshot(f.dir);
  const r = open(what);
  refused(r, 'banned-phrase');
  assert.equal(r.output.errors[0].message, '--what contains the banned phrase "this commit"');
  assert.deepEqual(snapshot(f.dir), before);

  okRun(open('Vendor'));
  const opened = snapshot(f.dir);
  const closed = cli(f.dir, 'block-close', 'BLQ-1', '--how', 'see this commit');
  refused(closed, 'banned-phrase');
  assert.equal(closed.output.errors[0].message, '--how contains the banned phrase "this commit"');
  assert.deepEqual(snapshot(f.dir), opened);
});

test('E149 unknown-id: an unknown id refusal says how to cite another roadmap', (t) => {
  const f = makeFolder(t);
  const log = (what) => cli(f.dir, 'log', '--deliverable', '-', '--what', what, '--evidence', 'a.md');
  const before = snapshot(f.dir);
  const r = log('see DEC-999');
  refused(r, 'checker-errors');
  const { message } = r.output.errors[0];
  assert.ok(message.includes('unknown-id'), message);
  assert.ok(message.includes('; if it belongs to another roadmap, cite it without the hyphen and with its folder, as in "DEC 152 of roadmap-<folder>"'), message);
  assert.deepEqual(snapshot(f.dir), before);
  okRun(log('see DEC 999 of roadmap-x'));
});
