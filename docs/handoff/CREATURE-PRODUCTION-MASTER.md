# DIORAMATES — CREATURE PRODUCTION MASTER (CODEX HANDOFF)

This document is the single authoritative handoff for independent **Codex** production sessions expanding the eight remaining provisional Grubbin variants.

## 1. Current Production State (Verified)

- **Total Native Variants Registered & Playable in Runtime:** `60` (`10` Curlet, `9` Pipkin, `9` Puddlim, `8` Cinderpuff, `8` Nimbus, `8` Noctule, `8` Grubbin)
- **Human Visually Approved & Frozen (`52`):**
  - **All 10 Curlet Q4 variants (`CUR-001`..`CUR-010`)** — frozen at `37e1618` ([`OMP-CURLET-Q4-HANDOFF-MANIFEST.md`](../../assets/creature/OMP-CURLET-Q4-HANDOFF-MANIFEST.md), [`curlet-q4-approval-registry.json`](../../reports/art-production/curlet-q4-approval-registry.json)).
  - **All 9 Pipkin Q4 variants (`PIP-001`..`PIP-009`)** — `PIP-009` Celestip Golden Base frozen at `11e859b`; full collection frozen at `8baa6e1` ([`pipkin-q4-approval-registry.json`](../../reports/art-production/pipkin-q4-approval-registry.json)).
  - **All 9 Puddlim Q4 variants (`PUD-001`..`PUD-009`)** — `PUD-009` Pearlescent R03 Golden Base frozen at `b238c49`, `PUD-001..006/008` R01 at `4204ea3`, `PUD-007` Jellydrop R02 at `810f1b6`; full collection frozen at `f6e4890` ([`puddlim-q4-approval-registry.json`](../../reports/art-production/puddlim-q4-approval-registry.json)).
  - **Cinderpuff Q4** CIN-001…007 R01 and CIN-008 R03 frozen at dcbe593. See [registry](../../reports/art-production/cinderpuff-q4-approval-registry.json).
  - **Nimbus Q4** NIM-001…008 R01 frozen at 9638e0b. See [registry](../../reports/art-production/nimbus-q4-approval-registry.json).
  - **Noctule Q4** NOC-001…008 R01 frozen at ef2b530. See [registry](../../reports/art-production/noctule-q4-approval-registry.json).
- **Provisional Runtime Assets (`8`):** `GRU-001..008` remain staged from R2 sources and marked `"approval": "provisional"`.
- **Next Production Target:** **Body Form 07 — Grubbin** ([`GRUBBIN.md`](GRUBBIN.md)).

---

## 2. Authoritative Reference Directories

| Family | Collection Catalog (Authoritative) | Base Form Reference |
|---|---|---|
| Curlet | `assets/references/mons/Curlet/Curlet Botanical Collection Catalog.png` | `assets/creature/curlet-hero.glb` (All 10 Q4 approved) |
| Pipkin | `assets/references/mons/Pipkin/Pastel Pipkin Collection Catalog.png` | `assets/references/mons/Adorable Peach Bunny Chibi Toy.png` |
| Puddlim | `assets/references/mons/Puddlim/Puddlim Collection Creature Sheet.png` | `assets/references/mons/Kawaii Aqua Blob Whale in Studio Light.png` |
| Cinderpuff | `assets/references/mons/Cinderpuff/Cinderpuff Collection Character Catalog.png` | `assets/references/mons/Pastel Apricot Monster with Coral Horns.png` |
| Nimbus | `assets/references/mons/Nimbus/Nimbus Collection Mascot Catalog.png` | `assets/references/mons/Cute Chibi Cloud with Rosy Cheeks.png` |
| Noctule | `assets/references/mons/Noctule/Noctule Collection Creature Catalog.png` | `assets/references/mons/Cute Lavender Cat Cube with Mint Wings.png` |
| Grubbin | `assets/references/mons/Grubbin/Grubbin Collection Catalog Poster.png` | `assets/references/mons/Cute Mochi Seal with Starry Nose.png` |

---

## 3. Complete 60-Creature Asset Inventory

