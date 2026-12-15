# Recovery checkpoint — 2026-12-15 consolidation

This file records the recovery assets created **before** any repository mutation, how to verify them and how to
restore from them. The backup lives outside the working tree and outside Git history; it is local/private and must
not be committed or pushed.

## Location and summary

- **Recovery root:** `C:\Users\phcar\Dioramates-recovery\20261215-1155-pre-consolidation`
- **Snapshot time:** 2026-12-15 11:55 +07 (Asia/Bangkok); the OMP session had exited by SIGHUP at 11:42:47 with
  `pendingToolCalls: 0`; the last source write was 11:42:14.
- **Size:** 34.57 GB across 28,571 files (after verification logs and bundles were added).
- **Verified backup manifest:** 21,490 files, **0 missing, 0 mismatched** SHA-256 on 2026-12-15
  (`backup-manifest-verify.txt`, 85.8 s).

| Asset | Size | State / verification |
|---|---:|---|
| `worktree/` | 11,893.1 MB, 21,490 files | Copy of the dirty `main` working tree (tracked + untracked + ignored) at 11:55, excluding root `node_modules/`, `dist/`, `release/`, `.git/` and generated scratch caches. Manifest: `worktree-SHA256-manifest.tsv`; all 21,490 entries re-hashed and matched. |
| `git/pre-consolidation-all.bundle` | 4,548.9 MB | `git bundle verify`: **okay**, complete history, 11 refs (6 branches, `HEAD`, 3 worktree HEADs, hidden Codex checkpoint tree). SHA-256 `9D79306AAB81964764D1C484D1057FCA99AB26AE16C6E3FF9FD7EF0EB4C161E0`. |
| `git/with-recovery-refs.bundle` | 4,549.1 MB | Same plus 25 `refs/recovery/20261215/*` refs (36 refs total); verified **okay**. SHA-256 `75C3A270ECCF751F588B59D59019C1140648BF3DDA363D08A1F144B20CA0D45C`. |
| `git/restore-check/` | bare clone | Restore test: cloned from the pre-consolidation bundle (`clone_exit=0`); `main` = `14719530585ce01bc65d66908cd431e953738b36`; `git fsck --connectivity-only` exit 0. |
| `git/checkpoint-1002.tar` | 4,300.3 MB | Archive of the hidden Codex working-tree snapshot `3478327…` (2026-12-15 10:02:40 +07, 8,307 files), also pinned by the existing hidden ref and by `refs/recovery/20261215/codex-turn-checkpoint-tree`. |
| `patches/main-tracked.patch`, `patches/main-staged.patch` | — | Binary diffs of the 57 tracked modifications and empty staged set at 11:55. |
| `git/main-status-porcelain.txt`, `main-status-branch.txt`, `main-diff-stat.txt`, `show-ref.txt`, `for-each-ref.txt`, `reflog-all.txt`, `worktree-list.txt`, `stash-list.txt`, `fsck-unreachable.txt`, `recovery-ref-map.tsv` | — | Initial Git state: 57 modified tracked files, 0 staged, 2,101 untracked, 0 stashes; 25 recovery refs mapped to commits/notes. |
| `worktrees/grubbin-q4/`, `worktrees/q4-final/`, `worktrees/Dioramates-clean/` | 745.8 MB each for the two art worktrees | Each external worktree's status, HEAD, diff patches, modified files and untracked non-bytecode files. The two art worktrees' 10 GLBs + 3 JPGs were confirmed SHA-256-identical to main's copies; `Dioramates-clean` held only a test edit already equal to main. |
| `check-*.txt`, `build-*.txt`, `production-smoke*.txt`, `baseline-tests-*.txt`, `clean-main-check.txt` | — | Command outputs used as test/build evidence. |

### Scope caveats (honest limits)

- Root `node_modules/` (747 MB), `dist/` (459 MB) and `release/` (1,366 MB) are generated outputs and were not copied.
  `release/` is an older packaged build and remains untouched in the working tree; `dist/` was rebuilt from final
  `main`.
- All non-scratch `reports/` directories matched the initial inventory file-for-file and size-for-size (P03, P03.1,
  art-production, hybrid, trees, screenshots, creatures, moonbell-springs, tree-motion, MVP, p01–p05, c01, m02–m05,
  production). `tmp/` (root scratch, 439 files / 564.1 MB) was copied completely.
