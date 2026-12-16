# ADR 0042: Frostveil Village opt-in winter atmosphere, ceramic ice and one bounded hearth field

Status: provisional technical candidate (art/content not approved)
Date: 2026-12-16
Habitat: H05 Frostveil Village on `feat/habitat-05-frostveil-village`; `approved/` untouched

## Context

Frostveil needs a cold alpine identity without forking the world for winter. The shared runtime already owns integer tile levels, snow accumulation on PB_WEATHER materials, terrain snow overlay, bounded precipitation, surface marks and cached GLB props. It did not yet have a way for a habitat to open in snowing weather, a stylized frozen water presentation, or a reusable animated fire over an authored fire-ring prop.

## Decisions

1. **Snow is already in the shared weather/surface stack; only the opening state is new.** `SceneAtmosphere.weatherStart {mode:'clear'|'rain'|'snow', intensity:0..1}` is optional. PocketWorld applies it through `Weather.setPreview` after `defaultSeason`. With no authored value old scenes remain on the shared cycle. Studio/Desktop preview commands keep the same override slot. H05 opens winter, 15.8 h, snow 0.5, and seeds 140 dry cells at 0.68 snow. No winter particles or accumulation engine was duplicated. The two owner pine placements use a display wrapper pointing at the existing `tree_v4.runtime.glb`; this avoids the legacy maple leaf emitter and generated tree geometry. Owner `hybrid_tree_frozen` is reused unchanged.
2. **Frozen water is a render mode, not a gameplay surface.** `SceneAtmosphere.water.frozen` defaults to false. When true the existing WaterSurface uses an opaque standard material cache key `pb-ice-v1` with procedural pastel rim/centre gradient, streaks, sparse cracks and a soft moving glint, with no new pass, target or texture. Water remains blocked in physics/navigation; no skating or fish are introduced. Liquid water retains its prior program. H05 disables floating debris on the ice.
3. **Hearth is optional runtime presentation over authored geometry.** `ObjectDef.hearth` holds bounded art-directable counts (flames 0..5, embers 0..24, smoke 0..8), intensity, radius and local base height. `src/render/hearth.ts` owns low-poly teardrop flames, instanced embers and smoke, plus one shadowless PointLight per defined prop. World allocates nothing when no prop has a hearth definition, advances only on presented ticks, scales ember/smoke counts through existing adaptive scales, and disposes all owned resources. Static stone ring/logs remain ordinary cached GLB objects.
4. **Geography uses existing levels.** Crystal Cliff (A2), Frozen Willow (A3) and Snowy Slope (B3) sit at level 1 (+0.25 m); all adjacent transitions differ by at most one. No heightfield, climb system or special snow navigation was added.

## Consequences

- H05 is a sixth registered habitat, with nine unique tile blueprints and thirteen provisional authored props. Other habitats opt in automatically only if content sets the new fields; their tests remain green.
- Art is provisional. The authored geometry is rounder and simpler than the painted concept; the two owner pines are visually dominant and were deliberately limited to two after a real Studio render showed the original four-tree plan obscuring the canyon-like cliff, slope and igloo. In the final placement the two owner frozen-willow inherited anchors `leaf-fall_0` and `snow-cap_0` are unreachable inside its own collider zone and are reported as inherited warnings; authored anchors are reachable.
- No measured A/B advantage justifies calling these techniques validated. They are trial records with actual Studio/Desktop evidence. No human art approval or public push occurred.
