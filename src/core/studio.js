// Project-level studio state: init, roster, scope ledger, aggregated status.
import { mkdir, readFile, readdir, stat } from 'node:fs/promises'
import path from 'node:path'
import rosterData from '../data/roster.json' with { type: 'json' }
import gatesData from '../data/gates-v2.json' with { type: 'json' }
import { listChanges } from './changes.js'
import { loadRuleSet, evaluateRuleSet, writeReport, overallStatus } from './gates.js'
import { normalizeProjectRelative, nowIso, readJsonOr, sha256File, stringList, writeJson } from './paths.js'

export const STUDIO_DIR = '.studio'

export const DEFAULT_GATES = gatesData

const DEFAULT_SCOPE = { version: 1, nextId: 1, changes: [] }
const ROLES = new Map(rosterData.roles.map((r) => [r.id, r]))

export function studioFile(root, ...parts) {
  return path.join(root, STUDIO_DIR, ...parts)
}

export async function initStudio(root, options = {}) {
  const info = await stat(root).catch(() => null)
  if (!info || !info.isDirectory()) throw new Error(`project root is not a directory: ${root}`)
  const studioPath = studioFile(root, 'studio.json')
  const existing = await readJsonOr(studioPath, null)
  const now = nowIso()
  let studio = existing
  let created = false
  if (!studio) {
    studio = {
      schema: 'gas.studio.v1',
      name: (typeof options.name === 'string' && options.name.trim()) || path.basename(root),
      tier: 5,
      createdAt: now,
      updatedAt: now,
      tierHistory: [],
    }
    await writeJson(studioPath, studio)
    created = true
  }
  await mkdir(studioFile(root, 'runs'), { recursive: true })
  await mkdir(studioFile(root, 'changes'), { recursive: true })
  await mkdir(studioFile(root, 'backups'), { recursive: true })
  if ((await readJsonOr(studioFile(root, 'scope.json'), null)) === null) {
    await writeJson(studioFile(root, 'scope.json'), DEFAULT_SCOPE)
  }
  if ((await readJsonOr(studioFile(root, 'gates.json'), null)) === null) {
    await writeJson(studioFile(root, 'gates.json'), DEFAULT_GATES)
  }
  return {
    created,
    projectRoot: root,
    studioFile: studioPath,
    gatesFile: studioFile(root, 'gates.json'),
    scopeFile: studioFile(root, 'scope.json'),
    message: created
      ? 'Studio initialized with the 20-gate lifecycle catalog (G01..G20). Run gates per stage or customize .studio/gates.json; engine/playtest evidence stays UNEVALUATED until real Foundry/engine evidence exists.'
      : 'Studio already initialized; existing state was preserved.',
  }
}

export async function getStudio(root) {
  const studio = await readJsonOr(studioFile(root, 'studio.json'), null)
  if (!studio) throw new Error('studio is not initialized at this project root. Call gas_init first.')
  return studio
}

/**
 * Merge new built-in gates (G01..G20) into an older project's gates.json.
 * Existing custom/edit state is preserved; a timestamped backup is written first.
 */
export async function upgradeGates(root) {
  await getStudio(root)
  const file = studioFile(root, 'gates.json')
  const old = await readJsonOr(file, null) ?? { version: 1, gates: [] }
  if (!Array.isArray(old.gates)) throw new Error(`existing gates.json is not usable: gates is not an array`)
  const existing = new Set(old.gates.map((g) => g.id))
  const missing = gatesData.gates.filter((g) => !existing.has(g.id))
  if (missing.length === 0) return { changed: false, added: [], total: old.gates.length, message: 'All 20 built-in gates are already present.' }
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const backup = studioFile(root, `gates.backup-${stamp}.json`)
  await writeJson(backup, old)
  const merged = { ...old, version: 1, meta: old.meta ?? gatesData.meta, gates: [...old.gates, ...missing] }
  await writeJson(file, merged)
  return { changed: true, added: missing.map((g) => g.id), total: merged.gates.length, backup }
}

export async function readSignoffs(root) {
  const doc = await readJsonOr(studioFile(root, 'signoffs.json'), null)
  return doc && doc.signoffs && typeof doc.signoffs === 'object' && !Array.isArray(doc.signoffs) ? doc.signoffs : {}
}

