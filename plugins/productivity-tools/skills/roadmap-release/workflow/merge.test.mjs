import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPure } from './load-pure.mjs';
import { exec, card, FULL, gm, GATES, TOOL_PATH } from './fixtures/flow-exec.mjs';
import { truthDivergences } from '../scripts/verify-run.mjs';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const { needsDeltaReview, measureProblems, gateGroups, refreshBaseline, integrityAlerts, gateSummary, postMergeFixArgs, postMergeFixes, integrityHardAlerts, integrityHeuristicAlerts, integrityAckMatches, isOwnWorktree } = loadPure();
const RM = 'docs/plans/roadmap-x/';
const res = (name, o = {}) => ({ name, ran: true, exit: 0, total: 10, skipped: 0, failedNames: [], ...o });

test('needsDeltaReview: false for an empty or docs/roadmap-only delta', () => {
  assert.equal(needsDeltaReview([], RM, ['docs/']), false);
  assert.equal(needsDeltaReview(['docs/a.md', RM + 'state.md'], RM, ['docs/']), false);
  assert.equal(needsDeltaReview([RM + 'state.md'], RM, []), false);
});

test('needsDeltaReview: true with any other file', () => {
  assert.equal(needsDeltaReview(['docs/a.md', 'src/x.js'], RM, ['docs/']), true);
  assert.equal(needsDeltaReview(['src/x.js'], RM, ['docs/']), true);
  assert.equal(needsDeltaReview(['docsx/a.md'], RM, ['docs/']), true);
  assert.equal(needsDeltaReview(['docs/a.md'], RM, []), true);
});

test('measureProblems names the offending gate and the tree/sha problems', () => {
  const defs = [{ name: 'unit', kind: 'tests' }, { name: 'lint', kind: 'exit' }];
  const F = 'abc1234'.padEnd(40, '0');
  const m = { headSha: F, clean: true, gates: [res('unit', { exit: 1 })] };
  const p = measureProblems(m, 'abc1234', defs);
  assert.equal(p.length, 2);
  assert.match(p.join('|'), /unit/);
  assert.match(p.join('|'), /lint/);
  assert.deepEqual(measureProblems({ headSha: F, clean: true, gates: [res('unit'), res('lint')] }, 'abc', defs), []);
  assert.match(measureProblems({ headSha: 'a'.repeat(36), clean: true, gates: [] }, null, []).join('|'), /headSha is not a full SHA: a{36}/);
  assert.deepEqual(measureProblems({ headSha: F.toUpperCase() + '\n', clean: true, gates: [] }, 'abc', []), []);
  assert.match(measureProblems({ headSha: 'abc', clean: false, gates: [] }, 'fff', []).join('|'), /dirty/);
  assert.match(measureProblems({ headSha: 'abc', clean: true, gates: [] }, 'fff', []).join('|'), /commit/);
  assert.equal(measureProblems(null, 'a', defs).length, 1);
});

test('E42 measureProblems appends the gateWhy reason to the missing gate and keeps the old sentence without it', () => {
  const defs = [{ name: 'unit', kind: 'tests' }, { name: 'lint', kind: 'exit' }];
  const m = { headSha: 'a'.repeat(40), clean: true, gates: [] };
  assert.deepEqual(measureProblems({ ...m, gateWhy: { unit: 'no capture line', lint: 'the output is not JSON' } }, null, defs), [
    'gate unit missing from the measure: no capture line',
    'gate lint missing from the measure: the output is not JSON',
  ]);
  // a baseline recorded by run-record carries no gateWhy
  const old = ['gate unit missing from the measure', 'gate lint missing from the measure'];
  assert.deepEqual(measureProblems(m, null, defs), old);
  assert.deepEqual(measureProblems({ ...m, gateWhy: {} }, null, defs), old);
  // a gate named like a member of Object has no reason of its own
  assert.deepEqual(measureProblems({ ...m, gateWhy: {} }, null, [{ name: 'constructor', kind: 'exit' }]), ['gate constructor missing from the measure']);
});

