import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { validateRuleSet, loadRuleSet, evaluateRuleSet, writeReport, sha256Bytes, markdownHeadings } from '../src/core/gates.js'

const RULES = {
  version: 1,
  gates: [{ id: 'G01', stage: 'concept', title: '一页纸完整性', type: 'deterministic', checks: [
    { kind: 'file_nonempty', path: 'production/00-onepager.md', minChars: 20 },
    { kind: 'markdown_sections', path: 'production/00-onepager.md', sections: ['卖点', '目标玩家', '核心操作', '首版范围'] },
  ] }],
}

async function project(text) {
  const root = await mkdtemp(path.join(tmpdir(), 'gas-gate-'))
  await mkdir(path.join(root, 'production'), { recursive: true })
  if (text !== undefined) await writeFile(path.join(root, 'production', '00-onepager.md'), text)
  return root
}

const GOOD = '# 夜港\n\n## 卖点\n一口气能打完。\n\n## 目标玩家\n喜欢像素的人。\n\n## 核心操作\n走、砍、退。\n\n## 首版范围\n三层地牢。\n'

test('rule validation accepts the fixture and rejects escapes/duplicates', () => {
  assert.deepEqual(validateRuleSet(RULES), [])
  const bad = structuredClone(RULES)
  bad.gates[0].checks[0].path = '../outside.md'
  bad.gates[0].checks.push({ kind: 'file_nonempty', path: 'C:/abs' })
  bad.gates.push(structuredClone(RULES.gates[0]))
  assert.ok(validateRuleSet(bad).some((e) => e.includes('escape')))
  assert.ok(validateRuleSet(bad).some((e) => e.includes('duplicate')))
})

test('complete onepager gives PASS; missing section gives FAIL; missing artifact gives FAIL', async () => {
  const good = await evaluateRuleSet({ root: await project(GOOD), ruleSet: RULES, ruleSetSha256: 'abc' })
  assert.equal(good.gates[0].status, 'PASS')
  assert.equal(good.ruleSetSha256, 'abc')
  assert.ok(good.runId.startsWith('run-'))

  const missingSection = await evaluateRuleSet({ root: await project('# 夜港\n\n## 卖点\n短。\n'), ruleSet: RULES })
  assert.equal(missingSection.gates[0].status, 'FAIL')
  assert.deepEqual(missingSection.gates[0].checks[1].detail.missing, ['目标玩家', '核心操作', '首版范围'])

  const noFile = await evaluateRuleSet({ root: await project(undefined), ruleSet: RULES })
  assert.equal(noFile.gates[0].status, 'FAIL')
  assert.equal(noFile.gates[0].checks[0].reason, 'MISSING')
})

test('rule file hash changes with bytes and report is written under .studio/runs/<runId>', async () => {
  const root = await project(GOOD)
  await mkdir(path.join(root, '.studio'), { recursive: true })
  await writeFile(path.join(root, '.studio', 'gates.json'), JSON.stringify(RULES))
  const loaded = await loadRuleSet(path.join(root, '.studio', 'gates.json'))
  assert.equal(loaded.sha256.length, 64)
  assert.equal(loaded.sha256, sha256Bytes(await readFile(path.join(root, '.studio', 'gates.json'))))
  await writeFile(path.join(root, '.studio', 'gates.json'), JSON.stringify({ ...RULES, extra: 'changed' }))
  const changed = await loadRuleSet(path.join(root, '.studio', 'gates.json'))
  assert.notEqual(changed.sha256, loaded.sha256)
  const report = await evaluateRuleSet({ root, ruleSet: loaded, ruleSetSha256: loaded.sha256 })
  const file = await writeReport(root, report)
  assert.equal(file, path.join(root, '.studio', 'runs', report.runId, 'report.json'))
  assert.equal(JSON.parse(await readFile(file, 'utf8')).schema, 'gas.gate-report.v2')
})

test('markdown heading extraction ignores hash inside prose', () => {
  assert.deepEqual(markdownHeadings('# A\nx # B\n### C ###\n'), ['A', 'C'])
})
