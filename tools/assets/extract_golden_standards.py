"""Extract reusable Dioramates Golden Standards into a standalone kit and write:
  - assets/creature/reusable-standards/dioramates-golden-components.blend
  - assets/creature/reusable-standards/GOLDEN-STANDARDS-MANIFEST.json
  - reports/art-production/pipkin-q4-approval-registry.json

Strictly read-only over all approved CUR-001..010 Q4 and PIP-009 Q4 sources.
"""

from __future__ import annotations

import hashlib
import json
import shutil
from pathlib import Path

import bpy

ROOT = Path(__file__).resolve().parents[2]
CUR10_BLEND = ROOT / "assets/creature/variants/curlet/CUR-010-aurorabloom-q4/CUR-010-q4-source.blend"
CUR01_BLEND = ROOT / "assets/creature/variants/curlet/CUR-001-original-curlet-q4/CUR-001-q4-source.blend"
CUR01_GLB = ROOT / "assets/creature/variants/curlet/CUR-001-original-curlet-q4/CUR-001-q4-source.glb"
CUR10_GLB = ROOT / "assets/creature/variants/curlet/CUR-010-aurorabloom-q4/CUR-010-q4-source.glb"
CUR10_EYE_TEX = ROOT / "assets/creature/materials/textures/curlet/q4/T_Curlet_CUR-010-Q4_Eye.png"

PIP09_DIR = ROOT / "assets/creature/variants/pipkin/PIP-009-celestip-q4"
PIP09_BLEND = PIP09_DIR / "PIP-009-q4-source.blend"
PIP09_GLB = PIP09_DIR / "PIP-009-q4-source.glb"
PIP09_TEX_DIR = ROOT / "assets/creature/materials/textures/pipkin/pip009-q4"

STD_DIR = ROOT / "assets/creature/reusable-standards"
KIT_BLEND = STD_DIR / "dioramates-golden-components.blend"
KIT_EYE_TEX = STD_DIR / "T_SignatureEye_Standard.png"
KIT_MANIFEST = STD_DIR / "GOLDEN-STANDARDS-MANIFEST.json"
PIP_REGISTRY = ROOT / "reports/art-production/pipkin-q4-approval-registry.json"


def sha256_file(p: Path) -> str:
    h = hashlib.sha256()
    with p.open("rb") as f:
        for ch in iter(lambda: f.read(65536), b""):
            h.update(ch)
    return h.hexdigest()


def read_json(p: Path) -> dict:
    return json.loads(p.read_text(encoding="utf-8-sig"))


