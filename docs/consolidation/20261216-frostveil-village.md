# H05 Frostveil Village — local integration record (2026-12-16)

## Outcome

**Integrated locally as a provisional technical candidate; no human art approval and no public push.** Branch feat/habitat-05-frostveil-village in C:/Users/phcar/Dioramates-worktrees/frostveil-village, based on main237f58956c036852e005491ffe846515f1795691 (H04 integrated). Interrupted H05 foundation preserved as4da9cf09; implementation/assets/tests commit e19ec2a558417f022ca4d040e85c3f8ede88c352; evidence/docs/manifest follow-up is its child. Main advanced locally by fast-forward only to final verified H05 tip. H04 and all prior habitats/scenes/approved snapshots untouched.

## Delivered

- Sixth registered scene content/scenes/frostveil-village.json: exactly nine unique reusable tile types, levels [0,1,1,0,0,1,0,0,0],41 prop placements, one native resident Mallow (curlet peach, snow_plaza). Palette218(+22 OKLCH-checked), materials137(+19), objects90(+14 registrations including one owner display wrapper), tiles27(+9), snow seeds140 on dry cells only.
- Owner reuse: two frozen-dusted pines via frost_alpine_pine wrapper pointing at existing tree_v4.runtime.glb owner derivative, one unchanged hybrid_tree_frozen at yaw180. Zero generated replacement trees; raw/runtime owner assets unchanged.
- Thirteen original provisional winter GLBs under public/assets/environment/frostveil plus13 editable blends under assets/environment/frostveil and measured build report.116,300 tris/58,870 verts/3,701,116B. Interchange13/13 PASS0errors after corrected lantern exposure.
- Shared opt-in runtime: opening weatherStart through existing preview; opaque procedural pb-ice-v1 frozen lake render; new bounded HearthField with flames/embers/smoke/one shadowless point light. No fork, no new particle engine, no skating/gameplay. Tests tests/frostveil.test.ts6 + tests/frostveilRuntime.test.ts12. Legacy autumn seed allow-list extended only to declared H05 snow seeds; all H03 assertions intact.
- New trial techniques3 (alpine-snow-terrace-kit, matte-ceramic-frozen-lake, bounded-hearth-firelight); actual registered blender-interchange-qa use appended. No new validated claim or video-learning rerun. ADR0042. Reports/reports/frostveil/FROSTVEIL-REPORT.md, SKILL-AND-TECHNIQUE-TRACE.md, blender-qa, interchange-qa.json, studio-shots, desktop.

## Actual evidence

- npm run check final exit0: **67 test files/776 tests passed**, content0errors/40warnings (only2 H05 notices are inherited frozen-willow leaf-fall/snow-cap anchors), tsc/format/schemas/Bible56 blocks/skills65 verified. Generated pycache from actually running registered interchange script removed only from its scripts cache; no skill pin edited.
- npm run build exit0 (existing >1500kB chunk advisory only); npm run production:smoke exit0 **16/16 physics gates**.
- Studio final clean Chromium run ok:true27PNGs+supplemental footprintPNG=28,0 browser/WebGL errors/0failed requests. Actual snowDrawn160 every sample, surface mean snow.72942→.83432 over6 samples. Supplemental final-asset real click-walk deform0→.5342 (peak.82042), recovered.35948 after14.3s; marks1→16→17; whole field snow alpha10.6027→7.2016 (some new prints landed while old faded). All13 GLBs loaded200; asset/content stable.
- Actual Electron45.7 dev runtime on built dist,460×430DPR1, isolated staged profile,--no-sandbox workaround; **12 scenarios/14 results all exit0** with0 parsed errors/page-problem lines;13PNGs. Solo H05: High59.98fps/GPU7.331ms/383calls/1,154,082tris/1351.4MB; Medium59.99/6.619ms; Low30/2.161ms; +30 cap29.94; +15 cap14.93; real unfocused21.83 target22 then return59.63. First focus-cycle active54.97 below60, reported. Explicit full snow59.97fps GPU9.759ms surface snow.912. Dusk/night warm-hearth Desktop PNGs clean (no onboarding card) show hearth, cottage, igloo/lantern warmth in blue night. High primary PNG retains preexisting onboarding card overlay.
- Refreshed actual36-tile existing four-habitat world-lab context (excludes H05): High58.85fps/GPU10.999ms/1187.88 calls/3,400,194tris/2525.3MB; Medium58.82fps/1190.88 calls/3,389,218tris/11.295ms GPU; Low20.37fps/1140.67 calls/3,289,512tris; Low20.37fps target30/GPU73.329ms with4s outlier. World Low shortfall and High/Medium slightly below60 are disclosed. H05-inclusive36-tile world was not built/measured; prior and refreshed fixture is not represented as such.

## Performance and art honesty

Active H05 fps targets generally met, but versus prior H04 High reference (2.87ms CPU frame,2.687ms GPU) H05 High uses6.80ms/7.331ms and ~19% more triangles though fewer calls/working set slightly lower. Not an isolated A/B and not proof of production parity. Low2.161ms GPU is much healthier than High. All art provisional: rounded procedural cottage/igloo/cliff are chunkier than painted concept; pine plus willow visually dominate but placement was refined from actual screenshots to reveal landmarks. No human approval simulated. No installer/package/push created.

## Publication / manifest

npm run assets:manifest exit0 wrote publishing/asset-manifest.json SHA-256330f6a0594fe5e7c2e3ff9b2ca2c05ef890d294305f8548d19c857d5262fb3c1 for worktree state (6527 excluded files,3.92GiB), regenerated after new editable blends/GLBs and evidence. Primary-main normalization may be required after fast-forward (H04 precedent). repo:publish is dry-run only; no --push authorised or executed.

## Final local integration and publication audit

- Fast-forward merged task branch into primary local main:237f5895 → e19ec2a5 →0e4b51e7186836101a80bea1202fd7748b71b331. Then regenerated excluded-asset manifest against the restored primary checkout and committed normalization on main: **final local main51ae1048ab34bb76bd3b9ece8326714069937bf3, tree99b4a015dce9e8ff7275fccd913cefcdcf510b63**, working tree clean. Primary manifest SHA-2566fc6ed329a1562b6aa0663a7e124199ce6eb3a6bac316b5d06f29b8661a9d4bf (6599 excluded files/3.96GiB). Task branch remains at evidence commit0e4b51e7 and is integrated by ancestry.
- Final primary main npm run check exit0 **67 files/776 tests**, validate0errors/40warnings, npm run assets:verify exit0 **1696/1696 required selected valid**, optional4903/4903 present. Worktree build/smoke already exit0; no product files changed by docs-only normalization.
- npm run repo:publish dry-run on final clean main: **FAIL, nothing pushed/written**.1935 project files/206.63MiB (1936 with PUBLISH-SOURCE.json), **sole blocker** exceeds200MiB target by6.63MiB.0 forbidden paths,LFS,unclassified excluded; secret scan PASS0blockers,496 known-class PII warnings (local paths489,email7). Remote stays prior P6; no public snapshot/refs changed. Bring published payload under budget before any future owner-authorised publish.

## Preserved separate work

H06 Sunbloom was briefly requested then superseded by explicit return to H05 before delivery; its branch feat/habitat-06-sunbloom-desert at5651a7e5 retains only a WIP palette/material/schema checkpoint in C:/Users/phcar/Dioramates-worktrees/sunbloom-desert. It is preserved-only, not built/validated/integrated or claimed delivered. No stash was used.
