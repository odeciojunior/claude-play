// Simulated executor of the release workflow, shared by flow.test.mjs and prompts.test.mjs.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadReleasePure } from '../load-pure.mjs';
import { makeWorkflow } from './workflow-stub.mjs';
import { canon, fnv1a, sliceEnvelopes, MAX_COPY_BYTES, utf8Length, commandDigest } from '../../../../lib/plan-digest.mjs';
import { planDigest as libPlanDigest } from '../../../../lib/plan-digest.mjs';
import { route as libRoute } from '../../../../lib/routing.mjs';
import { truthDivergences, buildRead } from '../../scripts/verify-run.mjs';

export const SRC = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'roadmap-release.js'), 'utf8').replace('export const meta', 'const meta');
export const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const parent = new AsyncFunction('args', 'agent', 'parallel', 'phase', 'log', 'budget', 'workflow', SRC);
const runWith = (workflowOpts, args, agent, parallel, phase, log, budget) => parent(args, agent, parallel, phase, log, budget, makeWorkflow({ agent, parallel, phase, log, budget }, workflowOpts));
export const run = (args, agent, parallel, phase, log, budget) => runWith(undefined, args, agent, parallel, phase, log, budget);

export const B1 = '3f2a9c1d8e7b6a5f4c3d2e1f0a9b8c7d6e5f4a3b';
export const B2 = '9e8d7c6b5a4f3e2d1c0b9a8f7e6d5c4b3a2f1e0d';
export const SB = '5b1e0c9a8d7f6e5d4c3b2a1f0e9d8c7b6a5f4e3d'; // the spec blob of the recorded run and of the spec load
export const GATES = [{ name: 'lint', cmd: 'npm run lint', kind: 'exit' }, { name: 'unit', cmd: 'npm test', kind: 'tests', needsLock: 'db' }];
export const gm = (head, over = {}) => ({ headSha: head.padEnd(40, '0'), clean: true, changedFiles: ['src/a.js'], log: '', gates: [{ name: 'lint', ran: true, exit: 0 }, { name: 'unit', ran: true, exit: 0, total: 10, skipped: 0, failedNames: [], ...over }] });
export const FULL = (s) => s.padEnd(40, '0');
export const card = (id, extra = {}) => ({ id, deps: [], reqs: ['R1'], status: 'pronta', onTarget: false, mergeFound: false, critical: false, acceptance: [{ id: 'AC1', text: 'works' }], ...extra });

// The Workflow runtime's resume cache: an agent() call is keyed on (prompt, opts, previous key); while every call so far
// matched, a completed call returns its journaled result without running; the first miss and every call after it run live.
// start(killAt, ranFirst) begins one invocation; killAt (a label or a RegExp) is where the process dies: that call never finishes
// (with ranFirst it runs, so its side effects happen, but its result is never journaled) and later calls never run.
export function makeJournal() {
  const results = new Map();
  return {
    start(killAt, ranFirst = false) {
      let prev = '', live = false, dead = false;
      const cached = [];
      return {
        cached,
        call: async (prompt, o, run) => {
          if (dead) throw new Error('process killed');
          const key = createHash('sha256').update(JSON.stringify([prev, prompt, o])).digest('hex');
          prev = key;
          if (!live && results.has(key)) { cached.push(o.label); return structuredClone(results.get(key)); } // a copy, as the runtime's serialized journal gives: the workflow edits what it receives
          live = true;
          if (killAt instanceof RegExp ? killAt.test(o.label) : o.label === killAt) { if (ranFirst) await run(); dead = true; throw new Error('process killed'); }
          const v = await run();
          if (!dead) results.set(key, structuredClone(v));
          return v;
        },
      };
    },
  };
}

