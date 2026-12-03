// roadmap-release-agy.py: plan-only and the review loop (T5).
// Shared helpers and the Python driver: fixtures/release-agy-harness.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  SKIP_REASON,
  PY,
  PLUGIN,
  WORKFLOW,
  runWorkflow,
  git,
  makeRepo,
  rmAll,
  artDir,
  gitBlob,
  specText,
  planText,
  REVIEW_OK,
  ISSUE,
  REPORT_PATH,
  planOnlyArgs,
  roles,
  modelsOf,
  subjects,
  okResponses,
} from './fixtures/release-agy-harness.mjs';

// Defined in each file: node:test reports a test at the file that calls test().
const pyTest = (name, fn) => (PY ? test(name, fn) : test(name, { skip: SKIP_REASON }, fn));

// ======================================================================== T5: plan-only and the review loop

pyTest('T5 review log: an agent that answers but writes no file leaves a concern, not a silent loss', () => {
  const repo = makeRepo();
  try {
    const r = runWorkflow(planOnlyArgs(repo), okResponses(repo, { 'review-log': { ok: true } }));
    const row = r.result.results[0];
    assert.ok(row.concerns.some((c) => /^review log.* not written: docs\/plans\/x-E1\/reviews\.md was not created$/.test(c)), row.concerns.join('|'));
    assert.ok(!subjects(repo, 'feat/E1').some((s) => /^E1: review log/.test(s)));
    const ok = makeRepo();
    try {
      const w = runWorkflow(planOnlyArgs(ok), okResponses(ok));
      assert.ok(!w.result.results[0].concerns.some((c) => /^review log/.test(c)), w.result.results[0].concerns.join('|'));
    } finally {
      rmAll(ok);
    }
  } finally {
    rmAll(repo);
  }
});

pyTest('T5 plan-only: roles and models in order, spec and plan committed by git, tools and the record by subprocess', () => {
  const repo = makeRepo();
  try {
    const r = runWorkflow(planOnlyArgs(repo), okResponses(repo));
    assert.equal(r.result.error, undefined, JSON.stringify(r.result.operatorActions));
    assert.equal(r.result.status, 'done', JSON.stringify(r.result));
    assert.equal(r.result.mode, 'plan-only');
    assert.deepEqual(roles(r.calls), ['spec-author', 'spec-review', 'plan-author', 'plan-review', 'review-log', 'report']);
    assert.deepEqual(r.calls.map((c) => c.model), ['pro', 'pro', 'pro', 'pro', 'flash', 'flash']);
    assert.ok(r.calls.every((c) => c.type_name === 'self'));
    for (const forbidden of ['script-runner', 'setup', 'sanitize', 'rollback', 'cleanup', 'test-integrity', 'spec-load', 'plan-load', 'preflight', 'spec-commit', 'plan-commit']) {
      assert.ok(!roles(r.calls).includes(forbidden), `${forbidden} is a subprocess, not an agent`);
    }
    assert.match(r.calls[0].prompt, /mode: unattended/);
    assert.match(r.calls[0].prompt, /card: E1/);
    assert.match(r.calls[2].prompt, /planTool: .*plan-tool\.mjs/);
    // the reviewers get the schemas of the .js
    assert.ok(r.calls[1].schema.required.includes('commitsInRange'));
    assert.ok(r.calls[3].schema.required.includes('measuredPlanBlob'));
    // every agent() call carries a schema (the agy runtime requires it): authors too
    assert.ok(r.calls.every((c) => c.schema && typeof c.schema === 'object'), JSON.stringify(r.calls.map((c) => [c.role, c.schema && c.schema.type])));
    assert.ok(r.calls[0].schema.required.includes('specPath'));
    assert.equal(r.calls[2].schema.type, 'string');
    assert.equal(r.calls[4].schema.type, 'string');
    // spec.md and plan.md are commits of git (author of the repo config), never of an agent
    const onBranch = subjects(repo, 'feat/E1');
    assert.ok(onBranch.includes('E1: spec'), onBranch.join('|'));
    assert.ok(onBranch.includes('E1: plan'), onBranch.join('|'));
    assert.ok(onBranch.some((s) => /^E1: review log/.test(s)), onBranch.join('|'));
    assert.equal(git(repo, 'log', '-1', '--format=%an', '--grep', '^E1: spec$', 'feat/E1'), 'T');
    assert.match(git(repo, 'log', '-1', '--format=%B', '--grep', '^E1: plan$', 'feat/E1'), /Co-Authored-By: /);
    assert.equal(git(repo, 'status', '--porcelain'), '');
    assert.equal(git(path.join(`${repo}-wt`, 'E1'), 'status', '--porcelain'), '');
    // the roadmap record went to the target through roadmap.mjs
    const onTarget = git(repo, 'log', '--format=%s', 'main..release/sample');
    assert.match(onTarget, /docs\(roadmap\): E1 at plan/);
    const row1 = git(repo, 'show', 'release/sample:docs/plans/roadmap-x/state.md').split('\n').find((l) => /^\| E1 \|/.test(l));
    assert.match(row1, /^\| E1 \| plan \| .*docs\/plans\/x-E1\/spec\.md.*docs\/plans\/x-E1\/plan\.md/);
    const row = r.result.results[0];
    assert.equal(row.id, 'E1');
    assert.equal(row.planOnly, true);
    assert.equal(row.merged, false);
    assert.equal(row.spec, 'docs/plans/x-E1/spec.md');
    assert.equal(row.plan, 'docs/plans/x-E1/plan.md');
    assert.equal(row.tasks, 0, 'task results exist only in run mode');
    assert.equal(r.result.report, '# Execution report');
    assert.match(r.result.lastGood, /^[0-9a-f]{40}$/);
    assert.equal(r.result.reportPath, REPORT_PATH);
    assert.ok(subjects(repo, 'main..release/sample').some((s) => /^docs: execution report E1$/.test(s)), 'the report is a mechanical commit on the target');
    assert.equal(r.result.truth, null, 'plan-only measures no git truth');
  } finally {
    rmAll(repo);
  }
});

