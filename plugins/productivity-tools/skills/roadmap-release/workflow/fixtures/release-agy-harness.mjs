// roadmap-release-agy.py (T4 base, discovery and dry-run; T5 plan-only and the review loop; T6 run mode up to the gates of the branch). The Python script runs in a python3
// process with simulated agent(), phase() and log() (a driver compiles it with top-level await, as run_workflow does)
// over a real temporary git repository; preflight discover, the selection and the bridge run for real, so what is
// compared with the JS is the output of the same pure functions. Without Python >= 3.8 the suite skips with a reason.
// Shared by the roadmap-release-agy-*.test.mjs files of the parent folder; HERE is that folder.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PLUGIN = path.resolve(HERE, '..', '..', '..');
const WORKFLOW = path.join(HERE, 'roadmap-release-agy.py');
const TRACKER_CLI = path.join(PLUGIN, 'skills', 'roadmap-tracker', 'scripts', 'roadmap.mjs');
const PREFLIGHT = path.join(PLUGIN, 'skills', 'roadmap-release', 'scripts', 'preflight.mjs');
const CHECKER = path.join(PLUGIN, 'skills', 'roadmap-tracker', 'scripts', 'check-roadmap.mjs');
const FIXTURE_VALID = path.join(PLUGIN, 'skills', 'roadmap-tracker', 'scripts', 'fixtures', 'valid');
const SKIP_REASON = 'python >= 3.8 not found';

function detectPython() {
  for (const [cmd, pre] of [['python3', []], ['python', []], ['py', ['-3']], ['py', []]]) {
    const r = spawnSync(cmd, [...pre, '-c', 'import sys; print(sys.version_info[:2])'], { encoding: 'utf8', timeout: 20000 });
    if (r.status !== 0 || typeof r.stdout !== 'string') continue;
    const m = /\((\d+),\s*(\d+)\)/.exec(r.stdout);
    if (m && (Number(m[1]) > 3 || (Number(m[1]) === 3 && Number(m[2]) >= 8))) return { cmd, pre };
  }
  return null;
}
const PY = detectPython();

