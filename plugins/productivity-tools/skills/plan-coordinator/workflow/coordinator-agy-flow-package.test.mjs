// coordinator-agy.py: estaticos, o fluxo completo, o diff do passo, o pacote do revisor final e o prune.
// Runtime simulado e helpers: fixtures/coordinator-agy-harness.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fnv1a } from '../../../lib/plan-digest.mjs';
import { PLUGIN, SCRIPT, PROGRESS, read, PY, pyTest, routingPlan, shq, sh, withSandbox, readState, launchArgs, runScript, agents, procs, implOf, stageOf, STEP_ID } from './fixtures/coordinator-agy-harness.mjs';

// ---- estaticos (sem Python)
test('AC4: coordinator-agy.py exists, never uses a shell string, cmd.exe or a script-runner and keeps only Claude tiers', () => {
  assert.ok(fs.existsSync(SCRIPT), 'coordinator-agy.py must exist');
  const src = read(SCRIPT);
  assert.ok(!/shell\s*=\s*True/.test(src), 'no shell=True');
  assert.ok(!/cmd\.exe/i.test(src), 'no cmd.exe');
  assert.ok(!/role\s*=\s*['"]script-runner['"]/.test(src), 'no script-runner dispatch');
  assert.ok(!/--tier/.test(src), 'the script never sends --tier to progress.mjs');
  assert.ok(!/subagent_type/.test(src), 'no subagent_type');
  assert.ok(/agyModelFor/.test(src) && /call_lib/.test(src), 'routing goes through the lib bridge');
  assert.ok(!/\bS_IMPL\s*=|\bS_TASKREVIEW\s*=|\bS_REVIEW\s*=/.test(src), 'the schemas are extracted from coordinator.js, not copied');
  assert.ok(!/hashlib|zlib|0x811c9dc5|0x01000193/.test(src), 'hashes are never reimplemented in Python');
});

// ---- o fluxo completo
pyTest('AC4/C1/C2: four routed steps run with agyModelFor on the implementer, pro on the reviewers and per-step commits on real git', () => withSandbox(async (sb) => {
  const run = runScript(launchArgs(sb));
  assert.equal(run.result.status, 'done', JSON.stringify(run.result) + run.stderr);
  const roles = new Set(run.events.filter((e) => e.kind === 'agent').map((e) => e.role));
  assert.deepEqual([...roles].sort(), ['final-reviewer', 'implementer', 'task-reviewer'], 'no script-runner and no other role');
  assert.ok(agents(run).every((e) => e.type_name === 'self'), 'type_name self');
  // C1 (vector 5: sonnet/high, gate false) -> pro; C2 (vector 17: haiku, gate true) -> executor flash_lite; sonnet/medium -> flash; haiku/low -> flash_lite
  assert.equal(implOf(run, 1).model, 'flash_lite', 'T1: haiku, flash_lite executor even with the gate');
  assert.equal(implOf(run, 2).model, 'flash', 'T2: sonnet/medium');
  assert.equal(implOf(run, 3).model, 'pro', 'T3: sonnet/high');
  assert.equal(implOf(run, 4).model, 'flash_lite', 'T4: haiku/low');
  const st = readState(sb);
  assert.deepEqual(st.steps.map((s) => [s.tier, s.effort, s.gate]), [['haiku', 'low', true], ['sonnet', 'medium', false], ['sonnet', 'high', false], ['haiku', 'low', false]]);
  // the reviewer exists only for the gated step, and runs on pro; the final review runs on pro
  const reviews = agents(run, 'task-reviewer');
  assert.equal(reviews.length, 1, 'only T1 has a gate (T3 has none)');
  assert.equal(reviews[0].step, 1);
  assert.equal(reviews[0].model, 'pro');
  assert.deepEqual(agents(run, 'final-reviewer').map((e) => e.model), ['pro']);
  // the prompt starts with the body of the agent (the frontmatter is gone) and the structured schemas come from coordinator.js
  const body = read(path.join(PLUGIN, 'agents', 'implementer.md')).replace(/^---\n[\s\S]*?\n---[ \t]*\n/, '');
  assert.ok(implOf(run, 1).prompt.startsWith(body.slice(0, 200)), 'the prompt of the implementer starts with its agent body');
  assert.ok(implOf(run, 1).schema.includes('status') && implOf(run, 1).schema.includes('checks'));
  assert.ok(reviews[0].schema.includes('verdicts') && reviews[0].schema.includes('spec'));
  assert.ok(implOf(run, 1).prompt.includes('/docs/plans/fx/briefs/T1.md'));
  assert.match(implOf(run, 3).prompt, /HANDOFF T1: T1 done/);
  assert.equal(implOf(run, 1).snap['1'], 'launched', 'the launch is written before the implementer runs');
  assert.equal(implOf(run, 3).snap['1'], 'pass', 'T3 starts after the pass report of T1 is written');
  // every process is a list (shell=False): node and git for the state and the repository, Git Bash only for the test command
  const ps = procs(run);
  assert.ok(ps.every((p) => Array.isArray(p.argv) && p.shell === false), 'shell=False, argv lists');
  const programs = new Set(ps.map((p) => path.basename(p.argv[0]).replace(/\.exe$/i, '').toLowerCase()));
  for (const p of programs) assert.ok(['node', 'git', 'bash'].includes(p), `unexpected program ${p}`);
  assert.ok(ps.some((p) => p.argv.includes('read') && p.argv.includes(PROGRESS)), 'signed reads of progress.mjs');
  assert.ok(ps.some((p) => p.argv.includes('apply') && p.argv.includes('--events')), 'signed applies of progress.mjs');
  assert.ok(ps.every((p) => !p.argv.includes('--tier')), 'no --tier is ever sent');
  const bashRuns = ps.filter((p) => path.basename(p.argv[0]).toLowerCase().startsWith('bash'));
  assert.ok(bashRuns.length >= 2 && bashRuns.every((p) => p.argv[1] === '-lc'), 'the baseline and the wave gates run through bash -lc');
  assert.ok(!/system32/i.test(bashRuns[0].argv[0]), 'never the System32 launcher');
  // per-step commits, in series, after the wave: one commit per step in the order of n, each with exactly its files
  const commitProcs = ps.filter((p) => p.argv[0] === 'git' && p.argv.includes('commit'));
  assert.deepEqual(commitProcs.map((p) => /T(\d):/.exec(p.argv.join(' '))[1]), ['1', '2', '3'], 'T4 is noCommit');
  const lastImpl = Math.max(...run.events.map((e, i) => (e.kind === 'agent' && [1, 2].includes(e.step) ? i : -1)));
  assert.ok(run.events.indexOf(commitProcs[0]) > lastImpl, 'the commits of wave 1 come after every return and the review');
  for (const s of st.steps.slice(0, 3)) {
    assert.ok(s.sha, `T${s.n} has a sha`);
    assert.equal(sh(sb.dir, 'git', ['log', '-1', '--format=%s', s.sha]), `FX T${s.n}: ${s.title}`);
    const files = sh(sb.dir, 'git', ['show', '--name-only', '--pretty=format:', s.sha]).split(/\r?\n/).filter(Boolean).sort();
    assert.deepEqual(files, [...s.files].sort(), `commit of T${s.n} holds exactly its files`);
  }
  assert.equal(st.steps[3].sha, null);
  assert.equal(st.run.status, 'completed');
  assert.ok(st.run.baseline && st.run.baseline.exit === 0, 'the baseline is recorded');
}));

pyTest('C3: progress.json keeps only Claude tiers and progress.mjs refuses a Gemini tier with tier-down', () => withSandbox(async (sb) => {
  const run = runScript(launchArgs(sb));
  assert.equal(run.result.status, 'done', JSON.stringify(run.result));
  const st = readState(sb);
  for (const s of st.steps) assert.ok(['haiku', 'sonnet', 'opus'].includes(s.tier), `T${s.n} tier ${s.tier}`);
  assert.ok(!/flash|pro"|"pro/.test(JSON.stringify(st.steps.map((s) => s.tier))), 'no Gemini word in the tiers');
  // the state a Claude Code run resumes: progress.mjs reads it as completed
  const next = spawnSync(process.execPath, [PROGRESS, 'next', sb.stateFile, '--json'], { encoding: 'utf8' });
  assert.equal(next.status, 0, next.stdout + next.stderr);
  assert.equal(JSON.parse(next.stdout).action.action, 'done');
  // a fresh state: a Gemini tier on launch is refused as an unknown level
  await withSandbox(async (sb2) => {
    const ap = (...a) => spawnSync(process.execPath, [PROGRESS, 'apply', sb2.stateFile, ...a, '--json'], { encoding: 'utf8' });
    assert.equal(ap('approve-map').status, 0);
    const bad = ap('launch', '--steps', '1', '--tier', 'flash');
    assert.equal(bad.status, 1, bad.stdout + bad.stderr);
    assert.equal(JSON.parse(bad.stdout).code, 'tier-down');
    assert.equal(readState(sb2).steps[0].status, 'pending', 'nothing was written');
  });
}));

// ---- diff do passo, pacote do revisor final e prune
// Os arquivos dos passos 1 e 2 (T1 tem portao de revisao), ja commitados: o diff de cada um contra HEAD tem conteudo.
const SEED = ['src/a.mjs', 'tests/a.test.mjs', 'src/b.mjs', 'tests/b.test.mjs'];
const PLUGIN_FWD = PLUGIN.replace(/\\/g, '/');
const gitDirOf = (sb) => sh(sb.dir, 'git', ['rev-parse', '--absolute-git-dir']);
const rootOf = (sb) => sh(sb.dir, 'git', ['rev-parse', '--show-toplevel']);
const planId = (sb) => `FX_${fnv1a(`FX|${readState(sb).plan.path}`)}`;
const pruneProcs = (run) => procs(run).filter((p) => p.argv.includes('prune'));
const BLOCK_REVIEW_DIR = (sb) => {
  fs.mkdirSync(path.join(gitDirOf(sb), 'pt-evidence'), { recursive: true });
  fs.writeFileSync(path.join(gitDirOf(sb), 'pt-evidence', 'review'), 'a file where the folder should be\n');
};
// Nenhum prompt de revisor manda ler um diff numa saida de terminal.
const assertNoRawDiff = (stage) => {
  assert.ok(!stage.includes('diff HEAD --'), stage);
  assert.doesNotMatch(stage, /git -C [^\n]*? diff /);
  assert.ok(!stage.includes('log -p'), stage);
};

pyTest('E63 AC1 package: the reviewers read files of pt-evidence/review that exist at the call and the done run prunes them', () => withSandbox(async (sb) => {
  const gitDir = gitDirOf(sb);
  const id = planId(sb);
  const root = rootOf(sb);
  const run = runScript(launchArgs(sb));
  assert.equal(run.result.status, 'done', JSON.stringify(run.result) + run.stderr);
  const [task] = agents(run, 'task-reviewer');
  const [final] = agents(run, 'final-reviewer');
  for (const [e, name] of [[task, `${id}-T1.diff`], [final, `${id}-final.txt`]]) {
    assert.ok(e.files.length >= 1, `${e.role} cites a file: ${stageOf(e)}`);
    assert.deepEqual(e.files.map((f) => f.path), [`${gitDir}/pt-evidence/review/${name}`]);
    assert.ok(e.files.every((f) => f.size > 0), `${e.role}: ${JSON.stringify(e.files)}`);
    assertNoRawDiff(stageOf(e));
    for (const f of e.files) assert.ok(!fs.existsSync(f.path), `${f.path} is pruned after done`);
  }
  const paths = "'src/a.mjs' 'tests/a.test.mjs'";
  assert.match(stageOf(task), /\nRange: the step is not committed yet\. Its diff against HEAD is in [^ \n]+-T1\.diff \(sha256 [0-9a-f]{64}, [1-9]\d* lines\): read that file \(Read, offset\/limit\), never git diff in a Bash output\. /);
  assert.ok(stageOf(task).includes(`never git diff in a Bash output. List new files with git -C ${shq(root)} status --porcelain -- ${paths}, then read each file of the step.\n`), stageOf(task));
  assert.ok(stageOf(final).includes(`\nDiff: the review package ${gitDir}/pt-evidence/review/${id}-final.txt (written by review-package.mjs: read it with Read offset/limit, never git diff in a Bash output), and git -C ${shq(root)} ls-files --others --exclude-standard.\nSteps:\n`), stageOf(final));
  assert.ok(!stageOf(final).includes('worktree.diff'), 'per-step commits need no worktree diff');
  const base = readState(sb).run.base;
  assert.ok(procs(run).some((p) => p.argv.join(' ') === `node ${PLUGIN_FWD}/scripts/review-package.mjs ${root} ${base} HEAD ${gitDir}/pt-evidence/review/${id}-final.txt`), 'the script writes the package from the base of the run');
  assert.deepEqual(pruneProcs(run).map((p) => p.argv.join(' ')), [`node ${PLUGIN_FWD}/scripts/capture.mjs prune --task-prefix ${id}- --cwd ${root}`]);
  assert.ok(run.events.indexOf(pruneProcs(run)[0]) > run.events.findLastIndex((p) => p.kind === 'proc' && p.argv.includes('apply')), 'the prune runs after the last write of the state');
}, { seed: SEED }));

pyTest('E63 AC1 package: with commits none the final reviewer also reads the worktree diff', () => withSandbox(async (sb) => {
  const gitDir = gitDirOf(sb);
  const id = planId(sb);
  const run = runScript(launchArgs(sb));
  assert.equal(run.result.status, 'done', JSON.stringify(run.result) + run.stderr);
  const [final] = agents(run, 'final-reviewer');
  const worktree = `${gitDir}/pt-evidence/review/${id}-worktree.diff`;
  assert.deepEqual(final.files.map((f) => f.path), [`${gitDir}/pt-evidence/review/${id}-final.txt`, worktree]);
  assert.ok(final.files.every((f) => f.size > 0), JSON.stringify(final.files));
  assert.match(stageOf(final), /\nUncommitted changes \(commits: none\): git diff HEAD is in [^ \n]+-worktree\.diff \(sha256 [0-9a-f]{64}, [1-9]\d* lines\): read that file with Read offset\/limit/);
  assertNoRawDiff(stageOf(final));
  assertNoRawDiff(stageOf(agents(run, 'task-reviewer')[0]));
  for (const f of final.files) assert.ok(!fs.existsSync(f.path), `${f.path} is pruned after done`);
}, { seed: SEED, commits: 'none' }));

// O plano do roteamento com T4 (noCommit) reescrevendo um arquivo rastreado do seed.
function noCommitFilesPlan(file) {
  const text = routingPlan();
  const m = /```json data\n([\s\S]*?)\n```/.exec(text);
  const data = JSON.parse(m[1]);
  data.tasks[3].files = { create: [], modify: [file], test: [] };
  return text.replace(m[1], JSON.stringify(data, null, 2));
}

pyTest('E63 AC1 package: per-step with a noCommit step on a tracked file cites the worktree diff', () => withSandbox(async (sb) => {
  const gitDir = gitDirOf(sb);
  const id = planId(sb);
  const root = rootOf(sb);
  const run = runScript(launchArgs(sb));
  assert.equal(run.result.status, 'done', JSON.stringify(run.result) + run.stderr);
  assert.equal(sh(sb.dir, 'git', ['status', '--porcelain', '--', 'src/d.mjs']), 'M src/d.mjs', 'the file of the noCommit step is changed and not committed');
  const [final] = agents(run, 'final-reviewer');
  const worktree = `${gitDir}/pt-evidence/review/${id}-worktree.diff`;
  assert.deepEqual(final.files.map((f) => f.path), [`${gitDir}/pt-evidence/review/${id}-final.txt`, worktree]);
  assert.ok(final.files[1].size > 0, JSON.stringify(final.files));
  assert.match(stageOf(final), /\nUncommitted changes \(noCommit steps T\d+\): git diff HEAD is in [^ \n]+-worktree\.diff \(sha256 [0-9a-f]{64}, [1-9]\d* lines\)/);
  assert.ok(stageOf(final).includes('\nUncommitted changes (noCommit steps T4): '), stageOf(final));
  assert.ok(final.files[1].text.includes('diff --git a/src/d.mjs b/src/d.mjs'), final.files[1].text);
  assert.ok(procs(run).some((p) => p.argv.join(' ') === `git -C ${root} diff HEAD -- src/d.mjs`), 'only the files of the noCommit steps');
  assertNoRawDiff(stageOf(final));
  assert.ok(!fs.existsSync(worktree), `${worktree} is pruned after done`);
}, { plan: noCommitFilesPlan('src/d.mjs'), seed: ['src/d.mjs'] }));

pyTest('E63 AC1 package: a step with only new files cites a diff of 0 lines and still says to list and read each file', () => withSandbox(async (sb) => {
  const gitDir = gitDirOf(sb);
  const id = planId(sb);
  const root = rootOf(sb);
  const run = runScript(launchArgs(sb));
  assert.equal(run.result.status, 'done', JSON.stringify(run.result) + run.stderr);
  const [task] = agents(run, 'task-reviewer');
  const file = `${gitDir}/pt-evidence/review/${id}-T1.diff`;
  assert.deepEqual(task.files.map((f) => [f.path, f.size]), [[file, 0]], 'git diff HEAD holds nothing of an untracked file');
  const empty = createHash('sha256').update('').digest('hex');
  assert.ok(stageOf(task).includes(`\nRange: the step is not committed yet. Its diff against HEAD is in ${file} (sha256 ${empty}, 0 lines): `), stageOf(task));
  const paths = "'src/a.mjs' 'tests/a.test.mjs'";
  assert.ok(stageOf(task).includes(`List new files with git -C ${shq(root)} status --porcelain -- ${paths}, then read each file of the step.\n`), stageOf(task));
  assertNoRawDiff(stageOf(task));
}));

pyTest('E63 AC1 package: when pt-evidence/review cannot be a folder the run ends done with the fallback texts', async () => {
  for (const commits of ['per-step', 'none']) {
    await withSandbox(async (sb) => {
      BLOCK_REVIEW_DIR(sb);
      const gitDir = gitDirOf(sb);
      const id = planId(sb);
      const root = rootOf(sb);
      const run = runScript(launchArgs(sb));
      assert.equal(run.result.status, 'done', `${commits}: ${JSON.stringify(run.result)}${run.stderr}`);
      const task = agents(run, 'task-reviewer')[0];
      const paths = "'src/a.mjs' 'tests/a.test.mjs'";
      assert.ok(stageOf(task).includes(`\nRange: the step is not committed yet and its diff file could not be written. Run git -C ${shq(root)} status --porcelain -- ${paths}, then read each file of the step.\n`), stageOf(task));
      assert.deepEqual(task.files, [], 'no file is cited');
      const [final] = agents(run, 'final-reviewer');
      const base = readState(sb).run.base;
      assert.ok(stageOf(final).includes(`\nDiff: run node "${PLUGIN_FWD}/scripts/review-package.mjs" ${shq(root)} ${base} HEAD "${gitDir}/pt-evidence/review/${id}-final.txt" and read that file with Read offset/limit (never git diff in a Bash output), and git -C ${shq(root)} ls-files --others --exclude-standard.\n`), stageOf(final));
      assert.ok(!stageOf(final).includes('<git-dir>'), 'the git dir was resolved');
      const none = `\nUncommitted changes (commits: none): the diff file could not be written. List them with git -C ${shq(root)} status --porcelain and read each changed file.\n`;
      assert.equal(stageOf(final).includes(none), commits === 'none', `${commits}: ${stageOf(final)}`);
      assert.ok(!stageOf(final).includes('worktree.diff'), stageOf(final));
      assertNoRawDiff(stageOf(task));
      assertNoRawDiff(stageOf(final));
    }, { seed: SEED, commits });
  }
});

// Um trecho Python sobre o modulo (sem o ponto de entrada, com a bridge carregada); o trecho preenche out.
const SNIPPET_PY = String.raw`
import json, sys
cfg = json.loads(sys.stdin.buffer.read().decode('utf-8'))
logs = []
ns = {'__name__': '__agy_workflow__', 'args': {}, 'phase': lambda *a, **k: None, 'log': logs.append}
src = open(cfg['script'], encoding='utf-8').read().split('try:\n    result = await main()')[0]
exec(compile(src, cfg['script'], 'exec'), ns)
exec(compile(open(cfg['bridge'], encoding='utf-8').read(), cfg['bridge'], 'exec'), ns)
ns.update({'PLUGIN': cfg['plugin'], 'RUN_TAG': 'tag', 'ROOT': cfg['root'], 'S': cfg['state'], 'out': {}})
exec(cfg['body'], ns)
print(json.dumps({'out': ns['out'], 'logs': logs}))
`;
function snippet(root, state, body) {
  const r = spawnSync(PY.cmd, [...PY.pre, '-I', '-X', 'utf8', '-c', SNIPPET_PY], {
    input: JSON.stringify({ script: SCRIPT, bridge: `${PLUGIN_FWD}/scripts/agy-bridge.py`, plugin: PLUGIN_FWD, root: root.replace(/\\/g, '/'), state, body: body.join('\n') }),
    encoding: 'utf8',
    timeout: 120000,
  });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout.trim());
}
const SNIPPET_STATE = (over = {}) => ({ plan: { id: 'FX', path: 'docs/plans/fx/plan.md' }, run: { base: 'HEAD', commits: 'per-step', baseline: null }, steps: [], ...over });
const STEP = (files) => `{'n': 1, 'title': 'a', 'brief': 'briefs/T1.md', 'files': ${JSON.stringify(files)}}`;

pyTest('E63 AC1 package: a step without files gets no diff file and the review prompt says there is no diff', () => withSandbox(async (sb) => {
  const { out } = snippet(sb.dir, SNIPPET_STATE(), [`out['prompt'] = review_prompt(${STEP([])}, None)`]);
  assert.ok(out.prompt.includes('\nRange: this step writes no file: there is no diff to read.\n'), out.prompt);
  assert.ok(!out.prompt.includes('pt-evidence'), out.prompt);
  assertNoRawDiff(out.prompt);
  assert.ok(!fs.existsSync(path.join(sb.dir, '.git', 'pt-evidence')), 'nothing is written');
}));

pyTest('E63 AC1 package: the step diff file holds git diff HEAD of the step files, with its sha256 and number of lines', () => withSandbox(async (sb) => {
  fs.writeFileSync(path.join(sb.dir, 'src', 'a.mjs'), '// changed\n// twice\n');
  fs.writeFileSync(path.join(sb.dir, 'src', 'b.mjs'), '// another step\n');
  const { out } = snippet(sb.dir, SNIPPET_STATE(), [`out['prompt'] = review_prompt(${STEP(['src/a.mjs'])}, None)`]);
  const file = `${gitDirOf(sb).replace(/\\/g, '/')}/pt-evidence/review/${STEP_ID}-T1.diff`;
  const text = fs.readFileSync(file, 'utf8');
  assert.equal(text.trimEnd(), sh(sb.dir, 'git', ['diff', 'HEAD', '--', 'src/a.mjs']));
  assert.ok(!text.includes('another step'), 'only the files of the step');
  const sha = createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  assert.ok(out.prompt.includes(`/pt-evidence/review/${STEP_ID}-T1.diff (sha256 ${sha}, ${text.split('\n').length - 1} lines): `), out.prompt);
}, { seed: SEED }));

pyTest('E63 AC1 package: a git failure, an invalid base or an exception give the fallback text and never raise', () => withSandbox(async (sb) => {
  const state = SNIPPET_STATE({ run: { base: 'HEAD', commits: 'none', baseline: null } });
  // um diretorio que nao existe: git nao resolve o git-dir nem o diff
  const missing = `${sb.dir.replace(/\\/g, '/')}/missing`;
  const lost = snippet(missing, state, [`out['review'] = review_prompt(${STEP(['a.txt'])}, None)`, "out['final'] = final_prompt()"]);
  assert.ok(lost.out.review.includes(`\nRange: the step is not committed yet and its diff file could not be written. Run git -C ${shq(missing)} status --porcelain -- 'a.txt', then read each file of the step.\n`), lost.out.review);
  assert.ok(lost.out.final.includes(`\nFirst run git -C ${shq(missing)} rev-parse --absolute-git-dir and use its literal output where the next line says <git-dir>.\nDiff: run node "${PLUGIN_FWD}/scripts/review-package.mjs" ${shq(missing)} HEAD HEAD "<git-dir>/pt-evidence/review/${STEP_ID}-final.txt" and read that file with Read offset/limit (never git diff in a Bash output), and git -C ${shq(missing)} ls-files --others --exclude-standard.\n`), lost.out.final);
  assert.ok(lost.out.final.includes(`\nUncommitted changes (commits: none): the diff file could not be written. List them with git -C ${shq(missing)} status --porcelain and read each changed file.\n`), lost.out.final);
  assertNoRawDiff(lost.out.final);
  assert.ok(lost.logs.length >= 3, JSON.stringify(lost.logs));
  // base que nao resolve (exit do pacote) e excecao ao gerar o pacote: o caminho do git-dir sai literal
  const root = rootOf(sb);
  const literal = (base) => `\nDiff: run node "${PLUGIN_FWD}/scripts/review-package.mjs" ${shq(root)} ${base} HEAD "${gitDirOf(sb)}/pt-evidence/review/${STEP_ID}-final.txt" and read that file with Read offset/limit`;
  const zero = '0'.repeat(40);
  const bad = snippet(root, SNIPPET_STATE({ run: { base: zero, commits: 'per-step', baseline: null } }), ["out['final'] = final_prompt()"]);
  assert.ok(bad.out.final.includes(literal(zero)), bad.out.final);
  assert.ok(!bad.out.final.includes('<git-dir>'), bad.out.final);
  const boom = snippet(root, state, [
    'real = run_cli',
    'def failing(argv, *a, **k):',
    "    if any('review-package' in str(x) or 'createHash' in str(x) for x in argv):",
    "        raise RuntimeError('package boom')",
    '    return real(argv, *a, **k)',
    'run_cli = failing',
    "out['review'] = review_prompt(" + STEP(['check.mjs']) + ', None)',
    "out['final'] = final_prompt()",
  ]);
  assert.ok(boom.out.review.includes('and its diff file could not be written.'), boom.out.review);
  assert.ok(boom.out.final.includes(literal('HEAD')), boom.out.final);
  assert.ok(boom.out.final.includes('the diff file could not be written. List them with'), boom.out.final);
  assert.ok(boom.logs.some((l) => /package boom/.test(l)), JSON.stringify(boom.logs));
}));

pyTest('E63 AC1 package: a prune that exits with an error or raises keeps the run done', async () => {
  for (const prune of ['exit', 'raise']) {
    await withSandbox(async (sb) => {
      const run = runScript(launchArgs(sb), { prune });
      assert.equal(run.result.status, 'done', `${prune}: ${JSON.stringify(run.result)}${run.stderr}`);
      assert.equal(pruneProcs(run).length, 1, `${prune}: the prune ran once`);
      assert.equal(readState(sb).run.status, 'completed');
    });
  }
});

pyTest('E63 AC1 package: a run that does not end done keeps its review files', () => withSandbox(async (sb) => {
  const run = runScript(launchArgs(sb), { review: { raise: true } });
  assert.equal(run.result.status, 'stopped', JSON.stringify(run.result) + run.stderr);
  assert.equal(pruneProcs(run).length, 0, 'no prune');
  const { path: file } = agents(run, 'task-reviewer')[0].files[0];
  assert.ok(fs.existsSync(file), file);
}, { seed: SEED }));
