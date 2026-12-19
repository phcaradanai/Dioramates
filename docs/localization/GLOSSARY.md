# DIORAMATES — Thai Localization Glossary (EN → TH)

Owner: **thai-editor** · Status: **v1 — living document** · Branch: `feat/localization`

This is the single terminology reference for the Thai (`th-TH`) catalogs in `locales/th-TH/`.
Every Thai file mirrors the key set and key order of its English counterpart in `locales/en-US/`
file-for-file. When English copy changes, Thai follows and this glossary is updated in the same pass.

**Sources reconciled for this glossary**

- `bible/01-game-design.md` — calm-first pillars, "watch → collect → unlock → customise → return", rarity as presentation.
- `bible/05-creature-identity-behavior.md` — canonical creature names, Curlet's personality, the seven body families, variant/finish vocabulary.
- `bible/08-economy-rarity-gacha.md` — the actual rarity hierarchy (Common → Uncommon → Rare → Epic → Legendary), Dewdrops, eggs, Habitat/Style Capsules, habitat themes, body families, skins, capsule rewards.
- `bible/09-ux-ui-desktop.md` — desktop window presets, graphics/performance vocabulary, calm "present, not pushy" tone.
- `content/economy.json`, `content/collection.json`, `content/creatures/curlet.json`, `content/creatures/families.json`, `content/scenes/*.json` — canonical labels for rarities, eggs, habitats, native looks, skins and scenes.
- `docs/production/candidates/r06-trial-profile-v1.json` — working journal / friendship / event / celebration / machine copy (trial wording, not final balance).
- Player-facing English in `src/desktop/player/`, `src/desktop/player/viewModel.ts` and `src/i18n/` — for meaning and placement only; the English catalogs are the translation source, never pre-existing hard-coded strings.
- The user's quality anchors (quoted in §2).

**Authority order.** For *meaning and canonical identities*: the Game Bible and `content/` win. For
*what is translated*: `locales/en-US/*.json` wins — never add, drop or rename a key or parameter.
For *Thai wording*: this glossary wins, and `docs/localization/THAI_REVIEW.md` records how it was applied.

---

## 1. Non-negotiables

1. **Never translate brand names.** `DIORAMATES`, `Dioramates` stay in Latin script exactly as written. Never transliterate the brand.
2. **Never translate or transliterate canonical creature identities.** `Curlet`, `Pipkin`, `Puddlim`, `Cinderpuff`, `Nimbus`, `Noctule`, `Grubbin` stay in Latin script in every catalog, including inside Thai sentences. They are names, not species nouns: do not add a Thai classifier directly onto the name ("Curlet ตัว" is wrong; "Curlet ตัวน้อย" or "เจ้าตัว Curlet" is right when a classifier is needed).
3. **Never translate interpolated player names.** `{name}`, `{names}`, `{creature}`, `{friend}` values stay verbatim. Do not add gendered pronouns around them; Thai sentences should fall naturally whether the name is "มีโกะ", "Mochi" or "เจ้าขนฟู".
4. **Never add, remove or rename keys or parameters, and mirror key order.** File names are identical (`ui-*.json` → `ui-*.json`, etc.).
5. **Use real Thai text in UTF-8.** Never `\uXXXX`-escape Thai in the JSON catalogs.
6. **Rarity hierarchy is fixed** (from `content/economy.json`, common → legendary, 5 tiers): `common` = ทั่วไป, `uncommon` = ไม่ธรรมดา, `rare` = หายาก, `epic` = มหากาพย์, `legendary` = ระดับตำนาน. Never swap or reorder them; never invent a sixth tier; never render "Epic" as "มหากาพย์" in one file and "เอปิก" in another.
7. **Player-facing copy is warm, gentle and unhurried** — the game never nags, never pressures and never makes the player feel behind.

---

## 2. Thai voice & typography notes

### 2.1 Voice

- **Warm, gentle, friendly; polite without being stiff.** The narrator is a kind friend who keeps a tiny garden with you — someone who is delighted by small things and never rushes you. Imagine a soft smile and a slightly lowered voice, not a customer-service script and not a marketing banner.
- **This is an original Thai cozy game, not translated English.** Translate the *feeling and the job* of each line: what warmth, what reassurance, what tiny sparkle the English is trying to deliver. Then write the Thai that a Thai cozy-game writer would actually write. Restructure sentences, drop subjects that Thai drops, use reduplication and particles. Never line-by-line calque English word order, articles, possessives or "it is … that …" frames.
- **Avoid ครับ / ค่ะ in UI.** Buttons, labels, headings, chips, tooltips, empty states, toasts, settings and system copy should carry **no ครับ/ค่ะ at all**. Politeness in Thai UI comes from soft particles and wording, not from sentence-final ครับ/ค่ะ. In *spoken creature dialogue* a rare, well-placed "นะ", "จ๊ะ", "น้า", "ล่ะ", "สิ", "เชียว", "แหม", "อ้าว" is far warmer and more characterful than ครับ/ค่ะ; use them sparingly and vary by personality so all creatures do not sound like the same polite clerk. Never append ครับ/ค่ะ mechanically to every sentence.
- **Particles are music, not filler.** `นะ` softens a wish or an invitation, `ล่ะ` adds a delighted question, `จ๊ะ` is gentle and intimate, `สิ` is a playful nudge, `เชียว` is fond surprise, `แหม` is amused wonder. Do not stack them ("นะคะ", "ค่ะนะ", "จ้ะค่ะ") and do not overuse any one of them.
- **Person.** Address the player as **คุณ** in UI and narration (or omit the pronoun naturally). Creatures may address the player as **คุณ** or simply speak to them. A creature referring to itself uses **เรา**, its own name, or a self-description ("เจ้าตัวน้อย", "ข้า" only for a deliberately grand/legendary voice); never "มัน". For a third-person creature whose gender is unknown, prefer **เจ้าตัวน้อย / เพื่อนตัวน้อย**, repeat the name, or use "เจ้าเพื่อนน้อย"; use "เขา" only when a pronoun is unavoidable. Never use "มัน" or "มัน ๆ" for a creature. For groups, **พวกเขา / เหล่าตัวน้อย / ทุกคน** ("ทุกคน" is warm for a gathering of friends).
- **Tiny and soft is the default register.** Lean on Thai coziness: `ตัวน้อย`, `นุ่ม ๆ`, `อุ่น ๆ`, `ค่อย ๆ`, `ช้า ๆ`, `เงียบ ๆ`, `นิดหน่อย`, `สักหน่อย`, `น้า`, `นะ`, `ล่ะ`, `แหม`, `โอ๊ย`, `อู้ว`, `หืม`, `อืม`. Diminutives in -น้อย are a signature of this game's Thai voice (เพื่อนตัวน้อย, เจ้าตัวน้อย, ตัวน้อย, ฝนน้อย, ของเล็ก ๆ).
- **No literal translation.** Examples of the standard aimed for:
  - English "A little surprise!" is not "ความประหลาดใจเล็กน้อย!" but **"มีอะไรมาเซอร์ไพรส์ด้วยล่ะ!"**
  - English "Your creature looks happy." is not "สิ่งมีชีวิตของคุณดูมีความสุข" but **"เจ้าตัวน้อยดูมีความสุขจัง"**
  - English "Something wonderful is happening." is not "บางสิ่ง wonderful กำลังเกิดขึ้น" but **"เหมือนกำลังจะมีเรื่องดี ๆ เกิดขึ้นนะ"**
  The user-provided anchors above are the quality bar for every line: idiomatic, spoken-soft, with the delight carried by Thai rhythm rather than by extra adjectives.
- **Keep it calm.** No urgency, scarcity or pressure words (`ด่วน`, `รีบ`, `โอกาสสุดท้าย`, `พลาดไม่ได้`, `เหลือเวลา`). Shortage copy is a gentle heads-up (`หยาดน้ำค้างอีกนิดเดียว — อีก 12 ก็พอ`), never a scold. Errors are soft, honest and tell the player what still works.
- **Gameplay clarity beats poetry when they conflict.** Numbers, costs, what a button does, what the player will receive, and what is still theirs must stay unambiguous. A rare, stock phrase may be shortened when the meaning is obvious in context.
- **Invented creature names and skins** are *names*, not dictionary entries: keep them short, sayable, and cosy. Do not put quotes around them in running copy.

### 2.2 Pronouns and reference

| English | Thai choice | Notes |
|---|---|---|
| you (player) | คุณ | Omit when Thai is naturally subjectless ("กดที่ไข่เมื่อพร้อม" > "คุณกดที่ไข่เมื่อพร้อม"). |
| your creature / friend | เพื่อนตัวน้อยของคุณ / เจ้าตัวน้อย / เพื่อนตัวน้อย | Use the name if it was just given; switch between these for rhythm, not randomly within one line. |
| your critters / friends (plural) | เหล่าตัวน้อยของคุณ / เพื่อน ๆ ของคุณ / เจ้าตัวน้อย | "เจ้าตัวน้อย" is natural for both singular and plural; pair with "ช่วยกัน", "ต่างก็", "พากัน" for plural. |
| it / they (a creature) | repeat the name, or เจ้าตัวน้อย / เขา (sparingly) | Never "มัน". Thai drops the pronoun in most places. |
| them (mixed or unknown group) | เพื่อน ๆ / เหล่าตัวน้อย / ทุกคน | "ทุกคน" is warm at a celebration or gathering. |
| we / us (creatures + player) | เรา | e.g. "เราเก็บน้ำค้างกันได้…" – only where inclusive "เรา" is natural. |
| each other | กัน / กันและกัน | "เพื่อน ๆ นั่งเล่นกัน" > "พวกเขานั่งเล่นกันและกัน". |

### 2.3 Typography, spacing and punctuation

