"""Compose large CUR-008 Q4 Reference-vs-Leaf Close-Up & Silhouette Overlay board (pure ASCII)."""
from __future__ import annotations

from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
B_DIR = ROOT / "assets" / "creature" / "collection-boards" / "curlet" / "cur008-q4"
RAW = B_DIR / "raw"


def load_font(size: int, bold: bool = False):
    for c in (
        "C:/Windows/Fonts/segoeuib.ttf" if bold else "C:/Windows/Fonts/segoeui.ttf",
        "C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf",
    ):
        if Path(c).exists():
            return ImageFont.truetype(c, size)
    return ImageFont.load_default()


def fit_box(img: Image.Image, tw: int, th: int, bg=(250, 245, 238)) -> Image.Image:
    im = img.convert("RGB")
    s = min(tw / im.width, th / im.height)
    nw, nh = max(1, int(im.width * s)), max(1, int(im.height * s))
    im = im.resize((nw, nh), Image.Resampling.LANCZOS)
    c = Image.new("RGB", (tw, th), bg)
    c.paste(im, ((tw - nw) // 2, (th - nh) // 2))
    return c


def make_overlay(ref_im: Image.Image, cand_im: Image.Image) -> Image.Image:
    """Register rendered crown onto reference crop and visualize 50% blend + green edge contour."""
    # Crop candidate crown around non-background pixels (horns + leaf) and align to reference size
    ra = np.array(ref_im.convert("RGB"), dtype=np.float32)
    ca = np.array(cand_im.convert("RGB"), dtype=np.float32)

    # Find foreground bbox in candidate (excluding wall/horizon background top & bottom)
    bg_c = ca[10, 10]
    diff_c = np.linalg.norm(ca - bg_c, axis=2)
    # Use lower-top to align horns + leaf silhouette nicely against reference crop
    ys, xs = np.where(diff_c > 12.0)
    x0, x1, y0, y1 = int(xs.min()), int(xs.max()), int(ys.min()), int(ys.max())
    cand_fg = cand_im.crop((x0, y0, x1 + 1, min(cand_im.height, y0 + int((x1 - x0) * 0.62))))

    # Reference foreground bounds (horn-to-horn span & leaf apex)
    bg_r = ra[40, 20]
    diff_r = np.linalg.norm(ra - bg_r, axis=2)
    rys, rxs = np.where(diff_r[45:, :] > 14.0)
    rx0, rx1, ry0 = int(rxs.min()), int(rxs.max()), int(rys.min()) + 45

    tw = max(1, rx1 - rx0 + 1)
    th = max(1, int(tw * cand_fg.height / max(1, cand_fg.width)))
    cand_scaled = cand_fg.resize((tw, th), Image.Resampling.LANCZOS)

    canvas_c = Image.new("RGB", ref_im.size, tuple(int(v) for v in bg_r))
    canvas_c.paste(cand_scaled, (rx0, max(0, ry0 - 6)))

    # 50/50 blend + bright green contour edge from rendered candidate
    blend = Image.blend(ref_im.convert("RGB"), canvas_c, 0.48)
    edges = canvas_c.convert("L").filter(ImageFilter.FIND_EDGES)
    ea = np.array(edges, dtype=np.float32)
    mask = Image.fromarray(np.clip((ea - 10.0) * 5.0, 0, 255).astype(np.uint8), "L")
    green = Image.new("RGB", ref_im.size, (32, 188, 92))
    return Image.composite(green, blend, mask)


def main():
    ref = Image.open(RAW / "cur008_ref_leaf_crop.png").convert("RGB")
    cand = Image.open(RAW / "cur008_q4_crown.png").convert("RGB")
    ovl = make_overlay(ref, cand)

    W, H = 2280, 920
    c = Image.new("RGB", (W, H), (245, 241, 235))
    d = ImageDraw.Draw(c)
    d.text((44, 24), "CUR-008 AMBERHORN Q4 -- REFERENCE vs BEZIER-TRACED OAK LEAF OVERLAY", fill=(48, 39, 46), font=load_font(28, True))
    d.text((44, 62), "Direct cubic BEZIER silhouette trace -> isotropic voxel-remeshed soft convex 3D leaf with sculpted central midrib & 4 branching veins", fill=(104, 92, 96), font=load_font(15))

    panels = [
        ("1. AUTHORITATIVE REFERENCE LEAF CROP", "Curlet Botanical Collection Catalog.png", (190, 178, 166), ref),
        ("2. TRACED BEZIER CONVEX LEAF CLOSE-UP", "Cycles (720x720, yaw -52 deg, el 14 deg)", (52, 148, 86), cand),
        ("3. SILHOUETTE OVERLAY VERIFICATION", "48% blend + candidate green edge trace on reference crop", (66, 118, 192), ovl),
    ]
    pw, gap, y0 = 716, 22, 108
    for i, (t, s, col, im) in enumerate(panels):
        x = 44 + i * (pw + gap)
        d.rounded_rectangle([x, y0, x + pw, H - 36], radius=14, fill=(255, 253, 250), outline=col, width=3)
        d.text((x + 18, y0 + 14), t, fill=(48, 39, 46), font=load_font(18, True))
        d.text((x + 18, y0 + 42), s, fill=(104, 94, 98), font=load_font(14))
        c.paste(fit_box(im, pw - 28, H - y0 - 122, bg=(250, 245, 238)), (x + 14, y0 + 74))

    out = B_DIR / "cur008-q4-leaf-closeup-overlay.png"
    c.save(out)
    print("WROTE", out)


if __name__ == "__main__":
    main()
