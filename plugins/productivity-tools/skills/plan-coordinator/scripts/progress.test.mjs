import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  STATE_SCHEMA,
  STEP_STATUSES,
  RUN_STATUSES,
  EVENT_TYPES,
  initState,
  nextAction,
  applyEvent,
  applyEvents,
} from '../../../lib/progress-state.mjs';
import { emitPlan, checkPlan, buildMap } from '../../../scripts/plan-tool.mjs';
import { checkPureSource } from '../../../scripts/embed.mjs';
import { parseAuthorizeExternal, externalHold, bindAuthorizations, dropStaleBoundCommitted } from '../../../lib/external-auth.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const libPath = path.join(here, '..', '..', '..', 'lib', 'progress-state.mjs');
const planPath = path.join(here, '..', '..', '..', 'scripts', 'fixtures', 'plan-tool', 'plan.md');
const planText = fs.readFileSync(planPath, 'utf8');
const NOW = '2026-11-12T10:00:00.000Z';

function stateFor(maxWidth = 4) {
  const r = emitPlan(planText, { planPath, maxWidth });
  assert.deepEqual(r.errors, []);
  return initState(r.out, { planPath: 'plan.md', now: NOW });
}

const step = (s, n) => s.steps.find((x) => x.n === n);
const withSteps = (s, patch) => {
  const c = structuredClone(s);
  for (const [n, p] of Object.entries(patch)) Object.assign(step(c, Number(n)), p);
  return c;
};
const approved = (s) => {
  const c = structuredClone(s);
  c.run.status = 'in-progress';
  return c;
};

test('progress-state is pure', () => {
  assert.equal(checkPureSource(fs.readFileSync(libPath, 'utf8'), 'progress-state.mjs'), null);
});

test('exported constants', () => {
  assert.equal(STATE_SCHEMA, 'progress/1');
  assert.deepEqual(STEP_STATUSES, ['pending', 'launched', 'review-owed', 'pass', 'skip', 'skip-manual', 'waiting-manual', 'stopped']);
  assert.deepEqual(RUN_STATUSES, ['map-ready', 'in-progress', 'blocked', 'completed']);
  assert.equal(EVENT_TYPES.length, 22);
  assert.ok(EVENT_TYPES.includes('approve-map') && EVENT_TYPES.includes('final-gate'));
});

function checkAgainstMap(maxWidth) {
  const r = checkPlan(planText, { planPath });
  const m = buildMap(r.data, r.levels, { maxWidth });
  const state = stateFor(maxWidth);
  assert.deepEqual(state.waves.map(({ n, tasks }) => ({ n, tasks })), m.waves.map((w) => ({ n: w.n, tasks: w.tasks.map((t) => t.n) })));
  for (const w of m.waves) {
    for (const t of w.tasks) {
      const s = step(state, t.n);
      assert.equal(s.tier, t.tier);
      assert.equal(s.effort, t.effort);
      assert.equal(s.reviewTier, t.reviewTier);
      assert.equal(s.gate, t.gate);
      assert.equal(s.external, t.external);
      assert.equal(s.wave, w.n);
    }
  }
  return state;
}

test('AC3: initState copies waves, tiers and gates from plan-tool (default width)', () => {
  const state = checkAgainstMap(4);
  assert.deepEqual(state.waves.map((w) => w.tasks), [[1], [2, 3, 5], [4], [6]]);
  const t5 = step(state, 5);
  assert.equal(t5.tier, 'sonnet');
  assert.equal(t5.reviewTier, 'opus');
  assert.equal(t5.gate, true);
  assert.equal(t5.external, true);
  assert.equal(step(state, 2).tier, 'haiku');
  assert.equal(state.plan.maxWidth, 4);
});

test('AC3: same with maxWidth 2', () => {
  const state = checkAgainstMap(2);
  assert.equal(state.plan.maxWidth, 2);
  assert.notEqual(state.plan.digest, stateFor(4).plan.digest);
});

test('initState shape', () => {
  const s = stateFor();
  assert.equal(s.schema, STATE_SCHEMA);
  assert.equal(s.run.status, 'map-ready');
  assert.equal(s.run.wave, 1);
  assert.equal(s.run.waveGateOwed, null);
  assert.equal(s.run.updated, NOW);
  assert.equal(s.plan.path, 'plan.md');
  assert.equal(s.plan.spec, null);
  assert.equal(s.plan.id, 'E1');
  assert.deepEqual(s.finalGate, { status: 'pending', rounds: 0, lastVerdict: null });
  assert.deepEqual(s.manual, []);
  assert.deepEqual(s.history, [{ event: 'init', at: NOW }]);
  for (const x of s.steps) {
    assert.equal(x.status, 'pending');
    assert.equal(x.attempts, 0);
    assert.equal(x.rounds, 0);
    assert.equal(x.mode, 'delegated');
    assert.equal(x.agent, 'general-purpose');
    assert.equal(x.outputs, null);
    assert.equal(x.brief, 'briefs/T' + x.n + '.md');
  }
});

test('initState options are copied and the input is not mutated', () => {
  const r = emitPlan(planText, { planPath });
  const before = structuredClone(r.out);
  const s = initState(r.out, { planPath: 'p.md', spec: 's.md', piece: 'P1', worktree: 'w', branch: 'b', base: 'abc', commits: 'per-step', test: 'npm t', baseline: 'ok', now: NOW });
  assert.deepEqual(r.out, before);
  assert.equal(s.plan.spec, 's.md');
  assert.equal(s.piece, 'P1');
  assert.deepEqual(
    [s.run.worktree, s.run.branch, s.run.base, s.run.commits, s.run.test, s.run.baseline],
    ['w', 'b', 'abc', 'per-step', 'npm t', 'ok'],
  );
});

test('nextAction order', () => {
  const s0 = stateFor();
  const run = (c, status) => ((c.run.status = status), c);

  assert.deepEqual(nextAction(s0), { action: 'approve-map' });

  assert.deepEqual(nextAction(run(structuredClone(s0), 'completed')), { action: 'done' });

  const blocked = run(structuredClone(s0), 'blocked');
  blocked.run.question = 'q';
  assert.deepEqual(nextAction(blocked), { action: 'ask', question: 'q' });

  const launched = withSteps(approved(s0), { 1: { status: 'launched', agentId: 'a1' } });
  assert.deepEqual(nextAction(launched), { action: 'await', steps: [1], agentIds: ['a1'] });

  const review = withSteps(approved(s0), { 1: { status: 'review-owed' } });
  assert.deepEqual(nextAction(review), { action: 'review', step: 1, steps: [1], reviewTier: 'opus' });

  const gate = withSteps(approved(s0), { 1: { status: 'pass' } });
  gate.run.waveGateOwed = 1;
  assert.deepEqual(nextAction(gate), { action: 'wave-gate', wave: 1 });

  const wave2 = (patch = {}) => {
    const c = withSteps(approved(s0), { 1: { status: 'pass' }, ...patch });
    c.run.wave = 2;
    return c;
  };
  assert.deepEqual(nextAction(wave2()), { action: 'prelaunch-review', steps: [5] });
  assert.deepEqual(nextAction(wave2({ 5: { preLaunchReview: 'pass' } })), { action: 'authorize', steps: [5] });

  const held = withSteps(approved(s0), { 1: { status: 'skip', outputs: false } });
  held.run.wave = 2;
  const dependents = [2, 3, 5].filter((n) => step(held, n).deps.includes(1));
  assert.ok(dependents.includes(2));
  assert.deepEqual(nextAction(held), { action: 'hold', steps: dependents });

  const t1 = step(s0, 1);
  assert.equal(t1.tier, 'sonnet');
  assert.deepEqual(nextAction(approved(s0)), { action: 'prelaunch-review', steps: [5] });
  assert.deepEqual(nextAction(withSteps(approved(s0), { 5: { preLaunchReview: 'pass' } })), {
    action: 'launch',
    wave: 1,
    steps: [{ n: 1, tier: t1.tier, effort: t1.effort, agent: 'general-purpose', brief: 'briefs/T1.md', mode: 'delegated' }],
  });

  const l2 = nextAction(wave2({ 5: { preLaunchReview: 'pass', authorized: 'ok' } }));
  assert.equal(l2.action, 'launch');
  assert.equal(l2.wave, 2);
  assert.deepEqual(l2.steps.map((x) => [x.n, x.mode]), [[2, 'inline'], [3, 'inline'], [5, 'delegated']]);

  const allDone = approved(s0);
  allDone.steps.forEach((x) => (x.status = 'pass'));
  allDone.run.wave = 4;
  assert.deepEqual(nextAction(allDone), { action: 'final-gate' });

  const passed = structuredClone(allDone);
  passed.finalGate.status = 'pass';
  passed.manual = [
    { kind: 'refused', step: 5, text: 'x', open: true },
    { kind: 'refused', step: 5, text: 'y', open: false },
  ];
  assert.deepEqual(nextAction(passed), { action: 'ask', manual: [passed.manual[0]] });
  passed.manual[0].open = false;
  assert.deepEqual(nextAction(passed), { action: 'done' });
});

test('nextAction advances to the next wave and never mutates', () => {
  const s0 = approved(stateFor());
  const adv = withSteps(s0, { 1: { status: 'pass' }, 5: { preLaunchReview: 'pass' } });
  const frozen = structuredClone(adv);
  // wave 1 complete but run.wave still 1 -> advance
  assert.deepEqual(nextAction(adv), { action: 'advance', wave: 2 });
  assert.deepEqual(adv, frozen);
});

// ---------------------------------------------------------------------------
// Task 2: applyEvent
// ---------------------------------------------------------------------------
const T0 = NOW;
const T1 = '2026-11-12T10:01:00.000Z';

function ok(s, ev, now = T1) {
  const before = structuredClone(s);
  const r = applyEvent(s, ev, now);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(s, before, 'input mutated by ' + ev.type);
  assert.notEqual(r.state, s);
  return r.state;
}

function refused(s, ev, code) {
  const before = structuredClone(s);
  const r = applyEvent(s, ev, T1);
  assert.equal(r.ok, false);
  assert.equal(r.code, code, r.message);
  assert.equal(typeof r.message, 'string');
  assert.deepEqual(s, before, 'state changed by a refusal');
}

const run = (s, ...evs) => evs.reduce((acc, ev) => ok(acc, ev), s);
const mapReady = () => stateFor();
const started = () => ok(mapReady(), { type: 'approve-map' }, T0);
const wave2 = () => run(
  started(),
  { type: 'launch', steps: [1] },
  { type: 'report', step: 1, value: 'pass' },
  { type: 'wave-gate', value: 'pass' },
  { type: 'advance' },
);

test('AC1: launch with a dependency not passed is refused and the state does not change', () => {
  const launched = ok(started(), { type: 'launch', steps: [1] });
  const forced = structuredClone(launched);
  forced.run.wave = 2;
  refused(forced, { type: 'launch', steps: [2] }, 'dependency-not-passed');
  const skipped = withSteps(forced, { 1: { status: 'skip', outputs: false } });
  refused(skipped, { type: 'launch', steps: [2] }, 'dependency-not-passed');
  const withOutputs = withSteps(forced, { 1: { status: 'skip', outputs: true } });
  assert.equal(applyEvent(withOutputs, { type: 'launch', steps: [2] }, T1).ok, true);
});

test('applyEvent never mutates its input', () => {
  let s = mapReady();
  const path = [
    { type: 'approve-map' },
    { type: 'launch', steps: [1], agentId: 'a1' },
    { type: 'report', step: 1, value: 'pass', text: 'ok' },
    { type: 'commit', step: 1, sha: 'abc' },
    { type: 'wave-gate', value: 'pass' },
    { type: 'advance' },
    { type: 'inline-start', step: 2 },
    { type: 'inline-result', step: 2, value: 'pass' },
    { type: 'block', text: 'q' },
    { type: 'unblock' },
  ];
  for (const ev of path) s = ok(s, ev);
  assert.equal(step(s, 1).sha, 'abc');
  assert.equal(s.run.updated, T1);
  assert.deepEqual(s.history.at(-1), { event: 'unblock', at: T1 });
  assert.deepEqual(s.history.find((h) => h.event === 'launch'), { event: 'launch', steps: [1], at: T1 });
  assert.deepEqual(s.history.find((h) => h.event === 'report'), { event: 'report', step: 1, value: 'pass', at: T1 });
});

test('refusal codes', () => {
  refused(mapReady(), { type: 'launch', steps: [1] }, 'wrong-status');
  const s = started();
  refused(withSteps(s, { 1: { status: 'pass' } }), { type: 'launch', steps: [1] }, 'wrong-status');
  refused(ok(s, { type: 'block', text: 'q' }), { type: 'launch', steps: [1] }, 'blocked');
  refused(s, { type: 'launch', steps: [4] }, 'wave-order');
  refused(s, { type: 'launch', steps: [99] }, 'unknown-step');
  refused(s, { type: 'jump' }, 'unknown-event');
  refused(s, { type: 'approve-map' }, 'wrong-status');
  const w2 = wave2();
  refused(w2, { type: 'inline-start', step: 5 }, 'inline-not-allowed');
  refused(w2, { type: 'inline-start', step: 1 }, 'wrong-status');
  refused(withSteps(w2, { 3: { status: 'launched', mode: 'inline' } }), { type: 'inline-start', step: 2 }, 'inline-not-allowed');
  refused(s, { type: 'launch', steps: [1], tier: 'haiku' }, 'tier-down');
  refused(withSteps(w2, { 1: { status: 'stopped' }, 2: { status: 'waiting-manual' } }), { type: 'release', step: 2 }, 'dependency-held');
  refused(w2, { type: 'advance' }, 'steps-open');
  const owed = structuredClone(s);
  owed.run.waveGateOwed = 1;
  refused(owed, { type: 'advance' }, 'gate-owed');
  const bad = structuredClone(s);
  bad.schema = 'progress/2';
  refused(bad, { type: 'launch', steps: [1] }, 'state-schema');
});

test('launch records agent, attempts and a higher tier', () => {
  const s = ok(started(), { type: 'launch', steps: [1], agentId: 'a1', tier: 'opus' });
  assert.equal(step(s, 1).status, 'launched');
  assert.equal(step(s, 1).attempts, 1);
  assert.equal(step(s, 1).agentId, 'a1');
  assert.equal(step(s, 1).tier, 'opus');
});

test('report pass on a gated step owes a review; review pass closes it', () => {
  const g = withSteps(wave2(), { 2: { status: 'launched', gate: true } });
  const owed = ok(g, { type: 'report', step: 2, value: 'pass', text: 'EVIDENCE' });
  assert.equal(step(owed, 2).status, 'review-owed');
  assert.equal(step(owed, 2).note, 'EVIDENCE');
  assert.equal(step(ok(owed, { type: 'review-result', step: 2, value: 'pass' }), 2).status, 'pass');
  const lost = ok(owed, { type: 'review-result', step: 2, value: 'lost' });
  assert.equal(step(lost, 2).status, 'review-owed');
  assert.equal(step(lost, 2).note, 'reviewer lost');
});

test('report fail three times holds the step', () => {
  let s = started();
  for (let i = 1; i <= 3; i++) {
    s = ok(s, { type: 'launch', steps: [1] });
    s = ok(s, { type: 'report', step: 1, value: i === 2 ? 'blocked' : 'fail', text: 'x' });
    assert.equal(step(s, 1).status, i < 3 ? 'pending' : 'skip-manual');
  }
  assert.equal(step(s, 1).attempts, 3);
  assert.deepEqual(s.manual, [{ kind: 'open-question', step: 1, text: 'x', open: true }]);
  assert.equal(step(s, 2).status, 'waiting-manual');
  assert.equal(step(s, 6).status, 'waiting-manual');
  const released = ok(s, { type: 'release', step: 1 });
  assert.equal(step(released, 1).status, 'pending');
  assert.equal(released.manual[0].open, false);
});

test('defects after two rounds behave as report fail', () => {
  let s = withSteps(wave2(), { 2: { status: 'review-owed', gate: true, attempts: 1 } });
  s = ok(s, { type: 'review-result', step: 2, value: 'defects' });
  assert.equal(step(s, 2).status, 'launched');
  assert.equal(step(s, 2).rounds, 1);
  s = ok(s, { type: 'report', step: 2, value: 'pass' });
  s = ok(s, { type: 'review-result', step: 2, value: 'defects' });
  assert.equal(step(s, 2).rounds, 2);
  s = ok(s, { type: 'report', step: 2, value: 'pass' });
  s = ok(s, { type: 'review-result', step: 2, value: 'defects' });
  assert.equal(step(s, 2).status, 'pending');
  assert.equal(step(s, 2).rounds, 2);
  const exhausted = withSteps(s, { 2: { status: 'review-owed', attempts: 3 } });
  const held = ok(exhausted, { type: 'review-result', step: 2, value: 'defects' });
  assert.equal(step(held, 2).status, 'skip-manual');
  assert.equal(held.manual.length, 1);
});

test('inline fail re-routes to sonnet', () => {
  const s = ok(wave2(), { type: 'inline-start', step: 2 });
  assert.equal(step(s, 2).mode, 'inline');
  assert.equal(step(s, 2).attempts, 1);
  const failed = ok(s, { type: 'inline-result', step: 2, value: 'fail' });
  assert.equal(step(failed, 2).status, 'pending');
  assert.equal(step(failed, 2).mode, 'delegated');
  assert.equal(step(failed, 2).tier, 'sonnet');
  assert.equal(step(ok(s, { type: 'inline-result', step: 2, value: 'pass' }), 2).status, 'pass');
  refused(started(), { type: 'inline-result', step: 1, value: 'pass' }, 'wrong-status');
});

test('no-report returns a launched step to pending', () => {
  const s = ok(ok(started(), { type: 'launch', steps: [1] }), { type: 'no-report', step: 1 });
  assert.equal(step(s, 1).status, 'pending');
});

test('hold marks transitive dependents waiting', () => {
  const s = ok(wave2(), { type: 'hold', step: 2, text: 'falta parametro' });
  assert.equal(step(s, 2).status, 'skip-manual');
  assert.deepEqual(s.manual, [{ kind: 'open-question', step: 2, text: 'falta parametro', open: true }]);
  assert.equal(step(s, 6).status, 'waiting-manual');
  assert.equal(step(s, 3).status, 'pending');
  refused(s, { type: 'hold', step: 6 }, 'wrong-status');
});

test('skip with outputs lets dependents proceed', () => {
  const s = ok(withSteps(mapReady(), { 5: { preLaunchReview: 'pass' } }), { type: 'skip', step: 1, value: 'outputs' });
  assert.equal(step(s, 1).status, 'skip');
  assert.equal(step(s, 1).outputs, true);
  assert.equal(nextAction(ok(s, { type: 'approve-map' })).action, 'advance');
  refused(started(), { type: 'skip', step: 1, value: 'outputs' }, 'wrong-status');
});

test('wave gate becomes owed when the wave settles', () => {
  let s = ok(started(), { type: 'launch', steps: [1] });
  assert.equal(s.run.waveGateOwed, null);
  s = ok(s, { type: 'report', step: 1, value: 'pass' });
  assert.equal(s.run.waveGateOwed, 1);
  assert.equal(nextAction(s).action, 'wave-gate');
  refused(s, { type: 'launch', steps: [1] }, 'wrong-status');
  const failed = ok(s, { type: 'wave-gate', value: 'fail', step: 1 });
  assert.equal(step(failed, 1).status, 'pending');
  assert.equal(failed.run.waveGateOwed, null);
  const passed = ok(s, { type: 'wave-gate', value: 'pass' });
  assert.equal(passed.run.waveGateOwed, null);
  refused(passed, { type: 'wave-gate', value: 'pass' }, 'wrong-status');
  // a wave with siblings still pending does not owe the gate yet
  const one = run(wave2(), { type: 'inline-start', step: 2 }, { type: 'inline-result', step: 2, value: 'pass' });
  assert.equal(one.run.waveGateOwed, null);
});

test('advance moves to the next wave', () => {
  assert.equal(wave2().run.wave, 2);
});

test('final-gate pass completes the run', () => {
  const all = approved(stateFor());
  all.steps.forEach((x) => (x.status = 'pass'));
  all.run.wave = 4;
  refused(withSteps(all, { 6: { status: 'pending' } }), { type: 'final-gate', value: 'pass' }, 'steps-open');
  const done = ok(all, { type: 'final-gate', value: 'pass' });
  assert.equal(done.run.status, 'completed');
  assert.deepEqual(done.finalGate, { status: 'pass', rounds: 1, lastVerdict: 'pass' });
  assert.equal(ok(all, { type: 'final-gate', value: 'skip' }).finalGate.status, 'skip');
  const defects = ok(all, { type: 'final-gate', value: 'defects', step: 2 });
  assert.equal(defects.run.status, 'in-progress');
  assert.equal(defects.finalGate.status, 'pending');
  assert.equal(defects.finalGate.rounds, 1);
  assert.equal(step(defects, 2).status, 'pending');
  assert.equal(defects.run.wave, 2);
});

