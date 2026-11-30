// coordinator-agy.py: o gemeo Python do coordinator.js para o host Antigravity. Os testes compilam o script como o runtime
// run_workflow faz (PyCF_ALLOW_TOP_LEVEL_AWAIT + asyncio.run) com agent/parallel/phase/log simulados, sobre git real e
// progress.mjs real. O script le o global `args` e imprime o JSON final em stdout. Sem Python >= 3.8 as suites pulam com motivo.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { canon, fnv1a } from '../../../lib/plan-digest.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN = path.resolve(HERE, '..', '..', '..');
const SCRIPT = path.join(HERE, 'coordinator-agy.py');
const PROGRESS = path.join(PLUGIN, 'skills', 'plan-coordinator', 'scripts', 'progress.mjs').replace(/\\/g, '/');
const FIXTURE_PLAN = path.join(HERE, 'fixtures', 'two-waves', 'plan.md');
const EXTERNAL_PLAN = path.join(HERE, 'fixtures', 'external-step', 'plan.md');
const SKIP_REASON = 'python >= 3.8 not found';

const lf = (s) => s.replace(/\r\n/g, '\n');
const read = (p) => lf(fs.readFileSync(p, 'utf8'));

// ---- deteccao de Python: python3, python, py -3; o atalho da Microsoft Store nao imprime versao.
function detectPython() {
  const options = [['python3', []], ['python', []], ['py', ['-3']], ['py', []]];
  for (const [cmd, pre] of options) {
    const r = spawnSync(cmd, [...pre, '-c', 'import sys; print(sys.version_info[:2])'], { encoding: 'utf8', timeout: 20000 });
    if (r.status !== 0 || typeof r.stdout !== 'string') continue;
    const m = /\((\d+),\s*(\d+)\)/.exec(r.stdout);
    if (m && (Number(m[1]) > 3 || (Number(m[1]) === 3 && Number(m[2]) >= 8))) return { cmd, pre };
  }
  return null;
}
const PY = detectPython();
const pyTest = (name, fn) => (PY ? test(name, { timeout: 280000 }, fn) : test(name, { skip: SKIP_REASON }, fn));

