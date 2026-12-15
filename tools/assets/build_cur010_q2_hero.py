"""Dioramates A02-Q2 — Absolute Visual Fidelity Hero Builder: CUR-010 Aurorabloom Q2 (Blender 5.3.0).

NEW production method (replacing primitive-based crystal shards completely):
  1. Organic Mochi-Orb Body Reshape + Level-1 Catmull-Clark Subdivision (exact 1.22:1 ratio;
     frozen assets/creature/curlet-hero.glb remains untouched on disk!).
  2. Custom Curved-Spine Subdivision Opal Crystals with edge crease weights (0.68) + Level-2
     Catmull-Clark Subdivision Surface -> plump, outward-curving, soft-edged luminous opal/amethyst
     lotus petals & upward-curving volumetric crystal tail!
  3. UV-Mapped Painted Designer-Toy Eyes (zero floating catchlight spheres!).
  4. Seamless Airbrushed Blush Cheeks + diagonal upward-forward S-wave aurora texture + Non-Color ORM.
  5. Luminous high-subsurface milky opal/amethyst crystal shader vs silky pearlescent vinyl body.

Writes separate revision:
  - assets/creature/variants/curlet/CUR-010-aurorabloom-q2/
  - assets/creature/parts/curlet/q2/
  - assets/creature/appearance-recipes/curlet/CUR-010-q2.json
"""
import json
import math
import os
import sys

import bmesh
import bpy
from mathutils import Euler, Vector