- `reports/tmp/` is gitignored tool scratch. The backup contains **12,714 files / 7,527.3 MB** of it; the initial
  directory measured 13,053 files / 9,090.8 MB. The difference was also ignored scratch under `reports/tmp` (generated
  app/profile/build copies), not source, content, evidence or owner assets. It was removed with the rest of
  `reports/tmp` after this backup. Read-only audits classified `reports/tmp` as derived scratch only (no original
  assets; M06 rejected raw models remain on `rejected/m06-art`).
- The backup contains local machine paths, test saves/settings and Chromium test profiles (not real user saves and no
  API keys/credentials). Keep it private; never add it to Git.

## Recovery references in Git

The repository keeps 25 refs under `refs/recovery/20261215/` (plus the pre-existing hidden Codex turn-diff ref). They
are reachable from `with-recovery-refs.bundle` and from the local object store; do not prune until the recovery backup
is no longer needed.

| Ref group | Points at | Meaning |
|---|---|---|
| `main-before` | `1471953` | `main` before consolidation. |
| `master` | `9717031` | Deleted fully-integrated `master` pointer (ancestor of main). |
| `branch-art-grubbin-q4` | `b5aea57` | Grubbin Q4 R02 candidate collection. |
| `branch-art-creature-q4-final-audit` | `018dedf` | Grubbin + Q4 audit (three R03 candidates, three optical candidates). |
| `branch-codex-q5-rarity` | `0cf1998` | Superset of the above + nine Q5-r01 candidates. |
| `branch-rejected-m06-art` | `7665a58` | Intentionally rejected M06 art; preserved by policy. |
| `worktree-dioramates-clean-detached` | `24a6728` | P03.1 commit checked out by the removed stale worktree. |
| `codex-turn-checkpoint-tree` | `3478327` (tree) | Hidden Codex working-tree snapshot at 10:02:40 +07; archive in `git/checkpoint-1002.tar`. |
| `dangling/<short>` (17 refs) | see `git/recovery-ref-map.tsv` | Auto-stash/WIP snapshots and one pre-amend commit found by `git fsck --unreachable`: 7 empty index/tree snapshots already in main, 6 WIP snapshots reflecting the dirty worktree (older `validate.ts`/`vite.config.ts`), one pre-amend Puddlim commit differing only by a removed pyc, and 2 older drafts (`b01083b` collection-library-era WIP; `5ad8cc4` early M03 WIP). Preserved-only; not production. |

The hidden ref `refs/codex/turn-diffs/checkpoints/…` was left untouched as an external tool's checkpoint. Comparing its
tree to the working tree at consolidation found no missing files; 30 tracked source/doc files had evolved between
10:02 and 11:42, and their newer content is in `main`.

Two additional unreachable commit objects (`f877a8c`, `24fb1c6`) are pre-amend versions of the local hygiene/OMP
commits (message-only amendments; trees identical to `73bcf7a` and `8f2ffa4`). They are not work.

## How to restore

### 1. Recover Git history and refs

```powershell
$rec = 'C:\Users\phcar\Dioramates-recovery\20261215-1155-pre-consolidation'
git bundle verify "$rec\git\with-recovery-refs.bundle"
git clone --mirror "$rec\git\with-recovery-refs.bundle" Dioramates-restored.git
git --git-dir=Dioramates-restored.git for-each-ref refs/recovery
```

To add the recovery refs to an existing clone that already has the objects:

```powershell
git fetch "$rec\git\with-recovery-refs.bundle" "refs/recovery/20261215/*:refs/recovery/restored/20261215/*"
```

### 2. Inspect or restore working-tree files

- The final integrated state is ordinary Git history on `main`; a normal clone/checkout restores it.
- To inspect a pre-consolidation file, read it directly from `$rec\worktree\<relative path>`.
- Verify the whole backup copy:

