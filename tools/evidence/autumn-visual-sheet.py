"""Compose labelled review sheets for Habitat 03 - Autumn Hollow from real Studio captures.

Reads the owner-supplied concept reference and the live Studio captures written by `tools/evidence/autumn-studio.mjs`
under `reports/autumn-hollow/studio-shots/`, plus that run's `studio-report.json` for measured captions. Writes:

  reports/autumn-hollow/visual/concept-vs-studio-day.jpg   concept vs live Studio day capture
  reports/autumn-hollow/visual/multi-angle-weather.jpg     2 columns: day, front, side, top, evening, rain + dusk & falling-leaves extras
  reports/autumn-hollow/visual/tiles-3x3-crops.jpg         nine labelled tile crops (also saved individually)
  reports/autumn-hollow/studio-shots/tiles/<tile-id>.jpg   the nine individual crops (raw, no labels)
  reports/autumn-hollow/visual/leaves-interaction-strip.jpg  3 columns: falling leaves / pile -> Curlet / pond leaf (plain crops of real captures)

These are review aids built only from real captures: nothing is painted in, faked or re-rendered. Missing optional
captures are shown as an honest "(not captured)" placeholder. Provisional evidence; no art approval is implied.

Usage: <bundled python with Pillow> tools/evidence/autumn-visual-sheet.py [--source day|top] [--no-tiles]
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
CONCEPT = ROOT / "assets/concepts/habitats/h03-autumn-hollow/Autumn-Hollow-concept.png"
SHOTS = ROOT / "reports/autumn-hollow/studio-shots"
OUT = ROOT / "reports/autumn-hollow/visual"
TILES_DIR = SHOTS / "tiles"

# Warm dark review-board palette.
BG = (27, 22, 20)
PANEL = (39, 32, 28)
PANEL2 = (48, 39, 33)
INK = (250, 243, 233)
MUTED = (192, 178, 163)
DIM = (140, 126, 113)
ACCENT = (248, 176, 82)      # amber
ACCENT2 = (240, 132, 86)     # maple orange
LEAF = (165, 191, 111)       # meadow green
PAPER = (247, 240, 226)      # warm paper neutral for letterboxing
WARN = (244, 151, 120)

TILES = [
    ("A1", "amber_maple_grove", "Amber Maple Grove"),
    ("A2", "golden_spring", "Golden Spring"),
    ("A3", "autumn_woodland", "Autumn Woodland"),
    ("B1", "pumpkin_patch", "Pumpkin Patch"),
    ("B2", "woodland_crossing", "Woodland Crossing"),
    ("B3", "leaf_meadow", "Leaf Meadow"),
    ("C1", "acorn_garden", "Acorn Garden"),
    ("C2", "amber_pond", "Amber Pond"),
    ("C3", "hollow_log_retreat", "Hollow-log Retreat"),
]

# ----------------------------------------------------------------------------------------------------------------
# Crop geometry, chosen after inspecting the real 1920x1440 captures. Boxes are (x0, y0, x1, y1) in capture pixels.
# `None` entries fall back to boxes projected from the live camera recorded in studio-report.json -> geometry.
# ----------------------------------------------------------------------------------------------------------------
# Diorama crop used on the concept-vs-studio sheet (canvas region, toolbar/HUD and empty sky margins trimmed).
DAY_CROP = (320, 250, 1380, 1130)
# Per-tile crop boxes for the 3x3 review sheet. Set to {} to derive from projected tile corners instead.
TILE_CROPS_BY_SOURCE = {
    "day": {
        "amber_maple_grove": (595, 265, 1015, 725),     # hero maple crown, trunk, stump, mushrooms, rock, bush
        "golden_spring": (780, 520, 1100, 810),         # waterfall boulders, basin, spring stream
        "autumn_woodland": (925, 400, 1360, 880),       # golden grove crowns + fallen branch, rocks, leaf piles
        "pumpkin_patch": (465, 545, 815, 800),          # lantern post, fenced pumpkins, leaf piles
        "woodland_crossing": (620, 630, 960, 880),      # bridge, stream, cattails, rocks, bushes
        "leaf_meadow": (775, 735, 1135, 990),           # open leaf meadow, Curlet, static leaf piles, mushrooms
        "acorn_garden": (325, 665, 670, 895),           # fenced acorn forage patch, leaf piles
        "amber_pond": (455, 730, 810, 985),             # amber pond water, floating leaves, rocks, cattails
        "hollow_log_retreat": (605, 830, 985, 1105),    # hollow log, lantern, bedding, mushrooms, stepping stones
    },
    "top": {},
}
# Detail crops for the leaves interaction strip: (x0, y0, x1, y1) on the named full capture.
STRIP_CROPS = {
    "leaves": (64, 230, 1510, 1392),   # viewport crop of studio-autumn-leaves-falling-b.png (more airborne leaves, +1.2 s)
    "pile": (600, 750, 1140, 972),     # leaf_meadow + bridge + hollow-log edge: seeded cells project near (830..870, 837..874)
    "creature": (600, 750, 1140, 972),
    "creature2": (600, 750, 1140, 972),
    "pond": (455, 735, 845, 988),      # amber_pond detail (ripples + floating leaves), 390x253
}


# ----------------------------------------------------------------------------------------------------------------
# Small rendering helpers
# ----------------------------------------------------------------------------------------------------------------
_font_cache: dict[tuple[int, bool], ImageFont.FreeTypeFont] = {}


def font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont:
    key = (size, bold)
    if key in _font_cache:
        return _font_cache[key]
    candidates = ["segoeuib.ttf", "arialbd.ttf"] if bold else ["segoeui.ttf", "arial.ttf"]
    for base in ("C:/Windows/Fonts", "/usr/share/fonts/truetype/dejavu", "/Library/Fonts"):
        for name in candidates:
            p = Path(base) / name
            if p.exists():
                _font_cache[key] = ImageFont.truetype(str(p), size)
                return _font_cache[key]
    f = ImageFont.load_default()
    _font_cache[key] = f
    return f


def wrap(draw: ImageDraw.ImageDraw, text: str, fnt, max_w: int) -> list[str]:
    words = text.split()
    lines: list[str] = []
    cur = ""
    for w in words:
        trial = (cur + " " + w).strip()
        if draw.textlength(trial, font=fnt) <= max_w or not cur:
            cur = trial
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def text_block(draw: ImageDraw.ImageDraw, x: int, y: int, text: str, fnt, fill=INK, max_w: int | None = None, line_gap: int = 5) -> int:
    """Draw text (wrapped to max_w when given); return the y just below the block."""
    lines = wrap(draw, text, fnt, max_w) if max_w else [text]
    step = fnt.size + line_gap
    for i, line in enumerate(lines):
        draw.text((x, y + i * step), line, font=fnt, fill=fill)
    return y + len(lines) * step


def fit(img: Image.Image, w: int, h: int, bg=BG) -> Image.Image:
    img = img.convert("RGB")
    img.thumbnail((w, h), Image.LANCZOS)
    canvas = Image.new("RGB", (w, h), bg)
    canvas.paste(img, ((w - img.width) // 2, (h - img.height) // 2))
    return canvas


def open_shot(name: str) -> Image.Image | None:
    p = SHOTS / name
    if not p.exists():
        return None
    try:
        return Image.open(p).convert("RGB")
    except Exception:
        return None


def rounded(draw: ImageDraw.ImageDraw, box, r: int, fill, outline=None, width: int = 1):
    draw.rounded_rectangle(box, radius=r, fill=fill, outline=outline, width=width)


def placeholder(draw: ImageDraw.ImageDraw, x: int, y: int, w: int, h: int, title: str, detail: str):
    rounded(draw, (x, y, x + w, y + h), 14, PANEL, outline=WARN, width=2)
    draw.text((x + 24, y + h // 2 - 30), title, font=font(24, True), fill=WARN)
    text_block(draw, x + 24, y + h // 2 + 8, detail, font(17), MUTED, max_w=w - 48)


def safe(v, default="n/a"):
    return default if v is None else v


def pct(v):
    try:
        return f"{float(v) * 100:.0f}%"
    except Exception:
        return "n/a"


# ----------------------------------------------------------------------------------------------------------------
# Geometry helpers (from the live camera projection saved by the capture script)
# ----------------------------------------------------------------------------------------------------------------
def geom_tiles(report: dict, view: str) -> dict[str, dict]:
    geo = (report.get("geometry") or {}).get(view) or {}
    return {t["id"]: t for t in geo.get("tiles", [])}


def footprint_bbox(tile: dict, pad_x: float = 0.0, pad_top: float = 0.0, pad_bottom: float = 0.0):
    pts = [c["px"] for c in tile.get("corners", {}).values()]
    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    return (min(xs) - pad_x, min(ys) - pad_top, max(xs) + pad_x, max(ys) + pad_bottom)


def clamp_box(box, img_size, min_size=80):
    W, H = img_size
    x0, y0, x1, y1 = [int(round(v)) for v in box]
    x0 = max(0, min(W - min_size, x0))
    y0 = max(0, min(H - min_size, y0))
    x1 = max(x0 + min_size, min(W, x1))
    y1 = max(y0 + min_size, min(H, y1))
    return (x0, y0, x1, y1)


def canvas_rect(report: dict, view: str = "day"):
    geo = (report.get("geometry") or {}).get(view) or {}
    return geo.get("canvasRect") or [0, 0, 1920, 1440]


def auto_tile_crops(report: dict, source: str) -> dict[str, tuple[int, int, int, int]]:
    """Heuristic fallback: a padded box around each tile's projected footprint. Overridden by TILE_CROPS_BY_SOURCE."""
    tiles = geom_tiles(report, source)
    out: dict[str, tuple[int, int, int, int]] = {}
    for _, tile_id, _ in TILES:
        t = tiles.get(tile_id)
        if not t:
            continue
        x0, y0, x1, y1 = footprint_bbox(t)
        w = x1 - x0
        h = y1 - y0
        if source == "top":
            # near-plan diamond: take the bounding square, slightly padded, centred on the tile
            cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
            half = max(w, h) * 0.56
            out[tile_id] = clamp_box((cx - half, cy - half, cx + half, cy + half), (1920, 1440))
        else:
            # isometric: include the tall props above the footprint (crowns, waterfall, bridge posts)
            cx = (x0 + x1) / 2
            half_w = max(w * 0.68, 190)
            top = y0 - max(h * 1.15, 190)
            bottom = y1 + max(h * 0.35, 52)
            out[tile_id] = clamp_box((cx - half_w, top, cx + half_w, bottom), (1920, 1440))
    return out


