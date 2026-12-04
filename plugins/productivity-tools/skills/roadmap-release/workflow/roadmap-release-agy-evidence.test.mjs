// roadmap-release-agy.py: the CAPTURE lines of the implementer, authorize-external and the clauses of removed tests.
// Shared helpers and the Python driver: fixtures/release-agy-harness.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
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
  artDir,
  gitBlob,
  dataDoc,
  SPEC_OBJ,
  PLAN_OBJ,
  REVIEW_OK,
  ISSUE,
  authorWrites,
  reportWriter,
  roles,
  subjects,
  taskOf,
  PLAN2_OBJ,
  plan2Text,
  IMPL_DONE,
  runArgs,
  GATE_READ,
  makeRunRepo,
  runResponses,
  stateRow,
  isAncestor,
  makeInterruptedMerge,
  RESUME_LOG,
  stagePrompt,
  captureRuns,
  finalCalls,
  fwd,
  planAnswers,
  TAP_CONFIG,
  RETIRED,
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

// ---- the CAPTURE line of the implementer and the test-first pair read from the capture files (E63)
// The stage prompt alone: the agent body and the agy tool note come first, and the body itself names CAPTURE:.
const runTagOf = (calls) => /^CAPTURE: node "[^"]+" run --nonce ([0-9a-f]{8}):E1:T1:<k> /m.exec(stagePrompt(calls.find((c) => c.role === 'implementer').prompt))[1];
// T1 of the scripted implementer with its two real rounds left out of the report: its checks show a red then green command, but no capture line.
const PLAIN_CHECKS = [{ command: 'test -f src/s1.mjs', output: 'not ok', exit: 1 }, { command: 'test -f src/s1.mjs', output: 'ok', exit: 0 }];
const lostLines = (repo, extra = {}) => {
  const t1 = runResponses(repo).implementer[0];
  return { $effects: t1.$effects.map((e) => (e.capture ? { capture: { ...e.capture, report: false, ...extra } } : e)), $value: IMPL_DONE({ checks: PLAIN_CHECKS }) };
};

pyTest('E63 AC4 impl: the implementer gets the brief CAPTURE line of its task and the task-fix gets none', () => {
  const repo = makeRunRepo();
  try {
    const r = runWorkflow(runArgs(repo), runResponses(repo, {
      'task-reviewer': REVIEW_OK({ issues: [ISSUE('the same task defect')], commitsInRange: 1 }),
      'task-fix': { status: 'DONE', summary: 'tried', checks: [] },
    }));
    const impl = stagePrompt(r.calls.find((c) => c.role === 'implementer').prompt);
    assert.match(impl, /^CAPTURE: node "[^"]+\/scripts\/capture\.mjs" run --nonce [0-9a-f]{8}:E1:T1:<k> --task E1-T1 --cwd \S+-wt\/E1'? --brief -- <command>$/m);
    const fixes = r.calls.filter((c) => c.role === 'task-fix');
    assert.ok(fixes.length > 0, JSON.stringify(roles(r.calls)));
    for (const c of fixes) assert.ok(!stagePrompt(c.prompt).includes('CAPTURE:'), stagePrompt(c.prompt));
  } finally {
    rmAll(repo);
  }
});

pyTest('E63 AC5 pairs: a test-first task whose checks lost the capture lines passes by one capture.mjs pairs over its real red and green rounds', () => {
  const repo = makeRunRepo();
  try {
    const implementer = [lostLines(repo), runResponses(repo).implementer[1]];
    const r = runWorkflow(runArgs(repo), runResponses(repo, { implementer }));
    assert.equal(r.result.results[0].merged, true, JSON.stringify(r.result.results[0]));
    const pairs = captureRuns(r.procs, 'pairs');
    assert.equal(pairs.length, 1, 'once for T1; the lines of T2 prove its pair on their own: ' + JSON.stringify(pairs));
    const tag = runTagOf(r.calls);
    assert.deepEqual(pairs[0].slice(2, -1), ['pairs', '--nonce', `${tag}:E1:pairs-T1-1`, '--task', 'E1-T1', '--prefix', `${tag}:E1:T1:`, '--cwd']);
    assert.match(pairs[0].at(-1).replace(/\\/g, '/'), /-wt\/E1$/);
  } finally {
    rmAll(repo);
  }
});