- **No spaces inside a Thai clause.** Space only between clauses/sentences, or where English/Latin text or Arabic numerals meet Thai, per the rules below. Never break a Thai word across lines by inserting spaces in catalogs.
- **`ๆ` (mai yamok):** put one space before it when it follows a Thai word, no space after: `ดี ๆ`, `ค่อย ๆ`, `ตัวน้อย ๆ`, `นุ่ม ๆ`, `อีกนิด ๆ`, `เหมือน ๆ กัน`. Do not double it (`ๆๆ`); for strong repetition use `มาก ๆ` or rephrase. Do not put `ๆ` after a numeral or English word.
- **Thai punctuation:** use `…` (single ellipsis character) for trailing/hesitant speech, `—` with a space on both sides (` — `) for a dash or list break, `·` with spaces on both sides (` · `) only where English uses a middle dot separator in compact meta lines (e.g. `เพื่อน · ตื่นอยู่`). Use Thai double quotes `“…”` for quoted speech or titles inside a sentence; do not use straight `"` inside catalog values. The Thai `ฯ` (paiyannoi) appears only in established abbreviations (`ฯลฯ`, `กรุงเทพฯ`); do not invent abbreviations with it. In lists of items at the end of a sentence, a single space (no comma) is the Thai default: `ไข่ แคปซูล และของตกแต่ง`. Use commas only for clarity in long lists or after introductory clauses.
- **Spaces around Latin and numbers:** one space on each side where Thai meets a Latin brand/name/unit or Arabic numerals: `Curlet ตัวน้อย`, `เปิดโหมด Eco ไว้`, `60 FPS`, `ได้ 3 ครั้ง`, `ปี 2026`. One space between a numeral and its Thai unit (`3 ตัว`, `2 แผ่น`, `10 นาที`, `45 วิ`, `12 น.`, `1 ชม.`). Currency amounts keep a space: `120 หยาดน้ำค้าง`, `8 ฝุ่นดาว`. Percent: `55%` with no space before the sign, one space before the Thai noun if any (`โอกาส 55%`). Multiplication: `3×3` with no spaces. Ranges: `15/22/30/60 FPS` keep slashes. Time `1 ชม. 05 น.` mimics the English `1h 05m`.
- **Numerals:** use Arabic digits (`0–9`) everywhere, including in body copy; do not use Thai numerals. `Intl` date/time in `{time}` is injected by the engine — never reformat inside a catalog beyond surrounding words.
- **Latin technical terms:** `FPS`, `Adaptive`, `Graphics`, `GPU`-style technical labels may stay Latin where the settings copy does so. Keep spacing: `FPS 60`, `โหมด Adaptive`. Presets use the Thai names agreed in §4.8 — do not leave `Eco`/`Balanced`/`Beautiful`/`Performance` in Thai copy unless the English catalog deliberately keeps them as a product name; if kept, keep them Latin and spaced.
- **Punctuation in labels:** Thai labels do not need a trailing colon; use `:` one space after, only when a label introduces a value (`ระดับ: หายาก`). Ellipsis in a heading is `…` attached to the last word: `ชู่ว… กำลังฟักอยู่`.
- **No ALL-CAPS shouting.** Thai has no letter case; where English uses all-caps for a status pill, keep the Thai word short and calm (`ใหม่`, `พร้อมแล้ว`, `มีแล้ว`). Do not add exclamation marks to system/labels; reserve `!` for genuine delight in reveals, celebrations, dialogue and the user's anchor lines.
- **Line length / small windows.** Mini is 480×460 and chips/buttons can be narrow. Prefer 2–5 syllable Thai labels for tabs, buttons, chips and pills; avoid long compounds when a shorter natural word exists. Condense long English descriptions naturally (don't drop meaning, numbers or warmth). Do not assume English word count == Thai visual length. Where a catalog string is a compact HUD/pill label, keep it compact even if the long-form section uses the full term.
- **No romanization of Thai.** Never write Thai words in Latin letters (no karaoke Thai). English names stay as English; Thai stays Thai script.

### 2.4 ICU messages, plurals and parameters

- Keep **every parameter name** exactly as in English (`{count}`, `{name}`, `{names}`, `{seconds}`, `{rate}`, `{amount}`, `{a}`, `{b}`, `{n}`, `{when}`, …). Never rename, translate or add a parameter that English does not pass. Every English parameter that appears in a message should still be used somewhere in the Thai message unless the Thai genuinely cannot express it (then report it to the lead rather than silently dropping).
- **Thai has no plural inflection and only the `other` plural category.** Replace English `{count, plural, one {…} other {…}}` with one natural Thai sentence that uses `{count}` directly — no plural selector, no `one`/`other` branches, no `=1` branch. Example: `{count, plural, one {# egg} other {# eggs}}` → `{count} ฟอง` / `ไข่ {count} ฟอง`.
- If a numeric parameter appears only to choose a plural branch in English, keep it visible in the Thai text (e.g. `{n} ครั้ง`) so the parameter is still used and the count still reads honestly.
- **`select`/`selectordinal`:** mirror the same parameter and the same branch keys only if the engine requires it for Thai; otherwise collapse to the single natural Thai branch. Never change branch keys or drop a parameter; check `tools/i18n-check.ts` and the lead's guidance before collapsing a `select`. Record any `select` handling in `THAI_REVIEW.md`.
- **Thai classifiers** matter for naturalness: eggs `ฟอง`, creatures `ตัว`, tiles `แผ่น`, capsules `แคปซูล`/`ลูก` (prefer `แคปซูล` as a noun, or omit classifier), wishes/draws `ครั้ง`, tickets `ตั๋ว`, days `วัน`, minutes `นาที`, items/pieces `ชิ้น`, looks `ลุค`, trees `ต้น`, flowers `ดอก`. Do not insert English-style "s" or "es".
- A message may be longer or shorter than English; it must still use every parameter and keep every number honest (rounding only as English does; formatting like `toFixed` stays in code, not in copy).

### 2.5 Tone reference (canonical anchors)

| English intent | Thai quality anchor |
|---|---|
| A little surprise! | **มีอะไรมาเซอร์ไพรส์ด้วยล่ะ!** |
| Your creature looks happy. | **เจ้าตัวน้อยดูมีความสุขจัง** |
| Something wonderful is happening. | **เหมือนกำลังจะมีเรื่องดี ๆ เกิดขึ้นนะ** |

These three lines define the register: soft spoken Thai, delighted particles, zero stiffness, zero translationese. When a line feels like a form letter, read it beside these and rewrite.

**Where the anchors landed in the catalogs.** `ui.shop.item.surprise` (the English fallback label/aria for a shop item that has no authored name yet, "A little surprise") is rendered as the first anchor, **`มีอะไรมาเซอร์ไพรส์ด้วยล่ะ!`**. The second and third anchors are not tied to one key; their rhythm is the register used for creature/habitat/reveal copy: `เจ้าตัวน้อย` as the warm address, `…จัง` / `…นะ` as soft sentence endings, `ดี ๆ` with the standard space before `ๆ`, and `เหมือนกำลังจะมีเรื่อง…` for wonder.

---

## 3. Core terminology (binding)

### 3.1 Brand and canonical identities

| English | Thai (th-TH) | Notes |
|---|---|---|
| DIORAMATES / Dioramates | DIORAMATES / Dioramates | Never translated, never transliterated. |
| Curlet, Pipkin, Puddlim, Cinderpuff, Nimbus, Noctule, Grubbin | same Latin spelling | Canonical creature identities; never translated. |
| Fiddlehead Dumpling (Curlet's epithet) | **ตุ้ยนุ้ยยอดเฟิร์น** | Curlet's canonical epithet: a plump little dumpling with a fern fiddlehead. Confirm the final form against the creature catalog when it lands; the name Curlet always stays Latin. |

### 3.2 Currencies, wishes and resources

| English | Thai (th-TH) | Notes / avoid |
|---|---|---|
| Dew, Dewdrops (currency) | **หยาดน้ำค้าง** | The one currency name everywhere it is counted or spent. Amount: `{amount} หยาดน้ำค้าง`. In `format`/`resource` keys use `หยาดน้ำค้าง`. Do not use `น้ำค้าง` alone for the currency in a label; `น้ำค้าง` alone is fine only for literal dew on grass or in a compound like `น้ำค้างยามเช้า`. Avoid `เหรียญ`, `คะแนน`, `เดว`. |
| dew (earn / made / spend) | เก็บหยาดน้ำค้าง / ได้หยาดน้ำค้าง / ใช้หยาดน้ำค้าง | "made 42 dew" → "ช่วยกันเก็บหยาดน้ำค้างไว้ 42 หยด" or "ได้หยาดน้ำค้างมา 42". Keep the number exact. |
| Stardust (currency) | **ฝุ่นดาว** | Amount `{amount} ฝุ่นดาว`; never `ผงดาว`, `ดาวฝุ่น`, `Stardust` in Thai copy. |
| Wish (resource noun) | **คำขอพร** | Resource noun for one wish/credit; `resource.wish.name` / `.plural` = `คำขอพร`. |
| Wishes (panel / dock / feature) | **ขอพร** | Short, warm, and fits the 8-item 480 px dock (Mini) beside `คอลเลกชัน`/`ถิ่นอาศัย`; `คำอธิษฐาน` was considered and rejected as too long/solemn for the dock. Use `ขอพร` as the panel title, CTA and feature name. |
| wish ticket / Wish ticket | **ตั๋วขอพร** | Plural same form; amount `{amount} ตั๋วขอพร`. Avoid `ตั๋วอธิษฐาน`, `ตั๋วสุ่ม`. |
| wish tickets (HUD aria) | ตั๋วขอพร | |
| free wish | สิทธิ์ขอพรฟรี / คำขอพรฟรี | "A free wish is waiting" → "มีสิทธิ์ขอพรฟรีรออยู่" (adapt to the key). |
| draw (verb, gacha) | ขอพร | "Wish on the Creature Egg machine" → "ลองขอพรจากเครื่องไข่สิ่งมีชีวิตดูสิ". |
| a draw / draws (noun, count) | ครั้ง | "within 5 draws" → "ภายในอีก 5 ครั้ง"; "every 20 draws" → "ทุก 20 ครั้ง". |
| pity / guarantee | **การันตี** | Acceptable Thai gacha loanword understood by players; used as verb/noun: `การันตีระดับมหากาพย์ขึ้นไป`; `การันตีทำงานแล้ว`. `guaranteed` → `การันตี`. Avoid `ประกันโชค`; never leave the English word "pity" in Thai copy. |
| Epic-or-better | ระดับมหากาพย์ขึ้นไป | Similarly `ระดับหายากขึ้นไป`, `ระดับตำนานขึ้นไป`, `ระดับมหากาพย์หรือดีกว่า` only if the sentence needs it; prefer `…ขึ้นไป`. |

### 3.3 Core game concepts

| English | Thai (th-TH) | Notes / avoid |
|---|---|---|
| Collection | **คอลเลกชัน** | Established loanword per brief. Never `สะสม` alone as the noun/tab. |
| Habitat | **ถิ่นอาศัย** | Also the in-game placement panel and habitat theme. "Habitat Capsule" → `แคปซูลถิ่นอาศัย`. |
| Creature Egg | **ไข่สิ่งมีชีวิต** | The wish machine's canonical name; also the generic "creature egg" concept. Do not shorten to `ไข่สัตว์`. |
| Style Capsule | **แคปซูลแฟชั่น** | Fixed. `Style` as a category in gacha context = `แฟชั่น`; an individual cosmetic = `ลุค` (see below). |
| Habitat Capsule | **แคปซูลถิ่นอาศัย** | Fixed. |
| Memory Album | **อัลบั้มความทรงจำ** | The journal's biography/memory-keepsake album. Do not call it `อัลบั้มภาพถ่าย` (that is the snapshot album). |
| Snapshot album | **อัลบั้มภาพถ่าย** | The rendered-scene picture album inside the Journal. |
| Snapshot | **ภาพถ่าย** | A kept picture of the real garden. "Take a snapshot" → `เก็บภาพถ่าย` / `ถ่ายภาพ`; "Kept automatically" → `เก็บให้อัตโนมัติ`; "Kept by you" → `คุณเก็บเอง`; "Let go" (remove picture, text stays) → `ปล่อยภาพไป` or `ปล่อยไป` in compact button space; preserve the "memory text stays" idea in adjacent copy. |
| Keepsake | **ของที่ระลึก** | If the English catalogs use "keepsake" for memory-album items. Not `ของฝาก`. |
| Memory / memories | **ความทรงจำ** | A single memory entry = `ความทรงจำ` / `เรื่องราว`; "memory text stays" → `ข้อความความทรงจำยังอยู่`. |
| Incubator | **ตู้ฟักไข่** | Screen title and full form. Never `เครื่องฟัก` for the screen. Compact HUD aria may say `ตู้ฟักไข่` in full (aria can be longer than visible). |
| incubate / incubating | ฟัก / กำลังฟัก | "Shh… incubating" → `ชู่ว… กำลังฟักอยู่` / `จุ๊ ๆ … กำลังฟักอยู่`. Keep the hushed coziness. |
| hatch (verb) | ฟัก / ฟักออกมา / ฟักเป็นตัว | An egg hatches = `ไข่ฟัก`; a creature hatched = `มีตัวน้อยฟักออกจากไข่` or `เพื่อนใหม่ฟักออกมาแล้ว`. "Ready to hatch" → `พร้อมฟักแล้ว`. |
| Eggs (dock / panel) | **ไข่** | Dock label `ไข่`. "Eggs waiting to meet you" → `ไข่ที่รอจะได้พบคุณ`; friendly, not clinical. |
| Critters | **ตัวน้อย** | Collection tab: `ตัวน้อย`. In prose `เหล่าตัวน้อย` / `เจ้าตัวน้อย`. Avoid `สัตว์ประหลาด`, `คริตเตอร์`. |
| Critter colours (shop) | สีของตัวน้อย | |
| Friends / friend | **เพื่อน / เพื่อนตัวน้อย** | Bond heading `เพื่อน`; warm copy `เพื่อนตัวน้อย`, `เพื่อนใหม่`. "Your friends" → `เพื่อน ๆ ของคุณ` or `เหล่าตัวน้อยของคุณ`. |
| Creature(s) | **สิ่งมีชีวิต** (canonical/formal) · **เพื่อนตัวน้อย / เจ้าตัวน้อย / ตัวน้อย** (warm UI) | Use `สิ่งมีชีวิต` where the term is taxonomic/canonical (`Creature Egg`, `Creature variants`, capacity counts that say "Creatures: 3/6" may read naturally as `เพื่อนตัวน้อย` or `สิ่งมีชีวิต`; pick what the catalog context needs and record it). Never `สัตว์` for the player's friends, never `ปีศาจ`, never `ครีเจอร์`. |
| Friend (bond list item) | เพื่อน / เพื่อนตัวน้อย | |
| Shop | **ร้านค้า** | Dock label `ร้านค้า`; in running copy `ร้านค้า`, or `ร้าน` only if space is tight and the context is clear. |
| Home (dock / living diorama) | **บ้าน** | Dock label `บ้าน`. The living diorama itself is `ไดโอรามา` / `โลกน้อย` / `สวนน้อย` as the sentence needs. |
| Settings | **ตั้งค่า** | |
| Collection tabs | Critters = **ตัวน้อย** · Journal = **บันทึก** | Short tab labels. |
| Journal | **สมุดบันทึก** (full) · **บันทึก** (tab/dock) | The reading-and-keepsake page. Do not translate as `วารสาร` or `สมุดรายวัน`. |
| Bond | **ความผูกพัน** | Between player and one creature. `bond points` = `คะแนนความผูกพัน`; `bond level` = `ระดับความผูกพัน`. Never `พันธะ`, `โบนด์`. |
| Friendship (between two creatures) | **มิตรภาพ** | Pair bond; "friend-to-friend company" = `การได้อยู่เป็นเพื่อนกัน`. `friend pair` = `คู่เพื่อน`. |
| Bond levels | Just met = **เพิ่งรู้จัก** · Friends = **เพื่อน** · Close friends = **เพื่อนสนิท** · Best buddies = **เพื่อนซี้** | Player↔creature levels from the trial profile. Keep exactly these four labels. "A bond grew into best buddies." → `ความผูกพันค่อย ๆ เติบโตจนเป็นเพื่อนซี้`. |
| Friendship levels (creature↔creature) | New friends = **เพื่อนใหม่** · Good friends = **เพื่อนรู้ใจ** · Inseparable = **แยกกันไม่ออก** | Pair levels; deliberately distinct from the player bond labels. |
| Milestones | **หมุดหมาย** | Journal's one-time achievements, warm and non-competitive. Avoid `ไมล์สโตน`, `เป้าหมาย`. |
| achievement (generic) | **ความสำเร็จ** | If an English key says "achievement" generically, `ความสำเร็จ`; the Journal section titled "Milestones" is always `หมุดหมาย`. |
| Habitat blueprints | **พิมพ์เขียวถิ่นอาศัย** | A blueprint is a discovery kept in the journal, not a second tile set: `พิมพ์เขียวคือการค้นพบที่บันทึกไว้ในสมุดบันทึก ไม่ใช่แผ่นพื้นชุดที่สอง`. |
| blueprint | **พิมพ์เขียว** | `discover` = `ค้นพบ`; `discovered` = `ค้นพบแล้ว`; `… blueprint` badge = `พิมพ์เขียว…` as natural. |
| Blueprint discovery | การค้นพบพิมพ์เขียว | |
| Look (a cosmetic style / skin) | **ลุค** | "A new look" → `ลุคใหม่`; "a look for your friends" → `ลุคใหม่ให้เพื่อน ๆ`; "wear" → `ใส่` / `สวม`. |
| Style(s) (cosmetic, owned styles) | **ลุคแฟชั่น** (full) · **ลุค** (in running copy) | "No styles yet" → `ยังไม่มีลุคแฟชั่นเลย`; "Owned styles" → `ลุคแฟชั่นที่มี`; "Style Capsule" stays `แคปซูลแฟชั่น`. |
| Native looks | **ลุคดั้งเดิม** | The looks each creature is born with, shown in Collection; contrast with owned `ลุคแฟชั่น`. "Native look" fallback → `ลุคดั้งเดิม`. |
| Looks found | **ลุคที่ค้นพบ** | `Looks found · 3 of 8` → `ลุคที่ค้นพบ · 3 จาก 8`. |
| Tiles | **แผ่นพื้น** | Ground tiles. Classifier `แผ่น`; "18 tiles" → `18 แผ่น`. Avoid `กระเบื้อง` (ceramic tiles), `ไทล์`. |
| Tile (one unit) | แผ่นพื้น | `place` = `วาง`; `pick up` = `เก็บขึ้น` / `เก็บกลับ`; `placed` = `วางแล้ว`; `free` (cell) = `ว่าง`. |
| Decorations / decor | **ของตกแต่ง** | Objects placed in the world. `Decoration` fallback = `ของตกแต่ง`. In prose can shorten to `ของแต่ง` only if a tab/chip is too narrow; prefer full form. |
| Looks (Habitat tab: built-in decoration looks) | **ลุคของแต่ง** (tab) · **ลุคของตกแต่งในตัว** (heading) | Distinct from Collection's creature looks. `Built-in decoration looks` → `ลุคของตกแต่งในตัว`; the Habitat tab "Looks" → `ลุคของแต่ง`. |
| Object looks (shop section) | ลุคของตกแต่ง | |
| Themes | **ธีม** | `Habitat themes` → `ธีมถิ่นอาศัย`; `Pick a theme` → `เลือกธีม`. |
| World capacity | **ความจุโลก** | "World capacity" section = `ความจุโลก`; `Expand your world` = `ขยายโลกของคุณ`. |
| Awake | **ตื่นอยู่** (state) · **ตื่น** (short) | "Awake and earning dew" → `ตื่นอยู่และเก็บน้ำค้าง`; "Awake" state chip → `ตื่นอยู่`; "awake friends" → `เพื่อนที่ตื่นอยู่`. |
| Resting | **พักผ่อนอยู่** / **กำลังพักผ่อน** (state chip `พักอยู่`) | "Resting in the collection" → `พักผ่อนอยู่ในคอลเลกชัน`; "let X rest" → `ให้ X พักผ่อน`; "wake them" → `ปลุกให้ตื่น`. |
| Awake spot | **ช่องเพื่อนตื่น** | Coined, transparent term for a slot that lets one friend be awake; `You own 4 awake spots.` → `คุณมีช่องเพื่อนตื่น 4 ช่อง`. Keep the numeral and clarify with `เพื่อน` if a line reads oddly. |
| plot | **แปลง** | Garden plot (3×3 = 9 tiles). `finishes a plot` → `ทำให้แปลงหนึ่งครบ`; `completed plot` → `แปลงที่ครบแล้ว`; `tiles per plot` → `แผ่นพื้นต่อแปลง`. |
| capacity / slots | ความจุ / ช่อง | `slots` (awake) = `ช่อง`; `incubator slots` = `ช่องตู้ฟักไข่` (or `ตู้ฟักไข่` capacity phrasing). |
| inventory | **คลัง** | "In your inventory" → `อยู่ในคลัง`; "inventory count" → `จำนวนในคลัง`. Not `สินค้าคงคลัง` (warehouse feel). |
| Owned | **มีแล้ว** / ที่ครอบครองอยู่ | Shop state `มีแล้ว`; "Already yours" → `มีอยู่แล้ว`. |
| Undiscovered | **ยังไม่พบ** | Filter chip `ยังไม่พบ`; undiscovered slot shows `???`. |
| New | **ใหม่** | Badge `ใหม่`; "new friend!" → `เพื่อนใหม่!`. |
| owned / kept copies | ตัวสำรอง / ชิ้นสำรอง / ลุคสำรอง | Match the noun: an egg or creature is `ตัว`, a tile/decoration is `ชิ้น`, a look is `ลุค`. "spare copy" → `ชิ้นสำรอง` / `ตัวสำรอง`; "duplicate" → `ของซ้ำ` / `ตัวซ้ำ` / `ลุคซ้ำ` as fits. `ui.shop.capsuleReward.spareKept` = `เก็บของสำรองไว้แล้ว`. |
| exchange / recycle (gacha spare → Stardust) | **แลกเป็นฝุ่นดาว** / **แลกคืนเป็นฝุ่นดาว** | Readable, gentle, honest. "Already yours — returned 8 Stardust." → `มีอยู่แล้ว — คืนเป็น 8 ฝุ่นดาวให้แล้ว`; "Recycle it for Stardust" → `แลกเป็นฝุ่นดาว`; `ui.wishes.outcome.spareKept` → `ของสำรองหนึ่งชิ้น — จะเก็บไว้ วางไว้ หรือแลกเป็นฝุ่นดาวก็ได้`. Avoid `ทิ้ง`, `ขยะ`, `รีเคิล` as the main verb. |
| legacy duplicate exchange (`api.exchange`, `ui.common.exchangeDuplicate`) | **แลกของซ้ำ** (button) · **แลกของซ้ำเป็นหยาดน้ำค้างแล้ว** (toast) | This older duplicate control pays **dew**, not Stardust; toast names the currency. Button copy is deliberately short (`แลกของซ้ำ`) for small skin/tile/decor cards and the profile hero — the full form `แลกของซ้ำเป็นหยาดน้ำค้าง` is the fallback if screenshots show room. |
| trade it for Stardust | แลกเป็นฝุ่นดาว | "trade" in this game is always a conversion into Stardust, never player-to-player trading. |
| pity counter | ตัวนับการันตี | If a key names it directly; in prose describe the guarantee naturally. |
| draw history | ประวัติการขอพร | |
| odds / chances | **โอกาส** | `Rarity odds` → `โอกาสตามระดับ` / `อัตราโอกาสตามระดับ`; `odds table` → `ตารางโอกาส`; `chances` → `โอกาส`. Do not use `เรต`. |
| rarity | **ระดับความหายาก** (full) · **ระดับ** (compact heading) | `Rarity` filter heading can be `ระดับ`; `rarity odds` = `โอกาสตามระดับ`; `by rarity` = `ตามระดับความหายาก`. |
| tier | **ระดับ** | `rarity tier` → `ระดับความหายาก`; `in that tier` → `ในระดับนั้น`. |
| roll (verb, capsule/egg) | **สุ่ม** | `rolls a rarity` → `สุ่มระดับความหายาก`; `rolled` → `สุ่มได้`. |
| duplicate | ตัวซ้ำ / ชิ้นซ้ำ / ลุคซ้ำ | See above. |
| reveal (hatch/capsule) | **เผยโฉม** / **เปิดเผย** | `hatch reveal` → `การเผยโฉมตอนฟัก`; "reveal" as moment = `ช่วงเผยโฉม`; avoid `เปิดตัว` if it sounds like marketing. |
| flourish | ประกายพิเศษ / ความสวยงามพิเศษ | Read the English sentence and translate its effect naturally; avoid literal `ฟลาวริช`. |

### 3.4 Time, rates and formatting (`format.json`, `resource.json`)

| Key / English | Thai (th-TH) | Notes |
|---|---|---|
| `format.duration.compact.seconds` `{seconds}s` | `{seconds} วิ` | Compact; spaced numeral + unit. |
| `format.duration.compact.minutes` `{minutes}m` | `{minutes} น.` | `น.` = นาที in compact clocks; never use `น.` for "นาฬิกา" here. |
| `format.duration.compact.hours_minutes` `{hours}h {minutes}m` | `{hours} ชม. {minutes} น.` | Keep the two-digit minutes exactly as passed. |
| `format.duration.long.seconds` | `{seconds} วินาที` | No plural selector. |
| `format.duration.long.minutes` | `{minutes} นาที` | |
| `format.duration.long.hours` | `{hours} ชั่วโมง` | |
| `format.duration.long.hours_minutes` | `{hours} ชั่วโมง {minutes} นาที` | Uses both params. |
| `format.duration.long.days` | `{days} วัน` | |
| `format.duration.long.days_hours` | `{days} วัน {hours} ชั่วโมง` | |
| `format.rate.per_minute` `+{rate}/min` | `+{rate}/นาที` | Compact pill; keep plus sign. |
| `format.relative.today` `Today, {time}` | `วันนี้ {time}` | `{time}` filled by Intl; keep one space. |
| `format.relative.yesterday` `Yesterday, {time}` | `เมื่อวาน {time}` | Compact; mirrors journal `journalWhen`. |
| `format.*` generic "today" noun | วันนี้ | `Yesterday` = `เมื่อวาน`; `Tomorrow` = `พรุ่งนี้`; `Now` = `ตอนนี้`; `Just now` = `เมื่อสักครู่`. |
| `resource.dew.name` `Dewdrop` | `หยาดน้ำค้าง` | |
| `resource.dew.plural` `Dewdrops` | `หยาดน้ำค้าง` | Same form in Thai. |
| `resource.dew.amount` `{amount} dew` | `{amount} หยาดน้ำค้าง` | |
| `resource.stardust.name` `Stardust` | `ฝุ่นดาว` | |
| `resource.stardust.amount` `{amount} Stardust` | `{amount} ฝุ่นดาว` | |
| `resource.ticket.name` `Wish ticket` | `ตั๋วขอพร` | |
| `resource.ticket.plural` `Wish tickets` | `ตั๋วขอพร` | |
| `resource.ticket.amount` `{amount, plural, …}` | `{amount} ตั๋วขอพร` | No plural selector; uses `{amount}`. |
| `resource.wish.name` `Wish` | `คำขอพร` | |
| `resource.wish.plural` `Wishes` | `คำขอพร` | |

### 3.5 Onboarding, hatching and naming

| English | Thai (th-TH) | Notes |
|---|---|---|
| Welcome / welcome back | ยินดีต้อนรับ / ยินดีต้อนรับกลับมา | "Welcome back!" → `ยินดีต้อนรับกลับมานะ` in narration; keep the warmth. |
| A tiny world in your corner | โลกใบน้อยตรงมุมจอของคุณ | Onboarding title register. |
| What's new / What's happening | มีอะไรใหม่ / กำลังเกิดอะไรขึ้น | |
| Say hello | ไปทักทาย / ทักทายกันหน่อย | Hatch reveal primary button: `ไปทักทาย` or `สวัสดีเจ้าตัวน้อย`; keep consistent per key. |
| Name your new friend | ตั้งชื่อเพื่อนใหม่ของคุณ | Friendly, invitational. |
| little one (fallback name) | ตัวน้อย | Used only when the player leaves a name empty. |
| first of its look | ลุคแรกที่ได้พบ | "· first of its look" → `· ลุคแรกที่ได้พบ` (first time this look is owned). |
| New friend! | เพื่อนใหม่! | Ribbon on first-of-kind hatch. |
| Shh… | ชู่ว… / จุ๊ ๆ … | Gentle hush; never `เงียบ!`. |
| Egg ready / Ready! | ไข่พร้อมฟักแล้ว / พร้อมแล้ว! | Compact pill `พร้อมแล้ว!`; full `พร้อมฟักแล้ว`. |
| Dew well spent | ใช้หยาดน้ำค้างคุ้มค่าจริง ๆ | Playful, no pressure. |

### 3.6 Journal, friendship and events (trial-profile vocabulary, to confirm against catalogs)

| English | Thai (th-TH) | Notes |
|---|---|---|
| Journal entries / story | เรื่องราวในสมุดบันทึก / บันทึก | "the memory stays in your story" → `ความทรงจำยังอยู่ในเรื่องราวของคุณ`. |
| Favourite (journal entry) | รายการโปรด | `favorites` = `รายการโปรด`; "favourite" as verb `ติดดาว` / `ชื่นชอบ` per key. |
| moment / little moment | ช่วงเวลาน้อย ๆ / โมเมนต์เล็ก ๆ | Prefer `ช่วงเวลาน้อย ๆ` in warm copy; `ความทรงจำ` for entries. |
| hatch memory | ความทรงจำวันฟัก | |
| offline report | รายงานตอนไม่อยู่ | "Welcome back! Your critters made 42 dew while you were away." → `ยินดีต้อนรับกลับมา! ระหว่างที่คุณไม่อยู่ เหล่าตัวน้อยช่วยกันเก็บหยาดน้ำค้างไว้ 42 หยด` — gentle, no guilt, no "you were gone so long". |
| celebration / hosted celebration | **งานฉลอง** / งานฉลองที่คุณจัดให้ | `host a celebration` = `จัดงานฉลอง`; `hosted` = `จัดแล้ว`; "Let's celebrate" → `มาฉลองกันเถอะ`. |
| host / guest | เจ้าภาพ / แขก | "Everyone brings sparkle" → `ทุกคนพาประกายมาฝาก`. |
| event / garden visit | **เหตุการณ์** / **แขกแวะมาเยี่ยมสวน** | Spontaneous weather/visitor events are `เหตุการณ์ในสวน` or `แขกมาเยือน`; a "visit" by weather or visitor = `การมาเยือน`; "visitors welcome" → `ยินดีต้อนรับแขก`. Avoid `อีเวนต์` in warm copy. |
| gift | ของขวัญ / ของฝาก | Weather events gift minutes: `giftMinutes`; "gift" = `ของขวัญ`. |
| garden | **สวน / สวนน้อย** | The player's diorama; `the garden` = `สวน` / `สวนน้อย`; never `สวนสาธารณะ` (that is the Park habitat). |
| world | **โลก / โลกน้อย** | `your world` = `โลกของคุณ` / `โลกน้อยของคุณ`. |
| friend-to-friend / kept each other company | อยู่เป็นเพื่อนกัน / เป็นเพื่อนกัน | "{a} and {b} sat down together for the first time." → `{a} กับ {b} นั่งเล่นด้วยกันเป็นครั้งแรก`; "{a} and {b} have kept each other company {n} times." → `{a} กับ {b} อยู่เป็นเพื่อนกันมาแล้ว {n} ครั้ง`. |
| talent (creature) | ความถนัด | Gardener = `ชาวสวน`, Explorer = `นักสำรวจ`, Water Lover = `คนรักสายน้ำ`, etc. — confirm against the personality catalog and keep the talent labels consistent with character dialogue. |
| traits / likes / quirks | นิสัย / ชอบ / ความน่ารักแปลก ๆ | "quirks" = `ความน่ารักแปลก ๆ` or `มุกน่ารัก ๆ`; don't use `ความผิดปกติ` (medical). |
| personality | บุคลิก / นิสัย | `personality` = `นิสัย` or `บุคลิก`; pick per key and stay consistent. |

**Celebration `{names}` — resolved during the pass.** `celebration.*.line` now receives the raw guest names as a list param; `localizeMessageParams` → `joinLocalizedNames()` in `src/i18n/content.ts` joins them at render time. Thai joins a pair with `กับ` (`Pip กับ Fern`) and three or more as `A, B และ C` (`Pip, Fern และ Bramble`); one guest passes through unchanged; player-entered Thai or mixed-script names pass verbatim (e.g. `เจ้าตัวน้อย, Mochi และ โมจิ`); English keeps the exact legacy `joinNames()` shape. The Thai `{names} …` templates were left untouched and read correctly (e.g. `Pip กับ Fern นั่งปิกนิกกันเล็ก ๆ ในสวน`). Covered by Thai rendering tests in `tests/journalMessages.test.ts` (20/20 passed on re-run); see `THAI_REVIEW.md` §7.4. `journal.message.offline` is separate: it passes raw `{a}`, `{b}`, `{c}` and the Thai message joins them itself with `กับ` / `และ`.

### 3.7 Wishes / gacha copy (trial-profile vocabulary)

| English | Thai (th-TH) | Notes |
|---|---|---|
| Creature Egg (machine) | ไข่สิ่งมีชีวิต | `เครื่องไข่สิ่งมีชีวิต` when "machine" is explicit; "Wish on the Creature Egg machine" → `ลองขอพรจากเครื่องไข่สิ่งมีชีวิตดูสิ`. |
| Habitat Capsule (machine) | แคปซูลถิ่นอาศัย | |
| Style Capsule (machine) | แคปซูลแฟชั่น | |
| machine | เครื่อง | `เครื่องไข่สิ่งมีชีวิต`, `เครื่องแคปซูล…`; avoid `ตู้กด` (capsule-toy vending feel) unless the English says vending machine. |
| mystery egg | ไข่ปริศนา | |
| A look for your friends. Once you own it, every friend it fits can wear it. | `ลุคใหม่สำหรับเพื่อน ๆ ของคุณ พอเป็นเจ้าของแล้ว เพื่อนทุกตัวที่ใส่ลุคนี้ได้ก็สวมได้เลย` | Style Capsule blurb; warm, clear about shared ownership. |
| spare copy / spare egg | ตัวสำรอง / ไข่สำรอง | "Duplicates stay as eggs you can hatch or trade for Stardust." → `ถ้าซ้ำจะยังเป็นไข่ที่เก็บไว้ ฟักเป็นเพื่อนใหม่หรือแลกเป็นฝุ่นดาวก็ได้`. |
| keep it, place it, or recycle it for Stardust | `เก็บไว้ วางไว้ หรือแลกเป็นฝุ่นดาวก็ได้` | Keep the three choices parallel and clear. |
| New to your collection. | `ของใหม่ในคอลเลกชันของคุณ` | Not "new to collection" calque. |
| A new friend is incubating. | `เพื่อนตัวน้อยใหม่กำลังฟักอยู่ในไข่` | |
| guarantee landed | `การันตีทำงานแล้ว` | "Legendary-or-better guarantee landed." → `การันตีระดับตำนานขึ้นไปทำงานแล้ว`. |
| capsule-style duplicate | `คุณมีลุคนี้อยู่แล้ว ได้รับ +{amount}` (`ui.shop.capsuleReward.styleDuplicate`) | `{amount}` is passed a localized dew string on this capsule-reveal path (`N หยาดน้ำค้าง`); the sentence is resource-neutral and keeps the `+` sign and `{amount}` verbatim. Gacha `ui.wishes.outcome.recycled` instead receives `N ฝุ่นดาว`: `มีอยู่แล้ว — คืนเป็น {amount} ให้แล้ว`. Never hard-code the currency in a key that receives `{amount}`. |
| draw outcome | ผลการขอพร | |
| Odds are visible / shown before purchase | `ดูโอกาสได้ก่อนตัดสินใจ` / `แสดงโอกาสให้เห็นก่อนซื้อ` | Calm, transparent, never "hurry". |

### 3.8 Settings, graphics and performance (provisional — confirm against `ui-settings` catalog)

These are the agreed Thai names for the settings screens; the final forms will be reconciled with the ui-engineer's catalog before `THAI_REVIEW.md` is signed off.

| English | Thai (th-TH) | Notes |
|---|---|---|
| Settings | ตั้งค่า | |
| Graphics & Performance | กราฟิกและประสิทธิภาพ | Page title. |
| Graphics | กราฟิก | Settings tab. |
| Frame rate | เฟรมเรต | Settings tab; keep the established loanword. |
| Window | หน้าต่าง | Settings tab. |
| Quality preset: Eco | **ประหยัดไฟ** | Graphics preset; short, friendly, describes the benefit. |
| Quality preset: Balanced | **สมดุล** | |
| Quality preset: Beautiful | **สวยงาม** | |
| Quality preset: Performance | **แรงเต็มที่** | Final choice; used in the preset rows, preset summaries, Restore Defaults copy and toast. A friendly counterpart to the heading `ประสิทธิภาพ`; do not switch to `เต็มประสิทธิภาพ` mid-catalog. |
| Custom (preset indicator) | กำหนดเอง | |
| Graphics quality: Low / Medium / High | **ต่ำ / กลาง / สูง** | Keep the three nouns consistent with the preset descriptions. |
| Adaptive Graphics | **กราฟิกปรับอัตโนมัติ** | On/Off = `เปิด` / `ปิด`. The compact technical fact `eased by Adaptive` is rendered `ผ่อนลงโดย Adaptive` (the short Latin label is kept there deliberately, matching the English); the full accessible status spells it out as `ผ่อนลงด้วยกราฟิกปรับอัตโนมัติ`. |
| On / Off | เปิด / ปิด | |
| Frame limit / cap | ขีดจำกัดเฟรม | `Cap at 60 frames per second` → `จำกัดที่ 60 เฟรมต่อวินาที`; `FPS` stays Latin. |
| Focused | **กำลังใช้งาน** (state) · **ขณะใช้งาน** (modifier) | `Focused · 60 FPS limit` → `กำลังใช้งาน · ขีดจำกัด 60 FPS`; `Focused frame limit` → `ขีดจำกัดเฟรมขณะใช้งาน`. Do not use `โฟกัส` for the player-facing state. |
| Unfocused | **ไม่ได้ใช้งาน** (state) · **ขณะไม่ได้ใช้งาน** (modifier) | `Unfocused · 30 FPS` state → `ไม่ได้ใช้งาน · 30 FPS`; `Unfocused frame limit` → `ขีดจำกัดเฟรมขณะไม่ได้ใช้งาน`. |
| Hidden — rendering paused | ซ่อนอยู่ — หยุดวาดภาพไว้ชั่วคราว | Calm, not "stopped/crashed". |
| Constant / Adaptive (background behaviour) | **คงที่ / ปรับตาม** | Section title `Background behaviour` → `การทำงานเบื้องหลัง`; `adaptive background` in preset summaries → `พื้นหลังแบบปรับตาม`. `Adaptive` here is **not** `อัตโนมัติ` — that word is reserved for `Adaptive Graphics` = `กราฟิกปรับอัตโนมัติ`. |
| Restore Defaults | คืนค่าเริ่มต้น | |
| Sound | เสียง | Sound on/off `เปิด` / `ปิด`; `Sound effects` → `เสียงประกอบ`; `Music` → `เพลง`. |
| Click-through | ทะลุคลิก | `Smart / Always / Never` → `อัจฉริยะ / ตลอดเวลา / ไม่ทะลุเลย`; `Smart (only the diorama is clickable)` → `อัจฉริยะ (คลิกได้เฉพาะไดโอรามา)`; `Always (look, don’t touch)` → `ตลอดเวลา (ชมได้ แตะไม่ได้)`. |
| Always on top | อยู่บนสุดเสมอ | |
| Window presets: Mini / Standard / Max | **มินิ / มาตรฐาน / แม็กซ์** | Final names, used in the window controls, tray, settings chips and the step-down notices. Size line `shell.window.preset_with_size` = `{label} ({width} × {height})` → `มินิ (480 × 460)`; this pure placeholder template is intentionally identical to English and is asserted by `tests/shellLocalization.test.ts` — do not replace the parentheses with a dot. |
| Language | ภาษา | Native names `ภาษาไทย` / `English` are never translated. |
| GPU / CPU / FPS / ms | GPU / CPU / FPS / ms | Keep Latin technical units; space before Thai nouns (`GPU 8 ms`, `60 FPS`). |
| Other reconciled settings terms | การแสดงผล (Presentation) · ไดโอรามา / เพื่อนคู่ใจ (Diorama / Companion views) · กล้อง (Camera) · ย่อให้เห็นทั้งโลก (Fit world) · คืนมุมมองเริ่มต้น (Reset view) · ภาพถ่ายอัตโนมัติ (Automatic snapshots) · เริ่มต้นใหม่อีกครั้ง / รีเซ็ตความคืบหน้า (A fresh start / Reset progress) · ภาษา (Language) | Do not invent features that are not in the catalog. The dynamic option aria is `{name}: {label}{disabled, select, yes { (ไม่ได้ใช้กับนโยบายพื้นหลังนี้)} other {}}`. |

### 3.9 Error, empty, loading and reassurance copy

| English intent | Thai (th-TH) | Notes |
|---|---|---|
| Something went wrong / Try again | มีบางอย่างผิดพลาดนิดหน่อย / ลองใหม่อีกครั้ง | Never blunt `ผิดพลาด` alone; "นิดหน่อย" keeps calm while staying honest. |
| Try again | ลองอีกครั้ง | Button. |
| Cancel / Close / Back / Done / Save / Continue | ยกเลิก / ปิด / ย้อนกลับ / เสร็จสิ้น / บันทึก / ต่อไป | Keep button labels short; `Done` → `เรียบร้อย` when it is a soft completion, `เสร็จสิ้น` if formal. Confirm per key. |
| Loading / Just a moment | กำลังโหลด… / สักครู่นะ | Cozy, never `กรุณารอ`. |
| Nothing here yet | ยังไม่มีอะไรตรงนี้เลย | Warm empty states; follow with what will appear and one gentle suggestion. |
| No friends yet | ยังไม่มีเพื่อนเลย | "Hatch an egg and your first friend will be right here." → `ฟักไข่สักฟอง แล้วเพื่อนคนแรกของคุณจะมาอยู่ตรงนี้เอง`. |
| The world is still here / kept safe | โลกน้อยยังอยู่ตรงนี้ / เก็บไว้ให้อย่างปลอดภัย | Reassurance copy; never blame the player for lost data. |
| Not enough dew | หยาดน้ำค้างอีกนิดเดียว — อีก {missing} ก็พอ | "A little more dew — 12 to go." → `หยาดน้ำค้างอีกนิดเดียว — อีก 12 ก็พอ`. Gentle, no pressure, price pill is the only disabled state. |
| locked (shop row) | ยังไม่เปิด / ยังไม่วางขาย | Use the catalog's honest reason; warm, not `ถูกห้าม`. |
| something cosy is on its way (generic fallback feel) | มีอะไรอบอุ่นกำลังจะมาถึงนะ | Only if a catalog key asks for a generic fallback sentence. |

### 3.10 Technical terms that stay Latin

`FPS` · `GPU` · `CPU` · `ms` · `px` · `AI` (only inside the skin name `แสงแรกของ AI`) · `Adaptive` in the compact `eased by Adaptive` fact only (see §3.8) · `Studio` (the production tool's name, tray item only) · `Ctrl` (key name) · `PB_USER_DATA` (environment variable named in the isolated-profile error dialog) · `preload` / `renderer` (technical labels inside startup diagnostics) · `ambient occlusion` (explained inside the High-quality paragraph) · `Eco`/`Balanced`/`Beautiful`/`Performance` only as preset ids in code-facing/debug strings, never as the player-facing Thai preset names · `DIORAMATES` · canonical creature names · the language endonyms `ภาษาไทย` and `English`.

### 3.11 Views, legend and companion terms (reconciled with `ui-*`)

| English | Thai (th-TH) | Notes / where |
|---|---|---|
| Presentation | **การแสดงผล** | Settings → Presentation section (`การแสดงผล`). |
| Diorama (view) | **ไดโอรามา** | Presentation option and tray View; the full-garden button in Companion is `สวนเต็ม ๆ`. |
| Companion (view) | **เพื่อนคู่ใจ** | `ui.hud.companion.kicker`, settings Presentation label. Tray View `มุมอบอุ่น` is the separate camera framing, not Companion mode. Full garden = `สวนเต็ม ๆ`, quiet garden = `สวนเงียบ ๆ`, `hatch a friend to meet your companion` → `ฟักไข่สักฟอง แล้วคุณจะได้พบเพื่อนคู่ใจ`. |
| Camera controls | กล้อง · ซูมเข้า / ซูมออก · ย่อให้เห็นทั้งโลก · โฟกัสที่ถิ่นอาศัย · คืนกล้องกลับมาที่สวน · ติดตามเพื่อนตัวน้อย · หยุดติดตาม (อยู่ที่มุมมองนี้ต่อ) | `Following — click to stop and stay here` → `กำลังติดตามอยู่ — คลิกเพื่อหยุดแล้วอยู่มุมนี้ต่อ`. |
| Profile / rename / focus / follow / rest / wake | โปรไฟล์ · เปลี่ยนชื่อ {name} · โฟกัส · ติดตาม · ให้พักผ่อน · ปลุกให้ตื่น | Buttons in the Collection friend profile; `Awake · beyond your spots` → `ตื่นอยู่ · เกินช่องเพื่อนตื่นที่มี`. |
| Looks (Collection, skins) | ลุค · ลุคแฟชั่น · ลุคดั้งเดิม | `Owned styles` = `ลุคแฟชั่นที่มี`; `Native looks` / `Native look` / `Original look` = `ลุคดั้งเดิม`; `A new look` = `ลุคใหม่`; `worn by` = `ตอนนี้ {names} ใส่อยู่`; `ready to share` = `พร้อมให้เพื่อน ๆ ใส่แล้ว`. |
| Looks (Habitat tab, built-in decor restyles) | ลุคของแต่ง (tab) · ลุคของตกแต่งในตัว (heading) · ลุคของตกแต่ง (shop section) | Keep the two senses of "looks" distinct: creature fashion vs decoration restyle. |
| Tile group summaries | วางไว้ครบแล้ว · อยู่ในคลังของคุณ · วางแล้ว {placed} แผ่น · ในคลัง {inventory} แผ่น | `All placed` / `In your inventory` / `{placed} placed · {inventory} in inventory`. |
| Decor place | วางอยู่ที่ {place} · บ้านในโลกของคุณ (`home in your world`) · อยู่ในคลัง · อยู่ในคลังของคุณ รอไปอยู่ที่โปรดสักแห่ง | `decor.home` reads after `placedAt`: `วางอยู่ที่บ้านในโลกของคุณ`. |
| Plot / awake-spot summary | `เพื่อนตัวน้อย: ตื่นอยู่ {awake}/{usable} ตัว · วางแผ่นพื้นแล้ว {placed} แผ่น` | Headline of the plots card; a single `{placed}` count in Thai (no plural branch). |
| Companion status line | `{rarity}{bond, select, none {} other { · {bond}}}{earning, select, yes { · {rate}} other { · พักผ่อนอยู่}}` | Mirrors the two English selects; `bond`/`earning` are the select params, so the branches must stay. |
| Loves … | `ชอบ{loves}` (`ui.common.loves`) | `dialogue.liking.*` values are deliberately short activity/verb phrases that follow `ชอบ`: `จิบน้ำที่สระ`, `เล่นน้ำในสระ`, `ดมดอกไม้`, `นั่งดูดาว`, `ดูผีเสื้อ`, `วิ่งไล่หางตัวเอง`, `งีบหลับ`, `พักผ่อนใต้ร่มไม้`, `ออกสำรวจ`, `เล่นใบไม้ร่วง`, `นั่งดูสายฝน`, `เล่นน้ำในแอ่งน้ำ`, `วันหิมะ`. Multiple loves are joined with `, ` by the UI: `ชอบจิบน้ำที่สระ, เล่นน้ำในสระ`. |
| Emote / greeting | `…งืด ๆ!` · `เจี๊ยบ ๆ!` · `*ดุ๊กดิ๊กดีใจ*` · `หืม! กลิ่นใหม่นี่นา!` · `หยาดน้ำค้างเหรอ? ของเราหรือเปล่า?` · `โอ๊ะ! สวัสดี สวัสดี!` | `ui.reveal.emote.0–5`; all contain Thai letters. Greeting even `{name}… {name} {emote}`; odd `{name}เอ๊ย! {emote}` (the Thai vocative `เอ๊ย` replaces the English period/exclamation pattern and keeps the template distinct from English). Fallback name `little one` → `ตัวน้อย`. |

**Not kept Latin in Thai player copy (unless English keeps them as names):** `Dewdrop`, `Stardust`, `Wish ticket`, `Incubator`, `Collection`, `Habitat`, `Journal`, `Memory Album`, `Milestones`, `blueprint`, `Bond`, `Style Capsule` (use `แคปซูลแฟชั่น`), `Habitat Capsule` (`แคปซูลถิ่นอาศัย`), `Creature Egg` (`ไข่สิ่งมีชีวิต`), `snapshot album`, `Critters`, `Friends`, `Shop` (use `ร้านค้า`).

---

## 4. Canonical content names

These are the Thai names for the game's own nouns. Keep them identical in every catalog and across
content, UI and dialogue. Where a catalog's English label differs from the canonical English label,
translate the catalog's label but keep the same Thai identity. Names are proper nouns: do not add
classifiers inside the name, do not quote them, do not inflect them.

### 4.1 Creature identities (never translated)

| Family | Thai usage | Canonical English name |
|---|---|---|
| Curlet | Curlet | Curlet — the Fiddlehead Dumpling; starter body, the Golden Creature. |
| Pipkin | Pipkin | long-eared meadow burrower. |
| Puddlim | Puddlim | round pond paddler. |
| Cinderpuff | Cinderpuff | small hearth imp. |
| Nimbus | Nimbus | cloud dweller. |
| Noctule | Noctule | night glider. |
| Grubbin | Grubbin | subterranean snuffler. |

Descriptors such as "long-eared meadow burrower" are translated naturally as descriptions; the name
in front of them always stays Latin. `Original Curlet` → `Curlet ต้นตำรับ`; for the other families
`Original Pipkin` etc. → `Pipkin ต้นตำรับ` — the name stays Latin and `ต้นตำรับ` carries "original".

### 4.2 Rarity hierarchy (exact, 5 tiers)

| Order | English key | Thai label | Use in sentences |
|---|---|---|---|
| 1 (most common) | `common` | **ทั่วไป** | `ระดับทั่วไป`; "common-or-better" → `ระดับทั่วไปขึ้นไป`. |
| 2 | `uncommon` | **ไม่ธรรมดา** | `ระดับไม่ธรรมดา`. |
| 3 | `rare` | **หายาก** | `ระดับหายาก`. |
| 4 | `epic` | **มหากาพย์** | `ระดับมหากาพย์`; "Epic or better" → `ระดับมหากาพย์ขึ้นไป`. |
| 5 (rarest) | `legendary` | **ระดับตำนาน** | Always include `ระดับ` when labelling the tier; in compounds `ระดับตำนานขึ้นไป`. Never shorten the label to `ตำนาน` (that means "legend", not the tier). |

Never use `ธรรมดา` for Common (it sounds dismissive of common friends), never `พบยาก` for Rare,
never `เอปิก`, `เลเจนด์`, `เรร์`, `คอมมอน`, `อันคอมมอน`.

### 4.3 Habitats (18)

| Id | English | Thai |
|---|---|---|
| `forest` | Forest | **ป่าร่มเงา** |
| `park` | Park | **สวนเมือง** |
| `tropical-island` | Tropical Island | **เกาะเขตร้อน** |
| `desert` | Desert | **ทะเลทราย** |
| `beach` | Beach | **หาดกรวด** |
| `graveyard` | Graveyard | **สุสานพระจันทร์** |
| `laboratory` | Laboratory | **ห้องทดลอง** |
| `dungeon` | Dungeon | **คุกใต้ดิน** |
| `jungle` | Jungle | **ป่าดงดิบ** |
| `golf` | Golf | **สนามกอล์ฟ** |
| `lava` | Lava | **ทุ่งลาวา** |
| `volcano` | Volcano | **ภูเขาไฟนิทรา** |
| `pirate-ship` | Pirate Ship | **เรือโจรสลัด** |
| `cave` | Cave | **ถ้ำผลึกแสง** |
| `winter` | Winter | **ทุ่งหิมะ** |
| `wild-west` | Wild West | **ไวลด์เวสต์** |
| `factory` | Factory | **โรงงานของเล่น** |
| `moon` | Moon | **ดวงจันทร์** |

Friends and copy refer to these as places: `ในป่าร่มเงา`, `ที่สวนเมือง`, `บนเกาะเขตร้อน`, `ที่ทุ่งลาวา`,
`บนดวงจันทร์`. "Forest" as the starter habitat is `ป่าร่มเงา`; the generic English "forest" in
descriptive prose (not the theme name) can be plain `ป่า` when the sentence reads more naturally.

### 4.4 Scenes (7)

| Id | English | Thai |
|---|---|---|
| `forest-glade` | Curlet's Secret Garden | **สวนลับของ Curlet** |
| `autumn-hollow` | Autumn Hollow | **หุบเหวใบไม้ร่วง** |
| `coral-lagoon` | Coral Lagoon | **ทะเลสาบปะการัง** |
| `frostveil-village` | Frostveil Village | **หมู่บ้านหมอกเหมันต์** |
| `moonbell-springs` | Moonbell Springs | **บ่อน้ำกระดิ่งจันทร์** |
| `sakura-retreat` | Sakura Retreat | **เรือนพักซากุระ** |
| `sunbloom-desert` | Sunbloom Desert | **ทะเลทรายดอกตะวัน** |

The generic word "glade" in descriptive prose is `ทุ่งโล่งกลางป่า` or `ลานโล่ง`; "the garden" (the
player's own) is `สวน` / `สวนน้อย`, never confused with `สวนลับของ Curlet`.

### 4.5 Eggs, capsules and rewards

| English | Thai | Notes |
|---|---|---|
| Meadow Egg | **ไข่ทุ่งหญ้า** | `meadow_egg`, 40 dew. |
| Gilded Egg | **ไข่เคลือบทอง** | `gilded_egg`, 120 dew. |
| Creature Egg | **ไข่สิ่งมีชีวิต** | Wish machine + generic. |
| Habitat Capsule | **แคปซูลถิ่นอาศัย** | `habitat`, 240 dew. |
| Style Capsule | **แคปซูลแฟชั่น** | `style`, 150 dew. |
| Extra meadow slab | แผ่นทุ่งหญ้าเพิ่ม | Tile unlock copy; `slab` = `แผ่น`. |
| Second pond | สระน้ำหลังที่สอง | If the tile unlock appears. |
| Path extension | ต่อทางเดิน | |

**Habitat capsule tile rewards (9)**

| Id | English | Thai |
|---|---|---|
| `forest_clearing` | Forest Clearing | **ทุ่งโล่งกลางป่า** |
| `forest_trail` | Forest Trail | **ทางเดินในป่า** |
| `forest_trail_end` | Trail End Nook | **มุมสงบปลายทาง** |
| `forest_trail_corner` | Trail Corner | **ทางเลี้ยวในป่า** |
| `park_lawn` | Open Park Lawn | **ลานหญ้าโปร่งในสวน** |
| `forest_pool` | Forest Pool | **สระน้ำกลางป่า** |
| `park_pond` | Model-Boat Pond | **สระเรือจำลอง** |
| `forest_trail_junction` | Trail Junction | **ทางแยกในป่า** |
| `park_junction` | Avenue Junction | **ทางแยกถนนต้นไม้** |

**Habitat capsule object rewards (9)**

| Id | English | Thai |
|---|---|---|
| `flower_white` | White Flower Patch | **แปลงดอกไม้ขาว** |
| `flower_yellow` | Yellow Flower Patch | **แปลงดอกไม้เหลือง** |
| `bush_blossom` | Blossoming Bush | **พุ่มไม้ผลิบาน** |
| `reed_bank` | Reed Bank | **กอต้นกก** |
| `lily_pink` | Pink Lily Pads | **ใบบัวสีชมพู** |
| `mossy_oak_log` | Mossy Oak Log | **ท่อนไม้โอ๊กคลุมมอส** |
| `sentinel_tree` | Sentinel Hybrid Tree | **ต้นไม้ลูกผสมยามเฝ้า** |
| `canopy_tree` | High-Canopy Hybrid Tree | **ต้นไม้ลูกผสมยอดสูง** |
| `landmark_tree` | Landmark Hybrid Tree | **ต้นไม้ลูกผสมกลางสวน** |

### 4.6 Native looks (family variants)

The natural born looks listed under Collection → `ลุคดั้งเดิม` (labels from
`content/creatures/families.json`). Names stay short, cosy and sayable. `Original X` → `X ต้นตำรับ`.

| Family | Code | English | Thai |
|---|---|---|---|
| Curlet | CUR-001 | Original Curlet | Curlet ต้นตำรับ |
| Curlet | CUR-002 | Beanlet | ถั่วน้อย |
| Curlet | CUR-003 | Berrybud | เบอร์รีน้อย |
| Curlet | CUR-004 | Cloverkin | โคลเวอร์น้อย |
| Curlet | CUR-005 | Bloomie | น้องบลูม |
| Curlet | CUR-006 | Frostbud | หน่อเหมันต์ |
| Curlet | CUR-007 | Sporelet | สปอร์น้อย |
| Curlet | CUR-008 | Amberhorn | เขาอำพัน |
| Curlet | CUR-009 | Moonpetal | กลีบจันทร์ |
| Curlet | CUR-010 | Aurorabloom | แสงเหนือบาน |
| Pipkin | PIP-001 | Pipkin | Pipkin |
| Pipkin | PIP-002 | Coco | โคโค่ |
| Pipkin | PIP-003 | Peachlop | พีชหูตก |
| Pipkin | PIP-004 | Mossbun | มอสบั้น |
| Pipkin | PIP-005 | Petalop | กลีบหูตก |
| Pipkin | PIP-006 | Snowdrop | หยดหิมะ |
| Pipkin | PIP-007 | Honeyhop | น้ำผึ้งเด้ง |
| Pipkin | PIP-008 | Dreamlop | ฝันหูตก |
| Pipkin | PIP-009 | Celestip | ปลายฟ้า |
| Puddlim | PUD-001 | Original Puddlim | Puddlim ต้นตำรับ |
| Puddlim | PUD-002 | Pebble | ก้อนกรวด |
| Puddlim | PUD-003 | Lilypad | ใบบัว |
| Puddlim | PUD-004 | Axolumi | แอ็กโซลูมิ |
| Puddlim | PUD-005 | Blue Lagoon | ทะเลสาบสีคราม |
| Puddlim | PUD-006 | Coralfin | ครีบปะการัง |
| Puddlim | PUD-007 | Jellydrop | เยลลี่หยด |
| Puddlim | PUD-008 | Tidehorn | เขาคลื่น |
| Puddlim | PUD-009 | Pearlescent | ประกายมุก |
| Cinderpuff | CIN-001 | Original Cinderpuff | Cinderpuff ต้นตำรับ |
| Cinderpuff | CIN-002 | Toastie | ขนมปังปิ้ง |
| Cinderpuff | CIN-003 | Sootkin | เขม่าน้อย |
| Cinderpuff | CIN-004 | Magmellow | แมกม่านุ่ม |
| Cinderpuff | CIN-005 | Sunflare | ประกายตะวัน |
| Cinderpuff | CIN-006 | Blue Ember | เถ้าสีฟ้า |
| Cinderpuff | CIN-007 | Obsidian | ออบซิเดียน |
| Cinderpuff | CIN-008 | Solstice | ตะวันอายัน |
| Nimbus | NIM-001 | Original Nimbus | Nimbus ต้นตำรับ |
| Nimbus | NIM-002 | Drizzle | ฝนพรำ |
| Nimbus | NIM-003 | Peachsky | ท้องฟ้าพีช |
| Nimbus | NIM-004 | Breezy | ลมโชย |
| Nimbus | NIM-005 | Thunderbun | ปุยฟ้าร้อง |
| Nimbus | NIM-006 | Haloft | รัศมีลอยฟ้า |
| Nimbus | NIM-007 | Rainbowisp | สายรุ้งพริ้ว |
| Nimbus | NIM-008 | Nebuloom | เนบิวลาพราว |
| Noctule | NOC-001 | Original Noctule | Noctule ต้นตำรับ |
| Noctule | NOC-002 | Duskie | เจ้าพลบ |
| Noctule | NOC-003 | Mochibat | ค้างคาวโมจิ |
| Noctule | NOC-004 | Mothkin | มอธน้อย |
| Noctule | NOC-005 | Vampuff | แวมไพร์ปุย |
| Noctule | NOC-006 | Echowing | ปีกเสียงก้อง |
| Noctule | NOC-007 | Eclipse | จันทรุปราคา |
| Noctule | NOC-008 | Nyxora | นิกโซรา |
| Grubbin | GRU-001 | Original Grubbin | Grubbin ต้นตำรับ |
| Grubbin | GRU-002 | Mudmunch | งั่มโคลน |
| Grubbin | GRU-003 | Truffle | เห็ดทรัฟเฟิล |
| Grubbin | GRU-004 | Fossilump | ฟอสซิลก้อน |
| Grubbin | GRU-005 | Geodekin | ชาวหินผลึก |
| Grubbin | GRU-006 | Terracotta | ดินเผา |
| Grubbin | GRU-007 | Jadeling | หยกน้อย |
| Grubbin | GRU-008 | Royal Amber | อำพันราชัน |

**Curlet colour-variant labels from `content/creatures/curlet.json`** (may appear in creature / economy
content catalogs beside the family native looks; keep these Thai names consistent if they do):

| English | Thai |
|---|---|
| Peach Cream | **พีชครีม** |
| Buttercup | **บัตเตอร์คัพ** |
| Lilac Dusk | **ไลแลคพลบค่ำ** |
| Mint Dew | **มิ้นต์น้ำค้าง** |
| Maple Ember | **เมเปิลประกายไฟ** |
| Sakura Pearl | **ซากุระมุก** |
| Midnight Starlit | **เที่ยงคืนแสงดาว** |
| Aurora Veil | **ม่านแสงเหนือ** |

### 4.7 Skins / Style Capsule looks (60)

The individual looks a Style Capsule can hold. In player copy these are `ลุค` / `ลุคแฟชั่น`; the
names below are short, evocative Thai names (not literal glosses) and stay fixed wherever the skin
appears. Family labels: everyday = `ชีวิตประจำวัน`, nature = `ธรรมชาติ`, food = `อาหาร`,
animals = `สัตว์`, occupations = `อาชีพ`, adventure = `ผจญภัย`, fantasy = `แฟนตาซี`,
ocean = `มหาสมุทร`, technology = `เทคโนโลยี`, festival = `เทศกาล`, celestial = `ท้องฟ้ายามค่ำ`,
mythical = `ตำนาน`.

| Skin id | English | Thai | Family |
|---|---|---|---|
| `morning-peach` | Morning Peach | **พีชยามเช้า** | everyday |
| `raincoat-stroll` | Raincoat Stroll | **เสื้อกันฝนชวนเดิน** | everyday |
| `hearth-cocoa` | Hearth Cocoa | **โกโก้ข้างเตาผิง** | everyday |
| `picnic-blanket` | Picnic Blanket | **ผ้าห่มปิกนิก** | everyday |
| `night-lantern` | Night Lantern | **โคมไฟค่ำคืน** | everyday |
| `mint-grove` | Mint Grove | **สวนมิ้นต์** | nature |
| `petal-drift` | Petal Drift | **กลีบดอกลอยลม** | nature |
| `fern-shadow` | Fern Shadow | **เงาเฟิร์น** | nature |
| `birch-whisper` | Birch Whisper | **เบิร์ชกระซิบ** | nature |
| `moss-stone` | Moss Stone | **หินมอส** | nature |
| `buttermilk-bun` | Buttermilk Bun | **ขนมปังเนยสด** | food |
| `berry-jam` | Berry Jam | **แยมเบอร์รี** | food |
| `honey-drip` | Honey Drip | **น้ำผึ้งเยิ้ม** | food |
| `matcha-swirl` | Matcha Swirl | **มัทฉะลายวน** | food |
| `sunset-sorbet` | Sunset Sorbet | **ซอร์เบต์ยามเย็น** | food |
| `hedge-nap` | Hedge Nap | **งีบในพุ่มไม้** | animals |
| `robins-egg` | Robin's Egg | **ไข่นกโรบิน** | animals |
| `fawn-dapple` | Fawn Dapple | **ลายจุดลูกกวาง** | animals |
| `owl-watch` | Owl Watch | **ยามเฝ้าของนกฮูก** | animals |
| `stag-king` | Stag King | **ราชากวาง** | animals |
| `gardener-apron` | Gardener's Apron | **ผ้ากันเปื้อนชาวสวน** | occupations |
| `baker-flour` | Baker's Flour | **นักอบเปื้อนแป้ง** | occupations |
| `librarian-ink` | Librarian Ink | **หมึกบรรณารักษ์** | occupations |
| `astronomer-coat` | Astronomer's Coat | **เสื้อคลุมนักดูดาว** | occupations |
| `harbor-keeper` | Harbor Keeper | **ผู้เฝ้าท่าเรือ** | occupations |
| `trailblazer` | Trailblazer | **นักบุกเบิก** | adventure |
| `compass-rose` | Compass Rose | **กุหลาบเข็มทิศ** | adventure |
| `maple-wanderer` | Maple Wanderer | **เมเปิลพเนจร** | adventure |
| `summit-frost` | Summit Frost | **เหมันต์ยอดเขา** | adventure |
| `expedition-crest` | Expedition Crest | **ตรานักสำรวจ** | adventure |
| `lilac-lantern` | Lilac Lantern | **โคมไลแลค** | fantasy |
| `mushroom-folk` | Mushroom Folk | **ชาวเห็ดน้อย** | fantasy |
| `gilded-spellbook` | Gilded Spellbook | **ตำราคาถาทองคำ** | fantasy |
| `pocket-dragon` | Pocket Dragon | **มังกรในกระเป๋า** | fantasy |
| `dream-forge` | Dream Forge | **โรงตีฝัน** | fantasy |
| `tidepool` | Tidepool | **แอ่งน้ำทะเล** | ocean |
| `pearl-diver` | Pearl Diver | **นักดำน้ำหามุก** | ocean |
| `coral-bloom` | Coral Bloom | **ปะการังบาน** | ocean |
| `abyss-glow` | Abyss Glow | **แสงใต้ทะเลลึก** | ocean |
| `leviathan-crest` | Leviathan Crest | **ตราเลวีอาธาน** | ocean |
| `copper-wiring` | Copper Wiring | **วงจรทองแดง** | technology |
| `circuit-bloom` | Circuit Bloom | **วงจรผลิบาน** | technology |
| `retro-robot` | Retro Robot | **หุ่นยนต์เรโทร** | technology |
| `hologram-shift` | Hologram Shift | **แสงโฮโลแกรม** | technology |
| `first-light-ai` | First Light AI | **แสงแรกของ AI** | technology |
| `confetti-pop` | Confetti Pop | **คอนเฟตตีปัง** | festival |
| `paper-lantern` | Paper Lantern | **โคมไฟกระดาษ** | festival |
| `fireworks-fall` | Fireworks Fall | **พลุโปรยปราย** | festival |
| `masquerade-vale` | Masquerade Vale | **หุบเขาหน้ากาก** | festival |
| `millennium-parade` | Millennium Parade | **ขบวนแห่สหัสวรรษ** | festival |
| `dawn-mist` | Dawn Mist | **หมอกรุ่งอรุณ** | celestial |
| `dusk-ember` | Dusk Ember | **เถ้าพลบค่ำ** | celestial |
| `comet-trail` | Comet Trail | **ทางดาวหาง** | celestial |
| `starlit-night` | Starlit Night | **ค่ำคืนแสงดาว** | celestial |
| `aurora-veil` | Aurora Veil | **ม่านแสงเหนือ** | celestial |
| `ember-sprite` | Ember Sprite | **ภูตน้อยสะเก็ดไฟ** | mythical |
| `frost-troll-lad` | Frost Troll Lad | **หนูโทรลล์เหมันต์** | mythical |
| `thunder-drum` | Thunder Drum | **กลองสายฟ้า** | mythical |
| `dragons-hoard` | Dragon's Hoard | **ขุมทรัพย์มังกร** | mythical |
| `star-weaver` | Star Weaver | **ผู้ถักทอดาว** | mythical |

---

## 5. Working agreements & change log

- **File parity:** every `locales/en-US/<file>.json` has a `locales/th-TH/<file>.json` with the identical key set **in the same order**. New English files are translated as soon as they appear and are stable; changed English files are re-synced.
- **No source edits:** Thai work touches only `locales/th-TH/**`, `docs/localization/GLOSSARY.md` and `docs/localization/THAI_REVIEW.md` (a Thai copy fixture under `tests/localizationThai.test.ts` only if the lead asks). English catalogs and code are never edited here.
- **Updating this glossary:** when a catalog introduces a term that is not here, add the English → Thai pair here in the same pass, then apply it everywhere. When a catalog contradicts a provisional term (notably settings/preset names, trial-profile wording, or content labels renamed by content-engineer), the catalog's settled wording wins and this glossary records the change below.
- **Reconciled with the 26 English catalogs as of the audit recorded in `THAI_REVIEW.md`:** §3.8 settings, preset and window names; §3.11 view/companion/legend terms; §4 canonical names (all English labels came through verbatim from `content/` and the trial profile, so the Thai names below were applied directly); `ui.common.loves` + `dialogue.liking.*` phrasing; resident-mode copy. The trial profile's prices/odds/wording are still trial-only product content, so any later English copy change must be re-synced here. Any key whose fit depends on rendering (Mini widths, wrapping, line height) is tracked in `THAI_REVIEW.md` for human/screenshot review; no rendered screenshot approval is claimed.

| Version | Date | Changes |
|---|---|---|
| v1 | 2026-12-18 | Initial glossary: core currency/wish/journal/habitat/collection terms; rarity hierarchy reconciled with `economy.json` and Bible 05/08; 18 habitats, 7 scenes, 60 native looks, 8 Curlet colour labels, 60 skins, eggs, capsules, 18 reward names; Thai voice, pronoun, spacing/typography, ICU and quality-anchor notes; provisional settings and trial-profile vocabulary. |
| v1.1 | 2026-12-18 | Wishes revised from `คำอธิษฐาน` to **`ขอพร`** for Mini-dock fit and a warmer, less solemn register; wish ticket → `ตั๋วขอพร`; `resource.wish` → `คำขอพร`. Legacy duplicate exchange (`api.exchange`, "Duplicate exchanged for dew") pays **dew** → `แลกของซ้ำเป็นหยาดน้ำค้าง` / `แลกของซ้ำเป็นหยาดน้ำค้างแล้ว`; only gacha spares ("recycle/trade for Stardust") convert to `ฝุ่นดาว`. View presets: Diorama=`ไดโอรามา`, Cozy=`มุมอบอุ่น`, Creature=`เจ้าตัวน้อย`; click-through Never=`ไม่ทะลุเลย`. |
| v1.2 | 2026-12-18 | Reconciled with all 26 catalogs (1,522 English keys at audit time). Final settings vocabulary: presets `ประหยัดไฟ / สมดุล / สวยงาม / แรงเต็มที่`, graphics quality `ต่ำ / กลาง / สูง`, Adaptive background=`ปรับตาม` vs Constant=`คงที่`, Adaptive Graphics=`กราฟิกปรับอัตโนมัติ` (compact fact `ผ่อนลงโดย Adaptive`), Focused=`กำลังใช้งาน`, Unfocused=`ไม่ได้ใช้งาน`, Hidden=`ซ่อนอยู่`, Companion=`เพื่อนคู่ใจ`, Presentation=`การแสดงผล`. Added §3.11 (views/companion/legend/emotes/loves). Duplicate button copy shortened to `แลกของซ้ำ` for card fit; toast names dew. Anchor `มีอะไรมาเซอร์ไพรส์ด้วยล่ะ!` applied to `ui.shop.item.surprise`. Self-review fixes: removed a mixed-script artifact in `ui.habitat.decor.noFreeSpot`, removed katakana in `golf.tile.tee_lawn`, replaced `ซิลลี่` transliteration with `ขี้เล่น`, refined kapok/baked-shading wording. Identical-to-English values reduced to 11 canonical/brand/symbol values; pure placeholder templates adapted to natural Thai punctuation/particles instead of being left identical. |
| v1.3 | 2026-12-18 | Final sync with the frozen 1,527-key English set. `shell.window.preset_with_size` restored to the pure placeholder form `{label} ({width} × {height})` (`มินิ (480 × 460)`) because `tests/shellLocalization.test.ts` asserts that shape; the dot variant (`Mini · 480 × 460`) was reverted. Identical-to-English values are therefore **12**: 8 canonical creature-name values, 2 brand values, `???`, and that one pure placeholder template required by the shell test. Noted the then-open celebration `{names}` limitation (English "and" pre-joined by `joinNames()` for 2+ guests; `offline` is structured and joins in Thai; resolved in v1.4). No Thai catalog value changes other than `shell.window.preset_with_size`. |
| v1.4 | 2026-12-18 | Celebration `{names}` limitation resolved in source before handoff: structured `LocalizedMessage` params carry raw guest names; `localizeMessageParams` → `joinLocalizedNames()` (`src/i18n/content.ts`) joins at render time — Thai pair `Pip กับ Fern`, 3+ `Pip, Fern และ Bramble`, one guest unchanged, Thai/mixed pet names verbatim; English keeps the legacy `joinNames()` shape. The Thai `{names} …` templates were already correct and are unchanged; covered by `tests/journalMessages.test.ts` Thai rendering tests (20/20 passed on re-run), and content-engineer reports full `npm run check` exit 0 (115 files / 1,342 tests). Updated §3.6 note and `THAI_REVIEW.md` §7.4 from known limitation to resolved. No Thai catalog changes. |


## Authoritative world terminology correction (2026-12-19)

Earlier rows/examples in this document that speak of an "awake spot", purchased creature-capacity tiers, "completed plot" gates, `capacity.full.<habitat|purchased|ceiling>`, `shop.slot.*` or plot/awake-spot summaries describe superseded mechanics and are retained only as historical review provenance. Current English/Thai catalogs use the authoritative terms in [Bible 08](../../bible/08-economy-rarity-gacha.md#authoritative-world-expansion-tile-ownership-and-monster-capacity): unlocked / occupied / empty land slots, available inventory tiles, active monsters vs maximum active monsters, next monster capacity, Expand Land, Replace Tile, and tile-derived recall warnings. New copy is catalog-driven in `locales/en-US/ui-habitat.json` + `locales/th-TH/ui-habitat.json` (`ui.habitat.world.*`) and `capacity.guidance`; Thai copy supplied here is provisional pending native human linguistic and visual review (BL-0075).
