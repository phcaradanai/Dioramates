"""Build PUD-009 Pearlescent Q4 — Revision 03 (Puddlim Family Legendary-First Golden Base Pilot).

Revision 03 visual defect resolution (after R02 human rejection):
  1. Feet (Revert R02 cylinder regression -> R01 rounded ovoid base):
     - Soft, plump, egg-shaped rounded nubs with continuous convex curvature and minimal bottom
       cushion flattening at z = 0.0 (ZERO vertical walls, cylinders, or furniture-leg pegs).
     - Upper ~45% embedded cleanly inside the body with an internal upper dome for walk/hop safety.
     - Color smoothly blends from exact adjacent belly color (`eval_body_base_srgb`) to soft pearl tips.
  2. Head Pearls (Actual Natural Pearl Luster):
     - Smooth plump ovoid pearls with richer mid-pastel nacre body tone (NOT washed-out white),
       high-gloss clearcoat (Coat Weight 1.0, Coat Roughness 0.022, IOR 1.60), satin nacre base
       (Roughness 0.14), and lavender/pink/cyan orient so crisp bright white specular catchlights pop.
  3. Tail (Full 3D Sculpted Seashell Reconstruction):
     - All-quad closed manifold sculpted 4-lobe seashell (ZERO UV-sphere outer-rim pinching!).
     - Broad ~134° upright fan matching Sheet 09 proportions, inflated convex pillowy lobes
       (~11 cm thick), deeply carved smooth radial U-grooves, plump rounded outer scallop rim,
       and polished mother-of-pearl finish.
  4. Side Fins (Anatomical Landmark Forward Placement + Miniature 3D Seashell):
     - Placed via anatomical landmarks (`FRONT_FOOT_Y`, `CHEEK_BACK_Y`, body BVH) so the geometric
       center of each fin aligns directly over the corresponding front foot, immediately behind
       the rosy cheek.
     - Reconstructed with the same all-quad inflated 3D sculpted seashell generator (3 plump convex
       lobes, crisp radial grooves, gently cupped to hug the body with zero seam/gap).
"""

from __future__ import annotations

import json
import math
import shutil
import subprocess
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools/assets"))
from gen_pud009_q4_textures import eval_body_base_srgb  # noqa: E402

CUR10_Q4_BLEND = ROOT / "assets/creature/variants/curlet/CUR-010-aurorabloom-q4/CUR-010-q4-source.blend"
OUT_DIR = ROOT / "assets/creature/variants/puddlim/PUD-009-pearlescent-q4"
OUT_BLEND = OUT_DIR / "PUD-009-q4-source.blend"
OUT_GLB = OUT_DIR / "PUD-009-q4-source.glb"

TEX_DIR = ROOT / "assets/creature/materials/textures/puddlim/pud009-q4"
TEX_BASE = TEX_DIR / "T_Puddlim_PUD-009-Q4_BaseColor.png"
TEX_ORM = TEX_DIR / "T_Puddlim_PUD-009-Q4_ORM.png"
TMP_NPZ = ROOT / "tmp/pud009_q4_uv_lookup.npz"

# Preserved Puddlim river-pebble capsule dimensions (front = -Y, rear = +Y, grounded at Z = 0.0)
BODY_CENTER = Vector((0.0, -0.02, 0.200))
BODY_RX = 0.228
BODY_RY = 0.348
BODY_RZ = 0.186

# Shared anatomical landmarks (used consistently by feet, face, side fins, and sockets)
FRONT_FOOT_X = 0.110
FRONT_FOOT_Y = -0.172
REAR_FOOT_X = 0.110
REAR_FOOT_Y = 0.140


def srgb01_to_linear(rgb: tuple[float, float, float]) -> tuple[float, float, float]:
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb)  # type: ignore[return-value]


def hex_to_linear(h: str) -> tuple[float, float, float]:
    h = h.lstrip("#")
    srgb = tuple(int(h[i : i + 2], 16) / 255.0 for i in (0, 2, 4))
    return srgb01_to_linear(srgb)  # type: ignore[arg-type]


def lerp3(a: tuple[float, float, float], b: tuple[float, float, float], t: float) -> tuple[float, float, float]:
    tc = max(0.0, min(1.0, t))
    return (
        a[0] + (b[0] - a[0]) * tc,
        a[1] + (b[1] - a[1]) * tc,
        a[2] + (b[2] - a[2]) * tc,
    )


def clean_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = "METRIC"
    bpy.context.scene.unit_settings.scale_length = 1.0


def smooth_shade(obj: bpy.types.Object) -> None:
    for p in obj.data.polygons:
        p.use_smooth = True


def add_smart_uv(obj: bpy.types.Object, margin: float = 0.02) -> None:
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66.0), island_margin=margin)
    bpy.ops.object.mode_set(mode="OBJECT")


def paint_vertex_color(obj: bpy.types.Object, fn) -> None:
    mesh = obj.data
    col = mesh.color_attributes.get("Color")
    if col is None:
        col = mesh.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="CORNER")
    for loop in mesh.loops:
        v = mesh.vertices[loop.vertex_index]
        rgb = fn(v.co)
        col.data[loop.index].color = (rgb[0], rgb[1], rgb[2], 1.0)


def append_golden_ink_material() -> bpy.types.Material:
    with bpy.data.libraries.load(str(CUR10_Q4_BLEND), link=False) as (data_from, data_to):
        assert "Mat_CUR-010-Q2_Ink" in data_from.materials, "Mat_CUR-010-Q2_Ink missing in CUR-010 Q4 foundation"
        data_to.materials = ["Mat_CUR-010-Q2_Ink"]
    return bpy.data.materials["Mat_CUR-010-Q2_Ink"]


