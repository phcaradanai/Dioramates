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

## User-controlled graphics, frame rate & desktop power (2026-12-15/16) — integrated + published P6

- **Task/branch:** `feat/user-graphics-performance` @ `C:\Users\phcar\Dioramates-worktrees\user-graphics` (retained clean for review), based on `main` `16ca436b`; commits `6c177df4` implementation, `bb17b07f` evidence/reports, `e69c5f88` documentation. **Fast-forward merged into primary `main`** (now `aecd55f7` + docs-only post-publication record commit); worktree clean and branch merged; no stash.
- **External recovery checkpoint:** `C:/Users/phcar/Dioramates-recovery/20261216-0030-user-graphics-preintegration` — created before integration, verified:
  - `branch/feat-user-graphics-performance.bundle` — git bundle of `refs/heads/feat/user-graphics-performance` @ `e69c5f88` over base `16ca436b`; `git bundle verify` returned “is okay / requires this ref 16ca436b…”; heads saved in `state/bundle-heads.txt`. Restore with `git fetch <bundle> refs/heads/feat/user-graphics-performance`.
  - `evidence/reports-user-graphics/` — copy of the branch's `reports/user-graphics/` (raw Electron reports, 12 matrix + settings UI visual captures, Studio report/export/7 PNGs, summary JSON, five Markdown reports). Checkpoint total at creation: **115 files / 17,011,796 bytes** (includes docs/state/logs).
  - `docs/` — copies of consolidation record, `AGENTS.md`, `ROADMAP.md` at documentation commit; `logs/` branch check/build/smoke; `state/branch-commits.txt`, `status-at-checkpoint.txt`, `checkpoint.txt`; after publication `state/publish-dryrun.json`, `state/publish-push.json`, `state/remote-ls-remote.txt`, `state/remote-PUBLISH-SOURCE.json`, `publish-clone-verify/`.
  - `FINAL-STATE.txt` — branch ref/commits, bundle/evidence paths and real-save hashes.
- **Real player data untouched:** real player `save.json` SHA-256 `2D00D9D7DFC00DBBE4650548992558A863DF28222806BCF74D6EB7DF93784A6F` (mtime 2026-12-13 11:21:07) and `settings.json` SHA-256 `98148D87338245D7C65C805987C81A3C092EC67C23F364B3D2E12291BDC07369` (mtime 2026-12-13 11:20:15) unchanged before/after this milestone; evidence used isolated PB_USER_DATA profiles only. All profiles/reports used isolated `PB_USER_DATA` under `C:\Users\phcar\Dioramates-recovery\20261215-2230-user-graphics\stage-final`; no real profile, credential or save copied into the checkpoint or repository.
- **Integration, manifest and gates:** fast-forward `16ca436b` → `e69c5f88` on primary `main`; `npm run assets:manifest` + commit `aecd55f7`; primary-`main` `npm run assets:verify` **1613/1613 required valid**; `npm run check` **63 files / 740 tests pass**; `npm run build` pass; `npm run production:smoke` physics **16/16** (branch and primary main).
- **Publication (owner-authorised via directive, 2026-12-16 00:16 +07):** `repo:publish --push --authorized --confirm-public`; dry-run ok — 1,885 included files / 209,592,194 bytes within the 200 MiB target (snapshot 1,886 files / 209,592,471 bytes; headroom 123,006 bytes), 0 blockers, 0 forbidden paths, no LFS, 472 known-class PII warnings (local-user-path 465, email 7), no new secret. Non-force fast-forward remote `main` P5 `070fee8c…` → **P6 `9b3edc666f79c9a63b52b8940b387740ed596687`**, snapshot of local `main` `aecd55f763effb30342d18fc3b24e27981afdacf` (source tree `bdc94a37487c84995ef6aed2e8cc40e0b7a170af`, tree `088d79e5be0d1a90d814518df37ee7906aa794fa`, parent `070fee8c…`, snapshotDigest `c2cd8f9e5907493d233065244a8960019facf9a4480578641c7608fa3ad47379`), `remoteVerified:true`.
- **Fresh-clone verification:** `C:/Users/phcar/Dioramates-recovery/20261216-0030-user-graphics-preintegration/publish-clone-verify` shallow clone of `https://github.com/phcaradanai/Dioramates.git`: HEAD `9b3edc666f79c9a63b52b8940b387740ed596687`, 1,886 tracked files, `PUBLISH-SOURCE.json` matches local source `aecd55f763effb30342d18fc3b24e27981afdacf`; **15/17 key files SHA-256 matched** local `main`; the 2 absent-by-design are local-only bulk evidence `reports/user-graphics/user-graphics-summary.json` and `visual/settings-ui.png` (in the asset manifest as excluded generated evidence; five reports md and all new source/tools are published). Full fresh-clone `npm ci`/restore/check/build was **not** rerun for this addendum; no newly packaged portable exe. **The docs-only post-publication record commit on `main` is not in P6.**
- **Limits carried forward:** High@60 58.10 fps; prior milestone budgets unmet; AC-13 PARTIAL (no pixel-diff flicker sweep, one transition hitch under load); short leak/weather durations; Adaptive real trigger required external CPU workers; Electron dev-on-dist with `--no-sandbox` Low-integrity staging; one DPR1/1080p iGPU; agent-only visual review, art/framing provisional, `approved/` and `assets/golden/` untouched. See reports.


