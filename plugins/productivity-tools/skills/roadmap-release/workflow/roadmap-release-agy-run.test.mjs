// roadmap-release-agy.py: run mode up to the gates of the branch (T6) and the review package of the final reviewer.
// Shared helpers and the Python driver: fixtures/release-agy-harness.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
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
  artDir,
  gitBlob,
  REVIEW_OK,
  ISSUE,
  authorWrites,
  roles,
  modelsOf,
  subjects,
  plan2Text,
  commitEffects,
  RUN_CONFIG,
  runArgs,
  makeRunRepo,
  runResponses,
  isAncestor,
  stagePrompt,
  finalCalls,
} from './fixtures/release-agy-harness.mjs';

// Defined in each file: node:test reports a test at the file that calls test().
const pyTest = (name, fn) => (PY ? test(name, fn) : test(name, { skip: SKIP_REASON }, fn));

// ======================================================================== T6: run mode up to the gates of the branch

pyTest('T6 run: tasks on the routed Gemini model, task-reviewer always pro, a red gate goes to gates-fix on flash and is re-reviewed on pro', () => {
  const repo = makeRunRepo();
  try {
    const r = runWorkflow(runArgs(repo), runResponses(repo));
    assert.equal(r.result.error, undefined, JSON.stringify(r.result));
    assert.deepEqual(roles(r.calls), ['gates', 'spec-author', 'spec-review', 'plan-author', 'plan-review', 'implementer', 'task-reviewer', 'task-reviewer', 'implementer', 'task-reviewer',
      'task-reviewer', 'final-reviewer', 'final-reviewer', 'review-log', 'gates', 'gates-fix', 'gates-fix-review', 'review-log', 'gates', 'gates', 'report']);
    assert.deepEqual(modelsOf(r.calls, 'implementer'), ['flash_lite', 'pro'], 'agyModelFor(route.tier, route.effort) per task');
    assert.ok(modelsOf(r.calls, 'task-reviewer').length === 4 && modelsOf(r.calls, 'task-reviewer').every((m) => m === 'pro'));
    assert.deepEqual(modelsOf(r.calls, 'gates-fix'), ['flash']);
    assert.deepEqual(modelsOf(r.calls, 'gates-fix-review'), ['pro']);
    assert.deepEqual(modelsOf(r.calls, 'final-reviewer'), ['pro', 'pro'], 'E1 is CRITICAL: the correctness and the security lens');
    assert.ok(modelsOf(r.calls, 'gates').every((m) => m === 'flash'), 'only a tests gate needs a model: it reads the numbers of the output');
    assert.ok(r.calls.every((c) => c.type_name === 'self'));
    for (const forbidden of ['script-runner', 'test-integrity', 'setup', 'preflight', 'progress', 'sync']) assert.ok(!roles(r.calls).includes(forbidden), forbidden);
    // the Gemini tiers go to the dispatch only, never to the plan
    const planFile = git(repo, 'show', 'release/sample:docs/plans/x-E1/plan.md');
    assert.ok(!/flash|"pro"/.test(planFile), 'plan.md carries no Gemini tier');
    assert.match(r.calls[5].prompt, /Implement ONLY Task 1/);
    assert.match(r.calls[5].prompt, /test-first task/);
    assert.match(r.calls[5].prompt, /GATES AT THE BASE OF THE TARGET .*broken: exit 0 \| tests: exit 0, total 3/);
    assert.match(r.calls[6].prompt, /Mode: spec\. Task 1 \("Store"\)/);
    assert.match(r.calls[7].prompt, /Mode: quality\. Task 1/);
    // the output of the tests gate goes to the reader; the exit and the commands are the script's
    const gateCall = r.calls[0];
    assert.match(gateCall.prompt, /tests 3 pass 3/);
    assert.ok(gateCall.schema.required.includes('name'));
    const onBranch = subjects(repo, 'release/sample');
    for (const s of ['E1 T1: store', 'E1 T2: reload', 'E1 gates-fix: remove BROKEN.txt']) assert.ok(onBranch.includes(s), onBranch.join('|'));
    assert.ok(onBranch.some((s) => /^E1: review log/.test(s)));
    // the executing record on the target through roadmap.mjs, with the in-flight entry
    assert.match(git(repo, 'log', '--format=%s', 'main..release/sample'), /docs\(roadmap\): E1 at /);
    assert.ok(git(repo, 'log', '-p', '--format=', 'main..release/sample', '--', 'docs/plans/roadmap-x/state.md').includes('feat/E1'), 'the in-flight entry was added (and removed by the docs record)');
    const row = r.result.results[0];
    assert.equal(row.id, 'E1');
    assert.equal(row.tasks, 2);
    assert.equal(row.merged, true, 'the validated branch goes on to the merge');
    assert.equal(r.result.status, 'done', JSON.stringify(r.result.operatorActions));
    assert.equal('targetBranch' in r.result.resumeArgs, false, 'nothing left to resume: the resume args are the args of this run');
    // the run record kept the baseline (prep) for a resume; it reached the target with the merge
    assert.match(git(repo, 'show', 'release/sample:docs/plans/x-E1/run.json'), /prep/);
  } finally {
    rmAll(repo);
  }
});

