import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, readFile, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { validateRuleSet, runCheck, evaluateRuleSet, loadRuleSet, overallStatus } from '../src/core/gates.js'
import { initStudio, runStudioGates, signoffGate, upgradeGates, getStatus, studioFile } from '../src/core/studio.js'
import { registerAsset, readAssetSummary, assetsFile } from '../src/core/assets.js'
import { getPlaybook, normalizeStage } from '../src/core/playbook.js'
import { buildTeamBrief } from '../src/core/team-brief.js'

const CATALOG = JSON.parse(await readFile(new URL('../src/data/gates-v2.json', import.meta.url), 'utf8'))

async function root() {
  const dir = await mkdtemp(path.join(tmpdir(), 'gas-v2-'))
  await writeFile(path.join(dir, 'project.yaml'), 'project:\n  name: 夜港\n  stage: Concept\n')
  await initStudio(dir)
  return dir
}

test('v2 catalog is valid: 20 gates, 7 stages, 43 steps, 74 workflows; every referenced gate exists', async () => {
  assert.equal(CATALOG.gates.length, 20)
  assert.equal(new Set(CATALOG.gates.map((g) => g.id)).size, 20)
  assert.deepEqual(validateRuleSet(CATALOG), [])
  const counts = (await getPlaybook(await root())).counts
  assert.deepEqual(counts, { stages: 7, steps: 43, gates: 20, workflows: 74 })
  const gateIds = new Set(CATALOG.gates.map((g) => g.id))
  const pb = await getPlaybook(await root(), { stage: 'release', includeWorkflows: true })
  assert.equal(pb.stage.steps.length, 5)
  assert.equal(pb.workflows.length, 74)
  for (const s of (await getPlaybook(await root(), { stage: 'concept' })).steps) for (const g of s.gates) assert.ok(gateIds.has(g), g)
  for (const g of ['G05', 'G08', 'G09', 'G14', 'G15', 'G17']) assert.equal(CATALOG.gates.find((x) => x.id === g).checks[0].kind, 'board_gates_pass')
  assert.equal(CATALOG.gates.find((x) => x.id === 'G20').requiresSignoff, true)
  assert.equal(normalizeStage('Pre-Production'), 'preproduction')
  assert.equal(normalizeStage('Concept'), 'concept')
  assert.equal(normalizeStage('nonsense'), null)
})

test('board evidence gates distinguish PASS / FAIL / missing evidence (UNEVALUATED)', async () => {
  const r = await mkdtemp(path.join(tmpdir(), 'gas-board-'))
  const check = { kind: 'board_gates_pass', gates: ['build', 'logic', 'contract'] }
  assert.equal((await runCheck(r, check)).ok, null)
  await mkdir(path.join(r, 'production', 'evidence'), { recursive: true })
  await writeFile(path.join(r, 'production', 'evidence', 'board.json'), JSON.stringify({ gates: { build: { status: 'PASS' }, logic: { status: 'PASS' }, contract: { status: 'PASS' } } }))
  assert.equal((await runCheck(r, check)).ok, true)
  await writeFile(path.join(r, 'production', 'evidence', 'board.json'), JSON.stringify({ gates: { build: { status: 'PASS' }, logic: { status: 'FAIL' }, contract: { status: 'PASS' } } }))
  assert.equal((await runCheck(r, check)).ok, false)
  await writeFile(path.join(r, 'production', 'evidence', 'board.json'), JSON.stringify({ gates: { build: { status: 'PASS' }, logic: { status: 'SKIP' }, contract: { status: 'PASS' } } }))
  assert.equal((await runCheck(r, check)).ok, null)
})

