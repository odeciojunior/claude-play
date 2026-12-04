import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { collect, main } from './collect.mjs';
import { loadPrices, normalizeLabel } from './session-metrics.mjs';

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
    assert.deepEqual(Object.keys(run.deliveries).sort(), ['-', 'E7']);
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
