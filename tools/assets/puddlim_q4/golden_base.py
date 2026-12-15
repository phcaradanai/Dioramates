"""Reusable Puddlim Q4 Golden Base builders derived strictly from frozen PUD-009 R03.

Prohibited patterns (banned from R02 human rejection):
  - NEVER build cylindrical or straight-walled feet. Always use `build_rounded_foot()`.
  - NEVER build thin UV-sphere pinched fans for fins/tails. Always use `build_sculpted_seashell()`
    or thick closed organic tubes/paddles.
"""

from __future__ import annotations

import hashlib
import json
import math
from pathlib import Path
from typing import Callable

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[3]

FROZEN_PUD009_BLEND = ROOT / "assets/creature/variants/puddlim/PUD-009-pearlescent-q4/PUD-009-q4-source.blend"
FROZEN_PUD009_GLB = ROOT / "assets/creature/variants/puddlim/PUD-009-pearlescent-q4/PUD-009-q4-source.glb"
FROZEN_PUD009_BLEND_SHA256 = "d6a1bf4484332463637ce74826c25ea96ad8185c9dec5298c80b7de6cb46413f"
FROZEN_PUD009_GLB_SHA256 = "ddd3771eb009dcf9373362bbd4eea8b1dbecee4e017c03a369024fbe582e5542"

GOLDEN_KIT_BLEND = ROOT / "assets/creature/reusable-standards/dioramates-golden-components.blend"
SIGNATURE_EYE_TEX = ROOT / "assets/creature/reusable-standards/T_SignatureEye_Standard.png"
CUR10_Q4_BLEND = ROOT / "assets/creature/variants/curlet/CUR-010-aurorabloom-q4/CUR-010-q4-source.blend"

# Approved R03 Puddlim Golden Base proportions (front = -Y, rear = +Y, grounded Z = 0.0)
BODY_CENTER = Vector((0.0, -0.02, 0.200))
BODY_RX = 0.228
BODY_RY = 0.348
BODY_RZ = 0.186

# Approved R03 foot landmarks
FRONT_FOOT_X = 0.110
FRONT_FOOT_Y = -0.172
REAR_FOOT_X = 0.110
REAR_FOOT_Y = 0.140

SHARED_UV_NPZ = ROOT / "tmp/puddlim_q4_uv_lookup.npz"


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def verify_pud009_frozen() -> dict[str, str]:
    """Assert frozen PUD-009 Pearlescent R03 assets are untouched."""
    b_hash = sha256_file(FROZEN_PUD009_BLEND)
    g_hash = sha256_file(FROZEN_PUD009_GLB)
    assert b_hash == FROZEN_PUD009_BLEND_SHA256, f"Frozen PUD-009 blend modified! {b_hash}"
    assert g_hash == FROZEN_PUD009_GLB_SHA256, f"Frozen PUD-009 glb modified! {g_hash}"
    return {"blendSha256": b_hash, "glbSha256": g_hash}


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


def paint_vertex_color(obj: bpy.types.Object, fn: Callable[[Vector], tuple[float, float, float]]) -> None:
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
        assert "Mat_CUR-010-Q2_Ink" in data_from.materials, "Mat_CUR-010-Q2_Ink missing"
        data_to.materials = ["Mat_CUR-010-Q2_Ink"]
    return bpy.data.materials["Mat_CUR-010-Q2_Ink"]


def build_puddlim_body(name: str, col: bpy.types.Collection) -> bpy.types.Object:
    """Approved R03 Puddlim capsule body (2,592 tris) with belly-split ANGLE_BASED UVs."""
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    col.objects.link(obj)

    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=28, radius=1.0)
    for v in bm.verts:
        ux, uy, uz = v.co.x, v.co.y, v.co.z
        sy = math.copysign(abs(uy) ** 0.74, uy)
        sz = uz * 1.03 if uz >= 0.0 else -((-uz) ** 0.82) * 0.90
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
    """Rasterize UV -> 3D local position once for all variants sharing Puddlim's body topology."""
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