## H04 Coral Lagoon recovery note (2026-12-16)

- Work: `feat/habitat-04-coral-lagoon` in isolated worktree `C:/Users/phcar/Dioramates-worktrees/coral-lagoon`, base local main `2fa1f2987b31a1089cb6b46fd8cf39810162d75b`. Implementation/assets/evidence committed `26ccd848d96ada367ce9d1ee42337ce498b14f6a`; final docs/status follow-up is its child. No stash created. Prior research branch `research/technique-rnd` remains preserved-only and separate; not merged here.
- Delivered H04 generator is self-contained and committed with editable blends, runtime GLBs, reports and evidence scripts; no valuable work relies only on dirty working tree or recovery scratch. Scratch logs/scripts under `C:/Users/phcar/Dioramates-recovery/20261216-0030-technique-rnd/` are non-canonical and not required to restore the product. Desktop staging/isolation lived under recovery `20261216-0235-h04-desktop-stage` and used no real player profile; Electron selftest may have created an empty untracked `approved/` directory in this worktree only (zero files/approval edits).
- Raw owner GLBs unchanged. No push/publication or upstream recovery ref push was made. Shared task board not used; single lead integration plus disjoint subagent write scopes and direct evidence review.


## H05 Frostveil recovery and integration note (2026-12-16)

- H05 branch feat/habitat-05-frostveil-village in C:/Users/phcar/Dioramates-worktrees/frostveil-village. Interrupted foundation was committed WIP4da9cf09 rather than left dirty; completed implementation e19ec2a558417f022ca4d040e85c3f8ede88c352 and final docs/manifest follow-up on same task branch. Raw interruption logs/scratch in C:/Users/phcar/Dioramates-recovery/20261216-h05-frostveil are non-canonical; delivered builder/assets/tests/evidence are tracked. No stash. Raw owner assets/approved untouched.
- Separate feat/habitat-06-sunbloom-desert at5651a7e5 in C:/Users/phcar/Dioramates-worktrees/sunbloom-desert is **preserved-only**: a brief H06 directive was superseded before delivery, leaving only desert palette/material/schema WIP. Not validated, not integrated, not claimed as delivered.
- Fresh output blends overwrite .blend1 backups during repeated builds; generated .blend1 files were verified as redundant and not committed. Only registered interchange skill generated pycache was removed after hashes failed; pins unchanged.


## H06 Sunbloom recovery and integration note (2026-12-16)

