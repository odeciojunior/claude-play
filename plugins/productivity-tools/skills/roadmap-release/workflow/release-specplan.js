export const meta = {
  name: 'release-specplan',
  description: 'Spec and plan stages of one deliverable, run by release-workflow; never call directly',
  phases: [
    { title: 'Spec', detail: 'autonomous brainstorming, review loop, human-input gate' },
    { title: 'Plan', detail: 'writing-plans, review loop' },
  ],
}

// Child workflow of release-workflow (E119): the spec and plan stages of one deliverable. Self-contained: no imports, no filesystem or Node API.
// The parent keeps the locks and the authorization state: it sends data only (args) and applies what this script returns. Both lists of keys are fixed
// by split.test.mjs; every return holds every key, null where a phase did not get there.

// <pure>
// <embed src="../../../lib/release-shared.mjs" exports="strip">
// Gerado de ../../../lib/release-shared.mjs por plugins/productivity-tools/scripts/embed.mjs; não editar aqui.
const hasBlq = (blqIds, id) => (blqIds instanceof Set ? blqIds.has(id) : (blqIds || []).includes(id))
// A critical issue always needs a fix, unless it is an environment limit already registered as a roadmap blocker.
function isHard(issue, blqIds) {
  const i = issue || {}
  return !i.category || i.category === 'defeito' || i.category === 'decisao'
    || (i.severity === 'critical' && !(i.category === 'ambiente' && hasBlq(blqIds, i.blq)))
}
function nextTier(tier, sameFindingAgain) {
  if (!sameFindingAgain) return tier
  if (tier === 'haiku') return 'sonnet'
  if (tier === 'sonnet') return 'opus'
  return null
}
function sameFinding(prevIssues, issues, blqIds, byId) {
  const norm = s => String(s || '').toLowerCase().trim().replace(/\s+/g, ' ')
  return (issues || []).filter(i => isHard(i, blqIds)).some(i =>
    (prevIssues || []).some(p => byId && p.id && i.id ? p.id === i.id : (p.file || '') === (i.file || '') && norm(p.description) === norm(i.description)))
}
const VERIFY_EXEC = ['test', 'smoke', 'integration']
// Reads the suffix tag from the last "{verify:" up to the item's final "}", so evidence may hold ";", "}" and quotes.
function parseVerifyTag(item) {
  const text = String(item || '').trim()
  const at = text.lastIndexOf('{verify:')
  if (at === -1) return null
  if (!text.endsWith('}')) return { invalid: true }
  const body = text.slice(at + '{verify:'.length, -1)
  // Same grammar as the roadmap checker: the evidence part is optional for human and blocked.
  const m = /^\s*([^;}]*?)\s*(?:;\s*evidence:([\s\S]*))?$/.exec(body)
  if (!m) return { invalid: true }
  const km = /^([A-Za-z-]+)(?:\s+(BLQ-\d+))?$/.exec(m[1])
  if (!km) return { invalid: true }
  const kind = km[1]
  const out = { kind, evidence: (m[2] || '').trim().replace(/^(`+)([\s\S]*?)\1$/, '$2').trim() }
  if (km[2]) out.blq = km[2]
  const known = [...VERIFY_EXEC, 'human', 'blocked'].includes(kind)
  if (!known || (kind === 'blocked') !== !!km[2] || (VERIFY_EXEC.includes(kind) && !out.evidence)) out.invalid = true
  return out
}
// A plan evidence row belongs to a card criterion when its ac is the id, the id plus a separator ("AC1: ...", "AC1 - ..."),
// or the criterion text (with or without the {verify...} tag). "AC10" never matches "AC1".
function matchesCriterion(rowAc, card) {
  const norm = s => String(s == null ? '' : s).trim().replace(/\s+/g, ' ')
  const v = norm(rowAc)
  const id = norm(card && card.id)
  if (!v || !id) return false
  if (v === id) return true
  if (v.startsWith(id) && !/[A-Za-z0-9]/.test(v.charAt(id.length))) return true
  const full = norm(card.text)
  const at = full.lastIndexOf('{verify:')
  const bare = at === -1 ? full : norm(full.slice(0, at))
  return [full, bare].some(t => t && (v === t || v.includes(t)))
}
// Plan rows with their ac resolved to the card id: an id match wins over a match on the criterion text.
function normalizePlanAc(cardAc, planAc) {
  const cards = cardAc || []
  return (planAc || []).map(p => {
    const a = cards.find(c => matchesCriterion(p.ac, { id: c.id, text: '' })) || cards.find(c => matchesCriterion(p.ac, c))
    return a ? { ...p, ac: a.id } : p
  })
}
const SEV = s => s === 'critical' || s === 'important'
function blocking(r) {
  return r && Array.isArray(r.issues) ? r.issues.filter(i => SEV(i.severity)) : []
}
function fmt(iss) {
  return (iss || []).map((i, k) => `${k + 1}. [${i.severity}${i.category ? '/' + i.category : ''}] ${i.file || ''} ${i.id ? `[${i.id}] ` : ''}${i.description}`).join('\n')
}
function compact(iss) {
  return { blocking: (iss || []).filter(i => SEV(i.severity)), minor: (iss || []).filter(i => !SEV(i.severity)).length }
}
// What the script itself verifies about a review: blocking issues plus a commit in the range and a clean tree.
// marks = how many of minCommits are bookkeeping marks (started, completion), named in the finding so a fix does not invent a commit.
function reviewTruth(r, minCommits, label, marks = 0) {
  const iss = [...blocking(r)]
  if (r && r.commitsInRange < minCommits) iss.push({ severity: 'critical', category: 'defeito', description: `fewer commits than expected in the range (${label}: ${r.commitsInRange} < ${minCommits}${marks > 0 ? '; the started and completion marks count; missing a started or completion mark?' : ''})` })
  if (r && !r.clean) iss.push({ severity: 'critical', category: 'defeito', description: 'dirty working tree (uncommitted files)' })
  return iss
}
const MODEL_RANK = { haiku: 0, sonnet: 1, opus: 2 }
function maxModel(a, b) {
  return (MODEL_RANK[b] ?? -1) > (MODEL_RANK[a] ?? -1) ? b : a
}
// Single source of the effort for a given tier: haiku low, sonnet and opus medium (the four high calls are literal).
function effortFor(model) {
  return model === 'haiku' ? 'low' : 'medium'
}
// One review/fix cycle. env = { maxFix, blqIds, reviews, concerns, acceptRisks(stage, issues) }. A finding that reappears after a fix escalates the fixer one tier
// (nextTier); the first escalation earns one extra round so a haiku task can reach opus; a repeat at opus stops the deliverable.
async function runReviewLoop(env, stage, review, fix, truth, opt = {}) {
  let tier = opt.tier || 'opus'
  const rm = opt.reviewModel || 'sonnet'
  const rounds = []
  const note = (round, fixTier, model) => rounds.push({ round, reviewModel: model || rm, fixTier: fixTier || null })
  const record = (r, iss) => env.reviews.push({ stage, rounds, ...compact(r && r.issues), unresolved: iss || [] })
  const kindOf = hard => (hard.some(i => i.category === 'decisao') ? 'decisao' : 'conteudo')
  let r = await review(1, null)
  note(1)
  if (!r) { r = await review('1b', null); note('1b') }
  if (!r) { record(r); return { ok: false, kind: 'infra', msg: `${stage}: null review` } }
  let iss = truth(r)
  const lim = opt.once ? Math.min(1, env.maxFix) : env.maxFix
  let bonus = false, old = []
  const halt = (why, l) => (record(r, iss), { ok: false, kind: kindOf(iss), msg: `${stage}: ${why}:\n${fmt(l)}` })
  for (let k = 1; iss.length && env.maxFix > 0 && k <= lim + (bonus ? 1 : 0); k++) {
    const fixable = iss.filter(i => isHard(i, env.blqIds))  // ambiente/fora-do-escopo/pelo-plano do not spend a fix
    if (!fixable.length) break
    const dec = fixable.filter(i => opt.decide && i.category === 'decisao')
    if (dec.length) return halt('decide before a fix', dec)
    const fx = await fix(fixable, k, tier)
    if (!fx) { record(r, iss); return { ok: false, kind: 'infra', msg: `${stage}: null fix` } }
    if (fx.status === 'BLOCKED') { record(r, iss); return { ok: false, kind: 'conteudo', msg: `${stage}: fix BLOCKED: ${fx.summary}` } }
    if (fx.concerns) env.concerns.push(`${stage} fix${k}: ${fx.concerns}`)
    if (opt.haltOn && opt.haltOn(fx)) { record(r, iss); return { ok: false, halted: fx } }
    const fixTier = tier
    const reviewer = maxModel(rm, fixTier)  // a fix escalated to opus is re-reviewed at opus at least
    r = await review(k + 1, fmt(iss), reviewer, { iss: fixable, head: r.headSha })
    note(k + 1, fixTier, reviewer)
    if (!r) { record(r, iss); return { ok: false, kind: 'infra', msg: `${stage}: null re-review` } }
    iss = truth(r)
    const back = iss.filter(i => sameFinding(old, [i], env.blqIds, opt.byId) && !sameFinding(fixable, [i], env.blqIds, opt.byId))
    if (back.length) return halt(`regression after fix ${k}; adjust spec or plan per the log`, back)
    old.push(...fixable)
    if (sameFinding(fixable, iss, env.blqIds, opt.byId)) {
      const up = nextTier(tier, true)
      if (!up) {
        record(r, iss)
        const hard = iss.filter(i => isHard(i, env.blqIds))
        return { ok: false, kind: kindOf(hard), msg: `${stage}: the same finding reappeared after a fix at opus:\n${fmt(hard)}` }
      }
      tier = up
      bonus = !opt.once
    }
  }
  record(r, iss)
  if (!iss.length) return { ok: true, r }
  const hard = iss.filter(i => isHard(i, env.blqIds))
  if (hard.length) return { ok: false, kind: kindOf(hard), msg: `${stage} has open issues after ${lim} fixes:\n${fmt(hard)}` }
  env.acceptRisks(stage, iss)
  return { ok: true, r }
}
function repeatRule() {
  return 'If an item of the previous round is still unresolved, report it again with the exact same file and description as listed (same wording), so the script can detect the repeat; do not reword it.'
}
// The command as compared and as dispatched. On one line only ASCII spaces around the value go away (never an escaped one); a multi-line value is
// never trimmed (heredoc). One pair of backticks around the whole value also goes (a shell would execute it). Quotes always stay.
function commandKey(s) {
  const t = String(s == null ? '' : s)
  const oddSlashes = (x, end) => { let n = 0; while (end - n - 1 >= 0 && x[end - n - 1] === '\\') n++; return n % 2 === 1 }
  let start = 0, end = t.length
  if (!/[\r\n]/.test(t)) {
    while (start < end && t[start] === ' ') start++
    while (end > start && t[end - 1] === ' ' && !oddSlashes(t, end - 1)) end--
  }
  const v = t.slice(start, end)
  if (v.length < 2 || v[0] !== '`' || v[v.length - 1] !== '`') return v
  const inner = v.slice(1, -1)
  return inner.includes('`') || oddSlashes(v, v.length - 1) ? v : inner
}
// Safe values go bare, others in POSIX single quotes; line breaks become spaces first (the CLI collapses them anyway). Only valid in the Bash tool shell.
function oneLine(s) { return String(s == null ? '' : s).replace(/\s*[\r\n]+\s*/g, ' ') }
function shq(s) {
  const v = oneLine(s)
  return /^[A-Za-z0-9_%+=:./-]+$/.test(v) ? v : "'" + v.replace(/'/g, "'\\''") + "'"
}
const collapseWs = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim()
const asList = v => (v == null || v === '' ? [] : Array.isArray(v) ? v : [v])
function skipReview(stage, k, tip) {
  const r = k && k.recorded && k.recorded[stage]
  const ok = (a, b) => typeof a === 'string' && a !== '' && a === b
  return !!r && ok(r.spec, k.spec) && (stage === 'spec' || ok(r.plan, k.plan)) && (stage !== 'final' || (ok(r.tree, k.tree) && ok(r.target, tip) && ok(r.version, k.version)))
}
function isPrematureRun(out) { return !!out && out.exit === -1 && out.stdout === '' }
const PREMATURE_FIX = 'Your previous answer came in the same message as the Bash call. Call Bash alone, wait for its result, then answer.'
// </embed>
// <embed src="../../../lib/routing.mjs" exports="strip">
// Gerado de ../../../lib/routing.mjs por plugins/productivity-tools/scripts/embed.mjs; não editar aqui.
// Definição única de roteamento (E6, peça 2): fonte pura (DEC-058), sem imports nem acesso a ambiente.
// Regras 0 a 8 transcritas de routing.md §1 a §4 e de roadmap-release.js (effortFor, reviewModelFor).

const rtTiers = ['haiku', 'sonnet', 'opus'];

function rtScope(files) {
  const f = files || {};
  const seen = new Set([...(f.create || []), ...(f.modify || []), ...(f.test || [])]);
  return seen.size <= 1 ? 0 : seen.size <= 5 ? 1 : 2;
}

function rtUp(tier) {
  return rtTiers[Math.min(rtTiers.indexOf(tier) + 1, 2)];
}

function route(task, ctx) {
  const s = task.score;
  const hasDependents = !!(ctx && ctx.hasDependents);
  // Regra 0: efeito externo conta como blast 2, sem alterar a tarefa recebida.
  const blast = task.external ? 2 : s.blast;
  // Regra 1: escopo e total.
  const scope = rtScope(task.files);
  const total = scope + s.ambiguity + s.reasoning + blast + s.verifiability;
  // Regra 2: tabela.
  let tier = total <= 2 ? 'haiku' : total <= 5 ? 'sonnet' : blast === 2 && s.ambiguity === 2 ? 'opus' : 'sonnet';
  let gate = false;
  // Regra 3: teto mecânico.
  if (scope === 2 && s.ambiguity === 0 && s.reasoning === 0 && blast <= 1) tier = 'haiku';
  // Regra 4: verificação pesada.
  if (s.verifiability === 2 && s.reasoning >= 1) {
    if (total <= 5) tier = rtUp(tier);
    else if (tier === 'sonnet') gate = true;
  }
  // Regra 5: piso de risco.
  const floor = blast === 2;
  if (floor) {
    if (tier === 'haiku') tier = 'sonnet';
    gate = true;
  }
  // Regra 6: effort.
  const effort = tier === 'haiku' ? 'low' : tier === 'sonnet' && total >= 6 ? 'high' : 'medium';
  // Regra 7: revisor.
  const reviewTier = blast === 2 || tier === 'opus' ? 'opus' : 'sonnet';
  // Regra 8: portão.
  if (total >= 7 || (tier === 'haiku' && hasDependents && s.verifiability >= 1)) gate = true;
  return {
    tier,
    effort,
    reviewTier,
    gate,
    score: { scope, ambiguity: s.ambiguity, reasoning: s.reasoning, blast, verifiability: s.verifiability, total },
  };
}
// </embed>
// <embed src="../../../lib/plan-digest.mjs" exports="strip">
// Gerado de ../../../lib/plan-digest.mjs por plugins/productivity-tools/scripts/embed.mjs; não editar aqui.
// Resumo de integridade do plano: fonte pura (DEC-058), sem imports nem acesso a ambiente.
// O algoritmo é o de planFingerprint (FNV-1a de 32 bits) de roadmap-release.js.

// Cópia com chaves de objeto ordenadas (por `<` de string), recursiva em objetos e listas.
function canon(value) {
  if (Array.isArray(value)) return value.map(canon);
  if (value !== null && typeof value === 'object') {
    const out = {};
    for (const k of Object.keys(value).sort((x, y) => (x < y ? -1 : x > y ? 1 : 0))) out[k] = canon(value[k]);
    return out;
  }
  return value;
}

// FNV-1a de 32 bits: 8 dígitos hexadecimais minúsculos.
function fnv1a(str) {
  let pdH = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    pdH ^= str.charCodeAt(i);
    pdH = Math.imul(pdH, 0x01000193) >>> 0;
  }
  return pdH.toString(16).padStart(8, '0');
}

function planDigest({ plan, source }) {
  return fnv1a(JSON.stringify(canon({ plan, source })));
}

// Maior saída que um agente copia literal e maior envelope serializado de uma fatia, em bytes UTF-8.
const MAX_COPY_BYTES = 3500;
const SLICE_BYTES = 3072;

// Bytes UTF-8 de um ponto de código (substituto solto vale U+FFFD, 3 bytes).
function cpBytes(cp) {
  if (cp >= 0xd800 && cp <= 0xdfff) return 3;
  return cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
}

// Tamanho em bytes da codificação UTF-8 de str.
function utf8Length(str) {
  let n = 0;
  for (let i = 0; i < str.length; i++) {
    const cp = str.codePointAt(i);
    if (cp > 0xffff) i++;
    n += cpBytes(cp);
  }
  return n;
}

// Bytes UTF-8 de str, feitos à mão.
function utf8Bytes(str) {
  const out = [];
  for (let i = 0; i < str.length; i++) {
    let cp = str.codePointAt(i);
    if (cp > 0xffff) i++;
    else if (cp >= 0xd800 && cp <= 0xdfff) cp = 0xfffd;
    if (cp < 0x80) out.push(cp);
    else if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 63));
    else if (cp < 0x10000) out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
    else out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
  }
  return out;
}

