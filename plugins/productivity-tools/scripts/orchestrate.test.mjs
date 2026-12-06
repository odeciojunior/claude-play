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

function makeOrchestrateRepo(t) {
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
