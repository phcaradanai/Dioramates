# P03.1 Scene C — snow materials, footprints, Curlet coat: DIAGNOSIS (before any edit)

Setup: working tree before my edits (built to `reports/tmp/p03_1/C/app-before`), Electron 460x430, tier medium, winter,
hour 10.5, diorama camera 45/33/zoom 1 (re-snapped before every frame), snow 0.95 via `world.setWeatherPreview`, real time
(`surfaceSpeed` 1). Driver = `reports/tmp/p03_1/C/{lib,diag,stage}.mjs` (weather/season/hour/camera/agent-pause controls only;
no fake contacts or timers). Raw frames+JSON: `reports/p03_1/C/before/`. Scale at this camera: ~32 px/m on the ground plane, Curlet
0.52 m tall = 19 px tall / ~28 px wide.

## Measured numbers (BEFORE)

| Question | Measurement | Verdict |
|---|---|---|
| Ground coverage reached | `mantle` 0.09 @3 s, 1.00 @27 s; snow cells 83/140 @3 s, 95 @9 s, 100 @27 s. Tile flats become (220,232,235) vs dry (243,225,198)/(163,220,125) | coverage is reached; it is **not** the limiter on flat ground |
| Luma delta vs dry, dry-green pixel mask (30 739 px) | dL = +0.3 (9 s), +2.2 (27 s), +4.5 (42 s); saturation 0.454 → 0.31 | ground is a **desaturating pale-blue tint**, flat: no lit-top / shaded-side separation (single `uSnowTint*0.92`) |
| Vegetation under snow | of 30 122 dry saturated-green px, 62.6 % still green @9 s, 55.1 % @27 s; grass tufts (`grass_tuft_a/b`) are not `PB_WEATHER`/`snowCatch` at all | **grass stays 100 % green**; nothing carries snow |
| Prop tops (ROI 32x28, % px changed >16/255, mean luma delta @27 s) | bush_round 7.9 % / 12.3 % (+4.4 / +0.5); log_mossy dL −19 (it *darkens*: overcast, no snow); rock_cluster 41 %/65 % (+14/+8) | bushes/log read as snowless; only rocks catch |
| Log + trunk | log/trunk stand inside the cherry crown's `uFoliageSnow` rect. The shader replaces the mantle with the crown's own `thickness` for every fragment inside that rect, whatever its height, so trunk, roots and log (below `crownBase`) get the crown's tiny load | **proven cause for log/trunk never whitening** |
| Cap formula | `cap = cover * smoothstep(0.52,0.94,up)`: a curved log/bush/grass blade only has `up>0.52` on a thin band; no noisy progressive threshold, no height weighting | caps are thin and hard-edged |
| Footprint glyph size | marks `radius` 0.051–0.070 m for steps (0.24–0.30 m for landings/rest); `snowTrackRadius` compresses >0.075 m, `trackScale` (2.0) is **not** applied to snow → ~1.6–2.1 px radius = **4 px diameter** | far below readable |
| Footprint depth/rim | pit colour = `stone_dark` lerped 0.58 to snow tint, opacity `edge*0.52`, `floorShade` 0.79–1.0 → centre pixel (201,218,223) vs surrounding snow (220,232,235) = ~7 % luma darker; rim colour `mix(vColor,tint,0.48)` at opacity 0.12 = invisible; no displaced mound | **no readable depression, no bright rim, no mound** |
| Footprint trail ROI (t=0, 5, 15 s, snowing) | 13 foot marks (r 0.064–0.070 m) + landing rings; trail ROI shows only faint grey smudges under tufts; ground in the trail ROI mean abs diff vs same ROI without marks ≈ 2/255 | invisible |
| Persistence/refill | alpha 0.24–1.0 at 27 s, `trackLife` 48 s; after snow stop marks stay (120-mark cap reached by 59 s) | persistence OK once glyph is legible |
| Grounded-only | `src/world/agent.ts emitContacts()` returns when `!physical.grounded`; every contact needs `ground.supportAt()` and `SurfaceState.contact` rejects `|y-cell.y| > layerBand` (0.125). Poll log (138 changes): 114 mark-count increments, **0 with grounded=false** | already correct, will be re-verified in AFTER |
| Curlet coat, stationary (paused in place, snow 0.95) | coat load `snow/head` = 0.053/0.027 @2 s, 0.166/0.090 @5 s, 0.317/0.174 @9 s, 0.505/0.278 @14 s, 0.81/0.45 @22 s, 1.0/0.55 @34 s. ROI frames (x5): nothing @5 s, a faint grey haze @9 s, a clear cap only from 14 s on, still a grey-blue plate with a hard lower edge @34 s | visible only after ≥14 s of standing still; 2–9 s ≈ invisible |
| Curlet coat, walking | `snow` 0.09–0.15 (head 0.05–0.08) at 18–27 s while it moves (powder sheds it), drops to 0 by 42 s | cap threshold line (0.12–0.87 at load<0.15) = **zero** visible coat in normal play |
| Powder spawn | shake/powder events spawn at `a.pos + (0, 0.55–0.7*height, 0)` ± offset behind the body, not on the coat surface; flakes are 2–4 px specks (sphere r 0.035 m x1.5); 72-particle pool, life 1.4 s | burst appears at the flank, not from the head/back cap |

## Root causes (all proven by the numbers above)

1. Footprints: glyph radius ~2 px and pit contrast ~7 %, rim opacity 0.12, no mound → below perception at 460x430.
2. Props/vegetation: grass tufts have no snow shading; the thin `smoothstep(0.52,0.94,up)` cap only catches near-horizontal faces; the
   crown snow override replaces the mantle under the tree (trunk, log); bush load follows the shaken-off plant load.
3. Snow colour has no lit/shaded separation: single flat albedo.
4. Curlet coat: `crSnowLine` 0.12–0.87 vs real loads 0.05–0.3 → cap ≈ 0 during normal play; hard `smoothstep` width, no lit-top tint.
5. Powder: spawn point not on the coat; particles 2–4 px; pool small.

Artifacts: `reports/p03_1/C/before/` (diag frames, stage frames, ROI sheets).