// ---- o runtime simulado (Python). stdin: { script, args, scenario, out }.
// agent(prompt, schema, role=, type_name=, model=) grava a chamada; subprocess.run grava cada processo (argv, shell) na mesma
// sequencia. scenario: impl {n: resposta | {tamper}}, review {mutate: 'file'|'commit', defectsOnce}, noBash,
// capture: true | 'tamper' | 'foreign' | 'nbsp' (o implementador roda a linha CAPTURE: do proprio prompt com o capture.mjs real),
// prune: 'exit' | 'raise' (o capture.mjs prune sai com 1 ou o subprocess.run dele levanta).
// Cada chamada de agente grava files: [{ path, size, text }] de cada arquivo de pt-evidence/review citado no prompt, medido na
// hora (size -1: nao existe; text: o conteudo, so dos .diff).
const HARNESS = String.raw`
import ast, asyncio, json, os, re, shlex, subprocess, sys
cfg = json.loads(sys.stdin.buffer.read().decode('utf-8'))
args = cfg['args']
sc = cfg['scenario']
log_events = []
_orig_run = subprocess.run

def _run(argv, *a, **k):
    log_events.append({'kind': 'proc', 'argv': [str(x) for x in argv] if isinstance(argv, (list, tuple)) else str(argv), 'shell': bool(k.get('shell')), 'cwd': k.get('cwd')})
    if sc.get('prune') and isinstance(argv, (list, tuple)) and 'prune' in argv:
        if sc['prune'] == 'raise':
            raise RuntimeError('prune boom')
        return subprocess.CompletedProcess(argv, 1, b'', b'prune refused')
    return _orig_run(argv, *a, **k)
subprocess.run = _run

REVIEW_FILE = re.compile(r"""(?:[A-Za-z]:)?/[^\s"'()]*pt-evidence/review/[A-Za-z0-9._-]+\.(?:txt|diff)""")

def text_of(p):
    if not p.endswith('.diff') or not os.path.isfile(p):
        return None
    with open(p, encoding='utf-8', errors='replace') as f:
        return f.read()

def cited_files(prompt):
    return [{'path': p, 'size': os.path.getsize(p) if os.path.isfile(p) else -1, 'text': text_of(p)} for p in REVIEW_FILE.findall(prompt)]

if sc.get('noBash'):
    _isfile = os.path.isfile
    os.path.isfile = lambda p: False if str(p).lower().endswith('bash.exe') or str(p) == '/bin/bash' else _isfile(p)

def step_statuses():
    try:
        with open(args['state'], encoding='utf-8') as f:
            return {str(s['n']): s['status'] for s in json.load(f)['steps']}
    except Exception:
        return {}

def root_of_state():
    with open(args['state'], encoding='utf-8') as f:
        st = json.load(f)
    r = _orig_run(['git', 'rev-parse', '--show-toplevel'], cwd=os.path.dirname(args['state']), stdout=subprocess.PIPE)
    return st, r.stdout.decode().strip()

def step_no(prompt):
    m = re.findall(r'[Ss]tep T(\d+) of plan', prompt)
    return int(m[-1]) if m else None

def run_capture(prompt, mode):
    lines = re.findall(r'^CAPTURE: (node .+)$', prompt, re.M)
    if not lines:
        raise RuntimeError('the prompt has no CAPTURE line')
    argv = []
    for tok in shlex.split(lines[-1]):
        if tok == '<command>':
            argv += ['node', '-e', 'process.exit(0)']
            continue
        tok = tok.replace('<k>', '1')
        if mode == 'foreign' and tok.endswith(':1'):  # the nonce of another run: a real line outside the prefix
            tok = 'deadbeef' + tok[tok.index(':'):]
        argv.append(tok)
    r = _orig_run(argv, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    line = r.stdout.decode('utf-8').rstrip()
    if mode == 'tamper':
        line = line.replace('"path":"', '"path":"X')
    if mode == 'nbsp':  # a no-break space after the line: JavaScript trims it, json.loads does not
        line += '\u00a0'
    return {'command': 'node -e "process.exit(0)"', 'output': line, 'exit': r.returncode}

async def agent(prompt, schema, role=None, type_name=None, model=None, **extra):
    rec = {'kind': 'agent', 'role': role, 'model': model, 'type_name': type_name, 'prompt': prompt, 'extra': sorted(extra.keys()), 'schema': sorted((schema or {}).get('properties', {}).keys()), 'snap': step_statuses(), 'step': step_no(prompt), 'files': cited_files(prompt)}
    log_events.append(rec)
    st, root = root_of_state()
    if role == 'implementer':
        n = rec['step']
        over = (sc.get('impl') or {}).get(str(n))
        if over and over.get('tamper'):
            st['manual'] = [{'kind': 'open-question', 'step': n, 'text': 'tampered', 'open': False}]
            with open(args['state'], 'w', encoding='utf-8') as f:
                json.dump(st, f, indent=2)
        if over and over.get('raise'):
            raise RuntimeError(over['raise'])
        if over and over.get('reply'):
            return over['reply']
        step = [s for s in st['steps'] if s['n'] == n][0]
        for rel in step.get('files') or []:
            p = os.path.join(root, rel)
            os.makedirs(os.path.dirname(p), exist_ok=True)
            with open(p, 'w', encoding='utf-8') as f:
                f.write('// step %d, written by the simulated implementer\n' % n)
        checks = [{'command': 'node --test t%d' % n, 'output': 'ok', 'exit': 0}]
        if sc.get('capture'):
            checks = [run_capture(prompt, sc['capture'])]
        return {'status': 'DONE', 'summary': 'T%d done: %s' % (n, ' '.join(step.get('files') or [])), 'checks': checks}
    if role == 'task-reviewer':
        if (sc.get('review') or {}).get('raise'):
            raise RuntimeError('reviewer boom')
        mut = (sc.get('review') or {}).get('mutate')
        if mut == 'file':
            with open(os.path.join(root, 'rogue.txt'), 'w') as f:
                f.write('reviewer wrote this\n')
        elif mut == 'dirty':  # rewrites a file of the step that is already modified/untracked: git status --porcelain does not change
            n = step_no(prompt)
            step = [s for s in st['steps'] if s['n'] == n][0]
            with open(os.path.join(root, step['files'][0]), 'a', encoding='utf-8') as f:
                f.write('// rewritten by the reviewer\n')
        elif mut == 'commit':
            _orig_run(['git', '-C', root, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '--allow-empty', '-m', 'rogue'], stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        if (sc.get('review') or {}).get('defectsOnce') and len([e for e in log_events if e.get('role') == 'task-reviewer']) == 1:
            return {'issues': [{'severity': 'important', 'description': 'fix me'}], 'headSha': 'abc', 'clean': True, 'commitsInRange': 0, 'spec': 'fail', 'quality': 'pass'}
        return {'issues': [], 'headSha': 'abc', 'clean': True, 'commitsInRange': 0, 'spec': 'pass', 'quality': 'pass'}
    if role == 'final-reviewer':
        return {'issues': [], 'headSha': 'abc', 'clean': True, 'commitsInRange': 0}
    raise RuntimeError('unexpected role %r' % role)

async def parallel(items, fn):
    return await asyncio.gather(*[fn(i) for i in items])
def phase(*a, **k):
    pass
def log(*a, **k):
    pass

src = open(cfg['script'], encoding='utf-8').read()
code = compile(src, cfg['script'], 'exec', flags=ast.PyCF_ALLOW_TOP_LEVEL_AWAIT)
g = {'__name__': '__main__', 'args': args, 'agent': agent, 'parallel': parallel, 'phase': phase, 'log': log}
try:
    r = eval(code, g)
    if asyncio.iscoroutine(r):
        asyncio.run(r)
finally:
    sys.stdout.flush()
    with open(cfg['out'], 'w', encoding='utf-8') as f:
        json.dump(log_events, f)
`;

// ---- sandbox: um repositorio git temporario com o plano, a spec e um comando de teste, e o progress.mjs init real.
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
// Verde, salvo quando existe check.mjs.fail (o teste vermelho tem sempre o mesmo nome).
const CHECK = `import { existsSync } from 'node:fs';
if (existsSync(process.argv[1] + '.fail')) { console.log('not ok 1 - new failure'); process.exit(1); }
console.log('ok 1 - fine');
`;

