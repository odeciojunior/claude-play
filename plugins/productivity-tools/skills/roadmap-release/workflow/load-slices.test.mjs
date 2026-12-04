import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, cpSync, rmSync, readdirSync, appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { canon, sliceEnvelopes, joinSlices, utf8Length, MAX_COPY_BYTES, planDigest } from '../../../lib/plan-digest.mjs';
import { route } from '../../../lib/routing.mjs';
import { gitBash } from '../../../scripts/git-bash.mjs';
import { loadPure } from './load-pure.mjs';
import { makeWorkflow } from './fixtures/workflow-stub.mjs';

// E41 B2 T4: the spec load and the plan load of roadmap-release.js run each command by capture.mjs run and read an output that does not fit the copy
// limit back by capture.mjs slice. The fake runner below executes the real capture.mjs on real files of a temporary repository (the spec-tool and
// plan-tool of the temporary plugin root answer load with a prepared emit and the git measures of --worktree) and cuts every answer above the copy limit the way a model's copy would be cut.

const HERE = dirname(fileURLToPath(import.meta.url));
const PLUGIN = join(HERE, '..', '..', '..');
const SRC = readFileSync(join(HERE, 'roadmap-release.js'), 'utf8').replace('export const meta', 'const meta');
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const parent = new AsyncFunction('args', 'agent', 'parallel', 'phase', 'log', 'budget', 'workflow', SRC);
const runWorkflow = (args, agent, parallel, phase, log, budget) => parent(args, agent, parallel, phase, log, budget, makeWorkflow({ agent, parallel, phase, log, budget }));
const fwd = (p) => String(p).replace(/\\/g, '/');
const BASH = gitBash();
const NEEDS_BASH = { skip: BASH ? false : 'Git Bash não encontrado; instale o Git ou defina PT_BASH' };
const git = (cwd, ...a) => { const r = spawnSync('git', ['-C', cwd, ...a], { encoding: 'utf8' }); if (r.status !== 0) throw new Error(`git ${a.join(' ')}: ${r.stderr}`); return r.stdout.trim(); };

const META = { repo: '/r', today: '2026-11-09', roadmapDir: 'docs/plans/roadmap-x/', strategy: 'docs/plans/roadmap-x/s.md', checker: 'docs/plans/roadmap-x/check.mjs', integrationBranch: 'main', target: 'integracao/x', checkerExists: true, roadmapSlug: 'x', deliverableStatuses: ['a', 'b', 'c', 'd', 'e'], integratedStatuses: ['integrada', 'publicada', 'medida'], language: '', pendingDecisions: [] };
const CARD = { id: 'E1', deps: [], reqs: ['R1'], status: 'pronta', onTarget: false, mergeFound: false, critical: false, acceptance: [{ id: 'AC1', text: 'works' }] };
const FILLER = 'a coleção é lida por fatias, cada cópia cabe no limite da cópia do agente ';

// A spec/1 emit of 19 KB or more (the edge cases are free text) and a plan/1 emit of the same size (long titles, many files).
// small: an emit short enough for the whole load to come back in one capture line.
const specEmit = (small) => JSON.stringify({ tool: 'spec-tool', schema: 'spec/1', path: 'x', data: { id: 'E1', title: 't', mode: 'unattended', acceptance: [{ id: 'AC1', text: 'works', verify: null, textWithoutTag: 'works' }], rulings: [], needsPerson: [], externalEffects: [], edgeCases: Array.from({ length: small ? 0 : 60 }, (_, i) => `caso ${i}: ${FILLER.repeat(5)}`) } }, null, 2);
function planEmit(small) {
  const score = { ambiguity: 1, reasoning: 1, blast: 1, verifiability: 0 };
  const plan = { schema: 'plan/1', id: 'E1', roadmap: 'docs/plans/roadmap-x/', tasks: [], evidence: [{ ac: 'AC1', kind: 'test', command: 'npm test -- a', testRef: null, blq: null, external: false, externalDedupe: null }] };
  plan.tasks = Array.from({ length: small ? 1 : 30 }, (_, i) => {
    const t = { n: i + 1, title: `tarefa ${i + 1}: ${FILLER.repeat(3)}`, files: { create: [], modify: [`src/${'dir/'.repeat(6)}arquivo-${i + 1}.js`], test: [`src/${'dir/'.repeat(6)}arquivo-${i + 1}.test.js`] }, locks: [], external: false, externalDedupe: null, noCommit: false, deps: [], score };
    return { ...t, route: route(t, { hasDependents: false }) };
  });
  const source = { path: 'plan.md', textDigest: 'abcd1234' };
  return JSON.stringify({ tool: 'plan-tool', schema: 'plan/1', path: 'plan.md', source, plan, digest: planDigest({ plan, source }) }, null, 2);
}