def body_bvh(body_obj: bpy.types.Object) -> BVHTree:
    bm = bmesh.new()
    bm.from_mesh(body_obj.data)
    bvh = BVHTree.FromBMesh(bm)
    bm.free()
    return bvh


def make_body_material(
    mat_name: str,
    tex_base: Path,
    tex_orm: Path,
    preset: str = "matte_vinyl",
) -> bpy.types.Material:
    """Create UV-textured Principled BSDF body material calibrated per variant finish preset."""
    mat = bpy.data.materials.new(mat_name)
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")

    tex_b = nt.nodes.new("ShaderNodeTexImage")
    img_b = bpy.data.images.load(str(tex_base), check_existing=True)
    img_b.colorspace_settings.name = "sRGB"
    img_b.pack()
    tex_b.image = img_b
    nt.links.new(tex_b.outputs["Color"], bsdf.inputs["Base Color"])

    tex_o = nt.nodes.new("ShaderNodeTexImage")
    img_o = bpy.data.images.load(str(tex_orm), check_existing=True)
    img_o.colorspace_settings.name = "Non-Color"
    img_o.pack()
    tex_o.image = img_o

    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(tex_o.outputs["Color"], sep.inputs["Color"])
    nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
    nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])

    gltf_ng = bpy.data.node_groups.get("glTF Material Output")
    if gltf_ng is None:
        gltf_ng = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
        gltf_ng.interface.new_socket(name="Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
    gltf_node = nt.nodes.new("ShaderNodeGroup")
    gltf_node.node_tree = gltf_ng
    nt.links.new(sep.outputs["Red"], gltf_node.inputs["Occlusion"])

    if preset == "matte_vinyl":
        bsdf.inputs["Specular IOR Level"].default_value = 0.28
        bsdf.inputs["Sheen Weight"].default_value = 0.16
        bsdf.inputs["Sheen Roughness"].default_value = 0.62
        bsdf.inputs["Coat Weight"].default_value = 0.0
        bsdf.inputs["Subsurface Weight"].default_value = 0.10
        bsdf.inputs["Subsurface Scale"].default_value = 0.015
    elif preset == "satin_vinyl":
        bsdf.inputs["Specular IOR Level"].default_value = 0.44
        bsdf.inputs["Sheen Weight"].default_value = 0.10
        bsdf.inputs["Sheen Roughness"].default_value = 0.48
        bsdf.inputs["Coat Weight"].default_value = 0.22
        bsdf.inputs["Coat Roughness"].default_value = 0.24
        bsdf.inputs["Subsurface Weight"].default_value = 0.12
        bsdf.inputs["Subsurface Scale"].default_value = 0.016
    elif preset == "pearl_satin":
        bsdf.inputs["Specular IOR Level"].default_value = 0.52
        bsdf.inputs["Sheen Weight"].default_value = 0.20
        bsdf.inputs["Sheen Roughness"].default_value = 0.42
        bsdf.inputs["Coat Weight"].default_value = 0.34
        bsdf.inputs["Coat Roughness"].default_value = 0.22
        bsdf.inputs["Subsurface Weight"].default_value = 0.14
        bsdf.inputs["Subsurface Scale"].default_value = 0.016
    else:
        raise ValueError(f"Unknown preset: {preset}")
    return mat


def make_vertex_material(
    mat_name: str,
    preset: str = "matte_vinyl",
    roughness_override: float | None = None,
    coat_override: float | None = None,
) -> bpy.types.Material:
    """Create vertex-COLOR_0 Principled BSDF material matching body or feature finish."""
    mat = bpy.data.materials.new(mat_name)
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    vcol = nt.nodes.new("ShaderNodeVertexColor")
    vcol.layer_name = "Color"
    nt.links.new(vcol.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Metallic"].default_value = 0.0

    if preset == "matte_vinyl":
        bsdf.inputs["Roughness"].default_value = 0.58
        bsdf.inputs["Specular IOR Level"].default_value = 0.28
        bsdf.inputs["Sheen Weight"].default_value = 0.16
        bsdf.inputs["Sheen Roughness"].default_value = 0.62
        bsdf.inputs["Coat Weight"].default_value = 0.0
        bsdf.inputs["Subsurface Weight"].default_value = 0.10
        bsdf.inputs["Subsurface Scale"].default_value = 0.015
    elif preset == "satin_vinyl":
        bsdf.inputs["Roughness"].default_value = 0.40
        bsdf.inputs["Specular IOR Level"].default_value = 0.44
        bsdf.inputs["Sheen Weight"].default_value = 0.10
        bsdf.inputs["Sheen Roughness"].default_value = 0.48
        bsdf.inputs["Coat Weight"].default_value = 0.24
        bsdf.inputs["Coat Roughness"].default_value = 0.22
        bsdf.inputs["Subsurface Weight"].default_value = 0.12
        bsdf.inputs["Subsurface Scale"].default_value = 0.016
    elif preset == "pearl_satin":
        bsdf.inputs["Roughness"].default_value = 0.36
        bsdf.inputs["Specular IOR Level"].default_value = 0.52
        bsdf.inputs["Sheen Weight"].default_value = 0.20
        bsdf.inputs["Sheen Roughness"].default_value = 0.42
        bsdf.inputs["Coat Weight"].default_value = 0.34
        bsdf.inputs["Coat Roughness"].default_value = 0.22
        bsdf.inputs["Subsurface Weight"].default_value = 0.14
        bsdf.inputs["Subsurface Scale"].default_value = 0.016
    else:
        raise ValueError(f"Unknown preset: {preset}")

    if roughness_override is not None:
        bsdf.inputs["Roughness"].default_value = roughness_override
    if coat_override is not None:
        bsdf.inputs["Coat Weight"].default_value = coat_override
    return mat


def make_jelly_material(mat_name: str) -> bpy.types.Material:
    """Crystal-clear refractive watery outer membrane for PUD-007 jelly sac & droplet fins."""
    mat = bpy.data.materials.new(mat_name)
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    vcol = nt.nodes.new("ShaderNodeVertexColor")
    vcol.layer_name = "Color"
    nt.links.new(vcol.outputs["Color"], bsdf.inputs["Base Color"])

    bsdf.inputs["Roughness"].default_value = 0.045
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["IOR"].default_value = 1.333
    bsdf.inputs["Specular IOR Level"].default_value = 0.68
    bsdf.inputs["Transmission Weight"].default_value = 0.80
    bsdf.inputs["Coat Weight"].default_value = 1.0
    bsdf.inputs["Coat Roughness"].default_value = 0.022
    bsdf.inputs["Coat IOR"].default_value = 1.38
    bsdf.inputs["Subsurface Weight"].default_value = 0.0
    if "Thin Film Thickness" in bsdf.inputs:
        bsdf.inputs["Thin Film Thickness"].default_value = 340.0
        bsdf.inputs["Thin Film IOR"].default_value = 1.35

    # Soft luminous aqua-lavender Fresnel rim (keeps bubble meniscus bright and watery, never dark glass)
    lw = nt.nodes.new("ShaderNodeLayerWeight")
    lw.inputs["Blend"].default_value = 0.24
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (0.02, 0.02, 0.02, 1.0)
    ramp.color_ramp.elements[1].position = 1.0
    ramp.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)
    nt.links.new(lw.outputs["Facing"], ramp.inputs["Fac"])

    em_mix = nt.nodes.new("ShaderNodeMix")
    em_mix.data_type = "RGBA"
    em_mix.inputs["Factor"].default_value = 0.50
    nt.links.new(ramp.outputs["Color"], em_mix.inputs["A"])
    em_mix.inputs["B"].default_value = (*hex_to_linear("#D6ECFF"), 1.0)
    nt.links.new(em_mix.outputs["Result"], bsdf.inputs["Emission Color"])
    bsdf.inputs["Emission Strength"].default_value = 0.09

    out_node = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
    vol = nt.nodes.new("ShaderNodeVolumeAbsorption")
    vol.inputs["Color"].default_value = (*hex_to_linear("#D4DCFF"), 1.0)
    vol.inputs["Density"].default_value = 0.95
    nt.links.new(vol.outputs["Volume"], out_node.inputs["Volume"])
    return mat


def make_jelly_core_material(mat_name: str) -> bpy.types.Material:
    """Rich luminous nested inner jelly core visible cleanly inside PUD-007 outer water sac."""
    mat = bpy.data.materials.new(mat_name)
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    vcol = nt.nodes.new("ShaderNodeVertexColor")
    vcol.layer_name = "Color"
    nt.links.new(vcol.outputs["Color"], bsdf.inputs["Base Color"])

    bsdf.inputs["Roughness"].default_value = 0.16
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Specular IOR Level"].default_value = 0.56
    bsdf.inputs["Coat Weight"].default_value = 0.45
    bsdf.inputs["Coat Roughness"].default_value = 0.06
    bsdf.inputs["Subsurface Weight"].default_value = 0.35
    bsdf.inputs["Subsurface Scale"].default_value = 0.022
    nt.links.new(vcol.outputs["Color"], bsdf.inputs["Emission Color"])
    bsdf.inputs["Emission Strength"].default_value = 0.20
    return mat


def build_rounded_foot(
    name: str,
    xy: tuple[float, float],
    body_obj: bpy.types.Object,
    col: bpy.types.Collection,
    mat: bpy.types.Material,
    eval_body_srgb_fn: Callable[[np.ndarray, np.ndarray, np.ndarray], np.ndarray],
    tip_hex: str,
) -> bpy.types.Object:
    """Approved R03 plump rounded ovoid foot grounded at z = 0.0 (572 tris).

    Uses R03's rounded egg silhouette, 8.8 cm buried upper dome, and exact belly-matched vertex
    colors. Never uses R02 cylindrical walls or flat pads.
    """
    bvh = body_bvh(body_obj)

    def belly_z_at(wx: float, wy: float) -> float:
        loc, _, _, _ = bvh.ray_cast(Vector((wx, wy, -0.5)), Vector((0.0, 0.0, 1.0)))
        return loc.z if loc is not None else 0.068

    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    col.objects.link(obj)

    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=22, v_segments=14, radius=1.0)
    rx, ry = 0.057, 0.059
    r_bot = 0.052
    h_top_ext = 0.088

    for v in bm.verts:
        ux, uy, uz = v.co.x, v.co.y, v.co.z
        if uz < 0.0:
            sz = -((-uz) ** 0.88)
            wz = (1.0 + sz) * r_bot
            w = 1.0 + 0.04 * (1.0 - uz * uz)
        else:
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

    tip_lin = hex_to_linear(tip_hex)

    def foot_col(p: Vector):
        bz = belly_z_at(p.x, p.y)
        rgb_srgb = eval_body_srgb_fn(
            np.array([p.x], dtype=np.float32),
            np.array([p.y], dtype=np.float32),
            np.array([bz], dtype=np.float32),
        )[0]
        body_lin = srgb01_to_linear((float(rgb_srgb[0]) / 255.0, float(rgb_srgb[1]) / 255.0, float(rgb_srgb[2]) / 255.0))
        z0 = 0.008
        z1 = max(0.056, bz + 0.004)
        t_mix = max(0.0, min(1.0, (p.z - z0) / (z1 - z0)))
        t_mix = t_mix * t_mix * (3.0 - 2.0 * t_mix)
        return lerp3(tip_lin, body_lin, 0.22 + 0.78 * t_mix)

    paint_vertex_color(obj, foot_col)
    return obj


