# Dioramates — Git History, Remote & Security Audit (2026-12-15)

Audit of the consolidated local `main` @ `a1f3722212dda3fbdae4d922f9ef3e661c84fcae` (tree
`5a775a21e25e89d554a1d3b9b8f88118168202e3`), run before any publishing mutation. Raw outputs are stored in
`C:\Users\phcar\Dioramates-recovery\20261215-1325-pre-publishing\audit\`.

## 1. Remote ownership, visibility, authorization and refs

| Check | Evidence |
|---|---|
| Remote URL | `origin` fetch/push = `https://github.com/phcaradanai/Dioramates.git` |
| Anonymous GitHub API | `GET https://api.github.com/repos/phcaradanai/Dioramates` → **HTTP 200**; `private=false`, `visibility=public`, `owner.login=phcaradanai`, `default_branch=main`, `size=0 KB`, `fork=false`, `archived=false`, `created_at=2026-12-14T05:28:10Z`, `pushed_at=2026-12-14T05:28:11Z` |
| Authenticated identity | Windows Git credential helper returned an existing credential for `github.com/phcaradanai/Dioramates.git` (username `phcaradanai`; token not printed); `GET /user` → `login=phcaradanai`, `id=60093492`, `type=User` — **same account as repository owner**. |
| Authenticated repository permissions | `admin=true`, `maintain=true`, `push=true`, `triage=true`, `pull=true` (owner account). |
| Remote refs | `git ls-remote origin` → empty; `git ls-remote --heads origin refs/heads/main` → empty. `git fetch --all --prune` previously returned no refs. Remote repository is an **empty public repository**; prior failed push left no branch/tag. |
| Visibility | **Public (confirmed both anonymously and authenticated)**. Public source publication requires explicit owner confirmation; this audit does not itself authorize publishing. |
| Authorization flags in tool | `npm run repo:publish -- --push --authorized --confirm-public`; `--confirm-public` is mandatory whenever anonymous GitHub API does not prove the repo private. No tool path changes visibility, creates a repo, buys storage, or pushes LFS objects. |
| Push history | Earlier `git push -u origin main` (12:43:51–12:50:14 +07, non-force) exited 1 with `RPC failed; HTTP 500`, `send-pack: unexpected disconnect while reading sideband packet`, `fatal: the remote end hung up unexpectedly`; remote remains empty and no tracking branch was configured. |

## 2. Reachable history size (from `main`)

`git rev-list --objects main` + `git cat-file --batch-check`; full data in `history-blob-audit.json`.

| Metric | Value |
|---|---:|
| Reachable objects | 12,216 (122 commits, 2,864 trees, 9,230 blobs) |
| Reachable blob logical bytes | 4,063,270,972 B = **3.78 GiB** |
| Current `main` tracked files | 7,765 files = **3,760,592,423 B = 3.50 GiB** (7,423 distinct blob hashes) |
| Repository pack on disk (`git count-objects -vH`) | 2 packs / 15,619 objects = **4.45 GiB**; 253 loose objects 18.25 MiB; 1 stale tmp object 1.55 MiB (not work) |
| **Main-only history bundle** (`audit/main-a1f3722-history.bundle`) | **3,387.44 MiB = 3.31 GiB**; SHA-256 `78B65B1C95AE7E590499F090B1366490954E7936200B95EF93C6EDA839FB07E6` |
| All-refs bundle for the new checkpoint (includes 5 branches, 25 recovery refs, hidden Codex tree) | 4,566.9 MiB = **4.46 GiB**; SHA-256 `9150FD4AE5B7F0D022765790BB6E63F803BCFAA9FD92523CA7FC20EF81D4851E` |
| Rebuild estimate | `git bundle create … main` finished in 30.9 s; bundle contains the same compressed object set a push would negotiate (minus transport overhead). |

### Threshold analysis

