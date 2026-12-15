"""Shared Blender 5.3.0 studio, face-projection, rounded-oval-foot, export & QA helpers
for Dioramates A01 minimalist geometric creature source assets.

Every creature keeps its OWN unique body geometry — this module only shares:
  - Soft matte vinyl Principled BSDF material helper (Blender 5.3 compatible)
  - Plump rounded oval pillow foot builder (exact ground contact z = 0.000 m)
  - BVH-projected bead eye, subtly pillowed cheek volume, and rounded U-smile mouth
  - Clean .blend save + .glb export (Y-up, front +Z) + Cycles studio 4-view render + qa_check
"""
import json
import math
import os
import sys

import bmesh
import bpy
from mathutils import Euler, Vector
from mathutils.bvhtree import BVHTree

MARK = "@@JSON@@"


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_to_linear_rgba(h):
    h = h.lstrip("#")
    r, g, b = (int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))
    return (srgb_to_linear(r), srgb_to_linear(g), srgb_to_linear(b), 1.0)


def clean_scene():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for m in list(bpy.data.meshes):
        bpy.data.meshes.remove(m, do_unlink=True)
    for mat in list(bpy.data.materials):
        bpy.data.materials.remove(mat, do_unlink=True)
    for col in list(bpy.data.collections):
        bpy.data.collections.remove(col)
    for c in list(bpy.data.curves):
        bpy.data.curves.remove(c, do_unlink=True)
    for cam in list(bpy.data.cameras):
        bpy.data.cameras.remove(cam, do_unlink=True)
    for lgt in list(bpy.data.lights):
        bpy.data.lights.remove(lgt, do_unlink=True)
    for mb in list(bpy.data.metaballs):
        bpy.data.metaballs.remove(mb, do_unlink=True)


def link_to_collection(ob, col):
    for c in list(ob.users_collection):
        c.objects.unlink(ob)
    col.objects.link(ob)


def smooth_shade(ob):
    me = ob.data
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    me.update()


def add_smart_uv(ob):
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.03, correct_aspect=True)
    bpy.ops.object.mode_set(mode="OBJECT")


def make_vinyl_material(name, hex_color, roughness=0.64, spec_ior=0.26, sheen=0.18, sheen_rough=0.62, sss=0.12):
    """Soft matte designer-toy vinyl Principled BSDF (Blender 5.3 — no deprecated use_nodes)."""
    mat = bpy.data.materials.new(name)
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = hex_to_linear_rgba(hex_color)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = 0.0
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = spec_ior
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = sheen
    if "Sheen Roughness" in bsdf.inputs:
        bsdf.inputs["Sheen Roughness"].default_value = sheen_rough
    if "Subsurface Weight" in bsdf.inputs and sss > 0.0:
        bsdf.inputs["Subsurface Weight"].default_value = sss
    if "Subsurface Scale" in bsdf.inputs and sss > 0.0:
        bsdf.inputs["Subsurface Scale"].default_value = 0.015
    return mat


