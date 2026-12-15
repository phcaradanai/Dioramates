"""
Build reusable designer-toy small / medium autumn props for Habitat 03: Autumn Hollow
in Blender 5.3 headless mode.

Rules enforced (same standard as Sakura Retreat / Moonbell Springs):
- 1 Blender unit = 1 metre, ground contact at z = 0.000 m, facing -Y (glTF +Z).
- Origin at the visual footprint centre; soft rounded matte vinyl / clay designer-toy look.
- One material per mesh object; material names MUST be keys in content/materials.json.
- Local AUTUMN_MAT_HEX mirrors content/palette.json hexes for Workbench material review.
- Editable .blend sources -> assets/environment/autumn/<id>.blend
- Delivery .glb          -> public/assets/environment/autumn/<id>.glb
- QA: blender-asset-qa qa_check.py, profile='game', eps=0.001, tol=0.04 (same as H02).
- 6-view Workbench material sheets -> reports/autumn-hollow/blender-qa/<id>-angles.png

Reuses the proven H01/H02 helpers from tools/assets/build_moonbell_props.py via
tools/assets/build_sakura_retreat_props.py (imported, never modified).

Run:
  blender -b --factory-startup -P tools/assets/build_autumn_props.py -- \
      --root "C:\\Users\\phcar\\Dioramates-worktrees\\autumn-h03"
Optional: --only id1,id2   --skip-review
"""

import json
import math
import os
import sys
import time

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
import build_sakura_retreat_props as h02  # noqa: E402

base = h02.base  # build_moonbell_props (owns MAT_COLORS + get_material)

# Reused H01/H02 helpers (single implementation, never modified)
clear_scene = base.clear_scene
make_swept_tube = base.make_swept_tube
make_sculpted_leaf = base.make_sculpted_leaf
make_mushroom_cap = base.make_mushroom_cap
make_boulder = base.make_boulder
finalize_mesh = base.finalize_mesh
ground_objects = base.ground_objects
run_qa = h02.run_qa
make_blob = h02.make_blob
make_lathe = h02.make_lathe
make_ring_tube = h02.make_ring_tube
frame_from_normal = h02.frame_from_normal
make_flower = h02.make_flower

TAU = math.tau


# ───────────────────────────────────────────────────────────────────── MATERIALS

def _hex_rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))


# sRGB hex values copied 1:1 from content/palette.json (verified at run time).
AUTUMN_MAT_HEX = {
    # flora / wood (existing keys)
    "bark": "#AE8160",
    "bark_dark": "#8E664B",
    "wood_ring": "#E8CFA6",
    "bridge_wood": "#D3A679",
    "bridge_wood_dark": "#B5865B",
    "rope_tan": "#D9B98A",
    "moss": "#94C973",
    "leaf_autumn_a": "#F2A55E",
    "leaf_autumn_b": "#F6C468",
    "leaf_autumn_c": "#E57C5C",
    "leaf_a": "#7DC97C",          # material leaf_a -> palette leaf_green_a
    "leaf_b": "#9CD98B",          # material leaf_b -> palette leaf_green_b
    "mush_cap": "#F27D66",
    "mush_spot": "#FFF6EA",
    "mush_stem": "#F6E7D2",
    "reed": "#8DBE6B",
    "reed_head": "#B5805A",
    "petal_white": "#FFF8F1",     # material petal_white -> palette flower_white
    "petal_yellow": "#FFD96F",    # material petal_yellow -> palette flower_yellow
    "flower_center": "#FFC75A",
    "stem": "#82C270",            # material stem -> palette grass_shade
    # terrain / stone (existing keys)
    "stone": "#BDB7CE",
    "stone_light": "#D6D1E2",
    "stone_dark": "#9A94AE",
    # new autumn materials
    "pumpkin_orange": "#F39A4E",
    "pumpkin_orange_dark": "#DD7E3A",
    "pumpkin_stem": "#86A05B",
    "acorn_nut": "#D8A35D",
    "acorn_cap": "#8E5E42",
    "hollow_bark_shadow": "#5F4237",
}

# material key -> palette colour key when the names differ
MAT_TO_PALETTE = {
    "leaf_a": "leaf_green_a",
    "leaf_b": "leaf_green_b",
    "petal_white": "flower_white",
    "petal_yellow": "flower_yellow",
    "stem": "grass_shade",
}

AUTUMN_MAT_COLORS = {k: _hex_rgb(v) for k, v in AUTUMN_MAT_HEX.items()}
base.MAT_COLORS.update(AUTUMN_MAT_COLORS)


def verify_content_materials(root):
    """Fail loudly if a used material key is missing from content/materials.json or its palette hex drifted."""
    with open(os.path.join(root, "content", "materials.json"), encoding="utf-8") as f:
        mat_keys = set(json.load(f).get("materials", {}).keys())
    with open(os.path.join(root, "content", "palette.json"), encoding="utf-8") as f:
        palette = json.load(f).get("colors", {})
    missing = sorted(k for k in AUTUMN_MAT_HEX if k not in mat_keys)
    if missing:
        raise RuntimeError("Material key(s) missing from content/materials.json: " + ", ".join(missing))
    drifted = []
    for key, hexv in AUTUMN_MAT_HEX.items():
        pkey = MAT_TO_PALETTE.get(key, key)
        actual = (palette.get(pkey) or {}).get("hex", "").upper()
        if actual != hexv.upper():
            drifted.append(f"{key} != palette {pkey} ({hexv} vs {actual or 'missing'})")
    if drifted:
        raise RuntimeError("AUTUMN_MAT_HEX drifted from content/palette.json: " + "; ".join(drifted))


def tune_review_colors(objs):
    """Workbench shows mat.diffuse_color as scene-linear; feed it linear palette values so review sheets
    show true sRGB palette colours. Node trees (and exported GLB PBR factors) are untouched."""
    done = set()
    for ob in objs:
        for slot in ob.material_slots:
            mat = slot.material
            if mat is None or mat.name in done:
                continue
            rgb = base.MAT_COLORS.get(mat.name)
            if rgb is not None:
                mat.diffuse_color = (*(base.srgb_to_linear(c) for c in rgb[:3]), 1.0)
                done.add(mat.name)


# ─────────────────────────────────────────────────────────────── GENERIC HELPERS

def _append_tmp(dst, tmp, matrix=None, offset=None):
    """Transform tmp verts (optional 3x3 rotation matrix and/or translation) and merge into dst bmesh."""
    if matrix is not None or offset is not None:
        off = Vector(offset) if offset is not None else Vector((0.0, 0.0, 0.0))
        for v in tmp.verts:
            p = v.co.copy()
            if matrix is not None:
                p = matrix @ p
            v.co = p + off
    me = bpy.data.meshes.new("_tmp_append")
    tmp.to_mesh(me)
    tmp.free()
    dst.from_mesh(me)
    bpy.data.meshes.remove(me)


def make_oriented_ellipsoid(bm, center, axes, segs=16, rings=9, flat_bottom=0.0):
    """Closed ellipsoid with three explicit axis vectors (full control over orientation and squash)."""
    tmp = bmesh.new()
    bmesh.ops.create_uvsphere(tmp, u_segments=segs, v_segments=rings, radius=1.0)
    ax, ay, az = (Vector(a) for a in axes)
    c = Vector(center)
    for v in tmp.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        if flat_bottom > 0.0 and z < 0.0:
            z *= 1.0 - flat_bottom * 0.72
        v.co = c + ax * x + ay * y + az * z
    _append_tmp(bm, tmp)


def add_plump_leaf(bm, base_pos, yaw, length, width, thickness, pitch=0.30, roll=0.0,
                   base_frac=0.40, segs=16, rings=10, point=0.0, ground_clear=None):
    """Plump rounded designer-toy leaf growing from `base_pos` along yaw.
    yaw=0 grows toward +Y; direction = (-sin yaw, cos yaw). `pitch` lifts the tip; `roll` banks it.
    `base_frac` = fraction of the leaf extending behind the attachment point (tucked into a stem/base).
    `point` > 0 gives a soft-pointed blade with an upward cup instead of a plain oval ellipsoid.
    `ground_clear` (metres) lifts/lowers the whole leaf so its lowest point rests exactly at that z
    (used for leaves lying on the ground so they never dip below or hover above z=0)."""
    rot = Euler((pitch, roll, yaw), "XYZ").to_matrix()
    tmp = bmesh.new()
    if point <= 0.0:
        bmesh.ops.create_uvsphere(tmp, u_segments=segs, v_segments=rings, radius=1.0)
        center = rot @ Vector((0.0, (0.5 - base_frac) * length, 0.0))
        ax = rot @ Vector((width * 0.5, 0.0, 0.0))
        ay = rot @ Vector((0.0, length * 0.5, 0.0))
        az = rot @ Vector((0.0, 0.0, thickness * 0.5))
        for v in tmp.verts:
            x, y, z = v.co.x, v.co.y, v.co.z
            v.co = center + ax * x + ay * y + az * z
    else:
        steps = 10
        radial = 10
        rows = []
        for i in range(steps + 1):
            t = 0.06 + (i / steps) * 0.88
            y = (t - base_frac) * length
            env = math.sin(t * math.pi) ** (0.62 + point * 0.22)
            rx = max(0.004, width * 0.5 * env)
            rz = max(0.003, thickness * 0.5 * (0.50 + 0.50 * math.sin(t * math.pi)))
            cup = math.sin(t * math.pi) * length * 0.06
            ring = []
            for s in range(radial):
                th = (s / radial) * TAU
                ring.append(tmp.verts.new(Vector((math.cos(th) * rx, y, math.sin(th) * rz + cup))))
            rows.append(ring)
        a_v = tmp.verts.new(Vector((0.0, -base_frac * length - 0.004, 0.0)))
        b_v = tmp.verts.new(Vector((0.0, (1.0 - base_frac) * length + 0.004, 0.0)))
        for s in range(radial):
            sn = (s + 1) % radial
            tmp.faces.new((a_v, rows[0][sn], rows[0][s]))
        for i in range(len(rows) - 1):
            r0, r1 = rows[i], rows[i + 1]
            for s in range(radial):
                sn = (s + 1) % radial
                tmp.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
        for s in range(radial):
            sn = (s + 1) % radial
            tmp.faces.new((rows[-1][s], rows[-1][sn], b_v))
        bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
        for v in tmp.verts:
            v.co = rot @ v.co
    if ground_clear is not None:
        mz = min(v.co.z for v in tmp.verts)
        dz = ground_clear - mz
        for v in tmp.verts:
            v.co.z += dz
    _append_tmp(bm, tmp, offset=Vector(base_pos))


def make_lobed_leaf(bm, base_pos, length, width, thickness, yaw=0.0, pitch=0.30, bend=0.26,
                    fold=0.16, steps=20, lobes=3, depth=0.48, radial=10, tip_pow=0.55, phase=0.0):
    """Plump rounded oak/maple-like leaf blade with soft lobes and rounded sinuses (closed, watertight)."""
    tmp = bmesh.new()
    pts, radii = [], []
    for i in range(steps + 1):
        t = 0.05 + (i / steps) * 0.90
        y = t * length
        z = math.sin(t * math.pi) * length * bend * 0.35 - (t * t) * length * bend * 0.25
        env = math.sin(t * math.pi) ** tip_pow
        lobe = abs(math.sin(math.pi * lobes * t + phase)) ** 0.62
        w = (width * 0.5) * env * ((1.0 - depth) + depth * lobe)
        radii.append(max(thickness * 0.56, w))
        pts.append(Vector((0.0, y, z)))
    rings = []
    for i in range(steps + 1):
        t = 0.05 + (i / steps) * 0.90
        if i == 0:
            tan = (pts[1] - pts[0]).normalized()
        elif i == steps:
            tan = (pts[-1] - pts[-2]).normalized()
        else:
            tan = (pts[i + 1] - pts[i - 1]).normalized()
        right = Vector((1.0, 0.0, 0.0))
        up = right.cross(tan).normalized()
        rw = radii[i]
        rt = max(thickness * 0.34, thickness * 0.5 * (0.55 + 0.45 * math.sin(t * math.pi)))
        ring = []
        for s in range(radial):
            th = (s / radial) * TAU
            cx = math.cos(th) * rw
            cz = math.sin(th) * rt + abs(math.cos(th)) * rw * fold * 0.30
            ring.append(tmp.verts.new(pts[i] + right * cx + up * cz))
        rings.append(ring)
    cap_ext = max(thickness * 0.70, 0.012)
    start_v = tmp.verts.new(pts[0] - (pts[1] - pts[0]).normalized() * cap_ext)
    end_v = tmp.verts.new(pts[-1] + (pts[-1] - pts[-2]).normalized() * cap_ext)
    for s in range(radial):
        sn = (s + 1) % radial
        tmp.faces.new((start_v, rings[0][sn], rings[0][s]))
    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        for s in range(radial):
            sn = (s + 1) % radial
            tmp.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
    for s in range(radial):
        sn = (s + 1) % radial
        tmp.faces.new((rings[-1][s], rings[-1][sn], end_v))
    bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
    rot_m = Euler((pitch, 0.0, yaw), "XYZ").to_matrix()
    _append_tmp(bm, tmp, matrix=rot_m, offset=Vector(base_pos))


