import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import {
  readJsonl, requestsOf, toolUsesOf, spanOf, findingsOf, pluginVersionOf, listSessions, listAgents,
} from './transcript-reader.mjs';

const SID = '00000000-0000-4000-8000-000000000001';
const BS = String.fromCharCode(92);

function inTemp(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'tr-'));
  try {
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function put(file, text) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
  return file;
}

const at = (hms) => `2026-01-15T${hms}.000Z`;
const ms = (hms) => Date.parse(at(hms));

const req = (id, hms, usage, { model = 'claude-sonnet-4-5', content = [] } = {}) => ({
  type: 'assistant',
  ...(hms ? { timestamp: at(hms) } : {}),
  message: { id, model, usage, content },
});
const out = (n) => ({ input_tokens: 1, output_tokens: n });
const text = (s) => ({ type: 'text', text: s });
const use = (id, name, input) => ({ type: 'tool_use', id, name, input });
const says = (id, ...content) => req(id, null, out(1), { content });

test('readJsonl skips CRLF endings, a corrupt line and a partial last line', () => {
  inTemp((dir) => {
    const f = put(join(dir, 'x.jsonl'), '{"a":1}\r\nnot json [fab]\r\n\r\n{"b":2}\r\n{"c":');
    assert.deepEqual(readJsonl(f), [{ a: 1 }, { b: 2 }]);
  });
});

test('requestsOf keeps the copy with the largest output and drops synthetic and non-usage lines', () => {
  const r = requestsOf([
    req('msg_fab1', '10:00:00', out(3)),
    req('msg_fab1', '10:00:02', out(9)),
    req('msg_fab1', '10:00:03', out(5)),
    req('msg_fab2', '10:01:00', out(7), { model: '<synthetic>' }),
    { type: 'user', timestamp: at('10:02:00') },
    { type: 'assistant', message: { id: 'msg_fab3' } },
    { type: 'assistant', requestId: 'req_fab4', message: { usage: out(2) } },
    { type: 'assistant', requestId: 'req_fab4', message: { usage: out(4) } },
  ]);
  assert.deepEqual(r.map((x) => [x.t, x.model, x.tokens.output]), [
    [ms('10:00:02'), 'claude-sonnet-4-5', 9],
    [null, null, 4],
  ]);
});

test('requestsOf splits cache writes into 5m and 1h, counting a missing cache_creation as 5m', () => {
  const r = requestsOf([
    req('msg_fab1', '10:00:00', {
      input_tokens: 1,
      cache_creation_input_tokens: 150,
      cache_creation: { ephemeral_5m_input_tokens: 100, ephemeral_1h_input_tokens: 50 },
      cache_read_input_tokens: 7,
      output_tokens: 2,
    }),
    req('msg_fab2', '10:00:01', { cache_creation_input_tokens: 40 }),
  ]);
  assert.deepEqual(r[0].tokens, { input: 1, cacheWrite5m: 100, cacheWrite1h: 50, cacheRead: 7, output: 2 });
  assert.deepEqual(r[1].tokens, { input: 0, cacheWrite5m: 40, cacheWrite1h: 0, cacheRead: 0, output: 0 });
});

test('requestsOf orders by timestamp and leaves requests without one at the end in file order', () => {
  const r = requestsOf([
    req('msg_fab1', null, out(1)),
    req('msg_fab2', '11:00:00', out(2)),
    req('msg_fab3', null, out(3)),
    req('msg_fab4', '10:00:00', out(4)),
  ]);
  assert.deepEqual(r.map((x) => x.tokens.output), [4, 2, 1, 3]);
});

test('toolUsesOf counts each id once and returns only name, model and description', () => {
  const first = use('tu_fab1', 'Agent', { model: 'haiku', description: '[fab] one', prompt: '[fab] secret' });
  const r = toolUsesOf([
    says('msg_fab1', first),
    says('msg_fab1', first, use('tu_fab2', 'Bash', { command: '[fab]' })),
    { type: 'user', message: { content: [use('tu_fab3', 'Read', {})] } },
  ]);
  assert.deepEqual(r, [{ name: 'Agent', model: 'haiku', description: '[fab] one' }, { name: 'Bash' }]);
});

test('spanOf takes the valid timestamps, or null without any', () => {
  const lines = [{ timestamp: at('11:00:00') }, { timestamp: 'nope' }, {}, { timestamp: at('10:00:00') }];
  assert.deepEqual(spanOf(lines), { min: ms('10:00:00'), max: ms('11:00:00') });
  assert.equal(spanOf([{ timestamp: 5 }, {}]), null);
});

test('findingsOf reads the last StructuredOutput and counts unknown severities as other', () => {
  const lines = [
    says('msg_fab1', use('tu_fab1', 'StructuredOutput', { issues: [{ severity: 'critical' }] })),
    says('msg_fab2', use('tu_fab2', 'StructuredOutput', {
      issues: [{ severity: 'important' }, { severity: 'minor' }, { severity: 'minor' }, { severity: 'nit' }, {}],
    })),
    says('msg_fab3', text('[fab] {"issues":[{"severity":"critical"}]}')),
  ];
  assert.deepEqual(findingsOf(lines), { critical: 0, important: 1, minor: 2, other: 2 });
});