def build_body(col: bpy.types.Collection) -> bpy.types.Object:
    """Preserved smooth, low-slung river-pebble capsule body (~2,592 tris) with belly-split UVs."""
    mesh = bpy.data.meshes.new("PUD-009_body")
    obj = bpy.data.objects.new("PUD-009_body", mesh)
    col.objects.link(obj)

    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=28, radius=1.0)
    for v in bm.verts:
        ux, uy, uz = v.co.x, v.co.y, v.co.z
        sy = math.copysign(abs(uy) ** 0.74, uy)
        if uz >= 0.0:
            sz = uz * 1.03
        else:
            sz = -((-uz) ** 0.82) * 0.90
        sx = ux * (1.0 + 0.075 * (1.0 - uy * uy))
        v.co = Vector((sx * BODY_RX, sy * BODY_RY, sz * BODY_RZ)) + BODY_CENTER

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    for e in bm.edges:
        v0, v1 = e.verts[0].co, e.verts[1].co
        if (abs(v0.x) < 0.008 and abs(v1.x) < 0.008) and (v0.z < BODY_CENTER.z - 0.02 and v1.z < BODY_CENTER.z - 0.02):
            e.seam = True
    bm.to_mesh(mesh)
    bm.free()

    smooth_shade(obj)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.unwrap(method="ANGLE_BASED", margin=0.02)
    bpy.ops.object.mode_set(mode="OBJECT")
    return obj


def export_uv_lookup_npz(body_obj: bpy.types.Object, out_npz: Path, res: int = 2048) -> None:
    """Barycentric rasterization of UV -> 3D local position for seamless texture painting."""
    out_npz.parent.mkdir(parents=True, exist_ok=True)
    mesh = body_obj.data
    pos_x = np.zeros((res, res), dtype=np.float32)
    pos_y = np.zeros((res, res), dtype=np.float32)
    pos_z = np.zeros((res, res), dtype=np.float32)
    covered = np.zeros((res, res), dtype=bool)

    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    uv_bm = bm.loops.layers.uv.active

    for f in bm.faces:
        if len(f.loops) != 3:
            continue
        l0, l1, l2 = f.loops[0], f.loops[1], f.loops[2]
        uv0, uv1, uv2 = l0[uv_bm].uv, l1[uv_bm].uv, l2[uv_bm].uv
        p0, p1, p2 = l0.vert.co, l1.vert.co, l2.vert.co

        x0, y0 = uv0.x * (res - 1), (1.0 - uv0.y) * (res - 1)
        x1, y1 = uv1.x * (res - 1), (1.0 - uv1.y) * (res - 1)
        x2, y2 = uv2.x * (res - 1), (1.0 - uv2.y) * (res - 1)

        min_x = max(0, int(math.floor(min(x0, x1, x2))) - 1)
        max_x = min(res - 1, int(math.ceil(max(x0, x1, x2))) + 1)
        min_y = max(0, int(math.floor(min(y0, y1, y2))) - 1)
        max_y = min(res - 1, int(math.ceil(max(y0, y1, y2))) + 1)

        denom = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
        if abs(denom) < 1e-8:
            continue

        xs = np.arange(min_x, max_x + 1, dtype=np.float32)[None, :]
        ys = np.arange(min_y, max_y + 1, dtype=np.float32)[:, None]

        w0 = ((y1 - y2) * (xs - x2) + (x2 - x1) * (ys - y2)) / denom
        w1 = ((y2 - y0) * (xs - x2) + (x0 - x2) * (ys - y2)) / denom
        w2 = 1.0 - w0 - w1

        mask = (w0 >= -0.004) & (w1 >= -0.004) & (w2 >= -0.004)
        if not np.any(mask):
            continue

        px = w0 * p0.x + w1 * p1.x + w2 * p2.x
        py = w0 * p0.y + w1 * p1.y + w2 * p2.y
        pz = w0 * p0.z + w1 * p1.z + w2 * p2.z

        sub_cov = covered[min_y : max_y + 1, min_x : max_x + 1]
        pos_x[min_y : max_y + 1, min_x : max_x + 1][mask] = px[mask]
        pos_y[min_y : max_y + 1, min_x : max_x + 1][mask] = py[mask]
        pos_z[min_y : max_y + 1, min_x : max_x + 1][mask] = pz[mask]
        sub_cov[mask] = True

    bm.free()
    np.savez_compressed(out_npz, pos_x=pos_x, pos_y=pos_y, pos_z=pos_z, covered=covered)


