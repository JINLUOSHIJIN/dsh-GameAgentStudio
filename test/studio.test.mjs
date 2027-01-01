import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import {
  initStudio, getStudio, getTeam, setTeamTier, getRoleCard, readProjectInfo,
  scopeRequest, scopeDecide, scopeList, runStudioGates, listRunSummaries, getStatus, studioFile,
} from '../src/core/studio.js'

const ONEPAGER = '# 夜港\n\n## 卖点\n一口气能打完的小体量像素冒险，每局不超过二十分钟。\n\n## 目标玩家\n喜欢短时 Roguelike 与清晰成长反馈的玩家。\n\n## 核心操作\n移动、闪避、挥砍、拾取并升级。\n\n## 首版范围\n三层地牢、五种敌人、一把基础武器与一个首领。\n'
const PILLARS = '# 玩法支柱\n\n## 支柱\n每次失败都能说清原因，下一局能立刻再试。\n\n## 反支柱\n不做需要背表格才能理解的复杂数值，也不做随机掉落导致的纯运气失败。\n如果玩家在十局后仍说不清失败原因，就说明这条支柱没有落地。\n'

async function project(extra = {}) {
  const root = await mkdtemp(path.join(tmpdir(), 'gas-studio-'))
  await writeFile(path.join(root, 'project.yaml'), 'version: 1\nproject:\n  name: 夜港\n  stage: Concept\n  genre: roguelite\n  engine: custom\nquality_gates:\n  build: required\n  logic: required\nagents:\n  pool:\n    - orchestrator\n    - verifier\n  max_concurrent: 3\n')
  for (const [rel, text] of Object.entries(extra)) {
    await mkdir(path.dirname(path.join(root, rel)), { recursive: true })
    await writeFile(path.join(root, rel), text)
  }
  return root
}

test('init is idempotent and creates project-local state files', async () => {
  const root = await project()
  assert.equal((await getStatus(root)).initialized, false)
  const first = await initStudio(root, { name: '夜港' })
  assert.equal(first.created, true)
  assert.equal((await getStudio(root)).name, '夜港')
  const again = await initStudio(root)
  assert.equal(again.created, false)
  assert.equal((await readFile(studioFile(root, 'gates.json'), 'utf8')).includes('G01'), true)
  assert.equal((await scopeList(root)).total, 0)
})

test('default document gates PASS on complete onepager/pillars, FAIL before files exist, and detect stale runs', async () => {
  const root = await project()
  await initStudio(root)
  const failed = await runStudioGates(root)
  assert.equal(failed.overall, 'FAIL')
  assert.equal(failed.gates.length, 20)
  assert.deepEqual(failed.gates.slice(0, 2).map((g) => [g.id, g.status]), [['G01', 'FAIL'], ['G02', 'FAIL']])
  assert.equal(failed.gates.find((g) => g.id === 'G20').status, 'UNEVALUATED')

  await mkdir(path.join(root, 'production'), { recursive: true })
  await writeFile(path.join(root, 'production', '00-onepager.md'), ONEPAGER)
  await writeFile(path.join(root, 'production', '01-pillars.md'), PILLARS)
  const passed = await runStudioGates(root, { gateIds: ['G01', 'G02'] })
  assert.equal(passed.overall, 'PASS')
  assert.ok(passed.runId.startsWith('run-'))
  const report = JSON.parse(await readFile(passed.reportFile, 'utf8'))
  assert.equal(report.gates[0].checks[1].detail.missing.length, 0)
  assert.equal((await listRunSummaries(root))[0].overall, 'PASS')
  const status1 = await getStatus(root)
  assert.equal(status1.gateVerdict, 'PASS')
  assert.equal(status1.gateRun.stale, false)

  const rules = JSON.parse(await readFile(studioFile(root, 'gates.json'), 'utf8'))
  rules.gates[0].title = '改过的标题'
  await writeFile(studioFile(root, 'gates.json'), JSON.stringify(rules))
  const status2 = await getStatus(root)
  assert.equal(status2.gateRun.stale, true)
  assert.ok(status2.next.some((n) => n.includes('stale')))
})

test('tier switching is declarative and never deletes project state', async () => {
  const root = await project()
  await initStudio(root)
  await mkdir(path.join(root, 'production'), { recursive: true })
  await writeFile(path.join(root, 'production', '00-onepager.md'), ONEPAGER)
  const five = await getTeam(root)
  assert.equal(five.tier, 5)
  assert.deepEqual(five.roles.map((r) => r.id), ['producer', 'creative-director', 'lead-programmer', 'art-director', 'qa-lead'])
  const twelve = await setTeamTier(root, 12, '加叙事和关卡')
  assert.equal(twelve.changed, true)
  assert.equal(twelve.added.includes('technical-director'), true)
  assert.equal((await getTeam(root)).count, 12)
  const all = await setTeamTier(root, 49, '全岗位')
  assert.equal(all.team.count, 49)
  assert.equal(new Set(all.team.roles.map((r) => r.id)).size, 49)
  assert.equal((await getStudio(root)).tierHistory.length, 2)
  assert.equal(await readFile(path.join(root, 'production', '00-onepager.md'), 'utf8'), ONEPAGER)
  const back = await setTeamTier(root, 5, '首版收窄')
  assert.equal(back.removed.includes('systems-designer'), true)
  assert.equal((await getTeam(root)).count, 5)
  assert.equal((await getStudio(root)).tier, 5)
})