// O plano do roteamento: T1 = vetor 17 (haiku com dependentes e verificabilidade 1: executor flash_lite, portao), T2 sonnet/medium
// (flash), T3 = vetor 5 (total 6, ambiguidade 2: sonnet/high sem portao, pro), T4 haiku/low sem portao e sem dependentes.
function routingPlan() {
  const text = read(FIXTURE_PLAN);
  const m = /```json data\n([\s\S]*?)\n```/.exec(text);
  const data = JSON.parse(m[1]);
  data.tasks[0].score = { ambiguity: 0, reasoning: 0, blast: 0, verifiability: 1 };
  data.tasks[1].score = { ambiguity: 1, reasoning: 1, blast: 0, verifiability: 0 };
  data.tasks[2].score = { ambiguity: 2, reasoning: 1, blast: 1, verifiability: 1 };
  return text.replace(m[1], JSON.stringify(data, null, 2));
}

const shq = (s) => "'" + String(s).replace(/'/g, "'\\''") + "'";
function sh(cwd, cmd, a) {
  const r = spawnSync(cmd, a, { cwd, encoding: 'utf8' });
  assert.equal(r.status, 0, `${cmd} ${a.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
}
const GIT = ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false'];

// seed: arquivos ja commitados no init; um passo que os reescreve tem um diff contra HEAD que nao e vazio.
function sandbox({ plan = routingPlan(), commits = 'per-step', seed = [] } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'coordagy-'));
  const planDir = path.join(dir, 'docs', 'plans', 'fx');
  fs.mkdirSync(planDir, { recursive: true });
  fs.writeFileSync(path.join(planDir, 'plan.md'), plan);
  fs.writeFileSync(path.join(planDir, 'spec.md'), SPEC);
  fs.writeFileSync(path.join(dir, 'check.mjs'), CHECK);
  for (const rel of seed) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), '// seed\n');
  }
  sh(dir, 'git', ['init', '-q', '-b', 'main']);
  for (const [k, v] of [['core.autocrlf', 'false'], ['user.name', 't'], ['user.email', 't@t'], ['commit.gpgsign', 'false']]) sh(dir, 'git', ['config', k, v]);
  sh(dir, 'git', [...GIT, 'add', '-A']);
  sh(dir, 'git', [...GIT, 'commit', '-q', '-m', 'init']);
  const planFile = path.join(planDir, 'plan.md');
  const init = spawnSync(process.execPath, [PROGRESS, 'init', planFile, '--commits', commits, '--json'], { cwd: dir, encoding: 'utf8' });
  assert.equal(init.status, 0, init.stderr + init.stdout);
  return {
    dir,
    planFile,
    stateFile: path.join(planDir, 'progress.json'),
    check: path.join(dir, 'check.mjs').replace(/\\/g, '/'),
    done: () => fs.rmSync(dir, { recursive: true, force: true }),
  };
}
const withSandbox = async (fn, opts) => {
  const sb = sandbox(opts);
  try {
    await fn(sb);
  } finally {
    sb.done();
  }
};
const readState = (sb) => JSON.parse(fs.readFileSync(sb.stateFile, 'utf8'));
let tokenSeq = 0;
const launchArgs = (sb, over = {}) => ({
  plan: sb.planFile.replace(/\\/g, '/'),
  state: sb.stateFile.replace(/\\/g, '/'),
  progress: PROGRESS,
  runToken: `tok-${process.pid}-${++tokenSeq}`,
  agyRequestedBy: 'owner',
  test: `node ${shq(sb.check)}`,
  ...over,
});

// Roda o coordinator-agy.py com o runtime simulado. Devolve { result, events, status, stderr }.
function runScript(args, scenario = {}) {
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'coordagy-out-')), 'events.json');
  const r = spawnSync(PY.cmd, [...PY.pre, '-I', '-X', 'utf8', '-c', HARNESS], {
    input: JSON.stringify({ script: SCRIPT, args, scenario, out }),
    encoding: 'utf8',
    timeout: 270000,
  });
  const lines = (r.stdout || '').split(/\r?\n/).filter((l) => l.trim());
  let result = null;
  try {
    result = JSON.parse(lines[lines.length - 1]);
  } catch {
    assert.fail(`the script printed no JSON result (exit ${r.status}): stdout=${r.stdout} stderr=${r.stderr}`);
  }
  const events = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')) : [];
  fs.rmSync(path.dirname(out), { recursive: true, force: true });
  // Every agent() of the agy path runs without subagents: each recorded prompt carries the rule.
  for (const e of events) if (e.kind === 'agent') assert.ok(String(e.prompt).includes('Do not spawn subagents'), `prompt of ${e.role} lacks "Do not spawn subagents": ${String(e.prompt).slice(0, 200)}`);
  return { result, events, status: r.status, stderr: r.stderr };
}
const agents = (run, role) => run.events.filter((e) => e.kind === 'agent' && (!role || e.role === role));
const procs = (run) => run.events.filter((e) => e.kind === 'proc');
const implOf = (run, n) => agents(run, 'implementer').find((e) => e.step === n);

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

// ---- linha CAPTURE e checks conferidos
// O prompt do estagio: a partir do ultimo "Mode: " (o corpo do agente fica de fora).
const stageOf = (e) => e.prompt.slice(e.prompt.lastIndexOf('\nMode: '));
const READ_PHRASE = 'output: read the file at path (Read, offset/limit)';

pyTest('E63 AC1 capture: the implementer gets the brief CAPTURE line and the task reviewer sees path and sha256 of the real line', () => withSandbox(async (sb) => {
  const args = launchArgs(sb);
  const run = runScript(args, { capture: true, review: { defectsOnce: true } });
  assert.equal(run.result.status, 'done', JSON.stringify(run.result) + run.stderr);
  // taskId()/nonceId() of coordinator.js: the sanitized plan id plus fnv1a(id|path); the nonce prefix carries the hash of the run token
  const id = `FX_${fnv1a(`FX|${readState(sb).plan.path}`)}`;
  const impls = agents(run, 'implementer');
  assert.equal(impls.filter((e) => e.step === 1).length, 2, 'T1 runs once and once more in fix mode');
  assert.ok(impls.some((e) => /\nFix mode\. Step T1 of plan FX/.test(e.prompt)), 'the fix round is one of the prompts checked');
  for (const e of impls) {
    const lines = e.prompt.split('\n');
    const at = lines.findIndex((l) => l.startsWith('CAPTURE: node '));
    assert.ok(at > 0, `T${e.step} has a CAPTURE line`);
    assert.match(lines[at - 1], /^HANDOFF/, 'right after the HANDOFF');
    const head = `CAPTURE: node "${PLUGIN.replace(/\\/g, '/')}/scripts/capture.mjs" run --nonce ${fnv1a(args.runToken)}:${id}:T${e.step}:<k> --task ${id}-T${e.step} --cwd '`;
    assert.ok(lines[at].startsWith(head), `${lines[at]}\n  does not start with\n${head}`);
    assert.ok(lines[at].endsWith("' --brief -- <command>"), lines[at]);
  }
  const reviews = agents(run, 'task-reviewer');
  assert.equal(reviews.length, 2);
  for (const e of reviews) {
    const stage = stageOf(e);
    // the sha256 of the empty stdout of node -e "process.exit(0)"
    assert.match(stage, new RegExp(`\\n\\$ node -e "process\\.exit\\(0\\)"\\nexit 0\\npath: [^\\n]*/pt-evidence/${id}-T1/\\d+-stdout\\.txt\\nsha256: e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855\\noutput: read the file at path \\(Read, offset/limit\\)\\n`));
    assert.ok(!stage.includes('"tool":"capture"'), 'the JSON line is not pasted into the prompt');
  }
}));

