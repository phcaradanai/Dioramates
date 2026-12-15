"""Dioramates A02 Batch 01 — Modular Curlet Collection Builder (Blender 5.3.0).

Reuses the immutable A01 anchor assets/creature/curlet-hero.glb at scale 0.72 (1 u = 1 m).
Builds:
  1. Standalone modular anatomy parts under assets/creature/parts/curlet/{crowns,sides,tails,face}/
  2. All 10 native Curlet variants (CUR-001..CUR-010) under assets/creature/variants/curlet/<id>-<slug>/
  3. Appearance recipes under assets/creature/appearance-recipes/curlet/
  4. Cycles studio renders (three-quarter 768x768, front/side/rear 512x512) + modular parts showcase
  5. Re-imported GLB QA checks via blender-asset-qa/scripts/qa_check.py (profile='game', uv=True)

Run headless:
  python .claude/skills/blender-core/scripts/run_in_blender.py tools/assets/build_curlet_a02_batch.py
Optional filter (for fast targeted re-renders):
  python .claude/skills/blender-core/scripts/run_in_blender.py tools/assets/build_curlet_a02_batch.py -- --only CUR-006 CUR-010
"""
import json
import math
import os
import sys

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

SCRIPT = next(
    (a for a in sys.argv if a.endswith("build_curlet_a02_batch.py")),
    os.path.join(os.getcwd(), "tools", "assets", "build_curlet_a02_batch.py"),
)
ROOT = os.path.abspath(os.path.join(os.path.dirname(SCRIPT), "..", ".."))
sys.path.insert(0, os.path.dirname(SCRIPT))
import _creature_studio as cs  # noqa: E402
import _a02_common as a02  # noqa: E402

qa_dir = os.path.join(ROOT, ".claude", "skills", "blender-asset-qa", "scripts")
if qa_dir not in sys.path:
    sys.path.insert(0, qa_dir)
import qa_check  # noqa: E402

CURLET_GLB = os.path.join(ROOT, "assets", "creature", "curlet-hero.glb")
TEX_DIR = os.path.join(ROOT, "assets", "creature", "materials", "textures", "curlet")
PARTS_DIR = os.path.join(ROOT, "assets", "creature", "parts", "curlet")
VARIANTS_DIR = os.path.join(ROOT, "assets", "creature", "variants", "curlet")
RECIPES_DIR = os.path.join(ROOT, "assets", "creature", "appearance-recipes", "curlet")
BOARDS_DIR = os.path.join(ROOT, "assets", "creature", "collection-boards", "curlet")
MARK = "@@JSON@@"
BODY_SCALE = 0.72
BODY_Z_LIFT = 0.024  # nests body nicely onto feet peeking underneath (feet minZ = 0.000 m)


# ─────────────────────────────────────────────────────────────────────────────
# Materials (Blender 5.3 Principled BSDF — clean glTF export parity)
# ─────────────────────────────────────────────────────────────────────────────
def make_mat(name, hex_color, preset="matte_vinyl", tex_path=None):
    mat = bpy.data.materials.new(name)
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")

    if tex_path and os.path.exists(tex_path):
        img = bpy.data.images.load(tex_path, check_existing=True)
        img.colorspace_settings.name = "sRGB"
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = img
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    else:
        bsdf.inputs["Base Color"].default_value = cs.hex_to_linear_rgba(hex_color)

    bsdf.inputs["Metallic"].default_value = 0.0
    p = {
        "matte_vinyl": dict(r=0.64, spec=0.26, sheen=0.18, sss=0.12, coat=0.0, tr=0.0, ior=1.45, tf=0.0),
        "velvet_vinyl": dict(r=0.78, spec=0.16, sheen=0.40, sss=0.14, coat=0.0, tr=0.0, ior=1.45, tf=0.0),
        "satin_vinyl": dict(r=0.42, spec=0.42, sheen=0.08, sss=0.14, coat=0.18, tr=0.0, ior=1.46, tf=0.0),
        "pearl_satin": dict(r=0.34, spec=0.50, sheen=0.22, sss=0.16, coat=0.34, tr=0.0, ior=1.48, tf=0.0),
        "translucent_amber": dict(r=0.18, spec=0.58, sheen=0.0, sss=0.35, coat=0.55, tr=0.42, ior=1.54, tf=0.0),
        "translucent_frost_crystal": dict(r=0.16, spec=0.62, sheen=0.0, sss=0.22, coat=0.65, tr=0.52, ior=1.33, tf=0.0),
        "iridescent_pearl": dict(r=0.30, spec=0.54, sheen=0.20, sss=0.16, coat=0.45, tr=0.0, ior=1.46, tf=360.0),
        "iridescent_crystal": dict(r=0.14, spec=0.66, sheen=0.0, sss=0.20, coat=0.72, tr=0.50, ior=1.46, tf=440.0),
        "glossy_eye_ink": dict(r=0.14, spec=0.65, sheen=0.0, sss=0.0, coat=0.85, tr=0.0, ior=1.50, tf=0.0),
        "eye_catchlight": dict(r=0.08, spec=0.80, sheen=0.0, sss=0.0, coat=0.0, tr=0.0, ior=1.50, tf=0.0),
    }[preset]

    bsdf.inputs["Roughness"].default_value = p["r"]
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = p["spec"]
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = p["sheen"]
    if "Subsurface Weight" in bsdf.inputs and p["sss"] > 0:
        bsdf.inputs["Subsurface Weight"].default_value = p["sss"]
        if "Subsurface Scale" in bsdf.inputs:
            bsdf.inputs["Subsurface Scale"].default_value = 0.016
    if "Coat Weight" in bsdf.inputs and p["coat"] > 0:
        bsdf.inputs["Coat Weight"].default_value = p["coat"]
        if "Coat Roughness" in bsdf.inputs:
            bsdf.inputs["Coat Roughness"].default_value = 0.16
    if "IOR" in bsdf.inputs:
        bsdf.inputs["IOR"].default_value = p["ior"]
    if "Transmission Weight" in bsdf.inputs and p["tr"] > 0:
        # Preview-rich translucency; clean Khronos glTF 2.0 KHR_materials_transmission
        bsdf.inputs["Transmission Weight"].default_value = p["tr"]
    if "Thin Film Thickness" in bsdf.inputs and p["tf"] > 0:
        bsdf.inputs["Thin Film Thickness"].default_value = p["tf"]
        if "Thin Film IOR" in bsdf.inputs:
            bsdf.inputs["Thin Film IOR"].default_value = 1.44
    if preset == "eye_catchlight" and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (1.0, 1.0, 1.0, 1.0)
        bsdf.inputs["Emission Strength"].default_value = 0.45
    return mat


# ─────────────────────────────────────────────────────────────────────────────
# Clean Watertight Geometry Helpers (zero coplanar pairs, zero apex pinch)
# ─────────────────────────────────────────────────────────────────────────────
def finish_mesh(ob, mat, col, smart_uv=True, smooth=True):
    cs.link_to_collection(ob, col)
    ob.data.materials.clear()
    ob.data.materials.append(mat)
    if smooth:
        cs.smooth_shade(ob)
    if smart_uv:
        cs.add_smart_uv(ob)
    return ob


def apply_spherical_body_uv(body_ob):
    """Assign deterministic spherical UV matching gen_curlet_patterns.py with rear-seam wrap fix."""
    me = body_ob.data
    bm = bmesh.new()
    bm.from_mesh(me)
    uv_layer = bm.loops.layers.uv.verify()
    zs = [v.co.z for v in bm.verts]
    zmin, zmax = min(zs), max(zs)
    dz = max(1e-5, zmax - zmin)

    for f in bm.faces:
        us = []
        vs = []
        for loop in f.loops:
            co = loop.vert.co
            u = math.atan2(co.x, -co.y) / (2.0 * math.pi) + 0.5
            v = (co.z - zmin) / dz
            us.append(u)
            vs.append(v)
        # Prevent seam stretching across rear u=0 / u=1 boundary
        if max(us) - min(us) > 0.5:
            us = [u + 1.0 if u < 0.5 else u for u in us]
        for loop, u, v in zip(f.loops, us, vs):
            loop[uv_layer].uv = (u, v)

    bm.to_mesh(me)
    bm.free()
    me.update()


