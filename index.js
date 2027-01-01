// dsh-GameAgentStudio host entry (DSH 0.3.0-rc.4 / 0.3.0-rc.5 / 0.4.0-rc.1, host-only).
// Tools are deliberately project-relative and never spawn agents or run games.
import path from 'node:path'
import {
  initStudio, getStatus, getTeam, setTeamTier, getRoleCard,
  scopeRequest, scopeDecide, scopeList, runStudioGates, gateCatalog, listRunSummaries,
  upgradeGates, signoffGate, readSignoffs,
} from './src/core/studio.js'
import { beginChange, commitChange, rollbackChange, listChanges } from './src/core/changes.js'
import { registerAsset, readAssetSummary } from './src/core/assets.js'
import { getPlaybook } from './src/core/playbook.js'
import { buildTeamBrief } from './src/core/team-brief.js'
import { registerStudioRoutes } from './src/host-routes.js'

export const name = 'dsh-game-agent-studio'
export const inject = ['tools']

const PROMPT_CONTEXT = [
  'dsh-GameAgentStudio (gas_*) is available for game project work.',
  'At the start of game project work call gas_status. If uninitialized, gas_init creates project-local .studio state with the 20-gate lifecycle catalog (G01..G20), scope ledger and runs. gas_playbook gives the 7 stages / 43 steps / 74 ccgs workflows; gas_gates and gas_gate_run show four-state verification: PASS, CONCERNS, FAIL, UNEVALUATED.',
  'Use gas_team/gas_role for the 49-role tiered roster; use gas_team_brief to build a subagent prompt and gas_team_set to change declarative tier only.',
  'Any new user request that adds or changes scope: first gas_scope_request; do not start it until the user decides, and record their actual decision via gas_scope_decide only after they have said it.',
  'Before editing design/code files, gas_change_begin({intent, files}) snapshots them. After changes run gas_gate_run (and other real checks); gas_change_commit only with evidence, otherwise gas_change_rollback restores the baseline and records a fresh recheck. Register assets with gas_asset_register (license required, placeholder flagged) before G12/G19.',
  'G20 and other signoff gates require gas_gate_signoff with the user\'s real quote; never sign for the user. UNEVALUATED means evidence is missing, not PASS.',
  'Never invent a runId, PASS or user approval. game agents still need the normal DSH subagent/team tools for delegation; this plugin is the team control plane, not a scheduler.',
].join(' ')

function jsonOutput() {
  return {
    schema: { type: 'object', additionalProperties: true },
    render(_args, value) {
      return [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) }]
    },
  }
}

async function resolveRoot(ctx, exec, requested) {
  let cwd = process.cwd()
  try {
    const wd = ctx.get('workingDirectory')
    if (wd && typeof wd.ensure === 'function') {
      const value = await wd.ensure(exec?.agent, exec?.signal)
      if (typeof value === 'string' && value !== '') cwd = value
    }
  } catch { /* fall back to process.cwd() */ }
  return typeof requested === 'string' && requested.trim() !== '' ? path.resolve(cwd, requested.trim()) : cwd
}

const projectRootProperty = { type: 'string', description: 'Optional game project root; defaults to the current session working directory.' }

function tool(name, description, properties, required, execute) {
  return {
    name,
    description,
    parameters: { type: 'object', properties: { ...properties, ...(properties.projectRoot ? {} : { projectRoot: projectRootProperty }) }, ...(required.length > 0 ? { required } : {}), additionalProperties: false },
    output: jsonOutput(),
    execute,
  }
}

