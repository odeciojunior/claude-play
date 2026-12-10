import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readdirSync, copyFileSync, renameSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, isAbsolute, sep } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  validateReleaseConfig, deriveConfig, classifyGate,
  requiredRules, requiredCommands, missingRules, parseGatesTable, runPreflight, readRoadmapStructure,
  WORKFLOW_SCRIPTS, scriptRule, openCardCommands, trackerCliPath,
  RELEASE_WORKFLOW, releaseWorkflowRule, workflowRuleCovered, discoverRoadmap,
  MAX_WORKFLOW_LAUNCH_BYTES, workflowFilePath,
  probeEnvironment, environmentFindings, listAuthorizations, compactCard,
  includeGitInstructionsOf,
} from './preflight.mjs';
import { loadPure, loadReleasePure } from '../workflow/load-pure.mjs';
import { readBlocks, parseTable, parseRoadmap, loadRoadmap } from '../../roadmap-tracker/scripts/check-roadmap.mjs';
import { readFileSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseRoadmapTexts } from '../../../lib/roadmap-format.mjs';
import { canon, fnv1a, checkSlice, joinSlices, SLICE_BYTES, utf8Length } from '../../../lib/plan-digest.mjs';

const good = () => ({
  projectContext: 'ctx',
  install: 'npm ci',
  gates: [{ name: 'lint', cmd: 'npm run lint', kind: 'exit' }, { name: 'unit', cmd: 'npm test', kind: 'tests', needsLock: 'db' }],
  locks: ['db'],
});

// E112: fake executor of the environment probes, so no test depends on the tools installed on this machine. Healthy by default;
// each key of `over` (flock, jq, fileMode, spawn) replaces the answer of that probe, as an object or a function of the call count.
const answer = (stdout, extra = {}) => ({ status: 0, stdout, error: null, ms: 5, ...extra });
function fakeProbe(over = {}) {
  const calls = [];
  const healthy = { flock: answer('flock from util-linux 2.39\n'), jq: answer('x\n'), fileMode: answer('false\n'), spawn: answer('git version 2.43.0\n') };
  const run = (cmd, args, opts) => {
    const key = cmd !== 'git' ? cmd : args[0] === 'config' ? 'fileMode' : 'spawn';
    const nth = calls.filter((c) => c.key === key).length;
    calls.push({ key, cmd, args, opts });
    const hit = over[key] ?? healthy[key];
    return typeof hit === 'function' ? hit(nth) : hit;
  };
  run.calls = calls;
  return run;
}

test('validateReleaseConfig accepts a valid config', () => {
  assert.deepEqual(validateReleaseConfig(good()), []);
});

test('validateReleaseConfig rejects invalid kind, empty gates, undeclared lock', () => {
  const a = good(); a.gates[0].kind = 'weird';
  assert.ok(validateReleaseConfig(a).some((e) => /kind/.test(e)));
  const b = good(); b.gates = [];
  assert.ok(validateReleaseConfig(b).some((e) => /gates/.test(e)));
  const c = good(); c.locks = [];
  assert.ok(validateReleaseConfig(c).some((e) => /lock/.test(e) && /db/.test(e)));
  assert.ok(validateReleaseConfig(null).length > 0);
});

test('E24: validateReleaseConfig accepts a missing finalReview and the two booleans, refuses other shapes and keys', () => {
  const ok = [
    good(),
    { ...good(), finalReview: {} },
    { ...good(), finalReview: { adversarial: true } },
    { ...good(), finalReview: { singleWave: false } },
    { ...good(), finalReview: { adversarial: true, singleWave: false } },
  ];
  for (const c of ok) assert.deepEqual(validateReleaseConfig(c), [], JSON.stringify(c.finalReview));
  const bad = [
    [{ ...good(), finalReview: 'x' }, /finalReview/],
    [{ ...good(), finalReview: [] }, /finalReview/],
    [{ ...good(), finalReview: { adversarial: 'sim' } }, /finalReview\.adversarial/],
    [{ ...good(), finalReview: { single: true } }, /finalReview\.single/],
  ];
  for (const [c, re] of bad) assert.ok(validateReleaseConfig(c).some((e) => re.test(e)), JSON.stringify(c.finalReview));
});

test('validateReleaseConfig checks optional fields and duplicate gate names', () => {
  const a = good(); a.gates.push({ name: 'lint', cmd: 'x', kind: 'exit' });
  assert.ok(validateReleaseConfig(a).some((e) => /duplicate/.test(e)));
  const b = good(); b.gates[0].cmd = '';
  assert.ok(validateReleaseConfig(b).some((e) => /cmd/.test(e)));
});

test('parseGatesTable reads the roadmap:gates block', () => {
  const md = ['x', '<!-- roadmap:gates -->', '| ID | Command | Environment | When | Baseline |', '|---|---|---|---|---|',
    '| G1 | `npm run lint` | local | every task | green |', '| G2 | `npm test` | local | merge | 68 passing |', '<!-- /roadmap:gates -->'].join('\n');
  const rows = parseGatesTable(md);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].ID, 'G1');
  assert.equal(rows[1].Command, '`npm test`');
});

const HEAD = ['| ID | Comando | Ambiente | Quando | Linha de base |', '|:--|---|---|---|---|'];
const gatesMd = (rows, open = '<!-- roadmap:gates -->') => [open, ...HEAD, ...rows, '<!-- /roadmap:gates -->'].join('\n');
const ROW1 = '| G1 | `npm test \\| tee out.txt` | local | cada tarefa | verde |';

test('item 3: columns are read by position, whatever the header words say', () => {
  const rows = parseGatesTable(gatesMd([ROW1]));
  assert.equal(rows[0].ID, 'G1');
  assert.equal(rows[0].When, 'cada tarefa');
  assert.equal(deriveConfig({ gatesBlockRows: rows }).gates[0].cmd, 'npm test | tee out.txt');
});

test('item 3: an anchor with attributes opens the block', () => {
  const rows = parseGatesTable(gatesMd([ROW1], '<!-- roadmap:gates v=2 -->'));
  assert.equal(rows.length, 1);
  assert.equal(rows[0].ID, 'G1');
  assert.equal(rows[0].When, 'cada tarefa');
});

test('item 3: a gates block inside a code fence before the real one is ignored', () => {
  const fenced = ['```md', gatesMd(['| G9 | `echo no` | local | x | y |']), '```'].join('\n');
  const rows = parseGatesTable(`${fenced}\n\n${gatesMd([ROW1])}`);
  assert.deepEqual(rows.map((r) => r.ID), ['G1']);
});

test('item 3: rows with an empty, "-" or "—" command are dropped', () => {
  const rows = parseGatesTable(gatesMd([ROW1, '| G2 |  | local | x | y |', '| G3 | - | local | x | y |', '| G4 | — | local | x | y |']));
  assert.deepEqual(rows.map((r) => r.ID), ['G1']);
});

test('item 3: parity with the checker', () => {
  const md = ['```', gatesMd(['| G9 | `x` | l | w | b |']), '```', gatesMd([ROW1, '| G2 | `make a` | local | merge | ok |', '| G3 | - | local | x | y |'])].join('\n');
  const rows = parseGatesTable(md);
  const checker = parseTable(readBlocks(md, 'gates')[0].body).map((r) => r[1]).filter((c) => c && c !== '-' && c !== '—');
  assert.deepEqual(checker, rows.map((r) => r.Command));
});

const PROSE = /carries its environment in prose/;
const withCmd = (cmd) => ({ ...good(), gates: [{ name: 'G1', cmd, kind: 'exit' }] });

test('E152: a gate command that carries its Environment in prose is an error', () => {
  const cmd = 'node --test "a.test.mjs" no Git Bash do Windows';
  const rows = parseGatesTable(gatesMd([`| G8 | \`${cmd}\` | Windows, Git Bash | candidata | verde |`]));
  const derived = validateReleaseConfig(deriveConfig({ gatesBlockRows: rows }));
  assert.ok(derived.some((e) => PROSE.test(e) && e.includes('("Windows" outside quotes)')), JSON.stringify(derived));
  const written = validateReleaseConfig(withCmd(cmd));
  assert.ok(written.some((e) => e.startsWith('gates[0].cmd ') && PROSE.test(e) && e.includes('"Windows"')), JSON.stringify(written));
  for (const [line, word] of [['npm test on macOS', 'macOS'], ['npm test no linux', 'linux'], ['npm test\ton\tLinux', 'Linux'], ['npm test\nLINUX', 'LINUX']]) {
    const errors = validateReleaseConfig(withCmd(line));
    assert.ok(errors.some((e) => PROSE.test(e) && e.includes(`("${word}" outside quotes)`)), `${JSON.stringify(line)}: ${JSON.stringify(errors)}`);
  }
});

// The gates table of docs/plans/2026-12-07-roadmap-pos-2-15-2.md, copied literally.
const REAL_GATES = [
  '<!-- roadmap:gates -->',
  '| ID | Comando | Ambiente | Quando | Linha de base |',
  '|---|---|---|---|---|',
  '| G1 | `node --test "plugins/**/*.test.mjs" ".claude/hooks/*.test.mjs" "tools/**/*.test.mjs"` | local | antes de cada merge na release e na candidata; nunca junto com G7 ou G8 (porta 48731) | não medido nesta revisão |',
  '| G2 | `node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools` | local | antes de cada merge que toca o plugin | não medido nesta revisão |',
  '| G3 | `node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/marketplace-tools` | local | sempre, na candidata e na volta | não medido nesta revisão |',
  '| G4 | `claude plugin validate .` | local | antes de cada merge que toca o plugin | não medido nesta revisão |',
  '| G5 | `node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js` | local | antes de cada merge que toca lib ou os workflows | não medido nesta revisão |',
  '| G6 | `claude plugin validate plugins/productivity-tools` | local | antes de cada merge que toca o plugin | não medido nesta revisão |',
  '| G7 | `node tools/gate/linux-run.mjs` | Docker, autorizado pelo dono | candidata e volta; nunca junto com G1 ou G8 | não medido nesta revisão |',
  '| G8 | `node --test "plugins/**/*.test.mjs" ".claude/hooks/*.test.mjs" "tools/**/*.test.mjs"` | Windows, Git Bash, pelo dono | candidata e volta; nunca junto com G1 ou G7 | não medido nesta revisão |',
  '| G9 | `node --test plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs` | local | antes de cada merge que toca os workflows | não medido nesta revisão |',
  '| G10 | `node docs/plans/roadmap-pos-2-15-2/check-roadmap.mjs` | local | sempre, depois de escrita pela CLI nesta pasta | não medido nesta revisão |',
  '<!-- /roadmap:gates -->',
].join('\n');

test('E168 A8: a system name attached to punctuation is still prose', () => {
  const errors = validateReleaseConfig(withCmd('npm test (Linux)'));  // spec C2
  assert.equal(errors.length, 1, errors.join('\n'));
  assert.match(errors[0], PROSE);
  assert.ok(errors[0].includes('"Linux"'), errors[0]);
  for (const cmd of ['npm test, Windows.', 'npm test on macOS: ok', 'npm test (no Linux;', 'npm test Linux!', 'npm test Windows?'])
    assert.ok(validateReleaseConfig(withCmd(cmd)).some((e) => PROSE.test(e)), cmd);
  for (const cmd of ['docker run --platform linux/amd64 img', 'node tools/gate/linux-run.mjs', 'npm test "(Linux)"', 'npm run test:linux'])
    assert.deepEqual(validateReleaseConfig(withCmd(cmd)), [], cmd);
});

test('E152 quoted: a system name inside quotes or inside a path is accepted', () => {
  const accepted = [
    'node -e "console.log(\'Windows\')"',
    "node --test 'Windows tests/a.test.mjs'",
    'node tools/gate/linux-run.mjs',
    'docker run --platform linux/amd64 img',
  ];
  for (const cmd of accepted) assert.deepEqual(validateReleaseConfig(withCmd(cmd)), [], cmd);
  const rows = parseGatesTable(REAL_GATES);
  assert.equal(rows.length, 10);
  const errors = validateReleaseConfig(deriveConfig({ gatesBlockRows: rows }));
  assert.deepEqual(errors.filter((e) => PROSE.test(e)), []);
});

test('deriveConfig marks generated and classifies lint/build as exit, others tests', () => {
  const cfg = deriveConfig({
    gatesBlockRows: [
      { ID: 'G1', Command: '`npm run lint`' }, { ID: 'G2', Command: '`npm run build`' },
      { ID: 'G3', Command: '`npm test`' }, { ID: 'G4', Command: '`pytest -q`' },
    ],
    projectContext: 'rules',
  });
  assert.equal(cfg.generated, true);
  assert.equal(cfg.projectContext, 'rules');
  assert.deepEqual(cfg.gates.map((g) => g.kind), ['exit', 'exit', 'tests', 'tests']);
  assert.equal(cfg.gates[0].cmd, 'npm run lint');
  assert.deepEqual(validateReleaseConfig(cfg), []);
});

test('requiredRules covers gates, install, setup, beforeEvidence and git', () => {
  const cfg = {
    ...good(), install: 'pnpm install', setup: ['redis-server --daemonize yes'], beforeEvidence: 'make reset && make seed; echo ok',
  };
  const r = requiredRules(cfg);
  for (const x of ['Bash(npm:*)', 'Bash(pnpm:*)', 'Bash(redis-server:*)', 'Bash(make:*)', 'Bash(echo:*)', 'Bash(git:*)']) assert.ok(r.includes(x), x);
  assert.equal(new Set(r).size, r.length);
});

test('requiredRules splits && and ; and skips env assignments', () => {
  const r = requiredRules({ ...good(), install: 'FOO=1 yarn && cd x; npm ci' });
  assert.ok(r.includes('Bash(yarn:*)') && r.includes('Bash(cd:*)'));
});

const S = (...allow) => ({ permissions: { allow } });

test('missingRules understands wildcards across settings', () => {
  const req = ['Bash(npm:*)', 'Bash(git:*)', 'Bash(make:*)'];
  assert.deepEqual(missingRules(req, [S('Bash(npm:*)'), S('Bash(git:*)')]), ['Bash(make:*)']);
  assert.deepEqual(missingRules(req, [S('Bash(*)')]), []);
  assert.deepEqual(missingRules(req, [S('Bash')]), []);
  assert.deepEqual(missingRules(req, [{}, null, undefined]), req);
});

test('missingRules accepts exact-command allows when commands are given', () => {
  const cmds = { 'Bash(npm:*)': ['npm run lint'] };
  assert.deepEqual(missingRules(['Bash(npm:*)'], [S('Bash(npm run lint)')], cmds), []);
  assert.deepEqual(missingRules(['Bash(npm:*)'], [S('Bash(npm run build)')], cmds), ['Bash(npm:*)']);
  assert.deepEqual(missingRules(['Bash(npm:*)'], [S('Bash(npm run:*)')], cmds), []);
  assert.deepEqual(missingRules(['Bash(npm:*)'], [S('Bash(npm run lint)')]), ['Bash(npm:*)']);
});

test('requiredCommands maps rules to commands', () => {
  const m = requiredCommands(good());
  assert.ok(m['Bash(npm:*)'].includes('npm run lint'));
  assert.ok(m['Bash(git:*)']);
});

const rulesFor = (install) => requiredRules({ ...good(), install });

test('requiredRules treats a newline as a separator', () => {
  assert.ok(rulesFor('make a\nrm -rf x').includes('Bash(rm:*)'));
});

test('requiredRules treats single & and |& as separators and strips subshell parens', () => {
  const r = rulesFor('(cd x && npm t) & curl y');
  assert.ok(r.includes('Bash(curl:*)') && r.includes('Bash(cd:*)'));
  assert.ok(!r.some((x) => x.startsWith('Bash((')));
  assert.ok(rulesFor('a |& tee b').includes('Bash(tee:*)'));
});

test('requiredRules extracts $() and backtick substitutions', () => {
  assert.ok(rulesFor('echo $(whoami)').includes('Bash(whoami:*)'));
  assert.ok(rulesFor('echo `hostname`').includes('Bash(hostname:*)'));
  assert.ok(rulesFor('echo "x $(id -u)"').includes('Bash(id:*)'));
});

test('requiredRules respects quotes and redirects', () => {
  const r = rulesFor('bash -c "a && b; c" && echo \'x | y\' 2>&1');
  assert.deepEqual(r.filter((x) => x !== 'Bash(npm:*)' && x !== 'Bash(git:*)' && x !== 'Bash(node:*)').sort(), ['Bash(bash:*)', 'Bash(echo:*)']);
});

test('validateReleaseConfig rejects the reserved lock name merge', () => {
  const a = good(); a.locks = ['db', 'merge'];
  assert.ok(validateReleaseConfig(a).some((e) => /merge/.test(e) && /reserved/.test(e)));
  const b = good(); b.locks = ['db', 'merge']; b.gates[1].needsLock = ['merge'];
  assert.ok(validateReleaseConfig(b).some((e) => /needsLock/.test(e) && /reserved/.test(e)));
});

test('missingRules accepts the space-star wildcard form', () => {
  const cmds = { 'Bash(npm:*)': ['npm run lint'], 'Bash(git:*)': [] };
  const req = Object.keys(cmds);
  assert.deepEqual(missingRules(req, [{ permissions: { allow: ['Bash(git *)', 'Bash(npm run *)'] } }], cmds), []);
  assert.deepEqual(missingRules(req, [{ permissions: { allow: ['Bash(git:*)'] } }], cmds), ['Bash(npm:*)']);
});

function repoWithRoadmap(releaseCfgOnRef, gateRows = '| g1 | npm run lint | - | always | green |\n') {
  const root = mkdtempSync(join(tmpdir(), 'pf-'));
  const git = (...a) => execFileSync('git', ['-c', 'user.email=a@b', '-c', 'user.name=t', ...a], { cwd: root, stdio: 'ignore' });
  git('init', '-q', '-b', 'main');
  const dir = join(root, 'docs', 'plans', 'roadmap-x');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'roadmap.config.json'), JSON.stringify({ strategy: 's.md' }));
  writeFileSync(join(dir, 's.md'), '<!-- roadmap:gates -->\n| ID | Command | Environment | When | Baseline |\n|---|---|---|---|---|\n' + gateRows + '<!-- /roadmap:gates -->\n');
  git('add', '.'); git('commit', '-qm', 'init');
  git('branch', 'rel');
  if (releaseCfgOnRef) {
    git('checkout', '-q', 'rel');
    writeFileSync(join(dir, 'release.config.json'), JSON.stringify({ ...good(), generated: false }));
    git('add', '.'); git('commit', '-qm', 'cfg');
    git('checkout', '-q', 'main');
  }
  return { root, dir };
}

test('runPreflight --ref uses the reviewed config on the ref instead of regenerating', () => {
  const { dir } = repoWithRoadmap(true);
  const home = mkdtempSync(join(tmpdir(), 'home-'));
  const withRef = runPreflight(dir, { home, ref: 'rel' });
  assert.equal(withRef.generated, false);
  assert.equal(withRef.config.install, 'npm ci');
  assert.deepEqual(withRef.errors, []);
  const noRef = runPreflight(dir, { home });
  assert.equal(noRef.generated, true);
});

test('runPreflight --ref falls back to regeneration when the ref has no config', () => {
  const { dir } = repoWithRoadmap(false);
  const home = mkdtempSync(join(tmpdir(), 'home-'));
  assert.equal(runPreflight(dir, { home, ref: 'rel' }).generated, true);
  assert.equal(runPreflight(dir, { home, ref: 'no-such-branch' }).generated, true);
});

test('B4: every preflight gives a new runToken, outside config (config may be committed)', () => {
  const { dir } = repoWithRoadmap(true);
  const home = mkdtempSync(join(tmpdir(), 'home-'));
  const a = runPreflight(dir, { home, ref: 'rel' });
  const b = runPreflight(dir, { home, ref: 'rel' });
  assert.match(a.runToken, /\S{8,}/);
  assert.notEqual(a.runToken, b.runToken);
  assert.equal('runToken' in a.config, false);
});

test('runPreflight reads settings from CLAUDE_CONFIG_DIR when given', () => {
  const { dir } = repoWithRoadmap(true);
  const home = mkdtempSync(join(tmpdir(), 'home-'));
  const cfgDir = mkdtempSync(join(tmpdir(), 'cc-'));
  writeFileSync(join(cfgDir, 'settings.json'), JSON.stringify({ permissions: { allow: ['Bash'] } }));
  assert.deepEqual(runPreflight(dir, { home, ref: 'rel', configDir: cfgDir }).missingRules, []);
  assert.ok(runPreflight(dir, { home, ref: 'rel' }).missingRules.length > 0);
});

// E88: preflight over a repository whose user, project and local settings define attribution.commit (omitted when undefined).
function trailerRun({ user, project, local, releaseCfgOnRef = true, treeCfg } = {}) {
  const { root, dir } = repoWithRoadmap(releaseCfgOnRef);
  const cfgDir = mkdtempSync(join(tmpdir(), 'cc-'));
  mkdirSync(join(root, '.claude'), { recursive: true });
  for (const [file, commit] of [[join(cfgDir, 'settings.json'), user], [join(root, '.claude', 'settings.json'), project], [join(root, '.claude', 'settings.local.json'), local]]) {
    if (commit !== undefined) writeFileSync(file, JSON.stringify({ attribution: { commit } }));
  }
  if (treeCfg !== undefined) writeFileSync(join(dir, 'release.config.json'), treeCfg);
  const r = runPreflight(dir, { home: mkdtempSync(join(tmpdir(), 'home-')), configDir: cfgDir, ref: releaseCfgOnRef ? 'rel' : null });
  return { ...r, trailerWarnings: r.warnings.filter((w) => w.startsWith('attribution.commit')) };
}
test('E88 AC3: trailer is attribution.commit with local over project over user', () => {
  assert.equal(trailerRun({ user: 'U: u' }).trailer, 'U: u');
  assert.equal(trailerRun({ user: 'U: u', project: 'P: p' }).trailer, 'P: p');
  assert.equal(trailerRun({ user: 'U: u', project: 'P: p', local: 'L: l' }).trailer, 'L: l');
  assert.equal(trailerRun({ user: 'U: u', local: 7 }).trailer, 'U: u');
});

test('E88 C4: a two-line attribution.commit comes out whole', () => {
  const two = 'Co-Authored-By: Harness <h@example.invalid>\nHarness-Ref: abc';
  const r = trailerRun({ project: two });
  assert.equal(r.trailer, two);
  assert.deepEqual(r.trailerWarnings, []);
});

test('E88 AC3: without attribution.commit the trailer is null with no warning', () => {
  const r = trailerRun();
  assert.strictEqual(r.trailer, null);
  assert.strictEqual(r.trailerDisabled, false);
  assert.deepEqual(r.trailerWarnings, []);
});

test('P0.1/E88 AC3: an empty attribution.commit in the winning settings gives null, trailerDisabled=true and no warning', () => {
  const r = trailerRun({ user: 'U: u', local: '' });
  assert.strictEqual(r.trailer, null);
  assert.strictEqual(r.trailerDisabled, true);
  assert.deepEqual(r.trailerWarnings, []);
  const r2 = trailerRun({ user: '', project: 'P: p' });
  assert.equal(r2.trailer, 'P: p');
  assert.strictEqual(r2.trailerDisabled, false);
});

test('E88 AC3: the trailer is given even when the preflight has errors', () => {
  const r = trailerRun({ user: 'U: u', releaseCfgOnRef: false, treeCfg: '{ not json' });
  assert.ok(r.errors.length > 0);
  assert.equal(r.trailer, 'U: u');
});

// E136: like trailerRun, but each of user, project and local is a whole settings object (omitted when undefined).
function settingsRun({ user, project, local } = {}) {
  const { root, dir } = repoWithRoadmap(true);
  const cfgDir = mkdtempSync(join(tmpdir(), 'cc-'));
  mkdirSync(join(root, '.claude'), { recursive: true });
  for (const [file, settings] of [[join(cfgDir, 'settings.json'), user], [join(root, '.claude', 'settings.json'), project], [join(root, '.claude', 'settings.local.json'), local]]) {
    if (settings !== undefined) writeFileSync(file, JSON.stringify(settings));
  }
  return runPreflight(dir, { home: mkdtempSync(join(tmpdir(), 'home-')), configDir: cfgDir, ref: 'rel' });
}

test('pos-2.15.0 T3.8: includeCoAuthoredBy false disables the trailer only without attribution.commit', () => {
  const off = settingsRun({ user: { includeCoAuthoredBy: false } });
  assert.strictEqual(off.trailerDisabled, true);
  assert.strictEqual(off.trailer, null);
  assert.strictEqual(settingsRun({ user: { includeCoAuthoredBy: true } }).trailerDisabled, false);
  const both = settingsRun({ project: { attribution: { commit: 'P: p' } }, local: { includeCoAuthoredBy: false } });
  assert.strictEqual(both.trailerDisabled, false);
  assert.equal(both.trailer, 'P: p');
  assert.strictEqual(settingsRun({ user: { includeCoAuthoredBy: 'false' } }).trailerDisabled, false);
});

test('pos-2.15.0 T3.8 DEC-046: attribution.pr in any settings file also makes includeCoAuthoredBy ignored', () => {
  const same = settingsRun({ user: { attribution: { pr: 'x' }, includeCoAuthoredBy: false } });
  assert.strictEqual(same.trailerDisabled, false);
  assert.strictEqual(same.trailer, null);
  assert.strictEqual(settingsRun({ project: { attribution: { pr: '' } }, local: { includeCoAuthoredBy: false } }).trailerDisabled, false);
  assert.strictEqual(settingsRun({ user: { includeCoAuthoredBy: false }, local: { attribution: { pr: 'x' } } }).trailerDisabled, false);
  assert.strictEqual(settingsRun({ user: { attribution: { commit: '' } }, local: { attribution: { pr: 'x' } } }).trailerDisabled, true);
});

test('P0.4: includeGitInstructionsOf reads boolean precedence and warns unless false', () => {
  const w1 = [];
  assert.strictEqual(includeGitInstructionsOf([{}], w1), null);
  assert.equal(w1.length, 1);
  assert.match(w1[0], /includeGitInstructions/);
  assert.doesNotMatch(w1[0], /\d\s*%/, 'E10: the warning must not quote an unmeasured percentage');
  assert.match(w1[0], /prompt cache/);

  const w2 = [];
  assert.strictEqual(includeGitInstructionsOf([{ includeGitInstructions: true }], w2), true);
  assert.equal(w2.length, 1);

  const w3 = [];
  assert.strictEqual(includeGitInstructionsOf([{ includeGitInstructions: false }], w3), false);
  assert.deepEqual(w3, []);

  const w4 = [];
  assert.strictEqual(includeGitInstructionsOf([{ includeGitInstructions: true }, { includeGitInstructions: false }], w4), false);
  assert.deepEqual(w4, []);

  const { dir, root } = repoWithRoadmap(true);
  const cfgDir = mkdtempSync(join(tmpdir(), 'cc-'));
  mkdirSync(join(root, '.claude'), { recursive: true });
  writeFileSync(join(cfgDir, 'settings.json'), JSON.stringify({ includeGitInstructions: true }));
  writeFileSync(join(root, '.claude', 'settings.local.json'), JSON.stringify({ includeGitInstructions: false }));
  const r = runPreflight(dir, { home: mkdtempSync(join(tmpdir(), 'home-')), configDir: cfgDir, ref: 'rel', probe: fakeProbe() });
  assert.strictEqual(r.includeGitInstructions, false);
  assert.deepEqual(r.warnings.filter((w) => w.includes('includeGitInstructions')), []);

  const { dir: dir2 } = repoWithRoadmap(true);
  const rWarn = runPreflight(dir2, { home: mkdtempSync(join(tmpdir(), 'home-')), configDir: mkdtempSync(join(tmpdir(), 'cc-unset-')), ref: 'rel', probe: fakeProbe() });
  assert.strictEqual(rWarn.includeGitInstructions, null);
  assert.equal(rWarn.warnings.filter((w) => w.includes('includeGitInstructions')).length, 1);
});

