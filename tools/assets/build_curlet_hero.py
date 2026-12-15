"""Curlet hero meshes (Pocket Biomes original IP): Blender-authored body/foot/tail, exported to GLB.

Run headless (blender-core skill): from Dioramates/
  python .claude/skills/blender-core/scripts/run_in_blender.py tools/assets/build_curlet_hero.py

The rig in src/render/creature.ts places every part itself; this file only authors the three static
meshes at their rig-space origin contract:
  body — rig space, Y up, front +Z (Blender here is Z up, so front is -Y), bottom flat on y=0,
         the same analytic pear-dumpling profile as creature.ts `sphereGeo` + curlet.json `body`,
         plus a hand-tuned sculpt pass (soft vinyl lumps, fern-sprout collar, brow shelf, rump dimple).
  foot — centred on its own origin (the rig positions it per frame).
  tail — centred, a directional cotton puff.
The analytic profile is recorded in the GLB (top-level `extras`) and the rig falls back to the
procedural body whenever it no longer matches content/creatures/curlet.json.

Deterministic: every number comes from this file; nothing depends on Blender state.
"""
import json
import math
import os
import struct
import sys

import bpy
import bmesh
from mathutils import Vector

MARK = "@@JSON@@"

# ── the rig contract (must equal content/creatures/curlet.json `body` + creature.ts sphereGeo) ──
BODY = {"width": 0.84, "height": 0.72, "depth": 0.78, "pear": 0.24, "flatBottom": 0.28}
FLAT = BODY["flatBottom"]
RX, RZ = BODY["width"] / 2, BODY["depth"] / 2
RY = BODY["height"] / (2 - 0.82 * FLAT)
Y_OFF = (1 - 0.82 * FLAT) * RY
CURL_BASE = Vector((0.0, 0.70, 0.05))  # where the fiddlehead sprouts (creature.ts curlBase)
SEG_BODY = (48, 32)

SCRIPT = next((a for a in sys.argv if a.endswith("build_curlet_hero.py")), os.path.join(os.getcwd(), "tools", "assets", "build_curlet_hero.py"))
ROOT = os.path.abspath(os.path.join(os.path.dirname(SCRIPT), "..", ".."))
OUT_DIR = os.path.join(ROOT, "assets", "creature")
SHOTS = os.path.join(ROOT, "reports", "screenshots")


# ── deterministic noise (no Blender state, no random) ─────────────────────────────────────────
def _h(i, j, k, seed):
    n = (i * 374761393 + j * 668265263 + k * 1274126177 + seed * 1013904223) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFFFFFF) / 0xFFFFFFFF


def _vnoise(x, y, z, seed):
    i, j, k = math.floor(x), math.floor(y), math.floor(z)
    fx, fy, fz = x - i, y - j, z - k
    fx, fy, fz = (t * t * (3 - 2 * t) for t in (fx, fy, fz))
    c = lambda di, dj, dk: _h(i + di, j + dj, k + dk, seed)
    lerp = lambda a, b, t: a + (b - a) * t
    return lerp(
        lerp(lerp(c(0, 0, 0), c(1, 0, 0), fx), lerp(c(0, 1, 0), c(1, 1, 0), fx), fy),
        lerp(lerp(c(0, 0, 1), c(1, 0, 1), fx), lerp(c(0, 1, 1), c(1, 1, 1), fx), fy), fz)


def fbm(x, y, z, seed, octaves=3):
    a, f, s, norm = 0.0, 1.0, 0.5, 0.0
    for o in range(octaves):
        a += s * (_vnoise(x * f + o * 17.17, y * f + o * 9.31, z * f + o * 5.77, seed + o * 131) * 2 - 1)
        norm += s
        f, s = f * 2.03, s * 0.5
    return a / norm


