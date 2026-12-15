# ADR 0028: Create in 3D, present in 2.5D, simulate in 3D

Status: provisional (technical choice measured on one tree family; the look awaits human review, nothing is approved)

Date: 2026-12-12

## Context

The four user-supplied trees (`assets/models_mesh/tree_v1..v4.glb`, 1.5M triangles each) cannot ship as meshes: a decimated 120k-triangle
runtime copy still costs 2.5M scene triangles for four trees and 10–12 MB per file. The look the project wants (soft designer-toy
dioramas, readable at corner-of-the-desktop size) is a presentation question, not a simulation one. ADR 0001 (one runtime), 0022
(metric world) and 0025 (shared physical world) stay in force.

## Decision

- An object may carry a `visual` block (`content/objects.json`): a baked recipe, the reference mesh, a default representation. It is
  display only. Footprint, collider, anchors, height, navigation, behaviour and saves stay on the object, so switching representation
  cannot change identity, position, physics or save data.
- Five interchangeable representations behind `PropFactory.setRepresentation`: `mesh` (reference and fallback), `billboard`,
  `multiview`, `blend`, `layered`. Default for baked trees is `layered`.
- The 3D to 2.5D bake is automatic and regenerable from the untouched original: `tools/trees/bake.mjs` drives Blender headless
  (orthographic, 16 azimuths, 33 degrees elevation, unlit albedo, no baked shadows). Output beside the model: a colour atlas
  (RGBA) and a normal+depth atlas, plus `impostor.json` (metric size, pivot, bake parameters, editable look, motion and anchors).
- The impostor is a patched `MeshStandardMaterial` that shares the world shader, so lights, fog, night grade, wind, cutaway, snow and
  wetness apply unchanged. Depth is written from the depth atlas so the sprite sorts against real geometry and creatures.
- Shadows come from a fixed low-poly proxy (crown ellipsoid and trunk), never from the sprite, so they do not rotate with the camera.
- Nothing replaces the active forest layout. The candidate is the parked `hybrid-grove` layout; a human decides.

## Consequences

- Scene triangles 2.50M to 0.58M, per-tree texture 8 MB (atlases) against 16 MB plus geometry, asset 0.34–0.42 MB against 10–12 MB.
- Validated range: camera zoom up to about 1.5x of the hero framing. Past it the 256 px frames magnify visibly and the mesh
  reference is the right representation.
- Billboard (B) is rejected as a main representation: a single frame is wrong from every other angle.
- Superseded: the idea in ADR 0020 that on-screen size alone chooses polygon density for these assets; it still applies to the
  procedural props. The earlier Tree Motion Lab (skinned runtime GLB driven by `TreeMotion`) is paused, not removed.