def sweep_frames(points):
    """Replicates make_swept_tube's parallel-transport frame so end caps / detail can be fitted exactly."""
    pts = [Vector(p) for p in points]
    n_pts = len(pts)
    tangents = []
    for i in range(n_pts):
        if i == 0:
            t = (pts[1] - pts[0]).normalized()
        elif i == n_pts - 1:
            t = (pts[-1] - pts[-2]).normalized()
        else:
            t = (pts[i + 1] - pts[i - 1]).normalized()
        if t.length < 1e-6:
            t = Vector((0.0, 0.0, 1.0))
        tangents.append(t)
    up = Vector((0.0, 0.0, 1.0)) if abs(tangents[0].z) < 0.9 else Vector((1.0, 0.0, 0.0))
    n0 = tangents[0].cross(up).normalized()
    b0 = tangents[0].cross(n0).normalized()
    normals = [n0]
    binormals = [b0]
    for i in range(1, n_pts):
        prev_t, cur_t = tangents[i - 1], tangents[i]
        axis = prev_t.cross(cur_t)
        if axis.length > 1e-6:
            ang = math.acos(max(-1.0, min(1.0, prev_t.dot(cur_t))))
            rot = Matrix.Rotation(ang, 3, axis.normalized())
            ni = (rot @ normals[-1]).normalized()
        else:
            ni = normals[-1].copy()
        ni = (ni - cur_t * ni.dot(cur_t)).normalized()
        bi = cur_t.cross(ni).normalized()
        normals.append(ni)
        binormals.append(bi)
    return pts, tangents, normals, binormals


def add_cut_lens(bm, end_point, out_dir, normal, binormal, r, sx=1.0, sy=1.0,
                 segs=16, rings=9, ratio=0.66, th=0.10):
    """Cream cut-end lens fitted on a swept-tube hemispherical end (proud oval disc, back buried)."""
    out = Vector(out_dir).normalized()
    n = Vector(normal).normalized()
    b = Vector(binormal).normalized()
    center = Vector(end_point) + out * (0.80 * r)
    axes = (n * (ratio * r * sx), b * (ratio * r * sy), out * (th * r))
    make_oriented_ellipsoid(bm, center, axes, segs=segs, rings=rings)


def add_cut_ring(bm, end_point, out_dir, normal, binormal, r, sx=1.0, sy=1.0,
                 major_ratio=0.36, tube=0.0042, z_scale=0.70, major=22, minor=6):
    """Darker growth-ring torus lying on a cut-end lens (embedded, softly proud)."""
    out = Vector(out_dir).normalized()
    n = Vector(normal).normalized()
    b = Vector(binormal).normalized()
    center = Vector(end_point) + out * ((0.80 + 0.10 * math.sqrt(max(0.0, 1.0 - major_ratio * major_ratio))) * r - 0.0006)
    rot_m = Matrix(((n.x, b.x, out.x), (n.y, b.y, out.y), (n.z, b.z, out.z)))
    make_ring_tube(bm, center, major_ratio * r * sx, major_ratio * r * sy, tube, major=major, minor=minor,
                   z_scale=z_scale, wobble=0.03, lobes=2, phase=0.6, rot_euler=rot_m.to_euler())


def end_frames(points):
    """(start_out, start_n, start_b), (end_out, end_n, end_b) for fitting caps on a swept tube."""
    _pts, tangents, normals, binormals = sweep_frames(points)
    start = (-tangents[0], normals[0], -binormals[0])
    end = (tangents[-1], normals[-1], binormals[-1])
    return start, end


def _smoothstep(a, b, x):
    if a == b:
        return 0.0 if x < a else 1.0
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3.0 - 2.0 * t)


def _normalise(objs, target_z=0.0):
    """Ground to z=target_z and centre the combined visual footprint on the origin (mesh-space edits)."""
    pts = [v.co for ob in objs for v in ob.data.vertices]
    minx = min(p.x for p in pts)
    maxx = max(p.x for p in pts)
    miny = min(p.y for p in pts)
    maxy = max(p.y for p in pts)
    minz = min(p.z for p in pts)
    dx = -(minx + maxx) * 0.5
    dy = -(miny + maxy) * 0.5
    dz = target_z - minz
    for ob in objs:
        for v in ob.data.vertices:
            v.co.x += dx
            v.co.y += dy
            v.co.z += dz
        ob.data.update()
    return objs


# ───────────────────────────────────────────────── PUMPKIN / TENDRIL / TOADSTOOL PARTS

def _pumpkin_surf(theta, v, rx, ry, rz, ribs, amp, bottom_squash, top_dimple, phase):
    phi = (v - 0.5) * math.pi
    s = math.sin(phi)
    c = max(0.0, math.cos(phi))
    lobe = (0.5 + 0.5 * math.cos(ribs * theta + phase)) ** 0.70
    f = 1.0 + amp * (lobe - 0.52) * (c ** 0.55)
    x = rx * c * math.cos(theta) * f
    y = ry * c * math.sin(theta) * f
    z = rz * s
    if s < 0.0:
        z *= bottom_squash
        z += 0.009 * (-s) * math.exp(-((c / 0.34) ** 2))
    z -= top_dimple * (max(0.0, s) ** 2.2) * math.exp(-((c / 0.40) ** 2))
    return Vector((x, y, z))


def add_ribbed_pumpkin(bm_body, bm_groove, cx, cy, cz, rx, ry, rz, ribs=8, amp=0.17,
                       bottom_squash=0.80, top_dimple=0.020, phase=0.0, per_rib=8,
                       lat_rings=18, groove_r=0.0105, groove_radial=7, groove_steps=9,
                       groove_v=(0.105, 0.895), groove_push=0.0016):
    """Squat ribbed designer-toy pumpkin body with deep lobe grooves; dark rounded flute tubes are
    seated in every valley (half embedded) so the grooves read dark orange from every angle."""
    segs = ribs * per_rib
    tmp = bmesh.new()
    rows = []
    v_s = []
    for j in range(1, lat_rings):
        v = j / lat_rings
        v_s.append(v)
        ring = []
        for k in range(segs):
            theta = (k / segs) * TAU
            ring.append(tmp.verts.new(_pumpkin_surf(theta, v, rx, ry, rz, ribs, amp, bottom_squash, top_dimple, phase)))
        rows.append(ring)
    bot_local = Vector((0.0, 0.0, -rz * bottom_squash + 0.009))
    top_local = Vector((0.0, 0.0, rz - top_dimple))
    v_bot = tmp.verts.new(bot_local)
    v_top = tmp.verts.new(top_local)
    for k in range(segs):
        kn = (k + 1) % segs
        tmp.faces.new((v_bot, rows[0][kn], rows[0][k]))
    for i in range(len(rows) - 1):
        r0, r1 = rows[i], rows[i + 1]
        for k in range(segs):
            kn = (k + 1) % segs
            tmp.faces.new((r0[k], r0[kn], r1[kn], r1[k]))
    for k in range(segs):
        kn = (k + 1) % segs
        tmp.faces.new((rows[-1][k], rows[-1][kn], v_top))
    bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)

    # Dark rounded flute tubes in every valley (computed in pumpkin-local space first)
    grooves = []
    for m in range(ribs):
        theta_m = ((2 * m + 1) * math.pi - phase) / ribs
        gpts, gradii = [], []
        for i in range(groove_steps):
            t = i / (groove_steps - 1)
            v = groove_v[0] + (groove_v[1] - groove_v[0]) * t
            p = _pumpkin_surf(theta_m, v, rx, ry, rz, ribs, amp, bottom_squash, top_dimple, phase)
            rad = Vector((p.x, p.y, 0.0))
            if rad.length > 1e-9:
                p += rad.normalized() * groove_push
            gpts.append(p)
            gradii.append(groove_r * (0.24 + 0.76 * (math.sin(math.pi * t) ** 0.72)))
        grooves.append((gpts, gradii))

    # Snap the pumpkin itself onto z=0 (lowest body / groove vertex rests on the ground)
    zmin = min(v.co.z for v in tmp.verts)
    for gpts, gradii in grooves:
        for p, gr in zip(gpts, gradii):
            zmin = min(zmin, p.z - gr * 0.85)
    base_z = cz - zmin
    _append_tmp(bm_body, tmp, offset=(cx, cy, base_z))
    for gpts, gradii in grooves:
        make_swept_tube(bm_groove, [p + Vector((cx, cy, base_z)) for p in gpts], gradii, radial_segs=groove_radial, cap_rings=2)
    return base_z + rz - top_dimple  # world z of the stem crater pole


def add_tendril(bm, base, u_dir, R0=0.036, L0=0.028, turns=1.12, base_r=0.0105, tip_r=0.0042,
                radial=8, coil_steps=13, lift=0.030, shrink=0.30):
    """Curly vine tendril: rises from `base` along horizontal `u_dir`, arches over and coils in a vertical plane."""
    base = Vector(base)
    u = Vector((u_dir[0], u_dir[1], 0.0)).normalized()
    z = Vector((0.0, 0.0, 1.0))
    entry = base + u * L0 + z * (2.0 * R0 + lift)
    center = entry - u * R0
    p0 = base
    p1 = base + u * (L0 * 0.55)
    p2 = entry - z * (R0 * 0.90)
    p3 = entry
    pts = []
    for i in range(5):
        t = i / 4.0
        mt = 1.0 - t
        pts.append(p0 * (mt ** 3) + p1 * (3.0 * mt * mt * t) + p2 * (3.0 * mt * t * t) + p3 * (t ** 3))
    for i in range(1, coil_steps + 1):
        t = i / coil_steps
        ang = turns * TAU * t
        r = R0 * (1.0 - shrink * t)
        pts.append(center + u * (r * math.cos(ang)) + z * (r * math.sin(ang)))
    n = len(pts)
    radii = [base_r + (tip_r - base_r) * ((i / (n - 1)) ** 0.85) for i in range(n)]
    make_swept_tube(bm, pts, radii, radial_segs=radial, cap_rings=2)


def add_toadstool(bm_stem, bm_cap, bm_spot, mx, my, stem_h, cap_r, cap_h, stem_r, rot,
                  n_spots=6, spot_r=0.020, top_spot=True, cap_segs=22, cap_rings=10, stem_base=0.012):
    """Chunky rounded umbrella mushroom: bulbous cream stem, lens-like cap, flattened polka dots hugging the dome.
    `bm_cap` may be the red or the tiny brown cap bmesh; `bm_spot` None skips dots."""
    rot_m = Euler(rot, "XYZ").to_matrix()
    base = Vector((mx, my, stem_base))
    pts = [base, base + rot_m @ Vector((0.0, 0.0, stem_h * 0.45)), base + rot_m @ Vector((0.0, 0.0, stem_h * 0.95))]
    make_swept_tube(bm_stem, pts, [stem_r * 1.20, stem_r * 0.96, stem_r * 0.86], radial_segs=14, cap_rings=2)
    cap_base = base + rot_m @ Vector((0.0, 0.0, stem_h * 0.88))
    make_mushroom_cap(bm_cap, cap_base, cap_r, cap_h, lip=cap_r * 0.17, segs=cap_segs, rings=cap_rings, rot_euler=rot)
    if bm_spot is None:
        return
    specs = []
    if top_spot:
        specs.append((0.10, 0.6, spot_r * 1.02))
    for k in range(n_spots):
        a = 0.62 + 0.16 * (k % 2)
        th = (k / n_spots) * TAU + 0.35
        sr = spot_r * (1.0 if k % 3 else 0.82)
        specs.append((a, th, sr))
    for a, th, sr in specs:
        sa, ca = math.sin(a), math.cos(a)
        p = Vector((sa * math.cos(th) * cap_r, sa * math.sin(th) * cap_r, ca * cap_h))
        nrm = Vector((sa * math.cos(th) / cap_r, sa * math.sin(th) / cap_r, ca / cap_h)).normalized()
        thick = sr * 0.56
        frm = frame_from_normal(nrm)
        c_local = p - nrm * (thick * 0.22)
        axes_local = (frm @ Vector((sr, 0.0, 0.0)), frm @ Vector((0.0, sr * 0.94, 0.0)), frm @ Vector((0.0, 0.0, thick)))
        center_w = cap_base + rot_m @ c_local
        axes_w = tuple(rot_m @ a_ for a_ in axes_local)
        make_oriented_ellipsoid(bm_spot, center_w, axes_w, segs=12, rings=7)


# ═════════════════════════════════════════════════════════════════════════════════
# 1. PUMPKIN PATCH
# ═════════════════════════════════════════════════════════════════════════════════

