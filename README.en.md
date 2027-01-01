# dsh-GameAgentStudio · Game Team Workbench

[中文主文档](README.md) · [Release notes](RELEASE.md) · [Tool reference](docs/TOOLS.md) · [Architecture](docs/ARCHITECTURE.md) · [DSHM market](docs/DSHM-MARKET.md)

> A game-development team control plane for DeepSeek Harness (DSH): it keeps **team, scope, gates, assets and change transactions** in the project-local `.studio/` directory and adds a **Game team** workbench to the DSH Web UI. Supports DSH `0.3.0-rc.4` / `0.3.0-rc.5` and `0.4.0-rc.1`.

Zero runtime dependencies, no network calls, and no changes to DSH permissions. The plugin only reads/writes `.studio/` inside the game project. It does not spawn agents, run games, or sign off on the user's behalf.

## Features

- **20 `gas_*` agent tools** covering project setup, status snapshot, team tiers, scope-change ledger, 20 lifecycle gates, change transactions, asset/license audit and team briefs.
- **20 lifecycle gates (G01..G20)** across 7 stages with **four-state verdicts**: `PASS`, `CONCERNS`, `FAIL`, `UNEVALUATED`. Missing evidence stays `UNEVALUATED`, never `PASS`.
- **49-role 5 / 12 / 49 roster** with a Chinese boundary card (`owns`, `notOwns`, `blocksWhen`, `tone`) for every role. Switching tiers changes a declarative list only and never deletes project state.
- **Scope-change ledger**: new requests are recorded as `pending_user_decision` and resolved only with the user's real decision; acceptance requires a tradeoff (`cut_scope`, `extend_time` or `reduce_quality`).
- **Change transactions**: snapshot files before editing (`gas_change_begin`), commit only with evidence (`gas_change_commit`), or roll back from the snapshot with an automatic fresh gate recheck (`gas_change_rollback`).
- **Asset/license audit**: `gas_asset_register` records license, placeholder flag and attribution for G12 / G19.
- **User signoff**: `gas_gate_signoff` records the user's real quote, bound to the current `gates.json` hash. `CONCERNS` requires `bet`, `rollbackCost` and `recheckAt`; editing gate rules invalidates earlier signoffs.
- **7 stages / 43 steps / 74 workflows playbook** via `gas_playbook`.
- **Web workbench**: a **Game team** sidebar entry with project overview, gate list, playbook, asset summary and optional read-only board summaries, plus explicit button actions.

## Install

Requirements: DSH `0.3.0-rc.4`, `0.3.0-rc.5` or `0.4.0-rc.1` (`engines.dsh: ^0.3.0-rc.4 || ^0.4.0-rc.1`); Node 24 (DSH `0.4.0-rc.1` itself requires Node `^24.22.3 || >=26.13.1`).

```bash
dsh plugin --profile web add github:JINLUOSHIJIN/dsh-GameAgentStudio
```

Local directory or Release tarball:

```bash
dsh plugin --profile web add ./dsh-GameAgentStudio
dsh plugin --profile web add ./dsh-game-agent-studio-0.3.0.tgz
```

After installation, the DSH Web sidebar shows **游戏团队** (Game team); the host registers 20 `gas_*` tools and the `game-agent-studio` system prompt context.

### DSHM tablet app (plugin market)

DSHM's plugin market is built on `dshmarket`; its Discover page accepts official `format: 1` index sources.

**Option A (recommended): add a dshmarket custom catalog** (dshmarket ≥ 1.78.0; DSHM 1.2.2 already satisfies this). Open Plugin market → dshmarket settings → advanced → Plugin catalogs → add catalog, then use one of:

```text
https://raw.githubusercontent.com/JINLUOSHIJIN/dsh-GameAgentStudio/main/dshmarket-catalog.json
https://gcore.jsdelivr.net/gh/JINLUOSHIJIN/dsh-GameAgentStudio@v0.3.0/dshmarket-catalog.json
https://cdn.jsdelivr.net/gh/JINLUOSHIJIN/dsh-GameAgentStudio@v0.3.0/dshmarket-catalog.json
```

Refresh the market, find **GameAgentStudio**, and install. The catalog entry installs directly from `github:JINLUOSHIJIN/dsh-GameAgentStudio`; no on-device build is required.

**Option B: add the format-1 Discover index source:**

