# DIORAMATES — Thai Localization Review Record (th-TH)

Owner: **thai-editor** · Branch: `feat/localization` · Date: 2026-12-18 (+07)
Scope of this record: the Thai editor's own **self-review** of `locales/th-TH/**`, `docs/localization/GLOSSARY.md` and this file.

> **Automated parity is not human linguistic approval.** A green `node tools/i18n-check.ts` run, 100% key coverage, valid ICU parameters and this self-review record prove that the Thai catalogs are complete, structurally sound and consistently edited. They do **not** prove native-level literary quality, rendered fit or product acceptance. Human Thai linguistic review, real-Electron Thai visual acceptance and Product Owner approval are separate, still-required actions; nothing in this pass marks translations, content or features as approved.

---

## 1. Outcome at a glance

Audited with `node tools/i18n-check.ts` / `--json` at **2026-12-18 17:21 (+07)** (10:21 UTC), after both English owners declared their catalogs final: `ui-*` by ui-engineer at ~17:15, and the content catalogs frozen by content-engineer (no English source-string changes after the stable ping, only `one` branches added inside the existing `journal.message.offline` time plurals). The English key set is still 1,527 keys in 26 namespaces. This final run includes the `shell.window.preset_with_size` alignment recorded in §6.

| Check | Result |
|---|---|
| English catalog source | 26 namespaces, **1,527 keys** (`locales/en-US/*.json`) |
| Thai catalogs on disk | **26 of 26 namespaces**, 1,527 keys, mirrored key names **and key order** |
| Thai coverage / parity | **1,527 / 1,527 = 100.00%**; missing 0, extra 0, key-order mismatches 0 |
| ICU parameters | 0 missing-parameter, 0 extra-parameter, 0 malformed messages in `th-TH` |
| ICU structures in `th-TH` | 3 messages containing `plural`, 10 containing `select` (see §4) |
| Audit findings overall | `ok=true`, findings 0, errors 0, warnings 0 (en-US + th-TH), exit code 0; unused keys 0; hardcoded UI hits 0 |
| Identical-to-English values | **12**: 8 canonical creature-name values, 2 values of the product name, the `???` placeholder, and 1 pure placeholder template (`shell.window.preset_with_size`, required by the shell test) — see §5.5; no untranslated English prose |
| Targeted localization tests | `tests/contentLocalization.test.ts`, `tests/dialogueLocalization.test.ts`, `tests/localization.test.ts`, `tests/localizationTools.test.ts`, `tests/shellLocalization.test.ts`: **5 files / 62 tests passed** (17:22 +07), including the shell preset-format assertion; `tests/journalMessages.test.ts` (including the Thai celebration name-joining renderings for 1/2/3/4 guests and mixed-script pet names): **20/20 passed** (17:29 +07). content-engineer reports full `npm run check` exit 0 (115 files / 1,342 tests); the full gate remains the lead's. |
| Script purity of Thai values | 0 non-Thai/non-Latin/non-permitted-punctuation characters; 0 `\uXXXX` escapes; plain UTF-8 JSON with real Thai text |
| Files touched by this owner | `locales/th-TH/*.json` (26), `docs/localization/GLOSSARY.md`, `docs/localization/THAI_REVIEW.md`; disposable read-only helper scripts in `reports/tmp/thai-*.cjs` |
| Source / English catalogs / `content/` edits by this owner | **None** |

Counts are a snapshot: English catalogs continued to grow while this pass ran (1,503 → 1,520 → 1,522 → 1,527 keys as UI integration landed). Every appended key was merged in the same pass; the latest gate run is authoritative. If English copy changes again, re-run the gate and re-sync Thai before handoff.

**Delivery summary.** Every English key is mirrored in Thai. The work was done glossary-first, then file-by-file as English catalogs became stable, with a full self-review, script-assisted consistency scans, source-context checks against `src/desktop/player/index.ts` / `viewModel.ts`, and repeated audit runs. No blocker remains in the Thai scope. Items that genuinely need a human eye or rendered screenshots are listed in §7.

---

## 2. Scope, inputs and method

### 2.1 Authority and inputs

- **Meaning and canonical identities:** `bible/01-game-design.md`, `bible/05-creature-identity-behavior.md`, `bible/08-economy-rarity-gacha.md`, `bible/09-ux-ui-desktop.md`; canonical labels and rarity hierarchy from `content/economy.json`, `content/collection.json`, `content/creatures/{curlet,families}.json`, `content/scenes/*.json`; trial-profile vocabulary from `docs/production/candidates/r06-trial-profile-v1.json`.
- **What is translated:** `locales/en-US/*.json` is the translation source; no player-facing string was invented from code comments or old hard-coded English. Meaning was checked against source context where available.
- **Thai wording:** `docs/localization/GLOSSARY.md` (v1 → v1.2) plus the user's quality anchors and brief.
- **Project rules:** `AGENTS.md` (including the permanent Localization section), `docs/localization/LOCALIZATION_STANDARD.md` §3–§7 and §14.
- **User's quality anchors:** `A little surprise!` → `มีอะไรมาเซอร์ไพรส์ด้วยล่ะ!`; `Your creature looks happy.` → `เจ้าตัวน้อยดูมีความสุขจัง`; `Something wonderful is happening.` → `เหมือนกำลังจะมีเรื่องดี ๆ เกิดขึ้นนะ`.

### 2.2 Sequence

1. Claimed shared task `task-3`; inspected the branch (`feat/localization` already checked out — never switched branches), `content/` labels and the player surface.
2. Wrote `GLOSSARY.md` **before** translating catalogs; reported core choices to the lead and terminology to the content/ui owners.
3. Translated the first live catalogs (`format`, `resource`, `shell`) immediately; then all 12 `ui-*` files; then `content-economy`, `content-world`, `content-collection`, `content-creatures`, `wish`, `content-habitats` (378 keys), `shop`, `journal-content`, `events`, `achievements` and `dialogue` (135 keys) once content-engineer declared them stable. Applied the same discipline to the 11 domain files as to UI copy: names are short, sayable and consistent; descriptions are warm, sensory and original Thai rather than glosses.
4. Merged every key appended during integration: 17 new `ui-*` keys (`ui.collection.friend.restingToast`, `ui.habitat.plots.*`, `ui.habitat.tiles.spot`, `ui.habitat.looks.fallback`, `ui.settings.tab.language`, `ui.settings.language.subtitle`, `ui.wishes.machineTab.*`, `ui.wishes.odds.*`), then `ui.habitat.decor.home`, `ui.settings.option.aria`, and finally 5 late `ui-*` keys (`ui.onboarding.meet.nameAria`, `ui.onboarding.meet.nameCta`, `ui.shop.capsuleReward.added|styleDuplicate|spareKept`). Each was inserted at the English position so key order still matches.
5. Kept `GLOSSARY.md` current as terms settled: Wishes revision, legacy-dew vs Stardust exchange, settings vocabulary, view/companion/legend terms, emotes and loves, anchor placement.
6. Ran script-assisted self-review scans and targeted manual rewrites (§5), then the audit recorded above.

### 2.3 Working boundary

