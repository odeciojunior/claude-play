// E23: run-record.mjs grava, le e consulta o registro da execucao (run.json).
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { canon, fnv1a } from '../lib/plan-digest.mjs';
import { skipReview } from '../lib/release-shared.mjs';
import { loadPure } from '../skills/roadmap-release/workflow/load-pure.mjs';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'run-record.mjs');
const DIR = 'docs/plans/x-E9/';
const TRAILER = 'Co-Authored-By: Claude <noreply@anthropic.com>';
const VERSION = JSON.parse(readFileSync(join(dirname(SCRIPT), '..', '.claude-plugin', 'plugin.json'), 'utf8')).version;

const git = (repo, ...a) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8' }).trim();
const rr = (...a) => execFileSync(process.execPath, [SCRIPT, ...a], { encoding: 'utf8' });
const payload = (o) => encodeURIComponent(JSON.stringify(o)).replace(/'/g, '%27');

function makeRepo() {
  const repo = mkdtempSync(join(tmpdir(), 'run-record-'));
  git(repo, 'init', '-q');
  git(repo, 'config', 'user.email', 't@example.com');
  git(repo, 'config', 'user.name', 'T');
  git(repo, 'config', 'commit.gpgsign', 'false');
  mkdirSync(join(repo, DIR), { recursive: true });
  writeFileSync(join(repo, DIR, 'spec.md'), 'spec\n');
  writeFileSync(join(repo, DIR, 'plan.md'), 'plan\n');
  git(repo, 'add', '.');
  git(repo, 'commit', '-q', '-m', 'base');
  return repo;
}
const commitFile = (repo, rel, text) => {
  writeFileSync(join(repo, rel), text);
  git(repo, 'add', rel);
  git(repo, 'commit', '-q', '-m', `edit ${rel}`);
};
const readRun = (repo) => JSON.parse(readFileSync(join(repo, DIR, 'run.json'), 'utf8'));

const PREP = { targetHead: 'abc', gatesKey: 'k1', baseline: { G1: 'ok' } };

test('run-record approve writes run.json and commits only it', () => {
  const repo = makeRepo();
  try {
    const before = git(repo, 'rev-list', '--count', 'HEAD');
    writeFileSync(join(repo, 'loose.txt'), 'x');
    git(repo, 'add', 'loose.txt');
    rr('approve', repo, DIR, 'E9', 'spec,plan', '-', payload({ prep: PREP, trailer: TRAILER }));
    const run = readRun(repo);
    assert.equal(run.schema, 'run/1');
    assert.deepEqual(run.spec, { spec: git(repo, 'rev-parse', `HEAD:${DIR}spec.md`) });
    assert.deepEqual(run.plan, {
      spec: git(repo, 'rev-parse', `HEAD:${DIR}spec.md`),
      plan: git(repo, 'rev-parse', `HEAD:${DIR}plan.md`),
    });
    assert.deepEqual(run.prep, PREP);
    assert.equal(Number(git(repo, 'rev-list', '--count', 'HEAD')), Number(before) + 1);
    assert.match(git(repo, 'log', '-1', '--format=%B'), /^E9: run record \(spec,plan\)/);
    assert.ok(git(repo, 'log', '-1', '--format=%B').includes(TRAILER));
    assert.equal(git(repo, 'show', '--name-only', '--format=', 'HEAD'), `${DIR}run.json`);
    assert.equal(git(repo, 'diff', '--cached', '--name-only'), 'loose.txt');
  } finally { rmSync(repo, { recursive: true, force: true }); }
});

test('run-record approve merges stages and keeps prep', () => {
  const repo = makeRepo();
  try {
    rr('approve', repo, DIR, 'E9', 'spec,plan', '-', payload({ prep: PREP, trailer: TRAILER }));
    const at = git(repo, 'rev-parse', 'HEAD');
    rr('approve', repo, DIR, 'E9', 'final', 'tip1', payload({ trailer: TRAILER }));
    const run = readRun(repo);
    const k = JSON.parse(rr('key', repo, DIR));
    assert.deepEqual(run.final, { spec: k.spec, plan: k.plan, tree: k.tree, target: 'tip1', version: VERSION, at });
    assert.ok(run.spec && run.plan);
    assert.deepEqual(run.prep, PREP);
  } finally { rmSync(repo, { recursive: true, force: true }); }
});

test('E122: key prints the plugin version and approve records it in final', () => {
  const repo = makeRepo();
  try {
    assert.match(VERSION, /^\d+\.\d+\.\d+/);
    assert.equal(JSON.parse(rr('key', repo, DIR)).version, VERSION);
    rr('approve', repo, DIR, 'E9', 'final', '-', payload({ trailer: TRAILER }));
    assert.equal(readRun(repo).final.version, VERSION);
  } finally { rmSync(repo, { recursive: true, force: true }); }
});

test('E122: key signs everything it prints, and a changed character in any field breaks the check', () => {
  const repo = makeRepo();
  try {
    const signed = ({ digest, ...rest }) => digest === fnv1a(JSON.stringify(canon(rest)));
    // troca o primeiro caractere do primeiro texto achado no valor; null vira texto
    const mutate = (v) => {
      if (typeof v === 'string') return `${v[0] === 'x' ? 'y' : 'x'}${v.slice(1)}`;
      if (v === null) return 'x';
      const [k] = Object.keys(v);
      return { ...v, [k]: mutate(v[k]) };
    };
    const check = () => {
      const out = JSON.parse(rr('key', repo, DIR));
      assert.deepEqual(Object.keys(out), ['recorded', 'spec', 'plan', 'tree', 'version', 'digest']);
      assert.ok(signed(out));
      for (const f of Object.keys(out)) assert.ok(!signed({ ...out, [f]: mutate(out[f]) }), f);
      return out;
    };
    assert.equal(check().recorded, null);
    rr('approve', repo, DIR, 'E9', 'spec', '-', payload({ trailer: TRAILER }));
    assert.equal(check().recorded.schema, 'run/1');
    // o digest e so da saida de key: o run.json commitado nao o leva
    assert.ok(!('digest' in readRun(repo)));
  } finally { rmSync(repo, { recursive: true, force: true }); }
});

test('E122: approve with at records the tree of that commit; without at, the tree of HEAD', () => {
  const repo = makeRepo();
  try {
    commitFile(repo, `${DIR}reviews.md`, 'log\n');
    const at = git(repo, 'rev-parse', 'HEAD');
    const atTree = JSON.parse(rr('key', repo, DIR)).tree;
    commitFile(repo, 'later.txt', 'z\n');
    const headTree = JSON.parse(rr('key', repo, DIR)).tree;
    assert.notEqual(headTree, atTree);
    rr('approve', repo, DIR, 'E9', 'final', 'tip1', payload({ at, roadmapDir: 'docs/plans/roadmap-x/', trailer: TRAILER }));
    const withAt = readRun(repo);
    assert.equal(withAt.final.tree, atTree);
    assert.notEqual(withAt.final.tree, headTree);
    assert.equal(withAt.final.target, 'tip1');
    assert.ok(!('at' in withAt));
    assert.equal(withAt.final.at, at);
    assert.equal(withAt.final.roadmapDir, 'docs/plans/roadmap-x/');
    rr('approve', repo, DIR, 'E9', 'final', 'tip1', payload({ trailer: TRAILER }));
    assert.equal(readRun(repo).final.tree, headTree);
  } finally { rmSync(repo, { recursive: true, force: true }); }
});

test('E122: approve refuses a bad at, with no new commit and run.json untouched', () => {
  const repo = makeRepo();
  try {
    const head = git(repo, 'rev-parse', 'HEAD');
    const side = git(repo, 'commit-tree', `${head}^{tree}`, '-p', head, '-m', 'side');
    rr('approve', repo, DIR, 'E9', 'spec', '-', payload({ trailer: TRAILER }));
    const file = join(repo, DIR, 'run.json');
    const before = [git(repo, 'rev-parse', 'HEAD'), readFileSync(file, 'utf8'), git(repo, 'status', '--porcelain')];
    const bad = {
      'not 40 hex digits': head.slice(0, 12),
      'a ref name': 'HEAD',
      'an empty value': '',
      'no such commit': '0123456789'.repeat(4),
      'not an ancestor of HEAD': side,
    };
    for (const [why, at] of Object.entries(bad)) {
      const r = spawnSync(process.execPath, [SCRIPT, 'approve', repo, DIR, 'E9', 'final', 'tip1', payload({ at, trailer: TRAILER })], { encoding: 'utf8' });
      assert.notEqual(r.status, 0, why);
      assert.match(r.stderr, /^invalid at/, why);
      assert.deepEqual([git(repo, 'rev-parse', 'HEAD'), readFileSync(file, 'utf8'), git(repo, 'status', '--porcelain')], before, why);
    }
  } finally { rmSync(repo, { recursive: true, force: true }); }
});

test('run-record key ignores run.json and reviews.md in the tree key', () => {
  const repo = makeRepo();
  try {
    const k0 = JSON.parse(rr('key', repo, DIR));
    assert.equal(k0.recorded, null);
    assert.equal(k0.spec, git(repo, 'rev-parse', `HEAD:${DIR}spec.md`));
    assert.equal(k0.plan, git(repo, 'rev-parse', `HEAD:${DIR}plan.md`));
    commitFile(repo, `${DIR}reviews.md`, 'log\n');
    assert.equal(JSON.parse(rr('key', repo, DIR)).tree, k0.tree);
    rr('approve', repo, DIR, 'E9', 'spec', '-', payload({ trailer: TRAILER }));
    const k1 = JSON.parse(rr('key', repo, DIR));
    assert.equal(k1.tree, k0.tree);
    assert.equal(k1.recorded.schema, 'run/1');
    commitFile(repo, 'other.txt', 'y\n');
    assert.notEqual(JSON.parse(rr('key', repo, DIR)).tree, k0.tree);
  } finally { rmSync(repo, { recursive: true, force: true }); }
});

test('run-record baseline prints the matching prep or exits 1', () => {
  const repo = makeRepo();
  try {
    const branch = git(repo, 'rev-parse', '--abbrev-ref', 'HEAD');
    const head = git(repo, 'rev-parse', 'HEAD');
    const prep = { targetHead: '', gatesKey: 'k1', baseline: { G1: 'ok' } };
    // grava com o alvo = ponta atual (a ponta antes do commit do registro)
    prep.targetHead = head;
    rr('approve', repo, DIR, 'E9', 'spec,plan', '-', payload({ prep, trailer: TRAILER }));
    const target = git(repo, 'rev-parse', 'HEAD~1');
    const ok = JSON.parse(rr('baseline', repo, target, 'k1', `${branch}:${DIR}`));
    assert.deepEqual(ok, prep);
    const wrongKey = spawnSync(process.execPath, [SCRIPT, 'baseline', repo, target, 'k2', `${branch}:${DIR}`], { encoding: 'utf8' });
    assert.equal(wrongKey.status, 1);
    assert.equal(wrongKey.stdout, '');
    const wrongTip = spawnSync(process.execPath, [SCRIPT, 'baseline', repo, 'HEAD', 'k1', `${branch}:${DIR}`], { encoding: 'utf8' });
    assert.equal(wrongTip.status, 1);
    assert.equal(wrongTip.stdout, '');
    const bad = spawnSync(process.execPath, [SCRIPT, 'baseline', repo], { encoding: 'utf8' });
    assert.equal(bad.status, 2);
    assert.ok(!existsSync(join(repo, 'nope')));
  } finally { rmSync(repo, { recursive: true, force: true }); }
});

const run = (...a) => spawnSync(process.execPath, [SCRIPT, ...a], { encoding: 'utf8' });
const prepPath = (repo, key) => join(repo, '.git', `run-record-prep-${key}.json`);

test('E99: baseline without branch:dir pairs reads only the prep file (C5)', () => {
  const repo = makeRepo();
  try {
    const head = git(repo, 'rev-parse', 'HEAD');
    const recorded = { targetHead: head, gatesKey: 'k1', baseline: { G1: 'run.json' } };
    rr('approve', repo, DIR, 'E9', 'spec', '-', payload({ prep: recorded, trailer: TRAILER }));
    // a run.json matches this target and gates key, but with no pair named it is never read
    const none = run('baseline', repo, head, 'k1');
    assert.equal(none.status, 1, none.stderr);
    assert.equal(none.stdout, '');
    const saved = { targetHead: head, gatesKey: 'k1', baseline: { G1: 'prep' } };
    rr('prep', repo, payload(saved));
    const ok = run('baseline', repo, head, 'k1');
    assert.equal(ok.status, 0, ok.stderr);
    assert.deepEqual(JSON.parse(ok.stdout), saved);
    for (const [target, key] of [[head, 'k2'], ['HEAD', 'k1'], ['nowhere', 'k1']]) {
      const miss = run('baseline', repo, target, key);
      assert.equal(miss.status, 1, `${target} ${key}: ${miss.stderr}`);
      assert.equal(miss.stdout, '');
    }
    // another gatesKey recorded for the same commit stays invisible to this one
    rr('prep', repo, payload({ targetHead: head, gatesKey: 'k3', baseline: { G1: 'other' } }));
    assert.equal(run('baseline', repo, head, 'k2').status, 1);
    assert.equal(run('baseline', repo).status, 2);
    assert.equal(run('baseline', repo, head).status, 2);
  } finally { rmSync(repo, { recursive: true, force: true }); }
});

test('E102: baseline refuses a prep with a red gate (C1)', () => {
  const repo = makeRepo();
  try {
    const branch = git(repo, 'rev-parse', '--abbrev-ref', 'HEAD');
    const head = git(repo, 'rev-parse', 'HEAD');
    const lint = { name: 'lint', ran: true, exit: 0 };
    const prepOf = (unit) => ({ targetHead: head, gatesKey: 'k1', baseline: { gates: [lint, unit] } });
    const green = prepOf({ name: 'unit', ran: true, exit: 0 });
    const reds = [prepOf({ name: 'unit', ran: true, exit: 1 }), prepOf({ name: 'unit', ran: false, exit: 0 }), prepOf(null)];
    const refused = (r, why) => assert.deepEqual([r.status, r.stdout], [1, ''], `${why}: ${r.stderr}`);
    for (const red of reds) {
      rr('prep', repo, payload(red));
      refused(run('baseline', repo, head, 'k1'), JSON.stringify(red.baseline));
    }
    rr('prep', repo, payload(green));
    const ok = run('baseline', repo, head, 'k1');
    assert.equal(ok.status, 0, ok.stderr);
    assert.deepEqual(JSON.parse(ok.stdout), green);
    // the same rule holds for the run.json of a branch:dir pair, with no matching prep file
    rmSync(prepPath(repo, 'k1'));
    rr('approve', repo, DIR, 'E9', 'spec', '-', payload({ prep: reds[0], trailer: TRAILER }));
    refused(run('baseline', repo, head, 'k1', `${branch}:${DIR}`), 'run.json of the pair');
  } finally { rmSync(repo, { recursive: true, force: true }); }
});

const GREEN_GATES = [{ name: 'lint', ran: true, exit: 0 }, { name: 'unit', ran: true, exit: 0 }];

test('E129 AC1: approve on the card branch leaves baseline blind until prep saves the same payload', () => {
  const repo = makeRepo();
  try {
    git(repo, 'branch', 'alvo');
    const prep = { targetHead: git(repo, 'rev-parse', 'alvo'), gatesKey: 'k1', baseline: { gates: GREEN_GATES } };
    rr('approve', repo, DIR, 'E9', 'spec,plan', '-', payload({ prep, trailer: TRAILER }));
    assert.deepEqual(readRun(repo).prep, prep);
    const blind = run('baseline', repo, 'alvo', 'k1');
    assert.equal(blind.status, 1, blind.stderr);
    assert.equal(blind.stdout, '');
    const saved = run('prep', repo, payload(prep));
    assert.equal(saved.status, 0, saved.stderr);
    const ok = run('baseline', repo, 'alvo', 'k1');
    assert.equal(ok.status, 0, ok.stderr);
    assert.deepEqual(JSON.parse(ok.stdout), prep);
  } finally { rmSync(repo, { recursive: true, force: true }); }
});

test('E129 AC2: baseline refuses a prep saved with another gatesKey', () => {
  const repo = makeRepo();
  try {
    git(repo, 'branch', 'alvo');
    const prep = { targetHead: git(repo, 'rev-parse', 'alvo'), gatesKey: 'k2', baseline: { gates: GREEN_GATES } };
    rr('prep', repo, payload(prep));
    const miss = run('baseline', repo, 'alvo', 'k1');
    assert.deepEqual([miss.status, miss.stdout], [1, ''], miss.stderr);
    const other = run('baseline', repo, 'alvo', 'k2');
    assert.equal(other.status, 0, other.stderr);
    assert.deepEqual(JSON.parse(other.stdout), prep);
  } finally { rmSync(repo, { recursive: true, force: true }); }
});

test('E129 AC2: baseline refuses a prep whose target got a new commit after it was saved', () => {
  const repo = makeRepo();
  try {
    const branch = git(repo, 'rev-parse', '--abbrev-ref', 'HEAD');
    git(repo, 'branch', 'alvo');
    const prep = { targetHead: git(repo, 'rev-parse', 'alvo'), gatesKey: 'k1', baseline: { gates: GREEN_GATES } };
    rr('prep', repo, payload(prep));
    const before = run('baseline', repo, 'alvo', 'k1');
    assert.equal(before.status, 0, before.stderr);
    git(repo, 'checkout', '-q', 'alvo');
    commitFile(repo, 'alvo.txt', 'a\n');
    git(repo, 'checkout', '-q', branch);
    const moved = run('baseline', repo, 'alvo', 'k1');
    assert.deepEqual([moved.status, moved.stdout], [1, ''], moved.stderr);
  } finally { rmSync(repo, { recursive: true, force: true }); }
});

test('E129 AC2: baseline refuses a prep saved with a red gate', () => {
  const repo = makeRepo();
  try {
    git(repo, 'branch', 'alvo');
    const red = { targetHead: git(repo, 'rev-parse', 'alvo'), gatesKey: 'k1', baseline: { gates: [GREEN_GATES[0], { name: 'unit', ran: true, exit: 1 }] } };
    rr('prep', repo, payload(red));
    const refused = run('baseline', repo, 'alvo', 'k1');
    assert.deepEqual([refused.status, refused.stdout], [1, ''], refused.stderr);
  } finally { rmSync(repo, { recursive: true, force: true }); }
});

test('E129 C3: two preps with the same gatesKey and different targets: the last one wins per target', () => {
  const repo = makeRepo();
  try {
    git(repo, 'branch', 'alvo1');
    const first = { targetHead: git(repo, 'rev-parse', 'alvo1'), gatesKey: 'k1', baseline: { G1: 'first' } };
    rr('prep', repo, payload(first));
    commitFile(repo, 'next.txt', 'n\n');
    git(repo, 'branch', 'alvo2');
    const second = { targetHead: git(repo, 'rev-parse', 'alvo2'), gatesKey: 'k1', baseline: { G1: 'second' } };
    rr('prep', repo, payload(second));
    const stale = run('baseline', repo, 'alvo1', 'k1');
    assert.deepEqual([stale.status, stale.stdout], [1, ''], stale.stderr);
    const fresh = run('baseline', repo, 'alvo2', 'k1');
    assert.equal(fresh.status, 0, fresh.stderr);
    assert.deepEqual(JSON.parse(fresh.stdout), second);
  } finally { rmSync(repo, { recursive: true, force: true }); }
});

test('E86: prep records the new baseline outside the history and baseline prints it', () => {
  const repo = makeRepo();
  try {
    const branch = git(repo, 'rev-parse', '--abbrev-ref', 'HEAD');
    const old = { targetHead: git(repo, 'rev-parse', 'HEAD'), gatesKey: 'k1', baseline: { G1: 'old' } };
    rr('approve', repo, DIR, 'E9', 'spec,plan', '-', payload({ prep: old, trailer: TRAILER }));
    commitFile(repo, 'moved.txt', 'x\n');
    const next = { targetHead: git(repo, 'rev-parse', 'HEAD'), gatesKey: 'k1', baseline: { G1: 'new' } };
    const count = git(repo, 'rev-list', '--count', 'HEAD');
    assert.equal(rr('prep', repo, payload(next)), '');
    assert.deepEqual(JSON.parse(rr('baseline', repo, branch, 'k1', `${branch}:${DIR}`)), next);
    assert.equal(git(repo, 'rev-list', '--count', 'HEAD'), count);
    assert.equal(git(repo, 'status', '--porcelain'), '');
    assert.deepEqual(readRun(repo).prep, old);
    assert.deepEqual(JSON.parse(readFileSync(prepPath(repo, 'k1'), 'utf8')), next);
  } finally { rmSync(repo, { recursive: true, force: true }); }
});

test('E86/E101: approve writes run.json without log and outPath of the baseline gates; the prep file keeps both', () => {
  const repo = makeRepo();
  try {
    const head = git(repo, 'rev-parse', 'HEAD');
    const lint = { name: 'lint', ran: true, exit: 0 };
    const unit = { name: 'unit', ran: true, exit: 0, total: 10, outPath: '/local/unit.out', outSha: '0' };
    const local = { targetHead: head, gatesKey: 'k1', baseline: { headSha: head, clean: true, gates: [{ ...lint, log: '/local/lint.out' }, { ...unit, log: '/local/unit.out' }] } };
    rr('approve', repo, DIR, 'E9', 'spec,plan', '-', payload({ prep: local, trailer: TRAILER }));
    const clean = { ...local, baseline: { ...local.baseline, gates: [lint, { name: 'unit', ran: true, exit: 0, total: 10, outSha: '0' }] } };
    assert.deepEqual(JSON.parse(git(repo, 'show', `HEAD:${DIR}run.json`)).prep, clean);
    rr('prep', repo, payload(local));
    assert.deepEqual(JSON.parse(readFileSync(prepPath(repo, 'k1'), 'utf8')), local);
  } finally { rmSync(repo, { recursive: true, force: true }); }
});

test('E86: prep from a linked worktree is read by baseline in the main repository', () => {
  const repo = makeRepo();
  const linked = `${repo}-linked`;
  try {
    git(repo, 'worktree', 'add', '-q', linked, '-b', 'side');
    const next = { targetHead: git(repo, 'rev-parse', 'HEAD'), gatesKey: 'k_2-a', baseline: { G1: 'ok' } };
    rr('prep', linked, payload(next));
    assert.deepEqual(JSON.parse(rr('baseline', repo, 'HEAD', 'k_2-a', `side:${DIR}`)), next);
    assert.equal(git(linked, 'status', '--porcelain'), '');
    assert.equal(git(repo, 'status', '--porcelain'), '');
  } finally {
    rmSync(linked, { recursive: true, force: true });
    rmSync(repo, { recursive: true, force: true });
  }
});

test('E86: prep refuses a payload that does not decode or lacks a field, exits 2 and writes nothing', () => {
  const repo = makeRepo();
  try {
    const good = { targetHead: git(repo, 'rev-parse', 'HEAD'), gatesKey: 'k1', baseline: { G1: 'ok' } };
    const whole = payload(good);
    const bad = [
      '%E0%A4%A', 'not json', payload(null), whole.slice(0, Math.floor(whole.length / 2)), whole.slice(0, -1),
      payload({ ...good, targetHead: undefined }), payload({ ...good, targetHead: '' }), payload({ ...good, targetHead: 7 }),
      payload({ ...good, gatesKey: undefined }), payload({ ...good, gatesKey: '' }), payload({ ...good, gatesKey: 7 }),
      payload({ ...good, baseline: undefined }), payload({ ...good, baseline: 'ok' }), payload({ ...good, baseline: null }), payload({ ...good, baseline: [] }),
      payload({ ...good, gatesKey: '../k1' }), payload({ ...good, gatesKey: 'a/b' }), payload({ ...good, gatesKey: 'a.b' }),
    ];
    const gitDir = () => readdirSync(join(repo, '.git')).sort();
    const before = gitDir();
    for (const p of bad) assert.equal(run('prep', repo, p).status, 2, p);
    assert.equal(run('prep', repo).status, 2);
    assert.equal(run('prep', repo, whole, 'extra').status, 2);
    assert.deepEqual(gitDir(), before);
    assert.equal(git(repo, 'status', '--porcelain'), '');
  } finally { rmSync(repo, { recursive: true, force: true }); }
});

test('E86: baseline ignores a prep file that does not match and falls back to the run.json of the branches', () => {
  const repo = makeRepo();
  try {
    const branch = git(repo, 'rev-parse', '--abbrev-ref', 'HEAD');
    const target = git(repo, 'rev-parse', 'HEAD');
    const good = { targetHead: target, gatesKey: 'k1', baseline: { G1: 'file' } };
    const files = [
      JSON.stringify({ ...good, gatesKey: 'k2' }),
      JSON.stringify({ ...good, targetHead: 'abc' }),
      JSON.stringify(good).slice(0, 20),
      'null',
    ];
    const ask = () => run('baseline', repo, target, 'k1', `${branch}:${DIR}`);
    for (const text of files) {
      writeFileSync(prepPath(repo, 'k1'), text);
      const r = ask();
      assert.deepEqual([r.status, r.stdout], [1, ''], text);
    }
    const recorded = { ...good, baseline: { G1: 'run' } };
    rr('approve', repo, DIR, 'E9', 'spec', '-', payload({ prep: recorded, trailer: TRAILER }));
    for (const text of files) {
      writeFileSync(prepPath(repo, 'k1'), text);
      assert.deepEqual(JSON.parse(ask().stdout), recorded, text);
    }
    writeFileSync(prepPath(repo, 'k1'), JSON.stringify(good));
    assert.deepEqual(JSON.parse(ask().stdout), good);
  } finally { rmSync(repo, { recursive: true, force: true }); }
});

const KEY_FIELDS = ['recorded', 'spec', 'plan', 'tree', 'version', 'digest'];
const head = (repo, ref = 'HEAD') => git(repo, 'rev-parse', ref);
const keyOf = (repo) => JSON.parse(rr('key', repo, DIR));

// repositorio com a branch alvo no commit base e a branch de trabalho feat
function staleRepo() {
  const repo = makeRepo();
  git(repo, 'branch', 'alvo');
  git(repo, 'checkout', '-q', '-b', 'feat');
  commitFile(repo, 'code.txt', 'c\n');
  return repo;
}
const staleOf = (repo, over = {}) => ({
  headSha: head(repo), br: 'feat', target: 'alvo', targetTip: head(repo, 'alvo'), roadmapDir: 'docs/plans/roadmap-x/',
  beforeKey: 'b1', fp: 'f1', rows: [{ ac: 'AC7', command: 'curl -f https://example.com/health', exit: 22 }],
  why: 'the external service still serves the old build', trailer: TRAILER, ...over,
});
const recordStale = (repo, over) => rr('stale', repo, DIR, 'E9', payload(staleOf(repo, over)));

// commit que escreve os arquivos dados, com o assunto dado
function commitWith(repo, subject, files = {}) {
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(join(repo, dirname(rel)), { recursive: true });
    writeFileSync(join(repo, rel), text);
    git(repo, 'add', rel);
  }
  git(repo, 'commit', '-q', '--allow-empty', '-m', subject);
}
const onTarget = (repo, rel) => {
  git(repo, 'checkout', '-q', 'alvo');
  commitWith(repo, `edit ${rel}`, { [rel]: 'r\n' });
  git(repo, 'checkout', '-q', 'feat');
};
const withRepo = (body) => {
  const repo = staleRepo();
  try { body(repo); } finally { rmSync(repo, { recursive: true, force: true }); }
};

