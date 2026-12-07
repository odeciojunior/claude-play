import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadReleasePure } from './load-pure.mjs';

const { isHard, nextTier, sameFinding, parseVerifyTag, evidenceGaps, closedBlockers, lastContiguousDone, resumeAction, parseAuthorizeExternal, externalHold, planFingerprint, bindAuthorizations, externalGaps, testFirstGap, tasksFromPlan } = loadReleasePure();
const statuses = { onBranch: 'na-branch', integrated: ['integrada', 'publicada'], blocked: 'bloqueada', discarded: 'descartada' };

test('isHard: no category, defeito and decisao are hard; critical is hard unless a registered environment blocker', () => {
  const blq = new Set(['BLQ-1']);
  assert.equal(isHard({ severity: 'important' }, blq), true);
  assert.equal(isHard({ severity: 'important', category: 'defeito' }, blq), true);
  assert.equal(isHard({ severity: 'important', category: 'decisao' }, blq), true);
  assert.equal(isHard({ severity: 'important', category: 'ambiente' }, blq), false);
  assert.equal(isHard({ severity: 'critical', category: 'ambiente', blq: 'BLQ-1' }, blq), false);
  assert.equal(isHard({ severity: 'critical', category: 'ambiente', blq: 'BLQ-9' }, blq), true);
  assert.equal(isHard({ severity: 'critical', category: 'ambiente' }, blq), true);
});

test('nextTier escalates only on a repeated finding', () => {
  assert.equal(nextTier('sonnet', false), 'sonnet');
  assert.equal(nextTier('haiku', true), 'sonnet');
  assert.equal(nextTier('sonnet', true), 'opus');
  assert.equal(nextTier('opus', true), null);
  assert.equal(nextTier('opus', false), 'opus');
});

test('sameFinding compares file and normalized description of hard issues', () => {
  const prev = [{ severity: 'critical', file: 'a.js', description: 'Null  deref in\n foo' }];
  assert.equal(sameFinding(prev, [{ severity: 'important', file: 'a.js', description: ' null deref IN foo ' }]), true);
  assert.equal(sameFinding(prev, [{ severity: 'important', file: 'b.js', description: 'null deref in foo' }]), false);
  assert.equal(sameFinding(prev, [{ severity: 'important', category: 'ambiente', file: 'a.js', description: 'null deref in foo' }]), false);
  assert.equal(sameFinding([], prev), false);
});

test('parseVerifyTag', () => {
  assert.equal(parseVerifyTag('Given x, then y.'), null);
  assert.deepEqual(parseVerifyTag('Do it. {verify: test; evidence: npm test}'), { kind: 'test', evidence: 'npm test' });
  const t = parseVerifyTag('Do it. {verify: smoke; evidence: node -e "a; b}" && echo {x}}');
  assert.equal(t.kind, 'smoke');
  assert.equal(t.invalid, undefined);
  assert.equal(t.evidence, 'node -e "a; b}" && echo {x}');
  assert.deepEqual(parseVerifyTag('Wait. {verify: blocked BLQ-2; evidence: vendor key}'), { kind: 'blocked', blq: 'BLQ-2', evidence: 'vendor key' });
  assert.equal(parseVerifyTag('x {verify: human; evidence: Ana confirms}').kind, 'human');
  for (const bad of [
    'x {verify: magic; evidence: y}',
    'x {verify: blocked; evidence: y}',
    'x {verify: test BLQ-1; evidence: y}',
    'x {verify: test; evidence: }',
    'x {verify: test; evidence: npm test',
  ]) assert.equal(parseVerifyTag(bad).invalid, true, bad);
});

const tag = (kind, evidence, blq) => ({ kind, evidence, ...(blq ? { blq } : {}) });
test('evidenceGaps: plan must keep the tagged command; extra rows allowed', () => {
  const card = [{ id: 'A1', text: 't', tag: tag('test', 'npm test') }];
  assert.deepEqual(evidenceGaps(card, [{ ac: 'A1', kind: 'test', command: 'npm test' }], new Set()), []);
  assert.deepEqual(evidenceGaps(card, [{ ac: 'A1', kind: 'test', command: 'npm test' }, { ac: 'A1', kind: 'smoke', command: 'curl x' }], new Set()), []);
  const swapped = evidenceGaps(card, [{ ac: 'A1', kind: 'test', command: 'npm run other' }], new Set());
  assert.equal(swapped.length, 1);
  assert.equal(swapped[0].severity, 'critical');
  assert.match(swapped[0].description, /A1/);
});

test('evidenceGaps: untagged card accepts plan row; missing rows, commands and blq are gaps', () => {
  const card = [{ id: 'A1', text: 't', tag: null }, { id: 'A2', text: 'u', tag: null }];
  assert.deepEqual(evidenceGaps(card, [{ ac: 'A1', kind: 'test', command: 'x' }, { ac: 'A2', kind: 'human' }], new Set()), []);
  assert.equal(evidenceGaps(card, [{ ac: 'A1', kind: 'test', command: 'x' }], new Set()).length, 1);
  assert.equal(evidenceGaps(card.slice(0, 1), [{ ac: 'A1', kind: 'smoke' }], new Set()).length, 1);
  assert.equal(evidenceGaps(card.slice(0, 1), [{ ac: 'A1', kind: 'blocked', blq: 'BLQ-3' }], new Set(['BLQ-1'])).length, 1);
  assert.deepEqual(evidenceGaps(card.slice(0, 1), [{ ac: 'A1', kind: 'blocked', blq: 'BLQ-1' }], new Set(['BLQ-1'])), []);
});

test('evidenceGaps: invalid tag and unregistered tagged blq are gaps', () => {
  const rows = [{ ac: 'A1', kind: 'human' }];
  assert.equal(evidenceGaps([{ id: 'A1', text: 't', tag: { invalid: true } }], rows, new Set()).length, 1);
  const g = evidenceGaps([{ id: 'A1', text: 't', tag: tag('blocked', 'k', 'BLQ-7') }], [{ ac: 'A1', kind: 'blocked', blq: 'BLQ-7' }], new Set());
  assert.ok(g.length >= 1);
});

test('lastContiguousDone stops at the first gap', () => {
  const tasks = [{ n: 1 }, { n: 2 }, { n: 3 }, { n: 4 }];
  assert.equal(lastContiguousDone(tasks, {}), 0);
  assert.equal(lastContiguousDone(tasks, { 1: {}, 2: {} }), 2);
  assert.equal(lastContiguousDone(tasks, { 1: {}, 3: {}, 4: {} }), 1);
  assert.equal(lastContiguousDone(tasks, { 1: {}, 2: {}, 3: {}, 4: {} }), 4);
});

test('resumeAction finishes an interrupted merge, even when forced', () => {
  const c = { status: 'em-execucao', mergeFound: true };
  assert.equal(resumeAction(c, statuses, false), 'finish-merge');
  assert.equal(resumeAction(c, statuses, true), 'finish-merge');
  assert.equal(resumeAction({ status: 'integrada', mergeFound: true }, statuses, false), 'run');
  assert.equal(resumeAction({ status: 'planejada', mergeFound: false }, statuses, false), 'run');
});

// ---- plan evidence rows are matched to card criteria by id (tolerant) ----
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const SRC = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'roadmap-release.js'), 'utf8');
const CHILD_SRC = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'release-specplan.js'), 'utf8');
const P2 = loadReleasePure();
const TEXT = 'Given a number, when doubled, then it is even';
const card1 = { id: 'AC1', text: `${TEXT} {verify: test; evidence: npm test}` };

test('matchesCriterion accepts the id, id plus separator and the criterion text with or without the tag', () => {
  const m = P2.matchesCriterion;
  assert.equal(m('AC1', card1), true);
  assert.equal(m(' AC1 ', card1), true);
  assert.equal(m(`AC1: ${TEXT}`, card1), true);
  assert.equal(m(`AC1 - ${TEXT}`, card1), true);
  assert.equal(m(card1.text, card1), true);
  assert.equal(m(TEXT, card1), true);
  assert.equal(m(`  ${TEXT.replace(/ /g, '   ')} `, card1), true);
  assert.equal(m('AC10', card1), false);
  assert.equal(m('AC1x', card1), false);
  assert.equal(m('something unrelated', card1), false);
  assert.equal(m('', card1), false);
  assert.equal(m(undefined, card1), false);
  assert.equal(m('anything', { id: 'AC2', text: '{verify: test; evidence: x}' }), false);
});

test('evidenceGaps and criteriaOpen agree on tolerant ac values', () => {
  for (const ac of ['AC1', `AC1: ${TEXT}`, card1.text]) {
    assert.deepEqual(P2.evidenceGaps([card1], [{ ac, kind: 'test', command: 'x' }], new Set()), [], ac);
  }
  const h = { id: 'AC1', text: `${TEXT} {verify: human; evidence: Ana}`, tag: { kind: 'human', evidence: 'Ana' } };
  assert.deepEqual(P2.criteriaOpen([h], [{ ac: `AC1: ${TEXT}`, kind: 'human' }]), [{ ac: 'AC1', kind: 'human', blq: undefined }]);
  // a tolerant row for a card criterion is not an unmatched row: no duplicate entry
  assert.equal(P2.criteriaOpen([{ id: 'AC1', text: TEXT, tag: null }], [{ ac: `AC1: ${TEXT}`, kind: 'human' }]).length, 1);
  assert.equal(P2.criteriaOpen([{ id: 'AC1', text: TEXT, tag: null }], [{ ac: 'AC1', kind: 'human' }, { ac: `AC1: ${TEXT}`, kind: 'human' }]).length, 1);
});

