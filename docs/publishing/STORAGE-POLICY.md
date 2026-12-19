# Dioramates — Repository Storage & Asset Management Policy

**Policy id:** `dioramates-lightweight-v1` · **Machine-readable rules:** [`publishing/policy.json`](../../publishing/policy.json) ·
**Asset manifest:** [`publishing/asset-manifest.json`](../../publishing/asset-manifest.json) ·
**Audit:** [HISTORY-AUDIT-2026-12-15.md](HISTORY-AUDIT-2026-12-15.md)

## 1. Why this policy exists

The full local Dioramates repository is ~3.50 GiB of tracked files and its `main` history compresses to a ~3.31 GiB
Git pack. It includes proprietary owner-supplied GLBs, editable Blender sources, third-party mood references, large
generated QA evidence and one historical 132 MiB recording. GitHub rejects any file above 100 MiB and a push whose
pack exceeds its 2 GiB push limit; the previous full-history push failed with HTTP 500 without creating a ref.

The **production repository remains local and complete** (`main` plus all branches, worktrees, recovery refs and
assets). GitHub carries a **lightweight, maintainable publication**: source, docs, configs, tests, approval records,
asset manifest and small essential runtime assets. Large assets are **local-only**, checksummed in the manifest and
restored by a verified command. We do not use Git LFS, do not rewrite local history and do not pay for storage.

## 2. Classification of every tracked file

Classification is deterministic (`tools/repo/policy.ts`, `classifyTrackedPath`); every tracked path matches exactly
one rule. The manifest records **every excluded tracked file** (6,137 files, ~3.35 GiB at audit time) with path, ID,
bytes, SHA-256, category, runtime/test/Studio requirements, dependency (`requiredBy` included consumers and
`derivedFrom` raw source where known) and restoration instruction.

| Category | What belongs here | Published? | Restored by default? | Runtime / tests / Studio |
|---|---|---|---|---|
| **GitHub-published** (no manifest entry) | `src/`, `electron/`, `tools/`, `tests/`, `content/`, `schemas/`, `bible/`, `docs/`, `backlogs/`, `release-docs/`, `.omp/` tracked project config, `.claude/` + `.agents/` registered skills, `publishing/`, `approved/`, `assets/golden/`, root source/manifests/lockfile; text/config files under `assets/`; `public/assets/**` ≤10 MiB; selected reports evidence | **Yes** | n/a | Required to run/build; all included in full snapshot |
| **source-asset** | Raw owner GLBs (`assets/models_mesh/`), `.blend`/source GLBs/parts/maps/boards under `assets/creature/` and `assets/environment/`, concept/reference binary art | No | **Yes** | Source/re-bake/Studio preview; tests; not needed by the shipped runtime directly |
| **runtime-asset-local** | Essential runtime GLBs above 10 MiB: 9 files in `public/assets/environment/tree-lab/` (4 fidelity + 5 large runtime GLBs, 274.95 MiB) | No | **Yes** | Required for full forest/hybrid runtime fidelity and tests |
| **reference-asset** | Third-party mood references and concept art under `assets/references/` and `assets/concepts/` (45 files, 52.14 MiB) | No | **Yes** | Studio reference viewing; rights/size hygiene keeps them local |
| **generated-evidence** | `reports/**` not selected; binary report attachments (screenshots, renders, contact sheets, recordings); `assets/creature/collection-boards/**`; generated boards/renders/videos | No | Bulk: no (`--all` to restore). Evidence referenced by included skill/technique tests is promoted per-entry to default restore | Reproducible or archival. Promoted evidence exists locally before `npm run check`; it is still never published |
| **pending-review** | `candidates/**` (68 files, 23.54 MiB) | No | No (`--all`/`--category pending-review`) | Unapproved candidates are never published; local review only |
| **recovery-archive** | `assets/creature/variants-recovery/**`, `assets/creature/collection-boards-recovery/**` (555 files, 206.64 MiB) | No | No (`--all` to restore) | Archival recovery copies only |
| **private-config / generated (untracked, ignored)** | `.omp/config.yml.bak`, balanced global snapshot/effective settings, `reports/tmp/`, `tmp/`, `dist/`, `release/`, `node_modules/`, local saves/profiles | **Never** | Never from assets tool | Machine-local; rebuild/reinstall |
| **recovery archives (external)** | `C:\Users\phcar\Dioramates-recovery\20261215-1155-pre-consolidation` (34.57 GB) and `…\20261215-1325-pre-publishing` (15.73 GB) | **Never** | Restore source only | Local/private backup; not in Git |