pyTest('T5 plan-only: an integration worktree and a branch per deliverable are made by git -C, without a baseline', () => {
  const repo = makeRepo();
  try {
    runWorkflow(planOnlyArgs(repo), okResponses(repo));
    const wts = git(repo, 'worktree', 'list', '--porcelain').replace(/\\/g, '/');
    assert.match(wts, /\/_integracao\n/);
    assert.match(wts, /branch refs\/heads\/release\/sample/);
    assert.match(wts, /branch refs\/heads\/feat\/E1/);
    assert.equal(git(repo, 'config', 'rerere.enabled'), 'true');
    assert.equal(git(repo, 'rev-parse', '--abbrev-ref', 'HEAD'), 'main', 'the checkout of the person is untouched');
  } finally {
    rmAll(repo);
  }
});

pyTest('T5 plan-only: a spec review finding is fixed by spec-fix on pro and the re-review runs on pro', () => {
  const repo = makeRepo();
  try {
    const fixedSpec = specText('Spec E1 (fixed)');
    const r = runWorkflow(planOnlyArgs(repo), okResponses(repo, {
      'spec-review': [REVIEW_OK({ issues: [ISSUE('the title is wrong')] }), REVIEW_OK()],
      'spec-fix': { $effects: [{ write: path.join(artDir(repo, 'E1'), 'spec.md'), text: fixedSpec }], $value: { specPath: 'x', decisions: [], humanInputs: [] } },
    }));
    assert.equal(r.result.status, 'done', r.result.error);
    assert.deepEqual(roles(r.calls).slice(0, 4), ['spec-author', 'spec-review', 'spec-fix', 'spec-review']);
    assert.deepEqual(modelsOf(r.calls, 'spec-fix'), ['pro']);
    assert.deepEqual(modelsOf(r.calls, 'spec-review'), ['pro', 'pro']);
    assert.ok(subjects(repo, 'feat/E1').includes('E1: spec fix 1'), 'the fix is committed by git');
    assert.match(r.calls[2].prompt, /\[critical\/defeito\] x\.md the title is wrong/);
  } finally {
    rmAll(repo);
  }
});