test('no-evidence gap names the expected id and the ac values the plan returned', () => {
  const g = P2.evidenceGaps([card1], [{ ac: 'AC9', kind: 'test', command: 'x' }, { ac: 'oops', kind: 'test', command: 'y' }], new Set());
  assert.equal(g.length, 1);
  assert.match(g[0].description, /expected ac "AC1"/);
  assert.match(g[0].description, /"AC9"/);
  assert.match(g[0].description, /"oops"/);
  assert.match(P2.evidenceGaps([card1], [], new Set())[0].description, /none/);
});

test('the same no-evidence gap repeats as the same finding while id and received values are unchanged', () => {
  const a = P2.evidenceGaps([card1], [{ ac: 'AC1x', kind: 'test', command: 'x' }], new Set());
  const b = P2.evidenceGaps([card1], [{ ac: 'AC1x', kind: 'test', command: 'other cmd' }], new Set());
  assert.equal(P2.sameFinding(a, b, new Set()), true);
  const c = P2.evidenceGaps([card1], [{ ac: 'AC1y', kind: 'test', command: 'x' }], new Set());
  assert.equal(P2.sameFinding(a, c, new Set()), false);
});

test('contract: the plan comes from the emit, so S_PLAN is gone and the evidence ac is the criterion id; plan author and plan-fix prompts require it', () => {
  for (const text of [SRC, CHILD_SRC]) {
    assert.doesNotMatch(text, /const S_PLAN\b/);
    assert.doesNotMatch(text, /evidenceRowGaps|hideRowGaps|roadmapHeader === false/);
  }
  const rows = P4.evidenceFromPlan({ evidence: [{ ac: 'AC1', kind: 'test', command: 'npm test', external: false }, { ac: 'AC2', kind: 'human' }] });
  assert.deepEqual(rows.map((r) => r.ac), ['AC1', 'AC2']);
  assert.match(CHILD_SRC, /ac of each evidence row is ONLY the criterion id/);
  assert.match(CHILD_SRC, /Fix the plan[\s\S]*?ONLY the criterion id/);
});

test('m3: parseVerifyTag accepts the grammar of the checker and strips backticks around the evidence', () => {
  assert.deepEqual(parseVerifyTag('x {verify: human}'), { kind: 'human', evidence: '' });
  assert.deepEqual(parseVerifyTag('x {verify: blocked BLQ-2}'), { kind: 'blocked', blq: 'BLQ-2', evidence: '' });
  assert.equal(parseVerifyTag('x {verify: test; evidence: `npm test`}').evidence, 'npm test');
  assert.equal(parseVerifyTag('x {verify: test; evidence: echo `a` b}').evidence, 'echo `a` b');
  for (const bad of ['x {verify: test}', 'x {verify: blocked}', 'x {verify: human BLQ-1}', 'x {verify: magic}']) assert.equal(parseVerifyTag(bad).invalid, true, bad);
});

const P3 = loadReleasePure();
test('I1: normalizePlanAc resolves a plan row to the card id, preferring the id over a text match', () => {
  const cards = [{ id: 'AC1', text: 'works' }, { id: 'AC2', text: 'also fast' }];
  const out = P3.normalizePlanAc(cards, [{ ac: 'AC2: works too', kind: 'test' }, { ac: 'AC1: works', kind: 'test' }, { ac: 'also fast', kind: 'test' }, { ac: 'AC9', kind: 'test' }]);
  assert.deepEqual(out.map((p) => p.ac), ['AC2', 'AC1', 'AC2', 'AC9']);
});

test('I1: matchEvidence finds a result by id or position and compares the trimmed command', () => {
  const row = { ac: 'AC1', command: 'npm test' };
  assert.equal(P3.matchEvidence([{ ac: 'AC1', command: ' npm test ', exit: 0 }], row, 0).exit, 0);
  assert.equal(P3.matchEvidence([{ ac: 'AC1: text', command: 'npm test', exit: 3 }], row, 0).exit, 3);
  assert.equal(P3.matchEvidence([{ ac: 'AC1', command: 'other', exit: 0 }], row, 0), undefined);
  assert.equal(P3.matchEvidence([{ ac: 'AC7', command: 'npm test', exit: 0 }, { ac: 'AC8', command: 'x', exit: 0 }], row, 1), undefined);
  assert.equal(P3.matchEvidence([], row, 0), undefined);
});

test('parseAuthorizeExternal accepts the three item shapes and drops duplicates', () => {
  const r = parseAuthorizeExternal(['gate:G3', 'E18:T4', 'checkout:release/x', 'gate:G3']);
  assert.equal(r.items.length, 3);
  assert.equal(r.error, null);
  assert.deepEqual(parseAuthorizeExternal(undefined), { items: [], error: null });
});

test('parseAuthorizeExternal rejects a typo, a leading zero and a non-list', () => {
  for (const bad of [['E18:T04'], ['G3'], 'gate:G3']) {
    const r = parseAuthorizeExternal(bad);
    assert.notEqual(r.error, null);
    assert.deepEqual(r.items, []);
  }
});

test('externalHold: a bare or a matching bound item passes, anything else holds', () => {
  const fp = 'aaaaaaaa';
  assert.equal(externalHold({ n: 4, external: true }, 'E18', ['E18:T4'], fp), null);
  assert.equal(externalHold({ n: 4, external: true }, 'E18', ['E18:T4@aaaaaaaa'], fp), null);
  assert.equal(externalHold({ n: 4, external: true }, 'E18', ['E18:T4@bbbbbbbb'], fp), 'E18:T4@aaaaaaaa');
  assert.equal(externalHold({ n: 5, external: true }, 'E18', ['E18:T4'], fp), 'E18:T5@aaaaaaaa');
  assert.equal(externalHold({ n: 4, external: false }, 'E18', [], fp), null);
  assert.equal(externalHold({ n: 1 }, 'E1', [], fp), 'E1:T1@aaaaaaaa');
});

test('planFingerprint changes when a task changes and ignores key order and spacing', () => {
  const a = [{ n: 1, title: 'a', files: ['x', 'y'] }, { n: 2, title: 'b', files: [] }];
  const same = [{ files: ['y', 'x'], title: ' a ', n: 1 }, { title: 'b', n: 2, files: [] }];
  const fp = planFingerprint(a);
  assert.match(fp, /^[0-9a-f]{8}$/);
  assert.equal(planFingerprint(same), fp);
  assert.notEqual(planFingerprint([{ ...a[0], title: 'c' }, a[1]]), fp);
  assert.notEqual(planFingerprint([{ ...a[0], files: ['x'] }, a[1]]), fp);
  assert.notEqual(planFingerprint([...a, { n: 3, title: 'z', files: [] }]), fp);
});

test('bindAuthorizations binds only the bare items of that deliverable', () => {
  assert.deepEqual(bindAuthorizations(['E1:T2', 'E2:T1', 'gate:x', 'E1:T3@bbbbbbbb'], 'E1', 'aaaaaaaa'),
    ['E1:T2@aaaaaaaa', 'E2:T1', 'gate:x', 'E1:T3@bbbbbbbb']);
});

test('externalGaps flags a missing boolean and a missing dedupe note', () => {
  const g1 = externalGaps([{ n: 2 }]);
  assert.equal(g1.length, 1);
  assert.match(g1[0].description, /boolean/);
  const g2 = externalGaps([{ n: 1, external: true, externalDedupe: '  ' }]);
  assert.equal(g2.length, 1);
  assert.match(g2[0].description, /externalDedupe/);
  assert.equal(externalGaps([{ n: 1, external: true, externalDedupe: 'checks outbox.log first' }, { n: 2, external: false }]).length, 0);
});

const H1 = 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678';
const H2 = '0123456789abcdef0123456789abcdef01234567';
test('planFingerprint depends only on the plan blob when it is present', () => {
  const t = [{ n: 1, title: 'a', files: ['x'], external: true, externalDedupe: 'exactly E4 published' }];
  const fp = planFingerprint(t, H1);
  assert.equal(planFingerprint([{ ...t[0], externalDedupe: "exactly 'E4 published'" }], H1), fp);
  assert.equal(planFingerprint([{ ...t[0], external: false }], H1), fp);
  assert.equal(planFingerprint([{ ...t[0], title: 'other' }], H1), fp);
  assert.equal(planFingerprint([{ ...t[0], files: ['y', 'z'] }], H1), fp);
  assert.notEqual(planFingerprint(t, H2), fp);
});

test('planFingerprint treats a non-hex blob as missing', () => {
  const t = [{ n: 1, title: 'a', files: ['x'], external: true, externalDedupe: 'check outbox' }];
  for (const bad of ['b1', 'HEAD:x.md', 'abc123', 'G'.repeat(40)]) {
    assert.equal(planFingerprint(t, bad), planFingerprint(t, ''));
    assert.notEqual(planFingerprint([{ ...t[0], externalDedupe: 'other' }], bad), planFingerprint(t, bad));
  }
});

test('planFingerprint falls back to the task fields when the blob is empty', () => {
  const t = [{ n: 1, title: 'a', files: ['x'], external: true, externalDedupe: 'check outbox' }];
  for (const empty of [undefined, '', '   ']) {
    const fp = planFingerprint(t, empty);
    assert.notEqual(planFingerprint([{ ...t[0], externalDedupe: 'other check' }], empty), fp);
    assert.notEqual(planFingerprint([{ ...t[0], external: false }], empty), fp);
  }
  assert.notEqual(planFingerprint(t, ''), planFingerprint(t, H1));
});