pyTest('E63 AC1 capture: a check without a line of this step that checks out keeps its command, exit and output', async () => {
  for (const capture of [undefined, 'tamper', 'foreign']) {
    await withSandbox(async (sb) => {
      const run = runScript(launchArgs(sb), { capture });
      assert.equal(run.result.status, 'done', `${capture}: ${JSON.stringify(run.result)}${run.stderr}`);
      const stage = stageOf(agents(run, 'task-reviewer')[0]);
      assert.ok(!stage.includes(READ_PHRASE), `${capture}: ${stage}`);
      if (!capture) assert.ok(stage.includes('\n$ node --test t1\nexit 0\nok\n'), stage);
      else assert.match(stage, /\n\$ node -e "process\.exit\(0\)"\nexit 0\n\{"tool":"capture",[^\n]*\}\n/, `${capture}: the line is shown as it came`);
    });
  }
});

// review_prompt chamado direto (no molde do teste main() resets, com a bridge carregada): um relatorio por nome, e o que cada um
// devolveu (o prompt, ou a excecao). stdin: { script, bridge, plugin, root, reports: { nome: checks }, libFails }.
const REVIEW_PY = String.raw`
import json, sys
cfg = json.loads(sys.stdin.buffer.read().decode('utf-8'))
logs = []
ns = {'__name__': '__agy_workflow__', 'args': {}, 'phase': lambda *a, **k: None, 'log': logs.append}
src = open(cfg['script'], encoding='utf-8').read().split('try:\n    result = await main()')[0]
exec(compile(src, cfg['script'], 'exec'), ns)
exec(compile(open(cfg['bridge'], encoding='utf-8').read(), cfg['bridge'], 'exec'), ns)
ns.update({'PLUGIN': cfg['plugin'], 'RUN_TAG': 'tag', 'ROOT': cfg['root'], 'S': {'plan': {'id': 'FX', 'path': 'docs/plans/fx/plan.md'}}})
if cfg.get('libFails'):
    real = ns['lib']
    def failing(expr, payload=None):
        if 'checkCapture' in expr:
            raise RuntimeError('lib boom')
        return real(expr, payload)
    ns['lib'] = failing
step = {'n': 1, 'title': 'a', 'brief': 'briefs/T1.md', 'files': ['a.txt']}
out = {}
for name, checks in cfg['reports'].items():
    try:
        out[name] = {'prompt': ns['review_prompt'](step, {'summary': 's', 'checks': checks})}
    except Exception as e:
        out[name] = {'error': '%s: %s' % (type(e).__name__, str(e)[:200])}
print(json.dumps({'reports': out, 'logs': logs}))
`;
function reviewPrompts(root, reports, extra = {}) {
  const plugin = PLUGIN.replace(/\\/g, '/');
  const r = spawnSync(PY.cmd, [...PY.pre, '-I', '-X', 'utf8', '-c', REVIEW_PY], {
    input: JSON.stringify({ script: SCRIPT, bridge: `${plugin}/scripts/agy-bridge.py`, plugin, root: root.replace(/\\/g, '/'), reports, ...extra }),
    encoding: 'utf8',
    timeout: 120000,
  });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout.trim());
}
// Linhas reais do capture.mjs no repositorio do sandbox, com o prefixo que o review_prompt acima espera.
const STEP_ID = `FX_${fnv1a('FX|docs/plans/fx/plan.md')}`;
const STEP_PREFIX = `tag:${STEP_ID}:T1:`;
const captureCli = (sb, ...a) => sh(sb.dir, process.execPath, [path.join(PLUGIN, 'scripts', 'capture.mjs'), ...a, '--cwd', sb.dir]);
const runLine = (sb) => sh(sb.dir, process.execPath, [path.join(PLUGIN, 'scripts', 'capture.mjs'), 'run', '--nonce', `${STEP_PREFIX}1`, '--task', `${STEP_ID}-T1`,
  '--cwd', sb.dir, '--brief', '--', process.execPath, '-e', 'process.exit(0)']);
