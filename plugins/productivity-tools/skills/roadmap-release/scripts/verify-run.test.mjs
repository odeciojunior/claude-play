import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, realpathSync, readFileSync, utimesSync, readdirSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join, dirname, basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync, spawn } from 'node:child_process';
import { canon, fnv1a } from '../../../lib/plan-digest.mjs';
import { parseCimProcs, runCheck } from './verify-run.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, 'verify-run.mjs');
const NONCE = 'n-1';

const sign = (p) => ({ ...p, digest: fnv1a(JSON.stringify(canon(p))) });
const enc = (obj) => encodeURIComponent(JSON.stringify(obj)).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
const run = (mode, payload) => {
  const r = spawnSync(process.execPath, [SCRIPT, mode, enc(payload)], { encoding: 'utf8' });
  let json = null;
  try { json = JSON.parse(r.stdout); } catch { /* not JSON */ }
  return { exit: r.status, stdout: r.stdout, json };
};
const outDigest = (o) => { const { digest, ...rest } = o; return fnv1a(JSON.stringify(canon(rest))) === digest; };
// Waits for the promise at most ms; the timer is cancelled once it settles, so no wait leaves a Timeout behind.
const within = (promise, ms, message) => {
  let timer;
  return Promise.race([promise, new Promise((_, rej) => { timer = setTimeout(() => rej(new Error(message)), ms); })]).finally(() => clearTimeout(timer));
};

function repo() {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'vr-')));
  const git = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  git('init', '-q', '-b', 'integ'); git('config', 'user.email', 'a@b.c'); git('config', 'user.name', 'a');
  writeFileSync(join(dir, 'a.txt'), 'a'); git('add', 'a.txt'); git('commit', '-qm', 'base');
  const base = git('rev-parse', 'HEAD');
  git('checkout', '-qb', 'e1'); writeFileSync(join(dir, 'b.txt'), 'b'); git('add', 'b.txt'); git('commit', '-qm', 'E1 T1: b');
  git('checkout', '-q', 'integ'); git('merge', '-q', '--no-ff', 'e1', '-m', 'merge: E1 in integ');
  const merge = git('rev-parse', 'HEAD');
  return { dir, git, base, merge };
}
const checkPayload = (r, o = {}) => sign({
  nonce: NONCE, repo: r.dir, intwt: r.dir, wtRoot: join(r.dir, 'wt'), target: 'integ', lastGood: r.merge, order: ['E1', 'E2'],
  claims: [{ id: 'E1', commit: r.merge }], reported: [{ id: 'E1', merged: true, broken: false, planOnly: false }, { id: 'E2', merged: false, broken: false, planOnly: false }],
  integBroken: false, ...o,
});

test('E10 AC2: check returns ok on a clean run and lists each divergence', () => {
  const r = repo();
  const ok = run('check', checkPayload(r));
  assert.equal(ok.exit, 0, ok.stdout);
  assert.equal(ok.json.tool, 'verify-run');
  assert.equal(ok.json.mode, 'check');
  assert.equal(ok.json.nonce, NONCE);
  assert.equal(ok.json.ok, true);
  assert.deepEqual(ok.json.divergences, []);
  assert.equal(ok.json.truth.lastGoodReachable, true);
  assert.deepEqual(ok.json.truth.mergedIds, ['E1']);
  assert.deepEqual(ok.json.truth.notMergedIds, ['E2']);
  assert.equal(ok.json.truth.clean, true);
  assert.equal(ok.json.truth.targetHead, r.merge);
  assert.deepEqual(ok.json.truth.claims, [{ id: 'E1', commit: r.merge, reachable: true }]);
  assert.ok(ok.json.truth.worktrees.length >= 1);
  assert.deepEqual(ok.json.truth.strays, []);
  assert.ok(outDigest(ok.json));

  // reported merged without a "merge: <id> in <target>" commit
  const a = run('check', checkPayload(r, { reported: [{ id: 'E1', merged: true }, { id: 'E2', merged: true }] }));
  assert.equal(a.json.ok, false);
  assert.ok(a.json.divergences.some((d) => /^E2: the result says merged, but there is no "merge: E2 in integ"/.test(d)), a.json.divergences.join('|'));
  // claimed commit outside the target
  r.git('checkout', '-q', 'e1'); writeFileSync(join(r.dir, 'c.txt'), 'c'); r.git('add', 'c.txt'); r.git('commit', '-qm', 'E1 T2: c');
  const off = r.git('rev-parse', 'HEAD'); r.git('checkout', '-q', 'integ');
  const b = run('check', checkPayload(r, { claims: [{ id: 'E1', commit: off }] }));
  assert.ok(b.json.divergences.some((d) => d.startsWith('E1: the claimed merge commit ' + off + ' is not on integ')), b.json.divergences.join('|'));
  assert.equal(b.json.truth.claims[0].reachable, false);
  // validated tip that is not an ancestor
  const c = run('check', checkPayload(r, { lastGood: off }));
  assert.equal(c.json.truth.lastGoodReachable, false);
  assert.ok(c.json.divergences.some((d) => d.startsWith('the validated tip claimed by the run (' + off + ') is not confirmed as an ancestor of integ')));
  // dirty target
  writeFileSync(join(r.dir, 'dirty.txt'), 'x');
  const d = run('check', checkPayload(r));
  assert.equal(d.json.truth.clean, false);
  assert.ok(d.json.divergences.some((x) => x === 'the target integ has uncommitted files'));
  assert.equal(run('check', checkPayload(r, { integBroken: true })).json.ok, true);
});

test('E91 AC3: check accuses the review log the report cites when it is not on its ref', () => {
  const r = repo();
  const slugged = (o = {}) => checkPayload(r, { slug: 'x', prefix: 'feat/', ...o });
  const missing = (id, ref) => `${id}: the review log docs/plans/x-${id}/reviews.md cited by the report is not on ${ref}`;
  // merged without the log on the target; the not merged E2 has no branch, so it is not accused (C3)
  const a = run('check', slugged());
  assert.equal(a.exit, 0, a.stdout);
  assert.equal(a.json.ok, false);
  assert.deepEqual(a.json.divergences, [missing('E1', 'integ')]);
  assert.deepEqual(a.json.truth.reviewsMissing, [{ id: 'E1', path: 'docs/plans/x-E1/reviews.md', ref: 'integ' }]);
  // with the log committed on the target
  mkdirSync(join(r.dir, 'docs', 'plans', 'x-E1'), { recursive: true });
  writeFileSync(join(r.dir, 'docs', 'plans', 'x-E1', 'reviews.md'), 'log');
  r.git('add', 'docs'); r.git('commit', '-qm', 'E1: review log');
  const b = run('check', slugged());
  assert.equal(b.json.ok, true, b.stdout);
  assert.deepEqual(b.json.divergences, []);
  assert.deepEqual(b.json.truth.reviewsMissing, []);
  // not merged, with a branch that does not hold its log
  r.git('branch', 'feat/E2', r.base);
  const unmerged = (o) => slugged({ reported: [{ id: 'E1', merged: true, broken: false, planOnly: false }, { id: 'E2', merged: false, broken: false, planOnly: false, ...o }] });
  const c = run('check', unmerged({ failKind: 'conteudo' }));
  assert.deepEqual(c.json.divergences, [missing('E2', 'feat/E2')]);
  // an orphan branch of a deliverable that did not run (no failKind), and a stop for a person (nothing is written on purpose), are not accused
  for (const o of [{}, { failKind: 'humano' }]) {
    const n = run('check', unmerged(o));
    assert.deepEqual(n.json.divergences, [], JSON.stringify(o));
    assert.deepEqual(n.json.truth.reviewsMissing, [], JSON.stringify(o));
  }
  // without slug the output is the one of before
  const d = run('check', checkPayload(r));
  assert.equal(d.json.ok, true, d.stdout);
  assert.deepEqual(d.json.divergences, []);
  assert.equal('reviewsMissing' in d.json.truth, false);
});

test('E91 AC6: a wait with a deadline leaves no Timeout behind once it settles, and rejects at the deadline', async () => {
  const timers = () => process.getActiveResourcesInfo().filter((x) => x === 'Timeout').length;
  const before = timers();
  assert.equal(await within(Promise.resolve('ok'), 10000, 'unused'), 'ok');
  await assert.rejects(within(Promise.reject(new Error('boom')), 10000, 'unused'), /boom/);
  assert.ok(timers() <= before, `${timers()} Timeout entries, ${before} before`);
  await assert.rejects(within(new Promise(() => {}), 20, 'no port within 10 s'), { message: 'no port within 10 s' });
});

test('E10 AC2: check lists a stray file loose in the worktree root', () => {
  const r = repo();
  const wt = join(r.dir, 'wt'); mkdirSync(join(wt, '_tmp'), { recursive: true }); writeFileSync(join(wt, 'loose.txt'), 'x');
  const o = run('check', checkPayload(r, { wtRoot: wt }));
  assert.deepEqual(o.json.truth.strays, ['loose.txt']);
});

test('E10 AC3: a group of three whose second fails skips the third, runs finally and returns each result', () => {
  const r = repo();
  const cli = JSON.stringify({ tool: 'roadmap', summary: { exitCode: 0, huge: 'x'.repeat(5000) }, errors: [], result: { id: 'BLQ-1', big: 'y'.repeat(5000) }, changed: ['a'], other: 'z' });
  writeFileSync(join(r.dir, 'cli.json'), cli);
  const steps = [
    'node -e "require(\'fs\').writeFileSync(\'w1.txt\',\'1\'); process.stdout.write(require(\'fs\').readFileSync(\'cli.json\',\'utf8\'))"',
    'node -e "process.stdout.write(\'q\'.repeat(3000)); process.exit(1)"',
    'node -e "require(\'fs\').writeFileSync(\'w3.txt\',\'3\')"',
  ];
  const o = run('group', sign({ nonce: NONCE, cwd: r.dir, steps, finally: { commit: { add: ['w1.txt'], message: ['E1 record', 'Co-Authored-By: X'] } } }));
  assert.equal(o.exit, 0, o.stdout);
  assert.equal(o.json.tool, 'verify-run');
  assert.equal(o.json.mode, 'group');
  assert.equal(o.json.nonce, NONCE);
  assert.deepEqual(o.json.stopped, { n: 2, exit: 1 });
  assert.equal(o.json.steps.length, 2);
  assert.deepEqual(o.json.steps.map((s) => [s.n, s.exit]), [[1, 0], [2, 1]]);
  const red = JSON.parse(o.json.steps[0].out);
  assert.deepEqual(red, { tool: 'roadmap', summary: { exitCode: 0 }, errors: [], result: { id: 'BLQ-1' }, changed: ['a'] });
  assert.equal(o.json.steps[1].out.length, 2000);
  assert.equal(existsSync(join(r.dir, 'w3.txt')), false);
  assert.equal(existsSync(join(r.dir, 'w1.txt')), true);
  assert.equal(o.json.commit, true);
  assert.equal(o.json.head, r.git('rev-parse', 'HEAD'));
  assert.equal(r.git('log', '-1', '--format=%s'), 'E1 record');
  assert.match(r.git('log', '-1', '--format=%b'), /Co-Authored-By: X/);
  assert.ok(outDigest(o.json));
});

test('E10 AC3: a group with nothing to commit and no stop reports commit false and stopped null', () => {
  const r = repo();
  const o = run('group', sign({ nonce: NONCE, cwd: r.dir, steps: ['git status --porcelain'], finally: { commit: { add: ['a.txt'], message: ['m'] } } }));
  assert.equal(o.json.stopped, null);
  assert.equal(o.json.commit, false);
  assert.equal(o.json.head, r.merge);
  const n = run('group', sign({ nonce: 'n-2', cwd: r.dir, steps: ['node -e "process.stdout.write(\'hi\')"'], finally: null }));
  assert.equal(n.json.steps[0].out, 'hi');
  assert.equal(n.json.commit, false);
});

test('E10 AC3: the tokenizer handles quotes and refuses shell metacharacters and other programs without running', () => {
  const r = repo();
  const q = run('group', sign({ nonce: NONCE, cwd: r.dir, steps: [`node -e 'process.stdout.write("a b;c")'`, `node -e "process.stdout.write(\\"x\\" + 'it' )"`, `node -e 'process.stdout.write("it'\\''s")'`], finally: null }));
  assert.deepEqual(q.json.steps.map((s) => s.out), ['a b;c', 'xit', "it's"]);
  for (const bad of ['node -e "1" | cat', 'node -e 1; node -e 2', 'node -e 1 && node -e 2', 'node -e "$(echo 1)"', 'node -e `echo 1`', 'node -e 1 > f.txt', 'rm -rf x', 'echo hi', 'node -e "$HOME"']) {
    const o = run('group', sign({ nonce: NONCE, cwd: r.dir, steps: ['node -e "require(\'fs\').writeFileSync(\'ran.txt\',\'1\')"', bad], finally: null }));
    assert.equal(o.exit, 2, bad);
    assert.equal(existsSync(join(r.dir, 'ran.txt')), false, 'nothing runs when a step is refused: ' + bad);
    assert.ok(o.json.error, bad);
  }
});

test('E10 AC3: a payload with a wrong digest exits 2 and runs nothing, in both subcommands', () => {
  const r = repo();
  const g = sign({ nonce: NONCE, cwd: r.dir, steps: ['node -e "require(\'fs\').writeFileSync(\'ran.txt\',\'1\')"'], finally: null });
  const gBad = run('group', { ...g, steps: ['node -e "require(\'fs\').writeFileSync(\'ran.txt\',\'2\')"'] });
  assert.equal(gBad.exit, 2);
  assert.equal(existsSync(join(r.dir, 'ran.txt')), false);
  assert.match(gBad.json.error, /digest/);
  const cBad = run('check', { ...checkPayload(r), target: 'other' });
  assert.equal(cBad.exit, 2);
  assert.match(cBad.json.error, /digest/);
  assert.equal(run('group', { ...g, digest: undefined }).exit, 2);
  assert.equal(spawnSync(process.execPath, [SCRIPT, 'group', '%E0%A4%A'], { encoding: 'utf8' }).status, 2);
  assert.equal(spawnSync(process.execPath, [SCRIPT, 'nope', 'x'], { encoding: 'utf8' }).status, 2);
});

// ---- read: the signed read-back of a roadmap record (replaces the haiku copy of five stdouts)
const TRACKER = join(HERE, '..', '..', 'roadmap-tracker', 'scripts');
const CLI = join(TRACKER, 'roadmap.mjs');
const FIXTURE = join(TRACKER, 'fixtures', 'valid');
const readPayload = (r, o = {}) => sign({ nonce: 'rd-1', cwd: r.dir, cli: CLI, folder: FIXTURE, deliverable: 'E1', ...o });

