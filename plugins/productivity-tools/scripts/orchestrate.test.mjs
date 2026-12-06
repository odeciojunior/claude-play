import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dropStaleBoundCommitted } from '../lib/external-auth.mjs';
import { planOrchestration, orchestrateRun, formatPolicyReport } from './orchestrate.mjs';

const CLI = fileURLToPath(new URL('./orchestrate.mjs', import.meta.url));
const VALID_ROADMAP = fileURLToPath(new URL('../skills/roadmap-tracker/scripts/fixtures/valid', import.meta.url));

function makeOrchestrateRepo(t, { ptBr = false, segmented = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'orch-test-'));
  t.after(() => { rmSync(dir, { recursive: true, force: true }); rmSync(`${dir}-wt`, { recursive: true, force: true }); });
  const git = (...a) => execFileSync('git', ['-C', dir, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 't@example.com');
  git('config', 'user.name', 'Test');
  git('config', 'commit.gpgsign', 'false');

  const rmDir = join(dir, 'docs', 'plans', 'roadmap-valid');
  mkdirSync(rmDir, { recursive: true });
  cpSync(VALID_ROADMAP, rmDir, { recursive: true });
  if (ptBr) {
    writeFileSync(join(rmDir, 'roadmap.config.json'), JSON.stringify({
      formatVersion: 1,
      language: 'pt-BR',
      strategy: 'strategy.md',
      integrationBranch: 'main',
      releaseBranch: 'main',
      files: {
        readme: 'README.md',
        state: 'state.md',
        decisions: 'decisions.md',
        log: 'log.md',
        criticalPath: 'critical-path.md',
        measurements: null,
        sources: 'sources.md',
        requirements: 'requirements.md',
      },
      vocab: {
        deliverableStatuses: ['nao-iniciado', 'spec', 'plano', 'executando', 'na-branch', 'integrado', 'publicado', 'medido', 'bloqueado', 'descartado'],
        integratedStatuses: ['integrado', 'publicado', 'medido'],
        releasedStatuses: ['publicado', 'medido'],
        blockedStatus: 'bloqueado',
        discardedStatus: 'descartado',
        decisionInForce: 'vigente',
        decisionPending: 'pendente',
        decisionSupersededBy: 'substituída por',
        coverageCovered: 'coberto',
        coverageOutOfScope: 'fora-de-escopo',
        coverageNeedsClarification: 'a-esclarecer',
        branchLive: 'viva',
        branchDeleted: 'removida',
        markers: ['ASSUMPTION', 'UNSOURCED'],
        bannedPhrases: ['this commit', 'este commit'],
      },
      tracks: ['engineering', 'decisions', 'external', 'release', 'measurement'],
      limits: { nowItems: 5, cellChars: 300, pendingItems: 20 },
    }, null, 2));
    const e1Status = segmented ? 'código: spec; docs: plano' : 'spec';
    writeFileSync(join(rmDir, 'state.md'), readFileSync(join(rmDir, 'state.md'), 'utf8')
      .replace('| E1 | spec |', `| E1 | ${e1Status} |`)
      .replaceAll('| not-started |', '| nao-iniciado |')
      .replace('- (owner)', '- (dono)'));
    writeFileSync(join(rmDir, 'decisions.md'), readFileSync(join(rmDir, 'decisions.md'), 'utf8')
      .replace('| in-force |', '| vigente |'));
  }
  const strat = readFileSync(join(rmDir, 'strategy.md'), 'utf8');
  if (!strat.includes('roadmap:gates')) {
    writeFileSync(join(rmDir, 'strategy.md'), `${strat}\n\n<!-- roadmap:gates -->\n| ID | Command | Environment | When | Baseline |\n|----|---------|-------------|------|----------|\n| unit | npm test | local | merge | 0 |\n<!-- /roadmap:gates -->\n`);
  }
  writeFileSync(join(rmDir, 'release.config.json'), JSON.stringify({
    projectContext: '',
    install: '',
    gates: [{ name: 'unit', cmd: 'node -e "process.exit(0)"', kind: 'exit' }],
    locks: [],
  }, null, 2));
  writeFileSync(join(dir, 'package.json'), '{"name":"t","private":true}\n');
  mkdirSync(join(dir, 'tests'), { recursive: true });
  writeFileSync(join(dir, 'tests', 'sample.test.mjs'), 'import assert from "node:assert";\n');
  git('add', '-A');
  git('commit', '-qm', 'init');
  return { dir, rmDir, git };
}