test('E123 AC1 stale: records the failure, commits only run.json and key answers staleStop', () => withRepo((repo) => {
  rr('approve', repo, DIR, 'E9', 'spec,plan', '-', payload({ trailer: TRAILER }));
  const measured = head(repo);
  const base = staleOf(repo);
  const given = { ...base, before: ['deploy-it'], rows: [{ ...base.rows[0], log: 'local log excerpt', before: 'x' }] };
  rr('stale', repo, DIR, 'E9', payload(given));
  const run = readRun(repo);
  const { trailer, ...stored } = base;
  assert.deepEqual(run.stale, { ...stored, E: 'E9', version: VERSION });
  assert.ok(run.spec && run.plan);
  const text = readFileSync(join(repo, DIR, 'run.json'), 'utf8');
  assert.ok(!text.includes('"log"') && !text.includes('"before"') && !text.includes('"trailer"'), text);
  assert.match(git(repo, 'log', '-1', '--format=%B'), /^E9: run record \(stale\)\n/);
  assert.ok(git(repo, 'log', '-1', '--format=%B').includes(trailer));
  assert.equal(git(repo, 'show', '--name-only', '--format=', 'HEAD'), `${DIR}run.json`);
  rr('approve', repo, DIR, 'E9', 'final', '-', payload({ trailer: TRAILER }));
  assert.deepEqual(readRun(repo).stale, run.stale);
  const k = keyOf(repo);
  assert.deepEqual(Object.keys(k), [...KEY_FIELDS.slice(0, -1), 'staleStop', 'digest']);
  assert.deepEqual(Object.keys(k.staleStop), ['tip', 'what', 'doNow']);
  assert.equal(k.staleStop.tip, head(repo, 'alvo'));
  commitWith(repo, 'E9: review log (failed)', { [`${DIR}reviews.md`]: 'log\n' });
  const after = keyOf(repo);
  assert.deepEqual(after.staleStop, k.staleStop);
  const { digest, ...rest } = after;
  assert.equal(digest, fnv1a(JSON.stringify(canon(rest))));
  for (const part of ['AC7', base.rows[0].command, 'exit 22', measured]) assert.ok(after.staleStop.what.includes(part), part);
  for (const part of [measured, base.why, 'beforeEvidence', 'E9: external state refreshed', 'feat', 'resumeWith']) {
    assert.ok(after.staleStop.doNow.includes(part), part);
  }
  assert.ok(!after.staleStop.doNow.includes('deploy-it'));
}));

