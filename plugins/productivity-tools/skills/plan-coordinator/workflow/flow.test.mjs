import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { AsyncLocalStorage } from 'node:async_hooks';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canon, fnv1a } from '../../../lib/plan-digest.mjs';
import { stateDigest } from '../scripts/progress.mjs';
import { registeredWorkflows } from '../../../../marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs';
import { loadPure } from '../../roadmap-release/workflow/load-pure.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const PLUGIN = join(HERE, '..', '..', '..');
const PROGRESS = join(PLUGIN, 'skills', 'plan-coordinator', 'scripts', 'progress.mjs').replace(/\\/g, '/');
const FIXTURE_PLAN = join(HERE, 'fixtures', 'two-waves', 'plan.md');
const EXTERNAL_PLAN = join(HERE, 'fixtures', 'external-step', 'plan.md');
const SRC = readFileSync(join(HERE, 'coordinator.js'), 'utf8').replace('export const meta', 'const meta');
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const runWorkflow = new AsyncFunction('args', 'agent', 'parallel', 'phase', 'log', 'budget', SRC);

const IMPL = 'productivity-tools:implementer';
const REVIEWER = 'productivity-tools:task-reviewer';
const FINAL = 'productivity-tools:final-reviewer';
const RUNNER = 'productivity-tools:script-runner';

// SYNTHETIC FIXTURE: the spec the fixture plan points to (plan-tool check needs a readable spec of the same id).
const SPEC = `# Spec FX

SYNTHETIC FIXTURE

\`\`\`json data
{
  "schema": "spec/1",
  "id": "FX",
  "title": "Duas ondas",
  "mode": "unattended",
  "acceptance": [
    { "id": "AC1", "text": "a funciona. {verify: test; evidence: node --test tests/a.test.mjs}" }
  ],
  "rulings": [],
  "needsPerson": [],
  "externalEffects": [],
  "edgeCases": []
}
\`\`\`
`;

// The test command of the gate: green unless the file check.mjs.fail exists.
const CHECK = `import { existsSync } from 'node:fs';
if (existsSync(process.argv[1] + '.fail')) { console.log('not ok 1 - new failure'); console.log('# tests 1'); console.log('# pass 0'); console.log('# fail 1'); process.exit(1); }
console.log('ok 1 - fine');
`;

const shq = (s) => "'" + String(s).replace(/'/g, "'\\''") + "'";
const GIT = ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false'];

function sh(cwd, cmd, args) {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8' });
  assert.equal(r.status, 0, `${cmd} ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
}

// A git repository in os.tmpdir() with the fixture plan, its spec and a test command, and the real `progress.mjs init --commits per-step`.
function sandbox({ plan = readFileSync(FIXTURE_PLAN, 'utf8'), commits = 'per-step', id = 'FX', dirName = 'fx', tmp = 'coordwf-' } = {}) {
  const dir = mkdtempSync(join(tmpdir(), tmp));
  const planDir = join(dir, 'docs', 'plans', dirName);
  mkdirSync(planDir, { recursive: true });
  writeFileSync(join(planDir, 'plan.md'), plan);
  writeFileSync(join(planDir, 'spec.md'), SPEC);
  writeFileSync(join(dir, 'check.mjs'), CHECK);
  sh(dir, 'git', ['init', '-q', '-b', 'main']);
  sh(dir, 'git', ['config', 'core.autocrlf', 'false']);
  sh(dir, 'git', [...GIT, 'add', '-A']);
  sh(dir, 'git', [...GIT, 'commit', '-q', '-m', 'init']);
  const planFile = join(planDir, 'plan.md');
  const init = spawnSync(process.execPath, [PROGRESS, 'init', planFile, '--commits', commits, '--json'], { cwd: dir, encoding: 'utf8' });
  assert.equal(init.status, 0, init.stderr + init.stdout);
  // plan-tool init refuses an id outside [A-Za-z0-9._-]{1,64}: the test writes the odd id into the state after init (the coordinator reads plan.id from there).
  if (id !== 'FX') { const st = JSON.parse(readFileSync(join(planDir, 'progress.json'), 'utf8')); st.plan.id = id; writeFileSync(join(planDir, 'progress.json'), JSON.stringify(st, null, 2)); }
  return {
    dir,
    planDir,
    planFile,
    stateFile: join(planDir, 'progress.json'),
    check: join(dir, 'check.mjs').replace(/\\/g, '/'),
    done: () => rmSync(dir, { recursive: true, force: true }),
  };
}

const readState = (sb) => JSON.parse(readFileSync(sb.stateFile, 'utf8'));
// The proofs prefix the way coordinator.js builds it: sanitized id (55 chars) + '_' + fnv1a(id|path).
const proofPrefix = (st, bad = /[^A-Za-z0-9._-]/g) => String(st.plan.id).replace(bad, '_').slice(0, 55) + '_' + fnv1a(String(st.plan.id) + '|' + st.plan.path);
// The shape of `progress.mjs token` (32 hex). The coordinator pads the slice nonce to the length of the run token, so a
// token built from process.pid (2 or 3 digits in a Linux container) is too short and the slices of one read differ in size.
const runToken = () => randomBytes(16).toString('hex');
const launchArgs = (sb, over = {}) => ({
  plan: sb.planFile.replace(/\\/g, '/'),
  state: sb.stateFile.replace(/\\/g, '/'),
  progress: PROGRESS,
  runToken: runToken(),
  test: `node ${shq(sb.check)}`,
  ...over,
});

// The words of a command line the way the POSIX shell reads them (single quotes, double quotes, backslash).
function tokenize(s) {
  const out = [];
  let cur = null;
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === "'") {
      const j = s.indexOf("'", i + 1);
      cur = (cur ?? '') + s.slice(i + 1, j);
      i = j + 1;
    } else if (c === '"') {
      let j = i + 1;
      let t = '';
      while (s[j] !== '"') {
        if (s[j] === '\\') j++;
        t += s[j++];
      }
      cur = (cur ?? '') + t;
      i = j + 1;
    } else if (c === '\\') {
      cur = (cur ?? '') + s[i + 1];
      i += 2;
    } else if (/\s/.test(c)) {
      if (cur !== null) out.push(cur);
      cur = null;
      i++;
    } else {
      cur = (cur ?? '') + c;
      i++;
    }
  }
  if (cur !== null) out.push(cur);
  return out;
}

// Runs a command line of the script-runner for real: `cd X && ...` chains, node and git, no shell.
function execLine(sb, cmd) {
  let cwd = sb.dir;
  let res = { exit: 0, stdout: '' };
  for (const part of cmd.split(' && ')) {
    const argv = tokenize(part);
    if (argv[0] === 'cd') {
      cwd = argv[1];
      continue;
    }
    const r = spawnSync(argv[0] === 'node' ? process.execPath : argv[0], argv.slice(1), { cwd, encoding: 'utf8' });
    res = { exit: r.status ?? -1, stdout: r.stdout };
    if (res.exit !== 0) break;
  }
  return res;
}

const resign = (o) => {
  const { digest, ...rest } = o;
  return JSON.stringify({ ...rest, digest: fnv1a(JSON.stringify(canon(rest))) });
};
// The same signed output with one character of the digest changed (the copy by the agent went wrong).
const garble = (stdout) => stdout.replace(/("digest": ?")([0-9a-f])(?=[0-9a-f]*"\s*\}\s*$)/, (_, a, c) => a + (c === '0' ? '1' : '0'));

// A simulated runtime. The script-runner really runs the commands of progress.mjs and git; the implementer writes the files of its step
// (read from the state on disk) without committing; the reviewers approve. over.impl(n, rec), over.review(rec) and over.runner(rec, res)
// change an answer. Every call is recorded with the parallel() call it ran in and the step statuses on disk at that moment.
function makeSim(sb, over = {}) {
  const als = new AsyncLocalStorage();
  const calls = [];
  let parSeq = 0;
  const statuses = () => {
    try {
      return Object.fromEntries(readState(sb).steps.map((s) => [s.n, s.status]));
    } catch {
      return {};
    }
  };
  const agent = async (prompt, o) => {
    const rec = { seq: calls.length + 1, prompt, o, par: als.getStore() ?? null, snap: statuses() };
    calls.push(rec);
    switch (o.agentType) {
      case RUNNER: {
        rec.cmd = prompt.split('\n')[1];
        const res = execLine(sb, rec.cmd);
        return (over.runner && over.runner(rec, res)) || res;
      }
      case IMPL: {
        rec.step = Number(/^T(\d+):/.exec(o.label)[1]);
        const custom = over.impl && over.impl(rec.step, rec);
        if (custom) return custom;
        const st = readState(sb).steps.find((s) => s.n === rec.step);
        const files = st.files ?? [`src/fallback${rec.step}.mjs`];
        for (const f of files) {
          mkdirSync(dirname(join(sb.dir, f)), { recursive: true });
          writeFileSync(join(sb.dir, f), `// step ${rec.step}, ${o.label}\n`);
        }
        return { status: 'DONE', summary: `T${rec.step} done: ${files.join(' ') || 'no files'}`, checks: [{ command: `node --test t${rec.step}`, output: 'ok', exit: 0 }] };
      }
      case REVIEWER:
        return (over.review && over.review(rec)) || { issues: [], headSha: 'abc', clean: true, commitsInRange: 0, spec: 'pass', quality: 'pass' };
      case FINAL:
        return (over.final && over.final(rec)) || { issues: [], headSha: 'abc', clean: true, commitsInRange: 0 };
      default:
        throw new Error(`unexpected agentType ${o.agentType}`);
    }
  };
  const parallel = (fns) => {
    const id = ++parSeq;
    return Promise.all(fns.map((f) => als.run(id, f)));
  };
  const go = (args) => runWorkflow(args, agent, parallel, () => {}, () => {}, {});
  return { calls, agent, parallel, go };
}

const withSandbox = async (fn, opts) => {
  const sb = sandbox(opts);
  try {
    await fn(sb);
  } finally {
    sb.done();
  }
};
const byAgent = (sim, type) => sim.calls.filter((c) => c.o.agentType === type);
const implOf = (sim, n) => byAgent(sim, IMPL).find((c) => c.step === n);
const runnerCmds = (sim) => byAgent(sim, RUNNER).map((c) => c.cmd);
const commitCalls = (sim) => byAgent(sim, RUNNER).filter((c) => c.o.label.startsWith('commit:'));
const labels = (calls) => calls.map((c) => c.o.label);
const commitApplies = (sim) => labels(byAgent(sim, RUNNER)).filter((l) => l.startsWith('apply:commit'));
const decodeLoad = (cmd) => JSON.parse(decodeURIComponent(/--batch '([^']*)'/.exec(cmd)[1]));
// The simulated runner runs a whole batch (commits and apply) before the hook sees it. This hook keeps the bytes the state
// has after each call; on the call of `label` it puts them back (the script wrote nothing) and answers then(rec, res).
const unwritten = (sb, label, then) => {
  let bytes = readFileSync(sb.stateFile);
  return (rec, res) => {
    if (rec.o.label !== label) { bytes = readFileSync(sb.stateFile); return undefined; }
    writeFileSync(sb.stateFile, bytes);
    return then(rec, res);
  };
};

test('whenToUse sends the session to plan-coordinator and its example carries no authorizeExternal nor answers', () => {
  const m = /^\s*whenToUse: '([^']*)',$/m.exec(SRC);
  assert.ok(m, 'meta.whenToUse not found as a single-quoted line');
  assert.match(m[1], /plan-coordinator skill/);
  assert.match(m[1], /never call(ed)? (it )?directly/i);
  assert.doesNotMatch(m[1], /authorizeExternal|answers/);
});

test('AC1: a wave is dispatched in one parallel call and a step waits for its dependency', () => withSandbox(async (sb) => {
  const sim = makeSim(sb);
  const r = await sim.go(launchArgs(sb));
  assert.equal(r.status, 'done', JSON.stringify(r));
  const [t1, t2, t3, t4] = [1, 2, 3, 4].map((n) => implOf(sim, n));
  assert.ok(t1.par !== null && t1.par === t2.par, 'T1 and T2 are in the same parallel() call');
  assert.ok(t3.par !== null && t3.par === t4.par, 'T3 and T4 are in the same parallel() call');
  assert.notEqual(t1.par, t3.par);
  assert.equal(t1.snap[1], 'launched', 'the launch is written before the implementer runs');
  assert.equal(t3.snap[1], 'pass', 'T3 starts after the pass report of T1 is written');
  assert.equal(t3.snap[3], 'launched');
  assert.equal(byAgent(sim, IMPL).length, 4, 'each step is dispatched once');
  // the routing of the state: model and effort per step, the gated step to the opus reviewer, the final review at opus/high
  assert.equal(t1.o.model, 'haiku');
  assert.equal(t2.o.model, 'sonnet');
  assert.equal(t2.o.effort, 'high');
  const reviews = byAgent(sim, REVIEWER);
  assert.equal(reviews.length, 1);
  assert.equal(reviews[0].o.model, 'opus');
  assert.equal(reviews[0].o.effort, 'medium');
  assert.match(reviews[0].prompt, /T2/);
  assert.equal(byAgent(sim, FINAL).length, 1);
  assert.equal(byAgent(sim, FINAL)[0].o.model, 'opus');
  assert.equal(byAgent(sim, FINAL)[0].o.effort, 'high');
  // the short prompt: the absolute brief, the handoff of the dependency, the fixed rules
  assert.ok(t1.prompt.includes('/docs/plans/fx/briefs/T1.md'), t1.prompt);
  assert.match(t3.prompt, /HANDOFF T1: T1 done/);
  assert.ok(t1.prompt.includes('Never commit. The orchestrator commits.'));
  assert.ok(t1.prompt.includes('- Never ask the person anything: if a decision is missing, stop and report BLOCKED with the question.'));
  const st = readState(sb);
  assert.equal(st.run.status, 'completed');
  assert.ok(st.run.baseline && st.run.baseline.exit === 0, 'the baseline is recorded');
  assert.deepEqual(st.steps.map((s) => s.status), ['pass', 'pass', 'pass', 'pass']);
}));

test('AC1: a failed T1 keeps T3 undispatched', () => withSandbox(async (sb) => {
  const sim = makeSim(sb, { impl: (n) => (n === 1 ? { status: 'BLOCKED', summary: 'cannot do it', checks: [] } : undefined) });
  const r = await sim.go(launchArgs(sb));
  assert.equal(r.status, 'stopped', JSON.stringify(r));
  assert.equal(r.stop.kind, 'ask');
  assert.equal(implOf(sim, 3), undefined, 'T3 is never dispatched');
  assert.equal(byAgent(sim, IMPL).filter((c) => c.step === 1).length, 3, 'T1 is tried 3 times, then held');
  const st = readState(sb);
  assert.equal(st.steps[0].status, 'skip-manual');
  assert.equal(st.steps[2].status, 'waiting-manual');
  assert.equal(st.steps[1].status, 'pass');
}));

test("AC1: per-step commits run in series after the wave with each step's files", () => withSandbox(async (sb) => {
  const sim = makeSim(sb);
  const r = await sim.go(launchArgs(sb));
  assert.equal(r.status, 'done', JSON.stringify(r));
  const commits = commitCalls(sim);
  assert.deepEqual(labels(commits), ['commit:w1', 'commit:w2'], 'one runner call commits the steps of a wave');
  assert.deepEqual(commits.map((c) => decodeLoad(c.cmd).steps.map((s) => s.n)), [[1, 2], [3]], 'T4 has no commit');
  assert.ok(byAgent(sim, RUNNER).every((c) => !/^T\d+:(commit|git-add|git-commit|git-log|git-head)$|^apply:commit-T/.test(c.o.label)), labels(byAgent(sim, RUNNER)).join(' '));
  // DEC-045: the verdict of T2 is written before the batch of wave 1; wave 2 owes no write before its batch, and no batch has one after it
  assert.deepEqual(commitApplies(sim), ['apply:commit-w1']);
  const verdictWrite = byAgent(sim, RUNNER).find((c) => c.o.label === 'apply:commit-w1');
  assert.equal(verdictWrite.seq, commits[0].seq - 1);
  assert.ok(verdictWrite.seq > byAgent(sim, REVIEWER)[0].seq);
  assert.deepEqual(commits.map((c) => decodeLoad(c.cmd).events), [[], []], 'no batch carries earlier events');
  for (const c of commits) {
    assert.equal(c.par, null, `${c.cmd} ran outside parallel()`);
    assert.deepEqual([c.o.model, c.o.effort, c.o.phase], ['haiku', 'low', 'Commit']);
  }
  const lastImplOfWave1 = Math.max(implOf(sim, 1).seq, implOf(sim, 2).seq, byAgent(sim, REVIEWER)[0].seq);
  assert.ok(commits[0].seq > lastImplOfWave1, 'the commits of wave 1 come after every return and the review');
  assert.ok(commits[1].seq > Math.max(implOf(sim, 3).seq, implOf(sim, 4).seq), 'the commits of wave 2 come after its returns');
  assert.deepEqual(sh(sb.dir, 'git', ['log', '--reverse', '--format=%s', '--grep', '^FX T']).split('\n').map((s) => s.split(':')[0]), ['FX T1', 'FX T2', 'FX T3'], 'one commit per step, in the order of n');
  const st = readState(sb);
  const [s1, s2, s3, s4] = st.steps;
  assert.ok(s1.sha && s2.sha && s3.sha);
  assert.notEqual(s1.sha, s2.sha);
  for (const s of [s1, s2, s3]) {
    assert.equal(sh(sb.dir, 'git', ['log', '-1', '--format=%s', s.sha]), `FX T${s.n}: ${s.title}`);
    const files = sh(sb.dir, 'git', ['show', '--name-only', '--pretty=format:', s.sha]).split(/\r?\n/).filter(Boolean).sort();
    assert.deepEqual(files, [...s.files].sort(), `commit of T${s.n} holds exactly its files`);
  }
  // T4: noCommit, no files: passes with no git add, no git commit, no commit event and a null sha
  assert.equal(s4.status, 'pass');
  assert.equal(s4.sha, null);
  assert.ok(runnerCmds(sim).every((c) => !c.includes('Conferência')), 'no git command for T4');
  assert.ok(st.history.every((h) => !(h.event === 'commit' && h.step === 4)));
}));

