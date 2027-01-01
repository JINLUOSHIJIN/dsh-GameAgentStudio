// Loopback JSON routes for the GameAgentStudio Web panel.
// Read-only overview plus a few explicit user-initiated write actions (init / gate-run / team-set).
import path from 'node:path'
import { getStatus, initStudio, runStudioGates, gateCatalog, setTeamTier, getTeam, upgradeGates } from './core/studio.js'
import { getPlaybook } from './core/playbook.js'
import { readAssetSummary } from './core/assets.js'

export const ROUTE_PREFIX = '/__game-agent-studio'
const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]'])

function sendJson(response, status, value) {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' })
  response.end(JSON.stringify(value))
}

function loopbackAuthority(authority) {
  try {
    const parsed = new URL(`http://${authority}`)
    if (!LOOPBACK.has(parsed.hostname.toLowerCase())) return null
    return `loopback:${parsed.port === '' ? '80' : parsed.port}`
  } catch { return null }
}

function isSameOrigin(request) {
  const host = request.headers.host
  const hostKey = host === undefined ? null : loopbackAuthority(host)
  if (hostKey === null) return false
  const origin = request.headers.origin
  if (origin === undefined || origin === '') return true
  try {
    const url = new URL(origin)
    if (url.protocol === 'dsh-app:') return true
    return loopbackAuthority(url.host) === hostKey
  } catch { return false }
}

async function readJsonBody(request) {
  const chunks = []
  let size = 0
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += buffer.length
    if (size > 64 * 1024) { const e = new Error('body too large'); e.code = 'BODY_TOO_LARGE'; throw e }
    chunks.push(buffer)
  }
  if (chunks.length === 0) return {}
  const text = Buffer.concat(chunks).toString('utf8').trim()
  if (text === '') return {}
  try { const value = JSON.parse(text); if (value && typeof value === 'object' && !Array.isArray(value)) return value; throw new Error('not object') } catch { const e = new Error('invalid JSON body'); e.code = 'BAD_JSON'; throw e }
}

function projectRootOf(request, body = null) {
  if (body && typeof body.projectRoot === 'string' && body.projectRoot.trim() !== '') return path.resolve(body.projectRoot.trim())
  const url = new URL(request.url ?? '/', 'http://127.0.0.1')
  const raw = url.searchParams.get('projectRoot')
  if (typeof raw === 'string' && raw.trim() !== '') return path.resolve(raw.trim())
  throw new Error('projectRoot is required (pass ?projectRoot=... or include it in the JSON body)')
}

async function overview(ctx, root) {
  const status = await getStatus(root)
  const out = { ok: true, projectRoot: root, status }
  if (status.initialized) {
    out.catalog = await gateCatalog(root)
    out.playbook = await getPlaybook(root)
    out.assets = await readAssetSummary(root)
    out.team = await getTeam(root)
  }
  const wd = ctx.get?.('workingDirectory')
  if (wd && typeof wd.defaultDirectory === 'string') out.defaultDirectory = wd.defaultDirectory
  return out
}

export function registerStudioRoutes(ctx) {
  const disposers = []
  const register = (suffix, handler) => {
    const dispose = ctx.webServer.register({
      kind: 'exact',
      path: `${ROUTE_PREFIX}${suffix}`,
      handler: async (request, response) => {
        if (!isSameOrigin(request)) { sendJson(response, 403, { ok: false, error: { code: 'FORBIDDEN', message: 'only the local DSH page may call this route' } }); return }
        try {
          const url = new URL(request.url ?? '/', 'http://127.0.0.1')
          if (suffix === '/overview' || suffix === '/workspaces') {
            if (request.method !== 'GET') { sendJson(response, 405, { ok: false, error: { code: 'METHOD_NOT_ALLOWED' } }); return }
            if (suffix === '/workspaces') {
              const registry = ctx.get?.('workspaceRegistry')
              let list = []
              try { if (registry && typeof registry.list === 'function') list = registry.list() } catch { /* optional */ }
              const workspaces = (Array.isArray(list) ? list : []).map((w) => ({ id: w.id, title: w.title, path: w.path, sessionCount: Array.isArray(w.sessionIds) ? w.sessionIds.length : undefined })).filter((w) => typeof w.path === 'string' && w.path !== '')
              const wd = ctx.get?.('workingDirectory')
              sendJson(response, 200, { ok: true, workspaces, defaultDirectory: typeof wd?.defaultDirectory === 'string' ? wd.defaultDirectory : null })
              return
            }
            const root = projectRootOf(request)
            sendJson(response, 200, await overview(ctx, root))
            return
          }
          if (request.method !== 'POST') { sendJson(response, 405, { ok: false, error: { code: 'METHOD_NOT_ALLOWED' } }); return }
          const body = await readJsonBody(request)
          const root = projectRootOf(request, body)
          if (suffix === '/init') {
            const result = await initStudio(root, { name: body.name })
            sendJson(response, 200, { ok: true, result, overview: await overview(ctx, root) })
          } else if (suffix === '/gate-run') {
            const result = await runStudioGates(root, { gateIds: body.gateIds, stage: body.stage })
            sendJson(response, 200, { ok: true, result, overview: await overview(ctx, root) })
          } else if (suffix === '/team-set') {
            const result = await setTeamTier(root, body.tier, body.reason ?? 'Web panel')
            sendJson(response, 200, { ok: true, result, overview: await overview(ctx, root) })
          } else if (suffix === '/upgrade') {
            const result = await upgradeGates(root)
            sendJson(response, 200, { ok: true, result, overview: await overview(ctx, root) })
          } else {
            sendJson(response, 404, { ok: false, error: { code: 'NOT_FOUND' } })
          }
        } catch (error) {
          const code = error?.code === 'BAD_JSON' ? 400 : 500
          sendJson(response, code, { ok: false, error: { code: error?.code ?? 'INTERNAL', message: String(error?.message ?? error).slice(0, 500) } })
        }
      },
    })
    disposers.push(dispose)
  }
  for (const suffix of ['/workspaces', '/overview', '/init', '/gate-run', '/team-set', '/upgrade']) register(suffix, null)
  return () => { for (const d of disposers.reverse()) { try { d() } catch { /* best effort */ } } }
}
