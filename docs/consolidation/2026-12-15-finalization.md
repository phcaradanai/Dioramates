# Dioramates — Finalization, Portable Validation & Lightweight GitHub Publication (2026-12-15)

**Status:** local `main` finalized and validated; lightweight snapshot published to `origin/main` (public) after explicit owner confirmation; fresh clone independently verified after hash-checked local asset restoration; full local history/assets/approvals/candidates preserved locally.

**Read with:** [consolidation report](2026-12-15-consolidation.md) · [integration register](INTEGRATION-STATUS.md) · [recovery guide](RECOVERY.md) · [storage policy](../publishing/STORAGE-POLICY.md) · [publishing guide](../publishing/PUBLISHING.md) · [history/security audit](../publishing/HISTORY-AUDIT-2026-12-15.md)

## 1. Outcome and important reconciliation

| Item | Actual result |
|---|---|
| Consolidated starting `main` | `a1f3722212dda3fbdae4d922f9ef3e661c84fcae` (tree `5a775a21e25e89d554a1d3b9b8f88118168202e3`), clean before finalization |
| Pre-publishing recovery checkpoint | `C:\Users\phcar\Dioramates-recovery\20261215-1325-pre-publishing` — **15.73 GB / 7,847 files**, verified (see §7) |
| Finalization commit A (tooling/policy/docs/tests/manifest) | `262fcc83ce91584d31fd65a4eae56cc7ded2a3c9` |
| Test-evidence/digest fix B1 | `69496599dfad0322889fa80e91be609ad16de6f5` |
| Final handoff docs commit B2 | This report + register/manifest refresh; final local `main` hash reported in handoff / `git rev-parse main`. Full verified code state is B1; B2 is docs/manifest-metadata only. |
| Remote repository | `https://github.com/phcaradanai/Dioramates.git` — **public**, owned by `phcaradanai` (authenticated account matches, admin/push permissions), empty before publication |
| Owner authorization | **Explicit owner confirmation received in this session:** answered *“Yes — publish lightweight snapshot publicly”* to the public-visibility question before any push. Publisher run used `--push --authorized --confirm-public`. No visibility change, LFS, paid storage or other remote was created. |
| First remote publication P1 | `9fdac1b8127a1269724cebf399f653213bb038f8` — root lightweight snapshot from source A; parent none; tree `272c4d8b9654ae464a20be0a709af97db0deaafe`; 1,639 files / 173,362,886 raw bytes; verified remote ref; superseded because fresh-clone check exposed missing test-referenced evidence (fixed in B1) |
| Second remote publication P2 | `ca100e7cab5bd13b5edd623029abcf83e08a8a30` — fast-forward from P1; parent `9fdac1b…`; tree `2a2dd56ca7a3d6934bb284eb815195a02fb9e62a`; source B1; canonical snapshot digest `ad2beb16fa545be119beb04fbcfb7721eed47443bf3462aef622b38e31da4d47`; **verified by fresh clone after default asset restore: 679/679 tests, smoke 16/16, build pass** |
| Final handoff publications P3/P4 | P3 was published from B2 after this report/register were committed; P4 is a docs-only correction from B3 (AGENTS.md status wording and the save SHA-256 suffix in this report; no app/code changes from P2). Final local main and origin/main hashes, verification results and checkpoint paths are recorded in the external `FINAL-STATE.txt` and the handoff answer. |
| Local production history | **Unchanged/not rewritten:** still full local history; local `main` advanced only by normal commits A, B1, B2. All 5 branches, two external art worktrees, 25 recovery refs, hidden Codex tree, approvals and candidates preserved. |
| Synchronization semantics | `origin/main` is intentionally **not** the same SHA as local `main`: the remote is a filtered lightweight snapshot from a separate tool-owned workspace. `PUBLISH-SOURCE.json` records the exact local `sourceCommit`/`sourceTree`; fresh-clone content was verified file-for-file against local `main` (see §6). Making the two SHAs equal would require rewriting local history and uploading all binaries — explicitly forbidden and impossible under GitHub limits without migration. |

