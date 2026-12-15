"""Puddlim editable 3D source model (Blender 5.3.0) — faithful to user reference:
assets/references/mons/Kawaii Aqua Blob Whale in Studio Light.png

Unique geometry: horizontal rounded capsule loaf + 4 short oval legs + compact flat oval paddle tail.
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Euler, Vector

SCRIPT = next(
    (a for a in sys.argv if a.endswith("build_puddlim_source.py")),
    os.path.join(os.getcwd(), "tools", "assets", "build_puddlim_source.py"),
)
ROOT = os.path.abspath(os.path.join(os.path.dirname(SCRIPT), "..", ".."))
sys.path.insert(0, os.path.dirname(SCRIPT))
import _creature_studio as cs  # noqa: E402

COL_BODY = "#AEE5DF"
COL_PINK = "#FFA8B0"
COL_INK = "#3D2520"

# Horizontal rounded capsule loaf (front -Y, rear +Y)
BODY_CENTER = Vector((0.0, -0.04, 0.220))
BODY_RX = 0.228   # width ~0.456 m
BODY_RY = 0.365   # length ~0.730 m (capsule before tail)
BODY_RZ = 0.194   # height ~0.388 m (z: 0.045 .. 0.414)


def build_body(col, mat_body):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=44, ring_count=28, radius=1.0, location=(0, 0, 0))
    ob = bpy.context.active_object
    ob.name = "puddlim_body"
    ob.data.name = "puddlim_body"
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    for v in bm.verts:
        ux, uy, uz = v.co.x, v.co.y, v.co.z
        # Stretch into a smooth plump rounded capsule loaf (superellipsoid elongation along Y)
        sy = math.copysign(abs(uy) ** 0.72, uy)
        # Slightly softer wider top arch & gently flatter belly
        sz = uz * (1.0 if uz >= 0 else 0.90)
        sx = ux * (1.0 + 0.08 * (1.0 - uy * uy))
        x = sx * BODY_RX
        y = sy * BODY_RY
        z = sz * BODY_RZ
        v.co = Vector((x, y, z)) + BODY_CENTER
    bm.normal_update()
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.materials.append(mat_body)
    cs.smooth_shade(ob)
    cs.add_smart_uv(ob)
    cs.link_to_collection(ob, col)
    return ob


def build_paddle_tail(col, mat_body):
    """Compact smooth thick flat-rounded oval paddle tail extending cleanly from the rear dome."""
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=18, radius=1.0, location=(0, 0, 0))
    ob = bpy.context.active_object
    ob.name = "puddlim_tail"
    ob.data.name = "puddlim_tail"
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    for v in bm.verts:
        ux, uy, uz = v.co.x, v.co.y, v.co.z
        # Paddle widens gently toward tip (+Y) and has generous rounded thickness
        t = (uy + 1.0) * 0.5  # 0 root .. 1 tip
        w_prof = 0.62 + 0.45 * math.sin(min(1.0, t * 0.92) * math.pi * 0.72)
        h_prof = 0.72 + 0.36 * math.sin(min(1.0, t * 0.95) * math.pi * 0.70)
        x = ux * 0.046 * w_prof
        y = t * 0.235
        z = uz * 0.098 * h_prof
        v.co = Vector((x, y, z))
    bm.normal_update()
    bm.to_mesh(ob.data)
    bm.free()
    # Seated into the rear capsule dome and angled gently upward like the reference
    ob.rotation_euler = Euler((math.radians(15.0), 0.0, 0.0), "XYZ")
    ob.location = (0.0, BODY_CENTER.y + BODY_RY - 0.068, BODY_CENTER.z + 0.015)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    ob.data.materials.append(mat_body)
    cs.smooth_shade(ob)
    cs.add_smart_uv(ob)
    cs.link_to_collection(ob, col)
    return ob


def run():
    cs.clean_scene()
    col = bpy.data.collections.new("Puddlim")
    bpy.context.scene.collection.children.link(col)

    mat_body = cs.make_vinyl_material("Mat_Puddlim_Body", COL_BODY, roughness=0.62, spec_ior=0.28, sheen=0.16, sss=0.14)
    mat_pink = cs.make_vinyl_material("Mat_Puddlim_Pink", COL_PINK, roughness=0.68, spec_ior=0.22, sheen=0.12, sss=0.10)
    mat_ink = cs.make_vinyl_material("Mat_Puddlim_Ink", COL_INK, roughness=0.36, spec_ior=0.38, sheen=0.05, sss=0.0)

    root = bpy.data.objects.new("puddlim_root", None)
    root.empty_display_type = "PLAIN_AXES"
    col.objects.link(root)

    body = build_body(col, mat_body)
    bvh = cs.make_body_bvh(body)

    parts = [
        body,
        build_paddle_tail(col, mat_body),
        cs.build_oval_foot("puddlim_foot_fl", (-0.118, -0.225), 0.050, 0.054, 0.105, 8.0, col, mat_body),
        cs.build_oval_foot("puddlim_foot_fr", (0.118, -0.225), 0.050, 0.054, 0.105, -8.0, col, mat_body),
        cs.build_oval_foot("puddlim_foot_bl", (-0.118, 0.145), 0.050, 0.054, 0.105, 6.0, col, mat_body),
        cs.build_oval_foot("puddlim_foot_br", (0.118, 0.145), 0.050, 0.054, 0.105, -6.0, col, mat_body),
        cs.build_surface_eye("puddlim_eye_l", bvh, -0.072, 0.224, 0.0175, 0.013, col, mat_ink),
        cs.build_surface_eye("puddlim_eye_r", bvh, 0.072, 0.224, 0.0175, 0.013, col, mat_ink),
        cs.build_surface_cheek("puddlim_cheek_l", bvh, -0.124, 0.188, 0.036, 0.0038, col, mat_pink),
        cs.build_surface_cheek("puddlim_cheek_r", bvh, 0.124, 0.188, 0.036, 0.0038, col, mat_pink),
        cs.build_surface_mouth("puddlim_mouth", bvh, 0.202, 0.023, 0.013, 0.0048, col, mat_ink),
    ]
    for p in parts:
        p.parent = root

    sockets = [
        cs.add_socket("socket_head_top", (0.0, -0.19, BODY_CENTER.z + BODY_RZ), root, col),
        cs.add_socket("socket_back_center", (0.0, BODY_CENTER.y, BODY_CENTER.z + BODY_RZ), root, col),
        cs.add_socket("socket_face_center", (0.0, BODY_CENTER.y - BODY_RY, 0.214), root, col),
        cs.add_socket("socket_tail_root", (0.0, BODY_CENTER.y + BODY_RY - 0.04, BODY_CENTER.z + 0.015), root, col),
    ]

    bpy.context.view_layer.update()
    bounds = cs.compute_bounds(parts)
    cs.export_render_and_qa("puddlim", ROOT, root, parts, sockets, bounds, tq_yaw_deg=60.0, cam_dist=2.35)


run()
