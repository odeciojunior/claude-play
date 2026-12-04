// Stateless reader of Claude Code transcripts. Returns numbers, tool names, models, timestamps, agent
// metadata and semvers: never cwd, branch, prompts or message text. The free text passed on is the
// description of tool_use blocks and of agent metadata, and the structured fields of the Workflow result
// (workflow name, notification status and result object) and of its journal (agent ids, label, phase),
// for the caller to decide what to emit.
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';

export function readJsonl(file) {
  const out = [];
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue;
    try {
      out.push(JSON.parse(line));
    } catch {
      // partial or corrupt line: skip
    }
  }
  return out;
}

const timeOf = (line) => {
  const t = typeof line?.timestamp === 'string' ? Date.parse(line.timestamp) : NaN;
  return Number.isNaN(t) ? null : t;
};

// Without usage.cache_creation, the whole cache_creation_input_tokens counts as a 5-minute write.
function tokensOf(usage) {
  const cc = usage.cache_creation;
  return {
    input: usage.input_tokens ?? 0,
    cacheWrite5m: cc ? (cc.ephemeral_5m_input_tokens ?? 0) : (usage.cache_creation_input_tokens ?? 0),
    cacheWrite1h: cc ? (cc.ephemeral_1h_input_tokens ?? 0) : 0,
    cacheRead: usage.cache_read_input_tokens ?? 0,
    output: usage.output_tokens ?? 0,
  };
}

// One request per message.id (else requestId); the copy with the largest output_tokens wins.
// Ordered by timestamp; requests without one keep the file order at the end.
export function requestsOf(lines) {
  const byKey = new Map();
  let anon = 0;
  for (const o of lines) {
    if (o?.type !== 'assistant' || !o.message?.usage) continue;
    if (o.message.model === '<synthetic>') continue;
    const key = o.message.id ?? o.requestId ?? `anon-${anon++}`;
    const prev = byKey.get(key);
    if (!prev || (o.message.usage.output_tokens ?? 0) > (prev.message.usage.output_tokens ?? 0)) byKey.set(key, o);
  }
  return [...byKey.values()]
    .map((o) => ({ t: timeOf(o), model: o.message.model ?? null, tokens: tokensOf(o.message.usage) }))
    .sort((a, b) => (a.t === null || b.t === null ? (a.t === null) - (b.t === null) : a.t - b.t));
}

const blocksOf = (o) => (Array.isArray(o?.message?.content) ? o.message.content : []);

// Each tool_use counts once, even when its message was streamed into several lines.
function toolBlocks(lines) {
  const byId = new Map();
  for (const o of lines) {
    if (o?.type !== 'assistant') continue;
    for (const b of blocksOf(o)) {
      if (b?.type !== 'tool_use') continue;
      const id = b.id ?? `${o.message.id ?? o.requestId}:${byId.size}`;
      if (!byId.has(id)) byId.set(id, b);
    }
  }
  return [...byId.values()];
}

export function toolUsesOf(lines) {
  return toolBlocks(lines).map((b) => {
    const use = { name: b.name };
    if (typeof b.input?.model === 'string') use.model = b.input.model;
    if (typeof b.input?.description === 'string') use.description = b.input.description;
    return use;
  });
}

export function spanOf(lines) {
  let span = null;
  for (const o of lines) {
    const t = timeOf(o);
    if (t === null) continue;
    span = span ? { min: Math.min(span.min, t), max: Math.max(span.max, t) } : { min: t, max: t };
  }
  return span;
}

function textsOf(content) {
  if (typeof content === 'string') return [content];
  if (!Array.isArray(content)) return [];
  return content.filter((b) => b?.type === 'text' && typeof b.text === 'string').map((b) => b.text);
}

// Text of the last assistant message that has any; its blocks may be spread over several lines.
function finalText(lines) {
  const said = lines.filter((o) => o?.type === 'assistant' && textsOf(o.message?.content).some((t) => t.trim()));
  const last = said.at(-1);
  if (!last) return '';
  const id = last.message.id ?? last.requestId;
  const same = id === undefined ? [last] : said.filter((o) => (o.message.id ?? o.requestId) === id);
  return same.flatMap((o) => textsOf(o.message.content)).join('\n');
}

// Index of the brace closing the one at start, skipping braces inside strings; -1 when it never closes.
function closingBrace(text, start) {
  let depth = 0;
  let quoted = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '\\') i++;
      else if (c === '"') quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return i;
  }
  return -1;
}

// Last JSON object written in a free text; objects nested in another one do not count on their own.
function lastObject(text) {
  let found = null;
  for (let i = text.indexOf('{'); i !== -1; i = text.indexOf('{', i + 1)) {
    const end = closingBrace(text, i);
    if (end === -1) continue;
    try {
      found = JSON.parse(text.slice(i, end + 1));
      i = end;
    } catch {
      // not JSON: try the next brace
    }
  }
  return found;
}