def build_watertight_tube(name, spine_pts, radii, mat, col, n_rad=14, cap_rings=3, scale_xy=(1.0, 1.0), smooth=True):
    """Sweep clean rings along spine_pts with smooth hemispherical dome caps (0 coplanar, 0 pinch)."""
    bm = bmesh.new()
    n = len(spine_pts)
    rings = []

    def frame_at(i):
        if i == 0:
            t = (spine_pts[1] - spine_pts[0]).normalized()
        elif i == n - 1:
            t = (spine_pts[-1] - spine_pts[-2]).normalized()
        else:
            t = (spine_pts[i + 1] - spine_pts[i - 1]).normalized()
        ref = Vector((0, 0, 1)) if abs(t.z) < 0.92 else Vector((0, 1, 0))
        u = t.cross(ref).normalized()
        v = t.cross(u).normalized()
        return t, u, v

    # Parallel-transport frames so tubes never twist
    t0, u, v = frame_at(0)
    frames = [(t0, u, v)]
    for i in range(1, n):
        ti = (
            (spine_pts[i + 1] - spine_pts[i - 1]).normalized()
            if i < n - 1
            else (spine_pts[-1] - spine_pts[-2]).normalized()
        )
        prev_t = frames[-1][0]
        rot = prev_t.rotation_difference(ti)
        ui = (rot @ frames[-1][1]).normalized()
        vi = ti.cross(ui).normalized()
        frames.append((ti, ui, vi))

    def add_ring(center, u, v, r):
        ring = []
        for j in range(n_rad):
            ang = 2.0 * math.pi * j / n_rad
            pt = center + u * (math.cos(ang) * r * scale_xy[0]) + v * (math.sin(ang) * r * scale_xy[1])
            ring.append(bm.verts.new(pt))
        rings.append(ring)

    # Start cap rings (hemisphere)
    t_s, u_s, v_s = frames[0]
    r_s = radii[0]
    for k in range(cap_rings, 0, -1):
        phi = (k / (cap_rings + 0.35)) * (math.pi * 0.5)
        add_ring(spine_pts[0] - t_s * (math.sin(phi) * r_s), u_s, v_s, math.cos(phi) * r_s)

    # Body rings
    for i in range(n):
        _, ui, vi = frames[i]
        add_ring(spine_pts[i], ui, vi, radii[i])

    # End cap rings (hemisphere)
    t_e, u_e, v_e = frames[-1]
    r_e = radii[-1]
    for k in range(1, cap_rings + 1):
        phi = (k / (cap_rings + 0.35)) * (math.pi * 0.5)
        add_ring(spine_pts[-1] + t_e * (math.sin(phi) * r_e), u_e, v_e, math.cos(phi) * r_e)

    # Connect rings
    for a, b in zip(rings[:-1], rings[1:]):
        for j in range(n_rad):
            jn = (j + 1) % n_rad
            bm.faces.new((a[j], a[jn], b[jn], b[j]))

    # Close rounded pole tips cleanly
    tip_s = bm.verts.new(spine_pts[0] - t_s * r_s)
    tip_e = bm.verts.new(spine_pts[-1] + t_e * r_e)
    for j in range(n_rad):
        jn = (j + 1) % n_rad
        bm.faces.new((tip_s, rings[0][jn], rings[0][j]))
        bm.faces.new((rings[-1][j], rings[-1][jn], tip_e))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    return finish_mesh(ob, mat, col, smart_uv=True, smooth=smooth)


def build_uv_blob(name, loc, scale, rot_deg, mat, col, segs=(20, 14)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs[0], ring_count=segs[1], radius=1.0, location=(0, 0, 0))
    ob = bpy.context.active_object
    ob.name = name
    ob.data.name = name
    ob.scale = scale
    ob.rotation_euler = Euler([math.radians(a) for a in rot_deg], "XYZ")
    ob.location = loc
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return finish_mesh(ob, mat, col, smart_uv=True, smooth=True)


def build_leaf_blade(name, base_loc, length, width, thick, rot_deg, bend, fold, mat, col):
    """Plump rounded sculpted leaf blade (watertight, soft pillowy thickness)."""
    bpy.ops.mesh.primitive_uv_sphere_add(segments=22, ring_count=12, radius=1.0, location=(0, 0, 0))
    ob = bpy.context.active_object
    ob.name = name
    ob.data.name = name
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    for v in bm.verts:
        ux, uy, uz = v.co.x, v.co.y, v.co.z
        # Map uz [-1..1] to [0..1] along leaf length
        t = (uz + 1.0) * 0.5
        taper = math.sin(max(0.0, min(1.0, t)) * math.pi) ** 0.72
        x = ux * width * 0.5 * (0.35 + 0.90 * taper)
        y = uy * thick * 0.5 * (0.60 + 0.40 * taper)
        z = t * length
        # subtle cup fold + graceful droop bend
        y += fold * (ux * ux) * width * 0.35
        y += bend * (t * t) * length * 0.35
        v.co = Vector((x, y, z))
    bm.normal_update()
    bm.to_mesh(ob.data)
    bm.free()
    ob.rotation_euler = Euler([math.radians(a) for a in rot_deg], "XYZ")
    ob.location = base_loc
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return finish_mesh(ob, mat, col, smart_uv=True, smooth=True)


def build_crystal_shard(name, base_loc, height, base_r, rot_deg, mat, col, sides=6):
    """Softly beveled faceted hexagonal crystal shard (clean flat-ish crystal silhouette)."""
    bm = bmesh.new()
    levels = [
        (0.00, base_r * 0.78),
        (height * 0.14, base_r * 1.00),
        (height * 0.68, base_r * 0.88),
        (height * 0.96, base_r * 0.18),
    ]
    rings = []
    for z, r in levels:
        ring = []
        for j in range(sides):
            ang = 2.0 * math.pi * j / sides
            ring.append(bm.verts.new(Vector((math.cos(ang) * r, math.sin(ang) * r, z))))
        rings.append(ring)
    for a, b in zip(rings[:-1], rings[1:]):
        for j in range(sides):
            jn = (j + 1) % sides
            bm.faces.new((a[j], a[jn], b[jn], b[j]))
    bot = bm.verts.new(Vector((0, 0, -base_r * 0.16)))
    top = bm.verts.new(Vector((0, 0, height)))
    for j in range(sides):
        jn = (j + 1) % sides
        bm.faces.new((bot, rings[0][jn], rings[0][j]))
        bm.faces.new((rings[-1][j], rings[-1][jn], top))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    # Mild bevel for soft designer-toy specular edges
    bev = ob.modifiers.new("Bevel", "BEVEL")
    bev.width = base_r * 0.09
    bev.segments = 2
    bev.limit_method = "ANGLE"
    bev.angle_limit = math.radians(28)
    bpy.context.scene.collection.objects.link(ob)
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier=bev.name)
    ob.rotation_euler = Euler([math.radians(a) for a in rot_deg], "XYZ")
    ob.location = base_loc
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return finish_mesh(ob, mat, col, smart_uv=True, smooth=False)


def join_objects(name, objs, col):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    ob = bpy.context.active_object
    ob.name = name
    ob.data.name = name
    cs.link_to_collection(ob, col)
    return ob


