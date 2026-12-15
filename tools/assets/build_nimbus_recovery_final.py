"""Nimbus A01 Recovery — FINAL SELECTED CANDIDATE (Approach B calibrated).

Selected Method: Approach B (Unified Multi-Lobe Quad Cage + Smooth-Max Isosurface
  + Catmull-Clark Subdivision Surface + Corrective Smooth).

Single bounded calibration pass vs Approach B raw:
1. Stronger smooth-max crispness (k = 21.0) & distinct lobe offsets so all 5 cumulus puffs
   (broad upper dome + 2 mid-shoulders + 2 wide lower outer flanks) read clearly with lush soft valleys.
2. Lowered cloud belly arch (z = 0.042 m) and shorter/wider plump sky-blue ovoid feet tucked beneath
   the belly so they read as adorable nubs rather than tall stilts.
3. Plush front-to-back pillow depth (~49–50 cm) matching side-profile fullness.
4. Refined facial spacing: smaller cute U-smile nestled tightly between UV-painted glossy eyes,
   and ultra-flush rounder pastel coral cheeks.
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools" / "assets"))

import nimbus_recovery_shared as ns  # noqa: E402

OUT_DIR = ns.RECOVERY_DIR


def build_calibrated_cloud_body(col):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=7, use_grid_fill=True)
    for v in bm.verts:
        v.co = v.co.normalized()

    def smin(a: float, b: float, h: float) -> float:
        t = max(h - abs(a - b), 0.0) / h
        return min(a, b) - t * t * h * 0.25

    def sd_ellipsoid(p: Vector, c: tuple[float, float, float], r: tuple[float, float, float]) -> float:
        dx = (p.x - c[0]) / r[0]
        dy = (p.y - c[1]) / r[1]
        dz = (p.z - c[2]) / r[2]
        k0 = math.sqrt(dx * dx + dy * dy + dz * dz)
        if k0 < 1e-8:
            return -min(r)
        k1 = math.sqrt((dx / r[0]) ** 2 + (dy / r[1]) ** 2 + (dz / r[2]) ** 2)
        return k0 * (k0 - 1.0) / max(k1, 1e-8)

    def sdf_cloud(p: Vector) -> float:
        # 5 crisp outer cumulus lobes (h = 0.046 m silky designer-toy valley fillet)
        d_top = sd_ellipsoid(p, (0.000, 0.000, 0.405), (0.172, 0.178, 0.172))
        d_ml  = sd_ellipsoid(p, (-0.205, 0.004, 0.300), (0.125, 0.145, 0.120))
        d_mr  = sd_ellipsoid(p, ( 0.205, 0.004, 0.300), (0.125, 0.145, 0.120))
        d_bl  = sd_ellipsoid(p, (-0.285, 0.012, 0.178), (0.130, 0.155, 0.122))
        d_br  = sd_ellipsoid(p, ( 0.285, 0.012, 0.178), (0.130, 0.155, 0.122))
        # Plump central face-belly & rear pillow cushions (lush ~49-51 cm depth)
        d_face = sd_ellipsoid(p, (0.000, -0.022, 0.205), (0.195, 0.205, 0.155))
        d_rear = sd_ellipsoid(p, (0.000,  0.045, 0.215), (0.210, 0.195, 0.155))

        d = smin(d_top, d_ml, 0.048)
        d = smin(d, d_mr, 0.048)
        d = smin(d, d_bl, 0.046)
        d = smin(d, d_br, 0.046)
        d = smin(d, d_face, 0.072)
        d = smin(d, d_rear, 0.072)
        return d

    center = Vector((0.0, 0.005, 0.235))
    for v in bm.verts:
        d = v.co.normalized()
        lo, hi = 0.05, 0.56
        for _ in range(26):
            mid = 0.5 * (lo + hi)
            if sdf_cloud(center + d * mid) < 0.0:
                lo = mid
            else:
                hi = mid
        v.co = center + d * (0.5 * (lo + hi))

    # Seat lower cloud belly cleanly at z = 0.048 m so plump sky-blue feet peek out cleanly
    zmin = min(v.co.z for v in bm.verts)
    z_shift = 0.048 - zmin
    for v in bm.verts:
        v.co.z += z_shift

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("nimbus_body")
    bm.to_mesh(mesh)
    bm.free()

    body = bpy.data.objects.new("nimbus_body", mesh)
    ns.link_only(body, col)

    # Catmull-Clark Subdivision Surface (levels=2) + light corrective smooth preserving valleys
    sub = body.modifiers.new("Subsurf", "SUBSURF")
    sub.levels = 2
    sub.render_levels = 2
    cs = body.modifiers.new("CorrectiveSmooth", "CORRECTIVE_SMOOTH")
    cs.factor = 0.22
    cs.iterations = 2
    cs.use_only_smooth = True

    bpy.ops.object.select_all(action="DESELECT")
    body.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.modifier_apply(modifier=sub.name)
    bpy.ops.object.modifier_apply(modifier=cs.name)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    ns.set_smooth(body)
    return body


def unwrap_cloud_body(ob):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    zmax = max(v.co.z for v in bm.verts)
    for e in bm.edges:
        v1, v2 = e.verts[0].co, e.verts[1].co
        mid_x = 0.5 * (v1.x + v2.x)
        mid_y = 0.5 * (v1.y + v2.y)
        mid_z = 0.5 * (v1.z + v2.z)
        if mid_y > 0.05 and abs(mid_x) < 0.015 and mid_z < zmax * 0.90:
            e.seam = True
    bm.to_mesh(ob.data)
    bm.free()

    if not ob.data.uv_layers:
        ob.data.uv_layers.new(name="UVMap")
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    try:
        bpy.ops.uv.unwrap(method="MINIMUM_STRETCH", fill_holes=True, correct_aspect=True, margin=0.012)
    except Exception:
        bpy.ops.uv.unwrap(method="ANGLE_BASED", fill_holes=True, correct_aspect=True, margin=0.012)
    bpy.ops.uv.pack_islands(rotate=True, scale=True, shape_method="AABB", margin=0.012)
    bpy.ops.object.mode_set(mode="OBJECT")


def run():
    ns.clear_scene()
    col = ns.ensure_collection("Nimbus_Recovery_Final")

    body = build_calibrated_cloud_body(col)
    unwrap_cloud_body(body)

    # Assemble calibrated face, shorter plump feet, textures & sockets
    bvh = ns.build_body_bvh(body)
    deps = bpy.context.evaluated_depsgraph_get()
    ev = body.evaluated_get(deps)
    zmax = max((ev.matrix_world @ v.co).z for v in ev.data.vertices)

    color_path, orm_path = ns.generate_cloud_textures(body, prefix="nimbus_recovery_final", tex_size=1024)
    eye_path = ns.generate_eye_texture(ns.TEX_DIR / "nimbus_eye_basecolor.png", size=512)

    body_mat = ns.make_cloud_material("mat_nimbus_cloud_body", color_path, orm_path)
    eye_mat = ns.make_eye_material("mat_nimbus_eye_gloss", eye_path)
    mouth_mat = ns.make_matte_vinyl_material("mat_nimbus_mouth", ns.EYE_ESPRESSO, roughness=0.42)
    cheek_mat = ns.make_matte_vinyl_material("mat_nimbus_cheek", ns.CHEEK_CORAL, roughness=0.80)
    foot_mat = ns.make_matte_vinyl_material("mat_nimbus_foot", ns.FOOT_SKY, roughness=0.76)

    body.data.materials.clear()
    body.data.materials.append(body_mat)

    # Refined face proportions matched to reference
    eye_z = zmax * 0.515
    eye_x = 0.098
    eye_r = 0.0235
    ns.create_uv_eye("nimbus_eye_l", bvh, -eye_x, eye_z, eye_r, eye_mat, col)
    ns.create_uv_eye("nimbus_eye_r", bvh,  eye_x, eye_z, eye_r, eye_mat, col)

    # Cute compact watertight smile nestled tightly between eyes (0 coplanar pairs!)
    ns.create_capsule_smile("nimbus_mouth", bvh, z_center=zmax * 0.450, half_w=0.030, dip=0.020, radius=0.0072, mat=mouth_mat, col=col)

    # Ultra-flush rounder pastel coral cheeks
    cheek_z = zmax * 0.432
    cheek_x = 0.156
    ns.create_flush_cheek("nimbus_cheek_l", bvh, -cheek_x, cheek_z, rx=0.044, rz=0.039, mat=cheek_mat, col=col)
    ns.create_flush_cheek("nimbus_cheek_r", bvh,  cheek_x, cheek_z, rx=0.044, rz=0.039, mat=cheek_mat, col=col)

    # Shorter plump sky-blue ovoid nub feet tucked cleanly under the cloud belly
    ns.create_plump_foot("nimbus_foot_l", -0.168, -0.015, rx=0.068, ry=0.072, height=0.105, mat=foot_mat, col=col)
    ns.create_plump_foot("nimbus_foot_r",  0.168, -0.015, rx=0.068, ry=0.072, height=0.105, mat=foot_mat, col=col)

    ns.add_nimbus_sockets(body, col)

    rep = ns.report_and_export(OUT_DIR / "nimbus-recovery-source.blend", OUT_DIR / "nimbus-recovery-source.glb")
    rep["selected_approach"] = "B_calibrated_quad_cage_smoothmax_subsurf"
    print("@@JSON@@" + json.dumps(rep))
    return rep


if __name__ == "__main__":
    run()