/**
 * Record a user's signoff for a requiresSignoff gate (e.g. G20 上线签收).
 * CONCERNS is only accepted when bet / rollbackCost / recheckAt are present.
 */
export async function signoffGate(root, input = {}) {
  await getStudio(root)
  const gateId = typeof input.gateId === 'string' ? input.gateId.trim() : ''
  const loaded = await loadRuleSet(studioFile(root, 'gates.json'))
  const gate = loaded.rules.gates.find((g) => g.id === gateId)
  if (!gate) throw new Error(`unknown gate id: ${gateId}`)
  if (gate.requiresSignoff !== true) throw new Error(`${gateId} is not a signoff gate; its verdict comes from real checks/evidence`)
  const decision = input.decision
  if (decision !== 'pass' && decision !== 'concerns') throw new Error('decision must be pass or concerns')
  const userQuote = typeof input.userQuote === 'string' ? input.userQuote.trim() : ''
  if (!userQuote) throw new Error('userQuote is required: paste the user\'s actual decision message; an agent must not sign for the user')
  const bet = typeof input.bet === 'string' ? input.bet.trim() : ''
  const rollbackCost = typeof input.rollbackCost === 'string' ? input.rollbackCost.trim() : ''
  const recheckAt = typeof input.recheckAt === 'string' ? input.recheckAt.trim() : ''
  if (decision === 'concerns' && (!bet || !rollbackCost || !recheckAt)) throw new Error('CONCERNS requires bet, rollbackCost and recheckAt')
  let evidenceRunId = null
  if (typeof input.evidenceRunId === 'string' && input.evidenceRunId.trim()) {
    evidenceRunId = input.evidenceRunId.trim()
    if (!/^[A-Za-z0-9_.-]+$/.test(evidenceRunId)) throw new Error('evidenceRunId has invalid characters')
    if (!(await stat(path.join(root, '.studio', 'runs', evidenceRunId, 'report.json')).catch(() => null))?.isFile()) throw new Error(`evidence run does not exist: ${evidenceRunId}`)
  }
  const doc = await readJsonOr(studioFile(root, 'signoffs.json'), null) ?? { version: 1, signoffs: {}, history: [] }
  if (!doc.signoffs || typeof doc.signoffs !== 'object') doc.signoffs = {}
  if (!Array.isArray(doc.history)) doc.history = []
  const rec = {
    gateId, decision, userQuote, bet, rollbackCost, recheckAt, evidenceRunId,
    signedBy: typeof input.signedBy === 'string' && input.signedBy.trim() ? input.signedBy.trim() : 'user',
    signedAt: nowIso(), ruleSetSha256: loaded.sha256,
  }
  doc.signoffs[gateId] = rec
  doc.history.push(rec)
  await writeJson(studioFile(root, 'signoffs.json'), doc)
  return { ok: true, signoff: rec, message: 'Signoff recorded for this rule-set hash. Re-run gas_gate_run to write the updated verdict; changing gates.json invalidates it.' }
}

export function teamForTier(tier) {
  const key = String(tier)
  const ids = rosterData.tiers[key]
  if (!ids) throw new Error(`tier must be 5, 12 or 49 (got ${tier})`)
  const roles = ids.map((id) => {
    const r = ROLES.get(id)
    if (!r) throw new Error(`roster data missing role ${id}`)
    return { id: r.id, title: r.title, group: r.group, summary: r.summary }
  })
  return { tier: Number(key), count: roles.length, roles, tierCounts: { 5: rosterData.tiers['5'].length, 12: rosterData.tiers['12'].length, 49: rosterData.tiers['49'].length } }
}

export async function getTeam(root, previewTier = undefined) {
  const studio = await getStudio(root)
  return { projectRoot: root, currentTier: studio.tier, ...teamForTier(previewTier ?? studio.tier), preview: previewTier !== undefined && Number(previewTier) !== studio.tier }
}

