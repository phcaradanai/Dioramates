# Dioramates A02-Q1 — Hero Benchmark Handoff: `CUR-010` Aurorabloom Q1 Candidate

> **STATUS: PROVISIONAL CANDIDATE — AWAITING HUMAN VISUAL REVIEW.**
> **NOT APPROVED. NOT INTEGRATED INTO RUNTIME. NO OTHER CREATURES MODIFIED.**
>
> Preserves the previous `CUR-010-aurorabloom/` candidate, all other 59 A02 variants, and the immutable frozen A01 anchor (`assets/creature/curlet-hero.{blend,glb}`).

---

## 1. Root-Cause Diagnosis: Why Previous `CUR-010` Fell Short

| Defect in Previous `CUR-010` | Actual Cause | A02-Q1 Fix |
|---|---|---|
| Generic upright cluster of 7 crystals | Built from 7 upright prism shards instead of reference's sculpted lotus | Bespoke **3-petal 8-facet jewel-cut lotus crown** (`build_gem_cut_lotus_blade`) + luminous pearl calyx core |
| Tail invisible in 3/4 view | **Euler X sign bug** / rear placement tucked tail inside hip | Symmetrical rear-center crystal tail tilted **`-58°` around X** (tilting `+Z` cleanly backward toward `+Y` & upward) |
| Side buds placed too low/far back | Generic `side_crystal_buds` sockets instead of forehead brow placement | Twin **forehead crystal brow buds** at `(±0.120, -0.142, 0.436)`, angled `(28°, ±24°, 0°)` |
| Horizontal stripes crossing face & washed-out white body | 1024px procedural ribbon bands + alpha-composite dark fringes | **Supersampled 4096→2048px** pure grayscale-mask BaseColor (`#CBEBE2 → #E1F0F8 → #DEC9F0`) with clean face zone, sweeping lavender/pearl aurora curves & diamond emblem |
| Flat, undifferentiated body vs crystal material | Shared uniform roughness & weak low-angle facets | Separate **Non-Color ORM map** (roughness `0.305` body / `0.16` satin aurora ribbons) + **`MeshPhysicalMaterial`-ready gem-cut crystal** (flat-faceted micro-bevel, `IOR 1.48`, `transmission 0.66`, `thin-film 480 nm`, Blender 5.3 `dispersion 0.08`) |

---

## 2. Verified Technical Specs & Validation

- **Source `.blend`:** `assets/creature/variants/curlet/CUR-010-aurorabloom-q1/CUR-010-q1-source.blend`
- **Source `.glb`:** `assets/creature/variants/curlet/CUR-010-aurorabloom-q1/CUR-010-q1-source.glb` (**`575,496 bytes`**)
- **Standalone Modular Parts (`assets/creature/parts/curlet/q1/`):**
  - `crown_aurora_crystal_lotus_q1.{blend,glb}`
  - `tail_aurora_crystal_q1.{blend,glb}`
  - `brow_crystal_buds_q1.{blend,glb}`
- **Appearance Recipe:** `assets/creature/appearance-recipes/curlet/CUR-010-q1.json`
- **Textures (`assets/creature/materials/textures/curlet/q1/`):**
  - `T_Curlet_CUR-010-Q1_BaseColor.png` (`2048×2048`, sRGB, zero baked lighting)
  - `T_Curlet_CUR-010-Q1_ORM.png` (`2048×2048`, Non-Color: `R=AO 1.0`, `G=Roughness 0.16–0.305`, `B=Metallic 0.0`)
- **Geometry:** **`9,960` triangles** (well under `14,000` budget!), **`75.5 cm` standing height** (well under `100 cm`), grounded at `z = 0.000 m`.
- **Attachment Sockets (5, OMP-compatible):** `socket_head_top`, `socket_crown_l`, `socket_crown_r`, `socket_face_center`, `socket_tail_root`.
- **`qa_check.py` (`profile="game"`, `uv=True`):** **`PASS` (`0` errors)**, 19 accepted minor warnings (saved in `qa-report.json`).
- **Khronos `gltf-validator` (`2.0.0-dev.3.10`):** **`4/4` GLBs — `0` errors, `0` warnings** (saved in `khronos-report.json`).
- **Actual Three.js Runtime Capture:** Verified via Electron **WebGL2** (`tools/assets/render_cur010_q1_threejs.mjs`).

---

## 3. Section 7 Quality Gate Rubric (Structured Qualitative Self-Assessment)

> Note: These weights are a structured review rubric, **not** an automated similarity score or human approval.