pyTest('E63 AC5 pairs: the captures of a dead run, under another token, form no pair and the test-first task fails', () => {
  const repo = makeRunRepo();
  try {
    const r = runWorkflow(runArgs(repo), runResponses(repo, { implementer: [lostLines(repo, { prefix: 'deadbeef:E1:T1:' })] }));
    const row = r.result.results[0];
    assert.equal(row.failKind, 'conteudo', JSON.stringify(row));
    assert.match(row.error, /^task 1: test-first without a failing capture line then the same one passing \(2 checks\)/);
    assert.equal(captureRuns(r.procs, 'pairs').length, 1);
    assert.ok(!roles(r.calls).includes('task-reviewer'), 'the gap stops the task before its reviews');
    // the dead rounds are on disk: pairs refused them for their prefix, not for lack of captures
    const dir = path.join(repo, '.git', 'worktrees', 'E1', 'pt-evidence', 'E1-T1');
    const saved = ['0001-line.json', '0002-line.json'].map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
    assert.deepEqual(saved.map((l) => [l.nonce, l.exit]), [['deadbeef:E1:T1:1', 1], ['deadbeef:E1:T1:2', 0]]);
  } finally {
    rmAll(repo);
  }
});

// ---- a check of the implementer whose capture line was copied wrong is read back with capture.mjs line (E63)
// T1 of the scripted implementer with the lines of its two real rounds changed by `edit` before they are reported.

const editedLines = (repo, edit) => {
  const t1 = runResponses(repo).implementer[0];
  return { $effects: t1.$effects.map((e) => (e.capture ? { capture: { ...e.capture, edit } } : e)), $value: t1.$value };
};
const firstReview = (calls) => stagePrompt(calls.find((c) => c.role === 'task-reviewer').prompt);

pyTest('E63 AC5 line: a capture line copied with one wrong character is read back with capture.mjs line and the reviewer gets the path of the reprint', () => {
  const repo = makeRunRepo();
  try {
    const implementer = [editedLines(repo, ['"path":"', '"path":"X']), runResponses(repo).implementer[1]];
    const r = runWorkflow(runArgs(repo), runResponses(repo, { implementer }));
    assert.equal(r.result.results[0].merged, true, JSON.stringify(r.result.results[0]));
    const tag = runTagOf(r.calls);
    const lines = captureRuns(r.procs, 'line');
    assert.deepEqual(lines.map((a) => a.slice(2, -1)), [1, 2].map((k) => ['line', '--nonce', `${tag}:E1:T1:${k}`, '--task', 'E1-T1', '--cwd']), 'T1 only: the intact lines of T2 are not read back');
    for (const a of lines) assert.match(a.at(-1).replace(/\\/g, '/'), /-wt\/E1$/);
    assert.equal(captureRuns(r.procs, 'pairs').length, 0, 'the lines read back prove the pair before the test-first check asks for it');
    const review = firstReview(r.calls);
    assert.doesNotMatch(review, /path: X/);
    assert.deepEqual([...review.matchAll(/^path: \S.*\/pt-evidence\/E1-T1\/(\d{4})-stdout\.txt$/gm)].map((m) => m[1]), ['0001', '0002'], review);
  } finally {
    rmAll(repo);
  }
});