def append_signature_eyes(
    prefix: str,
    body_obj: bpy.types.Object,
    col: bpy.types.Collection,
    scale: float = 0.40,
    eye_x: float = 0.092,
    eye_z: float = 0.194,
    yaw_deg: float = 14.0,
) -> list[bpy.types.Object]:
    """Append approved Signature Eyes from Golden Kit, pack Standard Texture, bake uniform scale, and raycast seat."""
    with bpy.data.libraries.load(str(GOLDEN_KIT_BLEND), link=False) as (df, dt):
        assert "CUR-010-Q2_eye_l" in df.objects and "CUR-010-Q2_eye_r" in df.objects
        assert "Mat_CUR-010-Q2_Eye" in df.materials
        dt.objects = ["CUR-010-Q2_eye_l", "CUR-010-Q2_eye_r"]
        dt.materials = ["Mat_CUR-010-Q2_Eye"]

    mat_eye = bpy.data.materials["Mat_CUR-010-Q2_Eye"]
    assert SIGNATURE_EYE_TEX.exists(), f"Missing {SIGNATURE_EYE_TEX}"
    for n in mat_eye.node_tree.nodes:
        if n.type == "TEX_IMAGE":
            img = bpy.data.images.load(str(SIGNATURE_EYE_TEX), check_existing=True)
            img.colorspace_settings.name = "sRGB"
            img.pack()
            n.image = img

    bvh = body_bvh(body_obj)
    out_eyes = []
    for src_name, dst_suffix, sign in (("CUR-010-Q2_eye_l", "eye_l", 1.0), ("CUR-010-Q2_eye_r", "eye_r", -1.0)):
        obj = bpy.data.objects[src_name]
        obj.name = f"{prefix}_{dst_suffix}"
        obj.data.name = obj.name
        if obj.name not in col.objects:
            col.objects.link(obj)

        # Center mesh vertices at local origin, bake uniform scale + gentle outward yaw, then raycast seat
        mesh = obj.data
        verts_co = [v.co.copy() for v in mesh.vertices]
        center = sum(verts_co, Vector((0.0, 0.0, 0.0))) / len(verts_co)
        rot_z = Euler((math.radians(5.0), 0.0, -sign * math.radians(yaw_deg)), "XYZ").to_matrix()

        tx = sign * eye_x
        loc, norm, _, _ = bvh.ray_cast(Vector((tx, -1.2, eye_z)), Vector((0.0, 1.0, 0.0)))
        if loc is None:
            loc, norm, _, _ = bvh.find_nearest(Vector((tx, BODY_CENTER.y - BODY_RY, eye_z)))
        seat = loc - norm.normalized() * 0.0055

        for v in mesh.vertices:
            local = (v.co - center) * scale
            v.co = seat + (rot_z @ local)
        bmesh_tmp = bmesh.new()
        bmesh_tmp.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bmesh_tmp, faces=bmesh_tmp.faces[:])
        bmesh_tmp.to_mesh(mesh)
        bmesh_tmp.free()

        obj.location = Vector((0.0, 0.0, 0.0))
        obj.rotation_euler = Euler((0.0, 0.0, 0.0))
        obj.scale = Vector((1.0, 1.0, 1.0))
        smooth_shade(obj)
        out_eyes.append(obj)
    return out_eyes


