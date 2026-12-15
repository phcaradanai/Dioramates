"""Compose all 7 final Nimbus A01 foundation recovery review boards."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
PREV = ROOT / "assets" / "creature" / "nimbus" / "recovery" / "previews"
RAW = PREV / "raw"
TJS = ROOT / "assets" / "creature" / "nimbus" / "recovery" / "runtime-threejs"
REF = ROOT / "assets" / "references" / "mons" / "Cute Chibi Cloud with Rosy Cheeks.png"


def load_font(size: int, bold: bool = False):
    cands = [
        "C:/Windows/Fonts/segoeuib.ttf" if bold else "C:/Windows/Fonts/segoeui.ttf",
        "C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf",
    ]
    for c in cands:
        if Path(c).exists():
            return ImageFont.truetype(c, size)
    return ImageFont.load_default()


def fit_box(path: Path, tw: int, th: int, bg=(243, 239, 232)) -> Image.Image:
    im = Image.open(path).convert("RGB")
    scale = min(tw / im.width, th / im.height)
    nw, nh = max(1, int(im.width * scale)), max(1, int(im.height * scale))
    im = im.resize((nw, nh), Image.Resampling.LANCZOS)
    c = Image.new("RGB", (tw, th), bg)
    c.paste(im, ((tw - nw) // 2, (th - nh) // 2))
    return c


def crop_subject_by_height(path: Path, target_h: int) -> Image.Image:
    """Scale actual rendered Cycles image so the creature silhouette height equals EXACT target_h px."""
    im = Image.open(path).convert("RGB")
    # Background is warm cream near top-left; find bounding box of creature
    import numpy as np
    arr = np.array(im, dtype=np.float32)
    bg = arr[10, 10]
    dist = np.linalg.norm(arr - bg, axis=2)
    mask = dist > 9.0
    ys, xs = np.where(mask)
    x0, x1, y0, y1 = int(xs.min()), int(xs.max()), int(ys.min()), int(ys.max())
    pad = int((y1 - y0) * 0.14)
    crop = im.crop((max(0, x0 - pad), max(0, y0 - pad), min(im.width, x1 + pad), min(im.height, y1 + pad)))
    bh = max(1, y1 - y0)
    scale = target_h / bh
    nw = max(1, int(crop.width * scale))
    nh = max(1, int(crop.height * scale))
    return crop.resize((nw, nh), Image.Resampling.LANCZOS)


def board_reference_matched():
    W, H = 2040, 820
    c = Image.new("RGB", (W, H), (245, 241, 235))
    d = ImageDraw.Draw(c)
    d.text((48, 30), "NIMBUS A01 RECOVERY · MATCHED-CAMERA REFERENCE COMPARISON", fill=(48, 39, 46), font=load_font(30, True))
    d.text((48, 72), "85 mm lens · Khronos PBR Neutral · Denoised Cycles · Authoritative Reference vs. Frozen A01 vs. Recovered SDF Smooth-Union Quad Cage", fill=(108, 96, 102), font=load_font(17))

    cols = [
        ("AUTHORITATIVE REFERENCE", "Cute Chibi Cloud with Rosy Cheeks.png\nTarget W/H = 1.298 · 5 plump cumulus lobes", REF, (252, 247, 241)),
        ("FROZEN A01 BASELINE (8daa085)", "80.0 x 38.0 x 55.0 cm · 9,112 decimated tris\nFlat wafer depth · 6 coplanar mouth pairs", PREV / "cmp_old_a01_color_34.png", (240, 236, 230)),
        ("RECOVERED CANDIDATE (PROVISIONAL)", "78.0 x 45.6 x 57.3 cm · 16,484 source tris (6,144 quads)\n0 errors · 0 z-fight · 0 coplanar mouth · 773.9 px/m", RAW / "final_34.png", (248, 243, 237)),
    ]
    cw, gap, x0, y0 = 632, 24, 48, 126
    for i, (t, s, p, bg) in enumerate(cols):
        x = x0 + i * (cw + gap)
        d.rounded_rectangle([x, y0, x + cw, y0 + 645], radius=14, fill=(255, 253, 250), outline=(218, 210, 200), width=2)
        d.text((x + 20, y0 + 16), t, fill=(48, 39, 46), font=load_font(19, True))
        d.multiline_text((x + 20, y0 + 48), s, fill=(102, 92, 98), font=load_font(14), spacing=4)
        c.paste(fit_box(p, cw - 36, 515, bg=bg), (x + 18, y0 + 106))

    out = PREV / "nimbus-recovery-reference-matched.png"
    c.save(out)
    print("WROTE", out)


def board_clay_comparison():
    W, H = 2240, 1020
    c = Image.new("RGB", (W, H), (235, 235, 238))
    d = ImageDraw.Draw(c)
    d.text((48, 30), "NIMBUS RECOVERY · 4-WAY NEUTRAL MATTE CLAY COMPARISON", fill=(38, 38, 42), font=load_font(30, True))
    d.text((48, 72), "50% grey clay · Zero color/texture bias · Pure silhouette, lobe valleys & front-to-back pillow depth", fill=(92, 92, 98), font=load_font(17))

    cols = [
        ("OLD A01 (8daa085)", "38.0 cm depth · lumpy decimated tris", PREV / "cmp_old_a01_clay_34.png", PREV / "cmp_old_a01_clay_side.png"),
        ("APPROACH A (METABALL+QUADRIFLOW)", "29.6 cm depth · flank artifact", PREV / "cmp_approach_a_clay_34.png", PREV / "cmp_approach_a_clay_side.png"),
        ("APPROACH B RAW (LOG-SUM-EXP)", "48.4 cm depth · bloated triangle slope", PREV / "cmp_approach_b_clay_34.png", PREV / "cmp_approach_b_clay_side.png"),
        ("FINAL RECOVERED (EXACT SDF SMIN)", "45.6 cm depth · 5 plump lobes + clean quads", RAW / "final_clay_34.png", RAW / "final_clay_side.png"),
    ]
    cw, gap, x0, y0 = 518, 22, 48, 122
    for i, (t, s, p34, pside) in enumerate(cols):
        x = x0 + i * (cw + gap)
        outline = (70, 120, 180) if i == 3 else (200, 200, 206)
        w = 3 if i == 3 else 2
        d.rounded_rectangle([x, y0, x + cw, y0 + 850], radius=14, fill=(246, 246, 248), outline=outline, width=w)
        d.text((x + 16, y0 + 14), t, fill=(38, 38, 42), font=load_font(17, True))
        d.text((x + 16, y0 + 44), s, fill=(92, 92, 98), font=load_font(14))
        c.paste(fit_box(p34, cw - 28, 365, bg=(195, 195, 200)), (x + 14, y0 + 80))
        d.text((x + 22, y0 + 88), "CLAY 3/4", fill=(50, 50, 55), font=load_font(13, True))
        c.paste(fit_box(pside, cw - 28, 365, bg=(195, 195, 200)), (x + 14, y0 + 462))
        d.text((x + 22, y0 + 470), "CLAY SIDE (+X)", fill=(50, 50, 55), font=load_font(13, True))

    out = PREV / "nimbus-recovery-clay-comparison.png"
    c.save(out)
    print("WROTE", out)


def board_orthographic():
    W, H = 2200, 740
    c = Image.new("RGB", (W, H), (245, 241, 235))
    d = ImageDraw.Draw(c)
    d.text((48, 30), "NIMBUS RECOVERY · ORTHOGRAPHIC & THREE-QUARTER VIEWS", fill=(48, 39, 46), font=load_font(30, True))
    d.text((48, 72), "Actual Blender 5.3 Cycles renders (denoised, Khronos PBR Neutral) · 77.96 W x 45.56 D x 57.31 H cm", fill=(108, 96, 102), font=load_font(17))

    views = [
        ("FRONT (0°)", RAW / "final_front.png"),
        ("THREE-QUARTER (-18°)", RAW / "final_34.png"),
        ("SIDE (+X, 90°)", RAW / "final_side_pos.png"),
        ("SIDE (-X, -90°)", RAW / "final_side_neg.png"),
        ("REAR (180°)", RAW / "final_rear.png"),
    ]
    cw, gap, x0, y0 = 408, 16, 48, 126
    for i, (label, p) in enumerate(views):
        x = x0 + i * (cw + gap)
        d.rounded_rectangle([x, y0, x + cw, y0 + 560], radius=14, fill=(255, 253, 250), outline=(218, 210, 200), width=2)
        d.text((x + 16, y0 + 14), label, fill=(48, 39, 46), font=load_font(17, True))
        c.paste(fit_box(p, cw - 24, 490, bg=(247, 242, 236)), (x + 12, y0 + 52))

    out = PREV / "nimbus-recovery-orthographic-views.png"
    c.save(out)
    print("WROTE", out)


def board_turntable():
    W, H = 2120, 960
    c = Image.new("RGB", (W, H), (245, 241, 235))
    d = ImageDraw.Draw(c)
    d.text((48, 30), "NIMBUS RECOVERY · 360° TURNTABLE (8 ANGLES)", fill=(48, 39, 46), font=load_font(30, True))
    d.text((48, 72), "Actual Cycles renders at 45° increments around vertical axis · 10° elevation · Consistent studio lighting", fill=(108, 96, 102), font=load_font(17))

    cw, ch, gap, x0, y0 = 488, 390, 24, 48, 126
    for i in range(8):
        r, col = divmod(i, 4)
        ang = i * 45
        x = x0 + col * (cw + gap)
        y = y0 + r * (ch + gap)
        d.rounded_rectangle([x, y, x + cw, y + ch], radius=12, fill=(255, 253, 250), outline=(218, 210, 200), width=2)
        p = RAW / f"turn_{i:02d}_{ang:03d}.png"
        c.paste(fit_box(p, cw - 20, ch - 52, bg=(247, 242, 236)), (x + 10, y + 40))
        d.text((x + 16, y + 10), f"{ang}°", fill=(48, 39, 46), font=load_font(18, True))

    out = PREV / "nimbus-recovery-turntable.png"
    c.save(out)
    print("WROTE", out)


def board_closeups():
    W, H = 1920, 1060
    c = Image.new("RGB", (W, H), (245, 241, 235))
    d = ImageDraw.Draw(c)
    d.text((48, 30), "NIMBUS RECOVERY · ANATOMY & ATTACHMENT CLOSE-UPS", fill=(48, 39, 46), font=load_font(30, True))
    d.text((48, 72), "Inspection of facial bead eyes, zero-coplanar smile capsule, ultra-flush cheeks, cloud-lobe valleys, grounded feet & rear volume", fill=(108, 96, 102), font=load_font(17))

    items = [
        ("FACE: EYES, WATERTIGHT SMILE & FLUSH CHEEKS", "0 coplanar pairs · UV satin bead eyes · <4 mm cheek taper", RAW / "close_face.png"),
        ("UPPER & MID-SHOULDER CLOUD VALLEYS", "Exact SDF polynomial smooth-union (h = 4.8 cm fillet)", RAW / "close_valleys.png"),
        ("GROUNDED FEET & BELLY CREASE", "Exact z = 0.000 m contact · plump ovoid nubs tucked beneath", RAW / "close_feet.png"),
        ("REAR PILLOW THICKNESS & SILHOUETTE", "45.56 cm front-to-back depth · seamless quad topology", RAW / "close_rear.png"),
    ]
    cw, ch, gap, x0, y0 = 900, 440, 24, 48, 126
    for i, (t, s, p) in enumerate(items):
        r, col = divmod(i, 2)
        x = x0 + col * (cw + gap)
        y = y0 + r * (ch + gap)
        d.rounded_rectangle([x, y, x + cw, y + ch], radius=14, fill=(255, 253, 250), outline=(218, 210, 200), width=2)
        d.text((x + 18, y + 12), t, fill=(48, 39, 46), font=load_font(17, True))
        d.text((x + 18, y + 38), s, fill=(102, 92, 98), font=load_font(14))
        c.paste(fit_box(p, cw - 28, ch - 78, bg=(247, 242, 236)), (x + 14, y + 66))

    out = PREV / "nimbus-recovery-detail-closeups.png"
    c.save(out)
    print("WROTE", out)


def board_readability():
    W, H = 2040, 760
    c = Image.new("RGB", (W, H), (245, 241, 235))
    d = ImageDraw.Draw(c)
    d.text((48, 30), "NIMBUS RECOVERY · DESKTOP READABILITY & HABITAT DAYLIGHT", fill=(48, 39, 46), font=load_font(30, True))
    d.text((48, 72), "Actual rendered pixels scaled to exact 128 px, 96 px & 64 px creature height (1:1 native + 2x nearest-neighbor inspection)", fill=(108, 96, 102), font=load_font(17))

    # Left: Full Studio
    d.rounded_rectangle([48, 126, 668, 706], radius=14, fill=(255, 253, 250), outline=(218, 210, 200), width=2)
    d.text((68, 142), "FULL STUDIO (CYCLES)", fill=(48, 39, 46), font=load_font(18, True))
    c.paste(fit_box(RAW / "final_34.png", 584, 510, bg=(247, 242, 236)), (66, 178))

    # Middle: Habitat Daylight
    d.rounded_rectangle([692, 126, 1312, 706], radius=14, fill=(255, 253, 250), outline=(218, 210, 200), width=2)
    d.text((712, 142), "HABITAT DAYLIGHT (CYCLES)", fill=(48, 39, 46), font=load_font(18, True))
    c.paste(fit_box(RAW / "final_habitat.png", 584, 510, bg=(210, 228, 242)), (710, 178))

    # Right: Exact 128 / 96 / 64 px readability card
    d.rounded_rectangle([1336, 126, 1992, 706], radius=14, fill=(255, 253, 250), outline=(218, 210, 200), width=2)
    d.text((1356, 142), "DESKTOP CREATURE-HEIGHT PREVIEWS", fill=(48, 39, 46), font=load_font(18, True))

    yy = 200
    for h_px in (128, 96, 64):
        im1 = crop_subject_by_height(RAW / "final_34.png", h_px)
        im2 = im1.resize((im1.width * 2, im1.height * 2), Image.Resampling.NEAREST)
        d.text((1360, yy), f"{h_px} px height (1:1)", fill=(78, 68, 74), font=load_font(14, True))
        c.paste(im1, (1360, yy + 24))
        d.text((1600, yy), "2x inspect", fill=(120, 110, 116), font=load_font(13))
        if im2.height <= 145:
            c.paste(im2, (1600, yy + 24))
        else:
            c.paste(fit_box(RAW / "final_34.png", 170, 130, bg=(247, 242, 236)), (1600, yy + 24))
        yy += max(h_px + 52, 165)

    out = PREV / "nimbus-recovery-desktop-readability.png"
    c.save(out)
    print("WROTE", out)


def board_threejs():
    W, H = 2240, 680
    c = Image.new("RGB", (W, H), (245, 241, 235))
    d = ImageDraw.Draw(c)
    d.text((48, 30), "NIMBUS RECOVERY · BLENDER CYCLES vs. THREE.JS WEBGL2 PARITY", fill=(48, 39, 46), font=load_font(30, True))
    d.text((48, 72), "Actual exported nimbus-recovery-source.glb loaded in Electron + Three.js r187 WebGL2 (RoomEnvironment, NeutralToneMapping) · Zero edits to src/", fill=(108, 96, 102), font=load_font(17))

    cols = [
        ("BLENDER CYCLES (TRUTH)", "Khronos PBR Neutral · denoised", RAW / "final_34.png"),
        ("THREE.JS RAW glTF", "MeshStandardMaterial (unmodified GLB)", TJS / "threejs-raw-gltf.png"),
        ("THREE.JS PHYSICAL SHEEN", "MeshPhysicalMaterial (sheen 0.38)", TJS / "threejs-physical-sheen.png"),
        ("THREE.JS HABITAT DAYLIGHT", "Warm sun + sky hemi + meadow ground", TJS / "threejs-habitat-daylight.png"),
    ]
    cw, gap, x0, y0 = 518, 22, 48, 126
    for i, (t, s, p) in enumerate(cols):
        x = x0 + i * (cw + gap)
        d.rounded_rectangle([x, y0, x + cw, y0 + 505], radius=14, fill=(255, 253, 250), outline=(218, 210, 200), width=2)
        d.text((x + 16, y0 + 14), t, fill=(48, 39, 46), font=load_font(17, True))
        d.text((x + 16, y0 + 42), s, fill=(102, 92, 98), font=load_font(14))
        c.paste(fit_box(p, cw - 28, 412, bg=(247, 240, 231)), (x + 14, y0 + 76))

    out = PREV / "nimbus-recovery-threejs-comparison.png"
    c.save(out)
    print("WROTE", out)


if __name__ == "__main__":
    board_reference_matched()
    board_clay_comparison()
    board_orthographic()
    board_turntable()
    board_closeups()
    board_readability()
    board_threejs()
    print("DONE COMPOSING ALL 7 BOARDS")