test('gateGroups: one group without lock, one per distinct lock set (order-insensitive)', () => {
  const defs = [{ name: 'a' }, { name: 'b', needsLock: 'db' }, { name: 'c', needsLock: ['db'] }, { name: 'd', needsLock: ['x', 'db'] }, { name: 'e', needsLock: ['db', 'x'] }];
  const g = gateGroups(defs);
  assert.equal(g.length, 3);
  assert.deepEqual(g[0].defs.map(d => d.name), ['a']);
  assert.deepEqual(g[0].locks, []);
  assert.deepEqual(g[1].defs.map(d => d.name), ['b', 'c']);
  assert.deepEqual(g[2].defs.map(d => d.name), ['d', 'e']);
  assert.deepEqual(gateGroups([]), []);
});

test('refreshBaseline replaces measured gates, keeps others, never mutates, applies ignore rules', () => {
  const smoke = { name: 'smoke', kind: 'tests', ignoreFailuresWhenChanged: { paths: ['fn/'], failurePrefix: 's:' } };
  const unit = { name: 'unit', kind: 'tests' };
  const base = { unit: res('unit', { total: 5 }), smoke: res('smoke'), keep: res('keep') };
  const m = { gates: [res('unit', { total: 9 }), res('smoke', { exit: 1, failedNames: ['s:a'] })] };
  const nb = refreshBaseline(base, [unit, smoke], m, ['fn/x']);
  assert.equal(nb.unit.total, 9);
  assert.equal(nb.smoke.exit, 0);
  assert.deepEqual(nb.smoke.failedNames, []);
  assert.ok(nb.keep);
  assert.equal(base.unit.total, 5);
  assert.equal(refreshBaseline(base, [unit], { gates: [] }, []).unit.total, 5);
});

test('integrityAlerts: empty when unmeasured, lists each weakening signal', () => {
  assert.deepEqual(integrityAlerts(null), []);
  assert.deepEqual(integrityAlerts({ removedAsserts: -1 }), []);
  const a = integrityAlerts({ deletedTests: ['t.test.js'], removedAsserts: 2, skipsAdded: 1, prodChanged: 3, assertsAdded: 0 });
  assert.equal(a.length, 4);
  assert.deepEqual(integrityAlerts({ deletedTests: [], removedAsserts: 0, skipsAdded: 0, prodChanged: 1, assertsAdded: 2 }), []);
});

test('gateSummary shows each gate against its baseline and handles a null measure', () => {
  const defs = [{ name: 'unit', kind: 'tests' }];
  const s = gateSummary(defs, { gates: [res('unit', { total: 7 })] }, { unit: res('unit', { total: 5 }) });
  assert.match(s, /unit/);
  assert.match(s, /total 7/);
  assert.match(s, /total 5/);
  assert.match(gateSummary(defs, null, {}), /not measured/);
});

const { mergeParentsOk } = loadPure();

test('needsDeltaReview: a missing file list needs review (fail closed); an empty list does not', () => {
  assert.equal(needsDeltaReview(undefined, RM, ['docs/']), true);
  assert.equal(needsDeltaReview(null, RM, ['docs/']), true);
  assert.equal(needsDeltaReview([], RM, ['docs/']), false);
});

test('mergeParentsOk requires first parent = pre-merge sha and second parent = validated sha', () => {
  const mg = { mergeCommit: 'm1', firstParent: 'abc1234', secondParent: 'h3' };
  assert.equal(mergeParentsOk(mg, 'abc1234', 'h3'), true);
  assert.equal(mergeParentsOk(mg, 'abc', 'h3'), true);
  assert.equal(mergeParentsOk(mg, 'abc1234', 'h4'), false);
  assert.equal(mergeParentsOk(mg, 'fff', 'h3'), false);
  assert.equal(mergeParentsOk({ mergeCommit: 'm1' }, 'abc1234', 'h3'), false);
  assert.equal(mergeParentsOk(null, 'abc1234', 'h3'), false);
});

