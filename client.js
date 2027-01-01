/* dsh-GameAgentStudio — browser half. Plain ESM factory, React via the host module table. */
window.__ModuleLoader__.load({
  id: 'dsh-game-agent-studio',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useEffect, useState } = React
    const NS = 'gameAgentStudio'
    const PANEL_ID = 'game-agent-studio'
    const ROUTE = '/__game-agent-studio'

    const zh = {
      'nav.title': '游戏团队', 'app.title': '游戏团队工作台',
      'subtitle': '范围 · 门禁 · 资产 · 改动事务，一处查看。',
      'refresh': '刷新', 'loading': '读取中…', 'project': '项目根目录', 'read': '读取',
      'workspaces': '工作区', 'pick': '选择工作区…', 'saved': '已保存路径',
      'empty': '请输入项目根目录并读取，或从工作区选择。', 'noRoots': '没有登记的工作区；可直接输入目录。',
      'uninitialized': '这个项目还没有初始化 GameAgentStudio。',
      'uninitializedHint': '初始化只创建 .studio/ 项目本地状态：20 道门禁目录、范围台账、运行与改动备份目录；不修改设计文档或代码。',
      'init': '初始化工作室', 'initDone': '已初始化。', 'upgrade': '补齐到 20 道门禁',
      'upgradeHint': '检测到旧的 2 门规则集。升级只追加缺少的内置门禁并先备份原 gates.json。',
      'tier': '团队档位', 'tierSwitch': '切换档位', 'tierDone': '已更新声明式名册；不会 spawn 或删除任何队友。',
      'stage': '阶段', 'gateVerdict': '最近门禁裁决', 'gateRun': '门禁 run', 'stale': '规则已变，已过期',
      'pendingScope': '待决范围', 'openChanges': '开放改动事务', 'teamCount': '在册角色',
      'assets': '素材索引', 'assetMissing': '尚未建立索引（G12/G19 将为 UNEVALUATED）',
      'assetsSummary': '共 {total} · 占位 {placeholder} · 缺许可 {missing}',
      'next': '下一步提醒', 'gates': '门禁一览', 'gatesHint': '本轮最新 run 的裁决；未运行的门禁显示为未运行（不是 PASS）。',
      'notRun': '未运行', 'currentStageGates': '当前阶段', 'allGates': '全部',
      'playbook': '工作流手册', 'steps': '步', 'workflows': '工作流', 'nextStep': '下一带门禁的步骤',
      'stagePurpose': '阶段目标', 'latestRun': '最新 run', 'noRun': '尚无门禁 run。点「跑当前阶段门禁」或让模型调用 gas_gate_run。',
      'runStage': '跑当前阶段门禁', 'runAll': '跑全部门禁', 'running': '正在运行…', 'runDone': '门禁已运行，裁决见上方。',
      'reviewBoard': 'Foundry review board', 'reviewNone': '未找到 production/evidence/board.json（只读汇总）',
      'crew': 'Foundry crew', 'crewNone': '未找到 .dsh/memory/crew-board.json（只读汇总）',
      'actionError': '操作失败：', 'readError': '读取失败：', 'noPath': '请先选择项目根目录。',
      'boundary': '只有点击按钮时才会写入项目本地 .studio 文件；不会运行游戏、不会伪造 PASS、不会自动 spawn 队友。',
      'copyHint': '给模型的入口：gas_status → gas_playbook → gas_gate_run', 'locale': 'zh',
    }
    const en = {
      'nav.title': 'Game team', 'app.title': 'Game team workbench',
      'subtitle': 'Scope, gates, assets and change transactions in one view.',
      'refresh': 'Refresh', 'loading': 'Loading…', 'project': 'Project root', 'read': 'Open',
      'workspaces': 'Workspaces', 'pick': 'Pick a workspace…', 'saved': 'Saved path',
      'empty': 'Type a project root and open it, or pick a workspace.', 'noRoots': 'No registered workspaces; enter a directory manually.',
      'uninitialized': 'GameAgentStudio is not initialized for this project.',
      'uninitializedHint': 'Init only creates project-local .studio/ state: 20-gate catalog, scope ledger, runs and change backups. It does not edit design docs or code.',
      'init': 'Initialize studio', 'initDone': 'Initialized.', 'upgrade': 'Add the 20-gate catalog',
      'upgradeHint': 'The old 2-gate rule set was found. Upgrade only appends missing built-in gates after backing up gates.json.',
      'tier': 'Team tier', 'tierSwitch': 'Switch tier', 'tierDone': 'Declarative roster updated; no teammate was spawned or deleted.',
      'stage': 'Stage', 'gateVerdict': 'Latest gate verdict', 'gateRun': 'Gate run', 'stale': 'Rules changed — stale',
      'pendingScope': 'Pending scope', 'openChanges': 'Open change edits', 'teamCount': 'Roster roles',
      'assets': 'Asset index', 'assetMissing': 'No index yet (G12/G19 will be UNEVALUATED)',
      'assetsSummary': '{total} assets · {placeholder} placeholders · {missing} missing license',
      'next': 'Next reminders', 'gates': 'Gate overview', 'gatesHint': 'Verdicts from the latest run; gates not run show “not run” (not PASS).',
      'notRun': 'not run', 'currentStageGates': 'Current stage', 'allGates': 'All',
      'playbook': 'Playbook', 'steps': 'steps', 'workflows': 'workflows', 'nextStep': 'Next gate-bearing step',
      'stagePurpose': 'Stage purpose', 'latestRun': 'Latest run', 'noRun': 'No gate run yet. Click “Run current stage gates” or call gas_gate_run.',
      'runStage': 'Run current stage gates', 'runAll': 'Run all gates', 'running': 'Running…', 'runDone': 'Gate run finished; see the verdict above.',
      'reviewBoard': 'Foundry review board', 'reviewNone': 'production/evidence/board.json not found (read-only summary)',
      'crew': 'Foundry crew', 'crewNone': '.dsh/memory/crew-board.json not found (read-only summary)',
      'actionError': 'Action failed: ', 'readError': 'Read failed: ', 'noPath': 'Pick a project root first.',
      'boundary': 'Writes to project-local .studio files happen only on button click; the panel does not run the game, forge a PASS, or spawn teammates.',
      'copyHint': 'Model loop: gas_status → gas_playbook → gas_gate_run', 'locale': 'en',
    }

    const CSS = `
      .gasu-root{padding:24px 28px 48px;max-width:1060px;margin:0 auto;color:var(--dsw-alias-label-primary);font:inherit;}
      .gasu-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;}
      .gasu-title{font-size:22px;line-height:1.25;font-weight:650;margin:0;}
      .gasu-sub{margin-top:5px;color:var(--dsw-alias-label-secondary);font-size:13px;}
      .gasu-card{border:1px solid var(--dsw-alias-border-l1);border-radius:14px;background:var(--dsw-alias-bg-layer-1);padding:14px 16px;margin-top:14px;}
      .gasu-card h3{font-size:13px;font-weight:650;margin:0 0 10px;color:var(--dsw-alias-label-secondary);letter-spacing:.02em;}
      .gasu-path{display:flex;gap:8px;align-items:center;flex-wrap:wrap;}
      .gasu-input{min-width:260px;flex:1;border:1px solid var(--dsw-alias-border-l2);border-radius:9px;padding:7px 10px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;outline:none;}
      .gasu-input:focus{border-color:var(--dsw-alias-brand-primary);}
      .gasu-select{border:1px solid var(--dsw-alias-border-l2);border-radius:9px;padding:7px 10px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;}
      .gasu-btn{border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);border-radius:9px;padding:6px 12px;cursor:pointer;font:inherit;font-size:13px;}
      .gasu-btn:hover:not(:disabled){border-color:var(--dsw-alias-brand-primary);}
      .gasu-btn.primary{background:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary);color:white;}
      .gasu-btn:disabled{opacity:.5;cursor:default;}
      .gasu-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;}
      .gasu-stat{border:1px solid var(--dsw-alias-border-l1);border-radius:11px;padding:10px 12px;background:var(--dsw-alias-bg-base);min-width:0;}
      .gasu-stat .k{font-size:12px;color:var(--dsw-alias-label-secondary);}
      .gasu-stat .v{font-size:19px;font-weight:650;margin-top:3px;overflow-wrap:anywhere;}
      .gasu-stat .hint{font-size:11px;color:var(--dsw-alias-label-secondary);margin-top:3px;overflow-wrap:anywhere;}
      .gasu-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;}
      .gasu-badge{display:inline-flex;align-items:center;border-radius:999px;padding:3px 9px;font-size:12px;font-weight:650;border:1px solid transparent;white-space:nowrap;}
      .gasu-badge.ok{color:var(--dsw-alias-state-success-primary);background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 12%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 28%,transparent);}
      .gasu-badge.bad{color:var(--dsw-alias-state-error-primary);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 12%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 28%,transparent);}
      .gasu-badge.warn{color:var(--dsw-alias-state-warn-primary);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 14%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 30%,transparent);}
      .gasu-badge.idle{color:var(--dsw-alias-state-idle-primary);background:color-mix(in srgb,var(--dsw-alias-state-idle-primary) 12%,transparent);border-color:var(--dsw-alias-border-l2);}
      .gasu-gatelist{display:flex;flex-direction:column;gap:6px;}
      .gasu-gate{display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:9px;background:var(--dsw-alias-bg-base);font-size:13px;}
      .gasu-gate .gid{font-weight:650;min-width:32px;color:var(--dsw-alias-label-secondary);}
      .gasu-gate .gt{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
      .gasu-list{margin:0;padding-left:20px;font-size:13px;line-height:1.75;}
      .gasu-small{font-size:12px;color:var(--dsw-alias-label-secondary);line-height:1.65;}
      .gasu-err{color:var(--dsw-alias-state-error-primary);white-space:pre-wrap;font-size:13px;}
      .gasu-notice{color:var(--dsw-alias-state-success-primary);font-size:13px;}
      .gasu-warnbox{border:1px solid color-mix(in srgb,var(--dsw-alias-state-warn-primary) 35%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 9%,transparent);border-radius:10px;padding:9px 12px;font-size:13px;line-height:1.65;}
      .gasu-steps{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:5px;}
      .gasu-steps li{display:flex;gap:8px;align-items:flex-start;font-size:13px;padding:6px 8px;border-radius:8px;background:var(--dsw-alias-bg-base);}
      .gasu-steps .sid{font-weight:650;color:var(--dsw-alias-label-secondary);min-width:30px;}
      .gasu-steps .sd{display:block;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.55;}
      .gasu-split{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:14px;}
      @media (max-width:800px){.gasu-root{padding:18px 16px 36px}.gasu-split{grid-template-columns:1fr}}
    `

    async function api(suffix, init) {
      let response
      try { response = await fetch(ROUTE + suffix, { cache: 'no-store', ...(init ?? {}), headers: { accept: 'application/json', ...(init?.body ? { 'content-type': 'application/json' } : {}), ...(init?.headers ?? {}) } }) } catch { throw new Error('无法连接 GameAgentStudio 本地服务。请确认插件已启用。') }
      let json = null
      try { json = await response.json() } catch { /* handled below */ }
      if (!response.ok || json === null || json.ok !== true) {
        const e = new Error(json?.error?.message ?? `请求失败 HTTP ${response.status}`)
        e.code = json?.error?.code ?? 'HTTP'
        throw e
      }
      return json
    }

    function BrandMark({ size = 18, muted = false }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 36 36', 'aria-hidden': true, focusable: false, style: { display: 'block', flex: 'none', opacity: muted ? 0.78 : 1 } },
        h('path', { d: 'M18 3.5 30.5 10.4v12.2L18 30.5 5.5 22.6V10.4Z', fill: 'var(--dsw-alias-brand-primary)' }),
        h('circle', { cx: 12.2, cy: 12.7, r: 2.4, fill: '#f6e7c8' }), h('circle', { cx: 18, cy: 10.4, r: 2.4, fill: '#f6e7c8' }), h('circle', { cx: 23.8, cy: 12.7, r: 2.4, fill: '#f6e7c8' }),
        h('path', { d: 'M12.2 15.1 18 18.4 23.8 15.1', fill: 'none', stroke: '#f6e7c8', strokeWidth: 1.3, strokeLinecap: 'round', strokeLinejoin: 'round' }),
        h('path', { d: 'M11.4 21.3 16.1 25.2 24.8 15.9', fill: 'none', stroke: '#f0b84b', strokeWidth: 2.7, strokeLinecap: 'round', strokeLinejoin: 'round' }),
      )
    }

    function Badge({ status, t }) {
      const s = String(status ?? 'UNEVALUATED').toUpperCase()
      const tone = s === 'PASS' ? 'ok' : s === 'FAIL' ? 'bad' : (s === 'CONCERNS' || s === 'WARN') ? 'warn' : 'idle'
      return h('span', { className: `gasu-badge ${tone}` }, s === 'UNEVALUATED' ? 'UNEVALUATED' : s === 'CONCERNS' ? 'CONCERNS' : s === 'FAIL' ? 'FAIL' : s === 'PASS' ? 'PASS' : s === 'NOTRUN' ? t('notRun') : s)
    }

    function Stat({ k, v, hint }) {
      return h('div', { className: 'gasu-stat' }, h('div', { className: 'k' }, k), h('div', { className: 'v' }, v), hint ? h('div', { className: 'hint' }, hint) : null)
    }

    function StudioPage({ t }) {
      const [roots, setRoots] = useState([])
      const [pathValue, setPathValue] = useState('')
      const [root, setRoot] = useState('')
      const [data, setData] = useState(null)
      const [loading, setLoading] = useState(false)
      const [error, setError] = useState('')
      const [notice, setNotice] = useState('')
      const [busy, setBusy] = useState('')
      const [gateFilter, setGateFilter] = useState('stage')

      const load = async (target) => {
        if (!target) return
        setLoading(true); setError(''); setNotice('')
        try { const j = await api('/overview?projectRoot=' + encodeURIComponent(target)); setData(j); setRoot(target); try { localStorage.setItem('gas.ui.root', target) } catch { /* private */ } } catch (e) { setError(t('readError') + e.message); setData(null) } finally { setLoading(false) }
      }
      useEffect(() => {
        let alive = true
        ;(async () => {
          try {
            const j = await api('/workspaces')
            if (!alive) return
            const ws = j.workspaces ?? []
            setRoots(ws)
            let saved = ''; try { saved = localStorage.getItem('gas.ui.root') ?? '' } catch { /* private */ }
            const preferred = ws.find((w) => w.path === saved) || ws.find((w) => /starter|GameAgentStudio/i.test(`${w.title} ${w.path}`)) || ws[0]
            const pick = preferred?.path || j.defaultDirectory || ''
            if (pick) { setPathValue(pick); await load(pick) }
          } catch (e) { if (alive) setError(t('readError') + e.message) }
        })()
        return () => { alive = false }
      }, [])

      const act = async (suffix, body, doneKey) => {
        if (!root) { setError(t('noPath')); return }
        setBusy(suffix); setError(''); setNotice('')
        try { const j = await api(suffix, { method: 'POST', body: JSON.stringify({ ...body, projectRoot: root }) }); if (j.overview) setData(j.overview); setNotice(t(doneKey ?? 'initDone')) } catch (e) { setError(t('actionError') + e.message) } finally { setBusy('') }
      }

      const status = data?.status
      const initialized = status?.initialized === true
      const cat = data?.catalog?.gates ?? []
      const latestById = new Map((status?.gateRun?.gates ?? []).map((g) => [g.id, g.status]))
      const stageSlug = data?.playbook?.currentStage
      const stageGateSet = new Set(data?.playbook?.stage?.gates ?? [])
      const filteredGates = gateFilter === 'stage' && stageGateSet.size > 0 ? cat.filter((g) => stageGateSet.has(g.id)) : cat
      const playbook = data?.playbook
      const assets = data?.assets
      const review = status?.reviewBoard
      const crew = status?.crewBoard
      const tier = status?.studio?.tier
      const gateVerdict = status?.gateVerdict ?? 'UNEVALUATED'
      const stale = status?.gateRun?.stale === true
      const gatesAreOld = initialized && cat.length > 0 && cat.length < 20

      const loadManual = () => { const target = pathValue.trim(); if (target) load(target) }

      return h('div', { className: 'gasu-root' },
        h('style', null, CSS),
        h('div', { className: 'gasu-head' },
          h('div', { className: 'gasu-row', style: { alignItems: 'flex-start' } },
            h('div', { style: { marginTop: 2 } }, h(BrandMark, { size: 30 })),
            h('div', null,
              h('div', { className: 'gasu-title' }, t('app.title')),
              h('div', { className: 'gasu-sub' }, t('subtitle')),
            )
          ),
          h('button', { className: 'gasu-btn', disabled: loading || !root, onClick: () => load(root) }, loading ? t('loading') : t('refresh'))
        ),
        h('div', { className: 'gasu-card' },
          h('h3', null, t('project')),
          h('div', { className: 'gasu-path' },
            h('input', { className: 'gasu-input', value: pathValue, onChange: (e) => setPathValue(e.target.value), onKeyDown: (e) => { if (e.key === 'Enter') loadManual() }, placeholder: t('project'), spellCheck: false }),
            h('button', { className: 'gasu-btn primary', onClick: loadManual, disabled: loading }, loading ? t('loading') : t('read')),
            roots.length > 0 ? h('select', { className: 'gasu-select', value: roots.some((w) => w.path === pathValue) ? pathValue : '', onChange: (e) => { if (e.target.value) setPathValue(e.target.value) } },
              h('option', { value: '' }, t('pick')),
              roots.map((w) => h('option', { key: w.id || w.path, value: w.path }, `${w.title || w.path.split(/[\\/]/).pop()} — ${w.path}`)),
            ) : null
          ),
          roots.length === 0 ? h('div', { className: 'gasu-small', style: { marginTop: 6 } }, t('noRoots')) : null,
          error ? h('div', { className: 'gasu-err', style: { marginTop: 10 } }, error) : null,
          notice ? h('div', { className: 'gasu-notice', style: { marginTop: 10 } }, notice) : null,
          !root ? h('div', { className: 'gasu-small', style: { marginTop: 8 } }, t('empty')) : null
        ),
        data && !initialized ? h('div', { className: 'gasu-card' },
          h('h3', null, t('app.title')),
          h('div', { style: { fontSize: 15, fontWeight: 600 } }, t('uninitialized')),
          h('p', { className: 'gasu-small' }, t('uninitializedHint')),
          h('button', { className: 'gasu-btn primary', disabled: busy === '/init', onClick: () => act('/init', {}, 'initDone') }, busy === '/init' ? t('running') : t('init')),
        ) : null,
        initialized ? h(React.Fragment, null,
          h('div', { className: 'gasu-card' },
            h('div', { className: 'gasu-row', style: { justifyContent: 'space-between' } },
              h('div', null,
                h('div', { style: { fontSize: 18, fontWeight: 650 } }, status?.studio?.name || status?.project?.name || root),
                h('div', { className: 'gasu-sub', style: { marginTop: 2 } }, `${t('stage')}: ${status?.project?.stage ?? '—'} · ${status?.project?.genre ?? ''}`)
              ),
              h('div', { className: 'gasu-row' },
                stale ? h('span', { className: 'gasu-badge warn' }, t('stale')) : null,
                h(Badge, { status: gateVerdict, t })
              )
            ),
            stale ? h('div', { className: 'gasu-warnbox', style: { marginTop: 10 } }, t('stale')) : null,
            h('div', { className: 'gasu-grid', style: { marginTop: 12 } },
              h(Stat, { k: t('pendingScope'), v: status?.scope?.pending ?? 0, hint: (status?.scope?.pendingIds ?? []).join(', ') || '' }),
              h(Stat, { k: t('openChanges'), v: status?.changes?.open?.length ?? 0, hint: '' }),
              h(Stat, { k: t('teamCount'), v: status?.studio?.tierCount ?? 0, hint: `${t('tier')} ${tier ?? 5}` }),
              h(Stat, { k: t('gateRun'), v: status?.gateRun?.runId ? status.gateRun.runId.split('-').slice(-1)[0] : '—', hint: status?.gateRun?.runId ? status.gateRun.runId.slice(0, 22) : t('noRun') })
            ),
            h('div', { className: 'gasu-row', style: { marginTop: 12 } },
              h('span', { className: 'gasu-small' }, `${t('tier')}:`),
              [5, 12, 49].map((n) => h('button', { key: n, className: 'gasu-btn', disabled: busy === '/team-set' || tier === n, onClick: () => act('/team-set', { tier: n, reason: 'Web panel user click' }, 'tierDone') }, `${n} 人`))
            ),
            h('div', { className: 'gasu-row', style: { marginTop: 10 } },
              h('button', { className: 'gasu-btn primary', disabled: busy === '/gate-run' || !stageSlug, onClick: () => act('/gate-run', stageSlug ? { stage: stageSlug } : {}, 'runDone') }, busy === '/gate-run' ? t('running') : t('runStage')),
              h('button', { className: 'gasu-btn', disabled: busy === '/gate-run', onClick: () => act('/gate-run', {}, 'runDone') }, busy === '/gate-run' ? t('running') : t('runAll')),
              gatesAreOld ? h('button', { className: 'gasu-btn', disabled: busy === '/upgrade', onClick: () => act('/upgrade', {}, 'initDone') }, t('upgrade')) : null
            ),
            gatesAreOld ? h('div', { className: 'gasu-small', style: { marginTop: 6 } }, t('upgradeHint')) : null,
            (status?.next ?? []).length > 0 ? h('div', { style: { marginTop: 14 } }, h('h3', null, t('next')), h('ul', { className: 'gasu-list' }, status.next.map((n, i) => h('li', { key: i }, n)))) : null,
          ),
          h('div', { className: 'gasu-card' },
            h('div', { className: 'gasu-row', style: { justifyContent: 'space-between' } },
              h('h3', { style: { margin: 0 } }, t('gates')),
              h('div', { className: 'gasu-row' },
                h('button', { className: gateFilter === 'stage' ? 'gasu-btn primary' : 'gasu-btn', onClick: () => setGateFilter('stage') }, t('currentStageGates')),
                h('button', { className: gateFilter === 'all' ? 'gasu-btn primary' : 'gasu-btn', onClick: () => setGateFilter('all') }, `${t('allGates')} (${cat.length})`)
              )
            ),
            h('div', { className: 'gasu-small', style: { margin: '6px 0 10px' } }, t('gatesHint')),
            h('div', { className: 'gasu-gatelist' }, filteredGates.map((g) => h('div', { key: g.id, className: 'gasu-gate' },
              h('span', { className: 'gid' }, g.id), h('span', { className: 'gt' }, g.title),
              h(Badge, { status: latestById.has(g.id) ? latestById.get(g.id) : 'NOTRUN', t })
            ))),
            cat.length === 0 ? h('div', { className: 'gasu-small' }, 'gates.json not found') : null
          ),
          playbook ? h('div', { className: 'gasu-split' },
            h('div', { className: 'gasu-card', style: { minWidth: 0 } },
              h('h3', null, t('playbook')),
              h('div', { className: 'gasu-row', style: { marginBottom: 8 } },
                h('span', { className: 'gasu-badge idle' }, `${playbook.currentStage ?? '?'} · ${playbook.stage?.title ?? ''}`),
                h('span', { className: 'gasu-small' }, `${playbook.counts?.steps ?? 43} ${t('steps')} · ${playbook.counts?.gates ?? 20} gates · ${playbook.counts?.workflows ?? 74} ${t('workflows')}`)
              ),
              h('div', { className: 'gasu-small' }, h('b', null, `${t('stagePurpose')} `), playbook.stage?.purpose ?? ''),
              playbook.nextStep ? h('div', { className: 'gasu-warnbox', style: { marginTop: 8 } }, `${t('nextStep')} ${playbook.nextStep.id} — ${playbook.nextStep.title}${(playbook.nextStep.missingGates ?? []).length ? ` · ${playbook.nextStep.missingGates.join(', ')}` : ''}`) : null,
              h('ol', { className: 'gasu-steps', style: { marginTop: 10 } }, (playbook.steps ?? []).map((s) => h('li', { key: s.id },
                h('span', { className: 'sid' }, s.id),
                h('span', null, s.title, h('span', { className: 'sd' }, s.description ?? ''), (s.gates ?? []).length ? h('span', { className: 'sd' }, `Gates: ${s.gates.join(', ')}`) : null)
              )))
            ),
            h('div', null,
              h('div', { className: 'gasu-card' },
                h('h3', null, t('assets')),
                !assets || assets.exists !== true ? h('div', { className: 'gasu-small' }, t('assetMissing'))
                  : h(React.Fragment, null,
                    h('div', { className: 'gasu-small' }, t('assetsSummary').replace('{total}', String(assets.summary.total)).replace('{placeholder}', String(assets.summary.placeholderCount)).replace('{missing}', String(assets.summary.missingLicenseCount))),
                    h('div', { className: 'gasu-row', style: { marginTop: 6 } }, Object.entries(assets.summary.byLicense ?? {}).slice(0, 6).map(([lic, count]) => h('span', { key: lic, className: 'gasu-badge idle' }, `${lic} × ${count}`)))
                  )
              ),
              h('div', { className: 'gasu-card' },
                h('h3', null, t('reviewBoard')),
                review ? h('div', { className: 'gasu-row' }, h(Badge, { status: review.verdict, t }), h('span', { className: 'gasu-small' }, review.evaluatedAt ?? ''))
                  : h('div', { className: 'gasu-small' }, t('reviewNone')),
                h('h3', { style: { marginTop: 12 } }, t('crew')),
                crew ? h('div', { className: 'gasu-small' }, `${crew.goal ?? ''} · ${crew.total ?? 0} tasks · ready ${ (crew.ready ?? []).join(', ') || '—'}`) : h('div', { className: 'gasu-small' }, t('crewNone'))
              )
            )
          ) : null,
          h('div', { className: 'gasu-card' },
            h('div', { className: 'gasu-small' }, t('copyHint')),
            h('div', { className: 'gasu-small', style: { marginTop: 4 } }, t('boundary'))
          ),
        ) : null
      )
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'gameAgentStudio: locale dictionaries')
        const t = ctx.locale.bind(NS)
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist', id: PANEL_ID, order: 8, label: () => t('nav.title'), locale: NS,
        }, (owner = {}) => h(BrandMark, { size: owner.size ?? 18, muted: owner.active !== true })))
        ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID, locale: NS }, () => h(StudioPage, { t })))
      },
    }
  },
})