const FAKE_TOOL = (name) => `import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const dir = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
if (argv[0] !== 'load' || !argv.includes('--worktree')) process.exit(2);
const wt = argv[argv.indexOf('--worktree') + 1];
const rel = path.relative(wt, argv[1]).split(path.sep).join('/');
const git = (...a) => spawnSync('git', ['-C', wt, ...a], { encoding: 'utf8' });
const line = (r) => (r.status === 0 ? r.stdout.trim() : '');
const st = git('status', '--porcelain');
const emit = JSON.parse(fs.readFileSync(path.join(dir, '${name}-emit.json'), 'utf8'));
const check = { tool: '${name}', summary: { exitCode: 0 }, errors: [] };
process.stdout.write(JSON.stringify({ tool: '${name}', command: 'load', path: argv[1], check: { exit: 0, out: check }, emit: { exit: 0, out: emit, errors: [] }, blob: line(git('rev-parse', 'HEAD:' + rel)), head: line(git('rev-parse', 'HEAD')), porcelain: { exit: st.status, bytes: Buffer.byteLength(st.stdout) } }) + '\\n');
`;

// One temporary plugin root (real capture.mjs, fake spec-tool and plan-tool) and one repository in <wtRoot>/E1.
function world(small) {
  const root = fwd(mkdtempSync(join(tmpdir(), 'load-slices-')));
  const plugin = `${root}/plugin`;
  mkdirSync(`${plugin}/scripts`, { recursive: true });
  mkdirSync(`${plugin}/lib`, { recursive: true });
  for (const f of ['capture.mjs', 'test-extract.mjs']) cpSync(join(PLUGIN, 'scripts', f), `${plugin}/scripts/${f}`);
  cpSync(join(PLUGIN, 'lib', 'plan-digest.mjs'), `${plugin}/lib/plan-digest.mjs`);
  for (const name of ['spec-tool', 'plan-tool']) writeFileSync(`${plugin}/scripts/${name}.mjs`, FAKE_TOOL(name));
  writeFileSync(`${plugin}/scripts/spec-tool-emit.json`, specEmit(small));
  writeFileSync(`${plugin}/scripts/plan-tool-emit.json`, planEmit(small));
  const repo = (name) => {
    const dir = `${root}/${name}`;
    mkdirSync(dir, { recursive: true });
    git(dir, 'init', '-q');
    git(dir, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--allow-empty', '-m', 'init');
    return dir;
  };
  mkdirSync(`${root}/wt`);
  const wt = repo('wt/E1');
  return { root, plugin, wt, other: repo('other'), clean: () => rmSync(root, { recursive: true, force: true }) };
}

const HEAD = (nonce) => ({ tool: 'release-discovery', command: 'discover', nonce });
const SPEC_EMIT_BYTES = utf8Length(specEmit());
const PLAN_EMIT_BYTES = utf8Length(planEmit());

// hook(info) may return an answer instead of the real one: info = { label, cmd, kind: 'run' | 'slice', n (calls of that label family so far), answer }.
async function drive({ hook, config = {}, small = false } = {}) {
  const w = world(small);
  const calls = [];
  let planBlob = '', specRel = '';
  const at = {}; // what git says of the repository when each commit agent runs, right after the load
  const answers = [];
  const bash = (cmd) => { const r = spawnSync(BASH, ['-c', cmd], { encoding: 'utf8' }); return { exit: r.status ?? 1, stdout: r.stdout }; };
  const seen = {};
  const agent = async (prompt, o) => {
    const l = o.label;
    calls.push({ label: l, prompt, opts: o });
    const E = 'E1';
    if (/^discovery/.test(l)) {
      const nm = /--nonce (?:'((?:[^']|'\\'')*)'|([^\s']+))/.exec(prompt); // E46: shq writes the value quoted or bare
      const nonce = nm[1] ?? nm[2];
      const k = Number(/--slice (\d+)/.exec(prompt)[1]);
      const envs = sliceEnvelopes(HEAD(nonce), JSON.stringify(canon({ ...META, cards: [CARD] })));
      return { exit: 0, stdout: JSON.stringify(envs[k]) };
    }
    const cm = /^(node ".*capture\.mjs" (run|slice) .*)$/m.exec(prompt);
    if (cm && /^E1:(spec|plan)-load/.test(l)) {
      const cmd = cm[1];
      const fam = `${cm[2]}:${l.replace(/-retry\d$/, '')}`;
      const n = (seen[fam] = (seen[fam] || 0) + 1);
      const real = bash(cmd);
      let ans = { exit: real.exit, stdout: real.stdout };
      const info = { label: l, cmd, kind: cm[2], n, answer: ans, world: w };
      const v = hook ? hook(info) : undefined;
      if (v !== undefined) ans = v;
      answers.push({ label: l, bytes: utf8Length(String(ans.stdout || '')), cmd, stdout: String(ans.stdout || '') });
      if (utf8Length(String(ans.stdout || '')) > MAX_COPY_BYTES) ans = { stdout: String(ans.stdout).slice(0, MAX_COPY_BYTES) };
      return ans;
    }
    if (l === 'preflight') return { ok: true, integrationWorktree: `${w.root}/wt/_integracao`, targetHead: 'abc1234'.padEnd(40, '0'), clean: true, envFacts: 'x' };
    if (l === 'discovery-donot') return { donotHolds: [] };
    if (l === `${E}:setup`) return { ok: true, worktree: w.wt, baseCommit: 'b1', head: git(w.wt, 'rev-parse', 'HEAD'), clean: true, taskCommits: 0, committedTasks: [], nativeSpec: false, nativePlan: false };
    if (l === `${E}:spec`) {
      const abs = /^output: (.*)$/m.exec(prompt)[1];
      specRel = /(docs\/[^ ]*spec\.md)$/.exec(abs)[1];
      mkdirSync(dirname(abs), { recursive: true });
      writeFileSync(abs, '# spec\n');
      git(w.wt, 'add', '-A');
      git(w.wt, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'spec');
      return 'spec written';
    }
    if (l === `${E}:plan`) {
      const abs = /^output: (.*)$/m.exec(prompt)[1];
      mkdirSync(dirname(abs), { recursive: true });
      writeFileSync(abs, '# plan\n');
      git(w.wt, 'add', '-A');
      git(w.wt, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'plan');
      planBlob = git(w.wt, 'rev-parse', `HEAD:${/(docs\/[^ ]*plan\.md)$/.exec(abs)[1]}`);
      return 'plan written';
    }
    const head = () => git(w.wt, 'rev-parse', 'HEAD');
    if (/:spec-commit$/.test(l)) { at.spec = { head: head(), blob: git(w.wt, 'rev-parse', `HEAD:${specRel}`) }; return { ok: true, head: head(), commit: head() }; }
    if (/:plan-commit$/.test(l)) { at.plan = { head: head(), blob: planBlob }; return { ok: true, head: head(), commit: head(), blob: planBlob }; }
    if (/plan-review/.test(l)) return { issues: [], headSha: head(), clean: true, commitsInRange: 2, measuredPlanBlob: planBlob };
    if (/spec-review/.test(l)) return { issues: [], headSha: head(), clean: true, commitsInRange: 2 };
    return null;
  };
  const parallel = (ts) => Promise.all(ts.map((t) => t().catch(() => null)));
  try {
    const r = await runWorkflow({ config: { gates: [{ name: 'lint', cmd: 'npm run lint', kind: 'exit' }], locks: [], projectContext: '', install: '', generated: true, ...config }, deliverables: ['E1'], mode: 'plan-only', targetBranch: 'integracao/x', today: '2026-11-09', runToken: 'pf-test', wtRoot: `${w.root}/wt`, trackerCli: `${w.plugin}/skills/roadmap-tracker/scripts/roadmap.mjs` },
      agent, parallel, () => {}, () => {}, { total: null });
    return { r, calls, labels: calls.map((c) => c.label), answers, world: w, planBlob, at };
  } finally {
    w.clean();
  }
}

const loadLabels = (labels) => labels.filter((l) => /^E1:(spec|plan)-load/.test(l));
const sliceCount = (labels, load) => labels.filter((l) => new RegExp(`^E1:${load}1-slice\\d+$`).test(l)).length;
// The text a load gave back: the whole tail of its capture line, or its slices joined.
const loadText = (x, load) => {
  const line = JSON.parse(x.answers.find((a) => a.label === load).stdout);
  if (!line.tailCut) return line.tail;
  const j = joinSlices(x.answers.filter((a) => new RegExp(`^${load}-slice\\d+$`).test(a.label)).map((a) => JSON.parse(a.stdout)).sort((a, b) => a.slice - b.slice));
  assert.ok(j.ok, j.why);
  return j.text;
};

test('a spec emit and a plan emit of 19 KB or more are put back by slices and the stages go on (checkSpecLoad and checkPlanLoad accept them)', NEEDS_BASH, async () => {
  assert.ok(SPEC_EMIT_BYTES >= 19 * 1024, `spec emit ${SPEC_EMIT_BYTES}`);
  assert.ok(PLAN_EMIT_BYTES >= 19 * 1024, `plan emit ${PLAN_EMIT_BYTES}`);
  const x = await drive();
  assert.ok(x.labels.includes('E1:spec-commit'), `the spec load was accepted: ${x.labels.join(' ')} ${JSON.stringify(x.r)}`);
  assert.ok(x.labels.includes('E1:plan-commit'), `the plan load was accepted: ${x.labels.join(' ')}`);
  assert.ok(!x.labels.includes('E1:spec-load2') && !x.labels.includes('E1:plan-load2'), 'no load was repeated');
  assert.ok(sliceCount(x.labels, 'spec-load') >= 6, `spec slices: ${sliceCount(x.labels, 'spec-load')}`);
  assert.ok(sliceCount(x.labels, 'plan-load') >= 6, `plan slices: ${sliceCount(x.labels, 'plan-load')}`);
  assert.ok(x.answers.length > 0 && x.answers.every((a) => a.bytes <= MAX_COPY_BYTES), `largest answer ${Math.max(...x.answers.map((a) => a.bytes))}`);
  const first = x.calls.find((c) => c.label === 'E1:spec-load1');
  assert.equal(first.opts.agentType, 'productivity-tools:script-runner');
  assert.match(first.prompt, /capture\.mjs" run --nonce \S+ --task E1-load --cwd \S+ -- /);
});

test('E125: os rótulos da carga única são spec-load<k> e plan-load<k>, com as fatias -slice<j>', NEEDS_BASH, async () => {
  const x = await drive();
  const L = loadLabels(x.labels);
  assert.deepEqual(L.filter((l) => !/-slice\d+$/.test(l)), ['E1:spec-load1', 'E1:plan-load1']);
  assert.ok(L.includes('E1:spec-load1-slice0') && L.includes('E1:spec-load1-slice1'));
  assert.deepEqual(x.labels.filter((l) => /-(emit|blob|head|porcelain)$/.test(l)), []);
});

test('E125 C1: uma saída de load fatiada dá os mesmos blob, head e clean que uma inteira, e uma fatia com sha256 que não confere faz a tentativa falhar', NEEDS_BASH, async () => {
  for (const sliced of [false, true]) {
    const x = await drive({ small: !sliced });
    assert.ok(x.labels.includes('E1:spec-commit') && x.labels.includes('E1:plan-commit'), `both loads were accepted: ${x.labels.join(' ')} ${JSON.stringify(x.r)}`);
    assert.ok(!x.labels.includes('E1:spec-load2') && !x.labels.includes('E1:plan-load2'), 'no load was repeated');
    assert.equal(x.labels.some((l) => /^E1:spec-load1-slice\d+$/.test(l)), sliced);
    const t = JSON.parse(loadText(x, 'E1:spec-load1'));
    assert.match(t.blob, /^[0-9a-f]{40}$/);
    assert.equal(t.blob, x.at.spec.blob);
    assert.equal(t.head, x.at.spec.head);
    assert.deepEqual(t.porcelain, { exit: 0, bytes: 0 });
    assert.equal(JSON.parse(loadText(x, 'E1:plan-load1')).head, x.at.plan.head);
  }
  // Every slice of the first attempt is a well signed read of a text with one slice changed: only the sha256 of the capture line can refuse it.
  const forged = [];
  const y = await drive({ hook: ({ label, kind, cmd, answer }) => {
    if (kind !== 'slice' || !/^E1:spec-load1-slice\d+$/.test(label)) return undefined;
    const env = JSON.parse(answer.stdout);
    const m = /--path (?:'([^']*)'|(\S+))/.exec(cmd);
    const text = readFileSync(m[1] ?? m[2], 'utf8');
    const other = sliceEnvelopes({ tool: env.tool, command: env.command, nonce: env.nonce }, text.replace('caso 0:', 'caso X:'))[env.slice];
    forged.push([env.text !== other.text, env.total.sha256 !== other.total.sha256]);
    return { exit: 0, stdout: JSON.stringify(other) };
  } });
  assert.equal(forged.filter(([changed]) => changed).length, 1, 'the text of one slice was changed');
  assert.ok(forged.every(([, sha]) => sha));
  assert.ok(!y.labels.some((l) => /-redo/.test(l)), 'the slices agree among themselves');
  assert.ok(y.labels.includes('E1:spec-load2'), y.labels.join(' '));
  assert.ok(y.labels.indexOf('E1:spec-load2') < y.labels.indexOf('E1:spec-commit'), y.labels.join(' '));
});

test('the slice command passes only the first 12 hex of the sha256 (short argv), not the 64', NEEDS_BASH, async () => {
  const x = await drive();
  const shas = x.calls.filter((c) => /capture\.mjs" slice/.test(c.prompt)).map((c) => /--sha (\S+)/.exec(c.prompt)[1]);
  assert.ok(shas.length > 0);
  for (const s of shas) assert.match(s, /^[0-9a-f]{12}$/, s);
});

test('capture.mjs run and capture.mjs slice get the same --cwd, the worktree of the deliverable', NEEDS_BASH, async () => {
  const x = await drive();
  const cwds = x.calls.filter((c) => /^E1:(spec|plan)-load/.test(c.label)).map((c) => /capture\.mjs" (run|slice) .* --cwd (\S+)/.exec(c.prompt)).map((m) => `${m[1]}:${m[2]}`);
  assert.ok(cwds.some((c) => c.startsWith('slice:')) && cwds.some((c) => c.startsWith('run:')));
  assert.equal(new Set(cwds.map((c) => c.split(':').slice(1).join(':'))).size, 1, [...new Set(cwds)].join(' '));
  assert.match(cwds[0], /\/wt\/E1'?$/);
});

test('a slice of another repository is not found: the slice is refused and the load fails after its five attempts', NEEDS_BASH, async () => {
  const { shq } = loadPure();
  const swaps = []; // checked after the run: an assertion inside the hook can be swallowed by the workflow
  const x = await drive({ hook: ({ cmd, kind, world }) => {
    if (kind !== 'slice') return undefined;
    const other = cmd.replace(/--cwd (?:'(?:[^']|'\\'')*'|[^\s']+)/, () => `--cwd ${shq(world.other)}`);
    swaps.push([cmd, other]);
    const r = spawnSync(BASH, ['-c', other], { encoding: 'utf8' });
    return { exit: r.status ?? 1, stdout: r.stdout };
  } });
  assert.ok(swaps.length >= 1, 'the --cwd of a slice command was swapped');
  for (const [before, after] of swaps) assert.notEqual(after, before);
  assert.match(x.r.results[0].error, /spec load/);
  assert.ok(!x.labels.includes('E1:spec-commit'));
  assert.deepEqual(loadLabels(x.labels).filter((l) => /^E1:spec-load\d$/.test(l)), [1, 2, 3, 4, 5].map((k) => `E1:spec-load${k}`));
  assert.ok(x.calls.filter((c) => /capture\.mjs" slice/.test(c.prompt)).length >= 5);
});

test('a state that changes between two calls of a read (the sha of the file moves) is refused: the load starts again from load3, never mixing slices', NEEDS_BASH, async () => {
  const x = await drive({ hook: ({ label, kind, n, world, cmd }) => {
    if (kind === 'slice' && label === 'E1:spec-load1-slice2' && n === 1) {
      const dir = `${git(world.wt, 'rev-parse', '--absolute-git-dir')}/pt-evidence/E1-load`;
      const f = readdirSync(dir).filter((x) => /-stdout\.txt$/.test(x)).sort()[0];
      appendFileSync(`${dir}/${f}`, ' ');
    }
    return undefined;
  } });
  assert.ok(x.labels.includes('E1:spec-load2'), x.labels.join(' '));
  assert.ok(!x.labels.includes('E1:spec-load3'));
  assert.ok(x.labels.includes('E1:plan-commit'), 'the second attempt was accepted and the plan stage ran');
});

test('a slice that came back summarized in the first copy is repeated alone, the other slices are not read again', NEEDS_BASH, async () => {
  const x = await drive({ hook: ({ label, kind, n, answer }) => (kind === 'slice' && label === 'E1:spec-load1-slice2' && n === 1 ? { exit: 0, stdout: answer.stdout.replace(/"text": ?"[^]{20}[^]*?"/, '"text":"[...]"') } : undefined) });
  assert.deepEqual(x.labels.filter((l) => /^E1:spec-load1-slice\d+-retry\d$/.test(l)), ['E1:spec-load1-slice2-retry2']);
  assert.ok(!x.labels.includes('E1:spec-load2'));
  assert.equal(x.labels.filter((l) => l === 'E1:spec-load1-slice1').length, 1);
  assert.ok(x.labels.includes('E1:plan-commit'));
});
