// Change transactions: snapshot before touch -> commit, or restore -> hash-check -> gate recheck.
import { randomBytes } from 'node:crypto'
import { copyFile, mkdir, readdir, rm, stat } from 'node:fs/promises'
import path from 'node:path'
import { evaluateRuleSet, loadRuleSet, writeReport, overallStatus } from './gates.js'
import { normalizeProjectRelative, nowIso, readJsonOr, sha256File, stringList, writeJson } from './paths.js'

const FORBIDDEN = new Set(['.git', '.studio', 'node_modules'])

function assertSafeEditable(root, rel) {
  const n = normalizeProjectRelative(root, rel)
  if (FORBIDDEN.has(n.rel.split('/')[0])) throw new Error(`refusing to snapshot managed/internal path: ${rel}`)
  return n
}

async function fileInfo(full) {
  try {
    const s = await stat(full)
    if (!s.isFile()) throw new Error(`not a regular file: ${full}`)
    return { exists: true, size: s.size, sha256: await sha256File(full) }
  } catch (error) {
    if (error?.code === 'ENOENT') return { exists: false, size: 0, sha256: null }
    throw error
  }
}

function makeEditId(now = new Date()) {
  const stamp = now.toISOString().replace(/[-:T]/g, '').slice(0, 14)
  return `edit-${stamp}-${randomBytes(3).toString('hex')}`
}

export function changeDir(root, editId) {
  if (!/^[A-Za-z0-9_-]+$/.test(editId)) throw new Error(`invalid editId: ${editId}`)
  return path.join(root, '.studio', 'changes', editId)
}

export async function getChange(root, editId) {
  const manifestFile = path.join(changeDir(root, editId), 'manifest.json')
  const manifest = await readJsonOr(manifestFile, null)
  if (!manifest) throw new Error(`unknown change id: ${editId}`)
  return { manifest, manifestFile }
}

export async function listChanges(root) {
  const dir = path.join(root, '.studio', 'changes')
  let dirents
  try { dirents = await readdir(dir, { withFileTypes: true }) } catch (error) { if (error?.code === 'ENOENT') return []; throw error }
  const out = []
  for (const d of dirents) {
    if (!d.isDirectory()) continue
    const manifest = await readJsonOr(path.join(dir, d.name, 'manifest.json'), null)
    if (manifest) out.push(manifest)
  }
  out.sort((a, b) => String(b.updatedAt ?? '').localeCompare(String(a.updatedAt ?? '')))
  return out
}

export async function beginChange(root, input = {}) {
  await import('./studio.js').then((m) => m.getStudio(root)) // error early when gas_init was not called
  const intent = typeof input.intent === 'string' ? input.intent.trim() : ''
  if (!intent) throw new Error('intent is required: what single change is this edit for?')
  const files = stringList(input.files)
  if (files.length === 0) throw new Error('files must list at least one workspace-relative path that will be edited')
  const safeFiles = []
  const seen = new Set()
  for (const rel of files) {
    const n = assertSafeEditable(root, rel)
    if (seen.has(n.rel)) continue
    seen.add(n.rel)
    safeFiles.push(n)
  }
  const existing = await listChanges(root)
  for (const other of existing.filter((c) => c.status === 'open')) {
    const clash = other.files.map((f) => f.path).filter((p) => seen.has(p))
    if (clash.length > 0) throw new Error(`open change ${other.editId} already touches ${clash.join(', ')}; commit or rollback it first`)
  }
  let baselineRunId = typeof input.baselineRunId === 'string' && input.baselineRunId.trim() ? input.baselineRunId.trim() : null
  if (baselineRunId) {
    if (!/^[A-Za-z0-9_.-]+$/.test(baselineRunId)) throw new Error('baselineRunId has invalid characters')
    const baselineFile = path.join(root, '.studio', 'runs', baselineRunId, 'report.json')
    if (!(await stat(baselineFile).catch(() => null))?.isFile()) throw new Error(`baseline run does not exist: ${baselineRunId}`)
  }
  const editId = makeEditId()
  const dir = changeDir(root, editId)
  const man = { schema: 'gas.change.v1', editId, intent, status: 'open', createdAt: nowIso(), updatedAt: nowIso(), baselineRunId, acceptance: stringList(input.acceptance), files: [], events: [] }
  await mkdir(path.join(dir, 'files'), { recursive: true })
  for (const n of safeFiles) {
    const info = await fileInfo(n.full)
    const entry = { path: n.rel, existed: info.exists, sha256: info.sha256, size: info.size, backup: null }
    if (info.exists) {
      const backupFull = path.join(dir, 'files', ...n.rel.split('/'))
      await mkdir(path.dirname(backupFull), { recursive: true })
      await copyFile(n.full, backupFull)
      entry.backup = path.relative(dir, backupFull).replace(/\\/g, '/')
    }
    man.files.push(entry)
  }
  man.events.push({ at: man.createdAt, type: 'begin' })
  await writeJson(path.join(dir, 'manifest.json'), man)
  return {
    ok: true, editId, manifestFile: path.join(dir, 'manifest.json'), backupDir: path.join(dir, 'files'),
    baselineRunId, files: man.files.map((f) => ({ path: f.path, existed: f.existed, sha256: f.sha256, size: f.size })),
    message: 'Backup is on disk. Apply the edit now; then run your checks and gas_change_commit, or gas_change_rollback on failure.',
  }
}

