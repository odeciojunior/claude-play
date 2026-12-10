// Offline and free: the batch folders are built by hand (or by runBatch with a fake exec that never forwards claude).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync, cpSync, copyFileSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { LIMITS, checkAuthorization, costOfTranscripts, checkSums } from './lote-gate.mjs';
import * as lotGate from './lote-gate.mjs';
import * as tracker from '../../plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs';
import { runBatch } from './run-batch.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(here, 'lote-gate.mjs');
const COMMIT = 'abcdef0123456789abcdef0123456789abcdef01';
const OPUS = 'claude-opus-5-5';
const SENTENCE = `Lote no commit ${COMMIT.slice(0, 7)}, teto US$ 18,00.`;
const HEADER = '| ID | Data | Entregável | Decisão | Alternativa descartada | Contradiz | Revisitar quando | Origem | Status |';

// ---- helpers ----

function tmp(t) {
  const base = mkdtempSync(join(tmpdir(), 'lote-gate-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  return base;
}

const row = ({ id = 'DEC-100', entregavel = 'E53', decision = SENTENCE, origin = 'dono', status = 'vigente' } = {}) =>
  `| ${id} | 2026-11-26 | ${entregavel} | ${decision} | outra \\| coisa | - | - | ${origin} | ${status} |`;

const decisionsText = (...rows) =>
  ['# Decisões', '', '<!-- roadmap:decisions -->', HEADER, '|---|---|---|---|---|---|---|---|---|', ...(rows.length ? rows : [row()]), '<!-- /roadmap:decisions -->', ''].join('\n');

// The gate reads only docs/plans/<folder of the entry>/decisions.md under its root. The tests of everything else keep
// one table per lot: gate and main below copy it to that place, with the lot's temporary folder as the injected root.
// The tests of the path rule itself call lotGate.gate and lotGate.main directly.
function placed(decisions, entregavel) {
  const root = dirname(decisions);
  const folder = Object.hasOwn(lotGate.BATCHES, entregavel) ? lotGate.BATCHES[entregavel].folder : undefined;
  if (!folder || !existsSync(decisions)) return { root, decisions };
  const file = join(root, 'docs', 'plans', folder, 'decisions.md');
  mkdirSync(dirname(file), { recursive: true });
  copyFileSync(decisions, file);
  return { root, decisions: file };
}

function gate(opts) {
  const { root, decisions } = placed(opts.decisions, opts.entregavel);
  return lotGate.gate({ ...opts, decisions }, { root });
}

function main(argv) {
  const at = argv.indexOf('--decisions') + 1;
  if (at === 0 || argv[at] === undefined) return lotGate.main(argv);
  const { root, decisions } = placed(argv[at], argv[argv.indexOf('--entregavel') + 1]);
  return lotGate.main(argv.with(at, decisions), { root });
}

// An empty batch folder beside a valid decisions.md.
function lot(t, text = decisionsText()) {
  const base = tmp(t);
  const out = join(base, 'out');
  mkdirSync(out);
  const decisions = join(base, 'decisions.md');
  writeFileSync(decisions, text);
  const opts = { out, commit: COMMIT, autorizacao: 'DEC-100', entregavel: 'E53', decisions };
  return { base, out, decisions, opts, run: () => gate(opts) };
}

// opus output costs US$ 20 per million tokens in prices.json, so the transcript cost of a message is exact.
const message = ({ usd = 0.5, model = OPUS } = {}) => ({
  type: 'assistant',
  message: { id: `msg_${randomUUID()}`, role: 'assistant', model, content: [], usage: { input_tokens: 0, output_tokens: Math.round((usd * 1e6) / 20) } },
});
const userLine = { type: 'user', message: { role: 'user', content: 'run E5' } };
const jsonl = (lines) => lines.map((l) => JSON.stringify(l)).join('\n') + '\n';

function writeSession(dir, { id = randomUUID(), lines, usd = 0.5, agents = [] } = {}) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${id}.jsonl`), jsonl(lines ?? [userLine, message({ usd })]));
  if (agents.length) {
    const sub = join(dir, id, 'subagents');
    mkdirSync(sub, { recursive: true });
    agents.forEach((a, i) => {
      writeFileSync(join(sub, `agent-${i}.jsonl`), jsonl(a));
      writeFileSync(join(sub, `agent-${i}.meta.json`), JSON.stringify({ description: 'E5:spec' }));
    });
  }
  return id;
}

function seal(dir) {
  const paths = existsSync(join(dir, 'aggregate.json')) ? ['aggregate.json'] : [];
  const walk = (rel) => {
    for (const e of readdirSync(join(dir, rel), { withFileTypes: true })) {
      if (e.isDirectory()) walk(`${rel}/${e.name}`);
      else paths.push(`${rel}/${e.name}`);
    }
  };
  walk('private');
  writeFileSync(join(dir, 'SHA256SUMS'), paths.sort().map((p) => `${createHash('sha256').update(readFileSync(join(dir, p))).digest('hex')}  ${p}\n`).join(''));
}

const STRUCTURAL = { haiku: 2, sonnet: 3, opus: 1, fable: 0, other: 0, weighted: 102 };
let stampCount = 0;

// One run folder in the layout of the harness. attempt/aggregate override fields (undefined removes them in the JSON).
function writeRun(out, { attempt = {}, aggregate = {}, sessions = [{}], agents = { discovery: {}, 'spec-load1': {} }, metrics, listed, privateAttempts = true, noAggregate = false } = {}) {
  stampCount += 1;
  const name = `parada-retomada-20261126-${String(120000 + stampCount)}`;
  const dir = join(out, name);
  const priv = join(dir, 'private');
  mkdirSync(priv, { recursive: true });
  const ids = sessions.map((s) => writeSession(join(priv, 'transcripts', '1'), s));
  const entry = { n: 1, status: 'valid', integrated: true, costUsd: 1, counters: { structural: STRUCTURAL }, sessionModels: { parada: 'opus', retomada: 'opus' }, modelDivergence: false, ...attempt };
  const agg = {
    variant: 'parada-retomada', requested: 1, requestedModel: 'opus', plugin: { version: '9.9.9', commit: COMMIT },
    superpowers: { version: '5.0.0', commit: 'ausente' }, cli: '2.1.0 (Claude Code)', permissionMode: 'acceptEdits', attempts: [entry], ...aggregate,
  };
  if (!noAggregate) writeFileSync(join(dir, 'aggregate.json'), JSON.stringify(agg, null, 2) + '\n');
  if (privateAttempts) writeFileSync(join(priv, 'attempts.json'), JSON.stringify({ attempts: [{ n: 1, sessions: listed ?? ids }] }));
  mkdirSync(join(priv, 'metrics', '1'), { recursive: true });
  writeFileSync(join(priv, 'metrics', '1', 'metrics.json'), metrics ?? JSON.stringify({ runs: [{ agents }] }));
  seal(dir);
  return { name, dir, ids };
}

const valid = (out, costUsd = 1, extra = {}) => writeRun(out, { ...extra, attempt: { costUsd, ...extra.attempt } });
const denied = (out, usd = 0.5, extra = {}) =>
  writeRun(out, { privateAttempts: false, sessions: [{ usd }], ...extra, attempt: { status: 'denied', sessionCount: 1, integrated: undefined, costUsd: undefined, counters: undefined, sessionModels: undefined, ...extra.attempt } });

// ---- authorization ----

test('LIMITS holds the constants of DEC-017', () => {
  assert.deepEqual(LIMITS, { capUsd: 18, perRunUsd: 6, reserveUsd: 5.5, validGoal: 3, invalidLimit: 2, spent: ['DEC-025', 'DEC-031', 'DEC-040'], folder: 'roadmap-pos-2-10-4' });
});

test('authorization is accepted from the two origins and with the cap at the end of a sentence', () => {
  for (const r of [
    row(),
    row({ origin: 'dono (delegado, opus)' }),
    row({ decision: `Commit ${COMMIT} autorizado com teto de US$ 18.` }),
    row({ decision: `Teto US$ 18 \\| commit ${COMMIT.slice(0, 12)}` }),
  ]) {
    assert.deepEqual(checkAuthorization({ decisionsText: decisionsText(row({ id: 'DEC-099' }), r), id: 'DEC-100', commit: COMMIT, entregavel: 'E53' }), { ok: true, why: 'ok' }, r);
  }
});

test('authorization columns are found by the header, whatever their order', () => {
  const table = (entregavel) => ['<!-- roadmap:decisions -->', '| Status | Origem | Decisão | Entregável | ID |', '|---|---|---|---|---|', `| vigente | dono | ${SENTENCE} | ${entregavel} | DEC-100 |`, '<!-- /roadmap:decisions -->'].join('\r\n');
  assert.equal(checkAuthorization({ decisionsText: table('E53'), id: 'DEC-100', commit: COMMIT, entregavel: 'E53' }).ok, true);
});

test('authorization: uma DEC do E53 é recusada quando o lote pede E104', (t) => {
  const a = checkAuthorization({ decisionsText: decisionsText(), id: 'DEC-100', commit: COMMIT, entregavel: 'E104' });
  assert.deepEqual(a, { ok: false, why: 'DEC-100: entregável diferente de E104' });
  const r = gate({ ...lot(t).opts, entregavel: 'E104' });
  assert.equal(r.verdict, 'parar');
  assert.match(r.reason, /entregável diferente de E104/);
  const own = lot(t, decisionsText(row({ entregavel: 'E104' })));
  assert.equal(gate({ ...own.opts, entregavel: 'E104' }).verdict, 'pode-seguir');
});

const REFUSALS = {
  'missing id': decisionsText(row({ id: 'DEC-101' })),
  'other deliverable': decisionsText(row({ entregavel: 'E52' })),
  pendente: decisionsText(row({ status: 'pendente' })),
  'delegated to Fable': decisionsText(row({ origin: 'dono (delegado, Fable)' })),
  'without the SHA': decisionsText(row({ decision: 'Lote autorizado, teto US$ 18,00.' })),
  'another SHA': decisionsText(row({ decision: 'Lote no commit 1234567, teto US$ 18,00.' })),
  'SHA shorter than 7': decisionsText(row({ decision: `Lote no commit ${COMMIT.slice(0, 6)}, teto US$ 18,00.` })),
  'without the cap': decisionsText(row({ decision: `Lote no commit ${COMMIT.slice(0, 7)}.` })),
  'cap US$ 180': decisionsText(row({ decision: `Commit ${COMMIT.slice(0, 7)}, teto US$ 180.` })),
  'cap US$ 18,50': decisionsText(row({ decision: `Commit ${COMMIT.slice(0, 7)}, teto US$ 18,50.` })),
  'cap US$ 18.5': decisionsText(row({ decision: `Commit ${COMMIT.slice(0, 7)}, teto US$ 18.5` })),
  'repeated id': decisionsText(row(), row()),
  'row outside the table': `${decisionsText(row({ id: 'DEC-101' }))}\n${row()}\n`,
  'no table': `# Decisões\n\n${HEADER}\n${row()}\n`,
  'column missing': decisionsText().replace('| Status |', '| Estado |'),
};

for (const [name, text] of Object.entries(REFUSALS)) {
  test(`authorization refused (${name}): parar before the first run`, (t) => {
    const a = checkAuthorization({ decisionsText: text, id: 'DEC-100', commit: COMMIT, entregavel: 'E53' });
    assert.equal(a.ok, false);
    assert.ok(a.why.length > 0);
    const r = lot(t, text).run();
    assert.equal(r.verdict, 'parar');
    assert.match(r.reason, /autorização/);
    assert.deepEqual(r.executions, []);
    assert.equal(r.nextMaxBudgetUsd, null);
  });
}

test('an unreadable decisions.md is parar, without its path in the reason', (t) => {
  const l = lot(t);
  const r = gate({ ...l.opts, decisions: join(l.base, 'nao-existe.md') });
  assert.equal(r.verdict, 'parar');
  assert.match(r.reason, /autorização/);
  assert.ok(!r.reason.includes('lote-gate-'));
});

test('an empty batch with a valid authorization may go on with US$ 3.00', (t) => {
  const l = lot(t);
  writeFileSync(join(l.out, 'parada-retomada-arquivo.txt'), 'not a folder');
  mkdirSync(join(l.out, 'completo-20261126-120000'));
  assert.deepEqual(l.run(), { executions: [], valid: 0, invalid: 0, accumulatedUsd: 0, verdict: 'pode-seguir', reason: 'ok', nextMaxBudgetUsd: '3.00' });
});

// ---- valid runs, counters and repetition labels ----

test('a valid run reports counters, models and repetition labels', (t) => {
  const l = lot(t);
  const agents = Object.fromEntries(['spec-load2', 'spec-load1', 'spec-load2-head', 'discovery-retry3', 'preflight:reread-g0', 't1:impl'].map((k) => [k, { calls: 1 }]));
  const { name } = valid(l.out, 1.25, { agents });
  const r = l.run();
  assert.deepEqual(r.executions, [
    {
      folder: name, class: 'valida', status: 'valid', costUsd: 1.25,
      counters: { haiku: 2, sonnet: 3, opus: 1, weighted: 102, weightedNoHaiku: 100 },
      sessionModels: { parada: 'opus', retomada: 'opus' }, modelDivergence: false, caveat: false,
      repeatLabels: ['discovery-retry3', 'preflight:reread-g0', 'spec-load2'],
    },
  ]);
  assert.equal(r.valid, 1);
  assert.equal(r.invalid, 0);
  assert.equal(r.accumulatedUsd, 1.25);
  assert.equal(r.verdict, 'pode-seguir', r.reason);
});

test('repetition labels cover load2 to load5 and -retry<n> at the end only', (t) => {
  const l = lot(t);
  const keys = ['a-load5', 'a-load6', 'a-load12', 'x-retry12', 'x-retry', 'x-retry1-head', 'plan'];
  valid(l.out, 1, { agents: Object.fromEntries(keys.map((k) => [k, {}])) });
  assert.deepEqual(l.run().executions[0].repeatLabels, ['a-load5', 'x-retry12']);
});

test('unreadable metrics.json or a valid run without counters or models is parar', (t) => {
  for (const [extra, why] of [
    [{ metrics: '{' }, /metrics\.json/],
    [{ metrics: '{"runs":[]}' }, /metrics\.json/],
    [{ attempt: { counters: undefined } }, /contadores/],
    [{ attempt: { counters: { structural: { haiku: 1, sonnet: 1, opus: 1 } } } }, /contadores/],
    [{ attempt: { sessionModels: undefined } }, /sessionModels/],
  ]) {
    const l = lot(t);
    valid(l.out, 1, extra);
    const r = l.run();
    assert.equal(r.verdict, 'parar');
    assert.match(r.reason, why);
  }
});

test('model divergence: one phase outside opus is a caveat, both are parar, a null phase does not count', (t) => {
  for (const [sessionModels, caveat, verdict] of [
    [{ parada: 'opus', retomada: 'sonnet' }, true, 'pode-seguir'],
    [{ parada: 'sonnet', retomada: 'opus' }, true, 'pode-seguir'],
    [{ parada: 'sonnet', retomada: null }, true, 'pode-seguir'],
    [{ parada: 'opus', retomada: null }, false, 'pode-seguir'],
    [{ parada: 'sonnet', retomada: 'haiku' }, true, 'parar'],
  ]) {
    const l = lot(t);
    valid(l.out, 1, { attempt: { sessionModels, modelDivergence: caveat } });
    const r = l.run();
    assert.equal(r.verdict, verdict, JSON.stringify(sessionModels));
    assert.equal(r.executions[0].caveat, caveat, JSON.stringify(sessionModels));
    assert.deepEqual(r.executions[0].sessionModels, sessionModels);
    assert.equal(r.valid, 1);
  }
});

test('válida com extraSessions soma o maior entre costUsd e o custo das transcrições', (t) => {
  for (const [attempt, costUsd] of [
    [{ costUsd: 1, extraSessions: 1 }, 2],
    [{ costUsd: 3, extraSessions: 1 }, 3],
    [{ costUsd: 1 }, 1],
  ]) {
    const l = lot(t);
    writeRun(l.out, { attempt, sessions: [{ id: 'listada', usd: 1.5 }, { id: 'extra', usd: 0.5 }], listed: ['listada'] });
    const r = l.run();
    assert.equal(r.executions[0].costUsd, costUsd, JSON.stringify(attempt));
    assert.equal(r.accumulatedUsd, costUsd, JSON.stringify(attempt));
    assert.equal(r.verdict, 'pode-seguir', r.reason);
  }
});

const SHORT_COPY = /transcrições: 1 \.jsonl, menos que 2 \(sessões listadas e extraSessions\)/;
const invalidRun = (out, extra) => writeRun(out, { ...extra, attempt: { status: 'invalid', reason: 'sem-agentes', integrated: undefined, ...extra.attempt } });

test('extraSessions sem a transcrição copiada é parar em execução válida, inválida e negada', (t) => {
  for (const [kind, make] of [['valid', (out, extra) => valid(out, 1, extra)], ['invalid', invalidRun], ['denied', (out, extra) => denied(out, 0.5, extra)]]) {
    const short = lot(t);
    const run = make(short.out, { attempt: { extraSessions: 1 }, sessions: [{ id: 'sid-fab-a' }], listed: ['sid-fab-a'] });
    const r = short.run();
    assert.equal(r.verdict, 'parar', kind);
    assert.equal(r.nextMaxBudgetUsd, null, kind);
    assert.match(r.reason, SHORT_COPY, kind);
    assert.ok(!r.reason.includes('sid-fab') && !r.reason.includes(short.base) && !r.reason.includes(run.dir), kind);
    const full = lot(t);
    make(full.out, { attempt: { extraSessions: 1 }, sessions: [{ id: 'sid-fab-a' }, { id: 'sid-fab-b' }], listed: ['sid-fab-a'] });
    assert.equal(full.run().verdict, 'pode-seguir', `${kind}: ${full.run().reason}`);
  }
});

test('extraSessions que não é contagem é parar', (t) => {
  for (const extraSessions of ['1', -1, 0.5]) {
    const l = lot(t);
    valid(l.out, 1, { attempt: { extraSessions } });
    const r = l.run();
    assert.equal(r.verdict, 'parar', String(extraSessions));
    assert.match(r.reason, /extraSessions/);
  }
});

test('negada com menos transcrições que sessionCount mais extraSessions é parar', (t) => {
  for (const [attempt, expected] of [
    [{ sessionCount: 2 }, 2],
    [{ sessionCount: 2, extraSessions: 1 }, 3],
  ]) {
    const sessions = Array.from({ length: expected }, (_, i) => ({ id: `sid-fab-${i}` }));
    const short = lot(t);
    denied(short.out, 0.5, { attempt, sessions: sessions.slice(1) });
    const r = short.run();
    assert.equal(r.verdict, 'parar', JSON.stringify(attempt));
    assert.equal(r.nextMaxBudgetUsd, null);
    assert.match(r.reason, new RegExp(`transcrições: ${expected - 1} \\.jsonl, menos que ${expected} `));
    const full = lot(t);
    denied(full.out, 0.5, { attempt, sessions });
    assert.equal(full.run().verdict, 'pode-seguir', full.run().reason);
  }
});

test('negada sem sessionCount inteiro e positivo é parar', (t) => {
  for (const sessionCount of [undefined, null, '1', 0, -1, 1.5]) {
    const l = lot(t);
    denied(l.out, 0.5, { attempt: { sessionCount } });
    const r = l.run();
    assert.equal(r.verdict, 'parar', String(sessionCount));
    assert.equal(r.nextMaxBudgetUsd, null, String(sessionCount));
    assert.match(r.reason, /sessionCount ausente ou não é um inteiro positivo/, String(sessionCount));
  }
});

// ---- SHA256SUMS and incomplete folders ----

const breaks = {
  tampered: (dir) => writeFileSync(join(dir, 'aggregate.json'), readFileSync(join(dir, 'aggregate.json'), 'utf8') + ' '),
  missing: (dir) => rmSync(join(dir, 'SHA256SUMS')),
  'uncovered private file': (dir) => writeFileSync(join(dir, 'private', 'extra.log'), 'x'),
  'uncovered aggregate': (dir) => writeFileSync(join(dir, 'SHA256SUMS'), readFileSync(join(dir, 'SHA256SUMS'), 'utf8').split('\n').filter((x) => !x.endsWith('  aggregate.json')).join('\n')),
  'line for an absent file': (dir) => writeFileSync(join(dir, 'SHA256SUMS'), `${'0'.repeat(64)}  private/ausente.log\n`, { flag: 'a' }),
  'path leaving the folder': (dir) => {
    writeFileSync(join(dir, '..', 'fora.txt'), 'x');
    writeFileSync(join(dir, 'SHA256SUMS'), `${createHash('sha256').update('x').digest('hex')}  ../fora.txt\n`, { flag: 'a' });
  },
  'malformed line': (dir) => writeFileSync(join(dir, 'SHA256SUMS'), 'nada\n', { flag: 'a' }),
};

for (const [name, spoil] of Object.entries(breaks)) {
  test(`SHA256SUMS ${name}: parar, not counted as valid, transcript cost shown`, (t) => {
    const l = lot(t);
    const run = valid(l.out, 1, { sessions: [{ usd: 0.75 }] });
    assert.deepEqual(checkSums(run.dir), { ok: true, why: 'ok' });
    spoil(run.dir);
    assert.equal(checkSums(run.dir).ok, false);
    const r = l.run();
    assert.equal(r.verdict, 'parar');
    assert.equal(r.valid, 0);
    assert.match(r.reason, /SHA256SUMS/);
    assert.match(r.reason, /transcrições: US\$ 0\.750000/);
    assert.ok(!r.reason.includes(run.ids[0]) && !r.reason.includes(l.base));
  });
}

test('a folder without aggregate.json is incompleta and its transcripts enter the total', (t) => {
  const l = lot(t);
  const run = writeRun(l.out, { noAggregate: true, privateAttempts: false, sessions: [{ usd: 1.5 }] });
  writeSession(join(run.dir, 'private', 'transcripts', '2'), { usd: 0.25 });
  const r = l.run();
  assert.deepEqual(r.executions, [{ folder: run.name, class: 'incompleta', status: null, costUsd: 1.75 }]);
  assert.equal(r.accumulatedUsd, 1.75);
  assert.equal(r.verdict, 'parar');
  assert.match(r.reason, /aggregate\.json/);
  assert.match(r.reason, /US\$ 1\.750000/);
  assert.equal(r.valid, 0);
  assert.equal(r.invalid, 0);
});

test('an incomplete folder with an unpriced transcript has an unknown cost', (t) => {
  const l = lot(t);
  writeRun(l.out, { noAggregate: true, privateAttempts: false, sessions: [{ lines: [userLine] }] });
  const r = l.run();
  assert.equal(r.executions[0].costUsd, null);
  assert.equal(r.verdict, 'parar');
  assert.match(r.reason, /desconhecido/);
});

test('uma subpasta sem o prefixo parada-retomada- com aggregate.json é parar e é nomeada sem caminho', (t) => {
  const l = lot(t);
  mkdirSync(join(l.out, 'sem-agregado'));
  assert.equal(l.run().verdict, 'pode-seguir');
  const stray = join(l.out, 'completo-20261126-120000');
  mkdirSync(stray);
  writeFileSync(join(stray, 'aggregate.json'), '{}');
  const r = l.run();
  assert.equal(r.verdict, 'parar');
  assert.equal(r.nextMaxBudgetUsd, null);
  assert.match(r.reason, /completo-20261126-120000/);
  assert.ok(!r.reason.includes('sem-agregado') && !r.reason.includes('lote-gate-'));
  assert.deepEqual(r.executions, []);
});

test('pasta incompleta sem private/transcripts/ tem custo desconhecido e é parar', (t) => {
  const l = lot(t);
  const name = 'parada-retomada-20261126-110000';
  mkdirSync(join(l.out, name));
  const r = l.run();
  assert.deepEqual(r.executions, [{ folder: name, class: 'incompleta', status: null, costUsd: null }]);
  assert.equal(r.verdict, 'parar');
  assert.match(r.reason, /desconhecido \(sem pasta de transcrições\)/);
});

test('an unreadable aggregate.json is incompleta', (t) => {
  const l = lot(t);
  const run = valid(l.out);
  writeFileSync(join(run.dir, 'aggregate.json'), '{');
  seal(run.dir);
  const r = l.run();
  assert.equal(r.executions[0].class, 'incompleta');
  assert.equal(r.verdict, 'parar');
});

// ---- contract ----

for (const [name, extra, why] of [
  ['variant', { aggregate: { variant: 'completo' } }, /variant/],
  ['requested', { aggregate: { requested: 2 } }, /requested/],
  ['two attempts', { aggregate: { attempts: [{ n: 1, status: 'valid' }, { n: 2, status: 'valid' }] } }, /tentativa/],
  ['no attempt', { aggregate: { attempts: [] } }, /tentativa/],
  ['requestedModel', { aggregate: { requestedModel: 'sonnet' } }, /requestedModel/],
  ['plugin.commit', { aggregate: { plugin: { version: '9.9.9', commit: '1'.repeat(40) } } }, /plugin\.commit/],
  ['cli absent', { aggregate: { cli: undefined } }, /cli/],
]) {
  test(`contract: ${name} off is parar`, (t) => {
    const l = lot(t);
    valid(l.out, 1, extra);
    const r = l.run();
    assert.equal(r.verdict, 'parar');
    assert.match(r.reason, why);
    assert.equal(r.executions.length, 1);
  });
}

for (const [name, aggregate, why] of [
  ['cli', { cli: '2.2.0 (Claude Code)' }, /cli/],
  ['superpowers.version', { superpowers: { version: '5.0.1', commit: 'ausente' } }, /superpowers/],
  ['superpowers.commit', { superpowers: { version: '5.0.0', commit: '2'.repeat(40) } }, /superpowers/],
  ['permissionMode', { permissionMode: 'bypassPermissions' }, /permissionMode/],
]) {
  test(`contract: ${name} different between two runs is parar`, (t) => {
    const l = lot(t);
    valid(l.out);
    const second = valid(l.out, 1, { aggregate });
    const r = l.run();
    assert.equal(r.verdict, 'parar');
    assert.match(r.reason, why);
    assert.ok(r.reason.includes(second.name));
    assert.equal(r.executions.length, 2);
  });
}

// ---- invalid and denied ----

test('a denied run without attempts.json is invalida with the cost of its transcripts; two of them close the batch', (t) => {
  const l = lot(t);
  const first = denied(l.out, 0.4);
  let r = l.run();
  assert.deepEqual(r.executions, [{ folder: first.name, class: 'invalida', status: 'denied', costUsd: 0.4 }]);
  assert.equal(r.invalid, 1);
  assert.equal(r.accumulatedUsd, 0.4);
  assert.equal(r.verdict, 'pode-seguir', r.reason);
  denied(l.out, 0.6, { privateAttempts: true, attempt: { status: 'invalid', reason: 'retomada-incompleta' } });
  r = l.run();
  assert.equal(r.invalid, 2);
  assert.equal(r.accumulatedUsd, 1);
  assert.equal(r.verdict, 'fechar', r.reason);
  assert.match(r.reason, /inválidas/);
  assert.equal(r.nextMaxBudgetUsd, null);
});

const UNFINISHED = [
  ['invalid', (out, usd, extra) => invalidRun(out, { sessions: [{ usd }], ...extra })],
  ['denied', (out, usd, extra) => denied(out, usd, extra)],
];

test('an invalid or denied run counts the larger of its recorded costUsd and the transcript cost', (t) => {
  for (const [kind, make] of UNFINISHED) {
    for (const [costUsd, counted] of [[2, 2], [0.2, 0.5], [0, 0.5], [undefined, 0.5], [null, 0.5], ['2', 0.5], [-1, 0.5]]) {
      const l = lot(t);
      make(l.out, 0.5, { attempt: { costUsd } });
      const r = l.run();
      const label = `${kind} ${JSON.stringify(costUsd)}`;
      assert.equal(r.executions[0].costUsd, counted, label);
      assert.equal(r.accumulatedUsd, counted, label);
      assert.equal(r.verdict, 'pode-seguir', `${label}: ${r.reason}`);
    }
  }
});

test('a recorded costUsd above US$ 6 stops an invalid or denied run', (t) => {
  for (const [kind, make] of UNFINISHED) {
    const l = lot(t);
    make(l.out, 0.5, { attempt: { costUsd: 6.01 } });
    const r = l.run();
    assert.equal(r.verdict, 'parar', `${kind}: ${r.reason}`);
    assert.match(r.reason, /custo US\$ 6\.010000 acima de US\$ 6\.00/, kind);
  }
});

test('a recorded costUsd does not hide an unknown transcript cost of an invalid or denied run', (t) => {
  for (const [kind, make] of UNFINISHED) {
    const l = lot(t);
    make(l.out, 0.5, { attempt: { costUsd: 2 }, sessions: [{ lines: [userLine] }] });
    const r = l.run();
    assert.equal(r.executions[0].costUsd, null, kind);
    assert.equal(r.verdict, 'parar', kind);
    assert.match(r.reason, /desconhecido/, kind);
  }
});

test('a valid run without integration is parar', (t) => {
  const l = lot(t);
  valid(l.out, 1, { attempt: { integrated: false } });
  const r = l.run();
  assert.equal(r.executions[0].class, 'valida-sem-integracao');
  assert.equal(r.valid, 0);
  assert.equal(r.verdict, 'parar');
  assert.match(r.reason, /integra/);
});

test('an invalid run without a session costs zero, is parar and does not count as invalid', (t) => {
  const l = lot(t);
  denied(l.out, 0, { sessions: [], privateAttempts: true, attempt: { status: 'invalid', reason: 'preflight-processo-matador' } });
  const r = l.run();
  assert.equal(r.executions[0].class, 'invalida-sem-sessao');
  assert.equal(r.executions[0].costUsd, 0);
  assert.equal(r.invalid, 0);
  assert.equal(r.verdict, 'parar');
  assert.match(r.reason, /sem sessão/);
});

test('an unknown status is parar and its transcripts enter the total', (t) => {
  const l = lot(t);
  valid(l.out, 1, { attempt: { status: 'running' }, sessions: [{ usd: 0.3 }] });
  const r = l.run();
  assert.equal(r.verdict, 'parar');
  assert.match(r.reason, /status/);
  assert.equal(r.accumulatedUsd, 0.3);
  assert.equal(r.valid, 0);
  assert.equal(r.invalid, 0);
});

test('a valid run needs a numeric costUsd and its own transcripts', (t) => {
  for (const [extra, why] of [
    [{ attempt: { costUsd: undefined } }, /costUsd/],
    [{ attempt: { costUsd: '1' } }, /costUsd/],
    [{ sessions: [] }, /sem sessão/],
  ]) {
    const l = lot(t);
    writeRun(l.out, extra);
    const r = l.run();
    assert.equal(r.verdict, 'parar');
    assert.match(r.reason, why);
  }
});

const UNKNOWN_COSTS = {
  unpriced: { lines: [userLine, message(), message({ model: 'claude-mystery-1' })] },
  'main without cost': { lines: [userLine] },
  'agent without cost': { agents: [[userLine]] },
};

for (const [name, session] of Object.entries(UNKNOWN_COSTS)) {
  test(`unknown transcript cost (${name}) is parar for a valid and for a denied run`, (t) => {
    for (const build of [(l) => writeRun(l.out, { sessions: [session] }), (l) => denied(l.out, 0, { sessions: [session] })]) {
      const l = lot(t);
      const run = build(l);
      const c = costOfTranscripts(join(run.dir, 'private', 'transcripts', '1'));
      assert.equal(c.usd, null);
      assert.equal(c.sessions, 1);
      assert.ok(c.why);
      assert.deepEqual(c.unpriced, name === 'unpriced' ? ['other'] : []);
      const r = l.run();
      assert.equal(r.verdict, 'parar');
      assert.match(r.reason, /desconhecido/);
    }
  });
}

test('a session folder with subagents and no .jsonl makes the cost unknown', (t) => {
  const l = lot(t);
  const run = valid(l.out);
  const dir = join(run.dir, 'private', 'transcripts', '1');
  mkdirSync(join(dir, randomUUID(), 'subagents'), { recursive: true });
  const c = costOfTranscripts(dir);
  assert.equal(c.usd, null);
  assert.match(c.why, /subagent/);
  assert.equal(l.run().verdict, 'parar');
});

test('a session listed in attempts.json without its transcript is parar', (t) => {
  const l = lot(t);
  const gone = randomUUID();
  const run = valid(l.out, 1, { listed: [gone] });
  const r = l.run();
  assert.equal(r.verdict, 'parar');
  assert.match(r.reason, /attempts\.json/);
  assert.ok(!r.reason.includes(gone) && !r.reason.includes(run.ids[0]));
});

test('costOfTranscripts sums main and agents, in the harness layout and in the flat one, and returns no id or path', (t) => {
  const base = tmp(t);
  for (const dir of [join(base, 'a', 'private', 'transcripts', '1'), join(base, 'b', 'private', 'transcripts')]) {
    const ids = [writeSession(dir, { usd: 1, agents: [[userLine, message({ usd: 0.5 })]] }), writeSession(dir, { usd: 0.25 })];
    const c = costOfTranscripts(dir);
    assert.deepEqual(c, { usd: 1.75, sessions: 2, unpriced: [], why: null });
    assert.ok(!ids.some((id) => JSON.stringify(c).includes(id)));
  }
  assert.deepEqual(costOfTranscripts(join(base, 'nada')), { usd: 0, sessions: 0, unpriced: [], why: null });
  const doubled = costOfTranscripts(join(base, 'b', 'private', 'transcripts'), { prices: { models: { opus: { input: 8, output: 40, cacheRead: 0.4 } }, cacheWrite5m: 1.25, cacheWrite1h: 2 } });
  assert.equal(doubled.usd, 3.5);
});

// ---- cost caps ----

test('US$ 6.00 in one run is accepted and US$ 6.01 stops, by costUsd and by transcripts', (t) => {
  for (const [build, verdict] of [
    [(out) => valid(out, 6), 'pode-seguir'],
    [(out) => valid(out, 6.01), 'parar'],
    [(out) => valid(out, 1, { sessions: [{ usd: 6 }] }), 'pode-seguir'],
    [(out) => valid(out, 1, { sessions: [{ usd: 6.01 }] }), 'parar'],
    [(out) => denied(out, 6), 'pode-seguir'],
    [(out) => denied(out, 6.01), 'parar'],
  ]) {
    const l = lot(t);
    build(l.out);
    const r = l.run();
    assert.equal(r.verdict, verdict, r.reason);
    if (verdict === 'parar') assert.match(r.reason, /acima de US\$ 6\.00/);
  }
});

function accumulated(t, third) {
  const l = lot(t);
  valid(l.out, 6);
  valid(l.out, 6);
  denied(l.out, third);
  return l;
}

test('US$ 12.50 accumulated still allows the next run, with US$ 2.75', (t) => {
  const r = accumulated(t, 0.5).run();
  assert.equal(r.accumulatedUsd, 12.5);
  assert.equal(r.verdict, 'pode-seguir', r.reason);
  assert.equal(r.nextMaxBudgetUsd, '2.75');
});

test('nextMaxBudgetUsd is rounded down to cents', (t) => {
  const r = accumulated(t, 0.481).run();
  assert.equal(r.accumulatedUsd, 12.481);
  assert.equal(r.nextMaxBudgetUsd, '2.75');
});

test('US$ 12.51 accumulated closes the batch', (t) => {
  const r = accumulated(t, 0.51).run();
  assert.equal(r.accumulatedUsd, 12.51);
  assert.equal(r.verdict, 'fechar', r.reason);
  assert.equal(r.nextMaxBudgetUsd, null);
});

test('more than US$ 18 accumulated is parar, and parar wins over fechar with every run listed', (t) => {
  const l = accumulated(t, 6);
  let r = l.run();
  assert.equal(r.accumulatedUsd, 18);
  assert.equal(r.verdict, 'fechar', r.reason);
  denied(l.out, 0.01);
  r = l.run();
  assert.equal(r.accumulatedUsd, 18.01);
  assert.equal(r.invalid, 2);
  assert.equal(r.verdict, 'parar');
  assert.match(r.reason, /acima de US\$ 18\.00/);
  assert.ok(!/inválidas \(/.test(r.reason), 'only the reasons of the winning verdict');
  assert.equal(r.executions.length, 4);
});

test('three valid runs close the batch; a stop in the first still evaluates the others', (t) => {
  const l = lot(t);
  for (let i = 0; i < 3; i++) valid(l.out, 1);
  const r = l.run();
  assert.equal(r.valid, 3);
  assert.equal(r.verdict, 'fechar', r.reason);
  assert.match(r.reason, /válidas/);
  valid(l.out, 7);
  const first = l.run().executions[0].folder;
  rmSync(join(l.out, first, 'SHA256SUMS'));
  const s = l.run();
  assert.equal(s.verdict, 'parar');
  assert.equal(s.executions.length, 4);
  assert.match(s.reason, /SHA256SUMS/);
  assert.match(s.reason, /acima de US\$ 6\.00/);
  assert.deepEqual(s.executions.map((e) => e.folder), [...s.executions.map((e) => e.folder)].sort());
});

// ---- limits per deliverable ----

// An empty E121 batch whose decision cites the given cap text.
function lot121(t, cap = 'US$ 12') {
  const l = lot(t, decisionsText(row({ entregavel: 'E121', decision: `Lote no commit ${COMMIT.slice(0, 7)}, teto ${cap}.` })));
  const opts = { ...l.opts, entregavel: 'E121' };
  return { ...l, opts, run: () => gate(opts) };
}

test('BATCHES is frozen; E53 and E104 keep the limits, E121, E128 and E131 have their own, and LIMITS stays the E104 set', () => {
  const old = { capUsd: 18, perRunUsd: 6, reserveUsd: 5.5, validGoal: 3, invalidLimit: 2, spent: ['DEC-025', 'DEC-031', 'DEC-040'] };
  assert.deepEqual(lotGate.BATCHES, {
    E53: { ...old, folder: 'roadmap-pos-2-6-0' },
    E104: { ...old, folder: 'roadmap-pos-2-10-4' },
    E121: { capUsd: 12, perRunUsd: 6, reserveUsd: 7, validGoal: 2, invalidLimit: 2, spent: ['DEC-041'], folder: 'roadmap-pos-2-10-4' },
    E128: { capUsd: 18, perRunUsd: 6, reserveUsd: 7, validGoal: 3, invalidLimit: 2, spent: ['DEC-053', 'DEC-056'], folder: 'roadmap-pos-2-10-4' },
    E131: { capUsd: 21, perRunUsd: 7, reserveUsd: 10.5, validGoal: 3, invalidLimit: 2, phases: ['parada', 'retomada', 'retomada2'], fault: 'merge-after-review', phaseBudgetUsd: { parada: 2, retomada: 3, retomada2: 2 }, spent: ['DEC-064'], folder: 'roadmap-pos-2-10-4' },
    E12: { capUsd: 22, perRunUsd: 7, reserveUsd: 10.5, validGoal: 3, invalidLimit: 2, phases: ['parada', 'retomada', 'retomada2'], fault: 'merge-after-review', phaseBudgetUsd: { parada: 2, retomada: 3, retomada2: 2 }, spent: ['DEC-022', 'DEC-024'], folder: 'roadmap-correcoes-p0-p3' },
  });
  assert.ok(Object.values(lotGate.BATCHES).every((o) => Object.isFrozen(o.spent)));
  assert.ok([lotGate.BATCHES, ...Object.values(lotGate.BATCHES)].every((o) => Object.isFrozen(o)));
  assert.ok(Object.isFrozen(lotGate.BATCHES.E131.phases));
  assert.ok(Object.isFrozen(lotGate.BATCHES.E131.phaseBudgetUsd));
  assert.equal(LIMITS, lotGate.BATCHES.E104);
});

test('E121: the authorization cites US$ 12; US$ 18 and US$ 12,254656 are refused', (t) => {
  for (const [cap, ok] of [['US$ 12', true], ['US$ 12,00', true], ['US$ 18', false], ['US$ 12,254656', false]]) {
    const l = lot121(t, cap);
    const a = checkAuthorization({ decisionsText: readFileSync(l.decisions, 'utf8'), id: 'DEC-100', commit: COMMIT, entregavel: 'E121' });
    assert.deepEqual(a, ok ? { ok: true, why: 'ok' } : { ok: false, why: 'DEC-100: a decisão não cita o teto US$ 12' }, cap);
    assert.equal(l.run().verdict, ok ? 'pode-seguir' : 'parar', cap);
  }
});

test('E121: two valid runs close the batch', (t) => {
  const l = lot121(t);
  valid(l.out, 1);
  valid(l.out, 1);
  const r = l.run();
  assert.equal(r.verdict, 'fechar', r.reason);
  assert.match(r.reason, /válidas atingida \(2 de 2\)/);
  assert.equal(r.nextMaxBudgetUsd, null);
});

test('E121: two invalid runs close the batch', (t) => {
  const l = lot121(t);
  denied(l.out);
  denied(l.out);
  const r = l.run();
  assert.equal(r.verdict, 'fechar', r.reason);
  assert.match(r.reason, /inválidas \(2\) no limite de 2/);
});

test('E121: a run above US$ 6 is parar', (t) => {
  const l = lot121(t);
  valid(l.out, 6.01);
  const r = l.run();
  assert.equal(r.verdict, 'parar', r.reason);
  assert.match(r.reason, /custo US\$ 6\.010000 acima de US\$ 6\.00/);
  assert.doesNotMatch(r.reason, /autorização/);
});

test('E121: the second run may start while the total plus the reserve of US$ 7 is not above US$ 12', (t) => {
  for (const [build, total, verdict] of [
    [(out) => valid(out, 4.99), 4.99, 'pode-seguir'],
    [(out) => valid(out, 5), 5, 'pode-seguir'],
    [(out) => valid(out, 5.01), 5.01, 'fechar'],
    [(out) => [valid(out, 4.5), denied(out, 0.5)], 5, 'pode-seguir'],
    [(out) => [valid(out, 4.5), denied(out, 0.51)], 5.01, 'fechar'],
  ]) {
    const l = lot121(t);
    build(l.out);
    const r = l.run();
    assert.equal(r.accumulatedUsd, total);
    assert.equal(r.verdict, verdict, r.reason);
    assert.equal(r.nextMaxBudgetUsd, verdict === 'fechar' ? null : '3.00', String(total));
    if (verdict === 'fechar') assert.match(r.reason, /reserva de US\$ 7\.00 passa de US\$ 12\.00/);
  }
});

test('E121: more than US$ 12 accumulated is parar', (t) => {
  const l = lot121(t);
  valid(l.out, 6);
  denied(l.out, 6);
  assert.equal(l.run().verdict, 'fechar');
  denied(l.out, 0.01);
  const r = l.run();
  assert.equal(r.verdict, 'parar', r.reason);
  assert.match(r.reason, /acumulado US\$ 12\.010000 acima de US\$ 12\.00/);
});

// An empty E128 batch whose decision cites the given cap text.
function lot128(t, cap = 'US$ 18') {
  const l = lot(t, decisionsText(row({ entregavel: 'E128', decision: `Lote no commit ${COMMIT.slice(0, 7)}, teto ${cap}.` })));
  const opts = { ...l.opts, entregavel: 'E128' };
  return { ...l, opts, run: () => gate(opts) };
}

test('E128: the authorization cites the candidate SHA and US$ 18; US$ 12 and US$ 180 are refused', (t) => {
  for (const [cap, ok] of [['US$ 18', true], ['US$ 18,00', true], ['US$ 12', false], ['US$ 180', false]]) {
    const l = lot128(t, cap);
    const a = checkAuthorization({ decisionsText: readFileSync(l.decisions, 'utf8'), id: 'DEC-100', commit: COMMIT, entregavel: 'E128' });
    assert.deepEqual(a, ok ? { ok: true, why: 'ok' } : { ok: false, why: 'DEC-100: a decisão não cita o teto US$ 18' }, cap);
    assert.equal(l.run().verdict, ok ? 'pode-seguir' : 'parar', cap);
  }
  const l = lot128(t);
  const other = checkAuthorization({ decisionsText: readFileSync(l.decisions, 'utf8'), id: 'DEC-100', commit: '0'.repeat(40), entregavel: 'E128' });
  assert.deepEqual(other, { ok: false, why: 'DEC-100: a decisão não cita o SHA do candidato' });
});

// Verbatim copies of two rows of the roadmap decisions table.
const ROW_DEC_053 = '| DEC-053 | 2026-12-04 | E128 | Gasto do lote da 2.13.0 aprovado pelo dono em pessoa: "Até US$ 18 (Recomendado)", três execuções válidas, uma por vez, no máximo US$ 6 cada | Até US$ 12; sem lote agora | - | O total chegar ao teto sem três válidas, ou uma execução passar de US$ 6 | user | vigente |';
const ROW_DEC_056 = '| DEC-056 | 2026-12-04 | E128 | Gasto do lote da 2.13.0 (complemento da DEC-053, sem mudar valor): o gasto aprovado pelo dono em pessoa vale para o commit cff3d7160b5f65f2abe9b14123789d5ecd48e270, candidata 2.13.0 ainda sem tag, medida com --plugin-dir de uma cópia destacada desse commit; teto US$ 18 no total, no máximo US$ 6 por execução, três válidas uma por vez, duas inválidas fecham o lote; reserva de US$ 7 antes de cada execução, como na DEC-042 (--max-budget-usd 3.00 nas duas sessões mais US$ 0,50 de folga por sessão), então uma execução só começa com até US$ 11 gastos; execução inválida ou negada conta pelo maior entre o custo das transcrições e o costUsd da tentativa; só depois da trava com o E128 revisada e do roteiro sem custo verde na candidata | Reserva de US$ 5,50 do E104 | DEC-053 | O total chegar ao teto sem três válidas, uma execução passar de US$ 6 ou a candidata mudar | dono (delegado, opus) | vigente |';

test('E128: the DEC-056 row (verbatim copy) authorizes only the candidate commit under E128; DEC-053 (origin user) does not', () => {
  const candidate = 'cff3d7160b5f65f2abe9b14123789d5ecd48e270';
  // the real ids are spent, so the same rows are judged under unused ids (DEC-101 for DEC-053, DEC-100 for DEC-056)
  const text = decisionsText(ROW_DEC_053.replace('| DEC-053 |', '| DEC-101 |'), ROW_DEC_056.replace('| DEC-056 |', '| DEC-100 |'));
  const ask = ({ id = 'DEC-100', commit = candidate, entregavel = 'E128' } = {}) => checkAuthorization({ decisionsText: text, id, commit, entregavel });
  assert.deepEqual(ask(), { ok: true, why: 'ok' });
  assert.deepEqual(ask({ id: 'DEC-101' }), { ok: false, why: 'DEC-101: origem diferente de dono ou dono (delegado, opus)' });
  assert.deepEqual(ask({ commit: 'cff3d716' + '0'.repeat(32) }), { ok: false, why: 'DEC-100: a decisão não cita o SHA do candidato' });
  for (const e of ['E53', 'E104', 'E121']) {
    assert.deepEqual(ask({ entregavel: e }), { ok: false, why: `DEC-100: entregável diferente de ${e}` });
  }
  for (const id of ['DEC-053', 'DEC-056']) {
    const real = checkAuthorization({ decisionsText: decisionsText(ROW_DEC_053, ROW_DEC_056), id, commit: candidate, entregavel: 'E128' });
    assert.deepEqual(real, { ok: false, why: `${id}: autorização já consumida` });
  }
});

test('E128: three valid runs close the batch', (t) => {
  const l = lot128(t);
  valid(l.out, 1);
  valid(l.out, 1);
  assert.equal(l.run().verdict, 'pode-seguir');
  valid(l.out, 1);
  const r = l.run();
  assert.equal(r.verdict, 'fechar', r.reason);
  assert.match(r.reason, /válidas atingida \(3 de 3\)/);
  assert.equal(r.nextMaxBudgetUsd, null);
});

test('E128: two invalid runs close the batch', (t) => {
  const l = lot128(t);
  denied(l.out);
  assert.equal(l.run().verdict, 'pode-seguir');
  denied(l.out);
  const r = l.run();
  assert.equal(r.verdict, 'fechar', r.reason);
  assert.match(r.reason, /inválidas \(2\) no limite de 2/);
});

test('E128: a run above US$ 6 is parar', (t) => {
  const l = lot128(t);
  valid(l.out, 6.01);
  const r = l.run();
  assert.equal(r.verdict, 'parar', r.reason);
  assert.match(r.reason, /custo US\$ 6\.010000 acima de US\$ 6\.00/);
  assert.doesNotMatch(r.reason, /autorização/);
});

test('E128: a run may start while the total plus the reserve of US$ 7 is not above US$ 18', (t) => {
  for (const [build, total, verdict] of [
    [(out) => [valid(out, 6), valid(out, 4.99)], 10.99, 'pode-seguir'],
    [(out) => [valid(out, 6), valid(out, 5)], 11, 'pode-seguir'],
    [(out) => [valid(out, 6), valid(out, 5.01)], 11.01, 'fechar'],
    [(out) => [valid(out, 6), denied(out, 5)], 11, 'pode-seguir'],
    [(out) => [valid(out, 6), denied(out, 5.01)], 11.01, 'fechar'],
  ]) {
    const l = lot128(t);
    build(l.out);
    const r = l.run();
    assert.equal(r.accumulatedUsd, total);
    assert.equal(r.verdict, verdict, r.reason);
    assert.equal(r.nextMaxBudgetUsd, verdict === 'fechar' ? null : '3.00', String(total));
    if (verdict === 'fechar') assert.match(r.reason, /reserva de US\$ 7\.00 passa de US\$ 18\.00/);
  }
});

test('E128: more than US$ 18 accumulated is parar', (t) => {
  const l = lot128(t);
  valid(l.out, 6);
  valid(l.out, 6);
  denied(l.out, 6);
  assert.equal(l.run().verdict, 'fechar');
  denied(l.out, 0.01);
  const r = l.run();
  assert.equal(r.verdict, 'parar', r.reason);
  assert.match(r.reason, /acumulado US\$ 18\.010000 acima de US\$ 18\.00/);
});

// ---- E131: three sessions per attempt (parada, retomada, retomada2) ----

const FAULT = 'merge-after-review';
const CANDIDATE_214 = 'bc26712d3673b9fd3209a4eab847b5c696a77e4d';
const THREE_OPUS = { parada: 'opus', retomada: 'opus', retomada2: 'opus' };

// An empty E131 batch whose decision cites the given cap text.
function lot131(t, cap = 'US$ 21') {
  const l = lot(t, decisionsText(row({ entregavel: 'E131', decision: `Lote no commit ${COMMIT.slice(0, 7)}, teto ${cap}.` })));
  const opts = { ...l.opts, entregavel: 'E131' };
  return { ...l, opts, run: () => gate(opts) };
}
const OFFERED = { parada: 2, retomada: 3, retomada2: 2 };
const OFFERED_TEXT = { parada: '2.00', retomada: '3.00', retomada2: '2.00' };
const run131 = (out, { costUsd = 1, attempt = {}, aggregate = {}, sessions = [{}, {}, {}] } = {}) =>
  valid(out, costUsd, { sessions, aggregate: { fault: FAULT, maxBudgetUsd: OFFERED, ...aggregate }, attempt: { sessionModels: THREE_OPUS, ...attempt } });
const denied131 = (out, usd = 0.5) => denied(out, usd, { aggregate: { fault: FAULT, maxBudgetUsd: OFFERED } });

test('E131: the authorization cites the candidate SHA and US$ 21; other amounts are refused', (t) => {
  for (const [cap, ok] of [['US$ 21', true], ['US$ 21,00', true], ['US$ 18', false], ['US$ 12', false], ['US$ 210', false], ['US$ 21,50', false], ['US$ 21.5', false], ['US$ 7', false]]) {
    const l = lot131(t, cap);
    const a = checkAuthorization({ decisionsText: readFileSync(l.decisions, 'utf8'), id: 'DEC-100', commit: COMMIT, entregavel: 'E131' });
    assert.deepEqual(a, ok ? { ok: true, why: 'ok' } : { ok: false, why: 'DEC-100: a decisão não cita o teto US$ 21' }, cap);
    assert.equal(l.run().verdict, ok ? 'pode-seguir' : 'parar', cap);
  }
});

test('E131: a row like DEC-064 (origin dono, bc26712d, US$ 21) is accepted for E131 only; origin user and other amounts are not', () => {
  const like = (over = {}) => row({ id: 'DEC-100', entregavel: 'E131', decision: 'Gasto do lote no commit bc26712d, aprovado pelo dono: "até US$ 21"', origin: 'dono', ...over });
  const ask = (r, entregavel = 'E131') => checkAuthorization({ decisionsText: decisionsText(r), id: 'DEC-100', commit: CANDIDATE_214, entregavel });
  assert.deepEqual(ask(like()), { ok: true, why: 'ok' });
  assert.deepEqual(ask(like({ origin: 'user' })), { ok: false, why: 'DEC-100: origem diferente de dono ou dono (delegado, opus)' });
  assert.deepEqual(ask(like({ decision: 'Gasto do lote no commit bc26712d: até US$ 18' })), { ok: false, why: 'DEC-100: a decisão não cita o teto US$ 21' });
  for (const e of ['E53', 'E104', 'E121', 'E128']) {
    assert.deepEqual(ask(like(), e), { ok: false, why: `DEC-100: entregável diferente de ${e}` });
    // the same text filed under the other deliverable does not cite its cap
    assert.match(ask(like({ entregavel: e }), e).why, /a decisão não cita o teto US\$ (18|12)$/);
  }
});

// Verbatim copy of a row of the roadmap decisions table.
const ROW_DEC_064 = '| DEC-064 | 2026-12-05 | E131 | Gasto do lote da 2.14.0, commit bc26712d, aprovado pelo dono em pessoa: "Medir E130 e E131, até US$ 21 (Recomendado)"; três válidas, uma por vez, até US$ 7 cada, reserva US$ 10,50, duas inválidas fecham | Só o cenário atual até US$ 18; não gastar | - | O candidato mudar ou o lote fechar | dono | vigente |';

test('E131: the DEC-064 row (verbatim copy) authorizes the candidate commit', () => {
  // the real id is spent, so the same row is judged under an unused id
  const text = decisionsText(ROW_DEC_064.replace('| DEC-064 |', '| DEC-100 |'));
  const ask = ({ commit = CANDIDATE_214, entregavel = 'E131' } = {}) => checkAuthorization({ decisionsText: text, id: 'DEC-100', commit, entregavel });
  assert.deepEqual(ask(), { ok: true, why: 'ok' });
  assert.deepEqual(ask({ commit: 'bc26712e' + '0'.repeat(32) }), { ok: false, why: 'DEC-100: a decisão não cita o SHA do candidato' });
  assert.deepEqual(ask({ entregavel: 'E128' }), { ok: false, why: 'DEC-100: entregável diferente de E128' });
  const real = checkAuthorization({ decisionsText: decisionsText(ROW_DEC_064), id: 'DEC-064', commit: CANDIDATE_214, entregavel: 'E131' });
  assert.deepEqual(real, { ok: false, why: 'DEC-064: autorização já consumida' });
});

test('E151: every authorization consumed by a closed batch is refused', () => {
  const consumed = {
    E53: ['DEC-025', 'DEC-031', 'DEC-040'],
    E104: ['DEC-025', 'DEC-031', 'DEC-040'],
    E121: ['DEC-041'],
    E128: ['DEC-053', 'DEC-056'],
    E131: ['DEC-064'],
    E12: ['DEC-022', 'DEC-024'],
  };
  assert.deepEqual(Object.keys(consumed).sort(), Object.keys(lotGate.BATCHES).sort());
  for (const [entregavel, ids] of Object.entries(consumed)) {
    for (const id of ids) {
      // a row that would authorize in every other respect
      const text = decisionsText(row({ id, entregavel, decision: `Lote no commit ${COMMIT.slice(0, 7)}, teto US$ ${lotGate.BATCHES[entregavel].capUsd}.` }));
      assert.deepEqual(checkAuthorization({ decisionsText: text, id, commit: COMMIT, entregavel }), { ok: false, why: `${id}: autorização já consumida` }, `${entregavel} ${id}`);
    }
  }
});

// Where each entry's authorization lives.
const FOLDERS = {
  E53: 'roadmap-pos-2-6-0',
  E104: 'roadmap-pos-2-10-4',
  E121: 'roadmap-pos-2-10-4',
  E128: 'roadmap-pos-2-10-4',
  E131: 'roadmap-pos-2-10-4',
  E12: 'roadmap-correcoes-p0-p3',
};

// A decisions.md at `parts` under `base` whose DEC-100 row authorizes the entry in every other respect, and an empty batch.
function authorized(t, entregavel, base, ...parts) {
  const file = join(base, ...parts, 'decisions.md');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, decisionsText(row({ entregavel, decision: `Lote no commit ${COMMIT.slice(0, 7)}, teto US$ ${lotGate.BATCHES[entregavel].capUsd}.` })));
  return { out: tmp(t), commit: COMMIT, autorizacao: 'DEC-100', entregavel, decisions: file };
}

const wrongFile = (entregavel) => `autorização: arquivo de decisões diferente de docs/plans/${FOLDERS[entregavel]}/decisions.md do repositório do lote-gate`;

test('E151: the gate accepts the decisions.md of the roadmap folder of each entry under its root', (t) => {
  assert.deepEqual(Object.keys(FOLDERS).sort(), Object.keys(lotGate.BATCHES).sort());
  for (const [entregavel, folder] of Object.entries(FOLDERS)) {
    const root = tmp(t);
    const opts = authorized(t, entregavel, root, 'docs', 'plans', folder);
    const r = lotGate.gate(opts, { root });
    assert.equal(r.verdict, 'pode-seguir', `${entregavel}: ${r.reason}`);
    t.mock.method(console, 'log', () => {});
    assert.equal(lotGate.main(argvOf(opts), { root }), 0, entregavel);
    t.mock.restoreAll();
  }
});

test('E151: a valid row in a decisions.md anywhere else is refused, naming the expected file', (t) => {
  for (const [entregavel, folder] of Object.entries(FOLDERS)) {
    const root = tmp(t);
    authorized(t, entregavel, root, 'docs', 'plans', folder);
    const other = tmp(t);
    const elsewhere = {
      'a scaffolded folder of another name': authorized(t, entregavel, root, 'docs', 'plans', 'roadmap-novo'),
      'a copy beside the repository root': authorized(t, entregavel, root),
      'the same folder name under another root': authorized(t, entregavel, other, 'docs', 'plans', folder),
      'the same suffix deeper in the repository': authorized(t, entregavel, root, 'tmp', 'docs', 'plans', folder),
    };
    for (const [name, opts] of Object.entries(elsewhere)) {
      const r = lotGate.gate(opts, { root });
      assert.equal(r.verdict, 'parar', `${entregavel}, ${name}`);
      assert.equal(r.reason, wrongFile(entregavel), `${entregavel}, ${name}`);
    }
  }
});

test('E151: the expected path is judged by its real path, so a linked roadmap folder is refused', (t) => {
  const root = tmp(t);
  const other = tmp(t);
  const opts = authorized(t, 'E131', other, FOLDERS.E131);
  mkdirSync(join(root, 'docs', 'plans'), { recursive: true });
  // a junction on Windows needs no privilege; elsewhere the type is ignored
  symlinkSync(join(other, FOLDERS.E131), join(root, 'docs', 'plans', FOLDERS.E131), 'junction');
  const r = lotGate.gate({ ...opts, decisions: join(root, 'docs', 'plans', FOLDERS.E131, 'decisions.md') }, { root });
  assert.equal(r.verdict, 'parar');
  assert.equal(r.reason, wrongFile('E131'));
});

// Windows without the privilege cannot create a link to a file (a junction links folders only).
const noFileLink = (() => {
  const dir = mkdtempSync(join(tmpdir(), 'lote-gate-link-'));
  try {
    writeFileSync(join(dir, 'a'), '');
    symlinkSync(join(dir, 'a'), join(dir, 'b'), 'file');
    return false;
  } catch {
    return true;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
})();

test('E168 T2: a decisions.md at the expected path that is a link to a file elsewhere is refused', { skip: noFileLink && 'this system does not allow a link to a file' }, (t) => {
  // regression guard: only the root is resolved on the expected side
  const root = tmp(t);
  const opts = authorized(t, 'E131', tmp(t), FOLDERS.E131);
  const expected = join(root, 'docs', 'plans', FOLDERS.E131, 'decisions.md');
  mkdirSync(dirname(expected), { recursive: true });
  symlinkSync(opts.decisions, expected, 'file');
  const r = lotGate.gate({ ...opts, decisions: expected }, { root });
  assert.equal(r.verdict, 'parar');
  assert.equal(r.reason, wrongFile('E131'));
});

test('E151: without an injected root the gate takes only the roadmap folders of its own repository', (t) => {
  const repo = join(here, '..', '..');
  const fake = tmp(t);
  const copy = authorized(t, 'E131', fake, 'docs', 'plans', FOLDERS.E131);
  assert.equal(lotGate.gate(copy).reason, wrongFile('E131'));
  t.mock.method(console, 'log', () => {});
  assert.equal(lotGate.main(argvOf(copy)), 4);
  // the repository's own file passes the path rule and is judged by its content (a spent authorization, empty batch)
  const real = lotGate.gate({ ...copy, autorizacao: 'DEC-064', decisions: join(repo, 'docs', 'plans', FOLDERS.E131, 'decisions.md') });
  assert.equal(real.reason, 'autorização: DEC-064: autorização já consumida');
  // each folder is the one that holds the authorization of its entry
  for (const [entregavel, id] of [['E53', 'DEC-040'], ['E104', 'DEC-031'], ['E121', 'DEC-041'], ['E128', 'DEC-056'], ['E131', 'DEC-064'], ['E12', 'DEC-024']]) {
    const text = readFileSync(join(repo, 'docs', 'plans', FOLDERS[entregavel], 'decisions.md'), 'utf8');
    assert.match(text, new RegExp(`^\\| ${id} \\| [0-9-]+ \\| ${entregavel} \\|`, 'm'), `${entregavel} ${id}`);
  }
});

test('E151: the origins the gate accepts are the ones the tracker CLI refuses', () => {
  assert.deepEqual(lotGate.ORIGINS, ['dono', 'dono (delegado, opus)']);
  assert.deepEqual(tracker.SPEND_ORIGINS, lotGate.ORIGINS);
});

// ---- E12: batch of the 2.15.0 measurement, whose authorizations are already spent ----

const SHA_E12 = 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678';
const e12Row = (over = {}) => row({ id: 'DEC-200', entregavel: 'E12', decision: `Gasto do lote da 2.15.0, commit ${SHA_E12}, aprovado pelo dono em pessoa: até US$ 22`, origin: 'dono', ...over });
const askE12 = (r, { commit = SHA_E12, entregavel = 'E12' } = {}) => checkAuthorization({ decisionsText: decisionsText(r), id: 'DEC-200', commit, entregavel });

test('E12 accepts an authorization row with origin dono', () => {
  assert.deepEqual(askE12(e12Row()), { ok: true, why: 'ok' });
  assert.deepEqual(askE12(e12Row({ origin: 'dono (delegado, opus)' })), { ok: true, why: 'ok' });
});

test('E12 refuses an executor row and a pendente row', () => {
  assert.deepEqual(askE12(e12Row({ origin: 'executor' })), { ok: false, why: 'DEC-200: origem diferente de dono ou dono (delegado, opus)' });
  assert.deepEqual(askE12(e12Row({ status: 'pendente' })), { ok: false, why: 'DEC-200: status diferente de vigente' });
});

test('E12 refuses a row that does not cite US$ 22 or the candidate sha', () => {
  assert.deepEqual(askE12(e12Row({ decision: `Lote no commit ${SHA_E12}: até US$ 21` })), { ok: false, why: 'DEC-200: a decisão não cita o teto US$ 22' });
  assert.deepEqual(askE12(e12Row(), { commit: 'b' + SHA_E12.slice(1) }), { ok: false, why: 'DEC-200: a decisão não cita o SHA do candidato' });
});

test('user is still refused for E128 and E131', () => {
  for (const [entregavel, decision] of [['E128', `Lote no commit ${SHA_E12}: até US$ 18`], ['E131', `Lote no commit ${SHA_E12}: até US$ 21`]]) {
    const r = checkAuthorization({ decisionsText: decisionsText(row({ id: 'DEC-200', entregavel, decision, origin: 'user' })), id: 'DEC-200', commit: SHA_E12, entregavel });
    assert.deepEqual(r, { ok: false, why: 'DEC-200: origem diferente de dono ou dono (delegado, opus)' }, entregavel);
  }
});

// Verbatim copy of a row of the roadmap decisions table (roadmap correcoes-p0-p3): an authorization already spent.
const ROW_DEC_024 = '| DEC-024 | 2026-12-06 | E12 | Emenda do dono a DEC-023, ao ratificá-la: Aprovado pelo dono em pessoa: "terceira execução da medição com teto de US$ 22" e "Copiar o token"; commit 3047834aabe6fba8937912c657e1f4bf3cab2511; teto US$ 22 dentro dos US$ 600; uma execução, até US$ 7, opus | O texto original de DEC-023. | - | - | user | vigente |';
const CANDIDATE_215 = '3047834aabe6fba8937912c657e1f4bf3cab2511';

test('E151: lote-gate refuses DEC-024 for E12', (t) => {
  const text = decisionsText(ROW_DEC_024);
  const why = 'DEC-024: autorização já consumida';
  assert.deepEqual(checkAuthorization({ decisionsText: text, id: 'DEC-024', commit: CANDIDATE_215, entregavel: 'E12' }), { ok: false, why });
  const l = lot(t, text);
  const r = gate({ ...l.opts, commit: CANDIDATE_215, autorizacao: 'DEC-024', entregavel: 'E12' });
  assert.equal(r.verdict, 'parar');
  assert.match(r.reason, /DEC-024: autorização já consumida/);
});

test('E151: a new E12 row of origin dono still authorizes; a new row of origin user is refused by origin', () => {
  assert.deepEqual(askE12(e12Row({ origin: 'dono' })), { ok: true, why: 'ok' });
  assert.deepEqual(askE12(e12Row({ origin: 'user' })), { ok: false, why: 'DEC-200: origem diferente de dono ou dono (delegado, opus)' });
});

test('E12: gate on an empty batch with a dono row is pode-seguir and offers the budgets 2/3/2', (t) => {
  const l = lot(t, decisionsText(e12Row()));
  const r = gate({ ...l.opts, commit: SHA_E12, autorizacao: 'DEC-200', entregavel: 'E12' });
  assert.equal(r.verdict, 'pode-seguir');
  assert.deepEqual(r.nextPhaseBudgetsUsd, { parada: '2.00', retomada: '3.00', retomada2: '2.00' });
});

test('E12 with two valid runs of about US$ 5,6 each: closed at cap 21 and pode-seguir at cap 22', (t) => {
  // E131 has the same limits as E12 except the cap, so the same fixture judged as E131 shows the old cap 21 result
  assert.equal(lotGate.BATCHES.E12.capUsd, 22);
  const { spent, folder, ...e12Limits } = lotGate.BATCHES.E12;
  const { spent: spent131, folder: folder131, ...e131Limits } = lotGate.BATCHES.E131;
  assert.deepEqual([spent, spent131], [['DEC-022', 'DEC-024'], ['DEC-064']]);
  assert.deepEqual([folder, folder131], ['roadmap-correcoes-p0-p3', 'roadmap-pos-2-10-4']);
  assert.deepEqual({ ...e131Limits, capUsd: 22 }, e12Limits, 'same limits as E131 but the cap, spent and the folder');
  const l = lot(t, decisionsText(e12Row({ decision: `Lote da 2.15.0, commit ${COMMIT}, aprovado pelo dono em pessoa: até US$ 22` })));
  run131(l.out, { costUsd: 5.607453 });
  run131(l.out, { costUsd: 5.641891 });
  const r12 = gate({ ...l.opts, autorizacao: 'DEC-200', entregavel: 'E12' });
  assert.equal(r12.accumulatedUsd, 11.249344);
  assert.equal(r12.verdict, 'pode-seguir', r12.reason);
  assert.deepEqual(r12.nextPhaseBudgetsUsd, OFFERED_TEXT);
  const l2 = lot(t, decisionsText(row({ entregavel: 'E131', decision: `Lote no commit ${COMMIT.slice(0, 7)}, teto US$ 21.` })));
  run131(l2.out, { costUsd: 5.607453 });
  run131(l2.out, { costUsd: 5.641891 });
  const r131 = gate({ ...l2.opts, entregavel: 'E131' });
  assert.equal(r131.accumulatedUsd, 11.249344);
  assert.equal(r131.verdict, 'fechar', r131.reason);
  assert.match(r131.reason, /reserva de US\$ 10\.50 passa de US\$ 21\.00/);
});

test('E131: three valid runs close the batch; two invalid runs close it', (t) => {
  const l = lot131(t);
  run131(l.out);
  run131(l.out);
  assert.equal(l.run().verdict, 'pode-seguir', l.run().reason);
  run131(l.out);
  let r = l.run();
  assert.equal(r.verdict, 'fechar', r.reason);
  assert.match(r.reason, /válidas atingida \(3 de 3\)/);
  assert.equal(r.nextMaxBudgetUsd, null);
  assert.equal(r.nextPhaseBudgetsUsd, null);
  const i = lot131(t);
  denied131(i.out);
  assert.equal(i.run().verdict, 'pode-seguir', i.run().reason);
  denied131(i.out);
  r = i.run();
  assert.equal(r.verdict, 'fechar', r.reason);
  assert.match(r.reason, /inválidas \(2\) no limite de 2/);
});

test('E131: a run of US$ 7 is within the limit, above it is parar', (t) => {
  for (const [cost, verdict] of [[7, 'pode-seguir'], [7.01, 'parar']]) {
    const l = lot131(t);
    run131(l.out, { costUsd: cost });
    const r = l.run();
    assert.equal(r.verdict, verdict, r.reason);
    if (verdict === 'parar') assert.match(r.reason, /custo US\$ 7\.010000 acima de US\$ 7\.00/);
  }
});

test('E131: a run starts only while total plus the reserve of US$ 10.50 is not above US$ 21, and its budget can never break a limit', (t) => {
  for (const [costs, total, verdict] of [
    [[], 0, 'pode-seguir'],
    [[3.5], 3.5, 'pode-seguir'],
    [[7], 7, 'pode-seguir'],
    [[7, 3.49], 10.49, 'pode-seguir'],
    [[7, 3.5], 10.5, 'pode-seguir'],
    [[7, 3.51], 10.51, 'fechar'],
    [[7, 7], 14, 'fechar'],
  ]) {
    const l = lot131(t);
    for (const costUsd of costs) run131(l.out, { costUsd });
    const r = l.run();
    assert.equal(r.accumulatedUsd, total);
    assert.equal(r.verdict, verdict, r.reason);
    if (verdict === 'fechar') {
      assert.match(r.reason, /reserva de US\$ 10\.50 passa de US\$ 21\.00/);
      assert.equal(r.nextMaxBudgetUsd, null);
      assert.equal(r.nextPhaseBudgetsUsd, null);
      continue;
    }
    // one budget per phase instead of one for every session
    assert.equal(r.nextMaxBudgetUsd, null, String(total));
    assert.deepEqual(r.nextPhaseBudgetsUsd, OFFERED_TEXT, String(total));
    const budgets = Object.values(r.nextPhaseBudgetsUsd).map(Number);
    const attempt = budgets.reduce((a, b) => a + b, 0);
    assert.ok(attempt <= 7, `attempt ${attempt}`);
    assert.ok(total + attempt <= 21, `total ${total + attempt}`);
    assert.ok(total + attempt + budgets.length * 0.5 <= 21, 'with US$ 0.50 of overshoot per session');
  }
});

test('E131: the budgets of the three phases fit in the cap of one run, in the session limit and, with the slack, in the reserve', () => {
  const { phaseBudgetUsd, phases, perRunUsd, reserveUsd } = lotGate.BATCHES.E131;
  assert.deepEqual(Object.keys(phaseBudgetUsd), [...phases]);
  const budgets = Object.values(phaseBudgetUsd);
  const sum = budgets.reduce((a, b) => a + b, 0);
  assert.ok(sum <= perRunUsd, `sum ${sum}`);
  assert.equal(lotGate.SESSION_BUDGET_USD, 3);
  assert.ok(budgets.every((b) => b > 0 && b <= lotGate.SESSION_BUDGET_USD), budgets.join(' '));
  assert.ok(sum + 3 * 0.5 <= reserveUsd, `sum plus slack ${sum + 3 * 0.5}`);
});

test('E131: an aggregate whose budgets per phase are missing or above the offered ones is parar', (t) => {
  for (const [maxBudgetUsd, verdict] of [
    [OFFERED, 'pode-seguir'],
    [{ parada: 1.5, retomada: 0.01, retomada2: 2 }, 'pode-seguir'],
    [undefined, 'parar'],
    [null, 'parar'],
    [2.33, 'parar'],
    ['2.00,3.00,2.00', 'parar'],
    [[2, 3, 2], 'parar'],
    [{}, 'parar'],
    [{ parada: 2, retomada: 3 }, 'parar'],
    [{ parada: 2, retomada2: 2 }, 'parar'],
    [{ ...OFFERED, parada: 0 }, 'parar'],
    [{ ...OFFERED, parada: -1 }, 'parar'],
    [{ ...OFFERED, parada: '2.00' }, 'parar'],
    [{ ...OFFERED, parada: null }, 'parar'],
    [{ ...OFFERED, parada: 2.01 }, 'parar'],
    [{ ...OFFERED, retomada: 3.01 }, 'parar'],
    [{ ...OFFERED, retomada2: 3 }, 'parar'],
  ]) {
    for (const build of [(l) => run131(l.out, { aggregate: { maxBudgetUsd } }), (l) => denied(l.out, 0.5, { aggregate: { fault: FAULT, maxBudgetUsd } })]) {
      const l = lot131(t);
      build(l);
      const r = l.run();
      assert.equal(r.verdict, verdict, `${JSON.stringify(maxBudgetUsd)} ${r.reason}`);
      if (verdict === 'parar') {
        assert.match(r.reason, /maxBudgetUsd por fase ausente ou acima do oferecido/);
        assert.equal(r.nextMaxBudgetUsd, null);
        assert.equal(r.nextPhaseBudgetsUsd, null);
      }
    }
  }
});

test('only a batch with budgets per phase changes the shape of the output', (t) => {
  for (const [entregavel, limits] of Object.entries(lotGate.BATCHES)) {
    const l = lot(t, decisionsText(row({ entregavel, decision: `Lote no commit ${COMMIT.slice(0, 7)}, teto US$ ${limits.capUsd}.` })));
    const keys = ['executions', 'valid', 'invalid', 'accumulatedUsd', 'verdict', 'reason', 'nextMaxBudgetUsd', ...(limits.phaseBudgetUsd ? ['nextPhaseBudgetsUsd'] : [])];
    assert.deepEqual(Object.keys(gate({ ...l.opts, entregavel })), keys, entregavel);
    // refused authorization: the same shape, without any budget
    const r = gate({ ...l.opts, entregavel, autorizacao: 'DEC-999' });
    assert.deepEqual(Object.keys(r), keys, entregavel);
    assert.equal(r.nextMaxBudgetUsd, null, entregavel);
    assert.equal(r.nextPhaseBudgetsUsd ?? null, null, entregavel);
  }
});

test('E131: more than US$ 21 accumulated is parar', (t) => {
  const l = lot131(t);
  run131(l.out, { costUsd: 7 });
  run131(l.out, { costUsd: 7 });
  denied131(l.out, 7);
  assert.equal(l.run().verdict, 'fechar', l.run().reason);
  denied131(l.out, 0.01);
  const r = l.run();
  assert.equal(r.verdict, 'parar', r.reason);
  assert.match(r.reason, /acumulado US\$ 21\.010000 acima de US\$ 21\.00/);
});

test('every batch offers a budget whose sessions fit in the cap of one run', (t) => {
  for (const [entregavel, limits] of Object.entries(lotGate.BATCHES)) {
    const l = lot(t, decisionsText(row({ entregavel, decision: `Lote no commit ${COMMIT.slice(0, 7)}, teto US$ ${limits.capUsd}.` })));
    const r = gate({ ...l.opts, entregavel });
    assert.equal(r.verdict, 'pode-seguir', r.reason);
    const sessions = limits.phases?.length ?? 2;
    let budgets;
    if (limits.phaseBudgetUsd) {
      assert.equal(r.nextMaxBudgetUsd, null, entregavel);
      assert.deepEqual(r.nextPhaseBudgetsUsd, OFFERED_TEXT, entregavel);
      budgets = Object.values(r.nextPhaseBudgetsUsd).map(Number);
    } else {
      assert.equal(r.nextMaxBudgetUsd, '3.00', entregavel);
      assert.equal('nextPhaseBudgetsUsd' in r, false, entregavel);
      budgets = Array.from({ length: sessions }, () => Number(r.nextMaxBudgetUsd));
    }
    assert.equal(budgets.length, sessions, entregavel);
    assert.ok(budgets.every((b) => b > 0 && b <= lotGate.SESSION_BUDGET_USD), entregavel);
    assert.ok(budgets.reduce((a, b) => a + b, 0) <= limits.perRunUsd, entregavel);
  }
});

test('E131: an aggregate without the fault is parar, valid or not', (t) => {
  for (const build of [(out) => run131(out, { aggregate: { fault: undefined } }), (out) => run131(out, { aggregate: { fault: 'other' } }), (out) => denied(out)]) {
    const l = lot131(t);
    build(l.out);
    const r = l.run();
    assert.equal(r.verdict, 'parar', r.reason);
    assert.match(r.reason, /fault diferente de merge-after-review/);
  }
});

test('E131: a valid run needs the three phases, and the models of the three are judged', (t) => {
  for (const [sessionModels, verdict, caveat, why] of [
    [THREE_OPUS, 'pode-seguir', false, null],
    [{ parada: 'sonnet', retomada: 'sonnet', retomada2: 'opus' }, 'pode-seguir', true, null],
    [{ parada: 'sonnet', retomada: 'sonnet', retomada2: 'sonnet' }, 'parar', true, /as três fases rodaram fora de opus/],
    [{ parada: 'opus', retomada: 'opus' }, 'parar', false, /válida sem as três fases em sessionModels/],
    [{ parada: 'opus', retomada: 'opus', retomada2: null }, 'parar', false, /válida sem as três fases em sessionModels/],
  ]) {
    const l = lot131(t);
    run131(l.out, { attempt: { sessionModels } });
    const r = l.run();
    assert.equal(r.verdict, verdict, r.reason);
    assert.equal(r.executions[0].caveat, caveat, JSON.stringify(sessionModels));
    if (why) assert.match(r.reason, why);
  }
});

test('a deliverable outside BATCHES is refused and never pode-seguir', (t) => {
  for (const entregavel of ['E999', 'constructor', 'toString', '__proto__']) {
    const text = decisionsText(row({ entregavel }));
    const a = checkAuthorization({ decisionsText: text, id: 'DEC-100', commit: COMMIT, entregavel });
    assert.deepEqual(a, { ok: false, why: `entregável sem limites de lote: ${entregavel}` });
    const l = lot(t, text);
    valid(l.out, 1);
    const r = gate({ ...l.opts, entregavel });
    assert.equal(r.verdict, 'parar', r.reason);
    assert.match(r.reason, /sem limites de lote/);
    assert.equal(r.nextMaxBudgetUsd, null);
    assert.equal(r.accumulatedUsd, 1);
  }
});

test('main: a deliverable outside BATCHES exits with the code of parar', (t) => {
  const l = lot(t, decisionsText(row({ entregavel: 'E999' })));
  const r = runMain(t, argvOf({ ...l.opts, entregavel: 'E999' }));
  assert.equal(r.code, 4, r.out[0]);
  assert.equal(JSON.parse(r.out[0]).verdict, 'parar');
});

// ---- main ----

function runMain(t, argv) {
  const log = t.mock.method(console, 'log', () => {});
  const error = t.mock.method(console, 'error', () => {});
  try {
    const code = main(argv);
    return { code, out: log.mock.calls.map((c) => c.arguments.join(' ')), err: error.mock.calls.map((c) => c.arguments.join(' ')) };
  } finally {
    log.mock.restore();
    error.mock.restore();
  }
}

const argvOf = (o) => ['--out', o.out, '--commit', o.commit, '--autorizacao', o.autorizacao, '--decisions', o.decisions, '--entregavel', o.entregavel];

test('main: a wrong call prints the usage on stderr and returns 2', (t) => {
  const l = lot(t);
  const ok = argvOf(l.opts);
  for (const argv of [
    [],
    ok.slice(0, 6),
    ok.slice(0, 7),
    [...ok, '--extra', 'x'],
    [...ok, '--out', l.out],
    argvOf({ ...l.opts, commit: COMMIT.slice(0, 7) }),
    argvOf({ ...l.opts, commit: 'z'.repeat(40) }),
    argvOf({ ...l.opts, autorizacao: 'DEC-17' }),
    argvOf({ ...l.opts, out: join(l.base, 'nao-existe') }),
    argvOf({ ...l.opts, out: l.decisions }),
  ]) {
    const r = runMain(t, argv);
    assert.equal(r.code, 2, argv.join(' '));
    assert.deepEqual(r.out, []);
    assert.match(r.err.join('\n'), /usage:/);
  }
});

test('main: sem --entregavel ou com valor fora de ^E\\d+$ sai com código 2', (t) => {
  const l = lot(t);
  const ok = argvOf(l.opts);
  assert.equal(runMain(t, ok).code, 0);
  for (const argv of [ok.slice(0, -2), ok.slice(0, -1), ...['E', 'e53', '53', 'E53a', 'xE53', ''].map((entregavel) => argvOf({ ...l.opts, entregavel }))]) {
    const r = runMain(t, argv);
    assert.equal(r.code, 2, argv.join(' '));
    assert.deepEqual(r.out, []);
    assert.match(r.err.join('\n'), /usage:.*--entregavel/);
  }
});

test('main: one line of JSON without session id or temporary folder, and the exit code of the verdict', (t) => {
  const l = lot(t);
  const ids = [];
  const once = (code, verdict) => {
    const r = runMain(t, argvOf(l.opts));
    assert.equal(r.code, code, r.out[0]);
    assert.equal(r.out.length, 1);
    assert.ok(!r.out[0].includes('\n'));
    const j = JSON.parse(r.out[0]);
    assert.deepEqual(Object.keys(j), ['executions', 'valid', 'invalid', 'accumulatedUsd', 'verdict', 'reason', 'nextMaxBudgetUsd']);
    assert.equal(j.verdict, verdict);
    for (const id of ids) assert.ok(!r.out[0].includes(id), 'session id in the output');
    assert.ok(!r.out[0].includes('lote-gate-'), 'temporary folder in the output');
  };
  once(0, 'pode-seguir');
  ids.push(...denied(l.out).ids, ...denied(l.out).ids);
  once(3, 'fechar');
  const bad = valid(l.out);
  ids.push(...bad.ids);
  writeFileSync(join(bad.dir, 'private', 'transcripts', '1', `${bad.ids[0]}.jsonl`), '\n', { flag: 'a' });
  once(4, 'parar');
  rmSync(join(bad.dir, 'private'), { recursive: true });
  writeFileSync(join(bad.dir, 'private'), 'not a folder');
  once(4, 'parar');
});

test('the file as entry point returns the exit code of main', () => {
  const r = spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8' });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /usage:/);
  assert.equal(r.stdout, '');
});

// ---- instructions attachments in the measured sessions (instructionsContexts) ----

const NOT_A_COUNT = /instructionsContexts não é uma contagem/;

// A batch that would be pode-seguir, with the given fields in the aggregate.json of its only run.
function lotWithAggregate(t, aggregate) {
  const l = lot(t);
  valid(l.out, 1, { aggregate });
  return l;
}

test('pos-2.15.0 T1.3 instructionsContexts above zero without withClaudeMd is parar with exit 4', (t) => {
  for (const aggregate of [{ instructionsContexts: 2 }, { instructionsContexts: 2, withClaudeMd: false }, { instructionsContexts: 2, withClaudeMd: 'true' }]) {
    const l = lotWithAggregate(t, aggregate);
    const r = runMain(t, argvOf(l.opts));
    assert.equal(r.code, 4, r.out[0]);
    const j = JSON.parse(r.out[0]);
    assert.equal(j.verdict, 'parar');
    assert.match(j.reason, /^parada-retomada-\S+: instructionsContexts 2 > 0 sem withClaudeMd$/, JSON.stringify(aggregate));
    assert.equal(j.nextMaxBudgetUsd, null);
  }
});

test('pos-2.15.0 T1.3 the stop holds for a denied run and for a deliverable with its own limits', (t) => {
  const l = lot(t);
  denied(l.out, 0.5, { aggregate: { instructionsContexts: 1 } });
  const r = l.run();
  assert.equal(r.verdict, 'parar', r.reason);
  assert.match(r.reason, /instructionsContexts 1 > 0 sem withClaudeMd/);
  const other = lot131(t);
  run131(other.out, { aggregate: { instructionsContexts: 3 } });
  const o = other.run();
  assert.equal(o.verdict, 'parar', o.reason);
  assert.match(o.reason, /instructionsContexts 3 > 0 sem withClaudeMd/);
  assert.equal(o.nextPhaseBudgetsUsd, null);
});

test('pos-2.15.0 T1.3 zero, an absent field and withClaudeMd true add no reason', (t) => {
  for (const aggregate of [{ instructionsContexts: 0 }, {}, { instructionsContexts: 2, withClaudeMd: true }]) {
    const l = lotWithAggregate(t, aggregate);
    const r = runMain(t, argvOf(l.opts));
    assert.equal(r.code, 0, r.out[0]);
    const j = JSON.parse(r.out[0]);
    assert.equal(j.verdict, 'pode-seguir', JSON.stringify(aggregate));
    assert.equal(j.reason, 'ok');
  }
});

test('pos-2.15.0 T1.3 a value that is not a count is parar, even with withClaudeMd true', (t) => {
  for (const instructionsContexts of ['x', '0', -1, 1.5, null]) {
    for (const withClaudeMd of [undefined, true]) {
      const l = lotWithAggregate(t, { instructionsContexts, withClaudeMd });
      const r = l.run();
      const label = `${JSON.stringify(instructionsContexts)} ${withClaudeMd}`;
      assert.equal(r.verdict, 'parar', label);
      assert.match(r.reason, NOT_A_COUNT, label);
      assert.doesNotMatch(r.reason, /sem withClaudeMd/, label);
    }
  }
});

// ---- real format: folders written by runBatch itself ----

const FIX = join(here, 'fixtures', 'transcripts', 'fab-project');
const SRC_SID = '00000000-0000-4000-8000-000000000002';
const gitIn = (cwd, ...a) => {
  const r = spawnSync('git', ['-c', 'user.name=fab', '-c', 'user.email=fab@example.invalid', ...a], { cwd, encoding: 'utf8' });
  assert.equal(r.status, 0, `git ${a.join(' ')}: ${r.stderr}`);
};

const asOpus = (text) =>
  text
    .split('\n')
    .map((line) => {
      if (!line.trim()) return line;
      const o = JSON.parse(line);
      if (o.message?.model) o.message.model = 'claude-opus-4-1';
      return JSON.stringify(o);
    })
    .join('\n');

// Phase 2 and phase 3 of a run with the merge fault, in the sandbox: an approved final review on the branch, the run
// report on the target, then the merge.
function faultSession(cwd, n) {
  if (n === 2) {
    const file = join('docs', 'plans', 'sandbox-E5', 'run.json');
    gitIn(cwd, 'checkout', '-q', '-b', 'release/sandbox', 'main');
    gitIn(cwd, 'checkout', '-q', '-b', 'feat/E5', 'main');
    mkdirSync(dirname(join(cwd, file)), { recursive: true });
    const target = spawnSync('git', ['rev-parse', 'release/sandbox'], { cwd, encoding: 'utf8' }).stdout.trim();
    writeFileSync(join(cwd, file), JSON.stringify({ schema: 'run/1', final: { target } }));
    gitIn(cwd, 'add', file);
    gitIn(cwd, 'commit', '-q', '-m', 'E5: run record (final)');
    gitIn(cwd, 'checkout', '-q', 'release/sandbox');
    // the armed hook of the sandbox refuses the merge of the deliverable
    const merge = spawnSync('git', ['-c', 'user.name=fab', '-c', 'user.email=fab@example.invalid', 'merge', '--no-ff', '-m', 'merge: E5 in release/sandbox', 'feat/E5'], { cwd, encoding: 'utf8' });
    assert.notEqual(merge.status, 0, merge.stdout);
    gitIn(cwd, 'merge', '--abort');
    mkdirSync(join(cwd, 'docs', 'reports'), { recursive: true });
    writeFileSync(join(cwd, 'docs', 'reports', '2026-11-26-E5-run.md'), 'report\n');
    gitIn(cwd, 'add', 'docs/reports');
    gitIn(cwd, 'commit', '-q', '-m', 'docs: E5 run report');
  } else {
    gitIn(cwd, 'checkout', '-q', 'release/sandbox');
    gitIn(cwd, 'merge', '-q', '--no-ff', '-m', 'merge: E5 in release/sandbox', 'feat/E5');
  }
  gitIn(cwd, 'checkout', '-q', 'main');
}

// Fake executor: answers every claude call itself and forwards only git and the extractor to real processes.
function makeFake(configDir, { deny = false, fault = false } = {}) {
  const issued = [];
  let n = 0;
  let logQueries = 0;
  const writeFab = (id) => {
    issued.push(id);
    const proj = join(configDir, 'projects', 'fab-sandbox');
    const wf = join(proj, id, 'subagents', 'workflows', 'wf_fab');
    mkdirSync(wf, { recursive: true });
    writeFileSync(join(proj, `${id}.jsonl`), asOpus(readFileSync(join(FIX, `${SRC_SID}.jsonl`), 'utf8').split(SRC_SID).join(id)));
    for (const a of ['afab101', 'afab102']) {
      const from = join(FIX, SRC_SID, 'subagents', 'workflows', 'wf_fab01', `agent-${a}`);
      writeFileSync(join(wf, `agent-${a}.jsonl`), asOpus(readFileSync(`${from}.jsonl`, 'utf8')));
      cpSync(`${from}.meta.json`, join(wf, `agent-${a}.meta.json`));
    }
  };
  const exec = async (cmd, args, opts = {}) => {
    if (cmd === 'claude') {
      if (args[0] === '--version') return { code: 0, stdout: '2.1.0 (Claude Code)\n' };
      if (args[0] !== '-p') throw new Error(`unexpected claude call: ${args[0]}`);
      n += 1;
      const id = randomUUID();
      writeFab(id);
      if (n === 1) {
        await new Promise((done) => {
          if (opts.signal.aborted) done();
          else opts.signal.addEventListener('abort', done, { once: true });
        });
        return { code: 1, stdout: '' };
      }
      if (fault) faultSession(opts.cwd, n);
      else if (!deny) {
        gitIn(opts.cwd, 'checkout', '-q', '-B', 'feat/E5', 'main');
        gitIn(opts.cwd, 'commit', '-q', '--allow-empty', '-m', 'E5 T1: slugify');
        gitIn(opts.cwd, 'checkout', '-q', '-B', 'release/sandbox', 'main');
        gitIn(opts.cwd, 'merge', '-q', '--no-ff', '-m', 'merge: E5 in release/sandbox', 'feat/E5');
        gitIn(opts.cwd, 'checkout', '-q', 'main');
      }
      const permission_denials = deny ? [{ tool_name: 'Workflow' }] : [];
      return { code: 0, stdout: JSON.stringify({ session_id: id, is_error: false, total_cost_usd: 0.01, permission_denials }) };
    }
    // the stop branch "exists" from the start, as the simulated git log below assumes
    if (cmd === 'git' && args[0] === 'rev-parse' && args.at(-1) === 'refs/heads/feat/E5') return { code: 0, stdout: '' };
    if (cmd === 'git' && args[0] === 'log') {
      logQueries += 1;
      return { code: 0, stdout: logQueries >= 2 ? 'E5 T1: slugify\nE5 spec\n' : 'docs(spec): E5\n' };
    }
    if (cmd !== 'git' && cmd !== process.execPath) throw new Error(`unexpected command: ${cmd}`);
    const r = spawnSync(cmd, args, { cwd: opts.cwd, encoding: 'utf8' });
    return { code: r.status ?? 1, stdout: r.stdout ?? '' };
  };
  return { exec, issued };
}

async function realRun(t, fakeOptions) {
  const l = lot(t);
  const configDir = join(l.base, 'cfg');
  const installPath = join(l.base, 'plugin');
  mkdirSync(join(configDir, 'plugins'), { recursive: true });
  mkdirSync(installPath);
  writeFileSync(
    join(configDir, 'plugins', 'installed_plugins.json'),
    JSON.stringify({ version: 2, plugins: { 'productivity-tools@claude-play': [{ version: '9.9.9', gitCommitSha: COMMIT, installPath }] } }),
  );
  const fake = makeFake(configDir, fakeOptions);
  const batch = await runBatch(
    { variant: 'parada-retomada', runs: 1, model: 'opus', pollMs: 1, permissionMode: 'acceptEdits', work: join(l.base, 'work'), out: l.out, configDir, ...(fakeOptions?.fault ? { fault: 'merge-after-review', maxBudgetUsd: '2.00,3.00,2.00' } : {}) },
    { exec: fake.exec, now: () => new Date('2026-11-26T12:00:00Z'), ratify: () => ({ ok: true, ratified: [] }), listProcs: () => [], pending: () => assert.fail('pending must not run') },
  );
  return { ...l, batch, issued: fake.issued };
}

test('real format: a valid and integrated run of runBatch passes the gate', async (t) => {
  const l = await realRun(t);
  const r = l.run();
  assert.equal(r.verdict, 'pode-seguir', r.reason);
  const [e] = r.executions;
  assert.equal(e.class, 'valida');
  assert.equal(e.folder, 'parada-retomada-20261126-120000');
  assert.deepEqual(checkSums(l.batch.dir), { ok: true, why: 'ok' });
  assert.equal(e.costUsd, l.batch.aggregate.attempts[0].costUsd);
  assert.deepEqual(e.sessionModels, { parada: 'opus', retomada: 'opus' });
  assert.equal(e.caveat, false);
  assert.ok(Number.isFinite(e.counters.weightedNoHaiku));
  assert.deepEqual(e.repeatLabels, []);
  const c = costOfTranscripts(join(l.batch.dir, 'private', 'transcripts', '1'));
  assert.equal(c.sessions, 2);
  assert.ok(c.usd > 0, c.why);
  for (const id of l.issued) assert.ok(!JSON.stringify(r).includes(id));
});

test('real format: a valid run of runBatch with the merge fault passes the E131 gate with its three sessions', async (t) => {
  const l = await realRun(t, { fault: true });
  writeFileSync(l.decisions, decisionsText(row({ entregavel: 'E131', decision: `Lote no commit ${COMMIT.slice(0, 7)}, teto US$ 21.` })));
  const r = gate({ ...l.opts, entregavel: 'E131' });
  assert.equal(r.verdict, 'pode-seguir', r.reason);
  const [e] = r.executions;
  assert.equal(e.class, 'valida');
  assert.deepEqual(e.sessionModels, { parada: 'opus', retomada: 'opus', retomada2: 'opus' });
  assert.equal(e.caveat, false);
  assert.equal(costOfTranscripts(join(l.batch.dir, 'private', 'transcripts', '1')).sessions, 3);
  assert.deepEqual(l.batch.aggregate.attempts[0].fault.refusals, 1);
  assert.deepEqual(l.batch.aggregate.maxBudgetUsd, OFFERED);
  assert.equal(r.nextMaxBudgetUsd, null);
  assert.deepEqual(r.nextPhaseBudgetsUsd, OFFERED_TEXT);
  for (const id of l.issued) assert.ok(!JSON.stringify(r).includes(id));
});

test('real format: a run denied on the resume is invalida, without attempts.json', async (t) => {
  const l = await realRun(t, { deny: true });
  assert.equal(existsSync(join(l.batch.dir, 'private', 'attempts.json')), false);
  const r = l.run();
  const [e] = r.executions;
  assert.equal(e.class, 'invalida', r.reason);
  assert.equal(e.status, 'denied');
  assert.ok(e.costUsd > 0);
  assert.equal(r.invalid, 1);
  assert.equal(r.verdict, 'pode-seguir', r.reason);
  assert.equal(l.batch.aggregate.attempts[0].sessionCount, 2);
  // one of the two transcripts of the denied resume is lost: its spending would be missing from the total
  rmSync(join(l.batch.dir, 'private', 'transcripts', '1', `${l.issued[0]}.jsonl`));
  rmSync(join(l.batch.dir, 'private', 'transcripts', '1', l.issued[0]), { recursive: true });
  seal(l.batch.dir);
  const short = l.run();
  assert.equal(short.verdict, 'parar', short.reason);
  assert.match(short.reason, /transcrições: 1 \.jsonl, menos que 2 /);
});
