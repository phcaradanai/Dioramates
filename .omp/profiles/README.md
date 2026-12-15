# OMP profiles for Dioramates

Two project-level OMP configurations for OMP 19.5.1. A profile is a `config.yml` plus the ten specialist
definitions in `agents/`. Only one is live at a time, in `.omp/config.yml` and `.omp/agents/`.

| | Balanced (original) | Quality-first |
|---|---|---|
| Folder | `profiles/balanced/` (byte-identical backup, `SHA256SUMS`) | `profiles/quality-first/` |
| Specialist models | roles only (`@task`, `@slow`, `@vision`, `@smol`) | fixed per specialist in `task.agentModelOverrides` |
| Effort | orchestrator hint overrides (`task.enableEffort: true`), capped at `high` | fixed per specialist (`thinkingLevel`), hint off, cap `xhigh` |
| Model fallback | on (`retry.modelFallback`, usage-aware) | off: a failing model fails loudly |
| Prewalk | off globally, not pinned per agent | off per agent, unconditional and automatic |
| Advisor | off | Claude advisor on the three GLM workers, final-yield review |
| Read summaries | on | off for every specialist (`readSummarize: false`) |
| Browser for specialists | unavailable (no `eval` tool) | `eval` + OMP's headless Chromium |
| Auto-learn | still on (only `autoContinue` was off) | off |
| Protocol file | none | `OMP-QUALITY-PROTOCOL.md` at repo root via `contextFiles.extra` |

`profiles/balanced/global-config.snapshot.yml` and `profiles/balanced/effective-settings.json` are local diagnostic
snapshots of the owner's global OMP setup; they are gitignored and never committed. Neither profile changes the global
file. `SHA256SUMS` covers the committed profile files only. The live `.omp/config.yml` is the current project setting
(MVP-Efficiency, derived from Quality-first); `.omp/config.yml.bak` is a local backup and is gitignored. Copy
`global-config.snapshot.yml` back from `~/.omp/agent/config.yml` if you need to diff the global layer.

## Switch

Run from the repository root, then start a new `omp` session:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .omp\profiles\switch-profile.ps1 quality-first
```

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .omp\profiles\switch-profile.ps1 balanced
```

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .omp\profiles\switch-profile.ps1 status
```

The script copies the profile over `.omp/config.yml` and `.omp/agents/`, adds or removes
`OMP-QUALITY-PROTOCOL.md` at the repo root, and verifies every copied file by SHA-256. If the live files match
neither profile (for example `/model` saved a role, since `modelRoleStorage: project`), it first saves them to
`profiles/unsaved-<timestamp>/`. To keep such a change, copy it into the profile folder yourself.

`.omp/agents/` is tracked by git, so switching shows up as modified files; switch back to Balanced before
committing unless you mean to commit the Quality-first agents.

## Notes that apply to both

- Run `omp` without Claude Code's `ANTHROPIC_BASE_URL` in the environment, or Claude calls go to that proxy.
- Name the specialist when delegating; the generic `task` agent bypasses every per-specialist setting.
- glm-5.3 accepts no images; deepseek-v4.1-flash and gpt-6.2-sol do.
- Evidence and verification details: `.omp/quality/QUALITY-FIRST-REPORT.md`.