def make_body_material() -> bpy.types.Material:
    mat = bpy.data.materials.new("Mat_PUD-009-Q4_Body")
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")

    tex_base = nt.nodes.new("ShaderNodeTexImage")
    img_base = bpy.data.images.load(str(TEX_BASE), check_existing=True)
    img_base.colorspace_settings.name = "sRGB"
    img_base.pack()
    tex_base.image = img_base
    nt.links.new(tex_base.outputs["Color"], bsdf.inputs["Base Color"])

    tex_orm = nt.nodes.new("ShaderNodeTexImage")
    img_orm = bpy.data.images.load(str(TEX_ORM), check_existing=True)
    img_orm.colorspace_settings.name = "Non-Color"
    img_orm.pack()
    tex_orm.image = img_orm

    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(tex_orm.outputs["Color"], sep.inputs["Color"])
    nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
    nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])

    gltf_ng = bpy.data.node_groups.get("glTF Material Output")
    if gltf_ng is None:
        gltf_ng = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
        gltf_ng.interface.new_socket(name="Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
    gltf_node = nt.nodes.new("ShaderNodeGroup")
    gltf_node.node_tree = gltf_ng
    nt.links.new(sep.outputs["Red"], gltf_node.inputs["Occlusion"])

    bsdf.inputs["Specular IOR Level"].default_value = 0.42
    bsdf.inputs["Sheen Weight"].default_value = 0.16
    bsdf.inputs["Sheen Roughness"].default_value = 0.48
    bsdf.inputs["Coat Weight"].default_value = 0.18
    bsdf.inputs["Coat Roughness"].default_value = 0.30
    bsdf.inputs["Subsurface Weight"].default_value = 0.08
    bsdf.inputs["Subsurface Scale"].default_value = 0.015
    if "Thin Film Thickness" in bsdf.inputs:
        bsdf.inputs["Thin Film Thickness"].default_value = 340.0
        bsdf.inputs["Thin Film IOR"].default_value = 1.36
    return mat


def make_foot_material() -> bpy.types.Material:
    """Identical physical response to Mat_PUD-009-Q4_Body so feet & body read as one living toy."""
    mat = bpy.data.materials.new("Mat_PUD-009-Q4_Foot")
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    vcol = nt.nodes.new("ShaderNodeVertexColor")
    vcol.layer_name = "Color"
    nt.links.new(vcol.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.50
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Specular IOR Level"].default_value = 0.42
    bsdf.inputs["Sheen Weight"].default_value = 0.16
    bsdf.inputs["Sheen Roughness"].default_value = 0.48
    bsdf.inputs["Coat Weight"].default_value = 0.18
    bsdf.inputs["Coat Roughness"].default_value = 0.30
    bsdf.inputs["Subsurface Weight"].default_value = 0.08
    bsdf.inputs["Subsurface Scale"].default_value = 0.015
    if "Thin Film Thickness" in bsdf.inputs:
        bsdf.inputs["Thin Film Thickness"].default_value = 340.0
        bsdf.inputs["Thin Film IOR"].default_value = 1.36
    return mat


def build_nacre_node_graph(
    mat: bpy.types.Material,
    nacre_mix: float,
    roughness: float,
    coat_weight: float,
    coat_roughness: float,
    sss_weight: float,
    film_thickness_nm: float,
    film_ior: float,
) -> None:
    """Polished pearl & mother-of-pearl node graph: creamy opalescent nacre + lush white gloss luster."""
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")

    vcol = nt.nodes.new("ShaderNodeVertexColor")
    vcol.layer_name = "Color"

    lw = nt.nodes.new("ShaderNodeLayerWeight")
    lw.inputs["Blend"].default_value = 0.42

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    elems = ramp.color_ramp.elements
    elems[0].position = 0.0
    elems[0].color = (*hex_to_linear("#EFEBF5"), 1.0)  # Facing: cool pearl-ivory
    elems[1].position = 0.90
    elems[1].color = (*hex_to_linear("#B596EA"), 1.0)  # Grazing: soft orchid-lavender orient
    e_rose = ramp.color_ramp.elements.new(0.36)
    e_rose.color = (*hex_to_linear("#E4C4E0"), 1.0)    # Mid-facing: delicate rose-pearl orient
    e_cyan = ramp.color_ramp.elements.new(0.64)
    e_cyan.color = (*hex_to_linear("#AEDFE2"), 1.0)    # Mid-grazing: cool aqua-cyan orient

    mix_col = nt.nodes.new("ShaderNodeMix")
    mix_col.data_type = "RGBA"
    mix_col.inputs["Factor"].default_value = nacre_mix
    nt.links.new(vcol.outputs["Color"], mix_col.inputs["A"])
    nt.links.new(ramp.outputs["Color"], mix_col.inputs["B"])
    nt.links.new(lw.outputs["Facing"], ramp.inputs["Fac"])
    nt.links.new(mix_col.outputs["Result"], bsdf.inputs["Base Color"])

    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["IOR"].default_value = 1.54
    bsdf.inputs["Specular IOR Level"].default_value = 0.82
    bsdf.inputs["Transmission Weight"].default_value = 0.0
    bsdf.inputs["Subsurface Weight"].default_value = sss_weight
    bsdf.inputs["Subsurface Scale"].default_value = 0.010
    if "Subsurface Radius" in bsdf.inputs:
        bsdf.inputs["Subsurface Radius"].default_value = (0.96, 0.86, 1.0)
    bsdf.inputs["Sheen Weight"].default_value = 0.16
    bsdf.inputs["Sheen Roughness"].default_value = 0.34
    bsdf.inputs["Coat Weight"].default_value = coat_weight
    bsdf.inputs["Coat Roughness"].default_value = coat_roughness
    bsdf.inputs["Coat IOR"].default_value = 1.62
    if "Thin Film Thickness" in bsdf.inputs:
        bsdf.inputs["Thin Film Thickness"].default_value = film_thickness_nm
        bsdf.inputs["Thin Film IOR"].default_value = film_ior


def make_pearl_material() -> bpy.types.Material:
    """Polished natural pearl material: crisp gleaming white luster + rich opalescent orient."""
    mat = bpy.data.materials.new("Mat_PUD-009-Q4_Pearl")
    build_nacre_node_graph(
        mat,
        nacre_mix=0.28,
        roughness=0.14,
        coat_weight=1.0,
        coat_roughness=0.036,
        sss_weight=0.07,
        film_thickness_nm=430.0,
        film_ior=1.46,
    )
    return mat


def make_shell_material() -> bpy.types.Material:
    """Polished mother-of-pearl seashell material: glossy crests + deep iridescent radial grooves."""
    mat = bpy.data.materials.new("Mat_PUD-009-Q4_Shell")
    build_nacre_node_graph(
        mat,
        nacre_mix=0.25,
        roughness=0.15,
        coat_weight=1.0,
        coat_roughness=0.038,
        sss_weight=0.05,
        film_thickness_nm=465.0,
        film_ior=1.48,
    )
    return mat


def build_rounded_foot(
    name: str,
    xy: tuple[float, float],
    is_front: bool,
    body_obj: bpy.types.Object,
    col: bpy.types.Collection,
    mat: bpy.types.Material,
) -> bpy.types.Object:
    """Soft, plump, egg-shaped rounded nub foot grounded at z = 0.0 (R01-based silhouette, deeper embed).

    Restores the adorable spherical/egg silhouette from R01 while embedding the upper ~45%
    smoothly inside the body cavity so only the short plump rounded lower portion is exposed.
    Minimal ground-contact cushioning (no vertical walls, cylinders, or flat furniture-leg pads).
    """
    bm_b = bmesh.new()
    bm_b.from_mesh(body_obj.data)
    bvh = BVHTree.FromBMesh(bm_b)
    bm_b.free()

    def belly_z_at(wx: float, wy: float) -> float:
        loc, _, _, _ = bvh.ray_cast(Vector((wx, wy, -0.5)), Vector((0.0, 0.0, 1.0)))
        if loc is not None:
            return loc.z
        return 0.068

    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    col.objects.link(obj)

    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=22, v_segments=14, radius=1.0)

    # Plump rounded egg/ovoid dimensions matching Sheet 09's chubby ball-like feet
    rx, ry = 0.057, 0.059
    r_bot = 0.052       # lower hemisphere height -> naturally rounded plump ball
    h_top_ext = 0.088   # smooth hidden upper dome inside the belly (walk & 14 cm hop safety)

    for v in bm.verts:
        ux, uy, uz = v.co.x, v.co.y, v.co.z
        if uz < 0.0:
            # Soft spherical curve with minimal cushioning only right at the ground touch
            sz = -((-uz) ** 0.88)
            wz = (1.0 + sz) * r_bot
            # Slight plump cheek-like fullness around the mid-equator, smoothly curving inward to bottom
            w = 1.0 + 0.04 * (1.0 - uz * uz)
        else:
            # Smoothly continues upward into the body, gently tapering inside so it never pokes flanks
            wz = r_bot + (uz ** 0.92) * h_top_ext
            w = 1.0 + 0.04 * (1.0 - uz * uz) - 0.10 * (uz * uz)
        v.co = Vector((xy[0] + ux * rx * w, xy[1] + uy * ry * w, wz))

    min_z = min(v.co.z for v in bm.verts)
    for v in bm.verts:
        v.co.z -= min_z

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(mesh)
    bm.free()

    obj.data.materials.append(mat)
    smooth_shade(obj)
    add_smart_uv(obj)

    # Match adjacent body surface color seamlessly at the upper intersection, softly warming to pastel pearl below
    tip_lin = hex_to_linear("#EFE5F5" if is_front else "#E8DBF4")

    def foot_col(p: Vector):
        bz = belly_z_at(p.x, p.y)
        rgb_srgb = eval_body_base_srgb(
            np.array([p.x], dtype=np.float32),
            np.array([p.y], dtype=np.float32),
            np.array([bz], dtype=np.float32),
        )[0]
        body_lin = srgb01_to_linear((float(rgb_srgb[0]) / 255.0, float(rgb_srgb[1]) / 255.0, float(rgb_srgb[2]) / 255.0))
        z0 = 0.008
        z1 = max(0.056, bz + 0.004)
        t_mix = max(0.0, min(1.0, (p.z - z0) / (z1 - z0)))
        t_mix = t_mix * t_mix * (3.0 - 2.0 * t_mix)
        return lerp3(tip_lin, body_lin, 0.28 + 0.72 * t_mix)

    paint_vertex_color(obj, foot_col)
    return obj


def build_swept_capsule_curve(
    name: str,
    pts: list[Vector],
    radius: float,
    col: bpy.types.Collection,
    mat: bpy.types.Material,
    n_ring: int = 10,
) -> bpy.types.Object:
    """Watertight swept tube with hemispherical rounded end-caps (`blender-organic-curves`)."""
    stations: list[tuple[Vector, float]] = []
    t_start = (pts[0] - pts[1]).normalized()
    for a in (0.0, math.pi / 6.0, math.pi / 3.0):
        stations.append((pts[0] + t_start * (radius * math.cos(a)), radius * math.sin(a)))
    for p in pts:
        stations.append((p, radius))
    t_end = (pts[-1] - pts[-2]).normalized()
    for a in (math.pi / 3.0, math.pi / 6.0, 0.0):
        stations.append((pts[-1] + t_end * (radius * math.cos(a)), radius * math.sin(a)))

    verts: list[Vector] = []
    ring_indices: list[list[int]] = []
    ref_up = Vector((0.0, 0.0, 1.0))
    prev_N = None

    for i, (center, r) in enumerate(stations):
        if i == 0:
            T = (stations[1][0] - stations[0][0]).normalized()
        elif i == len(stations) - 1:
            T = (stations[-1][0] - stations[-2][0]).normalized()
        else:
            T = (stations[i + 1][0] - stations[i - 1][0]).normalized()
        if T.length < 1e-6:
            T = Vector((1.0, 0.0, 0.0))

        if prev_N is None:
            cand = ref_up if abs(T.dot(ref_up)) < 0.92 else Vector((0.0, 1.0, 0.0))
            N = (cand - T * cand.dot(T)).normalized()
        else:
            N = (prev_N - T * prev_N.dot(T)).normalized()
        B = T.cross(N).normalized()
        prev_N = N

        if r <= 1e-6:
            ring_indices.append([len(verts)])
            verts.append(center.copy())
        else:
            ring = []
            for j in range(n_ring):
                ang = 2.0 * math.pi * j / n_ring
                ring.append(len(verts))
                verts.append(center + (N * math.cos(ang) + B * math.sin(ang)) * r)
            ring_indices.append(ring)

    faces = []
    for k in range(len(ring_indices) - 1):
        r0 = ring_indices[k]
        r1 = ring_indices[k + 1]
        if len(r0) == 1 and len(r1) > 1:
            p0 = r0[0]
            for j in range(len(r1)):
                faces.append((p0, r1[(j + 1) % len(r1)], r1[j]))
        elif len(r0) > 1 and len(r1) == 1:
            p1 = r1[0]
            for j in range(len(r0)):
                faces.append((r0[j], r0[(j + 1) % len(r0)], p1))
        elif len(r0) > 1 and len(r1) > 1:
            for j in range(len(r0)):
                jn = (j + 1) % len(r0)
                faces.append((r0[j], r0[jn], r1[jn], r1[j]))

    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.dissolve_degenerate(bm, dist=1e-6, edges=bm.edges)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    col.objects.link(obj)
    obj.data.materials.append(mat)
    smooth_shade(obj)
    add_smart_uv(obj)
    return obj


def project_onto_front(bvh: BVHTree, x: float, z: float, embed: float) -> Vector:
    origin = Vector((x, -1.2, z))
    direction = Vector((0.0, 1.0, 0.0))
    loc, normal, _, _ = bvh.ray_cast(origin, direction)
    if loc is None:
        loc, normal, _, _ = bvh.find_nearest(Vector((x, BODY_CENTER.y - BODY_RY, z)))
    return loc + normal.normalized() * embed


def build_facial_features(
    body_obj: bpy.types.Object,
    col: bpy.types.Collection,
    mat_ink: bpy.types.Material,
) -> list[bpy.types.Object]:
    """Preserved sleepy closed downward-U eyes and tiny U-smile flush to the front dome."""
    bm = bmesh.new()
    bm.from_mesh(body_obj.data)
    bvh = BVHTree.FromBMesh(bm)
    bm.free()

    objs = []
    eye_radius = 0.0072
    for side_name, sign in (("PUD-009_eye_l", 1.0), ("PUD-009_eye_r", -1.0)):
        pts = []
        cx = sign * 0.088
        for k in range(13):
            t = (k / 6.0) - 1.0
            x = cx + t * 0.032
            z = 0.200 - 0.018 * (1.0 - t * t)
            pts.append(project_onto_front(bvh, x, z, embed=eye_radius * 0.42))
        objs.append(build_swept_capsule_curve(side_name, pts, eye_radius, col, mat_ink, n_ring=10))

    mouth_radius = 0.0068
    m_pts = []
    for k in range(11):
        t = (k / 5.0) - 1.0
        x = t * 0.021
        z = 0.186 - 0.014 * (1.0 - t * t)
        m_pts.append(project_onto_front(bvh, x, z, embed=mouth_radius * 0.42))
    objs.append(build_swept_capsule_curve("PUD-009_mouth", m_pts, mouth_radius, col, mat_ink, n_ring=10))
    return objs


def build_brow_pearl(
    name: str,
    side_sign: float,
    body_obj: bpy.types.Object,
    col: bpy.types.Collection,
    mat_pearl: bpy.types.Material,
) -> bpy.types.Object:
    """High-curvature plump natural pearl bud seated cleanly onto the front crown (~900 tris)."""
    bm_b = bmesh.new()
    bm_b.from_mesh(body_obj.data)
    bvh = BVHTree.FromBMesh(bm_b)
    bm_b.free()

    px = side_sign * 0.082
    py = -0.194
    loc, normal, _, _ = bvh.ray_cast(Vector((px, py, 1.0)), Vector((0.0, 0.0, -1.0)))
    assert loc is not None

    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    col.objects.link(obj)

    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=26, v_segments=18, radius=1.0)
    # Plump, gently elongated ovoid natural pearls matching Sheet 09
    rx, ry, rz = 0.053, 0.057, 0.060
    tilt = Euler((math.radians(-14.0), side_sign * math.radians(12.0), 0.0), "XYZ").to_matrix()
    center = loc + normal.normalized() * (rz * 0.52)
    for v in bm.verts:
        ux, uy, uz = v.co.x, v.co.y, v.co.z
        collar = 1.0 + 0.03 * max(0.0, -uz)
        p = Vector((ux * rx * collar, uy * ry * collar, uz * rz))
        v.co = center + (tilt @ p)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(mesh)
    bm.free()

    obj.data.materials.append(mat_pearl)
    smooth_shade(obj)
    add_smart_uv(obj)

    # Opalescent natural pearl orient with calibrated pastel depth so bright white specular highlights POP
    c_ivory = hex_to_linear("#E6E0F2")   # luminous cool pearl-ivory
    c_lav = hex_to_linear("#B595E8")     # rich orchid-lavender crown & depth
    c_rose = hex_to_linear("#DCA8D6")    # blush-rose nacre orient
    c_aqua = hex_to_linear("#9BD5DE")    # cool cyan-aqua side reflection
    c_warm = hex_to_linear("#DFD0E6")    # soft pearl-lavender lower bounce

    z_min = min(v.co.z for v in obj.data.vertices)
    z_max = max(v.co.z for v in obj.data.vertices)
    span = max(z_max - z_min, 1e-5)

    def pearl_col(p: Vector):
        tz = max(0.0, min(1.0, (p.z - z_min) / span))
        local_x = (p.x - center.x) / rx
        local_y = (p.y - center.y) / ry
        # Directional multi-hue nacre orient (lavender-top, aqua-side, rose-front, warm-champagne lower bounce)
        side_w = max(0.0, min(1.0, 0.5 + 0.55 * (local_x * side_sign)))
        front_w = max(0.0, min(1.0, 0.5 - 0.50 * local_y))
        mid = lerp3(c_aqua, c_rose, front_w * 0.70 + (1.0 - side_w) * 0.30)
        base = lerp3(c_warm, mid, max(0.0, min(1.0, 0.25 + 0.75 * tz)))
        top_lav = lerp3(base, c_lav, max(0.0, min(1.0, (tz - 0.42) / 0.58)) * 0.65)
        # Keep front-upper dome creamy opalescent ivory with enough value room for bright white luster
        crown_w = max(0.0, min(1.0, (0.55 * front_w + 0.45 * tz) ** 1.4)) * 0.52
        return lerp3(top_lav, c_ivory, crown_w)

    paint_vertex_color(obj, pearl_col)
    return obj


