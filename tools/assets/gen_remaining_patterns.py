"""Generate aspect-compensated flat-lit 1024x1024 sRGB pattern textures for A02 Batches 02–07.

Uses exact A01 body width/height ratios so circular emblems stay 100% round on every body:
  pipkin     W=0.560, H=0.515 -> aspect = 0.293
  puddlim    W=0.492, H=0.369 -> aspect = 0.239
  cinderpuff W=0.663, H=0.495 -> aspect = 0.238
  nimbus     W=0.800, H=0.521 -> aspect = 0.207
  noctule    W=0.468, H=0.448 -> aspect = 0.305
  grubbin    W=0.647, H=0.438 -> aspect = 0.215
"""
import math
import os
import sys
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _a02_patterns as p  # noqa: E402

W = H = p.W


def gen_pipkin():
    asp = 0.293
    out = []
    # PIP-001 Pipkin: warm peach body + soft cream front belly oval
    im = Image.new("RGB", (W, H), p.hex_rgb("#EEDAC5"))
    d = ImageDraw.Draw(im)
    p.draw_ellipse_uv(d, 0.50, 0.28, 1.35, 0.21, asp, 0, p.hex_rgb("#FFF5EA"))
    out.append(p.save_tex("pipkin", "T_Pipkin_PIP-001_BaseColor.png", im.filter(ImageFilter.GaussianBlur(radius=4))))

    # PIP-002 Coco: warm cocoa body + cream face patch & rump dip
    im = Image.new("RGB", (W, H), p.hex_rgb("#BC947C"))
    d = ImageDraw.Draw(im)
    p.draw_ellipse_uv(d, 0.53, 0.42, 1.10, 0.28, asp, -18, p.hex_rgb("#F1DCC6"))
    p.draw_ellipse_uv(d, 0.16, 0.30, 1.25, 0.18, asp, 14, p.hex_rgb("#926C5D"))
    p.draw_ellipse_uv(d, 0.84, 0.30, 1.25, 0.18, asp, -14, p.hex_rgb("#926C5D"))
    out.append(p.save_tex("pipkin", "T_Pipkin_PIP-002_BaseColor.png", im.filter(ImageFilter.GaussianBlur(radius=3))))

    # PIP-004 Mossbun: richer dappled sage-green + smooth scalloped cream belly
    im = p.fill_vertical_gradient("#AEC084", "#C2D4A6")
    p.draw_belly_scallop_fill(im, 0.22, 0.032, 3.0, p.hex_rgb("#F0E7CE"))
    d = ImageDraw.Draw(im)
    moss = p.hex_rgb("#7F9B6C")
    for u0 in (0.28, 0.72):
        for du, dv, rv in ((0.0, 0.34, 0.082), (0.045, 0.44, 0.052), (-0.05, 0.42, 0.045), (0.0, 0.54, 0.030)):
            p.draw_circle_uv(d, u0 + du, dv, rv, asp, moss)
    out.append(p.save_tex("pipkin", "T_Pipkin_PIP-004_BaseColor.png", im.filter(ImageFilter.GaussianBlur(radius=2))))

    # PIP-005 Petalop: pastel pink body + larger crisp front blossom emblem & soft flank dots
    im = Image.new("RGB", (W, H), p.hex_rgb("#E8C5D9"))
    d = ImageDraw.Draw(im)
    p.draw_flower_uv(d, 0.50, 0.27, 0.088, asp, p.hex_rgb("#FFF0E0"), p.hex_rgb("#CB96B7"), 5)
    spot = p.lerp_rgb(p.hex_rgb("#E8C5D9"), p.hex_rgb("#CB96B7"), 0.62)
    for u0 in (0.28, 0.72):
        for du, dv, rv in ((0.0, 0.44, 0.040), (0.04, 0.32, 0.028), (-0.045, 0.34, 0.032)):
            p.draw_circle_uv(d, u0 + du, dv, rv, asp, spot)
    out.append(p.save_tex("pipkin", "T_Pipkin_PIP-005_BaseColor.png", im))

    # PIP-006 Snowdrop: ice-white pearl + crisper saturated sky-blue 6-point snowflake
    im = p.fill_vertical_gradient("#D4E1F0", "#E8F1F5")
    d = ImageDraw.Draw(im)
    for u0 in (0.30, 0.70):
        p.draw_snowflake_uv(d, u0, 0.46, 0.115, asp, p.hex_rgb("#9EC9DF"))
    out.append(p.save_tex("pipkin", "T_Pipkin_PIP-006_BaseColor.png", im))

    # PIP-007 Honeyhop: richer golden honey-amber + crisp honeycomb hexagon flank cells
    im = p.fill_vertical_gradient("#E7BC6C", "#F3D397")
    d = ImageDraw.Draw(im)
    cell = p.hex_rgb("#CE9B4E")
    for u0 in (0.30, 0.70):
        for du, dv in ((0.0, 0.42), (0.036, 0.47), (-0.036, 0.47), (0.0, 0.32), (0.036, 0.37)):
            p.draw_star_uv(d, u0 + du, dv, 0.036, asp, cell, rot_deg=30, points=6, inner=0.99)
    out.append(p.save_tex("pipkin", "T_Pipkin_PIP-007_BaseColor.png", im))

    # PIP-008 Dreamlop: richer lavender-periwinkle pearl + large bright cream-gold stars
    im = p.fill_vertical_gradient("#B2B4E4", "#C8BCE7")
    d = ImageDraw.Draw(im)
    star = p.hex_rgb("#FFF3CC")
    for u0, sgn in ((0.31, 1), (0.69, -1)):
        p.draw_star_uv(d, u0, 0.46, 0.072, asp, star, rot_deg=-8 * sgn)
        p.draw_star_uv(d, u0 - 0.055 * sgn, 0.58, 0.034, asp, star, rot_deg=14 * sgn)
        p.draw_circle_uv(d, u0 + 0.045 * sgn, 0.34, 0.018, asp, p.hex_rgb("#F0DDEC"))
    out.append(p.save_tex("pipkin", "T_Pipkin_PIP-008_BaseColor.png", im))

    # PIP-009 Celestip: rich pastel mint-lavender-cream aurora + chest blossom + visible flank star
    im = p.fill_aurora_gradient("#CBE3F5", "#9ADEC8", "#CFAEEB", "#F8E0A0")
    im = p.draw_aurora_ribbons(im, "#FFFFFF", "#CFAEEB", "#F8E0A0", flank_us=(0.30, 0.70))
    d = ImageDraw.Draw(im)
    p.draw_flower_uv(d, 0.50, 0.26, 0.074, asp, p.hex_rgb("#FFFFFF"), p.hex_rgb("#CFAEEB"), 5)
    for u0, sgn in ((0.31, 1), (0.69, -1)):
        p.draw_star_uv(d, u0, 0.48, 0.066, asp, p.hex_rgb("#F8E0A0"))
        p.draw_star_uv(d, u0 - sgn * 0.05, 0.60, 0.028, asp, p.hex_rgb("#FFFFFF"), points=4, inner=0.35)
    out.append(p.save_tex("pipkin", "T_Pipkin_PIP-009_BaseColor.png", im))
    return out


