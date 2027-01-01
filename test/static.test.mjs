import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, access, readdir } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const json = async (rel) => JSON.parse(await readFile(path.join(root, rel), 'utf8'))

test('package manifest declares publish metadata and DSH 0.3/0.4 compatibility', async () => {
  const pkg = await json('package.json')
  assert.equal(pkg.name, 'dsh-game-agent-studio')
  assert.equal(pkg.version, '0.4.0')
  assert.equal(pkg.private, false)
  assert.equal(pkg.license, 'MIT')
  assert.equal(pkg.type, 'module')
  assert.equal(pkg.engines.dsh, '^0.3.0-rc.1 || ^0.4.0-rc.1 || ^0.4.1-alpha.1')
  assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml')
  assert.equal(pkg.dsh.client.platform, 'web')
  assert.deepEqual(pkg.dsh.client.inject, [
    '@deepseek-ai/dsh-client-ui-slots',
    '@deepseek-ai/dsh-client-locale',
    '@deepseek-ai/dsh-client-ui-conversation',
  ])
  assert.equal(pkg.publishConfig.access, 'public')
  assert.match(pkg.repository.url, /^git\+https:\/\/github\.com\/JINLUOSHIJIN\/dsh-GameAgentStudio\.git$/)
  for (const rel of ['index.js', 'client.js', 'cordis.patch.yml', 'icon.svg', 'LICENSE', 'CREDITS.md', 'README.md', 'README.en.md', 'RELEASE.md']) {
    await access(path.join(root, rel))
  }
  for (const rel of ['index.js', 'client.js', 'cordis.patch.yml', 'src', 'locale', 'icon.svg', 'README.md', 'LICENSE']) {
    assert.ok(pkg.files.includes(rel), `files should include ${rel}`)
  }
})

test('data catalog counts match the documented control plane', async () => {
  const roster = await json('src/data/roster.json')
  assert.equal(roster.schema, 'gas.roster.v1')
  assert.equal(roster.roles.length, 49)
  assert.equal(roster.tiers['5'].length, 5)
  assert.equal(roster.tiers['12'].length, 12)
  assert.equal(roster.tiers['49'].length, 49)
  assert.ok(roster.roles.every((r) => typeof r.summary === 'string' && r.summary.length > 0))
  assert.equal(roster.roles.filter((r) => r.fullCard === true).length, 49)
  assert.ok(roster.roles.every((r) => Array.isArray(r.card?.owns) && Array.isArray(r.card?.notOwns) && r.card.blocksWhen && r.card.tone))

  const playbook = await json('src/data/playbook.json')
  assert.deepEqual(playbook.counts, { stages: 7, steps: 43, gates: 20, workflows: 74 })
  assert.equal(playbook.steps.length, 43)
  assert.equal(playbook.workflows.length, 74)

  const gates = await json('src/data/gates-v2.json')
  assert.equal(gates.gates.length, 20)
  assert.equal(new Set(gates.gates.map((g) => g.id)).size, 20)
  assert.ok(gates.gates.some((g) => g.requiresSignoff === true))
})

