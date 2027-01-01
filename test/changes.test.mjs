import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, readFile, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { initStudio, runStudioGates, getStatus, studioFile } from '../src/core/studio.js'
import { beginChange, commitChange, rollbackChange, listChanges } from '../src/core/changes.js'

const ONEPAGER = '# 夜港\n\n## 卖点\n一口气能打完的小体量像素冒险，每局不超过二十分钟。\n\n## 目标玩家\n喜欢短时 Roguelike 与清晰成长反馈的玩家。\n\n## 核心操作\n移动、闪避、挥砍、拾取并升级。\n\n## 首版范围\n三层地牢、五种敌人、一把基础武器与一个首领。\n'
const PILLARS = '# 玩法支柱\n\n## 支柱\n每次失败都能说清原因，下一局能立刻再试。\n\n## 反支柱\n不做需要背表格才能理解的复杂数值，也不做随机掉落导致的纯运气失败。\n如果玩家在十局后仍说不清失败原因，就说明这条支柱没有落地。\n'

async function readyProject() {
  const root = await mkdtemp(path.join(tmpdir(), 'gas-change-'))
  await mkdir(path.join(root, 'production'), { recursive: true })
  await writeFile(path.join(root, 'production', '00-onepager.md'), ONEPAGER)
  await writeFile(path.join(root, 'production', '01-pillars.md'), PILLARS)
  await initStudio(root)
  const baseline = await runStudioGates(root, { gateIds: ['G01', 'G02'] })
  assert.equal(baseline.overall, 'PASS')
  return { root, baseline }
}

test('begin snapshots the file before edit; rollback restores hashes and produces a fresh passing recheck run', async () => {
  const { root, baseline } = await readyProject()
  const began = await beginChange(root, { intent: '改首版范围', files: ['production/00-onepager.md'], baselineRunId: baseline.runId })
  assert.equal(began.ok, true)
  assert.ok(began.editId.startsWith('edit-'))
  assert.equal(began.files[0].sha256.length, 64)
  const edited = ONEPAGER.replace('三层地牢', '两层地牢')
  await writeFile(path.join(root, 'production', '00-onepager.md'), edited)
  const broken = await runStudioGates(root, { gateIds: ['G01', 'G02'] })
  assert.equal(broken.overall, 'PASS') // content still structurally complete
  const rolled = await rollbackChange(root, { editId: began.editId })
  assert.equal(rolled.ok, true)
  assert.equal(rolled.status, 'rolled_back')
  assert.equal(rolled.files[0].matches, true)
  assert.equal(await readFile(path.join(root, 'production', '00-onepager.md'), 'utf8'), ONEPAGER)
  assert.equal(rolled.recheck.overall, 'PASS')
  assert.notEqual(rolled.recheck.runId, baseline.runId)
  assert.equal(rolled.baselineMatches, true)
  const after = await getStatus(root)
  assert.ok(after.changes.recent.some((c) => c.editId === began.editId && c.status === 'rolled_back'))
  const again = await rollbackChange(root, { editId: began.editId })
  assert.equal(again.alreadyRolledBack, true)
})

test('failed structural check then rollback recheck restores the baseline PASS', async () => {
  const { root, baseline } = await readyProject()
  const began = await beginChange(root, { intent: '故意写坏一页纸', files: ['production/00-onepager.md'], baselineRunId: baseline.runId })
  await writeFile(path.join(root, 'production', '00-onepager.md'), '# 只有一个标题\n')
  const failed = await runStudioGates(root, { gateIds: ['G01', 'G02'] })
  assert.equal(failed.overall, 'FAIL')
  const rolled = await rollbackChange(root, { editId: began.editId })
  assert.equal(rolled.ok, true)
  assert.equal(rolled.recheck.overall, 'PASS')
  assert.equal(rolled.baselineMatches, true)
  assert.deepEqual((await listChanges(root))[0].files.map((f) => f.path), ['production/00-onepager.md'])
})

test('commit marks accepted state and keeps evidence pointers; later rollback still restores pre-edit baseline', async () => {
  const { root, baseline } = await readyProject()
  const began = await beginChange(root, { intent: '补充目标玩家', files: ['production/00-onepager.md'], baselineRunId: baseline.runId })
  await writeFile(path.join(root, 'production', '00-onepager.md'), ONEPAGER.replace('清晰成长反馈的玩家', '清晰成长反馈与轻量构筑的玩家'))
  const run = await runStudioGates(root, { gateIds: ['G01', 'G02'] })
  const committed = await commitChange(root, { editId: began.editId, evidence: [path.relative(root, run.reportFile).replace(/\\/g, '/')], note: '结构门禁通过' })
  assert.equal(committed.status, 'committed')
  assert.equal(committed.warning, null)
  assert.ok(committed.changedFiles.includes('production/00-onepager.md'))
  await assert.rejects(() => commitChange(root, { editId: began.editId }), /only an open change/)
  const rolled = await rollbackChange(root, { editId: began.editId })
  assert.equal(rolled.ok, true)
  assert.equal(await readFile(path.join(root, 'production', '00-onepager.md'), 'utf8'), ONEPAGER)
})

test('new files are removed on rollback; path escapes, internal paths and overlapping open edits are rejected', async () => {
  const { root } = await readyProject()
  const began = await beginChange(root, { intent: '新建脚本', files: ['src/new-script.mjs'] })
  assert.equal(began.files[0].existed, false)
  await mkdir(path.join(root, 'src'), { recursive: true })
  await writeFile(path.join(root, 'src', 'new-script.mjs'), 'export const x = 1\n')
  const rolled = await rollbackChange(root, { editId: began.editId })
  assert.equal(rolled.ok, true)
  await assert.rejects(() => stat(path.join(root, 'src', 'new-script.mjs')), /ENOENT/)
  await assert.rejects(() => beginChange(root, { intent: '坏路径', files: ['../outside.txt'] }), /escapes/)
  await assert.rejects(() => beginChange(root, { intent: '内部路径', files: ['.studio/gates.json'] }), /internal path/)
  const one = await beginChange(root, { intent: '第一条', files: ['production/00-onepager.md'] })
  await assert.rejects(() => beginChange(root, { intent: '冲突', files: ['production/00-onepager.md'] }), /already touches/)
  await assert.rejects(() => commitChange(root, { editId: one.editId, evidence: ['production/no-such-report.json'] }), /evidence file does not exist/)
  await commitChange(root, { editId: one.editId })
})

test('default gates can be narrowed to one gate id; unknown gate ids error', async () => {
  const { root } = await readyProject()
  const one = await runStudioGates(root, { gateIds: ['G01'] })
  assert.equal(one.gates.length, 1)
  assert.equal(one.overall, 'PASS')
  await assert.rejects(() => runStudioGates(root, { gateIds: ['G99'] }), /unknown gate/)
  // gates file is intact state, report lives under .studio/runs/<runId>/report.json
  const saved = JSON.parse(await readFile(studioFile(root, 'runs', one.runId, 'report.json'), 'utf8'))
  assert.equal(saved.ruleSetSha256, one.ruleSetSha256)
})