def gen_puddlim():
    asp = 0.239
    out = []
    # PUD-002 Pebble: taupe body + river-pebble spots
    im = Image.new("RGB", (W, H), p.hex_rgb("#D5D0C7"))
    d = ImageDraw.Draw(im)
    peb = p.hex_rgb("#B5B9BD")
    for u0 in (0.25, 0.75):
        for du, dv, rr, rv in ((0.0, 0.64, 1.35, 0.068), (0.07, 0.52, 1.2, 0.042), (-0.06, 0.56, 1.15, 0.036), (0.02, 0.78, 1.2, 0.040)):
            p.draw_ellipse_uv(d, u0 + du, dv, rr, rv, asp, 8, peb)
    out.append(p.save_tex("puddlim", "T_Puddlim_PUD-002_BaseColor.png", im))

    # PUD-003 Lilypad: scalloped pale-cream belly fill + organic moss back spots
    im = Image.new("RGB", (W, H), p.hex_rgb("#BCD8AE"))
    p.draw_belly_scallop_fill(im, 0.26, 0.036, 3.0, p.hex_rgb("#E5F0D6"))
    d = ImageDraw.Draw(im)
    sp = p.hex_rgb("#87B59A")
    for u0 in (0.28, 0.72):
        for du, dv, rr, rv in ((0.0, 0.66, 1.35, 0.058), (0.07, 0.54, 1.2, 0.038), (-0.07, 0.58, 1.15, 0.034)):
            p.draw_ellipse_uv(d, u0 + du, dv, rr, rv, asp, 0, sp)
    out.append(p.save_tex("puddlim", "T_Puddlim_PUD-003_BaseColor.png", im))

    # PUD-004 Axolumi: pink + smooth soft cream belly fill
    im = Image.new("RGB", (W, H), p.hex_rgb("#F1C9D5"))
    p.draw_belly_scallop_fill(im, 0.25, 0.032, 2.0, p.hex_rgb("#FFF0E9"), soft_px=4)
    out.append(p.save_tex("puddlim", "T_Puddlim_PUD-004_BaseColor.png", im))

    # PUD-005 Blue Lagoon: turquoise-mint gradient + sweeping tapered curling white cresting wave + droplets
    im = p.fill_vertical_gradient("#C9EFE8", "#8AD1D0", "#90D5D2")
    p.draw_belly_scallop_fill(im, 0.20, 0.028, 2.0, p.hex_rgb("#E3F6F2"), soft_px=3)
    d = ImageDraw.Draw(im)
    for u0, sgn in ((0.30, -1), (0.70, 1)):
        wave_pts = [
            (u0 - sgn * 0.11, 0.42),
            (u0 - sgn * 0.05, 0.48),
            (u0 + sgn * 0.02, 0.60),
            (u0 + sgn * 0.07, 0.62),
            (u0 + sgn * 0.08, 0.54),
        ]
        p.draw_tapered_swoosh_uv(d, wave_pts, lambda t: 32.0 * (0.28 + 0.72 * math.sin(t * math.pi * 0.90)), p.hex_rgb("#FFFFFF"), asp)
        p.draw_curl_spiral_uv(d, u0 + sgn * 0.05, 0.56, 0.068, 1.05, asp, sgn, 20, p.hex_rgb("#FFFFFF"), taper=True)
        for du, dv, rv in ((0.10, 0.67, 0.020), (0.12, 0.58, 0.015), (-0.02, 0.69, 0.016)):
            p.draw_teardrop_uv(d, u0 + sgn * du, dv, rv, asp, 14 * sgn, p.hex_rgb("#FFFFFF"))
    out.append(p.save_tex("puddlim", "T_Puddlim_PUD-005_BaseColor.png", im))

    # PUD-006 Coralfin: peach-coral + cream belly fill + organic curling cream wave-scroll
    im = p.fill_vertical_gradient("#FFF0DB", "#F1BEAD", "#EEB5A4")
    p.draw_belly_scallop_fill(im, 0.22, 0.030, 2.0, p.hex_rgb("#FFF0DB"), soft_px=3)
    d = ImageDraw.Draw(im)
    for u0, sgn in ((0.30, -1), (0.70, 1)):
        p.draw_tapered_swoosh_uv(
            d,
            [(u0 - sgn * 0.10, 0.44), (u0 - sgn * 0.02, 0.56), (u0 + sgn * 0.08, 0.48)],
            lambda t: 24.0 * math.sin(t * math.pi),
            p.hex_rgb("#FFF0DB"), asp,
        )
        p.draw_curl_spiral_uv(d, u0 + sgn * 0.04, 0.55, 0.058, 1.10, asp, sgn, 16, p.hex_rgb("#FFF4E4"), taper=True)
    out.append(p.save_tex("puddlim", "T_Puddlim_PUD-006_BaseColor.png", im))

    # PUD-007 Jellydrop: periwinkle + crisp glossy white raindrop clusters shifted forward
    im = p.fill_vertical_gradient("#B5BCE4", "#D1D8EF")
    d = ImageDraw.Draw(im)
    for u0, sgn in ((0.31, -1), (0.69, 1)):
        for du, dv, rv in ((0.0, 0.62, 0.052), (0.065, 0.50, 0.036), (-0.055, 0.54, 0.026)):
            p.draw_teardrop_uv(d, u0 + sgn * du, dv, rv, asp, 14 * sgn, p.hex_rgb("#EAF6F8"))
    out.append(p.save_tex("puddlim", "T_Puddlim_PUD-007_BaseColor.png", im))

    # PUD-008 Tidehorn: teal body + bold creamy scalloped belly + dynamic curling spiral ocean wave
    im = p.fill_vertical_gradient("#E7DFC5", "#9AD0C8", "#7FBFC0")
    p.draw_belly_scallop_fill(im, 0.28, 0.042, 2.0, p.hex_rgb("#F2E8D2"), soft_px=2)
    d = ImageDraw.Draw(im)
    for u0, sgn in ((0.29, -1), (0.71, 1)):
        p.draw_curl_spiral_uv(d, u0, 0.54, 0.115, 1.35, asp, sgn, 24, p.hex_rgb("#F2E8D2"), taper=True)
        p.draw_tapered_swoosh_uv(
            d,
            [(u0 - sgn * 0.10, 0.40), (u0, 0.42), (u0 + sgn * 0.09, 0.54)],
            lambda t: 18.0 * (0.4 + 0.6 * math.sin(t * math.pi)),
            p.hex_rgb("#6CA9AB"), asp,
        )
    out.append(p.save_tex("puddlim", "T_Puddlim_PUD-008_BaseColor.png", im))

    # PUD-009 Pearlescent: clean luminous iridescent mint-lavender-peach gradient (NO horizontal stripes!)
    im = p.fill_aurora_gradient("#DCE9F2", "#9CDED3", "#D2BAE9", "#F7E2C2")
    im = p.draw_aurora_ribbons(im, "#FFFFFF", "#D7C8EB", "#F5E7CD", flank_us=(0.30, 0.70))
    out.append(p.save_tex("puddlim", "T_Puddlim_PUD-009_BaseColor.png", im))
    return out


