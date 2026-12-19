# ADR 0085: Habitat wildlife (dragonflies, frogs, bees) on the shared runtime

Status: Proposed. Technical implementation and runtime evidence recorded for the Sakura Retreat benchmark. Human art review and any wildlife approval are pending. No art approval is implied.

Proposed 2026-12-19 on `feat/habitat-wildlife`. Not merged, not approved, not pushed.

## Context

The owner asked for habitat-specific wildlife with natural routines, weather and vegetation responses, and rare
moments of observation, starting with Sakura Retreat as the quality benchmark. The runtime already had one ambient
system (`src/render/ambient.ts`: butterflies, one visiting bird, fireflies) and an opt-in fish school
(`src/render/marine.ts`, ADR 0041 Coral Lagoon). A static koi prop (`koi_pond_life`) already sat on the Sakura pond.
Nothing animated moved with purpose on the water, over the stream or at the blossom.

The rules that bound this work: the scene and the content stay the source of truth (no numbers in code), every new
habitat keeps rendering byte-identically until it opts in, no agent generates production models (ADR 0027), and
nothing is approved by an agent.

## Decision

1. **One wildlife rule set, content-driven.** `src/core/wildlife.ts` is Three-free logic: weather and day gating
   (`wildlifeOut`), a visit clock (away → fly → rest → leave) and pond sampling. Every number it uses is authored in
   `content/environment.json` → `vfx.wildlife.{dragonfly,frog,bee}` (speed, rest and away windows, hover height, hop
   arc, splash strength, activity, storm limit, ordered colour slots). The schema is `WildlifeKindSchema` in
   `src/core/schema.ts`.
2. **Scenes opt in by count.** `scene.wildlife` holds per-kind counts (caps 4, 4, 6). Absent or zero means no
   geometry, no material, no draw call and no RNG draw. Sakura Retreat sets `{ dragonfly: 2, frog: 2, bee: 3 }`.
   `environment.vfx.wildlife` is optional for older snapshots: a missing block means no wildlife, never a guessed default.
3. **Koi through the existing school, not a new fish system.** Sakura's `atmosphere.marine` now uses the koi palette
   (`koi_white`, `koi_orange`, `koi_dark`) for four swimming fish under the pond surface. The static
   `koi_pond_life` prop stays. No new draw path.
4. **Presentation only.** Wildlife is never saved, grants no reward, blocks no navigation and changes no creature
   behaviour. It uses the world's existing seeded RNG seeds and stands down in the effective world overview. It freezes
   with the other presentation groups while the window is hidden.
5. **Frogs leave real ripples.** A frog's landing and dive call `env.splash`, which the world routes to the pond
   containing the point, through the water's existing ripple buffer (no new water pass).
6. **Cost is bounded by construction.** Each creature is at most two meshes (body with accent, and wings or belly),
   built once per configure. Sakura's seven creatures add at most about 17 meshes and no shadow casters. The fish add
   one instanced draw, as before.

## Evidence

- Unit tests: `tests/wildlife.test.ts` (13): day/night/storm gating, the visit clock including the weather-exit and
  bounded away periods, determinism for a fixed seed, pond sampling inside the margin, anchor choice, hop profile, and the
  Sakura schema (opts in by count; absent parses; counts are capped).
- Real Electron runs (dev runtime on built `dist/`, 460×430 DPR1, 40 s active phases, `tools/evidence/sakura-wildlife-desktop.mjs`):
  - Wildlife on (`reports/sakura-wildlife/on/`): live probe reports `{ authored: 7, visible: 2, resting: 2, away: 5 }`
    at sampled moments; 0 renderer errors on the four solo scenarios and the close-view scenario.
  - Baseline with main's Sakura scene (`reports/sakura-wildlife/baseline/`): same code, scene file swapped to the
    committed version and restored byte-identically afterwards.
  - Fps: 59.80–59.83 in every scenario, both runs. GPU p50 14.1–14.2 ms (on) vs 15.2–15.4 ms (baseline) at High, and
    10.1 vs 11.2 ms at Medium, which is within run-to-run noise. Calls and triangles swing with the lighting state
    (e.g. baseline night 729 calls vs baseline dusk 373) and are not a wildlife measurement; no per-frame delta is
    claimed beyond the static bound above.
