"""
Build modular, reusable designer-toy environment assets for Habitat 01: Moonbell Springs
in Blender 5.3 headless mode.

Rules enforced:
- 1 Blender unit = 1 metre, ground contact at z = 0.000 m, facing -Y (glTF +Z).
- Minimalist Geometric 3D Designer Toy style: soft rounded silhouettes, generous bevels,
  zero sharp low-poly creases, smooth shading, soft baked vertex AO (COLOR_0).
- One material per mesh object, material names match content/materials.json keys verbatim
  so src/render/propModels.ts maps them into the shared world shader + live palette.
- Editable .blend sources written to assets/environment/moonbell/<id>.blend.
- Delivery .glb written to public/assets/environment/moonbell/<id>.glb.
- Runs blender-asset-qa/scripts/qa_check.py (profile='game') on every asset.
"""

import json
import math
import os
import sys

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

# Material base colors (sRGB hex, matching content/palette.json for Blender solid/material review;
# Three.js runtime replaces materials by name from content/materials.json via MaterialLibrary).
MAT_COLORS = {
    "bridge_wood": (0.827, 0.651, 0.475),
    "bridge_wood_dark": (0.710, 0.525, 0.357),
    "lantern_globe": (1.000, 0.941, 0.722),
    "stone": (0.741, 0.718, 0.808),
    "stone_light": (0.839, 0.820, 0.886),
    "stone_dark": (0.604, 0.580, 0.682),
    "moss": (0.580, 0.788, 0.451),
    "waterfall_sheet": (0.580, 0.863, 0.922),
    "waterfall_foam": (0.918, 0.973, 0.980),
    "nest_dome": (0.961, 0.902, 0.812),
    "nest_dome_shade": (0.890, 0.808, 0.698),
    "nest_cushion": (0.969, 0.835, 0.612),
    "nest_basket": (0.910, 0.725, 0.471),
    "leaf_a": (0.490, 0.788, 0.486),
    "leaf_b": (0.612, 0.851, 0.545),
    "bush_a": (0.475, 0.761, 0.478),
    "bush_b": (0.584, 0.827, 0.529),
    "mush_lavender": (0.784, 0.659, 0.941),
    "mush_lavender_deep": (0.682, 0.549, 0.886),
    "mush_stem": (0.965, 0.906, 0.824),
    "mush_spot": (1.000, 0.965, 0.918),
    "mush_pink": (1.000, 0.624, 0.733),
    "petal_white": (1.000, 0.973, 0.945),
    "petal_lilac": (0.776, 0.663, 0.957),
    "flower_center": (1.000, 0.780, 0.353),
    "moonbell_petal": (0.784, 0.659, 0.941),
    "lavender_sprout": (0.682, 0.549, 0.886),
    "path_stone": (0.890, 0.835, 0.749),
    "path_stone_alt": (0.824, 0.761, 0.663),
}


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0


def get_material(name):
    mat = bpy.data.materials.get(name)
    if mat is not None:
        return mat
    mat = bpy.data.materials.new(name=name)
    rgb = MAT_COLORS.get(name, (0.8, 0.8, 0.8))
    lin = tuple(srgb_to_linear(v) for v in rgb)
    mat.diffuse_color = (*rgb, 1.0)
    nt = mat.node_tree
    bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if bsdf:
        bsdf.inputs["Metallic"].default_value = 0.0
        bsdf.inputs["Roughness"].default_value = 0.35 if name in ("lantern_globe", "waterfall_sheet") else 0.78
        # Wire COLOR_0 vertex AO into Base Color so glTF exports COLOR_0 cleanly and Blender renders show soft AO
        vcol = nt.nodes.new("ShaderNodeVertexColor")
        vcol.layer_name = "Color"
        mix = nt.nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.blend_type = "MULTIPLY"
        mix.inputs["Factor"].default_value = 1.0
        mix.inputs["A"].default_value = (*lin, 1.0)
        nt.links.new(vcol.outputs["Color"], mix.inputs["B"])
        nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
        if name == "lantern_globe" and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*lin, 1.0)
            bsdf.inputs["Emission Strength"].default_value = 0.8
    return mat


def make_bmesh_sphere(bm, center, radii, segs=18, rings=12, flat_bottom=0.0, lump_amp=0.0, lump_seed=1.0, rot_euler=(0, 0, 0)):
    """Create a smooth rounded sphere/pebble directly in bmesh with optional flat base and organic lumps."""
    tmp = bmesh.new()
    bmesh.ops.create_uvsphere(tmp, u_segments=segs, v_segments=rings, radius=1.0)
    rx, ry, rz = radii
    rot_m = Euler(rot_euler, "XYZ").to_matrix().to_4x4()
    cx, cy, cz = center
    for v in tmp.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        if flat_bottom > 0.0 and z < 0.0:
            z *= 1.0 - flat_bottom * 0.72
        if lump_amp > 0.0:
            n = (
                math.sin(x * 3.1 + lump_seed * 1.7) * math.cos(y * 2.9 - lump_seed)
                + 0.5 * math.sin(z * 4.3 + x * 2.1 + lump_seed * 2.3)
            )
            scale = 1.0 + lump_amp * n
            x *= scale
            y *= scale
            z *= scale
        p = Vector((x * rx, y * ry, z * rz))
        p = rot_m @ p + Vector((cx, cy, cz))
        v.co = p
    me = bpy.data.meshes.new("_tmp_sph")
    tmp.to_mesh(me)
    tmp.free()
    bm.from_mesh(me)
    bpy.data.meshes.remove(me)


def make_rounded_box(bm, center, size, bevel=0.025, segs=3, rot_euler=(0, 0, 0)):
    """Watertight rounded box with soft designer-toy bevels."""
    tmp = bmesh.new()
    bmesh.ops.create_cube(tmp, size=1.0)
    sx, sy, sz = size
    for v in tmp.verts:
        v.co.x *= sx
        v.co.y *= sy
        v.co.z *= sz
    b = min(bevel, min(sx, sy, sz) * 0.42)
    if b > 1e-4:
        bmesh.ops.bevel(
            tmp,
            geom=list(tmp.edges),
            offset=b,
            offset_type="OFFSET",
            segments=segs,
            profile=0.55,
            affect="EDGES",
            clamp_overlap=True,
        )
    rot_m = Euler(rot_euler, "XYZ").to_matrix().to_4x4()
    c_vec = Vector(center)
    for v in tmp.verts:
        v.co = (rot_m @ v.co) + c_vec
    me = bpy.data.meshes.new("_tmp_box")
    tmp.to_mesh(me)
    tmp.free()
    bm.from_mesh(me)
    bpy.data.meshes.remove(me)


