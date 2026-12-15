# Integration status register

Every task/source of work has an owner, a branch/worktree and an explicit integration status. Update this table when
work starts and when it lands, is preserved, is rejected or is blocked. Use the template at the bottom for new work.

Status vocabulary: `in-progress` · `candidate — pending human approval` · `integrated` · `preserved-only` ·
`rejected` · `blocked`. Approval is human-only (`approved/approvals.jsonl`); `integrated` never means "approved art".

## Register — 2026-12-15 consolidation

| Work / task | Owner / source | Branch / worktree | Commit(s) | Status | Recovery reference / evidence |
|---|---|---|---|---|---|
| Moonbell Springs Habitat 01 + environment changes recovered from the interrupted OMP session | previous OMP session (SIGHUP 11:42:47); consolidated by lead | `main` (primary worktree); was dirty main at `1471953` | `ffbb78d`, merge `b10fd66` | **integrated — art provisional, owner review pending** | `refs/recovery/20261215/main-before`; backup `worktree/`; evidence `reports/moonbell-springs/`, `reports/consolidation/` |
| Owner-supplied tree sources (10 GLBs) + 17 owner reference images | project owner | `main` | `8d1c5d0` | **integrated** | `tools/trees/sources.json` SHA-256; backup `worktree/assets/...` |
| Moonbell QA renders from final `.blend` sources | lead | `main` | `ffbb78d` | **integrated** | `reports/moonbell-springs/blender-qa/` (63 PNG + build report) |
| P03 / P03.1 raw evidence, MVP media/screenshots, candidates, validation summaries | earlier agents; recovered by lead | `main` | `1d827c3` | **integrated** | original backup copy; stale pre-final captures in backup only |
| Generated-profile cleanup: `.gitignore`, removal of 96 tracked P03.1 Chromium cache files | earlier agents; cleaned by lead | `main` | `73bcf7a` | **integrated** (history retained; backup copied) | `.gitignore`; `docs/consolidation/RECOVERY.md`; `worktree/reports/p03_1/` in backup |
| OMP quality-first / balanced profiles, custom agents, live MVP-Efficiency config, quality protocol and P03.2 backlog | earlier agents / owner; consolidated by lead | `main` | `8f2ffa4` | **integrated** | `.omp/`, `OMP-QUALITY-PROTOCOL.md`, `backlogs/` |
| ADR 0033 (egg rolls approved natives) + status/hygiene instructions | earlier agents; corrected by lead | `main` | `c2e0978` | **integrated** | `bible/decisions/0033-...md`, `AGENTS.md` |
| `hybridPhysics` walk failure (pre-existing on `1471953`) | hybrid-grove/physics track; resolved by lead | `main` | `f9bf0b9` | **integrated — resolved** | `reports/p03_1/KNOWN-PREEXISTING-FAILURES.md`; clean-main run 669/669 pass |
| Production health validation for multi-autoload / explicit-model agents | toolchain; fixed by lead | `main` | `8eca1c5` | **integrated** | `npm run production:smoke` → 16/16 physics gates, health PASS |
| `master` @ `9717031` | historical | branch deleted; tip in main ancestry | — | **already integrated** (26 commits behind main) | `refs/recovery/20261215/master`, bundle |
| `rejected/m06-art` @ `7665a58` | rejected M06 art experiment | branch kept; no worktree | ancestor of main; rollback `02b827e` | **rejected / preserved-only — never reapply** | branch `rejected/m06-art`, `refs/recovery/20261215/branch-rejected-m06-art`, bundle |
| `art/grubbin-q4` @ `b5aea57` | Grubbin art track | branch + worktree `C:\Users\phcar\.codex\worktrees\grubbin-q4\Dioramates` | 1 commit ahead of `1471953` | **candidate — pending final human approval** (52/60 live, R01 rejected, R02 review-only) | branch, worktree, `refs/recovery/20261215/branch-art-grubbin-q4`, `worktrees/grubbin-q4/`, bundle |
| `art/creature-q4-final-audit` @ `018dedf` | creature art QA | branch only | 2 commits ahead of `1471953` (includes Grubbin) | **preserved-only — review/experimental** (49 approved unchanged, 11 pending) | branch, `refs/recovery/20261215/branch-art-creature-q4-final-audit`, bundle |
| `codex/q5-rarity` @ `0cf1998` | Q5 rarity study | branch + worktree `C:\Users\phcar\.codex\worktrees\q4-final\Dioramates` | 3 commits ahead of `1471953`; strict superset of Grubbin + Q4 audit | **preserved-only — review/experimental** (44 approved / 16 human review; 9 Q5-r01 candidates, no live registration) | branch, worktree, `refs/recovery/20261215/branch-codex-q5-rarity`, `worktrees/q4-final/`, bundle |
| `Dioramates-clean` detached @ `24a6728` | earlier P03.1 worktree | worktree removed; branch detached | 89 commits behind main; only edit identical to `main:tests/litter.test.ts` | **already integrated — worktree removed** | `refs/recovery/20261215/worktree-dioramates-clean-detached`, `worktrees/Dioramates-clean/` |
| `Puddlim-Q4.bundle` at root (head `f6e4890`) | earlier art backup | removed from working tree | head is ancestor of main | **already integrated / duplicate** | backup `worktree/Puddlim-Q4.bundle`; branch commit in main |
| Hidden Codex turn-diff tree `3478327` (2026-12-15 10:02:40) | Codex app auto-checkpoint | hidden ref left untouched | tree, not a commit | **preserved-only — recovery snapshot** | `refs/recovery/20261215/codex-turn-checkpoint-tree`, `git/checkpoint-1002.tar`, bundles |
| 17 unreachable stash/WIP commits | earlier agents | refs `refs/recovery/20261215/dangling/*` | see `RECOVERY.md` / `git/recovery-ref-map.tsv` | **preserved-only** (7 empty, 6 WIP snapshots of current work, 1 pre-amend, 2 older drafts) | refs, `fsck-unreachable.txt`, bundles |
| Pre-amend local commits `f877a8c`, `24fb1c6` | consolidation lead | unreachable message-only duplicates | trees equal `73bcf7a` / `8f2ffa4` | **superseded, no work** | reflog / objects |

