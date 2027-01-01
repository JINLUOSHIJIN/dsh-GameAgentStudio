# dsh-GameAgentStudio · 游戏团队工作台

> **0.4.0（2027-01-01）兼容性更新**：`engines.dsh` 扩展为 `^0.3.0-rc.1 || ^0.4.0-rc.1 || ^0.4.1-alpha.1`，覆盖 DSH 0.3.0-rc.1 起的 0.3.x、0.4.0-rc.1 至 0.4.1-alpha.1，以及后续 0.4.x 正式版。0.3.0 已在 DSH 0.3.0-rc.4、0.3.0-rc.5 与 0.4.0-rc.1 完成运行时验证；本次同时保留并跑通 34 项单元测试。扩展区间是兼容声明更新，不等同于逐版本完成实机回归。

[English overview](README.en.md) · [发布说明](RELEASE.md) · [工具参考](docs/TOOLS.md) · [架构](docs/ARCHITECTURE.md) · [DSHM 接入](docs/DSHM-MARKET.md)

> DeepSeek Harness（DSH）的游戏开发团队控制面插件：把**团队、范围、门禁、资产、改动事务**收进项目本地的 `.studio/`，并在 DSH Web 中提供侧栏「游戏团队」工作台。声明支持 DSH `^0.3.0-rc.1 || ^0.4.0-rc.1 || ^0.4.1-alpha.1`。

零运行时依赖、无网络请求、不改 DSH 权限设置。插件只读写游戏项目目录内的 `.studio/` 状态，不 spawn 代理、不运行游戏、不替用户签收。

## 功能

- **20 个 `gas_*` Agent 工具**：覆盖项目初始化、状态快照、团队档位、范围变更台账、20 道门禁、改动事务、素材许可审计与团队简报。
- **20 道生命周期门禁（G01..G20）**：7 个阶段（concept / systems / technical / preproduction / production / polish / release），**四态裁决** `PASS` / `CONCERNS` / `FAIL` / `UNEVALUATED`。缺证据就是 `UNEVALUATED`，不是 `PASS`。
- **49 岗位 5 / 12 / 49 档位名册**：每个岗位都有中文边界卡（`owns` / `notOwns` / `blocksWhen` / `tone`），切换档位只改声明式名单，不删除任何设计或制作状态。
- **范围变更台账**：新增需求先记 `pending_user_decision`，等用户真实决定后记录 `accepted` / `rejected`；接受时必须选择取舍（`cut_scope` / `extend_time` / `reduce_quality`）。
- **改动事务**：`gas_change_begin` 在修改前快照文件与基线；`gas_change_commit` 需附证据；`gas_change_rollback` 恢复快照并自动跑一次新的门禁复查。
- **素材许可审计**：`gas_asset_register` 登记许可、占位标记与署名要求，供 G12 / G19 判定。
- **用户签收**：`gas_gate_signoff` 绑定当前 `gates.json` 哈希与用户原话；`CONCERNS` 必须给出 `bet` / `rollbackCost` / `recheckAt`；改规则后签收自动失效。
- **7 阶段 43 步 74 工作流手册**：`gas_playbook` 根据项目当前阶段给出步骤、下一步与门禁映射。
- **Web 工作台**：DSH Web 侧栏的「游戏团队」入口，展示项目概览、门禁一览、工作流手册、素材索引与可选的只读看板摘要，并提供显式按钮操作。

## 安装

运行要求：DSH `^0.3.0-rc.1 || ^0.4.0-rc.1 || ^0.4.1-alpha.1`（声明范围覆盖 0.3.0-rc.1 至 0.3.x、0.4.0-rc.1 至 0.4.1-alpha.1 及后续 0.4.x 正式版）；Node 24。宿主没有额外运行时依赖。

### DSH / DSHM 插件安装器

```bash
dsh plugin --profile web add github:JINLUOSHIJIN/dsh-GameAgentStudio
```

安装本地目录或 Release 压缩包：

```bash
dsh plugin --profile web add ./dsh-GameAgentStudio
dsh plugin --profile web add ./dsh-game-agent-studio-0.3.0.tgz
```

安装完成后在 DSH Web 的侧栏出现 **游戏团队**；插件加载了 20 个 `gas_*` 工具与 `game-agent-studio` 系统提示上下文。

### DSHM 平板应用

DSHM 的「插件市场」基于 dshmarket，管理页「发现」是 DSH 官方 Discover（只接受 `format: 1` 索引源）。按以下任一方式接入：

**方式 A（推荐）：在 dshmarket 中添加自定义目录**（需要 dshmarket ≥ 1.78.0；DSHM 1.2.2 镜像版本已满足）