test('AC1: a passed step without files stops with an error that names it and asks for init --restart', () => withSandbox(async (sb) => {
  const st = readState(sb);
  delete st.steps[0].files;
  writeFileSync(sb.stateFile, JSON.stringify(st, null, 2) + '\n');
  const sim = makeSim(sb);
  const r = await sim.go(launchArgs(sb));
  assert.equal(r.status, 'error', JSON.stringify(r));
  assert.match(r.error, /T1/);
  assert.match(r.error, /init --restart/);
  assert.ok(runnerCmds(sim).every((c) => !/\b(add|commit)\b/.test(c)), 'nothing is committed blindly');
  assert.equal(readState(sb).steps[0].status, 'pass', 'the report is written before the error returns');
}));

test('AC5: a launch without plan, state or runToken stops before any agent', async () => {
  const sb = { planFile: '/p/plan.md', stateFile: '/p/progress.json', check: '/p/check.mjs' };
  for (const k of ['plan', 'state', 'runToken', 'progress']) {
    const sim = makeSim(sb);
    const r = await sim.go({ ...launchArgs(sb), [k]: undefined });
    assert.equal(r.status, 'error', k);
    assert.ok(r.error.includes(k), r.error);
    assert.equal(sim.calls.length, 0, `${k}: no agent is called`);
  }
  const sim = makeSim(sb);
  const r = await sim.go({ ...launchArgs(sb), authorizeExternal: ['plan:T3'] });
  assert.equal(r.status, 'error');
  assert.ok(r.error.includes('plan:T3@<8 hex>'), r.error);
  assert.equal(sim.calls.length, 0);
});

test('AC5: plugin.json registers coordinator-workflow', () => {
  const pj = JSON.parse(readFileSync(join(PLUGIN, '.claude-plugin', 'plugin.json'), 'utf8'));
  const rel = './skills/plan-coordinator/workflow/coordinator.js';
  assert.ok(pj.workflows.includes(rel));
  assert.ok(existsSync(join(PLUGIN, ...rel.split('/'))));
  const names = registeredWorkflows(PLUGIN, pj).map((w) => w.name);
  assert.ok(names.includes('coordinator-workflow'), names.join(','));
});

test('state divergence and plan changes stop the run', async () => {
  // a stateDigest that differs from the local one, correctly signed
  await withSandbox(async (sb) => {
    const sim = makeSim(sb, {
      runner: (rec, res) => {
        if (!/ apply /.test(rec.cmd)) return undefined;
        const o = JSON.parse(res.stdout);
        return { exit: res.exit, stdout: resign({ ...o, stateDigest: 'deadbeef' }) };
      },
    });
    const r = await sim.go(launchArgs(sb));
    assert.equal(r.status, 'stopped', JSON.stringify(r));
    assert.equal(r.stop.kind, 'state-divergence');
    assert.equal(byAgent(sim, IMPL).length, 0, 'no implementer after the divergence');
  });
  // the plan edited after init
  await withSandbox(async (sb) => {
    writeFileSync(sb.planFile, readFileSync(sb.planFile, 'utf8').replace('"title": "Módulo c"', '"title": "Módulo c2"'));
    const sim = makeSim(sb);
    const r = await sim.go(launchArgs(sb));
    assert.equal(r.status, 'stopped', JSON.stringify(r));
    assert.equal(r.stop.kind, 'plan-changed');
    assert.equal(byAgent(sim, IMPL).length, 0);
    assert.ok(runnerCmds(sim).every((c) => / read /.test(c)), 'nothing is written');
  });
  // an id outside the rule written into the plan after init: the stop asks, with the instruction
  await withSandbox(async (sb) => {
    writeFileSync(sb.planFile, readFileSync(sb.planFile, 'utf8').replace('"id": "FX",', '"id": "Plano B",'));
    const sim = makeSim(sb);
    const r = await sim.go(launchArgs(sb));
    assert.equal(r.status, 'stopped', JSON.stringify(r));
    assert.equal(r.stop.kind, 'ask');
    assert.match(r.stop.question, /id-invalid.*renomeie o id em plan\.md e spec\.md.*init --restart/);
    assert.equal(byAgent(sim, IMPL).length, 0);
  });
  // an output copied with one character changed: the read repeats
  await withSandbox(async (sb) => {
    let first = true;
    const sim = makeSim(sb, { runner: (rec, res) => { if (first && / read /.test(rec.cmd)) { first = false; return { exit: res.exit, stdout: garble(res.stdout) }; } return undefined; } });
    const r = await sim.go(launchArgs(sb));
    assert.equal(r.status, 'done', JSON.stringify(r));
    const readLabels = byAgent(sim, RUNNER).filter((c) => / read /.test(c.cmd)).map((c) => c.o.label);
    assert.deepEqual(readLabels.slice(0, 2), ['read-slice0', 'read-slice0-retry2'], 'only the slice that came back wrong is repeated');
    assert.equal(readLabels.filter((l) => /retry/.test(l)).length, 1, 'the read is repeated once');
    assert.ok(readLabels.slice(2).every((l, k) => l === `read-slice${k + 1}`), 'the other slices are read once each');
  });
  // a write whose output was copied wrong: a new read, and the batch that already landed is not written twice
  await withSandbox(async (sb) => {
    let first = true;
    const sim = makeSim(sb, { runner: (rec, res) => { if (first && / apply /.test(rec.cmd)) { first = false; return { exit: res.exit, stdout: garble(res.stdout) }; } return undefined; } });
    const r = await sim.go(launchArgs(sb));
    assert.equal(r.status, 'done', JSON.stringify(r));
    const st = readState(sb);
    assert.equal(st.history.filter((h) => h.event === 'launch' && h.steps && h.steps[0] === 1).length, 1, 'the launch batch is written once');
    assert.ok(runnerCmds(sim).some((c) => / read /.test(c) && c !== runnerCmds(sim)[0]), 'a new read confirms the write');
  });
});

// ---- T6: authorization bound to the plan digest, resume after a kill without repeating an effect

const withExternal = (fn) => withSandbox(fn, { plan: readFileSync(EXTERNAL_PLAN, 'utf8') });
const preLaunch = (sim) => byAgent(sim, REVIEWER).filter((c) => /T3:prelaunch/.test(c.o.label));
// An implementer that did its work (the files of its step are on disk) and then died before returning.
const dieAfterWriting = (sb, n) => {
  const st = readState(sb).steps.find((s) => s.n === n);
  for (const f of st.files) {
    mkdirSync(dirname(join(sb.dir, f)), { recursive: true });
    writeFileSync(join(sb.dir, f), `// step ${n}, written before the kill\n`);
  }
  throw new Error('killed');
};

test('AC2: an external step stops before its implementer and returns the item to authorize', () => withExternal(async (sb) => {
  const digest = readState(sb).plan.digest;
  const sim = makeSim(sb);
  const r = await sim.go(launchArgs(sb, { authorizeExternal: undefined }));
  assert.equal(r.status, 'stopped', JSON.stringify(r));
  assert.equal(r.stop.kind, 'authorize');
  assert.deepEqual(r.stop.items, [{ item: `plan:T3@${digest}`, step: 3, title: 'Módulo c' }]);
  assert.equal(preLaunch(sim).length, 1, 'the pre-launch review of T3 ran');
  assert.equal(preLaunch(sim)[0].o.model, 'opus');
  assert.equal(preLaunch(sim)[0].o.effort, 'medium');
  assert.equal(implOf(sim, 3), undefined, 'the implementer of T3 is never called');
  assert.equal(implOf(sim, 4), undefined, 'nothing of the stopped wave is dispatched');
  for (const k of ['authorizeExternal', 'answers', 'runToken']) assert.ok(!(k in r.resumeArgs), `resumeArgs has no ${k}`);
  assert.equal(r.resumeArgs.plan, launchArgs(sb).plan);
  assert.equal(r.resumeArgs.state, launchArgs(sb).state);
  // the stop is written before the return: the review is on disk, the authorization is not
  const st = readState(sb);
  assert.equal(st.steps[2].preLaunchReview, 'pass');
  assert.equal(st.steps[2].authorized, null);
  assert.equal(st.steps[2].status, 'pending');
  // the resume with the item runs T3 once
  const sim2 = makeSim(sb);
  const r2 = await sim2.go(launchArgs(sb, { authorizeExternal: [r.stop.items[0].item] }));
  assert.equal(r2.status, 'done', JSON.stringify(r2));
  assert.equal(byAgent(sim2, IMPL).filter((c) => c.step === 3).length, 1, 'T3 is launched once');
  assert.equal(preLaunch(sim2).length, 0, 'the review that passed is not repeated');
  assert.match(implOf(sim2, 3).prompt, /external and the owner authorized it/);
  assert.equal(implOf(sim2, 3).snap[3], 'launched');
  const st2 = readState(sb);
  assert.ok(st2.steps[2].authorized, 'the authorization is recorded');
  assert.deepEqual(st2.steps.map((s) => s.status), ['pass', 'pass', 'pass', 'pass']);
}));

test('AC2: an authorization bound to another plan digest does not count', () => withExternal(async (sb) => {
  const digest = readState(sb).plan.digest;
  const other = digest === '00000000' ? '11111111' : '00000000';
  const sim = makeSim(sb);
  const r = await sim.go(launchArgs(sb, { authorizeExternal: [`plan:T3@${other}`] }));
  assert.equal(r.status, 'stopped', JSON.stringify(r));
  assert.equal(r.stop.kind, 'authorize');
  assert.equal(r.stop.items[0].item, `plan:T3@${digest}`);
  assert.equal(implOf(sim, 3), undefined, 'T3 is not dispatched');
  assert.equal(readState(sb).steps[2].authorized, null);
}));

test('AC3: a relaunch after a kill skips passed steps and asks about a launched external step', () => withExternal(async (sb) => {
  const item = `plan:T3@${readState(sb).plan.digest}`;
  // the run dies inside the implementer of the authorized external step
  const sim = makeSim(sb, { impl: (n) => (n === 3 ? dieAfterWriting(sb, 3) : undefined) });
  await assert.rejects(sim.go(launchArgs(sb, { authorizeExternal: [item] })), /killed/);
  const dead = readState(sb);
  assert.equal(dead.steps[2].status, 'launched');
  assert.ok(dead.steps[2].authorized);
  assert.equal(dead.steps[0].status, 'pass');
  // relaunch with the same state and another token: the effect is not repeated
  const sim2 = makeSim(sb);
  const r2 = await sim2.go(launchArgs(sb));
  assert.equal(r2.status, 'stopped', JSON.stringify(r2));
  assert.equal(r2.stop.kind, 'ask');
  assert.ok(r2.stop.manual.some((m) => m.step === 3), 'the question is about T3');
  assert.deepEqual(byAgent(sim2, IMPL).map((c) => c.step), [4], 'T1, T2 and T3 are not dispatched again; only the common T4 comes back');
  assert.equal(preLaunch(sim2).length, 0);
  const mid = readState(sb);
  assert.equal(mid.steps[2].status, 'stopped');
  assert.equal(mid.manual.filter((m) => m.open && m.step === 3).length, 1);
  // the person says it is done: T3 closes, is committed and the run ends
  const sim3 = makeSim(sb);
  const r3 = await sim3.go(launchArgs(sb, { answers: [{ type: 'answer', step: 3, value: 'done' }] }));
  assert.equal(r3.status, 'done', JSON.stringify(r3));
  assert.equal(byAgent(sim3, IMPL).length, 0, 'no implementer on the third call');
  const end = readState(sb);
  assert.deepEqual(end.steps.map((s) => s.status), ['pass', 'pass', 'pass', 'pass']);
  assert.ok(end.steps[2].sha, 'T3 is committed');
  assert.equal(sh(sb.dir, 'git', ['log', '-1', '--format=%s', end.steps[2].sha]), 'FX T3: Módulo c');
}));

test('AC3: a relaunch after a kill in a common step relaunches only that step', () => withSandbox(async (sb) => {
  // T2 is reviewed, the review finds a defect and the fix round dies inside the implementer of T2
  let reviews = 0;
  let impls2 = 0;
  const defect = { issues: [{ severity: 'important', category: 'defeito', description: 'b is wrong', file: 'src/b.mjs' }], headSha: 'abc', clean: false, commitsInRange: 0, spec: 'fail', quality: 'pass' };
  const sim = makeSim(sb, {
    review: () => (++reviews === 1 ? defect : undefined),
    impl: (n) => (n === 2 && ++impls2 === 2 ? dieAfterWriting(sb, 2) : undefined),
  });
  await assert.rejects(sim.go(launchArgs(sb)), /killed/);
  const dead = readState(sb);
  assert.equal(dead.steps[1].status, 'launched');
  assert.equal(dead.steps[0].status, 'pass');
  // the relaunch: only T2 of wave 1 comes back
  const sim2 = makeSim(sb);
  const r2 = await sim2.go(launchArgs(sb));
  assert.equal(r2.status, 'done', JSON.stringify(r2));
  const impls = byAgent(sim2, IMPL);
  assert.deepEqual(impls.filter((c) => c.step <= 2).map((c) => c.step), [2], 'only T2 is dispatched again');
  assert.equal(impls.find((c) => c.step === 2).snap[2], 'launched');
  assert.deepEqual(readState(sb).steps.map((s) => s.status), ['pass', 'pass', 'pass', 'pass']);
}));

test('AC5: the skill launches coordinator-workflow by name', () => {
  const skill = readFileSync(join(PLUGIN, 'skills', 'plan-coordinator', 'SKILL.md'), 'utf8').replace(/\r\n/g, '\n');
  assert.ok(skill.includes('productivity-tools:coordinator-workflow'));
  const fm = skill.match(/^---\n([\s\S]*?)\n---\n/)[1];
  assert.ok(!/^allowed-tools:/m.test(fm), 'no allowed-tools');
  assert.ok(!/^disable-model-invocation:/m.test(fm), 'no disable-model-invocation');
  const DESCRIPTION = 'description: "Use when executing a multi-step implementation plan from docs/plans/<topic>/plan.md with subagents and you want per-step model-tier routing (haiku/sonnet/opus by complexity), conflict-free parallel waves, and a persistent state file that survives compaction, or when resuming such a plan from that state. The orchestrator approves its own Execution Map, without human map approval. Not for ad-hoc plans without a data block (adopt them with plan-writer first)."';
  assert.ok(fm.split('\n').includes(DESCRIPTION), 'description is unchanged');
  const lines = skill.split('\n').filter((l) => l.includes('scriptPath'));
  assert.ok(lines.length > 0, 'the fallback by scriptPath is described');
  for (const l of lines) {
    assert.ok(/unknown|not found/.test(l), `scriptPath line names the unknown/not found condition: ${l}`);
    assert.ok(l.includes('--add-dir'), `scriptPath line cites --add-dir: ${l}`);
  }
});

test('AC3: a relaunch in wave 2 keeps a file shared with a committed wave-1 step under the step that owns the commit', () => withSandbox(async (sb) => {
  // T3 also modifies src/a.mjs, which T1 committed in wave 1; the run dies inside T3 after it wrote its files
  const sim = makeSim(sb, { impl: (n) => (n === 3 ? dieAfterWriting(sb, 3) : undefined) });
  await assert.rejects(sim.go(launchArgs(sb)), /killed/);
  const dead = readState(sb);
  assert.ok(dead.steps[0].sha, 'T1 is committed before the kill');
  assert.equal(dead.steps[2].status, 'launched');
  const sim2 = makeSim(sb);
  const r2 = await sim2.go(launchArgs(sb));
  assert.equal(r2.status, 'done', JSON.stringify(r2));
  const end = readState(sb);
  assert.equal(sh(sb.dir, 'git', ['log', '-1', '--format=%s', end.steps[0].sha]), 'FX T1: ' + end.steps[0].title);
  assert.equal(sh(sb.dir, 'git', ['log', '-1', '--format=%s', end.steps[2].sha]), 'FX T3: ' + end.steps[2].title);
  assert.equal(sh(sb.dir, 'git', ['log', '--format=%s', '--grep', '^FX T1:']).split('\n').length, 1, 'T1 is not recommitted');
}, { plan: readFileSync(FIXTURE_PLAN, 'utf8').replace('"files": { "create": ["src/c.mjs"], "modify": [], "test": ["tests/c.test.mjs"] }', '"files": { "create": [], "modify": ["src/a.mjs"], "test": ["tests/c.test.mjs"] }') }));