export async function commitChange(root, input = {}) {
  const editId = String(input.editId ?? '')
  const { manifest, manifestFile } = await getChange(root, editId)
  if (manifest.status !== 'open') throw new Error(`${editId} is ${manifest.status}; only an open change can be committed`)
  const evidence = []
  for (const rel of stringList(input.evidence)) {
    const n = normalizeProjectRelative(root, rel)
    if (!(await stat(n.full).catch(() => null))?.isFile()) throw new Error(`evidence file does not exist: ${rel}`)
    evidence.push(n.rel)
  }
  const currentFiles = []
  for (const entry of manifest.files) {
    const n = normalizeProjectRelative(root, entry.path)
    const info = await fileInfo(n.full)
    currentFiles.push({ path: entry.path, exists: info.exists, sha256: info.sha256, changed: info.exists !== entry.existed || info.sha256 !== entry.sha256 })
  }
  manifest.status = 'committed'
  manifest.updatedAt = nowIso()
  manifest.commit = { at: manifest.updatedAt, note: typeof input.note === 'string' ? input.note.trim() : '', evidence, files: currentFiles }
  manifest.events.push({ at: manifest.updatedAt, type: 'commit' })
  await writeJson(manifestFile, manifest)
  return { ok: true, editId, status: 'committed', evidence, changedFiles: currentFiles.filter((f) => f.changed).map((f) => f.path), warning: evidence.length === 0 ? 'No evidence paths attached. Commit records the snapshot only; a PASS needs a real gate run/evidence.' : null }
}

export async function rollbackChange(root, input = {}) {
  const editId = String(input.editId ?? '')
  const { manifest, manifestFile } = await getChange(root, editId)
  if (manifest.status === 'rolled_back') {
    return { ok: true, editId, status: 'rolled_back', alreadyRolledBack: true, rollback: manifest.rollback ?? null, recheck: manifest.recheck ?? null }
  }
  const before = []
  for (const entry of manifest.files) {
    const n = normalizeProjectRelative(root, entry.path)
    if (entry.existed) {
      if (!entry.backup) throw new Error(`${editId}: manifest has no backup for ${entry.path}`)
      const backupFull = path.join(root, '.studio', 'changes', editId, ...entry.backup.split('/'))
      await mkdir(path.dirname(n.full), { recursive: true })
      await copyFile(backupFull, n.full)
    } else {
      const s = await stat(n.full).catch(() => null)
      if (s?.isDirectory()) throw new Error(`cannot remove directory during rollback: ${entry.path}`)
      await rm(n.full, { force: true })
    }
    const after = await fileInfo(n.full)
    before.push({ path: entry.path, baselineSha256: entry.sha256, afterSha256: after.sha256, exists: after.exists, matches: after.exists === entry.existed && after.sha256 === entry.sha256 })
  }
  const allMatch = before.every((f) => f.matches)
  manifest.status = allMatch ? 'rolled_back' : 'rollback_failed'
  manifest.updatedAt = nowIso()
  manifest.rollback = { at: manifest.updatedAt, allMatch, files: before }
  manifest.events.push({ at: manifest.updatedAt, type: 'rollback' })
  await writeJson(manifestFile, manifest)
  const out = { ok: allMatch, editId, status: manifest.status, files: before, rollback: manifest.rollback }
  if (allMatch && input.recheck !== false) {
    try {
      const loaded = await loadRuleSet(path.join(root, '.studio', 'gates.json'))
      let base = null
      let recheckRules = loaded.rules
      if (manifest.baselineRunId) {
        base = await readJsonOr(path.join(root, '.studio', 'runs', manifest.baselineRunId, 'report.json'), null)
        if (base && Array.isArray(base.gates) && base.gates.length > 0) {
          const ids = new Set(base.gates.map((g) => g.id))
          const subset = loaded.rules.gates.filter((g) => ids.has(g.id))
          if (subset.length > 0) recheckRules = { ...loaded.rules, gates: subset }
        }
      }
      const signoffsDoc = await readJsonOr(path.join(root, '.studio', 'signoffs.json'), null)
      const report = await evaluateRuleSet({ root, ruleSet: recheckRules, ruleSetSha256: loaded.sha256, signoffs: signoffsDoc?.signoffs ?? {} })
      const file = await writeReport(root, report)
      const failed = report.gates.filter((g) => g.status === 'FAIL').map((g) => g.id)
      const unevaluated = report.gates.filter((g) => g.status === 'UNEVALUATED').map((g) => g.id)
      manifest.recheck = { runId: report.runId, reportFile: file, overall: report.overall, failed, unevaluated, concerns: report.gates.filter((g) => g.status === 'CONCERNS').map((g) => g.id), gateIds: report.gates.map((g) => g.id) }
      if (manifest.baselineRunId) {
        if (base) {
          manifest.baselineVerdict = base.overall ?? overallStatus(base.gates ?? [])
          manifest.baselineMatches = manifest.baselineVerdict === manifest.recheck.overall
        }
      }
      manifest.updatedAt = nowIso()
      manifest.events.push({ at: manifest.updatedAt, type: 'recheck' })
      await writeJson(manifestFile, manifest)
      out.recheck = manifest.recheck
      out.baselineRunId = manifest.baselineRunId
      out.baselineMatches = manifest.baselineMatches ?? null
    } catch (error) {
      out.recheck = { error: String(error?.message ?? error) }
    }
  }
  if (!allMatch) out.message = 'Rollback did not reproduce the baseline hashes. Do not claim the previous state was restored.'
  else if (out.recheck?.overall && out.recheck.overall !== 'PASS') out.message = `Hashes match the pre-edit baseline, but the post-rollback gate recheck returned ${out.recheck.overall}. Inspect recheck.`
  else out.message = 'Files restored and hashes match the pre-edit snapshot; a fresh gate recheck was recorded. Use the new recheck runId, not the old one.'
  return out
}
