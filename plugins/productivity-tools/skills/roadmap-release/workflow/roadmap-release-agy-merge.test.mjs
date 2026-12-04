// roadmap-release-agy.py: merge, post-merge and resume (T7) and the floor of removed tests.
// Shared helpers and the Python driver: fixtures/release-agy-harness.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { loadPure } from './load-pure.mjs';
import {
  SKIP_REASON,
  PY,
  PLUGIN,
  WORKFLOW,
  runWorkflow,
  git,
  lf,
  makeRepo,
  rmAll,
  REVIEW_OK,
  REPORT_PATH,
  reportWriter,
  roles,
  modelsOf,
  subjects,
  plan2Text,
  commitEffects,
  tfCommit,
  IMPL_DONE,
  RUN_CONFIG,
  runArgs,
  GATE_READ,
  makeRunRepo,
  runResponses,
  intWt,
  stateRow,
  isAncestor,
  DOCS_STAGE,
  makeInterruptedMerge,
  RESUME_LOG,
  makeInterruptedE2,
  GREEN_TAP,
  fwd,
  planAnswers,
  TAP_GATE,
  TAP_CONFIG,
  FLOOR_REFUSED,
  makeFloorRepo,
  removingPlan,
  greenT2,
  floorResponses,
  removedRuns,
  flag,
} from './fixtures/release-agy-harness.mjs';

// Defined in each file: node:test reports a test at the file that calls test().
const pyTest = (name, fn) => (PY ? test(name, fn) : test(name, { skip: SKIP_REASON }, fn));

// ======================================================================== T7: merge, post-merge gates, rollback, docs, report and resume

pyTest('T7 merge: a clean merge by git, post-merge gates, docs (flash) with mechanical commits, cleanup and the report (flash) end with status done', () => {
  const repo = makeRunRepo();
  try {
    const docs = { $effects: [{ write: path.join(intWt(repo), 'docs', 'CHANGELOG.md'), text: '- E1: walking skeleton\n' }], $value: { ok: true } };
    const r = runWorkflow(runArgs(repo, { config: { ...RUN_CONFIG, docsStage: DOCS_STAGE } }), runResponses(repo, { docs }));
    assert.equal(r.result.status, 'done', JSON.stringify(r.result.operatorActions));
    const row = r.result.results[0];
    assert.equal(row.merged, true);
    assert.equal(row.broken, false);
    assert.match(row.merge.commit, /^[0-9a-f]{40}$/);
    assert.equal(row.merge.conflicts, 0);
    assert.equal(row.merge.docsOk, true);
    // the merge is a commit of git, never of an agent: first parent the target before it, second the validated branch head
    assert.equal(git(repo, 'log', '-1', '--format=%s', row.merge.commit), 'merge: E1 in release/sample');
    assert.equal(git(repo, 'log', '-1', '--format=%an', row.merge.commit), 'T');
    for (const forbidden of ['merge', 'rollback', 'cleanup', 'merge-fix', 'conflict-review', 'script-runner']) assert.ok(!roles(r.calls).includes(forbidden), forbidden);
    assert.deepEqual(modelsOf(r.calls, 'docs'), ['flash']);
    assert.deepEqual(modelsOf(r.calls, 'report'), ['flash']);
    assert.ok(r.calls.find((c) => c.role === 'docs').prompt.includes(DOCS_STAGE));
    // docs: the project file and the roadmap record (on-branch, out of the in-flight block) are on the target
    const onTarget = subjects(repo, 'main..release/sample');
    assert.ok(onTarget.includes('docs: E1 on release/sample'), onTarget.join('|'));
    assert.match(git(repo, 'show', 'release/sample:docs/CHANGELOG.md'), /E1: walking skeleton/);
    assert.match(stateRow(repo), /^\| E1 \| on-branch \|/);
    assert.doesNotMatch(git(repo, 'show', 'release/sample:docs/plans/roadmap-x/state.md'), /feat\/E1/);
    // the report: written by the agent, committed by the script; the git truth measured by verify-run check
    assert.equal(r.result.reportPath, REPORT_PATH);
    assert.equal(git(repo, 'show', `release/sample:${REPORT_PATH}`), '# Execution report');
    assert.match(r.calls.find((c) => c.role === 'report').prompt, /Write the EXECUTION REPORT to .*_integracao\/docs\/reports\/2026-01-05-E1-run\.md/);
    assert.deepEqual(r.result.truth.mergedIds, ['E1']);
    assert.equal(r.result.truth.lastGoodReachable, true);
    assert.ok(isAncestor(repo, r.result.lastGood, 'release/sample'));
    // cleanup: the worktree and the branch of the deliverable are gone, the integration worktree is clean
    assert.equal(fs.existsSync(path.join(`${repo}-wt`, 'E1')), false);
    assert.equal(spawnSync('git', ['-C', repo, 'rev-parse', '--verify', '--quiet', 'refs/heads/feat/E1']).status, 1);
    assert.equal(git(intWt(repo), 'status', '--porcelain'), '');
  } finally {
    rmAll(repo);
  }
});