def make_swept_tube(bm, points, radii, radial_segs=14, cap_rings=3, cross_scale=(1.0, 1.0)):
    """
    Parallel-transport swept tube with smooth hemispherical end-caps (zero coplanar pairs).
    Follows blender-organic-curves skill.
    """
    n_pts = len(points)
    assert n_pts >= 2
    pts = [Vector(p) for p in points]
    # Tangents
    tangents = []
    for i in range(n_pts):
        if i == 0:
            t = (pts[1] - pts[0]).normalized()
        elif i == n_pts - 1:
            t = (pts[-1] - pts[-2]).normalized()
        else:
            t = (pts[i + 1] - pts[i - 1]).normalized()
        if t.length < 1e-6:
            t = Vector((0, 0, 1))
        tangents.append(t)

    # Parallel transport frame
    up = Vector((0, 0, 1)) if abs(tangents[0].z) < 0.9 else Vector((1, 0, 0))
    n0 = tangents[0].cross(up).normalized()
    b0 = tangents[0].cross(n0).normalized()
    normals = [n0]
    binormals = [b0]
    for i in range(1, n_pts):
        prev_t, cur_t = tangents[i - 1], tangents[i]
        axis = prev_t.cross(cur_t)
        if axis.length > 1e-6:
            ang = math.acos(max(-1.0, min(1.0, prev_t.dot(cur_t))))
            rot = Matrix.Rotation(ang, 3, axis.normalized())
            ni = (rot @ normals[-1]).normalized()
        else:
            ni = normals[-1].copy()
        ni = (ni - cur_t * ni.dot(cur_t)).normalized()
        bi = cur_t.cross(ni).normalized()
        normals.append(ni)
        binormals.append(bi)

    sx, sy = cross_scale
    tmp = bmesh.new()
    rings = []

    # Start hemispherical cap
    p_start = pts[0]
    r_start = radii[0]
    t_start, n_start, b_start = tangents[0], normals[0], binormals[0]
    start_pole = tmp.verts.new(p_start - t_start * (r_start * 0.85))
    for k in range(cap_rings - 1, 0, -1):
        phi = (k / cap_rings) * (math.pi * 0.5)
        rc = math.cos(phi) * r_start
        off = -math.sin(phi) * r_start * 0.85
        ring = []
        for s in range(radial_segs):
            th = (s / radial_segs) * math.tau
            pos = p_start + t_start * off + n_start * (math.cos(th) * rc * sx) + b_start * (math.sin(th) * rc * sy)
            ring.append(tmp.verts.new(pos))
        rings.append(ring)

    # Main spine stations
    for i in range(n_pts):
        ring = []
        r = radii[i]
        for s in range(radial_segs):
            th = (s / radial_segs) * math.tau
            pos = pts[i] + normals[i] * (math.cos(th) * r * sx) + binormals[i] * (math.sin(th) * r * sy)
            ring.append(tmp.verts.new(pos))
        rings.append(ring)

    # End hemispherical cap
    p_end = pts[-1]
    r_end = radii[-1]
    t_end, n_end, b_end = tangents[-1], normals[-1], binormals[-1]
    for k in range(1, cap_rings):
        phi = (k / cap_rings) * (math.pi * 0.5)
        rc = math.cos(phi) * r_end
        off = math.sin(phi) * r_end * 0.85
        ring = []
        for s in range(radial_segs):
            th = (s / radial_segs) * math.tau
            pos = p_end + t_end * off + n_end * (math.cos(th) * rc * sx) + b_end * (math.sin(th) * rc * sy)
            ring.append(tmp.verts.new(pos))
        rings.append(ring)
    end_pole = tmp.verts.new(p_end + t_end * (r_end * 0.85))

    # Connect rings
    for s in range(radial_segs):
        sn = (s + 1) % radial_segs
        tmp.faces.new((start_pole, rings[0][sn], rings[0][s]))
    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        for s in range(radial_segs):
            sn = (s + 1) % radial_segs
            tmp.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
    last = rings[-1]
    for s in range(radial_segs):
        sn = (s + 1) % radial_segs
        tmp.faces.new((last[s], last[sn], end_pole))

    bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
    me = bpy.data.meshes.new("_tmp_tube")
    tmp.to_mesh(me)
    tmp.free()
    bm.from_mesh(me)
    bpy.data.meshes.remove(me)


def make_sculpted_leaf(bm, base_pos, length, width, thickness, yaw=0.0, pitch=0.35, bend=0.32, fold=0.18, steps=7):
    """Plump sculpted designer-toy leaf blade with smooth bevelled silhouette and zero coplanar cap pairs."""
    pts = []
    radii = []
    for i in range(steps + 1):
        # Keep stations strictly inside (0.05..0.95) so first/last rings never collapse onto end poles
        t = 0.05 + (i / steps) * 0.90
        y = t * length
        z = math.sin(t * math.pi) * length * bend * 0.35 - (t * t) * length * bend * 0.25
        w_env = math.sin(t * math.pi) ** 0.72
        r = max(0.012, w_env * width * 0.5)
        pts.append(Vector((0.0, y, z)))
        radii.append(r)

    tmp = bmesh.new()
    radial = 10
    rings = []
    for i in range(steps + 1):
        t = 0.05 + (i / steps) * 0.90
        if i == 0:
            tan = (pts[1] - pts[0]).normalized()
        elif i == steps:
            tan = (pts[-1] - pts[-2]).normalized()
        else:
            tan = (pts[i + 1] - pts[i - 1]).normalized()
        right = Vector((1, 0, 0))
        up = right.cross(tan).normalized()
        rw = radii[i]
        rt = max(0.008, thickness * 0.5 * (0.55 + 0.45 * math.sin(t * math.pi)))
        ring = []
        for s in range(radial):
            th = (s / radial) * math.tau
            cx = math.cos(th) * rw
            cz = math.sin(th) * rt + abs(math.cos(th)) * rw * fold * 0.30
            ring.append(tmp.verts.new(pts[i] + right * cx + up * cz))
        rings.append(ring)

    cap_ext = max(thickness * 0.75, 0.014)
    start_v = tmp.verts.new(pts[0] - (pts[1] - pts[0]).normalized() * cap_ext)
    end_v = tmp.verts.new(pts[-1] + (pts[-1] - pts[-2]).normalized() * cap_ext)
    for s in range(radial):
        sn = (s + 1) % radial
        tmp.faces.new((start_v, rings[0][sn], rings[0][s]))
    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        for s in range(radial):
            sn = (s + 1) % radial
            tmp.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
    for s in range(radial):
        sn = (s + 1) % radial
        tmp.faces.new((rings[-1][s], rings[-1][sn], end_v))

    bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
    rot_m = Euler((pitch, 0.0, yaw), "XYZ").to_matrix().to_4x4()
    offset = Vector(base_pos)
    for v in tmp.verts:
        v.co = (rot_m @ v.co) + offset
    me = bpy.data.meshes.new("_tmp_leaf")
    tmp.to_mesh(me)
    tmp.free()
    bm.from_mesh(me)
    bpy.data.meshes.remove(me)


def make_mushroom_cap(bm, center, radius, height, lip=0.018, segs=22, rings=10, rot_euler=(0, 0, 0)):
    """Chunky designer-toy rounded mushroom dome with smooth tucked underside rim (watertight)."""
    tmp = bmesh.new()
    # Lathe profile in (r, z) from top pole -> outer dome -> rounded lip -> recessed underside -> center
    profile = []
    # Top hemisphere
    for i in range(1, rings):
        t = i / rings
        ang = t * (math.pi * 0.5)
        r = math.sin(ang) * radius
        z = math.cos(ang) * height
        profile.append((r, z))
    # Rounded bottom lip curving smoothly inward
    profile.append((radius * 0.99, -lip * 0.15))
    profile.append((radius * 0.92, -lip * 0.72))
    profile.append((radius * 0.78, -lip * 0.92))
    profile.append((radius * 0.52, -lip * 0.65))
    profile.append((radius * 0.25, -lip * 0.42))

    top_pole = tmp.verts.new(Vector((0, 0, height)))
    bot_pole = tmp.verts.new(Vector((0, 0, -lip * 0.35)))
    v_rings = []
    for r, z in profile:
        ring = []
        for s in range(segs):
            th = (s / segs) * math.tau
            ring.append(tmp.verts.new(Vector((math.cos(th) * r, math.sin(th) * r, z))))
        v_rings.append(ring)

    for s in range(segs):
        sn = (s + 1) % segs
        tmp.faces.new((top_pole, v_rings[0][s], v_rings[0][sn]))
    for i in range(len(v_rings) - 1):
        r0, r1 = v_rings[i], v_rings[i + 1]
        for s in range(segs):
            sn = (s + 1) % segs
            tmp.faces.new((r0[s], r1[s], r1[sn], r0[sn]))
    last = v_rings[-1]
    for s in range(segs):
        sn = (s + 1) % segs
        tmp.faces.new((last[s], bot_pole, last[sn]))

    bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
    rot_m = Euler(rot_euler, "XYZ").to_matrix().to_4x4()
    c_vec = Vector(center)
    for v in tmp.verts:
        v.co = (rot_m @ v.co) + c_vec
    me = bpy.data.meshes.new("_tmp_cap")
    tmp.to_mesh(me)
    tmp.free()
    bm.from_mesh(me)
    bpy.data.meshes.remove(me)