# ─────────────────────────────────────────────────────────────────────────────
# Face Modules (BVH-projected onto Curlet body — clean watertight capsule arcs)
# ─────────────────────────────────────────────────────────────────────────────
def build_curlet_face(variant_id, bvh, col, mat_ink, mat_white, mat_cheek, expr="open_smile"):
    parts = []
    # Eyes (large low-set Curlet eyes with dual catch-lights or sleepy U arcs)
    if expr == "sleepy_u":
        for side, sx in (("l", 1), ("r", -1)):
            pts = []
            for i in range(11):
                t = (i / 10.0) * 2.0 - 1.0
                px = sx * 0.128 + t * 0.044
                pz = 0.258 + 0.022 * (t * t)
                hit, hn, _, _ = bvh.ray_cast(Vector((px, -2.0, pz)), Vector((0.0, 1.0, 0.0)))
                pts.append(hit + hn.normalized() * 0.002)
            parts.append(build_watertight_tube(f"{variant_id}_eye_{side}", pts, [0.0075] * len(pts), mat_ink, col, n_rad=10, cap_rings=2))
    else:
        for side, sx in (("l", 1), ("r", -1)):
            hit, hn, _, _ = bvh.ray_cast(Vector((sx * 0.122, -2.0, 0.266)), Vector((0.0, 1.0, 0.0)))
            hn = hn.normalized()
            eye = build_uv_blob(f"{variant_id}_eye_{side}", (0, 0, 0), (0.036, 0.044, 0.022), (0, 0, 0), mat_ink, col, segs=(20, 12))
            eye.rotation_mode = "QUATERNION"
            eye.rotation_quaternion = hn.to_track_quat("Z", "Y")
            eye.location = hit - hn * 0.006
            bpy.ops.object.select_all(action="DESELECT")
            eye.select_set(True)
            bpy.context.view_layer.objects.active = eye
            bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
            parts.append(eye)
            # Dual glossy catch-lights offset cleanly outside eye surface (0 z-fighting)
            t_right = Vector((0, 0, 1)).cross(hn).normalized()
            t_up = hn.cross(t_right).normalized()
            hl1 = build_uv_blob(f"{variant_id}_eye_hl1_{side}", hit + hn * 0.017 - t_right * 0.011 + t_up * 0.015, (0.011, 0.011, 0.006), (0, 0, 0), mat_white, col, segs=(12, 8))
            hl2 = build_uv_blob(f"{variant_id}_eye_hl2_{side}", hit + hn * 0.016 + t_right * 0.010 - t_up * 0.012, (0.0055, 0.0055, 0.004), (0, 0, 0), mat_white, col, segs=(10, 8))
            parts.extend([hl1, hl2])

    # Cheeks (soft pillowed blush ovals)
    for side, sx in (("l", 1), ("r", -1)):
        chk = cs.build_surface_cheek(f"{variant_id}_cheek_{side}", bvh, sx * 0.194, 0.196, 0.042, 0.0045, col, mat_cheek, aspect_y=0.68)
        parts.append(chk)

    # Mouth variants
    if expr == "open_o":
        hit, hn, _, _ = bvh.ray_cast(Vector((0.0, -2.0, 0.212)), Vector((0.0, 1.0, 0.0)))
        hn = hn.normalized()
        m = build_uv_blob(f"{variant_id}_mouth", (0.0, 0.0, 0.0), (0.013, 0.017, 0.011), (0, 0, 0), mat_ink, col, segs=(16, 10))
        m.rotation_mode = "QUATERNION"
        m.rotation_quaternion = hn.to_track_quat("Z", "Y")
        m.location = hit - hn * 0.003
        bpy.ops.object.select_all(action="DESELECT")
        m.select_set(True)
        bpy.context.view_layer.objects.active = m
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        parts.append(m)
    elif expr == "happy_d":
        hit, hn, _, _ = bvh.ray_cast(Vector((0.0, -2.0, 0.212)), Vector((0.0, 1.0, 0.0)))
        hn = hn.normalized()
        m = build_uv_blob(f"{variant_id}_mouth", (0, 0, 0), (0.029, 0.024, 0.013), (0, 0, 0), mat_ink, col, segs=(18, 12))
        bm = bmesh.new()
        bm.from_mesh(m.data)
        for v in bm.verts:
            if v.co.y > 0.004:
                v.co.y = 0.004 + (v.co.y - 0.004) * 0.25
        bm.to_mesh(m.data)
        bm.free()
        m.rotation_mode = "QUATERNION"
        m.rotation_quaternion = hn.to_track_quat("Z", "Y")
        m.location = hit - hn * 0.004
        bpy.ops.object.select_all(action="DESELECT")
        m.select_set(True)
        bpy.context.view_layer.objects.active = m
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        parts.append(m)
    else:
        pts = []
        for i in range(11):
            t = (i / 10.0) * 2.0 - 1.0
            px = t * 0.032
            pz = 0.206 + 0.016 * (t * t)
            hit, hn, _, _ = bvh.ray_cast(Vector((px, -2.0, pz)), Vector((0.0, 1.0, 0.0)))
            pts.append(hit + hn.normalized() * 0.0022)
        parts.append(build_watertight_tube(f"{variant_id}_mouth", pts, [0.0068] * len(pts), mat_ink, col, n_rad=10, cap_rings=2))

    return parts


# ─────────────────────────────────────────────────────────────────────────────
# Modular Anatomy Builders (anchored to local socket origin = (0,0,0) in part export)
# ─────────────────────────────────────────────────────────────────────────────
def make_crown_fiddlehead(prefix, col, mat_green, mat_bud):
    pts, rads = [], []
    for i in range(20):
        t = i / 19.0
        if t < 0.42:
            u = t / 0.42
            pts.append(Vector((0.008 * u, 0.0, -0.02 + 0.14 * u)))
        else:
            u = (t - 0.42) / 0.58
            ang = u * 1.48 * math.pi
            r = 0.068 * (1.0 - 0.48 * u)
            pts.append(Vector((0.008 + r * math.sin(ang), -0.012 * u, 0.12 + 0.068 - r * math.cos(ang))))
        rads.append(0.036 * (1.08 - 0.38 * t))
    curl = build_watertight_tube(f"{prefix}_curl", pts, rads, mat_green, col, n_rad=12, cap_rings=2)
    b1 = build_uv_blob(f"{prefix}_bud1", (0.040, -0.020, 0.172), (0.018, 0.014, 0.018), (0, 20, 0), mat_bud, col, segs=(14, 10))
    b2 = build_uv_blob(f"{prefix}_bud2", (0.016, -0.024, 0.194), (0.015, 0.012, 0.015), (0, -15, 0), mat_bud, col, segs=(14, 10))
    leaf = build_leaf_blade(f"{prefix}_leaf", (-0.016, 0.0, 0.045), 0.165, 0.095, 0.024, (6, -58, 12), 0.25, 0.22, mat_green, col)
    return [curl, b1, b2, leaf]


def make_crown_bean_sprout(prefix, col, mat_green):
    stem = build_watertight_tube(
        f"{prefix}_stem",
        [Vector((0, 0, -0.02)), Vector((0, 0, 0.055)), Vector((0, 0, 0.095))],
        [0.024, 0.020, 0.018],
        mat_green, col, n_rad=12, cap_rings=2,
    )
    l1 = build_leaf_blade(f"{prefix}_leaf_l", (-0.012, 0.0, 0.088), 0.175, 0.115, 0.034, (4, -62, 6), 0.22, 0.18, mat_green, col)
    l2 = build_leaf_blade(f"{prefix}_leaf_r", (0.012, 0.0, 0.088), 0.175, 0.115, 0.034, (4, 62, -6), 0.22, 0.18, mat_green, col)
    return [stem, l1, l2]


def make_crown_berry_cluster(prefix, col, mat_berry, mat_leaf):
    l1 = build_leaf_blade(f"{prefix}_calyx_l", (-0.022, 0.01, 0.005), 0.145, 0.082, 0.022, (-8, -68, 15), 0.25, 0.15, mat_leaf, col)
    l2 = build_leaf_blade(f"{prefix}_calyx_r", (0.022, 0.015, 0.005), 0.115, 0.070, 0.020, (-6, 58, -12), 0.20, 0.15, mat_leaf, col)
    b1 = build_uv_blob(f"{prefix}_b1", (-0.044, -0.016, 0.038), (0.048, 0.048, 0.046), (0, 0, 0), mat_berry, col, segs=(18, 14))
    b2 = build_uv_blob(f"{prefix}_b2", (0.044, -0.010, 0.042), (0.048, 0.048, 0.046), (0, 0, 0), mat_berry, col, segs=(18, 14))
    b3 = build_uv_blob(f"{prefix}_b3", (0.002, -0.002, 0.084), (0.052, 0.052, 0.050), (0, 0, 0), mat_berry, col, segs=(18, 14))
    return [l1, l2, b1, b2, b3]


def make_crown_four_leaf_clover(prefix, col, mat_green):
    stem = build_watertight_tube(
        f"{prefix}_stem",
        [Vector((0, 0, -0.02)), Vector((0.004, 0, 0.040)), Vector((0.002, 0, 0.095))],
        [0.026, 0.022, 0.018],
        mat_green, col, n_rad=10, cap_rings=2,
    )
    parts = [stem]
    # True 3D bilobed heart-shaped clover leaves radiating symmetrically (1.30x fuller!)
    for i, ang in enumerate((45, 135, 225, 315)):
        h = a02.build_heart_leaf(f"{prefix}_heart{i}", (0.0, 0.0, 0.130), 0.154, 0.150, 0.044, (0, ang - 90, 0), mat_green, col, segs=(12, 8))
        parts.append(h)
    hub = build_uv_blob(f"{prefix}_hub", (0.0, 0.0, 0.130), (0.034, 0.030, 0.034), (0, 0, 0), mat_green, col, segs=(10, 8))
    parts.append(hub)
    a02.move_and_apply(parts, dz=0.005, rot_deg=(-18.0, 0.0, 0.0))
    return parts


def make_crown_five_petal_bloom(prefix, col, mat_petal, mat_center):
    parts = []
    # Fuller sculpted cupped flower petals (1.38x) tilted forward -42 deg to dominate crown silhouette
    for i in range(5):
        ang = i * 72 + 18
        rad = math.radians(ang)
        bx, by = math.cos(rad) * 0.034, math.sin(rad) * 0.034
        # Unique 4.0 mm vertical stagger per petal eliminates all coplanar overlap
        p = a02.build_cupped_petal(
            f"{prefix}_pet{i}", (bx, by, 0.034 + i * 0.0040), 0.214, 0.176, 0.052,
            (90 - 16, 0, ang - 90), 0.14, mat_petal, col, segs=(12, 8),
        )
        parts.append(p)
    center = build_uv_blob(f"{prefix}_center", (0.0, 0.0, 0.070), (0.084, 0.084, 0.044), (0, 0, 0), mat_center, col, segs=(12, 8))
    parts.append(center)
    a02.move_and_apply(parts, dz=0.022, rot_deg=(-42.0, 0.0, 0.0))
    return parts


