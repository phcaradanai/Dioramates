"""Refine just the Q4 Solstice crest, paint and optics. The original pilot stays editable."""
import hashlib
import json
import struct
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build as pilot

HERE = pilot.HERE
SOURCE = pilot.DEST / "CIN-008-q4-source.blend"
DEST = pilot.FAMILY / "CIN-008-solstice-q4-r02"
PROOF = pilot.PROOF / "revision-02"
ID = pilot.ID
RECIPES = json.loads((HERE / "revision02-materials.json").read_text())
CREST = ("crest_far", "crest_center", "crest_near")


def geometry_lock():
    """Hash geometry, UVs, transforms and socket placement. Paint and material slots may change."""
    result = {}
    for obj in sorted(bpy.context.scene.objects, key=lambda item: item.name):
        if obj.name.removeprefix(ID + "_") in CREST or obj.type not in {"EMPTY", "MESH"}:
            continue
        values = [tuple(row) for row in obj.matrix_world]
        if obj.type == "MESH":
            mesh = obj.data
            values.extend([
                [tuple(v.co) for v in mesh.vertices],
                [tuple(p.vertices) for p in mesh.polygons],
                [[tuple(uv.uv) for uv in layer.data] for layer in mesh.uv_layers],
            ])
        result[obj.name] = hashlib.sha256(json.dumps(values).encode()).hexdigest()
    return result


def configure(mat, recipe):
    settings = RECIPES[recipe]
    mat.name = "Mat_CIN-008-R02_" + recipe.replace(" ", "")
    shader = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    for key, value in settings["blender"].items():
        shader.inputs[key].default_value = value
    if "depth" in settings:
        absorption = mat.node_tree.nodes.new("ShaderNodeVolumeAbsorption")
        absorption.inputs["Color"].default_value = (*settings["attenuationColor"], 1)
        absorption.inputs["Density"].default_value = 1 / settings["attenuationDistance"]
        output = next(n for n in mat.node_tree.nodes if n.type == "OUTPUT_MATERIAL")
        mat.node_tree.links.new(absorption.outputs["Volume"], output.inputs["Volume"])


def pigment_at(stops, t):
    for (a, low), (b, high) in zip(stops, stops[1:]):
        if t <= b:
            u = max(0, (t - a) / (b - a))
            return low.lerp(high, u * u * (3 - 2 * u))
    return stops[-1][1]


def recolor(obj, colors, sample):
    stops = [(t, Vector(pilot.hex_to_linear(color))) for t, color in colors]
    attr = obj.data.color_attributes["Color"]
    for loop in obj.data.loops:
        point = obj.data.vertices[loop.vertex_index].co
        attr.data[loop.index].color = (*pigment_at(stops, sample(point)), 1)


def amend_gltf(path, settings=None):
    """Use native KHR optics for a named recipe map, defaulting to the four Solstice surfaces."""
    binary = path.read_bytes()
    json_size, chunk_type = struct.unpack_from("<I4s", binary, 12)
    assert binary[:4] == b"glTF" and chunk_type == b"JSON"
    doc = json.loads(binary[20:20 + json_size])
    used = set(doc["extensionsUsed"])
    if settings is None:
        settings = {"Mat_CIN-008-R02_" + k.replace(" ", ""): v for k, v in RECIPES.items()}
    for mat in doc["materials"]:
        recipe = settings.get(mat["name"])
        if not recipe:
            continue
        extensions = mat.setdefault("extensions", {})
        film = recipe["blender"]["Thin Film Thickness"]
        extensions["KHR_materials_iridescence"] = {
            "iridescenceFactor": recipe["film"],
            "iridescenceIor": recipe["blender"]["Thin Film IOR"],
            "iridescenceThicknessMinimum": film,
            "iridescenceThicknessMaximum": film,
        }
        used.add("KHR_materials_iridescence")
        if "depth" in recipe:
            mat["doubleSided"] = False  # closed volumes with outward normals
            extensions["KHR_materials_volume"] = {
                "thicknessFactor": recipe["depth"],
                "attenuationColor": recipe["attenuationColor"],
                "attenuationDistance": recipe["attenuationDistance"],
            }
            used.add("KHR_materials_volume")
    # Keep the original R01 foot material response when exporting from the editable source.
    for mat in doc["materials"]:
        if mat["name"] == "Mat_CIN-008-Q4_WhiteGoldPearl_Feet":
            mat.setdefault("extensions", {})["KHR_materials_iridescence"] = {
                "iridescenceFactor": .24, "iridescenceIor": 1.42,
                "iridescenceThicknessMinimum": 330, "iridescenceThicknessMaximum": 330,
            }
    doc["extensionsUsed"] = sorted(used)
    encoded = json.dumps(doc, separators=(",", ":")).encode()
    encoded += b" " * (-len(encoded) % 4)
    tail = binary[20 + json_size:]
    path.write_bytes(struct.pack("<4sIII4s", b"glTF", 2, 20 + len(encoded) + len(tail),
                                 len(encoded), b"JSON") + encoded + tail)


