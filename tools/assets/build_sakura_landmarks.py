"""
Build the two Sakura Retreat hero landmarks in Blender 5.3 headless mode:

  zen_sand_garden (Habitat 02, bottom-left of the concept sheet)
    ~1.74 x 1.74 m rounded cream raked-sand pad, raised dark-cream contour rake ridges,
    one tall gumdrop boulder and one low boulder, mossy hillocks with plump leaf sprigs.

  cozy_tea_hut (Habitat 02, bottom-right of the concept sheet)
    ~1.55 x 1.40 x 1.20 m open-front gable retreat nook facing -Y: honey timber posts and
    planked deck, dusty-coral plank roof with overhang + rounded ridge/eave ribs, round
    timber purlin end, dark slatted back wall, plump cream daybed with bolster on a wood
    base, glowing paper lantern under the front gable, moss + leaf tufts at the foot.

Standards (same as tools/assets/build_moonbell_props.py + build_sakura_retreat_props.py):
  - 1 Blender unit = 1 metre, ground contact at z = 0.000 m, front faces -Y (glTF +Z).
  - Soft rounded pastel designer-toy geometry, smooth shading, baked vertex AO (COLOR_0).
  - One material per object, material names match content/materials.json verbatim.
  - Sources: assets/environment/sakura/<id>.blend
    Delivery: public/assets/environment/sakura/<id>.glb
  - Runs registered blender-asset-qa qa_check.py (profile='game', eps=0.001, tol=0.04)
    and review_shots.py (6-view material contact sheets).

Run:
  blender -b --factory-startup -P tools/assets/build_sakura_landmarks.py -- \
      --root "C:\\Users\\phcar\\Dioramates-worktrees\\sakura-h02"
Optional: --only zen_sand_garden,cozy_tea_hut   --skip-review
"""

import json
import math
import os
import sys
import time

import bmesh
import bpy
import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
import build_moonbell_props as base  # noqa: E402

# Reused, read-in-full Moonbell helpers (single implementation; materials extended below).
clear_scene = base.clear_scene
make_bmesh_sphere = base.make_bmesh_sphere
make_rounded_box = base.make_rounded_box
make_swept_tube = base.make_swept_tube
make_sculpted_leaf = base.make_sculpted_leaf
finalize_mesh = base.finalize_mesh
ground_objects = base.ground_objects
run_qa = base.run_qa

TAU = math.tau


# ───────────────────────────────────────────────────────────── MATERIALS

def _hex_rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))


# New Sakura Retreat materials, sRGB hex identical to content/palette.json / content/materials.json.
# bridge_wood, bridge_wood_dark, lantern_globe, nest_cushion, moss and leaf_a already exist in
# base.MAT_COLORS; extend the shared table before any material is created.
LANDMARK_MAT_HEX = {
    "roof_coral": "#DC9A84",
    "roof_coral_dark": "#C57D6B",
    "plaster_cream": "#F4E7CE",
    "basin_stone": "#CFC6B5",
    "basin_stone_dark": "#B0A796",
    "zen_sand": "#EFE0BF",
    "zen_sand_dark": "#DCC9A5",
}
base.MAT_COLORS.update({k: _hex_rgb(v) for k, v in LANDMARK_MAT_HEX.items()})


# ───────────────────────────────────────────────────────────── GEOMETRY HELPERS

def _merge_tmp(bm, tmp):
    me = bpy.data.meshes.new("_tmp_merge")
    tmp.to_mesh(me)
    tmp.free()
    bm.from_mesh(me)
    bpy.data.meshes.remove(me)


def make_lathe_solid(bm, center, profile, segs=28):
    """Revolve a (radius, z) profile around Z. Entries with r<=1e-6 become poles (closed solid)."""
    tmp = bmesh.new()
    cx, cy, cz = center
    rows = []
    for r, z in profile:
        if r <= 1e-6:
            rows.append(("pole", tmp.verts.new(Vector((cx, cy, cz + z)))))
        else:
            ring = [tmp.verts.new(Vector((cx + math.cos((i / segs) * TAU) * r,
                                          cy + math.sin((i / segs) * TAU) * r, cz + z)))
                    for i in range(segs)]
            rows.append(("ring", ring))
    for k in range(len(rows) - 1):
        at, a = rows[k]
        bt, b = rows[k + 1]
        if at == "pole" and bt == "ring":
            for i in range(segs):
                tmp.faces.new((a, b[i], b[(i + 1) % segs]))
        elif at == "ring" and bt == "pole":
            for i in range(segs):
                tmp.faces.new((a[i], b, a[(i + 1) % segs]))
        else:
            for i in range(segs):
                j = (i + 1) % segs
                tmp.faces.new((a[i], a[j], b[j], b[i]))
    bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
    _merge_tmp(bm, tmp)


