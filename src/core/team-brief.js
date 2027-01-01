// Build a self-contained subagent brief from a role card + live studio state.
import { getRoleCard, getStatus, readProjectInfo } from './studio.js'
import { stringList } from './paths.js'

export async function buildTeamBrief(root, input = {}) {
  const roleId = typeof input.roleId === 'string' ? input.roleId.trim() : ''
  const task = typeof input.task === 'string' ? input.task.trim() : ''
  if (!roleId) throw new Error('roleId is required (e.g. qa-lead, producer, technical-director)')
  if (!task) throw new Error('task is required: one concrete deliverable for this role')
  const role = getRoleCard(roleId)
  const acceptance = stringList(input.acceptance)
  const [project, status] = await Promise.all([readProjectInfo(root), getStatus(root)])
  const lines = []
  lines.push(`你是 dsh-GameAgentStudio 的「${role.title}」(${role.id})。`)
  lines.push(`定位：${role.summary}`)
  if (role.owns?.length) lines.push(`管什么：${role.owns.join('；')}`)
  if (role.notOwns?.length) lines.push(`不管什么：${role.notOwns.join('；')}`)
  if (role.blocksWhen) lines.push(`什么时候拦：${role.blocksWhen}`)
  if (role.tone) lines.push(`语气：${role.tone}`)
  lines.push('')
  lines.push(`项目：${project.name ?? '(未命名)'} · 阶段：${project.stage ?? '(未写)'} · 名册档位：${status.studio?.tier ?? 5}`)
  if (status.gateRun) {
    const nonPass = status.gateRun.gates.filter((g) => g.status !== 'PASS').map((g) => `${g.id}=${g.status}`)
    lines.push(`最近门禁：${status.gateRun.runId} ${status.gateRun.overall}${nonPass.length ? `（${nonPass.join(', ')}）` : ''}${status.gateRun.stale ? ' [stale]' : ''}`)
  } else {
    lines.push('最近门禁：尚无 run；先 gas_status / gas_gate_run 查看现状。')
  }
  if (status.scope?.pending > 0) lines.push(`待用户决定的范围变更：${status.scope.pendingIds.join(', ')}（未决定前不开始相关工作）`)
  lines.push('')
  lines.push(`本次任务：${task}`)
  if (acceptance.length) lines.push(`验收标准：\n- ${acceptance.join('\n- ')}`)
  lines.push('')
  lines.push('工作约束：')
  lines.push('- 先读现状（gas_status / 相关文档），不要只凭记忆。')
  lines.push('- 不擅自接受新范围；发现范围变化，交回制作人走 gas_scope_request，用户明确取舍后才做。')
  lines.push('- 修改文件前用 gas_change_begin 存快照；改后跑真实检查/gas_gate_run，成功才 gas_change_commit，失败则 gas_change_rollback。')
  lines.push('- 不伪造 runId、PASS、证据或用户批准；缺证据就报告 UNEVALUATED 或缺什么。')
  lines.push('- 只完成上述任务并在最后汇报：产物、验收证据、未解决风险。')
  const prompt = lines.join('\n')
  return {
    ok: true,
    projectRoot: root,
    role: { id: role.id, title: role.title, group: role.group, fullCard: role.fullCard, tiers: role.tiers },
    task,
    acceptance,
    prompt,
    howToUse: 'Pass this prompt text to the normal DSH subagent / subagent_fork tool (choose a model explicitly if needed). This tool does not spawn the teammate itself.',
  }
}
