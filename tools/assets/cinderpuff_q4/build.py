"""Build only the CIN-008 Q4 review asset from the frozen-in-Git R2 source."""
import json
import math
import struct
import sys
import zlib
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(HERE.parent / "puddlim_q4"))
from golden_base import append_golden_ink_material, build_swept_tube, hex_to_linear, save_and_export
from render_cycles import aim, setup_studio

FAMILY = ROOT / "assets/creature/variants/cinderpuff"
SOURCE = FAMILY / "CIN-008-solstice-r2/CIN-008-r2-source.blend"
DEST = FAMILY / "CIN-008-solstice-q4"
PROOF = ROOT / "reports/art-production/cinderpuff-q4/CIN-008"
ID = "CIN-008"
RECIPES = json.loads((HERE / "solstice-materials.json").read_text())


def material_name(recipe):
    # The legacy loader reserves names containing "crystal" for its opal override.
    name = "ChampagneSolarGlass" if recipe == "Champagne Solar Crystal" else recipe.replace(" ", "")
    return "Mat_CIN-008-Q4_" + name


def material(recipe, pigment):
    mat = bpy.data.materials.new(material_name(recipe))
    nodes = mat.node_tree.nodes
    shader = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    shader.inputs["Metallic"].default_value = 0
    for key, value in RECIPES[recipe].items():
        shader.inputs[key].default_value = value
    if pigment == "Color":
        color = nodes.new("ShaderNodeVertexColor")
        color.layer_name = "Color"
        mat.node_tree.links.new(color.outputs["Color"], shader.inputs["Base Color"])
    else:
        shader.inputs["Base Color"].default_value = (*hex_to_linear(pigment), 1)
    return mat, shader


def paint_body(body, cheeks):
    """Use the inherited azimuth/height UVs and write an sRGB albedo without baked light."""
    res = 1024
    u = ((np.arange(res) + 0.5) / res)[None, :]
    v = (1 - (np.arange(res) + 0.5) / res)[:, None]
    side = np.abs(u - 0.5)
    pale = np.array([255, 240, 213], dtype=float)
    warm = np.array([237, 198, 154], dtype=float)
    rose = np.array([225, 192, 214], dtype=float)
    belly = 0.75 * np.clip(1 - v / 0.55, 0, 1) ** 1.5
    back = 0.87 * np.clip((side - 0.15) / 0.30, 0, 1) * np.exp(-((v - 0.5) / 0.32) ** 2)
    rgb = pale + (warm - pale) * belly[..., None] + (rose - pale) * back[..., None]
    stripe = 0.31 + 0.085 * np.sin(np.clip((side - 0.10) / 0.34, 0, 1) * 2.4 * np.pi)
    width = 0.045 * np.sin(np.clip((side - 0.095) / 0.22, 0, 1) * np.pi / 2)
    ribbon = np.clip((width - np.abs(v - stripe)) * 350, 0, 1)
    ribbon *= np.clip((side - 0.097) * 85, 0, 1) * np.clip((0.49 - side) * 36, 0, 1)
    rgb += (np.array([255, 249, 226]) - rgb) * ribbon[..., None] * 0.9
    for s, z, size, tint in [(0.215, 0.53, 0.031, [255, 250, 227]),
                              (0.286, 0.51, 0.029, [252, 239, 222]),
                              (0.23, 0.225, 0.033, [255, 236, 167])]:
        mask = np.clip((1 - np.abs(side - s) / (size * 0.35) - np.abs(v - z) / size) * 9, 0, 1)
        rgb += (np.array(tint) - rgb) * mask[..., None]
    zmin = min(p.co.z for p in body.data.vertices)
    zmax = max(p.co.z for p in body.data.vertices)
    for cheek in cheeks:
        p = sum((vert.co for vert in cheek.data.vertices), Vector()) / len(cheek.data.vertices)
        uc = math.atan2(p.x, -p.y) / math.tau + 0.5
        vc = (p.z - zmin) / (zmax - zmin)
        radius = np.sqrt(((u - uc) / 0.022) ** 2 + ((v - vc) / 0.058) ** 2)
        opacity = 0.77 * np.clip((1.19 - radius) / 0.31, 0, 1)
        rgb += (np.array([246, 174, 157]) - rgb) * opacity[..., None]
    rows = b"".join(b"\x00" + row.tobytes() for row in np.rint(rgb).clip(0, 255).astype(np.uint8))

    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data))

    out = DEST / "Solstice-Albedo.png"
    out.write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", res, res, 8, 2, 0, 0, 0))
                    + chunk(b"sRGB", b"\x00") + chunk(b"IDAT", zlib.compress(rows, 9)) + chunk(b"IEND", b""))
    return out


