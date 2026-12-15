"""Dioramates -- CUR-009 Moonpetal Q4 (Blender 5.3.0).

Directly opens approved CUR-001-original-curlet-q4/CUR-001-q4-source.blend:
  - SHA-256 LOCKS 11/11 inherited geometry/UV/transform objects & sockets:
      body, eye_l, eye_r, mouth, foot_l, foot_r,
      socket_head_top, socket_crown_l, socket_crown_r, socket_face_center, socket_tail_root
  - Swaps Body BaseColor & ORM to CUR-009 Moonpetal palette (#D4C9EA/#9EABD8/#EAE4F7)
    with rosy cheeks and moonlit-ivory rounded twin star markings (#F1E8CE)
  - Recolors Feet material to soft lilac-pink (#DFBCE4) with zero vertex edits
  - Replaces CUR-001 sprout/tail with:
      * Thick, smoothly curved crescent moon crown (#F1E8CE) with chubby rounded bulb tips
        and silky ivory porcelain finish (swept elliptical cross-section + 5-ring hemispherical domes)
      * Pair of large, downward-curving plump petal ears with graceful outward tip flare
        and seamless lavender-to-pink gradient texture (#9EABD8 -> #D4C9EA -> #FAD7E9)
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools" / "assets"))
import _a02_common as a02  # noqa: E402
import _r2_shared as sh  # noqa: E402

CUR001_BLEND = ROOT / "assets" / "creature" / "variants" / "curlet" / "CUR-001-original-curlet-q4" / "CUR-001-q4-source.blend"
TEX_DIR = ROOT / "assets" / "creature" / "materials" / "textures" / "curlet" / "cur009-q4"
OUT_DIR = ROOT / "assets" / "creature" / "variants" / "curlet" / "CUR-009-moonpetal-q4"

LOCKED_INHERITED = [
    "CUR-010-Q2_body",
    "CUR-010-Q2_eye_l",
    "CUR-010-Q2_eye_r",
    "CUR-010-Q2_mouth",
    "CUR-010-Q2_foot_l",
    "CUR-010-Q2_foot_r",
    "socket_head_top",
    "socket_crown_l",
    "socket_crown_r",
    "socket_face_center",
    "socket_tail_root",
]
REMOVE_CUR001 = [
    "CUR-001-Q4_sprout_curl",
    "CUR-001-Q4_bud_1",
    "CUR-001-Q4_bud_2",
    "CUR-001-Q4_sprout_leaf",
    "CUR-001-Q4_tail_puff",
]


def smoothstep(e0: float, e1: float, x: float) -> float:
    t = max(0.0, min(1.0, (x - e0) / max(1e-6, e1 - e0)))
    return t * t * (3.0 - 2.0 * t)


def cubic_bezier(p0: Vector, p1: Vector, p2: Vector, p3: Vector, t: float) -> Vector:
    u = 1.0 - t
    return (u ** 3) * p0 + 3.0 * (u ** 2) * t * p1 + 3.0 * u * (t ** 2) * p2 + (t ** 3) * p3


def swap_materials():
    mat_b = bpy.data.materials["Mat_CUR-010-Q2_Body"]
    nt = mat_b.node_tree
    for n in nt.nodes:
        if n.type == "TEX_IMAGE" and n.image is not None:
            if "BaseColor" in n.image.name or "BaseColor" in n.image.filepath:
                img_c = bpy.data.images.load(str(TEX_DIR / "T_Curlet_CUR-009-Q4_BaseColor.png"), check_existing=False)
                img_c.colorspace_settings.name = "sRGB"
                img_c.pack()
                n.image = img_c
            elif "ORM" in n.image.name or "ORM" in n.image.filepath:
                img_o = bpy.data.images.load(str(TEX_DIR / "T_Curlet_CUR-009-Q4_ORM.png"), check_existing=False)
                img_o.colorspace_settings.name = "Non-Color"
                img_o.pack()
                n.image = img_o

    mat_f = bpy.data.materials["Mat_CUR-010-Q2_Feet"]
    fnt = mat_f.node_tree
    fbsdf = next(n for n in fnt.nodes if n.type == "BSDF_PRINCIPLED")
    for inp in list(fbsdf.inputs["Base Color"].links):
        fnt.links.remove(inp)
    fbsdf.inputs["Base Color"].default_value = a02.hex_to_linear_rgba("#DFBCE4")


def make_textured_mat(name: str, img_path: Path, roughness: float, coat: float = 0.04, coat_rough: float = 0.16, sss: float = 0.08, sheen: float = 0.0):
    mat = bpy.data.materials.new(name)
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    tex = nt.nodes.new("ShaderNodeTexImage")
    img = bpy.data.images.load(str(img_path), check_existing=False)
    img.colorspace_settings.name = "sRGB"
    img.pack()
    tex.image = img
    tex.extension = "EXTEND"
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])

    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Roughness"].default_value = roughness
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.50
    if "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = sss
    if "Subsurface Scale" in bsdf.inputs:
        bsdf.inputs["Subsurface Scale"].default_value = 0.014
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if "Coat Roughness" in bsdf.inputs:
        bsdf.inputs["Coat Roughness"].default_value = coat_rough
    if sheen > 0.0 and "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = sheen
        bsdf.inputs["Sheen Roughness"].default_value = 0.55
    return mat


def add_capped_swept_tube(
    bm: bmesh.types.BMesh,
    uv_layer,
    spine: list[Vector],
    up_hints: list[Vector],
    rx_list: list[float],
    ry_list: list[float],
    uv_v_list: list[float],
    n_seg: int = 28,
    cap_rings: int = 4,
    profile_fn=None,
):
    """Build a watertight swept elliptical/petal mesh with rotation-minimizing parallel transport & hemispherical caps."""
    n_st = len(spine)
    tangents = []
    for i in range(n_st):
        if i == 0:
            t = spine[1] - spine[0]
        elif i == n_st - 1:
            t = spine[-1] - spine[-2]
        else:
            t = spine[i + 1] - spine[i - 1]
        tangents.append(t.normalized())

    # Parallel transport frame anchored by up_hints[0]
    t0 = tangents[0]
    u0 = up_hints[0] - up_hints[0].dot(t0) * t0
    if u0.length < 1e-6:
        u0 = Vector((0, 0, 1)).cross(t0)
    u0.normalize()
    frames = [(t0, u0.cross(t0).normalized(), u0)]  # (tangent, binormal=x_local, normal=y_local)
    for i in range(1, n_st):
        prev_t, prev_b, prev_n = frames[-1]
        cur_t = tangents[i]
        rot = prev_t.rotation_difference(cur_t)
        cur_n = (rot @ prev_n)
        # Blend mildly toward local up_hint to maintain intended roll orientation without twisting
        hint = up_hints[i] - up_hints[i].dot(cur_t) * cur_t
        if hint.length > 1e-5:
            hint.normalize()
            cur_n = (cur_n * 0.70 + hint * 0.30).normalized()
        cur_n = (cur_n - cur_n.dot(cur_t) * cur_t).normalized()
        cur_b = cur_n.cross(cur_t).normalized()
        frames.append((cur_t, cur_b, cur_n))

    if profile_fn is None:
        def profile_fn(th, t_norm):
            return (math.cos(th), math.sin(th))

    rings = []
    ring_vs = []

    def add_ring(center: Vector, tang: Vector, b_ax: Vector, n_ax: Vector, rx: float, ry: float, t_norm: float, v_coord: float):
        row = []
        for j in range(n_seg):
            th = (j / n_seg) * 2.0 * math.pi
            px_l, py_l = profile_fn(th, t_norm)
            co = center + b_ax * (px_l * rx) + n_ax * (py_l * ry)
            row.append(bm.verts.new(co))
        rings.append(row)
        ring_vs.append(v_coord)

    # Start hemispherical cap rings (converging backward from station 0 with distinct monotonic V)
    v_s_base = uv_v_list[0]
    v_s_step = max(0.004, min(0.015, v_s_base - 0.002)) / max(1, cap_rings + 1)
    t_s, b_s, n_s = frames[0]
    cap_depth_s = min(rx_list[0], ry_list[0]) * 0.85
    for k in range(cap_rings, 0, -1):
        phi = (k / (cap_rings + 1)) * (math.pi * 0.5)
        r_scale = math.cos(phi)
        z_off = -math.sin(phi) * cap_depth_s
        add_ring(spine[0] + t_s * z_off, t_s, b_s, n_s, rx_list[0] * r_scale, ry_list[0] * r_scale, 0.0, v_s_base - k * v_s_step)
    pole_start_v = max(0.001, v_s_base - (cap_rings + 1) * v_s_step)
    pole_start = bm.verts.new(spine[0] - t_s * cap_depth_s)

    # Body stations
    for i in range(n_st):
        t_i, b_i, n_i = frames[i]
        add_ring(spine[i], t_i, b_i, n_i, rx_list[i], ry_list[i], i / max(1, n_st - 1), uv_v_list[i])

    # End hemispherical cap rings (converging forward from last station with distinct monotonic V)
    v_e_base = uv_v_list[-1]
    v_e_step = max(0.004, min(0.015, 0.998 - v_e_base)) / max(1, cap_rings + 1)
    t_e, b_e, n_e = frames[-1]
    cap_depth_e = min(rx_list[-1], ry_list[-1]) * 0.90
    for k in range(1, cap_rings + 1):
        phi = (k / (cap_rings + 1)) * (math.pi * 0.5)
        r_scale = math.cos(phi)
        z_off = math.sin(phi) * cap_depth_e
        add_ring(spine[-1] + t_e * z_off, t_e, b_e, n_e, rx_list[-1] * r_scale, ry_list[-1] * r_scale, 1.0, v_e_base + k * v_e_step)
    pole_end_v = min(0.999, v_e_base + (cap_rings + 1) * v_e_step)
    pole_end = bm.verts.new(spine[-1] + t_e * cap_depth_e)

    # Connect quad strips between rings
    for r in range(len(rings) - 1):
        r0, r1 = rings[r], rings[r + 1]
        v0, v1 = ring_vs[r], ring_vs[r + 1]
        for j in range(n_seg):
            jn = (j + 1) % n_seg
            u0, u1 = j / n_seg, (j + 1) / n_seg
            f = bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
            f.smooth = True
            uvs = ((u0, v0), (u1, v0), (u1, v1), (u0, v1))
            for loop, uv in zip(f.loops, uvs):
                loop[uv_layer].uv = uv

    # Connect start & end cap triangle fans to poles (using distinct pole V for non-zero UV area)
    first_r = rings[0]
    for j in range(n_seg):
        jn = (j + 1) % n_seg
        f = bm.faces.new((pole_start, first_r[jn], first_r[j]))
        f.smooth = True
        u_mid = (j + 0.5) / n_seg
        for loop, uv in zip(f.loops, ((u_mid, pole_start_v), ((j + 1) / n_seg, ring_vs[0]), (j / n_seg, ring_vs[0]))):
            loop[uv_layer].uv = uv

    last_r = rings[-1]
    for j in range(n_seg):
        jn = (j + 1) % n_seg
        f = bm.faces.new((last_r[j], last_r[jn], pole_end))
        f.smooth = True
        u_mid = (j + 0.5) / n_seg
        for loop, uv in zip(f.loops, ((j / n_seg, ring_vs[-1]), ((j + 1) / n_seg, ring_vs[-1]), (u_mid, pole_end_v))):
            loop[uv_layer].uv = uv

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.dissolve_degenerate(bm, dist=1e-6, edges=bm.edges)


def build_crescent_moon(mat_moon, col):
    """Build thick, smoothly curved crescent moon crown seated at crown top, oriented per reference."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    # Build arc in local X-Z crescent plane (back curved toward -X, opening toward +X):
    # Sweeps from upper rounded horn (~ +68 deg) through back (-X, 180 deg) to lower rounded horn (~ 292 deg).
    n_st = 44
    th_start = math.radians(52.0)
    th_end = math.radians(310.0)
    spine = []
    up_hints = []
    rx_list = []
    ry_list = []
    uv_v_list = []

    for i in range(n_st):
        t = i / (n_st - 1)
        th = th_start + (th_end - th_start) * t
        # Deep C-crescent arc with full curled horns and plump rounded waist
        rad_x = 0.092
        rad_z = 0.105
        x = rad_x * math.cos(th)
        z = rad_z * math.sin(th)
        spine.append(Vector((x, 0.0, z)))
        # Keep local cross-section X axis parallel to front-back Y so rx = front-back depth, ry = radial in-plane width
        up_hints.append(Vector((math.cos(th), 0.0, math.sin(th))))

        # Smooth rounded crescent thickness profile: thick pillowy belly at mid, daintier rounded almond-bulb tips at t=0,1
        bell = math.sin(math.pi * t) ** 0.78
        lower_w = 1.0 + 0.06 * smoothstep(0.35, 0.78, t)
        rx_depth = (0.014 + 0.031 * bell) * lower_w   # half-thickness front-to-back (~9.0 cm at mid, ~2.8 cm tips)
        ry_width = (0.012 + 0.039 * bell) * lower_w   # radial crescent width (~10.2 cm at mid, ~2.4 cm tips)
        rx_list.append(rx_depth)
        ry_list.append(ry_width)
        uv_v_list.append(0.04 + 0.92 * t)

    # Soft superellipse cross-section for plump porcelain feel
    def moon_prof(ang, t_norm):
        c, s = math.cos(ang), math.sin(ang)
        sx = math.copysign(abs(c) ** 0.94, c)
        sy = math.copysign(abs(s) ** 0.94, s)
        return (sx, sy)

    add_capped_swept_tube(
        bm, uv_layer, spine, up_hints, rx_list, ry_list, uv_v_list,
        n_seg=28, cap_rings=5, profile_fn=moon_prof,
    )

    me = bpy.data.meshes.new("CUR-009-Q4_crescent_moon_Mesh")
    bm.to_mesh(me)
    bm.free()

    obj = bpy.data.objects.new("CUR-009-Q4_crescent_moon", me)
    col.objects.link(obj)
    obj.data.materials.append(mat_moon)
    # Orient crescent plane facing cleanly toward -36 deg yaw with gentle crown tilt so both horns read clearly
    obj.rotation_euler = Euler((math.radians(4.0), math.radians(-12.0), math.radians(-38.0)), "XYZ")
    # Seated at crown top (bottom belly embeds ~1.2 cm into Z=0.525 while lower horn clears forehead cleanly!)
    obj.location = Vector((0.004, -0.010, 0.620))
    bpy.context.view_layer.update()
    with bpy.context.temp_override(object=obj, active_object=obj, selected_objects=[obj], selected_editable_objects=[obj]):
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return obj


