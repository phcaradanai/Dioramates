"""Cinderpuff editable 3D source model (Blender 5.3.0) — faithful to user reference:
assets/references/mons/Pastel Apricot Monster with Coral Horns.png

Unique geometry: plump rounded triangular / mochi-mountain gumdrop + 4 chunky oval feet + 2 smooth curved coral horns.
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Euler, Vector

SCRIPT = next(
    (a for a in sys.argv if a.endswith("build_cinderpuff_source.py")),
    os.path.join(os.getcwd(), "tools", "assets", "build_cinderpuff_source.py"),
)
ROOT = os.path.abspath(os.path.join(os.path.dirname(SCRIPT), "..", ".."))
sys.path.insert(0, os.path.dirname(SCRIPT))
import _creature_studio as cs  # noqa: E402

COL_BODY = "#FFD5AE"
COL_HORN = "#F47A66"
COL_CHEEK = "#FFA284"
COL_INK = "#3D2520"

BODY_BASE_Z = 0.036
BODY_HEIGHT = 0.495  # crown at z = 0.531 m


def build_body(col, mat_body):
    """Smooth plump rounded triangular / mochi-mountain gumdrop with wider, fuller lower silhouette."""
    bpy.ops.mesh.primitive_uv_sphere_add(segments=44, ring_count=30, radius=1.0, location=(0, 0, 0))
    ob = bpy.context.active_object
    ob.name = "cinderpuff_body"
    ob.data.name = "cinderpuff_body"
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    for v in bm.verts:
        ux, uy, uz = v.co.x, v.co.y, v.co.z
        t = (uz + 1.0) * 0.5  # 0 bottom .. 1 crown
        # Wider, fuller soft-beveled lower silhouette preserving the rounded triangle identity
        taper = 1.28 - 0.64 * (t ** 1.08) + 0.14 * math.sin(t * math.pi)
        if t < 0.28:
            # Extra plump lower-third mochi fullness
            taper *= 0.94 + 0.08 * math.sin((t / 0.28) * math.pi * 0.5)
        rx = 0.288 * taper
        ry = 0.246 * taper
        if t < 0.18:
            z = (t / 0.18) ** 1.38 * (0.18 * BODY_HEIGHT) * 0.68
        else:
            z = 0.18 * BODY_HEIGHT * 0.68 + ((t - 0.18) / 0.82) * (BODY_HEIGHT - 0.18 * BODY_HEIGHT * 0.68)
        v.co = Vector((ux * rx, uy * ry, BODY_BASE_Z + z))
    bm.normal_update()
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.materials.append(mat_body)
    cs.smooth_shade(ob)
    cs.add_smart_uv(ob)
    cs.link_to_collection(ob, col)
    return ob


def build_horn(name, sign_x, col, mat_horn):
    """Softer, thicker, gently curved coral horn with a generous rounded hemispherical dome tip."""
    rings = 18
    segs = 24
    bm = bmesh.new()
    ring_verts = []
    length = 0.148
    for i in range(rings + 1):
        t = i / rings
        # Plump thick horn tapering gently into a soft blunt rounded dome (zero sharp cone point!)
        if t < 0.72:
            r = 0.068 * ((1.0 - t * 0.56) ** 0.80)
        else:
            u = (t - 0.72) / 0.28  # 0 .. 1 smooth hemispherical dome cap
            r_base = 0.068 * ((1.0 - 0.72 * 0.56) ** 0.80)
            r = r_base * max(0.08, math.cos(u * math.pi * 0.47))
        # Graceful soft inward curl matching Pastel Apricot Monster with Coral Horns.png
        cx = -sign_x * (0.036 * (t ** 1.55))
        cy = 0.010 * (t * t)
        cz = t * length
        # Gently tilt ring orientation along curve tangent for silky-smooth curvature
        ang_y = -sign_x * 0.38 * t
        ca, sa = math.cos(ang_y), math.sin(ang_y)
        rv = []
        for s in range(segs):
            ang = 2.0 * math.pi * s / segs
            lx = math.cos(ang) * r
            ly = math.sin(ang) * r
            rv.append(bm.verts.new((cx + lx * ca, cy + ly, cz - lx * sa)))
        ring_verts.append(rv)
    base_c = bm.verts.new((0, 0, -0.008))
    tip_c = bm.verts.new((-sign_x * 0.036, 0.010, length + 0.008))
    for s in range(segs):
        ns = (s + 1) % segs
        bm.faces.new((base_c, ring_verts[0][ns], ring_verts[0][s]))
        bm.faces.new((ring_verts[-1][s], ring_verts[-1][ns], tip_c))
    for i in range(rings):
        for s in range(segs):
            ns = (s + 1) % segs
            bm.faces.new((ring_verts[i][s], ring_verts[i][ns], ring_verts[i + 1][ns], ring_verts[i + 1][s]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    ob.rotation_euler = Euler((math.radians(-4.0), math.radians(sign_x * 24.0), 0.0), "XYZ")
    ob.location = (sign_x * 0.148, 0.0, 0.405)
    bpy.context.scene.collection.objects.link(ob)
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    ob.data.materials.append(mat_horn)
    cs.smooth_shade(ob)
    cs.add_smart_uv(ob)
    cs.link_to_collection(ob, col)
    return ob


def run():
    cs.clean_scene()
    col = bpy.data.collections.new("Cinderpuff")
    bpy.context.scene.collection.children.link(col)

    mat_body = cs.make_vinyl_material("Mat_Cinderpuff_Body", COL_BODY, roughness=0.64, spec_ior=0.26, sheen=0.18, sss=0.14)
    mat_horn = cs.make_vinyl_material("Mat_Cinderpuff_Horn", COL_HORN, roughness=0.58, spec_ior=0.30, sheen=0.14, sss=0.10)
    mat_cheek = cs.make_vinyl_material("Mat_Cinderpuff_Cheek", COL_CHEEK, roughness=0.68, spec_ior=0.22, sheen=0.12, sss=0.10)
    mat_ink = cs.make_vinyl_material("Mat_Cinderpuff_Ink", COL_INK, roughness=0.36, spec_ior=0.38, sheen=0.05, sss=0.0)

    root = bpy.data.objects.new("cinderpuff_root", None)
    root.empty_display_type = "PLAIN_AXES"
    col.objects.link(root)

    body = build_body(col, mat_body)
    bvh = cs.make_body_bvh(body)

    parts = [
        body,
        build_horn("cinderpuff_horn_l", -1, col, mat_horn),
        build_horn("cinderpuff_horn_r", 1, col, mat_horn),
        cs.build_oval_foot("cinderpuff_foot_fl", (-0.165, -0.115), 0.056, 0.060, 0.135, 10.0, col, mat_body),
        cs.build_oval_foot("cinderpuff_foot_fr", (0.165, -0.115), 0.056, 0.060, 0.135, -10.0, col, mat_body),
        cs.build_oval_foot("cinderpuff_foot_bl", (-0.165, 0.115), 0.056, 0.060, 0.135, 8.0, col, mat_body),
        cs.build_oval_foot("cinderpuff_foot_br", (0.165, 0.115), 0.056, 0.060, 0.135, -8.0, col, mat_body),
        cs.build_surface_eye("cinderpuff_eye_l", bvh, -0.078, 0.302, 0.019, 0.014, col, mat_ink),
        cs.build_surface_eye("cinderpuff_eye_r", bvh, 0.078, 0.302, 0.019, 0.014, col, mat_ink),
        cs.build_surface_cheek("cinderpuff_cheek_l", bvh, -0.132, 0.258, 0.042, 0.0040, col, mat_cheek),
        cs.build_surface_cheek("cinderpuff_cheek_r", bvh, 0.132, 0.258, 0.042, 0.0040, col, mat_cheek),
        cs.build_surface_mouth("cinderpuff_mouth", bvh, 0.278, 0.025, 0.015, 0.0052, col, mat_ink),
    ]
    for p in parts:
        p.parent = root

    sockets = [
        cs.add_socket("socket_head_top", (0.0, 0.0, BODY_BASE_Z + BODY_HEIGHT), root, col),
        cs.add_socket("socket_horn_l", (-0.145, 0.0, 0.455), root, col),
        cs.add_socket("socket_horn_r", (0.145, 0.0, 0.455), root, col),
        cs.add_socket("socket_face_center", (0.0, -0.23, 0.330), root, col),
        cs.add_socket("socket_tail_root", (0.0, 0.24, 0.180), root, col),
    ]

    bpy.context.view_layer.update()
    bounds = cs.compute_bounds(parts)
    cs.export_render_and_qa("cinderpuff", ROOT, root, parts, sockets, bounds, tq_yaw_deg=24.0, cam_dist=2.12)


run()