test('AC3: a kill after git commit and before its commit event resumes by finding the existing commit', () => withSandbox(async (sb) => {
  const sim = makeSim(sb, { runner: unwritten(sb, 'commit:w1', () => { throw new Error('killed after the commit') }) });
  await assert.rejects(sim.go(launchArgs(sb)), /killed/);
  const dead = readState(sb);
  assert.equal(dead.steps[0].status, 'pass');
  assert.ok(!dead.steps[0].sha, 'the event was never flushed');
  assert.equal(sh(sb.dir, 'git', ['log', '--format=%s', '--grep', '^FX T1:']).split('\n').length, 1, 'the commit of T1 was made before the kill');
  const sim2 = makeSim(sb);
  const r2 = await sim2.go(launchArgs(sb));
  assert.equal(r2.status, 'done', JSON.stringify(r2));
  const end = readState(sb);
  assert.equal(sh(sb.dir, 'git', ['log', '-1', '--format=%s', end.steps[0].sha]), 'FX T1: ' + end.steps[0].title);
  assert.equal(sh(sb.dir, 'git', ['log', '--format=%s', '--grep', '^FX T1:']).split('\n').length, 1, 'T1 is committed once');
}));

// ---- E12: every command the agent runs stays under CMD_CAP (Git Bash cuts a bash -c string at 8186 characters)
// A plan of N independent steps in one wave, built from the fixture (prose headings and data block).
function widePlan(n) {
  const text = readFileSync(FIXTURE_PLAN, 'utf8').replace(/\r\n/g, '\n');
  const i = text.indexOf('```json data\n');
  const j = text.indexOf('\n```', i + 13);
  const data = JSON.parse(text.slice(i + 13, j));
  const tpl = data.tasks[0];
  data.tasks = Array.from({ length: n }, (_, k) => ({ ...tpl, n: k + 1, title: `Módulo ${k + 1}`, files: { create: [`src/m${k + 1}.mjs`], modify: [], test: [`tests/m${k + 1}.test.mjs`] }, produces: [], covers: k === 0 ? ['AC1'] : [] }));
  data.id = 'FX';
  const prose = ['# Plano FX -- Largo', '', 'SYNTHETIC FIXTURE', '', `Onda 1: T1 a T${n}, sem dependências.`, '', '## Tarefas', '',
    ...data.tasks.flatMap((t) => [`### Tarefa ${t.n}: ${t.title}`, '', `Escrever o teste de \`m${t.n}\`, ver falhar, implementar, ver passar.`, ''])];
  return prose.join('\n') + '\n## Bloco de dados\n\n```json data\n' + JSON.stringify(data, null, 2) + '\n```\n';
}
const longSummary = (n) => Array.from({ length: 5 }, (_, k) => `line ${k + 1} of T${n}: ` + 'ç'.repeat(80)).join('\n');
// The implementer of these tests writes the files of its step (a declared file never written stops the commit) and answers with `summary`.
const writingImpl = (sb, summary) => (n) => {
  for (const f of readState(sb).steps.find((s) => s.n === n).files ?? []) {
    mkdirSync(dirname(join(sb.dir, f)), { recursive: true });
    writeFileSync(join(sb.dir, f), `// step ${n}\n`);
  }
  return { status: 'DONE', summary: summary(n), checks: [{ command: 'x', output: 'ok', exit: 0 }] };
};
const applyCmds = (sim) => runnerCmds(sim).filter((c) => / apply /.test(c));
const decodeEvents = (cmd) => JSON.parse(decodeURIComponent(/--events '([^']*)'/.exec(cmd)[1]));

test('E12: a wave (4 steps at most) with long accented reports applies them in chunks of at most 6000 characters, once and in order', () => withSandbox(async (sb) => {
  const sim = makeSim(sb, { impl: writingImpl(sb, longSummary) });
  const r = await sim.go(launchArgs(sb));
  assert.equal(r.status, 'done', JSON.stringify(r));
  const cmds = applyCmds(sim);
  assert.ok(runnerCmds(sim).every((c) => c.length <= 6000), 'no command above 6000: ' + runnerCmds(sim).map((c) => c.length).sort((a, b) => b - a).slice(0, 3));
  const reportChunks = cmds.map(decodeEvents).filter((p) => p.events.some((e) => e.type === 'report' && e.value === 'pass'));
  assert.ok(reportChunks.length >= 2, 'the reports needed more than one chunk: ' + reportChunks.length);
  const order = reportChunks.flatMap((p) => p.events.filter((e) => e.type === 'report').map((e) => e.step));
  assert.deepEqual(order, [1, 2, 3, 4, 5, 6, 7], 'each report applied once, in order');
  // each chunk starts from the digest the previous one left on disk
  const history = readState(sb).history.filter((h) => h.event === 'report').map((h) => h.step);
  assert.deepEqual(history, [1, 2, 3, 4, 5, 6, 7]);
  const st = readState(sb);
  assert.equal(st.run.status, 'completed');
  assert.ok(st.steps.every((s) => s.status === 'pass'));
  console.log('# chunk sizes of the reports:', cmds.map((c) => c.length).join(','));
}, { plan: widePlan(7) }));

test('E12: a chunk that fails stops the next chunks and writes nothing of itself', () => withSandbox(async (sb) => {
  let seen = 0;
  let refused = null;
  const sim = makeSim(sb, {
    impl: writingImpl(sb, longSummary),
    runner: (rec, res) => {
      if (!/ apply /.test(rec.cmd) || !decodeEvents(rec.cmd).events.some((e) => e.type === 'report')) return undefined;
      if (++seen === 2) { refused = rec.cmd; const o = JSON.parse(res.stdout); return { exit: 1, stdout: resign({ ...o, ok: false, code: 'wrong-status' }) }; }
      return undefined;
    },
  });
  const r = await sim.go(launchArgs(sb));
  assert.equal(r.status, 'error', JSON.stringify(r));
  assert.match(r.error, /refused the events/);
  assert.equal(seen, 2, 'the chunks after the failed one are not sent');
  assert.equal(applyCmds(sim).at(-1), refused, 'no apply after the refused chunk');
  assert.equal(readState(sb).history.filter((h) => h.event === 'report').length, 2, 'only the first chunk (2 reports) is on disk');
}, { plan: widePlan(7) }));

test('E12: a single event whose command alone is above the cap fails before any apply is dispatched', () => withSandbox(async (sb) => {
  const sim = makeSim(sb, { impl: writingImpl(sb, () => '漢'.repeat(600)) });
  const r = await sim.go(launchArgs(sb));
  assert.equal(r.status, 'error', JSON.stringify(r));
  assert.match(r.error, /single event.*above the limit of 6000.*not dispatched/);
  assert.ok(runnerCmds(sim).every((c) => c.length <= 6000));
  assert.equal(readState(sb).steps[0].status, 'launched', 'nothing of the reports was written');
}));

test('E12: a state of many steps is read in signed slices and the run uses all of it', () => withSandbox(async (sb) => {
  const sim = makeSim(sb, { impl: writingImpl(sb, longSummary) });
  const r = await sim.go(launchArgs(sb));
  assert.equal(r.status, 'done', JSON.stringify(r));
  assert.equal(readState(sb).steps.length, 40);
  // a new run over the big finished state reads it in slices and sees every step
  const sim2 = makeSim(sb);
  const r2 = await sim2.go(launchArgs(sb));
  assert.equal(r2.status, 'done', JSON.stringify(r2));
  const reads = runnerCmds(sim2).filter((c) => / read /.test(c));
  assert.ok(reads.some((c) => / --slice 1 /.test(c)), 'a second slice was read: ' + reads.length);
  assert.ok(reads.every((c) => !/ --page /.test(c)), 'no read by pages');
  assert.ok(runnerCmds(sim2).every((c) => c.length <= 6000));
  assert.equal(byAgent(sim2, IMPL).length, 0, 'every step is seen as passed');
}, { plan: widePlan(40) }));

test('2.0.1 AC1: a red baseline stops before any implementer and unblock accepts it', () => withSandbox(async (sb) => {
  writeFileSync(sb.check + '.fail', '');
  const sim = makeSim(sb);
  const r = await sim.go(launchArgs(sb));
  assert.equal(r.status, 'stopped', JSON.stringify(r));
  assert.equal(r.stop.kind, 'ask');
  assert.match(r.stop.question, /exited 1/);
  assert.ok(r.stop.question.includes('check.mjs'), r.stop.question);
  assert.match(r.stop.question, /answer unblock to accept this baseline/);
  assert.match(r.stop.question, /progress\.mjs init <plan> --restart \(nothing has launched yet\)/);
  assert.doesNotMatch(r.stop.question, /relaunch/);
  assert.equal(byAgent(sim, IMPL).length, 0);
  const st = readState(sb);
  assert.equal(st.run.status, 'blocked');
  assert.equal(st.run.baseline.exit, 1);
  assert.deepEqual(st.run.baseline.failedNames, ['new failure']);
  const sim2 = makeSim(sb);
  const r2 = await sim2.go(launchArgs(sb, { answers: [{ event: 'unblock' }] }));
  assert.equal(r2.status, 'done', JSON.stringify(r2));
  assert.ok(sim2.calls.every((c) => c.o.label !== 'baseline'));
  assert.equal(byAgent(sim2, IMPL).length, 4);
}));

test('2.0.1 AC1: a baseline that runs 0 tests stops before any implementer', () => withSandbox(async (sb) => {
  const empty = join(sb.dir, 'empty.mjs');
  writeFileSync(empty, "console.log('TAP version 13'); console.log('# tests 0'); console.log('# pass 0');\n");
  const sim = makeSim(sb);
  const r = await sim.go(launchArgs(sb, { test: `node ${shq(empty.replace(/\\/g, '/'))}` }));
  assert.equal(r.status, 'stopped', JSON.stringify(r));
  assert.equal(r.stop.kind, 'ask');
  assert.match(r.stop.question, /executed 0 tests/);
  assert.equal(byAgent(sim, IMPL).length, 0);
  assert.equal(readState(sb).run.baseline.exit, 0);
}));

test('E32: a review-owed step resumed without its report tells the reviewer it was resumed', () => withSandbox(async (sb) => {
  const sim = makeSim(sb, { review: () => { throw new Error('killed in review'); } });
  await assert.rejects(sim.go(launchArgs(sb)), /killed/);
  assert.ok(readState(sb).steps.some((s) => s.status === 'review-owed'), 'a step is review-owed after the kill');
  const sim2 = makeSim(sb);
  const r2 = await sim2.go(launchArgs(sb));
  assert.equal(r2.status, 'done', JSON.stringify(r2));
  const first = byAgent(sim2, REVIEWER).find((c) => /^T\d+:review1$/.test(c.o.label));
  assert.ok(first, 'a review1 is dispatched on the resume');
  assert.match(first.prompt, /resumed from a previous run/);
  assert.doesNotMatch(first.prompt, /Summary: \(no summary\)/);
  // without a resume the reviewer still gets the implementer summary
  await withSandbox(async (sb2) => {
    const sim3 = makeSim(sb2);
    await sim3.go(launchArgs(sb2));
    const rv = byAgent(sim3, REVIEWER)[0];
    assert.match(rv.prompt, /Summary: T2 done/);
    assert.doesNotMatch(rv.prompt, /resumed from a previous run/);
  });
}));

test('E41 T3 N1: a git status with exit 0 and null stdout is a handled error, never a step done with a sha and no commit', async () => {
  // null stdout, then a line that is not JSON (E72 C1)
  for (const stdout of [null, 'not a JSON line']) {
    await withSandbox(async (sb) => {
      let hit = false;
      const sim = makeSim(sb, { runner: unwritten(sb, 'commit:w1', () => { hit = true; return { exit: 0, stdout }; }) });
      const r = await sim.go(launchArgs(sb));
      assert.ok(hit, 'the commit call of T1 ran');
      assert.notEqual(r.status, 'done', JSON.stringify(r));
      assert.match(r.error, /T1 failed at stage output/);
      assert.ok(!readState(sb).steps[0].sha, 'no sha is recorded');
    });
  }
});