| Threshold | Blobs over threshold (reachable from main) | Bytes |
|---|---:|---:|
| > 100 MiB (GitHub hard per-file limit) | **1** | 138,920,222 B (132.48 MiB) |
| > 50 MiB | 17 | 1,280,418,227 B (1.19 GiB) |
| > 10 MiB (policy review threshold) | 31 | 1,591,216,768 B (1.48 GiB) |

**Diagnosis of the failed push:** the previous attempt offered the full `main` history. Its pack is ~3.31 GiB,
above GitHub's 2 GiB push limit, and the history contains a **132.48 MiB** MP4 that exceeds GitHub's 100 MiB
hard per-file limit. HTTP 500 / unexpected disconnect is consistent with the remote rejecting an over-limit
large push; the remote stayed empty and no ref was created. Authentication/ownership is valid, so this is a
size/limit failure, not a permission failure.

**Why incremental ancestor pushes are not used:** pushing smaller ranges of local `main` would not remove the
132.48 MiB blob from the affected commit. It is reachable from `main` (introduced in `1d827c3`, the recovered
evidence commit), so any full-history publication that reaches that commit exceeds the 100 MiB hard limit.
Splitting history could at best get some earlier ancestors online while leaving the project head unpublishable.
It would also upload large proprietary binary history and historical test-profile data to a public repository.
The lightweight publisher instead exports a fresh filtered snapshot (no historical blobs) and records the source
commit in `PUBLISH-SOURCE.json`; local history is preserved unchanged.

### Every reachable blob over 10 MiB (31)

Hashes are abbreviated; full 40-character hashes are in `history-blob-audit.json` / `all-reachable-blobs.tsv`.

| MiB | Blob | Path | Local handling |
|---:|---|---|---|
| 132.48 | `ba181b420f` | `reports/p03/final/native/integrated/E/e-native.mp4` | generated-evidence (excluded; history-local only) |
| 76.71 | `19a1707997` | `assets/models_mesh/trees/tree_mushroom_v1.glb` | source-asset |
| 76.56 | `a99fa32494` | `assets/models_mesh/trees/tree_cactus_v1.glb` | source-asset |
| 76.56 | `c503a1a249` | `assets/models_mesh/trees/tree_grape_v1.glb` | source-asset |
| 74.97 | `885306bfa7` | `assets/models_mesh/trees/tree_coconut_v1.glb` | source-asset |
| 74.94 | `2e77050d79` | `assets/models_mesh/trees/tree_pine _v1.glb` | source-asset (owner raw model) |
| 74.52 | `7a2c44ed42` | `assets/models_mesh/trees/tree_maple_v1.glb` | source-asset |
| 73.40 | `c756f79db7` | `assets/models_mesh/trees/tree_sakura_v1.glb` | source-asset |
| 73.32 | `d622611c86` | `assets/models_mesh/trees/tree_hollow_v1.glb` | source-asset |
| 73.00 | `c48e07d5ff` | `assets/models_mesh/trees/tree_dungeon_v1.glb` | source-asset |
| 71.63 | `ae0c855d82` | `assets/models_mesh/trees/tree_broadleaf _v1.glb` | source-asset |
| 69.43 | `e3de9520b4` | `reports/p03_1/B/after-adaptive/b-native.mp4` | generated-evidence |
| 56.90 | `215483668d` | `public/assets/environment/tree-lab/tree_v4.fidelity.glb` | runtime-asset-local |
| 56.37 | `00dbee1d45` | `public/assets/environment/tree-lab/tree_v2.fidelity.glb` | runtime-asset-local |
| 54.64 | `0a21da5d73` | `public/assets/environment/tree-lab/tree_v3.fidelity.glb` | runtime-asset-local |
| 53.36 | `30d791c456` | `public/assets/environment/tree-lab/tree_v1.fidelity.glb` | runtime-asset-local |
| 52.31 | `335db84fdb` | `reports/p03/final/native/final/causal/E/e-native.mp4` | generated-evidence |
| 49.48 | `1b7e2cd988` | `reports/p03/final/native/integrated/C/c-native.mp4` | generated-evidence |
| 43.64 | `0df91ba29b` | `reports/p03_1/D/after3-detail/d-native.mp4` | generated-evidence |
| 41.20 | `15ae1bcec5` | `reports/p03/final/native/integrated/B/b-native.mp4` | generated-evidence |
| 23.18 | `68c85a606f` | `reports/p03/final/native/final/causal/C/c-native.mp4` | generated-evidence |
| 19.93 | `0e1e8e0632` | `reports/p03/final/native/integrated/D-preliminary/d-native.mp4` | generated-evidence |
| 19.39 | `eca013b7f9` | `reports/p03/final/native/integrated/D-initial/d-native.mp4` | generated-evidence |
| 18.33 | `1e923e4773` | `reports/p03/final/native/integrated/D/d-native.mp4` | generated-evidence |
| 14.61 | `3d65afc117` | `reports/p03/final/native/final/causal/B/b-native.mp4` | generated-evidence |
| 12.94 | `f62373cc6e` | `reports/p03/final/native/final/causal/B-adaptive/b-native.mp4` | generated-evidence |
| 11.97 | `577bcf279d` | `public/assets/environment/tree-lab/tree_v3.runtime.glb` | runtime-asset-local |
| 10.73 | `b4e8099a3b` | `public/assets/environment/tree-lab/tree_v1.runtime.glb` | runtime-asset-local |
| 10.53 | `94a5a09b1b` | `public/assets/environment/tree-lab/tree_dungeon.runtime.glb` | runtime-asset-local |
| 10.28 | `003c0b2007` | `public/assets/environment/tree-lab/tree_grape.runtime.glb` | runtime-asset-local |
| 10.17 | `5319d79a56` | `public/assets/environment/tree-lab/tree_v2.runtime.glb` | runtime-asset-local |