// The driver: what run_workflow provides. agent() records each call and answers from req.responses[role]: a plain value,
// or a list (one item per call of that role; the last item answers every later call). An item that is an object with
// `$effects` first performs them (`{ write: <absolute path>, text }`: the simulated agent writes a file; `{ git: [argv] }`: it runs git) and answers `$value`.
// `{ capture: { cwd, k, bash, report?, prefix?, edit? } }`: it runs the real capture.mjs of the `CAPTURE:` line of the prompt (nonce `<prefix><k>`, `prefix`
// replacing the one of the line; --brief --bash) and, unless `report` is false, appends { command, output: the printed line, exit } to the checks of a deep
// copy of `$value`; `edit: [from, to]` changes the text of the line first. A capture.mjs that prints no line raises with its stderr, report false or not.
// Each recorded call carries `files`: [{ path, size }] of every pt-evidence/review file its prompt cites, measured at the call (-1: it does not exist).
// `procs` is the argv of every subprocess.run of the script (the effects of the driver stay out).
// A `snippet` runs after the source is loaded without its entry point: it defines `async def snip()` and sees the module.
const DRIVER = [
  'import ast, asyncio, copy, json, os, re, subprocess, sys',
  "req = json.loads(sys.stdin.buffer.read().decode('utf-8'))",
  "path = os.environ['AGY_WORKFLOW']",
  'calls = []',
  'logs = []',
  'counts = {}',
  'procs = []',
  '_orig_run = subprocess.run',
  'def _recording_run(*a, **kw):',
  "    argv = a[0] if a else kw.get('args')",
  '    procs.append([str(x) for x in argv] if isinstance(argv, (list, tuple)) else [str(argv)])',
  '    return _orig_run(*a, **kw)',
  'subprocess.run = _recording_run',
  String.raw`REVIEW_FILE = re.compile(r"""(?:[A-Za-z]:)?/[^\s"'()]*pt-evidence/review/[A-Za-z0-9._-]+\.(?:txt|diff)""")`,
  String.raw`CAPTURE_LINE = re.compile(r'^CAPTURE: node "([^"]+)" run --nonce (\S+?)<k> --task (\S+)', re.M)`,
  'def run_capture(spec, prompt):',
  '    m = CAPTURE_LINE.search(prompt)',
  '    if not m:',
  "        raise RuntimeError('capture effect: the prompt has no CAPTURE: line')",
  '    cli, prefix, task = m.groups()',
  "    nonce = '%s%s' % (spec.get('prefix') or prefix, spec['k'])",
  "    argv = ['node', cli, 'run', '--nonce', nonce, '--task', task, '--cwd', spec['cwd'], '--brief', '--bash', spec['bash']]",
  '    p = _orig_run(argv, stdout=subprocess.PIPE, stderr=subprocess.PIPE)  # no check: the red run is expected',
  "    line = p.stdout.decode('utf-8').rstrip()",
  '    if not line:  # no capture ran: with report false nothing else would show it',
  "        raise RuntimeError('capture effect: capture.mjs printed no line (exit %s): %s' % (p.returncode, p.stderr.decode('utf-8', 'replace').strip()))",
  "    if spec.get('edit'):",
  "        line = line.replace(spec['edit'][0], spec['edit'][1])",
  "    return {'command': spec['bash'], 'output': line, 'exit': p.returncode}",
  'crash = {}  # $crash: the agent() failure is swallowed by call_agent, so the next log() (the one it makes) raises: a crash outside agent()',
  'def answer(role, prompt):',
  "    r = req['responses'].get(role)",
  '    if isinstance(r, list):',
  '        i = counts.get(role, 0)',
  '        counts[role] = i + 1',
  '        r = r[min(i, len(r) - 1)] if r else None',
  "    if isinstance(r, dict) and '$crash' in r:",
  "        crash['msg'] = r['$crash']",
  "        raise RuntimeError(r['$crash'])",
  "    if isinstance(r, dict) and '$raise' in r:",
  "        raise RuntimeError(r['$raise'])",
  "    if isinstance(r, dict) and '$effects' in r:",
  '        checks = []',
  "        for e in r['$effects']:",
  "            if 'git' in e:",
  "                _orig_run(['git'] + e['git'], check=True, capture_output=True)",
  "                continue",
  "            if 'capture' in e:",
  "                check = run_capture(e['capture'], prompt)",
  "                if e['capture'].get('report') is not False:",
  '                    checks.append(check)',
  '                continue',
  "            os.makedirs(os.path.dirname(e['write']), exist_ok=True)",
  "            with open(e['write'], 'w', encoding='utf-8', newline='') as f:",
  "                f.write(e['text'])",
  "        r = copy.deepcopy(r.get('$value'))",
  '        if checks:',
  "            r['checks'] = (r.get('checks') or []) + checks",
  '    return r',
  'async def agent(prompt, schema, role=None, type_name=None, model=None, **kw):',
  '    if schema is None:',
  "        raise RuntimeError('agent() requires a schema (role %s)' % role)",
  "    files = [{'path': p, 'size': os.path.getsize(p) if os.path.isfile(p) else -1} for p in dict.fromkeys(REVIEW_FILE.findall(prompt))]",
  "    calls.append({'role': role, 'type_name': type_name, 'model': model, 'prompt': prompt, 'schema': schema, 'files': files})",
  '    return answer(role, prompt)',
  'def phase(title):',
  '    pass',
  'def log(msg):',
  "    if crash.get('msg'):",
  "        raise RuntimeError(crash['msg'])",
  '    logs.append(str(msg))',
  'async def parallel(*a, **k):',
  "    raise RuntimeError('parallel is not used by this step')",
  "ns = {'__name__': '__agy_workflow__', 'args': req.get('args'), 'agent': agent, 'phase': phase, 'log': log, 'parallel': parallel}",
  "src = open(path, encoding='utf-8').read()",
  "snippet = req.get('snippet')",
  'if snippet:',
  "    src = src.split('RESULT = await main()')[0]",
  "code = compile(src, path, 'exec', flags=ast.PyCF_ALLOW_TOP_LEVEL_AWAIT)",
  'res = eval(code, ns)',
  'if asyncio.iscoroutine(res):',
  '    asyncio.run(res)',
  'snip = None',
  'if snippet:',
  '    exec(snippet, ns)',
  "    snip = asyncio.run(ns['snip']())",
  "with open(os.environ['AGY_OUT'], 'w', encoding='utf-8') as f:",
  "    json.dump({'calls': calls, 'logs': logs, 'stageModels': ns.get('STAGE_MODELS'), 'snip': snip, 'procs': procs}, f)",
].join('\n');

