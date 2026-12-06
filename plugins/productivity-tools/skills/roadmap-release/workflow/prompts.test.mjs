import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadReleasePure } from './load-pure.mjs';
import { exec, card, gm } from './fixtures/flow-exec.mjs';

const P = loadReleasePure();
const ctx = {
  base: 'BASE RULES', envFacts: 'bash 5.2; node 22', baseline: 'unit: exit 0', E: 'E7', wt: '/wt/E7',
  planPath: 'docs/plan.md', specPath: 'docs/spec.md', start: 'abc123', locks: ['db'], round: 2, prev: '1. [critical/defeito] a.js bug',
  capture: { path: '/plug/scripts/capture.mjs', noncePrefix: 'ab12cd34:E7:T3:', task: 'E7-T3' },
};
const here = dirname(fileURLToPath(import.meta.url));
const childText = () => readFileSync(join(here, 'release-specplan.js'), 'utf8'); // the spec and plan stages (E119)
const reviewerAgent = () => readFileSync(join(here, '..', '..', '..', 'agents', 'task-reviewer.md'), 'utf8').replace(/\r\n/g, '\n');
const task = { n: 3, title: 'Add parser', files: ['src/p.js', 'src/p.test.js'], tier: 'haiku' };
const impl = { status: 'DONE', summary: 'done', checks: [{ command: 'npm test', output: '12 passing', exit: 0 }, { command: 'npm run lint', output: 'boom', exit: 1 }] };

test('E79 AC1: the final review reads the review package from the merged target tip, one file per lens', async () => {
  const tip = '7ab1e07ab1e0';
  const sync = (l) => (l === 'E1:sync' ? { ok: true, head: 'a2', conflictsResolved: 0, targetTip: tip, deltaFiles: [] } : undefined);
  for (const [critical, lenses] of [[false, ['all']], [true, ['correctness', 'security']]]) {
    const { calls } = await exec({ cards: [card('E1', { critical })], deliverables: ['E1'], over: sync });
    lenses.forEach((lens, i) => {
      const p = calls.find((c) => c.label === `E1:final-${i + 1}-r1`).prompt;
      assert.ok(p.includes(`Diff: node "/p/productivity-tools/scripts/review-package.mjs" "/wt/E1" ${tip} HEAD "/wt/_tmp/E1-final-${lens}.diff"\n`), p);
      assert.doesNotMatch(p, /diff \S+\.\.\.HEAD/);
    });
  }
});

test('E89 AC2: the worktree briefing names the gate results of the target BASE, never BASELINE', () => {
  const impPrompt = P.buildImplPrompt(ctx, task);
  for (const p of [P.briefing(ctx), impPrompt, P.buildTaskReviewPrompt(ctx, task, 'spec', impl)]) {
    assert.ok(!p.includes('BASELINE'), p);
    assert.ok(p.includes('BASE OF THE TARGET'), p);
  }
  assert.ok(impPrompt.includes('in the BASE of the target'), impPrompt);
  assert.ok(impPrompt.includes('(a failure is pre-existing only if it is listed here): unit: exit 0'), impPrompt);
  const agent = readFileSync(join(here, '..', '..', '..', 'agents', 'implementer.md'), 'utf8').replace(/\r\n/g, '\n');
  assert.ok(agent.includes("A failure is pre-existing only if the target's gate results in the briefing list it or the plan names it as expected."));
});

test('implementation prompt stops after the task and carries the measured environment', () => {
  const p = P.buildImplPrompt(ctx, task);
  assert.match(p, /STOP after this task/);
  assert.match(p, /bash 5\.2; node 22/);
  assert.match(p, /Task 3/);
  assert.match(p, /src\/p\.js, src\/p\.test\.js/);
  assert.match(p, /E7 T3:/);
  assert.match(p, /checks/);
  assert.match(p, /HOLD.*db/);
  assert.match(P.buildImplPrompt({ ...ctx, locks: [] }, task), /hold no lock/i);
});

test('review prompt hands the implementer checks (command, exit, output) to the reviewer', () => {
  for (const kind of ['spec', 'quality']) {
    const p = P.buildTaskReviewPrompt(ctx, task, kind, impl);
    assert.match(p, /npm test/);
    assert.match(p, /12 passing/);
    assert.match(p, /npm run lint/);
    assert.match(p, /exit 1/);
    assert.match(p, /abc123\.\.HEAD/);
    assert.match(p, /1\. \[critical\/defeito\] a\.js bug/);
  }
  assert.match(P.buildTaskReviewPrompt(ctx, task, 'spec', impl), /SPEC/i);
  assert.match(P.buildTaskReviewPrompt(ctx, task, 'quality', impl), /QUALITY/i);
  assert.match(P.buildTaskReviewPrompt(ctx, task, 'spec', { status: 'DONE', summary: 'x', checks: [] }), /no checks/i);
  assert.match(reviewerAgent(), /no checks/i);
  assert.match(P.buildTaskReviewPrompt(ctx, task, 'spec', impl), /Mode: spec/);
  assert.match(P.buildTaskReviewPrompt(ctx, task, 'quality', impl), /Mode: quality/);
});