test('E123 AC2 commit novo: any commit that is not a record leaves staleStop out (C5)', () => {
  const cases = {
    'empty refresh commit': (repo) => commitWith(repo, 'E9: external state refreshed'),
    'gates-fix commit': (repo) => commitWith(repo, 'E9 gates-fix: x', { 'fix.txt': 'f\n' }),
    'record subject touching another file': (repo) => commitWith(repo, 'E9: review log (failed)', { 'other.txt': 'o\n' }),
    'record subject renaming another file into reviews.md': (repo) => {
      git(repo, 'mv', 'code.txt', `${DIR}reviews.md`);
      git(repo, 'commit', '-q', '-m', 'E9: review log (failed)');
    },
  };
  for (const [why, change] of Object.entries(cases)) {
    withRepo((repo) => {
      recordStale(repo);
      assert.ok(keyOf(repo).staleStop, why);
      change(repo);
      assert.deepEqual(Object.keys(keyOf(repo)), KEY_FIELDS, why);
    });
  }
  withRepo((repo) => {
    const side = git(repo, 'commit-tree', `${head(repo)}^{tree}`, '-p', head(repo), '-m', 'side');
    recordStale(repo, { headSha: side });
    assert.deepEqual(Object.keys(keyOf(repo)), KEY_FIELDS, 'headSha is not an ancestor');
  });
});