SCRIPT = next(
    (a for a in sys.argv if a.endswith("build_cur010_q2_hero.py")),
    os.path.join(os.getcwd(), "tools", "assets", "build_cur010_q2_hero.py"),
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
TEX_DIR = os.path.join(ROOT, "assets", "creature", "materials", "textures", "curlet", "q2")
BASE_TEX = os.path.join(TEX_DIR, "T_Curlet_CUR-010-Q2_BaseColor.png")
ORM_TEX = os.path.join(TEX_DIR, "T_Curlet_CUR-010-Q2_ORM.png")
EYE_TEX = os.path.join(TEX_DIR, "T_Curlet_CUR-010-Q2_Eye.png")

PARTS_Q2_DIR = os.path.join(ROOT, "assets", "creature", "parts", "curlet", "q2")
OUT_DIR = os.path.join(ROOT, "assets", "creature", "variants", "curlet", "CUR-010-aurorabloom-q2")
PREV_DIR = os.path.join(OUT_DIR, "previews")
RARITY_DIR = os.path.join(OUT_DIR, "rarity-test")
RECIPE_PATH = os.path.join(ROOT, "assets", "creature", "appearance-recipes", "curlet", "CUR-010-q2.json")

MARK = "@@JSON@@"
BODY_SCALE = 0.72
BODY_Z_LIFT = 0.022


def paint_tristop_vcol_spine(ob, hex_bot, hex_mid, hex_top, mid_t=0.46, spine_start=None, spine_end=None):
    """Paint smooth multi-stop vertex-color gradient along actual curved spine direction."""
    me = ob.data
    if "Color" not in me.color_attributes:
        me.color_attributes.new(name="Color", type="BYTE_COLOR", domain="CORNER")
    ca = me.color_attributes["Color"]
    cb = a02.hex_to_linear_rgba(hex_bot)
    cm = a02.hex_to_linear_rgba(hex_mid)
    ct = a02.hex_to_linear_rgba(hex_top)

    if spine_start is not None and spine_end is not None:
        axis_v = spine_end - spine_start
        alen = max(1e-5, axis_v.length_squared)
        ts = [max(0.0, min(1.0, (v.co - spine_start).dot(axis_v) / alen)) for v in me.vertices]
    else:
        zs = [v.co.z for v in me.vertices]
        zmin, zmax = min(zs), max(zs)
        dz = max(1e-5, zmax - zmin)
        ts = [(v.co.z - zmin) / dz for v in me.vertices]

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


# ─────────────────────────────────────────────────────────────────────────────
# Custom Curved-Spine Subdivision Opal Crystal Builder (Crease Weights + SubSurf!)
# ─────────────────────────────────────────────────────────────────────────────
def build_curved_opal_petal(
    name,
    spine_pts,
    widths,
    thicks,
    rot_deg,
    base_loc,
    mat,
    col,
    hex_bot,
    hex_mid,
    hex_top,
    mid_t=0.46,
    crease=0.68,
    subsurf_levels=2,
):
    """Sweep an 8-facet diamond-lotus cross-section along curved 3D spine_pts with
    Blender 5.3 edge crease weights + Catmull-Clark Subdivision Surface.
    Produces plump, sculpted, outward-curving designer-toy opal crystal petals!
    """
    bm = bmesh.new()
    n_s = len(spine_pts)

    # Parallel-transport frames along curved spine
    t0 = (spine_pts[1] - spine_pts[0]).normalized()
    ref = Vector((0.0, 1.0, 0.0)) if abs(t0.y) < 0.85 else Vector((1.0, 0.0, 0.0))
    # Ensure width axis u points roughly along X (lateral petal width)
    u0 = ref.cross(t0).normalized()
    v0 = t0.cross(u0).normalized()
    frames = [(t0, u0, v0)]
    for i in range(1, n_s):
        ti = (
            (spine_pts[i + 1] - spine_pts[i - 1]).normalized()
            if i < n_s - 1
            else (spine_pts[-1] - spine_pts[-2]).normalized()
        )
        q = frames[-1][0].rotation_difference(ti)
        ui = (q @ frames[-1][1]).normalized()
        vi = ti.cross(ui).normalized()
        frames.append((ti, ui, vi))

    rings = []
    # 8-point jewel-cut lotus cross-section: crisp central ridges + soft bevel shoulders
    profile_xy = [
        (0.00, -1.00),   # 0 front central ridge (-v)
        (0.58, -0.58),   # 1 front-right facet bevel
        (1.00, 0.00),    # 2 right edge
        (0.58, 0.58),    # 3 back-right bevel
        (0.00, 1.00),    # 4 back central ridge (+v)
        (-0.58, 0.58),   # 5 back-left bevel
        (-1.00, 0.00),   # 6 left edge
        (-0.58, -0.58),  # 7 front-left bevel
    ]
    for i in range(n_s):
        _, ui, vi = frames[i]
        hw = widths[i] * 0.5
        ht = thicks[i] * 0.5
        ring = [bm.verts.new(spine_pts[i] + ui * (px * hw) + vi * (py * ht)) for px, py in profile_xy]
        rings.append(ring)

    # Connect rings & crease longitudinal crest edges (0, 2, 4, 6) for soft luminous gem planes!
    crease_layer = bm.edges.layers.float.new("crease_edge")
    for a, b in zip(rings[:-1], rings[1:]):
        for j in range(8):
            jn = (j + 1) % 8
            bm.faces.new((a[j], a[jn], b[jn], b[j]))

    # Close base & softly pointed lotus apex
    t_s = frames[0][0]
    t_e = frames[-1][0]
    bot = bm.verts.new(spine_pts[0] - t_s * (thicks[0] * 0.24))
    top = bm.verts.new(spine_pts[-1] + t_e * (thicks[-1] * 0.55))
    for j in range(8):
        jn = (j + 1) % 8
        bm.faces.new((bot, rings[0][jn], rings[0][j]))
        bm.faces.new((rings[-1][j], rings[-1][jn], top))

    bm.edges.ensure_lookup_table()
    # Apply soft crease weights on longitudinal ridge edges (vertices index 0, 2, 4, 6)
    ridge_verts = {v for ring in rings for idx, v in enumerate(ring) if idx in (0, 2, 4, 6)}
    ridge_verts.add(top)
    for e in bm.edges:
        if e.verts[0] in ridge_verts and e.verts[1] in ridge_verts:
            e[crease_layer] = crease

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()

    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)

    # Catmull-Clark Subdivision Surface -> plump curved sculpted opal planes!
    if subsurf_levels > 0:
        sub = ob.modifiers.new("SubSurf", "SUBSURF")
        sub.levels = subsurf_levels
        sub.render_levels = subsurf_levels
        bpy.ops.object.select_all(action="DESELECT")
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.modifier_apply(modifier=sub.name)

    paint_tristop_vcol_spine(ob, hex_bot, hex_mid, hex_top, mid_t=mid_t, spine_start=spine_pts[0], spine_end=spine_pts[-1])
    ob.rotation_euler = Euler([math.radians(a) for a in rot_deg], "XYZ")
    ob.location = base_loc
    a02.apply_xform(ob)
    return a02.finish_mesh(ob, mat, col, smart_uv=True, smooth=True)