def _rounded_rect_outline(hx, hy, rc, arc_steps=8, straight_steps=4):
    """CCW rounded-rectangle outline in XY with corner radius rc (all half-extents > rc)."""
    corners = [
        (hx - rc, -(hy - rc), math.radians(-90), math.radians(0)),
        (hx - rc, hy - rc, 0.0, math.radians(90)),
        (-(hx - rc), hy - rc, math.radians(90), math.radians(180)),
        (-(hx - rc), -(hy - rc), math.radians(180), math.radians(270)),
    ]
    pts = []
    for ci, (cx, cy, a0, a1) in enumerate(corners):
        arc = [(cx + math.cos(a0 + (a1 - a0) * k / arc_steps) * rc,
                cy + math.sin(a0 + (a1 - a0) * k / arc_steps) * rc) for k in range(arc_steps + 1)]
        pts.extend(arc)
        nx, ny, na0, _na1 = corners[(ci + 1) % 4]
        start = arc[-1]
        end = (nx + math.cos(na0) * rc, ny + math.sin(na0) * rc)
        for k in range(1, straight_steps):
            t = k / straight_steps
            pts.append((start[0] + (end[0] - start[0]) * t, start[1] + (end[1] - start[1]) * t))
    return pts


def make_rounded_slab(bm, hx, hy, height, rc=0.22, rb=0.018, rt=0.038,
                      arc_steps=8, straight_steps=4):
    """Plump rectangular pad with large plan corner radius and softly filleted top/bottom lips."""
    prof = [(rb, 0.0)]
    for k in range(1, 5):
        phi = (k / 4.0) * (math.pi * 0.5)
        prof.append((rb * (1.0 - math.sin(phi)), rb * (1.0 - math.cos(phi))))
    for k in range(0, 5):
        phi = (k / 4.0) * (math.pi * 0.5)
        prof.append((rt * (1.0 - math.cos(phi)), (height - rt) + rt * math.sin(phi)))
    tmp = bmesh.new()
    rings = []
    for d, z in prof:
        outline = _rounded_rect_outline(hx - d, hy - d, rc - d, arc_steps, straight_steps)
        rings.append([tmp.verts.new(Vector((x, y, z))) for (x, y) in outline])
    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        n = len(r0)
        for j in range(n):
            jn = (j + 1) % n
            tmp.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
    tmp.faces.new(list(reversed(rings[0])))
    tmp.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
    _merge_tmp(bm, tmp)


def make_closed_ridge(bm, pts, z_center, radius, radial_segs=8):
    """Closed rounded ridge tube swept along a closed XY polyline (vertical circular sections)."""
    n = len(pts)
    tmp = bmesh.new()
    rings = []
    for i, (x, y) in enumerate(pts):
        px, py = pts[(i - 1) % n]
        nx, ny = pts[(i + 1) % n]
        tx, ty = nx - px, ny - py
        tl = math.hypot(tx, ty) or 1.0
        tx, ty = tx / tl, ty / tl
        ox, oy = ty, -tx
        ring = []
        for s in range(radial_segs):
            a = (s / radial_segs) * TAU
            ring.append(tmp.verts.new(Vector((x + ox * math.cos(a) * radius,
                                              y + oy * math.cos(a) * radius,
                                              z_center + math.sin(a) * radius))))
        rings.append(ring)
    for i in range(n):
        r0, r1 = rings[i], rings[(i + 1) % n]
        for s in range(radial_segs):
            sn = (s + 1) % radial_segs
            tmp.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
    bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
    _merge_tmp(bm, tmp)


def make_fitted_boulder(bm, cx, cy, width, depth, height, bottom_z,
                        taper=0.36, lump_amp=0.03, lump_seed=1.0, segs=28, rings=18):
    """Moonbell gumdrop boulder re-fitted to exact metric bbox (width, depth, height)."""
    tmp = bmesh.new()
    base.make_boulder(tmp, (0.0, 0.0, 0.0), (1.0, 1.0, 1.0), segs=segs, rings=rings,
                      taper=taper, lump_amp=lump_amp, lump_seed=lump_seed)
    xs = [v.co.x for v in tmp.verts]
    ys = [v.co.y for v in tmp.verts]
    zs = [v.co.z for v in tmp.verts]
    x0, x1, y0, y1, z0, z1 = min(xs), max(xs), min(ys), max(ys), min(zs), max(zs)
    for v in tmp.verts:
        v.co.x = cx + (v.co.x - 0.5 * (x0 + x1)) / (x1 - x0) * width
        v.co.y = cy + (v.co.y - 0.5 * (y0 + y1)) / (y1 - y0) * depth
        v.co.z = bottom_z + (v.co.z - z0) / (z1 - z0) * height
    _merge_tmp(bm, tmp)


def add_moss_blob(bm, x, y, base_z, rx, ry, rz, flat_bottom=0.5, lump_amp=0.04,
                  lump_seed=1.0, embed=None, segs=18, rings=12):
    """Plump moss puff sitting on base_z (slightly embedded so it fuses with its support).

    Each puff gets a distinct embed depth derived from its seed so neighbouring flat undersides
    never share one coplanar plane (avoids hidden z-fighting inside the sand pad).
    """
    if embed is None:
        # 3 mm embed steps: every overlapping neighbour in a cluster sits on a distinct plane.
        embed = 0.010 + 0.0030 * (lump_seed % 9)
    cz = base_z + rz * (1.0 - flat_bottom * 0.72) - embed
    make_bmesh_sphere(bm, (x, y, cz), (rx, ry, rz), segs=segs, rings=rings,
                      flat_bottom=flat_bottom, lump_amp=lump_amp, lump_seed=lump_seed)


def add_leaf(bm, x, y, z, length, width, thickness=0.028, yaw=0.0, pitch=0.8,
             bend=0.32, fold=0.16, steps=8):
    make_sculpted_leaf(bm, (x, y, z), length, width, thickness,
                       yaw=yaw, pitch=pitch, bend=bend, fold=fold, steps=steps)


