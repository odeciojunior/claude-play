export const hasBlq = (blqIds, id) => (blqIds instanceof Set ? blqIds.has(id) : (blqIds || []).includes(id))
// A critical issue always needs a fix, unless it is an environment limit already registered as a roadmap blocker.
export function isHard(issue, blqIds) {
  const i = issue || {}
  return !i.category || i.category === 'defeito' || i.category === 'decisao'
    || (i.severity === 'critical' && !(i.category === 'ambiente' && hasBlq(blqIds, i.blq)))
}
export function nextTier(tier, sameFindingAgain) {
  if (!sameFindingAgain) return tier
  if (tier === 'haiku') return 'sonnet'
  if (tier === 'sonnet') return 'opus'
  return null
}
export function sameFinding(prevIssues, issues, blqIds, byId) {
  const norm = s => String(s || '').toLowerCase().trim().replace(/\s+/g, ' ')
  return (issues || []).filter(i => isHard(i, blqIds)).some(i =>
    (prevIssues || []).some(p => byId && p.id && i.id ? p.id === i.id : (p.file || '') === (i.file || '') && norm(p.description) === norm(i.description)))
}
export const VERIFY_EXEC = ['test', 'smoke', 'integration']
// Reads the suffix tag from the last "{verify:" up to the item's final "}", so evidence may hold ";", "}" and quotes.
export function parseVerifyTag(item) {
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
export function matchesCriterion(rowAc, card) {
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
export function normalizePlanAc(cardAc, planAc) {
  const cards = cardAc || []
  return (planAc || []).map(p => {
    const a = cards.find(c => matchesCriterion(p.ac, { id: c.id, text: '' })) || cards.find(c => matchesCriterion(p.ac, c))
    return a ? { ...p, ac: a.id } : p
  })
}
export const SEV = s => s === 'critical' || s === 'important'
export function blocking(r) {
  return r && Array.isArray(r.issues) ? r.issues.filter(i => SEV(i.severity)) : []
}
export function fmt(iss) {
  return (iss || []).map((i, k) => `${k + 1}. [${i.severity}${i.category ? '/' + i.category : ''}] ${i.file || ''} ${i.id ? `[${i.id}] ` : ''}${i.description}`).join('\n')
}
export function compact(iss) {
  return { blocking: (iss || []).filter(i => SEV(i.severity)), minor: (iss || []).filter(i => !SEV(i.severity)).length }
}
// What the script itself verifies about a review: blocking issues plus a commit in the range and a clean tree.
// marks = how many of minCommits are bookkeeping marks (started, completion), named in the finding so a fix does not invent a commit.
export function reviewTruth(r, minCommits, label, marks = 0) {
  const iss = [...blocking(r)]
  if (r && r.commitsInRange < minCommits) iss.push({ severity: 'critical', category: 'defeito', description: `fewer commits than expected in the range (${label}: ${r.commitsInRange} < ${minCommits}${marks > 0 ? '; the started and completion marks count; missing a started or completion mark?' : ''})` })
  if (r && !r.clean) iss.push({ severity: 'critical', category: 'defeito', description: 'dirty working tree (uncommitted files)' })
  return iss
}
export const MODEL_RANK = { haiku: 0, sonnet: 1, opus: 2 }
export function maxModel(a, b) {
  return (MODEL_RANK[b] ?? -1) > (MODEL_RANK[a] ?? -1) ? b : a
}
// Single source of the effort for a given tier: haiku low, sonnet and opus medium (the four high calls are literal).
export function effortFor(model) {
  return model === 'haiku' ? 'low' : 'medium'
}
// One review/fix cycle. env = { maxFix, blqIds, reviews, concerns, acceptRisks(stage, issues) }. A finding that reappears after a fix escalates the fixer one tier
// (nextTier); the first escalation earns one extra round so a haiku task can reach opus; a repeat at opus stops the deliverable.
export async function runReviewLoop(env, stage, review, fix, truth, opt = {}) {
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
export function repeatRule() {
  return 'If an item of the previous round is still unresolved, report it again with the exact same file and description as listed (same wording), so the script can detect the repeat; do not reword it.'
}
// The command as compared and as dispatched. On one line only ASCII spaces around the value go away (never an escaped one); a multi-line value is
// never trimmed (heredoc). One pair of backticks around the whole value also goes (a shell would execute it). Quotes always stay.
export function commandKey(s) {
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
export function oneLine(s) { return String(s == null ? '' : s).replace(/\s*[\r\n]+\s*/g, ' ') }
export function shq(s) {
  const v = oneLine(s)
  return /^[A-Za-z0-9_%+=:./-]+$/.test(v) ? v : "'" + v.replace(/'/g, "'\\''") + "'"
}
export const collapseWs = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim()
export const asList = v => (v == null || v === '' ? [] : Array.isArray(v) ? v : [v])
export function skipReview(stage, k, tip) {
  const r = k && k.recorded && k.recorded[stage]
  const ok = (a, b) => typeof a === 'string' && a !== '' && a === b
  return !!r && ok(r.spec, k.spec) && (stage === 'spec' || ok(r.plan, k.plan)) && (stage !== 'final' || (ok(r.tree, k.tree) && ok(r.target, tip) && ok(r.version, k.version)))
}
export function isPrematureRun(out) { return !!out && out.exit === -1 && out.stdout === '' }
export const PREMATURE_FIX = 'Your previous answer came in the same message as the Bash call. Call Bash alone, wait for its result, then answer.'
