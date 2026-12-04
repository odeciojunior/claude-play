export const meta = {
  name: 'release-workflow',
  description: 'Runs E<n> deliverables of a tracked roadmap: discovery, spec, plan, tasks with double review, final review, gates against the baseline, serialized merge with rollback, docs and roadmap',
  whenToUse: 'Automate one or more deliverables of docs/plans/roadmap-*/. Example args: {"deliverables":["E18"],"targetBranch":"release/2026-11-24"} | {"deliverables":"next","phase":"r1-1"} | {"mode":"dry-run"} | {"mode":"plan-only","deliverables":["E19"]}',
  phases: [
    { title: 'Discovery', detail: 'reads config, cards and panel on the target; computes selection and dependencies' },
    { title: 'Preflight', detail: 'target, integration worktree, setup commands, environment and baseline of every gate' },
    { title: 'Setup', detail: 'worktree and install per deliverable' },
    { title: 'Spec', detail: 'autonomous brainstorming, review loop, human-input gate' },
    { title: 'Plan', detail: 'writing-plans, review loop, "running" record' },
    { title: 'Implementation', detail: 'one task per implementer, spec review, quality review, git truth' },
    { title: 'Final review', detail: 'sync with the target and review of the whole branch (2 lenses if critical)' },
    { title: 'Gates', detail: 'numeric gates against the baseline; locked resources serialized; reviewed fixes' },
    { title: 'Merge', detail: 're-sync, merge, conflict review, post-merge gates, verified rollback' },
    { title: 'Docs', detail: 'docs stage, roadmap-tracker and independent measurement' },
    { title: 'Report', detail: 'git truth, report and operator actions' },
  ],
}

// roadmap-release workflow script. Self-contained: no imports, no filesystem or Node API.
// Runtime API: agent(prompt, {label, phase, model, schema}), phase(), log(), args, budget, parallel(). Project settings come from args.config (validated by scripts/preflight.mjs).
//
// ARGS (all optional except config)
//   config: release config validated by preflight.mjs (gates, install, setup, locks, projectContext, conflictRules...)
//   runToken: new on each preflight; in the first agent call (the early measure when it runs, then the discovery read), so a resume
//     with resumeFromRunId reruns everything live; never returned in resumeArgs/resumeWith. Without it no authorized external task is launched
//   deliverables: string[] | "next" | "ready" | "all" (default "next")   phase, priority, track: filters on card attributes
//   targetBranch: where deliverables merge (default: config.releaseBranch, else the roadmap releaseBranch, else "integracao/<slug>"); with it or config.releaseBranch, plus repo, a run measures the gates before the discovery
//   baseBranch: where the target is created from when missing (default: the roadmap integrationBranch)
//   allowIntegrationBranch (false): allows targetBranch == integrationBranch
//   mode: "run" | "plan-only" | "dry-run"   autoDeps (false)   force (false)
//   maxParallel (3, 1 while config.generated unless parallelOk)   maxFixRounds (2)   keepBranches (false)   maxDeliverables (12)
//   parallelOk (false): with a generated config, true lets maxParallel apply; only from args, never from the config; never returned in resumeArgs/resumeWith
//   minBudgetPerDeliverable (700000; 150000 in plan-only): only with a token goal; checked before the preflight
//   overrideDonot: ["E19"] releases a deliverable vetoed by the roadmap "do not" block
//   acceptRisks: ["E18"] accepts a critical risk on a direct merge into the integrationBranch
//   acceptRedBaseline (false): lets the run go on with a red baseline
//   acceptIntegrityAlerts: { "E18": "<full merge SHA>" } on resume: accepts the hard test-integrity alerts of exactly that merge (they become a concern); only read from args
//   wtRoot (required): where worktrees are created; the skill passes <dirname(repo)>/<basename(repo)>-wt   roadmap, repo, today: detected when absent
//   authorizeExternal: ["gate:G3", "E18:T4", "E18:T4@<fp>", "E18:AC1", "E18:AC1@<fp>", "checkout:<target>", { item, mark }]: external effects the owner authorizes (only a person sets it).
//     A bare E18:T4 or E18:AC1 binds to the plan fingerprint on first use; a redone plan invalidates the binding
//   notes: { E19: "owner instruction or answer" } (also used to resume)
//   approveRulings: { "E8": ["R2:<key>"] }: releases a costly irreversible spec ruling (the key is shown in the approve-ruling operator action and
//     ties the approval to the decision text). Only a person sets it; never returned in resumeArgs or resumeWith
//   trailer, branchPrefix ("feat/")
//
// RETURN: { status: done|partial|needs-operator|error, operatorActions[], resumeArgs, selection,
//           results[], ownerReview { acceptedRisks[], decisionsPending[], criteriaOpen[] }, truth, lastGood, reportPath (null when no report file was written) }
// The workflow never asks during the run: it stops the run (preflight) or the deliverable (blocking human
// input, decision against a DEC, defect without a fix) and returns operatorActions with resumeArgs.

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
  return !!r && ok(r.spec, k.spec) && (stage === 'spec' || ok(r.plan, k.plan)) && (stage !== 'final' || (ok(r.tree, k.tree) && ok(r.target, tip)))
}
// </embed>
function cleanSlug(s, id) {
  return String(s || 'entrega').toLowerCase().replace(new RegExp('^' + String(id).toLowerCase() + '[-_]*'), '').replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'entrega'
}

// A merge on the target without a post-merge status means an interrupted run: validation and docs are still missing.
function isUnfinished(card, statuses) {
  const after = [...(statuses.integrated || []), statuses.onBranch, statuses.discarded]
  return !!card && !!card.mergeFound && !after.includes(card.status)
}

// Interrupted merges the selection leaves out: anything merged after them would be measured on an unvalidated target.
function unfinishedOutside(cards, statuses, order) {
  return (cards || []).filter(c => isUnfinished(c, statuses) && !(order || []).includes(c.id)).map(c => c.id)
}

// Panel Status cell, same rules as parseStatus of the roadmap checker: segments split by ";", each "[label:] status[ (note)]".
function stripStatusNote(seg) {
  const s = seg.trimEnd()
  if (!s.endsWith(')')) return s
  let depth = 0
  for (let i = s.length - 1; i >= 0; i--) {
    if (s[i] === ')') depth++
    else if (s[i] === '(' && --depth === 0) return s.slice(0, i).trimEnd()
  }
  return s
}
function statusSegments(cell) {
  return String(cell == null ? '' : cell).split(';').map(s => s.trim()).filter(Boolean).map(seg => {
    const noNote = stripStatusNote(seg)
    const at = noNote.indexOf(':')
    return at >= 0 ? { label: noNote.slice(0, at).trim().toLowerCase(), status: noNote.slice(at + 1).trim() } : { label: '', status: noNote.trim() }
  })
}
// The single status this workflow acts on. Finished when the code segment (or the only, unlabelled status) is integrated or
// on-branch, even with acceptance still blocked; otherwise blocked if any segment is; otherwise the first open segment.
function cardStatus(cell, statuses) {
  const segs = statusSegments(cell)
  if (!segs.length) return ''
  const finished = s => (statuses.integrated || []).includes(s) || s === statuses.onBranch
  const code = segs.find(s => /^(code|c[oó]digo)$/.test(s.label)) || (segs.length === 1 && !segs[0].label ? segs[0] : null)
  if (code && finished(code.status)) return code.status
  if (segs.some(s => s.status === statuses.blocked)) return statuses.blocked
  return (segs.find(s => !finished(s.status) && s.status !== statuses.discarded) || segs[0]).status
}
// The script does not trust the discovery agent's onTarget for partial or unfinished rows: the ancestor rules only hold
// when the single status (see cardStatus) is an integrated or on-branch word; a merge found in the history always holds.
function onTargetEffective(c, statuses) {
  return !!c.mergeFound || (!!c.onTarget && ((statuses.integrated || []).includes(c.status) || c.status === statuses.onBranch))
}

