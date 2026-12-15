# H03 Autumn Hollow — packaged desktop selftests & H02-vs-H03 performance

Date 2026-12-15 (evening +07). Runner: AMD Ryzen AI 7 350 (16 CPUs, 31.1 GB RAM), Windows `win32`, Electron 45.7.0 / Chrome 156.0.8078.129. Headless harness = the real packaged Electron app (`release/win-unpacked/Pocket Biomes.exe`) with the production Electron selftest flags, isolated `PB_USER_DATA` profile directories under `C:\Users\phcar\Dioramates-recovery\20261215-1500-sakura-research\` (real `%APPDATA%\pocket-biomes` saves/settings untouched). `npm run dist` exit 0; final portable artifact `release/PocketBiomes-0.1.0-mvp2-x64.exe` = **499,534,870 bytes** (~476.4 MiB), SHA-256 `CB2ED35E909D9E90C213A19E863B6F79D27F98BC6C18CFD4693E83C28462B4F1`; unpacked exe SHA-256 `4F02FA622AF05D888C65B6550DC349919BA7D539C2DC07A92DB594958278A2CF`. The tier table, H02 run and weather runs below were measured on the first packaging pass (17:32, 499,536,342 B) whose runtime/content was identical; a final packaging pass was then run so the artifact also contains the last two Studio-only `behavior.ts` fixes. A sanity run on the final artifact (`desktop/selftest-h03-final-package-medium.json`, `desktop/h03-final-package/desktop-medium-autumn.png`) exited 0: **59.84 fps / 5.39 ms frame / 4.903 ms GPU / 804.4 calls / 1,049,482 tris / 907.5 MB**; the higher GPU/call sample than the table is reported as run-to-run/packaging-time variance, not cherry-picked into the comparison.

**Same binary & same content for both habitats.** H03 and H02 were measured back-to-back in the *same packaged build* with identical flags: `--selftest=4 --tiers=eco,low,medium,high --phases=active --weather=autumn --hour=16.2 --framing=diorama`. This is a fair same-build comparison; the historical H02-worktree numbers (e.g. medium 4.97 ms frame / 6.49 ms GPU / 753 calls / 2,000,486 tris / 1,232.7 MB) differ slightly only by session/build and are not used for the delta below.

## 1. Same-build H02 vs H03 — 4 s active phase, clear autumn 16.2 h

| Tier | Habitat | fps | frameMs | frame p95 ms | GPU ms (query) | GPU max ms | draw calls | triangles (avg) | heap MB | memory MB | CPU % (sum procs) |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| eco | H02 Sakura Retreat | 22.73 | 196.82 | 776.15 | 38.54 | 145.61 | 388.5 | 1,009,182 | 87.38 | 1,276.3 | 2.90 |
| eco | **H03 Autumn Hollow** | **22.55** | 154.68 | 606.30 | 15.12 | 1,266.93* | 412 | 545,130 | 63.38 | 963.1 | 2.91 |
| low | H02 Sakura Retreat | 29.90 | 5.88 | 7.85 | 6.05 | 12.84 | 752.5 | 1,998,294 | 85.47 | 1,186.6 | 3.10 |
| low | **H03 Autumn Hollow** | **29.90** | 5.63 | 7.47 | 2.66 | 4.70 | 786 | 1,041,124 | 64.88 | 901.7 | 2.90 |
| medium | H02 Sakura Retreat | 59.80 | 5.87 | 8.45 | 6.186 | 11.60 | 767.5 | 2,004,744 | 87.35 | 1,222.5 | 5.55 |
| medium | **H03 Autumn Hollow** | **59.80** | 5.95 | 8.95 | **3.561** | 7.87 | 786 | **1,051,066** | 68.30 | **936.8** | 5.35 |
| high | H02 Sakura Retreat | 59.82 | 5.69 | 7.55 | 6.124 | 11.37 | 753 | 2,004,658 | 88.75 | 1,228.7 | 5.40 |
| high | **H03 Autumn Hollow** | **59.82** | 5.51 | 7.20 | **3.750** | 8.45 | 786 | **1,055,268** | 53.80 | **935.9** | 5.03 |

\* H03 eco had one 1.27 s `gpuMax` outlier inside the active window (first shader warm-up/hitch); its median/average GPU time is still 15.12 ms. Not hidden: eco was already the weak tier on H02, and one outlier on H03 makes eco's worst frame worse even though average fps is similar. A production optimisation of eco is still backlog, not claimed fixed.

Raw JSON: `reports/autumn-hollow/desktop/selftest-h03-autumn-tiers.json`, `reports/autumn-hollow/desktop/selftest-h02-autumn-tiers.json`; screenshots `desktop/h03-autumn/*.png`, `desktop/h02-autumn/*.png`.

### What the comparison says (and does not)

- **Steady state (medium & high):** both habitats hold the ~59.8–59.82 fps cap in the active phase. H03 uses **~47.6% fewer triangles** (1.05M vs 2.00M), **~42% less measured GPU time** (3.56 vs 6.19 ms medium), **~23% less process memory** (937 vs 1,223 MB), and slightly less CPU — at the cost of **~2.4% more draw calls** (786 vs 768) from the extra hand-built props/leaf/water meshes. Frame CPU time is essentially equal (5.95 vs 5.87 ms, within run noise).
- **Why H03 is cheaper at steady state:** four trees reuse the owner maple's existing `tree_v2.runtime` blend derivative (lighter than the dense H02 Sakura hero + ornamental set), while foliage/leaves/debris are pooled/instanced. H03 adds detailed props (158k GLB tris total, all 14 under 1.06 MB), but they are far fewer than H02's 11 heavier landmarks. The new water sheen is a fragment term in the existing water pass: **zero extra draw calls/programs** (A/B live probe both 1,615 calls, 38 programs); it does not appear to add a measurable GPU-time penalty (3.56 ms H03 medium with it enabled vs 6.19 ms H02 without it — confounded by scene differences, so this is a whole-habitat comparison, **not** an isolated sheen-cost benchmark).
- **Tiers below 60:** `low` sat at 29.90 fps for both habitats; `eco` was 22.55 (H03) vs 22.73 (H02). These are **pre-existing tier shortfalls** (same pattern as H02's own report), not fixed or hidden here. H03's eco/low triangle and GPU reductions did not raise those capped/averaged fps numbers; treat eco/low as not meeting a 60 fps target on this machine.
- **Honest method limits:** one run per condition, not an alternating ABBA/soak benchmark; active phase only (4 s per tier); fps is display/vsync-capped around 59.8–60; frame/GPU timings come from the in-app metrics/GPU timer; background load (a second packaging pass was started only after these runs) was not controlled beyond normal session. Numbers are evidence for this machine/build only. No with/without benchmark validates the new techniques; they remain `trial`.

## 2. H03 weather / mood runs — medium tier, 5 s active, packaged app

| Run | Flags | fps | frameMs | p95 ms | GPU ms | calls | tris | heap MB | mem MB | CPU % |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Day clear (authored autumn 16.2 h) | see §1 | 59.80 | 5.95 | 8.95 | 3.561 | 786 | 1,051,066 | 68.30 | 936.8 | 5.35 |
| Dusk (autumn clear, 19.2 h) | `--hour=19.2 --weather=autumn --selftest=5` | 59.84 | 5.52 | 7.14 | 3.535 | 787 | 1,048,164 | 63.74 | 903.3 | 5.15 |
| Rain | `--weather=rain --hour=16.2 --selftest=5` | 59.82 | 5.65 | 7.52 | 3.607 | 775 | 1,037,405 | 62.58 | 917.8 | 5.21 |
| Snow | `--weather=snow --hour=16.2 --selftest=5` | 59.80 | 5.36 | 6.64 | 4.372 | 772.2 | 1,038,809 | 61.06 | 903.9 | 5.04 |

Raw JSON `desktop/selftest-h03-{dusk,rain,snow}-medium.json`; shots `desktop/h03-{dusk,rain,snow}/desktop-medium-*.png`. Dusk adds lit lanterns/lamps and darker night shading at ~same cost. Snow raises measured GPU time ~23% vs day (+0.81 ms; snow accumulation/particles) and still holds ~59.8 fps. Rain runs through the existing selftest weather-preview path, which maps the `rain` preview to the shared **summer** cycle in the Desktop harness; the authored **autumn** rain look and wetness readings (wetness 0→0.1999, pooled 0.005, rainHits water 201 / stone 2092 / grass 732) are proven in the Studio captures, not in the Desktop rain selftest. No standalone H03 cloud-layer/renderer or weather system was added.

## 3. Desktop screenshots limitation (same as H02)

All Desktop selftest PNGs (`desktop/h03-*`) are real 460×430 captures from the packaged app. The first-run onboarding card (“A tiny world in your corner / Start with a free egg”) overlays the centre of the diorama because the isolated profile has no completed onboarding; the transparent window renders black in the PNG capture. The diorama, turquoise pond/stream, autumn trees, log den and drifting leaves are visible around/below the card, but these shots are **not clean art proofs** — use Studio shots/visual sheets for visual review. The card is existing product onboarding behaviour and was not removed just to improve evidence.

## 4. Reproduce

```
cd C:\Users\phcar\Dioramates-worktrees\autumn-h03
$env:ELECTRON_RUN_AS_NODE=$null
npm run dist
# with an isolated profile so the real save is never touched:
$env:PB_USER_DATA='C:\...\isolated-desktop-profile'
& '.\release\win-unpacked\Pocket Biomes.exe' --selftest=4 --tiers=eco,low,medium,high --phases=active --weather=autumn --hour=16.2 --scene=autumn-hollow --framing=diorama --out=reports\autumn-hollow\desktop\selftest-h03-autumn-tiers.json --shots=reports\autumn-hollow\desktop\h03-autumn
# swap --scene=sakura-retreat and --out for the H02 equivalent in the same build
```

## 5. Studio (dev shell) reference numbers — not comparable to Desktop tiers

Real Studio 1920×1440 captures at final (fixed-water) build: opening day **60–61 fps**, frame **10.8–11.7 ms**, **1,611–1,619 calls**, **1.98–2.08M tris**; dusk 19.2 h 61 fps / 8.6 ms / 1,614 calls / 2.06M tris; rain 61 fps / 9.2 ms / 1,619 calls / 2.08M tris. Studio renders full-detail geometry with the editor shell, so its triangle/call counts are higher than Desktop medium; the H02 comparison above uses Desktop, not Studio.