test('E88: a generated config whose declared locks no gate cites warns that gates run unlocked', () => {
  const unlocked = (cfg) => {
    const { dir } = repoWithRoadmap(false);
    writeFileSync(join(dir, 'release.config.json'), JSON.stringify(cfg));
    const r = runPreflight(dir, { home: mkdtempSync(join(tmpdir(), 'home-')), configDir: mkdtempSync(join(tmpdir(), 'cfg-')) });
    assert.deepEqual(r.errors, []);
    return r.warnings.filter((w) => w.includes('cited by no gate'));
  };
  const noGate = { ...good(), generated: true, locks: ['db', 'port'], gates: [{ name: 'lint', cmd: 'npm run lint', kind: 'exit' }] };
  assert.deepEqual(unlocked(noGate), ['locks of the generated release.config.json (db, port) are cited by no gate in needsLock, so gates run unlocked at the maxParallel in use: add needsLock to each gate that uses one']);
  assert.deepEqual(unlocked({ ...noGate, gates: [{ ...noGate.gates[0], needsLock: [] }] }).length, 1);
  assert.deepEqual(unlocked({ ...good(), generated: true }), [], 'a gate cites a lock');
  assert.deepEqual(unlocked({ ...noGate, locks: [] }), [], 'no lock declared');
  assert.deepEqual(unlocked({ ...noGate, generated: false }), [], 'reviewed config');
});

test('I4: Bash(node:*) is always required, and a narrower node rule does not cover it', () => {
  assert.ok(requiredRules(good()).includes('Bash(node:*)'));
  const cfg = { ...good(), gates: [{ name: 'u', cmd: 'node --test', kind: 'tests' }] };
  const cmds = requiredCommands(cfg);
  const S = { permissions: { allow: ['Bash(node --test:*)', 'Bash(git:*)', 'Bash(npm:*)'] } };
  assert.deepEqual(missingRules(Object.keys(cmds), [S], cmds), ['Bash(node:*)']);
});

test('I5: derived gates default to exit unless the command names a test runner', () => {
  const kinds = (list) => deriveConfig({ gatesBlockRows: list.map((c, i) => ({ ID: 'G' + i, Command: c })) }).gates.map((g) => g.kind);
  assert.deepEqual(kinds(['npx eslint .', 'tsc --noEmit', 'npm run typecheck', 'prettier --check .']), ['exit', 'exit', 'exit', 'exit']);
  assert.deepEqual(kinds(['npm test', 'npm run test:unit', 'npx vitest run', 'pytest -q', 'node --test', 'go test ./...', 'cargo test', 'make test']), Array(8).fill('tests'));
});

test('I5: a derived config detects the lockfile for install, or warns about the missing install', () => {
  const home = mkdtempSync(join(tmpdir(), 'home-'));
  const bare = repoWithRoadmap(false);
  const none = runPreflight(bare.dir, { home });
  assert.equal(none.config.install, '');
  assert.ok(none.warnings.some((w) => /install/.test(w)));
  const locked = repoWithRoadmap(false);
  writeFileSync(join(locked.root, 'package-lock.json'), '{}');
  // E25: the workflow-rule warning is not what this test is about, so the rule is granted here (P0.4: includeGitInstructions: false too).
  mkdirSync(join(home, '.claude'), { recursive: true });
  writeFileSync(join(home, '.claude', 'settings.json'), JSON.stringify({ permissions: { allow: ['Workflow(productivity-tools:release-workflow)'] }, includeGitInstructions: false }));
  const npm = runPreflight(locked.dir, { home, probe: fakeProbe() });
  assert.equal(npm.config.install, 'npm ci');
  assert.deepEqual(npm.warnings, ['roadmap cards read from the working tree (no --ref given)']);
  const reviewed = repoWithRoadmap(true);
  writeFileSync(join(reviewed.root, 'a.test.js'), '');
  assert.deepEqual(runPreflight(reviewed.dir, { home, ref: 'rel', probe: fakeProbe() }).warnings, []);
});

test('PT-004: warns when a tests gate has no cited test dirs and repo has no test dirs or test files', () => {
  const home = mkdtempSync(join(tmpdir(), 'home-'));
  mkdirSync(join(home, '.claude'), { recursive: true });
  writeFileSync(join(home, '.claude', 'settings.json'), JSON.stringify({ permissions: { allow: ['Workflow(productivity-tools:release-workflow)'] }, includeGitInstructions: false }));
  const bare = repoWithRoadmap(true);
  const r0 = runPreflight(bare.dir, { home, ref: 'rel', probe: fakeProbe() });
  assert.ok(r0.warnings.some((w) => w.includes('gate unit:') && w.includes('no test directory or test file')), r0.warnings.join('\n'));
  mkdirSync(join(bare.root, 'tests'), { recursive: true });
  const r1 = runPreflight(bare.dir, { home, ref: 'rel', probe: fakeProbe() });
  assert.deepEqual(r1.warnings.filter((w) => w.includes('no test directory or test file')), []);
});

test('m4: the helpers unused by the workflow are gone', async () => {
  const mod = await import('./preflight.mjs');
  assert.equal(mod.quoteArg, undefined);
  assert.equal(mod.effectiveMaxParallel, undefined);
});

test('item 4: classifyGate', () => {
  for (const [e, w] of [['local', 'every task'], ['', '-'], ['-', '—'], ['local', 'before merge'], ['', 'cada tarefa']]) assert.equal(classifyGate(e, w), 'free', `${e}|${w}`);
  for (const [e, w] of [['prod', 'every task'], ['Produção', 'before merge'], ['staging', ''], ['owner laptop', 'merge'], ['Release only', '']]) assert.equal(classifyGate(e, w), 'restricted', `${e}|${w}`);
  for (const [e, w] of [['kubernetes cluster', 'nightly'], ['CI runner', ''], ['kubernetes cluster', 'every task'], ['local', 'nightly']]) assert.equal(classifyGate(e, w), 'unknown', `${e}|${w}`);
});

test('item 4: always and sempre are free', () => {
  assert.equal(classifyGate('', 'always'), 'free');
  assert.equal(classifyGate('local', 'sempre'), 'free');
  assert.equal(classifyGate('prod', 'always'), 'restricted');
});

test('item 4: deriveConfig keeps restricted gates in the config with restricted: true and warns on unknown', () => {
  const warnings = [];
  const cfg = deriveConfig({
    gatesBlockRows: [
      { ID: 'G1', Command: 'npm run lint', Environment: 'local', When: 'every task' },
      { ID: 'G2', Command: 'npm run e2e', Environment: 'prod', When: 'before merge' },
      { ID: 'G3', Command: 'kubectl get pods', Environment: 'kubernetes cluster', When: 'nightly' },
    ],
    warnings,
  });
  assert.deepEqual(cfg.gates.map((g) => g.restricted === true), [false, true, true]);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /G3/);
});

test('the all-restricted error gives a fix that works: both cells of one gate, with no restriction mark left', () => {
  const cfg = good(); cfg.gates.forEach((g) => { g.restricted = true; });
  const e = validateReleaseConfig(cfg).find((x) => /every gate is restricted/.test(x));
  assert.match(e, /both its Environment and When cells/);
  assert.match(e, /no restriction mark/);
  assert.equal(classifyGate('local', 'every task'), 'free');
  assert.equal(classifyGate('local', ''), 'free');
  assert.equal(classifyGate('prod local', 'every'), 'restricted');
});

test('item 4: a config where every gate is restricted is an error', () => {
  const cfg = good(); cfg.gates.forEach((g) => { g.restricted = true; });
  assert.ok(validateReleaseConfig(cfg).some((e) => /every gate is restricted/.test(e) && !/without authorization/.test(e)));
  const one = good(); one.gates[0].restricted = true;
  assert.deepEqual(validateReleaseConfig(one), []);
  const bad = good(); bad.gates[0].restricted = 'yes';
  assert.ok(validateReleaseConfig(bad).some((e) => /restricted must be a boolean/.test(e)));
});

test('item 4: runPreflight on a roadmap with a free and a restricted gate returns both, the restricted one flagged, and no error', () => {
  const home = mkdtempSync(join(tmpdir(), 'home-'));
  const mixed = repoWithRoadmap(false, '| g1 | npm run lint | local | every task | green |\n| g2 | npm run e2e | prod | before merge | green |\n');
  const r = runPreflight(mixed.dir, { home });
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.config.gates.map((g) => [g.name, g.restricted === true]), [['g1', false], ['g2', true]]);
  const all = repoWithRoadmap(false, '| g1 | npm run lint | prod | every task | green |\n| g2 | npm run e2e | staging | before merge | green |\n');
  assert.ok(runPreflight(all.dir, { home }).errors.some((e) => /every gate is restricted/.test(e)));
});

test('item 4: a restricted gate needs no permission rule until authorized', () => {
  const cfg = { ...good(), gates: [{ name: 'a', cmd: 'npm test', kind: 'tests' }, { name: 'k', cmd: 'kubectl apply', kind: 'exit', restricted: true }], locks: [] };
  assert.ok(!requiredRules(cfg).includes('Bash(kubectl:*)'));
  assert.ok(requiredRules(cfg).includes('Bash(npm:*)'));
  const home = mkdtempSync(join(tmpdir(), 'home-'));
  const repo = repoWithRoadmap(false, '| a | npm test | local | every task | green |\n| k | kubectl apply | prod | before merge | green |\n');
  const r = runPreflight(repo.dir, { home });
  assert.ok(r.warnings.some((w) => /\bk\b/.test(w) && /Bash\(kubectl:\*\)/.test(w)));
  assert.ok(!r.missingRules.includes('Bash(kubectl:*)'));
});

test('minor 5: validateReleaseConfig rejects a restricted gate name with a space', () => {
  const c = good(); c.gates[0].name = 'my gate'; c.gates[0].restricted = true;
  assert.ok(validateReleaseConfig(c).some((e) => /name/.test(e) && /space/i.test(e)));
});

test('B re-review minor 4: a space in the name is rejected only for a restricted gate', () => {
  const c = good(); c.gates[0].name = 'unit tests';
  assert.deepEqual(validateReleaseConfig(c), []);
  c.gates[0].restricted = true;
  assert.ok(validateReleaseConfig(c).some((e) => /space/i.test(e)));
});

test('B ledger: prod restricts "prod", "production" and "produção", not "product"', () => {
  for (const [e, w] of [['prod', ''], ['Production', 'merge'], ['produção', ''], ['eu-prod', ''], ['', 'on prod.']]) assert.equal(classifyGate(e, w), 'restricted', `${e}|${w}`);
  for (const [e, w] of [['product', 'merge'], ['', 'product release']]) assert.notEqual(classifyGate(e, w), 'restricted', `${e}|${w}`);
});

test('B ledger: gate opener and closer follow the checker comment scan (malformed opener, trailing text)', () => {
  const cases = [
    ['<!-- roadmap:gates', ...HEAD, '<!-- note -->', '| ID | Command | Environment | When | Baseline |', ROW1, '<!-- /roadmap:gates -->'].join('\n'),
    [ '<!-- roadmap:gates -->', ...HEAD, ROW1, '<!-- /roadmap:gates extra -->', '<!-- /roadmap:gates -->'].join('\n'),
    [ '<!-- roadmap:gates -->', ...HEAD, ROW1, '<!-- /roadmap:gates', '<!-- /roadmap:gates -->'].join('\n'),
    [ '<!--roadmap:gates-->', ...HEAD, ROW1, '<!--/roadmap:gates-->'].join('\n'),
    [ '<!-- roadmap:gatesx -->', ...HEAD, ROW1, '<!-- /roadmap:gates -->'].join('\n'),
    gatesMd([ROW1]),
  ];
  for (const md of cases) {
    const b = readBlocks(md, 'gates')[0];
    const expected = b ? parseTable(b.body).filter((r) => r.length === 5 && !['', '-', '—'].includes(r[1])).map((r) => r[0]) : [];
    assert.deepEqual(parseGatesTable(md).map((r) => r.ID), expected, md);
  }
});

test('B ledger: a row with the wrong number of columns is skipped with a warning', () => {
  const warnings = [];
  const rows = parseGatesTable(gatesMd([ROW1, '| G2 | `npm run lint` | local |', '| G3 | `a | b` | local | merge | ok |']), warnings);
  assert.deepEqual(rows.map((r) => r.ID), ['G1']);
  assert.equal(warnings.length, 2);
  assert.ok(warnings.every((w) => /expected 5/.test(w)));
  assert.ok(/G2/.test(warnings[0]) && /G3/.test(warnings[1]));
  const home = mkdtempSync(join(tmpdir(), 'home-'));
  const repo = repoWithRoadmap(false, '| g1 | npm run lint | local | always | green |\n| g2 | npm test |\n');
  assert.ok(runPreflight(repo.dir, { home }).warnings.some((w) => /g2/.test(w) && /expected 5/.test(w)));
});

test('minor 4: the warning of an unknown cell names the fix available before any config file exists', () => {
  const home = mkdtempSync(join(tmpdir(), 'home-'));
  const repo = repoWithRoadmap(false, '| a | npm test | ci | dev | green |\n');
  const w = runPreflight(repo.dir, { home }).warnings.filter((x) => /gate a\b/.test(x));
  assert.ok(w.some((x) => /gates table/.test(x) && /local/.test(x)), JSON.stringify(w));
});

test('B ledger: an unknown derived gate yields one warning, with the rule to add', () => {
  const home = mkdtempSync(join(tmpdir(), 'home-'));
  const repo = repoWithRoadmap(false, '| a | npm test | local | every task | green |\n| k | kubectl diff | lab | whenever | green |\n');
  const w = runPreflight(repo.dir, { home }).warnings.filter((x) => /gate k\b/.test(x));
  assert.equal(w.length, 1);
  assert.ok(/not recognized/.test(w[0]) && /Bash\(kubectl:\*\)/.test(w[0]) && /gate:k/.test(w[0]));
});

test('B fix 1: the prod family fails toward restricted, NFC-normalized; only real other words are free', () => {
  const nfd = 'produção'.normalize('NFD');
  for (const [e, w] of [['local e ' + nfd, 'merge'], ['local produções', 'merge'], ['prods', ''], ['producoes', 'every task'], ['local', 'produção'.normalize('NFD')], ['proddb', ''], ['PRODUCAO', '']]) assert.equal(classifyGate(e, w), 'restricted', `${e}|${w}`);
  for (const [e, w] of [['product', 'merge'], ['local products', 'merge'], ['local', 'produto'], ['productivity', 'every'], ['local', 'producer']]) assert.notEqual(classifyGate(e, w), 'restricted', `${e}|${w}`);
});

test('B fix 1: a duplicate name is flagged even when a restricted name has a space', () => {
  const c = good(); c.gates[0].name = 'my gate'; c.gates[0].restricted = true; c.gates[1].name = 'my gate';
  assert.ok(validateReleaseConfig(c).some((e) => /duplicate/.test(e)));
});

test('B fix 1: a bare pipe line gives no column warning; parity also holds with CRLF, fences and nested openers', () => {
  const w = [];
  assert.deepEqual(parseGatesTable(gatesMd([ROW1, '|']), w).map((r) => r.ID), ['G1']);
  assert.deepEqual(w, []);
  const cases = [
    gatesMd([ROW1, '| G2 | `make a` | local | merge | ok |']).replace(/\n/g, '\r\n'),
    ['```', '<!-- roadmap:gates -->', '```', gatesMd([ROW1, '| G2 | `make a` | l | w | b |'])].join('\n'),
    ['<!-- roadmap:gates <!-- roadmap:gates -->', ...HEAD, ROW1, '| G2 | `make a` | l | w | b |', '<!-- /roadmap:gates -->'].join('\n'),
    ['~~~~', gatesMd([ROW1]), '~~~', gatesMd(['| G2 | `make a` | l | w | b |', '| G3 | `x` | l | w | b |']), '~~~~'].join('\n'),
  ];
  for (const md of cases) {
    const b = readBlocks(md, 'gates')[0];
    const expected = b ? parseTable(b.body).filter((r) => r.length === 5 && !['', '-', '—'].includes(r[1])).map((r) => r[0]) : [];
    assert.deepEqual(parseGatesTable(md).map((r) => r.ID), expected, md);
  }
});

test('L3-B: the unknown-cell warning names the cell to change (Environment, When, or both)', () => {
  const home = mkdtempSync(join(tmpdir(), 'home-'));
  const rows = '| a | npm test | ci | every task | green |\n| b | npm test | local | whenever | green |\n| c | npm test | ci | whenever | green |\n| d | npm test | local | dev | green |\n';
  const repo = repoWithRoadmap(false, rows);
  const w = runPreflight(repo.dir, { home }).warnings;
  const of = (n) => w.find((x) => x.startsWith(`gate ${n}:`));
  assert.match(of('a'), /write local in the Environment cell/);
  assert.match(of('b'), /write local in the When cell/);
  assert.match(of('c'), /write local in both the Environment and When cells/);
  assert.match(of('d'), /write local in the When cell/);
});

test('L3-B: a BOM before a fence on line 1 is read as the checker reads it (the same gates either way)', () => {
  const table = '<!-- roadmap:gates -->\n| ID | Command | Environment | When | Baseline |\n|---|---|---|---|---|\n| g1 | npm test | local | always | green |\n<!-- /roadmap:gates -->\n';
  for (const md of ['﻿```\n' + table + '```\n', '﻿' + table, '```\n' + table + '```\n']) {
    const theirs = readBlocks(md, 'gates').length ? parseTable(readBlocks(md, 'gates')[0].body).length : 0;
    assert.equal(parseGatesTable(md).length, theirs, JSON.stringify(md.slice(0, 8)));
  }
});

test('A1: a derived config points to CLAUDE.md instead of copying it', () => {
  const home = mkdtempSync(join(tmpdir(), 'home-'));
  const withDoc = repoWithRoadmap(false);
  const big = 'SENTINEL-RULE-TEXT '.repeat(5000);
  writeFileSync(join(withDoc.root, 'CLAUDE.md'), big);
  const r = runPreflight(withDoc.dir, { home });
  assert.equal(r.config.projectContext, 'Project rules: CLAUDE.md at the repository root (already in your context; if not, read it).');
  assert.ok(r.config.projectContext.length < 200);
  assert.ok(JSON.stringify(r.config).length < 4096);
  assert.ok(!JSON.stringify(r).includes('SENTINEL-RULE-TEXT'));
  const without = repoWithRoadmap(false);
  assert.equal(runPreflight(without.dir, { home }).config.projectContext, '');
});

const HERE = dirname(fileURLToPath(import.meta.url));

test('AC4: preflight and checker read the same blocks and rows', () => {
  const VALID = join(HERE, '..', '..', 'roadmap-tracker', 'scripts', 'fixtures', 'valid');
  const mine = readRoadmapStructure(VALID);
  assert.deepEqual(mine, parseRoadmap(loadRoadmap(VALID)));
  assert.equal(mine.cards.length, 3);
  assert.equal(mine.blocks.state.panel.rows.length, 3);
});

test('preflight carries no copy of the parser', () => {
  const src = readFileSync(join(HERE, 'preflight.mjs'), 'utf8');
  for (const fn of ['blankFences', 'splitRow', 'scanComments', 'firstBlockBody']) assert.ok(!src.includes('function ' + fn), fn);
  assert.ok(src.includes('lib/roadmap-format.mjs'));
});

// ---- E18 T1: script rules, {verify} commands of open cards, trackerCli ----
const VOCAB = { deliverableStatuses: ['not-started', 'spec', 'plan', 'executing', 'on-branch', 'integrated', 'released', 'measured', 'blocked', 'discarded'], blockedStatus: 'blocked' };
const cardMd = (id, verify) => [`<!-- roadmap:card id=${id} phase=p track=engineering priority=Must size="not estimated" depends=- reqs=REQ-001 critical=true -->`,
  `### ${id} -- Card`, '', '<!-- roadmap:acceptance -->', `1. Given x, when y, then z. {verify: ${verify}}`, '<!-- /roadmap:acceptance -->', '<!-- /roadmap:card -->', ''].join('\n');
const panelMd = (rows) => ['<!-- roadmap:panel -->', '| Deliverable | Status | Evidence | Next step |', '|---|---|---|---|', ...rows, '<!-- /roadmap:panel -->'].join('\n');
const parsedFor = (cards, rows) => parseRoadmapTexts({ strategy: cards.join('\n'), files: { state: panelMd(rows) } });

test('requiredCommands sem extras devolve o mesmo de hoje', () => {
  const expected = { 'Bash(npm:*)': ['npm run lint', 'npm test', 'npm ci'], 'Bash(git:*)': [], 'Bash(node:*)': [] };
  assert.deepEqual(requiredCommands(good()), expected);
  assert.deepEqual(requiredCommands(good(), {}), requiredCommands(good()));
});

test('AC1: card aberto com verify e script do plugin sem regra aparecem em missingRules', () => {
  const cmds = requiredCommands({ gates: [], install: '' }, { cards: ['npx vitest run'], scripts: [{ name: 'roadmap.mjs', path: '/p/roadmap.mjs' }] });
  const req = Object.keys(cmds);
  const none = missingRules(req, [{}], cmds);
  assert.ok(none.includes('Bash(npx:*)'));
  assert.ok(none.includes('Bash(node *roadmap.mjs" *)'));
  assert.deepEqual(missingRules(req, [{ permissions: { allow: ['Bash(node:*)', 'Bash(npx:*)', 'Bash(git:*)'] } }], cmds), []);
  assert.deepEqual(cmds['Bash(node *roadmap.mjs" *)'], ['node "/p/roadmap.mjs" status']);
  assert.equal(scriptRule('roadmap.mjs'), 'Bash(node *roadmap.mjs" *)');
  assert.deepEqual(WORKFLOW_SCRIPTS, ['roadmap.mjs', 'review-package.mjs', 'run-record.mjs', 'preflight.mjs', 'verify-run.mjs']);
});

function rmRepo(statusCell) {
  const root = mkdtempSync(join(tmpdir(), 'pfc-'));
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: root });
  const dir = join(root, 'docs', 'plans', 'roadmap-x');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'roadmap.config.json'), JSON.stringify({ strategy: 's.md', files: { state: 'state.md' }, vocab: VOCAB }));
  const gates = '<!-- roadmap:gates -->\n| ID | Command | Environment | When | Baseline |\n|---|---|---|---|---|\n| g1 | npm run lint | - | always | green |\n<!-- /roadmap:gates -->\n';
  writeFileSync(join(dir, 's.md'), gates + cardMd('E1', 'test; evidence: npx vitest run'));
  writeFileSync(join(dir, 'state.md'), panelMd([`| E1 | ${statusCell} | - | - |`]).replace(/\n/g, '\r\n'));
  return { root, dir };
}

test('AC1 ponta a ponta: regras do verify e do script do plugin em missingRules', () => {
  const { dir } = rmRepo('spec');
  const home = mkdtempSync(join(tmpdir(), 'home-'));
  const cfgDir = mkdtempSync(join(tmpdir(), 'cfg-'));
  const r = runPreflight(dir, { home, configDir: cfgDir });
  assert.deepEqual(r.errors, []);
  assert.ok(r.missingRules.includes('Bash(npx:*)'), r.missingRules.join());
  assert.ok(r.missingRules.includes('Bash(node *roadmap.mjs" *)'), r.missingRules.join());
});

test('card na branch não pede regra; sem linha ou bloqueado conta como aberto', () => {
  const cards = [cardMd('E1', 'test; evidence: npx vitest run')];
  const open = (row) => openCardCommands(parsedFor(cards, row), VOCAB);
  assert.deepEqual(open(['| E1 | on-branch | - | - |']), []);
  assert.deepEqual(open(['| E1 | integrated | - | - |']), []);
  assert.deepEqual(open(['| E1 | executing | - | - |']), ['npx vitest run']);
  assert.deepEqual(open([]), ['npx vitest run']);
  assert.deepEqual(open(['| E1 | blocked (BLQ-1) | - | - |']), ['npx vitest run']);
  assert.deepEqual(open(['| E1 | code: on-branch; piece 2: plan | - | - |']), ['npx vitest run']);
  const human = [cardMd('E1', 'human; evidence: ask the owner')];
  assert.deepEqual(openCardCommands(parsedFor(human, []), VOCAB), []);
});

test('trackerCli aponta para arquivo existente com /', () => {
  const { dir } = rmRepo('spec');
  const r = runPreflight(dir, { home: mkdtempSync(join(tmpdir(), 'home-')), configDir: mkdtempSync(join(tmpdir(), 'cfg-')) });
  assert.ok(existsSync(r.trackerCli));
  assert.ok(!r.trackerCli.includes('\\'));
  assert.ok(r.trackerCli.endsWith('roadmap-tracker/scripts/roadmap.mjs'));
  assert.ok(isAbsolute(r.trackerCli));
});

test('trackerCli com aspas duplas vira erro', () => {
  assert.ok(trackerCliPath('/a"b/c').error);
  const { dir } = rmRepo('spec');
  const r = runPreflight(dir, { home: mkdtempSync(join(tmpdir(), 'home-')), configDir: mkdtempSync(join(tmpdir(), 'cfg-')), trackerFrom: '/a"b/c' });
  assert.ok(r.errors.some((e) => /double quote/.test(e)));
});

const FIXTURE_VALID = join(dirname(fileURLToPath(import.meta.url)), '../../roadmap-tracker/scripts/fixtures/valid');
const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'core.autocrlf=false', ...args], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const NEW_DEC = '| DEC-002 | 2026-01-03 | E2 | Uma decisão do executor. Alcance: contrato. | Nenhuma | - | Nunca | executor | pending |';