def gen_cinderpuff():
    asp = 0.238
    out = []
    # CIN-002 Toastie: toasted golden-brown crown gradient + crumb spots
    im = p.fill_vertical_gradient("#F8E5C7", "#C99872", "#E9C39C")
    d = ImageDraw.Draw(im)
    for u0 in (0.25, 0.75):
        for du, dv, rv in ((0.0, 0.36, 0.028), (0.05, 0.44, 0.018), (-0.04, 0.42, 0.020)):
            p.draw_circle_uv(d, u0 + du, dv, rv, asp, p.hex_rgb("#F8E5C7"))
    out.append(p.save_tex("cinderpuff", "T_Cinderpuff_CIN-002_BaseColor.png", im.filter(ImageFilter.GaussianBlur(radius=2))))

    # CIN-003 Sootkin: slate body + smooth scalloped pale-ash belly fill + ash dots
    im = Image.new("RGB", (W, H), p.hex_rgb("#777783"))
    p.draw_belly_scallop_fill(im, 0.24, 0.038, 3.0, p.hex_rgb("#D1C8CE"), soft_px=2)
    d = ImageDraw.Draw(im)
    for u0 in (0.31, 0.69):
        for du, dv, rv in ((0.0, 0.44, 0.034), (0.048, 0.34, 0.022), (-0.04, 0.32, 0.020)):
            p.draw_circle_uv(d, u0 + du, dv, rv, asp, p.hex_rgb("#D1C8CE"))
    out.append(p.save_tex("cinderpuff", "T_Cinderpuff_CIN-003_BaseColor.png", im))

    # CIN-004 Magmellow: terracotta + organic molten amber-gold lava river swoosh + ember dots
    im = Image.new("RGB", (W, H), p.hex_rgb("#D99D8B"))
    d = ImageDraw.Draw(im)
    for u0, sgn in ((0.31, -1), (0.69, 1)):
        lava = [(u0 - sgn * 0.10, 0.20), (u0 - sgn * 0.04, 0.32), (u0 + sgn * 0.03, 0.36), (u0 + sgn * 0.09, 0.50)]
        p.draw_tapered_swoosh_uv(d, lava, lambda t: 38.0 * (0.45 + 0.55 * math.sin(t * math.pi)), p.hex_rgb("#F3C18C"), asp)
        p.draw_tapered_swoosh_uv(d, lava, lambda t: 18.0 * (0.35 + 0.65 * math.sin(t * math.pi)), p.hex_rgb("#F8DEBC"), asp)
        p.draw_circle_uv(d, u0 - sgn * 0.01, 0.48, 0.028, asp, p.hex_rgb("#F8DEBC"))
        p.draw_circle_uv(d, u0 + sgn * 0.05, 0.58, 0.018, asp, p.hex_rgb("#FFF2D4"))
    out.append(p.save_tex("cinderpuff", "T_Cinderpuff_CIN-004_BaseColor.png", im))

    # CIN-005 Sunflare: golden yellow + bold cream sun-dot halo cluster on visible flank
    im = p.fill_vertical_gradient("#E8B56B", "#F4D58C")
    d = ImageDraw.Draw(im)
    for u0 in (0.31, 0.69):
        for du, dv, rv in ((0.0, 0.42, 0.044), (0.05, 0.32, 0.028), (-0.05, 0.34, 0.026), (0.02, 0.54, 0.024)):
            p.draw_circle_uv(d, u0 + du, dv, rv, asp, p.hex_rgb("#FFF2CE"))
    out.append(p.save_tex("cinderpuff", "T_Cinderpuff_CIN-005_BaseColor.png", im))

    # CIN-006 Blue Ember: periwinkle + sweeping tapered ice-blue & white flame-wave swoosh
    im = p.fill_vertical_gradient("#CFC4EB", "#B0C4EC")
    d = ImageDraw.Draw(im)
    for u0, sgn in ((0.31, -1), (0.69, 1)):
        sw = [(u0 - sgn * 0.11, 0.26), (u0 - sgn * 0.02, 0.38), (u0 + sgn * 0.07, 0.46), (u0 + sgn * 0.10, 0.58)]
        p.draw_tapered_swoosh_uv(d, sw, lambda t: 36.0 * math.sin(t * math.pi * 0.92), p.hex_rgb("#83BBD8"), asp)
        p.draw_tapered_swoosh_uv(d, sw, lambda t: 16.0 * math.sin(t * math.pi * 0.92), p.hex_rgb("#E9F5FF"), asp)
    out.append(p.save_tex("cinderpuff", "T_Cinderpuff_CIN-006_BaseColor.png", im))

    # CIN-007 Obsidian: charcoal-plum + dynamic tapered copper magma flame swoosh & diamond sparks
    im = Image.new("RGB", (W, H), p.hex_rgb("#595563"))
    d = ImageDraw.Draw(im)
    for u0, sgn in ((0.31, -1), (0.69, 1)):
        sw = [(u0 - sgn * 0.11, 0.24), (u0 - sgn * 0.02, 0.36), (u0 + sgn * 0.08, 0.44)]
        p.draw_tapered_swoosh_uv(d, sw, lambda t: 30.0 * math.sin(t * math.pi), p.hex_rgb("#C89179"), asp)
        p.draw_star_uv(d, u0, 0.48, 0.044, asp, p.hex_rgb("#F0C8AE"), points=4, inner=0.38)
        p.draw_star_uv(d, u0 + sgn * 0.055, 0.34, 0.026, asp, p.hex_rgb("#D8B9AF"), points=4, inner=0.40)
    out.append(p.save_tex("cinderpuff", "T_Cinderpuff_CIN-007_BaseColor.png", im))

    # CIN-008 Solstice: luminous cream-peach-lavender-gold pearlescent wash + solar diamond sparkles
    im = p.fill_aurora_gradient("#FFE8C6", "#F7CBB4", "#DCCEEB", "#EBC98C")
    im = p.draw_aurora_ribbons(im, "#FFFFFF", "#F6D5C1", "#EBC98C", flank_us=(0.30, 0.70))
    d = ImageDraw.Draw(im)
    for u0, sgn in ((0.31, -1), (0.69, 1)):
        p.draw_star_uv(d, u0, 0.44, 0.054, asp, p.hex_rgb("#FFFFFF"), points=4, inner=0.34)
        p.draw_star_uv(d, u0 + sgn * 0.055, 0.30, 0.032, asp, p.hex_rgb("#EBC98C"), points=4, inner=0.36)
        p.draw_star_uv(d, u0 - sgn * 0.045, 0.56, 0.022, asp, p.hex_rgb("#FFF9E0"), points=4, inner=0.38)
    out.append(p.save_tex("cinderpuff", "T_Cinderpuff_CIN-008_BaseColor.png", im))
    return out


