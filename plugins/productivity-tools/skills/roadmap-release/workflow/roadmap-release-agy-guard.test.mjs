// roadmap-release-agy.py: the crash guards, the cleanup of the capture evidence and parallelOk.
// Shared helpers and the Python driver: fixtures/release-agy-harness.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  SKIP_REASON,
  PY,
  WORKFLOW,
  runWorkflow,
  git,
  makeRepo,
  rmAll,
  withDonot,
  baseArgs,
  artDir,
  dataDoc,
  SPEC_OBJ,
  specText,
  REVIEW_OK,
  ISSUE,
  authorWrites,
  logWriter,
  reportWriter,
  RUN_CONFIG,
  runArgs,
  GATE_READ,
  makeRunRepo,
  runResponses,
  intWt,
  DOCS_STAGE,
  makeInterruptedMerge,
  RESUME_LOG,
  makeInterruptedE2,
  captureRuns,
  fwd,
} from './fixtures/release-agy-harness.mjs';

// Defined in each file: node:test reports a test at the file that calls test().
const pyTest = (name, fn) => (PY ? test(name, fn) : test(name, { skip: SKIP_REASON }, fn));

pyTest('guard: a crash outside agent() in a stage outside a deliverable (discovery-donot, via $crash) still ends in one JSON result with status error', () => {
  const repo = makeRepo(withDonot);
  try {
    const r = runWorkflow(baseArgs(repo), { 'discovery-donot': { $crash: 'boom' } });
    assert.equal(r.stdoutLines, 1);
    assert.equal(r.result.status, 'error');
    assert.match(r.result.error, /^RuntimeError: boom/);
    assert.deepEqual(r.result.results, []);
    assert.ok(r.result.operatorActions.some((o) => o.kind === 'infra'));
    assert.ok(r.result.resumeArgs);
    assert.ok(!('runToken' in r.result.resumeArgs));
  } finally {
    rmAll(repo);
  }
});

pyTest('guard: a crash outside agent() in the report stage after the merge keeps the merged result, lastGood, operatorActions and resumeArgs', () => {
  const repo = makeRunRepo();
  try {
    const docs = { $effects: [{ write: path.join(intWt(repo), 'docs', 'CHANGELOG.md'), text: '- E1: walking skeleton\n' }], $value: { ok: true } };
    const r = runWorkflow(runArgs(repo, { config: { ...RUN_CONFIG, docsStage: DOCS_STAGE } }), runResponses(repo, { docs, report: { $crash: 'boom' } }));
    assert.equal(r.result.status, 'error', JSON.stringify(r.result.operatorActions));
    assert.match(r.result.error, /RuntimeError: boom/);
    assert.equal(r.result.results[0].merged, true);
    assert.match(r.result.results[0].merge.commit, /^[0-9a-f]{40}$/);
    assert.match(r.result.lastGood, /^[0-9a-f]{40}$/);
    assert.ok(r.result.operatorActions.some((o) => o.kind === 'infra'));
    assert.ok(!('runToken' in r.result.resumeArgs));
  } finally {
    rmAll(repo);
  }
});

pyTest('guard: an agent() that raises in discovery-donot is a lost return: error discovery failed, the do-not check returned nothing', () => {
  const repo = makeRepo(withDonot);
  try {
    const r = runWorkflow(baseArgs(repo), { 'discovery-donot': { $raise: 'agy-boom' } });
    assert.equal(r.stdoutLines, 1);
    assert.equal(r.result.status, 'error');
    assert.match(r.result.error, /discovery failed: the do-not check returned nothing/);
  } finally {
    rmAll(repo);
  }
});

pyTest('guard: a report agent() that raises after the merge is a lost return: needs-operator with the empty-report action, merged kept', () => {
  const repo = makeRunRepo();
  try {
    const docs = { $effects: [{ write: path.join(intWt(repo), 'docs', 'CHANGELOG.md'), text: '- E1: walking skeleton\n' }], $value: { ok: true } };
    const r = runWorkflow(runArgs(repo, { config: { ...RUN_CONFIG, docsStage: DOCS_STAGE } }), runResponses(repo, { docs, report: { $raise: 'agy-boom' } }));
    assert.equal(r.result.status, 'needs-operator', JSON.stringify(r.result.operatorActions));
    assert.equal(r.result.results[0].merged, true);
    assert.match(r.result.lastGood, /^[0-9a-f]{40}$/);
    assert.ok(r.result.operatorActions.some((o) => o.kind === 'report' && /the report agent returned nothing/.test(o.text || o.reason || JSON.stringify(o))));
  } finally {
    rmAll(repo);
  }
});

