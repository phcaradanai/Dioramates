"""Subtle vertex-only final shape polish for PIP-009 Celestip Q4.

Applies subtle in-place vertex adjustments ONLY to:
  - `PIP-009_body`: slightly plumper, softer lower-cheek/belly mochi proportions
  - `PIP-009-Q4_ear_l/r`: fuller, gently rounded gemstone silhouettes preserving facets
  - `PIP-009_foot_l/r`: softer, rounder, naturally integrated marshmallow paws

Strictly locks and preserves (zero vertex/UV/texture/material edits):
  - `CUR-010-Q2_eye_l`, `CUR-010-Q2_eye_r`, `Mat_CUR-010-Q2_Eye`, `T_Pipkin_PIP-009-Q4_Eye.png`
  - `T_Pipkin_PIP-009-Q4_BaseColor.png`, `T_Pipkin_PIP-009-Q4_ORM.png`, `Mat_PIP-009-Q4_Body`
  - `Mat_PIP-009-Q4_Crystal`, `Mat_CUR-010-Q2_Ink`, `Mat_PIP-009-Q4_Feet`
  - `PIP-009_mouth`, `PIP-009-Q4_bud_l/r`, `PIP-009-Q4_tail_main/top/side`
"""

from __future__ import annotations

import hashlib
import json
import math
from pathlib import Path

import bpy
from mathutils import Euler, Vector

ROOT = Path(__file__).resolve().parents[2]
PIP_DIR = ROOT / "assets/creature/variants/pipkin/PIP-009-celestip-q4"
PIP_BLEND = PIP_DIR / "PIP-009-q4-source.blend"
PIP_GLB = PIP_DIR / "PIP-009-q4-source.glb"
LOCK_REPORT = PIP_DIR / "shape-polish-lock-report.json"

TEX_DIR = ROOT / "assets/creature/materials/textures/pipkin/pip009-q4"
LOCKED_TEXTURES = [
    TEX_DIR / "T_Pipkin_PIP-009-Q4_BaseColor.png",
    TEX_DIR / "T_Pipkin_PIP-009-Q4_ORM.png",
    TEX_DIR / "T_Pipkin_PIP-009-Q4_Eye.png",
]
LOCKED_MESHES = [
    "CUR-010-Q2_eye_l",
    "CUR-010-Q2_eye_r",
    "PIP-009_mouth",
    "PIP-009-Q4_bud_l",
    "PIP-009-Q4_bud_r",
    "PIP-009-Q4_tail_main",
    "PIP-009-Q4_tail_top",
    "PIP-009-Q4_tail_side",
]


def sha256_file(p: Path) -> str:
    h = hashlib.sha256()
    with p.open("rb") as f:
        for ch in iter(lambda: f.read(65536), b""):
            h.update(ch)
    return h.hexdigest()


def full_mesh_hash(me: bpy.types.Mesh) -> str:
    h = hashlib.sha256()
    h.update(f"v={len(me.vertices)},p={len(me.polygons)};".encode())
    for v in me.vertices:
        h.update(f"{v.co.x:.6f},{v.co.y:.6f},{v.co.z:.6f};".encode())
    for p in me.polygons:
        h.update((",".join(map(str, p.vertices)) + ";").encode())
    if me.uv_layers.active:
        for l in me.uv_layers.active.data:
            h.update(f"{l.uv.x:.5f},{l.uv.y:.5f};".encode())
    return h.hexdigest()