This owner did not edit `src/**`, `tests/**`, `content/**`, `locales/en-US/**`, `locales/i18n.config.json`, or `approved/**`; did not commit, push, stash, switch branch or touch pre-existing untracked assets. No Thai test fixture was added because the lead did not ask for one. Helper scripts are disposable read-only checks placed under `reports/tmp/` (`thai-merge*.cjs` merge new keys into Thai files only; `thai-selfreview*.cjs` scan Thai files; `fix-glossary.cjs` is a one-off unicode-safe text fix). `node tools/i18n-check.ts` is the only project gate run by this owner; the full `npm run check`, build, Electron runtime and screenshot evidence belong to the lead/ui-engineer visual workstream (`VISUAL_VERIFICATION.md`, `IMPLEMENTATION_REPORT.md`).

---

## 3. Coverage and key counts per catalog

`en / th` key counts at the audit snapshot (all equal; key sets and order mirrored):

| Catalog | Keys (EN = TH) | Domain / notes |
|---|---:|---|
| `format.json` | 12 | Compact/long durations, rate, today/yesterday. No plural branches in Thai. |
| `resource.json` | 10 | Dewdrops, Stardust, wish ticket, wish. Thai uses one plural-free form per resource. |
| `shell.json` | 99 | Tray, native dialogs, startup diagnostics, save/recovery copy, host toasts. |
| `ui-common.json` | 51 | Shared buttons, states, errors, shortage, chooser/pager/direction labels, duplicate-exchange action. |
| `ui-navigation.json` | 12 | Dock and Collection tab labels. |
| `ui-onboarding.json` | 20 | Welcome → first egg → hatching → naming → first spend. |
| `ui-hud.json` | 38 | Dew pill, window control, egg summary, offline report, Companion view, camera, placement hint, toasts. |
| `ui-incubator.json` | 15 | Incubator screen, egg progress/hatch/trade/purchase. |
| `ui-collection.json` | 63 | Filters, friends, native looks, owned styles, friend profile, bond copy. |
| `ui-journal.json` | 34 | Journal, snapshot album, memory album, blueprints, milestones. |
| `ui-shop.json` | 36 | Shop sections, latest reward, purchase toasts, celebrations, capsule-reward toasts. |
| `ui-wishes.json` | 61 | Wishes panel, machine tabs, preview cells, odds, pity, notes, draw/exchange/history, reveal, outcomes/errors. |
| `ui-habitat.json` | 53 | Placement, plots/awake-spot card, owned tiles, decoration looks. |
| `ui-reveal.json` | 16 | Hatch reveal: aria, new friend, detail select, emotes, greeting templates, fallback name. |
| `ui-settings.json` | 125 | Language, Graphics & Performance, presets, quality paragraphs, Adaptive/background/frame rate, window/sound/click-through, Presentation/Companion, camera, reset, version, dynamic option aria. |
| `content-creatures.json` | 82 | 7 species names + descriptions; 60 native family variant names + 8 legacy Curlet colour looks. |
| `content-habitats.json` | 378 | 18 habitat names + 162 tile names + 162 tile descriptions; 36 generic tile-type labels. |
| `content-collection.json` | 78 | 60 skin names, 9 tile-reward names, 9 decoration-reward names. |
| `content-economy.json` | 12 | 5 rarity labels, 2 eggs, 3 tile unlocks, 2 capsules. |
| `content-world.json` | 31 | 11 object names + 20 variant/look labels. |
| `wish.json` | 28 | Trial label/banner, 3 machine names + blurbs, 18 pool names (repeat the habitat Thai names verbatim), locked + incubator-full copy. |
| `shop.json` | 24 | Shop descriptions/locks, incubator slot, capacity text, object look names, colour copy, full-capacity messages. |
| `events.json` | 39 | 6 garden events (name/line/toast) + 7 celebrations (name/blurb/line). |
| `achievements.json` | 51 | 17 milestones × title/description/entry; entry = `title — description`, consistent with English. |
| `dialogue.json` | 135 | 7 personalities (talent, summary, 4 traits, 4 likes, 3 quirks), 24 moment lines, 13 liking phrases, friendship lines + 3 level labels. |
| `journal-content.json` | 24 | 4 bond-level labels, hatch/bond/plot/offline/snapshot/blueprint messages, default/bond/celebration snapshot captions. |
| **Total** | **1,527** | **26 / 26 catalogs; 100% Thai coverage; 0 missing; 0 extra.** |

---

## 4. ICU messages, plurals, selects and parameters

**Policy.** Keep every parameter name exactly as English; keep every English parameter referenced; never add a parameter English does not pass. Thai has no plural inflection and only the `other` plural category, so English plural branches are normally replaced by one natural Thai sentence with the count plus the right classifier (`ฟอง`, `ตัว`, `แผ่น`, `ครั้ง`, `ช่อง`, `ความทรงจำ`, `แผ่นพื้น`). `select` branches are mirrored with the same branch keys wherever the value changes the wording, so runtime never renders a raw branch key such as `none` or `yes`. `#` is used only inside plural branches, and `=0`/`other` are the only selectors Thai plurals keep. Literal braces do not appear in copy. All of this was confirmed by `i18n:check` (0 parameter/ICU findings).

**The 11 Thai keys that contain ICU plural or select:**

| Key | Structure in Thai | Why |
|---|---|---|
| `journal.message.offline` | `{friendCount, select, 0 {…} 1 {…} 2 {…} 3 {…} other {…}}`; `{days, plural, =0 {} other {{days} วัน}}`, same zero-suppressing pattern for `{hours}`, `{minutes}` | Mirrors the 0/1/2/3/other guest branches so `{a}`, `{b}`, `{c}` and `{dew}` are only shown when English shows them. Zero time units are omitted so Thai never reads "0 วัน 0 ชั่วโมง 5 นาที". English's nested plural for the away time is simplified to plain `{days} วัน` / `{hours} ชั่วโมง` / `{minutes} นาที` inside the `=0 {} other {…}` branches. All 8 top-level params (`days`, `hours`, `minutes`, `dew`, `friendCount`, `a`, `b`, `c`) are used. |
| `ui.collection.friend.aria` | `{bond, select, none {} other {, {bond}}}` and `{state, select, awake {ตื่นอยู่} resting {พักผ่อนอยู่} other {#}}` | Mirrors English selects; keeps `{bond}`/`{state}` from rendering as raw tokens. |
| `ui.collection.slot.aria` | `{count, plural, one {} other {, มีอยู่ # ตัว}}` | Keeps the English "omit when 1" shape while using the `ตัว` classifier for owned creatures. |
| `ui.hud.companion.line` | `{rarity}{bond, select, none {} other { · {bond}}}{earning, select, yes { · {rate}} other { · พักผ่อนอยู่}}` | Mirrors both selects; the resting state reads `พักผ่อนอยู่`. |
| `ui.reveal.hatch.detail` | `{variant}{first, select, yes { · ลุคแรกที่ได้พบ} other {}}` | Mirrors the `first` select; "first of its look" → `ลุคแรกที่ได้พบ`. |
| `ui.settings.option.aria` | `{name}: {label}{disabled, select, yes { (ไม่ได้ใช้กับนโยบายพื้นหลังนี้)} other {}}` | Mirrors the `disabled` select; reason text sits naturally inside the parenthetical. |
| `ui.settings.status.facts` | `{preset} · {graphics}{eased, select, yes { · ผ่อนลงโดย Adaptive} other {}}` | Mirrors `eased`; compact state keeps the short Latin `Adaptive` label (see glossary §3.8). |
| `ui.settings.status.full` | `ตอนนี้: {mode} · พรีเซต {preset} · กราฟิก {graphics}{eased, select, yes { (ผ่อนลงด้วยกราฟิกปรับอัตโนมัติ)} other {}}` | Mirrors `eased`; full accessible copy spells out `กราฟิกปรับอัตโนมัติ`. |
| `ui.settings.adaptive.on.note` | `{low, select, yes { (ระดับต่ำเป็นงบที่เบาที่สุดอยู่แล้ว จึงไม่มีขั้นให้ลดลงอีก)} other {; เมื่อเครื่องทำงานหนักต่อเนื่อง ระบบอาจลดระดับลงชั่วคราวแล้วค่อย ๆ ฟื้นกลับมา}}` and `{changes, plural, =0 {…} other {… # ครั้ง}}` | Mirrors the `low` select; `changes` keeps the `=0` special sentence and one general branch (no English `one` needed in Thai). |
| `ui.shop.celebrations.hostAria` | `จัด {name} ในราคา {amount}{why, select, none {} other { — {why}}}` | Mirrors `why`; the reason is appended only when present. |
| `ui.wishes.history.detail` | `{machine}{pool, select, none {} other { · {pool}}} · {cost}{duplicate, select, new { · ใหม่} kept { · เก็บของสำรองไว้} recycled { · +{stardust}} other {}}{guarantee, select, yes { · การันตี} other {}}` | Mirrors `pool`, `duplicate` (new/kept/recycled/other) and `guarantee`; `{stardust}` arrives already localized (`N ฝุ่นดาว`) so the Thai branch writes `+{stardust}` without repeating the word. |

