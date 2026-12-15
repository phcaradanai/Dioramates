"""Dioramates -- CUR-010 Aurorabloom Q4 Targeted Final Corrections (Blender 5.3.0).

Opens CUR-010-q3-source.blend DIRECTLY:
  - SHA-256 LOCKS 12/12 objects & sockets: body, eye_l, eye_r, mouth, foot_l, foot_r,
    calyx, socket_head_top, socket_crown_l, socket_crown_r, socket_face_center, socket_tail_root
  - Swaps ONLY Body BaseColor & ORM textures to Q4 (richer mint -> sky-blue -> lavender + high-arch aurora)
  - Replaces ONLY the 6 crystal meshes with bold 4-station kite-faceted gemstones:
      * Wider +/-58 deg outward-blooming lotus crown
      * Larger, clearly readable flat-shaded gemstone planes (softened micro-bevel, NO SubSurf blur)
      * Plump rounded volumetric curved gemstone tail
      * Lowered Transmission Weight (0.20 vs 0.54) for vivid gemstone depth & color separation
"""
from __future__ import annotations

import hashlib
import json
import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler, Vector

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools" / "assets"))
import _a02_common as a02  # noqa: E402

Q3_BLEND = ROOT / "assets" / "creature" / "variants" / "curlet" / "CUR-010-aurorabloom-q3" / "CUR-010-q3-source.blend"
Q4_TEX_DIR = ROOT / "assets" / "creature" / "materials" / "textures" / "curlet" / "q4"
Q4_BASE_TEX = Q4_TEX_DIR / "T_Curlet_CUR-010-Q4_BaseColor.png"
Q4_ORM_TEX = Q4_TEX_DIR / "T_Curlet_CUR-010-Q4_ORM.png"
OUT_DIR = ROOT / "assets" / "creature" / "variants" / "curlet" / "CUR-010-aurorabloom-q4"

LOCKED_MESHES = [
    "CUR-010-Q2_body",
    "CUR-010-Q2_eye_l",
    "CUR-010-Q2_eye_r",
    "CUR-010-Q2_mouth",
    "CUR-010-Q2_foot_l",
    "CUR-010-Q2_foot_r",
    "CUR-010-Q2_calyx",
]
LOCKED_SOCKETS = [
    "socket_head_top",
    "socket_crown_l",
    "socket_crown_r",
    "socket_face_center",
    "socket_tail_root",
]
REPLACE_CRYSTALS = [
    "CUR-010-Q3_lotus_c",
    "CUR-010-Q3_lotus_l",
    "CUR-010-Q3_lotus_r",
    "CUR-010-Q3_tail_crystal",
    "CUR-010-Q3_brow_l",
    "CUR-010-Q3_brow_r",
]


def hash_object(ob) -> str:
    h = hashlib.sha256()
    h.update(ob.name.encode("utf-8"))
    loc = [round(float(x), 5) for x in ob.location]
    rot = [round(float(x), 5) for x in ob.rotation_euler]
    scl = [round(float(x), 5) for x in ob.scale]
    h.update(json.dumps({"loc": loc, "rot": rot, "scl": scl}).encode("utf-8"))
    if ob.type == "MESH":
        me = ob.data
        verts = [[round(float(c), 5) for c in v.co] for v in me.vertices]
        polys = [list(p.vertices) for p in me.polygons]
        uvs = []
        if me.uv_layers.active:
            uvs = [[round(float(d.uv.x), 5), round(float(d.uv.y), 5)] for d in me.uv_layers.active.data]
        mats = [m.name for m in me.materials if m]
        h.update(json.dumps({"v": verts, "p": polys, "uv": uvs, "m": mats}).encode("utf-8"))
    return h.hexdigest()


def paint_tristop_vcol_spine(ob, hex_bot, hex_mid, hex_top, mid_t=0.46, spine_start=None, spine_end=None):
    me = ob.data
    if "Color" not in me.color_attributes:
        me.color_attributes.new(name="Color", type="BYTE_COLOR", domain="CORNER")
    ca = me.color_attributes["Color"]
    cb = a02.hex_to_linear_rgba(hex_bot)
    cm = a02.hex_to_linear_rgba(hex_mid)
    ct = a02.hex_to_linear_rgba(hex_top)
    axis_v = spine_end - spine_start
    alen = max(1e-5, axis_v.length_squared)
    ts = [max(0.0, min(1.0, (v.co - spine_start).dot(axis_v) / alen)) for v in me.vertices]
    for poly in me.polygons:
        for li in poly.loop_indices:
            t = ts[me.loops[li].vertex_index]
            if t <= mid_t:
                k = t / max(1e-5, mid_t)
                col = tuple(cb[i] + (cm[i] - cb[i]) * k for i in range(4))
            else:
                k = (t - mid_t) / max(1e-5, 1.0 - mid_t)
                col = tuple(cm[i] + (ct[i] - cm[i]) * k for i in range(4))
            ca.data[li].color = col
    me.update()