test('item 8: a test tag is not satisfied by a human plan row that repeats its command', () => {
  const ac = [{ id: 'AC1', text: 'x {verify: test; evidence: npm test -- a}', tag: { kind: 'test', evidence: 'npm test -- a' } }];
  const g = evidenceGaps(ac, [{ ac: 'AC1', kind: 'human', command: 'npm test -- a' }], new Set());
  assert.ok(g.some((x) => /AC1/.test(x.description) && /changed the command bound by the card tag/.test(x.description)));
  assert.deepEqual(evidenceGaps(ac, [{ ac: 'AC1', kind: 'test', command: 'npm test -- a' }], new Set()), []);
});

test('item 14: evidenceGaps no longer reports a closed blocker, closedBlockers does', () => {
  const tg = (blq) => ({ id: 'AC1', text: 't', tag: { kind: 'blocked', evidence: '', blq } });
  const g = evidenceGaps([tg('BLQ-9')], [{ ac: 'AC1', kind: 'blocked', blq: 'BLQ-9' }], new Set(['BLQ-1']));
  assert.ok(!g.some((x) => /tagged blocked without a registered blocker/.test(x.description)));
  assert.deepEqual(closedBlockers([tg('BLQ-9'), { id: 'AC2', text: 't', tag: { kind: 'blocked', evidence: '', blq: 'BLQ-1' } }, tg('BLQ-9')], new Set(['BLQ-1'])), ['BLQ-9']);
});

test('I2: parseAuthorizeExternal accepts criterion items only in the numbered form', () => {
  const P2 = loadReleasePure();
  assert.equal(P2.parseAuthorizeExternal(['E18:AC1', 'E18:AC12@abcd1234']).error, null);
  for (const bad of ['E18:AC0', 'E18:AC1@xyz', 'E18:AC']) assert.ok(P2.parseAuthorizeExternal([bad]).error, bad);
});

test('I2: evidenceHolds holds external and flagless command rows, one item per criterion, and respects bare and bound items', () => {
  const { evidenceHolds } = loadReleasePure();
  const rows = [{ ac: 'AC1', kind: 'smoke', command: 'a', external: true, externalDedupe: 'd' }, { ac: 'AC1', kind: 'smoke', command: 'b', external: true }, { ac: 'AC2', kind: 'test', command: 'c' }, { ac: 'AC3', kind: 'test', command: 'x', external: false }, { ac: 'AC4', kind: 'human' }];
  assert.deepEqual(evidenceHolds(rows, 'E1', [], 'ff').map((h) => [h.item, h.commands]), [['E1:AC1@ff', ['a', 'b']], ['E1:AC2@ff', ['c']]]);
  assert.deepEqual(evidenceHolds(rows, 'E1', ['E1:AC1', 'E1:AC2@ff'], 'ff'), []);
  assert.equal(evidenceHolds(rows, 'E1', ['E1:AC1@00', 'E1:AC2@00'], 'ff').length, 2);
});

test('I2: evidenceExternalGaps rejects a missing flag, an external row with no dedupe and one that names no criterion', () => {
  const { evidenceExternalGaps } = loadReleasePure();
  const cards = [{ id: 'AC1', text: 'w' }];
  const gaps = (r) => evidenceExternalGaps(cards, r).map((g) => g.description).join('|');
  assert.match(gaps([{ ac: 'AC1', kind: 'test', command: 'a' }]), /must declare external/);
  assert.match(gaps([{ ac: 'AC1', kind: 'test', command: 'a', external: true }]), /externalDedupe/);
  assert.match(gaps([{ ac: 'other', kind: 'test', command: 'a', external: true, externalDedupe: 'd' }]), /criterion id/);
  assert.equal(gaps([{ ac: 'AC1', kind: 'test', command: 'a', external: false }, { ac: 'AC1', kind: 'human' }]), '');
});

test('I2: bindAuthorizations binds bare criterion items of that deliverable only', () => {
  const { bindAuthorizations } = loadReleasePure();
  assert.deepEqual(bindAuthorizations(['E1:AC1', 'E10:AC1', 'E1:AC2@aa', 'gate:E1:AC1'], 'E1', 'ff'), ['E1:AC1@ff', 'E10:AC1', 'E1:AC2@aa', 'gate:E1:AC1']);
});

// ---- leva 2, bloco A
const P4 = loadReleasePure();
const acCard = [{ id: 'AC1', text: 'works', tag: null }];
const row = (command, external = true, ac = 'AC1') => ({ ac, kind: 'smoke', command, external, externalDedupe: 'd' });

test('commandKey ignores only one whole wrapper of backticks and the spaces outside it', () => {
  const { commandKey: k } = P4;
  for (const v of ['npm test', '  npm test ', '`npm test`', ' `npm test` ']) assert.equal(k(v), 'npm test', v);
  assert.notEqual(k('grep "a  b" f'), k('grep "a b" f'));
  assert.notEqual(k('npm test -- a'), k('npm test -- b'));
  assert.equal(k('echo "a"'), 'echo "a"');
  assert.notEqual(k('"a" "b"'), k('a b'));
});

test('parseAuthorizeExternal rejects an undefined item', () => {
  const r = P4.parseAuthorizeExternal([undefined]);
  assert.notEqual(r.error, null);
  assert.deepEqual(r.items, []);
});

test('evidenceGaps: a plan row of kind blocked needs a registered blocker', () => {
  const card = [{ id: 'AC1', text: 't', tag: null }];
  assert.deepEqual(evidenceGaps(card, [{ ac: 'AC1', kind: 'blocked', blq: 'BLQ-1' }], new Set(['BLQ-1'])), []);
  for (const blq of ['BLQ-9', undefined]) assert.match(evidenceGaps(card, [{ ac: 'AC1', kind: 'blocked', blq }], new Set(['BLQ-1']))[0].description, /without a registered blocker/);
});

test('fix 1: commandKey keeps apart commands the shell runs differently', () => {
  const { commandKey: k } = P4;
  assert.notEqual(k('curl ok\nrm prod'), k('curl ok rm prod'));
  assert.notEqual(k('curl ok\r\nrm prod'), k('curl ok rm prod'));
  assert.notEqual(k('touch a\\  b'), k('touch a\\ b'));
  assert.notEqual(k('echo \\" "a  b"'), k('echo \\" "a b"'));
});

test('fix round 2: commandKey is exact inside the command', () => {
  const { commandKey: k, evidenceGaps: g } = P4;
  const differ = [['npm   test', 'npm test'], ['npm\ttest', 'npm test'], ['echo "$(echo "a  b")"', 'echo "$(echo "a b")"'], ["echo $'a\\'  b'", "echo $'a\\' b"], ['printf %s a\\ ', 'printf %s a\\'], ['a\u00a0', 'a'], ['a\t', 'a'], ['a\n', 'a']];
  for (const [x, y] of differ) assert.notEqual(k(x), k(y), JSON.stringify([x, y]));
  assert.equal(k('``npm test``'), '``npm test``', 'only one wrapper, and it must wrap the whole value');
  assert.equal(k('"`npm test`"'), '"`npm test`"', 'quotes are part of the command');
  assert.equal(k('`a\\`'), '`a\\`', 'an escaped closing backtick is not a wrapper');
  assert.equal(k('` npm test `'), ' npm test ', 'exact inside the wrapper');
  assert.equal(g([{ id: 'AC1', text: 't', tag: null }], [{ ac: 'AC1', kind: 'smoke', command: '""' }], new Set()).length, 1, 'a wrapper around nothing is no command');
});

const RAN = (x) => ` [already authorized and run in this run: ${x}]`;

test('I1: an item that matches stays, annotated; nothing is ever removed', () => {
  const { annotateAuthorizedHuman: a } = P4;
  const cmd = 'node scripts/notify.mjs';
  const run = [{ item: 'E1:AC3', command: cmd }, { item: 'E1:T2' }];
  const whats = (xs) => a(xs.map((what) => ({ what })), run).map((h) => h.what);
  const raw = 'Operator authorization to run node  scripts/notify.mjs (external)';
  assert.deepEqual(whats([raw]), [raw + RAN(cmd)]);
  assert.deepEqual(whats(['The person must authorize E1:AC3']), ['The person must authorize E1:AC3' + RAN(cmd)]);
  assert.deepEqual(whats(['Approval for E1:T2 is needed']), ['Approval for E1:T2 is needed' + RAN('E1:T2')]);
  const genuine = `Real SMTP credentials and approval to send with ${cmd} (placeholder used)`;
  assert.deepEqual(whats([genuine]), [genuine + RAN(cmd)], 'a genuine need that mentions approval and the command survives whole');
  for (const keep of ['Real API key for node scripts/notify.mjs', 'Authorize E1:AC30', 'Authorization to run node other.mjs', 'real key']) assert.deepEqual(whats([keep]), [keep]);
  assert.deepEqual(a([{ what: 'Authorize E1:AC3' }], []), [{ what: 'Authorize E1:AC3' }]);
  assert.deepEqual(a([{ what: 'Approval for E1:T2', blq: 'BLQ-1', blocking: true }], run), [{ what: 'Approval for E1:T2' + RAN('E1:T2'), blq: 'BLQ-1', blocking: true }], 'the other fields stay');
});

test('I1: annotating twice changes nothing, and the annotated item keeps its dedupe key', () => {
  const { annotateAuthorizedHuman: a, humanKey } = P4;
  const run = [{ item: 'E1:T2' }];
  const once = a([{ what: 'Approval for E1:T2' }], run);
  assert.deepEqual(a(once, run), once);
  assert.equal(humanKey(once[0]), 'Approval for E1:T2');
  assert.equal(humanKey({ what: '  Approval  for E1:T2 ' }), 'Approval for E1:T2');
});

test('minor 1: a request in Portuguese is annotated too', () => {
  const { annotateAuthorizedHuman: a } = P4;
  const cmd = 'node scripts/notify.mjs';
  for (const what of [`Autorização do dono para rodar ${cmd}`, `Aprovação para ${cmd}`, `Permissão de escrita para ${cmd}`]) assert.deepEqual(a([{ what }], [{ item: 'E1:AC3', command: cmd }]), [{ what: what + RAN(cmd) }]);
});