test('E162: final-gate defects with steps reopens each step and counts one round', () => {
  const all = approved(stateFor());
  all.steps.forEach((x) => (x.status = 'pass'));
  all.run.wave = 4;
  const defects = (s, steps) => ok(s, { type: 'final-gate', value: 'defects', steps });

  const two = defects(all, [2, 4]);
  assert.deepEqual(two.steps.map((x) => [x.n, x.status]), [[1, 'pass'], [2, 'pending'], [3, 'pass'], [4, 'pending'], [5, 'pass'], [6, 'pass']]);
  assert.equal(two.finalGate.status, 'pending');
  assert.equal(two.finalGate.rounds, 1);
  assert.equal(two.finalGate.lastVerdict, 'defects');
  assert.equal(two.run.wave, 2);
  assert.deepEqual(two.history.at(-1).steps, [2, 4]);

  assert.equal(defects(all, [2, 2, 4]).finalGate.rounds, 1);

  // A held step listed with a step that depends on it: the list order does not matter.
  const tired = withSteps(all, { 2: { attempts: 3 } });
  assert.ok(step(tired, 6).deps.includes(2));
  const a = defects(tired, [2, 6]);
  const b = defects(tired, [6, 2]);
  assert.deepEqual(b.steps, a.steps);
  assert.deepEqual(b.manual, a.manual);
  assert.equal(b.run.wave, a.run.wave);

  const ev = (extra) => ({ type: 'final-gate', value: 'defects', ...extra });
  refused(all, ev({ steps: [2, 5] }), 'wrong-status');
  refused(withSteps(all, { 3: { status: 'skip' } }), ev({ steps: [2, 3] }), 'wrong-status');
  refused(all, ev({ step: 2, steps: [4] }), 'unknown-step');
  refused(all, ev({ steps: [] }), 'unknown-step');
  refused(all, ev({ steps: [2, 99] }), 'unknown-step');

  // C5: a step out of attempts is held; the others reopen.
  const held = defects(tired, [2, 4]);
  assert.equal(step(held, 2).status, 'skip-manual');
  assert.deepEqual(held.manual.filter((m) => m.open).map((m) => m.step), [2]);
  assert.equal(step(held, 4).status, 'pending');
  assert.equal(held.run.wave, step(held, 4).wave);
});

test('E162: the single-step event and a 2.15.2 state keep working', () => {
  // Only the fields 2.15.2 writes.
  const oldStep = (n, wave, deps) => ({
    n, title: 't' + n, wave, deps, tier: 'sonnet', effort: 'medium', reviewTier: 'sonnet', gate: false, external: false,
    files: ['src/' + n + '.mjs'], noCommit: false, mode: 'delegated', agent: 'general-purpose', status: 'pass', attempts: 1,
    rounds: 0, agentId: null, preLaunchReview: null, authorized: null, handoff: null, sha: null, replacedBy: null, note: null,
    outputs: null, brief: 'briefs/T' + n + '.md',
  });
  const old = {
    schema: 'progress/1',
    plan: { path: 'plan.md', id: 'E1', digest: 'd', maxWidth: 4, roadmap: null, spec: null },
    piece: null,
    run: { status: 'in-progress', wave: 2, worktree: null, branch: null, base: null, test: null, waveTest: null, baseline: null, commits: 'none', waveGateOwed: null, question: null, updated: NOW },
    waves: [{ n: 1, tasks: [1], tests: [] }, { n: 2, tasks: [2], tests: [] }],
    steps: [oldStep(1, 1, []), oldStep(2, 2, [1])],
    finalGate: { status: 'pending', rounds: 0, lastVerdict: null },
    manual: [],
    history: [{ event: 'init', at: NOW }, { event: 'report', step: 2, value: 'pass', at: NOW }],
  };
  for (const target of [{ step: 1 }, { steps: [1, 2] }]) {
    const next = nextAction(ok(old, { type: 'final-gate', value: 'defects', ...target }));
    assert.equal(next.action, 'launch');
    assert.equal(next.wave, 1);
    assert.deepEqual(next.steps.map((x) => x.n), [1]);
  }
});

test('commit needs a passed step and a sha', () => {
  refused(started(), { type: 'commit', step: 1, sha: 'a' }, 'wrong-status');
  refused(withSteps(started(), { 1: { status: 'pass' } }), { type: 'commit', step: 1 }, 'wrong-status');
});

// ---- Task 3: passos externos e respostas manuais ----

const reviewed5 = () => ok(wave2(), { type: 'prelaunch-review', step: 5, value: 'pass' });
const authorized5 = () => ok(reviewed5(), { type: 'authorize', step: 5 }, T1);
const launched5 = () => ok(authorized5(), { type: 'launch', steps: [5], agentId: 'a5' });
const stopped5 = () => ok(launched5(), { type: 'report', step: 5, value: 'fail' });

test('external launch needs review and authorization', () => {
  refused(wave2(), { type: 'launch', steps: [5] }, 'external-unauthorized');
  refused(reviewed5(), { type: 'launch', steps: [5] }, 'external-unauthorized');
  const a = authorized5();
  assert.equal(step(a, 5).authorized, T1);
  const l = ok(a, { type: 'launch', steps: [5] });
  assert.equal(step(l, 5).status, 'launched');
  assert.equal(step(l, 5).attempts, 1);
  refused(a, { type: 'inline-start', step: 5 }, 'inline-not-allowed');
});

test('authorize needs a reviewed external step', () => {
  refused(wave2(), { type: 'authorize', step: 5 }, 'wrong-status');
  refused(wave2(), { type: 'authorize', step: 2 }, 'wrong-status');
});

test('external step launches at most once', () => {
  const r = ok(stopped5(), { type: 'answer', step: 5, value: 'rerun' });
  assert.equal(step(r, 5).status, 'stopped');
  assert.equal(step(r, 5).replacedBy, 7);
  const n7 = step(r, 7);
  assert.equal(n7.status, 'pending');
  assert.equal(n7.external, true);
  assert.deepEqual(n7.deps, [1]);
  assert.equal(n7.attempts, 0);
  assert.equal(n7.preLaunchReview, null);
  assert.equal(n7.authorized, null);
  assert.equal(n7.wave, step(r, 5).wave);
  const t6 = step(r, 6);
  assert.ok(t6.deps.includes(7) && !t6.deps.includes(5));
  assert.ok(r.waves.some((w) => w.tasks.includes(7)) && !r.waves.some((w) => w.tasks.includes(5)));
  assert.deepEqual(r.manual.filter((m) => m.step === 5).map((m) => [m.kind, m.open]), [['refused', false]]);
  refused(r, { type: 'launch', steps: [5] }, 'wrong-status');
  refused(withSteps(wave2(), { 5: { attempts: 1 } }), { type: 'launch', steps: [5] }, 'external-relaunch');
});

test('no event takes a launched external step back to pending', () => {
  const values = {
    report: ['pass', 'fail', 'blocked'],
    'inline-result': ['pass', 'fail'],
    'review-result': ['pass', 'defects', 'lost'],
    'wave-gate': ['pass', 'fail'],
    'final-gate': ['pass', 'defects', 'skip'],
    'prelaunch-review': ['pass', 'defects'],
    refuse: ['refused', 'not-named'],
    answer: ['done', 'no', 'rerun', 'value'],
    skip: ['outputs', 'no-outputs'],
  };
  const events = [];
  for (const type of EVENT_TYPES) {
    for (const value of values[type] ?? [undefined]) {
      const e = { type, step: 5, steps: [5], tier: 'opus', agentId: 'x', sha: 's', text: 't' };
      if (value !== undefined) e.value = value;
      events.push(e);
    }
  }
  const keyOf = (s) => JSON.stringify(s.steps) + JSON.stringify(s.run) + JSON.stringify(s.manual);
  let frontier = [launched5()];
  const seen = new Set(frontier.map(keyOf));
  let applied = 0;
  for (let depth = 0; depth < 3; depth += 1) {
    const next = [];
    for (const s of frontier) {
      for (const e of events) {
        const r = applyEvent(s, e, T1);
        if (!r.ok) continue;
        applied += 1;
        assert.notEqual(step(r.state, 5).status, 'pending', 'pending after ' + JSON.stringify(e));
        if (!seen.has(keyOf(r.state))) {
          seen.add(keyOf(r.state));
          next.push(r.state);
        }
      }
    }
    frontier = next;
  }
  assert.ok(applied > 50);
});

test('external launched outcomes stop the step with an open question', () => {
  const evs = [{ type: 'report', step: 5, value: 'fail' }, { type: 'report', step: 5, value: 'blocked' }, { type: 'no-report', step: 5 }];
  for (const ev of evs) {
    const s = ok(launched5(), ev);
    assert.equal(step(s, 5).status, 'stopped');
    assert.deepEqual(s.manual.map((m) => [m.kind, m.step, m.open]), [['open-question', 5, true]]);
  }
  const owed = ok(launched5(), { type: 'report', step: 5, value: 'pass' });
  assert.equal(step(owed, 5).status, 'review-owed');
  const bad = ok(owed, { type: 'review-result', step: 5, value: 'defects' });
  assert.equal(step(bad, 5).status, 'stopped');
  assert.equal(bad.manual[0].kind, 'open-question');
  assert.equal(step(ok(owed, { type: 'review-result', step: 5, value: 'pass' }), 5).status, 'pass');
});

test('wave-gate fail and final-gate defects stop a passed external step', () => {
  const owed = withSteps(wave2(), { 2: { status: 'pass' }, 3: { status: 'pass' }, 5: { status: 'pass', attempts: 1 } });
  owed.run.waveGateOwed = 2;
  const w = ok(owed, { type: 'wave-gate', value: 'fail', step: 5 });
  assert.equal(step(w, 5).status, 'stopped');
  assert.equal(w.run.waveGateOwed, null);
  assert.equal(w.manual[0].kind, 'open-question');
  const all = approved(stateFor());
  all.steps.forEach((x) => (x.status = 'pass'));
  all.run.wave = 4;
  const f = ok(all, { type: 'final-gate', value: 'defects', step: 5 });
  assert.equal(step(f, 5).status, 'stopped');
  assert.equal(f.finalGate.rounds, 1);
  assert.equal(f.manual[0].step, 5);
});

test('final-gate defects on an external step then rerun repositions the wave', () => {
  const all = approved(stateFor());
  all.steps.forEach((x) => (x.status = 'pass'));
  all.run.wave = 4;
  const f = ok(all, { type: 'final-gate', value: 'defects', step: 5 });
  const r = ok(f, { type: 'answer', step: 5, value: 'rerun' });
  const n = step(r, 5).replacedBy;
  assert.equal(r.run.wave, step(r, n).wave);
  assert.notEqual(nextAction(r).action, 'ask');
});

test('card-changed clears review and authorization', () => {
  const c = ok(authorized5(), { type: 'card-changed', step: 5 });
  assert.equal(step(c, 5).preLaunchReview, null);
  assert.equal(step(c, 5).authorized, null);
  refused(c, { type: 'launch', steps: [5] }, 'external-unauthorized');
  const held = ok(reviewed5(), { type: 'refuse', step: 5, value: 'refused' });
  const c2 = ok(held, { type: 'card-changed', step: 5 });
  assert.equal(step(c2, 5).status, 'skip-manual');
  refused(wave2(), { type: 'card-changed', step: 2 }, 'wrong-status');
});

test('E164: the first pre-launch review with defects holds the step', () => {
  const one = ok(wave2(), { type: 'prelaunch-review', step: 5, value: 'defects' });
  assert.equal(step(one, 5).status, 'skip-manual');
  assert.equal(step(one, 5).rounds, 1);
  assert.equal(step(one, 5).preLaunchReview, null);
  assert.deepEqual(one.manual.map((m) => [m.kind, m.step, m.open]), [['prelaunch-failed', 5, true]]);
  assert.equal(step(one, 6).status, 'waiting-manual');
  assert.notEqual(nextAction(one).action, 'prelaunch-review');
  refused(one, { type: 'prelaunch-review', step: 5, value: 'pass' }, 'wrong-status');
});

const refusal = (s, ev, tail) => {
  const r = applyEvent(s, ev, T1);
  assert.equal(r.code, 'wrong-status', JSON.stringify(r));
  assert.ok(r.message.endsWith(tail), r.message);
};

test('E164: a state left with one defect round by 2.15.2 holds at the next one', () => {
  // Only the fields 2.15.2 writes.
  const old = {
    schema: 'progress/1',
    plan: { path: 'plan.md', id: 'E1', digest: 'd', maxWidth: 4, roadmap: null, spec: null },
    piece: null,
    run: { status: 'in-progress', wave: 1, worktree: null, branch: null, base: null, test: null, waveTest: null, baseline: null, commits: 'none', waveGateOwed: null, question: null, updated: NOW },
    waves: [{ n: 1, tasks: [1], tests: [] }],
    steps: [{
      n: 1, title: 't1', wave: 1, deps: [], tier: 'sonnet', effort: 'medium', reviewTier: 'opus', gate: true, external: true,
      files: [], noCommit: true, mode: 'delegated', agent: 'general-purpose', status: 'pending', attempts: 0,
      rounds: 1, agentId: null, preLaunchReview: null, authorized: null, handoff: null, sha: null, replacedBy: null, note: null,
      outputs: null, brief: 'briefs/T1.md',
    }],
    finalGate: { status: 'pending', rounds: 0, lastVerdict: null },
    manual: [],
    history: [{ event: 'init', at: NOW }, { event: 'prelaunch-review', step: 1, value: 'defects', at: NOW }],
  };
  assert.deepEqual(nextAction(old), { action: 'prelaunch-review', steps: [1] });
  assert.deepEqual(nextAction(ok(old, { type: 'prelaunch-review', step: 1, value: 'pass' })), { action: 'authorize', steps: [1] });
  const held = ok(old, { type: 'prelaunch-review', step: 1, value: 'defects' });
  assert.equal(step(held, 1).status, 'skip-manual');
  assert.equal(step(held, 1).rounds, 2);
  assert.deepEqual(held.manual.map((m) => [m.kind, m.step, m.open]), [['prelaunch-failed', 1, true]]);
  assert.ok(!held.manual[0].text.includes('após duas rodadas'), held.manual[0].text);
  refusal(held, { type: 'answer', step: 1, value: 'rerun' }, 'aceitos: done, no, value');
  const oldHeld = structuredClone(old);
  Object.assign(oldHeld.steps[0], { status: 'skip-manual', rounds: 2 });
  oldHeld.manual.push({ kind: 'prelaunch-failed', step: 1, text: 'revisão prévia do passo 1 com defeitos após duas rodadas', open: true });
  const back = ok(oldHeld, { type: 'answer', step: 1, value: 'value', text: 'novo brief' });
  assert.equal(step(back, 1).status, 'pending');
  assert.equal(back.manual[0].open, false);
});

test('E164: a refused answer names the accepted values', () => {
  const answer = (n, value) => ({ type: 'answer', step: n, value });
  refusal(stopped5(), answer(5, 'value'), 'aceitos: done, no, rerun');
  refusal(withSteps(wave2(), { 2: { status: 'stopped' } }), answer(2, 'rerun'), 'aceitos: done, no');
  const held = ok(reviewed5(), { type: 'refuse', step: 5, value: 'refused' });
  refusal(held, answer(5, 'rerun'), 'aceitos: done, no, value');
  refusal(wave2(), answer(5, 'done'), 'aceitos: nenhum');
  refusal(wave2(), answer(1, 'done'), 'aceitos: nenhum');
  refusal(reviewed5(), { type: 'refuse', step: 5, value: 'no' }, 'aceitos: refused, not-named');
});

// ---- E165: external steps of every wave are pre-reviewed before the first launch ----

// Follows nextAction, passing every step, until the run stops to ask. authorize and prelaunch-review fail the test.
function driveToAsk(state) {
  let s = state;
  const launched = [];
  for (let i = 0; i < 40; i += 1) {
    const a = nextAction(s);
    if (a.action === 'ask') return { ask: a, launched };
    if (a.action === 'launch') {
      for (const x of a.steps) {
        launched.push(x.n);
        s = x.mode === 'inline'
          ? run(s, { type: 'inline-start', step: x.n }, { type: 'inline-result', step: x.n, value: 'pass' })
          : run(s, { type: 'launch', steps: [x.n] }, { type: 'report', step: x.n, value: 'pass' });
      }
    } else if (a.action === 'review') {
      s = ok(s, { type: 'review-result', step: a.step, value: 'pass' });
    } else if (a.action === 'wave-gate') {
      s = ok(s, { type: 'wave-gate', value: 'pass' });
    } else if (a.action === 'advance') {
      s = ok(s, { type: 'advance' });
    } else {
      assert.fail('unexpected action ' + JSON.stringify(a));
    }
  }
  assert.fail('the run never stopped to ask');
}

test('E165: external steps of later waves are pre-reviewed before the first launch', () => {
  const s = started();
  assert.equal(s.run.wave, 1);
  assert.equal(step(s, 1).status, 'pending');
  assert.equal(step(s, 5).wave, 2);
  assert.deepEqual(nextAction(s), { action: 'prelaunch-review', steps: [5] });
  const reviewed = ok(s, { type: 'prelaunch-review', step: 5, value: 'pass' });
  const next = nextAction(reviewed);
  assert.equal(next.action, 'launch');
  assert.equal(next.wave, 1);
  assert.deepEqual(next.steps.map((x) => x.n), [1]);

  // Only the fields 2.15.2 writes.
  const oldStep = (n, wave, deps, external) => ({
    n, title: 't' + n, wave, deps, tier: 'sonnet', effort: 'medium', reviewTier: external ? 'opus' : 'sonnet', gate: external, external,
    files: [], noCommit: true, mode: 'delegated', agent: 'general-purpose', status: 'pending', attempts: 0,
    rounds: 0, agentId: null, preLaunchReview: null, authorized: null, handoff: null, sha: null, replacedBy: null, note: null,
    outputs: null, brief: 'briefs/T' + n + '.md',
  });
  const old = {
    schema: 'progress/1',
    plan: { path: 'plan.md', id: 'E1', digest: 'd', maxWidth: 4, roadmap: null, spec: null },
    piece: null,
    run: { status: 'in-progress', wave: 1, worktree: null, branch: null, base: null, test: null, waveTest: null, baseline: null, commits: 'none', waveGateOwed: null, question: null, updated: NOW },
    waves: [{ n: 1, tasks: [1], tests: [] }, { n: 2, tasks: [2], tests: [] }],
    steps: [oldStep(1, 1, [], false), oldStep(2, 2, [1], true)],
    finalGate: { status: 'pending', rounds: 0, lastVerdict: null },
    manual: [],
    history: [{ event: 'init', at: NOW }],
  };
  assert.deepEqual(nextAction(old), { action: 'prelaunch-review', steps: [2] });
  const oldNext = nextAction(ok(old, { type: 'prelaunch-review', step: 2, value: 'pass' }));
  assert.equal(oldNext.action, 'launch');
  assert.equal(oldNext.wave, 1);
  assert.deepEqual(oldNext.steps.map((x) => x.n), [1]);

  // C4: a voided review of a later-wave step comes back before any launch.
  const changed = ok(reviewed, { type: 'card-changed', step: 5 });
  assert.equal(changed.run.wave, 1);
  assert.deepEqual(nextAction(changed), { action: 'prelaunch-review', steps: [5] });

  // R9: a step whose dependency is already held is not reviewed.
  const skipped = withSteps(started(), { 1: { status: 'skip', outputs: false } });
  assert.equal(step(skipped, 5).preLaunchReview, null);
  assert.notEqual(nextAction(skipped).action, 'prelaunch-review');
});

test('E165: a later-wave step held by the early review does not stop the earlier waves', () => {
  const s = started();
  assert.deepEqual(nextAction(s), { action: 'prelaunch-review', steps: [5] });
  const held = ok(s, { type: 'prelaunch-review', step: 5, value: 'defects' });
  assert.equal(step(held, 5).status, 'skip-manual');
  assert.equal(step(held, 6).status, 'waiting-manual');
  const first = nextAction(held);
  assert.equal(first.action, 'launch');
  assert.deepEqual(first.steps.map((x) => x.n), [1]);
  const end = driveToAsk(held);
  assert.deepEqual(end.launched.sort((a, b) => a - b), [1, 2, 3, 4]);
  assert.deepEqual(end.ask.manual.map((m) => [m.kind, m.step, m.open]), [['prelaunch-failed', 5, true]]);
});

test('E165: an early-reviewed step moved to waiting-manual does not deadlock the run', () => {
  const s = started();
  assert.deepEqual(nextAction(s), { action: 'prelaunch-review', steps: [5] });
  const reviewed = ok(s, { type: 'prelaunch-review', step: 5, value: 'pass' });
  const held = ok(reviewed, { type: 'hold', step: 1 });
  assert.equal(step(held, 5).status, 'waiting-manual');
  refused(held, { type: 'card-changed', step: 5 }, 'wrong-status');
  const end = driveToAsk(held);
  assert.deepEqual(end.launched, []);
  assert.deepEqual(end.ask.manual.map((m) => [m.step, m.open]), [[1, true]]);
});