test('read: signed output with the panel row, checker, pending ids, head and clean flag', () => {
  const r = repo();
  const o = run('read', readPayload(r));
  assert.equal(o.exit, 0, o.stdout);
  assert.equal(o.json.tool, 'verify-run');
  assert.equal(o.json.mode, 'read');
  assert.equal(o.json.nonce, 'rd-1');
  assert.ok(outDigest(o.json));
  assert.deepEqual(o.json.exits, { status: 0, brief: 0, pendingDecisions: 0, head: 0, porcelain: 0 });
  assert.equal(o.json.status.result.panel.length, 1);
  assert.equal(o.json.status.result.panel[0].id, 'E1');
  assert.equal(o.json.status.result.panel[0].segments[0].word, 'spec');
  assert.equal(o.json.status.summary.exitCode, 0);
  assert.equal(o.json.brief.result.checker.errors, 0);
  assert.equal(typeof o.json.brief.result.checker.warnings, 'number');
  assert.deepEqual(o.json.pendingDecisions.result.decisions, []);
  assert.equal(o.json.head, r.merge);
  assert.equal(o.json.porcelain, '');
  assert.equal(o.json.clean, true);
  assert.ok(o.stdout.length < 8000, String(o.stdout.length));
});

test('read: never writes; a dirty tree shows in porcelain and clean=false; a bad CLI becomes null with its exit code', () => {
  const r = repo();
  writeFileSync(join(r.dir, 'dirty.txt'), 'x');
  const before = r.git('status', '--porcelain');
  const o = run('read', readPayload(r));
  assert.equal(r.git('status', '--porcelain'), before);
  assert.equal(o.json.clean, false);
  assert.match(o.json.porcelain, /dirty\.txt/);
  const bad = run('read', readPayload(r, { folder: join(r.dir, 'nope') }));
  assert.equal(bad.exit, 0);
  assert.deepEqual(bad.json.status.errors, [{ code: 'not-found' }], 'a refusal envelope with exit 2 keeps its code');
  assert.equal(bad.json.brief, null);
  assert.notEqual(bad.json.exits.status, 0);
  const noGit = run('read', readPayload(r, { cwd: tmpdir() }));
  assert.equal(noGit.json.head, '');
});

test('read: refuses a wrong digest, a missing field and an option-like deliverable, running nothing', () => {
  const r = repo();
  assert.match(run('read', { ...readPayload(r), deliverable: 'E2' }).json.error, /digest/);
  assert.equal(run('read', readPayload(r, { cli: undefined })).exit, 2);
  assert.equal(run('read', readPayload(r, { deliverable: '--json' })).exit, 2);
});

test('read: a huge CLI answer is cut so the output stays under 8000 characters, with the counts kept', async () => {
  const { buildRead } = await import('./verify-run.mjs');
  const cliOut = (result) => ({ exit: 0, stdout: JSON.stringify({ tool: 'roadmap', summary: { exitCode: 0 }, result }) });
  const long = 'x'.repeat(5000);
  const codes = Array.from({ length: 500 }, (_, i) => 'code-' + long.slice(0, 80) + i);
  const d = buildRead({
    status: cliOut({ panel: [{ id: 'E1', segments: Array.from({ length: 40 }, (_, i) => ({ label: i === 39 ? 'code' : long, word: long, note: long + Array.from({ length: 12 }, (_, k) => ` BLQ-${k}${'9'.repeat(k < 6 ? 2 : 40)}`).join('') + (i === 39 ? ' BLQ-7' : '') })), evidence: long, next: long }] }),
    brief: cliOut({ checker: { folder: long, plugin: '1', stale: false, errors: 300, warnings: 300, errorCodes: codes, warningCodes: codes } }),
    pending: cliOut({ decisions: Array.from({ length: 1000 }, (_, i) => ({ id: 'DEC-' + (100000 + i) })) }),
    head: { exit: 0, stdout: 'a'.repeat(40) + '\n' },
    porcelain: { exit: 0, stdout: Array.from({ length: 300 }, (_, i) => ` M ${long}${i}`).join('\n') },
  }, 'E1', 'code');
  const text = JSON.stringify({ tool: 'verify-run', mode: 'read', nonce: 'n'.repeat(80), ...d, digest: 'd'.repeat(8) });
  assert.ok(text.length < 8000, String(text.length));
  const segsOut = d.status.result.panel[0].segments;
  assert.ok(segsOut.length <= 4, String(segsOut.length));
  const code = segsOut.find((x) => x.label === 'code');
  assert.ok(code, 'the piece segment stays within the cap of 4');
  assert.ok(code.blqIds.length <= 5 && code.blqIds.every((x) => x.length <= 20), JSON.stringify(code.blqIds));
  assert.ok(code.blqIds.includes('BLQ-099'), 'a BLQ id of the piece is found');
  assert.equal(d.brief.result.checker.errors, 300);
  assert.equal(d.pendingDecisions.result.total, 1000);
  assert.equal(d.clean, false);
  assert.match(d.porcelain, /\[\+\d+ lines cut\]$/);
});

test('read: a refused status (exit 1, CLI JSON) carries the codes with an empty result; brief and pending stay null', async () => {
  const { buildRead } = await import('./verify-run.mjs');
  const refusedOut = (errors) => ({ exit: 1, stdout: JSON.stringify({ tool: 'roadmap', summary: { exitCode: 1 }, errors }) });
  const base = { head: { exit: 0, stdout: 'abc\n' }, porcelain: { exit: 0, stdout: '' } };
  const d = buildRead({ ...base, status: refusedOut([{ code: 'deliverable-unknown' }, { code: 'b'.repeat(100) }, { code: 'c' }, { code: 'd' }]), brief: refusedOut([{ code: 'x' }]), pending: refusedOut([{ code: 'y' }]) }, 'E99', 'code');
  assert.deepEqual(d.status, { tool: 'roadmap', summary: { exitCode: 1 }, errors: [{ code: 'deliverable-unknown' }, { code: 'b'.repeat(40) }, { code: 'c' }], result: {} });
  assert.equal(d.brief, null);
  assert.equal(d.pendingDecisions, null);
  const e = buildRead({ ...base, status: { exit: 1, stdout: JSON.stringify({ tool: 'roadmap', summary: { exitCode: 1 } }) }, brief: refusedOut([]), pending: refusedOut([]) }, 'E99', 'code');
  assert.deepEqual(e.status.errors, []);
  assert.deepEqual(e.status.result, {});
  const n = buildRead({ ...base, status: { exit: 1, stdout: 'boom' }, brief: refusedOut([]), pending: refusedOut([]) }, 'E99', 'code');
  assert.equal(n.status, null);
});

test('read: a refused status with exit 2 (usage envelope) keeps the code; exit 0 is still a success', async () => {
  const { buildRead } = await import('./verify-run.mjs');
  const base = { head: { exit: 0, stdout: 'abc\n' }, porcelain: { exit: 0, stdout: '' } };
  const out = JSON.stringify({ tool: 'roadmap', summary: { exitCode: 2 }, errors: [{ code: 'usage' }] });
  const d = buildRead({ ...base, status: { exit: 2, stdout: out }, brief: { exit: 2, stdout: out }, pending: { exit: 2, stdout: out } }, 'E99', 'code');
  assert.deepEqual(d.status.errors, [{ code: 'usage' }]);
  assert.deepEqual(d.status.result, {});
});

// Every cap filled: 100 pending ids of 20 chars, a 64-char head, 20 porcelain lines of 100 chars, the piece at segment 39, 5 BLQ ids of 20 chars in every note.
const maxRead = async ({ porcelain = true, nonce = 'n'.repeat(80) } = {}) => {
  const { buildRead } = await import('./verify-run.mjs');
  const cliOut = (result) => ({ exit: 0, stdout: JSON.stringify({ tool: 'roadmap', summary: { exitCode: 0 }, result }) });
  const long = 'x'.repeat(5000);
  const blqs = Array.from({ length: 5 }, (_, k) => ' BLQ-' + String(k).repeat(16)).join('');
  const ids = Array.from({ length: 100 }, (_, i) => 'DEC-' + String(1e15 + i));
  const segs = Array.from({ length: 40 }, (_, i) => ({ label: i === 39 ? 'code' : long, word: i === 39 ? 'plano' : long, note: long + blqs }));
  const d = buildRead({
    status: cliOut({ panel: [{ id: 'E1', segments: segs, evidence: long, next: long }] }),
    brief: cliOut({ checker: { folder: long, plugin: '1', stale: false, errors: 0, warnings: 300, errorCodes: [], warningCodes: Array.from({ length: 50 }, () => long) } }),
    pending: cliOut({ decisions: ids.map((id) => ({ id })) }),
    head: { exit: 0, stdout: 'a'.repeat(64) + '\n' },
    porcelain: { exit: 0, stdout: porcelain ? Array.from({ length: 300 }, (_, i) => ` M ${long}${i}`).join('\n') : '' },
  }, 'E1', 'code', nonce);
  const text = JSON.stringify({ tool: 'verify-run', mode: 'read', nonce, ...d, digest: 'd'.repeat(8) });
  return { d, text, ids };
};

test('read: with every cap filled the output (envelope included) stays under 8000 and keeps the piece, its blqIds, head, exits and error count', async () => {
  const { d, text } = await maxRead();
  assert.ok(text.length < 8000, String(text.length));
  const code = d.status.result.panel[0].segments.find((x) => x.label === 'code');
  assert.ok(code, 'the piece segment stays');
  assert.equal(code.blqIds.length, 5);
  assert.equal(d.head, 'a'.repeat(64));
  assert.equal(d.exits.porcelain, 0);
  assert.equal(d.brief.result.checker.errors, 0);
  assert.equal(d.clean, false, 'clean comes from the full porcelain');
  assert.ok(d.porcelain.startsWith(' M x'), 'the first porcelain line stays');
  assert.match(d.porcelain, /\[\+\d+ lines cut\]$/);
  assert.equal(d.pendingDecisions.result.total, 100);
});

test('read: a long nonce makes the budget drop the OLDEST pending ids and cut notes; total stays and recordVerdict accepts the newest written id', async () => {
  const { loadPure } = await import('../workflow/load-pure.mjs');
  const PU = loadPure();
  for (const nonce of ['n'.repeat(80), 'n'.repeat(2000), 'n'.repeat(3500)]) {
    const { d, text, ids } = await maxRead({ porcelain: false, nonce });
    assert.ok(text.length < 8000, `${nonce.length}: ${text.length}`);
    const list = d.pendingDecisions.result.decisions.map((x) => x.id);
    assert.equal(d.pendingDecisions.result.total, 100);
    assert.equal(list[list.length - 1], ids[99], 'the newest stays');
    if (nonce.length > 80) assert.ok(list.length < 100, 'oldest dropped');
    const code = d.status.result.panel[0].segments.find((x) => x.label === 'code');
    assert.ok(code && code.blqIds.length === 5);
    const ok = (cmd, result) => JSON.stringify({ tool: 'roadmap', command: cmd, changed: ['state.md'], result, errors: [], summary: { exitCode: 0 } });
    const expected = ['node "cli" set-status f E1 code plano', 'node "cli" add-decision f x'];
    const results = { runs: [{ n: 1, exit: 0, stdout: ok('set-status', {}) }, { n: 2, exit: 0, stdout: ok('add-decision', { id: ids[99], existing: false }) }] };
    const v = PU.recordVerdict({ expected, results, read: { ...d }, E: 'E1', word: 'plano', piece: 'code', blockedStatus: 'bloqueado' });
    assert.ok(v.ok, v.failures.join('; '));
  }
});

test('read: with 101 pending decisions the NEWEST 100 stay, the total says 101', async () => {
  const { buildRead } = await import('./verify-run.mjs');
  const cliOut = (result) => ({ exit: 0, stdout: JSON.stringify({ tool: 'roadmap', summary: { exitCode: 0 }, result }) });
  const d = buildRead({ status: cliOut({ panel: [] }), brief: cliOut({ checker: { errors: 0, warnings: 0 } }), pending: cliOut({ decisions: Array.from({ length: 101 }, (_, i) => ({ id: 'DEC-' + (100 + i) })) }),
    head: { exit: 0, stdout: 'h\n' }, porcelain: { exit: 0, stdout: '' } }, 'E1');
  const ids = d.pendingDecisions.result.decisions.map((x) => x.id);
  assert.equal(ids.length, 100);
  assert.equal(d.pendingDecisions.result.total, 101);
  assert.ok(ids.includes('DEC-200'), 'the newest stays');
  assert.ok(!ids.includes('DEC-100'), 'the oldest goes');
});

test('read: the first porcelain line keeps its leading space; the BLQ id is searched in the full note and the piece segment is not cut', async () => {
  const { buildRead } = await import('./verify-run.mjs');
  const cliOut = (result) => ({ exit: 0, stdout: JSON.stringify({ tool: 'roadmap', summary: { exitCode: 0 }, result }) });
  const seg = (label, note) => ({ label, word: 'bloqueado', note });
  const segs = [seg('a', 'x'), seg('b', 'x'), seg('c', 'x'), seg('d', 'x'), seg('code', 'y'.repeat(600) + ' blocked by BLQ-7')];
  const mk = (piece) => buildRead({ status: cliOut({ panel: [{ id: 'E1', segments: segs }] }), brief: cliOut({ checker: { errors: 0, warnings: 0 } }), pending: cliOut({ decisions: [] }),
    head: { exit: 0, stdout: 'h\n' }, porcelain: { exit: 0, stdout: ' M docs/a.md\n?? b.txt\n' } }, 'E1', piece);
  const d = mk('code');
  assert.equal(d.porcelain.split('\n')[0], ' M docs/a.md');
  const row = d.status.result.panel[0];
  const code = row.segments.find((x) => x.label === 'code');
  assert.ok(code, 'the piece segment is kept within the cap of 4');
  assert.ok(code.note.length <= 203, 'the piece note is cut like the others; blqIds covers the BLQ check');
  assert.ok(row.segments.every((x) => Array.isArray(x.blqIds)));
  assert.deepEqual(code.blqIds, ['BLQ-7']);
  assert.deepEqual(mk(undefined).status.result.panel[0].segments[0].blqIds, []);
});

test('read: git runs with --no-optional-locks (the read never touches the index)', () => {
  const src = readFileSync(SCRIPT, 'utf8');
  assert.match(src, /'--no-optional-locks', 'status', '--porcelain'/);
});

// ---- DEC-714: the group is idempotent by nonce (a marker in the git dir of the payload cwd)
const counterStep = (file) => `node -e "require('fs').appendFileSync('${file.split('\\').join('/')}','x')"`;
const markerDir = (r) => join(r.git('rev-parse', '--absolute-git-dir'), 'verify-run');
const markerFile = (r, nonce = NONCE) => join(markerDir(r), fnv1a(nonce) + '.json');
const groupPayload = (r, steps, o = {}) => sign({ nonce: NONCE, cwd: r.dir, steps, finally: null, ...o });

test('DEC-714: the same group twice runs its steps once and prints the same output', () => {
  const r = repo();
  const side = join(realpathSync(mkdtempSync(join(tmpdir(), 'vr-side-'))), 'count.txt');
  const p = groupPayload(r, [counterStep(side)]);
  const a = run('group', p);
  const b = run('group', p);
  assert.equal(a.exit, 0, a.stdout);
  assert.equal(readFileSync(side, 'utf8'), 'x', 'the step ran once');
  assert.equal(b.exit, 0);
  assert.equal(b.stdout, a.stdout, 'byte-identical');
  assert.ok(outDigest(b.json));
  const m = JSON.parse(readFileSync(markerFile(r), 'utf8'));
  assert.equal(m.nonce, NONCE);
  assert.equal(m.digest, p.digest);
  assert.equal(m.output, a.stdout);
});