pyTest('T5 plan-only: the plan fixer starts on flash and a repeated finding escalates it to pro with one bonus round, then ends with a controlled failure (C4)', () => {
  const repo = makeRepo();
  try {
    const pT = planText();
    const issue = ISSUE('the same plan defect');
    const r = runWorkflow(planOnlyArgs(repo), okResponses(repo, { 'plan-review': REVIEW_OK({ issues: [issue], measuredPlanBlob: gitBlob(pT) }), 'plan-fix': { ok: true } }));
    assert.deepEqual(modelsOf(r.calls, 'plan-fix'), ['flash', 'pro']);
    assert.deepEqual(modelsOf(r.calls, 'plan-review'), ['pro', 'pro', 'pro']);
    assert.equal(r.result.status, 'needs-operator');
    const row = r.result.results[0];
    assert.equal(row.failKind, 'conteudo');
    assert.match(row.error, /^plan: the same finding reappeared after a fix at pro and there is no higher tier/);
    assert.equal(row.branch, 'feat/E1');
    const defect = r.result.operatorActions.find((a) => a.kind === 'defect');
    assert.ok(defect && defect.deliverable === 'E1');
    assert.deepEqual(defect.resumeWith.notes, { E1: '<owner instruction>' });
    assert.ok(roles(r.calls).includes('review-log'), 'the failure is logged');
  } finally {
    rmAll(repo);
  }
});

pyTest('T5 plan-only: a review that returns nothing twice is an infra failure and every reviewer is guarded read-only', () => {
  const repo = makeRepo();
  try {
    const nul = runWorkflow(planOnlyArgs(repo), okResponses(repo, { 'spec-review': null }));
    assert.equal(nul.result.results[0].failKind, 'infra');
    assert.match(nul.result.results[0].error, /^spec: null review/);
    assert.deepEqual(modelsOf(nul.calls, 'spec-review'), ['pro', 'pro'], 'the round 1b retry');
  } finally {
    rmAll(repo);
  }
  for (const role of ['spec-review', 'plan-review']) {
    const repo2 = makeRepo();
    try {
      const pT = planText();
      const r = runWorkflow(planOnlyArgs(repo2), okResponses(repo2, {
        [role]: { $effects: [{ write: path.join(`${repo2}-wt`, 'E1', 'stray.txt'), text: 'x' }], $value: REVIEW_OK({ measuredPlanBlob: gitBlob(pT) }) },
      }));
      const row = r.result.results[0];
      assert.equal(row.failKind, 'infra', role);
      assert.match(row.error, new RegExp(`the ${role} changed the repository .*reviewers are read-only`), role);
    } finally {
      rmAll(repo2);
    }
  }
});

pyTest('T5 plan-only: a review whose agent() raises is a lost return: round 1b, then infra, with the error in the log', () => {
  const repo = makeRepo();
  try {
    const r = runWorkflow(planOnlyArgs(repo), okResponses(repo, { 'spec-review': { $raise: 'agy-boom ' + 'y'.repeat(400) } }));
    assert.equal(r.result.results[0].failKind, 'infra');
    assert.match(r.result.results[0].error, /^spec: null review/);
    assert.deepEqual(modelsOf(r.calls, 'spec-review'), ['pro', 'pro'], 'the round 1b retry');
    const lg = r.logs.filter((l) => /^agent spec-review failed: RuntimeError: agy-boom/.test(l));
    assert.equal(lg.length, 2, r.logs.join(' | '));
    assert.ok(lg[0].length <= 'agent spec-review failed: RuntimeError: '.length + 300);
  } finally {
    rmAll(repo);
  }
});

pyTest('T5 plan-only: a review whose agent() returns a string where an object is expected is a lost return, not an AttributeError', () => {
  const repo = makeRepo();
  try {
    const r = runWorkflow(planOnlyArgs(repo), okResponses(repo, { 'spec-review': 'done' }));
    assert.equal(r.result.results[0].failKind, 'infra');
    assert.match(r.result.results[0].error, /^spec: null review/);
    assert.deepEqual(modelsOf(r.calls, 'spec-review'), ['pro', 'pro'], 'the round 1b retry');
    const lg = r.logs.filter((l) => l === "agent spec-review returned str where an object was expected: 'done'");
    assert.equal(lg.length, 2, r.logs.join(' | '));
  } finally {
    rmAll(repo);
  }
});

pyTest('T5 plan-only: a preflight with a dirty integration worktree asks the operator and runs no agent', () => {
  const repo = makeRepo();
  try {
    git(repo, 'branch', 'release/sample', 'main');
    git(repo, 'worktree', 'add', `${repo}-wt/_integracao`, 'release/sample');
    fs.writeFileSync(path.join(`${repo}-wt`, '_integracao', 'stray.txt'), 'x');
    const r = runWorkflow(planOnlyArgs(repo), okResponses(repo));
    assert.equal(r.result.status, 'needs-operator');
    assert.deepEqual(r.calls, []);
    assert.equal(r.result.operatorActions[0].kind, 'preflight:dirty');
    assert.match(r.result.operatorActions[0].what, /stray\.txt/);
  } finally {
    rmAll(repo);
  }
});