def finalize_mesh(bm, name, mat_name, ground_ao=0.30, down_ao=0.22):
    """Clean topology, recalc normals, project UVs, bake soft designer-toy vertex AO, create mesh object."""
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bmesh.ops.dissolve_degenerate(bm, dist=1e-5, edges=bm.edges)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])

    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()

    # Smooth shading on all polygons
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))

    # Bake soft designer-toy vertex AO into COLOR_0 (vertex colors are multiplied by MaterialLibrary)
    col_attr = me.color_attributes.new(name="Color", type="BYTE_COLOR", domain="CORNER")
    zs = [v.co.z for v in me.vertices]
    z_min = min(zs) if zs else 0.0
    z_span = max(0.15, (max(zs) - z_min) if zs else 1.0)
    for poly in me.polygons:
        for li in poly.loop_indices:
            v = me.vertices[me.loops[li].vertex_index]
            h = max(0.0, min(1.0, (v.co.z - z_min) / min(0.35, z_span)))
            down = max(0.0, -v.normal.z)
            ao = 1.0 - ground_ao * (1.0 - h) ** 1.6 - down_ao * down * 0.65
            ao = max(0.58, min(1.0, ao))
            col_attr.data[li].color = (ao, ao, ao, 1.0)

    me.materials.append(get_material(mat_name))
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)

    # Non-overlapping Smart UV Project so UVs are clean, packed and bake-ready (0% UV overlap warnings)
    me.uv_layers.new(name="UVMap")
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66.0), island_margin=0.015, scale_to_bounds=True)
    bpy.ops.object.mode_set(mode="OBJECT")
    return ob


def ground_objects(objs, target_z=0.0):
    """Shift all objects together so their lowest vertex rests at target_z."""
    min_z = min(v.co.z for ob in objs for v in ob.data.vertices)
    dz = target_z - min_z
    if abs(dz) > 1e-6:
        for ob in objs:
            for v in ob.data.vertices:
                v.co.z += dz
            ob.data.update()


# ───────────────────────────────────────────────────────────── ASSET BUILDERS


def build_wooden_bridge():
    """
    Reusable arched honey-oak footbridge spanning X (-0.68..+0.68 m), clear deck width ~0.84 m along Y.
    Deck top rises gently from +0.025 m at ends to +0.125 m at center (matches walkableDeck arch).
    """
    bm_wood = bmesh.new()
    bm_dark = bmesh.new()

    span = 1.36
    half_span = span * 0.5
    deck_w = 0.84
    arch_h = 0.10
    base_y = 0.025

    def arch_z(x):
        u = min(1.0, abs(x) / half_span)
        return base_y + arch_h * (1.0 - u * u)

    # 9 plump bevelled deck planks spanning along Y, arrayed along X
    n_planks = 9
    plank_w = (span - 0.08) / n_planks
    for i in range(n_planks):
        t = (i + 0.5) / n_planks - 0.5
        x = t * (span - 0.10)
        z = arch_z(x) - 0.022
        # Slope tangent along X
        dx = 0.01
        slope = math.atan2(arch_z(x + dx) - arch_z(x - dx), 2 * dx)
        make_rounded_box(bm_wood, (x, 0.0, z), (plank_w * 0.86, deck_w, 0.044), bevel=0.014, segs=3, rot_euler=(0, -slope, 0))

    # Two thick curved side stringer beams resting flush on grass banks (z >= 0.0)
    for side in (-1.0, 1.0):
        y_beam = side * (deck_w * 0.5 + 0.02)
        pts = []
        rads = []
        for i in range(13):
            u = (i / 12.0) * 2.0 - 1.0
            x = u * (half_span - 0.09)
            z = max(0.032, arch_z(x) - 0.028)
            pts.append((x, y_beam, z))
            rads.append(0.034)
        make_swept_tube(bm_dark, pts, rads, radial_segs=12, cap_rings=2, cross_scale=(0.85, 0.92))

    # 4 corner posts (chunky bevelled square-rounded pillars with domed caps) + 2 center balusters per side
    post_y = deck_w * 0.5 + 0.05
    for side in (-1.0, 1.0):
        py = side * post_y
        for px in (-half_span + 0.09, half_span - 0.09):
            pz0 = 0.0
            ph = arch_z(px) + 0.30
            make_rounded_box(bm_dark, (px, py, pz0 + ph * 0.5), (0.088, 0.088, ph), bevel=0.026, segs=3)
            # Soft rounded cap
            make_bmesh_sphere(bm_wood, (px, py, pz0 + ph + 0.012), (0.054, 0.054, 0.030), segs=14, rings=8)
        # 2 middle vertical balusters
        for px in (-0.22, 0.22):
            pz0 = arch_z(px) - 0.01
            ph = 0.27
            make_rounded_box(bm_dark, (px, py, pz0 + ph * 0.5), (0.056, 0.056, ph), bevel=0.016, segs=2)
        # Arched top handrail & lower string rail
        for rail_z_off, rail_r in ((0.27, 0.036), (0.14, 0.024)):
            r_pts = []
            r_rads = []
            for i in range(15):
                u = (i / 14.0) * 2.0 - 1.0
                x = u * (half_span - 0.09)
                z = arch_z(x) + rail_z_off
                r_pts.append((x, py, z))
                r_rads.append(rail_r)
            make_swept_tube(bm_wood if rail_z_off > 0.2 else bm_dark, r_pts, r_rads, radial_segs=12, cap_rings=2, cross_scale=(0.85, 1.1))

    objs = [
        finalize_mesh(bm_wood, "Bridge_Wood", "bridge_wood", ground_ao=0.22),
        finalize_mesh(bm_dark, "Bridge_Frame", "bridge_wood_dark", ground_ao=0.28),
    ]
    ground_objects(objs, 0.0)
    return objs


def build_wooden_lantern():
    """
    Reusable curved shepherd-hook wooden garden lantern (~0.76 m tall) with silky-smooth 22-station arch and warm glowing globe.
    """
    bm_post = bmesh.new()
    bm_cap = bmesh.new()
    bm_globe = bmesh.new()

    # Smooth tapered vertical post + 15-station circular semicircular shepherd's hook (zero polygonal kinks!)
    pts = []
    rads = []
    # Vertical stem from z=0.02 to z=0.56
    for i in range(7):
        t = i / 6.0
        pts.append((0.0, 0.0, 0.02 + t * 0.54))
        rads.append(0.052 - 0.015 * t)
    # Semicircular shepherd hook arc centered at (0, -0.125, 0.56), radius = 0.125 m, angle 0 -> pi
    arc_r = 0.125
    arc_z0 = 0.56
    for i in range(1, 15):
        ang = (i / 14.0) * math.pi
        y = -arc_r + math.cos(ang) * arc_r
        z = arc_z0 + math.sin(ang) * arc_r
        pts.append((0.0, y, z))
        rads.append(0.037 - 0.010 * (i / 14.0))
    # Short vertical drop to lantern cap
    pts.append((0.0, -2.0 * arc_r, arc_z0 - 0.035))
    rads.append(0.025)
    make_swept_tube(bm_post, pts, rads, radial_segs=16, cap_rings=3)

    # Flared rounded wooden collar resting solidly at ground base
    make_bmesh_sphere(bm_post, (0.0, 0.0, 0.026), (0.074, 0.074, 0.034), segs=18, rings=10, flat_bottom=0.82)

    # Hanging lantern cap dome + small suspension ring
    lx, ly = 0.0, -2.0 * arc_r
    make_bmesh_sphere(bm_cap, (lx, ly, 0.515), (0.076, 0.076, 0.044), segs=18, rings=10, flat_bottom=0.55)
    make_bmesh_sphere(bm_cap, (lx, ly, 0.548), (0.028, 0.028, 0.026), segs=12, rings=8)

    # Plump glowing cream-gold teardrop lantern globe
    make_bmesh_sphere(bm_globe, (lx, ly, 0.435), (0.082, 0.082, 0.092), segs=18, rings=12)

    # Small wooden finial bead under globe
    make_bmesh_sphere(bm_cap, (lx, ly, 0.342), (0.034, 0.034, 0.022), segs=12, rings=8)

    objs = [
        finalize_mesh(bm_post, "Lantern_Post", "bridge_wood_dark", ground_ao=0.35),
        finalize_mesh(bm_cap, "Lantern_Cap", "bridge_wood", ground_ao=0.18),
        finalize_mesh(bm_globe, "Lantern_Globe", "lantern_globe", ground_ao=0.0, down_ao=0.0),
    ]
    ground_objects(objs, 0.0)
    return objs


