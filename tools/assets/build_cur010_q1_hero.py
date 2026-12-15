"""Dioramates A02-Q1 — Hero Benchmark Builder: CUR-010 Aurorabloom Q1 Candidate (Blender 5.3.0).

Reuses the immutable frozen A01 anchor assets/creature/curlet-hero.glb at scale 0.72 (1 u = 1 m).
Preserves the existing CUR-010-aurorabloom/ candidate untouched; writes a separate revision:
  - assets/creature/parts/curlet/q1/{crown_aurora_crystal_lotus_q1,tail_aurora_crystal_q1,brow_crystal_buds_q1}.{blend,glb}
  - assets/creature/variants/curlet/CUR-010-aurorabloom-q1/CUR-010-q1-source.{blend,glb}
  - assets/creature/appearance-recipes/curlet/CUR-010-q1.json
  - Full Cycles studio renders, habitat-like daylight renders, 4 close-up details,
    8-angle 360-deg turntable, and exact-parity rarity test renders (CUR-001, CUR-006, CUR-009, CUR-010-q1).

Run headless:
  python .claude/skills/blender-core/scripts/run_in_blender.py tools/assets/build_cur010_q1_hero.py
"""
import json
import math
import os
import sys

import bmesh
import bpy
from mathutils import Euler, Vector