test('truthDivergences: requires lastGoodReachable, flags not-merged ids present on the target', () => {
  const slim = [{ id: 'E1', merged: true }, { id: 'E2', merged: false }];
  const ok = { clean: true, lastGoodReachable: true, mergedIds: ['E1'], claims: [{ id: 'E1', commit: 'm1', reachable: true }] };
  const claims = [{ id: 'E1', commit: 'm1' }];
  const d = (t, broken = false) => truthDivergences(t, slim, claims, 'T', 'lg', broken).length;
  assert.equal(d(ok), 0);
  assert.equal(d(null), 1);
  assert.equal(d({ ...ok, lastGoodReachable: undefined }), 1);
  assert.equal(d({ ...ok, lastGoodReachable: false }), 1);
  assert.equal(d({ ...ok, mergedIds: ['E1', 'E2'] }), 1);
  assert.equal(d({ ...ok, mergedIds: [] }), 1);
  assert.equal(d({ ...ok, claims: [] }), 1);
  assert.equal(d({ ...ok, clean: false }), 1);
  assert.equal(d({ ...ok, clean: false }, true), 0);
});

test('postMergeFixes drops only subjects with another deliverable prefix', () => {
  const c = (subject) => ({ sha: 'x', subject });
  assert.deepEqual(postMergeFixes([c('E2 merge-fix: y'), c('E1 T1: z'), c('hotfix'), c('E10 x'), c('E1x y')], 'E1').map((x) => x.subject), ['E1 T1: z', 'hotfix', 'E1x y']);
});

test('postMergeFixArgs finds an unprefixed fix on a real repo and ignores merges and docs', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pmf-'));
  const git = (...x) => execFileSync('git', x, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const put = (f) => { mkdirSync(join(dir, f, '..'), { recursive: true }); writeFileSync(join(dir, f), 'x'); git('add', '-A'); };
  git('init', '-q', '-b', 'main'); git('config', 'user.email', 'a@b.c'); git('config', 'user.name', 'a');
  put('a.js'); git('commit', '-qm', 'base');
  git('checkout', '-qb', 'e1'); put('b.js'); git('commit', '-qm', 'E1 T1: b');
  git('checkout', '-q', 'main'); git('merge', '-q', '--no-ff', 'e1', '-m', 'merge: E1');
  const merge = git('rev-parse', 'HEAD').trim();
  put('c.js'); git('commit', '-qm', 'hotfix the parser');
  put('docs/plans/roadmap-x/s.md'); git('commit', '-qm', 'docs only');
  git('checkout', '-qb', 'e2'); put('d.js'); git('commit', '-qm', 'E2 T1: d');
  git('checkout', '-q', 'main'); git('merge', '-q', '--no-ff', 'e2', '-m', 'merge: E2');
  const subjects = git(...postMergeFixArgs(merge, RM, ['docs/'])).split('\n').filter(Boolean).map((l) => l.split('\t')[1]);
  assert.deepEqual(subjects, ['hotfix the parser']);
});

test('integrity alerts split into hard and heuristic', () => {
  const i = { deletedTests: ['a'], removedAsserts: 1, skipsAdded: 1, prodChanged: 1, assertsAdded: 0 };
  assert.equal(integrityHardAlerts(i).length, 3);
  assert.equal(integrityHeuristicAlerts(i).length, 1);
  assert.equal(integrityAlerts(i).length, 4);
  assert.deepEqual(integrityHardAlerts({ ...i, removedAsserts: -1 }), []);
  assert.deepEqual(integrityHeuristicAlerts(null), []);
});

test('integrityAckMatches needs the exact deliverable and SHA', () => {
  assert.equal(integrityAckMatches({ E1: 'abc' }, 'E1', 'abc'), true);
  for (const [a, e, s] of [[{ E1: 'abc' }, 'E1', 'abd'], [{ E1: 'abc' }, 'E2', 'abc'], [{ E1: 'ab' }, 'E1', 'abc'], [null, 'E1', 'abc'], [{ E1: true }, 'E1', 'abc'], [{ E1: '' }, 'E1', '']]) {
    assert.equal(integrityAckMatches(a, e, s), false);
  }
});