```powershell
$root = "$rec\worktree"
Get-Content "$rec\worktree-SHA256-manifest.tsv" | ForEach-Object {
  $hash, $size, $rel = $_ -split "`t", 3
  if ((Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $root $rel)).Hash -ne $hash) { "MISMATCH $rel" }
}
```

- To recreate the exact dirty `main` state from before consolidation: check out `1471953` in a scratch clone, apply
  `git\patches\main-tracked.patch` (`git apply --binary`), then copy untracked files from `worktree\` (or simply diff
  against `recovery/20261215/main-before`).
- Untracked evidence from external worktrees is under `worktrees\<name>\untracked\`; modified tracked files are under
  `worktrees\<name>\modified\`, with full diffs in `patches\`.

### 3. Inspect the hidden checkpoint

```powershell
tar -tf "$rec\git\checkpoint-1002.tar" | Select-Object -First 20
git show refs/recovery/20261215/codex-turn-checkpoint-tree:content/objects.json
```

## What was removed after verification

All of these are present in the backup copy or in Git history; nothing here is a unique production source asset.

| Removed from working tree | Amount | Preserved in |
|---|---|---|
| P03.1 test Chromium profile dirs (`reports/p03_1/B/profiles`, `probe*/profile-9512`) | 400 files / 72.25 MB (96 tracked + 304 untracked/ignored) | Backup `worktree/reports/p03_1/B/...`; 96 tracked deletions recorded in Git history (`73bcf7a`). |
| Moonbell test profile `reports/moonbell-springs/tmp-profile` | 111 files / 12.86 MB (test saves/caches) | Backup `worktree/reports/moonbell-springs/tmp-profile`. |
| Blender auto-backups (`assets/environment/moonbell/*.blend1`) | 9 files / 1.59 MB | Backup `worktree/assets/environment/moonbell/`. Tracked `PIP-009-q4-source.blend1` was not touched. |
| Python bytecode under skill scripts | 3 files + regenerated `.agents` cache | Backup; scripts are tracked and the cache is gitignored. |
| `Puddlim-Q4.bundle` (redundant backup; head already ancestor of main) | 82.16 MB | Backup `worktree/Puddlim-Q4.bundle`; commit `f6e4890` reachable from main. |
| One-off `tools/moonbell-studio-preview.mjs` (used unregistered `ego-browser`; empty output) | 3.4 KB | Backup `worktree/tools/`; replaced by project Playwright Studio validation. |
| Tree QA snapshot copies `reports/trees/qa/*.blend` (derived from runtime GLBs, not originals) | 6 files / 50.72 MB | Backup `worktree/reports/trees/qa/`; originals are the tracked owner GLBs. |
| Temporary screenshots `reports/screenshots/m03-tmp-transparent-*`, `reports/p03/wp4/_dbg.png` | 5 files | Backup `worktree/reports/...`. |
| Stale pre-final `desktop-golden-back.json`, `shots-golden-back/` and old `tmp-profile` captures | 2 files | Backup `worktree/reports/moonbell-springs/...`; final evidence was recaptured. |
| Ignored scratch `tmp/` (root) | 439 files / 564.1 MB | Backup `worktree/tmp/` (fully copied). |
| Ignored scratch `reports/tmp/` | 13,053 files / 9,090.8 MB | Backup `worktree/reports/tmp/` contains 12,714 files / 7,527.3 MB; see caveat above. |
| Generated `console.log` scratch logs under `reports/p03*` | 30+ ignored log files | Backup `worktree/reports/...`; `*.log` ignored. |

Kept locally/ignored (never committed): `.omp/config.yml.bak`, `profiles/balanced/global-config.snapshot.yml`,
`profiles/balanced/effective-settings.json`, `dist/` (final build), `release/` (older packaged build), `node_modules/`.
Local Browser profile/cache dirs under `reports/tmp` and old test profile paths are covered by the new ignore rules.

## 2026-12-15 pre-publishing checkpoint (consolidated `main` + docs addendum)

Created **before** any publishing-tooling or finalization work (13:26–13:29 +07), while the earlier checkpoint above
was left untouched. This is the verified checkpoint of the consolidated `main` including the documentation addendum.

| Item | Value |
|---|---|
| **Location** | `C:\Users\phcar\Dioramates-recovery\20261215-1325-pre-publishing` |
| **Size** | 15.73 GB across 7,847 files (total recovery root with the older checkpoint: 50.30 GB) |
| **Captured `main`** | `a1f3722212dda3fbdae4d922f9ef3e661c84fcae` (parent `b10fd662b41d4424a89b276532ec589bb740ab92`), tree `5a775a21e25e89d554a1d3b9b8f88118168202e3`; includes `docs/consolidation/{2026-12-15-consolidation,RECOVERY,INTEGRATION-STATUS}.md` |
| **Working-tree copy** | `worktree/` — 7,806 files / 3,586.6 MB (all tracked files at `a1f3722` + local ignored/project config files; excludes root `node_modules/`, `dist/`, `release/`, `.git/`). `worktree-SHA256-manifest.tsv` (7,806 entries) re-hashed: **0 missing, 0 mismatched** (`backup-manifest-verify.txt`, 26.1 s). |
| **All-refs Git bundle** | `git/all-refs-and-main.bundle` — 4,566.9 MiB, **34 refs** (5 local branches including `main` @ a1f3722, 25 `refs/recovery/20261215/*`, hidden Codex tree ref, HEAD/worktree heads); `git bundle verify` = complete history; SHA-256 `9150FD4AE5B7F0D022765790BB6E63F803BCFAA9FD92523CA7FC20EF81D4851E`. |
| **Restore verification** | `git/restore-check/` — `git clone --mirror` of the bundle (50.2 s) restores all 34 refs (5 heads, 25 recovery refs, hidden Codex tree); `main` = `a1f3722212dda3fbdae4d922f9ef3e661c84fcae`, docs addendum present; `git fsck --connectivity-only --no-progress` exit 0 with **0** dangling/unreachable/error lines. |
| **Audit artifacts** | `audit/history-blob-audit.json`, `audit/all-reachable-blobs.tsv`, `audit/current-tree-files.tsv`, `audit/secret-audit.json`, `audit/main-a1f3722-history.bundle` (3,387.44 MiB main-only pack estimate; SHA-256 `78B65B1C95AE7E590499F090B1366490954E7936200B95EF93C6EDA839FB07E6`), `audit/audit-history.mjs`, `audit/audit-secrets.mjs`; docs in `docs/publishing/HISTORY-AUDIT-2026-12-15.md`. |
| **Metadata** | `git/{main-hash,branches,worktrees,status,log,show-ref,recovery-refs,stash,bundle-heads}.txt`, `FINAL-STATE` of the old checkpoint; `worktree` copy itself is the fastest asset source for `npm run assets:restore -- --from <this-checkpoint>`. |

### Restore or inspect the pre-publishing checkpoint

```powershell
$r2 = 'C:\Users\phcar\Dioramates-recovery\20261215-1325-pre-publishing'
git clone --mirror "$r2\git\all-refs-and-main.bundle" C:\Temp\Dioramates-restore-mirror
git --git-dir C:\Temp\Dioramates-restore-mirror fsck --connectivity-only --no-progress
git --git-dir C:\Temp\Dioramates-restore-mirror log -1 --format='%H%n%P%n%s' main
# compare/inspect the copied worktree without touching production:
Get-Content "$r2\backup-manifest-verify.txt"
# restore production assets from this checkpoint (hash-verified; never overwrites valid files):
npm run assets:restore -- --from $r2 --dry-run
```

The checkpoint was taken before `tools/repo/*`, `publishing/*`, `docs/publishing/*`, the lightweight publishing
tooling/docs/tests and later finalization changes; those are normal commits on top of `a1f3722` in local `main`
and are also exported in the public lightweight snapshot. The complete new bundle restores every branch, recovery
ref, candidate branch and hidden checkpoint exactly as they existed at capture time. The older 11:55 checkpoint is
still present and untouched at `20261215-1155-pre-consolidation`.

## Sakura Retreat / owner-tree / learning checkpoint (2026-12-15 pre-merge)

Before integrating task branch `feat/habitat-02-sakura-retreat` (worktree `C:\Users\phcar\Dioramates-worktrees\sakura-h02`,
base local `main` `e7bcc26ec6bd23d4ea3075c17905e50b3ff8e661`) into local `main`, an additive checkpoint is written to:

`C:\Users\phcar\Dioramates-recovery\20261215-premerge-sakura\`

| Part | Contents |
|---|---|
| `git/sakura-retreat.branch.bundle` | Git bundle of the complete task branch history with prerequisite `e7bcc26e` (fast-forward range `main..feat/habitat-02-sakura-retreat`, including the five new raw owner GLBs, 11 Sakura GLBs, blends, reports, docs and tools). SHA-256 in `FINAL-STATE.txt`. |
| `git/` metadata | `branch-tip.txt` (branch tip + merge-base + parent), `log.txt`, `show-ref.txt`, `worktree-status.txt`, `diff-stat.txt`, `bundle-verify.txt`, `worktree-list.txt`. |
| `reports/` | Copy of `reports/sakura-retreat/`, `reports/trees/`, `reports/learning/`, `reports/tools/` (review reports, QA renders, Studio captures, desktop selftests, contact sheet, learning docs/index; raw evidence larger than these stays in the dedicated local dirs below). |
| `research/` | Key local research docs copied for convenience: admission research, P2/P3 analyst report, build/check logs index (full research remains in `20261215-1500-sakura-research`). |
| `FINAL-STATE.txt` | Date, task branch/worktree, branch tip SHA, base SHA, bundle SHA-256/filesize, checkpoint manifest verification, recovery dirs and validation results. |

Restore/inspect the branch without touching production:

```powershell
$ck = 'C:\Users\phcar\Dioramates-recovery\20261215-premerge-sakura'
git bundle verify "$ck\git\sakura-retreat.branch.bundle"   # prerequisites: e7bcc26e must exist in the target repo
git clone --no-checkout C:\Users\phcar\Projects\performance-idle\Dioramates C:\Temp\Dioramates-sakura-inspect
git -C C:\Temp\Dioramates-sakura-inspect fetch "$ck\git\sakura-retreat.branch.bundle" `
  'refs/heads/feat/habitat-02-sakura-retreat:refs/remotes/checkpoints/sakura-retreat'
git -C C:\Temp\Dioramates-sakura-inspect show --stat checkpoints/sakura-retreat
```

The checkpoint is additive: the older `20261215-final-postpublication-final`, `20261215-1325-pre-publishing` and all
other recovery directories are untouched. Related local evidence kept outside the repo:
`20261215-1500-sakura-research\` (research reports, clones, logs, isolated desktop profiles, `dist-*.log`, `check-*.log`, `manifest-1.log`, publish dry-run logs), `20261215-1520-tree-contact\` (75 raw tree renders + logs), `20261215-1600-tool-selftest\` (pixelmatch selftest evidence), `20261215-1600-video-learning\` (48 contact sheets 12.77 MB, 48 audio tracks 17.85 MB, 692 keyframes). No original video/source asset was modified. Real player saves/settings were never written; all Desktop runs used isolated `PB_USER_DATA` copies.

## Final post-publication checkpoint

After the final handoff commits (the docs/register commits following the verified code state `6949659`) and their
lightweight publications, the final compact checkpoint is written to
`C:\Users\phcar\Dioramates-recovery\20261215-final-postpublication-final` (the earlier
`20261215-final-postpublication` snapshot of the preceding docs commit is retained untouched). The final checkpoint
contains an all-refs Git bundle (including the final local `main`, `origin/main` tracking ref and every
branch/recovery ref), a verified worktree copy of the final tracked tree, a SHA-256 manifest for that copy, a
mirror-clone restore check and `FINAL-STATE.txt` with the final local main hash, remote main hash, workspace
publication metadata and validation results. It is additive; no earlier checkpoint is modified or deleted. The
canonical file-level record of the final published source remains the remote `PUBLISH-SOURCE.json` and the final
handoff answer.

## Autumn Hollow / H03 checkpoint (2026-12-15 pre-merge, integrated locally)

- **Location:** `C:\Users\phcar\Dioramates-recovery\20261215-premerge-autumn`
- **Task/branch:** `feat/habitat-03-autumn-hollow` @ worktree `C:\Users\phcar\Dioramates-worktrees\autumn-h03`, base `main` `8b3becf53cfc4a30a5328478d5b8dfc449cd67cf`; feature commit `90862e0d1f5fd8705fc7721befa4efca659aee50` (fast-forward merged into local `main`; follow-up docs/manifest commits on `main`).
- **Bundle:** `git\autumn-h03.branch.bundle` — **60.94 MB**, SHA-256 `BA3F52F3E1D50A3D6E06C38078DFBC1CC3D90EEB4633DFCEB755FE23D7A51E5F`; created with `main..feat/habitat-03-autumn-hollow`; `git bundle verify` recorded OK in `git\bundle-verify.txt`; branch tip/log/diff-stat/worktree state in `git\`. Contains commit `90862e0` and its full tree including H03 `.blend` sources and local evidence. (60.94 MB because it carries the new GLBs, 14 `.blend` sources and 53 MB of H03 report evidence; raw owner GLBs are not changed in this range.)
- **Reports copy:** `reports\autumn-hollow\` — complete copy of the H03 report directory at checkpoint time (Studio shots/report, visual sheets, Blender QA sheets/reports, interchange QA, Desktop JSON/PNGs, A/B artifacts, Markdown reports).
- **Research/logs:** `research\` — H03 build/check/dist/smoke/manifest/Studio/AB logs and helper scripts from `C:\Users\phcar\Dioramates-recovery\20261215-1500-sakura-research\research\`.
- **FINAL-STATE.txt / MAIN-FINAL-STATE.txt:** branch tip, bundle hash, commit list and (after integration) local `main` final tip, manifest hash, dry-run and save-hash verification.
- **Restore/inspect:** `git clone C:\Users\phcar\Dioramates-worktrees\autumn-h03 <dir>` then `git fetch <checkpoint>\git\autumn-h03.branch.bundle feat/habitat-03-autumn-hollow` and `git checkout FETCH_HEAD` (or `git bundle unbundle`); or simply read the full copy under `reports\autumn-hollow\` without Git. The working branch/worktree are still on disk and integrated; they are preserved for review, not deleted. No stash was created; no public push was performed.
- **Related logs:** `C:\Users\phcar\Dioramates-recovery\20261215-1500-sakura-research\research\main-{check,build,smoke,assets-manifest,assets-verify,publish-dryrun}.log`.


## World scalability / World Camera checkpoint (2026-12-15, before integration to main)

- **Location (external, private, not committed):** `C:\Users\phcar\Dioramates-recovery\20261215-2145-world-scalability\` — created after commits A/B/C on `feat/world-camera-scalability` and before merging to `main`. Bundle and evidence copy are verified there; `FINAL-STATE.txt` records the branch tip, main final tip, bundle/evidence SHA-256, real-save hashes and dry-run/push outcome.
- **Task/branch:** `feat/world-camera-scalability` @ `C:\Users\phcar\Dioramates-worktrees\world-camera`, base `main` `e77c1ea4` (H03 final); commits `153ad98b` (runtime/content/tests/tools), `0feacb3a` (Bible ch.16, ADR 0038/0039, roadmap, measured reports), publishing/integration chore and post-publication record (hashes in `FINAL-STATE.txt` and git log).
- **Bundle:** `git\world-camera-scalability.branch.bundle` created with `main..feat/world-camera-scalability` (contains commits A, B, C and all tracked reports/evidence; `git bundle verify` checked before merge). Restore inspect: `git fetch <checkpoint>\git\world-camera-scalability.branch.bundle feat/world-camera-scalability`.
- **Evidence copy:** `reports-snapshot\world-scalability\` — full `reports/world-scalability/` (reports md, desktop raw JSONs/logs/screenshots/summary, studio report/export/14 PNGs, 12 review JPGs, 180 s soak). `logs\` — final check/build/smoke/schemas/manifest/assets-verify logs, Studio Lab log, desktop suite + verification + soak logs, this record's helper/patch scripts. `state\` — `git-status.txt`, `git-log.txt`, `worktree-list.txt`, `bundle-verify.txt`, `evidence-sha256.txt`, `save-hashes.txt`, `source-hashes.txt`.
- **Real player data:** untouched. Only isolated `PB_USER_DATA` profiles under `C:\Users\phcar\Dioramates-recovery\20261215-1500-sakura-research\world-desktop-perf\` and `world-camera-persist` were used by the evidence suite; no real save/settings file was read for benchmarks. `save.json` / `settings.json` SHA-256 and mtimes are recorded before/after in `FINAL-STATE.txt`; the only writes to the primary checkout `main` are the fast-forward merge commits and regenerated manifest.
- **Worktree hygiene after merge:** branch commits are ancestors of `main` (fast-forward, no rewrite); `feat/world-camera-scalability` may remain as a local merged branch/remote-tracking-free branch or be deleted only after verifying it is fully contained in `main`; the worktree `C:\Users\phcar\Dioramates-worktrees\world-camera` is kept until the external checkpoint is verified and the owner no longer needs it. No stashes, no detached HEAD, no force-push, no LFS, no direct local-history push.
- **Recovery of this record's own files:** the patch scripts used to update ROADMAP/Electron/integration docs are in `C:\Users\phcar\Dioramates-recovery\20261215-1500-sakura-research\research\` (local-only helpers, not part of the repo); they are reproducible from the committed diffs and are not needed at runtime.

### World scalability checkpoint — final state after merge & publication (2026-12-15 22:05 +07)

- **Local `main`:** fast-forward `e77c1ea4..f2569d84` (branch commits `153ad98b`, `0feacb3a`, `f2569d84`), then post-merge manifest normalisation `47b2d212` (`publishing/asset-manifest.json` only; regenerated in primary worktree so the stale-manifest audit passes; `assets:verify` 1613/1613 required valid), then a docs-only post-publication record commit (the commit that adds this paragraph/“Publication outcome”; not part of the published snapshot). Both `main` and the task branch worktrees are clean; no stashes/detached HEAD; `feat/world-camera-scalability` @ `f2569d84` is fully contained in `main`.
- **Remote publication P5:** `origin/main` = `070fee8c37e733798c4a98dd364212c86bb61c99`, tree `c0908ea9862b8c0ecb5a52eab6daf003efd610fe`, parent/previous remote `24923cbaa779079a4b6694636f90661803202ffe`, non-force push `24923cb..070fee8`, `remoteVerified:true`. Snapshot source = local `main` @ `47b2d212cc39cb79090b46749053bea7713ea45a` (tree `42e2836e273645ff7b265d87bf17ed543e348e71`); 1,872 included files / 209,092,726 bytes = 199.41 MiB (< 200 MiB target); max file 10,414,728 B; no LFS/forbidden paths/secret blockers; 464 non-blocking scan warnings (457 local-user-path + 7 email, same reviewed classes). `snapshotDigest e85cf094f8d877107bd0b5627710d683774b2887a8be69dc03d1371eba70e7dc`; `assetManifestSha256 7f13ed5ee5a130e3096d8e401b23f256a5583b15f1e9bace78b571478935f219`.
- **Verification performed:** `git ls-remote origin refs/heads/main` matches `070fee8c…`; fresh shallow clone at `<checkpoint>\publish-clone-verify\` has HEAD `070fee8c…` and 1,873 tracked files; SHA-256 of 10 key published files matched local `main` 10/10; remote `PUBLISH-SOURCE.json` inspected. **Not rerun on the fresh clone:** `npm ci`, full asset restore, `check`, `production:smoke`, `build`, `dist` (prior P3/P4 clone verification covered those; treat this as a clone content/provenance verification only).
- **Checkpoint artifacts added after push:** `state\publish-dryrun.json`, `state\publish-push.json`, `state\remote-ls-remote.txt`, `state\remote-PUBLISH-SOURCE.json`, `logs\main-check.log`, `logs\main-build.log`, `logs\publish-dryrun.log`, `logs\publish-push.log`, `publish-clone-verify\`, and `FINAL-STATE.txt` (final local/remote tips, bundle/evidence SHA-256, save hashes). Bundle `git\world-camera-scalability.branch.bundle` covers branch commits through `f2569d84`; post-merge commits `47b2d212` + docs record live in local `main`/remote and can be fetched from origin if the task branch is ever pruned.
- **Real player data:** `save.json` SHA-256 `2D00D9D7DFC00DBBE4650548992558A863DF28222806BCF74D6EB7DF93784A6F` and `settings.json` SHA-256 `98148D87338245D7C65C805987C81A3C092EC67C23F364B3D2E12291BDC07369` unchanged (mtimes 2026-12-13); no real save/settings/profile was read for evidence or committed.

## User-controlled graphics, frame rate & desktop power (2026-12-15, in progress)

- **Task/branch:** `feat/user-graphics-performance` @ `C:\Users\phcar\Dioramates-worktrees\user-graphics`, based on `main` `16ca436b`; implementation/evidence owned by lead, documentation scaffold by `docs-user-graphics`.
- **State at documentation handoff:** implementation and evidence are in progress; documentation scaffolding (`bible/16-world-architecture-camera-performance.md` binding section, ADR 0040, `docs/ROADMAP.md` addendum, `docs/consolidation/2026-12-15-user-graphics.md`) and in-progress code remain in the linked worktree. **No external recovery checkpoint, branch bundle, evidence copy, final real-save hash record, commit, integration or publication is claimed or verified by this entry.** This entry is not a recovery reference.
- **Lead to append after validation/checkpoint:** the actual external checkpoint path, branch bundle/evidence copy and verification, real-save hash/mtime checks, final commit range and publication outcome (if any), and link them from `INTEGRATION-STATUS.md` and the user-graphics integration record. No stash, branch change or detached HEAD was created by the documentation work.