// ---- leva 3, bloco A
test('decision 3: quotes are part of the command', () => {
  const { commandKey: k } = P4;
  for (const v of ['"./my tool"', "'npm test'", '"echo hi"']) assert.equal(k(v), v);
  assert.notEqual(k('"./my tool"'), k('./my tool'));
  assert.notEqual(k('"echo hi"'), k('echo hi'));
});

test('commandKey changes nothing in a multi-line command', () => {
  const { commandKey: k } = P4;
  for (const v of ['cat <<E\nx\nE ', 'cat <<E\nx  ', '  cat <<E\nx\nE', 'a\r\nb ', 'a\n ']) assert.equal(k(v), v, JSON.stringify(v));
  assert.notEqual(k('cat <<E\nx\nE '), k('cat <<E\nx\nE'));
  assert.notEqual(k('cat <<E\nx  '), k('cat <<E\nx'));
  assert.equal(k('`cat <<E\nx\nE `'), 'cat <<E\nx\nE ', 'a whole pair of backticks goes, and nothing else');
});

test('evidenceGaps: a blank command is no command, with or without a wrapper', () => {
  const card = [{ id: 'AC1', text: 't', tag: null }];
  const gaps = (command) => evidenceGaps(card, [{ ac: 'AC1', kind: 'smoke', command }], new Set());
  for (const v of [' ', '   ', '\t', '\n', '` `', '``', '" "', '""', "' '", "''", ' "  " ']) assert.match(gaps(v)[0]?.description || '', /no evidence command/, JSON.stringify(v));
  for (const v of ['npm test', '"./my tool"', '`echo x`']) assert.deepEqual(gaps(v), [], v);
});

test('evidenceGaps: the card tag is compared with the value that is dispatched', () => {
  const card = [{ id: 'AC1', text: 't', tag: { kind: 'smoke', evidence: 'npm x' } }];
  const changed = (command, tag = card) => evidenceGaps(tag, [{ ac: 'AC1', kind: 'smoke', command }], new Set()).some((x) => /changed the command bound by the card tag/.test(x.description));
  for (const v of ['npm x', ' npm x ', '`npm x`']) assert.equal(changed(v), false, JSON.stringify(v));
  for (const v of ['npm x' + String.fromCharCode(160), 'npm x' + String.fromCharCode(9), '"npm x"']) assert.equal(changed(v), true, JSON.stringify(v));
  const tagged = (evidence) => [{ id: 'AC1', text: 't', tag: { kind: 'smoke', evidence } }];
  assert.equal(changed('a\\ ', tagged('a\\')), true);
  assert.equal(changed('cat <<E\nx\nE ', tagged('cat <<E\nx\nE')), true);
});

const ck = (command, exit) => ({ command, output: 'o', exit });
const tfTask = { n: 2, testFirst: true, noCommit: false, files: ['a.js'] };
const stub = { status: 'DONE', summary: 'resumed: task already committed by a previous run; no checks reported, run the task verifications yourself', checks: [] };

test('AC1: testFirstGap fails a test-first task without red before green', () => {
  const bad = [
    [ck('t', 0)],
    [ck('t', 0), ck('t', 1)],
    [ck('t1', 1), ck('t2', 0)],
    [],
  ];
  for (const status of ['DONE', 'DONE_WITH_CONCERNS']) {
    for (const checks of bad) {
      const gap = testFirstGap(tfTask, { status, checks }, false);
      assert.ok(gap && gap.includes('2') && gap.includes(`(${checks.length} checks)`), JSON.stringify(checks));
    }
  }
});

test('AC2: testFirstGap passes resumed, unmarked, no-file and blocked tasks', () => {
  const good = { status: 'DONE', checks: [ck('t', 1), ck('t', 0)] };
  assert.equal(testFirstGap(tfTask, stub, true), '');
  assert.equal(testFirstGap({ ...tfTask, testFirst: { exempt: 'docs' } }, { status: 'DONE', checks: [] }, false), '');
  assert.equal(testFirstGap({ n: 2, noCommit: false, files: ['a.js'] }, { status: 'DONE', checks: [] }, false), '');
  assert.equal(testFirstGap({ ...tfTask, noCommit: true, files: [] }, { status: 'DONE', checks: [] }, false), '');
  for (const status of ['BLOCKED', 'NEEDS_HUMAN']) assert.equal(testFirstGap(tfTask, { status, checks: [] }, false), '');
  assert.equal(testFirstGap(tfTask, good, false), '');
  assert.equal(testFirstGap(tfTask, { status: 'DONE_WITH_CONCERNS', checks: [ck(' node --test x ', 1), ck('node --test x', 0)] }, false), '');
  assert.equal(testFirstGap(tfTask, { status: 'DONE', checks: [ck('a', 0), ck('t', 1), ck('b', 0), ck('`t`', 0)] }, false), '');
});

test('E57: testFirstGap passes an external task that ran its check once, with and without capture', () => {
  const once = { status: 'DONE', checks: [ck('t', 0)] };
  assert.equal(testFirstGap({ ...tfTask, external: true }, once, false), '');
  assert.equal(testFirstGap({ ...tfTask, external: true }, once, false, { noncePrefix: 'p:' }), '');
});

test('tasksFromPlan copies testFirst (true and exempt)', () => {
  const ts = tasksFromPlan({ tasks: [{ n: 1, title: 'a', testFirst: true }, { n: 2, title: 'b', testFirst: { exempt: 'docs' } }, { n: 3, title: 'c' }] });
  assert.equal(ts[0].testFirst, true);
  assert.deepEqual(ts[1].testFirst, { exempt: 'docs' });
  assert.equal(ts[2].testFirst, undefined);
});