def make_crown_frost_crystals(prefix, col, mat_ice, mat_lav):
    s_main = a02.build_rounded_crystal_ear(f"{prefix}_c_main", (0.0, 0.0, -0.02), 0.275, 0.142, 0.118, (2, 0, 12), mat_ice, col, "#A7C3E4", "#F8FFFF")
    s_l = a02.build_rounded_crystal_ear(f"{prefix}_c_l", (-0.082, 0.008, -0.015), 0.200, 0.112, 0.092, (6, -26, 20), mat_lav, col, "#E1D5F5", "#F8FFFF")
    s_r = a02.build_rounded_crystal_ear(f"{prefix}_c_r", (0.084, -0.004, -0.015), 0.210, 0.114, 0.094, (-4, 28, -15), mat_ice, col, "#A7C3E4", "#E1D5F5")
    s_b = a02.build_rounded_crystal_ear(f"{prefix}_c_b", (0.010, 0.058, -0.015), 0.160, 0.092, 0.076, (22, 4, 8), mat_lav, col, "#E1D5F5", "#A7C3E4")
    return [s_main, s_l, s_r, s_b]


def make_crown_mushroom_cap(prefix, col, mat_cap, mat_stem, mat_dot):
    stem = build_watertight_tube(
        f"{prefix}_stem",
        [Vector((0, 0, -0.025)), Vector((0, 0, 0.04)), Vector((0, 0, 0.105))],
        [0.092, 0.078, 0.074],
        mat_stem, col, n_rad=18, cap_rings=2,
    )
    bpy.ops.mesh.primitive_uv_sphere_add(segments=28, ring_count=16, radius=1.0, location=(0, 0, 0))
    cap = bpy.context.active_object
    cap.name = f"{prefix}_cap"
    cap.data.name = f"{prefix}_cap"
    bm = bmesh.new()
    bm.from_mesh(cap.data)
    for v in bm.verts:
        ux, uy, uz = v.co.x, v.co.y, v.co.z
        if uz < 0:
            v.co = Vector((ux * 0.222, uy * 0.222, uz * 0.036 + 0.088))
        else:
            v.co = Vector((ux * 0.222, uy * 0.222, (uz ** 0.80) * 0.150 + 0.088))
    bm.normal_update()
    bm.to_mesh(cap.data)
    bm.free()
    finish_mesh(cap, mat_cap, col, smart_uv=True, smooth=True)
    parts = [stem, cap]
    # Fixed cap spots: created at origin, rotated to surface normal, THEN placed on TOP of cap!
    bpy.context.view_layer.update()
    cap_bvh = cs.make_body_bvh(cap)
    spot_dirs = [
        (-0.46, -0.68, 0.56, 0.042),
        (0.46, -0.68, 0.56, 0.042),
        (0.0, -0.78, 0.60, 0.046),
        (-0.76, -0.22, 0.48, 0.038),
        (0.74, -0.18, 0.50, 0.036),
        (0.0, 0.48, 0.86, 0.038),
    ]
    cap_ctr = Vector((0.0, 0.0, 0.088))
    for i, (dx, dy, dz, r) in enumerate(spot_dirs):
        ray_dir = Vector((dx, dy, dz)).normalized()
        hit, hn, _, _ = cap_bvh.ray_cast(cap_ctr + ray_dir * 0.45, -ray_dir)
        if hit is None:
            continue
        hn = hn.normalized()
        d_ob = build_uv_blob(f"{prefix}_dot{i}", (0.0, 0.0, 0.0), (r, r, r * 0.24), (0, 0, 0), mat_dot, col, segs=(12, 8))
        d_ob.rotation_mode = "QUATERNION"
        d_ob.rotation_quaternion = hn.to_track_quat("Z", "Y")
        d_ob.location = hit - hn * (r * 0.04)
        a02.apply_xform(d_ob)
        parts.append(d_ob)
    return parts


def make_crown_amber_horns_leaf(prefix, col, mat_amber, mat_leaf):
    parts = []
    # Thicker, chubbier curved translucent golden-amber horns
    for side, sx in (("l", -1), ("r", 1)):
        pts = [
            Vector((sx * 0.118, 0.0, -0.032)),
            Vector((sx * 0.154, -0.008, 0.025)),
            Vector((sx * 0.180, -0.014, 0.082)),
            Vector((sx * 0.188, -0.016, 0.132)),
            Vector((sx * 0.176, -0.014, 0.170)),
        ]
        rads = [0.072, 0.060, 0.046, 0.032, 0.020]
        parts.append(build_watertight_tube(f"{prefix}_horn_{side}", pts, rads, mat_amber, col, n_rad=14, cap_rings=3))
    # Fuller 1.30x 3-lobed autumn botanical crown
    stem = build_watertight_tube(f"{prefix}_lstem", [Vector((0, 0, -0.015)), Vector((0, 0, 0.052))], [0.022, 0.016], mat_leaf, col, n_rad=8, cap_rings=2)
    l_ctr = build_leaf_blade(f"{prefix}_leaf_c", (0.0, 0.0, 0.034), 0.175, 0.090, 0.028, (0, 2, 0), 0.14, 0.16, mat_leaf, col)
    l_l = build_leaf_blade(f"{prefix}_leaf_l", (-0.014, 0.0, 0.030), 0.128, 0.072, 0.024, (0, -48, 0), 0.12, 0.14, mat_leaf, col)
    l_r = build_leaf_blade(f"{prefix}_leaf_r", (0.014, 0.0, 0.030), 0.128, 0.072, 0.024, (0, 48, 0), 0.12, 0.14, mat_leaf, col)
    parts.extend([stem, l_ctr, l_l, l_r])
    return parts


def make_crown_crescent_moon(prefix, col, mat_moon):
    pts, rads = [], []
    n = 21
    for i in range(n):
        t = i / (n - 1)
        ang = math.radians(125 + t * 230)
        cx = 0.100 * math.cos(ang)
        cz = 0.110 + 0.100 * math.sin(ang)
        pts.append(Vector((cx, 0.0, cz)))
        rads.append(0.054 * math.sin(t * math.pi) ** 0.72 + 0.012)
    moon = build_watertight_tube(f"{prefix}_moon", pts, rads, mat_moon, col, n_rad=16, cap_rings=3, scale_xy=(1.0, 0.80))
    return [moon]


def make_crown_aurora_crystal_lotus(prefix, col, mat_ice, mat_mint, mat_lilac):
    # Fuller, wider, softer-beveled 7-petal translucent crystal-lotus cup (Legendary standard!)
    mat_vcol = a02.make_vcol_a02_mat(f"{prefix}_LotusVcol", "iridescent_crystal")
    parts = [
        a02.build_rounded_crystal_ear(f"{prefix}_lot_c", (0.0, 0.0, -0.022), 0.285, 0.175, 0.094, (0, 0, 0), mat_vcol, col, "#CFAEEB", "#F8FAFF"),
        a02.build_rounded_crystal_ear(f"{prefix}_lot_l1", (-0.082, -0.008, -0.020), 0.232, 0.148, 0.078, (6, -38, 14), mat_vcol, col, "#9ADEC8", "#E8F2FF"),
        a02.build_rounded_crystal_ear(f"{prefix}_lot_r1", (0.082, -0.008, -0.020), 0.232, 0.148, 0.078, (6, 38, -14), mat_vcol, col, "#CFAEEB", "#E8F2FF"),
        a02.build_rounded_crystal_ear(f"{prefix}_lot_l2", (-0.138, 0.014, -0.024), 0.182, 0.124, 0.064, (10, -64, 8), mat_vcol, col, "#9ADEC8", "#F8E0A0"),
        a02.build_rounded_crystal_ear(f"{prefix}_lot_r2", (0.138, 0.014, -0.024), 0.182, 0.124, 0.064, (10, 64, -8), mat_vcol, col, "#9ADEC8", "#CFAEEB"),
        a02.build_rounded_crystal_ear(f"{prefix}_lot_bl", (-0.048, 0.046, -0.020), 0.210, 0.132, 0.070, (28, -20, 12), mat_vcol, col, "#CFAEEB", "#E8F2FF"),
        a02.build_rounded_crystal_ear(f"{prefix}_lot_br", (0.048, 0.046, -0.020), 0.210, 0.132, 0.070, (28, 20, -12), mat_vcol, col, "#9ADEC8", "#E8F2FF"),
    ]
    return parts