def make_boulder(bm, center, radii, segs=20, rings=14, taper=0.28, lump_amp=0.055, lump_seed=1.0, rot_euler=(0, 0, 0)):
    """Grounded, wide-based designer-toy cliff boulder (broader at base, smoothly rounded crown, flat ground foot)."""
    tmp = bmesh.new()
    bmesh.ops.create_uvsphere(tmp, u_segments=segs, v_segments=rings, radius=1.0)
    rx, ry, rz = radii
    rot_m = Euler(rot_euler, "XYZ").to_matrix().to_4x4()
    cx, cy, cz = center
    for v in tmp.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        # Broaden lower half, gently taper crown like a sculpted clay cliff stone
        if z < 0.0:
            z *= 0.38
        t_h = max(0.0, min(1.0, (z + 0.38) / 1.38))
        broad = 1.0 + taper * (0.55 - t_h)
        n = (
            math.sin(x * 2.7 + lump_seed * 1.7) * math.cos(y * 2.5 - lump_seed)
            + 0.45 * math.sin(z * 3.8 + x * 1.9 + lump_seed * 2.1)
        )
        s = (1.0 + lump_amp * n) * broad
        p = Vector((x * rx * s, y * ry * s, z * rz * (1.0 + lump_amp * 0.5 * n)))
        v.co = (rot_m @ p) + Vector((cx, cy, cz))
    me = bpy.data.meshes.new("_tmp_bldr")
    tmp.to_mesh(me)
    tmp.free()
    bm.from_mesh(me)
    bpy.data.meshes.remove(me)


def build_spring_waterfall():
    """
    Reusable sculpted twin mossy boulder waterfall cliff (~0.88 m tall) with animated cascading
    turquoise sheet (`waterfall_sheet`), bubbly white splash foam puffs, and lavender/sage sprouts
    crowning the rock shoulders (matching concept reference).
    Faces -Y in Blender (+Z south in Three.js) so water pours straight into the A2 spring pool!
    """
    bm_stone = bmesh.new()
    bm_stone_dark = bmesh.new()
    bm_stone_light = bmesh.new()
    bm_moss = bmesh.new()
    bm_water = bmesh.new()
    bm_foam = bmesh.new()
    bm_bush = bmesh.new()
    bm_lav = bmesh.new()

    # Broad, sturdy sculpted cliff boulders framing the central waterfall channel (tapered wide base!)
    make_boulder(bm_stone, (-0.36, 0.06, 0.14), (0.34, 0.30, 0.48), taper=0.30, lump_seed=2.1)
    make_boulder(bm_stone, (0.36, 0.05, 0.15), (0.35, 0.30, 0.53), taper=0.30, lump_seed=4.7)
    make_boulder(bm_stone_dark, (0.0, 0.19, 0.16), (0.38, 0.25, 0.56), taper=0.22, lump_seed=7.3)
    # West shoulder lower mossy stepped boulder & flanking shoreline rocks
    make_boulder(bm_stone_light, (-0.56, -0.05, 0.08), (0.25, 0.23, 0.26), taper=0.25, lump_seed=9.1)
    make_boulder(bm_stone_light, (0.52, -0.10, 0.06), (0.19, 0.18, 0.19), taper=0.25, lump_seed=3.4)
    make_boulder(bm_stone_dark, (-0.42, -0.22, 0.05), (0.16, 0.15, 0.13), taper=0.22, lump_seed=5.2)

    # Hugging pillowy sage moss blankets nested smoothly onto the boulder crowns (tucked down cleanly into rock shoulders)
    make_bmesh_sphere(bm_moss, (-0.36, 0.06, 0.54), (0.23, 0.20, 0.095), segs=18, rings=10, flat_bottom=0.35, lump_amp=0.06, lump_seed=1.5)
    make_bmesh_sphere(bm_moss, (0.35, 0.05, 0.60), (0.24, 0.20, 0.10), segs=18, rings=10, flat_bottom=0.35, lump_amp=0.06, lump_seed=6.2)
    make_bmesh_sphere(bm_moss, (0.0, 0.21, 0.65), (0.24, 0.17, 0.09), segs=16, rings=10, flat_bottom=0.35, lump_amp=0.05, lump_seed=8.4)
    make_bmesh_sphere(bm_moss, (-0.56, -0.05, 0.28), (0.18, 0.16, 0.075), segs=16, rings=10, flat_bottom=0.35, lump_amp=0.06, lump_seed=3.9)

    # Sculpted curved thick waterfall sheet pouring over the top notch (z = 0.64 -> -0.08)
    wf_rows = 14
    wf_cols = 10
    wf_w = 0.35
    wf_thick = 0.055
    tmp_wf = bmesh.new()
    front_grid = []
    back_grid = []
    for r in range(wf_rows):
        t = r / (wf_rows - 1)
        if t < 0.22:
            u = t / 0.22
            y = 0.09 - 0.17 * u
            z = 0.65 - 0.05 * (u * u)
        else:
            u = (t - 0.22) / 0.78
            y = -0.08 - 0.14 * math.sin(u * math.pi * 0.5)
            z = 0.60 - 0.68 * (u ** 1.15)
        f_row = []
        b_row = []
        cur_w = wf_w * (0.94 + 0.15 * t)
        for c in range(wf_cols):
            s = (c / (wf_cols - 1)) * 2.0 - 1.0
            x = s * cur_w * 0.5
            flute = math.cos(s * math.pi * 0.5) * 0.022 + 0.008 * math.cos(s * math.pi * 3.0)
            f_row.append(tmp_wf.verts.new(Vector((x, y - flute, z))))
            b_row.append(tmp_wf.verts.new(Vector((x, y + wf_thick, z))))
        front_grid.append(f_row)
        back_grid.append(b_row)

    for r in range(wf_rows - 1):
        for c in range(wf_cols - 1):
            tmp_wf.faces.new((front_grid[r][c], front_grid[r + 1][c], front_grid[r + 1][c + 1], front_grid[r][c + 1]))
            tmp_wf.faces.new((back_grid[r][c], back_grid[r][c + 1], back_grid[r + 1][c + 1], back_grid[r + 1][c]))
    for r in range(wf_rows - 1):
        tmp_wf.faces.new((back_grid[r][0], back_grid[r + 1][0], front_grid[r + 1][0], front_grid[r][0]))
        tmp_wf.faces.new((front_grid[r][-1], front_grid[r + 1][-1], back_grid[r + 1][-1], back_grid[r][-1]))
    for c in range(wf_cols - 1):
        tmp_wf.faces.new((back_grid[0][c], front_grid[0][c], front_grid[0][c + 1], back_grid[0][c + 1]))
        tmp_wf.faces.new((front_grid[-1][c], back_grid[-1][c], back_grid[-1][c + 1], front_grid[-1][c + 1]))
    bmesh.ops.recalc_face_normals(tmp_wf, faces=tmp_wf.faces)
    me_wf = bpy.data.meshes.new("_tmp_wf")
    tmp_wf.to_mesh(me_wf)
    tmp_wf.free()
    bm_water.from_mesh(me_wf)
    bpy.data.meshes.remove(me_wf)

    # Bubbly designer-toy splash foam puffs sitting right at the pool waterline
    foam_puffs = [
        (0.0, -0.24, -0.02, 0.115, 0.095, 0.082),
        (-0.12, -0.23, -0.03, 0.095, 0.085, 0.070),
        (0.12, -0.23, -0.03, 0.095, 0.085, 0.070),
        (-0.21, -0.21, -0.04, 0.068, 0.065, 0.052),
        (0.21, -0.21, -0.04, 0.068, 0.065, 0.052),
        (0.0, -0.31, -0.045, 0.075, 0.065, 0.048),
    ]
    for fx, fy, fz, rx, ry, rz in foam_puffs:
        make_bmesh_sphere(bm_foam, (fx, fy, fz), (rx, ry, rz), segs=14, rings=10, flat_bottom=0.45)

    # Prominent lavender & sage tufts crowning the rock shoulders ABOVE the moss (clearly visible from front & 3/4!)
    for bx, by, bz, base_yaw in ((-0.54, -0.02, 0.34, 0.85), (0.44, 0.04, 0.66, -0.85)):
        for k, (dyaw, pitch, l, w) in enumerate(((0.0, 1.18, 0.26, 0.082), (0.55, 0.92, 0.22, 0.072), (-0.55, 0.96, 0.21, 0.070))):
            ya = base_yaw + dyaw
            make_sculpted_leaf(bm_lav, (bx + math.sin(ya) * 0.025, by + math.cos(ya) * 0.025, bz + k * 0.008), l, w, 0.028, yaw=ya, pitch=pitch, bend=0.20)
        for k, (dyaw, pitch, l, w) in enumerate(((0.42, 0.58, 0.22, 0.085), (-0.42, 0.54, 0.21, 0.080))):
            ya = base_yaw + dyaw
            make_sculpted_leaf(bm_bush, (bx + math.sin(ya) * 0.035, by + math.cos(ya) * 0.035, bz - 0.015 + k * 0.008), l, w, 0.026, yaw=ya, pitch=pitch, bend=0.28)

    objs = [
        finalize_mesh(bm_stone, "Waterfall_Rocks", "stone", ground_ao=0.35),
        finalize_mesh(bm_stone_dark, "Waterfall_RocksDark", "stone_dark", ground_ao=0.38),
        finalize_mesh(bm_stone_light, "Waterfall_RocksLight", "stone_light", ground_ao=0.32),
        finalize_mesh(bm_moss, "Waterfall_Moss", "moss", ground_ao=0.18),
        finalize_mesh(bm_water, "Waterfall_Sheet", "waterfall_sheet", ground_ao=0.05, down_ao=0.05),
        finalize_mesh(bm_foam, "Waterfall_Foam", "waterfall_foam", ground_ao=0.08, down_ao=0.08),
        finalize_mesh(bm_bush, "Waterfall_Leaves", "bush_b", ground_ao=0.20),
        finalize_mesh(bm_lav, "Waterfall_Sprouts", "lavender_sprout", ground_ao=0.15),
    ]
    return objs