test('AC1: the test-first check runs before the first task reviewer and fails without a reviewer', () => {
  const body = SRC.slice(SRC.indexOf('async function runDeliverable('));
  const close = body.indexOf('closeEffect(t, awaitingPerson.includes(t.n), na)');
  const call = body.indexOf('testFirstGap(t, impl, resumed, ');
  const loop = body.indexOf('reviewLoop(`T${t.n}:${kind}`');
  assert.ok(close > 0 && call > close && loop > call, 'order: closeEffect, testFirstGap, reviewLoop');
  const between = body.slice(call, loop);
  assert.match(between, /if \(gap\) return fail\('conteudo'/);
  const ret = between.indexOf("return fail('conteudo'");
  // DEC-056: the only agent call before the failing return is the pairs script-runner.
  const before = between.slice(0, ret);
  assert.equal((before.match(/agent\(/g) || []).length, 1, 'one agent call before the failing return');
  assert.ok(ret > 0 && /script-runner/.test(before) && /pairs/.test(before), 'it is the pairs script-runner');
});

test('AC1: the test-first failure names the start commit to reset to before a rerun', () => {
  const body = SRC.slice(SRC.indexOf('async function runDeliverable('));
  const line = body.split('\n').find(l => l.includes("return fail('conteudo', `${gap}"));
  assert.ok(line, 'fail message built from the gap');
  // HEAD as the <branch> argument rebases a detached HEAD and leaves the branch with the task commit.
  assert.match(line, /rebase --onto \$\{start\} <last task commit> \$\{br\}/);
  assert.doesNotMatch(line, /<last task commit> HEAD/);
  assert.match(line, /keeping the review log/);
  assert.doesNotMatch(line, /reset --hard \$\{start\}/);
  assert.match(line, /\$\{wt\}/);
  assert.ok(body.indexOf('let start =') > 0 && body.indexOf('let start =') < body.indexOf(line), 'start is defined before the failure');
});

test('AC1: with effect or wait marks the test-first failure asks the owner instead of a rebase', () => {
  // "T<n>: external effect completed" and "T<n>: resumed after awaiting person" match the done grep, and an earlier
  // run's wait marks sit inside start..task, so no rebase of the task commits makes a rerun run the check.
  const body = SRC.slice(SRC.indexOf('async function runDeliverable('));
  const line = body.split('\n').find(l => l.includes("return fail('conteudo', `${gap}"));
  const m = line.match(/\$\{(authorizedExt \|\| awaitingPerson\.includes\(t\.n\)) \? `([^`]*)` : `([^`]*)`\}/);
  assert.ok(m, 'the marker cases (closeEffect runs for them) branch away from the rebase');
  assert.match(m[2], /ask the owner/);
  assert.doesNotMatch(m[2], /rebase/);
  assert.match(m[3], /rebase --onto/);
  assert.match(body, /if \(authorizedExt \|\| awaitingPerson\.includes\(t\.n\)\) \{\s*const closed = await closeEffect/);
});

test('testFirstGap: plain identical command string, red then green, is no gap (contract the implementer follows)', () => {
  const checks = [ck('node --test', 1), ck('node --test', 0)];
  for (const status of ['DONE', 'DONE_WITH_CONCERNS']) {
    assert.equal(testFirstGap(tfTask, { status, checks }, false), '');
  }
  const annotated = [ck('node --test (before implementation)', 1), ck('node --test (after implementation)', 0)];
  assert.ok(testFirstGap(tfTask, { status: 'DONE', checks: annotated }, false), 'annotated commands do not match');
});

// ---- E21 T3: findings carry an id; the per-task loop repeats by id ----
test('AC1: sameFinding with byId treats the same id with other wording as a repeat', () => {
  const prev = [{ severity: 'critical', id: 'F1', file: 'a.js', description: 'null deref' }];
  const again = [{ severity: 'critical', id: 'F1', file: 'a.js', description: 'foo may dereference null' }];
  assert.equal(P2.sameFinding(prev, again, new Set(), true), true);
  assert.equal(P2.sameFinding(prev, again, new Set()), false);
  const noId = [{ severity: 'critical', file: 'a.js', description: 'null deref' }];
  assert.equal(P2.sameFinding(noId, [{ severity: 'critical', file: 'a.js', description: ' Null  deref' }], new Set(), true), true);
  assert.equal(P2.sameFinding(noId, [{ severity: 'critical', file: 'a.js', description: 'other' }], new Set(), true), false);
  const other = [{ severity: 'critical', id: 'F2', file: 'a.js', description: 'foo may dereference null' }];
  assert.equal(P2.sameFinding(prev, other, new Set(), true), false);
});

test('AC1: fmt writes the id before the description', () => {
  assert.match(P2.fmt([{ severity: 'critical', category: 'defeito', id: 'F2', file: 'a.js', description: 'x' }]), /\[F2\] x/);
  assert.equal(P2.fmt([{ severity: 'critical', category: 'defeito', file: 'a.js', description: 'x' }]), '1. [critical/defeito] a.js x');
});

test('AC1: runReviewLoop escalates the fixer when a finding returns with the same id and other wording', async () => {
  const run = async byId => {
    const tiers = [];
    let n = 0;
    const mk = d => ({ issues: [{ severity: 'critical', category: 'defeito', id: 'F1', file: 'a.js', description: d }], headSha: 'h', clean: true, commitsInRange: 1 });
    const env = { maxFix: 2, blqIds: new Set(), reviews: [], concerns: [], acceptRisks() {} };
    await P2.runReviewLoop(env, 'T1:spec', async () => mk(n++ === 0 ? 'null deref' : n === 2 ? 'foo may dereference null' : 'third wording'),
      async (iss, k, tier) => { tiers.push(tier); return { status: 'DONE' }; }, r => r.issues, { tier: 'sonnet', reviewModel: 'sonnet', byId });
    return tiers;
  };
  assert.equal((await run(true))[1], 'opus');
  assert.equal((await run(false))[1], 'sonnet');
});

test('AC1: only the per-task reviewLoop of runDeliverable passes byId', () => {
  const body = SRC.slice(SRC.indexOf('async function runDeliverable'));
  const task = body.slice(body.indexOf('reviewLoop(`T${t.n}:${kind}`'));
  assert.match(task.slice(0, task.indexOf('if (loop.halted)')), /byId: true/);
  const stages = CHILD_SRC.slice(CHILD_SRC.indexOf('async function stage()')); // the spec and plan loops live in the child
  for (const [st, text] of [['spec', stages], ['plan', stages], ['final', body], ['delta', body]]) {
    const at = text.indexOf(`reviewLoop('${st}'`);
    assert.ok(at > -1, st);
    assert.doesNotMatch(text.slice(at, at + 3500).split('reviewLoop(')[1] || '', /byId/);
  }
});

// ---- E21 T4: restricted re-review, off by default ----
const rTask = { n: 2, title: 'Parse', tier: 'sonnet' };
const rImpl = { status: 'DONE', summary: 's', checks: [{ command: 'npm test', output: 'ok', exit: 0 }] };
const F = (id, description = 'd') => ({ severity: 'critical', category: 'defeito', id, file: 'a.js', description });
const rCtx = (over = {}) => ({
  base: 'BASE', envFacts: 'x', baseline: 'y', E: 'E9', wt: '/wt/E9', planPath: 'p.md', specPath: 's.md', start: 'abc123', locks: [], round: 2,
  prev: P2.fmt([F('F1', 'null deref')]), was: { iss: [F('F1', 'null deref')], head: 'h1' }, pluginRoot: '/plug', diffPath: '/wt/_tmp/E9-t2-spec2.diff', ...over,
});

const WHOLE_RANGE = 'node "/plug/scripts/review-package.mjs" "/wt/E9" abc123 HEAD "/wt/_tmp/E9-t2-spec2.diff"';

test('AC2: by default a re-review rereads the whole task range', () => {
  for (const taskReview of [undefined, { restricted: false }]) {
    const p = P2.buildTaskReviewPrompt(rCtx({ taskReview }), rTask, 'spec', rImpl);
    assert.ok(p.includes(WHOLE_RANGE), p);
    assert.match(p, /\[F1\] null deref/);
    assert.doesNotMatch(p, /log -p/);
    assert.doesNotMatch(p, /Mode: restricted/);
  }
});

test('AC2: the restricted re-review gets only the open findings and the fix diff', () => {
  const p = P2.buildTaskReviewPrompt(rCtx({ taskReview: { restricted: true } }), rTask, 'spec', rImpl);
  assert.match(p, /Mode: restricted/);
  assert.match(p, /\[F1\] null deref/);
  assert.ok(p.includes('node "/plug/scripts/review-package.mjs" "/wt/E9" h1 HEAD "/wt/_tmp/E9-t2-spec2.diff"'));
  assert.ok(!p.includes(WHOLE_RANGE));
  assert.doesNotMatch(p, /log -p/);
  const noId = P2.buildTaskReviewPrompt(rCtx({ taskReview: { restricted: true }, was: { iss: [F('F1'), { severity: 'critical', category: 'defeito', description: 'no id' }], head: 'h1' } }), rTask, 'spec', rImpl);
  assert.ok(noId.includes(WHOLE_RANGE), noId);
  assert.doesNotMatch(noId, /Mode: restricted/);
  const first = P2.buildTaskReviewPrompt(rCtx({ taskReview: { restricted: true }, prev: null, was: undefined }), rTask, 'spec', rImpl);
  assert.ok(first.includes(WHOLE_RANGE), first);
  assert.ok(!P2.restrictedRound(rCtx({ taskReview: { restricted: true }, was: { iss: [], head: 'h1' } })));
});

test('E130 AC2: after a spec fix the quality round is restricted even with no open finding', () => {
  const after = (iss, prev = null) => rCtx({ taskReview: { restricted: true }, afterSpec: true, prev, was: { iss, head: 'h1' }, diffPath: '/wt/_tmp/E9-t2-quality-restricted1.diff' });
  const range = from => `node "/plug/scripts/review-package.mjs" "/wt/E9" ${from} HEAD "/wt/_tmp/E9-t2-quality-restricted1.diff"`;
  assert.ok(P2.restrictedRound(after([])));
  const p = P2.buildTaskReviewPrompt(after([]), rTask, 'quality', rImpl);
  assert.match(p, /Mode: restricted, quality/);
  assert.ok(p.includes(range('h1')), p);
  assert.ok(!p.includes(range('abc123')), p);
  const mixed = [F('F1'), { severity: 'critical', category: 'defeito', description: 'no id' }];
  assert.ok(!P2.restrictedRound(after(mixed, P2.fmt(mixed))));
  const whole = P2.buildTaskReviewPrompt(after(mixed, P2.fmt(mixed)), rTask, 'quality', rImpl);
  assert.ok(whole.includes(range('abc123')), whole);
  assert.doesNotMatch(whole, /Mode: restricted/);
  assert.deepEqual(P2.taskIssues({ issues: [] }, after([F('F1')], P2.fmt([F('F1')]))).map(i => i.id), ['F1']);
});

test('AC2: taskIssues keeps open and missing verdicts and drops closed ones', () => {
  const on = (...prev) => rCtx({ taskReview: { restricted: true }, was: { iss: prev, head: 'h1' } });
  const prev = [F('F1'), F('F2'), F('F3')];
  const r = { issues: [F('F4', 'new')], verdicts: [{ id: 'F1', open: true }, { id: 'F2', open: false }] };
  assert.deepEqual(P2.taskIssues(r, on(...prev)).map(i => i.id), ['F4', 'F1', 'F3']);
  const again = { issues: [F('F1', 'reworded')], verdicts: [{ id: 'F1', open: true }] };
  assert.deepEqual(P2.taskIssues(again, on(F('F1'))).map(i => i.description), ['reworded']);
  assert.deepEqual(P2.taskIssues({ issues: [] }, on(F('F1'))).map(i => i.id), ['F1']);
  assert.equal(P2.taskIssues(r, rCtx({ taskReview: { restricted: false } })), r.issues);
  assert.equal(P2.taskIssues(r, rCtx({ taskReview: { restricted: true }, was: { iss: [F('F1'), { severity: 'critical', description: 'no id' }], head: 'h1' } })), r.issues);
});

test('AC2: the per-task loop turns the restricted mode on only when taskReview.restricted is true', () => {
  const body = SRC.slice(SRC.indexOf('async function runDeliverable'));
  const loop = body.slice(body.indexOf('reviewLoop(`T${t.n}:${kind}`'));
  const at = loop.slice(0, loop.indexOf('if (loop.halted)'));
  assert.match(at, /taskReview: TR\b/);
  assert.match(at, /taskIssues\(r, /);
  assert.doesNotMatch(SRC, /taskReview\.restricted\)/);
});

// E21 T9: taskReview is normalized once, so the pure functions only see booleans.
test('AC2: taskReview is normalized once in runDeliverable and only true turns a mode on', () => {
  assert.equal((SRC.match(/CFG\.taskReview/g) || []).length, 1);
  assert.equal((SRC.match(/restricted === true/g) || []).length, 1);
  const body = SRC.slice(SRC.indexOf('async function runDeliverable'));
  assert.equal((SRC.match(/single === true/g) || []).length, 0);
  const norm = body.match(/const (tr = CFG\.taskReview \|\| \{\}, TR = \{ restricted: tr\.restricted === true \})(?=\r?\n)/);
  assert.ok(norm, 'one normalization in runDeliverable');
  assert.ok(body.indexOf(norm[0]) < body.indexOf('reviewLoop(`T${t.n}:${kind}`'), 'normalized before the per-task loop');
  const run = taskReview => new Function('CFG', `const ${norm[1]}; return TR`)({ taskReview });
  assert.deepEqual(run(undefined), { restricted: false });
  assert.deepEqual(run({}), { restricted: false });
  assert.deepEqual(run({ restricted: false }), { restricted: false });
  assert.deepEqual(run({ restricted: 'yes' }), { restricted: false });
  assert.deepEqual(run({ restricted: 1 }), { restricted: false });
  assert.deepEqual(run({ restricted: true }), { restricted: true });
  assert.deepEqual(run({ single: 'true' }), { restricted: false });
  assert.deepEqual(run({ single: true }), { restricted: false });
  assert.deepEqual(run({ restricted: true, single: true }), { restricted: true });
});

test('AC2: runReviewLoop hands the next review the previous findings and the measured head', async () => {
  const seen = [];
  let n = 0;
  const env = { maxFix: 2, blqIds: new Set(), reviews: [], concerns: [], acceptRisks() {} };
  await P2.runReviewLoop(env, 'T1:spec', async (round, prev, rm, was) => { seen.push(was); return { issues: n++ === 0 ? [F('F1')] : [], headSha: 'h' + n, clean: true, commitsInRange: 1 }; },
    async () => ({ status: 'DONE' }), r => r.issues, { tier: 'sonnet', byId: true });
  assert.equal(seen[0], undefined);
  assert.deepEqual(seen[1], { iss: [F('F1')], head: 'h1' });
});

// ---- E90 T1: regression against earlier rounds, and no final-fix over a decision ----
const D = (description, over = {}) => ({ severity: 'critical', category: 'defeito', file: 'a.js', description, ...over });
// rounds[i] = the findings of review i + 1; the last entry repeats.
const runRounds = async (rounds, { stage = 'T1:spec', maxFix = 2, ...opt } = {}) => {
  const fixes = [];
  const tiers = [];
  const env = { maxFix, blqIds: new Set(), reviews: [], concerns: [], acceptRisks() {} };
  let n = 0;
  const res = await P2.runReviewLoop(env, stage, async () => ({ issues: rounds[Math.min(n++, rounds.length - 1)], headSha: 'h', clean: true, commitsInRange: 1 }),
    async (iss, k, tier) => { fixes.push(k); tiers.push(tier); return { status: 'DONE' }; }, r => r.issues, { tier: 'sonnet', reviewModel: 'opus', ...opt });
  return { res, fixes, tiers, env, reviewed: n };
};

test('E90 AC1: a finding fixed in an earlier round that returns stops the loop as a regression', async () => {
  for (const maxFix of [2, 3]) {
    const { res, fixes, env, reviewed } = await runRounds([[D('finding A')], [D('finding B')], [D('finding A')], []], { maxFix });
    assert.equal(res.ok, false);
    assert.equal(res.kind, 'conteudo');
    assert.match(res.msg, /^T1:spec: regression after fix 2\b/);
    assert.match(res.msg, /adjust (the )?spec or plan/);
    assert.match(res.msg, /a\.js finding A/);
    assert.doesNotMatch(res.msg, /finding B/);
    assert.deepEqual(fixes, [1, 2]);
    assert.equal(reviewed, 3);
    assert.equal(env.reviews.length, 1);
    assert.deepEqual(env.reviews[0].unresolved, [D('finding A')]);
  }
  const dec = D('finding A', { category: 'decisao' });
  assert.equal((await runRounds([[dec], [D('finding B')], [dec], []])).res.kind, 'decisao');
});

test('E90 C1: with byId the same id with other wording two rounds later is a regression', async () => {
  const rounds = [[D('null deref', { id: 'F1' })], [D('other', { id: 'F2' })], [D('foo may dereference null', { id: 'F1' })], []];
  const on = await runRounds(rounds, { byId: true, maxFix: 3 });
  assert.equal(on.res.ok, false);
  assert.match(on.res.msg, /regression after fix 2\b/);
  assert.match(on.res.msg, /foo may dereference null/);
  assert.deepEqual(on.fixes, [1, 2]);
  const off = await runRounds(rounds, { maxFix: 3 });
  assert.equal(off.res.ok, true);
  assert.deepEqual(off.fixes, [1, 2, 3]);
});

test('E90 AC1: a finding that persists since the previous round keeps the escalation and is not a regression', async () => {
  const { res, tiers } = await runRounds([[D('finding A')]], { tier: 'haiku' });
  assert.deepEqual(tiers, ['haiku', 'sonnet', 'opus']);
  assert.match(res.msg, /reappeared after a fix at opus/);
  assert.doesNotMatch(res.msg, /regression/);
});

test('E90 AC2: with decide a decision finding stops the loop before the fix', async () => {
  const dec = D('ruling R1: spec and code diverge', { category: 'decisao' });
  const first = await runRounds([[D('plain bug'), dec], []], { stage: 'final', decide: true });
  assert.equal(first.res.ok, false);
  assert.equal(first.res.kind, 'decisao');
  assert.match(first.res.msg, /^final\b/);
  assert.match(first.res.msg, /ruling R1: spec and code diverge/);
  assert.doesNotMatch(first.res.msg, /plain bug/);
  assert.deepEqual(first.fixes, []);
  assert.equal(first.reviewed, 1);
  assert.equal(first.env.reviews.length, 1);
  assert.equal(first.env.reviews[0].unresolved.length, 2);
  const later = await runRounds([[D('plain bug')], [dec], []], { stage: 'final', decide: true });
  assert.equal(later.res.kind, 'decisao');
  assert.deepEqual(later.fixes, [1]);
});

test('E90 C2: without decide a decision finding goes to the fix, in a task, spec or final stage', async () => {
  const dec = D('ruling R1: spec and code diverge', { category: 'decisao' });
  for (const stage of ['T1:spec', 'spec', 'final']) {
    const { res, fixes } = await runRounds([[dec], []], { stage });
    assert.equal(res.ok, true, stage);
    assert.deepEqual(fixes, [1], stage);
  }
});

test('E90 AC2: only the final reviewLoop passes decide, off once the owner note cites a DEC id', () => {
  assert.equal((SRC.match(/\bdecide: /g) || []).length, 1);
  const body = SRC.slice(SRC.indexOf('const finalLoop = skipFin'));
  assert.ok(body.slice(0, body.indexOf('if (!finalLoop.ok)')).includes("decide: !(String(noteE || '').match(/\\bDEC-\\d+\\b/g) || []).some(d => KNOWN_DECS.includes(d)) }"));
});

test('E90 AC2: final-reviewer.md classifies a divergence on a ruling or a pending DEC as a critical decision', () => {
  const agent = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'agents', 'final-reviewer.md'), 'utf8').replace(/\r\n/g, '\n');
  const rest = agent.slice(agent.indexOf('\n## Review mode\n') + 1);
  const line = rest.slice(0, rest.indexOf('\n## ')).split('\n').find(l => /diverge/.test(l));
  assert.ok(line, 'the divergence rule is in Review mode');
  for (const re of [/ruling of the spec/, /pending DEC/, /status pending in `decisions\.md`/, /`category: decisao`/, /`severity: critical`/, /citing the id of the ruling or of the DEC/]) assert.match(line, re);
});

test('E90 AC2: final-reviewer.md keeps decisao for a pending DEC only; a kept or in-force one is a defect the fix aligns', () => {
  const agent = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'agents', 'final-reviewer.md'), 'utf8').replace(/\r\n/g, '\n');
  const rest = agent.slice(agent.indexOf('\n## Review mode\n') + 1);
  const line = rest.slice(0, rest.indexOf('\n## ')).split('\n').find(l => /diverge/.test(l));
  assert.ok(line, 'the divergence rule is in Review mode');
  assert.ok(line.includes('The `decisao` classification applies only to a ruling of the spec whose DEC is still pending, or to a pending DEC of the deliverable'), line);
  assert.ok(line.includes("When the owner's instruction keeps the DEC or the ruling, citing its id, or the DEC or ruling is in force, the divergence is `category: defeito` and the fix aligns the code."), line);
});

