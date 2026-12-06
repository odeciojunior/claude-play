import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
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
});

test('P2.2 PT-012: reads progress.json, run.json, journal.jsonl (even with truncated tail) and orchestrate state read-only', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'wf-status-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  const prog = join(dir, 'progress.json');
  const runF = join(dir, 'run.json');
  const journal = join(dir, 'journal.jsonl');
  const state = join(dir, 'state.json');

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
  writeFileSync(state, JSON.stringify({ latest: { status: 'in-progress', selected: ['E4'], aborts: [] } }));

  const r = spawnSync(process.execPath, [CLI, '--progress', prog, '--run', runF, '--journal', journal, '--state', state, '--json'], { encoding: 'utf8' });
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
