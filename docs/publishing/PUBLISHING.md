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