**Binary report attachments are local-only (policy correction 2026-12-20).** Every extension listed in
`reportExcludeBinaryExtensions` — screenshots/renders, contact sheets, recordings and other binary report attachments —
is excluded as `generated-evidence`, including inside selected report prefixes and even if an older explicit image entry
still appears in policy history. Published report material is Markdown (`reports/**/*.md`) plus selected numeric/text
records explicitly listed in `reportIncludeFiles` (for example `reports/e2e-hotreload.json`,
`reports/e2e-clickthrough.json`, `reports/perf-desktop.json`, the six `reports/art-production/*-q4-approval-registry.json`
approval records, `reports/art-production/creature-integration/egg-hatch-sample.json`, selected desktop/Studio summary
JSON and the `reports/trees/`, `reports/learning/`, `reports/tools/` text records). The earlier 2026-12-15/16 notes in
this file and in [PUBLISHING.md](PUBLISHING.md) describe the history of that selection; they are superseded where they
say binary screenshots, sheets or captures are still published. Approval records and the asset manifest remain included.
The 10 MiB per-file review threshold, 100 MiB hard limit and 200 MiB snapshot target are unchanged.

## 3. Threshold and inclusion rules

- **10 MiB per file default review threshold** (`reviewThresholdBytes = 10,485,760`). Larger files are excluded
  unless demonstrably essential **and explicitly authorized**; no exception has been granted.
- `public/assets/**` files ≤10 MiB are retained as essential lightweight runtime assets (creature runtime GLBs,
  Moonbell props, visual atlases, small tree-lab files). Files >10 MiB are excluded (`runtime-asset-local`) and
  restored before full runtime use. This is a role+size rule, not an extension ban: small runtime GLBs remain.
- `assets/**` publishes only small **text/config** files (`.json`, `.md`, `.yaml`, scripts…) ≤10 MiB — material
  libraries, appearance recipes, manifests, build metadata. Binary source art (`.glb`, `.blend`, `.png`, `.jpg`,
  `.exr`, `.bin`, `.ktx2`, `.psd`, `.mp4`…) is excluded regardless of individual size because it is source/asset
  store material, not lightweight runtime code. (A small file is not excluded "just because of its extension":
  the rule is its role as a binary production input; small runtime assets under `public/` are kept.)
- `candidates/**` is always excluded as pending review; `reports/**` only via the explicit selected-evidence rules;
  unknown paths are excluded as `unclassified` and are a **publishing blocker** until classified.
- `tools/repo/publish.ts` refuses to publish if any included file exceeds 10 MiB, total snapshot exceeds the 200 MiB
  target, an excluded path appears in the snapshot, a forbidden filename/LFS filter/secret blocker is present, the
  asset manifest is stale, or the working tree is dirty. No silent exceptions.

## 4. Per-media policy