# ───────────────────────────────────────────────────────────── ZEN SAND GARDEN

ZEN_PAD_H = 0.060
ZEN_ROCK_L = (-0.26, 0.02)
ZEN_ROCK_M = (0.32, -0.12)


def _rake_field(x, y):
    """Soft-min distance field around the two boulders -> nested non-crossing rake contours."""
    d_l = np.sqrt((x - ZEN_ROCK_L[0]) ** 2 + ((y - ZEN_ROCK_L[1]) / 1.20) ** 2) - 0.20
    d_m = np.sqrt((x - ZEN_ROCK_M[0]) ** 2 + ((y - ZEN_ROCK_M[1]) / 1.20) ** 2) - 0.11
    m = np.minimum(d_l, d_m)
    tau = 0.06
    return m - tau * np.log(np.exp(-(d_l - m) / tau) + np.exp(-(d_m - m) / tau))


def _rake_loops(level, dom=0.86, step=0.010):
    """Marching squares contour extraction (returns closed polylines in XY)."""
    xs = np.arange(-dom, dom + 1e-9, step)
    ys = xs.copy()
    X, Y = np.meshgrid(xs, ys)
    V = _rake_field(X, Y)
    H, W = V.shape
    adj = {}

    def add(a, b):
        adj.setdefault(a, []).append(b)
        adj.setdefault(b, []).append(a)

    def interp(va, vb):
        return max(0.0, min(1.0, (level - va) / (vb - va)))

    for iy in range(H - 1):
        for ix in range(W - 1):
            v00 = V[iy, ix]
            v10 = V[iy, ix + 1]
            v11 = V[iy + 1, ix + 1]
            v01 = V[iy + 1, ix]
            pts = []
            if (v00 - level) * (v10 - level) < 0:
                pts.append(("h", ix, iy, (xs[ix] + interp(v00, v10) * step, ys[iy])))
            if (v10 - level) * (v11 - level) < 0:
                pts.append(("v", ix + 1, iy, (xs[ix + 1], ys[iy] + interp(v10, v11) * step)))
            if (v01 - level) * (v11 - level) < 0:
                pts.append(("h", ix, iy + 1, (xs[ix] + interp(v01, v11) * step, ys[iy + 1])))
            if (v00 - level) * (v01 - level) < 0:
                pts.append(("v", ix, iy, (xs[ix], ys[iy] + interp(v00, v01) * step)))
            if len(pts) == 2:
                add(pts[0][:3], pts[1][:3])
            elif len(pts) == 4:
                # Ambiguous saddle cell: pair crossings in boundary order (bottom, right, top, left)
                # using the cell-centre mean, matching the contour prototype.
                center = (v00 + v10 + v11 + v01) / 4.0
                b, r, t, l = pts[0][:3], pts[1][:3], pts[2][:3], pts[3][:3]
                if (v00 > level) == (center > level):
                    add(b, r)
                    add(t, l)
                else:
                    add(l, b)
                    add(r, t)

    seen = set()
    loops = []
    for s in adj:
        if s in seen:
            continue
        loop = []
        prev = None
        cur = s
        while cur not in seen:
            seen.add(cur)
            loop.append(cur)
            nxt = [n for n in adj[cur] if n != prev]
            if not nxt:
                break
            prev, cur = cur, nxt[0]
        if len(loop) < 12:
            continue
        coords = []
        for d, ix, iy in loop:
            if d == "h":
                coords.append((-dom + (ix + 0.5) * step, -dom + iy * step))
            else:
                coords.append((-dom + ix * step, -dom + (iy + 0.5) * step))
        loops.append(coords)
    return loops


def _resample_closed(pts, target):
    n = len(pts)
    if n <= target:
        return pts
    out = []
    for k in range(target):
        f = k * n / target
        i = int(f)
        t = f - i
        p0, p1 = pts[i % n], pts[(i + 1) % n]
        out.append((p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t))
    return out