// Repo with the valid fixture as a roadmap folder; branch `alvo` has an extra pending executor decision, the working tree is back on main without it.
function pendingRepo() {
  const root = mkdtempSync(join(tmpdir(), 'pfd-'));
  git(root, 'init', '-q', '-b', 'main');
  const dir = join(root, 'docs', 'plans', 'roadmap-x');
  mkdirSync(dir, { recursive: true });
  for (const f of ['roadmap.config.json', 'strategy.md', 'state.md', 'decisions.md', 'README.md', 'log.md', 'critical-path.md', 'sources.md', 'requirements.md']) {
    writeFileSync(join(dir, f), readFileSync(join(FIXTURE_VALID, f), 'utf8').replace(/\r\n/g, '\n'));
  }
  git(root, 'add', '.');
  git(root, 'commit', '-q', '-m', 'base');
  git(root, 'checkout', '-q', '-b', 'alvo');
  const dec = join(dir, 'decisions.md');
  const text = readFileSync(dec, 'utf8').replace('<!-- /roadmap:decisions -->', `${NEW_DEC}\n<!-- /roadmap:decisions -->`);
  writeFileSync(dec, text);
  git(root, 'commit', '-q', '-am', 'dec');
  git(root, 'checkout', '-q', 'main');
  return { root, dir };
}
const pfOpts = (extra = {}) => ({ home: mkdtempSync(join(tmpdir(), 'home-')), configDir: mkdtempSync(join(tmpdir(), 'cfg-')), ...extra });

test('AC4: decisão do executor pendente da branch alvo aparece com o entregável', () => {
  const { dir } = pendingRepo();
  const r = runPreflight(dir, pfOpts({ ref: 'alvo' }));
  const hit = r.pendingDecisions.find((d) => d.id === 'DEC-002');
  assert.ok(hit, JSON.stringify(r.pendingDecisions));
  assert.equal(hit.deliverable, 'E2');
  assert.equal(hit.scope, 'contract'); // the CLI scope word: Alcance: contrato. is the contract scope
  assert.ok(Array.isArray(hit.startedDependents));
  assert.equal(typeof hit.released, 'boolean');
});

test('sem ref a lista vem da árvore de trabalho e há aviso de origem', () => {
  const { dir } = pendingRepo();
  const r = runPreflight(dir, pfOpts());
  assert.ok(!r.pendingDecisions.some((d) => d.id === 'DEC-002'));
  assert.ok(r.warnings.some((w) => /working tree/.test(w)), r.warnings.join());
  const r2 = runPreflight(dir, pfOpts({ ref: 'inexistente' }));
  assert.ok(r2.warnings.some((w) => /working tree/.test(w)), r2.warnings.join());
  assert.ok(!r2.pendingDecisions.some((d) => d.id === 'DEC-002'));
});

test('falha de leitura é aviso, não erro', () => {
  const { dir } = pendingRepo();
  writeFileSync(join(dir, 'release.config.json'), JSON.stringify(good()));
  const before = runPreflight(dir, pfOpts()).errors;
  writeFileSync(join(dir, 'roadmap.config.json'), '{ not json');
  const r = runPreflight(dir, pfOpts());
  assert.deepEqual(r.pendingDecisions, []);
  assert.ok(r.warnings.length > 0);
  assert.deepEqual(r.errors, before);
});

test('decisions.md ausente na branch alvo vira aviso, com lista vazia (DEC-217)', () => {
  const { root, dir } = pendingRepo();
  git(root, 'checkout', '-q', 'alvo');
  git(root, 'rm', '-q', join(dir, 'decisions.md'));
  git(root, 'commit', '-q', '-m', 'sem decisions');
  git(root, 'checkout', '-q', 'main');
  const r = runPreflight(dir, pfOpts({ ref: 'alvo' }));
  assert.deepEqual(r.pendingDecisions, []);
  assert.ok(r.warnings.some((w) => /decisions/.test(w) && /not read/.test(w)), r.warnings.join());
});

test('scope de pendingDecisions é o literal contract ou local, também em config pt (DEC-251)', () => {
  const { dir } = pendingRepo();
  const cfgPath = join(dir, 'roadmap.config.json');
  const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
  cfg.language = 'pt';
  writeFileSync(cfgPath, JSON.stringify(cfg, null, 2));
  const dec = join(dir, 'decisions.md');
  const local = '| DEC-003 | 2026-01-04 | E3 | Outra decisão do executor. Alcance: local. | Nenhuma | - | Nunca | executor | pending |';
  writeFileSync(dec, readFileSync(dec, 'utf8').replace('<!-- /roadmap:decisions -->', `${NEW_DEC}\n${local}\n<!-- /roadmap:decisions -->`));
  const r = runPreflight(dir, pfOpts());
  const byId = Object.fromEntries(r.pendingDecisions.map((d) => [d.id, d.scope]));
  assert.deepEqual(byId, { 'DEC-002': 'contract', 'DEC-003': 'local' });
});

test('decisions.md ausente na árvore de trabalho também vira aviso', () => {
  const { dir } = pendingRepo();
  rmSync(join(dir, 'decisions.md'));
  const r = runPreflight(dir, pfOpts());
  assert.deepEqual(r.pendingDecisions, []);
  assert.ok(r.warnings.some((w) => /pending executor decisions not read/.test(w) && /working tree/.test(w)), r.warnings.join());
});

test('config ilegível: o aviso diz que as decisões pendentes ficaram de fora', () => {
  const { dir } = pendingRepo();
  writeFileSync(join(dir, 'release.config.json'), JSON.stringify(good()));
  writeFileSync(join(dir, 'roadmap.config.json'), '{ not json');
  const r = runPreflight(dir, pfOpts());
  assert.ok(r.warnings.some((w) => /pending executor decisions not read/.test(w)), r.warnings.join());
});

// ---- E25 piece 1: warning for the release workflow rule ----
const WF_RULE = 'Workflow(productivity-tools:release-workflow)';
const WF_WARNING = 'release workflow: no permission rule covers it; a run launched by this skill needs no rule, which is only needed to launch the workflow outside this skill (for example claude -p); to allow that, add to permissions.allow in .claude/settings.local.json: ' + WF_RULE;
const WS = (...allow) => ({ permissions: { allow } });
const wfWarnings = (r) => r.warnings.filter((w) => w.startsWith('release workflow:'));
const writeSettings = (dir, name, obj) => { mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, name), JSON.stringify(obj)); };

test('E25 AC1: workflowRuleCovered accepts only the exact rule or bare Workflow', () => {
  assert.equal(releaseWorkflowRule(), WF_RULE);
  assert.equal(workflowRuleCovered([WS(WF_RULE)]), true);
  assert.equal(workflowRuleCovered([WS('Workflow')]), true);
  assert.equal(workflowRuleCovered([null, WS('Bash'), WS('Workflow')]), true);
  assert.equal(workflowRuleCovered([WS('Bash'), null, WS('x', WF_RULE)]), true);
  for (const list of [[], [WS('Workflow(*)')], [WS('Workflow(productivity-tools:roadmap-release)')], [WS('Bash')], [null], [{}],
    [{ permissions: {} }], [{ permissions: { allow: 'Workflow' } }]]) {
    assert.equal(workflowRuleCovered(list), false, JSON.stringify(list));
  }
});

test('E25 AC1: without a covering rule the warning carries the exact rule and missingRules does not', () => {
  const { dir } = repoWithRoadmap(true);
  const home = mkdtempSync(join(tmpdir(), 'home-'));
  const r = runPreflight(dir, { home, ref: 'rel' });
  assert.deepEqual(r.errors, []);
  assert.deepEqual(wfWarnings(r), [WF_WARNING]);
  assert.ok(!r.missingRules.includes(WF_RULE));
  assert.ok(!r.missingRules.some((x) => x.startsWith('Workflow')));
});

test('E25 AC1: with the rule in any of the three settings, or bare Workflow, no warning', () => {
  const home = mkdtempSync(join(tmpdir(), 'home-'));
  const check = (setup) => {
    const { root, dir } = repoWithRoadmap(true);
    const h = mkdtempSync(join(tmpdir(), 'home-'));
    const cfg = mkdtempSync(join(tmpdir(), 'cc-'));
    const opts = setup({ root, home: h, cfg });
    return wfWarnings(runPreflight(dir, { home: h, ref: 'rel', ...opts }));
  };
  assert.deepEqual(check(({ home: h }) => { writeSettings(join(h, '.claude'), 'settings.json', WS(WF_RULE)); }), []);
  assert.deepEqual(check(({ cfg }) => { writeSettings(cfg, 'settings.json', WS(WF_RULE)); return { configDir: cfg }; }), []);
  assert.deepEqual(check(({ root }) => { writeSettings(join(root, '.claude'), 'settings.json', WS(WF_RULE)); }), []);
  assert.deepEqual(check(({ root }) => { writeSettings(join(root, '.claude'), 'settings.local.json', WS(WF_RULE)); }), []);
  assert.deepEqual(check(({ root }) => { writeSettings(join(root, '.claude'), 'settings.local.json', WS('Workflow')); }), []);
  assert.ok(home);
});

test('E25 AC1: Workflow(*) does not cover, so the warning appears', () => {
  const { dir } = repoWithRoadmap(true);
  const home = mkdtempSync(join(tmpdir(), 'home-'));
  writeSettings(join(home, '.claude'), 'settings.json', WS('Workflow(*)'));
  assert.deepEqual(wfWarnings(runPreflight(dir, { home, ref: 'rel' })), [WF_WARNING]);
});

test('E25 AC1: unreadable or malformed settings count as not covered, without throwing', () => {
  const { root, dir } = repoWithRoadmap(true);
  const home = mkdtempSync(join(tmpdir(), 'home-'));
  mkdirSync(join(root, '.claude'), { recursive: true });
  writeFileSync(join(root, '.claude', 'settings.json'), '{ not json');
  writeSettings(join(root, '.claude'), 'settings.local.json', { permissions: { allow: 'Workflow' } });
  assert.deepEqual(wfWarnings(runPreflight(dir, { home, ref: 'rel' })), [WF_WARNING]);
});

test('E25 AC1: with errors the warning is not computed', () => {
  const { root, dir } = repoWithRoadmap(false);
  const home = mkdtempSync(join(tmpdir(), 'home-'));
  const git = (...a) => execFileSync('git', ['-c', 'user.email=a@b', '-c', 'user.name=t', ...a], { cwd: root, stdio: 'ignore' });
  git('checkout', '-q', 'rel');
  writeFileSync(join(dir, 'release.config.json'), JSON.stringify({ projectContext: '', install: '' }));
  git('add', '.'); git('commit', '-qm', 'bad cfg');
  git('checkout', '-q', 'main');
  const r = runPreflight(dir, { home, ref: 'rel' });
  assert.ok(r.errors.length > 0);
  assert.deepEqual(wfWarnings(r), []);
});

test('E25 AC1: RELEASE_WORKFLOW starts with the plugin.json name', () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const { name } = JSON.parse(readFileSync(join(here, '../../../.claude-plugin/plugin.json'), 'utf8'));
  assert.equal(RELEASE_WORKFLOW, `${name}:release-workflow`);
});

// ---- E8 T10: declared permissions (DEC-313) and the new workflow rule warning (DEC-283) ----
const PF_CLI = join(dirname(fileURLToPath(import.meta.url)), 'preflight.mjs');
const cliJson = (dir, ...extra) => {
  const r = spawnSync(process.execPath, [PF_CLI, dir, '--ref', 'rel', ...extra], { encoding: 'utf8', env: { ...process.env, HOME: mkdtempSync(join(tmpdir(), 'home-')), USERPROFILE: mkdtempSync(join(tmpdir(), 'home-')) } });
  return JSON.parse(r.stdout);
};

test('--declare-permissions is returned as permissionsDeclared', () => {
  const { dir } = repoWithRoadmap(true);
  assert.equal(cliJson(dir, '--declare-permissions', 'granted by managed settings').permissionsDeclared, 'granted by managed settings');
});

test('without the flag permissionsDeclared is null', () => {
  const { dir } = repoWithRoadmap(true);
  assert.equal(cliJson(dir).permissionsDeclared, null);
  assert.equal(cliJson(dir, '--declare-permissions', '').permissionsDeclared, null);
  assert.equal(runPreflight(dir, { home: mkdtempSync(join(tmpdir(), 'home-')), ref: 'rel' }).permissionsDeclared, null);
  assert.equal(runPreflight(dir, { home: mkdtempSync(join(tmpdir(), 'home-')), ref: 'rel', declarePermissions: 'x' }).permissionsDeclared, 'x');
});

test('the workflow rule warning says the skill launch needs no rule', () => {
  const { dir } = repoWithRoadmap(true);
  const [w] = wfWarnings(runPreflight(dir, { home: mkdtempSync(join(tmpdir(), 'home-')), ref: 'rel' }));
  assert.match(w, /launched by this skill/i);
  assert.match(w, /outside (this|the) skill/i);
  assert.doesNotMatch(w, /claude -p[^.]*denied/);
});

test('E29: validateReleaseConfig accepts only taskReview.restricted and refuses taskReview.single with the removal message', () => {
  const REMOVED = 'taskReview.single was removed: the per-task review always runs the spec and quality loops; delete the key from release.config.json';
  assert.deepEqual(validateReleaseConfig(good()), []);
  for (const tr of [{}, { restricted: true }, { restricted: false }]) {
    assert.deepEqual(validateReleaseConfig({ ...good(), taskReview: tr }), [], JSON.stringify(tr));
  }
  for (const bad of [{ single: true }, { single: false }, { single: 'true' }, { restricted: true, single: true }]) {
    assert.deepEqual(validateReleaseConfig({ ...good(), taskReview: bad }), [REMOVED], JSON.stringify(bad));
  }
  for (const bad of [true, [], { restricted: 'yes' }]) {
    assert.ok(validateReleaseConfig({ ...good(), taskReview: bad }).some((e) => /taskReview/.test(e)), JSON.stringify(bad));
  }
  for (const [bad, key] of [[{ other: true }, 'other'], [{ restricted: true, foo: 1 }, 'foo']]) {
    const errs = validateReleaseConfig({ ...good(), taskReview: bad });
    assert.ok(errs.some((e) => e.includes(`taskReview.${key}`) && e.includes('only taskReview.restricted')), JSON.stringify(bad));
    assert.ok(!errs.some((e) => e.includes('taskReview.single')), JSON.stringify(bad));
  }
});

test('E21: the review-package.mjs rule is required only with taskReview.restricted === true, from the plugin root', () => {
  const run = (taskReview) => {
    const { dir } = rmRepo('spec');
    writeFileSync(join(dir, 'release.config.json'), JSON.stringify({ ...good(), locks: [], gates: [{ name: 'lint', cmd: 'npm run lint', kind: 'exit' }], ...(taskReview === undefined ? {} : { taskReview }) }));
    const home = mkdtempSync(join(tmpdir(), 'home-'));
    const cfgDir = mkdtempSync(join(tmpdir(), 'cfg-'));
    return runPreflight(dir, { home, configDir: cfgDir });
  };
  const rule = scriptRule('review-package.mjs');
  const off = run(undefined);
  assert.deepEqual(off.errors, []);
  assert.ok(!off.missingRules.includes(rule), off.missingRules.join());
  assert.ok(!run({ restricted: false }).missingRules.includes(rule));
  const on = run({ restricted: true });
  assert.deepEqual(on.errors, []);
  assert.ok(on.missingRules.includes(rule), on.missingRules.join());
  assert.ok(on.missingRules.includes('Bash(node *roadmap.mjs" *)'));
  const pluginRoot = dirname(dirname(dirname(dirname(trackerCliPath().path))));
  const cmds = requiredCommands({ gates: [], install: '' }, { scripts: [{ name: 'review-package.mjs', path: pluginRoot + '/scripts/review-package.mjs' }] });
  assert.deepEqual(cmds[rule], ['node "' + pluginRoot + '/scripts/review-package.mjs" status']);
  assert.ok(existsSync(pluginRoot + '/scripts/review-package.mjs'));
});

test('E23: the run-record.mjs rule is always required, from the plugin root', () => {
  const { dir } = rmRepo('spec');
  writeFileSync(join(dir, 'release.config.json'), JSON.stringify({ ...good(), locks: [], gates: [{ name: 'lint', cmd: 'npm run lint', kind: 'exit' }] }));
  const home = mkdtempSync(join(tmpdir(), 'home-'));
  const cfgDir = mkdtempSync(join(tmpdir(), 'cfg-'));
  const res = runPreflight(dir, { home, configDir: cfgDir });
  const rule = scriptRule('run-record.mjs');
  assert.deepEqual(res.errors, []);
  assert.ok(res.missingRules.includes(rule), res.missingRules.join());
  const pluginRoot = dirname(dirname(dirname(dirname(trackerCliPath().path))));
  const cmds = requiredCommands({ gates: [], install: '' }, { scripts: [{ name: 'run-record.mjs', path: pluginRoot + '/scripts/run-record.mjs' }] });
  assert.deepEqual(cmds[rule], ['node "' + pluginRoot + '/scripts/run-record.mjs" status']);
  assert.ok(existsSync(pluginRoot + '/scripts/run-record.mjs'));
});

// ---- E10 T2: discover ----
const DISC_FILES = ['roadmap.config.json', 'strategy.md', 'state.md', 'decisions.md', 'README.md', 'log.md', 'critical-path.md', 'sources.md', 'requirements.md'];
const DISC_ROADMAP = 'docs/plans/roadmap-x';
const PREFLIGHT = join(dirname(fileURLToPath(import.meta.url)), 'preflight.mjs');

// Repo with the valid fixture as the roadmap folder, committed on main; `edit(name, text)` may rewrite a file before the commit.
function discRepo(edit = (name, text) => text) {
  const root = mkdtempSync(join(tmpdir(), 'pfdisc-'));
  git(root, 'init', '-q', '-b', 'main');
  const dir = join(root, 'docs', 'plans', 'roadmap-x');
  mkdirSync(dir, { recursive: true });
  for (const f of DISC_FILES) writeFileSync(join(dir, f), edit(f, readFileSync(join(FIXTURE_VALID, f), 'utf8').replace(/\r\n/g, '\n')));
  git(root, 'add', '.');
  git(root, 'commit', '-q', '-m', 'base');
  return { root, dir };
}
const disc = (root, extra = {}) => discoverRoadmap({ repo: root, roadmap: DISC_ROADMAP, prefix: 'pf-', today: '2026-01-05', ...extra });
const panelEdit = (rows) => (name, text) => (name === 'state.md' ? text.replace(/^\| E1 \|.*\n\| E2 \|.*\n\| E3 \|.*$/m, rows.join('\n')) : text);
const discCli = (...args) => spawnSync(process.execPath, [PREFLIGHT, 'discover', ...args], { encoding: 'utf8' });