test('E123 AC2 merge: a merge titled like a record commit is a new commit', () => withRepo((repo) => {
  recordStale(repo);
  const subject = 'E9: review log (failed)';
  const side = git(repo, 'commit-tree', 'HEAD^{tree}', '-p', 'HEAD', '-m', subject);
  writeFileSync(join(repo, 'code.txt'), 'changed in the merge\n');
  git(repo, 'add', 'code.txt');
  const merge = git(repo, 'commit-tree', git(repo, 'write-tree'), '-p', 'HEAD', '-p', side, '-m', subject);
  git(repo, 'reset', '-q', '--hard', merge);
  const k = keyOf(repo);
  assert.ok(k.recorded.stale);
  assert.deepEqual(Object.keys(k), KEY_FIELDS);
}));

test('E123 registro lido: a stored record with a bad shape or without E leaves staleStop out', () => {
  const cases = {
    'empty rows': { subject: 'E9: run record (stale)', spoil: (s) => { s.rows = []; } },
    // sem E, so um assunto "undefined: ..." passaria pela conferencia dos commits
    'no E': { subject: 'undefined: run record (stale)', spoil: (s) => { delete s.E; } },
  };
  for (const [why, { subject, spoil }] of Object.entries(cases)) {
    withRepo((repo) => {
      const measured = staleOf(repo);
      const record = { schema: 'run/1', stale: { ...measured, E: 'E9', version: VERSION } };
      spoil(record.stale);
      commitWith(repo, subject, { [`${DIR}run.json`]: `${JSON.stringify(record)}\n` });
      const k = keyOf(repo);
      assert.ok(k.recorded.stale, why);
      assert.deepEqual(Object.keys(k), KEY_FIELDS, why);
    });
  }
});

test('E123 sem motivo: doNow carries no empty parentheses when why is empty or absent', () => {
  for (const why of ['', undefined]) {
    withRepo((repo) => {
      recordStale(repo, { why });
      const { doNow } = keyOf(repo).staleStop;
      assert.ok(!doNow.includes('()') && !doNow.includes('undefined'), doNow);
      assert.ok(doNow.includes('the gates-fix came back blocked and nothing'), doNow);
    });
  }
});

test('E123 outro E: a record commit of another deliverable is a new commit', () => withRepo((repo) => {
  recordStale(repo);
  commitWith(repo, 'E8: review log (failed)', { [`${DIR}reviews.md`]: 'log\n' });
  assert.deepEqual(Object.keys(keyOf(repo)), KEY_FIELDS);
}));

test('E123 C6 e C2: the target may only gain commits under the roadmap directory', () => {
  withRepo((repo) => {
    recordStale(repo);
    onTarget(repo, 'docs/plans/roadmap-x/ROADMAP.md');
    assert.equal(keyOf(repo).staleStop?.tip, head(repo, 'alvo'));
  });
  for (const rel of ['src.txt', 'docs/plans/roadmap-x-sibling/ROADMAP.md']) {
    withRepo((repo) => {
      recordStale(repo);
      onTarget(repo, 'docs/plans/roadmap-x/ROADMAP.md');
      onTarget(repo, rel);
      assert.deepEqual(Object.keys(keyOf(repo)), KEY_FIELDS, rel);
    });
  }
  // o mesmo diretorio sem a barra final no payload nao alcanca a pasta irma
  withRepo((repo) => {
    recordStale(repo, { roadmapDir: 'docs/plans/roadmap-x' });
    onTarget(repo, 'docs/plans/roadmap-x-sibling/ROADMAP.md');
    assert.deepEqual(Object.keys(keyOf(repo)), KEY_FIELDS);
  });
  // um arquivo movido de fora para dentro da pasta tambem mudou fora dela
  withRepo((repo) => {
    recordStale(repo);
    onTarget(repo, 'docs/plans/roadmap-x/ROADMAP.md');
    assert.ok(keyOf(repo).staleStop);
    git(repo, 'checkout', '-q', 'alvo');
    git(repo, 'mv', `${DIR}spec.md`, 'docs/plans/roadmap-x/spec.md');
    git(repo, 'commit', '-q', '-m', 'move into the roadmap');
    git(repo, 'checkout', '-q', 'feat');
    assert.deepEqual(Object.keys(keyOf(repo)), KEY_FIELDS, 'rename into roadmapDir');
  });
  withRepo((repo) => {
    const side = git(repo, 'commit-tree', `${head(repo, 'alvo')}^{tree}`, '-p', head(repo, 'alvo'), '-m', 'side');
    recordStale(repo, { targetTip: side });
    assert.deepEqual(Object.keys(keyOf(repo)), KEY_FIELDS, 'targetTip is not an ancestor');
  });
});

test('E123 DEC-048: the run report committed on the target keeps staleStop', () => {
  for (const rel of ['docs/reports/2026-12-04-E9-run.md', 'docs/reports/2026-12-04-E8-E9-run.md']) {
    withRepo((repo) => {
      recordStale(repo);
      onTarget(repo, 'docs/plans/roadmap-x/ROADMAP.md');
      onTarget(repo, rel);
      assert.equal(keyOf(repo).staleStop?.tip, head(repo, 'alvo'), rel);
    });
  }
});

test('E123 DEC-048: only the exact run report path is accepted outside the roadmap directory', () => {
  const refused = [
    'docs/other/2026-12-04-E9-run.md',
    'docs/reports/sub/2026-12-04-E9-run.md',
    'docs/reports/2026-12-04-E9/old-run.md',
    'docs/reports/2026-12-04-E9-review.md',
    'docs/reports/2026-12-04-E9-run.md.bak',
    'x/docs/reports/2026-12-04-E9-run.md',
    'docs/reports/notes.md',
  ];
  for (const rel of refused) {
    withRepo((repo) => {
      recordStale(repo);
      onTarget(repo, 'docs/plans/roadmap-x/ROADMAP.md');
      assert.ok(keyOf(repo).staleStop, rel);
      onTarget(repo, rel);
      assert.deepEqual(Object.keys(keyOf(repo)), KEY_FIELDS, rel);
    });
  }
});

test('E123 versão: a record made by another plugin version leaves staleStop out', () => withRepo((repo) => {
  recordStale(repo);
  const run = readRun(repo);
  run.stale.version = '0.0.1';
  commitWith(repo, 'E9: run record (stale)', { [`${DIR}run.json`]: `${JSON.stringify(run)}\n` });
  const k = keyOf(repo);
  assert.equal(k.recorded.stale.version, '0.0.1');
  assert.deepEqual(Object.keys(k), KEY_FIELDS);
}));

test('E123 sem registro e inválido: key keeps its fields and a bad payload exits 2 without a commit', () => withRepo((repo) => {
  assert.deepEqual(Object.keys(keyOf(repo)), KEY_FIELDS);
  rr('approve', repo, DIR, 'E9', 'spec', '-', payload({ trailer: TRAILER }));
  assert.deepEqual(Object.keys(keyOf(repo)), KEY_FIELDS);
  const good = staleOf(repo);
  const row = good.rows[0];
  const bad = [
    'not json', payload(null),
    ...['headSha', 'targetTip'].flatMap((f) => [undefined, '', good[f].slice(0, 12), 'HEAD', good[f].toUpperCase(), 7, [good[f]]].map((v) => payload({ ...good, [f]: v }))),
    ...['br', 'target', 'roadmapDir', 'beforeKey', 'fp'].flatMap((f) => [undefined, '', 7].map((v) => payload({ ...good, [f]: v }))),
    ...[undefined, [], 'rows', {}, [null], [row, { command: 'c' }], [{ ac: 'AC1' }], [{ ...row, ac: 7 }], [{ ...row, command: '' }]]
      .map((rows) => payload({ ...good, rows })),
  ];
  const file = join(repo, DIR, 'run.json');
  const before = [head(repo), readFileSync(file, 'utf8'), git(repo, 'status', '--porcelain')];
  for (const p of bad) {
    const r = run('stale', repo, DIR, 'E9', p);
    assert.equal(r.status, 2, `${decodeURIComponent(p)}: ${r.stderr}`);
    assert.deepEqual([head(repo), readFileSync(file, 'utf8'), git(repo, 'status', '--porcelain')], before, p);
  }
  assert.equal(run('stale', repo, DIR, 'E9').status, 2);
  const long = run('stale', repo, DIR, 'E9', payload({ ...good, headSha: 'a'.repeat(64), targetTip: 'b'.repeat(64) }));
  assert.equal(long.status, 0, long.stderr);
  assert.equal(readRun(repo).stale.headSha, 'a'.repeat(64));
  assert.deepEqual(Object.keys(keyOf(repo)), KEY_FIELDS);
}));