def auto_day_crop(report: dict):
    tiles = geom_tiles(report, "day")
    if not tiles:
        return None
    xs0, ys0, xs1, ys1 = [], [], [], []
    for t in tiles.values():
        x0, y0, x1, y1 = footprint_bbox(t)
        xs0.append(x0)
        ys0.append(y0)
        xs1.append(x1)
        ys1.append(y1)
    x0, x1 = min(xs0), max(xs1)
    y0, y1 = min(ys0), max(ys1)
    w = x1 - x0
    h = y1 - y0
    # grow upward for the tall maple crowns and slightly sideways; keep the whole diorama with calm margins
    box = (x0 - w * 0.10, y0 - h * 0.42, x1 + w * 0.10, y1 + h * 0.10)
    return clamp_box(box, (1920, 1440))


def tile_detail_crop(report: dict, tile_id: str, view: str = "day", above: float = 1.25, below: float = 0.45, side: float = 0.95):
    """A larger detail box around one tile in the isometric day view (used for the leaf/pond strip)."""
    tiles = geom_tiles(report, view)
    t = tiles.get(tile_id)
    if not t:
        return None
    x0, y0, x1, y1 = footprint_bbox(t)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    w = x1 - x0
    h = y1 - y0
    hw = max(w * side, 150)
    return clamp_box((cx - hw, cy - h * (0.5 + above * 0.5), cx + hw, cy + h * (0.5 + below * 0.5)), (1920, 1440))