test('E90 AC1: a new decision finding in the regression round keeps the decision kind', async () => {
  const dec = D('ruling R1: spec and code diverge', { category: 'decisao' });
  const { res } = await runRounds([[D('finding A')], [D('finding B')], [D('finding A'), dec], []]);
  assert.equal(res.ok, false);
  assert.match(res.msg, /regression after fix 2\b/);
  assert.equal(res.kind, 'decisao');
});

// ---- E21 T11: default half of AC3 (spec and quality reviews) ----
test("AC3: by default each task gets the spec and quality reviews on today's model", () => {
  const body = SRC.slice(SRC.indexOf('async function runDeliverable'));
  assert.match(body, /for \(const kind of \['spec', 'quality'\]\)/);
  assert.match(SRC, /const revAgent = \(p, o\) => agent\(p, \{ agentType: 'productivity-tools:task-reviewer'/);
  const loop = body.slice(body.indexOf('reviewLoop(`T${t.n}:${kind}`'));
  const at = loop.slice(0, loop.indexOf('if (loop.halted)'));
  assert.match(at, /revAgent\(/);
  assert.match(at, /model: rvModel \|\| reviewModelFor\(t\)/);
  assert.match(at, /effort: effortFor\(rvModel \|\| reviewModelFor\(t\)\)/);
});

test('E35 AC1: reviewModelFor returns opus by default for every task route', () => {
  const r = (tier, effort, reviewTier) => ({ route: { tier, effort, reviewTier }, external: false });
  for (const t of [r('haiku', 'low', 'sonnet'), r('sonnet', 'medium', 'sonnet'), r('opus', 'medium', 'opus'), { ...r('sonnet', 'medium', 'sonnet'), external: true }, {}, null]) {
    assert.equal(P2.reviewModelFor(t), 'opus');
    assert.equal(P2.effortFor(P2.reviewModelFor(t)), 'medium');
  }
});

// ---- E29 T1: no single review mode ----
test('E29 AC1: taskIssues ignores verdicts and returns the restricted join or r.issues', () => {
  for (const c of [rCtx({}), rCtx({ taskReview: { restricted: false, single: true } })]) {
    const r = { issues: [], spec: 'fail' };
    assert.equal(P2.taskIssues(r, c), r.issues);
  }
});

// ---- E24 T3: single wave of the final review ----
test("AC3: by default the final review has no verification call and today's fix rounds; the single wave has one fix and one re-review", async () => {
  const run = async (opt, maxFix = 2) => {
    const fixes = [];
    const reviews = [];
    const env = { maxFix, blqIds: new Set(), reviews: [], concerns: [], acceptRisks() {} };
    const res = await P2.runReviewLoop(env, 'final', async round => { reviews.push(round); return { issues: [F('F1', ['d1', 'd1', 'd2', 'd3', 'd4'][round - 1])], headSha: 'h', clean: true, commitsInRange: 1 }; },
      async (iss, k, tier) => { fixes.push(k); return { status: 'DONE' }; }, r => r.issues, { tier: 'sonnet', reviewModel: 'opus', ...opt });
    return { res, fixes, reviews };
  };
  const dflt = await run({});
  assert.deepEqual(dflt.fixes, [1, 2, 3]);
  assert.deepEqual(dflt.reviews, [1, 2, 3, 4]);
  const once = await run({ once: true });
  assert.deepEqual(once.fixes, [1]);
  assert.deepEqual(once.reviews, [1, 2]);
  assert.equal(once.res.ok, false);
  assert.match(once.res.msg, /after 1 fixes/);
  const none = await run({ once: true }, 0);
  assert.deepEqual(none.fixes, []);
  assert.deepEqual(none.reviews, [1]);
  const body = SRC.slice(SRC.indexOf("const finalLoop = skipFin"));
  const loop = body.slice(0, body.indexOf('if (!finalLoop.ok)'));
  assert.match(SRC, /const FR = CFG\.finalReview \|\| \{\}/);
  assert.match(loop, /once: FR\.singleWave === true/);
});

// ---- E24 T4: adversarial verification of the final review ----
test('AC1: splitRefuted drops only an explicitly refuted finding and keeps its reason', () => {
  const iss = [F('F1'), F('F2'), F('F3')];
  const v = (...verdicts) => ({ verdicts });
  const ok = { n: 2, refuted: true, reason: 'a.js:9 guards the call' };
  const r = P2.splitRefuted(iss, v({ n: 1, refuted: false, reason: 'confirmed' }, ok));
  assert.deepEqual(r.keep, [iss[0], iss[2]]);
  assert.deepEqual(r.refuted, [{ ...iss[1], reason: 'a.js:9 guards the call' }]);
  assert.deepEqual(P2.splitRefuted(iss, null).keep, iss);
  assert.deepEqual(P2.splitRefuted(iss, null).refuted, []);
  assert.deepEqual(P2.splitRefuted(iss, {}).keep, iss);
  assert.deepEqual(P2.splitRefuted(iss, v({ n: 1, refuted: true, reason: 'x' })).refuted.map(i => i.id), ['F1']);
  assert.deepEqual(P2.splitRefuted(iss, v({ n: 3, refuted: true, reason: 'x' })).refuted.map(i => i.id), ['F3']);
  const fn = SRC.slice(SRC.indexOf('function splitRefuted'), SRC.indexOf('function fmt'));
  assert.doesNotMatch(fn, /\/\/|\/\*|Array\.isArray/);
});

test('AC1: with the adversarial mode a refuted finding gets no fix and is recorded as refuted', async () => {
  const fixes = [];
  const env = { maxFix: 2, blqIds: new Set(), reviews: [], concerns: [], acceptRisks() {} };
  const verdicts = [{ n: 1, refuted: true, reason: 'a.js:3 already guards it' }];
  const res = await P2.runReviewLoop(env, 'final', async round => {
    const r = { issues: [F('F1'), { severity: 'minor', description: 'm' }], headSha: 'h', clean: true, commitsInRange: 1 };
    const bl = P2.blocking(r);
    const s = P2.splitRefuted(bl, { verdicts });
    r.issues = [...r.issues.filter(i => !bl.includes(i)), ...s.keep];
    env.reviews.push({ stage: 'final-verify', round, refuted: s.refuted });
    return r;
  }, async (iss, k) => { fixes.push(k); return { status: 'DONE' }; }, r => P2.blocking(r), { tier: 'sonnet', reviewModel: 'opus' });
  assert.deepEqual(fixes, []);
  assert.equal(res.ok, true);
  const rec = env.reviews.find(x => x.stage === 'final-verify');
  assert.equal(rec.round, 1);
  assert.deepEqual(rec.refuted, [{ ...F('F1'), reason: 'a.js:3 already guards it' }]);
  assert.match(SRC, /const S_VERIFY = \{ type: 'object', properties: \{ verdicts: \{ type: 'array', items: \{ type: 'object', properties: \{ n: INT, refuted: BOOL, reason: STR \} \} \} \}, required: \['verdicts'\] \}/);
  assert.equal(SRC.match(/^const S_VERIFY .*$/m)[0].split('required').length, 2);
  const body = SRC.slice(SRC.indexOf('const finalLoop = skipFin'));
  const loop = body.slice(0, body.indexOf('if (!finalLoop.ok)'));
  assert.match(loop, /bl = blocking\(r\)/);
  assert.match(loop, /if \(FR\.adversarial === true && bl\.length\) \{/);
  assert.equal((loop.match(/\bagent\(/g) || []).length, 2);
  const verify = loop.slice(loop.indexOf('splitRefuted(')).replace(/\r/g, '');
  assert.match(verify, /splitRefuted\(bl, await agent\(`\$\{C\(\)\}\n\nMode: verify\.\n\$\{fmt\(bl\)\}`, \{ label: `\$\{E\}:final-verify-r\$\{round\}`, schema: S_VERIFY, \.\.\.FRA \}\)\)/);
  assert.doesNotMatch(verify.slice(0, verify.indexOf('schema: S_VERIFY')), /Diff/);
  assert.match(loop, /r\.issues = \[\.\.\.r\.issues\.filter\(i => !bl\.includes\(i\)\), \.\.\.s\.keep\]/);
  assert.match(loop, /out\.reviews\.push\(\{ stage: 'final-verify', round, refuted: s\.refuted \}\)/);
  assert.doesNotMatch(loop, /final-verify[^\n]*length|length[^\n]*final-verify/);
});

test('AC2: a confirmed finding or a null verification goes to the fix', async () => {
  const iss = [F('F1'), F('F2')];
  const v = (...verdicts) => ({ verdicts });
  const keepIds = x => P2.splitRefuted(iss, x).keep.map(i => i.id).join();
  assert.equal(keepIds(v({ n: 1, refuted: false, reason: 'confirmed' }, { n: 2, refuted: false, reason: 'confirmed' })), 'F1,F2');
  assert.equal(keepIds(v()), 'F1,F2');
  assert.equal(keepIds(v({ n: 1, refuted: true, reason: 'x' }, { n: 1, refuted: false, reason: 'y' })), 'F1,F2');
  assert.equal(keepIds(v({ n: 1, refuted: true, reason: 'x' }, { n: 1, refuted: true, reason: 'y' })), 'F1,F2');
  assert.equal(keepIds(v({ n: 3, refuted: true, reason: 'x' }, { n: 0, refuted: true, reason: 'x' })), 'F1,F2');
  assert.equal(keepIds(v({ n: 1, refuted: true, reason: '' })), 'F1,F2');
  assert.equal(keepIds(v({ n: 1, refuted: true, reason: '   \n\t' })), 'F1,F2');
  assert.equal(keepIds(v({ n: 1, refuted: true })), 'F1,F2');
  assert.equal(keepIds(v({ n: 1, refuted: 'true', reason: 'x' })), 'F1,F2');
  assert.equal(keepIds(null), 'F1,F2');
  for (const verdicts of [v({ n: 1, refuted: false, reason: 'confirmed' }), null]) {
    const fixed = [];
    const env = { maxFix: 1, blqIds: new Set(), reviews: [], concerns: [], acceptRisks() {} };
    let n = 0;
    await P2.runReviewLoop(env, 'final', async () => {
      const r = { issues: n++ === 0 ? [F('F1')] : [], headSha: 'h', clean: true, commitsInRange: 1 };
      r.issues = P2.splitRefuted(P2.blocking(r), verdicts).keep;
      return r;
    }, async iss => { fixed.push(iss.map(i => i.id).join()); return { status: 'DONE' }; }, r => P2.blocking(r), { tier: 'sonnet', reviewModel: 'opus' });
    assert.deepEqual(fixed, ['F1']);
  }
});

test('E29 AC1: the release, the preflight and the task-reviewer carry no single review', () => {
  const here3 = dirname(fileURLToPath(import.meta.url));
  const pre = readFileSync(join(here3, '..', 'scripts', 'preflight.mjs'), 'utf8');
  const agent = readFileSync(join(here3, '..', '..', '..', 'agents', 'task-reviewer.md'), 'utf8');
  assert.doesNotMatch(SRC, /taskReview\.single|TR\.single|\['review'\]|single review/);
  for (const line of SRC.split(/\r?\n/)) {
    if (/taskReview/.test(line)) assert.doesNotMatch(line, /\.single ===/);
  }
  const hits = pre.match(/taskReview\.single/g) || [];
  assert.equal(hits.length, 1);
  const line = pre.split(/\r?\n/).find(l => l.includes('taskReview.single'));
  assert.ok(line.includes('was removed: the per-task review always runs the spec and quality loops'));
  assert.ok(!agent.includes('single review'));
  assert.ok(!agent.includes("the workflow's single review"));
  assert.ok(!agent.includes('restricted, review'));
  assert.match(SRC.slice(SRC.indexOf('async function runDeliverable')), /for \(const kind of \['spec', 'quality'\]\)/);
});

test('E35 AC1: task-reviewer.md restricts verdicts to restricted and spec/quality to review (S3-24)', () => {
  const here3 = dirname(fileURLToPath(import.meta.url));
  const agent = readFileSync(join(here3, '..', '..', '..', 'agents', 'task-reviewer.md'), 'utf8').replace(/\r\n/g, '\n');
  const section = (heading) => {
    const at = agent.indexOf(`\n## ${heading}\n`);
    assert.ok(at >= 0, `missing ${heading}`);
    const rest = agent.slice(at + 1);
    const next = rest.indexOf('\n## ');
    return next >= 0 ? rest.slice(0, next) : rest;
  };
  assert.match(section('Choosing the mode'), /Return `verdicts` only in `restricted` mode, and `spec` and `quality` only in `review` mode \(omit them in `spec` and `quality` modes\)\./);
  assert.match(section('Restricted mode'), /Return `verdicts` \(only in `restricted` mode\) with `\{ id, open \}`/);
  assert.match(section('Review mode'), /return `spec` and `quality` \(`pass` or `fail`, only in `review` mode\)\./);
});

// ---- E41 T3: the test-first pair is checked by the signed JSON lines of capture.mjs ----
import { spawnSync as spawnCap } from 'node:child_process';
import { mkdtempSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';

const CAPTURE_MJS = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'scripts', 'capture.mjs');
const NONCE_PREFIX = 'ab12cd34:E9:T2:';
const capDir = mkdtempSync(join(tmpdir(), 'tf-capture-'));
{
  const git = spawnCap('git', ['init', '-q', capDir], { encoding: 'utf8' });
  assert.equal(git.status, 0, git.stderr);
}
const marker = join(capDir, 'red.marker');
writeFileSync(join(capDir, 'gen.mjs'), `import { existsSync } from 'node:fs';\nconsole.log('x'.repeat(7200));\nprocess.exit(existsSync(${JSON.stringify(marker)}) ? 1 : 0);\n`);
writeFileSync(join(capDir, 'other.mjs'), `console.log('y'.repeat(7200));\nprocess.exit(0);\n`);
const capRun = (nonce, script) => {
  const r = spawnCap(process.execPath, [CAPTURE_MJS, 'run', '--nonce', nonce, '--task', 'E9-T2', '--cwd', capDir, '--', 'node', script], { encoding: 'utf8' });
  const line = r.stdout.trim();
  return { line, status: r.status, cmd: `node ${script}` };
};
writeFileSync(marker, 'red');
const redRun = capRun(`${NONCE_PREFIX}1`, 'gen.mjs');
rmSync(marker);
const greenRun = capRun(`${NONCE_PREFIX}2`, 'gen.mjs');
const otherRun = capRun(`${NONCE_PREFIX}2`, 'other.mjs');
const outsideRun = capRun('zz99:E9:T2:2', 'gen.mjs');
const asCheck = (r) => ({ command: r.cmd, output: r.line, exit: JSON.parse(r.line).exit });
const capTask = { n: 2, testFirst: true, noCommit: false, files: ['a.js'] };
const capOf = { noncePrefix: NONCE_PREFIX };

test('E41 T3: the capture fixture is real: 7 KB of output, exit 1 then exit 0, one line under the copy limit', () => {
  assert.equal(redRun.status, 1);
  assert.equal(greenRun.status, 0);
  for (const r of [redRun, greenRun]) {
    const o = JSON.parse(r.line);
    assert.ok(o.bytes >= 7000, `bytes ${o.bytes}`);
    assert.ok(Buffer.byteLength(r.line, 'utf8') <= 3500);
    assert.equal(o.tool, 'capture');
  }
});

test('E41 T3: testFirstGap with a noncePrefix accepts a red then green pair of capture lines of 7 KB', () => {
  for (const status of ['DONE', 'DONE_WITH_CONCERNS']) {
    assert.equal(testFirstGap(capTask, { status, checks: [asCheck(redRun), asCheck(greenRun)] }, false, capOf), '');
  }
  // extra checks around the pair do not matter
  assert.equal(testFirstGap(capTask, { status: 'DONE', checks: [ck('git status', 0), asCheck(redRun), asCheck(greenRun)] }, false, capOf), '');
});

test('E41 T3: testFirstGap with a noncePrefix refuses a tampered digest, another command, a nonce outside the prefix, green only and green before red', () => {
  const red = asCheck(redRun), green = asCheck(greenRun);
  const tampered = { ...red, output: JSON.stringify({ ...JSON.parse(red.output), exit: 1, bytes: 1 }) };
  const flipped = { ...green, output: JSON.stringify({ ...JSON.parse(green.output), exit: 0, sha256: '0'.repeat(64) }) };
  const bad = {
    'tampered red': [tampered, green],
    'tampered green': [red, flipped],
    'another command in the second round': [red, asCheck(otherRun)],
    'nonce outside the prefix': [red, asCheck(outsideRun)],
    'green only': [green],
    'red only': [red],
    'green before red': [green, red],
    'plain text outputs': [ck('t', 1), ck('t', 0)],
    'no checks': [],
  };
  for (const [name, checks] of Object.entries(bad)) {
    const gap = testFirstGap(capTask, { status: 'DONE', checks }, false, capOf);
    assert.ok(gap && gap.includes('2') && gap.includes(`(${checks.length} checks)`), `${name}: ${gap}`);
  }
});

test('E41 T3: without the fourth argument testFirstGap keeps the plain rule (R9)', () => {
  assert.equal(testFirstGap(tfTask, { status: 'DONE', checks: [ck('t', 1), ck('t', 0)] }, false), '');
  assert.equal(testFirstGap(tfTask, { status: 'DONE', checks: [ck('t', 1), ck('t', 0)] }, false, undefined), '');
  assert.ok(testFirstGap(tfTask, { status: 'DONE', checks: [ck('t', 0)] }, false));
});

test('E41 T3: the call site passes the nonce prefix of the task', () => {
  const body = SRC.slice(SRC.indexOf('async function runDeliverable('));
  assert.ok(body.includes('testFirstGap(t, impl, resumed, { noncePrefix: `${RUN_TAG}:${E}:T${t.n}:` })'));
});

test('E41 T3: fmtChecks shows path, sha256, exit and the tail of a capture line, and the old text otherwise', () => {
  const { fmtChecks } = loadReleasePure();
  const o = JSON.parse(redRun.line);
  const txt = fmtChecks([asCheck(redRun)]);
  assert.ok(txt.includes('$ node gen.mjs'));
  assert.ok(txt.includes('exit 1'));
  assert.ok(txt.includes(o.path), 'path');
  assert.ok(txt.includes(o.sha256), 'sha256');
  assert.ok(txt.includes('xxxx'), 'tail');
  assert.ok(!txt.includes('"cmdDigest"'), 'the raw line is not repeated');
  assert.equal(fmtChecks([ck('npm test', 1)]), '$ npm test\nexit 1\no');
  assert.equal(fmtChecks([{ command: 'x', output: '{"a":1}', exit: 0 }]), '$ x\nexit 0\n{"a":1}');
  assert.equal(fmtChecks([]), '(no checks reported)');
});

// ---- DEC-054: pairs produced by capture.mjs run --brief ----
const briefRun = (nonce) => {
  const r = spawnCap(process.execPath, [CAPTURE_MJS, 'run', '--brief', '--nonce', nonce, '--task', 'E9-T2', '--cwd', capDir, '--', 'node', 'gen.mjs'], { encoding: 'utf8' });
  return { line: r.stdout.trim(), status: r.status, cmd: 'node gen.mjs' };
};
writeFileSync(marker, 'red');
const briefRed = briefRun(`${NONCE_PREFIX}3`);
rmSync(marker);
const briefGreen = briefRun(`${NONCE_PREFIX}4`);

test('DEC-054: testFirstGap accepts a red/green pair of real --brief lines and refuses a tampered red', () => {
  assert.equal(briefRed.status, 1);
  assert.equal(briefGreen.status, 0);
  assert.equal(JSON.parse(briefRed.line).tail, undefined);
  assert.equal(testFirstGap(capTask, { status: 'DONE', checks: [asCheck(briefRed), asCheck(briefGreen)] }, false, capOf), '');
  const red = asCheck(briefRed);
  const forged = { ...red, output: JSON.stringify({ ...JSON.parse(red.output), exit: 0, bytes: 1 }) };
  const gap = testFirstGap(capTask, { status: 'DONE', checks: [forged, asCheck(briefGreen)] }, false, capOf);
  assert.ok(gap && gap.includes('2'), String(gap));
});

test('DEC-054: fmtChecks tells the reviewer to read the file for a --brief line and keeps the tail otherwise', () => {
  const { fmtChecks } = loadReleasePure();
  const brief = fmtChecks([asCheck(briefRed)]);
  assert.ok(brief.includes('output: read the file at path (Read, offset/limit)'));
  assert.ok(brief.includes(JSON.parse(briefRed.line).path));
  assert.ok(!brief.includes('xxxx'));
  const full = fmtChecks([asCheck(redRun)]);
  assert.ok(full.includes('xxxx') && !full.includes('read the file at path'));
});

test.after(() => { try { rmSync(capDir, { recursive: true, force: true }); } catch { /* ignore */ } });
