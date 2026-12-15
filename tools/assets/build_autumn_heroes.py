"""
Build the four reusable designer-toy hero props for Habitat 03: Autumn Hollow
in Blender 5.3 headless mode.

  woodland_waterfall  ~1.10 x 0.90 x 1.30 m  stacked lavender-grey boulders (tall left, medium right,
                      overhanging top cap) with a thick autumn waterfall sheet pouring from the top
                      notch down the front into a small foam pool; orange/gold foliage tufts tucked
                      between the rocks and a few tiny yellow flowers.
  woodland_bridge     ~1.31 x 1.065 x 0.435 m rustic arched footbridge over a stream; EXACT H02
                      walkable-deck geometry (span 1.36, clear deck width 0.84, deck top arch
                      0.025 -> 0.125, arch 0.10, flat walkable top following arch_z) in alternating
                      honey-oak planks / bark stringers / chunky corner posts with bark caps and
                      sagging tan rope rails at ~0.36 m rail height. No water mesh; open central lane.
  hollow_log_retreat  ~1.32 x 0.95 x 0.98 m cozy resting hollow log: thick rounded bark arch portal
                      around a deep dark hollow, cream cushion + corally checked blanket + rounded
                      bolster, a warm hanging paper lantern, moss + autumn leaves on top and two
                      red-capped spotted mushrooms outside at the front-right.
  lantern_post        ~0.44 x 0.40 x 1.10 m rustic garden lantern post: rounded stone foot, tapered
                      warm-wood post, short forward arm, rope hanger and a chunky glowing paper
                      lantern in a dark wood / pale wood frame, with a small moss + leaf accent.

Standards (identical to tools/assets/build_moonbell_props.py + build_sakura_retreat_props.py):
- 1 Blender unit = 1 metre; ground contact at z = 0.000 m; the front faces -Y in Blender (glTF +Z).
- Soft rounded designer-toy forms, smooth shading, baked soft vertex AO (COLOR_0).
- One material per mesh object; material names are verbatim keys of content/materials.json so the
  runtime maps them into the shared world shader + live palette.
- Editable .blend sources: assets/environment/autumn/<id>.blend
  Delivery .glb:          public/assets/environment/autumn/<id>.glb
- Runs the registered blender-asset-qa qa_check.py (profile='game', eps=0.001, tol=0.04) and
  renders 6-view material review sheets (review_shots.py) to reports/autumn-hollow/blender-qa/.

Reuses the proven H01/H02 helpers by importing tools/assets/build_moonbell_props.py (no shared
files are modified; the additional local helpers below follow build_sakura_retreat_props.py /
build_sakura_landmarks.py and are copied into this script on purpose).

Run:
  blender -b --factory-startup -P tools/assets/build_autumn_heroes.py -- \
      --root "C:\\Users\\phcar\\Dioramates-worktrees\\autumn-h03"
Optional: --only id1,id2   --skip-review
"""

import hashlib
import json
import math
import os
import struct
import sys
import time

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
import build_moonbell_props as base  # noqa: E402

# Reused, read-in-full Moonbell helpers (single implementation).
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


# ───────────────────────────────────────────────────────────── MATERIALS
# sRGB hex values copied 1:1 from content/palette.json. The material -> colour key links come from
# content/materials.json (including `extends` chains); main() cross-checks AUTUMN_MAT_HEX against
# both files so the Workbench review sheets can never drift from the real palette.

def _hex_rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))


AUTUMN_MAT_HEX = {
    # New Autumn Hollow materials added to content/materials.json + content/palette.json.
    "pumpkin_orange": "#F39A4E",
    "pumpkin_orange_dark": "#DD7E3A",
    "pumpkin_stem": "#86A05B",
    "rope_tan": "#D9B98A",
    "acorn_nut": "#D8A35D",
    "acorn_cap": "#8E5E42",
    "hollow_bark_shadow": "#5F4237",
    "autumn_waterfall_sheet": "#86D2D4",   # resolved colour: autumn_water_shallow
    "autumn_basin_water": "#86D2D4",       # resolved colour: autumn_water_shallow
    # Existing content materials used by the H03 heroes. Listed here (and overriding the shared
    # table) so every Workbench review colour is the exact content/palette.json hex; e.g. the
    # Moonbell table stores nest_cushion as #F7D59C while the palette value is #F7D79E.
    "bark": "#AE8160",
    "bark_dark": "#8E664B",
    "bridge_wood": "#D3A679",
    "bridge_wood_dark": "#B5865B",
    "stone": "#BDB7CE",
    "stone_light": "#D6D1E2",
    "stone_dark": "#9A94AE",
    "moss": "#94C973",
    "wood_ring": "#E8CFA6",
    "lantern_globe": "#FFF0B8",            # rendered colour: palette lantern_glow
    "nest_cushion": "#F7D79E",
    "nest_dome": "#F5E6CF",
    "mush_cap": "#F27D66",
    "mush_spot": "#FFF6EA",
    "mush_stem": "#F6E7D2",
    "leaf_autumn_a": "#F2A55E",
    "leaf_autumn_b": "#F6C468",
    "leaf_autumn_c": "#E57C5C",
    "roof_coral": "#DC9A84",
    "waterfall_foam": "#EAF8FA",           # rendered colour: palette water_foam
    "petal_yellow": "#FFD96F",
    "flower_center": "#FFC75A",
}
base.MAT_COLORS.update({k: _hex_rgb(v) for k, v in AUTUMN_MAT_HEX.items()})


# ───────────────────────────────────────────────────────────── GEOMETRY HELPERS
# Local copies of the proven H02 helpers (build_sakura_retreat_props.py / build_sakura_landmarks.py)
# plus a few small Autumn-specific shapes. They only append closed solids into a bmesh.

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