pyTest('T5 plan-only: a second run reuses spec and plan as they are and skips their reviews (run record)', () => {
  const repo = makeRepo();
  try {
    const first = runWorkflow(planOnlyArgs(repo), okResponses(repo));
    assert.equal(first.result.status, 'done', first.result.error);
    const again = runWorkflow(planOnlyArgs(repo), okResponses(repo));
    assert.equal(again.result.error, undefined);
    assert.ok(!roles(again.calls).includes('spec-author'), roles(again.calls).join(','));
    assert.ok(!roles(again.calls).includes('plan-author'));
    assert.ok(!roles(again.calls).includes('spec-review'));
    assert.ok(!roles(again.calls).includes('plan-review'));
    assert.equal(again.result.results[0].planOnly, true);
  } finally {
    rmAll(repo);
  }
});

// ---- run_review_loop on its own (a snippet over the module: the ladder nextAgyTier, the bonus round, C4)

const LOOP_SNIPPET = (body) => `
ROOT = ${JSON.stringify(PLUGIN.replace(/\\/g, '/'))}
_load_bridge(ROOT)
ISS = {'severity': 'critical', 'category': 'defeito', 'description': 'same finding', 'file': 'a.md'}
def make_env():
    return {'maxFix': 2, 'blqIds': [], 'reviews': [], 'concerns': [], 'acceptRisks': lambda stage, iss: None}
async def snip():
${body.trim().split('\n').map((l) => '    ' + l).join('\n')}
`;
const loopRun = (body) => runWorkflow(undefined, {}, WORKFLOW, LOOP_SNIPPET(body)).snip;

pyTest('T5 loop: a repeated finding walks flash_lite -> flash -> pro with one bonus round and ends with ok False at pro (C4)', () => {
  const s = loopRun(`
fixes, reviews = [], []
async def review(rnd, prev, reviewer, extra):
    reviews.append([rnd, reviewer, extra and extra['head']])
    return {'issues': [dict(ISS)], 'headSha': 'h', 'clean': True, 'commitsInRange': 1}
async def fix(iss, k, tier):
    fixes.append([k, tier])
    return {'status': 'DONE'}
env = make_env()
res = await run_review_loop(env, 'plan', review, fix, lambda r: r['issues'], {'tier': 'flash_lite'})
return {'res': res, 'fixes': fixes, 'reviews': reviews, 'envReviews': env['reviews']}
`);
  assert.deepEqual(s.fixes, [[1, 'flash_lite'], [2, 'flash'], [3, 'pro']]);
  assert.deepEqual(s.reviews.map((x) => x[0]), [1, 2, 3, 4]);
  assert.ok(s.reviews.every((x) => x[1] === 'pro'), 'every review on pro');
  assert.equal(s.res.ok, false);
  assert.equal(s.res.kind, 'conteudo');
  assert.match(s.res.msg, /the same finding reappeared after a fix at pro and there is no higher tier/);
  assert.equal(s.envReviews.length, 1);
  assert.deepEqual(s.envReviews[0].rounds.map((x) => x.fixTier), [null, 'flash_lite', 'flash', 'pro']);
});

pyTest('T5 loop: a repeat after a fix at pro stops at once, with no loop and no further fix (C4)', () => {
  const s = loopRun(`
fixes, reviews = [], []
async def review(rnd, prev, reviewer, extra):
    reviews.append(rnd)
    return {'issues': [dict(ISS)], 'headSha': 'h', 'clean': True, 'commitsInRange': 1}
async def fix(iss, k, tier):
    fixes.append(tier)
    return {'status': 'DONE'}
env = make_env()
env['maxFix'] = 9
res = await run_review_loop(env, 'spec', review, fix, lambda r: r['issues'], {'tier': 'pro'})
return {'res': res, 'fixes': fixes, 'reviews': reviews}
`);
  assert.deepEqual(s.fixes, ['pro']);
  assert.deepEqual(s.reviews, [1, 2]);
  assert.equal(s.res.ok, false);
  assert.match(s.res.msg, /^spec: the same finding reappeared/);
});

