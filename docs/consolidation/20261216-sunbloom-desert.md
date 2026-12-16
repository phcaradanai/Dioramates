# H06 Sunbloom Desert — local integration record (2026-12-16)

## Outcome

Provisional technical candidate integrated locally; art not human-approved and no public push. Task branch feat/habitat-06-sunbloom-desert in C:/Users/phcar/Dioramates-worktrees/sunbloom-desert, restarted from latest local main62163a6010bb8cb0f4b738e9f36a6ada99ee45ff which already contains completed H05. Preserved old desert WIP branch renamed wip/habitat-06-sunbloom-foundation@5651a7e5; its palette/material work reapplied cleanly on a fresh task branch rather than merging stale base. Implementation/assets commit and final evidence/docs/manifest follow-up recorded below; primary main fast-forwarded only after verified gates.

## Delivered

- Seventh registered habitat content/scenes/sunbloom-desert.json: nine unique reusable sand tile types row-major; levels[0,1,1,1,0,0,0,0,0];43 placed props; native resident Saffron(curlet butter) at sun_plaza. Palette248(+30 OKLCH within limits), materials164(+27), objects106(+16 registrations incl15 original authored +1 owner display), tiles36(+9), seven habitat scenes. No H06 snow seeds.
- World regions: A1 Sunbloom Grove(owner flowering saguaro sentinels + authored low cacti/blooms), A2 Sandstone Canyon(level+1 tiered terracotta/peach strata), A3 Sun Temple(level+1 sunburst architecture + swaying banners + amber doorway), B1 Golden Dunes(level+1 asymmetric ripple-shaped overlays), B2 Sun Plaza(open geometric sun mosaic/columns/pavers), B3 Hidden Oasis(secondary turquoise pond/caustics/fish/reeds/rocks), C1 Succulent Garden, C2 Fossil Excavation(ivory ribcage+skull+artifacts), C3 Nomad Retreat(adobe+amber doorway+ivory/coral cloth canopy+rug+pottery).
- Owner reuse: ONLY two unchanged Flowering Saguaro runtime mesh instances at A1.w/.ne scales.92/.94 via clean H06 sun_saguaro display registration; mesh/materials/raw untouched; collider fitted to actual trunk radius.20m,height1.2m to keep one nav component. Broadleaf and palm trialled in actual Studio, removed because unchanged crowns occluded canyon/temple/oasis. No generated replacements; missing scale-appropriate owner canopy/oasis palm is disclosed.
- 15 original provisional desert GLBs under public/assets/environment/sunbloom +15 editable blends under assets/environment/sunbloom + measured props report:203,692tri/102,858verts/6,339,948B(6.046MiB). Clean interchange15/15 PASS0errors. Builder tools/assets/build_sunbloom_props.py self-contained/readable/rerunnable.
- Shared opt-in runtime: new bounded src/render/windSand.ts optional WindSand pool(max160 grains/20tri each,one opaque InstancedMesh), H06 density36, dry-land terrain-following deterministic lanes shared wind/gust/adaptive/overview hide/diagnostics/dispose; existing footfall microdust reused. Dry-sand deform/soil-mark fade multiplier1+min(1,|wind|/.2)*.6 only when wet<.15/snowPack<.12. Existing shared vertex sway whitelists cloth only on retreat/temple. Existing water caustics/reflection/marine reused for oasis. No fork/new physics/no separate footprint architecture/no cloth physics.
- Three new trial techniques: sunbloom-desert-geology-kit,wind-driven-sand-field,wind-scoured-dry-sand-footprints; library45,validated remains5. Registered blender-interchange-qa actual fourth use recorded. ADR0043. Full report reports/sunbloom/SUNBLOOM-REPORT.md and SKILL-AND-TECHNIQUE-TRACE.md.

## Gates and actual evidence

- npm run check final exit0 **69 files/791 tests passed**, tsc exit0, format canonical,schemas up to date,Bible56 blocks/18 chapters,skills65 verified. Validator0errors/40warnings total; none belong to H06 (all residual inherited earlier habitats). No tests relaxed.
- npm run build exit0 (existing >1500kB chunk advisory); npm run production:smoke exit0 **16/16 physics gates**. npm run assets:manifest worktree exit0 SHA256c40caaef26ee67d4ad431e0559f0665e739cc8cb180f2bf0d2cff5ba5e3059c9 (6599excluded/3.96GiB), primary normalization/verify below.
- tests/sunbloom.test.ts6 + tests/sunbloomRuntime.test.ts9 green. Real tick-driven Curlet climb Sun Plaza→Golden Dunes y.25 peak>.23, zero water/static collisions; A* temple approach exists to raised observer outside solid sanctuary; all9 solo/rotations validate;1nav component; GLBs per-file material/attribute budgets pass.
- Real Studio final clean run tools/evidence/sunbloom-studio.mjs isolated Chromium port5197 on frozen content: **ok:true,27PNG,0browser/WebGL errors,0failed requests**, assets/content stable. Opening clear summer16.385h,night0,temp25.74,surface snow0,windSand36/a36,water pb-water-v5 healthy caustics. Sampled info.stats62.72fps/9.55ms/frame641calls/1,323,642tris,43props,9tiles,419 walkable.
- Studio wind pair golden_dunes: stationary probe delta1.007s,36 grains both, whole-frame163,650pixels>4/255=5.92%,meanabs2.2019. Sparse gold specks actually visible. Whole-frame not isolated sand optical flow. Fabric pairs also differ: temple239,309px=8.66% over1.469s; retreat258,111px=9.34% over1.623s; both use whitelisted cloth materials in shared sway vertex path. Whole-frame includes ambient/other motion; not cloth-only proof or cloth-physics claim. Existing sway lacks independent adaptive damping disclosed.
- Studio rain preview effective.698, wetness0→.1534, no standing pooled water reported; water healthy/caustics animated. Evening18.6h night.0407,dusk19.4h night.5093 captured warm glows.
- Focused footprint supplement on final assets ok:true/0errors with sunbloom-footprints.png: real contact walk on dry sand soil marks0→3 at capture→peak10, alpha sum2.5313→6.9893→4.1386 after15.515s calm clear; deformation mean0→.00478 at capture→peak.010644→final0/0/0 fully recovered; maxcell.66574. Main optional footprint step missed sampled cell and remains honestly not-captured; supplement tracks aggregate footfalls because live path crossed neighbouring cells. Bounded painted marks/scalar deform not displaced sand.
- Actual Desktop final clean rerun after rebuilt dist(mtime01:27:40.680Z),12scenarios/14results all exit0/errors0/pageProblems0, raw01:28:11–01:32:57Z. Scene/object hashes stable f3a6c8f5/1611e2d1; runtimeChangedFiles[], only non-runtime metadata skills/techniques edited by lead during run. Electron45.7 dev runtime on built dist460×430DPR1 --no-sandbox isolated staging, synthetic onboarding-done profile for clean PNGs, not packaged exe. Earlier overlapping invalid runs fully overwritten and not used.