const SHA_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

// SHA-256 em JS puro sobre uma lista de bytes: devolve os 32 bytes do digest (núcleo único do algoritmo).
function sha256Bytes(input) {
  const b = Array.from(input);
  const bits = b.length * 8;
  b.push(0x80);
  while (b.length % 64 !== 56) b.push(0);
  const hi = Math.floor(bits / 4294967296);
  const lo = bits >>> 0;
  for (const x of [hi, lo]) b.push((x >>> 24) & 255, (x >>> 16) & 255, (x >>> 8) & 255, x & 255);
  const h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const w = new Array(64);
  const rot = (x, n) => (x >>> n) | (x << (32 - n));
  for (let o = 0; o < b.length; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = ((b[o + 4 * i] << 24) | (b[o + 4 * i + 1] << 16) | (b[o + 4 * i + 2] << 8) | b[o + 4 * i + 3]) >>> 0;
    for (let i = 16; i < 64; i++) {
      const s0 = rot(w[i - 15], 7) ^ rot(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rot(w[i - 2], 17) ^ rot(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, bb, c, d, e, f, g, k] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = (k + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & g)) + SHA_K[i] + w[i]) >>> 0;
      const t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & bb) ^ (a & c) ^ (bb & c))) >>> 0;
      k = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = bb; bb = a; a = (t1 + t2) >>> 0;
    }
    const v = [a, bb, c, d, e, f, g, k];
    for (let i = 0; i < 8; i++) h[i] = (h[i] + v[i]) >>> 0;
  }
  const out = [];
  for (const x of h) out.push((x >>> 24) & 255, (x >>> 16) & 255, (x >>> 8) & 255, x & 255);
  return out;
}

// SHA-256 em JS puro sobre a codificação UTF-8 de str: 64 dígitos hexadecimais minúsculos.
function sha256Hex(str) {
  return sha256Bytes(utf8Bytes(str)).map((x) => x.toString(16).padStart(2, '0')).join('');
}

// XOR dos bytes com o keystream da fatia: concatenação de sha256(`${nonce}:${slice}:${c}`), c = 0, 1, 2...
// (bytes brutos do digest). O índice da fatia entra no keystream para não repetir entre fatias.
// Ofuscação, não sigilo: o nonce vai no próprio envelope; serve só para o texto não ser legível a quem copia.
function xorStream(bytes, nonce, slice) {
  const out = new Array(bytes.length);
  let ks = [];
  for (let i = 0, c = 0; i < bytes.length; i++) {
    if (i % 32 === 0) ks = sha256Bytes(utf8Bytes(`${nonce}:${slice}:${c++}`));
    out[i] = bytes[i] ^ ks[i % 32];
  }
  return out;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

// Base64 padrão (com "=") de uma lista de bytes.
function b64Encode(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8) | (bytes[i + 2] || 0);
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
    out += i + 1 < bytes.length ? B64[(n >> 6) & 63] : '=';
    out += i + 2 < bytes.length ? B64[n & 63] : '=';
  }
  return out;
}

// Bytes de um base64 padrão estrito; null se inválido (alfabeto, tamanho, padding).
function b64Decode(str) {
  if (typeof str !== 'string' || str.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(str)) return null;
  const out = [];
  for (let i = 0; i < str.length; i += 4) {
    const q = str.slice(i, i + 4);
    const pad = q.endsWith('==') ? 2 : q.endsWith('=') ? 1 : 0;
    if (pad && i + 4 !== str.length) return null;
    const n = (B64.indexOf(q[0]) << 18) | (B64.indexOf(q[1]) << 12) | ((pad === 2 ? 0 : B64.indexOf(q[2])) << 6) | (pad ? 0 : B64.indexOf(q[3]));
    out.push((n >> 16) & 255);
    if (pad < 2) out.push((n >> 8) & 255);
    if (pad < 1) out.push(n & 255);
  }
  return out;
}

