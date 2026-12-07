// E119: what the release workflow shares with its child workflow of spec and plan, and the contract of the call between them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as shared from '../../../lib/release-shared.mjs';
import { embedFile } from '../../../scripts/embed.mjs';
import { exec, card, np, specWith } from './fixtures/flow-exec.mjs';
import { makeWorkflow } from './fixtures/workflow-stub.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const PARENT = join(HERE, 'roadmap-release.js');
const CHILD = join(HERE, 'release-specplan.js');
const lf = (path) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
const CHILD_NAME = 'productivity-tools:release-specplan';
const SHARED = [
  'hasBlq', 'isHard', 'nextTier', 'sameFinding', 'VERIFY_EXEC', 'parseVerifyTag', 'matchesCriterion', 'normalizePlanAc', 'SEV', 'blocking', 'fmt', 'compact', 'reviewTruth',
  'MODEL_RANK', 'maxModel', 'effortFor', 'runReviewLoop', 'repeatRule', 'commandKey', 'oneLine', 'shq', 'collapseWs', 'asList', 'skipReview', 'isPrematureRun', 'PREMATURE_FIX',
];

test('pos-2.15.0 T2.1: isPrematureRun is strictly boolean and PREMATURE_FIX is a non-empty string', () => {
  assert.equal(shared.isPrematureRun({ exit: -1, stdout: '' }), true);
  assert.equal(shared.isPrematureRun(null), false);
  assert.equal(shared.isPrematureRun({ exit: 0, stdout: '' }), false);
  assert.equal(shared.isPrematureRun({ exit: -1, stdout: 'x' }), false);
  assert.equal(typeof shared.PREMATURE_FIX, 'string');
  assert.ok(shared.PREMATURE_FIX.length > 0);
  assert.ok(!shared.PREMATURE_FIX.includes('no-bash'));
});

test('E119 T2: lib/release-shared.mjs exports exactly the declarations shared by the two workflows', () => {
  assert.deepEqual(Object.keys(shared).sort(), [...SHARED].sort());
});

test('E119 T2: the parent embeds lib/release-shared.mjs and the copy is current', () => {
  assert.ok(readFileSync(PARENT, 'utf8').includes('// <embed src="../../../lib/release-shared.mjs" exports="strip">'));
  assert.equal(embedFile(PARENT, { check: true }).stale, false);
});

// ---- E119 T4: the contract of workflow('productivity-tools:release-specplan', args)
const ARGS_KEYS = [
  'childOf', 'A', 'E', 'card', 'cardAc', 'cardRef', 'noteE', 'execNote', 'blqIds', 'nativeSpec', 'nativePlan', 'committedTasks', 'wt', 'br', 'WT', 'RM', 'AP', 'pluginRoot', 'TARGET',
  'NO_ASK', 'ONE_CMD', 'BASH_RUN', 'OWNER_DEC', 'DECIDE', 'TRAILER', 'briefC', 'briefCn', 'briefCs', 'RUN_TAG', 'LANG', 'TASK_LOCKS', 'MAXFIX', 'K0', 'keyWhy',
];
const RESULT_KEYS = [
  'failKind', 'msg', 'doNow', 'ops', 'reviews', 'concerns', 'acceptedRisks', 'human', 'specRef', 'specData', 'spec', 'plan', 'planLoad', 'rulings', 'decisions', 'committedTasks',
  'hasPlanFile', 'blob0', 'planBlobNow', 'specSkip', 'planSkip',
];

// Paths of every value that is undefined, own keys included: structuredClone keeps them, the real runtime was never probed on them.
const undefinedAt = (v, path = '$') => (v === undefined ? [path] : v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => undefinedAt(x, `${path}.${k}`)) : []);