def build_pumpkin_patch():
    """Hero autumn pumpkin patch: three ribbed pumpkins (large ~0.35 m, medium ~0.25 m, small ~0.17 m),
    thick curved sage stems, curly tendrils and plump low leaves (harvest gold/coral + fresh green)."""
    bm_body = bmesh.new()
    bm_groove = bmesh.new()
    bm_stem = bmesh.new()
    bm_leaf_orange = bmesh.new()
    bm_leaf_gold = bmesh.new()
    bm_leaf_coral = bmesh.new()
    bm_leaf_green = bmesh.new()

    # (cx, cy, rx, ry, rz, ribs, amp, bottom_squash, top_dimple, phase, per_rib, lat_rings, groove_r, groove_steps, groove_radial)
    pumpkins = [
        # hero large: 0.336 m wide, body top ~0.27 m
        dict(cx=-0.100, cy=0.060, rx=0.170, ry=0.164, rz=0.150, ribs=8, amp=0.175, bottom_squash=0.80,
             top_dimple=0.022, phase=0.0, per_rib=8, lat_rings=19, groove_r=0.0108, groove_steps=9, groove_radial=7),
        # medium: 0.24 m wide, right-back
        dict(cx=0.222, cy=0.052, rx=0.122, ry=0.118, rz=0.108, ribs=9, amp=0.170, bottom_squash=0.80,
             top_dimple=0.018, phase=math.pi / 3.0, per_rib=6, lat_rings=15, groove_r=0.0088, groove_steps=8, groove_radial=6),
        # small: 0.172 m wide, front centre
        dict(cx=0.040, cy=-0.162, rx=0.088, ry=0.084, rz=0.078, ribs=7, amp=0.165, bottom_squash=0.80,
             top_dimple=0.014, phase=2.0 * math.pi / 6.0, per_rib=6, lat_rings=13, groove_r=0.0070, groove_steps=7, groove_radial=6),
    ]
    top_z = []
    for p in pumpkins:
        tz = add_ribbed_pumpkin(
            bm_body, bm_groove, p["cx"], p["cy"], 0.0, p["rx"], p["ry"], p["rz"],
            ribs=p["ribs"], amp=p["amp"], bottom_squash=p["bottom_squash"], top_dimple=p["top_dimple"],
            phase=p["phase"], per_rib=p["per_rib"], lat_rings=p["lat_rings"], groove_r=p["groove_r"],
            groove_steps=p["groove_steps"], groove_radial=p["groove_radial"])
        top_z.append(tz)

    # Thick curved stems rooted in each top crater (station tuples: dx, dy, dz, radius)
    stem_specs = [
        # large: thick, curls toward +x/-y with a hooked tip reaching ~0.44 m
        (0, [(0.000, 0.000, 0.000, 0.0280), (0.004, -0.005, 0.048, 0.0252), (0.016, -0.014, 0.098, 0.0202),
             (0.038, -0.022, 0.140, 0.0158), (0.062, -0.026, 0.172, 0.0118), (0.086, -0.024, 0.195, 0.0100)]),
        # medium: leans right/back, hooked, top ~0.30 m
        (1, [(0.000, 0.000, 0.000, 0.0200), (0.002, 0.003, 0.034, 0.0180), (0.010, 0.010, 0.070, 0.0145),
             (0.028, 0.018, 0.100, 0.0115), (0.048, 0.022, 0.120, 0.0095), (0.066, 0.022, 0.130, 0.0085)]),
        # small: short curved stem, top ~0.21 m
        (2, [(0.000, 0.000, 0.000, 0.0155), (0.002, -0.003, 0.030, 0.0140), (0.008, -0.009, 0.055, 0.0118),
             (0.020, -0.013, 0.075, 0.0098), (0.032, -0.013, 0.087, 0.0082)]),
    ]
    for pi, stations in stem_specs:
        s = pumpkins[pi]
        z0 = top_z[pi] - 0.006
        pts = [Vector((s["cx"] + dx, s["cy"] + dy, z0 + dz)) for dx, dy, dz, _r in stations]
        radii = [r for _dx, _dy, _dz, r in stations]
        make_swept_tube(bm_stem, pts, radii, radial_segs=12, cap_rings=3)

    # Curly tendrils growing low from the patch
    add_tendril(bm_stem, (-0.272, -0.070, 0.012), (-0.52, -0.85), R0=0.040, L0=0.028, turns=1.14, base_r=0.0115, tip_r=0.0045)
    add_tendril(bm_stem, (-0.035, -0.170, 0.012), (0.32, -0.95), R0=0.032, L0=0.022, turns=1.02, base_r=0.0100, tip_r=0.0040)
    add_tendril(bm_stem, (0.305, -0.060, 0.012), (0.80, -0.60), R0=0.034, L0=0.024, turns=1.08, base_r=0.0105, tip_r=0.0042)

    # Plump low leaves: big rounded leaves cradle the pumpkins, fresh green + autumn tones.
    # ground_clear=0.0 rests each leaf's lowest point on z=0 (so the pumpkins stay grounded and leaves never sink).
    # front-left green leaves fanning toward camera-left
    add_plump_leaf(bm_leaf_green, (-0.292, -0.062, 0.020), yaw=2.30, length=0.172, width=0.128, thickness=0.038, pitch=0.32, roll=0.08, point=0.22, base_frac=0.32, ground_clear=0.0)
    add_plump_leaf(bm_leaf_green, (-0.238, -0.150, 0.018), yaw=2.72, length=0.150, width=0.108, thickness=0.034, pitch=0.28, roll=-0.10, point=0.18, base_frac=0.32, ground_clear=0.0)
    # left-back green leaf under the big pumpkin shoulder
    add_plump_leaf(bm_leaf_green, (-0.268, 0.100, 0.018), yaw=2.42, length=0.140, width=0.102, thickness=0.032, pitch=0.30, roll=0.08, point=0.15, base_frac=0.32, ground_clear=0.0)
    # gold leaves at the back and right-back
    add_plump_leaf(bm_leaf_gold, (-0.005, 0.190, 0.020), yaw=-0.25, length=0.140, width=0.112, thickness=0.034, pitch=0.32, roll=-0.08, point=0.15, base_frac=0.32, ground_clear=0.0)
    add_plump_leaf(bm_leaf_gold, (0.318, 0.122, 0.020), yaw=-2.55, length=0.148, width=0.102, thickness=0.032, pitch=0.34, roll=0.10, point=0.15, base_frac=0.32, ground_clear=0.0)
    # orange leaves spilling front-right, near the small pumpkin
    add_plump_leaf(bm_leaf_orange, (0.108, -0.182, 0.020), yaw=2.98, length=0.145, width=0.112, thickness=0.034, pitch=0.30, roll=0.08, point=0.15, base_frac=0.30, ground_clear=0.0)
    add_plump_leaf(bm_leaf_orange, (0.290, -0.112, 0.018), yaw=-1.98, length=0.140, width=0.104, thickness=0.032, pitch=0.30, roll=-0.08, point=0.12, base_frac=0.30, ground_clear=0.0)
    # coral accent leaf sweeping in front of the large pumpkin
    add_plump_leaf(bm_leaf_coral, (-0.150, -0.172, 0.018), yaw=2.95, length=0.135, width=0.100, thickness=0.032, pitch=0.26, roll=-0.10, point=0.10, base_frac=0.30, ground_clear=0.0)
    # small sculpted green / gold leaves as low accents
    make_sculpted_leaf(bm_leaf_green, (-0.330, 0.040, 0.022), 0.105, 0.064, 0.028, yaw=1.90, pitch=0.50, bend=0.36, fold=0.20)
    make_sculpted_leaf(bm_leaf_gold, (0.066, -0.228, 0.018), 0.095, 0.058, 0.024, yaw=3.05, pitch=0.42, bend=0.34, fold=0.20)

    objs = [
        finalize_mesh(bm_body, "Pumpkin_Patch_Bodies", "pumpkin_orange", ground_ao=0.30, down_ao=0.22),
        finalize_mesh(bm_groove, "Pumpkin_Patch_RibGrooves", "pumpkin_orange_dark", ground_ao=0.26, down_ao=0.20),
        finalize_mesh(bm_stem, "Pumpkin_Patch_StemsVines", "pumpkin_stem", ground_ao=0.26, down_ao=0.20),
        finalize_mesh(bm_leaf_orange, "Pumpkin_Patch_LeavesOrange", "leaf_autumn_a", ground_ao=0.22),
        finalize_mesh(bm_leaf_gold, "Pumpkin_Patch_LeavesGold", "leaf_autumn_b", ground_ao=0.22),
        finalize_mesh(bm_leaf_coral, "Pumpkin_Patch_LeavesCoral", "leaf_autumn_c", ground_ao=0.22),
        finalize_mesh(bm_leaf_green, "Pumpkin_Patch_LeavesGreen", "leaf_a", ground_ao=0.22),
    ]
    _normalise(objs)
    return objs


# ═════════════════════════════════════════════════════════════════════════════════
# 2. RUSTIC FENCE
# ═════════════════════════════════════════════════════════════════════════════════

def build_rustic_fence():
    """Low decorative split-rail fence: three bark posts with rounded darker caps, two gently bowed
    honey-wood rails tucked behind the posts with cream cut ends + growth rings, moss and leaf accents."""
    bm_post = bmesh.new()
    bm_cap = bmesh.new()
    bm_rail_top = bmesh.new()
    bm_rail_low = bmesh.new()
    bm_ends = bmesh.new()
    bm_rings = bmesh.new()
    bm_moss = bmesh.new()
    bm_leaf_orange = bmesh.new()
    bm_leaf_gold = bmesh.new()

    # Rounded wooden posts: (x, y, top_z, lean_x, radius)
    posts = [(-0.332, -0.002, 0.258, -0.006, 0.0455), (0.000, 0.004, 0.268, 0.004, 0.0475), (0.334, 0.000, 0.260, 0.006, 0.0445)]
    for px, py, top_z, lean, r in posts:
        # first station sits so the rounded start cap ends exactly on z=0 (posts rest flush on the ground)
        z0 = 0.85 * r * 1.05 + 0.0008
        pts = [Vector((px, py, z0)), Vector((px + lean * 0.35, py + 0.001, 0.112)),
               Vector((px + lean * 0.72, py + 0.002, 0.192)), Vector((px + lean, py + 0.001, top_z))]
        make_swept_tube(bm_post, pts, [r * 1.05, r * 0.985, r * 0.95, r * 0.915], radial_segs=16, cap_rings=3)
        # rounded cap knob, softly wider than the post shaft
        make_blob(bm_cap, (px + lean, py + 0.001, top_z + 0.004), (r * 1.16, r * 1.13, 0.033), segs=18, rings=11)
        # carved collar band just under the cap for a crafted silhouette
        make_ring_tube(bm_cap, (px + lean * 0.92, py + 0.002, top_z + 0.008), r * 1.035, r * 1.035, 0.0078,
                       major=22, minor=7, z_scale=0.95)

    def rail_path(x0, x1, z0, arch, wiggle, y0, bow, n=7):
        pts = []
        for i in range(n):
            t = i / (n - 1)
            x = x0 + (x1 - x0) * t
            z = z0 + arch * math.sin(math.pi * t) + wiggle * math.sin(2.0 * math.pi * t + 0.7)
            y = y0 + bow * math.sin(math.pi * t + 0.4)
            pts.append(Vector((x, y, z)))
        return pts

    def add_rail(bm, pts, radii, sx, sy, r_mid):
        make_swept_tube(bm, pts, radii, radial_segs=14, cap_rings=3, cross_scale=(sx, sy))
        (o0, n0, b0), (o1, n1, b1) = end_frames(pts)
        add_cut_lens(bm_ends, Vector(pts[0]), o0, n0, b0, radii[0], sx=sx, sy=sy)
        add_cut_lens(bm_ends, Vector(pts[-1]), o1, n1, b1, radii[-1], sx=sx, sy=sy)
        add_cut_ring(bm_rings, Vector(pts[0]), o0, n0, b0, radii[0], sx=sx, sy=sy, tube=0.0038)
        add_cut_ring(bm_rings, Vector(pts[-1]), o1, n1, b1, radii[-1], sx=sx, sy=sy, tube=0.0038)

    # Upper split rail: light honey wood, gentle arch with an organic wobble
    top_pts = rail_path(-0.386, 0.386, 0.226, 0.017, 0.0032, 0.042, 0.0045)
    add_rail(bm_rail_top, top_pts, [0.0315, 0.0325, 0.0335, 0.0340, 0.0332, 0.0322, 0.0310], 0.68, 1.06, 0.033)
    # Lower split rail: deeper honey wood, slight opposite sag
    low_pts = rail_path(-0.383, 0.383, 0.116, -0.006, 0.0028, 0.047, -0.0035)
    add_rail(bm_rail_low, low_pts, [0.0290, 0.0300, 0.0310, 0.0315, 0.0308, 0.0298, 0.0286], 0.70, 1.00, 0.031)

    # Moss tuft hugging the left post foot + tiny golden leaf leaning on the right post
    make_blob(bm_moss, (-0.348, -0.014, 0.022), (0.052, 0.040, 0.030), segs=16, rings=10, flat_bottom=0.42, lump_amp=0.09, lump_seed=2.3)
    make_blob(bm_moss, (-0.389, 0.006, 0.016), (0.034, 0.031, 0.022), segs=14, rings=8, flat_bottom=0.42, lump_amp=0.08, lump_seed=4.1)
    make_blob(bm_moss, (-0.302, -0.030, 0.014), (0.030, 0.026, 0.018), segs=14, rings=8, flat_bottom=0.40, lump_amp=0.08, lump_seed=5.7)
    # two small plump fallen leaves resting flat on the ground at the post feet (no hovering, no depth growth)
    make_blob(bm_leaf_gold, (0.070, -0.032, 0.0086), (0.042, 0.027, 0.0076), rot=(0.07, 0.06, -0.55), segs=16, rings=9, lump_amp=0.025, lump_seed=1.1)
    make_blob(bm_leaf_orange, (0.252, -0.036, 0.0086), (0.038, 0.025, 0.0072), rot=(0.07, 0.06, 0.58), segs=16, rings=9, lump_amp=0.025, lump_seed=2.2)

    objs = [
        finalize_mesh(bm_post, "RusticFence_Posts", "bark", ground_ao=0.30, down_ao=0.22),
        finalize_mesh(bm_cap, "RusticFence_PostCaps", "bark_dark", ground_ao=0.18),
        finalize_mesh(bm_rail_top, "RusticFence_TopRail", "bridge_wood", ground_ao=0.20, down_ao=0.24),
        finalize_mesh(bm_rail_low, "RusticFence_LowerRail", "bridge_wood_dark", ground_ao=0.22, down_ao=0.24),
        finalize_mesh(bm_ends, "RusticFence_CutEnds", "wood_ring", ground_ao=0.12),
        finalize_mesh(bm_rings, "RusticFence_RailRings", "bridge_wood_dark", ground_ao=0.08),
        finalize_mesh(bm_moss, "RusticFence_Moss", "moss", ground_ao=0.24),
        finalize_mesh(bm_leaf_orange, "RusticFence_LeafOrange", "leaf_autumn_a", ground_ao=0.18),
        finalize_mesh(bm_leaf_gold, "RusticFence_LeafGold", "leaf_autumn_b", ground_ao=0.18),
    ]
    _normalise(objs)
    return objs