// Texto de uma lista de bytes UTF-8; sequência inválida vira U+FFFD.
function utf8Decode(b) {
  let out = '';
  for (let i = 0; i < b.length;) {
    const c = b[i];
    const len = c < 0x80 ? 1 : c >= 0xc2 && c < 0xe0 ? 2 : c >= 0xe0 && c < 0xf0 ? 3 : c >= 0xf0 && c < 0xf5 ? 4 : 0;
    let cp = len === 1 ? c : len === 2 ? c & 31 : len === 3 ? c & 15 : c & 7;
    let ok = len > 0 && i + len <= b.length;
    for (let k = 1; ok && k < len; k++) {
      if ((b[i + k] & 0xc0) !== 0x80) ok = false;
      else cp = (cp << 6) | (b[i + k] & 63);
    }
    if (ok && ((len === 3 && (cp < 0x800 || (cp >= 0xd800 && cp <= 0xdfff))) || (len === 4 && (cp < 0x10000 || cp > 0x10ffff)))) ok = false;
    if (!ok) { out += String.fromCharCode(0xfffd); i++; continue; }
    out += String.fromCodePoint(cp);
    i += len;
  }
  return out;
}

// Envelope assinado: o cabeçalho, enc, slice, slices, total, text (xor-base64) e o digest FNV do resto.
function signEnv(head, slice, slices, total, text) {
  const rest = { ...head, enc: 'xor-base64', slice, slices, total, text };
  return { ...rest, digest: fnv1a(JSON.stringify(canon(rest))) };
}

// Corta os bytes UTF-8 de text em envelopes de até SLICE_BYTES serializados; text vai em xor-base64
// (bytes XOR keystream de head.nonce e do índice da fatia, depois base64; ofuscação, não sigilo).
// Partes de múltiplos de 3 bytes (sem "=" no meio); uma parte pode cortar um caractere multibyte.
function sliceEnvelopes(head, text) {
  const total = { sha256: sha256Hex(text), bytes: utf8Length(text) };
  const bytes = utf8Bytes(text);
  for (let d = 1; ; d++) {
    const big = 10 ** d - 1;
    const room = SLICE_BYTES - utf8Length(JSON.stringify(signEnv(head, big, big, total, '')));
    const step = Math.floor(room / 4) * 3;
    if (step < 3) throw new Error('slice header larger than the slice limit');
    const parts = [];
    let from = 0;
    do {
      parts.push(b64Encode(xorStream(bytes.slice(from, from + step), head.nonce, parts.length)));
      from += step;
    } while (from < bytes.length);
    if (String(parts.length).length <= d) return parts.map((p, i) => signEnv(head, i, parts.length, total, p));
  }
}

// Confere um envelope: tool, comando (command ou mode), nonce, índice, codificação e digest.
function checkSlice(env, { tool, command, nonce, slice } = {}) {
  if (!env || typeof env !== 'object' || Array.isArray(env)) return { ok: false, why: 'the slice is not an object' };
  if (env.tool !== tool) return { ok: false, why: 'the slice is from another tool' };
  if ((env.command ?? env.mode) !== command) return { ok: false, why: 'the slice is from another command' };
  if (env.nonce !== nonce) return { ok: false, why: 'the slice has another nonce' };
  if (env.slice !== slice) return { ok: false, why: 'the slice has another index' };
  if (env.enc !== 'xor-base64') return { ok: false, why: 'the slice is not xor-base64' };
  if (typeof env.text !== 'string') return { ok: false, why: 'the slice has no text' };
  const { digest, ...rest } = env;
  if (digest !== fnv1a(JSON.stringify(canon(rest)))) return { ok: false, why: 'the digest of the slice does not match: the copy is not literal' };
  return { ok: true, why: null };
}

// Remonta o texto de uma leitura completa; recusa mistura, falta, ordem trocada, enc diferente de xor-base64, base64 inválido e SHA divergente.
// Junta os bytes de todas as fatias antes de converter para texto (uma fatia pode cortar um caractere).
function joinSlices(envs) {
  if (!Array.isArray(envs) || envs.length === 0) return { ok: false, why: 'there are no slices' };
  const first = envs[0];
  if (!first || !first.total) return { ok: false, why: 'the slice has no total' };
  const all = [];
  for (let i = 0; i < envs.length; i++) {
    const env = envs[i];
    if (!env || typeof env !== 'object' || typeof env.text !== 'string' || !env.total) return { ok: false, why: `slice ${i} is malformed` };
    if (env.enc !== 'xor-base64') return { ok: false, why: `slice ${i} is not xor-base64` };
    if (env.slice !== i) return { ok: false, why: `slice ${i} is missing or out of order` };
    if (env.slices !== envs.length) return { ok: false, why: 'the slice count does not match the slices received' };
    if (env.total.sha256 !== first.total.sha256 || env.total.bytes !== first.total.bytes) return { ok: false, why: 'the slices come from different reads' };
    const { digest, ...rest } = env;
    if (digest !== fnv1a(JSON.stringify(canon(rest)))) return { ok: false, why: `the digest of slice ${i} does not match` };
    const part = b64Decode(env.text);
    if (part === null) return { ok: false, why: `slice ${i} is not valid base64` };
    const plain = xorStream(part, env.nonce, env.slice);
    for (let k = 0; k < plain.length; k++) all.push(plain[k]);
  }
  if (all.length !== first.total.bytes) return { ok: false, why: 'the joined bytes do not match the total byte count' };
  const text = utf8Decode(all);
  if (utf8Length(text) !== first.total.bytes || sha256Hex(text) !== first.total.sha256) return { ok: false, why: 'the joined text does not match the total sha256' };
  return { ok: true, text };
}

// Digest FNV do comando ({argv} ou {bash}) que o capture executa.
function commandDigest(cmd) {
  return fnv1a(JSON.stringify(canon(cmd)));
}

// Confere a linha única do capture copiada por um agente; devolve data.
function checkCapture(stdout, { nonce, noncePrefix, cmdDigest } = {}) {
  const raw = String(stdout == null ? '' : stdout).replace(/\s+$/, '');
  if (utf8Length(raw) > MAX_COPY_BYTES) return { ok: false, why: 'the output is larger than the copy limit' };
  let o;
  try { o = JSON.parse(raw); } catch { return { ok: false, why: 'the output is not JSON' }; }
  if (!o || typeof o !== 'object' || Array.isArray(o) || o.tool !== 'capture') return { ok: false, why: 'the output is not from capture' };
  if (o.error !== undefined) return { ok: false, why: `capture refused: ${o.error}` };
  if (nonce !== undefined && o.nonce !== nonce) return { ok: false, why: 'the nonce of the output is not the one of this run', expected: nonce, got: o.nonce };
  if (noncePrefix !== undefined && !(typeof o.nonce === 'string' && o.nonce.startsWith(noncePrefix))) return { ok: false, why: 'the nonce of the output is outside the expected prefix' };
  if (cmdDigest !== undefined && o.cmdDigest !== cmdDigest) return { ok: false, why: 'the output is not from the expected command', expected: cmdDigest, got: o.cmdDigest };
  const { digest, ...rest } = o;
  if (digest !== fnv1a(JSON.stringify(canon(rest)))) return { ok: false, why: 'the digest of the output does not match: the copy is not literal' };
  return { ok: true, data: o.data };
}

// Checks the output of a signed progress.mjs call: tool, command, nonce and digest of the rest.
function checkSigned(out, nonce, command) {
  if (!out || typeof out !== 'object' || Array.isArray(out)) return { ok: false, error: 'signed output is not an object' }
  if (out.tool !== 'progress') return { ok: false, error: 'signed output has the wrong tool' }
  if (out.command !== command) return { ok: false, error: `signed output is not from the ${command} command` }
  if (out.nonce !== nonce) return { ok: false, error: 'signed output has the wrong nonce' }
  const { digest, ...rest } = out
  if (digest !== fnv1a(JSON.stringify(canon(rest)))) return { ok: false, error: 'signed output digest does not match' }
  return { ok: true, error: null }
}