def project_onto_front(bvh: BVHTree, x: float, z: float, embed: float) -> Vector:
    loc, normal, _, _ = bvh.ray_cast(Vector((x, -1.2, z)), Vector((0.0, 1.0, 0.0)))
    if loc is None:
        loc, normal, _, _ = bvh.find_nearest(Vector((x, BODY_CENTER.y - BODY_RY, z)))
    return loc + normal.normalized() * embed


def build_swept_tube(
    name: str,
    pts: list[Vector],
    radii: float | list[float],
    col: bpy.types.Collection,
    mat: bpy.types.Material,
    n_ring: int = 12,
    color_fn: Callable[[float, Vector], tuple[float, float, float]] | None = None,
    closed: bool = False,
) -> bpy.types.Object:
    """Watertight swept tube (open with hemispherical rounded end-caps, or seamless closed loop)."""
    rad_list = [radii] * len(pts) if isinstance(radii, (int, float)) else list(radii)
    assert len(rad_list) == len(pts) and len(pts) >= 3 if closed else len(pts) >= 2

    if closed:
        stations = [(p, r, k / len(pts)) for k, (p, r) in enumerate(zip(pts, rad_list))]
    else:
        stations = []
        r0 = rad_list[0]
        if r0 > 1e-5:
            t_start = (pts[0] - pts[1]).normalized()
            for a in (0.0, math.pi / 6.0, math.pi / 3.0):
                stations.append((pts[0] + t_start * (r0 * math.cos(a)), r0 * math.sin(a), 0.0))
        for k, (p, r) in enumerate(zip(pts, rad_list)):
            t_u = k / max(1, len(pts) - 1)
            stations.append((p, r, t_u))
        r1 = rad_list[-1]
        if r1 > 1e-5:
            t_end = (pts[-1] - pts[-2]).normalized()
            for a in (math.pi / 3.0, math.pi / 6.0, 0.0):
                stations.append((pts[-1] + t_end * (r1 * math.cos(a)), r1 * math.sin(a), 1.0))

    verts: list[Vector] = []
    v_t: list[float] = []
    ring_indices: list[list[int]] = []
    ref_up = Vector((0.0, 0.0, 1.0))
    prev_N = None
    n_st = len(stations)

    for i, (center, r, tu) in enumerate(stations):
        if closed:
            T = (stations[(i + 1) % n_st][0] - stations[(i - 1) % n_st][0]).normalized()
        elif i == 0:
            T = (stations[1][0] - stations[0][0]).normalized()
        elif i == n_st - 1:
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
        if N.length < 1e-6:
            N = Vector((1.0, 0.0, 0.0))
        B = T.cross(N).normalized()
        prev_N = N

        if r <= 1e-6:
            ring_indices.append([len(verts)])
            verts.append(center.copy())
            v_t.append(tu)
        else:
            ring = []
            for j in range(n_ring):
                ang = 2.0 * math.pi * j / n_ring
                ring.append(len(verts))
                verts.append(center + (N * math.cos(ang) + B * math.sin(ang)) * r)
                v_t.append(tu)
            ring_indices.append(ring)

    faces = []
    n_pairs = n_st if closed else n_st - 1
    for k in range(n_pairs):
        r0_idx = ring_indices[k]
        r1_idx = ring_indices[(k + 1) % n_st]
        if len(r0_idx) == 1 and len(r1_idx) > 1:
            p0 = r0_idx[0]
            for j in range(len(r1_idx)):
                faces.append((p0, r1_idx[(j + 1) % len(r1_idx)], r1_idx[j]))
        elif len(r0_idx) > 1 and len(r1_idx) == 1:
            p1 = r1_idx[0]
            for j in range(len(r0_idx)):
                faces.append((r0_idx[j], r0_idx[(j + 1) % len(r0_idx)], p1))
        elif len(r0_idx) > 1 and len(r1_idx) > 1:
            for j in range(len(r0_idx)):
                jn = (j + 1) % len(r0_idx)
                faces.append((r0_idx[j], r0_idx[jn], r1_idx[jn], r1_idx[j]))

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

    if color_fn is not None:
        col_attr = mesh.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="CORNER")
        for loop in mesh.loops:
            vi = loop.vertex_index
            tu = v_t[vi] if vi < len(v_t) else 0.5
            rgb = color_fn(tu, mesh.vertices[vi].co)
            col_attr.data[loop.index].color = (rgb[0], rgb[1], rgb[2], 1.0)
    return obj