- Old interrupted desert foundation preserved on **wip/habitat-06-sunbloom-foundation@5651a7e5** (palette/material WIP only). New task branch **feat/habitat-06-sunbloom-desert** started from latest main62163a60 including H05 and reapplied the checked palette/materials cleanly. All final source/assets/tests/evidence tracked on task branch; scratch C:/Users/phcar/Dioramates-recovery/20261216-h06-sunbloom noncanonical. No stash.
- Owner broadleaf and tropical palm visual trials removed after real Studio occlusion; wrappers withdrawn, no replacement trees generated. Only unchanged owner saguaro mesh remains reused via clean display registration. Source raw and approved untouched.
- Desktop exploratory batch during content editing was invalidated and overwritten by clean final rerun after dist rebuild; accepted raw reports are all later than rebuild/freeze. Generated __pycache__ from actual registered interchange run removed only from generated cache; pins untouched.


## 2026-12-16 pre-integration incremental recovery checkpoint (production-baseline consolidation)

- **Location:** `C:\Users\phcar\Dioramates-recovery\20261216-1715-pre-integration` (created 2026-12-16 17:17:57 +07 **before any consolidation mutation**). Incremental, additive; all earlier recovery directories are untouched. Full final state is appended in `FINAL-STATE.txt` after cleanup/publication.
- **State captured:** local `main` `0b8d061451473cba23ade0d62163fdaba71b9d30` (checked out in `C:/Users/phcar/Projects/performance-idle/Dioramates-worktrees/spatial-baseline`); primary checkout on `feat/spatial-integrity` `982c2ff10c85cf49777598c61fea1bfd578174ed` with one modified tracked file `.omp/config.yml`; no stash; 12 worktrees; 15 local branches. Metadata in `git/` (`main-hash.txt`, `head-hash.txt`, `status.txt`, `branches.txt`, `worktrees.txt`, `stash.txt`, `show-ref.txt`, `for-each-ref.txt`, `reflog-all.txt`, `log-graph.txt`, `remotes.txt`, `count-objects.txt`).
- **Uncommitted work preserved:** the only tracked modification was a local model-role override `.omp/config.yml` (`default: anthropic/claude-sonnet-5-5:medium` -> `opencode-go/deepseek-v4.1-flash:max`). Exact binary diff `patches/primary-omp-config.diff`, copies `patches/primary-omp-config.yml` (SHA-256 `AF0A6171…76E78F5`) and `.yml.bak`, plus ignored project-profile snapshots in `patches/`. It was not production work; after switching the primary checkout to `main` the verified archive was kept and the tracked file restored to its committed value so the baseline checkout is clean. No stash was created.
- **New recovery refs (`refs/recovery/20261216/*`):** `main-before` -> `0b8d0614`; `feat-spatial-integrity` -> `982c2ff1`; `research-technique-rnd` -> `bf1aeae8`; `wip-habitat-06-sunbloom-foundation` -> `5651a7e5`; `art-grubbin-q4` -> `b5aea57b`; `art-creature-q4-final-audit` -> `018dedff`; `codex-q5-rarity` -> `0cf1998e`; `rejected-m06-art` -> `7665a58d`. The previous 25 `refs/recovery/20261215/*` plus these eight remain present (33 recovery refs total, all verified by `git for-each-ref`).
- **Verified incremental bundles (`git/`):** `feat-spatial-integrity.branch.bundle` 41,217,800 B SHA-256 `713E54F509D61E6BC70BAD4A838FCE59D6C107C88BCB341FAC558D231BCF05D7` (tip `982c2ff1`, prerequisite `0b8d0614`); `research-technique-rnd.branch.bundle` 515,663 B SHA-256 `A8BA515E25D99F5DFECF94A7DAB0E24F848A90118C5B023192CDC77386E926D3` (tip `bf1aeae8`, prerequisite `2fa1f298`); `wip-habitat-06-sunbloom-foundation.branch.bundle` 8,115 B SHA-256 `DF9AD3C43B10A1DBA91D2E4D0F256A708406655E4B864FFE23B5B36B7FDA2F02` (tip `5651a7e5`, prerequisite `237f5895`). `git bundle verify` exit 0 for all three; `git bundle list-heads` confirmed tips. Candidate-art bundles from the 2026-12-15 checkpoint remain available and untouched.
- **Per-worktree audit (including ignored files):** `worktree-audit.txt` lists tracked/untracked state, every untracked file with SHA-256 comparison to the primary tracked copy, and ignored-file groups for all 12 worktrees. All non-codex worktrees except the primary had zero tracked/staged/untracked changes. The two old Codex worktrees' non-cache untracked files (15 owner tree GLBs and six owner/reference images) were byte-identical to tracked copies in the primary/main tree (already backed up under `20261215-1155-pre-consolidation/worktrees/`); their remaining untracked files are generated Python bytecode caches only. No unique uncommitted source was found there.
- **Small ignored worktree extras archived before any worktree removal:** `worktrees/<name>/ignored/` keeps ignored non-cache files (diagnostic raw logs, `.blend1` build backups, one `tmp/h03-check.mjs`, local config snapshots) with source/destination SHA-256 re-hash in `worktrees/archived-ignored-sha256.tsv` (186 files, 2,343,909 bytes / 2.24 MiB: primary 42, autumn-h03 2, coral-lagoon 29, frostveil-village 24, sakura-h02 2, sunbloom-desert 24, user-graphics 46, world-camera 17; technique-rnd/spatial-baseline/codex-zero). Skipped ignored trees were generated/reproducible `node_modules/`, `dist/`, `release/`, `reports/tmp/` scratch and Python bytecode caches; none is source, approval or original owner data.
- **Owner assets / external learning library:** read-only throughout. Raw owner tree GLBs in `assets/models_mesh/trees/` remain tracked/unmodified; `C:\Users\phcar\game-learning\technic` was never written. No approval was fabricated; `approved/` and `assets/golden/` were untouched.
- **Restore/inspect:** `git bundle verify <checkpoint>/git/feat-spatial-integrity.branch.bundle` (requires base `0b8d0614` present, e.g. any clone including old `main`) then `git fetch <bundle> refs/heads/feat/spatial-integrity`; inspect archived files directly under `worktrees/`; old full-repository recovery checkpoints remain at their original paths listed above.

