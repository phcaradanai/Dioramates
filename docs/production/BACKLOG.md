# Dioramates — Persistent Production Backlog

Canonical backlog established in R00 (2026-12-16) because no production backlog existed. Existing [docs/techniques/BACKLOG.md](../techniques/BACKLOG.md) is technique-research-specific and left in place. IDs are stable. Statuses distinguish resolved technical work from open risk; resolved items remain for audit provenance. Severity follows the master directive: P0 data loss/security/critical integrity; P1 core/release/trust failure; P2 non-critical defect or optimization; P3 optional improvement.

Last updated: 2026-12-17 after continuation 21 on feat/continuation-21: BL-0037 runtime/Studio reference-board bundle separation implemented (ADR 0053) — production dist −48,377,386 B / −32 files and portable exe −38,938,789 B with Studio board build preserved. C20 BL-0034/0036 and C19 BL-0033/35 remain implemented/resolved in the local candidate. BL-0022 performance matrix/tree A/B/B01–B07/soak remains open; BL-0026 balance, BL-0030/32 wording/celebration and BL-0025 signing/release human decisions remain.

## BL-0001 — Unreadable, schema-invalid or unsupported-version save silently replaced by a writable fresh game

- Status: Resolved (technical, 2026-12-16)
- Severity: P0
- Phase: R01
- Decision References: E03, E12; G02, G12, G13
- Category: Bug
- Owner: lead orchestrator
- Date Discovered: 2026-12-16
- Affected Systems: electron/main.cjs, electron/preload.cjs, new electron/save-store.cjs, src/desktop/main.ts, src/desktop/desktop.css
- Observed Behavior: Unparseable save.json was copied to save.corrupt-*.json but the game still booted fresh and autosaved over primary. Schema-invalid or future saves got only a renderer localStorage copy and a toast that was not visible; no recovery barrier existed. Baseline repro: Mossy/4 dew became 0 creatures/0 dew/onboarding welcome with no visible notice; primary overwritten after next action.
- Expected Behavior: Never silently reset or overwrite a save that cannot be read. Preserve exact bytes, restore a verified previous good backup when available, and otherwise pause writes until the player explicitly chooses a fresh garden.
- Reproduction Steps: Baseline: start app with truncated save.json (or valid JSON with invalid settings.sound/version 4), observe fresh onboarding and primary replacement after clicking. Evidence reports/production/r00-baseline/corrupt-save-repro.json.
- Evidence: Baseline repro above; fixed evidence reports/production/r01-save-guardian/save-guardian-evidence.json (13/13 checks), screenshots 01-recovered-from-backup.png, 02-unreadable-save-gate.png, 03-fresh-garden-after-choice.png; unit tests tests/saveStore.test.ts and tests/offlineClock.test.ts.
- Root Cause: Validation failure, missing file and unreadable data were conflated into a fresh writable state; persistence had no verified default and no explicit player consent boundary.
- Attempted Solutions: SaveStore.load quarantines byte-exact copy, restores verified backup, else returns unreadable; desktop gate marks #pb-ui inert, blocks persist and periodic autosave, focuses explicit Start a fresh garden; renderer-rejected plausible primary is separately quarantined through pb:save-rejected.
- Impact: Eliminates silent overwrite path and gives player a clear recovery choice; backup corruption/quarantine remains recoverable from player-data folder.
- Blocking Scope: R01 save boot; all downstream persistence. Does not block unrelated UI work.
- Dependencies: R00 baseline; Electron IPC/preload.
- Proposed Resolution: Implemented in feat/r01-save-guardian; future work extends to durable command receipts (BL-0011).
- Acceptance Criteria: Truncated primary with backup restores; unreadable primary untouched across autosave interval until explicit choice; quarantine byte-equal; fresh start requires click. All met in real Electron run.
- Human Decision Required: No for technical fix; Human may review recovery UX look.
- Next Action: Keep regression evidence in CI; integrate verified slice; address BL-0011 next.

## BL-0002 — No validated previous-good backup, restore path or pre-migration raw legacy copy

- Status: Resolved (technical, 2026-12-16)
- Severity: P1
- Phase: R01
- Decision References: E03, E12; G02
- Category: Bug
- Owner: lead orchestrator
- Date Discovered: 2026-12-16
- Affected Systems: electron/save-store.cjs, electron/main.cjs, save.json lifecycle
- Observed Behavior: Baseline only wrote an optional corrupt copy when JSON.parse failed; valid previous versions were overwritten with no backup; nothing read a backup back.
- Expected Behavior: Rotate previous good primary to a verified backup before replacing; restore that backup on unreadable primary; preserve raw legacy bytes before first migrated write.
- Reproduction Steps: Baseline save twice then corrupt primary: no save.backup.json existed. Fixed unit test writes raw v2, loads, saves migrated v3 and inspects raw backup.
- Evidence: tests/saveStore.test.ts (rotation, truncated recovery, structural-invalid recovery, missing primary recovery, raw legacy backup, unique quarantine), real Electron r01 evidence.
- Root Cause: No storage lifecycle for backups; writeJSON replaced one file only.
- Attempted Solutions: SaveStore writes save.backup.json atomically from plausible primary before replace; load tries backup if primary fails; only shell-plausible saves rotate; corrupt primary never becomes backup; future zod-rejected primary handled by rejectPrimary. Quarantine uses timestamp plus collision suffix.
- Impact: Recovers last good state instead of losing progress; backup is previous or equivalent latest valid state because rapid player events can rotate multiple times.
- Blocking Scope: None after verification.
- Dependencies: BL-0001.
- Proposed Resolution: Implemented and tested.
- Acceptance Criteria: Backup rotation, restore byte equality, legacy raw preservation, corrupt primary excluded from rotation—all unit/real-runtime checks pass.
- Human Decision Required: No.
- Next Action: Extend to multi-generation backup/restore UI only if evidence shows need.

## BL-0003 — Non-atomic fallback could overwrite live save and write failures were invisible

- Status: Resolved (technical core, 2026-12-16)
- Severity: P1
- Phase: R01
- Decision References: E12; G02, G10
- Category: Bug
- Owner: lead orchestrator
- Date Discovered: 2026-12-16
- Affected Systems: electron/main.cjs readJSON/writeJSON/pb:save, electron/preload.cjs, src/desktop/main.ts
- Observed Behavior: On rename error baseline copied temp over live primary in place with no fsync; one-way save IPC gave renderer no failure feedback.
- Expected Behavior: Temp write + flush + atomic rename only; failed write preserves old primary and backup; player is alerted if saving fails.
- Reproduction Steps: Audit unit fault injection; tests/saveStore.test.ts atomic replacement tests simulate EBUSY on primary rename and exhaust retries.
- Evidence: tests/saveStore.test.ts 17 tests; npm run check 72 files/834 tests pass; src/desktop/main.ts onSaveStatus toast.
- Root Cause: copyFileSync fallback was non-atomic; no flush barrier/status channel.
- Attempted Solutions: writeFileAtomic opens temp, writes, fsync, closes, retries transient rename errors up to 3, fsyncs directory best-effort, removes temp on failure; SaveStore aborts before primary on backup failure; shell sends pb:save-status failure; renderer shows gentle warning toast; successful interval retries.
- Impact: Greatly reduces truncation risk and makes failure visible. No durable command acknowledgement yet (BL-0011).
- Blocking Scope: None for this defect.
- Dependencies: BL-0002.
- Proposed Resolution: Implemented. Remaining acknowledged commit contract tracked separately.
- Acceptance Criteria: Fault-injected rename failure leaves primary/backup readable and no temp leftovers—passed.
- Human Decision Required: No.
- Next Action: BL-0011 for commit-before-confirm.

## BL-0004 — Bottom dock had no surface and internal preview badge overlapped navigation

- Status: Resolved (2026-12-16)
- Severity: P1
- Phase: R07 (discovered R00)
- Decision References: E12, R07; G07, G08
- Category: UX
- Owner: lead orchestrator
- Date Discovered: 2026-12-16
- Affected Systems: src/desktop/player/ui.css, src/desktop/main.ts, src/desktop/desktop.css
- Observed Behavior: Unselected dock labels rendered dark text directly on transparent desktop (~1.4:1 on dark wallpaper); badge “candidate preview · not yet approved” covered Habitat/Settings at 460×430.
- Expected Behavior: All dock tabs sit on consistent high-contrast cream surface; internal governance status is not painted over player controls.
- Reproduction Steps: Baseline screenshot 01-fresh-launch.png and 09-13 panels; compare fixed 01-fresh-launch-460.png.
- Evidence: reports/production/r00-baseline/visual/01-fresh-launch.png vs reports/production/r07-player-polish/visual/01-fresh-launch-460.png; ui-evidence.json metrics dockBg rgba(255,250,242,0.96), dock rect [76.2,382,307.5,38], badge text empty/not shown.
- Root Cause: .pb-dock omitted from shared cream surface rule; updateBadge pinned internal channel notice bottom-right over dock.
- Attempted Solutions: Added .pb-dock to cream surface rule; removed preview/fallback badge from game HUD (tray/Studio still report content state); moved error badge top-right above dock; compact media query at ≤350px.
- Impact: Player can read and click all tabs on any backdrop; world no longer carries developer preview language.
- Blocking Scope: None.
- Dependencies: None.
- Proposed Resolution: Implemented.
- Acceptance Criteria: Dock surface present, dock and every tab within viewport at 460/340/260, badge absent—all real Electron checks passed.
- Human Decision Required: Human visual review still pending for overall UI; no change to approved art.
- Next Action: Observe in owner visual review.

## BL-0005 — Core action, rarity and status colors failed contrast

- Status: Resolved for audited tokens (2026-12-16)
- Severity: P1
- Phase: R07 (discovered R00)
- Decision References: E12; G07
- Category: UX
- Owner: lead orchestrator
- Date Discovered: 2026-12-16
- Affected Systems: src/desktop/player/ui.css, src/desktop/player/index.ts
- Observed Behavior: White on primary #6fb7d6 = 2.23:1; rarity chip pastel text = ~1.4–2.0:1; white on coral badges = 2.88:1; muted/tan/owned/disabled text ~2–3.9:1; focus ring 1.92:1.
- Expected Behavior: Action labels, rarity chips, status copy and focus indicators legible at companion size on cream/translucent surfaces.
- Reproduction Steps: Inspect screenshots 06-hatch-reveal, 09-panel-eggs, 10-panel-collection, 13-panel-settings baseline vs fixed.
- Evidence: Computed ratios in docs/production/QA/QA_REPORT_2026-12-16.md; ui.css tokens; screenshots 06/09/10/11/13 at 460 and compact sizes.
- Root Cause: Pastel palette hexes used directly as text/background pairs; low-opacity disabled rules.
- Attempted Solutions: Darkened action/selected accent #2f7d9c (white 4.63:1, hover #266b86 5.95:1), coral #c74458 (4.78:1), muted #6f5e56 (5.92:1), warn #8a6547 (5.01:1), success #4d7841 (4.95:1), disabled #766a63 on cream (5.04:1), dark focus #0f5068 (8.54:1), chip dark ink #3b2f2b on tinted surface with border; thicker progress track/fill; disabled controls opaque and readable.
- Impact: Noticeably clearer rating chips, CTAs, secondary labels; full WCAG AA audit including live translucent composites not yet performed and remains in BL-0018.
- Blocking Scope: None.
- Dependencies: None.
- Proposed Resolution: Implemented in CSS tokens.
- Acceptance Criteria: Audited foreground/background ratios meet ≥4.5:1 normal text or ≥3:1 focus/large; real screenshots inspected. Met for token pairs documented.
- Human Decision Required: Visual review only; not an art approval.
- Next Action: Include full contrast audit in next accessibility polish.

## BL-0006 — Corrupt-save recovery looked identical to an ordinary fresh start

- Status: Resolved (2026-12-16)
- Severity: P1
- Phase: R07/R01 (discovered R00)
- Decision References: E12; G02, G07
- Category: UX
- Owner: lead orchestrator
- Date Discovered: 2026-12-16
- Affected Systems: src/desktop/main.ts, src/desktop/desktop.css, src/desktop/player/index.ts
- Observed Behavior: Baseline recovery warning targeted legacy #hud toast not the player overlay; repro capture showed normal fresh onboarding with no notice. Silent loss appeared as clean first run.
- Expected Behavior: Player receives clear, honest recovery messaging: restored backup notice, or persistent modal gate before any fresh start.
- Reproduction Steps: Baseline scripts/views; fixed real Electron scenarios in reports/production/r01-save-guardian/save-guardian-evidence.json.
- Evidence: Fixed screenshots 01-recovered-from-backup.png (“Welcome back — we restored your last good garden.”), 02-unreadable-save-gate.png (“Save recovery / Your garden is safe…”), 03-fresh-garden-after-choice.png; checks passed.
- Root Cause: Recovery message used legacy hidden HUD and only for schema-invalid parsed object; no state machine for recovery outcomes.
- Attempted Solutions: mountPlayerUi returns toast/refresh handle; SaveStore.load recovery returned through init; recovered-from-backup toast shown; unreadable/world.saveCorrupt shows role=alertdialog modal gate with inert underlying UI, focus on explicit button, no writes until click, then fresh garden and confirmation toast.
- Impact: Player is never silently surprised by reset; can choose to preserve corrupted data for manual recovery.
- Blocking Scope: None.
- Dependencies: BL-0001, BL-0002.
- Proposed Resolution: Implemented.
- Acceptance Criteria: Visible recovery notice and modal barrier verified in real Electron at 460×430; autosave does not overwrite while gated (21 s wait). Passed.
- Human Decision Required: UX look review; technical behavior verified.
- Next Action: None for baseline defect.

## BL-0007 — Sheets, cards and toast clipped or covered chrome at supported companion sizes

- Status: Resolved for measured layouts (2026-12-16)
- Severity: P2
- Phase: R07
- Decision References: E12; G07
- Category: UX
- Owner: lead orchestrator
- Date Discovered: 2026-12-16
- Affected Systems: src/desktop/player/ui.css
- Observed Behavior: Content-box sizing made sheets wider/taller than viewport at 340/260; Settings sheet covered dew pill and clipped top at 460; onboarding card overlapped pill at 260×240; invisible toast remained pointer-interactive; native scrollbar heavy.
- Expected Behavior: All chrome and sheets fit supported windows 260×240 to 640×600; controls remain usable/scrollable; hidden UI cannot intercept clicks.
- Reproduction Steps: Real Electron resizing through 460×430, 340×320, 260×240, 640×600 via tools/evidence/r07-player-polish.mjs; evidence reports/production/r07-player-polish/ui-evidence.json.
- Evidence: 18/18 checks pass; screenshots 13, 15–20; metrics sheet/dock/pill rects all within viewport; no horizontal overflow; settings uses height 328 at 460 and 480 at 640; sheet/floating-toast bottom y370 leaves 6px above rim badges y376–392; inline panel feedback verified at 340; toast visibility hidden/pointer-events none when not shown.
- Root Cause: Default content-box; fixed max-height not reserving top chrome; opacity-only hide; nowrap toast/hint assumptions.
- Attempted Solutions: Global border-box within #pb-ui; sheet width/height bounding with bottom 50 and top clearance; wider/taller Settings sheet using border-box and extra height at ≥560px; compact dock/pill at ≤350px; compact card below pill at ≤280px height; thin styled scrollbar; wrapping toast/hint; visibility/pointer-events controlled by .show; top-right toast repositioning under pill at ≤360px.
- Impact: Companion window resizable across full declared range without clipped primary chrome or blocked world clicks.
- Blocking Scope: None; density still in BL-0018.
- Dependencies: None.
- Proposed Resolution: Implemented.
- Acceptance Criteria: Rect checks and scroll at all tested sizes passed; inspected screenshots show no overlap at 260/340/460/640.
- Human Decision Required: Visual polish review pending.
- Next Action: BL-0018.

## BL-0008 — Hatch reveal exposed raw variant code and washed out the card

- Status: Resolved (2026-12-16)
- Severity: P2
- Phase: R07
- Decision References: E12; G07, G08
- Category: UX
- Owner: lead orchestrator
- Date Discovered: 2026-12-16
- Affected Systems: src/desktop/player/index.ts, src/desktop/player/ui.css
- Observed Behavior: Baseline reveal showed “CIN-006 · first of its look” under creature name because variant lookup only read legacy Curlet schema and fell back to raw id; strong white shine overlay washed text mid-capture.
- Expected Behavior: Player sees friendly look name from native family catalog; text stays readable through reveal; no internal art codes.
- Reproduction Steps: Baseline 06-hatch-reveal.png; fixed tools/evidence/r07-player-polish.mjs inspects reveal text; real checks confirm no [A-Z]{3}-### code.
- Evidence: Fixed screenshot 06-hatch-reveal-460.png; ui-evidence.json reveal text “Uncommon | Pip | Blue Lagoon · first of its look | …mrrp! | Say hello” (repeat capture rolled Sootkin); ui tests check regex absence.
- Root Cause: content.creature.variants legacy lookup did not include content.families.families[species].variants labels; shine opacity .75.
- Attempted Solutions: Resolve native family variant label first, filter code-like labels, fallback 'New look'; reduce decorative shine opacity from .75 to .36 while keeping pointer-events none; rarity chip contrast changed under BL-0005.
- Impact: More delightful and understandable hatch moment.
- Blocking Scope: None.
- Dependencies: None.
- Proposed Resolution: Implemented.
- Acceptance Criteria: Friendly label shown, no internal code, reveal still polished—passed actual Electron capture; human visual approval pending.
- Human Decision Required: Art/UX review, no art asset changed.
- Next Action: None.

## BL-0009 — Clock rollback could re-open offline grant window; sub-minute gaps forfeited

- Status: Resolved (2026-12-16)
- Severity: P2
- Phase: R01
- Decision References: E12; G02, G03
- Category: Bug
- Owner: lead orchestrator
- Date Discovered: 2026-12-16
- Affected Systems: src/core/economy.ts, src/desktop/main.ts
- Observed Behavior: Baseline Ledger.tick wrote lastSeen=now unconditionally and catchUp rewrote lastSeen=Date.now(), so moving OS clock back then forward replayed capped offline grant; gaps ≤60s were dropped while watermark advanced.
- Expected Behavior: Wall-clock watermark never moves backward; each real elapsed gap credited once, including short absences; moving clock forward again cannot duplicate grant.
- Reproduction Steps: Unit probe in tests/offlineClock.test.ts simulates 12 h grant, tick at clock 0, reconcile at 0 and same future instant, then one genuine minute; sub-minute 45 s credited.
- Evidence: tests/offlineClock.test.ts 3 tests pass; full check 72 files/834 tests exit0. main.ts catchUp uses ledger.reconcileOffline; frame catchUp threshold 5 s (from 60 s) captures laptop sleep gaps.
- Root Cause: Watermark was treated as latest observed clock rather than monotonic high-water mark; arbitrary 1 min grant threshold discarded sub-minute credit.
- Attempted Solutions: Ledger.tick advances lastSeen only if finite and greater; reconcileOffline credits points if >0 and uses Math.max(lastSeen, now); catchUp grants all positive points, reports only longer returns; rawGap threshold 5000 ms.
- Impact: Removes repeat offline exploit and forgives short absence. Clock rollback gives no UI notice yet (BL-0013).
- Blocking Scope: None.
- Dependencies: None.
- Proposed Resolution: Implemented.
- Acceptance Criteria: Unit tests prove no double grant and sub-minute credit; full suite green. Met.
- Human Decision Required: No for technical rule; economy trial values unaffected.
- Next Action: BL-0013 tiny edge policy.

## BL-0010 — Keyboard, focus and semantics gaps in player UI

- Status: Resolved for scoped baseline P2 findings (2026-12-16)
- Severity: P2
- Phase: R07
- Decision References: E12; G07
- Category: UX
- Owner: lead orchestrator
- Date Discovered: 2026-12-16
- Affected Systems: src/desktop/player/index.ts, src/desktop/player/ui.css, src/desktop/desktop.css
- Observed Behavior: Clickable dew pill was a div role=status without keyboard activation; focus outline low contrast; dialog unlabeled; settings rerender destroyed focused chip and dropped keyboard focus; several controls 20–22px high; scrollbars bright.
- Expected Behavior: Keyboard-activatable pill, labeled dialog, visible high-contrast focus, focus restored after rerender or close, larger hit areas, accessible egg progress semantics.
- Reproduction Steps: Inspect baseline DOM/CSS and audit report; fixed real check clicks Medium in settings and reads activeControl graphicsQuality/medium after rerender; metrics pillTag BUTTON.
- Evidence: reports/production/r07-player-polish/ui-evidence.json checks for pillTag, focusAfterChip, hidden toast, no errors; ui.css changes.
- Root Cause: Mouse-only div affordance; focusFirst only when sheet lacked focus; old pastel focus color; fixed small padding.
- Attempted Solutions: Pill now native button with aria-label; egg bars role=progressbar aria-valuemin/max/now/text; sheet role=dialog aria-labelledby pb-sheet-title and h3 id; renderSheet snapshots active data-control/value/action/setting and restores focus to equivalent control; dock button refocused on close/Escape; primary action buttons min-height 32, chips 28, dock tabs 30, toggles 40×24, markers 28, buy 28; dark focus outline; thin scrollbar.
- Impact: Keyboard and switch users can operate core controls with visible focus; settings adjustments no longer lose place.
- Blocking Scope: None; comprehensive audit/targets 44px optional in BL-0018.
- Dependencies: None.
- Proposed Resolution: Implemented, basic focus/keyboard semantics verified; no full screen-reader/blind test performed.
- Acceptance Criteria: Pill is BUTTON, settings retains focus after chip click, dialog labels exist in code/CSS, visibility checks pass. Met.
- Human Decision Required: No; formal accessibility review still wise.
- Next Action: BL-0018.

## BL-0011 — Transaction receipts, idempotent commands and commit-before-success acknowledgement