# ═════════════════════════════════════════════════════════════════════════════════
# 3. TREE STUMP
# ═════════════════════════════════════════════════════════════════════════════════

def build_tree_stump():
    """Rounded storybook tree stump: sculpted bark trunk with soft vertical ridges + flared dark roots,
    domed cream cut face with concentric growth-ring ridges, pith and bark checks, tiny toadstools + sprout."""
    bm_bark = bmesh.new()
    bm_dark = bmesh.new()
    bm_cut = bmesh.new()
    bm_rings = bmesh.new()
    bm_mcap = bmesh.new()
    bm_mspot = bmesh.new()
    bm_mstem = bmesh.new()
    bm_leaf = bmesh.new()

    # ---- trunk: parametric lathe-like shell (r, z) with soft bark ridges and root-flare lobes
    segs = 60
    root_phase = 0.35
    profile = [(0.000, 0.000), (0.150, 0.003), (0.168, 0.010), (0.180, 0.030), (0.182, 0.060), (0.177, 0.100),
               (0.169, 0.150), (0.164, 0.200), (0.163, 0.250), (0.164, 0.292), (0.163, 0.318), (0.158, 0.336),
               (0.148, 0.346), (0.132, 0.350), (0.118, 0.346), (0.100, 0.338), (0.070, 0.330), (0.035, 0.325),
               (0.000, 0.323)]
    tmp = bmesh.new()
    rows = []
    for (r, z) in profile[1:-1]:
        w_top = 1.0 - _smoothstep(0.282, 0.334, z)
        w_bot = _smoothstep(0.0, 0.026, z)
        ring = []
        for k in range(segs):
            theta = (k / segs) * TAU
            ridge = math.cos(10.0 * theta + 0.55 + 0.42 * math.sin(z * 15.0 + 0.4))
            root = max(0.0, math.cos(5.0 * (theta - root_phase))) ** 1.35
            rr = r * (1.0 + 0.088 * root * math.exp(-((z - 0.010) / 0.046) ** 2) * (0.30 + 0.70 * w_bot)
                      + 0.040 * ridge * w_top * (0.50 + 0.50 * min(1.0, z / 0.13)))
            ring.append(tmp.verts.new(Vector((math.cos(theta) * rr, math.sin(theta) * rr * 0.965, z))))
        rows.append(ring)
    v_bot = tmp.verts.new(Vector((0.0, 0.0, profile[0][1])))
    v_top = tmp.verts.new(Vector((0.0, 0.0, profile[-1][1])))
    for k in range(segs):
        kn = (k + 1) % segs
        tmp.faces.new((v_bot, rows[0][kn], rows[0][k]))
    for i in range(len(rows) - 1):
        r0, r1 = rows[i], rows[i + 1]
        for k in range(segs):
            kn = (k + 1) % segs
            tmp.faces.new((r0[k], r0[kn], r1[kn], r1[k]))
    for k in range(segs):
        kn = (k + 1) % segs
        tmp.faces.new((rows[-1][k], rows[-1][kn], v_top))
    bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
    _append_tmp(bm_bark, tmp)

    # ---- flared roots (dark bark) hugging the base, aligned with the trunk flare lobes
    roots = [
        (0.35, 0.148, 0.132, 0.038, 0.074, 0.050, 0.042, 1.7),
        (1.61, 0.148, 0.130, 0.036, 0.066, 0.047, 0.039, 3.1),
        (2.86, 0.146, 0.130, 0.035, 0.070, 0.049, 0.040, 4.6),
        (4.10, 0.146, 0.131, 0.034, 0.062, 0.047, 0.038, 6.2),
        (5.30, 0.146, 0.130, 0.036, 0.070, 0.049, 0.041, 7.8),
    ]
    for ang, rad_x, rad_y, cz, rx_, ry_, rz_, seed in roots:
        cx = math.cos(ang) * rad_x
        cy = math.sin(ang) * rad_y
        make_blob(bm_dark, (cx, cy, cz), (rx_, ry_, rz_), rot=(0.0, 0.0, ang), segs=16, rings=10, lump_amp=0.06, lump_seed=seed)

    # ---- domed cream cut face (closed lathe solid inset into the bark lip)
    cut_profile = [(0.000, 0.3340), (0.045, 0.3352), (0.085, 0.3375), (0.115, 0.3405), (0.133, 0.3435),
                   (0.1385, 0.3458), (0.1350, 0.3478), (0.1180, 0.3483), (0.0980, 0.3492), (0.0720, 0.3512),
                   (0.0400, 0.3530), (0.000, 0.3540)]
    make_lathe(bm_cut, (0.0, 0.0, 0.0), cut_profile, segs=44)

    def cut_top_z(r):
        return 0.3540 - 0.0094 * ((r / 0.136) ** 1.9)

    # growth-ring ridges + pith + bark checks in darker tones
    make_ring_tube(bm_dark, (0.0, 0.0, cut_top_z(0.094) - 0.0003), 0.094, 0.092, 0.0064, major=40, minor=7,
                   z_scale=0.72, wobble=0.035, lobes=3, phase=0.7)
    make_blob(bm_dark, (0.0, 0.0, cut_top_z(0.0) - 0.0005), (0.0175, 0.0155, 0.0058), segs=12, rings=7, lump_amp=0.06, lump_seed=1.2)
    make_ring_tube(bm_rings, (0.0, 0.0, cut_top_z(0.063) + 0.0014), 0.063, 0.062, 0.0056, major=34, minor=7,
                   z_scale=0.72, wobble=0.045, lobes=2, phase=1.3)
    make_ring_tube(bm_rings, (0.0, 0.0, cut_top_z(0.033) + 0.0014), 0.033, 0.0325, 0.0048, major=26, minor=6,
                   z_scale=0.72, wobble=0.03, lobes=2, phase=0.2)
    # radial bark checks segmented into the gaps between growth rings (never touches a ring torus,
    # so there is no coplanar overlap; reads as fine dark rays radiating from the heart)
    checks = [(0.55, 1.0), (2.55, 2.0), (4.45, 3.0)]
    for ang, seed in checks:
        for r0, r1 in ((0.041, 0.052), (0.074, 0.083), (0.105, 0.113)):
            pts, radii = [], []
            for i in range(4):
                t = i / 3.0
                r = r0 + (r1 - r0) * t
                a = ang + 0.06 * math.sin(t * 3.0 + seed)
                p = Vector((math.cos(a) * r, math.sin(a) * r * 0.965, cut_top_z(r) + 0.0010))
                pts.append(p)
                radii.append(0.0015 + 0.0019 * math.sin(math.pi * (0.12 + 0.76 * t)))
            make_swept_tube(bm_dark, pts, radii, radial_segs=6, cap_rings=2)

    # ---- tiny toadstool pair at the front foot + small fresh sprout at back-left
    add_toadstool(bm_mstem, bm_mcap, bm_mspot, 0.036, -0.176, 0.056, 0.043, 0.034, 0.014, (0.06, -0.10, 0.0),
                  n_spots=4, spot_r=0.0085, top_spot=True, cap_segs=18, cap_rings=8, stem_base=0.012)
    add_toadstool(bm_mstem, bm_mcap, bm_mspot, -0.026, -0.166, 0.038, 0.028, 0.023, 0.010, (0.02, 0.12, 0.0),
                  n_spots=3, spot_r=0.0058, top_spot=False, cap_segs=16, cap_rings=8, stem_base=0.012)
    add_plump_leaf(bm_leaf, (-0.198, 0.060, 0.012), yaw=2.15, length=0.100, width=0.062, thickness=0.024, pitch=0.60, roll=0.10, point=0.25)
    add_plump_leaf(bm_leaf, (-0.212, 0.020, 0.010), yaw=2.75, length=0.078, width=0.052, thickness=0.021, pitch=0.48, roll=-0.12, point=0.20)

    objs = [
        finalize_mesh(bm_bark, "TreeStump_Bark", "bark", ground_ao=0.32, down_ao=0.22),
        finalize_mesh(bm_dark, "TreeStump_RootsAndBarkDetail", "bark_dark", ground_ao=0.30, down_ao=0.22),
        finalize_mesh(bm_cut, "TreeStump_CutFace", "wood_ring", ground_ao=0.12),
        finalize_mesh(bm_rings, "TreeStump_GrowthRings", "bridge_wood_dark", ground_ao=0.06),
        finalize_mesh(bm_mcap, "TreeStump_TinyMushCaps", "mush_cap", ground_ao=0.16),
        finalize_mesh(bm_mspot, "TreeStump_TinyMushSpots", "mush_spot", ground_ao=0.06),
        finalize_mesh(bm_mstem, "TreeStump_TinyMushStems", "mush_stem", ground_ao=0.26),
        finalize_mesh(bm_leaf, "TreeStump_Sprout", "leaf_a", ground_ao=0.20),
    ]
    _normalise(objs)
    return objs


# ═════════════════════════════════════════════════════════════════════════════════
# 4. FALLEN BRANCH
# ═════════════════════════════════════════════════════════════════════════════════

