"""Shared upgraded A02 rendering, sculpting, material, UV, face, and export helpers (Blender 5.3.0).

Used by all 7 body-family A02 batch builders. Keeps every frozen A01 source GLB immutable.
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Euler, Vector
from mathutils.bvhtree import BVHTree

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)
import _creature_studio as cs  # noqa: E402

ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))


def srgb_to_linear(c):
    return cs.srgb_to_linear(c)


def hex_to_linear_rgba(h):
    return cs.hex_to_linear_rgba(h)


def lerp_hex_linear(h1, h2, t):
    t = max(0.0, min(1.0, t))
    a = hex_to_linear_rgba(h1)
    b = hex_to_linear_rgba(h2)
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(4))


# ─────────────────────────────────────────────────────────────────────────────
# Materials (Blender 5.3 Principled BSDF — NO studio lighting baked into textures)
# ─────────────────────────────────────────────────────────────────────────────
MAT_PRESETS = {
    "matte_vinyl": dict(r=0.64, met=0.0, spec=0.26, sheen=0.18, sss=0.12, coat=0.0, tr=0.0, ior=1.45, tf=0.0),
    "velvet_vinyl": dict(r=0.78, met=0.0, spec=0.16, sheen=0.40, sss=0.14, coat=0.0, tr=0.0, ior=1.45, tf=0.0),
    "satin_vinyl": dict(r=0.40, met=0.0, spec=0.44, sheen=0.08, sss=0.14, coat=0.22, tr=0.0, ior=1.46, tf=0.0),
    "pearl_satin": dict(r=0.30, met=0.06, spec=0.52, sheen=0.22, sss=0.16, coat=0.38, tr=0.0, ior=1.48, tf=180.0),
    "translucent_amber": dict(r=0.14, met=0.0, spec=0.66, sheen=0.0, sss=0.36, coat=0.68, tr=0.52, ior=1.54, tf=0.0),
    "translucent_frost_crystal": dict(r=0.14, met=0.0, spec=0.65, sheen=0.0, sss=0.20, coat=0.70, tr=0.58, ior=1.33, tf=160.0),
    "iridescent_pearl": dict(r=0.22, met=0.10, spec=0.62, sheen=0.24, sss=0.16, coat=0.60, tr=0.0, ior=1.48, tf=440.0),
    "iridescent_crystal": dict(r=0.10, met=0.0, spec=0.72, sheen=0.0, sss=0.18, coat=0.82, tr=0.58, ior=1.46, tf=520.0),
    "metallic_copper": dict(r=0.22, met=0.75, spec=0.65, sheen=0.0, sss=0.0, coat=0.45, tr=0.0, ior=1.55, tf=0.0),
    "glossy_eye_ink": dict(r=0.12, met=0.0, spec=0.68, sheen=0.0, sss=0.0, coat=0.88, tr=0.0, ior=1.50, tf=0.0),
    "eye_catchlight": dict(r=0.08, met=0.0, spec=0.80, sheen=0.0, sss=0.0, coat=0.0, tr=0.0, ior=1.50, tf=0.0),
}


def make_a02_mat(name, hex_color="#FFFFFF", preset="matte_vinyl", tex_path=None):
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
        bsdf.inputs["Base Color"].default_value = hex_to_linear_rgba(hex_color)
    _apply_preset(bsdf, preset)
    return mat


def make_vcol_a02_mat(name, preset="pearl_satin"):
    mat = bpy.data.materials.new(name)
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    vc = nt.nodes.new("ShaderNodeVertexColor")
    vc.layer_name = "Color"
    nt.links.new(vc.outputs["Color"], bsdf.inputs["Base Color"])
    _apply_preset(bsdf, preset)
    return mat


def _apply_preset(bsdf, preset):
    p = MAT_PRESETS[preset]
    bsdf.inputs["Roughness"].default_value = p["r"]
    bsdf.inputs["Metallic"].default_value = p["met"]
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
            bsdf.inputs["Coat Roughness"].default_value = 0.14
    if "IOR" in bsdf.inputs:
        bsdf.inputs["IOR"].default_value = p["ior"]
    if "Transmission Weight" in bsdf.inputs and p["tr"] > 0:
        bsdf.inputs["Transmission Weight"].default_value = p["tr"]
    if "Thin Film Thickness" in bsdf.inputs and p["tf"] > 0:
        bsdf.inputs["Thin Film Thickness"].default_value = p["tf"]
        if "Thin Film IOR" in bsdf.inputs:
            bsdf.inputs["Thin Film IOR"].default_value = 1.44
    if preset == "eye_catchlight" and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (1.0, 1.0, 1.0, 1.0)
        bsdf.inputs["Emission Strength"].default_value = 0.50


def paint_vertex_gradient(ob, hex_a, hex_b, axis="Z"):
    me = ob.data
    if "Color" not in me.color_attributes:
        me.color_attributes.new(name="Color", type="BYTE_COLOR", domain="CORNER")
    col_attr = me.color_attributes["Color"]
    coords = [v.co.z if axis == "Z" else (v.co.y if axis == "Y" else v.co.x) for v in me.vertices]
    cmin, cmax = min(coords), max(coords)
    dc = max(1e-5, cmax - cmin)
    for poly in me.polygons:
        for li in poly.loop_indices:
            vi = me.loops[li].vertex_index
            t = (coords[vi] - cmin) / dc
            col_attr.data[li].color = lerp_hex_linear(hex_a, hex_b, t)
    me.update()


# ─────────────────────────────────────────────────────────────────────────────
# Studio Lighting (3.5:1 sculpting key vs cool fill + crisp rim)
# ─────────────────────────────────────────────────────────────────────────────
def setup_a02_studio(world_hex="#FAF2E8", center=Vector((0, 0, 0.34)), samples=44):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.render.resolution_percentage = 100
    scene.render.image_settings.media_type = "IMAGE"
    scene.render.image_settings.file_format = "PNG"

    try:
        scene.view_settings.view_transform = "Khronos PBR Neutral"
        scene.view_settings.look = "None"
    except Exception:
        scene.view_settings.view_transform = "Standard"
    scene.view_settings.exposure = -0.06

    world = bpy.data.worlds.new("A02StudioWorld")
    scene.world = world
    bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs["Color"].default_value = hex_to_linear_rgba(world_hex)
    bg.inputs["Strength"].default_value = 0.58

    bpy.ops.mesh.primitive_plane_add(size=10.0, location=(0, 0, 0))
    floor = bpy.context.active_object
    floor.name = "_preview_floor"
    floor.is_shadow_catcher = True

    def add_area(name, loc, energy, size, color):
        ld = bpy.data.lights.new(name, type="AREA")
        ld.energy = energy
        ld.size = size
        ld.color = hex_to_linear_rgba(color)[:3]
        lo = bpy.data.objects.new(name, ld)
        scene.collection.objects.link(lo)
        lo.location = loc
        lo.rotation_euler = (center - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        return lo

    add_area("_key", (-1.95, -2.05, 2.35), 152.0, 1.50, "#FFF7EA")
    add_area("_fill", (2.30, -1.55, 1.20), 42.0, 2.50, "#EEF3FF")
    add_area("_rim", (0.85, 2.25, 1.95), 58.0, 1.40, "#FFF4E8")
    return scene


# ─────────────────────────────────────────────────────────────────────────────
# Transform, UV & Finish Helpers
# ─────────────────────────────────────────────────────────────────────────────
def apply_xform(ob):
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)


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
    """Deterministic spherical UV (u=0.5 front -Y, u=0.25 right flank -X, u=0.75 left flank +X)."""
    me = body_ob.data
    bm = bmesh.new()
    bm.from_mesh(me)
    uv_layer = bm.loops.layers.uv.verify()
    zs = [v.co.z for v in bm.verts]
    zmin, zmax = min(zs), max(zs)
    dz = max(1e-5, zmax - zmin)
    max_r = max(1e-5, max(math.hypot(v.co.x, v.co.y) for v in bm.verts))
    for f in bm.faces:
        us, vs = [], []
        for loop in f.loops:
            co = loop.vert.co
            u = math.atan2(co.x, -co.y) / (2.0 * math.pi) + 0.5
            v = (co.z - zmin) / dz
            # Prevent zero-area UV faces on flat horizontal top/bottom caps (e.g. Noctule/Grubbin)
            if v > 0.992:
                v -= 0.018 * (math.hypot(co.x, co.y) / max_r)
            elif v < 0.008:
                v += 0.018 * (math.hypot(co.x, co.y) / max_r)
            us.append(u)
            vs.append(v)
        if max(us) - min(us) > 0.5:
            us = [u + 1.0 if u < 0.5 else u for u in us]
        # Compute UV area; if degenerate (e.g. symmetric flat top/bottom cap), project locally in XY
        n_l = len(us)
        area = abs(sum(us[i] * vs[(i + 1) % n_l] - us[(i + 1) % n_l] * vs[i] for i in range(n_l))) * 0.5
        if area < 1e-6:
            cx_u = sum(us) / n_l
            cy_v = 0.985 if (sum(vs) / n_l) > 0.5 else 0.015
            us = [cx_u + loop.vert.co.x * 0.05 for loop in f.loops]
            vs = [cy_v + loop.vert.co.y * 0.05 for loop in f.loops]
        for loop, u, v in zip(f.loops, us, vs):
            loop[uv_layer].uv = (u, v)
    bm.to_mesh(me)
    bm.free()
    me.update()


def move_and_apply(objs, dx=0.0, dy=0.0, dz=0.0, rot_deg=None):
    rot = Euler([math.radians(a) for a in rot_deg], "XYZ").to_matrix().to_4x4() if rot_deg else None
    for o in objs:
        if rot is not None:
            o.matrix_world = rot @ o.matrix_world
        o.location.x += dx
        o.location.y += dy
        o.location.z += dz
        apply_xform(o)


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
# Sculpted Watertight Geometry Helpers (0 coplanar pairs, 0 apex pinch)
# ─────────────────────────────────────────────────────────────────────────────
def build_watertight_tube(name, spine_pts, radii, mat, col, n_rad=14, cap_rings=3, scale_xy=(1.0, 1.0), smooth=True):
    bm = bmesh.new()
    n = len(spine_pts)
    rings = []

    t0 = (spine_pts[1] - spine_pts[0]).normalized()
    ref = Vector((0, 0, 1)) if abs(t0.z) < 0.92 else Vector((0, 1, 0))
    u0 = t0.cross(ref).normalized()
    v0 = t0.cross(u0).normalized()
    frames = [(t0, u0, v0)]
    for i in range(1, n):
        ti = (
            (spine_pts[i + 1] - spine_pts[i - 1]).normalized()
            if i < n - 1
            else (spine_pts[-1] - spine_pts[-2]).normalized()
        )
        rot = frames[-1][0].rotation_difference(ti)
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

    ts, us, vs = frames[0]
    rs = radii[0]
    for k in range(cap_rings, 0, -1):
        phi = (k / (cap_rings + 0.35)) * (math.pi * 0.5)
        add_ring(spine_pts[0] - ts * (math.sin(phi) * rs), us, vs, math.cos(phi) * rs)
    for i in range(n):
        _, ui, vi = frames[i]
        add_ring(spine_pts[i], ui, vi, radii[i])
    te, ue, ve = frames[-1]
    re = radii[-1]
    for k in range(1, cap_rings + 1):
        phi = (k / (cap_rings + 0.35)) * (math.pi * 0.5)
        add_ring(spine_pts[-1] + te * (math.sin(phi) * re), ue, ve, math.cos(phi) * re)

    for a, b in zip(rings[:-1], rings[1:]):
        for j in range(n_rad):
            jn = (j + 1) % n_rad
            bm.faces.new((a[j], a[jn], b[jn], b[j]))

    tip_s = bm.verts.new(spine_pts[0] - ts * rs)
    tip_e = bm.verts.new(spine_pts[-1] + te * re)
    for j in range(n_rad):
        jn = (j + 1) % n_rad
        bm.faces.new((tip_s, rings[0][jn], rings[0][j]))
        bm.faces.new((rings[-1][j], rings[-1][jn], tip_e))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    return finish_mesh(bpy.data.objects.new(name, me), mat, col, smart_uv=True, smooth=smooth)


def build_uv_blob(name, loc, scale, rot_deg, mat, col, segs=(18, 12)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs[0], ring_count=segs[1], radius=1.0, location=(0, 0, 0))
    ob = bpy.context.active_object
    ob.name = name
    ob.data.name = name
    ob.scale = scale
    ob.rotation_euler = Euler([math.radians(a) for a in rot_deg], "XYZ")
    ob.location = loc
    apply_xform(ob)
    return finish_mesh(ob, mat, col, smart_uv=True, smooth=True)


def build_leaf_blade(name, base_loc, length, width, thick, rot_deg, bend, fold, mat, col, segs=(16, 10)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs[0], ring_count=segs[1], radius=1.0, location=(0, 0, 0))
    ob = bpy.context.active_object
    ob.name = name
    ob.data.name = name
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    for v in bm.verts:
        ux, uy, uz = v.co.x, v.co.y, v.co.z
        t = (uz + 1.0) * 0.5
        taper = math.sin(max(0.0, min(1.0, t)) * math.pi) ** 0.72
        x = ux * width * 0.5 * (0.35 + 0.90 * taper)
        y = uy * thick * 0.5 * (0.60 + 0.40 * taper)
        z = t * length
        y += fold * (ux * ux) * width * 0.35
        y += bend * (t * t) * length * 0.35
        v.co = Vector((x, y, z))
    bm.normal_update()
    bm.to_mesh(ob.data)
    bm.free()
    ob.rotation_euler = Euler([math.radians(a) for a in rot_deg], "XYZ")
    ob.location = base_loc
    apply_xform(ob)
    return finish_mesh(ob, mat, col, smart_uv=True, smooth=True)


def build_heart_leaf(name, base_loc, height, width, thick, rot_deg, mat, col, segs=(14, 10)):
    """Plump 3D bilobed heart-shaped leaf (for Cloverkin & heart charms)."""
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs[0], ring_count=segs[1], radius=1.0, location=(0, 0, 0))
    ob = bpy.context.active_object
    ob.name = name
    ob.data.name = name
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    for v in bm.verts:
        ux, uy, uz = v.co.x, v.co.y, v.co.z
        t = (uz + 1.0) * 0.5  # 0 base -> 1 top cleft
        # Wide rounded upper twin lobes tapering to a soft stem base
        lobe_w = (t ** 0.52) * (1.0 - 0.16 * max(0.0, t - 0.78) / 0.22)
        x = ux * width * 0.5 * (0.28 + 0.98 * lobe_w)
        # Characteristic heart notch at top center
        notch = 0.24 * math.exp(-((ux / 0.36) ** 2)) * (max(0.0, t - 0.45) / 0.55)
        z = (t - notch) * height
        # Soft pillowed thickness
        y = uy * thick * 0.5 * (0.55 + 0.45 * math.sin(max(0.0, min(1.0, t)) * math.pi))
        v.co = Vector((x, y, z))
    bm.normal_update()
    bm.to_mesh(ob.data)
    bm.free()
    ob.rotation_euler = Euler([math.radians(a) for a in rot_deg], "XYZ")
    ob.location = base_loc
    apply_xform(ob)
    return finish_mesh(ob, mat, col, smart_uv=True, smooth=True)


def build_cupped_petal(name, base_loc, length, width, thick, rot_deg, cup, mat, col, segs=(14, 10)):
    """Full rounded cupped flower petal (widest near upper 65%, softly curled)."""
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs[0], ring_count=segs[1], radius=1.0, location=(0, 0, 0))
    ob = bpy.context.active_object
    ob.name = name
    ob.data.name = name
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    for v in bm.verts:
        ux, uy, uz = v.co.x, v.co.y, v.co.z
        t = (uz + 1.0) * 0.5
        swell = math.sin((t ** 0.78) * math.pi)
        x = ux * width * 0.5 * (0.30 + 0.92 * swell)
        z = t * length
        y = uy * thick * 0.5 * (0.55 + 0.50 * swell) + cup * (ux * ux + 0.3 * (t - 0.5) ** 2) * width
        v.co = Vector((x, y, z))
    bm.normal_update()
    bm.to_mesh(ob.data)
    bm.free()
    ob.rotation_euler = Euler([math.radians(a) for a in rot_deg], "XYZ")
    ob.location = base_loc
    apply_xform(ob)
    return finish_mesh(ob, mat, col, smart_uv=True, smooth=True)


def build_crystal_shard(name, base_loc, height, base_r, rot_deg, mat, col, sides=6, aspect_y=1.0):
    bm = bmesh.new()
    levels = [
        (0.00, base_r * 0.76),
        (height * 0.16, base_r * 1.00),
        (height * 0.66, base_r * 0.88),
        (height * 0.95, base_r * 0.22),
    ]
    rings = []
    for z, r in levels:
        ring = []
        for j in range(sides):
            ang = 2.0 * math.pi * j / sides
            ring.append(bm.verts.new(Vector((math.cos(ang) * r, math.sin(ang) * r * aspect_y, z))))
        rings.append(ring)
    for a, b in zip(rings[:-1], rings[1:]):
        for j in range(sides):
            jn = (j + 1) % sides
            bm.faces.new((a[j], a[jn], b[jn], b[j]))
    bot = bm.verts.new(Vector((0, 0, -base_r * 0.15)))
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
    bev = ob.modifiers.new("Bevel", "BEVEL")
    bev.width = base_r * 0.10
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
    apply_xform(ob)
    return finish_mesh(ob, mat, col, smart_uv=True, smooth=False)


def build_crystal_lotus_petal(name, base_loc, height, width, thick, rot_deg, mat, col, hex_bot="#DDBCEB", hex_top="#E0E9F3"):
    """Wide sculpted faceted lotus-crystal petal (for Aurorabloom, Celestip, Pearlescent, Nyxora)."""
    bm = bmesh.new()
    # Diamond/hexagonal kite profile in X-Z with beveled ridge thickness along Y
    rows = [
        (0.00, 0.30, 0.65),
        (0.28, 0.85, 1.00),
        (0.62, 1.00, 0.88),
        (0.88, 0.45, 0.42),
    ]
    rings = []
    for t, wx, ty in rows:
        hw = width * 0.5 * wx
        ht = thick * 0.5 * ty
        z = t * height
        rings.append([
            bm.verts.new(Vector((0.0, -ht, z))),
            bm.verts.new(Vector((hw, 0.0, z))),
            bm.verts.new(Vector((0.0, ht, z))),
            bm.verts.new(Vector((-hw, 0.0, z))),
        ])
    for a, b in zip(rings[:-1], rings[1:]):
        for j in range(4):
            jn = (j + 1) % 4
            bm.faces.new((a[j], a[jn], b[jn], b[j]))
    bot = bm.verts.new(Vector((0, 0, -thick * 0.35)))
    top = bm.verts.new(Vector((0, 0, height)))
    for j in range(4):
        jn = (j + 1) % 4
        bm.faces.new((bot, rings[0][jn], rings[0][j]))
        bm.faces.new((rings[-1][j], rings[-1][jn], top))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bev = ob.modifiers.new("Bevel", "BEVEL")
    bev.width = min(width, thick) * 0.08
    bev.segments = 1
    bev.limit_method = "ANGLE"
    bev.angle_limit = math.radians(28)
    bpy.context.scene.collection.objects.link(ob)
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier=bev.name)
    paint_vertex_gradient(ob, hex_bot, hex_top, axis="Z")
    ob.rotation_euler = Euler([math.radians(a) for a in rot_deg], "XYZ")
    ob.location = base_loc
    apply_xform(ob)
    return finish_mesh(ob, mat, col, smart_uv=True, smooth=False)


def build_scalloped_fan(name, base_loc, width, height, thick, lobes, rot_deg, mat, col, side_sign=1):
    """Plump multi-lobed fan mesh (wings, fins, coral/seashell fans)."""
    parts = []
    for i in range(lobes):
        t = i / max(1, lobes - 1) if lobes > 1 else 0.5
        ang = (t - 0.5) * 68.0 * side_sign
        scale_l = 0.72 + 0.34 * math.sin(t * math.pi)
        p = build_cupped_petal(
            f"{name}_lobe{i}", (0, 0, 0), height * scale_l, (width / lobes) * 1.48, thick,
            (0, ang, 0), 0.06, mat, col, segs=(12, 8),
        )
        parts.append(p)
    ob = join_objects(name, parts, col)
    ob.rotation_euler = Euler([math.radians(a) for a in rot_deg], "XYZ")
    ob.location = base_loc
    apply_xform(ob)
    return ob


def build_rounded_crystal_ear(name, base_loc, height, width, thick, rot_deg, mat, col, hex_bot="#DDBCEB", hex_top="#E0E9F3", sides=6):
    """Fuller, softer-beveled 6-sided faceted crystal ear/petal (wide rounded middle, 2-seg bevel)."""
    bm = bmesh.new()
    levels = [
        (0.00, 0.42, 0.62),
        (0.20, 0.88, 0.94),
        (0.48, 1.00, 1.00),
        (0.74, 0.82, 0.84),
        (0.92, 0.42, 0.46),
    ]
    rings = []
    for t, wx, ty in levels:
        hw = width * 0.5 * wx
        ht = thick * 0.5 * ty
        z = t * height
        ring = []
        for j in range(sides):
            ang = 2.0 * math.pi * j / sides
            ring.append(bm.verts.new(Vector((math.cos(ang) * hw, math.sin(ang) * ht, z))))
        rings.append(ring)
    for a, b in zip(rings[:-1], rings[1:]):
        for j in range(sides):
            jn = (j + 1) % sides
            bm.faces.new((a[j], a[jn], b[jn], b[j]))
    bot = bm.verts.new(Vector((0, 0, -thick * 0.22)))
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
    bev = ob.modifiers.new("Bevel", "BEVEL")
    bev.width = min(width, thick) * 0.065
    bev.segments = 1
    bev.use_clamp_overlap = True
    bev.limit_method = "ANGLE"
    bev.angle_limit = math.radians(38)
    bpy.context.scene.collection.objects.link(ob)
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier=bev.name)
    # Clean any tiny degenerate edges produced at pole tips
    bm2 = bmesh.new()
    bm2.from_mesh(ob.data)
    bmesh.ops.remove_doubles(bm2, verts=bm2.verts, dist=0.0012)
    bmesh.ops.dissolve_degenerate(bm2, dist=0.0005, edges=bm2.edges)
    bmesh.ops.recalc_face_normals(bm2, faces=bm2.faces)
    bm2.to_mesh(ob.data)
    bm2.free()
    paint_vertex_gradient(ob, hex_bot, hex_top, axis="Z")
    ob.rotation_euler = Euler([math.radians(a) for a in rot_deg], "XYZ")
    ob.location = base_loc
    apply_xform(ob)
    return finish_mesh(ob, mat, col, smart_uv=True, smooth=False)


def build_rounded_butterfly_wing(name, base_loc, upper_len, upper_w, lower_len, lower_w, thick, rot_deg, mat, col, side_sign=1, hex_bot=None, hex_top=None):
    """Smooth plush double-lobe rounded butterfly wing (staggered 3 mm in Y for 0 coplanar pairs)."""
    u_lobe = build_cupped_petal(
        f"{name}_up", (0.0, 0.0, 0.0), upper_len, upper_w, thick,
        (6, side_sign * 56, 0), 0.10, mat, col, segs=(16, 10),
    )
    l_lobe = build_cupped_petal(
        f"{name}_lo", (side_sign * 0.010, 0.0035, -0.028), lower_len, lower_w, thick * 0.88,
        (10, side_sign * 108, 0), 0.08, mat, col, segs=(14, 10),
    )
    ob = join_objects(name, [u_lobe, l_lobe], col)
    if hex_bot and hex_top:
        paint_vertex_gradient(ob, hex_bot, hex_top, axis="X" if side_sign > 0 else "Z")
    ob.rotation_euler = Euler([math.radians(a) for a in rot_deg], "XYZ")
    ob.location = base_loc
    apply_xform(ob)
    return ob


def build_arched_bat_wing(name, base_loc, span, height, thick, rot_deg, mat, col, side_sign=1):
    """Smooth curved upper bat-wing arch tube + 3 lush rounded scalloped web lobes."""
    parts = []
    # Smooth arched upper wing bone
    arch_pts = [
        Vector((0.0, 0.0, 0.02)),
        Vector((side_sign * span * 0.34, 0.0, height * 0.42)),
        Vector((side_sign * span * 0.72, 0.004, height * 0.48)),
        Vector((side_sign * span * 1.00, 0.006, height * 0.16)),
    ]
    arch_r = [thick * 0.56, thick * 0.50, thick * 0.44, thick * 0.32]
    parts.append(build_watertight_tube(f"{name}_arch", arch_pts, arch_r, mat, col, n_rad=10, cap_rings=2))
    # 3 staggered plump scalloped membrane lobes
    for i, (fx, fz, lw, lh, ang_y) in enumerate((
        (0.24, -0.01, span * 0.44, height * 0.62, 108),
        (0.50, 0.02, span * 0.46, height * 0.76, 86),
        (0.76, -0.01, span * 0.42, height * 0.64, 62),
    )):
        lobe = build_cupped_petal(
            f"{name}_web{i}",
            (side_sign * span * fx * 0.45, 0.0025 * (i + 1), fz),
            lh, lw, thick * 0.72, (6, side_sign * ang_y, 0), 0.06, mat, col, segs=(12, 8),
        )
        parts.append(lobe)
    ob = join_objects(name, parts, col)
    ob.rotation_euler = Euler([math.radians(a) for a in rot_deg], "XYZ")
    ob.location = base_loc
    apply_xform(ob)
    return ob


def build_ribbed_seashell(name, base_loc, width, height, thick, ribs, rot_deg, mat, col, hex_bot=None, hex_top=None):
    """Plump scalloped clam/seashell fan with softly rounded radiating ribs converging to a hinge."""
    parts = []
    n = max(3, ribs)
    for i in range(n):
        t = i / (n - 1)
        ang = (t - 0.5) * 86.0
        scale_h = 0.74 + 0.28 * math.sin(t * math.pi)
        rib_w = (width / n) * 1.42
        y_off = (i % 2) * 0.0032
        p = build_cupped_petal(
            f"{name}_rib{i}", (0.0, y_off, 0.0), height * scale_h, rib_w, thick * (0.86 + 0.14 * math.sin(t * math.pi)),
            (0.0, ang, 0.0), 0.09, mat, col, segs=(12, 8),
        )
        parts.append(p)
    # Soft rounded hinge base cap
    hinge = build_uv_blob(f"{name}_hinge", (0.0, 0.002, 0.012), (width * 0.18, thick * 0.56, height * 0.14), (0, 0, 0), mat, col, segs=(12, 8))
    parts.append(hinge)
    ob = join_objects(name, parts, col)
    if hex_bot and hex_top:
        paint_vertex_gradient(ob, hex_bot, hex_top, axis="Z")
    ob.rotation_euler = Euler([math.radians(a) for a in rot_deg], "XYZ")
    ob.location = base_loc
    apply_xform(ob)
    return ob


def build_flowing_flame_wave(name, spine_pts, radii, mat, col, n_rad=14, cap_rings=3, hex_bot=None, hex_top=None, scale_xy=(1.0, 0.72)):
    """Smooth undulating S-curved sculpted flame/cloud ribbon with optional vertex gradient."""
    ob = build_watertight_tube(name, spine_pts, radii, mat, col, n_rad=n_rad, cap_rings=cap_rings, scale_xy=scale_xy, smooth=True)
    if hex_bot and hex_top:
        paint_vertex_gradient(ob, hex_bot, hex_top, axis="Z")
    return ob


# ─────────────────────────────────────────────────────────────────────────────
# Face Builder (all expressions cleanly BVH-projected, 0 coplanar, 0 floating)
# ─────────────────────────────────────────────────────────────────────────────
def build_face(vid, bvh, col, mat_ink, mat_white, mat_cheek, cfg, expr="open_smile", mat_eye_r=None):
    """cfg: eye_x, eye_z, eye_r, eye_h, chk_x, chk_z, chk_r, m_z, m_w, m_drop, m_r."""
    parts = []
    ex, ez, er, eh = cfg["eye_x"], cfg["eye_z"], cfg["eye_r"], cfg["eye_h"]
    cx, cz, cr = cfg["chk_x"], cfg["chk_z"], cfg["chk_r"]
    mz, mw, md, mr = cfg["m_z"], cfg["m_w"], cfg["m_drop"], cfg["m_r"]

    if expr == "sleepy_u":
        for side, sx in (("l", 1), ("r", -1)):
            pts = []
            for i in range(11):
                t = (i / 10.0) * 2.0 - 1.0
                hit, hn, _, _ = bvh.ray_cast(Vector((sx * ex + t * er * 1.15, -2.0, ez + eh * 0.45 * (t * t))), Vector((0, 1, 0)))
                if hit:
                    pts.append(hit + hn.normalized() * 0.0022)
            parts.append(build_watertight_tube(f"{vid}_eye_{side}", pts, [mr * 1.05] * len(pts), mat_ink, col, n_rad=10, cap_rings=2))
    elif expr in ("happy_arc", "happy_arc_nomouth", "happy_arc_heart_cheeks"):
        for side, sx in (("l", 1), ("r", -1)):
            pts = []
            for i in range(11):
                t = (i / 10.0) * 2.0 - 1.0
                hit, hn, _, _ = bvh.ray_cast(Vector((sx * ex + t * er * 1.12, -2.0, ez + eh * 0.48 * (1.0 - t * t))), Vector((0, 1, 0)))
                if hit:
                    pts.append(hit + hn.normalized() * 0.0022)
            parts.append(build_watertight_tube(f"{vid}_eye_{side}", pts, [mr * 1.05] * len(pts), mat_ink, col, n_rad=10, cap_rings=2))
    else:
        for side, sx in (("l", 1), ("r", -1)):
            hit, hn, _, _ = bvh.ray_cast(Vector((sx * ex, -2.0, ez)), Vector((0, 1, 0)))
            if hit is None:
                continue
            hn = hn.normalized()
            em = mat_eye_r if (side == "r" and mat_eye_r is not None) else mat_ink
            eye = build_uv_blob(f"{vid}_eye_{side}", (0, 0, 0), (er, eh, er * 0.62), (0, 0, 0), em, col, segs=(18, 12))
            eye.rotation_mode = "QUATERNION"
            eye.rotation_quaternion = hn.to_track_quat("Z", "Y")
            eye.location = hit - hn * (er * 0.18)
            apply_xform(eye)
            parts.append(eye)
            tr = Vector((0, 0, 1)).cross(hn).normalized()
            tu = hn.cross(tr).normalized()
            parts.append(build_uv_blob(f"{vid}_hl1_{side}", hit + hn * (er * 0.48) - tr * (er * 0.28) + tu * (eh * 0.32), (er * 0.30, er * 0.30, er * 0.16), (0, 0, 0), mat_white, col, segs=(10, 8)))
            parts.append(build_uv_blob(f"{vid}_hl2_{side}", hit + hn * (er * 0.46) + tr * (er * 0.26) - tu * (eh * 0.24), (er * 0.15, er * 0.15, er * 0.10), (0, 0, 0), mat_white, col, segs=(8, 6)))
            if expr == "cheeky_brows":
                bpts = []
                for i in range(5):
                    t = (i / 4.0) * 2.0 - 1.0
                    bx = sx * ex + t * er * 0.85
                    bz = ez + eh * 1.45 - sx * t * er * 0.35
                    bh, bn, _, _ = bvh.ray_cast(Vector((bx, -2.0, bz)), Vector((0, 1, 0)))
                    if bh:
                        bpts.append(bh + bn.normalized() * 0.0025)
                if len(bpts) >= 2:
                    parts.append(build_watertight_tube(f"{vid}_brow_{side}", bpts, [mr * 0.85] * len(bpts), mat_ink, col, n_rad=8, cap_rings=2))

    # Cheeks
    if cr > 0:
        for side, sx in (("l", 1), ("r", -1)):
            if expr in ("heart_cheeks", "happy_arc_heart_cheeks"):
                hit, hn, _, _ = bvh.ray_cast(Vector((sx * cx, -2.0, cz)), Vector((0, 1, 0)))
                if hit:
                    hn = hn.normalized()
                    chk = build_heart_leaf(f"{vid}_cheek_{side}", (0, 0, 0), cr * 1.85, cr * 2.0, 0.012, (180, 0, 0), mat_cheek, col, segs=(12, 8))
                    chk.rotation_mode = "QUATERNION"
                    chk.rotation_quaternion = hn.to_track_quat("Y", "Z")
                    chk.location = hit + hn * 0.003
                    apply_xform(chk)
                    parts.append(chk)
            else:
                parts.append(cs.build_surface_cheek(f"{vid}_cheek_{side}", bvh, sx * cx, cz, cr, 0.0045, col, mat_cheek, aspect_y=0.68))

    # Mouth (optional — Grubbin omits mouth)
    if expr in ("no_mouth", "happy_arc_nomouth") or mw <= 0.0:
        return parts
    if expr == "open_o":
        hit, hn, _, _ = bvh.ray_cast(Vector((0.0, -2.0, mz)), Vector((0, 1, 0)))
        if hit:
            hn = hn.normalized()
            m = build_uv_blob(f"{vid}_mouth", (0, 0, 0), (mw * 0.42, mw * 0.56, mw * 0.34), (0, 0, 0), mat_ink, col, segs=(14, 10))
            m.rotation_mode = "QUATERNION"
            m.rotation_quaternion = hn.to_track_quat("Z", "Y")
            m.location = hit - hn * 0.003
            apply_xform(m)
            parts.append(m)
    elif expr == "happy_d":
        hit, hn, _, _ = bvh.ray_cast(Vector((0.0, -2.0, mz)), Vector((0, 1, 0)))
        if hit:
            hn = hn.normalized()
            m = build_uv_blob(f"{vid}_mouth", (0, 0, 0), (mw * 0.90, mw * 0.72, mw * 0.40), (0, 0, 0), mat_ink, col, segs=(16, 10))
            bm = bmesh.new()
            bm.from_mesh(m.data)
            for v in bm.verts:
                if v.co.y > 0.003:
                    v.co.y = 0.003 + (v.co.y - 0.003) * 0.22
            bm.to_mesh(m.data)
            bm.free()
            m.rotation_mode = "QUATERNION"
            m.rotation_quaternion = hn.to_track_quat("Z", "Y")
            m.location = hit - hn * 0.004
            apply_xform(m)
            parts.append(m)
    else:
        pts = []
        for i in range(11):
            t = (i / 10.0) * 2.0 - 1.0
            hit, hn, _, _ = bvh.ray_cast(Vector((t * mw, -2.0, mz + md * (t * t))), Vector((0, 1, 0)))
            if hit:
                pts.append(hit + hn.normalized() * 0.0022)
        if len(pts) >= 2:
            parts.append(build_watertight_tube(f"{vid}_mouth", pts, [mr] * len(pts), mat_ink, col, n_rad=10, cap_rings=2))
            if expr == "fang_smile":
                for sx in (-1, 1):
                    fh, fn, _, _ = bvh.ray_cast(Vector((sx * mw * 0.52, -2.0, mz + md * 0.15)), Vector((0, 1, 0)))
                    if fh:
                        fn = fn.normalized()
                        parts.append(build_uv_blob(f"{vid}_fang_{sx}", fh + fn * 0.005, (mr * 0.75, mr * 1.15, mr * 0.55), (0, 0, 0), mat_white, col, segs=(8, 6)))
    return parts


def import_a01_family_base(family, col, prefix, keep_prefixes=("body", "foot")):
    """Import frozen A01 GLB (never modified), keeping specified mesh suffixes."""
    glb_path = os.path.join(ROOT, "assets", "creature", family, f"{family}-source.glb")
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=glb_path)
    added = [o for o in bpy.data.objects if o not in before]
    kept = {}
    for o in added:
        if o.type == "MESH":
            # strip family_ prefix
            short = o.name.split(".")[0]
            if short.startswith(f"{family}_"):
                short = short[len(family) + 1:]
            if any(short.startswith(p) for p in keep_prefixes):
                o.parent = None
                apply_xform(o)
                o.name = f"{prefix}_{short}"
                o.data.name = f"{prefix}_{short}"
                cs.link_to_collection(o, col)
                kept[short] = o
                continue
        bpy.data.objects.remove(o, do_unlink=True)
    return kept


def export_standalone_part(parts_dir, category, part_name, build_fn):
    cs.clean_scene()
    col = bpy.data.collections.new(part_name)
    bpy.context.scene.collection.children.link(col)
    objs = build_fn(col)
    part_ob = join_objects(part_name, objs, col)
    sub_dir = os.path.join(parts_dir, category)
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
    return {
        "name": part_name,
        "category": category,
        "glb": os.path.relpath(glb_p, ROOT).replace("\\", "/"),
        "blend": os.path.relpath(blend_p, ROOT).replace("\\", "/"),
        "tris": tris,
        "bytes": os.path.getsize(glb_p),
    }


def render_parts_showcase(family, part_records, out_raw_path):
    cs.clean_scene()
    col = bpy.data.collections.new("Showcase")
    bpy.context.scene.collection.children.link(col)
    os.makedirs(os.path.dirname(out_raw_path), exist_ok=True)
    n = len(part_records)
    mid = (n + 1) // 2
    row1, row2 = part_records[:mid], part_records[mid:]

    def place_row(items, z_base, spacing):
        if not items:
            return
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
            ctr = (lo + hi) * 0.5
            for o in added:
                o.location.x += x0 + i * spacing - ctr.x
                o.location.y -= ctr.y
                o.location.z += z_base - lo.z
                o.rotation_euler.z = math.radians(-20)

    place_row(row1, 0.42, 0.56)
    place_row(row2, 0.04, 0.56)

    scene = setup_a02_studio(world_hex="#FAF2E8", center=Vector((0.0, 0.0, 0.34)), samples=36)
    scene.render.resolution_x = 1920
    scene.render.resolution_y = 780
    for o in list(bpy.data.objects):
        if o.type == "LIGHT":
            o.data.energy *= 4.2
            o.data.size *= 2.0
    cd = bpy.data.cameras.new("_parts_cam")
    cd.lens = 58
    cam = bpy.data.objects.new("_parts_cam", cd)
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.location = (0.0, -7.8, 0.85)
    cam.rotation_euler = (Vector((0.0, 0.0, 0.32)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.render.filepath = out_raw_path
    bpy.ops.render.render(write_still=True)
    return os.path.relpath(out_raw_path, ROOT).replace("\\", "/")


def parse_only_arg(argv):
    if "--only" in argv:
        idx = argv.index("--only")
        return set(argv[idx + 1:])
    return None


def merge_qa_report(report_path, family, batch_label, all_variants, rebuilt_map, parts, parts_raw):
    import json
    existing = {}
    if os.path.exists(report_path):
        with open(report_path, "r", encoding="utf-8") as fh:
            data = json.load(fh)
            for item in data.get("variants", []):
                existing[item["id"]] = item
            if parts is None:
                parts = data.get("parts", [])
            if parts_raw is None:
                parts_raw = data.get("parts_showcase_raw")
    merged = []
    for v in all_variants:
        vid = v["id"]
        if vid in rebuilt_map:
            merged.append(rebuilt_map[vid])
        elif vid in existing:
            merged.append(existing[vid])
    os.makedirs(os.path.dirname(report_path), exist_ok=True)
    out = {
        "family": family,
        "batch": batch_label,
        "status": "provisional",
        "parts_showcase_raw": parts_raw,
        "parts": parts or [],
        "variants": merged,
    }
    with open(report_path, "w", encoding="utf-8") as fh:
        json.dump(out, fh, indent=2)
    return merged