# ----------------------------------------------------------------------------------------------------------------
# 1) Concept vs live Studio day capture
# ----------------------------------------------------------------------------------------------------------------
def build_concept_vs_day(report: dict):
    concept = Image.open(CONCEPT).convert("RGB")
    day = open_shot("studio-autumn-day.png")
    if day is None:
        raise SystemExit("missing studio-autumn-day.png - run tools/evidence/autumn-studio.mjs first")
    crop_box = DAY_CROP or auto_day_crop(report) or (0, 0, day.width, day.height)
    crop_box = clamp_box(crop_box, day.size)
    crop = day.crop(crop_box)
    state = (report.get("states") or {}).get("opening") or {}
    hour = state.get("hour")
    weather = state.get("weather") or {}

    W, H = 1840, 1142
    sheet = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(sheet)
    # header
    d.text((38, 24), "Habitat 03 \u2014 Autumn Hollow", font=font(42, True), fill=INK)
    badge = "PROVISIONAL \u00b7 review evidence only"
    bw = int(d.textlength(badge, font=font(18, True))) + 28
    rounded(d, (W - 38 - bw, 34, W - 38, 70), 18, (64, 44, 26), outline=ACCENT, width=1)
    d.text((W - 38 - bw + 14, 41), badge, font=font(18, True), fill=ACCENT)
    d.text((40, 82), "Owner-supplied concept reference (fixed target) vs. live Studio capture of the shared PocketWorld \u00b7 PROVISIONAL, no art approval implied", font=font(19), fill=MUTED)

    # image panes
    left = (38, 126, 860, 800)
    right = (966, 126, 860, 800)
    sheet.paste(fit(concept, left[2], left[3], (244, 235, 222)), (left[0], left[1]))
    sheet.paste(fit(crop, right[2], right[3], PAPER), (right[0], right[1]))
    d.rectangle((left[0], left[1], left[0] + left[2] - 1, left[1] + left[3] - 1), outline=(92, 78, 64), width=2)
    d.rectangle((right[0], right[1], right[0] + right[2] - 1, right[1] + right[3] - 1), outline=(92, 78, 64), width=2)

    cap_y = 942
    d.text((38, cap_y), "CONCEPT \u00b7 owner reference", font=font(21, True), fill=ACCENT)
    d.text((38, cap_y + 30), "Autumn Woodland Modular Toy Diorama (1254\u00d71254, unmodified reference image)", font=font(16), fill=MUTED)
    d.text((966, cap_y), "STUDIO \u00b7 live Autumn Hollow", font=font(21, True), fill=ACCENT)
    studio_cap = (
        f"autumn, {hour:.2f} h, clear \u00b7 default hero 3/4 camera \u00b7 full 1920\u00d71440 capture "
        f"(diorama crop x{crop_box[0]}\u2013{crop_box[2]}, y{crop_box[1]}\u2013{crop_box[3]})"
    ) if isinstance(hour, (int, float)) else "autumn, default opening state \u00b7 default hero 3/4 camera \u00b7 full 1920\u00d71440 capture"
    d.text((966, cap_y + 30), studio_cap, font=font(16), fill=MUTED)

    # match line + observed caveats
    match_y = 1008
    match = (
        "Match: 3\u00d73 warm autumn diorama \u2014 amber maple grove with stump + mushrooms, rocks-and-waterfall spring, golden maple grove, "
        "lantern post + fenced pumpkin patch, arched wooden bridge over the stream, open leaf meadow, fenced acorn patch, amber pond with "
        "floating leaves and cattails, hollow-log retreat with lantern and mushrooms."
    )
    d.text((38, match_y), "Match", font=font(16, True), fill=LEAF)
    mlines = wrap(d, match, font(15), W - 150)
    for i, line in enumerate(mlines[:2]):
        d.text((104, match_y + i * 21), line, font=font(15), fill=INK)
    # caveats are appended by the capture review below (if any)
    gaps = GAPS_OBSERVED.strip()
    if gaps:
        gy = match_y + len(mlines[:2]) * 21 + 6
        d.text((38, gy), "Observed gaps", font=font(14, True), fill=WARN)
        glines = wrap(d, gaps, font(14), W - 150)
        for i, line in enumerate(glines[:3]):
            d.text((146, gy + i * 19), line, font=font(14), fill=MUTED)

    sheet.save(OUT / "concept-vs-studio-day.jpg", quality=90, optimize=True)
    return {"crop": crop_box, "out": "concept-vs-studio-day.jpg"}


# Caveats found by inspecting the real captures; leave empty when none. Keep it short (<= 2 lines).
GAPS_OBSERVED = (
    "A2 waterfall is boulders + basin without the concept's pines; the A3 golden crowns merge into a broad canopy that overhangs "
    "the meadow; leaf_meadow has no white/yellow flowers (worldInfo flowers=0) and uses leaf-pile props instead; the pond water "
    "reads cool sky-blue rather than amber; the lantern globes only read clearly as glow after ~19 h."
)