function selectDeliverables({ cards, statuses, selector, filters, heldBy, overrideDonot, autoDeps, force, maxDeliverables, explain }) {
  const byId = Object.fromEntries(cards.map(c => [c.id, c]))
  const notes = []
  const skipped = []
  const fail = error => ({ order: [], skipped, notes, error })
  const done = c => !!c && ((c.onTarget && !isUnfinished(c, statuses)) || c.status === statuses.discarded)
  const satisfied = id => done(byId[id])
  // With explain, each missing dependency carries why it is missing.
  const why = d => !byId[d] ? 'no card' : isUnfinished(byId[d], statuses) ? 'interrupted merge' : byId[d].onTargetEvidence || byId[d].status
  const listDeps = ids => explain ? ids.map(d => d + ': ' + why(d)).join('; ') : ids.join(', ')
  const f = filters || {}
  const pool = cards.filter(c => (!f.phase || c.phase === f.phase) && (!f.priority || c.priority === f.priority) && (!f.track || c.track === f.track))
  const held = heldBy instanceof Map ? heldBy : new Map(Object.entries(heldBy || {}))
  const override = overrideDonot || []
  // A dependency cycle among cards still open is an error under every selector.
  const roots = Array.isArray(selector) ? selector.filter(id => byId[id]) : pool.map(c => c.id)
  const state = {}
  const stack = []
  const visit = id => {
    if (state[id] === 2 || !byId[id] || done(byId[id])) return null
    if (state[id] === 1) return stack.slice(stack.indexOf(id))
    state[id] = 1; stack.push(id)
    for (const d of byId[id].deps) { const cyc = visit(d); if (cyc) return cyc }
    stack.pop(); state[id] = 2
    return null
  }
  for (const id of roots) { const cyc = visit(id); if (cyc) return fail('cycle or invalid dependency among: ' + cyc.join(', ')) }
  const sel = selector === undefined || selector === null ? 'next' : selector
  const want = new Set()
  if (Array.isArray(sel)) {
    const unknown = sel.filter(id => !byId[id])
    if (unknown.length) return fail('unknown deliverables: ' + unknown.join(', '))
    for (const id of sel) {
      if (done(byId[id]) && !force) notes.push(id + ': already done on the target (' + byId[id].status + '); use force to redo it')
      else want.add(id)
    }
    if (autoDeps) {
      const add = id => { for (const d of byId[id].deps) if (byId[d] && !satisfied(d) && !want.has(d)) { want.add(d); add(d) } }
      for (const id of [...want]) add(id)
    }
  } else if (sel === 'next' || sel === 'ready' || sel === 'all') {
    const cand = pool.filter(c => !done(c))
    for (const c of cand.filter(c => c.status === statuses.blocked)) notes.push(c.id + ': status "' + statuses.blocked + '" on the roadmap; left out of "' + sel + '" (run with deliverables:["' + c.id + '"] once it is resolved)')
    const open = cand.filter(c => c.status !== statuses.blocked)
    if (sel === 'all') open.forEach(c => want.add(c.id))
    else {
      let changed = true
      while (changed) {
        changed = false
        for (const c of open) {
          if (want.has(c.id)) continue
          if (c.deps.every(d => satisfied(d) || (sel === 'next' && want.has(d)))) { want.add(c.id); changed = true }
        }
      }
      for (const c of open.filter(c => !want.has(c.id))) notes.push(c.id + ': outside the selection (pending dependencies: ' + listDeps(c.deps.filter(d => !satisfied(d) && !want.has(d))) + ')')
    }
  } else return fail('invalid deliverables: ' + JSON.stringify(sel))
  for (const id of [...want]) {
    if (held.has(id) && !override.includes(id)) { want.delete(id); skipped.push({ id, reason: 'vetoed by the roadmap "do not" block (' + held.get(id) + '); use overrideDonot:["' + id + '"] if the veto no longer applies' }) }
  }
  const order = []
  const pending = new Set(want)
  let progress = true
  while (pending.size && progress) {
    progress = false
    for (const id of [...pending]) {
      const deps = byId[id].deps
      const missing = deps.filter(d => !satisfied(d) && !want.has(d))
      if (missing.length) { pending.delete(id); want.delete(id); skipped.push({ id, reason: 'dependencies not met on the target and outside the selection: ' + listDeps(missing) }); progress = true; continue }
      if (deps.every(d => satisfied(d) || order.includes(d))) { order.push(id); pending.delete(id); progress = true }
    }
  }
  if (pending.size) return fail('cycle or invalid dependency among: ' + [...pending].join(', '))
  const max = Number.isInteger(maxDeliverables) && maxDeliverables >= 1 ? maxDeliverables : 12
  const cut = order.length > max ? order.splice(max) : []  // a topological prefix keeps dependencies satisfied
  for (const id of cut) skipped.push({ id, reason: 'above maxDeliverables (' + max + '); each run is limited to 1000 agents' })
  for (const id of order) if (byId[id].criticalMissing) notes.push(id + ': card without the critical attribute (treated as not critical)')
  return { order, skipped, notes }
}
// ---- gates: generic measurement and baseline comparison
// def = { name, kind: 'exit'|'tests', invariant?, ignoreFailuresWhenChanged?: { paths, failurePrefix } }; result = { name, ran, exit, total, skipped, failedNames }; baseline = map name -> result
// A test name without its file prefix (path/of/file.test.mjs::name): the extractor and the agent may differ in it.
function nameKey(n) { return String(n).replace(/^[^\s:]+\.[A-Za-z0-9]+::/, '') }
function gateSubset(xs, base) {
  const keys = (base || []).map(nameKey)
  return (xs || []).every(x => keys.includes(nameKey(x)))
}
// One gate result from the JSON line of capture.mjs the agent copied (null when it does not check against expect = { nonce, cmdDigest }): the exit always
// comes from it; total, skipped and names come from its extract, except for a format the extractor does not know or a gate that ignores failures
// (the agent's, marked fallback). A cut list of names carries failedNamesCut.
function gateFromCapture(def, g, expect) {
  // ran=false (the command could not run, so there is no capture line): kept as reported, with exit -1 when the agent gave none.
  if (g && g.ran === false) return { name: def.name, ran: false, exit: Number.isInteger(g.exit) ? g.exit : -1 }
  const raw = g && typeof g.capture === 'string' ? g.capture : null
  if (raw === null || !checkCapture(raw, expect).ok) return null
  const o = JSON.parse(raw.replace(/\s+$/, ''))
  if (!Number.isInteger(o.exit)) return null
  const r = { name: def.name, ran: true, exit: o.exit }
  if (typeof o.path === 'string') r.log = o.path
  if (def.kind !== 'tests') return r
  const e = o.extract
  if (e && e.format !== 'unknown' && !def.ignoreFailuresWhenChanged && Number.isInteger(e.total) && Array.isArray(e.failedNames)) {
    return { ...r, total: e.total, skipped: Number.isInteger(e.skipped) ? e.skipped : 0, failedNames: e.failedNames, ...(e.failedNamesCut > 0 ? { failedNamesCut: e.failedNamesCut } : {}), ...(typeof o.path === 'string' && typeof o.sha256 === 'string' ? { outPath: o.path, outSha: o.sha256 } : {}) }
  }
  return { ...r, total: g.total, skipped: g.skipped, failedNames: g.failedNames || [], fallback: true }
}
// Why gateFromCapture gives no result (null when it gives one): the same checks over the same data.
function captureRejection(g, expect) {
  if (g && g.ran === false) return null
  const raw = g && typeof g.capture === 'string' ? g.capture : null
  if (raw === null) return 'no capture line'
  const v = checkCapture(raw, expect)
  let o = null
  try { o = JSON.parse(raw.replace(/\s+$/, '')) } catch {}
  if (v.ok) return Number.isInteger(o.exit) ? null : 'the capture exit is not an integer'
  return v.why + ('expected' in v ? `, expected ${v.expected}, got ${v.got}` : '') + (o && o.tool === 'capture' && typeof o.path === 'string' ? `, path ${o.path}` : '')
}
// gateWhy (gate name -> why it stayed out of gates) is always the script's, never the agent's.
function capturedMeasure(defs, m, nonceOf) {
  if (!m || typeof m !== 'object') return m
  const gates = [], why = []
  for (const [i, d] of (defs || []).entries()) {
    const g = gateResult(m, d.name), expect = { nonce: nonceOf(i), cmdDigest: commandDigest({ bash: oneLine(d.cmd) }) }
    const r = gateFromCapture(d, g, expect)
    if (r) gates.push(r)
    else why.push([d.name, captureRejection(g, expect)])
  }
  return { ...m, gates, gateWhy: Object.fromEntries(why) }
}
function gateShaMatch(x, y) {
  return !!x && !!y && (x.startsWith(y) || y.startsWith(x))
}
// A headSha only counts as a reference when it is a full SHA (a copy error from the model yields a wrong length).
function fullSha(x) {
  return typeof x === 'string' && /^[0-9a-f]{40}([0-9a-f]{24})?$/.test(x)
}
// An agent may copy a SHA with a trailing newline or in uppercase; compare it trimmed and lowercase.
function normSha(x) {
  return typeof x === 'string' ? x.trim().toLowerCase() : x
}
// A SHA an agent returns as a reference: the normalized full SHA, or null.
function fullRef(x) { const s = normSha(x); return fullSha(s) ? s : null }
function gateResult(m, name) {
  return ((m && m.gates) || []).find(g => g && g.name === name)
}
function gateCoherent(def, r) {
  if (!r) return false
  if (def.kind === 'tests') return (r.exit === 0) === !(r.failedNames || []).length
  return true
}
function validMeasure(m, expectedSha, gateDefs) {
  return !!m && m.clean === true && fullSha(normSha(m.headSha)) && (!expectedSha || gateShaMatch(normSha(m.headSha), normSha(expectedSha)))
    && (gateDefs || []).every(def => gateCoherent(def, gateResult(m, def.name)))
}
// Evidence measure: clean, at a full SHA matching exp (when given), and the state preparation ok when it is required.
function validEvidence(x, exp, needsBefore) {
  return !!x && x.clean === true && fullSha(normSha(x.headSha)) && (!exp || gateShaMatch(normSha(x.headSha), normSha(exp))) && (!needsBefore || x.beforeOk === true)
}
const removedN = n => (Number.isInteger(n) && n > 0 ? n : 0)
function gatePasses(def, result, baselineResult, removed = 0) {
  if (!result || result.ran === false) return false
  const b = baselineResult || null
  if (def.invariant) return result.exit === 0
  if (def.kind === 'exit') return result.exit === 0 || (!!b && b.exit !== 0)
  const names = result.failedNames || []
  if (result.exit !== 0 && (!names.length || result.failedNamesCut > 0)) return false
  if (!(result.exit === 0 || gateSubset(names, b && b.failedNames))) return false
  return (result.total || 0) >= Math.max(1, ((b && b.total) || 0) - removedN(removed)) && (result.skipped || 0) <= ((b && b.skipped) || 0)
}
function gateEffective(def, r, changedFiles) {
  const ign = def.ignoreFailuresWhenChanged
  if (!r || !ign) return r
  const touched = (changedFiles || []).some(f => (ign.paths || []).some(p => String(f).startsWith(p)))
  if (!touched) return r
  const names = (r.failedNames || []).filter(n => !String(n).startsWith(ign.failurePrefix))
  const allIgnored = (r.failedNames || []).length > 0 && names.length === 0
  return Object.assign({}, r, { failedNames: names, exit: allIgnored ? 0 : r.exit })
}
// removed: gate name -> verified removed tests.
function allPass(defs, m, baseline, changedFiles, removed = {}) {
  const failures = (defs || []).filter(def => {
    const r = gateEffective(def, gateResult(m, def.name), changedFiles)
    const n = def.invariant || def.ignoreFailuresWhenChanged || (r && r.fallback) ? 0 : (removed || {})[def.name]
    return !gatePasses(def, r, (baseline || {})[def.name], n)
  }).map(def => def.name)
  return { ok: failures.length === 0, failures }
}
// Baseline red: an exit gate failing, a tests gate with no tests (or incoherent), or a violated invariant.
function isRedBaseline(defs, baseline) {
  return (defs || []).filter(def => {
    const r = (baseline || {})[def.name]
    if (!r || r.ran === false) return true
    if (def.invariant || def.kind === 'exit') return r.exit !== 0
    return !(r.total > 0) || !gateCoherent(def, r)
  }).map(def => def.name)
}
// Tests gates that measured no tests: gatePasses fails them at total 0, so accepting a red baseline cannot help.
function zeroTestGates(defs, baseline) {
  return (defs || []).filter(def => {
    const r = (baseline || {})[def.name]
    return def.kind === 'tests' && !def.invariant && !!r && r.ran !== false && !(r.total > 0)
  }).map(def => def.name)
}
// Tests gates failing only by a lower total.
function totalOnlyGates(defs, m, base, changedFiles) {
  return (defs || []).filter(def => {
    const r = gateResult(m, def.name)
    const b = (base || {})[def.name]
    if (def.kind !== 'tests' || def.invariant || def.ignoreFailuresWhenChanged || !r || r.ran === false || r.fallback || !b) return false
    const names = r.failedNames || []
    if (r.exit !== 0 && (!names.length || r.failedNamesCut > 0 || !gateSubset(names, b.failedNames))) return false
    return (r.skipped || 0) <= (b.skipped || 0) && (r.total || 0) < (b.total || 0)
  }).map(def => def.name)
}
function mergeFloor(baseline, branchMeasure, removed = {}) {
  const floor = JSON.parse(JSON.stringify(baseline || {}))
  for (const name of Object.keys(floor)) {
    const br = gateResult(branchMeasure, name)
    if (!br || typeof br.total !== 'number') continue
    floor[name].total = Math.max((floor[name].total || 0) - (floor[name].fallback ? 0 : removedN((removed || {})[name])), br.total - (floor[name].failedNames || []).length)
  }
  return floor
}
// ---- reviews, acceptance evidence and resume
// Issue = { severity, category?, description, file?, blq? }
// The result of an evidence row, by id or position; the trimmed command must always be the one the plan binds.
function matchEvidence(results, row, idx) {
  const cmd = s => String(s == null ? '' : s).trim()
  const rs = results || []
  const same = r => !!r && cmd(r.command) === cmd(row.command)
  return rs.find(r => r.ac === row.ac && same(r)) || (same(rs[idx]) ? rs[idx] : undefined)
}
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
// BLQ ids cited by a blocked tag of the card that the roadmap no longer registers (closed): no run until the tag changes.
function closedBlockers(cardAc, blqIds) {
  const out = []
  for (const a of cardAc || []) {
    const t = a.tag
    if (t && !t.invalid && t.kind === 'blocked' && t.blq && !hasBlq(blqIds, t.blq) && !out.includes(t.blq)) out.push(t.blq)
  }
  return out
}
// Highest k such that tasks 1..k are all committed; a gap is where the run resumes.
function lastContiguousDone(tasks, doneMap) {
  let last = 0
  for (const t of tasks || []) { if ((doneMap || {})[t.n]) last = t.n; else break }
  return last
}
// An interrupted merge always finishes first, even under force: new deliverables must keep waiting for it.
function resumeAction(card, statuses) {
  return isUnfinished(card, statuses) ? 'finish-merge' : 'run'
}
// ---- issues and per-task prompts
function splitRefuted(iss, v) {
  const keep = [], refuted = []
  iss.forEach((i, k) => {
    const m = ((v && v.verdicts) || []).filter(x => x.n === k + 1)
    m.length === 1 && m[0].refuted === true && /\S/.test(m[0].reason || '') ? refuted.push({ ...i, reason: m[0].reason }) : keep.push(i)
  })
  return { keep, refuted }
}
// Restricted: every open finding has an id.
function restrictedRound(c) {
  const p = c.was && c.was.iss, t = c.taskReview
  return t && t.restricted && p && p.length && p.every(i => i.id)
}
// Restricted: new findings and open ones no verdict closed.
function taskIssues(r, c) {
  let iss = r.issues
  if (restrictedRound(c)) {
    const now = r.issues || [], gone = [...(r.verdicts || []).filter(v => !v.open), ...now]
    iss = [...now, ...c.was.iss.filter(p => !gone.some(i => i.id === p.id))]
  }
  return iss
}
// The route of the plan/1 emit (recalculated from the score, checked against the emitted one) drives the implementer model and effort; the task reviewer is opus by default.
function implModel(task) {
  const t = task && task.route && task.route.tier
  return ['haiku', 'sonnet', 'opus'].includes(t) ? t : 'sonnet'
}
function implEffort(task) {
  const e = task && task.route && task.route.effort
  return ['low', 'medium', 'high'].includes(e) ? e : effortFor(implModel(task))
}
function reviewModelFor() {
  return 'opus'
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
// Criteria left open for a human: a human/blocked tag or any human/blocked plan row opens it, even next to a test row.
// Plan rows that match no card criterion are walked too.
function criteriaOpen(cardAc, planAc) {
  const open = k => k === 'human' || k === 'blocked'
  const out = []
  const seen = new Set()
  const add = (ac, kind, blq) => { if (!seen.has(ac)) { seen.add(ac); out.push({ ac, kind, blq }) } }
  for (const a of cardAc || []) {
    const t = a.tag && !a.tag.invalid ? a.tag : null
    const row = (planAc || []).find(p => matchesCriterion(p.ac, a) && open(p.kind))
    if (t && open(t.kind)) add(a.id, t.kind, t.blq || (row && row.kind === t.kind ? row.blq : undefined))
    else if (row) add(a.id, row.kind, row.blq)
  }
  for (const p of planAc || []) if (open(p.kind) && !(cardAc || []).some(a => matchesCriterion(p.ac, a))) add(p.ac, p.kind, p.blq)
  return out
}
// ctx = { base, envFacts, baseline, E, wt, planPath, specPath, start, locks[], round?, prev? }
function briefing(ctx) {
  return `${ctx.base}\nENVIRONMENT MEASURED IN THE PREFLIGHT: ${ctx.envFacts || '(not reported)'}\nGATES AT THE BASE OF THE TARGET (a failure is pre-existing only if it is listed here): ${ctx.baseline || '(none)'}`
}
function lockNote(locks) {
  return locks && locks.length ? `You HOLD the lock(s): ${locks.join(', ')}.` : 'You hold no lock.'
}
// mark = { E, target }: the implementer guard of a launch, right before the effect; it is the first live call when a resume replayed every call before it.
function externalNote(authorizedExternal, task, mark) {
  const first = mark && mark.E && mark.target ? `Immediately before the effect (before its duplicate check, after any code, test or lock need, so a BLOCKED for a lock writes nothing): in ${mark.target}..HEAD, if a commit whose subject starts "${mark.E} T${task.n} started" is newer than the newest one starting "${mark.E} T${task.n} launching", return NEEDS_HUMAN at once, say the effect may have started in an earlier run, and do not run the effect. Otherwise commit --allow-empty "${mark.E} T${task.n} started" (git reset -q first) and only then run the duplicate check and the effect. ` : ''
  return authorizedExternal
    ? `${first}This task is external and the person AUTHORIZED it (authorizeExternal): perform the effect at most once, first applying its duplicate check: ${task.externalDedupe}. That authorization is already given: do not return a humanInput asking for it. If you need a person, return NEEDS_HUMAN and say in the summary whether the effect started; report DONE or DONE_WITH_CONCERNS only when the effect finished or does not apply. Run it from the deliverable worktree you work in: the integration worktree does not have this branch's code until the merge. Before the effect, only read (the duplicate check is a read); never run the effect command itself, nor a script that runs it against the real target, as a pre-check or a test. Tests on a fixture or a fake target are not the effect. The effect is what the task changes or sends outside the branch (the real target). A task check that runs the effect, or a script that runs it against the real target, is not a pre-check or a test but the single run of the effect: run it once, after the duplicate check; its output is that check's result. Never repeat it, not even to confirm or after a failure (then return NEEDS_HUMAN). Checks that only read, or that run on a fixture or a fake target, may run as often as needed. This task is exempt from test-first.`
    : 'Do NOT perform any external effect in this task.'
}
// A task whose plan says it changes no file and makes no commit (noCommit, checked by the plan review, and an empty files list)
// makes no commit of its own: only marks may be in its review range. An empty list alone may be a reading failure.
function noFiles(task) {
  return !!task && task.noCommit === true && Array.isArray(task.files) && task.files.length === 0
}
function buildImplPrompt(ctx, task) {
  return `${briefing(ctx)}

WORKING DIRECTORY: the deliverable worktree ${ctx.wt}. Your shell does not start there and cd does not carry to the next call: run every command with absolute paths under ${ctx.wt} or git -C "${ctx.wt}" (a check written with relative paths runs with them made absolute there); a command that depends on the current directory uses the tool's own directory flag (npm --prefix ${ctx.wt}, make -C ${ctx.wt}, go -C ${ctx.wt}, node --test ${ctx.wt}/tests/...); never cd, never chain with &&.
Implement ONLY Task ${task.n} ("${task.title}") of the plan ${ctx.wt}/${ctx.planPath}, in that worktree (no task of the plan runs in the integration worktree). STOP after this task: do not start the next one. ${lockNote(ctx.locks)}
${externalNote(ctx.authorizedExternal, task, { E: ctx.E, target: ctx.target })}
Run the task's checks; a failure is pre-existing only if it is in the BASE of the target or listed as expected in the plan. ${noFiles(task) ? 'This task changes no file: make no commit of your own (the plan lists no files for it).' : `Commit "${ctx.E} T${task.n}: ..." with only the task's files (plan list: ${(task.files || []).join(', ') || 'see the plan'}).`}${task.testFirst === true && !ctx.authorizedExternal ? '\nThis is a test-first task: write the test, run it and report the failure before implementing.' : task.testFirst && task.testFirst.exempt ? `\nThis task is exempt from test-first: ${task.testFirst.exempt}.` : ''}${ctx.capture ? `\nCAPTURE: node "${ctx.capture.path}" run --nonce ${ctx.capture.noncePrefix}<k> --task ${ctx.capture.task} --cwd ${shq(ctx.wt)} --brief -- <command>` : ''}`
}
// Failures show at the end of the output, so a long output keeps its tail.
function tailOf(output) {
  const o = String(output || '')
  return o.length > 3000 ? '[...truncated...]\n' + o.slice(-3000) : o
}
// The capture.mjs line copied into a check output, or null.
function captureLine(output) {
  try { const o = JSON.parse(String(output).trim()); return o && o.tool === 'capture' && o.error === undefined ? o : null } catch { return null }
}
function fmtChecks(checks) {
  if (!checks || !checks.length) return '(no checks reported)'
  return checks.map(c => {
    const o = captureLine(c.output)
    return o ? `$ ${c.command}\nexit ${o.exit}\npath: ${o.path}\nsha256: ${o.sha256}\n${o.tail === undefined ? 'output: read the file at path (Read, offset/limit)' : tailOf(o.tail)}` : `$ ${c.command}\nexit ${c.exit}\n${tailOf(c.output)}`
  }).join('\n---\n')
}
function buildTaskReviewPrompt(ctx, task, kind, impl) {
  const rr = restrictedRound(ctx), w = ctx.wt
  return `${briefing(ctx)}

Mode: ${rr ? 'restricted, ' : ''}${kind}. Task ${task.n} ("${task.title}"), plan ${w}/${ctx.planPath}, spec ${w}/${ctx.specPath}.
Range: ${ctx.diffPath ? `node "${ctx.pluginRoot}/scripts/review-package.mjs" "${w}" ${rr ? ctx.was.head : ctx.start} HEAD "${ctx.diffPath}"` : `git -C "${w}" log -p ${ctx.start}..HEAD`}.${ctx.rangeNote || ''}
Summary: ${impl && impl.summary || '(none)'}
${fmtChecks(impl && impl.checks)}${ctx.prev ? `
Previous:
${ctx.prev}` : ''}
Measure: git -C "${w}" rev-list --count ${ctx.start}..HEAD`
}
// ---- merge stage helpers
// Delta of the target brought in by a late sync: only docs or roadmap files need no review. An empty delta needs none.
function needsDeltaReview(changedFiles, roadmapDir, docsPrefixes) {
  const prefixes = [roadmapDir, ...(docsPrefixes || [])].filter(Boolean)
  if (!Array.isArray(changedFiles)) return true  // an unknown delta is never skipped
  return changedFiles.some(f => !prefixes.some(p => String(f).startsWith(p)))
}
// Why a measure does not count, naming the offending gate; empty when valid.
function measureProblems(m, expectedSha, gateDefs) {
  if (!m) return ['no measure returned']
  const out = []
  if (m.clean !== true) out.push('dirty tree')
  if (!fullSha(normSha(m.headSha))) out.push('headSha is not a full SHA: ' + m.headSha)
  if (expectedSha && !gateShaMatch(normSha(m.headSha), normSha(expectedSha))) out.push('measured at commit ' + m.headSha + ', expected ' + expectedSha)
  for (const def of gateDefs || []) {
    const r = gateResult(m, def.name)
    if (!r) out.push('gate ' + def.name + ' missing from the measure' + (m.gateWhy && Object.hasOwn(m.gateWhy, def.name) ? ': ' + m.gateWhy[def.name] : ''))
    else if (!gateCoherent(def, r)) out.push('gate ' + def.name + ': exit ' + r.exit + ' disagrees with its failing names')
  }
  return out
}
const lockList = def => (def.needsLock == null || def.needsLock === '' ? [] : Array.isArray(def.needsLock) ? def.needsLock : [def.needsLock])
// Gates that share the same lock set are measured by one agent that holds those locks; the unlocked group comes first.
function gateGroups(defs) {
  const groups = new Map()
  groups.set('', { locks: [], defs: [] })
  for (const def of defs || []) {
    const locks = [...lockList(def)].sort()
    const key = locks.join('+')
    if (!groups.has(key)) groups.set(key, { locks, defs: [] })
    groups.get(key).defs.push(def)
  }
  return [...groups.values()].filter(g => g.defs.length)
}
function refreshBaseline(base, defs, m, changedFiles) {
  const next = JSON.parse(JSON.stringify(base || {}))
  for (const def of defs || []) {
    const r = gateEffective(def, gateResult(m, def.name), changedFiles)
    if (r) next[def.name] = JSON.parse(JSON.stringify(r))
  }
  return next
}
// integ = { deletedTests, removedAsserts, skipsAdded, prodChanged, assertsAdded }; removedAsserts -1 means unmeasured.
function integrityHardAlerts(integ) {
  if (!integ || integ.removedAsserts < 0) return []
  return [
    ...((integ.deletedTests || []).length ? ['deleted test files: ' + integ.deletedTests.join(', ')] : []),
    ...(integ.removedAsserts > 0 ? [integ.removedAsserts + ' assertions removed without replacement'] : []),
    ...(integ.skipsAdded > 0 ? [integ.skipsAdded + ' tests skipped, focused or commented out'] : []),
  ]
}
// The measure without the deleted test files in covered (exact strings only); every other figure stays.
function integrityNetOfDeclared(integ, covered) {
  return integ && { ...integ, deletedTests: (integ.deletedTests || []).filter(f => !covered.includes(f)) }
}
function integrityHeuristicAlerts(integ) {
  if (!integ || integ.removedAsserts < 0) return []
  return integ.prodChanged > 0 && integ.assertsAdded === 0 ? [integ.prodChanged + ' code files changed with no new assertion'] : []
}
function integrityAlerts(integ) {
  return [...integrityHardAlerts(integ), ...integrityHeuristicAlerts(integ)]
}
// The operator's acknowledgement covers one deliverable at one exact merge SHA, never a prefix or another merge.
function integrityAckMatches(ack, E, sha) {
  return !!ack && typeof ack === 'object' && typeof ack[E] === 'string' && !!sha && ack[E] === sha
}
const resultTxt = r => (r ? 'exit ' + r.exit + (typeof r.total === 'number' ? ', total ' + r.total + ', skipped ' + (r.skipped || 0) + ', failing [' + (r.failedNames || []).join(', ') + ']' + (r.failedNamesCut > 0 ? ' +' + r.failedNamesCut + ' cut' : '') : '') + (r.fallback ? ' (fallback: figures from the agent, not from capture)' : '') + (r.log ? ', log ' + r.log : '') : 'not measured')
function gateSummary(defs, m, base) {
  if (!m) return 'not measured'
  return (defs || []).map(d => d.name + ': ' + resultTxt(gateResult(m, d.name)) + ' (baseline: ' + resultTxt((base || {})[d.name]) + ')').join(' | ')
}
// A merge counts only if its first parent is the pre-merge target and its second parent is the validated branch head.
function mergeParentsOk(mg, preSha, validatedSha) {
  return !!mg && !!mg.mergeCommit && gateShaMatch(mg.firstParent, preSha) && gateShaMatch(mg.secondParent, validatedSha)
}
// Resume args as shown to the report agent: the config is long and already known to the caller.
// approveRulings and parallelOk are typed by the person: they never go back in resume args.
function withoutApprove(args) {
  if (!args || typeof args !== 'object') return args
  const { approveRulings, parallelOk, ...rest } = args
  return rest
}
function withoutConfig(resumeWith) {
  if (!resumeWith) return resumeWith
  const { config, notes, trackerCli, ...rest } = resumeWith
  return rest
}
function postMergeFixArgs(mergeSha, roadmapDir, docsPaths) {
  const skip = [...new Set([roadmapDir, ...(docsPaths || [])].filter(Boolean))].map(p => ':!' + p)
  return ['log', '--first-parent', '--no-merges', '--format=%H%x09%s', mergeSha + '..HEAD', '--', '.', ...skip]
}
// Commits of other deliverables are theirs to review; everything else after the merge counts, whatever its subject.
function postMergeFixes(commits, E) {
  return (commits || []).filter(c => {
    const m = /^(E\d+) /.exec(c.subject || '')
    return !m || m[1] === E
  })
}

function isOwnWorktree(path, wtRoot) {
  const norm = p => String(p == null ? '' : p).replace(/[\\]/g, '/').replace(/\/+$/, '')
  const a = norm(path), b = norm(wtRoot) + '/_integracao'
  return /^[A-Za-z]:/.test(a) ? a.toLowerCase() === b.toLowerCase() : a === b
}
// Deterministic 32-bit FNV-1a; 8 hex digits. With a planBlob that looks like a git object id (40-64 hex) the hash depends only on it (the agent
// retranscribes the task fields on each run). Without a valid blob it falls back to the tasks (n, trimmed title, sorted files, external, externalDedupe).
function planFingerprint(tasks, planBlob = '') {
  const raw = String(planBlob || '').trim()
  const blob = /^[0-9a-f]{40,64}$/.test(raw) ? raw : ''
  const str = blob
    ? JSON.stringify([blob])
    : JSON.stringify(['', (tasks || []).map(t => [t.n, String(t.title || '').trim(), [...(t.files || [])].sort(), t.external === undefined ? null : t.external, String(t.externalDedupe || '').trim()])])
  let h = 0x811c9dc5
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0 }
  return h.toString(16).padStart(8, '0')
}
// <embed src="../../../lib/external-auth.mjs" exports="strip">
// Gerado de ../../../lib/external-auth.mjs por plugins/productivity-tools/scripts/embed.mjs; não editar aqui.
// External-effect authorization. Items: "gate:<name>", "<E>:T<n>" and "<E>:AC<k>" (bare, bind on first use), "<E>:T<n>@<fp>", "<E>:AC<k>@<fp>", "checkout:<target>", { item, mark }.
function parseAuthorizeExternal(v) {
  if (v == null || v === '') return { items: [], error: null }
  if (!Array.isArray(v)) return { items: [], error: 'authorizeExternal must be a list of items such as "gate:G3", "E18:T4", "E18:AC1" or "checkout:<target>"' }
  const re = /^(gate:\S+|[A-Za-z][A-Za-z0-9-]*:(?!AC.*#)(T|AC)[1-9]\d*(@[0-9a-f]{8})?(#[0-9a-f]{7,40})?|checkout:\S+)$/
  const w = v.map(o => { const { item: i, mark: m, ...x } = o || 0
    return !i?.trim || Object.keys(x).length ? o : m === undefined ? i : m?.trim && /^(?!gate:|checkout:)[^#]*:T[^#]*$/.test(i) ? `${i}#${m}` : o })
  const bad = w.findIndex(i => typeof i !== 'string' || !re.test(i))
  if (bad !== -1) return { items: [], error: `authorizeExternal item not recognized: ${JSON.stringify(v[bad])}` }
  return { items: [...new Set(w)], error: null }
}
function isAuthorized(items, item) { return (items || []).includes(item) }
// The item to ask for when an external task is not authorized yet (null when it may run). A missing flag counts as external.
function externalHold(task, E, items, fp, mark) {
  if (task.external === false) return null
  const bare = `${E}:T${task.n}`, run = mark ? `#${mark}` : ''
  const bound = `${bare}@${fp}${run}`
  return isAuthorized(items, bare + run) || isAuthorized(items, bound) ? null : bound
}
function bindAuthorizations(items, E, fp) {
  const re = /^[^:]+:(T|AC)[1-9]\d*(?=#|$)/
  return (items || []).map(i => (i.startsWith(E + ':') && re.test(i) && i.indexOf('@') < 0 ? i.replace(re, `$&@${fp}`) : i))
}
// </embed>
function externalGaps(tasks) {
  const gap = description => ({ severity: 'critical', category: 'defeito', description })
  return (tasks || []).flatMap(t => [
    ...(typeof t.external !== 'boolean' ? [gap(`task ${t.n} must declare external as a boolean (true when it touches anything outside the branch; when in doubt, true)`)] : []),
    ...(t.external === true && !(typeof t.externalDedupe === 'string' && t.externalDedupe.trim()) ? [gap(`external task ${t.n} must declare externalDedupe: how running it twice avoids a duplicate effect`)] : []),
  ])
}
// Acceptance-evidence rows that run a command are held like external tasks: a missing flag counts as external.
// One item per criterion ("<E>:<ac>", bound to the plan): it covers every external row of that criterion in the plan file.
function evidenceHolds(rows, E, items, fp) {
  const out = new Map()
  for (const p of rows || []) {
    if (!VERIFY_EXEC.includes(p.kind) || p.external === false) continue
    const bare = `${E}:${p.ac}`
    if (isAuthorized(items, bare) || isAuthorized(items, `${bare}@${fp}`)) continue
    const h = out.get(bare) || { item: `${bare}@${fp}`, ac: p.ac, commands: [], dedupe: [] }
    h.commands.push(commandKey(p.command))
    if (p.externalDedupe) h.dedupe.push(String(p.externalDedupe))
    out.set(bare, h)
  }
  return [...out.values()]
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
// A test-first task must report a failing check, then the same check passing.
// With cap.noncePrefix a pair counts only as capture lines that check out (prefix, digest) of the same cmdDigest, red first.
function testFirstGap(task, impl, resumed, cap) {
  if (resumed || !task || task.testFirst !== true || task.external === true || noFiles(task) || !impl || !/^DONE/.test(impl.status)) return ''
  const c = impl.checks || []
  if (cap && cap.noncePrefix !== undefined) {
    const k = c.map(a => { const o = captureLine(a.output); return o && checkCapture(String(a.output), { nonce: o.nonce, noncePrefix: cap.noncePrefix }).ok ? o : null })
    if (k.some((a, i) => a && a.exit !== 0 && k.slice(i + 1).some(b => b && b.exit === 0 && a.cmdDigest === b.cmdDigest))) return ''
    return `task ${task.n}: test-first without a failing capture line then the same one passing (${c.length} checks)`
  }
  if (c.some((a, i) => a.exit !== 0 && c.slice(i + 1).some(b => b.exit === 0 && commandKey(a.command) === commandKey(b.command)))) return ''
  return `task ${task.n}: test-first without a failing check then the same check passing (${c.length} checks)`
}
// Nothing a shell could run: empty, only blanks, or quotes around only blanks.
function blankCommand(s) {
  const k = commandKey(s).trim()
  return !k || /^(["'])\s*\1$/.test(k)
}
const RAN_MARK = 'already authorized and run in this run'
// A human item is never removed: one that asks for approval of something this run was authorized for and ran may also carry a real need, so it stays
// with a mark that the command already ran. Naming the command alone does not mark it (a real input may still be open).
function annotateAuthorizedHuman(human, ran) {
  const norm = v => String(v || '').trim().replace(/\s+/g, ' ')
  const asks = /authori[sz]|autoriz|approv|aprov|permiss/i
  const names = (what, r) => (!!r.command && what.includes(norm(r.command))) || (!!r.item && new RegExp('(^|[^A-Za-z0-9-])' + r.item + '(?![A-Za-z0-9])').test(what))
  return (human || []).map(h => {
    const what = norm(h.what)
    if (what.includes(RAN_MARK) || !asks.test(what)) return h
    const r = (ran || []).find(x => names(what, x))
    return r ? { ...h, what: `${h.what} [${RAN_MARK}: ${r.command || r.item}]` } : h
  })
}
// The mark added by annotateAuthorizedHuman is not part of an item's identity.
function humanKey(h) {
  const what = String(h.what || '')
  const at = what.indexOf(` [${RAN_MARK}`)
  return (at < 0 ? what : what.slice(0, at)).trim().replace(/\s+/g, ' ')
}
// A bound item of a deliverable whose plan this run approved under another fingerprint can never match again.
function dropStaleBound(items, bound) {
  return (items || []).filter(i => {
    const m = /^([^:]+):(?:T|AC)[1-9]\d*@([0-9a-f]{8})$/.exec(i)
    return !m || bound[m[1]] === undefined || bound[m[1]] === m[2]
  })
}
// Committed tasks keep their authorization of the starting plan.
function rebindCommitted(items, E, fp, committed, oldFp) {
  const re = RegExp(`^(${E}:T(${committed.join('|')}))@${oldFp}$`)
  return [...new Set(items.map(i => i.replace(re, `$1@${fp}`)))]
}
// Items not yet in the list, by key, also dropping repeats among the new items.
function missingFrom(list, items, key) {
  const seen = new Set((list || []).map(key))
  return (items || []).filter(x => { const k = key(x); if (seen.has(k)) return false; seen.add(k); return true })
}
// Notes a plan agent already read leave the resume args, so a resume does not adjust the plan again; a template waiting for an answer stays.
function dropConsumedNotes(args, consumed) {
  if (!args || !args.notes) return args
  const kept = Object.fromEntries(Object.entries(args.notes).filter(([id, v]) => !(consumed || []).includes(id) || /^\s*<.*>\s*$/.test(String(v))))
  const { notes, ...rest } = args
  return Object.keys(kept).length ? { ...rest, notes: kept } : rest
}
// ---- Roadmap record through the tracker CLI (E18): pure assembly of the exact commands and verdict over the CLI JSON.
const isPt = lang => /^pt/i.test(String(lang || ''))
// Collapses spaces (like the CLI) and returns the whole text when it fits in `room`; else cuts at the last word that fits and
// appends the suffix naming the committed file with the full text. `cut` is the original text when something was cut.
function fitCell(text, room, source, lang) {
  const t = collapseWs(text)
  if (t.length <= room) return { text: t, cut: '' }
  const suffix = ` [...] ${isPt(lang) ? 'texto completo em' : 'full text in'} ${source}`
  const keep = room - suffix.length
  if (keep <= 0) return { text: suffix.trim().slice(0, Math.max(room, 0)), cut: t }
  let body = t.slice(0, keep)
  if (t[keep] !== ' ') {
    const at = body.lastIndexOf(' ')
    if (at > 0) body = body.slice(0, at)
  }
  return { text: body.trimEnd() + suffix, cut: t }
}
const tickRef = r => (r.includes('`') ? r : '`' + r + '`')
// References kept in the order given while the CLI join (backticks and ", ") fits in `max`.
function fitEvidence(refs, max) {
  const kept = []
  let len = 0
  for (const r of (refs || []).map(x => String(x).trim()).filter(Boolean)) {
    const add = tickRef(r).length + (kept.length ? 2 : 0)
    if (len + add > max) break
    kept.push(r)
    len += add
  }
  return kept
}
// `folder` goes through shq; `args` are already shell-quoted.
function cliCmd(cli, command, folder, args) {
  return ['node "' + cli + '"', command, shq(folder), ...(args || []), '--json'].join(' ')
}
// Short texts of the record, two languages (same rule as the CLI: language starting with "pt" is Portuguese).
function phrases(lang) {
  if (isPt(lang)) {
    return {
      owner: 'dono',
      log: (E, word) => `${E} passou para ${word}`,
      next: (E, word) => `${E}: seguir o fluxo do release após ${word}`,
      inflightNote: E => `${E} em execução pelo release`,
      blockWhat: (E, reason) => `${E} bloqueado: ${reason}`,
      blockUnblocks: E => `quando o bloqueio de ${E} for resolvido`,
      blockHow: E => `desbloqueio de ${E} pelo release`,
      commit: (E, word) => `docs(roadmap): ${E} em ${word}`,
      critNoEvidence: (E, ac, kind, blq) => `${E}: critério ${ac} sem evidência automática (${kind}${blq ? ', ' + blq : ''})`,
    }
  }
  return {
    owner: 'owner',
    log: (E, word) => `${E} moved to ${word}`,
    next: (E, word) => `${E}: continue the release flow after ${word}`,
    inflightNote: E => `${E} running in the release`,
    blockWhat: (E, reason) => `${E} blocked: ${reason}`,
    blockUnblocks: E => `when the block on ${E} is resolved`,
    blockHow: E => `unblock of ${E} by the release`,
    commit: (E, word) => `docs(roadmap): ${E} at ${word}`,
    critNoEvidence: (E, ac, kind, blq) => `${E}: criterion ${ac} has no automatic evidence (${kind}${blq ? ', ' + blq : ''})`,
  }
}
// statusEvidence (optional) replaces the evidence of set-status only: the CLI appends it to the panel Evidence cell and refuses a cell over the limit,
// so a long list belongs to the log row. Ordered command list of one record: inflight-add, block-close, set-status + log (or block-open), add-decision,
// add-pending, inflight-remove. Every variable text goes through fitCell with the room the CLI leaves; `cuts` lists the texts that were cut.
function recordCommands({ cli, folder, E, word, piece, blockedBy, evidence, statusEvidence, next, logWhat, decisions, pending, inflight, skipStatus, lang, cellChars, source, blockedStatus }) {
  const P = phrases(lang)
  const max = cellChars || 300
  const cuts = []
  const cmds = []
  const fit = (where, text, room) => {
    const f = fitCell(text, room, source, lang)
    if (f.cut) cuts.push({ where, source, full: f.cut })
    return f.text
  }
  const ev = (refs, room) => fitEvidence(refs, room).map(r => '--evidence ' + shq(r))
  const pieceArg = piece ? ['--piece ' + shq(piece)] : []
  if (inflight && inflight.add) {
    const note = fit('inflight-add --note', collapseWs(inflight.note) || P.inflightNote(E), max)
    cmds.push(cliCmd(cli, 'inflight-add', folder, [shq(inflight.add), '--note ' + shq(note)]))
  }
  if (blockedBy) {
    const others = (blockedBy.affects || []).filter(x => x !== E)
    if (others.length) return { commands: [], cuts: [], error: `${blockedBy.id} also blocks ${others.join(', ')}; close it by hand (manual close with block-close) once every deliverable it affects can go on` }
    const evs = fitEvidence(evidence, max)
    cmds.push(cliCmd(cli, 'block-close', folder, [shq(blockedBy.id), '--how ' + shq(fit('block-close --how', P.blockHow(E), max)), ...evs.map(r => '--evidence ' + shq(r))]))
  }
  if (!skipStatus) {
    if (word === blockedStatus) {
      // The CLI log line is "<BLQ-n> opened: <what>" and "Unblocks when" gets "; restores <E> to <word>" appended.
      const what = fit('block-open --what', P.blockWhat(E, collapseWs(logWhat) || P.log(E, word)), max - 24)
      const unblocks = fit('block-open --unblocks', P.blockUnblocks(E), max - 64)
      const evs = fitEvidence(evidence, max)
      cmds.push(cliCmd(cli, 'block-open', folder, ['--what ' + shq(what), '--affects ' + shq(E), '--unblocks ' + shq(unblocks), ...pieceArg, ...evs.map(r => '--evidence ' + shq(r))]))
    } else {
      const nextText = fit('set-status --next', collapseWs(next) || P.next(E, word), max)
      cmds.push(cliCmd(cli, 'set-status', folder, [shq(E), shq(word), ...pieceArg, ...(statusEvidence !== undefined ? fitEvidence(statusEvidence, max) : (evidence || []).filter(Boolean)).map(r => '--evidence ' + shq(r)), '--next ' + shq(nextText)]))
      const logEv = fitEvidence(evidence, max)
      cmds.push(cliCmd(cli, 'log', folder, ['--deliverable ' + shq(E), '--what ' + shq(fit('log --what', collapseWs(logWhat) || P.log(E, word), max)), ...(logEv.length ? logEv : ['state.md']).map(r => '--evidence ' + shq(r))]))
    }
  }
  for (const d of decisions || []) {
    const local = d.scope === 'local'
    const phrase = `${isPt(lang) ? 'Alcance' : 'Scope'}: ${local ? 'local' : isPt(lang) ? 'contrato' : 'contract'}.`
    // One more character: the CLI adds a final period when the text has none.
    const text = fit('add-decision --decision', d.text, max - phrase.length - 2 - (d.act ? d.act.length + 3 : 0))
    const discarded = collapseWs(d.discarded)
    cmds.push(cliCmd(cli, 'add-decision', folder, ['--deliverable ' + shq(E), '--decision ' + shq(text), '--scope ' + shq(local ? 'local' : 'contrato'), ...(discarded ? ['--discarded ' + shq(fit('add-decision --discarded', discarded, max))] : []), ...(d.act ? ['--act ' + shq(d.act)] : [])]))
  }
  for (const p of pending || []) {
    const text = fit('add-pending --text', p, max - `(${P.owner}) `.length)
    cmds.push(cliCmd(cli, 'add-pending', folder, ['--owner ' + shq(P.owner), '--text ' + shq(text)]))
  }
  if (inflight && inflight.remove) cmds.push(cliCmd(cli, 'inflight-remove', folder, [shq(inflight.remove)]))
  return { commands: cmds, cuts }
}
// JSON of the CLI (tool "roadmap") or null.
function parseCli(s) {
  try {
    const o = s && typeof s === 'object' ? s : JSON.parse(String(s == null ? '' : s))
    return o && typeof o === 'object' && o.tool === 'roadmap' ? o : null
  } catch { return null }
}
// CLI verb of a command `node "<cli>" <verb> ...`; the cli path may contain spaces.
function cliVerb(c) { const m = /^node "[^"]*" (\S+)/.exec(String(c == null ? "" : c)); return m ? m[1] : "" }
// Verdict of a record from the raw outputs only: never reads statusWritten, details or any sentence of the agent.
function recordVerdict({ expected, results, read, E, word, piece, blockedStatus }) {
  const failures = []
  const decisionIds = []
  const res = results || {}
  const exp = expected || []
  const inN = r => r.n >= 1 && r.n <= exp.length
  // The git add/commit asked after the list are not runs of it; a run names its command by n (a model abbreviates long echoes), by its text only without n.
  const runs = (Array.isArray(res.runs) ? res.runs : []).filter(r => !(r && /^git /.test(r.command) && !inN(r) && !exp.includes(r.command)))
  const is = (r, i) => !!r && (Number.isInteger(r.n) ? r.n === i + 1 : r.command === exp[i])
  const rd = read || {}
  if (res.error) failures.push(`record agent returned error "${res.error}"`)
  if (!runs.length) failures.push('the record agent ran no command')
  exp.forEach((c, i) => {
    const r = runs[i]
    if (is(r, i)) return
    if (runs.some(x => is(x, i))) failures.push(`command ${i + 1} (${cliVerb(c)}) ran out of order`)
    else if (!r) failures.push(`command ${i + 1} (${cliVerb(c)}) is missing from the runs`)
    else failures.push(`command ${i + 1} ran with a different text than the one assembled`)
  })
  if (runs.length > exp.length) failures.push(`${runs.length - exp.length} command(s) ran beyond the assembled list`)
  let blq = ''
  runs.forEach((r, i) => {
    if (!r) return
    const verb = cliVerb(inN(r) ? exp[r.n - 1] : r.command)
    if (r.exit !== 0) failures.push(`command ${i + 1} (${verb}) exit ${r.exit}`)
    const o = parseCli(r.stdout)
    if (!o) { failures.push(`command ${i + 1} (${verb}) stdout is not JSON of the CLI (tool "roadmap")`); return }
    if (!o.summary || o.summary.exitCode !== 0) failures.push(`command ${i + 1} (${verb}) JSON summary.exitCode ${o.summary && o.summary.exitCode}`)
    if (Array.isArray(o.errors) && o.errors.length) failures.push(`command ${i + 1} (${verb}) JSON has ${o.errors.length} error(s)`)
    if (verb === 'block-open' && o.result && typeof o.result.id === 'string') blq = o.result.id
    if (verb === 'add-decision' && o.result && typeof o.result.id === 'string') decisionIds.push({ id: o.result.id, changed: Array.isArray(o.changed) && o.changed.length > 0 })
  })
  if (String(rd.porcelain == null ? '' : rd.porcelain).trim()) failures.push('the integration worktree is not clean after the record (git status --porcelain is not empty): the record agent did not commit')
  const status = parseCli(rd.status)
  const panel = status && status.result && Array.isArray(status.result.panel) ? status.result.panel : null
  const exSt = rd.exits && rd.exits.status
  const refused = status ? (!!status.summary && status.summary.exitCode !== 0) || (Array.isArray(status.errors) && status.errors.length > 0) : typeof exSt === 'number' && exSt !== 0
  if (!panel) {
    const codes = status && Array.isArray(status.errors) ? status.errors.map(e => e && e.code).filter(Boolean).join(', ') : ''
    failures.push(refused ? 'reread status --json refused' + (codes ? ': ' + codes : '') : 'reread status --json is missing or has no panel')
  } else {
    const row = panel.find(p => p && p.id === E)
    const segs = row && Array.isArray(row.segments) ? row.segments : []
    const seg = piece ? segs.find(s => s.label === piece) : segs[0]
    const noteOf = g => String(g.note || '') + ' ' + (Array.isArray(g.blqIds) ? g.blqIds.join(' ') : '')  // the read cuts long notes but lists the BLQ ids of the full one
    if (!seg) failures.push(`reread panel has no ${piece ? `segment "${piece}" of ` : 'segment of '}${E}`)
    else if (seg.word !== word) failures.push(`reread panel shows "${seg.word}" for ${E}, expected "${word}"`)
    else if (word === blockedStatus && !(blq ? new RegExp('\\b' + blq + '\\b').test(noteOf(seg)) : /\bBLQ-\d+\b/.test(noteOf(seg)))) failures.push(`reread blocked segment of ${E} does not cite ${blq || 'a BLQ'} in its note`)
  }
  const brief = parseCli(rd.brief)
  const checker = brief && brief.result && brief.result.checker
  if (!brief) failures.push('reread brief --json is missing or is not JSON of the CLI')
  else if (!checker || typeof checker.errors !== 'number') failures.push('reread brief --json has no numeric result.checker.errors')
  else if (checker.errors > 0) failures.push(`checker reports ${checker.errors} error(s)`)
  const changedIds = decisionIds.filter(d => d.changed).map(d => d.id)
  const pend = parseCli(rd.pendingDecisions)
  const list = pend && pend.result && Array.isArray(pend.result.decisions) ? pend.result.decisions.map(d => d && d.id) : null
  const trunc = !!list && pend.result.total > list.length  // a cut list: an id missing from it is unknown, not ratified
  if (changedIds.length) {
    if (!list) failures.push('reread pending-decisions --json is missing or is not JSON of the CLI')
    else for (const id of changedIds) if (!list.includes(id)) failures.push(trunc ? `${id} written by add-decision is not in the truncated pending-decisions list (the read keeps the newest ${list.length} of ${pend.result.total}): fail safe` : `${id} written by add-decision is not in pending-decisions`)
  }
  // holdIds: decisions that can hold dependents. An existing: true answer holds only while the reread lists it as pending; without a readable list it holds.
  const holdIds = decisionIds.filter(d => d.changed || !list || trunc || list.includes(d.id)).map(d => d.id)
  return { ok: failures.length === 0, failures, decisionIds: decisionIds.map(d => d.id), holdIds }
}
// Decision text of the spec: a final "Alcance: local." / "Scope: local." sentence or a trailing "(local)", "(contract)" or "(scope: local)" sets the scope; anything else is contrato.
function parseDecision(text) {
  const t = collapseWs(text)
  const m = /\s*\b(?:Alcance|Scope):\s*(local|contrato|contract)\.?$/i.exec(t) || /\s*\(\s*(?:(?:alcance|scope)\s*:\s*)?(local|contrato|contract)\s*\)\.?$/i.exec(t)
  if (!m) return { text: t, scope: 'contrato' }
  return { text: t.slice(0, m.index).trim(), scope: m[1].toLowerCase() === 'local' ? 'local' : 'contrato' }
}
// A run of the record agent that counts as done: exit 0 and the JSON of the CLI without errors.
function runDone(r) {
  if (!r || r.exit !== 0) return false
  const o = parseCli(r.stdout)
  return !!o && !!o.summary && o.summary.exitCode === 0 && !(Array.isArray(o.errors) && o.errors.length)
}
// Commands of `all` (in order) that have no done run in `runs`: the only ones a second docs round repeats.
function commandsLeft(all, runs) {
  const rs = Array.isArray(runs) ? runs : []
  return (all || []).filter(c => !runDone(rs.find(r => r && r.command === c)))
}
// Paths of the artifacts of one deliverable (DEC-026): docs/plans/<roadmap slug>-<E>/.
function artifactPaths(roadmapSlug, E) {
  const dir = `docs/plans/${roadmapSlug}-${E}/`
  return { dir, spec: `${dir}spec.md`, plan: `${dir}plan.md`, reviews: `${dir}reviews.md`, run: `${dir}run.json` }
}
function runKey(s) {
  try { const k = JSON.parse(s); return k && typeof k === 'object' ? k : null } catch { return null }
}
// Git Bash cuts bash -c at 8186 chars (wrapper ~500)
const CMD_CAP = 6000
const qJson = p => `'${encodeURIComponent(JSON.stringify(p)).replace(/'/g, '%27')}'`
function recordCmd(RR, wt, dir, E, stages, tip, payload, onCut) {
  const build = p => `node "${RR}" approve "${wt}" ${dir} ${E} ${stages} ${tip || '-'} ${qJson(p)}`
  const full = build(payload)
  if (full.length <= CMD_CAP || !payload.prep) return full
  const { prep, ...rest } = payload
  if (onCut) onCut(full.length)
  return build(rest)
}
function recordedBaseline(s, head, gatesKey, defs) {
  const p = runKey(s)
  return !!head && !!p && p.targetHead === head && p.gatesKey === gatesKey && validMeasure(p.baseline, head, defs) ? p.baseline : null
}
function reportPathFor(today, ids) {
  return `docs/reports/${today}-${ids}-run.md`
}
// Plugin root from the tracker CLI path (accepts \ and /); null when the path lacks the tracker suffix.
function pluginRootOf(trackerCli) {
  const p = String(trackerCli).replace(/[\\]/g, '/')
  const suffix = '/skills/roadmap-tracker/scripts/roadmap.mjs'
  return p.endsWith(suffix) ? p.slice(0, -suffix.length) : null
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
// Decisions to record, from the spec rulings only: the shape recordCommands takes from parseDecision, plus the discarded alternative.
function rulingDecisions(rulings) {
  return (rulings || []).map(r => ({ text: r.decision, scope: r.scope === 'contract' ? 'contrato' : 'local', discarded: r.alternative, act: r.id }))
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
function heldBy({ cards, selected, contractDecisions, started }) {
  const byId = Object.fromEntries((cards || []).map(c => [c.id, c]))
  const sel = new Set(selected || [])
  const begun = new Set(started || [])
  const out = new Map()
  const dependsOn = (id, target, seen = new Set()) => {
    if (seen.has(id)) return false
    seen.add(id)
    return ((byId[id] && byId[id].deps) || []).some(d => d === target || dependsOn(d, target, seen))
  }
  for (const d of contractDecisions || []) {
    for (const id of sel) {
      if (id === d.deliverable || begun.has(id) || out.has(id)) continue
      if (dependsOn(id, d.deliverable)) out.set(id, { decision: d.id, owner: d.deliverable })
    }
  }
  return out
}
function holdReason({ decision, owner }) {
  return `held by ${decision} (${owner}, contract, pending ratification)`
}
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
// A payload for verify-run.mjs in ONE argument: the payload plus its digest as encodeURIComponent(JSON), with !'()* also in %XX (no shell metacharacter left).
function encArg(obj) {
  return encodeURIComponent(JSON.stringify({ ...obj, digest: fnv1a(JSON.stringify(canon(obj))) })).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase())
}
const intArg = (v, d, min) => (Number.isInteger(v) && v >= min ? v : d)
function maxPar(c, a) {
  return intArg(c.generated && !c.locks?.length ? (a.parallelOk === true ? a.maxParallel : 1) : a.maxParallel ?? c.maxParallel, 3, 1)
}
// </pure>

// ---------------------------------------------------------------- args and config
// runToken comes fresh from each preflight. On a resume the runtime returns cached results for the unchanged prefix of agent() calls: the token, in the
// first agent call (the early measure when it runs, then the discovery read), makes every call differ on every invocation. It never goes back into resume args.
const { runToken: RUN_TOKEN_ARG, ...A } = args || {}
const RUN_TOKEN = typeof RUN_TOKEN_ARG === 'string' ? RUN_TOKEN_ARG.trim() : ''
const CFG = A.config
const OPS = []  // operator actions (strictly necessary ones)
const op = (kind, deliverable, what, doNow, resumeWith, extra) => OPS.push({ kind, deliverable, what, doNow, resumeWith: withoutApprove(resumeWith), ...(extra || {}) })
const MODE = A.mode || 'run'
const AUTH = parseAuthorizeExternal(A.authorizeExternal)
if (AUTH.error) return { status: 'error', error: AUTH.error }
A.authorizeExternal &&= AUTH.items  // resumes copy A: strings only
const SPENT = [], unspent = xs => xs.filter(i => !SPENT.some(re => re.test(i)))  // rerun items end at the launch of their task
const authorized = item => isAuthorized(AUTH.items, item)
const RESULTS = []
const mkResult = (status, extra) => ({
  status, mode: MODE, operatorActions: OPS, resumeArgs: withoutApprove(A), selection: null, results: RESULTS,
  ownerReview: { acceptedRisks: [], decisionsPending: [], criteriaOpen: [] }, truth: null, lastGood: null, reportPath: null, ...(extra || {}),
})
if (!CFG || typeof CFG !== 'object' || !Array.isArray(CFG.gates) || !CFG.gates.length) {
  return { status: 'error', error: 'args.config is missing or has no gates: run scripts/preflight.mjs and pass its config' }
}
if (!RUN_TOKEN) return { status: 'error', error: 'runToken is missing: launch the workflow through the roadmap-release skill, which runs scripts/preflight.mjs and passes its config, runToken and trackerCli' }
if (typeof A.trackerCli !== 'string' || !A.trackerCli.trim()) return { status: 'error', error: 'args.trackerCli is missing: run scripts/preflight.mjs and pass its trackerCli' }
if (!['run', 'plan-only', 'dry-run'].includes(MODE)) return { status: 'error', error: `invalid mode: ${MODE}` }
const unfilledNotes = Object.keys(A.notes || {}).filter(k => Array.isArray(A.notes[k]) || /^\s*<.*>\s*$/.test(String(A.notes[k])))
if (unfilledNotes.length) return { status: 'error', error: `notes still hold the template text or a list, without the owner's answer: ${unfilledNotes.join(', ')}` }
if (!A.wtRoot) return { status: 'error', error: 'args.wtRoot is missing: the skill passes <dirname(repo)>/<basename(repo)>-wt (or the folder the user named)' }
// An authorized task is never launched without a run token: fail before paying for discovery, preflight and the plan.
if (MODE === 'run' && !RUN_TOKEN && AUTH.items.some(i => /^(?!gate:|checkout:)[^:]+:T[1-9]\d*/.test(i))) return { status: 'error', error: 'runToken is missing: run preflight again and pass its runToken (an authorized external task is never launched without it)' }
const MAXFIX = intArg(A.maxFixRounds, 2, 0)
const MAXPAR = maxPar(CFG, A)
const PREFIX = A.branchPrefix || 'feat/'
if (A.trailer?.length > 500 || !/^([\w-]+: [^"$\x60\\\x00-\x1f“-„]+(\r?\n|$))+$/.test(A.trailer)) delete A.trailer
const TRAILER = A.trailer || 'Co-Authored-By: Claude <noreply@anthropic.com>'
const PROJECT = CFG.projectContext || ''
const GATES = CFG.gates.filter(g => !g.restricted || authorized('gate:' + g.name))
const GATES_KEY = fnv1a(JSON.stringify(canon(GATES)))
const BOUND = {}  // deliverable id -> plan fingerprint, set when its plan is approved
const NOTES_READ = []  // deliverables whose notes a plan agent already read
const boundItems = E => (BOUND[E] === undefined ? AUTH.items : bindAuthorizations(AUTH.items, E, BOUND[E]))
for (const g of CFG.gates.filter(g => g.restricted && !authorized('gate:' + g.name))) {
  if (MODE !== 'run') continue
  const item = 'gate:' + g.name
  op('authorize-external', null, `the gate "${g.name}" is restricted (it touches something outside the branch) and was not measured: ${g.cmd}`,
    `Authorize it by running again with authorizeExternal including "${item}". The authorization applies only to deliverables merged after it: it measures nothing for deliverables already merged. Once authorized, the gate runs several times per deliverable: baseline, branch, post-merge and retries`,
    { ...A, authorizeExternal: [...AUTH.items, item] }, { item })
}
if (!GATES.length) return { status: 'error', error: 'every gate is restricted and none is authorized: pass authorizeExternal with "gate:<name>" items', operatorActions: OPS }
const INSTALL = CFG.install || ''
const SETUP_CMDS = asList(CFG.setup)
const ACCEPT_RED = !!(A.acceptRedBaseline || CFG.acceptRedBaseline)
const BEFORE_EVIDENCE = asList(CFG.beforeEvidence)
// docsStage: a string (instructions) or { instructions, measure (Node script printing {"ok":bool,"details":str}), paths (doc prefixes) }.
const DOCS = typeof CFG.docsStage === 'string' ? { instructions: CFG.docsStage } : (CFG.docsStage || {})
const DOCS_PATHS = Array.isArray(DOCS.paths) && DOCS.paths.length ? DOCS.paths : ['docs/']
// Test integrity: a Node script (argv[2] = target branch) printing JSON; config.testIntegrity replaces it, false turns it off.
const TEST_INTEGRITY_DEFAULT = String.raw`const { execFileSync } = require('node:child_process')
const rng = process.argv[2] + '...HEAD'
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1 << 28 })
const isTest = f => /(\.test\.|\.spec\.|_test\.|(^|\/)test_[^/]*\.py$|(^|\/)(tests?|__tests__)\/)/.test(f)
const files = git('diff', '--name-status', rng).split('\n').filter(Boolean).map(l => l.split('\t'))
const last = f => f[f.length - 1]
const deletedTests = files.filter(f => f[0] === 'D' && isTest(last(f))).map(last)
const prodChanged = files.filter(f => f[0] !== 'D' && !isTest(last(f)) && /\.(js|jsx|mjs|cjs|ts|tsx|sh|py|go|rs|rb|java)$/.test(last(f))).length
const asrt = /\bexpect\(|\bassert\w*[(.]|\bASSERT\b/
const skip = /\.(skip|only|todo)\b|skipIf|^\s*--\s*ASSERT|^\s*\/\/\s*(expect|it|test)\(/
let removedAsserts = 0, assertsAdded = 0, skipsAdded = 0
for (const f of files) {
  const p = last(f)
  if (f[0] === 'D' || !isTest(p)) continue
  let rem = 0, add = 0
  for (const l of git('diff', '-U0', rng, '--', p).split('\n')) {
    if (l.startsWith('+++') || l.startsWith('---')) continue
    if (l.startsWith('-') && asrt.test(l.slice(1))) rem++
    if (l.startsWith('+')) {
      if (asrt.test(l.slice(1)) && !skip.test(l.slice(1))) add++
      if (skip.test(l.slice(1))) skipsAdded++
    }
  }
  removedAsserts += Math.max(0, rem - add)
  assertsAdded += add
}
console.log(JSON.stringify({ deletedTests, removedAsserts, skipsAdded, prodChanged, assertsAdded }))`
const TEST_INTEGRITY = CFG.testIntegrity === false ? null : (typeof CFG.testIntegrity === 'string' && CFG.testIntegrity.trim() ? CFG.testIntegrity : TEST_INTEGRITY_DEFAULT)

// ---------------------------------------------------------------- utilities
function makeLock() {
  let tail = Promise.resolve()
  return fn => { const run = tail.then(() => fn()); tail = run.then(() => {}, () => {}); return run }
}
function makeSem(n) {
  let active = 0
  const q = []
  const pump = () => {
    if (active >= n || !q.length) return
    active++
    const { fn, res, rej } = q.shift()
    Promise.resolve().then(fn).then(res, rej).finally(() => { active--; pump() })
  }
  return fn => new Promise((res, rej) => { q.push({ fn, res, rej }); pump() })
}
// One lock per configured name, "merge" always first. Locks are always taken in this fixed order, never the inverse.
const LOCK_ORDER = ['merge', ...asList(CFG.locks).filter(n => n !== 'merge')]
const LOCKS = Object.fromEntries(LOCK_ORDER.map(n => [n, makeLock()]))
const mergeLock = LOCKS.merge  // integration worktree: merges, records and docs
const setupLock = makeLock()   // git worktree add and install are not concurrency-safe
const withLocks = (names, fn) => {
  const need = LOCK_ORDER.filter(n => asList(names).includes(n))
  return need.reduceRight((inner, n) => () => LOCKS[n](inner), fn)()
}
let blqIds = new Set()  // blockers registered on the roadmap (filled after discovery)

// ---------------------------------------------------------------- schemas
const STR = { type: 'string' }, INT = { type: 'integer' }, BOOL = { type: 'boolean' }
const STRS = { type: 'array', items: STR }
const S_GATE = { type: 'object', properties: { name: STR, ran: BOOL, exit: INT, total: INT, skipped: INT, failedNames: STRS, capture: STR }, required: ['name', 'ran', 'exit'] }
const S_MEASURE = { type: 'object', properties: { headSha: STR, clean: BOOL, gates: { type: 'array', items: S_GATE }, log: STR, changedFiles: STRS }, required: ['headSha', 'clean', 'gates'] }
const S_EARLY = { ...S_MEASURE, properties: { ...S_MEASURE.properties, skipped: BOOL, integrationWorktree: STR }, required: ['skipped'] }
const S_PRE = { type: 'object', properties: {
  ok: BOOL, errorKind: { type: 'string', enum: ['dirty', 'setup', 'target', 'other'] }, error: STR,
  integrationWorktree: STR, targetHead: STR, clean: BOOL, envFacts: STR, baseline: S_MEASURE, recorded: STR,
}, required: ['ok'] }
const S_SETUP = { type: 'object', properties: { ok: BOOL, error: STR, worktree: STR, branch: STR, baseCommit: STR, head: STR, reused: BOOL, clean: BOOL, taskCommits: INT, committedTasks: { type: 'array', items: INT }, nativeSpec: BOOL, nativePlan: BOOL, record: STR }, required: ['ok', 'taskCommits', 'committedTasks', 'nativeSpec', 'nativePlan'] }
const HUMAN = { type: 'array', items: { type: 'object', properties: { blq: STR, what: STR, workaround: STR, blocking: BOOL }, required: ['what'] } }
const ISSUES = { type: 'array', items: { type: 'object', properties: {
  severity: { type: 'string', enum: ['critical', 'important', 'minor'] },
  category: { type: 'string', enum: ['defeito', 'decisao', 'ambiente', 'fora-do-escopo', 'pelo-plano'] },
  description: STR, file: STR, blq: STR, id: STR }, required: ['severity', 'description'] } }
const S_COMMITTED = { type: 'object', properties: { ok: BOOL, head: STR, commit: STR, blob: STR, pending: STR, error: STR }, required: ['ok'] }
const S_SPEC = { type: 'object', properties: { specPath: STR, slug: STR, decisions: STRS, humanInputs: HUMAN, reused: BOOL }, required: ['specPath', 'decisions', 'humanInputs'] }
const S_REVIEW = { type: 'object', properties: { issues: ISSUES, summary: STR, headSha: STR, clean: BOOL, commitsInRange: INT }, required: ['issues', 'headSha', 'clean', 'commitsInRange'] }
const S_VERIFY = { type: 'object', properties: { verdicts: { type: 'array', items: { type: 'object', properties: { n: INT, refuted: BOOL, reason: STR } } } }, required: ['verdicts'] }
const PF = { type: 'string', enum: ['pass', 'fail'] }
const S_TASKREVIEW = { ...S_REVIEW, properties: { ...S_REVIEW.properties, verdicts: { type: 'array', items: { type: 'object', properties: { id: STR, open: BOOL }, required: ['id', 'open'] } }, spec: PF, quality: PF } }
const S_PLANREVIEW = { type: 'object', properties: { ...S_REVIEW.properties, measuredPlanBlob: STR }, required: [...S_REVIEW.required, 'measuredPlanBlob'] }
const S_LOGGED = { type: 'object', properties: { head: STR, commit: STR }, required: ['head'] }
const S_LOGHEAD = { type: 'object', properties: { head: STR, files: STRS }, required: ['head', 'files'] }
const S_CHECKS = { type: 'array', items: { type: 'object', properties: { command: STR, output: STR, exit: INT }, required: ['command', 'output', 'exit'] } }
const S_IMPL = { type: 'object', properties: { status: { type: 'string', enum: ['DONE', 'DONE_WITH_CONCERNS', 'BLOCKED', 'NEEDS_HUMAN'] }, summary: STR, concerns: STR, humanInputs: HUMAN, needsLock: STR, checks: S_CHECKS, effect: STR }, required: ['status', 'summary', 'checks'] }
const S_PROGRESS ={ type: 'object', properties: { head: STR, clean: BOOL, done: { type: 'array', items: { type: 'object', properties: { n: INT, firstParent: STR, last: STR }, required: ['n', 'firstParent', 'last'] } }, awaitingPerson: { type: 'array', items: INT } }, required: ['head', 'clean', 'done', 'awaitingPerson'] }
const S_PROGRESS_EXT = { ...S_PROGRESS, properties: { ...S_PROGRESS.properties, launchOpen: { type: 'array', items: INT }, effectMayHaveRun: { type: 'array', items: INT }, effectCompleted: { type: 'array', items: INT }, ranFailed: { type: 'array', items: { type: 'object', properties: { n: INT, sha: STR }, required: ['n', 'sha'] } } }, required: [...S_PROGRESS.required, 'launchOpen', 'effectMayHaveRun', 'effectCompleted', 'ranFailed'] }
const S_MARK = { type: 'object', properties: { ok: BOOL }, required: ['ok'] }
const S_LAUNCH = { type: 'object', properties: { ok: BOOL, head: STR }, required: ['ok', 'head'] }
const S_SYNC = { type: 'object', properties: { ok: BOOL, head: STR, conflictsResolved: INT, details: STR, targetTip: STR, deltaFiles: STRS, record: STR }, required: ['ok', 'head', 'conflictsResolved', 'targetTip', 'deltaFiles'] }
const S_PROBE = { type: 'object', properties: { head: STR, clean: BOOL, branchHasTarget: BOOL, branchMerged: BOOL }, required: ['head', 'clean', 'branchHasTarget', 'branchMerged'] }
const S_MERGE = { type: 'object', properties: { mergeCommit: STR, firstParent: STR, secondParent: STR, conflicts: INT, clean: BOOL, details: STR }, required: ['clean', 'conflicts', 'mergeCommit', 'firstParent', 'secondParent'] }
const S_DOCS = { type: 'object', properties: { error: STR, commit: STR, runs: { type: 'array', items: { type: 'object', properties: { command: STR, exit: INT, stdout: STR }, required: ['command', 'exit', 'stdout'] } } }, required: ['runs'] }
const S_DOCMEAS = { type: 'object', properties: { measureOk: BOOL, measureDetails: STR }, required: ['measureOk'] }
const S_FIXES = { type: 'object', properties: { commits: { type: 'array', items: { type: 'object', properties: { sha: STR, subject: STR }, required: ['sha', 'subject'] } }, rangeOk: BOOL }, required: ['commits', 'rangeOk'] }
const S_LOCATE = { type: 'object', properties: { mergeSha: STR, rangeOk: BOOL, secondParent: STR, branchTip: STR }, required: ['mergeSha', 'rangeOk', 'secondParent', 'branchTip'] }
const S_CLEAN = { type: 'object', properties: { ok: BOOL, leftovers: STRS, details: STR }, required: ['ok'] }
const S_INTEG = { type: 'object', properties: { deletedTests: STRS, removedAsserts: INT, skipsAdded: INT, prodChanged: INT, assertsAdded: INT }, required: ['deletedTests', 'removedAsserts', 'skipsAdded', 'prodChanged', 'assertsAdded'] }
const S_EVID = { type: 'object', properties: { headSha: STR, clean: BOOL, beforeOk: BOOL, results: { type: 'array', items: { type: 'object', properties: { ac: STR, command: STR, exit: INT, log: STR }, required: ['ac', 'command', 'exit'] } } }, required: ['headSha', 'clean', 'results'] }
const S_RESUMELOG = { type: 'object', properties: { found: BOOL, externalRun: { type: 'array', items: { type: 'object', properties: { item: STR, title: STR, command: STR, status: STR, exit: INT, reviewed: BOOL }, required: ['item'] } }, acceptedRisks: { type: 'array', items: { type: 'object', properties: { stage: STR, severity: STR, category: STR, description: STR, file: STR }, required: ['description'] } }, humanInputs: HUMAN, ac: { type: 'array', items: { type: 'object', properties: { ac: STR, kind: { type: 'string', enum: ['test', 'smoke', 'integration', 'human', 'blocked'] }, blq: STR }, required: ['ac', 'kind'] } } }, required: ['found', 'acceptedRisks', 'humanInputs', 'ac'] }
const S_ROLLBACK = { type: 'object', properties: { ok: BOOL, head: STR, clean: BOOL, leftovers: STRS }, required: ['ok', 'head', 'clean'] }

// ---------------------------------------------------------------- discovery
phase('Discovery')
const PRE_TARGET = A.targetBranch || CFG.releaseBranch || ''
const BASH_ONLY = 'SHELL: run each command exactly as written, one per call, in the Bash tool (Git Bash on Windows), never in the PowerShell tool or in cmd, without rewriting quotes or escapes. Without the Bash tool, run nothing and return an empty list with error "no-bash".'
const BASH_RUN = BASH_ONLY.replace('return an empty list with error "no-bash".', 'return exit -1 with an empty stdout.')
const ONE_CMD = 'One command per call; never append `; echo exit=$?`.'
const S_RUN = { type: 'object', properties: { exit: INT, stdout: STR }, required: ['exit', 'stdout'] }
// The prompt of a script-runner call: one command, run once, its exit and stdout back literal.
const runPrompt = (cmd, extra = '') => `Run this command once and return its exit code and its full stdout, literal (change no file). Answer only after the Bash result has arrived, never in the same message as the Bash call, never a placeholder:\n${cmd}\n${extra}${ONE_CMD} ${BASH_RUN}`
// A `test-extract removed` line: up to three tries of the same command; the first valid line, or a refusal carrying the nonce, ends it.
const askRemoved = async (cmd, nonce, label, phase) => {
  for (let t = 1; t <= 3; t++) {
    const m = t < 3 ? 'haiku' : 'sonnet', o = await agent(runPrompt(cmd), { agentType: 'productivity-tools:script-runner', label: t === 1 ? label : `${label}-retry${t}`, phase, schema: S_RUN, model: m, effort: effortFor(m) })
    const v = checkRun(o && o.stdout, 'test-extract', nonce)
    if (v.ok || (/ refused:/.test(v.why) && String(o.stdout).includes(nonce))) return v
  }
  return { ok: false, why: 'bad copy' }
}
const unvTxt = d => (d.unverified || []).map(x => `; ${x.file}::${x.name} (${x.reason})`).join('') + (d.unverifiedCut > 0 ? `; ${d.unverifiedCut} more` : '')
const RUN_TAG = fnv1a(RUN_TOKEN)
const VERIFY_RUN =`${pluginRootOf(A.trackerCli) || ''}/skills/roadmap-release/scripts/verify-run.mjs`
// A copy above the limit never reaches the agent whole: refused before any JSON.parse.
const copyFits = stdout => utf8Length(stdout) <= MAX_COPY_BYTES
// A signed read in slices: slice 0 gives the count, each has its own nonce, only a failed slice repeats (1-2 haiku, 3+ sonnet); a total that differs between slices restarts the read once.
// Returns { text, envs } or { why }. Every nonce of a read has the length of the first (the cut points depend on the header).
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
    const envs = []
    const n0 = firstNonce ?? nonceOf(0)
    for (let k = 0; k === 0 || k < envs[0].slices; k++) {
      const n = k === 0 ? n0 : nonceOf(k)
      const r = await one(sn(pre, k), k, n.length >= n0.length ? n.slice(n.length - n0.length) : n.padStart(n0.length, '0'))
      if (!r.env) return { why: r.why }
      if (k === 0 && !(Number.isInteger(r.env.slices) && r.env.slices > 0)) return { why: 'slice 0: the slice count is not valid' }
      envs.push(r.env)
    }
    const j = joinSlices(envs)
    if (j.ok) return { text: j.text, envs }
    why = j.why
  }
  return { why }
}
// Read-back of a record: verify-run.mjs read copied slice by slice; each envelope is confirmed by tool, command, nonce and digest, and the joined text is the buildRead output.
let readSeq = 0
const readBack = async (E, label, phase, cwd, folder, piece) => {
  const readCmd = (nonce, slice) => `node "${VERIFY_RUN}" read ${encArg({ nonce, cwd, cli: A.trackerCli, folder, deliverable: E, slice, ...(piece ? { piece } : {}) })}`
  if (readCmd(`${RUN_TAG}:${E}:read999999`, 999).length > CMD_CAP) return null  // fail safe: a command above the cap is not dispatched
  const r = await readSlices({ label, phase, cmdOf: readCmd, tool: 'verify-run', command: 'read', nonceOf: () => `${RUN_TAG}:${E}:read${++readSeq}`, tries: 5 })
  try { return r.text === undefined ? null : JSON.parse(r.text) } catch { return null }
}
// ---- early baseline: with an explicit target and args.repo, a run measures the gates before paying for the discovery
const MIN_BUDGET = intArg(A.minBudgetPerDeliverable, MODE === 'plan-only' ? 150000 : 700000, 0)
const lowBudget = () => typeof budget !== 'undefined' && budget.total && budget.remaining() < MIN_BUDGET
const WT = String(A.wtRoot).replace(/\/+$/, '')
const gateDesc = def => `${def.name} (${def.kind}${def.invariant ? ', invariant' : ''}${lockList(def).length ? `, needs lock ${lockList(def).join('+')}` : ''}): ${def.cmd}`
// The nonce of the capture line of gate i (a gate name may hold spaces: capture takes only ^[A-Za-z0-9:._@-]{1,160}$) and its task.
const gateNonce = (label, i) => `${RUN_TAG}:${label}:g${i}`.replace(/[^A-Za-z0-9:._@-]/g, '_')
const gateTask = label => String(label).replace(/:(merge)?.*/, '$1').replace(/[^A-Za-z0-9._-]/g, '_') + '-gates'
const measureTxt = (defs, nonceOf, dir, task) => `${BEFORE_EVIDENCE.length && defs.some(d => lockList(d).length) ? `Before measuring the gates that need a lock, bring the state they depend on up, running in order: ${BEFORE_EVIDENCE.map(c => `"${c}"`).join('; ')}. If one fails, report ran=false for those gates.
` : ''}For each gate run the line under it${String(dir).startsWith('"<') ? `, with ${dir} replaced by the integration worktree path of step 2 (keep the double quotes) and nothing else changed` : ', unchanged'} (its exit is the gate's), and report { name, ran, exit, capture }, capture being the JSON line it prints, copied literally:\n${defs.map((d, i) => `- ${gateDesc(d)}${d.kind === 'tests' ? '' : ' (no test counts; the capture line is still required, copied literally)'}\n  node "${pluginRootOf(A.trackerCli)}/scripts/capture.mjs" run --nonce ${nonceOf(i)} --task ${task}${d.kind === 'tests' ? ' --tests' : ''} --cwd ${dir} --brief --bash ${shq(d.cmd)}`).join('\n')}\nFor "tests" gates also report total = tests executed, skipped = tests skipped, failedNames = each failing test as path/of/file::test name (a file that does not even load counts as path/of/file::(collect)); they only count when the output is not node:test or the gate ignores failures when files change. The capture line has no output: take them from the file at its path (Read, offset/limit). A non-zero exit requires failedNames and failedNames require a non-zero exit. ran=false only when the command cannot run at all. Real numbers, never estimates.`
// A refused capture line, or a gate left out of the measure, is read back with capture.mjs line (no new measure, no lock); only capturedMeasure
// accepts it. A refusal of line carrying the nonce asked, or a literal line with that nonce, ends the tries of that gate.
const rereadMeasure = async (defs, m, nonceOf, dir, task, label, ph) => {
  const first = capturedMeasure(defs, m, nonceOf)
  if (!first || typeof first !== 'object' || !Object.keys(first.gateWhy).length || !dir) return first
  let work = m
  const after = {}
  for (const [i, d] of defs.entries()) {
    if (!Object.hasOwn(first.gateWhy, d.name)) continue
    const cmd = `node "${pluginRootOf(A.trackerCli)}/scripts/capture.mjs" line --nonce ${nonceOf(i)} --task ${task} --cwd ${shq(dir)}`
    const base = `${label}:reread-g${i}`
    for (let t = 1; t <= 5; t++) {
      const out = await agent(runPrompt(cmd),
        { agentType: 'productivity-tools:script-runner', label: t === 1 ? base : `${base}-retry${t}`, phase: ph, schema: S_RUN, model: t < 3 ? 'haiku' : 'sonnet', effort: t < 3 ? 'low' : 'medium' })
      const raw = String(out && out.stdout != null ? out.stdout : '')
      const old = gateResult(work, d.name), item = { ...(old || { name: d.name, ran: true }), capture: raw || undefined }
      const copy = { ...work, gates: old ? work.gates.map(g => (g === old ? item : g)) : [...(work.gates || []), item] }
      const seen = capturedMeasure(defs, copy, nonceOf)
      if (!Object.hasOwn(seen.gateWhy, d.name)) {
        // An omitted gate has no counts of the agent to fall back on.
        if (!old && gateResult(seen, d.name).fallback) after[d.name] = "the gate needs the agent's counts"
        else work = copy
        break
      }
      after[d.name] = seen.gateWhy[d.name]
      let o = null
      try { o = JSON.parse(raw) } catch {}
      if (checkCapture(raw, { nonce: nonceOf(i) }).ok || (o && o.tool === 'capture' && o.command === 'line' && o.error !== undefined && o.nonce === nonceOf(i))) break
    }
  }
  const last = capturedMeasure(defs, work, nonceOf)
  return { ...last, gateWhy: Object.fromEntries(Object.keys(last.gateWhy).map(n => [n, `${first.gateWhy[n]}; reread: ${after[n]}`])) }
}
const rereadPreflight = (m, dir) => rereadMeasure(GATES, m, i => gateNonce('preflight', i), dir, 'preflight-gates', 'preflight', 'Preflight')
const opInvalidBaseline = (m, expectedSha, wt) => op('preflight:baseline-invalid', null, `the baseline measure is invalid: ${measureProblems(m, expectedSha, GATES).join('; ')}`,
  `Check the integration worktree and the gate commands, then run again${wt ? ` (${wt}: checkout of ${PRE_TARGET}; if that is the integrationBranch, pass allowIntegrationBranch: true or remove it: git -C "${A.repo}" worktree remove "${wt}")` : ''}`, { ...A })
const RR = `${pluginRootOf(A.trackerCli)}/scripts/run-record.mjs`
const EARLY_ON = MODE === 'run' && !!PRE_TARGET && !!A.repo && !lowBudget()
let EARLY = null  // the accepted early measure
if (EARLY_ON) {
  const r = await agent(`EARLY BASELINE (once per run, before the discovery; run token ${RUN_TOKEN}). You HOLD every lock.
Rules: fix nothing; git history is read-only (nothing is recorded, merged or pushed, and no branch is created, moved or switched; the only git write allowed is the worktree add of step 2); never perform an external effect; asking the user is FORBIDDEN (do not use AskUserQuestion); temporary files only in ${WT}/_tmp/preflight-early/; stop every process you started before returning.
When a step says skipped=true, return only that and do nothing else.
1. If git -C "${A.repo}" rev-parse --verify --quiet ${shq('refs/heads/' + PRE_TARGET)} fails, or node "${RR}" baseline "${A.repo}" ${shq(PRE_TARGET)} ${GATES_KEY} prints JSON: skipped=true.
2. Integration worktree: if git -C "${A.repo}" worktree list already shows ${PRE_TARGET}, that is its path; otherwise git -C "${A.repo}" worktree add "${WT}/_integracao" ${shq(PRE_TARGET)}. skipped=true if the path is not ${WT}/_integracao (the person's own checkout, authorized or not: touch nothing in it), if a command of this step fails, if a merge is in progress (git rev-parse -q --verify MERGE_HEAD succeeds there) or if git status --porcelain is not empty there (do not abort or clean anything). Never remove, move or recreate a worktree.
3. In the integration worktree (the path of step 2), in this order: ${SETUP_CMDS.length ? `environment setup, in order: ${SETUP_CMDS.map(c => `"${c}"`).join('; ')}; if one fails, skipped=true. Then ` : ''}record clean (git status --porcelain empty) and headSha (the full output of git rev-parse HEAD, 40 hex); install${INSTALL ? ` (${INSTALL})` : ' (nothing to install)'}; measure every gate. ${measureTxt(GATES, i => gateNonce('preflight', i), '"<integration worktree>"', 'preflight-gates')}
Return skipped=false, integrationWorktree, headSha, clean, gates.
PROJECT:
${PROJECT}`,
    { label: 'preflight-early', phase: 'Preflight', schema: S_EARLY, model: 'sonnet', effort: 'medium' })
  // Anything but a measure of the own worktree counts as not measured: the preflight measures as usual.
  if (r && r.skipped === false && isOwnWorktree(r.integrationWorktree, WT)) {
    const { skipped, integrationWorktree, ...measure } = r
    EARLY = await rereadPreflight(measure, integrationWorktree)
    if (!validMeasure(EARLY, null, GATES)) {
      opInvalidBaseline(EARLY, null, integrationWorktree)
      return mkResult('needs-operator')
    }
  }
}
// The discovery is code: preflight.mjs discover; a script-runner agent only copies its stdout, one signed slice per call (--slice k).
// The run token is in the first agent call (the early measure when it runs, then the discovery read) and is the nonce of slice 0, so on a resume nothing comes from the cache.
const discCmd = nonce => [`node "${pluginRootOf(A.trackerCli) || ''}/skills/roadmap-release/scripts/preflight.mjs" discover --repo ${shq(A.repo || '.')}`, A.roadmap && `--roadmap ${shq(A.roadmap)}`, PRE_TARGET && `--ref ${shq(PRE_TARGET)}`, A.baseBranch && `--base ${shq(A.baseBranch)}`, A.today && `--today ${shq(A.today)}`, `--prefix ${shq(PREFIX)}`, `--nonce ${shq(nonce)}`].filter(Boolean).join(' ')
let disc = null
let discWhy = ''
{
  let seq = 0
  const r = await readSlices({ label: 'discovery', phase: 'Discovery', cmdOf: (nonce, k) => `${discCmd(nonce)} --slice ${k}`, tool: 'release-discovery', command: 'discover', firstNonce: RUN_TOKEN, nonceOf: () => `${RUN_TAG}:disc${++seq}`, tries: 5 })
  discWhy = r.why || ''
  try { disc = r.text === undefined ? null : JSON.parse(r.text) } catch { discWhy = 'the joined discovery is not JSON' }
}
if (!disc) return { status: 'error', error: `discovery failed: ${discWhy}` }
if (!disc.cards || !disc.cards.length) return { status: 'error', error: 'discovery failed: no cards' }
const noMergeFlag = disc.cards.filter(c => typeof c.mergeFound !== 'boolean').map(c => c.id)
if (noMergeFlag.length) return { status: 'error', error: `discovery failed: mergeFound not reported for ${noMergeFlag.join(', ')}` }
if (!(A.repo || disc.repo)) return { status: 'error', error: 'discovery failed: repo not reported' }
for (const f of ['integrationBranch', 'integratedStatuses', 'deliverableStatuses', 'roadmapDir', 'strategy', 'checker']) {
  const v = disc[f]
  if (!v || (Array.isArray(v) && !v.length)) return { status: 'error', error: `discovery failed: ${f} not reported` }
}
if (!Array.isArray(disc.pendingDecisions)) return { status: 'error', error: 'discovery failed: pendingDecisions is not a list' }
if (typeof disc.language !== 'string') return { status: 'error', error: 'discovery failed: language not reported' }
if ((disc.deliverableStatuses || []).length < 5) return { status: 'error', error: 'discovery failed: deliverableStatuses not reported (needs at least 5 items)' }
if (!(A.today || disc.today)) return { status: 'error', error: 'discovery failed: today not reported' }
disc.cards.forEach(c => { c.deps = c.deps || []; c.reqs = c.reqs || [] })
// "Do not" items are a judgement, not code: one sonnet call, only when the roadmap has any.
if ((disc.donot || []).length) {
  const dn = await agent(`DO-NOT CHECK (read-only; change nothing). Return donotHolds: for each item below, { text: the item, affects: ids of the cards whose main object is exactly what the item forbids (read card title and criteria; "do not migrate X" only affects the card that migrates X; when in doubt, do not list) }.
Items:
${disc.donot.map(d => `  * ${d}`).join('\n')}
Cards:
${disc.cards.map(c => `  * ${c.id}: ${c.title || ''}${(c.acceptance || []).length ? ' | criteria: ' + c.acceptance.map(a => a.text).join(' / ') : ''}`).join('\n')}`,
    { label: 'discovery-donot', phase: 'Discovery', schema: { type: 'object', properties: { donotHolds: { type: 'array', items: { type: 'object', properties: { text: STR, affects: STRS }, required: ['text', 'affects'] } } }, required: ['donotHolds'] }, model: 'sonnet', effort: 'medium' })
  if (!dn || !Array.isArray(dn.donotHolds)) return { status: 'error', error: 'discovery failed: the do-not check returned nothing' }
  disc.donotHolds = dn.donotHolds
}

const TODAY = A.today || disc.today
const REPO = A.repo || disc.repo
const RM = disc.roadmapDir
const STRAT = disc.strategy
const INTEG = disc.integrationBranch
const BASEBR = A.baseBranch || INTEG
const TARGET = A.targetBranch || CFG.releaseBranch || disc.releaseBranch || `integracao/${disc.roadmapSlug}`
const STATUSES = {
  integrated: disc.integratedStatuses,
  plan: disc.deliverableStatuses[2],
  executing: disc.deliverableStatuses[3],
  onBranch: disc.deliverableStatuses[4],
  discarded: disc.discardedStatus || 'discarded',
  blocked: disc.blockedStatus || 'blocked',
}
disc.cards.forEach(c => { c.cell = c.status; c.status = cardStatus(c.status, STATUSES); c.onTarget = onTargetEffective(c, STATUSES) })
const STATUS_AFTER_MERGE = TARGET === INTEG ? STATUSES.integrated[0] : STATUSES.onBranch
if (TARGET === INTEG && !A.allowIntegrationBranch) return { status: 'error', error: `targetBranch (${TARGET}) is the integrationBranch; pass allowIntegrationBranch: true to merge into it.${EARLY_ON ? ` If ${WT}/_integracao exists, the early measure may have left it (a checkout of ${TARGET}); to remove it: git -C "${A.repo}" worktree remove "${WT}/_integracao"` : ''}` }
if (disc.checkerExists === false) return { status: 'error', error: `checker ${disc.checker} does not exist` }

// ---------------------------------------------------------------- selection
const byId = Object.fromEntries(disc.cards.map(c => [c.id, c]))
const heldMap = new Map((disc.donotHolds || []).flatMap(h => (h.affects || []).filter(id => byId[id]).map(id => [id, h.text])))
const picked = selectDeliverables({
  cards: disc.cards, statuses: STATUSES, selector: A.deliverables,
  filters: { phase: A.phase, priority: A.priority, track: A.track },
  heldBy: MODE === 'plan-only' ? new Map() : heldMap,
  overrideDonot: A.overrideDonot, autoDeps: !!A.autoDeps, force: !!A.force, maxDeliverables: A.maxDeliverables, explain: true,
})
if (picked.error) return { status: 'error', error: picked.error }
const order = picked.order
const noCriteria = order.filter(id => !(byId[id].acceptance || []).length)
if (noCriteria.length) return { status: 'error', error: `discovery failed: no acceptance criteria extracted for ${noCriteria.join(', ')}` }
const notes = [...picked.notes, ...(disc.donot || []).map(d => `roadmap "do not" restriction (check before running): ${d}`)]
const interrupted = unfinishedOutside(disc.cards, STATUSES, order)
for (const id of interrupted) notes.push(`${id}: interrupted merge on the target, outside this selection`)
if (A.force) for (const id of order) if (isUnfinished(byId[id], STATUSES)) notes.push(`${id}: force does not apply to an interrupted merge: it is validated and documented first`)
const isContract = d => d && (d.scope === 'contract' || d.scope === 'contrato')
const pendContract = disc.pendingDecisions.filter(d => isContract(d) && d.id && d.deliverable).map(d => ({ id: d.id, deliverable: d.deliverable }))
const startedByPending = disc.pendingDecisions.flatMap(d => (isContract(d) && Array.isArray(d.startedDependents) ? d.startedDependents : []))
const dynContract = []  // contract decisions recorded by this run
const begun = new Set()  // deliverables whose run started in this invocation
// A failed or unconfirmed record of a contract ruling still holds the dependents.
function holdUnconfirmed(E, x, ids) {
  rulingDecisions(x.rulings).forEach((r, i) => {
    if (r.scope !== 'contrato') return
    const id = ids[i] || `unconfirmed contract ruling of ${E}${i ? ' #' + i : ''}`
    if (!dynContract.some(d => d.id === id)) dynContract.push({ id, deliverable: E })
  })
}
const holdOf = id => {
  const h = heldBy({ cards: disc.cards, selected: order, contractDecisions: [...pendContract, ...dynContract], started: [...startedByPending, ...begun] }).get(id)
  return h ? holdReason(h) : ''
}
const heldAtStart = order.map(id => ({ id, reason: holdOf(id) })).filter(h => h.reason)
const isDone = c => !!c && ((c.onTarget && !isUnfinished(c, STATUSES)) || c.status === STATUSES.discarded)
const selection = { target: TARGET, base: BASEBR, integrationBranch: INTEG, readFrom: disc.readFrom, statusAfterMerge: STATUS_AFTER_MERGE, order, skippedUpfront: picked.skipped, held: heldAtStart, notes,
  deps: Object.fromEntries(order.map(id => [id, byId[id].deps.map(d => `${d}:${isDone(byId[d]) ? 'on target' : 'in this run'}`)])) }
log(`selection: ${order.join(' -> ') || '(empty)'}${picked.skipped.length ? ` | skipped: ${picked.skipped.map(s => s.id).join(', ')}` : ''}`)
if (MODE === 'run' && order.length && interrupted.length) {
  const resumeWith = { ...withoutApprove(A), deliverables: [...interrupted, ...order] }
  for (const id of interrupted) op('unfinished-merge', id, `the merge of ${id} is on ${TARGET} without a post-merge status and is outside this selection, so later merges would be measured on an unvalidated target`, `Run again with ${id} in deliverables so it is validated first (if a "do not" veto holds it, decide on overrideDonot), or revert the merge. That validation replaces the panel row with the post-merge status, so an open blocker note or per-piece status on that row is lost. If the merge was already validated, keep the row instead: write its Status cell as "code: ${STATUS_AFTER_MERGE}; <the existing segments>", which the workflow reads as finished, then run again`, resumeWith)
  return mkResult('needs-operator', { selection, resumeArgs: resumeWith })
}
if (MODE === 'dry-run' || !order.length) return mkResult(order.length ? 'done' : 'partial', { selection })
if (lowBudget()) {
  return mkResult('partial', { error: `remaining budget (${budget.remaining()}) is below the minimum per deliverable (${MIN_BUDGET})`, selection })
}

// ---------------------------------------------------------------- shared briefing
blqIds = new Set((disc.blockers || []).map(b => b.id))
const donotTxt = (disc.donot || []).map(d => `  * ${d}`).join('\n') || '  (none)'
const blockersTxt = (disc.blockers || []).map(b => `${b.id}: ${b.text}`).join('\n') || '(none)'
const gatesTxt = GATES.map(gateDesc).join('; ')
// Rule lines shared by the full briefing (COMMON_BASE) and the slim one (COMMON_SLIM_BASE).
const RULE_GIT = `- Git: commits only on your deliverable branch (or on the target ${TARGET}, only in the record, merge and docs stages). NEVER push, except the effect of a task you were told is external and AUTHORIZED. NEVER touch the branch ${INTEG}${TARGET === INTEG ? ' outside the merge/docs stages' : ''} or the worktree ${REPO}, except the integration worktree of the target when the operator authorized checkout:${TARGET}. NEVER use git stash or git add -A: add only your task's files. Commit messages end with the line "${TRAILER}".`
const RULE_RM = `- Delivery branches do NOT edit the roadmap folder ${RM} (that is done only in the record and docs stages, on the target).`
const RULE_CLEAN = `- When done, the working tree must be clean (git status --porcelain empty). Line-ending-only differences: git checkout -- <file>.`
const RULE_TMP = `- Temporary files only in ${WT}/_tmp/<your label>/ (create and delete when done). Nothing loose in ${WT}/. Scripts: write them to a file and run it; one simple command per call: no heredoc, no loop, no chaining with '&&' or ';'. Write files with the Write tool and commit with git commit -F <file>.`
const RULE_PROC = `- Processes: start servers only if the task needs them, in your deliverable's port range; stop everything you started before returning.`
const RULE_LOCKS = `- Shared resources: only agents told they HOLD a lock may use the resource that lock protects (${LOCK_ORDER.join(', ')}). Without the lock and needing it: return BLOCKED with needsLock=<name>.`
const RULE_EXT = `- NEVER perform an external effect (production, deploy, push, sending e-mail or messages, writing shared data, resetting or rolling back someone's checkout) unless your task is marked external and authorized; when in doubt it is external.`
const RULE_CONFLICT = CFG.conflictRules ? `- Conflicts in generated files: ${CFG.conflictRules}\n` : ''
const COMMON_BASE = `
FIXED RULES:
- Tracked roadmap in ${RM} (strategy: ${STRAT}). Registered decisions (${RM}decisions.md, as committed on ${TARGET}, and those cited in the PROJECT block, or the file it points to) are NEVER reopened or contradicted.
- The owner PRE-APPROVED: when a skill asks for confirmation or a choice, take the recommended option, record it and go on, except a strategy revision or migration and any external effect. Asking the user is FORBIDDEN (do not use AskUserQuestion).
- Inputs only humans can provide: do not invent the data; use a configurable placeholder or a marked synthetic fixture and report it in humanInputs. Authorization of an external effect is never a humanInput: the workflow asks the person for it when it reaches a plan task or an acceptance-evidence row declared external. Open roadmap blockers:
${blockersTxt}
  Human acts also include: sessions with users, acceptances, owner approvals, go/no-go, credentials and external accounts. Produce the artifacts; never record a fictional acceptance.
- Roadmap "do not" restrictions (violating any is category decisao, severity critical):
${donotTxt}
${RULE_GIT}
${RULE_RM}
${RULE_CLEAN}
${RULE_TMP}
${RULE_PROC}
${RULE_LOCKS}
- Canonical gates: ${gatesTxt}.
- Reviewers classify each problem with category: defeito (bug or unmet criterion), decisao (contradicts a registered decision), ambiente (limit of the local environment, not of the code; when a roadmap blocker is registered, cite its id in blq), fora-do-escopo (only a PRE-EXISTING problem outside the deliverable), pelo-plano (the plan foresaw it). A defect introduced by this diff is never fora-do-escopo nor pelo-plano. Excess scope is a defect.
${RULE_EXT}
- Autonomous decisions follow the recommended option and are recorded for the owner (Origin executor, status pending). Contradicting a registered decision, or changing a canonical gate (its command, kind or threshold), is category decisao, severity critical.
- Write code and generated artifacts in the language of the roadmap, consistent with the project.
${RULE_CONFLICT}PROJECT:
${PROJECT}`

// Mechanical stages (gates, evidence, sync, merge, review log, merge records, report) decide nothing about the roadmap,
// decisions, scope or review categories: they get only the rules they act on.
const COMMON_SLIM_BASE = `
FIXED RULES (mechanical stage):
${RULE_GIT}
${RULE_RM}
- Never write or quote a credential, token or key in any file, commit message, log or report; write 'provided through environment variable <NAME>' instead.
${RULE_CLEAN}
${RULE_TMP}
${RULE_PROC}
${RULE_LOCKS}
${RULE_EXT}
- Asking the user is FORBIDDEN (do not use AskUserQuestion).
${RULE_CONFLICT}PROJECT:
${PROJECT}`

// ---------------------------------------------------------------- preflight
phase('Preflight')
const FOREIGN_ITEM = 'checkout:' + TARGET
const foreignOk = authorized(FOREIGN_ITEM)
const foreignRule = foreignOk
  ? `If that path is not ${WT}/_integracao it is the person's own checkout, and the operator AUTHORIZED ${FOREIGN_ITEM}: use it for the steps below.`
  : `If that path is not ${WT}/_integracao it is the person's own checkout and ${FOREIGN_ITEM} is NOT authorized: STOP here and touch nothing in it (no setup, no install, no beforeEvidence and no gates; do not abort a merge or clean anything). Do only step 5 and return ok=true with integrationWorktree = that path, targetHead and envFacts, without a baseline.`
// Steps 3 and 4 are skipped in plan-only and after an early measure.
const SKIP = EARLY ? '(skip: the gates were measured before the discovery)' : MODE === 'plan-only' ? '(skip)' : ''
const pre = await agent(`${COMMON_BASE}

PREFLIGHT (once per run). ${MODE === 'plan-only' ? 'plan-only mode: do only steps 1, 2 and 5.' : 'You HOLD every lock.'}
1. If the branch ${TARGET} does not exist, create it from ${BASEBR}: git -C "${REPO}" branch ${TARGET} ${BASEBR}. git -C "${REPO}" config rerere.enabled true.
2. Integration worktree: if git worktree list already shows ${TARGET}, use that path; otherwise git -C "${REPO}" worktree add "${WT}/_integracao" ${TARGET}. ${foreignRule} If a merge is in progress whose message (file of git rev-parse --git-path MERGE_MSG) starts with "merge: E", it is an interrupted previous run: run git merge --abort only in ${WT}/_integracao, never elsewhere. A merge from another origin counts as dirty. It must be clean; if not, do NOT clean it: ok=false, errorKind="dirty", list the files in error.
3. ${SKIP || (SETUP_CMDS.length ? `Only if step 2 did not stop. Environment setup, in the integration worktree, in order: ${SETUP_CMDS.map(c => `"${c}"`).join('; ')}. If one fails, ok=false, errorKind="setup", with the output in error.` : 'No setup commands.')}
4. ${SKIP || `Only if step 2 did not stop. BASELINE in the integration worktree. First run: node "${RR}" baseline "${REPO}" ${TARGET} ${GATES_KEY} ${order.map(id => `${PREFIX}${id}:${artifactPaths(disc.roadmapSlug, id).dir}`).join(' ')}. If it prints JSON, that is recorded: skip only the gate measurement. Always, BEFORE any command: clean (git status --porcelain empty) and headSha (the full output of git rev-parse HEAD, 40 hex). Install first in both cases${INSTALL ? ` (${INSTALL})` : ' (nothing to install)'}. Then, unless recorded, measure every gate. ${measureTxt(GATES, i => gateNonce('preflight', i), '"<integration worktree>"', 'preflight-gates')}`}
5. envFacts (short, factual): available shells, presence and version of the tools the gates need, measured peculiarities (e.g. CRLF, scripts that require bash).
Return ok, errorKind, error, integrationWorktree, targetHead (git rev-parse HEAD of the integration worktree), clean, envFacts${SKIP ? '' : `, recorded (raw stdout of step 4's first command, verbatim, as a string; then no baseline) or baseline { headSha, clean, gates } (none when step 2 stopped)`}.`,
  { label: 'preflight', phase: 'Preflight', schema: S_PRE, model: 'sonnet', effort: 'medium' })
const rawHead = pre && pre.targetHead
if (pre) pre.targetHead = fullRef(pre.targetHead)
// The early measure wins over whatever the preflight returns. Rejected record: no baseline (stop).
if (pre && EARLY) pre.baseline = EARLY
else if (pre && MODE === 'run' && pre.recorded) pre.baseline = recordedBaseline(pre.recorded, pre.targetHead, GATES_KEY, GATES)
else if (pre && MODE === 'run' && pre.baseline) pre.baseline = await rereadPreflight(pre.baseline, pre.integrationWorktree)
const FOREIGN = !!pre && !!pre.integrationWorktree && !isOwnWorktree(pre.integrationWorktree, WT)
// Unauthorized foreign checkout: no baseline.
const foreignHold = FOREIGN && !foreignOk
if (!pre || !pre.ok || !pre.integrationWorktree || (MODE !== 'plan-only' && !pre.baseline && !foreignHold) || (MODE !== 'plan-only' && !foreignHold && !pre.targetHead)) {
  const kind = pre ? pre.errorKind || 'other' : 'other'
  op(`preflight:${kind}`, null, pre ? pre.error || (pre.ok && !pre.targetHead ? `targetHead is not a full SHA: ${rawHead}` : 'incomplete preflight') : 'null preflight agent',
    kind === 'dirty' ? `Clean or commit the listed files in the integration worktree of ${TARGET}` : kind === 'setup' ? 'Fix the environment setup command and run again' : 'Read the error and fix the environment',
    { ...A })
  return mkResult('needs-operator', { selection })
}
const INTWT = pre.integrationWorktree
const BASE = {}  // baseline: gate name -> GateResult
for (const g of (pre.baseline && pre.baseline.gates) || []) if (g && g.name) BASE[g.name] = g
let lastGood = pre.targetHead || TARGET  // target tip already validated; only changes inside the merge lock
if (MODE === 'run' && !foreignHold) {
  if (!validMeasure(pre.baseline, pre.targetHead, GATES)) {
    opInvalidBaseline(pre.baseline, pre.targetHead)
    return mkResult('needs-operator', { selection })
  }
  const red = isRedBaseline(GATES, BASE)
  if (red.length && !ACCEPT_RED) {
    op('preflight:red-baseline', null, `baseline of ${TARGET} is red in: ${red.join(', ')}`,
      zeroTestGates(GATES, BASE).length
        ? `Fix the command of ${zeroTestGates(GATES, BASE).join(', ')} so it runs tests, or set kind: exit on it in release.config.json if it is not a test suite. An explicitly accepted red baseline is honoured, but a tests gate with total 0 fails any deliverable that adds no tests`
        : 'Fix the target (or the environment) before running; with a red baseline the matching gates stop blocking regressions. To accept it anyway, pass acceptRedBaseline:true', { ...A })
    return mkResult('needs-operator', { selection })
  }
}
const baseTxt = () => GATES.map(d => `${d.name}: ${resultTxt(BASE[d.name])}`).join(' | ')
const prepNow = () => ({ targetHead: lastGood, gatesKey: GATES_KEY, baseline: { ...pre.baseline, headSha: lastGood, gates: Object.values(BASE) } })
const prepRun = () => `node "${RR}" prep "${REPO}" ${qJson(prepNow())}`
const COMMON_SLIM = () => `${COMMON_SLIM_BASE}
ENVIRONMENT MEASURED IN THE PREFLIGHT: ${pre.envFacts || '(not reported)'}
INTEGRATION WORKTREE ${INTWT}: ${FOREIGN ? `the person's own checkout (${FOREIGN_ITEM} ${authorized(FOREIGN_ITEM) ? 'authorized by the operator' : 'NOT authorized: do not touch it'})` : 'created by this workflow'}.`

// ---------------------------------------------------------------- gates (numeric, judged by the script)
// B = baseline to measure against: the branch uses the snapshot taken at its last sync; post-merge uses the live BASE.
const snapshotBase = () => JSON.parse(JSON.stringify(BASE))
const gateOnce = (g, dir, label, ph, range) => withLocks(g.locks, () => agent(`${COMMON_SLIM()}

MEASURE the gates below in ${dir} (fix nothing). ${lockNote(g.locks)} First, BEFORE any command: clean (git status --porcelain empty; line-ending-only differences: git checkout -- <file>) and headSha (the full output of git rev-parse HEAD, 40 hex). Install first if a dependency manifest changed${INSTALL ? ` (${INSTALL})` : ''}.
${measureTxt(g.defs, i => gateNonce(label, i), shq(dir), gateTask(label))}
Also return changedFiles = git diff --name-only ${range}, and in log the relevant part of each failing output.`,
  { label, phase: ph, schema: S_MEASURE, model: 'sonnet', effort: 'medium' }))
// An invalid measure (null agent, dirty tree, wrong commit, exit and names disagreeing) is retried once and then counts as an infra failure, never as green.
const measuredGroup = async (g, dir, label, ph, exp, range) => {
  for (const suffix of ['', '-retry']) {
    const r = await rereadMeasure(g.defs, await gateOnce(g, dir, label + suffix, ph, range), i => gateNonce(label + suffix, i), dir, gateTask(label), label + suffix, ph)
    if (validMeasure(r, exp, g.defs)) return { ...r, headSha: normSha(r.headSha) }
  }
  return null
}
const gates = async (dir, label, ph, B = null, exp = null, range = `${TARGET}...HEAD`) => {
  const groups = gateGroups(GATES)
  const parts = await parallel(groups.map((g, i) => () => measuredGroup(g, dir, `${label}${groups.length > 1 ? '-' + (i + 1) : ''}`, ph, exp, range)))
  if (parts.some(p => !p) || parts.some(p => !gateShaMatch(p.headSha, parts[0].headSha))) {
    return { m: null, ok: false, nullAgent: true, failures: [], summary: 'measurement null or invalid (dirty tree, wrong commit, a missing gate or exit and failing names in disagreement)' }
  }
  const changedFiles = [...new Set(parts.flatMap(p => p.changedFiles || []))]
  const m = { headSha: parts[0].headSha, clean: true, gates: parts.flatMap(p => p.gates), changedFiles, log: parts.map(p => p.log || '').join('\n---\n') }
  const r = allPass(GATES, m, B || BASE, changedFiles)
  return { m, ok: r.ok, nullAgent: false, failures: r.failures, summary: gateSummary(GATES, m, B || BASE) }
}

// ---------------------------------------------------------------- roadmap record (serialized on the target)
let integBroken = null
const NO_REVISION = `Do NOT propose, write or approve a strategy revision or a format migration, whatever the event triggers: the owner's pre-approval never covers them. Do not edit any file of ${RM} by hand: the commands above are the whole roadmap job.`
// Fixed clause of the prompts of the native spec and plan stages (E8): no stage ever asks.
const NO_ASK = 'Never ask the person anything: no question, no AskUserQuestion, no choice handed back in your answer. Take the recommended option, record it and go on.'
const implAgent = (p, o) => agent(p, { agentType: 'productivity-tools:implementer', schema: S_IMPL, ...o })
const revAgent = (p, o) => agent(p, { agentType: 'productivity-tools:task-reviewer', schema: S_TASKREVIEW, ...o })
const LANG = disc.language || ''
const CELL_CHARS = Number.isInteger(disc.cellChars) && disc.cellChars > 0 ? disc.cellChars : 300
const absFolder = INTWT.replace(/\/+$/, '') + '/' + RM.replace(/\/+$/, '')
// Text of the decision action (spec and review stops).
const OWNER_DEC = `first record the owner's decision with the roadmap-tracker in ${RM}decisions.md on ${TARGET} and commit it: a DEC of origin user, its Contradicts field naming any DEC it goes against, the replaced DEC marked as superseded by it. Then run again citing that DEC in notes. This run records only executor decisions: one given only in notes would be recorded as the executor's, pending ratification.`
const DECIDE = `To keep the registered decision, cite its DEC id in notes. To change it, ${OWNER_DEC}`
// Last status word written per deliverable (segment "code" when the cell has labels), starting from the discovery.
const pieceOf = c => (statusSegments(c.cell).some(sg => sg.label) ? 'code' : '')
const lastWord = new Map(disc.cards.map(c => {
  const segs = statusSegments(c.cell)
  const sg = pieceOf(c) ? segs.find(x => /^(code|c[oó]digo)$/.test(x.label)) : segs[0]
  return [c.id, sg ? sg.status : '']
}))
const CHECKERS = {}  // E -> result.checker of the last brief --json read by the docs stage
const numbered = list => list.map((c, i) => (i + 1) + '. ' + c).join('\n')
// Records one status of deliverable E through the tracker CLI; the verdict is computed over raw outputs only.
// extra = { rulings?: spec rulings (the only source of recorded decisions), pending?, inflight?: { add|remove, note }, reason?, source? }.
const recordStatus = (E, status, refs, extra) => mergeLock(async () => {
  if (integBroken) return null
  const x = extra || {}
  const c = byId[E]
  const piece = pieceOf(c)
  const cur = lastWord.get(E)
  let blockedBy = null
  if (cur === STATUSES.blocked && status !== STATUSES.blocked) {
    const id = (/\bBLQ-\d+\b/.exec(c.cell || '') || [])[0]
    if (id) blockedBy = { id, affects: ((disc.blockers || []).find(bl => bl.id === id) || {}).affects || [E] }
  }
  const rc = recordCommands({ cli: A.trackerCli, folder: absFolder, E, word: status, piece, blockedBy, evidence: refs, logWhat: x.reason, decisions: rulingDecisions(x.rulings), pending: x.pending,
    inflight: x.inflight, skipStatus: cur === status, lang: LANG, cellChars: CELL_CHARS, source: x.source || RM + 'state.md', blockedStatus: STATUSES.blocked })
  if (rc.error) { holdUnconfirmed(E, x, []); return { ok: false, failures: [rc.error], head: null, cuts: [] } }
  const msg = phrases(LANG).commit(E, status)
  // The commands run in verify-run.mjs group (one script-runner call per chunk): it stops at the first failure and commits what was written.
  // A payload over CMD_CAP characters splits into consecutive chunks (no command is cut), each with its own finally; a failed chunk stops the next ones.
  const grp = (k, steps) => ({ nonce: `${RUN_TAG}:${E}:${status}:${k}`, cwd: INTWT, steps, finally: { commit: { add: [RM], message: [msg, TRAILER] } } })
  const grpCmd = g => `node "${VERIFY_RUN}" group ${encArg(g)}`
  const chunks = []
  for (const s of rc.commands) {
    const k = chunks.length - 1
    if (k >= 0 && grpCmd(grp(k, [...chunks[k], s])).length <= CMD_CAP) chunks[k].push(s)
    else chunks.push([s])
  }
  const big = chunks.map((c, k) => grpCmd(grp(k, c)).length).find(n => n > CMD_CAP)
  if (big) { holdUnconfirmed(E, x, []); return { ok: false, failures: [`a single record step makes a command of ${big} characters, above the limit of ${CMD_CAP}: not dispatched`], head: null, cuts: rc.cuts } }
  let results = { runs: [] }
  for (let k = 0; k < chunks.length && results; k++) {
    const g = grp(k, chunks[k])
    // The copy repeats (the group is idempotent by nonce, DEC-714): the SAME command up to 5 attempts, 1-2 haiku, 3-5 sonnet; a refusal signed by the script is final.
    const base = `${E}:status-${status}${k ? `-part${k + 1}` : ''}`
    let v = { ok: false }
    for (let a = 1; a <= 5; a++) {
      const out = await agent(runPrompt(grpCmd(g),`Do NOT propose, write or approve a strategy revision or a format migration: the owner's pre-approval never covers them.\n`),
        { agentType: 'productivity-tools:script-runner', label: a === 1 ? base : `${base}-retry${a}`, phase: 'Plan', schema: S_RUN, model: a < 3 ? 'haiku' : 'sonnet', effort: a < 3 ? 'low' : 'medium' })
      v = checkRun(out && out.stdout, 'verify-run', g.nonce)
      if (v.ok && v.data.mode === 'group' && Array.isArray(v.data.steps)) break
      v = { ok: false }
      let o = null
      try { o = JSON.parse(String(out && out.stdout)) } catch { /* not JSON */ }
      if (o && o.tool === 'verify-run' && o.error !== undefined && o.nonce === g.nonce) break  // a refusal of this very group; without the nonce the command was altered: a bad copy
    }
    if (!v.ok) { results = null; break }
    for (const s of v.data.steps) results.runs.push({ n: results.runs.length + 1, exit: s.exit, stdout: s.out })
    if (v.data.stopped || v.data.steps.some(s => s.exit !== 0)) break
  }
  const read = await readBack(E, `${E}:status-${status}-read`, 'Plan', INTWT, absFolder, piece)
  CHECKERS[E] = parseCli(read?.brief)?.result?.checker || CHECKERS[E]
  if (!results || !read) { holdUnconfirmed(E, x, []); return { ok: false, failures: [!results ? 'null record agent' : 'null re-read agent'], head: null, cuts: rc.cuts } }
  const v = recordVerdict({ expected: rc.commands, results, read, E, word: status, piece, blockedStatus: STATUSES.blocked })
  const failures = rc.commands.length ? v.failures : v.failures.filter(f => f !== 'the record agent ran no command')
  const ok = failures.length === 0
  if (ok) {
    const rds = rulingDecisions(x.rulings)
    v.decisionIds.forEach((id, i) => { if (rds[i] && rds[i].scope === 'contrato' && v.holdIds.includes(id) && !dynContract.some(d => d.id === id)) dynContract.push({ id, deliverable: E }) })
    lastWord.set(E, status)
    if (read.head) lastGood = read.head  // a record-only commit does not invalidate what was already validated
  } else holdUnconfirmed(E, x, v.decisionIds)  // fail safe (AC8)
  return { ok, failures, head: ok ? read.head : null, cuts: rc.cuts }
})

// ============================================================================ one deliverable
async function runDeliverable(E, idx) {
  const card = byId[E]
  const wt = `${WT}/${E}`
  const br = `${PREFIX}${E}`
  const port = 5200 + idx * 10
  const human = []
  let lost
  const out = { id: E, merged: false, ok: false, human, concerns: [], acceptedRisks: [], reviews: [], externalRun: [], recordCuts: [] }
  const annotateHuman = () => { const kept = annotateAuthorizedHuman(human, out.externalRun); human.length = 0; human.push(...kept) }
  const baseOf = (withNotes = true) => `${COMMON_BASE}
DELIVERABLE ${E}: worktree ${wt}, branch ${br}, port range ${port}-${port + 9}.${(withNotes && A.notes && A.notes[E]) ? `\nOWNER INSTRUCTION OR ANSWER FOR ${E}: ${A.notes[E]}
Never write or quote a credential, token or key from the owner instruction in any file, commit message, review finding or report; write 'provided through environment variable <NAME>' instead.` : ''}`
  const ctxFor = extra => ({ base: baseOf(), envFacts: pre.envFacts, baseline: baseTxt(), E, target: TARGET, wt, planPath: plan && plan.planPath, specPath: spec && spec.specPath, locks: [], ...extra })
  const C = () => briefing(ctxFor())
  // Briefing without the owner notes, for every stage that writes to a committed record (docs, review log, merge-fix).
  const Cn = () => briefing({ ...ctxFor(), base: baseOf(false) })
  // Slim briefing for the mechanical stages (no owner notes: several write committed records).
  const Cs = () => `${COMMON_SLIM()}\nDELIVERABLE ${E}: worktree ${wt}, branch ${br}, port range ${port}-${port + 9}.`
  const cardRef = `card ${E} in ${STRAT} (section ${E}; REQs ${card.reqs.join(', ')}; depends on ${card.deps.join(', ') || '-'}${card.critical ? '; CRITICAL' : ''})`
  const noteE = A.notes && A.notes[E]
  const execNote = /^\s*executor:/i.test(noteE)
  const cardAc = (card.acceptance || []).map(a => ({ id: a.id, text: a.text, tag: parseVerifyTag(a.text) }))
  const TASK_LOCKS = LOCK_ORDER.filter(n => n !== 'merge')
  const AP = artifactPaths(disc.roadmapSlug, E)
  let spec = null, plan = null
  let specRef = null, planRef = null  // null while recovering an interrupted merge
  let setupOk = false  // the worktree exists, so the log can be written
  // Outside the spec and plan stages, an approved spec or plan is never edited for a finding.
  const noSpecEdit = () => `Never edit the spec${specRef ? ' ' + specRef : ''} or the plan${planRef ? ' ' + planRef : ''} to satisfy a finding: they are approved, so if an item can only be met by changing them, do not apply it and explain in concerns.`
  const fmtRisk = x => `${x.stage}: [${x.severity}/${x.category}] ${x.description}`
  const acceptRisks = (stage, issues) => out.acceptedRisks.push(...issues.map(i => ({ stage, severity: i.severity, category: i.category, description: i.description, file: i.file })))
  const persistReviews = async (tag, stages, tip, from) => {
    if (!setupOk || (!stages && !out.reviews.length && !out.externalRun.length && !out.recordCuts.length && !(out.tasks || []).length)) return
    const cutsTxt = out.recordCuts.length ? ', plus a section "Textos cortados no registro": one entry per item of recordCuts (origin = source, where it went in, the full text), keeping the earlier entries' : ''
    const ranTxt = out.externalRun.length ? ', plus a section "External effects run": one line per entry of externalRun (item, title or command, status or exit, reviewed), keeping the earlier lines' : ''
    const w = await agent(`${Cs()}

${stages ? `Run first: ${recAt(stages, tip)} (ignore a failure).\n\n` : ''}Write ${AP.reviews} on the branch ${br}, in the language of the roadmap, with the review log (if that file already exists, keep all it holds and add this run; never remove or rewrite an earlier record): per stage or task, the rounds (round number, reviewer model, tier of the fix that preceded it), the critical/important issues with category and description, the count of minor ones, unresolved items and accepted risks, plus concerns, gates and the human inputs (what, blq, workaround, blocking)${ranTxt}${cutsTxt}. Transcribe faithfully; do not summarize blocking issues. Data: ${JSON.stringify({ reviews: out.reviews, acceptedRisks: out.acceptedRisks, concerns: out.concerns, gates: out.gates, tasks: out.tasks, humanInputs: human, failure: out.error || null, ...(out.externalRun.length ? { externalRun: out.externalRun } : {}), ...(out.recordCuts.length ? { recordCuts: out.recordCuts } : {}) })}
Commit only that file ("${E}: review log${tag ? ' (' + tag + ')' : ''}").${from ? ` Return head (git rev-parse HEAD) and files (git diff --name-only ${from}..HEAD).` : ''}`,
      { label: `${E}:review-log${tag ? '-' + tag : ''}`, phase: 'Plan', model: 'sonnet', effort: 'medium', ...(from && { schema: S_LOGHEAD }) })
    if (w == null) out.concerns.push(`review log${tag ? ' (' + tag + ')' : ''} not written: null agent`), op('docs', E, 'review log not written', `Write it on ${br}`, null)
    return w
  }
  // Not enumerable: the blocked record, written later, logs its cut texts through them.
  Object.defineProperty(out, 'logPath', { value: () => AP.reviews })
  Object.defineProperty(out, 'persistLog', { value: persistReviews })
  const fail = async (kind, msg) => {
    out.error = msg; out.failKind = kind; out.branch = br; out.worktree = wt
    await persistReviews('failed')
    return out
  }
  // Human acts and accepted risks of an earlier run live only in the persisted files; resume reads them here.
  const readPersistedLog = (dir, ph) => agent(`Read-only. In "${dir}" read ${AP.reviews} (the review log), ${AP.spec} (the spec) and ${AP.plan} (the plan). found = true only if at least one of those files was read. acceptedRisks = every accepted risk listed in the review log (stage, severity, category, description, file when given); an accepted risk is an item the log lists as accepted, never a finding that was fixed or that only appears as an issue of a round; empty list when none. humanInputs = every item of the "Depends on human input" section of the spec plus every human input listed in the review log (what, blq when named, workaround, blocking), one entry per distinct item; empty list when there are none. ac = every row of the "Acceptance criteria evidence" section of the plan (ac = the criterion id alone; kind = test, smoke, integration, human or blocked; blq when named); empty list when the plan or the section is absent. externalRun = every line of the "External effects run" section of the review log (item, title, command, status, exit, reviewed, each only when written), one entry per distinct item and command; empty list when the section is absent. Transcribe faithfully, do not invent.`,
    { label: `${E}:resume-review-log`, phase: ph, schema: S_RESUMELOG, model: 'sonnet', effort: 'medium' })
  const restoreFromLog = (rl, unsettled = []) => {
    const strip = h => unsettled.reduce((x, item) => ({ ...x, what: String(x.what || '').replace(` [${RAN_MARK}: ${item}]`, '') }), h)
    human.push(...missingFrom(human, (rl.humanInputs || []).map(strip), humanKey))
    out.acceptedRisks.push(...missingFrom(out.acceptedRisks, rl.acceptedRisks, x => `${x.stage}|${x.description}`))
    out.externalRun.push(...missingFrom(out.externalRun, (rl.externalRun || []).filter(e => !unsettled.includes(e.item)), x => `${x.item}|${x.command || ''}`))
    annotateHuman()  // what an earlier run already did must not come back as a request
  }
  // The target is checked out in the person's checkout: every stage commits, merges or resets there, so nothing runs without authorization.
  if (FOREIGN && !authorized(FOREIGN_ITEM)) {
    return fail('externo', `the target ${TARGET} is checked out in ${INTWT} and ${FOREIGN_ITEM} is not authorized`)
  }

  const reviewLoop = (...a) => runReviewLoop({ maxFix: MAXFIX, blqIds, reviews: out.reviews, concerns: out.concerns, acceptRisks }, ...a)

  // Clears uncommitted files left by an interrupted run; the patch is kept in _tmp.
  const sanitize = async stage => {
    const dir = `${WT}/_tmp/${E}-dirty`
    const r = await agent(`RESUME CLEANUP in worktree ${wt} (branch ${br}), left with uncommitted files from an interrupted run. Only in this worktree:
1. mkdir -p "${dir}"; git -C "${wt}" diff --binary HEAD > "${dir}/${stage}.patch"; git -C "${wt}" ls-files --others --exclude-standard > "${dir}/${stage}-untracked.txt" and copy those files into "${dir}/${stage}-untracked/".
2. git -C "${wt}" reset --hard HEAD; git -C "${wt}" clean -fd.
3. Return ok, head (git rev-parse HEAD), clean (status --porcelain empty), leftovers.`,
      { label: `${E}:clean-${stage}`, phase: 'Setup', schema: S_ROLLBACK, model: 'haiku', effort: 'low' })
    if (!r || !r.ok || r.clean === false) return false
    out.concerns.push(`resume: uncommitted files from a previous run were discarded; patch in ${dir}`)
    return true
  }

  const specTxt = () => specRef || AP.spec
  const planTxt = () => planRef || AP.plan
  const reviewsTxt = () => (specRef ? AP.reviews : `(review log of the branch ${br}, if any)`)
  const conflictTxt = CFG.conflictRules ? ` Rules for generated files: ${CFG.conflictRules}.` : ''

  const reviewConflicts = async (sha, dir, label) => {
    const cr = await agent(`${C()}

Review (read-only) the conflict resolutions of the merge ${sha} in ${dir}: git -C "${dir}" show --cc ${sha}. Blocks (defeito): a part of one of the branches lost, duplicated code, a generated file resolved by hand, inconsistent counts in docs. Measure headSha, clean, commitsInRange=1.`,
      { label, phase: 'Merge', schema: S_REVIEW, model: 'opus', effort: 'high' })
    if (!cr) return { ok: false, kind: 'infra', why: 'conflict resolution review: null agent' }
    out.reviews.push({ stage: label, rounds: [{ round: 1, reviewModel: 'opus', fixTier: null }], ...compact(cr.issues), unresolved: blocking(cr) })
    if (blocking(cr).filter(i => isHard(i, blqIds)).length) return { ok: false, kind: 'conteudo', why: `conflict resolution rejected: ${fmt(blocking(cr))}` }
    acceptRisks(label, blocking(cr))
    return { ok: true }
  }

  const markBroken = async (why, kind = 'conteudo', doNow = null) => {
    // The merge is already on the target: whatever the failure kind, it stays unvalidated and later merges must stop.
    integBroken = `the merge of ${E} is already on ${TARGET} and ${kind === 'infra' ? 'could not be validated' : 'failed validation'}: ${why}`
    op('merge-rejected', E, integBroken, doNow || (kind === 'infra' ? `Fix the environment and run again with deliverables:["${E}"] (the run resumes as validate-and-document); if you decide to drop the merge: git -C "${INTWT}" revert -m 1 <merge>` : `Fix it on ${TARGET} and run again with deliverables:["${E}"]. To undo: git -C "${INTWT}" revert -m 1 <merge>, delete the branch ${br} and the worktree ${wt}, and run again (the deliverable restarts from scratch)`), { ...A, deliverables: [E] })
    return { ok: false, broken: true, kind, why }
  }

  // A risk accepted after the merge commit lives only in memory until the docs stage: commit it to the log on the target, where a finish-merge reads it.
  // Returns the head the next measure must expect (null when the head is not a full SHA: then it expects no commit).
  const persistMergeRisks = async (from, exp) => {
    const fresh = out.acceptedRisks.slice(from)
    if (!fresh.length) return exp
    const w = await agent(`${Cs()}

Integration worktree ${INTWT} (branch ${TARGET}). Risks were accepted during the merge of ${E}. Add them to the accepted risks of its review log on ${TARGET}, ${AP.reviews} (create it if there is none), keeping everything the file holds: ${JSON.stringify(fresh)}
Commit only that file ("${E}: accepted merge-stage risks"). Return head (git rev-parse HEAD after the commit) and commit.`,
      { label: `${E}:merge-risks`, phase: 'Merge', schema: S_LOGGED, model: 'sonnet', effort: 'medium' })
    if (!w || !w.head) { out.concerns.push(`merge-stage accepted risks not committed to the review log: ${fresh.map(fmtRisk).join('; ')}`); return exp }
    return fullRef(w.head)
  }

  // Evidence effects run after the last branch log: commit them on the target. Returns the head the next measure expects (null when not a full SHA).
  const persistMergeEffects = async exp => {
    const ran = out.externalRun.filter(e => e.command)
    if (!ran.length) return exp
    const w = await agent(`${Cs()}

Integration worktree ${INTWT} (branch ${TARGET}). In the section "External effects run" of the review log of ${E} on ${TARGET}, ${AP.reviews} (create the section, or the file if there is none), add one line per entry (item, command, exit) that is not there yet, keeping everything the file holds: ${JSON.stringify(ran)}
Commit only that file ("${E}: external effects of the acceptance evidence"). Return head (git rev-parse HEAD after the commit) and commit.`,
      { label: `${E}:merge-effects`, phase: 'Merge', schema: S_LOGGED, model: 'sonnet', effort: 'medium' })
    if (!w || !w.head) { out.concerns.push(`external effects not committed to the review log, so a resume of this merge would not know they ran: ${ran.map(e => e.item).join(', ')}`); return exp }
    return fullRef(w.head)
  }

  // E99/DEC-047: any doubt measures.
  const reusedMeasure = async exp => {
    const v = out.brM, o = v && exp && await agent(runPrompt(`node "${pluginRoot}/scripts/pre-merge.mjs" reuse --repo "${INTWT}" --merge ${exp} --validated ${v.headSha} --record-dir ${AP.dir}`),
      { agentType: 'productivity-tools:script-runner', label: `${E}:merge-reuse`, phase: 'Merge', schema: S_RUN, model: 'haiku', effort: 'low' })
    const r = o?.exit === 0 && runKey(o.stdout)
    if (r?.reuse !== true || `${r.tool} ${r.command} ${r.merge} ${r.validated}` !== `pre-merge reuse ${exp} ${v.headSha}` || ![r.mergeTree, r.validatedTree].every(t => /^[0-9a-f]{40}$/.test(t)) || !r.ignored?.every?.(f => f === AP.reviews || f === AP.run)) return
    const m = { ...v, headSha: exp, changedFiles: [...new Set([...v.changedFiles, ...r.ignored])] }, B = mergeFloor(BASE, v, out.removedN)
    if (allPass(GATES, m, B, m.changedFiles).ok) return { m, ok: true, summary: `reused: tree ${r.mergeTree} = measured ${v.headSha} | ${gateSummary(GATES, m, B)}` }
  }

  // Post-merge gates (one reviewed fix), baseline refresh and docs. Runs inside the merge lock.
  const postMerge = async (mergeCommit, conflicts, onBad, firstExp = mergeCommit, reused) => {
    let g
    let exp = firstExp
    for (let k = 0; ; k++) {
      g = !k && reused || await gates(INTWT, `${E}:merge-gates${k + 1}`, 'Merge', mergeFloor(BASE, out.brM, out.removedN), exp, `${mergeCommit}^1..HEAD`)
      if (g.ok) break
      if (k >= 1 || g.nullAgent) return onBad(`post-merge gates failed: ${g.summary}`, g.nullAgent ? 'infra' : 'conteudo')
      const preFix = g.m.headSha
      const fx = await withLocks(TASK_LOCKS, () => implAgent(`${Cn()}

Integration worktree ${INTWT} (branch ${TARGET}). ${lockNote(TASK_LOCKS)} The post-merge gates of ${E} failed:
${g.summary}
Failing output: ${String(g.m.log || '').slice(0, 3000)}
Fix on ${TARGET} with a test and commit "${E} merge-fix: ...". Do not mask failures. ${noSpecEdit()}`,
        { label: `${E}:merge-fix`, phase: 'Merge', model: 'sonnet', effort: 'medium' }))
      if (!fx || fx.status === 'BLOCKED') return onBad(`post-merge fix ${fx ? 'BLOCKED: ' + fx.summary : 'null'}`, fx ? 'conteudo' : 'infra')
      const rr = await agent(`${Cn()}

Review (read-only) the post-merge fix: git -C "${INTWT}" diff ${preFix}..HEAD. Blocks (defeito): masking a test, relaxing an assertion, skipping a suite, introducing a defect, an edit to the spec or the plan. Measure headSha, clean, commitsInRange.`,
        { label: `${E}:merge-fix-review`, phase: 'Merge', schema: S_REVIEW, model: 'opus', effort: 'medium' })
      if (!rr || blocking(rr).filter(i => isHard(i, blqIds)).length) return onBad(`post-merge fix rejected: ${rr ? fmt(blocking(rr)) : 'null agent'}`, rr ? 'conteudo' : 'infra')
      const riskFrom = out.acceptedRisks.length
      acceptRisks('merge-fix', blocking(rr))
      exp = await persistMergeRisks(riskFrom, fullRef(rr.headSha))
    }
    Object.assign(BASE, refreshBaseline(BASE, GATES, g.m, g.m.changedFiles))
    lastGood = g.m.headSha

    // Roadmap part of the docs stage: the exact CLI commands, assembled here; the verdict is computed over raw outputs.
    const docPiece = pieceOf(byId[E])
    const ranHuman = h => String(h.what || '').includes('[' + RAN_MARK + ':')
    const pendRoom = CELL_CHARS - `(${phrases(LANG).owner}) `.length
    const critPending = (out.acOpen || []).map(x => fitCell(phrases(LANG).critNoEvidence(E, x.ac, x.kind, x.blq), pendRoom, planTxt(), LANG).text)
    const docsRc = skipStatus => recordCommands({ cli: A.trackerCli, folder: absFolder, E, word: STATUS_AFTER_MERGE, piece: docPiece, blockedBy: null,
      evidence: [mergeCommit, `gates ${GATES.map(d => d.name).join(', ')}`, specTxt(), planTxt(), reviewsTxt()], statusEvidence: [mergeCommit], decisions: rulingDecisions(lost), skipStatus,
      pending: [...out.acceptedRisks.map(fmtRisk), ...human.filter(h => !ranHuman(h)).map(h => h.what), ...critPending], inflight: { remove: br },
      lang: LANG, cellChars: CELL_CHARS, source: reviewsTxt(), blockedStatus: STATUSES.blocked })
    const docsAll = docsRc(false).commands
    const docsFirst = docsRc(lastWord.get(E) === STATUS_AFTER_MERGE).commands
    // Human items marked as already run stay with the agent's judgment: it runs the assembled add-pending only for the ones that keep an open need.
    const docsMaybe = recordCommands({ cli: A.trackerCli, folder: absFolder, E, word: STATUS_AFTER_MERGE, piece: docPiece, blockedBy: null, evidence: [], decisions: [], skipStatus: true,
      pending: human.filter(ranHuman).map(h => h.what), lang: LANG, cellChars: CELL_CHARS, source: reviewsTxt(), blockedStatus: STATUSES.blocked }).commands
    let docs = null, meas = null, verdict = null, docsMeasure = null
    let cmds = docsFirst
    for (let k = 0; k < 2; k++) {
      docs = await agent(`${Cn()}

DOCS STAGE of deliverable ${E} in the integration worktree ${INTWT} (branch ${TARGET}); merge ${mergeCommit}. Only this stage edits the project docs and ${RM}.
1. Project docs: ${DOCS.instructions || '(no project docs instructions configured: skip this item)'}
2. Roadmap: ${E} goes to "${STATUS_AFTER_MERGE}"${STATUS_AFTER_MERGE !== STATUSES.integrated[0] ? ` (merged into ${TARGET}, not yet into the integrationBranch ${INTEG})` : ''}, ${br} leaves the inflight block, and the accepted risks, pending human inputs and criteria without automatic evidence go to pending. Run exactly these commands, in this order, and stop at the first one whose exit is not 0:
${cmds.length ? numbered(cmds) : '(none: everything of this item is already recorded)'}
${BASH_ONLY}
${docsMaybe.length ? `A human item marked "[${RAN_MARK}: ...]" names an external effect this run was authorized for and already ran: when the item asks only for that authorization it is fulfilled, so leave it out of pending; any other need the item states stays open in pending. For each such item that keeps an open need, run its assembled command below after the list above, without changing its text:
${docsMaybe.map(c => '- ' + c).join('\n')}
` : ''}Never record a human act (acceptance, go/no-go, credentials) as done.
3. ${NO_REVISION}
4. Return in runs, for each command you ran: command (the exact text), exit and stdout (the whole output). Then commit the files of item 1 and of ${RM}, adding only them (never git add -A), with "docs: ${E} on ${TARGET}" and the trailer "${TRAILER}", and return the commit hash in commit.${k ? `\nFIX ROUND. The independent measurement found: ${JSON.stringify(docsMeasure)}. Fix what it lists${DOCS.measure ? ' (measureOk must be true)' : ''}; the commands above are only those that still lack a good result.` : ''}`,
        { label: `${E}:docs${k + 1}`, phase: 'Docs', schema: S_DOCS, model: 'sonnet', effort: 'medium' })
      // The roadmap read-back is code (verify-run read) and runs after the measurement program, so a dirtying measurement shows; only DOCS.measure still needs a model.
      const mm = !DOCS.measure ? {} : await agent(`MEASUREMENT (read-only) in the worktree "${INTWT}": write this Node program to "${WT}/_tmp/${E}-docs-measure.cjs", run exactly: cd "${INTWT}" && node "${WT}/_tmp/${E}-docs-measure.cjs", delete the file and return its JSON as measureOk (ok) and measureDetails (details):
${DOCS.measure}
${BASH_ONLY}`,
        { label: `${E}:docs-measure${k + 1}`, phase: 'Docs', schema: S_DOCMEAS, model: 'haiku', effort: 'low' })
      const rd = mm ? await readBack(E, `${E}:docs-read${k + 1}`, 'Docs', INTWT, absFolder, docPiece) : null
      meas = rd && mm ? { ...rd, measureOk: mm.measureOk, measureDetails: mm.measureDetails } : null
      if (docs && meas) {
        const maybeSet = new Set(docsMaybe)
        verdict = recordVerdict({ expected: cmds, results: { error: docs.error, runs: (docs.runs || []).filter(r => !(r && maybeSet.has(r.command) && !cmds.includes(r.command))) }, read: { status: meas.status, brief: meas.brief, pendingDecisions: meas.pendingDecisions, head: meas.head, porcelain: '', exits: meas.exits }, E, word: STATUS_AFTER_MERGE, piece: docPiece, blockedStatus: STATUSES.blocked })
        if (!cmds.length) verdict.failures = verdict.failures.filter(f => f !== 'the record agent ran no command')
        verdict.ok = verdict.failures.length === 0
        const bc = parseCli(meas.brief)
        if (bc && bc.result && bc.result.checker) CHECKERS[E] = bc.result.checker
        docsMeasure = { failures: verdict.failures, clean: meas.clean, head: meas.head, ...(DOCS.measure ? { measureOk: meas.measureOk, measureDetails: meas.measureDetails } : {}) }
        if (verdict.ok && meas.clean !== false && (!DOCS.measure || meas.measureOk === true)) break
        // Second round: only the commands without a good result, plus set-status when the panel does not show the word.
        const panelFailed = verdict.failures.some(f => /^reread (panel|status)/.test(f))
        const left = new Set(commandsLeft(docsFirst, docs.runs))
        cmds = docsAll.filter(c => left.has(c) || (panelFailed && cliVerb(c) === 'set-status'))
      } else { docsMeasure = { failures: [!docs ? 'null docs agent' : !mm ? 'null measurement agent' : 'null docs read'] }; cmds = docsFirst }
    }
    const docsOk = !!verdict && verdict.ok && !!meas && meas.clean !== false && (!DOCS.measure || meas.measureOk === true)
    if (docsOk && meas.head) lastGood = meas.head
    return { ok: true, mergeCommit, conflicts, gates: g.summary, docsOk, docsMeasure }
  }

  // Closes the deliverable from the result of the merge block.
  const closeOut = async result => {
    if (result.broken) { out.merged = true; out.broken = true; out.concerns.push(`merge on the target without validation: ${result.why}`); return out }
    if (!result.ok) return fail(result.kind, `not merged: ${result.why}`)
    out.merged = true
    out.ok = true
    out.merge = result
    if (!result.docsOk) {
      out.concerns.push(`docs with pending items after 2 rounds: ${JSON.stringify(result.docsMeasure)}`)
      op('docs', E, `docs or roadmap inconsistent after the merge of ${E}: ${JSON.stringify(result.docsMeasure)}`, 'Fix the record and run the roadmap checker on the target', null)
    }
    const cl = await agent(`CLEANUP of deliverable ${E}: run once: node "${VERIFY_RUN}" procs ${encArg({ nonce: `${RUN_TAG}:${E}:procs`, wt, ports: [port, port + 9] })} and put in leftovers each pid of its failed and each item of its unchecked; stop any service you find that was started for ${E}; FIRST: if ${wt} still exists and git -C "${wt}" status --porcelain is not empty, a patch is needed: mkdir -p "${WT}/_tmp/${E}-dirty", save it (git -C "${wt}" diff --binary HEAD > "${WT}/_tmp/${E}-dirty/cleanup.patch", plus the untracked files list and copies) and confirm the file was written; if it cannot be written, do not remove the worktree and list it in leftovers. Then, when no patch was needed, or only after the patch was written: git -C "${REPO}" worktree remove --force "${wt}"; delete "${WT}/_tmp/${E}-"* (the dash is part of the pattern: it must not touch other deliverables such as ${E}0), except every folder whose name ends with -dirty; ${A.keepBranches ? 'keep the branch' : `git -C "${INTWT}" branch -d ${br} (only if merged)`}. List in leftovers what you could not remove.`,
      { label: `${E}:cleanup`, phase: 'Merge', schema: S_CLEAN, model: 'haiku', effort: 'low' })
    if (!cl || !cl.ok || (cl.leftovers || []).length) out.concerns.push(`incomplete cleanup: ${cl ? (cl.leftovers || []).join(', ') : 'null agent'}`)
    const pr = await safe(() => agent(runPrompt(`node "${pluginRootOf(A.trackerCli)}/scripts/capture.mjs" prune --task-prefix ${shq(`${E}-`)} --cwd ${shq(INTWT)}`),
      { agentType: 'productivity-tools:script-runner', label: `${E}:prune-evidence`, phase: 'Merge', schema: S_RUN, model: 'haiku', effort: 'low' }))
    if (!pr || pr.exit !== 0) out.concerns.push(`capture evidence not pruned (exit ${pr ? pr.exit : 'none'})`)
    log(`${E}: merged into ${TARGET} (${result.mergeCommit})`)
    return out
  }

  // Work committed on the target after the merge was never reviewed: review it on every re-run. Returns null when clear, or the broken result.
  const reviewFixesAfterMerge = async mergeSha => {
    const cmd = postMergeFixArgs(mergeSha, RM, DOCS_PATHS).map(a => (/[%:!]/.test(a) ? `'${a}'` : a)).join(' ')
    const pr = await agent(`Read-only. Run exactly: git -C "${INTWT}" ${cmd}
rangeOk = true only if that command exited 0. commits = one { sha, subject } per output line (tab-separated), in order, none filtered out; empty list when there is no output.`,
      { label: `${E}:merge-fix-probe`, phase: 'Merge', schema: S_FIXES, model: 'haiku', effort: 'low' })
    if (!pr || pr.rangeOk !== true) return markBroken(`the probe for commits after the merge ${mergeSha} did not confirm a valid range`, 'infra')
    const commits = postMergeFixes(pr.commits, E)
    if (!commits.length) return null
    const names = commits.map(c => c.sha + ' (' + c.subject + ')').join(', ')
    const rv = await agent(`${C()}

Review (read-only) the commits that sit on ${TARGET} after the merge ${mergeSha} of ${E}, never reviewed: ${names}. Read each one with git -C "${INTWT}" show <sha>, then the files they touch as they are at HEAD. Judge the NET STATE AT HEAD of those commits: a defect reverted or corrected by a later commit of this list does not block; report only what remains at HEAD. Changes of other deliverables in those files are not under review. Blocks (defeito): masking a test, relaxing an assertion, skipping a suite, editing the baseline, introducing a defect. Measure headSha, clean, commitsInRange (how many of the listed commits you actually read).`,
      { label: `${E}:resume-fix-review`, phase: 'Merge', schema: S_REVIEW, model: 'opus', effort: 'high' })
    if (!rv) return markBroken(`the review of the commits after the merge returned nothing: ${names}`, 'infra', `Run again with deliverables:["${E}"] to repeat the review. Commits: ${names}`)
    const hard = reviewTruth(rv, commits.length, `the ${commits.length} commits listed after ${mergeSha}`).filter(i => isHard(i, blqIds))
    if (hard.length) return markBroken(`the commits after the merge were rejected: ${fmt(hard)}; commits: ${names}`, 'conteudo', `Correct the problem on ${TARGET} with a later commit, or revert the commits (git -C "${INTWT}" revert <sha>), then run again with deliverables:["${E}"]. The review judges the net state at HEAD, so a defect reverted or corrected later no longer blocks. Commits: ${names}`)
    acceptRisks('resume-merge-fix', blocking(rv))
    return null
  }

  const pluginRoot = pluginRootOf(A.trackerCli)
  // A merge already on the target without a post-merge status: validate and document, do not redo the deliverable.
  if (resumeAction(card, STATUSES) === 'finish-merge' && MODE === 'run') {
    log(`${E}: merge ${card.mergeSha || '?'} already on the target without a record; validating and documenting`)
    if (!card.mergeSha) return closeOut(await markBroken('a merge of this deliverable is on the target but the discovery did not identify its commit, so it cannot be validated', 'conteudo', `Identify the merge commit (git -C "${INTWT}" log --first-parent --grep "^merge: ${E} "), then revert it (git revert -m 1) or fix the roadmap record, and run again with deliverables:["${E}"]`))
    // The run that was interrupted held the human acts and accepted risks in memory: recompute them from the card tags and the persisted files.
    const rl = await readPersistedLog(INTWT, 'Merge')
    out.acOpen = criteriaOpen(cardAc, rl && rl.found === true ? rl.ac || [] : [])
    if (!rl || rl.found !== true) out.concerns.push('resume: review log not read, so accepted risks and human inputs may be missing')
    else restoreFromLog(rl)
    return closeOut(await mergeLock(async () => {
      if (integBroken) return { ok: false, kind: 'infra', why: `integration worktree compromised: ${integBroken}` }
      const named = Object.values(BASE).flatMap(r => r.failedNames || [])
      if (named.length && !ACCEPT_RED) return markBroken(`the baseline was measured with this merge already on the target and has named failures that may come from it: ${named.join(', ')}`, 'conteudo', `Compare those failures with the commit before the merge (${card.mergeSha}^1). If they already existed, run again with acceptRedBaseline:true; otherwise fix them on ${TARGET}`)
      const badFix = await reviewFixesAfterMerge(card.mergeSha)
      if (badFix) return badFix
      // out.brM is null on resume, so the count floor uses a baseline that already holds the merge: measure what the merge did to the tests.
      const integWt = `${WT}/_tmp/${E}-integrity-wt`
      const integ = TEST_INTEGRITY ? await agent(`Measurement; changes no branch. First, ignoring errors: git -C "${REPO}" worktree remove --force "${integWt}". Then git -C "${REPO}" worktree add --detach "${integWt}" ${card.mergeSha}. Write this Node program to ${WT}/_tmp/${E}-integrity.cjs, run exactly: cd "${integWt}" && node "${WT}/_tmp/${E}-integrity.cjs" "${card.mergeSha}^1" (with HEAD at the merge it measures ${card.mergeSha}^1..${card.mergeSha}). Always, even if the program fails: delete the file and run git -C "${REPO}" worktree remove --force "${integWt}". Return the fields of the printed JSON. If the program fails, do not invent numbers: return removedAsserts=-1 and zero for the others:\n${TEST_INTEGRITY}\n`,
        { label: `${E}:resume-test-integrity`, phase: 'Merge', schema: S_INTEG, model: 'haiku', effort: 'low' }) : null
      if (!integ || integ.removedAsserts < 0) out.concerns.push(`resume: the test-count floor was not verified for the merge ${card.mergeSha} (test integrity ${TEST_INTEGRITY ? 'not measured' : 'disabled'})`)
      // Deleted test files are discounted only through the line test-extract signs for this exact merge (declared in removedTests and verified).
      let covered = [], declNote = ''
      if (integ && integ.removedAsserts >= 0 && (integ.deletedTests || []).length && !integrityAckMatches(A.acceptIntegrityAlerts, E, card.mergeSha)) {
        const nonce = `${RUN_TAG}:${E}:removed-merge`.replace(/[^A-Za-z0-9:._@-]/g, '_')
        const cmd = `node "${pluginRoot}/scripts/test-extract.mjs" removed ${Object.entries({ merge: card.mergeSha, nonce, spec: AP.spec, plan: AP.plan, cwd: INTWT }).map(([a, v]) => `--${a} ${shq(v)}`).join(' ')}`
        const v = pluginRoot ? await askRemoved(cmd, nonce, `${E}:resume-removed`, 'Merge') : { why: 'the plugin root cannot be derived from trackerCli' }, d = v.data
        const why = !v.ok ? v.why : d.merge === card.mergeSha && Array.isArray(d.deletedCovered) && d.deletedCovered.every(f => typeof f === 'string') ? '' : 'wrong line'
        if (!why) covered = d.deletedCovered
        declNote = why ? `; removed --merge not verified: ${why}` : `; removed --merge verified deletedCovered: ${covered.join(', ') || 'none'}${unvTxt(d)}`
      }
      const net = integrityNetOfDeclared(integ, covered)
      const off = covered.length ? integ.deletedTests.filter(f => covered.includes(f)) : []
      if (off.length) out.concerns.push(`resume: deleted test files declared in removedTests and verified at the merge ${card.mergeSha}: ${off.join(', ')}`)
      for (const a of integrityHeuristicAlerts(net)) out.concerns.push(`resume: test integrity of the merge ${card.mergeSha}: ${a}`)
      const hardAlerts = integrityHardAlerts(net)
      if (hardAlerts.length) {
        if (integrityAckMatches(A.acceptIntegrityAlerts, E, card.mergeSha)) out.concerns.push(`the operator accepted (acceptIntegrityAlerts) the test integrity alerts of the merge ${card.mergeSha}: ${hardAlerts.join('; ')}`)
        else {
          const ack = { ...(A.acceptIntegrityAlerts || {}), [E]: card.mergeSha }
          return markBroken(`the merge ${card.mergeSha} weakened the tests: ${hardAlerts.join('; ')}${declNote}`, 'conteudo', `These alerts come from the merge itself, so a later fix does not clear them on a re-run. Check each one, then either undo it: git -C "${INTWT}" revert -m 1 ${card.mergeSha}, delete the branch ${br} and the worktree ${wt}, and run again (the deliverable restarts from scratch); or, only if you decide to accept the merge as it is, add acceptIntegrityAlerts:${JSON.stringify(ack)} yourself to the args and run again with deliverables:["${E}"] (the resume args below leave it out on purpose, so they re-measure and stay broken)`)
        }
      }
      return postMerge(card.mergeSha, 0, markBroken, null)  // commits may exist after the merge
    }))
  }

  // A BLQ closed on the roadmap while the card still tags a criterion blocked on it: only a revision (or reopening it) fixes that.
  const closed = closedBlockers(cardAc, blqIds)
  if (closed.length) {
    out.doNow = `${closed.join(', ')} ${closed.length > 1 ? 'are' : 'is'} closed on the roadmap but the card still tags ${closed.map(b => `{verify: blocked ${b}}`).join(' and ')}: change the tag through a strategy revision, or reopen ${closed.join(', ')}, then run again`
    return fail('decisao', `the card ${E} tags a criterion as blocked by ${closed.join(', ')}, which is not registered as open on the roadmap`)
  }

  // ---------- Setup
  const recAt = (stages, tip) => recordCmd(RR, wt, AP.dir, E, stages, tip, { trailer: TRAILER, ...(MODE !== 'plan-only' && pre.baseline ? { prep: prepNow() } : {}) }, n => { if (!out.concerns.some(c => c.startsWith('run record: prep left out'))) out.concerns.push(`run record: prep left out of run.json, the approve command had ${n} characters, above CMD_CAP; the next run measures the baseline again`) })
  const setup = await setupLock(() => agent(`${C()}

SETUP of deliverable ${E} (mechanical; do not change tracked files).
1. If ${wt} is already a registered worktree, reuse it (reused=true). Otherwise, if the branch ${br} exists: git -C "${REPO}" worktree add "${wt}" ${br}; else: git -C "${REPO}" worktree add "${wt}" -b ${br} ${lastGood}.
2. Install${INSTALL ? `: ${INSTALL}` : ': nothing to install'}.
3. baseCommit = git -C "${wt}" merge-base ${br} ${TARGET}; head = git -C "${wt}" rev-parse HEAD; clean = git -C "${wt}" status --porcelain empty (do not clean anything here).
4. Measure the previous version's work on the branch, read-only: git -C "${wt}" log --format=%s ${TARGET}..HEAD; taskCommits = how many of those subjects match ^${E} T(\\d+): ; committedTasks = their distinct task numbers, ascending; nativeSpec / nativePlan = whether ${AP.spec} / ${AP.plan} exists in ${wt} on this branch.
5. record = the raw stdout of: node "${RR}" key "${wt}" ${AP.dir} (empty when it fails).
Return ok (true only if baseCommit and head are not empty), worktree, branch, baseCommit, head, reused, clean, taskCommits, committedTasks, nativeSpec, nativePlan, record.`,
    { label: `${E}:setup`, phase: 'Setup', schema: S_SETUP, model: 'haiku', effort: 'low' }))
  if (!setup || !setup.ok || !setup.baseCommit) return fail('infra', `setup failed: ${setup ? setup.error : 'null agent'}`)
  setupOk = true
  const K0 = runKey(setup.record)
  const skipRev = (stage, ok, k = K0, tip) => ok && skipReview(stage, k, tip) &&!!out.concerns.push(`${stage} review skipped: ${AP.run} matches`)
  if (setup.clean === false && !(await sanitize('setup'))) return fail('infra', `worktree ${wt} is still dirty after the automatic cleanup`)
  out.setup = { worktree: setup.worktree || wt, branch: setup.branch || br, baseCommit: setup.baseCommit, head: setup.head, reused: !!setup.reused }

  // Previous-version task commits, no native spec: the person decides.
  if (setup.taskCommits > 0 && setup.nativeSpec !== true) {
    const done = Array.isArray(setup.committedTasks) && setup.committedTasks.length ? ` (tasks ${setup.committedTasks.join(', ')})` : ''
    op('previous-version', E, `the branch ${br} already holds ${setup.taskCommits} task commit(s)${done} made by the previous version of the release and has no native spec at ${AP.spec}`,
      `Either finish ${E} on the previous version of the release, or discard the branch and the worktree (git -C "${REPO}" worktree remove --force "${wt}", then git -C "${REPO}" branch -D ${br}) and run again with deliverables:["${E}"] (the deliverable restarts from scratch with the native spec)`, { ...A, deliverables: [E] })
    return fail('conteudo', `the branch ${br} has ${setup.taskCommits} task commit(s) of the previous version and no native spec; the workflow writes no spec over committed work`)
  }

  // ---------- Spec (native author; the tool output is read by code)
  if (!pluginRoot) return fail('infra', `args.trackerCli (${A.trackerCli}) does not end with skills/roadmap-tracker/scripts/roadmap.mjs, so the plugin root and the path of spec-tool cannot be derived`)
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
1. Write the commit message with the Write tool (not with a shell command) to "${msgFile}": the subject line "${E}: ${kind}", an empty line, then the line ${TRAILER}
2. git -C "${wt}" add -- ${file}
3. git -C "${wt}" diff --cached --name-only -- ${file}   (empty output means nothing changed: do not commit, delete the message file and return ok true with an empty commit)
4. Only when step 3 printed the path: git -C "${wt}" commit -F "${msgFile}"
5. Delete "${msgFile}". After the steps return head = the output of git -C "${wt}" rev-parse HEAD, commit = the same hash when a commit was made (empty when none), pending = the output of git -C "${wt}" status --porcelain -- ${file} (empty when clean)${tail}. ok is false, with error, when a command failed.
${ONE_CMD} ${NO_ASK}`,
      { label: `${E}:${kind}-commit${k}`, phase, schema: S_COMMITTED, model, effort: model === 'haiku' ? 'low' : 'medium' })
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
- A ruling against a registered decision or a canonical gate keeps contradicts filled. Only an owner instruction citing a DEC recorded by the roadmap-tracker resolves it; that DEC may exist only on ${TARGET} (git -C "${wt}" show ${TARGET}:${RM}decisions.md). Then cite it in the prose as the basis and drop the ruling of that choice, even one with an id. No ruling records a decision as the owner's, and no needsPerson item asks to ratify it.
- ${R_WT}
- ${R_NOCOMMIT}`
  // Loads by capture.mjs: one signed line per command; a cut line (tailCut > 0) is read back by capture.mjs slice, same --cwd. Returns the load result or { loadWhy }.
  const CAP = `node "${pluginRoot}/scripts/capture.mjs"`
  const capOf = (n, task) => `\nCAPTURE: ${CAP} run --nonce ${RUN_TAG}:${E}:${n}:<k> --task ${task} --cwd ${shq(wt)} --brief -- <command>`
  const gitIn = (...a) => ['git', '-C', wt, ...a]
  let loadSeq = 0
  const loadVia = async (E, base, k, cmds) => {
    const m = k < 3 ? 'haiku' : 'sonnet', ph = base[0] === 's' ? 'Spec' : 'Plan', got = {}, nonceOf = () => `${RUN_TAG}:${E}:load${++loadSeq}`
    for (const [i, [name, ...argv]] of cmds.entries()) {
      const label = `${E}:${base}${k}${i ? '-' + name : ''}`, nonce = nonceOf()
      const r = await agent(runPrompt(`${CAP} run --nonce ${nonce} --task ${E}-load --cwd ${shq(wt)} -- ${argv.map(shq).join(' ')}`, `${NO_ASK}\n`), { agentType: 'productivity-tools:script-runner', label, phase: ph, schema: S_RUN, model: m, effort: effortFor(m) })
      const raw = String(r && r.stdout != null ? r.stdout : ''), v = checkCapture(raw, { nonce, cmdDigest: commandDigest({ argv }) })
      const o = v.ok ? JSON.parse(raw) : {}
      if (!v.ok || !Number.isInteger(o.tailCut)) return { loadWhy: `${label}: ${v.why || 'tailCut is not a number'}` }
      got[name] = { ...o, text: o.tail }
      if (o.tailCut > 0) {
        const s = await readSlices({ label, phase: ph, tool: 'capture', command: 'slice', tries: 5, nonceOf, sn: (p, j) => `${p}-slice${j}`, cmdOf: (n, j) => `${CAP} slice --nonce ${n} --cwd ${shq(wt)} --path ${shq(o.path)} --sha ${o.sha256.slice(0, 12)} --slice ${j}` })
        if (s.text === undefined || s.envs[0].total.sha256 !== o.sha256) return { loadWhy: `${label}: ${s.why || 'the slices do not match the sha256'}` }
        got[name].text = s.text
      }
    }
    const top = n => (got[n] && got[n].exit === 0 && !got[n].tailCut ? got[n].text.trim() : '')
    return { checkExit: got.check.exit, checkStdout: got.check.text, emitExit: got.emit.exit, emitStdout: got.emit.text, blob: top('blob'), head: top('head'), clean: got.porcelain.exit === 0 && got.porcelain.bytes === 0 }
  }
  const loadCmds = (tool, abs, ...x) => [['check', 'node', tool, 'check', abs, ...x, '--json'], ['emit', 'node', tool, 'emit', abs, ...x]]
  const gitCmds = [['head', ...gitIn('rev-parse', 'HEAD')], ['porcelain', ...gitIn('status', '--porcelain')]]
  const specLoadOnce = k => loadVia(E, 'spec-load', k, [...loadCmds(specTool, specAbs, '--roadmap', rmAbs), ['blob', ...gitIn('rev-parse', `HEAD:${AP.spec}`)], ...gitCmds])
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
  const reusedAsIs = setup.nativeSpec === true && (!noteE || execNote)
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
  const specLoop = specSkip ? { ok: true } : await reviewLoop('spec',
    (round, prev) => agent(`${C()}

Review (read-only) the spec ${wt}/${AP.spec} of deliverable ${E} against the ${cardRef}, ${wt}/${RM}requirements.md, ${wt}/${RM}decisions.md (the copy committed on the target branch wins) and the decisions cited in the PROJECT block (or the file it points to).
Blocks: an acceptance criterion of the card missing or altered (defeito); a REQ not met (defeito); an autonomous decision that contradicts a registered decision, or a canonical gate changed (decisao, critical); a ruling that records a decision as the owner's, or one against a registered decision or gate that lost its contradicts without a roadmap-tracker DEC cited in the owner instruction (decisao, critical); scope outside the card (defeito); a violation of the "do not" block (decisao, critical); invented human data (defeito); a human input marked blocking without need, or a blocking one handled as a placeholder (defeito); a design or autonomous decision that leaves an external effect the card requires to the workflow, the operator or a later stage instead of a task of the plan, except merging the target into the integration branch and pushing it, which are the owner's (a criterion that needs them is a human act) (defeito); a design or autonomous decision that has a task of the plan, or an external effect of the design, run after the merge, in the integration worktree or in the target (defeito); a design that is not viable in the current code (defeito; check the code).${prev ? `\nIssues from the previous round (${repeatRule()}):\n${prev}` : ''}
Measure: headSha, clean (status --porcelain empty), ${R_COUNT}.
${NO_ASK}`,
      { label: `${E}:spec-review${round}`, phase: 'Spec', schema: S_REVIEW, model: 'opus', effort: 'medium' }),
    async (iss, k, tier) => {
      const fx = await agent(`${C()}

Fix the spec ${AP.spec} according to the review below, in autonomous mode, and commit. Stop after the commit.
${fmt(iss)}
Return specPath, slug (without the ID), decisions (full list), humanInputs (full list).
The spec ends with a json data block in the spec/1 schema, which must stay valid: run node "${specTool}" check "${specAbs}" --roadmap "${rmAbs}" before the commit, one simple command per call. Rulings are read from that block, never from your answer.
${NO_ASK}`,
        { label: `${E}:spec-fix${k}`, phase: 'Spec', schema: S_SPEC, model: tier, effort: effortFor(tier) })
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
  const specHuman = needs.map(h => ({ blq: h.blq || undefined, what: String(h.what || ''), workaround: h.workaround || undefined, blocking: h.blocking === true }))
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
- Evidence: for EACH criterion of the card, a row with kind test, smoke or integration and the exact command that exits 0 only if that criterion holds (plus testRef), or kind human (a human act listed in the rules), or kind blocked (with blq, a registered blocker id). A criterion with a {verify: ...} tag MANDATORILY keeps the tag's command: you may add evidence, never replace it, and you create the test that the command references. The ac of each evidence row is ONLY the criterion id (e.g. AC1).
- Delivery: there is no other delivery stage, so an external effect the card or the spec requires is performed by an external task of the plan (an external evidence row may check that effect, never replaces the task).
- Per task declare external (true when the task changes or sends anything outside the branch, or reads production: production, deploy, push, e-mail or message, writing shared data, someone's checkout; a command that only reads a local file outside the branch, such as counting the lines of ../outbox.log, is not external; when in doubt, true). An external task also declares externalDedupe: how running it twice avoids a duplicate effect (idempotency key or an existence check before acting). Every external effect the card or the spec requires is a task of the plan with \`external: true\`, except merging the target into the integration branch and pushing it, which are the owner's (a criterion that needs them is a human act); "not a task of this plan" does not apply to it. Order an external task after every task whose code it ships.
- ${R_WT}
- For each evidence row with a command (kind test, smoke or integration) declare external the same way (the same rule: a command that only reads a local file outside the branch is not external; when in doubt, true). An external row also declares externalDedupe, because the command runs again after every gates fix and every late sync.
- Say whether a task needs a browser and what counts as acceptable evidence when a step cannot be exercised in this environment.
- Task commits start with "${E} T<n>:".
- ${R_NOCOMMIT}`
  const planLoadOnce = (k, useSpec = true) => loadVia(E, 'plan-load', k, [...loadCmds(planTool, planAbs, ...(useSpec ? ['--spec', specAbs] : ['--no-spec'])), ['blob', ...gitIn('rev-parse', `HEAD:${AP.plan}`)], ...gitCmds])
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
      { label: `${E}:plan-commit`, phase: 'Plan', schema: S_COMMITTED, model: 'haiku', effort: 'low' })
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
  const planLoop = planSkip ? { ok: true } : await reviewLoop('plan',
    (round, prev) => agent(`${C()}

Review (read-only) the plan ${wt}/${plan.planPath} against the spec ${wt}/${spec.specPath} and the ${cardRef}.
Blocks (defeito): an acceptance criterion with no task or no test; a task with no verification command; a command that does not exist or does not run in the MEASURED ENVIRONMENT (check scripts, paths and flags in the repository); wrong needsLock; wrong task order; a missing "**Roadmap:** ${RM}" line in the header; a task that edits the roadmap folder ${RM}; an evidence command that does not prove its criterion; a testable criterion labelled human or blocked; a {verify: ...} command of the card replaced instead of kept; a task tier or reviewTier that contradicts the blast radius (opus reviewTier is only for blast radius 2); a task with no boolean external declaration, or an external task with no externalDedupe (how running it twice avoids a duplicate effect); a task whose steps touch anything outside the branch but which declares external false; a task with noCommit true whose steps change or commit a file; an evidence row whose command touches anything outside the branch but which declares external false; an evidence row with a command and no boolean external, or an external one with no externalDedupe; an external effect that the card or the spec requires (a delivery, a send, a deploy) and that no task declared external performs, except merging the target into the integration branch and pushing it, which are the owner's (a criterion that needs them is a human act) (defeito, critical); a task of the plan, or an external effect, marked to run after the merge, in the integration worktree or in the target (defeito, critical); a canonical gate changed (decisao, critical).
THE TASKS THE CODE ACTS ON (read by the script from the plan-tool emit, whose integrity digest it checked; these external and noCommit flags and the files lists decide what is held and how many commits a task must leave, so compare each one with the plan file, and a flag or list that differs from the file is a defect): ${JSON.stringify({ tasks: plan.tasks })}${prev ? `\nIssues from the previous round (${repeatRule()}):\n${prev}` : ''}${RM_CLAUSE()}
Measure: headSha, clean, ${R_COUNT}, measuredPlanBlob = the output of git -C "${wt}" rev-parse "HEAD:${plan.planPath}", run by you; do not copy it from the plan load.
${NO_ASK}`,
      { label: `${E}:plan-review${round}`, phase: 'Plan', schema: S_PLANREVIEW, model: 'opus', effort: 'medium' }),
    async (iss, k, tier) => {
      const fx = await agent(`${C()}

Fix the plan ${plan.planPath} according to the review below and commit. Stop after the commit.
${fmt(iss)}${base ? '\n' + frozenRule.trim() : ''}
Every ac of the evidence list is ONLY the criterion id (e.g. AC1), nothing else; if the review reports an ac mismatch, use exactly the expected id.
Return planPath, planBlob (output of git rev-parse HEAD:<planPath>, measured after the commit), roadmapHeader, ac (full list, each command copied verbatim from the file with a table-escaped \\| written as |, with external and externalDedupe) and tasks (full list, with files copied from the plan, noCommit (same rule as the plan stage), tier, reviewTier, needsLock, external and externalDedupe).
The plan ends with a json data block in the plan/1 schema, which must stay valid: run node "${planTool}" check "${planAbs}" --spec "${specAbs}" before the commit, one simple command per call. Tasks and evidence rows are read from that block, never from your answer.
${NO_ASK}`,
        { label: `${E}:plan-fix${k}`, phase: 'Plan', model: tier, effort: effortFor(tier) })
      if (!fx) return null
      const again = await loadPlan()
      if (!again.ok) { planLoadErr = again; return null }
      const diffs = base ? frozenTaskDiffs(base, again.plan, committedTasks) : []
      if (diffs.length) { fixDiffs = diffs; return null }
      planLoad = again
      plan = planFrom(again, again.blob, false)
      return { status: 'DONE' }
    },
    r => [...reviewTruth(r, plan.reused ? 0 : spec.reused ? 1 : 2, `${TARGET}..HEAD (spec + plan)`), ...planBlobGaps(r), ...planGaps()],
    { tier: 'sonnet', reviewModel: 'opus' })
  if (fixDiffs) return stopFrozen(fixDiffs, 'the plan fix', '',
    hd(planLoad.head) && `Run: git -C "${wt}" checkout ${hd(planLoad.head)} -- ${AP.plan} and then: git -C "${wt}" commit -m "${E}: plan restore" -m "${TRAILER}" -- ${AP.plan}`,
    'Answer the plan review in notes')
  if (planLoadErr) return planLoadFail(planLoadErr)
  if (!planLoop.ok) return fail(planLoop.kind, planLoop.msg)
  // A note is consumed only when written into the spec or plan.
  if (noteE && !(spec.reused === true && plan.reused === true)) NOTES_READ.push(E)
  out.plan = plan.planPath
  planRef = plan.planPath
  out.acOpen = criteriaOpen(cardAc, plan.ac)
  log(`${E}: plan with ${plan.tasks.length} tasks`)
  const fp = planFingerprint(plan.tasks, plan.planBlob)
  BOUND[E] = fp
  if (hasPlanFile) AUTH.items = rebindCommitted(AUTH.items, E, fp, committedTasks, planFingerprint(0, blob0 || planBlobNow))
  const heldEvidence = () => evidenceHolds(normalizePlanAc(cardAc, plan.ac), E, AUTH.items, fp)
  const opEvidence = held => {
    for (const h of held) op('authorize-external', E, `the acceptance evidence of criterion ${h.ac} of ${E} runs a command with an external effect and is not authorized, so it was not run: ${h.commands.join(' ; ')}`,
      `Authorize it by running again with authorizeExternal including "${h.item}" (externalDedupe: ${h.dedupe.join(' ; ') || 'none declared'}); the command runs on the branch, again after each gates fix, after a late sync and on the retry of an invalid measure`,
      { ...A, authorizeExternal: [...boundItems(E), h.item], deliverables: [E] }, { item: h.item })
  }

  const logSource = () => AP.reviews
  const recordExtra = () => ({ rulings: out.rulings || [], pending: human.filter(h => h.blocking !== true).map(h => h.what), source: logSource() })
  const failedRecord = rec => `${rec ? rec.failures.join('; ') : 'null agent or integration worktree broken'}`
  if (MODE === 'plan-only') {
    const rec = await recordStatus(E, STATUSES.plan, [spec.specPath, plan.planPath], recordExtra())
    if (rec) out.recordCuts.push(...rec.cuts)
    if (!rec || !rec.ok) return fail('infra', `plan-only: the roadmap record failed (${failedRecord(rec)})`)
    const ranSP = !specSkip || !planSkip
    if (out.recordCuts.length || ranSP) await persistReviews(out.recordCuts.length ? 'record' : 'plan', ranSP && 'spec,plan')
    out.planOnly = true
    out.ok = true
    return out
  }
  const recRun = await recordStatus(E, STATUSES.executing, [spec.specPath, plan.planPath], { ...recordExtra(), inflight: { add: br, note: '' } })
  if (recRun) out.recordCuts.push(...recRun.cuts)

  if (!recRun || !recRun.ok) lost = out.rulings, out.concerns.push(`the "executing" roadmap record failed (${failedRecord(recRun)}); check the in-flight block for ${br} and run inflight-add if it is missing`)

  // ---------- Tasks (resumable)
  // Only this subject ends the wait: a re-run that commits and then fails is still waiting for the person.
  const effectDone = (n, na) => `${E} T${n}: external effect ${na ? 'not applicable' : 'completed'}`
  const launchSubject = n => `${E} T${n} launching`
  const startedSubject = n => `${E} T${n} started`  // written by the implementer right before the effect
  const confirmedNotRun = n => `${E} T${n} awaiting person: confirmed not run`
  const mayHaveRunMark = n => `${E} T${n} awaiting person (effect may have run)`
  const ranFailedMark = n => `${E} T${n} awaiting person (effect unknown): ran and failed`
  const externalNs = plan.tasks.filter(t => t.external !== false).map(t => t.n)
  const TN = `${E} T<n>`
  const marksTxt = externalNs.length ? ` Marks of the external tasks: for each n of [${externalNs.join(', ')}], take the newest commit in ${TARGET}..HEAD whose subject starts with "${TN} launching", "${TN} started", "${TN} awaiting person:", "${TN} awaiting person (effect may have run):", "${TN} awaiting person (effect unknown):", "${TN}: external effect completed" or "${TN}: external effect not applicable". launchOpen = the n whose newest such commit starts "${TN} launching", "${TN} started", "${TN} awaiting person (effect unknown):" or "${TN} awaiting person: external effect did not complete"; ranFailed = { n, sha: that commit's %H } for each n whose newest such commit starts "${ranFailedMark('<n>')}"; effectCompleted = the n whose newest such commit starts "${TN}: external effect completed"; effectMayHaveRun = the n whose newest such commit starts "${TN} awaiting person (effect may have run):" or "${TN} awaiting person: a fix round needs a person" (empty lists when none).` : ''
  const prog = await agent(`Run first: ${specSkip && planSkip ? prepRun() : recAt('spec,plan')} (ignore a failure). Then, read-only: In the worktree ${wt}: head = git rev-parse HEAD; clean = git status --porcelain empty; done = for each n in [${plan.tasks.map(t => t.n).join(', ')}], if git log --reverse --format=%H --grep "^${TN}:" ${TARGET}..HEAD finds commits: { n, firstParent: parent of the first of those commits, last: the last one }; awaitingPerson = every n of [${plan.tasks.map(t => t.n).join(', ')}] with a commit in ${TARGET}..HEAD whose subject starts "${TN} awaiting person:" and whose newest such commit is newer than every commit there with a subject starting "${TN}: external effect not applicable", "${TN}: external effect completed" or "${TN}: resumed after awaiting person"; any other "${TN}:" commit does not count (empty list when none).${marksTxt} ${ONE_CMD}`,
    { label: `${E}:progress`, phase: 'Implementation', schema: externalNs.length ? S_PROGRESS_EXT : S_PROGRESS, model: externalNs.length ? 'sonnet' : 'haiku', effort: externalNs.length ? 'medium' : 'low' })
  if (!prog) return fail('infra', 'progress read: null agent')
  if (!prog.clean && !(await sanitize('tasks'))) return fail('infra', `worktree ${wt} is still dirty after the automatic cleanup`)
  // A task stopped for a person has commits but not its effect: it is a gap, so it runs again under the normal authorization rules.
  // The newest mark decides. An open launch or a may-have-run mark is never a gap to run again.
  const rf = Object.fromEntries((prog.ranFailed || []).filter(r => /^[0-9a-f]{7,40}$/.test(r.sha)).map(r => [r.n, r.sha.slice(0, 12)]))
  const launchOpen = (prog.launchOpen || []).filter(n => !rf[n])
  const mayHaveRun = prog.effectMayHaveRun || []
  const awaitingPerson = (prog.awaitingPerson || []).concat(Object.keys(rf).map(Number)).filter(n => !launchOpen.includes(n) && !mayHaveRun.includes(n))
  const effectCompleted = prog.effectCompleted || []
  const doneMap = Object.fromEntries((prog.done || []).filter(d => !awaitingPerson.includes(d.n)).map(d => [d.n, d]))
  const lastDone = lastContiguousDone(plan.tasks, doneMap)  // a gap is where the run resumes; the last committed task is reviewed again
  if (Object.keys(doneMap).length || setup.reused || plan.reused) {  // any sign of an earlier run: its log holds what this run must not lose
    const rl = await readPersistedLog(wt, 'Implementation')
    if (!rl || rl.found !== true) out.concerns.push('resume: review log not read, so accepted risks and human inputs of the earlier run may be missing')
    else restoreFromLog(rl, [...awaitingPerson, ...launchOpen, ...effectCompleted.filter(n => rl.externalRun?.some(e => e.item === `${E}:T${n}` && /BLOCKED$/.test(e.status)))].map(n => `${E}:T${n}`))  // an old line must not state an effect that a person denied or that is now in doubt
  }
  out.externalRun.push(...missingFrom(out.externalRun, plan.tasks.filter(t => effectCompleted.includes(t.n)).map(t => ({ item: `${E}:T${t.n}`, title: t.title, status: 'confirmed by mark', reviewed: false })), x => x.item))
  annotateHuman()
  // In doubt whether an external effect happened: stop and ask, never repeat it. Only the person's commit reopens or closes the task.
  const doubtful = plan.tasks.filter(t => launchOpen.includes(t.n) || (mayHaveRun.includes(t.n) && !doneMap[t.n]))
  if (doubtful.length) {
    for (const t of doubtful) op('human-input', E, `external task ${t.n} ("${t.title}") of ${E} was launched and no conclusion was recorded: its external effect may or may not have happened, and nothing was run again`,
      `Check whether the effect happened (externalDedupe: ${t.externalDedupe || 'none declared'}). If it did, add an empty commit on ${br} with the subject "${effectDone(t.n)}"; the task then counts as done and goes to review. If you confirmed it did not, add an empty commit with the subject "${confirmedNotRun(t.n)}"; the task then runs again. If it ran and failed, add an empty commit with the subject "${ranFailedMark(t.n)}"; the workflow then asks for an authorization bound to it. Then run with this resumeWith. Without one of those commits the run stops here again.`,
      { ...A, authorizeExternal: boundItems(E), deliverables: [E] })
    // Nothing is written on the branch while the effect is in doubt (not even the review log): the open mark stays the newest commit for the person to judge.
    out.error = `external task ${doubtful[0].n} was launched with no recorded conclusion: its external effect may have happened`
    out.failKind = 'humano'; out.branch = br; out.worktree = wt
    return out
  }
  const nums = f => plan.tasks.filter(f).map(x => x.n)
  const tl = (label, ns) => ns.length ? `${label}: T${ns.join(', T')}` : ''
  const opTasks = (held, committed, alsoHeld, from = 0) => {
    const hs = held.map(h => h.x.n)
    for (const h of held) op('authorize-external', E, `task ${h.x.n} ("${h.x.title}") of ${E} is external and not authorized: it was not run`,
      `Authorize it by running again with authorizeExternal including "${h.item}" (externalDedupe: ${h.x.externalDedupe || 'none declared'}); ${tl(`tasks already committed on ${br}`, committed) || `no task of ${E} is ${awaitingPerson.length ? 'complete' : 'committed'} yet on ${br}${tl('; marked by a stopped run, to rerun', awaitingPerson)}`}${tl('; to run before it on resume', nums(x => x.n >= from && x.n < h.x.n && ![...committed, ...hs].includes(x.n)))}${tl('; each also awaits its own authorization', nums(x => alsoHeld.includes(x.n) || x.n < h.x.n && hs.includes(x.n)))}`,
      { ...A, authorizeExternal: [...boundItems(E), h.item], deliverables: [E] }, { item: h.item })
  }
  const holdOf = xs => xs.map(x => ({ x, item: externalHold(x, E, AUTH.items, fp, rf[x.n]) })).filter(h => h.item)
  // A replan can declare external a task already committed: it will not run, but its commits must not go on without the person seeing them.
  const lateExternal = holdOf(plan.tasks.filter(x => doneMap[x.n]))
  if (lateExternal.length) {
    for (const h of lateExternal) op('authorize-external', E, `task ${h.x.n} ("${h.x.title}") of ${E} is already committed on ${br}, but the current plan declares it external and it is not authorized`,
      `Check its commits on ${br}. It is already committed and will not run again: authorizing "${h.item}" accepts that work as it is and lets the deliverable go on. If the effect must not stand or never happened, revert those commits first (externalDedupe: ${h.x.externalDedupe || 'none declared'})`,
      { ...A, authorizeExternal: [...boundItems(E), h.item], deliverables: [E] }, { item: h.item })
    opTasks(holdOf(plan.tasks.filter(x => !doneMap[x.n])), nums(x => doneMap[x.n]), lateExternal.map(h => h.x.n))
    opEvidence(heldEvidence())
    out.held = lateExternal[0].item
    return fail('externo', `committed task ${lateExternal[0].x.n} is now declared external and awaits authorization (${lateExternal[0].item})`)
  }
  // An authorized external task that stopped for a person: nothing merges, and only a person can say the effect did not happen.
  // fromFix: the implementer reported the task done, so its effect may have run.
  const stopForPerson = async (t, res, fromFix = false) => {
    human.push(...missingFrom(human, res.humanInputs, humanKey))
    const needed = (res.humanInputs || []).map(h => `${h.blq ? h.blq + ': ' : ''}${h.what}`).join('; ') || res.summary
    const subject = fromFix ? `${mayHaveRunMark(t.n)}: a fix round needs a person` : `${E} T${t.n} awaiting person (effect unknown): the implementer needs a person`
    // Without this mark a resume finds the task's commits and takes it for done.
    const mark = await safe(() => agent(`Only in the worktree ${wt} (branch ${br}): git -C "${wt}" reset -q; git -C "${wt}" commit --allow-empty -m "${subject}". Change nothing else. Return ok = true only if that commit is now HEAD.`,
      { label: `${E}:t${t.n}:awaiting-person`, phase: 'Implementation', schema: S_MARK, model: 'haiku', effort: 'low' }))
    const markWarn = mark && mark.ok ? '' : ` WARNING: the mark commit could not be written, ${fromFix ? 'so a resume would count this task as done' : 'so a resume will stop and ask, because the launch stays open'}: before running again, add an empty commit on ${br} with the subject "${subject}"`
    const state = fromFix ? 'a fix round needs a person first; the implementer reported the external effect done or not applicable' :'its implementer stopped for a person and it is not known whether the external effect started'
    const check = `Check whether the effect already happened before repeating it (externalDedupe: ${t.externalDedupe || 'none declared'}). `
    op('human-input', E, `external task ${t.n} ("${t.title}") of ${E} is authorized, but ${state}: ${needed}`,
      `${check}Provide the data and run again passing it in notes; for a decision, ${OWNER_DEC} On resume, ${fromFix ? `the implementer is not launched again: the task's commits stay on ${br}, its reviews run again and any fix runs without authorization for the effect (if the fix needs the effect run again, run it yourself after its duplicate check, or add "${confirmedNotRun(t.n)}" only if you undid the first effect)` : `any commits it made stay on ${br}, and the resume stops and asks until you add an empty commit: "${confirmedNotRun(t.n)}" if the effect did not start (the task then runs again), "${effectDone(t.n)}" if it concluded, or "${ranFailedMark(t.n)}" if it ran and failed`}; the authorization of this task stays valid only if the spec and plan files come out unchanged; an answer that changes them is a replan and the authorization is asked again (pass the bare \`${E}:T${t.n}\` in your own message to re-authorize together with the answer). Never put a secret in notes: set an environment variable and name it.${markWarn}`,
      { ...A, authorizeExternal: boundItems(E), deliverables: [E], notes: { ...(A.notes || {}), [E]: '<owner answer>' } })
    return fail('humano', fromFix ? `authorized external task ${t.n}: a fix round needs a person; the implementer reported the external effect done or not applicable: ${needed}` : `authorized external task ${t.n} needs a person; whether its external effect started is unknown: ${needed}`)
  }
  // Written as soon as the implementer reports completion: a later review failure must not make a resume launch the effect again.
  // A local task has no effect to close: its wait ends with a neutral mark, never a completion.
  const closeSubject = (t, wasAwaiting, na) => (t.external === false ? `${E} T${t.n}: resumed after awaiting person` : `${effectDone(t.n, na)}${wasAwaiting ? ', clears the awaiting-person mark' : ''}`)
  const closeEffect = async (t, wasAwaiting, na) => {
    const r = await safe(() => agent(`Only in the worktree ${wt} (branch ${br}): git -C "${wt}" reset -q; git -C "${wt}" commit --allow-empty -m "${closeSubject(t, wasAwaiting, na)}". Change nothing else. Return ok = true only if that commit is now HEAD.`,
      { label: `${E}:t${t.n}:${wasAwaiting ? 'clear-awaiting' : 'effect-completed'}`, phase: 'Implementation', schema: S_MARK, model: 'haiku', effort: 'low' }))
    const ok = !!(r && r.ok)
    if (!ok) out.concerns.push(wasAwaiting
      ? `T${t.n}: the awaiting-person mark was not cleared, so a later resume would launch this task again: before running again, add an empty commit on ${br} with the subject "${closeSubject(t, false, na)}"`
      : `T${t.n}: the launch was not closed, so a later resume will stop and ask about this task: before running again, add an empty commit on ${br} with the subject "${effectDone(t.n, na)}"`)
    return ok
  }
  const recordRun = (t, status) => {
    const item = `${E}:T${t.n}`
    out.externalRun = out.externalRun.filter(e => e.item !== item)
    out.externalRun.push({ item, title: t.title, status: rf[t.n] ? `ran, failed, rerun authorized (${rf[t.n]}): ${status}` : status, reviewed: false })
  }
  let head = prog.head
  const taskLog = []
  out.tasks = taskLog  // a stop inside the loop still reports the tasks already done
  for (const t of plan.tasks) {
    const resumed = doneMap[t.n]
    // A later task stopped for a person ran after this one passed its reviews, and its commits are not this task's scope.
    if (resumed && (t.n < lastDone || awaitingPerson.some(n => n > t.n))) { taskLog.push({ n: t.n, title: t.title, status: 'RESUMED (already reviewed)' }); const seen = out.externalRun.find(e => e.item === `${E}:T${t.n}`); if (seen) seen.reviewed = true; continue }
    const earlier = awaitingPerson.includes(t.n) ? (prog.done || []).find(d => d.n === t.n) : null
    let start = resumed ? resumed.firstParent : earlier ? earlier.firstParent : head  // a re-run may add nothing to the commits of the run that stopped
    const runRecNote = ` A commit "${E}: run record (...)" is bookkeeping, not extra scope.`
    const bookkeepingNote = ` The range may hold this task's commits from a run that stopped for a person: commits with the subject "${E} T${t.n} awaiting person:", "${mayHaveRunMark(t.n)}:", "${E} T${t.n} awaiting person (effect unknown):", "${launchSubject(t.n)}", "${startedSubject(t.n)}", "${effectDone(t.n)}", "${effectDone(t.n, true)}", "${E} T${t.n}: resumed after awaiting person" or "${E}: review log" are bookkeeping and not extra scope. The spec ${spec.specPath} and the plan ${plan.planPath}, committed by this resume, may be in the range too and are not extra scope.${runRecNote}`
    let rangeNote = earlier || (resumed && t.external !== false) ? bookkeepingNote : resumed ? runRecNote : ''
    let completionInRange = 0  // the completion mark of this run sits inside the range and is not the implementer's commit
    let startedInRange = 0  // so does the started mark the implementer writes first
    let locks = asList(t.needsLock).filter(n => TASK_LOCKS.includes(n))
    // A task committed by an earlier run is never launched again, so its fixes do not get the effect either.
    const authorizedExt = t.external !== false && externalHold(t, E, AUTH.items, fp, rf[t.n]) === null
    if (!resumed) {
      const held = plan.tasks.filter(x => !doneMap[x.n] && x.n >= t.n).map(x => ({ x, item: externalHold(x, E, AUTH.items, fp, rf[x.n]) })).filter(h => h.item)
      if (held.length && held[0].x.n === t.n) {
        opTasks(held, nums(x => doneMap[x.n] || x.n < t.n && !(noFiles(x) && x.external === false)), [], t.n)
        opEvidence(heldEvidence())  // one question lists every external item of the plan
        out.held = held[0].item
        taskLog.push({ n: t.n, title: t.title, status: 'AWAITING AUTHORIZATION' })
        return fail('externo', `external task ${t.n} awaits authorization (${held[0].item})`)
      }
    }
    const runImpl = label => withLocks(locks, () => implAgent(buildImplPrompt(ctxFor({ locks, authorizedExternal: authorizedExt, capture: { path: `${pluginRoot}/scripts/capture.mjs`, noncePrefix: `${RUN_TAG}:${E}:T${t.n}:`, task: `${E}-T${t.n}` } }), t), { label, phase: 'Implementation', model: implModel(t), effort: implEffort(t) }))
    let impl = { status: 'DONE', summary: 'resumed: task already committed by a previous run; no checks reported, run the task verifications yourself', checks: [] }
    if (!resumed) {
      if (authorizedExt) {
        // Without a run token the reads above may be the cached answers of a dead run, blind to its launch mark.
        if (!RUN_TOKEN) return fail('infra', `task ${t.n}: no runToken, so every read of this invocation may be a cached result of an earlier one (the run token is in the discovery read) that cannot see an open launch mark; the external task was not started. Run preflight again and pass its runToken`)
        // Durable proof that the effect may have started, written before it can start: without it the implementer does not run.
        const m = await safe(() => agent(`Only in the worktree ${wt} (branch ${br}): git -C "${wt}" reset -q; git -C "${wt}" commit --allow-empty -m "${launchSubject(t.n)}". Change nothing else. Return ok = true only if that commit is now HEAD, and head = git -C "${wt}" rev-parse HEAD.`,
          { label: `${E}:t${t.n}:launching`, phase: 'Implementation', schema: S_LAUNCH, model: 'haiku', effort: 'low' }))
        if (!m || !m.ok || !m.head) return fail('infra', `task ${t.n}: the launch mark could not be written, so the external task was not started`)
        SPENT.push(RegExp(`^${E}:T${t.n}(@\\w+)?#`))
        if (!earlier) { start = m.head; startedInRange = 1 }  // the marks are not this task's commits
        rangeNote = bookkeepingNote
      }
      impl = await runImpl(`${E}:t${t.n}:impl`)
      if (impl && impl.status === 'BLOCKED' && impl.needsLock && TASK_LOCKS.includes(impl.needsLock) && !locks.includes(impl.needsLock)) {
        locks = [...locks, impl.needsLock]
        impl = await runImpl(`${E}:t${t.n}:impl-lock`)
      }
      if (!impl) return fail('infra', `task ${t.n}: null implementer`)
      human.push(...missingFrom(human, impl.humanInputs, humanKey))
      if (impl.concerns) out.concerns.push(`T${t.n}: ${impl.concerns}`)
      if (authorizedExt && impl.status === 'BLOCKED') recordRun(t, 'BLOCKED')
      if (impl.status === 'BLOCKED') return fail('conteudo', `${[...out.concerns.filter(c => /: name:/.test(c)), ''].join('; ')}task ${t.n} BLOCKED: ${impl.summary}${authorizedExt ? `; its launch mark stays open: before running again add \`${confirmedNotRun(t.n)}\` if the effect did not start` : ''}`)
      if (authorizedExt && impl.status === 'NEEDS_HUMAN') return stopForPerson(t, impl)
      if (impl.status === 'DONE' || impl.status === 'DONE_WITH_CONCERNS') {
        const na = impl.effect === 'not-applicable'
        if (authorizedExt && !na) recordRun(t, impl.status)  // the implementer reports the effect done: true even if a review rejects the task later
        if (authorizedExt || awaitingPerson.includes(t.n)) {
          const closed = await closeEffect(t, awaitingPerson.includes(t.n), na)
          if (closed && !earlier && authorizedExt) completionInRange = 1
        }
      }
    }
    let gap = testFirstGap(t, impl, resumed, { noncePrefix: `${RUN_TAG}:${E}:T${t.n}:` })
    // DEC-056: a pair the copy lost is read from the capture files; a copy that does not check out repeats once.
    for (let a = 1; gap && a <= 2; a++) {
      const nonce = `${RUN_TAG}:${E}:pairs-T${t.n}-${a}`, task = `${E}-T${t.n}`
      const r = await safe(() => agent(runPrompt(`${CAP} pairs --nonce ${nonce} --task ${task} --prefix ${shq(`${RUN_TAG}:${E}:T${t.n}:`)} --cwd ${shq(wt)}`, `${NO_ASK}
`),
        { agentType: 'productivity-tools:script-runner', label: `${E}:t${t.n}:pairs${a > 1 ? '-retry2' : ''}`, phase: 'Implementation', schema: S_RUN, model: 'haiku', effort: 'low' }))
      const raw = String(r && r.stdout != null ? r.stdout : ''), o = checkCapture(raw, { nonce }).ok ? JSON.parse(raw) : {}
      if (o.command === 'pairs' && o.task === task) { if (o.pair === true) gap = ''; break }
    }
    if (gap) return fail('conteudo', `${gap}. A rerun takes the task as done and skips this check: ${authorizedExt || awaitingPerson.includes(t.n) ? `ask the owner, as its effect or wait marks count as done` : `first drop its commits, keeping the review log: git -C "${wt}" rebase --onto ${start} <last task commit> ${br}`}`)
    if (!t.external && /^medição/.test(t.testFirst?.exempt) && impl.checks?.some(c => captureLine(c.output)?.lines === 0)) return fail('conteudo', `task ${t.n}: measurement with zero lines`)
    const cur = { summary: impl.summary, checks: impl.checks || [] }  // refreshed by each fix so the reviewer sees real output
    let lastR = null
    const tr = CFG.taskReview || {}, TR = { restricted: tr.restricted === true }
    for (const kind of ['spec', 'quality']) {
      let cx
      const loop = await reviewLoop(`T${t.n}:${kind}`,
        (round, prev, rvModel, was) => revAgent(buildTaskReviewPrompt(cx = ctxFor({ locks, start, round, prev, rangeNote, taskReview: TR, pluginRoot, was, diffPath: `${WT}/_tmp/${E}-t${t.n}-${kind}${round}.diff` }), t, kind, cur),
          { label: `${E}:t${t.n}:${kind}${round}`, phase: 'Implementation', model: rvModel || reviewModelFor(t), effort: effortFor(rvModel || reviewModelFor(t)) }),
        (iss, k, tier) => withLocks(locks, async () => {
          const fx = await implAgent(`${C()}

In Task ${t.n} of the plan ${plan.planPath}, fix the ${kind} problems below, run the task's checks and commit "${E} T${t.n}: fix ...". ${authorizedExt && !resumed ? `The external effect of this task already ran (the implementer reported it done): do not run it again, not even through its duplicate check; checks only read. If this fix needs the effect run again, return NEEDS_HUMAN and say why.` : externalNote(false, t)} STOP after this fix. ${lockNote(locks)} ${noSpecEdit()}${capOf(`t${t.n}-${kind}${k}`, `${E}-T${t.n}`)}
${fmt(iss)}`, { label: `${E}:t${t.n}:${kind}-fix${k}`, phase: 'Implementation', model: tier, effort: effortFor(tier) })
          if (fx) { if (fx.checks) cur.checks = fx.checks; if (fx.summary) cur.summary = fx.summary }
          return fx
        }),
        r => reviewTruth({ ...r, issues: taskIssues(r, cx) }, impl.status === 'NEEDS_HUMAN' ? 0 : (noFiles(t) ? 0 : 1) + completionInRange + startedInRange, `${start}..HEAD`, impl.status === 'NEEDS_HUMAN' ? 0 : completionInRange + startedInRange),
        { tier: implModel(t), reviewModel: reviewModelFor(t), haltOn: fx => authorizedExt && !resumed && fx.status === 'NEEDS_HUMAN', byId: true })
      if (loop.halted) return stopForPerson(t, loop.halted, true)
      if (!loop.ok) return fail(loop.kind, `task ${t.n}: ${loop.msg}`)
      lastR = loop.r
    }
    head = lastR.headSha
    taskLog.push({ n: t.n, title: t.title, status: impl.status, commits: lastR.commitsInRange })
    const ranEntry = out.externalRun.find(e => e.item === `${E}:T${t.n}`)
    if (ranEntry) ranEntry.reviewed = true
  }
  out.tasks = taskLog
  annotateHuman()
  // Held before the final review: nothing past here is spent without authorization.
  const evHeld = heldEvidence()
  if (evHeld.length) {
    opEvidence(evHeld)
    out.held = evHeld[0].item
    return fail('externo', `external evidence of criterion ${evHeld[0].ac} awaits authorization (${evHeld[0].item})`)
  }

  // ---------- Sync + final review
  const planLocks = [...new Set(plan.tasks.flatMap(t => asList(t.needsLock)))].filter(n => TASK_LOCKS.includes(n))
  const syncBranch = (label, ref, from) => agent(`${Cs()}

Bring the target state into the branch: headBefore = git -C "${wt}" rev-parse HEAD; git -C "${wt}" merge --no-ff ${ref} -m "${E}: sync with ${TARGET}". Conflicts: keep both parts.${conflictTxt} Do not use any shared resource. Nothing to merge: ok=true without a commit.
Return ok (false if a conflict stayed unresolved; then git merge --abort), head, conflictsResolved, details, targetTip = git -C "${wt}" rev-parse ${ref}, deltaFiles = git -C "${wt}" diff --name-only ${from}..${ref} (empty when nothing came in), record = the raw stdout of node "${RR}" key "${wt}" ${AP.dir} run after the merge (empty when it fails).`,
    { label, phase: 'Final review', schema: S_SYNC, model: 'sonnet', effort: 'medium' })
  // Sync with the last validated tip.
  let syncAt = lastGood
  let myBase = snapshotBase()  // baseline of syncAt (captured with it, no await between)
  const sync = await syncBranch(`${E}:sync`, syncAt, syncAt)
  if (!sync || !sync.ok) return fail(sync ? 'conteudo' : 'infra', `sync with ${TARGET} failed: ${sync ? sync.details : 'null agent'}`)
  if (sync.conflictsResolved !== 0) {  // a resolution is reviewed in full, as on the late sync
    const rc = await reviewConflicts(sync.head, wt, `${E}:sync-review`)
    if (!rc.ok) return fail(rc.kind, rc.why)
  }

  const skipFin = skipRev('final', true, runKey(sync.record), sync.targetTip), TI = TEST_INTEGRITY && !skipFin, IP = `"${WT}/_tmp/${E}-integrity.cjs"`
  const integ = TI ? await agent(`Program: ${IP}\nCommand: cd "${wt}" && node ${IP} "${TARGET}"\n${TEST_INTEGRITY}\n`,
    { agentType: 'productivity-tools:test-integrity', label: `${E}:test-integrity`, phase: 'Final review', schema: S_INTEG, model: 'haiku', effort: 'low' }) : null
  if (TI && (!integ || integ.removedAsserts < 0)) out.concerns.push('test integrity not measured')
  const alerts = integrityAlerts(integ)

  const FR = CFG.finalReview || {}, FRA = { agentType: 'productivity-tools:final-reviewer', phase: 'Final review', model: 'opus', effort: 'high' }
  const finalLoop = skipFin ? { ok: true } : await reviewLoop('final',
    async (round, prev) => {
      const rs = await parallel((card.critical ? ['correctness', 'security'] : ['all']).map((lens, li) => () => agent(`${C()}

Mode: review, lens: ${lens}. Diff: node "${pluginRoot}/scripts/review-package.mjs" "${wt}" ${sync.targetTip} HEAD "${WT}/_tmp/${E}-final-${lens}.diff"
Spec ${spec.specPath}, plan ${plan.planPath}, ${cardRef}.${alerts.length ? `\nAlerts: ${alerts.join('; ')}.` : ''}${RM_CLAUSE()}${prev ? `\nPrevious issues (${repeatRule()}):\n${prev}` : ''}`,
        { label: `${E}:final-${li + 1}-r${round}`, schema: S_REVIEW, ...FRA })))
      if (rs.some(x => !x)) return null
      const r = { ...rs[0], issues: rs.flatMap(x => x.issues), clean: rs.every(x => x.clean) }, bl = blocking(r)
      if (FR.adversarial === true && bl.length) {
        const s = splitRefuted(bl, await agent(`${C()}

Mode: verify.
${fmt(bl)}`, { label: `${E}:final-verify-r${round}`, schema: S_VERIFY, ...FRA }))
        r.issues = [...r.issues.filter(i => !bl.includes(i)), ...s.keep]
        out.reviews.push({ stage: 'final-verify', round, refuted: s.refuted })
      }
      return r
    },
    (iss, k, tier) => withLocks(planLocks, () => implAgent(`${C()}

Fix the final review problems below and commit "${E} final-fix: ...". ${lockNote(planLocks)} ${noSpecEdit()}${capOf(`final${k}`, `${E}-final`)}
${fmt(iss)}`, { label: `${E}:final-fix${k}`, phase: 'Final review', model: tier, effort: effortFor(tier) })),
    r => reviewTruth(r, 1, `${TARGET}..HEAD`),
    { tier: 'sonnet', reviewModel: 'opus', once: FR.singleWave === true, decide: !/DEC-\d/.test(noteE) })
  if (!finalLoop.ok) return fail(finalLoop.kind, finalLoop.msg)

  // ---------- Gates on the branch (+ reviewed fix); every criterion is proved by a command that ran.
  // The value compared with the plan file is the value dispatched.
  const acExec = () => normalizePlanAc(cardAc, plan.ac).filter(p => VERIFY_EXEC.includes(p.kind) && p.command).map(p => ({ ...p, command: commandKey(p.command) }))
  const externalEvidenceNote = () => {
    const rows = acExec().filter(p => p.external !== false)
    return rows.length ? `\nThe person AUTHORIZED the external effect of these evidence commands: ${rows.map(p => p.command).join(' ; ')}. Run one again only if that command is what failed, and only after its duplicate check: ${rows.map(p => `${p.ac}: ${p.externalDedupe || 'none declared'}`).join('; ')}.` : ''
  }
  let evRound = 0
  const runEvidence = async exp => {
    const rows = acExec()
    if (!rows.length && !BEFORE_EVIDENCE.length) return { ok: true, summary: '' }
    const validEv = x => validEvidence(x, exp, BEFORE_EVIDENCE.length > 0)
    const once = label => withLocks(TASK_LOCKS, () => agent(`${Cs()}

${lockNote(TASK_LOCKS)} Fix nothing. In the worktree ${wt}:
1. BEFORE any command: clean (git status --porcelain empty) and headSha (the full output of git rev-parse HEAD, 40 hex).
2. ${BEFORE_EVIDENCE.length ? `Bring the state up, in order: ${BEFORE_EVIDENCE.map(c => `"${c}"`).join('; ')}. beforeOk=true only if every command exited 0.` : 'No state to prepare (beforeOk=true).'}
3. Run each command below in the resulting state and return results [{ac, command, exit, log (excerpt)}], in order, copying ac and command verbatim from its line ("<ac>: <command>"). Run each line as written; never read prose into it. A line joined by && is one line: run it whole, in one call (exception to one simple command per call). A line that is not one shell command (two joined by a word such as "and" or "e"): do not run it; return exit 2 and why in log. Lines:
${rows.map(p => `${p.ac}: ${p.command}`).join('\n') || '(none)'}${rows.some(p => p.external !== false) ? `\nThe person AUTHORIZED the external effect of these criteria; for each one, first apply its duplicate check: ${rows.filter(p => p.external !== false).map(p => `${p.ac}: ${p.externalDedupe || 'none declared'}`).join('; ')}` : ''}`,
      { label, phase: 'Gates', schema: S_EVID, model: 'sonnet', effort: 'medium' }))
    let ev = await once(`${E}:evidence${++evRound}`)
    if (!validEv(ev)) ev = await once(`${E}:evidence${evRound}-retry`)
    if (!validEv(ev)) return { ok: false, infra: true, summary: 'evidence measurement null, with a dirty tree, at the wrong commit or with the state preparation failing' }
    for (const [i, p] of rows.entries()) {
      const x = p.external !== false && matchEvidence(ev.results, p, i)
      if (!x || x.exit !== 0) continue  // only an effect that happened; a failed re-run does not erase an earlier success
      out.externalRun = out.externalRun.filter(e => !(e.item === `${E}:${p.ac}` && e.command === p.command))
      out.externalRun.push({ item: `${E}:${p.ac}`, command: p.command, exit: x.exit })
    }
    annotateHuman()
    const problems = rows.flatMap((p, i) => {
      const x = matchEvidence(ev.results, p, i)
      if (!x) return [`criterion ${p.ac}: command not run`]
      return x.exit === 0 ? [] : [`criterion ${p.ac}: "${p.command}" exited ${x.exit}: ${String(x.log || '').slice(0, 600)}`]
    })
    return { ok: !problems.length, summary: problems.join('\n') }
  }

  const removedFloor = async (g, tag, k) => {
    const one = GATES.filter(d => d.kind === 'tests' && !d.invariant && !d.ignoreFailuresWhenChanged).length === 1
    const n = {}, notes = []
    for (const name of g.failures) {
      const r = gateResult(g.m, name), can = declared().some(e => e.gate === undefined || e.gate === name)
      const nonce = `${RUN_TAG}:${E}:removed:${tag}${name}:${k + 1}`.replace(/[^A-Za-z0-9:._@-]/g, '_')
      const cmd = `node "${pluginRoot}/scripts/test-extract.mjs" removed ${Object.entries({ nonce, spec: specAbs, plan: planAbs, base: syncAt, cwd: wt, output: r.outPath, sha: r.outSha, gate: name }).map(([a, v]) => `--${a} ${shq(v)}`).join(' ')}${one ? ' --single-tests-gate' : ''}`
      const v = can ? await askRemoved(cmd, nonce, `${E}:${tag}removed-${name}`, 'Gates') : { why: 'none' }, d = v.data
      const why = !v.ok ? v.why : d.outputSha === r.outSha && d.gate === name && d.base === syncAt && Number.isInteger(d.verified) ? '' : 'wrong line'
      n[name] = why ? 0 : d.verified
      notes.push(`${name}: baseline ${myBase[name].total}, branch ${r.total}, verified ${n[name]}${why ? ` (${why})` : unvTxt(d)}`)
    }
    const msg = `only the total fell: ${notes.join(' | ')}`
    return allPass(GATES, g.m, myBase, g.m.changedFiles, n).ok ? { ok: true, n, msg } : { ok: false, msg: `${msg}. Declare them in removedTests and resume, or restore them` }
  }
  const branchGates = async (tag, firstExp) => {
    let exp = firstExp
    for (let k = 0; ; k++) {
      let g = await gates(wt, `${E}:${tag}gates${k + 1}`, 'Gates', myBase, exp)
      out.gates = g.summary
      out.removedN = {}
      if (g.nullAgent) return { ok: false, kind: 'infra', msg: `gates: ${g.summary}` }
      if (!g.ok && g.failures.every(n => totalOnlyGates(GATES, g.m, myBase, g.m.changedFiles).includes(n))) {
        const rf = await removedFloor(g, tag, k)
        if (!rf.ok) return { ok: false, kind: 'conteudo', msg: rf.msg }
        out.removedN = rf.n
        out.concerns.push(`${tag}removed tests: ${rf.msg}`)
        g = { ...g, ok: true }
      } else if (g.ok && declared().length) out.concerns.push(`${tag}removedTests declared, not needed`)
      let failText = `gates not green (${g.failures.join(', ')}): ${g.summary}`
      if (g.ok) {
        out.brM = g.m
        const ev = await runEvidence(g.m.headSha)
        if (ev.ok) return { ok: true, head: g.m.headSha }
        if (ev.infra) return { ok: false, kind: 'infra', msg: ev.summary }
        failText = `gates green, but the evidence failed:\n${ev.summary}`
      }
      if (k >= MAXFIX) return { ok: false, kind: 'conteudo', msg: `branch gates did not pass: ${failText}` }
      const preFix = g.m.headSha
      const fx = await withLocks(planLocks, () => implAgent(`${C()}

${lockNote(planLocks)} ${noSpecEdit()} The gates failed against the baseline:
${failText}
Failing output: ${String(g.m.log || '').slice(0, 3000)}
Root cause, a fix with a test when it is a defect, run the failed gate again and commit "${E} gates-fix: ...". A failure outside the baseline cannot be masked; if it comes from the environment, explain in concerns.${externalEvidenceNote()}${capOf(`${tag}gates${k + 1}`, `${E}-gates`)}`,
        { label: `${E}:${tag}gates-fix${k + 1}`, phase: 'Gates', model: 'sonnet', effort: 'medium' }))
      if (!fx) return { ok: false, kind: 'infra', msg: 'gates fix: null agent' }
      if (fx.status === 'BLOCKED') return { ok: false, kind: 'conteudo', msg: `gates fix BLOCKED: ${fx.summary}` }
      if (fx.concerns) out.concerns.push(`${tag}gates-fix${k + 1}: ${fx.concerns}`)
      const rr = await agent(`${C()}

Review (read-only) the gates fix: git -C "${wt}" diff ${preFix}..HEAD. Blocks (defeito): a fix that masks a test, relaxes an assertion, skips a suite, edits the baseline or introduces a defect, an edit to the spec or the plan. Measure headSha, clean, commitsInRange (git rev-list --count ${preFix}..HEAD).`,
        { label: `${E}:${tag}gates-fix${k + 1}-review`, phase: 'Gates', schema: S_REVIEW, model: 'opus', effort: 'medium' })
      if (!rr) return { ok: false, kind: 'infra', msg: 'gates fix review: null agent' }
      if (blocking(rr).filter(i => isHard(i, blqIds)).length) return { ok: false, kind: 'conteudo', msg: `gates fix rejected: ${fmt(blocking(rr))}` }
      acceptRisks(`${tag}gates-fix${k + 1}`, blocking(rr))
      out.reviews.push({ stage: `${tag}gates-fix${k + 1}`, rounds: [{ round: 1, reviewModel: 'opus', fixTier: 'sonnet' }], ...compact(rr.issues), unresolved: blocking(rr) })
      await persistReviews('gates')  // committed before re-measuring
      exp = null
    }
  }
  const bg = await branchGates('', null)
  if (!bg.ok) return fail(bg.kind, bg.msg)
  const lg = await persistReviews('', !skipFin && 'final', sync.targetTip, bg.head)
  const stray = lg && lg.head && lg.files.filter(f => !f.startsWith(AP.dir)).join(', ')
  if (stray) return fail('conteudo', `review log commit changed files outside ${AP.dir}: ${stray}`)
  let validatedHead = lg && lg.head || bg.head

  // ---------- Merge + post-merge gates + docs (serialized)
  if (TARGET === INTEG) {
    const crit = out.acceptedRisks.filter(x => x.severity === 'critical')
    if (crit.length && !(A.acceptRisks || []).includes(E)) return fail('decisao', `direct merge into ${TARGET} with an accepted critical risk; review it and pass acceptRisks:["${E}"]:\n${crit.map(fmtRisk).join('\n')}`)
  }
  const result = await mergeLock(async () => {
    if (integBroken) return { ok: false, kind: 'infra', why: `integration worktree compromised: ${integBroken}` }
    if (typeof budget !== 'undefined' && budget.total && budget.remaining() < 80000) return { ok: false, kind: 'infra', why: 'remaining budget too low to validate and document the merge' }
    const probe = await agent(`Read-only. head = git -C "${INTWT}" rev-parse HEAD; clean = git -C "${INTWT}" status --porcelain empty; branchHasTarget = git -C "${REPO}" merge-base --is-ancestor ${TARGET} ${br} (exit 0); branchMerged = git -C "${REPO}" merge-base --is-ancestor ${br} ${TARGET}.`,
      { label: `${E}:pre-merge`, phase: 'Merge', schema: S_PROBE, model: 'haiku', effort: 'low' })
    if (!probe) return { ok: false, kind: 'infra', why: 'pre-merge probe: null agent' }
    if (!probe.clean) {
      integBroken = `integration worktree ${INTWT} dirty before the merge of ${E}`
      op('integration', E, integBroken, `Clean or commit the integration worktree (git -C "${INTWT}" status) and run again`, { ...A })
      return { ok: false, kind: 'infra', why: integBroken }
    }
    const preSha = probe.head
    if (!probe.branchHasTarget && !probe.branchMerged) {
      // Late sync: another deliverable landed after this branch's last sync.
      const rs = await syncBranch(`${E}:resync`, TARGET, syncAt)
      if (!rs || !rs.ok) return { ok: false, kind: rs ? 'conteudo' : 'infra', why: `re-sync failed: ${rs ? rs.details : 'null agent'}` }
      if (rs.conflictsResolved !== 0) {
        const rc = await reviewConflicts(rs.head, wt, `${E}:resync-review`)
        if (!rc.ok) return rc
      }
      if (needsDeltaReview(rs.deltaFiles, RM, DOCS_PATHS)) {
        const prevSync = syncAt
        const dl = await reviewLoop('delta',
          (round, prev) => agent(`${C()}

LATE-SYNC REVIEW (read-only). Other deliverables landed on ${TARGET} after the last sync of this branch. Review ONLY what they brought: git -C "${wt}" diff ${prevSync}..${rs.targetTip || TARGET}, against this branch (spec ${spec.specPath}, ${cardRef}).
Blocks (defeito): a contract of the incoming change that this branch breaks or that breaks this branch (callers, schemas, permissions, generated files), a criterion of the card no longer proved, a duplicated or conflicting definition${prev ? ', an edit to the spec or the plan made by a fix round' : ''}.${prev ? `\nPrevious issues (verify them; ${repeatRule()}):\n${prev}` : ''}
Measure: headSha, clean, commitsInRange=0 is fine here.`,
            { label: `${E}:delta-review${round}`, phase: 'Merge', schema: S_REVIEW, model: 'opus', effort: 'high' }),
          (iss, k, tier) => withLocks(planLocks, () => implAgent(`${C()}

Fix the late-sync review problems below on the branch ${br} (worktree ${wt}), with tests, and commit "${E} resync-fix: ...". ${lockNote(planLocks)} ${noSpecEdit()}
${fmt(iss)}`, { label: `${E}:delta-fix${k}`, phase: 'Merge', model: tier, effort: effortFor(tier) })),
          r => reviewTruth(r, 0, ''),
          { tier: 'sonnet', reviewModel: 'opus' })
        if (!dl.ok) return { ok: false, kind: dl.kind, why: `late-sync review: ${dl.msg}` }
      }
      syncAt = normSha(rs.targetTip) || syncAt
      myBase = snapshotBase()
      await persistReviews('resync')  // conflict and delta reviews go into the log before the final measurement
      const rg = await branchGates('re', null)
      if (!rg.ok) return { ok: false, kind: rg.kind, why: `gates after the re-sync: ${rg.msg}` }
      validatedHead = rg.head
    }
    if (probe.branchMerged) {
      const loc = await agent(`Read-only. Run: git -C "${INTWT}" rev-list --first-parent --reverse --ancestry-path ${br}..HEAD. mergeSha = the first line of its output (empty when none); rangeOk = true only if the command exited 0; secondParent = git -C "${INTWT}" rev-parse <mergeSha>^2 (empty when it has none); branchTip = git -C "${INTWT}" rev-parse ${br}.`,
        { label: `${E}:merge-locate`, phase: 'Merge', schema: S_LOCATE, model: 'haiku', effort: 'low' })
      if (!loc || loc.rangeOk !== true || !loc.mergeSha || !loc.secondParent || !gateShaMatch(loc.secondParent, loc.branchTip)) return markBroken(`the branch ${br} is on ${TARGET} but its merge commit could not be located`, 'infra')
      const badFix = await reviewFixesAfterMerge(loc.mergeSha)
      if (badFix) return badFix
      return postMerge(loc.mergeSha, 0, markBroken, preSha)
    }
    const rollback = async (why, kind = 'conteudo') => {
      const rbPrompt = `ROLLBACK in the integration worktree ${INTWT} (branch ${TARGET}): git merge --abort (if a merge is in progress); git reset --hard ${preSha}; then head = git rev-parse HEAD; clean = git status --porcelain empty; leftovers = files still dirty.`
      let rb = await agent(rbPrompt, { label: `${E}:rollback`, phase: 'Merge', schema: S_ROLLBACK, model: 'haiku', effort: 'low' })
      if (!rb) rb = await agent(rbPrompt, { label: `${E}:rollback-retry`, phase: 'Merge', schema: S_ROLLBACK, model: 'haiku', effort: 'low' })
      if (!rb || !rb.ok || !gateShaMatch(rb.head, preSha) || rb.clean === false) {
        integBroken = `the rollback of ${E} did not confirm ${TARGET} at ${preSha} and clean (${rb ? JSON.stringify({ head: rb.head, leftovers: rb.leftovers }) : 'null agent'})`
        op('integration', E, integBroken, `Restore it by hand: git -C "${INTWT}" reset --hard ${preSha} and confirm a clean git status`, { ...A, deliverables: order.filter(x => x !== E) })
      }
      return { ok: false, kind, why }
    }
    const mg = await agent(`${Cs()}

MERGE STAGE of deliverable ${E} in the integration worktree ${INTWT} (branch ${TARGET}).${FOREIGN ? ` The operator authorized ${FOREIGN_ITEM}: this merge may be done in that checkout.` : ''} Run: git merge --no-ff ${br} -m "merge: ${E} in ${TARGET}". Conflicts: keep both parts.${conflictTxt} Do not use any shared resource.
Return mergeCommit (git rev-parse HEAD after the commit), firstParent (git rev-parse HEAD^1), secondParent (git rev-parse HEAD^2), conflicts (how many files), clean (status --porcelain empty at the end), details. If you cannot finish, git merge --abort.`,
      { label: `${E}:merge`, phase: 'Merge', schema: S_MERGE, model: 'sonnet', effort: 'medium' })
    const rawMc = mg && typeof mg.mergeCommit === 'string' ? mg.mergeCommit.trim() : ''
    if (mg) mg.mergeCommit = fullRef(mg.mergeCommit)
    const badMc = !!mg && !mg.mergeCommit && !!rawMc
    if (!mg || !mg.clean || !mg.mergeCommit || gateShaMatch(mg.mergeCommit, preSha)) return rollback(`the merge did not complete: ${mg ? (badMc ? `mergeCommit is not a full SHA: ${rawMc}` : mg.details) : 'null agent'}`, !mg || badMc ? 'infra' : 'conteudo')
    if (!mergeParentsOk(mg, preSha, validatedHead)) return rollback(`the merge commit ${mg.mergeCommit} has first parent ${mg.firstParent} and second parent ${mg.secondParent}, expected ${preSha} and the validated head ${validatedHead}: the second parent does not match`, 'conteudo')
    let firstExp = mg.mergeCommit
    if (mg.conflicts !== 0) {
      const riskFrom = out.acceptedRisks.length
      const rc = await reviewConflicts(mg.mergeCommit, INTWT, `${E}:merge-review`)
      if (!rc.ok) return rollback(rc.why, rc.kind)
      firstExp = await persistMergeRisks(riskFrom, firstExp)
    }
    firstExp = await persistMergeEffects(firstExp)
    return postMerge(mg.mergeCommit, mg.conflicts, rollback, firstExp, mg.conflicts === 0 && !INSTALL && await reusedMeasure(firstExp))
  })
  return closeOut(result)
}

// ============================================================================ scheduling by dependencies
const safe = fn => Promise.resolve().then(fn).catch(e => { log(`unhandled failure: ${String(e)}`); return null })
const sem = makeSem(MAXPAR)
const runs = {}
// Interrupted merges finish (validate and document) before any new deliverable asks for the semaphore. An interrupted deliverable waits only for
// interrupted dependencies: waiting for a new one would deadlock, because the new one waits for every interrupted one.
const FINISH = order.filter(id => MODE === 'run' && resumeAction(byId[id], STATUSES) === 'finish-merge')
order.forEach((id, idx) => {
  runs[id] = (async () => {
    await Promise.resolve()  // every runs[] entry exists after this point
    const finishing = FINISH.includes(id)
    if (!finishing) await Promise.all(FINISH.map(f => runs[f]))
    for (const d of byId[id].deps) {
      if (!runs[d]) continue  // dependency already on the target
      if (finishing && !FINISH.includes(d)) continue
      const r = await runs[d]
      if (!r.ok) { const why = holdOf(id); return { id, merged: false, ok: false, skipped: true, error: why || `dependency ${d} did not finish in this run` } }
    }
    return sem(async () => {
      const why = holdOf(id)
      if (why) return { id, merged: false, ok: false, skipped: true, error: why }
      if (integBroken) return { id, merged: false, ok: false, skipped: true, error: `integration worktree compromised: ${integBroken}` }
      if (lowBudget()) return { id, merged: false, ok: false, skipped: true, error: 'token budget too low' }
      let r
      begun.add(id)
      try { r = await runDeliverable(id, idx) } catch (e) { r = { id, merged: false, ok: false, error: `unexpected error: ${e && e.message ? e.message : e}`, failKind: 'infra' } }
      // An interrupted merge that did not finish validated (including a thrown error) stops every later merge.
      if (FINISH.includes(id) && !r.ok && !integBroken) integBroken = `the interrupted merge of ${id} did not finish validation: ${r.error || 'not ok'}`
      if (r.error && !r.skipped) {
        if (r.failKind === 'externo') { /* waiting for the person: no defect, no blocked status */ }
        else if (r.failKind === 'infra') op('infra', id, r.error, 'Run again (the stages reuse spec, plan and commits)', { ...A, deliverables: [id] })
        else {
          if (r.failKind === 'conteudo') op('defect', id, r.error, `Read the review log on the branch ${r.branch}; adjust the spec or plan, or pass an instruction in notes, and run again`, { ...A, deliverables: [id], notes: { ...(A.notes || {}), [id]: A.notes && A.notes[id] && !NOTES_READ.includes(id) ? A.notes[id] : '<owner instruction>' } })
          if (r.failKind === 'decisao') op('decision', id, r.error, r.doNow || DECIDE, { ...A, deliverables: [id], notes: { ...(A.notes || {}), [id]: '<DEC recorded by the roadmap-tracker, or keep the current one>' } })
          if (MODE !== 'plan-only') {
            // The full text of a cut goes to the review log of the branch (the file persistLog writes), so the source names that real file.
            const canLog = typeof r.logPath === 'function' && typeof r.persistLog === 'function'
            const rec = await safe(() => recordStatus(id, STATUSES.blocked, [r.branch ? 'branch ' + r.branch : RM + 'state.md'], { rulings: r.rulings, reason: `automatic execution stopped (${r.failKind}): ${String(r.error).slice(0, 400)}; branch ${r.branch} kept at ${r.worktree}`, source: canLog ? r.logPath() : artifactPaths(disc.roadmapSlug, id).reviews }))
            if (rec && rec.cuts && rec.cuts.length) {
              r.recordCuts = [...(r.recordCuts || []), ...rec.cuts]
              if (canLog) await safe(() => r.persistLog('blocked-record'))
            }
          }
        }
      }
      return r
    })
  })().catch(e => ({ id, merged: false, ok: false, error: `unexpected error: ${String(e)}`, failKind: 'infra' }))
})
for (const id of order) RESULTS.push(await runs[id])

// ============================================================================ report
phase('Report')
const slim = RESULTS.map(r => ({ id: r.id, merged: !!r.merged, broken: !!r.broken, planOnly: !!r.planOnly, skipped: r.skipped, error: r.error, failKind: r.failKind, held: r.held,
  branch: r.branch, spec: r.spec, plan: r.plan, merge: r.merge ? { commit: r.merge.mergeCommit, conflicts: r.merge.conflicts, gates: r.merge.gates, docsOk: r.merge.docsOk } : undefined,
  tasks: (r.tasks || []).filter(t => t.status !== 'AWAITING AUTHORIZATION').length, concerns: r.concerns || [], acceptedRisks: r.acceptedRisks || [], decisions: (r.decisions || []).length,
  human: (r.human || []).map(h => `${h.blq ? h.blq + ': ' : ''}${h.what}`).slice(0, 12) }))
const ranList = RESULTS.flatMap(r => r.externalRun || []).filter(e => !/BLOCKED$/.test(e.status))
const ownerReview = {
  acceptedRisks: RESULTS.flatMap(r => (r.acceptedRisks || []).map(x => ({ id: r.id, ...x }))),
  decisionsPending: RESULTS.flatMap(r => (r.decisions || []).map(decision => ({ id: r.id, decision }))),
  criteriaOpen: RESULTS.flatMap(r => (r.acOpen || []).map(x => ({ id: r.id, ...x }))),
}
// Human acts are never recorded by the workflow: they go to the operator.
for (const r of RESULTS) {
  const acts = (r.acOpen || []).filter(x => x.kind === 'human')
  if (acts.length && (r.merged || r.planOnly)) op('human-act', r.id, `criteria that need a human act: ${acts.map(x => x.ac).join(', ')}`, 'Perform the act (acceptance, go/no-go, credentials, session with users) and record it yourself; the workflow never records it', null)
}
// Final deterministic check: what the agents claimed is compared with git itself.
const claims = RESULTS.filter(r => r.merged && r.merge && r.merge.mergeCommit).map(r => ({ id: r.id, commit: r.merge.mergeCommit }))
const CHECK_NONCE = `${RUN_TAG}:check`
const checkFull = MODE === 'plan-only' ? '' : `node "${VERIFY_RUN}" check ${encArg({ nonce: CHECK_NONCE, repo: REPO, intwt: INTWT, wtRoot: WT, target: TARGET, lastGood, order, claims, reported: slim.map(r => ({ id: r.id, merged: r.merged, broken: r.broken, planOnly: r.planOnly, failKind: r.failKind })), integBroken: !!(integBroken || foreignHold), slug: disc.roadmapSlug, prefix: PREFIX })}`
const checkTooBig = checkFull.length > CMD_CAP
const checkCmd = checkTooBig ? '' : checkFull
const ids = order.join('-').slice(0, 60)
const reportPath = reportPathFor(TODAY, ids)
const resumeIds = [...slim.filter(r => (!r.merged || r.broken) && !r.planOnly).map(r => r.id), ...picked.skipped.filter(s => /maxDeliverables/.test(s.reason)).map(s => s.id)]
const resumeArgs = resumeIds.length ? { ...A, deliverables: resumeIds, targetBranch: TARGET } : null
if (foreignHold) {
  op('authorize-external', null, `the target ${TARGET} is checked out in ${INTWT}, which is not the integration worktree of this workflow: nothing was written there, and no execution report file was committed`,
    `Authorize it by running again with authorizeExternal including "${FOREIGN_ITEM}" (or free the branch ${TARGET} in ${INTWT} so the workflow uses its own worktree)`,
    { ...A, authorizeExternal: [...AUTH.items, FOREIGN_ITEM] }, { item: FOREIGN_ITEM })
}
// Authorizations come back bound to the plan they were given for, and end with the delivery they covered.
const settleAuth = items => {
  const done = RESULTS.filter(r => r.merged && !r.broken).map(r => r.id)
  const bound = dropStaleBound(Object.keys(BOUND).reduce((acc, id) => bindAuthorizations(acc, id, BOUND[id]), unspent(items)), BOUND)
  return bound.filter(i => !done.some(id => i.startsWith(id + ':T') || i.startsWith(id + ':AC')))
}
const finalResume = () => {
  const base = withoutApprove(dropConsumedNotes(resumeArgs || { ...A }, NOTES_READ))
  if (!A.authorizeExternal) return base
  const settled = settleAuth(AUTH.items)
  return { ...base, authorizeExternal: resumeIds.length ? settled : settled.filter(i => !/^(gate|checkout):/.test(i)) }  // with nothing left to run they authorize nothing
}
for (const o of OPS) if (o.resumeWith && Array.isArray(o.resumeWith.authorizeExternal)) o.resumeWith = { ...o.resumeWith, authorizeExternal: settleAuth([...new Set(o.resumeWith.authorizeExternal)]) }
for (const o of OPS) if (o.resumeWith) o.resumeWith = withoutApprove(dropConsumedNotes(o.resumeWith, NOTES_READ))
const resumeFinal = finalResume()
const rep = await safe(() => mergeLock(() => agent(`${COMMON_SLIM()}

${checkCmd ? `FIRST STEP, before you write or commit any file: run this command once and return its stdout, literal, in truthStdout (change no file; if it cannot run, return an empty truthStdout):\n${checkCmd}\n${BASH_ONLY}\nBuild the report from its truth and divergences, and list one operator action per divergence, with the action "Check git log and git status of the target".\n\n` : ''}${integBroken || foreignHold ? `The integration worktree is ${integBroken ? 'compromised' : "the person's checkout and was not authorized"}: do NOT write a file or commit, only build the execution report and return the text.` : `Write the EXECUTION REPORT to ${INTWT}/${reportPath} and commit only it on ${TARGET}.`} Write it in the language of the roadmap.
Selection: ${JSON.stringify(selection)}
Results (summary per deliverable; details in the reviews.md log of each branch, under docs/plans/<roadmap slug>-<E>/): ${JSON.stringify(slim)}
Operator actions: ${JSON.stringify(OPS.map(o => ({ ...o, resumeWith: withoutConfig(o.resumeWith) })))}
Resume args: ${JSON.stringify(withoutConfig(resumeFinal))}
Owner review: ${JSON.stringify(ownerReview)}
Authorizations given for this run: ${JSON.stringify(AUTH.items)}
External effects authorized and run: ${JSON.stringify(ranList)}${ranList.some(e => e.reviewed === false) ?'\nAn entry with reviewed=false ran, or its implementer reported it done, but its task has not passed review in this run (it may not have been reviewed yet): say so, and still never ask for that effect again.' : ''}
Content: (1) a table per deliverable (merged/failed/skipped/plan, merge, gates, spec, plan, review log), with divergences from the git truth highlighted; (2) "Operator actions (strictly necessary)", deduplicated and ordered by deadline, with what to do and the resume args; (3) accepted risks, autonomous decisions to ratify in ${RM}decisions.md, and criteria left open (criteriaOpen) with the human act each needs; the merge of ${TARGET} into ${INTEG} and the push ${disc.mergePush ? `follow ${disc.mergePush} (this run did neither)` : 'are only for the owner to decide'}; (4) the roadmap checker result per deliverable, as measured by the docs stage from brief --json (result.checker: errors, warnings, folder, stale): ${JSON.stringify(CHECKERS)}; do not run the checker file yourself; (5) leftovers (strays, worktrees).${CFG.generated && !CFG.locks?.length ? `\n(6) This run used a GENERATED release.config.json (generated: true)${A.parallelOk === true ? `: the run argument parallelOk released maxParallel ${MAXPAR} in this run. Record this release, and say that the argument does not come back in the resume args: it must be typed again.` : `, so maxParallel was forced to 1 because an undetected shared resource would corrupt parallel runs. Explain how to release parallelism: review "locks" and each gate "needsLock" in release.config.json, commit the file, then remove "generated": true (maxParallel then applies, default 3). Or, with no commit, pass parallelOk: true with maxParallel in the run args, never in the config.`}` : ''}
Be factual. List an action to take only from Operator actions and the open human items of the results (human, criteria left open): never invent an action or resume args. An effect listed as authorized and run already happened: never ask for it again. A human item marked "[${RAN_MARK}: ...]" names such an effect: report it as already done and never offer that authorization as an action; any other need the item states stays open. Never state where an external effect came from (this run, an earlier run, a given task) unless the data above or a file you read proves it; otherwise say the origin of an external effect is unknown. Return the report text.`,
  { label: 'report', phase: 'Report', schema: { type: 'object', properties: { report: STR, truthStdout: STR }, required: checkCmd ? ['report', 'truthStdout'] : ['report'] }, model: 'sonnet', effort: 'medium' })))
const report = rep && typeof rep === 'object' ? rep.report : rep
// The confirmed check gives the truth and the divergences; anything else is the null git truth agent.
let truth = null
let divergences = []
if (checkTooBig) divergences = [`the git truth check command has ${checkFull.length} characters, above the limit of ${CMD_CAP}: not run, verify the target branch by hand`]
else if (MODE !== 'plan-only') {
  const v = checkRun(rep && rep.truthStdout, 'verify-run', CHECK_NONCE)
  if (v.ok && v.data.mode === 'check' && v.data.truth && Array.isArray(v.data.divergences)) { truth = v.data.truth; divergences = v.data.divergences }
  else divergences = ['the git truth agent returned nothing: verify the target branch by hand']
}
for (const d of divergences) op('divergence', null, d, 'Check git log and git status of the target', null)
if (!report && MODE !== 'plan-only') op('report', null, 'the report agent returned nothing, so there is no execution report file', 'Rebuild the report from this result (results, truth, operatorActions)', null)

const allOk = slim.every(r => r.merged || r.planOnly)
return mkResult(OPS.length ? 'needs-operator' : allOk ? 'done' : 'partial', { selection, results: slim, ownerReview, truth, lastGood, resumeArgs: resumeFinal, reportPath: report && !integBroken && !foreignHold ? reportPath : null, report })
