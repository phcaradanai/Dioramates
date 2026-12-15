# CUR-001 Original Curlet r3 — provenance

Status: **provisional, not approved**. This is a separate human-review candidate; no production asset or registry was replaced.

## Component sources

| Component | Source / change |
|---|---|
| Body | `assets/creature/variants/curlet/CUR-001-original-curlet-r2/CUR-001-r2-source.blend` body mesh retained; broad/short proportion adjustment and subtle lower-perimeter lift for the catalog reference's plump silhouette. |
| Crown stem / fiddlehead | Newly authored variable-radius cubic-Bezier swept tube with local subdivision, closed ends, and custom cross sections. Replaces the R2 crown geometry; deliberately uses no Aurorabloom geometry. |
| Crown leaf | Newly authored closed, softly convex swept leaf mesh, one elongated blade sweeping viewer-left/back. |
| Two crown details | Newly authored gold oval UV spheres nested inside the inward curl. |
| Eyes | R2 Signature Eye geometry and `Mat_CUR-001_SigEye_L` preserved and surface-oriented; source eye texture copied to `CUR-001-r3-signature-eye.png`, relinked to that adjacent derivative. The texture was not recolored. |
| Smile / cheeks | R2 mouth and cheek meshes retained; mouth material set to dark plum; size/position adjusted with face refinement. |
| Feet | R2 source feet retained; resized, rounded in silhouette, tucked closer to the body. |
| Rear appendage | R2 source tail retained; translated inward/upward to improve attachment and viewer-left reveal. |
| Root and attachment schema | R2 `CUR-001_root` and socket names retained for compatibility: `socket_crown_l`, `socket_crown_r`, `socket_face_center`, `socket_head_top`, `socket_tail_root`. `socket_head_top` was moved to the new crown base; `socket_tail_root` follows the relocated tail. |
| Scale / materials | Uniform metric scaling baked to an 0.85 m total height. Base colors retain the target catalog palette: body/feet `#F3C5A5`, crown `#91B98A`, cream tail `#FFF0D5`, cheek `#ECA4A0`; non-eye surfaces remain nonmetallic with roughness around 0.62–0.64. |

The top-left CUR-001 tile from `assets/references/mons/Curlet/Curlet Botanical Collection Catalog.png` was the only visual target. A01 and A02 were compared; A02 remained rejected. R2 was selected as the best base for reusable body/face/feet/tail components, not as a presumption that all R2 parts were superior. Aurorabloom was used only as a craftsmanship benchmark, never as a geometry/material template.
