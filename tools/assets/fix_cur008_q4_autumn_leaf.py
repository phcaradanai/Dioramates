"""Replace ONLY CUR-008 Amberhorn Q4 autumn leaf & stem using direct Bezier silhouette trace.

Opens CUR-008-q4-source.blend (from a0d496a) directly:
  - SHA-256 LOCKS 14/14 non-leaf components & sockets bit-for-bit:
      body, eye_l, eye_r, mouth, foot_l, foot_r, horn_l, horn_r, spiral_tail,
      and all 5 attachment sockets.
  - Traces the exact silhouette of the autumn leaf in Curlet Botanical Collection Catalog.png
    (cur008_ref_leaf_grid.png, 800x497) as a real Blender cubic BEZIER Curve.
  - Converts the traced Bezier curve into a watertight isotropic voxel-remeshed + smoothed
    soft convex 3D designer-toy volume with sculpted central midrib and 4 branching veins.
  - Orients the traced leaf toward the -52 deg 3/4 reference camera so silhouette,
    lobe asymmetry, width, thickness, stem and veins match the authoritative reference.
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector
from mathutils.geometry import interpolate_bezier

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools" / "assets"))
import _a02_common as a02  # noqa: E402
import _r2_shared as sh  # noqa: E402

OUT_DIR = ROOT / "assets" / "creature" / "variants" / "curlet" / "CUR-008-amberhorn-q4"
Q4_BLEND = OUT_DIR / "CUR-008-q4-source.blend"
A0D_REV = "a0d496a"

LOCKED_ALL_NON_LEAF = [
    "CUR-010-Q2_body",
    "CUR-010-Q2_eye_l",
    "CUR-010-Q2_eye_r",
    "CUR-010-Q2_mouth",
    "CUR-010-Q2_foot_l",
    "CUR-010-Q2_foot_r",
    "CUR-008-Q4_horn_l",
    "CUR-008-Q4_horn_r",
    "CUR-008-Q4_spiral_tail",
    "socket_head_top",
    "socket_crown_l",
    "socket_crown_r",
    "socket_face_center",
    "socket_tail_root",
]

# Directly traced normalized (u, v) anchor coordinates clockwise from stem base
# on cur008_ref_leaf_grid.png (aspect ratio 800/497 = 1.6097).
# Stem base center is around (0.474, 0.295); horn-to-horn span is ~0.787 in u (~0.484 m).
TRACED_UV_ANCHORS = [
    (0.460, 0.296),  # Stem join left
    (0.412, 0.342),  # Left lower cheek
    (0.372, 0.432),  # Left belly curve
    (0.352, 0.560),  # Big rounded left-mid lobe tip
    (0.382, 0.576),  # Left-mid lobe upper shoulder
    (0.436, 0.556),  # Left deep U-sinus
    (0.436, 0.656),  # Upper-left lobe outer edge
    (0.458, 0.740),  # Upper-left lobe rounded apex
    (0.494, 0.712),  # Top-left shallow notch
    (0.546, 0.776),  # Apex rising edge
    (0.596, 0.816),  # Hero apex tip (leaning right)
    (0.624, 0.750),  # Apex descending right shoulder
    (0.616, 0.674),  # Upper-right shallow notch
    (0.674, 0.606),  # Upper-right rounded lobe tip
    (0.642, 0.552),  # Upper-right lobe lower shoulder
    (0.598, 0.520),  # Right deep U-sinus
    (0.658, 0.436),  # Broad lower-right lobe upper shoulder
    (0.650, 0.384),  # Broad lower-right lobe lower tip
    (0.584, 0.328),  # Right bottom sweep
    (0.500, 0.298),  # Stem join right
]

# Calibrated directly against horn-to-horn overlay on cur008-q4-leaf-closeup-overlay.png
SCALE_U = 0.580
SCALE_V = SCALE_U / (800.0 / 497.0)  # preserve exact 1.6097 aspect ratio
U_ORIGIN = 0.474
V_ORIGIN = 0.295


def uv_to_local_xz(u: float, v: float) -> tuple[float, float]:
    return ((u - U_ORIGIN) * SCALE_U, (v - V_ORIGIN) * SCALE_V)


def build_traced_bezier_curve(name: str):
    """Build real Blender 2D cubic BEZIER curve tracing exact reference oak leaf silhouette."""
    pts = [Vector((uv_to_local_xz(u, v)[0], uv_to_local_xz(u, v)[1], 0.0)) for u, v in TRACED_UV_ANCHORS]
    n = len(pts)

    cu = bpy.data.curves.new(name + "_curve", type="CURVE")
    cu.dimensions = "2D"
    cu.fill_mode = "BOTH"
    cu.resolution_u = 14
    cu.extrude = 0.008  # thin base thickness before isotropic voxel remesh + pillow sculpt
    cu.bevel_depth = 0.0

    sp = cu.splines.new("BEZIER")
    sp.bezier_points.add(n - 1)
    sp.use_cyclic_u = True

    # Smooth Catmull-Rom tangent handles scaled cleanly by neighbor chord length (0.34)
    for i in range(n):
        p_prev = pts[(i - 1) % n]
        p_curr = pts[i]
        p_next = pts[(i + 1) % n]
        d_prev = (p_curr - p_prev).length
        d_next = (p_next - p_curr).length
        t_dir = (p_next - p_prev)
        if t_dir.length > 1e-6:
            t_dir.normalize()
        bp = sp.bezier_points[i]
        bp.co = p_curr
        bp.handle_left_type = "FREE"
        bp.handle_right_type = "FREE"
        bp.handle_left = p_curr - t_dir * (d_prev * 0.34)
        bp.handle_right = p_curr + t_dir * (d_next * 0.34)

    ob = bpy.data.objects.new(name, cu)
    bpy.context.scene.collection.objects.link(ob)
    return ob, sp


def sample_bezier_polyline(sp) -> list[tuple[float, float]]:
    """Sample high-resolution closed 2D outline from the actual Blender Bezier spline."""
    pts_2d = []
    bps = sp.bezier_points
    n = len(bps)
    for i in range(n):
        b0 = bps[i]
        b1 = bps[(i + 1) % n]
        seg = interpolate_bezier(b0.co, b0.handle_right, b1.handle_left, b1.co, 12)
        for p in seg[:-1]:
            pts_2d.append((p.x, p.y))
    return pts_2d


def dist_to_polyline(px: float, pz: float, poly: list[tuple[float, float]]) -> float:
    best = 1e9
    n = len(poly)
    for i in range(n):
        ax, az = poly[i]
        bx, bz = poly[(i + 1) % n]
        dx, dz = bx - ax, bz - az
        l2 = dx * dx + dz * dz
        if l2 < 1e-12:
            d2 = (px - ax) ** 2 + (pz - az) ** 2
        else:
            t = max(0.0, min(1.0, ((px - ax) * dx + (pz - az) * dz) / l2))
            qx, qz = ax + t * dx, az + t * dz
            d2 = (px - qx) ** 2 + (pz - qz) ** 2
        if d2 < best:
            best = d2
    return math.sqrt(best)


def dist_to_segment(px: float, pz: float, ax: float, az: float, bx: float, bz: float) -> tuple[float, float]:
    dx, dz = bx - ax, bz - az
    l2 = dx * dx + dz * dz
    if l2 < 1e-12:
        return math.hypot(px - ax, pz - az), 0.0
    t = max(0.0, min(1.0, ((px - ax) * dx + (pz - az) * dz) / l2))
    qx, qz = ax + t * dx, az + t * dz
    return math.hypot(px - qx, pz - qz), t


def build_traced_convex_oak_leaf(name: str, rot_deg, loc, mat, col):
    curve_ob, sp = build_traced_bezier_curve("_tmp_leaf_bezier")
    poly_xz = sample_bezier_polyline(sp)

    # Convert filled 2D Bezier curve into watertight isotropic voxel-remeshed mesh
    bpy.ops.object.select_all(action="DESELECT")
    curve_ob.select_set(True)
    bpy.context.view_layer.objects.active = curve_ob
    bpy.ops.object.convert(target="MESH")
    ob = bpy.context.active_object
    ob.name = name

    # Note: curve was built in (X, Y) plane -> rotate +90 deg X so blade stands in (X, Z) plane facing -Y
    ob.rotation_euler = Euler((math.radians(90.0), 0.0, 0.0), "XYZ")
    a02.apply_xform(ob)

    # Remesh voxel for uniform isotropic clean quad topology with zero slivers
    rem = ob.modifiers.new("Remesh", "REMESH")
    rem.mode = "VOXEL"
    rem.voxel_size = 0.0046
    rem.use_smooth_shade = True
    bpy.ops.object.modifier_apply(modifier=rem.name)

    # Smooth edges before applying analytic soft convex pillow volume + sculpted veins
    sm = ob.modifiers.new("Smooth", "SMOOTH")
    sm.factor = 0.55
    sm.iterations = 5
    bpy.ops.object.modifier_apply(modifier=sm.name)

    # Define traced midrib & 4 branching veins in local (X, Z) coordinates directly from cur008_ref_leaf_grid.png
    midrib_segs = [
        (uv_to_local_xz(0.474, 0.295), uv_to_local_xz(0.478, 0.425)),
        (uv_to_local_xz(0.478, 0.425), uv_to_local_xz(0.514, 0.585)),
        (uv_to_local_xz(0.514, 0.585), uv_to_local_xz(0.586, 0.775)),
    ]
    branch_veins = [
        (uv_to_local_xz(0.476, 0.390), uv_to_local_xz(0.382, 0.532)),  # Left-lower lobe vein
        (uv_to_local_xz(0.505, 0.560), uv_to_local_xz(0.464, 0.700)),  # Left-upper lobe vein
        (uv_to_local_xz(0.476, 0.375), uv_to_local_xz(0.625, 0.405)),  # Right-lower lobe vein
        (uv_to_local_xz(0.510, 0.550), uv_to_local_xz(0.646, 0.592)),  # Right-upper lobe vein
    ]

    # Sculpt soft convex volume + central midrib + branching veins cleanly across voxel vertices
    me = ob.data
    max_d = 0.048
    max_z = max(v.co.z for v in me.vertices)
    for v in me.vertices:
        px, py, pz = v.co.x, v.co.y, v.co.z
        d_edge = dist_to_polyline(px, pz, poly_xz)
        k_in = max(0.0, min(1.0, d_edge / max_d))
        # Soft pillowy convex cross-section (thick cushion center tapering smoothly to rounded rim)
        convex_t = 0.0055 + 0.0175 * (math.sin(k_in * math.pi * 0.5) ** 0.72)

        # Gentle natural backward-facing arch along vertical length
        tz = max(0.0, min(1.0, pz / max(1e-4, max_z)))
        y_arch = 0.016 * (tz ** 1.45)

        # Sculpted central & branching veins on front (-Y) surface (subtle indented groove / soft midrib)
        d_mid = min(dist_to_segment(px, pz, a[0], a[1], b[0], b[1])[0] for a, b in midrib_segs)
        d_br = min(dist_to_segment(px, pz, a[0], a[1], b[0], b[1])[0] for a, b in branch_veins)

        vein_mid = -0.0048 * math.exp(-((d_mid / 0.0060) ** 2)) * (1.0 - 0.50 * tz)
        vein_br = -0.0038 * math.exp(-((d_br / 0.0050) ** 2)) * smooth_edge(k_in)

        # Preserve smooth top/bottom polarity from voxel remesh, modulated by convex_t
        y_norm = max(-1.0, min(1.0, py / 0.0085))
        if y_norm < 0.0:
            # Front (-Y) face carrying subtle sculpted veins
            v.co.y = y_arch + y_norm * convex_t - (vein_mid + vein_br) * abs(y_norm)
        else:
            # Soft convex back face
            v.co.y = y_arch + y_norm * (convex_t * 0.88)

    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()

    # Paint soft warm autumn-apricot palette (#D68A5C -> #F6BD8C, mid #EBA272) + subtle vein groove shading
    sh.paint_gradient(ob, "#D68A5C", "#F6BD8C", "Z", hex_mid="#EBA272")
    ca = ob.data.color_attributes["Color"]
    for poly in ob.data.polygons:
        for li in poly.loop_indices:
            vi = ob.data.loops[li].vertex_index
            co = ob.data.vertices[vi].co
            if co.y < 0.016:  # front side carrying veins
                d_mid = min(dist_to_segment(co.x, co.z, a[0], a[1], b[0], b[1])[0] for a, b in midrib_segs)
                d_br = min(dist_to_segment(co.x, co.z, a[0], a[1], b[0], b[1])[0] for a, b in branch_veins)
                kv = max(math.exp(-((d_mid / 0.0055) ** 2)), 0.85 * math.exp(-((d_br / 0.0046) ** 2)))
                if kv > 0.02:
                    col_old = ca.data[li].color
                    f = 1.0 - 0.16 * kv
                    ca.data[li].color = (col_old[0] * f, col_old[1] * f, col_old[2] * f, col_old[3])

    # Orient traced silhouette cleanly toward -52 deg 3/4 reference camera
    ob.rotation_euler = Euler([math.radians(a) for a in rot_deg], "XYZ")
    ob.location = Vector(loc)
    a02.apply_xform(ob)
    return a02.finish_mesh(ob, mat, col, smart_uv=True, smooth=True)


def smooth_edge(k: float) -> float:
    t = max(0.0, min(1.0, k / 0.25))
    return t * t * (3.0 - 2.0 * t)


def main():
    bpy.ops.wm.open_mainfile(filepath=str(Q4_BLEND))
    before = {n: sh.hash_object(bpy.data.objects[n]) for n in LOCKED_ALL_NON_LEAF}
    col = bpy.data.objects["CUR-010-Q2_body"].users_collection[0]

    mat_leaf = bpy.data.materials.get("Mat_CUR-008-Q4_Leaf") or sh.make_vcol_mat("Mat_CUR-008-Q4_Leaf", roughness=0.62, coat=0.02)
    lbsdf = next(n for n in mat_leaf.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    lbsdf.inputs["Roughness"].default_value = 0.62
    if "Coat Weight" in lbsdf.inputs:
        lbsdf.inputs["Coat Weight"].default_value = 0.02
    sh.remove_objs(["CUR-008-Q4_leaf_stem", "CUR-008-Q4_autumn_leaf", "_tmp_leaf_bezier"])

    # Clearly visible sturdy warm-apricot stem rising above crown (z = 0.495 -> 0.578) before leaf blade
    stem_pts = [
        Vector((-0.014, 0.004, 0.492)),
        Vector((-0.012, 0.005, 0.526)),
        Vector((-0.009, 0.006, 0.556)),
        Vector((-0.007, 0.006, 0.580)),
    ]
    sh.build_curved_tube(
        "CUR-008-Q4_leaf_stem",
        stem_pts,
        [0.023, 0.017, 0.015, 0.017],
        14,
        mat_leaf,
        col,
        "#CE8254",
        "#EBA272",
        subsurf=1,
    )

    # Sit leaf blade right atop stem at z=0.568, oriented -48 deg yaw toward -52 deg 3/4 camera!
    build_traced_convex_oak_leaf(
        "CUR-008-Q4_autumn_leaf",
        rot_deg=(-4.0, 2.0, -48.0),
        loc=(-0.008, 0.006, 0.568),
        mat=mat_leaf,
        col=col,
    )

    rep = sh.verify_and_save(
        OUT_DIR,
        "CUR-008-q4-source",
        LOCKED_ALL_NON_LEAF,
        before,
        f"{A0D_REV} (CUR-008-amberhorn-q4 Bezier-traced convex veined oak leaf only)",
    )
    print("@@JSON@@" + json.dumps(rep))


if __name__ == "__main__":
    main()