def gen_nimbus():
    asp = 0.207
    out = []
    # NIM-002 Drizzle: pastel blue + crisp white/ice teardrop marks on front-visible lobes
    im = p.fill_vertical_gradient("#8EB2D4", "#C2D9ED")
    d = ImageDraw.Draw(im)
    for u0 in (0.36, 0.64):
        p.draw_teardrop_uv(d, u0, 0.56, 0.058, asp, 0, p.hex_rgb("#FFFFFF"))
        p.draw_teardrop_uv(d, u0 + (0.048 if u0 > 0.5 else -0.048), 0.42, 0.038, asp, 0, p.hex_rgb("#EAF4FB"))
    out.append(p.save_tex("nimbus", "T_Nimbus_NIM-002_BaseColor.png", im))

    # NIM-003 Peachsky: warm sunset peach-to-blush gradient
    im = p.fill_vertical_gradient("#EAB4AC", "#F9E5D1", "#F4D1BB")
    out.append(p.save_tex("nimbus", "T_Nimbus_NIM-003_BaseColor.png", im))

    # NIM-004 Breezy: mint cloud + BIG crisp white curling wind-swirl spiral on front-visible lobe
    im = p.fill_vertical_gradient("#A9D2C4", "#C4E3DA")
    d = ImageDraw.Draw(im)
    for u0, sgn in ((0.36, -1), (0.64, 1)):
        p.draw_curl_spiral_uv(d, u0, 0.46, 0.115, 1.35, asp, sgn, 24, p.hex_rgb("#FFFFFF"), taper=True)
        p.draw_tapered_swoosh_uv(
            d,
            [(u0 - sgn * 0.09, 0.34), (u0 - sgn * 0.02, 0.36), (u0 + sgn * 0.06, 0.32)],
            lambda t: 18.0 * math.sin(t * math.pi),
            p.hex_rgb("#EAF3E9"), asp,
        )
    out.append(p.save_tex("nimbus", "T_Nimbus_NIM-004_BaseColor.png", im))

    # NIM-005 Thunderbun: storm-cloud purple-grey + BIG crisp yellow lightning bolt on front-right lobe
    im = p.fill_vertical_gradient("#8987A2", "#B5B3CB")
    d = ImageDraw.Draw(im)
    bolt = p.hex_rgb("#F2D98E")
    for u0 in (0.36, 0.64):
        cx, cy = p.uv_to_px(u0, 0.44)
        pts = [(cx - 12, cy - 72), (cx + 22, cy - 72), (cx + 3, cy - 8), (cx + 30, cy - 8), (cx - 18, cy + 72), (cx - 2, cy + 8), (cx - 28, cy + 8)]
        d.polygon(pts, fill=bolt)
    out.append(p.save_tex("nimbus", "T_Nimbus_NIM-005_BaseColor.png", im))

    # NIM-006 Haloft: cream-gold + soft sweeping golden-cream wind ribbons
    im = p.fill_vertical_gradient("#E4C998", "#FFF8EC", "#F8EEDB")
    d = ImageDraw.Draw(im)
    for u0, sgn in ((0.36, -1), (0.64, 1)):
        p.draw_tapered_swoosh_uv(
            d,
            [(u0 - sgn * 0.09, 0.38), (u0, 0.48), (u0 + sgn * 0.09, 0.42)],
            lambda t: 24.0 * math.sin(t * math.pi),
            p.hex_rgb("#FFFFFF"), asp,
        )
    out.append(p.save_tex("nimbus", "T_Nimbus_NIM-006_BaseColor.png", im))

    # NIM-007 Rainbowisp: smooth diagonal pastel rainbow wash flowing toward the tail (NO flat stripes!)
    im = p.fill_aurora_gradient("#F2D2E1", "#B9E3D3", "#CFC5EE", "#F9DF9F")
    overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)
    for dv, hx in ((0.14, "#E9BCD4"), (0.04, "#F5DDA5"), (-0.06, "#B9DED0"), (-0.16, "#C6C1E9")):
        for u0, sgn in ((0.34, -1), (0.66, 1)):
            pts = [(u0 - sgn * 0.14, 0.34 + dv), (u0, 0.46 + dv), (u0 + sgn * 0.14, 0.56 + dv)]
            p.draw_tapered_swoosh_uv(od, pts, lambda t: 54.0 * math.sin(t * math.pi), (*p.hex_rgb(hx), 215), asp)
    overlay = overlay.filter(ImageFilter.GaussianBlur(radius=6))
    im = Image.alpha_composite(im.convert("RGBA"), overlay).convert("RGB")
    out.append(p.save_tex("nimbus", "T_Nimbus_NIM-007_BaseColor.png", im))

    # NIM-008 Nebuloom: rich pastel nebula gradient + crisp warm-cream spiral swirl & twin star sparkles
    im = p.fill_aurora_gradient("#BDBEE6", "#9FDCD6", "#D9B8EC", "#F4E7D6")
    im = p.draw_aurora_ribbons(im, "#FFFFFF", "#D9B8EC", "#9FDCD6", flank_us=(0.35, 0.65))
    d = ImageDraw.Draw(im)
    for u0, sgn in ((0.35, -1), (0.65, 1)):
        p.draw_curl_spiral_uv(d, u0, 0.42, 0.105, 1.35, asp, sgn, 20, p.hex_rgb("#FFF8E8"), taper=True)
        p.draw_star_uv(d, u0 - sgn * 0.055, 0.56, 0.042, asp, p.hex_rgb("#FFFFFF"), points=4, inner=0.34)
        p.draw_star_uv(d, u0 + sgn * 0.045, 0.28, 0.028, asp, p.hex_rgb("#F4E7D6"), points=4, inner=0.36)
    out.append(p.save_tex("nimbus", "T_Nimbus_NIM-008_BaseColor.png", im))
    return out


