# NOCTULE Q4 — HUMAN APPROVED

The user approved all eight R01 candidates at ef2b530. The unchanged GLBs are bound to the shared runtime and both Creature Eggs.

Start with [catalog, clay and finish](rarity.png) and [day and midnight](day-night.png).
Compare [Cycles](cycles.png), [Three.js](neutral.png), [habitat](desktop.png), [native sizes](sizes.png),
[clay and silhouette](clay.png), [detail](details.png) and [five poses](motion.png).

## Individual comparisons

- [NOC-001 · Original Noctule](NOC-001/review.png)
- [NOC-002 · Duskie](NOC-002/review.png)
- [NOC-003 · Mochibat](NOC-003/review.png)
- [NOC-004 · Mothkin](NOC-004/review.png)
- [NOC-005 · Vampuff](NOC-005/review.png)
- [NOC-006 · Echowing](NOC-006/review.png)
- [NOC-007 · Eclipse](NOC-007/review.png)
- [NOC-008 · Nyxora](NOC-008/review.png)

The [approval registry](../../noctule-q4-approval-registry.json) records the revision hashes and remaining Final Polish items. The [manifest](manifest.json) binds the catalog crops, editable Blender sources, runtime GLBs, hashes, costs, QA and residual differences.
Each ID folder includes model, Blender, contact, Khronos and runtime JSON, full habitat framing and additional angles.
The second reference is `assets/references/mons/Cute Lavender Cat Cube with Mint Wings.png`.

## Construction and limits

The designer toy silhouette uses a continuous rounded cube and four reused rounded feet. The organic curve sweeps make the tails and horns. The texture masks share the shape chart so that the ported colors and marks follow the surface. Open eyes use Signature Eye geometry. Mochibat, Mothkin and Eclipse use projected curves. Stacked UV warnings concern reused eyes. The folded ear and scallops have real depth. The contact test checks connected parts, which remain separately editable.

Eclipse has a metallic gold tail and painted crescents. Nyxora uses thin film and transmission on the wings and amethyst tips. The two dark bodies carry a small constant violet contribution to retain contrast at midnight. No optional particles or bloom are required. Transmission can add a framebuffer pass. Film and highlights vary between engines.

The capture harness substitutes one GLB in memory in the shared PocketWorld. Chrome WebGL2 software rendering tests the desktop view at 09:30 and the same pose with midnight lighting. NativeVariantRig moves the assembly together. No independent wing flapping or flight was added. Root, face, head, ears, wings and tail attachment points remain in the source. Movement checks exercise a reachable route, turning, hopping and returning to ground. They do not cover every obstacle or swept wing clearance. Scene counters include the habitat. No hardware GPU timing was obtained.

## Reproduce from the repository root

Use a disposable checkout for regeneration. Blender rewrites the derived source files. For render-only work substitute `--shots` for `--render`.

```powershell
$b='.agents/skills/blender-core/scripts/run_in_blender.py'
$r='reports/art-production/noctule-q4/collection'
python $b tools/assets/noctule_q4/build_family.py -- 1 2 3 4 5 6 7 8 --render
1..8 | ForEach-Object { $d="$r/NOC-00$_"; $file=(Get-Content "$d/model.json" -Raw | ConvertFrom-Json).blend; python $b --blend $file .agents/skills/blender-asset-qa/scripts/qa_check.py -- --profile game | Set-Content "$d/blender-qa.json" }
python $b tools/assets/nimbus_q4/contact.py -- --noctule
node tools/assets/cinderpuff_q4/proof.mjs NOC-001 NOC-002 NOC-003 NOC-004 NOC-005 NOC-006 NOC-007 NOC-008
node tools/assets/cinderpuff_q4/review.mjs --noctule
```

## Verification on 2026-12-14

All eight passed the board generator checks, with 10,552 to 13,280 triangles each and heights of 56.9 to 62.09 cm. SwiftShader reported 292 whole-scene draw calls for Nyxora compared with 186 to 194 for the others. Profile this transmission cost on hardware before release.

The build and 132 focused tests passed. The full check passed 660 of 661 tests. The existing Curlet route near hybrid_tree_v1 missed its 0.3 m tolerance at 2.84 m. Production smoke still reports invalid autoload for the OMP technical-qa-engineer. Neither check is green. Local main contains the Nimbus merge at e6ba9a1. The origin query returned no main ref.
