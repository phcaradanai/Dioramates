# M05 · Forest composition

**Recommend Wild bank for human review.** The pine pair reads as one raised mass; the lower sakura answers it across an open middle. The log and pond give Curlet an activity area in the foreground, not behind a trunk. At 225° the pond is farther away but still visible between the tree masses. At the native follow framing the log, water, and Curlet fit together without relying on foliage cutaway in the captured frame.

- **Golden reach:** the west-side stepping stones and turn are the strongest leading line; the pink crown marks the destination at 45°. At 225° the paired pine crowns hide the pond.
- **Twin banks:** the paired silhouettes frame the central pond cleanly at 45°. The middle sakura competes with the focal point; its trunk still overlaps the pond from behind and partially hides Curlet in the native shot. The first blockout's raised banks pinched the north crossing in an actual walk despite a connected grid. The final level banks pass that crossing.
- **Original glade:** retained as the active layout. The reverse direction shows why the original's six trees are too much for this footprint; even with cutaway, the pond and clearing disappear behind them.

All proposals reuse the same 6 × 6 m footprint and comparable inventory: nine tiles, 21 placed props, two pines and one sakura each. No models, scales, materials, lighting, gameplay, weather, or save formats changed. The candidate records are pending, not approved.

## Review in the game

Open **Scene & Tiles → Forest compositions**. Switch layouts to get a before image beside the live scene. Use the existing map/slot controls to edit and rotate, and **Mirror angle** to check the opposite view. Guides, navigation, colliders, and ink silhouette are optional; use **Present** for a clean view. **Save** publishes the selected arrangement to the desktop preview; switching before saving only changes Studio. **Review** contains the three `M05 Forest` proposals with noon, reverse, golden-hour, and night captures.

- [Matched scene views](forest-views.png) — actual renderer, 45° and 225° at authored noon, 460 × 430 per panel.
- [Native desktop](desktop.png) — Electron's medium tier and default creature-follow framing, clear weather, 460 × 430. These are autonomous poses, not matched animation frames.
- [Blender blockouts](massing.png) — the same metric prop envelopes and one matched lens; deliberate proxies, not candidate renders.
- [Runtime proof](runtime-proof.json) — sampled routes, collider contacts, viewport and renderer metrics. Route trace entries are `[tick, x, y, z, grounded]`.

## Physical witness

Each deterministic walk starts on the log tile and ends on the dry pond bank using production `PocketWorld`, navigation and the M04 capsule. Zero sampled water entries or solid intersections; all four routes finish grounded within 5 cm of goal. The tests also resolve all layouts against the real tile and object definitions, check activity anchors, and verify a legal tile rotation and rearrangement survive switching layouts.

| Layout | Walkable cells | Tiles crossed/visited | Simulated walk | Distinct step colliders |
|---|---:|---:|---:|---:|
| Original glade | 340 | 4 | 11.25 s | 7 |
| Golden reach | 396 | 4 | 10.77 s | 8 |
| Twin banks | 424 | 2 | 5.30 s | 5 |
| Wild bank | 347 | 2 | 6.88 s | 5 |

## Reproduce

- `npm run production:massing` — Blender 5.3 headless; editable `massing.blend`, closed non-degenerate proxies, four renders under `reports/tmp/m05/massing/`.
- `npm run production:compositions` — actual Studio selection, side-by-side comparison, guide switching, save/reload and four in-game routes; actual desktop page at 460 × 430. Temporary content only. Explicit reload recovered a nonfatal Studio HMR warning; the saved layouts and routes passed.
- `npm run production:composition-desktop` — production build and four sandboxed native Electron windows. One short medium-tier sample per layout: 212–234 draw calls for the candidates, versus 262 for original. Smoke readings, not a performance or soak claim.
- Typecheck, canonical content validation/format, schema/Bible sync and 64 skill pins passed. Ten targeted suites passed, 133 tests. Content validation had no errors or layout warnings; general balance and skill script-use advisories remain.