## 2. What was verified before any change

- `main` clean at `a1f3722` (docs addendum on production merge `b10fd66`); 5 local branches (`main`, `art/grubbin-q4`, `art/creature-q4-final-audit`, `codex/q5-rarity`, `rejected/m06-art`), two external candidate worktrees intact; `git stash list` empty; 25 `refs/recovery/20261215/*` + hidden `refs/codex/turn-diffs/...` tree `3478327`; `approved/` and `assets/golden/` empty; live content unchanged (52 approved / 8 provisional Grubbin; Moonbell provisional).
- GitHub remote inspected anonymously and with the existing credential (token never printed): public, owner `phcaradanai` id `60093492`, authenticated login same, `admin/maintain/push/triage/pull=true`, `size=0`, no refs, default branch `main`.
- New recovery checkpoint created and verified before editing: worktree copy 7,806 files / 3,586.6 MB (SHA-256 manifest **0 missing / 0 mismatched**); all-refs bundle 4,566.9 MiB / 34 refs (`bundle verify` complete; SHA-256 `9150FD4AE5B7F0D022765790BB6E63F803BCFAA9FD92523CA7FC20EF81D4851E`); mirror clone restored main `a1f3722`, all 25 recovery refs + hidden ref, `fsck --connectivity-only` exit 0 with 0 problems. Older 11:55 checkpoint (34.57 GB) untouched.

## 3. Root cause of the failed full-history push

Full details and the complete >10 MiB blob table: [HISTORY-AUDIT-2026-12-15.md](../publishing/HISTORY-AUDIT-2026-12-15.md).

- Reachable from local `main`: **12,216 objects** = 122 commits + 2,864 trees + 9,230 blobs; blob logical bytes **4,063,270,972 B (3.78 GiB)**; current tree 7,765 files / 3.50 GiB.
- **Main-only history bundle: 3,387.44 MiB (3.31 GiB)** — measured by `git bundle create … main` (30.9 s) — above GitHub's **2 GiB push limit**.
- **One blob exceeds GitHub's 100 MiB hard limit:** `reports/p03/final/native/integrated/E/e-native.mp4`, **132.48 MiB**, hash `ba181b420f…`, introduced by `1d827c3` (recovered evidence commit). 31 reachable blobs exceed 10 MiB (1.48 GiB): 10 raw owner tree GLBs, 9 runtime/fidelity tree-lab GLBs, 12 generated MP4s.
- Earlier non-force push (12:43:51–12:50:14 +07) ended `HTTP 500` / unexpected disconnect after uploading the ~3.3 GiB pack; remote stayed empty. Authentication was valid; this is a size/limit rejection, not a permission error.
- **Incremental ancestor pushes were rejected as a solution:** they cannot bypass the 100 MiB per-blob hard limit for the commit that contains the 132.48 MiB video, and would upload multi-GiB proprietary history and historical test-profile blobs to a public repo. No full-history push was retried; no force or rewrite was attempted.
- **Chosen safe path:** fresh lightweight snapshot history (root at first publication), exported from committed local `main`, with excluded assets declared in `publishing/asset-manifest.json` and restored locally. No Git LFS, no paid storage, no history rewrite.

## 4. Lightweight publication policy and tooling delivered

