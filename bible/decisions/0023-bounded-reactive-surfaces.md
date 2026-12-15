# ADR 0023: Bounded reactive surfaces

Status: provisional
Date: 2026-12-11

This decision does not approve the scene, character or weather effects.

## Decision

`PocketWorld` owns one weather envelope and surface solver. Every animation contact and both hosts use it. A sparse 0.5 m field holds exposure, wetness, water, snow, litter and short-lived contact signals. Precipitation visuals query that field and height proxies; a missing rendered raindrop does not mean a dry tile. Render effects are bounded and use the existing WebGL renderer. Weather and footprint density do not control the number of physics bodies.

Save tile-local, quantized deposits and a bounded number of unfaded contact marks by instance ID; keep rings and particles ephemeral. Rotations remap local cells. Connected, near-level edges transfer litter. Preserve dry, pre-weather saves without a migration step. Preview overrides do not become part of a save.

The same world-space wind drives plant deformation, precipitation and debris. Creature contacts add a separate,
local spring response; the resulting bend is not saved. A bounded event queue carries actual contact and release
positions to presentation and perception. Wetness and snowfall advance even when their particles reach capacity,
but a wind-lifted leaf only draws Curlet's attention if a particle was emitted. Coat weather is transient; movement
powder spends snow mass previously shed by movement, whereas melting transfers load into coat wetness.

## Tradeoffs

The CPU field is small enough to inspect and replay, independent of GPU location or quality. A WebGPU compute pass would add another pipeline and make the source of truth for gameplay and saving less direct. A full scene collision pass or mesh decal per drop or step is not justified for this scale. Compact surface proxies can differ from the exact foliage silhouette; object snow is a surface material response, not an independently simulated mesh. The dedicated desktop weather smoke tests report cost; a short sample is not a long-run measurement.