**English plural keys that become plain `{count}`/`{n}` in Thai** include: `format.duration.long.*` (no `one`/`other`; e.g. `{seconds} วินาที`), `resource.ticket.amount`, `shell.host.toast.capacity_rested`, `ui.hud.eggSummary.ready`, `ui.hud.toast.tileSettledPlot`, `ui.hud.toast.plotComplete`, `ui.habitat.plots.headline` (single `{placed}` count), `ui.habitat.plots.overCapacity`, `ui.habitat.plots.needWorld`, `ui.habitat.plots.settleNote`, `ui.journal.memoriesCount`, `ui.shop.celebrations.friends`, `ui.wishes.pity.within`, `dialogue.moment.{poke,pet,tickle}.again`, `dialogue.friendship.again`, and the plain `{tiles}`/`{creatures}` counts in `shop.capacity.description`.

**Parameters that are sentences or fragments.** `{summary}` in onboarding, `{message}` in `ui.collection.capacityNote`, `{why}` in `hostAria`, and `{reason}`/`{detail}` etc. are resolved from other Thai keys or code, so those keys were written to compose grammatically with their inputs. Examples: `เพื่อนตัวน้อย: ตื่นอยู่ 3/6 ตัว {message}`, where `{message}` is one of the Thai `ui.habitat.plots.*` detail sentences; `— {summary}` after the hatching line, where `{summary}` is one of `ไข่พร้อมฟักแล้ว 1 ฟอง` / `ไข่ฟองถัดไปอีก 12 น.` / `ไข่ 0/2 ฟอง`. `{amount}` values from `formatResource` are already localized compact/normal strings, so keys such as `ui.common.shortage`, `ui.incubator.egg.trade`, `ui.wishes.draw.label` and `ui.wishes.ticket.use` only add the surrounding Thai. All were checked against the localized call sites in `src/desktop/player/index.ts`, `viewModel.ts` and the catalog comments; rendered string composition still belongs to screenshot review.

**Source-side ICU issues found and reported during the pass (both resolved; gate now clean):**

- `journal.message.offline` in `en-US` failed source validation with `[icu-missing-plural-one]` (the nested time plural lacked a `one` branch). Reported to content-engineer/lead; content-engineer added the `one` branches to the nested time plurals (same 8 params, same `friendCount` select `0/1/2/3/other`). The Thai value needed no change: its zero-suppressing `=0 {} other {…}` time branches and `0/1/2/3/other` name select remain parity-valid, the final audit is clean, and content-engineer added a Thai rendering test (names pass through, dew digits intact).
- `electron` referenced `shell.tray.quality.auto` while `en-US` defined `shell.quality.auto` (`[referenced-key-unknown]`). Reported to lead; the final audit has no referenced-key-unknown finding.

---

## 5. Self-review

This was a real review pass, not only a parity check: automated scans over all 1,527 Thai values were followed by targeted manual rewrites across all 26 files.

### 5.1 Voice and register

- Re-read headings, CTAs, onboarding, reveal, event/celebration and personality copy against the user's anchors. The register that survived is soft spoken Thai with gentle particles (`นะ`, `น้า`, `ล่ะ`, `สิ`, `เลย`, `แหม`, `โอ๊ะ`, plus creature sounds such as `งืด ๆ`, `เจี๊ยบ ๆ`, `โอ๊ะ`) and no polite-form ครับ/ค่ะ in UI.
- **0 occurrences of ครับ, ค่ะ, นะคะ, จ้ะ or จ๊ะ** were found in the catalogs. Broad grep hits were only substrings inside ordinary words such as `เจ้าตัวน้อย`, `คะแนน`, `ยอดเขา`, `เจิดจ้า`, `วางขาย`, `เหมาะสม`; `คะแนน` ("points") is a different word from the polite particle `คะ`.
- Creatures never use `มัน`; the player is addressed as `คุณ` where a pronoun is needed and omitted elsewhere. Unknown-gender friends are `เพื่อนตัวน้อย` / `เจ้าตัวน้อย` or by name; interpolated `{name}`, `{a}`, `{b}`, `{c}` are never translated or gendered.
- Pressure, sarcasm and guilt wording was avoided in errors, shortage and reset copy; save/recovery copy is honest and reassuring. Humour is quiet and affectionate: `จ๋อมแจ๋ว!`, `นักอบเปื้อนแป้ง`, `ทำเป็นไม่รู้ตัวว่าเปียกโชกไปทั้งตัว`, `งั่มโคลน`, `ขนมปังปิ้ง`.
- The user's first anchor is used directly for `ui.shop.item.surprise` (`มีอะไรมาเซอร์ไพรส์ด้วยล่ะ!`). The other two anchors guide the register of creature/reveal/habitat copy: `เจ้าตัวน้อย`, `…จัง`, `…นะ`, `ดี ๆ`, `เหมือนกำลังจะมีเรื่อง…`.

### 5.2 Terminology consistency (against `GLOSSARY.md`)