pyTest('E63 AC5 line: a broken JSON starts no capture.mjs line, the check stays as it came and the test-first passes by capture.mjs pairs', () => {
  const repo = makeRunRepo();
  try {
    const implementer = [editedLines(repo, ['"path":"', '"path":']), runResponses(repo).implementer[1]];
    const r = runWorkflow(runArgs(repo), runResponses(repo, { implementer }));
    assert.equal(r.result.results[0].merged, true, JSON.stringify(r.result.results[0]));
    assert.deepEqual(captureRuns(r.procs, 'line'), []);
    assert.equal(captureRuns(r.procs, 'pairs').length, 1);
    const review = firstReview(r.calls);
    assert.doesNotMatch(review, /^path: /m);
    assert.match(review, /"path":[^"]/, 'the broken output reaches the reviewer');
  } finally {
    rmAll(repo);
  }
});

pyTest('E63 AC5 line: only a failing capture line of the task with a valid nonce starts a subprocess, and only a reprint that checks out replaces output and exit', () => {
  const repo = makeRepo();
  try {
    const cwd = repo.replace(/\\/g, '/');
    const root = PLUGIN.replace(/\\/g, '/');
    const setup = [
      `ROOT = ${JSON.stringify(root)}`,
      '_load_bridge(ROOT)',
      "R.root, R.run_tag = ROOT, 't0'",
      'D = Deliverable.__new__(Deliverable)',
      `D.E, D.wt = 'E1', ${JSON.stringify(cwd)}`,
    ];
    // no candidate: the validation is the script's own, so not even a subprocess to check the line starts
    const line = (nonce, tool = 'capture') => ({ command: 'c', output: JSON.stringify({ tool, nonce }), exit: 1 });
    const asCame = [
      { command: 'c', output: 'not ok', exit: 1 },
      { command: 'c', output: '{"tool":"capture","nonce":"t0:E1:T1:1"', exit: 1 },
      { command: 'c', output: '["capture"]', exit: 1 },
      { command: 'c', exit: 1 },
      'not an object',
      line('t0:E1:T1:1', 'progress'), line(7), line('deadbeef:E1:T1:1'), line('t0:E1:T2:1'),
      line('t0:E1:T1:1 --cwd /'), line('t0:E1:T1:1\n'), line(`t0:E1:T1:${'9'.repeat(160)}`),
    ];
    const none = runWorkflow(undefined, {}, WORKFLOW, [
      ...setup,
      'async def snip():',
      `    checks = json.loads(${JSON.stringify(JSON.stringify(asCame))})`,
      "    D.reread_checks(1, checks, 't0:E1:T1:')",
      '    return checks',
    ].join('\n'));
    assert.deepEqual(none.snip, asCame);
    assert.deepEqual(none.procs, []);
    // candidates over one saved line (nonce t0:E1:T1:1, exit 1): a wrong copy, one whose nonce was never saved and the literal line
    const prompt = `Do not spawn subagents.\nCAPTURE: node "${root}/scripts/capture.mjs" run --nonce t0:E1:T1:<k> --task E1-T1 --cwd ${cwd} --brief -- <command>`;
    const implementer = { $effects: [{ capture: { cwd, k: 1, bash: 'test -f marker.txt' } }], $value: { status: 'DONE', checks: [] } };
    const some = runWorkflow(undefined, { implementer }, WORKFLOW, [
      ...setup,
      'async def snip():',
      `    real = (await agent(${JSON.stringify(prompt)}, {}, role='implementer'))['checks'][0]`,
      `    wrong = dict(real, output=real['output'].replace('"path":"', '"path":"X'), exit=0)`,
      "    unsaved = dict(real, output=real['output'].replace('t0:E1:T1:1', 't0:E1:T1:9'), exit=0)",
      '    checks = [wrong, unsaved, dict(real)]',
      '    came = [dict(c) for c in checks]',
      "    D.reread_checks(1, checks, 't0:E1:T1:')",
      "    return {'real': real, 'came': came, 'checks': checks}",
    ].join('\n'));
    const { real, came, checks } = some.snip;
    assert.equal(real.exit, 1);
    assert.deepEqual(JSON.parse(checks[0].output), JSON.parse(real.output));
    assert.equal(checks[0].output, checks[0].output.trimEnd());
    assert.equal(checks[0].exit, 1, 'the exit of the reprint');
    assert.deepEqual(checks.slice(1), came.slice(1));
    assert.deepEqual(captureRuns(some.procs, 'line').map((a) => a[4]), ['t0:E1:T1:1', 't0:E1:T1:9'], 'the literal line is not read back');
  } finally {
    rmAll(repo);
  }
});

// The body of a def of a python source: the lines after it, up to the next one that is not indented further.
const pyBody = (src, name) => {
  const lines = src.split('\n');
  const i = lines.findIndex((l) => new RegExp(`^\\s*(?:async )?def ${name}\\(`).test(l));
  assert.ok(i >= 0, `def ${name}`);
  const indent = lines[i].search(/\S/);
  const end = lines.findIndex((l, j) => j > i && l.trim() && l.search(/\S/) <= indent);
  return lines.slice(i + 1, end < 0 ? undefined : end).join('\n');
};
// The argv lists with a 'slice' of capture.mjs that lack '--sha' or its cut to 12: each one from the unmatched [ before the 'slice' to its ].
const looseSlices = (src) => [...src.matchAll(/'slice'/g)].map(({ index }) => {
  let from = index;
  for (let depth = 0; from > 0;) {
    const c = src[--from];
    if (c === ']') depth++; else if (c === '[' && depth-- === 0) break;
  }
  let to = index;
  for (let depth = 0; to < src.length - 1;) {
    const c = src[++to];
    if (c === '[') depth++; else if (c === ']' && depth-- === 0) break;
  }
  return src.slice(from, to + 1);
}).filter((argv) => argv.includes('capture') && !(argv.includes("'--sha'") && argv.includes('[:12]')));

test('E63 AC5 DEC-019: spec, plan and gates are read by subprocess, nothing asks for the tail of a capture and a capture.mjs slice needs a --sha cut to 12', () => {
  const src = lf(fs.readFileSync(WORKFLOW, 'utf8'));
  for (const name of ['load_spec', 'load_plan', 'measure_defs']) {
    const body = pyBody(src, name);
    assert.match(body, /\b(?:run_cli|sh)\(/, name);
    assert.ok(!body.includes('capture.mjs'), name);
  }
  assert.ok(!src.includes('tailCut'));
  assert.deepEqual(src.split('\n').filter((l) => /capture/i.test(l) && /\btail\b/.test(l)), []);
  // a guard for the future: the script calls no slice today, so the guard is shown on a sample first
  const call = (sha) => `run_cli(['node', R.root + '/scripts/capture.mjs', 'slice', '--path', files[0], ${sha}'--slice', '0'])`;
  assert.deepEqual(looseSlices(call("'--sha', sha[:12], ")), []);
  assert.equal(looseSlices(call("'--sha', sha, ")).length, 1);
  assert.equal(looseSlices(call('')).length, 1);
  assert.deepEqual(looseSlices(src), []);
});

// ---- the doNow of authorize-external names only the commits the branch has, in the words of opTasks of the .js (E63)

const HELD_TASK = { external: true, externalDedupe: 'check the outbox', testFirst: { exempt: 'the external effect runs once' } };
const planOfText = (tasks) => dataDoc('Plan E1', { ...PLAN_OBJ, tasks })
  .replace('```json data', `## Tarefas\n\n${tasks.map((t) => `### Tarefa ${t.n}: ${t.title}\n\nx\n\n`).join('')}\`\`\`json data`);
const heldAction = (result, n) => result.operatorActions.find((x) => x.kind === 'authorize-external' && String(x.item).startsWith(`E1:T${n}@`));
const authorizeText = (item, dedupe) => `Authorize it by running again with authorizeExternal including "${item}" (externalDedupe: ${dedupe}); `;

pyTest('E63 AC6: a run held at its first task, with no commit on the branch, says so and names no committed task', () => {
  const repo = makeRunRepo();
  try {
    const plan = planOfText(PLAN2_OBJ().tasks.map((t) => (t.n === 1 ? { ...t, ...HELD_TASK } : t)));
    const r = runWorkflow(runArgs(repo), runResponses(repo, planAnswers(repo, plan)));
    assert.equal(r.result.results[0].failKind, 'externo', JSON.stringify(r.result));
    assert.ok(!roles(r.calls).includes('implementer'), roles(r.calls).join('|'));
    assert.ok(!subjects(repo, 'feat/E1').some((s) => /^E1 T\d/.test(s)));
    const a = heldAction(r.result, 1);
    assert.ok(a.doNow.includes('no task of E1 is committed yet'), a.doNow);
    assert.ok(!a.doNow.includes('already committed'), a.doNow);
    assert.equal(a.doNow, `${authorizeText(a.item, 'check the outbox')}no task of E1 is committed yet on feat/E1`);
  } finally {
    rmAll(repo);
  }
});

pyTest('E63 AC6: a replan that makes a committed task external names that commit, the task still to run and the authorization it awaits (C4)', () => {
  const repo = makeRunRepo();
  try {
    const wt = path.join(`${repo}-wt`, 'E1');
    const tasks = [...PLAN2_OBJ().tasks, taskOf(3, 'Send', { ambiguity: 0, reasoning: 0, blast: 0, verifiability: 0 }, HELD_TASK)];
    const first = runWorkflow(runArgs(repo), runResponses(repo, { ...planAnswers(repo, planOfText(tasks)), implementer: [runResponses(repo).implementer[0], null] }));
    assert.match(first.result.results[0].error, /^task 2: null implementer/, JSON.stringify(first.result));
    assert.deepEqual(subjects(repo, 'feat/E1').filter((s) => /^E1 T\d/.test(s)), ['E1 T1: store']);
    const replan = planOfText(tasks.map((t) => (t.n === 1 ? { ...t, ...HELD_TASK, externalDedupe: 'check the store' } : t)));
    fs.writeFileSync(path.join(artDir(repo, 'E1'), 'plan.md'), replan);
    git(wt, 'add', '--', 'docs/plans/x-E1/plan.md');
    git(wt, 'commit', '-q', '-m', 'E1: replan');
    // the bare item releases neither T1 nor T3: the script binds it to the new fingerprint
    const r = runWorkflow(runArgs(repo, { authorizeExternal: ['E1:T2'] }), runResponses(repo, { 'plan-review': REVIEW_OK({ measuredPlanBlob: gitBlob(replan) }) }));
    assert.equal(r.result.results[0].failKind, 'externo', JSON.stringify(r.result));
    assert.ok(!roles(r.calls).includes('implementer'), roles(r.calls).join('|'));
    assert.match(heldAction(r.result, 1).what, /task 1 \("Store"\) of E1 is already committed on feat\/E1/);
    const a = heldAction(r.result, 3);
    assert.deepEqual(a.resumeWith.authorizeExternal, [`E1:T2@${a.item.split('@')[1]}`, a.item]);
    assert.equal(a.doNow, `${authorizeText(a.item, 'check the outbox')}tasks already committed on feat/E1: T1; to run before it on resume: T2; each also awaits its own authorization: T1`);
  } finally {
    rmAll(repo);
  }
});

pyTest('E63 AC6: committed_before and op_tasks leave a local task with no files to run before the held one, and name a stopped run when nothing is complete (C5)', () => {
  const task = (n, extra = {}) => ({ n, title: `t${n}`, files: [`s${n}.mjs`], external: false, noCommit: false, ...extra });
  const none = { files: [], noCommit: true };
  const tasks = [task(1), task(2, none), task(3, { ...none, external: true, externalDedupe: 'd3' }), task(4, { external: true }), task(5)];
  const snippet = [
    `ROOT = ${JSON.stringify(PLUGIN.replace(/\\/g, '/'))}`,
    '_load_bridge(ROOT)',
    'R.items, R.bound = [], {}',
    'D = Deliverable.__new__(Deliverable)',
    "D.E, D.br = 'E1', 'feat/E1'",
    `D.plan = {'tasks': json.loads(${JSON.stringify(JSON.stringify(tasks))})}`,
    'async def snip():',
    '    def texts(ns, committed, also_held, awaiting):',
    '        del OPS[:]',
    "        D.op_tasks([{'x': D.plan['tasks'][n - 1], 'item': 'E1:T%d@f' % n} for n in ns], committed, also_held, awaiting)",
    "        return [o['doNow'] for o in OPS]",
    "    return {'none': D.committed_before({}, 4), 'closed': D.committed_before({2: {}}, 4), 'later': D.committed_before({5: {}}, 4),",
    "            'canto': texts([4], D.committed_before({}, 4), [], []),",
    "            'awaiting': texts([4], [], [], [1, 2]),",
    "            'committedWins': texts([4], [1], [], [2]),",
    "            'two': texts([3, 4], [1], [5], [])}",
  ].join('\n');
  const s = runWorkflow(undefined, {}, WORKFLOW, snippet).snip;
  assert.deepEqual(s.none, [1, 3], 'a local task with no files leaves no commit; an external one counts');
  assert.deepEqual(s.closed, [1, 2, 3]);
  assert.deepEqual(s.later, [1, 3, 5]);
  const t4 = authorizeText('E1:T4@f', 'none declared');
  assert.deepEqual(s.canto, [`${t4}tasks already committed on feat/E1: T1, T3; to run before it on resume: T2`]);
  assert.deepEqual(s.awaiting, [`${t4}no task of E1 is complete yet on feat/E1; marked by a stopped run, to rerun: T1, T2; to run before it on resume: T1, T2, T3`]);
  assert.deepEqual(s.committedWins, [`${t4}tasks already committed on feat/E1: T1; to run before it on resume: T2, T3`]);
  assert.deepEqual(s.two, [
    `${authorizeText('E1:T3@f', 'd3')}tasks already committed on feat/E1: T1; to run before it on resume: T2; each also awaits its own authorization: T5`,
    `${t4}tasks already committed on feat/E1: T1; to run before it on resume: T2; each also awaits its own authorization: T3, T5`,
  ]);
});

// ---- the finish-merge resume of a merge that deleted a test file (E64): test-extract removed --merge run for real
// makeInterruptedMerge with another merge: feat/E1 only deletes tests/x.test.mjs and, with `docs`, commits the spec and the plan, which
// declare the removed test when `declared`. tests/old.test.mjs stays as it is: the alert of its weakening would not be discounted.

function makeInterruptedRemoval({ docs = true, declared = true } = {}) {
  const repo = makeRunRepo();
  fs.writeFileSync(path.join(repo, 'tests', 'x.test.mjs'), "import test from 'node:test';\ntest('retired', () => {});\n");
  git(repo, 'add', '.');
  git(repo, 'commit', '-q', '-m', 'retired test');
  git(repo, 'branch', 'release/sample', 'main');
  git(repo, 'checkout', '-q', '-b', 'feat/E1', 'release/sample');
  git(repo, 'rm', '-q', 'tests/x.test.mjs');
  if (docs) {
    const dir = path.join(repo, 'docs', 'plans', 'x-E1');
    const removed = declared ? { removedTests: [{ file: 'tests/x.test.mjs', name: 'retired', why: 'retired on purpose' }] } : {};
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'spec.md'), dataDoc('Spec E1', { ...SPEC_OBJ, ...removed }));
    fs.writeFileSync(path.join(dir, 'plan.md'), dataDoc('Plan E1', { ...PLAN_OBJ, ...removed }));
    git(repo, 'add', 'docs/plans/x-E1');
  }
  git(repo, 'commit', '-q', '-m', 'E1 T1: retire');
  git(repo, 'checkout', '-q', 'release/sample');
  git(repo, 'merge', '-q', '--no-ff', 'feat/E1', '-m', 'merge: E1 in release/sample');
  const sha = git(repo, 'rev-parse', 'HEAD');
  git(repo, 'checkout', '-q', 'main');
  return { repo, sha };
}
const resumeRemoval = (repo) => runWorkflow(runArgs(repo), { gates: GATE_READ, 'review-log': RESUME_LOG, report: reportWriter(repo) });

pyTest('E64 AC1 resume covered: a deleted test file declared in removedTests and verified at the merge leaves the hard alerts, and the resume goes on to the post-merge', () => {
  const { repo, sha } = makeInterruptedRemoval();
  try {
    const r = resumeRemoval(repo);
    assert.equal(r.result.results.length, 1, JSON.stringify(r.result));
    const row = r.result.results[0];
    assert.equal(row.broken, false, JSON.stringify(r.result.operatorActions));
    assert.equal(row.merged, true, JSON.stringify(row));
    assert.deepEqual(row.concerns.filter((c) => c.includes('deleted test files')),
      [`resume: deleted test files declared in removedTests and verified at the merge ${sha}: tests/x.test.mjs`]);
    assert.ok(!roles(r.calls).includes('spec-author'), roles(r.calls).join('|'));
    assert.match(stateRow(repo), /^\| E1 \| on-branch \|/);
    const runs = removedRuns(r.procs);
    assert.equal(runs.length, 1, JSON.stringify(runs));
    assert.deepEqual(runs[0].slice(2, 5), ['removed', '--merge', sha]);
    assert.match(flag(runs[0], '--nonce'), /^[0-9a-f]{8}:E1:removed-merge$/);
    assert.deepEqual(['--spec', '--plan'].map((f) => flag(runs[0], f)), ['docs/plans/x-E1/spec.md', 'docs/plans/x-E1/plan.md']);
    assert.match(fwd(flag(runs[0], '--cwd')), /-wt\/_integracao$/);
  } finally {
    rmAll(repo);
  }
});

pyTest('E64 AC1 resume undeclared: the same deletion without removedTests in the spec and the plan of the merge stays broken', () => {
  const { repo, sha } = makeInterruptedRemoval({ declared: false });
  try {
    const r = resumeRemoval(repo);
    const row = r.result.results[0];
    assert.equal(row.broken, true, JSON.stringify(r.result));
    const act = r.result.operatorActions.find((a) => a.kind === 'merge-rejected');
    assert.ok(act.what.endsWith(`the merge ${sha} weakened the tests: deleted test files: tests/x.test.mjs; removed --merge verified deletedCovered: none`), act.what);
    assert.ok(!row.concerns.some((c) => c.includes('declared in removedTests and verified')), row.concerns.join('|'));
    assert.equal(removedRuns(r.procs).length, 1, JSON.stringify(removedRuns(r.procs)));
  } finally {
    rmAll(repo);
  }
});

pyTest('E64 AC1 resume wrong line: finish_block covers nothing from a signed line of another merge, or whose deletedCovered is not a list of strings', () => {
  const { canon, fnv1a } = loadPure();
  const sha = 'a'.repeat(40);
  const head = { tool: 'test-extract', command: 'removed', nonce: 'deadbeef:E1:removed-merge', merge: sha, verified: 1, deletedCovered: ['tests/x.test.mjs'], unverified: [], unverifiedCut: 0 };
  const signed = (over) => {
    const rest = { ...head, ...over };
    return JSON.stringify({ ...rest, digest: fnv1a(JSON.stringify(canon(rest))) });
  };
  // the first line is the one of this merge: it shows that the signature and the nonce of the others pass
  const lines = [{}, { merge: '0'.repeat(40) }, { deletedCovered: 'tests/x.test.mjs' }, { deletedCovered: ['tests/x.test.mjs', 1] }].map(signed);
  // every step of finish_block around the extractor is simulated: no repository is touched
  const snippet = [
    `ROOT = ${JSON.stringify(fwd(PLUGIN))}`,
    '_load_bridge(ROOT)',
    "R.root, R.run_tag, R.int_wt, R.test_integrity = ROOT, 'deadbeef', 'int-wt', 'program'",
    "R.integ_broken, R.baseline, R.accept_red, R.repo, R.wt = None, {}, False, 'repo', 'wt-root'",
    `LINES = json.loads(${JSON.stringify(JSON.stringify(lines))})`,
    '_real_cli = run_cli',
    'def run_cli(argv, *a, **kw):', // only the extractor is simulated: the pure block still runs in node
    "    if len(argv) > 2 and argv[2] == 'removed':",
    "        return {'exit': 0, 'stdout': LINES.pop(0), 'stderr': ''}",
    '    return _real_cli(argv, *a, **kw)',
    'def measure_integrity(*a):',
    "    return {'deletedTests': ['tests/x.test.mjs'], 'removedAsserts': 0, 'skipsAdded': 0, 'prodChanged': 0, 'assertsAdded': 0}",
    'async def _no_fixes(sha):',
    '    return None',
    'async def _post(sha, *a):',
    "    return {'post': sha}",
    'D = Deliverable.__new__(Deliverable)',
    "D.E, D.br, D.wt = 'E1', 'feat/E1', 'wt-root/E1'",
    "D.ap = {'spec': 'docs/plans/x-E1/spec.md', 'plan': 'docs/plans/x-E1/plan.md'}",
    "D.review_fixes_after_merge, D.post_merge = _no_fixes, _post",
    "D.mark_broken = lambda why, *a: {'broken': why}",
    'async def snip():',
    '    runs = []',
    '    for _ in range(len(LINES)):',
    "        D.out = {'concerns': []}",
    `        res = await D.finish_block(${JSON.stringify(sha)})`,
    "        runs.append({'res': res, 'concerns': D.out['concerns']})",
    "    return {'runs': runs, 'left': len(LINES)}",
  ].join('\n');
  const r = runWorkflow(undefined, {}, WORKFLOW, snippet);
  assert.equal(r.snip.left, 0, 'one extractor call per resume');
  const [own, ...others] = r.snip.runs;
  assert.deepEqual(own, { res: { post: sha }, concerns: [`resume: deleted test files declared in removedTests and verified at the merge ${sha}: tests/x.test.mjs`] });
  const refused = { res: { broken: `the merge ${sha} weakened the tests: deleted test files: tests/x.test.mjs; removed --merge not verified: wrong line` }, concerns: [] };
  assert.deepEqual(others, [refused, refused, refused]);
});

pyTest('E64 AC1 resume refused: a merge without the spec and the plan is refused by test-extract removed --merge and stays broken with its reason', () => {
  const { repo, sha } = makeInterruptedRemoval({ docs: false });
  try {
    const r = resumeRemoval(repo);
    const row = r.result.results[0];
    assert.equal(row.broken, true, JSON.stringify(r.result));
    const act = r.result.operatorActions.find((a) => a.kind === 'merge-rejected');
    assert.ok(act.what.endsWith(`the merge ${sha} weakened the tests: deleted test files: tests/x.test.mjs; removed --merge not verified: test-extract refused: spec ausente no merge`), act.what);
    assert.equal(removedRuns(r.procs).length, 1, JSON.stringify(removedRuns(r.procs)));
  } finally {
    rmAll(repo);
  }
});

// ---- the clause of removed tests in the reviews of the plan and of the branch (E64 AC3)

const SPEC_REMOVED = { file: 'tests/y.test.mjs', name: 'caso antigo', why: 'o caso não existe mais: a opção saiu' };
const planReviews = (calls) => calls.filter((c) => c.role === 'plan-review');
const CLAUSE = /\nremovedTests declared \((.*)\): check each entry against the diff; a test declared removed that was renamed, moved or still covers live behavior is a defeito\./;

pyTest('E64 AC3 clause declared: the removedTests of the spec followed by those of the plan are in the plan review and in every final reviewer, and green gates run no extractor', () => {
  const repo = makeRunRepo();
  try {
    const spec = dataDoc('Spec E1', { ...SPEC_OBJ, removedTests: [SPEC_REMOVED] });
    const implementer = [runResponses(repo).implementer[0], greenT2(path.join(`${repo}-wt`, 'E1'))];
    const r = runWorkflow(runArgs(repo), runResponses(repo, {
      ...planAnswers(repo, removingPlan()), 'spec-author': authorWrites(path.join(artDir(repo, 'E1'), 'spec.md'), spec), implementer,
    }));
    const row = r.result.results[0];
    assert.equal(row.merged, true, JSON.stringify(row));
    const plans = planReviews(r.calls).map((c) => c.prompt);
    const finals = finalCalls(r.calls).map((c) => stagePrompt(c.prompt));
    assert.equal(plans.length, 1, roles(r.calls).join('|'));
    assert.equal(finals.length, 2, 'E1 is CRITICAL: the correctness and the security lens');
    for (const text of [...plans, ...finals]) {
      assert.ok(text.includes('removedTests declared ('), text);
      const m = CLAUSE.exec(text);
      assert.ok(m, text);
      assert.deepEqual(JSON.parse(m[1]), [SPEC_REMOVED, RETIRED]);
      assert.ok(m[1].includes(SPEC_REMOVED.why), `the non-ASCII text is not escaped: ${m[1]}`);
    }
    for (const text of plans) {
      const [at, tasks, measure] = ['removedTests declared (', 'THE TASKS THE CODE ACTS ON', '\nMeasure:'].map((s) => text.indexOf(s));
      assert.ok(tasks >= 0 && measure >= 0, text);
      assert.ok(at > tasks && at < measure, `clause at ${at}, tasks at ${tasks}, Measure at ${measure}`);
    }
    for (const text of finals) {
      const [at, alerts] = ['removedTests declared (', '\nAlerts:'].map((s) => text.indexOf(s));
      assert.ok(alerts >= 0, text);
      assert.ok(at > alerts, `clause at ${at}, Alerts at ${alerts}`);
    }
    assert.ok(row.concerns.includes('removedTests declared, not needed'), row.concerns.join('|'));
    assert.deepEqual(removedRuns(r.procs), []);
  } finally {
    rmAll(repo);
  }
});

pyTest('E64 AC3 clause absent: without removedTests no review of the plan or of the branch carries the clause', () => {
  const repo = makeRunRepo();
  try {
    const r = runWorkflow(runArgs(repo), runResponses(repo));
    const reviews = [...planReviews(r.calls), ...finalCalls(r.calls)];
    assert.equal(reviews.length, 3, roles(r.calls).join('|'));
    for (const c of reviews) assert.ok(!c.prompt.includes('removedTests declared'), c.prompt);
  } finally {
    rmAll(repo);
  }
});

// ---- the fix of the plan updates the removedTests the reviews and the floor read (E70 AC4)
// floorResponses with one fix round of the plan: the review of the author's text fails, plan-fix saves `fixed`, the next review passes.

function planFixResponses(repo, authored, fixed) {
  return {
    ...floorResponses(repo, authored),
    'plan-review': [
      REVIEW_OK({ issues: [ISSUE('the removedTests of the plan are wrong')], measuredPlanBlob: gitBlob(authored) }),
      REVIEW_OK({ measuredPlanBlob: gitBlob(fixed) }),
    ],
    'plan-fix': { $effects: [{ write: path.join(artDir(repo, 'E1'), 'plan.md'), text: fixed }], $value: { ok: true } },
  };
}
const assertRetiredClause = (text) => {
  const m = CLAUSE.exec(text);
  assert.ok(m, text);
  assert.deepEqual(JSON.parse(m[1]), [RETIRED]);
};
const assertNoClause = (text) => assert.ok(!text.includes('removedTests declared'), text);

pyTest('E70 AC4 added: an entry added by the fix of the plan is in the next plan review and in every final reviewer, and discounts the floor of the branch gates', () => {
  const repo = makeFloorRepo();
  try {
    const r = runWorkflow(runArgs(repo, { config: TAP_CONFIG }), planFixResponses(repo, plan2Text(), removingPlan()));
    const row = r.result.results[0];
    const plans = planReviews(r.calls).map((c) => c.prompt);
    const finals = finalCalls(r.calls).map((c) => stagePrompt(c.prompt));
    assert.equal(plans.length, 2, `${roles(r.calls).join('|')} ${JSON.stringify(row)}`);
    assertNoClause(plans[0]);
    assertRetiredClause(plans[1]);
    assert.equal(finals.length, 2, `${roles(r.calls).join('|')} ${JSON.stringify(row)}`);
    for (const text of finals) assertRetiredClause(text);
    assert.equal(row.merged, true, JSON.stringify(row));
    assert.equal(removedRuns(r.procs).length, 1, JSON.stringify(removedRuns(r.procs)));
    const notes = row.concerns.filter((c) => c.includes('removed tests: '));
    assert.equal(notes.length, 1, row.concerns.join('|'));
    const m = /^removed tests: only the total fell: tests: baseline (\d+), branch (\d+), verified 1$/.exec(notes[0]);
    assert.ok(m, notes[0]);
    assert.equal(Number(m[2]), Number(m[1]) - 1, notes[0]);
    assert.ok(!roles(r.calls).some((x) => x === 'gates-fix' || x === 'merge-fix'), roles(r.calls).join('|'));
  } finally {
    rmAll(repo);
  }
});

pyTest('E70 AC4 removed: an entry removed by the fix of the plan leaves the next plan review and every final reviewer, and the floor stops with no extractor call', () => {
  const repo = makeFloorRepo();
  try {
    const r = runWorkflow(runArgs(repo, { config: TAP_CONFIG }), planFixResponses(repo, removingPlan(), plan2Text()));
    const row = r.result.results[0];
    const plans = planReviews(r.calls).map((c) => c.prompt);
    const finals = finalCalls(r.calls).map((c) => stagePrompt(c.prompt));
    assert.equal(plans.length, 2, `${roles(r.calls).join('|')} ${JSON.stringify(row)}`);
    assertRetiredClause(plans[0]);
    assertNoClause(plans[1]);
    assert.equal(finals.length, 2, `${roles(r.calls).join('|')} ${JSON.stringify(row)}`);
    for (const text of finals) assertNoClause(text);
    assert.equal(row.merged, false, JSON.stringify(row));
    assert.equal(row.failKind, 'conteudo', JSON.stringify(row));
    const m = /^only the total fell: tests: baseline (\d+), branch (\d+), /.exec(row.error);
    assert.ok(m, row.error);
    assert.equal(row.error, `${m[0]}verified 0 (none)${FLOOR_REFUSED}`);
    assert.equal(Number(m[2]), Number(m[1]) - 1, row.error);
    assert.deepEqual(removedRuns(r.procs), []);
    assert.ok(!roles(r.calls).includes('gates-fix'), roles(r.calls).join('|'));
    assert.ok(!isAncestor(repo, 'feat/E1', 'release/sample'));
  } finally {
    rmAll(repo);
  }
});