- Status: Resolved (technical core local command boundary, 2026-12-16; bounded local receipts only — remote/service authority remains R04/R10 work)
- Severity: P1
- Phase: R01 / R04 / R10
- Decision References: E03, E05, E06, E12; G02, G04, G12
- Category: Architecture
- Owner: lead orchestrator (Workstream B)
- Date Discovered: 2026-12-16
- Date Resolved: 2026-12-16 (local core)
- Affected Systems: src/core/economy.ts SaveState v4/parseSave/migrations, src/world/player.ts GamePlayer command runner, src/desktop/main.ts commit hook/offline catch-up, electron/main.cjs pb:save-sync, electron/preload.cjs writeSaveSync, electron/save-store.cjs v4 guard
- Observed Behavior (baseline): buy/hatch/exchange mutated memory and notified UI immediately; persistence was fire-and-forget. Retries could not be distinguished from deliberate purchases; repeated colour reroll charged again; crash before snapshot could roll back displayed progress.
- Expected Behavior: Each value-bearing command has an operation ID; state change plus durable receipt commits atomically and is acknowledged before success events/UI; retry returns stored result without double charge/grant; crash recovery gives consistent old-or-new state.
- Evidence: [R01_TRANSACTIONS.md](R01_TRANSACTIONS.md); ADR `bible/decisions/0045-save-v4-transaction-receipts.md`; tests/transactions.test.ts (9 tests: ordering, replay, conflict, stored failure replay, rollback/retry, hatch rollback, relaunch roundtrip, exchange idempotency, bounded history, auto-key); tests/player.test.ts legacy v1/v3 migration + tests/saveStore.test.ts raw v3 backup and malformed v4 guard; real Electron `r01b-transactions-e2e.mjs` 13/13 checks including two real Shop clicks, raw v3→v4 migration backup, SIGKILL, relaunch, same-op replay/conflict and fresh-op purchase, 0 console/page errors; `r01b-offline-commit-e2e.mjs` for offline grant/watermark durability before notice; refreshed `r01-save-guardian-e2e.mjs` green. Evidence under reports/production/r01-transactions and r01-save-guardian.
- Root Cause: No operation identity/receipt ledger or synchronous commit boundary between shared GamePlayer logic and shell persistence.
- Attempted Solutions: Bumped SaveState to additive v4 receipts (max 128, nextSeq monotonic). `GamePlayer.runCommand` snapshots state, buffers events, fingerprints arguments, stores success or deterministic failure receipts, returns conflict on mismatched reuse, calls commit hook before flushing events; on hook/IPC failure restores state/roster/scene/presentation, emits nothing and returns reason `storage`. Shell `pb:save-sync` uses existing atomic SaveStore.save. `catchUp` saves offline grants/watermark before announcing them and rolls back on failed ack. Existing auto-keyed callers are safe; explicit opIds supported for buy/hatch/exchange/advanceOnboarding. IPC sends failed-commit status toast; periodic snapshot failure reporting preserved.
- Impact: Purchase, onboarding egg, hatch, duplicate exchange/dew, placement, activation and dressing cannot show success before durable local commit; retries/relaunches do not double-apply. Measured real click→disk observation 54 ms including Playwright/UI overhead (not a pure fsync microbenchmark).
- Blocking Scope: No longer blocks local R01 command integrity or R04 local draw/history design. Does not provide server-side/atomic real-money authority (R10) or multi-process concurrency.
- Dependencies: BL-0003 SaveStore done. R02/R10 online contracts can adopt explicit operation IDs and server receipts. BL-0012 shell guard parity was extended and tested for v4; generating one validator from the canonical schema remains separate P3 work.
- Acceptance criteria met locally: retry shows one charge/one grant; duplicate returns stored result; conflicting op reuse rejected without side effects; failed commit rolls back with no events and can be retried; SIGKILL after commit + relaunch preserves exact state/receipts; raw v1/v2/v3 saves migrate additively. Not claimed: hardware power-loss certification, kill at every fsync syscall, multi-process concurrency, or receipts for passive ticks/rename/settings.
- Residual limits / follow-up: receipts bounded (an op evicted after 128 newer commands is no longer deduplicated); replay intentionally emits no repeated reward animation; default UI uses generated auto-keys (explicit caller-supplied keys used by API/E2E), so a future UI-level retry queue would pass stable opIds explicitly; local fsync latency on slow/removable disks was not benchmarked; server-authoritative commerce remains future R10 scope.
- Human Decision Required: No for local-only idempotency; yes for any future monetization semantics.
- Next Action: Carry local receipts into R02 save-contract review and R04/R10 server designs; keep real kill/relaunch + rollback tests in regression gates.

## BL-0012 — SaveStore shell guard duplicates a schema subset; renderer-rejected backup is trusted through shell guard on reload

- Status: Open
- Severity: P3
- Phase: R01 / R02
- Decision References: E12; G02
- Category: Architecture
- Owner: domain owner to assign
- Date Discovered: 2026-12-16
- Affected Systems: electron/save-store.cjs isPlausibleSave/rejectPrimary, src/core/economy.ts parseSave, pb:save-rejected, src/desktop/main.ts reload path
- Observed Behavior: Shell CJS cannot import the Zod TS schema, so isPlausibleSave mirrors supported v1/v2/v3 required shapes manually. Independent review found an unsafe-integer mismatch; lead fixed isInt to Number.isSafeInteger and added tests so those shapes are rejected by both sides. For a remaining hypothetical renderer-only rejection, rejectPrimary now quarantines the primary, restores a shell-valid guarded backup atomically, returns recovered-from-backup and renderer reloads. Residual edge: that restored backup is trusted through the shell guard, not re-validated by renderer before reload; if a future schema divergence made both primary and backup renderer-invalid while shell-valid, reload could cycle. This was not observed for supported v1/v2/v3; reject→reload browser half was reviewed statically/store half tested, not dedicated real Electron runtime.
- Expected Behavior: One canonical validation source or renderer-confirmed restored backup; future schema changes keep both layers in parity.
- Reproduction Steps: Audit current guard; tests/saveStore.test.ts unsafe-int case and custom-validator reject recovery case. No normal runtime reproduction for current schemas.
- Evidence: Independent save reviewer re-verification (all save blockers resolved; non-blocking hardening note); tests/saveStore.test.ts; electron/save-store.cjs lines around isInt/_read/rejectPrimary.
- Root Cause: Process boundary between Electron main CJS and TS/Zod renderer; deliberate lightweight guard mirrors shape to keep recovery available even if renderer cannot start.
- Attempted Solutions: Safe-integer parity, read-error distinction, verified quarantine, rejectPrimary backup restoration + renderer reload. No generated validator bridge yet.
- Impact: Low/narrow risk for future schema versions; maintenance burden to update guard alongside schema. Current supported saves covered by tests and actual runtime.
- Blocking Scope: Not blocking current slice; relevant to future SaveState v4/R02.
- Dependencies: R02 shared contracts; BL-0011 versioned receipts.
- Proposed Resolution: Generate plain JS guard from canonical schema or have renderer validate restored backup before commit; add cross-version fixture parity tests and a real-runtime reject→reload scenario.
- Acceptance Criteria: One schema source validates shell and renderer; exhaustive valid/invalid parity; future-version invalid primary+backup fails safely without reload loop; real Electron test.
- Human Decision Required: No.
- Next Action: Fold into R02/BL-0011 schema v4 contract work.

## BL-0013 — Residual offline/clock edges: short visible-frame suspensions not reconciled and clock rollback gave no notice

- Status: Resolved (technical, 2026-12-17)
- Severity: P3
- Phase: R01 / R08
- Decision References: E12; G02, G03, G13
- Category: Bug
- Owner: lead orchestrator
- Date Discovered: 2026-12-16; resolved 2026-12-17
- Affected Systems: src/desktop/main.ts frame loop/catchUp toast, src/core/economy.ts Ledger.reconcileOffline, tests/offlineClock.test.ts
- Observed Behavior: Frame loop reconciled only raw gaps >5000 ms; a 0.1–5 s suspend dropped up to ~4.9 s passive accrual. Clock rollback preserved monotonic watermark but player saw no explanation why offline dew paused.
- Expected Behavior: Reconcile abnormal visible-frame gaps above normal frame tolerance; keep watermark monotonic; surface an honest non-punitive clock anomaly notice without duplicating grants.
- Reproduction Steps: Unit `tests/offlineClock.test.ts` now includes a 1.2 s gap and rollback including partial 300 s catch-up; runtime frame threshold changed from5000 ms to250 ms. Real Electron clock-set testing not performed (would alter host clock; pure contract + toast code wired).
- Evidence: tests/offlineClock.test.ts **4 tests pass** (sub-minute credit, rollback signal12h/300s remainder, no duplicate grant,1.2s gap, normal tick); `reconcileOffline` returns optional `clockRollbackSeconds` only when behind watermark; `catchUp` toasts `The clock moved backwards — your garden is safe. Offline dew pauses until time catches up.` for rollback≥2s; rawGap>250ms invokes catchUp before normal update. Full gate in continuation03 QA.
- Root Cause: Hard-coded 5 s frame anomaly threshold; reconcile result did not expose rollback magnitude to HUD layer.
- Attempted Solutions: Lowered abnormal-gap threshold to250 ms (normal15fps frame≈67ms, so normal rendering unaffected); pure reconciliation already credits any positive gap once and keeps max watermark. Added optional rollback magnitude and gentle HUD notice; no new persistence/state field.
- Impact: Suspensions above250 ms no longer forfeit seconds of passive dew; tiny ≤250 ms jitter still rides normal dt (up to100 ms credited per frame, residual missed <0.15 s per isolated hitch). Rollback remains non-punitive and no longer silent; future watermark retained until time catches up, no double grants.
- Blocking Scope: None for this edge. Real OS clock changes/power suspend hardware behavior not independently runtime-tested; logic covered pure + boot offline grant covered real Electron previous cycle.
- Dependencies: BL-0011 local transactions/offline persistence done.
- Proposed Resolution: Implemented.
- Acceptance Criteria: 0.1–5 s visible gaps above tolerance reconciled once; rollback notice recorded; no duplicate offline grant; tests pass — met at250ms tolerance. Tiny sub-threshold gaps documented.
- Human Decision Required: No for technical bug; toast wording may be reviewed with visual copy.
- Next Action: Keep regression tests; include rollback notice check in future UI run if clock simulation via injected clock is added. No further work required now.

## BL-0014 — Live economy is legacy provisional MVP, not approved Generous Economy; deterministic simulation now available for candidate evaluation (live default unchanged)

