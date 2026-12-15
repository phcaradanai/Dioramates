# Blender headless: bake a multi-azimuth, fixed-elevation orthographic impostor set from an UNTOUCHED original GLB.
# Passes (all unlit, no shadows, nothing directional is baked so day/night stays dynamic):
#   albedo  - base colour texture (times the material's baseColorFactor) straight to emission, transparent film, 8-bit sRGB
#   normal  - camera-space normal * 0.5 + 0.5 (raw, linear, 16-bit); the material's tangent-space normal map perturbs it
#   depth   - camera-space distance mapped to [0..1] over +-depthRange metres around the target (raw, linear, 16-bit)
#   mr      - the material's metallic-roughness texels as stored (raw, linear, 16-bit): measurement of the PBR factors
# Every pass renders at frameSize * supersample pixels; bake.mjs box-filters it down (coverage weighted).
# Writes one PNG per frame per pass into <outdir>/<set>/<pass>_<NN>.png and <outdir>/bake.json (camera and metric metadata).
# Usage: blender -b --python bake_impostor.py -- <src.glb> <outdir> <json-params>
#   params: frames, elevationDeg, height, paddingFraction, orthoMeters (0 = fit), depthRange (0 = fit), baseColorFactor,
#           normalMap, views (list of frame indices, default all), sets: [{name, frameSize, supersample, samples, filter,
#           passes, dither}]  (a single set is built from the top-level frameSize / supersample / samples when `sets` is absent)
import bpy, sys, math, os, json, time
import numpy as np
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
src, outdir, params = argv[0], argv[1], json.loads(argv[2])
FRAMES = int(params.get('frames', 16))
ELEV = float(params.get('elevationDeg', 33))
HEIGHT = float(params.get('height', 3.6))
PAD_FRACTION = float(params.get('paddingFraction', 1 / 32))   # guard per side as a fraction of the cell: the geometry never enters it
ORTHO = float(params.get('orthoMeters', 0))      # 0 = fit the projected vertices (+ guard)
DEPTH_RANGE = float(params.get('depthRange', 0))  # 0 = fit the vertices
FACTOR = params.get('baseColorFactor', [1, 1, 1, 1])
USE_NORMAL_MAP = bool(params.get('normalMap', True))
NORMAL_SPACE = params.get('normalSpace', 'CAMERA')  # 'WORLD' is a diagnostic: the pass then holds the world-space normal
VIEWS = params.get('views') or list(range(FRAMES))
SETS = params.get('sets') or [{'name': '.', 'frameSize': int(params.get('frameSize', 256)), 'supersample': int(params.get('supersample', 2)),
                               'samples': int(params.get('samples', 8)), 'filter': float(params.get('filter', 1.0)), 'passes': params.get('passes', ['albedo', 'normal', 'depth', 'mr'])}]
os.makedirs(outdir, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
mn = Vector((1e9,) * 3); mx = Vector((-1e9,) * 3)
for o in objs:
    for c in o.bound_box:
        w = o.matrix_world @ Vector(c)
        mn = Vector(map(min, mn, w)); mx = Vector(map(max, mx, w))
scale = HEIGHT / mx.z  # the originals have a ground pivot: scale about the origin, metric height from the top
for o in objs:
    o.scale = (o.scale[0] * scale, o.scale[1] * scale, o.scale[2] * scale)
bpy.context.view_layer.update()
radius = max(abs(mn.x), abs(mx.x), abs(mn.y), abs(mx.y)) * scale
e = math.radians(ELEV)
target = Vector((0, 0, HEIGHT * 0.5))
DIST = 30.0

def view_dir(i):
    az = 2 * math.pi * i / FRAMES
    # azimuth 0 = camera on the three.js +Z axis (blender -Y); frames advance clockwise seen from above
    return Vector((math.sin(az) * math.cos(e), -math.cos(az) * math.cos(e), math.sin(e)))

# fit the frame to the real projected vertices of every azimuth: no wasted margin, and the guard stays free of geometry
pts = []
for o in objs:
    n = len(o.data.vertices)
    co = np.empty(n * 3, dtype=np.float32); o.data.vertices.foreach_get('co', co)
    m = np.array(o.matrix_world, dtype=np.float64)
    co = co.reshape(n, 3).astype(np.float64)
    pts.append(co @ m[:3, :3].T + m[:3, 3])
pts = np.concatenate(pts) - np.array(target)
ext_uv = 0.0; ext_z = 0.0
for i in range(FRAMES):
    w = view_dir(i); w = np.array(w)
    right = np.cross(-w, [0, 0, 1]); right /= np.linalg.norm(right)
    up = np.cross(right, -w)
    ext_uv = max(ext_uv, float(np.abs(pts @ right).max()), float(np.abs(pts @ up).max()))
    ext_z = max(ext_z, float(np.abs(pts @ w).max()))
del pts
if ORTHO <= 0:
    ORTHO = math.ceil(2 * ext_uv / (1 - 2 * PAD_FRACTION) * 100) / 100
if DEPTH_RANGE <= 0:
    DEPTH_RANGE = math.ceil(ext_z * 1.02 * 20) / 20

def source_image(socket_name, via=('NORMAL_MAP', 'SEPARATE_COLOR', 'SEPARATE_RGB', 'MIX', 'MATH')):
    """follow a Principled input upstream to the image texture that feeds it (read only)"""
    for o in objs:
        for slot in o.material_slots:
            for n in slot.material.node_tree.nodes:
                if n.type != 'BSDF_PRINCIPLED':
                    continue
                stack = [l.from_node for l in n.inputs[socket_name].links]
                while stack:
                    node = stack.pop()
                    if node.type == 'TEX_IMAGE':
                        return node.image
                    if node.type in via:
                        for inp in node.inputs:
                            stack.extend(l.from_node for l in inp.links)
    return None

base_img = source_image('Base Color')
assert base_img is not None, 'no base colour texture found'
normal_img = source_image('Normal') if USE_NORMAL_MAP else None
mr_img = source_image('Roughness')
if normal_img is not None: normal_img.colorspace_settings.name = 'Non-Color'
if mr_img is not None: mr_img.colorspace_settings.name = 'Non-Color'

def emission_material(name, build):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); em = nt.nodes.new('ShaderNodeEmission')
    nt.links.new(em.outputs['Emission'], out.inputs['Surface'])
    build(nt, em)
    return m