test('DEC-714: a stopped group is also replayed, not rerun', () => {
  const r = repo();
  const side = join(realpathSync(mkdtempSync(join(tmpdir(), 'vr-side-'))), 'count.txt');
  const p = groupPayload(r, [counterStep(side), 'node -e "process.exit(3)"']);
  const a = run('group', p);
  const b = run('group', p);
  assert.deepEqual(a.json.stopped, { n: 2, exit: 3 });
  assert.equal(b.stdout, a.stdout);
  assert.equal(readFileSync(side, 'utf8'), 'x');
});

test('DEC-714: the same nonce with another digest is refused and runs nothing', () => {
  const r = repo();
  const side = join(realpathSync(mkdtempSync(join(tmpdir(), 'vr-side-'))), 'count.txt');
  run('group', groupPayload(r, [counterStep(side)]));
  const o = run('group', groupPayload(r, [counterStep(side), counterStep(side)]));
  assert.equal(o.exit, 2);
  assert.equal(o.json.tool, 'verify-run');
  assert.ok(o.json.error);
  assert.equal(readFileSync(side, 'utf8'), 'x');
});

test('DEC-714: a marker without output (the process died mid-run) is refused and runs nothing', () => {
  const r = repo();
  const side = join(realpathSync(mkdtempSync(join(tmpdir(), 'vr-side-'))), 'count.txt');
  const p = groupPayload(r, [counterStep(side)]);
  mkdirSync(markerDir(r), { recursive: true });
  writeFileSync(markerFile(r), JSON.stringify({ nonce: NONCE, digest: p.digest }));
  const o = run('group', p);
  assert.equal(o.exit, 2);
  assert.ok(o.json.error);
  assert.equal(existsSync(side), false);
});

test('DEC-714: a marker that cannot be written refuses and runs nothing', () => {
  const r = repo();
  const side = join(realpathSync(mkdtempSync(join(tmpdir(), 'vr-side-'))), 'count.txt');
  writeFileSync(markerDir(r), 'a file where the folder should be');
  const o = run('group', groupPayload(r, [counterStep(side)]));
  assert.equal(o.exit, 2);
  assert.ok(o.json.error);
  assert.equal(existsSync(side), false);
});

test('DEC-714: the worktree stays clean after a group (the marker lives in the git dir)', () => {
  const r = repo();
  run('group', groupPayload(r, ['git status --porcelain']));
  assert.equal(existsSync(markerFile(r)), true);
  assert.equal(r.git('status', '--porcelain'), '');
});

test('DEC-714: markers older than 7 days are pruned at start, newer ones stay', () => {
  const r = repo();
  mkdirSync(markerDir(r), { recursive: true });
  const old = join(markerDir(r), 'old.json'), fresh = join(markerDir(r), 'fresh.json');
  writeFileSync(old, '{}'); writeFileSync(fresh, '{}');
  const t = (Date.now() - 8 * 86400000) / 1000;
  utimesSync(old, t, t);
  const o = run('group', groupPayload(r, ['git status --porcelain']));
  assert.equal(o.exit, 0, o.stdout);
  assert.equal(existsSync(old), false);
  assert.equal(existsSync(fresh), true);
});

// ---- DEC-714 review: nonce in late refusals, atomic output, live pid, marker removed on a refused step
const runEnv = (payload, env) => {
  const r = spawnSync(process.execPath, [SCRIPT, 'group', enc(payload)], { encoding: 'utf8', env: { ...process.env, ...env } });
  let json = null; try { json = JSON.parse(r.stdout); } catch { /* */ }
  return { exit: r.status, stdout: r.stdout, json };
};
test('DEC-714: refusals after the digest check carry the nonce, the ones before it do not', () => {
  const r = repo();
  const sideless = 'node -e "1"';
  const pre = run('group', { ...groupPayload(r, [sideless]), steps: ['node -e "2"'] });
  assert.equal(pre.exit, 2);
  assert.equal(pre.json.nonce, undefined);
  const bad = run('group', groupPayload(r, [sideless, 'echo hi']));
  assert.equal(bad.json.nonce, NONCE, 'tokenize refusal');
  const missing = run('group', sign({ nonce: NONCE, cwd: r.dir, steps: 'x' }));
  assert.equal(missing.json.nonce, NONCE, 'missing field');
  const p = groupPayload(r, [sideless], { nonce: 'n-m' });
  run('group', p);
  const other = run('group', groupPayload(r, [sideless, sideless], { nonce: 'n-m' }));
  assert.equal(other.json.nonce, 'n-m', 'marker refusal');
});

test('DEC-714: the replay reads complete JSON and no temp file is left', () => {
  const r = repo();
  const o = run('group', groupPayload(r, ['git status --porcelain']));
  assert.equal(JSON.parse(readFileSync(markerFile(r), 'utf8')).output, o.stdout);
  assert.deepEqual(readdirSync(markerDir(r)).filter((f) => !f.endsWith('.json')), []);
});

test('DEC-714: a tokenize refusal removes the marker (nothing started)', () => {
  const r = repo();
  const o = run('group', groupPayload(r, ['echo hi']));
  assert.equal(o.exit, 2);
  assert.equal(existsSync(markerFile(r)), false);
});

test('DEC-714: marker without output and a dead pid is refused at once', () => {
  const r = repo();
  const p = groupPayload(r, ['git status --porcelain']);
  const dead = spawnSync(process.execPath, ['-e', '0']);
  mkdirSync(markerDir(r), { recursive: true });
  writeFileSync(markerFile(r), JSON.stringify({ nonce: NONCE, digest: p.digest, pid: 2 ** 22 + 12345 }));
  const t = Date.now();
  const o = runEnv(p, { VERIFY_RUN_WAIT_MS: '20000' });
  assert.equal(o.exit, 2);
  assert.ok(Date.now() - t < 10000);
  assert.ok(dead);
});

test('DEC-714: a live pid without output is waited for, then the output is replayed', async () => {
  const r = repo();
  const p = groupPayload(r, ['git status --porcelain']);
  const child = spawn(process.execPath, ['-e', 'setTimeout(()=>{},20000)']);
  try {
    mkdirSync(markerDir(r), { recursive: true });
    writeFileSync(markerFile(r), JSON.stringify({ nonce: NONCE, digest: p.digest, pid: child.pid }));
    const output = '{"tool":"verify-run","mode":"group","done":true}\n';
    setTimeout(() => writeFileSync(markerFile(r), JSON.stringify({ nonce: NONCE, digest: p.digest, pid: child.pid, output })), 1500);
    const o = await new Promise((res) => { const c = spawn(process.execPath, [SCRIPT, 'group', enc(p)], { env: { ...process.env, VERIFY_RUN_WAIT_MS: '15000' } }); let s = ''; c.stdout.on('data', (d) => { s += d; }); c.on('close', (code) => res({ code, s })); });
    assert.equal(o.s, output);
    // never finishing: refused after the bound
    writeFileSync(markerFile(r), JSON.stringify({ nonce: NONCE, digest: p.digest, pid: child.pid }));
    const t = Date.now();
    const late = runEnv(p, { VERIFY_RUN_WAIT_MS: '1200' });
    assert.equal(late.exit, 2);
    assert.ok(Date.now() - t >= 1000);
  } finally { child.kill(); }
});

// ---- E32: procs mode (list and end the processes of a deliverable) ----

test('E32 procs: parsers read fixed outputs', async () => {
  const { parseCimProcs, parsePs, parseNetTcpListen, parseLsofListen } = await import('./verify-run.mjs');
  assert.deepEqual(parseCimProcs('{"ProcessId":10,"ParentProcessId":4,"CommandLine":null}'), [{ pid: 10, ppid: 4, cmd: '' }]);
  assert.deepEqual(
    parseCimProcs('[{"ProcessId":11,"ParentProcessId":10,"CommandLine":"node a.js"},{"ProcessId":12,"ParentProcessId":10,"CommandLine":null}]'),
    [{ pid: 11, ppid: 10, cmd: 'node a.js' }, { pid: 12, ppid: 10, cmd: '' }],
  );
  assert.deepEqual(parseCimProcs(''), []);
  // a raw control character from the console codepage (0x1A) and the final CRLF do not break the parse
  assert.deepEqual(parseCimProcs('[{"ProcessId":13,"ParentProcessId":1,"CommandLine":"a \u001a b"}]\r\n'), [{ pid: 13, ppid: 1, cmd: 'a   b' }]);
  assert.deepEqual(parsePs('    1     0 /sbin/init splash\n  200   1 node /x/server.js --port 5212\n\n'), [{ pid: 1, ppid: 0, cmd: '/sbin/init splash' }, { pid: 200, ppid: 1, cmd: 'node /x/server.js --port 5212' }]);
  // Get-NetTCPConnection -State Listen | Select-Object LocalPort,OwningProcess | ConvertTo-Json -Compress: IPv4 and IPv6 (::1) alike, no localized text
  assert.deepEqual(parseNetTcpListen('[{"LocalPort":5212,"OwningProcess":4242},{"LocalPort":5213,"OwningProcess":4243}]\r\n'), [{ pid: 4242, port: 5212 }, { pid: 4243, port: 5213 }]);
  assert.deepEqual(parseNetTcpListen('{"LocalPort":5215,"OwningProcess":4245}'), [{ pid: 4245, port: 5215 }]);
  assert.deepEqual(parseNetTcpListen(''), []);
  assert.throws(() => parseNetTcpListen('Proto  Local Address  Foreign Address  State  PID'));
  assert.throws(() => parseNetTcpListen('[{"Port":5212,"Pid":4242}]'), /LocalPort/);
  const lsof = [
    'COMMAND   PID USER   FD   TYPE  DEVICE SIZE/OFF NODE NAME',
    'node     4242   me   23u  IPv4 0x1234      0t0  TCP *:5214 (LISTEN)',
    'node     4243   me   24u  IPv6 0x1235      0t0  TCP [::1]:5215 (LISTEN)',
    'node     4244   me   25u  IPv4 0x1236      0t0  TCP 127.0.0.1:8080->127.0.0.1:5000 (ESTABLISHED)',
  ].join('\n');
  assert.deepEqual(parseLsofListen(lsof), [{ pid: 4242, port: 5214 }, { pid: 4243, port: 5215 }]);
});

const procsOf = (cmds) => cmds.map((cmd, i) => ({ pid: 100 + i, ppid: 1, cmd }));

test('E32 procs: selectProcs matches the worktree path followed by a boundary', async () => {
  const { selectProcs } = await import('./verify-run.mjs');
  const pick = (cmds, wt, platform) => selectProcs(procsOf(cmds), [], { wt, ports: [5210, 5219], self: 9999, platform }).map((m) => m.cmd);
  const ok = ['node d:\\x\\e3\\server.js', 'node "D:/x/E3"', 'node D:/x/E3/server.js', 'node D:\\x\\E3', "node 'D:/x/E3' --flag", 'node D:/x/E3 --flag'];
  assert.deepEqual(pick(ok, 'D:/x/E3', 'win32'), ok);
  assert.equal(pick(['node D:/projects/claude-play-wt/E3/server.js', 'node "D:/projects/claude-play-wt/E3"'], 'D:/projects/claude-play-wt/E3', 'win32').length, 2);
  assert.deepEqual(pick(['node D:/projects/claude-play-wt/E32/server.js', 'node D:/x/E32/server.js', 'node D:/x/E3x'], 'D:/x/E3', 'win32'), []);
  assert.deepEqual(pick(['node D:/projects/claude-play-wt/E32/server.js'], 'D:/projects/claude-play-wt/E3', 'win32'), []);
  // linux: case counts
  assert.deepEqual(pick(['node /x/e3/s.js'], '/x/E3', 'linux'), []);
  assert.deepEqual(pick(['node /x/E3/s.js'], '/x/E3', 'linux'), ['node /x/E3/s.js']);
  // a trailing slash on wt is normalized
  assert.equal(pick(['node D:/x/E3/server.js', 'node D:/x/E3'], 'D:/x/E3/', 'win32').length, 2);
  assert.equal(pick(['node D:/x/E3/server.js'], 'D:\\x\\E3\\', 'win32').length, 1);
  const m = selectProcs(procsOf(['node D:/x/E3/' + 'a'.repeat(400)]), [], { wt: 'D:/x/E3', ports: [5210, 5219], self: 9999, platform: 'win32' });
  assert.equal(m[0].why, 'path');
  assert.equal(m[0].cmd.length, 200);
});

test('E32 procs: selectProcs matches listeners inside the port range only', async () => {
  const { selectProcs } = await import('./verify-run.mjs');
  // every listener descends from a process whose command line carries the worktree
  const procs = [{ pid: 50, ppid: 1, cmd: 'npm --prefix D:/x/E3 run dev' }, ...[10, 11, 12, 13, 14].map((pid) => ({ pid, ppid: 50, cmd: 'vite' }))];
  const listens = [{ pid: 10, port: 5209 }, { pid: 11, port: 5210 }, { pid: 12, port: 5215 }, { pid: 13, port: 5219 }, { pid: 14, port: 5220 }];
  const m = selectProcs(procs, listens, { wt: 'D:/x/E3', ports: [5210, 5219], self: 9999, platform: 'win32' });
  assert.deepEqual(m.map((x) => [x.pid, x.why]), [[50, 'path'], [11, 'port 5210'], [12, 'port 5215'], [13, 'port 5219']]);
});

test('E33 procs: a port match needs the worktree on the listener or an ancestor; otherwise it is only reported', async () => {
  const { selectProcs } = await import('./verify-run.mjs');
  const wt = 'D:/x/E3';
  const procs = [
    { pid: 1, ppid: 0, cmd: 'wininit' },
    { pid: 20, ppid: 1, cmd: 'bash D:/x/E3' }, // ancestor of self: never picked, never evidence
    { pid: 30, ppid: 20, cmd: 'node verify-run.mjs procs' },
    { pid: 40, ppid: 20, cmd: 'node other-server.js' },
    { pid: 60, ppid: 1, cmd: '"C:\\Program Files\\Docker\\com.docker.backend.exe" --secret=abc' },
    { pid: 61, ppid: 1, cmd: 'wslrelay.exe --mode 2' },
    { pid: 70, ppid: 1, cmd: 'node D:/x/E3x/server.js' }, // no boundary: not the worktree
    { pid: 71, ppid: 70, cmd: 'vite' },
    { pid: 80, ppid: 1, cmd: 'node D:/x/E3/dev.js' },
    { pid: 81, ppid: 80, cmd: 'esbuild --service' },
    { pid: 82, ppid: 81, cmd: 'vite --port 5212 --secret=xyz' },
    { pid: 90, ppid: 555, cmd: 'orphan' }, // its parent is gone
  ];
  const listens = [{ pid: 40, port: 5211 }, { pid: 60, port: 5213 }, { pid: 60, port: 5214 }, { pid: 61, port: 5215 }, { pid: 71, port: 5216 }, { pid: 82, port: 5212 }, { pid: 90, port: 5217 }];
  const unchecked = [];
  const m = selectProcs(procs, listens, { wt, ports: [5210, 5219], self: 30, platform: 'win32', unchecked });
  assert.deepEqual(m, [{ pid: 80, why: 'path', cmd: 'node D:/x/E3/dev.js' }, { pid: 82, why: 'port 5212' }]);
  assert.ok(!('cmd' in m[1]), 'a port match never returns a command line');
  assert.deepEqual(unchecked, [40, 60, 61, 71, 90].map((pid) => {
    const port = listens.find((l) => l.pid === pid).port;
    return `pid ${pid} listens on port ${port} in the range, but neither it nor an ancestor carries the worktree path: not ended`;
  }));
  assert.ok(!unchecked.join('|').includes('secret'));
  // without an unchecked array the call still works
  assert.deepEqual(selectProcs(procs, listens, { wt, ports: [5210, 5219], self: 30, platform: 'win32' }).map((x) => x.pid), [80, 82]);
});