def build_cozy_nest():
    """
    Reusable sculpted ivory-clay creature shelter dome (~0.92 m tall, ~1.06 m wide) with
    a TRUE deep hollow arched interior alcove facing -Y (+Z in Three.js), flush rounded clay walls,
    overlapping sage leaf roof crown, and cozy woven honey-gold nest basket with pillowy tufted cushion inside.
    """
    bm_dome = bmesh.new()
    bm_leaf_a = bmesh.new()
    bm_leaf_b = bmesh.new()
    bm_basket = bmesh.new()
    bm_cushion = bmesh.new()

    r_out = 0.53
    r_in = 0.41
    h_out = 0.88
    h_in = 0.72

    def make_flat_bottom_dome(rad_xy, height_z, z_base, segs, rings):
        bm_d = bmesh.new()
        top_v = bm_d.verts.new(Vector((0.0, 0.0, z_base + height_z)))
        bot_v = bm_d.verts.new(Vector((0.0, 0.0, z_base)))
        v_rings = []
        for r_i in range(1, rings + 1):
            t = r_i / rings
            phi = t * (math.pi * 0.5)
            cz = z_base + (math.cos(phi) ** 0.86) * height_z
            cr = math.sin(phi) * rad_xy * (1.0 - 0.03 * (t ** 2))
            ring = []
            for s in range(segs):
                th = (s / segs) * math.tau
                ring.append(bm_d.verts.new(Vector((math.cos(th) * cr, math.sin(th) * cr, cz))))
            v_rings.append(ring)
        for s in range(segs):
            sn = (s + 1) % segs
            bm_d.faces.new((top_v, v_rings[0][s], v_rings[0][sn]))
        for r_i in range(len(v_rings) - 1):
            r0, r1 = v_rings[r_i], v_rings[r_i + 1]
            for s in range(segs):
                sn = (s + 1) % segs
                bm_d.faces.new((r0[s], r1[s], r1[sn], r0[sn]))
        last = v_rings[-1]
        for s in range(segs):
            sn = (s + 1) % segs
            bm_d.faces.new((last[s], bot_v, last[sn]))
        bmesh.ops.recalc_face_normals(bm_d, faces=bm_d.faces)
        return bm_d

    # 1. Outer solid sculpted igloo dome
    tmp_o = make_flat_bottom_dome(r_out, h_out, 0.0, segs=26, rings=12)
    me_o = bpy.data.meshes.new("_nest_outer")
    tmp_o.to_mesh(me_o)
    tmp_o.free()
    outer_ob = bpy.data.objects.new("_nest_outer", me_o)
    bpy.context.collection.objects.link(outer_ob)

    # 2. Cutter A (single manifold shell): hollow inner dome chamber
    tmp_ca = make_flat_bottom_dome(r_in, h_in, 0.045, segs=22, rings=10)
    me_ca = bpy.data.meshes.new("_nest_cutter_chamber")
    tmp_ca.to_mesh(me_ca)
    tmp_ca.free()
    cutter_a = bpy.data.objects.new("_nest_cutter_chamber", me_ca)
    bpy.context.collection.objects.link(cutter_a)

    # 3. Cutter B (single manifold shell): arched front entrance tunnel (y = +0.06 out to y = -0.82)
    arch_profile = []
    arch_w = 0.36
    arch_h = 0.56
    for i in range(15):
        ang = (i / 14.0) * math.pi  # +X -> arch top -> -X
        arch_profile.append((math.cos(ang) * arch_w, 0.045 + math.sin(ang) * arch_h))
    bm_t = bmesh.new()
    t_rings = [[bm_t.verts.new(Vector((px, yv, pz))) for (px, pz) in arch_profile] for yv in (0.06, -0.36, -0.82)]
    n_p = len(arch_profile)
    for yi in range(len(t_rings) - 1):
        r0, r1 = t_rings[yi], t_rings[yi + 1]
        for i in range(n_p):
            inext = (i + 1) % n_p
            bm_t.faces.new((r0[i], r1[i], r1[inext], r0[inext]))
    bm_t.faces.new(list(reversed(t_rings[0])))
    bm_t.faces.new(list(t_rings[-1]))
    bmesh.ops.triangulate(bm_t, faces=[f for f in bm_t.faces if len(f.verts) > 4])
    bmesh.ops.recalc_face_normals(bm_t, faces=bm_t.faces)
    me_cb = bpy.data.meshes.new("_nest_cutter_arch")
    bm_t.to_mesh(me_cb)
    bm_t.free()
    cutter_b = bpy.data.objects.new("_nest_cutter_arch", me_cb)
    bpy.context.collection.objects.link(cutter_b)

    # Apply TWO clean sequential Exact Booleans (zero self-intersection in cutters -> crisp deep hollow interior!)
    for name_m, cut_ob in (("CarveChamber", cutter_a), ("CarveArch", cutter_b)):
        mod = outer_ob.modifiers.new(name=name_m, type="BOOLEAN")
        mod.operation = "DIFFERENCE"
        mod.solver = "EXACT"
        mod.object = cut_ob
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    eval_ob = outer_ob.evaluated_get(deps)
    eval_me = eval_ob.to_mesh()
    bm_dome.from_mesh(eval_me)
    eval_ob.to_mesh_clear()
    for ob_rm, me_rm in ((outer_ob, me_o), (cutter_a, me_ca), (cutter_b, me_cb)):
        bpy.data.objects.remove(ob_rm, do_unlink=True)
        bpy.data.meshes.remove(me_rm)

    # Softly bevel the carved doorway & base edges (> 52° crease) for plush ceramic designer-toy softness
    bmesh.ops.remove_doubles(bm_dome, verts=bm_dome.verts, dist=5e-4)
    bmesh.ops.recalc_face_normals(bm_dome, faces=bm_dome.faces)
    sharp_edges = [e for e in bm_dome.edges if len(e.link_faces) == 2 and e.calc_face_angle(0.0) > math.radians(52.0)]
    if sharp_edges:
        bmesh.ops.bevel(
            bm_dome,
            geom=sharp_edges,
            offset=0.014,
            offset_type="OFFSET",
            segments=2,
            profile=0.55,
            affect="EDGES",
            clamp_overlap=True,
        )

    # Crown of 7 overlapping chunky sculpted sage leaves draping cleanly over the dome roof (matching concept!)
    leaf_specs = [
        (0.0, -0.02, 0.87, 0.0, -0.32, 0.45, 0.23, bm_leaf_b),
        (0.06, -0.04, 0.86, 0.72, -0.44, 0.43, 0.21, bm_leaf_a),
        (-0.06, -0.04, 0.86, -0.72, -0.44, 0.43, 0.21, bm_leaf_b),
        (0.08, 0.05, 0.85, 1.55, -0.46, 0.41, 0.20, bm_leaf_b),
        (-0.08, 0.05, 0.85, -1.55, -0.46, 0.41, 0.20, bm_leaf_a),
        (0.04, 0.08, 0.85, 2.45, -0.45, 0.39, 0.19, bm_leaf_a),
        (-0.04, 0.08, 0.85, -2.45, -0.45, 0.39, 0.19, bm_leaf_b),
    ]
    for lx, ly, lz, yaw, pitch, ll, lw, target_bm in leaf_specs:
        make_sculpted_leaf(target_bm, (lx, ly, lz), ll, lw, 0.046, yaw=yaw + math.pi, pitch=pitch, bend=0.48, fold=0.14)

    # Cozy woven golden-honey nest basket sitting prominently inside the open arched cave (y = -0.10)
    nx, ny = 0.0, -0.10
    for tier, (tz, tr, bead_r, count) in enumerate(((0.085, 0.265, 0.054, 14), (0.145, 0.285, 0.052, 16))):
        for k in range(count):
            th = (k / count) * math.tau + tier * 0.2
            bx = nx + math.cos(th) * tr
            by = ny + math.sin(th) * tr * 0.88
            make_bmesh_sphere(bm_basket, (bx, by, tz), (bead_r * 1.15, bead_r * 0.95, bead_r * 0.82), segs=12, rings=8, rot_euler=(0, 0, th))

    # Plump tufted cream-peach sleeping cushion clearly visible inside the basket
    make_bmesh_sphere(bm_cushion, (nx, ny, 0.11), (0.25, 0.22, 0.080), segs=18, rings=10, flat_bottom=0.5)
    tuft_pts = [
        (0.0, 0.0, 0.17, 0.082),
        (0.115, 0.04, 0.16, 0.072),
        (-0.115, 0.04, 0.16, 0.072),
        (0.075, -0.09, 0.16, 0.070),
        (-0.075, -0.09, 0.16, 0.070),
        (0.0, 0.115, 0.16, 0.068),
    ]
    for tx, ty, tz, tr in tuft_pts:
        make_bmesh_sphere(bm_cushion, (nx + tx, ny + ty, tz), (tr, tr * 0.92, tr * 0.68), segs=14, rings=8)

    objs = [
        finalize_mesh(bm_dome, "Nest_Dome", "nest_dome", ground_ao=0.30, down_ao=0.25),
        finalize_mesh(bm_leaf_a, "Nest_LeavesA", "leaf_a", ground_ao=0.18),
        finalize_mesh(bm_leaf_b, "Nest_LeavesB", "leaf_b", ground_ao=0.15),
        finalize_mesh(bm_basket, "Nest_Basket", "nest_basket", ground_ao=0.26),
        finalize_mesh(bm_cushion, "Nest_Cushion", "nest_cushion", ground_ao=0.12),
    ]
    ground_objects(objs, 0.0)
    return objs