def build_sculpted_seashell(
    name: str,
    n_lobes: int,
    lobe_lengths: list[float],
    angle_span_deg: float,
    root_width: float,
    ridge_half_thick: float,
    valley_half_thick: float,
    scallop_amp: float,
    cup_depth: float,
    col: bpy.types.Collection,
    mat: bpy.types.Material,
    n_s: int = 72,
    n_psi: int = 20,
) -> tuple[bpy.types.Object, list[float]]:
    """All-quad, 100% closed manifold sculpted 3D seashell with inflated convex lobes & deep U-grooves.

    Unlike UV-sphere fan deformations (which pinch thickness to zero along the outer rim), this
    parameterizes `(s, psi)` directly so every lobe maintains a plump circular/elliptical 3D cross
    section right out to a thick rounded scalloped outer rim, with smooth deeply recessed radial
    grooves and rounded circular outer side edges along lobe 0 and lobe N-1.
    Returns `(obj, vertex_ridge_factor)` for groove-aware mother-of-pearl vertex coloring.
    """
    assert n_psi % 2 == 0 and n_psi >= 12
    M = n_psi // 2
    half_span = math.radians(angle_span_deg * 0.5)

    def interp_len(s: float) -> float:
        x = max(0.0, min(1.0, s)) * (len(lobe_lengths) - 1)
        i0 = min(len(lobe_lengths) - 2, int(x))
        f = x - i0
        f = f * f * (3.0 - 2.0 * f)
        return lobe_lengths[i0] * (1.0 - f) + lobe_lengths[i0 + 1] * f

    eps_rib = 0.016
    r0_rib = eps_rib ** 0.30
    r1_rib = (1.0 + eps_rib) ** 0.30

    eps_sc = 0.012
    r0_sc = eps_sc ** 0.24
    r1_sc = (1.0 + eps_sc) ** 0.24

    def eval_point(s: float, psi: float) -> tuple[Vector, float, float]:
        u_fan = 2.0 * s - 1.0  # [-1, +1]
        phase = n_lobes * s
        lobe_sin = abs(math.sin(math.pi * phase))

        # Broad balloon-like convex dome per lobe, plunging into crisp smooth U-grooves at integer phase
        rib_raw = (lobe_sin * lobe_sin + eps_rib) ** 0.30
        rib_dome = max(0.0, min(1.0, (rib_raw - r0_rib) / (r1_rib - r0_rib)))

        # Lush semicircular outer scallop rim
        sc_raw = (lobe_sin * lobe_sin + eps_sc) ** 0.24
        sc_arch = max(0.0, min(1.0, (sc_raw - r0_sc) / (r1_sc - r0_sc)))

        c_psi = math.cos(psi)
        s_psi = math.sin(psi)
        v_rad = (1.0 + c_psi) * 0.5  # 0 at hinge (psi=pi), 1 at outer scalloped rim (psi=0)

        base_r = interp_len(s)
        # Outer-side rounded pillow envelope: 0 ONLY at s=0 and s=1 (vertical circular tangent), 1.0 across all lobes!
        side_s = min(1.0, math.sin(math.pi * s) / 0.22)
        outer_side_env = side_s ** 0.48 if side_s > 0.0 else 0.0

        scallop_w = max(0.0, min(1.0, (v_rad - 0.16) / 0.84))
        # Smooth circular outer-edge rounding on Lobe 0 (s->0) and Lobe N-1 (s->1) eliminates corner pinches
        outer_corner_round = 0.80 + 0.20 * (side_s ** 0.52) if side_s > 0.0 else 0.80
        max_r = base_r * (1.0 - scallop_amp * scallop_w * (1.0 - sc_arch)) * (1.0 - scallop_w * (1.0 - outer_corner_round))
        r_min = 0.018
        rad = r_min + (max_r - r_min) * v_rad

        ang = u_fan * half_span
        x_out = math.sin(ang) * rad + u_fan * root_width * (1.0 - v_rad) * 0.42
        y_out = math.cos(ang) * rad

        # Radial plumpness: fattest across the outer 55-88% of each lobe, stout solid hinge
        radial_plump = 0.62 + 0.48 * (v_rad ** 0.58)
        groove_w = 0.36 + 0.64 * (v_rad ** 0.50)

        eff_valley = valley_half_thick * (1.0 + 0.42 * (1.0 - groove_w))
        half_t = (eff_valley + (ridge_half_thick - eff_valley) * rib_dome) * outer_side_env * radial_plump

        z_cup = -cup_depth * (u_fan * u_fan) * (v_rad ** 0.85)
        z_out = s_psi * half_t + z_cup
        return Vector((x_out, y_out, z_out)), rib_dome, v_rad

    verts: list[Vector] = []
    v_meta: list[tuple[float, float, float]] = []  # (rib_dome, v_rad, s)
    vid_map: dict[tuple[int, int], int] = {}

    # Build vertex table: boundary slices i=0 and i=n_s share mirrored front/back verts cleanly (z_offset=0)
    for i in range(n_s + 1):
        s = i / n_s
        if i == 0 or i == n_s:
            for k in range(M + 1):
                psi = math.pi * k / M
                pt, rib, vr = eval_point(s, psi)
                idx = len(verts)
                verts.append(pt)
                v_meta.append((rib, vr, s))
                vid_map[(i, k)] = idx
                if 0 < k < M:
                    vid_map[(i, n_psi - k)] = idx
        else:
            for j in range(n_psi):
                psi = 2.0 * math.pi * j / n_psi
                pt, rib, vr = eval_point(s, psi)
                idx = len(verts)
                verts.append(pt)
                v_meta.append((rib, vr, s))
                vid_map[(i, j)] = idx

    faces: list[tuple[int, int, int, int]] = []
    for i in range(n_s):
        for j in range(n_psi):
            jn = (j + 1) % n_psi
            a = vid_map[(i, j)]
            b = vid_map[(i + 1, j)]
            c = vid_map[(i + 1, jn)]
            d = vid_map[(i, jn)]
            if len({a, b, c, d}) == 4:
                faces.append((a, b, c, d))

    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)

    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    col.objects.link(obj)
    obj.data.materials.append(mat)
    smooth_shade(obj)
    add_smart_uv(obj)
    return obj, v_meta


