# Persistence, versioning and release documentation

This directory is the entry point for DIORAMATES persistence, save compatibility, installation and update work. It is
bound by the permanent **PLAYER PROGRESSION IS SACRED** rules in [AGENTS.md](../../AGENTS.md), Bible chapters 08–10 and the
[Save and Release Standard](SAVE_AND_RELEASE_STANDARD.md).

| Document | What it is for |
| --- | --- |
| [SAVE_AND_RELEASE_STANDARD.md](SAVE_AND_RELEASE_STANDARD.md) | Permanent normative standard: sacred progression rules, profile layout, player-owned state, versioning/envelope, migration framework, write protocol, backup/recovery, export/import, installer/update boundary, future content compatibility, test matrix, security limits and change control |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Implemented modules, storage boundary, write/load/recovery/export/import/update/release data flows and IPC ownership |
| [IMPLEMENTATION_REPORT.md](IMPLEMENTATION_REPORT.md) | Handoff report: status, exact versions, artifact facts, test/performance/install evidence, tray/About screenshots, changed files/commits, blockers and honest limits |
| [ADR 0070](../../bible/decisions/0070-persistence-release-architecture.md) | Accepted engineering decision and alternatives |
| [RELEASE_WORKFLOW.md](../release/RELEASE_WORKFLOW.md) · [RELEASE_QA.md](../../reports/production/release/RELEASE_QA.md) | Production build/release-check procedure and real Windows installation/upgrade/recovery QA record |
| [reports/production/persistence/performance.json](../../reports/production/persistence/performance.json) | Legacy-vs-envelope save/load microbenchmark, serialization, bounded-backup counts and write-coalescing evidence |
| `reports/production/release/` | Installer manifest/notes/build evidence, `release-check.json`, `qa-legacy-build.json`, `installation-verification.json`, screenshots |
| About/tray screenshots | Linked from [IMPLEMENTATION_REPORT.md §7](IMPLEMENTATION_REPORT.md#7-tray-and-settings-evidence); rendered English/Thai About & Updates captures and any OS-tray/native-dialog captures are recorded with their limitations |

## Status in one paragraph

As of 2026-12-18 on task branch `feat/persistence-release` (not merged to `main`, not pushed, not signed, not published):
the production persistence stack (envelope schema v5, 81 migration tests, atomic repository with bounded backups and
recovery, portable export/import, feed-configured but unconfigured updater client), the real NSIS installer + release
automation, tray version/Settings/Check for Updates entries, and the English/Thai About & Updates + backup UI are
implemented and tested. The final installer, automated checks, performance microbenchmark and real installed QA are
recorded in the implementation report. **Remaining blockers/human decisions:** code signing (BL-0056), hosted/signed
online feed + baked URL (BL-0057; manual updates are complete), full packaged FPS/soak matrix (BL-0058), human Thai/
visual review (BL-0059), channel/public release approval (BL-0060), and independent review/merge/publication by the owner.
Unsigned Windows builds show SmartScreen/"unknown publisher" warnings; local saves are not tamper-proof and there is no
cloud sync.

## Quick commands

```powershell
npm run check                       # full gate (typecheck, validate, format, schemas, Bible, skills, i18n, vitest)
npm run dist                        # production build + NSIS installer + manifest/notes (no sign/publish/tag)
npm run release:check               # release gate + manifest/release notes/evidence
npm run release:verify              # inspect installer PE/version/hash/size/signing/resources
node tools/evidence/persistence-bench.mjs
```

Actually installed QA uses fresh isolated profiles (`PB_USER_DATA`) and never a real developer/player profile. See
[RELEASE_WORKFLOW.md](../release/RELEASE_WORKFLOW.md) and [RELEASE_QA.md](../../reports/production/release/RELEASE_QA.md)
for the exact commands, artifact paths and results.