test('run-record ignores a hand-committed run.json (key and baseline)', () => {
  const repo = makeRepo();
  try {
    const branch = git(repo, 'rev-parse', '--abbrev-ref', 'HEAD');
    const target = git(repo, 'rev-parse', 'HEAD');
    const prep = { targetHead: target, gatesKey: 'k1', baseline: { G1: 'ok' } };
    commitFile(repo, `${DIR}run.json`, `${JSON.stringify({ schema: 'run/1', prep, final: { spec: 'x', plan: 'y', tree: 'z', target } })}\n`);
    assert.equal(JSON.parse(rr('key', repo, DIR)).recorded, null);
    const r = spawnSync(process.execPath, [SCRIPT, 'baseline', repo, target, 'k1', `${branch}:${DIR}`], { encoding: 'utf8' });
    assert.equal(r.status, 1);
    assert.equal(r.stdout, '');
    // a legitimate record followed by a hand edit is also refused
    rr('approve', repo, DIR, 'E9', 'spec', '-', payload({ prep, trailer: TRAILER }));
    assert.equal(JSON.parse(rr('key', repo, DIR)).recorded.schema, 'run/1');
    commitFile(repo, `${DIR}run.json`, `${JSON.stringify({ schema: 'run/1', prep })}\n`);
    assert.equal(JSON.parse(rr('key', repo, DIR)).recorded, null);
    // a record-looking subject that also touches other files is refused
    writeFileSync(join(repo, DIR, 'run.json'), `${JSON.stringify({ schema: 'run/1', prep })}\n`);
    writeFileSync(join(repo, 'other.txt'), 'o\n');
    git(repo, 'add', '.');
    git(repo, 'commit', '-q', '-m', 'E9: run record (final)');
    assert.equal(JSON.parse(rr('key', repo, DIR)).recorded, null);
  } finally { rmSync(repo, { recursive: true, force: true }); }
});

// E131: o alvo so ganha os commits de status e de relatorio da propria execucao.
const RM = 'docs/plans/roadmap-x/';
const FILES = { state: 'state.md', log: 'log.md', decisions: 'decisions.md' };
// lingua e vocabulario do config: deles sai o assunto de status que o workflow gera
const vocabOf = (plan, executing, blockedStatus) => ({
  deliverableStatuses: ['s0', 's1', plan, executing, 'na-branch', 'integrado'], blockedStatus,
});
const PT = { language: 'pt-BR', vocab: vocabOf('plano', 'executando', 'bloqueado') };
const EN = { language: 'en', vocab: vocabOf('plan', 'executing', 'blocked') };
const configOf = (files, words = PT) => `${JSON.stringify({ ...words, files })}\n`;
const REPORT = 'docs/reports/2026-12-05-E1-run.md';
const STATUS = 'docs(roadmap): E1 em executando';
const prepAt = (targetHead) => ({ targetHead, gatesKey: 'k1', roadmapDir: RM, baseline: { headSha: targetHead, clean: true, gates: GREEN_GATES } });

const statusCommit = (repo) => commitWith(repo, STATUS, { [`${RM}state.md`]: 'executando\n', [`${RM}log.md`]: 'log 1\n' });
const reportCommit = (repo) => commitWith(repo, 'docs: relatorio do E1', { [REPORT]: 'run\n' });
const ownCommits = (repo) => {
  statusCommit(repo);
  reportCommit(repo);
};
const after = (change) => (repo) => {
  ownCommits(repo);
  change(repo);
};

// pasta de roadmap no commit base, branch alvo, branch do card com a revisao final aprovada sobre T0,
// commits no alvo ate T1, merge do alvo na branch e o review log; base, target e branch variam o cenario
function carried(opts, body) {
  const { config = configOf(FILES), base, drift, recordedTip, approval = (at) => ({ at, roadmapDir: RM }), approved, target = ownCommits, unsynced, branch } = opts;
  const repo = makeRepo();
  try {
    commitWith(repo, 'roadmap', {
      [`${RM}roadmap.config.json`]: config, [`${RM}state.md`]: 'state\n', [`${RM}log.md`]: 'log\n',
      [`${RM}requirements.md`]: 'req\n', [`${RM}check-roadmap.mjs`]: '// check\n',
    });
    base?.(repo);
    git(repo, 'branch', 'alvo');
    git(repo, 'checkout', '-q', '-b', 'feat');
    commitWith(repo, 'E9: code', { 'code.txt': 'c\n', 'code.test.txt': 't\n' });
    // commits no alvo depois que o card saiu dele: entram em T0 e ficam fora do commit revisado
    if (drift) {
      git(repo, 'checkout', '-q', 'alvo');
      drift(repo);
      git(repo, 'checkout', '-q', 'feat');
    }
    const T0 = head(repo, 'alvo');
    const at = head(repo);
    rr('approve', repo, DIR, 'E9', 'final', recordedTip ?? T0, payload({ ...approval(at), trailer: TRAILER }));
    rr('prep', repo, payload(prepAt(T0)));
    approved?.(repo, T0);
    git(repo, 'checkout', '-q', 'alvo');
    target(repo);
    git(repo, 'checkout', '-q', '-f', 'feat');
    const T1 = head(repo, 'alvo');
    if (!unsynced) git(repo, 'merge', '-q', '--no-ff', '-m', 'merge alvo', 'alvo');
    commitWith(repo, 'E9: review log (final)', { [`${DIR}reviews.md`]: 'review\n' });
    branch?.(repo);
    body({ repo, T0, T1, at });
  } finally { rmSync(repo, { recursive: true, force: true }); }
}

const carries = (c, why, tip = c.T1) => {
  const stored = readRun(c.repo).final;
  const out = JSON.parse(rr('key', c.repo, DIR, tip));
  assert.deepEqual(out.recorded.final, { ...stored, tree: out.tree, target: c.T1, carriedFrom: { tree: stored.tree, target: stored.target } }, why);
  assert.equal(skipReview('final', out, c.T1), true, why);
  return out;
};
const noCarry = (c, why, tip = c.T1) => {
  const out = JSON.parse(rr('key', c.repo, DIR, tip));
  assert.deepEqual(out.recorded.final, readRun(c.repo).final, why);
  assert.ok(!('carriedFrom' in out.recorded.final), why);
  assert.equal(skipReview('final', out, tip), false, why);
};

test('E131 AC1: key with the target tip carries the final approval over the commits of the run itself', () => carried({}, (c) => {
  const file = join(c.repo, DIR, 'run.json');
  const before = [head(c.repo), readFileSync(file, 'utf8'), git(c.repo, 'status', '--porcelain')];
  const stored = readRun(c.repo).final;
  assert.deepEqual([stored.at, stored.roadmapDir, stored.target], [c.at, RM, c.T0]);
  const out = carries(c, 'the full sha of the tip');
  assert.notEqual(out.tree, stored.tree);
  assert.equal(stored.target, c.T0);
  assert.deepEqual(Object.keys(out), KEY_FIELDS);
  const { digest, ...rest } = out;
  assert.equal(digest, fnv1a(JSON.stringify(canon(rest))));
  carries(c, 'a ref name resolves to the full sha', 'alvo');
  const plain = keyOf(c.repo);
  assert.deepEqual(plain.recorded.final, stored);
  assert.equal(skipReview('final', plain, c.T1), false);
  assert.deepEqual([head(c.repo), readFileSync(file, 'utf8'), git(c.repo, 'status', '--porcelain')], before);
}));

test('E131: an english status commit that adds the decisions file also carries', () => carried({
  config: configOf(FILES, EN),
  target: (repo) => {
    commitWith(repo, 'docs(roadmap): E1 at executing', { [`${RM}state.md`]: 'executing\n', [`${RM}log.md`]: 'log 1\n' });
    reportCommit(repo);
    commitWith(repo, 'docs(roadmap): E1 at blocked', { [`${RM}decisions.md`]: 'DEC\n' });
  },
}, (c) => carries(c, 'decisions.md added')));

// o assunto vem do proprio gerador do workflow: uma forma por lingua e por status que recordStatus grava
const { phrases } = loadPure();
const generated = {
  'pt-BR': PT,
  en: EN,
  'words with spaces and accents': { language: 'pt', vocab: vocabOf('com plano', 'em execu\u00e7\u00e3o', 'bloqueado') },
  'no language and no blockedStatus': { vocab: vocabOf('plan', 'executing', undefined) },
};
for (const [why, words] of Object.entries(generated)) {
  const { deliverableStatuses: ds, blockedStatus = 'blocked' } = words.vocab;
  for (const word of [ds[2], ds[3], blockedStatus]) {
    const subject = phrases(words.language || '').commit('E12', word);
    test(`E131: the generated status subject carries (${why}): ${subject}`, () => carried({
      config: configOf(FILES, words),
      target: (repo) => {
        commitWith(repo, subject, { [`${RM}state.md`]: `${word}\n`, [`${RM}log.md`]: 'log 1\n' });
        reportCommit(repo);
      },
    }, (c) => {
      carries(c, subject);
      carriesBaseline(c, subject);
    }));
  }
}

test('E131: approve without payload.at records the HEAD before the record commit, and nothing is carried while nothing moved', () => carried({
  approval: () => ({ roadmapDir: RM }),
  approved: (repo, T0) => {
    const out = JSON.parse(rr('key', repo, DIR, T0));
    assert.deepEqual(out.recorded.final, readRun(repo).final);
    assert.equal(skipReview('final', out, T0), true);
  },
}, (c) => {
  assert.equal(readRun(c.repo).final.at, c.at);
  carries(c, 'at taken from HEAD');
}));

const submodule = (gitmodules) => (repo) => {
  mkdirSync(join(repo, 'sub'));
  git(repo, 'update-index', '--add', '--cacheinfo', `160000,${head(repo)},sub`);
  commitWith(repo, 'submodule', { '.gitmodules': `[submodule "sub"]\n\tpath = sub\n\turl = ./sub\n${gitmodules}` });
};
const moveLink = (repo) => git(repo, 'update-index', '--cacheinfo', `160000,${head(repo)},sub`);

test('E131: a gitlink that does not move leaves the approval carried', () => carried({
  base: submodule('\tignore = all\n'),
}, (c) => carries(c, 'unchanged gitlink')));

