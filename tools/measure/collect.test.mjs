import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { collect, compareTotals, main } from './collect.mjs';
import { loadPrices, normalizeLabel, main as sessionMetrics } from './session-metrics.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const fixture = join(here, 'fixtures', 'collector');
const root = join(fixture, 'transcripts');
const attempts = join(fixture, 'attempts.json');
const pricesFile = join(here, 'fixtures', 'prices.json');
const prices = loadPrices(pricesFile);
const sid = (n) => `00000000-0000-4000-8000-0000000c000${n}`;

const hash8 = (s) => createHash('sha256').update(s).digest('hex').slice(0, 8);
const FREE = `free:${hash8(normalizeLabel('E109 [fab] notas livres'))}`;

// Deep equality with a 1e-9 tolerance on numbers.
function same(actual, expected, path = '$') {
  if (typeof expected === 'number') {
    assert.ok(typeof actual === 'number' && Math.abs(actual - expected) < 1e-9, `${path}: ${actual} != ${expected}`);
  } else if (expected && typeof expected === 'object') {
    assert.ok(actual && typeof actual === 'object', `${path}: ${actual} is not an object`);
    assert.deepEqual(Object.keys(actual).sort(), Object.keys(expected).sort(), path);
    for (const k of Object.keys(expected)) same(actual[k], expected[k], `${path}.${k}`);
  } else assert.equal(actual, expected, path);
}

const tokens = (input, cacheWrite5m, cacheWrite1h, cacheRead, output) => ({ input, cacheWrite5m, cacheWrite1h, cacheRead, output });
const group = (role, agents, requests, t, cost, durationMs, [context, cacheRead, cacheWrite], [count, lossUsd], findings) => ({
  role, agents, requests, tokens: t, cost, durationMs,
  firstRequest: { context, cacheRead, cacheWrite },
  pauses: { count, lossUsd },
  findings: findings && { critical: findings[0], important: findings[1], minor: findings[2], other: findings[3] },
});

const IMPL = group('implementer', 1, 3, tokens(7, 0, 1600, 1000, 34), 0.006854, 4800000, [1005, 0, 1000], [1, 0.002], null);
const QUALITY = group('task-quality-review', 1, 2, tokens(5, 200, 0, 400, 8), 0.00063, 480000, [304, 100, 200], [0, 0], [1, 0, 2, 0]);
const PURPOSE = group('agent:general-purpose', 1, 1, tokens(100, 80, 0, 0, 50), 0.00045, 30000, [180, 0, 80], [0, 0], null);
const BARE = group('agent:general', 1, 1, tokens(1, 0, 0, 0, 1), null, 0, [1, 0, 0], [0, 0], null);
const FINAL = group('final-review', 1, 1, tokens(2, 0, 0, 0, 3), 0.000034, 0, [2, 0, 0], [0, 0], [0, 1, 0, 1]);

const EXPECTED = [
  {
    run: 'attempt-1',
    sessions: 2,
    version: '9.8.7',
    durationMs: 4920000,
    totals: {
      agents: { requests: 7, tokens: tokens(113, 280, 1600, 1400, 93), cost: 0.007934 },
      main: { requests: 3, tokens: tokens(15, 500, 0, 250, 12), cost: 0.00285, avgContext: 255, pauses: { count: 1, lossUsd: 0.002 } },
    },
    roles: { implementer: IMPL, 'task-quality-review': QUALITY, 'agent:general-purpose': PURPOSE, 'agent:general': BARE },
    labels: { 't1:impl': IMPL, 't1:quality1': QUALITY, [FREE]: PURPOSE, '': BARE },
    deliveries: {
      E108: { spawns: 2, cost: 0.007484, durationMs: 5280000 },
      E109: { spawns: 1, cost: 0.00045, durationMs: 30000 },
      '-': { spawns: 1, cost: null, durationMs: 0 },
    },
  },
  {
    run: 'attempt-2',
    sessions: 1,
    version: '1.2.3',
    durationMs: 10000,
    totals: {
      agents: { requests: 1, tokens: tokens(2, 0, 0, 0, 3), cost: 0.000034 },
      main: { requests: 1, tokens: tokens(1, 0, 0, 0, 1), cost: 0.000024, avgContext: 1, pauses: { count: 0, lossUsd: 0 } },
    },
    roles: { 'final-review': FINAL },
    labels: { final1: FINAL },
    deliveries: { E108: { spawns: 1, cost: 0.000034, durationMs: 0 } },
  },
];

