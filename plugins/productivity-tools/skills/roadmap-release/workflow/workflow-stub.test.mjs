// E119: the workflow() global of the simulated executors behaves as the probe of workflow composition saw the runtime.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeWorkflow } from './fixtures/workflow-stub.mjs';

const NAME = 'productivity-tools:release-specplan';
const runtime = (over = {}) => ({ agent: async () => 'answer', parallel: (ts) => Promise.all(ts.map((t) => t())), phase: () => {}, log: () => {}, budget: { total: null }, ...over });
const child = (body) => `export const meta = { name: 'release-specplan' }\n${body}`;

test('E119 T3: the child text runs with the same agent, parallel, phase, log and budget as the parent', async () => {
  const seen = [];
  const budget = { total: null, spent: () => 7 };
  const wf = makeWorkflow(runtime({
    agent: async (prompt, o) => (seen.push(['agent', prompt, o.label]), 'a'),
    parallel: (ts) => (seen.push(['parallel', ts.length]), Promise.all(ts.map((t) => t()))),
    phase: (p) => seen.push(['phase', p]),
    log: (m) => seen.push(['log', m]),
    budget,
  }), { childSource: child("phase('Spec')\nlog('x')\nconst r = await parallel([() => agent('p', { label: args.label })])\nreturn { r, spent: budget.spent(), name: meta.name }") });
  assert.deepEqual(await wf(NAME, { label: 'E1:spec' }), { r: ['a'], spent: 7, name: 'release-specplan' });
  assert.deepEqual(seen, [['phase', 'Spec'], ['log', 'x'], ['parallel', 1], ['agent', 'p', 'E1:spec']]);
});

test('E119 T3: args and the return cross as copies, and a function does not cross', async () => {
  const answer = { list: [1] };
  const wf = makeWorkflow(runtime({ agent: async () => answer }), { childSource: child("args.list.push(2)\nconst r = await agent('p', {})\nreturn { args, r }") });
  const args = { list: [1] };
  const got = await wf(NAME, args);
  assert.deepEqual(args, { list: [1] });
  assert.deepEqual(got, { args: { list: [1, 2] }, r: { list: [1] } });
  assert.notEqual(got.r, answer);
  await assert.rejects(wf(NAME, { list: [], f: () => 1 }), { name: 'DataCloneError' });
  await assert.rejects(makeWorkflow(runtime(), { childSource: child('return { f: () => 1 }') })(NAME, {}), { name: 'DataCloneError' });
});

test('E119 T3: an unknown name throws without running anything', async () => {
  const wf = makeWorkflow(runtime({ agent: async () => assert.fail('no agent') }));
  for (const name of ['release-specplan', 'productivity-tools:nope']) await assert.rejects(wf(name, {}), new RegExp(`^Error: workflow\\('${name}'\\): no workflow with that name`));
});

test('E119 T3: workflow() called by the child throws the nesting exception', async () => {
  const wf = makeWorkflow(runtime(), { childSource: child(`await workflow('${NAME}', {})`) });
  await assert.rejects(wf(NAME, {}), /^Error: workflow\(\) cannot be called from within a child workflow — nesting is limited to one level/);
});

test('E119 T3: a throw of the child reaches the parent with its message, and a syntax error shows only at the call', async () => {
  await assert.rejects(makeWorkflow(runtime(), { childSource: child("throw new Error('erro do filho: ação')") })(NAME, {}), { message: 'erro do filho: ação' });
  const broken = makeWorkflow(runtime(), { childSource: child('return {') });
  await assert.rejects(broken(NAME, {}), new RegExp(`^Error: workflow\\('${NAME}'\\): SyntaxError: `));
});

test('E119 T3: onCall receives the name, the args sent and the result', async () => {
  const seen = [];
  const wf = makeWorkflow(runtime(), { childSource: child('args.n = 2\nreturn { ok: true }'), onCall: (c) => seen.push(c) });
  await wf(NAME, { n: 1 });
  assert.deepEqual(seen, [{ name: NAME, args: { n: 1 }, result: { ok: true } }]);
});