# ----------------------------------------------------------------------------------------------------------------
# 2) Multi-angle + weather: 2 columns x 3 rows of real captures
# ----------------------------------------------------------------------------------------------------------------
def build_multi_angle(report: dict):
    states = report.get("states") or {}
    steps = report.get("steps") or {}

    def hour_of(key, default=None):
        h = (states.get(key) or {}).get("hour")
        return h if isinstance(h, (int, float)) else default

    def rain_of(key):
        w = (states.get(key) or {}).get("weather") or {}
        return w.get("rain")

    day_h = hour_of("opening")
    eve_h = hour_of("evening")
    rain_state = states.get("rain") or {}
    rain_pct = rain_of("rain")
    leaf_n = ((states.get("leavesFalling") or {}).get("leafParticles") or {}).get("n")
    leaf_later = ((states.get("leavesFallingLater") or {}).get("leafParticles") or {}).get("n")

    views = [
        ("day", "studio-autumn-day.png", "DAY \u00b7 autumn, clear \u00b7 default hero 3/4 camera",
         f"Opening state of the live world \u2014 clock {day_h:.2f} h, season autumn, no precipitation. Full 3\u00d73 diorama." if isinstance(day_h, (int, float)) else "Opening state of the live world."),
        ("front", "studio-autumn-front.png", "FRONT \u00b7 camera preset 'front' \u00b7 yaw 0\u00b0, pitch 24\u00b0",
         "Same live world and lighting, front elevation: waterfall, bridge, hollow log and pond bank read in profile."),
        ("side", "studio-autumn-side.png", "SIDE \u00b7 camera preset 'side' \u00b7 yaw 90\u00b0, pitch 24\u00b0",
         "Same live world and lighting from the side: depth of the grove, meadow and pond, and prop layering."),
        ("top", "studio-autumn-top.png", "TOP \u00b7 camera preset 'top' \u00b7 yaw 45\u00b0, pitch 68\u00b0",
         "Same live world, high three-quarter/top angle: the nine-tile plan and prop spacing. (Used as an alternate tile-crop source.)"),
        ("evening", "studio-autumn-evening.png", f"EVENING \u00b7 world clock {eve_h:.2f} h via Light & Environment \u2192 Hour" if isinstance(eve_h, (int, float)) else "EVENING \u00b7 world clock set via Light & Environment \u2192 Hour",
         f"Time held, Hour slider set to {steps.get('evening', {}).get('requestedHour', '~18.6')} h (night factor {safe((states.get('evening') or {}).get('night'), 'n/a')}): the sky turns a lavender-peach dusk, while the lanterns are only faintly lit at this night factor \u2014 see DUSK below. Weather stays autumn + clear."),
        ("rain", "studio-autumn-rain.png", "RAIN \u00b7 Weather & Surfaces: season autumn, weather rain @ 0.8",
         (f"Observed rain {pct(rain_pct)}, snow {pct((rain_state.get('weather') or {}).get('snow'))} after ~4.5 s of preview; readings: \u201c{rain_state.get('readings') or 'n/a'}\u201d" if rain_pct is not None else "Rain preview on the same live scene; wet ground, litter and rain streaks.")),
        ("dusk", "studio-autumn-dusk.png", "DUSK \u00b7 supplementary clock 19.20 h (night factor 0.41) \u2014 lantern glow",
         "Extra frame from the same Hour slider after the main evening capture, at a higher night factor so the warm lantern globes of the lantern post and hollow-log retreat read clearly. Live preview, unsaved."),
        ("leaves", "studio-autumn-leaves-falling-b.png", "FALLING LEAVES \u00b7 autumn + clear \u00b7 shared falling-leaf field (+1.2 s timing)",
         (f"Second timing 1.2 s after studio-autumn-leaves-falling.png, with {leaf_later}/110 leaf particles live (main capture {leaf_n}/110); readings: \u201c{(states.get('leavesFalling') or {}).get('readings') or 'n/a'}\u201d. Naturally shed leaves airborne around the diorama; see leaves-interaction-strip.jpg." if leaf_later is not None else "Naturally shed leaves airborne around the diorama; see leaves-interaction-strip.jpg.")),
    ]

    CW, CH = 900, 675  # 1920x1440 fitted to 4:3
    cols, rows = 2, (len(views) + 1) // 2
    gap_x, gap_y = 26, 30
    cap_h = 86
    margin = 30
    header_h = 136
    footer_h = 74
    W = cols * CW + (cols + 1) * margin
    H = header_h + rows * (CH + cap_h + gap_y) + footer_h
    sheet = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(sheet)
    d.text((margin + 2, 22), "Autumn Hollow \u2014 multi-angle & weather review", font=font(38, True), fill=INK)
    badge = "LIVE STUDIO \u00b7 PROVISIONAL"
    bw = int(d.textlength(badge, font=font(17, True))) + 26
    rounded(d, (W - margin - bw, 30, W - margin, 64), 17, (64, 44, 26), outline=ACCENT, width=1)
    d.text((W - margin - bw + 13, 37), badge, font=font(17, True), fill=ACCENT)
    d.text((margin + 2, 74), "Eight real captures from the shared PocketWorld at 1920\u00d71440 (autumn 16.2 h opening profile). Weather, season and clock changes are live Studio previews: unsaved, no content edited.", font=font(18), fill=MUTED)
    d.text((margin + 2, 100), "Technical evidence \u2260 human art approval. Full frames include the Studio rail, panel and HUD; the world is the same in every frame.", font=font(16), fill=DIM)

    for i, (key, fn, title, sub) in enumerate(views):
        col, row = i % cols, i // cols
        x = margin + col * (CW + gap_x)
        y = header_h + row * (CH + cap_h + gap_y)
        im = open_shot(fn)
        if im is None:
            placeholder(d, x, y, CW, CH, f"NOT CAPTURED: {key}", f"{fn} is missing from studio-shots.")
        else:
            sheet.paste(fit(im, CW, CH, BG), (x, y))
            d.rectangle((x, y, x + CW - 1, y + CH - 1), outline=(86, 72, 60), width=2)
            d.rectangle((x + 14, y + 14, x + 14 + int(d.textlength(key.upper(), font=font(15, True))) + 20, y + 42), fill=(32, 26, 23))
            d.text((x + 24, y + 20), key.upper(), font=font(15, True), fill=ACCENT)
        d.text((x + 2, y + CH + 12), title, font=font(21, True), fill=ACCENT)
        text_block(d, x + 2, y + CH + 42, sub, font(15), MUTED, max_w=CW - 6, line_gap=4)
    fy = H - footer_h + 14
    d.line((margin, fy, W - margin, fy), fill=(78, 64, 52), width=1)
    fallback_note = (
        "Rows 1-3 are the six core views (day, front, side, top, evening, rain); row 4 adds two supplementary frames (dusk at 19.20 h, falling leaves). "
        "Leaf pile, Curlet scatter and pond-leaf drops are reviewed in leaves-interaction-strip.jpg."
    )
    d.text((margin + 2, fy + 12), fallback_note, font=font(15), fill=MUTED)
    d.text((margin + 2, fy + 34), "Source: tools/evidence/autumn-studio.mjs \u2192 reports/autumn-hollow/studio-shots/studio-autumn-{day,front,side,top,evening,rain,dusk,leaves-falling-b}.png", font=font(13), fill=DIM)

    sheet.save(OUT / "multi-angle-weather.jpg", quality=89, optimize=True)
    return {"out": "multi-angle-weather.jpg", "size": [W, H]}