pyTest('T7 rollback: a post-merge gate that stays red after the merge-fix (flash, reviewed on pro) restores the target to the commit before the merge and lists the operator action', () => {
  const repo = makeRunRepo();
  try {
    // green in the baseline and on the branch, red only in the integration worktree once src/s2.mjs arrives with the merge
    const config = { ...RUN_CONFIG, gates: [...RUN_CONFIG.gates, { name: 'postmerge', cmd: 'case "$PWD" in *_integracao*) test ! -f src/s2.mjs;; esac', kind: 'exit' }] };
    const r = runWorkflow(runArgs(repo, { config }), runResponses(repo, {
      'merge-fix': { status: 'DONE', summary: 'nothing found to fix', checks: [] },
      'merge-fix-review': REVIEW_OK({ commitsInRange: 0 }),
    }));
    assert.deepEqual(modelsOf(r.calls, 'merge-fix'), ['flash']);
    assert.deepEqual(modelsOf(r.calls, 'merge-fix-review'), ['pro']);
    assert.ok(!roles(r.calls).includes('rollback'), 'the rollback is git, not an agent');
    const row = r.result.results[0];
    assert.equal(row.merged, false);
    assert.equal(row.failKind, 'conteudo');
    assert.match(row.error, /^not merged: post-merge gates failed: /);
    assert.equal(r.result.status, 'needs-operator');
    const act = r.result.operatorActions.find((a) => a.kind === 'defect' && a.deliverable === 'E1');
    assert.ok(act, JSON.stringify(r.result.operatorActions));
    assert.match(act.what, /post-merge gates failed/);
    // the merge commit is gone from the target, which is clean; the blocked record went on top of the restored commit
    assert.ok(!subjects(repo, 'release/sample').some((s) => /^merge: E1 /.test(s)));
    assert.equal(isAncestor(repo, 'feat/E1', 'release/sample'), false);
    assert.equal(git(intWt(repo), 'status', '--porcelain'), '');
    assert.match(stateRow(repo), /blocked/);
    assert.ok(isAncestor(repo, r.result.lastGood, 'release/sample'));
    assert.deepEqual(r.result.truth.mergedIds, []);
  } finally {
    rmAll(repo);
  }
});

pyTest('T7 conflict: the target moved after the last sync: the late sync (flash) resolves the conflict, conflict-review and delta-review run on pro, the branch gates run again and the merge lands', () => {
  const repo = makeRunRepo();
  try {
    const wt = path.join(`${repo}-wt`, 'E1');
    const iw = intWt(repo);
    // T2 leaves the gates green, so the branch is measured once; while it is read, another change lands on the target
    const implementer = [runResponses(repo).implementer[0], { $effects: tfCommit(wt, 'src/s2.mjs', { 'scripts/smoke.mjs': 'process.exit(0);\n', 'src/s2.mjs': 'export default 2;\n' }, 'E1 T2: reload'), $value: IMPL_DONE() }];
    const landing = { $effects: commitEffects(iw, { 'src/s1.mjs': 'export default 9;\n' }, 'E9 T1: other'), $value: GATE_READ };
    const resync = { $effects: [{ write: path.join(wt, 'src', 's1.mjs'), text: 'export default 1;\nexport const nine = 9;\n' }, { git: ['-C', wt, 'add', 'src/s1.mjs'] }, { git: ['-C', wt, 'commit', '-q', '--no-edit'] }], $value: { ok: true } };
    const r = runWorkflow(runArgs(repo), runResponses(repo, { implementer, gates: [GATE_READ, landing, GATE_READ], resync, 'conflict-review': REVIEW_OK({ commitsInRange: 1 }), 'delta-review': REVIEW_OK({ commitsInRange: 0 }) }));
    assert.equal(r.result.status, 'done', JSON.stringify(r.result.operatorActions));
    assert.deepEqual(modelsOf(r.calls, 'resync'), ['flash']);
    assert.deepEqual(modelsOf(r.calls, 'conflict-review'), ['pro']);
    assert.deepEqual(modelsOf(r.calls, 'delta-review'), ['pro']);
    assert.match(r.calls.find((c) => c.role === 'resync').prompt, /conflicts in: src\/s1\.mjs/);
    assert.match(r.calls.find((c) => c.role === 'conflict-review').prompt, /show --cc [0-9a-f]{40}/);
    const rs = roles(r.calls);
    assert.ok(rs.indexOf('delta-review') < rs.lastIndexOf('gates'), 'the branch gates run again after the late sync');
    const row = r.result.results[0];
    assert.equal(row.merged, true);
    assert.equal(git(repo, 'show', 'release/sample:src/s1.mjs'), 'export default 1;\nexport const nine = 9;');
    assert.ok(subjects(repo, 'release/sample').includes('E9 T1: other'));
  } finally {
    rmAll(repo);
  }
});