test('refuse not-named then authorize returns to pending', () => {
  refused(wave2(), { type: 'refuse', step: 5, value: 'refused' }, 'wrong-status');
  const r = ok(reviewed5(), { type: 'refuse', step: 5, value: 'not-named' });
  assert.equal(step(r, 5).status, 'skip-manual');
  assert.equal(r.manual[0].kind, 'not-named');
  const a = ok(r, { type: 'authorize', step: 5 }, T1);
  assert.equal(step(a, 5).status, 'pending');
  assert.equal(step(a, 5).authorized, T1);
  assert.equal(a.manual[0].open, false);
  assert.equal(step(ok(a, { type: 'launch', steps: [5] }), 5).status, 'launched');
});

test('answer done on stopped is pass', () => {
  const s = ok(stopped5(), { type: 'answer', step: 5, value: 'done' });
  assert.equal(step(s, 5).status, 'pass');
  assert.equal(s.manual[0].open, false);
  const no = ok(stopped5(), { type: 'answer', step: 5, value: 'no' });
  assert.equal(step(no, 5).status, 'stopped');
  assert.deepEqual(no.manual.map((m) => [m.kind, m.open]), [['refused', false]]);
  refused(stopped5(), { type: 'answer', step: 5, value: 'value' }, 'wrong-status');
  refused(wave2(), { type: 'answer', step: 5, value: 'done' }, 'wrong-status');
});

test('answer value writes the note and returns to pending', () => {
  const held = ok(reviewed5(), { type: 'refuse', step: 5, value: 'refused' });
  const v = ok(held, { type: 'answer', step: 5, value: 'value', text: 'use o id 42' });
  assert.equal(step(v, 5).status, 'pending');
  assert.equal(step(v, 5).note, 'use o id 42');
  assert.equal(step(v, 5).preLaunchReview, null);
  assert.equal(step(v, 5).authorized, null);
  assert.equal(v.manual[0].open, false);
  assert.equal(step(ok(held, { type: 'answer', step: 5, value: 'done' }), 5).status, 'pass');
  const no = ok(held, { type: 'answer', step: 5, value: 'no' });
  assert.equal(step(no, 5).status, 'skip-manual');
  assert.equal(no.manual[0].kind, 'refused');
});

// Final-fix E7: DEC-206, run presa em onda anterior, entradas manuais antes do portão final.
test('review action names opus for a gated step whatever the routing reviewTier', () => {
  const c = withSteps(approved(stateFor()), { 1: { status: 'review-owed', gate: true, reviewTier: 'sonnet' } });
  assert.deepEqual(nextAction(c), { action: 'review', step: 1, steps: [1], reviewTier: 'opus' });
});

// Percorre as ondas deixando T3 e T5 retidos e avança até a última onda.
function pastHeld() {
  let s = run(
    started(),
    { type: 'launch', steps: [1] },
    { type: 'report', step: 1, value: 'pass' },
    { type: 'wave-gate', value: 'pass' },
    { type: 'advance' },
    { type: 'hold', step: 3 },
    { type: 'launch', steps: [2] },
    { type: 'report', step: 2, value: 'pass' },
    { type: 'prelaunch-review', step: 5, value: 'pass' },
    { type: 'refuse', step: 5, value: 'not-named' },
  );
  while (nextAction(s).action === 'wave-gate' || nextAction(s).action === 'advance') {
    s = ok(s, nextAction(s).action === 'advance' ? { type: 'advance' } : { type: 'wave-gate', value: 'pass' });
  }
  return s;
}

test('a held step released after the wave advanced can run again', () => {
  const s0 = pastHeld();
  assert.ok(s0.run.wave > step(s0, 3).wave, 'the wave advanced past T3');
  const v = ok(s0, { type: 'answer', step: 3, value: 'value', text: 'x' });
  assert.equal(v.run.wave, step(v, 3).wave);
  assert.equal(nextAction(v).action, 'launch');
  assert.equal(step(ok(v, { type: 'launch', steps: [3] }), 3).status, 'launched');
  const r = ok(s0, { type: 'release', step: 3 });
  assert.equal(r.run.wave, step(r, 3).wave);
  assert.equal(step(ok(r, { type: 'launch', steps: [3] }), 3).status, 'launched');
  const a = ok(ok(s0, { type: 'authorize', step: 5 }), { type: 'prelaunch-review', step: 5, value: 'pass' }, T1);
  assert.equal(a.run.wave, step(a, 5).wave);
});

test('open manual entries are asked before the final gate', () => {
  let s = pastHeld();
  for (let i = 0; i < 20 && nextAction(s).action !== 'ask'; i++) {
    const n = nextAction(s);
    if (n.action === 'launch') {
      for (const l of n.steps) {
        s = ok(s, { type: 'launch', steps: [l.n] });
        s = ok(s, { type: 'report', step: l.n, value: 'pass' });
        if (step(s, l.n).status === 'review-owed') s = ok(s, { type: 'review-result', step: l.n, value: 'pass' });
      }
    } else if (n.action === 'wave-gate') s = ok(s, { type: 'wave-gate', value: 'pass' });
    else if (n.action === 'advance') s = ok(s, { type: 'advance' });
    else break;
  }
  assert.equal(s.steps.some((x) => x.status === 'pending'), false);
  const open = s.manual.filter((m) => m.open);
  assert.deepEqual(open.map((m) => m.step), [3, 5]);
  assert.deepEqual(nextAction(s), { action: 'ask', manual: open });
  s = ok(s, { type: 'answer', step: 3, value: 'no' });
  s = ok(s, { type: 'answer', step: 5, value: 'no' });
  assert.deepEqual(nextAction(s), { action: 'final-gate' });
});

// ---------------------------------------------------------------------------
// Task 4: CLI progress.mjs
// ---------------------------------------------------------------------------
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { main as progressMain, readState, writeState } from './progress.mjs';

const PROGRESS = path.join(here, 'progress.mjs');
const FIXTURES = path.join(here, '..', '..', '..', 'scripts', 'fixtures');
const GIT = ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false'];

function sh(cwd, cmd, args) {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8' });
  assert.equal(r.status, 0, cmd + ' ' + args.join(' ') + ': ' + r.stderr);
  return r.stdout.trim();
}

function sandbox() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'progress-'));
  fs.mkdirSync(path.join(dir, 'plan-tool'));
  fs.mkdirSync(path.join(dir, 'spec-tool'));
  fs.copyFileSync(path.join(FIXTURES, 'plan-tool', 'plan.md'), path.join(dir, 'plan-tool', 'plan.md'));
  fs.copyFileSync(path.join(FIXTURES, 'spec-tool', 'spec.md'), path.join(dir, 'spec-tool', 'spec.md'));
  sh(dir, 'git', ['init', '-q', '-b', 'main']);
  sh(dir, 'git', [...GIT, 'add', '-A']);
  sh(dir, 'git', [...GIT, 'commit', '-q', '-m', 'init']);
  return {
    dir,
    plan: path.join(dir, 'plan-tool', 'plan.md'),
    state: path.join(dir, 'plan-tool', 'progress.json'),
    done: () => fs.rmSync(dir, { recursive: true, force: true }),
  };
}

function cli(args) {
  const r = spawnSync(process.execPath, [PROGRESS, ...args], { encoding: 'utf8' });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

function cliEnv(args, env) {
  const r = spawnSync(process.execPath, [PROGRESS, ...args], { encoding: 'utf8', env: { ...process.env, ...env } });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const writeJson = (f, o) => fs.writeFileSync(f, JSON.stringify(o, null, 2) + '\n');

function withSandbox(fn) {
  const sb = sandbox();
  try {
    return fn(sb);
  } finally {
    sb.done();
  }
}

test('AC7: plan without data block is refused pointing to adoption', () => withSandbox((sb) => {
  fs.writeFileSync(sb.plan, '# Plano\n\nSó prosa, sem bloco de dados.\n');
  const r = cli(['init', sb.plan, '--json']);
  assert.equal(r.code, 1);
  const j = JSON.parse(r.out);
  assert.equal(j.code, 'plan-no-data-block');
  assert.equal(j.ok, false);
  assert.ok(j.errors[0].message.includes('plan-writer') && j.errors[0].message.includes('adoção'));
  assert.equal(fs.existsSync(sb.state), false);
  assert.equal(fs.existsSync(path.join(path.dirname(sb.plan), 'briefs')), false);
}));

for (const width of [null, 2]) {
  test('AC3: init through the CLI matches plan-tool map' + (width ? ' (max-width 2)' : ''), () => withSandbox((sb) => {
    const args = ['init', sb.plan];
    if (width) args.push('--max-width', String(width));
    const r = cli(args);
    assert.equal(r.code, 0, r.err);
    const state = readJson(sb.state);
    const text = fs.readFileSync(sb.plan, 'utf8');
    const c = checkPlan(text, { planPath: sb.plan });
    const m = buildMap(c.data, c.levels, { maxWidth: width ?? 4 });
    assert.deepEqual(state.waves.map(({ n, tasks }) => ({ n, tasks })), m.waves.map((w) => ({ n: w.n, tasks: w.tasks.map((t) => t.n) })));
    for (const w of m.waves) {
      for (const t of w.tasks) {
        const s = state.steps.find((x) => x.n === t.n);
        assert.equal(s.tier, t.tier);
        assert.equal(s.effort, t.effort);
        assert.equal(s.reviewTier, t.reviewTier);
        assert.equal(s.gate, t.gate);
        assert.equal(s.external, t.external);
        assert.equal(s.wave, w.n);
      }
    }
    assert.equal(state.plan.maxWidth, width ?? 4);
    for (let n = 1; n <= 6; n++) assert.ok(fs.existsSync(path.join(path.dirname(sb.plan), 'briefs', 'T' + n + '.md')));
    assert.ok(!fs.readFileSync(path.join(path.dirname(sb.plan), 'briefs', 'T1.md'), 'utf8').includes('\r'));
  }));
}

test('init refuses plan-invalid and state-exists; --restart recreates', () => withSandbox((sb) => {
  const good = fs.readFileSync(sb.plan, 'utf8');
  fs.writeFileSync(sb.plan, good.replace('"deps": []', '"deps": [99]'));
  const bad = cli(['init', sb.plan, '--json']);
  assert.equal(bad.code, 1);
  assert.equal(JSON.parse(bad.out).code, 'plan-invalid');
  assert.equal(fs.existsSync(sb.state), false);
  fs.writeFileSync(sb.plan, good);
  assert.equal(cli(['init', sb.plan]).code, 0);
  const again = cli(['init', sb.plan, '--json']);
  assert.equal(again.code, 1);
  assert.equal(JSON.parse(again.out).code, 'state-exists');
  assert.equal(cli(['apply', sb.state, 'approve-map']).code, 0);
  assert.equal(readJson(sb.state).run.status, 'in-progress');
  assert.equal(cli(['init', sb.plan, '--restart']).code, 0);
  assert.equal(readJson(sb.state).run.status, 'map-ready');
}));

test('E160: init --restart refuses to replace the state of another plan', () => withSandbox((sb) => {
  assert.equal(cli(['init', sb.plan]).code, 0);
  const folder = path.dirname(sb.plan);
  const other = path.join(folder, 'other-plan.md');
  fs.copyFileSync(sb.plan, other);
  const ownerPath = readJson(sb.state).plan.path;
  const otherPath = ownerPath.replace(/plan\.md$/, 'other-plan.md');
  const files = [sb.state, path.join(folder, 'briefs', 'T1.md'), path.join(folder, 'briefs', 'digests.json')];
  const before = files.map((f) => fs.readFileSync(f));

  for (const extra of [['--restart'], []]) {
    const r = cli(['init', other, ...extra, '--json']);
    assert.equal(r.code, 1);
    const j = JSON.parse(r.out);
    assert.equal(j.code, 'state-other-plan');
    assert.ok(j.errors[0].message.includes(ownerPath), j.errors[0].message);
    assert.ok(j.errors[0].message.includes(otherPath), j.errors[0].message);
  }
  files.forEach((f, i) => assert.ok(fs.readFileSync(f).equals(before[i]), f));
}));

test('E160: init --restart of the same plan still rebuilds the state', () => withSandbox((sb) => {
  assert.equal(cli(['init', sb.plan]).code, 0);
  const ownerPath = readJson(sb.state).plan.path;
  assert.equal(cli(['apply', sb.state, 'approve-map']).code, 0);
  const again = cli(['init', sb.plan, '--json']);
  assert.equal(again.code, 1);
  const j = JSON.parse(again.out);
  assert.equal(j.code, 'state-exists');
  assert.ok(j.errors[0].message.includes(ownerPath), j.errors[0].message);
  assert.equal(cli(['init', sb.plan, '--restart']).code, 0);
  assert.equal(readJson(sb.state).run.status, 'map-ready');

  // An unreadable state or one of another schema has no known owner.
  fs.writeFileSync(sb.state, 'not json\n');
  assert.equal(cli(['init', sb.plan, '--restart']).code, 0);
  assert.equal(readJson(sb.state).run.status, 'map-ready');
  writeJson(sb.state, { schema: 'progress/0', plan: { path: 'elsewhere/plan.md' } });
  assert.equal(cli(['init', sb.plan, '--restart']).code, 0);
  assert.equal(readJson(sb.state).plan.path, ownerPath);
}));

test('init records the default base', () => withSandbox((sb) => {
  const head = sh(sb.dir, 'git', ['rev-parse', 'HEAD']);
  assert.equal(cli(['init', sb.plan]).code, 0);
  let state = readJson(sb.state);
  assert.equal(state.run.base, head);
  assert.ok(state.history.some((h) => h.event === 'default' && h.what === 'base' && h.value === head));

  sh(sb.dir, 'git', ['checkout', '-q', '-b', 'feat']);
  fs.writeFileSync(path.join(sb.dir, 'extra.txt'), 'x\n');
  sh(sb.dir, 'git', [...GIT, 'add', 'extra.txt']);
  sh(sb.dir, 'git', [...GIT, 'commit', '-q', '-m', 'more']);
  assert.equal(cli(['init', sb.plan, '--restart']).code, 0);
  state = readJson(sb.state);
  assert.equal(state.run.base, head);
  assert.notEqual(sh(sb.dir, 'git', ['rev-parse', 'HEAD']), head);
}));

test('AC2: next in a fresh process returns the next action from the file alone', () => withSandbox((sb) => {
  assert.equal(cli(['init', sb.plan]).code, 0);
  const state = readJson(sb.state);
  state.run.status = 'in-progress';
  state.run.wave = 2;
  const st = (n) => state.steps.find((s) => s.n === n);
  st(1).status = 'pass';
  st(2).status = 'launched';
  st(2).agentId = 'a2';
  st(5).status = 'review-owed';
  writeJson(sb.state, state);
  let r = cli(['next', sb.state, '--json']);
  assert.equal(r.code, 0, r.err);
  let j = JSON.parse(r.out);
  assert.equal(j.tool, 'progress');
  assert.equal(j.command, 'next');
  assert.deepEqual(j.action, { action: 'await', steps: [2], agentIds: ['a2'] });
  st(2).status = 'pass';
  writeJson(sb.state, state);
  r = cli(['next', sb.state, '--json']);
  j = JSON.parse(r.out);
  assert.deepEqual(j.action, { action: 'review', step: 5, steps: [5], reviewTier: 'opus' });
}));

test('AC1: apply refused leaves the file byte-identical', () => withSandbox((sb) => {
  assert.equal(cli(['init', sb.plan]).code, 0);
  const state = readJson(sb.state);
  state.run.status = 'in-progress';
  state.run.wave = 2;
  writeJson(sb.state, state);
  const before = fs.readFileSync(sb.state);
  const r = cli(['apply', sb.state, 'launch', '--steps', '2']);
  assert.equal(r.code, 1);
  assert.match(r.err, /dependency-not-passed/);
  assert.ok(fs.readFileSync(sb.state).equals(before));
}));

test('apply --events --json prints a single signed line', () => withSandbox((sb) => {
  initSandbox(sb);
  const expect = stateDigest(readJson(sb.state));
  const r = cli(['apply', sb.state, '--events', payloadOf(expect, [{ type: 'approve-map' }]), '--nonce', 'N9', '--json']);
  assert.equal(r.code, 0, r.err);
  assert.ok(!r.out.trim().includes('\n'), r.out);
  assert.equal(JSON.parse(r.out).ok, true);
}));

test('apply accepted writes LF and appends history', () => withSandbox((sb) => {
  assert.equal(cli(['init', sb.plan]).code, 0);
  const r = cli(['apply', sb.state, 'approve-map', '--json']);
  assert.equal(r.code, 0, r.err);
  assert.equal(JSON.parse(r.out).ok, true);
  const bytes = fs.readFileSync(sb.state, 'utf8');
  assert.ok(!bytes.includes('\r') && bytes.endsWith('}\n') && bytes.charCodeAt(0) !== 0xfeff);
  const state = JSON.parse(bytes);
  assert.equal(state.run.status, 'in-progress');
  assert.equal(state.history.at(-1).event, 'approve-map');
}));

test('state file in CRLF with BOM is read and rewritten in LF', () => withSandbox((sb) => {
  assert.equal(cli(['init', sb.plan]).code, 0);
  const text = fs.readFileSync(sb.state, 'utf8').replace(/\n/g, '\r\n');
  fs.writeFileSync(sb.state, '﻿' + text);
  assert.equal(cli(['next', sb.state]).code, 0);
  assert.equal(cli(['apply', sb.state, 'approve-map']).code, 0);
  const raw = fs.readFileSync(sb.state);
  assert.notEqual(raw[0], 0xef);
  assert.ok(!raw.toString('utf8').includes('\r'));
  assert.equal(JSON.parse(raw.toString('utf8')).run.status, 'in-progress');
}));

test('next returns plan-changed after the plan text changes', () => withSandbox((sb) => {
  assert.equal(cli(['init', sb.plan]).code, 0);
  assert.equal(cli(['apply', sb.state, 'approve-map']).code, 0);
  fs.appendFileSync(sb.plan, '\nNota nova no fim.\n');
  const before = fs.readFileSync(sb.state);
  const r = cli(['next', sb.state, '--json']);
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(JSON.parse(r.out).action, { action: 'plan-changed' });
  assert.ok(fs.readFileSync(sb.state).equals(before));
}));

test('plan with an id outside the rule after init: next and read ask to rename, plan-changed stays for content edits', () => withSandbox((sb) => {
  assert.equal(cli(['init', sb.plan]).code, 0);
  const spec = path.join(path.dirname(sb.plan), '..', 'spec-tool', 'spec.md');
  for (const f of [sb.plan, spec]) fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('"id": "E1",', '"id": "Plano B",'));
  const before = fs.readFileSync(sb.state);
  const n = JSON.parse(cli(['next', sb.state, '--json']).out).action;
  assert.equal(n.action, 'ask');
  assert.match(n.question, /id-invalid/);
  assert.match(n.question, /renomeie o id em plan\.md e spec\.md/);
  assert.match(n.question, /init --restart/);
  const j = JSON.parse(cli(['read', sb.state, '--nonce', 'N', '--json']).out);
  assert.equal(j.planChanged, true);
  assert.match(j.planAsk, /id-invalid/);
  assert.match(j.planAsk, /init --restart/);
  assert.ok(j.planAsk.length < 600);
  assert.ok(fs.readFileSync(sb.state).equals(before));
}));

for (const which of ['spec', 'plan']) test('id outside the rule only in ' + which + '.md still asks to rename, with the relaunch instruction', () => withSandbox((sb) => {
  assert.equal(cli(['init', sb.plan]).code, 0);
  const spec = path.join(path.dirname(sb.plan), '..', 'spec-tool', 'spec.md');
  const f = which === 'spec' ? spec : sb.plan;
  fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('"id": "E1",', '"id": "Plano B",'));
  const n = JSON.parse(cli(['next', sb.state, '--json']).out).action;
  assert.equal(n.action, 'ask');
  assert.match(n.question, /id-invalid/);
  assert.match(n.question, /init --restart e relance sem answers/);
  const j = JSON.parse(cli(['read', sb.state, '--nonce', 'N', '--json']).out);
  assert.match(j.planAsk, /id-invalid/);
}));

test('spec item id changed after init (not the top-level id): plan-changed, no ask', () => withSandbox((sb) => {
  assert.equal(cli(['init', sb.plan]).code, 0);
  const spec = path.join(path.dirname(sb.plan), '..', 'spec-tool', 'spec.md');
  const t = fs.readFileSync(spec, 'utf8');
  assert.match(t, /"id": "AC1"/);
  fs.writeFileSync(spec, t.replace('"id": "AC1"', '"id": "ac1"'));
  const n = JSON.parse(cli(['next', sb.state, '--json']).out).action;
  assert.deepEqual(n, { action: 'plan-changed' });
  const j = JSON.parse(cli(['read', sb.state, '--nonce', 'N', '--json']).out);
  assert.equal(j.planChanged, true);
  assert.equal('planAsk' in j, false);
}));

test('ruling id r1 in the plan (item id, top-level id valid): plan-changed, no ask', () => withSandbox((sb) => {
  assert.equal(cli(['init', sb.plan]).code, 0);
  fs.writeFileSync(sb.plan, fs.readFileSync(sb.plan, 'utf8').replace('"id": "R1",', '"id": "r1",'));
  const n = JSON.parse(cli(['next', sb.state, '--json']).out).action;
  assert.deepEqual(n, { action: 'plan-changed' });
  const j = JSON.parse(cli(['read', sb.state, '--nonce', 'N', '--json']).out);
  assert.equal(j.planChanged, true);
  assert.equal('planAsk' in j, false);
}));