test('E10 AC1: discoverRoadmap over the valid fixture matches the checker', () => {
  const { root } = discRepo();
  const data = disc(root);
  const checker = parseRoadmap(loadRoadmap(FIXTURE_VALID));
  assert.deepEqual(data.cards.map((c) => c.id), checker.cards.map((c) => c.id));
  assert.deepEqual(data.cards.map((c) => c.deps), checker.cards.map((c) => c.depends));
  assert.deepEqual(data.cards.map((c) => c.status), checker.blocks.state.panel.rows.map((r) => r[1]));
  assert.deepEqual(data.blockers.map((b) => [b.id, b.text]), checker.blocks.state.blockers.rows.map((r) => [r[0], r[1]]));
  assert.equal(data.cards[0].phase, 'skeleton');
  assert.equal(data.cards[1].title, checker.cards[1].body.match(/^###\s+\S+\s+--\s+(.*)$/m)[1].trim());
  assert.equal(data.roadmapDir, 'docs/plans/roadmap-x/');
  assert.equal(data.strategy, 'docs/plans/roadmap-x/strategy.md');
  assert.equal(data.checker, 'docs/plans/roadmap-x/check-roadmap.mjs');
  assert.equal(data.checkerExists, false);
  assert.equal(data.roadmapSlug, 'x');
  assert.equal(data.integrationBranch, 'main');
  assert.equal(data.releaseBranch, 'release/sample');
  assert.deepEqual(data.integratedStatuses, ['integrated', 'released', 'measured']);
  assert.equal(data.deliverableStatuses.length, 10);
  assert.equal(data.language, 'en');
  assert.equal(data.cellChars, 300);
  assert.ok('checkerSummary' in data);
});

test('E10 AC1: today is --today when given and the local date otherwise (C5)', () => {
  const { root } = discRepo();
  assert.equal(disc(root, { today: '2030-02-03' }).today, '2030-02-03');
  const d = new Date();
  const local = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  assert.equal(disc(root, { today: undefined }).today, local);
});

test('E10 AC1: without --ref the target is the releaseBranch, or integracao/<slug> when it is empty', () => {
  const { root } = discRepo();
  const withRel = disc(root);
  assert.equal(withRel.target, 'release/sample');
  assert.equal(withRel.targetExists, false);
  const bare = discRepo((n, t) => (n === 'roadmap.config.json' ? t.replace('"releaseBranch": "release/sample",', '"releaseBranch": "",') : t));
  const d = disc(bare.root);
  assert.equal(d.target, 'integracao/x');
  assert.equal(d.releaseBranch, '');
  assert.equal(disc(bare.root, { ref: 'custom' }).target, 'custom');
});

test('E10 AC1: mergeFound, mergeSha of 40 characters and a reverted merge', () => {
  const { root } = discRepo();
  git(root, 'checkout', '-q', '-b', 'rel');
  git(root, 'commit', '-q', '--allow-empty', '-m', 'merge: E1 in rel');
  let d = disc(root, { ref: 'rel' });
  const e1 = d.cards.find((c) => c.id === 'E1');
  assert.equal(e1.mergeFound, true);
  assert.equal(e1.onTarget, true);
  assert.match(e1.mergeSha, /^[0-9a-f]{40}$/);
  assert.equal(e1.mergeSha, git(root, 'rev-parse', 'HEAD').trim());
  assert.equal(d.cards.find((c) => c.id === 'E2').mergeFound, false);
  git(root, 'commit', '-q', '--allow-empty', '-m', 'Revert "merge: E1 in rel"');
  d = disc(root, { ref: 'rel' });
  const r1 = d.cards.find((c) => c.id === 'E1');
  assert.equal(r1.mergeFound, false);
  assert.equal(r1.onTarget, false);
  assert.equal(d.targetExists, true);
  assert.equal(d.readFrom, 'rel');
});

test('pos-2.15.0 E142: only merge: <id> in <target> counts, never the merges of an older roadmap', () => {
  const { root } = discRepo();
  git(root, 'checkout', '-q', '-b', 'rel');
  git(root, 'commit', '-q', '--allow-empty', '-m', 'merge: E1 in release/old');
  git(root, 'commit', '-q', '--allow-empty', '-m', 'merge: E1 integrate it');
  const e1 = (ref) => disc(root, { ref }).cards.find((c) => c.id === 'E1');
  assert.equal(e1('rel').mergeFound, false);
  assert.equal(e1('rel').onTarget, false);
  git(root, 'commit', '-q', '--allow-empty', '-m', 'merge: E1 in rel');
  assert.equal(e1('rel').mergeFound, true);
  assert.equal(e1('rel').mergeSha, git(root, 'rev-parse', 'HEAD').trim());
  // Boundary: rel is a prefix of rel2, whose history carries the merge of rel.
  git(root, 'branch', 'rel2', 'rel');
  assert.equal(e1('rel2').mergeFound, false);
  git(root, 'commit', '-q', '--allow-empty', '-m', 'Revert "merge: E1 in rel"');
  assert.equal(e1('rel').mergeFound, false);
});

// ---- E154: merges from before the roadmap folder do not count ----
const emptyCommit = (root, subject) => {
  git(root, 'commit', '-q', '--allow-empty', '-m', subject);
  return headOf(root, 'HEAD');
};
const commitAll = (root, message) => {
  git(root, 'add', '.');
  git(root, 'commit', '-q', '-m', message);
  return headOf(root, 'HEAD');
};
// Writes the valid fixture as docs/plans/<name>, without committing it.
const writeRoadmap = (root, name = 'roadmap-x', edit = (file, text) => text) => {
  const dir = join(root, 'docs', 'plans', name);
  mkdirSync(dir, { recursive: true });
  for (const f of DISC_FILES) writeFileSync(join(dir, f), edit(f, readFileSync(join(FIXTURE_VALID, f), 'utf8').replace(/\r\n/g, '\n')));
  return dir;
};
// Repo without any roadmap folder, on branch rel.
const bareRelRepo = () => {
  const root = mkdtempSync(join(tmpdir(), 'pfstart-'));
  git(root, 'init', '-q', '-b', 'main');
  git(root, 'commit', '-q', '--allow-empty', '-m', 'base');
  git(root, 'checkout', '-q', '-b', 'rel');
  return root;
};
// An older roadmap folder and its merge of E1, then docs/plans/roadmap-x created as a copy of it.
const copiedRoadmapRepo = () => {
  const root = bareRelRepo();
  writeRoadmap(root, 'roadmap-old');
  commitAll(root, 'old roadmap');
  const old = emptyCommit(root, 'merge: E1 in rel');
  writeRoadmap(root);
  const copy = commitAll(root, 'new roadmap');
  return { root, old, copy };
};
const relE1 = (root) => disc(root, { ref: 'rel' }).cards.find((c) => c.id === 'E1');
const startOf = (root, ref = 'rel') => preflightModule.roadmapStartOf(root, ref, DISC_ROADMAP);

test('E154: a merge subject from before the roadmap folder existed is not this card\'s merge', () => {
  const root = bareRelRepo();
  const old = emptyCommit(root, 'merge: E1 in rel');
  writeRoadmap(root);
  commitAll(root, 'roadmap');
  const before = relE1(root);
  assert.equal(before.mergeFound, false);
  assert.equal(before.onTarget, false);
  assert.ok(before.onTargetEvidence.includes(old), before.onTargetEvidence);
  assert.ok(before.onTargetEvidence.includes('is older than the roadmap folder and does not count'), before.onTargetEvidence);
  const fresh = emptyCommit(root, 'merge: E1 in rel');
  const after = relE1(root);
  assert.equal(after.mergeFound, true);
  assert.equal(after.mergeSha, fresh);
});

test('E168 A11: an ignored merge of a card that is not on the target is also a warning', () => {
  const root = bareRelRepo();
  const old = emptyCommit(root, 'merge: E1 in rel');
  writeRoadmap(root);
  commitAll(root, 'roadmap');
  const lines = (d) => d.warnings.filter((w) => w.includes(old));
  const [line, ...more] = lines(disc(root, { ref: 'rel' }));
  assert.ok(line, 'no warning cites the ignored merge');
  assert.deepEqual(more, []);
  assert.match(line, /\bE1\b/);
  assert.match(line, /older than the roadmap folder/);
  emptyCommit(root, 'merge: E1 in rel');
  assert.deepEqual(lines(disc(root, { ref: 'rel' })), []);
});

test('E154: a roadmap config copied from an older roadmap does not move the start back', () => {
  const { root, old } = copiedRoadmapRepo();
  const e1 = relE1(root);
  assert.equal(e1.mergeFound, false);
  assert.equal(e1.onTarget, false);
  assert.ok(e1.onTargetEvidence.includes(old), e1.onTargetEvidence);
});

test('E154 side branch: the start is the merge that brought the folder to the target', () => {
  const root = bareRelRepo();
  git(root, 'checkout', '-q', '-b', 'side');
  writeRoadmap(root);
  commitAll(root, 'roadmap');
  git(root, 'checkout', '-q', 'rel');
  emptyCommit(root, 'merge: E1 in rel');
  git(root, 'merge', '-q', '--no-ff', '-m', 'bring the roadmap', 'side');
  assert.equal(startOf(root), headOf(root, 'rel'));
  assert.equal(relE1(root).mergeFound, false);
  const fresh = emptyCommit(root, 'merge: E1 in rel');
  assert.equal(relE1(root).mergeSha, fresh);
});

test('E154 renamed folder: a merge between the creation and the rename counts', () => {
  const root = bareRelRepo();
  writeRoadmap(root, 'roadmap-before');
  const created = commitAll(root, 'roadmap');
  const merged = emptyCommit(root, 'merge: E1 in rel');
  git(root, 'mv', 'docs/plans/roadmap-before', DISC_ROADMAP);
  git(root, 'commit', '-q', '-m', 'rename the roadmap');
  assert.equal(startOf(root), created);
  const e1 = relE1(root);
  assert.equal(e1.mergeFound, true);
  assert.equal(e1.mergeSha, merged);
});

test('E154 panel: an integrated cell with an ancestor merge commit still puts the card on the target', () => {
  const root = bareRelRepo();
  const old = emptyCommit(root, 'merge: E1 in rel');
  const rows = panelEdit([`| E1 | integrated | \`${old}\` | - |`, '| E2 | executing | - | - |', '| E3 | discarded | - | - |']);
  writeRoadmap(root, 'roadmap-x', (name, text) => (name === 'roadmap.config.json' ? text.replace('"integrationBranch": "main",', '"integrationBranch": "",') : rows(name, text)));
  commitAll(root, 'roadmap');
  const e1 = relE1(root);
  assert.equal(e1.mergeFound, false);
  assert.equal(e1.onTarget, true);
  assert.equal(e1.onTargetEvidence, `code segment integrated and ${old} is an ancestor of rel`);
});

test('E154 shallow: a shallow clone has no start commit', () => {
  const { root } = discRepo();
  emptyCommit(root, 'later');
  assert.equal(startOf(root, 'main'), headOf(root, 'main~1'));
  const clone = join(mkdtempSync(join(tmpdir(), 'pfshallow-')), 'clone');
  git(root, 'clone', '-q', '--depth', '1', pathToFileURL(root).href, clone);
  assert.equal(startOf(clone, 'main'), '');
});

test('E154 git config: log.follow and log.showRoot of the user do not change the start', () => {
  const hostile = (root) => {
    git(root, 'config', 'log.follow', 'true');
    git(root, 'config', 'log.showRoot', 'false');
  };
  const { root } = discRepo();
  hostile(root);
  assert.equal(startOf(root, 'main'), headOf(root, 'main'));
  const copied = copiedRoadmapRepo();
  hostile(copied.root);
  assert.equal(startOf(copied.root), copied.copy);
});

// The folder only in the working tree, on a target that already has a merge of E1.
const uncommittedRoadmapRepo = () => {
  const root = bareRelRepo();
  emptyCommit(root, 'merge: E1 in rel');
  return { root, dir: writeRoadmap(root) };
};
const NO_START = 'merge discovery is not limited to this roadmap';
const noStartWarnings = (dir, extra = {}) => {
  const r = runPreflight(dir, pfOpts({ probe: fakeProbe(), ...extra }));
  assert.deepEqual(r.errors, []); // an error would skip the block that warns
  return r.warnings.filter((w) => w.startsWith(NO_START));
};

test('E154 no start: without a start commit the old merge counts and runPreflight warns once', () => {
  const { root, dir } = uncommittedRoadmapRepo();
  assert.equal(relE1(root).mergeFound, true);
  assert.deepEqual(noStartWarnings(dir, { ref: 'rel' }), [
    `${NO_START}: no first-parent commit of rel adds docs/plans/roadmap-x/roadmap.config.json (folder not committed there, or shallow clone), so a merge: <id> in rel of an older roadmap with the same id counts`,
  ]);
});

test('E154 no start: no warning without ref, with a missing ref, or with the folder committed on the target', () => {
  const { root, dir } = uncommittedRoadmapRepo();
  assert.deepEqual(noStartWarnings(dir), []);
  assert.deepEqual(noStartWarnings(dir, { ref: 'missing' }), []);
  commitAll(root, 'roadmap');
  assert.deepEqual(noStartWarnings(dir, { ref: 'rel' }), []);
});

test('E10 AC1: onTarget by the integrated code segment, never by the delivery branch or several pieces', () => {
  const rows = ['| E1 | integrated | - | - |', '| E2 | piece 1: integrated; piece 2: plan | - | - |', '| E3 | executing | - | - |'];
  const { root } = discRepo(panelEdit(rows));
  git(root, 'branch', 'pf-E3');
  git(root, 'branch', 'rel');
  const d = disc(root, { ref: 'rel' });
  const by = Object.fromEntries(d.cards.map((c) => [c.id, c]));
  assert.equal(by.E1.onTarget, true);
  assert.equal(by.E1.mergeFound, false);
  assert.ok(by.E1.onTargetEvidence);
  assert.equal(by.E2.onTarget, false);
  assert.equal(by.E3.onTarget, false);
  git(root, 'merge-base', '--is-ancestor', 'pf-E3', 'rel');
  const noTarget = disc(root, { ref: 'does-not-exist' });
  assert.equal(noTarget.targetExists, false);
  assert.equal(noTarget.cards.find((c) => c.id === 'E1').onTarget, true);
});

test('E46 AC1: onTargetEvidence names why there is no code segment without repeating the cell', () => {
  const rows = ['| E1 |  | - | - |', '| E2 | piece 1: done; piece 2: plan | - | - |', '| E3 | spec: done | - | - |'];
  const { root } = discRepo(panelEdit(rows));
  const d = disc(root);
  const by = Object.fromEntries(d.cards.map((c) => [c.id, c]));
  assert.equal(by.E1.onTargetEvidence, 'no status on the panel');
  assert.equal(by.E2.onTargetEvidence, 'status without a code segment (several pieces)');
  assert.equal(by.E3.onTargetEvidence, 'status without a code segment');
});

test('E10 AC1: data has no wtRoot, pendingDecisions is a list, and the always-present fields are there', () => {
  const { root } = pendingRepo();
  const d = disc(root, { ref: 'alvo' });
  assert.ok(!('wtRoot' in d));
  assert.ok(Array.isArray(d.pendingDecisions));
  assert.deepEqual(d.pendingDecisions.map((p) => p.id), ['DEC-002']);
  for (const f of ['repo', 'today', 'roadmapDir', 'roadmapSlug', 'strategy', 'checker', 'checkerExists', 'integrationBranch', 'releaseBranch', 'target', 'targetExists', 'readFrom', 'deliverableStatuses', 'integratedStatuses', 'discardedStatus', 'blockedStatus', 'language', 'cards', 'blockers', 'donot', 'pendingDecisions', 'mergePush']) assert.ok(f in d, f);
  for (const c of d.cards) for (const f of ['id', 'title', 'phase', 'track', 'priority', 'deps', 'reqs', 'critical', 'criticalMissing', 'status', 'mergeCommit', 'mergeFound', 'mergeSha', 'onTarget', 'onTargetEvidence', 'acceptance', 'acceptanceOmitted']) assert.ok(f in c, `${c.id}.${f}`);
  assert.equal(d.readFrom, 'alvo');
  assert.deepEqual(disc(root).pendingDecisions, []);
});

// E88: the fixture repo with mergePushDecision = key (omitted when undefined) and the given decision rows [id, text, status].
const FIXED_SENTENCE = 'the report keeps the fixed merge and push sentence';
function mergeRepo(key, rows) {
  const row = ([id, text, status]) => `| ${id} | 2026-01-02 | E2 | ${text} | - | - | - | SRC-01 | ${status} |`;
  const repo = discRepo((name, text) => {
    if (name === 'roadmap.config.json' && key !== undefined) return JSON.stringify({ ...JSON.parse(text), mergePushDecision: key });
    if (name === 'decisions.md' && rows) return text.replace(/^\| DEC-001 \|.*$/m, rows.map(row).join('\n'));
    return text;
  });
  writeFileSync(join(repo.dir, 'release.config.json'), JSON.stringify({ ...good(), locks: [], gates: [{ name: 'lint', cmd: 'npm run lint', kind: 'exit' }] }));
  return repo;
}
const mergeWarnings = (dir) => {
  const r = runPreflight(dir, { home: mkdtempSync(join(tmpdir(), 'home-')), configDir: mkdtempSync(join(tmpdir(), 'cfg-')) });
  assert.deepEqual(r.errors, []);
  return r.warnings.filter((w) => w.startsWith('mergePushDecision'));
};

test('E88 AC2: discover gives the decision named by mergePushDecision as "<id>: <text>"', () => {
  const { root, dir } = mergeRepo('DEC-001');
  assert.equal(disc(root).mergePush, 'DEC-001: Sharing ships in piece 2, after editing');
  assert.deepEqual(mergeWarnings(dir), []);
});

test('E88 C2: a superseded mergePushDecision follows to the decision in force', () => {
  const { root, dir } = mergeRepo('DEC-001', [['DEC-001', 'Owner merges', 'superseded by DEC-002'], ['DEC-002', 'The delegate pushes', 'superseded by DEC-003'], ['DEC-003', 'The delegate merges and pushes', 'in-force']]);
  assert.equal(disc(root).mergePush, 'DEC-003: The delegate merges and pushes');
  assert.deepEqual(mergeWarnings(dir), []);
});

test('E88 C3: an absent, pending, malformed or cyclic mergePushDecision gives an empty mergePush and a warning', () => {
  const cases = [
    ['DEC-009', undefined],
    ['DEC-001', [['DEC-001', 'Owner merges', 'pending']]],
    ['the owner', undefined],
    ['DEC-001', [['DEC-001', 'a', 'superseded by DEC-002'], ['DEC-002', 'b', 'superseded by DEC-001']]],
  ];
  for (const [key, rows] of cases) {
    const { root, dir } = mergeRepo(key, rows);
    assert.equal(disc(root).mergePush, '', key);
    assert.deepEqual(mergeWarnings(dir), [`mergePushDecision ${key} has no decision in force on the roadmap: ${FIXED_SENTENCE}`]);
  }
});

test('E88 AC2: without mergePushDecision mergePush is empty with no warning', () => {
  const { root, dir } = mergeRepo(undefined);
  assert.equal(disc(root).mergePush, '');
  assert.deepEqual(mergeWarnings(dir), []);
});

test('E10 R12: acceptance is empty with acceptanceOmitted for an integrated or discarded card only', () => {
  const rows = ['| E1 | integrated | - | - |', '| E2 | discarded | - | - |', '| E3 | executing | - | - |'];
  const { root } = discRepo(panelEdit(rows));
  const by = Object.fromEntries(disc(root).cards.map((c) => [c.id, c]));
  for (const id of ['E1', 'E2']) { assert.deepEqual(by[id].acceptance, []); assert.equal(by[id].acceptanceOmitted, true); }
  assert.equal(by.E3.acceptanceOmitted, false);
  assert.ok(by.E3.acceptance.length > 0);
  assert.equal(by.E3.acceptance[0].id, 'AC1');
});

test('E10 AC1: the discover command prints { tool, nonce, digest, data } with a digest from canon and fnv1a', () => {
  const { root } = discRepo();
  const run = discCli('--repo', root, '--roadmap', DISC_ROADMAP, '--today', '2026-01-05', '--prefix', 'pf-', '--nonce', 'n-1');
  assert.equal(run.status, 0, run.stderr);
  const out = JSON.parse(run.stdout);
  assert.equal(out.tool, 'release-discovery');
  assert.equal(out.nonce, 'n-1');
  assert.equal(out.digest, fnv1a(JSON.stringify(canon({ nonce: out.nonce, data: out.data }))));
  assert.equal(out.data.cards.length, 3);
  const auto = discCli('--repo', root, '--prefix', 'pf-', '--nonce', 'n-2');
  assert.equal(auto.status, 0, auto.stderr);
  assert.equal(JSON.parse(auto.stdout).data.roadmapDir, 'docs/plans/roadmap-x/');
});

test('E10 AC1: discover exits 1 with { tool, error } without a roadmap folder, a readable strategy, or with several folders', () => {
  const empty = mkdtempSync(join(tmpdir(), 'pfdisc-'));
  git(empty, 'init', '-q', '-b', 'main');
  const none = discCli('--repo', empty, '--prefix', 'pf-', '--nonce', 'n');
  assert.equal(none.status, 1);
  const o = JSON.parse(none.stdout);
  assert.equal(o.tool, 'release-discovery');
  assert.ok(o.error);
  const { root } = discRepo();
  rmSync(join(root, 'docs', 'plans', 'roadmap-x', 'strategy.md'));
  const noStrat = discCli('--repo', root, '--prefix', 'pf-', '--nonce', 'n');
  assert.equal(noStrat.status, 1);
  assert.match(JSON.parse(noStrat.stdout).error, /strategy/);
  const two = discRepo();
  mkdirSync(join(two.root, 'docs', 'plans', 'roadmap-y'), { recursive: true });
  writeFileSync(join(two.root, 'docs', 'plans', 'roadmap-y', 'roadmap.config.json'), '{}');
  const many = discCli('--repo', two.root, '--prefix', 'pf-', '--nonce', 'n');
  assert.equal(many.status, 1);
  assert.match(JSON.parse(many.stdout).error, /roadmap-x/);
  assert.match(JSON.parse(many.stdout).error, /roadmap-y/);
});

// ---- E41 T9: discover --slice ----
const bigBlockers = (n) => (name, text) => (name === 'state.md'
  ? text.replace('|---|---|---|---|---|\n<!-- /roadmap:blockers -->', `|---|---|---|---|---|\n${Array.from({ length: n }, (_, i) => `| B${i + 1} | blocked by é ${'x'.repeat(200)} | E1 | 2026-01-01 | later |`).join('\n')}\n<!-- /roadmap:blockers -->`)
  : text);

test('E41 T9: discover --slice returns signed slices up to the byte cap that rejoin into the whole discovery', () => {
  const { root } = discRepo(bigBlockers(60));
  const args = ['--repo', root, '--roadmap', DISC_ROADMAP, '--today', '2026-01-05', '--prefix', 'pf-', '--nonce', 'n-s'];
  const whole = disc(root);
  const first = discCli(...args, '--slice', '0');
  assert.equal(first.status, 0, first.stderr);
  const e0 = JSON.parse(first.stdout);
  assert.ok(e0.slices > 1, `slices ${e0.slices}`);
  const envs = [e0];
  for (let k = 1; k < e0.slices; k++) {
    const r = discCli(...args, '--slice', String(k));
    assert.equal(r.status, 0, r.stderr);
    envs.push(JSON.parse(r.stdout));
  }
  envs.forEach((e, k) => {
    assert.ok(utf8Length(JSON.stringify(e)) <= SLICE_BYTES);
    assert.deepEqual(checkSlice(e, { tool: 'release-discovery', command: 'discover', nonce: 'n-s', slice: k }), { ok: true, why: null });
  });
  const joined = joinSlices(envs);
  assert.equal(joined.ok, true, joined.why);
  const got = JSON.parse(joined.text);
  // runToken is new on every call, so compare everything else
  const { runToken: _a, ...g } = got;
  const { runToken: _b, ...w } = JSON.parse(JSON.stringify(canon(whole)));
  assert.deepEqual(g, w);
  assert.equal(discCli(...args, '--slice', String(e0.slices)).status, 1);
  assert.equal(discCli(...args, '--slice', '-1').status, 2);
});

test('E41 T9: every disc.<field> read by the workflow exists in the rejoined discovery', () => {
  const { root } = discRepo();
  const wf = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'workflow', 'roadmap-release.js'), 'utf8');
  const fields = new Set([...wf.matchAll(/\bdisc\.([A-Za-z_]\w*)/g)].map((m) => m[1]));
  const r = discCli('--repo', root, '--roadmap', DISC_ROADMAP, '--today', '2026-01-05', '--prefix', 'pf-', '--nonce', 'n-f', '--slice', '0');
  assert.equal(r.status, 0, r.stderr);
  const e = JSON.parse(r.stdout);
  const envs = [e];
  for (let k = 1; k < e.slices; k++) envs.push(JSON.parse(discCli('--repo', root, '--roadmap', DISC_ROADMAP, '--today', '2026-01-05', '--prefix', 'pf-', '--nonce', 'n-f', '--slice', String(k)).stdout));
  const data = JSON.parse(joinSlices(envs).text);
  const writtenByWorkflow = new Set(['pages', 'cardCount', 'donotHolds']);
  for (const f of fields) if (!writtenByWorkflow.has(f)) assert.ok(f in data, `disc.${f} missing`);
});

test('E103: discover --page is refused as a bad argument with exit 2', () => {
  const { root } = discRepo();
  const r = discCli('--repo', root, '--roadmap', DISC_ROADMAP, '--prefix', 'pf-', '--nonce', 'n', '--page', '0');
  assert.equal(r.status, 2, r.stdout + r.stderr);
  const o = JSON.parse(r.stdout);
  assert.equal(o.tool, 'release-discovery');
  assert.match(o.error, /bad argument: --page/);
});

// ---- E45 T2: the branch changes during the discovery ----
const sliceArgs = (root, nonce) => ['--repo', root, '--roadmap', DISC_ROADMAP, '--today', '2026-01-05', '--prefix', 'pf-', '--nonce', nonce];
// Every envelope of one read, each one inside the byte cap and signed (the extra `at` header included).
function readAllSlices(root, nonce) {
  const envs = [];
  do {
    const k = envs.length;
    const r = discCli(...sliceArgs(root, nonce), '--slice', String(k));
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const e = JSON.parse(r.stdout);
    assert.ok(utf8Length(JSON.stringify(e)) <= SLICE_BYTES);
    assert.deepEqual(checkSlice(e, { tool: 'release-discovery', command: 'discover', nonce, slice: k }), { ok: true, why: null });
    envs.push(e);
  } while (envs.length < envs[0].slices);
  return envs;
}
function sliceError(root, nonce, k) {
  const r = discCli(...sliceArgs(root, nonce), '--slice', String(k));
  assert.equal(r.status, 1, r.stdout + r.stderr);
  const o = JSON.parse(r.stdout);
  assert.deepEqual(Object.keys(o).sort(), ['error', 'tool']);
  assert.equal(o.tool, 'release-discovery');
  return o.error;
}
const headOf = (root, ref = 'main') => git(root, 'rev-parse', ref).trim();
const commitState = (root, edit, message) => {
  const path = join(root, 'docs', 'plans', 'roadmap-x', 'state.md');
  writeFileSync(path, edit(readFileSync(path, 'utf8')));
  git(root, 'commit', '-q', '-am', message);
};
const addBlockers = (from, n) => (text) => text.replace('<!-- /roadmap:blockers -->', `${Array.from({ length: n }, (_, i) => `| B${from + i} | added ${'y'.repeat(200)} | E1 | 2026-01-02 | later |`).join('\n')}\n<!-- /roadmap:blockers -->`);
const dropBlockers = (keep) => (text) => text.replace(/^\| B(\d+) \|.*\n/gm, (line, n) => (Number(n) <= keep ? line : ''));
const changedMsg = (ref, from, to) => `the branch ${ref} changed during the discovery (from ${from} (previous reflog entry) to ${to}); do not commit to it while roadmap-release runs, then run again`;
const nowAtMsg = (ref, to) => `the branch ${ref} changed during the discovery (now at ${to}; the SHA read first is in slice 0); do not commit to it while roadmap-release runs, then run again`;

test('E45 T2: discoverRoadmap fills seen.refs with the ref read and the merges ref, without repeating, and returns the same data', () => {
  const { root } = discRepo();
  const seen = {};
  const data = discoverRoadmap({ repo: root, roadmap: DISC_ROADMAP, prefix: 'pf-', today: '2026-01-05' }, seen);
  assert.equal(data.readFrom, 'main');
  assert.deepEqual(seen.refs, ['main']);
  assert.deepEqual(data, disc(root));
});

test('E45 T2 AC1: a commit that grows the discovery between slices names the branch and the SHA before and after', () => {
  const { root } = discRepo(bigBlockers(20));
  const before = headOf(root);
  const first = discCli(...sliceArgs(root, 'n-g'), '--slice', '0');
  assert.equal(first.status, 0, first.stderr);
  const e0 = JSON.parse(first.stdout);
  assert.deepEqual(e0.at, [{ ref: 'main', sha: before }]);
  commitState(root, addBlockers(21, 20), 'grow');
  const after = headOf(root);
  const envs = readAllSlices(root, 'n-g');
  assert.ok(envs.length > e0.slices, `${envs.length} > ${e0.slices}`);
  assert.deepEqual(envs[0].at, [{ ref: 'main', sha: after }]);
  assert.equal(sliceError(root, 'n-g', envs.length), changedMsg('main', before, after));
});

test('E45 T2 AC1: a commit that shrinks the discovery makes the last old slice report the SHA before and after (#4)', () => {
  const { root } = discRepo(bigBlockers(40));
  const before = headOf(root);
  const old = readAllSlices(root, 'n-r');
  commitState(root, dropBlockers(2), 'shrink');
  const after = headOf(root);
  assert.ok(readAllSlices(root, 'n-r').length < old.length);
  assert.equal(sliceError(root, 'n-r', old.length - 1), changedMsg('main', before, after));
});

test('E45 T2: a commit that keeps the slice count changes `at`, and the old slice 0 does not join the new ones', () => {
  const { root } = discRepo(bigBlockers(20));
  const old = readAllSlices(root, 'n-c');
  assert.ok(old.length > 1);
  commitState(root, (text) => text.replace('blocked by é', 'blocked BY é'), 'same size'); // a cell the discovery reads
  const now = readAllSlices(root, 'n-c');
  assert.equal(now.length, old.length);
  assert.deepEqual(now[0].at, [{ ref: 'main', sha: headOf(root) }]);
  assert.notDeepEqual(now[0].at, old[0].at);
  assert.deepEqual(joinSlices([old[0], ...now.slice(1)]), { ok: false, why: 'the slices come from different reads' });
});

test('E45 T2 C1: without a reflog the message gives the current SHA and says the SHA read first is in slice 0', () => {
  const { root } = discRepo(bigBlockers(20));
  git(root, 'config', 'core.logAllRefUpdates', 'false');
  rmSync(join(root, '.git', 'logs'), { recursive: true, force: true });
  const old = readAllSlices(root, 'n-n');
  commitState(root, dropBlockers(1), 'shrink');
  assert.ok(!existsSync(join(root, '.git', 'logs')));
  assert.equal(sliceError(root, 'n-n', old.length - 1), nowAtMsg('main', headOf(root)));
});

test('E45 T2: two refs (texts from the base, merges from the target) give one clause each, joined by ". "', () => {
  const { root } = discRepo();
  // the target exists but has no roadmap folder: the texts come from main, the merges from the target
  const tree = git(root, 'mktree').trim();
  const lone = git(root, 'commit-tree', tree, '-m', 'lone').trim();
  git(root, 'update-ref', '--create-reflog', 'refs/heads/release/sample', lone);
  const mainBefore = headOf(root);
  const [e0] = readAllSlices(root, 'n-2');
  assert.deepEqual(e0.at, [{ ref: 'main', sha: mainBefore }, { ref: 'release/sample', sha: lone }]);
  commitState(root, addBlockers(1, 1), 'main moves');
  const next = git(root, 'commit-tree', tree, '-p', lone, '-m', 'next').trim();
  git(root, 'update-ref', 'refs/heads/release/sample', next);
  const count = readAllSlices(root, 'n-2').length;
  assert.equal(sliceError(root, 'n-2', count), `${changedMsg('main', mainBefore, headOf(root))}. ${changedMsg('release/sample', lone, next)}`);
});

test('E45 T2 C2: a discovery read from the working tree has an empty `at` and asks not to edit or commit', () => {
  const { root } = discRepo((n, t) => (n === 'roadmap.config.json' ? t.replace(/"integrationBranch":\s*"main"/, '"integrationBranch": "no-such-branch"') : t));
  const seen = {};
  assert.equal(discoverRoadmap({ repo: root, roadmap: DISC_ROADMAP, prefix: 'pf-', today: '2026-01-05' }, seen).readFrom, 'working tree');
  assert.deepEqual(seen.refs, []);
  const envs = readAllSlices(root, 'n-w');
  for (const e of envs) assert.deepEqual(e.at, []);
  assert.equal(sliceError(root, 'n-w', envs.length), 'the discovery changed between slices (read from the working tree); do not edit or commit while roadmap-release runs, then run again');
});

// ---- E45 T3: divergent release.config.json between the target and the working tree ----
const divergence = (r) => r.warnings.filter((w) => w.startsWith('release.config.json on '));
const REF_CFG = () => ({ ...good(), generated: false });
const writeTreeCfg = (dir, cfg) => writeFileSync(join(dir, 'release.config.json'), typeof cfg === 'string' ? cfg : JSON.stringify(cfg));
const divergentCfg = () => {
  const { projectContext: _p, ...rest } = REF_CFG();
  return { ...rest, install: 'pnpm install', setup: 'make' };
};
const preflightRel = (dir, extra = {}) => runPreflight(dir, { home: mkdtempSync(join(tmpdir(), 'home-')), ref: 'rel', configDir: null, ...extra });
const DIVERGENT = 'release.config.json on rel differs from the working tree in: install, projectContext, setup; the one on rel applies';
const BEHIND = 'release.config.json on rel differs from the working tree in: install; the one on rel applies; rel is 2 commits behind main; fast-forward it to take the working-tree config';

// rel is a strict ancestor of main, 2 commits behind; the working tree (main) has another config.
function repoWithTargetBehind() {
  const repo = repoWithRoadmap(true);
  git(repo.root, 'merge', '-q', '--ff-only', 'rel');
  writeTreeCfg(repo.dir, { ...REF_CFG(), install: 'pnpm install' });
  git(repo.root, 'commit', '-qam', 'new install');
  git(repo.root, 'commit', '-qm', 'next', '--allow-empty');
  return repo;
}

test('E45 T3 AC2: a divergent config warns the sorted keys, also those of one side only, and a target ahead of the base gets no fast-forward hint (C4)', () => {
  const { dir } = repoWithRoadmap(true);
  writeTreeCfg(dir, divergentCfg());
  const r = preflightRel(dir, { base: 'main' });
  assert.deepEqual(divergence(r), [DIVERGENT]);
  assert.deepEqual(r.config, REF_CFG());
  assert.equal(r.generated, false);
  assert.deepEqual(r.errors, []);
});

test('E45 T3 C4: a base on the same commit as the target gets no fast-forward hint', () => {
  const { root, dir } = repoWithRoadmap(true);
  writeTreeCfg(dir, divergentCfg());
  git(root, 'branch', 'same', 'rel');
  for (const base of ['rel', 'same']) assert.deepEqual(divergence(preflightRel(dir, { base })), [DIVERGENT], base);
});