SCRIPT = next(
    (a for a in sys.argv if a.endswith("build_cur010_q1_hero.py")),
    os.path.join(os.getcwd(), "tools", "assets", "build_cur010_q1_hero.py"),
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
TEX_DIR = os.path.join(ROOT, "assets", "creature", "materials", "textures", "curlet", "q1")
BASE_TEX = os.path.join(TEX_DIR, "T_Curlet_CUR-010-Q1_BaseColor.png")
ORM_TEX = os.path.join(TEX_DIR, "T_Curlet_CUR-010-Q1_ORM.png")

PARTS_Q1_DIR = os.path.join(ROOT, "assets", "creature", "parts", "curlet", "q1")
OUT_DIR = os.path.join(ROOT, "assets", "creature", "variants", "curlet", "CUR-010-aurorabloom-q1")
PREV_DIR = os.path.join(OUT_DIR, "previews")
RARITY_DIR = os.path.join(OUT_DIR, "rarity-test")
RECIPE_PATH = os.path.join(ROOT, "assets", "creature", "appearance-recipes", "curlet", "CUR-010-q1.json")

MARK = "@@JSON@@"
BODY_SCALE = 0.72
BODY_Z_LIFT = 0.024


# ─────────────────────────────────────────────────────────────────────────────
# Multi-stop Vertex Color Gradient
# ─────────────────────────────────────────────────────────────────────────────
def paint_tristop_vcol(ob, hex_bot, hex_mid, hex_top, mid_t=0.52, axis="Z"):
    me = ob.data
    if "Color" not in me.color_attributes:
        me.color_attributes.new(name="Color", type="BYTE_COLOR", domain="CORNER")
    ca = me.color_attributes["Color"]
    coords = [v.co.z if axis == "Z" else (v.co.y if axis == "Y" else v.co.x) for v in me.vertices]
    cmin, cmax = min(coords), max(coords)
    dc = max(1e-5, cmax - cmin)
    cb = a02.hex_to_linear_rgba(hex_bot)
    cm = a02.hex_to_linear_rgba(hex_mid)
    ct = a02.hex_to_linear_rgba(hex_top)
    for poly in me.polygons:
        for li in poly.loop_indices:
            vi = me.loops[li].vertex_index
            t = max(0.0, min(1.0, (coords[vi] - cmin) / dc))
            if t <= mid_t:
                k = t / max(1e-5, mid_t)
                col = tuple(cb[i] + (cm[i] - cb[i]) * k for i in range(4))
            else:
                k = (t - mid_t) / max(1e-5, 1.0 - mid_t)
                col = tuple(cm[i] + (ct[i] - cm[i]) * k for i in range(4))
            ca.data[li].color = col
    me.update()


# ─────────────────────────────────────────────────────────────────────────────
# Bespoke 8-Facet Jewel-Cut Lotus Crystal Blade (sharp planes, micro-bevel)
# ─────────────────────────────────────────────────────────────────────────────
def build_gem_cut_lotus_blade(name, base_loc, height, width, thick, rot_deg, mat, col, hex_bot, hex_mid, hex_top, mid_t=0.52):
    bm = bmesh.new()
    # Profile: (normalized z, width factor, thickness factor)
    # 8-facet diamond-lotus cross-section with crisp front/back central ridges
    rows = [
        (0.00, 0.24, 0.44),
        (0.24, 0.72, 0.86),
        (0.56, 1.00, 1.00),
        (0.70, 0.82, 0.78),
        (0.88, 0.40, 0.42),
    ]
    rings = []
    for t, wx, ty in rows:
        hw = width * 0.5 * wx
        ht = thick * 0.5 * ty
        z = t * height
        # 8-point jewel-cut ring: front ridge, front-right bevel, right edge, back-right, back ridge, back-left, left edge, front-left
        rings.append([
            bm.verts.new(Vector((0.0, -ht, z))),
            bm.verts.new(Vector((hw * 0.58, -ht * 0.56, z))),
            bm.verts.new(Vector((hw, 0.0, z))),
            bm.verts.new(Vector((hw * 0.58, ht * 0.56, z))),
            bm.verts.new(Vector((0.0, ht, z))),
            bm.verts.new(Vector((-hw * 0.58, ht * 0.56, z))),
            bm.verts.new(Vector((-hw, 0.0, z))),
            bm.verts.new(Vector((-hw * 0.58, -ht * 0.56, z))),
        ])
    n = 8
    for a, b in zip(rings[:-1], rings[1:]):
        for j in range(n):
            jn = (j + 1) % n
            bm.faces.new((a[j], a[jn], b[jn], b[j]))
    bot = bm.verts.new(Vector((0.0, 0.0, -thick * 0.22)))
    top = bm.verts.new(Vector((0.0, 0.0, height)))
    for j in range(n):
        jn = (j + 1) % n
        bm.faces.new((bot, rings[0][jn], rings[0][j]))
        bm.faces.new((rings[-1][j], rings[-1][jn], top))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()

    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    bev = ob.modifiers.new("Bevel", "BEVEL")
    bev.width = min(width, thick) * 0.032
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
    bmesh.ops.remove_doubles(bm2, verts=bm2.verts, dist=0.0006)
    bmesh.ops.dissolve_degenerate(bm2, dist=0.0004, edges=bm2.edges)
    bmesh.ops.recalc_face_normals(bm2, faces=bm2.faces)
    bm2.to_mesh(ob.data)
    bm2.free()

    paint_tristop_vcol(ob, hex_bot, hex_mid, hex_top, mid_t=mid_t, axis="Z")
    ob.rotation_euler = Euler([math.radians(a) for a in rot_deg], "XYZ")
    ob.location = base_loc
    a02.apply_xform(ob)
    return a02.finish_mesh(ob, mat, col, smart_uv=True, smooth=False)


# ─────────────────────────────────────────────────────────────────────────────
# Differentiated Hero Materials (Body vs Refractive Crystal vs Calyx vs Face)
# ─────────────────────────────────────────────────────────────────────────────
def make_q1_body_mat(name):
    mat = bpy.data.materials.new(name)
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")

    # sRGB BaseColor texture (ZERO baked lighting)
    img_c = bpy.data.images.load(BASE_TEX, check_existing=True)
    img_c.colorspace_settings.name = "sRGB"
    tex_c = nt.nodes.new("ShaderNodeTexImage")
    tex_c.image = img_c
    nt.links.new(tex_c.outputs["Color"], bsdf.inputs["Base Color"])

    # Non-Color glTF ORM texture (G channel -> Roughness variation!)
    img_o = bpy.data.images.load(ORM_TEX, check_existing=True)
    img_o.colorspace_settings.name = "Non-Color"
    tex_o = nt.nodes.new("ShaderNodeTexImage")
    tex_o.image = img_o
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(tex_o.outputs["Color"], sep.inputs["Color"])
    nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])

    bsdf.inputs["Metallic"].default_value = 0.0
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.56
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = 0.22
    if "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = 0.14
        if "Subsurface Scale" in bsdf.inputs:
            bsdf.inputs["Subsurface Scale"].default_value = 0.016
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.36
        if "Coat Roughness" in bsdf.inputs:
            bsdf.inputs["Coat Roughness"].default_value = 0.18
    if "IOR" in bsdf.inputs:
        bsdf.inputs["IOR"].default_value = 1.46
    if "Thin Film Thickness" in bsdf.inputs:
        bsdf.inputs["Thin Film Thickness"].default_value = 340.0
        if "Thin Film IOR" in bsdf.inputs:
            bsdf.inputs["Thin Film IOR"].default_value = 1.42
    return mat