def tex(nt, img):
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = img; t.interpolation = 'Linear'
    return t

def build_albedo(nt, em):
    t = tex(nt, base_img)
    if any(abs(f - 1.0) > 1e-6 for f in FACTOR[:3]):
        mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'
        mix.inputs['Factor'].default_value = 1.0; mix.inputs['B'].default_value = (FACTOR[0], FACTOR[1], FACTOR[2], 1.0)
        nt.links.new(t.outputs['Color'], mix.inputs['A']); nt.links.new(mix.outputs['Result'], em.inputs['Color'])
    else:
        nt.links.new(t.outputs['Color'], em.inputs['Color'])

# Camera-space normal and depth are taken as explicit dot products with the camera basis (updated per frame) rather than Blender's
# Vector Transform "camera" space, whose z axis came out mirrored in headless Eevee (nz < 0 for every visible surface).
BASIS = {}

def basis_nodes(nt, tag):
    BASIS[tag] = [nt.nodes.new('ShaderNodeVectorMath') for _ in range(3)]
    for n in BASIS[tag]: n.operation = 'DOT_PRODUCT'
    return BASIS[tag]

def build_normal(nt, em):
    g = nt.nodes.new('ShaderNodeNewGeometry')
    src_normal = g.outputs['Normal']
    if normal_img is not None:
        nm = nt.nodes.new('ShaderNodeNormalMap'); nm.space = 'TANGENT'; nm.inputs['Strength'].default_value = 1.0
        nt.links.new(tex(nt, normal_img).outputs['Color'], nm.inputs['Color'])
        src_normal = nm.outputs['Normal']
    ma = nt.nodes.new('ShaderNodeVectorMath'); ma.operation = 'MULTIPLY_ADD'
    ma.inputs[1].default_value = (0.5, 0.5, 0.5); ma.inputs[2].default_value = (0.5, 0.5, 0.5)
    if NORMAL_SPACE == 'WORLD':
        nt.links.new(src_normal, ma.inputs[0])
    else:
        cr = nt.nodes.new('ShaderNodeCombineXYZ')
        for k, n in zip('XYZ', basis_nodes(nt, 'normal')):
            nt.links.new(src_normal, n.inputs[0]); nt.links.new(n.outputs['Value'], cr.inputs[k])
        nt.links.new(cr.outputs['Vector'], ma.inputs[0])
    nt.links.new(ma.outputs['Vector'], em.inputs['Color'])

def build_depth(nt, em):
    # nearer to the camera -> larger value: 0.5 + (metres towards the camera from the target) / (2 * depthRange)
    g = nt.nodes.new('ShaderNodeNewGeometry')
    rel = nt.nodes.new('ShaderNodeVectorMath'); rel.operation = 'SUBTRACT'; rel.inputs[1].default_value = tuple(target)
    d = basis_nodes(nt, 'depth')[0]
    m2 = nt.nodes.new('ShaderNodeMath'); m2.operation = 'MULTIPLY_ADD'
    m2.inputs[1].default_value = 0.5 / DEPTH_RANGE; m2.inputs[2].default_value = 0.5
    cr = nt.nodes.new('ShaderNodeCombineXYZ')
    nt.links.new(g.outputs['Position'], rel.inputs[0]); nt.links.new(rel.outputs['Vector'], d.inputs[0])
    nt.links.new(d.outputs['Value'], m2.inputs[0])
    for k in ('X', 'Y', 'Z'): nt.links.new(m2.outputs['Value'], cr.inputs[k])
    nt.links.new(cr.outputs['Vector'], em.inputs['Color'])

