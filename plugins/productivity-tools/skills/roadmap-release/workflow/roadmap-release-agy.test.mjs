// roadmap-release-agy.py (T4 base, discovery and dry-run; T5 plan-only and the review loop; T6 run mode up to the gates of the branch). The Python script runs in a python3
// process with simulated agent(), phase() and log() (a driver compiles it with top-level await, as run_workflow does)
// over a real temporary git repository; preflight discover, the selection and the bridge run for real, so what is
// compared with the JS is the output of the same pure functions. Without Python >= 3.8 the suite skips with a reason.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { loadPure } from './load-pure.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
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
const pyTest = (name, fn) => (PY ? test(name, fn) : test(name, { skip: SKIP_REASON }, fn));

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
      timeout: 120000,
    });
    if (r.status !== 0) throw new Error(`python exited ${r.status}: ${r.stderr}`);
    const lines = r.stdout.split('\n').filter((l) => l.trim());
    const rec = JSON.parse(fs.readFileSync(out, 'utf8'));
    // Every agent() of the agy path runs without subagents: each recorded prompt carries the rule.
    for (const c of rec.calls) assert.ok(String(c.prompt).includes('Do not spawn subagents'), `prompt of ${c.role} lacks "Do not spawn subagents": ${String(c.prompt).slice(0, 200)}`);
    return { result: snippet ? null : JSON.parse(lines[lines.length - 1]), stdoutLines: lines.length, ...rec };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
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
  fs.rmSync(repo, { recursive: true, force: true });
  fs.rmSync(`${repo}-wt`, { recursive: true, force: true });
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

// ======================================================================== T5: plan-only and the review loop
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

pyTest('T5 review log: an agent that answers but writes no file leaves a concern, not a silent loss', () => {
  const repo = makeRepo();
  try {
    const r = runWorkflow(planOnlyArgs(repo), okResponses(repo, { 'review-log': { ok: true } }));
    const row = r.result.results[0];
    assert.ok(row.concerns.some((c) => /^review log.* not written: docs\/plans\/x-E1\/reviews\.md was not created$/.test(c)), row.concerns.join('|'));
    assert.ok(!subjects(repo, 'feat/E1').some((s) => /^E1: review log/.test(s)));
    const ok = makeRepo();
    try {
      const w = runWorkflow(planOnlyArgs(ok), okResponses(ok));
      assert.ok(!w.result.results[0].concerns.some((c) => /^review log/.test(c)), w.result.results[0].concerns.join('|'));
    } finally {
      rmAll(ok);
    }
  } finally {
    rmAll(repo);
  }
});

pyTest('T5 plan-only: roles and models in order, spec and plan committed by git, tools and the record by subprocess', () => {
  const repo = makeRepo();
  try {
    const r = runWorkflow(planOnlyArgs(repo), okResponses(repo));
    assert.equal(r.result.error, undefined, JSON.stringify(r.result.operatorActions));
    assert.equal(r.result.status, 'done', JSON.stringify(r.result));
    assert.equal(r.result.mode, 'plan-only');
    assert.deepEqual(roles(r.calls), ['spec-author', 'spec-review', 'plan-author', 'plan-review', 'review-log', 'report']);
    assert.deepEqual(r.calls.map((c) => c.model), ['pro', 'pro', 'pro', 'pro', 'flash', 'flash']);
    assert.ok(r.calls.every((c) => c.type_name === 'self'));
    for (const forbidden of ['script-runner', 'setup', 'sanitize', 'rollback', 'cleanup', 'test-integrity', 'spec-load', 'plan-load', 'preflight', 'spec-commit', 'plan-commit']) {
      assert.ok(!roles(r.calls).includes(forbidden), `${forbidden} is a subprocess, not an agent`);
    }
    assert.match(r.calls[0].prompt, /mode: unattended/);
    assert.match(r.calls[0].prompt, /card: E1/);
    assert.match(r.calls[2].prompt, /planTool: .*plan-tool\.mjs/);
    // the reviewers get the schemas of the .js
    assert.ok(r.calls[1].schema.required.includes('commitsInRange'));
    assert.ok(r.calls[3].schema.required.includes('measuredPlanBlob'));
    // every agent() call carries a schema (the agy runtime requires it): authors too
    assert.ok(r.calls.every((c) => c.schema && typeof c.schema === 'object'), JSON.stringify(r.calls.map((c) => [c.role, c.schema && c.schema.type])));
    assert.ok(r.calls[0].schema.required.includes('specPath'));
    assert.equal(r.calls[2].schema.type, 'string');
    assert.equal(r.calls[4].schema.type, 'string');
    // spec.md and plan.md are commits of git (author of the repo config), never of an agent
    const onBranch = subjects(repo, 'feat/E1');
    assert.ok(onBranch.includes('E1: spec'), onBranch.join('|'));
    assert.ok(onBranch.includes('E1: plan'), onBranch.join('|'));
    assert.ok(onBranch.some((s) => /^E1: review log/.test(s)), onBranch.join('|'));
    assert.equal(git(repo, 'log', '-1', '--format=%an', '--grep', '^E1: spec$', 'feat/E1'), 'T');
    assert.match(git(repo, 'log', '-1', '--format=%B', '--grep', '^E1: plan$', 'feat/E1'), /Co-Authored-By: /);
    assert.equal(git(repo, 'status', '--porcelain'), '');
    assert.equal(git(path.join(`${repo}-wt`, 'E1'), 'status', '--porcelain'), '');
    // the roadmap record went to the target through roadmap.mjs
    const onTarget = git(repo, 'log', '--format=%s', 'main..release/sample');
    assert.match(onTarget, /docs\(roadmap\): E1 at plan/);
    const row1 = git(repo, 'show', 'release/sample:docs/plans/roadmap-x/state.md').split('\n').find((l) => /^\| E1 \|/.test(l));
    assert.match(row1, /^\| E1 \| plan \| .*docs\/plans\/x-E1\/spec\.md.*docs\/plans\/x-E1\/plan\.md/);
    const row = r.result.results[0];
    assert.equal(row.id, 'E1');
    assert.equal(row.planOnly, true);
    assert.equal(row.merged, false);
    assert.equal(row.spec, 'docs/plans/x-E1/spec.md');
    assert.equal(row.plan, 'docs/plans/x-E1/plan.md');
    assert.equal(row.tasks, 0, 'task results exist only in run mode');
    assert.equal(r.result.report, '# Execution report');
    assert.match(r.result.lastGood, /^[0-9a-f]{40}$/);
    assert.equal(r.result.reportPath, REPORT_PATH);
    assert.ok(subjects(repo, 'main..release/sample').some((s) => /^docs: execution report E1$/.test(s)), 'the report is a mechanical commit on the target');
    assert.equal(r.result.truth, null, 'plan-only measures no git truth');
  } finally {
    rmAll(repo);
  }
});

pyTest('T5 plan-only: an integration worktree and a branch per deliverable are made by git -C, without a baseline', () => {
  const repo = makeRepo();
  try {
    runWorkflow(planOnlyArgs(repo), okResponses(repo));
    const wts = git(repo, 'worktree', 'list', '--porcelain').replace(/\\/g, '/');
    assert.match(wts, /\/_integracao\n/);
    assert.match(wts, /branch refs\/heads\/release\/sample/);
    assert.match(wts, /branch refs\/heads\/feat\/E1/);
    assert.equal(git(repo, 'config', 'rerere.enabled'), 'true');
    assert.equal(git(repo, 'rev-parse', '--abbrev-ref', 'HEAD'), 'main', 'the checkout of the person is untouched');
  } finally {
    rmAll(repo);
  }
});

pyTest('T5 plan-only: a spec review finding is fixed by spec-fix on pro and the re-review runs on pro', () => {
  const repo = makeRepo();
  try {
    const fixedSpec = specText('Spec E1 (fixed)');
    const r = runWorkflow(planOnlyArgs(repo), okResponses(repo, {
      'spec-review': [REVIEW_OK({ issues: [ISSUE('the title is wrong')] }), REVIEW_OK()],
      'spec-fix': { $effects: [{ write: path.join(artDir(repo, 'E1'), 'spec.md'), text: fixedSpec }], $value: { specPath: 'x', decisions: [], humanInputs: [] } },
    }));
    assert.equal(r.result.status, 'done', r.result.error);
    assert.deepEqual(roles(r.calls).slice(0, 4), ['spec-author', 'spec-review', 'spec-fix', 'spec-review']);
    assert.deepEqual(modelsOf(r.calls, 'spec-fix'), ['pro']);
    assert.deepEqual(modelsOf(r.calls, 'spec-review'), ['pro', 'pro']);
    assert.ok(subjects(repo, 'feat/E1').includes('E1: spec fix 1'), 'the fix is committed by git');
    assert.match(r.calls[2].prompt, /\[critical\/defeito\] x\.md the title is wrong/);
  } finally {
    rmAll(repo);
  }
});

pyTest('T5 plan-only: the plan fixer starts on flash and a repeated finding escalates it to pro with one bonus round, then ends with a controlled failure (C4)', () => {
  const repo = makeRepo();
  try {
    const pT = planText();
    const issue = ISSUE('the same plan defect');
    const r = runWorkflow(planOnlyArgs(repo), okResponses(repo, { 'plan-review': REVIEW_OK({ issues: [issue], measuredPlanBlob: gitBlob(pT) }), 'plan-fix': { ok: true } }));
    assert.deepEqual(modelsOf(r.calls, 'plan-fix'), ['flash', 'pro']);
    assert.deepEqual(modelsOf(r.calls, 'plan-review'), ['pro', 'pro', 'pro']);
    assert.equal(r.result.status, 'needs-operator');
    const row = r.result.results[0];
    assert.equal(row.failKind, 'conteudo');
    assert.match(row.error, /^plan: the same finding reappeared after a fix at pro and there is no higher tier/);
    assert.equal(row.branch, 'feat/E1');
    const defect = r.result.operatorActions.find((a) => a.kind === 'defect');
    assert.ok(defect && defect.deliverable === 'E1');
    assert.deepEqual(defect.resumeWith.notes, { E1: '<owner instruction>' });
    assert.ok(roles(r.calls).includes('review-log'), 'the failure is logged');
  } finally {
    rmAll(repo);
  }
});

pyTest('T5 plan-only: a review that returns nothing twice is an infra failure and every reviewer is guarded read-only', () => {
  const repo = makeRepo();
  try {
    const nul = runWorkflow(planOnlyArgs(repo), okResponses(repo, { 'spec-review': null }));
    assert.equal(nul.result.results[0].failKind, 'infra');
    assert.match(nul.result.results[0].error, /^spec: null review/);
    assert.deepEqual(modelsOf(nul.calls, 'spec-review'), ['pro', 'pro'], 'the round 1b retry');
  } finally {
    rmAll(repo);
  }
  for (const role of ['spec-review', 'plan-review']) {
    const repo2 = makeRepo();
    try {
      const pT = planText();
      const r = runWorkflow(planOnlyArgs(repo2), okResponses(repo2, {
        [role]: { $effects: [{ write: path.join(`${repo2}-wt`, 'E1', 'stray.txt'), text: 'x' }], $value: REVIEW_OK({ measuredPlanBlob: gitBlob(pT) }) },
      }));
      const row = r.result.results[0];
      assert.equal(row.failKind, 'infra', role);
      assert.match(row.error, new RegExp(`the ${role} changed the repository .*reviewers are read-only`), role);
    } finally {
      rmAll(repo2);
    }
  }
});

pyTest('T5 plan-only: a review whose agent() raises is a lost return: round 1b, then infra, with the error in the log', () => {
  const repo = makeRepo();
  try {
    const r = runWorkflow(planOnlyArgs(repo), okResponses(repo, { 'spec-review': { $raise: 'agy-boom ' + 'y'.repeat(400) } }));
    assert.equal(r.result.results[0].failKind, 'infra');
    assert.match(r.result.results[0].error, /^spec: null review/);
    assert.deepEqual(modelsOf(r.calls, 'spec-review'), ['pro', 'pro'], 'the round 1b retry');
    const lg = r.logs.filter((l) => /^agent spec-review failed: RuntimeError: agy-boom/.test(l));
    assert.equal(lg.length, 2, r.logs.join(' | '));
    assert.ok(lg[0].length <= 'agent spec-review failed: RuntimeError: '.length + 300);
  } finally {
    rmAll(repo);
  }
});

pyTest('T5 plan-only: a review whose agent() returns a string where an object is expected is a lost return, not an AttributeError', () => {
  const repo = makeRepo();
  try {
    const r = runWorkflow(planOnlyArgs(repo), okResponses(repo, { 'spec-review': 'done' }));
    assert.equal(r.result.results[0].failKind, 'infra');
    assert.match(r.result.results[0].error, /^spec: null review/);
    assert.deepEqual(modelsOf(r.calls, 'spec-review'), ['pro', 'pro'], 'the round 1b retry');
    const lg = r.logs.filter((l) => l === "agent spec-review returned str where an object was expected: 'done'");
    assert.equal(lg.length, 2, r.logs.join(' | '));
  } finally {
    rmAll(repo);
  }
});