test('isOwnWorktree: only <wtRoot>/_integracao, slash- and drive-case-insensitive', () => {
  assert.equal(isOwnWorktree('/wt/_integracao', '/wt/'), true);
  assert.equal(isOwnWorktree('/wt/_integracao/', '/wt'), true);
  assert.equal(isOwnWorktree('/r', '/wt/'), false);
  assert.equal(isOwnWorktree('/wt/E1', '/wt/'), false);
  assert.equal(isOwnWorktree('/wt', '/wt/'), false);
  assert.equal(isOwnWorktree('D:\\wt\\_integracao', 'd:/wt/'), true);
});

test('2.0.1 AC2: fullRef keeps a full SHA normalized and nothing else', () => {
  const { fullRef } = loadPure();
  assert.equal(fullRef('a'.repeat(40)), 'a'.repeat(40));
  assert.equal(fullRef('b'.repeat(64)), 'b'.repeat(64));
  assert.equal(fullRef('ABC' + 'd'.repeat(37) + '\n'), 'abc' + 'd'.repeat(37));
  for (const bad of ['abc1234', 'a'.repeat(39), 'commit ' + 'a'.repeat(40), 'HEAD', '', undefined, null, 123]) assert.equal(fullRef(bad), null, String(bad));
});

test('2.0.1 AC2: both persist steps hand back fullRef of the head they read', () => {
  const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'roadmap-release.js'), 'utf8').replace(/\r\n/g, '\n');
  assert.equal(src.split('return fullRef(w.head)').length - 1, 2);
  assert.equal(src.split('persistMergeRisks(riskFrom, fullRef(rr.headSha))').length - 1, 1);
});

// ---- E81 AC1: reviews.md gravado depois dos portões, e o merge valida a cabeça com o log
const LOG_HEAD = FULL('c7');
// E122 T6: the concerns without the lines that say why a spec or plan review was not reused.
const butNotReused = (concerns) => concerns.filter((c) => !/^(spec|plan) review not reused: /.test(c));
const OWN = ['docs/plans/x-E1/reviews.md', 'docs/plans/x-E1/run.json'];
// pre-merge sem sync tardio; o log devolve `answer` e o merge declara `second` como segundo pai
const finalLog = (answer, second) => (l) => (l === 'E1:pre-merge' ? { head: 'abc1234', clean: true, branchHasTarget: true, branchMerged: false }
  : l === 'E1:review-log' ? answer
  : l === 'E1:merge' ? { mergeCommit: FULL('e1'), firstParent: 'abc1234', secondParent: second, conflicts: 0, clean: true } : undefined);
const release = (over) => exec({ cards: [card('E1')], deliverables: ['E1'], over });

