# Performance Evidence — R00/R01/R07 baseline plus continuation-02 bounded measurements

**Status: BL-0022 remains open; G09 is not qualified.** The R00/R01/R07 historical note below describes that earlier cycle. Continuation 02 added a fresh bounded suite of the then-integrated `dist/` (main `d70bfb2f`, aggregate SHA-256 `fe6015af…0162`): see [R08_FRESH_MEASUREMENTS.md](R08_FRESH_MEASUREMENTS.md). Those numbers apply only to that hashed artifact and are not reattributed to later rebuilds. No packaged executable, measured VRAM/power, adaptive-pressure recovery, full B01–B07 matrix or long soak was measured.

## Historical measured baseline located during R00

Prior reports (tracked) under [reports/world-scalability/](../../reports/world-scalability/), [reports/user-graphics/](../../reports/user-graphics/), [reports/spatial-integrity/](../../reports/spatial-integrity/) record real Electron measurements and limitations:
- 36-tile medium active overview: approximately 58.86 fps, 12.10 ms CPU frame, 11.64 ms GPU timer, ~1,189.9 draw calls, ~3.37M triangles, ~2.5 GB working set, ~471 MB JS-side GPU-resource estimate. Provisional targets ≤150 calls / ≤300k tris / 60 fps / ≤5 ms CPU / ≤10 ms GPU / ≤600 MB RAM / ≤256 MB estimate were mostly NOT met at that time.
- Prop geometry was the measured bottleneck (single-mesh props majority of counted tris/calls); adaptive LOD was visibility/shadow tier, not authored lower geometry.
- Eco/low tier and some frame-cap scenarios had shortfalls in earlier evidence; high@60 earlier reported 58.10 fps shortfall; power-saving/adaptive runs were partial.
- Earlier desktop evidence is Electron dev runtime on built dist/, not a packaged portable exe; only short stability/power runs, no multi-hour leak/soak or 8 h/24 h real play session.

## What this cycle actually measured

- npm run build exit 0; bundle advisory pre-existing (~5.76 MB performanceRuntime chunk).
- npm run check exit 0 (72 files/834 tests); npm run production:smoke physics 16/16; assets verify pass.
- Real Electron runs for R01/R07 were short UX/recovery captures at 460×430, 340×320, 260×240, 640×600 with 0 console/page errors. They did NOT measure FPS, CPU/GPU, RAM, VRAM or power; UI CSS/DOM changes are not claimed performance-optimized or benchmarked.
- No B01–B07 matrix, Low/Medium/High × 30/60 fore/unfocused/minimized, or economy-invariance FPS run was performed for this slice.

## Remaining work

BL-0022 tracks full R08 remeasurement on final candidate/packaged build, B01–B07, power/VRAM where supported or honestly unavailable, 15 min/1 h/3 h/8 h/24 h play and soak, geometry LOD/instancing/impostor evaluation without loss of charm, and owner trade-off acceptance. Prior targets are not waived or marked met.