def build_kite_faceted_gem(
    name: str,
    spine_pts: list[Vector],
    widths: list[float],
    thicks: list[float],
    rot_deg: tuple[float, float, float],
    base_loc: tuple[float, float, float],
    mat,
    col,
    hex_bot: str,
    hex_mid: str,
    hex_top: str,
    mid_t: float = 0.44,
):
    """4-station broad organic kite-diamond gemstone: large crisp jewel planes + soft micro-bevel."""
    bm = bmesh.new()
    n_s = len(spine_pts)
    t0 = (spine_pts[1] - spine_pts[0]).normalized()
    ref = Vector((0.0, 1.0, 0.0)) if abs(t0.y) < 0.85 else Vector((1.0, 0.0, 0.0))
    u0 = ref.cross(t0).normalized()
    v0 = t0.cross(u0).normalized()
    frames = [(t0, u0, v0)]
    for i in range(1, n_s):
        ti = (spine_pts[i + 1] - spine_pts[i - 1]).normalized() if i < n_s - 1 else (spine_pts[-1] - spine_pts[-2]).normalized()
        q = frames[-1][0].rotation_difference(ti)
        ui = (q @ frames[-1][1]).normalized()
        vi = ti.cross(ui).normalized()
        frames.append((ti, ui, vi))

    # 8-vertex broad kite-diamond profile with crisp central ridge front & back
    profile_xy = [
        (0.00, -1.00), (0.60, -0.52), (1.00, 0.00), (0.60, 0.52),
        (0.00,  1.00), (-0.60, 0.52), (-1.00, 0.00), (-0.60, -0.52),
    ]
    rings = []
    for i in range(n_s):
        _, ui, vi = frames[i]
        hw, ht = widths[i] * 0.5, thicks[i] * 0.5
        rings.append([bm.verts.new(spine_pts[i] + ui * (px * hw) + vi * (py * ht)) for px, py in profile_xy])

    for a, b in zip(rings[:-1], rings[1:]):
        for j in range(8):
            jn = (j + 1) % 8
            bm.faces.new((a[j], a[jn], b[jn], b[j]))

    bot = bm.verts.new(spine_pts[0] - frames[0][0] * (thicks[0] * 0.24))
    top = bm.verts.new(spine_pts[-1] + frames[-1][0] * (thicks[-1] * 0.36))
    for j in range(8):
        jn = (j + 1) % 8
        bm.faces.new((bot, rings[0][jn], rings[0][j]))
        bm.faces.new((rings[-1][j], rings[-1][jn], top))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()

    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)

    # Selective 1-segment micro-bevel for crisp yet soft collectible-toy gem edges
    bev = ob.modifiers.new("Bevel", "BEVEL")
    bev.width = min(max(widths), max(thicks)) * 0.032
    bev.segments = 1
    bev.use_clamp_overlap = True
    bev.limit_method = "ANGLE"
    bev.angle_limit = math.radians(22)
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier=bev.name)

    bm2 = bmesh.new()
    bm2.from_mesh(ob.data)
    bmesh.ops.remove_doubles(bm2, verts=bm2.verts, dist=0.0005)
    bmesh.ops.dissolve_degenerate(bm2, dist=0.0004, edges=bm2.edges)
    bmesh.ops.recalc_face_normals(bm2, faces=bm2.faces)
    bm2.to_mesh(ob.data)
    bm2.free()

    paint_tristop_vcol_spine(ob, hex_bot, hex_mid, hex_top, mid_t=mid_t, spine_start=spine_pts[0], spine_end=spine_pts[-1])
    ob.rotation_euler = Euler([math.radians(a) for a in rot_deg], "XYZ")
    ob.location = Vector(base_loc)
    a02.apply_xform(ob)
    return a02.finish_mesh(ob, mat, col, smart_uv=True, smooth=False)