test('E45 T3: without a base, or with one that names no commit, the warning has no fast-forward hint', () => {
  const { dir } = repoWithTargetBehind();
  const line = BEHIND.slice(0, BEHIND.indexOf('; rel is '));
  assert.deepEqual(divergence(preflightRel(dir)), [line]);
  assert.deepEqual(divergence(preflightRel(dir, { base: 'no-such-branch' })), [line]);
});

test('E45 T3 C3: the same config with another key order gives no warning', () => {
  const { dir } = repoWithRoadmap(true);
  const reverse = (v) => (Array.isArray(v) ? v.map(reverse) : v !== null && typeof v === 'object' ? Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, reverse(x)])) : v);
  writeTreeCfg(dir, JSON.stringify(reverse(REF_CFG()), null, 2).replace(/\n/g, '\r\n'));
  assert.deepEqual(divergence(preflightRel(dir, { base: 'main' })), []);
});

test('E45 T3 C3: without a config in the working tree there is no warning', () => {
  const { dir } = repoWithRoadmap(true);
  assert.equal(existsSync(join(dir, 'release.config.json')), false);
  assert.deepEqual(divergence(preflightRel(dir, { base: 'main' })), []);
});

test('E45 T3: a working-tree config that is not a JSON object is not compared', () => {
  const { dir } = repoWithRoadmap(true);
  for (const text of ['{ broken', '[]', 'null', '"x"']) {
    writeTreeCfg(dir, text);
    const r = preflightRel(dir, { base: 'main' });
    assert.deepEqual(divergence(r), [], text);
    assert.deepEqual(r.errors, [], text);
  }
});

test('E45 T3 AC2: a target behind the base option gets the commit count and the fast-forward hint, and nothing moves', () => {
  const { root, dir } = repoWithTargetBehind();
  const before = git(root, 'rev-parse', 'rel', 'main');
  const r = preflightRel(dir, { base: 'main' });
  assert.deepEqual(divergence(r), [BEHIND]);
  assert.deepEqual(r.config, REF_CFG());
  assert.deepEqual(r.errors, []);
  assert.equal(git(root, 'rev-parse', 'rel', 'main'), before);
});

test('E45 T3 AC2: without the base option the base is the integrationBranch of the folder, and the option wins over it', () => {
  const { dir } = repoWithTargetBehind();
  writeFileSync(join(dir, 'roadmap.config.json'), JSON.stringify({ strategy: 's.md', integrationBranch: 'main' }));
  assert.deepEqual(divergence(preflightRel(dir)), [BEHIND]);
  assert.doesNotMatch(divergence(preflightRel(dir, { base: 'rel' }))[0], /fast-forward/);
});

test('E45 T3 AC2: the CLI accepts --base and cites it in the usage line', () => {
  const { dir } = repoWithTargetBehind();
  assert.deepEqual(divergence(cliJson(dir, '--base', 'main')), [BEHIND]);
  const usage = spawnSync(process.execPath, [PF_CLI], { encoding: 'utf8' });
  assert.equal(usage.status, 2);
  assert.match(usage.stderr, /\[--ref <target-branch>\] \[--base <base-branch>\]/);
});

// ---- missingDirs (DEC-719): wtRoot must be in permissions.additionalDirectories ----
import { missingDirs } from './preflight.mjs';
import { realpathSync } from 'node:fs';

const D = (...dirs) => ({ settings: { permissions: { additionalDirectories: dirs } }, base: '/repo' });

test('missingDirs: covered by the exact entry', () => {
  assert.deepEqual(missingDirs('/w/repo-wt', [D('/w/repo-wt')]), []);
});
test('missingDirs: covered by an ancestor entry', () => {
  assert.deepEqual(missingDirs('/w/repo-wt', [D('/w')]), []);
});
test('missingDirs: trailing slash/backslash and case on win32', () => {
  assert.deepEqual(missingDirs('D:/w/repo-wt', [D('d:\\W\\Repo-WT\\')], { platform: 'win32' }), []);
  assert.deepEqual(missingDirs('D:/w/repo-wt', [D('D:/w/repo-wt/')], { platform: 'win32' }), []);
  assert.deepEqual(missingDirs('/w/repo-wt', [D('/W/REPO-WT')], { platform: 'linux' }), ['/w/repo-wt']);
});
test('missingDirs: a -wt2 sibling does not cover -wt', () => {
  assert.deepEqual(missingDirs('/w/repo-wt', [D('/w/repo-wt2')]), ['/w/repo-wt']);
});
test('missingDirs: not covered when absent, empty or malformed', () => {
  assert.deepEqual(missingDirs('/w/repo-wt', [{}, null, { settings: {}, base: '/' }, D()]), ['/w/repo-wt']);
  assert.deepEqual(missingDirs('/w/repo-wt', [{ settings: { permissions: { additionalDirectories: 'x' } }, base: '/' }]), ['/w/repo-wt']);
});
test('missingDirs: relative entries never count as covering', () => {
  assert.deepEqual(missingDirs('/w/repo-wt', [{ settings: { permissions: { additionalDirectories: ['../repo-wt', '.', 'repo-wt'] } }, base: '/w/repo' }]), ['/w/repo-wt']);
});
test('missingDirs: absolute entries are normalized (. and ..)', () => {
  assert.deepEqual(missingDirs('/w/repo-wt', [D('/w/x/../repo-wt/./')]), []);
  assert.deepEqual(missingDirs('/w/repo-wt', [D('/w/repo-wt/..')]), []);
  assert.deepEqual(missingDirs('/w/repo-wt', [D('/w/repo-wt/../x')]), ['/w/repo-wt']);
});
test('missingDirs: windows paths (drive, backslash, .., case)', () => {
  const w = { platform: 'win32' };
  assert.deepEqual(missingDirs('D:/w/repo-wt', [D('D:\\w\\x\\..\\repo-wt')], w), []);
  assert.deepEqual(missingDirs('D:/w/repo-wt', [D('d:/')], w), []);
  assert.deepEqual(missingDirs('D:/w/repo-wt', [D('E:/w')], w), ['D:/w/repo-wt']);
  assert.deepEqual(missingDirs('D:/w/repo-wt', [D('D:\\w\\repo-wt2')], w), ['D:/w/repo-wt']);
});
test('missingDirs: ~ always expands to home, in any settings file', () => {
  const e = { settings: { permissions: { additionalDirectories: ['~/proj-wt'] } }, base: '/some/repo' };
  assert.deepEqual(missingDirs('/home/u/proj-wt', [e], { home: '/home/u' }), []);
  assert.deepEqual(missingDirs('/home/u/proj-wt', [{ ...e, settings: { permissions: { additionalDirectories: ['~'] } } }], { home: '/home/u' }), []);
  assert.deepEqual(missingDirs('/home/u/proj-wt', [e], { home: '/home/v' }), ['/home/u/proj-wt']);
});

test('runPreflight: missingDirs does not enter errors and --wt-root override works', () => {
  const { dir } = repoWithRoadmap(true);
  const home = mkdtempSync(join(tmpdir(), 'home-'));
  const wt = join(mkdtempSync(join(tmpdir(), 'wtr-')), 'x-wt').split(sep).join('/');
  mkdirSync(wt);
  const miss = runPreflight(dir, { home, ref: 'rel', wtRoot: wt });
  assert.deepEqual(miss.missingDirs, [wt]);
  assert.match(miss.missingDirsHint, /additionalDirectories/);
  assert.deepEqual(miss.errors, []);
  mkdirSync(join(home, '.claude'), { recursive: true });
  writeFileSync(join(home, '.claude', 'settings.json'), JSON.stringify({ permissions: { additionalDirectories: [wt] } }));
  const ok = runPreflight(dir, { home, ref: 'rel', wtRoot: wt });
  assert.deepEqual(ok.missingDirs, []);
  assert.equal(ok.missingDirsHint, null);
});

test('runPreflight: a covered wtRoot that does not exist is still missing, with a create hint, and is not created', () => {
  const { dir } = repoWithRoadmap(true);
  const home = mkdtempSync(join(tmpdir(), 'home-'));
  const wt = join(mkdtempSync(join(tmpdir(), 'wtr-')), 'y-wt').split(sep).join('/');
  mkdirSync(join(home, '.claude'), { recursive: true });
  writeFileSync(join(home, '.claude', 'settings.json'), JSON.stringify({ permissions: { additionalDirectories: [wt] } }));
  const r = runPreflight(dir, { home, ref: 'rel', wtRoot: wt });
  assert.deepEqual(r.missingDirs, [wt]);
  assert.match(r.missingDirsHint, /create/);
  assert.match(r.missingDirsHint, /before starting Claude Code/);
  assert.equal(existsSync(wt), false);
  assert.deepEqual(r.errors, []);
});

test('runPreflight: default wtRoot is <main repo>-wt even from a linked worktree', () => {
  const { root, dir } = repoWithRoadmap(true);
  const linked = root + '-linked';
  execFileSync('git', ['worktree', 'add', '-q', linked, 'rel'], { cwd: root, stdio: 'ignore' });
  const home = mkdtempSync(join(tmpdir(), 'home-'));
  const want = realpathSync.native(root).split(sep).join('/') + '-wt';
  const fromMain = runPreflight(dir, { home, ref: 'rel' }).missingDirs;
  const fromLinked = runPreflight(join(linked, 'docs', 'plans', 'roadmap-x'), { home, ref: 'rel' }).missingDirs;
  const norm = (a) => a.map((p) => p.toLowerCase());
  assert.deepEqual(norm(fromMain), norm([want]));
  assert.deepEqual(norm(fromLinked), norm([want]));
  rmSync(linked, { recursive: true, force: true });
});

// ---- E34 AC2: workflow file 512 KiB (524.288 bytes) launch limit diagnostic ----
test('E34 AC2: workflowFilePath points to roadmap-release.js and the real workflow is within 524288 bytes', () => {
  assert.equal(MAX_WORKFLOW_LAUNCH_BYTES, 524288);
  const wf = workflowFilePath();
  assert.match(wf, /\/workflow\/roadmap-release\.js$/);
  assert.equal(wf.includes('\\'), false);
  assert.equal(existsSync(wf), true);
  const { dir } = repoWithRoadmap(true);
  const home = mkdtempSync(join(tmpdir(), 'home-'));
  const r = runPreflight(dir, { home, ref: 'rel' });
  assert.deepEqual(r.errors, []);
});

test('E34 AC2: runPreflight accepts a workflow file of exactly 524288 bytes (C1) and rejects 524289 bytes with a not found error (C2)', () => {
  const { dir } = repoWithRoadmap(true);
  const home = mkdtempSync(join(tmpdir(), 'home-'));
  const tmp = mkdtempSync(join(tmpdir(), 'wf512k-'));
  const wf512k = join(tmp, 'wf-524288.js');
  const wfOver = join(tmp, 'wf-524289.js');
  writeFileSync(wf512k, Buffer.alloc(524288, 0x61));
  writeFileSync(wfOver, Buffer.alloc(524289, 0x61));
  const ok = runPreflight(dir, { home, ref: 'rel', workflowPath: wf512k });
  assert.deepEqual(ok.errors, []);
  const over = runPreflight(dir, { home, ref: 'rel', workflowPath: wfOver });
  assert.equal(over.errors.length, 1);
  assert.match(over.errors[0], /524\.288/);
  assert.match(over.errors[0], /512 KiB/);
  assert.match(over.errors[0], /524289/);
  assert.match(over.errors[0], /productivity-tools:release-workflow/);
  assert.match(over.errors[0], /'not found'/);
  rmSync(tmp, { recursive: true, force: true });
});

// ---- E119 AC4: every file listed in plugin.json "workflows" has the same launch limit ----
// A fake plugin: .claude-plugin/plugin.json (manifest text as given) and the workflow files, each with the given size in bytes.
function fakeWorkflowPlugin(manifest, sizes) {
  const root = mkdtempSync(join(tmpdir(), 'wfplugin-'));
  mkdirSync(join(root, '.claude-plugin'), { recursive: true });
  writeFileSync(join(root, '.claude-plugin', 'plugin.json'), manifest);
  const wfDir = join(root, 'skills', 'roadmap-release', 'workflow');
  mkdirSync(wfDir, { recursive: true });
  for (const [name, size] of Object.entries(sizes)) writeFileSync(join(wfDir, name), Buffer.alloc(size, 0x61));
  const path = (name) => join(wfDir, name).split(sep).join('/');
  return { root, path };
}
const TWO_WORKFLOWS = JSON.stringify({ workflows: ['./skills/roadmap-release/workflow/roadmap-release.js', './skills/roadmap-release/workflow/release-specplan.js'] });

test('E119 AC4: runPreflight rejects a file listed in plugin.json workflows above 524288 bytes, with its path and size', () => {
  const { dir } = repoWithRoadmap(true);
  const home = mkdtempSync(join(tmpdir(), 'home-'));
  const p = fakeWorkflowPlugin(TWO_WORKFLOWS, { 'roadmap-release.js': 10, 'release-specplan.js': 524289 });
  const r = runPreflight(dir, { home, configDir: null, ref: 'rel', workflowPath: p.path('roadmap-release.js') });
  assert.deepEqual(r.errors, [`plugin workflow file exceeds 524.288 bytes (512 KiB): ${p.path('release-specplan.js')} has 524289 bytes (limit is 524288 bytes); launching productivity-tools:release-specplan by name will fail with 'not found'`]);
  rmSync(p.root, { recursive: true, force: true });
});

test('E119 AC4: two listed files within the limit give no size error, and the parent over it is reported once', () => {
  const { dir } = repoWithRoadmap(true);
  const home = mkdtempSync(join(tmpdir(), 'home-'));
  const ok = fakeWorkflowPlugin(TWO_WORKFLOWS, { 'roadmap-release.js': 524288, 'release-specplan.js': 524288 });
  assert.deepEqual(runPreflight(dir, { home, configDir: null, ref: 'rel', workflowPath: ok.path('roadmap-release.js') }).errors, []);
  const over = fakeWorkflowPlugin(TWO_WORKFLOWS, { 'roadmap-release.js': 524289, 'release-specplan.js': 10 });
  const r = runPreflight(dir, { home, configDir: null, ref: 'rel', workflowPath: over.path('roadmap-release.js') });
  assert.equal(r.errors.length, 1);
  assert.match(r.errors[0], /^release workflow file exceeds 524\.288 bytes/);
  for (const p of [ok, over]) rmSync(p.root, { recursive: true, force: true });
});

test('E119 AC4: an unreadable plugin.json, or one without workflows, keeps the measure of the parent only', () => {
  const { dir } = repoWithRoadmap(true);
  const home = mkdtempSync(join(tmpdir(), 'home-'));
  for (const manifest of ['{ not json', '{}', '{"workflows":"x"}', 'null']) {
    const p = fakeWorkflowPlugin(manifest, { 'roadmap-release.js': 524289, 'release-specplan.js': 524289 });
    const r = runPreflight(dir, { home, configDir: null, ref: 'rel', workflowPath: p.path('roadmap-release.js') });
    assert.equal(r.errors.length, 1, manifest);
    assert.ok(r.errors[0].startsWith('release workflow file exceeds') && r.errors[0].includes(p.path('roadmap-release.js')), manifest);
    rmSync(p.root, { recursive: true, force: true });
  }
});

test('E34 C3: runPreflight reports both config validation errors and the 524.288-byte workflow size error', () => {
  const { dir } = repoWithRoadmap(false);
  writeFileSync(join(dir, 'release.config.json'), JSON.stringify({ projectContext: '', install: '', gates: [] }));
  const home = mkdtempSync(join(tmpdir(), 'home-'));
  const tmp = mkdtempSync(join(tmpdir(), 'wf512k-c3-'));
  const wfOver = join(tmp, 'wf-524289.js');
  writeFileSync(wfOver, Buffer.alloc(524289, 0x61));
  const r = runPreflight(dir, { home, workflowPath: wfOver });
  assert.ok(r.errors.some((e) => /gates must be a non-empty list/.test(e)));
  assert.ok(r.errors.some((e) => /524\.288 bytes \(512 KiB\)/.test(e) && /'not found'/.test(e)));
  rmSync(tmp, { recursive: true, force: true });
});

// ---- E45 T4 AC3/C5: the marketplace clone of the release workflow, measured against the cache copy ----
import * as preflightModule from './preflight.mjs';
import { createHash } from 'node:crypto';

const WF_IN_MARKETPLACE = ['plugins', 'productivity-tools', 'skills', 'roadmap-release', 'workflow', 'roadmap-release.js'];
const BY_NAME = ['clone', 'cache', 'both'];
const slashed = (p) => p.split(sep).join('/');
const sha256 = (b) => createHash('sha256').update(b).digest('hex');
const putFile = (path, content) => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, content); return path; };
const putClone = (userBase, marketplace, content) => slashed(putFile(join(userBase, 'plugins', 'marketplaces', marketplace, ...WF_IN_MARKETPLACE), content));

// A repository, a fake home and a cache copy of the workflow; `run` never reads the real CLAUDE_CONFIG_DIR.
function cloneFixture(cacheBytes = Buffer.from('cache copy\n')) {
  const { dir } = repoWithRoadmap(true);
  const home = mkdtempSync(join(tmpdir(), 'home-'));
  const wf = slashed(putFile(join(mkdtempSync(join(tmpdir(), 'wfclone-')), 'roadmap-release.js'), cacheBytes));
  const run = (opts = {}) => runPreflight(dir, { home, configDir: null, ref: 'rel', workflowPath: wf, ...opts });
  return { home, userBase: join(home, '.claude'), wf, run };
}
const aboutClone = (r) => ({ errors: r.errors.filter((e) => e.includes('release workflow clone')), warnings: r.warnings.filter((w) => w.includes('release workflow clone')) });
// `label` names the measured copy: 'cache copy' (in a version folder of the plugin cache) or 'local copy' (anywhere else).
const differs = (label, p, clone, wf, cache, loads) => `the release workflow clone ${p} differs from the ${label} ${wf} (${clone.length} vs ${cache.length} bytes, sha256 ${sha256(clone)} vs ${sha256(cache)}); launching by name loads ${loads}`;
const loadedCopy = (label, loadedByName, p, wf) => {
  const local = label === 'local copy';
  return {
    clone: `the clone copy ${p}`,
    cache: local ? 'the installed cache copy (not measured here)' : `the cache copy ${wf}`,
    both: `either copy (not confirmed): ${p} or ${local ? 'the installed cache copy' : wf}`,
  }[loadedByName];
};

test('E45 T4: LOADED_BY_NAME is one of clone, cache or both', () => {
  assert.ok(BY_NAME.includes(preflightModule.LOADED_BY_NAME), String(preflightModule.LOADED_BY_NAME));
});

test('E45 T4 AC3: a different clone of 524289 bytes is an error in clone and both, and a warning without error in cache', () => {
  const cache = Buffer.from('cache copy\n');
  const clone = Buffer.alloc(524289, 0x61);
  const { userBase, wf, run } = cloneFixture(cache);
  const p = putClone(userBase, 'mk', clone);
  const over = `release workflow clone exceeds 524.288 bytes (512 KiB): ${p} has 524289 bytes (limit is 524288 bytes)`;
  for (const [loadedByName, verb] of [['clone', 'will fail'], ['both', 'may fail']]) {
    const r = run({ loadedByName });
    assert.deepEqual(r.errors, [`${over}; launching productivity-tools:release-workflow by name ${verb} with 'not found'`], loadedByName);
    assert.deepEqual(aboutClone(r).warnings, [differs('local copy', p, clone, wf, cache, loadedCopy('local copy', loadedByName, p, wf))], loadedByName);
  }
  const r = run({ loadedByName: 'cache' });
  assert.deepEqual(r.errors, []);
  assert.deepEqual(aboutClone(r).warnings, [differs('local copy', p, clone, wf, cache, 'the installed cache copy (not measured here)'), `${over}; launching by name loads the cache copy`]);
});

test('E45 T4 AC3: a different small clone, or one of exactly 524288 bytes, gives only the difference warning, naming the copy loaded by name', () => {
  const cache = Buffer.from('cache copy\n');
  // Same size as the cache copy and other bytes: only the sha256 tells them apart.
  for (const clone of [Buffer.from('clone copy\n'), Buffer.alloc(524288, 0x61)]) {
    const { userBase, wf, run } = cloneFixture(cache);
    const p = putClone(userBase, 'mk', clone);
    for (const loadedByName of BY_NAME) {
      const r = run({ loadedByName });
      assert.deepEqual(r.errors, [], loadedByName);
      assert.deepEqual(aboutClone(r).warnings, [differs('local copy', p, clone, wf, cache, loadedCopy('local copy', loadedByName, p, wf))], loadedByName);
    }
  }
});

test('E45 T4 AC3: without the option the preflight follows LOADED_BY_NAME', () => {
  const { userBase, run } = cloneFixture();
  putClone(userBase, 'mk', Buffer.alloc(524289, 0x61));
  assert.deepEqual(aboutClone(run()), aboutClone(run({ loadedByName: preflightModule.LOADED_BY_NAME })));
  assert.equal(aboutClone(run()).warnings.length > 0, true);
});

test('E45 T4 C5: an identical clone, an absent clone, a local marketplace or the cache copy itself says nothing about the clone', () => {
  const cache = Buffer.alloc(524289, 0x61);
  const identical = cloneFixture(cache);
  putClone(identical.userBase, 'mk', cache);
  const absent = cloneFixture();
  mkdirSync(join(absent.userBase, 'plugins', 'marketplaces', 'mk'), { recursive: true });
  const local = cloneFixture();
  putFile(join(local.userBase, 'plugins', 'known_marketplaces.json'), JSON.stringify({ mk: { source: { source: 'directory', path: local.home } } }));
  const self = cloneFixture();
  const selfPath = putClone(self.userBase, 'mk', 'the only copy\n');
  for (const loadedByName of BY_NAME) {
    for (const r of [identical.run({ loadedByName }), absent.run({ loadedByName }), local.run({ loadedByName }), self.run({ loadedByName, workflowPath: selfPath })]) {
      assert.deepEqual(aboutClone(r), { errors: [], warnings: [] }, loadedByName);
    }
  }
});

test('E45 T4 AC3: from a cache install only the clone of that marketplace is measured; outside the cache, every marketplace', () => {
  const { userBase, run } = cloneFixture();
  const mk = putClone(userBase, 'mk', 'clone of mk\n');
  const other = putClone(userBase, 'other', 'clone of other\n');
  const plugin = join(userBase, 'plugins', 'cache', 'mk', 'productivity-tools', '9.9.9');
  putFile(join(plugin, 'skills', 'roadmap-tracker', 'scripts', 'roadmap.mjs'), '// stub\n');
  const cached = run({ trackerFrom: join(plugin, 'skills', 'roadmap-release', 'scripts') });
  assert.deepEqual(cached.errors, []);
  assert.equal(aboutClone(cached).warnings.length, 1);
  assert.ok(aboutClone(cached).warnings[0].startsWith(`the release workflow clone ${mk} differs `));
  const outside = aboutClone(run()).warnings;
  assert.equal(outside.length, 2);
  assert.ok(outside[0].startsWith(`the release workflow clone ${mk} differs `));
  assert.ok(outside[1].startsWith(`the release workflow clone ${other} differs `));
});

test('E45 T4 AC3: the configDir option replaces home/.claude as the root of the marketplaces', () => {
  const { userBase, run } = cloneFixture();
  putClone(userBase, 'mk', 'clone under home\n');
  const configDir = mkdtempSync(join(tmpdir(), 'cfg-'));
  const p = putClone(configDir, 'mk', 'clone under configDir\n');
  const warnings = aboutClone(run({ configDir })).warnings;
  assert.equal(warnings.length, 1);
  assert.ok(warnings[0].startsWith(`the release workflow clone ${p} differs `));
});

test('E45 T4 AC3: the size error of the cache copy stays as it is in every outcome', () => {
  const { userBase, wf, run } = cloneFixture(Buffer.alloc(524289, 0x62));
  putClone(userBase, 'mk', 'small clone\n');
  const own = `release workflow file exceeds 524.288 bytes (512 KiB): ${wf} has 524289 bytes (limit is 524288 bytes); launching productivity-tools:release-workflow by name will fail with 'not found'`;
  for (const loadedByName of BY_NAME) assert.deepEqual(run({ loadedByName }).errors, [own], loadedByName);
});

// ---- E62: the clone warning calls the measured copy a cache copy only when it is in the plugin cache ----

// A plugin version folder of the cache of marketplace `mk`, with the tracker CLI stub the preflight looks for.
function cachedPlugin(userBase) {
  const plugin = join(userBase, 'plugins', 'cache', 'mk', 'productivity-tools', '9.9.9');
  putFile(join(plugin, 'skills', 'roadmap-tracker', 'scripts', 'roadmap.mjs'), '// stub\n');
  return { plugin, trackerFrom: join(plugin, 'skills', 'roadmap-release', 'scripts') };
}

test('E62 AC2: a measured file outside the plugin cache is called the local copy, never the cache copy', () => {
  const cache = Buffer.from('cache copy\n');
  const clone = Buffer.from('clone of mk\n');
  const { userBase, wf, run } = cloneFixture(cache);
  const p = putClone(userBase, 'mk', clone);
  for (const loadedByName of BY_NAME) {
    const r = run({ loadedByName });
    assert.deepEqual(r.errors, [], loadedByName);
    const { warnings } = aboutClone(r);
    assert.equal(warnings.some((w) => w.includes(`cache copy ${wf}`)), false, loadedByName);
    assert.deepEqual(warnings, [differs('local copy', p, clone, wf, cache, loadedCopy('local copy', loadedByName, p, wf))], loadedByName);
  }
  // C3: the tracker runs from the cache but the explicit workflowPath does not: only the clone of that marketplace, still a local copy.
  putClone(userBase, 'other', 'clone of other\n');
  const { trackerFrom } = cachedPlugin(userBase);
  for (const loadedByName of BY_NAME) {
    const r = run({ loadedByName, trackerFrom });
    assert.deepEqual(r.errors, [], loadedByName);
    assert.deepEqual(aboutClone(r).warnings, [differs('local copy', p, clone, wf, cache, loadedCopy('local copy', loadedByName, p, wf))], loadedByName);
  }
});

test('E62 AC3: a measured file in the plugin cache is still called the cache copy', () => {
  const cache = Buffer.from('cache copy\n');
  const clone = Buffer.from('clone of mk\n');
  const { userBase, run } = cloneFixture();
  const { plugin, trackerFrom } = cachedPlugin(userBase);
  const wf = slashed(putFile(join(plugin, 'skills', 'roadmap-release', 'workflow', 'roadmap-release.js'), cache));
  const p = putClone(userBase, 'mk', clone);
  for (const loadedByName of BY_NAME) {
    const r = run({ loadedByName, trackerFrom, workflowPath: null });
    assert.deepEqual(r.errors, [], loadedByName);
    assert.deepEqual(aboutClone(r).warnings, [differs('cache copy', p, clone, wf, cache, loadedCopy('cache copy', loadedByName, p, wf))], loadedByName);
  }
  const [warning] = aboutClone(run({ loadedByName: 'cache', trackerFrom, workflowPath: null })).warnings;
  assert.ok(warning.endsWith(`launching by name loads the cache copy ${wf}`), warning);
});

