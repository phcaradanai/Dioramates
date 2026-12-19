# Dioramates — Lightweight GitHub Publishing

**Remote:** https://github.com/phcaradanai/Dioramates.git (`origin`, branch `main`) · **Policy:** [`dioramates-lightweight-v1`](../../publishing/policy.json) ·
**Storage policy:** [STORAGE-POLICY.md](STORAGE-POLICY.md) · **History/security audit:** [HISTORY-AUDIT-2026-12-15.md](HISTORY-AUDIT-2026-12-15.md)

## What publishing does (and never does)

`npm run repo:publish` builds a filtered snapshot from the committed local `main` tree and can fast-forward it to
`origin/main` from a **separate publishing workspace**, without touching the production repository or its history.

- **Local production repo is untouched:** no branch/reset/rewrite/force, no asset moves/deletes, no changes to
  approvals, art, gameplay, recovery refs or candidates. The command refuses to run on a dirty tree or a branch other
  than `main`. The full local history (~3.31 GiB main pack) stays local; it is **never** pushed.
- **Separate workspace:** default `C:\Users\phcar\Dioramates-publish` is a tool-owned **bare** Git repository holding
  the lightweight publication history. `C:\Users\phcar\Dioramates-publish-snapshot` is the materialized, audited
  exported snapshot (files + `PUBLISH-SOURCE.json` + tool markers). Both are outside the production repository;
  override with `--workspace`/`--snapshot` or `DIORAMATES_PUBLISH_WORKSPACE`/`DIORAMATES_PUBLISH_SNAPSHOT`.
- **Fresh lightweight history:** first publication creates a root snapshot commit (no parent) containing only the
  policy-approved included files plus generated `PUBLISH-SOURCE.json` and the tracked asset manifest. Historical
  large blobs and historical test-profile data are not present. Subsequent publications **fetch existing remote
  main**, verify it is a publication made by this tool/policy (it must carry `PUBLISH-SOURCE.json`), commit on top
  of it and push a **fast-forward**. Unknown remote history is never overwritten or force-pushed.
- **Only `refs/heads/main` is pushed.** No branches, tags, recovery refs, LFS objects, bundles, archives, recovery
  checkpoints, candidates or excluded assets are ever pushed.
- **Refuses unsafe publications:** stale/missing asset manifest, unclassified tracked paths, an included file over
  10 MiB, publication above 200 MiB target, excluded path in snapshot, forbidden credential/save/profile/archive
  filename, Git LFS attributes, secret-scan blockers, dirty tree, workspace/snapshot path not tool-managed, remote
  moved during publication, or unknown remote history.
- **Asset manifest is authoritative:** `publishing/asset-manifest.json` records every excluded tracked file with
  SHA-256 and restoration metadata; run `npm run assets:manifest` after excluded-asset changes. Included-only edits
  do not require regeneration. `repo:publish` rebuilds and compares the manifest; a mismatch blocks publication.

## Authorization (public repository)

The remote is a **public** GitHub repository owned by `phcaradanai`; the authenticated credential has owner/admin/push
permissions. Publishing proprietary project source publicly is an owner decision. The tool cannot grant that
permission itself:

- `npm run repo:publish` (or `--dry-run`) is read-only: it prints/writes a report and **never pushes**.
- `--push` requires **`--authorized`** (owner authorized publication to this remote).
- If anonymous GitHub API says the repository is public (or visibility cannot be proven private), `--push` also
  requires **`--confirm-public`** (owner explicitly confirmed source may be published publicly). The tool never
  changes repository visibility, creates a repo or changes billing.
- Commit identity defaults to the local repo's `user.name`/`user.email`. Set `DIORAMATES_PUBLISH_NAME` and
  `DIORAMATES_PUBLISH_EMAIL` for the publisher workspace commits to avoid exposing a personal email in new remote
  commit metadata (for example a GitHub noreply address). Local production commits are never modified.

Example authorized run (only after owner confirmation):

```powershell
npm run repo:publish -- --push --authorized --confirm-public `
  --report "C:\Users\phcar\Dioramates-recovery\<checkpoint>\audit\publish-result.json"
