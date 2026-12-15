"""Grubbin editable 3D source model (Blender 5.3.0) — faithful to user reference:
assets/references/mons/Cute Mochi Seal with Starry Nose.png

Unique geometry: low wide earless rounded mochi dome + 2 chunky front oval nub feet
+ 1 compact plump 5-point rounded pastel coral star nose (replaces U-smile).
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Vector

SCRIPT = next(
    (a for a in sys.argv if a.endswith("build_grubbin_source.py")),
    os.path.join(os.getcwd(), "tools", "assets", "build_grubbin_source.py"),
)
ROOT = os.path.abspath(os.path.join(os.path.dirname(SCRIPT), "..", ".."))
sys.path.insert(0, os.path.dirname(SCRIPT))
import _creature_studio as cs  # noqa: E402

COL_BODY = "#FFE0BC"
COL_STAR = "#FFA298"
COL_CHEEK = "#FFA69A"
COL_INK = "#3D2520"

DOME_RX = 0.305   # width ~0.61 m
DOME_RY = 0.265   # depth ~0.53 m
DOME_H = 0.438    # height ~0.448 m


def build_mochi_dome(col, mat_body):
    """Weighted grounded mochi dome resting flat and heavy right onto z = 0.000 m (no hovering gap)."""
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=32, radius=1.0, location=(0, 0, 0))
    ob = bpy.context.active_object
    ob.name = "grubbin_body"
    ob.data.name = "grubbin_body"
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    for v in bm.verts:
        ux, uy, uz = v.co.x, v.co.y, v.co.z
        if uz >= 0:
            t = uz
            bulge = 1.0 + 0.06 * (1.0 - t)
            x = ux * DOME_RX * bulge
            y = uy * DOME_RY * bulge
            z = 0.125 + (t ** 0.92) * (DOME_H - 0.125)
        else:
            # Broad heavy grounded cushion with soft generous perimeter fillet down to exact z = 0.000 m
            t = -uz  # 0 equator .. 1 bottom
            # Stay wide out to t ~ 0.85, then tuck gently inward across flat bottom
            bulge = 1.06 - 0.06 * (t ** 2.6)
            if t > 0.72:
                u = (t - 0.72) / 0.28
                bulge *= 1.0 - 0.22 * (u * u)
            x = ux * DOME_RX * bulge
            y = uy * DOME_RY * bulge
            # Smooth rapid drop to flat weighted contact plane at z = 0.000 m
            z = 0.125 * max(0.0, 1.0 - (t ** 0.42))
        v.co = Vector((x, y, z))
    # Clamp exact grounded floor contact
    min_z = min(v.co.z for v in bm.verts)
    for v in bm.verts:
        v.co.z -= min_z
    bm.normal_update()
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.materials.append(mat_body)
    cs.smooth_shade(ob)
    cs.add_smart_uv(ob)
    cs.link_to_collection(ob, col)
    return ob


def build_star_nose(bvh, col, mat_star):
    """Plump 5-point rounded 3D pillow-star nose centered between the eyes."""
    loc, normal, _, _ = bvh.ray_cast(Vector((0.0, -2.0, 0.242)), Vector((0.0, 1.0, 0.0)))
    if loc is None:
        raise RuntimeError("grubbin_nose: raycast missed body")
    normal = normal.normalized()

    bm = bmesh.new()
    n_pts = 10
    outer_r = 0.054
    inner_r = 0.021
    verts = []
    for i in range(n_pts):
        ang = math.radians(90.0 + i * (360.0 / n_pts))
        r = outer_r if i % 2 == 0 else inner_r
        verts.append(bm.verts.new((math.cos(ang) * r, 0.0, math.sin(ang) * r)))
    bm.faces.new(verts)
    me = bpy.data.meshes.new("grubbin_nose")
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new("grubbin_nose", me)
    bpy.context.scene.collection.objects.link(ob)

    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob

    sol = ob.modifiers.new("Solidify", type="SOLIDIFY")
    sol.thickness = 0.032
    sol.offset = 0.0
    bpy.ops.object.modifier_apply(modifier=sol.name)

    bev = ob.modifiers.new("Bevel", type="BEVEL")
    bev.width = 0.0065
    bev.segments = 2
    bev.limit_method = "ANGLE"
    bpy.ops.object.modifier_apply(modifier=bev.name)

    sub = ob.modifiers.new("Subsurf", type="SUBSURF")
    sub.levels = 1
    sub.render_levels = 1
    bpy.ops.object.modifier_apply(modifier=sub.name)

    # Soft outward pillow puff on the front (-Y) star center for plush 3D volume
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    for v in bm.verts:
        rad = math.sqrt(v.co.x * v.co.x + v.co.z * v.co.z)
        puff = max(0.0, 1.0 - (rad / outer_r) ** 1.6) * 0.011
        if v.co.y < 0:
            v.co.y -= puff
    bm.normal_update()
    bm.to_mesh(ob.data)
    bm.free()

    ob.rotation_mode = "QUATERNION"
    ob.rotation_quaternion = normal.to_track_quat("-Y", "Z")
    ob.location = loc + normal * 0.006
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    ob.data.materials.append(mat_star)
    cs.smooth_shade(ob)
    cs.add_smart_uv(ob)
    cs.link_to_collection(ob, col)
    return ob


def run():
    cs.clean_scene()
    col = bpy.data.collections.new("Grubbin")
    bpy.context.scene.collection.children.link(col)

    mat_body = cs.make_vinyl_material("Mat_Grubbin_Body", COL_BODY, roughness=0.65, spec_ior=0.25, sheen=0.18, sss=0.14)
    mat_star = cs.make_vinyl_material("Mat_Grubbin_Star", COL_STAR, roughness=0.62, spec_ior=0.28, sheen=0.14, sss=0.12)
    mat_cheek = cs.make_vinyl_material("Mat_Grubbin_Cheek", COL_CHEEK, roughness=0.68, spec_ior=0.22, sheen=0.12, sss=0.10)
    mat_ink = cs.make_vinyl_material("Mat_Grubbin_Ink", COL_INK, roughness=0.36, spec_ior=0.38, sheen=0.05, sss=0.0)

    root = bpy.data.objects.new("grubbin_root", None)
    root.empty_display_type = "PLAIN_AXES"
    col.objects.link(root)

    body = build_mochi_dome(col, mat_body)
    bvh = cs.make_body_bvh(body)

    parts = [
        body,
        cs.build_oval_foot("grubbin_foot_l", (-0.155, -0.205), 0.068, 0.072, 0.106, 8.0, col, mat_body),
        cs.build_oval_foot("grubbin_foot_r", (0.155, -0.205), 0.068, 0.072, 0.106, -8.0, col, mat_body),
        cs.build_surface_eye("grubbin_eye_l", bvh, -0.095, 0.264, 0.019, 0.014, col, mat_ink),
        cs.build_surface_eye("grubbin_eye_r", bvh, 0.095, 0.264, 0.019, 0.014, col, mat_ink),
        build_star_nose(bvh, col, mat_star),
        cs.build_surface_cheek("grubbin_cheek_l", bvh, -0.155, 0.210, 0.044, 0.0040, col, mat_cheek),
        cs.build_surface_cheek("grubbin_cheek_r", bvh, 0.155, 0.210, 0.044, 0.0040, col, mat_cheek),
    ]
    for p in parts:
        p.parent = root

    sockets = [
        cs.add_socket("socket_head_top", (0.0, 0.0, DOME_H), root, col),
        cs.add_socket("socket_snout", (0.0, -0.255, 0.258), root, col),
        cs.add_socket("socket_face_center", (0.0, -0.255, 0.258), root, col),
        cs.add_socket("socket_tail_root", (0.0, DOME_RY, 0.130), root, col),
    ]

    bpy.context.view_layer.update()
    bounds = cs.compute_bounds(parts)
    cs.export_render_and_qa("grubbin", ROOT, root, parts, sockets, bounds, tq_yaw_deg=24.0, cam_dist=2.12)


run()