def make_vertex_color_vinyl_material(name, roughness=0.66, spec_ior=0.24, sheen=0.20, sss=0.14):
    """Matte vinyl material driven by a 'Color' vertex color attribute (exports cleanly to glTF COLOR_0)."""
    mat = bpy.data.materials.new(name)
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    vcol = nt.nodes.new("ShaderNodeVertexColor")
    vcol.layer_name = "Color"
    nt.links.new(vcol.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = 0.0
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = spec_ior
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = sheen
    if "Sheen Roughness" in bsdf.inputs:
        bsdf.inputs["Sheen Roughness"].default_value = 0.65
    if "Subsurface Weight" in bsdf.inputs and sss > 0.0:
        bsdf.inputs["Subsurface Weight"].default_value = sss
    if "Subsurface Scale" in bsdf.inputs and sss > 0.0:
        bsdf.inputs["Subsurface Scale"].default_value = 0.018
    return mat


def add_socket(name, loc, parent, col):
    emp = bpy.data.objects.new(name, None)
    emp.empty_display_type = "ARROWS"
    emp.empty_display_size = 0.05
    emp.location = loc
    emp.parent = parent
    col.objects.link(emp)
    return emp


def build_oval_foot(name, loc_xy, rx, ry, height, yaw_deg, col, mat, segs=(24, 16)):
    """Plump rounded oval pillow foot (NO flat cylindrical walls!) resting exact at z = 0.0000 m."""
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs[0], ring_count=segs[1], radius=1.0, location=(0, 0, 0))
    ob = bpy.context.active_object
    ob.name = name
    ob.data.name = name
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    for v in bm.verts:
        ux, uy, uz = v.co.x, v.co.y, v.co.z
        # Soft plump oval pillow profile widest around lower-mid belly, gently rounded bottom cushion
        belly = 1.0 + 0.07 * (1.0 - uz * uz) - 0.04 * max(0.0, uz)
        x = ux * rx * belly
        y = uy * ry * belly
        # Soften only the lowest tip subtly so the toy rests stably without looking flat-chopped
        if uz < -0.78:
            uz_s = -0.78 + (uz + 0.78) * 0.42
        else:
            uz_s = uz
        zn = (uz_s + 0.8724) / 1.8724
        v.co = Vector((x, y, zn * height))
    min_z = min(v.co.z for v in bm.verts)
    for v in bm.verts:
        v.co.z -= min_z
    bm.normal_update()
    bm.to_mesh(ob.data)
    bm.free()
    ob.rotation_euler = Euler((0.0, 0.0, math.radians(yaw_deg)), "XYZ")
    ob.location = (loc_xy[0], loc_xy[1], 0.0)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    ob.data.materials.append(mat)
    smooth_shade(ob)
    add_smart_uv(ob)
    link_to_collection(ob, col)
    return ob


def make_body_bvh(body_ob):
    bm = bmesh.new()
    bm.from_mesh(body_ob.data)
    bm.transform(body_ob.matrix_world)
    bvh = BVHTree.FromBMesh(bm)
    bm.free()
    return bvh


def build_surface_eye(name, bvh, probe_x, probe_z, radius, depth, col, mat_ink):
    """Raycast from front (-Y) onto ANY body mesh and embed a smooth rounded bead eye cleanly."""
    origin = Vector((probe_x, -2.0, probe_z))
    direction = Vector((0.0, 1.0, 0.0))
    loc, normal, _, _ = bvh.ray_cast(origin, direction)
    if loc is None:
        raise RuntimeError(f"{name}: eye raycast missed body at x={probe_x}, z={probe_z}")
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=1.0, location=(0, 0, 0))
    ob = bpy.context.active_object
    ob.name = name
    ob.data.name = name
    ob.scale = (radius, radius * 1.04, depth)
    ob.rotation_mode = "QUATERNION"
    ob.rotation_quaternion = normal.normalized().to_track_quat("Z", "Y")
    # Embed back 35% inside the body surface so it never floats
    ob.location = loc - normal.normalized() * (depth * 0.32)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    ob.data.materials.append(mat_ink)
    smooth_shade(ob)
    add_smart_uv(ob)
    link_to_collection(ob, col)
    return ob


def build_surface_cheek(name, bvh, probe_x, probe_z, radius, relief, col, mat_cheek, aspect_y=0.92):
    """Subtly rounded pillow cheek volume conformed via BVH onto ANY body mesh (0 z-fight, 0 float)."""
    origin = Vector((probe_x, -2.0, probe_z))
    loc0, n0, _, _ = bvh.ray_cast(origin, Vector((0.0, 1.0, 0.0)))
    if loc0 is None:
        raise RuntimeError(f"{name}: cheek raycast missed body at x={probe_x}, z={probe_z}")
    n0 = n0.normalized()
    t_right = Vector((0, 0, 1)).cross(n0).normalized()
    t_up = n0.cross(t_right).normalized()

    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=10, radius=1.0, location=(0, 0, 0))
    ob = bpy.context.active_object
    ob.name = name
    ob.data.name = name
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    for v in bm.verts:
        lx = v.co.x * radius
        ly = v.co.y * radius * aspect_y
        lz = v.co.z
        probe = loc0 + t_right * lx + t_up * ly + n0 * 0.40
        hit, hn, _, _ = bvh.ray_cast(probe, -n0)
        if hit is None:
            hit, hn = loc0 + t_right * lx + t_up * ly, n0
        else:
            hn = hn.normalized()
        # Smooth rounded pillow dome on front (+relief) and tucked rear rim inside body (-4.5 mm)
        if lz >= 0:
            off = relief * (0.28 + 0.72 * math.sqrt(max(0.0, lz)))
        else:
            off = -0.0045 * (1.0 - lz)
        v.co = hit + hn * off
    bm.normal_update()
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.materials.append(mat_cheek)
    smooth_shade(ob)
    add_smart_uv(ob)
    link_to_collection(ob, col)
    return ob