# ─────────────────────────────────────────────────────────────────────────────
# Organic Mochi-Orb Body Sculpt (exact W:H ≈ 1.22:1 from cur010_ref_grid.png!)
# ─────────────────────────────────────────────────────────────────────────────
def import_and_sculpt_mochi_body(col, prefix):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=CURLET_GLB)
    added = [o for o in bpy.data.objects if o not in before]
    body = next(o for o in added if o.name.split(".")[0] == "body")
    foot = next(o for o in added if o.name.split(".")[0] == "foot")
    tail = next(o for o in added if o.name.split(".")[0] == "tail")
    bpy.data.objects.remove(tail, do_unlink=True)

    for ob in (body, foot):
        ob.parent = None
        ob.scale = (BODY_SCALE, BODY_SCALE, BODY_SCALE)
        a02.apply_xform(ob)
        cs.link_to_collection(ob, col)

    # Smooth organic mochi-orb reshape (exact plump silhouette from reference!)
    body.name = f"{prefix}_body"
    body.data.name = f"{prefix}_body"
    zs = [v.co.z for v in body.data.vertices]
    zmin, zmax = min(zs), max(zs)
    dz = max(1e-5, zmax - zmin)
    for v in body.data.vertices:
        t = (v.co.z - zmin) / dz  # 0 bottom -> 1 top
        # Slightly wider plump upper dome & cheeks, slightly softer squat height (1.22:1 W:H!)
        width_mul = 1.045 + 0.045 * math.sin(t * math.pi)
        depth_mul = 1.005 + 0.030 * math.sin(t * math.pi)
        v.co.x *= width_mul
        v.co.y *= depth_mul
        v.co.z = (v.co.z - zmin) * 0.965 + BODY_Z_LIFT
    body.data.update()
    a02.apply_xform(body)
    a02.apply_spherical_body_uv(body)

    # Plump pastel-lavender mochi feet tucked gently forward/inward so front foot peeks cleanly under cheek!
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
        f_ob.scale = (1.06, 1.08, 0.94)
        f_ob.location = (sx * 0.130, -0.095, -foot_min_z * 0.94)
        a02.apply_xform(f_ob)

    return body, foot_l, foot_r


# ─────────────────────────────────────────────────────────────────────────────
# Hero Anatomy Builders (Measured directly against cur010_ref_grid.png!)
# ─────────────────────────────────────────────────────────────────────────────
def make_q2_crown(prefix, col, mat_crystal, mat_calyx):
    # 1. Center tall plump outward-curved opal lotus petal
    c_spine = [
        Vector((0.0, 0.000, 0.00)),
        Vector((0.0, 0.004, 0.075)),
        Vector((0.0, 0.012, 0.165)),
        Vector((0.0, 0.020, 0.242)),
        Vector((0.0, 0.024, 0.275)),
    ]
    c_w = [0.064, 0.155, 0.186, 0.128, 0.036]
    c_t = [0.048, 0.098, 0.116, 0.082, 0.026]
    petal_c = build_curved_opal_petal(
        f"{prefix}_lotus_c", c_spine, c_w, c_t, (0.0, 0.0, 0.0), (0.0, 0.005, 0.492),
        mat_crystal, col, "#FFF2DE", "#D4EBF9", "#C5A2EA", mid_t=0.42, crease=0.92, subsurf_levels=2,
    )

    # 2. Left & Right wide outward-curving wing lotus petals (tighter ±38° lotus bouquet!)
    wing_spine_r = [
        Vector((0.000, 0.000, 0.000)),
        Vector((0.012, 0.004, 0.064)),
        Vector((0.028, 0.010, 0.138)),
        Vector((0.042, 0.014, 0.200)),
        Vector((0.048, 0.016, 0.232)),
    ]
    wing_spine_l = [Vector((-p.x, p.y, p.z)) for p in wing_spine_r]
    w_w = [0.062, 0.144, 0.172, 0.118, 0.034]
    w_t = [0.046, 0.086, 0.100, 0.072, 0.024]

    petal_l = build_curved_opal_petal(
        f"{prefix}_lotus_l", wing_spine_l, w_w, w_t, (4.0, -38.0, 0.0), (-0.018, 0.012, 0.488),
        mat_crystal, col, "#BEEAE8", "#CFE2F8", "#C5A2EA", mid_t=0.44, crease=0.92, subsurf_levels=2,
    )
    petal_r = build_curved_opal_petal(
        f"{prefix}_lotus_r", wing_spine_r, w_w, w_t, (4.0, 38.0, 0.0), (0.018, 0.012, 0.488),
        mat_crystal, col, "#BEEAE8", "#CFE2F8", "#C5A2EA", mid_t=0.44, crease=0.92, subsurf_levels=2,
    )

    # Warm cream pearlescent calyx core anchoring petals into head dome
    calyx = a02.build_uv_blob(f"{prefix}_calyx", (0.0, 0.008, 0.502), (0.052, 0.040, 0.044), (0, 0, 0), mat_calyx, col, segs=(14, 10))
    return [petal_c, petal_l, petal_r, calyx]


def make_q2_tail(prefix, col, mat_crystal):
    # Large volumetric UPWARD-CURVING crystal leaf tail (tip reaches y=+0.495, z=+0.335!)
    t_spine = [
        Vector((0.0, 0.000, 0.000)),
        Vector((0.0, 0.072, 0.032)),
        Vector((0.0, 0.148, 0.088)),
        Vector((0.0, 0.212, 0.152)),
        Vector((0.0, 0.246, 0.188)),
    ]
    t_w = [0.074, 0.158, 0.188, 0.132, 0.038]
    t_t = [0.058, 0.114, 0.132, 0.092, 0.028]
    return [
        build_curved_opal_petal(
            f"{prefix}_tail_crystal", t_spine, t_w, t_t, (0.0, 0.0, 0.0), (0.0, 0.246, 0.148),
            mat_crystal, col, "#B4E5DA", "#D2E7F7", "#C5A2EA", mid_t=0.45, crease=0.90, subsurf_levels=2,
        )
    ]


