# DIORAMATES — Repository Consolidation & Cleanup Report

**Date:** 2026-12-15 (Asia/Bangkok, +07) · **Owner:** lead (root agent) · **Scope:** `C:\Users\phcar\Projects\performance-idle\Dioramates`

> **Outcome in one paragraph.** The interrupted OMP session's uncommitted Moonbell Springs / environment / OMP work
> was recovered, validated and merged into `main` together with the owner-supplied tree sources and references, the
> missing P03/MVP/Moonbell evidence and the test/tooling fixes needed to make the tree green. Candidate Grubbin, Q4-audit
> and Q5 art was **not** promoted because no human approval exists; it remains on its branches/worktrees and is pinned
> by Recovery References and a verified external backup. `main` is clean, builds and passes all 669 tests — including
> from a fresh detached checkout — and its production merge commit is
> **`b10fd662b41d4424a89b276532ec589bb740ab92`**. The non-force push to `origin` failed with GitHub HTTP 500;
> `origin` remains empty and the local commit is intact. This report is a docs-only addendum after the merge.

> **Update — 2026-12-15 finalization (later the same day):** this document records the consolidation as it stood at
> 12:52 +07. Afterward the failed push was diagnosed (main-only pack 3.31 GiB > GitHub's 2 GiB push limit; a
> 132.48 MiB historical recording > the 100 MiB hard per-file limit), a verified pre-publishing recovery checkpoint
> was created, a policy-driven lightweight publisher with local asset manifest/restore was added, portable packaging
> was validated, and — after explicit owner confirmation for the public repository — the lightweight snapshot was
> published to `origin/main` from a separate workspace. Full local history/assets/approvals/candidates remain
> preserved, so local `main` and `origin/main` intentionally do not share a SHA. See
> [2026-12-15-finalization.md](2026-12-15-finalization.md), [INTEGRATION-STATUS.md](INTEGRATION-STATUS.md),
> [RECOVERY.md](RECOVERY.md) and `docs/publishing/*`.

## 1. Initial repository state

Audit started 2026-12-15 11:47 +07. Repository root is the independent `Dioramates` Git repository (the parent
`performance-idle` repository is a legacy monorepo and was not modified).