def build():
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE))
    bpy.context.view_layer.update()
    DEST.mkdir(parents=True, exist_ok=True)
    PROOF.mkdir(parents=True, exist_ok=True)
    original_lock = geometry_lock()
    body = bpy.data.objects[ID + "_body"]
    collection = body.users_collection[0]
    crest_objs = [bpy.data.objects[f"{ID}_{name}"] for name in CREST]
    old_top = max(v.co.z for obj in crest_objs for v in obj.data.vertices)
    crest = crest_objs[0].data.materials[0]
    configure(crest, "Crest Pearl")
    for obj in crest_objs:
        mesh = obj.data
        bpy.data.objects.remove(obj, do_unlink=True)
        if mesh.users == 0:
            bpy.data.meshes.remove(mesh)

    # Space the upper and middle tips in both catalog and desktop camera projections.
    shapes = [
        ("crest_far", [(-.095,.014,.473,.048),(-.092,.034,.549,.066),
                       (-.055,.080,.589,.058),(-.023,.123,.597,.037),(.003,.152,.634,.011)],
         ("#ECCDAD", "#FFF1D4", "#CAB0E3")),
        ("crest_center", [(-.038,-.117,.459,.047),(-.029,-.081,.531,.072),
                          (.014,-.020,.560,.065),(.093,.047,.564,.042),(.140,.083,.599,.010)],
         ("#E6B88F", "#FFF4DB", "#E7C6E3")),
        ("crest_near", [(.041,-.145,.454,.035),(.065,-.116,.513,.058),
                        (.129,-.048,.536,.066),(.191,.023,.534,.042),(.222,.071,.572,.011)],
         ("#E7B68B", "#FFF0D1", "#F0C5CB")),
    ]
    new_crest = [pilot.swept(name, spec, collection, crest, colors) for name, spec, colors in shapes]
    new_top = max(v.co.z for obj in new_crest for v in obj.data.vertices)
    shoulder = .51
    for obj in new_crest:
        for v in obj.data.vertices:
            if v.co.z > shoulder:
                v.co.z = shoulder + (v.co.z - shoulder) * (old_top - shoulder) / (new_top - shoulder)

    horn = bpy.data.objects[ID + "_horn_l"].data.materials[0]
    tail = bpy.data.objects[ID + "_tail"]
    tail_material = horn.copy()
    configure(horn, "Champagne Solar Glass")
    configure(tail_material, "Crescent Solar Pearl")
    tail.data.materials[0] = tail_material
    for side in ("l", "r"):
        recolor(bpy.data.objects[f"{ID}_horn_{side}"],
                [(0, "#BD8448"), (.42, "#D5A365"), (.74, "#ECC385"), (1, "#FFF0CE")],
                lambda v: (v.z - .39) / .16 + .42 * (-v.y - .10))
    recolor(tail, [(0, "#CC935B"), (.29, "#EDB978"), (.55, "#FFDEAA"),
                   (.78, "#F3C0C6"), (1, "#C6A9E4")],
            lambda v: (v.z - .17) / .26 + .65 * (v.y - .35) + .72 * (v.x - .11))

    body_material = body.data.materials[0]
    configure(body_material, "White Gold Pearl")
    tex = next(n for n in body_material.node_tree.nodes if n.type == "TEX_IMAGE")
    tex.image = bpy.data.images.load(str(DEST / "Solstice-Albedo.png"), check_existing=False)
    tex.image.colorspace_settings.name = "sRGB"
    tex.image.pack()
    bpy.context.view_layer.update()
    assert geometry_lock() == original_lock, "A locked mesh, UV layer or socket was edited"
    parts = [obj for obj in collection.objects if obj.type == "MESH"]
    data = pilot.save_and_export(parts, DEST / "CIN-008-q4-r02-source.blend", DEST / "CIN-008-q4-r02.runtime.glb")
    amend_gltf(pilot.ROOT / data["glb"])
    for key in ("blend", "glb"):
        data[key] = Path(data[key]).relative_to(pilot.ROOT).as_posix()
    assert data["totalTris"] == 12092 and abs(data["bounds"]["height"] - old_top) < .0001
    (PROOF / "model.json").write_text(json.dumps(data, indent=2) + "\n")
    (PROOF / "geometry-lock.json").write_text(json.dumps({
        "baseline": "acf0052", "lockedAndIdentical": original_lock,
        "refinedGeometry": [obj.name for obj in new_crest],
        "originalHeightMeters": old_top,
    }, indent=2) + "\n")


if __name__ == "__main__":
    if "--render" in sys.argv:
        pilot.render_asset(DEST / "CIN-008-q4-r02-source.blend", PROOF)
    else:
        build()
