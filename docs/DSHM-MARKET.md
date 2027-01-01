# DSHM 插件市场接入说明

本文说明如何让 `dsh-GameAgentStudio`（包名 `dsh-game-agent-studio`，版本 `0.3.0`）在 DSHM 平板应用与 DSH Web 的插件市场中被发现、下载并安装。

## 发布物与地址

| 用途 | 地址 |
|---|---|
| GitHub 仓库 | <https://github.com/JINLUOSHIJIN/dsh-GameAgentStudio> |
| GitHub 源码安装 | `github:JINLUOSHIJIN/dsh-GameAgentStudio` |
| Release 压缩包 | <https://github.com/JINLUOSHIJIN/dsh-GameAgentStudio/releases/download/v0.3.0/dsh-game-agent-studio-0.3.0.tgz> |
| 校验文件 | <https://github.com/JINLUOSHIJIN/dsh-GameAgentStudio/releases/download/v0.3.0/SHA256SUMS.txt> |
| dshmarket 自定义目录 | <https://raw.githubusercontent.com/JINLUOSHIJIN/dsh-GameAgentStudio/main/dshmarket-catalog.json> |
| DSH 官方 Discover 索引源（format 1） | <https://raw.githubusercontent.com/JINLUOSHIJIN/dsh-GameAgentStudio/main/index.json> |
| 市场图标（180×180 PNG） | <https://raw.githubusercontent.com/JINLUOSHIJIN/dsh-GameAgentStudio/main/assets/icon-180.png> |

`dshmarket-catalog.json` 与 `index.json` 是两种不同格式，不能混用：

- **`dshmarket-catalog.json`**：dshmarket 的**自定义目录**文件（`plugins[]` 中每项带 `install` 命令），用于 DSHM 插件市场（dshmarket ≥ 1.78.0；DSHM 1.2.2 镜像已满足）。这是 **DSHM 平板端的推荐接入方式**。
- **`index.json`**：DSH 官方插件市场的 **format 1 索引源**，用于 DSH Web/DSHM 顶部的「发现 → 索引源」。每个版本用 `source.type: "git"` + 40 位 `source.commit` 锁定可安装提交。

两者都不进入 npm 包内容（不在 `package.json.files` 中），但随公开 GitHub 仓库一起分发。

## DSHM 平板应用：安装步骤

### 方式 A（推荐）：添加 dshmarket 自定义目录

1. 打开 DSHM → 顶部 **插件市场** 标签。
2. 在 dshmarket 页面进入 **设置 → 高级 → 插件目录（Plugin catalogs）→ 添加目录**。
3. 填入下列任一地址（优先 Raw；Raw 不可达时换 jsDelivr / Gcore）：

   ```text
   https://raw.githubusercontent.com/JINLUOSHIJIN/dsh-GameAgentStudio/main/dshmarket-catalog.json
   https://gcore.jsdelivr.net/gh/JINLUOSHIJIN/dsh-GameAgentStudio@v0.3.0/dshmarket-catalog.json
   https://cdn.jsdelivr.net/gh/JINLUOSHIJIN/dsh-GameAgentStudio@v0.3.0/dshmarket-catalog.json
   ```

   > `raw.githubusercontent.com` 始终读取最新版；jsDelivr / Gcore 的 `@main` 会缓存，建议固定到 `@v0.3.0` 标签。若 CDN 镜像返回旧版本，改用 Raw 或把标签换成对应提交哈希。

4. 保存后，在插件市场搜索 **GameAgentStudio**（或 `dsh-GameAgentStudio`）。
5. 点击安装。目录条目的安装源是 `github:JINLUOSHIJIN/dsh-GameAgentStudio`，由 DSHM 端侧安装队列解析并拉取 GitHub 仓库，**不需要在平板上本地构建**。安装完成后按提示重启/刷新 DSHM。

自定义目录条目的关键字段：

```json
{
  "name": "dsh-game-agent-studio",
  "owner": "JINLUOSHIJIN",
  "url": "https://github.com/JINLUOSHIJIN/dsh-GameAgentStudio",
  "category": "workflow",
  "npm": null,
  "version": "0.3.0",
  "install": "dsh plugin --profile web add github:JINLUOSHIJIN/dsh-GameAgentStudio",
  "icon": "https://raw.githubusercontent.com/JINLUOSHIJIN/dsh-GameAgentStudio/main/assets/icon-180.png"
}
```