def make_q1_crystal_mat(name):
    mat = bpy.data.materials.new(name)
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    vc = nt.nodes.new("ShaderNodeVertexColor")
    vc.layer_name = "Color"
    nt.links.new(vc.outputs["Color"], bsdf.inputs["Base Color"])

    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Roughness"].default_value = 0.08
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.78
    if "IOR" in bsdf.inputs:
        bsdf.inputs["IOR"].default_value = 1.48
    if "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = 0.66
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.90
        if "Coat Roughness" in bsdf.inputs:
            bsdf.inputs["Coat Roughness"].default_value = 0.05
    if "Thin Film Thickness" in bsdf.inputs:
        bsdf.inputs["Thin Film Thickness"].default_value = 480.0
        if "Thin Film IOR" in bsdf.inputs:
            bsdf.inputs["Thin Film IOR"].default_value = 1.46
    # Blender 5.3 crystal dispersion!
    if "Transmission Dispersion Scale" in bsdf.inputs:
        bsdf.inputs["Transmission Dispersion Scale"].default_value = 0.08
    if "Transmission Dispersion Abbe Number" in bsdf.inputs:
        bsdf.inputs["Transmission Dispersion Abbe Number"].default_value = 55.0
    return mat


# ─────────────────────────────────────────────────────────────────────────────
# Hero Anatomy Builders (Exact Reference Match)
# ─────────────────────────────────────────────────────────────────────────────
def make_q1_crown(prefix, col, mat_crystal, mat_calyx):
    parts = [
        # Center tall crystal-lotus petal
        build_gem_cut_lotus_blade(
            f"{prefix}_lotus_c", (0.0, 0.012, 0.502), 0.258, 0.168, 0.088,
            (0.0, 0.0, 0.0), mat_crystal, col,
            "#F7EED8", "#D2EDF6", "#C4A6E8", mid_t=0.45,
        ),
        # Left & Right wing petals (6 mm Y stagger prevents any coplanar overlap!)
        build_gem_cut_lotus_blade(
            f"{prefix}_lotus_l", (-0.024, 0.018, 0.496), 0.222, 0.156, 0.078,
            (4.0, -48.0, 0.0), mat_crystal, col,
            "#B6E4E2", "#CFE4F7", "#C4A6E8", mid_t=0.48,
        ),
        build_gem_cut_lotus_blade(
            f"{prefix}_lotus_r", (0.024, 0.018, 0.496), 0.222, 0.156, 0.078,
            (4.0, 48.0, 0.0), mat_crystal, col,
            "#B6E4E2", "#CFE4F7", "#C4A6E8", mid_t=0.48,
        ),
        # Luminous soft pearl-cream calyx core anchoring petals into head dome
        a02.build_uv_blob(f"{prefix}_calyx", (0.0, 0.014, 0.506), (0.048, 0.036, 0.040), (0, 0, 0), mat_calyx, col, segs=(14, 10)),
    ]
    return parts