def sstep(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


def gauss(d, w):
    return math.exp(-(d / w) ** 2)


# ── the analytic body surface (mirrors creature.ts: pear, flat bottom, radii, yOffset) ────────
def analytic(unit):
    """Unit-sphere point -> rig-space position (Y up, front +Z)."""
    x, y, z = unit
    s = 1 + BODY["pear"] * (-y) * 0.5
    x, z = x * s, z * s
    cut = -1 + FLAT
    if y < cut:
        y = cut + (y - cut) * 0.18
    return Vector((x * RX, y * RY + Y_OFF, z * RZ))


def to_blender(p):
    """Rig space (Y up, front +Z) -> Blender space (Z up, front -Y)."""
    return Vector((p.x, -p.z, p.y))


def radial_of_u(u):
    return math.sqrt(max(0.0, 1 - u * u)) * (1 + BODY["pear"] * -u * 0.5)


def y_of_u(u):
    cut = -1 + FLAT
    yu = cut + (u - cut) * 0.18 if (FLAT > 0 and u < cut) else u
    return yu * RY + Y_OFF



# ── sculpt fields (rig space; amplitudes in metres of design size) ────────────────────────────
def body_disp(p):
    yaw = abs(math.degrees(math.atan2(p.x, p.z)))
    frac = p.y / BODY["height"]
    face = sstep(80, 55, yaw) * sstep(0.06, 0.16, frac) * sstep(0.92, 0.76, frac)
    n = fbm(p.x * 3.6, p.y * 3.6, p.z * 3.6, 11) * 0.0065
    n += fbm(p.x * 13.0, p.y * 13.0, p.z * 13.0, 29, 2) * 0.0022
    collar = gauss((p - CURL_BASE).length, 0.11) * 0.008         # raised collar where the fern sprouts
    brow = gauss(frac - 0.62, 0.05) * sstep(55, 30, yaw) * 0.0028  # soft shelf above the eyes
    dimple = gauss(frac - 0.30, 0.09) * sstep(150, 180, yaw) * -0.004  # the tail nestles here
    ground = sstep(0.02, 0.10, frac)  # the flat bottom keeps its exact ground contact
    return (n * (1 - face * 0.92) + collar * (1 - face * 0.5)) * ground + brow + dimple


def foot_disp(p):
    band = gauss(p.z - 0.08, 0.05) * gauss(p.y + 0.015, 0.05) * sstep(-0.028, -0.008, p.y)
    grooves = gauss(p.x - 0.021, 0.013) + gauss(p.x + 0.021, 0.013)  # splits the band into three toes
    heel = gauss(p.z + 0.06, 0.05) * sstep(-0.035, -0.012, p.y) * 0.004
    if band > 0.0004:
        # the toe band pushes forward (+Z) so the tips read in silhouette from any side
        return (band * (1 - 0.75 * min(grooves, 1.2)) * 0.0115, Vector((p.x * 0.3, 0.05, 1.0)).normalized())
    return heel


def tail_disp(p):
    back = sstep(0.05, -0.05, p.z)  # the puff points away from the body (-Z of rig space)
    lobes = (gauss((p - Vector((0.05, 0.04, -0.09))).length, 0.07)
           + gauss((p - Vector((-0.05, 0.03, -0.095))).length, 0.07)
           + gauss((p - Vector((0.0, -0.03, -0.1))).length, 0.07))
    fan = gauss(p.z + 0.08, 0.09) * gauss(abs(p.x) - 0.06, 0.05) * 0.012  # widens the puff end
    n = fbm(p.x * 22, p.y * 22, p.z * 22, 17, 3)
    return lobes * 0.014 * (0.25 + 0.75 * back) + fan * back + n * (0.002 + 0.011 * back)


def sculpt(name, seg, flat, radii, disp):
    """Unit sphere -> analytic profile -> sculpt displacement. Returns the object."""
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg[0], ring_count=seg[1], radius=1, location=(0, 0, 0))
    ob = bpy.context.active_object
    ob.name = name
    me = ob.data
    me.name = name
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    cut = -1 + flat if flat else None
    max_face, max_all = 0.0, 0.0
    for v in bm.verts:
        u = v.co.copy()
        # analytic profile in rig space
        s = 1 + BODY["pear"] * (-u.y) * 0.5 if name == "body" else 1.0
        uy = u.y
        if cut is not None and uy < cut:
            uy = cut + (uy - cut) * 0.18
        rig = Vector((u.x * s * radii[0], uy * radii[1], u.z * s * radii[2]))
        if name == "body":
            rig.y += Y_OFF
        res = disp(rig)
        if isinstance(res, tuple):
            d, dir = res
        else:
            d = res
            dir = rig.normalized() if rig.length > 1e-6 else Vector((0, 0, 1))
        dev = abs(d)
        if name == "body":
            yaw = abs(math.degrees(math.atan2(rig.x, rig.z)))
            frac = rig.y / BODY["height"]
            in_face = yaw < 80 and 0.06 < frac < 0.92
            max_face = max(max_face, dev) if in_face else max_face
        max_all = max(max_all, dev)
        v.co = to_blender(rig + dir * d)
    bm.normal_update()
    for f in bm.faces:
        f.smooth = True
    bm.to_mesh(me)
    bm.free()
    me.update()
    bpy.ops.object.shade_smooth()
    return ob, {"maxFaceDev": round(max_face, 5), "maxDev": round(max_all, 5)}