export async function setTeamTier(root, tier, reason = '') {
  const studio = await getStudio(root)
  const next = Number(tier)
  if (![5, 12, 49].includes(next)) throw new Error('tier must be 5, 12 or 49')
  if (studio.tier === next) return { changed: false, tier: next, message: 'Tier unchanged.', team: teamForTier(next) }
  const before = new Set(rosterData.tiers[String(studio.tier)] ?? [])
  const after = new Set(rosterData.tiers[String(next)])
  const added = [...after].filter((id) => !before.has(id))
  const removed = [...before].filter((id) => !after.has(id))
  studio.tier = next
  studio.updatedAt = nowIso()
  studio.tierHistory = Array.isArray(studio.tierHistory) ? studio.tierHistory : []
  studio.tierHistory.push({ from: before.size, to: next, at: studio.updatedAt, reason: stringList(reason)[0] ?? '' })
  await writeJson(studioFile(root, 'studio.json'), studio)
  return {
    changed: true,
    from: before.size, tier: next, added, removed,
    team: teamForTier(next),
    message: 'Declarative roster changed. No documents, runs or teammates were deleted; spawn only the roles a task needs.',
  }
}

export function getRoleCard(roleId) {
  const id = String(roleId ?? '').trim().toLowerCase()
  const r = ROLES.get(id)
  if (!r) throw new Error(`unknown role: ${roleId}. Use gas_team to list current roles.`)
  const tiers = Object.entries(rosterData.tiers).filter(([, ids]) => ids.includes(id)).map(([t]) => Number(t))
  return {
    id: r.id, title: r.title, group: r.group, summary: r.summary, tiers,
    fullCard: r.fullCard === true,
    ...(r.card ? r.card : {}),
    ...(r.fullCard ? {} : { note: `This roster has only the index summary. On the game-dev DSH, read the full ccgs-studio brief with ccgs_role(role="${r.id}") (if installed).` }),
    ccgsRole: r.ccgsRole ?? r.id,
  }
}

function stripQuoted(value) {
  let v = String(value ?? '').trim()
  const hash = v.search(/\s+#/)
  if (hash >= 0) v = v.slice(0, hash).trim()
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1)
  return v
}