def make_q1_tail(prefix, col, mat_crystal):
    # CRITICAL FIX: Negative X rotation (-52 deg) tilts +Z BACKWARD toward +Y and UPWARD toward +Z!
    # Unburied on rear centerline, symmetrical, prominent on left silhouette in 3/4 view!
    return [
        build_gem_cut_lotus_blade(
            f"{prefix}_tail_crystal", (0.0, 0.248, 0.162), 0.285, 0.168, 0.096,
            (-58.0, 0.0, 0.0), mat_crystal, col,
            "#A8DCCB", "#CFE7F5", "#C4A6E8", mid_t=0.46,
        )
    ]


def make_q1_brow_buds(prefix, col, mat_crystal):
    parts = []
    for side, sx in (("l", -1), ("r", 1)):
        parts.append(
            build_gem_cut_lotus_blade(
                f"{prefix}_brow_{side}", (sx * 0.120, -0.142, 0.436), 0.094, 0.064, 0.056,
                (28.0, sx * 24.0, 0.0), mat_crystal, col,
                "#F4EEFA", "#E2D2F5", "#C6A6EA", mid_t=0.45,
            )
        )
    return parts


def import_curlet_base(col, prefix):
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

    body.name = f"{prefix}_body"
    body.data.name = f"{prefix}_body"
    body_min_z = min(v.co.z for v in body.data.vertices)
    body.location.z = BODY_Z_LIFT - body_min_z
    a02.apply_xform(body)
    a02.apply_spherical_body_uv(body)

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
        a02.apply_xform(f_ob)
    return body, foot_l, foot_r


def build_q1_face(vid, bvh, col, mat_ink, mat_w, mat_lav_hl, mat_chk):
    parts = []
    # Soft plum-brown glossy eyes matching Curlet reference
    for side, sx in (("l", 1), ("r", -1)):
        hit, hn, _, _ = bvh.ray_cast(Vector((sx * 0.120, -2.0, 0.258)), Vector((0, 1, 0)))
        if hit is None:
            continue
        hn = hn.normalized()
        eye = a02.build_uv_blob(f"{vid}_eye_{side}", (0, 0, 0), (0.036, 0.045, 0.022), (0, 0, 0), mat_ink, col, segs=(20, 14))
        eye.rotation_mode = "QUATERNION"
        eye.rotation_quaternion = hn.to_track_quat("Z", "Y")
        eye.location = hit - hn * 0.008
        a02.apply_xform(eye)
        parts.append(eye)
        tr = Vector((0, 0, 1)).cross(hn).normalized()
        tu = hn.cross(tr).normalized()
        parts.append(a02.build_uv_blob(f"{vid}_hl1_{side}", hit + hn * 0.0125 - tr * 0.009 + tu * 0.012, (0.010, 0.010, 0.005), (0, 0, 0), mat_w, col, segs=(10, 8)))
        parts.append(a02.build_uv_blob(f"{vid}_hl2_{side}", hit + hn * 0.0120 + tr * 0.009 - tu * 0.010, (0.0052, 0.0052, 0.0034), (0, 0, 0), mat_lav_hl, col, segs=(8, 6)))
        parts.append(cs.build_surface_cheek(f"{vid}_cheek_{side}", bvh, sx * 0.188, 0.205, 0.042, 0.0042, col, mat_chk, aspect_y=0.62))

    # Fine delicate curved smile
    pts = []
    for i in range(13):
        t = (i / 12.0) * 2.0 - 1.0
        hit, hn, _, _ = bvh.ray_cast(Vector((t * 0.032, -2.0, 0.232 + 0.016 * (t * t))), Vector((0, 1, 0)))
        if hit:
            pts.append(hit + hn.normalized() * 0.0022)
    parts.append(a02.build_watertight_tube(f"{vid}_mouth", pts, [0.0056] * len(pts), mat_ink, col, n_rad=10, cap_rings=2))
    return parts