def swept(name, spec, collection, mat, colors, segments=18):
    """Interpolate the landmarks with Catmull–Rom and reuse R03's watertight capped sweep."""
    controls = [Vector(row) for row in spec]
    centers, radii = [], []
    for i in range(len(controls) - 1):
        a, b, c, d = (controls[min(max(i + j, 0), len(controls) - 1)] for j in (-1, 0, 1, 2))
        for j in range(5):
            t = j / 5
            point = 0.5 * (2*b + (c-a)*t + (2*a-5*b+4*c-d)*t*t + (-a+3*b-3*c+d)*t*t*t)
            centers.append(point.to_3d())
            radii.append(point.w)
    centers.append(controls[-1].to_3d())
    radii.append(controls[-1].w)
    pigment = [Vector(hex_to_linear(c)) for c in colors]

    def gradient(t, _p):
        return pigment[0].lerp(pigment[1], t / 0.56) if t < 0.56 else pigment[1].lerp(pigment[2], (t - 0.56) / 0.44)

    return build_swept_tube(f"{ID}_{name}", centers, radii, collection, mat, n_ring=segments, color_fn=gradient)


def export_thin_film(path):
    """Carry the Q4 film treatment through Blender's glTF exporter to stock GLTFLoader."""
    source = path.read_bytes()
    json_size, chunk_type = struct.unpack_from("<I4s", source, 12)
    assert source[:4] == b"glTF" and chunk_type == b"JSON"
    doc = json.loads(source[20:20 + json_size])
    strengths = {"White Gold Pearl": .24, "Crest Pearl": .38, "Champagne Solar Crystal": .33}
    for recipe, strength in strengths.items():
        name = material_name(recipe)
        for entry in doc["materials"]:
            if entry["name"] not in (name, name + "_Feet"):
                continue
            thickness = RECIPES[recipe]["Thin Film Thickness"]
            entry.setdefault("extensions", {})["KHR_materials_iridescence"] = {
                "iridescenceFactor": strength,
                "iridescenceIor": RECIPES[recipe]["Thin Film IOR"],
                "iridescenceThicknessMinimum": thickness,
                "iridescenceThicknessMaximum": thickness,
            }
    doc["extensionsUsed"].append("KHR_materials_iridescence")
    payload = json.dumps(doc, separators=(",", ":")).encode("utf-8")
    payload += b" " * (-len(payload) % 4)
    tail = source[20 + json_size:]
    path.write_bytes(struct.pack("<4sIII4s", b"glTF", 2, 20 + len(payload) + len(tail),
                                 len(payload), b"JSON") + payload + tail)