async function inTemp(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'collect-'));
  try {
    return await fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// Runs fn with console.error silenced.
async function quiet(fn) {
  const { error } = console;
  console.error = () => {};
  try {
    return await fn();
  } finally {
    console.error = error;
  }
}

function put(file, text) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}
const jsonl = (file, lines) => put(file, lines.map((l) => JSON.stringify(l)).join('\n') + '\n');
const reply = (id, extra = {}, usage = { input_tokens: 1, output_tokens: 1 }) => ({
  type: 'assistant', ...extra, message: { id, model: 'claude-sonnet-4-5', usage, content: [] },
});

const runOn = (out, ...rest) => main(['--root', root, '--out', out, '--prices', pricesFile, ...rest]);

test('main emits the hand-computed counters per run, version, role and label', async () => {
  await inTemp(async (out) => {
    assert.equal(await runOn(out, '--runs', attempts), 0);
    const result = JSON.parse(readFileSync(join(out, 'collect.json'), 'utf8'));
    assert.equal(result.schema, 'collect/1');
    assert.deepEqual(result.unpriced, ['other']);
    same(result.runs, EXPECTED);
  });
});

test('collect.json carries no folder, branch, path, transcript text or session id', async () => {
  await inTemp(async (out) => {
    assert.equal(await runOn(out, '--runs', attempts), 0);
    const text = readFileSync(join(out, 'collect.json'), 'utf8');
    for (const banned of ['fab-collector-proj', 'fab-branch-collector', '/fab/', '[fab]', 'notas livres', sid(1), sid(2), sid(3)]) {
      assert.ok(!text.includes(banned), banned);
    }
  });
});

test('without a manifest each session is a run named by position', () => {
  const { runs } = collect({ root, prices });
  assert.deepEqual(runs.map((r) => [r.run, r.sessions, r.version]), [['run-1', 1, '9.8.7'], ['run-2', 1, null], ['run-3', 1, null]]);
  assert.ok(!JSON.stringify(runs).includes(sid(1)));
});

test('transcripts without timestamps give null durations and no pauses', async () => {
  await inTemp((dir) => {
    const write = { input_tokens: 1, cache_creation_input_tokens: 10, output_tokens: 1 };
    jsonl(join(dir, 'p', `${sid(1)}.jsonl`), [reply('msg_fab1', {}, write), reply('msg_fab2', {}, write)]);
    jsonl(join(dir, 'p', sid(1), 'subagents', 'agent-afab01.jsonl'), [reply('msg_fab3', {}, write), reply('msg_fab4', {}, write)]);
    jsonl(join(dir, 'p', `${sid(2)}.jsonl`), []);
    const [run, empty] = collect({ root: dir, prices }).runs;
    assert.equal(run.durationMs, null);
    assert.deepEqual(run.totals.main.pauses, { count: 0, lossUsd: 0 });
    assert.deepEqual(run.roles['agent:general'].pauses, { count: 0, lossUsd: 0 });
    assert.equal(run.roles['agent:general'].durationMs, null);
    assert.equal(run.deliveries['-'].durationMs, null);
    assert.equal(empty.totals.main.avgContext, null);
    assert.equal(empty.totals.main.cost, null);
  });
});

test('a pause needs a gap strictly above the TTL; its loss is null without a price', async () => {
  await inTemp((dir) => {
    const at = (s) => ({ timestamp: new Date(Date.UTC(2026, 0, 15, 10, 0, s)).toISOString() });
    const write = { input_tokens: 1, cache_creation_input_tokens: 10, output_tokens: 1 };
    const lines = [reply('msg_fab1', at(0), write), reply('msg_fab2', at(300), write), reply('msg_fab3', at(601), write)];
    jsonl(join(dir, 'p', `${sid(1)}.jsonl`), lines);
    assert.deepEqual(collect({ root: dir, prices }).runs[0].totals.main.pauses, { count: 1, lossUsd: (10 * 2 * 1.25) / 1e6 });
    assert.deepEqual(collect({ root: dir, prices: { models: {} } }).runs[0].totals.main.pauses, { count: 1, lossUsd: null });
  });
});