test('E41 T3: a plan id of 200 characters gives a --task-prefix that capture.mjs accepts, and done prunes', () => {
  const id = 'P'.repeat(200);
  return withSandbox(async (sb) => {
    const sim = makeSim(sb);
    const r = await sim.go(launchArgs(sb));
    assert.equal(r.status, 'done', JSON.stringify(r));
    const prune = byAgent(sim, RUNNER).filter((c) => /capture\.mjs" prune --task-prefix /.test(c.cmd));
    assert.equal(prune.length, 1);
    const t = tokenize(prune[0].cmd);
    assert.match(t[t.indexOf('--task-prefix') + 1], /^[A-Za-z0-9._-]{1,128}$/);
    for (const c of byAgent(sim, IMPL)) {
      const line = c.prompt.split('\n').find((l) => l.startsWith('CAPTURE:'));
      const w = tokenize(line);
      assert.match(w[w.indexOf('--nonce') + 1].replace(/<k>$/, 'k'), /^[A-Za-z0-9:._@-]{1,160}$/);
      assert.ok((w[w.indexOf('--task') + 1] + '-').startsWith(t[t.indexOf('--task-prefix') + 1]));
    }
  }, { id });
});

test('E41 T3: two plan ids of 200 characters with the same first 64 get different 64-character prefixes', async () => {
  const prefixOf = async (id) => {
    let p = null;
    await withSandbox(async (sb) => {
      const sim = makeSim(sb);
      assert.equal((await sim.go(launchArgs(sb))).status, 'done');
      const t = tokenize(byAgent(sim, RUNNER).find((c) => /capture\.mjs" prune /.test(c.cmd)).cmd);
      p = t[t.indexOf('--task-prefix') + 1];
    }, { id });
    return p;
  };
  const a = await prefixOf('P'.repeat(199) + 'A');
  const b = await prefixOf('P'.repeat(199) + 'B');
  assert.notEqual(a, b);
  for (const p of [a, b]) assert.match(p, /^P{55}_[0-9a-f]{8}-$/);
});

// The review-package.mjs commands of a prompt line, with the quoting of shq undone (roots here have no apostrophe).
const packagesOf = (text) => [...text.matchAll(/node "[^"]*\/scripts\/review-package\.mjs" '([^']*)' (\S+) (\S+) '([^']*)'((?: -- (?:'[^']*' ?)+)?)/g)]
  .map((m) => ({ root: m[1], base: m[2], tip: m[3], out: m[4], files: m[5].trim() }));

test('B2 T5: the implementer prompt carries the CAPTURE line, the final review packs the diff and done prunes the captures', () => withSandbox(async (sb) => {
  const sim = makeSim(sb);
  const r = await sim.go(launchArgs(sb));
  assert.equal(r.status, 'done', JSON.stringify(r));
  const id = proofPrefix(readState(sb));
  const t1 = implOf(sim, 1);
  assert.match(t1.prompt, /^CAPTURE: node "[^"]*\/scripts\/capture\.mjs" run --nonce [^\s:]+:[^\s:]+:T1:<k> --task [^\s]+-T1 --cwd '[^']+' --brief -- <command>$/m);
  assert.ok(t1.prompt.includes(`:${id}:T1:<k> --task ${id}-T1 --cwd '`), t1.prompt);
  const fin = byAgent(sim, FINAL)[0].prompt;
  const diff = fin.split('\n').find((l) => l.startsWith('Diff:'));
  assert.match(diff, /review-package\.mjs/);
  assert.match(diff, / HEAD /);
  const pk = packagesOf(diff);
  assert.equal(pk.length, 1, 'per-step commits and no noCommit file: no worktree package: ' + diff);
  assert.equal(pk[0].tip, 'HEAD');
  assert.equal(pk[0].out, `${pk[0].root}/.pt-review/${id}-final.txt`, diff);
  assert.ok(diff.includes('ls-files --others --exclude-standard (read each listed file)'), diff);
  const prune = byAgent(sim, RUNNER).filter((c) => /capture\.mjs" prune --task-prefix /.test(c.cmd));
  assert.equal(prune.length, 1);
  assert.ok(prune[0].cmd.includes(`--task-prefix '${id}-'`) || prune[0].cmd.includes(`--task-prefix ${id}-`), prune[0].cmd);
  assert.ok(prune[0].seq > byAgent(sim, FINAL)[0].seq, 'prune comes after the final review');
}));

test('B2 T5: a failed prune keeps status done', () => withSandbox(async (sb) => {
  const sim = makeSim(sb, { runner: (rec) => (/ prune /.test(rec.cmd) ? { exit: 1, stdout: 'boom' } : undefined) });
  const r = await sim.go(launchArgs(sb));
  assert.equal(r.status, 'done', JSON.stringify(r));
}));

test('B2 T5: with commits none the final review also asks for the worktree diff', () => withSandbox(async (sb) => {
  const sim = makeSim(sb);
  const r = await sim.go(launchArgs(sb));
  assert.equal(r.status, 'done', JSON.stringify(r));
  const diff = byAgent(sim, FINAL)[0].prompt.split('\n').find((l) => l.startsWith('Diff:'));
  const id = proofPrefix(readState(sb));
  const wt = packagesOf(diff)[1];
  assert.ok(wt, diff);
  assert.deepEqual([wt.base, wt.tip, wt.out], ['HEAD', 'WORKTREE', `${wt.root}/.pt-review/${id}-worktree.txt`]);
  assert.equal(wt.files, '', 'commits none: no pathspec');
  assert.ok(diff.includes('ls-files --others --exclude-standard'), diff);
}, { commits: 'none' }));

// Runs the fixture plan to done with the given plan id and folder; returns the --task-prefix of the prune and the final-review Diff line.
const runIds = async (id, dirName) => {
  let out = null;
  await withSandbox(async (sb) => {
    const sim = makeSim(sb);
    const r = await sim.go(launchArgs(sb));
    assert.equal(r.status, 'done', JSON.stringify(r));
    const t = tokenize(byAgent(sim, RUNNER).find((c) => /capture\.mjs" prune /.test(c.cmd)).cmd);
    out = { prefix: t[t.indexOf('--task-prefix') + 1], diff: byAgent(sim, FINAL)[0].prompt.split('\n').find((l) => l.startsWith('Diff:')), state: readState(sb) };
  }, { id, dirName });
  return out;
};

test('E41 prefix: ids that collide after sanitizing ("Plano B", "Plano_B") get different prefixes', async () => {
  const a = await runIds('Plano B', 'fx');
  const b = await runIds('Plano_B', 'fx');
  assert.notEqual(a.prefix, b.prefix);
  assert.equal(a.prefix, proofPrefix(a.state) + '-');
});

test('E41 prefix: two plans with the same id in different paths get different prefixes', async () => {
  const a = await runIds('E41', 'plano-b1');
  const b = await runIds('E41', 'plano-b2');
  assert.notEqual(a.state.plan.path, b.state.plan.path);
  assert.notEqual(a.prefix, b.prefix);
});

test('E41 prefix: an id with $x or ../ never reaches the Diff line and the review path stays inside .pt-review/', async () => {
  const r = await runIds('../$x', 'fx');
  assert.ok(!r.diff.includes('$x'), r.diff);
  assert.ok(!r.diff.includes('../'), r.diff);
  const m = /\/\.pt-review\/([^']*)'/.exec(r.diff);
  assert.ok(m, r.diff);
  assert.match(m[1], /^[A-Za-z0-9._-]+-final\.txt$/);
  assert.ok(m[1].startsWith(proofPrefix(r.state)), m[1]);
});

test('E41 prefix: a resume with the same state and a new runToken keeps the prefix', () => withSandbox(async (sb) => {
  const sim = makeSim(sb, { impl: (n) => (n === 2 ? dieAfterWriting(sb, 2) : undefined) });
  await assert.rejects(sim.go(launchArgs(sb)), /killed/);
  const first = byAgent(sim, IMPL).map((c) => c.prompt.split('\n').find((l) => l.startsWith('CAPTURE:'))).map((l) => tokenize(l)).map((w) => w[w.indexOf('--task') + 1].replace(/-T\d+$/, ''));
  const sim2 = makeSim(sb);
  const r2 = await sim2.go(launchArgs(sb));
  assert.equal(r2.status, 'done', JSON.stringify(r2));
  const t = tokenize(byAgent(sim2, RUNNER).find((c) => /capture\.mjs" prune /.test(c.cmd)).cmd);
  const prefix = t[t.indexOf('--task-prefix') + 1];
  assert.ok(first.length > 0);
  for (const f of first) assert.equal(f + '-', prefix);
  assert.equal(prefix, proofPrefix(readState(sb)) + '-');
}));

test('coordinator.js stays within the 2.13.0 budget of 95000 LF characters (R14, DEC-044)', () => {
  const size = readFileSync(join(HERE, 'coordinator.js'), 'utf8').replace(/\r\n/g, '\n').length;
  assert.ok(size <= 95000, `coordinator.js has ${size} LF characters`);
});

test('P2.2 PT-005: coordinator implementer prompt enforces single simple command per Bash call (no cd/&&)', () => {
  assert.match(SRC, /One simple command per Bash call \(no cd, &&, \|\| or ; outside quotes\)/);
});

// ---- E72: one script commits a step and prints one JSON line
const COMMIT_STEP = join(PLUGIN, 'skills', 'plan-coordinator', 'scripts', 'commit-step.mjs');
const commitStep = (sb, files, subject = 'FX T1: passo', grep = '^FX T1:') => {
  const r = spawnSync(process.execPath, [COMMIT_STEP, '--root', sb.dir, '--subject', subject, '--grep', grep, '--', ...files], { encoding: 'utf8' });
  return { exit: r.status, out: r.stdout.trim() === '' ? null : JSON.parse(r.stdout), stderr: r.stderr };
};
const put = (sb, f, text) => { mkdirSync(dirname(join(sb.dir, f)), { recursive: true }); writeFileSync(join(sb.dir, f), text); };
const commitAll = (sb, files, subject) => { sh(sb.dir, 'git', ['add', '--', ...files]); sh(sb.dir, 'git', [...GIT, 'commit', '-q', '-m', subject, '--', ...files]); };
const countCommits = (sb) => Number(sh(sb.dir, 'git', ['rev-list', '--count', 'HEAD']));
const headSha = (sb) => sh(sb.dir, 'git', ['rev-parse', 'HEAD']);

test('E72: dirty files make one commit with the asked subject and only the listed files', () => withSandbox((sb) => {
  put(sb, 'src/a.mjs', 'a\n');
  put(sb, 'src/other.mjs', 'other\n');
  const before = countCommits(sb);
  const r = commitStep(sb, ['src/a.mjs']);
  assert.equal(r.exit, 0, r.stderr);
  assert.deepEqual(r.out, { ok: true, sha: headSha(sb), subject: 'FX T1: passo', committed: true });
  assert.equal(countCommits(sb), before + 1);
  assert.equal(sh(sb.dir, 'git', ['show', '--name-only', '--pretty=format:', r.out.sha]), 'src/a.mjs');
}));

test('E72 AC2: files already committed under another subject give the current HEAD and no empty commit', () => withSandbox((sb) => {
  put(sb, 'src/a.mjs', 'a\n');
  commitAll(sb, ['src/a.mjs'], 'by hand');
  const before = countCommits(sb);
  const r = commitStep(sb, ['src/a.mjs']);
  assert.equal(r.exit, 0, r.stderr);
  assert.deepEqual(r.out, { ok: true, sha: headSha(sb), subject: null, committed: false });
  assert.equal(countCommits(sb), before);
}));

test('E72 C2: an existing commit of the step wins over a later HEAD', () => withSandbox((sb) => {
  put(sb, 'src/a.mjs', 'a\n');
  commitAll(sb, ['src/a.mjs'], 'FX T1: passo');
  const own = headSha(sb);
  put(sb, 'src/later.mjs', 'later\n');
  commitAll(sb, ['src/later.mjs'], 'later');
  const before = countCommits(sb);
  const r = commitStep(sb, ['src/a.mjs']);
  assert.equal(r.exit, 0, r.stderr);
  assert.deepEqual(r.out, { ok: true, sha: own, subject: 'FX T1: passo', committed: false });
  assert.equal(countCommits(sb), before);
}));

test('E72: a commit that only quotes the step subject in its body is not the commit of the step', () => withSandbox((sb) => {
  put(sb, 'src/a.mjs', 'a\n');
  commitAll(sb, ['src/a.mjs'], 'by hand\n\nFX T1: quoted in the body');
  const r = commitStep(sb, ['src/a.mjs']);
  assert.equal(r.exit, 0, r.stderr);
  assert.deepEqual(r.out, { ok: true, sha: headSha(sb), subject: null, committed: false });
}));

test('E72: a git error gives ok false with the stage and no commit', () => withSandbox((sb) => {
  put(sb, 'src/a.mjs', 'a\n');
  writeFileSync(join(sb.dir, '.git', 'index.lock'), '');
  const before = countCommits(sb);
  const r = commitStep(sb, ['src/a.mjs']);
  assert.equal(r.exit, 1, r.stderr);
  assert.equal(r.out.ok, false);
  assert.equal(r.out.stage, 'add');
  assert.match(r.out.error, /index\.lock/);
  assert.ok(r.out.error.length <= 400);
  assert.equal(countCommits(sb), before);
}));

test('E72: wrong usage exits 2 without a JSON line', () => withSandbox((sb) => {
  const r = commitStep(sb, []);
  assert.equal(r.exit, 2);
  assert.equal(r.out, null);
  assert.match(r.stderr, /usage/i);
}));

// ---- E156: a step never records the sha of a commit that does not have its files
const refusedPath = (sb, declared) => {
  const before = countCommits(sb);
  const r = commitStep(sb, [declared]);
  assert.equal(r.exit, 1, r.stderr + JSON.stringify(r.out));
  assert.equal(r.out.ok, false);
  assert.equal(r.out.stage, 'files');
  assert.ok(r.out.error.includes(declared), r.out.error);
  assert.ok(r.out.error.length <= 400, `error has ${r.out.error.length} characters`);
  assert.equal(countCommits(sb), before);
  return r.out.error;
};

test('E156: a declared path that was never committed is an error, not HEAD', () => withSandbox((sb) => {
  put(sb, 'out/result_20261210.txt', 'real\n');
  assert.match(refusedPath(sb, 'out/result_<YYYYMMDD>.txt'), /init --restart/);
}));

test('E156: a declared file that is ignored is an error', () => withSandbox((sb) => {
  put(sb, '.gitignore', 'out/secret.txt\n');
  commitAll(sb, ['.gitignore'], 'ignore');
  put(sb, 'out/secret.txt', 'ignored\n');
  refusedPath(sb, 'out/secret.txt');
}));

test('E156: clean tracked files give the last commit that touched them', () => withSandbox((sb) => {
  put(sb, 'src/a.mjs', 'a\n');
  commitAll(sb, ['src/a.mjs'], 'by hand');
  const touched = headSha(sb);
  put(sb, 'src/unrelated.mjs', 'unrelated\n');
  commitAll(sb, ['src/unrelated.mjs'], 'unrelated');
  const before = countCommits(sb);
  const r = commitStep(sb, ['src/a.mjs']);
  assert.equal(r.exit, 0, r.stderr);
  assert.deepEqual(r.out, { ok: true, sha: touched, subject: null, committed: false });
  assert.notEqual(r.out.sha, headSha(sb));
  assert.equal(countCommits(sb), before);
}));

test('E156: a file deleted by an earlier commit is not an error', () => withSandbox((sb) => {
  put(sb, 'src/gone.mjs', 'gone\n');
  commitAll(sb, ['src/gone.mjs'], 'add');
  sh(sb.dir, 'git', ['rm', '-q', '--', 'src/gone.mjs']);
  sh(sb.dir, 'git', [...GIT, 'commit', '-q', '-m', 'remove']);
  const removed = headSha(sb);
  put(sb, 'src/unrelated.mjs', 'unrelated\n');
  commitAll(sb, ['src/unrelated.mjs'], 'unrelated');
  const before = countCommits(sb);
  const r = commitStep(sb, ['src/gone.mjs']);
  assert.equal(r.exit, 0, r.stderr + JSON.stringify(r.out));
  assert.deepEqual(r.out, { ok: true, sha: removed, subject: null, committed: false });
  assert.notEqual(r.out.sha, headSha(sb));
  assert.equal(countCommits(sb), before);
}));

// ---- E127: commit-step with a body and the batch mode (several steps and their commit events in one process)
const runCommitStep = (args) => {
  const r = spawnSync(process.execPath, [COMMIT_STEP, ...args], { encoding: 'utf8' });
  return { exit: r.status, out: r.stdout.trim() === '' ? null : JSON.parse(r.stdout), stderr: r.stderr, stdout: r.stdout };
};
const AT = '2026-12-04T10:00:00.000Z';
const BODY = 'linha um com acentuação\n\nCo-Authored-By: X <x@example.com>';
const batchStep = (n, files, id = 'FX') => ({ n, subject: `${id} T${n}: passo ${n}`, grep: `^${id} T${n}:`, files });
const batchPayload = (load, digest) => encodeURIComponent(JSON.stringify({ ...load, digest: digest ?? fnv1a(JSON.stringify(canon(load))) }));
const batchArgs = (sb, payload, nonce = 'N1') => ['--root', sb.dir, '--batch', payload, '--progress', PROGRESS, '--state', sb.stateFile, '--nonce', nonce];
const batchLoad = (sb, over) => ({ expect: stateDigest(readState(sb)), events: [], at: AT, body: '', ...over });
const runBatch = (sb, load, nonce) => runCommitStep(batchArgs(sb, batchPayload(load), nonce));
// Takes T1 of the two-waves fixture to pass.
const PASS_T1 = [{ type: 'approve-map' }, { type: 'launch', steps: [1, 2] }, { type: 'report', step: 1, value: 'pass' }];
const PASS_T1_T2 = [...PASS_T1, { type: 'report', step: 2, value: 'pass' }, { type: 'review-result', step: 2, value: 'pass' }];
const commitEvents = (st) => st.history.filter((h) => h.event === 'commit').map((h) => h.step);

test('E156: the batch stops at the step whose path was never committed', () => withSandbox((sb) => {
  put(sb, 'src/a.mjs', 'a\n');
  put(sb, 'src/c.mjs', 'c\n');
  const before = countCommits(sb);
  const steps = [batchStep(1, ['src/a.mjs']), batchStep(2, ['src/never.mjs']), batchStep(3, ['src/c.mjs'])];
  const r = runBatch(sb, batchLoad(sb, { events: PASS_T1, steps }));
  assert.equal(r.exit, 1, r.stderr + r.stdout);
  assert.equal(r.out.ok, false);
  assert.deepEqual(r.out.commits.map((c) => c.n), [1]);
  assert.equal(r.out.failed.n, 2);
  assert.equal(r.out.failed.stage, 'files');
  assert.match(r.out.failed.error, /src\/never\.mjs/);
  assert.equal(countCommits(sb), before + 1);
  assert.deepEqual(commitEvents(readState(sb)), [1]);
  assert.match(sh(sb.dir, 'git', ['status', '--porcelain', '--untracked-files=all', '--', 'src/c.mjs']), /^\?\? src\/c\.mjs$/);
}));

test('E156: the run stops at the step whose declared file was never written, naming the path', () => withSandbox(async (sb) => {
  const sim = makeSim(sb, { impl: (n) => (n === 1 ? { status: 'DONE', summary: 'T1 done', checks: [{ command: 'node --test t1', output: 'ok', exit: 0 }] } : undefined) });
  const r = await sim.go(launchArgs(sb));
  assert.equal(r.status, 'error', JSON.stringify(r));
  assert.match(r.error, /the commit of step T1 failed at stage files/);
  const t1 = readState(sb).steps[0];
  assert.ok(r.error.includes(t1.files[0]), r.error);
  assert.ok(!t1.sha, `T1 has no sha: ${t1.sha}`);
}));

test('E168 C1: the error cuts a declared path at 120 characters', () => withSandbox((sb) => {
  // regression guard: numbered pieces, so that the first 121 characters appear nowhere else by chance
  const declared = `out/${Array.from({ length: 50 }, (_, i) => `${i}-`).join('')}end.txt`;
  assert.ok(declared.length > 121, `${declared.length}`);
  const r = commitStep(sb, [declared]);
  assert.equal(r.exit, 1, r.stderr + JSON.stringify(r.out));
  assert.equal(r.out.stage, 'files');
  assert.ok(r.out.error.includes(declared.slice(0, 120)), r.out.error);
  assert.ok(!r.out.error.includes(declared.slice(0, 121)), r.out.error);
}));

test('E168 C5: a run whose answer does not reach the brief ends as an error naming answer-not-appended', () => withSandbox(async (sb) => {
  const held = makeSim(sb, { impl: (n) => (n === 1 ? { status: 'BLOCKED', summary: 'cannot do it', checks: [] } : undefined) });
  await held.go(launchArgs(sb));
  assert.equal(readState(sb).steps[0].status, 'skip-manual');
  const brief = join(dirname(sb.stateFile), 'briefs', 'T1.md');
  assert.ok(existsSync(brief), brief);
  // the brief turns into a folder once the last slice of the read is out, so only the append fails
  let slices = 0;
  let reads = 0;
  const sim = makeSim(sb, { runner: (rec, res) => {
    if (!rec.o.label.startsWith('read-slice')) return undefined;
    slices ||= JSON.parse(res.stdout).slices;
    if (++reads === slices) { rmSync(brief); mkdirSync(brief); }
    return undefined;
  } });
  const r = await sim.go(launchArgs(sb, { answers: [{ type: 'answer', step: 1, value: 'value', text: 'use the south region' }] }));
  assert.equal(r.status, 'error', JSON.stringify(r));
  assert.match(r.error, /answer-not-appended/);
  assert.equal(byAgent(sim, IMPL).length, 0, 'no step is launched without the text');
}));

test('E127 AC1: --body of the single step mode reaches the commit, and without it the body stays empty', () => withSandbox((sb) => {
  put(sb, 'src/a.mjs', 'a\n');
  const r = runCommitStep(['--root', sb.dir, '--subject', 'FX T1: passo', '--grep', '^FX T1:', '--body', BODY, '--', 'src/a.mjs']);
  assert.equal(r.exit, 0, r.stderr);
  assert.deepEqual(r.out, { ok: true, sha: headSha(sb), subject: 'FX T1: passo', committed: true });
  assert.equal(sh(sb.dir, 'git', ['log', '-1', '--format=%b']), BODY);
  put(sb, 'src/b.mjs', 'b\n');
  const bare = runCommitStep(['--root', sb.dir, '--subject', 'FX T2: passo', '--grep', '^FX T2:', '--body', '', '--', 'src/b.mjs']);
  assert.equal(bare.exit, 0, bare.stderr);
  assert.equal(sh(sb.dir, 'git', ['log', '-1', '--format=%B']), 'FX T2: passo');
}));

test('E127 C2: a batch with a stale expect commits but writes no state, and the next batch finds the same commits', () => withSandbox((sb) => {
  put(sb, 'src/a.mjs', 'a\n');
  put(sb, 'src/b.mjs', 'b\n');
  const bytes = readFileSync(sb.stateFile);
  const before = countCommits(sb);
  const steps = [batchStep(2, ['src/b.mjs']), batchStep(1, ['src/a.mjs'])];
  const stale = runBatch(sb, batchLoad(sb, { expect: 'outro', events: PASS_T1_T2, body: BODY, steps }));
  assert.equal(stale.exit, 1, stale.stderr);
  assert.equal(stale.stdout.trim().split('\n').length, 1);
  assert.equal(stale.out.ok, false);
  assert.equal(stale.out.failed, null);
  assert.equal(stale.out.apply.code, 'concurrent-change');
  assert.ok(readFileSync(sb.stateFile).equals(bytes));
  assert.equal(countCommits(sb), before + 2);
  // In ascending order of n, whatever the order in the load; the subject is cut to the prefix of the step.
  assert.deepEqual(stale.out.commits, [
    { n: 1, sha: sh(sb.dir, 'git', ['rev-parse', 'HEAD~1']), subject: 'FX T1:', committed: true },
    { n: 2, sha: headSha(sb), subject: 'FX T2:', committed: true },
  ]);
  assert.equal(sh(sb.dir, 'git', ['log', '-1', '--format=%b']), BODY);

  const again = runBatch(sb, batchLoad(sb, { events: PASS_T1_T2, body: BODY, steps }), 'N2');
  assert.equal(again.exit, 0, again.stderr + again.stdout);
  assert.equal(again.out.ok, true);
  assert.deepEqual(again.out.commits, stale.out.commits.map((c) => ({ ...c, committed: false })));
  assert.equal(countCommits(sb), before + 2);
  // The apply object is the signed line of progress.mjs, literal.
  const { digest, ...rest } = again.out.apply;
  assert.equal(digest, fnv1a(JSON.stringify(canon(rest))));
  assert.deepEqual([rest.tool, rest.command, rest.nonce, rest.ok], ['progress', 'apply', 'N2', true]);
  const st = readState(sb);
  assert.equal(rest.stateDigest, stateDigest(st));
  assert.deepEqual(st.steps.slice(0, 2).map((s) => s.sha), again.out.commits.map((c) => c.sha));
  assert.deepEqual(commitEvents(st), [1, 2]);
  assert.deepEqual(st.history.filter((h) => h.event === 'commit').map((h) => h.at), [AT, AT]);
}));

test('E127 C1: a failure at the second of three steps keeps the first with its event and never runs the third', () => withSandbox((sb) => {
  for (const f of ['src/a.mjs', 'src/b.mjs', 'src/c.mjs']) put(sb, f, 'x\n');
  const before = countCommits(sb);
  const steps = [batchStep(1, ['src/a.mjs']), batchStep(2, ['src/b.mjs', 'src/nope.mjs']), batchStep(3, ['src/c.mjs'])];
  const r = runBatch(sb, batchLoad(sb, { events: PASS_T1, steps }));
  assert.equal(r.exit, 1, r.stderr);
  assert.equal(r.out.ok, false);
  assert.deepEqual(r.out.commits.map((c) => c.n), [1]);
  assert.equal(r.out.failed.n, 2);
  assert.equal(r.out.failed.stage, 'add');
  assert.match(r.out.failed.error, /nope\.mjs/);
  assert.equal(r.out.apply.ok, true);
  assert.equal(countCommits(sb), before + 1);
  const st = readState(sb);
  assert.equal(st.steps[0].sha, headSha(sb));
  assert.ok(!st.steps[1].sha);
  assert.deepEqual(commitEvents(st), [1]);
  assert.match(sh(sb.dir, 'git', ['status', '--porcelain', '--untracked-files=all', '--', 'src/c.mjs']), /^\?\? src\/c\.mjs$/);

  // Nothing to apply: no event received and no step committed.
  const bytes = readFileSync(sb.stateFile);
  const none = runBatch(sb, batchLoad(sb, { steps: [batchStep(2, ['src/b.mjs', 'src/nope.mjs'])] }), 'N2');
  assert.equal(none.exit, 1, none.stderr);
  assert.deepEqual([none.out.ok, none.out.commits, none.out.failed.n, none.out.apply], [false, [], 2, null]);
  assert.ok(readFileSync(sb.stateFile).equals(bytes));
}));

test('E127 R2: a batch line above the copy limit leaves without the apply object', () => withSandbox((sb) => {
  const id = 'P'.repeat(1200);
  const files = ['src/a.mjs', 'src/b.mjs', 'src/c.mjs'];
  for (const f of files) put(sb, f, 'x\n');
  const events = [...PASS_T1_T2, { type: 'wave-gate', value: 'pass' }, { type: 'advance' }, { type: 'launch', steps: [3] }, { type: 'report', step: 3, value: 'pass' }];
  const r = runBatch(sb, batchLoad(sb, { events, steps: files.map((f, i) => batchStep(i + 1, [f], id)) }));
  assert.equal(r.exit, 0, r.stderr + r.stdout);
  assert.deepEqual([r.out.ok, r.out.apply, r.out.commits.length], [true, null, 3]);
  assert.deepEqual(commitEvents(readState(sb)), [1, 2, 3]);
}));

// Green before the batch mode too (the old script refused --batch as unknown usage): it guards the refusal.
test('E127: a batch load with a wrong digest or a bad shape is wrong usage and commits nothing',() => withSandbox((sb) => {
  put(sb, 'src/a.mjs', 'a\n');
  const before = countCommits(sb);
  const step = batchStep(1, ['src/a.mjs']);
  const good = batchLoad(sb, { steps: [step] });
  const bad = [
    batchPayload(good, 'deadbeef'),
    '%E0%A4%A',
    encodeURIComponent('not json'),
    batchPayload({ ...good, steps: [] }),
    batchPayload({ ...good, steps: [{ ...step, subject: 'passo sem prefixo' }] }),
    batchPayload({ ...good, steps: [step, { ...batchStep(2, []) }] }),
  ];
  for (const payload of bad) {
    const r = runCommitStep(batchArgs(sb, payload));
    assert.equal(r.exit, 2, payload);
    assert.equal(r.out, null, payload);
    assert.match(r.stderr, /usage/i);
  }
  assert.equal(countCommits(sb), before);
}));

test('E96 C7: a listed name with glob characters commits only that file', () => withSandbox((sb) => {
  put(sb, 'a1.txt', 'one\n');
  put(sb, 'a[1].txt', 'two\n');
  commitAll(sb, ['a1.txt', 'a[1].txt'], 'both');
  put(sb, 'a1.txt', 'one changed\n');
  put(sb, 'a[1].txt', 'two changed\n');
  const r = commitStep(sb, ['a[1].txt']);
  assert.equal(r.exit, 0, r.stderr);
  assert.deepEqual(r.out, { ok: true, sha: headSha(sb), subject: 'FX T1: passo', committed: true });
  assert.equal(sh(sb.dir, 'git', ['show', '--name-only', '--pretty=format:', r.out.sha]), 'a[1].txt');
  assert.match(sh(sb.dir, 'git', ['status', '--porcelain', '--', 'a1.txt']), /M a1\.txt$/);
}));

test('E72 AC2: files committed by hand before the wave closes record the HEAD and add no commit of the step', () => withSandbox(async (sb) => {
  let head = null;
  const sim = makeSim(sb, { review: () => {
    if (head === null) { commitAll(sb, readState(sb).steps[0].files, 'by hand'); head = headSha(sb); }
    return undefined;
  } });
  const r = await sim.go(launchArgs(sb));
  assert.equal(r.status, 'done', JSON.stringify(r));
  assert.equal(byAgent(sim, RUNNER).filter((c) => c.o.label === 'commit:w1').length, 1);
  assert.equal(readState(sb).steps[0].sha, head);
  assert.equal(sh(sb.dir, 'git', ['log', '--format=%s', '--grep', '^FX T1:']), '');
}));

test('E72 AC3: a git error stops the run naming the step and records no commit', () => withSandbox(async (sb) => {
  const sim = makeSim(sb, { review: () => { writeFileSync(join(sb.dir, '.git', 'index.lock'), ''); return undefined; } });
  const r = await sim.go(launchArgs(sb));
  assert.notEqual(r.status, 'done', JSON.stringify(r));
  assert.match(r.error, /T1/);
  assert.match(r.error, /at stage add/);
  const st = readState(sb);
  assert.ok(!st.steps[0].sha);
  assert.ok(st.history.every((h) => h.event !== 'commit'));
}));

test('E72 R3: an output that does not pass the check records no sha', async () => {
  const sha = 'a'.repeat(40);
  const batch = (ok, commit) => ({ ok, commits: [{ n: 1, sha, subject: null, committed: false, ...commit }], failed: null, apply: null });
  const bad = [
    { exit: 0, line: batch(true, { subject: 'FX T2:', committed: true }) },
    { exit: 0, line: batch(true, { committed: true }) },
    { exit: 0, line: batch(true, { sha: 'abc' }) },
    { exit: 1, line: batch(true) },
    { exit: 0, line: batch(false) },
    { exit: 0, line: batch(true, { n: 2 }) },
    { exit: 0, line: { ...batch(true), commits: { n: 1 } } },
  ];
  for (const { exit, line } of bad) {
    await withSandbox(async (sb) => {
      const sim = makeSim(sb, { runner: unwritten(sb, 'commit:w1', () => ({ exit, stdout: JSON.stringify(line) })) });
      const r = await sim.go(launchArgs(sb));
      assert.equal(r.status, 'error', JSON.stringify(r));
      assert.match(r.error, /T1 failed at stage output/);
      assert.equal(r.step, 1);
      assert.ok(!readState(sb).steps[0].sha, JSON.stringify(line));
    });
  }
});

// ---- E73: revisões da onda em paralelo e suíte por onda
const GATED_SCORE = '{ "ambiguity": 1, "reasoning": 2, "blast": 1, "verifiability": 2 }';
// Fixture two-waves with T1 scored as T2 (the first low score in the text is the one of T1): wave 1 has two gated steps.
const TWO_GATES = readFileSync(FIXTURE_PLAN, 'utf8').replace('{ "ambiguity": 0, "reasoning": 1, "blast": 0, "verifiability": 0 }', GATED_SCORE);
const withTwoGates = (fn) => withSandbox(fn, { plan: TWO_GATES });
const reviewStep = (c) => Number(/^T(\d+):/.exec(c.o.label)[1]);
const DEFECT = { issues: [{ severity: 'important', category: 'defeito', description: 'wrong' }], headSha: 'abc', clean: false, commitsInRange: 0, spec: 'fail', quality: 'pass' };
const verdicts = (st) => st.history.filter((h) => h.event === 'review-result').map((h) => `${h.step}:${h.value}`);

test('E73 AC5: the two reviews of a wave are launched before either returns', () => withTwoGates(async (sb) => {
  const sim = makeSim(sb);
  const r = await sim.go(launchArgs(sb));
  assert.equal(r.status, 'done', JSON.stringify(r));
  const reviews = byAgent(sim, REVIEWER);
  assert.deepEqual(reviews.map(reviewStep), [1, 2]);
  assert.ok(reviews[0].par !== null && reviews[0].par === reviews[1].par, 'both reviews are in the same parallel() call');
  for (const c of reviews) assert.deepEqual([c.snap[1], c.snap[2]], ['review-owed', 'review-owed'], 'no verdict is written before both return');
  for (const c of reviews) assert.deepEqual([c.o.model, c.o.effort], ['opus', 'medium']);
}));

test('E73 C4: a lost review does not hold the pass of the other and comes back', () => withTwoGates(async (sb) => {
  let first = true;
  const sim = makeSim(sb, { review: (rec) => { if (reviewStep(rec) === 1 && first) { first = false; return 'nothing'; } return undefined; } });
  const r = await sim.go(launchArgs(sb));
  assert.equal(r.status, 'done', JSON.stringify(r));
  const reviews = byAgent(sim, REVIEWER);
  assert.deepEqual(reviews.map(reviewStep), [1, 2, 1], 'only the lost review is launched again');
  assert.deepEqual(verdicts(readState(sb)), ['1:lost', '2:pass', '1:pass']);
}));

test('E73: the fixes of two reviews with defects run in one parallel call after both', () => withTwoGates(async (sb) => {
  const seen = new Set();
  const sim = makeSim(sb, { review: (rec) => { const n = reviewStep(rec); if (seen.has(n)) return undefined; seen.add(n); return DEFECT; } });
  const r = await sim.go(launchArgs(sb));
  assert.equal(r.status, 'done', JSON.stringify(r));
  const fixes = byAgent(sim, IMPL).filter((c) => /:fix/.test(c.o.label));
  assert.deepEqual(fixes.map((c) => c.step), [1, 2]);
  assert.ok(fixes[0].par !== null && fixes[0].par === fixes[1].par, 'both fixes are in the same parallel() call');
  const reviews = byAgent(sim, REVIEWER);
  assert.ok(fixes[0].seq > reviews[1].seq, 'the fixes start after both reviews');
  assert.deepEqual([fixes[0].snap[1], fixes[0].snap[2]], ['launched', 'launched']);
}));

test('E73: a third lost review records every verdict, blocks and launches no fix', () => withTwoGates(async (sb) => {
  let two = 0;
  const sim = makeSim(sb, { review: (rec) => (reviewStep(rec) === 1 || ++two < 3 ? 'nothing' : DEFECT) });
  const r = await sim.go(launchArgs(sb));
  assert.equal(r.status, 'stopped', JSON.stringify(r));
  assert.match(r.stop.question, /reviewer of step T1 returned nothing 3 times/);
  assert.equal(byAgent(sim, IMPL).filter((c) => /:fix/.test(c.o.label)).length, 0);
  const st = readState(sb);
  assert.equal(st.run.status, 'blocked');
  assert.deepEqual(verdicts(st).slice(-2), ['1:lost', '2:defects']);
}));

test('E73 AC3: with waveTest the first wave runs its suite and the last wave the whole command', () => withSandbox(async (sb) => {
  const sim = makeSim(sb);
  const args = launchArgs(sb);
  const r = await sim.go(args);
  assert.equal(r.status, 'done', JSON.stringify(r));
  const bash = (label) => { const t = tokenize(byAgent(sim, RUNNER).find((c) => c.o.label === label).cmd); return t[t.indexOf('--bash') + 1]; };
  assert.equal(bash('baseline'), args.test);
  assert.equal(bash('wave-gate-1'), "node -e 0 -- 'tests/a.test.mjs' 'tests/b.test.mjs'");
  assert.equal(bash('wave-gate-2'), args.test);
}, { plan: readFileSync(FIXTURE_PLAN, 'utf8').replace('"id": "FX",', '"id": "FX",\n  "waveTest": "node -e 0 -- {files}",') }));

// ---- E83: git -C, --brief, linha JSON inteira, pacote de revisao em .pt-review e diff noCommit
// Fixture two-waves with T3 (which has files) marked noCommit, next to T4 (noCommit, no files).
const NOCOMMIT_FILES = readFileSync(FIXTURE_PLAN, 'utf8').replace(/("a\(\) -> number" \}\],[\s\S]*?"noCommit": )false/, '$1true');
const bareGit = (prompt) => prompt.split('\n').filter((l) => /\bgit (?!-C )/.test(l));
const noSubstitution = (prompt) => assert.ok(!prompt.includes('$(') && !prompt.includes('pt-evidence'), prompt);

test('E83 AC1: every git call of the review, pre-launch and final prompts carries -C with the root of the plan', async () => {
  const prompts = [];
  await withTwoGates(async (sb) => {
    const sim = makeSim(sb);
    assert.equal((await sim.go(launchArgs(sb))).status, 'done');
    prompts.push(...byAgent(sim, REVIEWER).map((c) => c.prompt), ...byAgent(sim, FINAL).map((c) => c.prompt));
  });
  await withSandbox(async (sb) => {
    const sim = makeSim(sb);
    assert.equal((await sim.go(launchArgs(sb))).status, 'done');
    prompts.push(...byAgent(sim, FINAL).map((c) => c.prompt));
  }, { commits: 'none' });
  await withExternal(async (sb) => {
    const sim = makeSim(sb);
    await sim.go(launchArgs(sb, { authorizeExternal: undefined }));
    assert.equal(preLaunch(sim).length, 1);
    prompts.push(preLaunch(sim)[0].prompt);
  });
  assert.equal(prompts.length, 5);
  for (const p of prompts) {
    assert.deepEqual(bareGit(p), [], p);
    const measure = p.split('\n').find((l) => l.startsWith('Measure:'));
    assert.match(measure, /headSha = git -C '[^']+' rev-parse HEAD; clean = git -C '[^']+' status --porcelain empty/);
  }
});

test('E83 AC2: with per-step commits the final review gets the worktree package of the noCommit files only', () => withSandbox(async (sb) => {
  const sim = makeSim(sb);
  const r = await sim.go(launchArgs(sb));
  assert.equal(r.status, 'done', JSON.stringify(r));
  const st = readState(sb);
  const noCommit = st.steps.filter((s) => s.noCommit && (s.files || []).length);
  assert.deepEqual(noCommit.map((s) => s.n), [3], 'T3 is the noCommit step with files');
  const diff = byAgent(sim, FINAL)[0].prompt.split('\n').find((l) => l.startsWith('Diff:'));
  const pk = packagesOf(diff);
  assert.equal(pk.length, 2, diff);
  const wt = pk[1];
  assert.deepEqual([wt.base, wt.tip, wt.out], ['HEAD', 'WORKTREE', `${wt.root}/.pt-review/${proofPrefix(st)}-worktree.txt`]);
  assert.equal(wt.files, `-- ${noCommit[0].files.map(shq).join(' ')}`, diff);
}, { plan: NOCOMMIT_FILES }));

test('E83 AC3: a capture JSON line longer than 600 characters reaches the reviewer whole; the rest is still cut', () => withTwoGates(async (sb) => {
  const line = `{"tool":"capture","nonce":"n","path":"${'p'.repeat(900)}","exit":0}`;
  const noise = `CUT-HEAD ${'x'.repeat(900)} KEPT-TAIL`;
  const sim = makeSim(sb, {
    impl: (n) => {
      const files = readState(sb).steps.find((s) => s.n === n).files ?? [];
      for (const f of files) put(sb, f, `// step ${n}\n`);
      return { status: 'DONE', summary: `T${n} done`, checks: [{ command: 'node capture.mjs run', output: `${noise}\n${line}\n`, exit: 0 }] };
    },
  });
  const r = await sim.go(launchArgs(sb));
  assert.equal(r.status, 'done', JSON.stringify(r));
  const p = byAgent(sim, REVIEWER)[0].prompt;
  assert.ok(p.split('\n').includes(line), p);
  assert.ok(p.includes('KEPT-TAIL'), p);
  assert.ok(!p.includes('CUT-HEAD'), p);
}));

test('E83 AC5 C1: the review evidence lives under the root of the plan, quoted even with a space, with no command substitution', () => withSandbox(async (sb) => {
  const sim = makeSim(sb);
  const r = await sim.go(launchArgs(sb));
  assert.equal(r.status, 'done', JSON.stringify(r));
  const st = readState(sb);
  const id = proofPrefix(st);
  const reviews = byAgent(sim, REVIEWER);
  assert.ok(reviews.length > 0);
  for (const c of reviews) {
    noSubstitution(c.prompt);
    const n = reviewStep(c);
    const range = c.prompt.split('\n').find((l) => l.startsWith('Range:'));
    assert.match(range, /status --porcelain -- /);
    assert.match(range, /offset and limit/);
    const [pk, ...more] = packagesOf(range);
    assert.equal(more.length, 0, range);
    assert.ok(pk.root.includes(' '), pk.root);
    assert.deepEqual([pk.base, pk.tip, pk.out], ['HEAD', 'WORKTREE', `${pk.root}/.pt-review/${id}-T${n}.txt`]);
    assert.equal(pk.files, `-- ${st.steps.find((s) => s.n === n).files.map(shq).join(' ')}`, range);
  }
  const fin = byAgent(sim, FINAL)[0].prompt;
  noSubstitution(fin);
  const pks = packagesOf(fin);
  assert.equal(pks.length, 2, fin);
  for (const pk of pks) assert.ok(pk.root.includes(' ') && pk.out.startsWith(`${pk.root}/.pt-review/${id}-`), pk.out);
}, { plan: TWO_GATES, commits: 'none', tmp: 'coord wf-' }));

// ---- E127: the coordinator commits the steps of a wave in one batch and carries commitBody to them
const PLAN_BODY = "the plan's body line, com acentuação\nCo-Authored-By: X <x@example.com>";
const stepBodies = (sb) => readState(sb).steps.filter((s) => s.sha).map((s) => sh(sb.dir, 'git', ['log', '-1', '--format=%b', s.sha]));
const commitsOf = (sb, n) => sh(sb.dir, 'git', ['log', '--format=%s', '--grep', `^FX T${n}:`]).split('\n').filter(Boolean).length;
// The batch line of the first commit:w1 call, changed by fn.
const changed = (fn) => (rec, res) => ({ exit: res.exit, stdout: JSON.stringify(fn(JSON.parse(res.stdout))) });
const onBatch = (fn) => (rec, res) => (rec.o.label === 'commit:w1' ? changed(fn)(rec, res) : undefined);
const rereads = (sim) => labels(byAgent(sim, RUNNER)).filter((l) => l.startsWith('reread:'));
// The labels of the runner call before and after the first commit:w1.
const around = (sim) => {
  const all = labels(byAgent(sim, RUNNER));
  const i = all.indexOf('commit:w1');
  return [all[i - 1], all[i + 1]];
};

test('E127 AC1: commitBody reaches the body of every step commit and is documented in the args', () => withSandbox(async (sb) => {
  const sim = makeSim(sb);
  const r = await sim.go(launchArgs(sb, { commitBody: PLAN_BODY }));
  assert.equal(r.status, 'done', JSON.stringify(r));
  assert.deepEqual(stepBodies(sb), [PLAN_BODY, PLAN_BODY, PLAN_BODY]);
  assert.match(/^\s*whenToUse: '([^']*)',$/m.exec(SRC)[1], /"commitBody":/);
  assert.match(SRC, /^\/\/ {3}commitBody: /m);
}));

// Characterization: green before and after the batch.
test('E127 C4: a launch without commitBody leaves every step commit with an empty body', () => withSandbox(async (sb) => {
  const r = await makeSim(sb).go(launchArgs(sb));
  assert.equal(r.status, 'done', JSON.stringify(r));
  assert.deepEqual(stepBodies(sb), ['', '', '']);
}));

// Characterization: green before and after the batch.
test('E127: a stop returns commitBody in resumeArgs', () => withSandbox(async (sb) => {
  const sim = makeSim(sb, { impl: (n) => (n === 1 ? { status: 'BLOCKED', summary: 'cannot do it', checks: [] } : undefined) });
  const r = await sim.go(launchArgs(sb, { commitBody: PLAN_BODY }));
  assert.equal(r.status, 'stopped', JSON.stringify(r));
  assert.equal(r.resumeArgs.commitBody, PLAN_BODY);
}));

test('E127 C5: a commitBody out of its limits is an error before any call', () => withSandbox(async (sb) => {
  const bad = { long: 'a'.repeat(1001), cr: 'a\r\nb', tab: 'a\tb', accents: 'ç'.repeat(1000), encoded: 'ç'.repeat(500), number: 5 };
  for (const [name, commitBody] of Object.entries(bad)) {
    const sim = makeSim(sb);
    const r = await sim.go(launchArgs(sb, { commitBody }));
    assert.equal(r.status, 'error', name);
    assert.match(r.error, /commitBody/, name);
    assert.equal(sim.calls.length, 0, `${name}: no agent is called`);
  }
}));

test('E127 C5: a commitBody at its limits is committed', async () => {
  // 1000 characters; 3000 once URI-encoded as JSON.
  for (const commitBody of ['a'.repeat(1000), 'ç'.repeat(499)]) {
    await withSandbox(async (sb) => {
      const sim = makeSim(sb);
      const r = await sim.go(launchArgs(sb, { commitBody }));
      assert.equal(r.status, 'done', JSON.stringify(r));
      assert.ok(runnerCmds(sim).every((c) => c.length <= 6000));
      assert.deepEqual(stepBodies(sb), [commitBody, commitBody, commitBody]);
    });
  }
});

test('E127 C1: a failure at the second step of a batch keeps the first with its event, never commits the third and names the step and stage', () => withSandbox(async (sb) => {
  // T2 writes only one of its two files: git add refuses the other.
  const sim = makeSim(sb, { impl: (n) => {
    if (n !== 2) return undefined;
    put(sb, readState(sb).steps[1].files[0], 'half\n');
    return { status: 'DONE', summary: 'T2 done', checks: [{ command: 'x', output: 'ok', exit: 0 }] };
  } });
  const r = await sim.go(launchArgs(sb));
  assert.equal(r.status, 'error', JSON.stringify(r));
  assert.match(r.error, /the commit of step T2 failed at stage add: /);
  assert.equal(r.step, 2);
  assert.deepEqual(labels(commitCalls(sim)), ['commit:w1']);
  const st = readState(sb);
  assert.equal(sh(sb.dir, 'git', ['log', '-1', '--format=%s', st.steps[0].sha]), `FX T1: ${st.steps[0].title}`);
  assert.deepEqual(st.steps.slice(1).map((s) => s.sha ?? null), [null, null]);
  assert.deepEqual([1, 2, 3].map((n) => commitsOf(sb, n)), [1, 0, 0]);
  assert.deepEqual(commitEvents(st), [1]);
}, { plan: widePlan(3) }));

test('E127 R5: the commits of a batch line are confirmed in order up to the first one that does not check', () => withSandbox(async (sb) => {
  const sim = makeSim(sb, { runner: unwritten(sb, 'commit:w1', changed((o) => ({ ...o, commits: [o.commits[0], { ...o.commits[1], subject: 'FX T9:' }], apply: null }))) });
  const r = await sim.go(launchArgs(sb));
  assert.equal(r.status, 'error', JSON.stringify(r));
  assert.match(r.error, /T2 failed at stage output/);
  assert.equal(r.step, 2);
  assert.deepEqual(commitApplies(sim), ['apply:commit-w1', 'apply:commit-w1'], 'the verdict before the batch; the state was still the one before: what is queued is written');
  assert.equal(around(sim)[0], 'apply:commit-w1');
  assert.match(around(sim)[1], /^reread:commit-w1-/);
  const st = readState(sb);
  assert.ok(st.steps[0].sha);
  assert.ok(!st.steps[1].sha);
}));

test('E127 C3: a tampered or missing apply object falls into the reread, which decides by the digest on disk', async () => {
  // Written: the reread finds the expected digest.
  await withSandbox(async (sb) => {
    const sim = makeSim(sb, { runner: onBatch((o) => ({ ...o, apply: { ...o.apply, digest: 'deadbeef' } })) });
    const r = await sim.go(launchArgs(sb));
    assert.equal(r.status, 'done', JSON.stringify(r));
    assert.equal(rereads(sim)[0], 'reread:commit-w1-slice0');
    assert.deepEqual(commitApplies(sim), ['apply:commit-w1'], 'nothing is written twice: only the verdict before the batch');
    assert.equal(around(sim)[0], 'apply:commit-w1');
    assert.deepEqual(labels(commitCalls(sim)), ['commit:w1', 'commit:w2']);
    assert.deepEqual([1, 2, 3].map((n) => commitsOf(sb, n)), [1, 1, 1]);
    assert.deepEqual(commitEvents(readState(sb)), [1, 2, 3]);
  });
  // Not written: the digest is the one before, and a normal flush writes the queue.
  await withSandbox(async (sb) => {
    const sim = makeSim(sb, { runner: unwritten(sb, 'commit:w1', changed((o) => ({ ...o, apply: null }))) });
    const r = await sim.go(launchArgs(sb));
    assert.equal(r.status, 'done', JSON.stringify(r));
    assert.deepEqual(commitApplies(sim), ['apply:commit-w1', 'apply:commit-w1'], 'the verdict before the batch, then the flush of its commits');
    assert.equal(around(sim)[0], 'apply:commit-w1');
    assert.match(around(sim)[1], /^reread:commit-w1-/);
    assert.deepEqual(commitEvents(readState(sb)), [1, 2, 3]);
  });
  // Neither: another writer changed the state.
  await withSandbox(async (sb) => {
    const sim = makeSim(sb, { runner: onBatch((o) => {
      const st = readState(sb);
      st.steps[0].note = 'another writer';
      writeFileSync(sb.stateFile, JSON.stringify(st, null, 2) + '\n');
      return { ...o, apply: null };
    }) });
    const r = await sim.go(launchArgs(sb));
    assert.equal(r.status, 'stopped', JSON.stringify(r));
    assert.equal(r.stop.kind, 'state-divergence');
    assert.ok(rereads(sim).length > 0);
    assert.deepEqual(labels(commitCalls(sim)), ['commit:w1']);
  });
});

test('E127: a signed apply with ok false in a batch line follows the rule of flushChunk', async () => {
  for (const code of ['concurrent-change', 'wrong-status']) {
    await withSandbox(async (sb) => {
      const refuse = changed((o) => ({ ...o, ok: false, apply: JSON.parse(resign({ ...o.apply, ok: false, code })) }));
      const sim = makeSim(sb, { runner: unwritten(sb, 'commit:w1', (rec, res) => ({ ...refuse(rec, res), exit: 1 })) });
      const r = await sim.go(launchArgs(sb));
      if (code === 'concurrent-change') {
        assert.equal(r.status, 'stopped', JSON.stringify(r));
        assert.equal(r.stop.kind, 'state-divergence');
        assert.match(r.stop.message, /concurrent-change/);
      } else {
        assert.equal(r.status, 'error', JSON.stringify(r));
        assert.match(r.error, /refused the events: wrong-status/);
      }
      assert.deepEqual(rereads(sim), [], 'a signed refusal is not read again');
      assert.deepEqual(labels(commitCalls(sim)), ['commit:w1']);
      assert.equal(readState(sb).steps[1].status, 'pass', 'DEC-045: the verdict was on disk before the commits');
    });
  }
});

test('E127 DEC-045: a death inside the batch of a wave with a reviewed step resumes with no review of a committed step and no duplicate commit', () => withSandbox(async (sb) => {
  const sim = makeSim(sb, { runner: unwritten(sb, 'commit:w1', () => { throw new Error('killed after the commit') }) });
  await assert.rejects(sim.go(launchArgs(sb)), /killed/);
  assert.equal(byAgent(sim, REVIEWER).length, 1, 'T2 is reviewed in wave 1');
  assert.deepEqual([1, 2].map((n) => commitsOf(sb, n)), [1, 1], 'the commits were made before the death');
  const dead = readState(sb);
  assert.deepEqual(dead.steps.slice(0, 2).map((s) => [s.status, s.sha ?? null]), [['pass', null], ['pass', null]], 'no committed step is left review-owed');
  const sim2 = makeSim(sb);
  const r2 = await sim2.go(launchArgs(sb));
  assert.equal(r2.status, 'done', JSON.stringify(r2));
  assert.deepEqual(labels(byAgent(sim2, REVIEWER)), [], 'no review of an already committed step');
  assert.deepEqual([1, 2, 3].map((n) => commitsOf(sb, n)), [1, 1, 1], 'no duplicate commit');
  const end = readState(sb);
  for (const s of end.steps.slice(0, 3)) assert.equal(sh(sb.dir, 'git', ['log', '-1', '--format=%s', s.sha]), `FX T${s.n}: ${s.title}`);
}));

test('E127 R4: a batch that fits neither the command nor the output is split into consecutive batches', () => withSandbox(async (sb) => {
  const sim = makeSim(sb);
  const r = await sim.go(launchArgs(sb));
  assert.equal(r.status, 'done', JSON.stringify(r));
  assert.deepEqual(labels(commitCalls(sim)), ['commit:w1-1', 'commit:w1-2', 'commit:w2-1', 'commit:w2-2']);
  assert.ok(runnerCmds(sim).every((c) => c.length <= 6000), 'no command above 6000');
  const loads = commitCalls(sim).map((c) => decodeLoad(c.cmd));
  assert.deepEqual(loads.map((l) => l.steps.map((s) => s.n)), [[1, 2], [3, 4], [5, 6], [7, 8]]);
  assert.deepEqual([rereads(sim), commitApplies(sim)], [[], []], 'each batch starts from the state the one before left');
  assert.deepEqual(commitEvents(readState(sb)), [1, 2, 3, 4, 5, 6, 7, 8]);
}, { plan: widePlan(8), id: 'P'.repeat(1000) }));

test('E127 R4: queued events that do not fit the command are written before the batches, which carry none', () => withSandbox(async (sb) => {
  const sim = makeSim(sb);
  const r = await sim.go(launchArgs(sb));
  assert.equal(r.status, 'done', JSON.stringify(r));
  const [first, second] = commitCalls(sim);
  assert.deepEqual(labels([first, second]), ['commit:w1-1', 'commit:w1-2']);
  assert.deepEqual(commitApplies(sim), ['apply:commit-w1']);
  assert.equal(byAgent(sim, RUNNER).find((c) => c.o.label === 'apply:commit-w1').seq, first.seq - 1);
  assert.deepEqual([decodeLoad(first.cmd).events, decodeLoad(second.cmd).events], [[], []]);
  assert.ok(runnerCmds(sim).every((c) => c.length <= 6000));
  assert.deepEqual(verdicts(readState(sb)), ['1:pass', '2:pass']);
}, { plan: TWO_GATES, id: 'P'.repeat(1400) }));

test('E127 R4: the real line of a batch stays within the estimate that decides the split', () => withSandbox(async (sb) => {
  const lines = [];
  const sim = makeSim(sb, { runner: (rec, res) => { if (rec.o.label.startsWith('commit:')) lines.push([decodeLoad(rec.cmd), res.stdout.trim()]); return undefined; } });
  const r = await sim.go(launchArgs(sb, { commitBody: PLAN_BODY }));
  assert.equal(r.status, 'done', JSON.stringify(r));
  assert.equal(lines.length, 2);
  for (const [load, line] of lines) {
    const estimate = load.steps.reduce((sum, s) => sum + 100 + Buffer.byteLength(`FX T${s.n}:`), 1200);
    assert.ok(Buffer.byteLength(line) <= estimate, `${Buffer.byteLength(line)} > ${estimate}`);
    assert.ok(JSON.parse(line).apply, 'the apply object is in the line');
  }
}));

// ---- E127: the resume sweep is one runner call, with one git status per committed step inside it
const sweepCalls = (sim) => byAgent(sim, RUNNER).filter((c) => c.o.label.startsWith('sweep:'));
const stepGitStatus = (sim) => labels(byAgent(sim, RUNNER)).filter((l) => /^T\d+:git-status$/.test(l));
const dirtyArgs = (sb, load) => ['--root', sb.dir, '--dirty', encodeURIComponent(JSON.stringify(load))];
const dirtyOf = (sb, load) => runCommitStep(dirtyArgs(sb, load));
// The run dies in T3 (wave 2), with T1 and T2 committed.
const deadAfterT2 = async (sb) => {
  await assert.rejects(makeSim(sb, { impl: (n) => (n === 3 ? dieAfterWriting(sb, 3) : undefined) }).go(launchArgs(sb)), /killed/);
  const st = readState(sb);
  assert.ok(st.steps[0].sha && st.steps[1].sha, 'T1 and T2 are committed before the kill');
};
// The same, then one file of T1 changes.
const deadWithDirtyT1 = async (sb) => {
  await deadAfterT2(sb);
  put(sb, readState(sb).steps[0].files[0], '// fixed after the commit\n');
};

test('E127 AC2: a resume makes one sweep:git-status call and commits again only the step that owns the changed file', () => withSandbox(async (sb) => {
  await deadWithDirtyT1(sb);
  const sim = makeSim(sb);
  const r = await sim.go(launchArgs(sb));
  assert.equal(r.status, 'done', JSON.stringify(r));
  assert.deepEqual(labels(sweepCalls(sim)), ['sweep:git-status']);
  assert.deepEqual(stepGitStatus(sim), []);
  assert.deepEqual([sweepCalls(sim)[0].o.phase, sweepCalls(sim)[0].o.model, sweepCalls(sim)[0].o.effort], ['Commit', 'haiku', 'low']);
  assert.deepEqual(commitCalls(sim).flatMap((c) => decodeLoad(c.cmd).steps.map((s) => s.n)), [1, 3]);
  assert.deepEqual([1, 2, 3].map((n) => commitsOf(sb, n)), [2, 1, 1]);
}));

test('E127: an unreadable sweep output sends every step of the part to the commit pass, which makes no new commit', async () => {
  const bad = [
    { exit: 0, stdout: 'garbage' },
    { exit: 0, stdout: null },
    { exit: 1, stdout: '{"ok":true,"dirty":[1]}' },
    { exit: 0, stdout: '{"ok":false,"dirty":[1]}' },
    { exit: 0, stdout: '{"ok":true,"dirty":"1"}' },
    { exit: 0, stdout: '{"ok":true,"dirty":["1"]}' },
  ];
  for (const answer of bad) {
    await withSandbox(async (sb) => {
      await deadAfterT2(sb);
      const shas = readState(sb).steps.slice(0, 2).map((s) => s.sha);
      const sim = makeSim(sb, { runner: (rec) => (rec.o.label === 'sweep:git-status' ? answer : undefined) });
      const r = await sim.go(launchArgs(sb));
      assert.equal(r.status, 'done', JSON.stringify(r));
      assert.equal(sweepCalls(sim).length, 1);
      assert.deepEqual(commitCalls(sim).flatMap((c) => decodeLoad(c.cmd).steps.map((s) => s.n)), [1, 2, 3], JSON.stringify(answer));
      assert.deepEqual([1, 2, 3].map((n) => commitsOf(sb, n)), [1, 1, 1], JSON.stringify(answer));
      assert.deepEqual(readState(sb).steps.slice(0, 2).map((s) => s.sha), shas, JSON.stringify(answer));
    });
  }
});

test('E127: a git failure behind an unreadable sweep stops the run at the commit of the first step', () => withSandbox(async (sb) => {
  await deadAfterT2(sb);
  const sim = makeSim(sb, {
    runner: (rec) => {
      if (rec.o.label !== 'sweep:git-status') return undefined;
      writeFileSync(join(sb.dir, '.git', 'index'), 'not an index');
      return { exit: 1, stdout: '{"ok":false,"stage":"status","error":"index file corrupt"}' };
    },
  });
  const r = await sim.go(launchArgs(sb));
  assert.equal(r.status, 'error', JSON.stringify(r));
  assert.equal(r.step, 1);
  assert.match(r.error, /commit of step T1 failed at stage status/);
}));

// Eight steps with several files each, which together do not fit one command; every path stays short enough for Windows.
const manyFiles = () => widePlan(8).replace(/"src\/m(\d+)\.mjs"/g, (_, n) => Array.from({ length: 10 }, (__, k) => `"src/${'d'.repeat(80)}/m${n}-${k}.mjs"`).join(', '));

test('E127: a sweep above the command cap is split into consecutive calls', () => withSandbox(async (sb) => {
  const first = makeSim(sb);
  const r = await first.go(launchArgs(sb));
  assert.equal(r.status, 'done', JSON.stringify(r));
  assert.deepEqual(sweepCalls(first), [], 'nothing committed yet: no sweep call');
  put(sb, readState(sb).steps[7].files[0], '// fixed after the commit\n');
  const sim = makeSim(sb);
  const r2 = await sim.go(launchArgs(sb));
  assert.equal(r2.status, 'done', JSON.stringify(r2));
  const calls = sweepCalls(sim);
  assert.ok(calls.length > 1);
  assert.deepEqual(labels(calls), calls.map((_, k) => `sweep:git-status-${k + 1}`));
  assert.ok(calls.every((c) => c.cmd.length <= 6000));
  const sent = calls.flatMap((c) => JSON.parse(decodeURIComponent(/--dirty '([^']*)'/.exec(c.cmd)[1])).map((s) => s.n));
  assert.deepEqual(sent, [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual([1, 8].map((n) => commitsOf(sb, n)), [1, 2]);
  const files = readState(sb).steps.flatMap((s) => s.files);
  assert.ok(files.length > 8 && files.every((f) => f.length <= 100), 'several short paths per step');
}, { plan: manyFiles() }));

test('E127: --dirty lets git match the paths: ./, a folder with or without the slash, // and an absolute path inside the root', () => withSandbox((sb) => {
  put(sb, 'src/a.mjs', 'a\n');
  put(sb, 'src/dir/b.mjs', 'b\n');
  put(sb, 'src/clean.mjs', 'c\n');
  commitAll(sb, ['src/a.mjs', 'src/dir/b.mjs', 'src/clean.mjs'], 'base');
  put(sb, 'src/a.mjs', 'changed\n');
  put(sb, 'src/dir/b.mjs', 'changed\n');
  // The root as git spells it, so that the absolute path is inside it also where the temporary folder has an alias.
  const root = sh(sb.dir, 'git', ['rev-parse', '--show-toplevel']).trim();
  for (const form of ['./src/a.mjs', 'src/dir', 'src/dir/', 'src//a.mjs', `${root}/src/a.mjs`]) {
    const r = runCommitStep(dirtyArgs({ dir: root }, [{ n: 1, files: [form] }, { n: 2, files: ['./src/clean.mjs'] }]));
    assert.equal(r.exit, 0, r.stderr);
    assert.deepEqual(r.out, { ok: true, dirty: [1] }, form);
  }
}));

test('E127 R6: --dirty marks every step that lists a changed file, in order and once, also inside an untracked folder', () => withSandbox((sb) => {
  put(sb, 'src/new/shared.mjs', 'x\n');
  put(sb, 'src/new/own.mjs', 'x\n');
  const r = dirtyOf(sb, [{ n: 3, files: ['check.mjs'] }, { n: 2, files: ['src/new/shared.mjs', 'src/new/own.mjs'] }, { n: 1, files: ['src/new/shared.mjs'] }]);
  assert.equal(r.exit, 0, r.stderr);
  assert.deepEqual(r.out, { ok: true, dirty: [1, 2] });
  assert.deepEqual(dirtyOf(sb, [{ n: 3, files: ['check.mjs'] }]).out, { ok: true, dirty: [] });
}));

test('E127 R6: --dirty marks a rename by both of its paths', () => withSandbox((sb) => {
  put(sb, 'src/old-name.mjs', 'a long enough line to be found as a rename\n');
  put(sb, 'src/z.mjs', 'z\n');
  commitAll(sb, ['src/old-name.mjs', 'src/z.mjs'], 'base');
  sh(sb.dir, 'git', ['mv', 'src/old-name.mjs', 'src/new-name.mjs']);
  put(sb, 'src/z.mjs', 'changed\n');
  assert.match(sh(sb.dir, 'git', ['status', '--porcelain']), /^R {2}src\/old-name\.mjs -> src\/new-name\.mjs$/m);
  const r = dirtyOf(sb, [{ n: 1, files: ['src/old-name.mjs'] }, { n: 2, files: ['src/new-name.mjs'] }, { n: 3, files: ['src/z.mjs'] }, { n: 4, files: ['check.mjs'] }]);
  assert.equal(r.exit, 0, r.stderr);
  assert.deepEqual(r.out, { ok: true, dirty: [1, 2, 3] });
}));

test('E127 R6: --dirty reads the listed files as names, never as globs or pathspec magic', () => withSandbox((sb) => {
  // A leading colon is pathspec magic without --literal-pathspecs; Windows has no such file name.
  const odd = process.platform === 'win32' ? 'odd[1].txt' : ':odd[1].txt';
  put(sb, odd, 'x\n');
  put(sb, 'a1.txt', 'x\n');
  const r = dirtyOf(sb, [{ n: 1, files: ['a[1].txt'] }, { n: 2, files: [odd] }]);
  assert.equal(r.exit, 0, r.stderr);
  assert.deepEqual(r.out, { ok: true, dirty: [2] });
}));

test('E127: --dirty gives the status stage on a git error and exits 2 on a bad load', () => withSandbox((sb) => {
  const failed = runCommitStep(['--root', join(sb.dir, 'nowhere'), '--dirty', encodeURIComponent('[{"n":1,"files":["a"]}]')]);
  assert.equal(failed.exit, 1, failed.stderr);
  assert.deepEqual([failed.out.ok, failed.out.stage], [false, 'status']);
  assert.ok(failed.out.error.length > 0 && failed.out.error.length <= 400);
  const bad = [{}, [], [null], [{ n: '1', files: ['a'] }], [{ n: 1 }], [{ n: 1, files: [] }], [{ n: 1, files: [''] }]];
  for (const args of [...bad.map((load) => dirtyArgs(sb, load)), ['--root', sb.dir, '--dirty', '%'], ['--dirty', encodeURIComponent('[{"n":1,"files":["a"]}]')], [...dirtyArgs(sb, [{ n: 1, files: ['a'] }]), '--nonce', 'N']]) {
    const r = runCommitStep(args);
    assert.equal(r.exit, 2, args.join(' '));
    assert.equal(r.out, null);
    assert.match(r.stderr, /usage/i);
    assert.match(r.stderr, /--dirty/);
  }
}));

// ---- E127 AC3: slices 1..n-1 of a signed read are read in one parallel() call
const sliceIndex = (c) => Number(/ --slice (\d+) /.exec(c.cmd)?.[1] ?? -1);
// The runner calls of the first signed read: every call before the first one that is not a read.
const openingReads = (sim) => {
  const runs = byAgent(sim, RUNNER);
  const end = runs.findIndex((c) => !/ read /.test(c.cmd));
  return end < 0 ? runs : runs.slice(0, end);
};
const stopAtImpl = { impl: () => ({ status: 'BLOCKED', summary: 'stop here: this test looks at the first read', checks: [] }) };

test('E127 AC3: slice 0 is read alone and slices 1..n-1 of a big state in one parallel() call', () => withSandbox(async (sb) => {
  const sim = makeSim(sb, stopAtImpl);
  await sim.go(launchArgs(sb));
  const [head, ...rest] = openingReads(sim);
  assert.ok(rest.length >= 2, `several slices: ${rest.length + 1}`);
  assert.equal(head.o.label, 'read-slice0');
  assert.equal(head.par, null, 'slice 0 is read outside parallel()');
  assert.deepEqual(rest.map((c) => c.o.label), rest.map((c, i) => `read-slice${i + 1}`));
  assert.ok(rest[0].par !== null && rest.every((c) => c.par === rest[0].par), 'slices 1..n-1 share one parallel() call');
  assert.ok(rest.every((c) => head.seq < c.seq), 'slice 0 comes first');
}, { plan: widePlan(40) }));

test('E127 AC3: the nonces of slices 1..n-1 are taken in order of k before any of them runs', () => withSandbox(async (sb) => {
  const sim = makeSim(sb, stopAtImpl);
  // a runtime that starts the jobs of a parallel() call in reverse order
  const reversed = (fns) => sim.parallel(fns.slice().reverse()).then((r) => r.reverse());
  await runWorkflow(launchArgs(sb), sim.agent, reversed, () => {}, () => {}, {});
  const [, ...rest] = openingReads(sim);
  assert.ok(rest.length >= 2 && sliceIndex(rest[0]) === rest.length, 'the last slice started first');
  const seqs = rest.slice().sort((a, b) => sliceIndex(a) - sliceIndex(b)).map((c) => Number(/ --nonce '[0-9a-f]+-(\d+)' /.exec(c.cmd)[1]));
  assert.deepEqual(seqs, seqs.map((_, i) => seqs[0] + i));
}, { plan: widePlan(40) }));

test('E127 AC3: with several slices failing, the read gives the reason of the lowest one after all were read', () => withSandbox(async (sb) => {
  const sim = makeSim(sb, { runner: (rec) => {
    if (!/ read /.test(rec.cmd)) return undefined;
    if (sliceIndex(rec) === 1) return { exit: 0, stdout: 'no json here' };
    return sliceIndex(rec) === 2 ? { exit: 0, stdout: null } : undefined;
  } });
  const r = await sim.go(launchArgs(sb));
  assert.equal(r.status, 'error', JSON.stringify(r));
  assert.match(JSON.stringify(r), /the slice is not an object/);
  assert.doesNotMatch(JSON.stringify(r), /returned no output/);
  const got = labels(byAgent(sim, RUNNER));
  const total = JSON.parse(execLine(sb, byAgent(sim, RUNNER)[0].cmd).stdout).slices;
  assert.equal(got.length, total + 4, 'every slice once and two retries of each bad one, in one round');
  for (const k of [1, 2]) assert.ok(got.includes(`read-slice${k}-retry3`));
}, { plan: widePlan(40) }));

test('E127 AC3: a slice job that parallel() returns as null fails the read as "no answer"', () => withSandbox(async (sb) => {
  const sim = makeSim(sb, stopAtImpl);
  const lossy = (fns) => sim.parallel(fns).then((r) => r.map((x, i) => (i === 1 ? null : x)));
  const r = await runWorkflow(launchArgs(sb), sim.agent, lossy, () => {}, () => {}, {});
  assert.equal(r.status, 'error', JSON.stringify(r));
  assert.match(JSON.stringify(r), /slice 2: no answer/);
}, { plan: widePlan(40) }));

// ---- E162: each finding of the final review goes to the step that can fix it

const finding = (file, description) => ({ severity: 'important', ...(file && { file }), description });
// The first final review returns the findings; the next ones approve.
const finalOnce = (issues) => {
  let first = true;
  return { final: () => { if (!first) return undefined; first = false; return { issues, headSha: 'abc', clean: true, commitsInRange: 0 }; } };
};
const fixes = (sim) => {
  const seq = byAgent(sim, FINAL)[0].seq;
  return byAgent(sim, IMPL).filter((c) => c.seq > seq);
};
const finalDefects = (st) => st.history.filter((h) => h.event === 'final-gate' && h.value === 'defects');

test('E162: findings in files of two steps go back to each step with only its own findings', () => withSandbox(async (sb) => {
  const sim = makeSim(sb, finalOnce([finding('src/a.mjs', 'ALPHA-DEFECT'), finding('src/c.mjs', 'GAMMA-DEFECT')]));
  const r = await sim.go(launchArgs(sb));
  assert.equal(r.status, 'done', JSON.stringify(r));
  const got = fixes(sim);
  assert.deepEqual(got.map((c) => c.step), [1, 3]);
  assert.match(got[0].prompt, /ALPHA-DEFECT/);
  assert.doesNotMatch(got[0].prompt, /GAMMA-DEFECT/);
  assert.match(got[1].prompt, /GAMMA-DEFECT/);
  assert.doesNotMatch(got[1].prompt, /ALPHA-DEFECT/);
  const st = readState(sb);
  assert.deepEqual(finalDefects(st).map((h) => h.steps), [[1, 3]]);
  assert.equal(st.finalGate.rounds, 2);
}));

// C1: T3 also modifies the file T1 creates.
const sharedFilePlan = readFileSync(FIXTURE_PLAN, 'utf8').replace(/\r\n/g, '\n')
  .replace('"create": ["src/c.mjs"], "modify": []', '"create": ["src/c.mjs"], "modify": ["src/a.mjs"]');

test('E162: a file listed by two passed steps goes to the step with the highest number', () => withSandbox(async (sb) => {
  assert.ok(readState(sb).steps[2].files.includes('src/a.mjs'));
  const sim = makeSim(sb, finalOnce([finding('src/a.mjs', 'ALPHA-DEFECT'), finding('src/a.mjs', 'BETA-DEFECT')]));
  const r = await sim.go(launchArgs(sb));
  assert.equal(r.status, 'done', JSON.stringify(r));
  const got = fixes(sim);
  assert.deepEqual(got.map((c) => c.step), [3]);
  assert.match(got[0].prompt, /ALPHA-DEFECT/);
  assert.match(got[0].prompt, /BETA-DEFECT/);
}, { plan: sharedFilePlan }));

test('E162: a finding that no step owns stops at once and dispatches no fix', () => withSandbox(async (sb) => {
  const sim = makeSim(sb, finalOnce([finding(null, 'NOFILE-DEFECT'), finding('src/nobody.mjs', 'STRAY-DEFECT'), finding('src/a.mjs', 'ALPHA-DEFECT')]));
  const r = await sim.go(launchArgs(sb));
  assert.equal(r.status, 'stopped', JSON.stringify(r));
  assert.equal(r.stop.kind, 'ask');
  assert.match(r.stop.question, /that no passed step owns/);
  assert.equal(byAgent(sim, FINAL).length, 1);
  assert.deepEqual(fixes(sim), []);
  assert.match(r.stop.findings, /no owner: [^]*NOFILE-DEFECT[^]*STRAY-DEFECT/);
  assert.match(r.stop.findings, /T1: [^\n]*ALPHA-DEFECT/);
  assert.equal(readState(sb).finalGate.rounds, 0);
}));

test('E162: a finding owned by an external step stops at once', () => withExternal(async (sb) => {
  const item = `plan:T3@${readState(sb).plan.digest}`;
  const sim = makeSim(sb, finalOnce([finding('src/c.mjs', 'GAMMA-DEFECT')]));
  const r = await sim.go(launchArgs(sb, { authorizeExternal: [item] }));
  assert.equal(r.status, 'stopped', JSON.stringify(r));
  assert.equal(r.stop.kind, 'ask');
  assert.match(r.stop.question, /in files of an external step/);
  assert.equal(byAgent(sim, FINAL).length, 1);
  assert.deepEqual(fixes(sim), []);
  assert.match(r.stop.findings, /T3 \(external\): [^\n]*GAMMA-DEFECT/);
  assert.equal(readState(sb).steps[2].status, 'pass');
}));

test('E162: a file listed only by a stopped or skipped step has no owner', () => {
  const { findingGroups } = loadPure(join(HERE, 'coordinator.js'));
  const state = { steps: [
    { n: 1, status: 'pass', files: ['src/a.mjs'] },
    { n: 2, status: 'stopped', external: true, files: ['src/b.mjs'] },
    { n: 3, status: 'skip', files: ['src/c.mjs', 'src/a.mjs'] },
  ] };
  const got = findingGroups(state, [finding('src/b.mjs', 'BETA-DEFECT'), finding('src/c.mjs', 'GAMMA-DEFECT'), finding('src/a.mjs', 'ALPHA-DEFECT')]);
  assert.deepEqual(got.map((g) => [g.n, g.external]), [[null, false], [1, false]]);
  assert.match(got[0].text, /BETA-DEFECT[^]*GAMMA-DEFECT/);
  assert.doesNotMatch(got[0].text, /ALPHA-DEFECT/);
});

// ---- E163: concerns and non-blocking findings reach whoever decides

// The implementation (never the fix) of each step in `by` returns DONE_WITH_CONCERNS with that text, after writing the files of the step.
const concerned = (sb, by) => (n, rec) => {
  if (!(n in by) || !/:impl/.test(rec.o.label)) return undefined;
  for (const f of readState(sb).steps.find((s) => s.n === n).files ?? []) {
    mkdirSync(dirname(join(sb.dir, f)), { recursive: true });
    writeFileSync(join(sb.dir, f), `// step ${n}, ${rec.o.label}\n`);
  }
  return { status: 'DONE_WITH_CONCERNS', summary: `T${n} first pass`, concerns: by[n], checks: [{ command: `node --test t${n}`, output: 'ok', exit: 0 }] };
};
const noteOf = (sb, n) => readState(sb).steps.find((s) => s.n === n).note;
const verdict = (issues) => ({ issues, headSha: 'abc', clean: true, commitsInRange: 0 });
const minorFinding = (description) => ({ severity: 'minor', description });

test('E163: the concerns of a DONE_WITH_CONCERNS step are kept in its note', () => withSandbox(async (sb) => {
  const sim = makeSim(sb, { impl: concerned(sb, { 1: 'queries  never\nran | on the real system', 3: '   ' }) });
  const r = await sim.go(launchArgs(sb));
  assert.equal(r.status, 'done', JSON.stringify(r));
  assert.equal(noteOf(sb, 1), 'CONCERNS: queries never ran / on the real system | T1 first pass');
  assert.equal(noteOf(sb, 2), 'T2 done: src/b.mjs tests/b.test.mjs');
  assert.equal(noteOf(sb, 3), 'T3 first pass');
}));

test('E163: a long concern is cut inside the 400 characters of the note', () => withSandbox(async (sb) => {
  const sim = makeSim(sb, { impl: concerned(sb, { 1: 'long '.repeat(120) }) });
  const r = await sim.go(launchArgs(sb));
  assert.equal(r.status, 'done', JSON.stringify(r));
  assert.equal(noteOf(sb, 1).length, 400);
  assert.ok(noteOf(sb, 1).startsWith('CONCERNS: long '));
}));

test('E163: the authorize stop shows the concerns of the dependencies', () => withExternal(async (sb) => {
  const sim = makeSim(sb, { impl: concerned(sb, { 1: 'ONE-CONCERN', 2: 'TWO-CONCERN' }) });
  const r = await sim.go(launchArgs(sb, { authorizeExternal: undefined }));
  assert.equal(r.status, 'stopped', JSON.stringify(r));
  assert.equal(r.stop.kind, 'authorize');
  assert.ok(r.stop.items[0].concerns?.startsWith('T1 CONCERNS: ONE-CONCERN'), JSON.stringify(r.stop));
  assert.doesNotMatch(r.stop.items[0].concerns, /TWO-CONCERN/);
  const sim2 = makeSim(sb);
  const r2 = await sim2.go(launchArgs(sb, { authorizeExternal: undefined }));
  assert.equal(r2.status, 'stopped', JSON.stringify(r2));
  assert.equal(implOf(sim2, 1), undefined);
  assert.ok(r2.stop.items[0].concerns?.startsWith('T1 CONCERNS: '), JSON.stringify(r2.stop));
  const sim3 = makeSim(sb);
  const r3 = await sim3.go(launchArgs(sb, { authorizeExternal: [r.stop.items[0].item] }));
  assert.equal(r3.status, 'done', JSON.stringify(r3));
  assert.match(r3.notes, /T1 CONCERNS: ONE-CONCERN/);
}));

test('E163: done returns the non-blocking findings of the final review', async () => {
  await withSandbox(async (sb) => {
    const sim = makeSim(sb, { impl: concerned(sb, { 1: 'ONE-CONCERN' }), final: () => verdict([minorFinding('SMALL-FINDING'), null]) });
    const r = await sim.go(launchArgs(sb));
    assert.equal(r.status, 'done', JSON.stringify(r));
    assert.match(r.notes, /^\[minor\] SMALL-FINDING\nT1 CONCERNS: ONE-CONCERN \| T1 first pass$/);
  });
  await withSandbox(async (sb) => {
    const r = await makeSim(sb).go(launchArgs(sb));
    assert.equal(r.status, 'done', JSON.stringify(r));
    assert.equal('notes' in r, false);
  });
  await withSandbox(async (sb) => {
    let round = 0;
    const sim = makeSim(sb, {
      impl: concerned(sb, { 1: 'ONE-CONCERN' }),
      final: () => verdict(++round === 1 ? [finding('src/a.mjs', 'BLOCKING'), minorFinding('FIRST-MINOR')] : [minorFinding('SECOND-MINOR')]),
    });
    const r = await sim.go(launchArgs(sb));
    assert.equal(r.status, 'done', JSON.stringify(r));
    assert.deepEqual(fixes(sim).map((c) => c.step), [1]);
    assert.match(r.notes, /SECOND-MINOR/);
    assert.doesNotMatch(r.notes, /FIRST-MINOR|BLOCKING/);
    assert.match(r.notes, /T1 CONCERNS: ONE-CONCERN/);
  });
  await withSandbox(async (sb) => {
    const long = 'long '.repeat(120);
    const outside = { severity: 'important', category: 'fora-do-escopo', description: 'OUTSIDE-FINDING' };
    const sim = makeSim(sb, { impl: concerned(sb, { 1: long, 2: long, 3: long, 4: long }), final: () => verdict([outside]) });
    const r = await sim.go(launchArgs(sb));
    assert.equal(r.status, 'done', JSON.stringify(r));
    assert.equal(r.notes.length, 1200);
    assert.ok(r.notes.startsWith('[important/fora-do-escopo] OUTSIDE-FINDING\nT1 CONCERNS: '), r.notes);
  });
});

test('E163: a fix without concerns keeps the concern of the step', () => withSandbox(async (sb) => {
  let first = true;
  const sim = makeSim(sb, {
    impl: concerned(sb, { 1: 'ONE-CONCERN' }),
    review: (rec) => { if (reviewStep(rec) !== 1 || !first) return undefined; first = false; return DEFECT; },
  });
  const r = await sim.go(launchArgs(sb, { authorizeExternal: undefined }));
  assert.equal(r.status, 'stopped', JSON.stringify(r));
  assert.equal(r.stop.kind, 'authorize');
  assert.ok(byAgent(sim, IMPL).some((c) => c.o.label === 'T1:fix1'));
  assert.ok(r.stop.items[0].concerns?.startsWith('T1 CONCERNS: ONE-CONCERN'), JSON.stringify(r.stop));
  assert.match(noteOf(sb, 1), /^CONCERNS: ONE-CONCERN \| T1 done: /);
}, { plan: readFileSync(EXTERNAL_PLAN, 'utf8').replace('{ "ambiguity": 0, "reasoning": 1, "blast": 0, "verifiability": 0 }', GATED_SCORE) }));

test('E164: an ask stop lists the accepted answer values of each step', async () => {
  await withExternal(async (sb) => {
    const item = `plan:T3@${readState(sb).plan.digest}`;
    const sim = makeSim(sb, { impl: (n) => (n === 3 ? dieAfterWriting(sb, 3) : undefined) });
    await assert.rejects(sim.go(launchArgs(sb, { authorizeExternal: [item] })), /killed/);
    const r = await makeSim(sb).go(launchArgs(sb));
    assert.equal(r.stop?.kind, 'ask', JSON.stringify(r));
    assert.deepEqual(r.stop.manual.find((m) => m.step === 3).accepts, ['done', 'no', 'rerun']);
    const st = readState(sb);
    st.manual.push({ kind: 'open-question', step: 99, text: 'orphan', open: true });
    writeFileSync(sb.stateFile, JSON.stringify(st, null, 2) + '\n');
    const r2 = await makeSim(sb).go(launchArgs(sb));
    assert.equal(r2.stop?.kind, 'ask', JSON.stringify(r2));
    assert.deepEqual(r2.stop.manual.find((m) => m.step === 99).accepts, []);
  });
  await withExternal(async (sb) => {
    const sim = makeSim(sb, { review: (rec) => (/T3:prelaunch/.test(rec.o.label) ? DEFECT : undefined) });
    const r = await sim.go(launchArgs(sb, { authorizeExternal: undefined }));
    assert.equal(r.stop?.kind, 'ask', JSON.stringify(r));
    const st = readState(sb);
    assert.equal(st.steps[2].status, 'skip-manual');
    assert.deepEqual(r.stop.manual.find((m) => m.step === 3).accepts, ['done', 'no', 'value']);
    assert.equal(preLaunch(sim).length, 1);
    assert.ok(st.manual.length && st.manual.every((m) => !('accepts' in m)), JSON.stringify(st.manual));
  });
});

// ---- E165: external steps of every wave are pre-reviewed before the first launch

test('E165: an early pre-launch hold lets the earlier waves run', () => withExternal(async (sb) => {
  const sim = makeSim(sb, { review: (rec) => (/T3:prelaunch/.test(rec.o.label) ? DEFECT : undefined) });
  const r = await sim.go(launchArgs(sb, { authorizeExternal: undefined }));
  assert.equal(r.status, 'stopped', JSON.stringify(r));
  assert.equal(r.stop.kind, 'ask', JSON.stringify(r));
  assert.equal(preLaunch(sim).length, 1);
  assert.ok(preLaunch(sim)[0].seq < implOf(sim, 1).seq, 'T3 is reviewed before the implementer of T1');
  for (const n of [1, 2, 4]) assert.ok(implOf(sim, n), `the implementer of T${n} runs`);
  assert.equal(implOf(sim, 3), undefined, 'the implementer of T3 never runs');
  assert.ok(r.stop.manual.some((m) => m.step === 3 && m.kind === 'prelaunch-failed'), JSON.stringify(r.stop.manual));
}));

const NOT_YET = 'Files that earlier steps create may not exist yet.';

test('E165: authorization is still asked only when the step is ready', () => withExternal(async (sb) => {
  const digest = readState(sb).plan.digest;
  const sim = makeSim(sb);
  const r = await sim.go(launchArgs(sb, { authorizeExternal: undefined }));
  assert.equal(r.status, 'stopped', JSON.stringify(r));
  assert.equal(r.stop.kind, 'authorize', JSON.stringify(r));
  assert.deepEqual(r.stop.items, [{ item: `plan:T3@${digest}`, step: 3, title: 'Módulo c' }]);
  assert.equal(preLaunch(sim).length, 1);
  assert.ok(preLaunch(sim)[0].seq < implOf(sim, 1).seq, 'T3 is reviewed before the implementer of T1');
  assert.ok(preLaunch(sim)[0].prompt.includes(NOT_YET), preLaunch(sim)[0].prompt);
  const st = readState(sb);
  assert.deepEqual([st.steps[0].status, st.steps[1].status], ['pass', 'pass']);
  assert.equal(st.steps[2].preLaunchReview, 'pass');
  assert.equal(st.steps[2].authorized, null);
}));

test('E165: a lost early reviewer blocks before wave 1 and unblock retries it', () => withExternal(async (sb) => {
  const sim = makeSim(sb, { review: (rec) => (/T3:prelaunch/.test(rec.o.label) ? 'nothing' : undefined) });
  const r = await sim.go(launchArgs(sb, { authorizeExternal: undefined }));
  assert.equal(r.status, 'stopped', JSON.stringify(r));
  assert.equal(r.stop.kind, 'ask', JSON.stringify(r));
  assert.match(r.stop.question, /the pre-launch reviewer of external step T3 returned nothing 3 times/);
  assert.equal(byAgent(sim, IMPL).length, 0, 'nothing is launched');
  assert.equal(preLaunch(sim).length, 3);
  assert.ok(preLaunch(sim)[0].prompt.includes(NOT_YET), preLaunch(sim)[0].prompt);
  const st = readState(sb);
  assert.equal(st.run.status, 'blocked');
  assert.deepEqual([st.steps[2].status, st.steps[2].preLaunchReview, st.steps[2].authorized], ['pending', null, null]);
  assert.ok(st.manual.every((m) => m.kind !== 'prelaunch-failed'), JSON.stringify(st.manual));
  const sim2 = makeSim(sb);
  await sim2.go(launchArgs(sb, { authorizeExternal: undefined, answers: [{ event: 'unblock' }] }));
  assert.equal(preLaunch(sim2).length, 1, 'the review of T3 is asked again');
  assert.equal(readState(sb).steps[2].preLaunchReview, 'pass');
}));