test('signoff yields four states; CONCERNS requires bet/rollback/recheck; stale rule hash invalidates signoff', async () => {
  const r = await root()
  let report = await runStudioGates(r, { gateIds: ['G20'] })
  assert.equal(report.overall, 'UNEVALUATED')
  await assert.rejects(() => signoffGate(r, { gateId: 'G20', decision: 'pass', userQuote: '' }), /userQuote/)
  await assert.rejects(() => signoffGate(r, { gateId: 'G20', decision: 'concerns', userQuote: '有条件上线' }), /requires bet/)
  await assert.rejects(() => signoffGate(r, { gateId: 'G01', decision: 'pass', userQuote: 'ok' }), /not a signoff gate/)
  await signoffGate(r, { gateId: 'G20', decision: 'pass', userQuote: '可以上线' })
  report = await runStudioGates(r, { gateIds: ['G20'] })
  assert.equal(report.gates[0].status, 'PASS')
  assert.equal(report.overall, 'PASS')

  const gates = JSON.parse(await readFile(studioFile(r, 'gates.json'), 'utf8'))
  gates.meta = { ...gates.meta, revision: 'changed-for-test' }
  await writeFile(studioFile(r, 'gates.json'), JSON.stringify(gates))
  report = await runStudioGates(r, { gateIds: ['G20'] })
  assert.equal(report.gates[0].status, 'UNEVALUATED')
  assert.equal(report.gates[0].signoffState, 'STALE_RULES')

  await signoffGate(r, { gateId: 'G20', decision: 'concerns', userQuote: '先上线，留意崩溃', bet: '首周末崩溃率可能超标', rollbackCost: '低—撤回商店版本', recheckAt: '2026-12-31' })
  report = await runStudioGates(r, { gateIds: ['G20'] })
  assert.equal(report.gates[0].status, 'CONCERNS')
  assert.equal(report.overall, 'CONCERNS')
  assert.equal(report.gates[0].concerns.bet, '首周末崩溃率可能超标')
  assert.equal(overallStatus([{ status: 'PASS' }, { status: 'CONCERNS' }]), 'CONCERNS')
  assert.equal(overallStatus([{ status: 'PASS' }, { status: 'UNEVALUATED' }]), 'UNEVALUATED')
  assert.equal(overallStatus([{ status: 'PASS' }, { status: 'FAIL' }]), 'FAIL')
})

test('upgradeGates merges the 20-gate catalog into a v0.1 gates file without losing it', async () => {
  const r = await root()
  const old = { version: 1, gates: CATALOG.gates.slice(0, 2) }
  await writeFile(studioFile(r, 'gates.json'), JSON.stringify(old))
  const upgraded = await upgradeGates(r)
  assert.equal(upgraded.changed, true)
  assert.equal(upgraded.added.length, 18)
  assert.equal(upgraded.total, 20)
  assert.ok(upgraded.backup)
  assert.ok((await readdir(studioFile(r))).some((n) => n.startsWith('gates.backup-')))
  const again = await upgradeGates(r)
  assert.equal(again.changed, false)
  const loaded = await loadRuleSet(studioFile(r, 'gates.json'))
  assert.equal(loaded.rules.gates.length, 20)
})

test('asset ledger: placeholder and missing license fail, license clears, attribution checked against release text', async () => {
  const r = await root()
  let a = await registerAsset(r, { id: 'tile-placeholder', path: 'assets/tile.png', type: 'tile', tags: ['dungeon'], placeholder: true })
  assert.equal(a.created, true)
  assert.ok(a.problems.includes('missing license'))
  assert.equal((await readAssetSummary(r)).summary.placeholderCount, 1)
  const clear = { kind: 'assets_clear', requireLicense: true, attributionFile: 'production/11-release-checklist.md' }
  assert.equal((await runCheck(r, clear)).ok, false)

  await registerAsset(r, { id: 'tile-placeholder', path: 'assets/tile.png', type: 'tile', tags: ['dungeon'], license: 'CC0-1.0', placeholder: false, source: 'internal' })
  assert.equal((await runCheck(r, clear)).ok, true)
  assert.equal((await readAssetSummary(r)).summary.placeholderCount, 0)

  await registerAsset(r, { id: 'hero', path: 'assets/hero.png', type: 'sprite', license: 'CC-BY-4.0', attributionRequired: true, attribution: 'Mira Author' })
  assert.equal((await runCheck(r, clear)).ok, false)
  await mkdir(path.join(r, 'production'), { recursive: true })
  await writeFile(path.join(r, 'production', '11-release-checklist.md'), '## 署名\nMira Author — CC-BY-4.0\n')
  assert.equal((await runCheck(r, clear)).ok, true)
  const summary = await readAssetSummary(r, { tag: 'dungeon' })
  assert.equal(summary.summary.total, 2)
  assert.equal(summary.matchedCount, 1)
  assert.equal(summary.summary.missingLicenseCount, 0)
  assert.equal(summary.problemAssets.length, 0)
  assert.ok((await readFile(assetsFile(r), 'utf8')).includes('Mira Author'))
})