def make_material(name, hexcolor):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (*[int(hexcolor[i:i + 2], 16) / 255 for i in (1, 3, 5)], 1.0)
    bsdf.inputs["Roughness"].default_value = 0.62
    return mat


def clean_scene():
    for me in list(bpy.data.meshes):
        bpy.data.meshes.remove(me, do_unlink=True)
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    for m in list(bpy.data.materials):
        bpy.data.materials.remove(m, do_unlink=True)


def inject_extras(path, extras):
    """Write top-level `extras` into the GLB JSON chunk (three puts it on gltf.userData)."""
    data = open(path, "rb").read()
    magic, ver, _ = struct.unpack("<III", data[:12])
    jlen, jtype = struct.unpack("<II", data[12:20])
    js = json.loads(data[20:20 + jlen].rstrip(b"\x00 "))
    js["extras"] = extras
    jnew = json.dumps(js, separators=(",", ":")).encode()
    jnew += b" " * ((4 - len(jnew) % 4) % 4)  # glTF spec: JSON chunk pads with spaces, BIN with NULs
    rest = data[20 + jlen:]
    out = struct.pack("<III", magic, ver, 12 + 8 + len(jnew) + len(rest)) + struct.pack("<II", len(jnew), jtype) + jnew + rest
    open(path, "wb").write(out)


def verify(path):
    """Import the actual export into a clean scene and measure it against the analytic contract."""
    clean_scene()
    bpy.ops.import_scene.gltf(filepath=path)
    out = {}
    worst_face, worst_all = 0.0, 0.0
    for name in ("body", "foot", "tail"):
        ob = next((o for o in bpy.data.objects if o.name.split(".")[0] == name), None)
        if ob is None:
            raise RuntimeError(f"export is missing mesh {name!r}")
        me = ob.data
        pts = [Vector((v.co.x, v.co.z, -v.co.y)) for v in me.vertices]  # blender -> rig space
        out[name] = {"verts": len(pts), "tris": len(me.polygons)}
        if name == "body":
            overshoot = 0.0
            for p in pts:
                if p.y > 0.955 * BODY["height"]:
                    # apex cap: height matching goes ill-conditioned there; judge it as crown overshoot
                    overshoot = max(overshoot, p.y - BODY["height"])
                    continue
                # parameter yaw: undo the RX/RZ ellipse distortion the construction applies
                yaw = math.atan2(p.x / RX, p.z / RZ)
                # bisection on u: the analytic point with this yaw sits at the vertex's height
                lo_u, hi_u = -1.0, 1.0
                for _ in range(40):
                    mid = (lo_u + hi_u) / 2
                    if y_of_u(mid) < p.y:
                        lo_u = mid
                    else:
                        hi_u = mid
                r = radial_of_u((lo_u + hi_u) / 2)
                a = Vector((math.sin(yaw) * r * RX, p.y, math.cos(yaw) * r * RZ))
                dev = (p - a).length
                if abs(math.degrees(yaw)) < 80 and 0.06 < p.y / BODY["height"] < 0.92:
                    worst_face = max(worst_face, dev)
                worst_all = max(worst_all, dev)
            out["body"].update(
                bbox=[round(x, 4) for x in (
                    min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts),
                    max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts))],
                crownOvershoot=round(overshoot, 5),
                minY=round(min(p.y for p in pts), 5))
            out["crownOvershoot"] = round(overshoot, 5)
            if min(p.y for p in pts) < -0.002:
                raise RuntimeError(f"body dips below the ground plane by {-min(p.y for p in pts):.4f} m")
    out["deviation"] = {"faceZoneMax": round(worst_face, 5), "max": round(worst_all, 5)}
    if worst_face > 0.008 or worst_all > 0.02 or out.get("crownOvershoot", 0) > 0.012:
        raise RuntimeError(f"sculpt drifted from the analytic surface: face {worst_face:.4f} m, "
                           f"max {worst_all:.4f} m, crown +{out.get('crownOvershoot', 0):.4f} m")
    return out


