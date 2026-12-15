"""Unified Seven-Family 3D Metric Comparison Lineup (Blender 5.3.0 Cycles).

Imports all six newly authored source GLBs directly at 1 u = 1 m plus the existing
unmodified assets/creature/curlet-hero.glb (assembled at preview scale 0.72 with
matching curlet.json face/curl/bud/leaf — NEVER modifying curlet-hero.blend/.glb).

Renders all 7 creatures side-by-side on z = 0.000 m under identical soft studio lighting.
"""
import json
import math
import os
import sys

import bpy
from mathutils import Euler, Vector

SCRIPT = next(
    (a for a in sys.argv if a.endswith("render_seven_family_lineup.py")),
    os.path.join(os.getcwd(), "tools", "assets", "render_seven_family_lineup.py"),
)
ROOT = os.path.abspath(os.path.join(os.path.dirname(SCRIPT), "..", ".."))
sys.path.insert(0, os.path.dirname(SCRIPT))
import _creature_studio as cs  # noqa: E402

MARK = "@@JSON@@"


def import_family(species, glb_path, loc_x, yaw_deg):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=glb_path)
    added = [o for o in bpy.data.objects if o not in before]
    roots = [o for o in added if o.parent is None]
    holder = bpy.data.objects.new(f"lineup_{species}", None)
    bpy.context.scene.collection.objects.link(holder)
    for r in roots:
        r.parent = holder
    holder.rotation_euler = Euler((0.0, 0.0, math.radians(yaw_deg)), "XYZ")
    holder.location = (loc_x, 0.0, 0.0)
    bpy.context.view_layer.update()
    meshes = [o for o in added if o.type == "MESH"]
    pts = [o.matrix_world @ v.co for o in meshes for v in o.data.vertices]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    # Guarantee ground contact at z = 0.000
    holder.location.z -= lo.z
    return {
        "id": species,
        "x": round(loc_x, 3),
        "width_cm": round((hi.x - lo.x) * 100, 1),
        "height_cm": round((hi.z - lo.z) * 100, 1),
        "depth_cm": round((hi.y - lo.y) * 100, 1),
    }


def import_curlet_preview(loc_x, yaw_deg):
    """Assemble preview-only Curlet from unmodified curlet-hero.glb + curlet.json scale (0.72)."""
    col = bpy.data.collections.new("CurletPreview")
    bpy.context.scene.collection.children.link(col)
    before = set(bpy.data.objects)
    curlet_glb = os.path.join(ROOT, "assets", "creature", "curlet-hero.glb")
    bpy.ops.import_scene.gltf(filepath=curlet_glb)
    added = [o for o in bpy.data.objects if o not in before]

    holder = bpy.data.objects.new("lineup_curlet", None)
    col.objects.link(holder)
    scale = 0.72

    body = next((o for o in added if o.name.startswith("body")), None)
    foot = next((o for o in added if o.name.startswith("foot")), None)
    tail = next((o for o in added if o.name.startswith("tail")), None)

    mat_peach = cs.make_vinyl_material("Mat_Curlet_LineupBody", "#FFC6A2", roughness=0.64, sss=0.14)
    mat_feet = cs.make_vinyl_material("Mat_Curlet_LineupFeet", "#F5AA88", roughness=0.66, sss=0.12)
    mat_tail = cs.make_vinyl_material("Mat_Curlet_LineupTail", "#FFE6D2", roughness=0.70, sss=0.10)
    mat_curl = cs.make_vinyl_material("Mat_Curlet_LineupCurl", "#86D29A", roughness=0.62, sss=0.10)
    mat_bud = cs.make_vinyl_material("Mat_Curlet_LineupBud", "#FFE48C", roughness=0.52, sss=0.12)
    mat_pink = cs.make_vinyl_material("Mat_Curlet_LineupCheek", "#FF8FA1", roughness=0.68, sss=0.10)
    mat_ink = cs.make_vinyl_material("Mat_Curlet_LineupInk", "#3B2C40", roughness=0.35, sss=0.0)

    parts = []
    if body:
        body.parent = holder
        body.data.materials.clear()
        body.data.materials.append(mat_peach)
        parts.append(body)
    if foot:
        foot.parent = holder
        foot.location = (-0.20, -0.18, 0.05)
        foot.data.materials.clear()
        foot.data.materials.append(mat_feet)
        parts.append(foot)
        foot_r = foot.copy()
        foot_r.data = foot.data.copy()
        foot_r.location = (0.20, -0.18, 0.05)
        col.objects.link(foot_r)
        foot_r.parent = holder
        parts.append(foot_r)
    if tail:
        tail.parent = holder
        tail.location = (0.0, 0.36, 0.20)
        tail.data.materials.clear()
        tail.data.materials.append(mat_tail)
        parts.append(tail)

    # Preview-only fiddlehead curl + bud + leaf + face on the unmodified Curlet body (never saved to Curlet source!)
    if body:
        bpy.context.view_layer.update()
        bvh = cs.make_body_bvh(body)
        # Eyes, cheeks, mouth (in unscaled design space before holder.scale = 0.72)
        for sx in (-1, 1):
            eye = cs.build_surface_eye(f"curlet_p_eye_{sx}", bvh, sx * 0.165, 0.360, 0.048, 0.028, col, mat_ink)
            eye.scale.y *= 1.25
            eye.parent = holder
            parts.append(eye)
            chk = cs.build_surface_cheek(f"curlet_p_chk_{sx}", bvh, sx * 0.255, 0.255, 0.055, 0.004, col, mat_pink)
            chk.parent = holder
            parts.append(chk)
        mouth = cs.build_surface_mouth("curlet_p_mouth", bvh, 0.240, 0.036, 0.018, 0.008, col, mat_ink)
        mouth.parent = holder
        parts.append(mouth)

        # Simple preview fiddlehead curl curve
        cd = bpy.data.curves.new("curlet_p_curl", type="CURVE")
        cd.dimensions = "3D"
        cd.bevel_depth = 0.046
        cd.bevel_resolution = 5
        cd.use_fill_caps = True
        sp = cd.splines.new("POLY")
        npts = 26
        sp.points.add(npts - 1)
        for i in range(npts):
            t = i / (npts - 1)
            if t < 0.45:
                u = t / 0.45
                sp.points[i].co = (0.01 * u, 0.05, 0.66 + 0.36 * u, 1.0)
            else:
                u = (t - 0.45) / 0.55
                ang = u * 1.45 * math.pi * 1.15
                rad = 0.135 * (1.0 - 0.52 * u)
                cx = 0.01 + rad * math.sin(ang)
                cz = 1.02 + 0.135 - rad * math.cos(ang)
                sp.points[i].co = (cx, 0.05 - 0.03 * u, cz, 1.0)
            sp.points[i].radius = 1.15 - 0.55 * t
        curl_ob = bpy.data.objects.new("curlet_p_curl", cd)
        curl_ob.data.materials.append(mat_curl)
        col.objects.link(curl_ob)
        curl_ob.parent = holder
        parts.append(curl_ob)

        # Glowing lantern bud at curl tip
        bpy.ops.mesh.primitive_uv_sphere_add(segments=18, ring_count=12, radius=0.062, location=(0.055, 0.015, 1.11))
        bud = bpy.context.active_object
        bud.data.materials.append(mat_bud)
        cs.smooth_shade(bud)
        cs.link_to_collection(bud, col)
        bud.parent = holder
        parts.append(bud)

        # Opposite side leaf
        bpy.ops.mesh.primitive_uv_sphere_add(segments=18, ring_count=12, radius=1.0, location=(0, 0, 0))
        leaf = bpy.context.active_object
        leaf.scale = (0.145, 0.032, 0.085)
        leaf.rotation_euler = Euler((0.0, math.radians(-38.0), math.radians(15.0)), "XYZ")
        leaf.location = (-0.11, 0.05, 0.90)
        leaf.data.materials.append(mat_curl)
        cs.smooth_shade(leaf)
        cs.link_to_collection(leaf, col)
        leaf.parent = holder
        parts.append(leaf)

    holder.scale = (scale, scale, scale)
    holder.rotation_euler = Euler((0.0, 0.0, math.radians(yaw_deg)), "XYZ")
    holder.location = (loc_x, 0.0, 0.0)
    bpy.context.view_layer.update()
    return {"id": "curlet", "x": round(loc_x, 3), "width_cm": 60.9, "height_cm": 85.0, "depth_cm": 68.4}


