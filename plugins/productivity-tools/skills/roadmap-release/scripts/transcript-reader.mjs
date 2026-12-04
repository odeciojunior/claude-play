// Stateless reader of Claude Code transcripts. Returns numbers, tool names, models, timestamps, agent
// metadata and semvers only: never cwd, branch, prompts or message text. The only free text passed on is
// the description of tool_use blocks and of agent metadata, for the caller to decide what to emit.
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