pyTest('T6 run: test-integrity runs by subprocess on a detached temporary worktree and its alerts reach the final reviewer', () => {
  const repo = makeRunRepo();
  try {
    const r = runWorkflow(runArgs(repo), runResponses(repo));
    const fin = r.calls.find((c) => c.role === 'final-reviewer');
    assert.match(fin.prompt, /Alerts: .*1 assertions removed without replacement/);
    assert.match(fin.prompt, /Mode: review, lens: correctness\. Diff: the review package .*E1-final1\.txt/);
    assert.doesNotMatch(fin.prompt, /diff release\/sample\.\.\.HEAD/);
    assert.ok(!roles(r.calls).includes('test-integrity'));
    assert.equal(fs.existsSync(path.join(`${repo}-wt`, '_tmp', 'E1-integrity-wt')), false, 'the temporary worktree is gone');
    assert.doesNotMatch(git(repo, 'worktree', 'list', '--porcelain'), /integrity/);
  } finally {
    rmAll(repo);
  }
});

pyTest('T6 run: the adversarial verify of the final review is a read-only reviewer call, so a mutating verifier fails the deliverable as infra', () => {
  const repo = makeRunRepo();
  try {
    const wt = path.join(`${repo}-wt`, 'E1');
    const cfg = { ...RUN_CONFIG, finalReview: { adversarial: true } };
    const r = runWorkflow(runArgs(repo, { config: cfg }), runResponses(repo, {
      'final-reviewer': [
        REVIEW_OK({ commitsInRange: 3, clean: false, issues: [ISSUE('a blocking final finding')] }),
        REVIEW_OK({ commitsInRange: 3 }),
        { $effects: [{ write: path.join(wt, 'stray-verify.txt'), text: 'x' }], $value: { verdicts: [{ n: 1, refuted: true, reason: 'x' }] } },
      ],
    }));
    const fin = r.calls.filter((c) => c.role === 'final-reviewer');
    assert.equal(fin.length, 3, 'two lenses and then the verify: ' + JSON.stringify(r.calls.map((c) => c.role)));
    assert.match(fin[2].prompt, /Mode: verify\.\s1\. \[critical\/defeito\] x\.md a blocking final finding$/);
    assert.match(fin[1].prompt, /Mode: review, lens: security\. Diff:/);
    assert.equal(fin[2].model, 'pro');
    assert.ok(fin[2].schema.required.includes('verdicts'));
    const row = r.result.results[0];
    assert.equal(row.failKind, 'infra', JSON.stringify(r.result));
    assert.match(row.error, /the final-reviewer changed the repository .*reviewers are read-only/);
  } finally {
    rmAll(repo);
  }
});

const INTEG_SNIPPET = (repo, body) => `
ROOT = ${JSON.stringify(PLUGIN.replace(/\\/g, '/'))}
_load_bridge(ROOT)
REPO = ${JSON.stringify(repo.replace(/\\/g, '/'))}
TMP = REPO + '-wt/_tmp/E1-integrity-wt'
async def snip():
${body.trim().split('\n').map((l) => '    ' + l).join('\n')}
`;

