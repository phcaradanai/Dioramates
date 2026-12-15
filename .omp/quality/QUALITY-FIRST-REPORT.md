# OMP Quality-first configuration report (2026-12-12)

OMP 19.5.1 (`omp --version`). Providers are subscription logins only (`omp usage`): Anthropic Pro (OAuth),
OpenAI Codex Plus (OAuth), OpenCode Go plan. No API-key provider was added. The game files, `AGENTS.md`, the global
`~/.omp/agent/config.yml` and the installed skills were not changed.

## What changed

| Area | Balanced (before, effective) | Quality-first (after, effective) |
|---|---|---|
| Main / plan | gpt-6.2-sol:medium (project `default: null` was a no-op) / :high | gpt-6.2-sol:high / :xhigh |
| technical-artist | `@slow` = claude-sonnet-5-5:high | gpt-6.2-sol **xhigh** (`@render`) |
| vfx-artist | glm-5.3:high | gpt-6.2-sol:high |
| character-motion, physics-navigation | claude-sonnet-5-5:high | unchanged model, effort pinned |
| visual-qa-reviewer | gpt-6.2-sol:medium | gpt-6.2-sol:high |
| composition-artist | glm-5.3:high (**no image input**) | gpt-6.2-sol:high (images) |
| 3d, environment, game-systems | glm-5.3:high | glm-5.3:high + **Claude advisor** (final-yield review, strict) |
| technical-qa-engineer | deepseek-v4.1-flash:low | deepseek-v4.1-flash:high |
| Effort control | orchestrator hint overrides frontmatter (`task.enableEffort: true`), cap `high` | hint off, per-specialist `thinkingLevel`, cap `xhigh` |
| Model fallback | on, usage-aware, wildcard chains to GLM/DeepSeek | `retry.modelFallback: false`, `usageAwareFallback: false` |
| Prewalk | off globally, nothing per agent | `task.agentPrewalk` and `task.agentPrewalkAuto` = off for all ten; frontmatter `prewalk: false` |
| Read summaries | on everywhere | `readSummarize: false` on every specialist |
| Browser | specialists had no `eval`, so no browser | `eval` added; OMP headless Chromium |
| Skills | `ego-browser` (unregistered third-party) allowed for both QA agents | allowlists cut to relevant registered skills; 47 names checked against discovery |
| Autoload | one skill each | one or two each (verified names) |
| Auto-learn | **still on** (global `enabled: true`; project only set `autoContinue: false`) | `autolearn.enabled: false`; `learn`/`manage_skill` gone from the tool inventory |
| MCP | none configured anywhere OMP looks | none; `task.agentMcp: none` per specialist so a future global server is not inherited |
| Compaction, caching, tiers, reset credits | as configured | unchanged |
| Briefing workflow | none | `OMP-QUALITY-PROTOCOL.md` (routing, brief, acceptance) via `contextFiles.extra`; brief template; technic index; evidence-or-not-done rules in every specialist |

## Previously ineffective or conflicting settings (with evidence)

1. `providers.autoThinkingMaxEffort: high` is not a valid value (`xhigh|max`): ignored with a warning 15 times in
   `~/.omp/logs`. The effective value was always `xhigh`.
2. `modelRoles.default: null` in the project did nothing; the global `gpt-6.2-sol:medium` applied.
3. `autolearn.autoContinue: false` did not disable auto-learn; `autolearn.enabled: true` (global) kept it active.
4. `task.enableEffort: true` let the orchestrator's lo/med/hi hint replace each specialist's effort, and
   `task.maxEffort: high` would have clamped any xhigh.
5. Silent fallback happened: the `Composition` subagent session records `resolvedModelIsFallback: true` after GLM
   stalled. The `vision` chain also ended in deepseek-flash.
6. GLM-5.3 accepts no images and supports only `low|high|max`, yet it served the composition role, and one
   earlier subagent requested `medium` on it.
7. No specialist could use the browser (it exists only in `eval`), although visual verification was expected.
8. `ego-browser` was allowed and its description tells agents to prefer it, but it is not in
   `content/skills.json`, which conflicts with AGENTS.md (unregistered third-party skill).
9. Several earlier runs (MotionContact, Physics, WeatherRender) used the generic `task` agent, which bypasses
   every specialist setting. The protocol now asks the orchestrator to name the specialist.
