# ADR 0030: Source fidelity before impostor LOD

Status: provisional. Supersedes the rendering portion of [ADR 0029](0029-hybrid-auto-lod.md); the layout and physics are unchanged.

## Decision

- The supplied GLB is authoritative. Use its geometry and original material textures for the four trees, not the decimated lab mesh or a depth-warped or blended sprite.
- Keep a lossless atlas path for evaluation. Treat coverage, premultiplication, colour transfer, camera-space normal and depth as separate data contracts. Averages for baked PBR values are not equivalent to source textures.
- Opt-in automatic LOD uses nearest views and switches to the available mesh before an atlas texel is magnified or the camera leaves the tested elevation band. Hysteresis avoids repeated toggles near the boundary. Do not dissolve between different silhouettes. The default mesh avoids all azimuth and representation switches during a production orbit.
- Do not submit the camera-facing card to GTAO as an opaque mesh. Keep cutaway, wind, depth writing, depth reprojection and view blending separate from the baseline preview.

## Consequences

Source fidelity can cost more than the historical triangle and file budgets. The test for promoting an impostor is matched visual evidence, not triangle count. Studio settings and atlases are review tools, not approval.
