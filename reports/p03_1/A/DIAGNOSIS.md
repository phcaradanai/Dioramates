# Scene A diagnosis: why the grass-bend trail is invisible at 460x430

Measured in-engine (real desktop app, 460x430 CSS px, dpr 1, medium tier, clear summer, clock 10.5, rig 45/33,
diorama framing, seed shipped). Evidence: `reports/p03_1/A/diag/diagnosis.json`, frames `diag/stand.png`,
`diag/later.png`. Driver: `reports/tmp/p03_1/diag.mjs` (documented world controls only: weather/season/clock/rig;
no creature forcing, no runtime patching).

## 1. Viewport scale (battery 1)

| Quantity | Value |
|---|---|
| Canvas | 460x430 CSS px = 460x430 device px (dpr 1) |
| Camera | fov 24, dist 23.22 m, pos (15.77, 12.65, 15.77) |
| px per metre at Curlet | +x: 31.36 px, +z: 39.3 px screen-dist, +y: 38.4 px |
| Curlet | 0.518 m tall -> 20 px tall on screen; body ~0.3 m wide -> ~12 px |

A metre of grass is ~31-39 px. Anything below ~0.5 px of motion is invisible at this scale.

## 2. Grass geometry, height, density (battery 2)

| Quantity | Value |
|---|---|
| Tufts (medium tier, whole diorama) | 661 (single InstancedMesh, 192 tris/tuft, 104 verts/blade batch) |
| Authored blade tip | maxY 0.1485 m (15 cm); tallest authored blade `h: 0.15` in `src/render/scatter.ts` |
| World tuft heights | min 0.093, median 0.160, max 0.248 m |
| Tuft height on screen | median 6.1 px, tallest 9.5 px; blade width 0.02 m = 0.6 px |
| Density within 1.5 m of Curlet | 153 tufts = 21.6 /m2 |
| Tufts inside the pushed disc (r 0.55) | 32 (33.7 /m2), i.e. 4 blades x 32 = ~128 blade-columns total |

## 3. Bend field at the standing pusher (battery 3)

Radial profile of |bend| around idle Curlet (strength scaled 0.35 for speed ~0):

| d from agent | 0.05-0.35 m | 0.4-0.5 m | >= 0.55 m |
|---|---|---|---|
| \|bend\| | 0.39-0.60 | **0.132** | **0** |

The 0.60 core is **under Curlet's body (occluded)**. The only grass a viewer can see bent is the 0.4-0.5 m ring,
at bend 0.132, and nothing at all beyond 0.55 m.

## 4. Bend displacement and shading at the visible ring (battery 7)

Tip displacement for a 15 cm blade at the ring, gain 1.9, sink 0.6 (current `uBendLook`):

| Probe (0.55 m ring) | bend | lateral tip offset | screen displacement |
|---|---|---|---|
| N / E / S / W ring | 0.006-0.007 | 0.002 m | **0.07 px** |
| ring at 0.4-0.5 m (max) | 0.132 | 0.038 m | **1.4 px** |

Sink (height loss) at the ring: 0.6 x 0.132 x 0.15 = 0.012 m = **0.45 px**. Shading: the shader has **no bend
shading term at all** (`vPbBendMag` does not exist; `uBendLook.z` only gates the offset on/off), so a flattened
wedge is the same colour as upright grass.

## 5. Ambient wind motion (battery 4, analytic from live uniforms + formula in `materials.ts`)

`uWind.z` = 0.0202 (calm), gust amplitude 0.042; grass class gain = **1**, flutter = **1**:
tip offset for a 15 cm blade = 0.0031 m calm / 0.0044 m gust peak = **0.11-0.16 px**. Untouched grass is
static on screen. Tree class is also gain 1 -> 3D tree crowns sway 0.005 m = **0.2 px**; impostors likewise.
The class table in `content/environment.json` was authored for a scale where 1 px ~ 0.5 mm, not 1/35 m.