- Rarity: `ทั่วไป / ไม่ธรรมดา / หายาก / มหากาพย์ / ระดับตำนาน` in `content-economy` and derived in pity/outcome/history copy; never `ธรรมดา`, `เอปิก`, `เลเจนด์`; Legendary always keeps `ระดับ`.
- Currency: `หยาดน้ำค้าง` for every dew amount/spend; `ฝุ่นดาว` for every Stardust conversion. **Legacy duplicate exchange** (`ui.common.exchangeDuplicate` / `…Toast`, `api.exchange`) is a **dew** exchange and says so (`แลกของซ้ำ` → toast `แลกของซ้ำเป็นหยาดน้ำค้างแล้ว`); **gacha spares** say `แลกเป็นฝุ่นดาว` / `กลายเป็นฝุ่นดาว` / `+{stardust}`. These two paths were kept distinct after checking `index.ts` / `player.ts`. `ui.shop.capsuleReward.styleDuplicate` receives a localized dew amount for its `+{amount}` and is written resource-neutrally: `คุณมีลุคนี้อยู่แล้ว ได้รับ +{amount}`.
- Wishing vocabulary: `ขอพร` (feature, panel, CTA, draw verb), `คำขอพร` (resource `Wish`/`Wishes`), `ตั๋วขอพร` (wish ticket), `การันตี` (pity/guarantee), classifier `ครั้ง` for draws. Zero occurrences of the earlier `คำอธิษฐาน` / `ตั๋วอธิษฐาน` remain.
- Collection: `คอลเลกชัน`, `ลุค` (skins), `ลุคแฟชั่น` (styles), `ลุคดั้งเดิม` (native/original looks), `แคปซูลแฟชั่น`, `ตัวน้อย` (Critters tab), `เพื่อนตัวน้อย` (friends in warm copy). Habitat: `ถิ่นอาศัย`, `แผ่นพื้น`, `ของตกแต่ง`, `ลุคของแต่ง` (tab) / `ลุคของตกแต่งในตัว` (heading), `ช่องเพื่อนตื่น`, `แปลง`, `คลัง`. Journal: `สมุดบันทึก` / dock `บันทึก`, `อัลบั้มความทรงจำ`, `อัลบั้มภาพถ่าย`, `หมุดหมาย`, `พิมพ์เขียว`, `ความผูกพัน`, `มิตรภาพ`.
- Bond levels: `เพิ่งรู้จัก / เพื่อน / เพื่อนสนิท / เพื่อนซี้`; pair friendship: `เพื่อนใหม่ / เพื่อนรู้ใจ / แยกกันไม่ออก`. The Thai matches the glossary table in `journal-content.json`, `ui-collection.json`, `ui-hud.json` and `dialogue.json`.
- Rendered-context terminology fixes made during self-review: `เพื่อนคู่ใจ` (Companion) vs `มุมอบอุ่น` (the tray camera preset "Cozy"); `ปรับตาม` (Adaptive background) vs `กราฟิกปรับอัตโนมัติ` (Adaptive Graphics); `กำลังใช้งาน` / `ไม่ได้ใช้งาน` / `ซ่อนอยู่` for focus states instead of transliterating "Focused".

### 5.3 Natural Thai, not calque

- Rewrote rather than mirrored English structures. Examples: `A soft rain visited the garden and everyone watched it fall.` → `สายฝนอ่อน ๆ แวะมาเยี่ยมสวน แล้วทุกคนก็พากันนั่งมองมันโปรยลงมา`; `It is settling in on the windowsill of your world` → `ตอนนี้กำลังนั่งสบาย ๆ อยู่บนขอบหน้าต่างโลกน้อยของคุณ`; `A little more dew — 12 to go.` → `หยาดน้ำค้างอีกนิดเดียว — อีก 12 ก็พอ`; `Not quite ready.` → `ยังไม่พร้อมนิดหน่อยนะ`; `Garden party` → `ปาร์ตี้ในสวน`, with `เสียงเพลง กลีบดอกไม้ และการส่ายตัวไปมาอย่างมีความสุขเต็มไปหมด`.
- Used classifiers, reduplication and Thai rhythm instead of English plurals: `ไข่พร้อมฟักแล้ว 1 ฟอง`, `ตัวน้อยทั้งหลาย` (in review prose only), `ค่อย ๆ`, `นุ่ม ๆ`, `อุ่น ๆ`, `เงียบ ๆ`, `ตัวจิ๋ว`, `กลมมน`; no `one`/`other` wording leaks into Thai sentences.
- Removed unnecessary transliteration found during review: Puddlim's summary `แอบซิลลี่สุด ๆ` → `แอบขี้เล่นสุด ๆ`. Established loanwords that are natural game Thai remain (`คอลเลกชัน`, `แคปซูล`, `อัลบั้ม`, `ลุค`, `พรีเซต`, `การันตี`, `โทรลล์`, `โฮโลแกรม`, `เรโทร`, `มัทฉะ`, `ซอร์เบต์`, `คอนเฟตตี`, `เทอร์ควอยซ์`, `บะซอลต์`, `ออบซิเดียน`).
- Fixed a botanical mismatch in review: the jungle `buttress_roots` tile described the old kapok's roots as `ต้นกะพ้อ`; corrected to `รากต้นงิ้วแก่ ๆ ที่เขียวชุ่มและแข็งราวกับหิน`. The name `รากค้ำยักษ์` stays.
- Refined technical imagery for readability: "baked contact shading" → `แสงเงาจุดสัมผัสที่ฝังมาในพื้น`; "native sharpness" → `ความคมชัดเท่าจอจริง`; "chunk visibility" → `การแสดงผลแบบแบ่งส่วนตามสายตา`; "frame scheduling" → `การจัดตารางเฟรม`; "fullest foliage, particles and ambience" → `ต้นไม้ ละออง และบรรยากาศเต็มที่ที่สุด`. All required figures were kept: 60/22/15/30 FPS, 15/22/30/60, 75%, 90%, 55%, 50%, 80%, 75%, 1024 px, 3×3.
- The 378-key `content-habitats.json` was written as an original Thai place-name set and descriptive voice rather than glosses: e.g. `forest` → `ป่าร่มเงา`, `graveyard` → `สุสานพระจันทร์`, `volcano` → `ภูเขาไฟนิทรา`, `cave` → `ถ้ำผลึกแสง`; tiles such as `ทุ่งโล่งรับแดด`, `มุมสงบปลายทาง`, `แอ่งน้ำอุปสรรค`, `โคนรังบนเสากระโดง`, `รากค้ำยักษ์`, `ลานทีออฟ`, `ฟันสีเข้มแห่งแก้วโบราณ`; descriptions such as `สวนพักผ่อนเงียบ ๆ…` are written as warm miniatures, not dictionary definitions.

### 5.4 Typography and script purity

- `ๆ`: **space before, none after** — `ดี ๆ`, `ค่อย ๆ`, `ตัวน้อย ๆ`, `นุ่ม ๆ`, `ช้า ๆ`, `สบาย ๆ`, `สนุก ๆ`, `ใหม่ ๆ`, `เบา ๆ`. Scan result: **0** occurrences of `ๆ` without a preceding space. This matches the user's own anchors (`เรื่องดี ๆ`) and standard Thai usage.
- Em dash `—`: every occurrence has one space on each side; scan result **0** exceptions. Multi-line shell dialog bodies were checked separately and contain no unspaced dash.
- Ellipsis `…` is the single character; no `...` in Thai values. No double spaces in any value; no leading/trailing spaces (audit clean).
- `!`/`?` are attached to the preceding word and followed by a space or end of string; no space before `!`/`?`. ASCII `:` is used with a following space only where English uses a colon or a label–value pair (e.g. `เพื่อนตัวน้อย: ตื่นอยู่ 3/6 ตัว`, `หมุดหมาย: {text}`, `สาเหตุ: {reason}`); no literal semicolons. Thai lists use spaces rather than commas, including `{a} {b} และ {c}`.
- No straight double quotes are needed inside Thai copy.
- **Two real script defects were caught by the Unicode codepoint scan and fixed:**
  1. `ui.habitat.decor.noFreeSpot` contained an Arabic-script word wedged inside the Thai word `เหมาะสม` (between `ที่` and `เลย`). It now reads `ตอนนี้ยังไม่มีที่ว่างที่เหมาะสมเลย`. A full rescan of all 26 Thai files reports **0** characters outside Thai / Latin / allowed punctuation.
  2. `habitat.golf.tile.tee_lawn.name` had picked up a Japanese katakana character in the transliteration of "tee-off". It is now `ลานทีออฟ` with plain Thai `ที`.
  This is why the codepoint scan is review evidence and not a substitute for careful reading: both would have been easy to miss by eye.