// muda o indice no alvo sem depender de core.symlinks nem de core.filemode
const indexCommit = (repo, ...a) => {
  git(repo, 'update-index', ...a);
  git(repo, 'commit', '-q', '-m', STATUS);
};
const someBlob = (repo) => git(repo, 'rev-parse', `HEAD:${DIR}spec.md`);
const mergeOnTarget = (repo) => {
  git(repo, 'checkout', '-q', '-b', 'lado');
  commitWith(repo, STATUS, { [`${RM}log.md`]: 'log 2\n' });
  git(repo, 'checkout', '-q', 'alvo');
  git(repo, 'merge', '-q', '--no-ff', '-m', STATUS, 'lado');
};
const FIXTURE = 'tests/fixtures/rm/';
const emptyCommitAsTip = (repo) => commitWith(repo, 'E9: marker');

const refused = {
  'C1: a code commit on the target after the recorded tip': {
    target: after((repo) => commitWith(repo, 'fix: code', { 'src.txt': 's\n' })),
  },
  ...Object.fromEntries(['check-roadmap.mjs', 'roadmap.config.json', 'requirements.md'].map((f) => [`C2: a status commit that also touches ${f}`, {
    target: after((repo) => commitWith(repo, STATUS, {
      [`${RM}state.md`]: 'bloqueado\n', [`${RM}${f}`]: f.endsWith('.json') ? configOf({ ...FILES, extra: 'x.md' }) : 'changed\n',
    })),
  }])),
  'C2: a file under docs/reports outside the run report path': {
    target: after((repo) => commitWith(repo, STATUS, { 'docs/reports/2026-12-05-E1-review.md': 'r\n' })),
  },
  'C2: a report commit with two files': {
    target: after((repo) => commitWith(repo, 'docs: dois relatorios', { 'docs/reports/2026-12-05-E2-run.md': 'a\n', 'docs/reports/2026-12-05-E3-run.md': 'b\n' })),
  },
  'C2: a merge on the target titled like a status commit': { target: after(mergeOnTarget) },
  'C2: a status commit in a fixture roadmap folder outside roadmapDir': {
    base: (repo) => commitWith(repo, 'fixture', { [`${FIXTURE}roadmap.config.json`]: configOf(FILES), [`${FIXTURE}state.md`]: 'f\n' }),
    target: after((repo) => commitWith(repo, STATUS, { [`${FIXTURE}state.md`]: 'g\n' })),
  },
  'C2: the state file rewritten as a symlink': {
    target: after((repo) => indexCommit(repo, '--cacheinfo', `120000,${someBlob(repo)},${RM}state.md`)),
  },
  'C2: the decisions file added as a symlink': {
    target: after((repo) => indexCommit(repo, '--add', '--cacheinfo', `120000,${someBlob(repo)},${RM}decisions.md`)),
  },
  'C2: a status file with mode 100755': {
    target: after((repo) => indexCommit(repo, '--chmod=+x', `${RM}state.md`)),
  },
  // modo novo 100644 e status T: so a conferencia de A ou M recusa
  'C2: a status file turned from a symlink into a regular file': {
    base: (repo) => {
      git(repo, 'update-index', '--add', '--cacheinfo', `120000,${someBlob(repo)},${RM}decisions.md`);
      git(repo, 'commit', '-q', '-m', 'link');
      git(repo, 'checkout', '-q', '--', `${RM}decisions.md`);
    },
    target: after((repo) => indexCommit(repo, '--cacheinfo', `100644,${someBlob(repo)},${RM}decisions.md`)),
  },
  'C2: a commit without the status prefix that changes the state file': {
    target: after((repo) => commitWith(repo, 'chore: E1 em bloqueado', { [`${RM}state.md`]: 'bloqueado\n' })),
  },
  'C2: an empty status commit': { target: after((repo) => commitWith(repo, STATUS)) },
  // so o assunto recusa: o arquivo e de status e o resto do alvo e da propria execucao
  ...Object.fromEntries(Object.entries({
    'an owner decision commit': 'docs(roadmap): E1, emenda de escopo (DEC-099)',
    'a status subject followed by more text': `${STATUS} (DEC-099)`,
    'a status the run never records': 'docs(roadmap): E1 em integrado',
    'the preposition of the other language': 'docs(roadmap): E1 at executando',
    'a subject naming two deliverables': 'docs(roadmap): E1, E2 em executando',
    'a subject without a deliverable id': 'docs(roadmap): release em executando',
    'a subject with a doubled space': 'docs(roadmap): E1 em  executando',
  }).map(([why, subject]) => [`C2: ${why} titled like a roadmap commit`, {
    target: after((repo) => commitWith(repo, subject, { [`${RM}decisions.md`]: 'DEC-099\n' })),
  }])),
  'C2: a status file deleted on the target': {
    target: after((repo) => {
      git(repo, 'rm', '-q', `${RM}state.md`);
      git(repo, 'commit', '-q', '-m', STATUS);
    }),
  },
  'C2: a replace ref that disguises a code commit as a status commit': {
    target: after((repo) => {
      const parent = head(repo);
      commitWith(repo, STATUS, { [`${RM}state.md`]: 'disfarce\n' });
      const disguise = head(repo);
      git(repo, 'reset', '-q', '--hard', parent);
      commitWith(repo, 'fix: code', { 'src.txt': 's\n' });
      git(repo, 'replace', head(repo), disguise);
    }),
  },
  'C3: a code fix committed on the branch after the reviewed commit': {
    branch: (repo) => commitWith(repo, 'E9 gates-fix: code', { 'code.txt': 'fixed\n' }),
  },
  'C3: a status file edited on the branch with other content than the target': {
    branch: (repo) => commitWith(repo, STATUS, { [`${RM}state.md`]: 'edited on the branch\n' }),
  },
  'C3: a status file deleted on the branch': {
    branch: (repo) => {
      git(repo, 'rm', '-q', `${RM}state.md`);
      git(repo, 'commit', '-q', '-m', STATUS);
    },
  },
  'C3: a run report edited on the branch': {
    branch: (repo) => commitWith(repo, 'E9: report', { [REPORT]: 'other\n' }),
  },
  'C4: a final recorded without a target tip': { recordedTip: '-' },
  'C4: a final recorded without roadmapDir': { approval: (at) => ({ at }) },
  // T0 e um commit vazio que o alvo depois descarta: so a ancestralidade o recusa
  'C4: a rewritten target that no longer holds the recorded tip': {
    base: emptyCommitAsTip,
    target: (repo) => {
      git(repo, 'reset', '-q', '--hard', 'HEAD~1');
      ownCommits(repo);
    },
  },
  'C5: a config that is not valid JSON': { config: '{ not json\n' },
  'C5: a config without files': { config: `${JSON.stringify(PT)}\n` },
  'C5: a config without vocab': { config: `${JSON.stringify({ language: 'pt-BR', files: FILES })}\n` },
  'C5: a config without the recorded status words': {
    config: configOf(FILES, { language: 'pt-BR', vocab: { deliverableStatuses: ['s0'], blockedStatus: 'bloqueado' } }),
    target: after((repo) => commitWith(repo, 'docs(roadmap): E1 em undefined', { [`${RM}decisions.md`]: 'DEC\n' })),
  },
  'C5: a config without the state file name': { config: configOf({ log: 'log.md', decisions: 'decisions.md' }) },
  'C5: a config with a null state file name': { config: configOf({ ...FILES, state: null }) },
  'C5: a config with a slash in the state file name': {
    config: configOf({ ...FILES, state: 'sub/state.md' }),
    base: (repo) => commitWith(repo, 'sub', { [`${RM}sub/state.md`]: 's\n' }),
    target: (repo) => {
      commitWith(repo, STATUS, { [`${RM}sub/state.md`]: 'executando\n', [`${RM}log.md`]: 'log 1\n' });
      reportCommit(repo);
    },
  },
};
const noBaseline = (c, why) => {
  const r = run('baseline', c.repo, 'alvo', 'k1');
  assert.deepEqual([r.status, r.stdout], [1, ''], `${why}: ${r.stderr}`);
};
// a mudanca esta no alvo: alem do final, o prep verde tambem nao e transportado
const ON_TARGET = /^(C1|C2|C5|C4: a rewritten target)\b/;
for (const [why, opts] of Object.entries(refused)) {
  test(`E131 ${why}: nothing is carried`, () => carried(opts, (c) => {
    noCarry(c, why);
    if (ON_TARGET.test(why)) noBaseline(c, why);
  }));
}

const carriedPrep = (c) => {
  const prep = prepAt(c.T0);
  return { ...prep, targetHead: c.T1, baseline: { ...prep.baseline, headSha: c.T1 }, carriedFrom: c.T0 };
};
const carriesBaseline = (c, why, ...pairs) => {
  const r = run('baseline', c.repo, 'alvo', 'k1', ...pairs);
  assert.equal(r.status, 0, `${why}: ${r.stderr}`);
  assert.deepEqual(JSON.parse(r.stdout), carriedPrep(c), why);
};

test('E131 AC1: baseline carries the green prep, from the file or from the run.json of a pair, over the commits of the run itself', () => carried({}, (c) => {
  const file = prepPath(c.repo, 'k1');
  const saved = readFileSync(file, 'utf8');
  carriesBaseline(c, 'prep file');
  assert.equal(readFileSync(file, 'utf8'), saved);
  rr('approve', c.repo, DIR, 'E9', 'spec', '-', payload({ prep: prepAt(c.T0), trailer: TRAILER }));
  rmSync(file);
  carriesBaseline(c, 'run.prep of the pair', `feat:${DIR}`);
  assert.equal(existsSync(file), false);
  assert.deepEqual(readRun(c.repo).prep, prepAt(c.T0));
}));