const observed = async (arrange = {}) => {
  const seen = [];
  const x = await exec({ cards: [card('E1')], deliverables: ['E1'], ...arrange, workflowOpts: { onCall: (c) => seen.push(c) } });
  assert.equal(seen.length, 1, 'one child call per deliverable');
  assert.equal(seen[0].name, CHILD_NAME);
  assert.deepEqual(Object.keys(seen[0].args), ARGS_KEYS);
  assert.deepEqual(Object.keys(seen[0].result), RESULT_KEYS);
  assert.deepEqual(undefinedAt(seen[0].args, 'args'), []);
  assert.deepEqual(undefinedAt(seen[0].result, 'result'), []);
  return { ...x, args: seen[0].args, result: seen[0].result };
};
const nullKeys = (o) => Object.keys(o).filter((k) => o[k] === null);

test('E119 T4 R2: on the happy path the child receives the 34 fields and returns the 21, none undefined', async () => {
  const { r, args, result } = await observed();
  assert.equal(r.results[0].merged, true);
  assert.equal(args.keyWhy, '');
  assert.equal(args.childOf, 'release-workflow');
  assert.equal(args.noteE, null);
  assert.deepEqual(args.blqIds, []);
  assert.ok(!('runToken' in args.A));
  assert.deepEqual(nullKeys(result), ['failKind', 'msg', 'doNow', 'blob0']);
  assert.equal(result.specRef, 'docs/plans/x-E1/spec.md');
  assert.equal(result.spec.specPath, 'docs/plans/x-E1/spec.md');
  assert.equal(result.plan.planPath, 'docs/plans/x-E1/plan.md');
});

test('E119 T4 R2: a failure inside the child returns the same 21 fields, the phases it did not reach as null', async () => {
  const { r, result } = await observed({ over: (l) => (l === 'E1:spec' ? null : undefined) });
  assert.equal(r.results[0].failKind, 'infra');
  assert.equal(r.results[0].error, 'spec: null agent');
  assert.equal(result.failKind, 'infra');
  assert.equal(result.msg, 'spec: null agent');
  assert.deepEqual(nullKeys(result), ['doNow', 'specRef', 'specData', 'spec', 'plan', 'planLoad', 'rulings', 'decisions', 'committedTasks', 'hasPlanFile', 'blob0', 'planBlobNow', 'specSkip', 'planSkip']);
  assert.deepEqual([result.ops, result.reviews, result.concerns, result.acceptedRisks, result.human], [[], [], [], [], []]);
});

test('E119 T4 R2: optional fields the stages leave empty do not cross as undefined, and a stop sends its operator action to the parent', async () => {
  const soft = { severity: 'important', category: 'ambiente', description: 'slow machine' };
  const stop = specWith({ needsPerson: [np({ id: 'H1', what: 'key', blocking: true })] });
  const over = (l, p, o) => (l === 'E1:spec-review1' ? { issues: [soft], summary: '', headSha: 'a'.repeat(40), clean: true, commitsInRange: 1 } : stop(l, p, o));
  const { r, result } = await observed({ over });
  assert.equal(r.results[0].failKind, 'humano');
  assert.equal(result.ops.length, 1);
  assert.equal(result.ops[0][0], 'human-input');
  assert.deepEqual(result.acceptedRisks, [{ stage: 'spec', severity: 'important', category: 'ambiente', description: 'slow machine' }]);
  const act = r.operatorActions.find((a) => a.kind === 'human-input');
  assert.deepEqual([act.deliverable, act.resumeWith.notes.E1, act.resumeWith.deliverables], ['E1', '<owner answer>', ['E1']]);
  assert.deepEqual(r.results[0].acceptedRisks.map((x) => x.description), ['slow machine']);
});

test('E119 T4 C1: the child launched without the mark of its parent refuses and runs no agent', async () => {
  let calls = 0;
  const runtime = { agent: async () => { calls += 1; return null; }, parallel: async () => [], phase: () => {}, log: () => {}, budget: { total: null } };
  for (const args of [undefined, {}, { childOf: 'other' }]) {
    const out = await makeWorkflow(runtime)(CHILD_NAME, args);
    assert.deepEqual(Object.keys(out), ['status', 'error']);
    assert.equal(out.status, 'error');
    assert.match(out.error, /launch productivity-tools:release-workflow/);
  }
  assert.equal(calls, 0);
});