| ID | Name | Family | Rarity | Status | Commit/Rev | Source `.blend` | Source `.glb` | Runtime `.glb` |
|---|---|---|---|---|---|---|---|---|
| `CUR-001` | Original Curlet | curlet | common | **approved** | `e5fa897` | `assets/creature/variants/curlet/CUR-001-original-curlet-q4/CUR-001-q4-source.blend` | `assets/creature/variants/curlet/CUR-001-original-curlet-q4/CUR-001-q4-source.glb` | `public/assets/creature/variants/curlet/CUR-001.runtime.glb` |
| `CUR-002` | Beanlet | curlet | common | **approved** | `c0d9c89` | `assets/creature/variants/curlet/CUR-002-beanlet-q4/CUR-002-q4-source.blend` | `assets/creature/variants/curlet/CUR-002-beanlet-q4/CUR-002-q4-source.glb` | `public/assets/creature/variants/curlet/CUR-002.runtime.glb` |
| `CUR-003` | Berrybud | curlet | common | **approved** | `3b4a2f7` | `assets/creature/variants/curlet/CUR-003-berrybud-q4/CUR-003-q4-source.blend` | `assets/creature/variants/curlet/CUR-003-berrybud-q4/CUR-003-q4-source.glb` | `public/assets/creature/variants/curlet/CUR-003.runtime.glb` |
| `CUR-004` | Cloverkin | curlet | uncommon | **approved** | `ae5e0cd` | `assets/creature/variants/curlet/CUR-004-cloverkin-q4/CUR-004-q4-source.blend` | `assets/creature/variants/curlet/CUR-004-cloverkin-q4/CUR-004-q4-source.glb` | `public/assets/creature/variants/curlet/CUR-004.runtime.glb` |
| `CUR-005` | Bloomie | curlet | uncommon | **approved** | `bd0e5e3` | `assets/creature/variants/curlet/CUR-005-bloomie-q4/CUR-005-q4-source.blend` | `assets/creature/variants/curlet/CUR-005-bloomie-q4/CUR-005-q4-source.glb` | `public/assets/creature/variants/curlet/CUR-005.runtime.glb` |
| `CUR-006` | Frostbud | curlet | rare | **approved** | `51f815c` | `assets/creature/variants/curlet/CUR-006-frostbud-q4/CUR-006-q4-source.blend` | `assets/creature/variants/curlet/CUR-006-frostbud-q4/CUR-006-q4-source.glb` | `public/assets/creature/variants/curlet/CUR-006.runtime.glb` |
| `CUR-007` | Sporelet | curlet | rare | **approved** | `155bc67` | `assets/creature/variants/curlet/CUR-007-sporelet-q4/CUR-007-q4-source.blend` | `assets/creature/variants/curlet/CUR-007-sporelet-q4/CUR-007-q4-source.glb` | `public/assets/creature/variants/curlet/CUR-007.runtime.glb` |
| `CUR-008` | Amberhorn | curlet | epic | **approved** | `3a9a6bc` | `assets/creature/variants/curlet/CUR-008-amberhorn-q4/CUR-008-q4-source.blend` | `assets/creature/variants/curlet/CUR-008-amberhorn-q4/CUR-008-q4-source.glb` | `public/assets/creature/variants/curlet/CUR-008.runtime.glb` |
| `CUR-009` | Moonpetal | curlet | epic | **approved** | `1496b81` | `assets/creature/variants/curlet/CUR-009-moonpetal-q4/CUR-009-q4-source.blend` | `assets/creature/variants/curlet/CUR-009-moonpetal-q4/CUR-009-q4-source.glb` | `public/assets/creature/variants/curlet/CUR-009.runtime.glb` |
| `CUR-010` | Aurorabloom | curlet | legendary | **approved** | `ce2d01e` | `assets/creature/variants/curlet/CUR-010-aurorabloom-q4/CUR-010-q4-source.blend` | `assets/creature/variants/curlet/CUR-010-aurorabloom-q4/CUR-010-q4-source.glb` | `public/assets/creature/variants/curlet/CUR-010.runtime.glb` |
| `PIP-001` | Pipkin | pipkin | common | **approved** | `b0589b0` | `assets/creature/variants/pipkin/PIP-001-pipkin-q4/PIP-001-q4-source.blend` | `assets/creature/variants/pipkin/PIP-001-pipkin-q4/PIP-001-q4-source.glb` | `public/assets/creature/variants/pipkin/PIP-001.runtime.glb` |
| `PIP-002` | Coco | pipkin | common | **approved** | `b0589b0` | `assets/creature/variants/pipkin/PIP-002-coco-q4/PIP-002-q4-source.blend` | `assets/creature/variants/pipkin/PIP-002-coco-q4/PIP-002-q4-source.glb` | `public/assets/creature/variants/pipkin/PIP-002.runtime.glb` |
| `PIP-003` | Peachlop | pipkin | common | **approved** | `b0589b0` | `assets/creature/variants/pipkin/PIP-003-peachlop-q4/PIP-003-q4-source.blend` | `assets/creature/variants/pipkin/PIP-003-peachlop-q4/PIP-003-q4-source.glb` | `public/assets/creature/variants/pipkin/PIP-003.runtime.glb` |
| `PIP-004` | Mossbun | pipkin | uncommon | **approved** | `b0589b0` | `assets/creature/variants/pipkin/PIP-004-mossbun-q4/PIP-004-q4-source.blend` | `assets/creature/variants/pipkin/PIP-004-mossbun-q4/PIP-004-q4-source.glb` | `public/assets/creature/variants/pipkin/PIP-004.runtime.glb` |
| `PIP-005` | Petalop | pipkin | uncommon | **approved** | `b0589b0` | `assets/creature/variants/pipkin/PIP-005-petalop-q4/PIP-005-q4-source.blend` | `assets/creature/variants/pipkin/PIP-005-petalop-q4/PIP-005-q4-source.glb` | `public/assets/creature/variants/pipkin/PIP-005.runtime.glb` |
| `PIP-006` | Snowdrop | pipkin | rare | **approved** | `b0589b0` | `assets/creature/variants/pipkin/PIP-006-snowdrop-q4/PIP-006-q4-source.blend` | `assets/creature/variants/pipkin/PIP-006-snowdrop-q4/PIP-006-q4-source.glb` | `public/assets/creature/variants/pipkin/PIP-006.runtime.glb` |
| `PIP-007` | Honeyhop | pipkin | rare | **approved** | `b0589b0` | `assets/creature/variants/pipkin/PIP-007-honeyhop-q4/PIP-007-q4-source.blend` | `assets/creature/variants/pipkin/PIP-007-honeyhop-q4/PIP-007-q4-source.glb` | `public/assets/creature/variants/pipkin/PIP-007.runtime.glb` |
| `PIP-008` | Dreamlop | pipkin | epic | **approved** | `b0589b0` | `assets/creature/variants/pipkin/PIP-008-dreamlop-q4/PIP-008-q4-source.blend` | `assets/creature/variants/pipkin/PIP-008-dreamlop-q4/PIP-008-q4-source.glb` | `public/assets/creature/variants/pipkin/PIP-008.runtime.glb` |
| `PIP-009` | Celestip | pipkin | legendary | **approved** | `11e859b` | `assets/creature/variants/pipkin/PIP-009-celestip-q4/PIP-009-q4-source.blend` | `assets/creature/variants/pipkin/PIP-009-celestip-q4/PIP-009-q4-source.glb` | `public/assets/creature/variants/pipkin/PIP-009.runtime.glb` |
| `PUD-001` | Original Puddlim | puddlim | common | **approved** | `4204ea3` | `assets/creature/variants/puddlim/PUD-001-original-puddlim-q4/PUD-001-q4-source.blend` | `assets/creature/variants/puddlim/PUD-001-original-puddlim-q4/PUD-001-q4-source.glb` | `public/assets/creature/variants/puddlim/PUD-001.runtime.glb` |
| `PUD-002` | Pebble | puddlim | common | **approved** | `4204ea3` | `assets/creature/variants/puddlim/PUD-002-pebble-q4/PUD-002-q4-source.blend` | `assets/creature/variants/puddlim/PUD-002-pebble-q4/PUD-002-q4-source.glb` | `public/assets/creature/variants/puddlim/PUD-002.runtime.glb` |
| `PUD-003` | Lilypad | puddlim | common | **approved** | `4204ea3` | `assets/creature/variants/puddlim/PUD-003-lilypad-q4/PUD-003-q4-source.blend` | `assets/creature/variants/puddlim/PUD-003-lilypad-q4/PUD-003-q4-source.glb` | `public/assets/creature/variants/puddlim/PUD-003.runtime.glb` |
| `PUD-004` | Axolumi | puddlim | uncommon | **approved** | `4204ea3` | `assets/creature/variants/puddlim/PUD-004-axolumi-q4/PUD-004-q4-source.blend` | `assets/creature/variants/puddlim/PUD-004-axolumi-q4/PUD-004-q4-source.glb` | `public/assets/creature/variants/puddlim/PUD-004.runtime.glb` |
| `PUD-005` | Blue Lagoon | puddlim | uncommon | **approved** | `4204ea3` | `assets/creature/variants/puddlim/PUD-005-blue-lagoon-q4/PUD-005-q4-source.blend` | `assets/creature/variants/puddlim/PUD-005-blue-lagoon-q4/PUD-005-q4-source.glb` | `public/assets/creature/variants/puddlim/PUD-005.runtime.glb` |
| `PUD-006` | Coralfin | puddlim | rare | **approved** | `4204ea3` | `assets/creature/variants/puddlim/PUD-006-coralfin-q4/PUD-006-q4-source.blend` | `assets/creature/variants/puddlim/PUD-006-coralfin-q4/PUD-006-q4-source.glb` | `public/assets/creature/variants/puddlim/PUD-006.runtime.glb` |
| `PUD-007` | Jellydrop | puddlim | rare | **approved** | `810f1b6` | `assets/creature/variants/puddlim/PUD-007-jellydrop-q4/PUD-007-q4-source.blend` | `assets/creature/variants/puddlim/PUD-007-jellydrop-q4/PUD-007-q4-source.glb` | `public/assets/creature/variants/puddlim/PUD-007.runtime.glb` |
| `PUD-008` | Tidehorn | puddlim | epic | **approved** | `4204ea3` | `assets/creature/variants/puddlim/PUD-008-tidehorn-q4/PUD-008-q4-source.blend` | `assets/creature/variants/puddlim/PUD-008-tidehorn-q4/PUD-008-q4-source.glb` | `public/assets/creature/variants/puddlim/PUD-008.runtime.glb` |
| `PUD-009` | Pearlescent | puddlim | legendary | **approved** | `b238c49` | `assets/creature/variants/puddlim/PUD-009-pearlescent-q4/PUD-009-q4-source.blend` | `assets/creature/variants/puddlim/PUD-009-pearlescent-q4/PUD-009-q4-source.glb` | `public/assets/creature/variants/puddlim/PUD-009.runtime.glb` |
| `CIN-001` | Original Cinderpuff | cinderpuff | common | **approved** | `dcbe593` | `assets/creature/variants/cinderpuff/CIN-001-original-cinderpuff-q4-r01/CIN-001-q4-r01-source.blend` | `assets/creature/variants/cinderpuff/CIN-001-original-cinderpuff-q4-r01/CIN-001-q4-r01.runtime.glb` | `public/assets/creature/variants/cinderpuff/CIN-001.runtime.glb` |
| `CIN-002` | Toastie | cinderpuff | common | **approved** | `dcbe593` | `assets/creature/variants/cinderpuff/CIN-002-toastie-q4-r01/CIN-002-q4-r01-source.blend` | `assets/creature/variants/cinderpuff/CIN-002-toastie-q4-r01/CIN-002-q4-r01.runtime.glb` | `public/assets/creature/variants/cinderpuff/CIN-002.runtime.glb` |
| `CIN-003` | Sootkin | cinderpuff | common | **approved** | `dcbe593` | `assets/creature/variants/cinderpuff/CIN-003-sootkin-q4-r01/CIN-003-q4-r01-source.blend` | `assets/creature/variants/cinderpuff/CIN-003-sootkin-q4-r01/CIN-003-q4-r01.runtime.glb` | `public/assets/creature/variants/cinderpuff/CIN-003.runtime.glb` |
| `CIN-004` | Magmellow | cinderpuff | uncommon | **approved** | `dcbe593` | `assets/creature/variants/cinderpuff/CIN-004-magmellow-q4-r01/CIN-004-q4-r01-source.blend` | `assets/creature/variants/cinderpuff/CIN-004-magmellow-q4-r01/CIN-004-q4-r01.runtime.glb` | `public/assets/creature/variants/cinderpuff/CIN-004.runtime.glb` |
| `CIN-005` | Sunflare | cinderpuff | uncommon | **approved** | `dcbe593` | `assets/creature/variants/cinderpuff/CIN-005-sunflare-q4-r01/CIN-005-q4-r01-source.blend` | `assets/creature/variants/cinderpuff/CIN-005-sunflare-q4-r01/CIN-005-q4-r01.runtime.glb` | `public/assets/creature/variants/cinderpuff/CIN-005.runtime.glb` |
| `CIN-006` | Blue Ember | cinderpuff | rare | **approved** | `dcbe593` | `assets/creature/variants/cinderpuff/CIN-006-blue-ember-q4-r01/CIN-006-q4-r01-source.blend` | `assets/creature/variants/cinderpuff/CIN-006-blue-ember-q4-r01/CIN-006-q4-r01.runtime.glb` | `public/assets/creature/variants/cinderpuff/CIN-006.runtime.glb` |
| `CIN-007` | Obsidian | cinderpuff | epic | **approved** | `dcbe593` | `assets/creature/variants/cinderpuff/CIN-007-obsidian-q4-r01/CIN-007-q4-r01-source.blend` | `assets/creature/variants/cinderpuff/CIN-007-obsidian-q4-r01/CIN-007-q4-r01.runtime.glb` | `public/assets/creature/variants/cinderpuff/CIN-007.runtime.glb` |
| `CIN-008` | Solstice | cinderpuff | legendary | **approved** | `dcbe593` | `assets/creature/variants/cinderpuff/CIN-008-solstice-q4-r03/CIN-008-q4-r03-source.blend` | `assets/creature/variants/cinderpuff/CIN-008-solstice-q4-r03/CIN-008-q4-r03.runtime.glb` | `public/assets/creature/variants/cinderpuff/CIN-008.runtime.glb` |
| `NOC-001` | Original Noctule | noctule | common | **approved** | `ef2b530` | `assets/creature/variants/noctule/NOC-001-original-noctule-q4-r01/NOC-001-q4-r01-source.blend` | `assets/creature/variants/noctule/NOC-001-original-noctule-q4-r01/NOC-001-q4-r01.runtime.glb` | `public/assets/creature/variants/noctule/NOC-001.runtime.glb` |
| `NOC-002` | Duskie | noctule | common | **approved** | `ef2b530` | `assets/creature/variants/noctule/NOC-002-duskie-q4-r01/NOC-002-q4-r01-source.blend` | `assets/creature/variants/noctule/NOC-002-duskie-q4-r01/NOC-002-q4-r01.runtime.glb` | `public/assets/creature/variants/noctule/NOC-002.runtime.glb` |
| `NOC-003` | Mochibat | noctule | common | **approved** | `ef2b530` | `assets/creature/variants/noctule/NOC-003-mochibat-q4-r01/NOC-003-q4-r01-source.blend` | `assets/creature/variants/noctule/NOC-003-mochibat-q4-r01/NOC-003-q4-r01.runtime.glb` | `public/assets/creature/variants/noctule/NOC-003.runtime.glb` |
| `NOC-004` | Mothkin | noctule | uncommon | **approved** | `ef2b530` | `assets/creature/variants/noctule/NOC-004-mothkin-q4-r01/NOC-004-q4-r01-source.blend` | `assets/creature/variants/noctule/NOC-004-mothkin-q4-r01/NOC-004-q4-r01.runtime.glb` | `public/assets/creature/variants/noctule/NOC-004.runtime.glb` |
| `NOC-005` | Vampuff | noctule | uncommon | **approved** | `ef2b530` | `assets/creature/variants/noctule/NOC-005-vampuff-q4-r01/NOC-005-q4-r01-source.blend` | `assets/creature/variants/noctule/NOC-005-vampuff-q4-r01/NOC-005-q4-r01.runtime.glb` | `public/assets/creature/variants/noctule/NOC-005.runtime.glb` |
| `NOC-006` | Echowing | noctule | rare | **approved** | `ef2b530` | `assets/creature/variants/noctule/NOC-006-echowing-q4-r01/NOC-006-q4-r01-source.blend` | `assets/creature/variants/noctule/NOC-006-echowing-q4-r01/NOC-006-q4-r01.runtime.glb` | `public/assets/creature/variants/noctule/NOC-006.runtime.glb` |
| `NOC-007` | Eclipse | noctule | epic | **approved** | `ef2b530` | `assets/creature/variants/noctule/NOC-007-eclipse-q4-r01/NOC-007-q4-r01-source.blend` | `assets/creature/variants/noctule/NOC-007-eclipse-q4-r01/NOC-007-q4-r01.runtime.glb` | `public/assets/creature/variants/noctule/NOC-007.runtime.glb` |
| `NOC-008` | Nyxora | noctule | legendary | **approved** | `ef2b530` | `assets/creature/variants/noctule/NOC-008-nyxora-q4-r01/NOC-008-q4-r01-source.blend` | `assets/creature/variants/noctule/NOC-008-nyxora-q4-r01/NOC-008-q4-r01.runtime.glb` | `public/assets/creature/variants/noctule/NOC-008.runtime.glb` |
| `GRU-001` | Original Grubbin | grubbin | common | **provisional** | `r2-baseline` | `assets/creature/variants/grubbin/GRU-001-original-grubbin-r2/GRU-001-r2-source.blend` | `assets/creature/variants/grubbin/GRU-001-original-grubbin-r2/GRU-001-r2-source.glb` | `public/assets/creature/variants/grubbin/GRU-001.runtime.glb` |
| `GRU-002` | Mudmunch | grubbin | common | **provisional** | `r2-baseline` | `assets/creature/variants/grubbin/GRU-002-mudmunch-r2/GRU-002-r2-source.blend` | `assets/creature/variants/grubbin/GRU-002-mudmunch-r2/GRU-002-r2-source.glb` | `public/assets/creature/variants/grubbin/GRU-002.runtime.glb` |
| `GRU-003` | Truffle | grubbin | common | **provisional** | `r2-baseline` | `assets/creature/variants/grubbin/GRU-003-truffle-r2/GRU-003-r2-source.blend` | `assets/creature/variants/grubbin/GRU-003-truffle-r2/GRU-003-r2-source.glb` | `public/assets/creature/variants/grubbin/GRU-003.runtime.glb` |
| `GRU-004` | Fossilump | grubbin | uncommon | **provisional** | `r2-baseline` | `assets/creature/variants/grubbin/GRU-004-fossilump-r2/GRU-004-r2-source.blend` | `assets/creature/variants/grubbin/GRU-004-fossilump-r2/GRU-004-r2-source.glb` | `public/assets/creature/variants/grubbin/GRU-004.runtime.glb` |
| `GRU-005` | Geodekin | grubbin | uncommon | **provisional** | `r2-baseline` | `assets/creature/variants/grubbin/GRU-005-geodekin-r2/GRU-005-r2-source.blend` | `assets/creature/variants/grubbin/GRU-005-geodekin-r2/GRU-005-r2-source.glb` | `public/assets/creature/variants/grubbin/GRU-005.runtime.glb` |
| `GRU-006` | Terracotta | grubbin | rare | **provisional** | `r2-baseline` | `assets/creature/variants/grubbin/GRU-006-terracotta-r2/GRU-006-r2-source.blend` | `assets/creature/variants/grubbin/GRU-006-terracotta-r2/GRU-006-r2-source.glb` | `public/assets/creature/variants/grubbin/GRU-006.runtime.glb` |
| `GRU-007` | Jadeling | grubbin | epic | **provisional** | `r2-baseline` | `assets/creature/variants/grubbin/GRU-007-jadeling-r2/GRU-007-r2-source.blend` | `assets/creature/variants/grubbin/GRU-007-jadeling-r2/GRU-007-r2-source.glb` | `public/assets/creature/variants/grubbin/GRU-007.runtime.glb` |
| `GRU-008` | Royal Amber | grubbin | legendary | **provisional** | `r2-baseline` | `assets/creature/variants/grubbin/GRU-008-royal-amber-r2/GRU-008-r2-source.blend` | `assets/creature/variants/grubbin/GRU-008-royal-amber-r2/GRU-008-r2-source.glb` | `public/assets/creature/variants/grubbin/GRU-008.runtime.glb` |
| `NIM-001` | Original Nimbus | nimbus | common | **approved** | `9638e0b` | `assets/creature/variants/nimbus/NIM-001-original-nimbus-q4-r01/NIM-001-q4-r01-source.blend` | `assets/creature/variants/nimbus/NIM-001-original-nimbus-q4-r01/NIM-001-q4-r01.runtime.glb` | `public/assets/creature/variants/nimbus/NIM-001.runtime.glb` |
| `NIM-002` | Drizzle | nimbus | common | **approved** | `9638e0b` | `assets/creature/variants/nimbus/NIM-002-drizzle-q4-r01/NIM-002-q4-r01-source.blend` | `assets/creature/variants/nimbus/NIM-002-drizzle-q4-r01/NIM-002-q4-r01.runtime.glb` | `public/assets/creature/variants/nimbus/NIM-002.runtime.glb` |
| `NIM-003` | Peachsky | nimbus | common | **approved** | `9638e0b` | `assets/creature/variants/nimbus/NIM-003-peachsky-q4-r01/NIM-003-q4-r01-source.blend` | `assets/creature/variants/nimbus/NIM-003-peachsky-q4-r01/NIM-003-q4-r01.runtime.glb` | `public/assets/creature/variants/nimbus/NIM-003.runtime.glb` |
| `NIM-004` | Breezy | nimbus | uncommon | **approved** | `9638e0b` | `assets/creature/variants/nimbus/NIM-004-breezy-q4-r01/NIM-004-q4-r01-source.blend` | `assets/creature/variants/nimbus/NIM-004-breezy-q4-r01/NIM-004-q4-r01.runtime.glb` | `public/assets/creature/variants/nimbus/NIM-004.runtime.glb` |
| `NIM-005` | Thunderbun | nimbus | uncommon | **approved** | `9638e0b` | `assets/creature/variants/nimbus/NIM-005-thunderbun-q4-r01/NIM-005-q4-r01-source.blend` | `assets/creature/variants/nimbus/NIM-005-thunderbun-q4-r01/NIM-005-q4-r01.runtime.glb` | `public/assets/creature/variants/nimbus/NIM-005.runtime.glb` |
| `NIM-006` | Haloft | nimbus | rare | **approved** | `9638e0b` | `assets/creature/variants/nimbus/NIM-006-haloft-q4-r01/NIM-006-q4-r01-source.blend` | `assets/creature/variants/nimbus/NIM-006-haloft-q4-r01/NIM-006-q4-r01.runtime.glb` | `public/assets/creature/variants/nimbus/NIM-006.runtime.glb` |
| `NIM-007` | Rainbowisp | nimbus | epic | **approved** | `9638e0b` | `assets/creature/variants/nimbus/NIM-007-rainbowisp-q4-r01/NIM-007-q4-r01-source.blend` | `assets/creature/variants/nimbus/NIM-007-rainbowisp-q4-r01/NIM-007-q4-r01.runtime.glb` | `public/assets/creature/variants/nimbus/NIM-007.runtime.glb` |
| `NIM-008` | Nebuloom | nimbus | legendary | **approved** | `9638e0b` | `assets/creature/variants/nimbus/NIM-008-nebuloom-q4-r01/NIM-008-q4-r01-source.blend` | `assets/creature/variants/nimbus/NIM-008-nebuloom-q4-r01/NIM-008-q4-r01.runtime.glb` | `public/assets/creature/variants/nimbus/NIM-008.runtime.glb` |