| Item | State at audit start |
|---|---|
| Checked-out branch / HEAD | `main` @ `14719530585ce01bc65d66908cd431e953738b36` — “Merge frozen Noctule Q4 collection and 52 native runtime bindings” (2026-12-14 23:03:37 +07) |
| Staged changes | 0 |
| Modified tracked files | 57 |
| Untracked files | 2,101 files (many directories collapsed to 478 entries); ~2.33 GB |
| Git stashes | 0 (`git stash list` empty) |
| Local branches | `main`, `master` (9717031), `art/grubbin-q4` (b5aea57), `art/creature-q4-final-audit` (018dedf), `codex/q5-rarity` (0cf1998), `rejected/m06-art` (7665a58) |
| Remote branches | none (`git fetch --all --prune` exit 0, no refs; `origin` = https://github.com/phcaradanai/Dioramates.git, empty) |
| Worktrees | primary `main`; `C:\Users\phcar\.codex\worktrees\grubbin-q4\Dioramates` (`art/grubbin-q4`); `C:\Users\phcar\.codex\worktrees\q4-final\Dioramates` (`codex/q5-rarity`); detached `C:\Users\phcar\Projects\performance-idle\Dioramates-clean` @ 24a6728 |
| Hidden refs | `refs/codex/turn-diffs/checkpoints/…/1797303760853/…` → tree `3478327…` (working-tree snapshot at 10:02:40 +07, 8,307 files) |
| Recoverable dangling commits | 17 unreachable commits (auto-stash WIP/index snapshots + one pre-amend Puddlim commit) |
| Git LFS / submodules | Git LFS 3.8.1 installed, 0 LFS files, no `.gitmodules`; owner GLBs and existing binaries are ordinary Git blobs |
| Working tree baseline | `npm run typecheck` failed at `tests/moonbellSprings.test.ts:196` (missing `lod` in fixture); `validate` 0 errors / 36 warnings; `format`, `schemas`, `bible` passed; `skills:verify` failed on regenerated `__pycache__`; tests: 3 files / 6 tests failed (3 hybrid, 1 hybridPhysics, 2 skills) |

### Concurrent-development freeze check

- The OMP log records **session exit at 2026-12-15 11:42:47 +07 (04:42:47Z), reason `sighup`, kind `signal`,
  `pendingToolCalls: 0`**. The last source write was 11:42:14 (`tools/moonbell-studio-preview.mjs`; last production
  source write 11:38:35 `content/objects.json` / `src/desktop/main.ts`).
- Only the idle `omp.exe __omp_worker_daemon` remained; no OMP session process, no active Electron/Vite build, no
  lockdown (`*.lock`, `MERGE_HEAD`, etc.). Repeated write scans through 11:51–12:05 found no new writes. The Codex
  worktree commits ended at 10:36; no writer was using them. No process was terminated or disturbed.
- Conclusion: the previous OMP session was **interrupted, not active**. Its work was frozen in the working tree and
  handled as recoverable uncommitted work. Every change was backed up before the first repository edit.

## 2. Recovery checkpoint (created before mutation)

Full details and restore commands: [RECOVERY.md](RECOVERY.md).

- **Location:** `C:\Users\phcar\Dioramates-recovery\20261215-1155-pre-consolidation` — 34.57 GB / 28,571 files, outside
  the working tree.
- **Working-tree backup:** 21,490 files / 11,893.1 MB, SHA-256 manifest verified **0 missing / 0 mismatched** (85.8 s).
- **Git history:** `pre-consolidation-all.bundle` (4,548.9 MB, 11 refs, complete history, `bundle verify` okay; restore
  clone `restore-check` has `main` = 1471953 and `fsck --connectivity-only` exit 0); `with-recovery-refs.bundle`
  (4,549.1 MB, 36 refs including all 25 `refs/recovery` refs, verified okay); `main-before-only.bundle` baseline
  (1,981.6 MB).
- **Hidden checkpoint:** `checkpoint-1002.tar` (4,300.3 MB) + `refs/recovery/20261215/codex-turn-checkpoint-tree`.
- **Recovery refs left in the repo:** 25 under `refs/recovery/20261215/` (initial main, master, four preserved art /
  rejected branches, removed worktree, hidden tree, 17 dangling commits). Full mapping: `git/recovery-ref-map.tsv`.
- **External worktrees:** patches and untracked files for `grubbin-q4`, `q4-final`, `Dioramates-clean` under
  `worktrees/`.
- **Caveat:** tracked files, source, content, owner assets, configs, docs and every evidence directory except
  `reports/tmp` matched the initial inventory exactly. `reports/tmp` is ignored tool scratch; 7,527.3 MB of its
  9,090.8 MB initial size was copied (nested generated copies excluded). Root `tmp` (564.1 MB) was copied fully.

## 3. Branches discovered

Initial relation to `main` @ 1471953, from `git rev-list --left-right --count main...<tip>` and content inspection:

| Branch | Tip | Behind / ahead | Content and approval state | Disposition |
|---|---|---|---|---|
| `main` | 1471953 | 0 / 0 | Production base: 52 approved native variants, frozen Nimbus/Noctule etc. | Kept; received the validated consolidation merge. |
| `master` | 9717031 | 26 / 0 | Fully merged ancestor; old handoff pointer. | **Already integrated**; deleted after pinning `refs/recovery/20261215/master`; still in history. |
| `rejected/m06-art` | 7665a58 | 108 / 0 | Ancestor of main; rejected agent-authored M06 forest art (rollback `02b827e`, policy ADR 0027/AGENTS.md). | **Rejected / preserved-only**; branch kept as documented pointer; never reapply. |
| `art/grubbin-q4` | b5aea57 | 0 / 1 | 501 files, +23,775 / −26. 48 files / 11.55 MB of Grubbin R01 (rejected baseline) and R02 (review) sources, GLBs and albedo; 440 review files / 115.74 MB; tools and shared evidence-only edits. All 8 GRU variants remain `provisional`; **0 approvals**; collection README says “PENDING FINAL HUMAN VISUAL APPROVAL”, “not merged into main”. | **Candidate — no merge**; kept with worktree, recovery ref and backup. |
| `art/creature-q4-final-audit` | 018dedf | 0 / 2 (includes Grubbin) | Adds 3 R03 candidates (GRU-005/007/008, 9 files / 2.33 MB), `q4-audit` evidence (1,398 files / 356.51 MB), audit tooling, candidate-only `q4Pastel` rig guard (`userData.q4Pastel`, CUR-006/CUR-010/PIP-006 only), `content/skills.json` and Bible/skill evidence. Audit: 49 approved unchanged, 11 pending human decision. | **Review/experimental — no merge**; kept on branch, recovery ref and backup. |
| `codex/q5-rarity` | 0cf1998 | 0 / 3 (strict superset of Grubbin + Q4 audit) | Adds 9 Q5-r01 candidate dirs (18 files / 25.10 MB) and `q5` evidence (373 files / 109.46 MB), tools; Q5 review reports 44 approved / 16 human-review items. No files under `public/assets/`, no `families.json` or collection registration changes. | **Review/experimental — no merge**; kept on branch + worktree, recovery ref and backup. |

No automatic approval or live-registration change was made for any candidate. `approved/` and `assets/golden/` remain
empty/unchanged; `content/creatures/families.json` stays 52 approved / 8 provisional (Grubbin).

## 4. Worktrees discovered

| Worktree | HEAD / branch | Initial status | Final disposition |
|---|---|---|---|
| `…\Projects\performance-idle\Dioramates` | `main` | Dirty (57 M, 2,101 untracked) | **Kept**; now clean `main` @ merge + docs addendum. |
| `…\.codex\worktrees\grubbin-q4\Dioramates` | `art/grubbin-q4` @ b5aea57 | Tracked clean; untracked 10 GLBs, 3 JPGs (SHA-256 identical to main) + 15 `.pyc` | **Kept** for pending art review. Backed up; no active writer. |
| `…\.codex\worktrees\q4-final\Dioramates` | `codex/q5-rarity` @ 0cf1998 | Tracked clean; same 10 GLBs + 3 JPGs + 12 `.pyc` | **Kept** for pending Q5 review. Backed up; no active writer. |
| `…\Projects\performance-idle\Dioramates-clean` | detached 24a6728 | Only `M tests/litter.test.ts`; blob `00248ab` **identical** to `main:tests/litter.test.ts` (already committed as `dc18492`); 0 untracked | **Removed** after verification; recovery ref + backup. Not in use. |

Other Codex directories (`cinderpuff-q4`, `nimbus-q4`, `noctule-q4`, `2cf8`, `5941`, `c22f`, `c26b`, `motion-baseline`)
contain unrelated `figther-ai` work or metadata, not Dioramates worktrees; untouched. `pb-before-wp3` contains only a
`node_modules` link; untouched.

## 5. Stashes and recoverable dangling work

- `git stash list` was empty before and after. **No stash ref exists**, so none was deleted.
- `git fsck --full --no-reflogs --unreachable` found **17 unreachable commits** (plus 92 trees / 527 blobs). All are
  now reachable under `refs/recovery/20261215/dangling/<short>` and included in the recovery bundles:
  - **7 empty index/tree snapshots** already represented in main (`dd94a08`, `28a5843`, `ee30a15`, `5fb3597`, `6a4630b`,
    `ae669f4`, `8cfdb88`) and `3c3b050` whose content blob is already in main.
  - **6 WIP snapshots on main/integration** (`0180549`, `179fb37`, `2e6c130`, `08eb7d1`, `ca6f462`, `bf31cc0`):
    27/26 changed blobs equal the final dirty worktree content; only older `tools/validate.ts`, `vite.config.ts`, or
    `src/desktop/main.ts` variants. No missing source.
  - **1 pre-amend Puddlim commit** (`6bef40e`) differing from reachable `f6e4890` only by a deleted `__pycache__` file.
  - **2 older drafts** with some unique historical blobs: `b01083b` (collection-library-era WIP, 43 files) and
    `5ad8cc4` (early Milestone-03 WIP on master, 69 files). Preserved-only; not merged because later main work
    evolved/superseded them and no unique production asset was identified.
- The hidden Codex tree snapshot was preserved (ref + tar + bundle). Compared with the final dirty tree, no file was
  missing; 30 tracked source/doc files had evolved from the 10:02 snapshot to the 11:42 tree, and their newer content is
  in main.
- Two further unreachable commits (`f877a8c`, `24fb1c6`) are pre-amend, message-only versions of local commits
  `73bcf7a` / `8f2ffa4` with identical trees; they are not work.

## 6. Classification of all changes

| Classification | Work | Handling |
|---|---|---|
| Already Integrated | `master`; `rejected/m06-art` (ancestor, rollback applied); `Dioramates-clean`; `Puddlim-Q4.bundle` head `f6e4890`; 7 empty dangling snapshots; pre-amend Puddlim; two message-only amends | Branch/worktree/bundle cleanup after verification; recovery refs/bundle keep history. |
| Ready to Integrate → Integrated | Dirty main Moonbell/environment work; owner tree GLBs + references; OMP profiles/agents/config; ADR 0033; P03/MVP/Moonbell evidence; validation summaries | Eight commits on the temporary integration branch, validated, merged. |
| Uncommitted Valuable Work | 57 tracked modifications + untracked Moonbell sources/GLBs/evidence/assets; old P03/MVP captures; candidates | Backed up first; production/evidence committed; stale generated noise restored to HEAD or archived. |
| Duplicate Implementation / Superseded | Older `b01083b` / `5ad8cc4` WIP drafts; pre-amend commits; duplicate root bundle; old generated reports restored to HEAD | Preserved via recovery refs/bundle; not merged. |
| Experimental / Review | `art/grubbin-q4`, `art/creature-q4-final-audit`, `codex/q5-rarity` | Kept on branches/worktrees, recovery refs and backup; **not** in main live registration. |
| Rejected | `rejected/m06-art` | Kept as documented branch; never reapply. |
| Owner Approval Required | Moonbell Springs art (procedural props + placeholder Moonbell tree); Grubbin Q4 R02/R03; three optical candidates; nine Q5-r01 candidates | Provisional/candidate status preserved; explicit blockers below. |
| Conflict Detected → Resolved | Hybrid tests vs new `whisperwood_pine`; Moonbell type fixture; hybridPhysics seam-hop wait; production health multi-autoload/explicit model; ADR 0033 stale counts; stray Vite tunnel hostname | Fixed on integration branch; see §8. |
| Generated Cache / Temporary Files | Chromium test profiles, `.blend1`, `__pycache__`, `tmp-profile`, root `tmp`, `reports/tmp`, logs, stale pre-final captures, one-off preview harness | Removed from working tree after backup; ignores added; never committed. |

## 7. Recovered work and merged commits

Temporary integration branch `integration/consolidation-20261215` was created from `main` @ 1471953, carried the
recovered working-tree changes through eight commits, and was merged with `--no-ff` into `main` (then deleted):

| Commit | Message | Scope |
|---|---|---|
| `73bcf7a` | `chore(hygiene): ignore generated profiles and remove tracked Chromium caches` | 97 files (+18 / −689): `.gitignore` + removal of 96 accidentally tracked P03.1 profile files from the current tree. |
| `8f2ffa4` | `chore(omp): version project OMP profiles, custom agents and quality protocol` | 50 files (+2,617 / −63): 10 custom agents, live MVP-Efficiency `.omp/config.yml`, balanced + quality-first profiles, quality brief/report/index + smoke evidence, OMP protocol, P03.2 backlog, known-failure resolution note. |
| `8d1c5d0` | `feat(assets): preserve owner-supplied tree sources and reference images` | 28 files: ten owner GLBs (745.61 MB; SHA-256 match `tools/trees/sources.json`), 14 tree + 3 tile references (20.35 MB), `REFERENCES.md` provenance. |
| `ffbb78d` | `feat(environment): integrate Moonbell Springs as provisional Habitat 01` | 116 files (+3,616 / −133): Habitat scenes, water/bridge/walkable deck, 9 modular props (`.blend` + `.glb`), builder, scene JSON, content/schema/Bible updates, tests, refreshed QA renders, stray tunnel host removed. Art stays provisional. |
| `f9bf0b9` | `fix(test): wait for seam hops when walking the hybrid grove` | 1 file (+4 / −1): resolves the documented pre-existing hybridPhysics failure without touching gameplay/physics/nav. |
| `1d827c3` | `chore(evidence): recover uncommitted evidence and final runtime proof` | 1,364 files (+4,695 / −6): P03/P03.1 raw evidence, MVP media/screenshots, candidates, QA images, validation summaries, refresh/final Moonbell evidence, Playwright Studio captures, forest baseline, e2e output. |
| `8eca1c5` | `fix(toolchain): validate multi-skill autoloads and explicit agent models` | 1 file (+9 / −3): production health now validates every autoload entry and accepts explicit model IDs; `production:smoke` passes. |
| `c2e0978` | `docs(agents): add repository hygiene rules and integrate ADR 0033` | 3 files (+93 / −7): `AGENTS.md` current status + mandatory workflow/hygiene; ADR 0033 updated and indexed. |
| **`b10fd662b41d4424a89b276532ec589bb740ab92`** | **Merge repository consolidation 2026-12-15 into main** | Parents `1471953` + `c2e0978`; tree `aa130bd68d49cd6a61b8bb8dda795edb1a0d32b3` identical to validated integration tip. **1,660 files changed, +11,065 / −902** vs 1471953. |

This report, [RECOVERY.md](RECOVERY.md) and [INTEGRATION-STATUS.md](INTEGRATION-STATUS.md) are added by the docs-only
addendum commit immediately after the production merge; the merge tree above is the validated production state.

### Preserved experimental work — where and why

| Work | Where it lives | Why not in main |
|---|---|---|
| Grubbin Q4 R02 (8 candidates; R01 rejected baseline) | Branch `art/grubbin-q4` @ b5aea57, worktree `…\.codex\worktrees\grubbin-q4\Dioramates`, `refs/recovery/20261215/branch-art-grubbin-q4`, backup `worktrees/grubbin-q4` + bundles | Pending final human visual approval; no `approved/approvals.jsonl` entry; live count 52/60. |
| Q4 audit (3 R03 + 3 optical candidates) | Branch `art/creature-q4-final-audit` @ 018dedf, recovery ref, bundles | Review-only; 49 approved unchanged, 11 need one human decision; optical candidates behind `q4Pastel` opt-in only. |
| Q5 rarity study (superset; 9 Q5-r01 candidates) | Branch `codex/q5-rarity` @ 0cf1998, worktree `…\.codex\worktrees\q4-final\Dioramates`, recovery ref, backup `worktrees/q4-final` + bundles | Review-only; 44 approved / 16 human-review; no live registration or public asset changes. |
| M06 agent-authored forest art | Branch `rejected/m06-art` @ 7665a58, recovery ref, bundles | Explicitly rejected by owner; preserved only as history. |
| Older WIP drafts / hidden checkpoint | `refs/recovery/20261215/dangling/*`, hidden ref + recovery tree ref, backup archive/bundles | Historical snapshots; no unique production deliverable beyond what is now in main. |

## 8. Resolved conflicts and integration fixes

No Git merge conflict occurred (dirty work was committed on an integration branch straight from `main`; art branches
were not merged). The following real integration conflicts were found and resolved:

1. **`tests/moonbellSprings.test.ts` type fixture** — adding `visual` with `representation: 'mesh'` failed
   `tsc` because schema output requires the defaulted `lod`. Added a complete `lod` fixture; assertion unchanged.
2. **`tests/hybrid.test.ts` vs new `whisperwood_pine`** — the test's `hybrids` filter (`visual.recipe`) now also
   matched the new habitat pine, breaking the original-four invariants and looking for a nonexistent
   `tree_v4.runtime.json`. Scoped the lossless/fidelity assertions to the four original `hybrid_tree_v1..v4`; kept
   recipe/atlas validation for every recipe-backed tree; added an explicit test locking `whisperwood_pine` (provisional,
   `tree_v4.runtime.glb`, `blend` default). No acceptance was weakened; the new object's contract is now explicit.
3. **`tests/hybridPhysics.test.ts` pre-existing walk failure** — reproduced on clean HEAD 1471953 (known failure
   documented in `reports/p03_1/KNOWN-PREEXISTING-FAILURES.md`). Root cause: the loop stopped when `agent.moving()`
   became false at the start of a seam hop; `requestJump` clears the walking path while the agent is still in
   anticipation → airborne → recovery before resuming. Waiting for `agent.moving() || agent.jumpPhase !== 'grounded'`
   makes all four trees finish within 0.05 m of target with no static intersection. **No gameplay/physics/navigation
   constant changed.** Recorded in the known-failures file.
4. **`tools/production/health.mjs` vs current specialist agents** — health demanded one autoload skill and a `@role`
   model alias. Current agents legitimately autoload multiple allowlisted skills and `vfx-artist` declares an explicit
   `openai-codex/gpt-6.2-sol:high` model. Health now validates every autoload entry against the allowlist and accepts
   either role aliases or explicit model IDs. `npm run production:smoke` now passes.
5. **Vite `allowedHosts`** — removed a stray temporary Pinggy tunnel hostname from `vite.config.ts` before commit.
6. **ADR 0033 stale counts** — updated from “19 approved / 41 provisional / five families” to the actual
   “52 approved / 8 provisional (Grubbin only)” and indexed; decision itself unchanged.
7. **Generated noise vs valuable work** — restored tracked-only Curlet QA JSON reports (timestamps/key order only),
   `tree_v1/impostor.json` (`renderSeconds` only) and old tracked screenshots to HEAD rather than commit noise, after
   backup; the newer duplicate screenshot set was committed separately. Refreshed final evidence instead of committing
   stale captures.

## 9. Cleanup performed

All removals were backed by the verified recovery checkpoint; Git history was not rewritten and existing tracked
history remains reachable.

| Removed / cleaned | Amount | Reason / preservation |
|---|---|---|
| Tracked P03.1 Chromium profile files (`reports/p03_1/B/profiles/*`, `probe*/profile-9512/*`) | 96 tracked files removed from current tree (whole six profile dirs = 400 files / 72.25 MB incl. untracked/ignored) | Accidentally tracked test profiles/caches (including test save/settings fixtures and Trust Tokens metadata); not production saves. History retained; backup copied. |
| Untracked/moonbell Chromium profile `reports/moonbell-springs/tmp-profile` | 111 files / 12.86 MB | Test harness scratch; final captures regenerated in isolated recovery profiles. |
| Blender auto-backups `assets/environment/moonbell/*.blend1` | 9 files / 1.59 MB | Previous-run backups; final `.blend` + GLB kept. Tracked `PIP-009-q4-source.blend1` untouched. |
| `Puddlim-Q4.bundle` at root | 82.16 MB | Redundant backup; head `f6e4890` already in main; backup copy preserved. |
| One-off `tools/moonbell-studio-preview.mjs` | 3.4 KB | Used unregistered `ego-browser`; produced no output; replaced by project Playwright verification. Backup preserved. |
| `reports/trees/qa/*.blend` | 6 files / 50.72 MB | QA copies derived from runtime GLBs, not owner originals; tracked PNG sheets remain; backup preserved. |
| `m03-tmp-transparent-*.png` (4), `reports/p03/wp4/_dbg.png`, stale pre-final `desktop-golden-back` + shots | 7 files | Temporary/stale captures; backup preserved; final evidence recaptured. |
| Python bytecode / regenerated `__pycache__` | 3 initial files + regenerated cache | Generated; scripts tracked; ignore rule added. |
| Root `tmp/` scratch (`fid-v*`, `bake-v*`, `glbimg_*`, debug) | 439 files / 564.1 MB (backup copy), plus our own temporary scripts | Regenerable scratch; fully copied to backup before deletion. |
| Ignored `reports/tmp/` scratch | 13,053 files / 9,090.8 MB (backup has 12,714 / 7,527.3 MB; see Recovery caveat) | Generated profiles, fixtures and derived copies; gitignored; backup copy retains most. |
| Ignored `console.log`/logs under `reports/p03*` | 30+ ignored files | Scratch logs; backup preserved. |
| We added precise ignores | `.gitignore` updated | `/tmp/`, `__pycache__/`, `*.py[cod]`, `*.blend1/2`, `/*.bundle`, `reports/**/tmp-profile/`, `reports/**/profiles/`, `reports/**/profile-*/`, `reports/trees/qa/*.blend`, `GrShaderCache`, `GPUPersistentCache`, `Code Cache`, OMP local config backups/snapshots. No broad `*.json`/`*.png`/`*.glb` rules. |

Empty directories: temporary `reports/moonbell-springs/studio-shots` and scratch `tmp`/`reports/tmp` were replaced or
removed; Git does not track empty directories. Kept locally/ignored: `.omp/config.yml.bak`,
`.omp/profiles/balanced/global-config.snapshot.yml`, `.omp/profiles/balanced/effective-settings.json`, final `dist/`,
older `release/`, `node_modules/`.

## 10. Production assets preserved and verified

- **Owner-supplied tree models:** 10 raw GLBs in `assets/models_mesh/trees/` (745.61 MB; original filenames including
  deliberate spaces preserved) are now tracked in `main` (`8d1c5d0`). All ten SHA-256/byte sizes match
  `tools/trees/sources.json`; derived runtime/fidelity files remain in `public/assets/environment/tree-lab/` and were
  not overwritten.
- **Owner references:** 19 tree PNGs (14 new + 5 existing) and 3 tile JPGs (20.35 MB new) tracked and documented in
  `assets/references/REFERENCES.md`; `tools/trees/sources.json` maps the ten runtime-linked tree references.
- **Moonbell Springs:** 9 editable `.blend` sources (`assets/environment/moonbell/`, 1.60 MB) + 9 exported GLBs
  (`public/assets/environment/moonbell/`, 1.47 MB; 40,970 triangles total; 0 embedded textures; material names all
  resolve), scene JSON, builder, 63 QA renders re-rendered from the final `.blend` files, build report
  (`qaPass` 9/9; warnings: waterfall mesh lowest point −0.08 m and one hidden back-face pair on dream flowers —
  disclosed, unchanged).
- **Creatures:** all 60 native runtime GLBs, 60 source GLBs and 60 source `.blend` files remain tracked/present;
  registry still 52 approved + 8 provisional (Grubbin). Curlet/Pipkin/Puddlim/Cinderpuff/Nimbus/Noctule approval data
  untouched. No existing save IDs changed.
- **Runtime reference audit:** 217/217 file references in the final content resolve (families 192, objects 25,
  materials/tiles names, Moonbell GLBs); scene slots resolve; no broken runtime asset links. `npm run validate`:
  0 errors / 36 warnings; 9 tile types, 31 objects, 40 object variants, 144 palette colours, 30 physical colliders,
  409 walkable cells, 1 nav component, 28 POIs / 22 reachable, 60 native variants.
- **Other production material:** Project Bible + ADRs (0033 now tracked), OMP custom agents/profiles/quality
  protocol, all P03/MVP/candidate evidence, tests, and the Blender/QA source evidence are tracked or in the verified
  backup. `approved/` and `assets/golden/` were not modified by agents.
- No secrets/credentials were found in dirty text files (API keys, tokens, private keys, cookies: none) or committed
  by this work. Local `.omp` snapshots and test profiles were kept out of Git.

## 11. Validation results

All commands were run against the actual final tree. Outputs are in the recovery folder (`check-*.txt`, `build-*.txt`,
`production-smoke*.txt`, `clean-main-check.txt`).

### 11.1 `npm run check` — final main and clean checkout

| Gate | Result |
|---|---|
| TypeScript (`tsc --noEmit`) | **PASS** |
| Content validation | **PASS** — 0 errors / 36 warnings (warnings pre-existing; examples: skills used without recorded script reads, legendary rarity warning) |
| Format check | **PASS** — content format ok |
| Generated schemas | **PASS** — up to date |
| Bible sync | **PASS** — 56 generated blocks in 17 chapters |
| Skills integrity | **PASS** — 64 registered, checksums match after removing generated pycache |
| Unit/integration suite (`vitest run`) | **PASS — 57 test files, 669 tests passed, 0 failed** (duration 8.9–10.4 s) |

- Baseline dirty tree: typecheck failed (1), skills failed (2, pycache), hybrid failed (3), hybridPhysics failed (1) =
  3 files / 6 tests failed. Clean `main` @ 1471953 reproduced the hybridPhysics failure. All are resolved.
- **Clean detached worktree check:** a fresh `git worktree add --detach … main` checkout (7,762 tracked files, only
  `node_modules` junction; no untracked assets) passed `npm run check` with **669/669 tests**, including owner raw
  source inspection and Moonbell/hybrid tests. This proves `main` is self-contained after tracking the raw models.
- `npm run production:smoke`: **health PASS**, **assets PASS** (Meshopt prune/geometry output recorded), **physics
  PASS 16/16 gates** (ground, walls, water, seam, ledge traversal).
- No tests were weakened or skipped; test fixes are described in §8. `KNOWN-PREEXISTING-FAILURES.md` was updated.

### 11.2 Build

- `npm run build` — **PASS** (Vite 8.4.2, built in 966–987 ms; dist assets emitted). One non-fatal pre-existing warning:
  the main `world` chunk is 5,651 kB (gzip 2,049 kB) above the 1,500 kB advisory. Final `dist/` is present/ignored.
- `npm run dist` (portable installer packaging) was **not** re-run; the old ignored `release/` (Dec 13) was left
  untouched and is not part of `main`. This is a remaining verification limit, not a build failure.

### 11.3 Studio runtime (Playwright + installed Chrome, headless; actual Vite app)

| Check | Result |
|---|---|
| Moonbell Springs via `/?scene=moonbell-springs#scene` | **PASS** — page 200, title “Pocket Biomes Studio”, canvas 976×1032, scene renders 3×3 diorama (bridge, stream, waterfall, lanterns, Moonbell placeholder, owner pine, nest), HUD ~60 fps / 9.0 ms / 742 calls / 0.69 M tris; **0 console/page errors, 0 failed requests** |
| Nav overlay / Scale Reference Mode | **PASS** — nav cells overlay toggles and renders; Scale mode shows 1 m grid, 175 cm human, “creature limit 100 cm”, Mochi 85 cm; screenshots saved |
| Forest glade (`/`) regression | **PASS** — loads with canvas, offscreen, **0 errors / 0 failed requests**, screenshot saved |
| Evidence | `reports/moonbell-springs/studio-shots/{studio-moonbell*,studio-report.json}`, `reports/consolidation/studio/{studio-forest-glade.png,studio-report.json}` |

### 11.4 Desktop runtime (real Electron 45.7.0 window, 460×430, isolated recovery test profiles)

| Run | Result |
|---|---|
| Moonbell final high active (day, persisted test profile) | **PASS / 59.80 fps**, frame CPU 7.02 ms, p95 9.0 ms, GPU 3.81 ms, 377,705 tris, 905 MB; screenshot `shots-final/desktop-high.png`; save loaded from old test profile (returning-player banner) |
| Moonbell first-run onboarding | **PASS** — fresh profile shows “A tiny world in your corner” → “Your first egg”, candidate-preview badge visible; `shots-final/desktop-high-onboarded.png`; test save under isolated recovery profile (not user data) |
| Rain / Snow / Creature framing | **PASS** — 59.42 fps (frame 6.29 ms, p95 8.0, GPU 4.11 ms, 370,796 tris, 882 MB); 59.60 fps (5.42 ms, p95 7.22, GPU 3.07 ms, 384,926 tris, 857 MB); 59.82 fps (6.70 ms, p95 8.38, GPU 3.88 ms, 377,674 tris, 959 MB) |
| Day / golden / night / cozy earlier final-content captures | Kept from 11:39 (after last production edit 11:38:35); values ~59.8 fps; see `desktop-{day,golden,night,cozy}.json` |
| E2E hot reload | **PASS** — edit wind.strength 322 ms, restore 320 ms; `reports/e2e-hotreload.json` |
| E2E click-through | **PASS** — empty corners ignore mouse, diorama takes mouse (4/4 probes); `reports/e2e-clickthrough.json` |
| Save compatibility | **PASS** — old test save loaded by final build (403 dew returned while away); onboarding/hatch save written in isolated profile; unit/flow tests pass |

### 11.5 Performance regression check (same final build, fresh isolated profiles, sequential 8 s tiers)

| Tier / phase | Moonbell Springs | Forest glade baseline | Assessment |
|---|---|---|---|
| high active | 59.80 fps, frame 5.78 ms, p95 7.40, GPU 3.10 ms, 375,316 tris, 882.6 MB | 59.08 fps, frame 3.53 ms, p95 4.78, GPU 9.94 ms, 3,370,141 tris, 1,788.6 MB | Both hit 60 fps; Moonbell uses **~89% fewer triangles** and **~51% less memory**. |
| medium active | 59.82 fps, frame 6.00 ms, p95 7.42, GPU 8.36 ms, 347,971 tris, 902.0 MB | 59.10 fps, frame 3.81 ms, p95 5.30, GPU 9.95 ms, 3,334,169 tris, 1,830.2 MB | Same conclusion. |
| eco active | 21.95 fps, frame 124.14 ms, p95 839.5, GPU 0.93 ms, 181,584 tris, 926.7 MB | 22.25 fps, frame 137.99 ms, p95 674.6, GPU 8.41 ms, 1,688,914 tris, 1,862.6 MB | **Pre-existing eco-tier CPU/render stall on the baseline as well** (not introduced by Moonbell); GPU is not the bottleneck. |
| eco idle | page 14.75 fps, frame 4.98 ms | page 14.62 fps, frame 5.52 ms | Same adaptive-tier throttling on both; frame work is ~5 ms. |

The OMP evidence's anomalous eco active result (22.9 fps) was therefore reproduced on the untouched forest baseline,
so it is a pre-existing tier issue, not a Moonbell regression. Medium/high meet 60 fps. This was one sequential
matched run, not an alternating multi-run A/B; raw data in `reports/moonbell-springs/perf-desktop.json`,
`reports/consolidation/perf-desktop-forest-glade.json`, screenshots in `shots-perf/` and
`reports/consolidation/shots-forest-glade/`.

## 12. Final repository state

| Item | Final state |
|---|---|
| Branch / HEAD | `main`; production merge **`b10fd662b41d4424a89b276532ec589bb740ab92`**; report addendum commit follows (final `main` HEAD = addendum; reported in handoff). |
| Working tree | **Clean**: `git status --short --branch` → `## main`; 0 modified, 0 staged, 0 untracked. Only ignored local items remain (`.omp` local snapshots/backup, `dist/`, `release/`, `node_modules/`, a few ignored logs). |
| Local branches remaining | `main`; `art/grubbin-q4`; `art/creature-q4-final-audit`; `codex/q5-rarity`; `rejected/m06-art`. `master` and temporary integration branch deleted after pinning. |
| Remote branches | none (push failed; see §13). |
| Worktrees remaining | primary `main`; external `grubbin-q4` and `q4-final` kept for pending art review. Stale `Dioramates-clean` removed. |
| Stashes | 0. |
| Recovery refs | 25 `refs/recovery/20261215/*` + pre-existing hidden Codex ref. |
| Evidence in Git | Moonbell final proof + refreshed QA; P03/P03.1 raw evidence; MVP playtest/collection media; candidates; root screenshots; e2e outputs; forest baseline; final Studio/Desktop captures. |
| Final content stats | `habitatScenes=2`, objects=31, object variants=40, tile types=9, palette=144, nativeVariants=60, nativeApproved=52, skills=64/64 verified, techniques=27, validator 0 errors / 36 warnings. |

## 13. Remote synchronization

- `origin` = `https://github.com/phcaradanai/Dioramates.git`. `git fetch --all --prune` succeeded but returned **no
  remote refs**; `git ls-remote origin` is empty before and after; `git remote show origin` reports `HEAD branch:
  (unknown)`.
- **Non-force push attempted:** `git push -u origin main` from 12:43:51 to ~12:50:14 +07 (≈6.5 min packing/uploading
  the ~3.5 GB of reachable history). Result: **exit 1**, `error: RPC failed; HTTP 500 curl 22 The requested URL
  returned error: 500`, `send-pack: unexpected disconnect while reading sideband packet`, `fatal: the remote end hung
  up unexpectedly`. Remote still has no refs; no upstream tracking was configured; no force push was used. Log:
  `push-main-attempt1.log` in the recovery folder.
- **Action status:** local `main` retained intact; remote is **not synchronized**. Likely cause is the remote
  repository rejecting/erroring on a multi-GB push (main-before alone is ~1.98 GB as a bundle; consolidated main adds
  ~1.5 GB of raw owner models and recovered evidence). Retry when the remote supports it (or move large binaries to
  Git LFS / a separate asset store with owner approval); do not force. The report addendum is also local.

## 14. Remaining blockers and honest limits

1. **Human art approval — Moonbell Springs.** The nine props were procedurally authored by the previous agent's
   `build_moonbell_props.py`, not owner-supplied; the Moonbell tree is an explicit placeholder. ADR 0027 reserves
   production model generation to the user. The habitat is integrated as **provisional**, clearly labelled, and no
   approval was fabricated; owner review/approval (or replacement with owner models) is required before treating its
   art as production. The `whisperwood_pine` `blend` default is also a new provisional presentation choice (the four
   original hybrid trees keep source-faithful `mesh`); owner should confirm its direction. No new ADR was written for
   the habitat/bridge/water architecture; it is documented in the Bible chapters and this report.
2. **Human art decisions — Grubbin / Q4 audit / Q5.** 8 Grubbin R02 (+ R01 rejected), 3 R03 candidates, 3 optical
   candidates and 9 Q5-r01 candidates await owner decisions. Branches/worktrees/recovery refs retain everything;
   nothing is live-registered.
3. **Eco-tier performance.** Eco active is ~22 fps and eco idle page rate ~15 fps on both Moonbell and the forest
   baseline (frame CPU ~5–124 ms, GPU not the limiter). Pre-existing, but it remains a real performance issue for that
   tier and should be owned by the performance track; medium/high are 60 fps.
4. **Remote not synchronized.** Push failed HTTP 500 (see §13); local commits are intact. A future successful
   non-force push (or LFS strategy) is needed to publish.
5. **Not re-verified:** portable installer packaging (`npm run dist`; old `release/` untouched), OS-level click-through
   beyond Electron's shell instrumentation (existing known limit), and a multi-run alternating performance A/B.
6. **Informational:** 36 validator warnings (0 errors), 2 pre-amend message-only unreachable local commits, hidden
   Codex checkpoint ref and external art worktrees kept by design. The legacy parent repository `performance-idle` was
   not modified.

## 15. Acceptance checklist

- [x] Local and remote branch audit complete (6 local; 0 remote; remote unreachable/empty documented).
- [x] All worktrees inspected; stale fully-integrated `Dioramates-clean` removed; in-use/unmerged art worktrees kept.
- [x] Stashes inspected (none) and all 17 dangling commits recovered/pinned.
- [x] All uncommitted/untracked production files audited, backed up, and either committed or archived with references.
- [x] All valuable work merged or preserved via Recovery References / verified external backup; no production asset lost.
- [x] No secrets committed (scan + no local config snapshots/profiles committed).
- [x] No unresolved merge conflicts on `main`; clean working tree.
- [x] No active agent worktree deleted; no process disturbed.
- [x] `main` is the production source of truth; clean checkout passes full check.
- [x] Repository structure cleaned; precise ignores; generated scratch removed; ignored local config kept.
- [x] Production build succeeds (`npm run build`); smoke passes (health/assets/physics 16/16).
- [x] Studio and Desktop runtime validated on real Moonbell and forest content.
- [x] Existing features: 669/669 tests pass incl. resolved pre-existing hybridPhysics; no regressions in medium/high.
- [x] Verified recovery checkpoint (manifest 21,490/21,490; bundles verified; restore clone fsck clean).
- [x] Real test/tool evidence recorded; final report produced.
- [ ] Remote synchronization — blocked by HTTP 500; local commits retained (documented).

## 16. Skills and tools used (evidence)

- **Project/registered skills read before use:** `.claude/skills/pocket-biomes-techniques/SKILL.md` (Dioramates
  architecture/Technique Library rules), `gamedev-verification/SKILL.md` (evidence discipline),
  `gamedev-game-testing/SKILL.md` (test layers), `iterate-until-verified/SKILL.md`, `test-playable-web-games/SKILL.md`
  (runtime/browser proof), `gamedev-performance/SKILL.md` (tier/budget interpretation); DSH `skill` tool loaded
  `threejs-visual-validation` for visual-evidence standards. `.agents/skills/blender-asset-qa/scripts/review_shots.py`
  was read in full before running it headlessly on the nine final `.blend` sources (`blender-asset-qa` is registered).
- **Git / repository-management / worktree / merge-conflict / code-review skills:** no registered or installed project
  skill exists for these; only unregistered third-party plugin caches were found under the user's Codex plugin cache
  and were **not** loaded or executed (AGENTS/ADR 0021 forbid unregistered skills). Git CLI (`status`, `branch -avv`,
  `worktree list --porcelain`, `stash list`, `log --all --graph`, `reflog --all`, `fsck --unreachable`,
  `fetch --all --prune`, `bundle verify/create`, `worktree remove`, `branch -d`, non-force `push`) was used directly,
  following `AGENTS.md` and the new repository hygiene rules. Root cause diagnosis used the shared code/test helpers.
- **Subagents (read-only audits, Agent Teams):** `branch-audit` (commits/worktrees/bundles/hidden ref/dangling stash),
  `dirty-main-audit` (57 M + untracked classification, secrets/PII, defects), `assets-audit` (owner assets, references,
  Moonbell validity, `.gitignore` gaps). They made no edits; the lead re-verified and integrated.
- **Other tools executed:** `git`, PowerShell/robocopy/Get-FileHash, `npm run check`, `npm run build`,
  `npm run production:smoke`, Vitest, TypeScript, Blender 5.3 headless (9 final assets, 6-view material QA sheets),
  Electron 45.7.0 (`--selftest`, `--e2e=hotreload`, `--e2e=clickthrough`, isolated `PB_USER_DATA`), Playwright-core +
  installed Chrome (Studio Moonbell/forest), PNG inspection of final evidence, SHA-256 verification.

## 17. Final main commit hash

- **Production merge commit (validated tree `aa130bd…`):** `b10fd662b41d4424a89b276532ec589bb740ab92`
- **Report/docs addendum commit:** the commit that adds this file and its two companion docs; `main` HEAD after that
  commit is reported in the handoff. It changes documentation only.
- **Remote:** not synchronized (HTTP 500); `origin/main` does not exist.