test('E33 procs: win32 lists listeners with Get-NetTCPConnection; an unreadable listing goes to unchecked', async () => {
  const { runProcs } = await import('./verify-run.mjs');
  const seen = [];
  const procsJson = JSON.stringify([{ ProcessId: 80, ParentProcessId: 1, CommandLine: 'node D:/x/E3/dev.js' }, { ProcessId: 82, ParentProcessId: 80, CommandLine: 'vite' }]);
  const mk = (listOut) => (cmd, args) => {
    seen.push([cmd, ...args].join(' '));
    return /Get-CimInstance/.test(args.join(' ')) ? { status: 0, stdout: procsJson } : listOut;
  };
  const ok = runProcs({ nonce: NONCE, wt: 'D:/x/E3', ports: [5210, 5219] }, { platform: 'win32', run: mk({ status: 0, stdout: '[{"LocalPort":5212,"OwningProcess":82}]' }), kill: () => {} });
  // "none found" is caught and printed as [] (exit 0); any other error (cmdlet missing, CIM failure) is thrown: exit != 0
  const LISTEN_PS = "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; try { $r = @(Get-NetTCPConnection -State Listen -ErrorAction Stop) } catch { if ($_.FullyQualifiedErrorId -notlike 'CmdletizationQuery_NotFound*') { throw }; $r = @() }; ConvertTo-Json -Compress -InputObject @($r | Select-Object LocalPort,OwningProcess)";
  assert.ok(seen.includes(`powershell.exe -NoProfile -Command ${LISTEN_PS}`), seen.join('\n'));
  assert.ok(!seen.some((c) => /netstat/.test(c)));
  assert.deepEqual(ok.matched.map((m) => [m.pid, m.why]), [[80, 'path'], [82, 'port 5212']]);
  assert.deepEqual(ok.unchecked, []);
  // no listener at all: the script prints [] and exits 0
  const none = runProcs({ nonce: NONCE, wt: 'D:/x/E3', ports: [5210, 5219] }, { platform: 'win32', run: mk({ status: 0, stdout: '[]\r\n' }), kill: () => {} });
  assert.deepEqual(none.unchecked, []);
  // exit 1 with empty stdout is a real error (cmdlet missing, CIM failure), never "no listener"
  const failedList = runProcs({ nonce: NONCE, wt: 'D:/x/E3', ports: [5210, 5219] }, { platform: 'win32', run: mk({ status: 1, stdout: '' }), kill: () => {} });
  assert.deepEqual(failedList.unchecked, ['Get-NetTCPConnection: exit 1']);
  // localized or otherwise unreadable text is never read as "no listener"
  const bad = runProcs({ nonce: NONCE, wt: 'D:/x/E3', ports: [5210, 5219] }, { platform: 'win32', run: mk({ status: 0, stdout: '  TCP    [::1]:5212    [::]:0    ESCUTANDO    82' }), kill: () => {} });
  assert.equal(bad.unchecked.length, 1);
  assert.match(bad.unchecked[0], /^Get-NetTCPConnection: output not readable/);
  assert.deepEqual(bad.matched.map((m) => m.pid), [80]);
});

// ---- E62: wait for a process of the test to go, and end it only while it is still the same process ----

const powershell = (run, script) => run('powershell.exe', ['-NoProfile', '-Command', script], { encoding: 'utf8', timeout: 30000 });

// Creation date in ms of the process that holds the pid now; null when it cannot be told (query failed, pid absent, unreadable date).
function createdOf(pid, { run = spawnSync } = {}) {
  if (!Number.isInteger(pid)) return null;
  try {
    const r = powershell(run, `Get-CimInstance Win32_Process -Filter 'ProcessId=${pid}' | Select-Object ProcessId,CreationDate | ConvertTo-Json -Compress`);
    return parseCimProcs(r.stdout).find((q) => q.pid === pid)?.created ?? null;
  } catch {
    return null;
  }
}

// Compares and ends inside one PowerShell process; true only when it ended the process. The date is cut to ms, as in createdOf.
function killIfSame(pid, created) {
  if (!Number.isInteger(pid) || !Number.isFinite(created)) return false;
  const r = powershell(spawnSync, `$p = Get-CimInstance Win32_Process -Filter 'ProcessId=${pid}'; if ($p -and [DateTimeOffset]::new($p.CreationDate).ToUnixTimeMilliseconds() -eq ${created}) { try { Stop-Process -Id ${pid} -Force -ErrorAction Stop; 'killed' } catch { 'kept' } } else { 'kept' }`);
  return r.status === 0 && String(r.stdout).trim() === 'killed';
}

// Without a recorded date nothing is ended: the pid may belong to someone else by now.
const endIfSame = (pid, created, { kill = killIfSame } = {}) => (Number.isFinite(created) ? kill(pid, created) : false);

// true once the process is gone (ESRCH, or the pid shows another creation date); false at the deadline, which is clock time.
async function waitGone(pid, created, {
  alive = (p) => process.kill(p, 0),
  createdOf: dateOf = createdOf,
  sleep = (ms) => new Promise((res) => setTimeout(res, ms)),
  now = Date.now,
  timeoutMs = 10000,
  stepMs = 100,
} = {}) {
  const deadline = now() + timeoutMs;
  for (;;) {
    try {
      alive(pid);
    } catch (e) {
      if (e?.code === 'ESRCH') return true;
    }
    // reached when alive found the process, or could not tell
    const current = dateOf(pid);
    if (Number.isFinite(created) && Number.isFinite(current) && current !== created) return true;
    if (now() >= deadline) return false;
    await sleep(stepMs);
  }
}

test('E62 procs: waitGone waits until the process goes, endIfSame never ends without a creation date, createdOf never throws', async () => {
  const PID = 4321;
  const CREATED = 1700000000000;
  const failWith = (code) => { throw Object.assign(new Error(code), { code }); };
  // fake clock: only sleep (and a slow query, where one is set) moves it, so nothing really waits
  const fake = ({ alive = () => true, createdOf: answer = () => CREATED, queryMs = 0, ...opts } = {}) => {
    const seen = { t: 0, alive: 0, created: 0, sleeps: [] };
    return {
      seen,
      deps: {
        alive: (pid) => { assert.equal(pid, PID); seen.alive += 1; return alive(seen.alive); },
        createdOf: (pid) => { assert.equal(pid, PID); seen.created += 1; seen.t += queryMs; return answer(); },
        sleep: async (ms) => { seen.sleeps.push(ms); seen.t += ms; assert.ok(seen.sleeps.length <= 1000, 'waitGone does not stop at its deadline'); },
        now: () => seen.t,
        ...opts,
      },
    };
  };

  // slow to go: present in the first three queries
  const slow = fake({ alive: (n) => (n <= 3 ? true : failWith('ESRCH')) });
  assert.equal(await waitGone(PID, CREATED, slow.deps), true);
  assert.ok(slow.seen.alive >= 4, `alive was asked ${slow.seen.alive} times`);

  // the creation date is only read while alive says the process is there
  const gone = fake({ alive: () => failWith('ESRCH') });
  assert.equal(await waitGone(PID, CREATED, gone.deps), true);
  assert.equal(gone.seen.created, 0);

  // only ESRCH means gone; the defaults are a 10000 ms deadline and a 100 ms step
  const denied = fake({ alive: () => failWith('EPERM') });
  assert.equal(await waitGone(PID, CREATED, denied.deps), false);
  assert.equal(denied.seen.t, 10000);
  assert.ok(denied.seen.sleeps.every((ms) => ms === 100), String(denied.seen.sleeps));
  assert.ok(denied.seen.created > 0);

  // the pid now belongs to another process
  const reused = fake({ createdOf: () => CREATED + 1, timeoutMs: 1000, stepMs: 100 });
  assert.equal(await waitGone(PID, CREATED, reused.deps), true);
  assert.ok(reused.seen.t < 1000, String(reused.seen.t));

  // an unknown date, read now or recorded before, is neither "reused" nor "gone"
  for (const [recorded, current] of [[CREATED, null], [null, CREATED]]) {
    const unknown = fake({ createdOf: () => current, timeoutMs: 1000, stepMs: 100 });
    assert.equal(await waitGone(PID, recorded, unknown.deps), false, `recorded ${recorded}, current ${current}`);
    assert.equal(unknown.seen.t, 1000);
  }

  // the deadline is clock time, not a number of turns: slow queries leave room for fewer of them
  const costly = fake({ queryMs: 470, timeoutMs: 1000, stepMs: 100 });
  assert.equal(await waitGone(PID, CREATED, costly.deps), false);
  assert.equal(costly.seen.alive, 2);

  for (const answer of [true, false]) {
    const calls = [];
    assert.equal(endIfSame(PID, CREATED, { kill: (...args) => { calls.push(args); return answer; } }), answer);
    assert.deepEqual(calls, [[PID, CREATED]]);
  }
  for (const recorded of [null, undefined, NaN]) {
    const calls = [];
    assert.equal(endIfSame(PID, recorded, { kill: (...args) => { calls.push(args); return true; } }), false, String(recorded));
    assert.deepEqual(calls, []);
  }

  const answering = (stdout) => ({ run: () => ({ status: 0, stdout }) });
  assert.equal(createdOf(PID, answering('Get-CimInstance : Access is denied.')), null);
  assert.equal(createdOf(PID, answering('')), null);
  assert.equal(createdOf(PID, { run: () => { throw new Error('spawn failed'); } }), null);
  assert.equal(createdOf(PID, answering(`{"ProcessId":${PID + 1},"CreationDate":"\\/Date(${CREATED})\\/"}`)), null);
  assert.equal(createdOf(PID, answering(`{"ProcessId":${PID},"CreationDate":null}`)), null);
  assert.equal(createdOf(PID, answering(`{"ProcessId":${PID},"CreationDate":"\\/Date(${CREATED})\\/"}\r\n`)), CREATED);
});

test('E62 procs: on Windows a process is ended only while its creation date is still the recorded one', { skip: process.platform !== 'win32' }, async () => {
  const child = spawn(process.execPath, ['-e', 'setInterval(()=>{},1000)'], { stdio: 'ignore' });
  try {
    const created = createdOf(child.pid);
    assert.ok(Number.isFinite(created), `no creation date for pid ${child.pid}: ${created}`);
    // another date (1 ms off the real one) stands for a reused pid
    assert.equal(killIfSame(child.pid, created + 1), false);
    assert.doesNotThrow(() => process.kill(child.pid, 0));
    assert.equal(killIfSame(child.pid, created), true);
    assert.equal(await waitGone(child.pid, created), true);
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.kill();
  }
});