def build_zen_sand_garden():
    bm_pad = bmesh.new()
    bm_rings = bmesh.new()
    bm_large = bmesh.new()
    bm_medium = bmesh.new()
    bm_moss = bmesh.new()
    bm_leaf = bmesh.new()

    # 1. Rounded cream sand pad: 1.74 x 1.74 x 0.06 m, big soft plan corners + puffy lips.
    make_rounded_slab(bm_pad, 0.87, 0.87, ZEN_PAD_H, rc=0.22, rb=0.018, rt=0.038,
                      arc_steps=8, straight_steps=4)

    # 2. Raised concentric rake ridges: contour levels of the soft-min field -> two inner
    #    rings hugging each boulder and five merged ripples wrapping both rocks.
    ridge_r = 0.026
    ridge_z = ZEN_PAD_H - 0.011  # crest = pad_top + 0.015 m
    ring_count = 0
    for level in (0.075, 0.145, 0.205, 0.265, 0.325, 0.365):
        for loop in _rake_loops(level):
            pts = _resample_closed(loop, 220)
            make_closed_ridge(bm_rings, pts, ridge_z, ridge_r, radial_segs=8)
            ring_count += 1
    print(f"[landmarks] zen rake ridges: {ring_count}", flush=True)

    # 3. Two smooth gumdrop boulders (large = light basin_stone, medium = deeper basin_stone_dark).
    make_fitted_boulder(bm_large, ZEN_ROCK_L[0], ZEN_ROCK_L[1], width=0.46, depth=0.43,
                        height=0.50, bottom_z=0.045, taper=0.36, lump_amp=0.032, lump_seed=2.3)
    make_fitted_boulder(bm_medium, ZEN_ROCK_M[0], ZEN_ROCK_M[1], width=0.28, depth=0.265,
                        height=0.315, bottom_z=0.045, taper=0.33, lump_amp=0.028, lump_seed=5.7)

    # 4. Mossy corner hillocks (back-left is the taller mound carrying the leafy sprig).
    #    Back-left hillock
    add_moss_blob(bm_moss, -0.665, 0.585, ZEN_PAD_H, 0.155, 0.145, 0.105, 0.55, 0.04, 1.3)
    add_moss_blob(bm_moss, -0.600, 0.535, ZEN_PAD_H, 0.115, 0.110, 0.095, 0.55, 0.045, 2.1)
    add_moss_blob(bm_moss, -0.645, 0.605, ZEN_PAD_H, 0.085, 0.082, 0.075, 0.55, 0.04, 3.4)
    add_moss_blob(bm_moss, -0.735, 0.560, ZEN_PAD_H, 0.085, 0.085, 0.070, 0.55, 0.04, 4.2)
    #    Back-right tuft
    add_moss_blob(bm_moss, 0.630, 0.600, ZEN_PAD_H, 0.140, 0.130, 0.105, 0.55, 0.04, 5.1)
    add_moss_blob(bm_moss, 0.550, 0.550, ZEN_PAD_H, 0.095, 0.095, 0.085, 0.55, 0.04, 6.3)
    add_moss_blob(bm_moss, 0.715, 0.550, ZEN_PAD_H, 0.080, 0.090, 0.075, 0.55, 0.04, 7.2)
    add_moss_blob(bm_moss, 0.600, 0.660, ZEN_PAD_H, 0.090, 0.080, 0.070, 0.55, 0.04, 8.1)
    #    Front-left tuft
    add_moss_blob(bm_moss, -0.655, -0.600, ZEN_PAD_H, 0.135, 0.125, 0.105, 0.55, 0.04, 9.3)
    add_moss_blob(bm_moss, -0.575, -0.560, ZEN_PAD_H, 0.100, 0.095, 0.085, 0.55, 0.04, 10.2)
    add_moss_blob(bm_moss, -0.735, -0.530, ZEN_PAD_H, 0.085, 0.085, 0.075, 0.55, 0.04, 11.4)
    add_moss_blob(bm_moss, -0.620, -0.670, ZEN_PAD_H, 0.085, 0.080, 0.070, 0.55, 0.04, 12.6)
    #    Front-right small tuft
    add_moss_blob(bm_moss, 0.670, -0.600, ZEN_PAD_H, 0.120, 0.115, 0.090, 0.55, 0.04, 13.2)
    add_moss_blob(bm_moss, 0.580, -0.550, ZEN_PAD_H, 0.085, 0.085, 0.075, 0.55, 0.04, 14.1)
    add_moss_blob(bm_moss, 0.735, -0.520, ZEN_PAD_H, 0.075, 0.080, 0.070, 0.55, 0.04, 15.3)

    # 5. Leafy sprigs: graceful fan rising from the back-left hillock (tallest tips define
    #    the ~0.62 m overall height) plus low leafy accents on the other corners.
    #    Back-left fan (outward back-left, root buried in the mound)
    add_leaf(bm_leaf, -0.640, 0.590, 0.175, 0.500, 0.105, 0.030, yaw=0.45, pitch=1.12, bend=0.26, fold=0.16)
    add_leaf(bm_leaf, -0.600, 0.580, 0.185, 0.470, 0.100, 0.030, yaw=0.05, pitch=1.05, bend=0.30, fold=0.16)
    add_leaf(bm_leaf, -0.610, 0.570, 0.160, 0.360, 0.092, 0.028, yaw=-0.55, pitch=0.90, bend=0.33, fold=0.16)
    add_leaf(bm_leaf, -0.680, 0.560, 0.140, 0.270, 0.085, 0.027, yaw=0.75, pitch=0.72, bend=0.34, fold=0.16)
    add_leaf(bm_leaf, -0.670, 0.550, 0.125, 0.220, 0.082, 0.026, yaw=2.60, pitch=0.55, bend=0.35, fold=0.16)
    #    Back-right accents
    add_leaf(bm_leaf, 0.600, 0.605, 0.165, 0.240, 0.078, 0.026, yaw=-0.50, pitch=0.90, bend=0.32, fold=0.16)
    add_leaf(bm_leaf, 0.620, 0.600, 0.150, 0.220, 0.076, 0.026, yaw=2.90, pitch=0.68, bend=0.34, fold=0.16)
    #    Front-left accents
    add_leaf(bm_leaf, -0.650, -0.600, 0.135, 0.250, 0.080, 0.026, yaw=2.35, pitch=0.68, bend=0.34, fold=0.16)
    add_leaf(bm_leaf, -0.700, -0.560, 0.120, 0.170, 0.072, 0.025, yaw=1.60, pitch=0.55, bend=0.36, fold=0.16)
    add_leaf(bm_leaf, -0.610, -0.570, 0.140, 0.210, 0.076, 0.026, yaw=0.30, pitch=0.86, bend=0.32, fold=0.16)
    #    Front-right accent
    add_leaf(bm_leaf, 0.670, -0.600, 0.130, 0.220, 0.076, 0.026, yaw=-2.40, pitch=0.70, bend=0.34, fold=0.16)
    add_leaf(bm_leaf, 0.690, -0.560, 0.115, 0.180, 0.070, 0.025, yaw=-1.10, pitch=0.62, bend=0.35, fold=0.16)

    objs = [
        finalize_mesh(bm_pad, "Zen_SandPad", "zen_sand", ground_ao=0.30, down_ao=0.10),
        finalize_mesh(bm_rings, "Zen_RakeRings", "zen_sand_dark", ground_ao=0.10, down_ao=0.05),
        finalize_mesh(bm_large, "Zen_Boulder_Large", "basin_stone", ground_ao=0.34),
        finalize_mesh(bm_medium, "Zen_Boulder_Medium", "basin_stone_dark", ground_ao=0.34),
        finalize_mesh(bm_moss, "Zen_MossTufts", "moss", ground_ao=0.24, down_ao=0.12),
        finalize_mesh(bm_leaf, "Zen_LeafSprigs", "leaf_a", ground_ao=0.16),
    ]
    ground_objects(objs, 0.0)

    # Fit the leafy sprig's tallest tip to the designed 0.62 m landmark height (tiny rigid lift).
    leaf_ob = objs[5]
    max_z = max(v.co.z for v in leaf_ob.data.vertices)
    dz = 0.620 - max_z
    print(f"[landmarks] zen raw leaf max z={max_z:.4f} -> lift {dz:+.4f}", flush=True)
    for v in leaf_ob.data.vertices:
        v.co.z += dz
    leaf_ob.data.update()
    return objs


