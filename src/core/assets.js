// Asset index / license ledger for dsh-GameAgentStudio.
// Stored as JSON Lines at <projectRoot>/.studio/assets-index.jsonl so each
// asset is a small reviewable row; nothing is downloaded or license-guessed.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { readJsonOr, stringList } from './paths.js'

export function assetsFile(root) {
  return path.join(root, '.studio', 'assets-index.jsonl')
}

export async function readAssetLedger(root) {
  let text
  try { text = await readFile(assetsFile(root), 'utf8') } catch (error) {
    if (error?.code === 'ENOENT') return { exists: false, assets: [], invalidLines: [] }
    throw error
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
  return { exists: true, assets, invalidLines }
}

function normalizeTags(value) {
  return [...new Set(stringList(value).map((s) => s.toLowerCase()))]
}

export function assetProblems(asset) {
  const problems = []
  if (typeof asset.license !== 'string' || asset.license.trim() === '') problems.push('missing license')
  if (asset.placeholder === true || asset.isPlaceholder === true || asset.lifecycle === 'placeholder') problems.push('placeholder still in use')
  if ((asset.attributionRequired === true) && (typeof asset.attribution !== 'string' || asset.attribution.trim() === '') && (typeof asset.author !== 'string' || asset.author.trim() === '') && !asset.id) problems.push('attribution info missing')
  return problems
}

export async function registerAsset(root, input = {}) {
  const studio = await readJsonOr(path.join(root, '.studio', 'studio.json'), null)
  if (!studio) throw new Error('studio is not initialized at this project root. Call gas_init first.')
  const id = typeof input.id === 'string' ? input.id.trim() : ''
  if (!/^[A-Za-z0-9_.-]+$/.test(id)) throw new Error('id is required and may contain letters, digits, _ . - only')
  const asset = {
    id,
    path: typeof input.path === 'string' ? input.path.trim().replace(/\\/g, '/') : '',
    type: typeof input.type === 'string' && input.type.trim() ? input.type.trim() : 'unknown',
    tags: normalizeTags(input.tags),
    license: typeof input.license === 'string' ? input.license.trim() : '',
    source: typeof input.source === 'string' ? input.source.trim() : '',
    placeholder: input.placeholder === true || input.isPlaceholder === true,
    attributionRequired: input.attributionRequired === true,
    ...(input.attribution !== undefined ? { attribution: typeof input.attribution === 'string' ? input.attribution.trim() : String(input.attribution) } : {}),
    ...(input.author !== undefined ? { author: typeof input.author === 'string' ? input.author.trim() : String(input.author) } : {}),
    notes: typeof input.notes === 'string' ? input.notes.trim() : '',
    updatedAt: new Date().toISOString(),
  }
  if (asset.attributionRequired && input.attributionRequired !== true) asset.attributionRequired = true
  const ledger = await readAssetLedger(root)
  if (!ledger.exists) await mkdir(path.dirname(assetsFile(root)), { recursive: true })
  const at = ledger.assets.findIndex((a) => a.id === id)
  if (at >= 0) ledger.assets[at] = { ...ledger.assets[at], ...asset }
  else ledger.assets.push({ ...asset, createdAt: new Date().toISOString() })
  await writeFile(assetsFile(root), ledger.assets.map((a) => JSON.stringify(a)).join('\n') + (ledger.assets.length ? '\n' : ''), 'utf8')
  return { ok: true, created: at < 0, asset, total: ledger.assets.length, file: assetsFile(root), problems: assetProblems(ledger.assets[at >= 0 ? at : ledger.assets.length - 1]) }
}

export async function readAssetSummary(root, filters = {}) {
  const ledger = await readAssetLedger(root)
  const sorted = [...ledger.assets].sort((a, b) => String(a.id).localeCompare(String(b.id)))
  let matched = sorted
  if (typeof filters.type === 'string' && filters.type) matched = matched.filter((a) => a.type === filters.type)
  if (typeof filters.tag === 'string' && filters.tag) matched = matched.filter((a) => Array.isArray(a.tags) && a.tags.includes(filters.tag.toLowerCase()))
  if (filters.placeholder !== undefined) matched = matched.filter((a) => (a.placeholder === true) === (filters.placeholder === true))
  if (typeof filters.license === 'string' && filters.license) matched = matched.filter((a) => String(a.license).toLowerCase().includes(filters.license.toLowerCase()))
  const summarize = (rows) => {
    const byType = {}
    const byLicense = {}
    let placeholder = 0
    let missingLicense = 0
    let attributionRequired = 0
    let missingAttribution = 0
    for (const a of rows) {
      byType[a.type] = (byType[a.type] ?? 0) + 1
      const lic = typeof a.license === 'string' && a.license.trim() ? a.license.trim() : '(missing)'
      byLicense[lic] = (byLicense[lic] ?? 0) + 1
      if (a.placeholder === true || a.isPlaceholder === true) placeholder += 1
      if (typeof a.license !== 'string' || a.license.trim() === '') missingLicense += 1
      if (a.attributionRequired === true) { attributionRequired += 1; if (!(typeof a.attribution === 'string' && a.attribution.trim()) && !(typeof a.author === 'string' && a.author.trim()) && !(typeof a.id === 'string' && a.id.trim())) missingAttribution += 1 }
    }
    return { total: rows.length, placeholderCount: placeholder, missingLicenseCount: missingLicense, attributionRequiredCount: attributionRequired, missingAttributionCount: missingAttribution, byType, byLicense }
  }
  return {
    projectRoot: root,
    exists: ledger.exists,
    file: assetsFile(root),
    invalidLines: ledger.invalidLines,
    summary: summarize(ledger.assets),
    filter: filters,
    matched: matched.slice(0, Number.isInteger(filters.limit) ? Math.max(1, Math.min(100, filters.limit)) : 100),
    matchedCount: matched.length,
    problemAssets: sorted.filter((a) => assetProblems(a).length > 0).map((a) => ({ id: a.id, problems: assetProblems(a) })),
    note: ledger.exists ? null : 'No asset ledger yet. Register real assets with gas_asset_register; gates will report UNEVALUATED until the index exists.',
  }
}
