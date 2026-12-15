# Reference images — provenance and usage rules

These three images were supplied by the project owner as **mood/quality references only**.
They are third-party works. Nothing in them may be copied, traced, recoloured or re-modelled
into Pocket Biomes. They are kept in the repository so that humans and agents can compare
our *own* renders side by side against the intended level of finish.

| File | What it is | What we take from it (qualities, not designs) | What we must NOT take |
|---|---|---|---|
| `mon-concepts.webp` | Sheet of pastel, rounded creature toys on a pink backdrop | Soft matte "designer-toy" surfaces, chunky readable silhouettes, tiny faces low on the body, gentle studio light, pastel-but-not-neon colour | Any specific character, face, species, accessory or pose |
| `mon-skins.webp` | Colour/material skin sheet for a cube-shaped bear character (third-party IP) | The idea that one silhouette stays recognisable across many colourways and finishes (rarity presentation) | The bear, the cube body, its face or any of its skins — this is a protected design |
| `tile-art.webp` | Isometric, softly bevelled modular diorama tiles on a navy backdrop | Thick rounded slabs, chunky stylised trees/rocks/water, warm key light from the upper left, soft AO, readable at small size | Any specific tile layout, prop design or composition |

Rules (also in `bible/02-art-direction.md`):
1. References describe a *target quality bar*, never a source of shapes.
2. Our Golden References live in `assets/golden/` and are created only by human approval in the Studio Review panel.
3. If an agent's output starts to resemble a specific reference design, that output is rejected.

## Tree and tile references

The files under `trees/` (19 PNGs) and `tiles/` (3 JPGs) were supplied to the project as mood/quality
references for the owner-supplied tree models and modular tile direction. They follow the same rules: third-party
works are study material only; take qualities (soft bevels, chunky silhouettes, warm light, readable small forms),
never a specific tree, creature, prop, layout or logo. They are not approved Golden References and imply no approval
of any generated art.

`tools/trees/sources.json` is the machine-readable mapping between ten of the tree references and the owner-supplied
GLB originals in `assets/models_mesh/trees/` (with byte sizes and SHA-256). The concept board and the remaining tree
images are reference-only until a matching owner source is registered; the three tile images are mood references for
the environment direction.