| Media / class | Examples | GitHub lightweight | Local asset store / recovery | Rules |
|---|---|---|---|---|
| **Runtime GLB (small)** | `public/assets/creature/variants/*.runtime.glb` (≤4.06 MiB), `public/assets/environment/moonbell/*.glb` (~1.5 MiB total) | **Included** (≤10 MiB) | Also in local repo/backup | Essential to run the shipped app; keep byte-identical, checksummed; never edit approved models as part of repo maintenance. |
| **Runtime GLB / fidelity >10 MiB** | `tree-lab/tree_v{1..4}.fidelity.glb` (53–57 MiB), `tree_v1/2/3.runtime.glb` + `tree_dungeon/grape.runtime.glb` (10.17–11.97 MiB) | **Excluded** (`runtime-asset-local`) | Restored by default | Required for full forest fidelity/hybrid tests; restore before validating/running a fresh clone. Source raw GLBs recorded in `derivedFrom`. |
| **Raw GLB / FBX / OBJ sources** | `assets/models_mesh/trees/*.glb` (10 files, 745.6 MiB), `assets/creature/**` source GLBs/parts | **Excluded** (`source-asset`) | Asset store + recovery backups; restore by default | Proprietary/owner assets. Never replace with placeholders. Raw tree hashes match `tools/trees/sources.json`. |
| **BLEND sources** | `assets/creature/**/*.blend`, `assets/environment/moonbell/*.blend` (348 tracked `.blend`, 173 MiB) | **Excluded** (`source-asset`) | Restore by default | Editable sources stay local; derived runtime artifacts are published only when small. Keep `.blend1` backups ignored. |
| **Textures / material maps / atlases** | `assets/creature/materials` images, collection boards; `public/assets/environment/visuals/**` color/nd atlases (19.1 MiB total) | Runtime atlases ≤10 MiB **included**; source maps/boards **excluded** | Restore by default / optional | Do not upscale or recompress approved assets for publishing; exclusions are restored byte-identical. |
| **References / concept art** | `assets/references/**`, `assets/concepts/**` (45 files, 52.14 MiB) | **Excluded** (`reference-asset`) | Restore by default | Third-party mood references; keep local for rights and size. Do not upload to public GitHub/LFS/cloud. |
| **Screenshots / QA renders / videos** | `reports/p03/**`, `p03_1/**`, `art-production/**`, `hybrid/**`, `tree-motion/**`, any binary attachment under `reports/**`, `assets/creature/collection-boards/**` | **Excluded** — report Markdown and selected numeric/text records only | Optional (`--all`); recovery archive | Generated/reproducible visual evidence stays local. Screenshots/renders/contact sheets/recordings never enter the lightweight remote. No new videos in Git; keep them in the local archive or reference externally. |
| **Runtime content/config/approval records** | `content/**`, `schemas/**`, `approved/**`, approval registries, `assets/golden/**` (currently empty) | **Included** | n/a | Source of truth; approval is human-only. No art approval or design changes are made by publishing. |
| **Generated / scratch / private** | `dist/`, `release/`, `node_modules/`, `tmp/`, `reports/tmp/`, browser profiles, saves/settings, `.omp` local backups | **Never** | Not restored as assets | Ignored; rebuild (`npm ci`, `npm run build`, `npm run dist`) or keep local. Never commit credentials/profiles. |
| **Recovery bundles / archives** | `*.bundle`, tar/zip archives, `C:\Users\phcar\Dioramates-recovery\*` | **Never** | External verified checkpoint | Keep at least the two verified checkpoints; do not upload to GitHub/cloud. |

## 5. Local asset management workflow

Machine-readable manifest: `publishing/asset-manifest.json` (deterministically generated; no timestamps or commit
hash inside so it is reproducible). For every excluded tracked file it records `path`, `id`, `bytes`, `sha256`,
`category`, `kind`, `classification`, `requiredForRuntime`, `requiredForTests`, `requiredForStudio`,
`restoreByDefault`, `restoration {command, sourceRelativePath, note}` and `dependencies {requiredBy, derivedFrom}`.

Commands (run from the repository root):