/** Small, non-general YAML reader for the fields studio relies on in project.yaml. */
export async function readProjectInfo(root) {
  const file = path.join(root, 'project.yaml')
  let text
  try { text = await readFile(file, 'utf8') } catch (error) { if (error?.code === 'ENOENT') return { exists: false }; throw error }
  const info = { exists: true, file, name: null, stage: null, genre: null, engine: null, qualityGates: [], agentsPool: [] }
  let block = ''
  let inPool = false
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/\t/g, '  ')
    if (!line.trim() || /^\s*#/.test(line)) continue
    const indent = line.search(/\S/)
    const content = line.trim()
    if (indent === 0) {
      inPool = false
      const m = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(content)
      block = m ? m[1] : ''
      continue
    }
    if (block === 'project' && indent > 0) {
      const m = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(content)
      if (m && ['name', 'stage', 'genre', 'engine'].includes(m[1])) info[m[1]] = stripQuoted(m[2])
    } else if (block === 'quality_gates' && indent > 0) {
      const m = /^([^:#]+):\s*(.*)$/.exec(content)
      if (m) info.qualityGates.push({ name: m[1].trim(), level: stripQuoted(m[2]) })
    } else if (block === 'agents' && indent > 0) {
      if (content === 'pool:') { inPool = true; continue }
      if (inPool && /^\s*-\s+/.test(line)) { info.agentsPool.push(content.replace(/^-\s+/, '').trim()); continue }
      if (!content.startsWith('-')) inPool = false
    }
  }
  return info
}

export async function readScope(root) {
  const doc = await readJsonOr(studioFile(root, 'scope.json'), null)
  if (!doc) return { ...DEFAULT_SCOPE, changes: [] }
  if (!Array.isArray(doc.changes)) doc.changes = []
  if (!Number.isInteger(doc.nextId)) doc.nextId = doc.changes.length + 1
  return doc
}

export async function scopeList(root, { status } = {}) {
  const doc = await readScope(root)
  const changes = status ? doc.changes.filter((c) => c.status === status) : doc.changes
  const pending = doc.changes.filter((c) => c.status === 'pending_user_decision').length
  return { projectRoot: root, total: changes.length, allTotal: doc.changes.length, pending, changes }
}

export async function scopeRequest(root, input = {}) {
  await getStudio(root)
  const title = typeof input.title === 'string' ? input.title.trim() : ''
  if (!title) throw new Error('title is required (e.g. the requested new feature)')
  const detail = typeof input.detail === 'string' ? input.detail.trim() : ''
  const doc = await readScope(root)
  const now = nowIso()
  const change = {
    id: `SC-${String(doc.nextId).padStart(4, '0')}`,
    title,
    detail,
    requestedBy: typeof input.requestedBy === 'string' && input.requestedBy.trim() ? input.requestedBy.trim() : 'user',
    sourceQuote: typeof input.sourceQuote === 'string' ? input.sourceQuote.trim() : '',
    impact: typeof input.impact === 'string' ? input.impact.trim() : '',
    stage: typeof input.stage === 'string' && input.stage.trim() ? input.stage.trim() : (await readProjectInfo(root)).stage ?? null,
    status: 'pending_user_decision',
    createdAt: now,
    updatedAt: now,
    decision: null,
  }
  doc.nextId += 1
  doc.changes.push(change)
  await writeJson(studioFile(root, 'scope.json'), doc)
  return {
    ok: true, change,
    next: 'Do NOT start this work yet. Show the user the options and call gas_scope_decide only after the user explicitly decides. accepted requires a tradeoff: cut_scope | extend_time | reduce_quality.',
  }
}

export async function scopeDecide(root, input = {}) {
  await getStudio(root)
  const id = typeof input.id === 'string' ? input.id.trim() : ''
  const doc = await readScope(root)
  const change = doc.changes.find((c) => c.id === id)
  if (!change) throw new Error(`unknown scope change id: ${id}`)
  if (change.status !== 'pending_user_decision') throw new Error(`${id} is already decided (${change.status})`)
  const decision = input.decision
  if (decision !== 'accepted' && decision !== 'rejected') throw new Error('decision must be accepted or rejected')
  const quote = typeof input.userQuote === 'string' ? input.userQuote.trim() : ''
  if (!quote) throw new Error('userQuote is required: paste the user\'s actual decision message; an agent must not decide scope on its own')
  let tradeoff = null
  if (decision === 'accepted') {
    tradeoff = input.tradeoff
    if (!['cut_scope', 'extend_time', 'reduce_quality'].includes(tradeoff)) throw new Error('accepted requires the user\'s tradeoff: cut_scope, extend_time or reduce_quality')
  }
  change.status = decision
  change.decision = { decision, tradeoff, userQuote: quote, note: typeof input.note === 'string' ? input.note.trim() : '', decidedBy: typeof input.decidedBy === 'string' ? input.decidedBy.trim() : 'user', decidedAt: nowIso() }
  change.updatedAt = change.decision.decidedAt
  await writeJson(studioFile(root, 'scope.json'), doc)
  return {
    ok: true, change,
    reminder: 'If accepted, reflect the chosen constraint in the onepager/plan yourself; this ledger does not rewrite design documents.',
  }
}

export async function listRunSummaries(root, limit = 5) {
  const dir = studioFile(root, 'runs')
  let names
  try { names = (await readdir(dir, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name) } catch (error) { if (error?.code === 'ENOENT') return []; throw error }
  const out = []
  for (const name of names) {
    const report = await readJsonOr(path.join(dir, name, 'report.json'), null)
    if (!report) continue
    const gateRows = report.gates ?? []
    const failed = gateRows.filter((g) => g.status === 'FAIL').map((g) => g.id)
    const unevaluated = gateRows.filter((g) => g.status === 'UNEVALUATED').map((g) => g.id)
    const concerns = gateRows.filter((g) => g.status === 'CONCERNS').map((g) => g.id)
    const overall = report.overall ?? overallStatus(gateRows)
    let mtimeNs = 0n
    try { mtimeNs = (await stat(path.join(dir, name), { bigint: true })).mtimeNs } catch { /* tie-break only */ }
    out.push({
      runId: report.runId ?? name, startedAt: report.startedAt ?? null, finishedAt: report.finishedAt ?? null,
      ruleSetSha256: report.ruleSetSha256 ?? null,
      gates: gateRows.map((g) => ({ id: g.id, status: g.status })),
      failed, unevaluated, concerns, overall,
      _sortAt: Date.parse(report.finishedAt ?? report.startedAt ?? '') || 0,
      _mtimeNs: mtimeNs,
    })
  }
  out.sort((a, b) => (b._sortAt - a._sortAt) || (b._mtimeNs > a._mtimeNs ? 1 : b._mtimeNs < a._mtimeNs ? -1 : String(b.runId).localeCompare(String(a.runId))))
  return out.slice(0, limit).map(({ _sortAt, _mtimeNs, ...row }) => row)
}

function summarizeCrew(board) {
  if (!board || !Array.isArray(board.tasks)) return null
  const counts = {}
  for (const t of board.tasks) counts[t.status] = (counts[t.status] ?? 0) + 1
  const done = new Set(board.tasks.filter((t) => t.status === 'done').map((t) => t.id))
  const ready = board.tasks.filter((t) => t.status === 'pending' && (t.dependsOn ?? []).every((d) => done.has(d))).map((t) => t.id)
  return { goal: board.goal ?? null, total: board.tasks.length, counts, ready, maxSlots: board.maxSlots ?? null }
}

function summarizeReview(board) {
  if (!board || typeof board !== 'object') return null
  const gates = {}
  for (const [name, g] of Object.entries(board.gates ?? {})) {
    gates[name] = { required: g.required === true, status: g.status ?? 'UNKNOWN', evidenceCount: g.evidenceCount ?? 0 }
  }
  return { verdict: board.verdict ?? 'UNKNOWN', evaluatedAt: board.evaluatedAt ?? null, required: board.required ?? [], gates }
}

export async function getStatus(root) {
  const project = await readProjectInfo(root)
  const studio = await readJsonOr(studioFile(root, 'studio.json'), null)
  if (!studio) {
    return { ok: true, initialized: false, projectRoot: root, project, next: ['Call gas_init to create .studio state in this game project.'] }
  }
  const team = teamForTier(studio.tier)
  const scope = await readScope(root)
  const changes = await listChanges(root)
  const runs = await listRunSummaries(root, 3)
  const latestRun = runs[0] ?? null
  let currentRulesSha = null
  try { currentRulesSha = await sha256File(studioFile(root, 'gates.json')) } catch { /* gate file absent */ }
  if (latestRun) latestRun.rulesCurrent = currentRulesSha !== null && latestRun.ruleSetSha256 === currentRulesSha
  const pending = scope.changes.filter((c) => c.status === 'pending_user_decision')
  const open = changes.filter((c) => c.status === 'open')
  const crew = summarizeCrew(await readJsonOr(path.join(root, '.dsh', 'memory', 'crew-board.json'), null))
  const review = summarizeReview(await readJsonOr(path.join(root, 'production', 'evidence', 'board.json'), null))
  const next = []
  if (pending.length > 0) next.push(`Resolve ${pending.length} pending scope change(s) with the user (gas_scope_list / gas_scope_decide). Do not start them first.`)
  if (open.length > 0) next.push(`${open.length} change transaction(s) are still open: verify then gas_change_commit, or gas_change_rollback.`)
  if (!latestRun) next.push('No studio gate run yet. Run gas_gate_run to get PASS/FAIL evidence.')
  else if (!latestRun.rulesCurrent) next.push('Latest gate run is stale: .studio/gates.json changed since it ran. Re-run gas_gate_run.')
  else if (latestRun.failed.length > 0) next.push(`Latest gate run ${latestRun.runId} has FAIL: ${latestRun.failed.join(', ')}. Fix the artifacts, then re-run.`)
  else if (latestRun.unevaluated.length > 0) next.push(`Latest gate run ${latestRun.runId} has UNEVALUATED: ${latestRun.unevaluated.join(', ')}. Collect real evidence or required signoff, then re-run.`)
  else if (latestRun.concerns.length > 0) next.push(`Latest gate run ${latestRun.runId} has CONCERNS: ${latestRun.concerns.join(', ')}. Read bet/rollbackCost/recheckAt before continuing.`)
  if (review && ['FAIL'].includes(review.verdict)) next.push('Foundry review board verdict is FAIL: inspect production/evidence/board.json before claiming completion.')
  if (next.length === 0 && latestRun?.overall === 'PASS' && review?.verdict === 'PASS') next.push('Document gates and foundry review board both show PASS. Keep evidence with the delivered change.')
  if (next.length === 0 && latestRun?.overall === 'PASS' && !review) next.push('Document gates show PASS. No Foundry review board was found; attach real engine/playtest evidence before claiming the whole game is done.')
  return {
    ok: true, initialized: true, projectRoot: root,
    studio: { name: studio.name, tier: studio.tier, updatedAt: studio.updatedAt, tierCount: team.count },
    project: { exists: project.exists, name: project.name, stage: project.stage, genre: project.genre, engine: project.engine, qualityGates: project.qualityGates, agentsPool: project.agentsPool },
    projectInfo: project,
    scope: { total: scope.changes.length, pending: pending.length, pendingIds: pending.map((c) => c.id) },
    changes: { total: changes.length, open: open.map((c) => ({ editId: c.editId, intent: c.intent, files: c.files.map((f) => f.path) })), recent: changes.slice(0, 5).map((c) => ({ editId: c.editId, intent: c.intent, status: c.status, updatedAt: c.updatedAt })) },
    gateRun: latestRun ? { ...latestRun, stale: !latestRun.rulesCurrent } : null,
    gateVerdict: latestRun ? latestRun.overall : 'UNEVALUATED',
    reviewBoard: review,
    crewBoard: crew,
    next,
  }
}

export async function runStudioGates(root, { gateIds, stage } = {}) {
  await getStudio(root)
  const rulesFile = studioFile(root, 'gates.json')
  const loaded = await loadRuleSet(rulesFile)
  let rules = loaded.rules
  if (typeof stage === 'string' && stage.trim() !== '') {
    const wantedStage = stage.trim().toLowerCase()
    rules = { ...rules, gates: rules.gates.filter((g) => String(g.stage).toLowerCase() === wantedStage) }
    if (rules.gates.length === 0) throw new Error(`no gates for stage: ${stage}`)
  }
  if (Array.isArray(gateIds) && gateIds.length > 0) {
    const wanted = new Set(gateIds)
    const missing = gateIds.filter((id) => !rules.gates.some((g) => g.id === id))
    if (missing.length > 0) throw new Error(`unknown gate id(s): ${missing.join(', ')}`)
    rules = { ...rules, gates: rules.gates.filter((g) => wanted.has(g.id)) }
  }
  const signoffs = await readSignoffs(root)
  const report = await evaluateRuleSet({ root, ruleSet: rules, ruleSetSha256: loaded.sha256, signoffs })
  const reportFile = await writeReport(root, report)
  const failed = report.gates.filter((g) => g.status === 'FAIL').map((g) => g.id)
  const unevaluated = report.gates.filter((g) => g.status === 'UNEVALUATED').map((g) => g.id)
  const concerns = report.gates.filter((g) => g.status === 'CONCERNS').map((g) => g.id)
  return {
    ok: report.overall === 'PASS',
    runId: report.runId,
    reportFile,
    relativeReport: path.relative(root, reportFile).replace(/\\/g, '/'),
    ruleSetSha256: loaded.sha256,
    overall: report.overall,
    failed, unevaluated, concerns,
    gates: report.gates.map((g) => ({
      id: g.id, stage: g.stage, title: g.title, status: g.status, requiresSignoff: g.requiresSignoff === true,
      ...(g.signoffState ? { signoffState: g.signoffState } : {}),
      ...(g.concerns ? { concerns: g.concerns } : {}),
      ...(g.signoff ? { signoff: g.signoff } : {}),
      checks: g.checks,
    })),
  }
}

// convenience for a tool: list rule ids/titles without running.
export async function gateCatalog(root) {
  await getStudio(root)
  const { rules, sha256 } = await loadRuleSet(studioFile(root, 'gates.json'))
  return { ruleSetSha256: sha256, gates: rules.gates.map((g) => ({ id: g.id, stage: g.stage, title: g.title, type: g.type ?? 'deterministic', requiresSignoff: g.requiresSignoff === true, checks: g.checks.map((c) => ({ kind: c.kind, ...(c.path ? { path: c.path } : {}), ...(c.gates ? { gates: c.gates } : {}) })) })) }
}

export { normalizeProjectRelative }