## Register — 2026-12-15 finalization, portable build & lightweight publishing

| Work / task | Owner / source | Branch / worktree | Commit(s) | Status | Recovery reference / evidence |
|---|---|---|---|---|---|
| Pre-publishing recovery checkpoint of consolidated `main` + docs addendum | lead | external archive; `main` unchanged @ `a1f3722` | checkpoint captured before finalization edits | **verified — preserved** | `C:\Users\phcar\Dioramates-recovery\20261215-1325-pre-publishing`: 15.73 GB / 7,847 files; worktree 7,806 files / 3,586.6 MB SHA-256 **0 missing / 0 mismatched**; all-refs bundle 4,566.9 MiB / 34 refs verified; mirror clone main `a1f3722` + 25 recovery refs + hidden ref, `fsck --connectivity-only` exit 0; `docs/consolidation/RECOVERY.md` |
| Full-history push diagnosis + GitHub remote / history / secret audit | lead | read-only; `origin` public empty | audit scripts/outputs in checkpoint `audit/` | **complete — diagnosed, documented** | Main-only pack 3,387.44 MiB (3.31 GiB) > 2 GiB push limit; 1 blob 132.48 MiB (`reports/p03/final/native/integrated/E/e-native.mp4`) > 100 MiB hard limit; 31 blobs >10 MiB; secrets scan of 2,920 text blobs / 54 MiB: 0 credential blockers; 27 historical test-profile blobs reachable only in local history; remote owner `phcaradanai` id 60093492 authenticated, admin/push, public, empty. `docs/publishing/HISTORY-AUDIT-2026-12-15.md` |
| Lightweight publishing policy, asset manifest/verify/restore/export tooling, tests, docs | lead | `main` primary worktree | `262fcc8` (A); evidence-promotion + canonical digest fix `6949659` (B1) | **integrated — tested** | `publishing/policy.json`, `publishing/asset-manifest.json` (6,137 excluded files / 3.35 GiB, SHA-256 per file, dependencies/restoration), `tools/repo/{policy,manifest,assets,publish}.ts`, `tests/repoPublishing.test.ts` (10 tests), `docs/publishing/{STORAGE-POLICY,PUBLISHING,HISTORY-AUDIT-2026-12-15}.md`; `npm run check` 58 files / **679 tests** pass; `assets:manifest --check` embedded in publisher; dry-run A/B1 exit 0, 0 blockers, 0 secret blockers (148 PII warnings: 141 local paths + 7 email false positives) |
| Portable packaging (`npm run dist`) + isolated runtime validation | lead | local generated `release/` / `dist/` ignored; real player profile never passed | B1 tree (app code unchanged since A) | **built & portable selftest PASS; long-form playtest partially green (pre-existing issues — see report)** | `npm run dist` exit 0 in 441.4 s → `release/PocketBiomes-0.1.0-mvp2-x64.exe` 467,664,199 B SHA-256 `EAA6F504…`; `release/win-unpacked/Pocket Biomes.exe` 250,777,088 B SHA-256 `4F02FA62…`; portable selftest medium active clear **59.3 fps**, exit 0 (85.1 s incl. extraction); win-unpacked selftest **57.9 fps**, exit 0; screenshot inspected; real `%APPDATA%\pocket-biomes\{save,settings}.json` SHA-256 & mtime unchanged. Logs `audit/dist-final*.txt`, `unpacked-selftest.json`, `portable-selftest.json`, `real-player-saves-{BEFORE,AFTER}.json`, `e2e-playtest-final-run2.txt`. `e2e:playtest` 14/17: step09 stochastic species/skin assumption (Nimbus NIM-007 vs Curlet-only duplicate Buttermilk Bun; pre-existing test flaw), step11 cascade, step15 pre-existing eco idle 15 fps sample; no renderer crashes/exceptions. Not fixed here (unrelated harness/eco issues). |
| Test-referenced QA evidence promotion + canonical snapshot digest | lead | `main` | `6949659` (B1) | **integrated — verified on fresh clone** | 233 excluded evidence files (72.3 MB) referenced by used/validated skill/technique registries promoted per entry to `restoreByDefault`/`requiredForTests` (still local-only, never published); default restore 1,582 files ≈1.57 GiB; optional 4,555. P1 clone failed 676/678 on missing evidence; P2 clone passes **679/679**. Snapshot digest canonical Git blob SHA-1+path lines, recomputed = recorded `ad2beb16…`. |
| Lightweight remote publication (public repo, explicit owner confirmation) | lead with owner authorization (answered “Yes — publish lightweight snapshot publicly”) | workspace `C:\Users\phcar\Dioramates-publish`; materialized snapshot `C:\Users\phcar\Dioramates-publish-snapshot`; remote `origin/main` | P1 `9fdac1b8…` (source A, root); P2 `ca100e7c…` (source B1, fast-forward); P3 from final docs B2 | **published — P2 clone fully verified; P3 docs-only delta** | Remote refs only `refs/heads/main`; non-force pushes; `--authorized --confirm-public`; GitHub noreply commit identity; P2 fresh clone: `ok=true`, 1,639 tracked files (1,638 project + `PUBLISH-SOURCE.json`), missing 0, unexpected 0, excluded leaked 0, all canonical blobs equal local main, manifest hash equal, remote reachable 1,565 blobs / 179,947,195 B across 2 commits, max blob 9.93 MiB, **0 >10 MiB / 0 >100 MiB**, secret scan PASS; `npm ci` exit 0; `assets:verify` fails 0/1,582 before restore → `assets:restore` default restores 1,582 files / 1.57 GiB (4.5 s) → verify PASS → `npm run check` **679/679** → `production:smoke` 16/16 → `build` pass. Reports `audit/publish-*.json`, `remote-clone-verify.json`, `remote-final-*.txt`. Local `main` full history unchanged; local `main` SHA ≠ remote snapshot SHA by design. |