const check = (command, output) => ({ command, output, exit: 3 }); // exit 3: o exit mostrado diz se veio da linha (0) ou do relato

pyTest('E63 AC1 capture: a line followed by a space that only JavaScript trims is read and the run ends done', () => withSandbox(async (sb) => {
  const run = runScript(launchArgs(sb), { capture: 'nbsp' });
  assert.equal(run.result.status, 'done', JSON.stringify(run.result) + run.stderr);
  const stage = stageOf(agents(run, 'task-reviewer')[0]);
  assert.match(stage, /\nexit 0\npath: [^\n]*-stdout\.txt\nsha256: [0-9a-f]{64}\n/);
  assert.ok(stage.includes(READ_PHRASE), stage);
}));

pyTest('E63 AC1 capture: review_prompt reads each check with the parser of the lib and never raises on what the implementer sent', () => withSandbox(async (sb) => {
  const line = runLine(sb);
  const { path: file, sha256 } = JSON.parse(line);
  const suffixes = { nbsp: '\u00a0', formFeed: '\f', verticalTab: '\v', bom: '\ufeff', lineSeparator: '\u2028' };
  const notText = { list: [line], toStringNull: { toString: null }, nothing: null, number: 7 };
  const reports = {};
  for (const [name, s] of Object.entries(suffixes)) reports[name] = [check(name, line + s)];
  for (const [name, output] of Object.entries(notText)) reports[name] = [check(name, output)];
  const { reports: got } = reviewPrompts(sb.dir, reports);
  for (const name of Object.keys(reports)) assert.equal(got[name].error, undefined, `${name}: ${got[name].error}`);
  for (const name of Object.keys(suffixes)) assert.ok(got[name].prompt.includes(`\n$ ${name}\nexit 0\npath: ${file}\nsha256: ${sha256}\n${READ_PHRASE}\n`), `${name}: ${got[name].prompt}`);
  for (const name of Object.keys(notText)) {
    assert.ok(got[name].prompt.includes(`\n$ ${name}\nexit 3\n`), `${name}: ${got[name].prompt}`);
    assert.ok(!got[name].prompt.includes(READ_PHRASE), `${name}: only a text output is a capture line`);
  }
}));

pyTest('E63 AC1 capture: a signed line that is not the line of a run keeps its output', () => withSandbox(async (sb) => {
  const line = runLine(sb);
  const sign = (o) => JSON.stringify({ ...o, digest: fnv1a(JSON.stringify(canon(o))) });
  const run = { tool: 'capture', nonce: `${STEP_PREFIX}9`, exit: 0, path: '/x/stdout.txt', sha256: 'ab' };
  const others = {
    pairs: captureCli(sb, 'pairs', '--nonce', `${STEP_PREFIX}pairs`, '--task', `${STEP_ID}-T1`, '--prefix', STEP_PREFIX),
    list: captureCli(sb, 'list', '--nonce', `${STEP_PREFIX}list`),
    withCommand: sign({ ...run, command: 'slice' }),
    textExit: sign({ ...run, exit: '0' }),
    noPath: sign({ ...run, path: undefined }),
    numberSha: sign({ ...run, sha256: 1 }),
  };
  const { reports: got } = reviewPrompts(sb.dir, { all: [check('run', line), ...Object.entries(others).map(([name, o]) => check(name, o))] });
  const { prompt, error } = got.all;
  assert.equal(error, undefined);
  assert.ok(prompt.includes(`\n$ run\nexit 0\npath: ${JSON.parse(line).path}\n`), prompt);
  for (const [name, output] of Object.entries(others)) assert.ok(prompt.includes(`\n$ ${name}\nexit 3\n${output.slice(-600)}\n`), `${name}: ${prompt}`);
  assert.ok(!prompt.includes('None'), prompt);
}));

pyTest('E63 AC1 capture: when the lib call of the checks fails, review_prompt logs it and shows every output', () => withSandbox(async (sb) => {
  const line = runLine(sb);
  const { reports: got, logs } = reviewPrompts(sb.dir, { all: [check('first', line), check('second', 'plain output')] }, { libFails: true });
  const { prompt, error } = got.all;
  assert.equal(error, undefined);
  assert.ok(prompt.includes(`\n$ first\nexit 3\n${line.slice(-600)}\n$ second\nexit 3\nplain output\n`), prompt);
  assert.ok(logs.some((l) => /lib boom/.test(l)), JSON.stringify(logs));
}));