```powershell
# Regenerate the manifest after tracked/excluded/asset changes; commit the result with the change.
npm run assets:manifest
npm run assets:manifest -- --check       # verifies manifest == fresh build from HEAD (no writes; ~30 s)

# Check local assets (default: required restore set, full SHA-256; optional evidence/candidates reported, not required)
npm run assets:verify
npm run assets:verify -- --all           # verify every excluded asset including evidence/candidates/recovery
npm run assets:verify -- --json

# Restore a fresh clone from an owner asset directory or a verified recovery checkpoint
npm run assets:restore -- --from "C:\Users\phcar\Dioramates-recovery\20261215-1325-pre-publishing"
npm run assets:restore -- --from "<owner-asset-directory>"          # same repo-shaped layout
npm run assets:restore -- --from "<backup>" --dry-run                # report only
npm run assets:restore -- --from "<backup>" --all                   # also evidence, candidates and recovery copies
npm run assets:restore -- --from "<backup>" --replace-invalid        # quarantine a corrupt target, then recopy
# DIORAMATES_ASSET_SOURCE=<dir[;dir]> is an alternative to --from

# Turn a complete local checkout into a reusable owner asset directory
npm run assets:export -- --to "D:\Dioramates-assets"                # required set; creates asset-manifest.json there
npm run assets:export -- --to "D:\Dioramates-assets" --all          # full excluded set (~3.35 GiB)
```

Restoration guarantees: sources may be a repo-shaped asset directory, a recovery checkpoint root (auto-detects its
`worktree/`), or a directory produced by `assets:export`. Every copied file must match the manifest byte size and
SHA-256; a missing/mismatched source is reported and nothing is fabricated. Existing valid files are never
overwritten. Existing invalid targets are reported and left untouched unless `--replace-invalid` quarantines them as
`<name>.invalid-<timestamp>`. Restoration is additive only; no deletions. `--dry-run`/`--json` are available for
automation. `assets:export` refuses to write inside the production repository and never overwrites differing
destination files without `--replace-existing`.

Restoration uses verified local sources only. The default restore set is **1,582 files ≈ 1.57 GiB (1,603.2 MiB)**:
source-assets, runtime-local files and references plus **233 excluded QA-evidence files (72.3 MB)** that included
`skills.test.ts` / `techniques.test.ts` require (every evidence path of used/validated skills and techniques). This
promotion is recorded per entry in the manifest (`restoreByDefault: true`, `requiredForTests: true`,
`category: generated-evidence`); those evidence files remain local-only and are **not** published. Without the
promotion a fresh clone restored only the 1,349 low-level assets and two test files failed on missing evidence; with
it, the default restore yields a fully green `npm run check`. The remaining **4,555** optional evidence, candidate
and recovery files are restored only with `--all` (full restore **6,137 files ≈ 3.35 GiB**). Local restore from the
checkpoint on the same SSD took ~4 s for verification and a few seconds for copying; remote clones need to obtain
the asset store separately (external drive/private transfer), never via this public repository.

## 6. Retrieval workflow for a fresh GitHub clone

```powershell
git clone https://github.com/phcaradanai/Dioramates.git Dioramates
cd Dioramates
npm ci
# Point at the owner asset directory (from assets:export) or a verified recovery checkpoint containing worktree/
npm run assets:restore -- --from "C:\Users\phcar\Dioramates-recovery\20261215-1325-pre-publishing"
npm run assets:verify
npm run check                 # typecheck, validate, format, schemas, Bible, skills, tests
npm run build                 # Vite production build
npm run production:smoke      # health, assets, 16/16 physics gates
npm run dist                  # portable Windows package (release/)
npm run e2e:playtest          # packaged runtime validation in an isolated temp profile
```

For reading historical evidence/candidates after a fresh clone: `npm run assets:restore -- --from "<source>" --all`.
Without the restore step a fresh clone contains full source/config/tests/small runtime assets but is **not** fully
functional for the full forest runtime/tests: `npm run assets:verify` reports the missing required files and exits 1.
This is intentional, not a hidden dependency. Do not generate placeholder assets to make validation pass.

After restore, the clone's tracked-file content matches the local `main` source commit recorded in
`PUBLISH-SOURCE.json` (for every published file), and all excluded files match the asset manifest SHA-256. No
art/gameplay/content changes are made by the workflow.

## 7. Storage tiers, costs and retention

### Chosen model (no new cost, no owner approval needed to operate)