- Real Thai text in UTF-8: no `\uXXXX` escapes, no HTML entities, no double-escaped backslashes in values. The only `\n` escapes are JSON newlines in the multiline shell dialog bodies, mirroring English.

### 5.5 Identical-to-English values (all 12, reviewed and accepted as non-translations)

`i18n:check` reports 12 identical values for `th-TH`; none is untranslated prose and none is flagged as an error:

| Key(s) | Value | Why identical |
|---|---|---|
| `content-creatures`: `creature.curlet.name`, `creature.pipkin.name`, `creature.pipkin.variant.pipkin.name`, `creature.puddlim.name`, `creature.cinderpuff.name`, `creature.nimbus.name`, `creature.noctule.name`, `creature.grubbin.name` | `Curlet`, `Pipkin`, `Puddlim`, `Cinderpuff`, `Nimbus`, `Noctule`, `Grubbin` | Canonical creature identities are never translated or transliterated. The `pipkin` entry appears twice because both the family and its `PIP-001` native look are named Pipkin. |
| `shell.app.name`, `shell.tray.tooltip` | `Dioramates` | Brand name; never translated. |
| `ui.collection.slot.unknown` | `???` | Reveal symbol for an undiscovered slot; language-neutral by design (the aria label is translated: `ลุคของ {family} ที่ยังไม่พบ`). |
| `shell.window.preset_with_size` | `{label} ({width} × {height})` | A pure placeholder skeleton with no translatable word; identical by design. `tests/shellLocalization.test.ts` asserts the Thai value contains `Mini (480 × 460)`, so the dot form tried earlier (`Mini · 480 × 460`) was reverted to parentheses; the gate treats placeholder-only templates as legitimate identical. |

Earlier in the pass there were more identical values because pure placeholder templates had been left as English punctuation skeletons (`{label} — {text}`, `{name} · {rarity}`, `{name}! {emote}`, and similar). These were **rewritten as natural Thai**, not allowlisted: event/celebration toasts use `{label}: {text}`; wish preview cells and reward toasts use an em dash; `ui.reveal.greeting.odd` uses the Thai vocative `{name}เอ๊ย! {emote}`; `ui.collection.profile.pal` uses `{name} — {role}`; `ui.wishes.rewardName` uses `{species} · {variant}`; `ui.common.fps` is `FPS {fps}`; `shell.startup.reason.load_failed` adds `รหัส`. The one template kept identical is `shell.window.preset_with_size`: the shell test requires the `Mini (480 × 460)` shape, so it was restored to parentheses after the full-suite failure was reported. No allowlist entries were added by this owner; the 12 identical values are canonical names, brand, the symbol, and that pure placeholder template.

### 5.6 Context checks and source-copy observations (reported, not silently changed in English)

- `ui.collection.profile.pal` (`{name} · {role}`) is joined by the UI with ` · ` across companion pairs; keeping `{name} · {role}` would have produced ambiguous runs of dots. Thai uses `{name} — {role}` so `มีโกะ — เพื่อนรู้ใจ · โมจิ — เพื่อนใหม่` reads cleanly. The `{role}` values are the friendship-level labels.
- `ui.collection.profile.memoryLine` (`{text} · {when}`) uses an em dash in Thai (`{text} — {when}`) so sentence and date do not blur.
- `ui.common.exchangeDuplicate` is rendered as a `pb-buy` button inside small skin/tile/decor cards and the friend profile. English is "Exchange duplicate"; Thai button copy was shortened from the full `แลกของซ้ำเป็นหยาดน้ำค้าง` to **`แลกของซ้ำ`** for card fit, with the toast naming the currency (`แลกของซ้ำเป็นหยาดน้ำค้างแล้ว`). If screenshots show enough room and clearer currency naming is preferred, the longer wording is ready in the glossary; this is an explicit screenshot-driven choice.
- `ui.habitat.decor.home` ("home in your world") is a `{place}` fallback composed after `placedAt` ("Placed at {place}"); Thai `วางอยู่ที่ {place}` + `บ้านในโลกของคุณ` reads naturally as `วางอยู่ที่บ้านในโลกของคุณ`. English itself reads "Placed at home in your world"; flagged in case the source owner wants a different English value, with no English edit made here.
- `ui.incubator.egg.progress` is `{percent} · {time}` in English; Thai renders `{percent} · อีก {time}` (`45% · อีก 12 น.`), so the bar label reads "45% · 12 min to go". The extra `อีก` is a deliberate clarity choice inside the time label; confirm against the rendered incubator if English intended a neutral clock.
- `ui.hud.eggBar.title` is an aria/title string `{name} · {progress}`; Thai prefixes `ความคืบหน้า` (`ความคืบหน้า {name} · {progress}`) so the title is self-explanatory. If displayed visibly as a label line, check length.
- `ui.collection.capacityNote` composes `เพื่อนตัวน้อย: ตื่นอยู่ {active}/{creatures} ตัว {message}`. `{message}` comes from the localized `ui.habitat.plots.*` detail sentences; `needSpot` (`ซื้อช่องเพื่อนตื่นเพิ่มอีกช่องในร้านค้าเพื่อต้อนรับเพื่อนเพิ่มอีกหนึ่งตัว`) and `balanced` were written to read after this prefix with a space. Rendered concatenation was not visually inspected.
- `ui.shop.toast.slotFinishPlot`, `…slot` and `…capacity` use the typographic minus `−` (U+2212) before `{amount}`, mirroring English. If a capture shows a missing glyph, replace it with ASCII `-`; Noto Sans Thai should cover U+2212, but font fallback is a visual-review item.
- `ui.settings.status.facts` keeps `Adaptive` Latin as a compact technical state label (`ผ่อนลงโดย Adaptive`), while the full accessible status and the section title use `กราฟิกปรับอัตโนมัติ`; background `Adaptive` is `ปรับตาม`. This is intentional to avoid `ปรับ…`/`อัตโนมัติ` collisions in the compact strip, and is the one deliberate Latin technical word beyond acronyms and units. If human review prefers, changing the compact fact to `ผ่อนลงอัตโนมัติ` is a one-key edit in `ui-settings.json` plus glossary §3.8.
- Technical tokens intentionally kept Latin inside Thai copy: `FPS`, `GPU`, `CPU/GPU`, `px`, `Ctrl`, `AI` (skin name `แสงแรกของ AI`), `Studio` (tray dev item), `PB_USER_DATA`, `preload`, `renderer`, `ambient occlusion` (explained in the High-quality paragraph). A token scan outside ICU placeholders found no other English words; there is no untranslated English sentence in Thai copy.

### 5.7 Consistency scan results