const withGates = (gates) => (p) => ({ ...p, baseline: { ...p.baseline, gates } });
const keptBack = {
  'C4: a prep without roadmapDir (written by 2.13.0)': ({ roadmapDir, ...p }) => p,
  'C5: a prep with a gate that failed': withGates([GREEN_GATES[0], { name: 'unit', ran: true, exit: 1 }]),
  'C5: a prep with a gate that did not run': withGates([GREEN_GATES[0], { name: 'unit', ran: false, exit: 0 }]),
  'C5: a prep without a gates array': withGates(undefined),
  'C5: a prep with an empty gates array': withGates([]),
  'C5: a prep with another gatesKey': (p) => ({ ...p, gatesKey: 'k2' }),
  // a ref do proprio alvo deixaria o intervalo vazio
  'C5: a prep whose targetHead is the name of the target': (p) => ({ ...p, targetHead: 'alvo' }),
  'C5: a prep whose targetHead is a ref at the recorded tip': (p, c) => {
    git(c.repo, 'branch', 'velho', c.T0);
    return { ...p, targetHead: 'velho' };
  },
  'C5: a prep whose targetHead does not resolve': (p) => ({ ...p, targetHead: '0123456789'.repeat(4) }),
};
for (const [why, change] of Object.entries(keptBack)) {
  test(`E131 ${why}: baseline carries nothing`, () => carried({}, (c) => {
    carriesBaseline(c, 'control with the prep as saved');
    writeFileSync(prepPath(c.repo, 'k1'), JSON.stringify(change(prepAt(c.T0), c)));
    noBaseline(c, why);
  }));
}

test('E131 C2: a status commit that moves a gitlink hidden by ignore = all: nothing is carried', () => carried({
  base: submodule('\tignore = all\n'),
  target: after((repo) => {
    moveLink(repo);
    commitWith(repo, STATUS, { [`${RM}state.md`]: 'bloqueado\n' });
  }),
}, (c) => {
  assert.notEqual(git(c.repo, 'ls-tree', c.T1, 'sub'), git(c.repo, 'ls-tree', c.T0, 'sub'));
  noCarry(c, 'gitlink moved on the target');
  const miss = run('baseline', c.repo, 'alvo', 'k1');
  assert.deepEqual([miss.status, miss.stdout], [1, ''], miss.stderr);
}));

test('E131 C3: a branch commit that only moves a gitlink, with diff.ignoreSubmodules all: nothing is carried', () => carried({
  base: (repo) => {
    submodule('')(repo);
    git(repo, 'config', 'diff.ignoreSubmodules', 'all');
  },
  branch: (repo) => {
    moveLink(repo);
    commitWith(repo, 'E9: bump sub');
  },
}, (c) => {
  assert.notEqual(git(c.repo, 'ls-tree', 'HEAD', 'sub'), git(c.repo, 'ls-tree', c.at, 'sub'));
  noCarry(c, 'gitlink moved on the branch');
}));

// so o filtro de caminhos aceitos recusa: o arquivo veio do alvo, igual ao da ponta, mas o revisor nao o leu
test('E131 C3: a code file already in the recorded tip that the reviewed commit lacks: nothing is carried', () => carried({
  drift: (repo) => commitWith(repo, 'fix: code on the target', { 'drift.txt': 'd\n' }),
}, (c) => {
  assert.equal(git(c.repo, 'ls-tree', c.at, 'drift.txt'), '');
  assert.notEqual(git(c.repo, 'ls-tree', 'HEAD', 'drift.txt'), '');
  assert.equal(git(c.repo, 'ls-tree', 'HEAD', 'drift.txt'), git(c.repo, 'ls-tree', c.T1, 'drift.txt'));
  noCarry(c, 'unreviewed code that came from the target');
}));

const realGit = (repo, ...a) => git(repo, '--no-replace-objects', ...a);
// copia de HEAD, com os mesmos pais e um arquivo de codigo a mais, posta no lugar dele por git replace
const replaceHead = (repo) => {
  const original = head(repo);
  const parents = git(repo, 'log', '-1', '--format=%P', original).split(' ').flatMap((p) => ['-p', p]);
  const subject = git(repo, 'log', '-1', '--format=%s', original);
  commitWith(repo, 'extra', { 'extra.txt': 'unreviewed\n' });
  const copy = git(repo, 'commit-tree', 'HEAD^{tree}', ...parents, '-m', subject);
  git(repo, 'reset', '-q', '--hard', original);
  git(repo, 'replace', original, copy);
};
// o blob de code.txt, que a arvore entregue contem, passa a ser lido como outro conteudo
const replaceBlob = (repo) => {
  writeFileSync(join(repo, 'evil.txt'), 'unreviewed\n');
  const evil = git(repo, 'hash-object', '-w', 'evil.txt');
  rmSync(join(repo, 'evil.txt'));
  git(repo, 'replace', git(repo, 'rev-parse', 'HEAD:code.txt'), evil);
};
const withEnv = (name, value, body) => {
  const before = process.env[name];
  process.env[name] = value;
  try { body(); } finally {
    if (before === undefined) delete process.env[name];
    else process.env[name] = before;
  }
};

test('E131 C3: a replace of the branch HEAD with an extra code file: nothing is carried', () => carried({
  branch: replaceHead,
}, (c) => {
  assert.equal(realGit(c.repo, 'ls-tree', 'HEAD', 'extra.txt'), '');
  assert.notEqual(git(c.repo, 'ls-tree', 'HEAD', 'extra.txt'), '');
  noCarry(c, 'replaced HEAD');
}));

test('E131 C3: a replace of a blob of the delivered tree: nothing is carried', () => carried({
  branch: replaceBlob,
}, (c) => {
  assert.equal(git(c.repo, 'show', 'HEAD:code.txt'), 'unreviewed');
  assert.equal(realGit(c.repo, 'show', 'HEAD:code.txt'), 'c');
  noCarry(c, 'replaced blob');
}));

// git novo (2.56.1) morre com BUG numa base sem barra final; qualquer outra falha reprova o teste
const gitRefusesBase = (repo, base) => {
  const r = spawnSync('git', ['-C', repo, 'rev-parse', 'HEAD:code.txt'], { encoding: 'utf8', env: { ...process.env, GIT_REPLACE_REF_BASE: base } });
  if (r.status === 0) return false;
  assert.match(r.stderr, /trailing slash/);
  return true;
};
// com a base recusada, key falha pela mesma recusa sem imprimir nada, ou responde sem transportar;
// a ref de substituicao e criada sem a variavel, e run.json fica como estava
const noCarryRefused = (c, base) => {
  writeFileSync(join(c.repo, 'evil.txt'), 'unreviewed\n');
  const evil = git(c.repo, 'hash-object', '-w', 'evil.txt');
  rmSync(join(c.repo, 'evil.txt'));
  git(c.repo, 'update-ref', `${base}${head(c.repo, 'HEAD:code.txt')}`, evil);
  const file = join(c.repo, DIR, 'run.json');
  const before = readFileSync(file, 'utf8');
  withEnv('GIT_REPLACE_REF_BASE', base, () => {
    const r = run('key', c.repo, DIR, c.T1);
    if (r.status === 0) noCarry(c, `replace ref under ${base}`);
    else {
      assert.match(r.stderr, /trailing slash/);
      assert.equal(r.stdout, '');
    }
  });
  assert.equal(readFileSync(file, 'utf8'), before);
};

test('E131 C3: a replace ref under GIT_REPLACE_REF_BASE: nothing is carried', () => carried({}, (c) => {
  // base sem barra final: o git a usa como prefixo cru do nome da ref
  for (const base of ['refs/outra/', 'refs/outra-']) {
    if (!base.endsWith('/') && gitRefusesBase(c.repo, base)) {
      noCarryRefused(c, base);
      continue;
    }
    withEnv('GIT_REPLACE_REF_BASE', base, () => {
      replaceBlob(c.repo);
      assert.equal(git(c.repo, 'show', 'HEAD:code.txt'), 'unreviewed');
      noCarry(c, `replace ref under ${base}`);
      git(c.repo, 'replace', '-d', realGit(c.repo, 'rev-parse', 'HEAD:code.txt'));
      carries(c, `control without the replace ref under ${base}`);
    });
  }
}));

test('E131 C3: a ref under refs/replace/ refuses even when GIT_REPLACE_REF_BASE points elsewhere', () => carried({
  branch: replaceBlob,
}, (c) => withEnv('GIT_REPLACE_REF_BASE', 'refs/outra/', () => noCarry(c, 'default replace base'))));

// grava a arvore com as entradas [modo, nome, sha] como vieram, inclusive nomes repetidos
const literalTree = (repo, entries) => execFileSync('git', ['-C', repo, 'hash-object', '-t', 'tree', '--literally', '-w', '--stdin'], {
  encoding: 'utf8',
  input: Buffer.concat(entries.flatMap(([mode, name, sha]) => [Buffer.from(`${mode.replace(/^0+/, '')} ${name}\0`), Buffer.from(sha, 'hex')])),
}).trim();
const entriesOf = (repo, ref) => git(repo, 'ls-tree', ref).split('\n').map((l) => {
  const [meta, name] = l.split('\t');
  const [mode, , sha] = meta.split(' ');
  return [mode, name, sha];
});
const commitTreeOnHead = (repo, entries) => git(repo, 'update-ref', 'HEAD', git(repo, 'commit-tree', literalTree(repo, entries), '-p', 'HEAD', '-m', 'E9: tree'));

// a entrada revisada vem por ultimo: um mapa por caminho ficaria so com ela
test('E131 C3: a delivered tree with a duplicate file entry: nothing is carried', () => carried({
  branch: (repo) => {
    writeFileSync(join(repo, 'evil.txt'), 'unreviewed\n');
    const evil = git(repo, 'hash-object', '-w', 'evil.txt');
    rmSync(join(repo, 'evil.txt'));
    commitTreeOnHead(repo, entriesOf(repo, 'HEAD').flatMap((e) => (e[1] === 'code.txt' ? [['100644', 'code.txt', evil], e] : [e])));
  },
}, (c) => {
  assert.equal(git(c.repo, 'ls-tree', 'HEAD', '--', 'code.txt').split('\n').length, 2);
  noCarry(c, 'duplicate file entry');
}));

// os mesmos arquivos, partidos em duas entradas com o nome da pasta: nenhum caminho de arquivo se repete
test('E131 C3: a delivered tree with a duplicate directory entry: nothing is carried', () => carried({
  base: (repo) => commitWith(repo, 'lib', { 'lib/a.txt': 'a\n', 'lib/b.txt': 'b\n' }),
  branch: (repo) => {
    const halves = entriesOf(repo, 'HEAD:lib').map((e) => ['040000', 'lib', literalTree(repo, [e])]);
    commitTreeOnHead(repo, entriesOf(repo, 'HEAD').flatMap((e) => (e[1] === 'lib' ? halves : [e])));
  },
}, (c) => {
  assert.equal(git(c.repo, 'ls-tree', '-r', 'HEAD', '--', 'lib'), git(c.repo, 'ls-tree', '-r', c.at, '--', 'lib'));
  noCarry(c, 'duplicate directory entry');
}));

