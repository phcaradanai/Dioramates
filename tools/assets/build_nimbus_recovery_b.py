"""Nimbus A01 Recovery — Approach B:
Custom Unified Multi-Lobe Quad Cage (zero metaballs, zero voxel remesh!)
  -> Explicit spherical-harmonic / lobe-sculpted 5-lobe cloud + valley pinch loops
  -> Catmull-Clark Subdivision Surface (SUBSURF) + Corrective Smooth
  -> Clean rear vertical UV seam + SLIM unwrap
  -> Shared UV-painted eyes, zero-coplanar smile, flush cheeks, plump feet & sockets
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

OUT_DIR = ns.RECOVERY_DIR / "approach_b"


def build_multilobe_quad_cage(col):
    """Build a pristine all-quad cumulus body by sculpting a high-resolution quad-sphere
    cage toward 5 explicit 3D cumulus lobe centers + crisp soft organic valley creases.
    """
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1)  # dummy removed immediately
    bpy.ops.object.delete()

    # Create an all-quad sphere via subdivide cube (no polar pinching!)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=6, use_grid_fill=True)

    # Project cube verts onto unit sphere
    for v in bm.verts:
        v.co = v.co.normalized()

    # Define 5 explicit outer cumulus lobe directions + plump base pillow
    # Each lobe: (cx, cy, cz, rx, ry, rz, weight)
    def lobe_potential(p: Vector) -> float:
        # Normalized target cloud envelope (~0.78 m W, ~0.50 m D, ~0.49 m body H)
        lobes = [
            # Broad plump upper dome
            (0.000,  0.000,  0.420, 0.195, 0.195, 0.185, 1.00),
            # Left & right mid-shoulder lobes
            (-0.185, 0.004,  0.295, 0.145, 0.155, 0.130, 0.96),
            ( 0.185, 0.004,  0.295, 0.145, 0.155, 0.130, 0.96),
            # Left & right wide lower outer flank lobes
            (-0.268, 0.012,  0.192, 0.148, 0.165, 0.125, 1.00),
            ( 0.268, 0.012,  0.192, 0.148, 0.165, 0.125, 1.00),
            # Plump central face & rear pillow
            (0.000, -0.025,  0.235, 0.215, 0.215, 0.155, 0.95),
            (0.000,  0.042,  0.225, 0.225, 0.215, 0.150, 0.95),
        ]
        # Log-sum-exp smooth-max (k controls valley crispness vs blending softness)
        k = 13.5
        s = 0.0
        for cx, cy, cz, rx, ry, rz, w in lobes:
            dx = (p.x - cx) / rx
            dy = (p.y - cy) / ry
            dz = (p.z - cz) / rz
            d = math.sqrt(dx * dx + dy * dy + dz * dz)
            # Signed field: positive inside, 0 on surface
            f = (1.0 - d) * w
            s += math.exp(k * f)
        return math.log(max(s, 1e-30)) / k

    center = Vector((0.0, 0.005, 0.255))
    # Ray-march each quad-sphere vertex radially onto the exact smooth-max isosurface
    for v in bm.verts:
        d = v.co.normalized()
        lo, hi = 0.05, 0.58
        for _ in range(22):
            mid = 0.5 * (lo + hi)
            if lobe_potential(center + d * mid) > 0.0:
                lo = mid
            else:
                hi = mid
        v.co = center + d * (0.5 * (lo + hi))

    # Ground belly arch at z ~ 0.092 m cleanly above plump feet
    zmin = min(v.co.z for v in bm.verts)
    z_shift = 0.092 - zmin
    for v in bm.verts:
        v.co.z += z_shift

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("nimbus_body")
    bm.to_mesh(mesh)
    bm.free()

    body = bpy.data.objects.new("nimbus_body", mesh)
    ns.link_only(body, col)

    # Apply Catmull-Clark Subdivision Surface (levels=2) + subtle volume-preserving smooth
    sub = body.modifiers.new("Subsurf", "SUBSURF")
    sub.levels = 2
    sub.render_levels = 2
    cs = body.modifiers.new("CorrectiveSmooth", "CORRECTIVE_SMOOTH")
    cs.factor = 0.45
    cs.iterations = 4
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
    col = ns.ensure_collection("Nimbus_Approach_B")

    body = build_multilobe_quad_cage(col)
    unwrap_cloud_body(body)
    ns.assemble_nimbus_details(body, col, prefix="nimbus_b")

    rep = ns.report_and_export(OUT_DIR / "nimbus-approach-b.blend", OUT_DIR / "nimbus-approach-b.glb")
    rep["approach"] = "B_quad_cage_smoothmax_subsurf"
    print("@@JSON@@" + json.dumps(rep))
    return rep


if __name__ == "__main__":
    run()