test('E81 AC1: o log final vem depois dos portões, traz o resumo medido e o merge passa com a cabeça do log', async () => {
  const { r, labels, calls } = await release(finalLog({ head: LOG_HEAD, files: OWN }, LOG_HEAD));
  const at = labels.indexOf('E1:review-log');
  assert.ok(labels.includes('E1:gates1-1') && at > labels.indexOf('E1:gates1-1') && at > labels.indexOf('E1:evidence1'), labels.join(','));
  assert.ok(at < labels.indexOf('E1:pre-merge'));
  assert.equal(labels.filter((l) => l === 'E1:review-log').length, 1, 'nenhuma chamada a mais');
  const log = calls.find((c) => c.label === 'E1:review-log');
  const data = JSON.parse(/Data: (\{.*\})\r?\nCommit only that file/.exec(log.prompt)[1]);
  assert.match(data.gates, /^lint: exit 0, log p \(baseline: exit 0, log p\) \| unit: exit 0, total 10, skipped 0, failing \[\], log p \(baseline: /);
  assert.ok(log.prompt.includes(`git diff --name-only ${FULL('a2')}..HEAD`), 'files desde a cabeça medida');
  assert.deepEqual(log.opts.schema.required, ['head', 'files']);
  assert.equal(r.results[0].merged, true, r.results[0].error);
  assert.deepEqual(butNotReused(r.results[0].concerns), []);
});

test('E81 AC1: um log final que muda um arquivo fora da pasta do entregável termina conteudo, sem merge', async () => {
  const { r, labels } = await release(finalLog({ head: LOG_HEAD, files: [...OWN, 'docs/plans/x-E10/a.md', 'src/a.js'] }, LOG_HEAD));
  assert.equal(r.results[0].merged, false);
  assert.equal(r.results[0].failKind, 'conteudo');
  assert.match(r.results[0].error, /outside docs\/plans\/x-E1\/: docs\/plans\/x-E10\/a\.md, src\/a\.js/);
  assert.ok(!labels.includes('E1:pre-merge') && !labels.includes('E1:merge'), labels.join(','));
});

test('E81 C1: o log final nulo depois dos portões vira concern e a cabeça validada fica a medida', async () => {
  const ok = await release(finalLog(null, FULL('a2')));
  assert.ok(ok.r.results[0].concerns.includes('review log not written: null agent'), ok.r.results[0].concerns.join('\n'));
  assert.equal(ok.r.results[0].merged, true, ok.r.results[0].error);
  // o commit saiu mesmo sem resposta: o segundo pai não confere e o merge é desfeito
  const moved = await release(finalLog(null, LOG_HEAD));
  assert.equal(moved.r.results[0].merged, false);
  assert.equal(moved.r.results[0].failKind, 'conteudo');
  assert.ok(moved.labels.includes('E1:rollback'), moved.labels.join(','));
});

// ---- E99 (DEC-047): o postMerge reusa a medida do branch só com a linha do pre-merge.mjs conferida; em dúvida, mede
const TREE_M = 'a'.repeat(40);
const TREE_V = 'b'.repeat(40);
const asked = (prompt) => {
  const m = /node "\/p\/productivity-tools\/scripts\/pre-merge\.mjs" reuse --repo "([^"]*)" --merge (\S+) --validated (\S+) --record-dir (\S+)\n/.exec(prompt);
  assert.ok(m, prompt);
  return { repo: m[1], merge: m[2], validated: m[3], dir: m[4] };
};
// a linha que o script imprimiria para o --merge e o --validated lidos do próprio prompt
const reuseLine = (prompt, over = {}) => {
  const a = asked(prompt);
  return JSON.stringify({ tool: 'pre-merge', command: 'reuse', reuse: true, merge: a.merge, validated: a.validated, mergeTree: TREE_M, validatedTree: TREE_V, ignored: OWN, ...over });
};
const answered = (over = {}, exit = 0) => (l, p) => (l === 'E1:merge-reuse' ? { exit, stdout: `${reuseLine(p, over)}\n` } : undefined);
const mergeGates = (labels) => labels.filter((l) => /^E\d+:merge-gates/.test(l));
const reused = (labels) => labels.filter((l) => /:merge-reuse/.test(l));
const gatesOfMerge = (r) => r.results.find((x) => x.id === 'E1').merge.gates;
const measured = (x, why) => {
  assert.ok(x.labels.some((l) => /^E1:merge-gates1/.test(l)), `${why}: ${x.labels.join(',')}`);
  assert.equal(x.r.results[0].merged, true, `${why}: ${x.r.results[0].error}`);
  assert.doesNotMatch(gatesOfMerge(x.r), /^reused/, why);
};
// DEC-049: o reuso só existe sem install configurado; o config do exec traz um, estes testes o esvaziam.
const solo = (over, config = {}) => exec({ cards: [card('E1')], deliverables: ['E1'], config: { install: '', ...config }, over });

