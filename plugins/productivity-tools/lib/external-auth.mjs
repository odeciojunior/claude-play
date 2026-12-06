// External-effect authorization. Items: "gate:<name>", "<E>:T<n>" and "<E>:AC<k>" (bare, bind on first use), "<E>:T<n>@<fp>", "<E>:AC<k>@<fp>", "checkout:<target>", { item, mark }.
export function parseAuthorizeExternal(v) {
  if (v == null || v === '') return { items: [], error: null }
  if (!Array.isArray(v)) return { items: [], error: 'authorizeExternal must be a list of items such as "gate:G3", "E18:T4", "E18:AC1" or "checkout:<target>"' }
  const re = /^(gate:\S+|[A-Za-z][A-Za-z0-9-]*:(?!AC.*#)(T|AC)[1-9]\d*(@[0-9a-f]{8})?(#[0-9a-f]{7,40})?|checkout:\S+)$/
  const wide = v.find(o => o && typeof o === 'object' && ('scope' in o || 'reason' in o))
  if (wide) return { items: [], error: `authorizeExternal item ${JSON.stringify(typeof wide.item === 'string' ? wide.item : wide)} carries scope or reason, which is not accepted: nothing is authorized for it. The plain item authorizes the step in every scope, so only the person may give it: ask the person for the plain item${/^[A-Za-z][A-Za-z0-9-]*:T[1-9]\d*(@[0-9a-f]{8})?$/.test(wide.item) ? ' or { item, mark }' : ''}; do not rewrite it yourself` }
  const w = v.map(o => { const { item: i, mark: m, ...x } = o || 0
    return !i?.trim || Object.keys(x).length ? o : m === undefined ? i : m?.trim && /^(?!gate:|checkout:)[^#]*:T[^#]*$/.test(i) ? `${i}#${m}` : o })
  const bad = w.findIndex(i => typeof i !== 'string' || !re.test(i))
  if (bad !== -1) return { items: [], error: `authorizeExternal item not recognized: ${JSON.stringify(v[bad])}` }
  return { items: [...new Set(w)], error: null }
}
export function isAuthorized(items, item) { return (items || []).includes(item) }
// The item to ask for when an external task is not authorized yet (null when it may run). A missing flag counts as external.
export function externalHold(task, E, items, fp, mark) {
  if (task.external === false) return null
  const bare = `${E}:T${task.n}`, run = mark ? `#${mark}` : ''
  const bound = `${bare}@${fp}${run}`
  return isAuthorized(items, bare + run) || isAuthorized(items, bound) ? null : bound
}
export function bindAuthorizations(items, E, fp) {
  const re = /^[^:]+:(T|AC)[1-9]\d*(?=#|$)/
  return (items || []).map(i => (i.startsWith(E + ':') && re.test(i) && i.indexOf('@') < 0 ? i.replace(re, `$&@${fp}`) : i))
}
export function dropStaleBoundCommitted(items, bound, committedFps = {}) {
  return (items || []).filter(i => {
    const m = /^([^:]+):(T|AC)([1-9]\d*)@([0-9a-f]{8})(?:#([0-9a-f]{7,40}))?$/.exec(i)
    if (!m) return true
    const [, E, kind, n, fp] = m
    if (kind === 'T' && committedFps[`${E}:T${n}`] === fp) return true
    return bound[E] === undefined || bound[E] === fp
  })
}
