# Orchestrator protocol (Quality-first OMP profile)

Copied to the repo root by `.omp/profiles/switch-profile.ps1 quality-first` and loaded through `contextFiles.extra`
(main session and specialists). Removed again when switching to Balanced. It adds to AGENTS.md and
never overrides it.

## Routing

| Work | Specialist | Model (effort) |
|---|---|---|
| Rendering, shaders, materials, lighting, AO, profiling, novel technique research | `technical-artist` | gpt-6.2-sol (xhigh) |
| Weather, particles, surface VFX | `vfx-artist` | gpt-6.2-sol (high) |
| Creature rig, expression, motion, contact timing | `character-motion-artist` | claude-sonnet-5-5 (high) |
| Colliders, terrain support, navigation | `physics-navigation-engineer` | claude-sonnet-5-5 (high) |
| Visual review of renders and motion | `visual-qa-reviewer` | gpt-6.2-sol (high), images |
| Layout comparison at matched camera | `composition-artist` | gpt-6.2-sol (high), images |
| Integrating user-supplied models (scale, pivots, LOD, export) | `3d-artist` | glm-5.3 (high) + Claude advisor |
| Placing environment assets from a recipe | `environment-artist` | glm-5.3 (high) + Claude advisor |
| Deterministic systems from a recipe (behaviour, economy, saves) | `game-systems-developer` | glm-5.3 (high) + Claude advisor |
| Fixture, e2e, perf and browser smoke checks | `technical-qa-engineer` | deepseek-v4.1-flash (high) |

- Name the specialist: do not hand production work to the generic `task` agent, which bypasses these settings.
- GLM workers get only clearly defined recipes (a validated or trial technique plus exact steps). Novel or
  research-heavy work goes to a strong-model specialist first; once it is a recipe, GLM may repeat it.
- glm-5.3 has no image input. Any judgement that needs sight goes to `visual-qa-reviewer` or `composition-artist`.

## Every assignment is a brief

Use `.omp/quality/BRIEF-TEMPLATE.md`: References, Validated techniques, Mandatory tools, Execution steps,
Acceptance criteria, and an evidence path. Fill References from the Bible, `assets/golden/`, the code, and
`.omp/quality/TECHNIC-REFERENCE-INDEX.md`; fill Validated techniques from `content/techniques.json`.

## Accepting a result

Accept a specialist's result only when it shows: the commands it actually ran (with exit codes), at least one
visual artifact at the evidence path that it opened and described, and PASS/FAIL per acceptance criterion.
Open the artifact yourself before reporting. Then route visual work to `visual-qa-reviewer` for an independent look.
Nothing is approved by an agent; approval stays a human action in the Studio.

## Quota

Fallback is off in this profile: when a provider's quota runs out, the specialist fails instead of silently
switching model. Report the failure and wait, or switch back to the Balanced profile
(`.omp/profiles/switch-profile.ps1 balanced`).