def paint_seashell_nacre(
    obj: bpy.types.Object,
    v_meta: list[tuple[float, float, float]],
    c_root: tuple[float, float, float],
    c_ivory: tuple[float, float, float],
    c_rose: tuple[float, float, float],
    c_lav: tuple[float, float, float],
    c_groove: tuple[float, float, float],
    crest_ivory_strength: float = 0.42,
) -> None:
    """Paint groove-aware mother-of-pearl vertex colors using exact parametric `(rib_dome, v_rad, s)`."""
    mesh = obj.data
    col = mesh.color_attributes.get("Color")
    if col is None:
        col = mesh.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="CORNER")
    for loop in mesh.loops:
        rib_dome, v_rad, s = v_meta[loop.vertex_index]
        # Radial transition from hinge root -> luminous rose-lavender pastel lobes
        tip_tint = lerp3(c_rose, c_lav, 0.18 + 0.78 * s)
        radial_col = lerp3(c_root, tip_tint, (v_rad ** 0.68) * 0.94)
        # Deepen radial grooves with orchid-lavender nacre shadow so every rib sculpts crisply
        groove_w = (1.0 - rib_dome) * (0.28 + 0.72 * v_rad)
        grooved = lerp3(radial_col, c_groove, groove_w * 0.56)
        # Soft luminous ivory-pearl highlight along the convex spine of each lobe (not blown out!)
        crest_w = (rib_dome ** 1.45) * (0.30 + 0.70 * math.sin(v_rad * math.pi * 0.85))
        final_rgb = lerp3(grooved, c_ivory, crest_w * crest_ivory_strength)
        col.data[loop.index].color = (final_rgb[0], final_rgb[1], final_rgb[2], 1.0)


