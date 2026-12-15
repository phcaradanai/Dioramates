# Integration status register

Every task/source of work has an owner, a branch/worktree and an explicit integration status. Update this table when
work starts and when it lands, is preserved, is rejected or is blocked. Use the template at the bottom for new work.

Status vocabulary: `in-progress` · `candidate — pending human approval` · `integrated` · `preserved-only` ·
`rejected` · `blocked`. Approval is human-only (`approved/approvals.jsonl`); `integrated` never means "approved art".

## Register — 2026-12-15 consolidation

| Work / task | Owner / source | Branch / worktree | Commit(s) | Status | Recovery reference / evidence |
|---|---|---|---|---|---|
| Moonbell Springs Habitat 01 + environment changes recovered from the interrupted OMP session | previous OMP session (SIGHUP 11:42:47); consolidated by lead | `main` (primary worktree); was dirty main at `1471953` | `ffbb78d`, merge `b10fd66` | **integrated — art provisional, owner review pending** | `refs/recovery/20261215/main-before`; backup `worktree/`; evidence `reports/moonbell-springs/`, `reports/consolidation/` |
| Owner-supplied tree sources (10 GLBs) + 17 owner reference images | project owner | `main` | `8d1c5d0` | **integrated** | `tools/trees/sources.json` SHA-256; backup `worktree/assets/...` |
| Moonbell QA renders from final `.blend` sources | lead | `main` | `ffbb78d` | **integrated** | `reports/moonbell-springs/blender-qa/` (63 PNG + build report) |
| P03 / P03.1 raw evidence, MVP media/screenshots, candidates, validation summaries | earlier agents; recovered by lead | `main` | `1d827c3` | **integrated** | original backup copy; stale pre-final captures in backup only |
| Generated-profile cleanup: `.gitignore`, removal of 96 tracked P03.1 Chromium cache files | earlier agents; cleaned by lead | `main` | `73bcf7a` | **integrated** (history retained; backup copied) | `.gitignore`; `docs/consolidation/RECOVERY.md`; `worktree/reports/p03_1/` in backup |
| OMP quality-first / balanced profiles, custom agents, live MVP-Efficiency config, quality protocol and P03.2 backlog | earlier agents / owner; consolidated by lead | `main` | `8f2ffa4` | **integrated** | `.omp/`, `OMP-QUALITY-PROTOCOL.md`, `backlogs/` |
| ADR 0033 (egg rolls approved natives) + status/hygiene instructions | earlier agents; corrected by lead | `main` | `c2e0978` | **integrated** | `bible/decisions/0033-...md`, `AGENTS.md` |
| `hybridPhysics` walk failure (pre-existing on `1471953`) | hybrid-grove/physics track; resolved by lead | `main` | `f9bf0b9` | **integrated — resolved** | `reports/p03_1/KNOWN-PREEXISTING-FAILURES.md`; clean-main run 669/669 pass |
| Production health validation for multi-autoload / explicit-model agents | toolchain; fixed by lead | `main` | `8eca1c5` | **integrated** | `npm run production:smoke` → 16/16 physics gates, health PASS |
| `master` @ `9717031` | historical | branch deleted; tip in main ancestry | — | **already integrated** (26 commits behind main) | `refs/recovery/20261215/master`, bundle |
| `rejected/m06-art` @ `7665a58` | rejected M06 art experiment | branch kept; no worktree | ancestor of main; rollback `02b827e` | **rejected / preserved-only — never reapply** | branch `rejected/m06-art`, `refs/recovery/20261215/branch-rejected-m06-art`, bundle |
| `art/grubbin-q4` @ `b5aea57` | Grubbin art track | branch + worktree `C:\Users\phcar\.codex\worktrees\grubbin-q4\Dioramates` | 1 commit ahead of `1471953` | **candidate — pending final human approval** (52/60 live, R01 rejected, R02 review-only) | branch, worktree, `refs/recovery/20261215/branch-art-grubbin-q4`, `worktrees/grubbin-q4/`, bundle |
| `art/creature-q4-final-audit` @ `018dedf` | creature art QA | branch only | 2 commits ahead of `1471953` (includes Grubbin) | **preserved-only — review/experimental** (49 approved unchanged, 11 pending) | branch, `refs/recovery/20261215/branch-art-creature-q4-final-audit`, bundle |
| `codex/q5-rarity` @ `0cf1998` | Q5 rarity study | branch + worktree `C:\Users\phcar\.codex\worktrees\q4-final\Dioramates` | 3 commits ahead of `1471953`; strict superset of Grubbin + Q4 audit | **preserved-only — review/experimental** (44 approved / 16 human review; 9 Q5-r01 candidates, no live registration) | branch, worktree, `refs/recovery/20261215/branch-codex-q5-rarity`, `worktrees/q4-final/`, bundle |
| `Dioramates-clean` detached @ `24a6728` | earlier P03.1 worktree | worktree removed; branch detached | 89 commits behind main; only edit identical to `main:tests/litter.test.ts` | **already integrated — worktree removed** | `refs/recovery/20261215/worktree-dioramates-clean-detached`, `worktrees/Dioramates-clean/` |
| `Puddlim-Q4.bundle` at root (head `f6e4890`) | earlier art backup | removed from working tree | head is ancestor of main | **already integrated / duplicate** | backup `worktree/Puddlim-Q4.bundle`; branch commit in main |
| Hidden Codex turn-diff tree `3478327` (2026-12-15 10:02:40) | Codex app auto-checkpoint | hidden ref left untouched | tree, not a commit | **preserved-only — recovery snapshot** | `refs/recovery/20261215/codex-turn-checkpoint-tree`, `git/checkpoint-1002.tar`, bundles |
| 17 unreachable stash/WIP commits | earlier agents | refs `refs/recovery/20261215/dangling/*` | see `RECOVERY.md` / `git/recovery-ref-map.tsv` | **preserved-only** (7 empty, 6 WIP snapshots of current work, 1 pre-amend, 2 older drafts) | refs, `fsck-unreachable.txt`, bundles |
| Pre-amend local commits `f877a8c`, `24fb1c6` | consolidation lead | unreachable message-only duplicates | trees equal `73bcf7a` / `8f2ffa4` | **superseded, no work** | reflog / objects |

## Unmerged work — where and why

- **Grubbin Q4 R02 / R03, the three CUR-006 / CUR-010 / PIP-006 optical candidates, and the nine Q5-r01 candidates**
  are **not** in `main` live registration because no human approval exists. `approved/` and `assets/golden/` remain
  unchanged; `content/creatures/families.json` stays at 52 approved / 8 provisional, and `public/assets` has no Q5
  files. Preserve them on the branches/worktrees above; promote only the exact approved hashes through the Studio /
  approval workflow after owner sign-off.
- **Rejected M06 art** stays only on `rejected/m06-art`; never reapply it.
- **Older WIP drafts and the hidden checkpoint** are historical/auto-saved snapshots, not production. They stay pinned
  under `refs/recovery/...` and in the external recovery backup; they are not merged.

## Template for new work

```markdown
| <task id / title> | <owner> | `<branch>` @ `<worktree path>` | `<commits>` | `<status>` | `<refs/recovery/...>`, `<evidence paths>` |
```

Before starting: run `git status --short --branch` and `git worktree list --porcelain`, create a task branch/worktree
from latest `main`, and inspect shared-file ownership / active sessions. Before handoff: commit or archive valuable
work, add/refresh this row, record the recovery reference if not merged, and run the relevant validation. Before
cleanup: confirm the row is `integrated`/`rejected`/`preserved-only`, the backup is verified, and no agent is using the
worktree.