test('E33 procs: on Windows a live listener reached only through its ancestor is ended by its own port kill, with its subtree', { skip: process.platform !== 'win32' }, async () => {
  const { runProcs } = await import('./verify-run.mjs');
  const dir = mkdtempSync(join(tmpdir(), 'vr-procs6p-'));
  // parent (worktree path) -> child listening on ::1 (no path) -> detached grandchild (no path)
  const gcSrc = 'setInterval(()=>{},1000)';
  const childSrc = `const g=require('child_process').spawn(process.execPath,['-e',${JSON.stringify(gcSrc)}],{stdio:'ignore',detached:true});const s=require('net').createServer();s.listen(0,'::1',()=>{process.stdout.write(g.pid+' '+s.address().port)});`;
  const parentSrc = `const c=require('child_process').spawn(process.execPath,['-e',${JSON.stringify(childSrc)}],{stdio:['ignore','pipe','ignore']});c.stdout.on('data',d=>process.stdout.write(c.pid+' '+d+'\\n'));setInterval(()=>{},1000);`;
  const parent = spawn(process.execPath, ['-e', parentSrc, dir], { stdio: ['ignore', 'pipe', 'ignore'] });
  let childPid = 0;
  let grandPid = 0;
  let childCreated = null;
  let grandCreated = null;
  try {
    const line = await within(new Promise((res) => { let s = ''; parent.stdout.on('data', (d) => { s += d; if (s.includes('\n')) res(s.trim()); }); }), 10000, 'no port within 10 s');
    const [cp, gp, port] = line.split(' ').map(Number);
    childPid = cp;
    grandPid = gp;
    // both dates are read before either is asserted, so one that cannot be read does not leave the other process behind
    childCreated = createdOf(childPid);
    grandCreated = createdOf(grandPid);
    assert.ok(Number.isFinite(childCreated), `no creation date for the listener, pid ${childPid}: without it the process is not ended and may stay orphaned`);
    assert.ok(Number.isFinite(grandCreated), `no creation date for the detached grandchild, pid ${grandPid}: without it the process is not ended and may stay orphaned`);
    // the real listings and the real taskkill, recorded on the way
    const kills = [];
    const run = (cmd, args, opts) => { const r = spawnSync(cmd, args, opts); if (cmd === 'taskkill') kills.push({ args, status: r.status }); return r; };
    const o = runProcs({ nonce: NONCE, wt: dir, ports: [port, port] }, { platform: 'win32', run });
    assert.deepEqual(o.unchecked, [], JSON.stringify(o));
    assert.ok(o.matched.some((m) => m.pid === childPid && m.why === `port ${port}` && !('cmd' in m)), JSON.stringify(o));
    // the listener's own kill ran first, while it was alive (exit 0, not 128 "not found"), with /T: it has a path ancestor in matched,
    // so its subtree is inside that ancestor's tree anyway, and ending it alone would orphan the grandchild
    assert.deepEqual(kills[0], { args: ['/PID', String(childPid), '/T', '/F'], status: 0 }, JSON.stringify(kills));
    assert.deepEqual(kills.find((k) => k.args[1] === String(parent.pid)), { args: ['/PID', String(parent.pid), '/T', '/F'], status: 0 }, JSON.stringify(kills));
    assert.ok(o.ended.includes(childPid) && o.ended.includes(parent.pid), JSON.stringify(o));
    assert.deepEqual(o.failed, []);
    assert.ok(await waitGone(childPid, childCreated), 'the listener is no longer running');
    assert.ok(await waitGone(grandPid, grandCreated), 'the detached grandchild of the listener is no longer running');
  } finally {
    // grandchild, child, parent, so that none is left without someone to end it; each only while it is still the same process
    endIfSame(grandPid, grandCreated);
    endIfSame(childPid, childCreated);
    if (parent.exitCode === null && parent.signalCode === null) parent.kill();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('E33 procs: on Windows a listener on ::1 is found through its ancestor and ended', { skip: process.platform !== 'win32' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'vr-procs6-'));
  const childSrc = "const s=require('net').createServer();s.listen(0,'::1',()=>{process.stdout.write(String(s.address().port))});";
  const parentSrc = `const c=require('child_process').spawn(process.execPath,['-e',${JSON.stringify(childSrc)}],{stdio:['ignore','pipe','ignore']});c.stdout.on('data',d=>process.stdout.write(c.pid+' '+d+'\\n'));setInterval(()=>{},1000);`;
  const parent = spawn(process.execPath, ['-e', parentSrc, dir], { stdio: ['ignore', 'pipe', 'ignore'] });
  let childPid = 0;
  let childCreated = null;
  try {
    const line = await within(new Promise((res) => { let s = ''; parent.stdout.on('data', (d) => { s += d; if (s.includes('\n')) res(s.trim()); }); }), 10000, 'no port within 10 s');
    const [cp, port] = line.split(' ').map(Number);
    childPid = cp;
    childCreated = createdOf(childPid);
    assert.ok(Number.isFinite(childCreated), `no creation date for the listener, pid ${childPid}: without it the process is not ended and may stay orphaned`);
    const o = await new Promise((res) => { const c = spawn(process.execPath, [SCRIPT, 'procs', enc(sign({ nonce: NONCE, wt: dir, ports: [port, port] }))], { stdio: ['ignore', 'pipe', 'pipe'] }); let s = ''; c.stdout.on('data', (d) => { s += d; }); c.on('close', (code) => res({ code, s })); });
    const json = JSON.parse(o.s);
    assert.equal(o.code, 0, o.s);
    assert.deepEqual(json.unchecked, [], o.s);
    assert.ok(json.matched.some((m) => m.pid === parent.pid && m.why === 'path'), o.s);
    assert.ok(json.matched.some((m) => m.pid === childPid && m.why === `port ${port}` && !('cmd' in m)), o.s);
    assert.ok(json.ended.includes(parent.pid) && json.ended.includes(childPid), o.s);
    assert.deepEqual(json.failed, [], o.s);
  } finally {
    endIfSame(childPid, childCreated);
    if (parent.exitCode === null && parent.signalCode === null) parent.kill();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('E33 procs: a pid already gone (ended with its parent tree) counts as ended, not as a failure', async () => {
  const { runProcs } = await import('./verify-run.mjs');
  const procsJson = JSON.stringify([{ ProcessId: 80, ParentProcessId: 1, CommandLine: 'node D:/x/E3/a.js' }, { ProcessId: 81, ParentProcessId: 80, CommandLine: 'node D:/x/E3/b.js' }, { ProcessId: 82, ParentProcessId: 1, CommandLine: 'node D:/x/E3/c.js' }]);
  const listing = (cmd, args) => (/Get-NetTCPConnection/.test(args.join(' ')) ? { status: 0, stdout: '' } : { status: 0, stdout: procsJson });
  // taskkill exit 128 is "process not found" whatever the language of the message
  const answers = { 80: { status: 0, stdout: 'SUCCESS' }, 81: { status: 128, stdout: '', stderr: 'ERRO: o processo "81" não foi encontrado.' }, 82: { status: 1, stdout: '', stderr: 'ERROR: Access is denied.' } };
  const run = (cmd, args) => (cmd === 'taskkill' ? answers[args[1]] : listing(cmd, args));
  const w = runProcs({ nonce: NONCE, wt: 'D:/x/E3', ports: [5210, 5219] }, { platform: 'win32', run });
  assert.deepEqual(w.ended, [80, 81]);
  assert.deepEqual(w.failed, [{ pid: 82, error: 'ERROR: Access is denied.' }]);
  // posix: ESRCH from process.kill is the same case
  const lin = (cmd) => (cmd === 'lsof' ? { status: 0, stdout: '' } : { status: 0, stdout: '  900 1 node /x/E3/a\n  901 900 node /x/E3/b\n' });
  const kill = (pid) => { if (pid === 901) { const e = new Error('kill ESRCH'); e.code = 'ESRCH'; throw e; } };
  const l = runProcs({ nonce: NONCE, wt: '/x/E3', ports: [5210, 5219] }, { platform: 'linux', run: lin, kill });
  assert.deepEqual(l.ended, [900, 901]);
  assert.deepEqual(l.failed, []);
});

test('E33 procs: taskkill ends the port match first, with /T under its path ancestor, then the path tree', async () => {
  const { runProcs } = await import('./verify-run.mjs');
  const kills = [];
  const run = (cmd, args) => {
    if (cmd === 'taskkill') { kills.push(args); return { status: 0, stdout: 'SUCCESS', stderr: '' }; }
    const script = args.join(' ');
    if (/Get-CimInstance/.test(script)) return { status: 0, stdout: JSON.stringify([{ ProcessId: 80, ParentProcessId: 1, CommandLine: 'node D:/x/E3/dev.js' }, { ProcessId: 82, ParentProcessId: 80, CommandLine: 'vite' }, { ProcessId: 60, ParentProcessId: 1, CommandLine: 'docker' }]) };
    return { status: 0, stdout: JSON.stringify([{ LocalPort: 5212, OwningProcess: 82 }, { LocalPort: 5213, OwningProcess: 60 }]) };
  };
  const o = runProcs({ nonce: NONCE, wt: 'D:/x/E3', ports: [5210, 5219] }, { platform: 'win32', run });
  // the port match goes first, with its subtree (its path ancestor 80 is matched, so /T reaches nothing 80's tree would not);
  // then the path match with its tree
  assert.deepEqual(kills, [['/PID', '82', '/T', '/F'], ['/PID', '80', '/T', '/F']]);
  assert.deepEqual(o.ended, [82, 80]);
  assert.deepEqual(o.matched, [{ pid: 80, why: 'path', cmd: 'node D:/x/E3/dev.js' }, { pid: 82, why: 'port 5212' }]);
  assert.deepEqual(o.unchecked, ['pid 60 listens on port 5213 in the range, but neither it nor an ancestor carries the worktree path: not ended']);
});

test('E32 procs: selectProcs never picks itself or its ancestors', async () => {
  const { selectProcs } = await import('./verify-run.mjs');
  const wt = 'D:/x/E3';
  const procs = [
    { pid: 1, ppid: 0, cmd: 'init D:/x/E3/root' },
    { pid: 20, ppid: 1, cmd: 'bash D:/x/E3' },
    { pid: 30, ppid: 20, cmd: 'node D:/x/E3/verify-run.mjs procs' },
    { pid: 31, ppid: 20, cmd: 'node D:/x/E3/sibling.js' },
  ];
  const listens = [{ pid: 20, port: 5212 }, { pid: 30, port: 5213 }, { pid: 1, port: 5214 }];
  const m = selectProcs(procs, listens, { wt, ports: [5210, 5219], self: 30, platform: 'win32' });
  assert.deepEqual(m.map((x) => x.pid), [31]);
  // a ppid cycle does not hang
  const cyc = [{ pid: 5, ppid: 6, cmd: 'x' }, { pid: 6, ppid: 5, cmd: 'D:/x/E3' }, { pid: 7, ppid: 1, cmd: 'D:/x/E3' }];
  assert.deepEqual(selectProcs(cyc, [], { wt, ports: [5210, 5219], self: 5, platform: 'win32' }).map((x) => x.pid), [7]);
});

test('E32 procs: refuses a payload without wt or with invalid ports', () => {
  for (const extra of [{ ports: [5210, 5219] }, { wt: '', ports: [5210, 5219] }, { wt: 'D:/x/E3' }, { wt: 'D:/x/E3', ports: [5210] }, { wt: 'D:/x/E3', ports: [5210, 'x'] }, { wt: 'D:/x/E3', ports: [5210.5, 5219] }]) {
    const o = run('procs', sign({ nonce: NONCE, ...extra }));
    assert.equal(o.exit, 2, o.stdout);
    assert.match(o.json.error, /the procs payload is missing a required field/);
    assert.equal(o.json.ended, undefined);
  }
  const usage = run('nope', sign({ nonce: NONCE }));
  assert.match(usage.json.error, /group\|read\|check\|procs/);
});

test('E32 procs: a missing listing goes to unchecked and the command still succeeds', async () => {
  const { runProcs } = await import('./verify-run.mjs');
  const killed = [];
  const kill = (pid) => { killed.push(pid); };
  const p = { nonce: NONCE, wt: '/x/E3', ports: [5210, 5219] };
  const lin = (cmd) => (cmd === 'lsof' ? { error: { code: 'ENOENT' } } : { status: 0, stdout: '  900 1 node /x/E3/s.js\n  901 1 node /elsewhere\n' });
  const a = runProcs(p, { platform: 'linux', run: lin, kill });
  assert.equal(a.mode, 'procs');
  assert.equal(a.unchecked.length, 1);
  assert.match(a.unchecked[0], /lsof/);
  assert.deepEqual(a.matched.map((m) => [m.pid, m.why]), [[900, 'path']]);
  assert.deepEqual(a.ended, [900]);
  assert.deepEqual(a.failed, []);
  assert.deepEqual(killed, [900]);
  const win = (cmd, args) => (/Get-CimInstance/.test(args.join(' ')) ? { status: 0, stdout: '[{"ProcessId":910,"ParentProcessId":1,"CommandLine":"node D:\\\\x\\\\E3\\\\s.js"}]' } : { error: { code: 'ENOENT' } });
  const b = runProcs({ nonce: NONCE, wt: 'D:/x/E3', ports: [5210, 5219] }, { platform: 'win32', run: win, kill });
  assert.equal(b.unchecked.length, 1);
  assert.match(b.unchecked[0], /Get-NetTCPConnection/);
  assert.deepEqual(b.ended, [910]);
  const none = runProcs(p, { platform: 'win32', run: () => ({ error: { code: 'ENOENT' } }), kill });
  assert.equal(none.unchecked.length, 2);
  assert.match(none.unchecked.join('|'), /powershell/);
  assert.match(none.unchecked.join('|'), /Get-NetTCPConnection/);
  assert.deepEqual(none.matched, []);
  // a kill that throws goes to failed, the others still end
  const bad = runProcs(p, { platform: 'linux', run: (cmd) => (cmd === 'lsof' ? { status: 0, stdout: '' } : { status: 0, stdout: '  900 1 node /x/E3/a\n  901 1 node /x/E3/b\n' }), kill: (pid) => { if (pid === 900) throw new Error('EPERM'); } });
  assert.deepEqual(bad.ended, [901]);
  assert.deepEqual(bad.failed, [{ pid: 900, error: 'EPERM' }]);
});

test('E32 procs: end to end ends a child whose command line carries the worktree', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'vr-procs-'));
  const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)', dir], { stdio: 'ignore' });
  const exited = new Promise((res) => child.once('exit', res));
  try {
    const { createServer } = await import('node:net');
    const port = await new Promise((res, rej) => { const s = createServer(); s.once('error', rej); s.listen(0, '127.0.0.1', () => { const { port: q } = s.address(); s.close(() => res(q)); }); });
    await new Promise((res) => setTimeout(res, 500)); // let the child's command line settle
    const o = await new Promise((res) => { const c = spawn(process.execPath, [SCRIPT, 'procs', enc(sign({ nonce: NONCE, wt: dir, ports: [port, port] }))], { stdio: ['ignore', 'pipe', 'pipe'] }); let s = ''; c.stdout.on('data', (d) => { s += d; }); c.on('close', (code) => res({ code, s })); });
    const json = JSON.parse(o.s);
    assert.equal(o.code, 0, o.s);
    assert.equal(json.mode, 'procs');
    assert.equal(json.nonce, NONCE);
    assert.ok(json.ended.includes(child.pid), o.s);
    assert.ok(json.matched.some((m) => m.pid === child.pid && m.why === 'path'), o.s);
    assert.deepEqual(json.failed, []);
    assert.ok(outDigest(json));
    await within(exited, 10000, 'the child did not exit within 10 s');
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.kill();
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- E38 (B11): CreationDate cutoff for reused PPIDs ----

test('E38 AC1 (B11): parseCreationDate and parseCimProcs handle /Date(ms)/, ISO-8601 and absent CreationDate', async () => {
  const { parseCreationDate, parseCimProcs } = await import('./verify-run.mjs');
  assert.equal(parseCreationDate('/Date(1732190000000)/'), 1732190000000);
  assert.equal(parseCreationDate('/Date(1732190000123-0300)/'), 1732190000123);
  assert.equal(parseCreationDate('2026-11-21T14:00:00.000Z'), Date.parse('2026-11-21T14:00:00.000Z'));
  assert.equal(parseCreationDate(1732190000000), 1732190000000);
  assert.equal(parseCreationDate(null), null);
  assert.equal(parseCreationDate(''), null);
  assert.equal(parseCreationDate('not-a-date'), null);
  assert.deepEqual(
    parseCimProcs(JSON.stringify([
      { ProcessId: 10, ParentProcessId: 1, CreationDate: '/Date(1732190000000)/', CommandLine: 'node a.js' },
      { ProcessId: 11, ParentProcessId: 10, CreationDate: '2026-11-21T14:00:00.000Z', CommandLine: 'node b.js' },
      { ProcessId: 12, ParentProcessId: 1, CreationDate: null, CommandLine: 'node c.js' },
    ])),
    [
      { pid: 10, ppid: 1, cmd: 'node a.js', created: 1732190000000 },
      { pid: 11, ppid: 10, cmd: 'node b.js', created: Date.parse('2026-11-21T14:00:00.000Z') },
      { pid: 12, ppid: 1, cmd: 'node c.js' },
    ],
  );
});

test('E38 AC1 (B11): selectProcs and runProcs cut ancestry when a parent pid was created after the child', async () => {
  const { selectProcs, runProcs } = await import('./verify-run.mjs');
  const wt = 'D:/x/E3';
  const procs = [
    { pid: 1, ppid: 0, created: 100, cmd: 'wininit' },
    // pid 80 in the worktree started AFTER orphan pid 90, reusing pid 80
    { pid: 80, ppid: 1, created: 2000, cmd: 'node D:/x/E3/dev.js' },
    { pid: 90, ppid: 80, created: 1000, cmd: 'unrelated-orphan' },
    // pid 91 started AFTER pid 80: legitimate descendant
    { pid: 91, ppid: 80, created: 2500, cmd: 'vite' },
    // self pid 30 has ppid 95, which was reused later by a worktree process -> skip must NOT include 95
    { pid: 30, ppid: 95, created: 1000, cmd: 'node verify-run.mjs procs' },
    { pid: 95, ppid: 1, created: 3000, cmd: 'node D:/x/E3/sibling.js' },
  ];
  const listens = [{ pid: 90, port: 5212 }, { pid: 91, port: 5213 }];
  const unchecked = [];
  const m = selectProcs(procs, listens, { wt, ports: [5210, 5219], self: 30, platform: 'win32', unchecked });
  assert.deepEqual(m, [
    { pid: 80, why: 'path', cmd: 'node D:/x/E3/dev.js' },
    { pid: 95, why: 'path', cmd: 'node D:/x/E3/sibling.js' },
    { pid: 91, why: 'port 5213' },
  ]);
  assert.deepEqual(unchecked, ['pid 90 listens on port 5212 in the range, but neither it nor an ancestor carries the worktree path: not ended']);

  const seen = [];
  const kills = [];
  const cimJson = JSON.stringify([
    { ProcessId: 80, ParentProcessId: 1, CreationDate: '/Date(2000)/', CommandLine: 'node D:/x/E3/dev.js' },
    { ProcessId: 90, ParentProcessId: 80, CreationDate: '/Date(1000)/', CommandLine: 'unrelated-orphan' },
    { ProcessId: 91, ParentProcessId: 80, CreationDate: '/Date(2500)/', CommandLine: 'vite' },
  ]);
  const run = (cmd, args) => {
    if (cmd === 'taskkill') { kills.push(args); return { status: 0, stdout: 'SUCCESS', stderr: '' }; }
    const scriptArgs = args.join(' ');
    seen.push(scriptArgs);
    if (/Get-CimInstance/.test(scriptArgs)) return { status: 0, stdout: cimJson };
    return { status: 0, stdout: JSON.stringify([{ LocalPort: 5212, OwningProcess: 90 }, { LocalPort: 5213, OwningProcess: 91 }]) };
  };
  const r = runProcs({ nonce: NONCE, wt, ports: [5210, 5219] }, { platform: 'win32', run });
  assert.ok(seen.some((s) => s.includes('ProcessId,ParentProcessId,CreationDate,CommandLine')), seen.join('\n'));
  assert.deepEqual(r.matched.map((x) => [x.pid, x.why]), [[80, 'path'], [91, 'port 5213']]);
  assert.deepEqual(r.unchecked, ['pid 90 listens on port 5212 in the range, but neither it nor an ancestor carries the worktree path: not ended']);
  assert.deepEqual(kills, [['/PID', '91', '/T', '/F'], ['/PID', '80', '/T', '/F']]);
});

// ---- E41 T8: read in slices (field `slice`), each copy under SLICE_BYTES
function fakeCli() {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'vr-fake-')));
  const file = join(dir, 'fake-cli.mjs');
  const src = `
const verb = process.argv[2];
const note = (c) => c.repeat(200) + ' BLQ-1';
const ok = (result) => console.log(JSON.stringify({ tool: 'roadmap', summary: { exitCode: 0 }, result }));
if (verb === 'status') ok({ panel: [{ id: 'E1', segments: ['a', 'b', 'c', 'd'].map((l) => ({ label: l, word: 'w' + l, note: note('\u00e9') })), evidence: 'e'.repeat(200), next: 'n'.repeat(200) }] });
else if (verb === 'brief') ok({ checker: { folder: 'f'.repeat(200), plugin: 'p', stale: false, errors: 0, warnings: 10, errorCodes: [], warningCodes: Array.from({ length: 10 }, (_, i) => 'W' + 'w'.repeat(30) + i) } });
else ok({ decisions: Array.from({ length: 100 }, (_, i) => ({ id: 'DEC-' + String(1e15 + i) })) });
`;
  writeFileSync(file, src);
  return file;
}
const sliceRun = (r, cli, k, nonce = 'rd-1', extra = {}) => run('read', sign({ nonce, cwd: r.dir, cli, folder: r.dir, deliverable: 'E1', ...(k === undefined ? {} : { slice: k }), ...extra }));