pyTest('T5 plan-only: a preflight with a dirty integration worktree asks the operator and runs no agent', () => {
  const repo = makeRepo();
  try {
    git(repo, 'branch', 'release/sample', 'main');
    git(repo, 'worktree', 'add', `${repo}-wt/_integracao`, 'release/sample');
    fs.writeFileSync(path.join(`${repo}-wt`, '_integracao', 'stray.txt'), 'x');
    const r = runWorkflow(planOnlyArgs(repo), okResponses(repo));
    assert.equal(r.result.status, 'needs-operator');
    assert.deepEqual(r.calls, []);
    assert.equal(r.result.operatorActions[0].kind, 'preflight:dirty');
    assert.match(r.result.operatorActions[0].what, /stray\.txt/);
  } finally {
    rmAll(repo);
  }
});

pyTest('T5 plan-only: a second run reuses spec and plan as they are and skips their reviews (run record)', () => {
  const repo = makeRepo();
  try {
    const first = runWorkflow(planOnlyArgs(repo), okResponses(repo));
    assert.equal(first.result.status, 'done', first.result.error);
    const again = runWorkflow(planOnlyArgs(repo), okResponses(repo));
    assert.equal(again.result.error, undefined);
    assert.ok(!roles(again.calls).includes('spec-author'), roles(again.calls).join(','));
    assert.ok(!roles(again.calls).includes('plan-author'));
    assert.ok(!roles(again.calls).includes('spec-review'));
    assert.ok(!roles(again.calls).includes('plan-review'));
    assert.equal(again.result.results[0].planOnly, true);
  } finally {
    rmAll(repo);
  }
});

// ---- run_review_loop on its own (a snippet over the module: the ladder nextAgyTier, the bonus round, C4)
const LOOP_SNIPPET = (body) => `
ROOT = ${JSON.stringify(PLUGIN.replace(/\\/g, '/'))}
_load_bridge(ROOT)
ISS = {'severity': 'critical', 'category': 'defeito', 'description': 'same finding', 'file': 'a.md'}
def make_env():
    return {'maxFix': 2, 'blqIds': [], 'reviews': [], 'concerns': [], 'acceptRisks': lambda stage, iss: None}
async def snip():
${body.trim().split('\n').map((l) => '    ' + l).join('\n')}
`;
const loopRun = (body) => runWorkflow(undefined, {}, WORKFLOW, LOOP_SNIPPET(body)).snip;

pyTest('T5 loop: a repeated finding walks flash_lite -> flash -> pro with one bonus round and ends with ok False at pro (C4)', () => {
  const s = loopRun(`
fixes, reviews = [], []
async def review(rnd, prev, reviewer, extra):
    reviews.append([rnd, reviewer, extra and extra['head']])
    return {'issues': [dict(ISS)], 'headSha': 'h', 'clean': True, 'commitsInRange': 1}
async def fix(iss, k, tier):
    fixes.append([k, tier])
    return {'status': 'DONE'}
env = make_env()
res = await run_review_loop(env, 'plan', review, fix, lambda r: r['issues'], {'tier': 'flash_lite'})
return {'res': res, 'fixes': fixes, 'reviews': reviews, 'envReviews': env['reviews']}
`);
  assert.deepEqual(s.fixes, [[1, 'flash_lite'], [2, 'flash'], [3, 'pro']]);
  assert.deepEqual(s.reviews.map((x) => x[0]), [1, 2, 3, 4]);
  assert.ok(s.reviews.every((x) => x[1] === 'pro'), 'every review on pro');
  assert.equal(s.res.ok, false);
  assert.equal(s.res.kind, 'conteudo');
  assert.match(s.res.msg, /the same finding reappeared after a fix at pro and there is no higher tier/);
  assert.equal(s.envReviews.length, 1);
  assert.deepEqual(s.envReviews[0].rounds.map((x) => x.fixTier), [null, 'flash_lite', 'flash', 'pro']);
});

pyTest('T5 loop: a repeat after a fix at pro stops at once, with no loop and no further fix (C4)', () => {
  const s = loopRun(`
fixes, reviews = [], []
async def review(rnd, prev, reviewer, extra):
    reviews.append(rnd)
    return {'issues': [dict(ISS)], 'headSha': 'h', 'clean': True, 'commitsInRange': 1}
async def fix(iss, k, tier):
    fixes.append(tier)
    return {'status': 'DONE'}
env = make_env()
env['maxFix'] = 9
res = await run_review_loop(env, 'spec', review, fix, lambda r: r['issues'], {'tier': 'pro'})
return {'res': res, 'fixes': fixes, 'reviews': reviews}
`);
  assert.deepEqual(s.fixes, ['pro']);
  assert.deepEqual(s.reviews, [1, 2]);
  assert.equal(s.res.ok, false);
  assert.match(s.res.msg, /^spec: the same finding reappeared/);
});

pyTest('T5 loop: a finding that goes away after the escalation ends ok, and a decisao repeat is a decisao failure', () => {
  const s = loopRun(`
state = {'n': 0}
async def review(rnd, prev, reviewer, extra):
    state['n'] += 1
    iss = [dict(ISS)] if state['n'] <= 2 else []
    return {'issues': iss, 'headSha': 'h', 'clean': True, 'commitsInRange': 1}
fixes = []
async def fix(iss, k, tier):
    fixes.append(tier)
    return {'status': 'DONE', 'concerns': 'c%d' % k}
env = make_env()
ok = await run_review_loop(env, 'plan', review, fix, lambda r: r['issues'], {'tier': 'flash'})
async def review2(rnd, prev, reviewer, extra):
    return {'issues': [dict(ISS, category='decisao')], 'headSha': 'h', 'clean': True, 'commitsInRange': 1}
bad = await run_review_loop(make_env(), 'plan', review2, fix, lambda r: r['issues'], {'tier': 'pro'})
return {'ok': ok['ok'], 'fixes': fixes, 'concerns': env['concerns'], 'bad': bad}
`);
  assert.equal(s.ok, true);
  assert.deepEqual(s.fixes.slice(0, 2), ['flash', 'pro']);
  assert.deepEqual(s.concerns, ['plan fix1: c1', 'plan fix2: c2']);
  assert.equal(s.bad.kind, 'decisao');
});

pyTest('T5 loop: maxFix 0 spends no fix, a null review twice is infra, a BLOCKED fix and a null fix end the stage', () => {
  const s = loopRun(`
calls = {'fix': 0}
async def rev(rnd, prev, reviewer, extra):
    return {'issues': [dict(ISS)], 'headSha': 'h', 'clean': True, 'commitsInRange': 1}
async def fixer(iss, k, tier):
    calls['fix'] += 1
    return {'status': 'DONE'}
env0 = make_env()
env0['maxFix'] = 0
zero = await run_review_loop(env0, 'plan', rev, fixer, lambda r: r['issues'], {})
async def nul(rnd, prev, reviewer, extra):
    return None
infra = await run_review_loop(make_env(), 'plan', nul, fixer, lambda r: [], {})
async def blocked(iss, k, tier):
    return {'status': 'BLOCKED', 'summary': 'cannot'}
blk = await run_review_loop(make_env(), 'plan', rev, blocked, lambda r: r['issues'], {})
async def nofix(iss, k, tier):
    return None
nf = await run_review_loop(make_env(), 'plan', rev, nofix, lambda r: r['issues'], {})
return {'zero': zero, 'fixCalls': calls['fix'], 'infra': infra, 'blk': blk, 'nf': nf}
`);
  assert.equal(s.zero.ok, false);
  assert.match(s.zero.msg, /^plan has open issues after 0 fixes/);
  assert.equal(s.fixCalls, 0);
  assert.deepEqual([s.infra.ok, s.infra.kind, s.infra.msg], [false, 'infra', 'plan: null review']);
  assert.deepEqual([s.blk.kind, s.blk.msg], ['conteudo', 'plan: fix BLOCKED: cannot']);
  assert.deepEqual([s.nf.kind, s.nf.msg], ['infra', 'plan: null fix']);
});

