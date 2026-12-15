# 2026-12-15 — Sakura Retreat (H02), owner-tree reuse, skill admission & continuous technique learning

Task owner: lead (root agent) with specialist subagents (asset modelers, tree steward, vision/video analyst, skill
scouts, existing-capability auditor, habitat architect, pixelmatch integrator, fresh-context UI/visual reviews).
Task branch/worktree: **`feat/habitat-02-sakura-retreat`** @ `C:\Users\phcar\Dioramates-worktrees\sakura-h02`, started
from local `main` @ `e7bcc26ec6bd23d4ea3075c17905e50b3ff8e661`. Main was not edited while the task was active.
Evidence/decisions: `bible/decisions/0034…0036`, `reports/sakura-retreat/SAKURA-RETREAT-REPORT.md`,
`reports/trees/OWNER-TREE-LIBRARY-2026-12-15.md`, `reports/learning/technic/`, `docs/learning/ADMISSION-GATE-2026-12-15.md`.

## Outcome summary

| Deliverable | State | Evidence |
|---|---|---|
| Habitat 02 — Sakura Retreat | **implemented, provisionally integrated**: 9 reusable tiles on existing terrain/water/physics/nav; Studio + Electron registered; **no human art approval** | `content/scenes/sakura-retreat.json`; `tests/sakuraRetreat.test.ts` 8/8; Studio shots; Desktop selftests; portable exe |
| 11 reusable props + 17 colours/18 materials | **authored & QA-clean**: Blender 5.3 builders; 11/11 game-profile QA 0e/0w; 11/11 clean-process interchange QA; 5.41 MiB total | `tools/assets/build_sakura_retreat_props.py`, `build_sakura_landmarks.py`; `reports/sakura-retreat/blender-qa/`; `interchange-qa.json` |
| Owner-tree reuse policy + 15-tree library | **persisted & applied**: raw 15 inspected/rendered; 5 new registered + runtime derivatives; 4 small Sakura tree generated assets removed; zero generated trees in Sakura | `AGENTS.md`; `reports/trees/OWNER-TREE-LIBRARY-2026-12-15.md`; `owner-tree-contact-sheet.jpg`; `tools/trees/sakura_ornamental.mjs`; ADR 0035 |
| Skill admission gate | **executed**: 1 skill admitted (`blender-interchange-qa` via EL4 v2.0.0 pin bump, used 11/11, registry 64→65), 1 tool admitted (`pixelmatch` ISC vendored + wrapper + 5 tests), others rejected/deferred with reasons | `docs/learning/ADMISSION-GATE-2026-12-15.md`; `content/skills.json`; `tools/visual/pixelmatch/`; `pixel-diff.mjs` |
| Continuous video learning | **48/48 analyzed**: hash index, 692 keyframes, 48 sheets, local audio, no ASR (blocked); 3 Trial + 2 Studied techniques added; P0 applied subset; P1/P2/P3 backlog | `reports/learning/technic/{video-index.json,ANALYSIS.md,technique-matrix.md,BACKLOG.md,README.md}`; `.agents/skills/continuous-technique-learning/` |
| Docs / decisions / recovery | ADR 0034 (Sakura), 0035 (tree reuse), 0036 (learning/admission); Bible synced; Integration Status updated; local pre-merge checkpoint | `bible/decisions/`; this file; `INTEGRATION-STATUS.md`; `RECOVERY.md` |

## Gates actually run (this branch, final revision)

- `npm run check` → **PASS**, **60 test files / 693 tests** (baseline 58/679); includes typecheck, validate, format,
  schemas, Bible check, `skills:verify` (65 match), and all tests. Targeted: `sakuraRetreat` 8/8, `pixelDiff` 5/5,
  `hybrid` 14/14, `collection-library` 11/11, `skills` 11/11, `scale` 32/32, `techniques` green.
- `npm run validate` → **0 errors, 36 warnings** (all pre-existing generic skill-usage warnings; Sakura scene has
  zero scene/nav/palette/scale warnings); palette 161 / 0 outliers; 9 tiles; 12 connections; 0 bad connections.
- `npm run build` → **PASS** (Vite; expected large-chunk advisory only).
- `npm run production:smoke` → **PASS**: health (OMP 19.6.0, Blender 5.3.0, skillIntegrity true, all agent skills
  discovered, autoload valid), asset toolchain, physics **16/16 gates**.
- `npm run skills:verify` → **65 registered skills match** `.claude/skills` hashes/names/licences.
- Blender asset QA → **11/11 PASS 0 errors / 0 warnings** (`game` profile; 6-view sheets inspected).
- `tools/evidence/sakura-interchange-qa.mjs` (new admitted skill `blender-interchange-qa`) → **11/11 PASS** clean
  re-import; exact triangle counts, dimensions within 1.5%, UVs+materials present, 0 errors.
- `tools/evidence/sakura-studio.mjs` → Studio at `?scene=sakura-retreat`: **0 browser errors**, 8 captures
  (day/front/side/top/nav+colliders/scale/snow/rain), `studio-sakura-day.png` 1440×1080; Studio status at day
  **60 fps · 15.2 ms · 1,521 calls · 4.03M tris** (own diagnostic).