def gen_noctule():
    asp = 0.305
    out = []
    # NOC-002 Duskie: blush-pink + crisp bright cream crescent moon on front-right cheek
    im = Image.new("RGB", (W, H), p.hex_rgb("#E5B8C8"))
    d = ImageDraw.Draw(im)
    for u0 in (0.39, 0.61):
        p.draw_circle_uv(d, u0, 0.34, 0.056, asp, p.hex_rgb("#FFF0DC"))
        p.draw_circle_uv(d, u0 + 0.020 * asp, 0.36, 0.044, asp, p.hex_rgb("#E5B8C8"))
    out.append(p.save_tex("noctule", "T_Noctule_NOC-002_BaseColor.png", im))

    # NOC-003 Mochibat: cream + bold rounded mocha & latte calico spots
    im = Image.new("RGB", (W, H), p.hex_rgb("#F0DDC6"))
    d = ImageDraw.Draw(im)
    mocha = p.hex_rgb("#BFA18D")
    latte = p.hex_rgb("#D8B8A4")
    p.draw_ellipse_uv(d, 0.44, 0.78, 1.35, 0.11, asp, 15, mocha)
    p.draw_ellipse_uv(d, 0.60, 0.74, 1.25, 0.095, asp, -18, latte)
    p.draw_ellipse_uv(d, 0.32, 0.42, 1.2, 0.082, asp, 10, mocha)
    p.draw_ellipse_uv(d, 0.68, 0.42, 1.2, 0.078, asp, -10, latte)
    out.append(p.save_tex("noctule", "T_Noctule_NOC-003_BaseColor.png", im))

    # NOC-004 Mothkin: sage-green + crisp scalloped cream belly apron
    im = Image.new("RGB", (W, H), p.hex_rgb("#C5D4B6"))
    p.draw_belly_scallop_fill(im, 0.24, 0.032, 5.0, p.hex_rgb("#F0E5CB"), soft_px=1)
    out.append(p.save_tex("noctule", "T_Noctule_NOC-004_BaseColor.png", im))

    # NOC-005 Vampuff: dusty violet + larger crisp pink heart chest emblem
    im = Image.new("RGB", (W, H), p.hex_rgb("#947EAD"))
    d = ImageDraw.Draw(im)
    p.draw_heart_uv(d, 0.50, 0.26, 0.102, asp, p.hex_rgb("#E4B1BA"))
    out.append(p.save_tex("noctule", "T_Noctule_NOC-005_BaseColor.png", im))

    # NOC-006 Echowing: periwinkle + 3 bold crisp white sonar arcs on chest
    im = Image.new("RGB", (W, H), p.hex_rgb("#AFC3E8"))
    d = ImageDraw.Draw(im)
    cx, cy = p.uv_to_px(0.50, 0.22)
    for rad in (28, 52, 76):
        d.arc([cx - rad * asp * 2.2, cy - rad, cx + rad * asp * 2.2, cy + rad], start=200, end=340, fill=p.hex_rgb("#FFFFFF"), width=12)
    out.append(p.save_tex("noctule", "T_Noctule_NOC-006_BaseColor.png", im))

    # NOC-007 Eclipse: deep slate indigo + bold golden eclipse crescent & stars
    im = Image.new("RGB", (W, H), p.hex_rgb("#555875"))
    d = ImageDraw.Draw(im)
    p.draw_circle_uv(d, 0.50, 0.26, 0.092, asp, p.hex_rgb("#E0BE8A"))
    p.draw_circle_uv(d, 0.50, 0.29, 0.070, asp, p.hex_rgb("#555875"))
    for u0 in (0.34, 0.66, 0.24, 0.76):
        p.draw_star_uv(d, u0, 0.36, 0.034, asp, p.hex_rgb("#E8C894"), points=4, inner=0.34)
    out.append(p.save_tex("noctule", "T_Noctule_NOC-007_BaseColor.png", im))

    # NOC-008 Nyxora: rich midnight violet + bold glowing forehead star & celestial constellations
    im = p.fill_vertical_gradient("#464561", "#58557A")
    d = ImageDraw.Draw(im)
    p.draw_star_uv(d, 0.50, 0.78, 0.076, asp, p.hex_rgb("#EAE0F5"), points=4, inner=0.32)
    for u0 in (0.36, 0.64):
        p.draw_star_uv(d, u0, 0.32, 0.038, asp, p.hex_rgb("#FFF3D8"), points=4, inner=0.32)
        p.draw_star_uv(d, u0 + (0.04 if u0 > 0.5 else -0.04), 0.22, 0.026, asp, p.hex_rgb("#7AC4C8"), points=4, inner=0.34)
    out.append(p.save_tex("noctule", "T_Noctule_NOC-008_BaseColor.png", im))
    return out


