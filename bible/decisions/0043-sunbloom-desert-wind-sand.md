# ADR 0043: Sunbloom Desert wind-shaped sand, bounded wind grains and shared warm-cloth sway

Status: provisional technical candidate (art/content not approved)
Date: 2026-12-16
Habitat: H06 Sunbloom Desert on feat/habitat-06-sunbloom-desert; approved/ untouched.

## Context

Sunbloom requires a genuinely desert geography and living surface interactions on the existing PocketWorld. The shared runtime already has integer tile levels, sand SurfaceProfile kind, bounded painted footprints/deformation, microdust bursts on dry footfall, shared wind vertex sway by whitelisted material, water caustics/reflection and adaptive quality/overview. H06 needs larger visible sand identity without adding a terrain or particle engine.

## Decisions

1. **Compose geography from existing slabs/levels plus authored low relief.** Nine d-sand tile types use sun_sand_cap/body. A2 canyon,A3 temple and B1 dunes are level1 (+.25m); lower neighbors are one step away. Dunes are original analytically deformed ellipsoid overlays on the raised terrace, glowing canyon/temple/fossil/retreat are authored GLBs. No continuous heightfield, sand fluid, excavation gameplay or bridge/river added.
2. **Wind sand is optional pooled presentation.** SceneAtmosphere.windSand density/speed/size/colour fields drive one opaque low-poly InstancedMesh in new src/render/windSand.ts. Lanes are deterministic, bounded, dry-land only, follow live terrain height. Shared world windVec sets direction/pace/lift. Adaptive effect×particle scales count; overview hides; absent or density0 allocates nothing. Existing Particles dust bursts remain the sparse dry-footfall dust path. No new weather engine or save state.
3. **Wind only accelerates already-dry sand recovery.** Shared SurfaceState.step receives wind vector. For sand profiles with low wetness and snow, deformation recovery and existing dry soil-mark alpha fade get multiplier1+min(1,|wind|/.2)*.6, clamped to[1,1.6]. Still air,wet/mud, snow-covered and non-sand cases are exactly authored prior rates. Bounded storage, painted marks and save enum reused.
4. **Cloth sway stays in the existing vertex shader.** Only source materials sun_coral_fabric/sun_ivory_fabric on temple banners and retreat canopy are whitelisted. Slow class speeds .46/.48 with modest amplitudes; no cloth physics or new renderer. Known limit: no independent adaptive attenuation of cloth sway was found; existing wind presentation shared.
5. **Reuse only owner trees that genuinely fit.** Flowering Saguaro mesh is reused unchanged through a clean H06 display registration with compact trunk collision. Broadleaf and tropical palm trialled in actual Studio were removed because unchanged crowns occluded landmarks; no replacement tree or palm geometry was generated. This asset-fit gap remains for owner review. New low cacti/succulents/reeds are ground vegetation, not tree substitutes.

## Consequences

Art is provisional procedural desert with clear distinct golden/warm identity. Canyon towers look like rounded stratified hoodoos rather than expansive mesa; oasis lacks palm silhouette; dunes are not physically deformable. Wind/sand/fabric claims rely on actual Studio frames, focused footprint telemetry and real Electron runs with limitations recorded. No with/without benchmark upgrades any trial to validated. No approval or push.