- Status: In progress (reproducible R03 simulation + evidence delivered 2026-12-16; economy values remain provisional legacy until Human review/implementation)
- Severity: P1
- Phase: R03 (prerequisite R01–R02 contracts)
- Decision References: E02, E05, E09, E11; G03
- Category: Content / Architecture
- Owner: Workstream C simulation engineer / lead integration; final balance owner Human
- Date Discovered: 2026-12-16; simulation evidence 2026-12-16 continuation 02
- Affected Systems: tools/simulation/**, tests/r03Simulation.test.ts, docs/production/SIMULATION/{README,R03_SIMULATION_REPORT}.md, reports/production/r03-simulation/**; live content/economy.json, src/core/economy.ts, src/core/collection.ts, src/world/player.ts and Shop UI remain untouched legacy values
- Observed Behavior: Actual live config is provisional MVP v2: common base 10/min, multipliers 1/1.25/1.6/2.2/3, eggs meadow40/gilded120 identical pools odds, habitat240, style150, weights55/28/12/4/1, offline50%×8h, no activity/harmony/lucky shares, no trial Stardust/tickets. Candidate `r03-candidate-v1.0.0` in tools/simulation/configs uses approved direction trial values: 300/h common reference, 1/1.05/1.10/1.20/1.30 rarity, eggs600/habitat420/style600, weights50/28/15/6/1, creature epic+ pity20/legendary60, habitat theme rare+10/epic+20/legendary60, offline none/10%/15%, duplicate Stardust returns1/2/4/10/25, exchange10/20/40/100/250, optional experience prices1500..30000. It is labeled `direction-candidate-not-live`, SHA-256 `3afc481e…a72e48`; no live balance changed.
- Expected Behavior: Versioned validated candidate config separate from legacy; reproducible seeded simulation on actual approved catalogs plus synthetic full-base fixture; percentiles/completion/duplicates/spend/offline reported; Human selects final balance. Do not hot-swap unvalidated numbers or treat targets as deadlines.
- Reproduction Steps: `node tools/simulation/run-r03.ts` (Node v26.13.1, no new dependencies, ran 141.79 s exit0); `npx vitest run tests/r03Simulation.test.ts` 14/14 pass. Configs under tools/simulation/configs; raw digest in reports/production/r03-simulation/REPORT.md.
- Evidence: [SIMULATION/R03_SIMULATION_REPORT.md](SIMULATION/R03_SIMULATION_REPORT.md) + README + `reports/production/r03-simulation/{REPORT.md,summary.json,run-console.txt}`. **104 evaluated configurations × 10,000 seeds = 1,040,000 simulated runs**, each horizon365 days: 96 main cells (2 fixtures ×2/4/8/16h/day ×4 strategies ×offline0/10/15%) +8 sensitivity arms; deterministic results digest `9192757870df608f552fdff6cfe587cf4a153e11886849007a1f3f87e6eb49c0`; zero Dew/Stardust conservation failures; all main cells completed 10,000/10,000. Synthetic full-base = explicitly labeled synthetic 60 variants(C/U/R/E/L21/14/10/8/7)/18 themes×9=162 tiles/36 active tiles/12 creatures/60-style stress assumption; actual snapshot pins 52 approved+8 excluded provisional native variants, 18 eligible habitat rewards all provisional,8 currently acquirable styles=7 playable+1 provisional of60. **Synthetic 8h/day,15% offline:** collection-first P10/P50/P90/P95/P99=24.04/27.13/30.04/30.33/32.04 days, complete by day30 **88.4%**, core-excluding-synthetic-styles P50 21.04; balanced P50 **24.25**, by day30 **97.8%**; savings+creative P50 41.29, by day30 0.1%; experience-first P50 32.04, by day30 26.1%. Collection-first offline0→P50 35.13/by30 5.6%; offline10→29.21/56.2%; offline15→27.13/88.4%. At offline15, 2/4/16h P50=54.04/40.17/16.29 days; earlier completion by diligent/lucky players is accepted. Reference means: pulls1457.9, duplicates1196.3 (82.06% duplicate rate), Stardust earned/spent2662.9/2597.0, exchanges10.39, pity-forced events35.31 total; P50 lifetime earned754,304, final Dew561/2,971/11,025. **Actual snapshot is much smaller/unbound:** collection-first 8h offline15 P50 **14.13 days**, 100% by day30, mean pulls322.6; only51.7% reached separate36-tile/12-active milestone before stopping. This is not evidence of approved full-base readiness. Sensitivities at synthetic reference P50 days: creature egg650→28.17 (by30 73.5%); offline8h cap→30.29 (38.0%); expansion fees ×0→26.29, ×4→28.17, ×16→**188.04**; Stardust exchange disabled→35.29 (8.6%); deterministic same-mean luck→27.08 (89.1%).
- Root Cause: Runtime still uses original MVP schema/economy while approved direction requires new config/simulation/contracts; no prior simulator. Simulation results depend on modeling assumptions where approved direction lacks final mechanics.
- Attempted Solutions: Implemented deterministic PRNG/config validation/engine/statistics/markdown report and tests; evaluated candidate and sensitivities without touching live content or UI. Model assumptions explicitly labeled: lucky share realized as mean-preserving windfalls; uncapped offline baseline; hard-pity boundary; missing-in-rarity-first grant; dust redeem highest missing; mapping legacy provisional expansion fees350/800/1600 onto growth packages; ring-fenced strategy spending; synthetic style count. **Expansion fee uncertainty is the largest observed driver** (×16 =>188d).
- Impact: Around-30-day full-base completion is observable for diligent 8h players under documented candidate assumptions, with faster accepted; not an unconditional guarantee or live balance approval. Actual current catalog finishes much earlier because obtainable scope is incomplete; this supports fixing BL-0015/16/17 before final calibration.
- Blocking Scope: R03 final sign-off, R04 gacha calibration, R11 release; live economy correctness remains. Does not block local save integrity or UI polish.
- Dependencies: BL-0011 local receipts delivered; BL-0015 fail-closed eligibility and BL-0016/17 contracts still needed; Human approval of final fee mapping, modeling semantics and balance values.
- Proposed Resolution: Human reviews R03 report and selects fee/assumption decisions; implement versioned economy candidate and R04/05 mechanics only behind validation; rerun same seeds after catalog binding/capacity changes; migrate runtime only with explicit approval.
- Acceptance Criteria: Re-runnable deterministic simulation documented with seed config — met (14/14 tests, digest). Candidate config schema validated — tested in harness. Actual counts pinned and synthetic clearly labeled — met. Human approves final model/fees/balance — **pending**. Live default must remain unchanged until then — met.
- Human Decision Required: Yes — approve modeling assumptions (especially expansion fee mapping and uncapped offline), final fee/experience values, target percentile/ranges, and when to migrate live economy.
- Next Action: Present R03 report to Product Owner for economy-direction review; in engineering, implement BL-0015 fail-closed eligibility first so simulated/actual pools cannot expose provisional rewards; prepare R04/R05 contracts from the report's labeled assumptions; keep live values frozen.

## BL-0015 — Paid gacha pools exposed provisional rewards and fallback could bypass approval

- Status: Resolved (technical runtime safety for current content, 2026-12-17; Human reward approval/capsule re-enable remains pending under BL-0021/BL-0016)
- Severity: P1
- Phase: R04 / R02
- Decision References: E01, E06, E11, E12; G04, G08, G12
- Category: Content / Trust / Bug
- Owner: lead orchestrator (fix) / Product Owner (art approvals)
- Date Discovered: 2026-12-16; resolved 2026-12-17
- Affected Systems: src/core/{schema,collection,families,economy,validate}.ts, src/world/player.ts, schemas/collection.schema.json, new tests/rewardEligibility.test.ts; content catalog left unmodified
- Observed Behavior (baseline): all18 habitat capsule rewards provisional yet sold; Style capsule sold provisional aurora-veil and legacy procedural Curlet looks; approvedVariantFilter returned undefined for provisional-only families and paid hatch/reroll paths could fall back to unapproved art. No explicit sale/approval evidence existed on collection rewards/capsules.
- Expected Behavior: Paid production random pools contain only explicitly human-approved bound content; provisional/planned/rejected art never acquirable; fail closed and show clearly when machine lacks approved rewards; validator rejects offering unapproved rewards for sale.
- Reproduction Steps: Baseline inspect collection reward statuses and player shop; before fix buy capsule:habitat/style with any dew. Now run `node tools/evidence/r04-eligibility-e2e.mjs` (real Electron) or tests/rewardEligibility.test.ts.
- Evidence: [R04_ELIGIBILITY.md](R04_ELIGIBILITY.md), ADR `bible/decisions/0046-fail-closed-paid-reward-approval.md`, tests/rewardEligibility.test.ts **9/9**, real Electron final rebuilt runtime **6/6 checks exit0,0 errors**, screenshot reports/production/r04-eligibility/visual/01-shop-approved-rewards-only.png and eligibility-evidence.json. Actual Shop: eggs available with approved native odds and inline purchase works; Habitat/Style rows Locked with warm copy, no price button/odds; direct attempts return locked with dew/inventory unchanged. Synthetic approval fixture proves rolls/purchases work only when explicit playable+approval evidence and saleEnabled exist; removing approval excludes exact reward and validator flags enabled sales with missing approval.
- Root Cause: Acquisition eligibility used status!=planned/binding; approval evidence not part of catalog contract; fallback helper unsafe for paid randomness.
- Attempted Solutions: Implemented strict approval fields on habitat/skin/tile/object rewards, explicit capsule saleEnabled; strict pool functions; strict native-variant predicate and rollColorStrict; runtime guards in egg buy, hatch, capsule buy, colour reroll and Shop view; validator rejects enabled sales with any issues; regenerated collection schema. Kept legacy owned/cosmetic compatibility and did not self-approve or delete content.
- Impact: No player can spend currency on provisional capsule rewards or reroll/hatch into provisional native art. Current paid capsule variety is reduced: both capsule machines visibly unavailable until owner approves exact rewards. Eggs and deterministic shop offers still function.
- Blocking Scope: Human decision to approve/replace reward art and explicitly set playable+approval registry+saleEnabled; final R04 gacha completeness BL-0016. Not blocking core safety or unrelated UI/performance work.
- Dependencies: Human approval workflow/registry entries; BL-0016 can build pity/theme/Stardust on these approved pools once decisions made.
- Proposed Resolution: Done for runtime/validator. Owner reviews the 18 provisional habitat rewards and style concepts; approved entries receive exact evidence via human workflow, remaining excluded or replaced; then enable sale and populate real pools.
- Acceptance Criteria: every paid pool item verified approval — enforced fail closed; validator rejects selling provisional/planned/unapproved — implemented for saleEnabled capsules; negative tests — 9 pass incl Grubbin/provisional-only/sale flag; real Shop shows no unapproved paid rewards/clearly unavailable — verified6/6. All technical criteria met for current content.
- Human Decision Required: Yes for approving/replacing affected reward art and enabling capsule sales (art/final economy remain pending). No for technical safety fix.
- Next Action: Present clear locked Shop state and candidate options to Product Owner; keep machines unavailable until exact approvals exist. Next engineering: BL-0016 gacha contracts/pity/Stardust/history behind approved eligibility; do not invent approvals.

## BL-0016 — Complete approved gacha system missing pity, theme choice, first-new protection, Stardust, tickets and history

- Status: In progress — **continuation15: playable Wishes UI + trial catalog adapter + keep/recycle duplicates + Stardust exchange + history, real Electron e2e, behind the isolated trial profile only (QA15); shipping runtime still has no machines; Human approval of prices/odds/pity/style-duplicate rule pending.** Earlier: **continuation09 optional Player command layer wired**: `PlayerApi.gacha?.draw/exchange` bound to durable `opId` receipts incl stored outcome detail, tender, wallet/history and real tile/object/skin/creature grants; missing config hides facade. tests/gachaPlayer10 pass incl reviewer regressions, full78/930. **No real approved catalog/host or UI supplied; shipping facade absent; independently re-reviewed: all five findings fixed,10/10 regression tests passed.** Prior engine28 tests + SaveState persistence5 remain. Full BL-0016 stays open; do not claim live gacha. pure deterministic reducer/wallet/disclosure in src/core/gacha.ts with28 tests; SaveState v4 now carries gacha state via newSave/parseSave/ensureCollection with5 persistence/migration tests; no live Player draw/exchange commands, approved machine catalog mapping, UI, prices or activation. Full BL-0016 acceptance remains open; do not call complete gacha from engine/save tests or legacy UI.
- Severity: P1
- Phase: R04 (depends R01–R03)
- Decision References: E01, E06, E09, E10, E11; G04
- Category: Architecture / Gameplay
- Owner: Lead orchestrator / gameplay engineer to assign
- Date Discovered: 2026-12-16
- Affected Systems: src/core/economy.ts rollEgg/rollColor/Ledger, src/core/collection.ts rollCapsule, src/world/player.ts buy/hatch/exchange, content schemas, PlayerApi/UI
- Observed Behavior: No pity counters or state; no Stardust/ticket balances or exchange sink; no theme selection or per-theme counters; no first-new weighting/protection; outcomes rolled at hatch time not purchase; no draw history. Two species-first eggs share identical pools and rarity weights; gilded dominated. Legacy colour reroll charges 80 then 40 Dew and overwrites rarity/income, an extra machine not approved. Habitat pool includes tiles/decorations across Forest/Park; epic/legendary tiers lack tiles.
- Expected Behavior: Three distinct machines (Creature Egg native variants; Style Capsule shared wardrobe; Habitat Capsule selected theme individual tiles) with versioned catalogs, disclosed odds/pity, persistent per-machine/theme counters, legendary priority and higher-tier resets, guaranteed higher tier, chosen missing within tier where applicable, tickets count, duplicate returns/exchange in Stardust 1/2/4/10/25 and costs 10/20/40/100/250 trial, protective first-new rules, atomic persisted outcomes/history, no fake near-miss or forced hatch delay.
- Reproduction Steps: Grep pity/Stardust/tickets in src/content/tests (none); inspect economy.ts roll functions stateless and player.ts lines 295–465/529–575; baseline screenshots show old machines/legacy odds.
- Evidence: Economy-auditor report with file/line references; content/economy.json, collection.json; tests green only for legacy behavior.
- Root Cause: Gacha implementation predates approved E06/E11 system; schema/state version not extended.
- Attempted Solutions: No live gacha behavior altered. Continuation05 landed non-live pure engine foundation: fail-closed policy/catalog (approved entries,onSale,finite price), two-RNG immutable draw with dewDelta/ticket consumption, per-theme/machine pity reset/priority, first-new within rolled rarity, exact trial duplicate returns/exchange sink, bounded history+normalization, derived disclosure. Tests28 cover boundaries, malformed cached-state regressions and independent-review findings/denials/reload. Report R04_GACHA_CONTRACT; reviewer findings recorded there/QA. Continuation06 added additive SaveState.gacha persisted through newSave/parseSave/ensureCollection; legacy/missing/malformed gacha normalizes safely without rejecting core save, real Player boot/purchase commit preserves it (tests/gachaSave5, full77/920). Still no Player draw/exchange commands, receipt binding/grants, approved machine catalog, UI or live currency.
- Impact: Core collection metagame, economy sinks and transparency promises absent; legacy reroll can upgrade rarity/income cheaply, undermining fairness.
- Blocking Scope: R04/R05/R03 simulation realism, R11 release.
- Dependencies: BL-0011 durable receipts; BL-0014 balance model; BL-0015 approval; R02 versioned catalog state.
- Proposed Resolution: Design/version schema for pity/theme/Stardust/tickets/history and machine catalogs; pure deterministic draw reducer with persisted outcome; migrate saves additively defaulting counters; wire three visual machines/reveals and odds/pity disclosure; retire or explicitly isolate legacy colour reroll per owner decision.
- Acceptance Criteria: Boundary tests for every pity (20/60 creature; theme 10/20/60 habitat), higher-tier reset, legendary priority, first-new protection, duplicate returns and exchange, tickets; draw/purchase atomic reload/retry; real UI captures for normal/duplicate/pity flows; odds disclosure matches implementation.
- Human Decision Required: Yes for final machine names/prices/pity values, handling legacy colour reroll and any retired currency conversions.
- Next Action: Build real approved content catalogs + supply trusted host config safely only where policy is authorized; add Player UI machines/themes, matched disclosure/history/tickets/exchange confirmation and Electron flows; independent review this new Player slice; coordinate schema with BL-0017. No live price/approval self-grant; do not claim complete gacha from synthetic test fixtures or legacy UI.

## BL-0017 — Capacity and edition rules diverged from the approved world model (RESOLVED — superseded by authoritative correction, ADR 0076)
- Status: Resolved 2026-12-19 on task branch `fix/authoritative-world-capacity` (technical candidate; human Thai/visual review remains BL-0075). The R05 trial plot/slot/edition model and purchased awake-spot entitlements were retired from gameplay. `GamePlayer` no longer derives capacity from completed plots, `collection.slots`, slot prices or edition active caps; `slot:n` purchases return `locked` and are never charged in any profile.
- Resolution: authoritative land ownership uses content-derived expansion tiers in `src/core/land.ts` (approved prices unchanged; land only) and active monster capacity uses only currently placed valid tiles in `src/core/capacity.ts`: `floor(placedTileCount / 9) * 3` via `collection.habitatCapacity`, dynamic and reversible. New players own 9 unlocked/occupied 3×3 starter slots; Gacha/owned tiles enter inventory only; placement accepts any empty unlocked valid slot; replacement is atomic; removal auto-recalls excess monsters without deleting progression or relocking land; legacy invalid placements return to inventory and overflow monsters rest safely on load.
- Supersedes: the former expected behaviour (completed 3×3 plots subject to purchased slots/edition caps, Demo 2 plots/18 tiles/4 active, EA 4 plots/36 tiles/12 active, plot id as capacity gate). Those clauses are historical provenance only. See Bible 08 authoritative section, ADR 0076, `tests/authoritativeWorld.test.ts`, `tests/r03Parity.test.ts` and BL-0073.
- Owner: Product Owner directive 2026-12-19; implementation/integration lead orchestrator. No human art/economy approval is claimed.

## BL-0018 — Remaining player UI polish: settings density, progression legibility and touch targets

- Status: In progress — continuation13 real Electron hatch reveal accessibility: named modal dialog with creature name/variant description, focus lands on Say hello then returns to opener/onboarding action/dock on button or Escape, punctuation-only hatch garnish replaced friendly greeting, forced-colors hatch card/chip explicit system borders/no shadows/decorative layers hidden. r07b **33/33 checks,27 captures,0 errors**; prior continuation08 normal-window primary targets measured40px (Habitat summaries44px) with Adaptive visible460 and prose restored640; prior continuation07 High Contrast/forced-colors + roving arrow-key settings selection verified29/29 real Electron checks; prior continuation04 comfort slice: 460 Adaptive controls visible, 260 all four presets fit, normal-window controls34px/Habitat summaries42px, friendly product label; still not V4-certified, 40–44px/axe/screen-reader/human acceptance open)
- Severity: P2
- Phase: R07
- Decision References: E12; G07, G08
- Category: UX
- Owner: Lead orchestrator / UX specialist to assign
- Date Discovered: 2026-12-16
- Affected Systems: src/desktop/player/index.ts, src/desktop/player/viewModel.ts, src/desktop/player/ui.css
- Observed Behavior: Settings remains a long technical scroll (preset + graphics + focused/unfocused + background + adaptive + status + restore + window/sound toggles + reset) with explanatory paragraphs; at 340/260 only first section visible before scroll. Rarity/gameplay copy still partly legacy. Shop repeats five-rarity odds per row and shows “N more” beside disabled price; Habitat lists raw slot keys like “tile:slot” and repeated Meadow rows; reveal CTA “Say hello” same as next card heading “Say hello”; progress bars in pill rely on visual fill/title but now have ARIA. Some controls are 28–32px high, below 44px comfortable touch target; full WCAG audit over live translucent composites and screen-reader/blind playtest not done. Some onboarding/reveal naming repeated. Contextual help/hints for depth not present.
- Expected Behavior: Calm, production-quality player UI with progressive disclosure for optional graphics explanations, concise status summary, grouped shop/habitat content, no raw internal IDs, consistent CTA hierarchy, comfortable targets, verified AA contrast at real wallpaper composites, tested keyboard/screen-reader path.
- Reproduction Steps: Inspect final captures reports/production/r07-player-polish/visual/13,16,19,11,12; audit report P2-2/3/4/P3-2; code settings renderer lines ~581–749.
- Evidence: First slice reports/production/r07-player-polish/ui-evidence.json 18/18 checks. Continuation-02 slice: `reports/production/r07b-experience/experience-evidence.json` **26/26 checks, 22 real Electron screenshots, 0 console/page errors**, final built runtime Electron45.7.0 dev-on-dist: Settings Graphics/Frame rate/Window tabs + live status above tabs; primary presets/quality visible at460/340 and first preset+status at260×240; Restore Defaults stays in Graphics; Frame rate holds focused/background/unfocused; Window holds toggles/fresh-start/version; Shop 7 sections with 3 section-level collapsed rarity disclosures, one disabled price pill + gentle `A little more dew — N to go.` on poor rows; real Shop click shows inline `Meadow Egg — yours.` and locks full-incubator rows; Habitat Tiles/Decorations/Looks with counts and grouped collapsed authored names, expanded Pick up actions/selects; no raw slot/tile/object codes in looks text; Collection friendly Looks found and no raw internal variant ids. Tests: tests/playerUiState.test.ts 31 + playerUiFake10 =41 pass. Full report docs/production/VISUAL_REVIEW/2026-12-16_continuation02_experience_candidate.md.
- Root Cause: Existing WP-B overlay grew dense settings copy incrementally; asset/reward labels leak internal keys; limited UX design pass.
- Attempted Solutions: First polish slice resolved contrast/dock/badge/focus/layout/compact card/rim-badge clearance/inline panel feedback. Continuation-02 Workstream A added tabbed progressive disclosure, live effective-state strip, on-demand explanatory folds, calm Shop section hierarchy/odds pill/shortage copy, grouped friendly Habitat management, warm empty states/collection wording and gentle storage/conflict failure copy. Continuation-04 V4 comfort slice: Adaptive Graphics On/Off appears in default460×430 view (bottom365.8 inside sheet370); all four presets fit260×240 (rightmost220.4 inside sheet252); tabs/presets/dock measured34px, primary buttons34px CSS min, Habitat summaries42px; friendly product signature replaces schema number; small-window density remains25–32px. Continuation07 forced-colors layer: system Canvas/ButtonFace/Highlight/HighlightText/GrayText explicit borders, selected/pressed/tab/switch states distinct, disabled controls visible, 3px Highlight focus; real Electron forced-colors computed styles and keyboard ArrowRight Balanced→Beautiful verified. Axe/screen-reader/blind playtest, 40–44px normal-window targets, full reveal hierarchy, forced-colors coverage of reveal/hatch and human acceptance remain open. Evidence QA_REPORT_2026-12-17_continuation04/07 and VISUAL_REVIEW/2026-12-17_{acceptance_comfort,forced_colors}_candidate.
- Impact: Still usable and much clearer, but settings feels like a tech panel at first glance and dense lists reduce cozy scanning; not a release blocker alone.
- Blocking Scope: R07 phase approval/visual gate; not core functions.
- Dependencies: None beyond UI files; could follow after owner visual review.
- Proposed Resolution: Add simple tabs/sections inside Settings (Quick preset/quality/frame vs Advanced vs Window & sound), progressive “Why?” help, compact summary; group tiles by type and friendly slot names; compact shop odds toggle; friendlier reveal/name copy; increase targets to ≥40–44px where space allows; run axe/keyboard/blind playtest and human visual review.
- Acceptance Criteria: Settings first viewport shows primary controls and current effective state at 460×430 without clipping; all interactive targets ≥24px (aspirational 40–44px) with tested focus order; no raw IDs in primary player copy; automated accessibility scan + human review recorded.
- Human Decision Required: Yes for final visual/art acceptance; no for layout bug fixes.
- Next Action: Invite owner review of refreshed continuation07 captures incl High Contrast; run automated axe/contrast recomputation, reader/blind playtest, extend forced-colors audit to reveal/hatch, continue comfortable target sizing. Remaining V3→V4 work is not closed by tabs/comfort/forced-colors.

## BL-0019 — Legacy Pocket Biomes working title remains in package/executable/schema/tooling after visible Dioramates rebrand

- Status: Partially resolved — player-visible productName Dioramates, artifactName Dioramates-${version}-${arch}.exe and Windows description updated by continuation03; exact final-source exe built continuation04, superseded by fresh continuation11 candidate from main9c4f2d72 (500,377,442B SHA2564bd57903…72dc770, embedded dist exact, packaged selftest exit0). npm name pocket-biomes, appId, version0.1.0-mvp2, unpacked CompanyName/default Electron icon and e2e path remain open.
- Severity: P2
- Phase: R09 / R02
- Decision References: E12; G08, G11
- Category: Decision / Architecture
- Owner: Lead orchestrator / release engineer
- Date Discovered: 2026-12-16
- Affected Systems: package.json name/version/build productName/artifactName, electron/main.cjs focus probe/comment/dev titles, generated schema titles/tools/gen-schemas.ts, tools/e2e-playtest.mjs exe path, docs historical names
- Observed Behavior: Player-visible window title, tray label/tooltip, desktop/index HTML titles, Studio brand, dock aria-label and version line updated to Dioramates in this slice. Packaging still productName “Pocket Biomes”, artifact PocketBiomes-0.1.0-mvp2-arch.exe, package name pocket-biomes; tools/e2e-playtest expects release/win-unpacked/Pocket Biomes.exe; generated JSON Schemas titled “Pocket Biomes · section” and scripts/comments remain legacy. appId com.dioramates.pocketbiomes already contains Dioramates.
- Expected Behavior: One deliberate product naming/packaging decision applied consistently to executables, update manifests, app data migration and tooling without breaking save locations or published snapshots.
- Reproduction Steps: Grep Pocket Biomes/PocketBiomes/pocket-biomes in package.json electron src tools; launch desktop title now Dioramates, tray now Dioramates.
- Evidence: Grep results; continuation03/04 portable artifact reports/Dioramates-0.1.0-mvp2-x64.exe PE.ProductName Dioramates and description updated; final-repackage-match.json exact embedded dist. npm metadata remains legacy; unpacked CompanyName GitHub, Inc/default icon.
- Root Cause: Historical working title embedded in package/build/tooling; rebrand directive arrived later.
- Attempted Solutions: Scoped player-facing title/tray/UI copy updated; intentionally did not change productName/artifact/exe path/appData paths without release/packaging migration plan.
- Impact: Internal naming inconsistent; packaged build may display Dioramates window title while exe/install folder says Pocket Biomes; update pipeline/e2e tooling needs alignment.
- Blocking Scope: R09 publication/release naming; not current Web/Electron dev runtime.
- Dependencies: Release packaging decision R09; publisher manifest policy; potential save path if userData changes.
- Proposed Resolution: Decide stable product/exe ID and userData path; update package/build/artifact naming, scripts/tests/schema titles in one versioned release change; preserve save path or migrate; regenerate assets manifest/schemas; rebuild packaged exe and verify update continuity.
- Acceptance Criteria: Player-visible and packaged names consistent; save data continues under same or migrated path; e2e packaged playtest path and publisher policy updated; schemas/Bible checks pass; owner approves release branding.
- Human Decision Required: Yes — product/executable/package naming and whether legacy support aliases are needed.
- Next Action: Include in R09 candidate release packaging plan; do not publish.

## BL-0020 — Exact E01–E04 historical sub-register Decision IDs not recovered

- Status: Open
- Severity: P3
- Phase: R00 / R02
- Decision References: E01–E04, E12
- Category: Decision
- Owner: Lead orchestrator / Product Owner
- Date Discovered: 2026-12-16
- Affected Systems: docs/production/DECISION_REGISTER.md, approved planning archive
- Observed Behavior: Planning pack states E01–E04 approved in conversation with exact sub-registers requiring source reconciliation; archive contains summaries but not original E01–E04 sub-decision IDs. E05–E12 ranges and known supersessions were recorded; no IDs invented.
- Expected Behavior: Canonical decision register cites only recoverable IDs; missing historical IDs recorded rather than fabricated.
- Reproduction Steps: Read 00_APPROVAL_AND_PRECEDENCE.md and 02_GAMEPLAY_CANON.md; search repository docs for E01.01/E04 registers (not present). DECISION_REGISTER notes gap.
- Evidence: Planning pack README limitation; grep docs; DECISION_REGISTER.
- Root Cause: Historical decision source documents not present in current archive/repository; unconfirmed exact location.
- Attempted Solutions: Recorded top-level E01–E04 approval and known supersessions; preserved original pack; backlog item created.
- Impact: Low for safe technical slices; could affect precise wording of original creature talent/plot unlock rules when implementing R04/R05.
- Blocking Scope: Only tasks needing exact original E01–E04 clauses; R00/R01/R07 unaffected.
- Dependencies: Product Owner source documents or direct clarification.
- Proposed Resolution: Owner supplies original E01–E04 registers or confirms approved summary as canonical; then update DECISION_REGISTER and backlog close.
- Acceptance Criteria: Original IDs/clauses imported with provenance or explicit owner confirmation recorded; no fabricated IDs.
- Human Decision Required: Yes.
- Next Action: Request source documents at next owner checkpoint; continue unaffected work.

## BL-0021 — Human art, framing and R00 baseline acceptance pending; approved working catalog not frozen in approved/

- Status: Open (Pending Human Approval)
- Severity: P1
- Phase: R00 / R08 / R11
- Decision References: E12; G08, G14
- Category: Art / Decision
- Owner: Product Owner ออย / Human reviewers; lead prepares evidence
- Date Discovered: 2026-12-16
- Affected Systems: content/scenes/*.json (7 provisional), candidates/, approved/ (empty), assets/golden/, native variant approvals (52 approved / 8 Grubbin provisional), world framing/camera, player UI visual look
- Observed Behavior: All seven habitats and orthographic framing remain provisional per baseline docs and content meta; 8 Grubbin variants provisional with no approved snapshot in approved/. Previous art reports and candidates exist; this cycle produced actual baseline and polished UI screenshots only. Pending art approval means no new art may be generated/replaced; working content remains provisional.
- Expected Behavior: Human reviews real screenshots/framing and approves exact snapshots via Studio approval process; agents never self-approve or set meta.status approved; release only after G08/G14.
- Reproduction Steps: Read bible README status table, content scene metadata, families approvals; verify approved directory empty at baseline; inspect reports/production/r00-baseline and r07-player-polish/visual screenshots.
- Evidence: Baseline and fixed visual evidence directories; validate stats nativeApproved=52, habitatScenes=7; docs/consolidation baseline approvals unchanged.
- Root Cause: Art approval is a Human action intentionally not performed by agents; working catalog provisional by governance.
- Attempted Solutions: Preserved art/assets untouched; produced actual player-visible evidence; UI polish uses existing design tokens and CSS only; no content approvals fabricated.
- Impact: Release remains blocked until Human art review; some provisional content is currently exposed by paid pools (BL-0015).
- Blocking Scope: G08/G14, public release; not technical implementation under provisional preview.
- Dependencies: Owner review time; BL-0015 decision for paid pools; owner-supplied missing assets for any remaining placeholders. Moonbell Grove now uses the owner silver birch and is queued for visual review.
- Proposed Resolution: Owner reviews R00 baseline and UI candidate screenshots; gives art feedback or approves exact snapshots via Studio; art corrections/approved content proceed within freeze; record decisions in approvals registry.
- Acceptance Criteria: Owner records visual acceptance or concrete requested corrections; approved snapshots exist where required; release checklist separates provisional preview from approved release scope.
- Human Decision Required: Yes.
- Next Action: Submit baseline and polished screenshots for review; continue only approved non-art work while pending.

## BL-0022 — Performance targets not met; fresh bounded R08 measurements recorded 2026-12-16 (full qualification/soak still open)

- Status: In progress — continuation16: ADR 0047 shadow-only lighter caster for the four heavy forest trees cut renderer triangles 3.29M → 1.93M (−41%) and desktop GPU timer ≈9.6 → ≈8.1 ms with no visible change (49/197,800 px; reports/production/r09-perf/). Remaining: the visible 1.48M-triangle display mesh (art-fidelity decision under ADR 0030, owner), working set, world-mode prop meshes, full soak. (Earlier: fresh bounded measurement completed; optimization and full qualification not complete)
- Severity: P1
- Phase: R08
- Decision References: E04, E12; G09, G10
- Category: Performance
- Owner: Workstream D performance engineer / lead integration
- Date Discovered: 2026-12-16 (prior recorded gaps revalidated); fresh evidence 2026-12-16 continuation 02
- Affected Systems: 36-tile connected World Lab fixture, H01 forest-glade solo overview, prop mesh geometry, draw calls/triangles, GPU timer, working set/JS heap, frame pacing, low@60/inactive transition, packaged Electron, adaptive pressure and soak
- Observed Behavior: Prior report recorded ~58.86 fps / 12.10 ms CPU / 11.64 ms GPU / 1,189.9 calls / 3.37M tris / ~2.5 GB working set / ~471 MB estimate for 36-tile medium, mostly missing provisional budgets. Fresh continuation-02 suite on hash-identified integrated `dist/` (main `d70bfb2f`, 253 files, aggregate SHA-256 `fe6015af…0162`): primary max-world `world-lab-medium-fg60` held **59.88 fps mean (59.95 ring)**, frame interval p50/p95/p99/max **16.7/16.8/17.0/17.1 ms**, CPU ring mean **8.05 ms** (meanResult 7.54), GPU timer mean **5.60 ms** (worst per-second max 13.67), **1,157.3 calls**, **3,225,542 triangles**, JS heap mean **154.4 MB**, working set mean **2,523.7 MB**, JS-side GPU-resource estimate **458.84 MB (not VRAM)**. Holds 60 fps in this clean row but misses ≤5 ms CPU, ≤150 calls, ≤300k tris, ≤600 MB working set and ≤256 MB estimate. Solo H01 Medium 59.82 mean, CPU 2.38 ms, GPU 4.68 ms, 180 calls, 3,291,642 triangles, working set 1,854.5 MB. Real blur under Adaptive: solo 21.88 fps, world 21.83 (target 22); focus return 59.80/59.82. Constant visible-unfocused held 59.83. Misses/jitter: `world-lab-low-fg60` **58.97 fps mean** due to one late **83.4 ms** interval (p99 17.2 ms) against 60; `world-lab-medium-constant-unfocused` active first phase **59.13 mean/58.97 ring** with one 83.4 ms max interval, unfocused 59.83. Fresh probes attribute **864 prop mesh calls of 1,112 main-pass calls (77.7%)** and **2,922,282 prop tris of 3,168,138 main-pass tris (92.2%)** in World Lab Medium; existing overview LOD1 still leaves 864 prop meshes/2.922M prop tris. Solo H01 props 57 main-pass calls; 1,534,992 shadow-pass prop tris dominate ~93% of renderer total. Not measured: full B01–B07 matrix, other quality×cap combos, idle/eco/hidden/minimized, weather, adaptive-pressure recovery, packaged exe, measured VRAM, power/energy, long soak, controlled historical A/B.
- Expected Behavior: Re-measure all B01–B07 with low/medium/high presets and 30/60 caps, unfocused/minimized, record actual CPU/GPU/RAM/VRAM where supported or mark unavailable; preserve visual quality; meet or owner-accept tradeoffs; verify 8 h/24 h stability.
- Reproduction Steps: `node tools/evidence/r08-performance.mjs --label=fresh-r08 --out=reports/production/r08-performance --resume` (see report §1 for pilot/remaining commands). Measured artifact provenance and exact argv under `reports/production/r08-performance/`.
- Evidence: [R08_FRESH_MEASUREMENTS.md](PERFORMANCE/R08_FRESH_MEASUREMENTS.md), `reports/production/r08-performance/summary.json` + `raw/` + `dist-provenance-before.json`, [tools/evidence/r08-performance.mjs], prior reports under reports/world-scalability, reports/user-graphics. 12/12 scenarios exit 0, 2/2 probes exit 0, 337.4 s bounded suite (~6.0 min incl pilot), dist hash unchanged before/after. Report separates fresh rows from historical numbers; no speedup attribution.
- Root Cause: Prop meshes still dominate both draw calls and triangles; overview LOD is visibility/culling/shadow tier rather than authored lower geometry. The two 83.4 ms hitches occurred in low@60 and the first phase of a Constant-policy row; root cause not isolated in this bounded suite.
- Attempted Solutions: Fresh hash-bound measurements and read-only render breakdown/gpu estimate probes. No optimization code was changed in continuation 02 (B work is transaction/save; A UI not benchmarked). No targets waived.
- Impact: 36-tile Medium can hold 60 fps on this machine, but draw-call/triangle/CPU/RAM budgets and consistent pacing remain unmet; low@60 and transition hitches require profiling; full release qualification still unproven.
- Blocking Scope: R08/R11 performance/stability gates; not correctness of save/transactions. Fresh numbers apply only to measured `dist/` artifact; later rebuilds require attribution.
- Dependencies: Stable candidate build, owner-approved hardware/quality budgets, visual review of any geometry/instancing/impostor optimization (no art self-approval).
- Proposed Resolution: Profile the isolated 83.4 ms hitches and low@60; evaluate existing validated prop batching/instancing/impostor/geometry LOD without sacrificing charm; then rerun full B01–B07 plus packaged-exe, power/VRAM where supported, adaptive-pressure and soak.
- Acceptance Criteria: Reproducible report for B01–B07, foreground/unfocused/minimized, graphics/FPS/power, memory growth, stability; pass owner-approved thresholds or explicit accepted exceptions. Partially measured only (12 scenarios + 2 probes).
- Human Decision Required: Yes for budget/trade-off acceptance and any visual quality reduction.
- Next Action: Open a dedicated R08 optimization slice from fresh profile: instrument the two 83.4 ms stalls, prototype validated prop LOD/instancing behind owner-visible A/B screenshots, then rerun bounded suite followed by full soak on final packaged candidate.

## BL-0023 — Living-world, memory, journal, achievements, festivals and Experience Economy scope not yet fully audited or implemented

- Status: In progress — continuation17 added personalities, friendships and hosted celebrations (trial; QA17); continuation15 first slice (bonds, memory album, milestones) + continuation16 garden visits (six rare optional happenings with gifts, weather, journal lines) and friends' learned favourites (trial profile; QA15/QA16). Still open: festivals/seasonal calendar, snapshot album, authored personality text for species other than Curlet (owner), offline text journal, Experience Economy.
- Severity: P2
- Phase: R06 / R07
- Decision References: E07, E08, E09, E10, E11; G06, G08, G14
- Category: Content / Architecture
- Owner: Gameplay/content specialist to assign
- Date Discovered: 2026-12-16
- Affected Systems: src/core/envEvents.ts, src/core/brain.ts, src/world/world.ts, player save/PlayerView, journals/achievements/festivals (absent/unverified)
- Observed Behavior: Baseline confirms weather/particles/surfaces/ambient/brain/animation runtime tests pass and visible living world exists. No evidence in this cycle of complete approved contextual activity/event director, cooldown/novelty/eligibility rules, friendships/bond/living memories, journal discovery vs instance entries, offline textual stories/photo snapshots, achievements persistence, optional festivals/parties/garden remodeling/Experience spending, or Experience Economy implementation.
- Expected Behavior: Approved E07–E09 systems integrated into one WorldState, FPS/rendering independent, offline facts honest, no chores/neglect penalties, optional existing-content experiences, no content-heavy new festivals before explicit authorization.
- Reproduction Steps: Audit player.ts/PlayerView/world relevant features (mostly legacy economy/creatures/weather); search docs for journal/achievements implementations; none found/verified.
- Evidence: Baseline test pass list includes envEvents/brain/creatures/surfaces; R00 inventory lacks new feature classes; player API has no friendship/journal/achievement/event history methods.
- Root Cause: Not yet investigated in depth; likely systems predate or have not been implemented beyond ambient weather/behavior foundation. Root cause unconfirmed for each sub-feature.
- Attempted Solutions: None; no speculative new festival assets/features created.
- Impact: Long-term retention/living-world promises may be under-delivered versus approved E07–E09; cannot claim R06 complete.
- Blocking Scope: R06/R07 finish and R11; not save/UI first slices.
- Dependencies: R01 transaction/state contracts; content freeze/owner art approvals; R03 simulation for optional experience pricing.
- Proposed Resolution: Perform focused R06 gap audit against E07–E08 clauses; implement minimal genuine life/journal memories on existing content and assets; keep content-heavy festivals post-launch unless approved; add tests/evidence.
- Acceptance Criteria: Each E07/E08 requirement mapped to verified implementation or backlog; real-game recordings of representative activities/history; no fake offline photos/chore systems.
- Human Decision Required: Yes for scope/content priorities and any new asset-heavy experiences.
- Next Action: Schedule focused discovery after R03/R04 contract foundations; do not claim living world complete.

## BL-0024 — Internal Mock Commerce and GM sandbox absent; future trusted-verification boundary unimplemented

- Status: Open
- Severity: P2
- Phase: R10
- Decision References: E05, E09, E11, E12; G12
- Category: Architecture / Security
- Owner: Backend/security specialist to assign
- Date Discovered: 2026-12-16
- Affected Systems: project-wide (no commerce modules present)
- Observed Behavior: No internal product catalog, mock order/pending status, GM approve/reject, idempotent resource grant, transaction history/audit log, duplicate-order protection, pending recovery, mock refunds or dev-only isolation. No real-money commerce exists (correct). No public grant endpoints found.
- Expected Behavior: Development-only isolated mock commerce using isolated dev saves, explicit GM authorization for Oyl during development; public production builds exclude callable mock/GM grant pathways; future real payments require trusted platform/backend verification, security/legal/platform review and explicit approval; monetization only convenience/time savings.
- Reproduction Steps: Grep src/electron for commerce/order/GM/refund/Stardust (absent); read audit gap.
- Evidence: Economy-auditor report no Stardust; code search; planning pack 03/04.
- Root Cause: Feature not yet built.
- Attempted Solutions: None; intentionally did not add public callable grants or payment simulation to player build.
- Impact: R10 unstarted; future commerce cannot safely be developed/verified without transaction contracts and environment isolation.
- Blocking Scope: R10, future monetization; real-money remains disabled and is not needed for cozy core game.
- Dependencies: BL-0011 durable transactions; build/environment isolation (dev vs packaged); schema/versioning; R04 grants semantics.
- Proposed Resolution: Design mock commerce core behind explicit development build flag/independent internal tool, separate dev profiles, receipt/audit log, idempotent order IDs, refund simulation; add negative tests proving packaged/public artifact has no callable mock/GM channels; leave real provider unintegrated.
- Acceptance Criteria: Full order lifecycle tests (pending/approve/reject/grant/duplicate/retry/recover/refund) with audit log; packaged/public build negative tests; no real money or credentials; owner approval checkpoint.
- Human Decision Required: Yes for any real payment integration, public commerce scope or prod-safety acceptance.
- Next Action: Build after R01 receipt contract and release isolation design; keep disabled meanwhile.

## BL-0025 — Release qualification not achieved: signed/current packaged candidate, update/rollback matrix and G01–G14 sign-off absent

- Status: Open — local unsigned playable candidate now exists and matches final source dist; not release-qualified
- Severity: P1
- Phase: R09 / R11
- Decision References: E01–E12; G01–G14
- Category: Dependency
- Owner: Lead orchestrator / release owner
- Date Discovered: 2026-12-16
- Affected Systems: packaging, lightweight publisher, update/rollback, release evidence, quality gates
- Observed Behavior: Continuation04 built final-source local unsigned portable release/Dioramates-0.1.0-mvp2-x64.exe (500,392,394B SHA-256 ca9a87ea…d29acf) with embedded dist exact aggregate bb463924…dccd; real packaged bounded selftest exit0, medium active60fps/p954.55ms/calls180/tris3.292978M, isolated profile. Still unsigned, default icon/legacy metadata, no update package/rollback or full existing-save migration matrix on a new packaged version; mandatory gates unresolved. Many mandatory gates pending/failing (G03/G04/G06/G08/G09/G11/G12/G14). Real player save hashes untouched.
- Expected Behavior: All required gates evidenced on final committed state; packaged install/update/rollback and Demo→EA migration verified; explicit Product Owner release authorization before publication; no release-ready claim while gates unresolved.
- Reproduction Steps: Review docs/production/RELEASE_READINESS.md and BACKLOG open items; git status; no dist package artifact produced.
- Evidence: reports/production/release/{portable-verification.json,selftest-portable-raw.json,final-repackage-match.json,portable-desktop-medium-clear.png}; QA_REPORT_2026-12-17_continuation04; release readiness register. Earlier r00/r01/r07 dev-runtime evidence retained.
- Root Cause: Scope incomplete by design; project not release-ready yet.
- Attempted Solutions: Kept technical validation separate from release approval; did not publish/push; preserved recovery refs/planning docs.
- Impact: Cannot release or claim finished game; only safely integrated provisional preview slices available.
- Blocking Scope: Entire public release; not ongoing internal approved work.
- Dependencies: BL-0011..0024 resolution or explicit owner acceptance/waiver only where allowed; final art and balance acceptance.
- Proposed Resolution: Continue approved independent slices; consolidate release candidate only when mandatory gates resolved; package, run full gate matrix and owner review; publish only with explicit separate authorization via lightweight publisher.
- Acceptance Criteria: RELEASE_READINESS matrix with real evidence for all gates; reproducible candidate artifact/hash; packaged runtime and update continuity checks; explicit owner sign-off.
- Human Decision Required: Yes — release/art/balance/production approvals.
- Next Action: Keep building prioritized mechanics BL-0016/17 and accessibility/performance; preserve final verified artifact until next source change, then repackage; signing/update matrix/release approval remain human/resource decisions. No public release action.


## BL-0026 — Generous Economy ~30-day result is sensitive to unapproved expansion-fee mapping and modeling assumptions

- Status: In progress — Continuation 18 delivered runtime-parity simulator v3 (tools/simulation/configs/generous-direction.candidate-r03-v3.json, r03-matrix.v3.json, parity.ts, tests/r03Parity.test.ts 17 tests, 460,000 runs, digest d2c4053b…7f53, evidence docs/production/SIMULATION/R03_PARITY_CONTINUATION18.md + reports/production/r03-parity-c18/). Corrections: ordered per-entitlement slot prices 60..710 (total 2,900) instead of bundled packages; runtime conditional hard-pity reroll/counters per machine/theme; Ledger.offline floor+168 h cap; pre-hatch spare trading vs hatch arm; habitat keep-then-recycle; style recycle; optional experience-spending archetype (provisional). Measured synthetic full base 8 h/day collection-first: 10% P50 28.17 d / 72.2% by day 30; 12.5% P50 27.13 d / 86.1%; 15% candidate P50 26.13 d / 94.5%; balanced 15% 23.33 d / 99.1%. Final slot prices/plot fee, offline efficiency/cap, experience prices and player-policy assumptions remain Human decisions. Nothing live changed.
- Severity: P2
- Phase: R03 / R04 / R05
- Decision References: E02, E05, E09, E11; G03
- Category: Decision / Balance Risk
- Owner: Product Owner (decision) / balance engineer (contracts)
- Date Discovered: 2026-12-16 (continuation 02 simulation)
- Affected Systems: tools/simulation/configs/generous-direction.candidate-r03-v1.json, docs/production/SIMULATION/R03_SIMULATION_REPORT.md sections 3–6, future content/economy candidate and R05 expansion
- Observed Behavior: Approved direction supplies trial prices for machines/duplicate returns, but no approved new expansion fee table. Simulation maps legacy provisional capacity anchors 350/800/1600 onto plot+slot growth packages (explicit model assumption). Sensitivity at synthetic full-base 8h/day collection-first offline15: fee ×0 P50 26.29d, ×1 27.13d/88.4% by day30, ×4 28.17d, ×16 **188.04d**/0.0% by day30. Other modeling assumptions also affect the result: lucky share as mean-preserving windfalls, uncapped offline baseline, hard-pity boundary and reset semantics, missing-in-rarity-first grants, Stardust redeem-highest-missing policy, synthetic 60-style stress count, creative prices, and strategy ring-fence shares.
- Expected Behavior: Each material economic assumption has an explicit owner decision or a clearly bounded provisional recommendation; the ~30-day target is communicated with its applicable play pattern/percentile, not as an unconditional promise.
- Reproduction Steps: `node tools/simulation/run-r03.ts`; inspect REPORT §3 assumptions and sensitivity rows expansion-fees-x0/x4/x16, offline-cap, stardust-exchange-off, creature-egg-650, lucky deterministic; raw summary digest 91927578…eb49c0.
- Evidence: [R03 simulation report](SIMULATION/R03_SIMULATION_REPORT.md), `reports/production/r03-simulation/summary.json`, BL-0014.
- Root Cause: Plan approval defines direction/trial values but intentionally leaves final growth fee mapping and several boundary rules to Human review; agent correctly did not invent live values.
- Attempted Solutions: Labeled assumptions, kept candidate non-live, ran sensitivity arms to make uncertainty measurable; did not alter content or ship unapproved values.
- Impact: Final economy could miss the desired ~30-day feel if real expansion fees are far above the modeled anchors; actual-catalog rows finish faster only because current obtainable scope is incomplete and partly provisional. No player-facing values changed yet.
- Blocking Scope: Final economy calibration/approval (R03/R11), not local save/UI work.
- Dependencies: BL-0014 harness delivered; BL-0015/16/17 mechanics/eligibility; Product Owner decision.
- Proposed Resolution: Owner reviews the assumption table and selects expansion fees/offline cap/experience spending semantics; rerun identical seeds; encode final rules in versioned economy/gacha contracts with tests before enabling live.
- Acceptance Criteria: No unlabeled economic assumption remains in final candidate; fee/offline/lucky/pity/redemption rules approved or explicitly accepted as provisional; final rerun reproduces target range or owner accepts observed tradeoff.
- Human Decision Required: Yes — fee mapping, offline cap, pity/redemption semantics and final balance.
- Next Action: Attach R03 report summary to next Human review; do not unlock/sell any reward or change live balance until BL-0015 and decisions are resolved.

