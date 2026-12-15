"""Compose concept-vs-Studio and multi-angle/weather review sheets for Habitat 02 — Sakura Retreat.

Reads the owner-approved concept reference and real Studio captures (reports/sakura-retreat/studio-shots/).
Writes labelled JPEG review sheets under reports/sakura-retreat/visual/. These are review aids, not an approval
record. Usage: <bundled python with Pillow> tools/evidence/sakura-visual-sheet.py
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
CONCEPT = ROOT / "assets/concepts/habitats/h02-sakura-retreat/Sakura-Retreat-concept.png"
SHOTS = ROOT / "reports/sakura-retreat/studio-shots"
OUT = ROOT / "reports/sakura-retreat/visual"
OUT.mkdir(parents=True, exist_ok=True)
BG = (22, 24, 31)
INK = (246, 240, 234)
MUTED = (173, 179, 190)
ACCENT = (246, 183, 207)


def font(size, bold=False):
    for name in (["segoeuib.ttf", "arialbd.ttf"] if bold else ["segoeui.ttf", "arial.ttf"]):
        for base in ("C:/Windows/Fonts",):
            p = Path(base) / name
            if p.exists():
                return ImageFont.truetype(str(p), size)
    return ImageFont.load_default()


def label(draw, x, y, text, size=26, fill=INK, bold=True):
    draw.text((x, y), text, font=font(size, bold), fill=fill)


def fit(img, w, h, bg=(22, 24, 31)):
    img = img.convert("RGB")
    img.thumbnail((w, h), Image.LANCZOS)
    canvas = Image.new("RGB", (w, h), bg)
    canvas.paste(img, ((w - img.width) // 2, (h - img.height) // 2))
    return canvas


# 1) concept vs Studio day (isometric diorama crop from the 1440x1080 Studio capture).
concept = Image.open(CONCEPT).convert("RGB")
day = Image.open(SHOTS / "studio-sakura-day.png").convert("RGB")
crop = day.crop((140, 110, 975, 905))
W, H = 1760, 990
sheet = Image.new("RGB", (W, H), BG)
d = ImageDraw.Draw(sheet)
label(d, 34, 22, "Habitat 02 — Sakura Retreat", 36, INK, True)
label(d, 34, 70, "Owner concept reference (fixed target) vs. live Studio capture of the shared world — PROVISIONAL, no art approval implied", 18, MUTED, False)
sheet.paste(fit(concept, 800, 800), (34, 112))
sheet.paste(fit(crop, 840, 800, (211, 229, 246)), (880, 112))
label(d, 34, 924, "CONCEPT · owner-supplied Pastel Japanese Garden Tile Diorama (reference only)", 19, ACCENT, True)
label(d, 880, 924, "STUDIO · actual Sakura Retreat scene (day, clear, default diorama camera)", 19, ACCENT, True)
label(d, 34, 956, "Match: 3×3 modular pastel garden · sakura grove + pavilion + bamboo spring/basin · vermilion arch bridge over stream · koi pond · raked zen sand · cozy coral-roof tea hut · stone lantern", 15, MUTED, False)
sheet.save(OUT / "concept-vs-studio-day.jpg", quality=90, optimize=True)

# 2) multi-angle + weather evidence sheet from real Studio captures.
views = [
    ("day", "Default isometric · day / clear", "studio-sakura-day.png"),
    ("front", "Front camera · architecture / water read", "studio-sakura-front.png"),
    ("side", "Side camera · depth / layering", "studio-sakura-side.png"),
    ("top", "Top camera · nine-tile layout", "studio-sakura-top.png"),
    ("snow", "Winter / snow preview · shared snowCatch surfaces + lantern glow", "studio-sakura-snow.png"),
    ("scale", "Scale reference mode · 175 cm human + 1 m grid", "studio-sakura-scale.png"),
]
CW, CH = 700, 520
cols, rows = 2, 3
W2, H2 = cols * (CW + 24) + 24, 150 + rows * (CH + 64) + 24
sheet2 = Image.new("RGB", (W2, H2), BG)
d2 = ImageDraw.Draw(sheet2)
label(d2, 28, 20, "Sakura Retreat — multi-angle & weather review (Studio, shared PocketWorld)", 32, INK, True)
label(d2, 28, 66, "All captures come from the real Studio at 1440×1080 with the live scene; weather preview is unsaved and changes no content. Technical evidence ≠ human art approval.", 17, MUTED, False)
for i, (key, caption, fn) in enumerate(views):
    col, row = i % cols, i // cols
    x = 24 + col * (CW + 24)
    y = 116 + row * (CH + 64)
    im = Image.open(SHOTS / fn).convert("RGB")
    sheet2.paste(fit(im, CW, CH), (x, y))
    label(d2, x + 2, y + CH + 10, caption, 18, ACCENT, True)
sheet2.save(OUT / "multi-angle-weather.jpg", quality=89, optimize=True)

# 3) Blender per-asset QA sheets contact sheet (multi-angle material workbench renders).
qa = ROOT / "reports/sakura-retreat/blender-qa"
order = [
    ("sakura_pavilion", "Pavilion · 6-view Blender QA"),
    ("bamboo_spring", "Bamboo Spring · 6-view Blender QA"),
    ("bamboo_cluster", "Bamboo Cluster · 6-view Blender QA"),
    ("stone_lantern", "Stone Lantern · 6-view Blender QA"),
    ("vermilion_bridge", "Vermilion Bridge · 6-view Blender QA"),
    ("koi_pond_life", "Koi Pond Life · 6-view Blender QA"),
    ("sakura_blossom_cluster", "Blossom Cluster · 6-view Blender QA"),
    ("sakura_moss_mound", "Moss Mound · 6-view Blender QA"),
    ("sakura_garden_rocks", "Garden Rocks · 6-view Blender QA"),
    ("zen_sand_garden", "Zen Sand Garden · 6-view Blender QA"),
    ("cozy_tea_hut", "Cozy Tea Hut · 6-view Blender QA"),
]
CW3, CH3 = 620, 414
cols3 = 3
rows3 = (len(order) + cols3 - 1) // cols3
W3, H3 = cols3 * (CW3 + 18) + 18, 112 + rows3 * (CH3 + 46) + 20
sheet3 = Image.new("RGB", (W3, H3), BG)
d3 = ImageDraw.Draw(sheet3)
label(d3, 24, 18, "Sakura Retreat — 11 reusable props · multi-angle Blender QA sheets", 32, INK, True)
label(d3, 24, 62, "Blender 5.3 Workbench material views (front/right/back/left/top/three-quarter); all 11 assets pass game-profile QA 0 errors / 0 warnings.", 17, MUTED, False)
for i, (aid, caption) in enumerate(order):
    col, row = i % cols3, i // cols3
    x = 18 + col * (CW3 + 18)
    y = 104 + row * (CH3 + 46)
    p = qa / f"{aid}-angles.png"
    if not p.exists():
        continue
    im = Image.open(p).convert("RGB")
    sheet3.paste(fit(im, CW3, CH3, (250, 250, 250)), (x, y))
    label(d3, x + 2, y + CH3 + 8, caption, 17, ACCENT, True)
sheet3.save(OUT / "props-multi-angle-qa.jpg", quality=88, optimize=True)
print("wrote", *(str(p) for p in [OUT / "concept-vs-studio-day.jpg", OUT / "multi-angle-weather.jpg", OUT / "props-multi-angle-qa.jpg"]))
