"""Dioramates -- Batch C1 Cumulative Refinement: CUR-002 Beanlet R2 & CUR-003 Berrybud R2.

Opens CUR-002-source.blend & CUR-003-source.blend (c706ba4) DIRECTLY:
  - SHA-256 LOCKS 11/11 working objects & sockets (body, mouth, cheeks, feet, 5 sockets)
  - Applies Binding Signature Eye Standard (planar UV dome + T_Curlet_Signature_Eye.png,
    Roughness 0.08, Coat Weight 0.92, removes 4 detached catchlight spheres)
  - Swaps Body BaseColor to supersampled catalog-matched R2 textures
  - Refines ONLY crown anatomy & tail puff to match authoritative catalog references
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

R2_TEX_DIR = ROOT / "assets" / "creature" / "materials" / "textures" / "curlet" / "r2"
SIG_EYE_TEX = R2_TEX_DIR / "T_Curlet_Signature_Eye.png"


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


def make_sig_eye_mat(name: str):
    mat = bpy.data.materials.new(name)
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    tex = nt.nodes.new("ShaderNodeTexImage")
    img = bpy.data.images.load(str(SIG_EYE_TEX), check_existing=False)
    img.colorspace_settings.name = "sRGB"
    img.pack()
    tex.image = img
    tex.extension = "EXTEND"
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Roughness"].default_value = 0.08
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.72
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.92
    if "Coat Roughness" in bsdf.inputs:
        bsdf.inputs["Coat Roughness"].default_value = 0.04
    return mat


def upgrade_to_signature_eyes(prefix: str):
    # Remove ONLY detached catchlight highlight spheres
    for hl in (f"{prefix}_eye_hl1_l", f"{prefix}_eye_hl1_r", f"{prefix}_eye_hl2_l", f"{prefix}_eye_hl2_r"):
        ob = bpy.data.objects.get(hl)
        if ob is not None:
            bpy.data.objects.remove(ob, do_unlink=True)

    eye_mat = make_sig_eye_mat(f"Mat_{prefix}_Signature_Eye")
    for side in ("l", "r"):
        ob = bpy.data.objects[f"{prefix}_eye_{side}"]
        me = ob.data
        uv_layer = me.uv_layers.active or me.uv_layers.new(name="UVMap")
        ws = [ob.matrix_world @ v.co for v in me.vertices]
        xs = [p.x for p in ws]
        zs = [p.z for p in ws]
        min_x, max_x = min(xs), max(xs)
        min_z, max_z = min(zs), max(zs)
        dx = max(1e-5, max_x - min_x)
        dz = max(1e-5, max_z - min_z)
        # Keep u unflipped on both eyes so upper-left catchlight stays upper-left on BOTH eyes
        for poly in me.polygons:
            for li in poly.loop_indices:
                vi = me.loops[li].vertex_index
                p = ws[vi]
                u = 0.08 + 0.84 * ((p.x - min_x) / dx)
                v = 0.08 + 0.84 * ((p.z - min_z) / dz)
                uv_layer.data[li].uv = (u, v)
        me.materials.clear()
        me.materials.append(eye_mat)
        for poly in me.polygons:
            poly.use_smooth = True
        me.update()


def swap_body_basecolor(mat_name: str, tex_path: Path):
    mat = bpy.data.materials[mat_name]
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Roughness"].default_value = 0.56
    for n in nt.nodes:
        if n.type == "TEX_IMAGE" and n.image is not None:
            img = bpy.data.images.load(str(tex_path), check_existing=False)
            img.colorspace_settings.name = "sRGB"
            img.pack()
            n.image = img
            return


def make_vcol_mat(name: str, roughness=0.44, coat=0.14):
    mat = bpy.data.materials.new(name)
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    vc = nt.nodes.new("ShaderNodeVertexColor")
    vc.layer_name = "Color"
    nt.links.new(vc.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Roughness"].default_value = roughness
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if "Coat Roughness" in bsdf.inputs:
        bsdf.inputs["Coat Roughness"].default_value = 0.10
    return mat


def paint_gradient(ob, hex_bot: str, hex_top: str, axis="Z"):
    me = ob.data
    if "Color" not in me.color_attributes:
        me.color_attributes.new(name="Color", type="BYTE_COLOR", domain="CORNER")
    ca = me.color_attributes["Color"]
    cb = a02.hex_to_linear_rgba(hex_bot)
    ct = a02.hex_to_linear_rgba(hex_top)
    idx = {"X": 0, "Y": 1, "Z": 2}[axis]
    vals = [v.co[idx] for v in me.vertices]
    lo, hi = min(vals), max(vals)
    span = max(1e-5, hi - lo)
    for poly in me.polygons:
        for li in poly.loop_indices:
            t = max(0.0, min(1.0, (me.vertices[me.loops[li].vertex_index].co[idx] - lo) / span))
            ca.data[li].color = tuple(cb[i] + (ct[i] - cb[i]) * t for i in range(4))
    me.update()


def build_curved_stem(name: str, pts: list[Vector], radii: list[float], segs: int, mat, col, bot_hex: str, top_hex: str):
    bm = bmesh.new()
    t0 = (pts[1] - pts[0]).normalized()
    ref = Vector((0.0, 1.0, 0.0)) if abs(t0.y) < 0.85 else Vector((1.0, 0.0, 0.0))
    u0 = ref.cross(t0).normalized()
    v0 = t0.cross(u0).normalized()
    frames = [(t0, u0, v0)]
    for i in range(1, len(pts)):
        ti = (pts[i + 1] - pts[i - 1]).normalized() if i < len(pts) - 1 else (pts[-1] - pts[-2]).normalized()
        q = frames[-1][0].rotation_difference(ti)
        ui = (q @ frames[-1][1]).normalized()
        vi = ti.cross(ui).normalized()
        frames.append((ti, ui, vi))
    rings = []
    for p, r, (_, ui, vi) in zip(pts, radii, frames):
        ring = []
        for j in range(segs):
            a = (j / segs) * 2.0 * math.pi
            ring.append(bm.verts.new(p + ui * (math.cos(a) * r) + vi * (math.sin(a) * r)))
        rings.append(ring)
    for a, b in zip(rings[:-1], rings[1:]):
        for j in range(segs):
            jn = (j + 1) % segs
            bm.faces.new((a[j], a[jn], b[jn], b[j]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    mod = ob.modifiers.new("Sub", "SUBSURF")
    mod.levels = 2
    mod.render_levels = 2
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier=mod.name)
    paint_gradient(ob, bot_hex, top_hex, "Z")
    return a02.finish_mesh(ob, mat, col, smart_uv=True, smooth=True)


def build_plump_leaf(
    name: str,
    length: float,
    width: float,
    thick: float,
    arch: float,
    pointed: float,
    rot_deg: tuple[float, float, float],
    loc: tuple[float, float, float],
    mat,
    col,
    bot_hex: str,
    top_hex: str,
):
    """Organic subdivided cushion leaf with subtle midrib crease, rounded edges & arched curve."""
    bm = bmesh.new()
    n_len = 8
    n_ring = 12
    rings = []
    for i in range(1, n_len):
        t = i / n_len
        # Profile: plump rounded bean-leaf (pointed=0) or softly pointed berry leaf (pointed=1)
        w_env = math.sin(t * math.pi) ** (0.62 if pointed < 0.5 else 0.78)
        if pointed > 0.5:
            w_env *= (1.0 - 0.35 * (t ** 2))
        else:
            w_env *= (0.86 + 0.24 * math.sin((t - 0.15) * math.pi))
        th_env = math.sin(t * math.pi) ** 0.55
        hw = max(0.004, width * 0.5 * w_env)
        ht = max(0.004, thick * 0.5 * th_env)
        y_arch = arch * math.sin(t * math.pi)
        z_pos = t * length
        ring = []
        for j in range(n_ring):
            a = (j / n_ring) * 2.0 * math.pi
            px = math.cos(a) * hw
            py = math.sin(a) * ht
            # Gentle concave upper midrib cup for sculpted toy-leaf charm
            cup = 0.010 * (1.0 - (math.cos(a) ** 2)) * (1.0 if math.sin(a) < 0 else 0.35) * math.sin(t * math.pi)
            ring.append(bm.verts.new(Vector((px, py + y_arch + cup, z_pos))))
        rings.append(ring)

    bot = bm.verts.new(Vector((0.0, 0.0, 0.0)))
    top = bm.verts.new(Vector((0.0, arch * 0.12, length)))
    for j in range(n_ring):
        jn = (j + 1) % n_ring
        bm.faces.new((bot, rings[0][jn], rings[0][j]))
        bm.faces.new((rings[-1][j], rings[-1][jn], top))
    for a, b in zip(rings[:-1], rings[1:]):
        for j in range(n_ring):
            jn = (j + 1) % n_ring
            bm.faces.new((a[j], a[jn], b[jn], b[j]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    mod = ob.modifiers.new("Sub", "SUBSURF")
    mod.levels = 2
    mod.render_levels = 2
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier=mod.name)
    paint_gradient(ob, bot_hex, top_hex, "Z")
    ob.rotation_euler = Euler([math.radians(a) for a in rot_deg], "XYZ")
    ob.location = Vector(loc)
    a02.apply_xform(ob)
    return a02.finish_mesh(ob, mat, col, smart_uv=True, smooth=True)


def build_tail_puff(name: str, loc: tuple[float, float, float], scale: tuple[float, float, float], mat, col, bot_hex: str, top_hex: str):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=28, ring_count=18, radius=1.0, location=(0.0, 0.0, 0.0))
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = Vector(scale)
    ob.location = Vector(loc)
    a02.apply_xform(ob)
    paint_gradient(ob, bot_hex, top_hex, "Z")
    return a02.finish_mesh(ob, mat, col, smart_uv=True, smooth=True)


def export_and_report(out_dir: Path, stem: str, locked_names: list[str], before_hashes: dict, base_rev: str):
    after_hashes = {n: hash_object(bpy.data.objects[n]) for n in locked_names}
    all_match = all(after_hashes[k] == before_hashes[k] for k in before_hashes)
    if not all_match:
        bad = [k for k in before_hashes if after_hashes[k] != before_hashes[k]]
        raise RuntimeError(f"LOCKED COMPONENTS MODIFIED ({stem}): {bad}")

    hash_report = {
        "base_revision": base_rev,
        "all_locked_components_identical": all_match,
        "locked_count": len(before_hashes),
        "hashes": {k: {"before": before_hashes[k], "after": after_hashes[k], "match": True} for k in before_hashes},
    }
    (out_dir / "locked-component-hashes.json").write_text(json.dumps(hash_report, indent=2), encoding="utf-8")

    blend_path = out_dir / f"{stem}.blend"
    glb_path = out_dir / f"{stem}.glb"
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
    return {
        "ok": True,
        "stem": stem,
        "all_locked_identical": all_match,
        "total_tris": sum(tris.values()),
        "dims_cm": {
            "width_x": round((max(xs) - min(xs)) * 100, 2),
            "depth_y": round((max(ys) - min(ys)) * 100, 2),
            "height_z": round((max(zs) - min(zs)) * 100, 2),
            "min_z_m": round(min(zs), 5),
        },
    }


def build_cur002():
    src = ROOT / "assets/creature/variants/curlet/CUR-002-beanlet/CUR-002-source.blend"
    out_dir = ROOT / "assets/creature/variants/curlet/CUR-002-beanlet-r2"
    out_dir.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=str(src))

    locked = [
        "CUR-002_body", "CUR-002_mouth", "CUR-002_cheek_l", "CUR-002_cheek_r",
        "CUR-002_foot_l", "CUR-002_foot_r",
        "socket_head_top", "socket_crown_l", "socket_crown_r", "socket_face_center", "socket_tail_root",
    ]
    before = {n: hash_object(bpy.data.objects[n]) for n in locked}
    col = bpy.data.objects["CUR-002_body"].users_collection[0]

    swap_body_basecolor("Mat_CUR-002_Body", R2_TEX_DIR / "T_Curlet_CUR-002-R2_BaseColor.png")
    upgrade_to_signature_eyes("CUR-002")

    for old in ("CUR-002_crown_stem", "CUR-002_crown_leaf_l", "CUR-002_crown_leaf_r", "CUR-002_tail"):
        ob = bpy.data.objects.get(old)
        if ob is not None:
            bpy.data.objects.remove(ob, do_unlink=True)

    mat_leaf = make_vcol_mat("Mat_CUR-002-R2_Sprout", roughness=0.46, coat=0.14)
    mat_tail = make_vcol_mat("Mat_CUR-002-R2_Tail", roughness=0.54, coat=0.06)

    stem_pts = [Vector((0.0, 0.010, 0.500)), Vector((0.0, 0.008, 0.542)), Vector((0.0, 0.004, 0.585)), Vector((0.0, 0.002, 0.618))]
    build_curved_stem("CUR-002-R2_stem", stem_pts, [0.032, 0.025, 0.022, 0.024], 12, mat_leaf, col, "#7BA66F", "#94C286")
    # Lush thick rounded-oval bean sprout leaves arching outward (~68 deg)
    build_plump_leaf("CUR-002-R2_leaf_l", 0.235, 0.160, 0.056, -0.028, 0.0, (8.0, -68.0, -8.0), (-0.010, 0.004, 0.606), mat_leaf, col, "#80AC74", "#A4CF90")
    build_plump_leaf("CUR-002-R2_leaf_r", 0.228, 0.156, 0.054, -0.026, 0.0, (8.0,  66.0,  8.0), ( 0.010, 0.004, 0.606), mat_leaf, col, "#80AC74", "#A4CF90")
    # Plump visible pastel-green tail puff peeking out at rear-left silhouette
    build_tail_puff("CUR-002-R2_tail", (0.0, 0.286, 0.172), (0.088, 0.094, 0.084), mat_tail, col, "#AFC78F", "#CBE0AC")

    return export_and_report(out_dir, "CUR-002-r2-source", locked, before, "c706ba4 (CUR-002-source.blend)")


def build_cur003():
    src = ROOT / "assets/creature/variants/curlet/CUR-003-berrybud/CUR-003-source.blend"
    out_dir = ROOT / "assets/creature/variants/curlet/CUR-003-berrybud-r2"
    out_dir.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=str(src))

    locked = [
        "CUR-003_body", "CUR-003_mouth", "CUR-003_cheek_l", "CUR-003_cheek_r",
        "CUR-003_foot_l", "CUR-003_foot_r",
        "socket_head_top", "socket_crown_l", "socket_crown_r", "socket_face_center", "socket_tail_root",
    ]
    before = {n: hash_object(bpy.data.objects[n]) for n in locked}
    col = bpy.data.objects["CUR-003_body"].users_collection[0]

    swap_body_basecolor("Mat_CUR-003_Body", R2_TEX_DIR / "T_Curlet_CUR-003-R2_BaseColor.png")
    upgrade_to_signature_eyes("CUR-003")

    for old in ("CUR-003_crown_b1", "CUR-003_crown_b2", "CUR-003_crown_b3", "CUR-003_crown_calyx_l", "CUR-003_crown_calyx_r", "CUR-003_tail"):
        ob = bpy.data.objects.get(old)
        if ob is not None:
            bpy.data.objects.remove(ob, do_unlink=True)

    mat_berry = make_vcol_mat("Mat_CUR-003-R2_Berry", roughness=0.22, coat=0.55)
    mat_leaf = make_vcol_mat("Mat_CUR-003-R2_Leaf", roughness=0.46, coat=0.14)
    mat_tail = make_vcol_mat("Mat_CUR-003-R2_Tail", roughness=0.50, coat=0.10)

    # 3 plump glossy raspberry-rose berries nestled gracefully on crown
    berries = [
        ("CUR-003-R2_berry_l", (-0.056, -0.008, 0.566), (0.068, 0.066, 0.062)),
        ("CUR-003-R2_berry_r", ( 0.056, -0.006, 0.564), (0.066, 0.064, 0.060)),
        ("CUR-003-R2_berry_c", ( 0.002,  0.036, 0.628), (0.072, 0.070, 0.066)),
    ]
    for bname, bloc, bsc in berries:
        build_tail_puff(bname, bloc, bsc, mat_berry, col, "#B56A8A", "#DE95B4")

    # 2 lush sculpted sage-green pointed-oval leaves framing the berries
    build_plump_leaf("CUR-003-R2_leaf_l", 0.215, 0.125, 0.044, -0.022, 1.0, (12.0, -64.0, -14.0), (-0.030, 0.030, 0.552), mat_leaf, col, "#75A88B", "#A2CFB3")
    build_plump_leaf("CUR-003-R2_leaf_r", 0.185, 0.110, 0.040, -0.018, 1.0, (16.0,  28.0,  10.0), ( 0.020, 0.056, 0.558), mat_leaf, col, "#75A88B", "#A2CFB3")

    # Plump rosy-berry tail nub at lower-rear silhouette
    build_tail_puff("CUR-003-R2_tail", (0.0, 0.292, 0.145), (0.088, 0.092, 0.082), mat_tail, col, "#C97A97", "#E4A0B8")

    return export_and_report(out_dir, "CUR-003-r2-source", locked, before, "c706ba4 (CUR-003-source.blend)")


def main():
    r2 = build_cur002()
    r3 = build_cur003()
    print("@@JSON@@" + json.dumps({"cur002": r2, "cur003": r3}))


if __name__ == "__main__":
    main()