test('spec acceptance item with the literal id "id": plan-changed, no ask', () => withSandbox((sb) => {
  assert.equal(cli(['init', sb.plan]).code, 0);
  const spec = path.join(path.dirname(sb.plan), '..', 'spec-tool', 'spec.md');
  fs.writeFileSync(spec, fs.readFileSync(spec, 'utf8').replace('"id": "AC1"', '"id": "id"'));
  const n = JSON.parse(cli(['next', sb.state, '--json']).out).action;
  assert.deepEqual(n, { action: 'plan-changed' });
  const j = JSON.parse(cli(['read', sb.state, '--nonce', 'N', '--json']).out);
  assert.equal(j.planChanged, true);
  assert.equal('planAsk' in j, false);
}));

test('spec.md missing in a folder named id-invalid: plan-changed, no ask', () => withSandbox((sb) => {
  assert.equal(cli(['init', sb.plan]).code, 0);
  const spec = path.join(path.dirname(sb.plan), '..', 'spec-tool', 'spec.md');
  const t = fs.readFileSync(spec, 'utf8');
  fs.rmSync(spec);
  const n = JSON.parse(cli(['next', sb.state, '--json']).out).action;
  assert.deepEqual(n, { action: 'plan-changed' });
  const j = JSON.parse(cli(['read', sb.state, '--nonce', 'N', '--json']).out);
  assert.equal('planAsk' in j, false);
  fs.writeFileSync(spec, t);
}));

test('read has no planAsk while the plan is valid, even after a content edit', () => withSandbox((sb) => {
  assert.equal(cli(['init', sb.plan]).code, 0);
  fs.appendFileSync(sb.plan, '\nmudou\n');
  const j = JSON.parse(cli(['read', sb.state, '--nonce', 'N', '--json']).out);
  assert.equal(j.planChanged, true);
  assert.equal('planAsk' in j, false);
}));

test('plan refused by a new check rule after init (evidence-connector): next and read name the rule, not plan-changed', () => withSandbox((sb) => {
  assert.equal(cli(['init', sb.plan]).code, 0);
  const t = fs.readFileSync(sb.plan, 'utf8');
  const cmd = '"command": "node --test tests/e1.test.mjs"';
  assert.ok(t.includes(cmd));
  fs.writeFileSync(sb.plan, t.replace(cmd, '"command": "node --test a.test.mjs and node --test b.test.mjs"'));
  const before = fs.readFileSync(sb.state);
  const n = JSON.parse(cli(['next', sb.state, '--json']).out).action;
  assert.equal(n.action, 'ask');
  assert.match(n.question, /regra nova do check \(evidence-connector: /);
  assert.match(n.question, /corrija plan\.md \(ou spec\.md\), rode init --restart e relance sem answers/);
  const j = JSON.parse(cli(['read', sb.state, '--nonce', 'N', '--json']).out);
  assert.equal(j.planChanged, true);
  assert.match(j.planAsk, /evidence-connector/);
  assert.ok(j.planAsk.length < 600);
  assert.ok(fs.readFileSync(sb.state).equals(before));
}));

test('plan refused by a new check rule after init (dep-forward): next and read name the rule, not plan-changed', () => withSandbox((sb) => {
  assert.equal(cli(['init', sb.plan]).code, 0);
  const t = fs.readFileSync(sb.plan, 'utf8');
  const deps = /"deps": \[\s*1\s*\]/;
  assert.match(t, deps);
  fs.writeFileSync(sb.plan, t.replace(deps, '"deps": [1, 3]'));
  const before = fs.readFileSync(sb.state);
  const n = JSON.parse(cli(['next', sb.state, '--json']).out).action;
  assert.equal(n.action, 'ask');
  assert.match(n.question, /regra nova do check \(dep-forward: /);
  assert.match(n.question, /corrija plan\.md \(ou spec\.md\), rode init --restart e relance sem answers/);
  const j = JSON.parse(cli(['read', sb.state, '--nonce', 'N', '--json']).out);
  assert.equal(j.planChanged, true);
  assert.match(j.planAsk, /dep-forward/);
  assert.ok(j.planAsk.length < 600);
  assert.ok(fs.readFileSync(sb.state).equals(before));
}));

test('plan refused by a new check rule after init (test-first-no-test): next and read name the rule, not plan-changed', () => withSandbox((sb) => {
  assert.equal(cli(['init', sb.plan]).code, 0);
  const t = fs.readFileSync(sb.plan, 'utf8');
  const own = /"testFirst": true,[\s\S]*?"test": \[[^\]]*\]/.exec(t);
  assert.ok(own);
  fs.writeFileSync(sb.plan, t.replace(own[0], own[0].replace(/"test": \[[^\]]*\]$/, '"test": []')));
  const before = fs.readFileSync(sb.state);
  const n = JSON.parse(cli(['next', sb.state, '--json']).out).action;
  assert.equal(n.action, 'ask');
  assert.match(n.question, /regra nova do check \(test-first-no-test: /);
  assert.match(n.question, /corrija plan\.md \(ou spec\.md\), rode init --restart e relance sem answers/);
  const j = JSON.parse(cli(['read', sb.state, '--nonce', 'N', '--json']).out);
  assert.equal(j.planChanged, true);
  assert.match(j.planAsk, /test-first-no-test/);
  assert.ok(j.planAsk.length < 600);
  assert.ok(fs.readFileSync(sb.state).equals(before));
}));

test('E157: an old state whose plan has a placeholder gets the new-rule question, not plan-changed', () => withSandbox((sb) => {
  assert.equal(cli(['init', sb.plan]).code, 0);
  const t = fs.readFileSync(sb.plan, 'utf8');
  const own = /"create": \[[^\]]*"src\/store\.mjs"/.exec(t);
  assert.ok(own);
  fs.writeFileSync(sb.plan, t.replace(own[0], own[0].replace('src/store.mjs', 'src/store-<AAAAMMDD>.mjs')));
  const before = fs.readFileSync(sb.state);
  const n = JSON.parse(cli(['next', sb.state, '--json']).out).action;
  assert.equal(n.action, 'ask');
  assert.match(n.question, /regra nova do check \(file-placeholder: /);
  assert.match(n.question, /corrija plan\.md \(ou spec\.md\), rode init --restart e relance sem answers/);
  const j = JSON.parse(cli(['read', sb.state, '--nonce', 'N', '--json']).out);
  assert.equal(j.planChanged, true);
  assert.match(j.planAsk, /file-placeholder/);
  assert.ok(j.planAsk.length < 600);
  assert.ok(fs.readFileSync(sb.state).equals(before));
}));

test('E157: an old state whose plan reads the roadmap folder gets the new-rule question (evidence-roadmap-folder)', () => withSandbox((sb) => {
  assert.equal(cli(['init', sb.plan]).code, 0);
  const t = fs.readFileSync(sb.plan, 'utf8');
  const own = '"command": "node --test tests/e1.test.mjs"';
  assert.ok(t.includes(own));
  fs.writeFileSync(sb.plan, t.replace(own, '"command": "grep -c x docs/plans/roadmap-exemplo/log.md"'));
  const before = fs.readFileSync(sb.state);
  const n = JSON.parse(cli(['next', sb.state, '--json']).out).action;
  assert.equal(n.action, 'ask');
  assert.match(n.question, /regra nova do check \(evidence-roadmap-folder: /);
  assert.match(n.question, /corrija plan\.md \(ou spec\.md\), rode init --restart e relance sem answers/);
  const j = JSON.parse(cli(['read', sb.state, '--nonce', 'N', '--json']).out);
  assert.equal(j.planChanged, true);
  assert.match(j.planAsk, /evidence-roadmap-folder/);
  assert.ok(j.planAsk.length < 600);
  assert.ok(fs.readFileSync(sb.state).equals(before));
}));

test('next and apply refuse state-schema', () => withSandbox((sb) => {
  assert.equal(cli(['init', sb.plan]).code, 0);
  const state = readJson(sb.state);
  state.schema = 'progress/2';
  writeJson(sb.state, state);
  const before = fs.readFileSync(sb.state);
  for (const args of [['next', sb.state, '--json'], ['apply', sb.state, 'approve-map', '--json']]) {
    const r = cli(args);
    assert.equal(r.code, 1);
    assert.equal(JSON.parse(r.out).code, 'state-schema');
  }
  assert.ok(fs.readFileSync(sb.state).equals(before));
}));

test('writeState refuses concurrent-change', () => withSandbox((sb) => {
  assert.equal(cli(['init', sb.plan]).code, 0);
  const { state, bytes } = readState(sb.state);
  fs.writeFileSync(sb.state, 'alheio\n');
  assert.throws(() => writeState(sb.state, bytes, state), (e) => e.code === 'concurrent-change');
  assert.equal(fs.readFileSync(sb.state, 'utf8'), 'alheio\n');
  assert.deepEqual(fs.readdirSync(path.dirname(sb.state)).filter((f) => f.endsWith('.tmp')), []);
}));

test('usage errors exit 2', () => withSandbox((sb) => {
  assert.equal(cli([]).code, 2);
  assert.equal(cli(['nope']).code, 2);
  assert.equal(cli(['init', sb.plan, '--max-width', 'x']).code, 2);
  assert.equal(cli(['init', sb.plan, '--max-width', '0']).code, 2);
  assert.equal(cli(['init', sb.plan, '--bogus']).code, 2);
  assert.equal(cli(['init', path.join(sb.dir, 'missing.md')]).code, 2);
  assert.equal(cli(['next', path.join(sb.dir, 'missing.json')]).code, 2);
  assert.equal(cli(['init', sb.plan]).code, 0);
  assert.equal(cli(['apply', sb.state, 'launch', '--steps', '1,x']).code, 2);
  assert.equal(cli(['apply', sb.state, 'no-such-event']).code, 2);
  assert.equal(cli(['apply', sb.state]).code, 2);
  fs.writeFileSync(sb.state, '{ não é json');
  assert.equal(cli(['show', sb.state]).code, 2);
}));

test('show prints one row per step', () => withSandbox((sb) => {
  assert.equal(cli(['init', sb.plan]).code, 0);
  const r = cli(['show', sb.state]);
  assert.equal(r.code, 0);
  const rows = r.out.split('\n').filter((l) => /^\d+ \| /.test(l));
  assert.equal(rows.length, 6);
  assert.match(r.out, /map-ready/);
}));

// ---- E96 AC1: the progress of a running execution, read without writing
const SHOW_HEADER = ['n', 'título', 'onda', 'nível/effort', 'portão', 'externo', 'status', 'tentativas', 'sha'].join(' | ');
const rowNumbers = (out) => out.split('\n').filter((l) => /^\d+ \| /.test(l)).map((l) => Number(l.split(' ')[0]));
// init, approve-map and launch of every step of wave 1, as the recorded state names them.
function launchWaveOne(sb) {
  assert.equal(cli(['init', sb.plan]).code, 0);
  assert.equal(cli(['apply', sb.state, 'approve-map']).code, 0);
  const wave = readJson(sb.state).steps.filter((s) => s.wave === 1).map((s) => s.n);
  const r = cli(['apply', sb.state, 'launch', '--steps', wave.join(',')]);
  assert.equal(r.code, 0, r.err);
  return wave;
}
const snapshot = (file) => ({ bytes: fs.readFileSync(file), mtime: fs.statSync(file, { bigint: true }).mtimeNs });

test('E96 AC1: show --current --json prints the current wave and its steps in one line and writes nothing', () => withSandbox((sb) => {
  const wave = launchWaveOne(sb);
  assert.ok(wave.length > 0);
  const before = snapshot(sb.state);
  const r = cli(['show', sb.state, '--current', '--json']);
  assert.equal(r.code, 0, r.err);
  assert.ok(r.out.endsWith('\n') && !r.out.trimEnd().includes('\n'), r.out);
  const j = JSON.parse(r.out);
  assert.deepEqual(Object.keys(j), ['tool', 'command', 'path', 'ok', 'run', 'current', 'errors', 'warnings']);
  const state = readJson(sb.state);
  assert.deepEqual(j, {
    tool: 'progress', command: 'show', path: sb.state, ok: true,
    run: { status: state.run.status, wave: 1 },
    current: state.steps.filter((s) => wave.includes(s.n)).map((s) => ({ n: s.n, title: s.title, wave: 1, status: 'launched', attempts: s.attempts, sha: null })),
    errors: [], warnings: [],
  });
  assert.deepEqual(Object.keys(j.current[0]), ['n', 'title', 'wave', 'status', 'attempts', 'sha']);
  const after = snapshot(sb.state);
  assert.ok(after.bytes.equals(before.bytes));
  assert.equal(after.mtime, before.mtime);
  assert.deepEqual(fs.readdirSync(path.dirname(sb.state)).filter((f) => /^\.progress-.*\.tmp$/.test(f)), []);
}));

test('E96 AC1: show --current without --json prints the run line and only the current steps, with those held elsewhere', () => withSandbox((sb) => {
  const wave = launchWaveOne(sb);
  let r = cli(['show', sb.state, '--current']);
  assert.equal(r.code, 0, r.err);
  assert.equal(r.out.split('\n')[0], 'Execução: ' + readJson(sb.state).run.status + ' (onda 1)');
  assert.equal(r.out.split('\n')[1], SHOW_HEADER);
  assert.deepEqual(rowNumbers(r.out), wave);
  const state = readJson(sb.state);
  const later = state.steps.filter((s) => s.wave !== 1);
  assert.ok(later.length >= 3);
  later[0].status = 'waiting-manual';
  later[1].status = 'review-owed';
  later[1].sha = 'abc1234';
  later[2].status = 'launched';
  writeJson(sb.state, state);
  const held = [...wave, later[0].n, later[1].n, later[2].n].sort((a, b) => a - b);
  r = cli(['show', sb.state, '--current']);
  assert.deepEqual(rowNumbers(r.out), held);
  const j = JSON.parse(cli(['show', sb.state, '--current', '--json']).out);
  assert.deepEqual(j.current.map((s) => s.n), held);
  assert.equal(j.current.find((s) => s.n === later[1].n).sha, 'abc1234');
}));

test('E96 AC1: show --current with no current step prints the run line and the header; --json alone exits 2', () => withSandbox((sb) => {
  launchWaveOne(sb);
  const state = readJson(sb.state);
  state.run.wave = 99;
  for (const s of state.steps) s.status = 'pass';
  writeJson(sb.state, state);
  const r = cli(['show', sb.state, '--current']);
  assert.equal(r.code, 0, r.err);
  assert.equal(r.out, 'Execução: ' + state.run.status + ' (onda 99)\n' + SHOW_HEADER + '\n');
  assert.deepEqual(JSON.parse(cli(['show', sb.state, '--current', '--json']).out).current, []);
  const bare = cli(['show', sb.state, '--json']);
  assert.equal(bare.code, 2);
  assert.equal(bare.out, '');
}));

test('main is exported and returns the exit code', () => {
  const io = { stdout: { write() {} }, stderr: { write() {} } };
  assert.equal(progressMain([], io), 2);
});

// ---------------------------------------------------------------------------
// Task 5: select
// ---------------------------------------------------------------------------
import { selectPlan } from './progress.mjs';

function plansRoot(plans) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'progress-sel-'));
  for (const [dir, spec] of Object.entries(plans)) {
    const d = path.join(root, 'docs', 'plans', dir);
    fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(d, 'plan.md'), '# Plano\n\n```json data\n' + JSON.stringify({ schema: 'plan/1', id: spec.id }) + '\n```\n');
    if (spec.status) fs.writeFileSync(path.join(d, 'progress.json'), JSON.stringify({ schema: 'progress/1', run: { status: spec.status } }));
  }
  return { root, done: () => fs.rmSync(root, { recursive: true, force: true }) };
}

function withPlans(plans, fn) {
  const p = plansRoot(plans);
  try {
    return fn(p.root);
  } finally {
    p.done();
  }
}

const selectCli = (root, ...args) => {
  const r = cli(['select', '--root', root, '--json', ...args]);
  assert.equal(r.code, 0, r.err);
  return JSON.parse(r.out);
};

test('AC4: one strong match is chosen', () => withPlans({ 'roadmap-x-E7': { id: 'E7' }, 'outra-E8': { id: 'E8' } }, (root) => {
  const j = selectCli(root, '--query', 'e7');
  assert.equal(j.choice, 'docs/plans/roadmap-x-E7/plan.md');
  assert.equal(j.question, undefined);
  assert.deepEqual(selectPlan({ root, query: 'e7' }), { choice: 'docs/plans/roadmap-x-E7/plan.md' });
}));

test('AC4: two tied candidates return a question', () => withPlans({ 'a-E7': { id: 'E7' }, 'b-E7': { id: 'E7' } }, (root) => {
  const j = selectCli(root, '--query', 'E7');
  assert.equal(j.choice, undefined);
  assert.equal(typeof j.question, 'string');
  assert.deepEqual([...j.candidates].sort(), ['docs/plans/a-E7/plan.md', 'docs/plans/b-E7/plan.md']);
}));

test('select without query resumes the only run in progress', () => withPlans({ a: { id: 'A', status: 'in-progress' }, b: { id: 'B', status: 'completed' }, c: { id: 'C' } }, (root) => {
  assert.deepEqual(selectPlan({ root }), { choice: 'docs/plans/a/plan.md' });
}));

test('select without query and two runs in progress asks', () => withPlans({ a: { id: 'A', status: 'in-progress' }, b: { id: 'B', status: 'map-ready' } }, (root) => {
  const r = selectPlan({ root });
  assert.equal(r.choice, undefined);
  assert.equal(r.candidates.length, 2);
  assert.ok(r.question);
}));

test('select without query and a single plan without state chooses it', () => withPlans({ only: { id: 'O' } }, (root) => {
  assert.deepEqual(selectPlan({ root }), { choice: 'docs/plans/only/plan.md' });
}));

test('select with no candidates offers to write the plan', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'progress-sel-'));
  try {
    const r = selectPlan({ root });
    assert.deepEqual(r.candidates, []);
    assert.match(r.question, /plan-writer/);
    assert.equal(r.choice, undefined);
    const q = selectPlan({ root, query: 'E7' });
    assert.deepEqual(q.candidates, []);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('weak matches are offered, never chosen', () => withPlans({ 'coordinator-mapa': { id: 'X1' }, 'outro': { id: 'X2' } }, (root) => {
  const r = selectPlan({ root, query: 'mapa' });
  assert.equal(r.choice, undefined);
  assert.deepEqual(r.candidates, ['docs/plans/coordinator-mapa/plan.md']);
  assert.ok(r.question);
}));

test('query equal to the plan path is a strong match', () => withPlans({ 'fixed-plan': { id: 'F1' } }, (root) => {
  const want = { choice: 'docs/plans/fixed-plan/plan.md' };
  assert.deepEqual(selectPlan({ root, query: 'docs/plans/fixed-plan/plan.md' }), want);
  assert.deepEqual(selectPlan({ root, query: 'DOCS\\Plans\\Fixed-Plan\\plan.md' }), want);
  assert.deepEqual(selectPlan({ root, query: './docs/plans/fixed-plan/plan.md' }), want);
  assert.deepEqual(selectPlan({ root, query: path.join(root, 'docs', 'plans', 'fixed-plan', 'plan.md') }), want);
}));

test('query equal to the plan path stays strong with another plan folder present', () => withPlans({ 'fixed-plan': { id: 'F1' }, 'other-plan': { id: 'O1' } }, (root) => {
  assert.deepEqual(selectPlan({ root, query: 'docs/plans/fixed-plan/plan.md' }), { choice: 'docs/plans/fixed-plan/plan.md' });
}));

test('select skips node_modules and .git and exits 0 even for a question', () => withPlans({ 'node_modules/x': { id: 'N' }, '.git/y': { id: 'G' }, z: { id: 'Z' }, w: { id: 'W' } }, (root) => {
  const r = selectCli(root);
  assert.deepEqual([...r.candidates].sort(), ['docs/plans/w/plan.md', 'docs/plans/z/plan.md']);
}));

// --- Task 7: prosa do coordinator (critério 6) ---------------------------------------------

const skillDir = path.join(here, '..');
const walkFiles = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (
  e.isDirectory() ? walkFiles(path.join(dir, e.name)) : [path.join(dir, e.name)]
));
const skillFiles = () => walkFiles(skillDir);
const skillProse = () => skillFiles().filter((f) => f.endsWith('.md'));

test('AC6: no published file of the coordinator skill mentions the word', () => {
  const files = skillFiles();
  assert.ok(files.length > 0);
  for (const f of files) {
    const texto = fs.readFileSync(f, 'utf8');
    assert.ok(!texto.toLowerCase().includes('super' + 'powers'), f);
  }
});

test('AC6: executor prompt forbids asking the person', () => {
  const js = fs.readFileSync(path.join(skillDir, 'workflow', 'coordinator.js'), 'utf8').replace(/\r\n/g, '\n');
  assert.ok(
    js.includes("'- Never ask the person anything: if a decision is missing, stop and report BLOCKED with the question.'"),
    'literal Global Constraints line missing from the implementer prompt',
  );
});