pyTest('guard: crash_result normalizes resumeArgs and operatorActions[].resumeWith through PURE_RESUME_JS', () => {
  const repo = makeRunRepo();
  try {
    const ext = {
      ...RUN_CONFIG,
      gates: [...RUN_CONFIG.gates, { name: 'prod', cmd: 'echo prod', kind: 'exit', restricted: true }],
      docsStage: DOCS_STAGE,
    };
    const docs = { $effects: [{ write: path.join(intWt(repo), 'docs', 'CHANGELOG.md'), text: '- E1: walking skeleton\n' }], $value: { ok: true } };
    const r = runWorkflow(runArgs(repo, {
      config: ext,
      deliverables: ['E1', 'E2'],
      authorizeExternal: ['gate:prod', 'E1:T1'],
      notes: { E1: 'keep this out after use' },
      approveRulings: { E1: ['R1:abc'] },
    }), runResponses(repo, { docs, report: { $crash: 'boom' } }));
    assert.equal(r.result.status, 'error', JSON.stringify(r.result.operatorActions));
    const ra = r.result.resumeArgs;
    assert.ok(ra, 'resumeArgs present');
    assert.ok(!('runToken' in ra));
    assert.ok(!('agyRequestedBy' in ra));
    assert.ok(!('approveRulings' in ra));
    assert.deepEqual(ra.deliverables, ['E2']);
    assert.ok(!ra.notes || !('E1' in ra.notes), `consumed E1 note dropped: ${JSON.stringify(ra.notes)}`);
    assert.deepEqual(ra.authorizeExternal, ['gate:prod'], 'merged E1 item dropped while unmerged gate stays');
    const infra = r.result.operatorActions.find((o) => o.kind === 'infra');
    assert.ok(infra && infra.resumeWith);
    assert.deepEqual(infra.resumeWith.deliverables, ['E2']);
    assert.ok(!('approveRulings' in infra.resumeWith));
    assert.ok(!('agyRequestedBy' in infra.resumeWith));
    assert.deepEqual(infra.resumeWith.authorizeExternal, ['gate:prod']);
  } finally {
    rmAll(repo);
  }
});

pyTest('guard: hold_of raising for E2 after E1 merges is an infra result of E2 (twin parity): no extra op, no integ_broken, later deliverables run', () => {
  const repo = makeRunRepo();
  try {
    const ext = { ...RUN_CONFIG, docsStage: DOCS_STAGE };
    const docs = { $effects: [{ write: path.join(intWt(repo), 'docs', 'CHANGELOG.md'), text: '- E1: walking skeleton\n' }], $value: { ok: true } };
    const snippet = [
      '_orig_hold = hold_of',
      'def _wrapped_hold(E):',
      "    if E == 'E2':",
      "        raise RuntimeError('hold boom')",
      '    return _orig_hold(E)',
      "globals()['hold_of'] = _wrapped_hold",
      'async def snip():',
      '    res = await main()',
      "    return {'res': res, 'broken': R.integ_broken, 'begun': list(R.begun)}",
    ].join('\n');
    const r = runWorkflow(runArgs(repo, { config: ext, deliverables: ['E1', 'E2', 'E3'] }), runResponses(repo, { docs }), WORKFLOW, snippet);
    const res = r.snip.res;
    assert.equal(res.results.length, 3, JSON.stringify(res));
    assert.equal(res.results[0].id, 'E1');
    assert.equal(res.results[0].merged, true);
    assert.equal(res.results[1].id, 'E2');
    assert.equal(res.results[1].failKind, 'infra');
    assert.ok(!res.results[1].skipped);
    assert.match(res.results[1].error, /unexpected error: .*hold boom/);
    assert.ok(!res.operatorActions.some((o) => o.kind === 'infra' && o.deliverable === 'E2'), 'no extra infra op for E2');
    assert.ok(!r.snip.broken, 'integ_broken not set');
    assert.ok(!r.snip.begun.includes('E2'));
    assert.equal(res.results[2].id, 'E3');
  } finally {
    rmAll(repo);
  }
});