export function createTools(ctx) {
  const rootOf = (args, exec) => resolveRoot(ctx, exec, args?.projectRoot)
  return [
    tool('gas_init', 'Initialize dsh-GameAgentStudio state for a game project: creates <projectRoot>/.studio/studio.json (default tier 5), scope.json, gates.json (20-gate lifecycle catalog G01..G20), and runs/changes/backups directories. Idempotent; never overwrites existing state files. Call before other gas_* tools. For a v0.1 project call gas_upgrade to merge the 20 gates.', {
      name: { type: 'string', description: 'Optional studio/project display name; defaults to the directory name.' },
    }, [], async (args, exec) => await initStudio(await rootOf(args, exec), { name: args?.name })),

    tool('gas_status', 'Read-only snapshot for a game project: informed/initialized state, stage, tier and team count, pending scope changes, open change transactions, latest studio gate run (PASS/FAIL/stale), existing Foundry crew board and review board (if present), plus suggested next actions. Start game-project work with this.', {}, [], async (args, exec) => await getStatus(await rootOf(args, exec))),

    tool('gas_team', 'Read the current declarative team tier and role list (5, 12 or 49 roles). Use the optional tier argument to preview another tier without switching. Use gas_role for a role card.', {
      tier: { type: 'integer', enum: [5, 12, 49], description: 'Preview this tier without changing the saved tier.' },
    }, [], async (args, exec) => await getTeam(await rootOf(args, exec), args?.tier)),

    tool('gas_team_set', 'Switch the declarative team tier (5, 12 or 49) in <projectRoot>/.studio/studio.json. Returns added/removed roles and records tier history. It does NOT spawn or delete agents or delete design/production state: spawn only the new roles a task needs using the normal DSH subagent tools.', {
      tier: { type: 'integer', enum: [5, 12, 49] },
      reason: { type: 'string', description: 'Optional reason for the tier change, e.g. user instruction or expanded stage.' },
    }, ['tier'], async (args, exec) => await setTeamTier(await rootOf(args, exec), args?.tier, args?.reason ?? '')),

    tool('gas_role', 'Return a role card: Chinese title, group, summary, tier membership, and Chinese boundary card (owns / notOwns / blocksWhen / tone). All 49 roles carry a boundary card. The Lead can pass the card to a subagent prompt.', {
      role: { type: 'string', description: 'Role id such as producer, lead-programmer, qa-lead, systems-designer.' },
    }, ['role'], async (args) => getRoleCard(args?.role)),

    tool('gas_scope_request', 'Record a new user request that may add/change scope (e.g. "add a Boss") in .studio/scope.json as pending_user_decision. Does not touch design docs or start work. After this, show the user cut_scope / extend_time / reduce_quality options and wait for their real decision.', {
      title: { type: 'string', description: 'Concise request title.' },
      detail: { type: 'string', description: 'What is being requested and any known constraints.' },
      requestedBy: { type: 'string', description: 'Who asked, default user.' },
      sourceQuote: { type: 'string', description: 'The actual user words if available.' },
      impact: { type: 'string', description: 'Known scope/schedule/quality impact.' },
      stage: { type: 'string', description: 'Optional project stage; defaults to project.yaml stage.' },
    }, ['title'], async (args, exec) => await scopeRequest(await rootOf(args, exec), args)),

    tool('gas_scope_decide', 'Record the user\'s explicit decision on a pending scope change. Requires id, decision (accepted|rejected), and userQuote containing the user\'s actual decision message. If accepted, tradeoff is REQUIRED: cut_scope, extend_time or reduce_quality. Never call this from an agent preference or without the user\'s words. It writes only the ledger; reflect accepted constraints in the onepager yourself.', {
      id: { type: 'string', description: 'Scope change id, e.g. SC-0001.' },
      decision: { type: 'string', enum: ['accepted', 'rejected'] },
      userQuote: { type: 'string', description: 'The user\'s actual decision sentence (verbatim).' },
      tradeoff: { type: 'string', enum: ['cut_scope', 'extend_time', 'reduce_quality'], description: 'Required when accepted.' },
      note: { type: 'string' },
      decidedBy: { type: 'string' },
    }, ['id', 'decision', 'userQuote'], async (args, exec) => await scopeDecide(await rootOf(args, exec), args)),

    tool('gas_scope_list', 'List the scope-change ledger in .studio/scope.json, optionally filtered by status. Pending entries must be resolved with the user before work starts.', {
      status: { type: 'string', enum: ['pending_user_decision', 'accepted', 'rejected'] },
    }, [], async (args, exec) => await scopeList(await rootOf(args, exec), { status: args?.status })),

    tool('gas_gates', 'List the project\'s gate rules from .studio/gates.json (ids, stage, title, checks, signoff requirement, current rule-set SHA-256) and recent gate run summaries. Read-only. The built-in catalog has 20 gates across 7 stages; gates with missing external evidence are UNEVALUATED, not PASS.', {}, [], async (args, exec) => {
      const root = await rootOf(args, exec)
      return { projectRoot: root, ...(await gateCatalog(root)), latestRuns: await listRunSummaries(root, 3) }
    }),

    tool('gas_gate_run', 'Run gates from .studio/gates.json against real files/evidence, write .studio/runs/<runId>/report.json with rule hash and artifact hashes, and return four-state verdicts (PASS, CONCERNS, FAIL, UNEVALUATED) plus runId. Optional gateIds subset and/or stage filter (concept, systems, technical, preproduction, production, polish, release). External evidence comes from Foundry production/evidence/board.json and is never invented; signoff gates use gas_gate_signoff. This does not run engine tests, the game or the browser.', {
      gateIds: { type: 'array', items: { type: 'string' }, description: 'Optional subset of gate ids, e.g. ["G01"]. Omit to run all.' },
      stage: { type: 'string', description: 'Optional stage filter, e.g. concept or release.' },
    }, [], async (args, exec) => await runStudioGates(await rootOf(args, exec), { gateIds: args?.gateIds, stage: args?.stage })),

    tool('gas_change_begin', 'Start a change transaction: BEFORE you edit, snapshot the listed workspace-relative files into .studio/changes/<editId>/files plus a manifest with their SHA-256 and optional baselineRunId. Rejects paths escaping the project, .studio/.git/node_modules, and overlaps with another open edit. Returns editId. Then make the edit and verify.', {
      intent: { type: 'string', description: 'One clear intent for this edit (prefer one variable/change per transaction).' },
      files: { type: 'array', items: { type: 'string' }, description: 'Workspace-relative files you are about to edit (existing or new).' },
      baselineRunId: { type: 'string', description: 'Optional previous passing gas_gate_run id to compare after rollback.' },
      acceptance: { type: 'array', items: { type: 'string' }, description: 'Optional checkable acceptance notes.' },
    }, ['intent', 'files'], async (args, exec) => await beginChange(await rootOf(args, exec), args)),

    tool('gas_change_commit', 'Mark an open change transaction as committed after the edits are accepted. Optionally attach existing evidence file paths (e.g. a gas_gate_run report.json or test log) and a note. It records current file hashes and changed paths; commit-only without evidence is flagged by warning and is not a PASS. Backups are kept for audit.', {
      editId: { type: 'string' },
      evidence: { type: 'array', items: { type: 'string' }, description: 'Optional existing evidence paths relative to the project.' },
      note: { type: 'string' },
    }, ['editId'], async (args, exec) => await commitChange(await rootOf(args, exec), args)),

    tool('gas_change_rollback', 'Restore the files of an edit transaction (open, committed, or previously failed) from its pre-edit backup, delete files that did not exist before, compare every SHA-256 to the snapshot, then (unless recheck:false) run a NEW document-gate recheck and report its runId/verdict. Returns whether the baseline hashes were reproduced; never claim restored if allMatch is false.', {
      editId: { type: 'string' },
      recheck: { type: 'boolean', description: 'Run fresh document-gate recheck after restoring; default true.' },
    }, ['editId'], async (args, exec) => await rollbackChange(await rootOf(args, exec), args)),

    tool('gas_change_list', 'List change transactions in .studio/changes, newest first, optionally filtered by status (open|committed|rolled_back|rollback_failed). Read-only.', {
      status: { type: 'string', enum: ['open', 'committed', 'rolled_back', 'rollback_failed'] },
    }, [], async (args, exec) => {
      const root = await rootOf(args, exec)
      let changes = await listChanges(root)
      if (args?.status) changes = changes.filter((c) => c.status === args.status)
      return { projectRoot: root, total: changes.length, changes: changes.map((c) => ({ editId: c.editId, intent: c.intent, status: c.status, baselineRunId: c.baselineRunId ?? null, files: c.files.map((f) => f.path), createdAt: c.createdAt, updatedAt: c.updatedAt, commit: c.commit ? { at: c.commit.at, note: c.commit.note, evidence: c.commit.evidence } : null, rollbackAt: c.rollback?.at ?? null, recheck: c.recheck ? { runId: c.recheck.runId, overall: c.recheck.overall } : null })) }
    }),

    tool('gas_upgrade', 'Upgrade an existing v0.1 studio: merge the missing built-in gates (G01..G20) into .studio/gates.json after writing a timestamped gates backup. Preserves custom gates and all runs/scope/changes. Idempotent.', {}, [], async (args, exec) => await upgradeGates(await rootOf(args, exec))),

    tool('gas_gate_signoff', 'Record the user\'s explicit signoff for a requiresSignoff gate such as G20 上线签收. decision=pass or decision=concerns; userQuote must contain the user\'s actual message. concerns requires bet, rollbackCost and recheckAt. Stored in .studio/signoffs.json keyed to the current gates.json hash; changing gates makes it stale. Never sign on the user\'s behalf. Re-run gas_gate_run to apply.', {
      gateId: { type: 'string', description: 'Gate id, e.g. G20.' },
      decision: { type: 'string', enum: ['pass', 'concerns'] },
      userQuote: { type: 'string', description: 'The user\'s actual decision sentence.' },
      bet: { type: 'string', description: 'CONCERNS: what is being bet on.' },
      rollbackCost: { type: 'string', description: 'CONCERNS: cost if the bet loses.' },
      recheckAt: { type: 'string', description: 'CONCERNS: when it will be checked again.' },
      evidenceRunId: { type: 'string', description: 'Optional existing gate run id this signoff refers to.' },
      signedBy: { type: 'string' },
    }, ['gateId', 'decision', 'userQuote'], async (args, exec) => await signoffGate(await rootOf(args, exec), args)),

    tool('gas_playbook', 'Return the studio playbook: 7 stages (concept..release), 43 steps, 20 gates, 74 ccgs-studio workflow ids. Without args: current project stage, its steps, and next step. Optional stage filter, stepId lookup, includeWorkflows=true for the 74 workflow names. Read-only.', {
      stage: { type: 'string', description: 'concept|systems|technical|preproduction|production|polish|release' },
      stepId: { type: 'string', description: 'Step id like S01..S43.' },
      includeWorkflows: { type: 'boolean' },
    }, [], async (args, exec) => await getPlaybook(await rootOf(args, exec), args)),

    tool('gas_asset_register', 'Upsert an asset row in .studio/assets-index.jsonl: id, optional path/type/tags, license (required to pass G12/G19), source, placeholder flag, attributionRequired + attribution/author. Places no purchase/download; it records the truth for gates. Use placeholder:true for white-box assets and clear it when replaced.', {
      id: { type: 'string' }, path: { type: 'string' }, type: { type: 'string' },
      tags: { type: 'array', items: { type: 'string' } },
      license: { type: 'string' }, source: { type: 'string' },
      placeholder: { type: 'boolean' }, attributionRequired: { type: 'boolean' },
      attribution: { type: 'string' }, author: { type: 'string' }, notes: { type: 'string' },
    }, ['id'], async (args, exec) => await registerAsset(await rootOf(args, exec), args)),

    tool('gas_assets', 'Read the asset index with license/placeholder summary: total, placeholderCount, missingLicenseCount, attributionRequiredCount, byType, byLicense, problemAssets, and optional filtered matched rows (type/tag/placeholder/license). Read-only.', {
      type: { type: 'string' }, tag: { type: 'string' }, license: { type: 'string' },
      placeholder: { type: 'boolean' }, limit: { type: 'integer', minimum: 1, maximum: 100 },
    }, [], async (args, exec) => await readAssetSummary(await rootOf(args, exec), args)),

    tool('gas_team_brief', 'Build a ready-to-send subagent prompt from a role card and live studio state: role boundaries, project stage, latest gate verdicts, pending scope warnings, task and acceptance criteria. Pass the returned prompt text to the normal DSH subagent / subagent_fork tool. This tool does not spawn the teammate itself.', {
      roleId: { type: 'string' }, task: { type: 'string' }, acceptance: { type: 'array', items: { type: 'string' } },
    }, ['roleId', 'task'], async (args, exec) => await buildTeamBrief(await rootOf(args, exec), args)),
  ]
}

export function apply(ctx, config = {}) {
  for (const definition of createTools(ctx)) {
    ctx.effect(() => ctx.tools.register(definition))
  }
  if (typeof ctx.inject === 'function') {
    ctx.inject(['systemPrompt'], (scoped) => {
      const register = () => scoped.systemPrompt.context({
        name: 'game-agent-studio',
        order: 232,
        interpolate: false,
        text: PROMPT_CONTEXT,
      })
      if (typeof scoped.effect === 'function') scoped.effect(register, 'game-agent-studio: prompt context')
      else register()
    })
    ctx.inject(['webServer'], (scoped) => {
      const dispose = registerStudioRoutes(scoped)
      if (typeof scoped.effect === 'function') scoped.effect(() => dispose, 'game-agent-studio: web routes')
      else dispose()
    })
  }
}