// The JSON of `spec-tool emit` for the card of E (acceptance copied from the card the way the tool derives it).
export const PURE_X = loadReleasePure();
export const TOOL_PATH = '/p/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs';
export function specEmitOf(E, { acceptance, rulings = [], needsPerson = [], removedTests }) {
  const items = acceptance.map((a) => {
    const t = PURE_X.parseVerifyTag(a.text);
    const at = String(a.text).lastIndexOf('{verify:');
    const bare = at === -1 ? String(a.text).trim() : String(a.text).slice(0, at).trim();
    return { id: a.id, text: a.text, verify: t && !t.invalid ? { kind: t.kind, blq: t.blq || null, evidence: t.evidence } : null, textWithoutTag: bare };
  });
  return JSON.stringify({ tool: 'spec-tool', schema: 'spec/1', path: 'x', data: { id: E, title: 't', mode: 'unattended', acceptance: items, rulings, needsPerson, externalEffects: [], edgeCases: [], ...(removedTests ? { removedTests } : {}) } });
}
// ---- E8 T6: an old transcribed plan ({ planBlob, ac, tasks: [{ n, title, tier, reviewTier, files, needsLock, external, externalDedupe, noCommit }] }) becomes the plan-tool emit the plan load returns.
export const OLD_DEFAULT_PLAN = { planPath: 'docs/p.md', planBlob: B1, roadmapHeader: true, ac: [{ ac: 'AC1', kind: 'test', command: 'npm test -- a', external: false }], tasks: [{ n: 1, title: 't', tier: 'sonnet', external: false }] };
// A score whose recalculated route has the old tier (and reviewTier) for the task's files, found by search over the lib route.
export function scoreFor(t) {
  const files = { create: [], modify: t.files || [], test: [] };
  const wantTier = ['haiku', 'sonnet', 'opus'].includes(t.tier) ? t.tier : 'sonnet';
  const wantReview = t.reviewTier === 'opus' || wantTier === 'opus' ? 'opus' : 'sonnet';
  const wantEffort = wantTier === 'haiku' ? 'low' : 'medium';
  let fallback = null;
  for (let a = 0; a < 3; a++) for (let r = 0; r < 3; r++) for (let b = 0; b < 3; b++) for (let v = 0; v < 3; v++) {
    const score = { ambiguity: a, reasoning: r, blast: b, verifiability: v };
    const got = libRoute({ score, files, external: t.external === true }, { hasDependents: false });
    if (got.tier !== wantTier) continue;
    if (got.reviewTier === wantReview && got.effort === wantEffort) return score;
    if (!fallback && got.reviewTier === wantReview) fallback = score;
  }
  return fallback || { ambiguity: 1, reasoning: 1, blast: 1, verifiability: 0 };
}
export function planLoadOf(old, E, over = {}) {
  const tasks = old.tasks.map((t) => ({
    n: t.n, title: t.title, files: { create: [], modify: t.files || [], test: [] }, locks: t.needsLock || [], external: t.external,
    externalDedupe: t.externalDedupe === undefined ? null : t.externalDedupe, noCommit: t.noCommit === true, deps: [], score: scoreFor(t),
  }));
  const evidence = (old.ac || []).map((a) => ({ ac: a.ac, kind: a.kind, command: a.command === undefined ? null : a.command, testRef: a.testRef === undefined ? null : a.testRef, blq: a.blq === undefined ? null : a.blq, external: a.external, externalDedupe: a.externalDedupe === undefined ? null : a.externalDedupe }));
  const emit = planEmitOf({ id: E, roadmap: 'docs/plans/roadmap-x/', tasks, evidence, removedTests: old.removedTests });
  return { checkExit: 0, checkStdout: '{}', emitExit: 0, emitStdout: JSON.stringify(emit), blob: old.planBlob, head: 'a1', clean: true, ...over };
}