def make_basis_matrix(origin: Vector, x_axis: Vector, y_axis: Vector) -> Matrix:
    """Right-handed orthonormal basis matrix from origin, +X (spread), and +Y (sweep)."""
    y_n = y_axis.normalized()
    z_n = x_axis.cross(y_n).normalized()
    x_n = y_n.cross(z_n).normalized()
    return Matrix((
        (x_n.x, y_n.x, z_n.x, origin.x),
        (x_n.y, y_n.y, z_n.y, origin.y),
        (x_n.z, y_n.z, z_n.z, origin.z),
        (0.0,   0.0,   0.0,   1.0),
    ))


def build_side_fin(
    name: str,
    side_sign: float,
    body_obj: bpy.types.Object,
    col: bpy.types.Collection,
    mat_shell: bpy.types.Material,
) -> tuple[bpy.types.Object, Vector]:
    """Forward landmark-aligned compact 3-lobed sculpted miniature seashell side fin (~1,536 tris).

    Uses `FRONT_FOOT_Y` and body BVH landmarks so the geometric center of the fin aligns directly
    above the corresponding front foot, immediately behind the rosy cheek, while angling cleanly
    past the mid-belly curvature so the complete united hinge + 3 sculpted lobes & grooves read clearly.
    """
    fin_len_center = 0.150
    obj, v_meta = build_sculpted_seashell(
        name=name,
        n_lobes=3,
        lobe_lengths=[0.126, fin_len_center, 0.122],
        angle_span_deg=96.0,
        root_width=0.016,
        ridge_half_thick=0.025,
        valley_half_thick=0.013,
        scallop_amp=0.118,
        cup_depth=-0.005,  # gentle outward convex arch so top & bottom lobes NEVER clip into flank!
        col=col,
        mat=mat_shell,
        n_s=48,
        n_psi=16,
    )

    paint_seashell_nacre(
        obj,
        v_meta,
        c_root=hex_to_linear("#B3E2DF"),    # cool mint-aqua hinge blending naturally into shoulder
        c_ivory=hex_to_linear("#ECE6F3"),   # luminous pearl-ivory convex lobe spines
        c_rose=hex_to_linear("#E0B2D8"),    # pastel rose-pink outer orient
        c_lav=hex_to_linear("#BC9AE8"),     # soft lavender upper orient
        c_groove=hex_to_linear("#A288DA"),  # crisp sculpted shell groove shading
        crest_ivory_strength=0.42,
    )

    # Anatomical landmark placement:
    # Dainty pinched seashell hinge sits immediately behind rosy cheek (root_y ~ -0.214), sweeping
    # cleanly outward past the mid-belly so all 3 connected lobes & radial grooves read clearly and
    # the geometric center aligns directly above FRONT_FOOT_Y (-0.172)!
    sweep_y = Vector((side_sign * 0.60, 0.795, -0.07)).normalized()
    target_center_y = FRONT_FOOT_Y + 0.014  # -0.158 -> aligned with front foot, right behind cheek
    root_y = target_center_y - (0.48 * fin_len_center * sweep_y.y)  # ~ -0.215
    root_z = 0.188

    bm_b = bmesh.new()
    bm_b.from_mesh(body_obj.data)
    bvh = BVHTree.FromBMesh(bm_b)
    bm_b.free()
    loc, norm, _, _ = bvh.ray_cast(Vector((side_sign * 1.0, root_y, root_z)), Vector((-side_sign, 0.0, 0.0)))
    if loc is None:
        loc = Vector((side_sign * (BODY_RX - 0.015), root_y, root_z))
        norm = Vector((side_sign, 0.0, 0.0))
    # Tuck the pinched hinge 1.3 cm inside the curved flank so the seashell tapers organically out of the body
    origin = loc - norm.normalized() * 0.013

    y_n = sweep_y.normalized()
    out_hint = Vector((side_sign, -0.32, 0.06)).normalized()
    x_n = y_n.cross(out_hint).normalized()
    z_n = x_n.cross(y_n).normalized()
    xf = Matrix((
        (x_n.x, y_n.x, z_n.x, origin.x),
        (x_n.y, y_n.y, z_n.y, origin.y),
        (x_n.z, y_n.z, z_n.z, origin.z),
        (0.0,   0.0,   0.0,   1.0),
    ))
    obj.data.transform(xf)
    obj.data.update()
    return obj, origin