// Findings of the agent's last structured return, counted by severity; null when there is none.
export function findingsOf(lines) {
  const structured = toolBlocks(lines).filter((b) => b.name === 'StructuredOutput').at(-1);
  const result = structured ? structured.input : lastObject(finalText(lines));
  if (!Array.isArray(result?.issues)) return null;
  const counts = { critical: 0, important: 0, minor: 0, other: 0 };
  for (const issue of result.issues) {
    const severity = String(issue?.severity ?? '').toLowerCase();
    counts[['critical', 'important', 'minor'].includes(severity) ? severity : 'other'] += 1;
  }
  return counts;
}

const PLUGIN_VERSION = /productivity-tools[\\/]+(\d+\.\d+\.\d+)(?!\.?\d)/;

function stringsIn(value, acc = []) {
  if (typeof value === 'string') acc.push(value);
  else if (value && typeof value === 'object') for (const v of Object.values(value)) stringsIn(v, acc);
  return acc;
}

// Texts written by the system or sent to tools; what the person or the model wrote as prose does not count.
function systemTexts(o) {
  if (o?.type === 'assistant') return blocksOf(o).filter((b) => b?.type === 'tool_use').flatMap((b) => stringsIn(b.input));
  if (o?.type === 'system') return [...textsOf(o.content), ...textsOf(o.message?.content)];
  if (o?.type === 'user' && o.isMeta) return textsOf(o.message?.content);
  return [];
}

export function pluginVersionOf(lines) {
  for (const o of lines) {
    for (const s of systemTexts(o)) {
      const m = PLUGIN_VERSION.exec(s);
      if (m) return m[1];
    }
  }
  return null;
}

const dirs = (p) => (existsSync(p) ? readdirSync(p).filter((n) => statSync(join(p, n)).isDirectory()) : []);
const files = (p, re) => (existsSync(p) ? readdirSync(p).filter((n) => re.test(n)) : []);

// Paths hold the project folder name: they travel as non-enumerable properties, outside any serialization.
const withPaths = (item, paths) => {
  for (const [key, value] of Object.entries(paths)) Object.defineProperty(item, key, { value });
  return item;
};

export function listSessions(root) {
  const out = [];
  for (const project of dirs(root)) {
    for (const f of files(join(root, project), /\.jsonl$/)) {
      const sid = f.replace(/\.jsonl$/, '');
      out.push(withPaths({ sid }, { file: join(root, project, f), dir: join(root, project, sid) }));
    }
  }
  return out;
}

function metaOf(file) {
  const meta = {};
  if (!existsSync(file)) return meta;
  try {
    const raw = JSON.parse(readFileSync(file, 'utf8'));
    for (const key of ['description', 'agentType']) if (typeof raw?.[key] === 'string') meta[key] = raw[key];
  } catch {
    // unreadable metadata: the agent still counts
  }
  return meta;
}

export function listAgents(sessionDir) {
  const sub = join(sessionDir, 'subagents');
  const out = [];
  const add = (dir, workflow) => {
    for (const f of files(dir, /^agent-.*\.jsonl$/)) {
      const id = f.replace(/\.jsonl$/, '');
      out.push(withPaths({ id, meta: metaOf(join(dir, `${id}.meta.json`)), workflow }, { file: join(dir, f) }));
    }
  };
  add(sub, false);
  const wfRoot = join(sub, 'workflows');
  for (const wf of dirs(wfRoot).filter((n) => n.startsWith('wf_'))) add(join(wfRoot, wf), true);
  return out;
}

const stringOr = (value) => (typeof value === 'string' ? value : null);

// Each tool_use of one tool, with the time of its first line and the structured answer of the harness.
function answeredCalls(lines, name) {
  const times = new Map();
  const answers = new Map();
  for (const o of lines) {
    for (const b of blocksOf(o)) {
      if (o.type === 'assistant' && b?.type === 'tool_use' && !times.has(b.id)) times.set(b.id, timeOf(o));
      if (o.type === 'user' && b?.type === 'tool_result' && !answers.has(b.tool_use_id)) answers.set(b.tool_use_id, o.toolUseResult);
    }
  }
  return toolBlocks(lines)
    .filter((b) => b.name === name)
    .map((b) => ({ id: b.id, input: b.input, t: times.get(b.id) ?? null, answer: answers.get(b.id) }));
}