test('E41 T8: read with slice returns envelopes up to 3072 bytes that checkSlice accepts and joinSlices rebuilds buildRead', async () => {
  const { checkSlice, joinSlices, SLICE_BYTES } = await import('../../../lib/plan-digest.mjs');
  const { buildRead } = await import('./verify-run.mjs');
  const r = repo();
  const cli = fakeCli();
  const first = sliceRun(r, cli, 0);
  assert.equal(first.exit, 0, first.stdout);
  const n = first.json.slices;
  assert.ok(n >= 2, 'the fake output needs more than one slice: ' + n);
  const envs = [];
  for (let k = 0; k < n; k++) {
    const o = k === 0 ? first : sliceRun(r, cli, k);
    assert.equal(o.exit, 0, o.stdout);
    assert.ok(Buffer.byteLength(o.stdout.replace(/\n$/, '')) <= SLICE_BYTES, String(Buffer.byteLength(o.stdout)));
    assert.deepEqual(checkSlice(o.json, { tool: 'verify-run', command: 'read', nonce: 'rd-1', slice: k }), { ok: true, why: null });
    envs.push(o.json);
  }
  const j = joinSlices(envs);
  assert.equal(j.ok, true, j.why);
  const run1 = (verb, extra = []) => { const x = spawnSync(process.execPath, [cli, verb, r.dir, ...extra, '--json'], { cwd: r.dir, encoding: 'utf8' }); return { exit: x.status, stdout: x.stdout }; };
  const g = (...a) => { const x = spawnSync('git', a, { cwd: r.dir, encoding: 'utf8' }); return { exit: x.status, stdout: x.stdout }; };
  const d = buildRead({ status: run1('status', ['--deliverable', 'E1']), brief: run1('brief'), pending: run1('pending-decisions'), head: g('rev-parse', 'HEAD'), porcelain: g('--no-optional-locks', 'status', '--porcelain') }, 'E1', undefined, '');
  assert.equal(j.text, JSON.stringify(canon(d)));
  const parsed = JSON.parse(j.text);
  for (const key of ['tool', 'mode', 'nonce']) assert.equal(key in parsed, false);
  assert.deepEqual(Object.keys(parsed).sort(), ['brief', 'clean', 'exits', 'head', 'pendingDecisions', 'porcelain', 'status']);
});

test('E41 T8: total.sha256 is the same across slices and across nonces', () => {
  const r = repo();
  const cli = fakeCli();
  const a = sliceRun(r, cli, 0, 'nonce-a');
  const b = sliceRun(r, cli, 1, 'nonce-a');
  const c = sliceRun(r, cli, 0, 'a-very-different-nonce-b');
  assert.equal(a.json.total.sha256, b.json.total.sha256);
  assert.equal(a.json.total.sha256, c.json.total.sha256);
  assert.equal(a.json.total.bytes, c.json.total.bytes);
  assert.equal(c.json.nonce, 'a-very-different-nonce-b');
  assert.equal(c.json.mode, 'read');
});

test('E41 T8: an invalid slice exits 2, an out-of-range slice names the slice count, and no slice keeps today\'s output', () => {
  const r = repo();
  const cli = fakeCli();
  for (const bad of [-1, 1.5, '1', null, true]) assert.equal(sliceRun(r, cli, bad).exit, 2, String(bad));
  const n = sliceRun(r, cli, 0).json.slices;
  const out = sliceRun(r, cli, n);
  assert.equal(out.exit, 2);
  assert.ok(out.json.error.includes(n + ' slices'), out.json.error);
  const plain = sliceRun(r, cli, undefined);
  assert.equal(plain.exit, 0);
  assert.equal(plain.json.mode, 'read');
  assert.equal(plain.json.nonce, 'rd-1');
  assert.equal('slice' in plain.json, false);
  assert.ok(outDigest(plain.json));
  assert.deepEqual(Object.keys(plain.json).slice(0, 4), ['tool', 'mode', 'nonce', 'exits']);
});

// ---- E113: explain, over synthetic transcript trees ----

const SID = '00000000-0000-4000-8000-000000000001';
const SID2 = '00000000-0000-4000-8000-000000000002';
const at = (hms) => `2026-01-15T${hms}.000Z`;
const jsonl = (lines) => lines.map((l) => (typeof l === 'string' ? l : JSON.stringify(l))).join('\r\n') + '\r\n';
const put = (file, text) => { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, text); };