### Final state after integration, cleanup and P7 publication

- **Local `main`:** fast-forward integration `0b8d0614..982c2ff1`, publishing policy/manifest commit `164698755d1af738038ee756d2d37a4912c5e2fb`, baseline docs/evidence commit `4fa391e8cb44816945afdf08898bf71c84b1f18e` (tree `dcffdc0f918a9f708d59a1f94cede5c790820c49`, published P7 source), followed only by this docs-only post-publication record commit (not in P7). `git status --short --branch` clean on `main`; no stash; no detached HEAD; primary working directory is the authoritative main checkout.
- **Removed worktrees (8, after audit/archival):** `autumn-h03`, `coral-lagoon`, `frostveil-village`, `sakura-h02`, `sunbloom-desert`, `user-graphics`, `world-camera` under `C:\Users\phcar\Dioramates-worktrees` plus `C:\Users\phcar\Projects\performance-idle\Dioramates-worktrees\spatial-baseline`. All `git status` clean tracked/untracked before removal; ignored non-cache extras already archived here. Normal `git worktree remove` exit0 each; residual `node_modules` junctions (verified to target only primary `C:\Users\phcar\Projects\performance-idle\Dioramates\node_modules`) were unlinked with `cmd /c rmdir` and empty directories removed; primary Vite dependency verified intact. Stale Vite dev servers from previous OMP session stopped after Studio verification; OMP agent process untouched.
- **Deleted local branches (10):** merged via `git branch -d` — `feat/habitat-02-sakura-retreat` (`18376aff`), `feat/habitat-03-autumn-hollow` (`90862e0d`), `feat/habitat-04-coral-lagoon` (`b7708ed8`), `feat/habitat-05-frostveil-village` (`0e4b51e7`), `feat/habitat-06-sunbloom-desert` (`6ee4c47d`), `feat/user-graphics-performance` (`e69c5f88`), `feat/world-camera-scalability` (`f2569d84`), `feat/spatial-integrity` (`982c2ff1`), temporary `integrate/20261216-production-baseline` (`982c2ff1`); superseded WIP deleted with `-D` after verified recovery and content equality — `wip/habitat-06-sunbloom-foundation` (`5651a7e5`). All tips remain reachable from `main` or pinned `refs/recovery/20261216/*`; objects retained (no destructive gc).
- **Remaining local branches/worktrees:** `main` (primary); `art/grubbin-q4` candidate pending approval @ `C:/Users/phcar/.codex/worktrees/grubbin-q4/Dioramates`; `codex/q5-rarity` candidate pending approval @ `C:/Users/phcar/.codex/worktrees/q4-final/Dioramates`; `art/creature-q4-final-audit` preserved-only branch only; `rejected/m06-art` rejected branch only; `research/technique-rnd` preserved-only branch @ `C:/Users/phcar/Dioramates-worktrees/technique-rnd` retained for research resume. None of the candidate/research worktrees is a development baseline; all reasons/recovery in `INTEGRATION-STATUS.md`.
- **Generated scratch removed:** only `reports/tmp/production-baseline` and `reports/tmp/production-baseline-probe` created by this validation (~365 MB disposable isolated profiles/build scratch); tracked local evidence under `reports/spatial-integrity/production-baseline/` preserved (raw JSON/PNG/ignored logs); logs/state/diagnostics in this external checkpoint. Old `release/`, primary `dist` final build, approvals/candidates/owner assets untouched.
- **P7 lightweight publication:** `node tools/repo/publish.ts --push --authorized --confirm-public` exit0, `remoteVerified:true`, `pushExit:0`; remote `main` **`8075dcbb19e7562077996a456539776494b76adb`** (tree `34dfe3b2f701e5a2593e4d28d8c5ce4e646a47ed`, parent P6 `9b3edc66…`). Source `4fa391e8…`, source tree `dcffdc0f…`, manifest SHA-256 `f41f687d08dca89d7692f5a82c00ed0e87e8b91153ddfc493e5b5388bdb0a567`, snapshotDigest `6d691b7936388b1bf01d9d076f097afa3efbe851cbbddeba836d9e465d15ced4`; 1,896 project files / 200,983,075 B (191.67 MiB; snapshot with PUBLISH-SOURCE 1,897 / 200,983,352 B) < 200 MiB target; 6,982 excluded / 4,372,683,560 B; max10,414,728 B; secret scan PASS 0 blockers/502 reviewed pre-existing PII warnings; forbidden0/LFS0/unclassified0. Reports/logs here under `logs/publish-{dryrun,push}-final.json`, `logs/publish-push-final-stdout.log`, `logs/remote-PUBLISH-SOURCE.json`, `logs/remote-ls-remote-final.txt`; copies of the publish reports are also in `verify/`.
- **Fresh clone verification:** `verify/publish-clone-verify/` shallow clone of public remote: HEAD `8075dcbb…`, 1,897 tracked files, clean, PUBLISH-SOURCE matches source/tree/digest/manifest; **14/14 key published files SHA-256 identical to local main**; raw production-baseline runtime-report/PNGs and spatial evidence absent by policy, `candidates/` absent, 0 raw owner tree GLBs tracked. Summary `verify/clone-verify-summary.txt`. Fresh-clone `npm ci`/full asset restore/check/build were not rerun; local main passed them. Local `origin/main` tracking ref was refreshed read-only to P7 (no merge).
- **Final validation evidence:** runtime raw reports/screenshots are tracked locally under the repo evidence directory `reports/spatial-integrity/production-baseline/`; this checkpoint keeps `logs/final-*.log`, `logs/publish-*`, `verify/diagnostics-pre-spatial/`, publish reports and the clone. `baseline-validation.json` in repo evidence aggregates checks. Report `docs/consolidation/20261216-production-baseline.md`; register `INTEGRATION-STATUS.md`.