# ───────────────────────────────────────────────────────────── COZY TEA HUT

HUT_ALPHA = math.radians(22.0)
HUT_TAN = math.tan(HUT_ALPHA)
HUT_COS = math.cos(HUT_ALPHA)
HUT_SIN = math.sin(HUT_ALPHA)
HUT_Z_RIDGE = 1.125          # roof mid-plane at ridge (x=0)
HUT_T_HALF = 0.034           # half thickness of roof planks
HUT_UNDER = HUT_T_HALF / HUT_COS  # vertical half thickness
HUT_PLANKS = []


def _roof_under_z(x):
    return HUT_Z_RIDGE - abs(x) * HUT_TAN - HUT_UNDER


def _roof_top_z(x):
    return HUT_Z_RIDGE - abs(x) * HUT_TAN + HUT_UNDER


def build_cozy_tea_hut():
    bm_planks = bmesh.new()      # roof_coral
    bm_ribs = bmesh.new()        # roof_coral_dark
    bm_posts = bmesh.new()       # bridge_wood
    bm_beams = bmesh.new()       # bridge_wood_dark
    bm_slats = bmesh.new()       # bridge_wood_dark
    bm_deck_base = bmesh.new()   # bridge_wood_dark
    bm_deck = bmesh.new()        # bridge_wood
    bm_fascia = bmesh.new()      # bridge_wood
    bm_bed_base = bmesh.new()    # bridge_wood_dark
    bm_cushion = bmesh.new()     # nest_cushion
    bm_bolster = bmesh.new()     # plaster_cream
    bm_globe = bmesh.new()       # lantern_globe
    bm_fittings = bmesh.new()    # bridge_wood_dark
    bm_moss = bmesh.new()        # moss
    bm_leaf = bmesh.new()        # leaf_a

    # ── Roof: gabled dusty-coral plank canopy, ridge along Y, generous overhang all round.
    n_boards = 4
    board_w = 0.332
    board_gap = 0.021
    total_y = n_boards * board_w + (n_boards - 1) * board_gap  # 1.391
    y_centers = [-(total_y / 2.0) + board_w / 2.0 + i * (board_w + board_gap) for i in range(n_boards)]
    u0 = -0.030
    u1 = 0.818
    u_len = u1 - u0
    u_c = 0.5 * (u0 + u1)
    for side in (-1.0, 1.0):
        cx = side * u_c * HUT_COS
        cz = HUT_Z_RIDGE - u_c * HUT_SIN
        for yc in y_centers:
            make_rounded_box(bm_planks, (cx, yc, cz), (u_len, board_w, 2.0 * HUT_T_HALF),
                             bevel=0.027, segs=4, rot_euler=(0.0, side * HUT_ALPHA, 0.0))
        # Continuous roof underlay beneath the planks: fills the 21 mm board grooves with a
        # shadowed coral bed (no see-through to the sky) and gives the gable a clean ceiling.
        off = -0.012
        cx_u = side * (u_c * HUT_COS + off * HUT_SIN)
        cz_u = HUT_Z_RIDGE - u_c * HUT_SIN + off * HUT_COS
        make_rounded_box(bm_planks, (cx_u, 0.0, cz_u), (u_len * 0.995, total_y - 0.010, 0.052),
                         bevel=0.018, segs=3, rot_euler=(0.0, side * HUT_ALPHA, 0.0))
    # Fat rounded ridge rib (top 1.196 m) running the full depth, caps flush at y = +/-0.699.
    rr = 0.058
    y_end = 0.700 - 0.85 * rr
    make_swept_tube(bm_ribs, [(0.0, -y_end, 1.138), (0.0, -0.2, 1.138), (0.0, 0.2, 1.138), (0.0, y_end, 1.138)],
                    [rr, rr, rr, rr], radial_segs=18, cap_rings=3)
    # Rounded eave lip rolls tucked under the plank noses (soft rolled drip edge, width 1.556 m).
    er = 0.030
    ye = 0.695 - 0.85 * er
    for side in (-1.0, 1.0):
        make_swept_tube(bm_ribs, [(side * 0.748, -ye, 0.797), (side * 0.748, -0.2, 0.797),
                                  (side * 0.748, 0.2, 0.797), (side * 0.748, ye, 0.797)],
                        [er, er, er, er], radial_segs=14, cap_rings=2)

    # ── Chunky rounded timber posts at the four corners (ground to roof underside).
    post_xy = [(-0.545, -0.390), (0.545, -0.390), (-0.545, 0.475), (0.545, 0.475)]
    for (px, py) in post_xy:
        make_rounded_box(bm_posts, (px, py, 0.430), (0.155, 0.155, 0.860), bevel=0.046, segs=5)

    # ── Structural timber: two side top plates + back wall plate + round ridge purlin (log end
    #    peeking under the front gable, as in the concept).
    for side in (-1.0, 1.0):
        make_rounded_box(bm_beams, (side * 0.548, 0.040, 0.845), (0.115, 1.080, 0.100), bevel=0.030, segs=4)
    make_rounded_box(bm_beams, (0.0, 0.505, 0.845), (1.240, 0.085, 0.085), bevel=0.028, segs=4)
    pr = 0.055
    make_swept_tube(bm_beams, [(0.0, -0.645, 1.036), (0.0, -0.25, 1.036), (0.0, 0.20, 1.036), (0.0, 0.600, 1.036)],
                    [pr, pr, pr, pr], radial_segs=18, cap_rings=3)

    # ── Warm wood slat back wall: 12 plump vertical slats following the gable underside.
    n_slats = 12
    slat_w = 0.086
    slat_gap = 0.008
    slat_span = n_slats * slat_w + (n_slats - 1) * slat_gap  # 1.120
    slat_th = 0.046
    slat_y = 0.548
    for i in range(n_slats):
        xc = -slat_span / 2.0 + slat_w / 2.0 + i * (slat_w + slat_gap)
        inner_edge = max(0.0, abs(xc) - slat_w / 2.0)
        top_z = _roof_under_z(inner_edge) + 0.012  # tucked 12 mm into roof underside
        bot_z = 0.025
        h = top_z - bot_z
        make_rounded_box(bm_slats, (xc, slat_y, bot_z + h / 2.0), (slat_w, slat_th, h), bevel=0.016, segs=3)

    # ── Raised planked floor between the posts on a grounded dark timber plinth.
    make_rounded_box(bm_deck_base, (0.0, 0.040, 0.0725), (0.940, 0.980, 0.145), bevel=0.028, segs=4)
    n_deck = 5
    deck_span = 0.930
    deck_gap = 0.008
    deck_w = (deck_span - (n_deck - 1) * deck_gap) / n_deck
    for i in range(n_deck):
        xc = -deck_span / 2.0 + deck_w / 2.0 + i * (deck_w + deck_gap)
        make_rounded_box(bm_deck, (xc, 0.0375, 0.1725), (deck_w, 0.985, 0.065), bevel=0.018, segs=3)
    # Thick rounded front apron beam bridging the two front posts.
    make_rounded_box(bm_fascia, (0.0, -0.490, 0.150), (0.980, 0.090, 0.105), bevel=0.030, segs=4)

    # ── Daybed: low wood tray + plump nest_cushion mattress + rolled plaster_cream bolster.
    make_rounded_box(bm_bed_base, (0.0, 0.030, 0.2390), (0.840, 0.660, 0.075), bevel=0.026, segs=4)
    make_rounded_box(bm_cushion, (0.0, 0.030, 0.3535), (0.820, 0.640, 0.170), bevel=0.070, segs=6)
    br = 0.082
    bx_end = 0.320 - 0.85 * br
    make_swept_tube(bm_bolster, [(-bx_end, 0.255, 0.4855), (-0.12, 0.255, 0.4855), (0.12, 0.255, 0.4855), (bx_end, 0.255, 0.4855)],
                    [br, br, br, br], radial_segs=18, cap_rings=3)

    # ── Glowing paper lantern hanging front-left under the front gable overhang.
    gx, gy, gz = -0.325, -0.525, 0.735
    globe_profile = [
        (0.0, -0.105), (0.036, -0.102), (0.067, -0.092), (0.091, -0.074), (0.106, -0.050),
        (0.112, -0.022), (0.110, 0.008), (0.099, 0.040), (0.080, 0.070), (0.058, 0.092),
        (0.034, 0.104), (0.0, 0.108),
    ]
    lathe_profile = [(max(0.0, r), z) for (r, z) in reversed(globe_profile)]
    make_lathe_solid(bm_globe, (gx, gy, gz), lathe_profile, segs=30)
    # Dark wood cap, neck, roof rosette, curved hook and underside finial.
    make_bmesh_sphere(bm_fittings, (gx, gy, 0.847), (0.072, 0.072, 0.031), segs=20, rings=10, flat_bottom=0.35)
    make_bmesh_sphere(bm_fittings, (gx, gy, 0.866), (0.037, 0.037, 0.024), segs=16, rings=9)
    make_bmesh_sphere(bm_fittings, (gx, gy, 0.952), (0.036, 0.036, 0.016), segs=16, rings=9)
    make_swept_tube(bm_fittings,
                    [(gx, gy, 0.882), (gx, gy, 0.902), (gx - 0.012, gy, 0.919), (gx, gy, 0.938), (gx, gy, 0.965)],
                    [0.012, 0.012, 0.014, 0.013, 0.012], radial_segs=10, cap_rings=2)
    make_bmesh_sphere(bm_fittings, (gx, gy, 0.636), (0.032, 0.032, 0.026), segs=16, rings=9)

    # ── Moss + leaf tufts hugging the four post feet (grounded, inside the roof footprint).
    #    Left-front cluster
    add_moss_blob(bm_moss, -0.680, -0.375, 0.0, 0.090, 0.088, 0.075, 0.45, 0.045, 1.2, embed=0.0)
    add_moss_blob(bm_moss, -0.655, -0.475, 0.0, 0.075, 0.070, 0.062, 0.45, 0.045, 2.4, embed=0.0)
    add_moss_blob(bm_moss, -0.615, -0.325, 0.0, 0.065, 0.065, 0.055, 0.45, 0.045, 3.3, embed=0.0)
    add_leaf(bm_leaf, -0.670, -0.390, 0.070, 0.170, 0.068, 0.024, yaw=2.35, pitch=0.62, bend=0.36, fold=0.16)
    add_leaf(bm_leaf, -0.700, -0.420, 0.075, 0.170, 0.064, 0.023, yaw=0.55, pitch=0.78, bend=0.33, fold=0.16)
    add_leaf(bm_leaf, -0.665, -0.400, 0.075, 0.160, 0.064, 0.024, yaw=0.15, pitch=0.95, bend=0.30, fold=0.16)
    add_leaf(bm_leaf, -0.660, -0.420, 0.060, 0.150, 0.060, 0.023, yaw=2.90, pitch=0.55, bend=0.36, fold=0.16)
    #    Right-front cluster
    add_moss_blob(bm_moss, 0.685, -0.360, 0.0, 0.085, 0.085, 0.080, 0.45, 0.045, 4.1, embed=0.0)
    add_moss_blob(bm_moss, 0.665, -0.465, 0.0, 0.078, 0.075, 0.065, 0.45, 0.045, 5.2, embed=0.0)
    add_moss_blob(bm_moss, 0.600, -0.500, 0.0, 0.070, 0.068, 0.058, 0.45, 0.045, 6.4, embed=0.0)
    add_leaf(bm_leaf, 0.670, -0.390, 0.070, 0.170, 0.068, 0.024, yaw=-2.35, pitch=0.62, bend=0.36, fold=0.16)
    add_leaf(bm_leaf, 0.690, -0.360, 0.070, 0.120, 0.058, 0.022, yaw=-1.15, pitch=0.82, bend=0.30, fold=0.16)
    add_leaf(bm_leaf, 0.665, -0.400, 0.072, 0.160, 0.062, 0.023, yaw=-0.25, pitch=0.92, bend=0.30, fold=0.16)
    add_leaf(bm_leaf, 0.660, -0.420, 0.060, 0.150, 0.060, 0.023, yaw=-2.90, pitch=0.55, bend=0.36, fold=0.16)
    #    Right-back cluster (peeks around the right post/under the eave)
    add_moss_blob(bm_moss, 0.700, 0.440, 0.0, 0.070, 0.075, 0.068, 0.45, 0.045, 7.1, embed=0.0)
    add_moss_blob(bm_moss, 0.655, 0.390, 0.0, 0.075, 0.075, 0.070, 0.45, 0.045, 8.3, embed=0.0)
    add_moss_blob(bm_moss, 0.720, 0.350, 0.0, 0.050, 0.050, 0.045, 0.45, 0.045, 9.2, embed=0.0)
    add_leaf(bm_leaf, 0.685, 0.430, 0.085, 0.200, 0.066, 0.024, yaw=-0.60, pitch=0.85, bend=0.30, fold=0.16)
    add_leaf(bm_leaf, 0.685, 0.430, 0.080, 0.120, 0.056, 0.022, yaw=-1.35, pitch=0.80, bend=0.33, fold=0.16)
    add_leaf(bm_leaf, 0.675, 0.440, 0.080, 0.170, 0.062, 0.023, yaw=0.25, pitch=0.90, bend=0.30, fold=0.16)
    #    Left-back cluster
    add_moss_blob(bm_moss, -0.700, 0.430, 0.0, 0.070, 0.078, 0.070, 0.45, 0.045, 10.4, embed=0.0)
    add_moss_blob(bm_moss, -0.645, 0.385, 0.0, 0.072, 0.072, 0.062, 0.45, 0.045, 11.2, embed=0.0)
    add_leaf(bm_leaf, -0.690, 0.430, 0.085, 0.200, 0.066, 0.024, yaw=0.60, pitch=0.85, bend=0.30, fold=0.16)
    add_leaf(bm_leaf, -0.670, 0.430, 0.080, 0.150, 0.060, 0.023, yaw=1.00, pitch=0.72, bend=0.32, fold=0.16)
    add_leaf(bm_leaf, -0.675, 0.440, 0.080, 0.170, 0.062, 0.023, yaw=-0.10, pitch=0.90, bend=0.30, fold=0.16)

    objs = [
        finalize_mesh(bm_planks, "Hut_Roof_Planks", "roof_coral", ground_ao=0.10, down_ao=0.22),
        finalize_mesh(bm_ribs, "Hut_Roof_Ribs", "roof_coral_dark", ground_ao=0.08, down_ao=0.20),
        finalize_mesh(bm_posts, "Hut_Posts", "bridge_wood", ground_ao=0.34),
        finalize_mesh(bm_beams, "Hut_Beams", "bridge_wood_dark", ground_ao=0.22),
        finalize_mesh(bm_slats, "Hut_BackWall_Slats", "bridge_wood_dark", ground_ao=0.28),
        finalize_mesh(bm_deck_base, "Hut_Deck_Plinth", "bridge_wood_dark", ground_ao=0.38),
        finalize_mesh(bm_deck, "Hut_Deck_Planks", "bridge_wood", ground_ao=0.22),
        finalize_mesh(bm_fascia, "Hut_Deck_Fascia", "bridge_wood", ground_ao=0.26),
        finalize_mesh(bm_bed_base, "Hut_Daybed_Base", "bridge_wood_dark", ground_ao=0.26),
        finalize_mesh(bm_cushion, "Hut_Daybed_Cushion", "nest_cushion", ground_ao=0.16),
        finalize_mesh(bm_bolster, "Hut_Daybed_Bolster", "plaster_cream", ground_ao=0.14),
        finalize_mesh(bm_globe, "Hut_Lantern_Globe", "lantern_globe", ground_ao=0.0, down_ao=0.0),
        finalize_mesh(bm_fittings, "Hut_Lantern_Fittings", "bridge_wood_dark", ground_ao=0.08),
        finalize_mesh(bm_moss, "Hut_MossTufts", "moss", ground_ao=0.26, down_ao=0.12),
        finalize_mesh(bm_leaf, "Hut_LeafTufts", "leaf_a", ground_ao=0.18),
    ]
    ground_objects(objs, 0.0)
    return objs