// Runs the workflow once. Returns { result (the JSON printed to stdout), calls, logs, stageModels, snip, procs }.
function runWorkflow(args, responses = {}, workflow = WORKFLOW, snippet = undefined) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agyrel-'));
  const out = path.join(dir, 'calls.json');
  try {
    const r = spawnSync(PY.cmd, [...PY.pre, '-I', '-X', 'utf8', '-c', DRIVER], {
      input: JSON.stringify({ args, responses, snippet }),
      env: { ...process.env, AGY_WORKFLOW: workflow, AGY_OUT: out },
      encoding: 'utf8',
      // The files of this suite run in parallel and Windows caps process creation for the whole machine:
      // under the full suite nine calls went just past 240 s (243 to 255 s). This is a hang guard only.
      timeout: 600000,
    });
    if (r.status !== 0) throw new Error(`python exited ${r.status} (${r.error?.code ?? r.signal ?? 'no error code'}): ${r.stderr}`);
    const lines = r.stdout.split('\n').filter((l) => l.trim());
    const rec = JSON.parse(fs.readFileSync(out, 'utf8'));
    // Every agent() of the agy path runs without subagents: each recorded prompt carries the rule.
    for (const c of rec.calls) assert.ok(String(c.prompt).includes('Do not spawn subagents'), `prompt of ${c.role} lacks "Do not spawn subagents": ${String(c.prompt).slice(0, 200)}`);
    return { result: snippet ? null : JSON.parse(lines[lines.length - 1]), stdoutLines: lines.length, ...rec };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

const git = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const lf = (s) => s.replace(/\r\n/g, '\n');

// A repository with the valid roadmap fixture (E1 spec, E2 after E1, E3 after E1 and E2) committed on main.
function makeRepo(edit = (name, text) => text) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agyrel-repo-'));
  git(root, 'init', '-q', '-b', 'main');
  git(root, 'config', 'user.name', 'T');
  git(root, 'config', 'user.email', 't@example.invalid');
  git(root, 'config', 'commit.gpgsign', 'false');
  const dir = path.join(root, 'docs', 'plans', 'roadmap-x');
  fs.mkdirSync(dir, { recursive: true });
  for (const f of fs.readdirSync(FIXTURE_VALID)) fs.writeFileSync(path.join(dir, f), edit(f, lf(fs.readFileSync(path.join(FIXTURE_VALID, f), 'utf8'))));
  fs.copyFileSync(CHECKER, path.join(dir, 'check-roadmap.mjs'));
  git(root, 'add', '.');
  git(root, 'commit', '-q', '-m', 'base');
  return root;
}

