import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import {
  readJsonl, requestsOf, toolUsesOf, spanOf, findingsOf, pluginVersionOf, listSessions, listAgents,
  workflowRunsOf, journalOf, timeoutsOf,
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

const calls = (hms, ...content) => req(`msg_${content[0].id}`, hms, out(1), { content });
const answers = (hms, id, toolUseResult, content = '[fab] output') => ({
  type: 'user',
  ...(hms ? { timestamp: at(hms) } : {}),
  message: { content: [{ type: 'tool_result', tool_use_id: id, content }] },
  ...(toolUseResult === undefined ? {} : { toolUseResult }),
});
const note = (id, status, result) => [
  '<task-notification>',
  '<task-id>task_fab</task-id>',
  `<tool-use-id>${id}</tool-use-id>`,
  `<status>${status}</status>`,
  '<summary>[fab] summary</summary>',
  ...(result === undefined ? [] : [`<result>${result}</result>`]),
  '</task-notification>',
].join('\r\n');
const notified = (hms, content) => ({ type: 'user', timestamp: at(hms), message: { content } });
const launched = (runId, workflowName = 'fab-release') => ({ status: 'async_launched', runId, workflowName });

test('E113: workflowRunsOf pairs each launch with its run id and its first end notification', () => {
  const launch = calls('10:00:00', use('tu1', 'Workflow', { name: 'fab' }));
  const elsewhere = note('tu1', 'elsewhere', '{"status":"wrong"}');
  const runs = workflowRunsOf([
    launch,
    { ...launch, timestamp: at('10:00:09') },
    answers('10:00:01', 'tu1', launched('wf_fab1')),
    { type: 'queue-operation', timestamp: at('10:04:00'), content: elsewhere, message: { content: elsewhere } },
    { type: 'attachment', timestamp: at('10:04:01'), message: { content: elsewhere }, attachment: { prompt: elsewhere } },
    notified('10:04:02', `[fab] the text cites ${elsewhere}`),
    notified('10:05:00', `  \r\n${note('tu1', 'completed', '{"status":"needs-operator","results":[]}')}`),
    notified('10:06:00', note('tu1', 'later', '{"status":"later"}')),
  ]);
  assert.deepEqual(runs, [{
    runId: 'wf_fab1',
    workflowName: 'fab-release',
    launchedAt: ms('10:00:00'),
    end: { t: ms('10:05:00'), status: 'completed', result: { status: 'needs-operator', results: [] } },
  }]);
});

test('E113: workflowRunsOf gives a null result without a JSON object and a null end without a notification', () => {
  const lines = [];
  const results = [undefined, '[fab] not json {', '[1,2]', '"text"', 'null'];
  results.forEach((result, i) => {
    lines.push(calls(null, use(`tu${i}`, 'Workflow', {})), answers(null, `tu${i}`, launched(`wf_fab${i}`)));
    lines.push(notified('10:05:00', [text(note(`tu${i}`, 'failed', result))]));
  });
  lines.push(calls('10:10:00', use('tuX', 'Workflow', {})), answers('10:10:01', 'tuX', { runId: 'wf_fabX' }));
  const runs = workflowRunsOf(lines);
  assert.deepEqual(runs.slice(0, 5).map((r) => r.end), results.map(() => ({ t: ms('10:05:00'), status: 'failed', result: null })));
  assert.equal(runs[0].launchedAt, null);
  assert.deepEqual(runs[5], { runId: 'wf_fabX', workflowName: null, launchedAt: ms('10:10:00'), end: null });
});

test('E113: workflowRunsOf leaves out launches without a run id and other tools', () => {
  assert.deepEqual(workflowRunsOf([
    calls('10:00:00', use('tu1', 'Workflow', {})),
    answers('10:00:01', 'tu1', 'Error: [fab] denied'),
    calls('10:00:02', use('tu2', 'Workflow', {})),
    calls('10:00:03', use('tu3', 'Agent', { prompt: '[fab] p' })),
    answers('10:00:04', 'tu3', { status: 'async_launched', agentId: 'afab01' }),
    calls('10:00:05', use('tu4', 'Bash', {})),
    answers('10:00:06', 'tu4', launched('wf_fab4')),
    null,
  ]), []);
});

// The harness keeps the first part of a long result and points to a file with the rest.
const cutAt = (full, kept) => `${full.slice(0, kept)}\n... (truncated ${full.length - kept} chars, full result in /tmp/fab-gone/SECRETPATH.json)`;
const endOf = (result) => workflowRunsOf([
  calls('10:00:00', use('tu1', 'Workflow', {})),
  answers('10:00:01', 'tu1', launched('wf_fab1')),
  notified('10:05:00', note('tu1', 'completed', result)),
])[0].end;
const base = { t: ms('10:05:00'), status: 'completed' };

test('E113 F1: workflowRunsOf recovers the complete top-level values of a cut result', () => {
  const operatorActions = [{ kind: 'gate', what: '[fab] a "quoted" ] } \\ text', deliverable: 'E1' }];
  const results = [{ id: 'E1', failKind: 'defect' }];
  const full = JSON.stringify({ status: 'needs-operator', mode: 'run', total: 3, operatorActions, results, resumeArgs: { notes: 'z'.repeat(9000) } });
  assert.deepEqual(endOf(cutAt(full, 8000)), { ...base, result: { status: 'needs-operator', operatorActions, results }, truncated: true });
  // cut inside results, then inside operatorActions: a cut value is left out
  assert.deepEqual(endOf(cutAt(full, full.indexOf('"failKind"'))), { ...base, result: { status: 'needs-operator', operatorActions }, truncated: true });
  assert.deepEqual(endOf(cutAt(full, full.indexOf('"deliverable"'))), { ...base, result: { status: 'needs-operator' }, truncated: true });
  assert.doesNotMatch(JSON.stringify(endOf(cutAt(full, 8000))), /SECRETPATH/);
});

test('E113 F1: workflowRunsOf keeps a null result without a complete status or without the truncation mark', () => {
  const full = JSON.stringify({ status: 'needs-operator', results: [] });
  assert.deepEqual(endOf(cutAt(full, full.indexOf('operator'))), { ...base, result: null });
  assert.deepEqual(endOf(cutAt('[1,2,3]', 4)), { ...base, result: null });
  assert.deepEqual(endOf(full.slice(0, 30)), { ...base, result: null });
});

test('E113: journalOf lists started and finished agents without prompts or results', () => {
  inTemp((dir) => {
    const f = put(join(dir, 'journal.jsonl'), [
      JSON.stringify({ type: 'started', agentId: 'afab01', key: 'k1', label: 'impl:E1', phase: 'Implement', prompt: '[fab] SECRETPROMPT' }),
      '{"type":"started","agentId":"afab',
      'null',
      JSON.stringify({ type: 'started', agentId: 'afab02' }),
      JSON.stringify({ type: 'result', agentId: 'afab01', result: { note: '[fab] SECRETRESULT' } }),
      JSON.stringify({ type: 'log', agentId: 'afab03' }),
    ].join('\r\n'));
    const journal = journalOf(f);
    assert.deepEqual(journal, {
      started: [{ agentId: 'afab01', label: 'impl:E1', phase: 'Implement' }, { agentId: 'afab02', label: null, phase: null }],
      finished: ['afab01'],
    });
    assert.doesNotMatch(JSON.stringify(journal), /SECRET/);
    assert.deepEqual(journalOf(join(dir, 'missing.jsonl')), { started: [], finished: [] });
  });
});

test('E113: timeoutsOf reads only Bash answers with a numeric timedOutAfterMs', () => {
  const bash = calls('10:00:00', use('tu1', 'Bash', { command: '[fab] SECRETCOMMAND', description: '[fab] slow', timeout: 5000 }));
  const found = timeoutsOf([
    bash,
    bash,
    answers('10:00:05', 'tu1', { timedOutAfterMs: 5000, stdout: '[fab] SECRETOUTPUT' }),
    calls(null, use('tu2', 'Bash', { command: '[fab] c' })),
    answers(null, 'tu2', { timedOutAfterMs: 120000 }),
    calls('10:01:00', use('tu3', 'Bash', { description: '[fab] cites it' })),
    answers('10:01:01', 'tu3', { stdout: '[fab] timed out after 5s' }, '[fab] Command timed out'),
    calls('10:02:00', use('tu4', 'Bash', {})),
    answers('10:02:01', 'tu4', { timedOutAfterMs: '5000' }),
    calls('10:03:00', use('tu5', 'Read', {})),
    answers('10:03:01', 'tu5', { timedOutAfterMs: 1 }),
    calls('10:04:00', use('tu6', 'Bash', {})),
  ]);
  assert.deepEqual(found, [
    { t: ms('10:00:00'), description: '[fab] slow', timeoutMs: 5000, afterMs: 5000 },
    { t: null, description: null, timeoutMs: null, afterMs: 120000 },
  ]);
});