- Packaged Desktop (`release/win-unpacked`, Electron 45.7.0, isolated `PB_USER_DATA`, `--scene=sakura-retreat
  --framing=diorama`):
  - eco 22.9–25.1 fps (GPU 8–85 ms; isolated eco run 25.12 fps), low 29.9 fps — **below 60; reported honestly,
    pre-existing eco-tier issue, not hidden**;
  - medium **59.8–59.9 fps** (4.9–5.1 ms frame, 5.9–7.9 ms GPU, ~751–753 calls, ~2.00M tris, ~1.17–1.23 GB tree);
  - high **59.82 fps**; medium **snow/winter 20:30 59.82 fps** (GPU 7.97 ms); portable exe (497,301,600 B) medium
    clear **59.83 fps**.
- Real player saves verified unchanged vs prior audit: `%APPDATA%\pocket-biomes\save.json` SHA-256
  `2D00D9D7…A6F` mtime 2026-12-13; `settings.json` `98148D87…369`; all isolated runs used `PB_USER_DATA` copies under
  recovery. No real save/settings write occurred.
- Incremental learning: first run 48 new/extracted; second `--no-extract` run **48 unchanged, 0 modified, 48 reused,
  0 extracted**.

## What was not done / known failures & caveats

- **No human approval** of Sakura art, materials, owner-tree derivative, techniques or registered skills. All Sakura
  art stays `provisional`; new techniques are `trial`/`studied`; 0 `validated` additions (no controlled benchmark).
- **Eco/low tiers underperform** on Sakura at diorama framing; medium/high/snow/portable ~60 fps. Memory ~1.2 GB.
  Fixing eco scaling/quality is a separate owner/performance task; no quality gates weakened.
- **Desktop selftest screenshots show the first-run welcome card** over the diorama even with an onboarded save copy;
  performance was measured on the live world. Clean visual review uses Studio captures. No claim that e2e playtest was
  rerun or fixed — `e2e:playtest` pre-existing 14/17 issues (step09 stochastic species, step11 cascade, step15 eco
  idle) remain untouched.
- **Audio narration transcription blocked** (no authorised local ASR; no paid API; 0 embedded subtitles). No narration
  claims; visual/timestamped evidence only; sampling gaps flagged by analysts (e.g., V12 trick 3, V46 step 7, V47
  final step not captured by uniform frames).
- **No push of public snapshot** in this task. Local branch merged to local `main` (`914a8787`, after owner raw-tree
  tracking `6033e73f`); final docs/manifest commits follow. `repo:publish` dry-run **PASS** at `main` @ `ac9d2e5e`:
  **1,761 project files / 185.52 MiB** (target <200 MiB; max 9.93 MiB), secret scan PASS 0 blockers (369 pre-existing
  local-user-path/email warnings), 0 forbidden/LFS/unclassified. `assets:verify` on `main`: **1,585/1,585 required
  valid**; manifest 6,208 excluded files/3.81 GiB. Public publication requires fresh explicit owner confirmation;
  full local history was never pushed; `origin/main` remains P4.
- **Skill pin bump caveat:** EL4 v1.4.3→v2.0.0 re-vendored 14 incumbents; only `blender-interchange-qa` scripts were
  deep-read/executed this task; incumbents' historical uses preserved, changed scripts not all re-read/re-benchmarked.
  `.agents/skills` mirrors synced for changed text skills; `blender-interchange-qa` is static-prop-tested only (no
  animated trajectory test).
- **Owner tree gaps reported, not filled:** no dedicated owner Moonbell Tree (placeholder stays); no owner tree for
  jungle/pirate-ship/wild-west/moon among the 15; unused owner refs (Joshua/Acacia/Banyan/concept board) have no raw GLB.
- **Not implemented (backlog):** planar reflections; hail/fog/heat/rainbow weather layers; per-scene lighting/palette;
  runtime procedural generator; P1 progression/dialogue/store/mining/spin systems; any combat. Moonbell otherwise
  untouched. Pre-existing Studio `takeDisk`/HMR non-default-scene reset bug remains outside this task.
- **Visual gaps to concept** recorded in report §4 (shared camera/global palette, owner hero tree wider/denser,
  simplified pavilion/hut/pond rim geometry, more pink density than concept). Human art review is required.

## Recovery & handoff state

- Pre-task checkpoint: `C:\Users\phcar\Dioramates-recovery\20261215-final-postpublication-final` (12.44 GB, verified;
  unchanged).
- Task evidence external: `20261215-1500-sakura-research` (research reports, clones, logs, desktop profiles),
  `20261215-1520-tree-contact` (75 raw tree renders + logs), `20261215-1600-tool-selftest`,
  `20261215-1600-video-learning` (48 sheets/frames/audio). Pre-merge branch checkpoint: `RECOVERY.md` addendum.
- No stashes; no detached HEAD; task worktree cleaned only after merge/integration and verification.
- Owner-tree raw 5 new GLBs copied byte-identically from main's untracked owner files and tracked on the task branch;
  main's original untracked copies remain (now also integrated when merged). No raw owner file was overwritten.