---

## 4. Frozen Golden Standards & Reusable Component Kit

Never approximate or recreate approved components. Load them directly from:
- **Golden Components `.blend`:** `assets/creature/reusable-standards/dioramates-golden-components.blend` (`sha256: 958bddb80056776a...`)
- **Manifest:** `assets/creature/reusable-standards/GOLDEN-STANDARDS-MANIFEST.json`
- **Curlet Family Foundation:** `CUR-001` Q4 (`e5fa897`) — `assets/creature/variants/curlet/CUR-001-original-curlet-q4/CUR-001-q4-source.blend`
- **Curlet Legendary & Crystal Standard:** `CUR-010` Q4 (`ce2d01e`) — `assets/creature/variants/curlet/CUR-010-aurorabloom-q4/CUR-010-q4-source.blend`
- **Pipkin Family Foundation:** `PIP-009` Q4 (`11e859b`) — `assets/creature/variants/pipkin/PIP-009-celestip-q4/PIP-009-q4-source.blend`

### Signature Eye Inheritance Procedure
1. Append `CUR-010-Q2_eye_l`, `CUR-010-Q2_eye_r`, `Mat_CUR-010-Q2_Eye`, and `Mat_CUR-010-Q2_Ink` via `bpy.data.libraries.load(..., link=False)` from `assets/creature/reusable-standards/dioramates-golden-components.blend`.
2. Copy `assets/creature/reusable-standards/T_SignatureEye_Standard.png` (byte-identical SHA-256 copy of `T_Curlet_CUR-010-Q4_Eye.png`) and bind to `Mat_CUR-010-Q2_Eye` (`sRGB`, `Roughness: 0.08`, `Coat Weight: 0.92`, `Coat Roughness: 0.04`).
3. Adapt ONLY uniform scale and rigid centroid placement via `body_obj.ray_cast` so the eyes embed cleanly (`~1.2 cm`) with zero floating gap or edge clipping.
4. Preserve authored closed/squinting eye expressions where the reference depicts them (e.g. `PIP-003`, `PIP-006`, `PIP-008`).