// Output of a plugin script copied by an agent: tool, nonce and digest must match. release-discovery signs { nonce, data }; verify-run signs the whole output without its digest.
function checkRun(stdout, tool, nonce) {
  let o
  try { o = JSON.parse(String(stdout == null ? '' : stdout)) } catch { return { ok: false, why: 'the output is not JSON' } }
  if (!o || typeof o !== 'object' || o.tool !== tool) return { ok: false, why: `the output is not from ${tool}` }
  if (o.error !== undefined) return { ok: false, why: `${tool} refused: ${o.error}` }
  if (o.nonce !== nonce) return { ok: false, why: 'the nonce of the output is not the one of this run' }
  const { digest, ...rest } = o
  const disco = tool === 'release-discovery'
  if (digest !== fnv1a(JSON.stringify(canon(disco ? { nonce: o.nonce, data: o.data } : rest)))) return { ok: false, why: 'the digest of the output does not match: the copy is not literal' }
  return { ok: true, data: disco ? o.data : o }
}
// </embed>
// cardAc = [{ id, text, tag }]; planAc = [{ ac, kind, command?, testRef?, blq? }]
function evidenceGaps(cardAc, planAc, blqIds) {
  const gap = description => ({ severity: 'critical', category: 'defeito', description })
  const rows = planAc || []
  const out = []
  for (const a of cardAc || []) {
    const mine = rows.filter(p => matchesCriterion(p.ac, a))
    if (!mine.length) { out.push(gap(`criterion ${a.id} has no evidence row in the plan (expected ac "${a.id}", the id alone; the plan returned ac values: ${rows.length ? rows.map(p => JSON.stringify(String(p.ac))).join(', ') : 'none'}): ${a.text}`)); continue }
    const t = a.tag
    if (t && t.invalid) { out.push(gap(`criterion ${a.id} has an invalid {verify:} tag`)); continue }
    if (t && VERIFY_EXEC.includes(t.kind) && !mine.some(p => VERIFY_EXEC.includes(p.kind) && commandKey(p.command) === commandKey(t.evidence)))
      out.push(gap(`criterion ${a.id}: the plan changed the command bound by the card tag (${t.evidence})`))
    if (t && (t.kind === 'human' || t.kind === 'blocked') && !mine.some(p => p.kind === t.kind)) out.push(gap(`criterion ${a.id}: the plan replaced the ${t.kind} tag with another kind of evidence`))
  }
  for (const p of rows) {
    if (VERIFY_EXEC.includes(p.kind) && blankCommand(p.command)) out.push(gap(`criterion ${p.ac} has no evidence command`))
    if (p.kind === 'blocked' && !hasBlq(blqIds, p.blq)) out.push(gap(`criterion ${p.ac} marked blocked without a registered blocker (blq=${p.blq || 'empty'})`))
  }
  return out
}
function loadPlanEmit(stdout, { E, RM } = {}) {
  let o
  try { o = JSON.parse(String(stdout)) } catch (e) { return { ok: false, why: `plan-tool emit output is not JSON (${e.message})` } }
  if (!o || typeof o !== 'object') return { ok: false, why: 'plan-tool emit output is not an object' }
  if (o.tool !== 'plan-tool') return { ok: false, why: `tool is ${JSON.stringify(o.tool)}, expected "plan-tool"` }
  if (o.schema !== 'plan/1') return { ok: false, why: `schema is ${JSON.stringify(o.schema)}, expected "plan/1"` }
  const plan = o.plan
  if (!plan || typeof plan !== 'object' || !Array.isArray(plan.tasks)) return { ok: false, why: 'the emit has no plan with a task list' }
  if (plan.id !== E) return { ok: false, why: `plan id is ${JSON.stringify(plan.id)}, expected ${E}` }
  if (plan.roadmap !== RM) return { ok: false, why: `plan roadmap is ${JSON.stringify(plan.roadmap)}, expected ${RM}` }
  if (typeof o.digest !== 'string' || planDigest({ plan, source: o.source }) !== o.digest) return { ok: false, why: 'the emit digest does not match the plan and source' }
  for (const t of plan.tasks) {
    const hasDependents = plan.tasks.some(x => Array.isArray(x.deps) && x.deps.includes(t.n))
    let want
    try { want = route(t, { hasDependents }) } catch (e) { return { ok: false, why: `task ${t.n}: route could not be recalculated (${e.message})` } }
    if (JSON.stringify(canon(want)) !== JSON.stringify(canon(t.route))) return { ok: false, why: `task ${t.n}: emitted route differs from the recalculated one` }
  }
  return { ok: true, plan, digest: o.digest }
}
function tasksFromPlan(plan) {
  return ((plan && plan.tasks) || []).map(t => {
    const f = t.files || {}
    return {
      n: t.n,
      title: t.title,
      files: [...new Set([...(f.create || []), ...(f.modify || []), ...(f.test || [])])],
      needsLock: t.locks || [],
      external: t.external,
      externalDedupe: t.externalDedupe,
      noCommit: t.noCommit,
      route: t.route,
      deps: t.deps || [],
      testFirst: t.testFirst,
    }
  })
}
function evidenceFromPlan(plan) {
  return ((plan && plan.evidence) || []).map(e => ({ ac: e.ac, kind: e.kind, command: e.command, testRef: e.testRef === undefined ? null : e.testRef, blq: e.blq, external: e.external, externalDedupe: e.externalDedupe }))
}
// Differences on committed tasks between two plans (canonical JSON of the authored fields; derived wave, fileCount and route are ignored); a committed task missing from the next plan is a difference.
const authoredTask = t => { const { wave, fileCount, route, covers, ...rest } = t || {}; return rest }
function frozenTaskDiffs(prevPlan, nextPlan, committed) {
  const find = (p, n) => ((p && p.tasks) || []).find(t => t.n === n)
  const out = []
  for (const n of committed || []) {
    const a = find(prevPlan, n)
    if (!a) continue
    const b = find(nextPlan, n)
    if (!b) out.push(`task ${n} is committed but missing from the new plan`)
    else if (JSON.stringify(canon(authoredTask(a))) !== JSON.stringify(canon(authoredTask(b)))) out.push(`task ${n} is committed but changed in the new plan`)
  }
  return out
}
function checkPlanLoad(t, { E, RM } = {}) {
  if (!t || typeof t !== 'object') return { ok: false, why: 'the load agent returned nothing' }
  if (!Number.isInteger(t.emitExit)) return { ok: false, why: 'the load agent did not return the exit code of emit' }
  if (t.emitExit !== 0) {
    const why = `plan-tool emit exited ${t.emitExit}: ${collapseWs(t.checkStdout || t.emitStdout).slice(0, 1500)}`
    let codes
    try { codes = JSON.parse(t.checkStdout).errors.map(e => e.code).join() } catch {}
    return codes ? { ok: false, rule: true, why: `(${codes}): ${why}` } : { ok: false, why }
  }
  const r = loadPlanEmit(t.emitStdout, { E, RM })
  if (!r.ok) return r
  const blob = String(t.blob || '').trim()
  return { ok: true, plan: r.plan, digest: r.digest, blob: /^[0-9a-f]{40,64}$/.test(blob) ? blob : '' }
}
function externalGaps(tasks) {
  const gap = description => ({ severity: 'critical', category: 'defeito', description })
  return (tasks || []).flatMap(t => [
    ...(typeof t.external !== 'boolean' ? [gap(`task ${t.n} must declare external as a boolean (true when it touches anything outside the branch; when in doubt, true)`)] : []),
    ...(t.external === true && !(typeof t.externalDedupe === 'string' && t.externalDedupe.trim()) ? [gap(`external task ${t.n} must declare externalDedupe: how running it twice avoids a duplicate effect`)] : []),
  ])
}
function evidenceExternalGaps(cardAc, planAc) {
  const gap = description => ({ severity: 'critical', category: 'defeito', description })
  const ids = (cardAc || []).map(a => a.id)
  return normalizePlanAc(cardAc, planAc).filter(p => VERIFY_EXEC.includes(p.kind)).flatMap(p => [
    ...(typeof p.external !== 'boolean' ? [gap(`evidence row ${p.ac} must declare external as a boolean (true when its command touches anything outside the branch; when in doubt, true)`)] : []),
    ...(p.external === true && !(typeof p.externalDedupe === 'string' && p.externalDedupe.trim()) ? [gap(`external evidence row ${p.ac} must declare externalDedupe: the command runs again after every gates fix, so say how that avoids a duplicate effect`)] : []),
    ...(p.external === true && !(ids.includes(p.ac) && /^AC[1-9]\d*$/.test(p.ac)) ? [gap(`external evidence row ${p.ac} must use a criterion id of the card (AC<n>), which is what the authorization names`)] : []),
  ])
}
// Nothing a shell could run: empty, only blanks, or quotes around only blanks.
function blankCommand(s) {
  const k = commandKey(s).trim()
  return !k || /^(["'])\s*\1$/.test(k)
}
// Key the person types to approve a costly, irreversible ruling: tied to the ruling id and the text of its decision.
function approveKey(ruling) {
  return `${ruling.id}:${fnv1a(collapseWs(ruling.decision))}`
}
// Stop rules over the spec data (as stopsOf, plus the approval release): blocking human input, a ruling against a decision or gate, a costly irreversible ruling not yet approved. The rest is carried on.
function stopOrCarry({ rulings, needsPerson, approved }) {
  const ok = Array.isArray(approved) ? approved : []
  const filled = v => v !== null && v !== undefined && v !== ''
  const stops = []
  const carry = []
  for (const h of needsPerson || []) if (h.blocking === true) stops.push({ id: h.id, kind: 'humano', action: 'human-input' })
  for (const r of rulings || []) {
    if (filled(r.contradicts)) stops.push({ id: r.id, kind: 'decisao', action: 'decision' })
    else if (r.costIfWrong === 'high' && r.reversible === false && !ok.includes(approveKey(r))) stops.push({ id: r.id, kind: 'approve-ruling', action: 'approve-ruling', key: approveKey(r) })
    else carry.push(r)
  }
  return { stops, carry }
}
function specCardMismatch(data, E, card) {
  const out = []
  if (!data || data.id !== E) out.push(`spec id ${data && data.id} is not ${E}`)
  const want = (card && card.acceptance) || []
  const got = (data && Array.isArray(data.acceptance)) ? data.acceptance : []
  if (want.length !== got.length) out.push(`spec has ${got.length} criteria, the card has ${want.length}`)
  const vkey = t => t ? [t.kind || '', t.blq || '', collapseWs(t.evidence)].join('|') : ''
  for (let i = 0; i < Math.min(want.length, got.length); i++) {
    const c = want[i]
    const g = got[i] || {}
    const full = collapseWs(c.text)
    const at = full.lastIndexOf('{verify:')
    const bare = at === -1 ? full : collapseWs(full.slice(0, at))
    if (g.id !== c.id) out.push(`criterion ${i + 1}: id ${g.id} is not ${c.id}`)
    if (collapseWs(g.textWithoutTag) !== bare) out.push(`${c.id}: text differs from the card`)
    const tag = parseVerifyTag(c.text)
    const cardTag = tag && !tag.invalid ? tag : null
    if (cardTag && vkey(cardTag) !== vkey(g.verify)) out.push(`${c.id}: verify differs from the card`)
  }
  return out
}
// Verdict over the spec load (check --json, then emit): a check exit that disagrees with its summary.exitCode, or an emit that is not this deliverable's spec/1 or differs from the card, fails the load.
function checkSpecLoad(t, E, card) {
  if (!t || typeof t !== 'object') return { ok: false, why: 'the load agent returned nothing' }
  if (!Number.isInteger(t.checkExit) || !Number.isInteger(t.emitExit)) return { ok: false, why: 'the load agent did not return the exit codes of check and emit' }
  let ck
  try { ck = JSON.parse(String(t.checkStdout)) } catch (e) { ck = null }
  if (ck && typeof ck === 'object' && ck.tool === 'spec-tool' && ck.summary && Number.isInteger(ck.summary.exitCode) && ck.summary.exitCode !== t.checkExit) return { ok: false, why: `spec-tool check exit ${t.checkExit} differs from summary.exitCode ${ck.summary.exitCode} in its stdout` }
  if (t.checkExit !== 0) return { ok: true, checkFailed: true, why: `spec-tool check exited ${t.checkExit}: ${collapseWs(t.checkStdout).slice(0, 1500)}` }
  if (t.emitExit !== 0) return { ok: false, why: `spec-tool emit exited ${t.emitExit} although check exited 0` }
  let o
  try { o = JSON.parse(String(t.emitStdout)) } catch (e) { return { ok: false, why: `spec-tool emit output is not JSON (${e.message})` } }
  if (!o || typeof o !== 'object') return { ok: false, why: 'spec-tool emit output is not an object' }
  if (o.tool !== 'spec-tool') return { ok: false, why: `tool is ${JSON.stringify(o.tool)}, expected "spec-tool"` }
  if (o.schema !== 'spec/1') return { ok: false, why: `schema is ${JSON.stringify(o.schema)}, expected "spec/1"` }
  if (!o.data || typeof o.data !== 'object') return { ok: false, why: 'the emit has no data' }
  const diff = specCardMismatch(o.data, E, card)
  if (diff.length) return { ok: false, why: `the emitted spec differs from the card: ${diff.join('; ')}` }
  return { ok: true, data: o.data }
}
// Why the review of a stage ('spec' or 'plan') was not skipped: the first reason that applies. rec is the record of the stage in the key, or null.
// spec-not-reused is what is left over; in the plan it is the case of a spec review that was not skipped (specSkip).
function notReusedWhy({ stage, keyWhy, rec, blob, reused, checkFailed, gaps, specSkip }) {
  if (keyWhy) return keyWhy
  if (!rec) return 'no-record'
  if (!blob || blob !== rec[stage]) return 'blob-differs'
  if (!reused) return 'rewritten'
  if (checkFailed) return 'check-failed'
  return gaps ? 'plan-gaps' : 'spec-not-reused'
}
// </pure>

if (!args || args.childOf !== 'release-workflow') return { status: 'error', error: 'release-specplan holds the spec and plan stages of the release workflow and never runs on its own: launch productivity-tools:release-workflow through the roadmap-release skill' }

const { A, E, card, cardAc, cardRef, noteE, execNote, blqIds, wt, br, WT, RM, AP, pluginRoot, TARGET, NO_ASK, ONE_CMD, BASH_RUN, OWNER_DEC, DECIDE, TRAILER, RUN_TAG, LANG, TASK_LOCKS, MAXFIX, K0, keyWhy } = args
const setup = { nativeSpec: args.nativeSpec, nativePlan: args.nativePlan, committedTasks: args.committedTasks }
const C = () => args.briefC, Cn = () => args.briefCn, Cs = () => args.briefCs  // the briefings as the parent built them at the call
const STEP = 'productivity-tools:workflow-step', REVIEWER = 'productivity-tools:workflow-reviewer'

// ---------------------------------------------------------------- schemas and script runner: the text of the parent (split.test.mjs)
const STR = { type: 'string' }, INT = { type: 'integer' }, BOOL = { type: 'boolean' }
const STRS = { type: 'array', items: STR }
const HUMAN = { type: 'array', items: { type: 'object', properties: { blq: STR, id: STR, what: STR, workaround: STR, blocking: BOOL }, required: ['what'] } }
const ISSUES = { type: 'array', items: { type: 'object', properties: {
  severity: { type: 'string', enum: ['critical', 'important', 'minor'] },
  category: { type: 'string', enum: ['defeito', 'decisao', 'ambiente', 'fora-do-escopo', 'pelo-plano'] },
  description: STR, file: STR, blq: STR, id: STR }, required: ['severity', 'description'] } }
const S_COMMITTED = { type: 'object', properties: { ok: BOOL, head: STR, commit: STR, blob: STR, pending: STR, error: STR }, required: ['ok'] }
const S_SPEC = { type: 'object', properties: { specPath: STR, slug: STR, decisions: STRS, humanInputs: HUMAN, reused: BOOL }, required: ['specPath', 'decisions', 'humanInputs'] }
const S_REVIEW = { type: 'object', properties: { issues: ISSUES, summary: STR, headSha: STR, clean: BOOL, commitsInRange: INT }, required: ['issues', 'headSha', 'clean', 'commitsInRange'] }
const S_PLANREVIEW = { type: 'object', properties: { ...S_REVIEW.properties, measuredPlanBlob: STR }, required: [...S_REVIEW.required, 'measuredPlanBlob'] }
const S_RUN = { type: 'object', properties: { exit: INT, stdout: STR }, required: ['exit', 'stdout'] }
// The prompt of a script-runner call: one command, run once, its exit and stdout back literal.
const runPrompt = (cmd, extra = '') => `Run this command once and return its exit code and its full stdout, literal (change no file). Answer only after the Bash result has arrived, never in the same message as the Bash call, never a placeholder:\n${cmd}\n${extra}${ONE_CMD} ${BASH_RUN}`
// A copy above the limit never reaches the agent whole: refused before any JSON.parse.
const copyFits = stdout => utf8Length(stdout) <= MAX_COPY_BYTES
// A signed read in slices: slice 0 goes alone and gives the count, slices 1..n-1 go out together, each has its own nonce, only a failed slice repeats (1-2 haiku, 3+ sonnet); a total that differs between slices restarts the read once.
// Returns { text, envs } or { why } (that of the failed slice of lowest index). Every nonce of a read has the length of the first (the cut points depend on the header).
const readSlices = async ({ label, phase, cmdOf, tool, command, firstNonce, nonceOf, tries, sn = (p, k) => (k === 0 ? p : `${p}-slice${k}`) }) => {
  const one = async (base, k, nonce) => {
    let why = ''
    for (let t = 1; t <= tries; t++) {
      const out = await agent(runPrompt(cmdOf(nonce, k)),
        { agentType: 'productivity-tools:script-runner', label: t === 1 ? base : `${base}-retry${t}`, phase, schema: S_RUN, model: t < 3 ? 'haiku' : 'sonnet', effort: t < 3 ? 'low' : 'medium' })
      const raw = String(out && out.stdout != null ? out.stdout : '').replace(/\s+$/, '')
      let env = null
      if (!copyFits(raw)) why = 'the output is larger than the copy limit'
      else try { env = JSON.parse(raw) } catch { why = 'the output is not JSON' }
      if (env && env.error !== undefined) { if (env.tool === tool) return { why: `slice ${k}: ${tool} refused: ${env.error}` }; why = `${tool} refused: ${env.error}`; env = null }
      if (env) { const v = checkSlice(env, { tool, command, nonce, slice: k }); if (v.ok) return { env }; why = v.why }
    }
    return { why: `slice ${k}: ${why}` }
  }
  let why = ''
  for (let round = 1; round <= 2; round++) {
    const pre = round === 1 ? label : `${label}-redo`
    const n0 = firstNonce ?? nonceOf(0)
    const head = await one(sn(pre, 0), 0, n0)
    if (!head.env) return { why: head.why }
    const count = head.env.slices
    if (!(Number.isInteger(count) && count > 0)) return { why: 'slice 0: the slice count is not valid' }
    // The nonces of slices 1..n-1 are all taken, in order of k, before any of them goes out.
    const rest = Array.from({ length: count - 1 }, (_, i) => { const n = nonceOf(i + 1); return n.length >= n0.length ? n.slice(n.length - n0.length) : n.padStart(n0.length, '0') })
    const got = rest.length ? await parallel(rest.map((n, i) => () => one(sn(pre, i + 1), i + 1, n))) : []
    const bad = got.findIndex(r => !r || !r.env)
    if (bad >= 0) return { why: got[bad] ? got[bad].why : `slice ${bad + 1}: no answer` }
    const envs = [head.env, ...got.map(r => r.env)]
    const j = joinSlices(envs)
    if (j.ok) return { text: j.text, envs }
    why = j.why
  }
  return { why }
}

// ---------------------------------------------------------------- one deliverable: what the stages collect for the parent
const out = { reviews: [], concerns: [], acceptedRisks: [] }
const human = [], ops = []
const op = (...a) => ops.push(a)  // the parent builds each operator action from these arguments
const fail = (failKind, msg) => ({ failKind, msg })  // the parent records the failure and writes the review log
const acceptRisks = (stage, issues) => out.acceptedRisks.push(...issues.map(i => ({ stage, severity: i.severity, category: i.category, description: i.description, file: i.file })))
const reviewLoop = (...a) => runReviewLoop({ maxFix: MAXFIX, blqIds, reviews: out.reviews, concerns: out.concerns, acceptRisks }, ...a)
const skipRev = (stage, ok, k = K0, tip) => ok && skipReview(stage, k, tip) &&!!out.concerns.push(`${stage} review skipped: ${AP.run} matches`)
let spec = null, plan = null, specRef = null

// A fail() mark, or what the parent reads after the stages.
async function stage() {
  // ---------- Spec (native author; the tool output is read by code)
  const specTool = `${pluginRoot}/scripts/spec-tool.mjs`
  const specAbs = `${wt}/${AP.spec}`
  const rmAbs = `${wt}/${RM.replace(/\/+$/, '')}`
  const R_WT = `Every task of the plan, the external ones included, runs in the deliverable worktree ${wt} on ${br} before the merge; no task of the plan runs in the integration worktree (the workflow's own merge, post-merge gates and docs stages run there), and no task needs the merge, the target or that worktree.`
  const R_COUNT = `commitsInRange (git -C "${wt}" rev-list --count ${TARGET}..HEAD)`
  const R_NOTE = noteE ? `Owner instruction or answer for ${E}: ${noteE}\nNever write or quote a credential, token or key from it in any file; write 'provided through environment variable <NAME>' instead.\n` : ''
  const R_NOCOMMIT = 'Do not commit: the caller commits. One simple command per call: no heredoc, no loop, no && and no ;.'
  const commitAgent = (kind, file, phase, tail, k = '', model = 'haiku') => {
    const msgFile = `${WT}/_tmp/${E}-${kind}-commit.txt`
    return agent(`${Cs()}

COMMIT of the ${kind} of deliverable ${E} (mechanical). Only the file ${file} may enter the commit. One command per call, in this order:
1. Write the commit message with the Write tool (not with a shell command) to "${msgFile}": ${TRAILER ? `the subject line "${E}: ${kind}", an empty line, then the line ${TRAILER}` : `the subject line "${E}: ${kind}"`}
2. git -C "${wt}" add -- ${file}
3. git -C "${wt}" diff --cached --name-only -- ${file}   (empty output means nothing changed: do not commit, delete the message file and return ok true with an empty commit)
4. Only when step 3 printed the path: git -C "${wt}" commit -F "${msgFile}"
5. Delete "${msgFile}". After the steps return head = the output of git -C "${wt}" rev-parse HEAD, commit = the same hash when a commit was made (empty when none), pending = the output of git -C "${wt}" status --porcelain -- ${file} (empty when clean)${tail}. ok is false, with error, when a command failed.
${ONE_CMD} ${NO_ASK}`,
      { agentType: STEP, label: `${E}:${kind}-commit${k}`, phase, schema: S_COMMITTED, model, effort: model === 'haiku' ? 'low' : 'medium' })
  }
  // An empty commit with the file still pending is committed once more in sonnet; unmeasured counts as pending.
  const commitChecked = async (kind, file, phase, tail) => {
    const left = c => (c && c.ok && !c.commit ? String(c.pending == null ? '(not measured)' : c.pending).trim() : '')
    let cm = await commitAgent(kind, file, phase, tail)
    if (!left(cm)) return cm
    cm = await commitAgent(kind, file, phase, tail, '2', 'sonnet')
    return left(cm) ? { ok: false, error: `${file} still pending after an empty commit: ${left(cm)}` } : cm
  }
  const specRules = `Fixed rules of this run:
- ${NO_ASK}
- Parts that are human acts: produce the artifacts and leave the acceptance to the human; invent no human data.
- Delivery: there is no other delivery stage, so an external effect the card or the spec requires is performed by an external task of the plan (an external evidence row may check that effect, never replaces the task).
- Record every external effect in externalEffects; never perform it.
- An act the card reserves to the person (merge into the integration branch, tag, push, publication) is never an externalEffects entry: it goes in needsPerson with a human criterion. When the card has no human criterion for that act, add none: the criteria stay the card's, and the needsPerson item (blocking false) stands alone.
- A ruling against a registered decision or a canonical gate keeps contradicts filled. Only an owner instruction citing a DEC recorded by the roadmap-tracker resolves it; that DEC may exist only on ${TARGET} (git -C "${wt}" show ${TARGET}:${RM}decisions.md). Then cite it in the prose as the basis and drop the ruling of that choice, even one with an id. No ruling records a decision as the owner's, and no needsPerson item asks to ratify it.
- ${R_WT}
- ${R_NOCOMMIT}`
  // Loads by capture.mjs: one signed line per attempt, of `<tool> load`; a cut line (tailCut > 0) is read back by capture.mjs slice, same --cwd. Returns the load result or { loadWhy }.
  const CAP = `node "${pluginRoot}/scripts/capture.mjs"`
  const capOf = (n, task) => `\nCAPTURE: ${CAP} run --nonce ${RUN_TAG}:${E}:${n}:<k> --task ${task} --cwd ${shq(wt)} --brief -- <command>`
  let loadSeq = 0
  const loadVia = async (E, base, k, argv, tool) => {
    const m = k < 3 ? 'haiku' : 'sonnet', ph = base[0] === 's' ? 'Spec' : 'Plan', nonceOf = () => `${RUN_TAG}:${E}:load${++loadSeq}`
    const label = `${E}:${base}${k}`, nonce = nonceOf()
    const r = await agent(runPrompt(`${CAP} run --nonce ${nonce} --task ${E}-load --cwd ${shq(wt)} -- ${argv.map(shq).join(' ')}`, `${NO_ASK}\n`), { agentType: 'productivity-tools:script-runner', label, phase: ph, schema: S_RUN, model: m, effort: effortFor(m) })
    const raw = String(r && r.stdout != null ? r.stdout : ''), v = checkCapture(raw, { nonce, cmdDigest: commandDigest({ argv }) })
    const o = v.ok ? JSON.parse(raw) : {}
    if (!v.ok || !Number.isInteger(o.tailCut)) return { loadWhy: `${label}: ${v.why || 'tailCut is not a number'}` }
    let text = o.tail
    if (o.tailCut > 0) {
      const s = await readSlices({ label, phase: ph, tool: 'capture', command: 'slice', tries: 5, nonceOf, sn: (p, j) => `${p}-slice${j}`, cmdOf: (n, j) => `${CAP} slice --nonce ${n} --cwd ${shq(wt)} --path ${shq(o.path)} --sha ${o.sha256.slice(0, 12)} --slice ${j}` })
      if (s.text === undefined || s.envs[0].total.sha256 !== o.sha256) return { loadWhy: `${label}: ${s.why || 'the slices do not match the sha256'}` }
      text = s.text
    }
    let t = null
    try { t = JSON.parse(text) } catch {}
    if (!t || t.tool !== tool || t.command !== 'load' || !t.check || !t.emit || !t.porcelain || ![t.check.exit, t.emit.exit, t.porcelain.exit, t.porcelain.bytes].every(Number.isInteger)) return { loadWhy: `${label}: the output is not a ${tool} load` }
    const json = x => (x == null ? '' : JSON.stringify(x)), trimmed = x => String(x || '').trim()
    return { checkExit: t.check.exit, checkStdout: json(t.check.out), emitExit: t.emit.exit, emitStdout: json(t.emit.out), blob: trimmed(t.blob), head: trimmed(t.head), clean: t.porcelain.exit === 0 && t.porcelain.bytes === 0 }
  }
  const loadArgv = (tool, abs, ...x) => ['node', tool, 'load', abs, ...x, '--worktree', wt]
  const specLoadOnce = k => loadVia(E, 'spec-load', k, loadArgv(specTool, specAbs, '--roadmap', rmAbs), 'spec-tool')
  // Attempts 1-2 haiku, 3-5 sonnet; a failed check is not a failed load.
  const load3 = async (once, check) => {
    let why = ''
    for (let k = 1; k <= 5; k++) {
      const t = await once(k)
      const v = t && t.loadWhy ? { ok: false, why: t.loadWhy } : check(t)
      if (v.ok || v.rule) return v
      why = v.why
    }
    return { ok: false, why }
  }
  const loadSpec = () => load3(specLoadOnce, t => ({ ...checkSpecLoad(t, E, card), head: t && t.head, blob: t && /^[0-9a-f]{40,64}$/.test(t.blob) ? t.blob : '' }))
  // The committed spec (its blob in HEAD) and that HEAD, with no check against the card: a changed spec must still be measured.
  const specMeasure = () => load3(specLoadOnce, t => {
    const blob = t && /^[0-9a-f]{40,64}$/.test(t.blob) ? t.blob : '', head = String((t && t.head) || '').trim()
    return blob && head ? { ok: true, blob, head } : { ok: false, why: 'the blob or the head of the spec was not measured' }
  })
  const planOnlyNote = /^\s*(plan-only|task:\d+):/i.test(noteE || '')
  const reusedAsIs = setup.nativeSpec === true && (!noteE || execNote || planOnlyNote)
  if (!reusedAsIs) {
    const authored = await agent(`mode: unattended
output: ${specAbs}
specTool: ${specTool}
language: ${LANG || 'the language of the roadmap'}
roadmap: ${rmAbs}
card: ${E}
ownerNote:
${R_NOTE}${setup.nativeSpec === true ? `The file ${AP.spec} already exists on this branch: edit it to take the instruction into account. A ruling the instruction does not change keeps its id and its text.\n` : ''}${specRules}
${Cn()}`,
      { agentType: 'productivity-tools:spec-author', label: `${E}:spec`, phase: 'Spec' })
    if (authored == null) return fail('infra', 'spec: null agent')
  }
  let specLoad = await loadSpec()
  if (!specLoad.ok) return fail('infra', `spec load: ${specLoad.why}`)
  // A reuse only when HEAD did not move since the load: a commit without its hash still reviews what it wrote.
  const hd = s => String(s || '').trim()
  let specReused = reusedAsIs
  if (!reusedAsIs) {
    const cm = await commitChecked('spec', AP.spec, 'Spec', '')
    if (!cm || !cm.ok) return fail('infra', `spec commit: ${cm ? cm.error || 'not ok' : 'null agent'}`)
    specReused = !cm.commit && !!hd(cm.head) && hd(cm.head) === hd(specLoad.head)
  }
  spec = { specPath: AP.spec, reused: specReused }
  let loadErr = ''
  const specLoadIssues = () => (specLoad.checkFailed ? [{ severity: 'critical', category: 'defeito', description: specLoad.why }] : [])
  const specSkip = skipRev('spec', specReused && !!specLoad.blob && specLoad.blob === ((K0 && K0.recorded && K0.recorded.spec) || {}).spec && !specLoad.checkFailed)
  const noteNotReused = (stage, blob, reused, gaps) => out.concerns.push(`${stage} review not reused: ${notReusedWhy({ stage, keyWhy, rec: (K0 && K0.recorded && K0.recorded[stage]) || null, blob, reused, checkFailed: specLoad.checkFailed, gaps, specSkip })}`)
  if (!specSkip) noteNotReused('spec', specLoad.blob, specReused, false)
  const specLoop = specSkip ? { ok: true } : await reviewLoop('spec',
    (round, prev) => agent(`${C()}

Review (read-only) the spec ${wt}/${AP.spec} of deliverable ${E} against the ${cardRef}, ${wt}/${RM}requirements.md, ${wt}/${RM}decisions.md (the copy committed on the target branch wins) and the decisions cited in the PROJECT block (or the file it points to).
Blocks: an acceptance criterion of the card missing or altered (defeito); a REQ not met (defeito); an autonomous decision that contradicts a registered decision, or a canonical gate changed (decisao, critical); a ruling that records a decision as the owner's, or one against a registered decision or gate that lost its contradicts without a roadmap-tracker DEC cited in the owner instruction (decisao, critical); scope outside the card (defeito); a violation of the "do not" block (decisao, critical); invented human data (defeito); a human input marked blocking without need, or a blocking one handled as a placeholder (defeito); a design or autonomous decision that leaves an external effect the card requires to the workflow, the operator or a later stage instead of a task of the plan, except merging the target into the integration branch and pushing it, which are the owner's (a criterion that needs them is a human act) (defeito); a design or autonomous decision that has a task of the plan, or an external effect of the design, run after the merge, in the integration worktree or in the target (defeito); a design that is not viable in the current code (defeito; check the code).${prev ? `\nIssues from the previous round (${repeatRule()}):\n${prev}` : ''}
Measure: headSha, clean (status --porcelain empty), ${R_COUNT}.
${NO_ASK}`,
      { agentType: REVIEWER, label: `${E}:spec-review${round}`, phase: 'Spec', schema: S_REVIEW, model: 'opus', effort: 'medium' }),
    async (iss, k, tier) => {
      const fx = await agent(`${C()}

Fix the spec ${AP.spec} according to the review below, in autonomous mode, and commit. Stop after the commit.
${fmt(iss)}
Return specPath, slug (without the ID), decisions (full list), humanInputs (full list).
The spec ends with a json data block in the spec/1 schema, which must stay valid: run node "${specTool}" check "${specAbs}" --roadmap "${rmAbs}" before the commit, one simple command per call. Rulings are read from that block, never from your answer.
${NO_ASK}`,
        { agentType: STEP, label: `${E}:spec-fix${k}`, phase: 'Spec', schema: S_SPEC, model: tier, effort: effortFor(tier) })
      if (!fx) return null
      const again = await loadSpec()
      if (!again.ok) { loadErr = again.why; return null }
      specLoad = again
      return { status: 'DONE' }
    },
    r => [...reviewTruth(r, specReused ? 0 : 1, `${TARGET}..HEAD`), ...specLoadIssues()],
    { tier: 'opus', reviewModel: 'opus' })
  if (loadErr) return fail('infra', `spec load: ${loadErr}`)
  if (!specLoop.ok) return fail(specLoop.kind, specLoop.msg)
  const specData = specLoad.data
  const rulings = Array.isArray(specData.rulings) ? specData.rulings : []
  const needs = Array.isArray(specData.needsPerson) ? specData.needsPerson : []
  const specHuman = needs.map(h => ({ id: h.id || undefined, blq: h.blq || undefined, what: String(h.what || ''), workaround: h.workaround || undefined, blocking: h.blocking === true }))
  human.push(...specHuman)
  out.spec = AP.spec
  specRef = AP.spec
  const approved = A.approveRulings && Array.isArray(A.approveRulings[E]) ? A.approveRulings[E] : []
  const stopped = stopOrCarry({ rulings, needsPerson: needs, approved })
  const stopsOfKind = kind => stopped.stops.filter(x => x.kind === kind)
  const rulingList = ids => rulings.filter(r => ids.includes(r.id)).map(r => `${r.id}: ${collapseWs(r.decision)}${r.contradicts ? ` (contradicts ${r.contradicts})` : ''}`).join('; ')
  if (stopsOfKind('humano').length) {
    const blockingHuman = specHuman.filter(h => h.blocking)
    op('human-input', E, blockingHuman.map(h => `${h.blq ? h.blq + ': ' : ''}${h.what}`).join('; '),
      `Provide the data and run again passing it in notes; for a decision, ${OWNER_DEC} Never put a secret in notes: set an environment variable and name it`, { ...A, deliverables: [E], notes: { ...(A.notes || {}), [E]: '<owner answer>' } })
    return fail('humano', `blocking human input: ${blockingHuman.map(h => h.what).join('; ')}`)
  }
  if (stopsOfKind('decisao').length) {
    const list = rulingList(stopsOfKind('decisao').map(x => x.id))
    out.doNow = `The spec ${AP.spec} of ${E} holds ruling(s) that go against a registered decision or a canonical gate (${list}). ${DECIDE}`
    return fail('decisao', `spec ruling(s) contradict a registered decision or gate: ${list}`)
  }
  if (stopsOfKind('approve-ruling').length) {
    const list = rulingList(stopsOfKind('approve-ruling').map(x => x.id))
    const keys = rulings.filter(r => r.costIfWrong === 'high' && r.reversible === false).map(approveKey)
    op('approve-ruling', E, `the spec of ${E} (committed at ${AP.spec}) holds ruling(s) that are costly if wrong and cannot be undone, so the plan was not written: ${list}`,
      `Read the ruling(s) in ${AP.spec} on the branch ${br}. To accept them, run again adding approveRulings:${JSON.stringify({ [E]: keys })} to the args, typed by you: each key ties the approval to the exact text of its decision, so a decision that changes asks again. To refuse, ${OWNER_DEC} The resume args leave approveRulings out on purpose`,
      { ...A, deliverables: [E] })
    return fail('externo', `waiting for the approval of costly irreversible ruling(s): ${list}`)
  }
  out.rulings = stopped.carry
  out.decisions = stopped.carry.map(r => r.decision)
  spec.humanInputs = specHuman
  spec.decisions = out.decisions

  // ---------- Plan (native author; the tool output is read by code)
  const planTool = `${pluginRoot}/scripts/plan-tool.mjs`
  const planAbs = `${wt}/${AP.plan}`
  const committedTasks = (Array.isArray(setup.committedTasks) ? setup.committedTasks : []).filter(Number.isInteger)
  const hasPlanFile = setup.nativePlan === true
  const reusedPlanAsIs = hasPlanFile && (!noteE || execNote)
  const frozen = hasPlanFile && !!noteE && committedTasks.length > 0
  const planLoadFail = v => v.rule ? fail('conteudo', `plan refused by a plan-tool rule ${v.why}`) : fail('infra', `plan load: integrity digest not confirmed (${v.why})`)
  const planRules = `Plan rules of this run:
- ${NO_ASK}
- The header of the prose of the plan carries this exact line:
**Roadmap:** ${RM}
- Each task lists the locks it needs (locks: names from ${TASK_LOCKS.join(', ') || '(none configured)'}, only the ones the task really uses).
- Evidence: for EACH criterion of the card, a row with kind test, smoke or integration and the exact command that exits 0 only if that criterion holds, or kind human (a human act listed in the rules), or kind blocked (with blq, a registered blocker id). A criterion with a {verify: ...} tag MANDATORILY keeps the tag's command: you may add evidence, never replace it, and you create the test that the command references. The ac of each evidence row is ONLY the criterion id (e.g. AC1).
- Delivery: there is no other delivery stage, so an external effect the card or the spec requires is performed by an external task of the plan (an external evidence row may check that effect, never replaces the task).
- Per task declare external (true when the task changes or sends anything outside the branch, or reads production: production, deploy, push, e-mail or message, writing shared data, someone's checkout; a command that only reads a local file outside the branch, such as counting the lines of ../outbox.log, is not external; when in doubt, true). An external task also declares externalDedupe: how running it twice avoids a duplicate effect (idempotency key or an existence check before acting). Every external effect the card or the spec requires is a task of the plan with \`external: true\`, except merging the target into the integration branch and pushing it, which are the owner's (a criterion that needs them is a human act); "not a task of this plan" does not apply to it. Order an external task after every task whose code it ships.
- ${R_WT}
- For each evidence row with a command (kind test, smoke or integration) declare external the same way (the same rule: a command that only reads a local file outside the branch is not external; when in doubt, true). An external row also declares externalDedupe, because the command runs again after every gates fix and every late sync.
- Say whether a task needs a browser and what counts as acceptable evidence when a step cannot be exercised in this environment.
- Task commits start with "${E} T<n>:".
- ${R_NOCOMMIT}`
  const planLoadOnce = (k, useSpec = true) => loadVia(E, 'plan-load', k, loadArgv(planTool, planAbs, ...(useSpec ? ['--spec', specAbs] : ['--no-spec'])), 'plan-tool')
  // The digest is recalculated here from the emit.
  // useSpec false: the frozen plan is read with --no-spec.
  const loadPlan = (useSpec = true) => load3(k => planLoadOnce(k, useSpec), t => ({ ...checkPlanLoad(t, { E, RM }), head: t && t.head }))
  const frozenRule = `Tasks already committed on this branch (${committedTasks.join(', ')}) are frozen: each keeps its number, its text and every field of its block (covers may only drop an id the spec no longer has). Only tasks not yet committed may change, and a new task gets a number greater than the largest existing one.\n`
  // Restores the plan and stops.
  const stopFrozen = async (diffs, who, tries, cmd, hint) => {
    const restored = cmd && await agent(`${Cs()}

RESTORE of the plan of deliverable ${E} (mechanical). ${cmd}
Return ok = true only if it succeeded; head = the output of git -C "${wt}" rev-parse HEAD.
${NO_ASK}`,
      { agentType: STEP, label: `${E}:plan-commit`, phase: 'Plan', schema: S_COMMITTED, model: 'haiku', effort: 'low' })
    const list = diffs.join('; ')
    op('plan-frozen-tasks', E, `${who} for ${E} rewrote task(s) already committed on ${br}${tries}: ${list}`,
      `${hint} (committed: ${committedTasks.join(', ')}), or revert those task commits on ${br} first. The plan file ${AP.plan} was restored to its committed version${restored && restored.ok ? '' : ' (WARNING: the restore could not be confirmed; check git status in the worktree)'}; no task ran`,
      { ...A, deliverables: [E] })
    return fail('conteudo', `${who} rewrote committed task(s) of the plan: ${list}`)
  }
  const planAuthorOnce = diffs => agent(`mode: unattended
output: ${planAbs}
planTool: ${planTool}
spec: ${specAbs}
language: ${LANG || 'the language of the roadmap'}
roadmap: ${RM}
card: ${E}
ownerNote:
${R_NOTE}${hasPlanFile ? `The file ${AP.plan} already exists on this branch: edit it to take the instruction into account; if the instruction changes nothing, leave the file untouched.\n` : ''}${frozen ? frozenRule : ''}${diffs.length ? `The previous attempt changed frozen tasks: ${diffs.join('; ')}. Undo those changes.\n` : ''}${planRules}
${Cn()}`,
    { agentType: 'productivity-tools:plan-author', label: `${E}:plan`, phase: 'Plan' })
  let planLoad = null
  let planCommitted = false
  let planBlobNow = '', blob0
  if (reusedPlanAsIs) {
    planLoad = await loadPlan()
    if (!planLoad.ok) return planLoadFail(planLoad)
    planBlobNow = planLoad.blob
  } else {
    let prevPlan = null
    if (frozen) {
      const first = await loadPlan(false)
      if (!first.ok) return planLoadFail(first)
      prevPlan = first.plan
      blob0 = first.blob
    }
    let diffs = []
    for (let attempt = 1; attempt <= 2; attempt++) {
      const authored = await planAuthorOnce(diffs)
      if (authored == null) return fail('infra', 'plan: null agent')
      planLoad = await loadPlan()
      if (!planLoad.ok) return planLoadFail(planLoad)
      diffs = frozen ? frozenTaskDiffs(prevPlan, planLoad.plan, committedTasks) : []
      if (!diffs.length) break
    }
    if (diffs.length) return stopFrozen(diffs, 'the owner instruction', ', in two author attempts',
      `The plan edit was refused and nothing is committed: restore the file to the committed version with this one command: git -C "${wt}" checkout -- ${AP.plan}`,
      'Reword the instruction in notes so that it only touches tasks not yet committed')
    const cm = await commitChecked('plan', AP.plan, 'Plan', `, and blob = the output of git -C "${wt}" rev-parse "HEAD:${AP.plan}"`)
    if (!cm || !cm.ok) return fail('infra', `plan commit: ${cm ? cm.error || 'not ok' : 'null agent'}`)
    planCommitted = !!cm.commit || !hd(cm.head) || hd(cm.head) !== hd(planLoad.head)
    planBlobNow = planCommitted ? String(cm.blob || '').trim() : planLoad.blob
    planLoad.head = cm.head
    if (planCommitted && !planBlobNow) {  // committed without its blob: measure it again, the load before the commit saw the old one
      planLoad = await loadPlan()
      if (!planLoad.ok) return planLoadFail(planLoad)
      planBlobNow = planLoad.blob
    }
  }
  if (!/^[0-9a-f]{40,64}$/.test(planBlobNow)) return fail('infra', `plan load: the blob of ${AP.plan} on the branch was not measured`)
  const planFrom = (ld, blob, reused) => ({ planPath: AP.plan, planBlob: blob, reused, tasks: tasksFromPlan(ld.plan), ac: evidenceFromPlan(ld.plan) })
  plan = planFrom(planLoad, planBlobNow, !planCommitted)
  if (!plan.tasks.length) return fail('infra', 'plan: no tasks')
  let planLoadErr = ''
  let fixDiffs
  // The plan fix must leave the spec alone: its last measure, the change found, or why it was not measured.
  let specSeen, specMoved, specUnread = ''
  const base = hasPlanFile && committedTasks.length ? planLoad.plan : null
  const planGaps = () => {
    const gap = description => ({ severity: 'critical', category: 'defeito', description })
    const tasks = plan.tasks || []
    return [
      ...evidenceGaps(cardAc, plan.ac, blqIds),
      ...externalGaps(tasks),
      ...evidenceExternalGaps(cardAc, plan.ac),
      ...tasks.filter((t, i) => t.n !== i + 1).map(t => gap(`task numbers must run 1..N in order (found ${t.n} at position ${tasks.indexOf(t) + 1})`)),
      ...tasks.flatMap(t => asList(t.needsLock).filter(n => !TASK_LOCKS.includes(n)).map(n => gap(`task ${t.n} needs the unknown lock "${n}" (configured: ${TASK_LOCKS.join(', ') || 'none'})`))),
    ]
  }
  const planBlobGaps = r => {
    const m = r && typeof r.measuredPlanBlob === 'string' ? r.measuredPlanBlob.trim() : ''
    const reported = String(plan.planBlob || '').trim()
    if (!m) return [{ severity: 'critical', category: 'defeito', description: `the plan reviewer did not measure the plan blob (git rev-parse "HEAD:${plan.planPath}"); the plan load reported ${JSON.stringify(reported)}` }]
    return m === reported ? [] : [{ severity: 'critical', category: 'defeito', description: `planBlob reported by the plan load (${JSON.stringify(reported)}) differs from the blob measured by the reviewer (${JSON.stringify(m)}); the plan file changed after the load` }]
  }
  const declared = () => [...((specLoad.data || {}).removedTests || []), ...((planLoad && planLoad.plan.removedTests) || [])]
  const RM_CLAUSE = () => declared().length ? `\nremovedTests declared (${JSON.stringify(declared())}): check each entry against the diff; a test declared removed that was renamed, moved or still covers live behavior is a defeito.` : ''
  const planSkip = skipRev('plan', specSkip && plan.reused && plan.planBlob === ((K0 && K0.recorded && K0.recorded.plan) || {}).plan && !planGaps().length)
  if (!planSkip) noteNotReused('plan', plan.planBlob, plan.reused, planGaps().length > 0)
  const planLoop = planSkip ? { ok: true } : await reviewLoop('plan',
    (round, prev) => agent(`${C()}

Review (read-only) the plan ${wt}/${plan.planPath} against the spec ${wt}/${spec.specPath} and the ${cardRef}.
Blocks (defeito): an acceptance criterion with no task or no test; a task with no verification command; a command that does not exist or does not run in the MEASURED ENVIRONMENT (check scripts, paths and flags in the repository); wrong needsLock; wrong task order; a missing "**Roadmap:** ${RM}" line in the header; a task that edits the roadmap folder ${RM}; an evidence command that does not prove its criterion; a testable criterion labelled human or blocked; a {verify: ...} command of the card replaced instead of kept; a task tier or reviewTier that contradicts the blast radius (opus reviewTier is only for blast radius 2); a task with no boolean external declaration, or an external task with no externalDedupe (how running it twice avoids a duplicate effect); a task whose steps touch anything outside the branch but which declares external false; a task with noCommit true whose steps change or commit a file; an evidence row whose command touches anything outside the branch but which declares external false; an evidence row with a command and no boolean external, or an external one with no externalDedupe; an external effect that the card or the spec requires (a delivery, a send, a deploy) and that no task declared external performs, except merging the target into the integration branch and pushing it, which are the owner's (a criterion that needs them is a human act) (defeito, critical); a task of the plan, or an external effect, marked to run after the merge, in the integration worktree or in the target (defeito, critical); a canonical gate changed (decisao, critical).
THE TASKS THE CODE ACTS ON (read by the script from the plan-tool emit, whose integrity digest it checked; these external and noCommit flags and the files lists decide what is held and how many commits a task must leave, so compare each one with the plan file, and a flag or list that differs from the file is a defect): ${JSON.stringify({ tasks: plan.tasks })}${prev ? `\nIssues from the previous round (${repeatRule()}):\n${prev}` : ''}${RM_CLAUSE()}
Measure: headSha, clean, ${R_COUNT}, measuredPlanBlob = the output of git -C "${wt}" rev-parse "HEAD:${plan.planPath}", run by you; do not copy it from the plan load.
${NO_ASK}`,
      { agentType: REVIEWER, label: `${E}:plan-review${round}`, phase: 'Plan', schema: S_PLANREVIEW, model: 'opus', effort: 'medium' }),
    async (iss, k, tier) => {
      if (!specSeen) {
        const first = await specMeasure()
        if (!first.ok) { specUnread = first.why; return null }
        specSeen = first
      }
      const fx = await agent(`${C()}

Fix the plan ${plan.planPath} according to the review below and commit. Stop after the commit.
${fmt(iss)}${base ? '\n' + frozenRule.trim() : ''}
Every ac of the evidence list is ONLY the criterion id (e.g. AC1), nothing else; if the review reports an ac mismatch, use exactly the expected id.
Return planPath, planBlob (output of git rev-parse HEAD:<planPath>, measured after the commit), roadmapHeader, ac (full list, each command copied verbatim from the file with a table-escaped \\| written as |, with external and externalDedupe) and tasks (full list, with files copied from the plan, noCommit (same rule as the plan stage), tier, reviewTier, needsLock, external and externalDedupe).
Never edit the spec ${spec.specPath}, and never stage or commit it (commit only the plan file): if a finding needs a spec change, leave the spec as it is and say so in your answer; the workflow stops the run when the committed spec changes.
The plan ends with a json data block in the plan/1 schema, which must stay valid: run node "${planTool}" check "${planAbs}" --spec "${specAbs}" before the commit, one simple command per call. Tasks and evidence rows are read from that block, never from your answer.
${NO_ASK}`,
        { agentType: STEP, label: `${E}:plan-fix${k}`, phase: 'Plan', model: tier, effort: effortFor(tier) })
      const again = fx && await loadPlan()
      // Before the plan load is judged: a changed spec can be what makes it fail. A null answer may have changed it too.
      const now = await specMeasure()
      if (!now.ok) { specUnread = now.why; return null }
      if (now.blob !== specSeen.blob) { specMoved = { from: specSeen.blob, to: now.blob, head: specSeen.head }; return null }
      specSeen = now
      if (!fx) return null
      if (!again.ok) { planLoadErr = again; return null }
      const diffs = base ? frozenTaskDiffs(base, again.plan, committedTasks) : []
      if (diffs.length) { fixDiffs = diffs; return null }
      planLoad = again
      plan = planFrom(again, again.blob, false)
      return { status: 'DONE' }
    },
    r => [...reviewTruth(r, plan.reused ? 0 : spec.reused ? 1 : 2, `${TARGET}..HEAD (spec + plan)`), ...planBlobGaps(r), ...planGaps()],
    { tier: 'sonnet', reviewModel: 'opus' })
  if (specMoved) {
    out.rulings = out.decisions = null  // taken from the spec before the change: none is recorded
    const what = `the plan fix changed the spec ${AP.spec} (blob ${specMoved.from} -> ${specMoved.to})`
    out.doNow = `In ${E}, ${what}; no task ran. To restore it, run: git -C "${wt}" checkout ${specMoved.head} -- ${AP.spec} and then: git -C "${wt}" commit -m "${E}: spec restore"${TRAILER ? ` -m "${TRAILER}"` : ''} -- ${AP.spec}`
    return fail('decisao', `${what}. ${out.doNow}`)
  }
  if (specUnread) return fail('infra', `spec load: ${specUnread}`)
  if (fixDiffs) return stopFrozen(fixDiffs, 'the plan fix', '',
    hd(planLoad.head) && `Run: git -C "${wt}" checkout ${hd(planLoad.head)} -- ${AP.plan} and then: git -C "${wt}" commit -m "${E}: plan restore"${TRAILER ? ` -m "${TRAILER}"` : ''} -- ${AP.plan}`,
    'Answer the plan review in notes')
  if (planLoadErr) return planLoadFail(planLoadErr)
  if (!planLoop.ok) return fail(planLoop.kind, planLoop.msg)
  return { specData, planLoad, committedTasks, hasPlanFile, blob0, planBlobNow, specSkip, planSkip }
}

const got = await stage()
const orNull = v => (v === undefined ? null : v)
// A JSON copy: no key crosses to the parent as undefined.
return JSON.parse(JSON.stringify({
  failKind: orNull(got.failKind), msg: orNull(got.msg), doNow: orNull(out.doNow), ops, reviews: out.reviews, concerns: out.concerns, acceptedRisks: out.acceptedRisks, human,
  specRef, specData: orNull(got.specData), spec, plan, planLoad: orNull(got.planLoad), rulings: orNull(out.rulings), decisions: orNull(out.decisions),
  committedTasks: orNull(got.committedTasks), hasPlanFile: orNull(got.hasPlanFile), blob0: orNull(got.blob0), planBlobNow: orNull(got.planBlobNow), specSkip: orNull(got.specSkip), planSkip: orNull(got.planSkip),
}))
