"""Noctule editable 3D source model (Blender 5.3.0) — faithful to user reference:
assets/references/mons/Cute Lavender Cat Cube with Mint Wings.png

Unique geometry: generously beveled lavender rounded cube + 4 corner oval feet
+ 2 compact triangular corner ears (peach inner pad) + 2 thick 3-lobed aqua-mint wing flaps.
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Euler, Vector

SCRIPT = next(
    (a for a in sys.argv if a.endswith("build_noctule_source.py")),
    os.path.join(os.getcwd(), "tools", "assets", "build_noctule_source.py"),
)
ROOT = os.path.abspath(os.path.join(os.path.dirname(SCRIPT), "..", ".."))
sys.path.insert(0, os.path.dirname(SCRIPT))
import _creature_studio as cs  # noqa: E402

COL_BODY = "#DEC5FA"
COL_INNER = "#FFC4BE"
COL_WING = "#ACE8E0"
COL_CHEEK = "#FFA6A0"
COL_INK = "#3D2520"

CUBE_W, CUBE_D, CUBE_H = 0.46, 0.43, 0.44
CUBE_CENTER = Vector((0.0, 0.0, 0.282))  # z: 0.062 .. 0.502


def build_rounded_cube(col, mat_body):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, 0))
    ob = bpy.context.active_object
    ob.name = "noctule_body"
    ob.data.name = "noctule_body"
    ob.scale = (CUBE_W, CUBE_D, CUBE_H)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

    bev = ob.modifiers.new("Bevel", type="BEVEL")
    bev.width = 0.112
    bev.segments = 7
    bev.limit_method = "NONE"
    bev.harden_normals = False
    bpy.ops.object.modifier_apply(modifier=bev.name)

    # Subtle cozy vinyl pillow inflation on flat faces
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    for v in bm.verts:
        nx, ny, nz = v.co.x / (CUBE_W * 0.5), v.co.y / (CUBE_D * 0.5), v.co.z / (CUBE_H * 0.5)
        inflate = 1.0 + 0.045 * (1.0 - max(abs(nx), abs(ny), abs(nz)) ** 2 * 0.6)
        v.co = Vector((v.co.x * inflate, v.co.y * inflate, v.co.z * inflate)) + CUBE_CENTER
    bm.normal_update()
    bm.to_mesh(ob.data)
    bm.free()

    ob.data.materials.append(mat_body)
    cs.smooth_shade(ob)
    cs.add_smart_uv(ob)
    cs.link_to_collection(ob, col)
    return ob


def build_cat_ear(name, sign_x, col, mat_body, mat_inner):
    """Softened plump rounded triangular ear with smooth peach-pink inner cushion pad."""
    bpy.ops.mesh.primitive_uv_sphere_add(segments=28, ring_count=18, radius=1.0, location=(0, 0, 0))
    ob = bpy.context.active_object
    ob.name = name
    ob.data.name = name
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    w, d, h = 0.094, 0.056, 0.146
    for v in bm.verts:
        ux, uy, uz = v.co.x, v.co.y, v.co.z
        t = (uz + 1.0) * 0.5
        # Softer, broader rounded ear with gentler dome tip
        tri_w = 1.16 - 0.78 * (t ** 1.25)
        x = ux * w * max(0.30, tri_w)
        y = uy * d * (0.98 - 0.22 * t)
        z = t * h
        v.co = Vector((x, y, z))
    bm.normal_update()
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.materials.append(mat_body)
    cs.smooth_shade(ob)

    # Smooth rounded inner triangular cushion pad on front (-Y)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=10, radius=1.0, location=(0, 0, 0))
    inner = bpy.context.active_object
    bm_i = bmesh.new()
    bm_i.from_mesh(inner.data)
    for v in bm_i.verts:
        ux, uy, uz = v.co.x, v.co.y, v.co.z
        t = (uy + 1.0) * 0.5
        tri_w = 1.10 - 0.76 * (t ** 1.25)
        lx = ux * (w * 0.56) * max(0.28, tri_w)
        lz = 0.022 + t * (h * 0.62)
        ly = -0.050 * (0.98 - 0.22 * (lz / h)) - (0.006 if uz >= 0 else -0.012)
        v.co = Vector((lx, ly, lz))
    bm_i.normal_update()
    bm_i.to_mesh(inner.data)
    bm_i.free()
    inner.data.materials.append(mat_inner)
    cs.smooth_shade(inner)

    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    inner.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.join()

    ob.rotation_euler = Euler((math.radians(4.0), math.radians(sign_x * 10.0), math.radians(-sign_x * 8.0)), "XYZ")
    ob.location = (sign_x * 0.138, -0.055, 0.455)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    cs.smooth_shade(ob)
    cs.add_smart_uv(ob)
    cs.link_to_collection(ob, col)
    return ob


def build_wing_flap(name, sign_x, col, mat_wing):
    """Thicker sculpted 3-lobed scalloped aqua-mint wing flap with plush rounded edges."""
    # Natural flowing arched top + 3 smooth scalloped lower lobes
    pts_2d = [
        (0.00, -0.072),
        (0.028, -0.098),
        (0.056, -0.088),
        (0.078, -0.056),
        (0.104, -0.094),
        (0.132, -0.082),
        (0.156, -0.046),
        (0.188, -0.068),
        (0.214, -0.030),
        (0.208, 0.026),
        (0.172, 0.080),
        (0.114, 0.114),
        (0.052, 0.102),
        (0.00, 0.064),
    ]
    bm = bmesh.new()
    verts = [bm.verts.new((sign_x * px, 0.0, pz)) for px, pz in pts_2d]
    bm.faces.new(verts if sign_x > 0 else list(reversed(verts)))
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)

    # Solidify thicker + generous smooth bevel + Subsurf for sculpted plush vinyl volume
    sol = ob.modifiers.new("Solidify", type="SOLIDIFY")
    sol.thickness = 0.066
    sol.offset = 0.0
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier=sol.name)

    bev = ob.modifiers.new("Bevel", type="BEVEL")
    bev.width = 0.014
    bev.segments = 2
    bev.limit_method = "ANGLE"
    bpy.ops.object.modifier_apply(modifier=bev.name)

    sub = ob.modifiers.new("Subsurf", type="SUBSURF")
    sub.levels = 1
    sub.render_levels = 1
    bpy.ops.object.modifier_apply(modifier=sub.name)

    # Subtle sculpted taper: plump near wing root, softly rounded at outer tip
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    for v in bm.verts:
        out_frac = max(0.0, min(1.0, abs(v.co.x) / 0.21))
        arch_boost = 1.0 + 0.18 * max(0.0, v.co.z / 0.11)
        v.co.y *= (1.12 - 0.34 * out_frac) * arch_boost
    bm.normal_update()
    bm.to_mesh(ob.data)
    bm.free()

    ob.rotation_euler = Euler((0.0, math.radians(-sign_x * 5.0), math.radians(sign_x * 11.0)), "XYZ")
    ob.location = (sign_x * (CUBE_W * 0.44), 0.02, 0.295)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    ob.data.materials.append(mat_wing)
    cs.smooth_shade(ob)
    cs.add_smart_uv(ob)
    cs.link_to_collection(ob, col)
    return ob


def run():
    cs.clean_scene()
    col = bpy.data.collections.new("Noctule")
    bpy.context.scene.collection.children.link(col)

    mat_body = cs.make_vinyl_material("Mat_Noctule_Body", COL_BODY, roughness=0.64, spec_ior=0.26, sheen=0.18, sss=0.14)
    mat_inner = cs.make_vinyl_material("Mat_Noctule_Inner", COL_INNER, roughness=0.68, spec_ior=0.22, sheen=0.12, sss=0.10)
    mat_wing = cs.make_vinyl_material("Mat_Noctule_Wing", COL_WING, roughness=0.62, spec_ior=0.28, sheen=0.16, sss=0.12)
    mat_cheek = cs.make_vinyl_material("Mat_Noctule_Cheek", COL_CHEEK, roughness=0.68, spec_ior=0.22, sheen=0.12, sss=0.10)
    mat_ink = cs.make_vinyl_material("Mat_Noctule_Ink", COL_INK, roughness=0.36, spec_ior=0.38, sheen=0.05, sss=0.0)

    root = bpy.data.objects.new("noctule_root", None)
    root.empty_display_type = "PLAIN_AXES"
    col.objects.link(root)

    body = build_rounded_cube(col, mat_body)
    bvh = cs.make_body_bvh(body)

    parts = [
        body,
        build_cat_ear("noctule_ear_l", -1, col, mat_body, mat_inner),
        build_cat_ear("noctule_ear_r", 1, col, mat_body, mat_inner),
        build_wing_flap("noctule_wing_l", -1, col, mat_wing),
        build_wing_flap("noctule_wing_r", 1, col, mat_wing),
        cs.build_oval_foot("noctule_foot_fl", (-0.142, -0.122), 0.056, 0.058, 0.112, 8.0, col, mat_body),
        cs.build_oval_foot("noctule_foot_fr", (0.142, -0.122), 0.056, 0.058, 0.112, -8.0, col, mat_body),
        cs.build_oval_foot("noctule_foot_bl", (-0.142, 0.122), 0.056, 0.058, 0.112, 6.0, col, mat_body),
        cs.build_oval_foot("noctule_foot_br", (0.142, 0.122), 0.056, 0.058, 0.112, -6.0, col, mat_body),
        cs.build_surface_eye("noctule_eye_l", bvh, -0.088, 0.300, 0.0195, 0.014, col, mat_ink),
        cs.build_surface_eye("noctule_eye_r", bvh, 0.088, 0.300, 0.0195, 0.014, col, mat_ink),
        cs.build_surface_cheek("noctule_cheek_l", bvh, -0.142, 0.258, 0.042, 0.0040, col, mat_cheek),
        cs.build_surface_cheek("noctule_cheek_r", bvh, 0.142, 0.258, 0.042, 0.0040, col, mat_cheek),
        cs.build_surface_mouth("noctule_mouth", bvh, 0.274, 0.026, 0.015, 0.0052, col, mat_ink),
    ]
    for p in parts:
        p.parent = root

    sockets = [
        cs.add_socket("socket_head_top", (0.0, 0.0, CUBE_CENTER.z + CUBE_H * 0.5), root, col),
        cs.add_socket("socket_ear_l", (-0.138, -0.055, 0.455), root, col),
        cs.add_socket("socket_ear_r", (0.138, -0.055, 0.455), root, col),
        cs.add_socket("socket_wing_l", (-CUBE_W * 0.48, 0.02, 0.295), root, col),
        cs.add_socket("socket_wing_r", (CUBE_W * 0.48, 0.02, 0.295), root, col),
        cs.add_socket("socket_face_center", (0.0, -CUBE_D * 0.5, 0.290), root, col),
        cs.add_socket("socket_tail_root", (0.0, CUBE_D * 0.5, 0.180), root, col),
    ]

    bpy.context.view_layer.update()
    bounds = cs.compute_bounds(parts)
    cs.export_render_and_qa("noctule", ROOT, root, parts, sockets, bounds, tq_yaw_deg=26.0, cam_dist=2.28)


run()