def build_fallen_branch():
    """Horizontal curved log resting on its belly with two rising side forks, cream cut-end lenses with
    growth rings, a dark knot hollow ringed with raised bark, and orange/gold/coral leaf sprigs."""
    bm_log = bmesh.new()
    bm_forks = bmesh.new()
    bm_ends = bmesh.new()
    bm_rings = bmesh.new()
    bm_hollow = bmesh.new()
    bm_leaf_orange = bmesh.new()
    bm_leaf_gold = bmesh.new()
    bm_leaf_coral = bmesh.new()

    # main log: rests on its belly (centre z = radius + 0.0005)
    log_spec = [(-0.365, 0.030, 0.059), (-0.300, 0.038, 0.065), (-0.212, 0.035, 0.069), (-0.118, 0.022, 0.073),
                (-0.020, 0.006, 0.076), (0.078, -0.003, 0.077), (0.172, 0.001, 0.073), (0.262, 0.012, 0.065),
                (0.352, 0.028, 0.055)]
    log_pts = [Vector((x, y, r + 0.0005)) for x, y, r in log_spec]
    log_radii = [r for _x, _y, r in log_spec]
    make_swept_tube(bm_log, log_pts, log_radii, radial_segs=18, cap_rings=3)
    log_start, log_end = end_frames(log_pts)
    for (out, nrm, bn), p, r in ((log_start, log_pts[0], log_radii[0]), (log_end, log_pts[-1], log_radii[-1])):
        add_cut_lens(bm_ends, p, out, nrm, bn, r, segs=18, rings=10)
        add_cut_ring(bm_rings, p, out, nrm, bn, r, tube=0.0048, major=26)
        add_cut_ring(bm_rings, p, out, nrm, bn, r * 0.55, tube=0.0, major=0) if False else None

    # fork A: rises up-right from inside the main log, ending in a cut stub
    fork_a_spec = [(0.058, 0.002, 0.070, 0.050), (0.100, 0.020, 0.086, 0.048), (0.146, 0.042, 0.110, 0.042),
                   (0.190, 0.061, 0.140, 0.035), (0.228, 0.076, 0.166, 0.029), (0.250, 0.084, 0.184, 0.0255)]
    fork_a = [Vector((x, y, z)) for x, y, z, _r in fork_a_spec]
    fork_a_r = [r for _x, _y, _z, r in fork_a_spec]
    make_swept_tube(bm_forks, fork_a, fork_a_r, radial_segs=14, cap_rings=3)
    _sa, (oa, na, ba) = end_frames(fork_a)
    add_cut_lens(bm_ends, fork_a[-1], oa, na, ba, fork_a_r[-1], segs=14, rings=8)
    add_cut_ring(bm_rings, fork_a[-1], oa, na, ba, fork_a_r[-1], tube=0.0032, major=18, minor=6)

    # fork B: smaller upward-left fork ending in a soft rounded tip
    fork_b_spec = [(-0.112, 0.022, 0.066, 0.040), (-0.156, 0.036, 0.088, 0.038), (-0.198, 0.054, 0.112, 0.033),
                   (-0.236, 0.068, 0.134, 0.027), (-0.264, 0.078, 0.150, 0.022)]
    fork_b = [Vector((x, y, z)) for x, y, z, _r in fork_b_spec]
    fork_b_r = [r for _x, _y, _z, r in fork_b_spec]
    make_swept_tube(bm_forks, fork_b, fork_b_r, radial_segs=13, cap_rings=3)

    # knot hollow on the front-top shoulder of the main log, ringed by a raised bark lip
    kp = Vector((-0.052, 0.006, 0.080))
    u_n = Vector((0.06, -0.64, 0.766)).normalized()
    surf = kp + u_n * 0.0775 * 0.965
    frm = frame_from_normal(u_n)
    make_oriented_ellipsoid(bm_hollow, surf - u_n * 0.0035,
                            (frm @ Vector((0.033, 0.0, 0.0)), frm @ Vector((0.0, 0.044, 0.0)), frm @ Vector((0.0, 0.0, 0.012))),
                            segs=16, rings=9)
    make_ring_tube(bm_forks, surf - u_n * 0.0015, 0.040, 0.051, 0.0082, major=28, minor=8, z_scale=0.95,
                   wobble=0.045, lobes=3, phase=0.4, rot_euler=u_n.to_track_quat("Z", "Y").to_euler())
    # two small dark knot bumps on the bark for extra storybook texture
    for kx, ky, kz, yaw in ((0.180, -0.010, 0.138, 0.4), (-0.212, 0.090, 0.112, 1.1)):
        n_u = Vector((math.sin(yaw) * 0.2, -0.62, 0.78)).normalized()
        make_oriented_ellipsoid(bm_forks, Vector((kx, ky, kz)) + n_u * 0.045,
                                (Vector((0.022, 0.0, 0.0)), Vector((0.0, 0.016, 0.0)), n_u * 0.010), segs=12, rings=7)

    # ---- leaf sprigs: open, fanned autumn foliage growing from the fork tips and the mid-log
    # Sprig A (fork A tip, right): orange reaching right-back, gold arching left-front, coral right-front, small gold up-left
    add_plump_leaf(bm_leaf_orange, (0.226, 0.078, 0.188), yaw=-1.25, length=0.158, width=0.092, thickness=0.030, pitch=0.40, roll=-0.08, point=0.36, base_frac=0.32)
    add_plump_leaf(bm_leaf_gold, (0.236, 0.084, 0.190), yaw=2.32, length=0.142, width=0.086, thickness=0.028, pitch=0.40, roll=0.08, point=0.34, base_frac=0.32)
    add_plump_leaf(bm_leaf_coral, (0.224, 0.082, 0.184), yaw=-1.86, length=0.120, width=0.074, thickness=0.026, pitch=0.34, roll=0.08, point=0.32, base_frac=0.30)
    add_plump_leaf(bm_leaf_gold, (0.220, 0.078, 0.186), yaw=0.98, length=0.106, width=0.066, thickness=0.026, pitch=0.46, roll=0.10, point=0.30, base_frac=0.30)
    # Sprig B (fork B tip, left): orange left-back, coral left-front, gold back
    add_plump_leaf(bm_leaf_orange, (-0.248, 0.074, 0.136), yaw=1.05, length=0.148, width=0.090, thickness=0.030, pitch=0.38, roll=0.08, point=0.36, base_frac=0.32)
    add_plump_leaf(bm_leaf_coral, (-0.250, 0.076, 0.134), yaw=1.98, length=0.128, width=0.080, thickness=0.028, pitch=0.36, roll=-0.08, point=0.34, base_frac=0.32)
    add_plump_leaf(bm_leaf_gold, (-0.242, 0.070, 0.134), yaw=0.38, length=0.116, width=0.072, thickness=0.026, pitch=0.46, roll=0.08, point=0.32, base_frac=0.30)
    # Sprig C (mid-left top of the log, beside the knot): small orange + gold leaves
    add_plump_leaf(bm_leaf_orange, (-0.176, 0.042, 0.118), yaw=0.25, length=0.106, width=0.068, thickness=0.026, pitch=0.54, roll=-0.08, point=0.32, base_frac=0.30)
    add_plump_leaf(bm_leaf_gold, (-0.188, 0.044, 0.116), yaw=-0.55, length=0.096, width=0.062, thickness=0.024, pitch=0.48, roll=0.10, point=0.30, base_frac=0.30)
    # fallen leaves resting on the ground in front of the log (ground_clear keeps them flat on z=0)
    add_plump_leaf(bm_leaf_gold, (0.094, -0.072, 0.012), yaw=-2.12, length=0.138, width=0.086, thickness=0.024, pitch=0.10, roll=0.05, point=0.32, base_frac=0.24, ground_clear=0.0)
    add_plump_leaf(bm_leaf_coral, (-0.152, -0.068, 0.012), yaw=2.22, length=0.122, width=0.078, thickness=0.024, pitch=0.10, roll=-0.06, point=0.30, base_frac=0.24, ground_clear=0.0)
    add_plump_leaf(bm_leaf_orange, (-0.028, -0.080, 0.012), yaw=2.94, length=0.100, width=0.064, thickness=0.022, pitch=0.09, roll=0.04, point=0.28, base_frac=0.24, ground_clear=0.0)

    objs = [
        finalize_mesh(bm_log, "FallenBranch_Log", "bark", ground_ao=0.30, down_ao=0.24),
        finalize_mesh(bm_forks, "FallenBranch_ForksAndKnots", "bark_dark", ground_ao=0.28, down_ao=0.22),
        finalize_mesh(bm_ends, "FallenBranch_CutEnds", "wood_ring", ground_ao=0.14),
        finalize_mesh(bm_rings, "FallenBranch_CutRings", "bridge_wood_dark", ground_ao=0.08),
        finalize_mesh(bm_hollow, "FallenBranch_KnotHollow", "hollow_bark_shadow", ground_ao=0.10),
        finalize_mesh(bm_leaf_orange, "FallenBranch_LeavesOrange", "leaf_autumn_a", ground_ao=0.22),
        finalize_mesh(bm_leaf_gold, "FallenBranch_LeavesGold", "leaf_autumn_b", ground_ao=0.22),
        finalize_mesh(bm_leaf_coral, "FallenBranch_LeavesCoral", "leaf_autumn_c", ground_ao=0.22),
    ]
    _normalise(objs)
    return objs


# ═════════════════════════════════════════════════════════════════════════════════
# 5. WOODLAND MUSHROOMS
# ═════════════════════════════════════════════════════════════════════════════════

def build_woodland_mushrooms():
    """Cute red-capped toadstool cluster: three spotted coral-red umbrellas of varied size on thick cream
    stems, two tiny brown babies, soft moss cushions, and a couple of low green leaves."""
    bm_stem = bmesh.new()
    bm_cap = bmesh.new()
    bm_spot = bmesh.new()
    bm_brown = bmesh.new()
    bm_moss = bmesh.new()
    bm_leaf = bmesh.new()

    # (x, y, stem_h, cap_r, cap_h, stem_r, rot, n_spots, spot_r, top_spot)
    reds = [
        (0.000, 0.028, 0.168, 0.126, 0.097, 0.043, (0.035, 0.030, 0.00), 6, 0.0255, True),    # hero, top ~0.30
        (-0.098, -0.050, 0.112, 0.080, 0.066, 0.030, (0.070, -0.13, 0.00), 5, 0.0170, True),  # left
        (0.104, -0.024, 0.096, 0.070, 0.057, 0.026, (0.055, 0.15, 0.00), 5, 0.0150, True),    # right
    ]
    for mx, my, sh, cr, ch, sr, rot, ns, spr, top in reds:
        add_toadstool(bm_stem, bm_cap, bm_spot, mx, my, sh, cr, ch, sr, rot, n_spots=ns, spot_r=spr, top_spot=top,
                      cap_segs=24, cap_rings=10, stem_base=0.012)

    # tiny brown babies tucked at the front-right / front-left of the moss
    add_toadstool(bm_stem, bm_brown, None, 0.058, -0.116, 0.046, 0.033, 0.028, 0.0115, (0.08, 0.14, 0.0),
                  cap_segs=18, cap_rings=8, stem_base=0.012)
    add_toadstool(bm_stem, bm_brown, None, -0.024, -0.134, 0.032, 0.024, 0.021, 0.009, (0.03, -0.10, 0.0),
                  cap_segs=16, cap_rings=8, stem_base=0.012)

    # soft moss cushions forming the base carpet
    make_blob(bm_moss, (0.000, 0.010, 0.024), (0.150, 0.128, 0.034), segs=22, rings=12, flat_bottom=0.42, lump_amp=0.085, lump_seed=2.1)
    make_blob(bm_moss, (-0.094, -0.056, 0.020), (0.070, 0.060, 0.026), segs=16, rings=10, flat_bottom=0.42, lump_amp=0.08, lump_seed=3.7)
    make_blob(bm_moss, (0.098, -0.034, 0.020), (0.072, 0.064, 0.027), segs=16, rings=10, flat_bottom=0.42, lump_amp=0.08, lump_seed=5.3)
    make_blob(bm_moss, (0.020, -0.108, 0.016), (0.062, 0.046, 0.021), segs=16, rings=10, flat_bottom=0.42, lump_amp=0.08, lump_seed=6.8)
    make_blob(bm_moss, (-0.132, 0.060, 0.018), (0.048, 0.042, 0.024), segs=14, rings=9, flat_bottom=0.40, lump_amp=0.08, lump_seed=8.4)

    # low plump green leaves peeking from under the cluster
    add_plump_leaf(bm_leaf, (-0.120, 0.066, 0.018), yaw=2.42, length=0.110, width=0.074, thickness=0.028, pitch=0.42, roll=0.10, point=0.25, base_frac=0.32, ground_clear=0.003)
    add_plump_leaf(bm_leaf, (0.124, 0.060, 0.018), yaw=-2.50, length=0.104, width=0.070, thickness=0.026, pitch=0.40, roll=-0.10, point=0.25, base_frac=0.32, ground_clear=0.003)
    add_plump_leaf(bm_leaf, (0.128, 0.012, 0.016), yaw=-1.52, length=0.082, width=0.058, thickness=0.024, pitch=0.34, roll=0.08, point=0.22, base_frac=0.32, ground_clear=0.003)
    add_plump_leaf(bm_leaf, (-0.030, 0.128, 0.016), yaw=0.30, length=0.085, width=0.058, thickness=0.024, pitch=0.36, roll=-0.08, point=0.22, base_frac=0.32, ground_clear=0.003)

    objs = [
        finalize_mesh(bm_stem, "Mushrooms_Stems", "mush_stem", ground_ao=0.32, down_ao=0.22),
        finalize_mesh(bm_cap, "Mushrooms_RedCaps", "mush_cap", ground_ao=0.18),
        finalize_mesh(bm_spot, "Mushrooms_Spots", "mush_spot", ground_ao=0.06, down_ao=0.08),
        finalize_mesh(bm_brown, "Mushrooms_BrownCaps", "reed_head", ground_ao=0.18),
        finalize_mesh(bm_moss, "Mushrooms_MossBase", "moss", ground_ao=0.28),
        finalize_mesh(bm_leaf, "Mushrooms_Leaves", "leaf_a", ground_ao=0.24),
    ]
    _normalise(objs)
    return objs


# ═════════════════════════════════════════════════════════════════════════════════
# 6. ACORN FORAGE
# ═════════════════════════════════════════════════════════════════════════════════

