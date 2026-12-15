"""Shared Reference-Locked Cumulative Refinement helpers for all 7 Dioramates families (Blender 5.3.0)."""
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
if str(ROOT / "tools" / "assets") not in sys.path:
    sys.path.insert(0, str(ROOT / "tools" / "assets"))
import _a02_common as a02  # noqa: E402

SIG_EYE_TEX = ROOT / "assets" / "creature" / "materials" / "textures" / "curlet" / "r2" / "T_Curlet_Signature_Eye.png"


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


def verify_and_save(out_dir: Path, stem: str, locked_names: list[str], before_hashes: dict, base_rev: str) -> dict:
    out_dir.mkdir(parents=True, exist_ok=True)
    after_hashes = {n: hash_object(bpy.data.objects[n]) for n in locked_names}
    bad = [k for k in before_hashes if after_hashes[k] != before_hashes[k]]
    if bad:
        raise RuntimeError(f"LOCKED COMPONENTS MODIFIED ({stem}): {bad}")

    hash_report = {
        "base_revision": base_rev,
        "all_locked_components_identical": True,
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
        "blend": str(blend_path.relative_to(ROOT)).replace("\\", "/"),
        "glb": str(glb_path.relative_to(ROOT)).replace("\\", "/"),
        "all_locked_identical": True,
        "locked_count": len(before_hashes),
        "total_tris": sum(tris.values()),
        "dims_cm": {
            "width_x": round((max(xs) - min(xs)) * 100, 2),
            "depth_y": round((max(ys) - min(ys)) * 100, 2),
            "height_z": round((max(zs) - min(zs)) * 100, 2),
            "min_z_m": round(min(zs), 5),
        },
    }


def remove_objs(names: list[str] | tuple[str, ...]):
    for n in names:
        ob = bpy.data.objects.get(n)
        if ob is not None:
            bpy.data.objects.remove(ob, do_unlink=True)


def make_image_mat(name: str, tex_path: Path, roughness=0.08, coat=0.92, metallic=0.0, spec=0.72):
    mat = bpy.data.materials.new(name)
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    tex = nt.nodes.new("ShaderNodeTexImage")
    img = bpy.data.images.load(str(tex_path), check_existing=False)
    img.colorspace_settings.name = "sRGB"
    img.pack()
    tex.image = img
    tex.extension = "EXTEND"
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = spec
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if "Coat Roughness" in bsdf.inputs:
        bsdf.inputs["Coat Roughness"].default_value = 0.04
    return mat


def upgrade_to_signature_eyes(
    prefix: str,
    custom_tex_l: Path | None = None,
    custom_tex_r: Path | None = None,
    eye_l_name: str | None = None,
    eye_r_name: str | None = None,
):
    """Apply Binding Signature Eye Standard without touching body geometry or eye positions."""
    hl_candidates = [
        f"{prefix}_eye_hl1_l", f"{prefix}_eye_hl1_r", f"{prefix}_eye_hl2_l", f"{prefix}_eye_hl2_r",
        f"{prefix}_hl1_l", f"{prefix}_hl1_r", f"{prefix}_hl2_l", f"{prefix}_hl2_r",
    ]
    remove_objs(hl_candidates)

    el_name = eye_l_name or f"{prefix}_eye_l"
    er_name = eye_r_name or f"{prefix}_eye_r"
    tex_l = custom_tex_l or SIG_EYE_TEX
    tex_r = custom_tex_r or SIG_EYE_TEX
    mat_l = make_image_mat(f"Mat_{prefix}_SigEye_L", tex_l, roughness=0.08, coat=0.92)
    mat_r = mat_l if tex_l == tex_r else make_image_mat(f"Mat_{prefix}_SigEye_R", tex_r, roughness=0.08, coat=0.92)

    for ob_name, mat in ((el_name, mat_l), (er_name, mat_r)):
        ob = bpy.data.objects[ob_name]
        me = ob.data
        uv_layer = me.uv_layers.active or me.uv_layers.new(name="UVMap")
        ws = [ob.matrix_world @ v.co for v in me.vertices]
        xs = [p.x for p in ws]
        zs = [p.z for p in ws]
        min_x, max_x = min(xs), max(xs)
        min_z, max_z = min(zs), max(zs)
        dx = max(1e-5, max_x - min_x)
        dz = max(1e-5, max_z - min_z)
        # Unflipped planar X/Z projection so upper-left catchlight stays upper-left on BOTH eyes
        for poly in me.polygons:
            for li in poly.loop_indices:
                p = ws[me.loops[li].vertex_index]
                u = 0.08 + 0.84 * ((p.x - min_x) / dx)
                v = 0.08 + 0.84 * ((p.z - min_z) / dz)
                uv_layer.data[li].uv = (u, v)
        me.materials.clear()
        me.materials.append(mat)
        for poly in me.polygons:
            poly.use_smooth = True
        me.update()