test('client entry stays a plain ESM factory with sidebar + main registration', async () => {
  const client = await readFile(path.join(root, 'client.js'), 'utf8')
  assert.match(client, /window\.__ModuleLoader__\.load\(/)
  assert.match(client, /id: 'dsh-game-agent-studio'/)
  assert.match(client, /slots\.inject\('sidebar\.panellist'/)
  assert.match(client, /name: 'main', key: PANEL_ID/)
  assert.match(client, /inject: \['slots', 'locale'\]/)
  assert.doesNotMatch(client, /\bimport\s.+from\s/)
})

test('locale metadata is present in both languages', async () => {
  for (const [lang, title] of [['zh', '游戏团队工作台'], ['en', 'Game Agent Studio']]) {
    const locale = await json(`locale/${lang}.json`)
    assert.equal(locale['meta.title'], title)
    assert.match(locale['meta.description'], /DSH|DeepSeek Harness/)
  }
})

test('host entry exports name, tools inject and apply', async () => {
  const host = await readFile(path.join(root, 'index.js'), 'utf8')
  assert.match(host, /export const name = 'dsh-game-agent-studio'/)
  assert.match(host, /export const inject = \['tools'\]/)
  assert.match(host, /export function apply\(ctx, config = \{\}\)/)
  assert.match(host, /systemPrompt\.context\(/)
  assert.match(host, /registerStudioRoutes\(scoped\)/)
})

test('market catalog files match the published plugin and format-1 rules', async () => {
  const pkg = await json('package.json')
  const repo = 'https://github.com/JINLUOSHIJIN/dsh-GameAgentStudio'
  const icon = 'https://raw.githubusercontent.com/JINLUOSHIJIN/dsh-GameAgentStudio/main/assets/icon-180.png'

  const catalog = await json('dshmarket-catalog.json')
  assert.equal(catalog.url, repo)
  assert.deepEqual(catalog.categories.workflow, { zh: '工作流与自动化', en: 'Workflow & Automation' })
  assert.equal(catalog.count, 1)
  assert.equal(catalog.plugins.length, 1)
  const entry = catalog.plugins[0]
  assert.equal(entry.name, 'dsh-game-agent-studio')
  assert.equal(entry.owner, 'JINLUOSHIJIN')
  assert.equal(entry.url, repo)
  assert.equal(entry.category, 'workflow')
  assert.equal(entry.version, pkg.version)
  assert.equal(entry.install, 'dsh plugin --profile web add github:JINLUOSHIJIN/dsh-GameAgentStudio')
  assert.equal(entry.icon, icon)
  assert.ok(entry.description.zh.length > 20 && entry.description.en.length > 20)

  const index = await json('index.json')
  assert.equal(index.format, 1)
  assert.equal(index.metadata.categories.workflow.title.zh, '工作流与自动化')
  assert.equal(index.plugins.length, 1)
  const plugin = index.plugins[0]
  assert.equal(plugin.name, 'dsh-game-agent-studio')
  assert.equal(plugin.author, 'JINLUOSHIJIN')
  assert.equal(plugin.homepage, repo)
  assert.equal(plugin.repository.url, repo)
  assert.equal(plugin.icon, icon)
  assert.equal(plugin.metadata.category, 'workflow')
  assert.ok(plugin.metadata.keywords.includes('dshm'))
  assert.ok(plugin.versions.length >= 1)
  const version = plugin.versions.find((item) => item.version === pkg.version)
  assert.ok(version, 'index must list the current package version')
  assert.equal(version.version, pkg.version)
  assert.ok(Number.isInteger(version.publishTimestamp) && version.publishTimestamp > 1_000_000_000)
  assert.equal(version.source.type, 'git')
  assert.equal(version.source.url, repo)
  assert.match(version.source.commit, /^[0-9a-f]{40}$/)
  assert.equal(version.engines.dsh, pkg.engines.dsh)
})

test('market icon is a 180x180 RGBA PNG', async () => {
  const png = await readFile(path.join(root, 'assets/icon-180.png'))
  assert.ok(png.length > 1000, 'icon should not be empty')
  assert.deepEqual([...png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  assert.equal(png.toString('ascii', 12, 16), 'IHDR')
  assert.equal(png.readUInt32BE(16), 180)
  assert.equal(png.readUInt32BE(20), 180)
  assert.equal(png[24], 8, 'bit depth')
  assert.equal(png[25], 6, 'RGBA color type')
})

test('public tree stays clean and contains no local paths or credentials', async () => {
  const removed = [
    'logs', 'backups', 'research', 'scripts', 'tests', 'docs/VERIFICATION.md',
    'docs/STATUS.md', 'examples/night-harbor/.studio',
  ]
  for (const rel of removed) {
    await assert.rejects(access(path.join(root, rel)), undefined, `${rel} must not be published`)
  }

  // 敏感模式由片段拼接，避免测试源码本身触发扫描。
  const forbidden = [
    ['leno', 'vo'].join(''),
    ['Projects-', 'leno', 'vo'].join(''),
    ['D:', '\\', 'dsh'].join(''),
    ['D:', '/', 'dsh'].join(''),
    ['dsh-', 'game-dev'].join(''),
    ['79d3', '382a'].join(''),
    ['C:', '\\', 'Users', '\\'].join(''),
    ['ghp', '_'].join(''),
    ['github_pat', '_'].join(''),
    ['token', '='].join(''),
    ['127.0.0.1', ':3'].join(''),
    ['file:///', '/'].join(''),
  ]
  const textExt = new Set(['.js', '.mjs', '.json', '.md', '.yml', '.yaml', '.txt', '.svg'])
  const files = []
  const walk = async (dir) => {
    for (const item of await readdir(dir, { withFileTypes: true })) {
      if (item.name === '.git' || item.name === 'node_modules') continue
      const full = path.join(dir, item.name)
      if (item.isDirectory()) await walk(full)
      else if (textExt.has(path.extname(item.name)) || path.basename(item.name) === 'LICENSE') files.push(full)
    }
  }
  await walk(root)
  assert.ok(files.length >= 20)
  for (const full of files) {
    const text = await readFile(full, 'utf8')
    for (const needle of forbidden) {
      assert.ok(!text.includes(needle), `${path.relative(root, full)} contains a private marker`)
    }
  }
})