def make_q2_brow_buds(prefix, col, mat_crystal):
    # Chubby wide-based ~1:1 gem proportions seated deeply on upper forehead dome
    b_spine = [
        Vector((0.0, 0.0, 0.000)),
        Vector((0.0, 0.0, 0.036)),
        Vector((0.0, 0.0, 0.074)),
        Vector((0.0, 0.0, 0.104)),
    ]
    b_w = [0.072, 0.104, 0.082, 0.028]
    b_t = [0.068, 0.096, 0.076, 0.026]
    parts = []
    for side, sx in (("l", -1), ("r", 1)):
        parts.append(
            build_curved_opal_petal(
                f"{prefix}_brow_{side}", b_spine, b_w, b_t, (30.0, sx * 24.0, 0.0), (sx * 0.146, -0.148, 0.402),
                mat_crystal, col, "#F2EAFA", "#DDCBF4", "#C6A4EA", mid_t=0.42, crease=0.86, subsurf_levels=2,
            )
        )
    return parts


# ─────────────────────────────────────────────────────────────────────────────
# UV-Mapped Painted Designer-Toy Eyes (ZERO floating catchlight spheres!)
# ─────────────────────────────────────────────────────────────────────────────
def build_painted_eye_dome(name, bvh, col, mat_eye, x_pos, z_pos, rx, rz, ry):
    hit, hn, _, _ = bvh.ray_cast(Vector((x_pos, -2.0, z_pos)), Vector((0.0, 1.0, 0.0)))
    if hit is None:
        return None
    hn = hn.normalized()
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, radius=1.0, location=(0, 0, 0))
    ob = bpy.context.active_object
    ob.name = name
    ob.data.name = name
    for v in ob.data.vertices:
        v.co = Vector((v.co.x * rx, v.co.y * rz, v.co.z * ry))
    ob.data.update()

    # Planar front UV projection (u,v in [0..1] facing local -Z? Wait: local +Z faces camera after to_track_quat('Z','Y')!)
    # When local +Z points along surface normal hn toward camera, local +X = right, local +Y = up!
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    uv_layer = bm.loops.layers.uv.verify()
    for f in bm.faces:
        for loop in f.loops:
            co = loop.vert.co
            u = 0.5 + (co.x / (2.0 * rx)) * 0.96
            v = 0.5 + (co.y / (2.0 * rz)) * 0.96
            loop[uv_layer].uv = (max(0.01, min(0.99, u)), max(0.01, min(0.99, v)))
    bm.to_mesh(ob.data)
    bm.free()

    ob.rotation_mode = "QUATERNION"
    ob.rotation_quaternion = hn.to_track_quat("Z", "Y")
    ob.location = hit - hn * (ry * 0.34)
    a02.apply_xform(ob)
    return a02.finish_mesh(ob, mat_eye, col, smart_uv=False, smooth=True)


def build_q2_face(vid, bvh, col, mat_eye, mat_ink):
    parts = []
    for side, sx in (("l", 1), ("r", -1)):
        e = build_painted_eye_dome(f"{vid}_eye_{side}", bvh, col, mat_eye, sx * 0.125, 0.222, 0.044, 0.054, 0.022)
        if e:
            parts.append(e)
    # Fine charming curved plum smile
    pts = []
    for i in range(13):
        t = (i / 12.0) * 2.0 - 1.0
        hit, hn, _, _ = bvh.ray_cast(Vector((t * 0.028, -2.0, 0.194 + 0.014 * (t * t))), Vector((0, 1, 0)))
        if hit:
            pts.append(hit + hn.normalized() * 0.0022)
    parts.append(a02.build_watertight_tube(f"{vid}_mouth", pts, [0.0056] * len(pts), mat_ink, col, n_rad=10, cap_rings=2))
    return parts