test('E119 T4 C2: a child that does not compile, throws or returns nothing ends the deliverable as an infra failure with the literal message', async () => {
  for (const [childSource, want] of [
    ['return (', /^spec and plan: workflow\('productivity-tools:release-specplan'\): SyntaxError: /],
    ["throw new Error('boom in the child')", /^spec and plan: boom in the child$/],
    ['return null', /^spec and plan: null child workflow$/],
  ]) {
    const { r, labels } = await exec({ cards: [card('E1')], deliverables: ['E1'], workflowOpts: { childSource } });
    assert.equal(r.results[0].failKind, 'infra', childSource);
    assert.match(r.results[0].error, want);
    assert.equal(r.results[0].merged, false);
    assert.ok(!labels.includes('E1:status-d'), 'nothing after the failed child');
  }
});

test('E119 T4 C2: the other deliverables go on after the child of one of them fails', async () => {
  const childSource = readFileSync(CHILD, 'utf8').replace('export const meta', "if (args.E === 'E1') throw new Error('boom')\nexport const meta");
  const { r } = await exec({ cards: [card('E1'), card('E2')], deliverables: ['E1', 'E2'], workflowOpts: { childSource } });
  assert.deepEqual(r.results.map((x) => [x.id, x.merged, x.failKind, x.error]), [['E1', false, 'infra', 'spec and plan: boom'], ['E2', true, undefined, undefined]]);
});

// ---- E119 T4: the child file
const oneLineOf = (text, start) => {
  const found = text.split('\n').filter((l) => l.startsWith(start));
  assert.equal(found.length, 1, start);
  return found[0];
};
const blockOf = (text, start, end) => {
  const lines = text.split('\n');
  const a = lines.findIndex((l) => l.startsWith(start));
  assert.notEqual(a, -1, start);
  const b = lines.findIndex((l, i) => i >= a && end.test(l));
  assert.notEqual(b, -1, start);
  return lines.slice(a, b + 1).join('\n');
};
const COPIES = ['const runPrompt = ', 'const copyFits = ', '  const CAP = ', 'const STR = ', 'const STRS = ', 'const HUMAN = ', 'const S_COMMITTED = ', 'const S_SPEC = ', 'const S_REVIEW = ', 'const S_PLANREVIEW = ', 'const S_RUN = '];

test('E119 T4: what the child copies from the parent is the same text in both files', () => {
  const [parent, child] = [lf(PARENT), lf(CHILD)];
  for (const start of COPIES) assert.equal(oneLineOf(child, start), oneLineOf(parent, start), start);
  for (const [start, end] of [['const readSlices = ', /^\}$/], ['const ISSUES = ', / required: \['severity', 'description'\] \} \}$/]])
    assert.equal(blockOf(child, start, end), blockOf(parent, start, end), start);
});

test('E119 T4: the child has no import and no nested workflow, its embeds are current and every model has an effort', () => {
  const child = lf(CHILD);
  assert.doesNotMatch(child, /^\s*import\b|\bimport\(/m);
  assert.doesNotMatch(child, /\bworkflow\(/);
  for (const src of ['release-shared', 'routing', 'plan-digest']) assert.ok(child.includes(`// <embed src="../../../lib/${src}.mjs" exports="strip">`), src);
  assert.equal(embedFile(CHILD, { check: true }).stale, false);
  const withModel = child.split('\n').filter((l) => /\bmodel: /.test(l));
  assert.ok(withModel.length >= 7, 'found the agent option objects');
  for (const l of withModel) assert.match(l, /model: [^}]*effort: /, l);
});

test('E119 T4: the stages of spec and plan live only in the child', () => {
  const [parent, child] = [lf(PARENT), lf(CHILD)];
  assert.equal(parent.split("workflow('productivity-tools:release-specplan', ").length - 1, 1);
  for (const mark of ['// ---------- Spec (native author', '// ---------- Plan (native author', '// <embed src="../../../lib/routing.mjs"', 'function checkSpecLoad(', 'function evidenceGaps(']) {
    assert.ok(child.includes(mark), mark);
    assert.ok(!parent.includes(mark), mark);
  }
});