def add_acorn(bm_nut, bm_cap, bm_dark, base, axis, R, Hn, stem_len=0.045, rim_bumps=8, mid_bumps=4,
              bump_r=0.0115, cap_segs=24, cap_rings=9):
    """One designer-toy acorn built in a local +Z frame (tip at origin, cap on top), then posed along `axis`.
    Smooth ovoid nut in acorn_nut; knobbed beret cap + scalloped rim bumps in acorn_cap (all one material);
    a dark rim band and a tiny curved stem in hollow_bark_shadow."""
    axis = Vector(axis).normalized()
    R3 = axis.to_track_quat("Z", "Y").to_matrix()
    base = Vector(base)

    # ---- nut: egg / ovoid, soft pointed tip, widest ~63% toward the cap; top hidden in the cap
    tmp_nut = bmesh.new()
    segs_n = 26
    rows_n = 13
    rows = []
    for j in range(1, rows_n):
        s = j / rows_n
        r = R * (math.sin(math.pi * (s ** 1.48)) ** 0.86)
        ring = []
        for k in range(segs_n):
            th = (k / segs_n) * TAU
            ring.append(tmp_nut.verts.new(Vector((math.cos(th) * r, math.sin(th) * r, Hn * s))))
        rows.append(ring)
    v_bot = tmp_nut.verts.new(Vector((0.0, 0.0, 0.0)))
    v_top = tmp_nut.verts.new(Vector((0.0, 0.0, Hn)))
    for k in range(segs_n):
        kn = (k + 1) % segs_n
        tmp_nut.faces.new((v_bot, rows[0][kn], rows[0][k]))
    for i in range(len(rows) - 1):
        r0, r1 = rows[i], rows[i + 1]
        for k in range(segs_n):
            kn = (k + 1) % segs_n
            tmp_nut.faces.new((r0[k], r0[kn], r1[kn], r1[k]))
    for k in range(segs_n):
        kn = (k + 1) % segs_n
        tmp_nut.faces.new((rows[-1][k], rows[-1][kn], v_top))
    bmesh.ops.recalc_face_normals(tmp_nut, faces=tmp_nut.faces)
    _append_tmp(bm_nut, tmp_nut, matrix=R3, offset=base)

    # ---- cap: beret dome sitting at z_cap, with a soft rounded rim and a convex knobbed crown
    z_cap = 0.60 * Hn
    Rc = 1.15 * R
    Hc = (Hn - z_cap) + 0.011
    lip = max(0.010, 0.25 * R)
    tmp_cap = bmesh.new()
    make_mushroom_cap(tmp_cap, (0.0, 0.0, z_cap), Rc, Hc, lip=lip, segs=cap_segs, rings=cap_rings)

    def cap_knob(a, th, sr):
        sa, ca = math.sin(a), math.cos(a)
        p = Vector((sa * math.cos(th) * Rc, sa * math.sin(th) * Rc, z_cap + ca * Hc))
        nrm = Vector((sa * math.cos(th) / Rc, sa * math.sin(th) / Rc, ca / Hc)).normalized()
        thick = sr * 0.80
        frm = frame_from_normal(nrm)
        c = p - nrm * (thick * 0.34)
        make_oriented_ellipsoid(tmp_cap, c, (frm @ Vector((sr, 0.0, 0.0)), frm @ Vector((0.0, sr * 0.92, 0.0)), frm @ Vector((0.0, 0.0, thick))),
                                segs=8, rings=5)

    # scalloped rim bumps + crown bumps
    for k in range(rim_bumps):
        cap_knob(1.28, (k / rim_bumps) * TAU + 0.25, bump_r)
    for k in range(mid_bumps):
        cap_knob(0.80, (k / mid_bumps) * TAU + 0.75, bump_r * 0.94)
    cap_knob(0.34, 1.1, bump_r * 0.88)
    cap_knob(0.34, 1.1 + math.pi, bump_r * 0.88)
    # crown centre bump (flattened along local Z)
    make_oriented_ellipsoid(tmp_cap, (0.0, 0.0, z_cap + Hc - bump_r * 0.35), (Vector((bump_r * 0.95, 0.0, 0.0)),
                            Vector((0.0, bump_r * 0.95, 0.0)), Vector((0.0, 0.0, bump_r * 0.62))), segs=9, rings=6)
    _append_tmp(bm_cap, tmp_cap, matrix=R3, offset=base)

    # ---- dark rim band + tiny curved stem (hollow_bark_shadow)
    tmp_dark = bmesh.new()
    make_ring_tube(tmp_dark, (0.0, 0.0, z_cap - 0.0035), Rc * 0.955, Rc * 0.955, max(0.0052, 0.105 * R),
                   major=28, minor=6, z_scale=1.10, wobble=0.012, lobes=5, phase=0.3)
    zs = z_cap + Hc - 0.008
    sc_ = (R / 0.064) ** 0.85
    stem_pts = [Vector((0.0, 0.0, zs)), Vector((0.002, 0.001, zs + 0.42 * stem_len)),
                Vector((0.008, 0.003, zs + 0.80 * stem_len)), Vector((0.017, 0.006, zs + stem_len))]
    make_swept_tube(tmp_dark, stem_pts, [0.0135 * sc_, 0.0108 * sc_, 0.0080 * sc_, 0.0052 * sc_], radial_segs=10, cap_rings=2)
    _append_tmp(bm_dark, tmp_dark, matrix=R3, offset=base)


def build_acorn_forage():
    """Woodland forage still-life: two large + one small acorn (one upright, two resting on their sides /
    leaning), knobbly dark caps with scalloped rims and tiny stems, plus two oak-leaf sprigs fanned behind."""
    bm_nut = bmesh.new()
    bm_cap = bmesh.new()
    bm_dark = bmesh.new()
    bm_twig = bmesh.new()
    bm_leaf_gold = bmesh.new()
    bm_leaf_coral = bmesh.new()

    # upright hero acorn (left-back), large side-lying acorn (right), small acorn leaning front-centre
    add_acorn(bm_nut, bm_cap, bm_dark, (-0.118, 0.062, 0.004), (0.15, 0.09, 0.985), R=0.064, Hn=0.172,
              stem_len=0.052, rim_bumps=9, mid_bumps=5, bump_r=0.0125)
    add_acorn(bm_nut, bm_cap, bm_dark, (0.200, -0.066, 0.032), (-0.80, 0.42, 0.43), R=0.064, Hn=0.172,
              stem_len=0.050, rim_bumps=9, mid_bumps=5, bump_r=0.0125)
    add_acorn(bm_nut, bm_cap, bm_dark, (-0.030, -0.126, 0.004), (0.62, 0.18, 0.765), R=0.042, Hn=0.110,
              stem_len=0.034, rim_bumps=7, mid_bumps=3, bump_r=0.0085)

    # ---- twigs for the fanned oak-leaf sprigs behind the acorns (bark_dark)
    twig_a = [Vector((-0.060, 0.070, 0.006)), Vector((-0.072, 0.092, 0.045)), Vector((-0.086, 0.110, 0.092)),
              Vector((-0.102, 0.122, 0.136)), Vector((-0.116, 0.128, 0.166))]
    make_swept_tube(bm_twig, twig_a, [0.0100, 0.0090, 0.0080, 0.0068, 0.0054], radial_segs=9, cap_rings=2)
    twig_b = [Vector((0.066, 0.070, 0.006)), Vector((0.078, 0.088, 0.042)), Vector((0.092, 0.102, 0.086)),
              Vector((0.106, 0.112, 0.124)), Vector((0.122, 0.118, 0.150))]
    make_swept_tube(bm_twig, twig_b, [0.0095, 0.0086, 0.0076, 0.0064, 0.0050], radial_segs=9, cap_rings=2)

    # ---- oak-leaf sprig 1 (harvest gold): two lobed leaves fanned left and right
    make_lobed_leaf(bm_leaf_gold, (-0.094, 0.120, 0.130), 0.152, 0.118, 0.028, yaw=1.20, pitch=0.62, bend=0.24,
                    fold=0.16, steps=18, lobes=3, depth=0.46, radial=10, tip_pow=0.52)
    make_lobed_leaf(bm_leaf_gold, (-0.088, 0.112, 0.118), 0.136, 0.106, 0.026, yaw=-1.02, pitch=0.78, bend=0.22,
                    fold=0.16, steps=17, lobes=3, depth=0.46, radial=10, tip_pow=0.52)
    # ---- oak-leaf sprig 2 (coral): two lobed leaves fanned right and back over the pile
    make_lobed_leaf(bm_leaf_coral, (0.102, 0.108, 0.120), 0.136, 0.106, 0.026, yaw=-1.08, pitch=0.60, bend=0.24,
                    fold=0.16, steps=17, lobes=3, depth=0.46, radial=10, tip_pow=0.52)
    make_lobed_leaf(bm_leaf_coral, (0.094, 0.104, 0.110), 0.124, 0.098, 0.025, yaw=2.42, pitch=0.78, bend=0.22,
                    fold=0.16, steps=16, lobes=3, depth=0.46, radial=10, tip_pow=0.52)

    objs = [
        finalize_mesh(bm_nut, "Acorn_Nuts", "acorn_nut", ground_ao=0.26, down_ao=0.22),
        finalize_mesh(bm_cap, "Acorn_KnobbedCaps", "acorn_cap", ground_ao=0.20, down_ao=0.18),
        finalize_mesh(bm_dark, "Acorn_RimBandsAndStems", "hollow_bark_shadow", ground_ao=0.14),
        finalize_mesh(bm_twig, "Acorn_SprigTwigs", "bark_dark", ground_ao=0.20),
        finalize_mesh(bm_leaf_gold, "Acorn_OakLeavesGold", "leaf_autumn_b", ground_ao=0.18),
        finalize_mesh(bm_leaf_coral, "Acorn_OakLeavesCoral", "leaf_autumn_c", ground_ao=0.18),
    ]
    _normalise(objs)
    return objs


# ═════════════════════════════════════════════════════════════════════════════════
# 7. AUTUMN ROCKS
# ═════════════════════════════════════════════════════════════════════════════════

def build_autumn_rocks():
    """Cluster of smooth rounded lavender-grey boulders: one hero `stone`, a lighter companion and a low
    dark boulder, plus two pebbles, a soft moss patch and a few painted autumn leaves."""
    bm_main = bmesh.new()
    bm_light = bmesh.new()
    bm_dark = bmesh.new()
    bm_moss = bmesh.new()
    bm_leaf_o = bmesh.new()
    bm_leaf_c = bmesh.new()
    bm_leaf_g = bmesh.new()

    # make_boulder: lower half is compressed to 38% -> centre z = 0.38*rz puts the base on the ground
    make_boulder(bm_main, (-0.150, 0.045, 0.38 * 0.190), (0.178, 0.158, 0.190), segs=28, rings=18, taper=0.24,
                 lump_amp=0.075, lump_seed=3.3, rot_euler=(0.04, 0.06, 0.22))
    make_boulder(bm_light, (0.190, 0.098, 0.38 * 0.132), (0.108, 0.098, 0.132), segs=24, rings=15, taper=0.18,
                 lump_amp=0.078, lump_seed=6.1, rot_euler=(0.03, -0.07, -0.35))
    make_boulder(bm_dark, (0.048, -0.128, 0.38 * 0.108), (0.118, 0.098, 0.108), segs=22, rings=13, taper=0.22,
                 lump_amp=0.072, lump_seed=8.5, rot_euler=(0.03, 0.04, 0.50))
    # pebbles (light pebble nuzzles the light boulder, dark pebble nuzzles the dark boulder)
    make_boulder(bm_light, (0.264, -0.020, 0.38 * 0.044), (0.052, 0.044, 0.044), segs=16, rings=10, taper=0.18,
                 lump_amp=0.040, lump_seed=11.2, rot_euler=(0.0, 0.0, 0.4))
    make_boulder(bm_dark, (-0.058, -0.236, 0.38 * 0.038), (0.050, 0.044, 0.038), segs=16, rings=10, taper=0.15,
                 lump_amp=0.040, lump_seed=13.7, rot_euler=(0.0, 0.0, -0.3))

    # soft moss patch draped asymmetrically over the hero boulder's left shoulder (not a hat)
    make_blob(bm_moss, (-0.196, 0.060, 0.238), (0.086, 0.070, 0.036), segs=18, rings=11, flat_bottom=0.25, lump_amp=0.085, lump_seed=4.4)
    make_blob(bm_moss, (-0.240, 0.026, 0.222), (0.048, 0.042, 0.029), segs=14, rings=9, flat_bottom=0.25, lump_amp=0.08, lump_seed=5.9)

    # painted autumn leaves fallen at the rock feet (flat, grounded, no character-face read)
    make_oriented_ellipsoid(bm_leaf_o, (-0.178, -0.160, 0.0135), (Vector((0.044, 0.012, 0.0)), Vector((-0.014, 0.030, 0.004)), Vector((-0.003, 0.006, 0.0085))), segs=16, rings=9)
    make_oriented_ellipsoid(bm_leaf_c, (0.010, -0.215, 0.0135), (Vector((0.040, 0.010, 0.0)), Vector((-0.012, 0.028, 0.004)), Vector((-0.003, 0.005, 0.0080))), segs=16, rings=9)
    make_oriented_ellipsoid(bm_leaf_g, (0.160, -0.198, 0.0135), (Vector((0.044, 0.012, 0.0)), Vector((-0.014, 0.030, 0.004)), Vector((-0.003, 0.006, 0.0085))), segs=16, rings=9)

    objs = [
        finalize_mesh(bm_main, "AutumnRocks_MainBoulder", "stone", ground_ao=0.34, down_ao=0.24),
        finalize_mesh(bm_light, "AutumnRocks_LightBoulderAndPebble", "stone_light", ground_ao=0.32, down_ao=0.22),
        finalize_mesh(bm_dark, "AutumnRocks_DarkBoulderAndPebble", "stone_dark", ground_ao=0.34, down_ao=0.22),
        finalize_mesh(bm_moss, "AutumnRocks_Moss", "moss", ground_ao=0.24),
        finalize_mesh(bm_leaf_o, "AutumnRocks_LeafOrange", "leaf_autumn_a", ground_ao=0.10),
        finalize_mesh(bm_leaf_c, "AutumnRocks_LeafCoral", "leaf_autumn_c", ground_ao=0.10),
        finalize_mesh(bm_leaf_g, "AutumnRocks_LeafGold", "leaf_autumn_b", ground_ao=0.10),
    ]
    _normalise(objs)
    return objs


# ═════════════════════════════════════════════════════════════════════════════════
# 8. AUTUMN BUSH  (H 0.56-0.60 m for the habitat validator's bush category)
# ═════════════════════════════════════════════════════════════════════════════════

