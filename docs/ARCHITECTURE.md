# 架构说明

## 总览

```text
DSH Host（Node 24）
├─ index.js（插件入口，name = "dsh-game-agent-studio"）
│  ├─ ctx.tools.register(...) × 20 个 gas_* 工具
│  ├─ ctx.inject(['systemPrompt']) → systemPrompt.context({ name: "game-agent-studio" })
│  ├─ ctx.inject(['webServer'])   → /__game-agent-studio/* 同源 JSON 路由
│  └─ src/core/*（门禁评估、范围台账、团队、改动事务、素材、手册、简报）
│
├─ 项目目录/
│  ├─ project.yaml（可选只读）
│  ├─ production/evidence/board.json（可选只读）
│  ├─ .dsh/memory/crew-board.json（可选只读）
│  └─ .studio/（插件唯一写入位置）
│
└─ Web 客户端（client.js，window.__ModuleLoader__.load）
   ├─ ctx.locale.register(NS, { zh, en })
   ├─ ctx.slots.inject('sidebar.panellist') → 「游戏团队」侧栏入口
   └─ ctx.slots.inject('main') → 游戏团队工作台（原生 React 元素 h，无外部依赖）
```

插件采用 DSH host-only bundle 形式：

- `package.json` 的 `dsh.bundle.patch` 指向 `cordis.patch.yml`，在宿主树中插入 id 为 `game-agent-studio`、名称为 `dsh-game-agent-studio` 的条目。
- `dsh.client` 声明 `platform: "web"`、`immediately: true` 以及 `@deepseek-ai/dsh-client-ui-slots` / `@deepseek-ai/dsh-client-locale` / `@deepseek-ai/dsh-client-ui-conversation` 注入。
- 插件没有运行时依赖，源码全部是 ESM（`type: "module"`），只使用 Node 内置模块（`node:fs/promises`、`node:path`、`node:crypto`、`node:url`）。

## Host 入口（`index.js`）

- `export const name = 'dsh-game-agent-studio'`
- `export const inject = ['tools']`
- `export function apply(ctx, config = {})` 注册工具；随后通过 `ctx.inject(['systemPrompt'], ...)` 注册提示上下文 `game-agent-studio`（order `232`、`interpolate: false`），通过 `ctx.inject(['webServer'], ...)` 注册路由。`ctx.effect` 用于在插件卸载时自动清理工具、上下文与路由。
- `resolveRoot(ctx, exec, requested)`：有显式 `projectRoot` 时以当前工作目录解析；否则优先使用 `ctx.get('workingDirectory').ensure(...)` 的会话工作目录，回退到 `process.cwd()`。

`systemPrompt.context` 的文本会告知模型：先 `gas_status`；未初始化时 `gas_init`；范围变更先 `gas_scope_request` 并等待用户决定；改动前先 `gas_change_begin`，证据齐全才 commit，否则 rollback 并复查；签收必须使用用户原话；缺证据为 `UNEVALUATED`。

## 核心模块（`src/core/`）

| 文件 | 职责 |
|---|---|
| `studio.js` | 初始化、状态摘要、团队档位与角色卡、范围台账、门禁规则加载/升级、运行门禁、签收 |
| `gates.js` | 规则集加载（含 SHA-256）、静态/动态检查、证据读取、四态裁决、报告生成 |
| `changes.js` | 改动事务 begin / commit / rollback / list 与快照备份 |
| `assets.js` | 素材索引读写、许可/占位/署名统计 |
| `playbook.js` | 按阶段/步骤查询 7 阶段 43 步 74 工作流手册 |
| `team-brief.js` | 角色边界卡 + 实时状态 → 子代理提示词 |
| `paths.js` | 项目相对路径校验（拒绝绝对路径、`..` 越界、盘符路径）、JSON 读写、SHA-256、时间工具 |

数据文件（只读快照，构建时写入 `src/data/`）：

- `roster.json`：49 个角色的 id、中文标题、分组、摘要、英文索引描述、档位归属与中文边界卡；`tiers` 为 5 / 12 / 49 三层。
- `playbook.json`：7 阶段、43 步、20 门禁映射与 74 个工作流 id。
- `gates-v2.json`：内置 20 道生命周期门禁（G01..G20）的默认规则。

## 门禁模型

1. `.studio/gates.json` 定义规则集（`gates[]`、schema/version 与自定义字段）。加载时计算规则集文件的 SHA-256。
2. `gas_gate_run` 对每个门禁执行检查：
   - 门禁的产物/文本/JSON/动态条件来自项目文件检查；
   - 外部证据（如 `production/evidence/board.json`）只读取真实存在的内容，不凭空生成；
   - 需要签收的门禁（如 G20）读取 `.studio/signoffs.json` 中与**当前规则集哈希**匹配的签收记录。
3. 每个门禁返回四种状态之一：
   - `PASS`：所有要求的检查通过且证据存在；
   - `CONCERNS`：存在已记录的、带下注/回滚成本/复查时间的用户签收；
   - `FAIL`：存在明确失败；
   - `UNEVALUATED`：证据不足或未运行，**不是** `PASS`。