pyTest('T5 loop: findings that need no fix (ambiente with a registered blocker, fora-do-escopo) are accepted as risks without a fix', () => {
  const s = loopRun(`
risks = []
fixes = []
async def review(rnd, prev, reviewer, extra):
    return {'issues': [{'severity': 'critical', 'category': 'ambiente', 'description': 'env limit', 'blq': 'BLQ-1'}, {'severity': 'minor', 'category': 'fora-do-escopo', 'description': 'old'}], 'headSha': 'h', 'clean': True, 'commitsInRange': 1}
async def fix(iss, k, tier):
    fixes.append(tier)
    return {'status': 'DONE'}
env = make_env()
env['blqIds'] = ['BLQ-1']
env['acceptRisks'] = lambda stage, iss: risks.append([stage, len(iss)])
res = await run_review_loop(env, 'plan', review, fix, lambda r: r['issues'], {})
return {'res': res['ok'], 'risks': risks, 'fixes': fixes}
`);
  assert.equal(s.res, true);
  assert.deepEqual(s.risks, [['plan', 2]]);
  assert.deepEqual(s.fixes, []);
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

// ======================================================================== T6: run mode up to the gates of the branch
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

pyTest('T6 run: tasks on the routed Gemini model, task-reviewer always pro, a red gate goes to gates-fix on flash and is re-reviewed on pro', () => {
  const repo = makeRunRepo();
  try {
    const r = runWorkflow(runArgs(repo), runResponses(repo));
    assert.equal(r.result.error, undefined, JSON.stringify(r.result));
    assert.deepEqual(roles(r.calls), ['gates', 'spec-author', 'spec-review', 'plan-author', 'plan-review', 'implementer', 'task-reviewer', 'task-reviewer', 'implementer', 'task-reviewer',
      'task-reviewer', 'final-reviewer', 'final-reviewer', 'review-log', 'gates', 'gates-fix', 'gates-fix-review', 'review-log', 'gates', 'gates', 'report']);
    assert.deepEqual(modelsOf(r.calls, 'implementer'), ['flash_lite', 'pro'], 'agyModelFor(route.tier, route.effort) per task');
    assert.ok(modelsOf(r.calls, 'task-reviewer').length === 4 && modelsOf(r.calls, 'task-reviewer').every((m) => m === 'pro'));
    assert.deepEqual(modelsOf(r.calls, 'gates-fix'), ['flash']);
    assert.deepEqual(modelsOf(r.calls, 'gates-fix-review'), ['pro']);
    assert.deepEqual(modelsOf(r.calls, 'final-reviewer'), ['pro', 'pro'], 'E1 is CRITICAL: the correctness and the security lens');
    assert.ok(modelsOf(r.calls, 'gates').every((m) => m === 'flash'), 'only a tests gate needs a model: it reads the numbers of the output');
    assert.ok(r.calls.every((c) => c.type_name === 'self'));
    for (const forbidden of ['script-runner', 'test-integrity', 'setup', 'preflight', 'progress', 'sync']) assert.ok(!roles(r.calls).includes(forbidden), forbidden);
    // the Gemini tiers go to the dispatch only, never to the plan
    const planFile = git(repo, 'show', 'release/sample:docs/plans/x-E1/plan.md');
    assert.ok(!/flash|"pro"/.test(planFile), 'plan.md carries no Gemini tier');
    assert.match(r.calls[5].prompt, /Implement ONLY Task 1/);
    assert.match(r.calls[5].prompt, /test-first task/);
    assert.match(r.calls[5].prompt, /CURRENT BASELINE OF THE TARGET .*broken: exit 0 \| tests: exit 0, total 3/);
    assert.match(r.calls[6].prompt, /Mode: spec\. Task 1 \("Store"\)/);
    assert.match(r.calls[7].prompt, /Mode: quality\. Task 1/);
    // the output of the tests gate goes to the reader; the exit and the commands are the script's
    const gateCall = r.calls[0];
    assert.match(gateCall.prompt, /tests 3 pass 3/);
    assert.ok(gateCall.schema.required.includes('name'));
    const onBranch = subjects(repo, 'release/sample');
    for (const s of ['E1 T1: store', 'E1 T2: reload', 'E1 gates-fix: remove BROKEN.txt']) assert.ok(onBranch.includes(s), onBranch.join('|'));
    assert.ok(onBranch.some((s) => /^E1: review log/.test(s)));
    // the executing record on the target through roadmap.mjs, with the in-flight entry
    assert.match(git(repo, 'log', '--format=%s', 'main..release/sample'), /docs\(roadmap\): E1 at /);
    assert.ok(git(repo, 'log', '-p', '--format=', 'main..release/sample', '--', 'docs/plans/roadmap-x/state.md').includes('feat/E1'), 'the in-flight entry was added (and removed by the docs record)');
    const row = r.result.results[0];
    assert.equal(row.id, 'E1');
    assert.equal(row.tasks, 2);
    assert.equal(row.merged, true, 'the validated branch goes on to the merge');
    assert.equal(r.result.status, 'done', JSON.stringify(r.result.operatorActions));
    assert.equal('targetBranch' in r.result.resumeArgs, false, 'nothing left to resume: the resume args are the args of this run');
    // the run record kept the baseline (prep) for a resume; it reached the target with the merge
    assert.match(git(repo, 'show', 'release/sample:docs/plans/x-E1/run.json'), /prep/);
  } finally {
    rmAll(repo);
  }
});

pyTest('T6 run: test-integrity runs by subprocess on a detached temporary worktree and its alerts reach the final reviewer', () => {
  const repo = makeRunRepo();
  try {
    const r = runWorkflow(runArgs(repo), runResponses(repo));
    const fin = r.calls.find((c) => c.role === 'final-reviewer');
    assert.match(fin.prompt, /Alerts: .*1 assertions removed without replacement/);
    assert.match(fin.prompt, /Mode: review, lens: correctness\. Diff: the review package .*E1-final1\.txt/);
    assert.doesNotMatch(fin.prompt, /diff release\/sample\.\.\.HEAD/);
    assert.ok(!roles(r.calls).includes('test-integrity'));
    assert.equal(fs.existsSync(path.join(`${repo}-wt`, '_tmp', 'E1-integrity-wt')), false, 'the temporary worktree is gone');
    assert.doesNotMatch(git(repo, 'worktree', 'list', '--porcelain'), /integrity/);
  } finally {
    rmAll(repo);
  }
});

pyTest('T6 run: the adversarial verify of the final review is a read-only reviewer call, so a mutating verifier fails the deliverable as infra', () => {
  const repo = makeRunRepo();
  try {
    const wt = path.join(`${repo}-wt`, 'E1');
    const cfg = { ...RUN_CONFIG, finalReview: { adversarial: true } };
    const r = runWorkflow(runArgs(repo, { config: cfg }), runResponses(repo, {
      'final-reviewer': [
        REVIEW_OK({ commitsInRange: 3, clean: false, issues: [ISSUE('a blocking final finding')] }),
        REVIEW_OK({ commitsInRange: 3 }),
        { $effects: [{ write: path.join(wt, 'stray-verify.txt'), text: 'x' }], $value: { verdicts: [{ n: 1, refuted: true, reason: 'x' }] } },
      ],
    }));
    const fin = r.calls.filter((c) => c.role === 'final-reviewer');
    assert.equal(fin.length, 3, 'two lenses and then the verify: ' + JSON.stringify(r.calls.map((c) => c.role)));
    assert.match(fin[2].prompt, /Mode: verify\.\s1\. \[critical\/defeito\] x\.md a blocking final finding$/);
    assert.match(fin[1].prompt, /Mode: review, lens: security\. Diff:/);
    assert.equal(fin[2].model, 'pro');
    assert.ok(fin[2].schema.required.includes('verdicts'));
    const row = r.result.results[0];
    assert.equal(row.failKind, 'infra', JSON.stringify(r.result));
    assert.match(row.error, /the final-reviewer changed the repository .*reviewers are read-only/);
  } finally {
    rmAll(repo);
  }
});

const INTEG_SNIPPET = (repo, body) => `
ROOT = ${JSON.stringify(PLUGIN.replace(/\\/g, '/'))}
_load_bridge(ROOT)
REPO = ${JSON.stringify(repo.replace(/\\/g, '/'))}
TMP = REPO + '-wt/_tmp/E1-integrity-wt'
async def snip():
${body.trim().split('\n').map((l) => '    ' + l).join('\n')}
`;

pyTest('T6 integrity: the temporary worktree is removed after the program, after a failing program and after an exception', () => {
  const repo = makeRunRepo();
  try {
    git(repo, 'checkout', '-q', '-b', 'b');
    fs.writeFileSync(path.join(repo, 'tests', 'old.test.mjs'), "import assert from 'node:assert/strict';\nassert.equal(1, 1);\n");
    git(repo, 'commit', '-q', '-am', 'weaken');
    git(repo, 'checkout', '-q', 'main');
    const out = runWorkflow(undefined, {}, WORKFLOW, INTEG_SNIPPET(repo, `
program = load_test_integrity(ROOT + '/' + RELEASE_JS_REL, {})
good = measure_integrity(program, REPO, TMP, 'b', 'main')
gone1 = not os.path.exists(TMP)
bad = measure_integrity('process.exit(3)', REPO, TMP, 'b', 'main')
gone2 = not os.path.exists(TMP)
def boom(*a, **k):
    raise RuntimeError('boom')
globals()['run_test_integrity'] = boom
raised = False
try:
    measure_integrity(program, REPO, TMP, 'b', 'main')
except RuntimeError:
    raised = True
listing = git_in(REPO, 'worktree', 'list', '--porcelain')['stdout']
return {'good': good, 'gone1': gone1, 'bad': bad, 'gone2': gone2, 'raised': raised, 'listing': listing, 'gone3': not os.path.exists(TMP)}
`)).snip;
    assert.equal(out.good.removedAsserts, 2);
    assert.deepEqual(out.good.deletedTests, []);
    assert.equal(out.gone1, true);
    assert.equal(out.bad.removedAsserts, -1);
    assert.equal(out.gone2, true);
    assert.equal(out.raised, true);
    assert.equal(out.gone3, true);
    assert.doesNotMatch(out.listing, /integrity/);
  } finally {
    rmAll(repo);
  }
});

pyTest('T6 preflight: a failing setup command, a red baseline and an invalid baseline ask the operator, and no agent runs after them', () => {
  const repo = makeRunRepo();
  try {
    const setup = runWorkflow(runArgs(repo, { config: { ...RUN_CONFIG, setup: ['exit 3'] } }), runResponses(repo));
    assert.equal(setup.result.status, 'needs-operator');
    assert.equal(setup.result.operatorActions[0].kind, 'preflight:setup');
    assert.match(setup.result.operatorActions[0].what, /exit 3/);
    assert.deepEqual(setup.calls, []);
  } finally {
    rmAll(repo);
  }
  const repo2 = makeRunRepo();
  try {
    const config = { gates: [{ name: 'unit', cmd: 'exit 1', kind: 'exit' }] };
    const red = runWorkflow(runArgs(repo2, { config }), runResponses(repo2));
    assert.equal(red.result.status, 'needs-operator');
    assert.equal(red.result.operatorActions[0].kind, 'preflight:red-baseline');
    assert.match(red.result.operatorActions[0].what, /baseline of release\/sample is red in: unit/);
    assert.deepEqual(red.calls, []);
    const accepted = runWorkflow(runArgs(repo2, { config, acceptRedBaseline: true }), runResponses(repo2, { 'spec-author': null }));
    assert.equal(accepted.result.operatorActions.some((a) => a.kind === 'preflight:red-baseline'), false);
    assert.equal(roles(accepted.calls)[0], 'spec-author', 'an accepted red baseline goes on to the spec');
  } finally {
    rmAll(repo2);
  }
  const repo3 = makeRunRepo();
  try {
    const bad = runWorkflow(runArgs(repo3), runResponses(repo3, { gates: null }));
    assert.equal(bad.result.status, 'needs-operator');
    assert.equal(bad.result.operatorActions[0].kind, 'preflight:other');
    assert.deepEqual(roles(bad.calls), ['gates', 'gates'], 'an unreadable tests gate is read twice, then the baseline does not count');
  } finally {
    rmAll(repo3);
  }
});

pyTest('T6 run: an external task that is not authorized holds the deliverable before its implementer runs', () => {
  const repo = makeRunRepo();
  try {
    const t2 = { external: true, externalDedupe: 'check the outbox', testFirst: { exempt: 'the external effect runs once' } };
    const p2 = plan2Text(t2);
    const over = { 'plan-author': authorWrites(path.join(artDir(repo, 'E1'), 'plan.md'), p2), 'plan-review': REVIEW_OK({ measuredPlanBlob: gitBlob(p2) }) };
    const held = runWorkflow(runArgs(repo), runResponses(repo, over));
    assert.equal(held.result.status, 'needs-operator');
    const row = held.result.results[0];
    assert.equal(row.failKind, 'externo');
    assert.match(row.error, /^external task 2 awaits authorization \(E1:T2@[0-9a-f]{8}\)/);
    assert.deepEqual(modelsOf(held.calls, 'implementer'), ['flash_lite'], 'T1 (local) ran, T2 (external) did not');
    const a = held.result.operatorActions.find((x) => x.kind === 'authorize-external' && x.deliverable === 'E1');
    assert.match(a.item, /^E1:T2@[0-9a-f]{8}$/);
    assert.deepEqual(a.resumeWith.authorizeExternal, [a.item]);
    assert.match(a.what, /task 2 \("Reload"\) of E1 is external and not authorized: it was not run/);
    assert.ok(!held.result.operatorActions.some((x) => x.kind === 'defect'));
    // no blocked record for an externo stop
    const rowState = git(repo, 'show', 'release/sample:docs/plans/roadmap-x/state.md').split('\n').find((l) => /^\| E1 \|/.test(l));
    assert.ok(!/blocked/.test(rowState), rowState);
  } finally {
    rmAll(repo);
  }
});

pyTest('rules: the prompts of the implementer and of the task-fix carry "Do not spawn subagents."', () => {
  const repo = makeRunRepo();
  try {
    const r = runWorkflow(runArgs(repo), runResponses(repo, {
      'task-reviewer': REVIEW_OK({ issues: [ISSUE('the same task defect')], commitsInRange: 1 }),
      'task-fix': { status: 'DONE', summary: 'tried', checks: [] },
    }));
    for (const role of ['implementer', 'task-fix']) {
      const cs = r.calls.filter((c) => c.role === role);
      assert.ok(cs.length > 0, role);
      for (const c of cs) assert.ok(c.prompt.includes('- Do not spawn subagents.'), role);
    }
  } finally {
    rmAll(repo);
  }
});

pyTest('bodies: a plugin root without agents/implementer.md ends in status error before the preflight, with no agent() call', () => {
  const repo = makeRunRepo();
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'agyrel-plugin-'));
  try {
    fs.cpSync(PLUGIN, copy, { recursive: true });
    fs.rmSync(path.join(copy, 'agents', 'implementer.md'));
    const cli = path.join(copy, 'skills', 'roadmap-tracker', 'scripts', 'roadmap.mjs').replace(/\\/g, '/');
    const r = runWorkflow(runArgs(repo, { trackerCli: cli }), runResponses(repo));
    assert.equal(r.result.status, 'error');
    assert.match(r.result.error, /agent body not found: implementer/);
    assert.equal(r.calls.length, 0);
  } finally {
    rmAll(repo);
    fs.rmSync(copy, { recursive: true, force: true });
  }
});

pyTest('T6 run: a task review that repeats walks the implementer ladder flash_lite -> flash -> pro and ends with a conteudo failure recorded as blocked', () => {
  const repo = makeRunRepo();
  try {
    const issue = ISSUE('the same task defect');
    const r = runWorkflow(runArgs(repo), runResponses(repo, {
      'task-reviewer': REVIEW_OK({ issues: [issue], commitsInRange: 1 }),
      'task-fix': { status: 'DONE', summary: 'tried', checks: [] },
    }));
    assert.deepEqual(modelsOf(r.calls, 'task-fix'), ['flash_lite', 'flash', 'pro']);
    assert.ok(modelsOf(r.calls, 'task-reviewer').every((m) => m === 'pro'));
    const row = r.result.results[0];
    assert.equal(row.failKind, 'conteudo');
    assert.match(row.error, /^task 1: T1:spec: the same finding reappeared after a fix at pro and there is no higher tier/);
    assert.ok(r.result.operatorActions.find((x) => x.kind === 'defect'));
    const rowState = git(repo, 'show', 'release/sample:docs/plans/roadmap-x/state.md').split('\n').find((l) => /^\| E1 \|/.test(l));
    assert.match(rowState, /blocked/);
  } finally {
    rmAll(repo);
  }
});