## BL-0027 — Habitat theme-completion blueprint unlock not implemented

- Status: In progress — Continuation 18 implemented trial discovery, persistence, Journal UI/toast/milestones and the all-unique-tiles rule (ADR 0049): blueprintThemes/applyBlueprintDiscovery/Player.checkBlueprints, tests/bibleReconciliation18.test.ts, real Electron r12 evidence. Working content binds only 6 Forest + 3 Park reward definitions, so a nine-tile theme cannot be completed in the trial yet; binding remaining tile rewards and blueprint reward/art decisions stay with the owner.
- Severity: P2
- Phase: R05 / R06
- Decision References: E07, E08, E09, E10, E11
- Category: Feature gap
- Owner: Gameplay/content specialist to assign
- Date Discovered: 2026-12-17
- Affected Systems: see docs/production/BIBLE_RECONCILIATION.md
- Observed Behavior: Completing a Habitat theme does not unlock its blueprint.
- Expected Behavior: Completing a theme unlocks its blueprint per 02_GAMEPLAY_CANON.
- Evidence: docs/production/BIBLE_RECONCILIATION.md, tests/bibleReconciliation.test.ts
- Proposed Resolution: Add a theme-completion check over owned tiles/objects, grant the blueprint once, journal it.
- Human Decision Required: Yes: blueprint rewards and art.
- Next Action: Schedule after the current Human review; nothing live changes meanwhile.

## BL-0028 — Snapshot album, offline text journal and companion presentation preset absent

- Status: Resolved for the isolated trial profile (Continuation 18, ADR 0049): real rendered-scene manual snapshots via PocketWorld.captureSceneSnapshot (opaque JPEG ≤560 px ≤150 kB) stored in bounded journal.snapshots with lazy thumbnail UI and text-preserving removal; opt-in automatic snapshots (default off) on real rendered moments; favourites/manual images protected, auto bounded; honest offline text memories from real reconciliation in applyOffline/noteOffline persisted with balance; Desktop Companion presentation preset (SaveState.presentation, close follow camera on one earning friend, calm chrome name card, Full garden return). Tests bibleReconciliation18 + real Electron r12-continuation18-e2e (actual canvas JPEG variation, relaunch persistence, offline memory, Companion restore). Human scope/privacy/art review of the presentation and wording remains open; nothing uploaded.
- Severity: P2
- Phase: R06 / R07
- Decision References: E07, E08, E09, E10, E11
- Category: Feature gap
- Owner: Gameplay/content specialist to assign
- Date Discovered: 2026-12-17
- Affected Systems: see docs/production/BIBLE_RECONCILIATION.md
- Observed Behavior: Only the Journal's text lines and bonds exist; no photo/snapshot album, no 'while you were away' text journal, no companion preset.
- Expected Behavior: Auto/manual snapshot album, honest offline text journal (no fake photos), companion presentation preset.
- Evidence: docs/production/BIBLE_RECONCILIATION.md, tests/bibleReconciliation.test.ts
- Proposed Resolution: Offline text journal first (pure, from the existing offline reconciliation), then manual snapshots from the existing screenshot path.
- Human Decision Required: Yes for scope/privacy of snapshots.
- Next Action: Schedule after the current Human review; nothing live changes meanwhile.

## BL-0029 — Friends beyond awake capacity keep earning until the player chooses who rests

- Status: Resolved for the trial profile per the Continuation 18 directive (ADR 0049): approved capacity is a ceiling on awake earners. GamePlayer.earningIds() = awake prefix inside usable slots; PocketWorld zeroes non-earner producers in ledger.tick; offline passiveRatePerMinute, garden gifts/dew-shower rate, journal together ticks, moments/friendship recordings and celebration guests all use earners only. Surplus awake friends keep identity, ownership, visibility and animation, earn no dew and deepen no bonds until the player rests someone or makes room; no creature is auto-deleted or auto-rested. Unit evidence bibleReconciliation18; real Electron r12 (4 awake, 3 earning, 4th rate 0). Final live policy confirmation remains part of balance approval.
- Severity: P2
- Phase: R05
- Decision References: E07, E08, E09, E10, E11
- Category: Balance / policy
- Owner: Gameplay/content specialist to assign
- Date Discovered: 2026-12-17
- Affected Systems: see docs/production/BIBLE_RECONCILIATION.md
- Observed Behavior: After a legacy migration or an edition ceiling, over-capacity friends stay awake and earn until the player settles (reversible, no loss).
- Expected Behavior: Approved capacity is a ceiling on awake earners without permanently bypassing it.
- Evidence: docs/production/BIBLE_RECONCILIATION.md, tests/bibleReconciliation.test.ts
- Proposed Resolution: Either cap earnings to the awake capacity while over-capacity, or auto-rest newest friends with an undo; needs a policy decision.
- Human Decision Required: Yes: earn cap versus auto-rest.
- Next Action: Schedule after the current Human review; nothing live changes meanwhile.

## BL-0030 — Celebrations are existing-effects only; prices unvalidated

- Status: Open (recorded 2026-12-17, Continuation 17 Bible reconciliation)
- Severity: P3
- Phase: R06 / R11
- Decision References: E07, E08, E09, E10, E11
- Category: Content / Balance
- Owner: Gameplay/content specialist to assign
- Date Discovered: 2026-12-17
- Affected Systems: see docs/production/BIBLE_RECONCILIATION.md
- Observed Behavior: Seven celebrations (picnic .. grand festival, trial prices 1,500..30,000 dew) use emotes, petals, sparkles and a gathering; no dedicated props, lights or music.
- Expected Behavior: Richer festivals with owner-approved assets; prices validated by simulation as optional, non-profit sinks.
- Evidence: docs/production/BIBLE_RECONCILIATION.md, tests/bibleReconciliation.test.ts
- Proposed Resolution: Keep the current candidates; model them in R03 as optional spending; add assets only when the owner supplies them.
- Human Decision Required: Yes: prices and any new assets.
- Next Action: Schedule after the current Human review; nothing live changes meanwhile.

## BL-0031 — Trial coexistence of legacy eggs/colour reroll with machines; Studio parity for trial features