pyTest('guard: hold_of raising in the dependency branch is an infra result, not "dependency did not finish"', () => {
  const repo = makeRunRepo();
  try {
    const ext = { ...RUN_CONFIG, docsStage: DOCS_STAGE };
    const snippet = [
      '_orig_hold = hold_of',
      'def _wrapped_hold(E):',
      "    if E == 'E2':",
      "        raise RuntimeError('dep hold boom')",
      '    return _orig_hold(E)',
      "globals()['hold_of'] = _wrapped_hold",
      '_orig_rd = run_deliverable',
      'async def _fake_rd(E, idx):',
      "    return {'id': E, 'merged': False, 'ok': False, 'error': 'first failed', 'failKind': 'externo'}",
      "globals()['run_deliverable'] = _fake_rd",
      'async def snip():',
      '    res = await main()',
      "    return {'res': res, 'broken': R.integ_broken}",
    ].join('\n');
    const r = runWorkflow(runArgs(repo, { config: ext, deliverables: ['E1', 'E2'] }), runResponses(repo, {}), WORKFLOW, snippet);
    const res = r.snip.res;
    const e2 = res.results.find((x) => x.id === 'E2');
    assert.ok(e2, JSON.stringify(res));
    assert.equal(e2.failKind, 'infra');
    assert.ok(!e2.skipped);
    assert.match(e2.error, /unexpected error: .*dep hold boom/);
    assert.ok(!/did not finish/.test(e2.error));
    assert.ok(!r.snip.broken);
  } finally {
    rmAll(repo);
  }
});

pyTest('guard: crash_result inside init_run (R.order not yet set) takes the ids from selection.order and the deferred ones', () => {
  const repo = makeRunRepo();
  try {
    const ext = { ...RUN_CONFIG, docsStage: DOCS_STAGE };
    const snippet = [
      'def _boom_init(*a, **k):',
      "    raise RuntimeError('init boom')",
      "globals()['init_run'] = _boom_init",
      'async def snip():',
      '    return await main()',
    ].join('\n');
    const r = runWorkflow(runArgs(repo, { config: ext, deliverables: ['E1', 'E2'], maxDeliverables: 1 }), runResponses(repo, {}), WORKFLOW, snippet);
    const res = r.snip;
    assert.equal(res.status, 'error', JSON.stringify(res));
    assert.match(res.error, /init boom/);
    assert.deepEqual(res.selection.order, ['E1']);
    assert.deepEqual(res.resumeArgs.deliverables, ['E1', 'E2']);
  } finally {
    rmAll(repo);
  }
});

pyTest('guard: blocked_record failing after E1 merges logs and preserves E1 and E2 results', () => {
  const repo = makeRunRepo();
  try {
    const cleanCfg = { gates: [{ name: 'tests', cmd: 'echo "tests 3 pass 3"', kind: 'tests' }], projectContext: 'sample', docsStage: DOCS_STAGE };
    const docs = { $effects: [{ write: path.join(intWt(repo), 'docs', 'CHANGELOG.md'), text: '- E1: walking skeleton\n' }], $value: { ok: true } };
    const e2Spec = dataDoc('Spec E2', { ...SPEC_OBJ, id: 'E2' });
    const snippet = [
      '_orig_rec = record_status',
      'def _wrapped_rec(E, status, refs, extra=None):',
      "    if E == 'E2' and status == R.statuses['blocked']:",
      "        raise RuntimeError('record boom')",
      '    return _orig_rec(E, status, refs, extra)',
      "globals()['record_status'] = _wrapped_rec",
      'async def snip():',
      '    return await main()',
    ].join('\n');
    const r = runWorkflow(runArgs(repo, { config: cleanCfg, deliverables: ['E1', 'E2'], maxFixRounds: 0 }), runResponses(repo, {
      docs,
      'spec-author': [authorWrites(path.join(artDir(repo, 'E1'), 'spec.md'), specText()), authorWrites(path.join(artDir(repo, 'E2'), 'spec.md'), e2Spec)],
      'spec-review': [REVIEW_OK(), REVIEW_OK({ issues: [ISSUE('E2 spec defect')] })],
      'review-log': [logWriter(repo), { $effects: [{ write: path.join(artDir(repo, 'E2'), 'reviews.md'), text: '# Review log E2\n' }], $value: { ok: true } }],
    }), WORKFLOW, snippet);
    const res = r.snip;
    assert.equal(res.status, 'needs-operator', JSON.stringify(res));
    assert.equal(res.results.length, 2);
    assert.equal(res.results[0].id, 'E1');
    assert.equal(res.results[0].merged, true);
    assert.equal(res.results[1].id, 'E2');
    assert.equal(res.results[1].failKind, 'conteudo');
    assert.ok(r.logs.some((l) => l.includes('unhandled failure: record boom')), r.logs.join('|'));
  } finally {
    rmAll(repo);
  }
});