| Scan | Result |
|---|---|
| Missing / extra keys, key order vs English | 0 / 0 / 0 (26 files; 1,527 keys) — re-checked after every append |
| Non-Thai, non-Latin or disallowed-script characters in values | 0 (after fixing 2 caught defects: Arabic artifact, katakana typo) |
| `\uXXXX` escapes / unpaired surrogates / non-NFC | 0 (audit clean; NFC warning count 0) |
| ครับ/ค่ะ/นะคะ/จ้ะ/จ๊ะ | 0 (substring false positives reviewed and dismissed) |
| `ๆ` without preceding space | 0 |
| `—` without a space on both sides | 0 |
| Double spaces / leading or trailing whitespace in values | 0 |
| Latin words outside placeholders that are not a brand, canonical name, technical unit or declared exception | 0 |
| Stray punctuation / untranslated template skeletons | Reviewed; only intentional colons/dashes; the 12 identical values are canonical names/brand, the `???` symbol and one pure placeholder template (`shell.window.preset_with_size`) required by the shell test |

### 5.8 Honest limits of this self-review

- I am an AI editor, not a native Thai human reviewer. My consistency scans are mechanical; my linguistic judgements (warmth, rhythm, humour, whether `เอ๊ย` or `ขอพร` feels right to a Thai player, whether a poetic skin name lands) have not been confirmed by a human.
- I did not run the Electron app or take screenshots in this pass. Layout and typography at Mini 480×460, DPI scaling, Noto Sans Thai line-height and mark clipping must be checked in real rendered captures by the visual workstream and a human.
- I did not run `npm run check`, build or unit tests; `node tools/i18n-check.ts` is the only project gate I executed. At the recorded run it passed with exit 0; the lead owns the full gate and final runtime evidence.
- Both English owners declared their catalogs final (ui `ui-*` ~17:15; content frozen with only the `journal.message.offline` structural `one`-branch fix). Thai is complete for the 1,527-key English set verified at 17:21 (+07); any later English change or new key still requires a re-sync and re-audit before final handoff.

---

## 6. English sync log during the pass

| Time (+07, approx.) | Event | Thai action |
|---|---|---|
| 16:34–16:47 | `format`, `resource`, `shell` + 12 `ui-*` catalogs written by lead/ui-engineer | Translated immediately; `shell.dialog.startup.reason` updated when English removed trailing newlines; `shell.startup.reason.renderer_stopped` and other placeholder templates adapted |
| 16:46–16:47 | content-engineer marks 11 domain files stable (882 keys) | Translated after `wish`, `content-*`, `dialogue`, `events`, `achievements`, `journal-content`, `shop` were read in full; large `content-habitats` authored as original Thai names and descriptions |
| 16:57–17:08 | UI integration appends 17 keys (`restingToast`, plots headline/details, tile spot, looks fallback, Language tab/subtitle, machine tabs, odds keys) | Merged at English positions; translated with matching params/selects/plurals |
| 17:07–17:08 | `ui.habitat.decor.home`, `ui.settings.option.aria` appended | Merged and translated (`บ้านในโลกของคุณ`; disabled-background-policy note) |
| 17:10 | 5 more keys appended (`ui.onboarding.meet.nameAria|nameCta`, `ui.shop.capsuleReward.*`) | Merged and translated; parity re-verified (1,527/1,527) |
| 17:12 | `node tools/i18n-check.ts` | **PASS**, exit 0, findings 0; th-TH 1,527/1,527 (100.00%), 0 missing, 11 identical canonical/brand/symbol, unused 0, hardcoded 0 |
| ~17:15 | ui-engineer confirms English `ui-*` catalogs FINAL; the five late keys were already in Thai | No further English changes; gate re-run before handoff (§8) |
| ~17:15 | content-engineer confirms content catalogs frozen (882 keys), fixes en-US `journal.message.offline` by adding `one` branches inside the nested time plurals (same 8 params and `friendCount` select), and adds a Thai rendering test for it | No Thai value change needed: the existing simplified zero-suppressing branches remain parity-valid and now render through the new test (raw names pass through, dew digits intact). Gate re-run: PASS. |
| ~17:20 | content-engineer reports the one remaining full-suite failure: `tests/shellLocalization.test.ts` expects Thai `shell.window.preset_with_size` to contain `Mini (480 × 460)`, but Thai had the dot form `Mini · 480 × 460` | Changed Thai to `{label} ({width} × {height})` (placeholder-only template; legitimate identical). Updated glossary §3.8 and this record. |
| 17:21–17:22 | Final `node tools/i18n-check.ts`; targeted localization tests | **PASS**, exit 0, findings 0; th-TH 1,527/1,527 (100.00%), **12** identical (11 canonical/brand/symbol + 1 pure placeholder template), unused 0, hardcoded 0. Localization test files **5/5, 62/62 tests** passed, including `tests/shellLocalization.test.ts` 6/6. |
| 17:28–17:29 | content-engineer confirms `npm run check` exits 0 (115 files / 1,342 tests; i18n:check PASS; shellLocalization 6/6) and reports the celebration `{names}` limitation is fixed in source: raw name-list params + `joinLocalizedNames()` join at render time (Thai pair `กับ`, 3+ `A, B และ C`; English keeps legacy shape) | Thai `{names} …` templates needed no change and render `Pip กับ Fern นั่งปิกนิกกันเล็ก ๆ ในสวน`. Re-ran `tests/journalMessages.test.ts` (incl. Thai celebration renderings): **20/20 passed**; `node tools/i18n-check.ts`: **PASS**, exit 0, th-TH 1,527/1,527. Updated `GLOSSARY.md` §3.6 / v1.4 and `THAI_REVIEW.md` §7.4 from known limitation to resolved. |

Earlier source-side findings reported to the owners and since resolved: `[icu-missing-plural-one] journal.message.offline` (content-engineer), `[referenced-key-unknown] shell.tray.quality.auto` (lead), and a brief `[unused-key] ui.settings.option.aria` while the new key was not yet referenced by the UI integration. No English source was edited by this owner.

---

## 7. Items for human linguistic review or screenshot-driven adjustment

None of these blocks automated parity. They are the places where a Thai human reviewer, rendered screenshots or the lead's visual pass may reasonably ask for a tweak; the Thai editor should make those edits, then re-run `node tools/i18n-check.ts` and update this record.

### 7.1 Rendered fit and typography (screenshot-driven; real Electron)