def main() -> None:
    bpy.ops.wm.open_mainfile(filepath=str(PIP_BLEND))

    # 1. Pre-polish lock hashes & raycast hits
    pre_mesh_hashes = {n: full_mesh_hash(bpy.data.objects[n].data) for n in LOCKED_MESHES}
    pre_tex_hashes = {p.name: sha256_file(p) for p in LOCKED_TEXTURES}

    body_obj = bpy.data.objects["PIP-009_body"]
    hit_el_old = body_obj.ray_cast(Vector((0.122, -1.0, 0.258)), Vector((0.0, 1.0, 0.0)))[1].copy()
    hit_er_old = body_obj.ray_cast(Vector((-0.122, -1.0, 0.258)), Vector((0.0, 1.0, 0.0)))[1].copy()
    hit_m_old = body_obj.ray_cast(Vector((0.0, -1.0, 0.238)), Vector((0.0, 1.0, 0.0)))[1].copy()

    # 2. Subtle mochi body vertex polish (zero topology/UV change)
    z_min = min(v.co.z for v in body_obj.data.vertices)
    z_max = max(v.co.z for v in body_obj.data.vertices)
    z_span = max(z_max - z_min, 1e-6)
    for v in body_obj.data.vertices:
        t = max(0.0, min(1.0, (v.co.z - z_min) / z_span))
        w_puff = math.exp(-((t - 0.34) / 0.30) ** 2)
        v.co.x *= 1.0 + 0.038 * w_puff
        v.co.y *= 1.0 + 0.036 * w_puff
        v.co.z = 0.022 + t * 0.492
    body_obj.data.update()

    # 3. Fuller, gently rounded crystal ears (preserving exact facets & Mat_PIP-009-Q4_Crystal)
    for ename, sx, roll_deg in (("PIP-009-Q4_ear_l", -1.0, -29.0), ("PIP-009-Q4_ear_r", 1.0, 29.0)):
        ear = bpy.data.objects[ename]
        R = Euler((math.radians(-6.0), math.radians(roll_deg), math.radians(sx * -12.0)), "XYZ").to_matrix()
        R_inv = R.transposed()
        for v in ear.data.vertices:
            p = R_inv @ v.co
            s = max(0.0, min(1.0, p.z / 0.350))
            p.x *= 1.0 + 0.13 * (math.sin(math.pi * s) ** 0.72) + 0.07 * math.exp(-((s - 0.66) / 0.22) ** 2)
            p.y *= 1.0 + 0.09 * math.sin(math.pi * s)
            if s > 0.80:
                p.z -= 0.014 * (((s - 0.80) / 0.20) ** 1.8)
            v.co = R @ p
        ear.data.update()
        ear.location = Vector((sx * 0.146, 0.014, 0.406))

    # 4. Softer, rounder, naturally integrated marshmallow feet (preserving Color & Mat_PIP-009-Q4_Feet)
    for fname, sx in (("PIP-009_foot_l", -1.0), ("PIP-009_foot_r", 1.0)):
        fo = bpy.data.objects[fname]
        fvs = fo.data.vertices
        fc = Vector((
            sum(v.co.x for v in fvs) / len(fvs),
            sum(v.co.y for v in fvs) / len(fvs),
            sum(v.co.z for v in fvs) / len(fvs),
        ))
        for v in fvs:
            d = v.co - fc
            v.co = Vector((fc.x + d.x * 0.94, fc.y + d.y * 0.88, fc.z + d.z * 1.12))

        min_z = min(v.co.z for v in fvs)
        cur_cx = sum(v.co.x for v in fvs) / len(fvs)
        cur_cy = sum(v.co.y for v in fvs) / len(fvs)
        shift = Vector((sx * 0.138 - cur_cx, -0.082 - cur_cy, -min_z))
        for v in fvs:
            v.co += shift

        new_cx = sx * 0.138
        new_cy = -0.082
        for v in fvs:
            if v.co.z < 0.035:
                t_bot = max(0.0, 1.0 - v.co.z / 0.035)
                pull = 1.0 - 0.04 * (t_bot ** 2)
                v.co.x = new_cx + (v.co.x - new_cx) * pull
                v.co.y = new_cy + (v.co.y - new_cy) * pull

        min_z2 = min(v.co.z for v in fvs)
        if abs(min_z2) > 1e-6:
            for v in fvs:
                v.co.z -= min_z2
        fo.data.update()

    # 5. Rigid seating sync for locked parts (zero mesh vertex edits!)
    bpy.context.view_layer.update()
    hit_el_new = body_obj.ray_cast(Vector((0.122, -1.0, 0.254)), Vector((0.0, 1.0, 0.0)))[1]
    hit_er_new = body_obj.ray_cast(Vector((-0.122, -1.0, 0.254)), Vector((0.0, 1.0, 0.0)))[1]
    hit_m_new = body_obj.ray_cast(Vector((0.0, -1.0, 0.234)), Vector((0.0, 1.0, 0.0)))[1]

    bpy.data.objects["CUR-010-Q2_eye_l"].location += Vector((0.0, hit_el_new.y - hit_el_old.y, -0.004))
    bpy.data.objects["CUR-010-Q2_eye_r"].location += Vector((0.0, hit_er_new.y - hit_er_old.y, -0.004))
    bpy.data.objects["PIP-009_mouth"].location += Vector((0.0, hit_m_new.y - hit_m_old.y, -0.004))

    for bname in ("PIP-009-Q4_bud_l", "PIP-009-Q4_bud_r"):
        bpy.data.objects[bname].location += Vector((0.0, -0.004, -0.011))
    for tname in ("PIP-009-Q4_tail_main", "PIP-009-Q4_tail_top", "PIP-009-Q4_tail_side"):
        bpy.data.objects[tname].location += Vector((0.0, 0.009, -0.006))

    socket_updates = {
        "socket_ear_l": Vector((-0.146, 0.014, 0.453)),
        "socket_ear_r": Vector((0.146, 0.014, 0.453)),
        "socket_head_top": Vector((0.0, 0.0, 0.514)),
        "socket_face_center": Vector((0.0, hit_m_new.y, 0.254)),
        "socket_tail_root": Vector((0.0, 0.294, 0.166)),
    }
    for sname, sloc in socket_updates.items():
        so = bpy.data.objects.get(sname)
        if so is not None:
            so.location = sloc

    # 6. Assert all locked meshes & textures stayed 100% identical, save, and export
    post_mesh_hashes = {n: full_mesh_hash(bpy.data.objects[n].data) for n in LOCKED_MESHES}
    post_tex_hashes = {p.name: sha256_file(p) for p in LOCKED_TEXTURES}
    for n in LOCKED_MESHES:
        assert pre_mesh_hashes[n] == post_mesh_hashes[n], f"LOCK VIOLATION on mesh {n}!"
    for fn in pre_tex_hashes:
        assert pre_tex_hashes[fn] == post_tex_hashes[fn], f"LOCK VIOLATION on texture {fn}!"

    bpy.ops.wm.save_as_mainfile(filepath=str(PIP_BLEND))
    bpy.ops.export_scene.gltf(
        filepath=str(PIP_GLB),
        export_format="GLB",
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_attributes=True,
        export_materials="EXPORT",
    )

    lock_report = {
        "locked_meshes_identical": {n: True for n in LOCKED_MESHES},
        "locked_textures_identical": {fn: True for fn in pre_tex_hashes},
        "polished_dims_world": {},
    }
    for n in ("PIP-009_body", "PIP-009-Q4_ear_l", "PIP-009-Q4_ear_r", "PIP-009_foot_l", "PIP-009_foot_r"):
        o = bpy.data.objects[n]
        ws = [o.matrix_world @ v.co for v in o.data.vertices]
        xs = [p.x for p in ws]
        ys = [p.y for p in ws]
        zs = [p.z for p in ws]
        lock_report["polished_dims_world"][n] = {
            "w": round(max(xs) - min(xs), 4),
            "d": round(max(ys) - min(ys), 4),
            "h": round(max(zs) - min(zs), 4),
            "min_z": round(min(zs), 4),
        }
    LOCK_REPORT.write_text(json.dumps(lock_report, indent=2) + "\n", encoding="utf-8")
    print("POLISH COMPLETE:", json.dumps(lock_report))


if __name__ == "__main__":
    main()