def build_mushroom_pastel_cluster():
    """
    Reusable designer-toy pastel lavender spotted mushroom cluster + baby pink mushrooms (~0.29 m tall).
    """
    bm_stem = bmesh.new()
    bm_cap = bmesh.new()
    bm_spot = bmesh.new()
    bm_pink = bmesh.new()
    bm_stone = bmesh.new()
    bm_leaf = bmesh.new()

    # 3 main spotted lavender toadstools: hero center + medium left + medium right
    mushrooms = [
        (0.0, 0.02, 0.175, 0.135, 0.098, 0.044, (0.04, 0.03, 0.0), 6),
        (-0.145, -0.075, 0.115, 0.088, 0.066, 0.030, (0.08, -0.14, 0.0), 5),
        (0.145, -0.055, 0.105, 0.080, 0.060, 0.028, (-0.06, 0.15, 0.0), 5),
    ]
    for mx, my, stem_h, cap_r, cap_h, stem_r, rot, n_spots in mushrooms:
        rot_m = Euler(rot, "XYZ").to_matrix()
        # Slightly bulbous chubby stem
        pts = [
            Vector((mx, my, 0.015)),
            Vector((mx, my, 0.015)) + rot_m @ Vector((0, 0, stem_h * 0.45)),
            Vector((mx, my, 0.015)) + rot_m @ Vector((0, 0, stem_h * 0.95)),
        ]
        make_swept_tube(bm_stem, pts, [stem_r * 1.18, stem_r * 0.95, stem_r * 0.85], radial_segs=14, cap_rings=2)
        cap_base = Vector((mx, my, 0.015)) + rot_m @ Vector((0, 0, stem_h * 0.88))
        make_mushroom_cap(bm_cap, cap_base, cap_r, cap_h, lip=cap_r * 0.16, segs=22, rings=10, rot_euler=rot)
        # Cream polka dots embedded cleanly onto cap dome surface
        top_p = cap_base + rot_m @ Vector((0, 0, cap_h * 0.93))
        make_bmesh_sphere(bm_spot, top_p, (cap_r * 0.18, cap_r * 0.18, cap_r * 0.08), segs=12, rings=8, rot_euler=rot)
        for k in range(n_spots):
            th = (k / n_spots) * math.tau + 0.35
            phi = 0.72
            loc = Vector((math.cos(th) * math.sin(phi) * cap_r * 0.95, math.sin(th) * math.sin(phi) * cap_r * 0.95, math.cos(phi) * cap_h * 0.95))
            sp = cap_base + rot_m @ loc
            sr = cap_r * (0.16 if k % 2 == 0 else 0.13)
            make_bmesh_sphere(bm_spot, sp, (sr, sr, sr * 0.65), segs=10, rings=6)

    # 3 tiny cute pink baby mushrooms tucked in front
    for bx, by, bh, br in ((0.03, -0.145, 0.068, 0.032), (0.095, -0.165, 0.052, 0.025), (-0.025, -0.17, 0.044, 0.022)):
        make_swept_tube(bm_stem, [(bx, by, 0.01), (bx, by, bh)], [br * 0.42, br * 0.35], radial_segs=10, cap_rings=2)
        make_mushroom_cap(bm_pink, (bx, by, bh * 0.9), br, br * 0.82, lip=br * 0.18, segs=14, rings=8)

    # Small rounded pebbles & chunky green leaves anchoring the cluster
    make_bmesh_sphere(bm_stone, (-0.06, -0.12, 0.028), (0.055, 0.048, 0.034), segs=12, rings=8, flat_bottom=0.55)
    make_bmesh_sphere(bm_stone, (0.16, 0.05, 0.022), (0.044, 0.038, 0.028), segs=12, rings=8, flat_bottom=0.55)
    for yaw, pitch, ll in ((0.4, 0.65, 0.13), (2.2, 0.60, 0.14), (3.9, 0.58, 0.13), (5.3, 0.62, 0.12)):
        make_sculpted_leaf(bm_leaf, (math.sin(yaw) * 0.12, math.cos(yaw) * 0.10, 0.02), ll, 0.048, 0.018, yaw=yaw, pitch=pitch, bend=0.25)

    objs = [
        finalize_mesh(bm_stem, "Mush_Stems", "mush_stem", ground_ao=0.35),
        finalize_mesh(bm_cap, "Mush_Caps", "mush_lavender", ground_ao=0.18),
        finalize_mesh(bm_spot, "Mush_Spots", "mush_spot", ground_ao=0.08),
        finalize_mesh(bm_pink, "Mush_BabyPink", "mush_pink", ground_ao=0.18),
        finalize_mesh(bm_stone, "Mush_Pebbles", "stone_light", ground_ao=0.32),
        finalize_mesh(bm_leaf, "Mush_Leaves", "bush_b", ground_ao=0.24),
    ]
    ground_objects(objs, 0.0)
    return objs