const writeGrafts = (repo, text) => {
  git(repo, 'config', 'advice.graftFileDeprecated', 'false');
  mkdirSync(join(repo, '.git', 'info'), { recursive: true });
  writeFileSync(join(repo, '.git', 'info', 'grafts'), text);
};

// os enxertos movem a base do merge de entrega para o commit revisado, e o alvo passa a "apagar" o codigo.
// O alvo precisa ter andado (drift): sem isso T0 e o pai do commit revisado e o enxerto `T0 -> at` fecha um
// ciclo no grafo, e a base do merge passa a depender das datas dos commits (mesmo segundo, segundos diferentes)
test('E131 C3: grafts on the recorded tip and on the sync merge: nothing is carried', () => carried({
  drift: (repo) => commitWith(repo, 'chore: target moved on'),
}, (c) => {
  const sync = git(c.repo, 'rev-parse', 'HEAD~1');
  // sem ciclo: T0 nao e ancestral do commit revisado, entao o enxerto nao o liga a si mesmo
  assert.equal(spawnSync('git', ['-C', c.repo, 'merge-base', '--is-ancestor', c.T0, c.at]).status, 1);
  carries(c, 'control without a grafts file');
  writeGrafts(c.repo, `${c.T0} ${c.at}\n${sync} ${git(c.repo, 'rev-parse', `${sync}^1`)}\n`);
  const delivered = git(c.repo, 'merge-tree', '--write-tree', 'alvo', 'HEAD');
  assert.notEqual(git(c.repo, 'ls-tree', 'HEAD', 'code.txt'), '');
  assert.equal(git(c.repo, 'ls-tree', delivered, 'code.txt'), '');
  noCarry(c, 'grafts that drop the reviewed code on delivery');
}));

test('E131 C3: any grafts file, seen from a linked worktree: nothing is carried', () => carried({}, (c) => {
  const wt = `${c.repo}-wt`;
  try {
    git(c.repo, 'worktree', 'add', '-q', '--detach', wt, 'HEAD');
    const linked = { ...c, repo: wt };
    carries(linked, 'control without a grafts file');
    writeGrafts(c.repo, '');
    noCarry(linked, 'empty grafts file in the common git directory');
  } finally { rmSync(wt, { recursive: true, force: true }); }
}));

test('E131 C3: GIT_GRAFT_FILE set, even to a missing file: nothing is carried', () => carried({}, (c) => {
  withEnv('GIT_GRAFT_FILE', join(c.repo, '.git', 'no-such-grafts'), () => noCarry(c, 'GIT_GRAFT_FILE set'));
  carries(c, 'control without GIT_GRAFT_FILE');
}));

test('E131 C3: a shallow clone: nothing is carried', () => carried({}, (c) => {
  const clones = mkdtempSync(join(tmpdir(), 'run-record-clone-'));
  try {
    const cloneOf = (name, ...depth) => {
      const dir = join(clones, name);
      execFileSync('git', ['clone', '-q', ...depth, '--branch', 'feat', pathToFileURL(c.repo).href, dir]);
      return { ...c, repo: dir };
    };
    carries(cloneOf('full'), 'control: a full clone');
    // a fronteira fica no T0: todo commit que a prova percorre ainda esta la
    const shallow = cloneOf('shallow', '--depth', '5');
    assert.equal(git(shallow.repo, 'rev-parse', '--is-shallow-repository'), 'true');
    assert.equal(git(shallow.repo, 'rev-list', `${c.T0}..${c.T1}`), git(c.repo, 'rev-list', `${c.T0}..${c.T1}`));
    noCarry(shallow, 'shallow repository');
  } finally { rmSync(clones, { recursive: true, force: true }); }
}));

test('E131 C3: a tip that was never merged into HEAD: nothing is carried', () => carried({
  unsynced: true,
}, (c) => {
  assert.notEqual(spawnSync('git', ['-C', c.repo, 'merge-base', '--is-ancestor', c.T1, 'HEAD']).status, 0);
  noCarry(c, 'unmerged tip');
}));

test('E131 C3: a tip that moved after the sync merge: nothing is carried', () => carried({}, (c) => {
  carries(c, 'control with the merged tip');
  git(c.repo, 'checkout', '-q', 'alvo');
  commitWith(c.repo, 'docs: relatorio do E2', { 'docs/reports/2026-12-05-E2-run.md': 'run\n' });
  const T2 = head(c.repo);
  git(c.repo, 'checkout', '-q', 'feat');
  noCarry(c, 'report committed on the target after the sync', T2);
}));

// regrava run.final num commit de registro, senao readRecorded o recusa
const tamper = (repo, change) => {
  const record = readRun(repo);
  change(record.final, repo);
  commitWith(repo, 'E9: run record (final)', { [`${DIR}run.json`]: `${JSON.stringify(record)}\n` });
};

test('E131: a rewritten run record with the same content still carries', () => carried({
  branch: (repo) => tamper(repo, () => {}),
}, (c) => carries(c, 'control of the tampered records')));

const tampered = {
  'a final without at (written by 2.13.0)': (final) => { delete final.at; },
  'a final without roadmapDir': (final) => { delete final.roadmapDir; },
  'an at that is a ref name': (final) => { final.at = 'HEAD'; },
  'an abbreviated at': (final) => { final.at = final.at.slice(0, 12); },
  // mesma arvore do commit revisado, fora da historia de HEAD
  'an at with the same tree outside the history of HEAD': (final, repo) => {
    final.at = git(repo, 'commit-tree', `${final.at}^{tree}`, '-p', `${final.at}^`, '-m', 'side');
  },
  'a tree that is not the one of at': (final) => { final.tree = '0'.repeat(64); },
  'a target that is a ref name': (final) => { final.target = 'alvo'; },
  'an abbreviated target': (final) => { final.target = final.target.slice(0, 12); },
  // sem objeto com esse nome, o git resolveria a ref e o intervalo ficaria vazio
  'a target that is a ref named like a full sha': (final, repo) => {
    final.target = 'ab'.repeat(32);
    git(repo, 'branch', final.target, 'alvo');
  },
};
for (const [why, change] of Object.entries(tampered)) {
  test(`E131 C4: ${why}: nothing is carried`, () => carried({ branch: (repo) => tamper(repo, change) }, (c) => noCarry(c, why)));
}

// um blob em milhares de caminhos longos: a saida de ls-tree -r passa do buffer padrao de execFileSync
test('E131: key reads a tree whose listing is larger than 1 MiB', () => withRepo((repo) => {
  const blob = head(repo, 'HEAD:code.txt');
  const entries = Array.from({ length: 5000 }, (_, i) => `100644 ${blob}\tbig/${'x'.repeat(200)}-${i}\n`).join('');
  execFileSync('git', ['-C', repo, 'update-index', '--index-info'], { input: entries });
  git(repo, 'commit', '-q', '-m', 'big tree');
  const size = execFileSync('git', ['-C', repo, 'ls-tree', '-r', 'HEAD'], { maxBuffer: 16 * 1024 * 1024 }).length;
  assert.ok(size > 1024 * 1024, `listing of ${size} bytes`);
  const r = run('key', repo, DIR);
  assert.equal(r.status, 0, r.stderr);
  assert.match(JSON.parse(r.stdout).tree, /^[0-9a-f]{64}$/);
}));

test('E131 C5: a tip that does not resolve: key exits 0 and prints the record unchanged', () => carried({}, (c) => {
  for (const tip of ['nowhere', '0123456789'.repeat(4), '--all', '']) noCarry(c, `tip ${tip}`, tip);
  assert.equal(run('key', c.repo, DIR, c.T1, 'extra').status, 2);
}));

test('P2.3: run-record prep and stale accept --payload-file > 20 KB', () => {
  const repo = makeRepo();
  const pf = join(repo, 'big-payload.json');
  try {
    const bigPrep = { targetHead: head(repo), gatesKey: 'kbig', baseline: { G1: 'ok', pad: 'p'.repeat(21000) } };
    assert.ok(JSON.stringify(bigPrep).length > 20000);
    writeFileSync(pf, JSON.stringify(bigPrep));
    rr('prep', repo, '--payload-file', pf);

    const tip = head(repo);
    const bigStale = {
      headSha: tip, br: 'main', target: 'main', targetTip: tip, roadmapDir: DIR,
      beforeKey: 'bk1', fp: 'fp1', rows: [{ ac: 'AC1', command: 'echo ok', exit: 1 }],
      why: 'stale '.repeat(4000), trailer: TRAILER,
    };
    assert.ok(JSON.stringify(bigStale).length > 20000);
    writeFileSync(pf, JSON.stringify(bigStale));
    rr('stale', repo, DIR, 'E9', '--payload-file', pf);
    const runRec = readRun(repo);
    assert.equal(runRec.stale.E, 'E9');
    assert.ok(runRec.stale.why.length >= 20000);

    const bigApprove = {
      prep: bigPrep,
      roadmapDir: DIR,
      trailer: TRAILER,
    };
    assert.ok(JSON.stringify(bigApprove).length > 20000);
    writeFileSync(pf, JSON.stringify(bigApprove));
    rr('approve', repo, DIR, 'E9', 'spec,plan,final', '-', '--payload-file', pf);
    const afterApprove = readRun(repo);
    assert.ok(afterApprove.spec && afterApprove.plan && afterApprove.final);
    assert.equal(afterApprove.prep.baseline.pad.length, 21000);

    for (const args of [
      ['prep', repo, '--payload-file', ''],
      ['stale', repo, DIR, 'E9', '--payload-file', ''],
      ['approve', repo, DIR, 'E9', 'spec', '-', '--payload-file', ''],
    ]) {
      const r = run(...args);
      assert.equal(r.status, 2, args.join(' '));
      assert.match(r.stderr, /cannot read payload file/);
    }
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});
