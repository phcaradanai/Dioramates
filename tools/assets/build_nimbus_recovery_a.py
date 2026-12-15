"""Nimbus A01 Recovery — Approach A:
Volumetric 9-element Metaball Cumulus Cloud
  -> Voxel Remesh + Symmetrize + Volume-Preserving Laplacian Smooth (sculpt_ops.py)
  -> Quadriflow all-quad retopology + Shrinkwrap (auto_retopo.py)
  -> SLIM Minimum-Stretch UV unwrap
  -> Shared UV-painted eyes, zero-coplanar smile, flush cheeks, plump feet & sockets
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools" / "assets"))
sys.path.insert(0, str(ROOT / ".agents" / "skills" / "blender-sculpting" / "scripts"))
sys.path.insert(0, str(ROOT / ".agents" / "skills" / "blender-retopology-uv" / "scripts"))

import nimbus_recovery_shared as ns  # noqa: E402
import sculpt_ops  # noqa: E402
import auto_retopo  # noqa: E402

OUT_DIR = ns.RECOVERY_DIR / "approach_a"


def build_metaball_cloud(col):
    mb = bpy.data.metaballs.new("nimbus_mball_data")
    mb.resolution = 0.011
    mb.render_resolution = 0.011
    mb.threshold = 0.62

    # 9-element symmetric cumulus recipe calibrated to reference W/H ~ 1.30 & depth ~ 50 cm
    # (x, y, z, radius, size_x, size_y, size_z, stiffness)
    lobes = [
        # 1. Broad plump upper dome
        (0.000, 0.000, 0.425, 0.175, 1.04, 1.02, 1.02, 3.0),
        # 2-3. Distinct mid-shoulder lobes (upper-left / upper-right)
        (-0.185, 0.005, 0.305, 0.132, 1.06, 1.02, 0.98, 3.6),
        ( 0.185, 0.005, 0.305, 0.132, 1.06, 1.02, 0.98, 3.6),
        # 4-5. Wide lower outer flank lobes (widest point ~ 78 cm)
        (-0.275, 0.012, 0.205, 0.132, 1.08, 1.06, 0.94, 3.6),
        ( 0.275, 0.012, 0.205, 0.132, 1.08, 1.06, 0.94, 3.6),
        # 6-7. Inner-lower fullness cushions bridging flank to belly
        (-0.135, 0.000, 0.195, 0.130, 1.10, 1.12, 0.92, 2.2),
        ( 0.135, 0.000, 0.195, 0.130, 1.10, 1.12, 0.92, 2.2),
        # 8. Central plump face-belly pillow (fullness across face plane)
        (0.000, -0.028, 0.255, 0.168, 1.18, 1.14, 0.96, 1.9),
        # 9. Rear backing pillow (ensures lush ~50 cm pillowy side profile)
        (0.000,  0.048, 0.245, 0.160, 1.24, 1.16, 0.95, 1.9),
    ]

    for x, y, z, rad, sx, sy, sz, stiff in lobes:
        el = mb.elements.new(type="ELLIPSOID")
        el.co = (x, y, z)
        el.radius = rad
        el.size_x = sx
        el.size_y = sy
        el.size_z = sz
        el.stiffness = stiff

    mb_ob = bpy.data.objects.new("nimbus_mball", mb)
    ns.link_only(mb_ob, col)
    bpy.context.view_layer.update()

    # Convert to dense mesh
    bpy.ops.object.select_all(action="DESELECT")
    mb_ob.select_set(True)
    bpy.context.view_layer.objects.active = mb_ob
    bpy.ops.object.convert(target="MESH")
    body = bpy.context.view_layer.objects.active
    body.name = "nimbus_body_high"
    body.data.name = "nimbus_body_high"

    # Seat bottom cleanly above feet so total height ~ 58 cm and belly arch ~ 9.5 cm
    zs = [v.co.z for v in body.data.vertices]
    z_shift = 0.092 - min(zs)
    for v in body.data.vertices:
        v.co.z += z_shift
    body.data.update()
    return body


def unwrap_cloud_body(ob):
    """Mark a single clean rear/bottom seam and unwrap with MINIMUM_STRETCH (SLIM)."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    zmax = max(v.co.z for v in bm.verts)
    for e in bm.edges:
        v1, v2 = e.verts[0].co, e.verts[1].co
        mid_x = 0.5 * (v1.x + v2.x)
        mid_y = 0.5 * (v1.y + v2.y)
        mid_z = 0.5 * (v1.z + v2.z)
        # Rear vertical midline seam (hidden from front/3/4/side cameras)
        if mid_y > 0.05 and abs(mid_x) < 0.018 and mid_z < zmax * 0.90:
            e.seam = True
    bm.to_mesh(ob.data)
    bm.free()

    if not ob.data.uv_layers:
        ob.data.uv_layers.new(name="UVMap")
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    try:
        bpy.ops.uv.unwrap(method="MINIMUM_STRETCH", fill_holes=True, correct_aspect=True, margin=0.012)
    except Exception:
        bpy.ops.uv.unwrap(method="ANGLE_BASED", fill_holes=True, correct_aspect=True, margin=0.012)
    bpy.ops.uv.pack_islands(rotate=True, scale=True, shape_method="AABB", margin=0.012)
    bpy.ops.object.mode_set(mode="OBJECT")


def run():
    ns.clear_scene()
    col = ns.ensure_collection("Nimbus_Approach_A")

    # 1. Build dense 9-element volumetric cloud
    high = build_metaball_cloud(col)

    # 2. Apply headless-safe sculpt_ops.py (voxel remesh + symmetrize + smooth)
    s_res = sculpt_ops.run(
        objects=[high.name],
        ops=["remesh=0.011", "symmetrize=+X", "smooth=4", "apply"],
    )

    # 3. Retopologize with auto_retopo.py (Quadriflow all-quads + Shrinkwrap)
    r_res = auto_retopo.run(
        objects=[high.name],
        method="quadriflow",
        tris=8400,
        voxel=0.013,
        symmetry=True,
    )
    low_name = r_res["objects"][high.name]["low"]
    body = bpy.data.objects[low_name]
    body.name = "nimbus_body"
    body.data.name = "nimbus_body"
    # Remove hidden high-poly sculpt from exported file so GLB is clean
    bpy.data.objects.remove(high, do_unlink=True)

    # Clean & finalize body
    bpy.ops.object.select_all(action="DESELECT")
    body.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    ns.set_smooth(body)

    # 4. Unwrap cleanly
    unwrap_cloud_body(body)

    # 5. Assemble shared eyes, watertight mouth, flush cheeks, plump feet & sockets
    ns.assemble_nimbus_details(body, col, prefix="nimbus_a")

    # 6. Save & export
    rep = ns.report_and_export(OUT_DIR / "nimbus-approach-a.blend", OUT_DIR / "nimbus-approach-a.glb")
    rep["approach"] = "A_metaball_voxel_sculpt_quadriflow"
    rep["sculpt_ops"] = s_res
    rep["retopo"] = r_res
    print("@@JSON@@" + json.dumps(rep))
    return rep


if __name__ == "__main__":
    run()