# ----------------------------------------------------------------------------------------------------------------
# 3) Tile crops: nine individual tile views from the high-resolution capture
# ----------------------------------------------------------------------------------------------------------------
def build_tile_crops(report: dict, source: str = "day"):
    fn = "studio-autumn-day.png" if source == "day" else "studio-autumn-top.png"
    day = open_shot(fn)
    if day is None:
        raise SystemExit(f"missing {fn} - run tools/evidence/autumn-studio.mjs first")
    TILES_DIR.mkdir(parents=True, exist_ok=True)
    crops = dict(TILE_CROPS_BY_SOURCE.get(source) or {})
    auto = auto_tile_crops(report, source)
    for _, tile_id, _ in TILES:
        if tile_id not in crops:
            crops[tile_id] = auto.get(tile_id, (0, 0, day.width, day.height))

    manifest = {"source": fn, "sourceCamera": (report.get("geometry") or {}).get(source, {}).get("camera"), "tiles": {}}
    tile_imgs: dict[str, Image.Image] = {}
    for code, tile_id, name in TILES:
        box = clamp_box(crops[tile_id], day.size, min_size=120)
        crop = day.crop(box)
        out_path = TILES_DIR / f"{tile_id}.jpg"
        crop.save(out_path, quality=92, optimize=True, subsampling=1)
        tile_imgs[tile_id] = crop
        manifest["tiles"][tile_id] = {"code": code, "name": name, "crop": list(box), "file": f"tiles/{tile_id}.jpg", "size": [crop.width, crop.height]}
    # per-tile crop manifest sits next to the crops so the boxes are reproducible/auditable
    (TILES_DIR / "crops.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")

    # 3x3 labelled sheet
    CW, CH = 560, 440
    cols, rows = 3, 3
    gap_x, gap_y = 22, 20
    cap_h = 66
    margin = 28
    header_h = 132
    footer_h = 66
    W = cols * CW + (cols + 1) * gap_x
    H = header_h + rows * (CH + cap_h + gap_y) + footer_h
    sheet = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(sheet)
    d.text((margin + 2, 22), "Autumn Hollow \u2014 nine tiles, individual crop review", font=font(36, True), fill=INK)
    badge = "PROVISIONAL"
    bw = int(d.textlength(badge, font=font(17, True))) + 26
    rounded(d, (W - margin - bw, 30, W - margin, 64), 17, (64, 44, 26), outline=ACCENT, width=1)
    d.text((W - margin - bw + 13, 37), badge, font=font(17, True), fill=ACCENT)
    cam = (report.get("geometry") or {}).get(source, {}).get("camera") or {}
    cam_txt = f"yaw {safe(cam.get('yaw'), '?')}\u00b0, pitch {safe(cam.get('pitch'), '?')}\u00b0"
    src_txt = "live Studio day (hero 3/4) camera" if source == "day" else "live Studio top camera"
    d.text((margin + 2, 72), f"Each crop is cut from the real 1920\u00d71440 {fn} \u2014 {src_txt} ({cam_txt}), opened on autumn at the default golden afternoon.", font=font(17), fill=MUTED)
    d.text((margin + 2, 98), "The isometric tiles and their tall props overlap in screen space: crops are review aids centred on each tile and can include slivers of neighbours/foreground. Raw crops: studio-shots/tiles/.", font=font(15), fill=DIM)

    for i, (code, tile_id, name) in enumerate(TILES):
        col, row = i % cols, i // cols
        x = margin + col * (CW + gap_x)
        y = header_h + row * (CH + cap_h + gap_y)
        im = tile_imgs[tile_id]
        sheet.paste(fit(im, CW, CH, BG), (x, y))
        d.rectangle((x, y, x + CW - 1, y + CH - 1), outline=(90, 74, 60), width=2)
        # code badge over the image
        bw2 = int(d.textlength(code, font=font(18, True))) + 20
        rounded(d, (x + 12, y + 12, x + 12 + bw2, y + 44), 9, (32, 26, 23), outline=ACCENT, width=1)
        d.text((x + 22, y + 19), code, font=font(18, True), fill=ACCENT)
        d.text((x + 2, y + CH + 10), f"{code} \u00b7 {tile_id}", font=font(22, True), fill=INK)
        d.text((x + 2, y + CH + 39), f"{name}  \u00b7  crop from {src_txt} ({im.width}\u00d7{im.height} px)", font=font(15), fill=MUTED)

    fy = H - footer_h + 10
    d.line((margin, fy, W - margin, fy), fill=(78, 64, 52), width=1)
    d.text((margin + 2, fy + 10), "Tile order follows the scene's 3\u00d73 row-major layout: A = top row (amber maple grove, golden spring, autumn woodland), B = middle row, C = bottom row.", font=font(14), fill=MUTED)
    d.text((margin + 2, fy + 31), "Source: live Studio capture (shared PocketWorld, same content as desktop). PROVISIONAL review evidence; no art approval implied.", font=font(13), fill=DIM)

    sheet.save(OUT / "tiles-3x3-crops.jpg", quality=90, optimize=True)
    return {"out": "tiles-3x3-crops.jpg", "source": fn, "size": [W, H], "tiles": manifest["tiles"]}