test('skill files link only to existing references', () => {
  for (const f of skillProse()) {
    const texto = fs.readFileSync(f, 'utf8');
    assert.ok(!texto.includes('progress-template'), f + ' cites progress-template.md');
    for (const m of texto.matchAll(/references\/([A-Za-z0-9_.-]+\.md)/g)) {
      assert.ok(fs.existsSync(path.join(skillDir, 'references', m[1])), f + ' links to missing ' + m[1]);
    }
  }
  const skill = fs.readFileSync(path.join(skillDir, 'SKILL.md'), 'utf8');
  assert.ok(skill.includes('references/state.md'));
  assert.ok(!skill.includes('Step lifecycle'));
  assert.ok(!fs.readFileSync(path.join(skillDir, 'references', 'delegation-protocol.md'), 'utf8').includes('Step lifecycle'));
});

test('no shipped coordinator file recommends bypassPermissions as default', () => {
  for (const f of skillProse()) {
    for (const linha of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
      if (/bypassPermissions/i.test(linha)) {
        assert.ok(!/default|recommend/i.test(linha), f + ': ' + linha);
      }
    }
  }
});

// ---- final-fix: dependentes retidos voltam, portão de onda não é pulado ----

test('a waiting-manual dependent runs after its held upstream is resolved', () => {
  let s = run(
    wave2(),
    { type: 'hold', step: 2, text: 'pergunta' },
    { type: 'launch', steps: [3] }, { type: 'report', step: 3, value: 'pass' },
    { type: 'prelaunch-review', step: 5, value: 'pass' }, { type: 'authorize', step: 5 },
    { type: 'launch', steps: [5] }, { type: 'report', step: 5, value: 'pass' },
  );
  while (['review', 'wave-gate', 'advance'].includes(nextAction(s).action)) {
    const a = nextAction(s);
    if (a.action === 'review') s = ok(s, { type: 'review-result', step: a.step, value: 'pass' });
    else if (a.action === 'wave-gate') s = ok(s, { type: 'wave-gate', value: 'pass' });
    else s = ok(s, { type: 'advance' });
  }
  assert.equal(step(s, 6).status, 'waiting-manual');
  s = ok(s, { type: 'launch', steps: [4] });
  s = ok(s, { type: 'answer', step: 2, value: 'value' });
  assert.notEqual(step(s, 6).status, 'waiting-manual', 'T6 released once T2 is no longer held');
  s = ok(s, { type: 'report', step: 4, value: 'pass' });
  s = ok(s, { type: 'launch', steps: [2] });
  s = ok(s, { type: 'report', step: 2, value: 'pass' });
  for (let i = 0; i < 12 && nextAction(s).action !== 'launch'; i++) {
    const a = nextAction(s);
    if (a.action === 'review') s = ok(s, { type: 'review-result', step: a.step, value: 'pass' });
    else if (a.action === 'wave-gate') s = ok(s, { type: 'wave-gate', value: 'pass' });
    else if (a.action === 'advance') s = ok(s, { type: 'advance' });
    else assert.fail('unexpected ' + JSON.stringify(a));
  }
  const a = nextAction(s);
  assert.equal(a.action, 'launch');
  assert.deepEqual(a.steps.map((x) => x.n), [6]);
});

test('a wave settled only by hold or refusal still owes its gate', () => {
  let s = run(
    wave2(),
    { type: 'launch', steps: [2] }, { type: 'report', step: 2, value: 'pass' },
    { type: 'hold', step: 3, text: 'x' },
  );
  assert.equal(s.run.waveGateOwed, null, 'T5 still pending');
  s = ok(s, { type: 'hold', step: 5, text: 'y' });
  assert.equal(s.run.waveGateOwed, 2);
  assert.equal(nextAction(s).action, 'wave-gate');
  refused(s, { type: 'advance' }, 'gate-owed');
  s = ok(s, { type: 'wave-gate', value: 'pass' });
  assert.equal(s.run.waveGateOwed, null);
});

test('a later wave keeps its gate when an earlier wave is reopened', () => {
  let s = run(
    wave2(),
    { type: 'hold', step: 2, text: 'pergunta' },
    { type: 'launch', steps: [3] }, { type: 'report', step: 3, value: 'pass' },
    { type: 'prelaunch-review', step: 5, value: 'pass' }, { type: 'authorize', step: 5 },
    { type: 'launch', steps: [5] }, { type: 'report', step: 5, value: 'pass' },
  );
  while (['review', 'wave-gate', 'advance'].includes(nextAction(s).action)) {
    const a = nextAction(s);
    if (a.action === 'review') s = ok(s, { type: 'review-result', step: a.step, value: 'pass' });
    else if (a.action === 'wave-gate') s = ok(s, { type: 'wave-gate', value: 'pass' });
    else s = ok(s, { type: 'advance' });
  }
  s = ok(s, { type: 'launch', steps: [4] });
  s = ok(s, { type: 'answer', step: 2, value: 'value' });
  s = ok(s, { type: 'report', step: 4, value: 'pass' });
  s = ok(s, { type: 'launch', steps: [2] });
  s = ok(s, { type: 'report', step: 2, value: 'pass' });
  const seen = [];
  for (let i = 0; i < 12; i++) {
    const a = nextAction(s);
    if (a.action === 'launch') break;
    if (a.action === 'review') s = ok(s, { type: 'review-result', step: a.step, value: 'pass' });
    else if (a.action === 'wave-gate') { seen.push(a.wave); s = ok(s, { type: 'wave-gate', value: 'pass' }); }
    else s = ok(s, { type: 'advance' });
  }
  assert.ok(seen.includes(2) && seen.includes(3), 'gates for wave 2 and wave 3: ' + seen);
});

test('initState records files and noCommit of each task', () => {
  const r = emitPlan(planText, { planPath });
  const s = initState(r.out, { planPath: 'plan.md', now: NOW });
  for (const t of r.out.plan.tasks) {
    const expected = [...new Set([...t.files.create, ...t.files.modify, ...t.files.test])];
    assert.deepEqual(step(s, t.n).files, expected);
    assert.equal(step(s, t.n).noCommit, t.noCommit === true);
  }
  const synthetic = structuredClone(r.out);
  synthetic.plan.tasks[0].files = { create: ['a.txt', 'b.txt'], modify: ['b.txt', 'c.txt'], test: ['a.txt', 'd.txt'] };
  delete synthetic.plan.tasks[0].noCommit;
  synthetic.plan.tasks[1].noCommit = true;
  const s2 = initState(synthetic, { now: NOW });
  assert.deepEqual(s2.steps[0].files, ['a.txt', 'b.txt', 'c.txt', 'd.txt']);
  assert.equal(s2.steps[0].noCommit, false);
  assert.equal(s2.steps[1].noCommit, true);
});

test('rerun keeps files and noCommit on the new step', () => {
  const s = stateFor();
  const c = structuredClone(s);
  step(c, 5).files = ['x.txt', 'y.txt'];
  step(c, 5).noCommit = true;
  step(c, 5).status = 'stopped';
  c.run.status = 'in-progress';
  c.manual.push({ kind: 'open-question', step: 5, text: 't', open: true });
  const r = ok(c, { type: 'answer', step: 5, value: 'rerun' });
  const n7 = step(r, 7);
  assert.deepEqual(n7.files, ['x.txt', 'y.txt']);
  assert.equal(n7.noCommit, true);
});

test('rerun reuses the brief of the step it replaces, since no brief exists for the new number', () => {
  const c = structuredClone(stateFor());
  step(c, 5).status = 'stopped';
  c.run.status = 'in-progress';
  c.manual.push({ kind: 'open-question', step: 5, text: 't', open: true });
  const r = ok(c, { type: 'answer', step: 5, value: 'rerun' });
  assert.equal(step(r, 7).brief, step(r, 5).brief);
  assert.equal(step(r, 7).brief, 'briefs/T5.md');
});

test('baseline event records run.baseline', () => {
  assert.ok(EVENT_TYPES.includes('baseline'));
  const s = started();
  const b = { type: 'baseline', test: 'npm t', exit: 1, tail: 'x', failedNames: ['a', 'b'] };
  const r = ok(s, b);
  assert.deepEqual(r.run.baseline, { test: 'npm t', exit: 1, tail: 'x', failedNames: ['a', 'b'] });
  assert.equal(r.run.test, 'npm t');
  const withTest = ok({ ...structuredClone(s), run: { ...s.run, test: 'keep' } }, b);
  assert.equal(withTest.run.test, 'keep');
  refused(s, { ...b, exit: 'x' }, 'wrong-status');
  refused(s, { ...b, exit: 1.5 }, 'wrong-status');
  refused(s, { ...b, failedNames: 'a' }, 'wrong-status');
  refused(s, { ...b, failedNames: ['a', 2] }, 'wrong-status');
});

test('report pass keeps the handoff field', () => {
  const l = ok(wave2(), { type: 'launch', steps: [2] });
  const withHandoff = ok(l, { type: 'report', step: 2, value: 'pass', handoff: 'next: do Y' });
  assert.equal(step(withHandoff, 2).handoff, 'next: do Y');
  const without = ok(l, { type: 'report', step: 2, value: 'pass' });
  assert.equal(step(without, 2).handoff, null);
});

test('applyEvents applies a batch atomically', () => {
  const s = mapReady();
  const before = structuredClone(s);
  const good = applyEvents(s, [{ type: 'approve-map' }, { type: 'block', text: 'q' }, { type: 'unblock', at: T1 }], T0);
  assert.equal(good.ok, true);
  assert.equal(good.state.run.status, 'in-progress');
  assert.equal(good.state.history.at(-1).at, T1);
  assert.equal(good.state.history.at(-2).at, T0);
  assert.deepEqual(s, before);
  const bad = applyEvents(s, [{ type: 'approve-map' }, { type: 'approve-map' }, { type: 'block' }], T0);
  assert.equal(bad.ok, false);
  assert.equal(bad.code, 'wrong-status');
  assert.equal(bad.index, 1);
  assert.equal(bad.state, undefined);
  assert.deepEqual(s, before);
});

// ---------------------------------------------------------------------------
// E12 T3: token, read e apply --events assinados
// ---------------------------------------------------------------------------
import { fnv1a, canon } from '../../../lib/plan-digest.mjs';
import { stateDigest } from './progress.mjs';

const signDigest = (o) => fnv1a(JSON.stringify(canon(o)));
const payloadOf = (expect, events, digestOverride) => {
  const body = { expect, events };
  return encodeURIComponent(JSON.stringify({ ...body, digest: digestOverride ?? signDigest(body) }));
};
function initSandbox(sb) {
  const r = cli(['init', sb.plan]);
  assert.equal(r.code, 0, r.err);
}

test('token prints a fresh random token', () => {
  const a = cli(['token']);
  const b = cli(['token']);
  assert.equal(a.code, 0, a.err);
  assert.match(a.out.trim(), /^[0-9a-f]{32}$/);
  assert.match(b.out.trim(), /^[0-9a-f]{32}$/);
  assert.notEqual(a.out.trim(), b.out.trim());
});

test('read prints the signed state', () => withSandbox((sb) => {
  initSandbox(sb);
  const r = cli(['read', sb.state, '--nonce', 'N', '--json']);
  assert.equal(r.code, 0, r.err);
  const j = JSON.parse(r.out);
  assert.equal(j.tool, 'progress');
  assert.equal(j.command, 'read');
  assert.equal(j.nonce, 'N');
  assert.equal(typeof j.now, 'string');
  assert.equal(path.resolve(j.root), path.resolve(sh(sb.dir, 'git', ['rev-parse', '--show-toplevel'])));
  assert.equal(j.planChanged, false);
  assert.deepEqual(j.state.history, []);
  const { digest, ...rest } = j;
  assert.equal(digest, signDigest(rest));
  fs.appendFileSync(sb.plan, '\nmudou\n');
  const j2 = JSON.parse(cli(['read', sb.state, '--nonce', 'N', '--json']).out);
  assert.equal(j2.planChanged, true);
}));

// A state of 60 passed steps with long notes: the pretty-printed read was 100 KB, the Bash tool spills anything above 30 KB.
function bigState(sb) {
  const st = readJson(sb.state);
  const base = st.steps[0];
  st.steps = Array.from({ length: 60 }, (_, i) => ({ ...base, n: i + 1, title: 't' + (i + 1), files: ['src/a' + i + '.mjs', 'tests/a' + i + '.test.mjs'], status: 'pass', note: 'n'.repeat(400), handoff: 'h'.repeat(500), sha: 'a'.repeat(40) }));
  writeJson(sb.state, st);
  return st;
}

test('read of a big state stays under 30000 bytes per page, pages are signed and add up to the signed state digest', () => withSandbox((sb) => {
  initSandbox(sb);
  const st = bigState(sb);
  const first = cli(['read', sb.state, '--nonce', 'N', '--json']);
  assert.equal(first.code, 0, first.err);
  const j = JSON.parse(first.out);
  assert.ok(j.pages > 1, 'a big state comes in pages: ' + j.pages);
  const steps = [];
  for (let k = 0; k < j.pages; k++) {
    const r = k === 0 ? first : cli(['read', sb.state, '--nonce', 'N' + k, '--page', String(k), '--json']);
    assert.equal(r.code, 0, r.err);
    assert.ok(Buffer.byteLength(r.out) < 30000, 'page ' + k + ' has ' + Buffer.byteLength(r.out) + ' bytes');
    const p = JSON.parse(r.out);
    const { digest, ...rest } = p;
    assert.equal(digest, signDigest(rest), 'page ' + k + ' is signed');
    assert.equal(p.page, k);
    assert.equal(p.stateDigest, j.stateDigest);
    steps.push(...(k === 0 ? p.state.steps : p.steps));
  }
  assert.deepEqual(steps.map((x) => x.n), st.steps.map((x) => x.n), 'every step, in order');
  assert.equal(stateDigest({ ...j.state, steps }), j.stateDigest);
  assert.equal(j.stateDigest, stateDigest(st));
  assert.equal(cli(['read', sb.state, '--nonce', 'N', '--page', String(j.pages), '--json']).code, 2);
}));

test('read of a small state is one page with the whole state', () => withSandbox((sb) => {
  initSandbox(sb);
  const j = JSON.parse(cli(['read', sb.state, '--nonce', 'N', '--json']).out);
  assert.equal(j.pages, 1);
  assert.equal(j.page, 0);
  assert.deepEqual(j.state.steps, readJson(sb.state).steps);
  assert.equal(j.stateDigest, stateDigest(readJson(sb.state)));
}));

test('apply --events writes a batch and signs the result', () => withSandbox((sb) => {
  initSandbox(sb);
  const before = readJson(sb.state);
  const expect = stateDigest(before);
  const events = [{ type: 'approve-map' }];
  const r = cli(['apply', sb.state, '--events', payloadOf(expect, events), '--nonce', 'N9']);
  assert.equal(r.code, 0, r.err);
  const j = JSON.parse(r.out);
  const after = readJson(sb.state);
  assert.equal(after.history.length, before.history.length + 1);
  assert.equal(j.tool, 'progress');
  assert.equal(j.command, 'apply');
  assert.equal(j.nonce, 'N9');
  assert.equal(j.ok, true);
  assert.equal(j.code, null);
  assert.ok(j.action && typeof j.action === 'object');
  assert.equal(j.stateDigest, signDigest({ ...after, history: [] }));
  const { digest, ...rest } = j;
  assert.equal(digest, signDigest(rest));
}));

test('apply --events refuses without writing', () => withSandbox((sb) => {
  initSandbox(sb);
  const bytes = fs.readFileSync(sb.state);
  const expect = stateDigest(readJson(sb.state));
  const good = [{ type: 'approve-map' }];
  const bad = cli(['apply', sb.state, '--events', payloadOf(expect, good, 'deadbeef'), '--nonce', 'N']);
  assert.equal(bad.code, 2);
  assert.ok(fs.readFileSync(sb.state).equals(bytes));
  const conc = cli(['apply', sb.state, '--events', payloadOf('outro', good), '--nonce', 'N']);
  assert.equal(JSON.parse(conc.out).code, 'concurrent-change');
  assert.equal(JSON.parse(conc.out).ok, false);
  assert.ok(fs.readFileSync(sb.state).equals(bytes));
  const ref = cli(['apply', sb.state, '--events', payloadOf(expect, [{ type: 'approve-map' }, { type: 'report', step: 1, value: 'pass' }]), '--nonce', 'N']);
  const jr = JSON.parse(ref.out);
  assert.equal(jr.ok, false);
  assert.ok(typeof jr.code === 'string' && jr.code !== 'concurrent-change');
  assert.ok(fs.readFileSync(sb.state).equals(bytes));
}));

// Takes steps 1, 2 and 3 of the plan-tool fixture to pass (two waves).
const PASS_1_TO_3 = [
  { type: 'approve-map' }, { type: 'launch', steps: [1] }, { type: 'report', step: 1, value: 'pass' }, { type: 'wave-gate', value: 'pass' },
  { type: 'advance' }, { type: 'launch', steps: [2, 3] }, { type: 'report', step: 2, value: 'pass' }, { type: 'report', step: 3, value: 'pass' },
];

// Characterization (E127): progress.mjs already takes the commit events of several steps, built the way the batch of commit-step builds them.
test('apply --events with the commit events of several steps records each sha', () => withSandbox((sb) => {
  initSandbox(sb);
  const at = '2026-12-04T10:00:00.000Z';
  const shas = ['a', 'b', 'c'].map((c) => c.repeat(40));
  const events = [...PASS_1_TO_3, ...shas.map((sha, i) => ({ type: 'commit', step: i + 1, sha, at }))];
  const r = cli(['apply', sb.state, '--events', payloadOf(stateDigest(readJson(sb.state)), events), '--nonce', 'N']);
  assert.equal(r.code, 0, r.err + r.out);
  const st = readJson(sb.state);
  assert.deepEqual(st.steps.slice(0, 3).map((s) => s.sha), shas);
}));