test('dynamic checks: no_pending_scope, no_open_changes, json_array_min and text_contains', async () => {
  const r = await root()
  assert.equal((await runCheck(r, { kind: 'no_pending_scope' })).ok, true)
  await writeFile(studioFile(r, 'scope.json'), JSON.stringify({ version: 1, nextId: 2, changes: [{ id: 'SC-0001', status: 'pending_user_decision' }] }))
  assert.equal((await runCheck(r, { kind: 'no_pending_scope' })).ok, false)
  assert.equal((await runCheck(r, { kind: 'no_open_changes' })).ok, true)
  await mkdir(path.join(r, '.studio', 'changes', 'edit-x'), { recursive: true })
  await writeFile(path.join(r, '.studio', 'changes', 'edit-x', 'manifest.json'), JSON.stringify({ status: 'open' }))
  assert.equal((await runCheck(r, { kind: 'no_open_changes' })).ok, false)

  await mkdir(path.join(r, 'design'), { recursive: true })
  await writeFile(path.join(r, 'design', 'game-spec.json'), JSON.stringify({ systems: [{ id: 'combat' }, { id: 'loot' }, { id: 'progression' }] }))
  assert.equal((await runCheck(r, { kind: 'json_array_min', path: 'design/game-spec.json', jsonPath: 'systems', min: 3 })).ok, true)
  assert.equal((await runCheck(r, { kind: 'json_array_min', path: 'design/game-spec.json', jsonPath: 'systems', min: 4 })).ok, false)
  await writeFile(path.join(r, 'design', 'x.md'), 'alpha beta')
  assert.equal((await runCheck(r, { kind: 'text_contains', path: 'design/x.md', terms: ['ALPHA'] })).ok, true)
  assert.equal((await runCheck(r, { kind: 'text_contains', path: 'design/x.md', terms: ['gamma'] })).ok, false)
})

test('playbook follows project stage, has next gate-bearing step, and team brief embeds boundaries + state', async () => {
  const r = await root()
  const pb = await getPlaybook(r)
  assert.equal(pb.currentStage, 'concept')
  assert.equal(pb.steps.length, 6)
  assert.equal(pb.nextStep.id, 'S02') // S01 is context-only; first gate-bearing concept step is S02
  const step = await getPlaybook(r, { stepId: 'S43' })
  assert.equal(step.stage.id, 'release')
  const brief = await buildTeamBrief(r, { roleId: 'qa-lead', task: '写首版验收清单', acceptance: ['含回归范围'] })
  assert.match(brief.prompt, /QA 主管/)
  assert.match(brief.prompt, /写首版验收清单/)
  assert.match(brief.prompt, /含回归范围/)
  assert.match(brief.prompt, /gas_change_begin/)
  assert.equal(brief.role.fullCard, true)
  const status = await getStatus(r)
  assert.equal(status.initialized, true)
  await assert.rejects(() => buildTeamBrief(r, { roleId: 'qa-lead', task: '' }), /task is required/)
})

test('stage filter on gas_gate_run returns just that stage and fails unknown stage', async () => {
  const r = await root()
  const concept = await runStudioGates(r, { stage: 'concept' })
  assert.deepEqual(concept.gates.map((g) => g.id), ['G01', 'G02'])
  assert.equal(concept.overall, 'FAIL')
  await assert.rejects(() => runStudioGates(r, { stage: 'nonsense' }), /no gates for stage/)
})