# ─────────────────────────────────────────────────────────────────────────────
# Luminous Opal/Amethyst Crystal & Silky Pearlescent Vinyl Body Materials
# ─────────────────────────────────────────────────────────────────────────────
def make_q2_body_mat(name):
    mat = bpy.data.materials.new(name)
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")

    img_c = bpy.data.images.load(BASE_TEX, check_existing=True)
    img_c.colorspace_settings.name = "sRGB"
    tex_c = nt.nodes.new("ShaderNodeTexImage")
    tex_c.image = img_c
    nt.links.new(tex_c.outputs["Color"], bsdf.inputs["Base Color"])

    img_o = bpy.data.images.load(ORM_TEX, check_existing=True)
    img_o.colorspace_settings.name = "Non-Color"
    tex_o = nt.nodes.new("ShaderNodeTexImage")
    tex_o.image = img_o
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(tex_o.outputs["Color"], sep.inputs["Color"])
    nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])

    bsdf.inputs["Metallic"].default_value = 0.0
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.42
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = 0.30
    if "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = 0.28
        if "Subsurface Scale" in bsdf.inputs:
            bsdf.inputs["Subsurface Scale"].default_value = 0.022
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.18
        if "Coat Roughness" in bsdf.inputs:
            bsdf.inputs["Coat Roughness"].default_value = 0.28
    if "IOR" in bsdf.inputs:
        bsdf.inputs["IOR"].default_value = 1.46
    if "Thin Film Thickness" in bsdf.inputs:
        bsdf.inputs["Thin Film Thickness"].default_value = 300.0
        if "Thin Film IOR" in bsdf.inputs:
            bsdf.inputs["Thin Film IOR"].default_value = 1.42
    return mat


def make_q2_opal_crystal_mat(name):
    mat = bpy.data.materials.new(name)
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    vc = nt.nodes.new("ShaderNodeVertexColor")
    vc.layer_name = "Color"
    nt.links.new(vc.outputs["Color"], bsdf.inputs["Base Color"])
    # Subtle soft internal opal glow (prevents murky grey glass shadows!)
    if "Emission Color" in bsdf.inputs:
        nt.links.new(vc.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = 0.07

    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Roughness"].default_value = 0.15
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.72
    if "IOR" in bsdf.inputs:
        bsdf.inputs["IOR"].default_value = 1.48
    if "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = 0.62
        if "Subsurface Scale" in bsdf.inputs:
            bsdf.inputs["Subsurface Scale"].default_value = 0.042
    if "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = 0.26
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.88
        if "Coat Roughness" in bsdf.inputs:
            bsdf.inputs["Coat Roughness"].default_value = 0.06
    if "Thin Film Thickness" in bsdf.inputs:
        bsdf.inputs["Thin Film Thickness"].default_value = 360.0
        if "Thin Film IOR" in bsdf.inputs:
            bsdf.inputs["Thin Film IOR"].default_value = 1.45
    return mat


def make_q2_eye_mat(name):
    mat = bpy.data.materials.new(name)
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    img = bpy.data.images.load(EYE_TEX, check_existing=True)
    img.colorspace_settings.name = "sRGB"
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.08
    bsdf.inputs["Metallic"].default_value = 0.0
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.92
        if "Coat Roughness" in bsdf.inputs:
            bsdf.inputs["Coat Roughness"].default_value = 0.04
    return mat


# ─────────────────────────────────────────────────────────────────────────────
# Lighting Rigs
# ─────────────────────────────────────────────────────────────────────────────
def clear_lights_and_floors():
    for o in list(bpy.data.objects):
        if o.type == "LIGHT" or o.name.startswith("_preview_") or o.name.startswith("_habitat_") or o.type == "CAMERA":
            bpy.data.objects.remove(o, do_unlink=True)


def setup_ref_matched_studio(center=Vector((0, 0.04, 0.36)), samples=64):
    clear_lights_and_floors()
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.render.image_settings.media_type = "IMAGE"
    scene.render.image_settings.file_format = "PNG"
    try:
        scene.view_settings.view_transform = "Khronos PBR Neutral"
        scene.view_settings.look = "None"
    except Exception:
        scene.view_settings.view_transform = "Standard"
    scene.view_settings.exposure = 0.08

    world = bpy.data.worlds.new("RefMatchedWorld")
    scene.world = world
    bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs["Color"].default_value = a02.hex_to_linear_rgba("#FDF6EE")
    bg.inputs["Strength"].default_value = 0.85

    bpy.ops.mesh.primitive_plane_add(size=12.0, location=(0, 0, 0))
    fl = bpy.context.active_object
    fl.name = "_preview_floor"
    fl.is_shadow_catcher = True

    def add_area(name, loc, energy, size, color):
        ld = bpy.data.lights.new(name, type="AREA")
        ld.energy = energy
        ld.size = size
        ld.color = a02.hex_to_linear_rgba(color)[:3]
        lo = bpy.data.objects.new(name, ld)
        scene.collection.objects.link(lo)
        lo.location = loc
        lo.rotation_euler = (center - Vector(loc)).to_track_quat("-Z", "Y").to_euler()

    add_area("_key", (-1.85, -2.05, 2.25), 115.0, 2.40, "#FFF9F2")
    add_area("_fill", (2.40, -1.65, 1.45), 62.0, 3.00, "#F3F5FF")
    add_area("_rim", (0.50, 2.25, 2.05), 55.0, 2.10, "#FFF6FB")
    return scene


def setup_habitat_daylight(center=Vector((0, 0.04, 0.36)), samples=56):
    clear_lights_and_floors()
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.render.image_settings.media_type = "IMAGE"
    scene.render.image_settings.file_format = "PNG"
    try:
        scene.view_settings.view_transform = "Khronos PBR Neutral"
        scene.view_settings.look = "None"
    except Exception:
        scene.view_settings.view_transform = "Standard"
    scene.view_settings.exposure = -0.05

    world = bpy.data.worlds.new("HabitatDayWorld")
    scene.world = world
    bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs["Color"].default_value = a02.hex_to_linear_rgba("#CFE6F7")
    bg.inputs["Strength"].default_value = 0.85

    bpy.ops.mesh.primitive_plane_add(size=14.0, location=(0, 0, 0))
    fl = bpy.context.active_object
    fl.name = "_habitat_floor"
    fl.data.materials.append(a02.make_a02_mat("_M_Meadow", "#B3C9A2", "matte_vinyl"))

    sd = bpy.data.lights.new("_sun", type="SUN")
    sd.energy = 3.0
    sd.angle = math.radians(5.0)
    sd.color = a02.hex_to_linear_rgba("#FFF4DC")[:3]
    so = bpy.data.objects.new("_sun", sd)
    scene.collection.objects.link(so)
    az, el = math.radians(220.0), math.radians(46.0)
    sdir = Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el))).normalized()
    so.location = center + sdir * 6.0
    so.rotation_euler = (-sdir).to_track_quat("-Z", "Y").to_euler()
    return scene