# ----------------------------------------------------------------------------------------------------------------
# 4) Leaves interaction strip: 3 columns covering 4 real states (plus a later pond timing note)
# ----------------------------------------------------------------------------------------------------------------
def build_leaves_strip(report: dict):
    states = report.get("states") or {}
    steps = report.get("steps") or {}
    inter = report.get("interactions") or {}

    leaf_fall = open_shot("studio-autumn-leaves-falling-b.png") or open_shot("studio-autumn-leaves-falling.png")
    leaf_fall_main = open_shot("studio-autumn-leaves-falling.png")
    leaf_pile = open_shot("studio-autumn-leaf-pile.png")
    creature = open_shot("studio-autumn-creature-leaves.png")
    after_walk = open_shot("studio-autumn-after-walk.png")
    pond = open_shot("studio-autumn-leaf-pond.png")
    pond_later = open_shot("studio-autumn-leaf-pond-floating.png")

    def cropped(img: Image.Image | None, override):
        if img is None:
            return None, None
        if override is None:
            return img, None
        box = clamp_box(override, img.size)
        return img.crop(box), box

    c_fall, b_fall = cropped(leaf_fall, STRIP_CROPS.get("leaves"))
    c_pile, b_pile = cropped(leaf_pile, STRIP_CROPS.get("pile"))
    c_creature, b_creature = cropped(creature, STRIP_CROPS.get("creature"))
    c_pond, b_pond = cropped(pond, STRIP_CROPS.get("pond"))

    # ---- measured captions (all read from studio-report.json; unavailable values fall back to n/a)
    fall_st = states.get("leavesFalling") or {}
    fall_b = states.get("leavesFallingLater") or {}
    fall_step = steps.get("leaves-falling") or {}
    fall_w = fall_st.get("weather") or {}
    live_main = (fall_st.get("leafParticles") or {}).get("n")
    live_b = (fall_b.get("leafParticles") or {}).get("n")
    live_cap = (fall_st.get("leafParticles") or {}).get("cap")
    fall_frame_is_b = open_shot("studio-autumn-leaves-falling-b.png") is not None
    fall_hour = fall_st.get("hour")
    fall_hour_txt = f"{fall_hour:.2f}" if isinstance(fall_hour, (int, float)) else "n/a"

    pile_step = steps.get("leaf-pile") or {}
    pile_cells = pile_step.get("targetCells") or []
    pile_after = " · ".join(f"{c.get('canonical')}: {c.get('leaf')}" for c in pile_cells) if pile_cells else "n/a"
    pile_ok = pile_step.get("status") == "captured"

    cre_step = steps.get("creature-leaves") or {}
    cre_inter = inter.get("creatureLeaves") or {}
    cre_shot = cre_inter.get("firstShot") or {}
    cre_ok = cre_step.get("status") == "captured" and c_creature is not None
    cre_d0 = cre_step.get("displacedBefore")
    cre_d1 = cre_step.get("displacedAfter")
    cre_after_cells = cre_step.get("targetCellsAfter") or []
    cre_after = " · ".join(f"{c.get('canonical')}: {c.get('leaf')}" for c in cre_after_cells) if cre_after_cells else "n/a"
    cre_before_cells = cre_step.get("targetCellsBefore") or []
    cre_before = " · ".join(f"{c.get('canonical')}: {c.get('leaf')}" for c in cre_before_cells) if cre_before_cells else "n/a"
    walked = cre_step.get("walkedTargetCell") or cre_inter.get("targetCell") or {}

    pond_step = steps.get("leaf-pond") or {}
    pond_inter = inter.get("pondLeaf") or {}
    pw = pond_inter.get("pondWater") or pond_step.get("pondWater") or {}
    ptarget = pond_inter.get("dropTarget") or pond_step.get("dropTarget") or {}
    pond_ok = pond_step.get("status") == "captured" and c_pond is not None
    pond_card = (pond_step.get("causeEffectTextAtCapture") or "")
    card_line = " / ".join(part.strip() for part in pond_card.split("Leaves landed / rang the pond")[-1].split("Noticed")[0].strip().split("\n")[:2]) if "Leaves landed" in pond_card else "n/a"
    pond_target_txt = "n/a"
    if ptarget:
        pond_target_txt = f"{ptarget.get('tile')} · nav '{ptarget.get('navCode')}' · centre ({', '.join(str(v) for v in (ptarget.get('center') or []))}) m"
    run_note = "pond frame re-captured at 17:35 after the Behavior pond-target fix" if report.get("pondRerun") else "one continuous run"

    # ---- layout
    W, H = 2440, 1156
    margin, gap = 30, 24
    col_w = (W - 2 * margin - 2 * gap) // 3
    header_h, footer_h = 138, 86
    y0 = header_h
    col1_img_h, col2_img_h, col3_img_h = 592, 320, 504
    sheet = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(sheet)

    # header
    d.text((margin + 2, 22), "Autumn Hollow \u2014 leaf interactions, real captures only", font=font(37, True), fill=INK)
    badge = "PROVISIONAL \u00b7 no art approval implied"
    bw = int(d.textlength(badge, font=font(17, True))) + 26
    rounded(d, (W - margin - bw, 30, W - margin, 64), 17, (64, 44, 26), outline=ACCENT, width=1)
    d.text((W - margin - bw + 13, 37), badge, font=font(17, True), fill=ACCENT)
    d.text((margin + 2, 76), "Three-column strip: (1) falling leaves, autumn + clear \u00b7 (2) leaf pile placed \u2192 Curlet walks through it, Weather & Surfaces \u2192 Contact test \u00b7 (3) leaf dropped on the pond, Behavior.", font=font(18), fill=MUTED)
    d.text((margin + 2, 103), f"Frames are plain crops of real 1920\u00d71440 live Studio captures (no compositing between states); {run_note}. Contact-test deposits and dropped leaves are unsaved previews. Technical evidence \u2260 art approval.", font=font(15), fill=DIM)

    xs = [margin, margin + col_w + gap, margin + 2 * (col_w + gap)]

    # ------------------------------------------------ column 1: falling leaves
    x = xs[0]
    if c_fall is not None:
        sheet.paste(fit(c_fall, col_w, col1_img_h, BG), (x, y0))
        d.rectangle((x, y0, x + col_w - 1, y0 + col1_img_h - 1), outline=(90, 74, 60), width=2)
        d.rectangle((x + 12, y0 + 12, x + 12 + 52, y0 + 42), fill=(32, 26, 23))
        d.text((x + 21, y0 + 17), "1", font=font(17, True), fill=ACCENT)
    else:
        placeholder(d, x, y0, col_w, col1_img_h, "Falling leaves: NOT CAPTURED", (fall_step.get("error") or "studio-autumn-leaves-falling.png missing") + " \u2014 see studio-report.json.")
    cy = y0 + col1_img_h + 16
    d.text((x, cy), "1 \u00b7 Falling leaves \u2014 autumn, clear", font=font(25, True), fill=ACCENT)
    cy += 36
    if c_fall is not None:
        frame_txt = (f"this frame is the +1.2 s second timing studio-autumn-leaves-falling-b.png ({safe(live_b)}/{safe(live_cap)} live)" if fall_frame_is_b else f"frame: studio-autumn-leaves-falling.png ({safe(live_main)}/{safe(live_cap)} live)")
        cy = text_block(d, x, cy, f"Capture: {fall_hour_txt} h, season {safe(fall_w.get('season'))}, preview {safe(fall_w.get('previewMode'))}, rain {pct(fall_w.get('rain'))} after the rain preview was retired. Live falling-leaf pool: {safe(live_main)}/{safe(live_cap)} at the main capture ({frame_txt}); peak seen while waiting {safe(fall_step.get('leafParticlesPeak'))}. Weather readings: \u201c{fall_st.get('readings') or 'n/a'}\u201d.", font(16), MUTED, max_w=col_w - 4, line_gap=5)
        cy += 8
        cy = text_block(d, x, cy, "Shown: Weather & Surfaces open on Clear / Autumn; the airborne leaves across the diorama come from the shared falling-leaf field, naturally shed by the vegetation (no poke used). Main capture and second timing are both saved next to this sheet.", font(15), DIM, max_w=col_w - 4, line_gap=4)
    else:
        cy = text_block(d, x, cy, "This state was not captured in this run; no falling-leaf claim is made.", font(16), WARN, max_w=col_w - 4)

    # ------------------------------------------------ column 2: leaf pile placed -> Curlet walks through it
    x = xs[1]
    d.text((x, y0 - 2), "2 \u00b7 Leaf pile placed \u2192 Curlet walks through it", font=font(25, True), fill=ACCENT)
    y_a = y0 + 38
    if c_pile is not None:
        sheet.paste(fit(c_pile, col_w, col2_img_h, BG), (x, y_a))
        d.rectangle((x, y_a, x + col_w - 1, y_a + col2_img_h - 1), outline=(90, 74, 60), width=2)
        d.rectangle((x + 12, y_a + 12, x + 12 + 44, y_a + 42), fill=(32, 26, 23))
        d.text((x + 21, y_a + 17), "2a", font=font(17, True), fill=ACCENT)
    else:
        placeholder(d, x, y_a, col_w, col2_img_h, "Leaf pile: NOT CAPTURED", (pile_step.get("error") or "studio-autumn-leaf-pile.png missing") + " \u2014 see studio-report.json.")
    cy = y_a + col2_img_h + 9
    if pile_ok:
        cy = text_block(d, x, cy, f"2a \u00b7 Place leaf pile (Contact test \u2192 Click action = Place leaf pile, Coverage 0.8): real canvas clicks seeded 3 walkable grass cells of leaf_meadow at 0.8 coverage. Target surface cells after placement (canonical: leaf): {pile_after}. Visible status: \u201c{pile_step.get('contactStatus') or 'n/a'}\u201d. Weather readings: \u201c{pile_step.get('readingsAfter') or 'n/a'}\u201d.", font(15), MUTED, max_w=col_w - 4, line_gap=4)
    else:
        cy = text_block(d, x, cy, "2a \u00b7 Leaf pile placement could not be driven; see studio-report.json.", font(15), WARN, max_w=col_w - 4)
    cy += 12
    d.text((x, cy), "\u25bc  then Contact test \u2192 Walk Curlet here \u2192 click the seeded pile", font=font(17, True), fill=LEAF)
    cy += 30
    y_b = cy
    if c_creature is not None:
        sheet.paste(fit(c_creature, col_w, col2_img_h, BG), (x, y_b))
        d.rectangle((x, y_b, x + col_w - 1, y_b + col2_img_h - 1), outline=(90, 74, 60), width=2)
        d.rectangle((x + 12, y_b + 12, x + 12 + 44, y_b + 42), fill=(32, 26, 23))
        d.text((x + 21, y_b + 17), "2b", font=font(17, True), fill=ACCENT)
    else:
        placeholder(d, x, y_b, col_w, col2_img_h, "Creature in leaves: NOT CAPTURED", (cre_step.get("error") or "no leaf-displacing footfall was observed") + " \u2014 no scatter is claimed.")
    cy = y_b + col2_img_h + 9
    if cre_ok:
        cy = text_block(d, x, cy, f"2b \u00b7 Creature in leaves: the Walk click was accepted (\u201c{cre_step.get('acceptedWalkClick', {}).get('status') or 'Walking along the live navigation path.'}\u201d) and Curlet walked onto the seeded pile (cell {safe(walked.get('canonical'))}, world {safe((walked.get('center') or [None, None, None])[0])}, {safe((walked.get('center') or [None, None, None, None])[2])} m). Surface events read live: displaced {safe(cre_d0)} before the walk \u2192 {safe(cre_shot.get('displaced'))} at this screenshot \u2192 {safe(cre_d1)} after the walk; target leaf values {cre_before} \u2192 {cre_after}. Readings \u201c{cre_shot.get('readings') or 'n/a'}\u201d; after walk \u201c{cre_step.get('readingsAfterWalk') or 'n/a'}\u201d.", font(15), MUTED, max_w=col_w - 4, line_gap=4)
        cy += 5
        cy = text_block(d, x, cy, "Second timing is saved as studio-autumn-creature-leaves-2.png and studio-autumn-after-walk.png records the cells afterwards. The still shows Curlet on the seeded grass mid-walk; the footfall leaf displacement is measured live from the world (kickLitter feeds the shared particle pool) and nothing was added to the frame.", font(14), DIM, max_w=col_w - 4, line_gap=4)
    else:
        cy = text_block(d, x, cy, "2b \u00b7 No creature-in-leaves frame was captured; the scatter state is not claimed.", font(15), WARN, max_w=col_w - 4)

    # ------------------------------------------------ column 3: leaf dropped on the pond
    x = xs[2]
    d.text((x, y0 - 2), "3 \u00b7 Leaf dropped on the pond \u2014 amber_pond", font=font(25, True), fill=ACCENT)
    y_p = y0 + 38
    if c_pond is not None:
        sheet.paste(fit(c_pond, col_w, col3_img_h, BG), (x, y_p))
        d.rectangle((x, y_p, x + col_w - 1, y_p + col3_img_h - 1), outline=(90, 74, 60), width=2)
        d.rectangle((x + 12, y_p + 12, x + 12 + 44, y_p + 42), fill=(32, 26, 23))
        d.text((x + 21, y_p + 17), "3", font=font(17, True), fill=ACCENT)
    else:
        placeholder(d, x, y_p, col_w, col3_img_h, "Pond leaf: NOT CAPTURED", (pond_step.get("error") or "studio-autumn-leaf-pond.png missing") + " \u2014 see studio-report.json.")
    cy3 = y_p + col3_img_h + 10
    if pond_ok:
        cy3 = text_block(d, x, cy3, f"3 \u00b7 Behavior \u2192 Cause \u2192 effect: clicked \u201cdrop a leaf on the pond\u201d \u00d7{pond_step.get('clicks', 3)} (420 ms apart). Target verified live: {pond_target_txt}. causal.rippled rose by {safe(pw.get('rippledDeltaAtCapture'), '0')} at capture (the three leaves rang the pond); amber_pond floating debris {safe(pw.get('debrisBefore'))} \u2192 {safe(pw.get('debrisAtCapture'))} pieces at capture \u2192 {safe(pw.get('debrisLater'))} later (three landed while older ambient pieces aged out). Visible card at capture: \u201cLeaves landed / rang the pond {card_line}\u201d.", font(15), MUTED, max_w=col_w - 4, line_gap=4)
        cy3 += 6
        cy3 = text_block(d, x, cy3, "The crop shows the amber pond mid-ripple with the dropped leaves floating on the blue-teal water (warm reflection sheen c0.3). Later timing with leaves drifting: studio-autumn-leaf-pond-floating.png. This frame comes from the pond-only re-capture after the pond-target fix; the rest of the sheet is the 17:29\u201317:31 run.", font(14), DIM, max_w=col_w - 4, line_gap=4)
    else:
        cy3 = text_block(d, x, cy3, "3 \u00b7 Pond leaf drop was not captured; no ripple/floating-leaf claim is made.", font(15), WARN, max_w=col_w - 4)

    # footer
    fy = H - footer_h + 6
    d.line((margin, fy, W - margin, fy), fill=(78, 64, 52), width=1)
    missing = [k for k in ("leaves-falling", "leaf-pile", "creature-leaves", "leaf-pond") if (steps.get(k) or {}).get("status") != "captured"]
    note = "States shown: all four captured from the live Studio, with measured world state in the captions." if not missing else "NOT captured in this run: " + ", ".join(missing) + " \u2014 placeholders above; no claim is made for missing states."
    d.text((margin + 2, fy + 12), note, font=font(15), fill=(MUTED if not missing else WARN))
    d.text((margin + 2, fy + 36), "Source: tools/evidence/autumn-studio.mjs \u2192 reports/autumn-hollow/studio-shots/ (full 1920\u00d71440 frames and tiles/ are saved beside this sheet). Frame crops: leaves (64,230)\u2013(1510,1392); leaf_meadow detail (600,750)\u2013(1140,972); amber_pond detail (455,735)\u2013(845,988).", font=font(13), fill=DIM)
    d.text((margin + 2, fy + 55), "PROVISIONAL, no art approval implied. Crops are plain rectangular cuts of real captures; nothing is painted, synthesized or composited between states.", font=font(13), fill=DIM)

    sheet.save(OUT / "leaves-interaction-strip.jpg", quality=90, optimize=True)
    return {"out": "leaves-interaction-strip.jpg", "size": [W, H], "missing": missing}


# ----------------------------------------------------------------------------------------------------------------
def main():
    ap = argparse.ArgumentParser(description="Compose Autumn Hollow review sheets from real Studio captures.")
    ap.add_argument("--source", choices=["day", "top"], default="day", help="capture used for the nine tile crops (default: day hero 3/4)")
    ap.add_argument("--only", choices=["concept", "angles", "tiles", "leaves"], default=None, help="build only one sheet (debugging)")
    args = ap.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    report_path = SHOTS / "studio-report.json"
    report = json.loads(report_path.read_text(encoding="utf-8")) if report_path.exists() else {}
    if not report:
        print("WARN: studio-report.json not found; captions fall back to defaults")

    results = {}
    if args.only in (None, "concept"):
        results["concept"] = build_concept_vs_day(report)
    if args.only in (None, "angles"):
        results["angles"] = build_multi_angle(report)
    if args.only in (None, "tiles"):
        results["tiles"] = build_tile_crops(report, args.source)
    if args.only in (None, "leaves"):
        results["leaves"] = build_leaves_strip(report)
    print(json.dumps({"outDir": str(OUT), "sheets": results}, indent=2))


if __name__ == "__main__":
    main()