# ─────────────────────────────────────────────────────────────────────────────
# Lighting Rigs: Studio (Neutral) + Habitat Daylight (content/environment.json)
# ─────────────────────────────────────────────────────────────────────────────
def setup_habitat_daylight(center=Vector((0, 0, 0.37)), samples=56):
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
    scene.view_settings.exposure = -0.10

    world = bpy.data.worlds.new("HabitatDayWorld")
    scene.world = world
    bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs["Color"].default_value = a02.hex_to_linear_rgba("#CFE6F7")
    bg.inputs["Strength"].default_value = 0.82

    # Soft sage-meadow ground plane (reflects warm-green bounce under belly!)
    bpy.ops.mesh.primitive_plane_add(size=14.0, location=(0, 0, 0))
    floor = bpy.context.active_object
    floor.name = "_habitat_floor"
    m_fl = a02.make_a02_mat("_M_Meadow", "#B3C9A2", "matte_vinyl")
    floor.data.materials.append(m_fl)

    # Morning/Noon sun matching content/environment.json (az=220, el=46 deg)
    sd = bpy.data.lights.new("_sun", type="SUN")
    sd.energy = 3.2
    sd.angle = math.radians(4.5)
    sd.color = a02.hex_to_linear_rgba("#FFF4DC")[:3]
    so = bpy.data.objects.new("_sun", sd)
    scene.collection.objects.link(so)
    az, el = math.radians(220.0), math.radians(46.0)
    sun_dir = Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el))).normalized()
    so.location = center + sun_dir * 6.0
    so.rotation_euler = (-sun_dir).to_track_quat("-Z", "Y").to_euler()
    return scene