1. 打开 DSHM → **插件市场** → 进入 dshmarket 管理页，找到 **设置 / 高级 / 自定义目录（Plugin catalogs）** → **添加目录**。
2. 填入下列任一目录地址：

   ```text
   https://raw.githubusercontent.com/JINLUOSHIJIN/dsh-GameAgentStudio/main/dshmarket-catalog.json
   https://gcore.jsdelivr.net/gh/JINLUOSHIJIN/dsh-GameAgentStudio@v0.3.0/dshmarket-catalog.json
   https://cdn.jsdelivr.net/gh/JINLUOSHIJIN/dsh-GameAgentStudio@v0.3.0/dshmarket-catalog.json
   ```

   > `raw.githubusercontent.com` 始终读取最新版；jsDelivr / Gcore 的 `@main` 有 CDN 缓存，建议固定到 `@v0.3.0` 标签。

3. 回到插件市场，刷新/打开目录页，找到 **GameAgentStudio 游戏团队工作台**，点击安装即可（目录条目的安装源为 `github:JINLUOSHIJIN/dsh-GameAgentStudio`，端侧安装器直接拉取 GitHub 仓库，不需要本地构建）。

**方式 B：在官方 Discover 添加格式化 1 索引源**

```text
https://raw.githubusercontent.com/JINLUOSHIJIN/dsh-GameAgentStudio/main/index.json
https://gcore.jsdelivr.net/gh/JINLUOSHIJIN/dsh-GameAgentStudio@v0.3.0/index.json
https://cdn.jsdelivr.net/gh/JINLUOSHIJIN/dsh-GameAgentStudio@v0.3.0/index.json
```

> `index.json` 是 `format: 1` 文档，锁定了发布版本对应的 GitHub 提交。不要拿 `dshmarket-catalog.json` 当索引源添加，格式不同。官方「发现」的安装走 DSH 自身的插件管理器（git spec）；在 DSHM 平板端若安装阶段报错，请改用方式 A 或方式 D。

**方式 C：公共目录（已提交收录 PR，等待仓库满 24 小时）**