def build_smile_tube(
    prefix: str,
    bvh: BVHTree,
    col: bpy.types.Collection,
    mat_ink: bpy.types.Material,
    z_center: float = 0.180,
    width: float = 0.022,
    dip: float = 0.015,
    radius: float = 0.0068,
) -> bpy.types.Object:
    m_pts = []
    for k in range(11):
        t = (k / 5.0) - 1.0
        x = t * width
        z = z_center - dip * (1.0 - t * t)
        m_pts.append(project_onto_front(bvh, x, z, embed=radius * 0.42))
    return build_swept_tube(f"{prefix}_mouth", m_pts, radius, col, mat_ink, n_ring=10)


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
    n_s: int = 64,
    n_psi: int = 18,
) -> tuple[bpy.types.Object, list[tuple[float, float, float]]]:
    """Approved R03 all-quad closed manifold sculpted 3D multi-lobe fan."""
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
        u_fan = 2.0 * s - 1.0
        phase = n_lobes * s
        lobe_sin = abs(math.sin(math.pi * phase))

        rib_raw = (lobe_sin * lobe_sin + eps_rib) ** 0.30
        rib_dome = max(0.0, min(1.0, (rib_raw - r0_rib) / (r1_rib - r0_rib)))

        sc_raw = (lobe_sin * lobe_sin + eps_sc) ** 0.24
        sc_arch = max(0.0, min(1.0, (sc_raw - r0_sc) / (r1_sc - r0_sc)))

        c_psi = math.cos(psi)
        s_psi = math.sin(psi)
        v_rad = (1.0 + c_psi) * 0.5

        base_r = interp_len(s)
        side_s = min(1.0, math.sin(math.pi * s) / 0.22)
        outer_side_env = side_s ** 0.48 if side_s > 0.0 else 0.0

        scallop_w = max(0.0, min(1.0, (v_rad - 0.16) / 0.84))
        outer_corner_round = 0.80 + 0.20 * (side_s ** 0.52) if side_s > 0.0 else 0.80
        max_r = base_r * (1.0 - scallop_amp * scallop_w * (1.0 - sc_arch)) * (1.0 - scallop_w * (1.0 - outer_corner_round))
        r_min = 0.018
        rad = r_min + (max_r - r_min) * v_rad

        ang = u_fan * half_span
        x_out = math.sin(ang) * rad + u_fan * root_width * (1.0 - v_rad) * 0.42
        y_out = math.cos(ang) * rad

        radial_plump = 0.62 + 0.48 * (v_rad ** 0.58)
        groove_w = 0.36 + 0.64 * (v_rad ** 0.50)

        eff_valley = valley_half_thick * (1.0 + 0.42 * (1.0 - groove_w))
        half_t = (eff_valley + (ridge_half_thick - eff_valley) * rib_dome) * outer_side_env * radial_plump

        z_cup = -cup_depth * (u_fan * u_fan) * (v_rad ** 0.85)
        z_out = s_psi * half_t + z_cup
        return Vector((x_out, y_out, z_out)), rib_dome, v_rad

    verts: list[Vector] = []
    v_meta: list[tuple[float, float, float]] = []
    vid_map: dict[tuple[int, int], int] = {}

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

    faces = []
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


