# CUR-001 Original Curlet r3 — skill / execution log

Status: **provisional, not approved**. Candidate is separated from production and left for human review. No commit was made.

## Skills activated and applied

All requested skill files were read before modeling/export. Blender 5.3.0 was driven headlessly through `.claude/skills/blender-core/scripts/run_in_blender.py`.

| Skill | Activation and application |
|---|---|
| `blender-core` | Used Blender 5.3 runner, metric scene, headless `bpy` editing/render/export. |
| `blender-asset-qa` | Ran `qa_check.py` on the assembled mesh set; corrected detached bud placement by measured nearest-surface snap; reran to `pass:true`. Warnings retained in `QA.md`. |
| `threejs-materials` | Applied guidance to inspect the GLB's material/texture response in the existing Three.js preview path. |
| `blender-sculpting` | Used source-preserving form refinement; no destructive sculpt stroke. Body/feet changes were controlled mesh proportion transforms; crown was procedurally authored. |
| `blender-pbr-materials` | Used exact sRGB-to-linear palette conversion, matte/satin roughness, nonmetallic settings, and sRGB Signature Eye texture. |
| `blender-lighting-lookdev` | Iterated soft key/fill/rim lighting and Standard view transform; final render energies 53/43/25 with neutral area-light colors to reduce washout. |
| `blender-export-pipelines` | Exported selected root and direct child meshes/sockets to GLB with `export_apply=True`; validated output with gltf-validator. |
| `threejs-reference-reading` | Used the existing local Three.js GLTFLoader-style preview page for standalone GLB loading and visual confirmation. No registry/content changes. |
| `gamedev-reference-reconstruction` | Used only the top-left CUR-001 catalog tile as visual target; source variants were compared component-by-component. |
| `gamedev-visual-iteration` | Reviewed intermediate crown/body/tail iterations, matched R2 baseline and final candidate; adjusted camera framing and palette response based on renders. |
| `gamedev-procedural-modeling` | Authored the Bezier swept stem with variable radii, 24-sided cross-sections and local sampling, plus custom closed-volume leaf surfaces and UV maps. |

Technique Library entries authorized by Main: `polygon-density-follows-on-screen-size` (validated; part density/close-up review), `metric-world-scale` (trial; measured 85 cm total height), and `bevel-every-visible-edge` (studied; considered but not indiscriminately applied to existing curved meshes).

## Blender operations performed

- Opened the R2 candidate as a component source; kept original file untouched. Retained R2 body, face, Signature Eye geometry/texture, feet, tail, root, and socket naming where they matched best. A02 was rejected overall; Aurorabloom was not used as geometry/material template.
- Refined existing body silhouette with proportional vertex transforms and a shoulder/apex smoothing treatment. Resized and tucked feet; refined eye/cheek/mouth placement; repositioned tail and tail socket for a viewer-left reveal.
- Replaced only old crown objects with a custom variable-radius cubic Bezier swept tube, closed end caps, and locally sampled 24-sided sections. Authored a closed, convex front/rear leaf volume with stitched borders. Created two gold UV-sphere details inside the curl. Recalculated faces with `bmesh.ops.recalc_face_normals`; updated `socket_head_top` while preserving socket names.
- Scaled all parts uniformly into a baked 0.850 m height, moved ground contact to z=0, set mesh object scales to 1, and relinked adjacent `CUR-001-r3-signature-eye.png` with sRGB color space. Final bud1 position was computed from the crown curl's evaluated BVH nearest surface plus 1 mm overlap; this removed the QA floating-part result.
- Exported the candidate root and direct children to GLB with Blender's glTF exporter. Generated hero/front/side/rear/crown/face images, 39° matched R2 and r3 renders, reference comparison and regression boards, and 128/96/64 px previews. Opened final hero, reference comparison, regression board, crown close-up, face close-up, and Three.js preview for visual review.

## Commands and results

Exit codes below are from the actual tool results. No full test suite, build, lint, or unrelated smoke test was run.

