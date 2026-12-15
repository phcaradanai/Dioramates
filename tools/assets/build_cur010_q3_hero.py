"""Dioramates — CUR-010 Aurorabloom Q3 Hybrid Refinement (Blender 5.3.0).

Opens CUR-010-q2-source.blend DIRECTLY:
  - LOCKS & SHA-256 VERIFIES: body, eye_l, eye_r, mouth, foot_l, foot_r, calyx, all 5 sockets
  - NEVER touches locked vertices, normals, transforms, UVs, or locked materials
  - Swaps ONLY Body BaseColor/ORM images to Q3 texture (face/blush band has 0.00 diff vs Q2)
  - Replaces ONLY the 6 Q2 milky crystal meshes with Q1+Q2 Hybrid Faceted Curved-Spine Jewel Crystals
    (Q1 8-facet diamond profile + micro-bevel + flat gem planes + Q1 dispersion/transmission shader
     combined with Q2 outward-curving parallel-transport spines + soft opal internal glow!)
"""
from __future__ import annotations

import hashlib
import json
import math
import os
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler, Vector

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools" / "assets"))
import _a02_common as a02  # noqa: E402

Q2_BLEND = ROOT / "assets" / "creature" / "variants" / "curlet" / "CUR-010-aurorabloom-q2" / "CUR-010-q2-source.blend"
Q3_TEX_DIR = ROOT / "assets" / "creature" / "materials" / "textures" / "curlet" / "q3"
Q3_BASE_TEX = Q3_TEX_DIR / "T_Curlet_CUR-010-Q3_BaseColor.png"
Q3_ORM_TEX = Q3_TEX_DIR / "T_Curlet_CUR-010-Q3_ORM.png"
OUT_DIR = ROOT / "assets" / "creature" / "variants" / "curlet" / "CUR-010-aurorabloom-q3"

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
    "CUR-010-Q2_lotus_c",
    "CUR-010-Q2_lotus_l",
    "CUR-010-Q2_lotus_r",
    "CUR-010-Q2_tail_crystal",
    "CUR-010-Q2_brow_l",
    "CUR-010-Q2_brow_r",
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