1. **Mini 480×460 dock, 8 labels** (`ui.nav.*`): `บ้าน · ไข่ · ขอพร · คอลเลกชัน · ถิ่นอาศัย · บันทึก · ร้านค้า · ตั้งค่า`. The `คำอธิษฐาน` option was rejected for exactly this reason. `คอลเลกชัน` (required term) and `ถิ่นอาศัย` are the widest; check no clipping/wrap, 10.5 px bold Thai legibility and active-pill width. If the dock overflows at Mini, `คอลเลกชัน`/`ถิ่นอาศัย` cannot be shortened without deviating from the required glossary terms, so the fix would be a CSS/layout adjustment rather than different words.
2. **Habitat tabs**: `แผ่นพื้น · ของตกแต่ง · ลุคของแต่ง` with counts/icons at Mini. If `ของตกแต่ง` + `ลุคของแต่ง` crowd the row, `ของแต่ง` / `ลุค` are shorter fallbacks, though less clear; check `pb-tabs` wrapping first.
3. **Settings preset chips** `ประหยัดไฟ · สมดุล · สวยงาม · แรงเต็มที่` and graphics chips `ต่ำ · กลาง · สูง`; state lines `กำลังใช้งาน · 60 FPS`, `ไม่ได้ใช้งาน · 22 FPS`, `ซ่อนอยู่ · หยุดชั่วคราว`; compact facts `สมดุล · กลาง · ผ่อนลงโดย Adaptive`; each preset summary is long and may wrap to 2–3 lines on Mini — verify it does not clip.
4. **Long settings paragraphs** (`ui.settings.quality.why.*`, `adaptive.on.note`, `adaptive.why.body`, `framerate.why.body`, `background.why.body`): check Noto Sans Thai line-height, tone-mark clipping and fold heights; figures and units (`FPS`, `px`, `GPU`, `ambient occlusion`) must stay readable and unbroken. `adaptive.on.note` is the most structurally dense string (select + plural).
5. **Buttons/chips that may tighten**: `แลกของซ้ำ` (exchange duplicate; shortened), `ใช้ตั๋วขอพร (1 ใบ)`, `ขอพร · 40 หยาดน้ำค้าง`, `ช่องเพื่อนตื่นเพิ่มอีกช่อง · 1.5k หยาดน้ำค้าง` buy pill, `ได้ช่องเพื่อนตื่นเพิ่มอีกช่อง — เป็นของคุณแล้ว −{amount}` toast, `ให้ {name} พักผ่อน` settle chips, `ปลุกเพื่อนให้ตื่นมาฉลองด้วยกัน` and `ให้ {name} อยู่ตรงไหนดี` chooser labels, `ลุคของแต่ง` tab. Check wrap versus truncation.
6. **Hatch reveal**: `โมจี้เอ๊ย! …งืด ๆ!` (odd greeting + emote 0) — confirm the vocative `เอ๊ย` reads warm and cute at displayed size and fits one line with longer player names. Emote `*ดุ๊กดิ๊กดีใจ*` with asterisks and `หยาดน้ำค้างเหรอ? ของเราหรือเปล่า?` are longer than English and wrap in the reveal card; adjust emote wording only if clipping occurs, keeping Thai letters and the playful register. Greeting even is `{name}… {name} {emote}`; odd is `{name}เอ๊ย! {emote}`.
7. **Companion overlay**: kicker `เพื่อนคู่ใจ`, `สวนเต็ม ๆ`, `สวนเงียบ ๆ`, status line built from rarity + bond + rate (`หายาก · เพื่อนซี้ · +12/นาที`, or `… · พักผ่อนอยู่`); check separator spacing at small width and that the line does not collide with the dew line (`ในสวนมีหยาดน้ำค้าง 1.2k`).
8. **Font/glyph risks**: `−` U+2212 in shop toasts (fallback to ASCII `-` if missing), `★` in the placement hint (`ช่องที่มี ★ จะทำให้แปลง 3×3 ครบพอดี`), `×` in `3×3` and size labels, `—` em dash, `…`, `ๆ`, `·`. Captures at Mini, Standard and Max will show any clipping of stacked Thai marks, especially in compact bold labels such as `ครั้ง`, `เต็มที่`, `เร็ว`, `ขึ้น`, `เพิ่ม`, `ใกล้`, `น้ำค้าง`.

### 7.2 Linguistic taste (human Thai reviewer)

1. **Wishing register**: `ขอพร` (Wishes, panel/CTA), `คำขอพร` (resource), `ตั๋วขอพร` (ticket), verb `ขอพร`, classifier `ครั้ง`, `การันตี` for pity. This was revised from `คำอธิษฐาน`/`ตั๋วอธิษฐาน` for warmth and dock fit; confirm a native reviewer likes `ขอพร` as the panel title and `การันตี…ขึ้นไป` in pity lines (`การันตีมหากาพย์ขึ้นไป` when `{rarity}` is `มหากาพย์`; `การันตีระดับตำนานขึ้นไป` when `ระดับตำนาน`). A human may prefer `อย่างน้อย…` or a prefix-free phrasing.
2. **Bond and friendship pair**: `ความผูกพัน` (player with a creature) versus `มิตรภาพ` (creature with creature); levels `เพื่อนซี้` versus `เพื่อนรู้ใจ`/`แยกกันไม่ออก`. Confirm playful `เพื่อนซี้` fits the warm tone and that `เพิ่งรู้จัก` works as the "Just met" label in `คุณกับ {name} เพิ่งได้รู้จักกันแล้ว`.
3. **Poetic names** (original choices, not literal glosses): skins such as `เสื้อกันฝนชวนเดิน`, `โกโก้ข้างเตาผิง`, `นักอบเปื้อนแป้ง`, `ตราเลวีอาธาน`, `หนูโทรลล์เหมันต์`, `แสงแรกของ AI`, `คอนเฟตตีปัง`, `ผู้ถักทอดาว`, `หุบเขาหน้ากาก`, `ขบวนแห่สหัสวรรษ`; native looks such as `เขาอำพัน`, `กลีบจันทร์`, `พีชหูตก`, `มอสบั้น`, `งั่มโคลน`, `อำพันราชัน`; habitat and tile names such as `ป่าร่มเงา`, `สุสานพระจันทร์`, `ภูเขาไฟนิทรา`, `ถ้ำผลึกแสง`, `ทุ่งหิมะ`, `ลานทีออฟ`, `แอ่งน้ำอุปสรรค`, `โคนรังบนเสากระโดง`, `ฟันสีเข้มแห่งแก้วโบราณ`. All are internally consistent and short; a human may want to swap individual flavour names (e.g. `ตราเลวีอาธาน` may be less familiar than a plainer Thai description; `อายัน` is literary). Any swap should be applied in `content-collection.json`/`content-creatures.json` and `GLOSSARY.md` together.
4. **Talents and personalities**: `ชาวสวน` (Gardener), `นักสำรวจ` (Explorer), `คนรักสายน้ำ` (Water Lover), `คนให้ความอบอุ่น` (Comforter), `นักฝัน` (Dreamer), `นักท่องราตรี` (Night Wanderer), `นักหาขุมทรัพย์` (Treasure Finder). Summaries and quirks are free, idiomatic Thai (see `dialogue.json`); a native reviewer should read the seven personalities as a set for distinct rhythm and humour, and check that the bestiary descriptions (`ภูตป่าน้อย`, `ชาวทุ่งหญ้า`, `ชาวสระน้ำ`, `ภูตน้อยแห่งเตาผิง`, `ชาวเมฆ`, `นักร่อนกลางค่ำคืน`, `นักดมกลิ่นใต้ดิน`) sound coherent and lovable.
5. **Emotes and greetings**: `…งืด ๆ!`, `เจี๊ยบ ๆ!`, `*ดุ๊กดิ๊กดีใจ*`, `หืม! กลิ่นใหม่นี่นา!`, `หยาดน้ำค้างเหรอ? ของเราหรือเปล่า?`, `โอ๊ะ! สวัสดี สวัสดี!`; even `{name}… {name} {emote}`, odd `{name}เอ๊ย! {emote}`. Confirm cuteness and that no emote is too long for the reveal card.
6. **Anchors**: `ui.shop.item.surprise` uses the user's first anchor exactly: **`มีอะไรมาเซอร์ไพรส์ด้วยล่ะ!`**. Its use as a fallback item label and aria is intentional. Anchors 2–3 are reflected in register rather than in a specific key because those English sentences are not catalog strings.
7. **Trial-only wording** (`trial.label`, `trial.banner`, `ui.journal.trialNote`, `ui.common.trial.*`): Thai says `เศรษฐกิจฉบับทดลอง` / `ทดลอง` / `ตัวอย่างทดลอง`; if the trial label changes in the profile, re-sync and re-read the sentence around `{trial}`.
8. **`เพื่อนคู่ใจ` for Companion** and the separate tray framing `มุมอบอุ่น` for "Cozy"; check that a human finds the distinction clear. `สวนเต็ม ๆ` for "Full garden" is deliberately casual; `สวนทั้งสวน` is the fallback if it reads too colloquial.
9. **`ลุค` versus `สไตล์`**: `ลุค` was chosen as the everyday Thai word for a look; `สไตล์` is not used. `แฟชั่น` appears only as the capsule/category name (`แคปซูลแฟชั่น`, `ลุคแฟชั่น`). Confirm the `แคปซูลแฟชั่น` ↔ `ลุค` relationship is clear, especially on the Style Capsule card (`ลุคใหม่สำหรับเพื่อน ๆ ของคุณ…`).