Measured pixel motion over 300 ms (battery 6, 60x60 px ROIs): wake ROI mean abs diff 2.0 with 3.4% of pixels
moved >12/255 - that motion is Curlet's idle breathing animation, not grass (Curlet fills the ROI centre);
untouched ROI 0.39 mean, 0.3% moved. Grass contributes ~0 in both.

## 6. Recovery (battery 5 + spring math)

`k=22, c=4.2` -> omega 4.69 rad/s, zeta 0.45, envelope decay rate c/2 = 2.1 /s, **half-life 0.33 s**; no hold.
Engine log of the probe cell after Curlet walked away: mag <= 0.0223 already when logging started, 0.004 at
1 s, 0 at 1.5 s. Any bend that did register would be ~95% gone within 1 s - no persistent trail is possible.

## 7. Direction vs camera (battery 1)

Wind dir 60 deg, camera yaw 45 deg: +x projects 31.4 px/m laterally, +z 39.3 px/m screen-dist - radial bend
is NOT foreshortened away at this rig; lateral displacement projects well. Foreshortening is not a cause.

## Root causes, ranked

1. **Amplitude**: the visible ring bends at 0.132 -> 1.4 px; the 12+ px the task needs is ~9x away. The strong
   bend (0.6) is hidden under the creature.
2. **No shading response**: bent grass is pixel-identical in colour; even a large wedge would be colour-flat.
3. **Sink too small** (0.45 px height loss) - no flattened silhouette.
4. **Blades too short** (6 px tufts): a 12 px displacement needs blades that are 10+ px tall (>= 25-30 cm).
5. **Recovery too fast** (half-life 0.33 s, no hold): no trail persistence even if visible.
6. **Wind class gains are ~40x too small** for this px/m: ambient grass sway 0.11 px, tree crowns 0.2 px -
   "untouched grass moves with ambient wind" is currently false; grass and trees also share gain 1, so no
   distinct response exists.
7. **Sparse blade columns** (128 in the whole pushed disc) - a parted wedge has little to part.

## Fix plan (levers chosen from these numbers only)

- `content/environment.json`: `grass.spring` k 22->15, c 4.2->5.6 (zeta 0.72, one small overshoot, settles
  ~1.9 s), new `holdS 0.6` + `holdRate 0.22` (bend persists ~0.8-1 s, then smooth ~1.4 s return);
  `pushRadius` 0.55->0.72, `pushStrength` 0.7->0.5 (kernel equilibrium |bend| ~ S*fall: walking ring 0.5 m ->
  ~0.23, core ~0.5); `spring.gain` 1.9->2.3, `sink` 0.6->0.85; new `grass.look {shade 1.7, crush 0.38,
  sheen 0.05}`; wind classes: grass gain 1->4 (calm ~2 px, gust ~6 px tip sway), tree gain 1->13 with flutter 5,
  lag 0.35, jitter 0.25 (crowns 1-8 px), grass lag 0.5, jitter 0.6.
- `src/core/bendField.ts`: hold timer per cell (age since last pusher touch; k scaled by holdRate while held).
- `src/render/scatter.ts`: blade table 4 -> 6 blades, authored tip 15 -> 30 cm (tallest), sway normalised to
  0.30; flowers: speed 1.1 -> 0.82 (blended tree-class timing, ~40% slower than grass) and capped sway weight
  0.36 (stiffer heads: gust nod ~2 px, no flattening).
- `src/render/materials.ts`: new `vPbBendMag` varying + PB_GROUND bend shade block: root crush up to 38%
  darker, bent-tip sheen +5%; wired from `grass.look` via new `uBendTint` uniform (`src/world/world.ts`
  applyBend).
- Water / rain / snow / leaves / creatureWeather: untouched; distinctness measured, not asserted.

Expected visible result at 460x430: corridor core tip displacement ~12.6 px lateral + 4.9 px sink with 32%
root darkening; ring 6-7 px; ambient calm ~2 px shimmer, gust fronts ~6 px sweeps; trees crown-sway 1-8 px on
the same wind direction at a slower frequency; flowers nod at 0.8x grass frequency with stiffer heads.