test('P3.1: collect uses prices.json over usage lines and ignores conflicting cost-state records', async () => {
  await inTemp((dir) => {
    const usage = { input_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, output_tokens: 5 };
    jsonl(join(dir, 'p', `${sid(1)}.jsonl`), [
      { type: 'cost-state', totalCostUsd: 999.99, costUsd: 999.99 },
      reply('msg_cs1', {}, usage),
    ]);
    const expected = (10 * 2 + 5 * 10) / 1e6;
    const r = collect({ root: dir, prices }).runs[0];
    same(r.totals.main.cost, expected);
  });
});

test('free agent types, free workflow labels and a non-semver version never appear as text', async () => {
  await inTemp(async (dir) => {
    const session = join(dir, 'root', 'p', sid(1));
    jsonl(`${session}.jsonl`, [reply('msg_fab1')]);
    const flat = join(session, 'subagents');
    jsonl(join(flat, 'agent-afab01.jsonl'), [reply('msg_fab2')]);
    put(join(flat, 'agent-afab01.meta.json'), JSON.stringify({ agentType: 'acme-secret-type' }));
    jsonl(join(flat, 'workflows', 'wf_fab01', 'agent-afab02.jsonl'), [reply('msg_fab3')]);
    put(join(flat, 'workflows', 'wf_fab01', 'agent-afab02.meta.json'), JSON.stringify({ description: 'e7:acme-secret-label' }));
    jsonl(join(flat, 'agent-afab03.jsonl'), [reply('msg_fab4')]);
    put(join(flat, 'agent-afab03.meta.json'), JSON.stringify({ agentType: 'productivity-tools:task-reviewer' }));
    const manifest = join(dir, 'attempts.json');
    put(manifest, JSON.stringify({ attempts: [{ n: 1, sessions: [sid(1)], version: 'acme-secret-version' }] }));
    const out = join(dir, 'out');
    assert.equal(await main(['--root', join(dir, 'root'), '--out', out, '--runs', manifest, '--prices', pricesFile]), 0);
    const text = readFileSync(join(out, 'collect.json'), 'utf8');
    assert.ok(!text.includes('acme'), text);
    const [run] = JSON.parse(text).runs;
    assert.equal(run.version, null);
    const label = `free:${hash8('acme-secret-label')}`;
    assert.deepEqual(Object.keys(run.roles).sort(), [`agent:free:${hash8('acme-secret-type')}`, 'agent:productivity-tools:task-reviewer', `other:${label}`].sort());
    assert.deepEqual(Object.keys(run.labels).sort(), ['', label]);
    assert.equal(run.labels[''].role, 'mixed');
    assert.deepEqual(Object.keys(run.deliveries).sort(), ['-', 'E7']);
  });
});

test('a ruled label stays literal only when every segment is an index or a plugin word', async () => {
  await inTemp(async (dir) => {
    const session = join(dir, 'root', 'p', sid(1));
    jsonl(`${session}.jsonl`, [reply('msg_fab1')]);
    const descriptions = [
      'docs-acme-site', 'commit-acme', 'e7:merge-acme',
      'e7:t1:spec-fix2', 'e7:final-verify-r1', 'e7:gates1:reread-g1', 'e7:status-spec-part2',
    ];
    descriptions.forEach((description, i) => {
      const base = join(session, 'subagents', 'workflows', 'wf_fab01', `agent-afab0${i}`);
      jsonl(`${base}.jsonl`, [reply(`msg_fab1${i}`)]);
      put(`${base}.meta.json`, JSON.stringify({ description }));
    });
    const out = join(dir, 'out');
    assert.equal(await main(['--root', join(dir, 'root'), '--out', out, '--prices', pricesFile]), 0);
    const text = readFileSync(join(out, 'collect.json'), 'utf8');
    assert.ok(!text.includes('acme'), text);
    const roles = Object.fromEntries(Object.entries(JSON.parse(text).runs[0].labels).map(([label, g]) => [label, g.role]));
    assert.deepEqual(roles, {
      [`free:${hash8('docs-acme-site')}`]: 'docs',
      [`free:${hash8('commit-acme')}`]: 'guards',
      [`free:${hash8('merge-acme')}`]: 'merge',
      't1:spec-fix2': 'task-fix',
      'final-verify-r1': 'final-review',
      'gates1:reread-g1': 'gates',
      'status-spec-part2': 'status-record',
    });
  });
});

