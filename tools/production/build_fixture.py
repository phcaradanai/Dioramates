"""Bramblet: Pocket Biomes toolchain fixture asset, authored headless in Blender 5.3.

Exercises the full native path: bmesh sculpt-style deformation, bevel, Geometry
Nodes scatter, Principled materials driven by vertex colors, a 3-bone armature
with normalized weights, shape keys, and an authored looping idle action.
Saves the source .blend, exports the original GLB, then proves the shipped file
by re-importing it and running the pinned QA scripts (qa_check / review_shots /
loop_check, read in full before use).

Usage (raw form, Blender ignores args after '--'):
  blender -b --factory-startup --python-exit-code 1 -P build_fixture.py -- \
      --root C:/repo --out reports/tmp/toolchain

Prints one @@JSON@@ line with the full measured result.
"""
import json
import math
import os
import struct
import sys

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

MARK = "@@JSON@@"

# ── the fixture contract (all metres, Blender space: Z up, front -Y) ───────────────────────
BODY = {"rx": 0.16, "ry": 0.14, "rz": 0.13, "flat": 0.34}   # squat pear critter
CAP = [  # lathe profile (radius, z): acorn-style cap, closed at both poles
    (0.000, 0.086), (0.108, 0.086), (0.113, 0.093),
    (0.105, 0.117), (0.082, 0.138), (0.045, 0.151), (0.000, 0.155),
]
SEG_BODY = (40, 26)
CAP_STEPS = 28
STUDS = {"density_max": 420.0, "distance_min": 0.022, "seed": 7, "radius": 0.013,
         "embed": 0.006, "z_min": 0.070, "nz_min": 0.25}
FRAMES = {"start": 1, "end": 48, "fps": 30}
HOP = 0.014      # body-bone vertical bob (m)
SWAY = math.radians(14.0)  # head-bone yaw amplitude
CREAM, MOSS = (0.95, 0.89, 0.78, 1.0), (0.42, 0.62, 0.31, 1.0)
RUST_LO, RUST_HI = (0.54, 0.35, 0.20, 1.0), (0.72, 0.49, 0.30, 1.0)
ASSET, ACTION = "bramblet", "bramblet_idle"

# ── deterministic noise (repo pattern from tools/assets/build_curlet_hero.py) ─────────────
def _h(i, j, k, seed):
    n = (i * 374761393 + j * 668265263 + k * 1274126177 + seed * 1013904223) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFFFFFF) / 0xFFFFFFFF


def _vnoise(x, y, z, seed):
    i, j, k = math.floor(x), math.floor(y), math.floor(z)
    fx, fy, fz = x - i, y - j, z - k
    fx, fy, fz = (t * t * (3 - 2 * t) for t in (fx, fy, fz))
    lerp = lambda a, b, t: a + (b - a) * t
    c = lambda a, b, cc: _h(i + a, j + b, k + cc, seed)
    return lerp(
        lerp(lerp(c(0, 0, 0), c(1, 0, 0), fx), lerp(c(0, 1, 0), c(1, 1, 0), fx), fy),
        lerp(lerp(c(0, 0, 1), c(1, 0, 1), fx), lerp(c(0, 1, 1), c(1, 1, 1), fx), fy), fz)


def fbm(x, y, z, seed, octaves=3):
    a, f, s, norm = 0.0, 1.0, 0.5, 0.0
    for o in range(octaves):
        a += s * _vnoise(x * f, y * f, z * f, seed + o * 17)
        norm += s
        s, f = s * 0.5, f * 2.0
    return a / norm


