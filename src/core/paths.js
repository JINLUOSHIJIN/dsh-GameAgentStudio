import { createHash } from 'node:crypto'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import path from 'node:path'

/** Resolve a workspace-relative path and reject absolute/traversal escapes. */
export function normalizeProjectRelative(root, rel) {
  if (typeof rel !== 'string' || rel.trim() === '') throw new Error('path must be a non-empty relative path')
  const slashed = rel.trim().replace(/\\/g, '/')
  if (path.posix.isAbsolute(slashed) || /^[A-Za-z]:/.test(slashed)) throw new Error(`path must be relative: ${rel}`)
  const normalized = path.posix.normalize(slashed)
  if (normalized === '.' || normalized === '..' || normalized.startsWith('../')) throw new Error(`path escapes project root: ${rel}`)
  const full = path.resolve(root, normalized)
  const back = path.relative(path.resolve(root), full)
  if (back === '' || back.startsWith('..') || path.isAbsolute(back)) throw new Error(`path escapes project root: ${rel}`)
  return { rel: normalized, full }
}

export function sha256(data) {
  return createHash('sha256').update(data).digest('hex')
}

export async function sha256File(file) {
  return sha256(await readFile(file))
}

export async function readJsonOr(file, fallback = null) {
  try {
    return JSON.parse(await readFile(file, 'utf8'))
  } catch (error) {
    if (error?.code === 'ENOENT') return fallback
    throw new Error(`cannot read JSON ${file}: ${error?.message ?? error}`)
  }
}

export async function writeJson(file, value) {
  await mkdir(path.dirname(file), { recursive: true })
  await writeFile(file, JSON.stringify(value, null, 2) + '\n', 'utf8')
}

export function nowIso() {
  return new Date().toISOString()
}

export function nonEmpty(value) {
  return typeof value === 'string' && value.trim() !== ''
}

export function stringList(value) {
  if (value === undefined || value === null) return []
  if (Array.isArray(value)) return value.map((v) => String(v).trim()).filter(Boolean)
  if (typeof value === 'string') return value.split(/\r?\n|;/).map((v) => v.trim()).filter(Boolean)
  return [String(value)]
}