def make_side_pair(prefix, kind, col, mat_primary, mat_secondary=None):
    parts = []
    if kind == "leaf_pair":
        for side, sx in (("l", -1), ("r", 1)):
            parts.append(build_leaf_blade(f"{prefix}_side_{side}", (sx * 0.225, 0.02, 0.365), 0.125, 0.074, 0.026, (0, sx * 54, 0), 0.18, 0.18, mat_primary, col))
    elif kind == "petal_pair":
        for side, sx in (("l", -1), ("r", 1)):
            parts.append(build_leaf_blade(f"{prefix}_side_{side}", (sx * 0.232, 0.01, 0.375), 0.155, 0.088, 0.030, (2, sx * 68, -sx * 8), 0.22, 0.20, mat_primary, col))
    elif kind == "droop_petals":
        mat_ear = a02.make_vcol_a02_mat(f"{prefix}_EarVcol", "pearl_satin")
        for side, sx in (("l", -1), ("r", 1)):
            ep = a02.build_cupped_petal(
                f"{prefix}_side_{side}", (sx * 0.212, 0.01, 0.432), 0.295, 0.172, 0.048,
                (14, sx * 128, -sx * 10), 0.16, mat_ear, col, segs=(14, 10),
            )
            a02.paint_vertex_gradient(ep, "#ECA7D0", "#9EABD8", axis="Z")
            parts.append(ep)
    elif kind == "crystal_buds":
        for side, sx in (("l", -1), ("r", 1)):
            parts.append(a02.build_crystal_shard(f"{prefix}_side_{side}", (sx * 0.206, 0.01, 0.418), 0.112, 0.036, (6, sx * 44, 0), mat_primary, col))
    return parts


def make_tail(prefix, kind, col, mat_a, mat_b=None, mat_c=None):
    if kind == "mini_mushroom":
        stem = build_watertight_tube(
            f"{prefix}_t_stem",
            [Vector((-0.06, 0.23, 0.16)), Vector((-0.14, 0.30, 0.19)), Vector((-0.18, 0.35, 0.21))],
            [0.040, 0.036, 0.032],
            mat_b, col, n_rad=12, cap_rings=2,
        )
        cap = build_uv_blob(f"{prefix}_t_cap", (-0.20, 0.38, 0.232), (0.082, 0.048, 0.082), (56, -24, 16), mat_a, col, segs=(18, 12))
        d1 = build_uv_blob(f"{prefix}_t_d1", (-0.235, 0.365, 0.258), (0.019, 0.012, 0.019), (56, -24, 16), mat_c or mat_b, col, segs=(10, 8))
        d2 = build_uv_blob(f"{prefix}_t_d2", (-0.185, 0.355, 0.208), (0.016, 0.011, 0.016), (56, -24, 16), mat_c or mat_b, col, segs=(10, 8))
        return [stem, cap, d1, d2]
    elif kind == "amber_curl":
        pts, rads = [], []
        for i in range(18):
            t = i / 17.0
            ang = t * 1.48 * math.pi
            r = 0.078 * (1.0 - 0.36 * t)
            pts.append(Vector((-0.13 - r * math.sin(ang) * 0.55, 0.28 + r * math.sin(ang) * 0.85, 0.18 + 0.05 - r * math.cos(ang) * 0.82)))
            rads.append(0.056 * (1.05 - 0.40 * t))
        return [build_watertight_tube(f"{prefix}_tail", pts, rads, mat_a, col, n_rad=14, cap_rings=3)]
    elif kind == "aurora_crystal":
        mat_tv = a02.make_vcol_a02_mat(f"{prefix}_TailVcol", "iridescent_crystal")
        return [
            a02.build_rounded_crystal_ear(f"{prefix}_t_c1", (-0.15, 0.25, 0.185), 0.335, 0.182, 0.088, (42, -38, 18), mat_tv, col, "#9ADEC8", "#F8FAFF"),
            a02.build_rounded_crystal_ear(f"{prefix}_t_c2", (-0.20, 0.24, 0.155), 0.245, 0.138, 0.068, (54, -56, 22), mat_tv, col, "#CFAEEB", "#9ADEC8"),
            a02.build_rounded_crystal_ear(f"{prefix}_t_c3", (-0.10, 0.26, 0.165), 0.215, 0.122, 0.062, (52, -16, 10), mat_tv, col, "#F8E0A0", "#CFAEEB"),
        ]
    return []


# ─────────────────────────────────────────────────────────────────────────────
# Variant Specifications (EXACT HEX palettes from Curlet Botanical Collection Catalog)
# ─────────────────────────────────────────────────────────────────────────────
VARIANTS = [
    {
        "id": "CUR-001", "slug": "original-curlet", "name": "Original Curlet", "rarity": "common",
        "palette": ["#F3C5A5", "#91B98A", "#FFF0D5", "#ECA4A0"],
        "body_hex": "#F3C5A5", "body_preset": "matte_vinyl", "body_tex": None,
        "feet_hex": "#F3C5A5", "tail_kind": "puff", "tail_hex": "#FFF0D5",
        "cheek_hex": "#ECA4A0", "expr": "open_smile",
        "crown_kind": "fiddlehead", "crown_mat": ("#91B98A", "matte_vinyl"), "crown_sec": ("#FFF0D5", "satin_vinyl"),
        "side_kind": None,
    },
    {
        "id": "CUR-002", "slug": "beanlet", "name": "Beanlet", "rarity": "common",
        "palette": ["#C7DDA8", "#83AE78", "#F6E7B0", "#AFC78F"],
        "body_hex": "#C7DDA8", "body_preset": "matte_vinyl", "body_tex": "T_Curlet_CUR-002_BaseColor.png",
        "feet_hex": "#AFC78F", "tail_kind": "puff", "tail_hex": "#AFC78F",
        "cheek_hex": "#EBA9A0", "expr": "open_o",
        "crown_kind": "bean_sprout", "crown_mat": ("#83AE78", "matte_vinyl"),
        "side_kind": None,
    },
    {
        "id": "CUR-003", "slug": "berrybud", "name": "Berrybud", "rarity": "common",
        "palette": ["#E9AFC0", "#BD7898", "#86B69A", "#F9DDD8"],
        "body_hex": "#E9AFC0", "body_preset": "matte_vinyl", "body_tex": "T_Curlet_CUR-003_BaseColor.png",
        "feet_hex": "#BD7898", "tail_kind": "puff", "tail_hex": "#E9AFC0",
        "cheek_hex": "#E28FA6", "expr": "open_smile",
        "crown_kind": "berry_cluster", "crown_mat": ("#BD7898", "satin_vinyl"), "crown_sec": ("#86B69A", "matte_vinyl"),
        "side_kind": None,
    },
    {
        "id": "CUR-004", "slug": "cloverkin", "name": "Cloverkin", "rarity": "uncommon",
        "palette": ["#C4E2CE", "#68A88C", "#F5E3AD", "#E8A9A7"],
        "body_hex": "#C4E2CE", "body_preset": "matte_vinyl", "body_tex": "T_Curlet_CUR-004_BaseColor.png",
        "feet_hex": "#F5E3AD", "tail_kind": "puff", "tail_hex": "#C4E2CE",
        "cheek_hex": "#E8A9A7", "expr": "open_smile",
        "crown_kind": "four_leaf_clover", "crown_mat": ("#68A88C", "matte_vinyl"),
        "side_kind": "leaf_pair", "side_mat": ("#68A88C", "matte_vinyl"),
    },
    {
        "id": "CUR-005", "slug": "bloomie", "name": "Bloomie", "rarity": "uncommon",
        "palette": ["#F8DFAC", "#ECA7BE", "#A6C59A", "#FFF4DE"],
        "body_hex": "#F8DFAC", "body_preset": "satin_vinyl", "body_tex": None,
        "feet_hex": "#FFF4DE", "tail_kind": "puff", "tail_hex": "#FFF4DE",
        "cheek_hex": "#ECA7BE", "expr": "happy_d",
        "crown_kind": "five_petal_bloom", "crown_mat": ("#ECA7BE", "satin_vinyl"), "crown_sec": ("#F8DFAC", "satin_vinyl"),
        "side_kind": "petal_pair", "side_mat": ("#ECA7BE", "satin_vinyl"),
    },
    {
        "id": "CUR-006", "slug": "frostbud", "name": "Frostbud", "rarity": "rare",
        "palette": ["#CCE7EF", "#A7C3E4", "#E1D5F5", "#F8FFFF"],
        "body_hex": "#CCE7EF", "body_preset": "pearl_satin", "body_tex": "T_Curlet_CUR-006_BaseColor.png",
        "feet_hex": "#E1D5F5", "tail_kind": "puff", "tail_hex": "#E1D5F5",
        "cheek_hex": "#E5B4D2", "expr": "open_smile",
        "crown_kind": "frost_crystals", "crown_mat": ("#A7C3E4", "translucent_frost_crystal"), "crown_sec": ("#E1D5F5", "translucent_frost_crystal"),
        "side_kind": None,
    },
    {
        "id": "CUR-007", "slug": "sporelet", "name": "Sporelet", "rarity": "rare",
        "palette": ["#EAD8C3", "#C99185", "#FFF1DC", "#A989AF"],
        "body_hex": "#EAD8C3", "body_preset": "velvet_vinyl", "body_tex": "T_Curlet_CUR-007_BaseColor.png",
        "feet_hex": "#C99185", "tail_kind": "mini_mushroom", "tail_hex": "#C99185",
        "cheek_hex": "#DF9C98", "expr": "sleepy_u",
        "crown_kind": "mushroom_cap", "crown_mat": ("#C99185", "velvet_vinyl"), "crown_sec": ("#FFF1DC", "matte_vinyl"),
        "side_kind": None,
    },
    {
        "id": "CUR-008", "slug": "amberhorn", "name": "Amberhorn", "rarity": "epic",
        "palette": ["#EBC39A", "#CB916C", "#E9B759", "#F9E0B2"],
        "body_hex": "#EBC39A", "body_preset": "satin_vinyl", "body_tex": "T_Curlet_CUR-008_BaseColor.png",
        "feet_hex": "#CB916C", "tail_kind": "amber_curl", "tail_hex": "#EBC39A",
        "cheek_hex": "#E69E86", "expr": "open_smile",
        "crown_kind": "amber_horns_leaf", "crown_mat": ("#E9B759", "translucent_amber"), "crown_sec": ("#CB916C", "satin_vinyl"),
        "side_kind": None,
    },
    {
        "id": "CUR-009", "slug": "moonpetal", "name": "Moonpetal", "rarity": "epic",
        "palette": ["#D4C9EA", "#9EABD8", "#F1E8CE", "#EAE4F7"],
        "body_hex": "#D4C9EA", "body_preset": "pearl_satin", "body_tex": "T_Curlet_CUR-009_BaseColor.png",
        "feet_hex": "#9EABD8", "tail_kind": "puff", "tail_hex": "#EAE4F7",
        "cheek_hex": "#E6B0D2", "expr": "open_smile",
        "crown_kind": "crescent_moon", "crown_mat": ("#F1E8CE", "pearl_satin"),
        "side_kind": "droop_petals", "side_mat": ("#9EABD8", "pearl_satin"), "side_sec": ("#EAE4F7", "pearl_satin"),
    },
    {
        "id": "CUR-010", "slug": "aurorabloom", "name": "Aurorabloom", "rarity": "legendary",
        "palette": ["#E0E9F3", "#A8DCCB", "#DDBCEB", "#F7E5B6"],
        "body_hex": "#E0E9F3", "body_preset": "iridescent_pearl", "body_tex": "T_Curlet_CUR-010_BaseColor.png",
        "feet_hex": "#DDBCEB", "tail_kind": "aurora_crystal", "tail_hex": "#A8DCCB",
        "cheek_hex": "#ECC0D8", "expr": "open_smile",
        "crown_kind": "aurora_crystal_lotus", "crown_mat": ("#E0E9F3", "iridescent_crystal"), "crown_sec": ("#A8DCCB", "iridescent_crystal"),
        "side_kind": "crystal_buds", "side_mat": ("#DDBCEB", "iridescent_crystal"),
    },
]