- `publishing/policy.json` (`dioramates-lightweight-v1`): 10 MiB per-file review threshold, 200 MiB remote target, explicit include roots, selected lightweight evidence rules, runtime-asset ≤10 MiB rule, seven resource categories, forbidden credential/profile/archive patterns, local-only config list, recovery archive list.
- `publishing/asset-manifest.json` (tracked, included in remote; deterministic): records **6,137 excluded tracked files / 3,594,370,394 B (3.35 GiB)** by path, id, bytes, SHA-256, category, kind, runtime/test/Studio requirement flags, restoration command, and dependencies (`requiredBy` included consumers; `derivedFrom` raw source for tree-lab derivatives). Categories: generated-evidence 4,165 files / 1.62 GiB; source-asset 1,295 / 1.18 GiB; recovery-archive 555 / 206.64 MiB; pending-review 68 / 23.54 MiB; reference-asset 45 / 52.14 MiB; runtime-asset-local 9 / 274.95 MiB.
- **Test-required evidence promotion (B1):** included `skills.test.ts` / `techniques.test.ts` require 233 excluded QA-evidence files (72.3 MB) referenced by used/validated registries. Those entries are promoted per-entry to `restoreByDefault` / `requiredForTests`, still local-only and never published. Default restore is now **1,582 files ≈ 1.57 GiB**; remaining 4,555 optional files restore only with `--all`. This was discovered by the first fresh-clone check (P1: 676/678 tests) and verified fixed in P2 (**679/679**).
- CLI (`tools/repo/`, npm scripts): `repo:publish` (dry-run default; `--push --authorized --confirm-public`; `--json`; `--report`; `--workspace`/`--snapshot`); `assets:manifest [--check]`; `assets:verify [--all|--category] [--json]`; `assets:restore --from … [--dry-run] [--all|--category] [--replace-invalid] [--json]`; `assets:export --to …`. All code in `tools/repo/{policy,manifest,assets,publish}.ts`; 10 tests in `tests/repoPublishing.test.ts` cover classification, manifest coverage/hashes/dependencies, secret scanning, forbidden names, synthetic restore/export/error handling.
- Publisher invariants (implemented and exercised): clean tree + branch `main`; manifest rebuilt from HEAD and compared; unclassified/oversized/stale/forbidden/LFS/secret blockers stop publication; separate bare workspace `C:\Users\phcar\Dioramates-publish` + materialized snapshot `C:\Users\phcar\Dioramates-publish-snapshot`; only `refs/heads/main`; root commit only when remote empty; existing remote main must be a tool-owned publication (has `PUBLISH-SOURCE.json` with matching schema/policy); new commit parent = remote main; **no force path**; only an exact fast-forward push; verifies remote head after push; workspace/snapshot outside repo; commit identity via noreply address so personal email is not published.
- Dry-run on A (`publish-dry-run-A.json`): 1,638 included project files / 165.33 MiB raw (~164.9 MiB blob data), 1,639 snapshot files; max file 9.93 MiB (no file >10 MiB); excluded 6,137 / 3.35 GiB; secret scan **PASS** (1,455 text files / 17.9 MB scanned, 184 binary skipped, **0 blockers**, 148 warnings: 141 local-user-path + 7 email false positives); forbidden 0; LFS 0; unclassified 0; remote public/empty; 30.7 s. Push A (P1) 49.5 s; dry-run B1 15.1 s; push B1→P2 21.9 s.
- Docs: [STORAGE-POLICY.md](../publishing/STORAGE-POLICY.md) covers per-media rules (GLB/BLEND/textures/references/screenshots/videos/runtime/QA), local workflow, fresh-clone bootstrap, storage tiers/costs (local $0 vs LFS ≈US$5–10/month data packs if 3–5 GiB + bandwidth, GitHub Releases, S3/B2/R2 estimates, private-repo option), migration risks and change management. [PUBLISHING.md](../publishing/PUBLISHING.md) covers dry-run/push/subsequent/failure handling and traceability. AGENTS.md commands and repository hygiene updated.

## 5. Remote publication history (actual)

| Publication | Commit | Parent | Tree | Source local commit | Files / bytes | Remote verification |
|---|---|---|---|---|---|---:|---|
| P1 | `9fdac1b8127a1269724cebf399f653213bb038f8` | none (root) | `272c4d8b9654ae464a20be0a709af97db0deaafe` | A `262fcc8…` | 1,639 / 173,362,886 | push exit 0, `ls-remote` = commit; clone 1 commit; content matched local; **676/678 tests before promotion fix** |
| P2 | `ca100e7cab5bd13b5edd623029abcf83e08a8a30` | P1 `9fdac1b…` | `2a2dd56ca7a3d6934bb284eb815195a02fb9e62a` | B1 `6949659…` | 1,638 project + metadata; 173,362,740 raw bytes | non-force fast-forward `9fdac1b..ca100e7`; push exit 0; `ls-remote` = commit; **fresh clone fully verified (679/679, smoke 16/16, build pass)** |
| P3 | final handoff commit | P2 | generated at publish | B2 (this report + register + refreshed manifest) | same published file set; docs-only delta | published after B2; docs-only delta from verified P2; final hash in handoff / remote `PUBLISH-SOURCE.json` |

