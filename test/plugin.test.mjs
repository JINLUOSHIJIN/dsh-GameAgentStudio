import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { apply, createTools } from '../index.js'

const ONEPAGER = '# 夜港\n\n## 卖点\n一口气能打完的小体量像素冒险，每局不超过二十分钟。\n\n## 目标玩家\n喜欢短时 Roguelike 与清晰成长反馈的玩家。\n\n## 核心操作\n移动、闪避、挥砍、拾取并升级。\n\n## 首版范围\n三层地牢、五种敌人、一把基础武器与一个首领。\n'
const PILLARS = '# 玩法支柱\n\n## 支柱\n每次失败都能说清原因，下一局能立刻再试。\n\n## 反支柱\n不做需要背表格才能理解的复杂数值，也不做随机掉落导致的纯运气失败。\n如果玩家在十局后仍说不清失败原因，就说明这条支柱没有落地。\n'

function fakeContext(root) {
  const tools = []
  const promptContexts = []
  const disposers = []
  const ctx = {
    tools: { register(definition) { tools.push(definition); return () => {} } },
    effect(fn) { const d = fn(); if (typeof d === 'function') disposers.push(d) },
    get(name) { return name === 'workingDirectory' ? { ensure: async () => root } : undefined },
    inject(names, callback) {
      if (names.includes('webServer')) {
        callback({
          webServer: { register() { return () => {} } },
          effect(fn) { const d = fn(); if (typeof d === 'function') disposers.push(d) },
        })
        return
      }
      callback({
        systemPrompt: { context(definition) { promptContexts.push(definition); return () => {} } },
        effect(fn) { const d = fn(); if (typeof d === 'function') disposers.push(d) },
      })
    },
  }
  return { ctx, tools, promptContexts }
}

test('apply registers the expected gas_* tool family and a prompt context', () => {
  const { ctx, tools, promptContexts } = fakeContext(tmpdir())
  apply(ctx, {})
  assert.equal(tools.length, 20)
  assert.equal(new Set(tools.map((t) => t.name)).size, 20)
  assert.ok(tools.every((t) => t.name.startsWith('gas_')))
  for (const t of tools) {
    assert.equal(t.parameters.type, 'object')
    assert.equal(t.parameters.additionalProperties, false)
    assert.equal(t.output.schema.type, 'object')
    assert.equal(typeof t.execute, 'function')
  }
  assert.equal(promptContexts.length, 1)
  assert.equal(promptContexts[0].name, 'game-agent-studio')
  assert.match(promptContexts[0].text, /gas_status/)
})

test('fake-context tool execution walks status -> init -> team -> gate -> scope -> change -> rollback', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'gas-plugin-'))
  await mkdir(path.join(root, 'production'), { recursive: true })
  await writeFile(path.join(root, 'project.yaml'), 'project:\n  name: 夜港\n  stage: Concept\n')
  const { ctx, tools } = fakeContext(root)
  apply(ctx, {})
  const call = async (name, args = {}) => {
    const t = tools.find((x) => x.name === name)
    assert.ok(t, `missing tool ${name}`)
    return await t.execute(args, { agent: {}, signal: undefined })
  }
  assert.equal((await call('gas_status')).initialized, false)
  assert.equal((await call('gas_init', { name: '夜港Demo' })).created, true)
  assert.equal((await call('gas_team')).tier, 5)
  assert.equal((await call('gas_role', { role: 'producer' })).fullCard, true)
  assert.equal((await call('gas_gates')).gates.length, 20)
  assert.equal((await call('gas_gate_run', { gateIds: ['G01', 'G02'] })).overall, 'FAIL')
  await writeFile(path.join(root, 'production', '00-onepager.md'), ONEPAGER)
  await writeFile(path.join(root, 'production', '01-pillars.md'), PILLARS)
  const baseline = await call('gas_gate_run', { gateIds: ['G01', 'G02'] })
  assert.equal(baseline.overall, 'PASS')
  const request = await call('gas_scope_request', { title: '加个 Boss', sourceQuote: '加个 Boss' })
  assert.equal(request.change.id, 'SC-0001')
  const decided = await call('gas_scope_decide', { id: 'SC-0001', decision: 'accepted', userQuote: '可以，砍掉第二层', tradeoff: 'cut_scope' })
  assert.equal(decided.change.status, 'accepted')
  assert.equal((await call('gas_team_set', { tier: 12, reason: '需要叙事与关卡' })).team.count, 12)
  const began = await call('gas_change_begin', { intent: '收窄首版范围', files: ['production/00-onepager.md'], baselineRunId: baseline.runId })
  await writeFile(path.join(root, 'production', '00-onepager.md'), '# 坏的一页纸\n')
  assert.equal((await call('gas_gate_run', { gateIds: ['G01', 'G02'] })).overall, 'FAIL')
  const rolled = await call('gas_change_rollback', { editId: began.editId })
  assert.equal(rolled.ok, true)
  assert.equal(rolled.recheck.overall, 'PASS')
  const listed = await call('gas_change_list')
  assert.equal(listed.total, 1)
  assert.equal(await readFile(path.join(root, 'production', '00-onepager.md'), 'utf8'), ONEPAGER)
  const status = await call('gas_status')
  assert.equal(status.gateVerdict, 'PASS')
  assert.equal(status.changes.open.length, 0)
})