def build_dream_flower_cluster():
    """
    Reusable sculptural Dream Garden wildflower cluster (~0.48 m tall):
    hero 5-petal white star blossom, tall lavender bud spikes, lilac companion bloom,
    chunky sage leaves and rounded lavender-grey garden stone.
    """
    bm_white = bmesh.new()
    bm_lilac = bmesh.new()
    bm_center = bmesh.new()
    bm_bud = bmesh.new()
    bm_leaf_a = bmesh.new()
    bm_leaf_b = bmesh.new()
    bm_stone = bmesh.new()

    # Hero white 5-petal star lily nestled low among the sage leaves facing slightly toward viewer (-Y, tilted up)
    hero_center = Vector((-0.02, -0.05, 0.165))
    hero_rot = Euler((-0.48, 0.08, 0.15), "XYZ").to_matrix()
    make_swept_tube(bm_leaf_a, [(-0.02, 0.0, 0.015), (-0.02, -0.025, 0.09), tuple(hero_center)], [0.022, 0.019, 0.017], radial_segs=10, cap_rings=2)
    make_bmesh_sphere(bm_center, hero_center, (0.044, 0.044, 0.032), segs=14, rings=10)
    for k in range(5):
        ang = (k / 5.0) * math.tau + 0.3
        # Plump tapered star petal
        p_pts = []
        p_rads = []
        for s in range(6):
            t = s / 5.0
            loc = Vector((math.cos(ang) * (0.025 + t * 0.128), math.sin(ang) * (0.025 + t * 0.128), math.sin(t * math.pi) * 0.018 - t * 0.01))
            p_pts.append(hero_center + hero_rot @ loc)
            p_rads.append(0.018 + 0.028 * math.sin(t * math.pi) ** 0.75)
        make_swept_tube(bm_white, p_pts, p_rads, radial_segs=10, cap_rings=2, cross_scale=(1.15, 0.52))

    # Companion lilac 5-petal blossom nestled on the right (+X)
    c2 = Vector((0.165, -0.04, 0.13))
    c2_rot = Euler((-0.38, -0.22, -0.2), "XYZ").to_matrix()
    make_swept_tube(bm_leaf_a, [(0.12, 0.0, 0.015), tuple(c2)], [0.017, 0.014], radial_segs=10, cap_rings=2)
    make_bmesh_sphere(bm_center, c2, (0.030, 0.030, 0.022), segs=12, rings=8)
    for k in range(5):
        ang = (k / 5.0) * math.tau + 0.1
        p_pts = []
        p_rads = []
        for s in range(5):
            t = s / 4.0
            loc = Vector((math.cos(ang) * (0.018 + t * 0.085), math.sin(ang) * (0.018 + t * 0.085), math.sin(t * math.pi) * 0.012))
            p_pts.append(c2 + c2_rot @ loc)
            p_rads.append(0.013 + 0.020 * math.sin(t * math.pi) ** 0.75)
        make_swept_tube(bm_lilac, p_pts, p_rads, radial_segs=10, cap_rings=2, cross_scale=(1.15, 0.52))

    # Two graceful arching lavender bud-spike stalks fanning naturally behind the blossoms (~0.42 m tall)
    spikes = [
        ((-0.06, 0.05, 0.015), (-0.11, 0.04, 0.22), (-0.18, 0.01, 0.39), 4),
        ((0.06, 0.06, 0.015), (0.11, 0.05, 0.21), (0.17, 0.02, 0.37), 4),
    ]
    for p0, p1, p2, n_buds in spikes:
        make_swept_tube(bm_leaf_a, [p0, p1, p2], [0.020, 0.016, 0.012], radial_segs=10, cap_rings=2)
        v0, v1, v2 = Vector(p0), Vector(p1), Vector(p2)
        for b in range(n_buds):
            t = 0.52 + (b / max(1, n_buds - 1)) * 0.48
            bp = (1 - t) ** 2 * v0 + 2 * (1 - t) * t * v1 + t ** 2 * v2
            br = 0.044 * (1.12 - 0.28 * (b / n_buds))
            make_bmesh_sphere(bm_bud, bp + Vector((0, 0, 0.02)), (br * 0.78, br * 0.78, br * 1.35), segs=12, rings=8)

    # Chunky sage leaves fanning around the base
    for k, (yaw, pitch, ll, lw) in enumerate((
        (0.25, 0.65, 0.24, 0.085),
        (1.15, 0.55, 0.22, 0.082),
        (2.35, 0.62, 0.25, 0.090),
        (3.50, 0.58, 0.23, 0.084),
        (4.65, 0.60, 0.22, 0.080),
        (5.55, 0.55, 0.21, 0.078),
    )):
        target = bm_leaf_a if k % 2 == 0 else bm_leaf_b
        make_sculpted_leaf(target, (math.sin(yaw) * 0.06, math.cos(yaw) * 0.06, 0.02), ll, lw, 0.024, yaw=yaw, pitch=pitch, bend=0.32)

    # Small rounded lavender-grey garden boulder anchoring the front-left corner
    make_bmesh_sphere(bm_stone, (-0.17, -0.11, 0.065), (0.115, 0.095, 0.078), segs=14, rings=10, flat_bottom=0.55, lump_amp=0.05, lump_seed=3.3)

    objs = [
        finalize_mesh(bm_white, "Dream_HeroPetal", "petal_white", ground_ao=0.14),
        finalize_mesh(bm_lilac, "Dream_LilacPetal", "petal_lilac", ground_ao=0.14),
        finalize_mesh(bm_center, "Dream_Centers", "flower_center", ground_ao=0.12),
        finalize_mesh(bm_bud, "Dream_LavenderBuds", "moonbell_petal", ground_ao=0.16),
        finalize_mesh(bm_leaf_a, "Dream_LeavesA", "bush_a", ground_ao=0.25),
        finalize_mesh(bm_leaf_b, "Dream_LeavesB", "bush_b", ground_ao=0.22),
        finalize_mesh(bm_stone, "Dream_Rock", "stone", ground_ao=0.32),
    ]
    ground_objects(objs, 0.0)
    return objs


