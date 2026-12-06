import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { collectWorkflowStatus } from './workflow-status.mjs';

const CLI = fileURLToPath(new URL('./workflow-status.mjs', import.meta.url));

test('P2.2 PT-012: workflow-status --help --json returns schema and exits 0', () => {
  const r = spawnSync(process.execPath, [CLI, '--help', '--json'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const schema = JSON.parse(r.stdout);
  assert.equal(schema.tool, 'workflow-status');
  assert.ok(schema.flags.includes('--journal'));
  assert.ok(!schema.flags.includes('--state'));
});

test('P2.2 PT-012: reads progress.json, run.json, journal.jsonl (even with truncated tail) read-only', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'wf-status-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  const prog = join(dir, 'progress.json');
  const runF = join(dir, 'run.json');
  const journal = join(dir, 'journal.jsonl');

  writeFileSync(prog, JSON.stringify({
    piece: 'E4',
    run: { status: 'in-progress', updated: '2026-12-06T12:00:00Z' },
    steps: [
      { n: 1, status: 'pass' },
      { n: 2, status: 'launched' },
      { n: 3, status: 'waiting-manual', note: 'needs deploy key' },
      { n: 4, status: 'pending' },
    ],
  }));
  writeFileSync(runF, JSON.stringify({ schema: 'run/1', stale: { E: 'E4', why: 'expired external state' } }));
  writeFileSync(journal, [
    JSON.stringify({ event: 'start', callId: 'c1', label: 'T1:impl', phase: 'Wave', at: '2026-12-06T12:00:01Z' }),
    JSON.stringify({ event: 'end', callId: 'c1', label: 'T1:impl', phase: 'Wave', at: '2026-12-06T12:00:10Z' }),
    JSON.stringify({ event: 'start', callId: 'c2', label: 'T2:impl', phase: 'Wave', at: '2026-12-06T12:00:11Z' }),
    '{"truncated":',
  ].join('\n'));

  const r = spawnSync(process.execPath, [CLI, '--progress', prog, '--run', runF, '--journal', journal, '--json'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  assert.equal(out.tool, 'workflow-status');
  assert.equal(out.status, 'in-progress');
  assert.equal(out.phase, 'Wave');
  assert.equal(out.deliverable, 'E4');
  assert.equal(out.currentTask, 2);
  assert.equal(out.activeAgent, 'T2:impl');
  assert.deepEqual(out.progress, { total: 4, done: 1, running: 1, blocked: 1, pending: 1 });
  assert.equal(out.blockers.length, 2);
  assert.match(out.warnings.join('\n'), /truncated/);

  const empty = collectWorkflowStatus({ progress: join(dir, 'absent.json') });
  assert.equal(empty.status, 'no-sources');
  assert.equal(empty.warnings.length, 1);
});

test('P2.2 PT-012: supports real Claude Code journal.jsonl, prog.plan.id, open prog.manual blockers, and strict parseCli', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'wf-status-real-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  const prog = join(dir, 'progress.json');
  const journal = join(dir, 'journal.jsonl');

  writeFileSync(prog, JSON.stringify({
    plan: { id: 'E9' },
    run: { status: 'in-progress', updated: '2026-12-06T14:00:00Z' },
    steps: [{ n: 1, status: 'pass' }, { n: 2, status: 'launched' }],
    manual: [
      { kind: 'gate', step: 2, text: 'run prod smoke check', open: true },
      { kind: 'auth', step: null, text: 'already resolved', open: false },
      { kind: 'secret', text: 'provide API token' },
    ],
  }));
  writeFileSync(journal, [
    JSON.stringify({ type: 'started', agentId: 'a1', label: 'E9:t1:impl', phase: 'Wave', timestamp: '2026-12-06T14:00:01Z' }),
    JSON.stringify({ type: 'result', agentId: 'a1', timestamp: '2026-12-06T14:00:10Z' }),
    JSON.stringify({ type: 'started', agentId: 'a2', label: 'E9:t2:impl', phase: 'Wave', timestamp: '2026-12-06T14:00:11Z' }),
  ].join('\n'));

  const res = spawnSync(process.execPath, [CLI, 'status', '--progress', prog, '--journal', journal, '--json'], { encoding: 'utf8' });
  assert.equal(res.status, 0, res.stderr || res.stdout);
  const out = JSON.parse(res.stdout);
  assert.equal(out.deliverable, 'E9');
  assert.equal(out.activeAgent, 'E9:t2:impl');
  assert.equal(out.phase, 'Wave');
  assert.deepEqual(out.blockers, [
    'manual T2 [gate]: run prod smoke check',
    'manual [secret]: provide API token',
  ]);

  // Fallback to agentId when label & agentType are omitted
  writeFileSync(journal, JSON.stringify({ type: 'started', agentId: 'agent-xyz', phase: 'Review' }) + '\n');
  const fallback = collectWorkflowStatus({ progress: prog, journal });
  assert.equal(fallback.activeAgent, 'agent-xyz');

  // Strict parseCli rejects missing/flag-like values and unknown flags with exit 2
  for (const badArgs of [
    ['--progress', '--json'],
    ['--progress'],
    ['--journal', ''],
    ['--bogus', 'val'],
    ['--state', 'x'],
  ]) {
    const bad = spawnSync(process.execPath, [CLI, ...badArgs], { encoding: 'utf8' });
    assert.equal(bad.status, 2, `${badArgs.join(' ')}: ${bad.stdout}`);
    const err = JSON.parse(bad.stdout);
    assert.ok(err.error);
  }
});

test('E10: runs main through a symlink', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'wf-status-link-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const link = join(dir, 'ws-link.mjs');
  try {
    symlinkSync(CLI, link, 'file');
  } catch (e) {
    if (e.code === 'EPERM') return t.skip('symlinks not permitted');
    throw e;
  }
  const r = spawnSync(process.execPath, [link, '--help', '--json'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout).tool, 'workflow-status');
});

test('E10: errors do not echo file content', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'wf-status-echo-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const SECRET = 'TOPSECRETBYTES';
  const prog = join(dir, 'progress.json');
  const journal = join(dir, 'journal.jsonl');
  // The marker comes first so a JSON.parse message would quote it (V8 quotes the start of the input).
  writeFileSync(prog, `${SECRET} {`);
  writeFileSync(journal, `${SECRET} not json\n`);
  const r = spawnSync(process.execPath, [CLI, '--progress', prog, '--journal', journal, '--json'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(!r.stdout.includes(SECRET), r.stdout);
  assert.ok(!r.stderr.includes(SECRET), r.stderr);
  assert.match(JSON.parse(r.stdout).warnings.join('\n'), /progress invalid JSON/);
});

test('E10: a directory given as a journal is reported without throwing', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'wf-status-dir-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const res = collectWorkflowStatus({ journal: dir });
  assert.match(res.warnings.join('\n'), /journal unreadable \(EISDIR\)/);
});

test('E10: bounds the free text it prints', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'wf-status-bound-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const prog = join(dir, 'progress.json');
  const big = 'x'.repeat(100000);
  writeFileSync(prog, JSON.stringify({ run: { status: 'in-progress', question: big }, piece: big, steps: [{ n: 1, status: 'stopped', note: big }], manual: [{ text: big }] }));
  const r = spawnSync(process.execPath, [CLI, '--progress', prog, '--json'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(r.stdout.length < 20000, `output has ${r.stdout.length} characters`);
  const out = JSON.parse(r.stdout);
  assert.equal(out.blockers.length, 3);
  for (const b of out.blockers) assert.ok(b.length <= 2100, `${b.length}`);
  assert.ok(out.deliverable.length <= 2100);
});

test('E10: caps the number of blockers, clips non-strings and cuts on a code-point boundary', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'wf-status-cap-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const prog = join(dir, 'progress.json');
  const manual = Array.from({ length: 500 }, (_, i) => ({ step: i, text: 'open item' }));
  // 1999 ASCII bytes + an emoji (4 bytes) straddles the 2000-byte cut.
  const emoji = `${'a'.repeat(1999)}\u{1F600}${'b'.repeat(50)}`;
  const obj = { nested: 'y'.repeat(100000), list: Array.from({ length: 5000 }, (_, i) => i) };
  writeFileSync(prog, JSON.stringify({ run: { status: obj, question: emoji }, piece: Array.from({ length: 5000 }, () => 'zzzzzzzz'), steps: [], manual }));
  const r = spawnSync(process.execPath, [CLI, '--progress', prog, '--json'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(Buffer.byteLength(r.stdout) < 20000, `output has ${Buffer.byteLength(r.stdout)} bytes`);
  const out = JSON.parse(r.stdout);
  assert.equal(out.blockers.length, 21);
  assert.match(out.blockers[20], /\+481 more/);
  // The true count survives the clipping, in JSON and in text mode.
  assert.equal(out.blockerCount, 501);
  const txt = spawnSync(process.execPath, [CLI, '--progress', prog], { encoding: 'utf8' });
  assert.equal(txt.status, 0, txt.stderr);
  assert.match(txt.stdout, /blockers=501\b/);
  assert.equal(typeof out.status, 'string');
  assert.ok(Buffer.byteLength(out.status) <= 2100);
  assert.equal(typeof out.deliverable, 'string');
  assert.ok(Buffer.byteLength(out.deliverable) <= 2100);
  const cut = out.blockers[0];
  assert.ok(!/[\ud800-\udfff]/.test(cut), 'no surrogate left at the cut');
  assert.ok(!cut.includes('\ufffd'));
  assert.ok(Buffer.byteLength(cut) <= 2100);
});