- Gameplay sequence (2026-12-19, `tools/evidence/sakura-wildlife-sequence.mjs`): 24 timed screenshots of the real desktop
  window at the standard 640×600 preset, clock held at 13.0 h, 500 ms apart (`reports/sakura-wildlife/sequence/`:
  `sakura-wildlife-midday.gif`, `contact-sheet.png`, `pond-zoom-strip.png`, `frames.json`). The probe shows the dragonflies
  and bees arriving from the edges (visible 0 → 5) and alternating between flying and resting over the 12 s. No departure
  was seen in this window, so the exit routine is covered only by the unit tests. In the pond zoom the koi change position between frames. At this window size the
  dragonflies and bees read as specks; legibility stays open (BL-0080). Only one time of day and one window size were
  recorded; the sequence is not a soak and is not a performance measurement.
- Koi motion (2026-12-20, rework): the earlier sine-path wander was replaced for `scene.atmosphere.marine.wander` scenes.
  A pure stateful steering model (`src/core/koiSwim.ts`, tests `tests/koiSwim.test.ts`, 9 tests) gives each koi real
  acceleration and deceleration (`accel`), tail-burst glides, rests and surface sips (a small ring via
  `WaterSurface.ripple`, strength 0.25, once per sip), turn-rate-limited headings, separation, and reachable targets.
  The nose faces the real heading (yaw = −heading, checked by test). The body bends head-to-tail in the vertex shader
  (`BEND_CHUNK` in `src/render/marine.ts`, a per-instance `aWave` attribute, one instanced draw, koi material only).
  Koi are flat (vertical body half-height 0.13 × size, horizontal tail) and sized from `marine.wander.bodyLength` (0.3 m
  in Sakura), so the body fits the 8.5 cm water column. Obstacles: koi avoid the footprints of physical `object` colliders
  and the `log` bridge decks. The water surface is 94 % opaque and draws after the opaque fish, which hid them, so koi
  draw in the transparent pass just after the water (opacity 0.8, renderOrder 3). Default fish, other habitats and the
  approved koi props (`koi_pond_life`, static) are unchanged.
  Verified by recording the running game (`tools/evidence/koi-swim-capture.mjs`, `reports/production/koi-swim/`):
  normal 40 s (461 frames) and close-up 40 s (246 frames) MP4s, and a 6-moment close-up strip. The swimmers move between
  moments on the pond. **Not verified:** the body bend and tail beat at readable size. The World Camera's minimum zoom
  is too far out for a true close-up on one fish (a 0.9 m request did not zoom in), so the bend exists in code and in the
  shader but is not shown on screen here. At normal window size a koi is only about 20 to 30 px long, and the static
  props are larger and show the same white-and-orange colours. The teahouse roof has no physical collider, so koi can still
  pass under it unseen. No human visual approval has been given.
  Earlier evidence (superseded): `reports/sakura-wildlife/koi-wander/`, `reports/sakura-wildlife/fish-motion/`.
- Full gate (`npm run check`) and the regenerated desktop capture and Studio proofs: see the INTEGRATION-STATUS row for
  the exact results of the final run.

## Consequences and limits

- **Legibility at desktop size is not proven.** The bee body is about 4 cm long and the dragonfly about 12 cm. In the
  close-view capture, koi and the pond read clearly, but dragonflies and bees are not identifiable by eye. The
  probe confirms they render. A scale or silhouette change is a content and art decision and is recorded as BL-0080.
- **Not yet built:** the koi catch of a dragonfly, the bird bath at the spring, bat emergence, rare observation moments
  and any player-facing text for them (which would need complete English and Thai catalogs first), a Studio control
  for the wildlife tuning, and any other habitat. Other habitats are not claimed.
- **Procedural, provisional geometry.** No new GLB and no generated tree. Art review is required before any approval.
- **Skills and techniques.** No specialist skill was loaded or used for this slice, so none is recorded as used.
  Existing techniques reused: stimulus-free ambient timers, marine silhouette school, ripple-on-contact, and the shared
  water ripple buffer. No new technique record was added.
- **Save schema unchanged.** `environment.vfx.wildlife` and `scene.wildlife` are content only.

## Related

- [Living diorama visual direction](../17-visual-direction-living-diorama.md), VB-07 (the Sakura signature).
- [Motion, animation and VFX](../06-motion-animation-vfx.md), the ambient and wildlife sections.
- ADR 0027 (production model policy), ADR 0041 (marine school, Coral Lagoon), ADR 0075 (solar), ADR 0078 (connected fluid bodies), ADR 0084 (tile ownership).