- Status: Resolved for the isolated trial profile (Continuation 18, ADR 0049): profile.legacy retires legacy random eggs, capsule sales and colour rerolls from trial shop/commands (buyNow locked, no charge); owned incubating eggs still hatch, creatures/rolled colours/recolored/Stardust/receipts preserved and regression-tested. Studio/dev preview with ?trial=gacha uses createFakeTrialApi (real GamePlayer over in-memory trial save) for machines/plots/journal/celebrations/retirement parity. Shipping runtime passes no retirement flag and keeps legacy behaviour until a Human-approved live catalog replaces it.
- Severity: P3
- Phase: R04 / R07
- Decision References: E07, E08, E09, E10, E11
- Category: Consistency
- Owner: Gameplay/content specialist to assign
- Date Discovered: 2026-12-17
- Affected Systems: see docs/production/BIBLE_RECONCILIATION.md
- Observed Behavior: Meadow/Gilded eggs and colour reroll remain beside the three Wishes machines in the trial; the Studio fake API does not mirror the trial features.
- Expected Behavior: One coherent acquisition model and Studio parity.
- Evidence: docs/production/BIBLE_RECONCILIATION.md, tests/bibleReconciliation.test.ts
- Proposed Resolution: Decide the legacy shop fate, then mirror the trial surface in the Studio fake API.
- Human Decision Required: Yes: legacy shop fate.
- Next Action: Schedule after the current Human review; nothing live changes meanwhile.

## BL-0032 — Personality, friendship and celebration wording is agent-written candidate text

- Status: Open (Pending Human review) — Continuation 18 added candidate wording for blueprint discovery, snapshot captions, offline memories, Companion chrome and retirement copy (all in the isolated trial profile / trial UI only; profile.journal.achievements includes two new candidate milestones theme_blueprint and garden_cartographer).
- Severity: P2
- Phase: R06
- Decision References: E07, E08, E09, E10, E11
- Category: Content approval
- Owner: Gameplay/content specialist to assign
- Date Discovered: 2026-12-17
- Affected Systems: see docs/production/BIBLE_RECONCILIATION.md
- Observed Behavior: Talent, summary, traits, likes, quirks, friendship, celebration and visit lines were written by an agent from the established identities.
- Expected Behavior: Owner-approved wording.
- Evidence: docs/production/BIBLE_RECONCILIATION.md, tests/bibleReconciliation.test.ts
- Proposed Resolution: Owner reviews the trial profile text; nothing is approved by an agent.
- Human Decision Required: Yes.
- Next Action: Schedule after the current Human review; nothing live changes meanwhile.

## BL-0033 — Desktop manual launch produced no window; no durable startup diagnostics or recovery feedback (RESOLVED C19 engineering)