function tree(fn) {
  const tmp = mkdtempSync(join(tmpdir(), 'vx-'));
  try {
    const root = join(tmp, 'cfg', 'projects');
    const cwd = join(tmp, 'work', 'zebraquux-repo');
    const project = resolve(cwd).replace(/[^A-Za-z0-9]/g, '-');
    mkdirSync(root, { recursive: true });
    return fn({ tmp, root, cwd, project, dir: join(root, project) });
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

// CLAUDE_CONFIG_DIR is never inherited: no test may read the transcripts of this machine.
function explain(x, args = ['--root', x.root, '--cwd', x.cwd]) {
  const env = { ...process.env };
  delete env.CLAUDE_CONFIG_DIR;
  env.CLAUDE_CONFIG_DIR = join(x.tmp, 'cfg');
  const r = spawnSync(process.execPath, [SCRIPT, 'explain', ...args], { encoding: 'utf8', env });
  let json = null;
  try { json = JSON.parse(r.stdout); } catch { /* not JSON */ }
  return { exit: r.status, stdout: r.stdout, json };
}
const explained = (x, args) => {
  const r = explain(x, args);
  assert.equal(r.exit, 0, r.stdout);
  assert.equal(r.json.tool, 'verify-run');
  assert.equal(r.json.mode, 'explain');
  assert.ok(outDigest(r.json), r.stdout);
  return r;
};

// Every kind of text the cleaner has to remove, and the exact form that must be left.
const planted = (x, tag) => [tag, x.cwd, basename(x.cwd), x.project, homedir(), '/etc/fab/x', '~/fab/y',
  ['C:', 'fab', 'z'].join(String.fromCharCode(92)), 'D:/fab/w', String.fromCharCode(92, 92) + 'srv' + String.fromCharCode(92) + 'share', 'end'].join(' ');
// The four literals stay apart; the five paths after them share a line and leave as one.
const cleaned = (tag) => [tag, ...Array(5).fill('<redacted>'), 'end'].join(' ');
const NOTHING_PRIVATE = /SECRET|zebraquux|fab\/|srv|share/;

const asks = (hms, id, name, input, usage = { output_tokens: 1 }) => ({ type: 'assistant', timestamp: at(hms), message: { id: `msg_${id}`, model: 'claude-sonnet-4-5', usage, content: [{ type: 'tool_use', id, name, input }] } });
const answer = (hms, id, toolUseResult) => ({ type: 'user', timestamp: at(hms), message: { content: [{ type: 'tool_result', tool_use_id: id, content: '[fab] SECRETOUTPUT' }] }, toolUseResult });
const says = (hms, id) => ({ type: 'assistant', timestamp: at(hms), message: { id, model: 'claude-sonnet-4-5', usage: { output_tokens: 1 }, content: [{ type: 'text', text: '[fab] SECRETSAID' }] } });
const prompted = (hms, x) => ({ type: 'user', timestamp: at(hms), cwd: x.cwd, gitBranch: 'SECRETBRANCH', message: { content: '[fab] SECRETPROMPT' } });
const launch = (hms, id, runId, workflowName) => [asks(hms, id, 'Workflow', { name: 'fab' }), answer(hms, id, { status: 'async_launched', runId, workflowName })];
const ends = (hms, id, status, result) => ({ type: 'user', timestamp: at(hms), message: { content: `<task-notification>\n<tool-use-id>${id}</tool-use-id>\n<status>${status}</status>\n${result === undefined ? '' : `<result>${result}</result>\n`}</task-notification>` } });
const timedOut = (hms, id, description, ms) => [asks(hms, id, 'Bash', { command: '[fab] SECRETCOMMAND', description, timeout: ms }), answer(hms, id, { timedOutAfterMs: ms })];

function agent(dir, id, lines, meta) {
  put(join(dir, `agent-${id}.jsonl`), jsonl(lines));
  if (meta) put(join(dir, `agent-${id}.meta.json`), JSON.stringify(meta));
}
const runDirOf = (x, runId, sid = SID) => join(x.dir, sid, 'subagents', 'workflows', runId);
const started = (agentId, label, phase) => ({ type: 'started', agentId, key: 'k', label, phase });
const finished = (agentId) => ({ type: 'result', agentId, result: { note: '[fab] SECRETRESULT' } });

// A stopped run: a1 (5 min) and a2 (20 min) finished, a3 (10 min) left open; a newer session that only ran Bash.
function stopped(x, { end, workflowName = 'fab-release' } = {}) {
  const result = JSON.stringify({
    status: planted(x, 'status'),
    results: [{ id: 'E1', failKind: planted(x, 'failkind') }, { id: 'E2' }],
    operatorActions: [{ kind: 'gate', deliverable: planted(x, 'deliv'), what: '[fab] SECRETWHAT' }],
    error: `${planted(x, 'err')} ${'y'.repeat(400)}`,
  });
  put(join(x.dir, `${SID}.jsonl`), jsonl([
    prompted('09:00:00', x),
    ...timedOut('09:50:00', 'tuBefore', '[fab] main before', 500),
    asks('09:55:00', 'tuAgent', 'Agent', { prompt: '[fab] SECRETPROMPT' }),
    ...launch('10:00:00', 'tuRun', 'wf_fab01', workflowName),
    '{"type":"user","message":',
    ...timedOut('10:10:00', 'tuMain', '[fab] main slow', 1000),
    ...(end === null ? [] : [end ?? ends('10:30:00', 'tuRun', 'completed', result)]),
  ]));
  const run = runDirOf(x, 'wf_fab01');
  agent(run, 'a1', [prompted('10:01:00', x), says('10:02:00', 'm1'), says('10:06:00', 'm2')], { description: `${'x'.repeat(100)} ${x.cwd} tail`, agentType: 'fab-implementer' });
  agent(run, 'a2', [prompted('10:02:00', x), ...timedOut('10:03:00', 'tuA2', planted(x, 'bash'), 2000), '{broken', says('10:22:00', 'm3')], { description: planted(x, 'desc'), agentType: planted(x, 'type') });
  agent(run, 'a3', [prompted('10:05:00', x), says('10:15:00', 'm4')]);
  put(join(run, 'journal.jsonl'), jsonl([
    started('a1', 'fab-one', 'Plan'), started('a2', 'fab-two', 'Implement'), finished('a1'), '{"type":"started",', finished('a2'),
    started('a3', planted(x, 'label'), planted(x, 'phase')),
  ]));
  put(join(x.dir, `${SID2}.jsonl`), jsonl([...timedOut('12:00:00', 'tuClean', '[fab] clean session', 1)]));
}

const LONG_DESCRIPTION = `${'x'.repeat(100)} <redacted> tail`;
const longestOf = (x) => [
  { label: cleaned('desc'), agentType: cleaned('type'), minutes: 20, requests: 2 },
  { label: cleaned('label'), agentType: null, minutes: 10, requests: 1 },
  { label: LONG_DESCRIPTION, agentType: 'fab-implementer', minutes: 5, requests: 2 },
];

test('E113 AC1: explain summarizes the run, phase, cause, open and longest agents and timeouts of a stopped run', () => {
  tree((x) => {
    stopped(x, { workflowName: planted(x, 'wfname') });
    const r = explained(x);
    assert.deepEqual(Object.keys(r.json), ['tool', 'mode', 'run', 'phase', 'cause', 'open', 'longest', 'timeouts', 'digest']);
    assert.deepEqual(r.json.run, { sid: SID, id: 'wf_fab01', workflow: cleaned('wfname'), launchedAt: at('10:00:00'), endedAt: at('10:30:00'), minutes: 30, agents: 3 });
    assert.deepEqual(r.json.phase, { phase: cleaned('phase'), label: cleaned('label') });
    assert.deepEqual(r.json.cause, {
      kind: 'result',
      status: cleaned('status'),
      failKinds: [{ id: 'E1', failKind: cleaned('failkind') }],
      actions: [{ kind: 'gate', deliverable: cleaned('deliv') }],
      error: `${cleaned('err')} ${'y'.repeat(400)}`.slice(0, 300),
    });
    assert.deepEqual(r.json.open, [cleaned('label')]);
    assert.deepEqual(r.json.longest, longestOf(x));
    assert.deepEqual(r.json.timeouts, [
      { agent: 'main', description: '[fab] main slow', timeoutMs: 1000, afterMs: 1000 },
      { agent: cleaned('desc'), description: cleaned('bash'), timeoutMs: 2000, afterMs: 2000 },
    ]);
    assert.doesNotMatch(r.stdout, NOTHING_PRIVATE);
    for (const secret of [x.cwd, x.project, homedir(), x.tmp]) {
      assert.equal(r.stdout.includes(JSON.stringify(secret).slice(1, -1)), false, secret);
    }
  });
});

test('E113: explain without a notification reports no-end, the open agents and the last time of the agents', () => {
  tree((x) => {
    stopped(x, { end: null });
    const r = explained(x);
    assert.deepEqual(r.json.cause, { kind: 'no-end', status: null });
    assert.deepEqual(r.json.open, [cleaned('label')]);
    assert.equal(r.json.run.endedAt, at('10:22:00'));
    assert.equal(r.json.run.minutes, 22);
    assert.equal(r.json.run.workflow, 'fab-release');
    assert.deepEqual(r.json.timeouts.map((t) => t.agent), ['main', cleaned('desc')]);
    assert.doesNotMatch(r.stdout, NOTHING_PRIVATE);
  });
});

test('E113: explain with a result that is not JSON reports ended with the cleaned status', () => {
  tree((x) => {
    stopped(x, { end: ends('10:30:00', 'tuRun', planted(x, 'ended'), '[fab] SECRETBROKEN {') });
    const r = explained(x);
    assert.deepEqual(r.json.cause, { kind: 'ended', status: cleaned('ended') });
    assert.equal(r.json.run.endedAt, at('10:30:00'));
    assert.doesNotMatch(r.stdout, NOTHING_PRIVATE);
  });
});

test('E113: explain picks the latest run, honors --run and --session, and finds a --session without the derived folder', () => {
  tree((x) => {
    stopped(x);
    // an older session with two runs of its own
    put(join(x.dir, '00000000-0000-4000-8000-000000000003.jsonl'), jsonl([
      ...launch('08:00:00', 'tuOld', 'wf_fabold', 'fab-old'),
      ...launch('08:30:00', 'tuNew', 'wf_fabnew', 'fab-new'),
    ]));
    const sid3 = '00000000-0000-4000-8000-000000000003';
    assert.equal(explained(x).json.run.id, 'wf_fab01');
    const bySession = explained(x, ['--root', x.root, '--cwd', x.cwd, '--session', sid3]);
    assert.equal(bySession.json.run.id, 'wf_fabnew');
    assert.deepEqual(bySession.json.run, { sid: sid3, id: 'wf_fabnew', workflow: 'fab-new', launchedAt: at('08:30:00'), endedAt: null, minutes: null, agents: 0 });
    assert.deepEqual(bySession.json.phase, { phase: null, label: null });
    assert.equal(explained(x, ['--root', x.root, '--cwd', x.cwd, '--session', sid3, '--run', 'wf_fabold']).json.run.id, 'wf_fabold');
    assert.equal(explained(x, ['--root', x.root, '--cwd', x.cwd, '--run', 'wf_fabold']).json.run.id, 'wf_fabold');
    const elsewhere = join(x.tmp, 'work', 'other-place');
    assert.equal(explained(x, ['--root', x.root, '--cwd', elsewhere, '--session', SID]).json.run.id, 'wf_fab01');
  });
});

test('E113: explain reads $CLAUDE_CONFIG_DIR/projects by default', () => {
  tree((x) => {
    stopped(x);
    assert.equal(explained(x, ['--cwd', x.cwd]).json.run.id, 'wf_fab01');
  });
});

test('E113: explain refuses with exit 2 and a fixed text without paths', () => {
  tree((x) => {
    const refused = (args) => {
      const r = explain(x, args);
      assert.equal(r.exit, 2, r.stdout);
      assert.deepEqual(Object.keys(r.json), ['tool', 'mode', 'error']);
      assert.equal(r.json.mode, 'explain');
      assert.ok(r.json.error);
      assert.doesNotMatch(r.stdout, /zebraquux|vx-|wf_fabmissing/);
    };
    const base = ['--root', x.root, '--cwd', x.cwd];
    refused(base); // no project folder
    put(join(x.dir, `${SID}.jsonl`), jsonl([...timedOut('12:00:00', 'tuClean', '[fab] only bash', 1)]));
    refused(base); // no session with a run or a subagent
    stopped(x);
    refused([...base, '--session', '00000000-0000-4000-8000-000000000009']);
    refused([...base, '--run', 'wf_fabmissing']);
    refused([...base, '--session', SID, '--run', 'wf_fabmissing']);
    refused([...base, '--nope', x.cwd]);
    refused([...base, x.cwd]);
    refused([...base, '--session']);
    refused(['--root', '--cwd', x.cwd]);
    put(join(x.root, 'fab-twin', `${SID}.jsonl`), '');
    refused([...base, '--session', SID]); // the same session in two folders
    mkdirSync(join(runDirOf(x, 'wf_fab01'), 'agent-a9.jsonl')); // a folder where a transcript is expected
    refused(base);
  });
});

test('E113: explain caps its lists and keeps the line under 8000 characters, cutting timeouts from the end', () => {
  tree((x) => {
    const long = (c) => c.repeat(300);
    const ids = Array.from({ length: 15 }, (_, i) => i);
    const result = JSON.stringify({
      status: 'needs-operator',
      results: ids.map((i) => ({ id: `E${i}`, failKind: long('f') })),
      operatorActions: ids.map(() => ({ kind: 'gate', deliverable: long('d') })),
    });
    put(join(x.dir, `${SID}.jsonl`), jsonl([...launch('10:00:00', 'tuRun', 'wf_fabbig', long('w')), ends('11:00:00', 'tuRun', 'completed', result)]));
    const run = runDirOf(x, 'wf_fabbig');
    for (const i of ids) {
      const id = `b${String(i).padStart(2, '0')}`;
      agent(run, id, [
        ...timedOut('10:01:00', `tu${id}x`, long('t'), 2 * i),
        ...timedOut('10:02:00', `tu${id}y`, long('t'), 2 * i + 1),
        says('10:30:00', `m${id}`),
      ]);
    }
    put(join(run, 'journal.jsonl'), jsonl(ids.map((i) => started(`b${String(i).padStart(2, '0')}`, long('l'), long('p')))));
    const r = explained(x);
    assert.ok(r.stdout.length < 8000, String(r.stdout.length));
    assert.equal(r.json.run.agents, 15);
    assert.equal(r.json.run.workflow, 'w'.repeat(120));
    assert.equal(r.json.longest.length, 5);
    assert.equal(r.json.open.length, 10);
    assert.equal(r.json.cause.failKinds.length, 10);
    assert.equal(r.json.cause.actions.length, 10);
    const kept = r.json.timeouts.map((t) => t.afterMs);
    assert.ok(kept.length > 0 && kept.length < 20, String(kept.length));
    assert.deepEqual(kept, kept.map((_, i) => i));
  });
});

// The harness keeps the first part of a long result and points to a file with the rest.
const cutAt = (x, full, kept = 8000) => `${full.slice(0, kept)}\n... (truncated ${full.length - kept} chars, full result in ${join(x.tmp, 'fab-gone', 'SECRETPATH.json')})`;

test('E113 F1: explain builds the cause from the kept part of a result cut by the harness', () => {
  tree((x) => {
    const full = JSON.stringify({
      status: 'needs-operator',
      operatorActions: [{ kind: 'gate', deliverable: 'E1', what: '[fab] SECRETWHAT' }],
      results: [{ id: 'E1', failKind: 'defect', error: 'z'.repeat(9000) }],
    });
    assert.ok(full.length > 8000);
    stopped(x, { end: ends('10:30:00', 'tuRun', 'completed', cutAt(x, full)) });
    const r = explained(x);
    assert.deepEqual(r.json.cause, { kind: 'result', status: 'needs-operator', failKinds: [], actions: [{ kind: 'gate', deliverable: 'E1' }], error: null, truncated: true });
    assert.doesNotMatch(r.stdout, /SECRET|fab-gone|zzzz/);

    stopped(x, { end: ends('10:30:00', 'tuRun', 'completed', cutAt(x, full, full.indexOf('"what"'))) });
    const early = explained(x);
    assert.deepEqual(early.json.cause, { kind: 'result', status: 'needs-operator', failKinds: [], actions: [], error: null, truncated: true });
    assert.doesNotMatch(early.stdout, /SECRET|fab-gone/);
  });
});

// One description per case, read back through the phase label of an Agent mode session.
function cleanedLabel(x, description) {
  put(join(x.dir, `${SID}.jsonl`), '');
  agent(join(x.dir, SID, 'subagents'), 'p1', [says('10:00:00', 'm1')], { description });
  return explained(x).json.phase.label;
}
const BS = String.fromCharCode(92);

test('E113 F1: explain redacts the whole of an absolute path with spaces', () => {
  tree((x) => {
    const mount = '/mnt/q/Users/fab/OneDrive - Invented Company/Plans/draft.docx';
    const drive = ['C:', 'Users', 'fab', 'Some Client Files', 'a.docx'].join(BS);
    assert.equal(cleanedLabel(x, `open ${mount} now`), 'open <redacted> now');
    assert.equal(cleanedLabel(x, `open ${drive} now`), 'open <redacted> now');
    assert.equal(cleanedLabel(x, `"${mount}", then src/a.js`), '"<redacted>", then src/a.js');
    assert.equal(cleanedLabel(x, `(${drive}) kept; a/b`), '(<redacted>');
    assert.equal(cleanedLabel(x, `/srv/fab/x\nsee a/b`), '<redacted>\nsee a/b');
  });
});

test('E113 F1: explain redacts the tail of known literals, glued option paths and home variables', () => {
  tree((x) => {
    assert.equal(cleanedLabel(x, `run ${x.cwd}-wt/E7/src/x.js now`), 'run <redacted> now');
    assert.equal(cleanedLabel(x, `run ${x.project}/abc.jsonl now`), 'run <redacted> now');
    assert.equal(cleanedLabel(x, `run ${join(x.cwd, 'Some Folder', 'x.js')} now`), 'run <redacted> now');
    assert.equal(cleanedLabel(x, 'git -C/srv/fab/x log'), 'git -C<redacted> log');
    assert.equal(cleanedLabel(x, `git -CD:${BS}fab${BS}x log`), 'git -C<redacted> log');
    assert.equal(cleanedLabel(x, 'cat $HOME/fab/x now'), 'cat <redacted> now');
    assert.equal(cleanedLabel(x, 'cat ${HOME}/fab/x now'), 'cat <redacted> now');
    assert.equal(cleanedLabel(x, `type %USERPROFILE%${BS}fab${BS}x now`), 'type <redacted> now');
    assert.equal(cleanedLabel(x, 'keep lib/x-C/y and a-b/c and $HOMER'), 'keep lib/x-C/y and a-b/c and $HOMER');
    assert.equal(cleanedLabel(x, `at ${x.cwd} see`), 'at <redacted> see');
  });
});

test('E113 F2: explain redacts a path past brackets, commas and semicolons in its folder names', () => {
  tree((x) => {
    const paths = [
      'C:/Users/u/Documents (Acme)/Clients/BigBank/x.md',
      'C:/Program Files (x86)/AcmeTool/bin/x.exe',
      'D:/Work/Acme, Inc/BigBank/x.md',
      'D:/Work/Acme; Inc/[BigBank]/{q}/x.md',
      'D:/(Acme)/BigBank/x.md',
      '//srv/Share (Acme)/BigBank/x.md',
      '/srv/Docs (Acme), old/BigBank/x.md',
      '/(Acme)/BigBank/x.md',
      '~/Docs (Acme)/BigBank/x.md',
      '$HOME/Docs, Acme/BigBank/x.md',
      '%USERPROFILE%/Docs (Acme)/BigBank/x.md',
      `${x.cwd}/Docs (Acme)/BigBank/x.md`,
      `${x.cwd} (Acme)/BigBank/x.md`,
      `${x.cwd}, Acme/BigBank/x.md`,
    ];
    for (const path of paths) {
      // a single leading backslash is not one of the absolute forms: POSIX roots stay with "/"
      const forms = /^\/(?!\/)/.test(path) && !path.startsWith(x.cwd) ? [path] : [path, path.replace(/\//g, BS)];
      for (const text of forms) assert.equal(cleanedLabel(x, `open ${text} now`), 'open <redacted> now', text);
    }
    const windows = ['C:', 'Work (Acme)', 'x.md'].join(BS);
    assert.equal(cleanedLabel(x, `"${windows}" then a/b`), '"<redacted>" then a/b');
    assert.equal(cleanedLabel(x, `${windows}\nthen a/b, (c)`), '<redacted>\nthen a/b, (c)');
    assert.equal(cleanedLabel(x, 'see lib/a/c (b), d; e'), 'see lib/a/c (b), d; e');
  });
});

test('E113 F2: explain cleans long lines of separators, brackets and literals quickly', () => {
  tree((x) => {
    const long = [
      `/a${' (b), ;/c'.repeat(20000)}`,
      `${basename(x.cwd)} `.repeat(20000),
      `${basename(x.cwd)} (`.repeat(20000),
      `a/b (c), `.repeat(20000),
      `/a${' '.repeat(100000)}b`,
    ].join('\n');
    const began = Date.now();
    assert.ok(cleanedLabel(x, long).startsWith('<redacted>\n<redacted> <redacted> '));
    assert.ok(Date.now() - began < 5000, `${Date.now() - began} ms`);
  });
});

// A delivery in Agent mode: no Workflow launch, two direct subagents of 10 and 30 minutes.
function agentMode(x) {
  put(join(x.dir, `${SID}.jsonl`), jsonl([
    prompted('09:00:00', x),
    ...timedOut('09:30:00', 'tuBefore', '[fab] main before', 500),
    asks('09:59:00', 'tuAgent', 'Agent', { prompt: '[fab] SECRETPROMPT' }),
    answer('09:59:01', 'tuAgent', { status: 'async_launched', agentId: 'c1' }),
    '{"type":"user",',
    ...timedOut('10:20:00', 'tuMain', planted(x, 'main'), 1000),
    ...timedOut('10:40:00', 'tuAfter', '[fab] main after', 700),
  ]));
  const sub = join(x.dir, SID, 'subagents');
  agent(sub, 'c1', [prompted('10:00:00', x), ...timedOut('10:02:00', 'tuC1', planted(x, 'bash'), 2000), says('10:10:00', 'm1')], { description: planted(x, 'desc'), agentType: planted(x, 'type') });
  agent(sub, 'c2', [prompted('10:05:00', x), '{broken', says('10:35:00', 'm2')], { description: planted(x, 'latest'), agentType: 'general-purpose' });
  agent(join(sub, 'workflows', 'wf_faborphan'), 'w1', [prompted('08:00:00', x), ...timedOut('08:30:00', 'tuW', '[fab] workflow agent', 9), says('11:30:00', 'm3')]);
  put(join(x.dir, `${SID2}.jsonl`), jsonl([...timedOut('12:00:00', 'tuClean', '[fab] clean session', 1)]));
}

test('E113 AC1: explain summarizes the direct subagents of a session in Agent mode', () => {
  tree((x) => {
    agentMode(x);
    const r = explained(x);
    assert.deepEqual(r.json.run, { sid: SID, id: null, workflow: 'agent-mode', launchedAt: at('10:00:00'), endedAt: at('10:35:00'), minutes: 35, agents: 2 });
    assert.deepEqual(r.json.phase, { phase: null, label: cleaned('latest') });
    assert.deepEqual(r.json.cause, { kind: 'agent-mode', status: null });
    assert.deepEqual(r.json.open, []);
    assert.deepEqual(r.json.longest, [
      { label: cleaned('latest'), agentType: 'general-purpose', minutes: 30, requests: 1 },
      { label: cleaned('desc'), agentType: cleaned('type'), minutes: 10, requests: 2 },
    ]);
    assert.deepEqual(r.json.timeouts, [
      { agent: 'main', description: cleaned('main'), timeoutMs: 1000, afterMs: 1000 },
      { agent: cleaned('desc'), description: cleaned('bash'), timeoutMs: 2000, afterMs: 2000 },
    ]);
    assert.doesNotMatch(r.stdout, NOTHING_PRIVATE);
    assert.equal(r.stdout.includes(JSON.stringify(homedir()).slice(1, -1)), false);
  });
});

test('E113: explain in Agent mode refuses --run and a session without Workflow or subagent', () => {
  tree((x) => {
    agentMode(x);
    for (const args of [['--session', SID, '--run', 'wf_faborphan'], ['--run', 'wf_faborphan'], ['--session', SID2]]) {
      const r = explain(x, ['--root', x.root, '--cwd', x.cwd, ...args]);
      assert.equal(r.exit, 2, r.stdout);
      assert.deepEqual(Object.keys(r.json), ['tool', 'mode', 'error']);
      assert.doesNotMatch(r.stdout, /zebraquux|vx-/);
    }
  });
});

test('E113: explain in Agent mode keeps the line under 8000 characters', () => {
  tree((x) => {
    put(join(x.dir, `${SID}.jsonl`), '');
    for (let i = 0; i < 15; i++) {
      const id = `d${String(i).padStart(2, '0')}`;
      agent(join(x.dir, SID, 'subagents'), id, [
        ...timedOut('10:01:00', `tu${id}x`, 't'.repeat(300), 2 * i),
        ...timedOut('10:02:00', `tu${id}y`, 't'.repeat(300), 2 * i + 1),
        says('10:30:00', `m${id}`),
      ], { description: 'd'.repeat(300), agentType: 'a'.repeat(300) });
    }
    const r = explained(x);
    assert.ok(r.stdout.length < 8000, String(r.stdout.length));
    assert.equal(r.json.run.agents, 15);
    assert.equal(r.json.longest.length, 5);
    const kept = r.json.timeouts.map((t) => t.afterMs);
    assert.ok(kept.length > 0 && kept.length <= 20, String(kept.length));
    assert.deepEqual(kept, kept.map((_, i) => i));
  });
});

test('P2.3/PT-027: verify-run supports --payload-file > 20 KB and checks reviewLogs sha256', async () => {
  const r = repo();
  try {
    const revPath = 'docs/plans/x-E1/reviews.md';
    execFileSync('git', ['-C', r.dir, 'checkout', '-qb', 'e1-rev'], { stdio: 'ignore' });
    mkdirSync(join(r.dir, 'docs/plans/x-E1'), { recursive: true });
    const revBytes = Buffer.from('# Reviews E1\nCLEAN\n', 'utf8');
    writeFileSync(join(r.dir, revPath), revBytes);
    execFileSync('git', ['-C', r.dir, 'add', revPath], { stdio: 'ignore' });
    execFileSync('git', ['-C', r.dir, 'commit', '-qm', 'E1 review log'], { stdio: 'ignore' });
    execFileSync('git', ['-C', r.dir, 'checkout', '-q', 'integ'], { stdio: 'ignore' });
    execFileSync('git', ['-C', r.dir, 'merge', '-q', '--no-ff', 'e1-rev', '-m', 'merge: E1 in integ'], { stdio: 'ignore' });
    const mergeHead = execFileSync('git', ['-C', r.dir, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
    const { createHash } = await import('node:crypto');
    const sha256 = createHash('sha256').update(revBytes).digest('hex');

    const pf = join(dirname(r.dir), `${basename(r.dir)}-payload.json`);
    const big = checkPayload(r, {
      lastGood: mergeHead,
      claims: [{ id: 'E1', commit: mergeHead }],
      padding: 'x'.repeat(22000),
      reviewLogs: [{ deliverable: 'E1', path: revPath, sha256 }],
    });
    assert.ok(JSON.stringify(big).length > 20000);
    writeFileSync(pf, JSON.stringify(big));
    const ok = spawnSync(process.execPath, [SCRIPT, 'check', '--payload-file', pf], { encoding: 'utf8' });
    assert.equal(ok.status, 0, ok.stdout + ok.stderr);
    const okJson = JSON.parse(ok.stdout);
    assert.equal(okJson.ok, true, JSON.stringify(okJson));

    // Tampered hash on reviewLogs produces a divergence; tampered digest exits 2.
    writeFileSync(pf, JSON.stringify(checkPayload(r, {
      lastGood: mergeHead,
      claims: [{ id: 'E1', commit: mergeHead }],
      reviewLogs: [{ deliverable: 'E1', path: revPath, sha256: '0'.repeat(64) }],
    })));
    const badHash = spawnSync(process.execPath, [SCRIPT, 'check', '--payload-file', pf], { encoding: 'utf8' });
    assert.equal(badHash.status, 0, badHash.stdout);
    const badJson = JSON.parse(badHash.stdout);
    assert.equal(badJson.ok, false);
    assert.match(badJson.divergences.join('\n'), /review-log-mismatch/);

    writeFileSync(pf, JSON.stringify({ ...big, digest: 'deadbeef' }));
    const tampered = spawnSync(process.execPath, [SCRIPT, 'check', '--payload-file', pf], { encoding: 'utf8' });
    assert.equal(tampered.status, 2);
  } finally {
    rmSync(join(dirname(r.dir), `${basename(r.dir)}-payload.json`), { force: true });
    rmSync(r.dir, { recursive: true, force: true });
  }
});

test('E11fix: a payload file with secret-looking bytes is refused without echoing them', () => {
  const r = repo();
  const pf = join(dirname(r.dir), `${basename(r.dir)}-secret-payload.json`);
  try {
    writeFileSync(pf, 'TOPSECRET_abc123 not json');
    const res = spawnSync(process.execPath, [SCRIPT, 'check', '--payload-file', pf], { encoding: 'utf8' });
    assert.equal(res.status, 2, res.stdout + res.stderr);
    assert.ok(!(res.stdout + res.stderr).includes('TOPSECRET'), res.stdout + res.stderr);
    assert.match(res.stdout, /invalid payload/);
  } finally {
    rmSync(pf, { force: true });
    rmSync(r.dir, { recursive: true, force: true });
  }
});

test('E11fix: one missing review log of a merged deliverable yields exactly one finding', () => {
  const r = repo();
  try {
    const revPath = 'docs/plans/x-E1/reviews.md';
    const res = run('check', checkPayload(r, { slug: 'x', prefix: 'feat/', reviewLogs: [{ deliverable: 'E1', path: revPath, sha256: '0'.repeat(64) }] }));
    assert.equal(res.exit, 0, res.stdout);
    assert.equal(res.json.ok, false);
    assert.equal(res.json.divergences.filter((d) => d.includes(revPath)).length, 1, res.json.divergences.join('\n'));
  } finally {
    rmSync(r.dir, { recursive: true, force: true });
  }
});

test('R2 security: verify-run rejects unsafe reviewLogs paths without reading disk or git', () => {
  const r = repo();
  const outsideSecret = join(dirname(r.dir), 'secret.txt');
  writeFileSync(outsideSecret, 'TOP_SECRET\n');
  try {
    const shaOutside = createHash('sha256').update('TOP_SECRET\n').digest('hex');
    const unsafePaths = [
      '../secret.txt',
      'a/../../secret.txt',
      'C:/secret.txt',
      'C:\\secret.txt',
      '\\\\server\\share\\secret.txt',
      '/etc/passwd',
      'a\0b.md',
      './docs/plans/x-E1/reviews.md',
      '',
    ];
    for (const badPath of unsafePaths) {
      const res = run('check', checkPayload(r, {
        reviewLogs: [{ deliverable: 'E1', path: badPath, sha256: shaOutside }],
      }));
      assert.equal(res.exit, 0, `${badPath}: ${res.stdout}`);
      assert.equal(res.json.ok, false, badPath);
      assert.equal(res.json.truth.reviewLogChecks.length, 1);
      assert.equal(res.json.truth.reviewLogChecks[0].kind, 'review-log-invalid-path', badPath);
      assert.equal(res.json.truth.reviewLogChecks[0].ok, false, badPath);
      assert.match(res.json.divergences.join('\n'), /review-log-invalid-path/);
    }
  } finally {
    rmSync(outsideSecret, { force: true });
    rmSync(r.dir, { recursive: true, force: true });
  }
});

test('R2 security: verify-run does not fall back to disk when git show fails for reviewLogs', () => {
  const r = repo();
  try {
    const revPath = 'docs/plans/x-E1/reviews.md';
    mkdirSync(join(r.dir, 'docs/plans/x-E1'), { recursive: true });
    writeFileSync(join(r.dir, revPath), '# Uncommitted review\n');
    const sha = createHash('sha256').update('# Uncommitted review\n').digest('hex');
    const res = run('check', checkPayload(r, {
      integBroken: true,
      reviewLogs: [{ deliverable: 'E1', path: revPath, sha256: sha }],
    }));
    assert.equal(res.exit, 0, res.stdout);
    assert.equal(res.json.ok, false);
    assert.equal(res.json.truth.reviewLogChecks[0].kind, 'review-log-missing');
    assert.equal(res.json.truth.reviewLogChecks[0].ok, false);
    assert.match(res.json.divergences.join('\n'), /review-log-missing/);
  } finally {
    rmSync(r.dir, { recursive: true, force: true });
  }
});

test('R2 security: verify-run never reads the disk of intwt when target and ref are empty', (t) => {
  const r = repo();
  const outsideDir = mkdtempSync(join(tmpdir(), 'vr-outside-'));
  const outsideFile = join(outsideDir, 'outside.txt');
  writeFileSync(outsideFile, 'OUTSIDE_SECRET\n');
  const sha = createHash('sha256').update('OUTSIDE_SECRET\n').digest('hex');
  try {
    mkdirSync(join(r.dir, 'docs', 'plans'), { recursive: true });
    try {
      symlinkSync(outsideFile, join(r.dir, 'docs', 'plans', 'link.md'), 'file');
      symlinkSync(outsideDir, join(r.dir, 'docs', 'plans', 'linkdir'), 'junction');
    } catch (e) {
      if (e.code === 'EPERM') return t.skip('symlinks not permitted');
      throw e;
    }
    writeFileSync(join(r.dir, 'docs/plans/local.md'), 'LOCAL_OK\n');
    const localSha = createHash('sha256').update('LOCAL_OK\n').digest('hex');
    for (const [path, hash] of [['docs/plans/local.md', localSha], ['docs/plans/link.md', sha], ['docs/plans/linkdir/outside.txt', sha]]) {
      const res = runCheck({
        nonce: NONCE, repo: r.dir, intwt: r.dir, target: '', lastGood: r.merge, order: [],
        claims: [], reported: [], integBroken: true,
        reviewLogs: [{ deliverable: 'E1', path, ref: '', sha256: hash }],
      });
      assert.equal(res.ok, false, path);
      assert.equal(res.truth.reviewLogChecks[0].kind, 'review-log-missing', path);
    }
  } finally {
    rmSync(outsideDir, { recursive: true, force: true });
    rmSync(r.dir, { recursive: true, force: true });
  }
});

test('E10: rejects malformed reviewLogs', () => {
  const r = repo();
  try {
    const base = { nonce: NONCE, repo: r.dir, intwt: r.dir, target: 'main', lastGood: r.merge, order: [], claims: [], reported: [], integBroken: true };
    const sha = createHash('sha256').update('x').digest('hex');
    const cases = [
      ['not a list', 'oops'],
      ['object instead of a list', { path: 'a.md', sha256: sha }],
      ['null', null],
      ['entry that is not an object', ['text']],
      ['null entry', [null]],
      ['sha256 present but empty', [{ deliverable: 'E1', path: 'docs/plans/x-E1/reviews.md', sha256: '' }]],
      ['sha256 present but a number', [{ deliverable: 'E1', path: 'docs/plans/x-E1/reviews.md', sha256: 7 }]],
    ];
    for (const [label, reviewLogs] of cases) {
      const res = runCheck({ ...base, reviewLogs });
      assert.equal(res.ok, false, label);
      assert.ok(res.truth.reviewLogChecks.some((c) => c.kind === 'review-log-malformed' && c.ok === false), label);
      assert.match(res.divergences.join('\n'), /review-log-malformed/, label);
    }
  } finally {
    rmSync(r.dir, { recursive: true, force: true });
  }
});

test('E10/PT-027 payload shape: reviewLogs entry { deliverable, path, ref } without sha256 uses the existence check', () => {
  const r = repo();
  try {
    const revPath = 'docs/plans/x-E1/reviews.md';
    mkdirSync(join(r.dir, 'docs/plans/x-E1'), { recursive: true });
    writeFileSync(join(r.dir, revPath), '# Reviews E1\nCLEAN\n');
    r.git('add', revPath); r.git('commit', '-qm', 'E1 review log');
    const head = r.git('rev-parse', 'HEAD');
    const base = { nonce: NONCE, repo: r.dir, intwt: r.dir, target: 'integ', lastGood: head, order: [], claims: [], reported: [], integBroken: false };
    const present = runCheck({ ...base, reviewLogs: [{ deliverable: 'E1', path: revPath, ref: 'integ' }] });
    assert.equal(present.ok, true, JSON.stringify(present.divergences));
    assert.deepEqual(present.divergences, []);
    assert.equal(present.truth.reviewLogChecks[0].kind, 'ok');
    const missing = runCheck({ ...base, reviewLogs: [{ deliverable: 'E1', path: 'docs/plans/x-E1/absent.md', ref: 'integ' }] });
    assert.equal(missing.ok, false);
    assert.equal(missing.truth.reviewLogChecks[0].kind, 'review-log-missing');
    assert.match(missing.divergences.join('\n'), /review-log-missing/);
    assert.doesNotMatch(missing.divergences.join('\n'), /review-log-malformed/);
  } finally {
    rmSync(r.dir, { recursive: true, force: true });
  }
});