已向 [awesome-dsh-plugin](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin) 提交收录 PR（[#28746](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/pull/28746)）。该仓库要求被收录的 GitHub 仓库创建满 24 小时，PR 的 Submission gate 会在条件满足后自动重跑并通过；合并前请使用方式 A、B 或 D，合并后可直接在 DSHM / DSH 的公共插件市场搜到 **GameAgentStudio**。

**方式 D：在 DSHM 插件安装器直接粘贴 GitHub 源**

```text
github:JINLUOSHIJIN/dsh-GameAgentStudio
```

**方式 E：从 GitHub Release 下载压缩包离线安装**

从 [Releases](https://github.com/JINLUOSHIJIN/dsh-GameAgentStudio/releases) 下载 `dsh-game-agent-studio-0.3.0.tgz` 与 `SHA256SUMS.txt`，校验后在 DSH / DSHM 插件安装器选择本地包，或执行：

```bash
sha256sum -c SHA256SUMS.txt
dsh plugin --profile web add ./dsh-game-agent-studio-0.3.0.tgz
```

### 卸载

```bash
dsh plugin --profile web remove dsh-game-agent-studio
```

卸载不会删除任何游戏项目的 `.studio/` 状态。

## 20 个 Agent 工具

| 工具 | 用途 | 类型 |
|---|---|---|
| `gas_init` | 初始化 `.studio/`（`studio.json`、`scope.json`、20 门禁的 `gates.json`、运行/改动目录）；幂等 | 写 |
| `gas_status` | 项目状态快照：阶段、档位、待决范围、开放事务、最新门禁裁决与下一步提醒 | 只读 |
| `gas_team` | 读取或预览 5 / 12 / 49 档位名册与角色列表 | 只读 |
| `gas_team_set` | 切换声明式团队档位并记录历史（不 spawn / 不删除代理） | 写 |
| `gas_role` | 读取某个角色的中文边界卡（49 个角色均有） | 只读 |
| `gas_scope_request` | 登记可能新增/变更范围的需求为 `pending_user_decision` | 写 |
| `gas_scope_decide` | 记录用户对范围需求的真实决定；接受时必填取舍 | 写 |
| `gas_scope_list` | 列出范围台账，可按状态筛选 | 只读 |
| `gas_gates` | 查看当前门禁规则、规则集 SHA-256 与最近运行摘要 | 只读 |
| `gas_gate_run` | 运行全部门禁或指定门禁/阶段，写出报告并返回四态裁决 | 写 |
| `gas_change_begin` | 开始改动事务：快照目标文件、记录 SHA-256 与可选基线 run | 写 |
| `gas_change_commit` | 提交改动事务，记录当前文件哈希与证据（无证据会告警） | 写 |
| `gas_change_rollback` | 从快照恢复文件并做一次新的门禁复查 | 写 |
| `gas_change_list` | 列出改动事务，可按状态筛选 | 只读 |
| `gas_upgrade` | 把内置 G01..G20 合并进旧 `.studio/gates.json`（先备份，保留自定义门禁） | 写 |
| `gas_gate_signoff` | 记录用户对需签收门禁的真实决定（`pass` / `concerns`）与用户原话 | 写 |
| `gas_playbook` | 返回 7 阶段 / 43 步 / 20 门禁 / 74 工作流手册及当前阶段下一步 | 只读 |
| `gas_asset_register` | 在 `.studio/assets-index.jsonl` 登记/更新素材的许可、占位与署名信息 | 写 |
| `gas_assets` | 读取素材索引摘要（占位、缺许可、需署名、按类型/许可统计） | 只读 |
| `gas_team_brief` | 由角色边界卡 + 项目实时状态生成可直接发给子代理的任务提示词 | 只读 |

完整参数与行为说明见 [docs/TOOLS.md](docs/TOOLS.md)。

### 典型流程

1. 开始游戏项目时先调用 `gas_status`；未初始化则 `gas_init`。
2. 用 `gas_playbook` 查看当前阶段步骤与下一道门禁。
3. 用户提出新增需求（如「加一个 Boss」）时，先 `gas_scope_request`，向用户说明取舍选项并等待真实决定，再调用 `gas_scope_decide`；不要替用户决定。
4. 修改设计/代码文件前调用 `gas_change_begin({ intent, files })`；修改后运行真实检查与 `gas_gate_run`；证据齐全才 `gas_change_commit`，否则 `gas_change_rollback` 并处理复查结果。
5. 用 `gas_team_brief` 生成角色提示词，再交给 DSH 标准的 subagent / team 工具执行；插件本身不 spawn 代理。
6. G20 等需签收门禁由用户明确表态后，用 `gas_gate_signoff` 记录原话，再 `gas_gate_run` 让签收生效。

## Web 工作台

在 DSH Web 左侧导航点击 **游戏团队**：

- 输入项目根目录（或从已登记工作区选择）并点击「读取」；
- 查看项目概览（名称、阶段、门禁总体裁决、待决范围数、开放改动事务数、团队档位、最近 run）；
- 查看门禁一览（当前阶段 / 全部 20 道）与工作流手册（阶段目标、步骤、下一道带门禁的步骤）；
- 查看素材索引摘要，以及可选的只读 `Foundry` review board / crew 看板；
- 按需点击按钮：**初始化工作室**、**跑当前阶段门禁**、**跑全部门禁**、切换团队档位（5 / 12 / 49）、**升级到 20 门禁**。

工作台所有数据来自本地路由 `/__game-agent-studio/*`，只接受 loopback（`localhost` / `127.0.0.1` / `[::1]`）且同源的请求；GET 接口只读，写接口只在点击按钮时调用。工作区中的输入会保存在浏览器 `localStorage`（仅本机）。

## 数据与安全边界

- 项目状态只写入 `<projectRoot>/.studio/`：`studio.json`、`scope.json`、`gates.json`、`runs/<runId>/report.json`、`changes/<editId>/manifest.json` 与 `files/`、`assets-index.jsonl`、`signoffs.json`。示例项目 `examples/night-harbor` 不包含 `.studio/`。
- 可选只读输入：`project.yaml`（项目名/阶段/类型/引擎/质量门禁/代理池）、`.dsh/memory/crew-board.json`、`production/evidence/board.json`。缺失时相关门禁保持 `UNEVALUATED`。
- 改动事务只接受项目内相对路径，拒绝绝对路径、`..` 越界以及 `.studio/`、`.git/`、`node_modules/` 等受保护路径。
- 门禁报告记录规则集 SHA-256 与相关文件哈希；规则文件变更后旧运行会被判为过期（stale），旧签收会失效。
- 不做网络请求、不携带遥测、不收集凭据；不改变 DSH 的审批、沙箱或权限策略。
- 不 spawn 代理、不运行游戏、不执行引擎测试、不伪造 PASS 或用户批准。

## 兼容性与验证

- `engines.dsh`: `^0.3.0-rc.1 || ^0.4.0-rc.1 || ^0.4.1-alpha.1`（声明覆盖 0.3.0-rc.1 起的 0.3.x、0.4.0-rc.1 至 0.4.1-alpha.1 及后续 0.4.x 正式版；0.3.0 已在 0.3.0-rc.4、0.3.0-rc.5 与 0.4.0-rc.1 实测）。
- **DSH `0.4.0-rc.1` 隔离实测**（独立 `DSH_HOME`、DSH Web profile）：
  - `dsh plugin --profile web add <本地目录>` 安装成功，插件版本 `0.3.0`；
  - `ctx.tools.getAll()` 共 24 个工具，包含全部 20 个 `gas_*` 工具；
  - `systemPrompt.context` 中的 `dsh-GameAgentStudio (gas_*) …` 出现在 `ctx.systemPrompt.assemble()`；
  - 经 0.4 的 `ctx.tools.execute()` 批调用 `gas_status`、`gas_gate_run` 成功返回 canonical value；
  - `/__game-agent-studio/workspaces`、`/overview`、`/init`、`/gate-run`、`/team-set` 均返回 `200`；
  - Web UI 侧栏出现「游戏团队」，工作台完整渲染项目概览、门禁、工作流手册与素材索引，浏览器控制台无错误。
- 单元测试：`node --test --test-isolation=none test/*.test.mjs`，34 项全部通过（核心门禁、范围、改动事务、素材审计、路由、客户端静态契约、发布元数据、目录格式、图标与公开树敏感扫描）。
- `0.3.0-rc.4` / `0.3.0-rc.5`：保留相同宿主 API 面（`tools` / `systemPrompt.context` / `webServer.register` / 客户端 `slots.inject` 与 `locale`），版本范围继续声明兼容；新版本的主要运行时验证在 `0.4.0-rc.1` 完成。

## 目录结构

```text
dsh-GameAgentStudio/
├─ index.js              # Host 入口：20 个工具、systemPrompt.context、Web 路由与注入
├─ client.js             # Web 客户端工厂：侧栏入口 + 工作台（原生 React via slots）
├─ cordis.patch.yml      # Host 侧 bundle 插入配置
├─ package.json          # npm 包元数据、dsh 配置、engines、files
├─ src/
│  ├─ host-routes.js     # /__game-agent-studio/* loopback 同源 JSON 路由
│  ├─ core/              # 门禁评估、团队/范围/改动/素材/手册/简报逻辑
│  └─ data/              # roster.json / playbook.json / gates-v2.json
├─ locale/               # zh.json / en.json（meta.title / meta.description）
├─ docs/                 # 工具参考、架构、DSHM 接入说明
├─ examples/night-harbor # 可直接复制试用的示例游戏项目（不含 .studio）
├─ test/                 # node:test 测试（node --test --test-isolation=none）
├─ assets/icon-180.png   # 插件市场图标（180×180 PNG）
├─ dshmarket-catalog.json# dshmarket 自定义目录（插件市场）
├─ index.json            # DSH 官方 Discover format 1 索引源
├─ icon.svg              # 矢量图标
├─ README.md / README.en.md / RELEASE.md / CREDITS.md / LICENSE
```

## 开发与测试

要求 Node 24 或更新版本。

```bash
node --check index.js
node --check client.js
node --test --test-isolation=none test/*.test.mjs
```

`test/static.test.mjs` 还会校验发布元数据、目录 JSON、图标文件以及公开文本不包含本地绝对路径或凭据模式。

## 已知边界

- 门禁只根据项目文件、看板证据与签收判定，不执行引擎测试、不运行游戏、不打开浏览器验证；引擎/试玩/性能等证据需要由使用方写入 `production/evidence/board.json` 或提供为项目内文件，否则相关门禁为 `UNEVALUATED`。
- 插件是团队控制面，不是任务调度器：需要执行任务时请调用 DSH 标准 subagent / team 工具，可用 `gas_team_brief` 生成包含角色边界与实时状态的提示词。
- `CONCERNS` 不是通过，必须记录 `bet` / `rollbackCost` / `recheckAt`；`UNEVALUATED` 也不等于 `PASS`。
- 工作台是概览与显式操作面板，不替代对话、代码编辑或完整项目管理工具。
- `examples/night-harbor` 是教学用最小示例，不包含任何第三方素材。

## 许可与致谢

MIT，详见 [LICENSE](LICENSE)。角色索引与工作流 id 的上游来源与许可见 [CREDITS.md](CREDITS.md)。DSHM 市场接入细节见 [docs/DSHM-MARKET.md](docs/DSHM-MARKET.md)。