def paint_fan_vertex_colors(
    obj: bpy.types.Object,
    v_meta: list[tuple[float, float, float]],
    c_root: tuple[float, float, float],
    c_tip_a: tuple[float, float, float],
    c_tip_b: tuple[float, float, float],
    c_groove: tuple[float, float, float],
    c_crest: tuple[float, float, float],
    crest_strength: float = 0.25,
    groove_strength: float = 0.50,
) -> None:
    mesh = obj.data
    col = mesh.color_attributes.get("Color") or mesh.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="CORNER")
    for loop in mesh.loops:
        rib_dome, v_rad, s = v_meta[loop.vertex_index]
        tip_col = lerp3(c_tip_a, c_tip_b, s)
        radial_col = lerp3(c_root, tip_col, (v_rad ** 0.65) * 0.94)
        gw = (1.0 - rib_dome) * (0.25 + 0.75 * v_rad)
        grooved = lerp3(radial_col, c_groove, gw * groove_strength)
        cw = (rib_dome ** 1.4) * math.sin(v_rad * math.pi * 0.85)
        final_rgb = lerp3(grooved, c_crest, cw * crest_strength)
        col.data[loop.index].color = (final_rgb[0], final_rgb[1], final_rgb[2], 1.0)


def build_plump_paddle(
    name: str,
    length: float,
    width: float,
    thickness: float,
    col: bpy.types.Collection,
    mat: bpy.types.Material,
    color_fn: Callable[[Vector], tuple[float, float, float]],
    u_seg: int = 32,
    v_seg: int = 20,
) -> bpy.types.Object:
    """Smooth plump teardrop/ovoid paddle tail with full 3D rounded edges (no flat sheets)."""
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=u_seg, v_segments=v_seg, radius=1.0)
    for v in bm.verts:
        ux, uy, uz = v.co.x, v.co.y, v.co.z
        # Map +Y from [0 .. length] with gentle bulb swelling around t=0.62
        t = (uy + 1.0) * 0.5
        bulb = 0.52 + 0.62 * math.sin((t ** 0.78) * math.pi * 0.92)
        y_out = t * length
        x_out = ux * (thickness * 0.5) * (0.72 + 0.32 * math.sin(t * math.pi * 0.85))
        z_out = uz * (width * 0.5) * bulb
        v.co = Vector((x_out, y_out, z_out))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    col.objects.link(obj)
    obj.data.materials.append(mat)
    smooth_shade(obj)
    add_smart_uv(obj)
    paint_vertex_color(obj, color_fn)
    return obj