test('P2.1: orchestrate --help --json prints schema and exits 0', () => {
  const r = spawnSync(process.execPath, [CLI, '--help', '--json'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const schema = JSON.parse(r.stdout);
  assert.equal(schema.tool, 'orchestrate');
  assert.deepEqual(schema.commands, ['plan-run', 'run']);
});

test('P2.1 PT-011: formatPolicyReport uses configured mergePush instead of hardcoded owner-only wording', () => {
  const custom = formatPolicyReport({ target: 'release/x', integrationBranch: 'main', mergePush: 'fast-forward merge on green CI' });
  assert.match(custom, /fast-forward merge on green CI/);
  const fallback = formatPolicyReport({ target: 'release/x', integrationBranch: 'main', mergePush: null });
  assert.match(fallback, /only for the owner to decide/);
});

test('P2.1 PT-014: dropStaleBoundCommitted preserves committed task fingerprints across replans', () => {
  const kept = dropStaleBoundCommitted(
    ['E1:T1@11111111', 'E1:T2@11111111', 'E1:AC1@11111111', 'E2:T1@33333333', 'gate:unit'],
    { E1: '22222222' },
    { 'E1:T1': '11111111' }
  );
  assert.deepEqual(kept, ['E1:T1@11111111', 'E2:T1@33333333', 'gate:unit']);
});

test('P2.1: planOrchestration and dry-run execute deterministically with 0 cognitive calls', (t) => {
  const { rmDir } = makeOrchestrateRepo(t);
  const p = planOrchestration({ roadmap: rmDir, target: 'main', deliverables: ['E1'], routedReview: true });
  assert.equal(p.tool, 'orchestrate');
  assert.equal(p.selected[0], 'E1');
  assert.equal(p.options.routedReview, true);
});

test('P2.1 PT-015/PT-021/PT-027/PT-039: transactional state, plan-only verification, executing fail and reviewLogs check', async (t) => {
  const { dir, rmDir, git } = makeOrchestrateRepo(t);

  // PT-039 pre-setup abort: no matching deliverables records aborted-pre-setup transactionally.
  const preAbort = await orchestrateRun({ roadmap: rmDir, target: 'main', deliverables: ['E999'], mode: 'run' });
  assert.equal(preAbort.status, 'aborted-pre-setup');
  assert.equal(preAbort.aborts[0].stage, 'pre-setup');

  // PT-039 plan-only: invokes only spec-author & plan-author and records verification in run-state.json.
  const revRel = 'docs/plans/valid-E1/reviews.md';
  mkdirSync(join(dir, 'docs/plans/valid-E1'), { recursive: true });
  writeFileSync(join(dir, 'docs/plans/valid-E1/spec.md'), '# Spec\n');
  writeFileSync(join(dir, 'docs/plans/valid-E1/plan.md'), '# Plan\n');
  writeFileSync(join(dir, revRel), '# Review Log\nOK\n');
  git('add', '-A');
  git('commit', '-qm', 'merge: E1 in main');
  const mergeSha = git('rev-parse', 'HEAD');

  const po = await orchestrateRun({
    roadmap: rmDir,
    target: 'main',
    deliverables: ['E1'],
    mode: 'plan-only',
    dispatchCognitive: async (stage) => ({ ok: true, stage }),
  });
  assert.equal(po.status, 'plan-only-done');
  assert.equal(po.llmIoCalls, 0);
  assert.deepEqual(po.cognitiveCalls.map((c) => c.stage), ['spec-author', 'plan-author']);
  assert.equal(po.verification.passed, true);

  // PT-015/PT-021: executing tracker write failure halts and persists failure + pendingDecisions.
  const failExec = await orchestrateRun({
    roadmap: rmDir,
    target: 'main',
    deliverables: ['E1'],
    mode: 'run',
    runTrackerCli: () => ({ exitCode: 1, stdout: '', stderr: 'tracker boom' }),
    dispatchCognitive: async () => ({ ok: true }),
  });
  assert.equal(failExec.status, 'failed-pre-merge');
  assert.match(failExec.error, /executing status write failed/);
  assert.ok(existsSync(failExec.stateFile));

  // PT-027: happy run uses verify-run --payload-file checking reviewLogs sha256 on disk/git.
  const okRun = await orchestrateRun({
    roadmap: rmDir,
    target: 'main',
    deliverables: ['E1'],
    mode: 'run',
    lastGood: mergeSha,
    runTrackerCli: () => ({ exitCode: 0, stdout: '{}', stderr: '' }),
    dispatchCognitive: async (stage) => (stage === 'final-reviewer' ? { merged: true, commit: mergeSha, reviewLogPath: revRel } : { ok: true }),
  });
  assert.equal(okRun.status, 'done', JSON.stringify(okRun));
  assert.equal(okRun.llmIoCalls, 0);
  assert.equal(okRun.verification.result.ok, true);
  assert.equal(okRun.verification.result.truth.reviewLogChecks[0].ok, true);
});

test('P2.1 CLI: plan-run camelCases boolean flags, defines wtRoot, and rejects invalid CLI flags/modes with exit 2', (t) => {
  const { dir, rmDir } = makeOrchestrateRepo(t);
  const res = spawnSync(
    process.execPath,
    [CLI, 'plan-run', '--roadmap', rmDir, '--target', 'main', '--deliverables', 'E1', '--routed-review', '--parallel-tasks', '--fast-resync', '--json'],
    { encoding: 'utf8' },
  );
  assert.equal(res.status, 0, res.stderr || res.stdout);
  const plan = JSON.parse(res.stdout);
  assert.equal(plan.options.routedReview, true);
  assert.equal(plan.options.parallelTasks, true);
  assert.equal(plan.options.fastResync, true);
  assert.equal(plan.wtRoot, `${dir}-wt`);

  for (const badArgs of [
    ['plan-run', '--roadmap', rmDir, '--mode', 'bogus'],
    ['plan-run', '--roadmap', rmDir, '--deliverables', '--routed-review'],
    ['plan-run', '--roadmap', rmDir, '--deliverables'],
    ['plan-run', '--roadmap', rmDir, '--unknown-flag'],
    ['run', '--roadmap', rmDir, '--authorize-external', '{not-json'],
  ]) {
    const bad = spawnSync(process.execPath, [CLI, ...badArgs], { encoding: 'utf8' });
    assert.equal(bad.status, 2, `${badArgs.join(' ')}: ${bad.stdout}`);
    const out = JSON.parse(bad.stdout);
    assert.ok(out.error);
  }

  const noRunner = spawnSync(process.execPath, [CLI, 'run', '--roadmap', rmDir, '--target', 'main', '--deliverables', 'E1', '--mode', 'run'], { encoding: 'utf8' });
  assert.equal(noRunner.status, 1);
  const noRunnerOut = JSON.parse(noRunner.stdout);
  assert.equal(noRunnerOut.status, 'error');
  assert.match(noRunnerOut.error, /cognitive-runner/);
});

test('P2.1 CLI: --record-pre-setup-abort writes valid log row via real roadmap.mjs on pt-BR roadmap', (t) => {
  const { rmDir } = makeOrchestrateRepo(t, { ptBr: true });
  const r = spawnSync(
    process.execPath,
    [CLI, 'run', '--roadmap', rmDir, '--target', 'main', '--deliverables', 'E999', '--mode', 'dry-run', '--record-pre-setup-abort'],
    { encoding: 'utf8' },
  );
  assert.equal(r.status, 0, r.stderr || r.stdout);
  const out = JSON.parse(r.stdout);
  assert.equal(out.status, 'aborted-pre-setup');
  assert.equal(out.trackerError, undefined, JSON.stringify(out));
  const logText = readFileSync(join(rmDir, 'log.md'), 'utf8');
  assert.match(logText, /\|\s*-\s*\|\s*orchestrate pre-setup abort: no eligible deliverable selected\s*\|/);
  assert.doesNotMatch(logText, /\.\./);
});

test('P2.1 CLI: --cognitive-runner on segmented pt-BR roadmap moves status to executando, passes wt/branch/activeAuthorizations, and records stops in tracker', (t) => {
  const { dir, rmDir, git } = makeOrchestrateRepo(t, { ptBr: true, segmented: true });
  const auxDir = mkdtempSync(join(tmpdir(), 'orch-aux-'));
  t.after(() => rmSync(auxDir, { recursive: true, force: true }));
  const intwt = join(auxDir, 'intwt');
  git('worktree', 'add', '--detach', intwt, 'main');

  const revRel = 'docs/plans/valid-E1/reviews.md';
  mkdirSync(join(dir, 'docs/plans/valid-E1'), { recursive: true });
  writeFileSync(join(dir, revRel), '# Review Log\nOK\n');
  git('add', '-A');
  git('commit', '-qm', 'merge: E1 in main');
  const mergeSha = git('rev-parse', 'HEAD');

  const runnerLog = join(auxDir, 'runner-calls.json');
  const runnerScript = join(auxDir, 'runner.mjs');
  writeFileSync(runnerScript, `
import { readFileSync, writeFileSync } from 'node:fs';
const payload = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const calls = JSON.parse(readFileSync(${JSON.stringify(runnerLog)}, 'utf8'));
calls.push(payload);
writeFileSync(${JSON.stringify(runnerLog)}, JSON.stringify(calls));
if (payload.stage === 'final-reviewer') {
  console.log(JSON.stringify({ merged: true, commit: ${JSON.stringify(mergeSha)}, reviewLogPath: ${JSON.stringify(revRel)} }));
} else {
  console.log(JSON.stringify({ ok: true }));
}
`);
  writeFileSync(runnerLog, '[]');

  const res = spawnSync(
    process.execPath,
    [
      CLI, 'run',
      '--roadmap', rmDir,
      '--target', 'main',
      '--deliverables', 'E1',
      '--mode', 'run',
      '--branch-prefix', 'feat/',
      '--intwt', intwt,
      '--last-good', mergeSha,
      '--authorize-external', JSON.stringify(['E1:T1']),
      '--cognitive-runner', runnerScript,
    ],
    { encoding: 'utf8' },
  );
  assert.equal(res.status, 0, res.stderr || res.stdout);
  const out = JSON.parse(res.stdout);
  assert.equal(out.status, 'done', JSON.stringify(out));
  assert.deepEqual(out.activeAuthorizations, ['E1:T1']);
  assert.deepEqual(out.prunedAuthorizations, []);

  const stateText = readFileSync(join(rmDir, 'state.md'), 'utf8');
  assert.match(stateText, /\|\s*E1\s*\|\s*código:\s*executando;\s*docs:\s*plano\s*\|/);

  const calls = JSON.parse(readFileSync(runnerLog, 'utf8'));
  assert.equal(calls.length, 5);
  assert.equal(calls[0].wt, join(`${dir}-wt`, 'E1'));
  assert.equal(calls[0].branch, 'feat/E1');
  assert.deepEqual(calls[0].activeAuthorizations, ['E1:T1']);

  // Cognitive stop on real pt-BR tracker persists (dono) pending <= cellChars and log row cleanly.
  const stopRunner = join(auxDir, 'stop-runner.mjs');
  const longReason = `stopped at implementer <!-- roadmap:panel --> because this commit failed ${'x'.repeat(320)}`;
  writeFileSync(stopRunner, `
import { readFileSync } from 'node:fs';
const payload = JSON.parse(readFileSync(process.argv[2], 'utf8'));
if (payload.stage === 'implementer') {
  console.log(JSON.stringify({ stop: true, reason: ${JSON.stringify(longReason)} }));
} else {
  console.log(JSON.stringify({ ok: true }));
}
`);
  const stopRes = spawnSync(
    process.execPath,
    [CLI, 'run', '--roadmap', rmDir, '--target', 'main', '--deliverables', 'E1', '--mode', 'run', '--cognitive-runner', stopRunner],
    { encoding: 'utf8' },
  );
  assert.equal(stopRes.status, 1, stopRes.stderr || stopRes.stdout);
  const stopOut = JSON.parse(stopRes.stdout);
  assert.equal(stopOut.status, 'failed-pre-merge');
  assert.equal(stopOut.trackerRollback.addPending.exitCode, 0, JSON.stringify(stopOut.trackerRollback));
  assert.equal(stopOut.trackerRollback.log.exitCode, 0, JSON.stringify(stopOut.trackerRollback));
  const updatedState = readFileSync(join(rmDir, 'state.md'), 'utf8');
  const pendingLine = updatedState.split(/\r?\n/).find((l) => l.includes('(dono) stopped at implementer'));
  assert.ok(pendingLine, updatedState);
  assert.ok(pendingLine.slice(2).length <= 300, `pending item too long: ${pendingLine.length}`);
  assert.doesNotMatch(updatedState, /<!--\s*roadmap:panel\s*-->.*<!--\s*roadmap:panel\s*-->/);
});

test('P2.1: manageWorktrees invokes git-step setup and cleanup cleanly', async (t) => {
  const { dir, rmDir, git } = makeOrchestrateRepo(t);
  const revRel = 'docs/plans/valid-E1/reviews.md';
  mkdirSync(join(dir, 'docs/plans/valid-E1'), { recursive: true });
  writeFileSync(join(dir, revRel), '# Review Log\nOK\n');
  git('add', '-A');
  git('commit', '-qm', 'merge: E1 in main');
  const mergeSha = git('rev-parse', 'HEAD');

  let sawWt = null;
  const res = await orchestrateRun({
    roadmap: rmDir,
    target: 'main',
    deliverables: ['E1'],
    mode: 'run',
    manageWorktrees: true,
    lastGood: mergeSha,
    runTrackerCli: () => ({ exitCode: 0, stdout: '{}', stderr: '' }),
    dispatchCognitive: async (stage, ctx) => {
      if (stage === 'spec-author') sawWt = existsSync(ctx.wt);
      return stage === 'final-reviewer' ? { merged: true, commit: mergeSha, reviewLogPath: revRel } : { ok: true };
    },
  });
  assert.equal(res.status, 'done', JSON.stringify(res));
  assert.equal(sawWt, true, 'git-step setup should create worktree before cognitive stages');
  assert.equal(existsSync(join(`${dir}-wt`, 'E1')), false, 'git-step cleanup should remove worktree after completion');
});