### UV-Painted Soft Blush & Surface Mask Technique
- Reference implementations: `tools/assets/gen_cur001_q4_textures.py` and `tools/assets/gen_pip009_q4_textures.py`.
- Export a 2048×2048 UV→3D position lookup (`.npz`) from the body mesh, paint base gradients, flank markings, and belly patches in NumPy/Pillow, then draw cheek ellipses into an `L` mask, apply `ImageFilter.GaussianBlur(radius=26)` (at 2048 px) + `opacity ~0.82`, and composite with `Image.composite(...)`. Never use hard-edged protruding cheek meshes.

### Candidate C Aurora Opal Gemstone Material (`aurora_opal_gem`)
- Defined in `assets/creature/materials/a02-material-library.json` (`presets.aurora_opal_gem`):
  - **Blender Cycles (`Mat_CUR-010-Q4_Crystal`):** `Transmission Weight: 0.90`, `Roughness: 0.055`, `IOR: 1.49`, `Coat Weight: 1.0`, `Coat Roughness: 0.018`, `Coat IOR: 1.58`, `Thin Film Thickness: 500.0`, `Thin Film IOR: 1.48`, `Dispersion Scale: 0.20`, `Abbe Number: 42.0`, `Volume Absorption Density: 0.65` (`[0.88, 0.91, 1.0]`). Vertex color attribute MUST be named `"Color"`.
  - **Three.js r187 (`MeshPhysicalMaterial` in `src/render/variantRig.ts`):** `roughness: 0.055`, `ior: 1.49`, `transmission: 0.88`, `thickness: 0.21`, `attenuationColor: "#b8c4ff"`, `attenuationDistance: 0.22`, `dispersion: 0.28`, `clearcoat: 1.0`, `clearcoatRoughness: 0.018`, `iridescence: 1.0`, `iridescenceIOR: 1.48`, `iridescenceThicknessRange: [260, 540]`, `envMapIntensity: 1.62`.