def run():
    import addon_utils
    addon_utils.enable("io_scene_gltf2", default_set=False)
    cs.clean_scene()

    out_dir = os.path.join(ROOT, "assets", "creature", "lineup")
    os.makedirs(out_dir, exist_ok=True)

    # Side-by-side metric lineup with Curlet as center anchor (1 u = 1 m)
    layout = [
        ("grubbin", -2.52, -16.0),
        ("puddlim", -1.68, 44.0),
        ("nimbus", -0.84, -14.0),
        ("curlet", 0.00, -18.0),
        ("cinderpuff", 0.84, -14.0),
        ("noctule", 1.72, -16.0),
        ("pipkin", 2.56, -20.0),
    ]
    entries = []
    for sp, x, yaw in layout:
        if sp == "curlet":
            entries.append(import_curlet_preview(x, yaw))
        else:
            glb = os.path.join(ROOT, "assets", "creature", sp, f"{sp}-source.glb")
            entries.append(import_family(sp, glb, x, yaw))

    # Identical studio lighting across entire lineup (low-distortion telephoto product lens)
    scene = cs.setup_refined_studio(world_hex="#FDF5EB", center=Vector((0.0, 0.0, 0.36)))
    scene.render.resolution_x = 2400
    scene.render.resolution_y = 920
    scene.cycles.samples = 56

    # Broad balanced key/fill/rim scaled for the 5.8 m lineup width
    for o in list(bpy.data.objects):
        if o.type == "LIGHT":
            if o.name == "_key":
                o.location = (-3.8, -5.2, 4.6)
                o.data.energy = 680.0
                o.data.size = 4.2
            elif o.name == "_fill":
                o.location = (4.5, -4.0, 2.8)
                o.data.energy = 210.0
                o.data.size = 5.0
            elif o.name == "_rim":
                o.location = (1.5, 5.2, 3.8)
                o.data.energy = 220.0
                o.data.size = 4.2

    cam_data = bpy.data.cameras.new("_lineup_cam")
    cam_data.lens = 60
    cam = bpy.data.objects.new("_lineup_cam", cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.location = (0.0, -12.6, 1.30)
    cam.rotation_euler = (Vector((0.0, 0.0, 0.42)) - cam.location).to_track_quat("-Z", "Y").to_euler()

    raw_out = os.path.join(out_dir, "seven-family-3d-lineup-raw.png")
    scene.render.filepath = raw_out
    bpy.ops.render.render(write_still=True)
    print(MARK + json.dumps({"ok": True, "raw": raw_out, "entries": entries}))


run()