pyTest('guard: exception escaping mid-loop after E1 merges preserves E1 in crash_result and filters E1 items', () => {
  const repo = makeRunRepo();
  try {
    const ext = {
      ...RUN_CONFIG,
      gates: [...RUN_CONFIG.gates, { name: 'prod', cmd: 'echo prod', kind: 'exit', restricted: true }],
      docsStage: DOCS_STAGE,
    };
    const docs = { $effects: [{ write: path.join(intWt(repo), 'docs', 'CHANGELOG.md'), text: '- E1: walking skeleton\n' }], $value: { ok: true } };
    const snippet = [
      '_orig_init = init_run',
      'class _BoomList(list):',
      '    def append(self, x):',
      "        if x == 'E2':",
      "            raise RuntimeError('mid-loop boom')",
      '        return super().append(x)',
      'def _wrapped_init(*a, **k):',
      '    _orig_init(*a, **k)',
      '    R.begun = _BoomList()',
      "globals()['init_run'] = _wrapped_init",
      'async def snip():',
      '    return await main()',
    ].join('\n');
    const r = runWorkflow(runArgs(repo, {
      config: ext,
      deliverables: ['E1', 'E2'],
      authorizeExternal: ['gate:prod', 'E1:T1'],
      notes: { E1: 'keep this out after use' },
      approveRulings: { E1: ['R1:abc'] },
    }), runResponses(repo, { docs }), WORKFLOW, snippet);
    const res = r.snip;
    assert.equal(res.status, 'error', JSON.stringify(res));
    assert.match(res.error, /mid-loop boom/);
    assert.equal(res.results.length, 1);
    assert.equal(res.results[0].id, 'E1');
    assert.equal(res.results[0].merged, true);
    assert.deepEqual(res.selection.order, ['E1', 'E2']);
    assert.deepEqual(res.resumeArgs.deliverables, ['E2']);
    assert.deepEqual(res.resumeArgs.authorizeExternal, ['gate:prod']);
    assert.ok(!res.resumeArgs.notes || !('E1' in res.resumeArgs.notes));
    assert.ok(!('approveRulings' in res.resumeArgs));
    const infra = res.operatorActions.find((o) => o.kind === 'infra');
    assert.ok(infra && infra.resumeWith);
    assert.deepEqual(infra.resumeWith.deliverables, ['E2']);
    assert.deepEqual(infra.resumeWith.authorizeExternal, ['gate:prod']);
  } finally {
    rmAll(repo);
  }
});

pyTest('guard: crash_result includes maxDeliverables-deferred deliverables in resumeArgs and keeps gate items', () => {
  const repo = makeRunRepo();
  try {
    const ext = {
      ...RUN_CONFIG,
      gates: [...RUN_CONFIG.gates, { name: 'prod', cmd: 'echo prod', kind: 'exit', restricted: true }],
      docsStage: DOCS_STAGE,
    };
    const docs = { $effects: [{ write: path.join(intWt(repo), 'docs', 'CHANGELOG.md'), text: '- E1: walking skeleton\n' }], $value: { ok: true } };
    const r = runWorkflow(runArgs(repo, {
      config: ext,
      deliverables: 'all',
      maxDeliverables: 1,
      authorizeExternal: ['gate:prod', 'E1:T1'],
      notes: { E1: 'keep this out after use' },
      approveRulings: { E1: ['R1:abc'] },
    }), runResponses(repo, { docs, report: { $crash: 'boom' } }));
    assert.equal(r.result.status, 'error');
    assert.ok(r.result.selection, 'selection preserved in crash_result');
    assert.deepEqual(r.result.selection.order, ['E1']);
    assert.deepEqual(r.result.resumeArgs.deliverables, ['E2', 'E3']);
    assert.equal(r.result.resumeArgs.targetBranch, 'release/sample');
    assert.deepEqual(r.result.resumeArgs.authorizeExternal, ['gate:prod']);
    const infra = r.result.operatorActions.find((o) => o.kind === 'infra');
    assert.ok(infra && infra.resumeWith);
    assert.deepEqual(infra.resumeWith.deliverables, ['E2', 'E3']);
    assert.equal(infra.resumeWith.targetBranch, 'release/sample');
    assert.deepEqual(infra.resumeWith.authorizeExternal, ['gate:prod']);
  } finally {
    rmAll(repo);
  }
});

