# 2026-12-16 — Final single-main cleanup, R&D knowledge resolution & publication

**Status:** complete. Local Git has **one active branch `main`** and **one production worktree** (the primary `Dioramates` directory). The five non-main branches intentionally retained at the earlier production-baseline checkpoint were archived with verified external Git bundles/review packs and retired. No valuable work, owner asset, approval or recovery reference was deleted. **No H07 or other new habitat was started.**

**Follow-up to:** [20261216-production-baseline.md](20261216-production-baseline.md) (integration/validation record) and [INTEGRATION-STATUS.md](INTEGRATION-STATUS.md). Where this report and the earlier report differ on remaining branch pointers, this final cleanup is authoritative.

## 1. Starting state verified before mutation

- Local `main` `4036474c41df5be200939ba09c5867b60fe4eab9`, clean; `origin/main` tracked P7 `8075dcbb…`; no stash.
- Six local branches: `main`, `art/grubbin-q4` (`b5aea57b`), `art/creature-q4-final-audit` (`018dedff`), `codex/q5-rarity` (`0cf1998e`), `rejected/m06-art` (`7665a58d`), `research/technique-rnd` (`bf1aeae8`).
- Four worktrees: primary; two Codex candidate worktrees; `technique-rnd`. Candidate worktrees had no tracked/staged edits and were last written Dec 15; research worktree was clean tracked and last written Dec 16 01:41. The idle OMP/Codex applications were not editing or using them; no active agent was terminated.
- Recovery checkpoint created before mutation: **`C:\Users\phcar\Dioramates-recovery\20261216-1828-final-single-main`**. Earlier checkpoints were untouched.

## 2. Archive and retirement of five branching workstreams

All five bundles are external/local-only, passed `git bundle verify` exit 0, and `git bundle list-heads` reports the exact tip. SHA-256 and size appear in `archive\ARCHIVE-SHA256.txt`; complete restoration instructions and review-pack contents are in `archive\RESTORATION.md`.

| Retired branch | Tip commit | Permanent recovery ref (`refs/recovery/…`) | External verified bundle in new checkpoint | Final classification |
|---|---|---|---|---|
| `art/grubbin-q4` | `b5aea57bae741b4018324e03550b57002485b1d9` | `20261216-final/art-grubbin-q4` | `git/art-grubbin-q4.bundle` — 122,742,979 B, SHA-256 `43747E1F…8910` | **candidate — pending human approval**, preserved-only. Grubbin Q4 R02 eight-variant collection, R01 baseline, manifests/QA/review evidence. Not live. |
| `art/creature-q4-final-audit` | `018dedff847e17051c2dccbdb2e86f9497b50db7` | `20261216-final/art-creature-q4-final-audit` | `git/art-creature-q4-final-audit.bundle` — 483,889,049 B, SHA-256 `339F9FD0…37BE` | **preserved-only** review/experimental: Q4 final audit, optical alternatives; one human decision covered eleven entries per its README, no automatic approval. |
| `codex/q5-rarity` | `0cf1998e60f92a633b42fbd26961148b4f563dbf` | `20261216-final/codex/q5-rarity` | `git/codex-q5-rarity.bundle` — 579,231,648 B, SHA-256 `5F660BDD…B1CF` | **candidate — pending human approval**: Q5-rarity study of nine signatures with Q4-audit ancestors; no Q5 files live/registered. |
| `rejected/m06-art` | `7665a58d3c599b47d439f9f2f7b0619e1d0356ac` | `20261216-final/rejected-m06-art` | `git/rejected-m06-art.bundle` — 18,486,394 B, SHA-256 `FAEB8597…7424` | **rejected permanently**; never reapply. Archive only for history/audit. |
| `research/technique-rnd` | `bf1aeae8a6ac7ee7b103d2b3fe7aa9b01e30a87e` | `20261216-final/research-technique-rnd` | `git/research-technique-rnd.bundle` — 515,663 B, SHA-256 `A8BA515E…26D3` | **knowledge integrated; experimental implementation preserved-only archived**. Branch/worktree retired. |

Old `refs/recovery/20261215/*` and `refs/recovery/20261216/*` refs remain. Recovery refs are permitted and were not pruned.

### Preserved candidate manifests, hashes, review evidence and uncommitted material