def sstep(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


def gauss(d, w):
    return math.exp(-(d / w) ** 2)


# ── analytic body surface (curlet formulas, own proportions) ──────────────────────────────
RX, RYD, RZ = BODY["rx"], BODY["ry"], BODY["rz"]
FLAT = BODY["flat"]
RY = RZ / (2 - 0.82 * FLAT)
Z_OFF = (1 - 0.82 * FLAT) * RY


def z_of_u(u):
    cut = -1 + FLAT
    yu = cut + (u - cut) * 0.18 if (FLAT > 0 and u < cut) else u
    return yu * RY + Z_OFF


def analytic(unit):
    """Unit-sphere point -> Blender-space position."""
    return Vector((unit.x * RX, unit.y * RYD, z_of_u(unit.z)))


# ── sculpt fields (metres of design size) ────────────────────────────────────────────────
def body_disp(q):
    """Controlled sculpt displacement along the approximate outward normal."""
    skin = (fbm(q.x * 60, q.y * 60, q.z * 60, seed=11) - 0.5) * 0.009
    face = gauss(q.y + 0.115, 0.05) * gauss(q.z - 0.055, 0.06)          # front (-Y)
    snout = 0.008 * gauss(math.hypot(q.x, (q.y + 0.125) * 1.4), 0.035) \
        * gauss(q.z - 0.055, 0.05)
    cheek = -0.004 * gauss(math.hypot((abs(q.x) - 0.085) * 1.2, q.y + 0.10), 0.03) \
        * gauss(q.z - 0.045, 0.04)
    return skin * (1 - 0.85 * face) + snout * face + cheek


def body_normal(q):
    n = Vector((q.x / RX, q.y / RYD, (q.z - Z_OFF) / RY))
    if n.length < 1e-9:
        return Vector((0, 0, 1))
    return n.normalized()


# ── mesh helpers ─────────────────────────────────────────────────────────────────────────
def clean_scene():
    for me in list(bpy.data.meshes):
        bpy.data.meshes.remove(me, do_unlink=True)
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    for m in list(bpy.data.materials):
        bpy.data.materials.remove(m, do_unlink=True)
    for a in list(bpy.data.armatures):
        bpy.data.armatures.remove(a, do_unlink=True)
    for a in list(bpy.data.actions):
        bpy.data.actions.remove(a, do_unlink=True)
    for g in list(bpy.data.node_groups):
        if g.type == "GEOMETRY":
            bpy.data.node_groups.remove(g, do_unlink=True)


def make_material(name, roughness, use_vertex_color=True):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Specular IOR Level"].default_value = 0.2
    if use_vertex_color:
        vc = mat.node_tree.nodes.new("ShaderNodeVertexColor")
        vc.layer_name = "Col"
        mat.node_tree.links.new(vc.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


def paint_vertex_colors(me, fn):
    """Per-vertex colors -> CORNER-domain byte attribute 'Col' (fn(v_index, co) -> rgba)."""
    vcols = [fn(i, v.co) for i, v in enumerate(me.vertices)]
    attr = me.attributes.new("Col", "BYTE_COLOR", "CORNER")
    flat = []
    for l in me.loops:
        flat.extend(vcols[l.vertex_index])
    attr.data.foreach_set("color", flat)
    return len(vcols)


def lathe(profile, steps):
    """Closed surface of revolution: quads + single-vert poles, outward normals."""
    bm = bmesh.new()
    rings = []
    for r, z in profile:
        if r <= 1e-9:
            rings.append([bm.verts.new((0.0, 0.0, z))])
        else:
            rings.append([bm.verts.new((r * math.cos(2 * math.pi * s / steps),
                                        r * math.sin(2 * math.pi * s / steps), z))
                          for s in range(steps)])
    for i in range(len(profile) - 1):
        a, b = rings[i], rings[i + 1]
        for s in range(steps):
            s1 = (s + 1) % steps
            if len(a) == 1:
                bm.faces.new((a[0], b[s], b[s1]))
            elif len(b) == 1:
                bm.faces.new((a[s1], a[s], b[0]))
            else:
                bm.faces.new((a[s], b[s], b[s1], a[s1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new("cap")
    bm.to_mesh(me)
    bm.free()
    return me
def sock(node, names, output=False):
    pool = node.outputs if output else node.inputs
    for n in names:
        if n in pool:
            return pool[n]
    raise KeyError(f"{node.bl_idname} has no {'output' if output else 'input'} {names}")


def make_studs_group():
    tree = bpy.data.node_groups.new("BrambletStuds", "GeometryNodeTree")
    tree.interface.new_socket("Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    tree.interface.new_socket("Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")
    n = tree.nodes.new

    gin, gout = n("NodeGroupInput"), n("NodeGroupOutput")
    pos, nrm = n("GeometryNodeInputPosition"), n("GeometryNodeInputNormal")
    sx_pos, sx_nrm = n("ShaderNodeSeparateXYZ"), n("ShaderNodeSeparateXYZ")
    cmp_z = n("FunctionNodeCompare")
    cmp_z.operation = "GREATER_THAN"
    cmp_z.inputs["B"].default_value = STUDS["z_min"]
    cmp_n = n("FunctionNodeCompare")
    cmp_n.operation = "GREATER_THAN"
    cmp_n.inputs["B"].default_value = STUDS["nz_min"]
    both = n("FunctionNodeBooleanMath")
    both.operation = "AND"
    dist = n("GeometryNodeDistributePointsOnFaces")
    dist.distribute_method = "POISSON"
    ico = n("GeometryNodeMeshIcoSphere")
    ico.inputs["Subdivisions"].default_value = 0
    ico.inputs["Radius"].default_value = STUDS["radius"]
    inst = n("GeometryNodeInstanceOnPoints")
    vmath = n("ShaderNodeVectorMath")
    vmath.operation = "SCALE"
    vmath.inputs["Scale"].default_value = -STUDS["embed"]
    tr = n("GeometryNodeTranslateInstances")
    real = n("GeometryNodeRealizeInstances")
    join = n("GeometryNodeJoinGeometry")

    lk = tree.links.new
    lk(sock(pos, ["Position"], output=True), sock(sx_pos, ["Vector"]))
    lk(sock(nrm, ["Normal"], output=True), sock(sx_nrm, ["Vector"]))
    lk(sock(sx_pos, ["Z"], output=True), sock(cmp_z, ["A"]))
    lk(sock(sx_nrm, ["Z"], output=True), sock(cmp_n, ["A"]))
    lk(sock(cmp_z, ["Result"], output=True), sock(both, ["Boolean"]))
    b_in = next(s for s in both.inputs if not s.is_linked and s.type == "BOOLEAN")
    lk(sock(cmp_n, ["Result"], output=True), b_in)
    lk(sock(gin, ["Geometry"], output=True), sock(dist, ["Mesh", "Geometry"]))
    lk(sock(both, ["Boolean"], output=True), sock(dist, ["Selection"]))
    dist_in = {"Distance Min": STUDS["distance_min"], "Density Max": STUDS["density_max"],
               "Seed": STUDS["seed"], "Density Factor": 1.0}
    for k, v in dist_in.items():
        if k in dist.inputs and not dist.inputs[k].is_linked:
            dist.inputs[k].default_value = v
    lk(sock(ico, ["Mesh"], output=True), sock(inst, ["Instance", "Instance Geometry"]))
    lk(sock(dist, ["Points"], output=True), sock(inst, ["Points"]))
    lk(sock(dist, ["Rotation"], output=True), sock(inst, ["Rotation"]))
    lk(sock(dist, ["Normal"], output=True), sock(vmath, ["Vector"]))
    lk(sock(vmath, ["Vector"], output=True), sock(tr, ["Translation"]))
    lk(sock(inst, ["Instances"], output=True), sock(tr, ["Instances", "Geometry"]))
    lk(sock(tr, ["Instances"], output=True), sock(real, ["Geometry", "Instances"]))
    lk(sock(real, ["Geometry"], output=True), join.inputs[0])
    lk(sock(gin, ["Geometry"], output=True), join.inputs[0])
    lk(sock(join, ["Geometry"], output=True), gout.inputs["Geometry"])
    assert len(tree.links) == 18, f"studs group wiring incomplete: {len(tree.links)} links"
    return tree


# ── build ────────────────────────────────────────────────────────────────────────────────
def run(root="", out="", skip_review=False, **_):
    import addon_utils
    addon_utils.enable("io_scene_gltf2", default_set=False)
    skip_review = str(skip_review).lower() in ("1", "true", "yes")
    root = os.path.abspath(root or os.getcwd())
    out_dir = os.path.abspath(os.path.join(root, out or os.path.join("reports", "tmp", "toolchain")))
    os.makedirs(out_dir, exist_ok=True)
    sc = bpy.context.scene
    stats = {"asset": ASSET, "outDir": out_dir}

    clean_scene()
    sc.render.fps = FRAMES["fps"]
    sc.render.fps_base = 1.0
    sc.frame_start, sc.frame_end = FRAMES["start"], FRAMES["end"]

    # ---- body: analytic pear + sculpt displacement, smooth shaded ─────────────────────
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=SEG_BODY[0], v_segments=SEG_BODY[1], radius=1.0)
    for v in bm.verts:
        q = analytic(v.co)
        v.co = q + body_normal(q) * body_disp(q)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new("bramblet_body")
    bm.to_mesh(me)
    bm.free()
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    me.update()
    body = bpy.data.objects.new("bramblet_body", me)
    sc.collection.objects.link(body)

    def vcol_body(_i, co):
        t = max(0.0, min(1.0, (co.z - 0.015) / 0.10))
        m = fbm(co.x * 45, co.y * 45, co.z * 45, seed=23)
        c = [a + (b - a) * t for a, b in zip(CREAM, MOSS)]
        c[1] = max(0.0, c[1] + (m - 0.5) * 0.14)  # moss mottling
        warm = gauss(co.y + 0.115, 0.06) * gauss(co.z - 0.05, 0.06)   # warmer cheeks
        c[0] = min(1.0, c[0] + warm * 0.12)
        return (c[0], c[1], c[2], 1.0)

    stats["vertexColors"] = {}

    # ---- cap: lathed hard-surface shell, bevelled rim, flat shaded ────────────────────
    me_cap = lathe(CAP, CAP_STEPS)
    me_cap.polygons.foreach_set("use_smooth", [False] * len(me_cap.polygons))
    me_cap.update()
    cap = bpy.data.objects.new("bramblet_cap", me_cap)
    sc.collection.objects.link(cap)
    bev = cap.modifiers.new("Bevel", "BEVEL")
    bev.width = 0.0025
    bev.segments = 2
    bev.angle_limit = 0.5236  # 30 deg: only the hard rim corner rounds off
    bev.use_clamp_overlap = True

    def vcol_cap(_i, co):
        t = max(0.0, min(1.0, (co.z - 0.086) / 0.069))
        return (RUST_LO[0] + (RUST_HI[0] - RUST_LO[0]) * t,
                RUST_LO[1] + (RUST_HI[1] - RUST_LO[1]) * t,
                RUST_LO[2] + (RUST_HI[2] - RUST_LO[2]) * t, 1.0)

    stats["vertexColors"]["cap"] = paint_vertex_colors(me_cap, vcol_cap)

    # ---- materials ────────────────────────────────────────────────────────────────────
    moss = make_material("M_BrambletMoss", roughness=0.85)
    rust = make_material("M_BrambletCapRust", roughness=0.5)
    moss.diffuse_color = (0.42, 0.62, 0.31, 1.0)
    rust.diffuse_color = (0.62, 0.42, 0.25, 1.0)
    body.data.materials.append(moss)
    cap.data.materials.append(rust)

    # ---- Geometry Nodes studs: authored as a GN modifier, then baked into the basis ───
    # (shape keys block the glTF exporter from applying mesh modifiers, so the GN
    #  output must live in the basis before Puff/Squash are created)
    group = make_studs_group()
    studs = body.modifiers.new("Studs", "NODES")
    studs.node_group = group
    # Retain the pre-bake mesh and its live node graph in the editable file.
    stud_source = body.copy()
    stud_source.data = me.copy()
    stud_source.name = "source_stud_geometry"
    sc.collection.objects.link(stud_source)
    stud_source.hide_set(True)
    stud_source.hide_render = True
    me.update()
    bpy.context.view_layer.objects.active = body
    bpy.context.view_layer.update()
    bpy.ops.object.modifier_apply(modifier="Studs")
    me.update()
    me.polygons.foreach_set("material_index", [0] * len(me.polygons))
    while len(me.materials) > 1:
        me.materials.pop(index=len(me.materials) - 1)
    me.update()
    stats["vertexColors"]["body"] = paint_vertex_colors(me, vcol_body)

    # ---- rig: root > body > head, deform bones with smooth z-falloff weights ─────────
    arm = bpy.data.armatures.new("bramblet_rig")
    rig = bpy.data.objects.new("bramblet_rig", arm)
    sc.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    bones = {}
    for name, head, tail, deform in (("root", (0, 0, 0.0), (0, 0, 0.03), False),
                                     ("body", (0, 0, 0.015), (0, 0, 0.07), True),
                                     ("head", (0, 0, 0.07), (0, 0, 0.115), True)):
        eb = arm.edit_bones.new(name)
        eb.head, eb.tail, eb.use_deform = head, tail, deform
        bones[name] = eb
    arm.edit_bones["body"].parent = bones["root"]
    arm.edit_bones["head"].parent = bones["body"]
    bpy.ops.object.mode_set(mode="OBJECT")

    gb = body.vertex_groups.new(name="body")
    gh = body.vertex_groups.new(name="head")
    for v in me.vertices:
        w = sstep(0.030, 0.095, v.co.z)
        gh.add([v.index], w, "REPLACE")
        gb.add([v.index], 1.0 - w, "REPLACE")
    cap.vertex_groups.new(name="head").add(
        [v.index for v in me_cap.vertices], 1.0, "REPLACE")
    stats["rig"] = {"bones": [b.name for b in arm.bones],
                    "deform": [b.name for b in arm.bones if b.use_deform]}

    body.modifiers.new("Armature", "ARMATURE").object = rig
    cap.modifiers.new("Armature", "ARMATURE").object = rig
    body.parent = rig
    cap.parent = rig

    # ---- shape keys: Puff (inflate) and Squash (flatten), body only ───────────────────
    body.shape_key_add(name="Basis", from_mix=False)
    sk_puff = body.shape_key_add(name="Puff", from_mix=False)
    sk_squash = body.shape_key_add(name="Squash", from_mix=False)
    basis = [v.co.copy() for v in me.vertices]
    c = Vector((0.0, 0.0, 0.055))
    for i, p in enumerate(basis):
        sk_puff.data[i].co = Vector((p.x * 1.07, p.y * 1.07, c.z + (p.z - c.z) * 1.06))
        sk_squash.data[i].co = Vector((p.x * 1.10, p.y * 1.10, p.z * 0.86))
    stats["shapeKeys"] = [sk.name for sk in me.shape_keys.key_blocks[1:]]

    # ---- authored idle action: one slotted action drives rig + shape keys ────────────
    act = bpy.data.actions.new(ACTION)
    slot_rig = act.slots.new(id_type="OBJECT", name="bramblet_rig")
    rig.animation_data_create()
    rig.animation_data.action = act
    rig.animation_data.action_slot = slot_rig
    slot_keys = act.slots.new(id_type="KEY", name="bramblet_body")
    keys_id = me.shape_keys
    keys_id.animation_data_create()
    keys_id.animation_data.action = act
    keys_id.animation_data.action_slot = slot_keys
    act.use_fake_user = True

    pb_body, pb_head = rig.pose.bones["body"], rig.pose.bones["head"]
    hop = {1: 0.0, 12: HOP, 24: 0.0, 36: HOP, 48: 0.0}
    sway = {1: 0.0, 12: SWAY, 24: 0.0, 36: -SWAY, 48: 0.0}
    puff = {1: 0.0, 12: 1.0, 24: 0.0, 36: 1.0, 48: 0.0}
    squash = {1: 0.0, 8: 0.35, 14: 0.0, 48: 0.0}
    # rest-absolute channels: every key is frame-independent (loop-safe); the
    # bones' local +Y axes point along world +Z, so location.y hops in world Z
    # and rotation_euler.y yaws about the bone axis (world Z) from rest.
    pb_head.rotation_mode = "XYZ"
    for f, lift in hop.items():
        pb_body.location = (0.0, lift, 0.0)
        pb_body.keyframe_insert("location", frame=f)
        pb_head.rotation_euler = (0.0, sway[f], 0.0)
        pb_head.keyframe_insert("rotation_euler", frame=f)
    for key, samples in ((sk_puff, puff), (sk_squash, squash)):
        for f, value in samples.items():
            key.value = value
            key.keyframe_insert("value", frame=f)
    # the hop must actually lift the head bone in world space
    sc.frame_set(12)
    lift = rig.pose.bones["head"].head.z - 0.07
    if not (0.5 * HOP < lift < 1.5 * HOP):
        raise RuntimeError(f"hop keyframes lift only {lift:.4f} m (want ~{HOP})")
    sc.frame_set(1)
    stats["animation"] = {"action": ACTION, "frames": [FRAMES["start"], FRAMES["end"]],
                          "fps": FRAMES["fps"], "hopM": round(lift, 4),
                          "swayDeg": round(math.degrees(SWAY), 1)}

    # ---- QA on the authored scene, before export ────────────────────────────────────
    skills = os.path.join(root, ".claude", "skills")
    sys.dont_write_bytecode = True  # vendored skill trees must stay byte-identical
    sys.path.insert(0, os.path.join(skills, "blender-asset-qa", "scripts"))
    sys.path.insert(0, os.path.join(skills, "blender-animation", "scripts"))
    import qa_check      # noqa: E402  (read in full before use)
    import review_shots  # noqa: E402  (read in full before use)
    import loop_check    # noqa: E402  (read in full before use)

    # uv=False: vertex-color shaded fixture, no textures (accepted deviation, curlet precedent)
    stats["qaSource"] = qa_check.run(objects=["bramblet_body", "bramblet_cap"],
                                     profile="game", uv=False)
    stats["loopSource"] = loop_check.run(object="bramblet_rig", action=ACTION)

    # ---- save + export ───────────────────────────────────────────────────────────────
    blend = os.path.join(out_dir, "source.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend)
    # Bake the bevel on the export mesh only; the saved source keeps the modifier.
    bpy.context.view_layer.objects.active = cap
    if bpy.ops.object.modifier_apply(modifier=bev.name) != {"FINISHED"}:
        raise RuntimeError("could not apply the cap bevel for export")
    for ob in sc.objects:
        ob.select_set(ob in (body, cap, rig))
    glb = os.path.join(out_dir, "original.glb")
    bpy.ops.export_scene.gltf(filepath=glb, export_format="GLB", export_yup=True,
                              use_selection=True, check_existing=False)
    inject_extras(glb, {"pocketbiomes": {"kind": "toolchain-fixture", "asset": ASSET,
                                          "version": 1,
                                          "shapeKeys": stats["shapeKeys"],
                                          "action": ACTION}})
    stats["files"] = {"sourceBlend": blend, "originalGlb": glb,
                      "originalGlbBytes": os.path.getsize(glb),
                      "sourceBlendBytes": os.path.getsize(blend)}

    # ---- prove the shipped file: clean scene, re-import, QA + review + loop check ────
    clean_scene()
    bpy.ops.import_scene.gltf(filepath=glb)
    meshes = {n: next((o for o in bpy.data.objects if o.type == "MESH"
                       and o.name.split(".")[0] == n), None) for n in ("bramblet_body", "bramblet_cap")}
    if any(o is None for o in meshes.values()):
        raise RuntimeError(f"re-import is missing meshes: {meshes}")
    rig_in = next((o for o in bpy.data.objects if o.type == "ARMATURE"), None)
    if rig_in is None:
        raise RuntimeError("re-import is missing the armature")

    verify = {}
    for n, ob in meshes.items():
        m = ob.data
        tris = sum(len(p.vertices) - 2 for p in m.polygons)
        verify[n] = {"verts": len(m.vertices), "tris": tris,
                     "shapeKeys": [k.name for k in (m.shape_keys.key_blocks if m.shape_keys else [])],
                     "vertexGroups": len(ob.vertex_groups),
                     "materials": [s.material.name for s in ob.material_slots if s.material]}
    if verify["bramblet_cap"]["tris"] != stats["qaSource"]["objects"]["bramblet_cap"]["tris"]:
        raise RuntimeError("the exported cap does not match the evaluated beveled source")
    keys = meshes["bramblet_body"].data.shape_keys.key_blocks
    # glTF re-import may rebase clip times to frame 1; check its sampled weights.
    peaks = {"Puff": 0.0, "Squash": 0.0}
    for frame in range(sc.frame_start, sc.frame_end + 1):
        sc.frame_set(frame)
        for name in peaks:
            peaks[name] = max(peaks[name], keys[name].value)
    if peaks["Puff"] < 0.9 or peaks["Squash"] < 0.3:
        raise RuntimeError(f"re-import lost an authored morph channel: {peaks}")
    verify["morphPeaks"] = peaks
    sc.frame_set(sc.frame_start)
    world = [o.matrix_world @ Vector(c) for o in meshes.values() for c in o.bound_box]
    verify["bounds"] = [round(x, 4) for x in (
        min(p.x for p in world), min(p.y for p in world), min(p.z for p in world),
        max(p.x for p in world), max(p.y for p in world), max(p.z for p in world))]
    verify["bounds"] = {"min": verify["bounds"][0:3], "max": verify["bounds"][3:6],
                        "dimensions": [round(hi - lo, 4) for lo, hi in
                                       zip(verify["bounds"][0:3], verify["bounds"][3:6])]}
    verify["actions"] = sorted(a.name for a in bpy.data.actions)
    stats["verify"] = verify
    in_names = [ob.name for ob in meshes.values()]
    stats["qaExport"] = qa_check.run(objects=in_names, profile="game", uv=False)
    if rig_in.name in bpy.data.objects:
        try:
            stats["loopExport"] = loop_check.run(object=rig_in.name, action=ACTION)
        except (ValueError, KeyError) as e:
            stats["loopExport"] = {"ok": False, "error": str(e)}

    if not skip_review:
        for mode in ("solid", "random", "wire"):
            sheet = review_shots.run(objects=in_names,
                                     out=os.path.join(out_dir, f"review-{mode}.png"),
                                     views=["front", "three_quarter", "right", "back", "left", "top"],
                                     mode=mode, res=512)
            stats.setdefault("review", {})[mode] = {"sheet": sheet["sheet"], "views": sheet["views"]}

    print(MARK + json.dumps({"ok": True, **stats}))
    return {"ok": True, **stats}


def inject_extras(path, extras):
    """Write top-level `extras` into the GLB JSON chunk (three puts it on gltf.userData)."""
    data = open(path, "rb").read()
    magic, ver, _ = struct.unpack("<III", data[:12])
    jlen, jtype = struct.unpack("<II", data[12:20])
    js = json.loads(data[20:20 + jlen].rstrip(b"\x00 "))
    if len(js["meshes"]) != 2:
        raise RuntimeError("only the two delivery meshes may enter the GLB")
    js["extras"] = extras
    jnew = json.dumps(js, separators=(",", ":")).encode()
    jnew += b" " * ((4 - len(jnew) % 4) % 4)  # JSON chunk pads with spaces
    rest = data[20 + jlen:]
    out = struct.pack("<III", magic, ver, 12 + 8 + len(jnew) + len(rest)) \
        + struct.pack("<II", len(jnew), jtype) + jnew + rest
    open(path, "wb").write(out)


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    kw = {}
    for i, a in enumerate(argv):
        if not a.startswith("--"):
            continue
        key = a.lstrip("-").replace("-", "_")
        nxt = argv[i + 1] if i + 1 < len(argv) else None
        kw[key] = "true" if (nxt is None or nxt.startswith("--")) else nxt
    try:
        run(**kw)
    except Exception as e:  # noqa: BLE001 - headless CLI: surface every failure
        import traceback
        traceback.print_exc()
        print(MARK + json.dumps({"ok": False, "error": f"{type(e).__name__}: {e}"}))
        sys.exit(1)