export const np = (o) => ({ id: 'P1', blocking: false, ...o });
export const specLoadOk = (E, o) => ({ checkExit: 0, checkStdout: '{}', emitExit: 0, emitStdout: specEmitOf(E, o), clean: true, head: 'a1', blob: SB });
export const ruling = (o) => ({ id: 'R1', decision: 'Use X.', alternative: 'Y', costIfWrong: 'low', reversible: true, scope: 'local', contradicts: null, ...o });
export const specWith = (o, E = 'E1', acceptance = [{ id: 'AC1', text: 'works' }]) => (l) => (/:spec-load\d$/.test(l) ? specLoadOk(E, { acceptance, ...o }) : undefined);
// What the tracker CLI answers to an add-decision it has already seen (same text, same deliverable): the same id, existing: true.
// With --act the key is deliverable and act: another command rewrites the row while pending and gets a new id once ratified.
export const seenDecisions = new Map();
const actCommands = new Map();  // key -> last command written under an act
// E46: a value as shq writes it, quoted (with the '\'' idiom) or one token without spaces. SHQ_VALUE keeps it in the group that matched (1 quoted, 2 bare); SHQ_SKIP only passes over it.
export const SHQ_VALUE = String.raw`(?:'((?:[^']|'\\'')*)'|([^\s']+))`;
export const SHQ_SKIP = String.raw`(?:'(?:[^']|'\\'')*'|[^\s']+)`;
export const shqValue = (text, flag) => { const m = new RegExp(`${flag} ${SHQ_VALUE}`).exec(text); return m ? m[1] ?? m[2] : undefined; };
// Decisions the owner ratified between runs: pending-decisions no longer lists them, add-decision still answers existing: true.
export const ratifiedDecisions = new Set();
// Answers of the record stage as the CLI would give them: the commands come from the numbered lines of the prompt.
export const cliJson = (over = {}) => JSON.stringify({ tool: 'roadmap', summary: { exitCode: 0 }, errors: [], warnings: [], changed: [], result: {}, ...over });
// E10 T6: the status write goes through `verify-run.mjs group <payload>` (a script-runner call) and the final check through `verify-run.mjs check <payload>`;
// the payload is encodeURIComponent(JSON) in ONE argument. promptCommands reads the steps of the decoded group payload (the commands of docs and of the re-read stay numbered lines).
export const verifyArg = (prompt, mode) => { const m = new RegExp(`verify-run\\.mjs" ${mode} (\\S+)`).exec(prompt); return m ? JSON.parse(decodeURIComponent(m[1])) : null; };
export const promptCommands = (prompt) => { const g = verifyArg(prompt, 'group'); return g ? g.steps : [...prompt.matchAll(/^\d+\. (node ".*)$/gm)].map((m) => m[1]); };
// The prompt with the group payload replaced by its decoded steps, numbered the way the old record prompt listed them.
export const plain = (prompt) => prompt.replace(/(verify-run\.mjs" read )(\S+)/, (_, a, b) => a + '<read payload of ' + JSON.parse(decodeURIComponent(b)).deliverable + '>').replace(/(verify-run\.mjs" group )(\S+)/, (_, a) => a + '\n' + promptCommands(prompt).map((c, i) => `${i + 1}. ${c}`).join('\n'));
export const signedOut = (o) => JSON.stringify({ ...o, digest: fnv1a(JSON.stringify(canon(o))) });
// What verify-run.mjs group prints for the commands the agent ran ({ exit, stdout } each): it stops at the first exit other than 0.
export function groupStdout(prompt, results, nonce = verifyArg(prompt, 'group').nonce) {
  const steps = [];
  let stopped = null;
  for (const r of results) { steps.push({ n: steps.length + 1, exit: r.exit, out: r.stdout }); if (r.exit !== 0) { stopped = { n: steps.length, exit: r.exit }; break; } }
  return signedOut({ tool: 'verify-run', mode: 'group', nonce, steps, stopped, commit: true, head: 'abc1234' });
}
// What verify-run.mjs check prints: the divergences come from truthDivergences over the payload, as the script computes them.
export const TRUTH_OK = { targetHead: 'm2', clean: true, lastGoodReachable: true, mergedIds: ['E1'], claims: [{ id: 'E1', commit: 'e1', reachable: true }] };
export function checkStdout(prompt, truth = TRUTH_OK) {
  const p = verifyArg(prompt, 'check');
  const divergences = truthDivergences(truth, p.reported, p.claims, p.target, p.lastGood, p.integBroken);
  return signedOut({ tool: 'verify-run', mode: 'check', nonce: p.nonce, ok: divergences.length === 0, divergences, truth });
}
export const reportOf = (prompt, truth) => ({ report: 'REPORT', truthStdout: verifyArg(prompt, 'check') ? checkStdout(prompt, truth) : '' });
// E41 B2: the stdout of slice k of text as the script prints it (a slice out of range is the script's refusal).
export const sliceStdout = (head, text, k) => { const envs = sliceEnvelopes(head, text); return JSON.stringify(k < envs.length ? envs[k] : { tool: head.tool, error: `slice ${k} does not exist` }); };
export const sliceNo = (prompt) => Number((/ --slice (\d+)/.exec(prompt) || [0, '0'])[1]);
// What verify-run.mjs read prints for the raw stdouts of the five commands ({ status, brief, pendingDecisions, head, porcelain }): the reduction is the script's own, printed as the slice of the payload.
export const readOf = (p, raw) => {
  const o = (stdout) => ({ exit: 0, stdout: String(stdout == null ? '' : stdout) });
  return buildRead({ status: o(raw.status), brief: o(raw.brief), pending: o(raw.pendingDecisions), head: o(raw.head), porcelain: o(raw.porcelain) }, p.deliverable);
};
export const readStdout = (prompt, raw) => { const p = verifyArg(prompt, 'read'); return sliceStdout({ tool: 'verify-run', mode: 'read', nonce: p.nonce }, JSON.stringify(canon(readOf(p, raw))), p.slice === undefined ? 0 : p.slice); };
export const isRead = (l) => /(:status-.*-read|:docs-read\d|:docs-base-read)(-slice\d+)?(-retry\d)?$/.test(l);
export function makeRecordMock(cardsOf) {
  const st = {};
  let decN = 900;
  const init = (E) => {
    if (st[E]) return st[E];
    const cell = (cardsOf().find((c) => c.id === E) || {}).status || '';
    const labelled = /:/.test(cell);
    const m = /code:\s*([^;(]*)/.exec(cell);
    return (st[E] = { label: labelled ? 'code' : '', word: labelled ? (m ? m[1].trim() : '') : cell.replace(/\s*\(.*$/, ''), note: '', decisionIds: [] });
  };
  return {
    state: st,
    run(prompt, E) {
      const x = init(E);
      const runs = promptCommands(prompt).map((command) => {
        const verb = /^node "[^"]*" (\S+)/.exec(command)[1];
        let over = {};
        if (verb === 'set-status') x.word = shqValue(command, `set-status ${SHQ_SKIP} ${SHQ_SKIP}`);
        if (verb === 'block-open') { x.word = 'blocked'; x.note = 'BLQ-9'; over = { result: { id: 'BLQ-9' }, changed: ['state.md'] }; }
        if (verb === 'add-decision') {
          const act = shqValue(command, '--act');
          const key = E + '|' + (act ? '--act ' + act : command);
          const seen = seenDecisions.get(key);
          const same = !act || actCommands.get(key) === command;
          if (seen && (same || !ratifiedDecisions.has(seen))) over = { result: { id: seen, existing: true }, changed: same ? [] : ['decisions.md'] };
          else { const id = 'DEC-' + decN++; seenDecisions.set(key, id); x.decisionIds.push(id); over = { result: { id, existing: false }, changed: ['decisions.md'] }; }
          if (act) actCommands.set(key, command);
        }
        return { command, exit: 0, stdout: cliJson(over) };
      });
      return { runs };
    },
    read(E) {
      const x = init(E);
      return {
        status: cliJson({ result: { panel: [{ id: E, segments: [{ label: x.label, word: x.word, note: x.note }] }] } }),
        brief: cliJson({ result: { checker: { errors: 0, warnings: 0, stale: false } } }),
        pendingDecisions: cliJson({ result: { decisions: [...new Set([...x.decisionIds, ...seenDecisions.values()])].filter((id) => !ratifiedDecisions.has(id)).map((id) => ({ id })) } }),
        head: 'abc1234',
        porcelain: '',
      };
    },
  };
}

// E10 T5: the discovery is the stdout of `preflight.mjs discover`, signed the way the script signs it (canon/fnv1a of lib/plan-digest.mjs) over { nonce, data }.
export const discStdout = (nonce, data) => JSON.stringify({ tool: 'release-discovery', nonce, digest: fnv1a(JSON.stringify(canon({ nonce, data }))), data });
export const nonceOf = (prompt) => shqValue(prompt, '--nonce');
// E41 B2: the discovery is read in signed slices (discover --slice k); discSlices is the stdout of the slice the prompt asks for.
export const discSlices = (prompt, data) => sliceStdout({ tool: 'release-discovery', command: 'discover', nonce: nonceOf(prompt) }, JSON.stringify(canon(data)), sliceNo(prompt));
export const isDisc = (l) => /^discovery(-redo)?(-slice\d+)?(-retry\d)?$/.test(l);

// E41 B2 T2: a measure answered without capture gets, per gate, the JSON line capture.mjs would print: the nonce (by index), the task and the command (shq undone) are read in the capture lines of the prompt.
export const CAP_LINE = /^\s*node "[^"]*\/capture\.mjs" run --nonce (\S+) --task (\S+)( --tests)? --cwd .* --bash ('(?:[^']|'\\'')*'|[^\s']+)\s*$/gm;
export const unshq = (q) => (q.startsWith("'") ? q.slice(1, -1).split("'\\''").join("'") : q);
export function captureLine(l, def, g) {
  const base = { tool: 'capture', nonce: l.nonce, task: l.task, cmdDigest: commandDigest({ bash: l.bash }), exit: g.exit, bytes: 0, sha256: '0', lines: 0, path: 'p', stderrBytes: 0, stderrSha256: '0', stderrPath: 'q', tail: '', tailCut: 0 };
  const extract = l.tests ? { format: Number.isInteger(g.total) ? 'node-tap' : 'unknown', exit: g.exit, total: Number.isInteger(g.total) ? g.total : null, pass: null, fail: null, skipped: Number.isInteger(g.skipped) ? g.skipped : 0, failedNames: g.failedNames || [], failedNamesCut: 0 } : undefined;
  return signedOut(extract ? { ...base, extract } : base);
}
export function withCapture(prompt, m, gatesCfg) {
  if (!m || !Array.isArray(m.gates) || m.gates.some((g) => g && g.capture !== undefined)) return m;
  const lines = [...prompt.matchAll(CAP_LINE)].map((x) => ({ nonce: x[1], task: x[2], tests: !!x[3], bash: unshq(x[4]) }));
  const gates = [];
  for (const l of lines) {
    const def = gatesCfg.find((d) => d.cmd === l.bash);
    const g = def && m.gates.find((x) => x && x.name === def.name);
    if (g && g.ran !== false) gates.push({ ...g, capture: captureLine(l, def, g) });
  }
  return { ...m, gates };
}
// E143: an evidence result answered without the capture key gets the signed line of the capture line of the prompt with the same command (same position when two share it).
export function withEvidenceCapture(prompt, v) {
  const lines = [...prompt.matchAll(CAP_LINE)].map((x) => ({ nonce: x[1], task: x[2], bash: unshq(x[4]) }));
  const results = v.results.map((r, i) => {
    if (!r || 'capture' in r) return r;
    const same = (l) => !!l && l.bash.trim() === String(r.command).trim();
    const l = same(lines[i]) ? lines[i] : lines.find(same);
    return l ? { ...r, capture: captureLine(l, null, { exit: r.exit }) } : r;
  });
  return { ...v, results };
}
// E43: a read-back prompt hands the script-runner `capture.mjs line`; by default the script refuses it with the nonce and the task asked.
export const LINE_CMD = /capture\.mjs" line --nonce (\S+) --task (\S+) --cwd /;
export function lineRefusal(prompt) {
  const [, nonce, task] = LINE_CMD.exec(prompt);
  return { exit: 1, stdout: JSON.stringify({ tool: 'capture', command: 'line', nonce, task, error: `no signed line with this nonce in pt-evidence/${task}` }) };
}
// E41 B2 T4 / E125: each attempt of the spec and plan loads is one `<tool> load` by capture.mjs run (a cut output is read by capture.mjs slice). A test answers
// the label (spec-load<k>, plan-load<k>) with the old load answer { checkExit, checkStdout, emitExit, emitStdout, blob, head, clean }; loadJson makes from it
// the line load prints, and the answers of the label (the JSON line of capture.mjs) and of its -slice<j> labels (the slice envelopes) carry that text.
export const LOAD_LABEL = /^(E\d+:(?:spec|plan)-load\d)(-slice\d+)?(-retry\d)?$/;
export function loadJson(label, t) {
  const out = (s) => { try { return JSON.parse(s); } catch { return null; } };
  return JSON.stringify({ tool: /:spec-load/.test(label) ? 'spec-tool' : 'plan-tool', command: 'load', path: 'x', check: { exit: t.checkExit, out: out(t.checkStdout) }, emit: { exit: t.emitExit, out: out(t.emitStdout), errors: [] }, blob: t.blob || '', head: t.head ?? '', porcelain: { exit: 0, bytes: t.clean === false ? 4 : 0 } });
}
// The fields of the line capture.mjs run prints for the `-- <argv>` command read in the prompt, whose stdout (kept in file) was text.
function runBase(prompt, text, file) {
  const m = /capture\.mjs" run --nonce (\S+) --task (\S+) --cwd (?:'[^']*'|\S+) -- (.*)$/m.exec(prompt);
  const argv = [...m[3].matchAll(new RegExp(SHQ_VALUE, 'g'))].map((x) => (x[1] ?? x[2]).split("'\\''").join("'"));
  return { tool: 'capture', nonce: m[1], task: m[2], cmdDigest: commandDigest({ argv }), exit: 0, bytes: utf8Length(text), sha256: createHash('sha256').update(text, 'utf8').digest('hex'), lines: text.split('\n').length, path: `/wt/pt-evidence/${m[2]}/${file}`, stderrBytes: 0, stderrSha256: '0', stderrPath: 'q' };
}
export function loadAnswer(prompt, label, t) {
  const text = loadJson(label, t);
  const base = runBase(prompt, text, 'load.txt');
  const whole = signedOut({ ...base, tail: text, tailCut: 0 });
  return { exit: 0, stdout: utf8Length(whole) <= MAX_COPY_BYTES ? whole : signedOut({ ...base, tail: '', tailCut: base.lines }) };
}
// E125: what preflight-recheck copies, the capture line of `preflight.mjs recheck` with the target at tip: ok only when --expect is that head.
// over changes the JSON the script prints; line changes the capture line before it is signed.
export function recheckAnswer(prompt, { tip = FULL('abc1234'), over = {}, line = {} } = {}) {
  const expect = shqValue(prompt, '--expect');
  const ok = expect === tip;
  const text = `${JSON.stringify({ tool: 'release-preflight', command: 'recheck', ok, targetHead: tip, clean: true, merging: false, why: ok ? '' : `HEAD is ${tip}, expected ${expect}`, ...over })}\n`;
  return { exit: 0, stdout: signedOut({ ...runBase(prompt, text, 'recheck.txt'), tail: text, tailCut: 0, ...line }) };
}
export function loadSlice(prompt, label, t) {
  return { exit: 0, stdout: sliceStdout({ tool: 'capture', command: 'slice', nonce: / --nonce (\S+)/.exec(prompt)[1] }, loadJson(label, t), sliceNo(prompt)) };
}
// Logical time (E120 R5): each call waits one tick. The first pending call schedules a setImmediate, which runs once every call that can go out has gone out:
// it advances the counter and ends all the pending calls, in the order they came in. ticks lists { label, tick } in the order the calls end (labels repeat). No clock.
function makeClock() {
  const ticks = [];
  let now = 0;
  const pending = [];
  const pump = () => {
    now++;
    for (const { label, end } of pending.splice(0)) { ticks.push({ label, tick: now }); end(); }
  };
  return { ticks, wait: (label) => new Promise((end) => { if (!pending.length) setImmediate(pump); pending.push({ label, end }); }) };
}
// over(label, prompt, opts) may return a value (including null) to override the default answer.
// latency: true makes every live call take one tick of logical time and adds ticks to the result; a call answered by the journal does not wait.
export async function exec({ cards, over, deliverables, config = {}, args = {}, discOver = {}, budget = { total: null }, journal = null, workflowOpts, latency = false }) {
  const clock = latency ? makeClock() : null;
  const calls = [];
  const planOf = {};
  const recMock = makeRecordMock(() => (typeof cards === 'function' ? cards() : cards));
  const agent = (prompt, o) => (journal ? journal.call(prompt, o, () => liveAgent(prompt, o)) : liveAgent(prompt, o));
  // E8 T6: a test still answers the plan author (and the plan fixer) with the old transcribed plan; the plan load then returns the plan-tool emit of that plan.
  const liveAgent = async (prompt, o) => {
    if (clock) await clock.wait(o.label);
    let v = await answerOf(prompt, o);
    const gatesCfg = config.gates || GATES;
    if (v && typeof v === 'object' && Array.isArray(v.gates)) v = withCapture(prompt, v, gatesCfg);
    else if (v && typeof v === 'object' && o.label === 'preflight' && v.baseline && !v.recorded) v = { ...v, baseline: withCapture(prompt, v.baseline, gatesCfg) };
    // E122: setup and sync always carry the signed output of run-record key; an answer that names none gets one with no record.
    if (/:(setup|sync)$/.test(o.label) && v && typeof v === 'object' && !('record' in v)) v = { ...v, record: signedOut({ recorded: null, spec: SB, plan: B1, tree: 't1', version: '9.9.9' }) };
    const id = (/^(E\d+):/.exec(o.label) || [])[1];
    if (/:plan(-fix\d+)?$/.test(o.label) && v && typeof v === 'object' && Array.isArray(v.tasks) && v.tasks.length) { planOf[id] = v; return 'plan written'; }
    // The workflow only trusts a full 40-hex headSha on an evidence measure; the fixtures name short commits.
    if (v && typeof v === 'object' && Array.isArray(v.results) && typeof v.headSha === 'string') return { ...withEvidenceCapture(prompt, v), headSha: v.headSha.padEnd(40, '0') };
    return v;
  };
  const loads = new Map();
  const answerOf = async (prompt, o) => {
    const lm = LOAD_LABEL.exec(o.label);
    if (lm && lm[2]) {
      const t = loads.get(lm[1]);
      if (!t) throw new Error('unmocked load step ' + o.label);
      calls.push({ label: o.label, prompt, opts: o }); // every answered call counts, the derived load slices too
      return loadSlice(prompt, lm[1], t);
    }
    const v = await answerRaw(prompt, o);
    const shaped = lm && v && typeof v === 'object' && Number.isInteger(v.checkExit) && Number.isInteger(v.emitExit);
    if (!shaped) return v;
    loads.set(lm[1], v);
    return loadAnswer(prompt, lm[1], v);
  };
  const answerRaw = async (prompt, o) => {
    const l = o.label;
    calls.push({ label: l, prompt, opts: o });
    if (over) { const v = over(l, prompt, o); if (v !== undefined) return v && typeof v === 'object' && isRead(l) && 'status' in v && !('stdout' in v) ? { exit: 0, stdout: readStdout(prompt, v) } : v; }
    const E = (/^(E\d+):/.exec(l) || [])[1];
    if (isDisc(l)) return { exit: 0, stdout: discSlices(prompt, { repo: '/r', today: '2026-11-09', roadmapDir: 'docs/plans/roadmap-x/', strategy: 'docs/plans/roadmap-x/s.md', checker: 'docs/plans/roadmap-x/check.mjs', integrationBranch: 'main', target: 'integracao/x', checkerExists: true, roadmapSlug: 'x', deliverableStatuses: ['a', 'b', 'c', 'd', 'e'], integratedStatuses: ['integrada', 'publicada', 'medida'], language: '', cards: typeof cards === 'function' ? cards() : cards, pendingDecisions: [], ...discOver }) };
    if (l === 'discovery-donot') return { donotHolds: [] };
    if (l === 'preflight-early') return { skipped: true };
    if (/^preflight-recheck(-retry\d)?$/.test(l)) return recheckAnswer(prompt);
    if (l === 'preflight') return { ok: true, integrationWorktree: '/wt/_integracao', targetHead: FULL('abc1234'), clean: true, envFacts: 'x', baseline: gm('abc1234') };
    if (/:setup$/.test(l)) return { ok: true, worktree: `/wt/${E}`, baseCommit: 'b1', head: 'a1', clean: true, taskCommits: 0, committedTasks: [], nativeSpec: false, nativePlan: false };
    if (/:spec$/.test(l)) return 'spec written';
    if (/:spec-load\d$/.test(l)) return specLoadOk(E, { acceptance: ((typeof cards === 'function' ? cards() : cards).find((c) => c.id === E) || {}).acceptance || [] });
    if (/:spec-commit$/.test(l)) return { ok: true, head: 'a1', commit: 'c1' };
    if (/:plan$/.test(l)) return { planPath: 'docs/p.md', planBlob: B1, roadmapHeader: true, ac: [{ ac: 'AC1', kind: 'test', command: 'npm test -- a', external: false }], tasks: [{ n: 1, title: 't', tier: 'sonnet', external: false }] };
    if (/:plan-load\d$/.test(l)) return planLoadOf(planOf[E] || OLD_DEFAULT_PLAN, E);
    if (/:plan-commit$/.test(l)) return { ok: true, head: 'a1', commit: 'c1', blob: (planOf[E] || OLD_DEFAULT_PLAN).planBlob }; // the commit agent returns the blob of the plan it committed
    if (/plan-review/.test(l)) return { issues: [], headSha: 'a1', clean: true, commitsInRange: 2, measuredPlanBlob: B1 };
    // A task review counts what git shows: for a launched external task, launch..HEAD holds the started mark, the task commit and the completion mark.
    if (/:t\d+:(spec|quality)\d+$/.test(l)) return { issues: [], headSha: 'a1', clean: true, commitsInRange: 3 };
    // E130: the restricted quality round after a spec fix (and its repeat) counts the same task range.
    if (/:t\d+:quality-restricted1b?$/.test(l)) return { issues: [], headSha: 'a1', clean: true, commitsInRange: 3 };
    if (/spec-review|:t\d+:(spec|quality)|:final-/.test(l)) return { issues: [], headSha: 'a1', clean: true, commitsInRange: 2 };
    if (/:impl$/.test(l)) return { status: 'DONE', summary: 's', checks: [{ command: 'x', output: 'y', exit: 0 }] };
    if (/:status-.*-read(-slice\d+)?(-retry\d)?$/.test(l)) return { exit: 0, stdout: readStdout(prompt, recMock.read(E)) };
    if (/:docs(-read\d|-base-read)(-slice\d+)?(-retry\d)?$/.test(l)) return { exit: 0, stdout: readStdout(prompt, { ...recMock.read(E), head: 'm2' }) };
    if (/:status-/.test(l)) return { exit: 0, stdout: groupStdout(prompt, recMock.run(prompt, E).runs) };
    if (/:progress$/.test(l)) return { head: 'h0', clean: true, done: [] };
    if (/:sync$/.test(l)) return { ok: true, head: 'a2', conflictsResolved: 0, targetTip: 'abc1234', deltaFiles: [] };
    if (/:(record|sync)-key-r\d+$/.test(l)) return { exit: 1, stdout: '' };
    if (/:resync$/.test(l)) return { ok: true, head: 'a2', conflictsResolved: 0, targetTip: 'def5678', deltaFiles: ['src/x.js'] };
    if (/test-integrity$/.test(l)) return { deletedTests: [], removedAsserts: 0, skipsAdded: 0, prodChanged: 1, assertsAdded: 1 };
    if (/:reread-g\d+(-retry\d)?$/.test(l)) return lineRefusal(prompt);
    // E99: by default the tree comparison of the post-merge is unanswered, so the post-merge measures.
    if (/:merge-reuse$/.test(l)) return { exit: 1, stdout: '' };
    if (/merge-gates/.test(l)) return gm('e1');
    if (/gates\d/.test(l) && !/fix/.test(l)) return gm(/:regates/.test(l) ? 'a3' : 'a2');
    if (/:evidence/.test(l)) return { headSha: /:evidence1/.test(l) ? 'a2' : 'a3', clean: true, results: [{ ac: 'AC1', command: 'npm test -- a', exit: 0 }] };
    if (/:pre-merge$/.test(l)) return { head: 'abc1234', clean: true, branchHasTarget: false, branchMerged: false };
    if (/:delta-review/.test(l)) return { issues: [], headSha: 'a3', clean: true, commitsInRange: 0 };
    if (/:merge$/.test(l)) return { mergeCommit: FULL('e1'), firstParent: 'abc1234', secondParent: 'a3', conflicts: 0, clean: true };
    if (/:docs\d$/.test(l)) return recMock.run(prompt, E);
    if (/:docs-measure/.test(l)) return { measureOk: true, measureDetails: '' };
    if (/:merge-fix-probe$/.test(l)) return { commits: [], rangeOk: true };
    if (/:merge-locate$/.test(l)) return { mergeSha: 'e0', rangeOk: true, secondParent: 'b9', branchTip: 'b9' };
    if (/:resume-fix-review$/.test(l)) return { issues: [], headSha: 'e9', clean: true, commitsInRange: 1 };
    // E47: by default the verification of the declared removed tests is unavailable.
    if (/:resume-removed(-retry[23])?$/.test(l)) return null;
    if (/:merge-risks$/.test(l)) return { head: 'e1', commit: 'e1' };
    if (/:cleanup$/.test(l)) return { ok: true };
    if (/:prune-evidence$/.test(l)) return { exit: 0, stdout: JSON.stringify({ tool: 'capture', command: 'prune', removed: [] }) }; // what the script-runner returns for capture.mjs prune
    if (/:rollback/.test(l)) return { ok: true, head: 'abc1234', clean: true };
    if (l === 'report') return reportOf(prompt);
    if (/:resume-review-log$/.test(l)) return { found: true, acceptedRisks: [], humanInputs: [] };
    if (/:awaiting-person$/.test(l)) return { ok: true };
    if (/:launching$/.test(l)) return { ok: true, head: 'L1' };
    if (/:w-setup$/.test(l)) return { ok: true, head: 'w0' };
    if (/:w-merge$/.test(l)) return { ok: true, head: 'wm' };
    if (/:w-clean$/.test(l)) return { ok: true };
    if (/:effect-completed$/.test(l)) return { ok: true };
    if (/:merge-effects$/.test(l)) return { head: 'e1', commit: 'e1' };
    if (/review-log/.test(l)) return 'ok';
    throw new Error('unmocked ' + l);
  };
  const parallel = (ts) => Promise.all(ts.map((t) => t().catch(() => null)));
  const r = await runWith(workflowOpts, { config: { gates: GATES, locks: ['db'], projectContext: '', install: 'npm ci', generated: true, ...config }, deliverables, targetBranch: 'integracao/x', today: '2026-11-09', runToken: 'pf-test', wtRoot: '/wt', trackerCli: TOOL_PATH, ...args },
    agent, parallel, () => {}, () => {}, budget);
  return { r, calls, labels: calls.map((c) => c.label), ...(clock ? { ticks: clock.ticks } : {}) };
}

// Builds the JSON of `plan-tool emit` with route and digest computed by the lib copies.
export function planEmitOf({ id, roadmap, tasks, evidence = [], removedTests }) {
  const plan = { schema: 'plan/1', id, roadmap, tasks: [], evidence, ...(removedTests ? { removedTests } : {}) };
  plan.tasks = tasks.map((t) => ({ locks: [], external: false, externalDedupe: null, noCommit: false, deps: [], ...t }));
  plan.tasks = plan.tasks.map((t) => ({ ...t, route: libRoute(t, { hasDependents: plan.tasks.some((x) => x.deps.includes(t.n)) }) }));
  const source = { path: 'plan.md', textDigest: 'abcd1234' };
  return { tool: 'plan-tool', schema: 'plan/1', path: 'plan.md', source, plan, digest: libPlanDigest({ plan, source }) };
}
