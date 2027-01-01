# Release v0.3.0 — DSH 0.4.0-rc.1 compatible

发布日期：2027-01-01
许可：MIT
仓库：<https://github.com/JINLUOSHIJIN/dsh-GameAgentStudio>

这是 `dsh-GameAgentStudio` 的首个公开发布。版本号从内部 `0.2.0` 提升到 `0.3.0`，用于区分公开首版并加入 DSH `0.4.0-rc.1` 兼容声明。

## 兼容性

| 项目 | 值 |
|---|---|
| DSH | `^0.3.0-rc.4 \|\| ^0.4.0-rc.1`（`0.3.0-rc.4` / `0.3.0-rc.5` / `0.4.0-rc.1`） |
| Node | `>=24`（DSH `0.4.0-rc.1` 自身要求 `^24.22.3 \|\| >=26.13.1`） |
| 运行时依赖 | 无（仅 Node 内置模块；无第三方包、无网络请求） |
| 平台 | DSH Host + DSH Web 客户端（`dsh.client.platform: "web"`） |

`0.3.0-rc.4` / `0.3.0-rc.5` 的宿主 API（`tools`、`systemPrompt.context`、`webServer.register`、`slots.inject`、`locale`）与 `0.4.0-rc.1` 保持一致；本版本的运行时实测在 DSH `0.4.0-rc.1` 完成。

## 本次变更

- **版本与发布元数据**：`version: 0.3.0`，移除 `private: true`，补充 `author`、`repository`、`homepage`、`bugs`、`keywords`（含 `dshm`）、`publishConfig.access: "public"`；`engines.dsh` 放宽为 `^0.3.0-rc.4 || ^0.4.0-rc.1`。
- **公开整理**：公开目录只保留插件运行代码、测试、示例与文档；不包含开发日志、备份、研究资料、实时测试脚本、运行态 `.studio` 状态与本机环境信息。
- **文档**：新增中文 `README.md`、英文 `README.en.md`、`docs/TOOLS.md`、`docs/ARCHITECTURE.md`、`docs/DSHM-MARKET.md`、`CREDITS.md`、`RELEASE.md`。
- **DSHM / 插件市场**：新增 `dshmarket-catalog.json`（dshmarket 自定义目录）与 `index.json`（DSH 官方 Discover `format: 1` 索引源），并提供 180×180 的市场图标 `assets/icon-180.png`。
- **工具与数据**：`gas_role` 明确返回全部 49 个岗位的中文边界卡；`roster.json` 的 `source` 字段改为公开来源说明。
- **测试**：在原有门禁/命令/事务/插件测试之上新增 `test/static.test.mjs`，校验发布元数据、目录计数、客户端契约、locale 元数据、图标与公开文本敏感模式。

## 功能清单（0.3.0）

- 20 个 `gas_*` Agent 工具（`gas_init`、`gas_status`、`gas_team`、`gas_team_set`、`gas_role`、`gas_scope_request`、`gas_scope_decide`、`gas_scope_list`、`gas_gates`、`gas_gate_run`、`gas_change_begin`、`gas_change_commit`、`gas_change_rollback`、`gas_change_list`、`gas_upgrade`、`gas_gate_signoff`、`gas_playbook`、`gas_asset_register`、`gas_assets`、`gas_team_brief`）。
- 20 道生命周期门禁 G01..G20，四态裁决 `PASS` / `CONCERNS` / `FAIL` / `UNEVALUATED`，支持按阶段或门禁子集运行。
- 49 岗位 5 / 12 / 49 档位名册与中文边界卡。
- 范围变更台账、改动事务（快照 / 提交 / 回滚 + 复查）、素材许可审计、用户签收（绑定规则集哈希）。
- 7 阶段 43 步 74 工作流手册。
- Web 工作台：侧栏「游戏团队」，项目概览、门禁一览、工作流手册、素材索引、可选只读看板摘要与显式操作按钮。
- 本地路由 `/__game-agent-studio/*`：loopback 同源限制，GET 只读，POST 仅用于显式操作（init / gate-run / team-set / upgrade）。

## DSH 0.4.0-rc.1 验证记录

在独立 `DSH_HOME` 的 `web` profile 中使用 DSH `0.4.0-rc.1` 与 Node v24.24.0 验证：

1. `dsh plugin --profile web add <本地插件目录>` 安装成功，`package.json` 解析版本为 `0.3.0`，profile bundles 包含 `dsh-game-agent-studio`。
2. `ctx.tools.getAll()` 返回 24 个工具，其中 20 个为 `gas_*`（无遗漏）。
3. `ctx.systemPrompt.assemble()` 的上下文中包含 `dsh-GameAgentStudio (gas_*) is available for game project work.`。
4. 通过 `ctx.tools.execute()` 真实批调用 `gas_status` 与 `gas_gate_run`，均返回非错误的 canonical value（`gas_gate_run` 生成报告并得到四态裁决）。
5. `/__game-agent-studio/workspaces`、`/__game-agent-studio/overview`、`POST /__game-agent-studio/init`、`POST /__game-agent-studio/gate-run`、`POST /__game-agent-studio/team-set` 返回 `200`；非法参数返回 `400`/`500` 错误对象而不崩溃。
6. DSH Web 页面加载 `dsh-game-agent-studio/client.js`；侧栏显示 **游戏团队**，点击后工作台渲染项目概览（阶段、门禁裁决、角色数、runId）、20 门禁列表、工作流手册与素材索引；浏览器控制台无 error。
7. 单元测试 `node --test --test-isolation=none test/*.test.mjs`：34/34 通过。

## 安装

```bash
# GitHub 源（DSH / DSHM 插件安装器）
dsh plugin --profile web add github:JINLUOSHIJIN/dsh-GameAgentStudio

# Release 压缩包
sha256sum -c SHA256SUMS.txt
dsh plugin --profile web add ./dsh-game-agent-studio-0.3.0.tgz
```

DSHM 平板应用推荐使用 dshmarket 自定义目录（详见 `docs/DSHM-MARKET.md`）：

```text
https://raw.githubusercontent.com/JINLUOSHIJIN/dsh-GameAgentStudio/main/dshmarket-catalog.json
```

## 校验

Release 资产包含：

- `dsh-game-agent-studio-0.3.0.tgz` — 插件包（`package.json` 的 `files` 字段清单）
- `SHA256SUMS.txt` — 对应 SHA-256（POSIX 格式）

Windows 校验示例：

```powershell
Get-FileHash .\dsh-game-agent-studio-0.3.0.tgz -Algorithm SHA256
Get-Content .\SHA256SUMS.txt
```

## 已知事项

- 公共市场收录已提交 PR：[awesome-dsh-plugin#28746](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/pull/28746)。该目录要求仓库创建满 24 小时，PR 的 Submission gate 会在条件满足后自动重跑并通过；合并前请在 DSHM 使用自定义目录（方式 A）或索引源（方式 B），或直接使用 `github:` 源安装。
- 门禁只评估项目文件、可选看板与签收证据，不执行引擎测试、不运行游戏；缺少外部证据的门禁为 `UNEVALUATED`。
- 插件是团队控制面，不 spawn 代理；代理委派请使用 DSH 标准 subagent / team 工具与 `gas_team_brief`。