def add_standard_sockets(
    root: bpy.types.Object,
    col: bpy.types.Collection,
    tail_origin: Vector,
    fin_l_origin: Vector | None = None,
    fin_r_origin: Vector | None = None,
) -> None:
    """Preserve all 6 required Puddlim rig sockets."""
    if fin_l_origin is None:
        fin_l_origin = Vector((BODY_RX - 0.015, -0.172, 0.184))
    if fin_r_origin is None:
        fin_r_origin = Vector((-(BODY_RX - 0.015), -0.172, 0.184))
    specs = [
        ("socket_head_top", (0.0, -0.18, BODY_CENTER.z + BODY_RZ)),
        ("socket_back_center", (0.0, BODY_CENTER.y, BODY_CENTER.z + BODY_RZ)),
        ("socket_face_center", (0.0, BODY_CENTER.y - BODY_RY, 0.186)),
        ("socket_tail_root", (tail_origin.x, tail_origin.y, tail_origin.z)),
        ("socket_fin_l", (fin_l_origin.x, fin_l_origin.y, fin_l_origin.z)),
        ("socket_fin_r", (fin_r_origin.x, fin_r_origin.y, fin_r_origin.z)),
    ]
    for sname, loc in specs:
        emp = bpy.data.objects.new(sname, None)
        emp.empty_display_type = "PLAIN_AXES"
        emp.empty_display_size = 0.05
        emp.location = Vector(loc)
        emp.parent = root
        col.objects.link(emp)