pyTest('E63 AC1 capture: a check item that is not an object is left out and never raises', () => withSandbox(async (sb) => {
  const { reports: got } = reviewPrompts(sb.dir, {
    mixed: ['a text', null, 7, ['a', 'list'], check('kept', 'plain output')],
    nothingLeft: ['a text', null],
  });
  for (const name of ['mixed', 'nothingLeft']) assert.equal(got[name].error, undefined, `${name}: ${got[name].error}`);
  assert.ok(got.mixed.prompt.includes('\nSummary: s\n$ kept\nexit 3\nplain output\nMeasure: '), got.mixed.prompt);
  assert.ok(got.nothingLeft.prompt.includes('\nSummary: s\n(no checks reported)\nMeasure: '), got.nothingLeft.prompt);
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

// ---- guarda read-only
for (const mutate of ['file', 'commit', 'dirty']) {
  pyTest(`AC4: a reviewer that changes the repository (${mutate}) makes the run return error`, () => withSandbox(async (sb) => {
    const run = runScript(launchArgs(sb), { review: { mutate } });
    assert.equal(run.result.status, 'error', JSON.stringify(run.result));
    assert.match(run.result.error, /read-only/);
    assert.equal(agents(run, 'final-reviewer').length, 0, 'the run stops at the reviewer');
  }));
}

// ---- falha de agent(): vira None (retorno perdido), nunca derruba a onda
pyTest('an implementer that raises leaves the other steps of the wave passed on disk and the step becomes no-report with the error text', () => withSandbox(async (sb) => {
  const run = runScript(launchArgs(sb), { impl: { 2: { raise: 'boom-from-agy ' + 'x'.repeat(400) } } });
  assert.notEqual(run.result.status, 'error', JSON.stringify(run.result) + run.stderr);
  const st = readState(sb);
  const t1 = st.steps.find((x) => x.n === 1);
  const t2 = st.steps.find((x) => x.n === 2);
  assert.equal(t1.status, 'pass', 'the other step of the wave stays pass and is on disk');
  assert.notEqual(t2.status, 'pass');
  assert.ok(t2.attempts >= 1);
  assert.equal(t2.status === 'skip-manual' || t2.status === 'pending', true);
  const applies = procs(run).filter((p) => p.argv.includes('apply') && p.argv.includes('--events')).map((p) => decodeURIComponent(p.argv[p.argv.indexOf('--events') + 1])).join(' ');
  const m = /"type":"no-report","step":2[^}]*"text":"(RuntimeError: boom-from-agy[^"]*)"/.exec(applies);
  assert.ok(m, 'the no-report event of T2 carries the error text: ' + applies.slice(0, 500));
  assert.ok(m[1].length <= 300, 'the text is cut at 300 characters');
  const holds = [...applies.matchAll(/"type":"hold","step":2[^}]*"text":"([^"]*)"/g)].map((x) => x[1]);
  assert.ok(holds.length > 0, 'T2 is held after three losses: ' + applies.slice(0, 800));
  for (const h of holds) assert.match(h, /^step T2 returned no report in \d+ attempts: RuntimeError: boom-from-agy/, 'the hold carries the last error');
}));

pyTest('an implementer that returns a string where an object is expected becomes no-report with the message, not an AttributeError', () => withSandbox(async (sb) => {
  const run = runScript(launchArgs(sb), { impl: { 2: { reply: 'done' } } });
  assert.notEqual(run.result.status, 'error', JSON.stringify(run.result) + run.stderr);
  const applies = procs(run).filter((p) => p.argv.includes('apply') && p.argv.includes('--events')).map((p) => decodeURIComponent(p.argv[p.argv.indexOf('--events') + 1])).join(' ');
  assert.match(applies, /"type":"no-report","step":2[^}]*"text":"agent implementer returned str where an object was expected: 'done'"/);
}));

pyTest('a reviewer that raises counts as lost: three losses ask the person',() => withSandbox(async (sb) => {
  const run = runScript(launchArgs(sb), { review: { raise: true } });
  assert.equal(run.result.status, 'stopped', JSON.stringify(run.result) + run.stderr);
  assert.equal(run.result.stop.kind, 'ask');
  assert.match(run.result.stop.question, /returned nothing 3 times/);
  assert.equal(agents(run, 'task-reviewer').length, 3);
}));

pyTest('a plan whose id breaks the id rule stops with ask that says to rename it, not with plan-changed', () => withSandbox(async (sb) => {
  for (const f of [sb.planFile, path.join(path.dirname(sb.planFile), 'spec.md')]) fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('"id": "FX"', '"id": "Plano B"'));
  const run = runScript(launchArgs(sb));
  assert.equal(run.result.status, 'stopped', JSON.stringify(run.result) + run.stderr);
  assert.equal(run.result.stop.kind, 'ask');
  assert.match(run.result.stop.question, /id-invalid/);
  assert.match(run.result.stop.question, /init --restart/);
  assert.equal(agents(run, 'implementer').length, 0, 'no implementer ran');
}));