```

## Dry run (required review before every publication)

```powershell
npm run repo:publish                            # human-readable, no writes
npm run repo:publish -- --dry-run --json --report <file>   # full machine-readable audit report
```

Dry-run reports:

| Field | Meaning |
|---|---|
| `sourceCommit` / `sourceTree` | Exact local `main` commit and tree being exported |
| `publication` | Included file count/bytes, estimated snapshot files/bytes incl. provenance, max file size, largest files, review-threshold exceptions, target check, refs planned (`refs/heads/main` only). Sizes are raw local working-tree bytes; Git stores canonical LF text, so blob totals are slightly smaller than working-tree totals |
| `excluded` | Excluded tracked count/bytes and breakdown by category (source-asset, runtime-asset-local, reference-asset, generated-evidence, pending-review, recovery-archive) |
| `assetManifest` | Manifest path, SHA-256, excluded counts; stale manifests are blockers |
| `secretScan` | Text files/bytes scanned, binary skipped count, blocker count (tokens/keys/credentials), warning counts (emails/local paths), samples masked |
| `forbiddenPaths` / `lfsFilters` | Forbidden filename and LFS findings on included files |
| `remote` | URL, GitHub owner/repo, visibility from anonymous API, current remote `main` state/commit, errors |
| `authorization` | Push requested, `--authorized`/`--confirm-public` flags, whether public confirmation is required, readiness |
| `blockers` / `warnings` | Why publication would stop; non-blocking review items |
| `workspaceState` (push only) | Workspace commit/tree/parent, remote head before/after, verified flag, push exit/output, snapshot digest |

## Publishing and verification workflow

1. **Commit all intended local changes on `main`** (tests green, docs updated). `repo:publish` requires a clean tree.
2. Regenerate/commit the asset manifest if excluded files changed: `npm run assets:manifest`, review, commit.
3. Run `npm run repo:publish` and review the report: file count/bytes, excluded categories, oversized none, secret
   scan pass with only reviewed warnings, remote state (empty vs existing publication).
4. Obtain owner confirmation for public publication; then run `--push --authorized --confirm-public` (or let the
   owner run it). Never pass force; the tool has no force path.
5. Confirm output: published commit, tree, parent, `remoteVerified=true`. The snapshot directory gets
   `PUBLISH-RESULT.json`.
6. Verify independently: `git ls-remote origin refs/heads/main` equals workspace commit; fresh
   `git clone https://github.com/phcaradanai/Dioramates.git`, `npm ci`, `npm run assets:restore -- --from <asset
   directory or recovery checkpoint>`, `npm run assets:verify`, `npm run check`, `npm run production:smoke`,
   `npm run build`, `npm run dist`; run packaged/portable validation with isolated profiles. Record evidence in
   `docs/consolidation/INTEGRATION-STATUS.md` and the handoff report.

First publication (remote empty): root commit, parent `null`; `PUBLISH-SOURCE.json` records
`previousPublicationCommit: null`. Subsequent publications (remote has a tool-owned main): workspace fetches remote
main, verifies `PUBLISH-SOURCE.json` schema/policy, builds a new commit whose parent is that remote main, updates the
workspace ref and pushes non-force. If nothing included changed except provenance timestamps/source commit, a new
snapshot commit is still created only when publishing is requested; the tool never silently pushes on dry-run.

## Traceability: local `main` vs remote `main`

A lightweight publication cannot, by construction, share the SHA of local `main` (the SHA commits to the full tree and
history, including excluded assets and history). For the lightweight workflow the two refs intentionally differ:

- **local `main`** = complete source of truth with full history, all assets and recovery references.
- **`origin/main`** = latest lightweight snapshot commit in the separate publishing workspace; its `PUBLISH-SOURCE.json`
  records `sourceCommit`, `sourceTree`, `snapshotDigest` (SHA-256 over sorted canonical `git ls-tree` blob SHA-1 + path
  lines of included project files, excluding `PUBLISH-SOURCE.json`; recomputable from the remote tree),
  `assetManifestSha256`, included/excluded counts, previous publication commit, remote and publication time. The
  first published snapshot (`9fdac1b`, source `262fcc8`) predates this canonical-digest improvement and records the
  raw working-tree digest; later publications use the canonical Git-blob digest.
- Verification therefore checks: remote main equals workspace commit (non-force push/`ls-remote`); fresh clone files
  equal local files for every published path; after `assets:restore`, excluded files match the manifest SHA-256 and
  the clone passes the same tests/build/smoke. It does **not** claim `git rev-parse main == git rev-parse origin/main`.
  Making them equal would require rewriting local history and uploading all binaries, which this policy explicitly
  forbids. The failed full-history push and the 132 MiB/2 GiB limits are documented in the history audit.

## Failure handling

- **Push fails (network/HTTP 500/non-fast-forward):** tool reports exit code and remote head; workspace commit and
  materialized snapshot are retained for inspection/retry. Never use force. If remote moved after inspection, fetch
  and inspect it; if it is a tool-owned publication, a later run rebases the new snapshot on the new remote main; if
  unknown history, stop and ask the owner.
- **Dry-run blockers:** fix the cause (e.g. regenerate manifest, remove an oversized included file, rotate a token —
  never commit it) and rerun. Blockers are never bypassed silently.
- **Recovery:** the production repo is unchanged; the pre-publishing recovery checkpoint is described in
  `docs/consolidation/RECOVERY.md`. Recovery archives are never pushed or deleted by these tools.

## Adding/removing policy coverage

- New top-level tracked paths are **unclassified** and block publishing until added to `includeRoots` or an explicit
  exclusion rule in `publishing/policy.json` + `tools/repo/policy.ts`; update `tests/repoPublishing.test.ts` and
  `npm run assets:manifest`.
- Never move large binaries into Git/LFS/cloud to make them publishable; they belong in the local asset store and
  manifest. Do not lower the 10 MiB threshold or raise the 200 MiB target silently; propose changes to the owner.
- Asset verification/restoration commands are documented in [STORAGE-POLICY.md](STORAGE-POLICY.md).

## 2026-12-15 selected evidence additions (Sakura / tree library / learning)

- Markdown reports under `reports/sakura-retreat/`, `reports/trees/`, `reports/learning/` and `reports/tools/` are
  included by `reportIncludePrefixes`; selected lightweight JSON/JPG evidence is listed explicitly in
  `reportIncludeFiles` (Sakura concept-vs-Studio comparison and multi-angle/weather review sheets, Studio error/status
  report, interchange QA, Desktop selftest metrics, tree contact sheet, video index, pixelmatch selftest). These are
  review evidence only — never art approval. The eight full-resolution Studio PNG captures, individual 6-view prop QA
  sheet and Desktop screenshots stay **local-only** (see the workspace `reports/` directory and recovery checkpoint),
  keeping the lightweight snapshot under its 200 MiB target.
- New Sakura runtime GLBs (11 under `public/assets/environment/sakura/`, each ≤10 MiB), the owner-tree contact sheet,
  selected Studio/review sheets and the vendored `tools/visual/pixelmatch/` text files are lightweight-publishable.
- **Local-only / restored, never pushed:** all raw owner tree GLBs (now 15) and owner references under `assets/`,
  Sakura `.blend` sources and Blender QA renders, the large owner-tree runtime derivatives and the 12.5 MiB ornamental
  derivative, the five new raw owner GLBs (tracked locally), the recovered video library frames/audio/contact sheets
  (12.77 MB sheets + 17.85 MB audio + 692 frames), recovery checkpoints, candidate/rejected branches and release
  artifacts. `npm run assets:manifest` records them with SHA-256 and restore instructions.
- Publication remains a separate owner-authorized action (`repo:publish --push --authorized --confirm-public`); this
  task refreshed policy/manifest and ran dry-run audits only — **no public push**. Final-state dry run on `main`:
  **PASS**, 1,761 project files / **185.52 MiB** (target <200 MiB; max file 9.93 MiB), secret scan PASS 0 blockers
  (369 pre-existing local-path/email warnings), 0 forbidden paths/LFS filters/unclassified excluded files.

## 2026-12-15 selected evidence additions (Autumn Hollow / H03)

- All Markdown under `reports/autumn-hollow/` (main report, skill/technique trace, visual review, Desktop/perf, A/B report) is included by the global `.md` report rule. Selected lightweight evidence was added explicitly to `reportIncludeFiles`: the four review JPG sheets (`concept-vs-studio-day`, `multi-angle-weather`, `tiles-3x3-crops`, `leaves-interaction-strip`), three key Studio captures (`studio-autumn-day`, `studio-autumn-dusk`, `studio-autumn-rain`), the Studio error/status report, interchange QA, hero/props Blender build reports, A/B side-by-side + pixelmatch metrics, Desktop H02/H03 selftest JSONs (incl. final-package sanity) and two 460×430 desktop screenshots. These are review evidence only, never art approval.
- New H03 runtime GLBs (14 under `public/assets/environment/autumn/`, each ≤1.06 MiB, total 5.44 MiB) are lightweight-publishable. H03 `.blend` sources (`assets/environment/autumn/`, 4.46 MiB), the concept copy under `assets/concepts/habitats/h03-autumn-hollow/` (excluded `reference-asset`), full-resolution Studio PNGs/tiles, individual QA sheets/single views, raw desktop captures/artifacts and recovery archives stay **local-only / restored** via `assets:manifest`. H03 publishes **no** owner raw GLB or runtime derivative change (the existing owner maple runtime is reused unchanged).
- Publication remains a separate owner-authorized action; H03 refreshed the manifest on local `main` and ran dry-run audits only — **no public push**. Final H03 dry-run result is recorded in `docs/consolidation/2026-12-15-autumn-hollow.md` and `INTEGRATION-STATUS.md`.

## 2026-12-16 bulk-QA exclusion refinement and P7 baseline publication

- **Budget gate:** after H04–H06 and spatial-integrity work accumulated on `main`, the lightweight candidate was 1,987 included files / 224,083,885 B (213.70 MiB), above the 200 MiB target; pre-doc dry-run blocked with exit1. The manifest was refreshed after the integration and policy refinement.
- **Policy refinement (`16469875`):** `publishing/policy.json` gained `reportExcludePrefixes` for `reports/moonbell-springs/blender-qa/` and `reports/trees/qa/` — per-angle bulk QA renders inside otherwise selected report directories. `tools/repo/policy.ts` checks the exclusion before report include rules and classifies matches as `generated-evidence` local-only; `tests/repoPublishing.test.ts` adds explicit include/exclude assertions (10/10 pass). This keeps the contact sheet, selected review JSON/captures, Markdown reports and all small runtime GLBs published. It is an explicit application of the existing “bulk QA evidence is local-only” rule, not a target/limit change: 10 MiB review threshold, hard limit and 200 MiB target are unchanged. The first refresh excluded 6,896 files; final evidence/manifest refresh excluded **6,982 files / 4.07 GiB**, SHA-256 `f41f687d08dca89d7692f5a82c00ed0e87e8b91153ddfc493e5b5388bdb0a567`.
- **Final dry-run on clean `main` (`4fa391e8`):** exit0, ok true, blockers none — **1,896 project files / 200,983,075 B (191.67 MiB)**; with generated `PUBLISH-SOURCE.json` 1,897 files / 200,983,352 B, under the 209,715,200 B target; max included file 10,414,728 B (9.93 MiB); zero over-review-threshold exceptions; excluded **6,982 files / 4,372,683,560 B** (source 1,364/1.58 GiB, runtime-local 15/340.07 MiB, reference 50/62.80 MiB, generated-evidence 4,909/1.87 GiB, pending-review 89/28.95 MiB, recovery-archive 555/206.64 MiB); forbidden0/LFS0/unclassified0; secret scan PASS 1,668 text files / 23.42 MiB, 0 blockers, 502 pre-existing PII warnings (495 local-user-path +7 email).
- **Authorized lightweight push (owner directive), P7:** exit0, `remoteVerified:true`, `pushExit:0`; non-force fast-forward remote `main` P6 `9b3edc66…` → **`8075dcbb19e7562077996a456539776494b76adb`** (tree `34dfe3b2…`, parent `9b3edc66…`, publisher identity GitHub noreply). `PUBLISH-SOURCE.json` on P7 records source commit `4fa391e8cb44816945afdf08898bf71c84b1f18e`, source tree `dcffdc0f918a9f708d59a1f94cede5c790820c49`, snapshotDigest `6d691b7936388b1bf01d9d076f097afa3efbe851cbbddeba836d9e465d15ced4`, manifest SHA-256 `f41f687d…bdb0a567`, previous publication P6, 1,896 included / 6,982 excluded. Only `refs/heads/main` pushed; no visibility/storage change, no LFS/full history.
- **Independent verification:** `git ls-remote origin refs/heads/main` equals P7 commit; fresh shallow clone in recovery `20261216-1715-pre-integration/verify/publish-clone-verify` has HEAD P7, 1,897 tracked files, clean, matching provenance; **14/14 key published files SHA-256 match local main**. Raw local-only runtime evidence/PNGs, candidates and raw owner GLBs are absent from remote as designed. Full fresh-clone `npm ci`/restore/check/build was not rerun; the same source passed all local gates reported in `docs/consolidation/20261216-production-baseline.md`. The docs-only post-publication record commit on local `main` is intentionally not in P7. Future synchronization must use only `npm run repo:publish` after dry-run/target/secret gates and owner authorization.

## 2026-12-16 final single-main cleanup publication (after P7)

- All five remaining non-main branches (art candidates, rejected M06, research R&D) were archived externally and retired; R&D learning knowledge was curated into main's Technique Library/docs/tooling without importing its experimental shader. Full archive refs/bundle hashes/restore instructions: `docs/consolidation/RECOVERY.md`, `docs/consolidation/20261216-single-main-final.md`, and `C:\Users\phcar\Dioramates-recovery\20261216-1828-final-single-main\archive\RESTORATION.md`.
- Policy and 200 MiB target/exclusion rules were **not changed** by the final cleanup. The refreshed manifest after final docs/R&D edits is `publishing/asset-manifest.json`; its hash and exact included/excluded byte counts are recorded in the external publication receipt `20261216-1828-final-single-main\logs\publish-final-dryrun.json` / `FINAL-STATE.txt`.
- The final committed local `main` was published only through `node tools/repo/publish.ts --push --authorized --confirm-public` after a clean-tree `--dry-run --json` passed (blockers0, within target, secret scan pass, forbidden/LFS0, exclusions unchanged). Exact final local commit, remote commit, tree, snapshotDigest and clone/content verification are stored in the external checkpoint (`logs\publish-final-push.json`, `verify\publish-clone-final\`, `FINAL-STATE.txt`) **instead of creating any tracked post-publication documentation commit**, so the published snapshot's `PUBLISH-SOURCE.json.sourceCommit` equals final local `main` HEAD. Local full history, recovery refs/bundles, review packs and owner assets were never pushed and repository visibility/storage stayed unchanged.

## 2026-12-20 lightweight snapshot budget and path-rule correction

- **Why:** a direct `git push` of the full production checkout is always rejected as non-fast-forward. The remote
  `main` is the separate lightweight history: on 2026-12-16 it was `f7290b31…`, published from local `main`
  `d6fc8ae6…`. The production checkout remains the source of truth and is never pushed directly or force-pushed.
- **Audit result before correction:** the first read-only `npm run repo:publish` for current local `main` blocked on
  untracked preview artifacts, a stale asset manifest, the manifest itself exceeding the 10 MiB per-file threshold
  (10.60 MiB), an over-target 213.52 MiB candidate (13.52 MiB above the unchanged 200 MiB target), and a
  `generated-output` filename regex that treated source/docs directories named `release` as build output.
- **Publication selection (thresholds unchanged):** `publishing/policy.json` gained
  `reportExcludeBinaryExtensions`. Screenshots, renders, contact sheets, recordings and other binary attachments under
  `reports/` are generated evidence and stay local-only even inside selected report prefixes. Stale binary entries were
  removed from `reportIncludeFiles`; Markdown reports and selected numeric/text records remain publishable. The
  public runtime-asset rule is unchanged: every runtime file under `public/assets/` at or below 10 MiB, including the newly tracked
  `public/assets/environment/tree-lab/tree_birch.runtime.glb`, stays in the lightweight snapshot. The 10 MiB review
  threshold, 100 MiB hard limit and 200 MiB target were not raised or lowered.
- **Manifest format:** `tools/repo/manifest.ts` now serialises each asset entry as one compact JSON line while keeping
  top-level metadata readable. It is still one deterministic JSON document with the same fields, entries, hashes and
  restore semantics; removing per-field pretty-print whitespace keeps it under the per-file review threshold as the
  excluded asset store grows and makes diffs one-asset-per-line. Regenerate with `npm run assets:manifest`, review, and
  commit the refreshed manifest with policy or excluded-asset changes.
- **Filename guard:** the `generated-output` rule blocks only the repository-root `release/` directory (plus
  `node_modules/`, `dist/` and `tmp/`), so tracked source/docs such as `tools/release/`, `docs/release/` and selected
  release reports are not mistaken for build output. Credential, save/profile, archive and other forbidden-path checks
  are unchanged. Evidence is recorded in `tests/repoPublishing.test.ts`.
- **Authorization:** an audited publication is still an explicit, separate owner action through
  `npm run repo:publish -- --push --authorized --confirm-public`; dry-run itself never pushes. Exact receipts for each
  run live outside Git under the timestamped `C:\Users\phcar\Dioramates-recovery\<timestamp>-pre-publish\` checkpoint.
- **Post-correction audit (2026-12-20, before the task-branch commit):** the candidate was **2,381 project files +
  generated `PUBLISH-SOURCE.json` = 2,382 files / 207,652,295 B (198.03 MiB)**, leaving 2,062,905 B of headroom below
  the unchanged 209,715,200 B target. Largest included file was the 10,414,728 B `tree_v4.runtime.glb`; the refreshed
  manifest was 9,459,288 B. Forbidden paths 0, LFS filters 0, unclassified excluded 0; secret scan PASS (2,210 text
  files / 23.48 MiB scanned, 171 binary files skipped, 0 blockers, 638 reviewed PII warnings: 631 local-user paths and 7
  emails). The only remaining audit blockers at that moment were the intentionally uncommitted task branch and its dirty
  tree. The final clean-`main` audit and push receipts are kept in the external checkpoint.