pyTest('T7 resume: a run interrupted after the Plan goes on with the Tasks, without writing or reviewing the spec and the plan again', () => {
  const repo = makeRunRepo();
  try {
    const first = runWorkflow(runArgs(repo, { parallelOk: true }), runResponses(repo, { implementer: null }));
    assert.equal(first.result.results[0].failKind, 'infra');
    assert.match(first.result.results[0].error, /^task 1: null implementer/);
    const infra = first.result.operatorActions.find((a) => a.kind === 'infra');
    assert.deepEqual(infra.resumeWith.deliverables, ['E1']);
    assert.equal('runToken' in infra.resumeWith, false);
    assert.equal('parallelOk' in infra.resumeWith, false);
    const again = runWorkflow({ ...infra.resumeWith, runToken: 'tok-agy-2', agyRequestedBy: 'owner' }, runResponses(repo));
    const rs = roles(again.calls);
    for (const stage of ['spec-author', 'spec-review', 'plan-author', 'plan-review']) assert.ok(!rs.includes(stage), `${stage} is not redone: ${rs.join(',')}`);
    assert.equal(rs.filter((x) => x === 'implementer').length, 2);
    assert.equal(again.result.results[0].merged, true, JSON.stringify(again.result.results[0]));
    const onTarget = subjects(repo, 'release/sample');
    assert.equal(onTarget.filter((x) => x === 'E1: spec').length, 1, 'one spec commit');
    assert.equal(onTarget.filter((x) => x === 'E1: plan').length, 1, 'one plan commit');
  } finally {
    rmAll(repo);
  }
});

pyTest('T7 resume: an interrupted merge with test-integrity alerts stays broken under acceptIntegrityAlerts with another SHA, and finishes only with the exact SHA', () => {
  const { repo, sha } = makeInterruptedMerge();
  try {
    const resp = { gates: GATE_READ, 'review-log': RESUME_LOG, report: reportWriter(repo) };
    const wrong = runWorkflow(runArgs(repo, { acceptIntegrityAlerts: { E1: sha.slice(0, 12) } }), { ...resp, report: { report: '# Execution report' } });
    const row = wrong.result.results[0];
    assert.equal(row.merged, true, JSON.stringify(wrong.result));
    assert.equal(row.broken, true);
    assert.ok(!roles(wrong.calls).includes('spec-author'), 'a finish-merge redoes no stage of the deliverable');
    const act = wrong.result.operatorActions.find((a) => a.kind === 'merge-rejected');
    assert.ok(act.what.includes(`the merge ${sha} weakened the tests: 1 assertions removed without replacement`), act.what);
    assert.ok(act.doNow.includes(`acceptIntegrityAlerts:{"E1":"${sha}"}`), act.doNow);
    assert.equal(wrong.result.reportPath, null, 'a broken integration writes no report file');
    assert.doesNotMatch(stateRow(repo), /on-branch/);
    const ok = runWorkflow(runArgs(repo, { acceptIntegrityAlerts: { E1: sha } }), resp);
    assert.equal(ok.result.results.length, 1, JSON.stringify(ok.result));
    const row2 = ok.result.results[0];
    assert.equal(row2.broken, false, JSON.stringify(ok.result.operatorActions));
    assert.equal(row2.merged, true);
    assert.ok(row2.concerns.some((c) => c.includes(`the operator accepted (acceptIntegrityAlerts) the test integrity alerts of the merge ${sha}`)), row2.concerns.join('|'));
    assert.match(stateRow(repo), /^\| E1 \| on-branch \|/);
  } finally {
    rmAll(repo);
  }
});