def clear_lights_and_floors():
    for o in list(bpy.data.objects):
        if o.type == "LIGHT" or o.name.startswith("_preview_") or o.name.startswith("_habitat_") or o.type == "CAMERA":
            bpy.data.objects.remove(o, do_unlink=True)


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
    os.makedirs(PARTS_Q1_DIR, exist_ok=True)

    # 1. Export 3 standalone Q1 modular parts
    part_specs = [
        ("crown_aurora_crystal_lotus_q1", lambda c: make_q1_crown("p", c, make_q1_crystal_mat("M_Q1_Cry_C"), a02.make_a02_mat("M_Q1_Cal_C", "#F8F0E0", "pearl_satin"))),
        ("tail_aurora_crystal_q1", lambda c: make_q1_tail("p", c, make_q1_crystal_mat("M_Q1_Cry_T"))),
        ("brow_crystal_buds_q1", lambda c: make_q1_brow_buds("p", c, make_q1_crystal_mat("M_Q1_Cry_B"))),
    ]
    part_records = []
    for pname, fn in part_specs:
        cs.clean_scene()
        col = bpy.data.collections.new(pname)
        bpy.context.scene.collection.children.link(col)
        objs = fn(col)
        ob = a02.join_objects(pname, objs, col)
        bp = os.path.join(PARTS_Q1_DIR, f"{pname}.blend")
        gp = os.path.join(PARTS_Q1_DIR, f"{pname}.glb")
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

    # 2. Assemble CUR-010-q1 Hero
    cs.clean_scene()
    vid = "CUR-010-Q1"
    col = bpy.data.collections.new(vid)
    bpy.context.scene.collection.children.link(col)
    root = bpy.data.objects.new(f"{vid}_root", None)
    col.objects.link(root)

    body, foot_l, foot_r = import_curlet_base(col, vid)
    mat_body = make_q1_body_mat(f"Mat_{vid}_Body")
    mat_crystal = make_q1_crystal_mat(f"Mat_{vid}_Crystal")
    mat_calyx = a02.make_a02_mat(f"Mat_{vid}_Calyx", "#F8F0E0", "pearl_satin")
    mat_feet = a02.make_a02_mat(f"Mat_{vid}_Feet", "#D6C2EB", "pearl_satin")
    mat_chk = a02.make_a02_mat(f"Mat_{vid}_Cheek", "#F1B6C8", "matte_vinyl")
    mat_ink = a02.make_a02_mat(f"Mat_{vid}_Ink", "#4B3048", "glossy_eye_ink")
    mat_w = a02.make_a02_mat(f"Mat_{vid}_White", "#FFFFFF", "eye_catchlight")
    mat_lav_hl = a02.make_a02_mat(f"Mat_{vid}_LavHL", "#E8DCF7", "eye_catchlight")

    body.data.materials.clear()
    body.data.materials.append(mat_body)
    for f_ob in (foot_l, foot_r):
        f_ob.data.materials.clear()
        f_ob.data.materials.append(mat_feet)

    bpy.context.view_layer.update()
    bvh = cs.make_body_bvh(body)
    parts = [body, foot_l, foot_r]
    parts.extend(build_q1_face(vid, bvh, col, mat_ink, mat_w, mat_lav_hl, mat_chk))
    parts.extend(make_q1_crown(vid, col, mat_crystal, mat_calyx))
    parts.extend(make_q1_tail(vid, col, mat_crystal))
    parts.extend(make_q1_brow_buds(vid, col, mat_crystal))

    sockets = [
        cs.add_socket("socket_head_top", (0.0, 0.012, 0.502), root, col),
        cs.add_socket("socket_crown_l", (-0.120, -0.142, 0.436), root, col),
        cs.add_socket("socket_crown_r", (0.120, -0.142, 0.436), root, col),
        cs.add_socket("socket_face_center", (0.0, -0.278, 0.250), root, col),
        cs.add_socket("socket_tail_root", (0.0, 0.248, 0.162), root, col),
    ]
    for p in parts:
        p.parent = root
    bpy.context.view_layer.update()
    bounds = cs.compute_bounds(parts)

    blend_p = os.path.join(OUT_DIR, "CUR-010-q1-source.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_p)
    bpy.ops.object.select_all(action="DESELECT")
    root.select_set(True)
    for o in parts + sockets:
        o.select_set(True)
    glb_p = os.path.join(OUT_DIR, "CUR-010-q1-source.glb")
    bpy.ops.export_scene.gltf(
        filepath=glb_p, export_format="GLB", use_selection=True,
        export_apply=True, export_yup=True, export_extras=True, export_materials="EXPORT",
    )

    # 3. Studio Renders (1024px) + Details (768px) + 8-Angle Turntable (512px)
    center = Vector((0.0, 0.04, 0.36))
    dist = 2.08
    yaw = math.radians(-50.0)
    scene = a02.setup_a02_studio(world_hex="#FAF2E8", center=center, samples=64)
    renders = {}
    renders["studio_tq"] = render_cam(scene, (dist * math.sin(yaw), -dist * math.cos(yaw), center.z + 0.22), center, 72, 1024, 1024, 64, os.path.join(PREV_DIR, "CUR-010-q1-render-three-quarter.png"))
    renders["front"] = render_cam(scene, (0.0, -dist, center.z + 0.05), center, 72, 768, 768, 48, os.path.join(PREV_DIR, "CUR-010-q1-render-front.png"))
    renders["side"] = render_cam(scene, (-dist, 0.04, center.z + 0.05), center, 72, 768, 768, 48, os.path.join(PREV_DIR, "CUR-010-q1-render-side.png"))
    renders["rear"] = render_cam(scene, (0.0, dist, center.z + 0.08), center, 72, 768, 768, 48, os.path.join(PREV_DIR, "CUR-010-q1-render-rear.png"))

    # 4 Close-up Detail Views
    renders["detail_crown"] = render_cam(scene, (-0.52, -0.82, 0.80), (0.0, 0.01, 0.59), 72, 768, 768, 56, os.path.join(PREV_DIR, "CUR-010-q1-detail-crown.png"))
    renders["detail_tail"] = render_cam(scene, (-0.84, 0.72, 0.42), (0.0, 0.30, 0.24), 72, 768, 768, 56, os.path.join(PREV_DIR, "CUR-010-q1-detail-tail.png"))
    renders["detail_brows"] = render_cam(scene, (-0.34, -0.86, 0.62), (0.0, -0.14, 0.44), 72, 768, 768, 56, os.path.join(PREV_DIR, "CUR-010-q1-detail-brows.png"))
    renders["detail_flank"] = render_cam(scene, (-1.08, -0.34, 0.40), (-0.18, 0.02, 0.28), 72, 768, 768, 56, os.path.join(PREV_DIR, "CUR-010-q1-detail-flank.png"))

    # 8-Angle 360° Turntable
    turntable = []
    for deg in range(0, 360, 45):
        r = math.radians(deg)
        loc = (dist * math.sin(r), -dist * math.cos(r), center.z + 0.18)
        turntable.append(render_cam(scene, loc, center, 72, 512, 512, 36, os.path.join(PREV_DIR, f"CUR-010-q1-turntable-{deg:03d}.png")))
    renders["turntable"] = turntable

    # 4. Habitat-like Exterior Daylight Render (content/environment.json morning/noon sun!)
    clear_lights_and_floors()
    scene = setup_habitat_daylight(center=center, samples=56)
    renders["habitat_tq"] = render_cam(scene, (dist * math.sin(yaw), -dist * math.cos(yaw), center.z + 0.22), center, 72, 1024, 1024, 56, os.path.join(PREV_DIR, "CUR-010-q1-habitat-three-quarter.png"))

    # 5. Re-import GLB & run blender-asset-qa
    cs.clean_scene()
    bpy.ops.import_scene.gltf(filepath=glb_p)
    mnames = [o.name for o in bpy.data.objects if o.type == "MESH"]
    qa = qa_check.run(objects=mnames, profile="game", uv=True)
    total_tris = sum(val["tris"] for val in qa["objects"].values())

    # 6. Exact-Parity Rarity Test Renders (Common CUR-001, Rare CUR-006, Epic CUR-009, Legendary CUR-010-Q1)
    parity_specs = [
        ("CUR-001", "assets/creature/variants/curlet/CUR-001-original-curlet/CUR-001-source.glb"),
        ("CUR-006", "assets/creature/variants/curlet/CUR-006-frostbud/CUR-006-source.glb"),
        ("CUR-009", "assets/creature/variants/curlet/CUR-009-moonpetal/CUR-009-source.glb"),
        ("CUR-010-Q1", "assets/creature/variants/curlet/CUR-010-aurorabloom-q1/CUR-010-q1-source.glb"),
    ]
    rarity_renders = {}
    for rid, rel_glb in parity_specs:
        cs.clean_scene()
        bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, rel_glb))
        scene = a02.setup_a02_studio(world_hex="#FAF2E8", center=center, samples=48)
        loc = (dist * math.sin(yaw), -dist * math.cos(yaw), center.z + 0.22)
        rarity_renders[rid] = render_cam(scene, loc, center, 72, 768, 768, 48, os.path.join(RARITY_DIR, f"{rid}-parity-tq.png"))

    # 7. Write appearance recipe & QA report
    recipe = {
        "boardId": "CUR-010",
        "revision": "Q1",
        "slug": "aurorabloom-q1",
        "name": "Aurorabloom",
        "family": "curlet",
        "rarity": "legendary",
        "status": "provisional",
        "baseModel": "assets/creature/curlet-hero.glb",
        "baseScale": BODY_SCALE,
        "palette": ["#E0E9F3", "#A8DCCB", "#DDBCEB", "#F7E5B6"],
        "materials": {
            "body": {"preset": "iridescent_pearl_q1", "baseColor": os.path.relpath(BASE_TEX, ROOT).replace("\\", "/"), "orm": os.path.relpath(ORM_TEX, ROOT).replace("\\", "/")},
            "crystals": {"preset": "refractive_dispersion_crystal_q1", "vertexColor": True, "ior": 1.48, "transmission": 0.66, "roughness": 0.08, "clearcoat": 0.90, "thinFilmNm": 480, "dispersionScale": 0.08},
        },
        "parts": {
            "crown": "crown_aurora_crystal_lotus_q1",
            "tail": "tail_aurora_crystal_q1",
            "browBuds": "brow_crystal_buds_q1",
            "expression": "open_smile_plum",
        },
        "sourceBlend": os.path.relpath(blend_p, ROOT).replace("\\", "/"),
        "sourceGlb": os.path.relpath(glb_p, ROOT).replace("\\", "/"),
    }
    with open(RECIPE_PATH, "w", encoding="utf-8") as fh:
        json.dump(recipe, fh, indent=2)

    report = {
        "id": "CUR-010-Q1",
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