- Remote refs after P2: only `refs/heads/main` (plus `HEAD` symbolic) = `ca100e7…`; **no tags, other branches, recovery refs or LFS objects**. `git fetch origin main` in local repo created only `origin/main` remote-tracking ref; local branches untouched.
- Commit identity on published snapshots: `phcaradanai <60093492+phcaradanai@users.noreply.github.com>` (set via `DIORAMATES_PUBLISH_NAME`/`DIORAMATES_PUBLISH_EMAIL`); local git config was not changed and local commits keep their original identity.
- P2/P3 `PUBLISH-SOURCE.json`: `sourceRepository`, `sourceBranch`, `sourceCommit`, `sourceTree`, `publishedAt`, `previousPublicationCommit`, included/excluded counts, `assetManifestSha256` (`b513a400…`), `snapshotDigest` canonical (see below), history note.

## 6. Fresh remote clone validation (P2)

Clone: `C:\Users\phcar\Dioramates-recovery\20261215-1325-pre-publishing\remote-clone\Dioramates-final` from `https://github.com/phcaradanai/Dioramates.git` (57.8 s), HEAD `ca100e7…`; 2 commits; `origin/main` only.

| Step | Actual result |
|---|---|
| `npm ci --no-audit --no-fund` | **exit 0**, 350 packages, 3.8 s (cache warm; warnings only deprecated boolean + electron-winstaller install-script allow-list notice) |
| Clean-clone content audit (`audit/remote-clone-verify.mjs` → `remote-clone-verify.json`) | **ok=true**: 1,639 tracked files = 1,638 included project files + `PUBLISH-SOURCE.json`; missing 0, unexpected 0, excluded leaked **0**; all 1,638 project files' canonical Git blob SHA-1 equal local `main` (272 text files differ only by autocrlf CRLF/LF working-tree checkout; blob content identical); `PUBLISH-SOURCE.sourceCommit` = local main `6949659…`; `assetManifestSha256` matches local manifest; canonical `snapshotDigest` recomputed from clone `ls-tree` = recorded `ad2beb16…`; forbidden paths 0; included secret scan PASS 0 blockers / 148 warnings; only 1,565 blobs / 179,947,195 B reachable across 2 commits, max blob 10,414,728 B (9.93 MiB), **0 blobs >10 MiB, 0 >100 MiB** — no historical large blobs/profiles in remote history. |
| `npm run assets:verify` **before** restore | **exit 1** as expected: selected valid 0/1,582 (missing 1,582, invalid 0); optional 0/4,555 present; expected restored 1.57 GiB; clear failure/next-step output; no placeholders. |
| `npm run assets:restore -- --from <pre-publishing checkpoint>` | **exit 0**, 4.5 s: selected 1,582; restored 1,582; copied **1.57 GiB** from checkpoint's `worktree/`; every source/target SHA-256 verified; optional untouched; no valid files overwritten. |
| `npm run assets:verify` **after** restore | **exit 0**: selected valid 1,582/1,582 (missing 0, invalid 0); optional 4,555 absent reported but not required. `assets:verify --all` is available to demand/restores optional evidence/candidates/recovery too. |
| `npm run check` | **exit 0**, 13.9 s: typecheck; validate (0 errors / pre-existing warnings); format ok; schemas up to date; Bible 56 blocks / 17 chapters; skills verified; **58 test files / 679 tests passed, 0 failed**. |
| `npm run production:smoke` | **exit 0**, 7.1 s: health + assets + physics **16/16 gates**. |
| `npm run build` | **exit 0**, 589 ms; Vite production build; pre-existing chunk-size advisory only. |
| Optional assets | Not restored by default; `--all` restores remaining 4,555 (evidence/candidates/recovery, to reach the full 6,137-file local parity). Public clone intentionally excludes them. |