def build_surface_mouth(name, bvh, center_z, half_w, drop, tube_r, col, mat_ink):
    """Smooth rounded U-smile arc conformed cleanly onto ANY body front surface (-Y) with round caps."""
    steps = 12
    pts = []
    for i in range(steps + 1):
        t = (i / steps) * 2.0 - 1.0
        px = t * half_w
        pz = center_z + drop * (t * t)
        hit, hn, _, _ = bvh.ray_cast(Vector((px, -2.0, pz)), Vector((0.0, 1.0, 0.0)))
        if hit is None:
            raise RuntimeError(f"{name}: mouth raycast missed body at x={px}, z={pz}")
        pts.append(hit + hn.normalized() * (tube_r * 0.28))

    curve_data = bpy.data.curves.new(f"{name}_curve", type="CURVE")
    curve_data.dimensions = "3D"
    curve_data.bevel_depth = tube_r
    curve_data.bevel_resolution = 5
    curve_data.use_fill_caps = False
    spline = curve_data.splines.new("POLY")
    spline.points.add(len(pts) - 1)
    for i, pt in enumerate(pts):
        spline.points[i].co = (pt.x, pt.y, pt.z, 1.0)
    tmp_ob = bpy.data.objects.new(f"{name}_tmp", curve_data)
    col.objects.link(tmp_ob)

    bpy.ops.object.select_all(action="DESELECT")
    tmp_ob.select_set(True)
    bpy.context.view_layer.objects.active = tmp_ob
    bpy.ops.object.convert(target="MESH")
    ob = bpy.context.active_object
    ob.name = name
    ob.data.name = name
    bpy.data.curves.remove(curve_data)

    caps = []
    for end_pt in (pts[0], pts[-1]):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=8, radius=tube_r * 0.96, location=end_pt)
        caps.append(bpy.context.active_object)
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    for c in caps:
        c.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.join()
    ob.data.materials.append(mat_ink)
    smooth_shade(ob)
    add_smart_uv(ob)
    link_to_collection(ob, col)
    return ob


def compute_bounds(parts):
    pts = [ob.matrix_world @ v.co for ob in parts for v in ob.data.vertices]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    return {
        "min": [round(x, 4) for x in lo],
        "max": [round(x, 4) for x in hi],
        "size_m": [round(hi.x - lo.x, 4), round(hi.y - lo.y, 4), round(hi.z - lo.z, 4)],
        "width_cm": round((hi.x - lo.x) * 100, 1),
        "depth_cm": round((hi.y - lo.y) * 100, 1),
        "height_cm": round((hi.z - lo.z) * 100, 1),
    }


def setup_refined_studio(world_hex="#FDF5EB", center=Vector((0, 0, 0.35))):
    """Refined 3:1 soft directional designer-toy studio lighting (Cycles CPU + OpenImageDenoise)."""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 48
    scene.cycles.use_denoising = True
    scene.render.resolution_percentage = 100
    scene.render.image_settings.media_type = "IMAGE"
    scene.render.image_settings.file_format = "PNG"

    try:
        scene.view_settings.view_transform = "Khronos PBR Neutral"
        scene.view_settings.look = "None"
    except Exception:
        scene.view_settings.view_transform = "Standard"
    scene.view_settings.exposure = 0.0

    world = bpy.data.worlds.new("PreviewWorld")
    scene.world = world
    bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs["Color"].default_value = hex_to_linear_rgba(world_hex)
    bg.inputs["Strength"].default_value = 0.85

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

    # 3:1 soft directional sculpting key vs cool-neutral fill + gentle rim for vinyl depth
    add_area("_key", (-1.8, -2.0, 2.3), 128.0, 1.85, "#FFF7EC")
    add_area("_fill", (2.2, -1.5, 1.25), 36.0, 2.6, "#F3F6FF")
    add_area("_rim", (0.9, 2.2, 1.9), 42.0, 1.8, "#FFF2E6")
    return scene