### Finalization blockers / notes

- **E2E playtest not fully green** (14/17): root causes are pre-existing stochastic species-vs-skin test assumption and the previously documented eco-tier low-fps issue; portable executable selftest, check, smoke and build pass. No unrelated gameplay/test edits were made during finalization; fix belongs to a separate owner-approved harness/performance task.
- **Remote history is intentionally lightweight and non-identical to local `main` SHA**; traceability via `PUBLISH-SOURCE.json` (`sourceCommit`, `sourceTree`, `snapshotDigest`, manifest hash). Full-history publication remains blocked by GitHub size limits; LFS/paid/external migration is proposal-only and not approved/performed.
- **Public source publication was explicitly confirmed by the owner** before push; no visibility change, credentials/secrets, large assets, candidates, references, recovery archives or historical test profiles were published.
- **All art/candidate statuses remain as recorded above** (Moonbell provisional; Grubbin/Q4/Q5 pending human review; rejected M06 preserved; 52 approved / 8 provisional).

## Unmerged work — where and why

- **Grubbin Q4 R02 / R03, the three CUR-006 / CUR-010 / PIP-006 optical candidates, and the nine Q5-r01 candidates**
  are **not** in `main` live registration because no human approval exists. `approved/` and `assets/golden/` remain
  unchanged; `content/creatures/families.json` stays at 52 approved / 8 provisional, and `public/assets` has no Q5
  files. Preserve them on the branches/worktrees above; promote only the exact approved hashes through the Studio /
  approval workflow after owner sign-off.
- **Rejected M06 art** stays only on `rejected/m06-art`; never reapply it.
- **Older WIP drafts and the hidden checkpoint** are historical/auto-saved snapshots, not production. They stay pinned
  under `refs/recovery/...` and in the external recovery backup; they are not merged.

## Template for new work

```markdown
| <task id / title> | <owner> | `<branch>` @ `<worktree path>` | `<commits>` | `<status>` | `<refs/recovery/...>`, `<evidence paths>` |
```

Before starting: run `git status --short --branch` and `git worktree list --porcelain`, create a task branch/worktree
from latest `main`, and inspect shared-file ownership / active sessions. Before handoff: commit or archive valuable
work, add/refresh this row, record the recovery reference if not merged, and run the relevant validation. Before
cleanup: confirm the row is `integrated`/`rejected`/`preserved-only`, the backup is verified, and no agent is using the
worktree.