All 31 are excluded from the lightweight snapshot; the ten owner raw tree GLBs and the nine >10 MiB runtime
GLBs are restored from the verified local asset store/backup via `publishing/asset-manifest.json`. No LFS
pointer, paid storage or history rewrite was introduced.

## 3. Current tracked tree by category

Full inventory from `current-tree-files.tsv`; policy classification is deterministic and reproduced by
`npm run repo:publish` (dry run).

| Directory | Files | Size | Publication handling |
|---|---:|---:|---|
| `assets/` | 2,678 | 1,624.8 MB | binary production assets excluded (source-asset/reference/recovery); text config manifests included |
| `reports/` | 4,080 | 1,523.3 MB | bulk evidence excluded; selected Moonbell/consolidation evidence, approval registries and report Markdown included |
| `public/assets/` | 131 | 406.9 MB | 122 files ≤10 MiB included (~131.9 MB); 9 tree-lab GLBs >10 MiB (275.0 MB) excluded as runtime-asset-local |
| `candidates/` | 68 | 23.5 MB | pending-review; excluded |
| source/docs/config (`src`, `electron`, `tools`, `tests`, `content`, `bible`, `schemas`, `docs`, `.omp`, `.claude`, `.agents`, `publishing`, root) | ~800 | ~10 MB | included |

Summary of the published/excluded split is reported by `npm run repo:publish` and embedded in the generated
`PUBLISH-SOURCE.json`; the manifest summary is authoritative for excluded files (6,137 files, ~3.35 GiB at the
time this audit was generated; selected docs/tooling added later are included files and do not change the
excluded list). Historical binary assets are not in the lightweight remote at all because it starts from a root
snapshot commit, not from local `main` history.

## 4. Secrets and private data audit

### Method