| H06 Desktop solo | target | FPS | CPU frame ms | GPU ms | Calls | Tris | WS MB |
|---|---:|---:|---:|---:|---:|---:|---:|
| High active |60|59.95|5.31|4.896|496|1,179,198|1107.1|
| Medium active |60|59.96|5.70|4.348|496|1,178,878|1067.9|
| Low active |30|29.98|4.74|2.868|309|651,666|1066.3|
| High user cap30 |30|29.94|6.07|5.198|496|1,179,198|1109.0|
| Medium user cap15 |15|14.94|5.18|4.235|496|1,178,878|1067.1|
| High focus cycle active→unfocused→active |60/22/60|59.60/21.63/59.63|5.35/6.03/4.90|4.886/6.86/4.378|496|1,179,198|1107.4/1204/1165.4|
| High dusk |60|59.96|5.45|4.328|497|1,179,198|1094.8|
| High night |60|59.96|5.20|4.755|481.13|1,174,622|1094.0|
| High explicit rain |60|59.98|5.77|4.344|479|1,183,582|1128.2|

- Refreshed existing four-habitat36-tile world-lab clear(excludes H06): High59.36fps/frame15.05/GPU10.511/calls1206.5/tris3,418,014/WS2568.3; Medium59.97/11.86/10.941/1203.75/3,393,982/2528.3; Low29.69/15.99/12.159/1140.63/3,296,296/2543.3. Near targets, shorter samples not long-soak. H06-inclusive world not available in hardwired fixture; not claimed measured.
- Performance honesty: H06 High improves over immediate H05 High CPUframe6.80→5.31,GPU7.331→4.896,WS1351.4→1107.1 though calls383→496,tris1,154,082→1,179,198. Against older H04 reference frame2.87/GPU2.687/calls416/tris968,478 H06 still heavier CPU/GPU/calls/tris; different runs not isolated A/B,no parity claim. Dusk/night actual widget clean PNG inspected: cool violet blue night with amber temple/adobe doorways,warm retreat,turquoise darkened oasis,two saguaros. Rain/world-lab PNGs carry known onboarding overlay; wind grains too small to individually attest in Desktop PNG (Studio proves allocation/motion). No human approval/push.

## Final local integration and publication audit

- Task delivery commit **6ee4c47d091445e695a322e9780641ffc7fa0cfb** (140 files changed,45,174 insertions incl evidence/docs) fast-forwarded primary local main62163a60→6ee4c47d. Regenerated excluded-asset manifest on primary restored checkout and committed normalization: **main8916e1f44cc01c0c43d56bcfb058b4e384a5ddd7**, tree577bf0e08af186ee114e4f74328177acb6aa9807, clean. Primary manifest SHA-25638808ef9ec6ed227408dd8bfa273bd2fc1d4774fe5dc84c9bf8e1901d137be1d (6687excluded/4.00GiB). Product files unchanged by normalization.
- Final primary main npm run check exit0 **69 files/791 tests**, validator0errors/40warnings none H06,Bible56 blocks. npm run assets:verify exit0 **1720/1720 required selected valid**, optional4967/4967 present. Worktree build/smoke exit0 before integration; no product code changed after.
- npm run repo:publish dry-run on final clean main: **FAIL, nothing pushed/written**.1963 project files/213.14MiB (1964 with PUBLISH-SOURCE.json), **sole blocker** exceeds200MiB target by13.14MiB.0 forbidden paths/LFS/unclassified excluded; secret scan PASS0blockers,501 known-class PII warnings(local paths494,email7). Remote remains prior P6; no snapshot/refs changed. Must reduce published payload before any future owner-authorised publishing.

## Publication

Final primary verification and dry-run recorded after fast-forward. No push authorised. See RECOVERY register for preserved old branch/checkpoints. No stash/installer/third-party assets/services used. All delivered source/assets/reports are tracked in task branch commits; recovery logs noncanonical.