def build_autumn_bush():
    """Plump rounded autumn shrub (~0.60 x 0.52 x 0.58 m): overlapping soft canopy lobes in harvest orange,
    gold and coral, plump leaves fanning around the crown, short dark trunk with root toes and fresh green
    base leaves. Tall enough for the `bush` category (0.50-1.60 m)."""
    bm_orange = bmesh.new()
    bm_gold = bmesh.new()
    bm_coral = bmesh.new()
    bm_green = bmesh.new()
    bm_trunk = bmesh.new()

    # (cx, cy, cz, rx, ry, rz, seed)
    puffs_orange = [
        (0.000, 0.020, 0.285, 0.165, 0.150, 0.150, 1.3),
        (0.120, -0.030, 0.245, 0.122, 0.118, 0.125, 2.6),
        (-0.132, -0.038, 0.235, 0.122, 0.118, 0.118, 3.9),
        (0.035, -0.105, 0.190, 0.125, 0.105, 0.100, 5.1),
        (0.060, -0.158, 0.140, 0.100, 0.090, 0.080, 6.4),
    ]
    puffs_gold = [
        (0.045, 0.040, 0.405, 0.122, 0.118, 0.125, 7.2),
        (0.144, 0.070, 0.335, 0.108, 0.106, 0.112, 8.5),
        (-0.055, 0.118, 0.330, 0.120, 0.108, 0.112, 9.7),
        (0.008, 0.010, 0.492, 0.090, 0.086, 0.085, 10.9),
    ]
    puffs_coral = [
        (-0.100, 0.080, 0.175, 0.130, 0.118, 0.105, 12.1),
        (0.108, 0.095, 0.180, 0.128, 0.115, 0.100, 13.4),
        (0.000, 0.030, 0.135, 0.195, 0.165, 0.095, 14.6),
        (-0.172, -0.020, 0.165, 0.086, 0.096, 0.088, 15.8),
        (0.180, -0.020, 0.160, 0.086, 0.094, 0.086, 16.9),
        (-0.040, 0.158, 0.230, 0.112, 0.098, 0.095, 18.1),
        (-0.095, -0.125, 0.130, 0.100, 0.085, 0.078, 19.3),
    ]
    for (cx, cy, cz, rx, ry, rz, seed) in puffs_orange:
        make_blob(bm_orange, (cx, cy, cz), (rx, ry, rz), segs=18, rings=12, lump_amp=0.075, lump_seed=seed)
    for (cx, cy, cz, rx, ry, rz, seed) in puffs_gold:
        make_blob(bm_gold, (cx, cy, cz), (rx, ry, rz), segs=18, rings=12, lump_amp=0.075, lump_seed=seed)
    for (cx, cy, cz, rx, ry, rz, seed) in puffs_coral:
        if rx > 0.17:
            make_blob(bm_coral, (cx, cy, cz), (rx, ry, rz), segs=22, rings=13, lump_amp=0.065, lump_seed=seed)
        else:
            make_blob(bm_coral, (cx, cy, cz), (rx, ry, rz), segs=18, rings=12, lump_amp=0.075, lump_seed=seed)

    # ---- plump leaves arching up and out over the canopy surface (same material per colour group).
    # Bases sit just inside the outer lobes with the blades pitched steeply (0.40-0.68 rad): each leaf reads as a
    # full plump blade lying over the canopy, while tips stop at ~+/-0.31 m so the shrub stays ~0.61 m wide.
    # orange: big front-top leaf, right, left, upper-left crown
    add_plump_leaf(bm_orange, (0.030, -0.115, 0.285), yaw=3.00, length=0.165, width=0.105, thickness=0.040, pitch=0.68, roll=0.06, point=0.38, base_frac=0.30)
    add_plump_leaf(bm_orange, (0.215, -0.030, 0.255), yaw=-1.28, length=0.150, width=0.095, thickness=0.038, pitch=0.62, roll=0.10, point=0.36, base_frac=0.32)
    add_plump_leaf(bm_orange, (-0.212, -0.028, 0.246), yaw=1.32, length=0.150, width=0.092, thickness=0.038, pitch=0.62, roll=-0.08, point=0.36, base_frac=0.32)
    add_plump_leaf(bm_orange, (-0.060, 0.050, 0.410), yaw=0.75, length=0.130, width=0.086, thickness=0.036, pitch=0.66, roll=0.08, point=0.34, base_frac=0.32)
    # gold: crown top leaf, right-back crown, back-top crown, front-left crown
    add_plump_leaf(bm_gold, (0.012, 0.020, 0.528), yaw=-0.60, length=0.125, width=0.090, thickness=0.036, pitch=0.55, roll=-0.06, point=0.36, base_frac=0.30)
    add_plump_leaf(bm_gold, (0.196, 0.060, 0.326), yaw=-0.62, length=0.135, width=0.088, thickness=0.034, pitch=0.62, roll=0.10, point=0.34, base_frac=0.32)
    add_plump_leaf(bm_gold, (-0.025, 0.132, 0.365), yaw=0.24, length=0.125, width=0.086, thickness=0.034, pitch=0.56, roll=0.08, point=0.34, base_frac=0.32)
    add_plump_leaf(bm_gold, (-0.058, -0.095, 0.335), yaw=2.55, length=0.135, width=0.086, thickness=0.034, pitch=0.60, roll=-0.08, point=0.34, base_frac=0.32)
    # coral: left skirt, right-front skirt, back-left, right-back
    add_plump_leaf(bm_coral, (-0.196, -0.048, 0.188), yaw=2.02, length=0.132, width=0.090, thickness=0.036, pitch=0.42, roll=0.08, point=0.34, base_frac=0.32)
    add_plump_leaf(bm_coral, (0.172, -0.080, 0.168), yaw=-2.25, length=0.140, width=0.090, thickness=0.036, pitch=0.40, roll=-0.08, point=0.34, base_frac=0.32)
    add_plump_leaf(bm_coral, (-0.130, 0.112, 0.205), yaw=0.72, length=0.130, width=0.088, thickness=0.034, pitch=0.46, roll=0.08, point=0.34, base_frac=0.32)
    add_plump_leaf(bm_coral, (0.150, 0.082, 0.215), yaw=-0.32, length=0.125, width=0.085, thickness=0.034, pitch=0.44, roll=-0.08, point=0.32, base_frac=0.32)

    # ---- short dark trunk, root toes and one side stub peeking under the canopy
    make_swept_tube(bm_trunk, [Vector((0.000, 0.030, 0.043)), Vector((0.004, 0.026, 0.090)), Vector((0.000, 0.020, 0.150)),
                                Vector((0.000, 0.020, 0.212))], [0.050, 0.044, 0.036, 0.030], radial_segs=14, cap_rings=3)
    make_blob(bm_trunk, (-0.064, 0.020, 0.024), (0.056, 0.045, 0.026), rot=(0.0, 0.0, 0.42), segs=16, rings=9, lump_amp=0.06, lump_seed=2.2)
    make_blob(bm_trunk, (0.058, 0.016, 0.024), (0.054, 0.043, 0.025), rot=(0.0, 0.0, -0.42), segs=16, rings=9, lump_amp=0.06, lump_seed=3.8)
    make_swept_tube(bm_trunk, [Vector((0.020, 0.030, 0.100)), Vector((0.046, 0.038, 0.145)), Vector((0.078, 0.046, 0.198))],
                    [0.024, 0.020, 0.014], radial_segs=10, cap_rings=2)

    # ---- fresh green leaf accents fanning out in front of the trunk foot
    add_plump_leaf(bm_green, (-0.020, -0.085, 0.022), yaw=-2.05, length=0.135, width=0.078, thickness=0.032, pitch=0.38, roll=0.06, point=0.28, base_frac=0.28, ground_clear=0.0)
    add_plump_leaf(bm_green, (0.030, -0.085, 0.022), yaw=2.65, length=0.130, width=0.076, thickness=0.032, pitch=0.36, roll=-0.06, point=0.28, base_frac=0.28, ground_clear=0.0)
    add_plump_leaf(bm_green, (0.075, -0.060, 0.022), yaw=-2.55, length=0.115, width=0.070, thickness=0.030, pitch=0.34, roll=0.06, point=0.25, base_frac=0.28, ground_clear=0.0)
    add_plump_leaf(bm_green, (-0.060, -0.070, 0.022), yaw=2.95, length=0.110, width=0.066, thickness=0.028, pitch=0.38, roll=-0.06, point=0.25, base_frac=0.28, ground_clear=0.0)

    objs = [
        finalize_mesh(bm_orange, "AutumnBush_OrangeLobesAndLeaves", "leaf_autumn_a", ground_ao=0.26, down_ao=0.22),
        finalize_mesh(bm_gold, "AutumnBush_GoldLobesAndLeaves", "leaf_autumn_b", ground_ao=0.24, down_ao=0.22),
        finalize_mesh(bm_coral, "AutumnBush_CoralLobesAndLeaves", "leaf_autumn_c", ground_ao=0.28, down_ao=0.22),
        finalize_mesh(bm_green, "AutumnBush_GreenBaseLeaves", "leaf_a", ground_ao=0.24),
        finalize_mesh(bm_trunk, "AutumnBush_TrunkAndRoots", "bark_dark", ground_ao=0.34, down_ao=0.22),
    ]
    _normalise(objs)
    return objs


# ═════════════════════════════════════════════════════════════════════════════════
# 9. AUTUMN LEAF PILE
# ═════════════════════════════════════════════════════════════════════════════════

def build_autumn_leaf_pile():
    """Flat passable ground dressing: ten rounded stylised autumn leaves (plump ovals, soft-pointed blades
    and 3-lobed oak/maple shapes) in orange, gold and coral, overlapping into a low scattered pile."""
    bm_a = bmesh.new()
    bm_b = bmesh.new()
    bm_c = bmesh.new()

    # ---- base layer: big plump ovals + outer ring leaves resting on the ground
    # orange oval front-left
    add_plump_leaf(bm_a, (-0.030, -0.028, 0.010), yaw=2.45, length=0.185, width=0.118, thickness=0.022, pitch=0.06, roll=0.06, base_frac=0.40, segs=18, rings=10, ground_clear=0.001)
    # gold oval front-right
    add_plump_leaf(bm_b, (0.045, -0.022, 0.010), yaw=-2.55, length=0.180, width=0.115, thickness=0.022, pitch=0.05, roll=-0.06, base_frac=0.40, segs=18, rings=10, ground_clear=0.001)
    # coral oval back-right
    add_plump_leaf(bm_c, (0.055, 0.050, 0.010), yaw=0.45, length=0.175, width=0.108, thickness=0.021, pitch=0.06, roll=0.05, base_frac=0.40, segs=18, rings=10, ground_clear=0.001)
    # gold oval outer-left
    add_plump_leaf(bm_b, (-0.165, 0.030, 0.010), yaw=1.85, length=0.155, width=0.096, thickness=0.019, pitch=0.06, roll=0.04, base_frac=0.35, segs=16, rings=9, ground_clear=0.001)
    # coral oval outer-right
    add_plump_leaf(bm_c, (0.170, -0.025, 0.010), yaw=-1.80, length=0.160, width=0.098, thickness=0.019, pitch=0.06, roll=-0.04, base_frac=0.35, segs=16, rings=9, ground_clear=0.001)
    # orange soft-pointed blade front-centre
    add_plump_leaf(bm_a, (-0.010, -0.100, 0.011), yaw=3.05, length=0.120, width=0.082, thickness=0.022, pitch=0.08, roll=0.04, point=0.30, base_frac=0.22, ground_clear=0.0)

    # ---- mid layer: lobed leaves fanning over the cluster
    # orange 3-lobed oak leaf pointing back
    make_lobed_leaf(bm_a, (0.000, 0.098, 0.013), 0.128, 0.118, 0.025, yaw=-0.20, pitch=0.10, bend=0.22, fold=0.16, steps=17, lobes=3, depth=0.46, radial=10, tip_pow=0.52)
    # coral 3-lobed leaf on top, pointing back-left
    make_lobed_leaf(bm_c, (-0.028, -0.032, 0.026), 0.155, 0.125, 0.026, yaw=1.05, pitch=0.13, bend=0.22, fold=0.16, steps=18, lobes=3, depth=0.46, radial=10, tip_pow=0.52)
    # gold 3-lobed leaf on top, pointing right-back
    make_lobed_leaf(bm_b, (0.044, -0.018, 0.024), 0.150, 0.122, 0.025, yaw=-1.15, pitch=0.12, bend=0.22, fold=0.16, steps=18, lobes=3, depth=0.46, radial=10, tip_pow=0.52)

    # ---- top accent: gold oval resting across the middle of the pile (keeps the pile low, H ~0.055)
    add_plump_leaf(bm_b, (-0.010, -0.012, 0.030), yaw=0.95, length=0.160, width=0.104, thickness=0.022, pitch=0.10, roll=0.10, base_frac=0.42, segs=18, rings=10)
    # small orange accent tucked at the front-right of the upper layer
    add_plump_leaf(bm_a, (0.035, -0.070, 0.024), yaw=-2.85, length=0.105, width=0.070, thickness=0.022, pitch=0.10, roll=-0.08, point=0.26, base_frac=0.24)

    objs = [
        finalize_mesh(bm_a, "LeafPile_OrangeLeaves", "leaf_autumn_a", ground_ao=0.24, down_ao=0.22),
        finalize_mesh(bm_b, "LeafPile_GoldLeaves", "leaf_autumn_b", ground_ao=0.24, down_ao=0.22),
        finalize_mesh(bm_c, "LeafPile_CoralLeaves", "leaf_autumn_c", ground_ao=0.24, down_ao=0.22),
    ]
    _normalise(objs)
    return objs


# ═════════════════════════════════════════════════════════════════════════════════
# 10. CATTAIL REEDS  (materials strictly: reed, reed_head, leaf_a)
# ═════════════════════════════════════════════════════════════════════════════════