pyTest('guard: crash_result with resume_ids == [] drops gate items and sets infra.resumeWith to null', () => {
  const repo = makeRunRepo();
  try {
    const ext = {
      ...RUN_CONFIG,
      gates: [...RUN_CONFIG.gates, { name: 'prod', cmd: 'echo prod', kind: 'exit', restricted: true }],
      docsStage: DOCS_STAGE,
    };
    const docs = { $effects: [{ write: path.join(intWt(repo), 'docs', 'CHANGELOG.md'), text: '- E1: walking skeleton\n' }], $value: { ok: true } };
    const r = runWorkflow(runArgs(repo, {
      config: ext,
      deliverables: ['E1'],
      authorizeExternal: ['gate:prod', 'E1:T1'],
      notes: { E1: 'keep this out after use' },
    }), runResponses(repo, { docs, report: { $crash: 'boom' } }));
    assert.equal(r.result.status, 'error');
    assert.equal(r.result.results[0].merged, true);
    assert.ok(r.result.selection);
    assert.deepEqual(r.result.resumeArgs.authorizeExternal, []);
    const infra = r.result.operatorActions.find((o) => o.kind === 'infra');
    assert.ok(infra);
    assert.equal(infra.resumeWith, null);
  } finally {
    rmAll(repo);
  }
});

pyTest('guard: _main() resets ROOT and all module globals before AGY_REQUEST_RE check', () => {
  const snippet = [
    "ROOT = '/stale'",
    "A = {'stale': True}",
    "MODE = 'dry-run'",
    "_PURE_TEXT = 'stale'",
    "OPS.append({'kind': 'stale'})",
    "RESULTS.append({'id': 'E9'})",
    "R.target = 'stale'",
    "args = {}",
    'async def snip():',
    '    res = await _main()',
    "    return {'res': res, 'ROOT': ROOT, 'A': A, 'MODE': MODE, 'PURE': _PURE_TEXT, 'OPS': list(OPS), 'RESULTS': list(RESULTS), 'R': dict(R.__dict__)}",
  ].join('\n');
  const r = runWorkflow(undefined, {}, WORKFLOW, snippet);
  const s = r.snip;
  assert.equal(s.res.status, 'error');
  assert.ok(s.res.error.includes('agy path needs a direct request'));
  assert.equal(s.ROOT, null);
  assert.deepEqual(s.A, {});
  assert.equal(s.MODE, 'run');
  assert.equal(s.PURE, null);
  assert.deepEqual(s.OPS, []);
  assert.deepEqual(s.RESULTS, []);
  assert.deepEqual(s.R, {});
});

// ---- the cleanup prunes the capture evidence of the deliverable, and parallelOk never goes back in resume args (E63)

const RESTRICTED_GATE = { name: 'prod', cmd: 'echo prod', kind: 'exit', restricted: true };
const pruneRuns = (procs) => captureRuns(procs, 'prune');
// A folder of capture evidence in the git dir of a linked worktree of the repository.
const evidenceDir = (repo, worktree, task) => path.join(repo, '.git', 'worktrees', worktree, 'pt-evidence', task);
// Neither the resume args nor the resumeWith of an operator action bring parallelOk back.
const assertNoParallelOk = (result) => {
  const given = [['resumeArgs', result.resumeArgs], ...(result.operatorActions || []).map((o) => [o.kind, o.resumeWith])].filter(([, a]) => a);
  assert.ok(given.length > 0, JSON.stringify(result));
  for (const [from, a] of given) assert.ok(!('parallelOk' in a), `${from}: ${JSON.stringify(a)}`);
};