### 方式 B：在官方「发现」添加 format 1 索引源

```text
https://raw.githubusercontent.com/JINLUOSHIJIN/dsh-GameAgentStudio/main/index.json
https://gcore.jsdelivr.net/gh/JINLUOSHIJIN/dsh-GameAgentStudio@v0.3.0/index.json
https://cdn.jsdelivr.net/gh/JINLUOSHIJIN/dsh-GameAgentStudio@v0.3.0/index.json
```

保存后「发现」页应出现 **GameAgentStudio 游戏团队工作台** 卡片。`index.json` 中的 `source.commit` 指向已发布的代码提交，`publishTimestamp` 为 Unix 秒级时间戳。

> 注意：官方「发现」的安装走 DSH 自身的插件管理器（git spec）。在 DSHM 平板端若安装阶段报错或不支持 git spec，请改用方式 A（DSHM 端侧安装队列接受 `github:owner/repo` 这类 GitHub 源）。

### 方式 C：公共目录（已提交收录 PR，等待仓库满 24 小时）

公共目录由 [awesome-dsh-plugin](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin) 维护，收录条目会进入 dshmarket 的公共目录列表。本仓库已提交收录 PR（[#28746](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/pull/28746)）。该仓库要求被收录的 GitHub 仓库创建满 24 小时，PR 的 Submission gate 会在条件满足后自动重跑并通过（无需重复提交）；合并前请使用方式 A、B 或 D，合并后可直接在插件市场搜索 **GameAgentStudio**。

### 方式 D：在 DSHM 插件安装入口直接粘贴 GitHub 源

```text
github:JINLUOSHIJIN/dsh-GameAgentStudio
```

DSHM 的安装命令解析器接受裸 spec 或完整的 `dsh plugin --profile ondevice add github:JINLUOSHIJIN/dsh-GameAgentStudio` 命令。

### 方式 E：从 GitHub Release 下载压缩包离线安装

从 [Releases](https://github.com/JINLUOSHIJIN/dsh-GameAgentStudio/releases) 下载以下两个文件：

- `dsh-game-agent-studio-0.3.0.tgz`
- `SHA256SUMS.txt`

校验（Linux/macOS）：

```bash
sha256sum -c SHA256SUMS.txt
```

校验（Windows PowerShell）：

```powershell
$expected = (Get-Content .\SHA256SUMS.txt | Where-Object { $_ -match 'dsh-game-agent-studio-0\.3\.0\.tgz' }).Split()[0]
$actual = (Get-FileHash .\dsh-game-agent-studio-0.3.0.tgz -Algorithm SHA256).Hash.ToLower()
if ($actual -ne $expected) { throw "SHA-256 不匹配：$actual" }
```

然后在 DSH / DSHM 的插件安装入口选择本地包，或执行：

```bash
dsh plugin --profile web add ./dsh-game-agent-studio-0.3.0.tgz
```

## DSH 桌面 / 命令行安装

```bash
# 从 GitHub 仓库安装（DSH 0.4+ 按 engines.dsh 校验兼容性）
dsh plugin --profile web add github:JINLUOSHIJIN/dsh-GameAgentStudio

# 从本地目录安装
dsh plugin --profile web add ./dsh-GameAgentStudio

# 卸载（不会删除任何项目的 .studio/ 状态）
dsh plugin --profile web remove dsh-game-agent-studio
```

兼容性：`engines.dsh` 为 `^0.3.0-rc.4 || ^0.4.0-rc.1`，覆盖 DSH `0.3.0-rc.4`、`0.3.0-rc.5` 与 `0.4.0-rc.1`。DSH `0.4.0-rc.1` 本身要求 Node `^24.22.3 || >=26.13.1`；本插件没有额外运行时依赖。

## 校验规则备忘

`dshmarket` 对两类目录的校验要点（实现位于 dshmarket 的 `lib/catalogs.js`）：

- **自定义目录**（`dshmarket-catalog.json`）：
  - 顶层 `plugins` 必须为数组；每个条目要求 `name` 非空、`url` 为 `http(s)`、`category`（字符串或非空数组）。
  - `description` 可为字符串，或 `{ zh, en, ... }` 多语言对象。
  - `install` 为安装命令字符串（DSHM 安装命令解析器会取出 `--profile` 与目标 spec）。
  - `label`、`categories` 为多语言标签对象。
- **format 1 索引**（`index.json`）：
  - `format` 必须为数字 `1`，`plugins` 必须为数组。
  - `name` 必须符合 npm 包名规则；每个 `versions[]` 需含合法 semver `version`、`source`。
  - `source.type: "git"` 时：`source.url` 必须为无凭据、无 query/hash 的 HTTPS 地址；`source.commit` 必须为 40 位十六进制提交 SHA；可选 `source.path` 为干净相对子目录。
  - `publishTimestamp` 为 Unix 时间戳（秒；毫秒会被自动识别，但发布时统一写秒）。
  - `icon` 必须为 HTTPS 位图地址（PNG/JPEG/WebP 等），不接受 SVG 与 `data:`。
  - 索引的整体 `updated` 由最新版本时间推导；`label`/`title` 支持 `{ zh, en }`。

## 维护者发布清单

1. 确认版本号（`package.json`、`README.md`、`RELEASE.md`、`index.json`、`dshmarket-catalog.json` 一致）。
2. 运行测试与敏感扫描：

   ```bash
   node --check index.js
   node --check client.js
   node --test --test-isolation=none test/*.test.mjs
   ```

3. 打包并生成校验值：

   ```bash
   npm pack --pack-destination dist
   # 或使用 Node 24 自带 npm：生成 dsh-game-agent-studio-0.3.0.tgz
   sha256sum dist/dsh-game-agent-studio-0.3.0.tgz > SHA256SUMS.txt
   ```

4. 提交代码得到 commit A；把 `index.json` 的 `source.commit` 固定到 commit A，并写入当前 Unix 秒级 `publishTimestamp`，得到 commit B；打标签 `v0.3.0`。
5. 推送 `main` 与 `v0.3.0`；创建 GitHub Release `v0.3.0`，上传 tarball 与 `SHA256SUMS.txt`。
6. 验证下列地址可匿名访问且内容正确：

   ```text
   https://raw.githubusercontent.com/JINLUOSHIJIN/dsh-GameAgentStudio/main/dshmarket-catalog.json
   https://raw.githubusercontent.com/JINLUOSHIJIN/dsh-GameAgentStudio/main/index.json
   https://raw.githubusercontent.com/JINLUOSHIJIN/dsh-GameAgentStudio/main/assets/icon-180.png
   ```

7. 仓库创建满 24 小时后，向 `awesome-dsh-plugin/awesome-dsh-plugin` 提交收录条目（公共目录）。
8. `awesome-dsh-plugin` 的收录 PR 在仓库创建满 24 小时后由自动门禁通过并等待合并；通用 DSH 插件以该公共目录为主要渠道。DSHM 社区附加目录 `sol5766/dshm-market` 只收录 DSHM 专属插件（本插件是通用 DSH 插件，当前不提交到该目录）；其他 DSHM 专属适配或插件可在该仓库按其贡献说明提交。

## 故障排查

| 现象 | 原因与处理 |
|---|---|
| 自定义目录显示格式错误 | 把 `index.json` 当成了自定义目录，或反之。自定义目录用 `dshmarket-catalog.json`，官方发现索引源用 `index.json`。 |
| 添加自定义目录后搜索不到 | 确认 dshmarket ≥ 1.78.0；刷新/重新打开插件市场；检查 Raw 地址能否匿名访问。 |
| 安装时提示不兼容 | 确认 DSH 版本为 `0.3.0-rc.4` / `0.3.0-rc.5` / `0.4.0-rc.1`，且使用的插件版本 `engines.dsh` 为 `^0.3.0-rc.4 || ^0.4.0-rc.1`。 |
| 平板上走官方「发现」安装失败 | 这是官方 Discover 的 git spec 与 DSHM 端侧安装队列的差异；改用方式 A（自定义目录）或方式 D（粘贴 `github:` 源）。 |
| 安装后侧栏没有「游戏团队」 | 确认 DSH Web profile 已加载插件并重启；打开 DSH Web 侧栏查找「游戏团队」。数据只写入项目 `.studio/`，卸载不会删除项目数据。 |
| 门禁显示 `UNEVALUATED` | 缺少证据，不等于失败，也不等于通过。按工作台或 `gas_playbook` 提示补齐项目内证据或运行真实检查后再运行门禁。 |
