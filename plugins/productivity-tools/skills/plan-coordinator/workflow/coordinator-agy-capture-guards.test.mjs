// coordinator-agy.py: linha CAPTURE e checks, guarda read-only, falhas de agent(), base vermelha, passo externo e argumentos.
// Runtime simulado e helpers: fixtures/coordinator-agy-harness.mjs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { canon, fnv1a } from '../../../lib/plan-digest.mjs';
import { PLUGIN, SCRIPT, EXTERNAL_PLAN, read, PY, pyTest, sh, withSandbox, readState, launchArgs, runScript, agents, procs, implOf, stageOf, STEP_ID } from './fixtures/coordinator-agy-harness.mjs';

// ---- linha CAPTURE e checks conferidos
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