def build_shell_tail(
    col: bpy.types.Collection,
    mat_shell: bpy.types.Material,
) -> tuple[bpy.types.Object, Vector]:
    """Full, broad, inflated 4-lobed sculpted mother-of-pearl seashell tail (~2,880 tris).

    Reconstructed to match Sheet 09's substantial 3D seashell proportions: broad ~140° fan,
    tall hero upper-center lobe rising above the crown, ~11 cm thick inflated convex lobes,
    crisp radial U-grooves, smoothly rounded outer edges, and polished nacre finish.
    """
    obj, v_meta = build_sculpted_seashell(
        name="PUD-009_tail",
        n_lobes=4,
        lobe_lengths=[0.300, 0.366, 0.352, 0.278],
        angle_span_deg=140.0,
        root_width=0.072,
        ridge_half_thick=0.056,
        valley_half_thick=0.022,
        scallop_amp=0.150,
        cup_depth=0.014,
        col=col,
        mat=mat_shell,
        n_s=72,
        n_psi=20,
    )

    paint_seashell_nacre(
        obj,
        v_meta,
        c_root=hex_to_linear("#EBE2EF"),    # luminous pearl-cream hinge
        c_ivory=hex_to_linear("#F1EAF5"),   # polished pearl-ivory lobe crests
        c_rose=hex_to_linear("#E4BCDD"),    # soft rose-pink nacre lower/mid lobes
        c_lav=hex_to_linear("#BC96EA"),     # rich pastel orchid-lavender upper lobes
        c_groove=hex_to_linear("#A682DE"),  # deeply shaded iridescent radial grooves
        crest_ivory_strength=0.48,
    )

    # Snugly seated into the upper-rear rump; slightly more upright like Sheet 09
    origin = Vector((0.0, BODY_CENTER.y + BODY_RY - 0.082, BODY_CENTER.z + 0.032))
    sweep_y = Vector((0.0, 0.62, 0.785)).normalized()
    spread_x = Vector((0.0, -0.785, 0.62)).normalized()
    xf = make_basis_matrix(origin, spread_x, sweep_y)
    obj.data.transform(xf)
    obj.data.update()
    return obj, origin