// ---- base vermelha, retomada e estado concorrente
pyTest('a red baseline stops with ask before any implementer and unblock resumes the run', () => withSandbox(async (sb) => {
  fs.writeFileSync(sb.check + '.fail', 'red\n');
  const run = runScript(launchArgs(sb));
  assert.equal(run.result.status, 'stopped', JSON.stringify(run.result));
  assert.equal(run.result.stop.kind, 'ask');
  assert.match(run.result.stop.question, /baseline/);
  assert.equal(agents(run, 'implementer').length, 0, 'no implementer ran');
  assert.equal(readState(sb).run.status, 'blocked');
  for (const k of ['runToken', 'authorizeExternal', 'answers', 'agyRequestedBy']) assert.ok(!(k in run.result.resumeArgs), `resumeArgs has no ${k}`);
  assert.ok(run.result.resumeArgs.plan && run.result.resumeArgs.state && run.result.resumeArgs.progress && run.result.resumeArgs.test);
  // the person accepts the red baseline: the same failing test name passes the gates
  const run2 = runScript({ ...run.result.resumeArgs, runToken: `tok-${process.pid}-resume`, agyRequestedBy: 'owner', answers: [{ event: 'unblock' }] });
  assert.equal(run2.result.status, 'done', JSON.stringify(run2.result));
  assert.equal(readState(sb).run.status, 'completed');
}));

pyTest('a missing Git Bash stops with ask and the explicit question, never cmd.exe', () => withSandbox(async (sb) => {
  const run = runScript(launchArgs(sb), { noBash: true });
  assert.equal(run.result.status, 'stopped', JSON.stringify(run.result));
  assert.equal(run.result.stop.kind, 'ask');
  assert.match(run.result.stop.question, /git-bash-not-found/);
  assert.match(run.result.stop.question, /Git Bash/);
  assert.equal(agents(run, 'implementer').length, 0);
  assert.ok(procs(run).every((p) => !/cmd(\.exe)?$/i.test(String(p.argv[0])) && p.shell === false));
}));

pyTest('a state that changes under the run stops with state-divergence', () => withSandbox(async (sb) => {
  const run = runScript(launchArgs(sb), { impl: { 2: { tamper: true } } });
  assert.equal(run.result.status, 'stopped', JSON.stringify(run.result));
  assert.equal(run.result.stop.kind, 'state-divergence');
}));

// ---- passo externo
pyTest('AC4: an external step gets a prelaunch-review on pro and stops with authorize bound to plan:T<n>@<digest>', () => withSandbox(async (sb) => {
  const digest = readState(sb).plan.digest;
  const run = runScript(launchArgs(sb));
  assert.equal(run.result.status, 'stopped', JSON.stringify(run.result));
  assert.equal(run.result.stop.kind, 'authorize');
  assert.deepEqual(run.result.stop.items, [{ item: `plan:T3@${digest}`, step: 3, title: 'Módulo c' }]);
  const pre = agents(run, 'task-reviewer').filter((e) => /Pre-launch review of external step T3/.test(e.prompt));
  assert.equal(pre.length, 1);
  assert.equal(pre[0].model, 'pro');
  assert.equal(implOf(run, 3), undefined, 'the external implementer never ran');
  for (const k of ['authorizeExternal', 'answers', 'runToken']) assert.ok(!(k in run.result.resumeArgs), `resumeArgs has no ${k}`);
  assert.equal(readState(sb).steps[2].authorized, null);
  // another digest never authorizes
  const other = runScript(launchArgs(sb, { authorizeExternal: ['plan:T3@00000000'] }));
  assert.equal(other.result.stop.kind, 'authorize');
  assert.equal(implOf(other, 3), undefined);
  // the item bound to the digest does
  const ok = runScript(launchArgs(sb, { authorizeExternal: [run.result.stop.items[0].item] }));
  assert.equal(ok.result.status, 'done', JSON.stringify(ok.result));
  assert.match(implOf(ok, 3).prompt, /external and the owner authorized it/);
  assert.ok(readState(sb).steps[2].authorized, 'the authorization is recorded');
}, { plan: read(EXTERNAL_PLAN) }));

pyTest('an external implementer that raises: the no-report text keeps the default warning and adds the error', () => withSandbox(async (sb) => {
  const run0 = runScript(launchArgs(sb));
  const auth = run0.result.stop.items[0].item;
  const run = runScript(launchArgs(sb, { authorizeExternal: [auth] }), { impl: { 3: { raise: 'ext-boom' } } });
  assert.notEqual(run.result.status, 'error', JSON.stringify(run.result) + run.stderr);
  const applies = procs(run).filter((p) => p.argv.includes('apply') && p.argv.includes('--events')).map((p) => decodeURIComponent(p.argv[p.argv.indexOf('--events') + 1])).join(' ');
  assert.match(applies, /"type":"no-report","step":3[^}]*"text":"passo externo 3 sem relatório; resultado não conferido: RuntimeError: ext-boom"/);
}, { plan: read(EXTERNAL_PLAN) }));

// ---- argumentos
pyTest('agyRequestedBy: absent or invalid returns error before any agent, process or state change', () => withSandbox(async (sb) => {
  const before = fs.readFileSync(sb.stateFile, 'utf8');
  for (const bad of [undefined, 'yes', 'delegate:', '', 'owner ', 'owner\n', 'owner\r', 'delegate:x\r', 'delegate:a b', 'delegate:a\tb', 'delegate:x\x00', 'delegate:x\x80', 'delegate:x\x9f', 42, null]) {
    const run = runScript({ ...launchArgs(sb), agyRequestedBy: bad });
    assert.equal(run.result.status, 'error', String(bad));
    assert.ok(run.result.error.includes('agy path needs a direct request'), run.result.error);
    assert.equal(run.events.length, 0, `${String(bad)}: nothing runs`);
    assert.equal(fs.readFileSync(sb.stateFile, 'utf8'), before, 'the state did not change');
  }
}));