def build_mr(nt, em):
    nt.links.new(tex(nt, mr_img).outputs['Color'], em.inputs['Color'])

BUILDERS = {'albedo': build_albedo, 'normal': build_normal, 'depth': build_depth, 'mr': build_mr}
mats = {k: emission_material(k, f) for k, f in BUILDERS.items() if k != 'mr' or mr_img is not None}

sc = bpy.context.scene
cam_data = bpy.data.cameras.new('cam'); cam_data.type = 'ORTHO'; cam_data.ortho_scale = ORTHO
cam = bpy.data.objects.new('cam', cam_data); sc.collection.objects.link(cam); sc.camera = cam
cam_data.clip_start = 0.1; cam_data.clip_end = 100

sc.render.engine = 'BLENDER_EEVEE'
for name in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT'):
    try:
        sc.render.engine = name; break
    except TypeError:
        pass
sc.render.film_transparent = True
sc.render.resolution_percentage = 100
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
sc.world = bpy.data.worlds.new('w'); sc.world.color = (0, 0, 0)

def render_pass(cfg, pname, sub):
    R = int(cfg['frameSize']) * int(cfg.get('supersample', 1))
    sc.render.resolution_x = sc.render.resolution_y = R
    aa = pname == 'albedo'
    sc.render.image_settings.color_depth = '8' if aa else '16'
    # nothing but the baked data may change a value: no dither noise, no display transform
    sc.render.dither_intensity = float(cfg.get('dither', 0.0))
    for o in objs:
        o.data.materials.clear(); o.data.materials.append(mats[pname])
    sc.view_settings.view_transform = 'Standard' if aa else 'Raw'
    sc.view_settings.look = 'None'; sc.view_settings.exposure = 0; sc.view_settings.gamma = 1
    sc.render.filter_size = float(cfg.get('filter', 1.0)) if aa else 0.0
    try: sc.eevee.taa_render_samples = int(cfg.get('samples', 8)) if aa else 1
    except Exception: pass
    for i in VIEWS:
        v = view_dir(i)
        cam.location = target + v * DIST
        cam.rotation_euler = (target - cam.location).to_track_quat('-Z', 'Y').to_euler()
        right = (-v).cross(Vector((0, 0, 1))).normalized(); up = right.cross(-v).normalized()
        for tag, vec in (('normal', (right, up, v)), ('depth', (v,))):
            for n, b in zip(BASIS.get(tag, []), vec):
                n.inputs[1].default_value = tuple(b)
        sc.render.filepath = os.path.join(outdir, cfg['name'], f'{pname}_{i:02d}.png')
        bpy.ops.render.render(write_still=True)

timings = {}
for cfg in SETS:
    os.makedirs(os.path.join(outdir, cfg['name']), exist_ok=True)
    for pname in cfg.get('passes', ['albedo', 'normal', 'depth', 'mr']):
        if pname not in mats:
            continue
        t0 = time.time(); render_pass(cfg, pname, cfg['name']); timings[f"{cfg['name']}/{pname}"] = round(time.time() - t0, 2)

pivot_v = 0.5 - (HEIGHT * 0.5 * math.cos(e)) / ORTHO  # ground point of the pivot, 0 = bottom of the frame, 1 = top
json.dump({
    'source': os.path.basename(src), 'blender': bpy.app.version_string, 'engine': sc.render.engine,
    'frames': FRAMES, 'elevationDeg': ELEV, 'height': HEIGHT, 'orthoMeters': ORTHO, 'depthRange': DEPTH_RANGE,
    'paddingFraction': PAD_FRACTION, 'metersPerSourceUnit': scale, 'sourceBounds': [list(mn), list(mx)], 'pivotV': pivot_v,
    'fit': {'projectedExtentM': ext_uv, 'depthExtentM': ext_z},
    'normalMapBaked': normal_img is not None, 'hasMetallicRoughness': mr_img is not None,
    'azimuthConvention': 'azimuth 0 = camera on +Z (three.js), frame i = i/frames turns about +Y',
    'renderSeconds': timings,
}, open(os.path.join(outdir, 'bake.json'), 'w'), indent=1)
print('BAKE_OK', FRAMES, [c['frameSize'] for c in SETS])
