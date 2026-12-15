---
name: stylized-designer-toy-art
description: Dioramates minimalist geometric designer-toy art direction - one dominant rounded body volume, measured silhouette fractions, crisp organic lobe valleys, pillowy front-to-back depth, flush facial anatomy, matte/satin vinyl softness, and metric scale <= 100 cm. Use when designing, auditing or recovering Dioramates creature body foundations.
license: MIT
metadata:
  author: dioramates-local
  version: "1.0.0"
  source: "Project-local skill grounded in Dioramates Master Bible and authoritative user references in assets/references/mons/"
---

# Stylized Designer-Toy Art (Dioramates)

Project-local art direction and silhouette-quality skill for Dioramates creatures.

## Core design principles (authoritative references take precedence)

1. **One dominant rounded body volume:**
   - Every family is a distinct minimalist geometric form — never an anatomically detailed fantasy animal, realistic pet, or humanoid.
   - Preserve strong silhouette readability at `128 px`, `96 px` and `64 px` desktop creature heights.
2. **Silhouette & organic valley discipline:**
   - Measure the reference's actual normalized height-width profile (`h = 5%..95%`) before building.
   - Preserve crisp-yet-soft organic valleys between lobes (e.g., Nimbus cumulus cloud lobes). Over-smoothing or aggressive decimation melts distinct silhouettes into generic rounded triangles.
   - Maintain lush **front-to-back depth** so side views look like plump collectible vinyl toys, never flat cookies/wafers.
3. **Flush, charming facial anatomy:**
   - Keep eyes, smile and cheeks compact, low-center and well-spaced relative to the body width.
   - Cheeks should be ultra-flush surface-conformed sculpted discs (`< 4 mm` proud, smoothly tapered rim) rather than thick hockey pucks overhanging the silhouette.
   - Eyes use smooth rounded domes with UV-painted catchlights (no detached floating spheres).
4. **Soft tactile materials without lighting cheats:**
   - Use soft matte/satin vinyl (`roughness 0.78–0.88`, `metallic 0.0`, subtle `sheen` / `subsurface` documented for Three.js).
   - Never rely on bloom, rim-light crutches or studio lighting to hide weak geometry. Always inspect in **neutral matte clay** first.
5. **Metric scale & modularity:**
   - `1 Blender unit = 1 meter`. Maximum standing height `<= 100 cm` including permanent anatomy.
   - Feet grounded precisely at `z = 0.000 m`.
   - Preserve named OMP-compatible attachment sockets (`socket_head_top`, `socket_crown_side`, `socket_face_center`, `socket_tail_root`, plus L/R helpers where variants need symmetric pairs).
6. **Review integrity:**
   - Never invent numerical similarity percentages.
   - Never claim 100% fidelity without human visual review.
   - Technical QA (`qa_check.py`, `gltf-validator`) never overrides a visual failure.