def import_curlet_base(col, prefix):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=CURLET_GLB)
    added = [o for o in bpy.data.objects if o not in before]
    body = next(o for o in added if o.name.split(".")[0] == "body")
    foot = next(o for o in added if o.name.split(".")[0] == "foot")
    tail = next(o for o in added if o.name.split(".")[0] == "tail")

    # Apply scale = 0.72 directly in mesh coordinates and nestle body slightly onto grounded feet
    for ob in (body, foot, tail):
        ob.parent = None
        ob.scale = (BODY_SCALE, BODY_SCALE, BODY_SCALE)
        bpy.ops.object.select_all(action="DESELECT")
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        cs.link_to_collection(ob, col)

    body.name = f"{prefix}_body"
    body.data.name = f"{prefix}_body"
    body_min_z = min(v.co.z for v in body.data.vertices)
    body.location.z = BODY_Z_LIFT - body_min_z
    bpy.ops.object.select_all(action="DESELECT")
    body.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    apply_spherical_body_uv(body)

    # Duplicate feet left/right grounded exact z = 0.000 m
    foot_l = foot
    foot_l.name = f"{prefix}_foot_l"
    foot_l.data.name = f"{prefix}_foot_l"
    foot_r = foot_l.copy()
    foot_r.data = foot_l.data.copy()
    foot_r.name = f"{prefix}_foot_r"
    foot_r.data.name = f"{prefix}_foot_r"
    col.objects.link(foot_r)

    foot_min_z = min(v.co.z for v in foot_l.data.vertices)
    for f_ob, sx in ((foot_l, 1), (foot_r, -1)):
        f_ob.location = (sx * 0.132, -0.072, -foot_min_z)
        bpy.ops.object.select_all(action="DESELECT")
        f_ob.select_set(True)
        bpy.context.view_layer.objects.active = f_ob
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    tail.name = f"{prefix}_tail"
    tail.data.name = f"{prefix}_tail"
    tail.location = (0.0, 0.258, 0.168)
    bpy.ops.object.select_all(action="DESELECT")
    tail.select_set(True)
    bpy.context.view_layer.objects.active = tail
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    return body, foot_l, foot_r, tail


def export_standalone_part(category, part_name, build_fn):
    cs.clean_scene()
    col = bpy.data.collections.new(part_name)
    bpy.context.scene.collection.children.link(col)
    objs = build_fn(col)
    part_ob = join_objects(part_name, objs, col)
    sub_dir = os.path.join(PARTS_DIR, category)
    os.makedirs(sub_dir, exist_ok=True)
    blend_p = os.path.join(sub_dir, f"{part_name}.blend")
    glb_p = os.path.join(sub_dir, f"{part_name}.glb")
    bpy.ops.wm.save_as_mainfile(filepath=blend_p)
    bpy.ops.object.select_all(action="DESELECT")
    part_ob.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=glb_p, export_format="GLB", use_selection=True,
        export_apply=True, export_yup=True, export_extras=True, export_materials="EXPORT",
    )
    tris = sum(max(0, len(p.vertices) - 2) for p in part_ob.data.polygons)
    return {"name": part_name, "category": category, "glb": os.path.relpath(glb_p, ROOT).replace("\\", "/"), "blend": os.path.relpath(blend_p, ROOT).replace("\\", "/"), "tris": tris, "bytes": os.path.getsize(glb_p)}