test('E99 DEC-049: com install configurado o reuso não é consultado e o postMerge mede', async () => {
  const x = await solo(answered(), { install: 'npm ci' });
  assert.deepEqual(reused(x.labels), []);
  measured(x, 'install configurado');
  const absent = await solo(answered(), { install: undefined });
  assert.deepEqual(reused(absent.labels), ['E1:merge-reuse'], 'sem a chave install o reuso vale');
  assert.deepEqual(mergeGates(absent.labels), []);
});

test('E99 AC1: com a linha conferida o postMerge não mede e registra a árvore e o commit medido', async () => {
  const { r, labels, calls } = await solo(answered());
  assert.deepEqual(mergeGates(labels), []);
  assert.deepEqual(reused(labels), ['E1:merge-reuse']);
  assert.equal(r.results[0].merged, true, r.results[0].error);
  const c = calls.find((x) => x.label === 'E1:merge-reuse');
  // o merge declarado pelo agente é FULL('e1') e a medida do branch é a da re-sincronização
  assert.deepEqual(asked(c.prompt), { repo: '/wt/_integracao', merge: FULL('e1'), validated: FULL('a3'), dir: 'docs/plans/x-E1/' });
  assert.deepEqual({ agentType: c.opts.agentType, model: c.opts.model, effort: c.opts.effort, phase: c.opts.phase, required: c.opts.schema.required },
    { agentType: 'productivity-tools:script-runner', model: 'haiku', effort: 'low', phase: 'Merge', required: ['exit', 'stdout'] });
  assert.ok(labels.indexOf('E1:merge') < labels.indexOf('E1:merge-reuse') && labels.indexOf('E1:merge-reuse') < labels.indexOf('E1:docs1'), labels.join(','));
  const gates = gatesOfMerge(r);
  assert.ok(gates.startsWith(`reused: tree ${TREE_M} = measured ${FULL('a3')}`), gates);
  assert.match(gates, /unit: exit 0, total 10, skipped 0/);
});

test('E99 AC1: sem re-sincronização, o validado é o commit medido e não o do log de revisão', async () => {
  const log = finalLog({ head: LOG_HEAD, files: OWN }, LOG_HEAD);
  const { r, labels, calls } = await solo((l, p) => answered()(l, p) ?? log(l));
  assert.deepEqual(mergeGates(labels), []);
  const a = asked(calls.find((x) => x.label === 'E1:merge-reuse').prompt);
  assert.deepEqual([a.merge, a.validated], [FULL('e1'), FULL('a2')]);
  assert.ok(gatesOfMerge(r).startsWith(`reused: tree ${TREE_M} = measured ${FULL('a2')}`), gatesOfMerge(r));
});

test('E99 AC1: os caminhos de ignored entram no changedFiles da medida reusada, e a base gravada depois os vê', async () => {
  const gates = [GATES[0], { ...GATES[1], ignoreFailuresWhenChanged: { paths: [OWN[0]], failurePrefix: 's:' } }];
  const failing = (head) => gm(head, { exit: 1, failedNames: ['s:a'] });
  const recorded = async (ignored) => {
    const x = await exec({ cards: [card('E1'), card('E2', { deps: ['E1'] })], deliverables: ['E1', 'E2'], config: { gates, install: '' },
      over: (l, p) => {
        if (l === 'preflight') return { ok: true, integrationWorktree: '/wt/_integracao', targetHead: FULL('abc1234'), clean: true, envFacts: 'x', baseline: failing('abc1234') };
        if (/^E1:(re)?gates\d/.test(l)) return failing(/:regates/.test(l) ? 'a3' : 'a2');
        return answered({ ignored })(l, p);
      } });
    assert.deepEqual(mergeGates(x.labels).filter((l) => l.startsWith('E1:')), [], x.labels.join(','));
    const m = x.calls.map((c) => c.label.startsWith('E2:') && /run-record\.mjs" approve "[^"]*" \S+ E2 \S+ \S+ '([^']*)'/.exec(c.prompt)).find(Boolean);
    assert.ok(m, x.r.results.map((y) => y.error).join(' | '));
    return JSON.parse(decodeURIComponent(m[1])).prep.baseline.gates.find((g) => g.name === 'unit');
  };
  const seen = await recorded(OWN);
  assert.deepEqual([seen.exit, seen.failedNames], [0, []]);
  const unseen = await recorded([]);
  assert.deepEqual([unseen.exit, unseen.failedNames], [1, ['s:a']]);
});