ASSETS = {
    "zen_sand_garden": build_zen_sand_garden,
    "cozy_tea_hut": build_cozy_tea_hut,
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
    for d in (blend_dir, glb_dir, qa_dir):
        os.makedirs(d, exist_ok=True)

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
        print(f"[landmarks] === building {asset_id} ===", flush=True)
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
        per_obj = []
        for ob in objs:
            pts = [ob.matrix_world @ v.co for v in ob.data.vertices]
            lo = [min(p[k] for p in pts) for k in range(3)]
            hi = [max(p[k] for p in pts) for k in range(3)]
            per_obj.append({
                "name": ob.name,
                "material": ob.data.materials[0].name,
                "triangles": sum(len(p.vertices) - 2 for p in ob.data.polygons),
                "islands": qa_res.get("objects", {}).get(ob.name, {}).get("islands"),
                "boundsM": {"min": [round(x, 4) for x in lo], "max": [round(x, 4) for x in hi]},
            })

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
            # Readable pastel review sheets (review-only scene settings; .blend already saved).
            sc = bpy.context.scene
            try:
                sc.view_settings.view_transform = "Standard"
                sc.view_settings.look = "None"
                sc.view_settings.exposure = 0.0
                sc.view_settings.gamma = 1.0
                sc.display.shading.background_type = "VIEWPORT"
                sc.display.shading.background_color = (0.905, 0.885, 0.855)
            except Exception as exc:  # pragma: no cover
                print("[landmarks] review look setup skipped: " + str(exc), flush=True)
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
            "qaGroundZM": qa_res.get("ground_z"),
            "perObject": per_obj,
        }
        print(f"[landmarks] {asset_id}: tris={exact_tris} dims={dims} glb={os.path.getsize(glb_path)}B "
              f"qaPass={summary[asset_id]['qaPass']} errors={len(summary[asset_id]['qaErrors'])} "
              f"warnings={len(summary[asset_id]['qaWarnings'])} ({time.time() - t0:.1f}s)", flush=True)
        for e in summary[asset_id]["qaErrors"]:
            print(f"    ERROR: {e}", flush=True)
        for w in summary[asset_id]["qaWarnings"]:
            print(f"    WARN:  {w}", flush=True)
        for po in per_obj:
            print(f"    {po['name']:<22} {po['material']:<18} tris={po['triangles']:<6} islands={po['islands']}", flush=True)

    report_name = "blender-build-report.landmarks.json" if not only else "blender-build-report.landmarks.dev.json"
    report_path = os.path.join(qa_dir, report_name)
    with open(report_path, "w", encoding="utf-8") as f:
        json.dump(summary, f, indent=2)
    print("[landmarks] report written: " + report_path, flush=True)
    print("@@JSON@@" + json.dumps({k: {"qaPass": v["qaPass"], "errors": v["qaErrors"], "warnings": v["qaWarnings"],
                                         "triangles": v["triangles"], "glbBytes": v["glbBytes"], "dims": v["boundsM"]["dimensions"]}
                                    for k, v in summary.items()}), flush=True)


if __name__ == "__main__":
    main()