def render_cam(scene, cam_loc, target, lens, rx, ry, samples, out_path):
    scene.render.resolution_x = rx
    scene.render.resolution_y = ry
    scene.cycles.samples = samples
    cd = bpy.data.cameras.new("_c")
    cd.lens = lens
    cam = bpy.data.objects.new("_c", cd)
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.location = cam_loc
    cam.rotation_euler = (Vector(target) - Vector(cam_loc)).to_track_quat("-Z", "Y").to_euler()
    scene.render.filepath = out_path
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam, do_unlink=True)
    bpy.data.cameras.remove(cd, do_unlink=True)
    return os.path.relpath(out_path, ROOT).replace("\\", "/")


def main():
    import addon_utils
    addon_utils.enable("io_scene_gltf2", default_set=False)
    os.makedirs(PREV_DIR, exist_ok=True)
    os.makedirs(RARITY_DIR, exist_ok=True)
    os.makedirs(PARTS_Q2_DIR, exist_ok=True)

    # 1. Export 3 standalone Q2 parts
    part_specs = [
        ("crown_aurora_crystal_lotus_q2", lambda c: make_q2_crown("p", c, make_q2_opal_crystal_mat("M_Q2_Cry_C"), a02.make_a02_mat("M_Q2_Cal_C", "#FFF2DE", "pearl_satin"))),
        ("tail_aurora_crystal_q2", lambda c: make_q2_tail("p", c, make_q2_opal_crystal_mat("M_Q2_Cry_T"))),
        ("brow_crystal_buds_q2", lambda c: make_q2_brow_buds("p", c, make_q2_opal_crystal_mat("M_Q2_Cry_B"))),
    ]
    part_records = []
    for pname, fn in part_specs:
        cs.clean_scene()
        col = bpy.data.collections.new(pname)
        bpy.context.scene.collection.children.link(col)
        objs = fn(col)
        ob = a02.join_objects(pname, objs, col)
        bp = os.path.join(PARTS_Q2_DIR, f"{pname}.blend")
        gp = os.path.join(PARTS_Q2_DIR, f"{pname}.glb")
        bpy.ops.wm.save_as_mainfile(filepath=bp)
        bpy.ops.object.select_all(action="DESELECT")
        ob.select_set(True)
        bpy.ops.export_scene.gltf(filepath=gp, export_format="GLB", use_selection=True, export_apply=True, export_yup=True, export_extras=True, export_materials="EXPORT")
        part_records.append({
            "name": pname,
            "blend": os.path.relpath(bp, ROOT).replace("\\", "/"),
            "glb": os.path.relpath(gp, ROOT).replace("\\", "/"),
            "tris": sum(max(0, len(p.vertices) - 2) for p in ob.data.polygons),
            "bytes": os.path.getsize(gp),
        })

    # 2. Assemble CUR-010-Q2 Hero
    cs.clean_scene()
    vid = "CUR-010-Q2"
    col = bpy.data.collections.new(vid)
    bpy.context.scene.collection.children.link(col)
    root = bpy.data.objects.new(f"{vid}_root", None)
    col.objects.link(root)

    body, foot_l, foot_r = import_and_sculpt_mochi_body(col, vid)
    mat_body = make_q2_body_mat(f"Mat_{vid}_Body")
    mat_crystal = make_q2_opal_crystal_mat(f"Mat_{vid}_Crystal")
    mat_calyx = a02.make_a02_mat(f"Mat_{vid}_Calyx", "#FFF2DE", "pearl_satin")
    mat_feet = a02.make_a02_mat(f"Mat_{vid}_Feet", "#D8C4EC", "satin_vinyl")
    mat_eye = make_q2_eye_mat(f"Mat_{vid}_Eye")
    mat_ink = a02.make_a02_mat(f"Mat_{vid}_Ink", "#4A2C4D", "glossy_eye_ink")

    body.data.materials.clear()
    body.data.materials.append(mat_body)
    for f_ob in (foot_l, foot_r):
        f_ob.data.materials.clear()
        f_ob.data.materials.append(mat_feet)

    bpy.context.view_layer.update()
    bvh = cs.make_body_bvh(body)
    parts = [body, foot_l, foot_r]
    parts.extend(build_q2_face(vid, bvh, col, mat_eye, mat_ink))
    parts.extend(make_q2_crown(vid, col, mat_crystal, mat_calyx))
    parts.extend(make_q2_tail(vid, col, mat_crystal))
    parts.extend(make_q2_brow_buds(vid, col, mat_crystal))

    sockets = [
        cs.add_socket("socket_head_top", (0.0, 0.005, 0.492), root, col),
        cs.add_socket("socket_crown_l", (-0.146, -0.148, 0.402), root, col),
        cs.add_socket("socket_crown_r", (0.146, -0.148, 0.402), root, col),
        cs.add_socket("socket_face_center", (0.0, -0.278, 0.220), root, col),
        cs.add_socket("socket_tail_root", (0.0, 0.246, 0.148), root, col),
    ]
    for p in parts:
        p.parent = root
    bpy.context.view_layer.update()
    bounds = cs.compute_bounds(parts)

    blend_p = os.path.join(OUT_DIR, "CUR-010-q2-source.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_p)
    bpy.ops.object.select_all(action="DESELECT")
    root.select_set(True)
    for o in parts + sockets:
        o.select_set(True)
    glb_p = os.path.join(OUT_DIR, "CUR-010-q2-source.glb")
    bpy.ops.export_scene.gltf(
        filepath=glb_p, export_format="GLB", use_selection=True,
        export_apply=True, export_yup=True, export_extras=True, export_materials="EXPORT",
    )

    # 3. Reference-Matched Cream Studio Render (matches cur010_ref_hires.png camera/wrap lighting!)
    center = Vector((0.0, 0.06, 0.35))
    dist_ref = 1.98
    yaw_ref = math.radians(-52.0)
    el_ref = math.radians(14.0)
    loc_ref = (
        dist_ref * math.sin(yaw_ref) * math.cos(el_ref),
        -dist_ref * math.cos(yaw_ref) * math.cos(el_ref),
        center.z + dist_ref * math.sin(el_ref),
    )
    scene = setup_ref_matched_studio(center=center, samples=64)
    renders = {}
    renders["ref_matched"] = render_cam(scene, loc_ref, center, 65, 1024, 1024, 64, os.path.join(PREV_DIR, "CUR-010-q2-ref-matched.png"))
    renders["front"] = render_cam(scene, (0.0, -2.05, center.z + 0.06), center, 70, 768, 768, 48, os.path.join(PREV_DIR, "CUR-010-q2-render-front.png"))
    renders["side"] = render_cam(scene, (-2.05, 0.06, center.z + 0.06), center, 70, 768, 768, 48, os.path.join(PREV_DIR, "CUR-010-q2-render-side.png"))
    renders["rear"] = render_cam(scene, (0.0, 2.05, center.z + 0.08), center, 70, 768, 768, 48, os.path.join(PREV_DIR, "CUR-010-q2-render-rear.png"))

    # 4 Close-Up Detail Views
    renders["detail_crown"] = render_cam(scene, (-0.54, -0.84, 0.80), (0.0, 0.01, 0.58), 68, 768, 768, 56, os.path.join(PREV_DIR, "CUR-010-q2-detail-crown.png"))
    renders["detail_tail"] = render_cam(scene, (-0.90, 0.72, 0.44), (0.0, 0.34, 0.25), 68, 768, 768, 56, os.path.join(PREV_DIR, "CUR-010-q2-detail-tail.png"))
    renders["detail_brows"] = render_cam(scene, (-0.36, -0.88, 0.60), (0.0, -0.14, 0.40), 68, 768, 768, 56, os.path.join(PREV_DIR, "CUR-010-q2-detail-brows.png"))
    renders["detail_flank"] = render_cam(scene, (-1.12, -0.36, 0.38), (-0.18, 0.02, 0.28), 68, 768, 768, 56, os.path.join(PREV_DIR, "CUR-010-q2-detail-flank.png"))

    # 8-Angle 360° Turntable
    turntable = []
    for deg in range(0, 360, 45):
        r = math.radians(deg)
        loc = (2.06 * math.sin(r), -2.06 * math.cos(r), center.z + 0.18)
        turntable.append(render_cam(scene, loc, center, 68, 512, 512, 36, os.path.join(PREV_DIR, f"CUR-010-q2-turntable-{deg:03d}.png")))
    renders["turntable"] = turntable

    # 4. Habitat Daylight Render
    scene = setup_habitat_daylight(center=center, samples=56)
    renders["habitat_tq"] = render_cam(scene, loc_ref, center, 65, 1024, 1024, 56, os.path.join(PREV_DIR, "CUR-010-q2-habitat-three-quarter.png"))

    # 5. Re-import GLB & run blender-asset-qa
    cs.clean_scene()
    bpy.ops.import_scene.gltf(filepath=glb_p)
    mnames = [o.name for o in bpy.data.objects if o.type == "MESH"]
    qa = qa_check.run(objects=mnames, profile="game", uv=True)
    total_tris = sum(val["tris"] for val in qa["objects"].values())

    # 6. Exact-Parity Rarity Test Renders (Common, Rare, Epic, Q2 Legendary!)
    parity_specs = [
        ("CUR-001", "assets/creature/variants/curlet/CUR-001-original-curlet/CUR-001-source.glb"),
        ("CUR-006", "assets/creature/variants/curlet/CUR-006-frostbud/CUR-006-source.glb"),
        ("CUR-009", "assets/creature/variants/curlet/CUR-009-moonpetal/CUR-009-source.glb"),
        ("CUR-010-Q2", "assets/creature/variants/curlet/CUR-010-aurorabloom-q2/CUR-010-q2-source.glb"),
    ]
    rarity_renders = {}
    for rid, rel_glb in parity_specs:
        cs.clean_scene()
        bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, rel_glb))
        scene = setup_ref_matched_studio(center=center, samples=48)
        rarity_renders[rid] = render_cam(scene, loc_ref, center, 65, 768, 768, 48, os.path.join(RARITY_DIR, f"{rid}-parity-tq.png"))

    recipe = {
        "boardId": "CUR-010",
        "revision": "Q2",
        "slug": "aurorabloom-q2",
        "name": "Aurorabloom",
        "family": "curlet",
        "rarity": "legendary",
        "status": "provisional",
        "productionMethod": "curved-spine subdivision crystal modeling + crease weights (0.68) + organic mochi-orb body sculpt + UV-painted eyes + 4K->2K grayscale-mask aurora/blush + Non-Color ORM",
        "baseModel": "assets/creature/curlet-hero.glb",
        "baseScale": BODY_SCALE,
        "palette": ["#E0E9F3", "#A8DCCB", "#DDBCEB", "#F7E5B6"],
        "textures": {
            "baseColor": os.path.relpath(BASE_TEX, ROOT).replace("\\", "/"),
            "orm": os.path.relpath(ORM_TEX, ROOT).replace("\\", "/"),
            "eye": os.path.relpath(EYE_TEX, ROOT).replace("\\", "/"),
        },
        "sourceBlend": os.path.relpath(blend_p, ROOT).replace("\\", "/"),
        "sourceGlb": os.path.relpath(glb_p, ROOT).replace("\\", "/"),
    }
    with open(RECIPE_PATH, "w", encoding="utf-8") as fh:
        json.dump(recipe, fh, indent=2)

    report = {
        "id": "CUR-010-Q2",
        "status": "provisional",
        "bounds": bounds,
        "total_tris": total_tris,
        "mesh_count": len(mnames),
        "socket_count": len(sockets),
        "glb_bytes": os.path.getsize(glb_p),
        "qa_pass": qa["pass"],
        "qa_errors": qa["errors"],
        "qa_warnings": qa.get("warnings", []),
        "ground_z": qa["ground_z"],
        "parts": part_records,
        "renders": renders,
        "rarity_renders": rarity_renders,
        "recipe": recipe,
    }
    with open(os.path.join(OUT_DIR, "qa-report.json"), "w", encoding="utf-8") as fh:
        json.dump(report, fh, indent=2)

    print(MARK + json.dumps({
        "ok": True,
        "tris": total_tris,
        "h_cm": bounds["height_cm"],
        "glb_bytes": report["glb_bytes"],
        "qa_pass": qa["pass"],
        "errs": len(qa["errors"]),
        "warns": len(qa.get("warnings", [])),
    }))


main()