def save_and_export(
    parts: list[bpy.types.Object],
    out_blend: Path,
    out_glb: Path,
) -> dict:
    """Save compressed .blend, wire direct VertexColor for GLB COLOR_0 parity, and export GLB."""
    out_blend.parent.mkdir(parents=True, exist_ok=True)
    out_glb.parent.mkdir(parents=True, exist_ok=True)

    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.update()
    bpy.ops.outliner.orphans_purge(do_recursive=True)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(out_blend), compress=True)

    exp = bpy.ops.export_scene.gltf(
        filepath=str(out_glb),
        export_format="GLB",
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_attributes=True,
        export_materials="EXPORT",
    )
    assert exp == {"FINISHED"}

    min_z = min((o.matrix_world @ v.co).z for o in parts for v in o.data.vertices)
    max_z = max((o.matrix_world @ v.co).z for o in parts for v in o.data.vertices)
    min_x = min((o.matrix_world @ v.co).x for o in parts for v in o.data.vertices)
    max_x = max((o.matrix_world @ v.co).x for o in parts for v in o.data.vertices)
    min_y = min((o.matrix_world @ v.co).y for o in parts for v in o.data.vertices)
    max_y = max((o.matrix_world @ v.co).y for o in parts for v in o.data.vertices)
    total_tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in parts)

    return {
        "blend": str(out_blend),
        "glb": str(out_glb),
        "parts": {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in parts},
        "totalTris": total_tris,
        "bounds": {
            "x": [round(min_x, 4), round(max_x, 4)],
            "y": [round(min_y, 4), round(max_y, 4)],
            "z": [round(min_z, 4), round(max_z, 4)],
            "width": round(max_x - min_x, 4),
            "length": round(max_y - min_y, 4),
            "height": round(max_z - min_z, 4),
        },
    }