pyTest('E63 AC2: a run to the merge prunes the capture evidence of the deliverable in both worktrees, before its worktree goes, and no resume args carry parallelOk', () => {
  const repo = makeRunRepo();
  try {
    const own = evidenceDir(repo, 'E1', 'E1-T9');
    const integration = evidenceDir(repo, '_integracao', 'E1-T9');
    const another = evidenceDir(repo, '_integracao', 'E10-T9');
    const [t1, t2] = runResponses(repo).implementer;
    const plant = [own, integration, another].map((dir) => ({ write: path.join(dir, '0001-line.json'), text: '{}\n' }));
    const implementer = [t1, { ...t2, $effects: [...t2.$effects, ...plant] }];
    const config = { ...RUN_CONFIG, gates: [...RUN_CONFIG.gates, RESTRICTED_GATE] };
    const r = runWorkflow(runArgs(repo, { config, parallelOk: true, maxParallel: 2 }), runResponses(repo, { implementer }));
    const row = r.result.results[0];
    assert.equal(row.merged, true, JSON.stringify(row));
    assert.ok(fs.existsSync(path.join(repo, '.git', 'worktrees', '_integracao', 'gitdir')), 'the folders were planted in the git dir of the integration worktree');
    assert.equal(fs.existsSync(integration), false, 'the evidence of E1 in the integration worktree is pruned');
    assert.equal(fs.existsSync(another), true, 'E10 is another deliverable: the prefix is E1-');
    const removal = r.procs.findIndex((a) => a[0] === 'git' && a.slice(-4, -1).join(' ') === 'worktree remove --force' && /-wt\/E1$/.test(fwd(a.at(-1))));
    assert.ok(removal >= 0, 'the worktree of E1 was removed');
    const wt = r.procs[removal].at(-1);
    const prunes = pruneRuns(r.procs);
    assert.deepEqual(prunes.map((a) => [...a.slice(2, -1), fwd(a.at(-1))]),
      [wt, wt.replace(/E1$/, '_integracao')].map((cwd) => ['prune', '--task-prefix', 'E1-', '--cwd', fwd(cwd)]));
    assert.ok(r.procs.indexOf(prunes[0]) < removal, 'the git dir of the worktree goes with it, so its prune runs first');
    assert.ok(!row.concerns.some((c) => c.includes('capture evidence not pruned')), row.concerns.join('|'));
    assert.ok(r.result.operatorActions.some((o) => o.resumeWith), JSON.stringify(r.result.operatorActions));
    assert.ok(r.result.resumeArgs, JSON.stringify(r.result));
    assertNoParallelOk(r.result);
  } finally {
    rmAll(repo);
  }
});

pyTest('E63 AC2: a prune that exits with an error or raises is a concern of the deliverable, never an error', () => {
  const repo = makeRunRepo();
  try {
    // the first prune (worktree of E1) exits 2; the second one (integration worktree) raises
    const snippet = [
      'import subprocess',
      '_orig = subprocess.run',
      'seen = []',
      'def _failing_prune(argv, *a, **k):',
      "    if 'prune' in argv and str(argv[1]).endswith('/scripts/capture.mjs'):",
      '        seen.append(argv[-1])',
      '        if len(seen) == 1:',
      "            return subprocess.CompletedProcess(argv, 2, b'', b'no')",
      "        raise ValueError('boom')",
      '    return _orig(argv, *a, **k)',
      'async def snip():',
      '    subprocess.run = _failing_prune',
      '    return await main()',
    ].join('\n');
    const r = runWorkflow(runArgs(repo), runResponses(repo), WORKFLOW, snippet);
    const res = r.snip;
    assert.equal(res.status, 'done', JSON.stringify(res));
    const row = res.results[0];
    assert.equal(row.merged, true, JSON.stringify(row));
    assert.deepEqual(row.concerns.filter((c) => c.includes('pruned')), ['capture evidence not pruned (exit 2)', 'capture evidence not pruned (exit none)']);
    assert.ok(!row.concerns.some((c) => c.includes('incomplete cleanup')), row.concerns.join('|'));
    assert.equal(fs.existsSync(path.join(`${repo}-wt`, 'E1')), false, 'the worktree is removed all the same');
  } finally {
    rmAll(repo);
  }
});

