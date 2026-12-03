// coordinator-agy.py: o gemeo Python do coordinator.js para o host Antigravity. Os testes compilam o script como o runtime
// run_workflow faz (PyCF_ALLOW_TOP_LEVEL_AWAIT + asyncio.run) com agent/parallel/phase/log simulados, sobre git real e
// progress.mjs real. O script le o global `args` e imprime o JSON final em stdout. Sem Python >= 3.8 as suites pulam com motivo.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { fnv1a } from '../../../../lib/plan-digest.mjs';

// HERE e a pasta workflow (este modulo mora em workflow/fixtures).
export const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PLUGIN = path.resolve(HERE, '..', '..', '..');
export const SCRIPT = path.join(HERE, 'coordinator-agy.py');
export const PROGRESS = path.join(PLUGIN, 'skills', 'plan-coordinator', 'scripts', 'progress.mjs').replace(/\\/g, '/');
export const FIXTURE_PLAN = path.join(HERE, 'fixtures', 'two-waves', 'plan.md');
export const EXTERNAL_PLAN = path.join(HERE, 'fixtures', 'external-step', 'plan.md');
export const SKIP_REASON = 'python >= 3.8 not found';

export const lf = (s) => s.replace(/\r\n/g, '\n');
export const read = (p) => lf(fs.readFileSync(p, 'utf8'));

// ---- deteccao de Python: python3, python, py -3; o atalho da Microsoft Store nao imprime versao.
export function detectPython() {
  const options = [['python3', []], ['python', []], ['py', ['-3']], ['py', []]];
  for (const [cmd, pre] of options) {
    const r = spawnSync(cmd, [...pre, '-c', 'import sys; print(sys.version_info[:2])'], { encoding: 'utf8', timeout: 20000 });
    if (r.status !== 0 || typeof r.stdout !== 'string') continue;
    const m = /\((\d+),\s*(\d+)\)/.exec(r.stdout);
    if (m && (Number(m[1]) > 3 || (Number(m[1]) === 3 && Number(m[2]) >= 8))) return { cmd, pre };
  }
  return null;
}
export const PY = detectPython();
export const pyTest = (name, fn) => (PY ? test(name, { timeout: 280000 }, fn) : test(name, { skip: SKIP_REASON }, fn));

// ---- o runtime simulado (Python). stdin: { script, args, scenario, out }.
// agent(prompt, schema, role=, type_name=, model=) grava a chamada; subprocess.run grava cada processo (argv, shell) na mesma
// sequencia. scenario: impl {n: resposta | {tamper}}, review {mutate: 'file'|'commit', defectsOnce}, noBash,
// capture: true | 'tamper' | 'foreign' | 'nbsp' (o implementador roda a linha CAPTURE: do proprio prompt com o capture.mjs real),
// prune: 'exit' | 'raise' (o capture.mjs prune sai com 1 ou o subprocess.run dele levanta).
// Cada chamada de agente grava files: [{ path, size, text }] de cada arquivo de pt-evidence/review citado no prompt, medido na
// hora (size -1: nao existe; text: o conteudo, so dos .diff).
export const HARNESS = String.raw`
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
export const SPEC = `# Spec FX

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
export const CHECK = `import { existsSync } from 'node:fs';
if (existsSync(process.argv[1] + '.fail')) { console.log('not ok 1 - new failure'); process.exit(1); }
console.log('ok 1 - fine');
`;

// O plano do roteamento: T1 = vetor 17 (haiku com dependentes e verificabilidade 1: executor flash_lite, portao), T2 sonnet/medium
// (flash), T3 = vetor 5 (total 6, ambiguidade 2: sonnet/high sem portao, pro), T4 haiku/low sem portao e sem dependentes.
export function routingPlan() {
  const text = read(FIXTURE_PLAN);
  const m = /```json data\n([\s\S]*?)\n```/.exec(text);
  const data = JSON.parse(m[1]);
  data.tasks[0].score = { ambiguity: 0, reasoning: 0, blast: 0, verifiability: 1 };
  data.tasks[1].score = { ambiguity: 1, reasoning: 1, blast: 0, verifiability: 0 };
  data.tasks[2].score = { ambiguity: 2, reasoning: 1, blast: 1, verifiability: 1 };
  return text.replace(m[1], JSON.stringify(data, null, 2));
}

export const shq = (s) => "'" + String(s).replace(/'/g, "'\\''") + "'";
export function sh(cwd, cmd, a) {
  const r = spawnSync(cmd, a, { cwd, encoding: 'utf8' });
  assert.equal(r.status, 0, `${cmd} ${a.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
}
export const GIT = ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false'];

// seed: arquivos ja commitados no init; um passo que os reescreve tem um diff contra HEAD que nao e vazio.
export function sandbox({ plan = routingPlan(), commits = 'per-step', seed = [] } = {}) {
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
    done: () => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }),
  };
}
export const withSandbox = async (fn, opts) => {
  const sb = sandbox(opts);
  try {
    await fn(sb);
  } finally {
    sb.done();
  }
};
export const readState = (sb) => JSON.parse(fs.readFileSync(sb.stateFile, 'utf8'));
let tokenSeq = 0;
export const launchArgs = (sb, over = {}) => ({
  plan: sb.planFile.replace(/\\/g, '/'),
  state: sb.stateFile.replace(/\\/g, '/'),
  progress: PROGRESS,
  runToken: `tok-${process.pid}-${++tokenSeq}`,
  agyRequestedBy: 'owner',
  test: `node ${shq(sb.check)}`,
  ...over,
});

// Roda o coordinator-agy.py com o runtime simulado. Devolve { result, events, status, stderr }.
export function runScript(args, scenario = {}) {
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
  fs.rmSync(path.dirname(out), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  // Every agent() of the agy path runs without subagents: each recorded prompt carries the rule.
  for (const e of events) if (e.kind === 'agent') assert.ok(String(e.prompt).includes('Do not spawn subagents'), `prompt of ${e.role} lacks "Do not spawn subagents": ${String(e.prompt).slice(0, 200)}`);
  return { result, events, status: r.status, stderr: r.stderr };
}
export const agents = (run, role) => run.events.filter((e) => e.kind === 'agent' && (!role || e.role === role));
export const procs = (run) => run.events.filter((e) => e.kind === 'proc');
export const implOf = (run, n) => agents(run, 'implementer').find((e) => e.step === n);

// O prompt do estagio: a partir do ultimo "Mode: " (o corpo do agente fica de fora).
export const stageOf = (e) => e.prompt.slice(e.prompt.lastIndexOf('\nMode: '));
export const STEP_ID = `FX_${fnv1a('FX|docs/plans/fx/plan.md')}`;