test('E127 AC1/AC2: the state re-read after a batch with a body has the sha git has for each step', () => withSandbox((sb) => {
  initSandbox(sb);
  sh(sb.dir, 'git', ['config', 'user.name', 't']);
  sh(sb.dir, 'git', ['config', 'user.email', 't@t']);
  sh(sb.dir, 'git', ['config', 'commit.gpgsign', 'false']);
  const body = 'Corpo exigido pelo plano.\n\nCo-Authored-By: X <x@example.com>';
  const steps = [1, 2, 3].map((n) => {
    const file = 'src/f' + n + '.mjs';
    fs.mkdirSync(path.join(sb.dir, 'src'), { recursive: true });
    fs.writeFileSync(path.join(sb.dir, file), n + '\n');
    return { n, subject: 'E1 T' + n + ': passo ' + n, grep: '^E1 T' + n + ':', files: [file] };
  });
  const load = { expect: stateDigest(readJson(sb.state)), events: PASS_1_TO_3, at: '2026-12-04T10:00:00.000Z', body, steps };
  const payload = encodeURIComponent(JSON.stringify({ ...load, digest: signDigest(load) }));
  const r = spawnSync(process.execPath, [path.join(here, 'commit-step.mjs'), '--root', sb.dir, '--batch', payload, '--progress', PROGRESS, '--state', sb.state, '--nonce', 'N'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const read = cli(['read', sb.state, '--nonce', 'R', '--json']);
  assert.equal(read.code, 0, read.err);
  const state = JSON.parse(read.out).state;
  for (const n of [1, 2, 3]) {
    const sha = sh(sb.dir, 'git', ['log', '-1', '--format=%H', '--grep', '^E1 T' + n + ':']);
    assert.equal(step(state, n).sha, sha, 'T' + n);
    assert.equal(sh(sb.dir, 'git', ['log', '-1', '--format=%b', sha]), body);
  }
}));

test('baseline event accepts failedNamesCut', () => {
  const s = started();
  const b = { type: 'baseline', test: 'npm t', exit: 1, tail: 'x', failedNames: ['a'] };
  assert.equal(ok(s, { ...b, failedNamesCut: 3 }).run.baseline.failedNamesCut, 3);
  assert.equal('failedNamesCut' in ok(s, b).run.baseline, false);
  refused(s, { ...b, failedNamesCut: 1.5 }, 'wrong-status');
  refused(s, { ...b, failedNamesCut: -1 }, 'wrong-status');
  refused(s, { ...b, failedNamesCut: 'x' }, 'wrong-status');
});

// ---------------------------------------------------------------------------
// Preparo de E11 T-A2: a página 0 conta o estado-base
// ---------------------------------------------------------------------------
import { readPages, READ_PAGE_CHARS, main } from './progress.mjs';

test('page 0 may leave empty when the state alone fills it', () => {
  const big = { n: 1, note: 'x'.repeat(19000) };
  const pages = readPages([big], 8000);
  assert.equal(pages.length, 2);
  assert.deepEqual(pages[0], []);
  assert.deepEqual(pages[1], [big]);
});

test('page 0 output stays under READ_PAGE_CHARS', () => withSandbox((sb) => {
  initSandbox(sb);
  const st = bigState(sb);
  st.manual = [{ kind: 'note', step: 1, text: 'm'.repeat(12000), open: false }];
  writeJson(sb.state, st);
  const r = cli(['read', sb.state, '--nonce', 'N', '--json']);
  assert.equal(r.code, 0, r.err);
  const j = JSON.parse(r.out);
  assert.ok(j.pages > 1);
  assert.ok(r.out.length < READ_PAGE_CHARS + 1500, 'page 0 has ' + r.out.length + ' characters');
}));

test('readPages without baseSize is unchanged', () => {
  const steps = Array.from({ length: 30 }, (_, i) => ({ n: i + 1, note: 'y'.repeat(1000) }));
  const a = readPages(steps);
  assert.deepEqual(a, readPages(steps, 0));
  assert.ok(a.length > 1);
  assert.ok(a[0].length > 0);
  for (const p of a) assert.ok(JSON.stringify(p).length <= READ_PAGE_CHARS + 100);
});

test('read pagination does not depend on the nonce length', () => withSandbox((sb) => {
  initSandbox(sb);
  const run = (a) => { let o = ''; main(a, { stdout: { write: (s) => { o += s; } }, stderr: { write: () => {} } }); return o; };
  const st0 = readJson(sb.state);
  const base = st0.steps[0];
  const steps = Array.from({ length: 120 }, (_, i) => ({ ...base, n: i + 1, title: 't' + (i + 1), files: ['src/a' + i + '.mjs', 'tests/a' + i + '.test.mjs'], status: 'pass', note: 'n'.repeat(40), sha: 'a'.repeat(40) }));
  const S = JSON.stringify(steps[0]).length + 1;
  for (let pad = 0; pad <= S + 22; pad += 20) {
    writeJson(sb.state, { ...st0, steps, manual: [{ kind: 'note', step: 1, text: 'm'.repeat(9000 + pad), open: false }] });
    const first = JSON.parse(run(['read', sb.state, '--nonce', 'a'.repeat(32), '--json']));
    const got = first.state.steps.map((x) => x.n);
    for (let k = 1; k < first.pages; k++) got.push(...JSON.parse(run(['read', sb.state, '--nonce', 'abcd1234-2', '--page', String(k), '--json'])).steps.map((x) => x.n));
    assert.deepEqual(got, steps.map((x) => x.n), 'pad ' + pad);
  }
}));

// E41 T7: read --slice pages a deterministic payload in envelopes of at most SLICE_BYTES.
import { checkSlice, joinSlices, SLICE_BYTES } from '../../../lib/plan-digest.mjs';

function sliceState(sb, count, patch) {
  const st = readJson(sb.state);
  const base = st.steps[0];
  st.steps = Array.from({ length: count }, (_, i) => ({ ...base, n: i + 1, title: 't' + (i + 1), files: ['src/a' + i + '.mjs'], status: 'pass', note: 'n'.repeat(250), handoff: 'h'.repeat(150), sha: 'a'.repeat(40), ...(patch ? patch(i) : {}) }));
  writeJson(sb.state, st);
  return st;
}

function readAllSlices(sb, tag) {
  const first = cli(['read', sb.state, '--nonce', tag + '00', '--slice', '0', '--json']);
  assert.equal(first.code, 0, first.err);
  const n = JSON.parse(first.out).slices;
  const envs = [];
  for (let k = 0; k < n; k++) {
    const r = k === 0 ? first : cli(['read', sb.state, '--nonce', tag + String(k).padStart(2, '0'), '--slice', String(k), '--json']);
    assert.equal(r.code, 0, r.err);
    assert.ok(Buffer.byteLength(r.out.trim()) <= SLICE_BYTES, 'slice ' + k + ' has ' + Buffer.byteLength(r.out.trim()) + ' bytes');
    const env = JSON.parse(r.out);
    assert.equal(checkSlice(env, { tool: 'progress', command: 'read', nonce: tag + String(k).padStart(2, '0'), slice: k }).ok, true);
    envs.push(env);
  }
  return envs;
}

test('read --slice of a 40-step plan passes checkSlice and joins back to the state', () => withSandbox((sb) => {
  initSandbox(sb);
  const st = sliceState(sb, 40);
  const envs = readAllSlices(sb, 'S');
  assert.ok(envs.length > 3, 'many slices: ' + envs.length);
  const joined = joinSlices(envs);
  assert.equal(joined.ok, true, joined.why);
  const p = JSON.parse(joined.text);
  assert.deepEqual(Object.keys(p).sort(), ['planChanged', 'root', 'state', 'stateDigest']);
  assert.equal(p.planChanged, false);
  assert.equal(p.stateDigest, stateDigest(st));
  assert.deepEqual(p.state, { ...st, history: [] });
}));

test('read --slice splits one step of 5 KB with multi-byte characters and an emoji', () => withSandbox((sb) => {
  initSandbox(sb);
  const big = ('é€漢' + '\u{1F600}').repeat(400);
  const st = sliceState(sb, 2, (i) => (i === 1 ? { title: big, note: big } : {}));
  const envs = readAllSlices(sb, 'M');
  assert.ok(envs.length > 2);
  const joined = joinSlices(envs);
  assert.equal(joined.ok, true, joined.why);
  assert.deepEqual(JSON.parse(joined.text).state, { ...st, history: [] });
}));

test('read --slice is deterministic across nonces and writes nothing', () => withSandbox((sb) => {
  initSandbox(sb);
  sliceState(sb, 10);
  const before = fs.readFileSync(sb.state, 'utf8');
  const a = JSON.parse(cli(['read', sb.state, '--nonce', 'A', '--slice', '0', '--json']).out);
  const b = JSON.parse(cli(['read', sb.state, '--nonce', 'B', '--slice', '0', '--json']).out);
  assert.deepEqual(a.total, b.total);
  assert.equal(fs.readFileSync(sb.state, 'utf8'), before);
}));

test('read --slice refuses an index out of range and --slice with --page', () => withSandbox((sb) => {
  initSandbox(sb);
  const j = JSON.parse(cli(['read', sb.state, '--nonce', 'N', '--slice', '0', '--json']).out);
  assert.equal(cli(['read', sb.state, '--nonce', 'N', '--slice', String(j.slices), '--json']).code, 2);
  assert.equal(cli(['read', sb.state, '--nonce', 'N', '--slice', '-1', '--json']).code, 2);
  assert.equal(cli(['read', sb.state, '--nonce', 'N', '--slice', '0', '--page', '0', '--json']).code, 2);
  assert.equal(cli(['read', sb.state, '--nonce', 'N', '--page', '0', '--json']).code, 0);
}));

// ---- E73 T2: revisões devidas juntas e suíte da onda ----
test('E73 AC1: two review-owed steps come together, in order of n', () => {
  const c = withSteps(approved(stateFor()), { 3: { status: 'review-owed' }, 2: { status: 'review-owed' } });
  c.steps.reverse();
  assert.deepEqual(nextAction(c), { action: 'review', step: 2, steps: [2, 3], reviewTier: 'opus' });
});

test('E73 initState records run.waveTest and the test files of each wave', () => {
  const r = emitPlan(planText, { planPath });
  assert.deepEqual(r.errors, []);
  assert.equal(initState(r.out, { now: NOW }).run.waveTest, null);
  const out = structuredClone(r.out);
  out.plan.waveTest = 'node --test {files}';
  const byN = (n) => out.plan.tasks.find((t) => t.n === n);
  byN(2).files.test = ['b.test.mjs', 'shared.test.mjs'];
  byN(3).files.test = ['shared.test.mjs', 'c.test.mjs'];
  byN(5).files.test = [];
  byN(4).files.test = [];
  const s = initState(out, { now: NOW });
  assert.equal(s.run.waveTest, 'node --test {files}');
  assert.deepEqual(s.waves.map((w) => w.tasks), [[1], [2, 3, 5], [4], [6]]);
  assert.deepEqual(s.waves[1].tests, ['b.test.mjs', 'shared.test.mjs', 'c.test.mjs']);
  assert.deepEqual(s.waves[2].tests, []);
  assert.deepEqual(s.waves[0].tests, [...new Set(byN(1).files.test)]);
});

// ---- E92 AC1: authorizeExternal takes a payload per item ({ item, mark }), kept as the string "<item>#<mark>"
const refusedItem = (v) => {
  const r = parseAuthorizeExternal([v]);
  assert.deepEqual(r.items, [], JSON.stringify(v));
  assert.equal(r.error, `authorizeExternal item not recognized: ${JSON.stringify(v)}`);
};

test('E92 AC1: an item with a mark is read as "<item>#<mark>", and without a mark as the item', () => {
  const read = (v) => parseAuthorizeExternal(v);
  assert.deepEqual(read([{ item: 'E18:T4', mark: 'ab12cd3' }]), { items: ['E18:T4#ab12cd3'], error: null });
  assert.deepEqual(read([{ item: 'E18:T4@0123abcd', mark: 'ab12cd3' }]), { items: ['E18:T4@0123abcd#ab12cd3'], error: null });
  assert.deepEqual(read([{ item: 'E18:T4', mark: 'a'.repeat(40) }]), { items: [`E18:T4#${'a'.repeat(40)}`], error: null });
  assert.deepEqual(read([{ item: 'E18:T4' }]), { items: ['E18:T4'], error: null });
  assert.deepEqual(read([{ item: 'gate:G3' }]), { items: ['gate:G3'], error: null });
  assert.deepEqual(read(['E18:T4#ab12cd3', { item: 'E18:T4', mark: 'ab12cd3' }]), { items: ['E18:T4#ab12cd3'], error: null }, 'items stay a list of strings without repeats');
});

test('E92 AC1: the bare identifier, a gate and the normalized string are still accepted', () => {
  for (const item of ['E18:T4', 'gate:G3', 'E18:T4@0123abcd', 'E18:AC1', 'checkout:main', 'E18:T4#ab12cd3', 'E18:T4@0123abcd#ab12cd3']) {
    assert.deepEqual(parseAuthorizeExternal([item]), { items: [item], error: null });
  }
});

test('E92 AC1: an unknown key, a mark out of shape and a mark outside a task item are refused', () => {
  refusedItem({ item: 'E18:T4', mark: 'ab12cd3', note: 'x' });
  refusedItem({ item: 'E18:T4', sha: 'ab12cd3' });
  refusedItem({ mark: 'ab12cd3' });
  refusedItem({ item: 7 });
  for (const mark of ['ab12cd', 'a'.repeat(41), 'AB12CD3', 'zz12cd3', '', 1234567, null, ['ab12cd3']]) refusedItem({ item: 'E18:T4', mark });
  for (const item of ['gate:G3', 'gate:T1', 'checkout:main', 'checkout:T1', 'E18:AC1', 'E18:T4#ab12cd3', 'E18:T0', 'x']) refusedItem({ item, mark: 'ab12cd3' });
  refusedItem('E18:AC1#ab12cd3');
  refusedItem('E18:AC1@0123abcd#ab12cd3');
  refusedItem('E18:T4#ab12cd');
  refusedItem('E18:T4#AB12CD3');
  refusedItem('E18:T4#ab12cd3@0123abcd');
  refusedItem(['E18:T4']);
});

test('E92 AC1: externalHold with a mark asks for the item of that run and takes only an item with the same mark', () => {
  const task = { n: 4, external: true };
  const fp = '0123abcd';
  const asked = `E18:T4@${fp}#ab12cd3`;
  const hold = (items, mark) => externalHold(task, 'E18', items, fp, mark);
  assert.equal(hold([], 'ab12cd3'), asked);
  assert.equal(hold(['E18:T4#ab12cd3'], 'ab12cd3'), null);
  assert.equal(hold([asked], 'ab12cd3'), null);
  for (const items of [['E18:T4'], [`E18:T4@${fp}`], ['E18:T4#ab12cd4'], ['E18:T5#ab12cd3'], [`E18:T4@${fp}#ab12cd3ef`]]) assert.equal(hold(items, 'ab12cd3'), asked, items[0]);
  assert.equal(hold(['E18:T4#ab12cd3', asked]), `E18:T4@${fp}`, 'an item of a run does not authorize the first execution');
  assert.equal(hold(['E18:T4']), null);
  assert.equal(externalHold({ n: 4, external: false }, 'E18', [], fp, 'ab12cd3'), null);
});

test('E92 AC1: a bare item with a mark binds to the plan, and one bound to an old fingerprint never matches the new one', () => {
  const fp = '0123abcd';
  assert.deepEqual(bindAuthorizations(['E18:T4#ab12cd3'], 'E18', fp), [`E18:T4@${fp}#ab12cd3`]);
  assert.deepEqual(bindAuthorizations(['E18:T4', 'E18:AC1', 'E19:T4#ab12cd3', 'gate:G3', 'E18:T4@ffffffff#ab12cd3'], 'E18', fp),
    [`E18:T4@${fp}`, `E18:AC1@${fp}`, 'E19:T4#ab12cd3', 'gate:G3', 'E18:T4@ffffffff#ab12cd3']);
  assert.equal(externalHold({ n: 4, external: true }, 'E18', ['E18:T4@ffffffff#ab12cd3'], fp, 'ab12cd3'), `E18:T4@${fp}#ab12cd3`);
});

test('authorizeExternal rejects scope and reason', () => {
  for (const bad of [
    [{ item: 'E18:T4@0123abcd', scope: 'staging', reason: 'smoke check' }],
    [{ item: 'E18:T4', mark: 'ab12cd3', scope: 'prod', reason: 'retry deploy' }],
    [{ item: 'E18:T4', scope: '' }],
    [{ item: 'E18:T4', reason: 123 }],
    ['gate:G3', { item: 'E18:T4', reason: 'why' }],
  ]) {
    const r = parseAuthorizeExternal(bad);
    assert.deepEqual(r.items, [], JSON.stringify(bad));
    assert.match(r.error, /E18:T4/, 'the error names the item');
    assert.match(r.error, /only the person may give it/, 'only the person may give the plain item');
    assert.match(r.error, /do not rewrite it yourself/);
    assert.doesNotMatch(r.error, /Rewrite it as/);
    assert.match(r.error, /\{ item, mark \}/, 'a task item may offer { item, mark }');
  }
  for (const item of ['gate:G3', 'checkout:main', 'E18:AC1', 'E18:AC1@0123abcd']) {
    const r = parseAuthorizeExternal([{ item, scope: 'prod' }]);
    assert.deepEqual(r.items, [], item);
    assert.ok(r.error.includes(JSON.stringify(item)), 'the error names the item');
    assert.match(r.error, /only the person may give it/);
    assert.doesNotMatch(r.error, /\{ item, mark \}/, 'mark is refused for this item');
  }
  assert.ok(parseAuthorizeExternal([{ scope: 'x' }]).error.includes('"scope":"x"'), 'names the whole object when item is not a string');
  assert.ok(parseAuthorizeExternal([{ item: 'E18:T4', scope: 'ok', extra: 'nope' }]).error);
  assert.deepEqual(parseAuthorizeExternal([{ item: 'E18:T4', mark: 'ab12cd3' }]), { items: ['E18:T4#ab12cd3'], error: null });
});

test('dropStaleBoundCommitted keeps committed task fingerprints and unbound deliverables across replans', () => {
  const kept = dropStaleBoundCommitted(
    ['E1:T1@11111111', 'E1:T2@11111111', 'E1:AC1@11111111', 'E2:T1@33333333', 'gate:unit'],
    { E1: '22222222' },
    { 'E1:T1': '11111111' }
  );
  assert.deepEqual(kept, ['E1:T1@11111111', 'E2:T1@33333333', 'gate:unit']);
});

// ---------------------------------------------------------------------------
// E158: resumos dos briefs, pergunta em read e next, comando brief --accept
// ---------------------------------------------------------------------------
import { createHash } from 'node:crypto';

const briefFile = (sb, name) => path.join(path.dirname(sb.state), 'briefs', name);
const digestsFile = (sb) => briefFile(sb, 'digests.json');
const shaLF = (text) => createHash('sha256').update(text.replace(/\r\n?/g, '\n')).digest('hex');
const briefNames = [1, 2, 3, 4, 5, 6].map((n) => 'T' + n + '.md');
const editBrief = (sb, name) => fs.appendFileSync(briefFile(sb, name), '\nlinha acrescentada por fora\n');
const driftQuestion = (list) => 'briefs mudados fora da CLI: ' + list + '; confira o texto e rode progress.mjs brief <progress.json> --step <n> --accept para cada um (passo externo refaz revisão prévia e autorização), depois relance sem answers';
const bytesOf = (...files) => files.map((f) => fs.readFileSync(f, 'utf8'));

function assertDigestsFile(sb) {
  assert.ok(fs.existsSync(digestsFile(sb)), 'briefs/digests.json exists');
  const d = readJson(digestsFile(sb));
  assert.equal(d.algorithm, 'sha256-lf');
  assert.deepEqual(Object.keys(d.briefs).sort(), briefNames);
  for (const name of briefNames) assert.equal(d.briefs[name], shaLF(fs.readFileSync(briefFile(sb, name), 'utf8')), name);
}

// The question as the three readers see it: paged read, sliced read and next.
function asks(sb) {
  const paged = cli(['read', sb.state, '--nonce', 'N', '--json']);
  assert.equal(paged.code, 0, paged.err);
  const joined = joinSlices(readAllSlices(sb, 'E'));
  assert.equal(joined.ok, true, joined.why);
  const next = cli(['next', sb.state, '--json']);
  assert.equal(next.code, 0, next.err);
  return { read: JSON.parse(paged.out), slice: JSON.parse(joined.text), next: JSON.parse(next.out).action };
}

function assertAsks(sb, question) {
  const a = asks(sb);
  assert.equal(a.read.planAsk, question);
  assert.equal(a.slice.planAsk, question);
  assert.deepEqual(a.next, { action: 'ask', question });
}

function assertQuiet(sb) {
  const a = asks(sb);
  assert.equal(a.read.planAsk, undefined);
  assert.equal(a.slice.planAsk, undefined);
  assert.deepEqual(a.next, nextAction(readJson(sb.state)));
}

function patchSteps(sb, patches) {
  const st = readJson(sb.state);
  for (const [n, patch] of Object.entries(patches)) Object.assign(st.steps.find((x) => x.n === Number(n)), patch);
  writeJson(sb.state, st);
}

const reviewedAndAuthorized = { preLaunchReview: 'pass', authorized: NOW };
const stepOf = (sb, n) => readJson(sb.state).steps.find((x) => x.n === n);
const accept = (sb, n) => cli(['brief', sb.state, '--step', String(n), '--accept', '--json']);

// Step 5 stopped and replaced by a new pending step that inherits briefs/T5.md.
function rerunStep5(sb) {
  patchSteps(sb, { 5: { status: 'stopped', ...reviewedAndAuthorized } });
  const r = cli(['apply', sb.state, 'answer', '--step', '5', '--value', 'rerun']);
  assert.equal(r.code, 0, r.err);
  const n = stepOf(sb, 5).replacedBy;
  assert.equal(stepOf(sb, n).brief, 'briefs/T5.md');
  return n;
}

test('E158: a brief changed outside the CLI makes read ask before anything runs', () => withSandbox((sb) => {
  initSandbox(sb);
  assertDigestsFile(sb);
  assertQuiet(sb);

  const original = fs.readFileSync(briefFile(sb, 'T1.md'), 'utf8');
  editBrief(sb, 'T1.md');
  assertAsks(sb, driftQuestion('T1'));

  fs.writeFileSync(briefFile(sb, 'T1.md'), original.replace(/\n/g, '\r\n'));
  assertQuiet(sb);

  fs.rmSync(briefFile(sb, 'T1.md'));
  assertAsks(sb, driftQuestion('T1'));
  fs.writeFileSync(briefFile(sb, 'T1.md'), original);

  const digests = readJson(digestsFile(sb));
  const without = { ...digests, briefs: { ...digests.briefs } };
  delete without.briefs['T2.md'];
  writeJson(digestsFile(sb), without);
  assertAsks(sb, driftQuestion('T2'));
  writeJson(digestsFile(sb), digests);

  editBrief(sb, 'T1.md');
  editBrief(sb, 'T2.md');
  patchSteps(sb, { 1: { status: 'pass' }, 2: { status: 'skip' } });
  assertQuiet(sb);
  patchSteps(sb, { 1: { status: 'pending' }, 2: { status: 'pending' } });
  assertAsks(sb, driftQuestion('T1, T2'));

  for (const name of briefNames.slice(2)) editBrief(sb, name);
  assertAsks(sb, driftQuestion('T1, T2, T3, T4, T5 (6 no total)'));

  const plan = fs.readFileSync(sb.plan, 'utf8');
  fs.appendFileSync(sb.plan, '\nmudou\n');
  const a = asks(sb);
  assert.equal(a.read.planChanged, true);
  assert.equal(a.read.planAsk, undefined);
  assert.equal(a.slice.planAsk, undefined);
  assert.deepEqual(a.next, { action: 'plan-changed' });
  fs.writeFileSync(sb.plan, plan);

  for (const broken of ['não é json', '{"algorithm":"outro","briefs":{}}', '{"algorithm":"sha256-lf"}', 'null']) {
    fs.writeFileSync(digestsFile(sb), broken);
    assertAsks(sb, driftQuestion('T1, T2, T3, T4, T5 (6 no total)'));
  }
}));

test('E158: brief --accept voids the review and the authorization of an external step', () => withSandbox((sb) => {
  initSandbox(sb);
  patchSteps(sb, { 5: reviewedAndAuthorized });
  assert.equal(stepOf(sb, 5).external, true);
  editBrief(sb, 'T5.md');
  const r = accept(sb, 5);
  assert.equal(r.code, 0, r.err);
  const j = JSON.parse(r.out);
  assert.deepEqual(j.voided, [5]);
  assert.match(j.message, /anuladas.*T5/);
  assert.equal(stepOf(sb, 5).preLaunchReview, null);
  assert.equal(stepOf(sb, 5).authorized, null);
  assert.equal(readJson(digestsFile(sb)).briefs['T5.md'], shaLF(fs.readFileSync(briefFile(sb, 'T5.md'), 'utf8')));
  assertQuiet(sb);
}));

for (const status of ['launched', 'pass']) {
  test('E158: brief --accept on a ' + status + ' external step only updates the digest', () => withSandbox((sb) => {
    initSandbox(sb);
    patchSteps(sb, { 5: { status, ...reviewedAndAuthorized } });
    editBrief(sb, 'T5.md');
    const before = fs.readFileSync(sb.state, 'utf8');
    const r = accept(sb, 5);
    assert.equal(r.code, 0, r.err);
    const j = JSON.parse(r.out);
    assert.deepEqual(j.voided, []);
    assert.match(j.message, /não foram tocadas/);
    assert.equal(fs.readFileSync(sb.state, 'utf8'), before);
    assert.equal(readJson(digestsFile(sb)).briefs['T5.md'], shaLF(fs.readFileSync(briefFile(sb, 'T5.md'), 'utf8')));
  }));
}

test('E158: brief --accept by the number of a replaced step voids the review of the step that shares the brief', () => withSandbox((sb) => {
  initSandbox(sb);
  const n = rerunStep5(sb);
  patchSteps(sb, { [n]: reviewedAndAuthorized });
  editBrief(sb, 'T5.md');
  const r = accept(sb, 5);
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(JSON.parse(r.out).voided, [n]);
  assert.equal(stepOf(sb, n).preLaunchReview, null);
  assert.equal(stepOf(sb, n).authorized, null);
  assertQuiet(sb);
}));

test('E158: brief without --accept or --step exits 2 and an unknown step exits 1', () => withSandbox((sb) => {
  initSandbox(sb);
  const before = bytesOf(sb.state, digestsFile(sb));
  assert.equal(cli(['brief', sb.state, '--step', '5']).code, 2);
  assert.equal(cli(['brief', sb.state, '--accept']).code, 2);
  assert.equal(cli(['brief', sb.state, '--step', 'x', '--accept']).code, 2);
  const r = accept(sb, 99);
  assert.equal(r.code, 1, r.err);
  assert.equal(JSON.parse(r.out).code, 'unknown-step');
  assert.deepEqual(bytesOf(sb.state, digestsFile(sb)), before);
}));

test('E158: brief --accept without digests.json creates it from every brief', () => withSandbox((sb) => {
  initSandbox(sb);
  fs.rmSync(digestsFile(sb), { force: true });
  editBrief(sb, 'T1.md');
  const r = accept(sb, 1);
  assert.equal(r.code, 0, r.err);
  assertDigestsFile(sb);
  assertQuiet(sb);
}));

test('E158: brief --accept over an unreadable digests.json writes only the accepted entry', () => withSandbox((sb) => {
  initSandbox(sb);
  fs.writeFileSync(digestsFile(sb), 'não é json');
  const r = accept(sb, 1);
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(Object.keys(readJson(digestsFile(sb)).briefs), ['T1.md']);
  assertAsks(sb, driftQuestion('T2, T3, T4, T5, T6'));
}));

test('E158: brief --accept with the brief missing on disk is refused and writes nothing', () => withSandbox((sb) => {
  initSandbox(sb);
  patchSteps(sb, { 5: reviewedAndAuthorized });
  fs.rmSync(briefFile(sb, 'T5.md'));
  const before = bytesOf(sb.state, digestsFile(sb));
  const r = accept(sb, 5);
  assert.equal(r.code, 1, r.err);
  assert.equal(JSON.parse(r.out).code, 'brief-missing');
  assert.deepEqual(bytesOf(sb.state, digestsFile(sb)), before);
}));

test('E158: brief --accept refuses an external step that cannot be voided yet', () => withSandbox((sb) => {
  initSandbox(sb);
  patchSteps(sb, { 5: { status: 'waiting-manual', ...reviewedAndAuthorized } });
  editBrief(sb, 'T5.md');
  const refusedAccept = (n) => {
    const before = bytesOf(sb.state, digestsFile(sb));
    const r = accept(sb, n);
    assert.equal(r.code, 1, r.out + r.err);
    const j = JSON.parse(r.out);
    assert.equal(j.code, 'external-not-voidable');
    assert.match(j.errors[0].message, /restaure o texto do brief/);
    assert.match(j.errors[0].message, /pending/);
    assert.deepEqual(bytesOf(sb.state, digestsFile(sb)), before);
    assert.match(asks(sb).read.planAsk, /briefs mudados fora da CLI/);
  };
  refusedAccept(5);
  // Only one of the two fields filled is enough to refuse.
  patchSteps(sb, { 5: { preLaunchReview: 'pass', authorized: null } });
  refusedAccept(5);

  // The named step is another one that shares the brief with the held step.
  patchSteps(sb, { 5: { status: 'pending', preLaunchReview: null, authorized: null } });
  const n = rerunStep5(sb);
  patchSteps(sb, { [n]: { status: 'waiting-manual', ...reviewedAndAuthorized } });
  refusedAccept(5);

  patchSteps(sb, { [n]: { preLaunchReview: null, authorized: null } });
  const before = fs.readFileSync(sb.state, 'utf8');
  const r = accept(sb, n);
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(JSON.parse(r.out).voided, []);
  assert.equal(fs.readFileSync(sb.state, 'utf8'), before);
  assert.equal(asks(sb).read.planAsk, undefined);
}));

test('E168 C4: external-not-voidable says how to put the step back to pending, and that way works', () => withSandbox((sb) => {
  initSandbox(sb);
  const apply = (...args) => {
    const done = cli(['apply', sb.state, ...args, '--json']);
    assert.equal(done.code, 0, done.out + done.err);
  };
  // External step 5 reviewed and authorized, then its dependency (step 1) is held.
  apply('prelaunch-review', '--step', '5', '--value', 'pass');
  apply('authorize', '--step', '5');
  apply('hold', '--step', '1');
  assert.equal(stepOf(sb, 5).status, 'waiting-manual');
  editBrief(sb, 'T5.md');
  const refusal = JSON.parse(accept(sb, 5).out);
  assert.equal(refusal.code, 'external-not-voidable');
  const { message } = refusal.errors[0];
  assert.match(message, /responda ou libere o passo retido de que ele depende/);
  assert.ok(message.includes('progress.mjs apply <progress.json> release --step <passo retido>'), message);
  assert.ok(!message.includes('release --step 5'), message);
  // Releasing the waiting step itself is not a way out.
  const own = cli(['apply', sb.state, 'release', '--step', '5', '--json']);
  assert.equal(own.code, 1, own.out + own.err);
  assert.equal(JSON.parse(own.out).code, 'dependency-held');
  apply('release', '--step', '1');
  assert.equal(stepOf(sb, 5).status, 'pending');
  const r = accept(sb, 5);
  assert.equal(r.code, 0, r.out + r.err);
  assert.deepEqual(JSON.parse(r.out).voided, [5]);
}));

test('E168 C5: apply --events answers a signed answer-not-appended when the text does not reach the brief', () => withSandbox((sb) => {
  initSandbox(sb);
  patchSteps(sb, { 1: { status: 'skip-manual' } });
  fs.rmSync(briefFile(sb, 'T1.md'));
  fs.mkdirSync(briefFile(sb, 'T1.md'));
  const r = answerBatch(sb, [{ type: 'answer', step: 1, value: 'value', text: ANSWER }]);
  assert.equal(r.code, 1, r.out + r.err);
  const { digest, ...reply } = JSON.parse(r.out);
  assert.equal(digest, signDigest(reply));
  assert.equal(reply.ok, false);
  assert.equal(reply.code, 'answer-not-appended');
  assert.ok(reply.message.length <= 300, `message has ${reply.message.length} characters`);
  assert.equal(reply.action, null);
  assert.equal(reply.stateDigest, stateDigest(readJson(sb.state)));
  assert.equal(stepOf(sb, 1).status, 'pending');
  assert.equal(asks(sb).read.planAsk, driftQuestion('T1'));
}));

test('E158: a 2.15.2 state without digests.json reads as before', () => withSandbox((sb) => {
  initSandbox(sb);
  assertDigestsFile(sb);
  fs.rmSync(digestsFile(sb));
  editBrief(sb, 'T1.md');
  assertQuiet(sb);
  assert.equal(fs.existsSync(digestsFile(sb)), false);
}));

// ---- E158 T2: apply anexa o texto da resposta ao brief ----
const ANSWER = 'use a região sul\ne o lote "B" `sem` $expansão';
const briefText = (sb, name) => fs.readFileSync(briefFile(sb, name), 'utf8');
const heading = (n, value) => new RegExp('^## Texto recebido em answers \\(T' + n + ', valor ' + value + ', \\d{4}-\\d{2}-\\d{2}T[0-9:.]+Z\\): origem não conferida$', 'm');

// The brief is the previous text plus a blank line, the fixed heading, a blank line and the literal text.
function assertAppended(sb, name, before, n, value, text) {
  const now = briefText(sb, name);
  assert.ok(now.startsWith(before), 'the previous text is kept');
  const added = now.slice(before.length);
  const m = added.match(heading(n, value));
  assert.ok(m, 'heading in ' + JSON.stringify(added));
  assert.equal(added, (before.endsWith('\n') ? '\n' : '\n\n') + m[0] + '\n\n' + text + '\n');
  assert.doesNotMatch(m[0], /dono|owner|person/i);
}

const answerCli = (sb, n, value, text) => cli(['apply', sb.state, 'answer', '--step', String(n), '--value', value, '--text', text]);
const answerBatch = (sb, events) => cli(['apply', sb.state, '--events', payloadOf(stateDigest(readJson(sb.state)), events), '--nonce', 'N']);

for (const path_ of ['single event', 'batch']) {
  test('E158: the text of an answer is appended to the brief under a fixed heading (' + path_ + ')', () => withSandbox((sb) => {
    initSandbox(sb);
    patchSteps(sb, { 1: { status: 'skip-manual' } });
    const before = briefText(sb, 'T1.md');
    const r = path_ === 'batch'
      ? answerBatch(sb, [{ type: 'answer', step: 1, value: 'value', text: ANSWER }])
      : answerCli(sb, 1, 'value', ANSWER);
    assert.equal(r.code, 0, r.err);
    assertAppended(sb, 'T1.md', before, 1, 'value', ANSWER);
    assert.equal(readJson(digestsFile(sb)).briefs['T1.md'], shaLF(briefText(sb, 'T1.md')));
    assertQuiet(sb);
  }));
}

test('E158: two answers to the same brief in one batch are appended in order', () => withSandbox((sb) => {
  initSandbox(sb);
  patchSteps(sb, { 1: { status: 'skip-manual' }, 2: { status: 'skip-manual' } });
  const before = briefText(sb, 'T1.md');
  const hold = { type: 'answer', step: 1, value: 'value', text: 'primeiro' };
  assert.equal(answerBatch(sb, [hold, { type: 'answer', step: 2, value: 'value', text: 'outro passo' }]).code, 0);
  assertAppended(sb, 'T1.md', before, 1, 'value', 'primeiro');
  patchSteps(sb, { 1: { status: 'skip-manual' } });
  const middle = briefText(sb, 'T1.md');
  assert.equal(answerBatch(sb, [{ ...hold, text: 'segundo' }]).code, 0);
  assertAppended(sb, 'T1.md', middle, 1, 'value', 'segundo');
  assert.match(briefText(sb, 'T2.md'), /outro passo\n$/);
  assertQuiet(sb);
}));

test('E158: an answer without text, or done and no with text, leaves the brief alone', () => withSandbox((sb) => {
  initSandbox(sb);
  patchSteps(sb, { 1: { status: 'skip-manual' }, 2: { status: 'skip-manual' }, 3: { status: 'skip-manual' } });
  const before = bytesOf(briefFile(sb, 'T1.md'), briefFile(sb, 'T2.md'), briefFile(sb, 'T3.md'), digestsFile(sb));
  assert.equal(cli(['apply', sb.state, 'answer', '--step', '1', '--value', 'value']).code, 0);
  assert.equal(answerCli(sb, 2, 'done', ANSWER).code, 0);
  assert.equal(answerCli(sb, 3, 'no', ANSWER).code, 0);
  assert.deepEqual(bytesOf(briefFile(sb, 'T1.md'), briefFile(sb, 'T2.md'), briefFile(sb, 'T3.md'), digestsFile(sb)), before);
}));

test('E158: rerun with text appends to the brief the new step inherits, which starts without review or authorization', () => withSandbox((sb) => {
  initSandbox(sb);
  patchSteps(sb, { 5: { status: 'stopped', ...reviewedAndAuthorized } });
  const before = briefText(sb, 'T5.md');
  const r = answerCli(sb, 5, 'rerun', ANSWER);
  assert.equal(r.code, 0, r.err);
  const next = stepOf(sb, stepOf(sb, 5).replacedBy);
  assert.equal(next.brief, 'briefs/T5.md');
  assert.equal(next.preLaunchReview, null);
  assert.equal(next.authorized, null);
  assertAppended(sb, 'T5.md', before, 5, 'rerun', ANSWER);
  assertQuiet(sb);
}));

test('E158: value on a stopped step is refused and nothing is appended', () => withSandbox((sb) => {
  initSandbox(sb);
  patchSteps(sb, { 5: { status: 'stopped' } });
  const files = [sb.state, briefFile(sb, 'T5.md'), digestsFile(sb)];
  const before = bytesOf(...files);
  const r = answerCli(sb, 5, 'value', ANSWER);
  assert.equal(r.code, 1);
  assert.match(r.err, /wrong-status/);
  assert.deepEqual(bytesOf(...files), before);
}));

test('E158: a batch with a refused second answer appends nothing and names the event', () => withSandbox((sb) => {
  initSandbox(sb);
  patchSteps(sb, { 1: { status: 'skip-manual' }, 5: { status: 'stopped' } });
  const files = [sb.state, briefFile(sb, 'T1.md'), briefFile(sb, 'T5.md'), digestsFile(sb)];
  const before = bytesOf(...files);
  const r = answerBatch(sb, [{ type: 'answer', step: 1, value: 'value', text: ANSWER }, { type: 'answer', step: 5, value: 'value', text: ANSWER }]);
  assert.equal(r.code, 1, r.err);
  const j = JSON.parse(r.out);
  assert.equal(j.index, 1);
  assert.equal(j.code, 'wrong-status');
  assert.deepEqual(bytesOf(...files), before);
}));

test('E158: without digests.json the text is appended and the file is not created', () => withSandbox((sb) => {
  initSandbox(sb);
  fs.rmSync(digestsFile(sb));
  patchSteps(sb, { 1: { status: 'skip-manual' } });
  const before = briefText(sb, 'T1.md');
  const r = answerCli(sb, 1, 'value', ANSWER);
  assert.equal(r.code, 0, r.err);
  assertAppended(sb, 'T1.md', before, 1, 'value', ANSWER);
  assert.equal(fs.existsSync(digestsFile(sb)), false);
}));

test('E158: a brief edited by hand gets the appended text and keeps asking', () => withSandbox((sb) => {
  initSandbox(sb);
  patchSteps(sb, { 1: { status: 'skip-manual' } });
  editBrief(sb, 'T1.md');
  const before = briefText(sb, 'T1.md');
  const digests = fs.readFileSync(digestsFile(sb), 'utf8');
  const r = answerCli(sb, 1, 'value', ANSWER);
  assert.equal(r.code, 0, r.err);
  assertAppended(sb, 'T1.md', before, 1, 'value', ANSWER);
  assert.equal(fs.readFileSync(digestsFile(sb), 'utf8'), digests);
  assertAsks(sb, driftQuestion('T1'));
}));

// E168: the batch path now exits 1 with a signed refusal, so that the workflow stops; the single event still exits 2.
for (const path_ of ['single event', 'batch']) {
  test('E158: a failed append after the state is saved exits 2 and the next read asks (' + path_ + ')', () => withSandbox((sb) => {
    initSandbox(sb);
    patchSteps(sb, { 1: { status: 'skip-manual' } });
    fs.rmSync(briefFile(sb, 'T1.md'));
    fs.mkdirSync(briefFile(sb, 'T1.md'));
    const lost = /progress\.json foi gravado.*não foi anexado.*T1/;
    if (path_ === 'batch') {
      const r = answerBatch(sb, [{ type: 'answer', step: 1, value: 'value', text: ANSWER }]);
      assert.equal(r.code, 1, r.out + r.err);
      const reply = JSON.parse(r.out);
      assert.equal(reply.ok, false);
      assert.equal(reply.code, 'answer-not-appended');
      assert.match(reply.message, lost);
    } else {
      const r = answerCli(sb, 1, 'value', ANSWER);
      assert.equal(r.code, 2, r.out + r.err);
      assert.match(r.err, lost);
    }
    assert.equal(stepOf(sb, 1).status, 'pending');
    const briefs = readJson(digestsFile(sb)).briefs;
    assert.equal(Object.hasOwn(briefs, 'T1.md'), false);
    assert.equal(Object.keys(briefs).length, 5);
    assert.equal(asks(sb).read.planAsk, driftQuestion('T1'));
  }));
}

test('E158: the state written by apply equals the one the library computes', () => withSandbox((sb) => {
  initSandbox(sb);
  patchSteps(sb, { 1: { status: 'skip-manual' } });
  const before = readJson(sb.state);
  const brief = briefText(sb, 'T1.md');
  const events = [{ type: 'answer', step: 1, value: 'value', text: ANSWER }];
  const r = answerCli(sb, 1, 'value', ANSWER);
  assert.equal(r.code, 0, r.err);
  const written = readJson(sb.state);
  const computed = applyEvents(before, events, written.run.updated);
  assert.equal(computed.ok, true);
  assert.deepEqual(written, JSON.parse(JSON.stringify(computed.state)));
  assertAppended(sb, 'T1.md', brief, 1, 'value', ANSWER);
}));

// ---- E158 T4: brief dividido com outro passo externo, falha por estágio e concorrência no aceite ----

// Applies an answer with text and checks that the digest stays as it was and the three readers ask.
function answerLeavesDigestStale(sb, n, value, drifted) {
  const stateBefore = readJson(sb.state);
  const briefBefore = briefText(sb, 'T5.md');
  const digests = fs.readFileSync(digestsFile(sb), 'utf8');
  const r = answerCli(sb, n, value, ANSWER);
  assert.equal(r.code, 0, r.err);
  assertAppended(sb, 'T5.md', briefBefore, n, value, ANSWER);
  const written = readJson(sb.state);
  const computed = applyEvents(stateBefore, [{ type: 'answer', step: n, value, text: ANSWER }], written.run.updated);
  assert.deepEqual(written, JSON.parse(JSON.stringify(computed.state)));
  assert.equal(fs.readFileSync(digestsFile(sb), 'utf8'), digests);
  assertAsks(sb, driftQuestion(drifted));
}

test('E158: a second rerun of a replaced step asks because another step on the brief is reviewed and authorized', () => withSandbox((sb) => {
  initSandbox(sb);
  const n = rerunStep5(sb);
  patchSteps(sb, { [n]: reviewedAndAuthorized });
  answerLeavesDigestStale(sb, 5, 'rerun', 'T5, T7, T8');
  const r = accept(sb, n);
  assert.equal(r.code, 0, r.err);
  assert.equal(stepOf(sb, n).preLaunchReview, null);
  assert.equal(stepOf(sb, n).authorized, null);
  assertQuiet(sb);
}));

test('E158: value on a held step asks because a sibling on the brief is reviewed and authorized', () => withSandbox((sb) => {
  initSandbox(sb);
  const held = rerunStep5(sb);
  assert.equal(cli(['apply', sb.state, 'answer', '--step', '5', '--value', 'rerun']).code, 0);
  const sibling = stepOf(sb, 5).replacedBy;
  patchSteps(sb, { [held]: { status: 'skip-manual' }, [sibling]: reviewedAndAuthorized });
  answerLeavesDigestStale(sb, held, 'value', 'T5, T7, T8');
  const r = accept(sb, held);
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(JSON.parse(r.out).voided, [held, sibling]);
  assert.equal(stepOf(sb, sibling).authorized, null);
  assertQuiet(sb);
}));

for (const field of ['preLaunchReview', 'authorized']) {
  test('E158: an answer asks when a waiting-manual sibling on the brief holds ' + field, () => withSandbox((sb) => {
    initSandbox(sb);
    const n = rerunStep5(sb);
    // T1 held keeps the sibling waiting-manual after the answer.
    patchSteps(sb, { 1: { status: 'skip-manual' }, [n]: { status: 'waiting-manual', [field]: reviewedAndAuthorized[field] } });
    answerLeavesDigestStale(sb, 5, 'rerun', 'T5, T7, T8');
    assert.equal(stepOf(sb, n).status, 'waiting-manual');
    assert.equal(JSON.parse(accept(sb, n).out).code, 'external-not-voidable');
  }));
}

test('E158: an answer renews the digest when the reviewed siblings on the brief can no longer launch', () => withSandbox((sb) => {
  initSandbox(sb);
  const n = rerunStep5(sb);
  patchSteps(sb, { [n]: { status: 'pass', ...reviewedAndAuthorized } });
  const r = answerCli(sb, 5, 'rerun', ANSWER);
  assert.equal(r.code, 0, r.err);
  assertQuiet(sb);
}));

// Runs the CLI in this process with one fs function replaced, to force what a real disk would do.
function withPatchedFs(name, wrap, args) {
  const real = fs[name];
  let out = '';
  let err = '';
  fs[name] = wrap(real);
  try {
    const code = progressMain(args, { stdout: { write: (s) => { out += s; } }, stderr: { write: (s) => { err += s; } } });
    return { code, out, err };
  } finally {
    fs[name] = real;
  }
}

test('E158: when the brief is written and the digest is not, the error says so and the next read asks', () => withSandbox((sb) => {
  initSandbox(sb);
  patchSteps(sb, { 1: { status: 'skip-manual' } });
  const before = briefText(sb, 'T1.md');
  const r = withPatchedFs('renameSync', (real) => (from, to) => {
    if (String(to).endsWith('digests.json')) throw new Error('disco cheio');
    return real(from, to);
  }, ['apply', sb.state, 'answer', '--step', '1', '--value', 'value', '--text', ANSWER]);
  assert.equal(r.code, 2, r.out + r.err);
  assert.match(r.err, /progress\.json foi gravado/);
  assert.match(r.err, /foi anexado ao brief de T1, mas o resumo não foi atualizado/);
  assert.doesNotMatch(r.err, /não foi anexado/);
  assertAppended(sb, 'T1.md', before, 1, 'value', ANSWER);
  assertAsks(sb, driftQuestion('T1'));
}));

for (const [label, n] of [['without a step to void', 1], ['after voiding the review', 5]]) {
  test('E158: brief --accept refuses with concurrent-change when progress.json changes before the digest is written, ' + label, () => withSandbox((sb) => {
    initSandbox(sb);
    patchSteps(sb, { 5: reviewedAndAuthorized });
    editBrief(sb, 'T' + n + '.md');
    const digests = fs.readFileSync(digestsFile(sb), 'utf8');
    let changed = false;
    // Another writer touches the state while the command is reading the digests.
    const r = withPatchedFs('readFileSync', (real) => (file, ...rest) => {
      if (!changed && String(file).endsWith('digests.json')) {
        changed = true;
        fs.appendFileSync(sb.state, '\n');
      }
      return real(file, ...rest);
    }, ['brief', sb.state, '--step', String(n), '--accept', '--json']);
    assert.equal(changed, true);
    assert.equal(r.code, 1, r.out + r.err);
    assert.equal(JSON.parse(r.out).code, 'concurrent-change');
    assert.equal(fs.readFileSync(digestsFile(sb), 'utf8'), digests);
  }));
}

// ---------------------------------------------------------------------------
// E159: the report command (read only)
// ---------------------------------------------------------------------------
const REPORT_SECTIONS = ['Passos', 'Ressalvas', 'Commits fora dos passos', 'Entradas manuais abertas', 'Briefs que receberam texto ou aceite', 'Respostas gravadas'];

// Text of one section: from its title to the next section title (appended brief headings also start with ##).
function section(out, title) {
  const start = out.indexOf('\n## ' + title + '\n');
  assert.ok(start >= 0, 'section ' + title + ' in ' + out);
  const from = start + title.length + 5;
  const ends = REPORT_SECTIONS.map((t) => out.indexOf('\n## ' + t + '\n', from)).filter((i) => i >= 0);
  return out.slice(from, ends.length ? Math.min(...ends) : out.length);
}

function report(sb) {
  const r = cli(['report', sb.state]);
  assert.equal(r.code, 0, r.err);
  return r.out;
}

const stepLine = (out, n) => section(out, 'Passos').split('\n').find((l) => l.startsWith('T' + n + ' | '));

function commitIn(sb, subject) {
  sh(sb.dir, 'git', ['config', 'user.name', 't']);
  sh(sb.dir, 'git', ['config', 'user.email', 't@t']);
  sh(sb.dir, 'git', ['config', 'commit.gpgsign', 'false']);
  sh(sb.dir, 'git', ['commit', '-q', '--allow-empty', '--allow-empty-message', '-m', subject]);
  return sh(sb.dir, 'git', ['rev-parse', 'HEAD']);
}

function patchRun(sb, patch) {
  const st = readJson(sb.state);
  Object.assign(st.run, patch);
  writeJson(sb.state, st);
}

test('E159: report lists a commit in base..HEAD that belongs to no step', () => withSandbox((sb) => {
  initSandbox(sb);
  // The commit with an empty subject is the oldest in the range, so it is the last line of the log.
  const empty = commitIn(sb, '');
  const own = commitIn(sb, 'E1 T1: passo um');
  const docs = commitIn(sb, 'docs: ajuste fora do plano');
  const unknownStep = commitIn(sb, 'E1 T99: passo que não existe');
  const out = report(sb);
  assert.ok(out.split('\n')[0].includes('E1'), out);
  assert.ok(out.includes(readJson(sb.state).run.status));
  const alien = section(out, 'Commits fora dos passos');
  assert.ok(alien.includes(docs + ' docs: ajuste fora do plano'), alien);
  assert.ok(alien.includes(unknownStep + ' E1 T99: passo que não existe'), alien);
  assert.ok(alien.includes(empty), alien);
  assert.ok(!alien.includes(own), alien);

  patchRun(sb, { base: unknownStep });
  commitIn(sb, 'E1 T2: passo dois');
  assert.match(section(report(sb), 'Commits fora dos passos'), /^\s*nenhum\s*$/);
}));

test('E159: report marks a step whose sha has another subject', () => withSandbox((sb) => {
  initSandbox(sb);
  const own = commitIn(sb, 'E1 T1: passo um');
  const other = commitIn(sb, 'docs: outro assunto');
  patchSteps(sb, { 1: { status: 'pass', attempts: 2, sha: own } });
  const title = stepOf(sb, 1).title;
  let line = stepLine(report(sb), 1);
  for (const part of [title, 'pass', 'tentativas 2', own, 'assunto do passo']) assert.ok(line.includes(part), part + ' in ' + line);
  assert.ok(stepLine(report(sb), 2).includes('sem commit'));
  assert.ok(stepLine(report(sb), 2).includes('sha -'));

  patchSteps(sb, { 1: { sha: other } });
  line = stepLine(report(sb), 1);
  assert.ok(line.includes('ASSUNTO DE OUTRO COMMIT: docs: outro assunto'), line);

  patchSteps(sb, { 1: { sha: 'f'.repeat(40) } });
  line = stepLine(report(sb), 1);
  assert.ok(line.includes('sha desconhecido do git'), line);

  patchSteps(sb, { 1: { sha: null } });
  line = stepLine(report(sb), 1);
  assert.ok(line.includes('sem commit'), line);

  // Nothing from the state file reaches git as an option.
  const target = path.join(sb.dir, 'written-by-git');
  patchSteps(sb, { 1: { sha: '--output=' + target } });
  patchRun(sb, { base: '--output=' + target });
  const out = report(sb);
  assert.equal(fs.existsSync(target), false);
  assert.equal(fs.existsSync(target + '..HEAD'), false);
  assert.ok(stepLine(out, 1).includes('sha inválido'), stepLine(out, 1));
  assert.ok(section(out, 'Commits fora dos passos').includes('commits não conferidos: base inválida'));
}));

test('E159: report prints the open manual entries in full', () => withSandbox((sb) => {
  initSandbox(sb);
  assert.match(section(report(sb), 'Entradas manuais abertas'), /^\s*nenhuma\s*$/);
  const long = 'início ' + 'x'.repeat(700) + '\n  segunda linha recuada\nfim da entrada';
  const st = readJson(sb.state);
  st.manual.push({ kind: 'external-stopped', step: 5, text: long, open: true });
  st.manual.push({ kind: 'open-question', step: 1, text: 'entrada já fechada', open: false });
  writeJson(sb.state, st);
  const manual = section(report(sb), 'Entradas manuais abertas');
  assert.ok(manual.includes('\n' + long + '\n'), manual);
  assert.ok(manual.includes('external-stopped') && manual.includes('T5'));
  assert.ok(!manual.includes('entrada já fechada'));
}));

test('E159: report says when git was not checked and still exits 0', () => withSandbox((sb) => {
  initSandbox(sb);
  const own = commitIn(sb, 'E1 T1: passo um');
  const st = readJson(sb.state);
  st.manual.push({ kind: 'open-question', step: 1, text: 'pergunta aberta', open: true });
  writeJson(sb.state, st);
  patchSteps(sb, { 1: { sha: own } });
  const base = st.run.base;

  patchRun(sb, { base: null });
  let out = report(sb);
  assert.ok(stepLine(out, 1).includes('git não conferido: run.base ausente'), stepLine(out, 1));
  assert.ok(section(out, 'Commits fora dos passos').includes('commits não conferidos: run.base ausente'));
  assert.ok(section(out, 'Entradas manuais abertas').includes('pergunta aberta'));

  const target = path.join(sb.dir, 'written-by-git');
  patchRun(sb, { base: '--output=' + target });
  report(sb);
  assert.equal(fs.existsSync(target), false);
  assert.equal(fs.existsSync(target + '..HEAD'), false);

  patchRun(sb, { base });
  fs.rmSync(path.join(sb.dir, '.git'), { recursive: true, force: true });
  // The ceiling keeps git from finding a repository above the sandbox.
  const r = cliEnv(['report', sb.state], { GIT_CEILING_DIRECTORIES: fs.realpathSync(path.dirname(sb.dir)) });
  assert.equal(r.code, 0, r.err);
  assert.ok(stepLine(r.out, 1).includes('git não conferido: sem repositório git'), stepLine(r.out, 1));
  assert.ok(section(r.out, 'Commits fora dos passos').includes('commits não conferidos: sem repositório git'));
  assert.ok(section(r.out, 'Entradas manuais abertas').includes('pergunta aberta'));
}));

test('E159: report refuses an unreadable or foreign state and writes nothing', () => withSandbox((sb) => {
  initSandbox(sb);
  const good = fs.readFileSync(sb.state, 'utf8');

  const extra = cli(['report', sb.state, 'sobra']);
  assert.equal(extra.code, 2);
  assert.match(extra.err, /argumento extra/);
  const flag = cli(['report', sb.state, '--json']);
  assert.equal(flag.code, 2);
  assert.match(flag.err, /opção desconhecida: --json/);
  assert.equal(fs.readFileSync(sb.state, 'utf8'), good);

  fs.writeFileSync(sb.state, 'não é json');
  const unreadable = cli(['report', sb.state]);
  assert.equal(unreadable.code, 2);
  assert.match(unreadable.err, /progress\.json ilegível/);
  assert.equal(fs.readFileSync(sb.state, 'utf8'), 'não é json');

  const foreign = JSON.stringify({ ...JSON.parse(good), schema: 'progress/0' });
  fs.writeFileSync(sb.state, foreign);
  const r = cli(['report', sb.state]);
  assert.equal(r.code, 1);
  assert.match(r.err, /state-schema/);
  assert.equal(fs.readFileSync(sb.state, 'utf8'), foreign);
}));

// ---- E159 T4: review gate and tier per step (DEC-008), and a hand-edited step ----
test('E159 T4: report shows the review gate, the tier and the reviewer tier of each step', () => withSandbox((sb) => {
  initSandbox(sb);
  patchSteps(sb, { 1: { tier: 'sonnet', reviewTier: 'opus', gate: true }, 2: { tier: 'haiku', reviewTier: null, gate: false } });
  const out = report(sb);
  const gated = stepLine(out, 1).split(' | ');
  for (const part of ['nível sonnet', 'revisor opus', 'portão sim']) assert.ok(gated.includes(part), part + ' in ' + gated.join(' | '));
  const free = stepLine(out, 2).split(' | ');
  for (const part of ['nível haiku', 'portão não']) assert.ok(free.includes(part), part + ' in ' + free.join(' | '));
  assert.ok(!stepLine(out, 2).includes('revisor'), stepLine(out, 2));
}));

test('E159 T4: report survives a step without brief, title or attempts', () => withSandbox((sb) => {
  initSandbox(sb);
  patchSteps(sb, { 2: { status: 'skip-manual' } });
  assert.equal(answerCli(sb, 2, 'value', 'texto do passo dois').code, 0);
  const st = readJson(sb.state);
  const step = st.steps.find((x) => x.n === 1);
  delete step.brief;
  delete step.title;
  delete step.attempts;
  writeJson(sb.state, st);
  const out = report(sb);
  const parts = stepLine(out, 1).split(' | ');
  assert.equal(parts[1], '-', stepLine(out, 1));
  assert.ok(parts.includes('tentativas -'), stepLine(out, 1));
  assert.doesNotMatch(section(out, 'Passos'), /undefined/);
  assert.ok(section(out, 'Briefs que receberam texto ou aceite').includes('texto do passo dois'), out);
  assert.ok(section(out, 'Respostas gravadas').includes('- answer, T2'), out);
}));

test('E163: report prints the notes that carry concerns', () => withSandbox((sb) => {
  initSandbox(sb);
  patchSteps(sb, { 2: { note: 'T2 done: nota comum' } });
  assert.match(section(report(sb), 'Ressalvas'), /^\s*nenhuma\s*$/);
  const note = 'CONCERNS: consultas nunca rodaram no sistema real | T1 pronto';
  patchSteps(sb, { 1: { note } });
  const text = section(report(sb), 'Ressalvas');
  assert.ok(text.split('\n').includes('- T1: ' + note), text);
  assert.ok(!text.includes('nota comum') && !text.includes('nenhuma'), text);
}));

// ---- E159 T2: briefs with appended text or accept, and recorded answers ----
const briefsSection = (sb) => section(report(sb), 'Briefs que receberam texto ou aceite');
const answersSection = (sb) => section(report(sb), 'Respostas gravadas');
const occurrences = (text, part) => text.split(part).length - 1;
const headingLine = (text, n, value) => {
  const m = text.match(heading(n, value));
  assert.ok(m, 'heading T' + n + ' ' + value + ' in ' + text);
  return m[0];
};
const answerAt = (sb, n, value) => readJson(sb.state).history.filter((h) => h.event === 'answer' && h.step === n && h.value === value).at(-1).at;

test('E159 briefs: report lists the text appended by an answer and each recorded answer', () => withSandbox((sb) => {
  initSandbox(sb);
  assert.match(briefsSection(sb), /nenhum texto recebido/);
  assert.match(answersSection(sb), /^\s*nenhuma\s*$/);

  patchSteps(sb, { 1: { status: 'skip-manual' } });
  const first = 'primeira resposta\n\n## um título dentro do texto\n' + 'y'.repeat(700);
  assert.equal(answerCli(sb, 1, 'value', first).code, 0);
  let briefs = briefsSection(sb);
  assert.ok(briefs.includes('briefs/T1.md'), briefs);
  assert.ok(briefs.includes(headingLine(briefText(sb, 'T1.md'), 1, 'value') + '\n' + first + '\n'), briefs);
  assert.ok(answersSection(sb).includes('- answer, T1, valor value, ' + answerAt(sb, 1, 'value')));

  patchSteps(sb, { 1: { status: 'skip-manual' } });
  assert.equal(answerCli(sb, 1, 'value', 'segunda resposta').code, 0);
  patchSteps(sb, { 5: { status: 'stopped', ...reviewedAndAuthorized } });
  assert.equal(answerCli(sb, 5, 'rerun', ANSWER).code, 0);
  // Windows line endings in a brief do not hide its headings.
  fs.writeFileSync(briefFile(sb, 'T1.md'), briefText(sb, 'T1.md').replace(/\n/g, '\r\n'));

  briefs = briefsSection(sb);
  assert.equal(occurrences(briefs, 'briefs/T1.md'), 1, briefs);
  assert.equal(occurrences(briefs, 'briefs/T5.md'), 1, briefs);
  const lf = briefText(sb, 'T1.md').replace(/\r\n/g, '\n');
  const [one, two] = lf.match(new RegExp(heading(1, 'value').source, 'gm'));
  assert.ok(briefs.includes(one + '\n' + first + '\n'), briefs);
  assert.ok(briefs.includes(two + '\nsegunda resposta\n'), briefs);
  assert.ok(briefs.indexOf('primeira resposta') < briefs.indexOf(two));
  assert.ok(briefs.includes(headingLine(briefText(sb, 'T5.md'), 5, 'rerun') + '\n' + ANSWER + '\n'), briefs);

  const answers = answersSection(sb).trim().split('\n');
  assert.equal(answers.length, 3, answers.join('\n'));
  assert.equal(answers[2], '- answer, T5, valor rerun, ' + answerAt(sb, 5, 'rerun'));
}));

test('E159 briefs: report lists a brief accepted with brief --accept and its date', () => withSandbox((sb) => {
  initSandbox(sb);
  patchSteps(sb, { 5: reviewedAndAuthorized });
  editBrief(sb, 'T5.md');
  assert.equal(accept(sb, 5).code, 0);
  const [entry] = readJson(digestsFile(sb)).accepted;
  assert.match(entry.at, /^\d{4}-\d{2}-\d{2}T[0-9:.]+Z$/);
  assert.deepEqual(entry, { brief: 'briefs/T5.md', step: 5, at: entry.at, voided: [5] });
  assert.ok(briefsSection(sb).includes('- briefs/T5.md, T5, ' + entry.at + ', passos anulados: T5'), briefsSection(sb));

  editBrief(sb, 'T1.md');
  assert.equal(accept(sb, 1).code, 0);
  const both = readJson(digestsFile(sb)).accepted;
  assert.equal(both.length, 2);
  assert.deepEqual(both[0], entry);
  assert.ok(briefsSection(sb).includes('- briefs/T1.md, T1, ' + both[1].at + ', passos anulados: nenhum'), briefsSection(sb));

  // A refused accept records nothing.
  patchSteps(sb, { 5: { status: 'waiting-manual', ...reviewedAndAuthorized } });
  assert.equal(accept(sb, 5).code, 1);
  assert.deepEqual(readJson(digestsFile(sb)).accepted, both);

  // An answer with text rewrites the digests and keeps the list.
  patchSteps(sb, { 1: { status: 'skip-manual' } });
  assert.equal(answerCli(sb, 1, 'value', ANSWER).code, 0);
  assert.equal(readJson(digestsFile(sb)).briefs['T1.md'], shaLF(briefText(sb, 'T1.md')));
  assert.deepEqual(readJson(digestsFile(sb)).accepted, both);

  assert.equal(cli(['init', sb.plan, '--restart']).code, 0);
  assert.equal(Object.hasOwn(readJson(digestsFile(sb)), 'accepted'), false);
  assert.match(briefsSection(sb), /nenhum aceite registrado/);
}));

test('E159 briefs: a state without accepted in digests.json reports no accepts', () => withSandbox((sb) => {
  initSandbox(sb);
  patchSteps(sb, { 1: { status: 'skip-manual' } });
  assert.equal(answerCli(sb, 1, 'value', 'texto anexado').code, 0);
  const digests = readJson(digestsFile(sb));
  const check = (label) => {
    const briefs = briefsSection(sb);
    assert.match(briefs, /nenhum aceite registrado/, label);
    assert.match(briefs, /texto anexado/, label);
  };
  check('without accepted');
  for (const broken of ['não é json', 'null', JSON.stringify({ ...digests, accepted: 'x' }), JSON.stringify({ ...digests, accepted: [null, { brief: 'briefs/T1.md', step: 1 }] })]) {
    fs.writeFileSync(digestsFile(sb), broken);
    check(broken);
    // The writer does not throw on that content either.
    const r = accept(sb, 2);
    assert.equal(r.code, 0, broken + r.err);
    assert.equal(readJson(digestsFile(sb)).accepted.length, 1, broken);
  }
  fs.rmSync(digestsFile(sb));
  check('without the file');
}));

test('E159 briefs: report writes nothing and labels no text as from the owner', () => withSandbox((sb) => {
  initSandbox(sb);
  patchSteps(sb, { 1: { status: 'skip-manual' } });
  assert.equal(answerCli(sb, 1, 'value', 'texto neutro').code, 0);
  editBrief(sb, 'T2.md');
  assert.equal(accept(sb, 2).code, 0);
  const files = [sb.state, digestsFile(sb), ...briefNames.map((n) => briefFile(sb, n))];
  const before = bytesOf(...files);
  const out = report(sb);
  assert.ok(section(out, 'Respostas gravadas').includes('- answer, T1, valor value, ' + answerAt(sb, 1, 'value')), out);
  const [entry] = readJson(digestsFile(sb)).accepted;
  assert.ok(section(out, 'Briefs que receberam texto ou aceite').includes('- briefs/T2.md, T2, ' + entry.at), out);
  assert.deepEqual(bytesOf(...files), before);
  assert.doesNotMatch(out, /dono|owner|person/i);
}));