// ---- E96 AC2: a tests gate that cites a folder the project does not have
function testsDirRun(gates, setup = () => {}) {
  const { root, dir } = repoWithRoadmap(false);
  writeFileSync(join(dir, 'release.config.json'), JSON.stringify({ projectContext: '', install: '', locks: [], gates }));
  setup(root);
  const r = runPreflight(dir, { home: mkdtempSync(join(tmpdir(), 'home-')), configDir: mkdtempSync(join(tmpdir(), 'cfg-')) });
  const top = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: root, encoding: 'utf8' }).trim();
  return { ...r, top, absent: r.warnings.filter((w) => w.includes('its command cites')) };
}
const unitGate = (cmd, extra = {}) => ({ name: 'unit', cmd, kind: 'tests', ...extra });
const absentText = (gate, seg, top) => `gate ${gate}: its command cites ${seg}/, but ${top}/${seg} does not exist, so the gate would measure 0 tests and fail any deliverable that adds none`;

test('E96 AC2: a tests gate that cites tests/ in a project without the folder warns once, without an error', () => {
  const r = testsDirRun([unitGate('node --test tests/')]);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.absent, [absentText('unit', 'tests', r.top)]);
  const twice = testsDirRun([unitGate('node --test tests/a.test.mjs tests/b.test.mjs')]);
  assert.deepEqual(twice.absent, [absentText('unit', 'tests', twice.top)], 'once per gate and folder');
  const quoted = testsDirRun([unitGate('node --test "./test/*.test.mjs" \'tests\'')]);
  assert.deepEqual(quoted.errors, []);
  assert.deepEqual(quoted.absent, [absentText('unit', 'test', quoted.top), absentText('unit', 'tests', quoted.top)]);
  const file = testsDirRun([unitGate('node --test tests/')], (root) => writeFileSync(join(root, 'tests'), 'a file, not a folder'));
  assert.deepEqual(file.absent, [absentText('unit', 'tests', file.top)]);
});

test('E96 AC2: no warning with the folder, for an exit gate or for an invariant gate', () => {
  const there = testsDirRun([unitGate('node --test tests/')], (root) => mkdirSync(join(root, 'tests')));
  assert.deepEqual(there.errors, []);
  assert.deepEqual(there.absent, []);
  for (const gate of [unitGate('node --test tests/', { kind: 'exit' }), unitGate('node --test tests/', { invariant: 'no drift' })]) {
    const r = testsDirRun([gate]);
    assert.deepEqual(r.errors, [], JSON.stringify(gate));
    assert.deepEqual(r.absent, [], JSON.stringify(gate));
  }
});

test('E96 C2: npm test and a glob under plugins/ cite no tests folder', () => {
  for (const cmd of ['npm test', 'node --test "plugins/**/*.test.mjs"']) {
    const r = testsDirRun([unitGate(cmd)]);
    assert.deepEqual(r.errors, [], cmd);
    assert.deepEqual(r.absent, [], cmd);
  }
});

// ---- E96 AC3: the permission declaration kept in the git common dir
const DECL_FILE = 'pt-declared-permissions.json';
const DAY_MS = 24 * 3600 * 1000;
const TEXT = 'granted by managed settings';
const ignored = (reason) => `stored permission declaration ignored: ${reason}; declare again with --declare-permissions "<text>"`;
const notStored = (cause) => `permission declaration not stored: ${cause}; it applies to this run only`;
const NOT_COMPUTED = 'the permission rules were not computed in this run';
const FORGET_WINS = '--forget-permissions wins over --declare-permissions: the stored declaration was removed and none applies to this run';
const declWarnings = (r) => r.warnings.filter((w) => /permission declaration|--forget-permissions/.test(w));
const stateOf = (r) => ({ text: r.permissionsDeclared, source: r.permissionsSource, at: r.permissionsDeclaredAt, warnings: declWarnings(r) });
const NONE = { text: null, source: null, at: null, warnings: [] };
const flagState = (text, warnings = []) => ({ text, source: 'flag', at: null, warnings });
const resignDecl = (file, change) => {
  const { digest, ...rest } = JSON.parse(readFileSync(file, 'utf8'));
  const next = change(rest);
  writeFileSync(file, JSON.stringify({ ...next, digest: fnv1a(JSON.stringify(canon(next))) }));
};
const declFiles = (gitDir) => readdirSync(gitDir).filter((n) => n.startsWith('pt-declared'));
const grant = (home, permissions) => writeSettings(join(home, '.claude'), 'settings.json', { permissions });

// One repository with the reviewed config on `rel`, one home, no CLAUDE_CONFIG_DIR: every call of a case sees the same environment.
function declCase() {
  const { root, dir } = repoWithRoadmap(true);
  const home = mkdtempSync(join(tmpdir(), 'home-'));
  const file = join(root, '.git', DECL_FILE);
  const run = (extra = {}) => runPreflight(dir, { home, configDir: null, ref: 'rel', ...extra });
  const declare = (text = TEXT, extra = {}) => run({ declarePermissions: text, ...extra });
  const declaredAt = () => JSON.parse(readFileSync(file, 'utf8')).declaredAt;
  return { root, dir, home, file, run, declare, declaredAt };
}
// The next run without the flag refuses the stored file for `reason`, and leaves it exactly as it is.
function refused(c, reason, extra = {}) {
  const before = readFileSync(c.file);
  assert.deepEqual(stateOf(c.run(extra)), { ...NONE, warnings: [ignored(reason)] });
  assert.ok(readFileSync(c.file).equals(before), 'the doubtful file is neither removed nor rewritten');
}

test('E96 AC3: a declaration is stored in the git common dir and holds in the next run without the flag', () => {
  const c = declCase();
  const first = c.declare();
  assert.ok(first.missingRules.length > 0);
  assert.deepEqual(stateOf(first), flagState(TEXT));
  const record = JSON.parse(readFileSync(c.file, 'utf8'));
  assert.deepEqual(Object.keys(record).sort(), ['declaredAt', 'digest', 'env', 'repo', 'schema', 'text', 'unmet']);
  assert.equal(record.schema, 'declared-permissions/1');
  assert.equal(record.text, TEXT);
  const common = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: c.dir, encoding: 'utf8' }).trim();
  assert.equal(record.repo, fnv1a(common.replace(/\\/g, '/')));
  assert.deepEqual(record.env, { platform: process.platform, config: fnv1a(join(c.home, '.claude')) });
  assert.deepEqual(record.unmet, { rules: first.missingRules, dirs: first.missingDirs });
  const { digest, ...rest } = record;
  assert.equal(digest, fnv1a(JSON.stringify(canon(rest))));
  const second = c.run();
  assert.deepEqual(stateOf(second), { text: TEXT, source: 'stored', at: record.declaredAt, warnings: [] });
  assert.deepEqual(second.missingRules, first.missingRules);
  assert.equal(git(c.root, 'status', '--porcelain', '--untracked-files=all'), '');
  assert.equal(existsSync(join(c.root, '.claude')), false, 'no settings file in the repository');
  assert.equal(existsSync(join(c.home, '.claude')), false, 'no settings file in the home');
  assert.deepEqual(declFiles(join(c.root, '.git')), [DECL_FILE], 'no temporary file is left');
});

test('E96 AC3: from a linked worktree the declaration goes to the common dir and holds there and in the main checkout', () => {
  const c = declCase();
  const base = mkdtempSync(join(tmpdir(), 'pf-linked-'));
  const linked = join(base, 'linked');
  git(c.root, 'worktree', 'add', '-q', '--detach', linked, 'main');
  const there = (extra = {}) => runPreflight(join(linked, 'docs', 'plans', 'roadmap-x'), { home: c.home, configDir: null, ref: 'rel', ...extra });
  assert.equal(there({ declarePermissions: TEXT }).permissionsSource, 'flag');
  assert.deepEqual(declFiles(join(c.root, '.git')), [DECL_FILE]);
  assert.deepEqual(declFiles(join(c.root, '.git', 'worktrees', 'linked')), []);
  assert.equal(there().permissionsSource, 'stored');
  assert.equal(c.run().permissionsDeclared, TEXT);
  assert.equal(git(linked, 'status', '--porcelain', '--untracked-files=all'), '');
  assert.equal(git(c.root, 'status', '--porcelain', '--untracked-files=all'), '');
});

test('E96 AC3: without a stored declaration nothing is declared and nothing is warned', () => {
  const c = declCase();
  assert.deepEqual(stateOf(c.run()), NONE);
  assert.deepEqual(stateOf(c.run({ forgetPermissions: true })), NONE);
  assert.deepEqual(declFiles(join(c.root, '.git')), []);
});

test('E96 C4: a corrupt, edited or malformed file is a doubt: null, a warning and the file left alone', () => {
  const doubt = (reason, spoil) => {
    const c = declCase();
    c.declare();
    spoil(c.file);
    refused(c, reason);
  };
  doubt('the file is not readable JSON', (f) => writeFileSync(f, '{ nope'));
  doubt('unknown schema', (f) => writeFileSync(f, 'null'));
  doubt('unknown schema', (f) => resignDecl(f, (r) => ({ ...r, schema: 'declared-permissions/2' })));
  doubt('digest does not match', (f) => writeFileSync(f, readFileSync(f, 'utf8').replace(TEXT, 'edited by hand')));
  doubt('digest does not match', (f) => { const r = JSON.parse(readFileSync(f, 'utf8')); delete r.digest; writeFileSync(f, JSON.stringify(r)); });
  for (const text of ['', '   ', 7]) doubt('it holds no usable text', (f) => resignDecl(f, (r) => ({ ...r, text })));
  for (const declaredAt of ['yesterday', '2026-01-01', 7, null]) doubt('declaredAt is not a valid date', (f) => resignDecl(f, (r) => ({ ...r, declaredAt })));
  for (const unmet of [undefined, null, { rules: 'Bash', dirs: [] }, { rules: [], dirs: null }, { rules: [7], dirs: [] }]) doubt('unknown schema', (f) => resignDecl(f, (r) => ({ ...r, unmet })));
});

test('E96 AC3: a file that is not a regular file is not read', (t) => {
  const c = declCase();
  mkdirSync(c.file);
  assert.deepEqual(stateOf(c.run()), { ...NONE, warnings: [ignored('the file is not readable JSON')] });
  rmSync(c.file, { recursive: true });
  c.declare();
  const copy = join(c.root, '.git', 'copy.json');
  renameSync(c.file, copy);
  try { symlinkSync(copy, c.file, 'file'); } catch (e) { if (e.code === 'EPERM') return t.skip('the system refuses to create a file link'); throw e; }
  assert.deepEqual(stateOf(c.run()), { ...NONE, warnings: [ignored('the file is not readable JSON')] });
});

test('E96 C4: the declaration holds for 7 days and not from more than 5 minutes ahead', () => {
  const c = declCase();
  const now = Date.parse('2026-05-10T12:00:00.000Z');
  c.declare(TEXT, { now });
  const at = c.declaredAt();
  assert.equal(at, '2026-05-10T12:00:00.000Z');
  for (const later of [0, 7 * DAY_MS, -5 * 60 * 1000]) assert.equal(c.run({ now: now + later }).permissionsSource, 'stored', String(later));
  refused(c, `it is older than 7 days (declared ${at})`, { now: now + 7 * DAY_MS + 1 });
  refused(c, `it is older than 7 days (declared ${at})`, { now: now + 8 * DAY_MS });
  refused(c, `declaredAt is in the future (${at})`, { now: now - 5 * 60 * 1000 - 1 });
});

test('E96 AC3: another repository or another environment makes the declaration a doubt', () => {
  const c = declCase();
  c.declare();
  refused(c, 'it was made in another environment (platform or Claude configuration folder)', { home: mkdtempSync(join(tmpdir(), 'home-')) });
  refused(c, 'it was made in another environment (platform or Claude configuration folder)', { configDir: mkdtempSync(join(tmpdir(), 'cc-')) });
  refused(c, 'it was made in another environment (platform or Claude configuration folder)', { platform: process.platform === 'darwin' ? 'linux' : 'darwin' });
  const other = declCase();
  copyFileSync(c.file, other.file);
  refused({ ...other, run: (extra) => other.run({ home: c.home, ...extra }) }, 'it was made for another repository');
});

test('E96 C3: a rule missing now that was not missing when declared is not covered; a rule granted since still is', () => {
  const c = declCase();
  grant(c.home, { allow: ['Bash(npm:*)'] });
  assert.ok(!c.declare().missingRules.includes('Bash(npm:*)'));
  grant(c.home, { allow: ['Bash(npm:*)', 'Bash(git:*)'] });
  const less = c.run();
  assert.ok(!less.missingRules.includes('Bash(git:*)'));
  assert.equal(less.permissionsSource, 'stored', 'a rule that is no longer missing does not void it');
  grant(c.home, { allow: [] });
  refused(c, 'it does not cover the missing rule(s) Bash(npm:*)');
});

test('E96 AC3: a folder missing now that was not missing when declared is not covered', () => {
  const c = declCase();
  const wt = `${mkdtempSync(join(tmpdir(), 'pf-wt-'))}`.split(sep).join('/');
  grant(c.home, { additionalDirectories: [wt] });
  assert.deepEqual(c.declare(TEXT, { wtRoot: wt }).missingDirs, []);
  assert.equal(c.run({ wtRoot: wt }).permissionsSource, 'stored');
  grant(c.home, {});
  refused(c, `it does not cover the missing folder(s) ${wt}`, { wtRoot: wt });
  c.declare(TEXT, { wtRoot: wt });
  assert.equal(c.run({ wtRoot: wt }).permissionsSource, 'stored');
  refused(c, `it does not cover the missing folder(s) ${wt}-other`, { wtRoot: `${wt}-other` });
});

test('E96 AC3: without the permission rules of this run nothing is stored and a stored declaration is not used', () => {
  const c = declCase();
  c.declare();
  const config = join(c.dir, 'release.config.json');
  writeFileSync(config, '{ not json');
  const before = readFileSync(c.file);
  const bad = c.run({ ref: null });
  assert.ok(bad.errors.length > 0);
  assert.deepEqual(stateOf(bad), { ...NONE, warnings: [ignored(NOT_COMPUTED)] });
  assert.deepEqual(stateOf(c.run({ ref: null, declarePermissions: 'other' })), flagState('other', [notStored(NOT_COMPUTED)]));
  assert.ok(readFileSync(c.file).equals(before));
  // The cards cannot be read, so the commands they need are missing from the rule list: the same doubt.
  writeFileSync(config, JSON.stringify({ ...good(), generated: false }));
  writeFileSync(join(c.dir, 'roadmap.config.json'), '{ not json');
  const partial = c.run({ ref: null });
  assert.deepEqual(partial.errors, []);
  assert.deepEqual(stateOf(partial), { ...NONE, warnings: [ignored(NOT_COMPUTED)] });
  assert.deepEqual(stateOf(c.run({ ref: null, declarePermissions: 'other' })), flagState('other', [notStored(NOT_COMPUTED)]));
  assert.ok(readFileSync(c.file).equals(before));
});

test('E96 AC3: --forget-permissions removes only the stored file, also next to --declare-permissions', () => {
  const c = declCase();
  c.declare();
  const others = () => readdirSync(join(c.root, '.git')).filter((n) => n !== DECL_FILE).sort();
  const before = others();
  assert.deepEqual(stateOf(c.run({ forgetPermissions: true })), NONE);
  assert.equal(existsSync(c.file), false);
  assert.deepEqual(others(), before);
  assert.deepEqual(stateOf(c.run()), NONE);
  c.declare();
  assert.deepEqual(stateOf(c.declare('new text', { forgetPermissions: true })), { ...NONE, warnings: [FORGET_WINS] });
  assert.equal(existsSync(c.file), false);
});

test('E103: the declared text agy is stored like any other', () => {
  const c = declCase();
  assert.deepEqual(stateOf(c.declare('agy')), flagState('agy'));
  assert.deepEqual(declFiles(join(c.root, '.git')), [DECL_FILE]);
  assert.deepEqual(stateOf(c.run()), { text: 'agy', source: 'stored', at: c.declaredAt(), warnings: [] });
});

test('E96 AC3: an empty flag declares nothing and neither reads nor writes the file', () => {
  const c = declCase();
  for (const text of ['', '   ']) assert.deepEqual(stateOf(c.declare(text)), NONE);
  assert.deepEqual(declFiles(join(c.root, '.git')), []);
  writeFileSync(c.file, '{ nope');
  assert.deepEqual(stateOf(c.declare('')), NONE);
  assert.equal(readFileSync(c.file, 'utf8'), '{ nope');
});

test('E96 AC3: a failed write or removal is a warning, and the declared text still applies to this run', () => {
  const c = declCase();
  mkdirSync(c.file);
  const r = c.declare();
  const [warning, ...more] = declWarnings(r);
  assert.deepEqual([r.permissionsDeclared, r.permissionsSource, more], [TEXT, 'flag', []]);
  assert.ok(warning.startsWith('permission declaration not stored: ') && warning.endsWith('; it applies to this run only'), warning);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(declFiles(join(c.root, '.git')), [DECL_FILE], 'the temporary file is removed');
  for (const extra of [{}, { declarePermissions: TEXT }]) {
    const f = c.run({ forgetPermissions: true, ...extra });
    assert.deepEqual([f.permissionsDeclared, f.permissionsSource], [null, null]);
    const w = declWarnings(f);
    assert.equal(w.length, 1, w.join());
    assert.ok(w[0].startsWith('stored permission declaration not removed: '), w[0]);
  }
  assert.equal(existsSync(c.file), true, 'a folder at that path is never removed');
});

test('E96 AC3: outside a git repository nothing is read nor written', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pf-nogit-'));
  writeFileSync(join(dir, 'release.config.json'), JSON.stringify({ ...good(), generated: false }));
  writeFileSync(join(dir, 'roadmap.config.json'), JSON.stringify({ strategy: 's.md' }));
  writeFileSync(join(dir, 's.md'), 'x\n');
  const home = mkdtempSync(join(tmpdir(), 'home-'));
  const run = (extra = {}) => runPreflight(dir, { home, configDir: null, ...extra });
  const r = run({ declarePermissions: TEXT });
  assert.deepEqual(r.errors, []);
  assert.deepEqual(stateOf(r), flagState(TEXT, [notStored('not inside a git repository')]));
  assert.deepEqual(stateOf(run()), NONE);
  assert.deepEqual(stateOf(run({ forgetPermissions: true })), { ...NONE, warnings: ['stored permission declaration not removed: not inside a git repository'] });
  assert.deepEqual(readdirSync(dir).sort(), ['release.config.json', 'roadmap.config.json', 's.md']);
});

test('E96 AC3: GIT_DIR in the environment does not move the file to another repository', () => {
  const c = declCase();
  const other = repoWithRoadmap(false);
  const home = c.home;
  const env = { ...process.env, HOME: home, USERPROFILE: home, GIT_DIR: join(other.root, '.git') };
  delete env.CLAUDE_CONFIG_DIR;
  const r = spawnSync(process.execPath, [PF_CLI, c.dir, '--declare-permissions', TEXT], { encoding: 'utf8', env });
  assert.equal(JSON.parse(r.stdout).permissionsSource, 'flag', r.stdout + r.stderr);
  assert.deepEqual(declFiles(join(other.root, '.git')), []);
});

test('E96 AC3: through the CLI the declaration is kept between runs and --forget-permissions removes it', () => {
  const c = declCase();
  const env = { ...process.env, HOME: c.home, USERPROFILE: c.home };
  delete env.CLAUDE_CONFIG_DIR;
  const cli = (...args) => {
    const r = spawnSync(process.execPath, [PF_CLI, ...args], { encoding: 'utf8', env });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    return JSON.parse(r.stdout);
  };
  assert.equal(cli(c.dir, '--ref', 'rel', '--declare-permissions', TEXT).permissionsSource, 'flag');
  const stored = cli(c.dir, '--ref', 'rel');
  assert.deepEqual(stateOf(stored), { text: TEXT, source: 'stored', at: c.declaredAt(), warnings: [] });
  assert.deepEqual(stateOf(cli('--forget-permissions', c.dir, '--ref', 'rel')), NONE);
  assert.equal(existsSync(c.file), false);
  cli(c.dir, '--ref', 'rel', '--declare-permissions', TEXT);
  assert.deepEqual(stateOf(cli(c.dir, '--forget-permissions', '--ref', 'rel', '--declare-permissions', 'x')), { ...NONE, warnings: [FORGET_WINS] });
  assert.equal(existsSync(c.file), false);
  // A flag of the preflight is never the text of a declaration whose text is missing.
  cli(c.dir, '--ref', 'rel', '--declare-permissions', TEXT);
  assert.deepEqual(stateOf(cli(c.dir, '--ref', 'rel', '--declare-permissions', '--forget-permissions')), { ...NONE, warnings: [FORGET_WINS] });
  assert.equal(existsSync(c.file), false);
  const swallowed = cli(c.dir, '--ref', 'rel', '--declare-permissions', '--base', 'main');
  assert.deepEqual(stateOf(swallowed), NONE);
  assert.equal(existsSync(c.file), false);
  const usage = spawnSync(process.execPath, [PF_CLI, '--forget-permissions'], { encoding: 'utf8', env });
  assert.equal(usage.status, 2);
  assert.match(usage.stderr, /--forget-permissions/);
});

// ---- E112 T1: environment and health probes ----
const CR_JQ = { jq: answer('x\r\n') };
const spawnFailure = (code) => ({ status: null, stdout: '', error: Object.assign(new Error(`spawnSync ${code}`), { code }), ms: 1 });
const USES_JQ = { name: 'shape', cmd: 'jq -e . package.json', kind: 'exit' };
const LINT = { name: 'lint', cmd: 'npm run lint', kind: 'exit' };

// A repository whose reviewed working-tree release.config.json holds the given gates, run through runPreflight with a fake executor.
function envRun(gates, over = {}, extra = {}) {
  const { dir, root } = repoWithRoadmap(false);
  writeFileSync(join(dir, 'release.config.json'), JSON.stringify({ projectContext: '', install: '', locks: [], gates, generated: false }));
  const probe = fakeProbe(over);
  const r = runPreflight(dir, pfOpts({ platform: 'linux', probe, ...extra }));
  const env = (list) => list.filter((m) => m.startsWith('environment:'));
  return { r, probe, root, errors: env(r.errors), warnings: env(r.warnings) };
}

test('E112 AC1: a jq that prints a carriage return and a gate that runs jq give one error naming the gate and the reason', () => {
  const { r, errors, warnings } = envRun([LINT, USES_JQ], CR_JQ);
  assert.equal(errors.length, 1, r.errors.join('\n'));
  assert.deepEqual(r.errors, errors);
  assert.match(errors[0], /\bjq\b/);
  assert.match(errors[0], /\bshape\b/);
  assert.match(errors[0], /carriage return/);
  assert.doesNotMatch(errors[0], /\blint\b/);
  assert.deepEqual(warnings, []);
  assert.deepEqual(r.environment.tools.find((t) => t.name === 'jq').usedBy, ['shape']);
  assert.deepEqual(r.missingRules.includes('Bash(jq:*)'), true, 'an environment error does not stop the permission rules from being computed');
});

test('E112 AC1: the same broken jq without a gate that runs it is only a warning', () => {
  const { r, errors, warnings } = envRun([LINT], CR_JQ);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(errors, []);
  assert.equal(warnings.length, 1, r.warnings.join('\n'));
  assert.match(warnings[0], /\bjq\b.*carriage return/);
});

test('E112 AC1: a tool name inside a path or a compound name is not a use', () => {
  const gates = [{ name: 'a', cmd: 'node scripts/jq-check.mjs', kind: 'exit' }, { name: 'b', cmd: 'ls scripts/jq/', kind: 'exit' }, { name: 'c', cmd: 'myflock run && cat .flock', kind: 'exit' }];
  const { r, warnings } = envRun(gates, { ...CR_JQ, flock: spawnFailure('ENOENT') });
  assert.deepEqual(r.errors, []);
  assert.equal(warnings.length, 2, r.warnings.join('\n'));
  assert.deepEqual(r.environment.tools.map((t) => t.usedBy), [[], []]);
});

const FACTS = (tools, extra = {}) => ({ platform: 'linux', tools, fileMode: null, spawnMedianMs: null, ...extra });
const BROKEN_BOTH = [{ name: 'flock', ok: false, why: 'exit 1' }, { name: 'jq', ok: false, why: 'exit 1' }];

test('E112 AC1: every separator around the name counts as a use, restricted gates included', () => {
  for (const [cmd, tool] of [['a|jq .', 'jq'], ['x;flock f y', 'flock'], ['(jq .)', 'jq'], ['a && jq', 'jq'], ['a&jq', 'jq'], ['jq', 'jq'], ['make\njq .', 'jq'], ['echo $(jq -n 1)', 'jq']]) {
    const r = environmentFindings(FACTS(BROKEN_BOTH), [{ name: 'g', cmd, restricted: true }]);
    assert.equal(r.errors.length, 1, cmd);
    assert.match(r.errors[0], new RegExp(`^environment: .*\\b${tool}\\b.*\\bg\\b`), cmd);
    assert.equal(r.warnings.length, 1, cmd);
    assert.deepEqual(r.environment.tools.find((t) => t.name === tool).usedBy, ['g'], cmd);
  }
  const two = environmentFindings(FACTS(BROKEN_BOTH), [{ name: 'g1', cmd: 'jq .' }, { name: 'g2', cmd: 'x | jq' }]);
  assert.equal(two.errors.length, 1);
  assert.match(two.errors[0], /g1, g2/);
});

test('E112 C4: a missing tool (outside win32) and a nonzero exit are broken, and an error when a gate runs the tool', () => {
  for (const [jq, why] of [[spawnFailure('ENOENT'), /not found/], [answer('', { status: 3 }), /exit 3/], [spawnFailure('EACCES'), /EACCES/]]) {
    const { r, errors } = envRun([LINT, USES_JQ], { jq });
    assert.equal(errors.length, 1, r.errors.join('\n'));
    assert.match(errors[0], why);
    const tool = r.environment.tools.find((t) => t.name === 'jq');
    assert.equal(tool.ok, false);
    assert.match(tool.why, why);
  }
});

test('E112 C4: on win32 a tool that is not found is not measured, while a nonzero exit and a carriage return stay broken', () => {
  const missing = envRun([LINT], { jq: spawnFailure('ENOENT') }, { platform: 'win32' });
  assert.equal(missing.r.environment.tools.find((t) => t.name === 'jq').ok, null);
  assert.equal(missing.warnings.length, 1, missing.r.warnings.join('\n'));
  assert.match(missing.warnings[0], /not measured/);
  assert.match(missing.warnings[0], /does not use the PATH of Git Bash/);
  for (const jq of [answer('', { status: 2 }), answer('x\r\n')]) {
    const { r, errors } = envRun([LINT, USES_JQ], { jq }, { platform: 'win32' });
    assert.equal(r.environment.tools.find((t) => t.name === 'jq').ok, false);
    assert.equal(errors.length, 1, r.errors.join('\n'));
  }
});

