# Creature body and facial standards

The Studio review candidate `20261219-104856-creature-body-and-facial-standards` contains the proposed
family settings and 32 runtime comparison sheets. Human art approval is pending. Existing source models,
variant identities and approval records remain unchanged.

## Review

Open Lab → Creature Standards to compare the authored and standardized rigs. Each page contains up to eight
native variants. Front and three-quarter views use the same orthographic span, camera height, lighting and
idle pose. The three-quarter view uses the yaw in `content/creatures/families.json`.

The [capture manifest](../../../reports/production/creature-standards/manifest.json) maps each sheet to its
variant IDs and SHA-256. The captures cover 60 variants across seven families in both modes and angles.
The capture ran in isolated Electron with zero renderer errors. Review body mass, silhouette, facial contact,
snout clearance and expression readability on each sheet. Painted details remain part of the source textures.

## Scale and animation

The shared target is the cube root of a 0.55 m core bounding-volume measure. Appendages are excluded.
Native core dimensions are measured from the GLBs; the procedural Curlet uses its own authored dimensions.
Uniform scaling is applied to the rig and the corresponding collision and navigation dimensions. Facial
holders drive the existing expression animation. Closed eyes retain their authored shape. Bounding volume
is an approximation of perceived mass, so final art acceptance remains a human decision.

Run `node tools/creatures/measure-design.mjs` to inspect authored bounds and
`node tools/creatures/capture-design.mjs` to regenerate the comparison sheets. The proposal tool accepts
`--propose` and refuses a duplicate title in the review queue.

## Verification

`npm run check` passed with 124 test files and 1,514 tests. The build passed as part of `sync:capture`.
The desktop capture covered all 20 registered scenes, and the Lab proof verified 24 previews. Required asset
verification passed for 1,931 files. The 32 candidate sheets match the capture manifest hashes and each of
the four mode and angle combinations covers all 60 variants. The content validator reported 72 existing warnings.

The technique remains in trial status pending human art review. No visual approval was recorded.