def add_socket(name: str, loc: tuple[float, float, float], parent: bpy.types.Object, col: bpy.types.Collection) -> bpy.types.Object:
    emp = bpy.data.objects.new(name, None)
    emp.empty_display_type = "PLAIN_AXES"
    emp.empty_display_size = 0.05
    emp.location = Vector(loc)
    emp.parent = parent
    col.objects.link(emp)
    return emp


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    TEX_DIR.mkdir(parents=True, exist_ok=True)
    clean_scene()

    col = bpy.data.collections.new("PUD-009_Pearlescent_Q4")
    bpy.context.scene.collection.children.link(col)

    root = bpy.data.objects.new("PUD-009_root", None)
    root.empty_display_type = "PLAIN_AXES"
    root["approval"] = "provisional"
    root["revision"] = "q4-r03"
    root["variantId"] = "PUD-009"
    root["family"] = "puddlim"
    col.objects.link(root)

    body = build_body(col)
    export_uv_lookup_npz(body, TMP_NPZ, res=2048)

    gen_script = ROOT / "tools/assets/gen_pud009_q4_textures.py"
    sys_py = shutil.which("python") or "python"
    res = subprocess.run([sys_py, str(gen_script), "--npz", str(TMP_NPZ)], check=True, capture_output=True, text=True)
    print(res.stdout.strip())

    mat_ink = append_golden_ink_material()
    mat_body = make_body_material()
    mat_foot = make_foot_material()
    mat_pearl = make_pearl_material()
    mat_shell = make_shell_material()
    body.data.materials.append(mat_body)

    # 1. Soft, plump, rounded egg-shaped nub feet (R01-based silhouette, deeper body embed)
    feet = [
        build_rounded_foot("PUD-009_foot_fl", (FRONT_FOOT_X, FRONT_FOOT_Y), True, body, col, mat_foot),
        build_rounded_foot("PUD-009_foot_fr", (-FRONT_FOOT_X, FRONT_FOOT_Y), True, body, col, mat_foot),
        build_rounded_foot("PUD-009_foot_bl", (REAR_FOOT_X, REAR_FOOT_Y), False, body, col, mat_foot),
        build_rounded_foot("PUD-009_foot_br", (-REAR_FOOT_X, REAR_FOOT_Y), False, body, col, mat_foot),
    ]

    face_objs = build_facial_features(body, col, mat_ink)

    # 2. High-curvature lustrous natural pearl brow buds
    pearls = [
        build_brow_pearl("PUD-009_pearl_l", 1.0, body, col, mat_pearl),
        build_brow_pearl("PUD-009_pearl_r", -1.0, body, col, mat_pearl),
    ]

    # 3 & 4. Landmark-aligned 3D miniature seashell side fins + full sculpted 3D seashell tail
    fin_l, fin_l_origin = build_side_fin("PUD-009_fin_l", 1.0, body, col, mat_shell)
    fin_r, fin_r_origin = build_side_fin("PUD-009_fin_r", -1.0, body, col, mat_shell)
    fins = [fin_l, fin_r]
    tail, tail_origin = build_shell_tail(col, mat_shell)

    parts = [body, *feet, *face_objs, *pearls, *fins, tail]
    for p in parts:
        p.parent = root

    add_socket("socket_head_top", (0.0, -0.19, BODY_CENTER.z + BODY_RZ), root, col)
    add_socket("socket_back_center", (0.0, BODY_CENTER.y, BODY_CENTER.z + BODY_RZ), root, col)
    add_socket("socket_face_center", (0.0, BODY_CENTER.y - BODY_RY, 0.186), root, col)
    add_socket("socket_tail_root", (tail_origin.x, tail_origin.y, tail_origin.z), root, col)
    add_socket("socket_fin_l", (fin_l_origin.x, fin_l_origin.y, fin_l_origin.z), root, col)
    add_socket("socket_fin_r", (fin_r_origin.x, fin_r_origin.y, fin_r_origin.z), root, col)

    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.update()
    bpy.ops.outliner.orphans_purge(do_recursive=True)
    bpy.context.preferences.filepaths.save_version = 0

    bpy.ops.wm.save_as_mainfile(filepath=str(OUT_BLEND), compress=True)

    # Wire VertexColor directly to Base Color on the in-memory copy right before glTF export
    # so glTF emits our actual nacre pigment in COLOR_0 cleanly.
    for mat_name in ("Mat_PUD-009-Q4_Pearl", "Mat_PUD-009-Q4_Shell"):
        m = bpy.data.materials.get(mat_name)
        if m and m.node_tree:
            nt = m.node_tree
            bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
            vcol = next(n for n in nt.nodes if n.type == "VERTEX_COLOR")
            nt.links.new(vcol.outputs["Color"], bsdf.inputs["Base Color"])

    exp = bpy.ops.export_scene.gltf(
        filepath=str(OUT_GLB),
        export_format="GLB",
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_attributes=True,
        export_materials="EXPORT",
    )
    assert exp == {"FINISHED"}

    # Report geometric centers of front foot & side fin for anatomical landmark verification
    fin_l_ys = [v.co.y for v in fin_l.data.vertices]
    fin_l_center_y = 0.5 * (min(fin_l_ys) + max(fin_l_ys))
    foot_fl_ys = [v.co.y for v in feet[0].data.vertices]
    foot_fl_center_y = 0.5 * (min(foot_fl_ys) + max(foot_fl_ys))

    min_z = min((o.matrix_world @ v.co).z for o in parts for v in o.data.vertices)
    max_z = max((o.matrix_world @ v.co).z for o in parts for v in o.data.vertices)
    min_x = min((o.matrix_world @ v.co).x for o in parts for v in o.data.vertices)
    max_x = max((o.matrix_world @ v.co).x for o in parts for v in o.data.vertices)
    min_y = min((o.matrix_world @ v.co).y for o in parts for v in o.data.vertices)
    max_y = max((o.matrix_world @ v.co).y for o in parts for v in o.data.vertices)
    total_tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in parts)
    summary = {
        "blend": str(OUT_BLEND),
        "glb": str(OUT_GLB),
        "revision": "q4-r03",
        "parts": {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in parts},
        "totalTris": total_tris,
        "landmarks": {
            "frontFootCenterY": round(foot_fl_center_y, 4),
            "sideFinCenterY": round(fin_l_center_y, 4),
            "sideFinRootY": round(fin_l_origin.y, 4),
            "sideFinSpanY": [round(min(fin_l_ys), 4), round(max(fin_l_ys), 4)],
            "finToFrontFootOffsetY": round(fin_l_center_y - foot_fl_center_y, 4),
        },
        "bounds": {
            "x": [round(min_x, 4), round(max_x, 4)],
            "y": [round(min_y, 4), round(max_y, 4)],
            "z": [round(min_z, 4), round(max_z, 4)],
            "width": round(max_x - min_x, 4),
            "length": round(max_y - min_y, 4),
            "height": round(max_z - min_z, 4),
        },
    }
    print("@@JSON@@" + json.dumps(summary))


if __name__ == "__main__":
    main()