| Command | Result |
|---|---|
| `python .claude/skills/blender-core/scripts/run_in_blender.py .claude/skills/blender-core/scripts/env_report.py` | Exit 0; Blender 5.3.0 available. |
| `python .claude/skills/blender-core/scripts/run_in_blender.py reports/creatures/cur001-r3/work/build_crown_iteration.py` | Exit 0; crown iteration saved. |
| `python .claude/skills/blender-core/scripts/run_in_blender.py reports/creatures/cur001-r3/work/build_body_iteration.py` | Exit 0; body/face/feet iteration saved. |
| `python .claude/skills/blender-core/scripts/run_in_blender.py reports/creatures/cur001-r3/work/build_tail_iteration.py` | Exit 0; tail iteration saved. |
| `python .claude/skills/blender-core/scripts/run_in_blender.py reports/creatures/cur001-r3/work/build_candidate.py` | Exit 0; final editable blend saved; 0.850 m height; 13 audited meshes. |
| `python .claude/skills/blender-core/scripts/run_in_blender.py --blend assets/creature/variants/curlet/CUR-001-original-curlet-r3/CUR-001-r3-source.blend .claude/skills/blender-asset-qa/scripts/qa_check.py -- --profile game --objects CUR-001_body CUR-001_cheek_l CUR-001_cheek_r CUR-001_crown_bud1 CUR-001_crown_bud2 CUR-001_crown_curl CUR-001_crown_leaf CUR-001_eye_l CUR-001_eye_r CUR-001_foot_l CUR-001_foot_r CUR-001_mouth CUR-001_tail` | Initial run exit 0 with JSON `pass:false` because bud1 was detached. After BVH snap, same command exit 0 with `pass:true`, `errors:[]`, `floating:[]`; remaining warnings are documented in `QA.md`. |
| `python .claude/skills/blender-core/scripts/run_in_blender.py --blend assets/creature/variants/curlet/CUR-001-original-curlet-r3/CUR-001-r3-source.blend --expr "import bpy, os, json; root=bpy.data.objects['CUR-001_root']; objs=[o for o in bpy.data.objects if o==root or o.parent==root]; bpy.ops.object.select_all(action='DESELECT'); exec('for o in objs: o.select_set(True)'); bpy.context.view_layer.objects.active=root; out=os.path.abspath('assets/creature/variants/curlet/CUR-001-original-curlet-r3/CUR-001-r3-source.glb'); result=bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_apply=True, export_animations=False); print(json.dumps({'result':list(result),'out':out,'selected':len(objs)}))"` | Exit 0; GLB exported with 19 selected root/direct child objects. An earlier selection-expression attempt exited 1; corrected invocation above succeeded. |
| `node -e "const fs=require('fs'),v=require('gltf-validator'),p='assets/creature/variants/curlet/CUR-001-original-curlet-r3/CUR-001-r3-source.glb'; v.validateBytes(new Uint8Array(fs.readFileSync(p)),{uri:p}).then(r=>{console.log(JSON.stringify({errors:r.issues.numErrors,warnings:r.issues.numWarnings,info:r.issues.numInfos},null,2)); if(r.issues.numErrors) process.exitCode=1;})"` | Exit 0; `0 errors`, `0 warnings`, `16 info`. |
| `python .claude/skills/blender-core/scripts/run_in_blender.py --blend assets/creature/variants/curlet/CUR-001-original-curlet-r3/CUR-001-r3-source.blend reports/creatures/cur001-r3/work/render_views.py -- reports/creatures/cur001-r3/CUR-001-r3-hero.png hero 1200 1.08` (also `front 1000 1.04`, `side 1000 1.04`, `rear 1000 1.04`, `crown 1000 0.65`, `face 1000 0.54`) | All six final views ran in a chained command; overall exit 0. Each reported 0.850 m height and `BLENDER_EEVEE` / Standard. |
| `python .claude/skills/blender-core/scripts/run_in_blender.py --blend assets/creature/variants/curlet/CUR-001-original-curlet-r3/CUR-001-r3-source.blend reports/creatures/cur001-r3/work/render_candidates.py -- reports/creatures/cur001-r3/CUR-001-r3-matched.png r3-final` | Exit 0; matched 900×1236 portrait, orthographic camera `(-4.2,-5.2,1.4)` toward `(0,0,0.425)`, scale 1.08 m. |
| `python .claude/skills/blender-core/scripts/run_in_blender.py --blend assets/creature/variants/curlet/CUR-001-original-curlet-r2/CUR-001-r2-source.blend reports/creatures/cur001-r3/work/render_candidates.py -- reports/creatures/cur001-r3/baseline-r2.png r2-final` | Corrected R2 path: exit 0, same camera and lighting. A preceding attempt used nonexistent `CUR-001-original-curlet-r2.blend` and exited 1; no source file was changed. |
| Python Eval image-composition cell (Pillow) creating reference crop, reference/model comparison, R2/r3 regression board and 128/96/64 thumbnails | Cell completed successfully; emitted file list and per-region median hero samples documented in `QA.md`. |

| `node -e "const fs=require('fs'); for (const p of ['assets/creature/variants/curlet/CUR-001-original-curlet/CUR-001-source.glb','assets/creature/variants/curlet/CUR-001-original-curlet-r3/CUR-001-r3-source.glb']) { const b=fs.readFileSync(p), n=b.readUInt32LE(12), j=JSON.parse(b.toString('utf8',20,20+n)); console.log(p, JSON.stringify(j.nodes.map(x=>x.name).filter(x=>/root|socket/i.test(x)))); }"` | Exit 0; A01 and r3 both expose `CUR-001_root`, `socket_crown_l`, `socket_crown_r`, `socket_face_center`, `socket_head_top`, and `socket_tail_root`. |
The existing local dev server was already responding on port 5173, so no registry/content edits were needed. The standalone page `http://127.0.0.1:5173/reports/creatures/cur001-r3/preview.html` loaded the exported GLB; no page console errors were observed, and `reports/creatures/cur001-r3/threejs-preview.png` was saved. Visual inspection found the requested crown loop and tail in the preview; final comparison imagery and remaining form differences are recorded in `QA.md`.