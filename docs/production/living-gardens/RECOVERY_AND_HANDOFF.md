# Living gardens — recovery and handoff report

Date: 2026-12-18 (Asia/Bangkok) · Recovery role: Lead Recovery and Integration Engineer (not creative director) · Source work: Astra 6.3 unfinished `codex/living-gardens` · Baseline local `main`: `00fe8af9` · **Status: technical recovery and integration complete on local `main`; candidate pending Human Art and native Thai review; unreleased; not pushed.**

## 1. Recovery checkpoint (created before any implementation change)

| Item | Value |
|---|---|
| **Recovery checkpoint commit** | **`2f652b55a17604f56ffd47e0e77a126536719890`** — "checkpoint: preserve Astra 6.3 living gardens implementation, evidence and ADR" on `codex/living-gardens` |
| **Recovery reference / ref** | **`refs/recovery/20261218/astra-living-gardens-recovery`** → the same checkpoint commit. Intentionally retained after integration; it is not a stash or orphan branch. |
| **What the checkpoint contains** | All 4 of Astra's existing task commits in its ancestry (`1eb2eecd`, `4304bfda`, `97f0bb96`, `64fab0cb`), the complete 27-file staged shared renderer/agent/world/schema/content/test set, and the previously untracked `bible/decisions/0071-living-gardens.md` + `reports/production/living-gardens/{companions.jpg,connected.jpg,gardens.jpg,runtime.json,weather.jpg}`. 33 files changed in the checkpoint commit itself (+1,015/−174). |
| **Preserved staged/unstaged state** | Initial index had 27 staged modified tracked files and 0 unstaged tracked changes; none were discarded or reverted. The staged blob set is exactly what entered the checkpoint. |
| **External evidence copy** | `C:\Users\phcar\Dioramates-recovery\20261218-2200-pre-astra-recovery\` holds `initial-status.txt`, `initial-status-porcelain-v2.txt`, `initial-staged.patch` (166,532 B), `initial-unstaged.patch` (empty), `initial-staged-stat.txt`, `initial-untracked.txt`, `initial-HEAD.txt`, `recovery-commit.txt`, the pre-refresh `asset-manifest.before.json`, baseline/check logs and scratch analysis. This is local, outside Git, and not committed. |
| **What was intentionally NOT committed** | Pre-existing user-owned untracked assets that predate Astra's implementation and are not referenced by it: 4 raw tree GLBs (`assets/models_mesh/trees/tree_{acacia,banyan,ginkgo,joshua}_v1.glb`) and 17 third-party reference PNGs under `assets/references/` (16 tile concept references + `assets/references/trees/Golden Ginkgo Tree in Miniature.png`). They remain untouched/untracked at handoff. No secrets, caches, dependencies, real profiles, save data or generated build dirs were committed. |

**Safety:** no `git reset --hard`, `git clean -fd`, destructive checkout/restore, force push, stash, history rewrite or deletion of user assets was used. Work stayed in the existing primary worktree/branch until the documented fast-forward integration.

## 2. Commit chain and final branch

| Order | Commit | Meaning |
|---:|---|---|
| 0 | `00fe8af9` | Local `main` baseline before Living gardens (includes persistence/release and localization history already present). |
| 1 | `1eb2eecd` | Astra: record living garden ownership/verification scope (HANDOFF + INTEGRATION-STATUS row). |
| 2 | `4304bfda` | Astra: habitat-specific tree glazes and prop/scatter palettes in shared rendering. |
| 3 | `97f0bb96` | Astra: 13 provisional bilingual gardens, 117 tile placements, luminous currents, content/schema/i18n/Bible. |
| 4 | `64fab0cb` | Astra: responsive social/discovery gestures, tree wind profiles, garden contract tests. |
| 5 | **`2f652b55a17604f56ffd47e0e77a126536719890`** | **Recovery checkpoint** — staged final shared changes + ADR 0071 + Astra evidence; pinned by recovery ref. |
| 6 | **`f66f61c8bbbaca7287cbc1db95d4768f0f46c4b0`** | **Recovery implementation/evidence/docs finalization** — 17 integration tests, static/runtime validation tools, 19 recovery captures + 3 machine-readable reports, manifest refresh, skill-use record, catalogue/progress/known-issues/changelog/backlog. |
| 7 | **`b0567b54f0a89a22f0bcef96c2034b5795e1e9d4`** | **Independent-review follow-up** — read-only `recovery-reviewer` found no blocker; fixed the should-fix companion attribution by selecting resident agents by home habitat (`residentAgentsMatchedCells:true`) and tightened the discovery stack-order predicate; regenerated `runtime-connected.json` + four connected captures, aligned evidence docs and BL-0061, refreshed generated manifest. |
| 8 | Docs follow-up commit containing this file on local `main` | Updates existing canonical registers/handoff/AGENTS status, adds this recovery-and-handoff report and commits the refreshed manifest. Hash is reported in the final handoff answer and visible as the `main` tip. No source/evidence changes after `b0567b54`. |

- **Final branch:** **`main`**. Integration method: review-fix and docs follow-up committed on `codex/living-gardens`, then local `main` fast-forwarded to that verified tip (no merge commit needed because main was ancestor). After confirming `main` contains the tip and checkpoint, the temporary `codex/living-gardens` local branch is retired per repository convention; the recovery ref keeps the checkpoint reachable independently.
- **Baseline provenance:** local main was `00fe8af9`; no remote history was merged or pushed. Recovery ref and external backup preserved.

## 3. Final validation at handoff

| Gate | Result |
|---|---|
| `npm run check` on final `main` tip (source/evidence state `b0567b54`; docs-only follow-up afterwards) | **exit 0** — typecheck, validate **0 errors / 47 warnings**, format check, schemas up to date, Bible **57 blocks/18 chapters up to date**, skills verify, i18n PASS, vitest **121 files / 1,489 tests passed**. |
| Targeted living garden suite | **33/33 passed** (`npx vitest run tests/livingGardens.test.ts`); 16 original +17 recovery tests. |
| `npm run build` | **exit 0** (Vite production dist; only pre-existing large-chunk notice). |
| `npm run production:physics` | **16/16 PASS**. |
| `npm run i18n:check` | PASS: **1,766 keys ×27 catalogs per locale**, en-US 1,766/1,766 100%, th-TH 1,766/1,766 100%, unused0, hardcoded0, content refs735. |
| `npm run validate` | exit0: **0 errors / 47 warnings** =34 skill-use notices +4 pre-existing content warnings +9 new provisional garden warnings (documented BL-0061/BL-0062, not hidden). `habitatScenes=20`, paletteColors455, paletteOutOfLimits0, badConnections0, navComponents1 etc. |
| Static integration | 13 solo gardens and 4 groups×36 tiles: **24/24 A* habitat pairs**, one component/group, **0 unreachable POIs with cell**, **240 seams /4,800 physical samples (4,480 non-water) /0 height mismatches**, known warnings exactly snapshotted. |
| Built Electron runtime | **13/13 solo +4/4 connected scenarios completed with errors []** (0 page/console errors), **19 recovery PNGs**; camera 8/8; rotors 2/2 all checks true; cross-habitat agent routes 4/4 arrived 0.059/0.084/0.053/0.094 m (G1 transient `blockedStop` diagnostic true at 5.9 cm final skin-width stop with `ok:true`, `arrived:true`, no active path, 0 overlap; G2–G4 `blocked:false`); habitat discoveries **16/16 rows** with local coda at stack index 0 beneath original behavior; cross-seam companion play **4/4 groups** with resident agents selected by home-habitat identity (`residentAgentsMatchedCells:true`). |
| Performance (bounded) | AMD Radeon 860M ANGLE D3D11, high 960×720 focused, 179 recorded RAF intervals after warm-up. Solo: median59.88 FPS all, frame p50 16.7 ms/p95 16.9–17.4 ms, GPU p50 1.945–8.023 ms/p95 3.098–9.508 ms, calls261–508, tris499,092–2,423,558. Connected final rerun: median59.88 all, GPU p50 8.533–14.174 ms/p95 10.848–15.986 ms, calls629–852, tris2.47M–5.64M; G1 p95 33.3 ms/occasional missed frame and G4 p99 33.2 ms (final p95 17.6 ms). Short samples, not a soak or full matrix, not release sign-off. |
| Publishing manifest | `publishing/asset-manifest.json` regenerated from final index: **9,221 excluded files / 4.60 GiB**, SHA-256 **`f7e53d4a379a2f2401dd89506220d4729c12aaa2af2d539cc82a8cdafa9fb238`**; generated-evidence 7,109 files/2.33 GiB. Includes checkpoint's 5 Astra evidence files + recovery's 22 tracked files locally excluded from lightweight publishing; all are committed/recoverable in Git. `repoPublishing.test.ts` passes **10/10**; test failure at pre-recovery baseline was fixed only by generated manifest refresh. |

The review-fix commit `b0567b54` changes only the recovery validation tool, its regenerated connected evidence/captures and correction text in evidence docs; the reviewed asset manifest was regenerated from that content state and committed with the docs follow-up. The docs follow-up commit changes only markdown/registers/handoff/status (no code, content, tests, manifest classification). The final `npm run check` was rerun on the final `main` tip and passed. Actual evidence lives under [reports/production/living-gardens/recovery/](../../../reports/production/living-gardens/recovery/) and detail in [TEST_EVIDENCE.md](TEST_EVIDENCE.md).

### Independent read-only review

A separate read-only `recovery-reviewer` audited checkpoint `2f652b55` → `f66f61c8` while docs were pending: **no blocker**. It independently confirmed no existing assertion was weakened, `tests/livingGardens.test.ts` 33/33, full `npm run check` exit0 121 files/1,489 tests, static/runtime figures and catalog names against JSON/content, manifest hygiene (9,221 excluded entries, no pre-existing untracked assets staged, no secrets), skill-use/Bible consistency and relative links. **Should-fix findings addressed in `b0567b54`:** (1) the companion validation initially picked fixed agent indices while labeling habitats from cell ownership, so JSON `answerAgent` could disagree with the reported habitat even though the cross-seam interaction itself passed; the tool now selects the two resident agents whose home-habitat prefixes own the adjacent seam cells, records `residentAgentsMatchedCells:true`, requires it for `ok`, and evidence/docs were regenerated from the new run; (2) a drafted G1 distinct-tile figure did not match final JSON; committed final evidence now says11 tiles for the final rerun and records run-to-run arrival variation honestly. **Nits addressed:** cleaned drafting text in TEST_EVIDENCE; strengthened `localStepsQueuedBelowBehavior` to assert local coda at stack index0 under the original top frame instead of mere presence; refreshed the generated manifest again after the corrected evidence changed sizes/hashes (final SHA-256 `f7e53d4a379a2f2401dd89506220d4729c12aaa2af2d539cc82a8cdafa9fb238`); integration wording is true at handoff because local `main` has been fast-forwarded. The local backup location containing the workstation username was retained deliberately because the operator requested the recovery backup location be recorded; it is not a credential or secret.

## 4. How to inspect, recover or roll back

- Inspect the exact recovered pre-recovery state: `git show --stat refs/recovery/20261218/astra-living-gardens-recovery`; diff it against baseline `git diff 00fe8af9 2f652b55`; compare recovery changes `git diff 2f652b55 b0567b54`.
- Restore the checkpoint to a disposable branch (only if ever needed, never in place over user work): `git switch -c recovery/astra-living-gardens refs/recovery/20261218/astra-living-gardens-recovery`. Keep the recovery ref until no longer needed; do not prune it.
- External pre-mutation patches under the recovery directory are read-only audit copies; they were created before the checkpoint commit and are not the preferred restore path (the commit/ref is).
- Roll back the recovery finalization without rewriting published history with a normal revert of the docs-followup, `b0567b54` and/or `f66f61c8` commits; the checkpoint remains reachable via its ref. No shared history was pushed, so no force operations are involved.
- No player data was used or modified: isolated temp profiles only; real `%APPDATA%\Dioramates` untouched.

## 5. Handoff / remaining work

**Ready for human review:** Astra's original previews in `reports/production/living-gardens/*.jpg` plus fresh recovery captures and machine-readable evidence. See [README quick status](README.md), [Habitat catalog](../HABITAT_CATALOG.md), [Implementation progress](IMPLEMENTATION_PROGRESS.md), [Known issues](KNOWN_ISSUES.md).

**Open, non-blocking backlog added** (canonical in [BACKLOG.md](../BACKLOG.md)): **BL-0061** provisional spatial/seam/anchor warnings — preserve or art-direct, do not delete legitimate boundaries; **BL-0062** optional behavior POI tag gaps (flower in 8 new +5 pre-existing, rest in Clockwork/Crystal); **BL-0063** production connected-world roster still lists only four pre-existing habitats, new 36-tile evidence is staged-fixture only; **BL-0064** human art/Thai review and full packaged performance/soak matrix pending. Existing release blockers BL-0056..BL-0060 remain as recorded there; this branch did not sign, package, publish or merge anything to remote.

**Human visual approval: REQUIRED and not given.** All 13 gardens remain provisional candidates; Thai copy is unreviewed; no agent approval was recorded; `approved/` untouched.

**Remote push status:** none performed; no tag, publish, installer build or force push. Configured remote `origin` remains as before; publication only via the project's authorized lightweight policy in future, never push full local main history.