def export_render_and_qa(species, root_dir, root, parts, sockets, bounds, tq_yaw_deg=-31.0, cam_dist=None):
    """Save clean .blend, export clean .glb, render 4 studio views, and run blender-asset-qa on re-import."""
    import addon_utils
    addon_utils.enable("io_scene_gltf2", default_set=False)

    out_dir = os.path.join(root_dir, "assets", "creature", species)
    preview_dir = os.path.join(out_dir, "previews")
    os.makedirs(out_dir, exist_ok=True)
    os.makedirs(preview_dir, exist_ok=True)

    # 1. Save CLEAN editable source .blend BEFORE adding preview studio objects
    blend_path = os.path.join(out_dir, f"{species}-source.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)

    # 2. Export CLEAN source .glb (Y-up, front +Z, exact 1 u = 1 m)
    bpy.ops.object.select_all(action="DESELECT")
    root.select_set(True)
    for o in parts + sockets:
        o.select_set(True)
    glb_path = os.path.join(out_dir, f"{species}-source.glb")
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_extras=True,
        export_materials="EXPORT",
    )

    # 3. Render 4 clean studio views (768x768)
    max_dim = max(bounds["size_m"])
    dist = cam_dist if cam_dist is not None else max(1.95, max_dim * 2.85)
    center = Vector((0.0, 0.0, bounds["size_m"][2] * 0.49))
    scene = setup_refined_studio(world_hex="#FDF5EB", center=center)
    scene.render.resolution_x = 768
    scene.render.resolution_y = 768

    cam_data = bpy.data.cameras.new("_preview_cam")
    cam_data.lens = 72
    cam = bpy.data.objects.new("_preview_cam", cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam

    yaw = math.radians(tq_yaw_deg)
    views = {
        "front": (0.0, -dist, center.z + 0.05),
        "side": (dist, 0.0, center.z + 0.05),
        "rear": (0.0, dist, center.z + 0.08),
        "three-quarter": (dist * math.sin(yaw), -dist * math.cos(yaw), center.z + 0.24),
    }
    renders = {}
    for vname, loc in views.items():
        cam.location = loc
        cam.rotation_euler = (center - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        out_path = os.path.join(preview_dir, f"{species}-render-{vname}.png")
        scene.render.filepath = out_path
        bpy.ops.render.render(write_still=True)
        renders[vname] = out_path

    # 4. Re-import actual exported GLB and run blender-asset-qa
    clean_scene()
    bpy.ops.import_scene.gltf(filepath=glb_path)
    qa_path = os.path.join(root_dir, ".claude", "skills", "blender-asset-qa", "scripts")
    sys.path.insert(0, qa_path)
    import qa_check
    mesh_names = [o.name for o in bpy.data.objects if o.type == "MESH"]
    qa = qa_check.run(objects=mesh_names, profile="game", uv=True)
    total_tris = sum(v["tris"] for v in qa["objects"].values())

    report = {
        "ok": True,
        "species": species,
        "blend": blend_path,
        "glb": glb_path,
        "glb_bytes": os.path.getsize(glb_path),
        "bounds": bounds,
        "total_tris": total_tris,
        "mesh_count": len(mesh_names),
        "socket_count": len(sockets),
        "qa_pass": qa["pass"],
        "qa_errors": qa["errors"],
        "ground_z": qa["ground_z"],
        "zfighting": qa["zfighting"],
        "floating": qa["floating"],
        "renders": renders,
    }
    print(MARK + json.dumps(report))
    return report