test('E99 AC2/C3: qualquer linha que não confere mede como antes', async () => {
  const bad = {
    'exit 1 com reuse false': answered({ reuse: false }, 1),
    'exit 1 com uma linha que reusaria': answered({}, 1),
    'exit 0 com reuse false': answered({ reuse: false }),
    'merge de outro SHA': answered({ merge: FULL('f1') }),
    'validated de outro SHA': answered({ validated: FULL('f2') }),
    'reuse como string': answered({ reuse: 'true' }),
    'mergeTree curto': answered({ mergeTree: 'abc1234' }),
    'mergeTree ausente': answered({ mergeTree: undefined }),
    'validatedTree que não é hex': answered({ validatedTree: 'z'.repeat(40) }),
    'outra ferramenta': answered({ tool: 'roadmap' }),
    'outro comando': answered({ command: 'check' }),
    'ignored com um caminho fora dos dois registros': answered({ ignored: [...OWN, 'src/a.js'] }),
    'ignored que não é lista': answered({ ignored: OWN[0] }),
    'ignored ausente': answered({ ignored: undefined }),
    'stdout que não é JSON': (l) => (l === 'E1:merge-reuse' ? { exit: 0, stdout: 'reuse: true' } : undefined),
    'stdout JSON null': (l) => (l === 'E1:merge-reuse' ? { exit: 0, stdout: 'null' } : undefined),
    'stdout vazio com exit 2': (l) => (l === 'E1:merge-reuse' ? { exit: 2, stdout: '' } : undefined),
    'agente nulo': (l) => (l === 'E1:merge-reuse' ? null : undefined),
  };
  for (const [why, over] of Object.entries(bad)) {
    const x = await solo(over);
    assert.deepEqual(reused(x.labels), ['E1:merge-reuse'], why);
    measured(x, why);
  }
});

test('E99 AC2: reuso recusado e medida vermelha seguem para o merge-fix, com uma só chamada de merge-reuse', async () => {
  const { r, labels } = await solo((l, p) => {
    if (/^E1:merge-gates1/.test(l)) return gm('e1', { exit: 1, failedNames: ['new'] });
    if (l === 'E1:merge-fix') return { status: 'DONE', summary: 's', checks: [] };
    if (l === 'E1:merge-fix-review') return { issues: [], headSha: FULL('e2'), clean: true, commitsInRange: 1 };
    if (/^E1:merge-gates2/.test(l)) return gm('e2');
    return answered({ reuse: false }, 1)(l, p);
  });
  for (const l of [/^E1:merge-gates1/, /^E1:merge-fix$/, /^E1:merge-gates2/]) assert.ok(labels.some((x) => l.test(x)), `${l}: ${labels.join(',')}`);
  assert.deepEqual(reused(labels), ['E1:merge-reuse']);
  assert.equal(r.results[0].merged, true, r.results[0].error);
});

test('E99 C4: um merge com conflitos não consulta o reuso e mede', async () => {
  const x = await solo((l, p) => {
    if (l === 'E1:merge') return { mergeCommit: FULL('e1'), firstParent: 'abc1234', secondParent: 'a3', conflicts: 1, clean: true };
    if (l === 'E1:merge-review') return { issues: [], headSha: FULL('e1'), clean: true, commitsInRange: 1 };
    return answered()(l, p);
  });
  assert.deepEqual(reused(x.labels), []);
  measured(x, 'conflito');
});