pyTest('agyRequestedBy: delegate:fable passes the validation and never comes back in resumeArgs', () => withSandbox(async (sb) => {
  fs.writeFileSync(sb.check + '.fail', 'red\n');
  const run = runScript({ ...launchArgs(sb), agyRequestedBy: 'delegate:fable' });
  assert.equal(run.result.status, 'stopped', JSON.stringify(run.result));
  assert.ok(!('agyRequestedBy' in run.result.resumeArgs));
}));

pyTest('args outside the contract return error before any agent', async () => {
  const sb = { planFile: '/p/plan.md', stateFile: '/p/progress.json', check: '/p/check.mjs' };
  for (const k of ['plan', 'state', 'runToken', 'progress']) {
    const run = runScript({ ...launchArgs(sb), [k]: undefined });
    assert.equal(run.result.status, 'error', k);
    assert.ok(run.result.error.includes(k), run.result.error);
    assert.equal(run.events.length, 0, `${k}: nothing runs`);
  }
  // a progress path outside the pattern has no plugin root to derive
  for (const progress of ['/x/y/progress.mjs', 'D:/somewhere/skills/plan-coordinator/scripts/other.mjs']) {
    const run = runScript({ ...launchArgs(sb), progress });
    assert.equal(run.result.status, 'error', progress);
    assert.equal(run.events.filter((e) => e.kind === 'agent').length, 0);
  }
  const bad = runScript({ ...launchArgs(sb), authorizeExternal: ['plan:T3'] });
  assert.equal(bad.result.status, 'error');
  assert.match(bad.result.error, /plan digest/);
  assert.equal(agents(bad).length, 0);
  const answers = runScript({ ...launchArgs(sb), answers: [{ event: 'launch' }] });
  assert.equal(answers.result.status, 'error');
  assert.equal(agents(answers).length, 0);
});

pyTest('main() resets all module globals before early_args_error runs', () => {
  const py = [
    'import ast, asyncio, json',
    `src = open(${JSON.stringify(SCRIPT)}, encoding='utf-8').read().split('try:\\n    result = await main()')[0]`,
    "ns = {'__name__': '__agy_workflow__', 'args': {}, 'phase': lambda *a, **k: None, 'log': lambda *a, **k: None}",
    'async def _agent(*a, **k): return None',
    'async def _parallel(*a, **k): return []',
    "ns['agent'] = _agent; ns['parallel'] = _parallel",
    `code = compile(src, ${JSON.stringify(SCRIPT)}, 'exec', flags=ast.PyCF_ALLOW_TOP_LEVEL_AWAIT)`,
    'eval(code, ns)',
    "ns.update({'PLUGIN': '/stale', 'A': {'stale': True}, 'PROGRESS': '/stale', 'STATE_FILE': '/stale', 'RUN_TAG': 'stale', 'SEQ': 9, 'S': {'x': 1}, 'DISK': {'y': 2}, 'NOW': 'now', 'ROOT': '/stale', 'SWEPT': True, 'MAP': [1], 'SCHEMAS': {'k': 1}, 'BODIES': {'k': 'v'}, 'AUTH_ITEMS': ['x']})",
    "ns['QUEUED'].append({'e': 1}); ns['AGAIN'].add(1); ns['CARRY'][1] = 'x'; ns['REPORTS'][1] = {}; ns['LOST'][1] = 2",
    "res = asyncio.run(ns['main']())",
    "out = {'res': res, 'PLUGIN': ns['PLUGIN'], 'A': ns['A'], 'PROGRESS': ns['PROGRESS'], 'STATE_FILE': ns['STATE_FILE'], 'RUN_TAG': ns['RUN_TAG'], 'SEQ': ns['SEQ'], 'S': ns['S'], 'DISK': ns['DISK'], 'NOW': ns['NOW'], 'ROOT': ns['ROOT'], 'QUEUED': ns['QUEUED'], 'SWEPT': ns['SWEPT'], 'AGAIN': sorted(ns['AGAIN']), 'CARRY': ns['CARRY'], 'REPORTS': ns['REPORTS'], 'LOST': ns['LOST'], 'MAP': ns['MAP'], 'SCHEMAS': ns['SCHEMAS'], 'BODIES': ns['BODIES'], 'AUTH_ITEMS': ns['AUTH_ITEMS']}",
    'print(json.dumps(out))',
  ].join('\n');
  const r = spawnSync(PY.cmd, [...PY.pre, '-I', '-X', 'utf8', '-c', py], { encoding: 'utf8', timeout: 20000 });
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout.trim());
  assert.equal(out.res.status, 'error');
  assert.ok(out.res.error.includes('agy path needs a direct request'), out.res.error);
  for (const k of ['PLUGIN', 'PROGRESS', 'STATE_FILE', 'RUN_TAG', 'S', 'DISK', 'NOW', 'ROOT', 'MAP']) assert.equal(out[k], null, k);
  assert.equal(out.SEQ, 0);
  assert.equal(out.SWEPT, false);
  assert.deepEqual(out.A, {});
  for (const k of ['QUEUED', 'AGAIN', 'AUTH_ITEMS']) assert.deepEqual(out[k], [], k);
  for (const k of ['CARRY', 'REPORTS', 'LOST', 'SCHEMAS', 'BODIES']) assert.deepEqual(out[k], {}, k);
});