test('reviewer model: opus by default for every task; implementer model comes from the route', () => {
  const r = (tier, effort, reviewTier) => ({ route: { tier, effort, reviewTier } });
  assert.equal(P.reviewModelFor(r('sonnet', 'medium', 'opus')), 'opus');
  assert.equal(P.reviewModelFor(r('sonnet', 'medium', 'sonnet')), 'opus');
  assert.equal(P.reviewModelFor(r('haiku', 'low', 'sonnet')), 'opus');
  assert.equal(P.reviewModelFor({}), 'opus');
  assert.equal(P.reviewModelFor(r('opus', 'medium', 'sonnet')), 'opus');
  assert.equal(P.reviewModelFor({ ...r('sonnet', 'medium', 'sonnet'), external: true }), 'opus');
  assert.equal(P.reviewModelFor({ ...r('sonnet', 'medium', 'sonnet'), external: false }), 'opus');
  assert.equal(P.reviewModelFor(null), 'opus');
  assert.equal(P.implModel(r('haiku', 'low', 'sonnet')), 'haiku');
  assert.equal(P.implModel(r('opus', 'medium', 'opus')), 'opus');
  assert.equal(P.implModel(r('fable', 'medium', 'sonnet')), 'sonnet');
  assert.equal(P.implModel({}), 'sonnet');
  assert.equal(P.implEffort(r('haiku', 'low', 'sonnet')), 'low');
  assert.equal(P.implEffort(r('sonnet', 'high', 'sonnet')), 'high');
  assert.equal(P.implEffort({}), 'medium');
  // E8 T6: a transcribed tier/reviewTier without route is no longer read for implModel; reviewModelFor defaults to opus
  assert.equal(P.implModel({ tier: 'haiku' }), 'sonnet');
  assert.equal(P.reviewModelFor({ tier: 'sonnet', reviewTier: 'sonnet' }), 'opus');

  // P1.1: opt-in routed review respects reviewTier for non-critical, non-gate, non-external, blast < 2 tasks
  assert.equal(P.reviewModelFor(r('sonnet', 'medium', 'sonnet'), { routed: true }), 'sonnet');
  assert.equal(P.reviewModelFor({ ...r('sonnet', 'medium', 'sonnet'), score: { blast: 1 } }, { routed: true }), 'sonnet');
  assert.equal(P.reviewModelFor({ ...r('sonnet', 'medium', 'sonnet'), score: { blast: 2 } }, { routed: true }), 'opus');
  assert.equal(P.reviewModelFor({ ...r('sonnet', 'medium', 'sonnet'), external: true }, { routed: true }), 'opus');
  assert.equal(P.reviewModelFor({ ...r('sonnet', 'medium', 'sonnet'), gate: true }, { routed: true }), 'opus');
  assert.equal(P.reviewModelFor({ route: { tier: 'sonnet', effort: 'medium', reviewTier: 'sonnet', gate: true } }, { routed: true }), 'opus');
  assert.equal(P.reviewModelFor(r('sonnet', 'medium', 'sonnet'), { routed: true, critical: true }), 'opus');
  assert.equal(P.reviewModelFor(r('sonnet', 'medium', 'opus'), { routed: true }), 'opus');

  // P1.3: taskWaves respects deps, shared files, shared locks, external isolation and maxPar
  const t = (n, extra = {}) => ({ n, deps: [], external: false, files: { create: [`s${n}.js`], modify: [], test: [`t${n}.test.js`] }, needsLock: [], ...extra });
  assert.deepEqual(P.taskWaves([t(1), t(2), t(3, { deps: [1] })], 3).map(w => w.map(x => x.n)), [[1, 2], [3]]);
  assert.deepEqual(P.taskWaves([t(1, { files: { modify: ['shared.js'] } }), t(2, { files: { create: ['shared.js'] } })], 3).map(w => w.map(x => x.n)), [[1], [2]]);
  assert.deepEqual(P.taskWaves([t(1, { needsLock: ['db'] }), t(2, { needsLock: ['db'] })], 3).map(w => w.map(x => x.n)), [[1], [2]]);
  assert.deepEqual(P.taskWaves([t(1), t(2, { external: true }), t(3)], 3).map(w => w.map(x => x.n)), [[1, 3], [2]]);
  assert.deepEqual(P.taskWaves([t(1), t(2), t(3)], 2).map(w => w.map(x => x.n)), [[1, 2], [3]]);
  assert.deepEqual(P.taskWaves([t(1, { writes: ['data'] }), t(2, { writes: ['data/x.json'] })], 3).map(w => w.map(x => x.n)), [[1], [2]]);
  assert.deepEqual(P.taskWaves([t(1, { files: ['./src/a.js'] }), t(2, { files: ['src\\a.js'] })], 3).map(w => w.map(x => x.n)), [[1], [2]]);
  assert.deepEqual(P.taskWaves([t(1, { writes: ['data'] }), t(2, { writes: ['data2/x.json'] })], 3).map(w => w.map(x => x.n)), [[1, 2]]);
});

test('issue helpers: blocking, fmt, compact, reviewTruth', () => {
  const r = { issues: [{ severity: 'critical', category: 'defeito', description: 'd', file: 'f.js' }, { severity: 'minor', description: 'm' }], clean: true, commitsInRange: 1 };
  assert.equal(P.blocking(r).length, 1);
  assert.equal(P.blocking(null).length, 0);
  assert.equal(P.fmt(P.blocking(r)), '1. [critical/defeito] f.js d');
  assert.deepEqual(P.compact(r.issues).minor, 1);
  assert.equal(P.reviewTruth(r, 1, 'x').length, 1);
  const bad = P.reviewTruth({ issues: [], clean: false, commitsInRange: 0 }, 1, 'range');
  assert.equal(bad.length, 2);
  assert.ok(bad.every(i => i.severity === 'critical' && i.category === 'defeito'));
  assert.equal(P.reviewTruth({ issues: [], clean: true, commitsInRange: 0 }, 0, 'x').length, 0);
});

test('criteriaOpen lists criteria with no executable evidence', () => {
  const cardAc = [
    { id: 'A1', text: 'a', tag: { kind: 'test', evidence: 'npm test' } },
    { id: 'A2', text: 'b', tag: { kind: 'human', evidence: 'Ana' } },
    { id: 'A3', text: 'c', tag: null },
    { id: 'A4', text: 'd', tag: null },
  ];
  const planAc = [
    { ac: 'A1', kind: 'test', command: 'npm test' },
    { ac: 'A2', kind: 'human' },
    { ac: 'A3', kind: 'blocked', blq: 'BLQ-1' },
    { ac: 'A4', kind: 'smoke', command: 'x' },
  ];
  assert.deepEqual(P.criteriaOpen(cardAc, planAc), [{ ac: 'A2', kind: 'human', blq: undefined }, { ac: 'A3', kind: 'blocked', blq: 'BLQ-1' }]);
});