- **Review packs extracted from committed trees:** `archive/review-packs/grubbin-q4-review-evidence.tar.gz` (120,285,840 B, SHA-256 `35104DAF…69E9`; 440 files incl. `reports/art-production/grubbin-q4/collection/manifest.json`, per-ID `blender-qa.json`/`review.png`, R01 baseline, master boards); `creature-q4-final-audit-review-evidence.tar.gz` (371,337,012 B, SHA-256 `EC5F7F06…F2F9`; 1,398 files incl. `q4-audit/README.md`, `audit.json`, boards/measurements); `q5-rarity-review-evidence.tar.gz` (114,043,219 B, SHA-256 `D501D21E…6ABC`; 373 files incl. `q5/README.md`, `review.json`, boards); `rejected-m06-art-evidence.tar.gz` (25,708,499 B, SHA-256 `A618A049…D2452`; 51 files incl. rejected reports/boards and six raw trial GLBs under `reports/m06/trees/raw/` — never production).
- **Untracked candidate files:** each candidate worktree carried 21 valuable untracked files (15 owner tree GLBs + six owner/reference images; 1,198,733,982 B each) byte-identical to tracked primary/main copies, plus generated `.pyc` only. All **42 files** are duplicated in `archive/untracked-owner-copies/` and re-hashed (`worktrees/candidate-untracked-sha256.tsv`); original owner files under `assets/models_mesh/trees/` and `assets/references/` were untouched. Generated ignored scratch was separately archived with hashes (`worktrees/ignored-extras*`).
- **Review boundary:** candidate packs are evidence only, never approval. A human can inspect the tar packs directly and restore a full branch from its bundle into a disposable worktree using `archive/RESTORATION.md`. Only after explicit owner approval of exact hashes may accepted GLBs enter the existing Studio approval/live-registration workflow; the archive does not register, swap or approve art. 52 live-approved native variants remain unchanged and Grubbin/Q5/optical candidates remain outside live registration.

## 3. Research Technique R&D resolution

| Category | Unique R&D work | Disposition on current main |
|---|---|---|
| Useful learning knowledge | 74-video hash index with verified learning annotations (31 analyzed /34 archive /9 archive-noise), 26 new extracted sources V49–V74, four frame-observation analyses, research index/status/backlog | **integrated** as archival knowledge under `reports/learning/technic/` and `docs/techniques/`; source videos/frames remain local-only untouched. Docs explicitly label provenance/archival status. |
| Compatible tools | `tools/learning/technic-index.mjs` stable `Vxx` ids, idempotent cache reuse, `meta.idPolicy`/`previousRuns` | **integrated**; `node --check` pass; existing 74 index parses, IDs V01–V74 unique. |
| New technique metadata | `shadow-proxy-silhouette-bodies` (studied), `canopy-modulated-sun-shafts` (studied), `grass-horizon-occlusion-culling` (rejected current scope with measured baselines), `crown-lobe-foliage-cloud` (rejected owner-tree policy) | **integrated** with original statuses; evidence links resolve; no implementation claimed. |
| Experimental implementation | V58 procedural caustic network: branch `src/render/water.ts` `uRndCaustic` default-off prototype, experiment report/raw data/evidence, branch record originally `trial` | **Not integrated as code.** Prototype remains only in verified research bundle; active main water shader unchanged (no `uRndCaustic`). Main records `procedural-caustic-light-network` as **`studied` archived-research metadata only**, no `implementation` field; never marked trial/implemented/validated on main, never approved. Experiment evidence retained on main as labelled archival knowledge. |
| Source extension | V70 five-rule reactive grass evidence confirms existing shared spring behavior | Appended source note to existing `shared-wind-field` trial (updated date 2026-12-16); no code/status/version change, no per-blade cut/regrow system added. |
| Stale or conflicting code | Branch older-base `content/techniques.json`/`skills.json`, branch water shader, generated Bible mirrors, branch ADR 0041 (number already used on current main by Coral Lagoon), branch AGENTS/register/skill-use delta | **Not merged.** Current main registries/shared systems preserved; branch snapshot complete only in research bundle. Skills file remains main's newer state (65 skills, 40 used,25 installed; its fifth `threejs-visual-validation` use is the spatial work, not overwritten by R&D's older fifth-use delta). |
| Validated reusable recipes | None new from R&D | Existing **5 validated** records and their code/evidence preserved byte-for-record; final library **51 records /20 research sources /5 validated unchanged**. |
| Unvalidated/backlog candidates | Caustic archived; shadow proxies and sun shafts studied/backlog only (RND-B02/B03); grass horizon and crown-lobe rejected | No new runtime feature or standard; P1–P4 complexity/combat/store ideas remain backlog/archive/noise only. |