def build_moonbell_sprout():
    """Reusable lavender-petal botanical accent tuft (~0.25 m tall) recurring across Moonbell Springs."""
    bm_lav = bmesh.new()
    bm_leaf = bmesh.new()
    bm_stone = bmesh.new()

    for k, (yaw, pitch, ll, lw) in enumerate(((0.0, 1.12, 0.24, 0.072), (0.72, 0.92, 0.20, 0.064), (-0.72, 0.95, 0.21, 0.066))):
        make_sculpted_leaf(bm_lav, (math.sin(yaw) * 0.022, math.cos(yaw) * 0.022, 0.018 + k * 0.006), ll, lw, 0.026, yaw=yaw, pitch=pitch, bend=0.18)
    for k, (yaw, pitch, ll, lw) in enumerate(((0.45, 0.52, 0.19, 0.068), (2.45, 0.55, 0.18, 0.065), (4.45, 0.50, 0.19, 0.066))):
        make_sculpted_leaf(bm_leaf, (math.sin(yaw) * 0.032, math.cos(yaw) * 0.032, 0.015 + k * 0.005), ll, lw, 0.024, yaw=yaw, pitch=pitch, bend=0.30)
    make_bmesh_sphere(bm_stone, (0.07, -0.05, 0.025), (0.048, 0.042, 0.030), segs=12, rings=8, flat_bottom=0.55)

    objs = [
        finalize_mesh(bm_lav, "Sprout_Lavender", "lavender_sprout", ground_ao=0.20),
        finalize_mesh(bm_leaf, "Sprout_Leaves", "bush_b", ground_ao=0.25),
        finalize_mesh(bm_stone, "Sprout_Pebble", "stone_light", ground_ao=0.32),
    ]
    ground_objects(objs, 0.0)
    return objs


def build_lavender_berry_bush():
    """Reusable compact leafy shrub topped with plump pastel-lavender berries (~0.34 m tall, C3 & B1 accent)."""
    bm_leaf_a = bmesh.new()
    bm_leaf_b = bmesh.new()
    bm_berry = bmesh.new()

    # Compact rounded shrub rosette of sculpted leaves
    for k in range(7):
        yaw = (k / 7.0) * math.tau + 0.2
        target = bm_leaf_a if k % 2 == 0 else bm_leaf_b
        make_sculpted_leaf(target, (math.sin(yaw) * 0.04, math.cos(yaw) * 0.04, 0.02), 0.24, 0.092, 0.028, yaw=yaw, pitch=0.58 + (k % 2) * 0.14, bend=0.30)
    # 3 plump pastel lavender berries rising gently on tiny stems
    for bx, by, bz, br in ((0.0, -0.02, 0.24, 0.058), (-0.095, 0.04, 0.21, 0.048), (0.09, 0.05, 0.20, 0.046)):
        make_swept_tube(bm_leaf_a, [(bx * 0.4, by * 0.4, 0.03), (bx, by, bz - br * 0.5)], [0.015, 0.012], radial_segs=8, cap_rings=2)
        make_bmesh_sphere(bm_berry, (bx, by, bz), (br, br, br * 0.96), segs=14, rings=10)

    objs = [
        finalize_mesh(bm_leaf_a, "BerryBush_LeavesA", "bush_a", ground_ao=0.25),
        finalize_mesh(bm_leaf_b, "BerryBush_LeavesB", "bush_b", ground_ao=0.22),
        finalize_mesh(bm_berry, "BerryBush_Berries", "mush_lavender", ground_ao=0.14),
    ]
    ground_objects(objs, 0.0)
    return objs


def build_stepping_stones():
    """Reusable curved trio of chunky rounded cream stepping stones (~0.05 m tall, passable) with crisp ~3 cm grass gaps."""
    stones = [
        ("Stepping_Stone_1", "path_stone", -0.29, -0.065, 0.142, 0.108, 0.030, 0.22),
        ("Stepping_Stone_2", "path_stone_alt", 0.0, 0.035, 0.150, 0.114, 0.032, -0.14),
        ("Stepping_Stone_3", "path_stone", 0.285, -0.045, 0.136, 0.102, 0.028, 0.35),
    ]
    objs = []
    for name, mat, sx, sy, rx, ry, rz, yaw in stones:
        bm = bmesh.new()
        make_bmesh_sphere(bm, (sx, sy, rz * 0.45), (rx, ry, rz), segs=16, rings=10, flat_bottom=0.65, lump_amp=0.03, lump_seed=sx * 7 + 2, rot_euler=(0, 0, yaw))
        objs.append(finalize_mesh(bm, name, mat, ground_ao=0.22))
    ground_objects(objs, 0.0)
    return objs


ASSETS = {
    "wooden_bridge": build_wooden_bridge,
    "wooden_lantern": build_wooden_lantern,
    "spring_waterfall": build_spring_waterfall,
    "cozy_nest": build_cozy_nest,
    "mushroom_pastel_cluster": build_mushroom_pastel_cluster,
    "dream_flower_cluster": build_dream_flower_cluster,
    "moonbell_sprout": build_moonbell_sprout,
    "lavender_berry_bush": build_lavender_berry_bush,
    "stepping_stones": build_stepping_stones,
}


def run_qa(qa_mod, names):
    return qa_mod.run(objects=names, profile="game", eps=0.001, tol=0.04)


def main():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    root = os.getcwd()
    for i, a in enumerate(argv):
        if a == "--root" and i + 1 < len(argv):
            root = argv[i + 1]

    blend_dir = os.path.join(root, "assets", "environment", "moonbell")
    glb_dir = os.path.join(root, "public", "assets", "environment", "moonbell")
    qa_dir = os.path.join(root, "reports", "moonbell-springs", "blender-qa")
    os.makedirs(blend_dir, exist_ok=True)
    os.makedirs(glb_dir, exist_ok=True)
    os.makedirs(qa_dir, exist_ok=True)

    qa_scripts = os.path.join(root, ".claude", "skills", "blender-asset-qa", "scripts")
    sys.path.insert(0, qa_scripts)
    import qa_check  # type: ignore

    summary = {}
    for asset_id, builder in ASSETS.items():
        clear_scene()
        objs = builder()
        bpy.context.view_layer.update()

        names = [ob.name for ob in objs]
        qa_res = run_qa(qa_check, names)

        # Measure combined metric bounds and triangle count
        all_pts = [ob.matrix_world @ v.co for ob in objs for v in ob.data.vertices]
        mins = [min(p[i] for p in all_pts) for i in range(3)]
        maxs = [max(p[i] for p in all_pts) for i in range(3)]
        dims = [round(maxs[i] - mins[i], 4) for i in range(3)]
        tris = sum(len(ob.data.polygons) for ob in objs)  # polygons are tris/quads; exact tri count below
        exact_tris = sum(len(p.vertices) - 2 for ob in objs for p in ob.data.polygons)

        blend_path = os.path.join(blend_dir, f"{asset_id}.blend")
        glb_path = os.path.join(glb_dir, f"{asset_id}.glb")
        bpy.ops.object.select_all(action="DESELECT")
        for ob in objs:
            ob.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        bpy.ops.wm.save_as_mainfile(filepath=blend_path)
        bpy.ops.export_scene.gltf(
            filepath=glb_path,
            export_format="GLB",
            use_selection=True,
            export_yup=True,
            export_apply=True,
            export_normals=True,
            export_texcoords=True,
            export_vertex_color="ACTIVE",
            export_all_vertex_colors=True,
        )

        summary[asset_id] = {
            "blend": os.path.relpath(blend_path, root).replace("\\", "/"),
            "glb": os.path.relpath(glb_path, root).replace("\\", "/"),
            "glbBytes": os.path.getsize(glb_path),
            "objects": names,
            "materials": [ob.data.materials[0].name for ob in objs],
            "triangles": exact_tris,
            "boundsM": {"min": [round(x, 4) for x in mins], "max": [round(x, 4) for x in maxs], "dimensions": dims},
            "qaPass": bool(qa_res.get("pass")),
            "qaErrors": qa_res.get("errors", []),
            "qaWarnings": qa_res.get("warnings", []),
        }

    report_path = os.path.join(qa_dir, "blender-build-report.json")
    with open(report_path, "w", encoding="utf-8") as f:
        json.dump(summary, f, indent=2)
    print("@@JSON@@" + json.dumps(summary))


if __name__ == "__main__":
    main()
