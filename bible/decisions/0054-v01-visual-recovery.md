# ADR 0054: V01 visual & experience recovery (soft day grade, creature portraits, parked Secret Garden)

Status: provisional (artistic: awaiting Human review); the technical choices are accepted
Date: 2026-12-17

## Context

The Product Owner reviewed the running game and found it a functional 3D scene with management lists, not a cohesive,
charming game: the sakura canopy dominated the frame, greens and pinks competed, creatures were small and
text-listed, the welcome card sat over the diorama, and the dock/panels were text-first. A second report said zoom
seemed removed (investigation: it never was; BL-0038).

## Decision

1. **One shared, reversible soft day grade** (`environment.dayGrade`, default strength 0, 0.20 in the content): the existing
   world-shader grade slot now carries the warm day tint by day and the moonlight tint by night. Creature materials
   (`userData.pbHero`) keep the night grade only, so the grade mutes the habitat but never the companions.
2. **Creature portraits** (`src/render/portrait.ts`, `PocketWorld.creaturePortrait`): the real rig at rest, drawn by the
   shared renderer into a float target, tone-mapped with the same neutral operator and cached. No second GL context,
   no pre-made art. Collection rows, the collection grid and the hatch reveal show faces.
3. **Parked Secret Garden**: the owner-curated P02 layout is parked byte-identical (`layouts.secret-garden.tiles`) and its
   spec stays asserted by tests; the active layout `v01-creature-first` keeps every placement but (a) seats the one owner
   sakura on the back meadow tile instead of the front sakura tile, at uniform scale 0.92 (3.13 m, inside the 3.1 to 4.0 m
   standard), so the canopy frames the lawn instead of covering the activity area, (b) drops the bush that would sit under it,
   and (c) thins repeated mushroom/rock clusters. Switching back is one `activateComposition`.
4. **UI**: camera bar (zoom, fit, reset, follow, return to my view), dock glyphs, one visual identity per gacha machine,
   the welcome/incubating card moved above the dock, toasts to the top.
5. **No silent feature removal** is now a permanent project rule (AGENTS.md).

## Consequences

- Everything here is provisional art direction. Nothing was approved, no creature scale changed, no approved snapshot or
  economy value touched.
- The grade lowers daytime saturation of every non-creature world material by 20 % toward a warm luminance; set
  `dayGrade.strength` to 0 to restore the previous look exactly.
- Portraits are drawn in neutral light: the live grade, haze, cloud shade, season and night emissive are zeroed for the one
  render and restored (verified: a portrait drawn at 23:30 with the night grade at 0.42 differs from noon by 0.1/255).
- Creature materials (all seven families, clones included) are flagged hero and compile their own program key
  (`tests/heroGrade.test.ts`).
- Portraits cost one small offscreen render per distinct creature (cached); a creature whose model is still loading is
  retried, never cached empty.
- Open: the desktop cutaway for the default framing, grass density, tile edge weight and water presentation were
  evaluated but not changed (BL-0039).