**Registry delta verified against the pre-curation backup:** of 46 pre-existing main records only `shared-wind-field` changed (`updated` + V70 source); all validated recipes and other 40 existing records identical. Five IDs added: `procedural-caustic-light-network[studied]`, `grass-horizon-occlusion-culling[rejected]`, `shadow-proxy-silhouette-bodies[studied]`, `canopy-modulated-sun-shafts[studied]`, `crown-lobe-foliage-cloud[rejected]`. Final counts: 35 trial, 9 studied, 5 validated, 2 rejected. Research log still 20 sources; local-learning entry extended to 74 videos with accurate archived-prototype wording. Canonical `content/techniques.json` formatted; `npm run bible:sync` updated only generated Bible ch.11 mirrors.

Updated knowledge docs: `docs/techniques/{README,TECHNIQUE_STATUS,TECHNIQUE_INDEX,BACKLOG}.md`, four analyses under `docs/techniques/analyses/`, five records, archived experiment report/data/evidence; `reports/learning/technic/{README,ANALYSIS,BACKLOG,technique-matrix,video-index.json}`. All 188 local Markdown links in curated/retained research docs resolve; stale branch-only status/link claims were corrected. The original branch ADR is not active on main.

## 4. Cleanup performed

- Removed three worktrees: `C:\Users\phcar\.codex\worktrees\grubbin-q4\Dioramates`, `C:\Users\phcar\.codex\worktrees\q4-final\Dioramates` (normal remove refused because archived untracked copies existed; explicit `git worktree remove --force` after hash verification), and `C:\Users\phcar\Dioramates-worktrees\technique-rnd` (normal removal exit0). Residual reparse-point junctions (`node_modules`, `assets/models_mesh`, `assets/references/tiles`) were confirmed to target only the primary repository, unlinked with `cmd /c rmdir`; primary `node_modules`/assets verified intact. Empty retired parent directories removed.
- Removed earlier orphaned junction-only stub `C:\Users\phcar\Dioramates-worktrees\spatial-baseline` and its now-empty parent. Other user `.codex/worktrees/*` directories not belonging to this project cleanup were left untouched.
- Deleted five local branch pointers only after verified archival: `art/grubbin-q4`, `art/creature-q4-final-audit`, `codex/q5-rarity`, `rejected/m06-art`, `research/technique-rnd`. Final local branches: **`main` only**. Final worktrees: **primary `main` only**. Stash: **empty**.

## 5. Validation on final local main

| Gate | Actual result |
|---|---|
| `npm run check` | **exit0** — 70 files / **814 tests pass**; typecheck, validate (0 errors /37 pre-existing warnings), canonical format, schemas, Bible sync, skills verify, tests. Technique tests confirm evidence paths/statuses; skill tests confirm registry hashes/uses. |
| `npm run production:smoke` | **exit0** — physics **16/16**, health/assets pass. |
| `npm run build` | **exit0** — fresh `dist/`, only existing large-chunk advisory. |
| `npm run assets:verify` | **exit0** — required **1764/1764 valid**, optional 5218/5218 present; manifest regenerated after staging final docs and **byte-identical to baseline** — SHA-256 `f41f687d08dca89d7692f5a82c00ed0e87e8b91153ddfc493e5b5388bdb0a567`, 6,982 excluded files /4.07 GiB. |
| Content integrity | `format:check` pass; `bible:check` up to date (56 generated blocks/18 chapters); `node --check tools/learning/technic-index.mjs` exit0; 74 videos V01–V74 unique/annotated; technique registry 51/20/5 counts; skills 65; main water `uRndCaustic` absent. |
| Habitats/approvals | All seven habitat scene files remain registered and `meta.status: provisional`; spatial candidates remain candidate; `approved/`, `assets/golden/`, `content/creatures/`, `assets/models_mesh/trees/`, `assets/references/` and external learning source tree were not modified. Real player save/settings hashes unchanged. |

These are the same production runtime/content systems validated in the preceding baseline checkpoint (all7 habitats + world-36 placement 0e/0w, navigation/save-load, Studio32/32, Electron solo and world matrices); this cleanup changed only research knowledge/tooling/docs, not runtime code, scene content or assets. Existing carried-forward art/performance limits remain documented in the baseline report and are not new regressions.

## 6. Final lightweight publication

All final tracked edits above (including this report, register, recovery notes and refreshed manifest) are committed together on `main`; **no tracked commit follows publication**. The existing unrestricted full-history `git push` is never used. After verifying remote P7, clean committed main, dry-run budget/exclusions/secret scan, the publisher is invoked with the existing authorized lightweight workflow. Exact final local commit, remote commit, included/excluded bytes, secret warnings, PUBLISH-SOURCE hashes and clone verification are recorded outside Git in the new checkpoint's `logs\publish-final-*`, `verify\publish-clone-final\` and `FINAL-STATE.txt`; remote `PUBLISH-SOURCE.json.sourceCommit` must equal final local `main` HEAD.