**P1 → P2 finding/resolution:** first clone (P1, source A) passed content/security checks but `npm run check` had **676/678** (skills.test.ts + techniques.test.ts failed on missing evidence files such as `reports/c01/representations.png` and `reports/m03/studio-acceptance.json`). B1 promoted exactly the 233 test-referenced evidence files to default restore; P2 clone passes **679/679**. P3 differs from P2 only by finalization/register Markdown and refreshed manifest dependencies; it is published with the same tool and verified for remote head/source commit.

## 7. Recovery checkpoint (new) and archive status

- **New checkpoint:** `C:\Users\phcar\Dioramates-recovery\20261215-1325-pre-publishing`, created 13:26–13:29 +07 before any finalization edits. 15.73 GB / 7,847 files: `worktree/` 7,806 files / 3,586.6 MB with SHA-256 manifest (0 missing / 0 mismatched); `git/all-refs-and-main.bundle` 4,566.9 MiB / 34 refs (SHA-256 `9150FD4A…`); `git/restore-check/` mirror clone verified (main `a1f3722`, all 25 recovery refs + hidden ref, fsck exit 0, 0 problems); `audit/` contains history blob table, secret audit, main-only bundle 3,387.44 MiB (SHA-256 `78B65B1C…`), scripts, dry-run/push reports, clone verification, build/runtime logs.
- **Older checkpoint untouched:** `20261215-1155-pre-consolidation` (34.57 GB / 28,575 files); total recovery root 50.30 GB. Disk free after operations >530 GB.
- **Artifact directories generated locally and ignored:** `dist/` 459.1 MB; `release/` 1,638.3 MB (new portable + old mvp1 exe + win-unpacked etc); `node_modules/`; `reports/tmp/` toolchain scratch; `%TEMP%\pb-playtest-*` isolated runtime profiles. Not committed/pushed.
- Detailed contents/restore commands: [RECOVERY.md](RECOVERY.md).

## 8. Local build and portable validation (actual)

Commands run on the finalized code (B1 tree; B2 only docs/manifest). Logs in recovery `audit/`.

