# dsh-GameAgentStudio · 游戏团队工作台

[English overview](./README.en.md) · [工具参考](./docs/TOOLS.md) · [架构](./docs/ARCHITECTURE.md) · [发布说明](./RELEASE.md)

面向 **DeepSeek Harness（DSH）** 的游戏开发团队控制面插件：把团队、范围、门禁、资产与改动事务收进项目本地的 `.studio/`，并在 DSH Web 侧栏提供「游戏团队」工作台。

零运行时依赖、无网络请求、无遥测，不改变 DSH 的权限策略。插件只读写游戏项目目录内的 `.studio/` 状态，不主动派生代理、不运行游戏、不替用户签收。

## 功能特性

- **20 个 `gas_*` Agent 工具**：覆盖项目初始化、状态快照、团队档位、范围变更台账、20 道门禁、改动事务、素材许可审计与团队简报。
- **20 道生命周期门禁（G01–G20）**：7 个阶段（concept / systems / technical / preproduction / production / polish / release），四态裁决 `PASS` / `CONCERNS` / `FAIL` / `UNEVALUATED`。缺少证据始终为 `UNEVALUATED`，不会默认为 `PASS`。
- **49 岗位 5 / 12 / 49 档位名册**：每个岗位都有中文边界卡（`owns` / `notOwns` / `blocksWhen` / `tone`）；切换档位只修改声明式名单，不删除任何设计或制作状态。
- **范围变更台账**：新增需求先记为 `pending_user_decision`；记录用户真实决定为 `accepted` / `rejected`，接受时必须选择取舍（`cut_scope` / `extend_time` / `reduce_quality`）。
- **改动事务**：`gas_change_begin` 在修改前快照文件与基线；`gas_change_commit` 需附证据；`gas_change_rollback` 恢复快照并自动执行一次门禁复查。
- **素材许可审计**：登记素材许可、占位标记与署名要求，供 G12 / G19 等门禁判定。
- **用户签收**：`gas_gate_signoff` 绑定当前 `gates.json` 哈希与用户原话；`CONCERNS` 必须给出 `bet` / `rollbackCost` / `recheckAt`，规则变更后旧签收自动失效。
- **7 阶段工作流手册**：`gas_playbook` 按项目当前阶段返回 43 个步骤、74 项工作流与门禁映射。
- **Web 工作台**：侧栏「游戏团队」展示项目概览、门禁一览、工作流手册、素材索引与可选的只读看板摘要，并提供显式按钮操作。

## 安装

要求 DSH `^0.3.0-rc.1 || ^0.4.0-rc.1 || ^0.4.1-alpha.1`，Node.js 24；宿主无额外运行时依赖。

```bash
# GitHub 源
dsh plugin --profile web add github:JINLUOSHIJIN/dsh-GameAgentStudio

# GitHub Release 预构建包
dsh plugin --profile web add https://github.com/JINLUOSHIJIN/dsh-GameAgentStudio/releases/download/v0.4.0/dsh-game-agent-studio-0.4.0.tgz

# 本地目录
dsh plugin --profile web add ./dsh-GameAgentStudio
```

安装后在 DSH Web 侧栏打开 **游戏团队**。卸载不会删除项目的 `.studio/` 状态：

```bash
dsh plugin --profile web remove dsh-game-agent-studio
```

### DSHM 平板插件市场

- 在 **插件市场（dshmarket）→ 设置 → 高级 → 插件目录** 中添加：
  `https://raw.githubusercontent.com/JINLUOSHIJIN/dsh-GameAgentStudio/main/dshmarket-catalog.json`
- 或在 **发现 → 索引源** 中添加格式 1 索引：
  `https://raw.githubusercontent.com/JINLUOSHIJIN/dsh-GameAgentStudio/main/index.json`

`dshmarket-catalog.json` 用于 dshmarket 自定义目录，`index.json` 用于 DSH Discover，两者格式不同，请勿混用。详见 [docs/DSHM-MARKET.md](./docs/DSHM-MARKET.md)。

## 使用

1. 开始游戏项目时先调用 `gas_status`；未初始化则调用 `gas_init`。
2. 使用 `gas_playbook` 查看当前阶段步骤与下一道门禁。
3. 用户提出新增需求时先调用 `gas_scope_request`，说明取舍选项并等待真实决定后再调用 `gas_scope_decide`，不要替用户决定。
4. 修改设计或代码前调用 `gas_change_begin({ intent, files })`；修改后运行真实检查与 `gas_gate_run`，证据齐全才 `gas_change_commit`，否则 `gas_change_rollback` 并处理复查结果。
5. 使用 `gas_team_brief` 生成包含角色边界与实时状态的任务提示词，再交给 DSH 标准的 subagent / team 工具执行；插件本身不派生代理。
6. 需要签收的门禁由用户明确表态后，使用 `gas_gate_signoff` 记录原话，再调用 `gas_gate_run` 使签收生效。