def make_q4_gemstone_mat(name="Mat_CUR-010-Q4_Crystal"):
    mat = bpy.data.materials.new(name)
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    vc = nt.nodes.new("ShaderNodeVertexColor")
    vc.layer_name = "Color"
    nt.links.new(vc.outputs["Color"], bsdf.inputs["Base Color"])

    if "Emission Color" in bsdf.inputs:
        nt.links.new(vc.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = 0.035

    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Roughness"].default_value = 0.08
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.82
    if "IOR" in bsdf.inputs:
        bsdf.inputs["IOR"].default_value = 1.48
    if "Transmission Weight" in bsdf.inputs:
        # Lowered from 0.54 -> 0.20 so gemstones stay rich, luminous, and vividly colored!
        bsdf.inputs["Transmission Weight"].default_value = 0.20
    if "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = 0.22
    if "Subsurface Scale" in bsdf.inputs:
        bsdf.inputs["Subsurface Scale"].default_value = 0.030
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.92
    if "Coat Roughness" in bsdf.inputs:
        bsdf.inputs["Coat Roughness"].default_value = 0.04
    if "Thin Film Thickness" in bsdf.inputs:
        bsdf.inputs["Thin Film Thickness"].default_value = 440.0
    if "Thin Film IOR" in bsdf.inputs:
        bsdf.inputs["Thin Film IOR"].default_value = 1.46
    return mat


def swap_body_textures_to_q4():
    mat = bpy.data.materials["Mat_CUR-010-Q2_Body"]
    nt = mat.node_tree
    for n in nt.nodes:
        if n.type == "TEX_IMAGE" and n.image is not None:
            if "BaseColor" in n.image.name or "BaseColor" in n.image.filepath:
                img_c = bpy.data.images.load(str(Q4_BASE_TEX), check_existing=False)
                img_c.colorspace_settings.name = "sRGB"
                img_c.pack()
                n.image = img_c
            elif "ORM" in n.image.name or "ORM" in n.image.filepath:
                img_o = bpy.data.images.load(str(Q4_ORM_TEX), check_existing=False)
                img_o.colorspace_settings.name = "Non-Color"
                img_o.pack()
                n.image = img_o


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=str(Q3_BLEND))

    before_hashes = {n: hash_object(bpy.data.objects[n]) for n in LOCKED_MESHES + LOCKED_SOCKETS}
    col = bpy.data.objects["CUR-010-Q2_body"].users_collection[0]

    for cname in REPLACE_CRYSTALS:
        ob = bpy.data.objects.get(cname)
        if ob is not None:
            bpy.data.objects.remove(ob, do_unlink=True)

    swap_body_textures_to_q4()
    mat_crystal = make_q4_gemstone_mat("Mat_CUR-010-Q4_Crystal")

    # 1. Central royal diamond lotus petal (4 stations -> bold crisp gem planes!)
    c_spine = [
        Vector((0.0, 0.000, 0.000)),
        Vector((0.0, 0.005, 0.072)),
        Vector((0.0, 0.012, 0.168)),
        Vector((0.0, 0.018, 0.255)),
    ]
    build_kite_faceted_gem(
        "CUR-010-Q4_lotus_c", c_spine,
        [0.084, 0.198, 0.252, 0.036],
        [0.062, 0.112, 0.126, 0.024],
        (0.0, 0.0, 0.0), (0.0, 0.005, 0.490),
        mat_crystal, col, "#FCECC9", "#A2D6F7", "#A98AE8", mid_t=0.42,
    )

    # 2. Wide outward-blooming side lotus petals splayed at +/-58 deg
    wing_r = [
        Vector((0.000, 0.000, 0.000)),
        Vector((0.014, 0.005, 0.068)),
        Vector((0.036, 0.012, 0.158)),
        Vector((0.056, 0.018, 0.242)),
    ]
    wing_l = [Vector((-p.x, p.y, p.z)) for p in wing_r]
    w_w = [0.076, 0.178, 0.226, 0.032]
    w_t = [0.056, 0.098, 0.108, 0.022]
    build_kite_faceted_gem(
        "CUR-010-Q4_lotus_l", wing_l, w_w, w_t,
        (6.0, -58.0, 0.0), (-0.026, 0.015, 0.488),
        mat_crystal, col, "#9BE2DF", "#9ECFF7", "#AC8BE8", mid_t=0.44,
    )
    build_kite_faceted_gem(
        "CUR-010-Q4_lotus_r", wing_r, w_w, w_t,
        (6.0,  58.0, 0.0), ( 0.026, 0.015, 0.488),
        mat_crystal, col, "#9BE2DF", "#9ECFF7", "#AC8BE8", mid_t=0.44,
    )

    # 3. Rounded, plump, volumetric curved gemstone tail
    t_spine = [
        Vector((0.0, 0.000, 0.000)),
        Vector((0.0, 0.088, 0.052)),
        Vector((0.0, 0.188, 0.132)),
        Vector((0.0, 0.274, 0.232)),
    ]
    build_kite_faceted_gem(
        "CUR-010-Q4_tail_crystal", t_spine,
        [0.096, 0.198, 0.238, 0.038],
        [0.072, 0.124, 0.140, 0.026],
        (0.0, 0.0, 0.0), (0.0, 0.240, 0.138),
        mat_crystal, col, "#9FE0D5", "#A8D4F7", "#B28EE9", mid_t=0.45,
    )

    # 4. Chubby jewel-faceted forehead crystal buds
    b_spine = [Vector((0.0, 0.0, 0.000)), Vector((0.0, 0.0, 0.036)), Vector((0.0, 0.0, 0.074)), Vector((0.0, 0.0, 0.106))]
    for side, sx in (("l", -1), ("r", 1)):
        build_kite_faceted_gem(
            f"CUR-010-Q4_brow_{side}", b_spine,
            [0.074, 0.106, 0.082, 0.024],
            [0.066, 0.096, 0.074, 0.022],
            (30.0, sx * 24.0, 0.0), (sx * 0.146, -0.148, 0.402),
            mat_crystal, col, "#F0E4FA", "#C9A6F2", "#A982E4", mid_t=0.44,
        )

    # Verify 12/12 locked SHA-256 bit-for-bit identical
    after_hashes = {n: hash_object(bpy.data.objects[n]) for n in LOCKED_MESHES + LOCKED_SOCKETS}
    all_match = all(after_hashes[k] == before_hashes[k] for k in before_hashes)
    if not all_match:
        bad = [k for k in before_hashes if after_hashes[k] != before_hashes[k]]
        raise RuntimeError(f"LOCKED COMPONENTS MODIFIED: {bad}")

    hash_report = {
        "base_revision": "451acdd (CUR-010-q3-source.blend)",
        "all_locked_components_identical": all_match,
        "locked_count": len(before_hashes),
        "hashes": {k: {"before": before_hashes[k], "after": after_hashes[k], "match": True} for k in before_hashes},
    }
    (OUT_DIR / "locked-component-hashes.json").write_text(json.dumps(hash_report, indent=2), encoding="utf-8")

    blend_path = OUT_DIR / "CUR-010-q4-source.blend"
    glb_path = OUT_DIR / "CUR-010-q4-source.glb"
    bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))
    bpy.ops.export_scene.gltf(
        filepath=str(glb_path),
        export_format="GLB",
        use_selection=False,
        export_apply=True,
        export_yup=True,
        export_normals=True,
        export_texcoords=True,
        export_materials="EXPORT",
        export_extras=True,
    )

    deps = bpy.context.evaluated_depsgraph_get()
    tris, pts = {}, []
    for o in bpy.data.objects:
        if o.type == "MESH":
            ev = o.evaluated_get(deps)
            me = ev.to_mesh()
            me.calc_loop_triangles()
            tris[o.name] = len(me.loop_triangles)
            for v in me.vertices:
                pts.append(ev.matrix_world @ v.co)
            ev.to_mesh_clear()
    xs, ys, zs = [p.x for p in pts], [p.y for p in pts], [p.z for p in pts]
    rep = {
        "ok": True,
        "all_locked_identical": all_match,
        "blend": str(blend_path),
        "glb": str(glb_path),
        "total_tris": sum(tris.values()),
        "tris": tris,
        "dims_cm": {
            "width_x": round((max(xs) - min(xs)) * 100, 2),
            "depth_y": round((max(ys) - min(ys)) * 100, 2),
            "height_z": round((max(zs) - min(zs)) * 100, 2),
            "min_z_m": round(min(zs), 5),
        },
    }
    print("@@JSON@@" + json.dumps(rep))


if __name__ == "__main__":
    main()
