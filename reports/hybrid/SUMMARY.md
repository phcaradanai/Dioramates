# Hybrid 2.5D experiment: summary (provisional, awaiting human artistic review)

Historical experiment. The four trees now use source-faithful 3D; see the [fidelity validation](fidelity/README.md).

Create in 3D, present in 2.5D, simulate in 3D. ADR 0028. Nothing is promoted: the forest layout stays `original`; `hybrid-grove` is a parked candidate (Studio -> Hybrid 2.5D).

## Result
Default candidate: **E layered impostor** (16 azimuth x 256 px, colour + normal/depth atlas, view-blended, layered wind, shadow proxy).
Full-3D mesh stays the reference, the fallback and the close-up representation.

| | A mesh | B billboard | C multiview | D blend | E layered |
|---|---|---|---|---|---|
| triangles (4 trees, hero) | 2,498,421 | 580,501 | 580,501 | 580,501 | 580,501 |
| CPU frame median / p90 (software GL) | 9.5 / 19.7 ms | 5.5 / 8.7 | 5.3 / 7.8 | 4.7 / 6.2 | 4.9 / 6.1 |
| verdict | reference | rejected (wrong off-axis) | pops between frames | smooth, no wind | smooth + wind |

Per tree: atlases 0.34-0.42 MB vs runtime GLB 10.4-12.6 MB (original 75 MB); ~8 MB GPU atlas memory; bake 21-28 s.
Valid range: pitch +/-20 deg, any yaw, zoom <= ~1.5x. Beyond that, switch to mesh.

## Limitations
- Timing is headless software GL (CPU only). GPU time, sustained memory and real desktop-window runs are not measured.
- Mesh A is a 120k-tri decimation of the 1.5M-tri original; v2-v4 use untuned prep params. v1 was compared across all scenarios; v2-v4 only baked and viewed in the grove.
- Mesh representation has no wind. `seasonal:false`, so autumn does not tint these trees.
- Zoom >= 2.6x blurs impostors; blend shows slight ghosting/dark depth patches. 512 px bake did not help visibly.
- Review was by eye (vision QA rate-limited). Motion evidence is a frame strip, not video.
- Trees are 3.6-4.4 m wide on 2 m tiles, so they overlap. Creature and rain/attachment checks on impostors done by view only.

## Artifacts
`compare/` matched captures, `sheet_camera.png`, `sheet_light_weather.png`, `sheet_desktop.png`, `desktop/`, `motion/wind_strip.png`, `studio_panel.png`, `measurements.json`.

## Reproduce
`node tools/trees/bake.mjs v1` (needs Blender 5.3); `node tools/hybrid/sheet.mjs <dir> <out.png> <scenarios> [reps]`; Studio -> Hybrid 2.5D.
