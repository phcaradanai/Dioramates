---
name: blender-organic-curves
description: Bézier and spline curve-based organic anatomy in Blender 5.3 - swept variable-radius tubes, tapered horns, curled tails, smiles, petals, smoke wisps and hemispherical end-caps with zero coplanar cap pairs and smooth attachment transitions. Use when modeling curved creature anatomy where straight cones or primitive cylinders flatten the silhouette.
license: MIT
metadata:
  author: dioramates-local
  version: "1.0.0"
  source: "Project-local skill grounded in Blender 5.3 bpy.types.Curve / bmesh API"
---

# Blender Organic Curves

Project-local capability skill for modeling curved, plump, toy-like organic anatomy in Blender 5.3 headless Python (`bpy` + `bmesh`).

## When to use
- Curved horns, ears, petals, tails, smoke wisps, wind crests, halos, eyebrows and creature smiles.
- Anytime a straight cone, flat disc or un-capped `Curve` would create pinched tips, sharp corners or coplanar cap artifacts.

## Rules & verified techniques

1. **Prefer explicit `bmesh` swept rings over raw bevelled curves when watertight caps matter.**
   - Sample a cubic Bézier or Catmull-Rom spine at `N` stations (typically 16–32).
   - Compute a rotation-minimizing frame (parallel transport) at each station so the cross-section never twists/flips across inflection points.
   - Vary radius smoothly along `t ∈ [0, 1]` using a soft easing envelope (never a linear cone ending in zero radius — zero-radius poles cause degenerate faces and pinched specular highlights!).
2. **Hemispherical rounded end-caps (zero coplanar pairs):**
   - Replace flat n-gon end-caps with 2–4 concentric tapered dome rings converging to a single pole vertex (or rounded small quad cap).
   - For smiles/brows (e.g., Nimbus mouth), a swept capsule with hemispherical ends produces **0 internal coplanar pairs** and passes `qa_check.py` cleanly.
3. **Organic attachment transitions:**
   - Seat the curve root slightly inside the parent body volume (10–25% of root radius) with a gentle flare so there is no floating seam or abrupt step from any camera angle.
   - Keep mouth/brow curves flush to the curved body surface by projecting every spine point onto the parent body surface (raycast or closest-point-on-mesh) before offsetting outward by half the tube radius minus a small embed (`0.002–0.004 m`).
4. **Cleanup before UV / QA:**
   - `bmesh.ops.recalc_face_normals(bm, faces=bm.faces)`
   - `bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)`
   - `bmesh.ops.dissolve_degenerate(bm, dist=1e-6, edges=bm.edges)`
   - Set smooth shading (`poly.use_smooth = True`) on all faces.
5. **Blender 5.3 notes:**
   - If using `bpy.types.Curve`, set `curve.bevel_mode = 'ROUND'`, `curve.use_fill_caps = True`, convert to mesh, then immediately weld/clean caps to verify zero coplanar/degenerate faces.
   - Never use `material.use_nodes`. Find Principled BSDF with `n.type == "BSDF_PRINCIPLED"`.