def build_petal_ear(name: str, sign_x: float, mat_ear, col):
    """Build large downward-curving plump petal ear with outward-flared tip and smooth lavender->pink UV gradient."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    # Author -X template spline (sign_x = -1), then mirror X cleanly for +X so symmetry is exact.
    # Higher temple root (-0.190, -0.008, 0.432) arching gracefully out & slightly down to flared petal tip (-0.545, -0.010, 0.312)
    # Neutral Y=-0.010 lets BOTH left (-X) and far right (+X) ears sweep symmetrically outside body silhouette in -52 deg 3/4!
    p0 = Vector((-0.190, -0.006, 0.432))
    p1 = Vector((-0.325, -0.008, 0.440))
    p2 = Vector((-0.445, -0.010, 0.335))
    p3 = Vector((-0.548, -0.010, 0.314))

    n_st = 34
    spine = []
    up_hints = []
    rx_list = []
    ry_list = []
    uv_v_list = []

    for i in range(n_st):
        t = i / (n_st - 1)
        pt = cubic_bezier(p0, p1, p2, p3, t)
        if sign_x > 0.0:
            pt.x = -pt.x
        spine.append(pt)

        # Keep petal broad face oriented slightly forward/upward so both ears show lush lavender-to-pink gradient
        up = Vector((-0.12 * sign_x, -0.36, 0.92)).normalized()
        up_hints.append(up)

        # Sleek botanical petal width (~12.4 cm max width): narrow stem root -> lush mid petal -> rounded petal tip
        w_env = (
            0.30 * (1.0 - smoothstep(0.0, 0.35, t))
            + 0.94 * math.sin(math.pi * (t ** 0.80))
            + 0.18 * smoothstep(0.55, 0.92, t) * (1.0 - smoothstep(0.92, 1.0, t))
        )
        half_w = 0.012 + 0.052 * min(1.0, w_env)
        # Cushion thickness: ~5.2 cm at upper-mid, tapering smoothly to 2.2 cm at rounded petal edge
        half_h = 0.023 * (1.0 - 0.48 * (t ** 1.35)) + 0.006 * math.sin(math.pi * t)
        rx_list.append(half_w)
        ry_list.append(half_h)
        uv_v_list.append(0.03 + 0.94 * t)

    # Plump cushioned petal cross-section with gentle dorsal crease & soft underside
    def petal_prof(th, t_norm):
        c, s = math.cos(th), math.sin(th)
        # Delicate central petal crease along upper-outer blade & subtle tip flare
        crease = -0.10 * smoothstep(0.28, 0.85, t_norm) * math.exp(-((c * 2.2) ** 2))
        cup = -0.10 * smoothstep(0.40, 0.92, t_norm) * (c * c - 0.35)
        sx = math.copysign(abs(c) ** 0.88, c)
        sy = math.copysign(abs(s) ** 0.92, s)
        if s > 0.0:
            sy += crease
        else:
            sy *= 0.72
        sy += cup
        return (sx, sy)

    add_capped_swept_tube(
        bm, uv_layer, spine, up_hints, rx_list, ry_list, uv_v_list,
        n_seg=28, cap_rings=4, profile_fn=petal_prof,
    )

    me = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(me)
    bm.free()

    obj = bpy.data.objects.new(name, me)
    col.objects.link(obj)
    obj.data.materials.append(mat_ear)
    return obj


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=str(CUR001_BLEND))

    before = {n: sh.hash_object(bpy.data.objects[n]) for n in LOCKED_INHERITED}
    col = bpy.data.objects["CUR-010-Q2_body"].users_collection[0]

    sh.remove_objs(REMOVE_CUR001)
    swap_materials()

    mat_moon = make_textured_mat(
        "Mat_CUR-009-Q4_Moon",
        TEX_DIR / "T_Curlet_CUR-009-Q4_Moon.png",
        roughness=0.34,
        coat=0.24,
        coat_rough=0.14,
        sss=0.06,
        sheen=0.05,
    )
    mat_ear = make_textured_mat(
        "Mat_CUR-009-Q4_PetalEar",
        TEX_DIR / "T_Curlet_CUR-009-Q4_PetalEar.png",
        roughness=0.52,
        coat=0.04,
        coat_rough=0.22,
        sss=0.08,
        sheen=0.14,
    )

    build_crescent_moon(mat_moon, col)
    build_petal_ear("CUR-009-Q4_petal_ear_l", +1.0, mat_ear, col)
    build_petal_ear("CUR-009-Q4_petal_ear_r", -1.0, mat_ear, col)

    for m in list(bpy.data.materials):
        if m.users == 0:
            bpy.data.materials.remove(m)
    for im in list(bpy.data.images):
        if im.users == 0:
            bpy.data.images.remove(im)

    rep = sh.verify_and_save(
        OUT_DIR,
        "CUR-009-q4-source",
        LOCKED_INHERITED,
        before,
        "e5fa897 (CUR-001-original-curlet-q4/CUR-001-q4-source.blend)",
    )
    print("@@JSON@@" + json.dumps(rep))


if __name__ == "__main__":
    main()