test('all 49 role cards carry boundary fields; unknown roles are rejected', async () => {
  const card = getRoleCard('qa-lead')
  assert.equal(card.title, 'QA 主管')
  assert.equal(card.fullCard, true)
  assert.ok(card.owns.length > 0)
  assert.ok(card.notOwns.length > 0)
  assert.ok(card.blocksWhen)
  assert.ok(card.tone)
  assert.deepEqual(card.tiers, [5, 12, 49])
  assert.equal(getRoleCard('unity-specialist').fullCard, true)
  const root = await project()
  await initStudio(root)
  const team = await getTeam(root, 49)
  assert.equal(team.count, 49)
  for (const r of team.roles) {
    const c = getRoleCard(r.id)
    assert.equal(c.fullCard, true, r.id)
    assert.ok(c.owns.length >= 3, `${r.id} owns`)
    assert.ok(c.notOwns.length >= 1, `${r.id} notOwns`)
    assert.ok(c.blocksWhen, `${r.id} blocksWhen`)
    assert.ok(c.tone, `${r.id} tone`)
  }
  assert.throws(() => getRoleCard('not-a-role'), /unknown role/)
})

test('project.yaml summary fields are read without a full YAML dependency', async () => {
  const info = await readProjectInfo(await project())
  assert.equal(info.name, '夜港')
  assert.equal(info.stage, 'Concept')
  assert.equal(info.genre, 'roguelite')
  assert.equal(info.engine, 'custom')
  assert.deepEqual(info.agentsPool, ['orchestrator', 'verifier'])
  assert.deepEqual(info.qualityGates.map((g) => [g.name, g.level]), [['build', 'required'], ['logic', 'required']])
})

test('scope request stays pending; accept requires a quoted user decision and a tradeoff', async () => {
  const root = await project()
  await initStudio(root)
  const created = await scopeRequest(root, { title: '加一个 Boss', detail: '在第三层末尾追加 Boss。', sourceQuote: '加个 Boss', requestedBy: 'user' })
  assert.equal(created.change.id, 'SC-0001')
  assert.equal(created.change.status, 'pending_user_decision')
  assert.equal((await getStatus(root)).scope.pending, 1)
  assert.ok((await getStatus(root)).next.some((n) => n.includes('pending scope')))
  await assert.rejects(() => scopeDecide(root, { id: 'SC-0001', decision: 'accepted' }), /userQuote/)
  await assert.rejects(() => scopeDecide(root, { id: 'SC-0001', decision: 'accepted', userQuote: '首版加' }), /tradeoff/)
  const decided = await scopeDecide(root, { id: 'SC-0001', decision: 'accepted', userQuote: '可以加，但把第二层砍掉', tradeoff: 'cut_scope' })
  assert.equal(decided.change.status, 'accepted')
  assert.equal(decided.change.decision.userQuote, '可以加，但把第二层砍掉')
  await assert.rejects(() => scopeDecide(root, { id: 'SC-0001', decision: 'rejected', userQuote: '算了' }), /already decided/)
  const second = await scopeRequest(root, { title: '加联机' })
  const rejected = await scopeDecide(root, { id: second.change.id, decision: 'rejected', userQuote: '联机放到以后', note: '首版不做' })
  assert.equal(rejected.change.status, 'rejected')
  assert.equal((await scopeList(root, { status: 'pending_user_decision' })).total, 0)
  assert.equal((await scopeList(root)).total, 2)
})

test('status reads the existing foundry crew board and review board without owning them', async () => {
  const root = await project()
  await initStudio(root)
  await mkdir(path.join(root, '.dsh', 'memory'), { recursive: true })
  await writeFile(path.join(root, '.dsh', 'memory', 'crew-board.json'), JSON.stringify({ goal: '做原型', maxSlots: 4, tasks: [
    { id: 'T1', status: 'done', dependsOn: [] },
    { id: 'T2', status: 'pending', dependsOn: ['T1'] },
    { id: 'T3', status: 'pending', dependsOn: ['T2'] },
  ] }))
  await mkdir(path.join(root, 'production', 'evidence'), { recursive: true })
  await writeFile(path.join(root, 'production', 'evidence', 'board.json'), JSON.stringify({ verdict: 'FAIL', evaluatedAt: '2026-12-29T12:00:00.000Z', required: ['build'], gates: { build: { required: true, status: 'PASS', evidenceCount: 1 } } }))
  const status = await getStatus(root)
  assert.deepEqual(status.crewBoard.counts, { done: 1, pending: 2 })
  assert.deepEqual(status.crewBoard.ready, ['T2'])
  assert.equal(status.reviewBoard.verdict, 'FAIL')
  assert.ok(status.next.some((n) => n.includes('Foundry review board')))
})