def make_ring_tube(bm, center, rx, ry, tube_r, major=32, minor=8, z_scale=1.0,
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


def make_fitted_boulder(bm, cx, cy, width, depth, height, bottom_z,
                        taper=0.34, lump_amp=0.03, lump_seed=1.0, segs=28, rings=18):
    """Moonbell gumdrop boulder (base.make_boulder) re-fitted to an exact metric bounding box."""
    tmp = bmesh.new()
    make_boulder(tmp, (0.0, 0.0, 0.0), (1.0, 1.0, 1.0), segs=segs, rings=rings,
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


def add_leaf(bm, x, y, z, length, width, thickness=0.024, yaw=0.0, pitch=0.8,
             bend=0.32, fold=0.17, steps=8):
    make_sculpted_leaf(bm, (x, y, z), length, width, thickness, yaw=yaw, pitch=pitch,
                       bend=bend, fold=fold, steps=steps)


def leaf_yaw(dx, dy):
    """make_sculpted_leaf yaw for a blade pointing along horizontal direction (dx, dy)."""
    return math.atan2(-dx, dy)


def add_moss_blob(bm, x, y, z, rx, ry, rz, flat_bottom=0.45, lump_amp=0.04,
                  lump_seed=1.0, segs=18, rings=12, embed=0.0):
    """Plump moss cushion whose (optionally flattened) underside is tucked `embed` into its support at z."""
    cz = z + rz * (1.0 - flat_bottom * 0.72) - embed
    make_blob(bm, (x, y, cz), (rx, ry, rz), segs=segs, rings=rings,
              flat_bottom=flat_bottom, lump_amp=lump_amp, lump_seed=lump_seed)


def make_blossom(bm_petal, bm_center, pos, normal, size=0.058, petals=5, rotate=0.0,
                 tilt=0.42, segs=12, rings=8):
    """Tiny plump designer-toy blossom facing `normal`: five separate rounded yellow petals fanned
    around a golden centre bead. Petals are angularly spaced with a gap so no two petal shells
    overlap (clean QA, no coplanar thin-shell z-fighting); each petal roots inside the centre bead."""
    R = frame_from_normal(normal)
    pos = Vector(pos)
    n = Vector(normal).normalized()
    petal_len = size * 0.330
    petal_w = size * 0.165
    petal_thick = size * 0.135
    ring_r = size * 0.315
    for k in range(petals):
        a = rotate + (k / petals) * TAU
        twist = (((k * 37) % 5) - 2) * 0.050
        c_local = Vector((math.cos(a) * ring_r, math.sin(a) * ring_r,
                          size * 0.100 + size * 0.035 * (1.0 if k % 2 == 0 else -0.45)))
        rot_local = (Matrix.Rotation(a, 3, "Z") @ Matrix.Rotation(-tilt - 0.07 * (k % 2), 3, "Y")
                     @ Matrix.Rotation(twist, 3, "X"))
        make_blob(bm_petal, pos + R @ c_local, (petal_len, petal_w, petal_thick),
                  rot=R @ rot_local, segs=segs, rings=rings)
    make_blob(bm_center, pos + n * (size * 0.145), (size * 0.235, size * 0.235, size * 0.205),
              rot=R, segs=segs + 2, rings=rings + 2)


def finalize_mesh_keep_uv(bm, name, mat_name, ground_ao=0.10, down_ao=0.05):
    """Same clean-up / vertex-AO / material pipeline as base.finalize_mesh, but preserves the UVs
    authored in the bmesh (used by the waterfall sheet so U runs across the fall and V along it).
    Does NOT run Smart UV Project."""
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bmesh.ops.dissolve_degenerate(bm, dist=1e-5, edges=bm.edges)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    col_attr = me.color_attributes.new(name="Color", type="BYTE_COLOR", domain="CORNER")
    zs = [v.co.z for v in me.vertices]
    z_min = min(zs) if zs else 0.0
    z_span = max(0.15, (max(zs) - z_min) if zs else 1.0)
    for poly in me.polygons:
        for li in poly.loop_indices:
            v = me.vertices[me.loops[li].vertex_index]
            h = max(0.0, min(1.0, (v.co.z - z_min) / min(0.35, z_span)))
            down = max(0.0, -v.normal.z)
            ao = 1.0 - ground_ao * (1.0 - h) ** 1.6 - down_ao * down * 0.65
            ao = max(0.58, min(1.0, ao))
            col_attr.data[li].color = (ao, ao, ao, 1.0)
    me.materials.append(get_material(mat_name))
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    if not me.uv_layers:
        raise RuntimeError(f"{name}: authored UV layer missing")
    me.uv_layers.active_index = 0
    return ob


# ───────────────────────────────────────────────────────────── WOODLAND BRIDGE

def build_woodland_bridge():
    """
    Rustic wooden arched footbridge over a stream. The walkable deck is copied EXACTLY from H02
    build_vermilion_bridge:
      span 1.36 m along X, clear deck width 0.84 m along Y, deck top arch base 0.025 -> peak 0.125 m
      (arch 0.10 m), 9 bevelled planks at the identical X stations / Z heights / pitch, flat-ish
      walkable top, rounded dark stringers resting on the banks, overall H02 envelope
      X 1.305 x Y 1.065 m, top rail 0.4346 m above ground.
    Materials are swapped to warm wood: alternating bridge_wood / bridge_wood_dark planks, bark
    stringers, bridge_wood_dark posts with bark caps (bark_dark collars), tan rope_tan rails and
    rope wraps. Rails stay at y = +/-0.47 (outside the +/-0.42 lane), no central posts/balusters.
    No water mesh.
    """
    bm_plank_light = bmesh.new()   # bridge_wood: 5 honey-oak planks
    bm_plank_dark = bmesh.new()    # bridge_wood_dark: 4 deeper planks (alternating tread blocks)
    bm_stringers = bmesh.new()     # bark: rounded curved side stringers
    bm_posts = bmesh.new()         # bridge_wood_dark: four chunky corner posts
    bm_caps = bmesh.new()          # bark: rounded post caps
    bm_collars = bmesh.new()       # bark_dark: post collars
    bm_ropes = bmesh.new()         # rope_tan: sagging rope rails + lashings

    span = 1.36
    half_span = span * 0.5
    deck_w = 0.84
    arch_h = 0.10
    base_y = 0.025

    def arch_z(x):
        u = min(1.0, abs(x) / half_span)
        return base_y + arch_h * (1.0 - u * u)

    # ── 9 plump bevelled deck planks spanning along Y, arrayed along X (identical walk surface).
    n_planks = 9
    plank_w = (span - 0.08) / n_planks
    for i in range(n_planks):
        t = (i + 0.5) / n_planks - 0.5
        x = t * (span - 0.10)
        z = arch_z(x) - 0.022
        dx = 0.01
        slope = math.atan2(arch_z(x + dx) - arch_z(x - dx), 2 * dx)
        target = bm_plank_light if i % 2 == 0 else bm_plank_dark
        make_rounded_box(target, (x, 0.0, z), (plank_w * 0.885, deck_w, 0.044),
                         bevel=0.016, segs=3, rot_euler=(0, -slope, 0))

    # ── Two thick curved side stringers resting on the grass banks (z >= 0), exactly H02.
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
        make_swept_tube(bm_stringers, pts, rads, radial_segs=14, cap_rings=3, cross_scale=(0.85, 0.92))

    # ── Four chunky rounded corner posts at the same corner stations as H02, slightly taller so the
    #    bark caps define the overall 0.4346 m height (the sagging rope rails sit at ~0.36 m).
    post_y = deck_w * 0.5 + 0.05          # +/- 0.47 m, outside the +/-0.42 lane
    px = half_span - 0.09                 # +/- 0.59 m
    ph = 0.3906                           # cap top = ph + 0.012 + 0.032 = 0.4346 m
    rope_top_end = 0.378                  # rope rail centreline height at the posts
    rope_low_end = 0.258
    for side in (-1.0, 1.0):
        py = side * post_y
        for sx in (-1.0, 1.0):
            x = sx * px
            make_rounded_box(bm_posts, (x, py, ph * 0.5), (0.090, 0.090, ph), bevel=0.031, segs=4)
            # chunky soft bark cap
            make_bmesh_sphere(bm_caps, (x, py, ph + 0.012), (0.058, 0.058, 0.032), segs=20, rings=12)
            # rounded bark_dark collar hugging the upper post below the rope lashings
            make_ring_tube(bm_collars, (x, py, ph - 0.070), 0.050, 0.050, 0.0125, major=24, minor=8, z_scale=1.0)

    # ── Rope rails: two taut-but-sagging catenary swags per side, tied around each post.
    def swag_z(x, z_end, sag, k=3.05):
        u = x / px
        return z_end - sag * (math.cosh(k * u) - 1.0) / (math.cosh(k) - 1.0)

    n_top = 21
    n_low = 17
    for side in (-1.0, 1.0):
        py = side * post_y
        # upper rope rail (thick, ~0.36 m top at mid-span, ends at ~0.40 m on the posts)
        top_pts = []
        for i in range(n_top):
            u = (i / (n_top - 1)) * 2.0 - 1.0
            x = u * px
            top_pts.append((x, py, swag_z(x, rope_top_end, 0.060)))
        make_swept_tube(bm_ropes, top_pts, [0.028] * len(top_pts), radial_segs=14, cap_rings=3)
        # lower slack rope rail
        low_pts = []
        for i in range(n_low):
            u = (i / (n_low - 1)) * 2.0 - 1.0
            x = u * px
            low_pts.append((x, py, swag_z(x, rope_low_end, 0.050, k=2.85)))
        make_swept_tube(bm_ropes, low_pts, [0.019] * len(low_pts), radial_segs=12, cap_rings=3)
        # rope lashings: two fat wraps around each post at the upper rope, two slimmer at the lower.
        for sx in (-1.0, 1.0):
            x = sx * px
            for dz in (-0.0125, 0.0125):
                make_ring_tube(bm_ropes, (x, py, rope_top_end + dz), 0.0485, 0.0485, 0.0115,
                               major=24, minor=8, z_scale=1.0)
            for dz in (-0.0095, 0.0095):
                make_ring_tube(bm_ropes, (x, py, rope_low_end + dz), 0.0480, 0.0480, 0.0100,
                               major=22, minor=8, z_scale=1.0)

    objs = [
        finalize_mesh(bm_plank_light, "Bridge_Planks_Light", "bridge_wood", ground_ao=0.20),
        finalize_mesh(bm_plank_dark, "Bridge_Planks_Dark", "bridge_wood_dark", ground_ao=0.24),
        finalize_mesh(bm_stringers, "Bridge_Stringers", "bark", ground_ao=0.32),
        finalize_mesh(bm_posts, "Bridge_Posts", "bridge_wood_dark", ground_ao=0.34),
        finalize_mesh(bm_caps, "Bridge_PostCaps", "bark", ground_ao=0.10),
        finalize_mesh(bm_collars, "Bridge_PostCollars", "bark_dark", ground_ao=0.10),
        finalize_mesh(bm_ropes, "Bridge_Ropes", "rope_tan", ground_ao=0.08),
    ]
    ground_objects(objs, 0.0)
    return objs


# ───────────────────────────────────────────────────────────── LANTERN POST

def build_lantern_post():
    """
    Rustic wooden garden lantern post, 0.446 x 0.400 x 1.100 m, upright and vertical:
    rounded lavender-grey stone foot + two pale pebbles, tapered warm bridge_wood_dark post with a
    bark root collar and bark finial, a short bridge_wood arm projecting forward (-Y) with a rounded
    tip knob and a bark diagonal brace, a short rope_tan hanger + knot + arm wrap, and a chunky warm
    paper lantern (lantern_globe) framed by bridge_wood_dark caps and pale wood_ring rings/loop.
    Small moss + two gold leaves at the front-left foot.
    """
    bm_stone = bmesh.new()       # stone: rounded foot boulder
    bm_pebble = bmesh.new()      # stone_light: two pebbles hugging the foot
    bm_post = bmesh.new()        # bridge_wood_dark: tapered post shaft
    bm_bark = bmesh.new()        # bark: root collar, finial, brace
    bm_arm = bmesh.new()         # bridge_wood: top arm + rounded tip knob
    bm_globe = bmesh.new()       # lantern_globe: warm paper lantern body
    bm_frame = bmesh.new()       # bridge_wood_dark: top/bottom caps + neck + bottom finial bead
    bm_rings = bmesh.new()       # wood_ring: pale wood binding rings + hanging loop
    bm_rope = bmesh.new()        # rope_tan: hanger rope, knot, arm wrap
    bm_moss = bmesh.new()        # moss: little cushion at the foot
    bm_leaf = bmesh.new()        # leaf_autumn_b: two small gold leaves

    POST_Y = 0.035
    HANG_Y = -0.160

    # ── rounded stone foot + pale pebbles (grounded at z = 0)
    make_fitted_boulder(bm_stone, 0.0, 0.005, width=0.33, depth=0.275, height=0.158, bottom_z=0.0,
                        taper=0.42, lump_amp=0.034, lump_seed=3.7, segs=30, rings=20)
    make_blob(bm_pebble, (-0.172, 0.000, 0.034), (0.052, 0.046, 0.045), segs=20, rings=12,
              flat_bottom=0.35, lump_amp=0.07, lump_seed=5.1)
    make_blob(bm_pebble, (0.172, -0.035, 0.032), (0.050, 0.044, 0.042), segs=20, rings=12,
              flat_bottom=0.35, lump_amp=0.07, lump_seed=8.3)

    # ── tapered rounded wood post (vertical), bottom cap buried in the stone foot
    post_z = [0.070, 0.150, 0.320, 0.550, 0.780, 0.960, 1.020]
    post_r = [0.076, 0.0735, 0.0685, 0.0635, 0.0590, 0.0550, 0.0520]
    make_swept_tube(bm_post, [(0.0, POST_Y, z) for z in post_z], post_r,
                    radial_segs=24, cap_rings=3, cross_scale=(1.0, 1.0))

    # ── bark root collar swelling around the post where it meets the stone, + bark finial + brace
    make_blob(bm_bark, (0.0, POST_Y, 0.158), (0.094, 0.090, 0.050), segs=24, rings=14,
              lump_amp=0.022, lump_seed=2.6)
    make_blob(bm_bark, (0.0, POST_Y, 1.064), (0.060, 0.060, 0.036), segs=24, rings=14)
    make_swept_tube(bm_bark, [(0.0, POST_Y, 0.878), (0.0, 0.005, 0.892), (0.0, -0.065, 0.918),
                              (0.0, -0.105, 0.936), (0.0, -0.138, 0.946)],
                    [0.024, 0.023, 0.022, 0.021, 0.020], radial_segs=14, cap_rings=3)

    # ── short top arm projecting forward (-Y), chunky rounded box + rounded tip knob
    make_rounded_box(bm_arm, (0.0, -0.0475, 0.955), (0.082, 0.315, 0.070), bevel=0.029, segs=4)
    make_blob(bm_arm, (0.0, -0.198, 0.955), (0.052, 0.050, 0.046), segs=24, rings=14)

    # ── chunky rounded warm paper lantern hanging from the arm
    make_lathe_solid(bm_globe, (0.0, HANG_Y, 0.688), [
        (0.0, -0.104), (0.026, -0.101), (0.050, -0.090), (0.070, -0.073), (0.085, -0.049),
        (0.094, -0.022), (0.097, 0.004), (0.095, 0.030), (0.087, 0.054), (0.073, 0.074),
        (0.056, 0.090), (0.036, 0.100), (0.018, 0.105), (0.0, 0.107),
    ], segs=36)
    # dark wood caps: plump top cap, small top neck/rosette, plump bottom cap + little finial bead
    make_blob(bm_frame, (0.0, HANG_Y, 0.798), (0.056, 0.056, 0.024), segs=22, rings=12)
    make_blob(bm_frame, (0.0, HANG_Y, 0.824), (0.029, 0.029, 0.020), segs=18, rings=10)
    make_blob(bm_frame, (0.0, HANG_Y, 0.585), (0.052, 0.052, 0.022), segs=22, rings=12)
    make_blob(bm_frame, (0.0, HANG_Y, 0.561), (0.021, 0.021, 0.022), segs=18, rings=10)
    # pale wood binding rings hugging the paper shoulders + hanging loop (in the XZ plane)
    make_ring_tube(bm_rings, (0.0, HANG_Y, 0.773), 0.0605, 0.0605, 0.0085, major=28, minor=9, z_scale=1.0)
    make_ring_tube(bm_rings, (0.0, HANG_Y, 0.603), 0.0550, 0.0550, 0.0085, major=28, minor=9, z_scale=1.0)
    make_ring_tube(bm_rings, (0.0, HANG_Y, 0.848), 0.0200, 0.0200, 0.0068, major=24, minor=8, z_scale=1.0,
                   rot_euler=(math.pi * 0.5, 0.0, 0.0))

    # ── rope: short hanger from inside the arm through the loop, knot, and a wrap around the arm
    make_swept_tube(bm_rope, [(0.0, HANG_Y, 0.975), (0.0, HANG_Y, 0.950), (0.0025, HANG_Y, 0.922),
                              (0.0, HANG_Y, 0.897), (0.0, HANG_Y, 0.860)],
                    [0.0092, 0.0094, 0.0092, 0.0090, 0.0088], radial_segs=12, cap_rings=3)
    make_blob(bm_rope, (0.0, HANG_Y, 0.893), (0.0150, 0.0150, 0.0135), segs=16, rings=10)
    make_ring_tube(bm_rope, (0.0, -0.160, 0.955), 0.0465, 0.0405, 0.0088, major=26, minor=8, z_scale=1.0,
                   rot_euler=(math.pi * 0.5, 0.0, 0.0))

    # ── small moss + two gold leaves at the front-left foot
    add_moss_blob(bm_moss, -0.072, -0.082, 0.0, 0.074, 0.060, 0.038, flat_bottom=0.32,
                  lump_amp=0.085, lump_seed=11.4, segs=20, rings=12, embed=0.0)
    add_moss_blob(bm_moss, -0.130, -0.045, 0.0, 0.050, 0.045, 0.031, flat_bottom=0.32,
                  lump_amp=0.080, lump_seed=13.1, segs=18, rings=10, embed=0.0)
    add_leaf(bm_leaf, -0.076, -0.086, 0.060, 0.132, 0.062, 0.022, yaw=2.72, pitch=0.52, bend=0.34, fold=0.17)
    add_leaf(bm_leaf, -0.100, -0.072, 0.058, 0.112, 0.055, 0.021, yaw=2.18, pitch=0.66, bend=0.32, fold=0.17)

    objs = [
        finalize_mesh(bm_stone, "Post_StoneFoot", "stone", ground_ao=0.34),
        finalize_mesh(bm_pebble, "Post_Pebbles", "stone_light", ground_ao=0.30),
        finalize_mesh(bm_post, "Post_Shaft", "bridge_wood_dark", ground_ao=0.32),
        finalize_mesh(bm_bark, "Post_BarkTrim", "bark", ground_ao=0.26),
        finalize_mesh(bm_arm, "Post_Arm", "bridge_wood", ground_ao=0.10),
        finalize_mesh(bm_globe, "Post_LanternGlobe", "lantern_globe", ground_ao=0.0, down_ao=0.0),
        finalize_mesh(bm_frame, "Post_LanternCaps", "bridge_wood_dark", ground_ao=0.04),
        finalize_mesh(bm_rings, "Post_LanternRings", "wood_ring", ground_ao=0.04),
        finalize_mesh(bm_rope, "Post_Rope", "rope_tan", ground_ao=0.06),
        finalize_mesh(bm_moss, "Post_Moss", "moss", ground_ao=0.28, down_ao=0.10),
        finalize_mesh(bm_leaf, "Post_Leaves", "leaf_autumn_b", ground_ao=0.18),
    ]
    ground_objects(objs, 0.0)
    return objs


# ───────────────────────────────────────────────────────────── WOODLAND WATERFALL

def make_waterfall_sheet(bm):
    """Closed thick waterfall ribbon with authored, non-overlapping UVs.

    The sheet wells out from under the overhanging top cap at z ~= 1.05, curls over the lip and
    plunges down the front (-Y) into the foam pool. UV layout (Blender UV space, 0..1):
      front face:  U 0.010 -> 0.440 left-to-right across the fall, V 0.990 -> 0.010 top-to-bottom
      back face:   U 0.460 -> 0.890, same V run
      side walls:  U 0.905..0.915 (left) / 0.930..0.940 (right), V 0.990 -> 0.010
      top cap:     U 0.905..0.940, V 0.994..0.998 ; bottom cap: same U, V 0.002..0.006
    So U runs across the fall and V runs along the fall (high at the top lip, low at the impact),
    ready for a downward scrolling flow shader. Every region occupies distinct UV cells.
    """
    uv = bm.loops.layers.uv.new("UVMap")
    n_rows, n_cols = 30, 17
    front = [[None] * n_cols for _ in range(n_rows)]
    back = [[None] * n_cols for _ in range(n_rows)]

    def profile(t):
        if t < 0.24:
            u = t / 0.24
            y = -0.030 - 0.182 * math.sin(u * math.pi * 0.5)
            # the lip dives immediately (no near-flat top shelf that would sit back-to-back with
            # the closing top strip); the hidden start is buried inside the overhanging top cap
            z = 1.088 - 0.072 * u - 0.014 * u * u
        else:
            u = (t - 0.24) / 0.76
            y = -0.212 - 0.034 * math.sin(u * math.pi * 0.5)
            z = 1.002 - (1.002 - 0.066) * (u ** 1.08)
        return y, z

    for r in range(n_rows):
        t = r / (n_rows - 1)
        y, z = profile(t)
        w = 0.205 + 0.165 * (t ** 0.85)
        thick = 0.034 + 0.016 * math.sin(t * math.pi)
        env = 0.30 + 0.70 * min(1.0, t * 2.6)
        for c in range(n_cols):
            s = (c / (n_cols - 1)) * 2.0 - 1.0
            x = 0.010 + s * w * 0.5
            flute = (0.013 * math.cos(s * math.pi * 0.5) + 0.005 * math.cos(s * math.pi * 1.5)) * env
            front[r][c] = bm.verts.new(Vector((x, y - flute, z)))
            back[r][c] = bm.verts.new(Vector((x, y + thick, z)))

    def add_face(verts, uvs):
        f = bm.faces.new(verts)
        for loop, u in zip(f.loops, uvs):
            loop[uv].uv = u

    def vcoord(t):
        return 0.010 + 0.980 * (1.0 - t)

    # front + back sheets
    for r in range(n_rows - 1):
        t0, t1 = r / (n_rows - 1), (r + 1) / (n_rows - 1)
        v0, v1 = vcoord(t0), vcoord(t1)
        for c in range(n_cols - 1):
            s0, s1 = c / (n_cols - 1), (c + 1) / (n_cols - 1)
            fu0, fu1 = 0.010 + 0.430 * s0, 0.010 + 0.430 * s1
            bu0, bu1 = 0.460 + 0.430 * s0, 0.460 + 0.430 * s1
            add_face([front[r][c], front[r + 1][c], front[r + 1][c + 1], front[r][c + 1]],
                     [(fu0, v0), (fu0, v1), (fu1, v1), (fu1, v0)])
            add_face([back[r][c], back[r][c + 1], back[r + 1][c + 1], back[r + 1][c]],
                     [(bu0, v0), (bu1, v0), (bu1, v1), (bu0, v1)])
    # side walls
    for r in range(n_rows - 1):
        t0, t1 = r / (n_rows - 1), (r + 1) / (n_rows - 1)
        v0, v1 = vcoord(t0), vcoord(t1)
        add_face([back[r][0], front[r][0], front[r + 1][0], back[r + 1][0]],
                 [(0.915, v0), (0.905, v0), (0.905, v1), (0.915, v1)])
        add_face([front[r][-1], back[r][-1], back[r + 1][-1], front[r + 1][-1]],
                 [(0.930, v0), (0.940, v0), (0.940, v1), (0.930, v1)])
    # top and bottom lip strips
    for c in range(n_cols - 1):
        s0, s1 = c / (n_cols - 1), (c + 1) / (n_cols - 1)
        u0, u1 = 0.905 + 0.035 * s0, 0.905 + 0.035 * s1
        add_face([back[0][c], front[0][c], front[0][c + 1], back[0][c + 1]],
                 [(u0, 0.998), (u0, 0.994), (u1, 0.994), (u1, 0.998)])
        add_face([front[-1][c], back[-1][c], back[-1][c + 1], front[-1][c + 1]],
                 [(u0, 0.002), (u0, 0.006), (u1, 0.006), (u1, 0.002)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)


def build_woodland_waterfall():
    """
    Woodland rock waterfall, ~1.10 x 0.90 x 1.30 m, facing -Y:
    plump lavender-grey boulders stacked as a tall left pillar + medium right pillar carrying a
    lighter overhanging top cap; a dark back slab fills the notch behind the falling water.
    The thick autumn waterfall sheet (authored UVs along the fall) pours from under the top cap at
    z ~= 1.05 down the front into a small lavender-stone-rimmed still pool at the foot, with
    creamy foam puffs, two elliptical foam ripple rings, orange / gold / coral foliage tufts tucked
    between the rocks and three tiny yellow blossoms at the pool edge.
    """
    bm_stone = bmesh.new()        # stone: tall left pillar + medium right pillar
    bm_stone_light = bmesh.new()  # stone_light: top cap, left-front low rock, pool rim, pebbles
    bm_stone_dark = bmesh.new()   # stone_dark: back notch slab, right-front low rock, rear-left foot
    bm_leaf_a = bmesh.new()       # leaf_autumn_a: orange leaves + orange tuft cores
    bm_leaf_b = bmesh.new()       # leaf_autumn_b: gold leaves + gold tuft cores
    bm_leaf_c = bmesh.new()       # leaf_autumn_c: coral leaves + coral tuft cores
    bm_moss = bmesh.new()         # moss: cushions on rock shoulders and at the pool edge
    bm_petal = bmesh.new()        # petal_yellow: tiny yellow blossoms
    bm_center = bmesh.new()       # flower_center: golden flower centres
    bm_sheet = bmesh.new()        # autumn_waterfall_sheet: falling sheet (authored UVs)
    bm_pool = bmesh.new()         # autumn_basin_water: small still pool disc
    bm_foam = bmesh.new()         # waterfall_foam: impact foam + ripple rings

    POOL_CX, POOL_CY = 0.010, -0.247
    WATER_RX, WATER_RY, WATER_RZ, WATER_Z = 0.325, 0.126, 0.028, 0.052
    RING_Z = 0.043

    def water_z(x, y):
        q = 1.0 - ((x - POOL_CX) / WATER_RX) ** 2 - ((y - POOL_CY) / WATER_RY) ** 2
        return WATER_Z + WATER_RZ * math.sqrt(max(0.0, q))

    # ── boulder stack (bottom_z = 0 for the two pillars, which set the ground contact)
    make_fitted_boulder(bm_stone, -0.315, 0.045, width=0.45, depth=0.63, height=1.035, bottom_z=0.0,
                        taper=0.30, lump_amp=0.028, lump_seed=2.1, segs=36, rings=24)        # tall left
    make_fitted_boulder(bm_stone, 0.315, 0.075, width=0.44, depth=0.60, height=0.995, bottom_z=0.0,
                        taper=0.31, lump_amp=0.027, lump_seed=4.7, segs=36, rings=24)        # medium right
    make_fitted_boulder(bm_stone_dark, 0.0, 0.155, width=0.43, depth=0.52, height=1.035, bottom_z=0.011,
                        taper=0.24, lump_amp=0.022, lump_seed=7.3, segs=32, rings=22)       # dark notch slab
    make_fitted_boulder(bm_stone_light, 0.005, 0.040, width=0.66, depth=0.54, height=0.365, bottom_z=0.935,
                        taper=0.26, lump_amp=0.024, lump_seed=7.9, segs=38, rings=26)       # overhanging top cap
    # flanking low rocks hugging the pool and pillars
    make_fitted_boulder(bm_stone_light, -0.430, -0.240, width=0.24, depth=0.28, height=0.270, bottom_z=0.0,
                        taper=0.34, lump_amp=0.034, lump_seed=9.1, segs=28, rings=18)       # left-front low rock
    make_fitted_boulder(bm_stone_dark, 0.445, -0.245, width=0.225, depth=0.25, height=0.215, bottom_z=0.007,
                        taper=0.36, lump_amp=0.032, lump_seed=5.2, segs=28, rings=18)       # right-front low rock
    make_fitted_boulder(bm_stone_light, 0.400, 0.290, width=0.28, depth=0.31, height=0.520, bottom_z=0.0,
                        taper=0.32, lump_amp=0.030, lump_seed=11.3, segs=28, rings=18)      # right rear shoulder
    make_fitted_boulder(bm_stone_dark, -0.380, 0.305, width=0.26, depth=0.27, height=0.360, bottom_z=0.010,
                        taper=0.34, lump_amp=0.032, lump_seed=13.7, segs=26, rings=16)      # left rear foot rock

    # ── still pool: pale stone rim ring + domed water disc
    make_ring_tube(bm_stone_light, (POOL_CX, POOL_CY, RING_Z), 0.335, 0.135, 0.045, major=60, minor=14,
                   z_scale=0.93)
    make_blob(bm_pool, (POOL_CX, POOL_CY, WATER_Z), (WATER_RX, WATER_RY, WATER_RZ), segs=44, rings=18)
    # two small pale pebbles outside the pool rim
    make_blob(bm_stone_light, (0.325, -0.360, 0.025), (0.044, 0.038, 0.030), segs=20, rings=12,
              flat_bottom=0.35, lump_amp=0.07, lump_seed=3.4)
    make_blob(bm_stone_light, (-0.285, -0.373, 0.024), (0.040, 0.035, 0.028), segs=20, rings=12,
              flat_bottom=0.35, lump_amp=0.07, lump_seed=6.1)

    # ── waterfall sheet (authored UVs)
    make_waterfall_sheet(bm_sheet)

    # ── foam: bubbly impact puffs + two elliptical ripple rings half-sunk in the still water
    foam_puffs = [
        (0.012, -0.214, 0.089, 0.080, 0.060, 0.052),
        (-0.052, -0.224, 0.086, 0.052, 0.046, 0.040),
        (0.078, -0.224, 0.086, 0.052, 0.046, 0.040),
        (-0.105, -0.234, 0.082, 0.040, 0.036, 0.030),
        (0.122, -0.236, 0.082, 0.038, 0.035, 0.029),
        (0.014, -0.272, 0.082, 0.052, 0.040, 0.031),
        (0.050, -0.186, 0.094, 0.040, 0.032, 0.030),
        (-0.030, -0.184, 0.092, 0.037, 0.030, 0.028),
    ]
    for (fx, fy, fz, rx, ry, rz) in foam_puffs:
        make_blob(bm_foam, (fx, fy, fz), (rx, ry, rz), segs=18, rings=12, flat_bottom=0.30)
    # one clean elliptical ripple ring lapping the still water just outside the foam cluster; its
    # mid-plane sits ~1.2 mm above the local water height so its lower half is sunk into the pool
    rrx, rry, tr, zs = 0.195, 0.084, 0.0070, 0.60
    samples = [water_z(POOL_CX + rrx * math.cos(a), POOL_CY + rry * math.sin(a))
               for a in [i * TAU / 32 for i in range(32)]]
    zc = sum(samples) / len(samples) + 0.0012
    make_ring_tube(bm_foam, (POOL_CX, POOL_CY, zc), rrx, rry, tr, major=52, minor=8, z_scale=zs)

    # ── foliage tufts (rounded core clump tucked into the rock + plump sculpted leaves)
    # A) right pillar front-upper shoulder: orange core, orange/gold/coral fan
    make_blob(bm_leaf_a, (0.378, -0.064, 0.862), (0.066, 0.058, 0.060), segs=22, rings=14,
              lump_amp=0.05, lump_seed=4.2)
    add_leaf(bm_leaf_a, 0.385, -0.080, 0.888, 0.250, 0.106, 0.032, yaw=leaf_yaw(0.55, -0.25), pitch=0.95, bend=0.32, fold=0.19)
    add_leaf(bm_leaf_a, 0.392, -0.084, 0.872, 0.225, 0.098, 0.031, yaw=leaf_yaw(0.85, -0.50), pitch=0.62, bend=0.33, fold=0.19)
    add_leaf(bm_leaf_b, 0.372, -0.092, 0.882, 0.212, 0.092, 0.030, yaw=leaf_yaw(0.25, -0.95), pitch=0.78, bend=0.32, fold=0.19)
    add_leaf(bm_leaf_b, 0.356, -0.096, 0.856, 0.190, 0.088, 0.029, yaw=leaf_yaw(-0.15, -0.99), pitch=0.48, bend=0.34, fold=0.19)
    add_leaf(bm_leaf_c, 0.400, -0.068, 0.862, 0.170, 0.088, 0.029, yaw=leaf_yaw(0.96, 0.08), pitch=0.55, bend=0.33, fold=0.19)
    add_leaf(bm_leaf_b, 0.352, -0.102, 0.868, 0.158, 0.078, 0.027, yaw=leaf_yaw(-0.45, -0.89), pitch=0.42, bend=0.35, fold=0.18)
    # B) left pillar front-upper shoulder: gold core, gold/orange/coral fan framing the notch
    make_blob(bm_leaf_b, (-0.378, -0.086, 0.926), (0.062, 0.054, 0.057), segs=22, rings=14,
              lump_amp=0.05, lump_seed=7.6)
    add_leaf(bm_leaf_b, -0.386, -0.090, 0.942, 0.240, 0.102, 0.031, yaw=leaf_yaw(-0.62, -0.28), pitch=1.02, bend=0.30, fold=0.19)
    add_leaf(bm_leaf_a, -0.382, -0.094, 0.932, 0.210, 0.096, 0.030, yaw=leaf_yaw(-0.80, -0.55), pitch=0.70, bend=0.33, fold=0.19)
    add_leaf(bm_leaf_b, -0.370, -0.100, 0.936, 0.200, 0.090, 0.030, yaw=leaf_yaw(-0.25, -0.95), pitch=0.72, bend=0.32, fold=0.19)
    add_leaf(bm_leaf_c, -0.360, -0.102, 0.922, 0.168, 0.082, 0.028, yaw=leaf_yaw(0.10, -0.99), pitch=0.55, bend=0.34, fold=0.18)
    add_leaf(bm_leaf_b, -0.392, -0.074, 0.922, 0.168, 0.082, 0.028, yaw=leaf_yaw(-0.98, 0.10), pitch=0.50, bend=0.34, fold=0.18)
    # C) right-front base, tucked between the right pillar, low rock and pool rim: coral core
    make_blob(bm_leaf_c, (0.444, -0.186, 0.196), (0.058, 0.052, 0.052), segs=22, rings=14,
              lump_amp=0.05, lump_seed=2.9)
    add_leaf(bm_leaf_c, 0.452, -0.192, 0.216, 0.198, 0.092, 0.030, yaw=leaf_yaw(0.55, -0.55), pitch=0.82, bend=0.34, fold=0.19)
    add_leaf(bm_leaf_a, 0.420, -0.184, 0.208, 0.188, 0.090, 0.030, yaw=leaf_yaw(0.70, -0.50), pitch=0.62, bend=0.34, fold=0.19)
    add_leaf(bm_leaf_b, 0.435, -0.192, 0.214, 0.170, 0.080, 0.028, yaw=leaf_yaw(0.15, -0.95), pitch=0.60, bend=0.34, fold=0.18)
    add_leaf(bm_leaf_a, 0.440, -0.172, 0.196, 0.168, 0.082, 0.029, yaw=leaf_yaw(-0.55, -0.55), pitch=0.72, bend=0.34, fold=0.18)
    # D) left-front base on top of the pale low rock: gold core, gold/orange/coral fan
    make_blob(bm_leaf_b, (-0.444, -0.212, 0.238), (0.054, 0.048, 0.048), segs=22, rings=14,
              lump_amp=0.05, lump_seed=5.8)
    add_leaf(bm_leaf_b, -0.450, -0.216, 0.252, 0.190, 0.088, 0.029, yaw=leaf_yaw(-0.55, -0.55), pitch=0.85, bend=0.32, fold=0.19)
    add_leaf(bm_leaf_a, -0.440, -0.204, 0.252, 0.180, 0.082, 0.028, yaw=leaf_yaw(-0.30, -0.95), pitch=0.65, bend=0.34, fold=0.19)
    add_leaf(bm_leaf_c, -0.426, -0.212, 0.246, 0.150, 0.073, 0.026, yaw=leaf_yaw(0.25, -0.97), pitch=0.55, bend=0.34, fold=0.18)

    # ── moss cushions: left pillar flank, top-cap right shoulder, pool-side flower beds
    make_blob(bm_moss, (-0.448, -0.070, 0.720), (0.085, 0.066, 0.054), segs=22, rings=14,
              lump_amp=0.085, lump_seed=21.3)
    make_blob(bm_moss, (0.196, -0.062, 1.208), (0.080, 0.060, 0.042), segs=22, rings=14,
              lump_amp=0.085, lump_seed=23.7)
    make_blob(bm_moss, (-0.462, -0.035, 0.640), (0.055, 0.045, 0.036), segs=18, rings=12,
              lump_amp=0.080, lump_seed=25.1)
    # low moss cushions hugging the front of the pool rim (the two yellow blossoms grow from them)
    m1 = (-0.205, -0.396, 0.033)
    m2 = (0.228, -0.392, 0.031)
    add_moss_blob(bm_moss, m1[0], m1[1], 0.0, 0.072, 0.045, 0.040, flat_bottom=0.32, lump_amp=0.085, lump_seed=31.2, segs=20, rings=12)
    add_moss_blob(bm_moss, m2[0], m2[1], 0.0, 0.064, 0.043, 0.038, flat_bottom=0.32, lump_amp=0.085, lump_seed=33.6, segs=20, rings=12)
    add_moss_blob(bm_moss, -0.150, -0.404, 0.0, 0.042, 0.034, 0.028, flat_bottom=0.32, lump_amp=0.08, lump_seed=35.4, segs=16, rings=10)

    # ── three tiny yellow blossoms (golden centre bead + plump rounded petals)
    make_blossom(bm_petal, bm_center, (-0.205, -0.405, 0.070), (0.05, -0.42, 0.91), size=0.062, rotate=0.35)
    make_blossom(bm_petal, bm_center, (0.228, -0.400, 0.066), (0.16, -0.36, 0.92), size=0.058, rotate=0.80)
    make_blossom(bm_petal, bm_center, (-0.452, -0.092, 0.758), (-0.30, -0.52, 0.80), size=0.054, rotate=0.15)

    objs = [
        finalize_mesh(bm_stone, "Waterfall_Pillars", "stone", ground_ao=0.36),
        finalize_mesh(bm_stone_light, "Waterfall_LightStone", "stone_light", ground_ao=0.34),
        finalize_mesh(bm_stone_dark, "Waterfall_DarkStone", "stone_dark", ground_ao=0.38),
        finalize_mesh_keep_uv(bm_sheet, "Waterfall_Sheet", "autumn_waterfall_sheet", ground_ao=0.02, down_ao=0.02),
        finalize_mesh(bm_pool, "Waterfall_Pool", "autumn_basin_water", ground_ao=0.0, down_ao=0.04),
        finalize_mesh(bm_foam, "Waterfall_Foam", "waterfall_foam", ground_ao=0.05, down_ao=0.05),
        finalize_mesh(bm_leaf_a, "Waterfall_LeavesOrange", "leaf_autumn_a", ground_ao=0.16),
        finalize_mesh(bm_leaf_b, "Waterfall_LeavesGold", "leaf_autumn_b", ground_ao=0.16),
        finalize_mesh(bm_leaf_c, "Waterfall_LeavesCoral", "leaf_autumn_c", ground_ao=0.16),
        finalize_mesh(bm_moss, "Waterfall_Moss", "moss", ground_ao=0.24, down_ao=0.10),
        finalize_mesh(bm_petal, "Waterfall_BlossomPetals", "petal_yellow", ground_ao=0.08, down_ao=0.08),
        finalize_mesh(bm_center, "Waterfall_BlossomCenters", "flower_center", ground_ao=0.04, down_ao=0.08),
    ]
    ground_objects(objs, 0.0)
    return objs


# ───────────────────────────────────────────────────────────── HOLLOW LOG RETREAT

HLOG_W = 0.66            # barrel half-width (X)
HLOG_H = 0.945           # barrel height at the crown
HLOG_ZC = 0.45 * HLOG_H  # barrel cross-section centre height used for the rounded back
HLOG_POWER = 2.7


def _barrel_s(y):
    """Loft scale along Y: full body from the front face to y=0.18, then a rounded back to y=0.482."""
    if y <= 0.18:
        return 1.0
    return math.sqrt(max(0.0, 1.0 - ((y - 0.18) / 0.302) ** 2))


def make_hollow_barrel(bm):
    """Closed rounded lying-log body: loaf cross-section (rounded superellipse dome, flat bottom on
    z=0), full width 1.32 m, rounded back to y = 0.483.

    The front face is an ANNULUS (the visible bark cut face ring) around an arch-shaped mouth; that
    mouth leads into a short hidden socket that closes inside the log. In the finished asset the thick
    bark arch rim covers the annulus inner edge and the dark hollow-bowl liner fills the socket, so the
    only visible surfaces are the bark cut face around the rim and the deep dark interior. Keeping the
    socket closed makes the log a watertight, QA-verifiable island (no fake flat wall across the
    opening, which would hide the dark hollow)."""
    W, H, zc = HLOG_W, HLOG_H, HLOG_ZC
    e = 2.0 / HLOG_POWER
    n_arc, n_flat = 42, 8
    N = n_arc + 1 + n_flat

    def base_point(i):
        if i <= n_arc:
            th = math.pi * i / n_arc
            c, s = math.cos(th), math.sin(th)
            sx = math.copysign(abs(c) ** e, c) if abs(c) > 1e-12 else 0.0
            sz = max(0.0, s) ** e
            return W * sx, H * sz
        j = i - n_arc
        return -W + 2.0 * W * j / (n_flat + 1), 0.0

    def hole_point(i, a, apex, sill, exponent=0.84):
        if i <= n_arc:
            ph = math.pi * i / n_arc
            c, s = math.cos(ph), math.sin(ph)
            return a * c, sill + (apex - sill) * (max(0.0, s) ** exponent)
        j = i - n_arc
        return -a + 2.0 * a * j / (n_flat + 1), sill

    stations = []
    for i, y in enumerate((-0.330, -0.322, -0.302, -0.272, -0.230, -0.180, -0.120, -0.060, 0.000, 0.060, 0.120, 0.175)):
        s = 0.972 if i == 0 else (0.992 if i == 1 else 1.0)
        stations.append((y, s))
    for y in (0.200, 0.230, 0.260, 0.290, 0.320, 0.350, 0.380, 0.410, 0.435, 0.455, 0.470, 0.479):
        stations.append((y, _barrel_s(y)))

    tmp = bmesh.new()
    rows = []
    for (y, s) in stations:
        row = []
        for i in range(N):
            bx, bz = base_point(i)
            x = bx * s
            z = zc + s * (bz - zc)
            row.append(tmp.verts.new(Vector((x, y, z))))
        rows.append(row)
    back_pole = tmp.verts.new(Vector((0.0, 0.483, zc)))

    # outer shell (front ring -> back), closed at the rounded back pole
    for r in range(len(rows) - 1):
        a, b = rows[r], rows[r + 1]
        for i in range(N):
            j = (i + 1) % N
            tmp.faces.new((a[i], a[j], b[j], b[i]))
    for i in range(N):
        j = (i + 1) % N
        tmp.faces.new((rows[-1][i], back_pole, rows[-1][j]))

    # front annulus (bark cut face): outer front ring -> arch mouth ring at y = -0.330
    hole_a, hole_apex, hole_sill = 0.420, 0.860, 0.060
    hole0 = [tmp.verts.new(Vector((x, -0.330, z))) for x, z in
             (hole_point(i, hole_a, hole_apex, hole_sill) for i in range(N))]
    for i in range(N):
        j = (i + 1) % N
        tmp.faces.new((rows[0][i], hole0[i], hole0[j], rows[0][j]))

    # hidden socket tunnel: from the mouth ring back into the log, always enclosing the dark bowl's
    # outer shell (which sits inside this void and is hidden by its own concave inner surface).
    # The socket floor drops quickly behind the lip so it stays >= 15 mm clear of the dark bowl's
    # outer underside (no back-to-back near-coplanar hidden faces) and well below the mattress.
    tunnel_specs = [(-0.312, 0.420, 0.860, 0.036), (-0.240, 0.415, 0.856, 0.030), (-0.120, 0.400, 0.840, 0.027),
                    (0.020, 0.372, 0.790, 0.026), (0.130, 0.335, 0.705, 0.026), (0.210, 0.285, 0.600, 0.030),
                    (0.245, 0.240, 0.500, 0.036)]
    prev_row = hole0
    for (ty, a, apex, sill) in tunnel_specs:
        trow = [tmp.verts.new(Vector((x, ty, z))) for x, z in
                (hole_point(i, a, apex, sill) for i in range(N))]
        for i in range(N):
            j = (i + 1) % N
            tmp.faces.new((prev_row[i], trow[i], trow[j], prev_row[j]))
        prev_row = trow
    socket_pole = tmp.verts.new(Vector((0.0, 0.268, 0.300)))
    for i in range(N):
        j = (i + 1) % N
        tmp.faces.new((prev_row[i], socket_pole, prev_row[j]))
    bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
    _merge_tmp(bm, tmp)


def make_hollow_bowl(bm):
    """Closed dark interior liner: an arch-shaped tunnel bowl opening forward (-Y) at the lip plane
    y = -0.435 and closing at the back (y ~= 0.20). Inner silhouette: 0.72 m wide x 0.725 m high at
    the lip, apex height 0.80 m (inner arch), floor sill 0.075 m; shrinks smoothly toward the back.
    Its outer shell and lip ring are buried inside the bark rim / barrel so only the dark concave
    inner surface is visible through the arch."""
    y_lip, y_back = -0.435, 0.165
    n_arc, n_flat = 30, 6
    N = n_arc + 1 + n_flat

    def outline(a, apex, sill, i):
        if i <= n_arc:
            ph = math.pi * i / n_arc
            c, s = math.cos(ph), math.sin(ph)
            return a * c, sill + (apex - sill) * (max(0.0, s) ** 0.84)
        j = i - n_arc
        return -a + 2.0 * a * j / (n_flat + 1), sill

    ss = [0.0, 0.07, 0.15, 0.25, 0.37, 0.50, 0.64, 0.78, 0.90, 1.0]
    tmp = bmesh.new()
    inner_rows, outer_rows = [], []
    for s in ss:
        y = y_lip + (y_back - y_lip) * s
        a_in = 0.360 * (1.0 - 0.45 * s ** 2.0)
        apex_in = 0.800 - 0.34 * s ** 2.2
        sill_in = 0.075 + 0.035 * s
        a_out, apex_out, sill_out = a_in + 0.050, apex_in + 0.055, max(0.030, sill_in - 0.030)
        inner_rows.append([tmp.verts.new(Vector((x, y, z))) for x, z in
                           (outline(a_in, apex_in, sill_in, i) for i in range(N))])
        outer_rows.append([tmp.verts.new(Vector((x, y, z))) for x, z in
                           (outline(a_out, apex_out, sill_out, i) for i in range(N))])
    pole_in = tmp.verts.new(Vector((0.0, y_back + 0.032, 0.245)))
    pole_out = tmp.verts.new(Vector((0.0, y_back + 0.048, 0.250)))
    for r in range(len(ss) - 1):
        for i in range(N):
            j = (i + 1) % N
            tmp.faces.new((inner_rows[r][i], inner_rows[r + 1][i], inner_rows[r + 1][j], inner_rows[r][j]))
            tmp.faces.new((outer_rows[r][i], outer_rows[r][j], outer_rows[r + 1][j], outer_rows[r + 1][i]))
    for i in range(N):
        j = (i + 1) % N
        tmp.faces.new((inner_rows[0][i], outer_rows[0][i], outer_rows[0][j], inner_rows[0][j]))
        tmp.faces.new((inner_rows[-1][i], pole_in, inner_rows[-1][j]))
        tmp.faces.new((outer_rows[-1][i], outer_rows[-1][j], pole_out))
    bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
    _merge_tmp(bm, tmp)


def _barrel_surface(theta, y):
    """Point on the outer barrel dome + radial outward normal in the XZ plane at station y."""
    e = 2.0 / HLOG_POWER
    s = _barrel_s(y)
    c, si = math.cos(theta), math.sin(theta)
    sx = math.copysign(abs(c) ** e, c) if abs(c) > 1e-12 else 0.0
    sz = max(0.0, si) ** e
    x = HLOG_W * s * sx
    z = HLOG_ZC + s * (HLOG_H * sz - HLOG_ZC)
    p = Vector((x, y, z))
    d = 0.01
    c2, s2 = math.cos(theta + d), math.sin(theta - d)
    sx2 = math.copysign(abs(c2) ** e, c2)
    sz2 = max(0.0, s2) ** e
    px = HLOG_W * s * (sx2 - sx)
    pz = s * (HLOG_H * (sz2 - sz))
    n = Vector((pz, 0.0, -px))
    if n.length < 1e-9:
        return p, Vector((0.0, 0.0, 1.0))
    return p, n.normalized()


def add_barrel_hoop(bm, y, theta0, theta1, tube_r, offset=0.010, n=31):
    """Chunky bark band hugging the dome from theta0 to theta1 at station y."""
    pts = []
    for i in range(n):
        th = theta0 + (theta1 - theta0) * (i / (n - 1))
        p, nrm = _barrel_surface(th, y)
        pts.append(p - nrm * offset)
    make_swept_tube(bm, pts, [tube_r] * n, radial_segs=12, cap_rings=3)


def add_arch_ridge(bm, y, a, z_apex, z_base, tube_r, exponent=0.84, n=33):
    """Rounded bark ridge following an arch in the XZ plane (tree-ring / cut-face grooves)."""
    pts = []
    for i in range(n):
        ph = math.pi * i / (n - 1)
        c, s = math.cos(ph), math.sin(ph)
        pts.append((a * c, y, z_base + (z_apex - z_base) * (max(0.0, s) ** exponent)))
    make_swept_tube(bm, pts, [tube_r] * n, radial_segs=10, cap_rings=3)


def make_mushroom_cluster(bm_caps, bm_spots, bm_stems, specs):
    """Chunky designer-toy toadstools: lathed cream stems, rounded red-capped domes, plump white spots."""
    for sp in specs:
        mx, my = sp["xy"]
        sh, sr, R, ch, lip = sp["stem_h"], sp["stem_r"], sp["cap_r"], sp["cap_h"], sp.get("lip", 0.020)
        make_lathe_solid(bm_stems, (mx, my, 0.0), [
            (0.0, 0.0), (sr * 0.97, 0.0), (sr, 0.10 * sh), (sr * 0.80, 0.32 * sh), (sr * 0.66, 0.62 * sh),
            (sr * 0.72, 0.82 * sh), (sr * 0.86, 0.93 * sh), (sr * 0.80, 1.0 * sh), (0.0, sh + 0.010),
        ], segs=24)
        cz = sh + sp.get("cap_dz", -0.002)
        base.make_mushroom_cap(bm_caps, (mx, my, cz), R, ch, lip=lip, segs=28, rings=13)
        for (f, alpha_deg, ss, th) in sp["spots"]:
            alpha = math.radians(alpha_deg)
            rad = f * R
            zsurf = cz + ch * math.sqrt(max(0.0, 1.0 - f * f))
            slope = ch * f / (R * math.sqrt(max(1e-6, 1.0 - f * f)))
            nrm = Vector((slope * math.cos(alpha), slope * math.sin(alpha), 1.0)).normalized()
            ctr = Vector((mx + rad * math.cos(alpha), my + rad * math.sin(alpha), zsurf)) - nrm * sp.get("spot_embed", 0.0045)
            make_blob(bm_spots, ctr, (ss, ss, th), rot=frame_from_normal(nrm), segs=16, rings=10)


def build_hollow_log_retreat():
    """
    Cozy resting hollow log, ~1.33 x 0.965 x 0.985 m, facing -Y:
    a plump lying log body with a chunky rounded bark arch rim and a deep hollow_bark_shadow tunnel
    (opening ~0.70 m wide x ~0.70 m high); inside a nest_cushion bed, an ivory blanket with a clean
    corally checked pattern (roof_coral rounded squares on cream), a rounded nest_dome bolster and a
    small warm hanging paper lantern (lantern_globe in a bridge_wood_dark / wood_ring frame, tied by
    rope_tan to the upper opening). Bark_dark tree-ring ridges on the cut face + hoops over the dome,
    a moss patch + 2 gold + 1 coral leaf on top, and two red-capped spotted mushrooms at the
    right/front outside (the smaller one snuggled under the big cap's edge).
    """
    bm_bark = bmesh.new()        # bark: log body + thick arch rim
    bm_ridges = bmesh.new()      # bark_dark: cut-face rings + dome hoops
    bm_interior = bmesh.new()    # hollow_bark_shadow: deep concave tunnel liner
    bm_cushion = bmesh.new()     # nest_cushion: plump bed mattress
    bm_blanket = bmesh.new()     # nest_dome: cream folded blanket + rolled front hem
    bm_patches = bmesh.new()     # roof_coral: corally checker patches
    bm_bolster = bmesh.new()     # nest_dome: rounded bolster
    bm_globe = bmesh.new()       # lantern_globe: warm paper lantern
    bm_frame = bmesh.new()       # bridge_wood_dark: lantern top/bottom caps, neck, finial
    bm_rings = bmesh.new()       # wood_ring: lantern hanging loop + two pale binding rings
    bm_rope = bmesh.new()        # rope_tan: hanger rope + knot
    bm_moss = bmesh.new()        # moss: crown patch
    bm_leaf_gold = bmesh.new()   # leaf_autumn_b: two small gold leaves on top
    bm_leaf_coral = bmesh.new()  # leaf_autumn_c: one small coral leaf on top
    bm_caps = bmesh.new()        # mush_cap: two red mushroom caps
    bm_spots = bmesh.new()       # mush_spot: white spots
    bm_stems = bmesh.new()       # mush_stem: cream stems

    # ── log body + thick rounded arch rim
    make_hollow_barrel(bm_bark)
    rim_a, rim_base, rim_apex, rim_r = 0.430, 0.090, 0.875, 0.105
    rim_pts = []
    for i in range(41):
        ph = math.pi * i / 40.0
        rim_pts.append((rim_a * math.cos(ph), -0.365,
                        rim_base + (rim_apex - rim_base) * (max(0.0, math.sin(ph)) ** 0.80)))
    make_swept_tube(bm_bark, rim_pts, [rim_r] * len(rim_pts), radial_segs=22, cap_rings=4)

    # ── bark_dark ridges: one concentric arch ring on the cut face + three dome hoops + a back hoop
    add_arch_ridge(bm_ridges, -0.3235, a=0.585, z_apex=0.912, z_base=0.085, tube_r=0.019, exponent=0.84)
    add_barrel_hoop(bm_ridges, -0.250, math.radians(23), math.radians(157), tube_r=0.026)
    add_barrel_hoop(bm_ridges, -0.015, math.radians(21), math.radians(159), tube_r=0.027)
    add_barrel_hoop(bm_ridges, 0.205, math.radians(23), math.radians(157), tube_r=0.025)
    add_barrel_hoop(bm_ridges, 0.388, math.radians(38), math.radians(142), tube_r=0.022)

    # ── deep dark hollow liner
    make_hollow_bowl(bm_interior)

    # ── bed: plump mattress, folded cream blanket with a rolled front hem, coral checker patches
    make_rounded_box(bm_cushion, (-0.005, -0.120, 0.155), (0.560, 0.460, 0.170), bevel=0.065, segs=5)
    make_rounded_box(bm_blanket, (-0.035, -0.205, 0.248), (0.400, 0.250, 0.036), bevel=0.017, segs=4)
    make_swept_tube(bm_blanket, [(-0.208, -0.318, 0.243), (-0.130, -0.326, 0.243), (-0.040, -0.328, 0.243),
                                 (0.050, -0.328, 0.243), (0.128, -0.318, 0.243)],
                    [0.020, 0.0225, 0.0230, 0.0225, 0.020], radial_segs=16, cap_rings=3)
    patch_size, patch_bevel = 0.060, 0.0055
    for j in range(3):
        for i in range(5):
            if (i + j) % 2 != 0:
                continue
            px = -0.175 + 0.068 * i
            py = -0.275 + 0.072 * j
            make_rounded_box(bm_patches, (px, py, 0.268), (patch_size, patch_size, 0.012),
                             bevel=patch_bevel, segs=2)
    # rounded bolster tucked along the back-left of the mattress
    make_swept_tube(bm_bolster, [(-0.160, 0.030, 0.304), (-0.100, 0.020, 0.316), (-0.020, 0.016, 0.320),
                                 (0.060, 0.020, 0.318), (0.130, 0.030, 0.306)],
                    [0.066, 0.078, 0.082, 0.080, 0.070], radial_segs=22, cap_rings=4, cross_scale=(1.0, 0.95))

    # ── warm hanging paper lantern inside the upper opening, near the front lip
    LX, LY, LZ = -0.035, -0.285, 0.545
    make_lathe_solid(bm_globe, (LX, LY, LZ), [
        (0.0, -0.1135), (0.0264, -0.1109), (0.0528, -0.1003), (0.0766, -0.0792), (0.0911, -0.0502),
        (0.0990, -0.0185), (0.1003, 0.0106), (0.0950, 0.0396), (0.0818, 0.0660), (0.0634, 0.0871),
        (0.0422, 0.1016), (0.0211, 0.1096), (0.0, 0.1135),
    ], segs=34)
    make_blob(bm_frame, (LX, LY, 0.6615), (0.058, 0.058, 0.024), segs=22, rings=12)  # top cap
    make_blob(bm_frame, (LX, LY, 0.6835), (0.028, 0.028, 0.020), segs=18, rings=10)  # neck / rosette
    make_blob(bm_frame, (LX, LY, 0.4285), (0.050, 0.050, 0.020), segs=22, rings=12)  # bottom cap
    make_blob(bm_frame, (LX, LY, 0.4065), (0.020, 0.020, 0.018), segs=18, rings=10)  # bottom finial bead
    # wood_ring: hanging loop (XZ plane) + two pale binding rings hugging the paper shoulders
    make_ring_tube(bm_rings, (LX, LY, 0.714), 0.0200, 0.0200, 0.0070, major=24, minor=8, z_scale=1.0,
                   rot_euler=(math.pi * 0.5, 0.0, 0.0))
    make_ring_tube(bm_rings, (LX, LY, 0.631), 0.0616, 0.0616, 0.0085, major=28, minor=9, z_scale=1.0)
    make_ring_tube(bm_rings, (LX, LY, 0.465), 0.0724, 0.0724, 0.0085, major=28, minor=9, z_scale=1.0)
    # rope_tan: short hanger from the dark ceiling through the loop, small knot above the loop
    make_swept_tube(bm_rope, [(LX, LY, 0.802), (LX, LY, 0.782), (LX + 0.0015, LY, 0.762), (LX, LY, 0.744),
                              (LX, LY, 0.724), (LX, LY, 0.700)],
                    [0.0082, 0.0084, 0.0082, 0.0080, 0.0079, 0.0079], radial_segs=12, cap_rings=3)
    make_blob(bm_rope, (LX, LY, 0.750), (0.0145, 0.0145, 0.0125), segs=16, rings=10)

    # ── moss patch + small autumn leaves on the crown
    make_blob(bm_moss, (-0.170, 0.080, 0.934), (0.135, 0.115, 0.050), segs=24, rings=14,
              flat_bottom=0.35, lump_amp=0.065, lump_seed=41.3)
    make_blob(bm_moss, (-0.282, 0.135, 0.914), (0.076, 0.070, 0.040), segs=20, rings=12,
              flat_bottom=0.35, lump_amp=0.060, lump_seed=43.8)
    make_blob(bm_moss, (-0.062, 0.160, 0.935), (0.072, 0.062, 0.038), segs=20, rings=12,
              flat_bottom=0.35, lump_amp=0.060, lump_seed=45.2)
    add_leaf(bm_leaf_gold, -0.058, 0.000, 0.943, 0.148, 0.066, 0.024, yaw=leaf_yaw(0.55, -0.83), pitch=0.22, bend=0.28, fold=0.17)
    add_leaf(bm_leaf_gold, 0.040, 0.048, 0.940, 0.132, 0.060, 0.023, yaw=leaf_yaw(0.75, -0.66), pitch=0.20, bend=0.28, fold=0.17)
    add_leaf(bm_leaf_coral, 0.110, 0.140, 0.940, 0.122, 0.056, 0.023, yaw=leaf_yaw(-0.20, -0.98), pitch=0.18, bend=0.28, fold=0.17)

    # ── two red-capped spotted mushrooms outside at the right/front
    make_mushroom_cluster(bm_caps, bm_spots, bm_stems, [
        dict(xy=(0.565, -0.385), stem_h=0.125, stem_r=0.044, cap_r=0.085, cap_h=0.078, lip=0.020,
             spot_embed=0.0045,
             spots=[(0.00, 0, 0.0215, 0.0080), (0.44, -72, 0.0175, 0.0080), (0.50, -128, 0.0165, 0.0078),
                    (0.42, -18, 0.0170, 0.0080), (0.50, 145, 0.0168, 0.0078), (0.46, 215, 0.0170, 0.0080),
                    (0.38, 88, 0.0150, 0.0075)]),
        dict(xy=(0.625, -0.434), stem_h=0.082, stem_r=0.027, cap_r=0.052, cap_h=0.048, lip=0.015,
             spot_embed=0.0038,
             spots=[(0.00, 0, 0.0125, 0.0060), (0.46, -78, 0.0108, 0.0060), (0.45, -142, 0.0102, 0.0058),
                    (0.48, -14, 0.0106, 0.0060), (0.42, 118, 0.0103, 0.0058)]),
    ])

    objs = [
        finalize_mesh(bm_bark, "Hollow_Log", "bark", ground_ao=0.36),
        finalize_mesh(bm_ridges, "Hollow_BarkRidges", "bark_dark", ground_ao=0.18),
        finalize_mesh(bm_interior, "Hollow_Interior", "hollow_bark_shadow", ground_ao=0.24, down_ao=0.34),
        finalize_mesh(bm_cushion, "Bed_Cushion", "nest_cushion", ground_ao=0.22, down_ao=0.16),
        finalize_mesh(bm_blanket, "Blanket_Cream", "nest_dome", ground_ao=0.12, down_ao=0.12),
        finalize_mesh(bm_patches, "Blanket_CoralChecks", "roof_coral", ground_ao=0.06, down_ao=0.08),
        finalize_mesh(bm_bolster, "Bed_Bolster", "nest_dome", ground_ao=0.14, down_ao=0.16),
        finalize_mesh(bm_globe, "Lantern_Globe", "lantern_globe", ground_ao=0.0, down_ao=0.0),
        finalize_mesh(bm_frame, "Lantern_Frame", "bridge_wood_dark", ground_ao=0.05),
        finalize_mesh(bm_rings, "Lantern_Rings", "wood_ring", ground_ao=0.05),
        finalize_mesh(bm_rope, "Lantern_Rope", "rope_tan", ground_ao=0.04),
        finalize_mesh(bm_moss, "Log_Moss", "moss", ground_ao=0.18, down_ao=0.14),
        finalize_mesh(bm_leaf_gold, "Log_LeavesGold", "leaf_autumn_b", ground_ao=0.14),
        finalize_mesh(bm_leaf_coral, "Log_LeavesCoral", "leaf_autumn_c", ground_ao=0.14),
        finalize_mesh(bm_caps, "Mushroom_Caps", "mush_cap", ground_ao=0.24),
        finalize_mesh(bm_spots, "Mushroom_Spots", "mush_spot", ground_ao=0.04),
        finalize_mesh(bm_stems, "Mushroom_Stems", "mush_stem", ground_ao=0.30),
    ]
    ground_objects(objs, 0.0)
    return objs


# ───────────────────────────────────────────────────────────── REPORT / MAIN

ASSETS = {
    "woodland_waterfall": build_woodland_waterfall,
    "woodland_bridge": build_woodland_bridge,
    "hollow_log_retreat": build_hollow_log_retreat,
    "lantern_post": build_lantern_post,
}

VIEWS = ["front", "right", "back", "left", "top", "three_quarter"]

# Design targets from the H03 brief (metres, Blender axes: X width, Y depth, Z height; runtime glTF is
# X = X, Y = Z, Z = -Y, so a symmetric footprint has identical axis extents under either naming).
TARGETS = {
    "woodland_waterfall": {"boundsM": [1.10, 0.90, 1.30], "toleranceM": 0.065, "triangles": [8000, 45000], "maxGlbBytes": 2500000},
    "woodland_bridge": {"boundsM": [1.31, 1.065, 0.435], "toleranceM": 0.020, "triangles": [8000, 45000], "maxGlbBytes": 2500000,
                        "reference": "reports/sakura-retreat/blender-qa/blender-build-report.json#vermilion_bridge"},
    "hollow_log_retreat": {"boundsM": [1.32, 0.95, 0.98], "toleranceM": 0.065, "triangles": [8000, 45000], "maxGlbBytes": 2500000},
    "lantern_post": {"boundsM": [0.44, 0.40, 1.10], "toleranceM": 0.040, "triangles": [8000, 45000], "maxGlbBytes": 2500000},
}

# Materials each hero is authored with (every key must exist in content/materials.json and be listed
# in AUTUMN_MAT_HEX with the real content/palette.json hex).
HERO_MATERIALS = {
    "woodland_waterfall": [
        "stone", "stone_light", "stone_dark", "moss",
        "leaf_autumn_a", "leaf_autumn_b", "leaf_autumn_c",
        "petal_yellow", "flower_center",
        "autumn_waterfall_sheet", "autumn_basin_water", "waterfall_foam",
    ],
    "woodland_bridge": [
        "bridge_wood", "bridge_wood_dark", "bark", "bark_dark", "rope_tan",
    ],
    "hollow_log_retreat": [
        "bark", "bark_dark", "hollow_bark_shadow", "wood_ring",
        "nest_cushion", "nest_dome", "roof_coral",
        "lantern_globe", "bridge_wood_dark", "rope_tan",
        "moss", "leaf_autumn_b", "leaf_autumn_c",
        "mush_cap", "mush_spot", "mush_stem",
    ],
    "lantern_post": [
        "stone", "stone_light", "bridge_wood_dark", "bark", "bridge_wood",
        "lantern_globe", "wood_ring", "rope_tan", "moss", "leaf_autumn_b",
    ],
}


def _resolve_material_color(mat_name, materials, palette):
    """Follow content/materials.json `extends` chains to the palette key a material actually renders with."""
    lib = materials["materials"] if isinstance(materials, dict) and "materials" in materials else materials
    cur = lib.get(mat_name)
    seen = 0
    while cur is not None and "color" not in cur and cur.get("extends") and seen < 8:
        cur = lib.get(cur["extends"])
        seen += 1
    if not cur or "color" not in cur:
        return None
    color_ref = cur["color"]
    if color_ref.startswith("#"):
        return color_ref.upper()
    entry = palette["colors"].get(color_ref)
    return entry["hex"].upper() if entry else None


def validate_materials(root, allowed_by_asset):
    """Cross-check every material used by the builders against content/materials.json + palette.json,
    and verify the local Workbench hex table matches the real palette colours."""
    with open(os.path.join(root, "content", "materials.json"), "r", encoding="utf-8") as f:
        materials = json.load(f)
    with open(os.path.join(root, "content", "palette.json"), "r", encoding="utf-8") as f:
        palette = json.load(f)
    lib = materials["materials"]
    errors = []
    allowed = {m for mats in allowed_by_asset.values() for m in mats}
    missing_hex = allowed - set(AUTUMN_MAT_HEX)
    if missing_hex:
        errors.append(f"HERO_MATERIALS entries missing from AUTUMN_MAT_HEX: {sorted(missing_hex)}")
    # Validate the whole local hex map (it also carries the new autumn vegetable/acorn keys for other H03 props).
    for m in sorted(AUTUMN_MAT_HEX):
        if m not in lib:
            errors.append(f"material '{m}' missing from content/materials.json")
            continue
        actual = _resolve_material_color(m, materials, palette)
        if actual is None:
            errors.append(f"material '{m}' does not resolve to a palette colour")
        elif AUTUMN_MAT_HEX[m].upper() != actual:
            errors.append(f"AUTUMN_MAT_HEX['{m}']={AUTUMN_MAT_HEX[m]} != content palette colour {actual}")
        rgb = base.MAT_COLORS.get(m)
        hexv = "#" + "".join(f"{int(round(c * 255)):02X}" for c in rgb) if rgb else None
        if hexv != actual:
            errors.append(f"base.MAT_COLORS['{m}']={hexv} != content palette colour {actual}")
    if errors:
        raise RuntimeError("material/palette validation failed:\n  " + "\n  ".join(errors))
    return materials, palette


def inspect_glb(path):
    """Parse the exported binary GLB and report exactly what the runtime will receive."""
    with open(path, "rb") as f:
        data = f.read()
    magic, version, length = struct.unpack_from("<4sII", data, 0)
    if magic != b"glTF":
        raise RuntimeError(f"{path}: not a GLB")
    off = 12
    gltf = None
    binchunk = b""
    while off < length:
        clen, ctype = struct.unpack_from("<II", data, off)
        off += 8
        chunk = data[off:off + clen]
        off += clen
        if ctype == 0x4E4F534A:
            gltf = json.loads(chunk.decode("utf-8"))
        elif ctype == 0x004E4942:
            binchunk = chunk
    if gltf is None:
        raise RuntimeError(f"{path}: missing JSON chunk")

    def read_accessor(idx):
        acc = gltf["accessors"][idx]
        bv = gltf["bufferViews"][acc["bufferView"]]
        ncomp = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[acc["type"]]
        fmt = {5126: "f", 5123: "H", 5125: "I", 5121: "B"}[acc["componentType"]]
        size = struct.calcsize(fmt) * ncomp
        stride = bv.get("byteStride", size)
        base_off = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
        out = []
        for i in range(acc["count"]):
            vals = struct.unpack_from("<" + fmt * ncomp, binchunk, base_off + i * stride)
            out.append(vals if ncomp > 1 else vals[0])
        return out

    nodes = gltf.get("nodes", [])
    meshes = gltf.get("meshes", [])
    mats = [m.get("name", "") for m in gltf.get("materials", [])]
    primitives = []
    for node in nodes:
        if "mesh" not in node:
            continue
        mesh = meshes[node["mesh"]]
        for prim in mesh["primitives"]:
            attrs = sorted(prim["attributes"].keys())
            mat = mats[prim["material"]] if "material" in prim else None
            tris = gltf["accessors"][prim["indices"]]["count"] // 3 if "indices" in prim else gltf["accessors"][prim["attributes"]["POSITION"]]["count"] // 3
            entry = {"node": node.get("name", mesh.get("name", "")), "material": mat, "attributes": attrs, "triangles": tris,
                     "hasPosition": "POSITION" in attrs, "hasNormal": "NORMAL" in attrs,
                     "hasColor0": "COLOR_0" in attrs, "hasTexcoord0": "TEXCOORD_0" in attrs}
            if mat == "autumn_waterfall_sheet":
                pos = read_accessor(prim["attributes"]["POSITION"])
                uv = read_accessor(prim["attributes"]["TEXCOORD_0"])
                ys = [p[1] for p in pos]
                vs = [t[1] for t in uv]
                us = [t[0] for t in uv]
                n = len(ys)
                my, mv = sum(ys) / n, sum(vs) / n
                cov = sum((ys[i] - my) * (vs[i] - mv) for i in range(n))
                vy = math.sqrt(sum((v - mv) ** 2 for v in vs))
                yy = math.sqrt(sum((y - my) ** 2 for y in ys))
                corr = cov / (vy * yy) if vy > 0 and yy > 0 else 0.0
                # V at the highest / lowest vertices (glTF TEXCOORD_0 as stored)
                hi = [vs[i] for i in range(n) if ys[i] > max(ys) - 0.02]
                lo = [vs[i] for i in range(n) if ys[i] < min(ys) + 0.02]
                entry["waterfallUv"] = {
                    "uvOf": "glTF TEXCOORD_0 (exported as stored; Blender V is flipped by the exporter)",
                    "uRange": [round(min(us), 4), round(max(us), 4)],
                    "vRange": [round(min(vs), 4), round(max(vs), 4)],
                    "vNearTopGlb": [round(min(hi), 4), round(max(hi), 4)],
                    "vNearBottomGlb": [round(min(lo), 4), round(max(lo), 4)],
                    "corrHeightVsV": round(corr, 4),
                }
            primitives.append(entry)
    wf_uv = next((p["waterfallUv"] for p in primitives if "waterfallUv" in p), None)
    return {
        "glbVersion": version,
        "generator": gltf.get("asset", {}).get("generator"),
        "nodes": len(nodes),
        "meshes": len(meshes),
        "materials": mats,
        "primitives": primitives,
        "waterfallUv": wf_uv,
        "allPrimitivesHaveColor0": all(p["hasColor0"] for p in primitives),
        "allPrimitivesHaveTexcoord0": all(p["hasTexcoord0"] for p in primitives),
        "allPrimitivesHaveNormals": all(p["hasNormal"] for p in primitives),
        "allPrimitivesSingleMaterial": all(p["material"] is not None for p in primitives),
    }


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

    blend_dir = os.path.join(root, "assets", "environment", "autumn")
    glb_dir = os.path.join(root, "public", "assets", "environment", "autumn")
    qa_dir = os.path.join(root, "reports", "autumn-hollow", "blender-qa")
    for d in (blend_dir, glb_dir, qa_dir):
        os.makedirs(d, exist_ok=True)

    qa_scripts = os.path.join(root, ".claude", "skills", "blender-asset-qa", "scripts")
    if qa_scripts not in sys.path:
        sys.path.insert(0, qa_scripts)
    import qa_check  # type: ignore

    review_shots = None
    if not skip_review:
        import review_shots  # type: ignore  (read in full before use)

    # Validate material/palette tables up-front against the content files.
    materials_doc, _palette_doc = validate_materials(root, HERO_MATERIALS)

    try:
        bpy.context.preferences.filepaths.save_version = 0  # no .blend1 backups when overwriting
    except Exception:
        pass

    summary = {}
    for asset_id, builder in ASSETS.items():
        if only and asset_id not in only:
            continue
        t0 = time.time()
        print(f"[autumn] === building {asset_id} ===", flush=True)
        clear_scene()
        try:
            bpy.context.preferences.filepaths.save_version = 0
        except Exception:
            pass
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
                "verts": len(ob.data.vertices),
                "islands": qa_res.get("objects", {}).get(ob.name, {}).get("islands"),
                "uvOverlapPct": qa_res.get("objects", {}).get(ob.name, {}).get("uv_overlap_pct"),
                "boundsM": {"min": [round(x, 4) for x in lo], "max": [round(x, 4) for x in hi]},
            })

        # Material sanity for this asset: names are content keys, one material per object.
        used_mats = [ob.data.materials[0].name for ob in objs]
        if len(set(names)) != len(names):
            raise RuntimeError(f"{asset_id}: duplicate object names")
        for m in used_mats:
            if m not in materials_doc["materials"]:
                raise RuntimeError(f"{asset_id}: material '{m}' is not a content/materials.json key")
            if m not in HERO_MATERIALS[asset_id]:
                raise RuntimeError(f"{asset_id}: material '{m}' is not declared in HERO_MATERIALS")
        undeclared = sorted(set(HERO_MATERIALS[asset_id]) - set(used_mats))
        if undeclared:
            print(f"[autumn] NOTE {asset_id}: declared materials not used by any object: {undeclared}", flush=True)

        blend_path = os.path.join(blend_dir, f"{asset_id}.blend")
        glb_path = os.path.join(glb_dir, f"{asset_id}.glb")
        bpy.ops.object.select_all(action="DESELECT")
        for ob in objs:
            ob.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        try:
            bpy.context.preferences.filepaths.save_version = 0
        except Exception:
            pass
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
            # Readable review sheets (review-only changes; the .blend is already saved).
            # Moonbell's get_material() stores sRGB channels in mat.diffuse_color, which Workbench
            # treats as linear and renders washed-out. For the review only we set the viewport
            # colour to the linearised palette hex so the sheets show the real content colours.
            for m in set(used_mats):
                mat = bpy.data.materials.get(m)
                if mat is not None and m in AUTUMN_MAT_HEX:
                    lin = tuple(base.srgb_to_linear(c) for c in _hex_rgb(AUTUMN_MAT_HEX[m]))
                    mat.diffuse_color = (*lin, 1.0)
            sc = bpy.context.scene
            try:
                sc.view_settings.view_transform = "Standard"
                sc.view_settings.look = "None"
                sc.view_settings.exposure = 0.0
                sc.view_settings.gamma = 1.0
                sc.display.shading.background_type = "VIEWPORT"
                sc.display.shading.background_color = (0.86, 0.82, 0.76)
            except Exception as exc:  # pragma: no cover
                print("[autumn] review look setup skipped: " + str(exc), flush=True)
            review_shots.run(
                objects=names,
                out=os.path.join(qa_dir, f"{asset_id}-angles.png"),
                views=list(VIEWS),
                mode="material",
                res=512,
            )

        glb_bytes = os.path.getsize(glb_path)
        with open(glb_path, "rb") as f:
            sha256 = hashlib.sha256(f.read()).hexdigest()
        with open(blend_path, "rb") as f:
            blend_sha256 = hashlib.sha256(f.read()).hexdigest()
        glb_info = inspect_glb(glb_path)
        target = TARGETS[asset_id]
        deltas = [round(dims[k] - target["boundsM"][k], 4) for k in range(3)]
        within = [abs(d) <= target["toleranceM"] for d in deltas]
        comparison = {
            "targetBoundsM": target["boundsM"],
            "measuredBoundsM": dims,
            "deltaM": deltas,
            "toleranceM": target["toleranceM"],
            "withinTolerance": within,
            "allWithinTolerance": all(within),
            "triangleBudget": {"min": target["triangles"][0], "max": target["triangles"][1], "ok": target["triangles"][0] <= exact_tris <= target["triangles"][1]},
            "glbByteBudget": {"max": target["maxGlbBytes"], "ok": glb_bytes <= target["maxGlbBytes"]},
            "runtimeBoundsGlTF_XYZ": [dims[0], dims[2], dims[1]],
        }
        if "reference" in target:
            comparison["reference"] = target["reference"]
            comparison["referenceNote"] = ("Deck planks/stringer stations and arch heights are copied from H02 "
                                           "build_vermilion_bridge; overall envelope 1.305 x 1.065 x 0.4346 m is preserved.")

        summary[asset_id] = {
            "blend": os.path.relpath(blend_path, root).replace("\\", "/"),
            "glb": os.path.relpath(glb_path, root).replace("\\", "/"),
            "glbBytes": glb_bytes,
            "sha256": sha256,
            "blendSha256": blend_sha256,
            "objects": names,
            "materials": used_mats,
            "triangles": exact_tris,
            "boundsM": {"min": [round(x, 4) for x in mins], "max": [round(x, 4) for x in maxs], "dimensions": dims},
            "comparison": comparison,
            "qaPass": bool(qa_res.get("pass")),
            "qaErrors": qa_res.get("errors", []),
            "qaWarnings": qa_res.get("warnings", []),
            "qaGroundZM": qa_res.get("ground_z"),
            "qaProfile": {"profile": "game", "eps": 0.001, "tol": 0.04},
            "perObject": per_obj,
            "glbInspection": glb_info,
        }
        print(f"[autumn] {asset_id}: tris={exact_tris} dims={dims} glb={glb_bytes}B "
              f"qaPass={summary[asset_id]['qaPass']} errors={len(summary[asset_id]['qaErrors'])} "
              f"warnings={len(summary[asset_id]['qaWarnings'])} ({time.time() - t0:.1f}s)", flush=True)
        for e in summary[asset_id]["qaErrors"]:
            print(f"    ERROR: {e}", flush=True)
        for w in summary[asset_id]["qaWarnings"]:
            print(f"    WARN:  {w}", flush=True)
        for po in per_obj:
            print(f"    {po['name']:<24} {po['material']:<20} tris={po['triangles']:<6} islands={po['islands']} uvOverlap={po['uvOverlapPct']}%", flush=True)
        print(f"    comparison: target={target['boundsM']} delta={deltas} within={within}", flush=True)
        if glb_info.get("waterfallUv"):
            print(f"    waterfall UV: {json.dumps(glb_info['waterfallUv'])}", flush=True)

    report_name = "blender-build-report.heroes.json" if not only else "blender-build-report.heroes.dev.json"
    report_path = os.path.join(qa_dir, report_name)
    with open(report_path, "w", encoding="utf-8") as f:
        json.dump(summary, f, indent=2)
    print("[autumn] report written: " + report_path, flush=True)
    print("@@JSON@@" + json.dumps({k: {"qaPass": v["qaPass"], "errors": v["qaErrors"], "warnings": v["qaWarnings"],
                                         "triangles": v["triangles"], "glbBytes": v["glbBytes"], "dims": v["boundsM"]["dimensions"],
                                         "sha256": v["sha256"]}
                                    for k, v in summary.items()}), flush=True)


if __name__ == "__main__":
    main()