pyTest('C1: a run stops at selection when an interrupted merge is outside it (unfinished-merge), before any baseline, merge or agent', () => {
  const { repo, sha } = makeInterruptedE2();
  try {
    const r = runWorkflow(runArgs(repo, { deliverables: ['E1'], approveRulings: { E1: ['k'] } }), runResponses(repo));
    assert.equal(r.result.status, 'needs-operator', JSON.stringify(r.result));
    assert.deepEqual(r.calls, [], 'no agent at all: no baseline reader, no implementer, no merge');
    const acts = r.result.operatorActions.filter((a) => a.kind === 'unfinished-merge');
    assert.equal(acts.length, 1, JSON.stringify(r.result.operatorActions));
    const o = acts[0];
    assert.equal(o.deliverable, 'E2');
    assert.equal(o.what, 'the merge of E2 is on release/sample without a post-merge status and is outside this selection, so later merges would be measured on an unvalidated target');
    assert.equal(o.doNow, 'Run again with E2 in deliverables so it is validated first (if a "do not" veto holds it, decide on overrideDonot), or revert the merge. That validation replaces the panel row with the post-merge status, so an open blocker note or per-piece status on that row is lost. If the merge was already validated, keep the row instead: write its Status cell as "code: on-branch; <the existing segments>", which the workflow reads as finished, then run again');
    assert.deepEqual(o.resumeWith.deliverables, ['E2', 'E1'], 'the interrupted one goes before the request');
    assert.equal('approveRulings' in o.resumeWith, false);
    assert.deepEqual(r.result.resumeArgs, o.resumeWith);
    assert.deepEqual(r.result.results, []);
    assert.equal(git(repo, 'rev-parse', 'release/sample'), sha, 'the target did not move: no merge');
    assert.ok(!fs.existsSync(`${repo}-wt`) || fs.readdirSync(`${repo}-wt`).length === 0, 'no worktree was made: no baseline');
    const dry = runWorkflow(runArgs(repo, { deliverables: ['E1'], mode: 'dry-run' }));
    assert.equal(dry.result.status, 'done', 'dry-run only notes the interrupted merge');
    assert.ok(dry.result.selection.notes.some((n) => /E2/.test(n) && /interrupted/.test(n)));
    assert.deepEqual(dry.result.operatorActions, []);
  } finally {
    rmAll(repo);
  }
});