def build_all_standalone_parts():
    specs = [
        ("crowns", "crown_fiddlehead_curl", lambda c: make_crown_fiddlehead("p_fid", c, make_mat("M_Fid_Green", "#91B98A"), make_mat("M_Fid_Bud", "#FFF0D5", "satin_vinyl"))),
        ("crowns", "crown_bean_sprout", lambda c: make_crown_bean_sprout("p_bean", c, make_mat("M_Bean_Green", "#83AE78"))),
        ("crowns", "crown_berry_cluster", lambda c: make_crown_berry_cluster("p_ber", c, make_mat("M_Ber_Pink", "#BD7898", "satin_vinyl"), make_mat("M_Ber_Leaf", "#86B69A"))),
        ("crowns", "crown_four_leaf_clover", lambda c: make_crown_four_leaf_clover("p_clov", c, make_mat("M_Clov_Green", "#68A88C"))),
        ("crowns", "crown_five_petal_bloom", lambda c: make_crown_five_petal_bloom("p_blm", c, make_mat("M_Blm_Pink", "#ECA7BE", "satin_vinyl"), make_mat("M_Blm_Ctr", "#F8DFAC", "satin_vinyl"))),
        ("crowns", "crown_frost_crystals", lambda c: make_crown_frost_crystals("p_frst", c, make_mat("M_Frst_Ice", "#A7C3E4", "translucent_frost_crystal"), make_mat("M_Frst_Lav", "#E1D5F5", "translucent_frost_crystal"))),
        ("crowns", "crown_mushroom_cap", lambda c: make_crown_mushroom_cap("p_mush", c, make_mat("M_Mush_Cap", "#C99185", "velvet_vinyl"), make_mat("M_Mush_Stem", "#FFF1DC"), make_mat("M_Mush_Dot", "#FFF1DC"))),
        ("crowns", "crown_amber_horns_leaf", lambda c: make_crown_amber_horns_leaf("p_amb", c, make_mat("M_Amb_Horn", "#E9B759", "translucent_amber"), make_mat("M_Amb_Leaf", "#CB916C", "satin_vinyl"))),
        ("crowns", "crown_crescent_moon", lambda c: make_crown_crescent_moon("p_moon", c, make_mat("M_Moon_Cream", "#F1E8CE", "pearl_satin"))),
        ("crowns", "crown_aurora_crystal_lotus", lambda c: make_crown_aurora_crystal_lotus("p_aur", c, make_mat("M_Aur_Ice", "#E0E9F3", "iridescent_crystal"), make_mat("M_Aur_Mint", "#A8DCCB", "iridescent_crystal"), make_mat("M_Aur_Lilac", "#DDBCEB", "iridescent_crystal"))),
        ("sides", "side_leaf_pair", lambda c: make_side_pair("p_sl", "leaf_pair", c, make_mat("M_SL_Green", "#68A88C"))),
        ("sides", "side_petal_pair", lambda c: make_side_pair("p_sp", "petal_pair", c, make_mat("M_SP_Pink", "#ECA7BE", "satin_vinyl"))),
        ("sides", "side_droop_petals", lambda c: make_side_pair("p_sd", "droop_petals", c, make_mat("M_SD_Peri", "#9EABD8", "pearl_satin"), make_mat("M_SD_Lav", "#EAE4F7", "pearl_satin"))),
        ("sides", "side_crystal_buds", lambda c: make_side_pair("p_sc", "crystal_buds", c, make_mat("M_SC_Lilac", "#DDBCEB", "iridescent_crystal"))),
        ("tails", "tail_mini_mushroom", lambda c: make_tail("p_tm", "mini_mushroom", c, make_mat("M_TM_Cap", "#C99185", "velvet_vinyl"), make_mat("M_TM_Stem", "#FFF1DC"), make_mat("M_TM_Dot", "#FFF1DC"))),
        ("tails", "tail_amber_curl", lambda c: make_tail("p_ta", "amber_curl", c, make_mat("M_TA_Body", "#EBC39A", "satin_vinyl"))),
        ("tails", "tail_aurora_crystal", lambda c: make_tail("p_tau", "aurora_crystal", c, make_mat("M_TAu_Mint", "#A8DCCB", "iridescent_crystal"), make_mat("M_TAu_Lilac", "#DDBCEB", "iridescent_crystal"), make_mat("M_TAu_Ice", "#E0E9F3", "iridescent_crystal"))),
    ]
    out = []
    for cat, pname, fn in specs:
        out.append(export_standalone_part(cat, pname, fn))
    return out