pyTest('T5 loop: a finding that goes away after the escalation ends ok, and a decisao repeat is a decisao failure', () => {
  const s = loopRun(`
state = {'n': 0}
async def review(rnd, prev, reviewer, extra):
    state['n'] += 1
    iss = [dict(ISS)] if state['n'] <= 2 else []
    return {'issues': iss, 'headSha': 'h', 'clean': True, 'commitsInRange': 1}
fixes = []
async def fix(iss, k, tier):
    fixes.append(tier)
    return {'status': 'DONE', 'concerns': 'c%d' % k}
env = make_env()
ok = await run_review_loop(env, 'plan', review, fix, lambda r: r['issues'], {'tier': 'flash'})
async def review2(rnd, prev, reviewer, extra):
    return {'issues': [dict(ISS, category='decisao')], 'headSha': 'h', 'clean': True, 'commitsInRange': 1}
bad = await run_review_loop(make_env(), 'plan', review2, fix, lambda r: r['issues'], {'tier': 'pro'})
return {'ok': ok['ok'], 'fixes': fixes, 'concerns': env['concerns'], 'bad': bad}
`);
  assert.equal(s.ok, true);
  assert.deepEqual(s.fixes.slice(0, 2), ['flash', 'pro']);
  assert.deepEqual(s.concerns, ['plan fix1: c1', 'plan fix2: c2']);
  assert.equal(s.bad.kind, 'decisao');
});

pyTest('T5 loop: maxFix 0 spends no fix, a null review twice is infra, a BLOCKED fix and a null fix end the stage', () => {
  const s = loopRun(`
calls = {'fix': 0}
async def rev(rnd, prev, reviewer, extra):
    return {'issues': [dict(ISS)], 'headSha': 'h', 'clean': True, 'commitsInRange': 1}
async def fixer(iss, k, tier):
    calls['fix'] += 1
    return {'status': 'DONE'}
env0 = make_env()
env0['maxFix'] = 0
zero = await run_review_loop(env0, 'plan', rev, fixer, lambda r: r['issues'], {})
async def nul(rnd, prev, reviewer, extra):
    return None
infra = await run_review_loop(make_env(), 'plan', nul, fixer, lambda r: [], {})
async def blocked(iss, k, tier):
    return {'status': 'BLOCKED', 'summary': 'cannot'}
blk = await run_review_loop(make_env(), 'plan', rev, blocked, lambda r: r['issues'], {})
async def nofix(iss, k, tier):
    return None
nf = await run_review_loop(make_env(), 'plan', rev, nofix, lambda r: r['issues'], {})
return {'zero': zero, 'fixCalls': calls['fix'], 'infra': infra, 'blk': blk, 'nf': nf}
`);
  assert.equal(s.zero.ok, false);
  assert.match(s.zero.msg, /^plan has open issues after 0 fixes/);
  assert.equal(s.fixCalls, 0);
  assert.deepEqual([s.infra.ok, s.infra.kind, s.infra.msg], [false, 'infra', 'plan: null review']);
  assert.deepEqual([s.blk.kind, s.blk.msg], ['conteudo', 'plan: fix BLOCKED: cannot']);
  assert.deepEqual([s.nf.kind, s.nf.msg], ['infra', 'plan: null fix']);
});

pyTest('T5 loop: findings that need no fix (ambiente with a registered blocker, fora-do-escopo) are accepted as risks without a fix', () => {
  const s = loopRun(`
risks = []
fixes = []
async def review(rnd, prev, reviewer, extra):
    return {'issues': [{'severity': 'critical', 'category': 'ambiente', 'description': 'env limit', 'blq': 'BLQ-1'}, {'severity': 'minor', 'category': 'fora-do-escopo', 'description': 'old'}], 'headSha': 'h', 'clean': True, 'commitsInRange': 1}
async def fix(iss, k, tier):
    fixes.append(tier)
    return {'status': 'DONE'}
env = make_env()
env['blqIds'] = ['BLQ-1']
env['acceptRisks'] = lambda stage, iss: risks.append([stage, len(iss)])
res = await run_review_loop(env, 'plan', review, fix, lambda r: r['issues'], {})
return {'res': res['ok'], 'risks': risks, 'fixes': fixes}
`);
  assert.equal(s.res, true);
  assert.deepEqual(s.risks, [['plan', 2]]);
  assert.deepEqual(s.fixes, []);
});
