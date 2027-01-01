// Deterministic gate evaluation for dsh-GameAgentStudio.
// No DSH imports here: this module is unit-testable with plain Node.
import { createHash, randomBytes } from 'node:crypto'
import { readdir, readFile, stat, mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'

export const REPORT_SCHEMA = 'gas.gate-report.v2'
export const GATE_TYPES = new Set(['deterministic', 'hybrid', 'manual'])
export const CHECK_KINDS = new Set([
  'file_nonempty', 'markdown_sections', 'file_exists', 'text_contains',
  'json_array_min', 'board_gates_pass', 'assets_clear', 'no_pending_scope', 'no_open_changes',
])

export function sha256Bytes(value) {
  return createHash('sha256').update(value).digest('hex')
}

function validateRelPath(value, where, errors) {
  if (typeof value !== 'string' || value.trim() === '') { errors.push(`${where}: path is required`); return }
  if (path.isAbsolute(value)) { errors.push(`${where}: path must be relative`); return }
  if (path.normalize(value).split(/[\\/]/).includes('..')) errors.push(`${where}: path may not escape the project root`)
}

export function validateRuleSet(rules) {
  const errors = []
  if (rules === null || typeof rules !== 'object' || Array.isArray(rules)) return ['rule set must be a JSON object']
  if (rules.version !== 1) errors.push('version must be 1')
  if (!Array.isArray(rules.gates) || rules.gates.length === 0) errors.push('gates must be a non-empty array')
  const ids = new Set()
  for (const gate of rules.gates ?? []) {
    if (gate === null || typeof gate !== 'object') { errors.push('gate must be an object'); continue }
    const where = gate.id ?? '?'
    if (typeof gate.id !== 'string' || !/^[A-Za-z0-9_.-]+$/.test(gate.id)) errors.push('gate.id must be [A-Za-z0-9_.-]+')
    else if (ids.has(gate.id)) errors.push(`duplicate gate id: ${gate.id}`)
    else ids.add(gate.id)
    if (typeof gate.stage !== 'string' || gate.stage.trim() === '') errors.push(`${where}: stage required`)
    if (typeof gate.title !== 'string' || gate.title.trim() === '') errors.push(`${where}: title required`)
    if (gate.type !== undefined && !GATE_TYPES.has(gate.type)) errors.push(`${where}: unsupported gate.type ${gate.type}`)
    if (!Array.isArray(gate.checks)) { errors.push(`${where}: checks must be an array`); continue }
    if (gate.checks.length === 0 && gate.requiresSignoff !== true) errors.push(`${where}: checks may be empty only for a signoff gate`)
    if (gate.requiresSignoff !== undefined && typeof gate.requiresSignoff !== 'boolean') errors.push(`${where}: requiresSignoff must be boolean`)
    for (const check of gate.checks) {
      if (check === null || typeof check !== 'object' || typeof check.kind !== 'string') { errors.push(`${where}: check.kind required`); continue }
      if (!CHECK_KINDS.has(check.kind)) { errors.push(`${where}: unsupported check kind ${check.kind}`); continue }
      const w = `${where}/${check.kind}`
      if (['file_nonempty', 'markdown_sections', 'file_exists', 'text_contains', 'json_array_min'].includes(check.kind)) validateRelPath(check.path, w, errors)
      if (check.kind === 'markdown_sections' && (!Array.isArray(check.sections) || check.sections.length === 0 || check.sections.some((s) => typeof s !== 'string' || s.trim() === ''))) errors.push(`${w}: needs non-empty sections`)
      if (check.kind === 'text_contains' && (!Array.isArray(check.terms) || check.terms.length === 0 || check.terms.some((s) => typeof s !== 'string' || s.trim() === ''))) errors.push(`${w}: needs non-empty terms`)
      if (check.kind === 'json_array_min') {
        if (typeof check.jsonPath !== 'string' || check.jsonPath.trim() === '') errors.push(`${w}: jsonPath required`)
        if (!Number.isInteger(check.min) || check.min < 0) errors.push(`${w}: min must be a non-negative integer`)
      }
      if (check.kind === 'board_gates_pass' && (!Array.isArray(check.gates) || check.gates.length === 0 || check.gates.some((s) => typeof s !== 'string' || s.trim() === ''))) errors.push(`${w}: gates must be non-empty strings`)
      if (check.kind === 'assets_clear' && check.attributionFile !== undefined) validateRelPath(check.attributionFile, `${w}/attributionFile`, errors)
    }
  }
  return errors
}

export async function loadRuleSet(file) {
  const raw = await readFile(file)
  let rules
  try { rules = JSON.parse(raw.toString('utf8')) } catch { throw new Error(`rule set is not valid JSON: ${file}`) }
  const errors = validateRuleSet(rules)
  if (errors.length > 0) throw new Error(`invalid rule set ${file}: ${errors.join('; ')}`)
  return { rules, sha256: sha256Bytes(raw), path: file }
}

function projectPath(root, rel) {
  const full = path.resolve(root, rel)
  const r = path.relative(path.resolve(root), full)
  if (r === '' || r.startsWith('..') || path.isAbsolute(r)) throw new Error(`path escapes project root: ${rel}`)
  return full
}

async function readText(root, rel) {
  const full = projectPath(root, rel)
  try {
    const info = await stat(full)
    if (!info.isFile()) return { ok: false, code: 'NOT_A_FILE' }
    return { ok: true, text: await readFile(full, 'utf8') }
  } catch (error) {
    if (error?.code === 'ENOENT') return { ok: false, code: 'MISSING' }
    return { ok: false, code: 'READ_ERROR', message: String(error?.message ?? error) }
  }
}

export function markdownHeadings(text) {
  const headings = []
  for (const line of text.split(/\r?\n/)) {
    const m = /^#{1,6}\s+(.+?)\s*#*\s*$/.exec(line)
    if (m) headings.push(m[1].trim())
  }
  return headings
}

function pathValue(object, dotted) {
  let current = object
  for (const key of String(dotted).split('.').filter(Boolean)) {
    if (current === null || current === undefined) return undefined
    current = current[key]
  }
  return current
}

async function readBoard(root) {
  const file = path.join(root, 'production', 'evidence', 'board.json')
  try {
    const text = await readFile(file, 'utf8')
    try { return { ok: true, value: JSON.parse(text) } } catch { return { ok: false, code: 'BOARD_INVALID' } }
  } catch (error) {
    if (error?.code === 'ENOENT') return { ok: false, code: 'BOARD_MISSING' }
    return { ok: false, code: 'BOARD_READ_ERROR' }
  }
}

async function readAssetIndex(root) {
  const file = path.join(root, '.studio', 'assets-index.jsonl')
  let text
  try { text = await readFile(file, 'utf8') } catch (error) {
    if (error?.code === 'ENOENT') return { ok: false, code: 'ASSET_INDEX_MISSING' }
    return { ok: false, code: 'ASSET_INDEX_READ_ERROR' }
  }
  const assets = []
  const invalidLines = []
  for (const [i, line] of text.split(/\r?\n/).entries()) {
    if (!line.trim()) continue
    try {
      const item = JSON.parse(line)
      if (item && typeof item === 'object' && !Array.isArray(item)) assets.push(item)
      else invalidLines.push(i + 1)
    } catch { invalidLines.push(i + 1) }
  }
  return { ok: true, assets, invalidLines }
}

// A check may return ok:true (pass), false (fail) or null (evidence missing /
// check could not be evaluated). The third state is what makes a real
// UNEVALUATED verdict possible instead of turning missing proof into FAIL.
export async function runCheck(root, check) {
  if (check.kind === 'file_nonempty') {
    const got = await readText(root, check.path)
    if (!got.ok) return { kind: check.kind, path: check.path, ok: false, reason: got.code }
    const min = Number.isInteger(check.minChars) && check.minChars >= 0 ? check.minChars : 1
    const length = got.text.trim().length
    return { kind: check.kind, path: check.path, ok: length >= min, reason: length >= min ? 'OK' : 'TOO_SHORT', detail: { trimmedChars: length, minChars: min, sha256: sha256Bytes(Buffer.from(got.text, 'utf8')) } }
  }
  if (check.kind === 'markdown_sections') {
    const got = await readText(root, check.path)
    if (!got.ok) return { kind: check.kind, path: check.path, ok: false, reason: got.code }
    const headings = markdownHeadings(got.text)
    const missing = check.sections.filter((wanted) => !headings.some((h) => h.includes(wanted)))
    return { kind: check.kind, path: check.path, ok: missing.length === 0, reason: missing.length === 0 ? 'OK' : 'MISSING_SECTIONS', detail: { missing, headings, sha256: sha256Bytes(Buffer.from(got.text, 'utf8')) } }
  }
  if (check.kind === 'file_exists') {
    const full = projectPath(root, check.path)
    const s = await stat(full).catch(() => null)
    const ok = !!s?.isFile()
    return { kind: check.kind, path: check.path, ok, reason: ok ? 'OK' : 'MISSING' }
  }
  if (check.kind === 'text_contains') {
    const got = await readText(root, check.path)
    if (!got.ok) return { kind: check.kind, path: check.path, ok: false, reason: got.code }
    const hay = check.caseSensitive === true ? got.text : got.text.toLowerCase()
    const missing = check.terms.filter((term) => !hay.includes(check.caseSensitive === true ? term : term.toLowerCase()))
    return { kind: check.kind, path: check.path, ok: missing.length === 0, reason: missing.length === 0 ? 'OK' : 'MISSING_TERMS', detail: { missing } }
  }
  if (check.kind === 'json_array_min') {
    const got = await readText(root, check.path)
    if (!got.ok) return { kind: check.kind, path: check.path, ok: false, reason: got.code }
    let data
    try { data = JSON.parse(got.text) } catch { return { kind: check.kind, path: check.path, ok: false, reason: 'INVALID_JSON' } }
    const value = pathValue(data, check.jsonPath)
    const isArray = Array.isArray(value)
    return { kind: check.kind, path: check.path, ok: isArray && value.length >= check.min, reason: isArray ? (value.length >= check.min ? 'OK' : 'TOO_FEW_ITEMS') : 'NOT_AN_ARRAY', detail: { jsonPath: check.jsonPath, count: isArray ? value.length : null, min: check.min, sha256: sha256Bytes(Buffer.from(got.text, 'utf8')) } }
  }
  if (check.kind === 'board_gates_pass') {
    const board = await readBoard(root)
    if (!board.ok) return { kind: check.kind, ok: null, reason: board.code, detail: { gates: check.gates } }
    const statuses = Object.fromEntries(check.gates.map((g) => [g, board.value?.gates?.[g]?.status ?? 'MISSING']))
    const anyFail = Object.values(statuses).some((s) => s === 'FAIL')
    const allPass = Object.values(statuses).every((s) => s === 'PASS')
    return { kind: check.kind, ok: anyFail ? false : allPass ? true : null, reason: anyFail ? 'BOARD_GATE_FAIL' : allPass ? 'OK' : 'BOARD_EVIDENCE_MISSING', detail: { statuses, required: check.gates } }
  }
  if (check.kind === 'assets_clear') {
    const idx = await readAssetIndex(root)
    if (!idx.ok) return { kind: check.kind, ok: null, reason: idx.code }
    const entries = idx.assets
    const placeholder = entries.filter((e) => e.placeholder === true || e.isPlaceholder === true || e.lifecycle === 'placeholder')
    const missingLicense = check.requireLicense === false ? [] : entries.filter((e) => typeof e.license !== 'string' || e.license.trim() === '')
    const attributionEntries = entries.filter((e) => e.attributionRequired === true || (typeof e.license === 'string' && /attribution_required/i.test(e.license)))
    let attributionMissing = []
    if (check.attributionFile && attributionEntries.length > 0) {
      const got = await readText(root, check.attributionFile)
      if (!got.ok) attributionMissing = attributionEntries.map((e) => ({ id: e.id ?? null, reason: got.code }))
      else attributionMissing = attributionEntries.filter((e) => {
        const text = got.text.toLowerCase()
        const candidates = [e.attribution, e.author, e.id].filter((v) => typeof v === 'string' && v.trim() !== '').map((v) => v.toLowerCase())
        return candidates.length === 0 || !candidates.some((c) => text.includes(c))
      }).map((e) => ({ id: e.id ?? null, reason: 'ATTRIBUTION_MISSING' }))
    }
    const ok = idx.invalidLines.length === 0 && placeholder.length === 0 && missingLicense.length === 0 && attributionMissing.length === 0
    return { kind: check.kind, ok, reason: ok ? 'OK' : (placeholder.length ? 'PLACEHOLDER_PRESENT' : missingLicense.length ? 'MISSING_LICENSE' : attributionMissing.length ? 'ATTRIBUTION_MISSING' : 'INVALID_INDEX_LINES'), detail: { total: entries.length, placeholders: placeholder.map((e) => e.id ?? null), missingLicense: missingLicense.map((e) => e.id ?? null), attributionMissing, invalidLines: idx.invalidLines } }
  }
  if (check.kind === 'no_pending_scope') {
    try {
      const doc = JSON.parse(await readFile(path.join(root, '.studio', 'scope.json'), 'utf8'))
      const pending = (doc.changes ?? []).filter((c) => c.status === 'pending_user_decision').length
      return { kind: check.kind, ok: pending === 0, reason: pending === 0 ? 'OK' : 'PENDING_SCOPE_CHANGES', detail: { pending } }
    } catch (error) { if (error?.code === 'ENOENT') return { kind: check.kind, ok: true, reason: 'NO_SCOPE_LEDGER' }; return { kind: check.kind, ok: false, reason: 'SCOPE_LEDGER_INVALID' } }
  }
  if (check.kind === 'no_open_changes') {
    const dir = path.join(root, '.studio', 'changes')
    let dirents
    try { dirents = await readdir(dir, { withFileTypes: true }) } catch (error) { if (error?.code === 'ENOENT') return { kind: check.kind, ok: true, reason: 'NO_CHANGES_DIR' }; return { kind: check.kind, ok: false, reason: 'CHANGES_DIR_ERROR' } }
    const open = []
    for (const d of dirents) {
      if (!d.isDirectory()) continue
      try { const m = JSON.parse(await readFile(path.join(dir, d.name, 'manifest.json'), 'utf8')); if (m.status === 'open') open.push(m.editId ?? d.name) } catch { /* ignore unreadable debris */ }
    }
    return { kind: check.kind, ok: open.length === 0, reason: open.length === 0 ? 'OK' : 'OPEN_CHANGES', detail: { open } }
  }
  return { kind: check.kind ?? 'unknown', ok: false, reason: 'UNSUPPORTED_CHECK' }
}

export function makeRunId(now = new Date()) {
  const p = (n, w = 2) => String(n).padStart(w, '0')
  return `run-${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}${p(now.getSeconds())}-${randomBytes(3).toString('hex')}`
}

export function overallStatus(gates) {
  if (!Array.isArray(gates) || gates.length === 0) return 'UNEVALUATED'
  if (gates.some((g) => g.status === 'FAIL')) return 'FAIL'
  if (gates.some((g) => g.status === 'UNEVALUATED')) return 'UNEVALUATED'
  if (gates.some((g) => g.status === 'CONCERNS')) return 'CONCERNS'
  return 'PASS'
}

/**
 * Evaluate all gates. Checks are computed first (true/false/null). A gate fails
 * when any check is false; it is UNEVALUATED while some check is null or a
 * required signoff is missing/stale; a valid CONCERNS signoff yields CONCERNS.
 * signoffs is an optional plain object: { [gateId]: signoffRecord }.
 */
export async function evaluateRuleSet({ root, ruleSet, ruleSetSha256 = null, signoffs = {}, now = new Date() }) {
  const rules = ruleSet.rules ?? ruleSet
  const errors = validateRuleSet(rules)
  if (errors.length > 0) throw new Error(`invalid rule set: ${errors.join('; ')}`)
  const startedAt = now.toISOString()
  const results = []
  for (const gate of rules.gates) {
    const checks = []
    for (const check of gate.checks) checks.push(await runCheck(root, check))
    const anyFalse = checks.some((c) => c.ok === false)
    const allTrue = checks.every((c) => c.ok === true)
    let status = anyFalse ? 'FAIL' : allTrue && checks.length > 0 ? 'PASS' : checks.length === 0 && gate.requiresSignoff === true && !anyFalse ? 'UNEVALUATED' : 'UNEVALUATED'
    let signoff = null
    let signoffState = null
    const record = signoffs?.[gate.id]
    if (record) {
      const hashOk = ruleSetSha256 === null || record.ruleSetSha256 === ruleSetSha256
      if (!hashOk) signoffState = 'STALE_RULES'
      else if (record.decision === 'concerns' && record.bet && record.rollbackCost && record.recheckAt) signoffState = 'VALID_CONCERNS'
      else if (record.decision === 'pass') signoffState = 'VALID_PASS'
      else signoffState = 'INVALID_SIGNOFF'
      if (signoffState === 'VALID_CONCERNS' || signoffState === 'VALID_PASS') signoff = record
    }
    if (gate.requiresSignoff === true) {
      if (!anyFalse) {
        if (signoffState === 'VALID_PASS') status = 'PASS'
        else if (signoffState === 'VALID_CONCERNS') status = 'CONCERNS'
        else status = 'UNEVALUATED'
      }
    }
    const result = { id: gate.id, stage: gate.stage, title: gate.title, status, checks }
    if (gate.requiresSignoff === true) result.requiresSignoff = true
    if (signoffState !== null) result.signoffState = signoffState
    if (signoffState === 'VALID_CONCERNS' && signoff) result.concerns = { bet: signoff.bet, rollbackCost: signoff.rollbackCost, recheckAt: signoff.recheckAt, userQuote: signoff.userQuote ?? '', signedAt: signoff.signedAt ?? null }
    else if (signoffState === 'VALID_PASS' && signoff) result.signoff = { userQuote: signoff.userQuote ?? '', signedAt: signoff.signedAt ?? null }
    results.push(result)
  }
  return {
    schema: REPORT_SCHEMA,
    runId: makeRunId(now),
    startedAt,
    finishedAt: new Date().toISOString(),
    root: path.resolve(root),
    ruleSetSha256,
    ruleVersion: rules.version,
    overall: overallStatus(results),
    gates: results,
  }
}

export async function writeReport(projectRoot, report) {
  const dir = path.join(projectRoot, '.studio', 'runs', report.runId)
  await mkdir(dir, { recursive: true })
  const file = path.join(dir, 'report.json')
  await writeFile(file, JSON.stringify(report, null, 2) + '\n', 'utf8')
  return file
}