| Check | Result |
|---|---|
| `npm run check` on local main B1 | **exit 0**, 12.0 s: **58 files / 679 tests passed**; typecheck, validate, format, schemas, Bible, skills all pass. |
| `npm run production:smoke` on local main | **exit 0**, 23.5 s: health PASS, assets PASS (geometry reduced 419,844→238,512 bytes; texture 1,760→88 bytes pixel-exact), physics **16/16**. |
| `npm run build` on local main | **exit 0**, 3.2 s wall / Vite built in 1.47 s; chunk-size advisory pre-existing. |
| `npm run dist` (`vite build && electron-builder --win portable`) | **exit 0**, **441.4 s**. Produced `release/win-unpacked/Pocket Biomes.exe` (250,777,088 B; SHA-256 `4F02FA62…`) and `release/PocketBiomes-0.1.0-mvp2-x64.exe` (467,664,199 B; SHA-256 `EAA6F504…`). Non-fatal builder notices: author missing in package.json, asar disabled (config unchanged), default Electron icon, no code-signing certificate. |
| Isolated profile setup | `ELECTRON_RUN_AS_NODE=1` inherited from the DSH environment made the first packaged launches exit 9; removed for validation runs only. Used `PB_USER_DATA` under recovery `runtime-profiles/` (fresh per run). Real player profile `C:\Users\phcar\AppData\Roaming\pocket-biomes\` was **never passed or written**. |
| Win-unpacked packaged selftest (`--selftest=2 --tiers=medium --phases=active --weather=clear`) | **exit 0**, 11.2 s; medium active clear **57.9 fps**, frameMs 4.41, p95 7.05 ms, GPU 10.681 ms, 3,335,654 tris, 180 calls, heap 81.15 MB; output `audit/unpacked-selftest.json`, screenshot inspected. |
| **Portable exe** selftest (same args through `PocketBiomes-0.1.0-mvp2-x64.exe`) | **exit 0**, 85.1 s incl. NSIS extraction; medium active clear **59.3 fps**, frameMs 4.06, p95 6.25 ms, GPU 10.625 ms, 3,335,826 tris, 180 calls, heap 83.35 MB; output `audit/portable-selftest.json`, screenshot `audit/portable-selftest-shots/desktop-medium-clear.png` visually inspected: fresh isolated profile shows onboarding “A tiny world in your corner”, diorama and “candidate preview · not yet approved” badge. |
| Real player saves | `%APPDATA%\pocket-biomes\save.json` (6,592 B, SHA-256 `2D00D9D7…4A6F`) and `settings.json` (78 B, SHA-256 `98148D87…369`) hash **and** mtime unchanged before/after all validation (`audit/real-player-saves-{BEFORE,AFTER}.json`). |
| Packaged `e2e:playtest` (`tools/e2e-playtest.mjs` against win-unpacked, isolated `%TEMP%\pb-playtest-*`) | **14/17 steps pass** in complete isolated copy; renderer crash check none, renderer exceptions none; console errors 0. **Not fully green — pre-existing harness/tier issues, not publishing changes; honestly reported below.** |

### `e2e:playtest` failures investigated

Run in `recovery\…\portable-validation\app` (only the relevant app copy: `package.json`, `content/`, `src/`, `schemas/`, `tools/e2e-playtest.mjs`, `release/win-unpacked`, junction to `node_modules`; production tracked evidence untouched). First attempt omitted `src/` and failed step 13 on a missing import — discarded as an incomplete copy; run 2 included it. Logs: `audit/e2e-playtest-final-run2.txt`, screenshots in `portable-validation/app/reports/mvp/collection-playtest/`.

- **Step 09 `locator.selectOption: Timeout 30000` + step 11 cascade (`moved tile not saved`):** the second Meadow Egg hatched **Nimbus NIM-007** (`14-egg2-reveal.png`), while step 09 assumes both roster creatures can independently wear two copies of the duplicate skin won in step 08 (**Buttermilk Bun**, `bodies: ["curlet"]`). The Collection UI only renders a style `<select>` for species compatible with the skin (`src/desktop/player/index.ts` → `compatibleWith`), so no select exists on the Nimbus row. The previous tracked summary from Dec 13 passed with two Curlet-compatible creatures; the Meadow Egg species roll is random across six families, so this is a **pre-existing stochastic test-assumption flaw** exposed on current content, not a new UI regression or portable-packaging fault. Step 11 asserts the tile move that step 09 never performed. **Not changed here** (unrelated test/gameplay edit; requires separate owner-approved harness fix: choose/exercise compatible skins or ensure compatible hatches, without weakening the equip/exchange/move coverage).
- **Step 15 `invalid sample: {..., tier:"eco", phase:"idle", fps:15, frameMs:18.093, ...}`:** the max-fixture native Eco sample failed the playtest validity threshold when the eco/idle phase was sampled; this matches the documented pre-existing eco-tier issue in the consolidation report §11.5 (eco active ~22 fps / idle page ~15 fps on both Moonbell and untouched forest baseline). Steps 13 (max fixture 36 tiles/12 active, duplicate props placed) and 14 (native click across Forest/Park seam) passed in the complete copy. **Not introduced by publication/packaging; no gameplay/perf constants changed.**

**Bottom line for portable validation:** `npm run dist` succeeds; the actual portable executable launches and renders the real game with an isolated profile at ~59 fps medium active, with crash/exception-free packaged shell; real saves untouched. The separate long-form playtest has two non-green steps rooted in pre-existing stochastic-test and eco-tier behavior and is recorded as a remaining blocker, not claimed as fully passing.

## 9. Remaining blockers and limits

1. **Local `main` SHA ≠ `origin/main` SHA by design** (lightweight publication from a separate workspace). Traceability and content equivalence are verified through `PUBLISH-SOURCE.json` + manifest + canonical digest; full history remains local-only. Full-history publishing to GitHub is blocked by the ~3.31 GiB pack >2 GiB push limit and the 132.48 MiB blob >100 MiB hard limit; solving it would require an owner-approved history rewrite/LFS/external-store migration (costs/risks in STORAGE-POLICY.md), which was **not** performed.
2. **E2E playtest 14/17** as analysed above (pre-existing stochastic species/skin assumption; pre-existing eco-tier fps). Portable selftest, check, smoke, build pass. Recommend a separate small harness fix and an eco-tier performance owner.
3. **Public visibility:** the source/docs/small runtime snapshot is now publicly available on GitHub as explicitly authorized. No large production assets, references, candidates, recovery archives, historical test-profile blobs, full local history or secrets were published. Reverting public exposure would require owner action; no visibility change was made here.
4. **No LFS / paid storage / cloud migration performed or purchased.** Cost figures are planning estimates; any LFS/external-storage migration requires owner approval and a new verified checkpoint. Recovery checkpoints (50.30 GB) are local/private; copy them off-machine for disaster resilience.
5. **`release/`** is ignored local output containing the new portable build (446 MB), old mvp1 exe and win-unpacked; not published/tracked. Old mvp1 exe was not deleted.
6. **Minor:** 36 pre-existing validator warnings; 148 secret/PII warnings in published text (141 local user path mentions in registered skills/docs/reports, 7 email false positives) — reviewed, no credentials; `PUBLISH-SOURCE` commit identity uses GitHub noreply to avoid personal email. `assets:verify --all` still lists optional 4,555 files absent on a default-restored clone by design; full historical evidence/candidates require `--all`.
7. **Unchanged art status:** Moonbell Springs remains provisional; Grubbin Q4 R02/R03 + optical candidates + Q5-r01 remain pending human decision; rejected M06 remains rejected; no approvals fabricated, no approved designs changed. Recovery refs/candidates intact.
8. **P1** remains in remote history as the previous lightweight root snapshot (source A, 676/678 clone tests pre-fix); **P2/P3** are the corrected fast-forward publications. Old remote snapshots are not rewritten/deleted (non-force policy); they contain only lightweight public files, no excluded assets.

## 10. Evidence index (external, private)

`C:\Users\phcar\Dioramates-recovery\20261215-1325-pre-publishing\`:

- `git/all-refs-and-main.bundle`, `git/restore-check/`, `worktree/`, `worktree-SHA256-manifest.tsv`, `backup-manifest-verify.txt`, `git/*.txt`.
- `audit/history-blob-audit.json`, `all-reachable-blobs.tsv`, `current-tree-files.tsv`, `secret-audit.json`, `secret-audit-summary.txt`, `main-a1f3722-history.bundle`.
- `audit/publish-dry-run-A.json`, `publish-push-A.json`, `publish-dry-run-B1.json`, `publish-push-B1.json`, `publish-push-B2-final.json` (final handoff publication), `remote-clone-verify.json`, `remote-final-verify.out.txt`.
- `audit/unpacked-selftest.json`, `portable-selftest.json`, `portable-selftest-shots/`, `unpacked-selftest-shots/`, `real-player-saves-{BEFORE,AFTER}.json`.
- `audit/check-*.txt`, `production-smoke-final.txt`, `build-final.txt`, `dist-final.txt`, `dist-final-status.txt`, `remote-final-*.txt`, `e2e-playtest-final*-status.txt`, `e2e-playtest-final-run2.txt`, `test-required-evidence.txt`.
- `runtime-profiles/{unpacked-medium,portable-medium}/` (isolated); `portable-validation/app/` (isolated app copy incl. playtest screenshots).
- `remote-clone/Dioramates` (P1 clone) and `remote-clone/Dioramates-final` (P2 final validated clone; P3 docs delta verified separately).
- Workspace outside repo: `C:\Users\phcar\Dioramates-publish` (bare lightweight history) and `C:\Users\phcar\Dioramates-publish-snapshot` (materialized final published files + `PUBLISH-SOURCE.json`/`PUBLISH-RESULT.json`).