pyTest('T6 integrity: the temporary worktree is removed after the program, after a failing program and after an exception', () => {
  const repo = makeRunRepo();
  try {
    git(repo, 'checkout', '-q', '-b', 'b');
    fs.writeFileSync(path.join(repo, 'tests', 'old.test.mjs'), "import assert from 'node:assert/strict';\nassert.equal(1, 1);\n");
    git(repo, 'commit', '-q', '-am', 'weaken');
    git(repo, 'checkout', '-q', 'main');
    const out = runWorkflow(undefined, {}, WORKFLOW, INTEG_SNIPPET(repo, `
program = load_test_integrity(ROOT + '/' + RELEASE_JS_REL, {})
good = measure_integrity(program, REPO, TMP, 'b', 'main')
gone1 = not os.path.exists(TMP)
bad = measure_integrity('process.exit(3)', REPO, TMP, 'b', 'main')
gone2 = not os.path.exists(TMP)
def boom(*a, **k):
    raise RuntimeError('boom')
globals()['run_test_integrity'] = boom
raised = False
try:
    measure_integrity(program, REPO, TMP, 'b', 'main')
except RuntimeError:
    raised = True
listing = git_in(REPO, 'worktree', 'list', '--porcelain')['stdout']
return {'good': good, 'gone1': gone1, 'bad': bad, 'gone2': gone2, 'raised': raised, 'listing': listing, 'gone3': not os.path.exists(TMP)}
`)).snip;
    assert.equal(out.good.removedAsserts, 2);
    assert.deepEqual(out.good.deletedTests, []);
    assert.equal(out.gone1, true);
    assert.equal(out.bad.removedAsserts, -1);
    assert.equal(out.gone2, true);
    assert.equal(out.raised, true);
    assert.equal(out.gone3, true);
    assert.doesNotMatch(out.listing, /integrity/);
  } finally {
    rmAll(repo);
  }
});

pyTest('T6 preflight: a failing setup command, a red baseline and an invalid baseline ask the operator, and no agent runs after them', () => {
  const repo = makeRunRepo();
  try {
    const setup = runWorkflow(runArgs(repo, { config: { ...RUN_CONFIG, setup: ['exit 3'] } }), runResponses(repo));
    assert.equal(setup.result.status, 'needs-operator');
    assert.equal(setup.result.operatorActions[0].kind, 'preflight:setup');
    assert.match(setup.result.operatorActions[0].what, /exit 3/);
    assert.deepEqual(setup.calls, []);
  } finally {
    rmAll(repo);
  }
  const repo2 = makeRunRepo();
  try {
    const config = { gates: [{ name: 'unit', cmd: 'exit 1', kind: 'exit' }] };
    const red = runWorkflow(runArgs(repo2, { config }), runResponses(repo2));
    assert.equal(red.result.status, 'needs-operator');
    assert.equal(red.result.operatorActions[0].kind, 'preflight:red-baseline');
    assert.match(red.result.operatorActions[0].what, /baseline of release\/sample is red in: unit/);
    assert.deepEqual(red.calls, []);
    const accepted = runWorkflow(runArgs(repo2, { config, acceptRedBaseline: true }), runResponses(repo2, { 'spec-author': null }));
    assert.equal(accepted.result.operatorActions.some((a) => a.kind === 'preflight:red-baseline'), false);
    assert.equal(roles(accepted.calls)[0], 'spec-author', 'an accepted red baseline goes on to the spec');
  } finally {
    rmAll(repo2);
  }
  const repo3 = makeRunRepo();
  try {
    const bad = runWorkflow(runArgs(repo3), runResponses(repo3, { gates: null }));
    assert.equal(bad.result.status, 'needs-operator');
    assert.equal(bad.result.operatorActions[0].kind, 'preflight:other');
    assert.deepEqual(roles(bad.calls), ['gates', 'gates'], 'an unreadable tests gate is read twice, then the baseline does not count');
  } finally {
    rmAll(repo3);
  }
});

pyTest('T6 run: an external task that is not authorized holds the deliverable before its implementer runs', () => {
  const repo = makeRunRepo();
  try {
    const t2 = { external: true, externalDedupe: 'check the outbox', testFirst: { exempt: 'the external effect runs once' } };
    const p2 = plan2Text(t2);
    const over = { 'plan-author': authorWrites(path.join(artDir(repo, 'E1'), 'plan.md'), p2), 'plan-review': REVIEW_OK({ measuredPlanBlob: gitBlob(p2) }) };
    const held = runWorkflow(runArgs(repo), runResponses(repo, over));
    assert.equal(held.result.status, 'needs-operator');
    const row = held.result.results[0];
    assert.equal(row.failKind, 'externo');
    assert.match(row.error, /^external task 2 awaits authorization \(E1:T2@[0-9a-f]{8}\)/);
    assert.deepEqual(modelsOf(held.calls, 'implementer'), ['flash_lite'], 'T1 (local) ran, T2 (external) did not');
    const a = held.result.operatorActions.find((x) => x.kind === 'authorize-external' && x.deliverable === 'E1');
    assert.match(a.item, /^E1:T2@[0-9a-f]{8}$/);
    assert.deepEqual(a.resumeWith.authorizeExternal, [a.item]);
    assert.match(a.what, /task 2 \("Reload"\) of E1 is external and not authorized: it was not run/);
    assert.ok(!held.result.operatorActions.some((x) => x.kind === 'defect'));
    // no blocked record for an externo stop
    const rowState = git(repo, 'show', 'release/sample:docs/plans/roadmap-x/state.md').split('\n').find((l) => /^\| E1 \|/.test(l));
    assert.ok(!/blocked/.test(rowState), rowState);
  } finally {
    rmAll(repo);
  }
});