4. 运行结果写入 `.studio/runs/<runId>/report.json`，包含 `runId`、`ruleSetSha256`、各门禁状态与产物哈希。若 `gates.json` 之后发生变化，该运行会被识别为过期（stale）。
5. 签收（`gas_gate_signoff`）绑定当前规则集哈希；修改规则后旧签收失效，需要重新获取用户决定。

## 改动事务模型

1. `gas_change_begin({ intent, files, baselineRunId?, acceptance? })`
   - 校验每个路径为项目内相对路径，拒绝 `.studio/`、`.git/`、`node_modules/` 等受保护位置；
   - 拒绝与另一个开放事务重叠的文件；
   - 把现有文件复制到 `.studio/changes/<editId>/files/`（新文件只记录“原本不存在”）；
   - 在 `manifest.json` 记录每个文件的编辑前 SHA-256、基线 run 与意图。
2. `gas_change_commit({ editId, evidence?, note? })`
   - 记录当前文件哈希、变化路径、证据路径与备注；没有证据的提交会带告警。
3. `gas_change_rollback({ editId, recheck? })`
   - 按快照恢复文件、删除原本不存在的文件，逐一比对 SHA-256，得到 `allMatch`；
   - 默认运行一次新的门禁复查，并在事务中记录新的 `runId` 与裁决。
4. `gas_change_list` 可按 `open` / `committed` / `rolled_back` / `rollback_failed` 筛选。

## Web 路由（`src/host-routes.js`）

前缀 `/__game-agent-studio`：

| 方法 | 路径 | 作用 |
|---|---|---|
| GET | `/workspaces` | 可选的已登记工作区列表 + 默认工作目录 |
| GET | `/overview?projectRoot=...` | 状态、门禁目录、手册、素材摘要、团队与（若已初始化）运行摘要 |
| POST | `/init` | 初始化 `.studio/` |
| POST | `/gate-run` | 运行当前阶段或全部/指定门禁 |
| POST | `/team-set` | 切换团队档位并写入历史 |
| POST | `/upgrade` | 合并 20 门禁到旧 `gates.json` |

安全控制：

- 仅接受 loopback authority（`localhost`、`127.0.0.1`、`[::1]`）且要求同源：无 `Origin` 的同机请求允许，`Origin` 必须匹配同一 loopback authority 或 `dsh-app:` 协议；否则返回 `403`。
- JSON 请求体上限 64 KiB；非法 JSON 返回 `400`；错误统一为 `{ ok: false, error: { code, message } }`。
- 响应使用 `no-store`、`nosniff`，不返回 HTML。
- 路由只在宿主 Web 服务器已启动时挂载；不监听额外端口。

## Web 客户端（`client.js`）

- 通过 `window.__ModuleLoader__.load({ id: 'dsh-game-agent-studio', ... })` 注册客户端模块，不包含任何静态 `import`，兼容 DSH 客户端模块加载器。
- `inject: ['slots', 'locale']`：
  - `ctx.locale.register('gameAgentStudio', { zh, en })` 注册中英文字典并绑定 `t`；
  - `ctx.slots.inject('sidebar.panellist', ...)` 注册侧栏项 `id: 'game-agent-studio'`、`order: 8`，标题来自 `nav.title`（中文「游戏团队」）；
  - `ctx.slots.inject('main', ...)` 以 `key: 'game-agent-studio'` 注册主面板，渲染 `StudioPage`。
- 工作台使用宿主提供的 React 绑定与 `h(...)` 原生元素，不引入第三方 UI 库；样式通过组件内 `<style>` 注入，使用宿主 CSS 变量（`--dsw-alias-*`）并带浅/深色回退。
- `useEffect` 首次读取 `/workspaces`，优先使用 `localStorage['gas.ui.root']` 中保存的项目根目录，其次匹配名称含 starter/GameAgentStudio 的工作区，再次使用默认目录；支持手动输入目录并保存。
- 所有写操作都通过按钮触发，执行后刷新概览；加载/错误/完成状态显示在界面中。

## 数据与安全

- 插件不引入网络请求、遥测或第三方依赖；不读写 DSH 配置、权限或凭据。
- 状态只存在于项目 `.studio/` 与浏览器 localStorage 的单个键 `gas.ui.root`。
- `.studio/` 是项目私有运行态，不建议提交到版本库（示例项目不包含 `.studio/`）。
- 角色与工作流数据为构建时静态 JSON；上游归属见 `CREDITS.md`。

## 版本兼容

- `engines.dsh: ^0.3.0-rc.4 || ^0.4.0-rc.1` 覆盖 `0.3.0-rc.4`、`0.3.0-rc.5`、`0.4.0-rc.1`。
- 宿主侧只依赖 `tools`、`systemPrompt`、`webServer` 与可选的 `workingDirectory` / `workspaceRegistry` 服务；这些服务在 0.3.x 与 0.4.0-rc.1 的调用方式一致。
- 客户端侧只依赖 `slots` 与 `locale` 两个注入点，以及 `window.__ModuleLoader__.load` 工厂约定。
- 详细验证记录见 `RELEASE.md`。