def main() -> None:
    STD_DIR.mkdir(parents=True, exist_ok=True)
    shutil.copy2(CUR10_EYE_TEX, KIT_EYE_TEX)

    # 1. Build clean standalone Golden Components .blend
    bpy.ops.wm.read_factory_settings(use_empty=True)
    with bpy.data.libraries.load(str(CUR10_BLEND), link=False) as (data_from, data_to):
        data_to.objects = [o for o in data_from.objects if o in ("CUR-010-Q2_eye_l", "CUR-010-Q2_eye_r")]
        data_to.materials = [
            m for m in data_from.materials if m in ("Mat_CUR-010-Q2_Eye", "Mat_CUR-010-Q2_Ink", "Mat_CUR-010-Q4_Crystal")
        ]

    col = bpy.context.scene.collection
    for name in ("CUR-010-Q2_eye_l", "CUR-010-Q2_eye_r"):
        obj = bpy.data.objects[name]
        if obj.name not in col.objects:
            col.objects.link(obj)

    eye_mat = bpy.data.materials["Mat_CUR-010-Q2_Eye"]
    for n in eye_mat.node_tree.nodes:
        if n.type == "TEX_IMAGE":
            img = bpy.data.images.load(str(KIT_EYE_TEX), check_existing=True)
            img.colorspace_settings.name = "sRGB"
            n.image = img

    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=str(KIT_BLEND))

    # 2. Write GOLDEN-STANDARDS-MANIFEST.json
    manifest = {
        "schemaVersion": "1.0.0",
        "status": "provisional",
        "humanVisualApproval": "all_standards_human_approved",
        "goldenComponentsBlend": KIT_BLEND.relative_to(ROOT).as_posix(),
        "goldenComponentsBlendSha256": sha256_file(KIT_BLEND),
        "signatureEyeTexture": {
            "source": CUR10_EYE_TEX.relative_to(ROOT).as_posix(),
            "standardCopy": KIT_EYE_TEX.relative_to(ROOT).as_posix(),
            "sha256": sha256_file(KIT_EYE_TEX),
        },
        "foundations": {
            "curlet": {
                "id": "CUR-001",
                "revision": "q4",
                "commit": "e5fa897",
                "sourceBlend": CUR01_BLEND.relative_to(ROOT).as_posix(),
                "sourceBlendSha256": sha256_file(CUR01_BLEND),
                "sourceGlb": CUR01_GLB.relative_to(ROOT).as_posix(),
                "sourceGlbSha256": sha256_file(CUR01_GLB),
            },
            "curletLegendaryCrystal": {
                "id": "CUR-010",
                "revision": "q4",
                "commit": "ce2d01e",
                "sourceBlend": CUR10_BLEND.relative_to(ROOT).as_posix(),
                "sourceBlendSha256": sha256_file(CUR10_BLEND),
                "sourceGlb": CUR10_GLB.relative_to(ROOT).as_posix(),
                "sourceGlbSha256": sha256_file(CUR10_GLB),
                "crystalMaterialName": "Mat_CUR-010-Q4_Crystal",
                "libraryPreset": "aurora_opal_gem",
            },
            "pipkin": {
                "id": "PIP-009",
                "revision": "q4",
                "sourceBlend": PIP09_BLEND.relative_to(ROOT).as_posix(),
                "sourceBlendSha256": sha256_file(PIP09_BLEND),
                "sourceGlb": PIP09_GLB.relative_to(ROOT).as_posix(),
                "sourceGlbSha256": sha256_file(PIP09_GLB),
                "inheritedBody": "PIP-009_body",
                "inheritedFeet": ["PIP-009_foot_l", "PIP-009_foot_r"],
                "inheritedMouth": "PIP-009_mouth",
                "sockets": ["socket_ear_l", "socket_ear_r", "socket_face_center", "socket_head_top", "socket_tail_root"],
            },
        },
        "reusableTechniques": {
            "signatureEyes": {
                "objects": ["CUR-010-Q2_eye_l", "CUR-010-Q2_eye_r"],
                "material": "Mat_CUR-010-Q2_Eye",
                "mouthMaterial": "Mat_CUR-010-Q2_Ink",
                "rule": "Append via bpy.data.libraries.load from dioramates-golden-components.blend or CUR-010-q4-source.blend; adapt uniform scale and raycast seating only.",
            },
            "uvSoftBlush": {
                "referenceScripts": [
                    "tools/assets/gen_cur001_q4_textures.py",
                    "tools/assets/gen_pip009_q4_textures.py",
                ],
                "rule": "Draw cheek ellipses into a grayscale L mask, apply Pillow ImageFilter.GaussianBlur (radius 26 @ 2048px or 42 @ 4096px) + opacity ~0.82-0.84, and composite via Image.composite.",
            },
            "auroraOpalGem": {
                "libraryFile": "assets/creature/materials/a02-material-library.json",
                "preset": "aurora_opal_gem",
                "blenderMaterial": "Mat_CUR-010-Q4_Crystal",
                "colorAttributeName": "Color",
                "threejs": {
                    "type": "MeshPhysicalMaterial",
                    "roughness": 0.055,
                    "ior": 1.49,
                    "transmission": 0.88,
                    "thickness": 0.21,
                    "attenuationColor": "#b8c4ff",
                    "attenuationDistance": 0.22,
                    "dispersion": 0.28,
                    "clearcoat": 1.0,
                    "clearcoatRoughness": 0.018,
                    "iridescence": 1.0,
                    "iridescenceIOR": 1.48,
                    "iridescenceThicknessRange": [260, 540],
                    "envMapIntensity": 1.62,
                },
            },
        },
    }
    KIT_MANIFEST.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")

    # 3. Write pipkin-q4-approval-registry.json
    qa = read_json(PIP09_DIR / "qa-report.json")
    kh = read_json(PIP09_DIR / "khronos-report.json")
    inh = read_json(PIP09_DIR / "inheritance-verification.json")
    polish = read_json(PIP09_DIR / "shape-polish-lock-report.json")

    tex_files = sorted(PIP09_TEX_DIR.glob("*.png"))
    pip_reg = {
        "schemaVersion": "1.0.0",
        "family": "pipkin",
        "status": "provisional",
        "humanVisualApproval": "pip009_celestip_q4_approved_golden_base",
        "pipkinFamilyFoundation": {
            "id": "PIP-009",
            "name": "Celestip",
            "revision": "q4",
            "locked": True,
            "sourceBlend": PIP09_BLEND.relative_to(ROOT).as_posix(),
            "sourceBlendSha256": sha256_file(PIP09_BLEND),
            "sourceBlendBytes": PIP09_BLEND.stat().st_size,
            "sourceGlb": PIP09_GLB.relative_to(ROOT).as_posix(),
            "sourceGlbSha256": sha256_file(PIP09_GLB),
            "sourceGlbBytes": PIP09_GLB.stat().st_size,
            "totalTris": sum(int(o["tris"]) for o in qa["objects"].values()),
            "qaPass": qa["pass"],
            "khronosErrors": kh["issues"]["numErrors"],
            "khronosWarnings": kh["issues"]["numWarnings"],
            "textures": [
                {"path": tf.relative_to(ROOT).as_posix(), "sha256": sha256_file(tf), "bytes": tf.stat().st_size}
                for tf in tex_files
            ],
            "inheritanceVerification": inh,
            "shapePolishLockReport": polish,
        },
    }
    PIP_REGISTRY.write_text(json.dumps(pip_reg, indent=2) + "\n", encoding="utf-8")
    print("Extracted:", KIT_BLEND.relative_to(ROOT).as_posix())
    print("Wrote:", KIT_MANIFEST.relative_to(ROOT).as_posix())
    print("Wrote:", PIP_REGISTRY.relative_to(ROOT).as_posix())


if __name__ == "__main__":
    main()