test('findingsOf falls back to the last JSON object of the final assistant text', () => {
  const lines = [
    says('msg_fab1', text('[fab] {"issues":[{"severity":"critical"}]}')),
    says('msg_fab2', text('[fab] draft {"issues":[]} then {broken, final:\n'
      + '{"verdict":"[fab] a } brace","issues":[{"severity":"important","where":{"line":1}},{"severity":"nit"}]}\ndone')),
  ];
  assert.deepEqual(findingsOf(lines), { critical: 0, important: 1, minor: 0, other: 1 });
});

test('findingsOf joins the text lines of the final message', () => {
  const lines = [
    says('msg_fab1', text('[fab] {"issues":[{"severity":"minor"}]}')),
    says('msg_fab1', text('[fab] bye')),
  ];
  assert.deepEqual(findingsOf(lines), { critical: 0, important: 0, minor: 1, other: 0 });
});

test('findingsOf is null without a structured return and zero for an empty issues array', () => {
  assert.equal(findingsOf([says('msg_fab1', text('[fab] looks fine'))]), null);
  assert.equal(findingsOf([says('msg_fab1', text('[fab] {"issues":[]}')), says('msg_fab2', text('[fab] {"ok":true}'))]), null);
  assert.equal(findingsOf([says('msg_fab1', use('tu_fab1', 'StructuredOutput', { status: 'DONE' }))]), null);
  assert.equal(findingsOf([]), null);
  assert.deepEqual(findingsOf([says('msg_fab1', use('tu_fab1', 'StructuredOutput', { issues: [] }))]), {
    critical: 0, important: 0, minor: 0, other: 0,
  });
});

const cachePath = (sep, version) => ['', 'fab', 'cache', 'claude-play', 'productivity-tools', version, 'scripts', 'x.mjs'].join(sep);

test('pluginVersionOf returns only the semver from tool_use inputs and system texts', () => {
  const bash = says('msg_fab1', use('tu_fab1', 'Bash', { command: `node ${cachePath('/', '9.8.7')}` }));
  assert.equal(pluginVersionOf([bash]), '9.8.7');
  const nested = says('msg_fab1', use('tu_fab1', 'Workflow', { args: { dirs: [cachePath(BS, '4.5.6')] } }));
  assert.equal(pluginVersionOf([nested]), '4.5.6');
  assert.equal(pluginVersionOf([{ type: 'system', content: `[fab] ${cachePath(BS + BS, '1.2.3')}` }]), '1.2.3');
  const meta = { type: 'user', isMeta: true, message: { content: [text(`[fab] base ${cachePath('/', '7.0.1')}`)] } };
  assert.equal(pluginVersionOf([meta, bash]), '7.0.1');
});

test('pluginVersionOf ignores ordinary user and assistant text', () => {
  const path = `[fab] ${cachePath('/', '9.8.7')}`;
  assert.equal(pluginVersionOf([
    { type: 'user', message: { content: path } },
    { type: 'user', message: { content: [{ type: 'tool_result', content: path }] } },
    says('msg_fab1', text(path)),
    { type: 'system', content: '[fab] productivity-tools/latest' },
  ]), null);
});

test('listSessions and listAgents never serialize the project folder or extra metadata', () => {
  inTemp((root) => {
    const project = join(root, 'fab-secret-proj');
    put(join(project, `${SID}.jsonl`), '');
    const sub = join(project, SID, 'subagents');
    put(join(sub, 'agent-afab01.jsonl'), '');
    put(join(sub, 'agent-afab01.meta.json'), JSON.stringify({ description: '[fab] d', agentType: 'Explore', cwd: 'fab-secret-proj' }));
    put(join(sub, 'agent-afab02.jsonl'), '');
    put(join(sub, 'agent-afab02.meta.json'), '{broken');
    put(join(sub, 'workflows', 'wf_fab01', 'agent-afab03.jsonl'), '');
    put(join(sub, 'workflows', 'other', 'agent-afab04.jsonl'), '');

    const sessions = listSessions(root);
    assert.deepEqual(sessions.map((s) => ({ ...s })), [{ sid: SID }]);
    assert.equal(sessions[0].file, join(project, `${SID}.jsonl`));
    assert.equal(sessions[0].dir, join(project, SID));

    const agents = listAgents(sessions[0].dir);
    assert.deepEqual(agents.map((a) => ({ ...a })), [
      { id: 'agent-afab01', meta: { description: '[fab] d', agentType: 'Explore' }, workflow: false },
      { id: 'agent-afab02', meta: {}, workflow: false },
      { id: 'agent-afab03', meta: {}, workflow: true },
    ]);
    assert.equal(agents[2].file, join(sub, 'workflows', 'wf_fab01', 'agent-afab03.jsonl'));
    assert.doesNotMatch(JSON.stringify({ sessions, agents }), /fab-secret-proj/);
    assert.deepEqual(listSessions(join(root, 'missing')), []);
    assert.deepEqual(listAgents(join(root, 'missing')), []);
  });
});