test('workflow script has no project-specific terms and no nondeterministic calls', () => {
  for (const src of [readFileSync(join(here, 'roadmap-release.js'), 'utf8'), childText()]) {
    assert.doesNotMatch(src, /supabase|\bdeno\b|\bRLS\b|docker|\budv\b|estado-atual/i);
    assert.doesNotMatch(src, /Date\.now\(|Math\.random\(|new Date\(\)|^import /m);
  }
});

test('criteriaOpen: a human/blocked tag or row always opens the criterion', () => {
  const t = (kind, evidence = 'x', blq) => ({ kind, evidence, ...(blq ? { blq } : {}) });
  assert.deepEqual(P.criteriaOpen([{ id: 'A1', tag: t('human') }], [{ ac: 'A1', kind: 'test', command: 'x' }]), [{ ac: 'A1', kind: 'human', blq: undefined }]);
  assert.deepEqual(P.criteriaOpen([{ id: 'A1', tag: t('blocked', 'k', 'BLQ-2') }], [{ ac: 'A1', kind: 'test', command: 'x' }]), [{ ac: 'A1', kind: 'blocked', blq: 'BLQ-2' }]);
  assert.deepEqual(P.criteriaOpen([{ id: 'A1', tag: null }], [{ ac: 'A1', kind: 'test', command: 'x' }, { ac: 'A1', kind: 'human' }]), [{ ac: 'A1', kind: 'human', blq: undefined }]);
  assert.deepEqual(P.criteriaOpen([], [{ ac: 'A9', kind: 'human' }, { ac: 'A8', kind: 'blocked', blq: 'BLQ-1' }, { ac: 'A7', kind: 'test', command: 'x' }]),
    [{ ac: 'A9', kind: 'human', blq: undefined }, { ac: 'A8', kind: 'blocked', blq: 'BLQ-1' }]);
  assert.equal(P.criteriaOpen([{ id: 'A1', tag: null }], [{ ac: 'A1', kind: 'human' }, { ac: 'A1', kind: 'human' }]).length, 1);
});

test('evidenceGaps: a plan row cannot replace a human/blocked tag with another kind', () => {
  const tg = (kind, evidence, blq) => ({ kind, evidence, ...(blq ? { blq } : {}) });
  const g = P.evidenceGaps([{ id: 'A1', text: 't', tag: tg('human', 'Ana') }], [{ ac: 'A1', kind: 'test', command: 'x' }], new Set());
  assert.equal(g.length, 1);
  assert.deepEqual(P.evidenceGaps([{ id: 'A1', text: 't', tag: tg('human', 'Ana') }], [{ ac: 'A1', kind: 'human' }], new Set()), []);
  assert.equal(P.evidenceGaps([{ id: 'A1', text: 't', tag: tg('blocked', 'k', 'BLQ-1') }], [{ ac: 'A1', kind: 'test', command: 'x' }], new Set(['BLQ-1'])).length, 1);
});

test('fmtChecks keeps the tail of long output; review prompt tells reviewers about locks and exact repeats', () => {
  const out = 'HEAD'.padEnd(5000, '.') + 'FAILURE-AT-THE-END';
  const p = P.buildTaskReviewPrompt(ctx, task, 'quality', { status: 'DONE', summary: 's', checks: [{ command: 'c', output: out, exit: 1 }] });
  assert.match(p, /FAILURE-AT-THE-END/);
  assert.doesNotMatch(p, /HEAD\.\.\./);
  assert.match(reviewerAgent(), /shared lock/i);
  assert.match(reviewerAgent(), /exact same `?file`? and `?description`?/i);
  assert.match(P.repeatRule(), /exact same/);
});

const mkEnv = (over = {}) => ({ maxFix: 2, blqIds: new Set(), reviews: [], concerns: [], acceptRisks() {}, ...over });
const bug = { severity: 'critical', category: 'defeito', description: 'same bug', file: 'a.js' };
const rev = (issues = [bug]) => ({ issues, headSha: 'h', clean: true, commitsInRange: 1 });

test('reviewLoop escalates haiku -> sonnet -> opus on a repeated finding and gets one extra round', async () => {
  const tiers = [];
  const res = await P.runReviewLoop(mkEnv(), 'T1:spec', async () => rev(), async (iss, k, tier) => { tiers.push(tier); return { status: 'DONE' }; }, r => r.issues, { tier: 'haiku', reviewModel: 'sonnet' });
  assert.deepEqual(tiers, ['haiku', 'sonnet', 'opus']);
  assert.equal(res.ok, false);
  assert.match(res.msg, /reappeared after a fix at opus/);
  assert.equal(res.kind, 'conteudo');
});

test('reviewLoop with a fixer already at opus stops on the first repeat; decisao kind is kept', async () => {
  const env = mkEnv();
  const d = { severity: 'critical', category: 'decisao', description: 'breaks DEC-1', file: 'p.md' };
  const res = await P.runReviewLoop(env, 'spec', async () => rev([d]), async () => ({ status: 'DONE' }), r => r.issues, { tier: 'opus', reviewModel: 'opus' });
  assert.equal(res.ok, false);
  assert.equal(res.kind, 'decisao');
  assert.equal(env.reviews.length, 1);
  assert.deepEqual(env.reviews[0].rounds.map(x => x.fixTier), [null, 'opus']);
});

test('reviewLoop passes when the fix resolves it, logs rounds with models, and logs early exits', async () => {
  const env = mkEnv();
  let n = 0;
  const ok = await P.runReviewLoop(env, 's', async () => rev(n++ ? [] : [bug]), async () => ({ status: 'DONE' }), r => r.issues, { tier: 'sonnet', reviewModel: 'opus' });
  assert.equal(ok.ok, true);
  assert.deepEqual(env.reviews[0].rounds, [{ round: 1, reviewModel: 'opus', fixTier: null }, { round: 2, reviewModel: 'opus', fixTier: 'sonnet' }]);
  for (const [fix, kind] of [[async () => null, 'infra'], [async () => ({ status: 'BLOCKED', summary: 'x' }), 'conteudo']]) {
    const e = mkEnv();
    const r = await P.runReviewLoop(e, 's', async () => rev(), fix, r => r.issues, { tier: 'sonnet' });
    assert.equal(r.kind, kind);
    assert.equal(e.reviews.length, 1, 'early exit is logged');
  }
  const e2 = mkEnv();
  const nr = await P.runReviewLoop(e2, 's', async () => null, async () => ({}), r => r.issues, {});
  assert.equal(nr.kind, 'infra');
  assert.equal(e2.reviews.length, 1);
});

test('reviewLoop with maxFix 0 never fixes', async () => {
  let fixed = 0;
  const res = await P.runReviewLoop(mkEnv({ maxFix: 0 }), 's', async () => rev(), async () => { fixed++; return {}; }, r => r.issues, { tier: 'haiku' });
  assert.equal(fixed, 0);
  assert.equal(res.ok, false);
});

const closedRoundTrip = (back) => {
  const f1 = { id: 'ISS-1', severity: 'critical', category: 'defeito', description: 'first wording', file: 'a.js' };
  const f2 = { id: 'ISS-2', severity: 'critical', category: 'defeito', description: 'other bug', file: 'b.js' };
  let r = 0;
  return P.runReviewLoop(
    mkEnv({ maxFix: 3 }),
    'T1:spec',
    async () => (++r === 1 ? rev([f1]) : r === 2 ? rev([f2]) : rev([back(f1)])),
    async () => ({ status: 'DONE' }),
    (x) => x.issues,
    { tier: 'sonnet', byId: true }
  );
};

test('review loop does not halt when a closed finding returns as non-hard', async () => {
  for (const category of ['ambiente', 'fora-do-escopo', 'pelo-plano']) {
    const res = await closedRoundTrip(f => ({ ...f, severity: 'important', category, description: 'reworded wording', file: 'c.js' }));
    assert.equal(res.ok, true, category);
    assert.doesNotMatch(res.msg || '', /regression/, category);
  }
});

test('review loop still halts when a closed hard finding returns', async () => {
  const res = await closedRoundTrip(f => ({ ...f, description: 'reworded wording', file: 'c.js' }));
  assert.equal(res.ok, false);
  assert.match(res.msg, /regression after fix 2/);
});

test('buildImplPrompt forbids external effects outside an authorized task and, for an authorized one, carries the dedupe note', () => {
  assert.match(P.buildImplPrompt(ctx, task), /Do NOT perform any external effect/);
  const p = P.buildImplPrompt({ ...ctx, authorizedExternal: true }, { ...task, external: true, externalDedupe: 'checks outbox.log first' });
  assert.match(p, /AUTHORIZED/);
  assert.match(p, /checks outbox\.log first/);
  assert.doesNotMatch(p, /Do NOT perform/);
});

test('minor 1: externalNote says the person authorized it and that no humanInput should ask for it', () => {
  const n = P.externalNote(true, { externalDedupe: 'x' });
  assert.match(n, /the person AUTHORIZED/);
  assert.match(n, /already given/);
});

test('minor 3: the reviewer does not re-run a check with an external effect', () => {
  assert.match(reviewerAgent(), /do not re-run a check with an external effect/i);
});

test('AC5: task review prompts cite no superpowers and forbid asking', () => {
  const agentText = reviewerAgent();
  const script = readFileSync(join(here, 'roadmap-release.js'), 'utf8').replace(/\r\n/g, '\n');
  const noAsk = script.match(/const NO_ASK = '([^']*)'/)[1];
  const fm = agentText.match(/^---\n([\s\S]*?)\n---\n/)[1];
  assert.match(fm, /^name: task-reviewer$/m);
  assert.match(fm, /^description: .*never asks the person.*\bread/im);
  assert.match(fm, /^tools: Read, Grep, Glob, Bash$/m);
  assert.doesNotMatch(fm, /^(model|effort):/m);
  assert.doesNotMatch(agentText, /superpowers/i);
  assert.ok(agentText.includes(noAsk), 'NO_ASK sentence is in the agent body');
  assert.doesNotMatch(script, /superpowers/i);
  const lines = script.split('\n').filter(l => l.includes('schema: S_TASKREVIEW'));
  assert.equal(lines.length, 1);
  assert.match(lines[0], /^const revAgent = /);
  assert.match(lines[0], /agentType: 'productivity-tools:task-reviewer'/);
  for (const kind of ['spec', 'quality']) {
    const p = P.buildTaskReviewPrompt(ctx, task, kind, impl);
    assert.ok(p.startsWith(ctx.base), `${kind} prompt opens with the briefing`);
    assert.doesNotMatch(p, /superpowers/i);
  }
  const restricted = { ...ctx, taskReview: { restricted: true }, was: { iss: [{ severity: 'critical', category: 'defeito', id: 'F1', file: 'a.js', description: 'bug' }], head: 'h1' }, pluginRoot: '/plug', diffPath: '/wt/_tmp/x.diff' };
  for (const c of [restricted, { ...restricted, taskReview: undefined }]) {
    const p = P.buildTaskReviewPrompt(c, task, 'spec', impl);
    assert.ok(p.startsWith(ctx.base), 'restricted prompt opens with the briefing');
    assert.doesNotMatch(p, /superpowers/i);
    assert.equal(/Mode: restricted/.test(p), !!c.taskReview);
  }
  // E21 T9: the generic labels live in the agent; the prompt keeps only the data.
  const how = (agentText.match(/## Reading the prompt\n([\s\S]*?)(?=\n## |$)/) || [])[1] || '';
  assert.match(how, /`Mode:`/);
  assert.match(how, /`Range:`[^\n]*package[^\n]*start of the task[^\n]*`restricted`[^\n]*previous round/i);
  assert.doesNotMatch(how, /`Range:`[^\n]*log -p/);
  assert.match(how, /`Measure:`[^\n]*`headSha`[^\n]*`clean`[^\n]*`commitsInRange`/);
  assert.match(how, /implementer's checks/i);
  assert.match(how, /previous round/i);
  const withPrev = { ...ctx, prev: '1. [critical/defeito] a.js [F1] bug' };
  const rw = { ...restricted, prev: withPrev.prev };
  const packaged = { ...withPrev, pluginRoot: '/plug', diffPath: '/wt/_tmp/x.diff' };
  const whole = /node "\/plug\/scripts\/review-package\.mjs" "\/wt\/E7" abc123 HEAD "\/wt\/_tmp\/x\.diff"/;
  // A context without diffPath (the measure harness) keeps the raw range.
  assert.match(P.buildTaskReviewPrompt(withPrev, task, 'spec', impl), /git -C "\/wt\/E7" log -p abc123\.\.HEAD/);
  for (const kind of ['spec', 'quality']) assert.doesNotMatch(P.buildTaskReviewPrompt(packaged, task, kind, impl), /log -p/);
  const shown = [
    [P.buildTaskReviewPrompt(packaged, task, 'spec', impl), whole],
    [P.buildTaskReviewPrompt(packaged, task, 'quality', impl), whole],
    [P.buildTaskReviewPrompt(rw, task, 'spec', impl), /node "\/plug\/scripts\/review-package\.mjs" "\/wt\/E7" h1 HEAD "\/wt\/_tmp\/x\.diff"/],
  ];
  for (const [p, range] of shown) {
    assert.match(p, range);
    assert.match(p, /12 passing/);
    assert.match(p, /\[F1\] bug/);
    assert.match(p, /rev-list --count abc123\.\.HEAD/);
    assert.doesNotMatch(p, /IMPLEMENTER'S CHECKS/);
    assert.doesNotMatch(p, /Issues from the previous round/);
  }
});

test('effortFor: haiku low, sonnet and opus medium', () => {
  assert.equal(P.effortFor('haiku'), 'low');
  assert.equal(P.effortFor('sonnet'), 'medium');
  assert.equal(P.effortFor('opus'), 'medium');
});

test('reviewLoop re-reviews an escalated fix at the larger of reviewer model and fix tier', async () => {
  const env = mkEnv();
  const seen = [];
  const res = await P.runReviewLoop(env, 'T1:spec', async (round, prev, m) => { seen.push(m); return rev(); }, async () => ({ status: 'DONE' }), r => r.issues, { tier: 'sonnet', reviewModel: 'sonnet' });
  assert.equal(res.ok, false);
  // round 1 has no override; re-review after the sonnet fix stays sonnet; after the opus fix it is opus
  assert.deepEqual(seen, [undefined, 'sonnet', 'opus']);
  assert.deepEqual(env.reviews[0].rounds.map(x => x.reviewModel), ['sonnet', 'sonnet', 'opus']);
  const hi = []; // an opus reviewer is never lowered by a sonnet fix
  await P.runReviewLoop(mkEnv(), 's', async (r, p, m) => { hi.push(m); return rev(hi.length > 1 ? [] : [bug]); }, async () => ({ status: 'DONE' }), r => r.issues, { tier: 'sonnet', reviewModel: 'opus' });
  assert.deepEqual(hi, [undefined, 'opus']);
});

test('every agent call that passes a model also passes an explicit effort', () => {
  const src = [readFileSync(join(here, 'roadmap-release.js'), 'utf8'), childText()].join('\n').split(/\r?\n/);
  const withModel = src.map((l, i) => [i + 1, l]).filter(([, l]) => /\bmodel: /.test(l));
  assert.ok(withModel.length >= 40, 'found the agent option objects');
  for (const [n, l] of withModel) assert.match(l, /model: [^}]*effort: /, 'line ' + n + ' has model without effort');
  assert.equal(src.join('\n').match(/effort: 'high'/g).length, 4);
});

test('an external effect the card requires is a plan task: common rule, plan prompt and plan review say so', () => {
  const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'roadmap-release.js'), 'utf8');
  const child = childText();
  assert.match(src, /the workflow asks the person for it when it reaches a plan task or an acceptance-evidence row declared external\. Open roadmap blockers/);
  assert.equal(((src + child).match(/- Delivery: there is no other delivery stage, so an external effect the card or the spec requires is performed by an external task of the plan \(an external evidence row may check that effect, never replaces the task\)\./g) || []).length, 2, 'spec and plan prompts');
  assert.match(child, /Blocks:[^\n]*a design or autonomous decision that leaves an external effect the card requires to the workflow, the operator or a later stage instead of a task of the plan, except merging the target into the integration branch and pushing it, which are the owner's \(a criterion that needs them is a human act\) \(defeito\); a design or autonomous decision that has a task/);
  assert.match(child, /Every external effect the card or the spec requires is a task of the plan with \\`external: true\\`, except merging the target[^;]*; "not a task of this plan" does not apply to it/);
  assert.match(child, /Blocks \(defeito\):[^\n]*an external effect that the card or the spec requires \(a delivery, a send, a deploy\) and that no task declared external performs/);
  assert.doesNotMatch(src, /the workflow asks the person for it\. Open roadmap blockers/);
});

test('reviews block a task or effect run after the merge; the briefing says the integration worktree runs only the workflow stages', () => {
  const src = childText();
  assert.match(src, /Blocks \(defeito\):[^\n]*a task of the plan, or an external effect, marked to run after the merge, in the integration worktree or in the target \(defeito, critical\)/);
  assert.match(src, /Blocks:[^\n]*a design or autonomous decision that has a task of the plan, or an external effect of the design, run after the merge, in the integration worktree or in the target \(defeito\)/);
  assert.match(src, /no task of the plan runs in the integration worktree \(the workflow's own merge, post-merge gates and docs stages run there\)/);
});

test('externalNote: an authorized external task runs in the deliverable worktree, only reads before the effect, and fixtures are allowed', () => {
  const p = P.buildImplPrompt({ ...ctx, authorizedExternal: true }, { ...task, external: true, externalDedupe: 'checks outbox.log first' });
  assert.match(p, /deliverable worktree/);
  assert.match(p, /only read \(the duplicate check is a read\); never run the effect command itself, nor a script that runs it against the real target/);
  assert.match(p, /Tests on a fixture or a fake target are not the effect/);
  assert.doesNotMatch(p, /any part of it/);
});

test('E57: an authorized external task gets the definition of the effect and no test-first order', () => {
  const build = (testFirst) => P.buildImplPrompt({ ...ctx, authorizedExternal: true }, { ...task, external: true, externalDedupe: 'checks outbox.log first', testFirst });
  const effect = /The effect is what the task changes or sends outside the branch/;
  const p = build(true);
  assert.doesNotMatch(p, /test-first task/);
  assert.match(p, effect);
  assert.match(p, /Never repeat it, not even to confirm or after a failure \(then return NEEDS_HUMAN\)/);
  const ex = build({ exempt: 'only the effect' });
  assert.match(ex, /This task is exempt from test-first: only the effect/);
  assert.match(ex, effect);
  assert.doesNotMatch(ex, /test-first task/);
});

test('SKILL.md: the authorization message names the git show; the resume takes the items from the operator actions; reportPath null is handled', () => {
  const skill = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'SKILL.md'), 'utf8');
  assert.match(skill, /End the authorization message with one sentence, in the person's language, that names the exact command with the real values/);
  assert.match(skill, /are the union of the `resumeWith` of the authorized `authorize-external` actions, never taken from a summary/);
  assert.doesNotMatch(skill, /Resume args/);
  assert.match(skill, /While the Workflow result is still in this conversation it is the source and the report .{0,80}only a check: if they diverge, resume with the result and report the divergence\. After a compaction the report is the source\./);
  assert.match(skill, /With no source \(the report unavailable although `reportPath` was not null, or `reportPath` null and the result out of context\), resume with the short items the person approved by name \(`E<n>:T<m>`, `E<n>:AC<k>`, `gate:<id>`, `checkout:<target>`\), which bind to the current plan on first use/);
  assert.match(skill, /When `reportPath` is null, leave that sentence out/);
  assert.doesNotMatch(skill, /ask again\. When|compaction\), ask again/);
});

test('AC3: implementer and fixer prompts cite no superpowers and forbid asking', () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const agent = readFileSync(join(here, '..', '..', '..', 'agents', 'implementer.md'), 'utf8').replace(/\r\n/g, '\n');
  const src = readFileSync(join(here, 'roadmap-release.js'), 'utf8');
  const noAsk = src.match(/const NO_ASK = '([^']*)'/)[1];
  const fm = agent.match(/^---\n([\s\S]*?)\n---\n/);
  assert.ok(fm, 'frontmatter present');
  const body = agent.slice(fm[0].length);
  assert.match(fm[1], /^name: implementer$/m);
  assert.match(fm[1], /^description: .*never asks the person/mi);
  assert.match(fm[1], /^tools: Read, Grep, Glob, Bash, Write, Edit$/m);
  assert.doesNotMatch(fm[1], /^(model|effort):/m);
  assert.doesNotMatch(body, /superpowers/i);
  assert.ok(body.includes(noAsk), 'body carries NO_ASK literally');

  // Second part: the six implementation and fix calls go through implAgent.
  assert.doesNotMatch(src, /superpowers/i);
  assert.equal(src.split('schema: S_IMPL').length - 1, 1, 'schema: S_IMPL appears once');
  const defLine = src.split('\n').find((l) => l.includes('schema: S_IMPL'));
  assert.match(defLine, /^const implAgent = /);
  assert.ok(defLine.includes("agentType: 'productivity-tools:implementer'"));
  const chunks = src.split('implAgent(').slice(1);
  assert.equal(chunks.length, 6, 'six calls');
  const labels = [/-fix/, /final-fix/, /gates-fix/, /merge-fix/, /delta-fix/];
  const calls = chunks.map((c) => c.slice(0, 2000));
  for (const re of labels) {
    assert.ok(calls.some((c) => re.test(c)), `a call carries ${re}`);
  }
  assert.ok(calls.some((c) => c.startsWith('buildImplPrompt(')));
  assert.match(src, /const runImpl = label => withLocks\(locks, \(\) => implAgent\(buildImplPrompt\(/);
  assert.ok(src.includes("runImpl(`${E}:t${t.n}:impl`)"), 'the task implementation goes through runImpl with its label');
  assert.equal(calls.filter((c) => c.startsWith('`${C()}')).length, 4);
  assert.equal(calls.filter((c) => c.startsWith('`${Cn()}')).length, 1);
  assert.ok(!P.buildImplPrompt(ctx, task).includes(noAsk), 'the implementer prompt leaves NO_ASK to the agent file');
  const ti = P.buildImplPrompt(ctx, { ...task, testFirst: true });
  assert.match(ti, /test-first task/);
  const ex = P.buildImplPrompt(ctx, { ...task, testFirst: { exempt: 'only docs' } });
  assert.match(ex, /exempt from test-first: only docs/);
  assert.doesNotMatch(ex, /test-first task/);
  const plain = P.buildImplPrompt(ctx, task);
  assert.doesNotMatch(plain, /test-first|exempt/i);
});

test('implementer.md carries the checks contract: identical command, verbatim output, humanInputs limit', () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const agent = readFileSync(join(here, '..', '..', '..', 'agents', 'implementer.md'), 'utf8').replace(/\r\n/g, '\n');
  assert.match(agent, /`command` is the exact literal string that was run/);
  assert.match(agent, /identical string, character for character/);
  assert.match(agent, /No annotation, no "before\/after", no cwd note/);
  assert.match(agent, /never in `command`/);
  assert.match(agent, /`output` quotes the real output verbatim/);
  assert.match(agent, /marked with `\[\.\.\.\]`/);
  assert.match(agent, /Never reword/);
  assert.match(agent, /alone in its own call, in both modes/);
  assert.match(agent, /is not a check: run the command again alone/);
  assert.match(agent, /two separate calls of the same plain command/);
  assert.match(agent, /`humanInputs` is only for what truly needs a person: credentials, an external effect, or a product decision the spec cannot answer/);
  assert.match(agent, /technical disagreement/);
  assert.match(agent, /Never `git add -A`/);
});

test('AC4: the final review and verification prompts cite no superpowers and forbid asking', () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const read = (name) => readFileSync(join(here, '..', '..', '..', 'agents', name), 'utf8').replace(/\r\n/g, '\n');
  const src = readFileSync(join(here, 'roadmap-release.js'), 'utf8').replace(/\r\n/g, '\n');
  const noAsk = src.match(/const NO_ASK = '([^']*)'/)[1];
  const front = (text) => text.match(/^---\n([\s\S]*?)\n---\n/)[1];

  const fr = read('final-reviewer.md');
  const frFm = front(fr);
  assert.match(frFm, /^name: final-reviewer$/m);
  assert.match(frFm, /^description: .*never asks the person.*only reads/im);
  assert.match(frFm, /^tools: Read, Grep, Glob, Bash$/m);
  assert.doesNotMatch(frFm, /^(model|effort):/m);
  assert.ok(fr.includes(noAsk), 'final-reviewer body carries NO_ASK literally');
  assert.match(fr, /^## Review mode$/m);
  assert.match(fr, /^## Verify mode$/m);
  assert.match(fr, /`Mode: review, lens: <key>`/);
  assert.match(fr, /`Mode: verify\.`/);

  const ti = read('test-integrity.md');
  const tiFm = front(ti);
  assert.match(tiFm, /^name: test-integrity$/m);
  assert.match(tiFm, /^tools: Read, Write, Bash$/m);
  assert.doesNotMatch(tiFm, /^(model|effort):/m);
  assert.ok(ti.includes(noAsk), 'test-integrity body carries NO_ASK literally');

  for (const text of [fr, ti, src]) assert.doesNotMatch(text, /superpowers/i);

  assert.ok(src.includes("FRA = { agentType: 'productivity-tools:final-reviewer', phase: 'Final review', model: 'opus', effort: 'high' }"));
  assert.match(src, /const COMMON_BASE = `[\s\S]*?Asking the user is FORBIDDEN/);
  const finalCalls = src.split('agent(`').slice(1).map((c) => c.slice(0, 700)).filter((c) => /label: `\$\{E\}:final-/.test(c));
  assert.equal(finalCalls.length, 2, 'one review call and one verify call');
  for (const c of finalCalls) {
    assert.ok(c.startsWith('${C()}'), 'the final call opens with the briefing');
    assert.match(c, /\.\.\.FRA/);
  }
});

test('task-reviewer states the resumed-task exemption affirmatively, before the no-checks defect rule', () => {
  const t = reviewerAgent();
  const resumed = t.search(/^- Resumed task \(the summary says it was resumed from a previous run\): missing check output is never a finding/m);
  const defect = t.search(/^- Otherwise, when the prompt reports no checks \(`\(no checks reported\)`\)/m);
  assert.ok(resumed >= 0, 'affirmative resumed rule exists');
  assert.match(t, /^- Resumed task .*except those the rule above tells you not to re-run \(shared lock, external effect\)/m, 'resumed rule keeps the lock and external-effect ban');
  assert.ok(defect >= 0, 'no-checks defect rule starts with Otherwise');
  assert.ok(resumed < defect, 'resumed rule precedes the defect rule');
  assert.match(t, /run the task's verification commands from the plan yourself and judge by their result/);
});

test('DEC-715: script-runner agent and runPrompt: answer only after the Bash result, never with the call, never a placeholder', () => {
  const agent = readFileSync(join(here, '..', '..', '..', 'agents', 'script-runner.md'), 'utf8').replace(/\r\n/g, '\n');
  const src = readFileSync(join(here, 'roadmap-release.js'), 'utf8');
  const rp = src.match(/const runPrompt = .*/)[1 - 1];
  for (const t of [agent, rp]) {
    assert.match(t, /after the Bash result has arrived/);
    assert.match(t, /never in the same message as the Bash call/);
    assert.match(t, /never a placeholder/i);
  }
});

test('2.0.1 AC3: the task implementation prompt names the absolute worktree first and forbids relative paths, cd and &&', () => {
  const p = P.buildImplPrompt(ctx, task);
  const w = p.indexOf('WORKING DIRECTORY: the deliverable worktree /wt/E7.');
  assert.ok(w > p.indexOf('GATES AT THE BASE OF THE TARGET'));
  assert.ok(w < p.indexOf('Implement ONLY Task 3'));
  assert.ok(p.includes('absolute paths under /wt/E7 or git -C "/wt/E7"'));
  assert.ok(p.includes('never cd, never chain with &&'));
  assert.ok(p.includes('/wt/E7/docs/plan.md'));
  assert.ok(p.includes("the tool's own directory flag (npm --prefix /wt/E7, make -C /wt/E7, go -C /wt/E7, node --test /wt/E7/tests/...)"));
  assert.ok(P.buildImplPrompt({ ...ctx, wt: 'D:/w t/E9' }, task).includes('git -C "D:/w t/E9"'));
});

test('2.0.1 AC3: implementer.md states the working directory rule before the modes and forbids || around a check', () => {
  const agent = readFileSync(join(here, '..', '..', '..', 'agents', 'implementer.md'), 'utf8').replace(/\r\n/g, '\n');
  const at = agent.indexOf('## Working directory');
  assert.ok(at > 0 && at < agent.indexOf('## Choosing the mode'));
  const rest = agent.slice(at + 3);
  const section = agent.slice(at, rest.includes('\n## ') ? at + 3 + rest.indexOf('\n## ') : undefined);
  for (const s of ['does not carry to the next call', 'absolute paths', 'git -C <dir>', 'never prefix a command with `cd <dir> &&`', '`command` reports that string']) assert.ok(section.includes(s), s);
  assert.ok(section.includes("the tool's own directory flag (`npm --prefix <dir>`, `make -C <dir>`, `go -C <dir>`, `node --test <dir>/tests/...`)"));
  assert.ok(agent.includes('(no `;`, `&&`, `||` or pipes around it)'));
  assert.ok(agent.includes('nothing chained after it with `;`, `&&` or `||`'));
});

// ---- E29 T6: comportamento que fica depois da remoção do modo único ----
test('E29 AC1: the task-reviewer Review mode, used by the plan-coordinator, applies both block lists and a blocking finding per fail', () => {
  const t = reviewerAgent();
  const at = t.indexOf('\n## Review mode');
  assert.ok(at >= 0, 'the Review mode section exists');
  const rest = t.slice(at + 1);
  const section = rest.slice(0, rest.indexOf('\n## ') >= 0 ? rest.indexOf('\n## ') : undefined);
  assert.ok(section.includes('both the `spec` and the `quality` block lists'));
  assert.ok(section.includes('Every `fail` comes with a blocking finding'));
  const mode = t.split('\n').find((l) => l.startsWith('- `review`: '));
  assert.ok(mode, 'the review line of the mode list exists');
  assert.match(mode, /plan-coordinator/);
});

test('E29 AC1: the per-task fix goes through implAgent with the C() briefing and fix the ${kind} problems', () => {
  const src = readFileSync(join(here, 'roadmap-release.js'), 'utf8').replace(/\r\n/g, '\n');
  const start = src.indexOf('reviewLoop(`T${t.n}:${kind}`');
  assert.ok(start > -1, 'the per-task review loop exists');
  const halted = src.indexOf('if (loop.halted)', start);
  assert.ok(halted > start, 'the loop is followed by the halted check');
  const seg = src.slice(start, halted);
  assert.ok(seg.includes('implAgent(`${C()}'), 'the fix opens with the C() briefing');
  assert.ok(seg.includes('fix the ${kind} problems'), 'the fix names the kind of the loop');
});

test('E35 AC1 (S3-24): task-reviewer restricts verdicts to restricted mode and spec/quality to review mode', () => {
  const t = reviewerAgent();
  const slice = (heading) => {
    const at = t.indexOf(`\n## ${heading}\n`);
    assert.ok(at >= 0, `missing ${heading}`);
    const rest = t.slice(at + 1);
    const next = rest.indexOf('\n## ');
    return next >= 0 ? rest.slice(0, next) : rest;
  };
  assert.ok(slice('Choosing the mode').includes('Return `verdicts` only in `restricted` mode, and `spec` and `quality` only in `review` mode (omit them in `spec` and `quality` modes).'));
  assert.ok(slice('Restricted mode').includes('Return `verdicts` (only in `restricted` mode) with `{ id, open }` for every open finding.'));
  assert.ok(slice('Review mode').includes('return `spec` and `quality` (`pass` or `fail`, only in `review` mode).'));
});

test('E130: a restricted round with no open finding is still a review of the package', () => {
  const t = reviewerAgent();
  const at = t.indexOf('\n## Restricted mode\n');
  assert.ok(at >= 0, 'missing Restricted mode');
  const rest = t.slice(at + 1);
  const section = rest.slice(0, rest.indexOf('\n## '));
  assert.ok(section.includes('Also judge every change in the package by the block list of the lens on the `Mode:` line and report each problem in `issues`. With no `Previous:` list, `verdicts` is empty and the round is still a review of the package, never a pass by itself.'));
});

// The whole implementer prompt of ctx and task without the CAPTURE line, printed by the tree before E120 T4.
const IMPL_WITHOUT_CAPTURE = `BASE RULES
ENVIRONMENT MEASURED IN THE PREFLIGHT: bash 5.2; node 22
GATES AT THE BASE OF THE TARGET (a failure is pre-existing only if it is listed here): unit: exit 0

WORKING DIRECTORY: the deliverable worktree /wt/E7. Your shell does not start there and cd does not carry to the next call: run every command with absolute paths under /wt/E7 or git -C "/wt/E7" (a check written with relative paths runs with them made absolute there); a command that depends on the current directory uses the tool's own directory flag (npm --prefix /wt/E7, make -C /wt/E7, go -C /wt/E7, node --test /wt/E7/tests/...); never cd, never chain with &&.
Implement ONLY Task 3 ("Add parser") of the plan /wt/E7/docs/plan.md, in that worktree (no task of the plan runs in the integration worktree). STOP after this task: do not start the next one. You HOLD the lock(s): db.
Do NOT perform any external effect in this task.
Run the task's checks; a failure is pre-existing only if it is in the BASE of the target or listed as expected in the plan. Commit "E7 T3: ..." with only the task's files (plan list: src/p.js, src/p.test.js).`;

test('E120 T4: o prompt do implementador sempre leva a linha CAPTURE', () => {
  const p = P.buildImplPrompt(ctx, task);
  assert.ok(p.includes('\nCAPTURE: node "/plug/scripts/capture.mjs" run --nonce ab12cd34:E7:T3:<k> --task E7-T3 --cwd /wt/E7 --brief -- <command>'), p);
  // the capture line is the only difference from the base text
  assert.equal(p.replace(/\nCAPTURE: [^\n]*/, ''), IMPL_WITHOUT_CAPTURE);
  assert.throws(() => P.buildImplPrompt({ ...ctx, capture: undefined }, task), TypeError);
});

test('E41 T3: the implementation context of runDeliverable carries the capture data of the task', () => {
  const src = readFileSync(join(here, 'roadmap-release.js'), 'utf8');
  assert.ok(src.includes("capture: { path: `${pluginRoot}/scripts/capture.mjs`, noncePrefix: `${RUN_TAG}:${E}:T${t.n}:`, task: `${E}-T${t.n}` }"));
});

// ---- E89: os prompts de correção da worktree do entregável levam a linha CAPTURE com --cwd ----
const FIXED = { status: 'DONE', summary: 'f', checks: [] };
const found = { issues: [{ severity: 'critical', category: 'defeito', description: 'x' }], headSha: 'a1', clean: true, commitsInRange: 2 };
// The prompt of the fix label in a run whose answers come from over, and the run tag read from the implementation CAPTURE line.
const fixRun = async (label, over) => {
  const { calls } = await exec({ cards: [card('E1')], deliverables: ['E1'], over });
  const prompt = (l) => { const c = calls.find((x) => x.label === l); assert.ok(c, `${l} missing: ${calls.map((x) => x.label).join(' ')}`); return c.prompt; };
  const tag = /run --nonce (\S+):E1:T1:<k> /.exec(prompt('E1:t1:impl'))[1];
  return { tag, fix: prompt(label) };
};
const capLine = (tag, n, t) => `\nCAPTURE: node "/p/productivity-tools/scripts/capture.mjs" run --nonce ${tag}:E1:${n}:<k> --task ${t} --cwd /wt/E1 --brief -- <command>`;

test('E89 AC1: the task fix carries the CAPTURE line with the worktree, outside the test-first pair prefix', async () => {
  let n = 0;
  const { tag, fix } = await fixRun('E1:t1:spec-fix1', (l) => (l === 'E1:t1:spec1' && n++ === 0 ? found : l === 'E1:t1:spec-fix1' ? FIXED : undefined));
  assert.ok(fix.includes(capLine(tag, 't1-spec1', 'E1-T1')), fix);
  assert.ok(!fix.includes(`--nonce ${tag}:E1:T1:`), fix);
});

test('E89 AC4: the final fix carries the CAPTURE line with the worktree', async () => {
  let n = 0;
  const { tag, fix } = await fixRun('E1:final-fix1', (l) => (l === 'E1:final-1-r1' && n++ === 0 ? found : l === 'E1:final-fix1' ? FIXED : undefined));
  assert.ok(fix.includes(capLine(tag, 'final1', 'E1-final')), fix);
});

test('E89 AC4: the gates fix carries the CAPTURE line with the worktree', async () => {
  let n = 0;
  const { tag, fix } = await fixRun('E1:gates-fix1', (l) => {
    if (l === 'E1:gates1-2' && n++ === 0) return gm('a2', { exit: 1, failedNames: ['new'] });
    if (l === 'E1:gates-fix1') return FIXED;
    if (l === 'E1:gates-fix1-review') return { issues: [], headSha: 'a2b', clean: true, commitsInRange: 1 };
    if (/^E1:gates2-/.test(l)) return gm('a2c');
    if (l === 'E1:evidence1') return { headSha: 'a2c', clean: true, results: [{ ac: 'AC1', command: 'npm test -- a', exit: 0 }] };
    return undefined;
  });
  assert.ok(fix.includes(capLine(tag, 'gates1', 'E1-gates')), fix);
});

test('E89 C1, C3: the fix CAPTURE helper quotes the worktree by shq and the gates fix nonce carries the cycle tag', () => {
  const src = readFileSync(join(here, 'roadmap-release.js'), 'utf8');
  const helper = src.split('\n').find((l) => l.includes('const capOf = (n, task) =>'));
  assert.ok(helper, 'capOf exists');
  assert.ok(helper.includes('--cwd ${shq(wt)}'), helper);
  assert.ok(src.includes('${capOf(`${tag}gates${k + 1}`, `${E}-gates`)}'));
});

test('E89 AC4: implementer.md applies the CAPTURE line in fix mode too', () => {
  const agent = readFileSync(join(here, '..', '..', '..', 'agents', 'implementer.md'), 'utf8').replace(/\r\n/g, '\n');
  const section = agent.slice(agent.indexOf('\n## CAPTURE\n'), agent.indexOf('\n## Report\n'));
  assert.ok(section.includes('The `CAPTURE:` line also applies in fix mode: run every verification of the fix through it.'), section);
});

test('E36 T6: the plan review and the final review carry the removedTests clause only when entries are declared', () => {
  const src = readFileSync(join(here, 'roadmap-release.js'), 'utf8').replace(/\r\n/g, '\n');
  const line = src.split('\n').find((l) => l.startsWith('  const RM_CLAUSE = '));
  assert.ok(line, 'RM_CLAUSE constant exists');
  const mk = (declared) => new Function('declared', `${line}\nreturn RM_CLAUSE`)(() => declared);
  const entries = [{ file: 'src/a.test.js', name: 'old test', why: 'obsolete' }];
  const text = mk(entries)();
  assert.match(text, /old test/);
  assert.match(text, /renamed, moved or still covers live behavior is a defeito/);
  assert.equal(mk([])(), '', 'no declaration: the prompt stays as it was');
  const slice = (from, to, text = src) => text.slice(text.indexOf(from), text.indexOf(to));
  const child = childText().replace(/\r\n/g, '\n');
  assert.ok(child.split('\n').includes(line), 'the child holds the same RM_CLAUSE line');
  assert.ok(slice("await reviewLoop('plan',", '${E}:plan-review${round}', child).includes('${RM_CLAUSE()}'), 'plan review prompt');
  assert.ok(slice("await reviewLoop('final',", '${E}:final-${li + 1}-r${round}').includes('${RM_CLAUSE()}'), 'final review prompt');
  assert.ok(!slice("await reviewLoop('plan',", '${E}:plan-review${round}', child).includes('${RM_CLAUSE()}}'));
});