---

## 5. Required Skills & Working Commands

- **Installed Skills (`.agents/skills/` & `.claude/skills/`):**
  - `blender-core`, `stylized-designer-toy-art`, `blender-texture-masks`, `blender-pbr-materials`, `blender-organic-curves`, `blender-hardsurface-modeling`, `blender-asset-qa`, `threejs-materials`.
  - Verify skill integrity: `npm run skills:verify`
- **Blender & QA Commands:**
  - Run script in Blender 5.3: `python .agents/skills/blender-core/scripts/run_in_blender.py <script.py>`
  - Asset QA gate: `python .agents/skills/blender-core/scripts/run_in_blender.py --blend <file.blend> .agents/skills/blender-asset-qa/scripts/qa_check.py -- --profile game`
  - Khronos validator: `node -e "import('gltf-validator').then(async ({validateBytes}) => ...)"`
  - Three.js parity preview: `node tools/assets/render_pip009_q4_threejs.mjs` (adapt GLB path per variant)
  - Stage updated GLBs into runtime: `python tools/assets/stage_60_runtime_variants.py`

---

## 6. Runtime Integration Architecture

- `content/creatures/families.json` → `families.<species>.variants.<ID>` (`NativeVariantDef` validated by `src/core/schema.ts` & `src/core/validate.ts`).
- `content/economy.json` → `meadow_egg` & `gilded_egg` exclude Noctule pending human approval and pool six families (`curlet`, `pipkin`, `puddlim`, `cinderpuff`, `nimbus`, `grubbin`).
- `src/render/variantRig.ts` → `NativeVariantRig` loads `/<variant.glb>`, upgrades crystal/amber materials (`aurora_opal_gem`, `translucent_frost_crystal`, `translucent_amber`), grounds `min.y = 0`, enforces `<= 1.0 m` metric scale, and drives animation poses.
- `src/render/creatureFactory.ts` & `src/world/world.ts` → routes native variants to `NativeVariantRig` while keeping `CurletRig` (`peach` etc.) and Style Capsule skins intact.
- `src/world/player.ts` → `hatch()`, `buy('color:<id>')`, and `view().collection` (60 slots across all 7 families, preserving v1/v2/v3 saves).