def gen_grubbin():
    asp = 0.215
    out = []
    # GRU-002 Mudmunch: clay brown + big organic rounded cream mud-splash patch
    im = Image.new("RGB", (W, H), p.hex_rgb("#C3A086"))
    d = ImageDraw.Draw(im)
    for u0, sgn in ((0.30, -1), (0.70, 1)):
        p.draw_ellipse_uv(d, u0, 0.50, 1.4, 0.18, asp, 14 * sgn, p.hex_rgb("#EAD8C0"))
        p.draw_ellipse_uv(d, u0 + sgn * 0.05, 0.32, 1.15, 0.11, asp, -10 * sgn, p.hex_rgb("#EAD8C0"))
    out.append(p.save_tex("grubbin", "T_Grubbin_GRU-002_BaseColor.png", im))

    # GRU-003 Truffle: taupe + soft scalloped cream face mask & bold mushroom-cap spots
    im = Image.new("RGB", (W, H), p.hex_rgb("#DCC5AE"))
    d = ImageDraw.Draw(im)
    p.draw_ellipse_uv(d, 0.50, 0.38, 1.50, 0.28, asp, 0, p.hex_rgb("#F4E7D5"))
    for u0 in (0.42, 0.60):
        p.draw_circle_uv(d, u0, 0.74, 0.052, asp, p.hex_rgb("#F4E7D5"))
    for u0 in (0.31, 0.69):
        p.draw_circle_uv(d, u0, 0.52, 0.064, asp, p.hex_rgb("#F4E7D5"))
        p.draw_circle_uv(d, u0 + (0.05 if u0 > 0.5 else -0.05), 0.38, 0.036, asp, p.hex_rgb("#F4E7D5"))
    out.append(p.save_tex("grubbin", "T_Grubbin_GRU-003_BaseColor.png", im))

    # GRU-004 Fossilump: sandstone + HUGE crisp cream-tan ammonite spiral on visible flank
    im = Image.new("RGB", (W, H), p.hex_rgb("#E6C7A4"))
    d = ImageDraw.Draw(im)
    for u0, sgn in ((0.33, -1), (0.67, 1)):
        p.draw_curl_spiral_uv(d, u0, 0.46, 0.21, 2.35, asp, sgn, 26, p.hex_rgb("#F3E5CF"), taper=False)
    out.append(p.save_tex("grubbin", "T_Grubbin_GRU-004_BaseColor.png", im))

    # GRU-005 Geodekin: lavender-stone + organic jagged/wavy layered geode mineral strata
    im = p.fill_vertical_gradient("#968BAD", "#B9B1C9")
    d = ImageDraw.Draw(im)
    for u0, sgn in ((0.30, -1), (0.70, 1)):
        s1 = [(u0 - sgn * 0.12, 0.28), (u0 - sgn * 0.04, 0.38), (u0 + sgn * 0.04, 0.46), (u0 + sgn * 0.13, 0.62)]
        s2 = [(u0 - sgn * 0.10, 0.18), (u0, 0.28), (u0 + sgn * 0.12, 0.44)]
        p.draw_tapered_swoosh_uv(d, s1, lambda t: 30.0 * (0.4 + 0.6 * math.sin(t * math.pi)), p.hex_rgb("#E6D7F3"), asp)
        p.draw_tapered_swoosh_uv(d, s2, lambda t: 22.0 * (0.4 + 0.6 * math.sin(t * math.pi)), p.hex_rgb("#C9D8E9"), asp)
    out.append(p.save_tex("grubbin", "T_Grubbin_GRU-005_BaseColor.png", im))

    # GRU-006 Terracotta: warm clay + BIG bold cream pottery diamonds & zig-zag chevron band
    im = Image.new("RGB", (W, H), p.hex_rgb("#CF9680"))
    d = ImageDraw.Draw(im)
    for u0 in (0.30, 0.70):
        p.draw_pottery_chevron_uv(d, u0, 0.40, 0.24, 0.085, asp, p.hex_rgb("#F2E2CC"), p.hex_rgb("#E7B79B"))
    out.append(p.save_tex("grubbin", "T_Grubbin_GRU-006_BaseColor.png", im))

    # GRU-007 Jadeling: carved-jade green + sweeping organic curled cream cloud-scroll filigree
    im = p.fill_vertical_gradient("#7FB39E", "#B5D7BF")
    d = ImageDraw.Draw(im)
    for u0, sgn in ((0.30, -1), (0.70, 1)):
        sc = [(u0 - sgn * 0.11, 0.30), (u0 - sgn * 0.02, 0.44), (u0 + sgn * 0.08, 0.52)]
        p.draw_tapered_swoosh_uv(d, sc, lambda t: 26.0 * (0.35 + 0.65 * math.sin(t * math.pi)), p.hex_rgb("#F0E4C9"), asp)
        p.draw_curl_spiral_uv(d, u0 + sgn * 0.05, 0.54, 0.068, 1.15, asp, sgn, 16, p.hex_rgb("#F0E4C9"), taper=True)
    out.append(p.save_tex("grubbin", "T_Grubbin_GRU-007_BaseColor.png", im))

    # GRU-008 Royal Amber: golden amber + crisp organic cream-gold botanical leaf-vine filigree
    im = p.fill_vertical_gradient("#D49B49", "#F1CD87")
    d = ImageDraw.Draw(im)
    for u0, sgn in ((0.30, -1), (0.70, 1)):
        p.draw_vine_filigree_uv(d, u0 - sgn * 0.11, 0.28, u0 + sgn * 0.11, 0.58, asp, p.hex_rgb("#F7E6C6"), stem_w=12, leaf_rv=0.052)
    out.append(p.save_tex("grubbin", "T_Grubbin_GRU-008_BaseColor.png", im))
    return out


if __name__ == "__main__":
    total = 0
    for fn in (gen_pipkin, gen_puddlim, gen_cinderpuff, gen_nimbus, gen_noctule, gen_grubbin):
        r = fn()
        print(f"{fn.__name__}: {len(r)} textures")
        total += len(r)
    print(f"TOTAL generated: {total}")