test('T7 static: merge, rollback, docs, cleanup and the truth check are git and subprocesses; the judgement stages keep their Gemini model', () => {
  const src = lf(fs.readFileSync(WORKFLOW, 'utf8'));
  for (const fn of ['mergeParentsOk', 'mergeFloor', 'refreshBaseline', 'needsDeltaReview', 'postMergeFixArgs', 'integrityAckMatches', 'reportPathFor']) {
    assert.ok(src.includes(fn + '('), `${fn} is evaluated from the .js`);
    assert.ok(!new RegExp(`def ${fn}\\b`, 'i').test(src), `${fn} is not reimplemented`);
  }
  assert.match(src, /'merge', '--no-ff'/);
  assert.match(src, /'reset', '--hard'/);
  assert.match(src, /'check', _enc_arg\(/);
  assert.match(src, /'procs', _enc_arg\(/);
  assert.doesNotMatch(src, /readyToMerge/, 'the merge is no longer left to a later task');
});

// ---- the floor of removed tests (E64): a real node:test gate over tests/, removedTests in the plan, test-extract removed run for real
// Without env -u the nested node --test inherits NODE_TEST_CONTEXT and runs no file at all.
const SHA_REFUSED = 'test-extract refused: o sha256 de --output nao e o de --sha';

pyTest('E64 AC1 floor declared: a test removed and declared in removedTests passes the branch gates and the merge with the floor discounted', () => {
  const repo = makeFloorRepo();
  try {
    const snippet = [
      '_floor = Deliverable.removed_floor',
      'seen = []',
      'def _watched(self, g, tag, k):',
      "    gate = next(x for x in g['m']['gates'] if x['name'] == 'tests')",
      "    with open(gate['outPath'], 'rb') as f:",
      '        digest = hashlib.sha256(f.read()).hexdigest()',
      '    res = _floor(self, g, tag, k)',
      "    seen.append({'gate': gate, 'digest': digest, 'res': res})",
      '    return res',
      'async def snip():',
      '    Deliverable.removed_floor = _watched',
      '    result = await main()',
      "    return {'result': result, 'seen': seen, 'removedN': R.deliv['E1'].out.get('removedN')}",
    ].join('\n');
    const r = runWorkflow(runArgs(repo, { config: TAP_CONFIG }), floorResponses(repo, removingPlan()), WORKFLOW, snippet);
    const { result, seen, removedN } = r.snip;
    const row = result.results[0];
    assert.equal(row.merged, true, JSON.stringify(row));
    assert.ok(!roles(r.calls).some((x) => x === 'gates-fix' || x === 'merge-fix'), roles(r.calls).join('|'));
    assert.equal(seen.length, 1, JSON.stringify(seen));
    const [{ gate, digest, res }] = seen;
    assert.equal(digest, gate.outSha, 'the bytes of outPath at the moment of the call');
    assert.deepEqual([res.ok, res.n], [true, { tests: 1 }], JSON.stringify(res));
    assert.deepEqual(removedN, { tests: 1 });
    assert.deepEqual(row.concerns.filter((c) => c.includes('removed tests: ')),
      [`removed tests: only the total fell: tests: baseline ${gate.total + 1}, branch ${gate.total}, verified 1`]);
    assert.ok(!row.concerns.some((c) => c.includes('removedTests declared, not needed')), row.concerns.join('|'));
    const runs = removedRuns(r.procs);
    assert.equal(runs.length, 1, JSON.stringify(runs));
    assert.match(flag(runs[0], '--nonce'), /^[0-9a-f]{8}:E1:removed:tests:1$/);
    assert.deepEqual(['--output', '--sha', '--gate'].map((f) => flag(runs[0], f)), [gate.outPath, gate.outSha, 'tests']);
    assert.ok(runs[0].includes('--single-tests-gate'), runs[0].join(' '));
  } finally {
    rmAll(repo);
  }
});

pyTest('E64 AC1 floor undeclared: the same removal without removedTests stops at the branch gates, with no gates-fix and no extractor call', () => {
  const repo = makeFloorRepo();
  try {
    const r = runWorkflow(runArgs(repo, { config: TAP_CONFIG }), floorResponses(repo, plan2Text()));
    const row = r.result.results[0];
    assert.equal(row.merged, false, JSON.stringify(row));
    assert.equal(row.failKind, 'conteudo', JSON.stringify(row));
    const m = /^only the total fell: tests: baseline (\d+), branch (\d+), verified 0 \(none\)\. Declare them in removedTests and resume, or restore them$/.exec(row.error);
    assert.ok(m, row.error);
    assert.equal(Number(m[2]), Number(m[1]) - 1, row.error);
    assert.ok(!roles(r.calls).includes('gates-fix'), roles(r.calls).join('|'));
    assert.deepEqual(removedRuns(r.procs), []);
    assert.ok(!isAncestor(repo, 'feat/E1', 'release/sample'));
  } finally {
    rmAll(repo);
  }
});

pyTest('E64 C1 tampered output: a saved gate output changed after the measure is refused by test-extract removed, and nothing is merged', () => {
  const repo = makeFloorRepo();
  try {
    // a later exit gate appends one byte to every saved output; on the baseline the folder does not exist
    const tamper = { name: 'tamper', cmd: `for f in "${fwd(repo)}-wt/_tmp/E1-gates/"*.out; do if [ -f "$f" ]; then printf x >> "$f"; fi; done; true`, kind: 'exit' };
    const r = runWorkflow(runArgs(repo, { config: { ...TAP_CONFIG, gates: [TAP_GATE, tamper] } }), floorResponses(repo, removingPlan()));
    const row = r.result.results[0];
    assert.equal(row.merged, false, JSON.stringify(row));
    assert.equal(row.failKind, 'conteudo', JSON.stringify(row));
    assert.match(row.error, /^only the total fell: tests: baseline \d+, branch \d+, verified 0 \(/);
    assert.ok(row.error.endsWith(`verified 0 (${SHA_REFUSED})${FLOOR_REFUSED}`), row.error);
    assert.equal(removedRuns(r.procs).length, 1, JSON.stringify(removedRuns(r.procs)));
    assert.ok(!roles(r.calls).includes('gates-fix'), roles(r.calls).join('|'));
    assert.ok(!isAncestor(repo, 'feat/E1', 'release/sample'));
  } finally {
    rmAll(repo);
  }
});

pyTest('E64 AC2 refusal: removed_floor counts 0 for a saved output with another sha256 and for a gate with no output file, which runs no extractor', () => {
  const repo = makeRepo();
  try {
    const cwd = fwd(repo);
    fs.writeFileSync(path.join(repo, 'tests.out'), GREEN_TAP);
    const gate = { name: 'tests', ran: true, exit: 0, total: 3, skipped: 0, failedNames: [], outPath: `${cwd}/tests.out`, outSha: createHash('sha256').update('another output').digest('hex') };
    const { outPath, outSha, ...bare } = gate;
    const snippet = [
      `ROOT = ${JSON.stringify(fwd(PLUGIN))}`,
      '_load_bridge(ROOT)',
      "R.root, R.run_tag = ROOT, 'deadbeef'",
      "R.gates = [{'name': 'tests', 'kind': 'tests', 'cmd': 'x'}]",
      'D = Deliverable.__new__(Deliverable)',
      `D.E, D.wt, D.sync_at = 'E1', ${JSON.stringify(cwd)}, ${JSON.stringify(git(repo, 'rev-parse', 'HEAD'))}`,
      "D.spec_abs, D.plan_abs = D.wt + '/spec.md', D.wt + '/plan.md'",
      "D.my_base = {'tests': {'total': 4, 'skipped': 0, 'failedNames': [], 'exit': 0}}",
      "D.spec_data, D.plan_removed = {}, [{'file': 'tests/x.test.mjs', 'name': 'retired', 'why': 'retired on purpose', 'gate': 'tests'}]",
      'async def snip():',
      `    gates = json.loads(${JSON.stringify(JSON.stringify([gate, bare]))})`,
      "    return [D.removed_floor({'m': {'gates': [x], 'changedFiles': []}, 'failures': ['tests']}, '', 0) for x in gates]",
    ].join('\n');
    const r = runWorkflow(undefined, {}, WORKFLOW, snippet);
    const refused = (why) => ({ ok: false, msg: `only the total fell: tests: baseline 4, branch 3, verified 0 (${why})${FLOOR_REFUSED}` });
    assert.deepEqual(r.snip, [refused(SHA_REFUSED), refused('no output file')]);
    const runs = removedRuns(r.procs);
    assert.equal(runs.length, 1, JSON.stringify(runs));
    assert.deepEqual(['--nonce', '--output', '--sha'].map((f) => flag(runs[0], f)), ['deadbeef:E1:removed:tests:1', outPath, outSha]);
  } finally {
    rmAll(repo);
  }
});

pyTest('E64 AC2 wrong line: removed_floor counts 0 for a signed line of another gate, output or base, or whose verified is not an integer', () => {
  const repo = makeRepo();
  try {
    const { canon, fnv1a } = loadPure();
    const cwd = fwd(repo);
    const base = git(repo, 'rev-parse', 'HEAD');
    const outSha = createHash('sha256').update(GREEN_TAP).digest('hex');
    const gate = { name: 'tests', ran: true, exit: 0, total: 3, skipped: 0, failedNames: [], outPath: `${cwd}/tests.out`, outSha };
    const head = { tool: 'test-extract', command: 'removed', nonce: 'deadbeef:E1:removed:tests:1', gate: 'tests', base, outputSha: outSha, verified: 1, unverified: [], unverifiedCut: 0 };
    const signed = (over) => {
      const rest = { ...head, ...over };
      return JSON.stringify({ ...rest, digest: fnv1a(JSON.stringify(canon(rest))) });
    };
    // the first line is the one of this gate: it shows that the signature and the nonce of the others pass
    const lines = [{}, { gate: 'other' }, { outputSha: createHash('sha256').update('another output').digest('hex') }, { base: '0'.repeat(40) }, { verified: '1' }].map(signed);
    const snippet = [
      `ROOT = ${JSON.stringify(fwd(PLUGIN))}`,
      '_load_bridge(ROOT)',
      "R.root, R.run_tag = ROOT, 'deadbeef'",
      "R.gates = [{'name': 'tests', 'kind': 'tests', 'cmd': 'x'}]",
      'D = Deliverable.__new__(Deliverable)',
      `D.E, D.wt, D.sync_at = 'E1', ${JSON.stringify(cwd)}, ${JSON.stringify(base)}`,
      "D.spec_abs, D.plan_abs = D.wt + '/spec.md', D.wt + '/plan.md'",
      "D.my_base = {'tests': {'total': 4, 'skipped': 0, 'failedNames': [], 'exit': 0}}",
      "D.spec_data, D.plan_removed = {}, [{'file': 'tests/x.test.mjs', 'name': 'retired', 'why': 'retired on purpose', 'gate': 'tests'}]",
      `LINES = json.loads(${JSON.stringify(JSON.stringify(lines))})`,
      '_real_cli = run_cli',
      'def run_cli(argv, *a, **kw):', // only the extractor is simulated: the pure block still runs in node
      "    if len(argv) > 2 and argv[2] == 'removed':",
      "        return {'exit': 0, 'stdout': LINES.pop(0), 'stderr': ''}",
      '    return _real_cli(argv, *a, **kw)',
      'async def snip():',
      `    gate = json.loads(${JSON.stringify(JSON.stringify(gate))})`,
      "    results = [D.removed_floor({'m': {'gates': [gate], 'changedFiles': []}, 'failures': ['tests']}, '', 0) for _ in range(len(LINES))]",
      "    return {'results': results, 'left': len(LINES)}",
    ].join('\n');
    const r = runWorkflow(undefined, {}, WORKFLOW, snippet);
    const [own, ...others] = r.snip.results;
    assert.deepEqual(own, { ok: true, n: { tests: 1 }, msg: 'only the total fell: tests: baseline 4, branch 3, verified 1' });
    const refused = { ok: false, msg: `only the total fell: tests: baseline 4, branch 3, verified 0 (wrong line)${FLOOR_REFUSED}` };
    assert.deepEqual(others, [refused, refused, refused, refused]);
  } finally {
    rmAll(repo);
  }
});

pyTest('E64 C2 flash read: a lower total read by the flash reader goes to gates-fix and runs no extractor', () => {
  const repo = makeRunRepo();
  try {
    const wt = path.join(`${repo}-wt`, 'E1');
    const config = { ...RUN_CONFIG, gates: [RUN_CONFIG.gates[1]] }; // only the tests gate, of an unknown format
    const r = runWorkflow(runArgs(repo, { config }), runResponses(repo, {
      ...planAnswers(repo, removingPlan()),
      gates: [{ ...GATE_READ }, { ...GATE_READ, total: 2 }, { ...GATE_READ }], // baseline, branch, after the fix
      'gates-fix': { $effects: commitEffects(wt, { 'src/fix.mjs': 'export default 0;\n' }, 'E1 gates-fix: x'), $value: IMPL_DONE() },
      'gates-fix-review': REVIEW_OK({ commitsInRange: 1 }),
    }));
    const row = r.result.results[0];
    assert.equal(row.merged, true, JSON.stringify(row));
    assert.equal(roles(r.calls).filter((x) => x === 'gates-fix').length, 1, roles(r.calls).join('|'));
    assert.deepEqual(removedRuns(r.procs), []);
  } finally {
    rmAll(repo);
  }
});

pyTest('E64 C3 declared: removedTests declared with green gates is a concern and runs no extractor', () => {
  const repo = makeRunRepo();
  try {
    const implementer = [runResponses(repo).implementer[0], greenT2(path.join(`${repo}-wt`, 'E1'))];
    const r = runWorkflow(runArgs(repo), runResponses(repo, { ...planAnswers(repo, removingPlan()), implementer }));
    const row = r.result.results[0];
    assert.equal(row.merged, true, JSON.stringify(row));
    assert.deepEqual(row.concerns.filter((c) => c.includes('removed')), ['removedTests declared, not needed']);
    assert.ok(!roles(r.calls).includes('gates-fix'), roles(r.calls).join('|'));
    assert.deepEqual(removedRuns(r.procs), []);
  } finally {
    rmAll(repo);
  }
});
