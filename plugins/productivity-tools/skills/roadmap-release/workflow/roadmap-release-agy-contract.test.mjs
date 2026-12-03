// roadmap-release-agy.py: args validation, dry-run, output contract, stage table, static rules, gate readers, the driver and the frozen plan.
// Shared helpers and the Python driver: fixtures/release-agy-harness.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { loadPure } from './load-pure.mjs';
import {
  SKIP_REASON,
  PY,
  PLUGIN,
  WORKFLOW,
  PREFLIGHT,
  runWorkflow,
  git,
  lf,
  makeRepo,
  rmAll,
  DONOT_TEXT,
  withDonot,
  CONFIG,
  baseArgs,
  dataDoc,
  SPEC_OBJ,
  specText,
  planText,
  planOnlyArgs,
  roles,
  okResponses,
  GATE_READ,
  okLines,
  tapSummary,
  GREEN_TAP,
  fwd,
} from './fixtures/release-agy-harness.mjs';

// Defined in each file: node:test reports a test at the file that calls test().
const pyTest = (name, fn) => (PY ? test(name, fn) : test(name, { skip: SKIP_REASON }, fn));

// ---- args validation: an error result before any agent() call and before any discovery

const BAD_ARGS = [
  ['config absent', (a) => { delete a.config; }, /args\.config is missing/],
  ['config without gates', (a) => { a.config = { gates: [] }; }, /args\.config is missing or has no gates/],
  ['runToken empty', (a) => { a.runToken = ''; }, /runToken is missing/],
  ['runToken blank', (a) => { a.runToken = '   '; }, /runToken is missing/],
  ['runToken absent', (a) => { delete a.runToken; }, /runToken is missing/],
  ['trackerCli absent', (a) => { delete a.trackerCli; }, /args\.trackerCli is missing/],
  ['trackerCli blank', (a) => { a.trackerCli = '  '; }, /args\.trackerCli is missing/],
  ['trackerCli outside the pattern', (a) => { a.trackerCli = '/somewhere/else/roadmap.mjs'; }, /trackerCli does not end with/],
  ['wtRoot absent', (a) => { delete a.wtRoot; }, /args\.wtRoot is missing/],
  ['notes with the template text', (a) => { a.notes = { E1: ' <the owner answer> ' }; }, /notes still hold the template text.*E1/],
  ['invalid mode', (a) => { a.mode = 'full'; }, /invalid mode: full/],
  ['authorizeExternal not a list', (a) => { a.authorizeExternal = 'E1:T1'; }, /authorizeExternal must be a list/],
  ['authorizeExternal item not recognized', (a) => { a.authorizeExternal = ['nonsense']; }, /authorizeExternal item not recognized/],
  ['every gate restricted', (a) => { a.config = { gates: [{ name: 'prod', cmd: 'x', kind: 'tests', restricted: true }] }; }, /every gate is restricted/],
];
for (const [name, mutate, re] of BAD_ARGS) {
  pyTest(`T4 args: ${name} returns an error before any agent() call`, () => {
    const args = baseArgs('/does/not/exist');
    mutate(args);
    const r = runWorkflow(args);
    assert.equal(r.result.status, 'error');
    assert.match(r.result.error, re);
    assert.deepEqual(r.calls, []);
  });
}

for (const bad of [undefined, 'yes', 'delegate:', '', 'owner ', 'owner\n', 'owner\r', 'delegate:x\r', 'delegate:a b', 'delegate:a\tb', 'delegate:x\x00', 'delegate:x\x80', 'delegate:x\x9f', 42, null]) {
  pyTest(`T4 args: agyRequestedBy ${JSON.stringify(bad)} is refused before any agent() call`, () => {
    const args = baseArgs('/does/not/exist');
    if (bad === undefined) delete args.agyRequestedBy; else args.agyRequestedBy = bad;
    const r = runWorkflow(args);
    assert.equal(r.result.status, 'error');
    assert.ok(r.result.error.includes('agy path needs a direct request'), r.result.error);
    assert.deepEqual(r.calls, []);
  });
}

pyTest('T4 args: agyRequestedBy delegate:fable is accepted and never returns in resumeArgs or resumeWith', () => {
  const repo = makeRepo();
  try {
    const r = runWorkflow(baseArgs(repo, { agyRequestedBy: 'delegate:fable', minBudgetPerDeliverable: 999999999 }));
    assert.ok(!String(r.result.error || '').includes('agy path needs a direct request'), JSON.stringify(r.result));
    assert.ok(!('agyRequestedBy' in r.result.resumeArgs));
    for (const a of r.result.operatorActions || []) assert.ok(!('agyRequestedBy' in (a.resumeWith || {})));
    assert.ok(!JSON.stringify(r.result).includes('agyRequestedBy'));
  } finally {
    rmAll(repo);
  }
});