def run(**_):
    import addon_utils  # headless factory state enables no user addons
    addon_utils.enable("io_scene_gltf2", default_set=False)
    os.makedirs(OUT_DIR, exist_ok=True)
    os.makedirs(SHOTS, exist_ok=True)
    clean_scene()
    stats = {}

    body, s1 = sculpt("body", SEG_BODY, FLAT, (RX, RY, RZ), body_disp)
    foot, s2 = sculpt("foot", (40, 20), 0.35, (0.085, 0.05, 0.11), foot_disp)
    tail, s3 = sculpt("tail", (48, 28), 0.0, (0.098, 0.09, 0.118), tail_disp)  # egg points away from the body
    body.data.materials.append(make_material("CurletBodyPeach", "#FFC6A2"))
    foot.data.materials.append(make_material("CurletFeetPeach", "#F5AA88"))
    tail.data.materials.append(make_material("CurletTailPeach", "#FFE6D2"))
    stats["sculpt"] = {"body": s1, "foot": s2, "tail": s3}

    blend = os.path.join(OUT_DIR, "curlet-hero.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend)

    glb = os.path.join(OUT_DIR, "curlet-hero.glb")
    bpy.ops.export_scene.gltf(filepath=glb, export_format="GLB", export_apply=True, export_yup=True)
    inject_extras(glb, {
        "pocketbiomes": {
            "kind": "creature-hero", "species": "curlet", "version": 1,
            "body": {"width": BODY["width"], "height": BODY["height"], "depth": BODY["depth"],
                     "pear": BODY["pear"], "flatBottom": BODY["flatBottom"]},
            "meshes": ["body", "foot", "tail"],
        }
    })
    stats["export"] = {"glb": glb, "bytes": os.path.getsize(glb), "blend": blend}

    # QA + review on the re-imported export (proves the shipped file, not the session state)
    stats["verify"] = verify(glb)
    qa_path = os.path.join(ROOT, ".claude", "skills", "blender-asset-qa", "scripts")
    sys.path.insert(0, qa_path)
    import qa_check  # noqa: E402  (read in full before use)
    stats["qa"] = {n: qa_check.run(objects=[n], profile="game", uv=False)
                   for n in ("body", "foot", "tail")}

    import review_shots  # noqa: E402  (read in full before use)
    views = ["front", "three_quarter", "right", "back", "top"]
    sheet = review_shots.run(objects=["body", "foot", "tail"],
                             out=os.path.join(SHOTS, "m03-hero-creature-review.png"),
                             views=views, mode="solid", res=512)
    foot_shots = review_shots.run(objects=["foot"],
                                  out=os.path.join(SHOTS, "m03-hero-creature-detail.png"),
                                  views=["front", "three_quarter", "back", "top"], mode="solid", res=512)
    tail_shots = review_shots.run(objects=["tail"],
                                  out=os.path.join(SHOTS, "m03-hero-creature-tail.png"),
                                  views=["front", "three_quarter", "back", "top"], mode="solid", res=512)
    stats["shots"] = {"sheet": sheet["sheet"], "views": sheet["views"],
                      "foot": foot_shots["sheet"], "tail": tail_shots["sheet"]}

    print(MARK + json.dumps({"ok": True, **stats}))
    return {"ok": True, **stats}


run()