def swap_body_basecolor(body_obj_name: str, tex_path: Path, roughness=0.56, coat=0.06, sheen=0.0):
    ob = bpy.data.objects[body_obj_name]
    mat = ob.data.materials[0]
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Roughness"].default_value = roughness
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if "Sheen Weight" in bsdf.inputs and sheen > 0.0:
        bsdf.inputs["Sheen Weight"].default_value = sheen
    img = bpy.data.images.load(str(tex_path), check_existing=False)
    img.colorspace_settings.name = "sRGB"
    img.pack()
    for n in nt.nodes:
        if n.type == "TEX_IMAGE":
            n.image = img
            return
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])


def make_vcol_mat(name: str, roughness=0.46, coat=0.14, metallic=0.0, transmission=0.0, emission=0.0, thin_film=0.0, sheen=0.0):
    mat = bpy.data.materials.new(name)
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    vc = nt.nodes.new("ShaderNodeVertexColor")
    vc.layer_name = "Color"
    nt.links.new(vc.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Sheen Weight" in bsdf.inputs and sheen > 0.0:
        bsdf.inputs["Sheen Weight"].default_value = sheen
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if "Coat Roughness" in bsdf.inputs:
        bsdf.inputs["Coat Roughness"].default_value = 0.06
    if transmission > 0.0 and "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = transmission
    if "IOR" in bsdf.inputs and transmission > 0.0:
        bsdf.inputs["IOR"].default_value = 1.46
    if emission > 0.0 and "Emission Color" in bsdf.inputs:
        nt.links.new(vc.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = emission
    if thin_film > 0.0 and "Thin Film Thickness" in bsdf.inputs:
        bsdf.inputs["Thin Film Thickness"].default_value = thin_film
        if "Thin Film IOR" in bsdf.inputs:
            bsdf.inputs["Thin Film IOR"].default_value = 1.46
    return mat


def make_gemstone_mat(name: str, transmission=0.20):
    return make_vcol_mat(name, roughness=0.08, coat=0.92, metallic=0.0, transmission=transmission, emission=0.035, thin_film=440.0)


def paint_gradient(ob, hex_bot: str, hex_top: str, axis="Z", hex_mid: str | None = None, mid_t: float = 0.48):
    me = ob.data
    if "Color" not in me.color_attributes:
        me.color_attributes.new(name="Color", type="BYTE_COLOR", domain="CORNER")
    ca = me.color_attributes["Color"]
    cb = a02.hex_to_linear_rgba(hex_bot)
    ct = a02.hex_to_linear_rgba(hex_top)
    cm = a02.hex_to_linear_rgba(hex_mid) if hex_mid else None
    idx = {"X": 0, "Y": 1, "Z": 2}[axis]
    vals = [v.co[idx] for v in me.vertices]
    lo, hi = min(vals), max(vals)
    span = max(1e-5, hi - lo)
    for poly in me.polygons:
        for li in poly.loop_indices:
            t = max(0.0, min(1.0, (me.vertices[me.loops[li].vertex_index].co[idx] - lo) / span))
            if cm is None:
                col = tuple(cb[i] + (ct[i] - cb[i]) * t for i in range(4))
            elif t <= mid_t:
                k = t / max(1e-5, mid_t)
                col = tuple(cb[i] + (cm[i] - cb[i]) * k for i in range(4))
            else:
                k = (t - mid_t) / max(1e-5, 1.0 - mid_t)
                col = tuple(cm[i] + (ct[i] - cm[i]) * k for i in range(4))
            ca.data[li].color = col
    me.update()


def build_soft_puff(name: str, loc, scale, mat, col, bot_hex: str, top_hex: str, rot_deg=(0, 0, 0), segs=22, rings=14, axis="Z", mid_hex: str | None = None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=1.0, location=(0.0, 0.0, 0.0))
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = Vector(scale)
    ob.rotation_euler = Euler([math.radians(a) for a in rot_deg], "XYZ")
    ob.location = Vector(loc)
    a02.apply_xform(ob)
    paint_gradient(ob, bot_hex, top_hex, axis=axis, hex_mid=mid_hex)
    return a02.finish_mesh(ob, mat, col, smart_uv=True, smooth=True)


def build_curved_tube(
    name: str,
    pts: list[Vector],
    radii: list[float],
    segs: int,
    mat,
    col,
    bot_hex: str,
    top_hex: str,
    rot_deg=(0, 0, 0),
    loc=(0, 0, 0),
    mid_hex: str | None = None,
    subsurf: int = 1,
    caps: bool = True,
):
    """Parallel-transport swept tube with hemispherical dome caps (ZERO coplanar cap pairs)."""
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
        r = max(0.003, r)
        rings.append([bm.verts.new(p + ui * (math.cos(j / segs * 2 * math.pi) * r) + vi * (math.sin(j / segs * 2 * math.pi) * r)) for j in range(segs)])
    for a, b in zip(rings[:-1], rings[1:]):
        for j in range(segs):
            jn = (j + 1) % segs
            bm.faces.new((a[j], a[jn], b[jn], b[j]))

    if caps:
        # Rounded dome end caps to prevent flat pinch / coplanar caps
        tip0 = bm.verts.new(pts[0] - frames[0][0] * (radii[0] * 0.65))
        tip1 = bm.verts.new(pts[-1] + frames[-1][0] * (radii[-1] * 0.72))
        for j in range(segs):
            jn = (j + 1) % segs
            bm.faces.new((tip0, rings[0][jn], rings[0][j]))
            bm.faces.new((rings[-1][j], rings[-1][jn], tip1))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    if subsurf > 0:
        mod = ob.modifiers.new("Sub", "SUBSURF")
        mod.levels = subsurf
        mod.render_levels = subsurf
        bpy.ops.object.select_all(action="DESELECT")
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.modifier_apply(modifier=mod.name)
    paint_gradient(ob, bot_hex, top_hex, "Z", hex_mid=mid_hex)
    ob.rotation_euler = Euler([math.radians(a) for a in rot_deg], "XYZ")
    ob.location = Vector(loc)
    a02.apply_xform(ob)
    return a02.finish_mesh(ob, mat, col, smart_uv=True, smooth=True)


def build_plump_leaf(
    name: str,
    length: float,
    width: float,
    thick: float,
    arch: float,
    pointed: float,
    rot_deg,
    loc,
    mat,
    col,
    bot_hex: str,
    top_hex: str,
    mid_hex: str | None = None,
    subsurf: int = 1,
):
    bm = bmesh.new()
    n_len, n_ring = 7, 10
    rings = []
    for i in range(1, n_len):
        t = i / n_len
        w_env = math.sin(t * math.pi) ** (0.62 if pointed < 0.5 else 0.78)
        w_env *= (1.0 - 0.34 * (t ** 2)) if pointed > 0.5 else (0.86 + 0.24 * math.sin((t - 0.15) * math.pi))
        th_env = math.sin(t * math.pi) ** 0.56
        hw = max(0.004, width * 0.5 * w_env)
        ht = max(0.004, thick * 0.5 * th_env)
        y_arch = arch * math.sin(t * math.pi)
        z_pos = t * length
        ring = []
        for j in range(n_ring):
            a = (j / n_ring) * 2.0 * math.pi
            px, py = math.cos(a) * hw, math.sin(a) * ht
            cup = 0.009 * (1.0 - math.cos(a) ** 2) * (1.0 if math.sin(a) < 0 else 0.35) * math.sin(t * math.pi)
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
    if subsurf > 0:
        mod = ob.modifiers.new("Sub", "SUBSURF")
        mod.levels = subsurf
        mod.render_levels = subsurf
        bpy.ops.object.select_all(action="DESELECT")
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.modifier_apply(modifier=mod.name)
    paint_gradient(ob, bot_hex, top_hex, "Z", hex_mid=mid_hex)
    ob.rotation_euler = Euler([math.radians(a) for a in rot_deg], "XYZ")
    ob.location = Vector(loc)
    a02.apply_xform(ob)
    return a02.finish_mesh(ob, mat, col, smart_uv=True, smooth=True)


def build_kite_faceted_gem(
    name: str,
    spine_pts: list[Vector],
    widths: list[float],
    thicks: list[float],
    rot_deg,
    base_loc,
    mat,
    col,
    hex_bot: str,
    hex_mid: str,
    hex_top: str,
    mid_t: float = 0.44,
):
    """4-station broad organic kite-diamond gemstone (Q4 proven method)."""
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

    bev = ob.modifiers.new("Bevel", "BEVEL")
    bev.width = min(max(widths), max(thicks)) * 0.030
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

    paint_gradient(ob, hex_bot, hex_top, "Z", hex_mid=hex_mid, mid_t=mid_t)
    ob.rotation_euler = Euler([math.radians(a) for a in rot_deg], "XYZ")
    ob.location = Vector(base_loc)
    a02.apply_xform(ob)
    return a02.finish_mesh(ob, mat, col, smart_uv=True, smooth=False)