def build_cattail_reeds():
    """Soft pond-rim cattail clump (~0.42 x 0.38 x 0.62 m): six slender curved reed blades (4 `reed` +
    2 `leaf_a`), a short leafy base sheaf, three plump brown cattail heads on thin curved stalks with tiny
    spike tips. Uses ONLY the sway materials reed / reed_head / leaf_a."""
    bm_reed = bmesh.new()
    bm_green = bmesh.new()
    bm_head = bmesh.new()

    # ---- six tall slender blades (make_sculpted_leaf: base -> tip arcs gently outward)
    # (bm, base, yaw, pitch, length, width, thickness, bend, steps)
    # Tall blades stand on a small ring around the crown and lean radially outward (low bend), so they fan
    # apart like a fountain and never share a near-parallel overlapping surface (z-fight-free by construction).
    blades = [
        (bm_reed, (-0.032, 0.004, 0.026), 1.42, 1.30, 0.60, 0.058, 0.024, 0.16, 13),    # tall left, top ~0.59
        (bm_reed, (0.034, 0.004, 0.026), -1.40, 1.32, 0.61, 0.060, 0.024, 0.18, 13),    # tall right, top ~0.60
        (bm_reed, (0.006, 0.038, 0.026), 0.06, 1.36, 0.54, 0.056, 0.022, 0.14, 12),     # back, top ~0.55
        (bm_reed, (0.004, -0.036, 0.026), 3.18, 1.38, 0.50, 0.054, 0.022, 0.16, 12),    # front, top ~0.51
        (bm_green, (-0.026, -0.024, 0.024), 1.98, 1.24, 0.42, 0.052, 0.022, 0.26, 12),  # green left-front, top ~0.42
        (bm_green, (0.028, -0.022, 0.024), -1.96, 1.25, 0.42, 0.050, 0.021, 0.26, 12),  # green right-front, top ~0.43
    ]
    for bm, base, yaw, pitch, length, width, thick, bend, steps in blades:
        make_sculpted_leaf(bm, base, length, width, thick, yaw=yaw, pitch=pitch, bend=bend, fold=0.16, steps=steps)

    # ---- short arching base sheaf wrapping the clump foot (keeps the base lush and islands connected)
    # Yaws deliberately sit between the tall-blade yaws (1.50, -1.38, 0.18, 3.30 / 1.95, -1.92)
    # so short sheaf blades cross the tall ones obliquely and never share a near-coplanar surface.
    tuft = [
        (bm_reed, (-0.022, -0.024, 0.014), 2.30, 0.76, 0.150, 0.048, 0.023, 0.42, 9),
        (bm_green, (0.024, -0.022, 0.014), -2.60, 0.74, 0.140, 0.045, 0.022, 0.42, 9),
        (bm_reed, (0.004, 0.020, 0.014), 0.85, 0.82, 0.150, 0.046, 0.023, 0.40, 9),
        (bm_reed, (-0.034, 0.004, 0.014), 2.86, 0.72, 0.126, 0.042, 0.021, 0.44, 8),
        (bm_green, (0.034, 0.004, 0.014), 2.64, 0.72, 0.122, 0.041, 0.021, 0.44, 8),
    ]
    for bm, base, yaw, pitch, length, width, thick, bend, steps in tuft:
        make_sculpted_leaf(bm, base, length, width, thick, yaw=yaw, pitch=pitch, bend=bend, fold=0.18, steps=steps)

    # ---- cattail heads: plump brown capsules on thin curved stalks, each with a tiny spike tip
    # (center, axis, length, max_radius, stem points, spike length)
    heads = [
        dict(center=(-0.040, 0.024, 0.512), axis=(-0.14, 0.06, 1.0), L=0.125, R=0.0255,
             stem=[(-0.008, 0.008, 0.012), (-0.014, 0.012, 0.130), (-0.024, 0.017, 0.265), (-0.031, 0.020, 0.390), (-0.034, 0.021, 0.462)], spike=0.050),
        dict(center=(0.076, 0.014, 0.435), axis=(0.20, 0.05, 0.978), L=0.114, R=0.0235,
             stem=[(0.010, -0.004, 0.012), (0.020, 0.000, 0.120), (0.040, 0.006, 0.240), (0.058, 0.010, 0.340), (0.064, 0.011, 0.392)], spike=0.042),
        dict(center=(-0.063, -0.003, 0.362), axis=(-0.24, 0.04, 0.970), L=0.098, R=0.0205,
             stem=[(-0.016, -0.012, 0.012), (-0.024, -0.012, 0.100), (-0.040, -0.010, 0.200), (-0.050, -0.007, 0.275), (-0.052, -0.005, 0.324)], spike=0.038),
    ]
    for h in heads:
        axis = Vector(h["axis"]).normalized()
        c = Vector(h["center"])
        L, R = h["L"], h["R"]
        stations = [-0.50, -0.36, -0.13, 0.13, 0.36, 0.50]
        rr = [0.36 * R, 0.82 * R, 1.00 * R, 1.00 * R, 0.82 * R, 0.38 * R]
        pts = [c + axis * (t * L) for t in stations]
        make_swept_tube(bm_head, pts, rr, radial_segs=14, cap_rings=3)
        # thin curved stalk from the ground to inside the head base
        sp = [Vector(p) for p in h["stem"]]
        make_swept_tube(bm_reed, sp, [0.0080, 0.0072, 0.0066, 0.0060, 0.0056], radial_segs=9, cap_rings=2)
        # tiny spike continuing out of the head top
        top = c + axis * (0.50 * L)
        side = Vector((axis.z, 0.0, -axis.x))  # horizontal-ish perpendicular so tip hooks softly
        side = Vector((-axis.y, axis.x, 0.0)).normalized()
        spike_pts = [top - axis * 0.012, top + axis * (0.35 * h["spike"]) + side * 0.004,
                     top + axis * (0.72 * h["spike"]) + side * 0.009, top + axis * h["spike"] + side * 0.016]
        make_swept_tube(bm_reed, spike_pts, [0.0068, 0.0056, 0.0040, 0.0024], radial_segs=8, cap_rings=2)

    objs = [
        finalize_mesh(bm_reed, "CattailReeds_GreenBladesAndStalks", "reed", ground_ao=0.24, down_ao=0.22),
        finalize_mesh(bm_green, "CattailReeds_FreshGreenBlades", "leaf_a", ground_ao=0.24, down_ao=0.22),
        finalize_mesh(bm_head, "CattailReeds_Heads", "reed_head", ground_ao=0.18),
    ]
    _normalise(objs)
    return objs


ASSETS = {
    "pumpkin_patch": build_pumpkin_patch,
    "rustic_fence": build_rustic_fence,
    "tree_stump": build_tree_stump,
    "fallen_branch": build_fallen_branch,
    "woodland_mushrooms": build_woodland_mushrooms,
    "acorn_forage": build_acorn_forage,
    "autumn_rocks": build_autumn_rocks,
    "autumn_bush": build_autumn_bush,
    "autumn_leaf_pile": build_autumn_leaf_pile,
    "cattail_reeds": build_cattail_reeds,
}


# ═════════════════════════════════════════════════════════════════════════════════
# MAIN
# ═════════════════════════════════════════════════════════════════════════════════

VIEWS = ["front", "right", "back", "left", "top", "three_quarter"]
REPORT_FULL = "blender-build-report.props.json"
REPORT_DEV = "blender-build-report.props.dev.json"


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    root = os.getcwd()
    only = None
    skip_review = False
    i = 0
    while i < len(argv):
        a = argv[i]
        if a == "--root" and i + 1 < len(argv):
            root = argv[i + 1]
            i += 2
            continue
        if a == "--only" and i + 1 < len(argv):
            only = [s.strip() for s in argv[i + 1].split(",") if s.strip()]
            i += 2
            continue
        if a == "--skip-review":
            skip_review = True
        i += 1
    root = os.path.abspath(root)

    verify_content_materials(root)

    blend_dir = os.path.join(root, "assets", "environment", "autumn")
    glb_dir = os.path.join(root, "public", "assets", "environment", "autumn")
    qa_dir = os.path.join(root, "reports", "autumn-hollow", "blender-qa")
    os.makedirs(blend_dir, exist_ok=True)
    os.makedirs(glb_dir, exist_ok=True)
    os.makedirs(qa_dir, exist_ok=True)

    qa_scripts = os.path.join(root, ".claude", "skills", "blender-asset-qa", "scripts")
    if qa_scripts not in sys.path:
        sys.path.insert(0, qa_scripts)
    import qa_check  # type: ignore

    review_shots = None
    if not skip_review:
        import review_shots  # type: ignore

    summary = {}
    for asset_id, builder in ASSETS.items():
        if only and asset_id not in only:
            continue
        t0 = time.time()
        print(f"[autumn] === building {asset_id} ===", flush=True)
        clear_scene()
        objs = builder()
        bpy.context.view_layer.update()

        names = [ob.name for ob in objs]
        qa_res = run_qa(qa_check, names)

        all_pts = [ob.matrix_world @ v.co for ob in objs for v in ob.data.vertices]
        mins = [min(p[k] for p in all_pts) for k in range(3)]
        maxs = [max(p[k] for p in all_pts) for k in range(3)]
        dims = [round(maxs[k] - mins[k], 4) for k in range(3)]
        exact_tris = sum(len(p.vertices) - 2 for ob in objs for p in ob.data.polygons)

        blend_path = os.path.join(blend_dir, f"{asset_id}.blend")
        glb_path = os.path.join(glb_dir, f"{asset_id}.glb")
        bpy.ops.object.select_all(action="DESELECT")
        for ob in objs:
            ob.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        bpy.ops.wm.save_as_mainfile(filepath=blend_path)
        bpy.ops.export_scene.gltf(
            filepath=glb_path,
            export_format="GLB",
            use_selection=True,
            export_yup=True,
            export_apply=True,
            export_normals=True,
            export_texcoords=True,
            export_vertex_color="ACTIVE",
            export_all_vertex_colors=True,
        )

        if review_shots is not None:
            # Review-only lighting: true palette colours (linear diffuse), soft warm-paper backdrop.
            tune_review_colors(objs)
            sc = bpy.context.scene
            try:
                sc.view_settings.view_transform = "Standard"
                sc.view_settings.look = "None"
                sc.view_settings.exposure = 0.42
                sc.view_settings.gamma = 1.0
                sc.display.shading.background_type = "VIEWPORT"
                sc.display.shading.background_color = (0.80, 0.77, 0.72)
            except Exception as exc:  # pragma: no cover
                print("[autumn] review look setup skipped: " + str(exc), flush=True)
            review_shots.run(
                objects=names,
                out=os.path.join(qa_dir, f"{asset_id}-angles.png"),
                views=list(VIEWS),
                mode="material",
                res=512,
            )

        summary[asset_id] = {
            "blend": os.path.relpath(blend_path, root).replace("\\", "/"),
            "glb": os.path.relpath(glb_path, root).replace("\\", "/"),
            "glbBytes": os.path.getsize(glb_path),
            "objects": names,
            "materials": [ob.data.materials[0].name for ob in objs],
            "triangles": exact_tris,
            "boundsM": {"min": [round(x, 4) for x in mins], "max": [round(x, 4) for x in maxs], "dimensions": dims},
            "qaPass": bool(qa_res.get("pass")),
            "qaErrors": qa_res.get("errors", []),
            "qaWarnings": qa_res.get("warnings", []),
            "qaGroundZ": qa_res.get("ground_z"),
            "objectBounds": {ob.name: {"min": [round(min(v.co[k] for v in ob.data.vertices), 4) for k in range(3)],
                                       "max": [round(max(v.co[k] for v in ob.data.vertices), 4) for k in range(3)]}
                             for ob in objs},
            "qaPerObject": {k: {kk: vv.get(kk) for kk in ("tris", "verts", "islands", "duplicate_verts", "ngons",
                                                           "inside_out_islands", "inconsistent_normals_edges")}
                            for k, vv in (qa_res.get("objects") or {}).items()},
        }
        print(f"[autumn] {asset_id}: tris={exact_tris} dims={dims} glb={os.path.getsize(glb_path)}B "
              f"qaPass={summary[asset_id]['qaPass']} errors={len(summary[asset_id]['qaErrors'])} "
              f"warnings={len(summary[asset_id]['qaWarnings'])} ({time.time() - t0:.1f}s)", flush=True)
        for e in summary[asset_id]["qaErrors"]:
            print(f"    ERROR: {e}", flush=True)
        for w in summary[asset_id]["qaWarnings"]:
            print(f"    WARN:  {w}", flush=True)

    report_name = REPORT_FULL if not only else REPORT_DEV
    report_path = os.path.join(qa_dir, report_name)
    with open(report_path, "w", encoding="utf-8") as f:
        json.dump(summary, f, indent=2)
    print("[autumn] report written: " + report_path, flush=True)
    print("@@JSON@@" + json.dumps({k: {"qaPass": v["qaPass"], "errors": v["qaErrors"], "warnings": v["qaWarnings"],
                                         "triangles": v["triangles"], "glbBytes": v["glbBytes"],
                                         "dims": v["boundsM"]["dimensions"]} for k, v in summary.items()}), flush=True)


if __name__ == "__main__":
    main()
