# dsh-GameAgentStudio

[中文文档](./README.md) · [Tools](./docs/TOOLS.md) · [Architecture](./docs/ARCHITECTURE.md) · [Release notes](./RELEASE.md)

A game-development team control plane for **DeepSeek Harness (DSH)**. It keeps team state, scope changes, quality gates, assets and change transactions inside `<projectRoot>/.studio/`, and exposes a **Game Team** workbench in the DSH Web sidebar.

Zero runtime dependencies, no network requests and no telemetry. The plugin only reads and writes `.studio/` state inside the game project; it does not spawn agents, run games or sign off on quality on the user's behalf.

## Features

- **20 `gas_*` agent tools** covering initialization, status, team tiers, scope ledger, 20 gates, change transactions, asset license audits and team briefs.
- **20 lifecycle gates (G01–G20)** across 7 stages (concept, systems, technical, preproduction, production, polish, release) with four-state verdicts: `PASS`, `CONCERNS`, `FAIL` and `UNEVALUATED`. Missing evidence stays `UNEVALUATED`.
- **49-role roster** with 5 / 12 / 49 tiers. Every role has a boundary card (`owns`, `notOwns`, `blocksWhen`, `tone`); switching tiers changes only the declarative roster.
- **Scope-change ledger**: new requests start as `pending_user_decision`; decisions are recorded as `accepted` or `rejected`, and acceptance requires an explicit trade-off (`cut_scope`, `extend_time` or `reduce_quality`).
- **Change transactions**: `gas_change_begin` snapshots files and baseline before edits; `gas_change_commit` requires evidence; `gas_change_rollback` restores the snapshot and runs a fresh gate recheck.
- **Asset license audit**: register license, placeholder and attribution requirements for G12 / G19 decisions.
- **User sign-off**: `gas_gate_signoff` binds the current `gates.json` hash and the user's own words; `CONCERNS` requires `bet`, `rollbackCost` and `recheckAt`. Sign-offs expire when rules change.
- **7-stage playbook**: `gas_playbook` returns 43 steps, 74 workflows and gate mappings for the current stage.
- **Web workbench**: a sidebar entry showing project overview, gates, playbook, asset summary and optional read-only board summaries.

## Install

Requires DSH `^0.3.0-rc.1 || ^0.4.0-rc.1 || ^0.4.1-alpha.1` and Node.js 24.

```bash
# From GitHub
dsh plugin --profile web add github:JINLUOSHIJIN/dsh-GameAgentStudio

# From a Release tarball
dsh plugin --profile web add https://github.com/JINLUOSHIJIN/dsh-GameAgentStudio/releases/download/v0.4.0/dsh-game-agent-studio-0.4.0.tgz

# From a local directory
dsh plugin --profile web add ./dsh-GameAgentStudio
```

Open **游戏团队** (Game Team) in the DSH sidebar after installing. Uninstalling keeps all project `.studio/` state.

**DSHM / plugin markets**

- dshmarket custom catalog: `https://raw.githubusercontent.com/JINLUOSHIJIN/dsh-GameAgentStudio/main/dshmarket-catalog.json`
- Format-1 discovery index: `https://raw.githubusercontent.com/JINLUOSHIJIN/dsh-GameAgentStudio/main/index.json`

The two files serve different installers; see [docs/DSHM-MARKET.md](./docs/DSHM-MARKET.md).

## Usage

1. Call `gas_status` first; call `gas_init` if the project is not initialized.
2. Use `gas_playbook` to see the current stage steps and next gate.
3. Record new scope requests with `gas_scope_request`; wait for the user's real decision, then call `gas_scope_decide`.
4. Before editing files, call `gas_change_begin`; after real checks, call `gas_gate_run` and commit only with evidence (`gas_change_commit`), otherwise roll back.
5. Use `gas_team_brief` to generate a task prompt with role boundaries and live state, then run it through DSH's standard subagent / team tools.
6. Record user sign-off with `gas_gate_signoff`, then re-run gates.

### Tools

- **Init & status**: `gas_init`, `gas_status`, `gas_upgrade`
- **Team & roles**: `gas_team`, `gas_team_set`, `gas_role`, `gas_team_brief`
- **Scope & gates**: `gas_scope_request`, `gas_scope_decide`, `gas_scope_list`, `gas_gates`, `gas_gate_run`, `gas_gate_signoff`
- **Change transactions**: `gas_change_begin`, `gas_change_commit`, `gas_change_rollback`, `gas_change_list`
- **Assets & playbook**: `gas_asset_register`, `gas_assets`, `gas_playbook`

See [docs/TOOLS.md](./docs/TOOLS.md) for parameters and behavior.

## Data and security boundaries

- Project state is written only under `<projectRoot>/.studio/`.
- Optional read-only inputs: `project.yaml`, `.dsh/memory/crew-board.json`, `production/evidence/board.json`. Missing inputs keep related gates `UNEVALUATED`.
- Change transactions accept relative paths inside the project only and reject `.studio/`, `.git/`, `node_modules/` and path traversal.
- Gate reports record rule-set SHA-256 and file hashes; rule changes make old runs stale and invalidate sign-offs.
- No network requests, telemetry or credential collection; DSH approval/sandbox policies are not modified.

## Limitations

- Gates judge project files, board evidence and sign-offs only. They do not run engine tests, launch the game or open a browser; engine, playtest and performance evidence must be written to `production/evidence/board.json` or project files.
- The plugin is a control plane, not a task scheduler; use DSH subagent / team tools to execute work.
- `CONCERNS` is not a pass and requires `bet`, `rollbackCost` and `recheckAt`; `UNEVALUATED` is never `PASS`.

## Development

```bash
node --check index.js
node --check client.js
node --test --test-isolation=none test/*.test.mjs
```

## License

[MIT](./LICENSE)