- Status: Resolved in continuation 19 local candidate — startup error root-caused to Chromium sandbox crash from restricted/Low-integrity workspace Electron binaries (`0x80000003`); fixed with normal-ACL user-local installed runtime, restored standard Medium label on our release output, bounded startup diagnostics, native failure dialogs, show fallback/watchdog, bounded-window recovery and predictable second-instance handover. Real normal launches and installed-runtime e2e verifiably visible with sandbox enabled. Candidate still unsigned/not release-qualified.
- Severity: P1 (was silent user-facing startup failure)
- Phase: R00/R09/R11 release engineering
- Decision References: ADR 0050
- Category: Desktop startup/reliability
- Owner: Lead orchestrator (engineer); independent read-only c19-reviewer
- Date Discovered: 2026-12-17
- Affected Systems: electron/main.cjs, electron/startup-log.cjs, electron/window-bounds.cjs, tools/local-runtime.mjs, tools/play.mjs, tools/trial-launch.mjs, tools/release/local-install.mjs, launchers/*.cmd, package.json
- Evidence: docs/production/STARTUP_DIAGNOSTICS_C19.md, reports/production/startup-c19/e2e-startup.json (40/40, seven scenarios, 0 console/page errors), tests/startupDiagnostics.test.ts (12 tests), QA19.
- Proposed Resolution: Ship an installed normal-ACL copy with the final signed artifact and have a Human confirm normal double-click on a clean machine; signing remains open BL-0025.
- Human Decision Required: Release/signing approval remains Human; startup technical failure itself is resolved.
- Next Action: Use `npm run play`, installed `%LOCALAPPDATA%\Programs\Dioramates\Dioramates.exe`, generated Start Menu shortcut, `launchers/` or `npm run desktop:trial`; never launch unpacked Electron directly from a Low-integrity agent workspace without `npm run install:local` restoring release output label.

## BL-0034 — Snapshot album images embedded inside SaveState; separate snapshot storage and explicit storage budgets/favourite protection (IMPLEMENTED desktop C20)

- Status: Resolved for real desktop runtime in C20 (ADR 0051) — C18 bounded embedded JPEG snapshots by manualLimit 18 / optional autoLimit 16 / hard48 and ≤150,000 chars with favourite protection/no silent manual eviction. C20 `electron/snapshot-store.cjs` + `electron/main.cjs` offloads verified pictures to separate content-addressed sidecars (`<profile>/snapshots/snap-<digest>.<ext>`), keeps only metadata+media SHA reference in save.json/backup, hydrates on init, preserves legacy embedded saves, keeps text/favourites on missing/corrupt media, and GCs only unreferenced files after successful saves while keeping live/backup/quarantine references. Explicit budgets ≤192,000 decoded bytes/picture, ≤48 snapshots/saved state, ≤192 files/40MiB media directory; overflow explicit. Real installed-runtime e2e 11/11 and 8 unit tests. Browser/localStorage development fallback still embeds bounded data URLs; optional retention/quota UX or cloud/multi-generation media backup not implemented and not claimed.
- Severity: P1 (standing canon directive, storage/trust)
- Phase: R06/R11
- Category: Save & memories
- Owner: Gameplay/persistence specialist to assign
- Date Discovered: 2026-12-17
- Affected Systems: src/core/economy.ts, src/core/journal.ts, electron/save-store.cjs, src/desktop/player/index.ts
- Evidence: C18 ADR 0049; this QA notes actual C19 snapshot code unchanged.
- Proposed Resolution: Design an atomic separate snapshot/media store with explicit per-profile and per-memory budgets, verified migration from embedded data URLs without loss, protection for favourites/manual memories, backup/restore/quarantine coverage; or justify embedded bounded storage with measured worst-case save size and user-facing quota honesty. Do not silently evict manual/favourite memories.
- Human Decision Required: Possibly on storage budget UX/retention policy.
- Next Action: Prototype separate store or measured worst-case save-budget evidence; preserve existing snapshots and tests.

## BL-0035 — Trial canon corrections: nine-tile blueprint requirement, optional egg incubation, 15% offline candidate convergence (IMPLEMENTED C19 isolated trial candidate)

- Status: Implemented for the isolated trial candidate, pending independent/balance review and Human approval.
- Severity: P1 (standing canon directive/trial trust)
- Phase: R03/R06 trial
- Decision References: ADR 0050 (startup), C18 ADR 0049, C19 QA addendum.
- Category: Trial canon/economy
- Owner: Lead orchestrator
- Date Discovered: 2026-12-17
- Affected Systems: src/core/journal.ts, src/core/trialProfile.ts, src/world/player.ts, src/desktop/player/{index,viewModel}.ts, docs/production/candidates/r06-trial-profile-v1.json, tests/{bibleReconciliation18,trialGacha,r03Parity}.test.ts.
- Observed/Expected: `blueprintThemes` previously required only 6 Forest or 3 Park bound tileRewards; now every non-planned habitat requires its nine authored catalog tiles (real Forest/Park 9 required; currently 6/3 offered means neither can complete early). Trial eggs previously waited 2.5 min; candidate profile now `eggIncubation:"optional"` makes eggs hatch-ready at once while holding is optional and nothing auto-hatches; timed shipping/legacy configs unchanged. Trial profile offlineEfficiency converged 0.125→0.15 (168 h cap) matching the R03 v3 15% arm; still trial-not-approved.
- Evidence: tests/bibleReconciliation18.test.ts 22/22, trialGacha/reconciliation affected suites 42/42, r03Parity+r03Simulation 31/31, installed-runtime r14 e2e 40/40 including real trial draw ready:true/progress1 and both blueprints tiles9/owned0/discovered:false; docs/production/SIMULATION/R03_PARITY_CONTINUATION19.md.
- Proposed Resolution: Keep trial-only; include in next packaged candidate; final balance and wording remain Human decisions.
- Human Decision Required: Yes for final balance/wording/art; no agent approval given.
- Next Action: Remaining canon areas: offline life memory completeness verification, approved capacity/duplicate rules, optional retention/quota UX for BL-0034, and remaining R00–R11 work.

## BL-0036 — Silent rolled-rarity substitution in colour selection / legacy reroll spend-before-resolution (RESOLVED C20)

- Status: Resolved in continuation 20 (ADR 0052) — `rollColorStrict` no longer falls back to any approved rarity when the already-rolled rarity has no approved variant; returns null with no RNG consumed. Ordinary egg hatch refuses locked with ready egg intact and zero roster/journal/ledger mutation when rolled rarity lacks approved art. Legacy colour reroll requires approved coverage of every positive-weight rarity, checks availability+affordability before rolling, resolves a strictly same-rarity approved variant before spending, and denies locked with zero charge otherwise. Gacha reducer already strict; legacy non-strict `rollColor` remains dev/Studio display helper only.
- Severity: P1 canon/trust
- Phase: R04/R06 economy eligibility
- Decision References: ADR 0052, BL-0015/C18 strict approval
- Category: Paid randomness correctness
- Owner: Lead orchestrator
- Date Discovered: 2026-12-17 (standing canon directive)
- Affected Systems: src/core/economy.ts, src/world/player.ts, tests/rewardEligibility.test.ts
- Evidence: affected suites rewardEligibility/trialGacha/player/gachaPlayer **57/57 passed**; new regression tests cover direct strict roll, no RNG on refusal, egg rarity-gap intact/locked vs approved common success, legacy reroll locked/no charge/no variant change, unapproved same-rarity exclusion. QA continuation20.
- Proposed Resolution: Keep fail-closed; when content approvals add missing rarity variants, existing strict paths admit them automatically. Live content approvals/economy untouched.
- Human Decision Required: No for this correctness fix; future approvals/balance of variant pools remain Human.
- Next Action: Continue remaining canon/visual/performance/R00–R11 work; do not reintroduce non-strict rolls into Player paid paths.

## BL-0037 — Studio reference boards emitted into the desktop runtime build (IMPLEMENTED C21)

- Status: Resolved engineering slice in continuation 21 (ADR 0053). Studio-only `referenceAssets.ts` owns the two original board globs; `referenceAssets.runtime.ts` is an empty frozen same-shape module. Vite dev/explicit studio mode resolves real boards; plain runtime build resolves stub. `npm run build:studio` → `dist-studio` preserves 32 board PNGs (48,372,325 B); default desktop/runtime/package excludes them.
- Severity: P2 performance/distribution hygiene (not an FPS defect)
- Phase: R08/G09 performance engineering — bundle separation
- Decision References: ADR 0053; BL-0022 remains open for measurements/tree A/B/B01–B07/soak
- Category: Build/bundle boundary & distribution size
- Owner: Lead orchestrator
- Date Discovered: 2026-12-17 (performance directive carried from handoff)
- Affected Systems: vite.config.ts, src/studio/collection/{catalog.ts,referenceAssets.ts,referenceAssets.runtime.ts}, package.json, .gitignore, tools/verify-runtime-bundle.mjs, tests/runtimeBundleSeparation.test.ts
- Evidence: `reports/production/continuation21/runtime-bundle.json` passed=true; runtime dist **253→221 files, 574,058,080→525,680,694 B (−48,377,386 B, −8.427%)**, emitted flat PNGs32/48,372,325→0; desktop module graph only desktop+performanceRuntime JS; Studio build253 files including32 boards; final portable500,429,407→461,490,618 B (−38,938,789 B). r14 40/40 and r15 11/11 real installed runtime zero errors; targeted contract tests + collection-library12/12; final `npm run check` recorded handoff/QA21.
- Proposed Resolution: Keep default runtime/package board-free; Studio authoring uses dev server or explicit `npm run build:studio`; do not reintroduce eager reference imports into runtime-reachable code.
- Human Decision Required: No for bundle correctness; remaining performance budgets/waivers and release approval remain Human.
- Next Action: Proceed to tree A/B and B01–B07 measurements/optimization plus long soak; this size reduction is not FPS evidence.

## BL-0038 — Camera freedom was only reachable by an undocumented wheel/drag; no UI controls, trackpad pinch resized the window, Companion/follow could not hand the manual view back (VERIFIED IN REAL ELECTRON V01; residual gaps listed)
- Status: Implemented on `feat/v01-visual-recovery`; **partially verified** (see Verified / Still to verify). Product Owner reported Zoom In/Out "removed". Investigation (no assumption): `WorldCameraController` zoom/pan/follow/fit/reset were **never removed** (git history of `src/world/worldCamera.ts` shows only additive commits; cursor-centred wheel zoom verified working on the live canvas, range 3.44–14.13 m view height for the 9-tile world). Real causes of the player's experience: (1) wheel/drag/keys were the only access, **no on-screen zoom control** existed; (2) a trackpad pinch arrives as a `ctrlKey` wheel and was routed to **window resize**, not zoom; (3) Companion/follow had no way to return to the player's own manual view (Full garden did a hard `reset`); (4) a roster rebuild re-focused the Companion even after the player had panned away.
- Fix (reusing the single World Camera, no competing system): `src/desktop/player/index.ts` camera bar (Zoom in/out with hold-to-zoom, Fit world, Reset, Follow/Stop follow, Return to my view; keyboard/aria; forced-colors + reduced-motion); `main.ts` pinch = camera zoom (window resize only while Ctrl is physically held), wheel deltaMode normalised; `worldCamera.ts` remembers the manual view when follow starts (`resumeManualView`, `stopFollow`); `world.ts` leaving Companion resumes the manual view, rebuild no longer yanks a free camera.
- Verified in the running game (browser pane, real clicks): Zoom in 6.18→4.95; Follow shows Stop-following + Return-to-my-view buttons; Return restored the exact 4.95 view. Still to verify by recording: 9/18/27/36-tile framing, restart persistence, pan at several zooms (existing `desktop.camera` e2e covers persistence at Electron level).
- Pinch trade-off: Ctrl+wheel window resize is kept for notched wheels (|deltaY| ≥ 50, no key tracking so it works unfocused); a trackpad pinch (small fractional deltas) zooms the camera. A precision touchpad pinch with |deltaY| ≥ 50 on a very fast gesture would resize the window: not verified on real hardware, recorded as a residual risk.
- Unit-tested (`tests/worldCameraFreedom.test.ts`, 6): continuous clamped zoom, follow remembers/returns the manual view, zoom while following, stopFollow, pan releases follow, fit/reset/persist round-trip.
- **Real-Electron acceptance 2026-12-17** (`tools/evidence/v01-camera-acceptance.mjs`, real mouse wheel/drag/clicks, `reports/production/v01-camera/`, 27/27 checks, 0 renderer errors, 1 recorded session video + 9 frames): continuous clamped wheel zoom both ways with no sample moving more than one notch (damped), cursor-centred zoom (<0.35 m drift), drag pan at far/mid/near zoom without zoom change, Follow → zoom while following → Return to my view restores exact target and zoom, wheel over an open panel does not zoom the world, on-screen Zoom in steps without panning, camera view restored after restart, 36-tile world: Fit Entire World puts all 36 tiles' corners inside the viewport, Reset/Fit buttons, full wheel traversal world↔closest. Framing for 9/18/27/36 placed tiles: each fits inside the zoom range (needs 11.9/15.2/18.6/18.4 m of 23.1 m max at 900×760).
- **Residual limits (not claimed):** 18 and 27 are measured as the first two/three habitats of the 36-tile lab world, not as separate saved player layouts (none exist); trackpad pinch on real hardware and the packaged exe were not exercised; the recording is of the dev-on-dist Electron runtime; no visual clipping/jitter metric beyond per-sample step size.
- **Earlier still-to-verify list (superseded by the above where covered):** correct framing at 9/18/27/36 placed tiles (no 18/27-tile fixtures exist: `--world=lab` is 36; do not invent layouts), restart persistence in packaged Electron, pan at several zoom levels, trackpad hardware, recordings.
- Pinch trade-off: Ctrl+wheel window resize is kept for notched wheels (|deltaY| >= 50, no key tracking so it works while the window is unfocused); a trackpad pinch (small fractional deltas) zooms the camera. A very fast precision-touchpad pinch with |deltaY| >= 50 would resize the window: not verified on real hardware, residual risk.
- Unit-tested (`tests/worldCameraFreedom.test.ts`, 6): continuous clamped zoom, follow remembers/returns the manual view, zoom while following, stopFollow, pan releases follow, fit/reset/persist round-trip.
- **Still to verify (not claimed):** framing at 9/18/27/36 placed tiles (no 18/27-tile fixtures exist: `--world=lab` is 36; layouts are not invented), restart persistence in packaged Electron, pan at several zooms, trackpad hardware, recordings.
- Human Decision Required: No. Rule added to AGENTS.md ("No silent feature removal").

## BL-0039 — V01 visual audit: why the running game reads as a technical prototype (OPEN, being worked)
- Findings from the live trial runtime (first-run default view): (1) **default view is `close` profile with the oversized sakura canopy filling the top half** — the tree, not the creatures, is the focal point; (2) creatures are small, pushed to the lower-right, partly behind foliage/props and under the onboarding card; (3) strong saturated green grass + pink canopy compete; grass blades uniformly dense on every tile so no breathing room/activity space; (4) tile edge walls (brown) and tile seams prominent; (5) onboarding/incubating card covers the exact centre of the diorama on first view and again while an egg is incubating; (6) HUD: points pill + 6-item text dock + camera bar + card are all text-first; (7) dock/sheet panels are text lists with little iconography/portraits; (8) black clear colour on a transparent desktop window reads harsh in the browser preview.
- Direction (reversible candidates only; art stays provisional, Human approval pending): creature-first default camera, softened ambient/grass saturation, thinned vegetation near the creature activity area, calmer onboarding placement, iconography + portraits in HUD/dock, shared design tokens. Rule 3 respected: no creature scale changes, no approvals.

- BL-0039 V01 progress (2026-12-17, `feat/v01-visual-recovery`, ADR 0054): done and captured (reports/production/v01-visual/{before,after}, real Electron, 5 sizes, light/dark backdrops, 19 shots each, 0 errors): soft day grade (heroes excluded), real-rig creature portraits in Collection + hatch reveal, parked Secret Garden + active creature-first layout, welcome card/toast moved off the diorama, dock glyphs (icons-only below 350 px), distinct egg/habitat/style machine heroes, camera bar. **Not done / still open:** desktop cutaway A/B at default framing; grass density and tile-edge weight; water presentation; creature animation/social behaviour; habitat builder tile previews; Journal/celebration visuals; shop item icons; hatch/gacha opening animation art; light-vs-dark desktop contrast audit on a real desktop; 640/900 px panel layouts reviewed only in screenshots. Human art review required; nothing approved.
- BL-0039 V01 follow-up (2026-12-17, after independent review): (1) the owner sakura is now seated on the back meadow tile (`meadow_west.c`, 3.13 m) with the bush under it dropped, so the canopy frames the lawn; the earlier "same slot" test was a self-imposed constraint and was replaced by invariants (one tree, 3.1 to 4.0 m, uniform scale, collider, nav connected, spawn→rest reachable, everything else a subset of the parked layout); (2) portraits render in neutral light and are verified at night; (3) hero (creature) materials are asserted in `tests/heroGrade.test.ts`, with one program key per hero/non-hero; (4) sheet bottom/max-height, card and toast moves were checked against the real-Electron r07 (pass), r07b (33/33; two stale assertions updated: dock count ignores the hidden Wishes button, Window tab has 4 switches since C18), r06 gacha/journal/progression/events/fresh-journey and r10 living (all pass); (5) the camera bar steps aside while a sheet is open in windows narrower than 400 px (it covered the sheet header at 340 px; wheel/pinch zoom still work) — a deliberate, reversible compact-window trade-off; (6) Companion: Return to my view routes through the one presentation switch, the Companion card (and its Full garden exit) stays reachable while the camera is free; stop-then-follow keeps the pre-follow view unless the free camera was moved (7 unit tests + two real-Electron checks in r12).
- **Pre-existing, not caused by V01 (not re-verified on main):** r12-continuation18 blueprint checks (4) still assert the C18 "6 of 6 bound" rule, but C19 requires nine authored tiles per habitat (real content binds 6 Forest + 3 Park), so they fail on the real content. The harness needs updating by the C18/C19 owner; recorded here instead of being hidden.
- **Not done / deliberately not claimed (V01):** composition and grade changes are NOT submitted as review-queue candidates (`POST /api/candidates`); the parked Secret Garden layout plus `dayGrade.strength = 0` are the reversible A/B for now. The cream/navy shots are an in-world backdrop proxy, not a real desktop. Hatch reveal, gacha opening, journal, celebration and habitat placement are not in the V01 capture set (the trial's optional incubation hatches eggs immediately, so a reveal needs a scripted draw). The evidence fixture seeds three creatures against one trial slot, so panel shots show the "awake beyond your spots" copy. Desktop cutaway lever (`updateCutaway`, off for desktop diorama framing) untested.
- BL-0039 V01 slice 3 (2026-12-17): Habitat tile groups now show the slab itself (small isometric picture drawn from the tile's own 4x4 cells and palette; additive `OwnedRewardView.tileType`), evidence fixture fixed (three friends, three awake spots, 3,000 dew: panels show their normal state), capture set extended with Journal, scrolled Habitat/Shop, Wishes draw and the hatch reveal (real rig portrait, verified in `after/12-hatch-reveal-460.png`); the `before/` set used the old fixture (three awake friends over one spot), so panel before/after differ partly by fixture. Still open: Shop rows and egg rows have no pictures, Decorations/Looks lists have no previews, celebration visuals (hosted celebrations not captured), tile-edge weight, grass density, water, Journal visuals beyond copy; Human review pending.
- BL-0039 grass density (2026-12-17): `tiles.scatter.grassPerCell` 3.2 → 2.2 and `clumping.grass.floor` 0.45 → 0.28 (global content, all habitats; provisional art, reversible by restoring the two numbers). Seen in real-Electron A/B (`after` vs the earlier capture): more open lawn, creatures and path stones read better, fewer blades (cheaper). Other habitats were not re-reviewed visually. Human review pending.
- BL-0039 slice 4 (2026-12-17): Shop rows carry a small picture per item kind (egg, capacity, tile, habitat, object, style, colour; inline strokes, not final art) and the incubator egg reads as an egg. r07, r07b (33/33), r06 gacha and fresh-journey re-run green. Still open: Decorations/Looks previews, celebration visuals, tile-edge weight, water, bespoke (non-generic) shop art; Human review pending.
- BL-0039 slice 5 (2026-12-17): Owned styles (Collection) show the look on a friend (portrait takes the look's binding and coat pattern); `PocketWorld.creaturePortrait` now takes a skin id. Coat patterns are subtle in the rest-pose portrait. A transient toast can overlap the top of an open sheet at 460x430 (it sits at 52 px; transient, not changed). Still open: Decorations/Looks (object looks) previews, celebration visuals, tile-edge weight, water.
- BL-0039 candidates (2026-12-17): three review-queue candidates were created with before/after screenshots (`candidates/20261217-132714-v01-*`: creature-first Forest Glade composition, soft day grade, open lawn) via `tools/evidence/v01-create-candidates.mjs` (`createCandidate`, status `candidate`). The live working content already carries these changes on this branch (provisional); nothing is approved and `approved/` is untouched. A Human can approve or reject in Studio → Review.
- BL-0039 tile edges (2026-12-17): palette `soil` #CC9B70 → #D2AA88 and `soil_dark` #A97856 → #B38C6D (softer, less orange slab sides; used by every tile body and the Habitat slab pictures, so all habitats using `soil` shift; other habitats not re-reviewed). Reversible by restoring the two hexes. Real-Electron capture `after/01-idle-900x760.png` shows calmer edges. Human review pending. Still open: water, hosted celebration visuals, object-look previews.
- BL-0039 celebrations (2026-12-17): the seven hosted celebrations in the Shop carry a small picture each (inline icons, not final art); capture `after/09b-shop-celebrations-460.png`. The in-world celebration moment itself (petals, music, gathering) was not re-captured or changed. Water left unchanged (pond reads pastel and clear at all sizes). Still open: object-look previews in Habitat → Looks, bespoke art, in-world celebration visuals, Human review.
- BL-0039 owner feedback round (2026-12-17, Product Owner): (1) **Twitch/jitter** root cause found and fixed: two kinematic character capsules in contact stalled each other every second physics tick (speed 0.65/0.0, walk/idle flicker, reversals); characters now ignore each other physically (`SOLID_ONLY`), part by a soft bounce (`src/core/crowd.ts`, `creature.motion.crowd`) and the walk clip holds through a 0.18 s slow tick. Real Electron probe, 6 friends/60 s: clip changes 2,925→157, reversals 233→0 (`reports/production/v01-visual/motion/`, `tools/evidence/v01-motion-probe.mjs`, test `tests/crowdBounce.test.ts`). (2) **Contact shadow** `environment.vfx.contactShadow.footScale` 0.7 keeps it inside the feet. (3) **Faces follow mood**: native variant models now blink, squint when happy, widen when startled, droop/tilt when low or tired and look where they look, from their own eye/mouth nodes (`src/core/expression.ts`, `variantRig.mountFace`); a closed-eye design keeps its shape and only follows the gaze (creature production rule); identity at rest. (4) **No dropdowns**: the three `<select>`s are chips (≤4 choices) or a ‹ › stepper. (5) **No scrolling**: a sheet taller than its window is dealt into pages (carousel with swipe, wheel, arrows, dots and a little parallax; `paginateSheet`). (6) **Immersive reveals**: hatch uses directed beats (technique V26: three growing wobbles, crack with light, hold, stretching pop, arc shards, the look) and the friend appears over a glow with a small name pill instead of a window; Wishes result uses the same moment with the machine picture. Open: a single very tall row can still scroll inside its page; hatch/pull sounds are the existing tones; Human review of all of it; the `r10-living-e2e` friendship checks assumed exactly one pair would meet, which only held while friends stalled on each other, so they now assert the placed pair is recorded (a third friend may drift into range); `r06-gacha-e2e` reveal check waits 1.5 s for a ~1 s animation and failed twice under load before passing alone (timing, not behaviour).

## BL-0040 — V02 Premium Cozy Toybox player UI: shared design system, illustrated icons, responsive tiers (IN PROGRESS, candidate; Product Owner visual approval pending)
- Directive: "DIORAMATES — PREMIUM COZY TOYBOX MASTER VISUAL IMPLEMENTATION DIRECTIVE" (2026-12-17). Branch `feat/v02-toybox` from main `fe2b73f2`, recovery ref `refs/recovery/20261217/pre-v02`.
- Delivered (real Electron, `reports/production/v01-visual/{v02-before,v02-after}`, 28 shots each, 0 errors/0 console): `src/desktop/player/toybox.css` design tokens (warm ivory, peach, sakura, sage, powder blue, lavender, honey, cocoa; per-panel accents; radii/shadows/easing; Thai-capable system font stack), `src/desktop/player/icons.ts` illustrated gradient icon set (≈60 icons in one hidden SVG sprite; no emoji), HUD resource chips (dew/Stardust/tickets, never two dew counters — Shop/Wishes titles no longer repeat the balance), dock with Home + Journal doors and per-destination accents, illustrated camera bar (+ Focus habitat), sticky sheet headers with icon badge/count/close, Eggs incubator cards, Wishes machine stages with real reward previews (rig portraits / tile slabs), Collection progress + filter chips (all/found/not yet/awake/resting/families/rarities) + friend cards + catalog silhouettes + Creature Profile (focus, follow, rename, style, wake/rest, bond, personality, friends, memories — only existing data), Shop card grid + celebration event cards, Habitat plot card + tile card grid + placement spots, Journal scrapbook (polaroid snapshots, bond cards, memory list, blueprint/milestone badges), Settings preset cards + category tabs + camera card (same camera actions as the bar), reveal rays/"New friend!" ribbon/Skip (reduced motion keeps the direct card), toasts with icons, layout tiers `body[data-pb-layout]` compact/standard/expanded (`layoutTier`), bounded portrait cache (256, `PocketWorld.rememberPortrait`). Tests `tests/playerUiToybox.test.ts` (8).
- **Decision — natural scrolling replaces the V01 page carousel** (directive §: "no empty pagination pages; natural scrolling instead of pagination"). `paginateSheet()` is kept behind `PAGED_SHEETS = false` (reversible, one constant). Not an approved feature removal: V01 pagination was itself an unapproved candidate.
- **Not done / limits:** no rounded display webfont (downloading a font needs owner permission; system stack Segoe UI Variable / Leelawadee UI / Noto Sans Thai is used); multi-draw not added (no approved API/pricing); no Sound or Accessibility settings categories beyond existing real settings (reduced motion follows the OS preference; no new invented toggles); in Compact the camera bar steps aside while a panel tray is open and Home/Journal doors fold away (Journal stays reachable via Collection → Journal tab); `ui.css` (V01) still underlies `toybox.css` — a later cleanup can fold the two; icons are agent-drawn provisional art; all screens are candidates — **Product Owner visual approval pending**.

## BL-0041 — V02.1 UI layout correction: flat layered UI, spacing tokens, fixed window presets (IN PROGRESS, candidate; Product Owner visual approval pending)
- Directive: "DIORAMATES — UI LAYOUT CORRECTION" (Product Owner, 2026-12-17). Same branch `feat/v02-toybox`; extends BL-0040.
- **Fixed window presets replace free resizing.** `content/desktop.json` `window.presets` Mini 480×460 / Standard 640×600 / Max 960×720 (logical px = Electron DIP, so Windows DPI scaling is applied by the OS), `defaultPreset: standard`. `electron/window-presets.cjs` (pure: list, legacy map small/medium→Mini, large→Standard, fit-to-work-area with step-down, corner-keeping placement clamped inside the work area); `electron/main.cjs` window `resizable:false`, minimum = Mini; `applyWindowPreset` (persists `settings.windowPreset` + bounds, keeps the screen corner, steps down to the largest preset that fits and tells the page so the player sees why); refit on `display-added/removed/metrics-changed`; tray "Window size" radio list; Ctrl+wheel steps one preset per gesture instead of free resizing; IPC `pb:window-preset` / `pb:window-preset-get`. Player UI: HUD window control (cycles Mini → Standard → Max), Settings → Window "Window size" chooser (`data-control="windowPreset"`), fit-failure toast + note. Tests `tests/windowPresets.test.ts` (4), `tests/playerUiToybox.test.ts` layout/next-preset (3).
- **Superseded requirement (recorded, PO-authorised):** the earlier V4 support for arbitrary player window sizes down to 260×240 (and the 340×320 tier) is superseded for player-facing window management. r07b's 260×240 Settings check is retired and its 340/460/640 checks now run at the Mini/Standard presets through the real preset path. Benchmarks keep `--window-size` (perf mode only).
- **Three designed layouts** (`layoutTier` → `body[data-pb-layout]` mini/standard/max): Mini and Standard are a tray above the dock and left of the camera rail; Max is a 520 px right side panel with the camera rail beside it and the world's view centre slid into the free area (`WorldCameraController.setViewInsetRight`, eased; target/zoom/follow and the saved camera are untouched). The sheet fits its content (no tall empty panels).
- **Flat & layered:** spacing tokens `--sp-xs…xxl` 4/8/12/16/24/32 plus header/nav/button/control/icon/radius/rail tokens in `toybox.css` (V02.1 layer). One surface per screen; cards only for collectibles (creatures, tiles, styles, shop offers, celebrations, eggs, snapshots). Flattened: section heads (no bar), header status (text, not a pill), progress, plot summary, camera guide, settings groups, pity block, profile sections (dividers), folds (dividers), odds links, wallet (accessible summary only — the HUD is the one visible balance), shop front banner (folded into the subtitle), legacy shell dew pill hidden (no duplicated HUD). Journal: one page — polaroid photos as the only cards, bonds as a flat grid, memories as a timeline, empty album as one line. Collection family/rarity filters become secondary ("Family & rarity" toggle). Trial banner → compact "Trial" indicator in the header that opens to the full disclosure (text kept for screen readers and honest-copy checks).
- **Evidence:** `tools/evidence/v02-layout-capture.mjs` → `reports/production/v02-layout/after/` 39 real-Electron screenshots (Home, Eggs, hatch reveal, Wishes, wish reveal, Collection, Profile, Habitat, Journal, Shop, Celebrations, Settings, Settings → Window at each preset + restart) and **48/48 checks**: not resizable, Standard default, each preset exact size inside the work area with its layout, camera unchanged by preset switches, camera bar zooms at each preset, every sheet inside the window and clear of camera rail/dock/HUD with no sideways scroll and no card-in-card, HUD control cycles, preset saved and restored after restart, 0 renderer errors.
- **Limits:** one 1920×1152 work area at 100 % scale was available — other DPI scales and a real second monitor were not exercised (the code path uses Electron DIP bounds and display events; unit tests cover off-screen/second-display placement). `ui.css` still underlies `toybox.css`. Product Owner visual approval pending; no approvals recorded.
- **Regression & performance (final build):** `npm run check` exit 0 (100 files / 1,153 tests). Real Electron: r07b (Mini/Standard presets, incl. High Contrast and Adaptive-in-first-view at Mini) pass; r06-gacha, r06-journal, r06-progression, r06-events, r06-fresh-journey, r10-living (13/13), r15-snapshot-media (11/11), v01-camera-acceptance pass; r12-continuation18 keeps only its 4 known blueprint 6-of-9 assertions (pre-existing harness vs the C19 nine-tile rule, BL-0039). Collection first open (v01-visual-capture frame gaps, 226 frames): median 16.7 → 16.7 ms, p95 17.3 → 16.8 ms, max single frame 66.7 → 116.6 ms. Two mitigations (content-visibility on long grids, sheet-rooted lazy portraits) did not move that one first-open frame; it is **open** (profile the first sheet build before the next UI slice).
- Harness changes: r06-progression counts the illustrated star icon instead of a ★ glyph; r07b `resize()` uses the real preset path; `v01-camera-acceptance` deletes its tracked video on rerun — restore with `git checkout -- reports/production/v01-camera/video/` after running it.
- **Local candidate:** integrated by fast-forward into local `main` at `4811a2d6` (task branch retired). `npm run install:local` rebuilt the unpacked app and installed `%LOCALAPPDATA%\Programs\Dioramates\Dioramates.exe` (unsigned). Normal launch outside the harness with an isolated temp profile: visible, responding window titled `Dioramates` at the Standard preset 640×600, 4 processes, 163 MB, startup log `startup-complete` with no errors; closed after the check. Portable `.exe` (`npm run dist`) not rebuilt this round.

## BL-0042 — Short, sparse grass and foot-sized faint footprints (DONE as candidate; Product Owner visual approval pending)
- Product Owner request (2026-12-18, with a screenshot): grass no taller than a creature's feet and much sparser; the brown mud disc under resting creatures shrunk to foot size and much fainter.
- Cause of the disc: bare-soil/muddy footprint glyphs were drawn at 2× the true contact radius (`surfaces.look.trackScale` 2) with a bright rim, so prints piling up under a resting or drinking creature merged into a brown disc with ring lines.
- Changes (content-driven): new `tiles.scatter.grassHeight` (multiplier on the modelled 30 cm tuft; 0.18 → typical tuft ≈ 5 cm, tallest ≈ 9 cm); grass `grassPerCell` 2.2 → 0.8, clumps `floor` 0.28 → 0.12, `perClump` [5,11] → [2,5], `radius` 0.078 → 0.06, `singles` 0.3 → 0.08, `lush` 0.35 → 0.2; new `surfaces.look.trackOpacity` (non-snow prints) 0.4 and `trackScale` 2 → 1 (prints at true foot size). Snow prints unchanged. Flowers and pebbles unchanged.
- Evidence: real Electron before/after close-ups (ignored scratch `reports/tmp/ground-before`, `ground-after`); `npm run check` 100 files / 1,153 tests. Not re-benchmarked (fewer grass instances can only lower scatter cost).

## BL-0043 — Plants by the pond swelled when a creature bumped them (FIXED)
- Product Owner report (2026-12-18): grass and flowers beside the pond grow when a creature walks into them.
- Cause: the bump "shake" (`uShake` in `src/render/materials.ts`) added a sideways offset of `osc × fall × strength × w × h × 6` to every swaying vertex within 1 m of the bumped prop (reeds have `interact.shake`). Short tufts carry full sway weight, so a 5 cm tuft was sheared ~18 cm and tall reeds stretched: they read as swelling. The shorter grass (BL-0042) made it more visible.
- Fix: the same lean is now a rotation about the plant's root (length-preserving), angle capped at 0.3 rad. Real Electron before/after close-up of the pond reeds bumped at full strength (ignored scratch `reports/tmp/shake-close.png`): before, tufts and reeds stretch during the shake; after, they rock and keep their size. `npm run check` 1,153 tests.

## BL-0044 — Living Glade qualification • open • Codex / Human Art Review

- **High, traversal.** The 49 grids in reports/production/living-glade/routes.json are connected. Six habitats have narrow cells for at least one family. Larger bodies can brush scenery or stall at bottlenecks even with routing penalties. Run physical route witnesses for every family on each bridge and narrow approach before release. Keep solid collision and navigation gates intact.
- **Medium, desktop readability.** The front slab just meets the Mini dock and faces remain small at full fit. See D/mini-D-fit.png and reel/mini.webm. Review silhouette separation, cutaway and idle motion at other DPI settings, then adjust safe margins if needed. Test the four families absent from the filmed group at actual desktop scale.
- **Medium, performance.** Max/High under concurrent validation reached 56.39 FPS with 24.3 ms frame P95 in concurrent/max.json. Working set is high across presets. Repeat under controlled background load with private memory, longer soak and hidden-window power measurements. Do not infer power savings from these clips.
- **Medium, sound and release.** The rustle remains opt-in and unauditioned. Verify sound against weather and contact cues with mute, focus and sleep changes. The local build is unsigned and pending Human Art Approval. Keep it off public distribution.

## BL-0045 — P0 creature capacity regression: more than 3 awake creatures on one 9-tile habitat (RESOLVED; the min(purchased, habitat) rule was later superseded)
- Status: Initially fixed 2026-12-18 on `fix/p0-capacity`; **rule superseded 2026-12-19 by ADR 0076 / Product Owner authoritative correction**. The P0 invariant that owned but unplaced tiles never count and that only currently placed tiles support monsters remains correct. The interim `min(purchased creature capacity, habitat capacity)`, edition caps, trial slot entitlements and plot stars were removed because they conflicted with the authoritative rule.
- Current authoritative behaviour: one formula in `src/core/capacity.ts`, `maxActiveMonsters = floor(placedTileCount / 9) * 3` using `collection.habitatCapacity`; no purchased/permanent monster-slot input. Every path (wake, hatch, Gacha creature grant, passive/offline/visit income, bonds/friendship/celebrations, dev fake, save boot) uses the tile-derived maximum. Gacha creature grants and hatches arrive resting when at capacity; existing overflow is recalled safely on load. Removing a placed tile is now allowed and immediately recalls excess active monsters (never refused by the old plot/pick-up lock); replacement never changes occupied count or recalls.
- Save repair: `reconcileCapacity()` plus new `reconcileLandOnBoot()` run before the world spawns anyone. Deterministic roster-order rest, idempotent, no monster removed; `collection.tier` is the purchased land tier preserved/clamped, obsolete `collection.slots` is ignored for capacity. Desktop boot keeps a byte-verified `save.pre-capacity-repair-*.json` (or `save.pre-land-repair-*.json` for placement-only repair) before persisting once. Envelope/schema versions unchanged; historical migrations kept.
- UX (replaces the old plot card / “awake spot” copy): World status shows Unlocked/Occupied/Empty land slots, Available inventory tiles, Active monsters vs Maximum active monsters, Next monster capacity and tile-derived guidance; Expand Land / Replace Tile / Cancel when full; warning dialog before a removal that will recall monsters. English + Thai catalogs updated; automated i18n parity passes, human native Thai/visual review pending (BL-0075).
- Evidence: old `tests/capacityP0.test.ts` and plot-based `tests/progressionPlayer.test.ts` retired and replaced by `tests/authoritativeWorld.test.ts` + rewritten `tests/progressionContract.test.ts`; `npm run check` and real Electron gameplay evidence are recorded in BL-0073, `docs/production/QA/WORLD-CAPACITY-CORRECTION.md` and `reports/production/world-capacity/`. Old `tools/evidence/p0-capacity-e2e.mjs` and the R03/R05 plot-slot simulation remain historical research artifacts only (BL-0074), not current acceptance evidence.

## BL-0046 — Shipping runtime started with 3 purchased creature spots while trial started at 1 (RESOLVED — superseded by authoritative correction)
- Status: Resolved 2026-12-19. The old premise of “purchased creature spots”, a shipping tier creature count and a trial starter entitlement is retired. In every profile a new player owns nine unlocked/occupied starter land slots; with all nine valid starter tiles placed the maximum active monsters is three by the authoritative placed-tile formula. No permanent monster slot is sold or counted, so the shipping-vs-trial starter discrepancy no longer exists. Land expansion tiers are land-only and preserve approved prices 350/800/1600. See ADR 0076 / BL-0073.

## BL-0047 — `r12-continuation18-e2e` blueprint checks stale since Continuation 19 (OPEN, harness)
- 4 checks expect the forest blueprint to be discovered at 6/6 bound tiles; since C19 a blueprint needs all nine authored tiles (real Forest binds 6/9), so discovery cannot happen. Already noted as "4 known blueprint assertions" in BL-0041; unrelated to capacity. Rewrite those checks against a test-only nine-tile theme.

## BL-0048 — Art & Feeling First: Forest Glade golden scene (IN PROGRESS; slice 1 light/colour/atmosphere delivered, Human Art Approval pending)
- Product Owner directive "DIORAMATES — ART & FEELING FIRST" (2026-12-18): emotional experience and visual craft first; Forest Glade is the Golden Benchmark Scene before any rollout.
- **Slice 1 (done as candidate):** Forest Glade light arc (ADR 0056, technique `habitat-light-arc` trial, review package `docs/production/QA/ART-GLADE-LIGHT.md`). Root cause of the flat day found by probe: the neutral studio environment light supplied more than half of the evening light. Per-habitat `scene.atmosphere.light` (Glade only; other habitats byte-identical): warm-key/cool-fill colour temperature arc, sun-led long evening shadows, colour-keeping night grade (`gradeChroma`), visible cool cloud shadows. Evidence `reports/production/art-glade/` (paired captures at six hours, afternoon→night recordings, cloud sequence, look metrics, perf). Perf neutral (60 fps, same calls/triangles); golden-hour GPU P95 +1.6–3 ms in short runs — re-measure in a soak.
- **Slice 2 (done as candidate):** friend greeting exchange + readable emotes (ADR 0057, technique `friend-greeting-exchange` trial, review package `docs/production/QA/ART-CREATURE-GREETING.md`, evidence `reports/production/art-creature/`). Close-up film showed the rig already has anticipation/follow-through/springs/gait; the gap was social staging and unreadable emotes (scale 0.2 → 3 cm heart). Tool `tools/evidence/art-creature-film.mjs` (`--original`, `--frames --fast`, `--video`, `--perf`).
- **Slice 3 (done as candidate):** Forest Glade trodden meadow (ADR 0058, technique `trodden-meadow-memory` trial, review `docs/production/QA/ART-GLADE-TRAIL.md`). A walk produced 35 steps and no visible answer: grass pressure recovered at 1.4/s; Glade now 0.06/s plus a lighter sage ground tint. Open: pond bank reach 0.3 m (a creature on the sand rim does not ring the water).
- **Slice 4 (done as candidate):** Forest Glade firefly light pools (ADR 0059, technique `firefly-light-pools` trial, review `docs/production/QA/ART-GLADE-NIGHT.md`), plus the BL-0049 firefly fix below.
- **Slice 5 (done as candidate):** body-form signatures, one flourish and one gesture tempo per family (ADR 0060, technique `body-form-signature` trial, review `docs/production/QA/ART-CREATURE-PERSONALITY.md`).
- **Slice 6 (done as candidate):** Forest Glade dawn ground mist (ADR 0063, technique `dawn-ground-mist` trial, review `docs/production/QA/ART-GLADE-DAWN-MIST.md`); the pond does not take the mist yet.
- **Wind feeling (done as candidate):** trees/bushes swing downwind (fixes mesh-wind off in game + mis-scaled for source-unit meshes), air streaks per gust, friends lean/squint/brace (`gust` stimulus, `brace_gust`), wind swell when sound on — Glade only (ADR 0065, technique `visible-breeze` trial, review `docs/production/QA/ART-GLADE-WIND.md`). Open: the tree shadow does not sway; streaks can drift slightly past the island edge.
- **Technique pass (done as candidate):** learning videos V48/V36 applied to the Glade — storm flash + delayed thunder + friend startle, rain mist, rainbow after a shower, drifting cells on the pond (ADR 0064, techniques `storm-flash-and-rainbow` and `moving-lake-cells` trial, review `docs/production/QA/ART-GLADE-WEATHER-WATER.md`). V62 fluffy trees not applied (owner-tree policy; owner decided 2026-12-18: leave owner trees exactly as they are, no shading preview). Hail and heatwave shimmer from V48 not built.
- **Next slices (not started):** a species-own new gesture per family after review; mist over water; pond rim ripple; composition pass at Mini/Max; rollout to the other habitats after Human approval. Earlier list (partly done in slices 2–5): (idle variety by body form); environmental cause and effect (wind gusts visibly ripple grass/canopy together, petals react to creatures, water reacts to steps); warm night light pools (fireflies, glowing buds) and dawn mist; composition pass at Mini/Max; rollout to the other habitats after Human approval. Learning-index videos to apply: "This grass knows where you are", "Winter in my game uses the same map", "The water in my game mirrors the trees", "Which is the best — I only used 2 lights", "Power of light".
- Harness note: `tools/evidence/art-glade-capture.mjs` (`--original` removes the Glade profile at runtime for a fair same-build before; `--perf`, `--video`), `art-glade-probe.mjs` (one hour with each light term off), `art-glade-seq.mjs` (timed sequence).

## BL-0049 — Fireflies invisible in every habitat since the orthographic World Camera (FIXED 2026-12-18)
- Found in Art & Feeling First slice 4. The firefly point size was `uSize · uScale / depth`, correct for a perspective camera. The orthographic World Camera (ADR 0038, 2026-12-15) stands about 72 m from the diorama, so every firefly was drawn about 1.8 px wide: a player-facing feature silently lost.
- Fix in `src/render/ambient.ts`: under an orthographic projection the sprite uses its metric size (`uSize · P[1][1] · viewport/2`, about 14 px in the default view). The perspective path is unchanged. Test `tests/gladeLight.test.ts`. Evidence `reports/production/art-creature/night-light-before-after.png`.

## BL-0050 — Natural terrain finishes across registered habitats

- Working visual trial pending human review. Validate Mini mode, dawn and night, and longer rain and snow scenes before visual sign-off. Capture sustained GPU cost on an integrated-GPU laptop across the supported quality tiers. In two short Sakura A/B passes, GPU median rose by 0.43 and 0.70 ms while frame p95 stayed at 16.8–16.9 ms. [Probe](../../reports/screenshots/natural-surfaces/sakura-ab.json).
- The connected Lab uses its existing shared water and weather atmosphere. Land palettes now follow the source habitat. Per-habitat water looks in the connected Lab still need a separate review.
- Lightweight publishing still needs the existing launcher and release-report policy findings resolved. Local runtime and Studio review are available.
- See [ADR 0067](../../bible/decisions/0067-natural-terrain-finishes.md) and the [paired desktop captures](../../reports/screenshots/natural-surfaces/comparison.jpg).

## BL-0051 — Living World golden samples (candidate)

- Five in-game samples on the shared stimulus pipeline (ADR 0068): double-take anticipation, rainbow wonder, shared attention, cursor eye contact + return greeting + pet melt, golden-hour sunset watch. Pending Human Art Approval ([review](QA/ART-LIVING-WORLD.md)). Open: tuning after review, a wide-and-close rainbow shot, double-take frequency in Autumn Hollow (Glade measured 0.5/friend/min), cursor glance-away variation, other window sizes.

## Localization addendum — 2026-12-18 (lead; `feat/localization`, ADR 0069)

Thai + English localization (1,527 keys each, 100% catalog coverage, 0 hardcoded UI hits, real Electron 136/136 checks,
English r07b 32/32, full check green) is implemented and verified on task branch `feat/localization`; not merged to
`main`, not approved, not published. Full report: [IMPLEMENTATION_REPORT](../localization/IMPLEMENTATION_REPORT.md) ·
[VISUAL_VERIFICATION](../localization/VISUAL_VERIFICATION.md) · [PERFORMANCE](../localization/PERFORMANCE.md).
Residual items BL-0052–BL-0054 below; none is a localization test/catalog failure.

## BL-0052 — Human native Thai linguistic review + human visual/art acceptance of Thai localization (OPEN, P1, human decision)

- Status: Open — pending human action; automated parity, glossary self-review, font evaluation and screenshots are not approval.
- Scope: 1,527 Thai keys across 26 catalogs; [THAI_REVIEW.md](../localization/THAI_REVIEW.md) §7 lists reviewer taste/register
  items (`ขอพร`, `การันตี…ขึ้นไป`, `เพื่อนซี้/เพื่อนรู้ใจ`, poetic skin/tile names, `เอ๊ย` vocative, short `แลกของซ้ำ`, etc.) and
  source notes. Human visual acceptance covers the 58-shot Thai/English set, Noto Sans Thai choice/typography and OS-drawn
  native chrome. `approved/` was not touched; no translation/font/screen is marked approved. Owner: Product Owner/human Thai
  reviewer + art/visual reviewer.

## BL-0053 — Localization verification coverage gaps (OPEN, P2, evidence expansion; not a known runtime defect)

- Physical Windows Thai keyboard/IME composition: the real `<input>` under `lang="th-TH"` is verified with Unicode injection
  (`เจ้าตัวน้อย`), exact storage, dialogue interpolation, language switch and relaunch; OS candidate-window/key-sequence
  composition was not driven. Native OS-drawn tray menus, `title` tooltip popups and fatal/startup dialogs: labels, loader
  parity/fallback and runtime tray checks exist, but the lead E2E cannot screenshot those OS surfaces (only page chrome and
  the in-app placement hint). Broader live Thai journeys: multi-guest celebration rendering and snapshot create/remove
  captions are covered by structured-message/UI tests and the UI engineer's trial panels, not by a lead screenshot; Wishes
  history/exchange were re-probed by the UI engineer, the lead captured the Wishes main screen.
- Environment matrix: only 100% and 125% device scaling, one machine/GPU/display; other DPI values, second monitor and OS
  text scaling were not exercised. Performance is a bounded medium/active A/B (n=2/side, 5s, heap noisy), not a full matrix,
  soak or packaged exe run; the installer/portable artifact was not rebuilt in this pass.
- Owner: next localization/UI or release-evidence pass when hardware/packaging is available.

## BL-0054 — English base placement hint keeps pre-existing HUD overlap at Standard (OPEN, P3, visual consistency)

- Status: Open — pre-existing English layout left untouched to preserve the verified English baseline. The base `.pb-hint`
  is top-centre at `left:50%` with auto width, so at Standard it overlaps the second resource pill and its action buttons
  wrap narrowly. Thai got an explicit centred width below the HUD, clear of pills/camera rail/dock, with nowrap actions
  (`th-tooltip-placement-hint.png`; overlaps `[]`, buttons single-line 30px). Decide in a future UI pass whether to adopt the
  below-HUD layout for English too, then re-capture `r07b`/English hint evidence. Owner: UI/lead.

## BL-0055 — Versioned persistence, save migration, portable backup, NSIS installer and release automation (RESOLVED technical, 2026-12-18)

- Status: Resolved technical on `feat/persistence-release` (pending independent review / human release decisions). Engineering implementation only; not a release approval or public distribution.
- Severity: P0 (progression integrity) / P1 (installer/update)
- Decision References: ADR 0070; permanent [Save and Release Standard](../../docs/persistence/SAVE_AND_RELEASE_STANDARD.md); Bible 08/09/10; AGENTS PLAYER PROGRESSION IS SACRED.
- Affected Systems: `electron/{app-info,save-schema,save-migrations,save-backup,persistent-save-store,update-service,snapshot-store,main,preload}.cjs`, `src/desktop/main.ts`, `src/desktop/player/{index,viewModel}.ts`, `locales/{en-US,th-TH}/{shell,ui-settings}.json`, `package.json`, `build/`, `tools/release/`, `tools/evidence/persistence-bench.mjs`, tests and docs.
- Implemented: canonical player-data identity `%APPDATA%\Dioramates` with isolated PB_USER_DATA and read-only `--profile-info`; envelope v5 (app/save/content versions independent, stable playerId/createdAt, revision); sequential pure CJS v1→v4→v5 migration registry with future envelope step support, pre-migration/pre-update exact copies, idempotent retry and newer-schema protection; atomic primary writes with last-good rotation and bounded checkpoints/daily/pre-migration/pre-update/pre-import backups; verified quarantine and ordered backup recovery; debounced non-critical saves/synchronous value commits/forced graceful-exit save/flush handshake; import-reload and update write fences; strict five-field portable backup export/import with embedded snapshot pictures, size/schema validation, one-time token, explicit confirmation, pre-import backup and failure preservation; tray version tooltip/menu entry/version dialog/Settings/Check for Updates; Settings About & Updates with export/import/open folder/diagnostics/user-controlled update states; production NSIS assisted per-user installer + portable target, original icon, `npm run dist` wrapper, `npm run release:check` manifest/notes/PE/signing/version gate; real installed QA A–F evidence (see [RELEASE_QA.md](../../reports/production/release/RELEASE_QA.md)).
- Evidence: `npm run check` exit 0 — see docs/persistence/IMPLEMENTATION_REPORT.md for exact final counts; migration 81 tests, persistenceRelease 16, backup vault 5, update service 7, appInfo 5 plus existing suites; real Electron persistence lifecycle smoke (onboarding→envelope→quit rotation→relaunch→corrupt-primary last-good recovery→newer-schema protected gate, 0 renderer errors); installed verification in reports/production/release/installation-verification.json + RELEASE_QA.md; benchmark reports/production/persistence/performance.json; About/tray evidence linked from the implementation report.
- Remaining: public distribution/signing BL-0056; online feed/hosting BL-0057; full candidate FPS/soak BL-0058; human Thai/visual review BL-0059; independent review/merge/publication decision by owner.

## BL-0056 — Windows publisher code signing / SmartScreen reputation (OPEN, P1 release blocker for public distribution)

- Status: Open — no code-signing certificate/credentials are configured or fabricated. Installers and executables report `NotSigned`; Windows SmartScreen/"unknown publisher" warnings are expected.
- Impact: Local/QA installs work, but an unsigned public release is not release-qualified. Never instruct players to bypass SmartScreen or enterprise policy; never claim signed status.
- Next Action: Owner supplies an approved Authenticode code-signing certificate/HSM/cloud-signing process; wire signing into the production pipeline without committing secrets; re-run `npm run release:check` and installed QA, then remove this blocker for public distribution. Owner: Product Owner/release.

## BL-0057 — Online update feed, hosted release infrastructure and baked-in feed URL (OPEN, P1/P2; manual path complete)

- Status: Open — manual in-place NSIS updates are implemented and verified. Online checking/download/verification/user-controlled launch is implemented in `electron/update-service.cjs` and tested against loopback HTTP fixtures, but the shipped app is intentionally **unconfigured** because no real release host, published feed, installer artifact URLs or signing credentials exist. `DIORAMATES_UPDATE_FEED_URL` is an explicit operator/QA hook, not a shipped endpoint; no endpoint/credential/cert was invented. electron-builder's generated app-update.yml/electron-updater are unused.
- Next Action (exact remaining setup): choose and fund a durable HTTPS release host serving feed schema v1 with signed installers + SHA-256/size; add atomic release publication after human approval; bake a human-approved feed URL into a future build (resource/extraMetadata, not only env) or adopt signed electron-updater via a separate approved ADR/dependency decision; complete hosted end-to-end check (check→download→verify→pre-update backup→interactive install→relaunch/migration/update-completed); then and only then update About/tray copy/DoD from "manual path/unconfigured" to supported online self-service. Owner: Product Owner/release engineering.

## BL-0058 — Full packaged-candidate FPS matrix, memory soak and multi-size visual soak not re-run for persistence release (OPEN, P2 evidence gap; not a known regression)

- Status: Open — persistence adds no per-frame work/serialization and the legacy-vs-envelope microbenchmark is recorded in reports/production/persistence/performance.json (save p50 ≈2.5→2.8 ms, p95 ≈3.7→4.2 ms, load p50 ≈0.08→1.7 ms once per launch, 0.02 ms serialization for 9.5 KB payload, bounded 3 checkpoints+1 daily+last-good after 80 writes, continuous-burst writes 200→1 due to 450 ms debounce). Full Low/Medium/High × 30/60 FPS × background/power-saving matrix, long idle/memory-leak soak and real 12-friend soak on the final installed 0.2.0 artifact were not rerun this round. Existing localization A/B baseline (59.96 vs 59.95 FPS median) is unchanged evidence from the prior commit, not a new measurement of 0.2.0. Owner: perf/release-evidence pass on final installer; record results in reports/production/persistence or release QA before claiming performance sign-off.

## BL-0059 — Human Thai linguistic + visual review of new persistence/About/tray/installer copy (OPEN, P2 human review)

- Status: Open — new shell/recovery/tray/About/Updates/backup/installer strings are complete in en-US + th-TH and pass automated parity/ICU/unused/hardcoded checks. Human native Thai review and human visual acceptance of new About/Updates section, recovery gates, tray tooltip/menu, native dialogs and installer language resources remain pending; automated checks are not approval. OS-drawn tray/menu/tooltip screenshots were captured only as far as the evidence states in the implementation report; OS shell drawing is environment-dependent. Owner: Product Owner/Thai reviewer/UI; related BL-0052/BL-0053.

## BL-0060 — Release channel identity and public distribution approval (OPEN, P2/P1 governance)

- Status: Open — this build reports channel "local" (unsigned local/QA build) in About/native version dialog; no stable/beta public release channel has been approved, signed or published. The lightweight GitHub snapshot publisher is not an installer/update distribution channel and was not used. The new installer, manifests and release notes are local/QA artifacts; no commit was pushed, tagged, signed or published. Owner: Product Owner for channel naming, signing, public release approval and distribution path.

## BL-0061 — Living gardens provisional spatial, seam-clearance and anchor warnings (OPEN, P3 provisional geometry; non-blocking)

- Status: Open — the 13 Living gardens scenes are provisional and pass whole-content validation with 0 errors. Every solo garden and every four-garden 36-tile composition has one walkable navigation component and every reachable POI is reachable; A* succeeds between every habitat pair. The warnings below are recorded honestly rather than silenced by deleting collision boundaries or weakening thresholds. Owner: Product Owner/art review; technical evidence from the 2026-12-18 recovery.
- Severity: P3 (visual/composition quality and roominess warnings; no blocked or unreachable tile).
- Observed solo warnings: `ember-valley` `forge_cinder_tree` solid footprints 81 % of its tile (limit 65 %), open walkable ground 13 % (limit 40 %), plus `anchor forge_cinder_tree.c.leaf-fall_0` and `snow-cap_0` have no walkable cell nearby; `alien-lunar-garden` `luna_prism_tree` 91 % / 31 %; `clockwork-botanical-garden` `brass_clockmakers_tree` 68 % density only; `crystal-cavern` `geode_amethyst_tree` 91 % / 36 %. These are large authored hybrid-tree landmarks on a single 2 m tile; the tree's own root footprint accounts for the density, creatures navigate the surrounding cells, and the two ember anchors are optional weather-tag anchors rather than the local discovery target.
- Observed cross-habitat warnings in the staged 36-tile fixture groups (G1–G4; see [static evidence](../../reports/production/living-gardens/recovery/static-validation.json)): G1 STRUCTURE_CLEARANCE — `fantasy-tea-garden:matcha_golden_tea_tree.c` hybrid_tree_v2 crown reaches down to 77 cm inside `countryside-waterfall-village:mill_bakers_cottage.c` frost_alpine_cottage (163 cm tall); G2 CANOPY_OVERLAP — `pastel-french-garden:rose_topiary_terrace.c` hybrid_tree_tropiary and `frostland-kingdom:rime_silver_bough.c` hybrid_tree_frozen crowns overlap 44 % of the smaller crown (limit 35 %); G2 STRUCTURE_CLEARANCE — `enchanted-twilight-forest:dusk_violet_crown.c` hybrid_tree_v3 crown reaches 73 cm inside `pastel-french-garden:rose_ivory_gazebo.c` sakura_pavilion (198 cm tall). G3 and G4 only inherit their members' solo density/open-space warnings. No error is reported in any group.
- Direct tile seam crossings: G1 55/60, G2 55/60, G3 55/60, G4 54/60 adjacent tile pairs have at least one directly walkable nav-cell edge; all 60 seams per group have equal level, matching origins and zero measured terrain-height difference across 1,120 non-water physical samples. The zero-crossing seams are intentional water banks/pond edges at bridges or solid props; the only cross-habitat zero crossing is G4 `crystal-cavern:geode_glowcaps` → `oasis-ruins-sanctuary:jade_sun_archive`, blocked by the archive landmark's solid footprint, and both tiles remain connected around it.
- Superseded 2026-12-18: the habitat art correction (ADR 0072) re-laid all 13 gardens; the current warning list is BL-0066. The text above describes the recovered Astra layouts.
- Next Action: Human art review decides whether the focal-tree scale/offset or the seam-sensitive tree/cottage/gazebo arrangements need refinement. Do not remove legitimate collision boundaries or shrink the creature to satisfy a warning. Any later layout change must update the explicit warning snapshot in `tests/livingGardens.test.ts` and recapture affected previews. Raw diagnostic observation: across recovery reruns the long G1 fence-side approach arrived 3.3–5.9 cm from its POI and the engine's transient `blockedStop` flag was set on some runs (including the final committed review-fix evidence at 0.059 m with `ok:true`, `arrived:true`, `stillMoving:false`, 0 overlap samples, and all 16 discovery rows/4 duets passing) and clear on others; G2–G4 were consistently `blocked:false`. All runs keep the raw flag in the evidence JSON; watch it if a future behavior ever needs exact-centimetre POI arrival. Review fix: the independent read-only reviewer noted the original tool attributed companion labels from cells while using fixed agent indices; the tool now selects resident agents by home-habitat identity (all four `residentAgentsMatchedCells:true`) and evidence/docs were regenerated. No blocker; no design changed.

## BL-0062 — Missing optional behavior POI tags in provisional habitats (OPEN, P3 content/behavior completeness)

- Status: Open — standalone `validateContent` reports `behavior: no reachable POI tagged "flower"` for 8 of the 13 new scenes (`forgotten-hollow`, `oasis-ruins-sanctuary`, `fantasy-tea-garden`, `frostland-kingdom`, `golden-oasis`, `ember-valley`, `alien-lunar-garden`, `crystal-cavern`) and for 5 pre-existing scenes (`sakura-retreat`, `autumn-hollow`, `coral-lagoon`, `frostveil-village`, `sunbloom-desert`). `clockwork-botanical-garden` and `crystal-cavern` additionally have no reachable POI tagged `rest`. The current CLI validator filters these behavior messages for extra scenes, so the recovery static evidence records the full list explicitly. Owner: Product Owner/behavior content; pre-existing gap, not introduced as a crash by the recovery.
- Impact: non-blocking for navigation and the tested local discoveries, which use `observe` POIs in every garden. Behaviors that look up `flower` (sniff_flowers) or `rest` (rest_in_shade, nap, night_sleep) have no matching affordance in those scenes and are skipped/unavailable. It is a content-completeness gap, not something to fix by renaming tags silently or adding fake POIs.
- Next Action: Decide per habitat whether to retag a semantically suitable existing anchor or add an art-placed flower/rest affordance, and extend the scene validator report so these warnings are visible in routine runs. Evidence: [static-validation.json](../../reports/production/living-gardens/recovery/static-validation.json) (`gardens[].behaviorWarnings`).

## BL-0063 — New gardens are not enabled in the production connected-world roster (OPEN, P3 product decision; fixture-only 36-tile validation)

- Status: Open/deferred by design — the 13 new scenes are registered as standalone `HABITAT_SCENES` (20 registered scene files total: the 7 pre-existing + 13 new provisional gardens) and run via `--scene=<id>`; `content/environment.json` `world.slots` intentionally still lists the four existing habitats (forest-glade, moonbell-springs, sakura-retreat, autumn-hollow) with `atmosphereFrom: "autumn-hollow"` and no economy/save schema changed. The four 36-tile validations used a disposable staged copy of the built app that overrode only `world.slots` and `world.atmosphereFrom` per group. Owner: Product Owner for scope/registration; this recovery did not expand production wiring.
- Technical result: the shared composer and real desktop runtime already handle those groups when configured — 36 tiles per group, four friends, one navigation component, shared sky/weather/atmosphere from the first group habitat, distinct per-habitat water profiles in `waterByHabitat`, local discoveries per occupied habitat, cross-seam companion play and zero renderer errors. Evidence: [runtime-connected.json](../../reports/production/living-gardens/recovery/runtime-connected.json), [static-validation.json](../../reports/production/living-gardens/recovery/static-validation.json).
- Next Action: If the new gardens are to join the connected/player roster later, define the production slot/atmosphere policy, capacity and purchase flow, update tests/evidence on the real configuration, and re-run the matrix; do not claim they are live in connected worlds today.

## BL-0064 — Living gardens human art/Thai review and full soak matrix pending (OPEN, P2/P3 review gates; automated checks are not approval)

- Status: Open — all 13 scenes remain `meta.status: "provisional"` and ADR 0071 remains Proposed. Complete Thai/English catalog parity and Electron previews are evidence, not linguistic or visual approval. Recovery runtime evidence is short bounded sampling only: 13 solo gardens and 4 composed 36-tile groups at high quality 960×720, 180 requestAnimationFrame intervals after warm-up, focused window, plus a 160×0.04 s weather/rain rotor run for 2 moving landmarks and one scripted camera check; it is not a soak, not Low/Medium/High × FPS matrix, not a low-end GPU/memory claim, and does not include the clay/per-layer/flicker sweep from the visual-validation skill. Owner: Product Owner/Thai reviewer/perf-release; human native Thai review, human art acceptance, full packaged-candidate matrix and long soak remain required before release sign-off.
- Next Action: Review the preserved Astra previews and recovery previews listed in [TEST_EVIDENCE.md](living-gardens/TEST_EVIDENCE.md); record explicit human art/Thai decisions in the Studio approval mechanism, then run the fuller performance/soak matrix on the release candidate.

## BL-0065 — Garden vertical relief cannot use tile levels while the equal-level seam invariant holds (OPEN, P3 art direction/engine decision)

- Status: Open. Raised by the 2026-12-18 habitat art correction ([ADR 0072](../../bible/decisions/0072-habitat-art-correction.md)). Several concepts show terraces, raised ledges and multi-step waterfalls (Countryside, Oasis Ruins, Mossy, Crystal Cavern, Frostland). Every garden tile stays at level 0 because `tests/livingGardens.test.ts` requires equal tile levels across all 60 seams of each staged 36-tile group, and the composer has no ramp/stair seam piece between gardens. Relief therefore comes only from props (mesa, cliff wall, shrine, palace, falls spring). Owner: Product Owner + engine.
- Next Action: Decide whether gardens may use interior levels with ramp tiles (`ramp` cells exist in the tile kit) while keeping outer seams at level 0, then update the seam test and the composition matrix. Do not raise tiles silently.

## BL-0066 — Living gardens spatial warnings after the art correction (OPEN, P3 provisional geometry; non-blocking)

- Status: Open. Supersedes the warning list of BL-0061 for the corrected layouts. Whole-content validation has 0 errors. Each solo garden and each 36-tile group G1–G4 has one walkable nav component, 60/60 direct seam crossings, 0 physical height mismatches and 6/6 cross-habitat A* routes ([static evidence](../../reports/production/habitat-art-correction/static-validation.json)).
- Solo warnings (pinned in `tests/livingGardens.test.ts`): savanna acacia in Oasis Ruins (`jade_acacia_rise`) and Golden Oasis (`dune_acacia_shade`) DENSITY 5.96× / SCALE_DOMINANCE 2.75 tiles; banyan in Mossy (`fern_sacred_grove`) DENSITY 7.20× / SCALE_DOMINANCE 3.03 tiles / OPEN_SPACE 28 %. These are the measured owner silhouettes (crown ÷ height ≈ 1.56 and 1.64). Shrinking either below the 300 cm tree minimum is not allowed. Six STRUCTURE_CLEARANCE notes where a crown reaches over a shelter: hollow tree over the witch's cottage, acacia over the sun archive, pine over the baker's cottage, saguaro over the nomad camp, banyan over the sun shrine, molten tree over the kiln log. Eight OPEN_SPACE notes on full tree tiles: Forgotten Hollow 38 %, Mossy 28 %, Ember 36 %/33 %, Alien 33 %, Clockwork 30 %, Crystal Cavern 14 %.
- Optional decorative anchors without a walkable cell nearby (leaf fall, drips, snow caps, insect perches under full crowns): `jade_palm_court`, `jade_acacia_rise`, `forge_cinder_tree`, `forge_coal_bed`, `geode_amethyst_tree`. Two observe spots: `hush_witchs_cottage.nw` and `rose_lilac_parterre.sw`.
- Next Action: Human art review decides whether any focal tree moves, rotates or changes tile. Any change updates the pinned snapshot and recaptures evidence. Never remove collision boundaries to silence a warning.

## BL-0067 — Owner tree coverage after the art correction (OPEN, P3 asset usage)

- Status: Open. 19 of the 20 owner trees are placed in at least one registered scene ([tree inventory](../../reports/production/habitat-art-correction/tree-inventory.json)). `tree_broadleaf _v1.glb` (`hybrid_tree_v1`) is no longer placed anywhere. It was the glazed stand-in the correction removed from Forgotten Hollow, Mossy and Oasis Ruins, and it stays registered and production-ready for a future temperate habitat. The cubic topiary is the French garden's primary tree and is also reused as a green accent in Clockwork (its owner source has no mechanical variant). Sea grape is used only by Coral Lagoon. No owner tree was modified or regenerated.
- Next Action: Assign the broadleaf to the next temperate/forest habitat instead of adding a new tree. Ask the owner whether Clockwork should get a dedicated mechanical topiary model.

## BL-0068 — Habitat art correction visual gaps and review gates (OPEN, P2/P3 human review; automated checks are not approval)

- Status: Open. All 13 corrected gardens are `provisional` candidates. Evidence is the built Electron runtime at Max 960×720 High from the single primary camera angle ([comparison board](../../reports/production/habitat-art-correction/comparison.jpg)). Known gaps against the concepts:
  - The concepts carry much denser foreground dressing than the reusable prop kit gives.
  - Crystal Cavern is **not cave-like** (a §3 requirement not met). It reads as a dark crystal garden with rock on the back
    edge and the left corner. The kit has no enclosing wall or ceiling pieces, so a real cave needs new owner props.
  - Waterfalls are flat spring tiles with no drop (BL-0065).
  - The Autumn hollow-log den remains in Twilight (centre tile; the concept shows it at a front corner). Ember and
    Crystal Cavern no longer use it.
  - Forgotten Hollow's tree bark reads maroon under its night light.
  - The opposite runtime angle (yaw + 180), which the environment-composition skill asks for, was not captured.
- Human gates: art acceptance of the 13 layouts, native Thai review of the 18 new tile names (`locales/th-TH/gardens.json`), and the full Low/Medium/High soak matrix (still BL-0064).
- Next Action: Owner reviews the comparison board and the solo captures in the Studio review flow, then records decisions. Capture the opposite angle before any acceptance.

## BL-0069 — Orbital sunlight art review and broader GPU coverage (open)

The orbital sunlight and shadow-map scattering trial needs visual acceptance in the Studio. Thin-lit canopy edges can still show sample structure in the rays-only view. Transparent output keeps the diorama’s original coverage, so the opaque preview shows more of the free-air portion of each shaft. Verify the installed Electron build on a second, lower-end adapter and run a longer idle soak. See the [orbital sunlight QA report](QA/ATMOSPHERIC-SUNLIGHT.md).

## BL-0070 — Golden Reach composition proof route misses its arrival tolerance (open)

The isolated Studio proof stopped 0.2983 m from the route goal on the orbital sunlight branch and 0.2992 m on local main f516e61f. The completion assertion allows 0.15 m. The lighting task restores the Vite config factory support so the proof reaches this assertion. Navigation owns follow-up. [QA reproduction](QA/ATMOSPHERIC-SUNLIGHT.md)

## BL-0071 — Three-dimensional solar arc: human visual acceptance (open)

The rejected side-on orbital sunlight now follows the owner's elevation profile: 06:00 at 0°, 85° at noon, 18:00 at 0°. The god-ray volume reaches above the canopy, and only the IBL key is re-baked to follow a high sun, in 5° steps of about 23 ms each (ADR 0074). Rendered Sakura evidence covers 07:30–16:30, both side and gameplay views, plus an accelerated day. All checks pass. Candidate only. The owner decides two things. First, whether midday shafts are visible enough: `middayStrength` 0.36 is an artistic multiplier that now dims about 09:30–14:30; the unforced comparison is in `review-board.jpg`. Second, whether the low-sun crown shadow sheet and the 16:30 veil are acceptable. Medium scattering costs about +0.9 ms GPU over `main`. A later same-session A/B (2026-12-19, `reports/production/celestial-orbit/gpu-ab/`) measured High scattering at noon on Sakura at about +5–5.8 ms (final ≈10.5 ms, 60 fps), on this build and the one before it: the full-height march at a sun near the zenith, which the 17:36 regression never sampled. [QA](QA/SOLAR-ELEVATION.md)

## BL-0072 — Dual celestial orbit and moonlight: human visual acceptance (open)

The moon now travels the sun's orbit, exactly opposite it, through the same directional light, shadow map and scattering pass (ADR 0075). Night keeps each material's colour instead of a uniform blue wash, and the moon gives form at a sixth of the sun's strength. Night shafts below a visibility floor skip the pass. Sakura evidence covers eight hours, both views, two accelerated 24 h cycles, dawn/dusk sweeps, lanterns at twilight and a same-session GPU A/B against the pre-moon build; 19/19 checks pass. Candidate only. The owner decides: whether the new night look is right for habitats without their own light profile; whether the very faint moon shafts on Sakura and Forgotten Hollow are worth their full-pass cost (about 2.6 ms Medium, 6.4 ms High) or should be stronger or off; whether lanterns should stand out more than the measured +9 %; and the per-habitat moon colours. [QA](QA/CELESTIAL-ORBIT.md)


## BL-0073 - Authoritative World Expansion, Tile Placement & Monster Capacity correction (RESOLVED technically on task branch; human review gates below)

- Status: Implemented 2026-12-19 on short-lived task branch `fix/authoritative-world-capacity` from local `main` `7a628042`. Product Owner binding correction supersedes old plot/purchased-awake-slot/edition-cap and min(purchased, habitat) interpretations. ADR 0076; Bible 08 authoritative section + land-expansion generated table; Decision Register updated; planning canon/R05/glossary superseded notes added; old BL-0017/0045/0046 resolved or superseded.
- Owner/write scope: lead orchestrator; gameplay state `src/core/capacity.ts`, new `src/core/land.ts`, `src/world/player.ts`, `src/core/playerApi.ts`, related schema/validator/Studio catalog; desktop boot `src/desktop/main.ts`; UI `src/desktop/player/{index,viewModel,fakeApi}.ts`, `src/i18n/content-keys.ts`, `src/i18n/content-validation.ts`, en-US/th-TH catalogs; tests; ADR/Bible/register/backlog/QA/evidence; `content/skills.json` usage records (canonical formatting). No economy currency/price rebalance, no `approved/` edits, no new save envelope/schema bump, no parallel world system.
- Implemented rules: new player owns 9 unlocked/occupied approved 3x3 starter land slots; approved land expansion tiers (costs 0/350/800/1600 preserved) unlock empty land slots only through content-derived slot catalog; owning/Gacha/obtaining tiles adds inventory only; placement only into empty adjacent unlocked valid land with host seam/navigation/physics gate; mixed themes/rarities count equally; one tile per slot; atomic same-slot replacement returns old tile to inventory and never dips capacity/recalls/charges land; removal allowed, preserves tile/land, updates scene/navigation and immediately recalls excess active monsters (deterministic roster order, full persistent fields kept, no deletion); authoritative capacity is only `maxActiveMonsters = floor(placedTileCount / 9) * 3` from currently placed valid tiles (content rule 9/3), dynamic/reversible/restores automatically; no permanent/permanently-banked/purchased monster slot counts; obsolete `slot:n` offers fail closed without charge. `collection.tier` is preserved/clamped purchased land tier; legacy `collection.slots` ignored for capacity. Boot returns invalid/colliding legacy placements to inventory (approved authored starters at origins take priority; no tile deleted), then recalls overflow monsters; existing byte-verified snapshotSave backs original before persisting reconciliation once; idempotent reload.
- UX/localization: Habitat World status card always shows Unlocked/Occupied/Empty land slots, Available inventory tiles, Active monsters, Maximum active monsters and Next monster capacity + ICU tile-derived guidance; when full, Place offers existing actions Expand Land / Replace Tile / Cancel; inventory rows expose Replace tile; removal that lowers capacity requires reading before/after capacity and recall count and explicit confirmation or Cancel. English + Thai catalog copy complete (1,763 keys each locale, 0 unused/hardcoded); removed plot/awake-spot/star/slot-offer/capacity-full old copy. Thai copy provisional pending BL-0075.
- Automated evidence: `npm run check` exit 0 - typecheck, validate 0 errors, format, schemas, Bible 59 blocks, skills verify 65, i18n PASS, Vitest 121 files / 1,482 tests passed; `npm run build` exit 0. New `tests/authoritativeWorld.test.ts` 19 scenario tests cover mandatory capacity matrix 9/9/9→3 … 27/50/27→9, no partial groups (continues beyond 54 to 90→30), future 9x9/5-tier land catalog, Gacha inventory-only, land-only purchase, locked/occupied rejection, atomic replacement + host/commit rollback, removal recall/restore at 18→17 and 9→8, mixed themes/rarities, passive income updates, legacy reconciliation/ownership preservation and save round-trip restart. Old superseded `capacityP0.test.ts`/`progressionPlayer.test.ts` retired; tests that encoded old plot/awake-spot/slot rules updated.
- Actual gameplay evidence: `tools/evidence/world-capacity-e2e.mjs` -> `reports/production/world-capacity/evidence.json` passed true, 36/36 checks, 14 screenshots, 0 console/page errors on built Electron trial runtime with isolated temporary Low-integrity profile: deployed 3 via Collection UI; actual Habitat Gacha draws granted tiles inventory-only; Replace Tile chooser swapped a Gacha tile into an existing slot and returned old tile; full-land dialog offered Expand Land/Replace/Cancel; bought first land tier (net 349 whole Dew due 350 charge + 1 accrued income in snapshot) leaving 9 empty slots; placed nine by real UI spots, capacity 3 at 17/18 with exact guidance and 6 at 18/18; deployed six; removal warning 6→3 and Cancel no-op; confirm recalled 3 of 6, kept land18 and progress, income halved; restored tile + woke monsters; graceful quit/relaunch preserved all ownership/progression/inventory/world and capacity 6. Shipping legacy case preserved land tier3→36, returned invalid placements inventory-only and recalled 4 excess (3 awake) with recoverable backup. `tools/evidence/world-capacity-thai-capture.mjs` -> `thai-visual.json` passed 5/5 with live Settings Thai switch, bundled Thai font available, all status/dialog copy translated and zero overflow in Standard 640x600 screenshots visually inspected.
- Report: [QA/WORLD-CAPACITY-CORRECTION.md](QA/WORLD-CAPACITY-CORRECTION.md). Skills actually used/recorded: gamedev-game-testing, test-playable-web-games, gamedev-verification, iterate-until-verified (see content/skills.json uses and QA report). Remaining open items: BL-0074, BL-0075, BL-0076 and release QA not rerun.

## BL-0074 - Superseded QA harnesses and historical R03/R05 simulation artifacts still encode the old plot/slot/purchased-capacity model (OPEN, P3 QA-tooling hygiene; not runtime authority)

- The current built-runtime acceptance harness is `tools/evidence/world-capacity-e2e.mjs` plus `world-capacity-thai-capture.mjs`; authoritative tests are `tests/authoritativeWorld.test.ts` and corrected `tests/r03Parity.test.ts` runtime assertions. Older pre-release evidence scripts such as `tools/evidence/p0-capacity-e2e.mjs`, `r06-progression-e2e.mjs` and related docs/screenshots still describe/assert the superseded min(purchased, habitat), starter awake-slot or plot-slot rules; the R03/R05 simulator configs and `tools/simulation/parity.ts` are historical research candidates. They are not used by the Player/runtime, but should be retired/rewritten as a dedicated QA-tooling pass before any release claims cite them.
- Next action: mark old scripts archival/non-acceptance or replace them with authoritative world status/capacity checks; keep historical results clearly dated, do not present them as current evidence.

## BL-0075 - Human native Thai linguistic review and visual acceptance of new world expansion/placement/capacity UX (OPEN, human review gate; automated checks are not approval)

- New English/Thai strings in `ui-habitat.json` (`ui.habitat.world.*`, subtitle), `shop.json` `capacity.guidance` select with nested plurals, `shop.capacity.description`, `shop.tile.description`, `ui-shop.json` section/toast, `ui-collection.json`, `ui-common.json`, `ui-hud.json`, `ui-reveal.json`, `shell.json` reconciliation toasts were authored/translated by the agent. Automated i18n gate passes 100% parity with 0 unused/hardcoded keys; real Electron Thai status card/full-land dialog screenshots at Standard 640x600 showed loaded Thai font, natural wrapping marks and no overflow. That is technical evidence only.
- Human gates: native Thai linguistic review/approval of all changed Thai copy (including long recall warning and expand/collect/expandFirst/max guidance variants), human visual/UX acceptance across Standard/Max/Mini, larger DPI/multi-monitor, Thai/English live switch, assistive focus/Escape/return behavior for new dialogs, and all compact layouts. No approval was recorded by the agent.
- Next action: Product Owner/native Thai reviewer inspects actual runtime and records decisions; any copy/typography adjustments stay catalog-driven.

## BL-0076 - Historical isolated-trial purchases of retired permanent awake spots have no refund/conversion policy (OPEN, P2 product/persistence policy only if such saves are ever promoted; trial profile remains non-live candidate)

- Before this correction the isolated R05 trial profile sold `slot:n` permanent awake-spot entitlements using trial `slotPrices` and allowed up to 36 trial placements without land tiers. Those offers are now retired in every profile (`buy('slot:n')` returns locked without charge) and stored `collection.slots` values are ignored for capacity/land/placement, while the saved currency balance, creatures, owned tiles and purchased land tiers are preserved. No refund, conversion to land, or permanent capacity is granted; shipping legacy saves never had `slotPrices` (their purchased `collection.tier` maps to preserved land tiers only).
- Impact is limited to pre-release isolated candidate trial saves using an internal launch flag/profile that is not the shipping configuration. If such a profile/saves are ever promoted or included in a release channel, Product Owner must decide an explicit versioned, deterministic, audited, non-duplicating conversion or compensation policy through the existing save migration/backup mechanisms; do not silently rewrite/delete trial progress.
- Next action: Product Owner policy decision before any promotion of trial saves; keep trial profile labeled non-final/not approved.

## BL-0077 - Living Collectible Diorama visual direction v1 awaiting human art direction approval (OPEN, P1 art-direction gate; proposal only)

- Status: Proposed 2026-12-19. Bible chapter 17 (`bible/17-visual-direction-living-diorama.md`), ADR 0077, companion board `reports/visual-direction/index.html` and prioritised backlog [VISUAL_BACKLOG.md](VISUAL_BACKLOG.md) (VB-01 to VB-16). Sakura Retreat is the benchmark; its runtime capture was compared with the owner concept and the gap list is recorded in Bible 17 §3.
- Human Decision Required: yes. VB-01 accept, edit or reject the six pillars, the benchmark gap list, the light identity rules, the signature table and the motion and cost rules. Large-scale implementation waits for this decision. Agents do not approve.
- Constraints: owner-supplied trees are not restyled, shaded or animated; approved snapshots and Golden References unchanged; any new player-facing text needs complete English and Thai copy; every new effect is measured with the GPU timer before validation.
- Evidence limits: the captures on the board come from several dates and builds; VB-12 is the fresh capture set. No frame-rate or art approval is claimed.

## BL-0078 - Project synchronization (TECHNICALLY COMPLETE)

The shared registry, Lab previews, generated catalogs and runtime capture checks are recorded in [Project synchronization](PROJECT-SYNCHRONIZATION.md). Human art and Thai review remain under BL-0068, BL-0075 and BL-0077.

## BL-0079 - Asset disposition (OPEN, P3)

The [inventory](../../reports/production/project-sync/inventory.json) lists scanned files without direct bindings and definitions absent from registered scene layouts. Some files may be source art or indirectly referenced. Owners can establish their use and retention policy before any cleanup. Preserve all files and saved IDs in the meantime.

## BL-0080 - Sakura wildlife legibility at desktop size (OPEN, P2 art/content decision)

Dragonflies and bees (ADR 0085) are procedural, provisional and not identifiable by eye in the 460 × 430 desktop capture (`reports/sakura-wildlife/on/screenshots/sakura-close-day--desktop-high.png`). The 640 × 600 gameplay sequence (`reports/sakura-wildlife/sequence/`) confirms they read as specks at that size as well. Choosing a larger scale, a stronger silhouette or fewer, more distinct sprites is an art and content decision for the owner. Do not change creature or wildlife scale in code without that decision.

## BL-0081 - Wildlife interactions not yet built (OPEN, P2 behaviour)

ADR 0085 covers only resident dragonflies, frogs and bees plus the existing koi school. Not built: the koi catching a dragonfly, bird bathing, butterflies visiting flowers as a routine, bats emerging from hollow trees, and rare observation moments. Any player-facing text for these needs complete en-US and th-TH catalogs before it counts as finished.

## BL-0082 - Wildlife tuning control in Lab Studio (OPEN, P3 tooling)

Wildlife counts and tuning are edited in `content/` only. A Studio control would make review faster, but it is not required for the Sakura benchmark.

## BL-0083 - Wildlife expansion to other active habitats (OPEN, P2 content)

The Sakura benchmark is the only habitat with wildlife. Each other habitat needs its own wildlife set, tuned to its identity, checked for performance and verified in gameplay video before it is claimed. Fantasy-habitat identity wildlife is part of this item.

## BL-0084 - Wildlife gameplay evidence and performance measurement (OPEN, P2 QA)

The Sakura A/B run shows about 59.8 fps in every scenario, and GPU time varies with lighting state rather than with wildlife. The run does not isolate wildlife cost. A controlled A/B on the same lighting and camera, plus a short soak, is needed before any performance claim.

## BL-0085 - Koi body bend, tail beat and visibility (OPEN, P2 art/rendering; shared renderer)

Status after the 2026-12-20 rework (ADR 0085): the steering model, shader body bend, obstacle avoidance, sip ripples and
under-water visibility are implemented and the running game shows swimming koi moving across the pond. The body bend and
the tail beat are NOT yet verified on screen: the World Camera's minimum zoom cannot reach a close-up on one fish, and at
normal window size a koi is only 20 to 30 px long. Still open: (1) a verified close-up or a zoomable capture of one koi
showing head-to-tail bend and tail beat over several frames; (2) the teahouse roof has no physical collider, so koi can
swim under it unseen; (3) the static `koi_pond_life` props (approved tile design) are much larger than the swimmers and
share their colours; (4) the marine renderer is shared with Coral Lagoon and Countryside Waterfall Village, which must be
rechecked for the transparent-pass change if they ever enable `marine.wander`; (5) owner art approval.
