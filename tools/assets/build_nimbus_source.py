"""Nimbus editable 3D source model (Blender 5.3.0) — faithful to user reference:
assets/references/mons/Cute Chibi Cloud with Rosy Cheeks.png

Unique geometry: unified 5-lobe scalloped cumulus cloud (metaballs -> clean manifold mesh)
with smooth vertex-color gradient from milk-white (#F8FAFF) to pastel sky-blue (#CBE5FA)
and 2 chunky sky-blue rounded oval feet.
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Vector

SCRIPT = next(
    (a for a in sys.argv if a.endswith("build_nimbus_source.py")),
    os.path.join(os.getcwd(), "tools", "assets", "build_nimbus_source.py"),
)
ROOT = os.path.abspath(os.path.join(os.path.dirname(SCRIPT), "..", ".."))
sys.path.insert(0, os.path.dirname(SCRIPT))
import _creature_studio as cs  # noqa: E402

COL_WHITE = "#F8FAFF"
COL_SKY = "#BBDDF8"
COL_FEET = "#A6CEF2"
COL_PINK = "#FFA7A6"
COL_INK = "#3D2520"


def lerp_lin(a, b, t):
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(4))


def build_cloud_body(col, mat_cloud):
    """Build a continuous seamless multi-lobe cumulus cloud with distinct soft rounded billows."""
    mb = bpy.data.metaballs.new("nimbus_mb")
    mb.resolution = 0.015
    mb.render_resolution = 0.015
    mb.threshold = 0.60
    mb_ob = bpy.data.objects.new("nimbus_mb", mb)
    col.objects.link(mb_ob)

    # Distinct, plump rounded cumulus lobes with higher stiffness so organic valleys stay clear!
    lobes = [
        # (x, y, z, radius, sx, sy, sz, stiffness)
        (0.0, 0.0, 0.375, 0.255, 0.96, 1.00, 1.02, 3.8),       # tall distinct central crown dome
        (-0.205, 0.01, 0.245, 0.195, 1.00, 1.00, 0.98, 4.0),   # distinct upper-left shoulder puff
        (0.205, 0.01, 0.245, 0.195, 1.00, 1.00, 0.98, 4.0),    # distinct upper-right shoulder puff
        (-0.275, 0.01, 0.155, 0.180, 1.02, 0.98, 0.96, 4.0),   # plump lower-left outer billow
        (0.275, 0.01, 0.155, 0.180, 1.02, 0.98, 0.96, 4.0),    # plump lower-right outer billow
        (0.0, -0.02, 0.175, 0.260, 1.24, 1.08, 0.84, 3.6),     # broad plush center face/belly pillow
    ]
    for x, y, z, r, sx, sy, sz, st in lobes:
        el = mb.elements.new(type="ELLIPSOID")
        el.co = (x, y, z)
        el.radius = r
        el.size_x = sx
        el.size_y = sy
        el.size_z = sz
        el.stiffness = st

    bpy.ops.object.select_all(action="DESELECT")
    mb_ob.select_set(True)
    bpy.context.view_layer.objects.active = mb_ob
    bpy.ops.object.convert(target="MESH")
    ob = bpy.context.active_object
    ob.name = "nimbus_body"
    ob.data.name = "nimbus_body"
    bpy.data.metaballs.remove(mb)

    # Gentle smooth preserving the crisp rounded valleys between lobes + clean decimation to ~5,200 tris
    mod_sm = ob.modifiers.new("Smooth", type="SMOOTH")
    mod_sm.factor = 0.40
    mod_sm.iterations = 3
    bpy.ops.object.modifier_apply(modifier=mod_sm.name)

    target_tris = 5200
    cur_tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    if cur_tris > target_tris:
        mod_dec = ob.modifiers.new("Decimate", type="DECIMATE")
        mod_dec.ratio = target_tris / float(cur_tris)
        bpy.ops.object.modifier_apply(modifier=mod_dec.name)

    # Clean any tiny degenerate geometry from conversion
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.dissolve_degenerate(bm, dist=1e-5, edges=bm.edges[:])
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-4)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.normal_update()
    bm.to_mesh(ob.data)
    bm.free()

    # Smooth milk-white face center -> pastel sky-blue outer/bottom cloud billows
    c_white = cs.hex_to_linear_rgba(COL_WHITE)
    c_sky = cs.hex_to_linear_rgba(COL_SKY)
    me = ob.data
    col_attr = me.color_attributes.new(name="Color", type="BYTE_COLOR", domain="CORNER")
    face_center = Vector((0.0, -0.20, 0.27))
    for poly in me.polygons:
        for li in poly.loop_indices:
            vco = me.vertices[me.loops[li].vertex_index].co
            # Smooth volumetric white-center -> pastel sky-blue outer/bottom cloud billows
            d = (vco - face_center).length
            t = max(0.0, min(1.0, (d - 0.12) / 0.34))
            # Soft blue underside & outer puff tint for distinct lobe depth
            if vco.z < 0.22:
                t = max(t, min(1.0, (0.22 - vco.z) / 0.17 * 0.94))
            t = max(t, min(0.75, abs(vco.x) / 0.42 * 0.55))
            t = t * t * (3.0 - 2.0 * t)
            col_attr.data[li].color = lerp_lin(c_white, c_sky, t)

    ob.data.materials.append(mat_cloud)
    cs.smooth_shade(ob)
    cs.add_smart_uv(ob)
    cs.link_to_collection(ob, col)
    return ob


def run():
    cs.clean_scene()
    col = bpy.data.collections.new("Nimbus")
    bpy.context.scene.collection.children.link(col)

    mat_cloud = cs.make_vertex_color_vinyl_material("Mat_Nimbus_Cloud", roughness=0.68, spec_ior=0.22, sheen=0.22, sss=0.14)
    mat_feet = cs.make_vinyl_material("Mat_Nimbus_Feet", COL_FEET, roughness=0.66, spec_ior=0.24, sheen=0.16, sss=0.10)
    mat_pink = cs.make_vinyl_material("Mat_Nimbus_Pink", COL_PINK, roughness=0.68, spec_ior=0.22, sheen=0.12, sss=0.10)
    mat_ink = cs.make_vinyl_material("Mat_Nimbus_Ink", COL_INK, roughness=0.36, spec_ior=0.38, sheen=0.05, sss=0.0)

    root = bpy.data.objects.new("nimbus_root", None)
    root.empty_display_type = "PLAIN_AXES"
    col.objects.link(root)

    body = build_cloud_body(col, mat_cloud)
    bvh = cs.make_body_bvh(body)

    parts = [
        body,
        cs.build_oval_foot("nimbus_foot_l", (-0.155, -0.015), 0.064, 0.068, 0.118, 8.0, col, mat_feet),
        cs.build_oval_foot("nimbus_foot_r", (0.155, -0.015), 0.064, 0.068, 0.118, -8.0, col, mat_feet),
        cs.build_surface_eye("nimbus_eye_l", bvh, -0.080, 0.268, 0.019, 0.014, col, mat_ink),
        cs.build_surface_eye("nimbus_eye_r", bvh, 0.080, 0.268, 0.019, 0.014, col, mat_ink),
        cs.build_surface_cheek("nimbus_cheek_l", bvh, -0.134, 0.226, 0.042, 0.0040, col, mat_pink),
        cs.build_surface_cheek("nimbus_cheek_r", bvh, 0.134, 0.226, 0.042, 0.0040, col, mat_pink),
        cs.build_surface_mouth("nimbus_mouth", bvh, 0.244, 0.025, 0.014, 0.0052, col, mat_ink),
    ]
    for p in parts:
        p.parent = root

    bpy.context.view_layer.update()
    bounds = cs.compute_bounds(parts)
    sockets = [
        cs.add_socket("socket_head_top", (0.0, 0.0, bounds["max"][2]), root, col),
        cs.add_socket("socket_crown_side", (0.15, 0.0, bounds["max"][2] - 0.10), root, col),
        cs.add_socket("socket_face_center", (0.0, bounds["min"][1], 0.285), root, col),
        cs.add_socket("socket_tail_root", (0.0, bounds["max"][1], 0.200), root, col),
    ]

    cs.export_render_and_qa("nimbus", ROOT, root, parts, sockets, bounds, tq_yaw_deg=20.0, cam_dist=2.20)


run()