## 2026-12-16 final single-main cleanup checkpoint (five remaining branches archived and retired)

- **Location:** `C:\Users\phcar\Dioramates-recovery\20261216-1828-final-single-main` (created 2026-12-16 18:28:29 +07 before mutation). Incremental/additive; prior checkpoints untouched. Full archive/restoration instructions: `archive\RESTORATION.md`; hashes: `archive\ARCHIVE-SHA256.txt`.
- **Starting state:** clean local `main` `4036474c41df5be200939ba09c5867b60fe4eab9`; six local branches (`main` plus five below), four worktrees (primary plus three), no stash, origin/main P7 `8075dcbb…`. Candidate worktrees had zero tracked/staged modifications; research worktree clean tracked; last candidate/research writes Dec 15 / Dec 16 01:41; no active agent using them (OMP app idle).
- **New permanent recovery refs:** `refs/recovery/20261216-final/{art-grubbin-q4,art-creature-q4-final-audit,codex-q5-rarity,rejected-m06-art,research-technique-rnd}` -> tips below; older `refs/recovery/20261215/*` and `refs/recovery/20261216/*` refs retained. No recovery ref was deleted.
- **Fresh verified external Git bundles (checkpoint `git\`, all `git bundle verify` exit0 and list-heads exact tip):** `art-grubbin-q4.bundle` 122,742,979 B SHA-256 `43747E1FA0339C7A1FBA499D5A9C286CFF1AB1F5CCEA5CE16F7BAE3604AB8910` -> `b5aea57bae741b4018324e03550b57002485b1d9`; `art-creature-q4-final-audit.bundle` 483,889,049 B SHA-256 `339F9FD0090F7A5388880448381E6E15A24C09E2E44817B7598BD00A68DB37BE` -> `018dedff847e17051c2dccbdb2e86f9497b50db7`; `codex-q5-rarity.bundle` 579,231,648 B SHA-256 `5F660BDD99247AB32A76095BEA077CB6C34843C4FF045BA8F2927DEDEE35B1CF` -> `0cf1998e60f92a633b42fbd26961148b4f563dbf`; `rejected-m06-art.bundle` 18,486,394 B SHA-256 `FAEB859734A498D4DD6ED95B8F655AB30B4F1AC992CD2E28B7696F09CB6F7424` -> `7665a58d3c599b47d439f9f2f7b0619e1d0356ac`; `research-technique-rnd.bundle` 515,663 B SHA-256 `A8BA515E25D99F5DFECF94A7DAB0E24F848A90118C5B023192CDC77386E926D3` -> `bf1aeae8a6ac7ee7b103d2b3fe7aa9b01e30a87e`. Prerequisites are ancestors of full local main/retained refs; bundles are local-only, never pushed.
- **Independent verification before retirement:** read-only reviewer confirmed all five refs/tips, bundle SHA-256/sizes/list-heads/verify, all four review tar SHA-256/members (462/1,467/394/57 including dirs; regular files440/1,398/373/51), and all42 archived untracked candidate copies against manifest. Reviewer flagged M06 pack description wording; corrected to include rejected reports/boards plus six raw trial GLBs under `reports/m06/trees/raw/` (historical evidence only). Reviewer inspected pre-curation working tree for main; curated R&D record committed after. `archive/RESTORATION.md` final target state matches actual cleanup verified in `FINAL-STATE.txt`.
- **Candidate review packs (checkpoint `archive\review-packs\`):** `grubbin-q4-review-evidence.tar.gz` 120,285,840 B SHA-256 `35104DAF17737CE826F20DE3A8805232EB7485CB2AB7B006892B7E462C2969E9` (8-variant collection README/manifest, per-ID QA/review images, R01 baseline, master); `creature-q4-final-audit-review-evidence.tar.gz` 371,337,012 B SHA-256 `EC5F7F06EA00EB26E5EDC4187D0278C83F9C567F94C8CB0CB0ABB7EF87CBF2F9` (audit README/audit.json/boards/evidence); `q5-rarity-review-evidence.tar.gz` 114,043,219 B SHA-256 `D501D21E3D204059111F7CA00E50F807BF0C5187C20D636E2AC2F4E838956ABC` (README/review.json/boards/per-ID evidence); `rejected-m06-art-evidence.tar.gz` 25,708,499 B SHA-256 `A618A049F1BE3A22DF7B2D0397824CA696AEDDC0C8A6168F6383F99C509D2452` (rejected evidence only). Review packs are evidence, not approval; accepted hashes must still go through human Studio approval workflow.
- **Uncommitted/untracked candidate material:** each of the two candidate worktrees had21 valuable untracked files (15 owner tree GLBs + six owner/reference images; 1,198,733,982 B) byte-identical to tracked primary/main copies, plus only generated `.pyc` caches (15/12). All42 copies archived under `archive\untracked-owner-copies\<branch>\...` and SHA-256 re-hashed; manifest `worktrees\candidate-untracked-sha256.tsv`; prior 20261215-1155 backup matched12 per worktree, nine newer owner files added to main later covered here. Original owner files untouched. Candidate ignored `reports/tmp` scratch (1 file each) and research ignored scratch31 files archived under `worktrees\ignored-extras\` with hashes `worktrees\ignored-extras-sha256.tsv`; `dist`/`node_modules` generated outputs not copied.
- **Research R&D decision (branch `research/technique-rnd`, tip `bf1aeae8`):** branch/worktree retired after curation. **Integrated on main:** stable-ID incremental `tools/learning/technic-index.mjs`, 74-video index + four frame-based analyses + research index/status/backlog/records/experiment knowledge docs, V70 source added to existing `shared-wind-field`, and five research record IDs. Final main Technique Library: **51 records / 20 research sources / 5 validated unchanged** — 35 trial (none from R&D), 9 studied, 2 rejected. Added for R&D: `shadow-proxy-silhouette-bodies` studied, `canopy-modulated-sun-shafts` studied, `grass-horizon-occlusion-culling` rejected, `crown-lobe-foliage-cloud` rejected, and `procedural-caustic-light-network` **studied archived-research metadata only** (no implementation field; not present in main `src/render/water.ts`; original branch marked it unvalidated trial). **Not integrated / archived only:** branch `uRndCaustic` shader hook and trial raw code, branch's older-base `content/skills.json` fifth-use delta (main already had a different fifth spatial use; main skills file unchanged 65/40 used/25 installed), branch ADR 0041 (number collides with active main ADR0041 Coral Lagoon), older-base registries/water shader/Bible mirrors. No unvalidated technique is marked trial/implemented/validated from R&D on main; no new approval. Original branch record/experiment remains in verified bundle `git\research-technique-rnd.bundle`; main research docs clearly label archived status and provenance.
- **Cleanup executed:** retired worktrees `C:\Users\phcar\.codex\worktrees\grubbin-q4\Dioramates`, `C:\Users\phcar\.codex\worktrees\q4-final\Dioramates` (normal remove refused due already-archived untracked copies; explicit `git worktree remove --force` after hash-verified archive) and `C:\Users\phcar\Dioramates-worktrees\technique-rnd` (normal remove exit0). Residual node_modules/assets reparse-point junctions were verified to target primary repo, unlinked via `cmd /c rmdir` without touching primary, then empty dirs removed. Also removed earlier orphaned junction-only stub `C:\Users\phcar\Dioramates-worktrees\spatial-baseline` and empty parents; primary `node_modules`, `assets/models_mesh/trees`, `assets/references/tiles` verified intact. Local branches deleted via `git branch -D` only after archive verification: `art/grubbin-q4`, `art/creature-q4-final-audit`, `codex/q5-rarity`, `rejected/m06-art`, `research/technique-rnd`. Only `main` remains; only primary worktree remains. No stash. Other user `.codex/worktrees/*` not ours were untouched.
- **Final main verification/publication:** see `logs\final-*` and `FINAL-STATE.txt` in this checkpoint. Final cleanup commit includes curated R&D knowledge and docs; its exact hash is the local `main` HEAD and P8 lightweight publication source. Operational publication receipts are stored here only (`logs\publish-final-*.json`, `verify\publish-clone-final\`), deliberately no tracked post-publication docs commit.