const rmAll = (repo) => {
  fs.rmSync(repo, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  fs.rmSync(`${repo}-wt`, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
};

const DONOT_TEXT = 'Do not ship E3 before the DEC-001 ruling holds.';
const withDonot = (name, text) => (name === 'state.md'
  ? text.replace('<!-- /roadmap:inflight -->\n', `<!-- /roadmap:inflight -->\n\n## Do not do now\n\n<!-- roadmap:donot -->\n- ${DONOT_TEXT}\n<!-- /roadmap:donot -->\n`)
  : text);

const CONFIG = { gates: [{ name: 'unit', cmd: 'node --test', kind: 'tests' }], projectContext: 'sample' };
const baseArgs = (repo, extra = {}) => ({
  config: CONFIG, runToken: 'tok-agy-1', agyRequestedBy: 'owner', trackerCli: TRACKER_CLI.replace(/\\/g, '/'), wtRoot: `${repo}-wt`,
  repo, roadmap: 'docs/plans/roadmap-x', today: '2026-01-05', mode: 'dry-run', ...extra,
});

const artDir = (repo, E) => path.join(`${repo}-wt`, E, 'docs', 'plans', `x-${E}`);
const gitBlob = (text) => execFileSync('git', ['hash-object', '--stdin'], { input: text, encoding: 'utf8' }).trim();
const dataDoc = (title, obj) => `# ${title}\n\nProse the tool does not read.\n\n\`\`\`json data\n${JSON.stringify(obj, null, 2)}\n\`\`\`\n`;
const SPEC_OBJ = {
  schema: 'spec/1', id: 'E1', title: 'Walking skeleton', mode: 'unattended',
  acceptance: [
    { id: 'AC1', text: 'Given an empty system, when a user submits one item, then the item is stored and shown back. {verify: test; evidence: node --test tests/e1.test.mjs}' },
    { id: 'AC2', text: 'Given a stored item, when the user reloads, then the same item is shown. {verify: smoke; evidence: node scripts/smoke.mjs reload}' },
  ],
  rulings: [], needsPerson: [], externalEffects: [], edgeCases: [],
};
const PLAN_OBJ = {
  schema: 'plan/1', id: 'E1', title: 'Walking skeleton', spec: 'spec.md', roadmap: 'docs/plans/roadmap-x/', constraints: [], rulings: [], needsPerson: [],
  tasks: [{
    writes: [], produces: [], consumes: [], covers: ['AC1', 'AC2'], testFirst: true, locks: [], external: false, externalDedupe: null, noCommit: false,
    n: 1, title: 'Store', deps: [], files: { create: ['src/store.mjs'], modify: [], test: ['tests/e1.test.mjs'] },
    score: { ambiguity: 0, reasoning: 0, blast: 0, verifiability: 0 }, checks: [{ cmd: 'node --test tests/e1.test.mjs', expect: 'exit 0' }],
  }],
  evidence: [
    { ac: 'AC1', kind: 'test', command: 'node --test tests/e1.test.mjs', external: false, externalDedupe: null },
    { ac: 'AC2', kind: 'smoke', command: 'node scripts/smoke.mjs reload', external: false, externalDedupe: null },
  ],
};
const specText = (title = 'Spec E1') => dataDoc(title, SPEC_OBJ);
const planText = (title = 'Plan E1') => dataDoc(title, PLAN_OBJ).replace('```json data', '## Tarefas\n\n### Tarefa 1: Store\n\nWrite it.\n\n```json data');
const REVIEW_OK = (extra = {}) => ({ issues: [], summary: 'ok', headSha: 'abc', clean: true, commitsInRange: 5, ...extra });
const ISSUE = (description, extra = {}) => ({ severity: 'critical', category: 'defeito', description, file: 'x.md', ...extra });
const authorWrites = (file, text) => ({ $effects: [{ write: file, text }], $value: { ok: true } });
const logWriter = (repo) => ({ $effects: [{ write: path.join(artDir(repo, 'E1'), 'reviews.md'), text: '# Review log\n' }], $value: { ok: true } });
// The report agent (flash) writes the execution report in the integration worktree; the script commits it.
const REPORT_PATH = 'docs/reports/2026-01-05-E1-run.md';
const reportWriter = (repo) => ({ $effects: [{ write: path.join(`${repo}-wt`, '_integracao', ...REPORT_PATH.split('/')), text: '# Execution report\n' }], $value: { report: '# Execution report' } });
const planOnlyArgs = (repo, extra = {}) => baseArgs(repo, { mode: 'plan-only', deliverables: ['E1'], ...extra });
const roles = (calls) => calls.map((c) => c.role);
const modelsOf = (calls, role) => calls.filter((c) => c.role === role).map((c) => c.model);
const subjects = (repo, ref) => git(repo, 'log', '--format=%s', ref).split('\n').filter(Boolean);

function okResponses(repo, over = {}) {
  const pT = planText();
  return {
    'spec-author': authorWrites(path.join(artDir(repo, 'E1'), 'spec.md'), specText()),
    'spec-review': REVIEW_OK(),
    'plan-author': authorWrites(path.join(artDir(repo, 'E1'), 'plan.md'), pT),
    'plan-review': REVIEW_OK({ measuredPlanBlob: gitBlob(pT) }),
    'review-log': logWriter(repo),
    report: reportWriter(repo),
    ...over,
  };
}

const taskOf = (n, title, score, extra = {}) => ({
  writes: [], produces: [], consumes: [], covers: n === 1 ? ['AC1'] : ['AC2'], testFirst: true, locks: [], external: false, externalDedupe: null, noCommit: false,
  n, title, deps: n > 1 ? [n - 1] : [], files: { create: [`src/s${n}.mjs`], modify: [], test: [`tests/e${n}.test.mjs`] }, score,
  checks: [{ cmd: 'node --test tests/e1.test.mjs', expect: 'exit 0' }], ...extra,
});
// T1 routes to haiku (flash_lite); T2 to sonnet/high (pro).
const PLAN2_OBJ = (t2 = {}) => ({
  ...PLAN_OBJ,
  tasks: [taskOf(1, 'Store', { ambiguity: 0, reasoning: 0, blast: 0, verifiability: 0 }), taskOf(2, 'Reload', { ambiguity: 2, reasoning: 2, blast: 1, verifiability: 1 }, t2)],
});
const plan2Text = (t2) => dataDoc('Plan E1', PLAN2_OBJ(t2)).replace('```json data', '## Tarefas\n\n### Tarefa 1: Store\n\nx\n\n### Tarefa 2: Reload\n\nx\n\n```json data');
const OLD_TEST = "import assert from 'node:assert/strict';\nassert.equal(1, 1);\nassert.equal(2, 2);\nassert.equal(3, 3);\n";
const commitEffects = (dir, files, subject, extra = []) => [
  ...Object.entries(files).map(([rel, text]) => ({ write: path.join(dir, rel), text })),
  ...extra,
  { git: ['-C', dir, 'add', '-A', '--', '.'] },
  { git: ['-C', dir, 'commit', '-q', '-m', subject] },
];
// A test-first task of the scripted implementer: the same real capture red (the probe file does not exist yet) and green (after the commit).
const tfCommit = (wt, probe, files, subject) => {
  const round = (k) => ({ capture: { cwd: wt, k, bash: `test -f ${probe}` } });
  return [round(1), ...commitEffects(wt, files, subject), round(2)];
};
const IMPL_DONE = (extra = {}) => ({ status: 'DONE', summary: 'done', checks: [], ...extra });
const RUN_CONFIG = {
  gates: [{ name: 'broken', cmd: 'test ! -f BROKEN.txt', kind: 'exit' }, { name: 'tests', cmd: 'echo "tests 3 pass 3"', kind: 'tests' }],
  projectContext: 'sample',
};
const runArgs = (repo, extra = {}) => baseArgs(repo, { mode: 'run', deliverables: ['E1'], config: RUN_CONFIG, ...extra });
const GATE_READ = { name: 'tests', ran: true, exit: 0, total: 3, skipped: 0, failedNames: [] };

// A repository whose main already holds a test with 3 assertions (T1 of the scripted implementer removes one).
function makeRunRepo() {
  const repo = makeRepo();
  fs.mkdirSync(path.join(repo, 'tests'), { recursive: true });
  fs.writeFileSync(path.join(repo, 'tests', 'old.test.mjs'), OLD_TEST);
  git(repo, 'add', '.');
  git(repo, 'commit', '-q', '-m', 'old test');
  return repo;
}

function runResponses(repo, over = {}) {
  const wt = path.join(`${repo}-wt`, 'E1');
  const p2 = plan2Text();
  return {
    gates: GATE_READ,
    'spec-author': authorWrites(path.join(artDir(repo, 'E1'), 'spec.md'), specText()),
    'spec-review': REVIEW_OK(),
    'plan-author': authorWrites(path.join(artDir(repo, 'E1'), 'plan.md'), p2),
    'plan-review': REVIEW_OK({ measuredPlanBlob: gitBlob(p2) }),
    implementer: [
      { $effects: tfCommit(wt, 'src/s1.mjs', { 'tests/e1.test.mjs': "import test from 'node:test';\ntest('x', () => {});\n", 'src/s1.mjs': 'export default 1;\n', 'tests/old.test.mjs': "import assert from 'node:assert/strict';\nassert.equal(1, 1);\nassert.equal(2, 2);\n" }, 'E1 T1: store'), $value: IMPL_DONE() },
      { $effects: tfCommit(wt, 'src/s2.mjs', { 'scripts/smoke.mjs': 'process.exit(0);\n', 'src/s2.mjs': 'export default 2;\n', 'BROKEN.txt': 'x\n' }, 'E1 T2: reload'), $value: IMPL_DONE() },
    ],
    'task-reviewer': REVIEW_OK({ commitsInRange: 1 }),
    'final-reviewer': REVIEW_OK({ commitsInRange: 3 }),
    'review-log': logWriter(repo),
    'gates-fix': { $effects: commitEffects(wt, {}, 'E1 gates-fix: remove BROKEN.txt', [{ git: ['-C', wt, 'rm', '-q', 'BROKEN.txt'] }]), $value: { status: 'DONE', summary: 'fixed', checks: [] } },
    'gates-fix-review': REVIEW_OK({ commitsInRange: 1 }),
    report: reportWriter(repo),
    ...over,
  };
}

const intWt = (repo) => path.join(`${repo}-wt`, '_integracao');
const stateRow = (repo, E = 'E1') => git(repo, 'show', 'release/sample:docs/plans/roadmap-x/state.md').split('\n').find((l) => new RegExp(`^\\| ${E} \\|`).test(l));
const isAncestor = (repo, a, b) => spawnSync('git', ['-C', repo, 'merge-base', '--is-ancestor', a, b]).status === 0;
const DOCS_STAGE = 'Add one line for the deliverable to docs/CHANGELOG.md.';

// A merge of E1 already on the target without its post-merge record, and the merge weakened a test.
function makeInterruptedMerge() {
  const repo = makeRunRepo();
  git(repo, 'branch', 'release/sample', 'main');
  git(repo, 'checkout', '-q', '-b', 'feat/E1', 'release/sample');
  fs.writeFileSync(path.join(repo, 'tests', 'old.test.mjs'), "import assert from 'node:assert/strict';\nassert.equal(1, 1);\nassert.equal(2, 2);\n");
  git(repo, 'commit', '-q', '-am', 'E1 T1: weaken');
  git(repo, 'checkout', '-q', 'release/sample');
  git(repo, 'merge', '-q', '--no-ff', 'feat/E1', '-m', 'merge: E1 in release/sample');
  const sha = git(repo, 'rev-parse', 'HEAD');
  git(repo, 'checkout', '-q', 'main');
  return { repo, sha };
}
const RESUME_LOG = { found: false, acceptedRisks: [], humanInputs: [], ac: [], externalRun: [] };

// E2 merged on the target without its post-merge record (an interrupted run), outside a run that asks only for E1.
function makeInterruptedE2() {
  const repo = makeRunRepo();
  git(repo, 'branch', 'release/sample', 'main');
  git(repo, 'checkout', '-q', '-b', 'feat/E2', 'release/sample');
  fs.writeFileSync(path.join(repo, 'src-e2.mjs'), 'export default 2;\n');
  git(repo, 'add', 'src-e2.mjs');
  git(repo, 'commit', '-q', '-m', 'E2 T1: store');
  git(repo, 'checkout', '-q', 'release/sample');
  git(repo, 'merge', '-q', '--no-ff', 'feat/E2', '-m', 'merge: E2 in release/sample');
  const sha = git(repo, 'rev-parse', 'HEAD');
  git(repo, 'checkout', '-q', 'main');
  return { repo, sha };
}
const okLines = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => `ok ${from + i} - passing test number ${from + i}\n`).join('');
const tapSummary = (tests, fail) => `# tests ${tests}\n# pass ${tests - fail}\n# fail ${fail}\n# skipped 0\n`;
const GREEN_TAP = `TAP version 13\n${okLines(1, 5)}${tapSummary(5, 0)}`;

const stagePrompt = (text) => {
  const end = 'agentType and subagent dispatch do not exist on this host.\n\n';
  assert.ok(text.includes(end), 'the prompt has the agy tool note');
  return text.slice(text.lastIndexOf(end) + end.length);
};
const captureRuns = (procs, command) => procs.filter((a) => a[0] === 'node' && a[1].endsWith('/scripts/capture.mjs') && a[2] === command);
const finalCalls = (calls) => calls.filter((c) => c.role === 'final-reviewer');
const fwd = (p) => p.replace(/\\/g, '/');
const planAnswers = (repo, text) => ({ 'plan-author': authorWrites(path.join(artDir(repo, 'E1'), 'plan.md'), text), 'plan-review': REVIEW_OK({ measuredPlanBlob: gitBlob(text) }) });

// The shell expands the glob: Node 22 loads a directory argument (`tests/`) as a module and runs no test.
const TAP_GATE = { name: 'tests', cmd: 'env -u NODE_TEST_CONTEXT node --test --test-reporter=tap tests/*.test.mjs', kind: 'tests' };
const TAP_CONFIG = { gates: [TAP_GATE], projectContext: 'sample' };
const RETIRED = { file: 'tests/x.test.mjs', name: 'retired', why: 'retired on purpose', gate: 'tests' };
const FLOOR_REFUSED = '. Declare them in removedTests and resume, or restore them';
// The run repository whose main also holds the test of the evidence of AC1 and a test file with the test T1 retires.
function makeFloorRepo() {
  const repo = makeRunRepo();
  fs.writeFileSync(path.join(repo, 'tests', 'e1.test.mjs'), "import test from 'node:test';\ntest('x', () => {});\n");
  fs.writeFileSync(path.join(repo, 'tests', 'x.test.mjs'), "import test from 'node:test';\ntest('kept', () => {});\ntest('retired', () => {});\n");
  git(repo, 'add', '.');
  git(repo, 'commit', '-q', '-m', 'floor tests');
  return repo;
}
const removingPlan = () => dataDoc('Plan E1', { ...PLAN2_OBJ(), removedTests: [RETIRED] })
  .replace('```json data', '## Tarefas\n\n### Tarefa 1: Store\n\nx\n\n### Tarefa 2: Reload\n\nx\n\n```json data');
// T2 of the scripted implementer without BROKEN.txt: no gate of the branch turns red because of it.
const greenT2 = (wt) => ({ $effects: tfCommit(wt, 'src/s2.mjs', { 'scripts/smoke.mjs': 'process.exit(0);\n', 'src/s2.mjs': 'export default 2;\n' }, 'E1 T2: reload'), $value: IMPL_DONE() });
// T1 only removes the test `retired` and adds none, so the total of the gate really falls by one.
function floorResponses(repo, plan) {
  const wt = path.join(`${repo}-wt`, 'E1');
  const files = { 'src/s1.mjs': 'export default 1;\n', 'tests/x.test.mjs': "import test from 'node:test';\ntest('kept', () => {});\n" };
  return runResponses(repo, { ...planAnswers(repo, plan), implementer: [{ $effects: tfCommit(wt, 'src/s1.mjs', files, 'E1 T1: store'), $value: IMPL_DONE() }, greenT2(wt)] });
}
const removedRuns = (procs) => procs.filter((a) => a[0] === 'node' && a[1].endsWith('/scripts/test-extract.mjs') && a[2] === 'removed');
const flag = (argv, name) => argv[argv.indexOf(name) + 1];

export {
  PLUGIN,
  WORKFLOW,
  PREFLIGHT,
  SKIP_REASON,
  PY,
  runWorkflow,
  git,
  lf,
  makeRepo,
  rmAll,
  DONOT_TEXT,
  withDonot,
  CONFIG,
  baseArgs,
  artDir,
  gitBlob,
  dataDoc,
  SPEC_OBJ,
  PLAN_OBJ,
  specText,
  planText,
  REVIEW_OK,
  ISSUE,
  authorWrites,
  logWriter,
  REPORT_PATH,
  reportWriter,
  planOnlyArgs,
  roles,
  modelsOf,
  subjects,
  okResponses,
  taskOf,
  PLAN2_OBJ,
  plan2Text,
  commitEffects,
  tfCommit,
  IMPL_DONE,
  RUN_CONFIG,
  runArgs,
  GATE_READ,
  makeRunRepo,
  runResponses,
  intWt,
  stateRow,
  isAncestor,
  DOCS_STAGE,
  makeInterruptedMerge,
  RESUME_LOG,
  makeInterruptedE2,
  okLines,
  tapSummary,
  GREEN_TAP,
  stagePrompt,
  captureRuns,
  finalCalls,
  fwd,
  planAnswers,
  TAP_GATE,
  TAP_CONFIG,
  RETIRED,
  FLOOR_REFUSED,
  makeFloorRepo,
  removingPlan,
  greenT2,
  floorResponses,
  removedRuns,
  flag,
};