pyTest('T4 args: an absent args dict is an error, not a crash', () => {
  const r = runWorkflow(undefined);
  assert.equal(r.result.status, 'error');
  assert.deepEqual(r.calls, []);
});

pyTest('T4 args: the output is exactly one JSON line on stdout', () => {
  const r = runWorkflow(baseArgs('/does/not/exist', { runToken: '' }));
  assert.equal(r.stdoutLines, 1);
});

// ---- dry-run over a real roadmap and git repository

pyTest('T4 dry-run: discovery by subprocess, no agent call, selection of the 3 cards, repository untouched', () => {
  const repo = makeRepo();
  try {
    const head = git(repo, 'rev-parse', 'HEAD');
    const r = runWorkflow(baseArgs(repo));
    assert.equal(r.result.error, undefined);
    assert.equal(r.result.status, 'done');
    assert.equal(r.result.mode, 'dry-run');
    assert.deepEqual(r.calls, [], 'no donot block: no agent call at all (zero script-runner)');
    const sel = r.result.selection;
    assert.deepEqual(sel.order, ['E1', 'E2', 'E3']);
    assert.equal(sel.target, 'release/sample');
    assert.equal(sel.base, 'main');
    assert.equal(sel.integrationBranch, 'main');
    assert.equal(sel.statusAfterMerge, 'on-branch');
    assert.deepEqual(sel.skippedUpfront, []);
    assert.deepEqual(sel.held, []);
    assert.deepEqual(sel.deps, { E1: [], E2: ['E1:in this run'], E3: ['E1:in this run', 'E2:in this run'] });
    assert.deepEqual(r.result.results, []);
    assert.deepEqual(r.result.ownerReview, { acceptedRisks: [], decisionsPending: [], criteriaOpen: [] });
    assert.equal(r.result.truth, null);
    assert.equal(r.result.lastGood, null);
    assert.equal(r.result.reportPath, null);
    assert.equal(r.result.report, null);
    assert.deepEqual(r.result.operatorActions, []);
    assert.equal(git(repo, 'rev-parse', 'HEAD'), head);
    assert.equal(git(repo, 'status', '--porcelain'), '');
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

pyTest('T4 dry-run: the selection equals the one the JS computes from the same discovery', () => {
  const repo = makeRepo();
  try {
    const out = execFileSync(process.execPath, [PREFLIGHT, 'discover', '--repo', repo, '--roadmap', 'docs/plans/roadmap-x', '--today', '2026-01-05', '--prefix', 'feat/', '--nonce', 'n'], { encoding: 'utf8' });
    const disc = JSON.parse(out).data;
    const P = loadPure();
    const statuses = {
      integrated: disc.integratedStatuses, plan: disc.deliverableStatuses[2], executing: disc.deliverableStatuses[3], onBranch: disc.deliverableStatuses[4],
      discarded: disc.discardedStatus || 'discarded', blocked: disc.blockedStatus || 'blocked',
    };
    disc.cards.forEach((c) => { c.deps = c.deps || []; c.status = P.cardStatus(c.status, statuses); c.onTarget = P.onTargetEffective(c, statuses); });
    for (const extra of [{}, { deliverables: ['E2'], autoDeps: true }, { deliverables: ['E3'] }, { deliverables: 'all', maxDeliverables: 2 }, { phase: 'main-flow' }]) {
      const expected = P.selectDeliverables({ cards: disc.cards, statuses, selector: extra.deliverables, filters: { phase: extra.phase }, heldBy: new Map(), autoDeps: !!extra.autoDeps, maxDeliverables: extra.maxDeliverables });
      const r = runWorkflow(baseArgs(repo, extra));
      if (expected.error) {
        assert.equal(r.result.error, expected.error, JSON.stringify(extra));
        continue;
      }
      assert.deepEqual(r.result.selection.order, expected.order, JSON.stringify(extra));
      assert.deepEqual(r.result.selection.skippedUpfront, expected.skipped, JSON.stringify(extra));
      assert.deepEqual(r.result.selection.notes, expected.notes, JSON.stringify(extra));
      assert.equal(r.result.status, expected.order.length ? 'done' : 'partial');
    }
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

pyTest('T4 dry-run: a donot block is judged by one flash call and vetoes the card it names', () => {
  const repo = makeRepo(withDonot);
  try {
    const r = runWorkflow(baseArgs(repo), { 'discovery-donot': { donotHolds: [{ text: DONOT_TEXT, affects: ['E3', 'NOPE'] }] } });
    assert.equal(r.result.status, 'done');
    assert.equal(r.calls.length, 1);
    const c = r.calls[0];
    assert.equal(c.role, 'discovery-donot');
    assert.equal(c.model, 'flash');
    assert.equal(c.type_name, 'self');
    assert.deepEqual(c.schema.required, ['donotHolds']);
    assert.match(c.prompt, /^DO-NOT CHECK \(read-only; change nothing\)/);
    assert.ok(c.prompt.includes(`  * ${DONOT_TEXT}`));
    assert.match(c.prompt, /\* E3: .*\| criteria: /);
    const sel = r.result.selection;
    assert.deepEqual(sel.order, ['E1', 'E2']);
    assert.equal(sel.skippedUpfront.length, 1);
    assert.equal(sel.skippedUpfront[0].id, 'E3');
    assert.match(sel.skippedUpfront[0].reason, /vetoed by the roadmap "do not" block/);
    assert.ok(sel.notes.includes(`roadmap "do not" restriction (check before running): ${DONOT_TEXT}`));
    const over = runWorkflow(baseArgs(repo, { overrideDonot: ['E3'] }), { 'discovery-donot': { donotHolds: [{ text: DONOT_TEXT, affects: ['E3'] }] } });
    assert.deepEqual(over.result.selection.order, ['E1', 'E2', 'E3']);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

pyTest('T4 dry-run: a donot check that returns nothing is an error', () => {
  const repo = makeRepo(withDonot);
  try {
    const r = runWorkflow(baseArgs(repo), { 'discovery-donot': null });
    assert.equal(r.result.status, 'error');
    assert.match(r.result.error, /the do-not check returned nothing/);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

pyTest('T4 discovery: a missing roadmap folder is a discovery error before any agent() call', () => {
  const repo = makeRepo();
  try {
    const r = runWorkflow(baseArgs(repo, { roadmap: 'docs/plans/roadmap-missing' }));
    assert.equal(r.result.status, 'error');
    assert.match(r.result.error, /^discovery failed: /);
    assert.deepEqual(r.calls, []);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

pyTest('T4 selection: a target equal to the integrationBranch needs allowIntegrationBranch', () => {
  const repo = makeRepo();
  try {
    const r = runWorkflow(baseArgs(repo, { targetBranch: 'main' }));
    assert.equal(r.result.status, 'error');
    assert.match(r.result.error, /targetBranch \(main\) is the integrationBranch; pass allowIntegrationBranch: true/);
    const ok = runWorkflow(baseArgs(repo, { targetBranch: 'main', allowIntegrationBranch: true }));
    assert.equal(ok.result.status, 'done');
    assert.equal(ok.result.selection.statusAfterMerge, 'integrated');
    assert.deepEqual(ok.calls, []);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

pyTest('T4 selection: an unknown deliverable is the same error as in the JS', () => {
  const repo = makeRepo();
  try {
    const r = runWorkflow(baseArgs(repo, { deliverables: ['E99'] }));
    assert.equal(r.result.status, 'error');
    assert.equal(r.result.error, 'unknown deliverables: E99');
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

// ---- the output contract

pyTest('T4 contract: resumeArgs has neither runToken nor approveRulings and keeps the rest', () => {
  const repo = makeRepo();
  try {
    const args = baseArgs(repo, { approveRulings: { E1: ['R1:abc'] }, notes: { E1: 'go ahead' }, branchPrefix: 'feat/' });
    const r = runWorkflow(args);
    assert.equal(r.result.status, 'done');
    const ra = r.result.resumeArgs;
    assert.equal('runToken' in ra, false);
    assert.equal('approveRulings' in ra, false);
    assert.equal(ra.mode, 'dry-run');
    assert.equal(ra.repo, repo);
    assert.deepEqual(ra.notes, { E1: 'go ahead' });
    assert.deepEqual(ra.config, CONFIG);
    for (const k of ['status', 'mode', 'operatorActions', 'resumeArgs', 'selection', 'results', 'ownerReview', 'truth', 'lastGood', 'reportPath', 'report']) {
      assert.ok(k in r.result, `contract key ${k}`);
    }
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

pyTest('T4 contract: minBudgetPerDeliverable is ignored and said so in operatorActions', () => {
  const repo = makeRepo();
  try {
    const r = runWorkflow(baseArgs(repo, { minBudgetPerDeliverable: 999999999 }));
    assert.equal(r.result.status, 'done');
    assert.equal(r.result.operatorActions.length, 1);
    const a = r.result.operatorActions[0];
    assert.equal(a.kind, 'note');
    assert.match(a.what, /minBudgetPerDeliverable is ignored in agy/);
    assert.equal('runToken' in a.resumeWith, false);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

pyTest('T4 contract: a restricted gate in run mode asks for authorization; the other modes stay silent', () => {
  const repo = makeRepo();
  try {
    const config = { gates: [{ name: 'unit', cmd: 'node --version', kind: 'exit' }, { name: 'prod', cmd: 'deploy --check', kind: 'exit', restricted: true }] };
    const kinds = (r) => r.result.operatorActions.filter((x) => x.kind === 'authorize-external');
    const run = runWorkflow(baseArgs(repo, { config, mode: 'run', deliverables: ['E1'] }));
    assert.equal(kinds(run).length, 1);
    const a = kinds(run)[0];
    assert.equal(a.item, 'gate:prod');
    assert.deepEqual(a.resumeWith.authorizeExternal, ['gate:prod']);
    assert.equal('runToken' in a.resumeWith, false);
    const dry = runWorkflow(baseArgs(repo, { config }));
    assert.deepEqual(dry.result.operatorActions, []);
    const authorized = runWorkflow(baseArgs(repo, { config, mode: 'run', deliverables: ['E1'], authorizeExternal: ['gate:prod'] }));
    assert.deepEqual(kinds(authorized), []);
  } finally {
    rmAll(repo);
  }
});

// ---- the stage table (spec 7.4)

const PRO_STAGES = ['spec-author', 'plan-author', 'spec-review', 'spec-fix', 'plan-review', 'task-reviewer', 'final-reviewer', 'conflict-review',
  'delta-review', 'gates-fix-review', 'merge-fix-review', 'resume-fix-review'];
const FLASH_STAGES = ['discovery-donot', 'gates', 'evidence', 'plan-fix', 'final-fix', 'delta-fix', 'gates-fix', 'merge-fix', 'sync', 'resync', 'merge',
  'review-log', 'docs', 'report'];
const MECHANICAL = ['setup', 'sanitize', 'rollback', 'cleanup', 'test-integrity', 'script-runner'];

pyTest('T4 STAGE_MODELS: pro for authors and reviewers, flash for the sonnet/medium stages, nothing for mechanical ones', () => {
  const repo = makeRepo();
  try {
    const { stageModels } = runWorkflow(baseArgs(repo));
    for (const s of PRO_STAGES) assert.equal(stageModels[s], 'pro', s);
    for (const s of FLASH_STAGES) assert.equal(stageModels[s], 'flash', s);
    for (const s of MECHANICAL) assert.equal(s in stageModels, false, `${s} is a subprocess`);
    assert.equal('implementer' in stageModels, false, 'the implementer model comes from agyModelFor / nextAgyTier');
    assert.deepEqual(Object.keys(stageModels).sort(), [...PRO_STAGES, ...FLASH_STAGES].sort());
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

// ---- static rules of the file

pyTest('T5 plan-only: the target checked out in the checkout of the person is not touched without checkout: authorization', () => {
  const repo = makeRepo();
  try {
    git(repo, 'checkout', '-q', '-b', 'release/sample');
    const head = git(repo, 'rev-parse', 'HEAD');
    const r = runWorkflow(planOnlyArgs(repo), okResponses(repo));
    assert.deepEqual(roles(r.calls), ['report'], 'only the report, told not to write');
    assert.match(r.calls[0].prompt, /do NOT write a file or commit/);
    assert.equal(r.result.reportPath, null);
    assert.equal(r.result.results[0].failKind, 'externo');
    assert.equal(r.result.status, 'needs-operator');
    const a = r.result.operatorActions.find((x) => x.kind === 'authorize-external');
    assert.equal(a.item, 'checkout:release/sample');
    assert.deepEqual(a.resumeWith.authorizeExternal, ['checkout:release/sample']);
    assert.equal(git(repo, 'rev-parse', 'HEAD'), head);
    assert.equal(git(repo, 'status', '--porcelain'), '');
  } finally {
    rmAll(repo);
  }
});

test('T5 static: subprocesses only through the bridge, the ladder through call_lib, nothing of the shell', () => {
  const src = lf(fs.readFileSync(WORKFLOW, 'utf8'));
  assert.ok(!/os\.system|os\.popen|subprocess\.(call|Popen|check_output)/.test(src), 'every command goes through run_cli (shell=False)');
  assert.match(src, /nextAgyTier\(p\.m, p\.s\)/);
  assert.match(src, /async def run_review_loop\(/);
  // the pure functions are the ones of roadmap-release.js, never copied
  for (const fn of ['reviewTruth', 'sameFinding', 'checkSpecLoad', 'checkPlanLoad', 'recordCommands', 'recordVerdict']) {
    assert.ok(!new RegExp(`def ${fn}\\b`, 'i').test(src), `${fn} is evaluated from the .js, not reimplemented`);
  }
});

test('T4 static: no shell=True, no tiers of Claude in the dispatch, unique basename, plugin independence', () => {
  const src = lf(fs.readFileSync(WORKFLOW, 'utf8'));
  assert.ok(!/shell\s*=\s*True/.test(src));
  assert.ok(!/subagent_type/.test(src));
  assert.ok(!/cmd\.exe/i.test(src));
  assert.ok(!/System32/i.test(src));
  assert.ok(!src.includes('superpowers'));
  // agent() calls name the role and the Gemini model; the stage models never carry a Claude tier name.
  for (const m of src.matchAll(/'(?:haiku|sonnet|opus)'/g)) assert.fail(`Claude tier in the workflow: ${m[0]}`);
  const dups = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name === 'roadmap-release-agy.py' && p !== WORKFLOW) dups.push(p);
    }
  };
  walk(PLUGIN);
  assert.deepEqual(dups, []);
});

// ---- read_tests_gate on its own: the deterministic extractor before the flash reader (E52 AC2). GATE_READ is the flash answer.

const GATE_SNIPPET = (d, r) => `
ROOT = ${JSON.stringify(PLUGIN.replace(/\\/g, '/'))}
_load_bridge(ROOT)
SCHEMAS = load_js_schemas(ROOT + '/' + RELEASE_JS_REL)
async def snip():
    return await read_tests_gate(json.loads(${JSON.stringify(JSON.stringify(d))}), json.loads(${JSON.stringify(JSON.stringify(r))}))
`;
const UNIT_GATE = { name: 'unit', cmd: 'node --test', kind: 'tests' };
const gateRead = (stdout, exit = 0, d = UNIT_GATE) => runWorkflow(undefined, { gates: GATE_READ }, WORKFLOW, GATE_SNIPPET(d, { exit, stdout, stderr: '', ran: true }));
const FLASH_ANSWER = { total: 3, skipped: 0, failedNames: [], fallback: true };

function assertFlashRead(r) {
  assert.deepEqual(roles(r.calls), ['gates']);
  assert.deepEqual(r.snip, FLASH_ANSWER);
}

pyTest('E52 AC2: a TAP failure before the last 4000 characters is seen without the flash reader', () => {
  const stdout = `TAP version 13\nnot ok 1 - early failure\n${okLines(2, 200)}${tapSummary(200, 1)}`;
  assert.ok(stdout.slice(stdout.indexOf('not ok')).split('\n').slice(1).join('\n').length > 4000, 'the failure sits before the tail of 4000 characters');
  const r = gateRead(stdout, 1);
  assert.deepEqual(r.snip, { total: 200, skipped: 0, failedNames: ['early failure'] });
  assert.deepEqual(r.calls, []);
});

pyTest('E52 AC2: a green node-spec output is read without the flash reader', () => {
  const r = gateRead('✔ first (1.5ms)\n✔ second (0.5ms)\nℹ tests 2\nℹ suites 0\nℹ pass 2\nℹ fail 0\nℹ cancelled 0\nℹ skipped 0\nℹ todo 0\n');
  assert.deepEqual(r.snip, { total: 2, skipped: 0, failedNames: [] });
  assert.deepEqual(r.calls, []);
});

pyTest('E52 AC2: an output of unknown format goes to the flash reader', () => {
  assertFlashRead(gateRead('tests 3 pass 3\n'));
});

pyTest('E52 AC2: a vitest summary goes to the flash reader', () => {
  assertFlashRead(gateRead(' Test Files  1 passed (1)\n      Tests  97 passed (97)\n'));
});

pyTest('E52 AC2: a gate with ignoreFailuresWhenChanged goes to the flash reader', () => {
  // an empty object is a set key too: only an absent key, null or false lets the extract stand
  for (const ignoreFailuresWhenChanged of [true, {}]) assertFlashRead(gateRead(GREEN_TAP, 0, { ...UNIT_GATE, ignoreFailuresWhenChanged }));
});

pyTest('E52 AC2: an extract that contradicts the exit stands and does not go to the flash reader', () => {
  const r = gateRead(GREEN_TAP, 1);
  assert.deepEqual(r.snip, { total: 5, skipped: 0, failedNames: [] });
  assert.deepEqual(r.calls, []);
});

// ---- the output of a tests gate kept for test-extract removed (E64 AC4): read_tests_gate with an out_dir, once per call of `times`.

const OUT_SNIPPET = (d, r, outDir, times) => `${GATE_SNIPPET(d, r)}
async def snip():
    d = json.loads(${JSON.stringify(JSON.stringify(d))})
    r = json.loads(${JSON.stringify(JSON.stringify(r))})
    return [await read_tests_gate(d, r, ${JSON.stringify(outDir)}) for _ in range(${times})]
`;
const gateKeep = (stdout, outDir, d = UNIT_GATE, times = 1) => runWorkflow(undefined, { gates: GATE_READ }, WORKFLOW, OUT_SNIPPET(d, { exit: 0, stdout, stderr: '', ran: true }, outDir, times));
const withTmp = (fn) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agyout-'));
  try {
    return fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
};

pyTest('E64 AC4 outPath: the output the extractor read is saved under out_dir, one file per call, and the result carries its path and sha256', () => withTmp((dir) => {
  const outDir = path.join(dir, 'E1-gates'); // it does not exist yet
  const r = gateKeep(GREEN_TAP, outDir, { ...UNIT_GATE, name: 'unit tests' }, 2);
  assert.deepEqual(r.calls, []);
  assert.equal(r.snip.length, 2);
  for (const g of r.snip) {
    const { outPath, outSha, ...figures } = g;
    assert.deepEqual(figures, { total: 5, skipped: 0, failedNames: [] });
    assert.ok(typeof outPath === 'string' && !outPath.includes('\\'), JSON.stringify(g));
    assert.equal(path.posix.dirname(outPath), outDir.replace(/\\/g, '/'));
    assert.match(path.posix.basename(outPath), /^\d+-unit_tests\.out$/);
    const bytes = fs.readFileSync(outPath);
    assert.deepEqual(bytes, Buffer.from(GREEN_TAP, 'utf8'));
    assert.equal(outSha, createHash('sha256').update(bytes).digest('hex'));
  }
  assert.notEqual(r.snip[0].outPath, r.snip[1].outPath);
}));

pyTest('E64 AC4 fallback: the figures of the flash reader are marked fallback, without outPath and with nothing saved', () => withTmp((dir) => {
  const outDir = path.join(dir, 'E1-gates');
  for (const [stdout, d] of [['tests 3 pass 3\n', UNIT_GATE], [GREEN_TAP, { ...UNIT_GATE, ignoreFailuresWhenChanged: true }]]) {
    const r = gateKeep(stdout, outDir, d);
    assert.deepEqual(roles(r.calls), ['gates']);
    assert.deepEqual(r.snip, [FLASH_ANSWER]);
    assert.deepEqual(fs.existsSync(outDir) ? fs.readdirSync(outDir) : [], []);
  }
}));

pyTest('E64 AC4 write: an out_dir that cannot be written keeps the figures, without outPath or outSha', () => withTmp((dir) => {
  const outDir = path.join(dir, 'E1-gates');
  fs.writeFileSync(outDir, 'a file where the folder would go\n');
  const r = gateKeep(GREEN_TAP, outDir);
  assert.deepEqual(r.snip, [{ total: 5, skipped: 0, failedNames: [] }]);
  assert.deepEqual(r.calls, []);
  assert.equal(fs.readFileSync(outDir, 'utf8'), 'a file where the folder would go\n');
}));

// ---- the driver on its own: real captures during a simulated answer, the cited review files and the log of subprocesses (E63)

pyTest('E63 driver: the capture effect runs capture.mjs from the CAPTURE line, each call records the cited review files and procs holds only the subprocesses of the script', () => {
  const repo = makeRepo();
  try {
    const cwd = repo.replace(/\\/g, '/');
    const gitDir = git(repo, 'rev-parse', '--absolute-git-dir');
    const capture = `${PLUGIN.replace(/\\/g, '/')}/scripts/capture.mjs`;
    const cited = `${gitDir}/pt-evidence/review/E1-final1.txt`;
    const absent = `${gitDir}/pt-evidence/review/E1-T1.diff`;
    fs.mkdirSync(path.dirname(cited), { recursive: true });
    fs.writeFileSync(cited, 'package\n');
    const prompt = [
      `Do not spawn subagents. Read ${cited} and "${absent}".`,
      `CAPTURE: node "${capture}" run --nonce t0:E1:T1:<k> --task E1-T1 --cwd ${cwd} --brief -- <command>`,
    ].join('\n');
    const probe = 'test -f marker.txt';
    const implementer = {
      $effects: [
        { capture: { cwd, k: 1, bash: probe } },
        { write: path.join(repo, 'marker.txt'), text: 'x\n' },
        { git: ['-C', cwd, 'tag', '-f', 'driver-effect'] },
        { capture: { cwd, k: 2, bash: probe } },
        { capture: { cwd, k: 3, bash: probe, report: false } },
        { capture: { cwd, k: 4, bash: probe, prefix: 'deadbeef:E1:T1:', edit: ['"path":"', '"path":"X'] } },
      ],
      $value: { status: 'DONE', checks: [] },
    };
    const snippet = [
      `ROOT = ${JSON.stringify(PLUGIN.replace(/\\/g, '/'))}`,
      '_load_bridge(ROOT)',
      `REPO = ${JSON.stringify(cwd)}`,
      `PROMPT = ${JSON.stringify(prompt)}`,
      'async def snip():',
      "    run_cli(['git', 'rev-parse', 'HEAD'], cwd=REPO)",
      "    first = await agent(PROMPT, {}, role='implementer')",
      "    os.remove(os.path.join(REPO, 'marker.txt'))",
      "    again = await agent(PROMPT, {}, role='implementer')",
      '    missing = None',
      '    try:',
      "        await agent('Do not spawn subagents.', {}, role='implementer')",
      '    except Exception as e:',
      '        missing = str(e)',
      "    return {'first': first, 'again': again, 'missing': missing}",
    ].join('\n');
    const r = runWorkflow(undefined, { implementer }, WORKFLOW, snippet);
    const { checks } = r.snip.first;
    assert.deepEqual(checks.map((c) => [c.command, c.exit]), [[probe, 1], [probe, 0], [probe, 0]], 'the run with report false adds no check');
    const lines = checks.slice(0, 2).map((c) => JSON.parse(c.output));
    assert.deepEqual(lines.map((l) => [l.tool, l.nonce, l.task, l.exit]), [['capture', 't0:E1:T1:1', 'E1-T1', 1], ['capture', 't0:E1:T1:2', 'E1-T1', 0]]);
    assert.ok(checks.every((c) => c.output === c.output.trimEnd()), 'the printed line without trailing spaces');
    assert.ok(lines.every((l) => !('tail' in l)), 'the line is the --brief one');
    assert.ok(checks[2].output.includes('"path":"X'), checks[2].output);
    assert.equal(JSON.parse(checks[2].output).nonce, 'deadbeef:E1:T1:4');
    const saved = JSON.parse(fs.readFileSync(`${gitDir}/pt-evidence/E1-T1/0003-line.json`, 'utf8'));
    assert.equal(saved.nonce, 't0:E1:T1:3', 'the run with report false did happen');
    assert.deepEqual(r.snip.again.checks.map((c) => c.exit), [1, 0, 0], 'each answer is a fresh copy of $value');
    assert.match(r.snip.missing, /CAPTURE/);
    assert.deepEqual(r.calls[0].files, [{ path: cited, size: 8 }, { path: absent, size: -1 }]);
    assert.ok(r.procs.some((a) => a[0] === 'git' && a.includes('rev-parse') && a.includes('HEAD')), JSON.stringify(r.procs));
    assert.ok(!r.procs.some((a) => a.some((x) => x.includes('capture.mjs') || x === 'driver-effect')), JSON.stringify(r.procs));
  } finally {
    rmAll(repo);
  }
});

pyTest('E63 driver: a capture.mjs that prints no line raises with its stderr, even with report false', () => {
  const repo = makeRepo();
  try {
    const cwd = repo.replace(/\\/g, '/');
    const missing = `${cwd}/no-such-dir/capture.mjs`;
    const prompt = `Do not spawn subagents.\nCAPTURE: node "${missing}" run --nonce t0:E1:T1:<k> --task E1-T1 --cwd ${cwd} --brief -- <command>`;
    const implementer = { $effects: [{ capture: { cwd, k: 1, bash: 'test -f marker.txt', report: false } }], $value: { status: 'DONE', checks: [] } };
    const snippet = [
      `PROMPT = ${JSON.stringify(prompt)}`,
      'async def snip():',
      '    try:',
      "        await agent(PROMPT, {}, role='implementer')",
      '    except Exception as e:',
      '        return str(e)',
      '    return None',
    ].join('\n');
    const r = runWorkflow(undefined, { implementer }, WORKFLOW, snippet);
    assert.notEqual(r.snip, null, 'the effect passed in silence');
    assert.match(r.snip, /capture effect: capture\.mjs printed no line \(exit 1\)/);
    assert.match(r.snip, /Cannot find module/);
  } finally {
    rmAll(repo);
  }
});

// ---- the frozen plan read with --no-spec and the review skips tied to the blob (E64 REQ-029, REQ-057)
// A snippet preamble: a Deliverable of E1 whose worktree is `cwd`, with the attributes the spec and plan loads read.

const loadSnippet = (cwd) => [
  `ROOT = ${JSON.stringify(fwd(PLUGIN))}`,
  '_load_bridge(ROOT)',
  "R.root, R.rm = ROOT, 'docs/plans/roadmap-x/'",
  'D = Deliverable.__new__(Deliverable)',
  `D.E, D.wt, D.card, D.spec_data = 'E1', ${JSON.stringify(cwd)}, {}, {}`,
  "D.ap = {'spec': 'docs/plans/x-E1/spec.md', 'plan': 'docs/plans/x-E1/plan.md'}",
  "D.spec_tool, D.plan_tool = ROOT + '/scripts/spec-tool.mjs', ROOT + '/scripts/plan-tool.mjs'",
  "D.spec_abs, D.plan_abs, D.rm_abs = D.wt + '/' + D.ap['spec'], D.wt + '/' + D.ap['plan'], D.wt + '/docs/plans/roadmap-x'",
];

pyTest('E64 REQ-029 frozen: load_plan(False) checks and emits the plan with --no-spec, and the default load with --spec', () => {
  const repo = makeRepo();
  try {
    const dir = path.join(repo, 'docs', 'plans', 'x-E1');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'plan.md'), planText());
    // the spec was edited after the plan: AC2, which the plan covers, is gone
    fs.writeFileSync(path.join(dir, 'spec.md'), dataDoc('Spec E1', { ...SPEC_OBJ, acceptance: [SPEC_OBJ.acceptance[0]] }));
    const snippet = [
      ...loadSnippet(fwd(repo)),
      'async def snip():',
      "    return [D.load_plan(False)['ok'], D.load_plan()['ok']]",
    ].join('\n');
    const r = runWorkflow(undefined, {}, WORKFLOW, snippet);
    const runs = r.procs.filter((a) => a[0] === 'node' && a[1].endsWith('/scripts/plan-tool.mjs'));
    assert.deepEqual(runs.map((a) => a[2]), ['check', 'emit', 'check', 'emit']);
    for (const a of runs.slice(0, 2)) assert.ok(a.includes('--no-spec') && !a.includes('--spec'), a.join(' '));
    for (const a of runs.slice(2)) assert.ok(a.includes('--spec') && !a.includes('--no-spec'), a.join(' '));
    assert.deepEqual(r.snip, [true, false], 'the frozen plan loads, and the same plan does not load against the edited spec');
  } finally {
    rmAll(repo);
  }
});

pyTest('E64 REQ-057 blob: load_spec returns the blob of the spec on HEAD, and an empty one for a spec that is not committed', () => {
  const repo = makeRepo();
  try {
    const dir = path.join(repo, 'docs', 'plans', 'x-E1');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'spec.md'), specText());
    git(repo, 'add', 'docs/plans/x-E1/spec.md');
    git(repo, 'commit', '-q', '-m', 'E1: spec');
    const blob = git(repo, 'rev-parse', 'HEAD:docs/plans/x-E1/spec.md');
    // the file on disk moves on after the commit: the blob stays the one of HEAD
    fs.writeFileSync(path.join(dir, 'spec.md'), specText('Spec E1 (edited)'));
    fs.writeFileSync(path.join(dir, 'draft.md'), specText('Spec E1 (draft)'));
    const snippet = [
      ...loadSnippet(fwd(repo)),
      'async def snip():',
      "    committed = D.load_spec()['blob']",
      "    D.ap['spec'] = 'docs/plans/x-E1/draft.md'",
      "    D.spec_abs = D.wt + '/' + D.ap['spec']",
      "    return [committed, D.load_spec()['blob']]",
    ].join('\n');
    const r = runWorkflow(undefined, {}, WORKFLOW, snippet);
    assert.deepEqual(r.snip, [blob, '']);
  } finally {
    rmAll(repo);
  }
});

pyTest('E64 REQ-057 skip: a review is skipped only when the blob measured now is the one recorded for its stage', () => {
  const [A, B] = ['a'.repeat(40), 'b'.repeat(40)];
  // recorded.plan.spec is B: the plan stage compares recorded.plan.plan
  const k0 = { recorded: { schema: 'run/1', spec: { spec: A }, plan: { spec: B, plan: A } } };
  const none = { recorded: { schema: 'run/1' } };
  const cases = [
    [null, A], // no record read
    [{ recorded: null }, A],
    [none, A], // the stage is absent
    [none, null],
    // a stage that is not an object counts as absent, as in the .js
    ...[A, 5, true, [A]].map((v) => [{ recorded: { schema: 'run/1', spec: v, plan: v } }, A]),
    [{ recorded: { schema: 'run/1', spec: { spec: '' }, plan: { plan: '' } } }, ''],
    [k0, ''], // the blob was not measured
    [k0, B], // another blob
    [k0, A],
  ];
  const snippet = [
    'D = Deliverable.__new__(Deliverable)',
    'async def snip():',
    `    cases = json.loads(${JSON.stringify(JSON.stringify(cases))})`,
    "    return [[D.skip_ok(stage, blob, k0) for k0, blob in cases] for stage in ('spec', 'plan')]",
  ].join('\n');
  const r = runWorkflow(undefined, {}, WORKFLOW, snippet);
  const expected = cases.map((c, i) => i === cases.length - 1);
  assert.deepEqual(r.snip, [expected, expected]);
  // the two skips of run() ask for it
  const lines = lf(fs.readFileSync(WORKFLOW, 'utf8')).split('\n');
  for (const [stage, call] of [['spec', "self.skip_ok('spec', spec_load.get('blob'), k0)"], ['plan', "self.skip_ok('plan', self.plan.get('planBlob'), k0)"]]) {
    const own = lines.filter((l) => l.includes(`${stage}_skip = self.skip_rev('${stage}'`));
    assert.equal(own.length, 1, stage);
    assert.ok(own[0].includes(call), own[0]);
  }
});