### 7.3 Source and standard observations for the lead (not Thai defects)

1. **`ๆ` spacing in `LOCALIZATION_STANDARD.md` §7** says "`ๆ` without a preceding space", which conflicts with standard Thai usage, the user's own quality anchors (`เรื่องดี ๆ เกิดขึ้นนะ`) and those anchors' instruction to follow Thai `ๆ` spacing conventions. The Thai catalogs and glossary consistently use **space before `ๆ`, none after** (`ดี ๆ`). Recommend correcting the standard line to match the anchors so future locales and editors do not introduce `ดีๆ`.
2. **`นะคะ` in the standard's voice guidance**: the standard mentions `นะคะ` "where a warm nudge fits"; the user's brief says to avoid ครับ/ค่ะ overuse in UI labels. The Thai catalogs use no ครับ/ค่ะ/นะคะ anywhere; warmth comes from `นะ`, `น้า`, `ล่ะ`, `สิ`, `เลย`, `เอ๊ย`, `จ้า` (in `เจ้าตัวน้อย`, not as a sentence-final particle). If the Product Owner wants occasional `นะคะ` in gentle nudges, that is a human style decision to record in the glossary before editing.
3. The English fallback `ui.collection.slot.unknown` `???` is kept as a language-neutral symbol. If the Product Owner prefers Thai words there (`ยังไม่พบ`), English and Thai should change together, with the aria already saying `ลุคของ {family} ที่ยังไม่พบ`.
4. `ui.habitat.decor.home` = "home in your world" is an odd standalone place value in English (`Placed at home in your world`); it composes fine in Thai (`วางอยู่ที่บ้านในโลกของคุณ`), but the English owner may want a different phrasing.

### 7.4 Name-list composition (the celebration limitation was resolved during the pass)

1. **Celebration `{names}` — resolved; no longer a limitation.** Earlier in the pass, `celebration.*.line` received a list pre-joined by English `joinNames()` (`A, B and C`), so Thai lines could show `มีโกะ and โมจิ …` for 2+ guests. content-engineer fixed the pipeline before handoff: `LocalizedMessage` params accept raw name lists (`readonly string[]`), `src/world/player.ts` / `applyCelebration` and the celebration journal entry emit raw guest names, and `localizeMessageParams` → `joinLocalizedNames()` in `src/i18n/content.ts` joins them at render time. Thai now joins a pair with `กับ` (`Pip กับ Fern`) and three or more as `A, B และ C` (`Pip, Fern และ Bramble`; four: `Pip, Fern, Bramble และ Moss`); one guest is unchanged; player-entered Thai or mixed-script names pass through verbatim (`เจ้าตัวน้อย, Mochi และ โมจิ`); English keeps the exact legacy `joinNames()` shape. The Thai `{names} …` templates were left untouched and render correctly (e.g. `Pip กับ Fern นั่งปิกนิกกันเล็ก ๆ ในสวน`). Verified in `tests/journalMessages.test.ts`, which asserts the Thai 1/2/3/4-guest renderings, mixed-script names, absence of English "and", and absence of raw `{` or key leakage; that file passed **20/20** on re-run at 17:29 (+07), `node tools/i18n-check.ts` stays **PASS** (th-TH 1,527/1,527), and content-engineer reports full `npm run check` exit 0 (115 files / 1,342 tests).
2. **Offline report is structured** (`journal.message.offline`: raw `{a}`, `{b}`, `{c}` plus counts): Thai joins names with `กับ` / `และ` itself and renders cleanly; content-engineer added a Thai rendering test covering name pass-through and digit integrity. `{a} {b} และ {c}` intentionally has no comma and does not use the array-joining path.
3. **Other name lists checked:** `ui.collection.skin.wornBy` receives a comma/`+N` joined list (`มีโกะ, โมจิ +1`), which is language-neutral; `ui.common.loves` joins short activity phrases with `, `, which reads naturally after `ชอบ`; the English-only `journal.ts` fallback `text` is not the Thai display path because the structured `message` replaces it. No action needed unless the English sources change.
4. **Rarity labels inside guarantee sentences:** `{rarity}` can be `มหากาพย์` (no leading `ระดับ`) or `ระดับตำนาน`; the Thai patterns `การันตี{rarity}ขึ้นไป` / `การันตี{rarity}ขึ้นไปทำงานแล้ว` were chosen to read acceptably with both. A human may still prefer another construction; see §7.2 item 1.

---

## 8. Sign-off status

| Role / record | Status |
|---|---|
| Thai editor self-review (this record) | **Done for the 1,527-key snapshot** — automated parity/ICU green, self-review fixes applied, open items listed in §7 |
| Automated localization gate `node tools/i18n-check.ts` | **PASS** at 2026-12-18 17:21 (+07), after both English owners declared final: findings 0, errors 0, warnings 0, exit 0, th-TH 1,527/1,527 (100.00%), parity 26/26 files, 0 problems, **12** identical values (11 canonical/brand/symbol + 1 pure placeholder template required by the shell test), 0 disallowed-script characters. |
| Targeted localization tests | `tests/contentLocalization.test.ts`, `tests/dialogueLocalization.test.ts`, `tests/localization.test.ts`, `tests/localizationTools.test.ts`, `tests/shellLocalization.test.ts`: **5 files / 62 tests passed** (17:22 +07), including the shell preset-format assertion; `tests/journalMessages.test.ts` (including the Thai celebration name-joining renderings for 1/2/3/4 guests and mixed-script pet names): **20/20 passed** (17:29 +07). content-engineer reports full `npm run check` exit 0 (115 files / 1,342 tests); the full gate remains the lead's. |
| Human Thai linguistic review (native speaker / Product Owner) | **Pending — not performed; not claimed.** Use §7.2 and read the catalogs as a whole, read-aloud, especially dialogue, events, reveal and settings paragraphs. |
| Real-render Thai visual acceptance (Electron, Mini/Standard/Max, DPI, Noto Sans Thai) | **Pending — owned by the lead/ui-engineer visual workstream (`VISUAL_VERIFICATION.md`); not claimed here.** Use §7.1; screenshot-driven Thai tweaks welcome. |
| Product Owner / content approval | **Pending — nothing approved by this record.** Automated green is not human approval. |
| Re-sync trigger | Any English catalog change after 2026-12-18 17:21 (+07), or any new `locales/en-US/*.json` key/file, requires a Thai sync, a re-run of the gate and an update to this record. |

*Prepared by **thai-editor** for the DIORAMATES localization task, 2026-12-18 (+07).*
*** End Patch