test('E112 C4: on win32 a tool that is not found gives no error even when a gate runs it', () => {
  const { r, warnings } = envRun([LINT, USES_JQ], { jq: spawnFailure('ENOENT') }, { platform: 'win32' });
  assert.deepEqual(r.errors, []);
  assert.equal(warnings.length, 1, r.warnings.join('\n'));
  assert.match(warnings[0], /\bshape\b/);
});

test('E112 C4: a probe that times out is not measured: a warning and never an error', () => {
  const { r, warnings } = envRun([LINT, USES_JQ], { jq: spawnFailure('ETIMEDOUT') });
  assert.deepEqual(r.errors, []);
  assert.equal(r.environment.tools.find((t) => t.name === 'jq').ok, null);
  assert.equal(warnings.length, 1, r.warnings.join('\n'));
  assert.match(warnings[0], /not measured/);
});

test('E112: the jq probe runs a fixed program without input and the flock probe asks only for the version', () => {
  const { probe, root } = envRun([LINT]);
  assert.deepEqual(probe.calls.find((c) => c.cmd === 'jq').args, ['-n', '-r', '"x"']);
  assert.deepEqual(probe.calls.find((c) => c.cmd === 'flock').args, ['--version']);
  assert.deepEqual(probe.calls.map((c) => c.cmd).sort(), ['flock', 'jq']);
  // The tools run from the folder of the script: nothing planted at the root of the consumer is found by name.
  for (const c of probe.calls) assert.equal(c.opts.cwd, HERE, c.cmd);
  assert.notEqual(realpathSync.native(root), realpathSync.native(HERE));
});

test('E112: the default executor runs the tools from the folder of the script and tells Windows not to search the current folder',
  { skip: process.platform === 'win32' && 'the fake tools need a POSIX shell' }, () => {
    const bin = mkdtempSync(join(tmpdir(), 'bin-'));
    // Each fake answers well only from that folder and with the variable set.
    const script = `#!/bin/sh\nif [ . -ef '${HERE}' ] && [ "$NoDefaultCurrentDirectoryInExePath" = 1 ]; then echo x; else exit 9; fi\n`;
    for (const name of ['flock', 'jq']) writeFileSync(join(bin, name), script, { mode: 0o755 });
    const root = mkdtempSync(join(tmpdir(), 'consumer-'));
    const path = process.env.PATH;
    process.env.PATH = bin;
    try {
      const facts = probeEnvironment({ platform: 'linux', root });
      assert.deepEqual(facts.tools, [{ name: 'flock', ok: true, why: null }, { name: 'jq', ok: true, why: null }]);
    } finally {
      process.env.PATH = path;
    }
  });

test('E112 AC1: on win32 a true core.fileMode and slow process creation are warnings that name WSL or a restart, never errors', () => {
  // Sorted, the ten times are 1 1 1 1 150 170 500 500 500 500: the median is 160.
  const times = [500, 500, 500, 500, 150, 170, 1, 1, 1, 1];
  const { r, probe, root, errors, warnings } = envRun([LINT, { name: 'g', cmd: 'git status', kind: 'exit' }],
    { fileMode: answer('true\n'), spawn: (n) => answer('git version 2\n', { ms: times[n] }) }, { platform: 'win32' });
  assert.deepEqual(r.errors, []);
  assert.deepEqual(errors, []);
  assert.equal(r.environment.fileMode, true);
  assert.equal(r.environment.spawnMedianMs, 160);
  assert.equal(warnings.length, 2, r.warnings.join('\n'));
  assert.match(warnings[0], /core\.fileMode/);
  assert.match(warnings[1], /160 ms/);
  for (const w of warnings) assert.match(w, /WSL|restart/);
  assert.deepEqual(probe.calls.find((c) => c.key === 'fileMode').args, ['config', '--type=bool', 'core.fileMode']);
  const spawns = probe.calls.filter((c) => c.key === 'spawn');
  assert.equal(spawns.length, 10);
  assert.deepEqual(spawns[0].args, ['--version']);
  // Only core.fileMode is a question about the repository; every other probe runs from the folder of the script.
  for (const c of probe.calls) {
    if (c.key === 'fileMode') assert.equal(realpathSync.native(c.opts.cwd), realpathSync.native(root));
    else assert.equal(c.opts.cwd, HERE, c.key);
  }
  const atLimit = envRun([LINT], { spawn: answer('git version 2\n', { ms: 100 }) }, { platform: 'win32' });
  assert.deepEqual(atLimit.warnings, []);
});

test('E112: on win32 a git that does not answer leaves the creation rate unmeasured, with a warning, and stops probing it', () => {
  const { r, probe, warnings } = envRun([LINT], { fileMode: answer('', { status: 1 }), spawn: (n) => (n < 2 ? answer('v') : spawnFailure('ETIMEDOUT')) }, { platform: 'win32' });
  assert.deepEqual(r.errors, []);
  assert.equal(r.environment.fileMode, null);
  assert.equal(r.environment.spawnMedianMs, null);
  assert.equal(probe.calls.filter((c) => c.key === 'spawn').length, 3);
  assert.equal(warnings.length, 1, r.warnings.join('\n'));
  assert.match(warnings[0], /not measured/);
});

test('E112: outside win32 the file mode and the creation rate are not even asked', () => {
  const run = fakeProbe();
  const facts = probeEnvironment({ platform: 'linux', root: '.', run });
  assert.equal(facts.fileMode, null);
  assert.equal(facts.spawnMedianMs, null);
  assert.deepEqual(run.calls.filter((c) => c.cmd === 'git'), []);
});

test('E112: a healthy environment gives no error, no environment warning and the whole environment field', () => {
  const healthy = envRun([LINT, USES_JQ]);
  assert.deepEqual(healthy.r.errors, []);
  assert.deepEqual(healthy.warnings, []);
  assert.deepEqual(healthy.r.environment, {
    platform: 'linux',
    tools: [{ name: 'flock', ok: true, why: null, usedBy: [] }, { name: 'jq', ok: true, why: null, usedBy: ['shape'] }],
    fileMode: null,
    spawnMedianMs: null,
  });
  const win = envRun([LINT], {}, { platform: 'win32' });
  assert.deepEqual(win.warnings, []);
  assert.equal(win.r.environment.fileMode, false);
  assert.equal(win.r.environment.spawnMedianMs, 5);
});

test('E112: with an invalid config the probes do not run and environment is null', () => {
  const { r, probe } = envRun([{ name: 'x', cmd: 'jq', kind: 'weird' }]);
  assert.ok(r.errors.length > 0);
  assert.equal(r.environment, null);
  assert.deepEqual(probe.calls, []);
});

// ---- E112 T2: the list of authorizations of a written plan ----
const PLAN_PATH = 'docs/plans/x-E1/plan.md';
const planData = (edit = {}) => ({
  schema: 'plan/1', id: 'E1',
  tasks: [
    { n: 1, title: 'Write the code', files: { modify: ['a.js'] }, external: false, externalDedupe: null },
    { n: 2, title: 'Deploy the service', files: { modify: ['b.js'] }, external: true, externalDedupe: 'the deploy is keyed by version' },
  ],
  evidence: [
    { ac: 'AC1', kind: 'smoke', command: 'npm run smoke', external: true, externalDedupe: 'read only request' },
    { ac: 'AC2', kind: 'test', command: 'npm test', external: false },
  ],
  ...edit,
});
const planMd = (data = planData()) => `# Plan\n\n\`\`\`json data\n${JSON.stringify(data, null, 2)}\n\`\`\`\n`;
const listCard = (id, criteria) => [`<!-- roadmap:card id=${id} phase=p track=engineering priority=Must size="not estimated" depends=- reqs=REQ-001 critical=true -->`,
  `### ${id} -- Card`, '', '<!-- roadmap:acceptance -->', ...criteria.map((c, i) => `${i + 1}. ${c}`), '<!-- /roadmap:acceptance -->', '<!-- /roadmap:card -->', ''].join('\n');
const E1_CRITERIA = ['Given a, then b. {verify: smoke; evidence: npm run smoke}', 'Given c, then d. {verify: test; evidence: npm test}', 'Given e, then f. {verify: test; evidence: npm run extra}'];
const LIST_GATES = '| g1 | npm run lint | local | every task | green |\n| g2 | npm run e2e | prod | before merge | green |';
const gitTree = (root, file, text) => { mkdirSync(dirname(join(root, file)), { recursive: true }); writeFileSync(join(root, file), text); };
// Commits one file on a branch born from the current one and comes back to main.
function commitOn(root, branch, file, text) {
  git(root, 'checkout', '-q', '-b', branch);
  gitTree(root, file, text);
  git(root, 'add', '.');
  git(root, 'commit', '-q', '-m', branch);
  git(root, 'checkout', '-q', 'main');
}
const blobAt = (root, rev, file = PLAN_PATH) => git(root, 'rev-parse', `${rev}:${file}`).trim();
const fpOf = (blob) => loadPure().planFingerprint([], blob);

// A roadmap x with cards E1 and E2, one free and one restricted gate, and the plan of E1 committed only on `branch`.
function listRepo({ plan = planMd(), branch = 'feat/E1', criteria = E1_CRITERIA, gates = LIST_GATES, blockers = [] } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'pfa-'));
  git(root, 'init', '-q', '-b', 'main');
  git(root, 'config', 'core.autocrlf', 'false');
  const dir = join(root, 'docs', 'plans', 'roadmap-x');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'roadmap.config.json'), JSON.stringify({ strategy: 's.md', files: { state: 'state.md' }, vocab: VOCAB }));
  writeFileSync(join(dir, 's.md'), [`<!-- roadmap:gates -->\n| ID | Command | Environment | When | Baseline |\n|---|---|---|---|---|\n${gates}\n<!-- /roadmap:gates -->\n`,
    listCard('E1', criteria), listCard('E2', ['Given g, then h. {verify: test; evidence: npm test}'])].join('\n'));
  writeFileSync(join(dir, 'state.md'), [panelMd(['| E1 | plan | - | - |', '| E2 | plan | - | - |']), '', '<!-- roadmap:blockers -->', '| ID | Blocker | Affects | Since | Note |', '|---|---|---|---|---|', ...blockers, '<!-- /roadmap:blockers -->', ''].join('\n'));
  git(root, 'add', '.');
  git(root, 'commit', '-q', '-m', 'roadmap');
  if (plan !== null) commitOn(root, branch, PLAN_PATH, plan);
  return { root, dir };
}
const list = (dir, extra = {}) => listAuthorizations(dir, { current: [], deliverables: ['E1'], ...extra });
const itemsOf = (out, id = 'E1') => out.deliverables.find((d) => d.id === id).items.map((i) => i.item);
const warned = (out, re) => out.warnings.some((w) => re.test(w));
// Every list of the output that holds only strings.
const stringLists = (v) => (Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === 'string') ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(stringLists) : []);
function assertAuthorizesNothing(out) {
  assert.equal(out.authorizes, false);
  assert.doesNotMatch(JSON.stringify(out), /authorizeExternal|resumeWith|resumeArgs/);
  for (const l of stringLists(out)) assert.ok(!l.some((x) => /^(gate:\S+|E\d+:(T|AC)\d+(@\w+)?)$/.test(x)), `a ready-to-paste list: ${JSON.stringify(l)}`);
}

test('E112 AC2: the external task and the external evidence row come out as @fingerprint items of the committed plan, and nothing is authorized', async () => {
  const { root, dir } = listRepo();
  const fp = fpOf(blobAt(root, 'refs/heads/feat/E1'));
  assert.match(fp, /^[0-9a-f]{8}$/);
  const out = await list(dir);
  assert.deepEqual(Object.keys(out), ['tool', 'authorizes', 'deliverables', 'gates', 'warnings']);
  assert.equal(out.tool, 'release-authorizations');
  const [d] = out.deliverables;
  assert.equal(d.id, 'E1');
  assert.equal(d.fingerprint, fp);
  assert.equal(d.planSource, 'refs/heads/feat/E1');
  assert.deepEqual(d.items, [
    { item: `E1:T2@${fp}`, kind: 'task', title: 'Deploy the service', dedupe: ['the deploy is keyed by version'], commands: [] },
    { item: `E1:AC1@${fp}`, kind: 'evidence', ac: 'AC1', dedupe: ['read only request'], commands: ['npm run smoke'] },
  ]);
  assert.deepEqual(out.gates, [{ item: 'gate:g2', name: 'g2', cmd: 'npm run e2e' }]);
  assertAuthorizesNothing(out);
});

test('E112: a task already committed on its branch is listed too', async () => {
  const { root, dir } = listRepo();
  const planned = fpOf(blobAt(root, 'refs/heads/feat/E1'));
  git(root, 'checkout', '-q', 'feat/E1');
  git(root, 'commit', '-q', '--allow-empty', '-m', 'E1 T2: deploy the service');
  git(root, 'checkout', '-q', 'main');
  assert.deepEqual(itemsOf(await list(dir)), [`E1:T2@${planned}`, `E1:AC1@${planned}`]);
});

test('E112 R11: a criterion of the card without an evidence row in the plan is a stop', async () => {
  const { dir } = listRepo();
  const [d] = (await list(dir)).deliverables;
  assert.equal(d.stops.length, 1, d.stops.join('\n'));
  assert.match(d.stops[0], /criterion AC3 has no evidence row/);
});

test('E112 R11: a blocked criterion stops only without its blocker, and a malformed tag is a stop', async () => {
  const criteria = ['Given a. {verify: blocked BLQ-1}', 'Given b. {verify: nonsense}'];
  const plan = planMd(planData({ evidence: [{ ac: 'AC1', kind: 'blocked', blq: 'BLQ-1' }, { ac: 'AC2', kind: 'test', command: 'npm test', external: false }] }));
  const open = listRepo({ criteria, plan, blockers: ['| BLQ-1 | waiting | E1 | 2026-01-01 | - |'] });
  const stops = (await list(open.dir)).deliverables[0].stops;
  assert.equal(stops.length, 1, stops.join('\n'));
  assert.match(stops[0], /criterion AC2 has an invalid \{verify:\} tag/);
  const closed = listRepo({ criteria, plan });
  assert.ok((await list(closed.dir)).deliverables[0].stops.some((s) => /blocked without a registered blocker/.test(s)));
});

test('E112 C1: an item already in the current list, bare or bound to the same fingerprint, is not listed; another fingerprint stays listed', async () => {
  const { root, dir } = listRepo();
  const fp = fpOf(blobAt(root, 'refs/heads/feat/E1'));
  const other = fp === 'aaaaaaaa' ? 'bbbbbbbb' : 'aaaaaaaa';
  for (const [name, left] of [['T2', 'AC1'], ['AC1', 'T2']]) {
    for (const held of [`E1:${name}`, `E1:${name}@${fp}`]) assert.deepEqual(itemsOf(await list(dir, { current: [held] })), [`E1:${left}@${fp}`], held);
    assert.deepEqual(itemsOf(await list(dir, { current: [`E1:${name}@${other}`] })), [`E1:T2@${fp}`, `E1:AC1@${fp}`], name);
  }
  assert.deepEqual(itemsOf(await list(dir, { current: ['E2:T2', 'E2:AC1'] })), [`E1:T2@${fp}`, `E1:AC1@${fp}`]);
});

test('E112 AC2: a restricted gate is listed until gate:<name> is in the current list', async () => {
  const { dir } = listRepo();
  assert.deepEqual((await list(dir)).gates.map((g) => g.item), ['gate:g2']);
  assert.deepEqual((await list(dir, { current: ['gate:g2'] })).gates, []);
});

test('E112 AC2: the output of a derived config with an unrecognized gate offers no vector either', async () => {
  const { dir } = listRepo({ gates: `${LIST_GATES}\n| g3 | kubectl get pods | cluster | nightly | green |` });
  const out = await list(dir);
  assert.deepEqual(out.gates.map((g) => g.name), ['g2', 'g3']);
  assert.ok(warned(out, /^gate g3: Environment\/When not recognized, treated as restricted/), out.warnings.join('\n'));
  assertAuthorizesNothing(out);
});

// Every file under the folders, with a digest of its content.
function snapshot(...folders) {
  const out = {};
  const walk = (p) => {
    for (const e of readdirSync(p, { withFileTypes: true })) {
      const f = join(p, e.name);
      if (e.isDirectory()) { out[`${f}/`] = ''; walk(f); } else out[f] = createHash('sha256').update(readFileSync(f)).digest('hex');
    }
  };
  folders.forEach(walk);
  return out;
}

test('E112 AC2: the list changes no file of the repository, of the git common dir or of the Claude configuration folder', async () => {
  const { root, dir } = listRepo();
  const cfgDir = mkdtempSync(join(tmpdir(), 'cc-'));
  writeFileSync(join(cfgDir, 'settings.json'), JSON.stringify({ permissions: { allow: ['Bash(git:*)'] } }));
  const before = process.env.CLAUDE_CONFIG_DIR;
  process.env.CLAUDE_CONFIG_DIR = cfgDir;
  try {
    const same = async (extra) => {
      const was = snapshot(root, cfgDir);
      const out = await list(dir, extra);
      assert.deepEqual(snapshot(root, cfgDir), was);
      return out;
    };
    assert.equal((await same({})).deliverables[0].items.length, 2);
    // From the working tree the plan is hashed, never written to the object store.
    gitTree(root, PLAN_PATH, planMd(planData({ id: 'tree' })));
    assert.equal((await same({ branchPrefix: 'absent/' })).deliverables[0].planSource, 'working tree');
  } finally {
    if (before === undefined) delete process.env.CLAUDE_CONFIG_DIR; else process.env.CLAUDE_CONFIG_DIR = before;
  }
});

test('E112 R2: --plan-ref wins over the branch, and one without the file falls back to the branch with a warning', async () => {
  const { root, dir } = listRepo();
  commitOn(root, 'reviewed', PLAN_PATH, planMd(planData({ id: 'reviewed' })));
  const fromBranch = fpOf(blobAt(root, 'refs/heads/feat/E1'));
  const fromRef = fpOf(blobAt(root, 'reviewed'));
  assert.notEqual(fromRef, fromBranch);
  const given = (await list(dir, { planRef: 'reviewed' })).deliverables[0];
  assert.deepEqual([given.planSource, given.fingerprint], ['reviewed', fromRef]);
  const missing = await list(dir, { planRef: 'main' });
  assert.deepEqual([missing.deliverables[0].planSource, missing.deliverables[0].fingerprint], ['refs/heads/feat/E1', fromBranch]);
  assert.ok(warned(missing, /^E1: main has no docs\/plans\/x-E1\/plan\.md/), missing.warnings.join('\n'));
  for (const planRef of ['no-such-rev', '--all']) await assert.rejects(list(dir, { planRef }), /--plan-ref does not resolve to a commit/);
});

test('E112 R2: the branch prefix names the branch, and without a branch the working tree is read with a warning about the fingerprint', async () => {
  const { root, dir } = listRepo({ branch: 'work/E1' });
  const committed = fpOf(blobAt(root, 'refs/heads/work/E1'));
  gitTree(root, PLAN_PATH, planMd(planData({ id: 'tree' })));
  const branch = (await list(dir, { branchPrefix: 'work/' })).deliverables[0];
  assert.deepEqual([branch.planSource, branch.fingerprint], ['refs/heads/work/E1', committed]);
  const tree = await list(dir);
  const inTree = fpOf(git(root, 'hash-object', `--path=${PLAN_PATH}`, '--', PLAN_PATH).trim());
  assert.notEqual(inTree, committed);
  assert.deepEqual([tree.deliverables[0].planSource, tree.deliverables[0].fingerprint], ['working tree', inTree]);
  assert.deepEqual(itemsOf(tree), [`E1:T2@${inTree}`, `E1:AC1@${inTree}`]);
  assert.ok(warned(tree, /^E1: plan read from the working tree .*committed without change/), tree.warnings.join('\n'));
});

test('E112 R2: the hash of the working-tree file goes through the filters of the repository: CRLF under core.autocrlf is the committed blob', async () => {
  const { root, dir } = listRepo();
  const committed = fpOf(blobAt(root, 'refs/heads/feat/E1'));
  git(root, 'config', 'core.autocrlf', 'true');
  gitTree(root, PLAN_PATH, planMd().replace(/\n/g, '\r\n'));
  const d = (await list(dir, { branchPrefix: 'absent/' })).deliverables[0];
  assert.deepEqual([d.planSource, d.fingerprint], ['working tree', committed]);
});

test('E112 C2: a plan found nowhere leaves that deliverable without items, and the others come out as usual', async () => {
  const { dir } = listRepo();
  const out = await list(dir, { deliverables: ['E2', 'E1', 'E2'] });
  assert.deepEqual(out.deliverables.map((d) => d.id), ['E2', 'E1']);
  assert.deepEqual(out.deliverables[0], { id: 'E2', fingerprint: null, planSource: null, items: [], stops: [] });
  assert.ok(warned(out, /^E2: plan docs\/plans\/x-E2\/plan\.md not found/), out.warnings.join('\n'));
  assert.equal(out.deliverables[1].items.length, 2);
});

const realGit = (root, args) => { try { return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return null; } };

test('E112 R2: a blob that is not a hash gives a warning, no item and no fingerprint, and planFingerprint is not called', async () => {
  const { root, dir } = listRepo();
  let called = 0;
  const load = () => ({ ...loadReleasePure(), planFingerprint: (...a) => { called += 1; return loadPure().planFingerprint(...a); } });
  const bad = (r, args) => (args.some((a) => a.endsWith(PLAN_PATH)) ? 'fatal: not a blob\n' : realGit(r, args));
  const check = async (extra) => {
    const out = await list(dir, { load, git: bad, ...extra });
    assert.deepEqual(out.deliverables, [{ id: 'E1', fingerprint: null, planSource: null, items: [], stops: [] }]);
    assert.ok(warned(out, /^E1: .*no valid blob/), out.warnings.join('\n'));
  };
  await check({});
  gitTree(root, PLAN_PATH, planMd());
  await check({ branchPrefix: 'absent/' });
  assert.equal(called, 0);
});

test('E112: a plan without a readable plan/1 data block gives a warning and no item', async () => {
  for (const plan of ['# Plan\n\nno data here\n', '```json data\n{ not json\n```\n', planMd(planData({ schema: 'spec/1' })), planMd(planData({ tasks: [{ title: 'no number', external: true }] })), planMd(planData({ evidence: 'none' }))]) {
    const { dir } = listRepo({ plan });
    const out = await list(dir);
    assert.deepEqual(out.deliverables[0].items, [], plan);
    assert.ok(warned(out, /^E1: .*plan\/1 data block/), out.warnings.join('\n'));
  }
});

test('E112 R1: a load that throws, or that lacks one of the six functions, rejects with the reason and gives no list', async () => {
  const { dir } = listRepo();
  await assert.rejects(list(dir, { load: () => { throw new Error('markers not found'); } }), /did not load: markers not found/);
  await assert.rejects(list(dir, { load: async () => null }), /does not provide/);
  for (const name of ['planFingerprint', 'tasksFromPlan', 'externalHold', 'normalizePlanAc', 'evidenceHolds', 'evidenceGaps']) {
    const load = () => ({ ...loadReleasePure(), [name]: undefined });
    await assert.rejects(list(dir, { load }), new RegExp(`does not provide ${name}$`), name);
    // Also with nothing to compute: the check comes before any output.
    await assert.rejects(list(dir, { load, deliverables: ['E2'] }), new RegExp(name), name);
  }
});

test('E112 C3: an invalid item in the current list rejects with the text of parseAuthorizeExternal', async () => {
  const { dir } = listRepo();
  await assert.rejects(list(dir, { current: ['E1:T2', 'E1:X'] }), { message: 'authorizeExternal item not recognized: "E1:X"' });
  await assert.rejects(list(dir, { current: 'E1:T2' }), /authorizeExternal must be a list/);
});

test('E112 R3: no deliverable, or an id that is not a card of the roadmap, rejects', async () => {
  const { dir } = listRepo();
  for (const deliverables of [[], undefined]) await assert.rejects(list(dir, { deliverables }), /at least one deliverable/);
  await assert.rejects(list(dir, { deliverables: ['E1', 'E9'] }), /not a card of the roadmap: E9$/);
});

test('E112: a configuration that cannot be read or does not validate rejects, and so does an unreadable roadmap', async () => {
  const bad = listRepo();
  writeFileSync(join(bad.dir, 'release.config.json'), JSON.stringify({ projectContext: '', install: '' }));
  await assert.rejects(list(bad.dir), /gates must be a non-empty list/);
  writeFileSync(join(bad.dir, 'release.config.json'), '{ not json');
  await assert.rejects(list(bad.dir), /release\.config\.json is not valid JSON/);
  const gone = listRepo();
  writeFileSync(join(gone.dir, 'release.config.json'), JSON.stringify(good()));
  writeFileSync(join(gone.dir, 'roadmap.config.json'), '{ not json');
  await assert.rejects(list(gone.dir), /JSON/);
});

test('E112: ref reads the cards and the configuration from that revision', async () => {
  const { root, dir } = listRepo();
  commitOn(root, 'rel', 'docs/plans/roadmap-x/release.config.json', JSON.stringify({ projectContext: '', install: '', locks: [], gates: [LINT, { name: 'ship', cmd: 'make ship', kind: 'exit', restricted: true }] }));
  assert.deepEqual((await list(dir, { ref: 'rel' })).gates.map((g) => g.name), ['ship']);
  assert.deepEqual((await list(dir)).gates.map((g) => g.name), ['g2']);
});

test('E112: an external row whose ac does not name a criterion of the card gives a warning and no item', async () => {
  const evidence = [
    { ac: 'AC1 - the smoke', kind: 'smoke', command: 'npm run smoke', external: true, externalDedupe: 'read only' },
    { ac: 'release smoke', kind: 'smoke', command: 'npm run other', external: true, externalDedupe: 'read only' },
  ];
  const { root, dir } = listRepo({ plan: planMd(planData({ tasks: [], evidence })) });
  const out = await list(dir);
  assert.deepEqual(itemsOf(out), [`E1:AC1@${fpOf(blobAt(root, 'feat/E1'))}`]);
  assert.ok(warned(out, /^E1: .*"release smoke".*does not name a criterion/), out.warnings.join('\n'));
});