| Criterion | Weight | Self-Assessment |
|---|---:|---|
| Reference fidelity | 25% | 3-petal crystal-lotus crown, brow buds, tail, clean mint/ice/lavender pearlescent gradient, and curved aurora + diamond match the Curlet board faithfully. |
| Individual visual identity | 25% | Unmistakably reads as Aurorabloom with zero generic upright shard cluster or horizontal stripes. |
| Collectible appeal | 20% | Faceted iridescent crystals contrast strongly against the soft satin designer-toy body; appealing even in neutral studio light with zero bloom/particles. |
| Rarity distinction | 15% | In the blind unlabeled test (`A/B/C/D`), `CUR-010-Q1` stands out purely through sculpted silhouette, multi-material contrast, and flowing surface artwork. |
| Geometry, patterns & materials | 10% | `9,960` tris, watertight gem-cut blades, 0 errors in QA/Khronos, 2K fringe-free BaseColor + ORM roughness map, verified WebGL2 runtime parity. |
| Small-scale readability | 5% | Crown, brow buds, crystal tail, plum face, and aurora flank ribbons remain clearly recognizable at `128 px`, `96 px`, and `64 px` in both Blender and Three.js. |

### Blind Rarity Test Answer Key (`cur010-q1-rarity-blind.png`)
- **A** = `CUR-009` Moonpetal (**Epic**)
- **B** = `CUR-010-Q1` Aurorabloom Q1 (**Legendary**)
- **C** = `CUR-001` Original Curlet (**Common**)
- **D** = `CUR-006` Frostbud (**Rare**)

---

## 4. Blender-to-glTF Material Limitations & Three.js Runtime Spec

Standard glTF 2.0 exports base color, vertex colors, ORM roughness/metallic, transmission, and clearcoat, but **cannot natively express Blender 5.3 Cycles spectral dispersion or subsurface scattering**. For exact hero look in the live `PocketWorld` runtime, OMP should bind:

- **Body (`Mat_CUR-010-Q1_Body`):** `THREE.MeshPhysicalMaterial`
  - `map`: `T_Curlet_CUR-010-Q1_BaseColor.png` (`SRGBColorSpace`)
  - `roughnessMap`: `T_Curlet_CUR-010-Q1_ORM.png` (`NoColorSpace`), `roughness: 1.0`, `metalness: 0.0`
  - `clearcoat: 0.38`, `clearcoatRoughness: 0.18`
  - `sheen: 0.22`, `sheenColor: #eef7ff`
  - `iridescence: 0.70`, `iridescenceIOR: 1.42`
- **Crystals (`Mat_CUR-010-Q1_Crystal` — crown, tail, brow buds):** `THREE.MeshPhysicalMaterial`
  - `vertexColors: true`, `flatShading: true`
  - `roughness: 0.08`, `metalness: 0.0`, `ior: 1.48`
  - `transmission: 0.58`, `thickness: 0.14`
  - `clearcoat: 0.90`, `clearcoatRoughness: 0.05`
  - `iridescence: 0.85`, `iridescenceIOR: 1.46`
  - `envMapIntensity: 1.35`

Studio lighting is **never** baked into any texture or GLB.

---

## 5. Remaining Visual Differences (Honest Disclosure)

1. The user reference illustration paints slightly softer rounded outer edges on the lotus crystal tips; Q1 uses crisp micro-beveled 8-facet jewel cuts so specular facets remain sharp in both Cycles and real-time Three.js WebGL2.
2. In the reference, the far eye (`-X` side from `-50°`) sits slightly more tucked in 2D illustration perspective; on the true 3D Curlet sphere the far-eye catchlight sits very close to the edge at `-50°` yaw (cleanly attached, visible in `000°`/`315°` turntable views).
3. Actual Three.js evidence uses a self-contained Electron WebGL2 preview rig with `RoomEnvironment` and `NeutralToneMapping` matching `content/environment.json` morning/noon sun; it has **not** yet been integrated into `PocketWorld` or tested inside the full forest diorama with AO/shadows.

---

## 6. Reproducible A02-Q1 Production Recipe (For Next 6 Legendaries After Approval)

1. Supersample all hero surface textures at `4096×4096` using **pure grayscale alpha masks** (`Image.composite`) -> downsample to `2048×2048`, paired with a dedicated **Non-Color ORM roughness map** differentiating matte/satin body vs glossy motif highlights. Keep face zone 100% clear.
2. Sculpt defining Legendary silhouettes with bespoke multi-faceted geometry (never generic stacked prisms or straight equator bands). Verify orientation mathematically (negative X rotation tilts `+Z` backward to `+Y`).
3. Apply distinct multi-stop vertex-color gradients and physical dielectric/crystal separation (`transmission`, `clearcoat`, `iridescence`).
4. Validate with `qa_check.py` + Khronos `gltf-validator` (`0` err / `0` warn).
5. Render studio + habitat-daylight + 4 detail close-ups + 8-angle turntable + **exact-parity normal & blind rarity boards** + **actual Electron Three.js WebGL2** capture + exact `128/96/64 px` readability strips.

---

## 7. Skills & Tools Used

- **Skills loaded & applied:** `blender-core`, `blender-asset-qa`, `blender-animation`, `blender-pbr-materials`, `blender-sculpting`, `blender-retopology-uv`, `blender-lighting-lookdev`.
- **Tools:** Blender **5.3.0** Cycles CPU + OpenImageDenoise, Python Pillow, **Khronos `gltf-validator` (`2.0.0-dev.3.10`)**, Electron + Three.js **WebGL2**.
- Zero image-generation quota consumed. Zero external tools installed.