pyTest('rules: the prompts of the implementer and of the task-fix carry "Do not spawn subagents."', () => {
  const repo = makeRunRepo();
  try {
    const r = runWorkflow(runArgs(repo), runResponses(repo, {
      'task-reviewer': REVIEW_OK({ issues: [ISSUE('the same task defect')], commitsInRange: 1 }),
      'task-fix': { status: 'DONE', summary: 'tried', checks: [] },
    }));
    for (const role of ['implementer', 'task-fix']) {
      const cs = r.calls.filter((c) => c.role === role);
      assert.ok(cs.length > 0, role);
      for (const c of cs) assert.ok(c.prompt.includes('- Do not spawn subagents.'), role);
    }
  } finally {
    rmAll(repo);
  }
});

pyTest('bodies: a plugin root without agents/implementer.md ends in status error before the preflight, with no agent() call', () => {
  const repo = makeRunRepo();
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'agyrel-plugin-'));
  try {
    fs.cpSync(PLUGIN, copy, { recursive: true });
    fs.rmSync(path.join(copy, 'agents', 'implementer.md'));
    const cli = path.join(copy, 'skills', 'roadmap-tracker', 'scripts', 'roadmap.mjs').replace(/\\/g, '/');
    const r = runWorkflow(runArgs(repo, { trackerCli: cli }), runResponses(repo));
    assert.equal(r.result.status, 'error');
    assert.match(r.result.error, /agent body not found: implementer/);
    assert.equal(r.calls.length, 0);
  } finally {
    rmAll(repo);
    fs.rmSync(copy, { recursive: true, force: true });
  }
});

pyTest('T6 run: a task review that repeats walks the implementer ladder flash_lite -> flash -> pro and ends with a conteudo failure recorded as blocked', () => {
  const repo = makeRunRepo();
  try {
    const issue = ISSUE('the same task defect');
    const r = runWorkflow(runArgs(repo), runResponses(repo, {
      'task-reviewer': REVIEW_OK({ issues: [issue], commitsInRange: 1 }),
      'task-fix': { status: 'DONE', summary: 'tried', checks: [] },
    }));
    assert.deepEqual(modelsOf(r.calls, 'task-fix'), ['flash_lite', 'flash', 'pro']);
    assert.ok(modelsOf(r.calls, 'task-reviewer').every((m) => m === 'pro'));
    const row = r.result.results[0];
    assert.equal(row.failKind, 'conteudo');
    assert.match(row.error, /^task 1: T1:spec: the same finding reappeared after a fix at pro and there is no higher tier/);
    assert.ok(r.result.operatorActions.find((x) => x.kind === 'defect'));
    const rowState = git(repo, 'show', 'release/sample:docs/plans/roadmap-x/state.md').split('\n').find((l) => /^\| E1 \|/.test(l));
    assert.match(rowState, /blocked/);
  } finally {
    rmAll(repo);
  }
});