```text
https://raw.githubusercontent.com/JINLUOSHIJIN/dsh-GameAgentStudio/main/index.json
https://gcore.jsdelivr.net/gh/JINLUOSHIJIN/dsh-GameAgentStudio@v0.3.0/index.json
https://cdn.jsdelivr.net/gh/JINLUOSHIJIN/dsh-GameAgentStudio@v0.3.0/index.json
```

`index.json` is a `format: 1` document pinned to the release commit. Do not add `dshmarket-catalog.json` as a Discover index source. Official Discover installs through DSH's own plugin manager (git spec); if that fails on the DSHM tablet, use Option A or D instead.

**Option C: public catalog**: the repository is submitted to [awesome-dsh-plugin](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin) ([PR #28746](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/pull/28746)). That catalog requires the repository to be at least 24 hours old; the Submission gate re-runs automatically and clears after that, then the plugin can be discovered in the public market as **GameAgentStudio**. Until it merges, use Option A, B or D.

**Option D / E**: paste `github:JINLUOSHIJIN/dsh-GameAgentStudio` in the DSHM installer, or download `dsh-game-agent-studio-0.3.0.tgz` and `SHA256SUMS.txt` from GitHub Releases and verify:

```bash
sha256sum -c SHA256SUMS.txt
dsh plugin --profile web add ./dsh-game-agent-studio-0.3.0.tgz
```

## Usage essentials

1. Call `gas_status` first; call `gas_init` when the project is not initialized.
2. Use `gas_playbook` for the current stage, steps and next gate.
3. For any new/changed scope: `gas_scope_request` → explain tradeoffs and wait for the user's real decision → `gas_scope_decide` (never decide for the user).
4. Before editing design/code files: `gas_change_begin({ intent, files })`; after editing run real checks and `gas_gate_run`; `gas_change_commit` only with evidence, otherwise `gas_change_rollback` and inspect the fresh recheck.
5. Use `gas_team_brief` to build a subagent prompt from a role boundary card plus live state; delegate with the normal DSH subagent/team tools.
6. For signoff gates such as G20, record the user's real quote with `gas_gate_signoff`, then re-run `gas_gate_run`.

## Data and safety

- State lives under `<projectRoot>/.studio/`: `studio.json`, `scope.json`, `gates.json`, `runs/<runId>/report.json`, `changes/<editId>/{manifest.json,files/}`, `assets-index.jsonl`, `signoffs.json`.
- Optional read-only inputs: `project.yaml`, `.dsh/memory/crew-board.json`, `production/evidence/board.json`.
- Change transactions accept project-relative paths only and reject escapes plus protected directories such as `.studio/`, `.git/` and `node_modules/`.
- Gate reports include rule-set and artifact SHA-256 hashes; changing `gates.json` makes earlier runs stale and signoffs invalid.
- Local-only JSON routes under `/__game-agent-studio/*` accept loopback same-origin requests only.
- No telemetry, no network calls, no credential storage, no changes to DSH approval/sandbox settings.
- The plugin never spawns agents, runs games, or invents PASS/signoffs.

## Compatibility and verification

- `engines.dsh`: `^0.3.0-rc.4 || ^0.4.0-rc.1`.
- **DSH `0.4.0-rc.1` verified** in an isolated `DSH_HOME` Web profile:
  - installed as version `0.3.0`;
  - `ctx.tools.getAll()` returns 24 tools including all 20 `gas_*` tools;
  - the `systemPrompt.context` contribution appears in `ctx.systemPrompt.assemble()`;
  - `ctx.tools.execute()` batch calls for `gas_status` and `gas_gate_run` return canonical values;
  - `/__game-agent-studio/workspaces|overview|init|gate-run|team-set` return `200`;
  - the Web sidebar shows **游戏团队** and the workbench renders project overview, gates, playbook and asset summary with no console errors.
- Unit tests: 34 tests pass with `node --test --test-isolation=none test/*.test.mjs`.
- DSH `0.3.0-rc.4` / `0.3.0-rc.5`: same host API surface is retained and the version range stays declared compatible; runtime verification for this release was performed on `0.4.0-rc.1`.

## Test

```bash
node --check index.js
node --check client.js
node --test --test-isolation=none test/*.test.mjs
```

## License

MIT — see [LICENSE](LICENSE). Upstream attribution is in [CREDITS.md](CREDITS.md). DSHM catalog details are in [docs/DSHM-MARKET.md](docs/DSHM-MARKET.md).
