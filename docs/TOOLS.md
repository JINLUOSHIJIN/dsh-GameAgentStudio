# 工具参考（20 个 `gas_*`）

所有工具都接受可选参数 `projectRoot`（字符串）：游戏项目根目录；省略时使用当前会话的工作目录。改动类工具只接受**项目内相对路径**。

## 快速约定

- 开始任何游戏项目工作前先调用 `gas_status`；未初始化则调用 `gas_init`。
- 不要替用户做范围取舍或签收；`gas_scope_decide` 与 `gas_gate_signoff` 必须带用户的真实原话 `userQuote`。
- `PASS` / `CONCERNS` / `FAIL` / `UNEVALUATED` 是四种不同状态：缺证据 = `UNEVALUATED`，绝不等于 `PASS`；`CONCERNS` 需要下注（`bet`）、回滚成本（`rollbackCost`）与复查时间（`recheckAt`）。
- 所有返回值都是 JSON 对象；报告与证据写入 `.studio/`。

## 初始化与状态

### `gas_init`

初始化游戏项目的 `.studio/`：创建 `studio.json`（默认 5 人档位）、`scope.json`、含 20 道门禁的 `gates.json`，以及 `runs/`、`changes/`、`backups/` 目录。幂等，不覆盖已有状态文件。

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `name` | string | 否 | 工作室/项目显示名；默认取目录名 |
| `projectRoot` | string | 否 | 项目根目录 |

### `gas_status`

只读状态快照：是否已初始化、项目信息（`project.yaml` 的 name / stage / genre / engine / qualityGates / agentsPool）、当前档位与在册角色数、待决范围变更、开放改动事务、最近门禁运行（含是否因规则变化而过期）、可选的只读 `crew-board.json` / `production/evidence/board.json` 摘要，以及建议下一步。

无额外参数。

### `gas_upgrade`

把内置 20 道门禁（G01..G20）合并进已有的旧版 `.studio/gates.json`。合并前先写带时间戳的 `gates.json` 备份；保留自定义门禁、历史运行、范围与改动记录。幂等。

无额外参数。

## 团队与角色

### `gas_team`

读取当前声明式团队档位与名册（5 / 12 / 49）。

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `tier` | integer（`5` \| `12` \| `49`） | 否 | 只预览该档位的名册，不改变保存的档位 |

### `gas_team_set`

切换 `.studio/studio.json` 中的声明式团队档位，返回新增/移除角色并记录档位历史。

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `tier` | integer（`5` \| `12` \| `49`） | 是 | 目标档位 |
| `reason` | string | 否 | 切换原因（如用户指示、阶段扩展） |

> 只改声明式名单，不 spawn 或删除代理，也不删除任何设计/制作状态。

### `gas_role`

返回角色卡：中文标题、分组、摘要、档位归属以及中文边界卡（`owns` / `notOwns` / `blocksWhen` / `tone`）。全部 49 个角色都有边界卡。

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `role` | string | 是 | 角色 id，如 `producer`、`creative-director`、`lead-programmer`、`art-director`、`qa-lead`、`systems-designer`、`ui-programmer` |

### `gas_team_brief`

把角色边界卡与项目实时状态（阶段、最近门禁裁决、待决范围提醒等）拼成可直接发给子代理的任务提示词。不 spawn 代理；把返回的提示词交给 DSH 标准 subagent / team 工具。

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `roleId` | string | 是 | 角色 id |
| `task` | string | 是 | 分配给该角色的任务 |
| `acceptance` | string[] | 否 | 验收标准列表 |

## 范围变更

### `gas_scope_request`

把可能新增或变更范围的需求记入 `.studio/scope.json`，状态为 `pending_user_decision`。不修改设计文档、不开始工作。之后应向用户说明 `cut_scope` / `extend_time` / `reduce_quality` 取舍并等待真实决定。

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `title` | string | 是 | 需求简述 |
| `detail` | string | 否 | 需求内容与已知约束 |
| `requestedBy` | string | 否 | 提出人，默认 `user` |
| `sourceQuote` | string | 否 | 用户原话（如有） |
| `impact` | string | 否 | 已知范围/进度/质量影响 |
| `stage` | string | 否 | 项目阶段；默认取 `project.yaml` 的 stage |

### `gas_scope_decide`

记录用户对某条待决范围变更的真实决定。仅在用户明确表态后调用。

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `id` | string | 是 | 范围变更 id，如 `SC-0001` |
| `decision` | string（`accepted` \| `rejected`） | 是 | 用户决定 |
| `userQuote` | string | 是 | 用户真实决定原话（逐字） |
| `tradeoff` | string（`cut_scope` \| `extend_time` \| `reduce_quality`） | 接受时必填 | 取舍方式 |
| `note` | string | 否 | 备注 |
| `decidedBy` | string | 否 | 记录人/决定人 |

### `gas_scope_list`

列出 `.studio/scope.json` 的范围变更台账。

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `status` | string（`pending_user_decision` \| `accepted` \| `rejected`） | 否 | 按状态筛选 |

## 门禁与签收

### `gas_gates`

只读返回项目门禁规则（id、阶段、标题、检查项、是否需签收、当前规则集 SHA-256）与最近 3 次运行摘要。

无额外参数。

### `gas_gate_run`

运行 `.studio/gates.json` 中的门禁，按真实文件/证据生成报告并写入 `.studio/runs/<runId>/report.json`（包含规则集哈希与产物哈希），返回四态裁决（`PASS` / `CONCERNS` / `FAIL` / `UNEVALUATED`）与 `runId`。不会运行引擎测试、游戏或浏览器。

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `gateIds` | string[] | 否 | 只运行指定门禁（如 `["G01"]`）；默认全部 |
| `stage` | string | 否 | 按阶段筛选：`concept` / `systems` / `technical` / `preproduction` / `production` / `polish` / `release` |