---

## 7. Known Technical Limitations & Final Polish Backlog

- **Remaining Family (eight provisional):** `GRU-001..008` currently run with provisional R2 geometry/textures and require Q4 visual recovery for **Body Form 07 — Grubbin**.
- **Cinderpuff Final Polish** Preserve frozen sources. Review Sootkin curl overlap, Blue Ember wisp separation and Obsidian eye contrast at 64 px. See [all eight notes](../../reports/art-production/cinderpuff-q4/collection/manifest.json).
- **Nimbus Final Polish** Preserve frozen sources. Revisit Drizzle highlight width, Breezy spiral foreshortening, Haloft warmth, Rainbowisp tail overlap and Nebuloom opal tint only with human direction. See [all eight notes](../../reports/art-production/nimbus-q4/collection/manifest.json).
- **Curlet Final Polish Backlog (post-approval, frozen sources intact):** `CUR-001` (`14,596` tris), `CUR-002` (`18,152` tris), `CUR-004` (`15,424` tris), `CUR-005` (`15,844` tris), `CUR-008` (`22,640` tris), and `CUR-009` (`15,524` tris) exceed the `14,000`-tri runtime budget at source level; non-destructive LOD decimation is a deferred runtime pass.
- **Pipkin Final Polish Backlog (post-approval, frozen sources intact):** `PIP-009` profile muzzle ink silhouettes read slightly detached edge-on at `yaw=90°` (`celestip-side.png`) and opal ear facets brighten under top-down 09:30 key exposure (`reports/art-production/creature-integration/README.md`).
- **Puddlim Final Polish Backlog (post-approval, frozen sources intact):** Macro side-fin/gill root creases (`PUD-004`, `PUD-009`), subtle `PUD-007` outer transmission halo tint against dark neutral backdrops (`jellydrop-side.png`), and minor 2D-illustration-to-3D stripe/silhouette differences detailed in [`PUDDLIM-Q4-COLLECTION-REVIEW.md`](../../reports/art-production/puddlim-q4-candidates/PUDDLIM-Q4-COLLECTION-REVIEW.md).
- Pre-existing `tests/hybridPhysics.test.ts` failure (`hybrid_tree_v1` distance check) is unrelated to creature production.

---

## 8. Visual Acceptance & Non-Regression Rules

1. Every Codex task works on **one assigned family only** (`PIPKIN.md`, `PUDDLIM.md`, etc.).
2. **Full Family Production — Single Human Approval Gate.** Deliver the complete family together.
3. For `Pipkin`, inherit the already-approved `PIP-009` Celestip Q4 Golden Base and never modify `PIP-009`.
4. Deliver reference-matched Cycles + Three.js comparisons, `qa_check.py` (`0` errors), Khronos (`0` err / `0` warn), and lock verification JSON before requesting human review.
