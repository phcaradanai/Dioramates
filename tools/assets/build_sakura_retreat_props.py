"""
Build modular, reusable designer-toy environment assets for Habitat 02: Sakura Retreat
in Blender 5.3 headless mode.

Rules enforced (same standard as Moonbell Springs):
- 1 Blender unit = 1 metre, ground contact at z = 0.000 m, facing -Y (glTF +Z).
- Minimalist Geometric 3D Designer Toy style: soft rounded silhouettes, generous bevels,
  zero sharp low-poly creases, smooth shading, soft baked vertex AO (COLOR_0).
- One material per mesh object; material names match content/materials.json keys verbatim.
- Editable .blend sources written to assets/environment/sakura/<id>.blend.
- Delivery .glb written to public/assets/environment/sakura/<id>.glb.
- Runs blender-asset-qa/scripts/qa_check.py (profile='game', eps=0.001, tol=0.04) per asset
  and renders 6-view Workbench material review sheets with review_shots.py.

Reuses the Moonbell builder helpers by importing tools/assets/build_moonbell_props.py.
Run:
  blender -b --factory-startup -P tools/assets/build_sakura_retreat_props.py -- \
      --root "C:\\Users\\phcar\\Dioramates-worktrees\\sakura-h02"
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
import build_moonbell_props as base  # noqa: E402

# Reused Moonbell helpers (single implementation, extended materials)
clear_scene = base.clear_scene
get_material = base.get_material
make_bmesh_sphere = base.make_bmesh_sphere
make_rounded_box = base.make_rounded_box
make_swept_tube = base.make_swept_tube
make_sculpted_leaf = base.make_sculpted_leaf
make_boulder = base.make_boulder
finalize_mesh = base.finalize_mesh
ground_objects = base.ground_objects
run_qa = base.run_qa

TAU = math.tau


# â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ MATERIALS

def _hex_rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))


# New Sakura Retreat materials (sRGB hex identical to content/palette.json colours).
SAKURA_MAT_HEX = {
    "vermilion_wood": "#D47A6C",
    "vermilion_wood_dark": "#B85F54",
    "roof_slate": "#948E99",
    "roof_slate_dark": "#78727E",
    "roof_coral": "#DC9A84",
    "roof_coral_dark": "#C57D6B",
    "plaster_cream": "#F4E7CE",
    "bamboo_green": "#9CB86A",
    "bamboo_dark": "#76924C",
    "bamboo_leaf": "#B5D181",
    "basin_stone": "#CFC6B5",
    "basin_stone_dark": "#B0A796",
    "zen_sand": "#EFE0BF",
    "zen_sand_dark": "#DCC9A5",
    "koi_white": "#FFF4E8",
    "koi_orange": "#F28B62",
    "koi_dark": "#4A3D3C",
    "basin_water": "#94DCEB",
    # Existing content palette materials that are absent from the Moonbell MAT_COLORS subset
    # (needed so Workbench material review sheets show the real palette colours).
    "leaf_sakura_a": "#F7BBD3",
    "leaf_sakura_b": "#FCD7E6",
    "leaf_sakura_c": "#EE9BBE",
    "petal": "#FF9FBB",
    "lily_pad": "#73C27F",
    "lily_flower": "#FFD0E2",
}
SAKURA_MAT_COLORS = {k: _hex_rgb(v) for k, v in SAKURA_MAT_HEX.items()}
base.MAT_COLORS.update(SAKURA_MAT_COLORS)


# â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ GENERIC GEOMETRY HELPERS

def _merge_tmp(bm, tmp):
    me = bpy.data.meshes.new("_tmp_merge")
    tmp.to_mesh(me)
    tmp.free()
    bm.from_mesh(me)
    bpy.data.meshes.remove(me)


def make_blob(bm, center, radii, rot=(0.0, 0.0, 0.0), segs=14, rings=10, flat_bottom=0.0,
              lump_amp=0.0, lump_seed=1.0, squash_bottom=0.0):
    """Rounded ellipsoid with optional arbitrary rotation matrix / Euler tuple, flat base or soft lumps."""
    tmp = bmesh.new()
    bmesh.ops.create_uvsphere(tmp, u_segments=segs, v_segments=rings, radius=1.0)
    rx, ry, rz = radii
    if isinstance(rot, Matrix):
        rot_m = rot.to_4x4()
    else:
        rot_m = Euler(rot, "XYZ").to_matrix().to_4x4()
    cvec = Vector(center)
    for v in tmp.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        if flat_bottom > 0.0 and z < 0.0:
            z *= 1.0 - flat_bottom * 0.72
        if squash_bottom > 0.0 and z < 0.0:
            z *= 1.0 - squash_bottom
        if lump_amp > 0.0:
            n = (math.sin(x * 3.1 + lump_seed * 1.7) * math.cos(y * 2.9 - lump_seed)
                 + 0.5 * math.sin(z * 4.3 + x * 2.1 + lump_seed * 2.3))
            s = 1.0 + lump_amp * n
            x *= s
            y *= s
            z *= s
        v.co = rot_m @ Vector((x * rx, y * ry, z * rz)) + cvec
    _merge_tmp(bm, tmp)


def make_lathe(bm, center, profile, segs=32, rot_euler=(0.0, 0.0, 0.0)):
    """Revolve a (radius, z) profile around Z. First/last entries with r<=1e-6 become poles (closed solid)."""
    tmp = bmesh.new()
    rows = []
    for r, z in profile:
        if r <= 1e-6:
            rows.append(("pole", tmp.verts.new(Vector((0.0, 0.0, z)))))
        else:
            rows.append(("ring", [tmp.verts.new(Vector((math.cos((i / segs) * TAU) * r,
                                                         math.sin((i / segs) * TAU) * r, z)))
                                  for i in range(segs)]))
    for a, b in zip(rows, rows[1:]):
        if a[0] == "pole" and b[0] == "ring":
            for i in range(segs):
                tmp.faces.new((a[1], b[1][i], b[1][(i + 1) % segs]))
        elif a[0] == "ring" and b[0] == "ring":
            for i in range(segs):
                j = (i + 1) % segs
                tmp.faces.new((a[1][i], b[1][i], b[1][j], a[1][j]))
        elif a[0] == "ring" and b[0] == "pole":
            for i in range(segs):
                tmp.faces.new((a[1][i], b[1], a[1][(i + 1) % segs]))
    bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
    rot_m = Euler(rot_euler, "XYZ").to_matrix().to_4x4()
    cvec = Vector(center)
    for v in tmp.verts:
        v.co = rot_m @ v.co + cvec
    _merge_tmp(bm, tmp)


def make_ring_tube(bm, center, rx, ry, tube_r, major=40, minor=8, z_scale=1.0,
                   wobble=0.0, lobes=3, phase=0.0, rot_euler=(0.0, 0.0, 0.0)):
    """Closed rope/ring torus in the local XY plane (elliptical rx/ry), optionally tilted or gently wobbled."""
    cx, cy, cz = center
    rot_m = Euler(rot_euler, "XYZ").to_matrix()
    tmp = bmesh.new()
    grid = []
    for i in range(major):
        th = (i / major) * TAU
        f = 1.0 + wobble * math.sin(lobes * th + phase)
        px = math.cos(th) * rx * f
        py = math.sin(th) * ry * f
        nx = math.cos(th) / max(rx, 1e-6)
        ny = math.sin(th) / max(ry, 1e-6)
        nl = math.hypot(nx, ny)
        nx, ny = nx / nl, ny / nl
        ring = []
        for j in range(minor):
            ph = (j / minor) * TAU
            rad = tube_r * math.cos(ph)
            zz = tube_r * z_scale * math.sin(ph)
            p = rot_m @ Vector((px + nx * rad, py + ny * rad, zz))
            ring.append(tmp.verts.new(p + Vector((cx, cy, cz))))
        grid.append(ring)
    for i in range(major):
        a = grid[i]
        b = grid[(i + 1) % major]
        for j in range(minor):
            jn = (j + 1) % minor
            tmp.faces.new((a[j], a[jn], b[jn], b[j]))
    bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
    _merge_tmp(bm, tmp)


def _rounded_rect_outline(hx, hy, r, segs_corner):
    pts = []
    corners = [
        (hx - r, -hy + r, -math.pi * 0.5, 0.0),
        (hx - r, hy - r, 0.0, math.pi * 0.5),
        (-hx + r, hy - r, math.pi * 0.5, math.pi),
        (-hx + r, -hy + r, math.pi, 1.5 * math.pi),
    ]
    for cx, cy, a0, a1 in corners:
        for k in range(segs_corner + 1):
            a = a0 + (a1 - a0) * (k / segs_corner)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def make_rounded_slab(bm, cx, cy, half_x, half_y, r_corner, z0, z1, bevel, segs_corner=6,
                      bevel_steps=3, rot_z=0.0):
    """Softly beveled rounded-rectangle slab with flat top/bottom (for plinths, pads, terraces)."""
    b = max(0.0025, min(bevel, (z1 - z0) * 0.48, half_x * 0.45, half_y * 0.45))
    rings_def = []
    for k in range(bevel_steps + 1):
        t = k / bevel_steps
        rings_def.append((b * (1.0 - math.sin(t * math.pi * 0.5)), z0 + b * (1.0 - math.cos(t * math.pi * 0.5))))
    for k in range(bevel_steps + 1):
        t = k / bevel_steps
        rings_def.append((b * (1.0 - math.cos(t * math.pi * 0.5)), z1 - b + b * math.sin(t * math.pi * 0.5)))
    rz = Matrix.Rotation(rot_z, 3, "Z")
    tmp = bmesh.new()

    def tp(x, y, z):
        p = rz @ Vector((x, y, 0.0))
        return Vector((cx + p.x, cy + p.y, z))

    rings = []
    for d, z in rings_def:
        hx = half_x - d
        hy = half_y - d
        r = max(0.0015, min(r_corner - d, hx * 0.999, hy * 0.999))
        pts = _rounded_rect_outline(hx, hy, r, segs_corner)
        rings.append([tmp.verts.new(tp(px, py, z)) for px, py in pts])
    cb = tmp.verts.new(tp(0.0, 0.0, z0))
    ct = tmp.verts.new(tp(0.0, 0.0, z1))
    n = len(rings[0])
    for i in range(n):
        j = (i + 1) % n
        tmp.faces.new((cb, rings[0][j], rings[0][i]))
    for a, b2 in zip(rings, rings[1:]):
        for i in range(n):
            j = (i + 1) % n
            tmp.faces.new((a[i], a[j], b2[j], b2[i]))
    for i in range(n):
        j = (i + 1) % n
        tmp.faces.new((ct, rings[-1][i], rings[-1][j]))
    bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
    _merge_tmp(bm, tmp)


def frame_from_normal(normal, up_hint=(0.0, 0.0, 1.0)):
    """Right-handed 3x3 frame (u, v, n) around a normal; n faces outward."""
    n = Vector(normal).normalized()
    ref = Vector(up_hint)
    if abs(n.dot(ref)) > 0.96:
        ref = Vector((0.0, 1.0, 0.0))
        if abs(n.dot(ref)) > 0.96:
            ref = Vector((1.0, 0.0, 0.0))
    u = n.cross(ref).normalized()
    v = n.cross(u).normalized()
    return Matrix(((u.x, v.x, n.x), (u.y, v.y, n.y), (u.z, v.z, n.z)))


def make_flower(bm_petal, bm_center, pos, normal, size=0.115, petals=5, tilt=0.34,
                rotate=0.0, petal_thick=0.014, center_bulge=0.013):
    """Plump 5-petal designer-toy blossom with a golden centre dot, facing `normal`."""
    R = frame_from_normal(normal)
    pos = Vector(pos)
    n = Vector(normal).normalized()
    petal_len = size * 0.335
    petal_w = size * 0.205
    ring_r = size * 0.305
    for k in range(petals):
        a = rotate + (k / petals) * TAU
        # local rotation: petal radial (local +X) -> angle a in flower plane, cupped toward normal.
        # Small per-petal twist/height jitter avoids any two petals becoming tangent-coplanar.
        twist = (((k * 37) % 5) - 2) * 0.085
        rot_local = Matrix.Rotation(a, 3, "Z") @ Matrix.Rotation(-tilt - 0.05 * (k % 2), 3, "Y") @ Matrix.Rotation(twist, 3, "X")
        rot_world = R @ rot_local
        c_local = Vector((math.cos(a) * ring_r, math.sin(a) * ring_r, size * 0.042 + size * 0.035 * (1 if k % 2 == 0 else -0.55)))
        make_blob(bm_petal, pos + R @ c_local, (petal_len, petal_w, petal_thick), rot=rot_world, segs=10, rings=6)
    c_pos = pos + n * (size * 0.125)
    make_blob(bm_center, c_pos, (size * 0.225, size * 0.225, size * 0.175), rot=R, segs=12, rings=8)


def flower_on_puff(bm_petal, bm_center, puff, direction, size=0.11, inset=0.010, rotate=0.0):
    """Place a blossom on an ellipsoid puff facing out along `direction`; returns (pos, normal)."""
    c, r = puff
    n = Vector(direction).normalized()
    surf = Vector(c) + Vector((n.x * r[0], n.y * r[1], n.z * r[2]))
    normal = Vector((n.x / r[0], n.y / r[1], n.z / r[2])).normalized()
    pos = surf - normal * inset
    make_flower(bm_petal, bm_center, pos, normal, size=size, rotate=rotate)
    return pos, normal


def _pagoda_extents(t, P):
    e = (1.0 - t) ** 1.35
    return (P["hx_top"] + (P["hx_eave"] - P["hx_top"]) * e,
            P["hy_top"] + (P["hy_eave"] - P["hy_top"]) * e)


def _superellipse(theta, hx, hy, p):
    ct, st = math.cos(theta), math.sin(theta)
    sx = math.copysign(abs(ct) ** (2.0 / p), ct)
    sy = math.copysign(abs(st) ** (2.0 / p), st)
    return sx * hx, sy * hy


def _corner_factor(theta):
    return abs(math.sin(2.0 * theta)) ** 3.0


def pagoda_outer_pt(theta, t, P):
    """Point on the outer roof surface; t=0 at the rolled eave edge, t=1 at the crown ring."""
    hx, hy = _pagoda_extents(t, P)
    px, py = _superellipse(theta, hx, hy, P["power"])
    c = _corner_factor(theta)
    z = (P["z_rim"] + P["lip_h"] + (P["z_top"] - P["z_rim"] - P["lip_h"]) * t
         + P["corner_lift"] * c * (1.0 - t) ** 2.2)
    return Vector((px, py, z))


def make_pagoda_roof(bm, cx, cy, P, segs=48):
    """Closed thick curved pagoda/hip roof shell with bulging rolled eave and upturned corners."""
    tmp = bmesh.new()
    hx_rim = P["hx_eave"] - P["bulge"]
    hy_rim = P["hy_eave"] - P["bulge"]
    z_rim = P["z_rim"]
    z_bc = z_rim + P["under_rise"]
    p = P["power"]
    rows = [("pole", tmp.verts.new(Vector((cx, cy, z_bc))))]

    def ring_from(pts):
        return ("ring", [tmp.verts.new(Vector((cx + x, cy + y, z))) for x, y, z in pts])

    for s in P.get("under_samples", (0.42, 0.66, 0.84, 0.95)):
        pts = []
        for i in range(segs):
            th = (i / segs) * TAU
            px, py = _superellipse(th, hx_rim * s, hy_rim * s, p)
            c = _corner_factor(th)
            z = z_rim + P["under_rise"] * (1.0 - s ** 1.8) + P["corner_lift"] * c * (s ** 2.4)
            pts.append((px, py, z))
        rows.append(ring_from(pts))
    pts = []
    for i in range(segs):
        th = (i / segs) * TAU
        px, py = _superellipse(th, hx_rim, hy_rim, p)
        pts.append((px, py, z_rim + P["corner_lift"] * _corner_factor(th)))
    rows.append(ring_from(pts))
    outer_rings = P.get("outer_rings", 9)
    for k in range(outer_rings):
        t = k / (outer_rings - 1)
        pts = []
        for i in range(segs):
            q = pagoda_outer_pt((i / segs) * TAU, t, P)
            pts.append((q.x, q.y, q.z))
        rows.append(ring_from(pts))
    rows.append(("pole", tmp.verts.new(Vector((cx, cy, P["z_top"] + P.get("top_cap", 0.02))))))
    for a, b in zip(rows, rows[1:]):
        if a[0] == "pole" and b[0] == "ring":
            for i in range(segs):
                tmp.faces.new((a[1], b[1][i], b[1][(i + 1) % segs]))
        elif a[0] == "ring" and b[0] == "ring":
            for i in range(segs):
                j = (i + 1) % segs
                tmp.faces.new((a[1][i], b[1][i], b[1][j], a[1][j]))
        elif a[0] == "ring" and b[0] == "pole":
            for i in range(segs):
                tmp.faces.new((a[1][i], b[1], a[1][(i + 1) % segs]))
    bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
    _merge_tmp(bm, tmp)


def pagoda_rib_points(cx, cy, P, theta, ts, z_offset=0.006, radial_pad=0.0):
    pts = []
    for t in ts:
        q = pagoda_outer_pt(theta, t, P)
        r = Vector((q.x, q.y, 0.0))
        if r.length > 1e-6:
            r.normalize()
        pts.append((cx + q.x + r.x * radial_pad, cy + q.y + r.y * radial_pad, q.z + z_offset))
    return pts


def make_torus_node(bm, center, radius, tube_r=0.010, z_scale=1.35, major=20, minor=7, rot_euler=(0.0, 0.0, 0.0)):
    make_ring_tube(bm, center, radius, radius, tube_r, major=major, minor=minor, z_scale=z_scale, rot_euler=rot_euler)


def _axis_euler(tangent):
    return tuple(Vector(tangent).normalized().to_track_quat("Z", "Y").to_euler())


# â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ SAKURA REUSABLE PART HELPERS

def make_puff(bm, center, radii, seed=1.0, amp=0.07, segs=18, rings=12, flat_bottom=0.0):
    """Plump pastel blossom canopy puff with soft clay lumps."""
    make_blob(bm, center, radii, segs=segs, rings=rings, flat_bottom=flat_bottom, lump_amp=amp, lump_seed=seed)


def make_sage_leaf(bm, base_pos, yaw, pitch, length, width=0.07, thickness=0.024, bend=0.30):
    make_sculpted_leaf(bm, base_pos, length, width, thickness, yaw=yaw, pitch=pitch, bend=bend)


def make_bamboo_stalk(bm_green, bm_dark, base_xy, top_xy, height, r0, r1, node_fracs,
                      bow=(0.0, 0.0), radial=12, ring_tube=0.0095, ring_scale=1.0, dark=True):
    """Segmented bamboo cane: gently leaning tapered swept tube + raised dark node rings."""
    bx, by = base_xy
    tx, ty = top_xy
    # swept-tube end caps extend 0.85*r beyond the first/last station: keep bottom on z=0 and tip at `height`
    z0 = 0.85 * r0
    z1 = height - 0.85 * r1

    def pos(t):
        k = math.sin(math.pi * t)
        return Vector((bx + (tx - bx) * t + bow[0] * k, by + (ty - by) * t + bow[1] * k, z0 + (z1 - z0) * t))

    pts = [pos(i / 8.0) for i in range(9)]
    rads = [r0 + (r1 - r0) * (i / 8.0) for i in range(9)]
    make_swept_tube(bm_green, pts, rads, radial_segs=radial, cap_rings=3)
    if dark:
        for f in node_fracs:
            c = pos(f)
            r = r0 + (r1 - r0) * f
            make_torus_node(bm_dark, c, r + 0.0025, tube_r=ring_tube * ring_scale, z_scale=1.3)
    return pos, (lambda t: r0 + (r1 - r0) * t)


def add_bamboo_leaf_cluster(bm_twig, bm_leaf, node_pos, specs, twig_len=0.045, twig_rise=0.035, thickness=0.030, bend=0.46):
    """Fan of plump sculpted bamboo leaves on short twigs springing from one node.
    specs: (yaw, pitch, length, width, light) where light=True -> bamboo_leaf, False -> bamboo_green leaves."""
    node = Vector(node_pos)
    for k, (ya, pitch, length, width, light) in enumerate(specs):
        d = Vector((-math.sin(ya), math.cos(ya), 0.0))
        # stagger twig roots/radii slightly per leaf so sibling twigs never share coincident surfaces at the node
        r_b = 0.0104 - 0.0007 * (k % 3)
        root = node + d * (0.009 + 0.0032 * k) + Vector((0.0, 0.0, 0.0025 * ((k * 3) % 4)))
        leaf_base = node + d * (twig_len + 0.004 * k) + Vector((0.0, 0.0, twig_rise + 0.003 * (k % 3)))
        p1 = root.lerp(leaf_base, 0.46) + Vector((0.0, 0.0, 0.006))
        make_swept_tube(bm_twig, [root, p1, leaf_base + d * 0.004], [r_b, r_b * 0.86, r_b * 0.68], radial_segs=8, cap_rings=2)
        make_sculpted_leaf(bm_leaf if light else bm_twig, leaf_base + d * 0.006, length, width, thickness,
                           yaw=ya, pitch=pitch, bend=bend, fold=0.22)


def koi_station_tangent(spine, i):
    if i == 0:
        d = spine[1] - spine[0]
    elif i == len(spine) - 1:
        d = spine[-1] - spine[-2]
    else:
        d = spine[i + 1] - spine[i - 1]
    d.z = 0.0
    return d.normalized()


def make_koi(bm_white, bm_orange, bm_dark, origin, yaw, scale=1.0, z_plane=0.046):
    """
    Plump designer-toy koi in a gentle swimming arc (local nose toward -X, tail curling +Y).
    Returns list of world-space (spine_point, radius) for ripple/wake arcs.
    """
    ox, oy = origin
    Rz = Matrix.Rotation(yaw, 3, "Z")

    def xf(p):
        p = Vector(p) * scale
        p = Rz @ p
        return Vector((ox + p.x, oy + p.y, p.z))

    # Local spine (x, y, z) nose -> tail root with plump radius profile
    local = [
        (-0.205, 0.022, 0.004, 0.038),
        (-0.168, 0.014, 0.002, 0.058),
        (-0.118, 0.004, 0.000, 0.070),
        (-0.058, -0.003, 0.000, 0.072),
        (0.004, -0.003, 0.000, 0.070),
        (0.062, 0.002, 0.001, 0.062),
        (0.112, 0.014, 0.002, 0.050),
        (0.152, 0.034, 0.004, 0.036),
        (0.184, 0.060, 0.006, 0.025),
        (0.208, 0.090, 0.008, 0.016),
    ]
    pts = []
    rads = []
    for (x, y, dz, r) in local:
        pts.append(xf((x, y, z_plane + dz)))
        rads.append(r * scale)
    make_swept_tube(bm_white, pts, rads, radial_segs=16, cap_rings=3, cross_scale=(1.0, 0.64))

    # World-space spine (for orange patches / fins / ripples)
    w_spine = [p.copy() for p in pts]

    def at(i):
        return w_spine[i]

    def local_rot(yaw_local=0.0, pitch=0.0, roll=0.0):
        return Rz @ Euler((roll, pitch, yaw_local), "XYZ").to_matrix()

    # Orange-red clay patches hugging the back: head cap, mid saddle, small rump spot
    vert_scale = 0.64
    patches = [
        # (station, lateral local y, along radius, across radius, up radius, top offset factor)
        (1, 0.006, 0.060, 0.052, 0.027, 0.58),
        (4, 0.002, 0.060, 0.052, 0.024, 0.60),
        (7, 0.010, 0.040, 0.034, 0.020, 0.56),
    ]
    for (si, ly, ra, rc, rz, tof) in patches:
        c = at(si)
        rad = rads[si]
        center = Vector((c.x, c.y, z_plane * 1.0 + (c.z - z_plane * 1.0))) + Vector((0.0, 0.0, 0.0))
        # sit on the back surface: center slightly below the top of the body for a soft inlaid patch
        center = Vector((c.x, c.y, z_plane + rad * vert_scale * tof))
        tan = koi_station_tangent(w_spine, si)
        yaw_c = math.atan2(tan.y, tan.x)
        make_blob(bm_orange, center, (ra * scale, rc * scale, rz * scale),
                  rot=Rz @ Matrix.Rotation(yaw_c, 3, "Z"), segs=14, rings=10)

    # Rounded forked tail: three plump flat lobes fanning from the tail root
    root = at(len(local) - 1)
    tan = koi_station_tangent(w_spine, len(local) - 1)
    base_ang = math.atan2(tan.y, tan.x)
    for (dang, length, rmax, zl) in ((0.0, 0.072, 0.050, 0.004), (0.46, 0.086, 0.052, -0.004), (-0.46, 0.086, 0.052, -0.004)):
        ang = base_ang + dang
        d = Vector((math.cos(ang), math.sin(ang), 0.0))
        side = Vector((-d.y, d.x, 0.0))
        root_i = root + d * (0.006 * scale) + side * (dang * 0.045 * scale) + Vector((0, 0, zl * scale))
        tp = []
        tr = []
        for k, (f, rr) in enumerate(((0.0, rmax * 0.42), (0.30, rmax * 0.92), (0.62, rmax), (0.88, rmax * 0.72), (1.0, rmax * 0.30))):
            p = root_i + d * (length * scale * f)
            p.z = z_plane + (0.012 + 0.010 * math.sin(f * math.pi)) * scale + zl * scale
            tp.append(p)
            tr.append(rr * scale)
        make_swept_tube(bm_orange, tp, tr, radial_segs=12, cap_rings=2, cross_scale=(1.0, 0.36))

    # Two plump pectoral fins behind the head, lying in the water plane
    for sgn in (-1.0, 1.0):
        i_fin = 2
        c = at(i_fin)
        tan_f = koi_station_tangent(w_spine, i_fin)
        side = Vector((-tan_f.y, tan_f.x, 0.0)) * sgn
        p0 = Vector((c.x, c.y, z_plane - 0.010 * scale)) + side * (rads[i_fin] * 0.78)
        p1 = p0 + side * (0.045 * scale) + tan_f * (-0.010 * scale) + Vector((0, 0, -0.006 * scale))
        p2 = p0 + side * (0.090 * scale) + tan_f * (-0.022 * scale) + Vector((0, 0, -0.012 * scale))
        make_swept_tube(bm_orange, [p0, p1, p2], [0.020 * scale, 0.036 * scale, 0.022 * scale],
                        radial_segs=10, cap_rings=2, cross_scale=(0.92, 0.42))

    # Small dark bead eyes on both upper sides of the head, sitting clearly proud of the white face
    i_eye = 1
    c = at(i_eye)
    tan_e = koi_station_tangent(w_spine, i_eye)
    side_e = Vector((-tan_e.y, tan_e.x, 0.0))
    for sgn in (-1.0, 1.0):
        ec = (Vector((c.x, c.y, c.z + rads[i_eye] * 0.64 * 0.36))
              + side_e * (sgn * rads[i_eye] * 0.94) + tan_e * (-0.006 * scale))
        make_blob(bm_dark, ec, (0.0135 * scale, 0.0135 * scale, 0.0135 * scale), segs=12, rings=8)

    # Return spine info in world space for wake ripples
    return {"pts": w_spine, "rads": rads, "tangents": [koi_station_tangent(w_spine, i) for i in range(len(w_spine))],
            "scale": scale, "z_plane": z_plane}


def make_koi_wake(bm_foam, koi, side=1.0, stations=(1, 6), gap=0.024, lift=0.0):
    """Slim tapered foam ripple hugging one flank of a koi (within QA contact tolerance of the body)."""
    pts = koi["pts"]
    rads = koi["rads"]
    tans = koi["tangents"]
    scale = koi["scale"]
    z = 0.0065 + lift  # slim ripple line resting on the water surface beside the fish
    path = []
    rr = []
    n = stations[1] - stations[0] + 1
    for k, i in enumerate(range(stations[0], stations[1] + 1)):
        t = tans[i]
        side_v = Vector((-t.y, t.x, 0.0)) * side
        p = Vector((pts[i].x, pts[i].y, z)) + side_v * (rads[i] + gap)
        path.append(p)
        env = math.sin((k + 0.5) / n * math.pi) ** 0.6
        rr.append((0.004 + 0.007 * env) * (0.80 + 0.20 * scale))
    make_swept_tube(bm_foam, path, rr, radial_segs=8, cap_rings=2, cross_scale=(1.0, 0.62))


def make_lily_pad(bm, center, radius, z0=0.008, h_top=0.014, h_bot=0.008, notch_angle=0.62,
                  notch_dir=0.35, segs=30, rad_steps=6, ripple=0.035, lobes=5):
    """Pac-man lily pad: domed lens-like slab with a soft V notch and gently scalloped rim."""
    cx, cy = center
    a0 = notch_dir + notch_angle * 0.5
    a1 = notch_dir + TAU - notch_angle * 0.5
    tmp = bmesh.new()
    top_rows = []
    bot_rows = []
    for j in range(1, rad_steps + 1):
        phi = (j / rad_steps) * (math.pi * 0.5) * 0.93
        row_t = []
        row_b = []
        for i in range(segs):
            th = a0 + (a1 - a0) * (i / (segs - 1))
            rr = radius * (1.0 + ripple * math.sin(lobes * th + 0.7) + 0.018 * math.cos(2.0 * th))
            r = rr * math.sin(phi)
            row_t.append(tmp.verts.new(Vector((cx + math.cos(th) * r, cy + math.sin(th) * r, z0 + h_top * math.cos(phi)))))
            row_b.append(tmp.verts.new(Vector((cx + math.cos(th) * r, cy + math.sin(th) * r, z0 - h_bot * math.cos(phi)))))
        top_rows.append(row_t)
        bot_rows.append(row_b)
    TA = tmp.verts.new(Vector((cx, cy, z0 + h_top)))
    BA = tmp.verts.new(Vector((cx, cy, z0 - h_bot)))
    # top surface
    for i in range(segs - 1):
        tmp.faces.new((TA, top_rows[0][i], top_rows[0][i + 1]))
    for j in range(rad_steps - 1):
        a, b = top_rows[j], top_rows[j + 1]
        for i in range(segs - 1):
            tmp.faces.new((a[i], b[i], b[i + 1], a[i + 1]))
    # bottom surface
    for i in range(segs - 1):
        tmp.faces.new((BA, bot_rows[0][i + 1], bot_rows[0][i]))
    for j in range(rad_steps - 1):
        a, b = bot_rows[j], bot_rows[j + 1]
        for i in range(segs - 1):
            tmp.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
    # rim band
    a, b = top_rows[-1], bot_rows[-1]
    for i in range(segs - 1):
        tmp.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
    # notch side walls (i = 0 edge and i = segs-1 edge) including centre closure
    tmp.faces.new((TA, top_rows[0][0], bot_rows[0][0], BA))
    tmp.faces.new((TA, BA, bot_rows[0][segs - 1], top_rows[0][segs - 1]))
    for j in range(rad_steps - 1):
        tmp.faces.new((top_rows[j][0], top_rows[j + 1][0], bot_rows[j + 1][0], bot_rows[j][0]))
        tmp.faces.new((top_rows[j + 1][segs - 1], top_rows[j][segs - 1], bot_rows[j][segs - 1], bot_rows[j + 1][segs - 1]))
    bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
    _merge_tmp(bm, tmp)


def make_water_lily(bm_petal, bm_center, center, radius=0.062, z_base=0.020):
    """Small pale-pink water lily: two cupped rings of plump petals around a golden centre."""
    cx, cy = center
    for ring, (n_pet, rr, plen, pw, tilt, zb) in enumerate((
        (7, radius * 0.52, radius * 0.56, radius * 0.26, -0.38, z_base + 0.005),
        (5, radius * 0.30, radius * 0.46, radius * 0.24, -0.82, z_base + 0.012),
    )):
        for k in range(n_pet):
            a = (k / n_pet) * TAU + ring * 0.32
            rot = Matrix.Rotation(a, 3, "Z") @ Matrix.Rotation(tilt, 3, "Y")
            c = Vector((cx + math.cos(a) * rr, cy + math.sin(a) * rr, zb + 0.016 * (1 + ring)))
            make_blob(bm_petal, c, (plen, pw, 0.013), rot=rot, segs=12, rings=8)
    make_blob(bm_center, (cx, cy, z_base + 0.036), (radius * 0.27, radius * 0.27, radius * 0.23), segs=12, rings=8)
    for k in range(5):
        a = (k / 5.0) * TAU + 0.4
        make_blob(bm_center, (cx + math.cos(a) * radius * 0.14, cy + math.sin(a) * radius * 0.14, z_base + 0.045),
                  (radius * 0.075, radius * 0.075, radius * 0.06), segs=8, rings=6)


def make_grass_tuft(bm, base, yaws, pitch=0.95, length=0.15, width=0.055, thickness=0.020, bend=0.30, z=0.045):
    for k, yaw in enumerate(yaws):
        b = (base[0] + math.sin(yaw) * 0.018 * k, base[1] + math.cos(yaw) * 0.018 * k, z)
        make_sculpted_leaf(bm, b, length * (0.82 + 0.18 * ((k * 7) % 3) / 2.0), width, thickness, yaw=yaw, pitch=pitch + 0.06 * k, bend=bend)


# â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ ASSET BUILDERS


def build_sakura_blossom_cluster():
    """Low rounded pastel-pink blossom bush cluster (~0.55 x 0.42 x 0.35 m): puffs, 5-petal flowers, sage base."""
    bm_deep = bmesh.new()
    bm_pink = bmesh.new()
    bm_light = bmesh.new()
    bm_petal = bmesh.new()
    bm_white = bmesh.new()
    bm_center = bmesh.new()
    bm_a = bmesh.new()
    bm_b = bmesh.new()

    # â”€â”€ sage / mossy mound base
    make_puff(bm_a, (0.0, 0.035, 0.078), (0.235, 0.155, 0.080), seed=1.3, amp=0.06, segs=20, rings=12)
    make_puff(bm_a, (0.135, -0.04, 0.062), (0.135, 0.11, 0.066), seed=2.7, amp=0.06, segs=16, rings=10)
    make_puff(bm_b, (-0.115, -0.045, 0.060), (0.15, 0.115, 0.068), seed=4.1, amp=0.06, segs=18, rings=10)
    make_puff(bm_b, (0.0, -0.085, 0.048), (0.185, 0.10, 0.053), seed=5.6, amp=0.05, segs=18, rings=10)
    make_puff(bm_b, (0.10, -0.13, 0.034), (0.075, 0.058, 0.034), seed=6.9, amp=0.05, segs=14, rings=8)
    bm_b.faces.ensure_lookup_table()

    # â”€â”€ canopy puffs (deep back/lower, mid main, light top/front)
    puffs_deep = [
        ((-0.075, 0.085, 0.205), (0.125, 0.105, 0.095), 1.1),
        ((0.115, 0.075, 0.195), (0.115, 0.095, 0.085), 2.3),
        ((-0.165, 0.02, 0.165), (0.10, 0.09, 0.078), 3.5),
    ]
    puffs_mid = [
        ((0.0, 0.025, 0.210), (0.14, 0.125, 0.10), 4.2),
        ((0.16, 0.0, 0.18), (0.115, 0.098, 0.09), 5.4),
        ((-0.14, -0.015, 0.19), (0.11, 0.095, 0.085), 6.6),
    ]
    puffs_light = [
        ((-0.035, -0.075, 0.185), (0.11, 0.088, 0.078), 7.1),
        ((0.075, -0.065, 0.205), (0.095, 0.085, 0.072), 8.3),
        ((0.02, 0.048, 0.265), (0.085, 0.075, 0.055), 9.5),
    ]
    for c, r, sd in puffs_deep:
        make_puff(bm_deep, c, r, seed=sd, amp=0.075)
    for c, r, sd in puffs_mid:
        make_puff(bm_pink, c, r, seed=sd, amp=0.075)
    for c, r, sd in puffs_light:
        make_puff(bm_light, c, r, seed=sd, amp=0.070)

    # â”€â”€ five-petal blossoms (hero front-left, right, left, crown, back accents)
    # Each tuple: (puff center, radii), direction, size, is_white, rotate
    sc = 1.0
    flower_specs = [
        ("light", 0, (0.15, -0.80, 0.58), 0.120 * sc, False, 0.20),
        ("light", 1, (0.45, -0.70, 0.55), 0.104 * sc, False, -0.30),
        ("mid", 1, (0.62, -0.55, 0.56), 0.102 * sc, False, 0.60),
        ("deep", 2, (-0.45, -0.72, 0.52), 0.096 * sc, False, 0.95),
        ("mid", 2, (-0.25, -0.78, 0.57), 0.100 * sc, True, 0.40),
        ("light", 2, (0.10, -0.42, 0.90), 0.100 * sc, False, -0.50),
        ("deep", 0, (-0.35, 0.05, 0.93), 0.088 * sc, True, 0.15),
        ("deep", 1, (0.55, -0.10, 0.83), 0.092 * sc, False, 0.80),
    ]
    groups = {"deep": (puffs_deep, bm_deep), "mid": (puffs_mid, bm_pink), "light": (puffs_light, bm_light)}
    for grp, pi, direction, size, is_white, rot in flower_specs:
        c, r, _sd = groups[grp][0][pi]
        flower_on_puff(bm_white if is_white else bm_petal, bm_center, (c, r), direction, size=size, rotate=rot)

    # â”€â”€ sage leaves poking out around the base (bush_a / bush_b)
    sage = [
        (bm_b, (0.185, -0.100, 0.055), 0.78, -0.62, 0.125, 0.062, 0.80),
        (bm_a, (-0.172, -0.095, 0.060), -0.72, -0.69, 0.122, 0.060, 0.80),
        (bm_b, (-0.198, -0.020, 0.055), -0.94, -0.34, 0.112, 0.056, 0.88),
        (bm_a, (0.212, 0.015, 0.050), 0.96, -0.28, 0.110, 0.056, 0.84),
        (bm_a, (0.070, -0.132, 0.046), 0.28, -0.96, 0.105, 0.054, 0.74),
        (bm_b, (-0.060, -0.142, 0.044), -0.22, -0.975, 0.100, 0.052, 0.70),
    ]
    for bm_t, base, dx, dy, ll, lw, pitch in sage:
        yaw = math.atan2(-dx, dy)
        make_sculpted_leaf(bm_t, base, ll, lw, 0.026, yaw=yaw, pitch=pitch, bend=0.32, fold=0.18)

    # â”€â”€ fallen petals resting on the ground at the front edge (touching base mounds)
    fallen = [
        (bm_petal, (-0.158, -0.181, 0.0055), (0.024, 0.016, 0.0070), 0.55),
        (bm_petal, (-0.045, -0.207, 0.0055), (0.022, 0.015, 0.0065), -0.40),
        (bm_petal, (0.042, -0.212, 0.0055), (0.024, 0.015, 0.0068), 0.25),
        (bm_petal, (0.158, -0.188, 0.0055), (0.021, 0.014, 0.0065), 0.90),
        (bm_white, (-0.100, -0.196, 0.0055), (0.021, 0.014, 0.0065), -0.15),
        (bm_white, (0.118, -0.204, 0.0055), (0.020, 0.014, 0.0062), -0.75),
    ]
    for bm_t, pos, radii, yaw in fallen:
        make_blob(bm_t, pos, radii, rot=(0.0, 0.0, yaw), segs=10, rings=6)

    objs = [
        finalize_mesh(bm_a, "Blossom_BaseA", "bush_a", ground_ao=0.24),
        finalize_mesh(bm_b, "Blossom_BaseB", "bush_b", ground_ao=0.24),
        finalize_mesh(bm_deep, "Blossom_PuffsDeep", "leaf_sakura_c", ground_ao=0.20),
        finalize_mesh(bm_pink, "Blossom_PuffsPink", "leaf_sakura_a", ground_ao=0.18),
        finalize_mesh(bm_light, "Blossom_PuffsLight", "leaf_sakura_b", ground_ao=0.14),
        finalize_mesh(bm_petal, "Blossom_PetalsPink", "petal", ground_ao=0.12),
        finalize_mesh(bm_white, "Blossom_PetalsWhite", "petal_white", ground_ao=0.12),
        finalize_mesh(bm_center, "Blossom_Centers", "flower_center", ground_ao=0.06, down_ao=0.10),
    ]
    ground_objects(objs, 0.0)
    return objs


def build_sakura_moss_mound():
    """Soft rounded sage/moss cushion mound cluster (~0.48 x 0.36 x 0.27 m) with grass blades and fallen petals."""
    bm_a = bmesh.new()
    bm_b = bmesh.new()
    bm_moss = bmesh.new()
    bm_leaf = bmesh.new()
    bm_petal = bmesh.new()

    make_puff(bm_a, (0.0, 0.02, 0.112), (0.150, 0.120, 0.112), seed=31.3, amp=0.075, segs=20, rings=12)
    make_puff(bm_a, (0.135, -0.01, 0.085), (0.100, 0.090, 0.085), seed=32.7, amp=0.07, segs=18, rings=10)
    make_puff(bm_b, (-0.125, -0.005, 0.095), (0.105, 0.095, 0.100), seed=34.1, amp=0.07, segs=18, rings=10)
    make_puff(bm_b, (0.03, 0.095, 0.105), (0.100, 0.075, 0.080), seed=35.6, amp=0.07, segs=18, rings=10)
    make_puff(bm_b, (-0.045, -0.085, 0.066), (0.100, 0.075, 0.060), seed=36.9, amp=0.06, segs=16, rings=10)
    make_puff(bm_moss, (0.065, -0.102, 0.047), (0.095, 0.070, 0.045), seed=38.2, amp=0.08, segs=16, rings=10)

    # plump sage blades rising from the cushions
    blades = [
        (0.050, 0.030, 0.203, 0.10, 0.95, 0.110, 0.050),
        (-0.020, 0.040, 0.202, -0.50, 0.90, 0.104, 0.048),
        (0.100, 0.020, 0.168, 0.70, 0.88, 0.098, 0.048),
        (-0.120, 0.020, 0.165, -0.80, 0.84, 0.096, 0.046),
        (0.130, -0.115, 0.030, 0.25, 0.92, 0.094, 0.046),
        (-0.070, 0.020, 0.150, 0.35, 1.00, 0.092, 0.044),
    ]
    for bx, by, bz, yaw, pitch, ll, lw in blades:
        make_sculpted_leaf(bm_leaf, (bx, by, bz), ll, lw, 0.024, yaw=yaw, pitch=pitch, bend=0.30, fold=0.18)

    # tiny pink petals resting on the puffs and on the ground
    make_blob(bm_petal, (0.030, -0.005, 0.220), (0.023, 0.016, 0.0070), rot=(0.20, 0.10, 0.45), segs=10, rings=6)
    make_blob(bm_petal, (-0.132, -0.020, 0.190), (0.020, 0.014, 0.0065), rot=(0.18, -0.25, -0.35), segs=10, rings=6)
    make_blob(bm_petal, (0.040, -0.158, 0.0055), (0.021, 0.014, 0.0065), rot=(0.0, 0.0, 0.40), segs=10, rings=6)
    make_blob(bm_petal, (-0.105, -0.145, 0.0055), (0.020, 0.014, 0.0062), rot=(0.0, 0.0, -0.30), segs=10, rings=6)

    objs = [
        finalize_mesh(bm_a, "MossMound_PuffsA", "bush_a", ground_ao=0.26),
        finalize_mesh(bm_b, "MossMound_PuffsB", "bush_b", ground_ao=0.24),
        finalize_mesh(bm_moss, "MossMound_Moss", "moss", ground_ao=0.28),
        finalize_mesh(bm_leaf, "MossMound_Blades", "leaf_a", ground_ao=0.20),
        finalize_mesh(bm_petal, "MossMound_Petals", "petal", ground_ao=0.10),
    ]
    ground_objects(objs, 0.0)
    return objs


def build_sakura_garden_rocks():
    """Reusable rounded rock cluster (~0.55 x 0.40 x 0.32 m): warm-grey main boulder, dark base, companion pebble, moss cap."""
    bm_main = bmesh.new()
    bm_dark = bmesh.new()
    bm_moss = bmesh.new()

    # main soft warm-grey boulder (~0.36 wide x 0.30 tall) at (-0.075, 0.02)
    make_boulder(bm_main, (-0.075, 0.02, 0.095), (0.160, 0.134, 0.204), segs=24, rings=16, taper=0.20, lump_amp=0.095, lump_seed=3.3, rot_euler=(0.05, 0.07, 0.20))
    # small pebble nuzzling the front-right foot
    make_boulder(bm_main, (0.112, -0.140, 0.031), (0.056, 0.048, 0.058), segs=16, rings=10, taper=0.22, lump_amp=0.045, lump_seed=8.8, rot_euler=(0.0, 0.0, -0.3))

    # darker shaded skirt/foot wrapping the main boulder base
    make_blob(bm_dark, (-0.075, 0.02, 0.050), (0.188, 0.162, 0.060), segs=22, rings=12, flat_bottom=0.22, lump_amp=0.065, lump_seed=4.6)
    # companion boulder (~0.20 m wide, ~0.19 m tall) on the right-front shoulder
    make_boulder(bm_dark, (0.176, -0.060, 0.055), (0.092, 0.080, 0.140), segs=20, rings=12, taper=0.22, lump_amp=0.065, lump_seed=6.1, rot_euler=(0.0, -0.05, -0.35))

    # soft moss cap on the main boulder shoulder + a small moss cushion between the stones
    make_blob(bm_moss, (-0.132, 0.030, 0.278), (0.088, 0.074, 0.038), segs=16, rings=10, flat_bottom=0.35, lump_amp=0.09, lump_seed=7.4)
    make_blob(bm_moss, (-0.015, -0.108, 0.060), (0.066, 0.052, 0.036), segs=14, rings=8, flat_bottom=0.35, lump_amp=0.08, lump_seed=9.2)

    objs = [
        finalize_mesh(bm_main, "Rocks_MainBoulder", "basin_stone", ground_ao=0.32),
        finalize_mesh(bm_dark, "Rocks_DarkBase", "basin_stone_dark", ground_ao=0.34),
        finalize_mesh(bm_moss, "Rocks_Moss", "moss", ground_ao=0.22),
    ]
    ground_objects(objs, 0.0)
    return objs


# ASSET BUILDERS (REMAINING) APPENDED BELOW


def build_bamboo_cluster():
    """Lush segmented bamboo clump (~0.57 x 0.50 x 1.65 m): 4 canes, raised dark node rings, plump leaf fans, mossy foot."""
    bm_green = bmesh.new()
    bm_dark = bmesh.new()
    bm_leaf = bmesh.new()
    bm_moss = bmesh.new()
    bm_baseleaf = bmesh.new()

    # (base_xy, top_xy, height, r0, r1, node_fracs, bow, clusters[(t, specs)])
    # specs: (yaw, pitch, length, width, light) â€” light=True -> bamboo_leaf, False -> bamboo_green leaf
    stalks = [
        dict(base=(0.045, 0.025), top=(0.090, 0.045), h=1.63, r0=0.040, r1=0.027,
             nodes=[0.13, 0.27, 0.42, 0.57, 0.72], bow=(-0.010, 0.0),
             clusters=[
                 (0.70, [
                     (0.10, 0.95, 0.27, 0.082, True),
                     (0.95, 0.74, 0.24, 0.078, False),
                     (1.85, 0.56, 0.24, 0.082, True),
                     (2.75, 0.50, 0.25, 0.078, False),
                     (3.55, 0.50, 0.245, 0.080, True),
                     (4.50, 0.76, 0.215, 0.082, False),
                     (5.40, 0.90, 0.22, 0.076, True),
                 ]),
                 (0.86, [
                     (0.35, 0.92, 0.24, 0.074, False),
                     (1.35, 0.64, 0.22, 0.074, True),
                     (2.45, 0.50, 0.25, 0.076, False),
                     (3.45, 0.52, 0.24, 0.074, True),
                     (4.45, 0.82, 0.205, 0.070, False),
                     (5.50, 0.95, 0.22, 0.068, True),
                 ]),
             ]),
        dict(base=(-0.075, 0.000), top=(-0.135, 0.025), h=1.45, r0=0.036, r1=0.025,
             nodes=[0.16, 0.32, 0.48, 0.65, 0.82], bow=(-0.005, 0.003),
             clusters=[
                 (0.68, [
                     (0.20, 0.94, 0.25, 0.076, False),
                     (1.10, 0.90, 0.20, 0.076, True),
                     (1.90, 0.82, 0.19, 0.076, False),
                     (2.75, 0.50, 0.23, 0.076, True),
                     (3.55, 0.55, 0.24, 0.078, False),
                     (4.55, 0.82, 0.23, 0.080, True),
                     (5.50, 0.90, 0.24, 0.074, False),
                 ]),
                 (0.86, [
                     (0.40, 0.96, 0.22, 0.070, True),
                     (1.50, 0.90, 0.18, 0.070, False),
                     (2.60, 0.55, 0.22, 0.072, True),
                     (3.60, 0.60, 0.22, 0.072, False),
                     (4.80, 0.90, 0.195, 0.068, True),
                 ]),
             ]),
        dict(base=(0.000, -0.075), top=(0.020, -0.130), h=1.28, r0=0.032, r1=0.023,
             nodes=[0.18, 0.36, 0.54, 0.72, 0.90], bow=(0.004, -0.005),
             clusters=[
                 (0.74, [
                     (0.30, 0.95, 0.22, 0.072, False),
                     (1.25, 0.78, 0.19, 0.070, True),
                     (2.20, 0.56, 0.21, 0.072, False),
                     (3.10, 1.02, 0.17, 0.066, True),
                     (4.00, 0.74, 0.21, 0.070, False),
                     (5.00, 0.90, 0.205, 0.070, True),
                 ]),
             ]),
        dict(base=(-0.030, 0.085), top=(-0.070, 0.130), h=1.16, r0=0.029, r1=0.021,
             nodes=[0.20, 0.42, 0.64, 0.84], bow=(0.0, 0.006),
             clusters=[
                 (0.80, [
                     (0.20, 1.05, 0.19, 0.066, False),
                     (1.20, 0.84, 0.19, 0.068, True),
                     (2.40, 0.70, 0.205, 0.070, False),
                     (3.60, 0.80, 0.19, 0.068, True),
                     (4.80, 0.94, 0.185, 0.068, False),
                 ]),
             ]),
    ]
    for st in stalks:
        pos, _rf = make_bamboo_stalk(bm_green, bm_dark, st["base"], st["top"], st["h"], st["r0"], st["r1"],
                                     st["nodes"], bow=st["bow"], radial=12, ring_tube=0.0092, ring_scale=1.0)
        for (t, specs) in st["clusters"]:
            add_bamboo_leaf_cluster(bm_green, bm_leaf, pos(t), specs, twig_len=0.034, twig_rise=0.033)

    # soft mossy / leafy foot mound the canes grow out of
    make_puff(bm_moss, (0.010, 0.015, 0.045), (0.150, 0.125, 0.055), seed=41.2, amp=0.075, segs=20, rings=12)
    make_puff(bm_moss, (0.075, -0.070, 0.034), (0.085, 0.070, 0.040), seed=42.6, amp=0.075, segs=16, rings=10)
    make_puff(bm_baseleaf, (-0.100, 0.035, 0.040), (0.085, 0.080, 0.045), seed=43.8, amp=0.070, segs=16, rings=10)
    make_puff(bm_baseleaf, (0.105, 0.065, 0.038), (0.080, 0.072, 0.042), seed=45.1, amp=0.070, segs=16, rings=10)
    for (bx, by, dx, dy, ll, lw, pitch) in [
        (0.155, -0.030, 0.90, -0.44, 0.105, 0.052, 0.62),
        (-0.170, 0.010, -0.94, 0.34, 0.105, 0.050, 0.60),
        (0.060, -0.115, 0.25, -0.97, 0.100, 0.050, 0.58),
        (-0.060, 0.115, -0.30, 0.95, 0.100, 0.048, 0.62),
    ]:
        make_sculpted_leaf(bm_baseleaf, (bx, by, 0.045), ll, lw, 0.022, yaw=math.atan2(-dx, dy), pitch=pitch, bend=0.30, fold=0.18)

    objs = [
        finalize_mesh(bm_green, "Bamboo_Stalks", "bamboo_green", ground_ao=0.26),
        finalize_mesh(bm_dark, "Bamboo_Nodes", "bamboo_dark", ground_ao=0.20),
        finalize_mesh(bm_leaf, "Bamboo_LeavesLight", "bamboo_leaf", ground_ao=0.14),
        finalize_mesh(bm_moss, "Bamboo_Moss", "moss", ground_ao=0.30),
        finalize_mesh(bm_baseleaf, "Bamboo_BaseLeaves", "leaf_a", ground_ao=0.26),
    ]
    ground_objects(objs, 0.0)
    return objs


def build_bamboo_spring():
    """Tsukubai-style bamboo spring (~1.08 x 0.94 x 1.37 m): beige stone basin with turquoise water, bending bamboo spout pouring a curved stream, foam, pebbles, two short canes."""
    bm_stone = bmesh.new()
    bm_stone_dark = bmesh.new()
    bm_water = bmesh.new()
    bm_green = bmesh.new()
    bm_dark = bmesh.new()
    bm_stream = bmesh.new()
    bm_foam = bmesh.new()
    bm_pebble = bmesh.new()
    bm_leaf = bmesh.new()

    # â”€â”€ rounded beige stone basin (lathed closed solid with thick rolled rim and hollow bowl)
    basin_profile = [
        (0.0, 0.0), (0.26, 0.0), (0.355, 0.004), (0.400, 0.024), (0.422, 0.068), (0.432, 0.135),
        (0.431, 0.24), (0.434, 0.315), (0.444, 0.345), (0.448, 0.372), (0.438, 0.400), (0.412, 0.414),
        (0.376, 0.417), (0.350, 0.402), (0.339, 0.372), (0.331, 0.30), (0.319, 0.22), (0.297, 0.17),
        (0.25, 0.151), (0.15, 0.146), (0.0, 0.144),
    ]
    make_lathe(bm_stone, (0.0, 0.0, 0.0), basin_profile, segs=40)
    # darker carved foot ring hugging the basin base
    make_ring_tube(bm_stone_dark, (0.0, 0.0, 0.027), 0.418, 0.418, 0.031, major=40, minor=8, z_scale=0.85)

    # â”€â”€ still turquoise water with a slight domed meniscus, nested inside the bowl
    water_profile = [
        (0.0, 0.322), (0.20, 0.324), (0.30, 0.331), (0.343, 0.342), (0.353, 0.350), (0.345, 0.354),
        (0.26, 0.354), (0.14, 0.355), (0.0, 0.356),
    ]
    make_lathe(bm_water, (0.0, 0.0, 0.0), water_profile, segs=36)

    # â”€â”€ main bamboo spout stalk (right side), thick with raised node rings
    make_bamboo_stalk(bm_green, bm_dark, (0.500, 0.065), (0.505, 0.075), 1.345, 0.062, 0.050,
                      [0.16, 0.37, 0.58, 0.79], bow=(-0.006, 0.0), radial=16, ring_tube=0.0115, ring_scale=1.12)

    # bent cut pipe at the top, arching over the basin
    pipe_pts = [
        (0.560, 0.070, 1.212), (0.552, 0.068, 1.272), (0.522, 0.062, 1.310), (0.472, 0.052, 1.310),
        (0.420, 0.040, 1.282), (0.370, 0.026, 1.232), (0.326, 0.014, 1.172), (0.294, 0.005, 1.118),
    ]
    pipe_rad = [0.058, 0.062, 0.064, 0.064, 0.062, 0.060, 0.058, 0.056]
    make_swept_tube(bm_green, pipe_pts, pipe_rad, radial_segs=16, cap_rings=3)
    for idx, tube_r in ((1, 0.0115), (3, 0.0115), (5, 0.0110)):
        tan = Vector(pipe_pts[idx + 1]) - Vector(pipe_pts[idx - 1])
        make_torus_node(bm_dark, Vector(pipe_pts[idx]), pipe_rad[idx] + 0.0025, tube_r=tube_r, z_scale=1.28,
                        major=20, minor=7, rot_euler=_axis_euler(tan))
    # dark open mouth at the angled cut tip of the pipe
    dir_m = (Vector(pipe_pts[-1]) - Vector(pipe_pts[-2])).normalized()
    q_m = dir_m.to_track_quat("Z", "Y")
    rot_m = q_m.to_matrix()
    tip = Vector(pipe_pts[-1])
    make_blob(bm_dark, tip + dir_m * 0.034, (0.046, 0.046, 0.016), rot=rot_m, segs=16, rings=10)
    make_torus_node(bm_dark, tip + dir_m * 0.006, 0.050, tube_r=0.0115, z_scale=1.0, major=22, minor=7, rot_euler=tuple(q_m.to_euler()))

    # â”€â”€ slim curved water stream pouring from the mouth into the basin centre
    stream_pts = [
        (0.272, -0.008, 1.086), (0.267, -0.010, 1.058), (0.253, -0.011, 1.014), (0.229, -0.012, 0.952),
        (0.196, -0.012, 0.868), (0.162, -0.012, 0.772), (0.128, -0.012, 0.668), (0.098, -0.012, 0.568),
        (0.070, -0.012, 0.478), (0.044, -0.012, 0.408), (0.022, -0.012, 0.362), (0.008, -0.012, 0.336),
    ]
    stream_rad = [0.0150, 0.0175, 0.0190, 0.0200, 0.0210, 0.0220, 0.0230, 0.0240, 0.0255, 0.0280, 0.0310, 0.0340]
    make_swept_tube(bm_stream, stream_pts, stream_rad, radial_segs=12, cap_rings=3, cross_scale=(1.0, 0.86))

    # â”€â”€ frothy foam puffs + concentric ripple rings on the basin water surface
    fx, fy = 0.008, -0.012
    for (ox, oy, rx, ry, rz) in [
        (0.0, 0.0, 0.060, 0.053, 0.026), (-0.050, 0.006, 0.036, 0.032, 0.017), (0.060, 0.006, 0.034, 0.030, 0.016),
        (0.010, 0.046, 0.031, 0.028, 0.015), (0.004, -0.052, 0.033, 0.028, 0.015), (-0.030, -0.036, 0.023, 0.020, 0.012),
        (0.040, -0.042, 0.021, 0.018, 0.011),
    ]:
        make_blob(bm_foam, (fx + ox, fy + oy, 0.351), (rx, ry, rz), segs=14, rings=8, flat_bottom=0.35)
    # rings hover ~2.3 mm above the curved water surface (clear of coplanar z-fight, still in contact tolerance)
    for (rr, zz, tr) in ((0.085, 0.3608, 0.0048), (0.135, 0.3601, 0.0044), (0.190, 0.3595, 0.0040)):
        make_ring_tube(bm_foam, (fx, fy, zz), rr, rr, tr, major=44, minor=6, z_scale=0.62, wobble=0.012, lobes=3, phase=0.5)

    # â”€â”€ two shorter companion canes tucked behind / beside the basin (within contact of the bowl)
    pos_s1, _ = make_bamboo_stalk(bm_green, bm_dark, (0.385, 0.300), (0.405, 0.335), 0.80, 0.046, 0.036,
                                  [0.22, 0.50, 0.78], bow=(-0.004, 0.0), radial=12, ring_tube=0.0095)
    pos_s2, _ = make_bamboo_stalk(bm_green, bm_dark, (-0.245, 0.360), (-0.270, 0.398), 0.60, 0.040, 0.032,
                                  [0.26, 0.56, 0.84], bow=(0.003, 0.0), radial=12, ring_tube=0.0085)
    add_bamboo_leaf_cluster(bm_green, bm_leaf, pos_s1(0.78), [
        (0.45, 0.72, 0.215, 0.072, True), (-0.65, 0.60, 0.195, 0.068, True), (1.35, 0.80, 0.18, 0.064, False),
    ], twig_len=0.035, twig_rise=0.030)
    add_bamboo_leaf_cluster(bm_green, bm_leaf, pos_s2(0.86), [
        (1.20, 0.62, 0.205, 0.070, True), (0.35, 0.86, 0.19, 0.066, True),
    ], twig_len=0.035, twig_rise=0.030)

    # â”€â”€ warm beige pebbles hugging the basin and spout foot
    pebbles = [
        (-0.360, -0.270, 0.086, 0.070, 0.046, 0.40), (-0.492, -0.100, 0.066, 0.060, 0.041, 0.10),
        (-0.330, -0.392, 0.070, 0.060, 0.039, -0.30), (0.280, -0.375, 0.076, 0.062, 0.043, 0.55),
        (-0.470, 0.120, 0.060, 0.055, 0.037, 0.20), (0.100, 0.472, 0.067, 0.056, 0.038, -0.20),
        (0.588, -0.045, 0.062, 0.052, 0.036, 0.30), (-0.170, -0.430, 0.050, 0.044, 0.030, 0.75),
    ]
    for (px, py, rx, ry, rz, yaw) in pebbles:
        make_blob(bm_pebble, (px, py, rz * 0.92), (rx, ry, rz), rot=(0.0, 0.0, yaw), segs=16, rings=10,
                  flat_bottom=0.40, lump_amp=0.055, lump_seed=px * 13.0 + py * 7.0 + 3.0)

    objs = [
        finalize_mesh(bm_stone, "Spring_Basin", "basin_stone", ground_ao=0.30),
        finalize_mesh(bm_stone_dark, "Spring_BasinFoot", "basin_stone_dark", ground_ao=0.30),
        finalize_mesh(bm_water, "Spring_Water", "basin_water", ground_ao=0.0, down_ao=0.05),
        finalize_mesh(bm_green, "Spring_Bamboo", "bamboo_green", ground_ao=0.24),
        finalize_mesh(bm_dark, "Spring_BambooNodes", "bamboo_dark", ground_ao=0.18),
        finalize_mesh(bm_stream, "Spring_Stream", "waterfall_sheet", ground_ao=0.02, down_ao=0.02),
        finalize_mesh(bm_foam, "Spring_Foam", "waterfall_foam", ground_ao=0.04, down_ao=0.04),
        finalize_mesh(bm_pebble, "Spring_Pebbles", "basin_stone_dark", ground_ao=0.34),
        finalize_mesh(bm_leaf, "Spring_Leaves", "bamboo_leaf", ground_ao=0.14),
    ]
    ground_objects(objs, 0.0)
    return objs


def build_stone_lantern():
    """Traditional stone tÅrÅ lantern (~0.54 x 0.54 x 1.05 m): plinth, four arched legs, glowing paper light box, curved stone roof, onion finial, moss."""
    bm_stone = bmesh.new()
    bm_dark = bmesh.new()
    bm_light = bmesh.new()
    bm_glow = bmesh.new()
    bm_moss = bmesh.new()
    bm_leaf = bmesh.new()

    # â”€â”€ plinth tiers
    make_rounded_slab(bm_dark, 0.0, 0.0, 0.218, 0.218, 0.088, 0.0, 0.078, 0.026, segs_corner=7, bevel_steps=3)
    make_rounded_slab(bm_stone, 0.0, 0.0, 0.172, 0.172, 0.070, 0.070, 0.128, 0.020, segs_corner=7, bevel_steps=3)

    # â”€â”€ four hollow pedestal legs (basin_stone) with arched braces (stone_light accents)
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            make_rounded_box(bm_stone, (sx * 0.102, sy * 0.102, 0.245), (0.078, 0.078, 0.255), bevel=0.025, segs=3)
    for (ax, ay, bx, by) in ((1, 0, 0, 1), (-1, 0, 0, 1), (1, 0, 0, -1), (-1, 0, 0, -1)):
        # arch on the face whose outward normal is (ax, ay): spans from -bx..+bx along the side direction
        face = Vector((ax, ay, 0.0)) * 0.104
        side = Vector((-ay, ax, 0.0))
        pts = []
        rads = []
        for i in range(9):
            t = i / 8.0
            ang = math.pi * (1.0 - t)  # from +side over the top to -side
            sx2 = math.cos(ang)
            pts.append((face.x + side.x * sx2 * 0.102, face.y + side.y * sx2 * 0.102, 0.262 + math.sin(ang) * 0.078))
            rads.append(0.0225)
        make_swept_tube(bm_light, pts, rads, radial_segs=10, cap_rings=2)

    # â”€â”€ platform under the light box
    make_rounded_slab(bm_dark, 0.0, 0.0, 0.186, 0.186, 0.075, 0.350, 0.412, 0.024, segs_corner=7, bevel_steps=3)

    # â”€â”€ light box: warm glowing paper core wrapped by four stone corner posts, rails and slim mullions
    make_rounded_box(bm_glow, (0.0, 0.0, 0.528), (0.246, 0.246, 0.210), bevel=0.032, segs=3)
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            make_rounded_box(bm_stone, (sx * 0.122, sy * 0.122, 0.528), (0.060, 0.060, 0.238), bevel=0.018, segs=3)
    make_rounded_slab(bm_stone, 0.0, 0.0, 0.158, 0.158, 0.055, 0.406, 0.446, 0.016, segs_corner=6, bevel_steps=2)
    make_rounded_slab(bm_stone, 0.0, 0.0, 0.158, 0.158, 0.055, 0.610, 0.650, 0.016, segs_corner=6, bevel_steps=2)
    # slim mullions on all four faces (split each window into two warm panes)
    for (mx, my) in ((0.0, -0.126), (0.0, 0.126), (-0.126, 0.0), (0.126, 0.0)):
        if abs(mx) > 0.01:
            make_rounded_box(bm_light, (mx, my, 0.528), (0.026, 0.022, 0.176), bevel=0.008, segs=2)
        else:
            make_rounded_box(bm_light, (mx, my, 0.528), (0.022, 0.026, 0.176), bevel=0.008, segs=2)

    # â”€â”€ curved stone pagoda roof with upturned corners, accent ribs and dark crown/finial
    P = dict(hx_eave=0.244, hy_eave=0.244, hx_top=0.044, hy_top=0.044, z_rim=0.640, z_top=0.846,
             lip_h=0.018, bulge=0.022, under_rise=0.042, power=2.55, corner_lift=0.030,
             outer_rings=8, top_cap=0.014, under_samples=(0.40, 0.68, 0.88))
    make_pagoda_roof(bm_stone, 0.0, 0.0, P, segs=36)
    rib_ts = [0.97, 0.90, 0.80, 0.68, 0.54, 0.40, 0.27, 0.15, 0.05, 0.0]
    for k in range(4):
        th = math.pi * 0.25 + k * math.pi * 0.5
        pts = pagoda_rib_points(0.0, 0.0, P, th, rib_ts, z_offset=0.004)
        rr = [0.011 + 0.006 * (i / (len(rib_ts) - 1)) for i in range(len(rib_ts))]
        make_swept_tube(bm_light, pts, rr, radial_segs=9, cap_rings=2)
    for k in range(4):
        th = k * math.pi * 0.5
        pts = pagoda_rib_points(0.0, 0.0, P, th, rib_ts, z_offset=0.004)
        rr = [0.008 + 0.005 * (i / (len(rib_ts) - 1)) for i in range(len(rib_ts))]
        make_swept_tube(bm_light, pts, rr, radial_segs=8, cap_rings=2)
    # dark crown collar + onion finial with a tiny jewel bead on top
    make_ring_tube(bm_dark, (0.0, 0.0, 0.862), 0.070, 0.070, 0.026, major=28, minor=8, z_scale=0.9)
    make_lathe(bm_dark, (0.0, 0.0, 0.0), [
        (0.0, 0.848), (0.048, 0.850), (0.052, 0.872), (0.040, 0.890), (0.036, 0.905), (0.052, 0.922),
        (0.066, 0.945), (0.067, 0.966), (0.056, 0.988), (0.036, 1.004), (0.022, 1.014), (0.0, 1.016),
    ], segs=28)
    make_blob(bm_dark, (0.0, 0.0, 1.030), (0.024, 0.024, 0.026), segs=16, rings=10)

    # â”€â”€ moss at the foot + two tiny leaves
    make_blob(bm_moss, (-0.168, -0.138, 0.038), (0.066, 0.056, 0.038), segs=16, rings=10, flat_bottom=0.30, lump_amp=0.085, lump_seed=11.2)
    make_blob(bm_moss, (0.188, -0.085, 0.032), (0.056, 0.048, 0.032), segs=16, rings=10, flat_bottom=0.30, lump_amp=0.085, lump_seed=12.6)
    make_blob(bm_moss, (0.055, 0.205, 0.030), (0.054, 0.046, 0.030), segs=14, rings=8, flat_bottom=0.30, lump_amp=0.085, lump_seed=14.1)
    for (lx, ly, dx, dy, ll, lw, pitch) in [
        (-0.195, -0.115, -0.82, -0.57, 0.078, 0.044, 0.62),
        (0.198, -0.050, 0.88, 0.47, 0.076, 0.042, 0.60),
    ]:
        make_sculpted_leaf(bm_leaf, (lx, ly, 0.036), ll, lw, 0.022, yaw=math.atan2(-dx, dy), pitch=pitch, bend=0.30, fold=0.18)

    objs = [
        finalize_mesh(bm_stone, "Lantern_Stone", "basin_stone", ground_ao=0.32),
        finalize_mesh(bm_dark, "Lantern_DarkStone", "basin_stone_dark", ground_ao=0.34),
        finalize_mesh(bm_light, "Lantern_Accents", "stone_light", ground_ao=0.22),
        finalize_mesh(bm_glow, "Lantern_Glow", "lantern_globe", ground_ao=0.0, down_ao=0.0),
        finalize_mesh(bm_moss, "Lantern_Moss", "moss", ground_ao=0.28),
        finalize_mesh(bm_leaf, "Lantern_Leaves", "leaf_a", ground_ao=0.22),
    ]
    ground_objects(objs, 0.0)
    return objs


def build_vermilion_bridge():
    """
    Vermilion arched footbridge: EXACT Moonbell wooden-bridge physical contract
    (span 1.36 m along X, clear deck width 0.84 m along Y, deck top arch base 0.025 -> peak 0.125 m,
    arch 0.10, rails height 0.36, rail thickness 0.07, ground contact z=0). Geometry logic reused from
    Moonbell build_wooden_bridge with the vermilion palette and slightly chunkier, rounder bevels/caps.
    """
    bm_wood = bmesh.new()   # vermilion_wood: planks, posts, caps, handrails, balusters
    bm_dark = bmesh.new()   # vermilion_wood_dark: stringers, lower rails, post collars

    span = 1.36
    half_span = span * 0.5
    deck_w = 0.84
    arch_h = 0.10
    base_y = 0.025

    def arch_z(x):
        u = min(1.0, abs(x) / half_span)
        return base_y + arch_h * (1.0 - u * u)

    # 9 plump bevelled deck planks spanning along Y, arrayed along X (identical walk surface)
    n_planks = 9
    plank_w = (span - 0.08) / n_planks
    for i in range(n_planks):
        t = (i + 0.5) / n_planks - 0.5
        x = t * (span - 0.10)
        z = arch_z(x) - 0.022
        dx = 0.01
        slope = math.atan2(arch_z(x + dx) - arch_z(x - dx), 2 * dx)
        make_rounded_box(bm_wood, (x, 0.0, z), (plank_w * 0.885, deck_w, 0.044), bevel=0.016, segs=3, rot_euler=(0, -slope, 0))

    # Two thick curved side stringers resting on the grass banks (z >= 0)
    for side in (-1.0, 1.0):
        y_beam = side * (deck_w * 0.5 + 0.02)
        pts = []
        rads = []
        for i in range(13):
            u = (i / 12.0) * 2.0 - 1.0
            x = u * (half_span - 0.09)
            z = max(0.032, arch_z(x) - 0.028)
            pts.append((x, y_beam, z))
            rads.append(0.034)
        make_swept_tube(bm_dark, pts, rads, radial_segs=12, cap_rings=2, cross_scale=(0.85, 0.92))

    # 4 chunky corner posts with round sphere caps + 2 mid balusters per side
    post_y = deck_w * 0.5 + 0.05
    for side in (-1.0, 1.0):
        py = side * post_y
        for px in (-half_span + 0.09, half_span - 0.09):
            ph = arch_z(px) + 0.30
            make_rounded_box(bm_wood, (px, py, ph * 0.5), (0.088, 0.088, ph), bevel=0.030, segs=3)
            # chunky rounded post collar
            make_ring_tube(bm_dark, (px, py, ph - 0.050), 0.050, 0.050, 0.0125, major=20, minor=7, z_scale=1.0)
            # Soft round sphere cap (slightly plumper than Moonbell)
            make_bmesh_sphere(bm_wood, (px, py, ph + 0.012), (0.057, 0.057, 0.032), segs=16, rings=10)
    for side in (-1.0, 1.0):
        py = side * post_y
        # 2 middle vertical balusters
        for px in (-0.22, 0.22):
            pz0 = arch_z(px) - 0.01
            ph = 0.27
            make_rounded_box(bm_dark, (px, py, pz0 + ph * 0.5), (0.056, 0.056, ph), bevel=0.020, segs=2)
        # Arched top handrail & lower string rail
        for rail_z_off, rail_r in ((0.27, 0.036), (0.14, 0.024)):
            r_pts = []
            r_rads = []
            for i in range(15):
                u = (i / 14.0) * 2.0 - 1.0
                x = u * (half_span - 0.09)
                z = arch_z(x) + rail_z_off
                r_pts.append((x, py, z))
                r_rads.append(rail_r)
            make_swept_tube(bm_wood if rail_z_off > 0.2 else bm_dark, r_pts, r_rads, radial_segs=12, cap_rings=2, cross_scale=(0.85, 1.1))

    objs = [
        finalize_mesh(bm_wood, "Bridge_Vermilion", "vermilion_wood", ground_ao=0.22),
        finalize_mesh(bm_dark, "Bridge_VermilionDark", "vermilion_wood_dark", ground_ao=0.28),
    ]
    ground_objects(objs, 0.0)
    return objs


def build_koi_pond_life():
    """
    On-water koi pair decoration (~1.15 x 0.86 x 0.10 m) resting just above z=0:
    two plump white/orange koi in gentle arcs, wake ripples, 3 lily pads, one pale-pink water lily.
    """
    bm_white = bmesh.new()
    bm_orange = bmesh.new()
    bm_dark = bmesh.new()
    bm_pad = bmesh.new()
    bm_lily = bmesh.new()
    bm_center = bmesh.new()
    bm_ripple = bmesh.new()

    big = make_koi(bm_white, bm_orange, bm_dark, origin=(0.14, 0.10), yaw=math.radians(14.0), scale=1.0)
    small = make_koi(bm_white, bm_orange, bm_dark, origin=(-0.26, -0.30), yaw=math.radians(12.0), scale=0.72)

    # slim white ripple arcs hugging the flanks of each koi (inner arcs touch the fish, outer arcs overlap inner)
    for koi, g_in, g_out, g_back in ((big, 0.022, 0.040, 0.024), (small, 0.020, 0.036, 0.022)):
        make_koi_wake(bm_ripple, koi, side=-1.0, stations=(1, 6), gap=g_in)
        make_koi_wake(bm_ripple, koi, side=-1.0, stations=(2, 6), gap=g_out)
        make_koi_wake(bm_ripple, koi, side=+1.0, stations=(2, 6), gap=g_back)

    # three green lily pads: two nestled together upper-left, one at lower-right with its own ripple ring
    make_lily_pad(bm_pad, (-0.48, 0.20), 0.130, z0=0.008, h_top=0.014, h_bot=0.008, notch_angle=0.66, notch_dir=0.55, segs=32, rad_steps=6)
    make_lily_pad(bm_pad, (-0.34, 0.355), 0.100, z0=0.010, h_top=0.014, h_bot=0.008, notch_angle=0.58, notch_dir=1.55, segs=28, rad_steps=6)
    make_lily_pad(bm_pad, (0.44, -0.29), 0.090, z0=0.008, h_top=0.013, h_bot=0.007, notch_angle=0.60, notch_dir=0.95, segs=28, rad_steps=6)
    # ripple ring touching the lower-right pad
    make_ring_tube(bm_ripple, (0.44, -0.29, 0.0092), 0.104, 0.100, 0.0065, major=40, minor=7, z_scale=0.62, wobble=0.018, lobes=3, phase=0.3)

    # one pale-pink water lily with golden centre on the big left pad
    make_water_lily(bm_lily, bm_center, (-0.48, 0.20), radius=0.064, z_base=0.013)

    objs = [
        finalize_mesh(bm_white, "Koi_White", "koi_white", ground_ao=0.10, down_ao=0.22),
        finalize_mesh(bm_orange, "Koi_Orange", "koi_orange", ground_ao=0.10, down_ao=0.22),
        finalize_mesh(bm_dark, "Koi_Eyes", "koi_dark", ground_ao=0.0, down_ao=0.0),
        finalize_mesh(bm_pad, "Koi_LilyPads", "lily_pad", ground_ao=0.14, down_ao=0.18),
        finalize_mesh(bm_lily, "Koi_WaterLily", "lily_flower", ground_ao=0.04, down_ao=0.08),
        finalize_mesh(bm_center, "Koi_LilyCenter", "flower_center", ground_ao=0.03, down_ao=0.06),
        finalize_mesh(bm_ripple, "Koi_Ripples", "waterfall_foam", ground_ao=0.0, down_ao=0.0),
    ]
    ground_objects(objs, 0.0)
    return objs


def build_sakura_pavilion():
    """
    Open vermilion Japanese pavilion facing south (-Y): raised honey-plank deck with dark vermilion skirt,
    4 chunky vermilion posts with round caps, low railings on three sides (open front), cream plaster back
    wall in a warm wood frame, broad curved slate pagoda roof with upturned eaves, dark ribs, coral ridge
    finials and a large sphere finial. Three honey steps at the front.
    """
    bm_planks = bmesh.new()      # bridge_wood: deck planks, step treads, warm wall battens
    bm_trim = bmesh.new()        # bridge_wood_dark: wall sill, lintel, top plate
    bm_verm = bmesh.new()        # vermilion_wood: posts, caps, handrails, balusters, finials
    bm_verm_dark = bmesh.new()   # vermilion_wood_dark: deck skirt, step risers, post shoes/collars, lower rails
    bm_plaster = bmesh.new()     # plaster_cream: back wall panel
    bm_roof = bmesh.new()        # roof_slate: curved roof shell
    bm_roof_dark = bmesh.new()   # roof_slate_dark: hip/ridge ribs, crown ring, finial collar

    # â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ deck: dark vermilion skirt + 8 honey planks (top z = 0.160)
    make_rounded_box(bm_verm_dark, (0.0, 0.055, 0.056), (1.30, 1.08, 0.112), bevel=0.028, segs=3)
    n_planks = 8
    pitch = 1.33 / n_planks
    for i in range(n_planks):
        x = -0.665 + pitch * (i + 0.5)
        make_rounded_box(bm_planks, (x, 0.055, 0.135), (0.152, 1.07, 0.050), bevel=0.014, segs=3)

    # â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ 3 honey steps protruding at the front (-Y)
    # (tread top height, tread centre y, riser centre y)
    for h, yt, yr in ((0.052, -0.735, -0.725), (0.100, -0.640, -0.630), (0.148, -0.545, -0.535)):
        make_rounded_box(bm_verm_dark, (0.0, yr, (h - 0.012) * 0.5), (0.50, 0.13, h - 0.012), bevel=0.020, segs=3)
        make_rounded_box(bm_planks, (0.0, yt, h - 0.023), (0.55, 0.135, 0.046), bevel=0.016, segs=3)

    # â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ posts (4): shafts + caps in vermilion; shoes + collars in dark vermilion
    posts = [(0.60, -0.43), (-0.60, -0.43), (0.60, 0.52), (-0.60, 0.52)]
    for (px, py) in posts:
        make_rounded_box(bm_verm, (px, py, 0.6265), (0.105, 0.105, 0.957), bevel=0.032, segs=3)
        make_rounded_box(bm_verm_dark, (px, py, 0.1775), (0.138, 0.138, 0.055), bevel=0.022, segs=3)
        make_rounded_box(bm_verm_dark, (px, py, 1.035), (0.128, 0.128, 0.042), bevel=0.016, segs=3)
        make_blob(bm_verm, (px, py, 1.108), (0.068, 0.068, 0.052), segs=18, rings=12)

    # â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ low railings on 3 sides (open front). Handrails z=0.46, lower rails z=0.315
    # left / right side railings
    for sx in (-1.0, 1.0):
        xr = sx * 0.60
        ys = [-0.43, -0.24, -0.05, 0.14, 0.33, 0.52]
        make_swept_tube(bm_verm, [(xr, y, 0.46) for y in ys], [0.034] * len(ys), radial_segs=12, cap_rings=3)
        make_swept_tube(bm_verm_dark, [(xr, y, 0.315) for y in ys], [0.0225] * len(ys), radial_segs=10, cap_rings=3)
        for by in (-0.14, 0.16):
            make_rounded_box(bm_verm, (xr, by, 0.305), (0.052, 0.052, 0.31), bevel=0.017, segs=2)
    # back railing, layered in front of the plaster wall
    xs = [-0.60, -0.36, -0.12, 0.12, 0.36, 0.60]
    make_swept_tube(bm_verm, [(x, 0.495, 0.46) for x in xs], [0.032] * len(xs), radial_segs=12, cap_rings=3)
    make_swept_tube(bm_verm_dark, [(x, 0.495, 0.315) for x in xs], [0.021] * len(xs), radial_segs=10, cap_rings=3)
    for bx in (-0.30, 0.0, 0.30):
        make_rounded_box(bm_verm, (bx, 0.495, 0.305), (0.050, 0.050, 0.31), bevel=0.016, segs=2)

    # â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ cream plaster back wall in a warm wood frame
    make_rounded_box(bm_plaster, (0.0, 0.555, 0.7825), (1.07, 0.040, 0.405), bevel=0.018, segs=3)
    make_rounded_box(bm_trim, (0.0, 0.545, 0.590), (1.09, 0.070, 0.060), bevel=0.018, segs=3)     # sill
    make_rounded_box(bm_trim, (0.0, 0.545, 0.975), (1.10, 0.075, 0.065), bevel=0.018, segs=3)     # lintel
    make_rounded_box(bm_trim, (0.0, 0.5425, 1.045), (1.14, 0.085, 0.095), bevel=0.020, segs=3)    # top plate
    for bx in (-0.19, 0.19):
        make_rounded_box(bm_planks, (bx, 0.542, 0.7825), (0.045, 0.030, 0.385), bevel=0.012, segs=2)  # warm battens

    # â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ curved slate pagoda roof
    P = dict(hx_eave=0.830, hy_eave=0.725, hx_top=0.085, hy_top=0.078, z_rim=1.070, z_top=1.600,
             lip_h=0.030, bulge=0.035, under_rise=0.085, power=3.0, corner_lift=0.062,
             outer_rings=10, top_cap=0.020, under_samples=(0.40, 0.64, 0.82, 0.93))
    RCX, RCY = 0.0, 0.005
    make_pagoda_roof(bm_roof, RCX, RCY, P, segs=56)

    # hip ribs (4, to the upturned corners) + mid-side ribs (4)
    rib_ts = [0.95, 0.90, 0.82, 0.72, 0.60, 0.47, 0.34, 0.22, 0.12, 0.05, 0.0]
    hip_rad = [0.016 + 0.012 * (i / (len(rib_ts) - 1)) for i in range(len(rib_ts))]
    mid_rad = [0.010 + 0.009 * (i / (len(rib_ts) - 1)) for i in range(len(rib_ts))]
    for k in range(4):
        th = math.pi * 0.25 + k * math.pi * 0.5
        make_swept_tube(bm_roof_dark, pagoda_rib_points(RCX, RCY, P, th, rib_ts, z_offset=0.006), hip_rad, radial_segs=10, cap_rings=2)
    for k in range(4):
        th = k * math.pi * 0.5
        make_swept_tube(bm_roof_dark, pagoda_rib_points(RCX, RCY, P, th, rib_ts, z_offset=0.005), mid_rad, radial_segs=9, cap_rings=2)

    # layered ridge: dark crown ring + dark collar dome + large vermilion sphere finial
    make_ring_tube(bm_roof_dark, (RCX, RCY, 1.604), 0.121, 0.113, 0.030, major=32, minor=8, z_scale=0.88)
    make_ring_tube(bm_roof_dark, (RCX, RCY, 1.622), 0.088, 0.082, 0.024, major=28, minor=8, z_scale=0.9)
    make_blob(bm_roof_dark, (RCX, RCY, 1.628), (0.104, 0.098, 0.044), segs=22, rings=12)
    make_blob(bm_verm, (RCX, RCY, 1.688), (0.086, 0.086, 0.082), segs=24, rings=16)

    # round coral / terracotta finials on the four upturned eave corners
    for k in range(4):
        th = math.pi * 0.25 + k * math.pi * 0.5
        q = pagoda_outer_pt(th, 0.0, P)
        radial = Vector((q.x, q.y, 0.0)).normalized()
        fc = Vector((RCX + q.x + radial.x * 0.012, RCY + q.y + radial.y * 0.012, q.z + 0.018))
        make_blob(bm_verm, fc, (0.053, 0.053, 0.053), segs=18, rings=12)

    objs = [
        finalize_mesh(bm_planks, "Pavilion_Planks", "bridge_wood", ground_ao=0.16),
        finalize_mesh(bm_trim, "Pavilion_WoodTrim", "bridge_wood_dark", ground_ao=0.22),
        finalize_mesh(bm_verm, "Pavilion_Vermilion", "vermilion_wood", ground_ao=0.22),
        finalize_mesh(bm_verm_dark, "Pavilion_VermilionDark", "vermilion_wood_dark", ground_ao=0.28),
        finalize_mesh(bm_plaster, "Pavilion_Plaster", "plaster_cream", ground_ao=0.10),
        finalize_mesh(bm_roof, "Pavilion_Roof", "roof_slate", ground_ao=0.12),
        finalize_mesh(bm_roof_dark, "Pavilion_RoofRibs", "roof_slate_dark", ground_ao=0.10),
    ]
    ground_objects(objs, 0.0)
    return objs


ASSETS = {
    "sakura_pavilion": build_sakura_pavilion,
    "bamboo_spring": build_bamboo_spring,
    "bamboo_cluster": build_bamboo_cluster,
    "stone_lantern": build_stone_lantern,
    "vermilion_bridge": build_vermilion_bridge,
    "koi_pond_life": build_koi_pond_life,
    "sakura_blossom_cluster": build_sakura_blossom_cluster,
    "sakura_moss_mound": build_sakura_moss_mound,
    "sakura_garden_rocks": build_sakura_garden_rocks,
}


VIEWS = ["front", "right", "back", "left", "top", "three_quarter"]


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

    blend_dir = os.path.join(root, "assets", "environment", "sakura")
    glb_dir = os.path.join(root, "public", "assets", "environment", "sakura")
    qa_dir = os.path.join(root, "reports", "sakura-retreat", "blender-qa")
    os.makedirs(blend_dir, exist_ok=True)
    os.makedirs(glb_dir, exist_ok=True)
    os.makedirs(qa_dir, exist_ok=True)

    qa_scripts = os.path.join(root, ".claude", "skills", "blender-asset-qa", "scripts")
    if qa_scripts not in sys.path:
        sys.path.insert(0, qa_scripts)
    import qa_check  # type: ignore

    review_shots = None
    if not skip_review:
        import review_shots  # type: ignore  (read in full before use)

    summary = {}
    for asset_id, builder in ASSETS.items():
        if only and asset_id not in only:
            continue
        t0 = time.time()
        print(f"[sakura] === building {asset_id} ===", flush=True)
        clear_scene()
        objs = builder()
        bpy.context.view_layer.update()

        names = [ob.name for ob in objs]
        qa_res = run_qa(qa_check, names)

        # Measure combined metric bounds and exact triangle count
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
            # Readable pastel review sheets: neutral colour transform + soft warm backdrop (review only; not saved in .blend)
            sc = bpy.context.scene
            try:
                sc.view_settings.view_transform = "Standard"
                sc.view_settings.look = "None"
                sc.view_settings.exposure = 0.55
                sc.view_settings.gamma = 1.0
                sc.display.shading.background_type = "VIEWPORT"
                sc.display.shading.background_color = (0.905, 0.885, 0.855)
            except Exception as exc:  # pragma: no cover - view settings vary slightly between builds
                print("[sakura] review look setup skipped: " + str(exc), flush=True)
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
        }
        print(f"[sakura] {asset_id}: tris={exact_tris} dims={dims} glb={os.path.getsize(glb_path)}B "
              f"qaPass={summary[asset_id]['qaPass']} errors={len(summary[asset_id]['qaErrors'])} "
              f"warnings={len(summary[asset_id]['qaWarnings'])} ({time.time() - t0:.1f}s)", flush=True)
        for e in summary[asset_id]["qaErrors"]:
            print(f"    ERROR: {e}", flush=True)
        for w in summary[asset_id]["qaWarnings"]:
            print(f"    WARN:  {w}", flush=True)

    report_name = "blender-build-report.json" if not only else "blender-build-report.dev.json"
    report_path = os.path.join(qa_dir, report_name)
    with open(report_path, "w", encoding="utf-8") as f:
        json.dump(summary, f, indent=2)
    print("[sakura] report written: " + report_path, flush=True)
    print("@@JSON@@" + json.dumps({k: {"qaPass": v["qaPass"], "errors": v["qaErrors"], "warnings": v["qaWarnings"],
                                         "triangles": v["triangles"], "glbBytes": v["glbBytes"], "dims": v["boundsM"]["dimensions"]}
                                    for k, v in summary.items()}), flush=True)


if __name__ == "__main__":
    main()
