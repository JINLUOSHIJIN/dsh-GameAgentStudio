// 7-stage / 43-step / 74-workflow playbook lookup.
import playbookData from '../data/playbook.json' with { type: 'json' }
import { readProjectInfo, listRunSummaries } from './studio.js'

const STAGE_ALIASES = {
  concept: 'concept', '概念': 'concept',
  systems: 'systems', 'systems design': 'systems', 'system design': 'systems', '系统设计': 'systems',
  technical: 'technical', 'technical setup': 'technical', 'tech setup': 'technical', '技术准备': 'technical',
  preproduction: 'preproduction', 'pre-production': 'preproduction', 'pre production': 'preproduction', '前期制作': 'preproduction',
  production: 'production', '生产': 'production',
  polish: 'polish', '打磨': 'polish',
  release: 'release', '发布': 'release',
  prototype: 'preproduction', '原型': 'preproduction',
}

export const PLAYBOOK_COUNTS = playbookData.counts

export function normalizeStage(stage) {
  const k = String(stage ?? '').trim().toLowerCase()
  return STAGE_ALIASES[k] ?? null
}

export function stageInfo(stageId) {
  const stage = playbookData.stages.find((s) => s.id === stageId)
  if (!stage) throw new Error(`unknown stage: ${stageId}. Use one of ${playbookData.stages.map((s) => s.id).join(', ')}`)
  const steps = playbookData.steps.filter((s) => s.stage === stage.id)
  const workflows = playbookData.workflows
  return { ...stage, steps, stepCount: steps.length, workflowCount: workflows.length }
}

export async function getPlaybook(root, options = {}) {
  const project = await readProjectInfo(root)
  const currentSlug = normalizeStage(project.stage)
  const requested = typeof options.stage === 'string' && options.stage.trim() !== '' ? options.stage.trim().toLowerCase() : null
  const stageSlug = requested ?? currentSlug

  if (typeof options.stepId === 'string' && options.stepId.trim() !== '') {
    const step = playbookData.steps.find((s) => s.id.toLowerCase() === options.stepId.trim().toLowerCase())
    if (!step) throw new Error(`unknown step id: ${options.stepId}`)
    return { step, stage: stageInfo(step.stage), counts: PLAYBOOK_COUNTS }
  }

  const base = {
    projectRoot: root,
    projectStage: project.stage ?? null,
    currentStage: currentSlug,
    counts: PLAYBOOK_COUNTS,
    stages: playbookData.stages.map((s) => ({ ...s, stepCount: playbookData.steps.filter((x) => x.stage === s.id).length })),
  }
  if (!stageSlug) {
    return { ...base, warning: `project stage "${project.stage ?? ''}" is not in the 7-stage map; pass stage=concept|systems|technical|preproduction|production|polish|release`, steps: [] }
  }
  const stage = stageInfo(stageSlug)
  const runs = await listRunSummaries(root, 1).catch(() => [])
  const latest = runs[0] ?? null
  const passed = new Set((latest?.gates ?? []).filter((g) => g.status === 'PASS').map((g) => g.id))
  const nextStep = stage.steps.find((s) => s.gates.some((g) => !passed.has(g))) ?? null
  const out = {
    ...base,
    stage,
    steps: stage.steps,
    nextStep: nextStep ? { id: nextStep.id, title: nextStep.title, missingGates: nextStep.gates.filter((g) => !passed.has(g)) } : null,
    latestGateRun: latest ? { runId: latest.runId, overall: latest.overall } : null,
    workflowCount: playbookData.workflows.length,
  }
  if (options.includeWorkflows === true) out.workflows = playbookData.workflows
  return out
}

export function getWorkflows() {
  return playbookData.workflows
}