test('P3.1: all ROLE_RULES workflow labels stay literal instead of hashing to free:<hex>', async () => {
  await inTemp(async (dir) => {
    const session = join(dir, 'root', 'p', sid(1));
    jsonl(`${session}.jsonl`, [reply('msg_fab1')]);
    const descriptions = [
      'discovery-slice2',
      'E5:spec-load1',
      'E5:plan-load3',
      'E5:resume-review-log',
      'E5:t1:launching',
      'E5:t2:effect-completed',
      'E5:t3:awaiting-person',
      'E5:t4:clear-awaiting',
      'E5:prune-evidence',
      'preflight-early',
      'preflight-workflow',
      'gates-recheck',
      'gates-removed',
    ];
    descriptions.forEach((description, i) => {
      const base = join(session, 'subagents', 'workflows', 'wf_fab01', `agent-afab1${i}`);
      jsonl(`${base}.jsonl`, [reply(`msg_fab2${i}`)]);
      put(`${base}.meta.json`, JSON.stringify({ description }));
    });
    const out = join(dir, 'out');
    assert.equal(await main(['--root', join(dir, 'root'), '--out', out, '--prices', pricesFile]), 0);
    const parsed = JSON.parse(readFileSync(join(out, 'collect.json'), 'utf8'));
    const roles = Object.fromEntries(Object.entries(parsed.runs[0].labels).map(([label, g]) => [label, g.role]));
    for (const label of Object.keys(roles)) {
      assert.ok(!label.startsWith('free:'), `expected literal label, got ${label}`);
    }
    assert.deepEqual(roles, {
      'discovery-slice2': 'discovery-slice',
      'spec-load1': 'spec-load',
      'plan-load3': 'plan-load',
      'resume-review-log': 'review-log',
      't1:launching': 'status-record',
      't2:effect-completed': 'status-record',
      't3:awaiting-person': 'status-record',
      't4:clear-awaiting': 'status-record',
      'prune-evidence': 'guards',
      'preflight-early': 'preflight',
      'preflight-workflow': 'preflight',
      'gates-recheck': 'gates',
      'gates-removed': 'gates',
    });
  });
});

// Runs fn collecting what it prints on stdout through console.log.
async function printed(fn) {
  const { log } = console;
  const lines = [];
  console.log = (...args) => lines.push(args.join(' '));
  try {
    return { code: await fn(), stdout: lines.join('\n') };
  } finally {
    console.log = log;
  }
}

// metrics.json written by session-metrics.mjs over the same fixture and prices.
async function referenceIn(dir, ...rest) {
  const out = join(dir, 'reference');
  assert.equal(await sessionMetrics(['--root', root, '--out', out, '--prices', pricesFile, ...rest]), 0);
  return join(out, 'metrics.json');
}

const readOut = (file) => JSON.parse(readFileSync(file, 'utf8'));

test('totals match session-metrics.mjs exactly, with and without a manifest', async () => {
  for (const [flags, count] of [[['--runs', attempts], 2], [[], 3]]) {
    await inTemp(async (dir) => {
      const reference = await referenceIn(dir, ...flags);
      const out = join(dir, 'out');
      const { code, stdout } = await printed(() => runOn(out, ...flags, '--against', reference));
      assert.equal(code, 0);
      const comparison = JSON.parse(stdout);
      assert.equal(comparison.maxRelDiff, 0);
      assert.equal(comparison.ok, true);
      assert.equal(comparison.rows.length, count * 2 * 6);
      assert.deepEqual(comparison, compareTotals(readOut(join(out, 'collect.json')), readOut(reference)));
      for (const banned of ['attempt', 'run-', '00000000-0000']) assert.ok(!stdout.includes(banned), banned);
    });
  }
});

test('a token off by more than 1% fails the comparison and exits 1', async () => {
  await inTemp(async (dir) => {
    const reference = await referenceIn(dir, '--runs', attempts);
    const metrics = readOut(reference);
    metrics.runs[0].total.tokens.cacheRead *= 1.02;
    writeFileSync(reference, JSON.stringify(metrics));
    const out = join(dir, 'out');
    const { code, stdout } = await printed(() => runOn(out, '--runs', attempts, '--against', reference));
    assert.equal(code, 1);
    const { ok, maxRelDiff, rows } = JSON.parse(stdout);
    assert.equal(ok, false);
    assert.ok(maxRelDiff > 0.01);
    assert.deepEqual(rows.filter((r) => r.relDiff > 0).map((r) => [r.run, r.scope, r.field, r.collected, r.metrics]), [
      [0, 'agents', 'cacheRead', 1400, 1428],
    ]);
    assert.ok(existsSync(join(out, 'collect.json')));
  });
});

