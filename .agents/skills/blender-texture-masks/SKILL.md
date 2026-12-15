---
name: blender-texture-masks
description: UV-mapped textures, painted glossy eyes, smooth multi-lobe body gradients, fringe-free grayscale vector masks, Non-Color ORM packing and COLOR_0 vertex-color parity for stylized creatures in Blender 5.3 and glTF/Three.js. Use when authoring creature surface coloration, markings, eyes or material masks.
license: MIT
metadata:
  author: dioramates-local
  version: "1.0.0"
  source: "Project-local skill grounded in Blender 5.3 Image/ColorSpace API, Pillow/numpy and glTF 2.0 PBR"
---

# Blender Texture Painting & Surface Masks

Project-local capability skill for clean, crisp, runtime-faithful surface coloration and masks on stylized creatures.

## Core rules

1. **Color spaces (strict):**
   - `baseColor` / emission maps: **`sRGB`** (`image.colorspace_settings.name = "sRGB"`).
   - `ORM` (R = AO, G = Roughness, B = Metallic), normal, height, roughness masks: **`Non-Color`**.
   - Set `colorspace_settings.name` **before** packing or exporting.
2. **Smooth multi-lobe body gradients (no muddy vertex banding):**
   - Author a power-of-two (`1024` or `2048`) sRGB base-color texture using UV-to-world-position baking/sampling so transitions follow the actual 3D lobe geometry seamlessly across UV seams.
   - Pair with matching `COLOR_0` vertex colors only where downstream shaders need them; avoid harsh horizontal stripes unless the authoritative reference shows horizontal bands.
   - Do **not** bake directional studio lighting or hard cast shadows into albedo. Subtle ambient/crevice tint matching the reference palette (e.g., white cloud center → pastel sky-blue outer lobes/valleys) is acceptable when it is part of the design's inherent coloration.
3. **Fringe-free grayscale masks:**
   - Generate pattern masks (waves, spirals, stars, cheek blush, snowflake motifs) as pure grayscale `L` images in Pillow/numpy and combine layers using `Image.composite(fg, bg, mask)`.
   - Never alpha-composite dark-edged premultiplied PNGs onto pastel bases — that creates dark fringes around pattern borders.
4. **UV-painted glossy eyes (zero floating catchlights):**
   - Unwrap smooth eye domes with a planar front projection (`+Y`/`-Y` looking directly at the eye face).
   - Paint the deep espresso iris/pupil plus crisp offset white catchlight highlight directly into the eye's sRGB texture with soft anti-aliased edges (`512×512`).
   - Give the eye material low roughness (`0.08–0.14`) and subtle `Coat Weight` for natural specular life without floating geometry spheres.
5. **Non-Color ORM packing (glTF 2.0 standard):**
   - Channel `R`: Ambient Occlusion (soft crevice modulation `0.85–1.0`).
   - Channel `G`: Roughness (e.g., soft matte vinyl/velvet cloud `0.80–0.86`, subtle spatial variation ±0.03 so surfaces feel tactile, not flat CG).
   - Channel `B`: Metallic (`0` for dielectrics).
   - Wire `Separate Color` → `Roughness` / `Metallic` only for Blender preview OR connect a glTF-compatible ORM image texture directly so `glTF` exporter packs `metallicRoughnessTexture` and `occlusionTexture` cleanly.
6. **UV verification:**
   - Link the object to a collection **before** unwrapping/packing.
   - Keep texel density spread `<= 1.3` across the body and verify zero missing/inverted UVs with `blender-asset-qa`.