test('T6 static: the run mode reuses the pure functions and the bridge, with no tier of Claude and no parallel()', () => {
  const src = lf(fs.readFileSync(WORKFLOW, 'utf8'));
  assert.match(src, /agyModelFor\(p\.t, p\.e\)/);
  assert.match(src, /load_test_integrity\(/);
  assert.match(src, /run_test_integrity\(/);
  assert.match(src, /run_shell\(/);
  assert.ok(!/\bparallel\(/.test(src.replace(/#[^\n]*/g, '')), 'the gates run one after the other: no parallel() call');
  for (const fn of ['externalHold', 'bindAuthorizations', 'testFirstGap', 'gateGroups', 'allPass', 'validMeasure', 'integrityAlerts', 'buildImplPrompt', 'buildTaskReviewPrompt']) {
    assert.ok(!new RegExp(`def ${fn}\\b`, 'i').test(src), `${fn} is evaluated from the .js or the lib, not reimplemented`);
  }
});

// ---- the final reviewer reads a review package written by the script, one per round (E63)

const packageRuns = (procs) => procs.filter((a) => a[0] === 'node' && a[1].endsWith('/scripts/review-package.mjs'));

pyTest('E63 AC4 final: every final review reads the package of its round, written once before the lenses, and no prompt names the raw diff', () => {
  const repo = makeRunRepo();
  try {
    const wt = path.join(`${repo}-wt`, 'E1');
    const r = runWorkflow(runArgs(repo), runResponses(repo, {
      'final-reviewer': [REVIEW_OK({ commitsInRange: 3, issues: [ISSUE('a final defect')] }), REVIEW_OK({ commitsInRange: 3 })],
      'final-fix': { $effects: commitEffects(wt, { 'src/final.mjs': 'export default 3;\n' }, 'E1 final-fix: the defect'), $value: { status: 'DONE', summary: 'fixed', checks: [] } },
    }));
    assert.equal(r.result.results[0].merged, true, JSON.stringify(r.result.results[0]));
    const fin = finalCalls(r.calls);
    assert.equal(fin.length, 4, 'two rounds of two lenses: ' + JSON.stringify(roles(r.calls)));
    const cited = fin.map((c) => {
      const prompt = stagePrompt(c.prompt);
      const m = /Mode: review, lens: \w+\. Diff: the review package (\S+) \(written by review-package\.mjs: read it with Read offset\/limit, never git diff in a Bash output\)\nSpec /.exec(prompt);
      assert.ok(m, prompt);
      assert.deepEqual(c.files.map((f) => f.path), [m[1]]);
      assert.ok(c.files[0].size > 0, `the package exists at the call: ${JSON.stringify(c.files)}`);
      assert.doesNotMatch(c.prompt, /diff release\/sample\.\.\.HEAD/);
      return m[1];
    });
    assert.deepEqual(cited.map((p) => p.replace(/^.*\/worktrees\/E1\/pt-evidence\/review\//, '')), ['E1-final1.txt', 'E1-final1.txt', 'E1-final2.txt', 'E1-final2.txt']);
    const runs = packageRuns(r.procs);
    assert.deepEqual(runs.map((a) => [a[4], a[5]]), [['HEAD', cited[0]], ['HEAD', cited[2]]], 'one package per round, not one per lens');
    for (const a of runs) {
      assert.match(a[2], /-wt\/E1$/);
      assert.match(a[3], /^[0-9a-f]{40,64}$/);
      assert.ok(isAncestor(repo, a[3], 'release/sample'), 'the base is a commit of the target');
    }
  } finally {
    rmAll(repo);
  }
});

pyTest('E63 AC4 final: a package that cannot be written leaves the review-package.mjs command in the prompt and the delivery goes on to the merge (C3)', () => {
  const repo = makeRunRepo();
  try {
    // the folder of the packages is a file: review-package.mjs cannot create it and exits with an error
    const blocked = path.join(repo, '.git', 'worktrees', 'E1', 'pt-evidence', 'review');
    const [t1, t2] = runResponses(repo).implementer;
    const implementer = [t1, { ...t2, $effects: [...t2.$effects, { write: blocked, text: 'x\n' }] }];
    const r = runWorkflow(runArgs(repo), runResponses(repo, { implementer }));
    assert.equal(r.result.results[0].merged, true, JSON.stringify(r.result.results[0]));
    assert.equal(r.result.status, 'done', JSON.stringify(r.result.operatorActions));
    const fin = finalCalls(r.calls);
    assert.equal(fin.length, 2);
    for (const c of fin) {
      const prompt = stagePrompt(c.prompt);
      assert.match(prompt, /Mode: review, lens: \w+\. Diff: run node "[^"]+\/scripts\/review-package\.mjs" "[^"]+-wt\/E1" [0-9a-f]{40,64} HEAD "[^"]+\/worktrees\/E1\/pt-evidence\/review\/E1-final1\.txt" and read that file with Read offset\/limit \(never git diff in a Bash output\)\nSpec /);
      assert.deepEqual(c.files.map((f) => f.size), [-1]);
      assert.doesNotMatch(c.prompt, /diff release\/sample\.\.\.HEAD/);
    }
    assert.equal(packageRuns(r.procs).length, 1, 'the package was tried once for the round');
  } finally {
    rmAll(repo);
  }
});

pyTest('E63 AC4 final: the package starts at the merge-base with the target, and a base or git dir the script cannot get leaves a placeholder with its git command, never an error', () => {
  const repo = makeRepo();
  try {
    const cwd = repo.replace(/\\/g, '/');
    const gitDir = git(repo, 'rev-parse', '--absolute-git-dir');
    const fork = git(repo, 'rev-parse', 'HEAD');
    const commit = (file) => {
      fs.writeFileSync(path.join(repo, file), 'x\n');
      git(repo, 'add', file);
      git(repo, 'commit', '-q', '-m', file);
    };
    git(repo, 'checkout', '-q', '-b', 'b');
    commit('on-branch.txt');
    git(repo, 'checkout', '-q', 'main');
    commit('on-target.txt');
    git(repo, 'checkout', '-q', 'b');
    const root = PLUGIN.replace(/\\/g, '/');
    const snippet = [
      `ROOT = ${JSON.stringify(root)}`,
      '_load_bridge(ROOT)',
      'R.root = ROOT',
      'D = Deliverable.__new__(Deliverable)',
      `D.E, D.wt = 'E1', ${JSON.stringify(cwd)}`,
      'async def snip():',
      '    real_git, real_cli = git_in, run_cli',
      '    def answer_for(word, answer):',
      '        def fake(d, *argv):',
      '            return answer() if word in argv else real_git(d, *argv)',
      "        globals()['git_in'] = fake",
      '    def boom():',
      "        raise ValueError('boom')",
      '    out = {}',
      "    R.target = 'main'",
      "    out['ok'] = D.final_diff(1)",
      "    R.target = 'no-such-ref'",
      "    out['noBase'] = D.final_diff(2)",
      "    R.target = 'main'",
      "    answer_for('merge-base', lambda: {'exit': 0, 'stdout': 'HEAD\\n', 'stderr': ''})",
      "    out['badBase'] = D.final_diff(3)",
      "    answer_for('--absolute-git-dir', lambda: {'exit': 128, 'stdout': '', 'stderr': 'no'})",
      "    out['noGitDir'] = D.final_diff(4)",
      "    answer_for('merge-base', boom)",
      "    out['gitRaises'] = D.final_diff(5)",
      "    globals()['git_in'] = real_git",
      '    def package_raises(argv, *a, **k):',
      "        return boom() if any('review-package' in str(x) for x in argv) else real_cli(argv, *a, **k)",
      "    globals()['run_cli'] = package_raises",
      "    out['packageRaises'] = D.final_diff(6)",
      '    return out',
    ].join('\n');
    const r = runWorkflow(undefined, {}, WORKFLOW, snippet);
    const file = (k) => `${gitDir}/pt-evidence/review/E1-final${k}.txt`;
    const command = (base, out) => `Diff: run node "${root}/scripts/review-package.mjs" "${cwd}" ${base} HEAD "${out}" and read that file with Read offset/limit (never git diff in a Bash output)`;
    const baseHow = (target) => `. First run git -C "${cwd}" merge-base ${target} HEAD and use its literal output as <base>.`;
    const dirHow = `. First run git -C "${cwd}" rev-parse --absolute-git-dir and use its literal output as <git-dir>.`;
    assert.equal(r.snip.ok, `Diff: the review package ${file(1)} (written by review-package.mjs: read it with Read offset/limit, never git diff in a Bash output)`);
    const pack = fs.readFileSync(file(1), 'utf8');
    assert.ok(pack.includes(`Base: ${fork}`), pack);
    assert.ok(pack.includes('on-branch.txt') && !pack.includes('on-target.txt'), 'the diff of target...HEAD: ' + pack);
    assert.equal(r.snip.noBase, command('<base>', file(2)) + baseHow('no-such-ref'));
    assert.equal(r.snip.badBase, command('<base>', file(3)) + baseHow('main'));
    assert.equal(r.snip.noGitDir, command(fork, '<git-dir>/pt-evidence/review/E1-final4.txt') + dirHow);
    assert.equal(r.snip.gitRaises, command('<base>', file(5)) + baseHow('main'));
    assert.equal(r.snip.packageRaises, command(fork, file(6)));
    assert.deepEqual(packageRuns(r.procs).map((a) => [a[3], a[5]]), [[fork, file(1)]], 'no package is tried without a base and a git dir');
    for (const k of [2, 3, 4, 5, 6]) assert.ok(!fs.existsSync(file(k)), file(k));
  } finally {
    rmAll(repo);
  }
});