pyTest('E63 AC2: a cleanup with no worktree of the deliverable registered prunes only the integration worktree', () => {
  const { repo, sha } = makeInterruptedMerge();
  try {
    const r = runWorkflow(runArgs(repo, { acceptIntegrityAlerts: { E1: sha } }), { gates: GATE_READ, 'review-log': RESUME_LOG, report: reportWriter(repo) });
    assert.equal(r.result.results[0].merged, true, JSON.stringify(r.result));
    assert.equal(r.result.results[0].broken, false, JSON.stringify(r.result.operatorActions));
    const prunes = pruneRuns(r.procs);
    assert.equal(prunes.length, 1, JSON.stringify(prunes));
    assert.deepEqual(prunes[0].slice(2, -1), ['prune', '--task-prefix', 'E1-', '--cwd']);
    assert.match(fwd(prunes[0].at(-1)), /-wt\/_integracao$/);
  } finally {
    rmAll(repo);
  }
});

pyTest('E63 AC3: an early return, with a restricted gate in run mode and in dry-run, gives no resume args with parallelOk', () => {
  const repo = makeRepo();
  try {
    const unit = { name: 'unit', cmd: 'node --version', kind: 'exit' };
    const run = (extra, gates = [unit, RESTRICTED_GATE]) => runWorkflow(baseArgs(repo, { config: { gates }, parallelOk: true, maxParallel: 2, ...extra }));
    // run mode with nothing to deliver: E3 waits for E1 and E2
    const nothing = run({ mode: 'run', deliverables: ['E3'] });
    assert.equal(nothing.result.status, 'partial', JSON.stringify(nothing.result));
    assert.deepEqual(nothing.result.selection.order, []);
    assert.deepEqual(nothing.result.operatorActions.map((o) => o.kind), ['authorize-external']);
    assert.deepEqual(nothing.result.operatorActions[0].resumeWith.authorizeExternal, ['gate:prod']);
    assert.equal(nothing.result.resumeArgs.maxParallel, 2, 'only the release of parallel is dropped');
    assertNoParallelOk(nothing.result);
    const dry = run({ deliverables: ['E1'] });
    assert.equal(dry.result.status, 'done', JSON.stringify(dry.result));
    assert.ok(dry.result.resumeArgs, JSON.stringify(dry.result));
    assertNoParallelOk(dry.result);
    // run mode with every gate restricted: the error result carries the operator action
    const all = run({ mode: 'run', deliverables: ['E1'] }, [RESTRICTED_GATE]);
    assert.equal(all.result.status, 'error', JSON.stringify(all.result));
    assert.match(all.result.error, /^every gate is restricted/);
    assert.deepEqual(all.result.operatorActions.map((o) => o.kind), ['authorize-external']);
    assertNoParallelOk(all.result);
    for (const r of [nothing, dry, all]) assert.deepEqual(r.calls, []);
  } finally {
    rmAll(repo);
  }
});

pyTest('E63 AC3: an unfinished merge outside the selection gives no resume args with parallelOk', () => {
  const { repo } = makeInterruptedE2();
  try {
    const config = { ...RUN_CONFIG, gates: [...RUN_CONFIG.gates, RESTRICTED_GATE] };
    const r = runWorkflow(runArgs(repo, { config, parallelOk: true }), runResponses(repo));
    assert.equal(r.result.status, 'needs-operator', JSON.stringify(r.result));
    assert.deepEqual(r.result.operatorActions.map((o) => o.kind), ['authorize-external', 'unfinished-merge']);
    assert.ok(r.result.operatorActions.every((o) => o.resumeWith));
    assert.deepEqual(r.result.resumeArgs.deliverables, ['E2', 'E1']);
    assertNoParallelOk(r.result);
  } finally {
    rmAll(repo);
  }
});

pyTest('E63 AC3: a crash outside agent() (via $crash) gives no resume args with parallelOk', () => {
  const repo = makeRepo(withDonot);
  try {
    const config = { gates: [{ name: 'unit', cmd: 'node --version', kind: 'exit' }, RESTRICTED_GATE] };
    const r = runWorkflow(baseArgs(repo, { mode: 'run', config, parallelOk: true }), { 'discovery-donot': { $crash: 'boom' } });
    assert.equal(r.result.status, 'error', JSON.stringify(r.result));
    assert.match(r.result.error, /^RuntimeError: boom/);
    assert.deepEqual(r.result.operatorActions.map((o) => o.kind), ['authorize-external', 'infra']);
    assert.ok(r.result.operatorActions.every((o) => o.resumeWith));
    assert.ok(r.result.resumeArgs, JSON.stringify(r.result));
    assertNoParallelOk(r.result);
  } finally {
    rmAll(repo);
  }
});