test('E99 R2: a retomada finish-merge e o branch já mergeado não consultam o reuso', async () => {
  const resumed = await exec({ cards: [card('E1', { status: 'executando', onTarget: true, mergeFound: true, mergeSha: 'e0' })], deliverables: ['E1'], config: { install: '' }, over: answered() });
  assert.deepEqual(reused(resumed.labels), []);
  measured(resumed, 'finish-merge');
  const merged = await solo((l, p) => (l === 'E1:pre-merge' ? { head: 'abc1234', clean: true, branchHasTarget: true, branchMerged: true }
    : /^E1:merge-gates1/.test(l) ? gm('abc1234') : answered()(l, p))); // nesse caminho a medida espera o HEAD do alvo
  assert.ok(merged.labels.includes('E1:merge-locate') && !merged.labels.includes('E1:merge'), merged.labels.join(','));
  assert.deepEqual(reused(merged.labels), []);
  measured(merged, 'branch já mergeado');
});

// O exec não consegue montar uma medida do branch reprovada contra o piso atual: a função é carregada do fonte.
test('E99 R3: sem medida, sem commit esperado ou com a medida reprovada contra o piso atual, não há reuso', async () => {
  const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'roadmap-release.js'), 'utf8').replace(/\r\n/g, '\n');
  const body = /\n(  const reusedMeasure = async [\s\S]*?\n  \}\n)/.exec(src)[1];
  const { runKey, mergeFloor, allPass, pluginRootOf, artifactPaths } = loadPure();
  const defs = [{ name: 'unit', kind: 'tests' }];
  const AP = artifactPaths('x', 'E1');
  const brM = { headSha: FULL('a3'), clean: true, changedFiles: ['src/a.js', AP.reviews], gates: [res('unit')], log: '' };
  const ask = async ({ out = { brM }, base = { unit: res('unit') }, exp = FULL('e1') } = {}) => {
    let calls = 0;
    const agent = async () => { calls++; return { exit: 0, stdout: JSON.stringify({ tool: 'pre-merge', command: 'reuse', reuse: true, merge: exp, validated: brM.headSha, mergeTree: TREE_M, validatedTree: TREE_V, ignored: [AP.reviews, AP.run] }) }; };
    const env = { out, agent, runPrompt: (c) => c, pluginRoot: pluginRootOf(TOOL_PATH), INTWT: '/wt/_integracao', AP, E: 'E1', S_RUN: {}, runKey, mergeFloor, allPass, BASE: base, GATES: defs, gateSummary };
    const g = await new Function(...Object.keys(env), `${body}\nreturn reusedMeasure`)(...Object.values(env))(exp);
    return { g, calls };
  };
  const ok = await ask();
  assert.equal(ok.calls, 1);
  assert.equal(ok.g.ok, true);
  assert.equal(ok.g.m.headSha, FULL('e1'));
  assert.deepEqual(ok.g.m.changedFiles, ['src/a.js', AP.reviews, AP.run]);
  assert.deepEqual(ok.g.m.gates, brM.gates);
  assert.ok(ok.g.summary.startsWith(`reused: tree ${TREE_M} = measured ${FULL('a3')}`), ok.g.summary);
  assert.equal(brM.headSha, FULL('a3'), 'a medida do branch não é alterada');
  assert.deepEqual(brM.changedFiles, ['src/a.js', AP.reviews]);
  // a base cresceu: a mesma medida já não passa no piso
  assert.ok(!(await ask({ base: { unit: res('unit', { total: 12 }) } })).g);
  assert.ok((await ask({ out: { brM, removedN: { unit: 2 } }, base: { unit: res('unit', { total: 12 }) } })).g.ok, 'o piso desconta os testes removidos verificados');
  assert.ok(!(await ask({ out: { brM: { ...brM, gates: [res('unit', { exit: 1, failedNames: ['new'] })] } } })).g);
  assert.ok(!(await ask({ out: { brM: { ...brM, gates: [] } } })).g);
  for (const missing of [{ out: {} }, { exp: null }, { exp: '' }]) {
    const x = await ask(missing);
    assert.ok(!x.g, JSON.stringify(missing));
    assert.equal(x.calls, 0, JSON.stringify(missing));
  }
});