10. Subagents never receive `AGENTS.md` (OMP drops it for task children). Each specialist now reads it explicitly.

## Runtime verification (real smoke test)

`omp -p` in the project, Quality-first active, one main session spawning three real specialists. Each value below
comes from the child session files under `~/.omp/agent/sessions/-Projects-performance-idle-Dioramates/
2026-12-12T03-03-27-955Z_e1dc4631-…/`, not from the agents' own claims. Reports: `.omp/quality/smoke/reports.md`.

| Check | technical-artist | environment-artist | technical-qa-engineer |
|---|---|---|---|
| Model (resolved) | openai-codex/gpt-6.2-sol (role `render`) | opencode-go/glm-5.3 (role `task`) | opencode-go/deepseek-v4.1-flash (role `qa`) |
| Thinking level (session record) | xhigh | high | high |
| `resolvedModelIsFallback` | false | false | false |
| Tools | read grep glob bash edit write **eval** wait | same | read grep glob bash **eval** wait |
| Skills (allowlist delivered) | 17, as configured | 8, as configured | 5, as configured, no ego-browser |
| Autoloaded (skill-prompt entries) | pocket-biomes-techniques, gamedev-verification | pocket-biomes-techniques, environment-composition | gamedev-verification |
| `readSummarize` (session_init) | false | false | false |
| Advisor | none | **`__advisor.jsonl` on anthropic claude-sonnet-5-5** (`advisor: "on"`) | none |
| `cfg://` read inside the child | modelFallback false, autolearn false, prewalk false | same, advisor.enabled true | same, advisor.enabled false |
| Real tool execution | `node --version` exit 0; browser screenshot | `git rev-parse` exit 0; file written | `node --version`, `stat` exit 0 |

Visual artifact: `.omp/quality/smoke/technical-artist-browser.png`, taken by the specialist in OMP's headless
Chromium. I opened it: dark green background, red rounded square, blue circle, yellow triangle, label
"FIXTURE-7Q / three shapes", which matches the fixture and the agent's description.
Main session: gpt-6.2-sol, thinking high. `omp render-system` under Quality-first shows the protocol loaded and the
tool inventory without `learn`/`manage_skill`.

### Not verified at runtime

- **Fallback refusal under failure.** The setting is `false` in every child and no fallback occurred, but no
  provider failure was forced, so "fails instead of switching" is configuration plus OMP source, not an observed event.
- **Auto-prewalk off.** No prewalk was armed in any child, but a judged prewalk only arms on assignments the judge
  rates as mechanical; `off` was not exercised against such an assignment.
- The `slow` role (character-motion, physics) was not spawned; its model is the same Claude login the advisor used
  successfully. vfx, composition and visual-qa use the same gpt-6.2-sol login the technical artist used.
- The technic clips were not watched: OMP needs ffprobe for video and it is not installed (not installed here, by
  instruction). `TECHNIC-REFERENCE-INDEX.md` is title-only and says so.

## Costs and conflicts to know about

- Quality-first deliberately departs from AGENTS.md's "Cost-Efficient Production Policy" (GLM for planning,
  automatic fallback): planning and rendering run on gpt-6.2-sol, and fallback is off. AGENTS.md was left unchanged.
- Quota at the time of the test: Claude Pro 64 % of the week used, Codex Plus 36 %. With fallback off, a quota stop
  is a hard stop; switch back to Balanced to work through it.
- Switching profiles rewrites git-tracked `.omp/agents/*.md`.

## Switching

See `.omp/profiles/README.md`. Quality-first is **active now**.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .omp\profiles\switch-profile.ps1 balanced
```

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .omp\profiles\switch-profile.ps1 quality-first
```

## Files

- `.omp/profiles/balanced/` — byte-identical Balanced backup (`SHA256SUMS`), global-config snapshot, effective settings
- `.omp/profiles/quality-first/` — `config.yml`, 10 agents, `OMP-QUALITY-PROTOCOL.md`
- `.omp/profiles/switch-profile.ps1`, `.omp/profiles/README.md`
- `.omp/quality/BRIEF-TEMPLATE.md`, `.omp/quality/TECHNIC-REFERENCE-INDEX.md`, `.omp/quality/smoke/`