def render_modular_parts_showcase(part_records):
    cs.clean_scene()
    col = bpy.data.collections.new("Showcase")
    bpy.context.scene.collection.children.link(col)
    os.makedirs(BOARDS_DIR, exist_ok=True)
    # Show the 10 crowns in top row + 7 sides/tails in bottom row
    cols_top = [r for r in part_records if r["category"] == "crowns"]
    cols_bot = [r for r in part_records if r["category"] != "crowns"]

    def place_row(items, y_row, z_base, spacing):
        x0 = -0.5 * (len(items) - 1) * spacing
        for i, rec in enumerate(items):
            before = set(bpy.data.objects)
            bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, rec["glb"]))
            added = [o for o in bpy.data.objects if o not in before and o.type == "MESH"]
            if not added:
                continue
            pts = [o.matrix_world @ v.co for o in added for v in o.data.vertices]
            lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
            hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
            center = (lo + hi) * 0.5
            for o in added:
                o.location.x += x0 + i * spacing - center.x
                o.location.y += y_row - center.y
                o.location.z += z_base - lo.z
                o.rotation_euler.z = math.radians(-22)

    place_row(cols_top, 0.0, 0.42, 0.48)
    place_row(cols_bot, 0.0, 0.04, 0.62)

    scene = cs.setup_refined_studio(world_hex="#FAF4EC", center=Vector((0.0, 0.0, 0.34)))
    scene.render.resolution_x = 2000
    scene.render.resolution_y = 820
    scene.cycles.samples = 40
    for o in list(bpy.data.objects):
        if o.type == "LIGHT":
            o.data.energy *= 4.0
            o.data.size *= 2.0
    cam_data = bpy.data.cameras.new("_parts_cam")
    cam_data.lens = 58
    cam = bpy.data.objects.new("_parts_cam", cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.location = (0.0, -7.8, 0.85)
    cam.rotation_euler = (Vector((0.0, 0.0, 0.32)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    raw_path = os.path.join(BOARDS_DIR, "curlet-modular-parts-raw.png")
    scene.render.filepath = raw_path
    bpy.ops.render.render(write_still=True)
    return os.path.relpath(raw_path, ROOT).replace("\\", "/")


def build_variant(v):
    cs.clean_scene()
    vid = v["id"]
    slug = v["slug"]
    folder = f"{vid}-{slug}"
    out_dir = os.path.join(VARIANTS_DIR, folder)
    prev_dir = os.path.join(out_dir, "previews")
    os.makedirs(prev_dir, exist_ok=True)
    os.makedirs(RECIPES_DIR, exist_ok=True)

    col = bpy.data.collections.new(vid)
    bpy.context.scene.collection.children.link(col)
    root = bpy.data.objects.new(f"{vid}_root", None)
    col.objects.link(root)

    tex_path = os.path.join(TEX_DIR, v["body_tex"]) if v["body_tex"] else None
    mat_body = make_mat(f"Mat_{vid}_Body", v["body_hex"], v["body_preset"], tex_path)
    mat_feet = make_mat(f"Mat_{vid}_Feet", v["feet_hex"], v["body_preset"] if v["body_preset"] != "iridescent_pearl" else "pearl_satin")
    mat_cheek = make_mat(f"Mat_{vid}_Cheek", v["cheek_hex"], "matte_vinyl")
    mat_ink = make_mat(f"Mat_{vid}_Ink", "#3B2428", "glossy_eye_ink")
    mat_white = make_mat(f"Mat_{vid}_Catchlight", "#FFFFFF", "eye_catchlight")

    body, foot_l, foot_r, base_tail = import_curlet_base(col, vid)
    body.data.materials.clear()
    body.data.materials.append(mat_body)
    for f_ob in (foot_l, foot_r):
        f_ob.data.materials.clear()
        f_ob.data.materials.append(mat_feet)

    parts = [body, foot_l, foot_r]
    bpy.context.view_layer.update()
    bvh = cs.make_body_bvh(body)

    # Tail module
    tail_kind = v["tail_kind"]
    if tail_kind == "puff":
        mat_tail = make_mat(f"Mat_{vid}_Tail", v["tail_hex"], v["body_preset"] if v["body_preset"] != "iridescent_pearl" else "pearl_satin")
        base_tail.data.materials.clear()
        base_tail.data.materials.append(mat_tail)
        parts.append(base_tail)
    else:
        bpy.data.objects.remove(base_tail, do_unlink=True)
        if tail_kind == "mini_mushroom":
            mat_tc = make_mat(f"Mat_{vid}_TailCap", "#C99185", "velvet_vinyl")
            mat_ts = make_mat(f"Mat_{vid}_TailStem", "#FFF1DC", "matte_vinyl")
            parts.extend(make_tail(vid, tail_kind, col, mat_tc, mat_ts, mat_ts))
        elif tail_kind == "amber_curl":
            parts.extend(make_tail(vid, tail_kind, col, make_mat(f"Mat_{vid}_TailAmber", v["tail_hex"], "satin_vinyl")))
        elif tail_kind == "aurora_crystal":
            parts.extend(make_tail(
                vid, tail_kind, col,
                make_mat(f"Mat_{vid}_TailIce", "#A8DCCB", "iridescent_crystal"),
                make_mat(f"Mat_{vid}_TailLilac", "#DDBCEB", "iridescent_crystal"),
                make_mat(f"Mat_{vid}_TailClear", "#E0E9F3", "iridescent_crystal"),
            ))

    # Face module
    parts.extend(build_curlet_face(vid, bvh, col, mat_ink, mat_white, mat_cheek, v["expr"]))

    # Crown module (positioned cleanly at Curlet crown top ~ z=0.518 m)
    crown_z = 0.516
    crown_y = 0.012
    c_hex, c_pre = v["crown_mat"]
    mat_c1 = make_mat(f"Mat_{vid}_Crown1", c_hex, c_pre)
    mat_c2 = make_mat(f"Mat_{vid}_Crown2", v["crown_sec"][0], v["crown_sec"][1]) if "crown_sec" in v else mat_c1
    ck = v["crown_kind"]
    if ck == "fiddlehead":
        c_objs = make_crown_fiddlehead(f"{vid}_crown", col, mat_c1, mat_c2)
    elif ck == "bean_sprout":
        c_objs = make_crown_bean_sprout(f"{vid}_crown", col, mat_c1)
    elif ck == "berry_cluster":
        c_objs = make_crown_berry_cluster(f"{vid}_crown", col, mat_c1, mat_c2)
    elif ck == "four_leaf_clover":
        c_objs = make_crown_four_leaf_clover(f"{vid}_crown", col, mat_c1)
    elif ck == "five_petal_bloom":
        c_objs = make_crown_five_petal_bloom(f"{vid}_crown", col, mat_c1, mat_c2)
    elif ck == "frost_crystals":
        c_objs = make_crown_frost_crystals(f"{vid}_crown", col, mat_c1, mat_c2)
    elif ck == "mushroom_cap":
        c_objs = make_crown_mushroom_cap(f"{vid}_crown", col, mat_c1, mat_c2, mat_c2)
    elif ck == "amber_horns_leaf":
        c_objs = make_crown_amber_horns_leaf(f"{vid}_crown", col, mat_c1, mat_c2)
    elif ck == "crescent_moon":
        c_objs = make_crown_crescent_moon(f"{vid}_crown", col, mat_c1)
    elif ck == "aurora_crystal_lotus":
        mat_c3 = make_mat(f"Mat_{vid}_Crown3", "#DDBCEB", "iridescent_crystal")
        c_objs = make_crown_aurora_crystal_lotus(f"{vid}_crown", col, mat_c1, mat_c2, mat_c3)
    for o in c_objs:
        o.location.y += crown_y
        o.location.z += crown_z
        bpy.ops.object.select_all(action="DESELECT")
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    parts.extend(c_objs)

    # Optional side appendages
    if v["side_kind"]:
        s_hex, s_pre = v["side_mat"]
        mat_s1 = make_mat(f"Mat_{vid}_Side1", s_hex, s_pre)
        mat_s2 = make_mat(f"Mat_{vid}_Side2", v["side_sec"][0], v["side_sec"][1]) if "side_sec" in v else mat_s1
        parts.extend(make_side_pair(vid, v["side_kind"], col, mat_s1, mat_s2))

    # Sockets (for OMP secondary animation & future Style Capsule compatibility)
    sockets = [
        cs.add_socket("socket_head_top", (0.0, crown_y, crown_z), root, col),
        cs.add_socket("socket_crown_l", (-0.19, 0.01, 0.39), root, col),
        cs.add_socket("socket_crown_r", (0.19, 0.01, 0.39), root, col),
        cs.add_socket("socket_face_center", (0.0, -0.278, 0.250), root, col),
        cs.add_socket("socket_tail_root", (0.0, 0.258, 0.168), root, col),
    ]
    for p in parts:
        p.parent = root
    bpy.context.view_layer.update()
    bounds = cs.compute_bounds(parts)

    # 1. Save clean editable .blend
    blend_path = os.path.join(out_dir, f"{vid}-source.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)

    # 2. Export clean .glb (Y-up, front +Z, 1 u = 1 m)
    bpy.ops.object.select_all(action="DESELECT")
    root.select_set(True)
    for o in parts + sockets:
        o.select_set(True)
    glb_path = os.path.join(out_dir, f"{vid}-source.glb")
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_extras=True,
        export_materials="EXPORT",
    )

    # 3. Render 4 studio views (identical lighting & camera across all 10 variants)
    center = Vector((0.0, 0.0, 0.37))
    dist = 2.05
    scene = a02.setup_a02_studio(world_hex="#FAF2E8", center=center, samples=44)
    cam_data = bpy.data.cameras.new("_preview_cam")
    cam_data.lens = 72
    cam = bpy.data.objects.new("_preview_cam", cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam

    yaw = math.radians(-32.0)
    views = {
        "three-quarter": (768, 768, 48, (dist * math.sin(yaw), -dist * math.cos(yaw), center.z + 0.22)),
        "front": (512, 512, 32, (0.0, -dist, center.z + 0.06)),
        "side": (512, 512, 32, (dist, 0.0, center.z + 0.06)),
        "rear": (512, 512, 32, (0.0, dist, center.z + 0.08)),
    }
    renders = {}
    for vname, (rx, ry, smp, loc) in views.items():
        scene.render.resolution_x = rx
        scene.render.resolution_y = ry
        scene.cycles.samples = smp
        cam.location = loc
        cam.rotation_euler = (center - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        out_p = os.path.join(prev_dir, f"{vid}-render-{vname}.png")
        scene.render.filepath = out_p
        bpy.ops.render.render(write_still=True)
        renders[vname] = os.path.relpath(out_p, ROOT).replace("\\", "/")

    # 4. Re-import GLB & run blender-asset-qa
    cs.clean_scene()
    bpy.ops.import_scene.gltf(filepath=glb_path)
    mesh_names = [o.name for o in bpy.data.objects if o.type == "MESH"]
    qa = qa_check.run(objects=mesh_names, profile="game", uv=True)
    total_tris = sum(val["tris"] for val in qa["objects"].values())

    # 5. Write modular appearance recipe JSON
    recipe = {
        "boardId": vid,
        "slug": slug,
        "name": v["name"],
        "family": "curlet",
        "rarity": v["rarity"],
        "status": "provisional",
        "baseModel": "assets/creature/curlet-hero.glb",
        "baseScale": BODY_SCALE,
        "palette": v["palette"],
        "materialPreset": v["body_preset"],
        "bodyTexture": f"assets/creature/materials/textures/curlet/{v['body_tex']}" if v["body_tex"] else None,
        "parts": {
            "crown": v["crown_kind"],
            "sides": v["side_kind"],
            "tail": v["tail_kind"],
            "expression": v["expr"],
        },
        "sourceBlend": os.path.relpath(blend_path, ROOT).replace("\\", "/"),
        "sourceGlb": os.path.relpath(glb_path, ROOT).replace("\\", "/"),
    }
    with open(os.path.join(RECIPES_DIR, f"{vid}.json"), "w", encoding="utf-8") as fh:
        json.dump(recipe, fh, indent=2)

    return {
        "id": vid,
        "slug": slug,
        "name": v["name"],
        "rarity": v["rarity"],
        "palette": v["palette"],
        "blend": os.path.relpath(blend_path, ROOT).replace("\\", "/"),
        "glb": os.path.relpath(glb_path, ROOT).replace("\\", "/"),
        "glb_bytes": os.path.getsize(glb_path),
        "bounds": bounds,
        "total_tris": total_tris,
        "mesh_count": len(mesh_names),
        "socket_count": len(sockets),
        "qa_pass": qa["pass"],
        "qa_errors": qa["errors"],
        "qa_warnings": qa.get("warnings", []),
        "ground_z": qa["ground_z"],
        "zfighting": qa["zfighting"],
        "floating": qa["floating"],
        "renders": renders,
        "recipe": recipe,
    }


def main():
    import addon_utils
    addon_utils.enable("io_scene_gltf2", default_set=False)

    only = None
    if "--only" in sys.argv:
        idx = sys.argv.index("--only")
        only = set(sys.argv[idx + 1:])

    report_path = os.path.join(VARIANTS_DIR, "curlet-a02-qa-report.json")
    existing = {}
    if only and os.path.exists(report_path):
        with open(report_path, "r", encoding="utf-8") as fh:
            data = json.load(fh)
            for item in data.get("variants", []):
                existing[item["id"]] = item
            part_records = data.get("parts", [])
            parts_raw = data.get("parts_showcase_raw")
    else:
        part_records = build_all_standalone_parts()
        parts_raw = render_modular_parts_showcase(part_records)

    results = []
    for v in VARIANTS:
        if only and v["id"] not in only and v["id"] in existing:
            results.append(existing[v["id"]])
            continue
        results.append(build_variant(v))

    os.makedirs(RECIPES_DIR, exist_ok=True)
    with open(os.path.join(RECIPES_DIR, "index.json"), "w", encoding="utf-8") as fh:
        json.dump({"family": "curlet", "count": len(results), "recipes": [r["id"] for r in results]}, fh, indent=2)

    out = {
        "family": "curlet",
        "batch": "A02-Batch-01",
        "status": "provisional",
        "parts_showcase_raw": parts_raw,
        "parts": part_records,
        "variants": results,
    }
    os.makedirs(VARIANTS_DIR, exist_ok=True)
    with open(report_path, "w", encoding="utf-8") as fh:
        json.dump(out, fh, indent=2)

    summary = {
        "ok": True,
        "parts": len(part_records),
        "variants": [
            {
                "id": r["id"],
                "tris": r["total_tris"],
                "h_cm": r["bounds"]["height_cm"],
                "qa_pass": r["qa_pass"],
                "errs": len(r["qa_errors"]),
            }
            for r in results
        ],
    }
    print(MARK + json.dumps(summary))


main()