function jsonObject(text) {
  try {
    const value = JSON.parse(text);
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

// The harness cuts a long <result> and appends this mark, followed by the path of a file with the rest.
const TRUNCATED = /\r?\n\.\.\. \(truncated \d+ chars, full result in /g;

// Index of the last character of the JSON value starting at start; -1 when the text ends before it does.
function valueEnd(text, start) {
  const first = text[start];
  if (first !== '"' && first !== '{' && first !== '[') {
    const rest = text.slice(start).search(/[,}]/);
    return rest <= 0 ? -1 : start + rest - 1;
  }
  let depth = 0;
  let quoted = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '\\') i++;
      else if (c === '"') {
        quoted = false;
        if (depth === 0) return i;
      }
    } else if (c === '"') quoted = true;
    else if (c === '{' || c === '[') depth++;
    else if ((c === '}' || c === ']') && --depth === 0) return i;
  }
  return -1;
}

// Top-level members of an object cut short, up to the first value that is not whole.
function wholeMembers(text) {
  const members = {};
  const key = /\s*[{,]\s*("(?:[^"\\]|\\.)*")\s*:\s*/y;
  for (let m = key.exec(text); m; m = key.exec(text)) {
    const end = valueEnd(text, key.lastIndex);
    if (end === -1) break;
    try {
      members[JSON.parse(m[1])] = JSON.parse(text.slice(key.lastIndex, end + 1));
    } catch {
      break;
    }
    key.lastIndex = end + 1;
  }
  return members;
}

// What can be trusted of a cut result: its status and, when whole, the operator actions and results.
// null without the mark or without a whole status. The path after the mark is never read.
function recoveredResult(text) {
  const mark = [...text.matchAll(TRUNCATED)].at(-1);
  if (!mark) return null;
  const members = wholeMembers(text.slice(0, mark.index));
  if (typeof members.status !== 'string') return null;
  const result = { status: members.status };
  for (const name of ['operatorActions', 'results']) if (Array.isArray(members[name])) result[name] = members[name];
  return result;
}

function resultOf(text) {
  const whole = jsonObject(text);
  if (whole) return { result: whole };
  const kept = recoveredResult(text);
  return kept ? { result: kept, truncated: true } : { result: null };
}

// First <task-notification> per tool use id. Only user messages that start with the mark count: the same
// text is repeated in other line types and may be quoted inside prose.
function notificationsOf(lines) {
  const byId = new Map();
  for (const o of lines) {
    if (o?.type !== 'user') continue;
    for (const raw of textsOf(o.message?.content)) {
      const text = raw.trimStart();
      if (!text.startsWith('<task-notification>')) continue;
      const open = text.indexOf('<result>');
      const close = text.lastIndexOf('</result>');
      // the marks are read outside the result, whose text is free
      const marks = open === -1 || close < open ? text : text.slice(0, open) + text.slice(close);
      const id = /<tool-use-id>([^<]*)<\/tool-use-id>/.exec(marks)?.[1].trim();
      if (!id || byId.has(id)) continue;
      byId.set(id, {
        t: timeOf(o),
        status: /<status>([^<]*)<\/status>/.exec(marks)?.[1].trim() ?? null,
        ...(open === -1 || close < open ? { result: null } : resultOf(text.slice(open + '<result>'.length, close))),
      });
    }
  }
  return byId;
}

// Workflow launches of the main session that got a run id, each with its end notification or null.
// An end whose result was recovered from a cut text also carries truncated: true.
export function workflowRunsOf(lines) {
  const ends = notificationsOf(lines);
  return answeredCalls(lines, 'Workflow')
    .filter((c) => typeof c.answer?.runId === 'string')
    .map((c) => ({ runId: c.answer.runId, workflowName: stringOr(c.answer.workflowName), launchedAt: c.t, end: ends.get(c.id) ?? null }));
}

// Started and finished agents of a workflow journal; what the agents returned stays in the file.
export function journalOf(file) {
  const journal = { started: [], finished: [] };
  if (!existsSync(file)) return journal;
  for (const o of readJsonl(file)) {
    if (typeof o?.agentId !== 'string') continue;
    if (o.type === 'started') journal.started.push({ agentId: o.agentId, label: stringOr(o.label), phase: stringOr(o.phase) });
    else if (o.type === 'result') journal.finished.push(o.agentId);
  }
  return journal;
}

// Bash commands the harness cut by timeout, told by the structured answer and never by the output text.
export function timeoutsOf(lines) {
  return answeredCalls(lines, 'Bash')
    .filter((c) => typeof c.answer?.timedOutAfterMs === 'number')
    .map((c) => ({
      t: c.t,
      description: stringOr(c.input?.description),
      timeoutMs: typeof c.input?.timeout === 'number' ? c.input.timeout : null,
      afterMs: c.answer.timedOutAfterMs,
    }));
}