const sample = (cost, input = 1000) => {
  const side = () => ({ tokens: tokens(input, 0, 0, 0, 0), cost });
  return { collected: { totals: { agents: side(), main: side() } }, metrics: { total: side(), main: side() } };
};
const compare = (a, b) => compareTotals({ runs: a.map((s) => s.collected) }, { runs: b.map((s) => s.metrics) });

test('compareTotals accepts up to 1% and treats null costs as equal only on both sides', () => {
  assert.equal(compare([sample(null)], [sample(null)]).ok, true);
  assert.equal(compare([sample(null, 1010)], [sample(null)]).ok, true);
  assert.equal(compare([sample(null, 1011)], [sample(null)]).ok, false);
  for (const [a, b] of [[null, 0], [0, null]]) {
    const r = compare([sample(a)], [sample(b)]);
    assert.equal(r.ok, false);
    assert.ok(r.maxRelDiff >= 1);
  }
});

test('compareTotals fails when the number of runs differs', () => {
  for (const [a, b] of [[[sample(1)], [sample(1), sample(1)]], [[sample(1), sample(1)], [sample(1)]]]) {
    const r = compare(a, b);
    assert.equal(r.ok, false);
    assert.ok(r.maxRelDiff >= 1);
  }
});

test('compareTotals measures costs below one dollar relatively', () => {
  assert.equal(compare([sample(0.504)], [sample(0.5)]).ok, true);
  const off = compare([sample(0.506)], [sample(0.5)]);
  assert.equal(off.ok, false);
  assert.ok(Math.abs(off.maxRelDiff - 0.012) < 1e-9);
  assert.equal(compare([sample(0.001)], [sample(0)]).maxRelDiff, 1);
});

test('compareTotals fails without runs and on a run without any token on either side', () => {
  assert.equal(compareTotals({ runs: [] }, { runs: [] }).ok, false);
  const r = compare([sample(1), sample(null, 0)], [sample(1), sample(null, 0)]);
  assert.equal(r.ok, false);
  assert.ok(r.maxRelDiff >= 1);
});

test('an empty --root, a missing manifest session or a malformed manifest exits 2 and writes nothing', async () => {
  await inTemp(async (dir) => {
    const out = join(dir, 'out');
    const manifest = (name, sessions) => {
      const file = join(dir, name);
      put(file, JSON.stringify({ attempts: [{ n: 1, sessions }] }));
      return file;
    };
    const errors = [];
    const { error } = console;
    console.error = (...args) => errors.push(args.join(' '));
    try {
      assert.equal(await main(['--root', join(dir, 'no-root'), '--out', out, '--prices', pricesFile]), 2);
      assert.equal(await runOn(out, '--runs', manifest('absent.json', [sid(1), sid(9)])), 2);
      assert.equal(await runOn(out, '--runs', manifest('string.json', sid(1))), 2);
      assert.equal(await runOn(out, '--runs', manifest('numbers.json', [1])), 2);
    } finally {
      console.error = error;
    }
    assert.ok(!existsSync(join(out, 'collect.json')));
    assert.match(errors.join('\n'), /1 manifest session/);
    assert.ok(!errors.join('\n').includes('00000000-0000'));
  });
});

test('an unreadable --against file exits 2', async () => {
  await inTemp(async (dir) => {
    const broken = join(dir, 'broken.json');
    writeFileSync(broken, '{"runs":');
    const shapeless = join(dir, 'shapeless.json');
    writeFileSync(shapeless, '{"runs":[{}]}');
    await quiet(async () => {
      for (const file of [join(dir, 'missing.json'), broken, shapeless]) {
        assert.equal(await runOn(join(dir, 'out'), '--against', file), 2);
      }
    });
  });
});

test('wrong usage and --out inside the repository exit 2', async () => {
  await inTemp(async (out) => {
    await quiet(async () => {
      assert.equal(await main([]), 2);
      assert.equal(await main(['--root', root]), 2);
      assert.equal(await main(['--root', root, '--out', out, '--bogus', 'x']), 2);
      assert.equal(await main(['--root', root, '--out']), 2);
      assert.equal(await runOn(out, '--runs', join(out, 'missing.json')), 2);
      const inside = join(here, 'fixtures', 'not-allowed');
      assert.equal(await runOn(inside), 2);
      assert.ok(!existsSync(inside));
    });
  });
});
