"""CUR-010 Aurorabloom Q4 -- Crown Crystal Geometry Refinement Only (Blender 5.3.0).

Directly opens approved-material base CUR-010-q4-cand_c.blend:
  - SHA-256 LOCKS ALL 16/16 non-crown objects & sockets (body, eyes, mouth, feet,
    calyx, tail_crystal, brow_l, brow_r, root, and 5 sockets) bit-for-bit!
  - SHA-256 LOCKS ALL 5/5 non-crystal materials AND Candidate C Mat_CUR-010-Q4_Crystal bit-for-bit!
  - Replaces ONLY CUR-010-Q4_lotus_c, CUR-010-Q4_lotus_l, CUR-010-Q4_lotus_r with
    reference-traced 3-petal crystal lotus geometry:
      * Central crystal: upright, slender tapered root, gracefully curved lotus margins,
        elegant tapered pointed apex, crisp 8-facet jewel table + ridge planes
      * Side crystals: wider, softer, petal-shaped outward-bowing lotus bellies angled
        cleanly outward (~ +/-54 deg) with curved spine and rounded petal-gem tips
      * Slightly rounded gemstone edges via Bevel (segments=2, MITER_ARC) + smooth-by-angle
        custom/weighted normals so facet faces remain crisp while rim highlights read soft & jewel-like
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
import _creature_studio as cs  # noqa: E402

CAND_C_BLEND = ROOT / "assets" / "creature" / "collection-boards" / "curlet" / "cur010-q4" / "candidates" / "CUR-010-q4-cand_c.blend"
OUT_DIR = ROOT / "assets" / "creature" / "variants" / "curlet" / "CUR-010-aurorabloom-q4"
OUT_BLEND = OUT_DIR / "CUR-010-q4-source.blend"
OUT_GLB = OUT_DIR / "CUR-010-q4-source.glb"

LOCKED_NON_CROWN_OBJECTS = [
    "CUR-010-Q2_body",
    "CUR-010-Q2_eye_l",
    "CUR-010-Q2_eye_r",
    "CUR-010-Q2_mouth",
    "CUR-010-Q2_foot_l",
    "CUR-010-Q2_foot_r",
    "CUR-010-Q2_calyx",
    "CUR-010-Q4_tail_crystal",
    "CUR-010-Q4_brow_l",
    "CUR-010-Q4_brow_r",
    "CUR-010-Q2_root",
    "socket_head_top",
    "socket_crown_l",
    "socket_crown_r",
    "socket_face_center",
    "socket_tail_root",
]

LOCKED_MATERIALS = [
    "Mat_CUR-010-Q2_Body",
    "Mat_CUR-010-Q2_Eye",
    "Mat_CUR-010-Q2_Feet",
    "Mat_CUR-010-Q2_Calyx",
    "Mat_CUR-010-Q2_Ink",
    "Mat_CUR-010-Q4_Crystal",
]


def hash_full_object(ob) -> str:
    h = hashlib.sha256()
    h.update(ob.name.encode("utf-8"))
    h.update(json.dumps({
        "loc": [round(float(x), 6) for x in ob.location],
        "rot": [round(float(x), 6) for x in ob.rotation_euler],
        "scl": [round(float(x), 6) for x in ob.scale],
    }).encode("utf-8"))
    if ob.type == "MESH":
        me = ob.data
        h.update(f"{len(me.vertices)}:{len(me.polygons)}".encode("utf-8"))
        for v in me.vertices:
            h.update(f"{v.co.x:.6f},{v.co.y:.6f},{v.co.z:.6f};".encode("utf-8"))
        for p in me.polygons:
            h.update((",".join(str(i) for i in p.vertices) + f":{int(p.use_smooth)}|").encode("utf-8"))
        if me.uv_layers.active:
            for d in me.uv_layers.active.data:
                h.update(f"{d.uv.x:.5f},{d.uv.y:.5f};".encode("utf-8"))
        ca = me.color_attributes.get("Color")
        if ca:
            for d in ca.data:
                h.update(f"{d.color[0]:.4f},{d.color[1]:.4f},{d.color[2]:.4f},{d.color[3]:.4f};".encode("utf-8"))
        h.update(json.dumps([m.name if m else None for m in me.materials]).encode("utf-8"))
    return h.hexdigest()


def hash_material_graph(mat) -> str:
    h = hashlib.sha256()
    h.update(mat.name.encode("utf-8"))
    nt = mat.node_tree
    h.update(json.dumps(sorted([(n.name, n.type) for n in nt.nodes])).encode("utf-8"))
    links = sorted([f"{l.from_node.name}.{l.from_socket.name}->{l.to_node.name}.{l.to_socket.name}" for l in nt.links])
    h.update(json.dumps(links).encode("utf-8"))
    for n in sorted(nt.nodes, key=lambda x: x.name):
        for inp in n.inputs:
            if not inp.is_linked and hasattr(inp, "default_value"):
                val = inp.default_value
                try:
                    val_s = [round(float(v), 5) for v in val]
                except TypeError:
                    val_s = str(val)
                h.update(f"{n.name}.{inp.name}={val_s};".encode("utf-8"))
        if n.type == "TEX_IMAGE" and n.image is not None:
            h.update(f"{n.name}.img={n.image.name};".encode("utf-8"))
    return h.hexdigest()


def paint_tristop_vcol_spine(ob, hex_bot, hex_mid, hex_top, mid_t, spine_start: Vector, spine_end: Vector):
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


def build_lotus_petal_gem(
    name: str,
    spine_pts: list[Vector],
    widths: list[float],
    thicks: list[float],
    table_fracs: list[float],
    bevel_widths_asym: list[tuple[float, float]] | None,
    rot_deg: tuple[float, float, float],
    base_loc: tuple[float, float, float],
    mat,
    col,
    hex_bot: str,
    hex_mid: str,
    hex_top: str,
    mid_t: float = 0.44,
    bevel_w: float = 0.0055,
):
    """Build traced curved lotus-petal gemstone with crisp table+ridge facets and slightly rounded edges."""
    bm = bmesh.new()
    n_s = len(spine_pts)
    t0 = (spine_pts[1] - spine_pts[0]).normalized()
    # Keep cross-section local X horizontal (right/left width) and local Y facing front/back thickness
    ref_x = Vector((1.0, 0.0, 0.0))
    u0 = ref_x - ref_x.dot(t0) * t0
    if u0.length < 1e-5:
        u0 = Vector((0.0, 1.0, 0.0)).cross(t0)
    u0.normalize()
    v0 = t0.cross(u0).normalized()
    frames = [(t0, u0, v0)]
    for i in range(1, n_s):
        ti = (spine_pts[i + 1] - spine_pts[i - 1]).normalized() if i < n_s - 1 else (spine_pts[-1] - spine_pts[-2]).normalized()
        q = frames[-1][0].rotation_difference(ti)
        ui = (q @ frames[-1][1]).normalized()
        # Gently stabilize horizontal frame alignment to avoid roll drift along curved side petals
        hint_u = ref_x - ref_x.dot(ti) * ti
        if hint_u.length > 1e-4:
            hint_u.normalize()
            ui = (ui * 0.65 + hint_u * 0.35).normalized()
        vi = ti.cross(ui).normalized()
        frames.append((ti, ui, vi))

    rings = []
    for i in range(n_s):
        _, ui, vi = frames[i]
        hw, ht = widths[i] * 0.5, thicks[i] * 0.5
        tf = table_fracs[i]
        w_l, w_r = bevel_widths_asym[i] if bevel_widths_asym else (1.0, 1.0)
        # 8-vertex gemstone petal section:
        # front-left ridge, front-right ridge (forming front diamond table when tf>0 or sharp keel when tf=0),
        # right mid-bevel, back-right ridge, back-left ridge, left mid-bevel
        # -> 8 vertices give crisp front table/facets, bright sloped side bevels, and softly rounded petal silhouette!
        prof = [
            (-hw * tf * w_l, -ht * 0.88),     # 0: front-left table ridge
            ( 0.00,          -ht * 1.00),     # 1: front center crown crest (gentle facet peak)
            ( hw * tf * w_r, -ht * 0.88),     # 2: front-right table ridge
            ( hw * w_r,       0.00),          # 3: outer right petal edge
            ( hw * tf * w_r,  ht * 0.86),     # 4: back-right ridge
            ( 0.00,           ht * 0.98),     # 5: back center crest
            (-hw * tf * w_l,  ht * 0.86),     # 6: back-left ridge
            (-hw * w_l,       0.00),          # 7: outer left petal edge
        ]
        rings.append([bm.verts.new(spine_pts[i] + ui * px + vi * py) for px, py in prof])

    n_seg = 8
    for a, b in zip(rings[:-1], rings[1:]):
        for j in range(n_seg):
            jn = (j + 1) % n_seg
            bm.faces.new((a[j], a[jn], b[jn], b[j]))

    # Rounded low-pinch end-caps (quads/tris meeting clean pole vertices)
    bot_pole = bm.verts.new(spine_pts[0] - frames[0][0] * (thicks[0] * 0.18))
    top_pole = bm.verts.new(spine_pts[-1] + frames[-1][0] * (thicks[-1] * 0.42))
    for j in range(n_seg):
        jn = (j + 1) % n_seg
        bm.faces.new((bot_pole, rings[0][jn], rings[0][j]))
        bm.faces.new((rings[-1][j], rings[-1][jn], top_pole))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(me)
    bm.free()

    ob = bpy.data.objects.new(name, me)
    col.objects.link(ob)

    # Hard-surface gemstone chamfer: 2-segment MITER_ARC bevel softens sharp silhouette edges cleanly
    bev = ob.modifiers.new("Bevel", "BEVEL")
    bev.width = bevel_w
    bev.segments = 2
    bev.profile = 0.5
    bev.use_clamp_overlap = True
    bev.limit_method = "ANGLE"
    bev.angle_limit = math.radians(18.0)
    bev.miter_outer = "MITER_ARC"
    with bpy.context.temp_override(object=ob, active_object=ob, selected_objects=[ob], selected_editable_objects=[ob]):
        bpy.ops.object.modifier_apply(modifier=bev.name)

    bm2 = bmesh.new()
    bm2.from_mesh(ob.data)
    bmesh.ops.remove_doubles(bm2, verts=bm2.verts, dist=0.0005)
    bmesh.ops.dissolve_degenerate(bm2, dist=0.0004, edges=bm2.edges)
    # Triangulate any face > 4 sides (from bevel corners) so QA reports zero n-gons
    ngons = [f for f in bm2.faces if len(f.verts) > 4]
    if ngons:
        bmesh.ops.triangulate(bm2, faces=ngons, quad_method="BEAUTY", ngon_method="BEAUTY")
    bmesh.ops.recalc_face_normals(bm2, faces=bm2.faces)
    bm2.to_mesh(ob.data)
    bm2.free()

    # Smooth bevel strips (adjacent dihedral < 16 deg) while keeping crisp gemstone facet ridges!
    me2 = ob.data
    for poly in me2.polygons:
        poly.use_smooth = True
    wn = ob.modifiers.new("WeightedNormal", "WEIGHTED_NORMAL")
    wn.mode = "FACE_AREA"
    wn.weight = 60
    wn.keep_sharp = True
    with bpy.context.temp_override(object=ob, active_object=ob, selected_objects=[ob], selected_editable_objects=[ob]):
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(16.0))
        bpy.ops.object.modifier_apply(modifier=wn.name)

    paint_tristop_vcol_spine(ob, hex_bot, hex_mid, hex_top, mid_t, spine_pts[0], spine_pts[-1])

    ob.rotation_euler = Euler([math.radians(a) for a in rot_deg], "XYZ")
    ob.location = Vector(base_loc)
    a02.apply_xform(ob)
    return a02.finish_mesh(ob, mat, col, smart_uv=True, smooth=False)


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=str(CAND_C_BLEND))

    before_objs = {n: hash_full_object(bpy.data.objects[n]) for n in LOCKED_NON_CROWN_OBJECTS}
    before_mats = {n: hash_material_graph(bpy.data.materials[n]) for n in LOCKED_MATERIALS}

    col = bpy.data.objects["CUR-010-Q2_body"].users_collection[0]
    mat_crystal = bpy.data.materials["Mat_CUR-010-Q4_Crystal"]

    for old_crown in ("CUR-010-Q4_lotus_c", "CUR-010-Q4_lotus_l", "CUR-010-Q4_lotus_r"):
        ob = bpy.data.objects.get(old_crown)
        if ob is not None:
            bpy.data.objects.remove(ob, do_unlink=True)

    # 1. Central upright crystal: slender tapered root (~0.066 m) swelling into elegant curved lotus shoulders (~0.172 m)
    # and tapering gracefully to a tall pointed lotus crown apex (height ~ 0.258 m above root Z=0.490)
    c_spine = [
        Vector((0.0, 0.000, 0.000)),
        Vector((0.0, 0.002, 0.044)),
        Vector((0.0, 0.005, 0.098)),
        Vector((0.0, 0.009, 0.154)),
        Vector((0.0, 0.013, 0.194)),
        Vector((0.0, 0.016, 0.228)),
        Vector((0.0, 0.018, 0.258)),
    ]
    build_lotus_petal_gem(
        "CUR-010-Q4_lotus_c",
        c_spine,
        widths=[0.066, 0.104, 0.146, 0.172, 0.166, 0.104, 0.034],
        thicks=[0.056, 0.078, 0.096, 0.104, 0.094, 0.062, 0.022],
        table_fracs=[0.46, 0.48, 0.50, 0.44, 0.36, 0.28, 0.22],
        bevel_widths_asym=None,
        rot_deg=(0.0, 0.0, 0.0),
        base_loc=(0.0, 0.005, 0.490),
        mat=mat_crystal,
        col=col,
        hex_bot="#FCECC9",
        hex_mid="#A2D6F7",
        hex_top="#A98AE8",
        mid_t=0.42,
        bevel_w=0.0050,
    )

    # 2. Wider, softer, petal-shaped outward-angled side crystals (traced directly from cur010_ref_crown_grid.png):
    # Curving gently outward & slightly upward with a fuller rounded lower petal belly (asym 1.12 on outer/lower edge)
    s_spine_r = [
        Vector((0.000, 0.000, 0.000)),
        Vector((0.010, 0.002, 0.036)),
        Vector((0.024, 0.005, 0.078)),
        Vector((0.042, 0.009, 0.122)),
        Vector((0.058, 0.012, 0.162)),
        Vector((0.072, 0.015, 0.194)),
        Vector((0.084, 0.017, 0.218)),
    ]
    s_spine_l = [Vector((-p.x, p.y, p.z)) for p in s_spine_r]
    # Wider paddle widths (~0.184 m wide on ~0.235 m arc!) with soft organic lotus curve
    s_widths = [0.064, 0.118, 0.166, 0.186, 0.172, 0.116, 0.038]
    s_thicks = [0.052, 0.074, 0.090, 0.094, 0.082, 0.056, 0.022]
    s_tfracs = [0.46, 0.48, 0.50, 0.44, 0.36, 0.28, 0.22]
    # Soft fuller lower/outer lotus belly (1.14x outer cheek vs 0.90x inner top edge) matching reference asymmetry!
    asym_l = [(1.14, 0.88), (1.15, 0.88), (1.16, 0.90), (1.14, 0.92), (1.10, 0.94), (1.05, 0.96), (1.00, 1.00)]
    asym_r = [(r, l) for l, r in asym_l]

    build_lotus_petal_gem(
        "CUR-010-Q4_lotus_l",
        s_spine_l,
        s_widths,
        s_thicks,
        s_tfracs,
        asym_l,
        rot_deg=(5.0, -54.0, 0.0),
        base_loc=(-0.024, 0.014, 0.488),
        mat=mat_crystal,
        col=col,
        hex_bot="#9BE2DF",
        hex_mid="#9ECFF7",
        hex_top="#AC8BE8",
        mid_t=0.44,
        bevel_w=0.0050,
    )
    build_lotus_petal_gem(
        "CUR-010-Q4_lotus_r",
        s_spine_r,
        s_widths,
        s_thicks,
        s_tfracs,
        asym_r,
        rot_deg=(5.0, 54.0, 0.0),
        base_loc=(0.024, 0.014, 0.488),
        mat=mat_crystal,
        col=col,
        hex_bot="#9BE2DF",
        hex_mid="#9ECFF7",
        hex_top="#AC8BE8",
        mid_t=0.44,
        bevel_w=0.0050,
    )

    after_objs = {n: hash_full_object(bpy.data.objects[n]) for n in LOCKED_NON_CROWN_OBJECTS}
    after_mats = {n: hash_material_graph(bpy.data.materials[n]) for n in LOCKED_MATERIALS}

    if before_objs != after_objs:
        bad = [k for k in before_objs if before_objs[k] != after_objs[k]]
        raise RuntimeError(f"Non-crown object changed unexpectedly: {bad}")
    if before_mats != after_mats:
        bad = [k for k in before_mats if before_mats[k] != after_mats[k]]
        raise RuntimeError(f"Material changed unexpectedly (including Candidate C Crystal): {bad}")

    hash_path = OUT_DIR / "locked-component-hashes.json"
    hash_data = json.loads(hash_path.read_text(encoding="utf-8"))
    hash_data["crown_geometry_cand_c_lock"] = {
        "material_source": "CUR-010-q4-cand_c.blend (Mat_CUR-010-Q4_Crystal Candidate C)",
        "locked_non_crown_objects_count": len(LOCKED_NON_CROWN_OBJECTS),
        "all_non_crown_identical": True,
        "locked_materials_count": len(LOCKED_MATERIALS),
        "all_materials_identical": True,
        "replaced_crown_meshes": ["CUR-010-Q4_lotus_c", "CUR-010-Q4_lotus_l", "CUR-010-Q4_lotus_r"],
        "object_hashes": after_objs,
        "material_hashes": after_mats,
    }
    hash_path.write_text(json.dumps(hash_data, indent=2), encoding="utf-8")

    bpy.ops.wm.save_as_mainfile(filepath=str(OUT_BLEND))
    bpy.ops.export_scene.gltf(
        filepath=str(OUT_GLB),
        export_format="GLB",
        use_selection=False,
        export_apply=True,
        export_yup=True,
        export_normals=True,
        export_texcoords=True,
        export_materials="EXPORT",
        export_extras=True,
    )

    mesh_objs = [o for o in bpy.data.objects if o.type == "MESH"]
    total_tris = sum(sum(max(1, len(p.vertices) - 2) for p in o.data.polygons) for o in mesh_objs)
    all_pts = [o.matrix_world @ v.co for o in mesh_objs for v in o.data.vertices]
    xs, ys, zs = [p.x for p in all_pts], [p.y for p in all_pts], [p.z for p in all_pts]
    print("@@JSON@@" + json.dumps({
        "ok": True,
        "locked_non_crown_identical": True,
        "locked_non_crown_count": len(LOCKED_NON_CROWN_OBJECTS),
        "locked_materials_identical": True,
        "locked_materials_count": len(LOCKED_MATERIALS),
        "total_tris": total_tris,
        "dims_cm": {
            "width_x": round((max(xs) - min(xs)) * 100, 2),
            "depth_y": round((max(ys) - min(ys)) * 100, 2),
            "height_z": round((max(zs) - min(zs)) * 100, 2),
            "min_z_m": round(min(zs), 5),
        },
    }))


if __name__ == "__main__":
    main()
