# Credits

- **Role index**: The 49 role ids and one-line English descriptions in `src/data/roster.json` are derived from `dsh-ccgs-studio@1.0.0` (`studio/agents/index.json`, MIT, by y0n9; based on Claude Code Game Studios by Donchitos). The 5/12/49 tier membership and all 49 Chinese boundary cards (`owns`, `notOwns`, `blocksWhen`, `tone`) were distilled for this project from the upstream role responsibilities; full upstream role briefs and skill bodies are not copied.
- **Playbook workflow index**: The 74 workflow ids in `src/data/playbook.json` are ccgs-studio skill ids (78 skills minus the four non-production meta skills `help`, `settings`, `onboard`, `skill-improve`). The 7 stages, 43 steps, 20-gate mapping and Chinese wording are original to this project.
- **Product concept**: Distilled from a product brief into the project-local gate, scope and team-control design. No personal conversation text, links or identifiers are redistributed in this repository.
- **Host integration patterns**: Follows the public DeepSeek Harness (DSH) host-only bundle conventions and uses documented APIs such as `ctx.tools.register`, `ctx.get('workingDirectory')`, `webServer.register`, `systemPrompt.context` and client `slots`/`locale`. No third-party host bundle code is copied.

## Upstream licenses

- `dsh-ccgs-studio` — MIT, Copyright (c) 2026 y0n9 (DeepSeek Harness packaging, bundle code, tools and documentation) and Copyright (c) 2026 Donchitos (Claude Code Game Studios skills, agent briefs and studio corpus).
- This plugin — MIT, see `LICENSE`.