- **All reachable history:** all 9,230 blobs reachable from `main`; 2,920 text-like blobs / 54 MiB decoded and
  scanned; 6,310 binary blobs skipped from content regex scanning (images, video, GLB, BLEND, archives, etc.).
  Patterns: GitHub/OpenAI/Anthropic/AWS/Google/Slack/Stripe tokens, PEM private keys, JWTs, bearer literals,
  URL basic auth, credential assignments, cookie headers, email and local user paths. Script:
  `audit/audit-secrets.mjs`; result: `audit/secret-audit.json`.
- **Filenames in history:** credential/secret/key/save/settings/profile patterns.
- **Current included set:** the publisher re-scans every included text file on each dry run/push and blocks
  credential/private-data patterns and forbidden filenames; binary assets are never decoded or embedded with
  hidden payloads by the publisher (they are copied byte-for-byte only if ≤10 MiB runtime assets).

### Findings

| Finding | Result |
|---|---|
| Credentials/tokens/private keys in reachable history | **None found** (0 blocker findings). |
| Email-regex hits in history | 7 false positives: `i@izs.me` in `package-lock.json` (npm maintainer contact), `Hero@Run.fbx` in a registered skill reference, and Python `@` matrix-rotation expressions in `tools/assets/*.py`. No owner email was found in tracked file content. |
| Sensitive historical paths | **27 blobs** under `reports/p03_1/B/` are Chromium **test profile state** accidentally committed before consolidation: `save.json` (6 test saves), `settings.json`, `Local State`, `Preferences`, `Extension State/LOG`, `Local Storage/leveldb/LOG`, `Network/Network Persistent State`, `probe-before/profile-9512/...`. They are reachable only in local history; the 96 tracked files were removed from the current tree in `73bcf7a` and the full profiles were archived in the pre-consolidation backup. No cookies/login-data/token blobs were matched in reachable `main` history. These historical profile snapshots are one more reason not to publish full local history. |
| Current tracked tree profile/save/config files | **None** (no tracked `save.json`, `settings.json`, `profiles/`, `.env`, `.pem`, `.key`, `.npmrc`, global OMP snapshots). |
| Current tracked tree local paths | 164 tracked text files mention a local Windows user path (`C:\Users\phcar` / `C:/Users/phcar`), mainly P03/OMP reports and build metadata. This is machine-specific PII, not a credential. The lightweight publisher reports these as warnings and only publishes the subset that passes policy (selected docs/evidence/config); the count/breakdown of warnings is recorded in every dry-run report. |
| Owner email in local Git metadata | Local commit identity is `phcaradanai <phcaradanai@gmail.com>`. The publisher supports `DIORAMATES_PUBLISH_NAME` / `DIORAMATES_PUBLISH_EMAIL` so publication commits can use a GitHub noreply identity instead of exposing a personal email in new remote commit metadata. Existing local commits are not modified. |
| Secrets in recovery/audit artifacts | Recovery checkpoints contain local test profiles and full local history; they are private, outside the production tree, never committed or pushed, and must not be uploaded to GitHub or external services. |

No historical secret was found in blob content. No claim is made about binary blobs (not decoded); those are
excluded from the lightweight remote. The public remote will expose the published source/docs/runtime subset;
owner confirmation is required before pushing.

## 5. Existing recovery references and branches (verified before publication)

- 5 local branches: `main` @ a1f3722, `art/grubbin-q4` @ b5aea57, `art/creature-q4-final-audit` @ 018dedf,
  `codex/q5-rarity` @ 0cf1998, `rejected/m06-art` @ 7665a58 — all preserved; no candidate art merged/approved.
- 25 `refs/recovery/20261215/*` refs + hidden `refs/codex/turn-diffs/...` tree `3478327` unchanged.
- Worktrees: primary `main`, external `grubbin-q4` and `q4-final` preserved; no stash.
- `approved/` and `assets/golden/` empty; live registry 52 approved / 8 provisional (Grubbin); no art changes.
- New pre-publishing recovery checkpoint verified: see `docs/consolidation/RECOVERY.md` ("2026-12-15 pre-publishing
  checkpoint").