// ---- E112 T3: --authorize-external on the command line ----
function listCli(...args) {
  const env = { ...process.env, HOME: mkdtempSync(join(tmpdir(), 'home-')), USERPROFILE: mkdtempSync(join(tmpdir(), 'home-')) };
  delete env.CLAUDE_CONFIG_DIR;
  const r = spawnSync(process.execPath, [PF_CLI, ...args], { encoding: 'utf8', env });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr, json: r.stdout.trim() ? JSON.parse(r.stdout) : null };
}
const ASK = ['--authorize-external', '[]', '--deliverable', 'E1'];
// A refusal: exit 1, only the tool and the reason, no list.
function assertRefused(r, re, label) {
  assert.equal(r.status, 1, `${label}: ${r.stdout}${r.stderr}`);
  assert.deepEqual(Object.keys(r.json), ['tool', 'error'], label);
  assert.equal(r.json.tool, 'release-authorizations');
  assert.match(r.json.error, re, label);
}

test('E112 AC2: the command prints the list and exits 0 without running the permission preflight', () => {
  const { root, dir } = listRepo();
  const fp = fpOf(blobAt(root, 'refs/heads/feat/E1'));
  const r = listCli(dir, ...ASK);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(r.json.tool, 'release-authorizations');
  assert.deepEqual(itemsOf(r.json), [`E1:T2@${fp}`, `E1:AC1@${fp}`]);
  assert.deepEqual(Object.keys(r.json), ['tool', 'authorizes', 'deliverables', 'gates', 'warnings']);
  assertAuthorizesNothing(r.json);
  const held = listCli(dir, '--authorize-external', JSON.stringify([`E1:T2@${fp}`, 'gate:g2']), '--deliverable', 'E1');
  assert.deepEqual(itemsOf(held.json), [`E1:AC1@${fp}`]);
  assert.deepEqual(held.json.gates, []);
});

test('E112 AC2: --deliverable takes several ids, and --branch-prefix, --plan-ref and --ref reach the list', () => {
  const { root, dir } = listRepo({ branch: 'work/E1' });
  const fp = fpOf(blobAt(root, 'refs/heads/work/E1'));
  const both = listCli(dir, '--authorize-external', '[]', '--deliverable', 'E1,E2', '--branch-prefix', 'work/');
  assert.deepEqual(both.json.deliverables.map((d) => [d.id, d.planSource, d.fingerprint]), [['E1', 'refs/heads/work/E1', fp], ['E2', null, null]]);
  const given = listCli(dir, ...ASK, '--plan-ref', 'work/E1');
  assert.deepEqual([given.json.deliverables[0].planSource, given.json.deliverables[0].fingerprint], ['work/E1', fp]);
  commitOn(root, 'rel', 'docs/plans/roadmap-x/release.config.json', JSON.stringify({ projectContext: '', install: '', locks: [], gates: [LINT, { name: 'ship', cmd: 'make ship', kind: 'exit', restricted: true }] }));
  assert.deepEqual(listCli('--ref', 'rel', dir, ...ASK).json.gates.map((g) => g.name), ['ship']);
  assertRefused(listCli(dir, ...ASK, '--plan-ref', 'no-such-rev'), /--plan-ref does not resolve/, 'plan-ref');
});

test('E112 AC2: without --deliverable the command refuses and gives no list', () => {
  const { dir } = listRepo();
  assertRefused(listCli(dir, '--authorize-external', '[]'), /at least one deliverable/, 'absent');
  assertRefused(listCli(dir, '--authorize-external', '[]', '--deliverable', ','), /at least one deliverable/, 'empty');
});

test('E112 C3: a missing, malformed or invalid current list is refused', () => {
  const { dir } = listRepo();
  assertRefused(listCli(dir, '--deliverable', 'E1', '--authorize-external'), /--authorize-external needs a value/, 'last');
  assertRefused(listCli(dir, '--authorize-external', '--deliverable', 'E1'), /--authorize-external needs a value/, 'before a flag');
  assertRefused(listCli(dir, '--authorize-external', 'E1:T2', '--deliverable', 'E1'), /--authorize-external is not JSON/, 'not JSON');
  assertRefused(listCli(dir, '--authorize-external', '["E1:X"]', '--deliverable', 'E1'), /^authorizeExternal item not recognized: "E1:X"$/, 'item');
});

test('E112: a flag without its value, a repeated or extra argument and a missing folder are refused', () => {
  const { dir } = listRepo();
  for (const [args, re] of [
    [[dir, '--authorize-external', '[]', '--deliverable'], /--deliverable needs a value/],
    [[dir, ...ASK, '--plan-ref'], /--plan-ref needs a value/],
    [[dir, ...ASK, '--branch-prefix'], /--branch-prefix needs a value/],
    [[dir, ...ASK, '--ref'], /--ref needs a value/],
    [[dir, '--ref', ...ASK], /--ref needs a value/],
    [[dir, ...ASK, '--deliverable', 'E2'], /unexpected argument/],
    [[dir, 'E2', ...ASK], /unexpected argument/],
    [ASK, /roadmap folder is required/],
    [[dir, '--authorize-external', '[]', '--deliverable', 'E9'], /not a card of the roadmap: E9/],
  ]) assertRefused(listCli(...args), re, args.join(' '));
});

test('E112: next to --declare-permissions or --forget-permissions the command is refused and no declaration is stored or removed', () => {
  const { root, dir } = listRepo();
  const file = join(root, '.git', DECL_FILE);
  for (const extra of [['--declare-permissions', 'granted'], ['--declare-permissions'], ['--forget-permissions']]) {
    assertRefused(listCli(dir, ...ASK, ...extra), /does not go with --declare-permissions or --forget-permissions/, extra.join(' '));
    assert.equal(existsSync(file), false, extra.join(' '));
  }
  writeFileSync(file, 'kept');
  assertRefused(listCli(dir, '--forget-permissions', ...ASK), /does not go with/, 'forget');
  assertRefused(listCli(dir, '--declare-permissions', ...ASK), /does not go with/, 'declare before the list');
  assert.equal(readFileSync(file, 'utf8'), 'kept');
});

test('E112: --deliverable, --plan-ref or --branch-prefix without --authorize-external is a usage error and no preflight runs', () => {
  const { root, dir } = listRepo();
  for (const extra of [['--deliverable', 'E1'], ['--plan-ref', 'main'], ['--branch-prefix', 'work/']]) {
    const r = listCli(dir, ...extra, '--declare-permissions', 'granted');
    assert.equal(r.status, 2, extra.join(' '));
    assert.equal(r.stdout, '', extra.join(' '));
    assert.match(r.stderr, /--authorize-external <json list> --deliverable/, extra.join(' '));
    assert.equal(existsSync(join(root, '.git', DECL_FILE)), false);
  }
  const swallowed = listCli(dir, '--declare-permissions', '--branch-prefix', 'x');
  assert.equal(swallowed.status, 2);
  assert.equal(existsSync(join(root, '.git', DECL_FILE)), false);
});

// A repository with a worktree on the branch alvo, clean and with rerere never configured.
function recheckRepo() {
  const base = mkdtempSync(join(tmpdir(), 'pfr-'));
  const repo = join(base, 'repo');
  const wt = join(base, 'wt');
  mkdirSync(repo);
  git(repo, 'init', '-q', '-b', 'main');
  writeFileSync(join(repo, 'a.txt'), 'a\n');
  git(repo, 'add', 'a.txt');
  git(repo, 'commit', '-q', '-m', 'a');
  git(repo, 'worktree', 'add', '-q', '-b', 'alvo', wt);
  return { base, repo, wt, head: git(wt, 'rev-parse', 'HEAD').trim() };
}
const recheckRun = (...args) => spawnSync(process.execPath, [PF_CLI, 'recheck', ...args], { encoding: 'utf8' });
const recheckFlags = ({ repo, wt, head }, over = {}) => Object.entries({ repo, worktree: wt, branch: 'alvo', expect: head, ...over })
  .flatMap(([k, v]) => [`--${k}`, v]);
function recheckJson(r, status = 0) {
  assert.equal(r.status, status, r.stderr);
  assert.match(r.stdout, /^[^\n]+\n$/);
  return JSON.parse(r.stdout);
}
const measured = (head, over = {}) => ({ tool: 'release-preflight', command: 'recheck', ok: false, targetHead: head, clean: true, merging: false, why: '', ...over });

test('E125 AC3: recheck dá ok no caso limpo e grava rerere.enabled', () => {
  const at = recheckRepo();
  assert.throws(() => git(at.repo, 'config', '--local', '--get', 'rerere.enabled'));
  assert.deepEqual(recheckJson(recheckRun(...recheckFlags(at))), measured(at.head, { ok: true }));
  assert.equal(git(at.repo, 'config', '--local', '--get', 'rerere.enabled').trim(), 'true');
});

test('E125 C3: recheck dá ok false com cabeça diferente, arquivo sujo, MERGE_HEAD, ramo diferente ou HEAD destacado', () => {
  const check = (at, over, expected) => assert.deepEqual(recheckJson(recheckRun(...recheckFlags(at, over))), measured(at.head, expected));
  const other = '0'.repeat(40);
  const moved = recheckRepo();
  check(moved, { expect: other }, { why: `HEAD is ${moved.head}, expected ${other}` });
  // A prefix of the head is not the head.
  check(moved, { expect: moved.head.slice(0, 7) }, { why: `HEAD is ${moved.head}, expected ${moved.head.slice(0, 7)}` });
  check(recheckRepo(), { branch: 'main' }, { why: 'branch is alvo, expected main' });
  const detached = recheckRepo();
  git(detached.wt, 'checkout', '-q', '--detach');
  check(detached, {}, { why: 'detached HEAD' });
  const untracked = recheckRepo();
  writeFileSync(join(untracked.wt, 'new.txt'), 'n\n');
  check(untracked, {}, { clean: false, why: 'worktree not clean' });
  const edited = recheckRepo();
  writeFileSync(join(edited.wt, 'a.txt'), 'b\n');
  check(edited, {}, { clean: false, why: 'worktree not clean' });
  // The strategy ours keeps the tree, so MERGE_HEAD is the only thing wrong.
  const merging = recheckRepo();
  git(merging.repo, 'commit', '-q', '--allow-empty', '-m', 'side');
  git(merging.wt, 'merge', '-q', '--no-commit', '--no-ff', '-s', 'ours', 'main');
  check(merging, {}, { merging: true, why: 'merge in progress' });
});

test('E125 C3: recheck sem conseguir gravar rerere.enabled dá ok false', () => {
  const at = recheckRepo();
  const r = recheckJson(recheckRun(...recheckFlags(at, { repo: join(at.base, 'absent') })));
  assert.deepEqual(r, measured(at.head, { why: 'cannot set rerere.enabled' }));
});

test('E125 C3: recheck sai 1 com ok false quando rev-parse HEAD ou status --porcelain falham', () => {
  const at = recheckRepo();
  const unborn = join(at.base, 'unborn');
  mkdirSync(unborn);
  git(unborn, 'init', '-q', '-b', 'alvo');
  assert.deepEqual(recheckJson(recheckRun(...recheckFlags(at, { worktree: unborn })), 1),
    measured('', { clean: false, why: 'git rev-parse HEAD failed' }));
  writeFileSync(git(at.wt, 'rev-parse', '--git-path', 'index').trim(), 'not an index');
  assert.deepEqual(recheckJson(recheckRun(...recheckFlags(at)), 1),
    measured(at.head, { clean: false, why: 'git status --porcelain failed' }));
});

test('E125 C3: recheck dá ok false quando --worktree não é o topo de uma worktree de --repo', () => {
  const at = recheckRepo();
  const refused = (worktree, head = at.head) => assert.deepEqual(recheckJson(recheckRun(...recheckFlags(at, { worktree, expect: head }))),
    measured(head, { why: `${worktree} is not the top of a worktree of ${at.repo}` }), worktree);
  const clone = join(at.base, 'clone');
  git(at.base, 'clone', '-q', '--branch', 'alvo', at.repo, clone);
  refused(clone);
  const other = recheckRepo();
  refused(other.wt, other.head);
  const sub = join(at.wt, 'sub');
  mkdirSync(sub);
  refused(sub);
});

const recheckEnv = (env, ...args) => spawnSync(process.execPath, [PF_CLI, 'recheck', ...args], { encoding: 'utf8', env: { ...process.env, ...env } });

test('E125 C3: recheck ignora as variáveis do ambiente que apontam o git para outro lugar', () => {
  const at = recheckRepo();
  const gitDir = git(at.wt, 'rev-parse', '--absolute-git-dir').trim();
  // A plain folder with the same files: only GIT_DIR would make it pass for the worktree.
  const plain = join(at.base, 'plain');
  mkdirSync(plain);
  writeFileSync(join(plain, 'a.txt'), 'a\n');
  const r = recheckJson(recheckEnv({ GIT_DIR: gitDir }, ...recheckFlags(at, { worktree: plain })), 1);
  assert.deepEqual(r, measured('', { clean: false, why: 'git rev-parse HEAD failed' }));
  // On the right worktree each variable is dropped: that worktree is measured and its repository gets the setting.
  const other = recheckRepo();
  for (const [key, value] of [['GIT_DIR', join(other.repo, '.git')], ['GIT_COMMON_DIR', join(other.repo, '.git')],
    ['GIT_WORK_TREE', other.wt], ['GIT_INDEX_FILE', join(at.base, 'no-index')]]) {
    const right = recheckRepo();
    assert.deepEqual(recheckJson(recheckEnv({ [key]: value }, ...recheckFlags(right))), measured(right.head, { ok: true }), key);
    assert.equal(git(right.repo, 'config', '--local', '--get', 'rerere.enabled').trim(), 'true', key);
  }
  assert.throws(() => git(other.repo, 'config', '--local', '--get', 'rerere.enabled'));
});

test('E125 AC3: recheck aceita um caminho que o git resolve por link até o topo da worktree', () => {
  const at = recheckRepo();
  const link = join(at.base, 'link');
  symlinkSync(at.wt, link, 'junction');
  assert.deepEqual(recheckJson(recheckRun(...recheckFlags(at, { worktree: link }))), measured(at.head, { ok: true }));
});

test('E125 C3: recheck vê arquivo não rastreado e submódulo sujo mesmo que a configuração os esconda', () => {
  const dirty = (at, head) => assert.deepEqual(recheckJson(recheckRun(...recheckFlags(at, { expect: head }))),
    measured(head, { clean: false, why: 'worktree not clean' }));
  const untracked = recheckRepo();
  git(untracked.repo, 'config', 'status.showUntrackedFiles', 'no');
  writeFileSync(join(untracked.wt, 'new.txt'), 'n\n');
  dirty(untracked, untracked.head);
  const nested = recheckRepo();
  const sub = join(nested.wt, 'sub');
  mkdirSync(sub);
  git(sub, 'init', '-q', '-b', 'main');
  writeFileSync(join(sub, 's.txt'), 's\n');
  git(sub, 'add', 's.txt');
  git(sub, 'commit', '-q', '-m', 's');
  git(nested.wt, 'add', 'sub');
  git(nested.wt, 'commit', '-q', '-m', 'sub');
  git(nested.repo, 'config', 'diff.ignoreSubmodules', 'all');
  writeFileSync(join(sub, 's.txt'), 'changed\n');
  dirty(nested, git(nested.wt, 'rev-parse', 'HEAD').trim());
});

test('E125 AC3: recheck não recusa por haver uma tag com o nome do ramo', () => {
  const at = recheckRepo();
  git(at.repo, 'tag', 'alvo', at.head);
  assert.deepEqual(recheckJson(recheckRun(...recheckFlags(at))), measured(at.head, { ok: true }));
});

test('E125 AC3: recheck sem --expect sai 2', () => {
  const at = recheckRepo();
  const all = recheckFlags(at);
  const without = (flag) => all.filter((_, i) => all[i - (i % 2)] !== flag);
  for (const args of [without('--expect'), without('--repo'), without('--worktree'), without('--branch'),
    [...all, 'extra'], [...all, '--other', 'x'], all.slice(0, -1), [...without('--expect'), '--expect', '']]) {
    const r = recheckRun(...args);
    assert.equal(r.status, 2, args.join(' '));
    assert.equal(r.stdout, '', args.join(' '));
    assert.match(r.stderr, /preflight\.mjs recheck --repo <repo> --worktree <wt> --branch <name> --expect <sha>/, args.join(' '));
  }
  assert.throws(() => git(at.repo, 'config', '--local', '--get', 'rerere.enabled'));
});

// ---- E126: discover --compact ----
const E126_KEYS = ['acceptance', 'acceptanceOmitted', 'deps', 'id', 'mergeFound', 'mergeSha', 'onTarget', 'status'];
const e126ById = (data) => Object.fromEntries(data.cards.map((c) => [c.id, c]));
// Panel with E2 on-branch, its evidence column naming a commit already made.
function e126FinishedRepo() {
  const { root } = discRepo(panelEdit(['| E1 | integrated | - | - |', '| E2 | executing | - | - |', '| E3 | discarded | - | - |']));
  const sha = headOf(root);
  commitState(root, (t) => t.replace(/^\| E2 \|.*$/m, `| E2 | on-branch | \`${sha}\` | - |`), 'on branch');
  return root;
}

test('E126: discover compact deixa só os campos do workflow no card integrado, na-branch no alvo e descartado', () => {
  const root = e126FinishedRepo();
  const plain = e126ById(disc(root));
  const compact = e126ById(disc(root, { compact: true }));
  assert.equal(plain.E1.onTarget, true);
  assert.equal(plain.E2.onTarget, true);
  for (const id of ['E1', 'E2', 'E3']) {
    assert.deepEqual(Object.keys(compact[id]).sort(), E126_KEYS, id);
    assert.deepEqual(compact[id].acceptance, [], id);
    assert.equal(compact[id].acceptanceOmitted, true, id);
    for (const k of ['id', 'status', 'deps', 'onTarget', 'mergeFound', 'mergeSha']) assert.deepEqual(compact[id][k], plain[id][k], `${id}.${k}`);
  }
});

test('E126 C3 C6: discover compact deixa completo o card que ainda pode ser candidato', () => {
  // Real reads: the merge of E1 was interrupted, E2 has several segments, E3 is blocked; then off target and a found merge.
  const rows = [
    ['| E1 | executing | - | - |', '| E2 | code: discarded; docs: executing | - | - |', '| E3 | blocked | - | - |'],
    ['| E1 | on-branch | - | - |', '| E2 | integrated | - | - |', '| E3 | executing | - | - |'],
    ['| E1 | code: discarded; docs: executing | - | - |', '| E2 | discarded | - | - |', '| E3 |  | - | - |'],
  ];
  const merged = [['E1'], [], ['E1', 'E2']];
  rows.forEach((panelRows, n) => {
    const { root } = discRepo(panelEdit(panelRows));
    // An orphan branch: the integration branch (main) is not its ancestor, so a finished word alone is off target.
    git(root, 'checkout', '-q', '--orphan', 'rel');
    git(root, 'commit', '-q', '-m', 'orphan');
    for (const id of merged[n]) git(root, 'commit', '-q', '--allow-empty', '-m', `merge: ${id} in rel`);
    const plain = disc(root, { ref: 'rel' });
    for (const id of merged[n]) {
      assert.equal(e126ById(plain)[id].mergeFound, true, `${n} ${id}`);
      assert.equal(e126ById(plain)[id].onTarget, true, `${n} ${id}`);
    }
    for (const c of plain.cards.filter((c) => !merged[n].includes(c.id))) assert.equal(c.onTarget, false, `${n} ${c.id}`);
    assert.deepEqual(disc(root, { ref: 'rel', compact: true }), plain, `repo ${n}`);
  });
  const { root } = discRepo();
  const vocab = disc(root);
  const card = (status, onTarget = false, mergeFound = false) => ({ id: 'E1', title: 't', deps: [], status, onTarget, mergeFound, mergeSha: '', acceptance: [] });
  for (const c of [
    card('integrated'), card('on-branch'), card('blocked', true), card('executing', true), card('executing', true, true),
    card('code: discarded; docs: executing'), card('code: discarded; docs: executing', true, true),
    card('discarded', true, true), card('discarded', false, true), card(''), card('', true),
    card('Code: integrated', true), card('código: integrated', true),
  ]) assert.equal(compactCard(c, vocab), c, `${c.status} onTarget=${c.onTarget} mergeFound=${c.mergeFound}`);
  // The same words alone do compact, so the identity above is not vacuous.
  for (const c of [card('integrated', true), card('on-branch', true), card('code: integrated; docs: executing', true), card('discarded'), card('code: discarded; docs: discarded')]) {
    assert.deepEqual(Object.keys(compactCard(c, vocab)).sort(), E126_KEYS, c.status);
  }
});

// The fixture with `n` finished cards after E3: one card block with criteria in the strategy and one integrated panel row each.
const e126Many = (n) => (name, text) => {
  const ids = Array.from({ length: n }, (_, i) => `E${i + 4}`);
  if (name === 'strategy.md') {
    const blocks = ids.map((id) => [
      `<!-- roadmap:card id=${id} phase=main-flow track=engineering priority=Must size="not estimated" depends=E1 reqs=REQ-001 critical=true -->`,
      `### ${id} -- Finished work ${id}`, '', 'Why: REQ-001.', '', '<!-- roadmap:acceptance -->',
      `1. Given a finished item ${id}, when the user opens it, then it is shown. {verify: test; evidence: node --test tests/${id}.test.mjs}`,
      `2. Given a finished item ${id}, when the user reloads, then the same item is shown. {verify: smoke; evidence: node scripts/smoke.mjs ${id}}`,
      '<!-- /roadmap:acceptance -->', '<!-- /roadmap:card -->', '', '',
    ].join('\n'));
    return text.replace('## Gates and verification', () => `${blocks.join('')}## Gates and verification`);
  }
  if (name === 'state.md') return text.replace('<!-- /roadmap:panel -->', () => `${ids.map((id) => `| ${id} | integrated | - | - |\n`).join('')}<!-- /roadmap:panel -->`);
  return text;
};

test('E126 AC1: discover --compact --slice 0 pede menos fatias num roadmap com muitos cards terminados', (t) => {
  const { root } = discRepo(e126Many(24));
  const slicesOf = (...extra) => {
    const r = discCli(...sliceArgs(root, 'n-c'), ...extra, '--slice', '0');
    assert.equal(r.status, 0, r.stdout + r.stderr);
    return JSON.parse(r.stdout).slices;
  };
  const plain = slicesOf();
  const compact = slicesOf('--compact');
  t.diagnostic(`slices ${plain} -> ${compact}`);
  assert.ok(compact < plain, `slices ${plain} -> ${compact}`);
});

test('E126 C4: discover --compact assina os dados compactados, com e sem --slice', () => {
  const { root } = discRepo(e126Many(24));
  const expected = canon(disc(root, { compact: true }));
  assert.equal(expected.cards.filter((c) => !('title' in c)).length, 24);
  const args = [...sliceArgs(root, 'n-k'), '--compact'];
  const envs = [];
  do {
    const k = envs.length;
    const r = discCli(...args, '--slice', String(k));
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const e = JSON.parse(r.stdout);
    assert.deepEqual(checkSlice(e, { tool: 'release-discovery', command: 'discover', nonce: 'n-k', slice: k }), { ok: true, why: null });
    envs.push(e);
  } while (envs.length < envs[0].slices);
  assert.ok(envs.length > 1, `slices ${envs.length}`);
  const joined = joinSlices(envs);
  assert.equal(joined.ok, true, joined.why);
  assert.deepEqual(JSON.parse(joined.text), expected);
  const past = discCli(...args, '--slice', String(envs.length));
  assert.equal(past.status, 1, past.stdout + past.stderr);
  // The flag takes no value: it is accepted before the pairs too.
  const whole = discCli('--compact', ...sliceArgs(root, 'n-k'));
  assert.equal(whole.status, 0, whole.stdout + whole.stderr);
  const out = JSON.parse(whole.stdout);
  assert.deepEqual(out.data, expected);
  assert.equal(out.digest, fnv1a(JSON.stringify(canon({ nonce: 'n-k', data: out.data }))));
});

test('E126: sem compact o card terminado sai como hoje', () => {
  const root = e126FinishedRepo();
  const plain = e126ById(disc(root));
  assert.equal(plain.E1.title, 'Walking skeleton');
  assert.ok(plain.E1.onTargetEvidence);
  assert.deepEqual(disc(root, { compact: false }), disc(root));
  const r = discCli(...sliceArgs(root, 'n-p'));
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.deepEqual(JSON.parse(r.stdout).data, canon(disc(root)));
});

test('P1.4: preflight --help --json returns schema and exits 0', () => {
  const cli = fileURLToPath(new URL('./preflight.mjs', import.meta.url));
  const r = spawnSync(process.execPath, [cli, '--help', '--json'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  assert.equal(out.tool, 'release-preflight');
  assert.deepEqual(out.commands, ['preflight', 'discover', 'recheck']);
  assert.ok(out.flags.includes('--authorize-external'));
});

test('P0.2/PT-032: discoverRoadmap with --ref returns non-null checkerSummary without false unknown-id errors', () => {
  const { root, dir } = discRepo();
  // `main` has the roadmap without check-roadmap.mjs -> branch `no-checker`
  git(root, 'branch', 'no-checker');
  // `rel` adds check-roadmap.mjs
  git(root, 'checkout', '-q', '-b', 'rel');
  writeFileSync(join(dir, 'check-roadmap.mjs'), '// checker\n');
  git(root, 'add', '.');
  git(root, 'commit', '-q', '-m', 'add checker on rel');
  // `rel-err` introduces duplicate REQ-001 in requirements.md
  git(root, 'checkout', '-q', '-b', 'rel-err', 'rel');
  const reqPath = join(dir, 'requirements.md');
  writeFileSync(reqPath, readFileSync(reqPath, 'utf8').replace('<!-- /roadmap:requirements -->', '| REQ-001 | dup | Must | - | - | - |\n<!-- /roadmap:requirements -->'));
  git(root, 'commit', '-q', '-am', 'dup req');
  // Remove roadmap from working tree on `main` so --ref cannot lean on disk files
  git(root, 'checkout', '-q', 'main');
  git(root, 'rm', '-rq', 'docs/plans/roadmap-x');
  git(root, 'commit', '-q', '-m', 'drop roadmap on main');

  const clean = disc(root, { ref: 'rel' });
  assert.equal(clean.readFrom, 'rel');
  assert.ok(clean.checkerSummary !== null);
  assert.equal(clean.checkerSummary.folder, 'docs/plans/roadmap-x/');
  assert.equal(clean.checkerSummary.errors, 0, JSON.stringify(clean.checkerSummary));
  assert.deepEqual(clean.checkerSummary.errorCodes, []);
  assert.equal(clean.checkerSummary.stale, false);

  const onNoChecker = disc(root, { ref: 'no-checker' });
  assert.equal(onNoChecker.readFrom, 'no-checker');
  assert.ok(onNoChecker.checkerSummary !== null);
  assert.equal(onNoChecker.checkerSummary.errors, 0, JSON.stringify(onNoChecker.checkerSummary));
  assert.equal(onNoChecker.checkerSummary.stale, true);

  const broken = disc(root, { ref: 'rel-err' });
  assert.ok(broken.checkerSummary !== null);
  assert.ok(broken.checkerSummary.errors > 0);
  assert.ok(broken.checkerSummary.errorCodes.includes('duplicate-id'), JSON.stringify(broken.checkerSummary));
});