### Agent 工具一览

- **初始化与状态**：`gas_init`、`gas_status`、`gas_upgrade`
- **团队与角色**：`gas_team`、`gas_team_set`、`gas_role`、`gas_team_brief`
- **范围与门禁**：`gas_scope_request`、`gas_scope_decide`、`gas_scope_list`、`gas_gates`、`gas_gate_run`、`gas_gate_signoff`
- **改动事务**：`gas_change_begin`、`gas_change_commit`、`gas_change_rollback`、`gas_change_list`
- **资产与手册**：`gas_asset_register`、`gas_assets`、`gas_playbook`

完整参数、读写性质与行为说明见 [docs/TOOLS.md](./docs/TOOLS.md)。

## Web 工作台

在 DSH Web 左侧导航点击 **游戏团队**：

- 输入项目根目录（或从已登记工作区选择）并点击「读取」；
- 查看项目概览、门禁一览、工作流手册、素材索引摘要与可选的只读 Foundry 看板；
- 使用按钮执行「初始化工作室」「跑当前阶段门禁」「跑全部门禁」「切换团队档位（5 / 12 / 49）」「升级到 20 门禁」。

工作台数据来自 `/__game-agent-studio/*` 本地路由，仅接受 loopback 与同源请求；GET 接口只读，写操作只在点击按钮时调用。输入的项目路径保存在浏览器 `localStorage`。

## 数据与安全边界

- 项目状态只写入 `<projectRoot>/.studio/`：`studio.json`、`scope.json`、`gates.json`、`runs/<runId>/report.json`、`changes/<editId>/manifest.json` 与 `files/`、`assets-index.jsonl`、`signoffs.json`。
- 可选只读输入：`project.yaml`、`.dsh/memory/crew-board.json`、`production/evidence/board.json`；缺失时相关门禁保持 `UNEVALUATED`。
- 改动事务仅接受项目内相对路径，拒绝绝对路径、`..` 越界以及 `.studio/`、`.git/`、`node_modules/` 等受保护路径。
- 门禁报告记录规则集 SHA-256 与相关文件哈希；规则变更后旧运行会被判为过期，旧签收失效。
- 不做网络请求，不携带遥测，不收集凭据；不修改 DSH 的审批、沙箱或权限策略。
- `examples/night-harbor` 是可复制试用的最小示例项目，不包含 `.studio/` 或第三方素材。

## 兼容性

| 项目 | 说明 |
| --- | --- |
| DSH | `^0.3.0-rc.1 \|\| ^0.4.0-rc.1 \|\| ^0.4.1-alpha.1` |
| Node.js | 24+ |
| 运行时验证 | DSH `0.3.0-rc.4`、`0.3.0-rc.5`、`0.4.0-rc.1` |

更宽范围是兼容声明，不代表每个中间版本均已逐版实机回归。

## 已知限制

- 门禁只根据项目文件、看板证据与签收判定，不执行引擎测试、不运行游戏、不打开浏览器验证；引擎、试玩、性能等证据需由使用方写入 `production/evidence/board.json` 或项目内文件，否则相关门禁为 `UNEVALUATED`。
- 插件是团队控制面，不是任务调度器；需要执行任务时使用 DSH 标准 subagent / team 工具。
- `CONCERNS` 不是通过，必须记录 `bet` / `rollbackCost` / `recheckAt`；`UNEVALUATED` 不等于 `PASS`。
- 工作台是概览与显式操作面板，不替代对话、代码编辑或完整项目管理工具。

## 文档

- [工具参考](./docs/TOOLS.md) · [架构说明](./docs/ARCHITECTURE.md) · [DSHM 接入](./docs/DSHM-MARKET.md)
- [发布说明](./RELEASE.md) · [致谢与来源](./CREDITS.md) · [English overview](./README.en.md)

## 开发与测试

```bash
node --check index.js
node --check client.js
node --test --test-isolation=none test/*.test.mjs
```

`test/static.test.mjs` 同时校验发布元数据、目录 JSON、图标文件，以及公开文本不包含本机绝对路径或凭据模式。

## 许可证

[MIT](./LICENSE)