def build():
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE))
    DEST.mkdir(parents=True, exist_ok=True)
    PROOF.mkdir(parents=True, exist_ok=True)
    body = bpy.data.objects[f"{ID}_body"]
    collection = body.users_collection[0]
    cheeks = [bpy.data.objects[f"{ID}_cheek_{s}"] for s in ("l", "r")]
    pearl, shader = material("White Gold Pearl", "#FFF0D5")
    tex = pearl.node_tree.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(str(paint_body(body, cheeks)))
    tex.image.colorspace_settings.name = "sRGB"
    tex.image.pack()
    pearl.node_tree.links.new(tex.outputs["Color"], shader.inputs["Base Color"])
    body.data.materials[0] = pearl

    feet_mat = pearl.copy()
    feet_mat.name = pearl.name + "_Feet"
    feet_mat.node_tree.nodes.remove(next(n for n in feet_mat.node_tree.nodes if n.type == "TEX_IMAGE"))
    next(n for n in feet_mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Base Color"].default_value = (
        *hex_to_linear("#F5DCB7"), 1)
    for ob in collection.objects:
        if "_foot_" in ob.name:
            ob.data.materials[0] = feet_mat
            for vert in ob.data.vertices:
                # Keep the grounded pad and round the full, buried shoulder into the belly.
                vert.co.z *= 1.09
    ink = append_golden_ink_material()
    for part in ("eye_l", "eye_r", "mouth"):
        bpy.data.objects[f"{ID}_{part}"].data.materials[0] = ink

    for ob in list(collection.objects):
        if ob.name.startswith(f"{ID}-R2_") or ob in cheeks:
            bpy.data.objects.remove(ob, do_unlink=True)

    crystal, _ = material("Champagne Solar Crystal", "Color")
    crest, _ = material("Crest Pearl", "Color")
    for name, sign in (("horn_l", -1), ("horn_r", 1)):
        swept(name, [(sign*.142,-.067,.404,.039),(sign*.163,-.089,.434,.051),
                     (sign*.171,-.104,.472,.039),(sign*.181,-.111,.516,.020),
                     (sign*.204,-.108,.544,.008)], collection, crystal,
              ("#DDA86D", "#F6CE88", "#FFE8B0"))
    swept("crest_far", [(-.063,-.009,.471,.051),(-.071,.020,.542,.061),
                       (-.043,.081,.578,.050),(-.002,.142,.582,.028),(.018,.173,.636,.008)],
          collection, crest, ("#F4CAAC","#FFF1D6","#E3C5E9"))
    swept("crest_center", [(-.029,-.116,.461,.046),(-.026,-.085,.543,.065),
                           (.006,-.004,.594,.054),(.079,.061,.599,.026),(.116,.089,.622,.008)],
          collection, crest, ("#F1CFB1","#FFF4D9","#F8D7D4"))
    swept("crest_near", [(.036,-.135,.465,.033),(.065,-.111,.530,.054),
                         (.125,-.033,.551,.058),(.184,.043,.549,.037),(.212,.079,.579,.010)],
          collection, crest, ("#F0C4A4","#FFF1D0","#F7CCC8"))
    swept("tail", [(0,.222,.175,.042),(.060,.294,.202,.052),(.114,.386,.242,.064),
                   (.132,.428,.315,.063),(.114,.427,.389,.055),(.083,.381,.446,.033),
                   (.055,.315,.452,.009)], collection, crystal, ("#DFAF7A","#FFE29F","#DFBAE5"))

    for ob in [body, *(o for o in collection.objects if "_foot_" in o.name)]:
        mesh = bmesh.new()
        mesh.from_mesh(ob.data)
        bmesh.ops.remove_doubles(mesh, verts=mesh.verts[:], dist=0.00001)
        bmesh.ops.recalc_face_normals(mesh, faces=mesh.faces[:])
        mesh.to_mesh(ob.data)
        mesh.free()

    parts = [ob for ob in collection.objects if ob.type == "MESH"]
    data = save_and_export(parts, DEST / "CIN-008-q4-source.blend", DEST / "CIN-008-q4.runtime.glb")
    export_thin_film(Path(data["glb"]))
    for key in ("blend", "glb"):
        data[key] = Path(data[key]).relative_to(ROOT).as_posix()
    assert data["totalTris"] <= 14000 and data["bounds"]["height"] <= 1.0
    (PROOF / "model.json").write_text(json.dumps(data, indent=2) + "\n")


def render_asset(source, output, before=False):
    bpy.ops.wm.open_mainfile(filepath=str(source))
    camera = setup_studio(res=560, samples=24)
    scene = bpy.context.scene
    scene.view_settings.exposure = -0.67
    bpy.data.objects["_gate_floor"].scale *= 10
    shots = [
        ("hero", 34, 10, 1.94, (.015,.065,.310)),
        ("front", 0, 9, 1.94, (.02,0,.310)),
        ("side", 90, 9, 1.94, (.02,.09,.310)),
        ("rear", 180, 12, 1.94, (.02,.08,.310)),
        ("horn", 62, 15, .69, (.172,-.089,.485)),
        ("crest", 51, 25, .88, (.044,.014,.555)),
        ("tail", 99, 12, .78, (.105,.35,.327)),
    ]
    if before:
        shots = [("previous-" + shots[0][0], *shots[0][1:])]
    if "--draft" in sys.argv:
        shots = shots[:1]
        scene.render.resolution_percentage = 68
        scene.cycles.samples = 12
    for name, yaw, tilt, distance, target in shots:
        aim(camera, yaw, tilt, distance, Vector(target))
        scene.render.filepath = str(output / (name + ".png"))
        bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    if "--render" in sys.argv:
        before = "--baseline" in sys.argv
        render_asset(SOURCE if before else DEST / "CIN-008-q4-source.blend", PROOF, before)
    else:
        build()