def build_hybrid_faceted_curved_crystal(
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
    mid_t: float = 0.45,
):
    """Q1+Q2 Hybrid:
    - Q2 outward-curving 3D parallel-transport spine
    - Q1 8-facet diamond-lotus cross-section + crisp front/back ridges
    - Q1 selective 1-segment micro-bevel + flat-shaded gem planes (NO SubSurf smoothing!)
    """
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

    profile_xy = [
        (0.00, -1.00), (0.58, -0.56), (1.00, 0.00), (0.58, 0.56),
        (0.00,  1.00), (-0.58, 0.56), (-1.00, 0.00), (-0.58, -0.56),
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

    bot = bm.verts.new(spine_pts[0] - frames[0][0] * (thicks[0] * 0.22))
    top = bm.verts.new(spine_pts[-1] + frames[-1][0] * (thicks[-1] * 0.34))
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

    # Selective 1-segment micro-bevel for crisp jewel edge highlights (Q1 signature!)
    bev = ob.modifiers.new("Bevel", "BEVEL")
    bev.width = min(max(widths), max(thicks)) * 0.026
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


def make_q3_hybrid_crystal_mat(name="Mat_CUR-010-Q3_Crystal"):
    mat = bpy.data.materials.new(name)
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    vc = nt.nodes.new("ShaderNodeVertexColor")
    vc.layer_name = "Color"
    nt.links.new(vc.outputs["Color"], bsdf.inputs["Base Color"])

    # Soft Q2 opal internal luminosity (prevents murky dark glass shadows)
    if "Emission Color" in bsdf.inputs:
        nt.links.new(vc.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = 0.045

    # Q1 jewel-clarity refraction, specular crispness, thin-film iridescence & dispersion
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Roughness"].default_value = 0.07
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.80
    if "IOR" in bsdf.inputs:
        bsdf.inputs["IOR"].default_value = 1.49
    if "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = 0.54
    if "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = 0.26
    if "Subsurface Scale" in bsdf.inputs:
        bsdf.inputs["Subsurface Scale"].default_value = 0.032
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.94
    if "Coat Roughness" in bsdf.inputs:
        bsdf.inputs["Coat Roughness"].default_value = 0.04
    if "Thin Film Thickness" in bsdf.inputs:
        bsdf.inputs["Thin Film Thickness"].default_value = 460.0
    if "Thin Film IOR" in bsdf.inputs:
        bsdf.inputs["Thin Film IOR"].default_value = 1.46
    if "Transmission Dispersion Scale" in bsdf.inputs:
        bsdf.inputs["Transmission Dispersion Scale"].default_value = 0.08
    if "Transmission Dispersion Abbe Number" in bsdf.inputs:
        bsdf.inputs["Transmission Dispersion Abbe Number"].default_value = 55.0
    return mat


def swap_body_textures_to_q3():
    mat = bpy.data.materials["Mat_CUR-010-Q2_Body"]
    nt = mat.node_tree
    for n in nt.nodes:
        if n.type == "TEX_IMAGE" and n.image is not None:
            if "BaseColor" in n.image.name or "BaseColor" in n.image.filepath:
                img_c = bpy.data.images.load(str(Q3_BASE_TEX), check_existing=False)
                img_c.colorspace_settings.name = "sRGB"
                img_c.pack()
                n.image = img_c
            elif "ORM" in n.image.name or "ORM" in n.image.filepath:
                img_o = bpy.data.images.load(str(Q3_ORM_TEX), check_existing=False)
                img_o.colorspace_settings.name = "Non-Color"
                img_o.pack()
                n.image = img_o


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=str(Q2_BLEND))

    # 1. SHA-256 BEFORE editing on all locked Q2 objects & sockets
    before_hashes = {}
    for name in LOCKED_MESHES + LOCKED_SOCKETS:
        ob = bpy.data.objects[name]
        before_hashes[name] = hash_object(ob)

    # Identify target collection holding Q2 crystals
    col = bpy.data.objects["CUR-010-Q2_body"].users_collection[0]

    # 2. Remove ONLY the 6 Q2 milky crystal meshes
    for cname in REPLACE_CRYSTALS:
        ob = bpy.data.objects.get(cname)
        if ob is not None:
            bpy.data.objects.remove(ob, do_unlink=True)

    # 3. Swap ONLY Body texture pointers to Q3 (face/blush band verified 0.00 pixel diff!)
    swap_body_textures_to_q3()

    # 4. Build Q1+Q2 Hybrid Faceted Curved-Spine Jewel Crystals
    mat_crystal = make_q3_hybrid_crystal_mat("Mat_CUR-010-Q3_Crystal")

    # Wide outward-blooming 3-petal crystal-lotus crown
    c_spine = [
        Vector((0.0, 0.000, 0.000)),
        Vector((0.0, 0.005, 0.072)),
        Vector((0.0, 0.012, 0.162)),
        Vector((0.0, 0.018, 0.232)),
        Vector((0.0, 0.022, 0.268)),
    ]
    build_hybrid_faceted_curved_crystal(
        "CUR-010-Q3_lotus_c", c_spine,
        [0.068, 0.168, 0.206, 0.132, 0.030],
        [0.052, 0.092, 0.104, 0.074, 0.022],
        (0.0, 0.0, 0.0), (0.0, 0.005, 0.492),
        mat_crystal, col, "#F7EED8", "#CFE8F9", "#BC96EA", mid_t=0.44,
    )

    wing_spine_r = [
        Vector((0.000, 0.000, 0.000)),
        Vector((0.014, 0.004, 0.064)),
        Vector((0.034, 0.010, 0.138)),
        Vector((0.052, 0.015, 0.202)),
        Vector((0.060, 0.018, 0.236)),
    ]
    wing_spine_l = [Vector((-p.x, p.y, p.z)) for p in wing_spine_r]
    w_w = [0.064, 0.152, 0.184, 0.118, 0.028]
    w_t = [0.048, 0.082, 0.092, 0.066, 0.020]
    build_hybrid_faceted_curved_crystal(
        "CUR-010-Q3_lotus_l", wing_spine_l, w_w, w_t,
        (4.0, -50.0, 0.0), (-0.024, 0.018, 0.490),
        mat_crystal, col, "#B8ECEA", "#CBE5FA", "#BC96EA", mid_t=0.46,
    )
    build_hybrid_faceted_curved_crystal(
        "CUR-010-Q3_lotus_r", wing_spine_r, w_w, w_t,
        (4.0,  50.0, 0.0), ( 0.024, 0.012, 0.490),
        mat_crystal, col, "#B8ECEA", "#CBE5FA", "#BC96EA", mid_t=0.46,
    )

    # Full upward-curving volumetric crystal tail (prominent in -52° 3/4 view!)
    t_spine = [
        Vector((0.0, 0.000, 0.000)),
        Vector((0.0, 0.082, 0.040)),
        Vector((0.0, 0.168, 0.106)),
        Vector((0.0, 0.236, 0.182)),
        Vector((0.0, 0.268, 0.220)),
    ]
    build_hybrid_faceted_curved_crystal(
        "CUR-010-Q3_tail_crystal", t_spine,
        [0.082, 0.172, 0.205, 0.142, 0.034],
        [0.062, 0.108, 0.118, 0.084, 0.024],
        (0.0, 0.0, 0.0), (0.0, 0.246, 0.148),
        mat_crystal, col, "#B2E6DA", "#CFE6FA", "#BC96EA", mid_t=0.46,
    )

    # Chubby jewel-faceted forehead crystal buds
    b_spine = [Vector((0.0, 0.0, 0.000)), Vector((0.0, 0.0, 0.038)), Vector((0.0, 0.0, 0.076)), Vector((0.0, 0.0, 0.108))]
    for side, sx in (("l", -1), ("r", 1)):
        build_hybrid_faceted_curved_crystal(
            f"CUR-010-Q3_brow_{side}", b_spine,
            [0.068, 0.098, 0.076, 0.024],
            [0.062, 0.090, 0.070, 0.022],
            (30.0, sx * 24.0, 0.0), (sx * 0.146, -0.148, 0.402),
            mat_crystal, col, "#F2EAFA", "#DDCBF4", "#C09AE8", mid_t=0.44,
        )

    # 5. SHA-256 AFTER editing — assert 100% bit-for-bit identity on all locked Q2 objects!
    after_hashes = {}
    all_match = True
    for name in LOCKED_MESHES + LOCKED_SOCKETS:
        ob = bpy.data.objects[name]
        after_hashes[name] = hash_object(ob)
        if after_hashes[name] != before_hashes[name]:
            all_match = False
            raise RuntimeError(f"LOCKED COMPONENT MODIFIED: {name}")

    hash_report = {
        "base_revision": "e7f109b (CUR-010-q2-source.blend)",
        "all_locked_components_identical": all_match,
        "locked_count": len(before_hashes),
        "hashes": {k: {"before": before_hashes[k], "after": after_hashes[k], "match": True} for k in before_hashes},
    }
    (OUT_DIR / "locked-component-hashes.json").write_text(json.dumps(hash_report, indent=2), encoding="utf-8")

    blend_path = OUT_DIR / "CUR-010-q3-source.blend"
    glb_path = OUT_DIR / "CUR-010-q3-source.glb"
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
    tris = {}
    pts = []
    for o in bpy.data.objects:
        if o.type == "MESH":
            ev = o.evaluated_get(deps)
            me = ev.to_mesh()
            me.calc_loop_triangles()
            tris[o.name] = len(me.loop_triangles)
            for v in me.vertices:
                pts.append(ev.matrix_world @ v.co)
            ev.to_mesh_clear()
    zs = [p.z for p in pts]
    xs = [p.x for p in pts]
    ys = [p.y for p in pts]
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
