"""Pipkin editable 3D source model (Blender 5.3.0) — refined single pass faithful to:
assets/references/mons/Adorable Peach Bunny Chibi Toy.png

Refinements applied:
  1. Thicker, rounder bunny ears matching reference soft volume
  2. Subtly fuller, softer lower body silhouette
  3. Plump rounded oval pillow feet (no flat cylindrical walls)
  4. Subtly rounded cheek pillow volume
  5. Refined soft matte vinyl material (gentle SSS) + 3:1 directional studio lighting
  6. Matched 3/4 camera angle (faces front-right like the reference)
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Euler, Vector

SCRIPT = next(
    (a for a in sys.argv if a.endswith("build_pipkin_source.py")),
    os.path.join(os.getcwd(), "tools", "assets", "build_pipkin_source.py"),
)
ROOT = os.path.abspath(os.path.join(os.path.dirname(SCRIPT), "..", ".."))
sys.path.insert(0, os.path.dirname(SCRIPT))
import _creature_studio as cs  # noqa: E402

BODY_CENTER = Vector((0.0, 0.0, 0.304))
BODY_RX = 0.280
BODY_RY = 0.270
BODY_RZ = 0.264

EAR_X = 0.118
EAR_Y = 0.008
EAR_BASE_Z = 0.496
EAR_TILT_DEG = 12.5
EAR_HEIGHT = 0.238
EAR_WIDTH = 0.152
EAR_DEPTH = 0.104  # thicker, softer rounded ear volume

COL_BODY = "#FFC7A3"
COL_PINK = "#FFA096"
COL_INK = "#3D2520"


def build_body(col, mat_body):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=44, ring_count=28, radius=1.0, location=(0, 0, 0))
    ob = bpy.context.active_object
    ob.name = "pipkin_body"
    ob.data.name = "pipkin_body"
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    z_cut = -BODY_RZ * 0.88
    for v in bm.verts:
        ux, uy, uz = v.co.x, v.co.y, v.co.z
        # Subtly fuller, softer lower body below equator (+4% plump vinyl settle)
        lower_full = 1.0 + 0.042 * max(0.0, -uz) * (1.0 - uz * uz * 0.45)
        x = ux * BODY_RX * lower_full
        y = uy * BODY_RY * lower_full
        z = uz * BODY_RZ
        if z < z_cut:
            z = z_cut + (z - z_cut) * 0.58
        v.co = Vector((x, y, z + BODY_CENTER.z))
    bm.normal_update()
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.materials.append(mat_body)
    cs.smooth_shade(ob)
    cs.add_smart_uv(ob)
    cs.link_to_collection(ob, col)
    return ob


def build_ear(name, sign_x, col, mat_body, mat_pink):
    """Thicker, fuller rounded bunny ear with smooth coral-pink inner oval pad."""
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=20, radius=1.0, location=(0, 0, 0))
    ob = bpy.context.active_object
    ob.name = name
    ob.data.name = name
    hw, hd, hh = EAR_WIDTH * 0.5, EAR_DEPTH * 0.5, EAR_HEIGHT * 0.5

    def ear_front_y(x_pos, z_pos):
        uz = max(-0.98, min(0.98, z_pos / hh - 1.0))
        taper = 0.92 + 0.12 * max(0.0, uz) - 0.06 * max(0.0, -uz) ** 2
        ux = max(-0.99, min(0.99, x_pos / max(hw * taper, 1e-5)))
        r2 = ux * ux + uz * uz
        if r2 >= 1.0:
            return 0.0
        return -math.sqrt(max(0.0, 1.0 - r2)) * hd * (0.98 + 0.08 * (1.0 - uz * uz))

    bm = bmesh.new()
    bm.from_mesh(ob.data)
    for v in bm.verts:
        ux, uy, uz = v.co.x, v.co.y, v.co.z
        taper = 0.92 + 0.12 * max(0.0, uz) - 0.06 * max(0.0, -uz) ** 2
        x = ux * hw * taper
        y = uy * hd * (0.98 + 0.08 * (1.0 - uz * uz))
        z = (uz + 1.0) * hh
        ex = x / (hw * 0.60)
        ez = (z - EAR_HEIGHT * 0.50) / (EAR_HEIGHT * 0.35)
        r2 = ex * ex + ez * ez
        if y < 0 and r2 < 1.0:
            y += (1.0 - r2) ** 1.4 * 0.0045
        v.co = Vector((x, y, z))
    bm.normal_update()
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.materials.append(mat_body)
    cs.smooth_shade(ob)

    bpy.ops.mesh.primitive_uv_sphere_add(segments=28, ring_count=12, radius=1.0, location=(0, 0, 0))
    inner = bpy.context.active_object
    bm_i = bmesh.new()
    bm_i.from_mesh(inner.data)
    in_w, in_h, in_cz = hw * 0.56, EAR_HEIGHT * 0.325, EAR_HEIGHT * 0.505
    for v in bm_i.verts:
        lx = v.co.x * in_w
        lz = in_cz + v.co.y * in_h
        ly = v.co.z
        fy = ear_front_y(lx, lz)
        v.co = Vector((lx, fy - 0.0020 * (0.35 + 0.65 * ly) if ly >= 0 else fy + 0.008 * (1.0 - ly), lz))
    bm_i.normal_update()
    bm_i.to_mesh(inner.data)
    bm_i.free()
    inner.data.materials.append(mat_pink)
    cs.smooth_shade(inner)

    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    inner.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.join()

    ob.rotation_euler = Euler((math.radians(3.5), math.radians(sign_x * EAR_TILT_DEG), math.radians(-sign_x * 6.0)), "XYZ")
    ob.location = (sign_x * EAR_X, EAR_Y, EAR_BASE_Z)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    cs.smooth_shade(ob)
    cs.add_smart_uv(ob)
    cs.link_to_collection(ob, col)
    return ob


def run():
    cs.clean_scene()
    col = bpy.data.collections.new("Pipkin")
    bpy.context.scene.collection.children.link(col)

    mat_body = cs.make_vinyl_material("Mat_Pipkin_Body", COL_BODY, roughness=0.64, spec_ior=0.26, sheen=0.18, sss=0.14)
    mat_pink = cs.make_vinyl_material("Mat_Pipkin_Pink", COL_PINK, roughness=0.68, spec_ior=0.22, sheen=0.12, sss=0.10)
    mat_ink = cs.make_vinyl_material("Mat_Pipkin_Ink", COL_INK, roughness=0.36, spec_ior=0.38, sheen=0.05, sss=0.0)

    root = bpy.data.objects.new("pipkin_root", None)
    root.empty_display_type = "PLAIN_AXES"
    col.objects.link(root)

    body = build_body(col, mat_body)
    bvh = cs.make_body_bvh(body)

    parts = [
        body,
        cs.build_oval_foot("pipkin_foot_l", (-0.132, -0.025), 0.068, 0.078, 0.112, 10.0, col, mat_body),
        cs.build_oval_foot("pipkin_foot_r", (0.132, -0.025), 0.068, 0.078, 0.112, -10.0, col, mat_body),
        build_ear("pipkin_ear_l", -1, col, mat_body, mat_pink),
        build_ear("pipkin_ear_r", 1, col, mat_body, mat_pink),
        cs.build_surface_eye("pipkin_eye_l", bvh, -0.092, 0.334, 0.0205, 0.015, col, mat_ink),
        cs.build_surface_eye("pipkin_eye_r", bvh, 0.092, 0.334, 0.0205, 0.015, col, mat_ink),
        cs.build_surface_cheek("pipkin_cheek_l", bvh, -0.155, 0.290, 0.044, 0.0044, col, mat_pink),
        cs.build_surface_cheek("pipkin_cheek_r", bvh, 0.155, 0.290, 0.044, 0.0044, col, mat_pink),
        cs.build_surface_mouth("pipkin_mouth", bvh, 0.306, 0.027, 0.016, 0.0056, col, mat_ink),
    ]
    for p in parts:
        p.parent = root

    sockets = [
        cs.add_socket("socket_head_top", (0.0, 0.0, BODY_CENTER.z + BODY_RZ), root, col),
        cs.add_socket("socket_ear_l", (-EAR_X, EAR_Y, EAR_BASE_Z + 0.01), root, col),
        cs.add_socket("socket_ear_r", (EAR_X, EAR_Y, EAR_BASE_Z + 0.01), root, col),
        cs.add_socket("socket_face_center", (0.0, -BODY_RY, 0.324), root, col),
        cs.add_socket("socket_tail_root", (0.0, BODY_RY, 0.190), root, col),
    ]

    bpy.context.view_layer.update()
    bounds = cs.compute_bounds(parts)
    # Matched camera angle (-31 deg: faces front-right like Adorable Peach Bunny Chibi Toy.png!)
    cs.export_render_and_qa("pipkin", ROOT, root, parts, sockets, bounds, tq_yaw_deg=-31.0, cam_dist=2.12)


run()