### `gas_gate_signoff`

记录用户对需要签收的门禁（如 G20 上线签收）的真实决定；记录绑定当前 `gates.json` 哈希，之后修改门禁规则会使签收失效。需再次 `gas_gate_run` 才会应用新签收。

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `gateId` | string | 是 | 门禁 id，如 `G20` |
| `decision` | string（`pass` \| `concerns`） | 是 | 用户决定 |
| `userQuote` | string | 是 | 用户真实决定原话 |
| `bet` | string | `concerns` 时必填 | 下注内容 |
| `rollbackCost` | string | `concerns` 时必填 | 失败时回滚代价 |
| `recheckAt` | string | `concerns` 时必填 | 复查时间 |
| `evidenceRunId` | string | 否 | 该签收引用的已有运行 id（对应报告必须存在） |
| `signedBy` | string | 否 | 记录人 |

### `gas_playbook`

返回 7 阶段（`concept` → `release`）、43 步、20 门禁、74 个工作流 id 的工作流手册。无参数时根据项目当前阶段返回该阶段步骤、下一步与门禁映射。

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `stage` | string | 否 | 阶段筛选（`concept` / `systems` / `technical` / `preproduction` / `production` / `polish` / `release`） |
| `stepId` | string | 否 | 查询指定步骤，如 `S01`..`S43` |
| `includeWorkflows` | boolean | 否 | 同时返回 74 个工作流名称 |

## 改动事务

### `gas_change_begin`

编辑前开始事务：把列出的项目相对路径快照到 `.studio/changes/<editId>/files/`，并写入带 SHA-256 与可选基线 run 的 `manifest.json`。拒绝越界路径、受保护目录（`.studio/`、`.git/`、`node_modules/` 等）以及与其他开放事务重叠的文件。

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `intent` | string | 是 | 清晰说明本次改动意图（建议一次只改一个变量/变更） |
| `files` | string[] | 是 | 即将编辑的项目相对路径（可包含尚不存在的新文件） |
| `baselineRunId` | string | 否 | 可选：之前的 `gas_gate_run` id，用于回滚后对比 |
| `acceptance` | string[] | 否 | 可检查的验收说明 |

### `gas_change_commit`

在编辑被接受后提交事务；记录当前文件哈希与改动路径，可选附加项目内证据路径。没有证据的提交会带告警，不构成 `PASS`。备份保留用于审计。

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `editId` | string | 是 | 事务 id |
| `evidence` | string[] | 否 | 已存在的证据路径（相对项目根目录，如门禁报告 `report.json` 或测试日志） |
| `note` | string | 否 | 备注 |

### `gas_change_rollback`

从快照恢复本次事务涉及的文件（开放、已提交或此前失败的事务均可），删除原本不存在的文件，逐文件比对 SHA-256 与快照；除非 `recheck: false`，还会运行一次新的文档门禁复查并返回新的 `runId` 与裁决。返回 `allMatch` 表示是否精确恢复；不要在全为 `false` 时声称已恢复。

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `editId` | string | 是 | 事务 id |
| `recheck` | boolean | 否 | 恢复后是否运行复查；默认 `true` |

### `gas_change_list`

列出 `.studio/changes` 中的改动事务，新的在前。

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `status` | string（`open` \| `committed` \| `rolled_back` \| `rollback_failed`） | 否 | 按状态筛选 |

## 素材与许可

### `gas_asset_register`

在 `.studio/assets-index.jsonl` 中新增或更新素材记录：id、可选路径/类型/标签、许可（G12/G19 通过所必需）、来源、占位标记、是否需署名及署名/作者。不执行购买或下载，只记录事实。

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `id` | string | 是 | 素材 id |
| `path` | string | 否 | 素材路径 |
| `type` | string | 否 | 素材类型（如 sprite / audio / font） |
| `tags` | string[] | 否 | 标签 |
| `license` | string | 否 | 许可标识（缺失会导致许可类门禁不通过） |
| `source` | string | 否 | 来源 |
| `placeholder` | boolean | 否 | 是否为白盒/占位素材；替换后应清除 |
| `attributionRequired` | boolean | 否 | 是否要求署名 |
| `attribution` | string | 否 | 署名文本 |
| `author` | string | 否 | 作者 |
| `notes` | string | 否 | 备注 |

### `gas_assets`

读取素材索引与许可/占位摘要：总数、占位数量、缺许可数量、需署名数量、按类型/许可统计、问题素材列表，以及可选的筛选结果。

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `type` | string | 否 | 按类型筛选 |
| `tag` | string | 否 | 按标签筛选 |
| `license` | string | 否 | 按许可筛选 |
| `placeholder` | boolean | 否 | 按是否占位筛选 |
| `limit` | integer（1–100） | 否 | 返回条数上限 |

## 示例：一次受控改动

```json
// 1. 开始事务
{ "intent": "把首版范围里的 Boss 数量改为 1", "files": ["production/00-onepager.md"] }

// 2. 编辑文件后运行门禁
{ "stage": "concept" }

// 3. 有证据才提交；否则回滚并复查
{ "editId": "edit-0001", "evidence": [".studio/runs/run-.../report.json"] }
```

对应的 Agent 工具调用为 `gas_change_begin` → 编辑 → `gas_gate_run` → `gas_change_commit` / `gas_change_rollback`。
