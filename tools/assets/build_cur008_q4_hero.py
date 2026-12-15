"""Dioramates -- CUR-008 Amberhorn Q4 (Blender 5.3.0).

Directly opens approved CUR-001-original-curlet-q4/CUR-001-q4-source.blend:
  - SHA-256 LOCKS 11/11 inherited geometry/UV/transform objects & sockets:
      body, eye_l, eye_r, mouth, foot_l, foot_r,
      socket_head_top, socket_crown_l, socket_crown_r, socket_face_center, socket_tail_root
  - Swaps Body BaseColor & ORM to CUR-008 Amberhorn palette (#EBC39A/#F9E0B2/#CE9263)
    with rosy cheeks and organic amber pebble flank markings
  - Recolors Feet material to warm caramel-amber (#D9A276) with zero vertex edits
  - Replaces CUR-001 sprout/tail with:
      * Two thick, smoothly curved golden amber horns (parallel-transport sweep +
        hemispherical rounded tip, glossy amber gemstone shader IOR 1.54, coat 0.96, transmission 0.32)
      * Sculpted 3-lobe autumn oak leaf nestled between the horns (#C6744C -> #E89E68)
      * Plump curled spiral amber-caramel tail (#D09464 -> #F0C494) at the rear silhouette
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler, Vector

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools" / "assets"))
import _a02_common as a02  # noqa: E402
import _r2_shared as sh  # noqa: E402

CUR001_BLEND = ROOT / "assets" / "creature" / "variants" / "curlet" / "CUR-001-original-curlet-q4" / "CUR-001-q4-source.blend"
TEX_DIR = ROOT / "assets" / "creature" / "materials" / "textures" / "curlet" / "cur008-q4"
OUT_DIR = ROOT / "assets" / "creature" / "variants" / "curlet" / "CUR-008-amberhorn-q4"

LOCKED_INHERITED = [
    "CUR-010-Q2_body",
    "CUR-010-Q2_eye_l",
    "CUR-010-Q2_eye_r",
    "CUR-010-Q2_mouth",
    "CUR-010-Q2_foot_l",
    "CUR-010-Q2_foot_r",
    "socket_head_top",
    "socket_crown_l",
    "socket_crown_r",
    "socket_face_center",
    "socket_tail_root",
]
REMOVE_CUR001 = [
    "CUR-001-Q4_sprout_curl",
    "CUR-001-Q4_bud_1",
    "CUR-001-Q4_bud_2",
    "CUR-001-Q4_sprout_leaf",
    "CUR-001-Q4_tail_puff",
]


def swap_materials():
    mat_b = bpy.data.materials["Mat_CUR-010-Q2_Body"]
    nt = mat_b.node_tree
    for n in nt.nodes:
        if n.type == "TEX_IMAGE" and n.image is not None:
            if "BaseColor" in n.image.name or "BaseColor" in n.image.filepath:
                img_c = bpy.data.images.load(str(TEX_DIR / "T_Curlet_CUR-008-Q4_BaseColor.png"), check_existing=False)
                img_c.colorspace_settings.name = "sRGB"
                img_c.pack()
                n.image = img_c
            elif "ORM" in n.image.name or "ORM" in n.image.filepath:
                img_o = bpy.data.images.load(str(TEX_DIR / "T_Curlet_CUR-008-Q4_ORM.png"), check_existing=False)
                img_o.colorspace_settings.name = "Non-Color"
                img_o.pack()
                n.image = img_o

    mat_f = bpy.data.materials["Mat_CUR-010-Q2_Feet"]
    fnt = mat_f.node_tree
    fbsdf = next(n for n in fnt.nodes if n.type == "BSDF_PRINCIPLED")
    for inp in list(fbsdf.inputs["Base Color"].links):
        fnt.links.remove(inp)
    fbsdf.inputs["Base Color"].default_value = a02.hex_to_linear_rgba("#D9A276")


def make_amber_gem_mat():
    mat = bpy.data.materials.new("Mat_CUR-008-Q4_Amber")
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    vc = nt.nodes.new("ShaderNodeVertexColor")
    vc.layer_name = "Color"
    nt.links.new(vc.outputs["Color"], bsdf.inputs["Base Color"])
    if "Emission Color" in bsdf.inputs:
        nt.links.new(vc.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = 0.06

    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Roughness"].default_value = 0.07
    if "IOR" in bsdf.inputs:
        bsdf.inputs["IOR"].default_value = 1.54
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.85
    if "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = 0.30
    if "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = 0.26
    if "Subsurface Scale" in bsdf.inputs:
        bsdf.inputs["Subsurface Scale"].default_value = 0.025
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.96
    if "Coat Roughness" in bsdf.inputs:
        bsdf.inputs["Coat Roughness"].default_value = 0.03
    return mat


def build_lobed_autumn_leaf(name: str, length: float, width: float, thick: float, rot_deg, loc, mat, col):
    """Watertight thick serrated-lobed autumn leaf with crisp oak notches & soft cupping."""
    bm = bmesh.new()
    n_th = 42
    n_r = 4
    cz = 0.48 * length

    # Compute crisp 3-pair serrated/lobed autumn leaf perimeter in XZ (star-shaped from cz)
    rim_xz = []
    for j in range(n_th):
        a = (j / n_th) * 2.0 * math.pi
        t_z = 0.5 - 0.5 * math.cos(a)  # 0 at stem base (a=0), 1 at crown tip (a=pi)
        # 3 distinct pointed-rounded oak lobes per side via sharp rectified harmonic wave
        wave = abs(math.sin(t_z * 3.15 * math.pi))
        lobe_w = (0.42 + 0.68 * (wave ** 0.72)) * (math.sin(t_z * math.pi) ** 0.52)
        if t_z < 0.12:
            lobe_w = max(0.12, lobe_w)
        if t_z > 0.88:
            lobe_w = max(0.10, lobe_w * 0.85)
        px = math.sin(a) * (width * 0.5) * lobe_w
        pz = t_z * length
        rim_xz.append((px, pz))

    half_t_max = thick * 0.5
    c_front = bm.verts.new(Vector((0.0, half_t_max, cz)))
    c_back = bm.verts.new(Vector((0.0, -half_t_max, cz)))

    front_rings, back_rings = [], []
    for ri in range(1, n_r):
        r = ri / n_r
        prof = (1.0 - r * r) ** 0.58
        fr, br = [], []
        for px0, pz0 in rim_xz:
            px = px0 * r
            pz = cz + (pz0 - cz) * r
            midrib = 0.005 * math.exp(-((px / max(1e-4, width * 0.10)) ** 2))
            y_cup = 0.022 * (r ** 1.3)
            ht = half_t_max * prof
            fr.append(bm.verts.new(Vector((px, y_cup + ht - midrib, pz))))
            br.append(bm.verts.new(Vector((px, y_cup - ht, pz))))
        front_rings.append(fr)
        back_rings.append(br)

    rim_verts = [bm.verts.new(Vector((px0, 0.022, pz0))) for px0, pz0 in rim_xz]

    for j in range(n_th):
        jn = (j + 1) % n_th
        bm.faces.new((c_front, front_rings[0][j], front_rings[0][jn]))
        bm.faces.new((c_back, back_rings[0][jn], back_rings[0][j]))
    for ri in range(len(front_rings) - 1):
        fa, fb = front_rings[ri], front_rings[ri + 1]
        ba, bb = back_rings[ri], back_rings[ri + 1]
        for j in range(n_th):
            jn = (j + 1) % n_th
            bm.faces.new((fa[j], fb[j], fb[jn], fa[jn]))
            bm.faces.new((ba[jn], bb[jn], bb[j], ba[j]))
    fo, bo = front_rings[-1], back_rings[-1]
    for j in range(n_th):
        jn = (j + 1) % n_th
        bm.faces.new((fo[j], rim_verts[j], rim_verts[jn], fo[jn]))
        bm.faces.new((bo[jn], rim_verts[jn], rim_verts[j], bo[j]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()

    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    mod = ob.modifiers.new("Sub", "SUBSURF")
    mod.levels = 1
    mod.render_levels = 1
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier=mod.name)

    sh.paint_gradient(ob, "#B86644", "#F2A86C", "Z", hex_mid="#D08858")
    ob.rotation_euler = Euler([math.radians(a) for a in rot_deg], "XYZ")
    ob.location = Vector(loc)
    a02.apply_xform(ob)
    return a02.finish_mesh(ob, mat, col, smart_uv=True, smooth=True)


def build_amber_horns_leaf_and_tail(col):
    mat_amber = make_amber_gem_mat()

    # Two thick, smoothly curved golden amber horns (richer honey-amber gradient)
    for side, sx in (("l", -1.0), ("r", 1.0)):
        pts = [
            Vector((sx * 0.145, -0.008, 0.415)),
            Vector((sx * 0.192, -0.012, 0.480)),
            Vector((sx * 0.210, -0.010, 0.552)),
            Vector((sx * 0.190, -0.004, 0.620)),
            Vector((sx * 0.150,  0.004, 0.664)),
            Vector((sx * 0.124,  0.008, 0.680)),
        ]
        radii = [0.058, 0.064, 0.056, 0.043, 0.026, 0.013]
        sh.build_curved_tube(
            f"CUR-008-Q4_horn_{side}",
            pts,
            radii,
            18,
            mat_amber,
            col,
            "#AE5812",
            "#FFE488",
            mid_hex="#E6A030",
            subsurf=2,
        )

    # Tall sculpted lobed autumn leaf nestled cleanly between the horns
    mat_leaf = sh.make_vcol_mat("Mat_CUR-008-Q4_Leaf", roughness=0.46, coat=0.14)
    sh.build_curved_tube(
        "CUR-008-Q4_leaf_stem",
        [Vector((0.0, 0.006, 0.462)), Vector((0.0, 0.006, 0.502)), Vector((0.0, 0.008, 0.542))],
        [0.026, 0.018, 0.020],
        12,
        mat_leaf,
        col,
        "#A65C3C",
        "#CB8458",
        subsurf=1,
    )
    build_lobed_autumn_leaf(
        "CUR-008-Q4_autumn_leaf",
        length=0.235,
        width=0.185,
        thick=0.044,
        rot_deg=(-12.0, -4.0, -18.0),
        loc=(0.0, 0.008, 0.526),
        mat=mat_leaf,
        col=col,
    )

    # Plump rounded spiral amber-caramel tail extending further out so it reads clearly in 3/4 view
    mat_tail = sh.make_vcol_mat("Mat_CUR-008-Q4_Tail", roughness=0.52, coat=0.14, sheen=0.18)
    spiral_pts = []
    spiral_radii = []
    n_sp = 12
    for i in range(n_sp):
        t = i / (n_sp - 1)
        if t < 0.34:
            k = t / 0.34
            py = 0.258 + k * 0.142
            pz = 0.198 - k * 0.006
            r = 0.060 - k * 0.010
        else:
            k = (t - 0.34) / 0.66
            ang = math.radians(-82.0 + k * 260.0)
            loop_r = 0.064 * (1.0 - 0.28 * k)
            py = 0.388 + math.cos(ang) * loop_r
            pz = 0.252 + math.sin(ang) * loop_r
            r = 0.050 * (1.0 - 0.40 * k)
        spiral_pts.append(Vector((0.0, py, pz)))
        spiral_radii.append(max(0.018, r))
    sh.build_curved_tube(
        "CUR-008-Q4_spiral_tail",
        spiral_pts,
        spiral_radii,
        16,
        mat_tail,
        col,
        "#C88B5A",
        "#F3C99A",
        mid_hex="#DFAA7B",
        subsurf=1,
    )


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=str(CUR001_BLEND))

    before = {n: sh.hash_object(bpy.data.objects[n]) for n in LOCKED_INHERITED}
    col = bpy.data.objects["CUR-010-Q2_body"].users_collection[0]

    sh.remove_objs(REMOVE_CUR001)
    swap_materials()
    build_amber_horns_leaf_and_tail(col)

    rep = sh.verify_and_save(
        OUT_DIR, "CUR-008-q4-source", LOCKED_INHERITED, before,
        "e5fa897 (CUR-001-original-curlet-q4/CUR-001-q4-source.blend)",
    )
    print("@@JSON@@" + json.dumps(rep))


if __name__ == "__main__":
    main()