| Tier | Contents | Location | Approx. size | Incremental cost |
|---|---|---|---:|---:|
| **Public lightweight GitHub** | Source/docs/config/tests/Markdown and selected numeric-text reports/small runtime + manifest | `github.com/phcaradanai/Dioramates` `main` | **Under 200 MiB target** (2026-12-20 audit: 198.03 MiB / 207.65 MB) | **$0** (public GitHub repo within free limits; no LFS, no paid storage) |
| **Working production repo** | Full tracked tree + complete local Git history + ignored local config/build outputs | `C:\Users\phcar\Projects\performance-idle\Dioramates` | ~3.5 GB working tree + ~4.45 GiB pack + node_modules/dist/release (~2.6 GB generated) | existing disk |
| **Local asset store (optional export)** | Excluded production assets + manifest | e.g. `D:\Dioramates-assets` via `assets:export`; or use recovery checkpoint `worktree/` as source | ~1.5 GB required; ~3.35 GB all | existing disk; no cloud fees |
| **Recovery checkpoints (private)** | Old pre-consolidation + new pre-publishing worktree, bundles, mirror clones, audit | `C:\Users\phcar\Dioramates-recovery\` | 34.57 GB + 15.73 GB = **50.30 GB** | existing disk (534.5 GB free); **$0 incremental** |
| **Off-machine backup recommendation** | Copy the two recovery checkpoints and an `assets:export --all` store | External SSD/NAS (owner-managed) | ≥~55 GB | one-time hardware cost if not already owned (not purchased here) |

**Retention:** keep both recovery checkpoints until the owner explicitly retires older ones; never delete the only
copy of raw owner assets/recovery bundles/pending candidates. Keep at least one off-machine copy of the asset store
and recovery bundles (recommended). Future checkpoints: create before every structural/repository change; prune only
with explicit owner approval after a newer verified checkpoint exists. `release/`/`dist/`/`node_modules` are
reproducible and not archived.

### Alternatives considered (not implemented; require owner decision/approval)

Costs below are estimates for planning only, not quotes; verify current provider pricing before any purchase. **No
LFS storage, cloud storage, external account, migration or cost was created or incurred by this work.**

| Option | How it would work | Estimated cost (2026 planning; verify) | Risks / limits |
|---|---|---|---|
| **A. Lightweight GitHub + local asset store (chosen)** | Publish filtered snapshot; assets restored from owner backup via manifest | **$0/month**; existing disk; optional one-time external drive for off-site backup | Clone needs asset restore (documented); local backup loss risk mitigated by manifest/checkpoints/off-machine copy. |
| **B. Git LFS for large runtime/source assets** | Track GLBs/BLENDs/PNGs with LFS; GitHub stores pointers in Git and objects in LFS; fresh clone runs `git lfs pull` | GitHub Free includes 1 GiB LFS storage + 1 GiB/month bandwidth; restoring ~3.35 GiB (or more with history) would exceed the free storage quota. GitHub sells paid data packs (historically **US$5/month per 50 GB** bandwidth or storage pack; check current pricing). Indicative: ≥1 pack ≈ **US$5–10/month** for 3–5 GiB plus bandwidth for clones. | Requires history rewrite for existing blobs (changes all SHAs, breaks recovery refs/bundles/approval traceability), LFS lock-in, quota/bandwidth surprises, public LFS bandwidth abuse risk, proprietary assets uploaded to GitHub, and still a paid service. **Not approved / not used.** |
| **C. GitHub Releases asset attachments** | Keep Git lightweight; upload split archives (~2 GiB max per asset) as release assets; document download | $0 for public release assets (subject to GitHub fair-use/bandwidth) | Not versioned with commits; upload/download manual or custom script; 2 GiB/file requires splitting; assets can be deleted/overwritten; not a Git dependency; still uploads proprietary assets to GitHub. **Not approved / not used.** |
| **D. External object storage (S3/B2/R2/private Git host)** | Asset store in private bucket; restore tool downloads signed URLs/CLI | Storage: 3.35 GiB ≈ US$0.02–0.08/month at typical $0.005–$0.023/GB-month; egress/ops extra. Example: Backblaze B2 ~$6/TB-month (~$0.02/month for 3.35 GiB) + free egress allowance; S3 Standard ~$0.023/GB-month (~$0.08/month) + egress; prices vary by region/provider. | Requires owner account, credentials/secrets management, billing, network dependency, link/credential rotation, data licensing/third-party reference rights, possible egress charges. **Not approved / not configured.** |
| **E. Private repository for full history** | Change GitHub visibility to private and upload full history | GitHub Free private repos have limits; full ~3.3 GiB push still exceeds 2 GiB per-push and 132 MiB blob exceeds 100 MiB hard limit, so even private full-history push would fail without history rewrite/LFS. | Does not solve size limits; visibility change requires owner approval and was not performed. |

## 8. Migration and operational risks

- **Do not retry full-history push or rewrite history.** A history rewrite/LFS migration would change every commit
  hash, invalidate `refs/recovery/20261215/*`, recovery bundles, approval registries, screenshots referencing commits
  and this report's source hashes. Only do it as a separately approved migration with new verified checkpoints.
- **Asset store is the single dependency for full functionality.** Losing local backups while relying only on the
  public lightweight clone would lose proprietary source/mood assets and bulk evidence. Keep two verified copies;
  the manifest detects missing/corrupt files but cannot recreate them.
- **Restoration correctness is hash-enforced.** Size+SHA-256 are verified for source and copied target; mismatches
  fail loudly; no placeholder assets are created. A fresh clone without restore fails `assets:verify` clearly.
- **PII/licensing:** third-party mood references and candidate/raw production assets are not published. Source
  docs/reports intentionally included may still contain local paths or third-party emails in dependencies (warnings
  in dry-run). New publisher commits should use a noreply identity if the owner does not want a personal email in
  remote commit metadata.
- **Manifest freshness:** excluded files changed without regenerating `publishing/asset-manifest.json` make
  `repo:publish` and `assets:manifest --check` fail; run `npm run assets:manifest`, review and commit. Included-only
  edits do not change the excluded list.
- **Remote is a snapshot, not the full history.** `origin/main` will differ from local `main` SHA by design. Every
  publication records `sourceCommit`, `sourceTree`, `snapshotDigest`, `assetManifestSha256` and the previous
  publication commit in `PUBLISH-SOURCE.json`; local `main` remains the complete source of truth. The first remote
  commit is a root; subsequent publications fast-forward one snapshot commit on top of the previous remote commit.
  Never force; if remote has unknown history, the publisher refuses and preserves both sides for inspection.
- **Public visibility:** the remote repository is public. `--push` requires `--authorized` and `--confirm-public`
  when visibility is public/unknown. Do not upload API keys, credentials, real saves/settings or recovery archives;
  `.gitignore` and filename scanners block known patterns, and the pre-publish secret scan blocks token patterns.
- **Size growth:** each publication adds only changed objects to remote history; large files stay excluded so the
  remote should remain well below 200 MB for source/docs/small runtime. If future small runtime assets push the
  snapshot near 200 MB, `repo:publish` fails and the owner must choose what to exclude/restore rather than raising
  limits silently.
- **Recovery archives are private.** The two checkpoints contain test profiles, full history and proprietary assets;
  never push them to GitHub, public cloud, or share links.

## 9. Change management

1. Edit policy/manifest rules in `publishing/policy.json` + `tools/repo/policy.ts` and tests together.
2. If excluded assets change: `npm run assets:manifest`; commit manifest with the asset change; verify
   `npm run assets:manifest -- --check`.
3. Run `npm run repo:publish` (dry-run) and review files/excluded/total/oversized/secret-scan/source commit.
4. Only after explicit owner authorization for the target visibility: `npm run repo:publish -- --push --authorized`
   (add `--confirm-public` for public repositories). Subsequent publications update the existing lightweight
   history non-force; no branches/tags/recovery refs are pushed.
5. After a successful publish, verify from a fresh remote clone: `npm ci`, `npm run assets:restore -- --from <store>`,
   `npm run assets:verify`, `npm run check`, `npm run production:smoke`, `npm run build`, `npm run dist`, and isolated
   runtime validation. Record actual results in `docs/consolidation/INTEGRATION-STATUS.md` and the handoff report.