test('T6 static: the run mode reuses the pure functions and the bridge, with no tier of Claude and no parallel()', () => {
  const src = lf(fs.readFileSync(WORKFLOW, 'utf8'));
  assert.match(src, /agyModelFor\(p\.t, p\.e\)/);
  assert.match(src, /load_test_integrity\(/);
  assert.match(src, /run_test_integrity\(/);
  assert.match(src, /run_shell\(/);
  assert.ok(!/\bparallel\(/.test(src.replace(/#[^\n]*/g, '')), 'the gates run one after the other: no parallel() call');
  for (const fn of ['externalHold', 'bindAuthorizations', 'testFirstGap', 'gateGroups', 'allPass', 'validMeasure', 'integrityAlerts', 'buildImplPrompt', 'buildTaskReviewPrompt']) {
    assert.ok(!new RegExp(`def ${fn}\\b`, 'i').test(src), `${fn} is evaluated from the .js or the lib, not reimplemented`);
  }
});

// ======================================================================== T7: merge, post-merge gates, rollback, docs, report and resume
const intWt = (repo) => path.join(`${repo}-wt`, '_integracao');
const stateRow = (repo, E = 'E1') => git(repo, 'show', 'release/sample:docs/plans/roadmap-x/state.md').split('\n').find((l) => new RegExp(`^\\| ${E} \\|`).test(l));
const isAncestor = (repo, a, b) => spawnSync('git', ['-C', repo, 'merge-base', '--is-ancestor', a, b]).status === 0;
const DOCS_STAGE = 'Add one line for the deliverable to docs/CHANGELOG.md.';

pyTest('T7 merge: a clean merge by git, post-merge gates, docs (flash) with mechanical commits, cleanup and the report (flash) end with status done', () => {
  const repo = makeRunRepo();
  try {
    const docs = { $effects: [{ write: path.join(intWt(repo), 'docs', 'CHANGELOG.md'), text: '- E1: walking skeleton\n' }], $value: { ok: true } };
    const r = runWorkflow(runArgs(repo, { config: { ...RUN_CONFIG, docsStage: DOCS_STAGE } }), runResponses(repo, { docs }));
    assert.equal(r.result.status, 'done', JSON.stringify(r.result.operatorActions));
    const row = r.result.results[0];
    assert.equal(row.merged, true);
    assert.equal(row.broken, false);
    assert.match(row.merge.commit, /^[0-9a-f]{40}$/);
    assert.equal(row.merge.conflicts, 0);
    assert.equal(row.merge.docsOk, true);
    // the merge is a commit of git, never of an agent: first parent the target before it, second the validated branch head
    assert.equal(git(repo, 'log', '-1', '--format=%s', row.merge.commit), 'merge: E1 in release/sample');
    assert.equal(git(repo, 'log', '-1', '--format=%an', row.merge.commit), 'T');
    for (const forbidden of ['merge', 'rollback', 'cleanup', 'merge-fix', 'conflict-review', 'script-runner']) assert.ok(!roles(r.calls).includes(forbidden), forbidden);
    assert.deepEqual(modelsOf(r.calls, 'docs'), ['flash']);
    assert.deepEqual(modelsOf(r.calls, 'report'), ['flash']);
    assert.ok(r.calls.find((c) => c.role === 'docs').prompt.includes(DOCS_STAGE));
    // docs: the project file and the roadmap record (on-branch, out of the in-flight block) are on the target
    const onTarget = subjects(repo, 'main..release/sample');
    assert.ok(onTarget.includes('docs: E1 on release/sample'), onTarget.join('|'));
    assert.match(git(repo, 'show', 'release/sample:docs/CHANGELOG.md'), /E1: walking skeleton/);
    assert.match(stateRow(repo), /^\| E1 \| on-branch \|/);
    assert.doesNotMatch(git(repo, 'show', 'release/sample:docs/plans/roadmap-x/state.md'), /feat\/E1/);
    // the report: written by the agent, committed by the script; the git truth measured by verify-run check
    assert.equal(r.result.reportPath, REPORT_PATH);
    assert.equal(git(repo, 'show', `release/sample:${REPORT_PATH}`), '# Execution report');
    assert.match(r.calls.find((c) => c.role === 'report').prompt, /Write the EXECUTION REPORT to .*_integracao\/docs\/reports\/2026-01-05-E1-run\.md/);
    assert.deepEqual(r.result.truth.mergedIds, ['E1']);
    assert.equal(r.result.truth.lastGoodReachable, true);
    assert.ok(isAncestor(repo, r.result.lastGood, 'release/sample'));
    // cleanup: the worktree and the branch of the deliverable are gone, the integration worktree is clean
    assert.equal(fs.existsSync(path.join(`${repo}-wt`, 'E1')), false);
    assert.equal(spawnSync('git', ['-C', repo, 'rev-parse', '--verify', '--quiet', 'refs/heads/feat/E1']).status, 1);
    assert.equal(git(intWt(repo), 'status', '--porcelain'), '');
  } finally {
    rmAll(repo);
  }
});

pyTest('T7 rollback: a post-merge gate that stays red after the merge-fix (flash, reviewed on pro) restores the target to the commit before the merge and lists the operator action', () => {
  const repo = makeRunRepo();
  try {
    // green in the baseline and on the branch, red only in the integration worktree once src/s2.mjs arrives with the merge
    const config = { ...RUN_CONFIG, gates: [...RUN_CONFIG.gates, { name: 'postmerge', cmd: 'case "$PWD" in *_integracao*) test ! -f src/s2.mjs;; esac', kind: 'exit' }] };
    const r = runWorkflow(runArgs(repo, { config }), runResponses(repo, {
      'merge-fix': { status: 'DONE', summary: 'nothing found to fix', checks: [] },
      'merge-fix-review': REVIEW_OK({ commitsInRange: 0 }),
    }));
    assert.deepEqual(modelsOf(r.calls, 'merge-fix'), ['flash']);
    assert.deepEqual(modelsOf(r.calls, 'merge-fix-review'), ['pro']);
    assert.ok(!roles(r.calls).includes('rollback'), 'the rollback is git, not an agent');
    const row = r.result.results[0];
    assert.equal(row.merged, false);
    assert.equal(row.failKind, 'conteudo');
    assert.match(row.error, /^not merged: post-merge gates failed: /);
    assert.equal(r.result.status, 'needs-operator');
    const act = r.result.operatorActions.find((a) => a.kind === 'defect' && a.deliverable === 'E1');
    assert.ok(act, JSON.stringify(r.result.operatorActions));
    assert.match(act.what, /post-merge gates failed/);
    // the merge commit is gone from the target, which is clean; the blocked record went on top of the restored commit
    assert.ok(!subjects(repo, 'release/sample').some((s) => /^merge: E1 /.test(s)));
    assert.equal(isAncestor(repo, 'feat/E1', 'release/sample'), false);
    assert.equal(git(intWt(repo), 'status', '--porcelain'), '');
    assert.match(stateRow(repo), /blocked/);
    assert.ok(isAncestor(repo, r.result.lastGood, 'release/sample'));
    assert.deepEqual(r.result.truth.mergedIds, []);
  } finally {
    rmAll(repo);
  }
});

pyTest('T7 conflict: the target moved after the last sync: the late sync (flash) resolves the conflict, conflict-review and delta-review run on pro, the branch gates run again and the merge lands', () => {
  const repo = makeRunRepo();
  try {
    const wt = path.join(`${repo}-wt`, 'E1');
    const iw = intWt(repo);
    // T2 leaves the gates green, so the branch is measured once; while it is read, another change lands on the target
    const implementer = [runResponses(repo).implementer[0], { $effects: tfCommit(wt, 'src/s2.mjs', { 'scripts/smoke.mjs': 'process.exit(0);\n', 'src/s2.mjs': 'export default 2;\n' }, 'E1 T2: reload'), $value: IMPL_DONE() }];
    const landing = { $effects: commitEffects(iw, { 'src/s1.mjs': 'export default 9;\n' }, 'E9 T1: other'), $value: GATE_READ };
    const resync = { $effects: [{ write: path.join(wt, 'src', 's1.mjs'), text: 'export default 1;\nexport const nine = 9;\n' }, { git: ['-C', wt, 'add', 'src/s1.mjs'] }, { git: ['-C', wt, 'commit', '-q', '--no-edit'] }], $value: { ok: true } };
    const r = runWorkflow(runArgs(repo), runResponses(repo, { implementer, gates: [GATE_READ, landing, GATE_READ], resync, 'conflict-review': REVIEW_OK({ commitsInRange: 1 }), 'delta-review': REVIEW_OK({ commitsInRange: 0 }) }));
    assert.equal(r.result.status, 'done', JSON.stringify(r.result.operatorActions));
    assert.deepEqual(modelsOf(r.calls, 'resync'), ['flash']);
    assert.deepEqual(modelsOf(r.calls, 'conflict-review'), ['pro']);
    assert.deepEqual(modelsOf(r.calls, 'delta-review'), ['pro']);
    assert.match(r.calls.find((c) => c.role === 'resync').prompt, /conflicts in: src\/s1\.mjs/);
    assert.match(r.calls.find((c) => c.role === 'conflict-review').prompt, /show --cc [0-9a-f]{40}/);
    const rs = roles(r.calls);
    assert.ok(rs.indexOf('delta-review') < rs.lastIndexOf('gates'), 'the branch gates run again after the late sync');
    const row = r.result.results[0];
    assert.equal(row.merged, true);
    assert.equal(git(repo, 'show', 'release/sample:src/s1.mjs'), 'export default 1;\nexport const nine = 9;');
    assert.ok(subjects(repo, 'release/sample').includes('E9 T1: other'));
  } finally {
    rmAll(repo);
  }
});

pyTest('T7 resume: a run interrupted after the Plan goes on with the Tasks, without writing or reviewing the spec and the plan again', () => {
  const repo = makeRunRepo();
  try {
    const first = runWorkflow(runArgs(repo, { parallelOk: true }), runResponses(repo, { implementer: null }));
    assert.equal(first.result.results[0].failKind, 'infra');
    assert.match(first.result.results[0].error, /^task 1: null implementer/);
    const infra = first.result.operatorActions.find((a) => a.kind === 'infra');
    assert.deepEqual(infra.resumeWith.deliverables, ['E1']);
    assert.equal('runToken' in infra.resumeWith, false);
    assert.equal('parallelOk' in infra.resumeWith, false);
    const again = runWorkflow({ ...infra.resumeWith, runToken: 'tok-agy-2', agyRequestedBy: 'owner' }, runResponses(repo));
    const rs = roles(again.calls);
    for (const stage of ['spec-author', 'spec-review', 'plan-author', 'plan-review']) assert.ok(!rs.includes(stage), `${stage} is not redone: ${rs.join(',')}`);
    assert.equal(rs.filter((x) => x === 'implementer').length, 2);
    assert.equal(again.result.results[0].merged, true, JSON.stringify(again.result.results[0]));
    const onTarget = subjects(repo, 'release/sample');
    assert.equal(onTarget.filter((x) => x === 'E1: spec').length, 1, 'one spec commit');
    assert.equal(onTarget.filter((x) => x === 'E1: plan').length, 1, 'one plan commit');
  } finally {
    rmAll(repo);
  }
});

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

pyTest('T7 resume: an interrupted merge with test-integrity alerts stays broken under acceptIntegrityAlerts with another SHA, and finishes only with the exact SHA', () => {
  const { repo, sha } = makeInterruptedMerge();
  try {
    const resp = { gates: GATE_READ, 'review-log': RESUME_LOG, report: reportWriter(repo) };
    const wrong = runWorkflow(runArgs(repo, { acceptIntegrityAlerts: { E1: sha.slice(0, 12) } }), { ...resp, report: { report: '# Execution report' } });
    const row = wrong.result.results[0];
    assert.equal(row.merged, true, JSON.stringify(wrong.result));
    assert.equal(row.broken, true);
    assert.ok(!roles(wrong.calls).includes('spec-author'), 'a finish-merge redoes no stage of the deliverable');
    const act = wrong.result.operatorActions.find((a) => a.kind === 'merge-rejected');
    assert.ok(act.what.includes(`the merge ${sha} weakened the tests: 1 assertions removed without replacement`), act.what);
    assert.ok(act.doNow.includes(`acceptIntegrityAlerts:{"E1":"${sha}"}`), act.doNow);
    assert.equal(wrong.result.reportPath, null, 'a broken integration writes no report file');
    assert.doesNotMatch(stateRow(repo), /on-branch/);
    const ok = runWorkflow(runArgs(repo, { acceptIntegrityAlerts: { E1: sha } }), resp);
    assert.equal(ok.result.results.length, 1, JSON.stringify(ok.result));
    const row2 = ok.result.results[0];
    assert.equal(row2.broken, false, JSON.stringify(ok.result.operatorActions));
    assert.equal(row2.merged, true);
    assert.ok(row2.concerns.some((c) => c.includes(`the operator accepted (acceptIntegrityAlerts) the test integrity alerts of the merge ${sha}`)), row2.concerns.join('|'));
    assert.match(stateRow(repo), /^\| E1 \| on-branch \|/);
  } finally {
    rmAll(repo);
  }
});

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

pyTest('C1: a run stops at selection when an interrupted merge is outside it (unfinished-merge), before any baseline, merge or agent', () => {
  const { repo, sha } = makeInterruptedE2();
  try {
    const r = runWorkflow(runArgs(repo, { deliverables: ['E1'], approveRulings: { E1: ['k'] } }), runResponses(repo));
    assert.equal(r.result.status, 'needs-operator', JSON.stringify(r.result));
    assert.deepEqual(r.calls, [], 'no agent at all: no baseline reader, no implementer, no merge');
    const acts = r.result.operatorActions.filter((a) => a.kind === 'unfinished-merge');
    assert.equal(acts.length, 1, JSON.stringify(r.result.operatorActions));
    const o = acts[0];
    assert.equal(o.deliverable, 'E2');
    assert.equal(o.what, 'the merge of E2 is on release/sample without a post-merge status and is outside this selection, so later merges would be measured on an unvalidated target');
    assert.equal(o.doNow, 'Run again with E2 in deliverables so it is validated first (if a "do not" veto holds it, decide on overrideDonot), or revert the merge. That validation replaces the panel row with the post-merge status, so an open blocker note or per-piece status on that row is lost. If the merge was already validated, keep the row instead: write its Status cell as "code: on-branch; <the existing segments>", which the workflow reads as finished, then run again');
    assert.deepEqual(o.resumeWith.deliverables, ['E2', 'E1'], 'the interrupted one goes before the request');
    assert.equal('approveRulings' in o.resumeWith, false);
    assert.deepEqual(r.result.resumeArgs, o.resumeWith);
    assert.deepEqual(r.result.results, []);
    assert.equal(git(repo, 'rev-parse', 'release/sample'), sha, 'the target did not move: no merge');
    assert.ok(!fs.existsSync(`${repo}-wt`) || fs.readdirSync(`${repo}-wt`).length === 0, 'no worktree was made: no baseline');
    const dry = runWorkflow(runArgs(repo, { deliverables: ['E1'], mode: 'dry-run' }));
    assert.equal(dry.result.status, 'done', 'dry-run only notes the interrupted merge');
    assert.ok(dry.result.selection.notes.some((n) => /E2/.test(n) && /interrupted/.test(n)));
    assert.deepEqual(dry.result.operatorActions, []);
  } finally {
    rmAll(repo);
  }
});

test('T7 static: merge, rollback, docs, cleanup and the truth check are git and subprocesses; the judgement stages keep their Gemini model', () => {
  const src = lf(fs.readFileSync(WORKFLOW, 'utf8'));
  for (const fn of ['mergeParentsOk', 'mergeFloor', 'refreshBaseline', 'needsDeltaReview', 'postMergeFixArgs', 'integrityAckMatches', 'reportPathFor']) {
    assert.ok(src.includes(fn + '('), `${fn} is evaluated from the .js`);
    assert.ok(!new RegExp(`def ${fn}\\b`, 'i').test(src), `${fn} is not reimplemented`);
  }
  assert.match(src, /'merge', '--no-ff'/);
  assert.match(src, /'reset', '--hard'/);
  assert.match(src, /'check', _enc_arg\(/);
  assert.match(src, /'procs', _enc_arg\(/);
  assert.doesNotMatch(src, /readyToMerge/, 'the merge is no longer left to a later task');
});

pyTest('guard: a crash outside agent() in a stage outside a deliverable (discovery-donot, via $crash) still ends in one JSON result with status error', () => {
  const repo = makeRepo(withDonot);
  try {
    const r = runWorkflow(baseArgs(repo), { 'discovery-donot': { $crash: 'boom' } });
    assert.equal(r.stdoutLines, 1);
    assert.equal(r.result.status, 'error');
    assert.match(r.result.error, /^RuntimeError: boom/);
    assert.deepEqual(r.result.results, []);
    assert.ok(r.result.operatorActions.some((o) => o.kind === 'infra'));
    assert.ok(r.result.resumeArgs);
    assert.ok(!('runToken' in r.result.resumeArgs));
  } finally {
    rmAll(repo);
  }
});

pyTest('guard: a crash outside agent() in the report stage after the merge keeps the merged result, lastGood, operatorActions and resumeArgs', () => {
  const repo = makeRunRepo();
  try {
    const docs = { $effects: [{ write: path.join(intWt(repo), 'docs', 'CHANGELOG.md'), text: '- E1: walking skeleton\n' }], $value: { ok: true } };
    const r = runWorkflow(runArgs(repo, { config: { ...RUN_CONFIG, docsStage: DOCS_STAGE } }), runResponses(repo, { docs, report: { $crash: 'boom' } }));
    assert.equal(r.result.status, 'error', JSON.stringify(r.result.operatorActions));
    assert.match(r.result.error, /RuntimeError: boom/);
    assert.equal(r.result.results[0].merged, true);
    assert.match(r.result.results[0].merge.commit, /^[0-9a-f]{40}$/);
    assert.match(r.result.lastGood, /^[0-9a-f]{40}$/);
    assert.ok(r.result.operatorActions.some((o) => o.kind === 'infra'));
    assert.ok(!('runToken' in r.result.resumeArgs));
  } finally {
    rmAll(repo);
  }
});

pyTest('guard: an agent() that raises in discovery-donot is a lost return: error discovery failed, the do-not check returned nothing', () => {
  const repo = makeRepo(withDonot);
  try {
    const r = runWorkflow(baseArgs(repo), { 'discovery-donot': { $raise: 'agy-boom' } });
    assert.equal(r.stdoutLines, 1);
    assert.equal(r.result.status, 'error');
    assert.match(r.result.error, /discovery failed: the do-not check returned nothing/);
  } finally {
    rmAll(repo);
  }
});

pyTest('guard: a report agent() that raises after the merge is a lost return: needs-operator with the empty-report action, merged kept', () => {
  const repo = makeRunRepo();
  try {
    const docs = { $effects: [{ write: path.join(intWt(repo), 'docs', 'CHANGELOG.md'), text: '- E1: walking skeleton\n' }], $value: { ok: true } };
    const r = runWorkflow(runArgs(repo, { config: { ...RUN_CONFIG, docsStage: DOCS_STAGE } }), runResponses(repo, { docs, report: { $raise: 'agy-boom' } }));
    assert.equal(r.result.status, 'needs-operator', JSON.stringify(r.result.operatorActions));
    assert.equal(r.result.results[0].merged, true);
    assert.match(r.result.lastGood, /^[0-9a-f]{40}$/);
    assert.ok(r.result.operatorActions.some((o) => o.kind === 'report' && /the report agent returned nothing/.test(o.text || o.reason || JSON.stringify(o))));
  } finally {
    rmAll(repo);
  }
});

pyTest('guard: crash_result normalizes resumeArgs and operatorActions[].resumeWith through PURE_RESUME_JS', () => {
  const repo = makeRunRepo();
  try {
    const ext = {
      ...RUN_CONFIG,
      gates: [...RUN_CONFIG.gates, { name: 'prod', cmd: 'echo prod', kind: 'exit', restricted: true }],
      docsStage: DOCS_STAGE,
    };
    const docs = { $effects: [{ write: path.join(intWt(repo), 'docs', 'CHANGELOG.md'), text: '- E1: walking skeleton\n' }], $value: { ok: true } };
    const r = runWorkflow(runArgs(repo, {
      config: ext,
      deliverables: ['E1', 'E2'],
      authorizeExternal: ['gate:prod', 'E1:T1'],
      notes: { E1: 'keep this out after use' },
      approveRulings: { E1: ['R1:abc'] },
    }), runResponses(repo, { docs, report: { $crash: 'boom' } }));
    assert.equal(r.result.status, 'error', JSON.stringify(r.result.operatorActions));
    const ra = r.result.resumeArgs;
    assert.ok(ra, 'resumeArgs present');
    assert.ok(!('runToken' in ra));
    assert.ok(!('agyRequestedBy' in ra));
    assert.ok(!('approveRulings' in ra));
    assert.deepEqual(ra.deliverables, ['E2']);
    assert.ok(!ra.notes || !('E1' in ra.notes), `consumed E1 note dropped: ${JSON.stringify(ra.notes)}`);
    assert.deepEqual(ra.authorizeExternal, ['gate:prod'], 'merged E1 item dropped while unmerged gate stays');
    const infra = r.result.operatorActions.find((o) => o.kind === 'infra');
    assert.ok(infra && infra.resumeWith);
    assert.deepEqual(infra.resumeWith.deliverables, ['E2']);
    assert.ok(!('approveRulings' in infra.resumeWith));
    assert.ok(!('agyRequestedBy' in infra.resumeWith));
    assert.deepEqual(infra.resumeWith.authorizeExternal, ['gate:prod']);
  } finally {
    rmAll(repo);
  }
});

pyTest('guard: hold_of raising for E2 after E1 merges is an infra result of E2 (twin parity): no extra op, no integ_broken, later deliverables run', () => {
  const repo = makeRunRepo();
  try {
    const ext = { ...RUN_CONFIG, docsStage: DOCS_STAGE };
    const docs = { $effects: [{ write: path.join(intWt(repo), 'docs', 'CHANGELOG.md'), text: '- E1: walking skeleton\n' }], $value: { ok: true } };
    const snippet = [
      '_orig_hold = hold_of',
      'def _wrapped_hold(E):',
      "    if E == 'E2':",
      "        raise RuntimeError('hold boom')",
      '    return _orig_hold(E)',
      "globals()['hold_of'] = _wrapped_hold",
      'async def snip():',
      '    res = await main()',
      "    return {'res': res, 'broken': R.integ_broken, 'begun': list(R.begun)}",
    ].join('\n');
    const r = runWorkflow(runArgs(repo, { config: ext, deliverables: ['E1', 'E2', 'E3'] }), runResponses(repo, { docs }), WORKFLOW, snippet);
    const res = r.snip.res;
    assert.equal(res.results.length, 3, JSON.stringify(res));
    assert.equal(res.results[0].id, 'E1');
    assert.equal(res.results[0].merged, true);
    assert.equal(res.results[1].id, 'E2');
    assert.equal(res.results[1].failKind, 'infra');
    assert.ok(!res.results[1].skipped);
    assert.match(res.results[1].error, /unexpected error: .*hold boom/);
    assert.ok(!res.operatorActions.some((o) => o.kind === 'infra' && o.deliverable === 'E2'), 'no extra infra op for E2');
    assert.ok(!r.snip.broken, 'integ_broken not set');
    assert.ok(!r.snip.begun.includes('E2'));
    assert.equal(res.results[2].id, 'E3');
  } finally {
    rmAll(repo);
  }
});

pyTest('guard: hold_of raising in the dependency branch is an infra result, not "dependency did not finish"', () => {
  const repo = makeRunRepo();
  try {
    const ext = { ...RUN_CONFIG, docsStage: DOCS_STAGE };
    const snippet = [
      '_orig_hold = hold_of',
      'def _wrapped_hold(E):',
      "    if E == 'E2':",
      "        raise RuntimeError('dep hold boom')",
      '    return _orig_hold(E)',
      "globals()['hold_of'] = _wrapped_hold",
      '_orig_rd = run_deliverable',
      'async def _fake_rd(E, idx):',
      "    return {'id': E, 'merged': False, 'ok': False, 'error': 'first failed', 'failKind': 'externo'}",
      "globals()['run_deliverable'] = _fake_rd",
      'async def snip():',
      '    res = await main()',
      "    return {'res': res, 'broken': R.integ_broken}",
    ].join('\n');
    const r = runWorkflow(runArgs(repo, { config: ext, deliverables: ['E1', 'E2'] }), runResponses(repo, {}), WORKFLOW, snippet);
    const res = r.snip.res;
    const e2 = res.results.find((x) => x.id === 'E2');
    assert.ok(e2, JSON.stringify(res));
    assert.equal(e2.failKind, 'infra');
    assert.ok(!e2.skipped);
    assert.match(e2.error, /unexpected error: .*dep hold boom/);
    assert.ok(!/did not finish/.test(e2.error));
    assert.ok(!r.snip.broken);
  } finally {
    rmAll(repo);
  }
});

pyTest('guard: crash_result inside init_run (R.order not yet set) takes the ids from selection.order and the deferred ones', () => {
  const repo = makeRunRepo();
  try {
    const ext = { ...RUN_CONFIG, docsStage: DOCS_STAGE };
    const snippet = [
      'def _boom_init(*a, **k):',
      "    raise RuntimeError('init boom')",
      "globals()['init_run'] = _boom_init",
      'async def snip():',
      '    return await main()',
    ].join('\n');
    const r = runWorkflow(runArgs(repo, { config: ext, deliverables: ['E1', 'E2'], maxDeliverables: 1 }), runResponses(repo, {}), WORKFLOW, snippet);
    const res = r.snip;
    assert.equal(res.status, 'error', JSON.stringify(res));
    assert.match(res.error, /init boom/);
    assert.deepEqual(res.selection.order, ['E1']);
    assert.deepEqual(res.resumeArgs.deliverables, ['E1', 'E2']);
  } finally {
    rmAll(repo);
  }
});

pyTest('guard: blocked_record failing after E1 merges logs and preserves E1 and E2 results', () => {
  const repo = makeRunRepo();
  try {
    const cleanCfg = { gates: [{ name: 'tests', cmd: 'echo "tests 3 pass 3"', kind: 'tests' }], projectContext: 'sample', docsStage: DOCS_STAGE };
    const docs = { $effects: [{ write: path.join(intWt(repo), 'docs', 'CHANGELOG.md'), text: '- E1: walking skeleton\n' }], $value: { ok: true } };
    const e2Spec = dataDoc('Spec E2', { ...SPEC_OBJ, id: 'E2' });
    const snippet = [
      '_orig_rec = record_status',
      'def _wrapped_rec(E, status, refs, extra=None):',
      "    if E == 'E2' and status == R.statuses['blocked']:",
      "        raise RuntimeError('record boom')",
      '    return _orig_rec(E, status, refs, extra)',
      "globals()['record_status'] = _wrapped_rec",
      'async def snip():',
      '    return await main()',
    ].join('\n');
    const r = runWorkflow(runArgs(repo, { config: cleanCfg, deliverables: ['E1', 'E2'], maxFixRounds: 0 }), runResponses(repo, {
      docs,
      'spec-author': [authorWrites(path.join(artDir(repo, 'E1'), 'spec.md'), specText()), authorWrites(path.join(artDir(repo, 'E2'), 'spec.md'), e2Spec)],
      'spec-review': [REVIEW_OK(), REVIEW_OK({ issues: [ISSUE('E2 spec defect')] })],
      'review-log': [logWriter(repo), { $effects: [{ write: path.join(artDir(repo, 'E2'), 'reviews.md'), text: '# Review log E2\n' }], $value: { ok: true } }],
    }), WORKFLOW, snippet);
    const res = r.snip;
    assert.equal(res.status, 'needs-operator', JSON.stringify(res));
    assert.equal(res.results.length, 2);
    assert.equal(res.results[0].id, 'E1');
    assert.equal(res.results[0].merged, true);
    assert.equal(res.results[1].id, 'E2');
    assert.equal(res.results[1].failKind, 'conteudo');
    assert.ok(r.logs.some((l) => l.includes('unhandled failure: record boom')), r.logs.join('|'));
  } finally {
    rmAll(repo);
  }
});

pyTest('guard: exception escaping mid-loop after E1 merges preserves E1 in crash_result and filters E1 items', () => {
  const repo = makeRunRepo();
  try {
    const ext = {
      ...RUN_CONFIG,
      gates: [...RUN_CONFIG.gates, { name: 'prod', cmd: 'echo prod', kind: 'exit', restricted: true }],
      docsStage: DOCS_STAGE,
    };
    const docs = { $effects: [{ write: path.join(intWt(repo), 'docs', 'CHANGELOG.md'), text: '- E1: walking skeleton\n' }], $value: { ok: true } };
    const snippet = [
      '_orig_init = init_run',
      'class _BoomList(list):',
      '    def append(self, x):',
      "        if x == 'E2':",
      "            raise RuntimeError('mid-loop boom')",
      '        return super().append(x)',
      'def _wrapped_init(*a, **k):',
      '    _orig_init(*a, **k)',
      '    R.begun = _BoomList()',
      "globals()['init_run'] = _wrapped_init",
      'async def snip():',
      '    return await main()',
    ].join('\n');
    const r = runWorkflow(runArgs(repo, {
      config: ext,
      deliverables: ['E1', 'E2'],
      authorizeExternal: ['gate:prod', 'E1:T1'],
      notes: { E1: 'keep this out after use' },
      approveRulings: { E1: ['R1:abc'] },
    }), runResponses(repo, { docs }), WORKFLOW, snippet);
    const res = r.snip;
    assert.equal(res.status, 'error', JSON.stringify(res));
    assert.match(res.error, /mid-loop boom/);
    assert.equal(res.results.length, 1);
    assert.equal(res.results[0].id, 'E1');
    assert.equal(res.results[0].merged, true);
    assert.deepEqual(res.selection.order, ['E1', 'E2']);
    assert.deepEqual(res.resumeArgs.deliverables, ['E2']);
    assert.deepEqual(res.resumeArgs.authorizeExternal, ['gate:prod']);
    assert.ok(!res.resumeArgs.notes || !('E1' in res.resumeArgs.notes));
    assert.ok(!('approveRulings' in res.resumeArgs));
    const infra = res.operatorActions.find((o) => o.kind === 'infra');
    assert.ok(infra && infra.resumeWith);
    assert.deepEqual(infra.resumeWith.deliverables, ['E2']);
    assert.deepEqual(infra.resumeWith.authorizeExternal, ['gate:prod']);
  } finally {
    rmAll(repo);
  }
});

pyTest('guard: crash_result includes maxDeliverables-deferred deliverables in resumeArgs and keeps gate items', () => {
  const repo = makeRunRepo();
  try {
    const ext = {
      ...RUN_CONFIG,
      gates: [...RUN_CONFIG.gates, { name: 'prod', cmd: 'echo prod', kind: 'exit', restricted: true }],
      docsStage: DOCS_STAGE,
    };
    const docs = { $effects: [{ write: path.join(intWt(repo), 'docs', 'CHANGELOG.md'), text: '- E1: walking skeleton\n' }], $value: { ok: true } };
    const r = runWorkflow(runArgs(repo, {
      config: ext,
      deliverables: 'all',
      maxDeliverables: 1,
      authorizeExternal: ['gate:prod', 'E1:T1'],
      notes: { E1: 'keep this out after use' },
      approveRulings: { E1: ['R1:abc'] },
    }), runResponses(repo, { docs, report: { $crash: 'boom' } }));
    assert.equal(r.result.status, 'error');
    assert.ok(r.result.selection, 'selection preserved in crash_result');
    assert.deepEqual(r.result.selection.order, ['E1']);
    assert.deepEqual(r.result.resumeArgs.deliverables, ['E2', 'E3']);
    assert.equal(r.result.resumeArgs.targetBranch, 'release/sample');
    assert.deepEqual(r.result.resumeArgs.authorizeExternal, ['gate:prod']);
    const infra = r.result.operatorActions.find((o) => o.kind === 'infra');
    assert.ok(infra && infra.resumeWith);
    assert.deepEqual(infra.resumeWith.deliverables, ['E2', 'E3']);
    assert.equal(infra.resumeWith.targetBranch, 'release/sample');
    assert.deepEqual(infra.resumeWith.authorizeExternal, ['gate:prod']);
  } finally {
    rmAll(repo);
  }
});

pyTest('guard: crash_result with resume_ids == [] drops gate items and sets infra.resumeWith to null', () => {
  const repo = makeRunRepo();
  try {
    const ext = {
      ...RUN_CONFIG,
      gates: [...RUN_CONFIG.gates, { name: 'prod', cmd: 'echo prod', kind: 'exit', restricted: true }],
      docsStage: DOCS_STAGE,
    };
    const docs = { $effects: [{ write: path.join(intWt(repo), 'docs', 'CHANGELOG.md'), text: '- E1: walking skeleton\n' }], $value: { ok: true } };
    const r = runWorkflow(runArgs(repo, {
      config: ext,
      deliverables: ['E1'],
      authorizeExternal: ['gate:prod', 'E1:T1'],
      notes: { E1: 'keep this out after use' },
    }), runResponses(repo, { docs, report: { $crash: 'boom' } }));
    assert.equal(r.result.status, 'error');
    assert.equal(r.result.results[0].merged, true);
    assert.ok(r.result.selection);
    assert.deepEqual(r.result.resumeArgs.authorizeExternal, []);
    const infra = r.result.operatorActions.find((o) => o.kind === 'infra');
    assert.ok(infra);
    assert.equal(infra.resumeWith, null);
  } finally {
    rmAll(repo);
  }
});

pyTest('guard: _main() resets ROOT and all module globals before AGY_REQUEST_RE check', () => {
  const snippet = [
    "ROOT = '/stale'",
    "A = {'stale': True}",
    "MODE = 'dry-run'",
    "_PURE_TEXT = 'stale'",
    "OPS.append({'kind': 'stale'})",
    "RESULTS.append({'id': 'E9'})",
    "R.target = 'stale'",
    "args = {}",
    'async def snip():',
    '    res = await _main()',
    "    return {'res': res, 'ROOT': ROOT, 'A': A, 'MODE': MODE, 'PURE': _PURE_TEXT, 'OPS': list(OPS), 'RESULTS': list(RESULTS), 'R': dict(R.__dict__)}",
  ].join('\n');
  const r = runWorkflow(undefined, {}, WORKFLOW, snippet);
  const s = r.snip;
  assert.equal(s.res.status, 'error');
  assert.ok(s.res.error.includes('agy path needs a direct request'));
  assert.equal(s.ROOT, null);
  assert.deepEqual(s.A, {});
  assert.equal(s.MODE, 'run');
  assert.equal(s.PURE, null);
  assert.deepEqual(s.OPS, []);
  assert.deepEqual(s.RESULTS, []);
  assert.deepEqual(s.R, {});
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
const okLines = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => `ok ${from + i} - passing test number ${from + i}\n`).join('');
const tapSummary = (tests, fail) => `# tests ${tests}\n# pass ${tests - fail}\n# fail ${fail}\n# skipped 0\n`;
const GREEN_TAP = `TAP version 13\n${okLines(1, 5)}${tapSummary(5, 0)}`;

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

// ---- the CAPTURE line of the implementer and the test-first pair read from the capture files (E63)
// The stage prompt alone: the agent body and the agy tool note come first, and the body itself names CAPTURE:.
const stagePrompt = (text) => {
  const end = 'agentType and subagent dispatch do not exist on this host.\n\n';
  assert.ok(text.includes(end), 'the prompt has the agy tool note');
  return text.slice(text.lastIndexOf(end) + end.length);
};
const captureRuns = (procs, command) => procs.filter((a) => a[0] === 'node' && a[1].endsWith('/scripts/capture.mjs') && a[2] === command);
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

// ---- the final reviewer reads a review package written by the script, one per round (E63)
const packageRuns = (procs) => procs.filter((a) => a[0] === 'node' && a[1].endsWith('/scripts/review-package.mjs'));
const finalCalls = (calls) => calls.filter((c) => c.role === 'final-reviewer');

pyTest('E63 AC4 final: every final review reads the package of its round, written once before the lenses, and no prompt names the raw diff', () => {
  const repo = makeRunRepo();
  try {
    const wt = path.join(`${repo}-wt`, 'E1');
    const r = runWorkflow(runArgs(repo), runResponses(repo, {
      'final-reviewer': [REVIEW_OK({ commitsInRange: 3, issues: [ISSUE('a final defect')] }), REVIEW_OK({ commitsInRange: 3 })],
      'final-fix': { $effects: commitEffects(wt, { 'src/final.mjs': 'export default 3;\n' }, 'E1 final-fix: the defect'), $value: { status: 'DONE', summary: 'fixed', checks: [] } },
    }));
    assert.equal(r.result.results[0].merged, true, JSON.stringify(r.result.results[0]));
    const fin = finalCalls(r.calls);
    assert.equal(fin.length, 4, 'two rounds of two lenses: ' + JSON.stringify(roles(r.calls)));
    const cited = fin.map((c) => {
      const prompt = stagePrompt(c.prompt);
      const m = /Mode: review, lens: \w+\. Diff: the review package (\S+) \(written by review-package\.mjs: read it with Read offset\/limit, never git diff in a Bash output\)\nSpec /.exec(prompt);
      assert.ok(m, prompt);
      assert.deepEqual(c.files.map((f) => f.path), [m[1]]);
      assert.ok(c.files[0].size > 0, `the package exists at the call: ${JSON.stringify(c.files)}`);
      assert.doesNotMatch(c.prompt, /diff release\/sample\.\.\.HEAD/);
      return m[1];
    });
    assert.deepEqual(cited.map((p) => p.replace(/^.*\/worktrees\/E1\/pt-evidence\/review\//, '')), ['E1-final1.txt', 'E1-final1.txt', 'E1-final2.txt', 'E1-final2.txt']);
    const runs = packageRuns(r.procs);
    assert.deepEqual(runs.map((a) => [a[4], a[5]]), [['HEAD', cited[0]], ['HEAD', cited[2]]], 'one package per round, not one per lens');
    for (const a of runs) {
      assert.match(a[2], /-wt\/E1$/);
      assert.match(a[3], /^[0-9a-f]{40,64}$/);
      assert.ok(isAncestor(repo, a[3], 'release/sample'), 'the base is a commit of the target');
    }
  } finally {
    rmAll(repo);
  }
});

pyTest('E63 AC4 final: a package that cannot be written leaves the review-package.mjs command in the prompt and the delivery goes on to the merge (C3)', () => {
  const repo = makeRunRepo();
  try {
    // the folder of the packages is a file: review-package.mjs cannot create it and exits with an error
    const blocked = path.join(repo, '.git', 'worktrees', 'E1', 'pt-evidence', 'review');
    const [t1, t2] = runResponses(repo).implementer;
    const implementer = [t1, { ...t2, $effects: [...t2.$effects, { write: blocked, text: 'x\n' }] }];
    const r = runWorkflow(runArgs(repo), runResponses(repo, { implementer }));
    assert.equal(r.result.results[0].merged, true, JSON.stringify(r.result.results[0]));
    assert.equal(r.result.status, 'done', JSON.stringify(r.result.operatorActions));
    const fin = finalCalls(r.calls);
    assert.equal(fin.length, 2);
    for (const c of fin) {
      const prompt = stagePrompt(c.prompt);
      assert.match(prompt, /Mode: review, lens: \w+\. Diff: run node "[^"]+\/scripts\/review-package\.mjs" "[^"]+-wt\/E1" [0-9a-f]{40,64} HEAD "[^"]+\/worktrees\/E1\/pt-evidence\/review\/E1-final1\.txt" and read that file with Read offset\/limit \(never git diff in a Bash output\)\nSpec /);
      assert.deepEqual(c.files.map((f) => f.size), [-1]);
      assert.doesNotMatch(c.prompt, /diff release\/sample\.\.\.HEAD/);
    }
    assert.equal(packageRuns(r.procs).length, 1, 'the package was tried once for the round');
  } finally {
    rmAll(repo);
  }
});

pyTest('E63 AC4 final: the package starts at the merge-base with the target, and a base or git dir the script cannot get leaves a placeholder with its git command, never an error', () => {
  const repo = makeRepo();
  try {
    const cwd = repo.replace(/\\/g, '/');
    const gitDir = git(repo, 'rev-parse', '--absolute-git-dir');
    const fork = git(repo, 'rev-parse', 'HEAD');
    const commit = (file) => {
      fs.writeFileSync(path.join(repo, file), 'x\n');
      git(repo, 'add', file);
      git(repo, 'commit', '-q', '-m', file);
    };
    git(repo, 'checkout', '-q', '-b', 'b');
    commit('on-branch.txt');
    git(repo, 'checkout', '-q', 'main');
    commit('on-target.txt');
    git(repo, 'checkout', '-q', 'b');
    const root = PLUGIN.replace(/\\/g, '/');
    const snippet = [
      `ROOT = ${JSON.stringify(root)}`,
      '_load_bridge(ROOT)',
      'R.root = ROOT',
      'D = Deliverable.__new__(Deliverable)',
      `D.E, D.wt = 'E1', ${JSON.stringify(cwd)}`,
      'async def snip():',
      '    real_git, real_cli = git_in, run_cli',
      '    def answer_for(word, answer):',
      '        def fake(d, *argv):',
      '            return answer() if word in argv else real_git(d, *argv)',
      "        globals()['git_in'] = fake",
      '    def boom():',
      "        raise ValueError('boom')",
      '    out = {}',
      "    R.target = 'main'",
      "    out['ok'] = D.final_diff(1)",
      "    R.target = 'no-such-ref'",
      "    out['noBase'] = D.final_diff(2)",
      "    R.target = 'main'",
      "    answer_for('merge-base', lambda: {'exit': 0, 'stdout': 'HEAD\\n', 'stderr': ''})",
      "    out['badBase'] = D.final_diff(3)",
      "    answer_for('--absolute-git-dir', lambda: {'exit': 128, 'stdout': '', 'stderr': 'no'})",
      "    out['noGitDir'] = D.final_diff(4)",
      "    answer_for('merge-base', boom)",
      "    out['gitRaises'] = D.final_diff(5)",
      "    globals()['git_in'] = real_git",
      '    def package_raises(argv, *a, **k):',
      "        return boom() if any('review-package' in str(x) for x in argv) else real_cli(argv, *a, **k)",
      "    globals()['run_cli'] = package_raises",
      "    out['packageRaises'] = D.final_diff(6)",
      '    return out',
    ].join('\n');
    const r = runWorkflow(undefined, {}, WORKFLOW, snippet);
    const file = (k) => `${gitDir}/pt-evidence/review/E1-final${k}.txt`;
    const command = (base, out) => `Diff: run node "${root}/scripts/review-package.mjs" "${cwd}" ${base} HEAD "${out}" and read that file with Read offset/limit (never git diff in a Bash output)`;
    const baseHow = (target) => `. First run git -C "${cwd}" merge-base ${target} HEAD and use its literal output as <base>.`;
    const dirHow = `. First run git -C "${cwd}" rev-parse --absolute-git-dir and use its literal output as <git-dir>.`;
    assert.equal(r.snip.ok, `Diff: the review package ${file(1)} (written by review-package.mjs: read it with Read offset/limit, never git diff in a Bash output)`);
    const pack = fs.readFileSync(file(1), 'utf8');
    assert.ok(pack.includes(`Base: ${fork}`), pack);
    assert.ok(pack.includes('on-branch.txt') && !pack.includes('on-target.txt'), 'the diff of target...HEAD: ' + pack);
    assert.equal(r.snip.noBase, command('<base>', file(2)) + baseHow('no-such-ref'));
    assert.equal(r.snip.badBase, command('<base>', file(3)) + baseHow('main'));
    assert.equal(r.snip.noGitDir, command(fork, '<git-dir>/pt-evidence/review/E1-final4.txt') + dirHow);
    assert.equal(r.snip.gitRaises, command('<base>', file(5)) + baseHow('main'));
    assert.equal(r.snip.packageRaises, command(fork, file(6)));
    assert.deepEqual(packageRuns(r.procs).map((a) => [a[3], a[5]]), [[fork, file(1)]], 'no package is tried without a base and a git dir');
    for (const k of [2, 3, 4, 5, 6]) assert.ok(!fs.existsSync(file(k)), file(k));
  } finally {
    rmAll(repo);
  }
});

// ---- the cleanup prunes the capture evidence of the deliverable, and parallelOk never goes back in resume args (E63)
const RESTRICTED_GATE = { name: 'prod', cmd: 'echo prod', kind: 'exit', restricted: true };
const fwd = (p) => p.replace(/\\/g, '/');
const pruneRuns = (procs) => captureRuns(procs, 'prune');
// A folder of capture evidence in the git dir of a linked worktree of the repository.
const evidenceDir = (repo, worktree, task) => path.join(repo, '.git', 'worktrees', worktree, 'pt-evidence', task);
// Neither the resume args nor the resumeWith of an operator action bring parallelOk back.
const assertNoParallelOk = (result) => {
  const given = [['resumeArgs', result.resumeArgs], ...(result.operatorActions || []).map((o) => [o.kind, o.resumeWith])].filter(([, a]) => a);
  assert.ok(given.length > 0, JSON.stringify(result));
  for (const [from, a] of given) assert.ok(!('parallelOk' in a), `${from}: ${JSON.stringify(a)}`);
};

pyTest('E63 AC2: a run to the merge prunes the capture evidence of the deliverable in both worktrees, before its worktree goes, and no resume args carry parallelOk', () => {
  const repo = makeRunRepo();
  try {
    const own = evidenceDir(repo, 'E1', 'E1-T9');
    const integration = evidenceDir(repo, '_integracao', 'E1-T9');
    const another = evidenceDir(repo, '_integracao', 'E10-T9');
    const [t1, t2] = runResponses(repo).implementer;
    const plant = [own, integration, another].map((dir) => ({ write: path.join(dir, '0001-line.json'), text: '{}\n' }));
    const implementer = [t1, { ...t2, $effects: [...t2.$effects, ...plant] }];
    const config = { ...RUN_CONFIG, gates: [...RUN_CONFIG.gates, RESTRICTED_GATE] };
    const r = runWorkflow(runArgs(repo, { config, parallelOk: true, maxParallel: 2 }), runResponses(repo, { implementer }));
    const row = r.result.results[0];
    assert.equal(row.merged, true, JSON.stringify(row));
    assert.ok(fs.existsSync(path.join(repo, '.git', 'worktrees', '_integracao', 'gitdir')), 'the folders were planted in the git dir of the integration worktree');
    assert.equal(fs.existsSync(integration), false, 'the evidence of E1 in the integration worktree is pruned');
    assert.equal(fs.existsSync(another), true, 'E10 is another deliverable: the prefix is E1-');
    const removal = r.procs.findIndex((a) => a[0] === 'git' && a.slice(-4, -1).join(' ') === 'worktree remove --force' && /-wt\/E1$/.test(fwd(a.at(-1))));
    assert.ok(removal >= 0, 'the worktree of E1 was removed');
    const wt = r.procs[removal].at(-1);
    const prunes = pruneRuns(r.procs);
    assert.deepEqual(prunes.map((a) => [...a.slice(2, -1), fwd(a.at(-1))]),
      [wt, wt.replace(/E1$/, '_integracao')].map((cwd) => ['prune', '--task-prefix', 'E1-', '--cwd', fwd(cwd)]));
    assert.ok(r.procs.indexOf(prunes[0]) < removal, 'the git dir of the worktree goes with it, so its prune runs first');
    assert.ok(!row.concerns.some((c) => c.includes('capture evidence not pruned')), row.concerns.join('|'));
    assert.ok(r.result.operatorActions.some((o) => o.resumeWith), JSON.stringify(r.result.operatorActions));
    assert.ok(r.result.resumeArgs, JSON.stringify(r.result));
    assertNoParallelOk(r.result);
  } finally {
    rmAll(repo);
  }
});

pyTest('E63 AC2: a prune that exits with an error or raises is a concern of the deliverable, never an error', () => {
  const repo = makeRunRepo();
  try {
    // the first prune (worktree of E1) exits 2; the second one (integration worktree) raises
    const snippet = [
      'import subprocess',
      '_orig = subprocess.run',
      'seen = []',
      'def _failing_prune(argv, *a, **k):',
      "    if 'prune' in argv and str(argv[1]).endswith('/scripts/capture.mjs'):",
      '        seen.append(argv[-1])',
      '        if len(seen) == 1:',
      "            return subprocess.CompletedProcess(argv, 2, b'', b'no')",
      "        raise ValueError('boom')",
      '    return _orig(argv, *a, **k)',
      'async def snip():',
      '    subprocess.run = _failing_prune',
      '    return await main()',
    ].join('\n');
    const r = runWorkflow(runArgs(repo), runResponses(repo), WORKFLOW, snippet);
    const res = r.snip;
    assert.equal(res.status, 'done', JSON.stringify(res));
    const row = res.results[0];
    assert.equal(row.merged, true, JSON.stringify(row));
    assert.deepEqual(row.concerns.filter((c) => c.includes('pruned')), ['capture evidence not pruned (exit 2)', 'capture evidence not pruned (exit none)']);
    assert.ok(!row.concerns.some((c) => c.includes('incomplete cleanup')), row.concerns.join('|'));
    assert.equal(fs.existsSync(path.join(`${repo}-wt`, 'E1')), false, 'the worktree is removed all the same');
  } finally {
    rmAll(repo);
  }
});

pyTest('E63 AC2: a cleanup with no worktree of the deliverable registered prunes only the integration worktree', () => {
  const { repo, sha } = makeInterruptedMerge();
  try {
    const r = runWorkflow(runArgs(repo, { acceptIntegrityAlerts: { E1: sha } }), { gates: GATE_READ, 'review-log': RESUME_LOG, report: reportWriter(repo) });
    assert.equal(r.result.results[0].merged, true, JSON.stringify(r.result));
    assert.equal(r.result.results[0].broken, false, JSON.stringify(r.result.operatorActions));
    const prunes = pruneRuns(r.procs);
    assert.equal(prunes.length, 1, JSON.stringify(prunes));
    assert.deepEqual(prunes[0].slice(2, -1), ['prune', '--task-prefix', 'E1-', '--cwd']);
    assert.match(fwd(prunes[0].at(-1)), /-wt\/_integracao$/);
  } finally {
    rmAll(repo);
  }
});

pyTest('E63 AC3: an early return, with a restricted gate in run mode and in dry-run, gives no resume args with parallelOk', () => {
  const repo = makeRepo();
  try {
    const unit = { name: 'unit', cmd: 'node --version', kind: 'exit' };
    const run = (extra, gates = [unit, RESTRICTED_GATE]) => runWorkflow(baseArgs(repo, { config: { gates }, parallelOk: true, maxParallel: 2, ...extra }));
    // run mode with nothing to deliver: E3 waits for E1 and E2
    const nothing = run({ mode: 'run', deliverables: ['E3'] });
    assert.equal(nothing.result.status, 'partial', JSON.stringify(nothing.result));
    assert.deepEqual(nothing.result.selection.order, []);
    assert.deepEqual(nothing.result.operatorActions.map((o) => o.kind), ['authorize-external']);
    assert.deepEqual(nothing.result.operatorActions[0].resumeWith.authorizeExternal, ['gate:prod']);
    assert.equal(nothing.result.resumeArgs.maxParallel, 2, 'only the release of parallel is dropped');
    assertNoParallelOk(nothing.result);
    const dry = run({ deliverables: ['E1'] });
    assert.equal(dry.result.status, 'done', JSON.stringify(dry.result));
    assert.ok(dry.result.resumeArgs, JSON.stringify(dry.result));
    assertNoParallelOk(dry.result);
    // run mode with every gate restricted: the error result carries the operator action
    const all = run({ mode: 'run', deliverables: ['E1'] }, [RESTRICTED_GATE]);
    assert.equal(all.result.status, 'error', JSON.stringify(all.result));
    assert.match(all.result.error, /^every gate is restricted/);
    assert.deepEqual(all.result.operatorActions.map((o) => o.kind), ['authorize-external']);
    assertNoParallelOk(all.result);
    for (const r of [nothing, dry, all]) assert.deepEqual(r.calls, []);
  } finally {
    rmAll(repo);
  }
});

pyTest('E63 AC3: an unfinished merge outside the selection gives no resume args with parallelOk', () => {
  const { repo } = makeInterruptedE2();
  try {
    const config = { ...RUN_CONFIG, gates: [...RUN_CONFIG.gates, RESTRICTED_GATE] };
    const r = runWorkflow(runArgs(repo, { config, parallelOk: true }), runResponses(repo));
    assert.equal(r.result.status, 'needs-operator', JSON.stringify(r.result));
    assert.deepEqual(r.result.operatorActions.map((o) => o.kind), ['authorize-external', 'unfinished-merge']);
    assert.ok(r.result.operatorActions.every((o) => o.resumeWith));
    assert.deepEqual(r.result.resumeArgs.deliverables, ['E2', 'E1']);
    assertNoParallelOk(r.result);
  } finally {
    rmAll(repo);
  }
});

pyTest('E63 AC3: a crash outside agent() (via $crash) gives no resume args with parallelOk', () => {
  const repo = makeRepo(withDonot);
  try {
    const config = { gates: [{ name: 'unit', cmd: 'node --version', kind: 'exit' }, RESTRICTED_GATE] };
    const r = runWorkflow(baseArgs(repo, { mode: 'run', config, parallelOk: true }), { 'discovery-donot': { $crash: 'boom' } });
    assert.equal(r.result.status, 'error', JSON.stringify(r.result));
    assert.match(r.result.error, /^RuntimeError: boom/);
    assert.deepEqual(r.result.operatorActions.map((o) => o.kind), ['authorize-external', 'infra']);
    assert.ok(r.result.operatorActions.every((o) => o.resumeWith));
    assert.ok(r.result.resumeArgs, JSON.stringify(r.result));
    assertNoParallelOk(r.result);
  } finally {
    rmAll(repo);
  }
});

// ---- the doNow of authorize-external names only the commits the branch has, in the words of opTasks of the .js (E63)
const HELD_TASK = { external: true, externalDedupe: 'check the outbox', testFirst: { exempt: 'the external effect runs once' } };
const planOfText = (tasks) => dataDoc('Plan E1', { ...PLAN_OBJ, tasks })
  .replace('```json data', `## Tarefas\n\n${tasks.map((t) => `### Tarefa ${t.n}: ${t.title}\n\nx\n\n`).join('')}\`\`\`json data`);
const planAnswers = (repo, text) => ({ 'plan-author': authorWrites(path.join(artDir(repo, 'E1'), 'plan.md'), text), 'plan-review': REVIEW_OK({ measuredPlanBlob: gitBlob(text) }) });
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

// ---- the floor of removed tests (E64): a real node:test gate over tests/, removedTests in the plan, test-extract removed run for real
// Without env -u the nested node --test inherits NODE_TEST_CONTEXT and runs no file at all.
const TAP_GATE = { name: 'tests', cmd: 'env -u NODE_TEST_CONTEXT node --test --test-reporter=tap tests/', kind: 'tests' };
const TAP_CONFIG = { gates: [TAP_GATE], projectContext: 'sample' };
const RETIRED = { file: 'tests/x.test.mjs', name: 'retired', why: 'retired on purpose', gate: 'tests' };
const FLOOR_REFUSED = '. Declare them in removedTests and resume, or restore them';
const SHA_REFUSED = 'test-extract refused: o sha256 de --output nao e o de --sha';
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

pyTest('E64 AC1 floor declared: a test removed and declared in removedTests passes the branch gates and the merge with the floor discounted', () => {
  const repo = makeFloorRepo();
  try {
    const snippet = [
      '_floor = Deliverable.removed_floor',
      'seen = []',
      'def _watched(self, g, tag, k):',
      "    gate = next(x for x in g['m']['gates'] if x['name'] == 'tests')",
      "    with open(gate['outPath'], 'rb') as f:",
      '        digest = hashlib.sha256(f.read()).hexdigest()',
      '    res = _floor(self, g, tag, k)',
      "    seen.append({'gate': gate, 'digest': digest, 'res': res})",
      '    return res',
      'async def snip():',
      '    Deliverable.removed_floor = _watched',
      '    result = await main()',
      "    return {'result': result, 'seen': seen, 'removedN': R.deliv['E1'].out.get('removedN')}",
    ].join('\n');
    const r = runWorkflow(runArgs(repo, { config: TAP_CONFIG }), floorResponses(repo, removingPlan()), WORKFLOW, snippet);
    const { result, seen, removedN } = r.snip;
    const row = result.results[0];
    assert.equal(row.merged, true, JSON.stringify(row));
    assert.ok(!roles(r.calls).some((x) => x === 'gates-fix' || x === 'merge-fix'), roles(r.calls).join('|'));
    assert.equal(seen.length, 1, JSON.stringify(seen));
    const [{ gate, digest, res }] = seen;
    assert.equal(digest, gate.outSha, 'the bytes of outPath at the moment of the call');
    assert.deepEqual([res.ok, res.n], [true, { tests: 1 }], JSON.stringify(res));
    assert.deepEqual(removedN, { tests: 1 });
    assert.deepEqual(row.concerns.filter((c) => c.includes('removed tests: ')),
      [`removed tests: only the total fell: tests: baseline ${gate.total + 1}, branch ${gate.total}, verified 1`]);
    assert.ok(!row.concerns.some((c) => c.includes('removedTests declared, not needed')), row.concerns.join('|'));
    const runs = removedRuns(r.procs);
    assert.equal(runs.length, 1, JSON.stringify(runs));
    assert.match(flag(runs[0], '--nonce'), /^[0-9a-f]{8}:E1:removed:tests:1$/);
    assert.deepEqual(['--output', '--sha', '--gate'].map((f) => flag(runs[0], f)), [gate.outPath, gate.outSha, 'tests']);
    assert.ok(runs[0].includes('--single-tests-gate'), runs[0].join(' '));
  } finally {
    rmAll(repo);
  }
});

pyTest('E64 AC1 floor undeclared: the same removal without removedTests stops at the branch gates, with no gates-fix and no extractor call', () => {
  const repo = makeFloorRepo();
  try {
    const r = runWorkflow(runArgs(repo, { config: TAP_CONFIG }), floorResponses(repo, plan2Text()));
    const row = r.result.results[0];
    assert.equal(row.merged, false, JSON.stringify(row));
    assert.equal(row.failKind, 'conteudo', JSON.stringify(row));
    const m = /^only the total fell: tests: baseline (\d+), branch (\d+), verified 0 \(none\)\. Declare them in removedTests and resume, or restore them$/.exec(row.error);
    assert.ok(m, row.error);
    assert.equal(Number(m[2]), Number(m[1]) - 1, row.error);
    assert.ok(!roles(r.calls).includes('gates-fix'), roles(r.calls).join('|'));
    assert.deepEqual(removedRuns(r.procs), []);
    assert.ok(!isAncestor(repo, 'feat/E1', 'release/sample'));
  } finally {
    rmAll(repo);
  }
});

pyTest('E64 C1 tampered output: a saved gate output changed after the measure is refused by test-extract removed, and nothing is merged', () => {
  const repo = makeFloorRepo();
  try {
    // a later exit gate appends one byte to every saved output; on the baseline the folder does not exist
    const tamper = { name: 'tamper', cmd: `for f in "${fwd(repo)}-wt/_tmp/E1-gates/"*.out; do if [ -f "$f" ]; then printf x >> "$f"; fi; done; true`, kind: 'exit' };
    const r = runWorkflow(runArgs(repo, { config: { ...TAP_CONFIG, gates: [TAP_GATE, tamper] } }), floorResponses(repo, removingPlan()));
    const row = r.result.results[0];
    assert.equal(row.merged, false, JSON.stringify(row));
    assert.equal(row.failKind, 'conteudo', JSON.stringify(row));
    assert.match(row.error, /^only the total fell: tests: baseline \d+, branch \d+, verified 0 \(/);
    assert.ok(row.error.endsWith(`verified 0 (${SHA_REFUSED})${FLOOR_REFUSED}`), row.error);
    assert.equal(removedRuns(r.procs).length, 1, JSON.stringify(removedRuns(r.procs)));
    assert.ok(!roles(r.calls).includes('gates-fix'), roles(r.calls).join('|'));
    assert.ok(!isAncestor(repo, 'feat/E1', 'release/sample'));
  } finally {
    rmAll(repo);
  }
});

pyTest('E64 AC2 refusal: removed_floor counts 0 for a saved output with another sha256 and for a gate with no output file, which runs no extractor', () => {
  const repo = makeRepo();
  try {
    const cwd = fwd(repo);
    fs.writeFileSync(path.join(repo, 'tests.out'), GREEN_TAP);
    const gate = { name: 'tests', ran: true, exit: 0, total: 3, skipped: 0, failedNames: [], outPath: `${cwd}/tests.out`, outSha: createHash('sha256').update('another output').digest('hex') };
    const { outPath, outSha, ...bare } = gate;
    const snippet = [
      `ROOT = ${JSON.stringify(fwd(PLUGIN))}`,
      '_load_bridge(ROOT)',
      "R.root, R.run_tag = ROOT, 'deadbeef'",
      "R.gates = [{'name': 'tests', 'kind': 'tests', 'cmd': 'x'}]",
      'D = Deliverable.__new__(Deliverable)',
      `D.E, D.wt, D.sync_at = 'E1', ${JSON.stringify(cwd)}, ${JSON.stringify(git(repo, 'rev-parse', 'HEAD'))}`,
      "D.spec_abs, D.plan_abs = D.wt + '/spec.md', D.wt + '/plan.md'",
      "D.my_base = {'tests': {'total': 4, 'skipped': 0, 'failedNames': [], 'exit': 0}}",
      "D.spec_data, D.plan_removed = {}, [{'file': 'tests/x.test.mjs', 'name': 'retired', 'why': 'retired on purpose', 'gate': 'tests'}]",
      'async def snip():',
      `    gates = json.loads(${JSON.stringify(JSON.stringify([gate, bare]))})`,
      "    return [D.removed_floor({'m': {'gates': [x], 'changedFiles': []}, 'failures': ['tests']}, '', 0) for x in gates]",
    ].join('\n');
    const r = runWorkflow(undefined, {}, WORKFLOW, snippet);
    const refused = (why) => ({ ok: false, msg: `only the total fell: tests: baseline 4, branch 3, verified 0 (${why})${FLOOR_REFUSED}` });
    assert.deepEqual(r.snip, [refused(SHA_REFUSED), refused('no output file')]);
    const runs = removedRuns(r.procs);
    assert.equal(runs.length, 1, JSON.stringify(runs));
    assert.deepEqual(['--nonce', '--output', '--sha'].map((f) => flag(runs[0], f)), ['deadbeef:E1:removed:tests:1', outPath, outSha]);
  } finally {
    rmAll(repo);
  }
});

pyTest('E64 AC2 wrong line: removed_floor counts 0 for a signed line of another gate, output or base, or whose verified is not an integer', () => {
  const repo = makeRepo();
  try {
    const { canon, fnv1a } = loadPure();
    const cwd = fwd(repo);
    const base = git(repo, 'rev-parse', 'HEAD');
    const outSha = createHash('sha256').update(GREEN_TAP).digest('hex');
    const gate = { name: 'tests', ran: true, exit: 0, total: 3, skipped: 0, failedNames: [], outPath: `${cwd}/tests.out`, outSha };
    const head = { tool: 'test-extract', command: 'removed', nonce: 'deadbeef:E1:removed:tests:1', gate: 'tests', base, outputSha: outSha, verified: 1, unverified: [], unverifiedCut: 0 };
    const signed = (over) => {
      const rest = { ...head, ...over };
      return JSON.stringify({ ...rest, digest: fnv1a(JSON.stringify(canon(rest))) });
    };
    // the first line is the one of this gate: it shows that the signature and the nonce of the others pass
    const lines = [{}, { gate: 'other' }, { outputSha: createHash('sha256').update('another output').digest('hex') }, { base: '0'.repeat(40) }, { verified: '1' }].map(signed);
    const snippet = [
      `ROOT = ${JSON.stringify(fwd(PLUGIN))}`,
      '_load_bridge(ROOT)',
      "R.root, R.run_tag = ROOT, 'deadbeef'",
      "R.gates = [{'name': 'tests', 'kind': 'tests', 'cmd': 'x'}]",
      'D = Deliverable.__new__(Deliverable)',
      `D.E, D.wt, D.sync_at = 'E1', ${JSON.stringify(cwd)}, ${JSON.stringify(base)}`,
      "D.spec_abs, D.plan_abs = D.wt + '/spec.md', D.wt + '/plan.md'",
      "D.my_base = {'tests': {'total': 4, 'skipped': 0, 'failedNames': [], 'exit': 0}}",
      "D.spec_data, D.plan_removed = {}, [{'file': 'tests/x.test.mjs', 'name': 'retired', 'why': 'retired on purpose', 'gate': 'tests'}]",
      `LINES = json.loads(${JSON.stringify(JSON.stringify(lines))})`,
      '_real_cli = run_cli',
      'def run_cli(argv, *a, **kw):', // only the extractor is simulated: the pure block still runs in node
      "    if len(argv) > 2 and argv[2] == 'removed':",
      "        return {'exit': 0, 'stdout': LINES.pop(0), 'stderr': ''}",
      '    return _real_cli(argv, *a, **kw)',
      'async def snip():',
      `    gate = json.loads(${JSON.stringify(JSON.stringify(gate))})`,
      "    results = [D.removed_floor({'m': {'gates': [gate], 'changedFiles': []}, 'failures': ['tests']}, '', 0) for _ in range(len(LINES))]",
      "    return {'results': results, 'left': len(LINES)}",
    ].join('\n');
    const r = runWorkflow(undefined, {}, WORKFLOW, snippet);
    const [own, ...others] = r.snip.results;
    assert.deepEqual(own, { ok: true, n: { tests: 1 }, msg: 'only the total fell: tests: baseline 4, branch 3, verified 1' });
    const refused = { ok: false, msg: `only the total fell: tests: baseline 4, branch 3, verified 0 (wrong line)${FLOOR_REFUSED}` };
    assert.deepEqual(others, [refused, refused, refused, refused]);
  } finally {
    rmAll(repo);
  }
});

pyTest('E64 C2 flash read: a lower total read by the flash reader goes to gates-fix and runs no extractor', () => {
  const repo = makeRunRepo();
  try {
    const wt = path.join(`${repo}-wt`, 'E1');
    const config = { ...RUN_CONFIG, gates: [RUN_CONFIG.gates[1]] }; // only the tests gate, of an unknown format
    const r = runWorkflow(runArgs(repo, { config }), runResponses(repo, {
      ...planAnswers(repo, removingPlan()),
      gates: [{ ...GATE_READ }, { ...GATE_READ, total: 2 }, { ...GATE_READ }], // baseline, branch, after the fix
      'gates-fix': { $effects: commitEffects(wt, { 'src/fix.mjs': 'export default 0;\n' }, 'E1 gates-fix: x'), $value: IMPL_DONE() },
      'gates-fix-review': REVIEW_OK({ commitsInRange: 1 }),
    }));
    const row = r.result.results[0];
    assert.equal(row.merged, true, JSON.stringify(row));
    assert.equal(roles(r.calls).filter((x) => x === 'gates-fix').length, 1, roles(r.calls).join('|'));
    assert.deepEqual(removedRuns(r.procs), []);
  } finally {
    rmAll(repo);
  }
});

pyTest('E64 C3 declared: removedTests declared with green gates is a concern and runs no extractor', () => {
  const repo = makeRunRepo();
  try {
    const implementer = [runResponses(repo).implementer[0], greenT2(path.join(`${repo}-wt`, 'E1'))];
    const r = runWorkflow(runArgs(repo), runResponses(repo, { ...planAnswers(repo, removingPlan()), implementer }));
    const row = r.result.results[0];
    assert.equal(row.merged, true, JSON.stringify(row));
    assert.deepEqual(row.concerns.filter((c) => c.includes('removed')), ['removedTests declared, not needed']);
    assert.ok(!roles(r.calls).includes('gates-fix'), roles(r.calls).join('|'));
    assert.deepEqual(removedRuns(r.procs), []);
  } finally {
    rmAll(repo);
  }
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
