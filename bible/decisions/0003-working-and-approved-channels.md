# ADR 0003: Working and approved channels; approval is a human action

Status: accepted
Date: 2026-12-10

## Context

"Only approved assets and configurations may become production standards." Agents and humans edit the same files,
and an agent must never be able to promote its own work to a standard.

## Decision

- **Working channel** (`content/`): editable by the Studio and by agents; everything starts `provisional`.
- **Approved channel** (`approved/`): human-approved snapshots, `approvals.jsonl` (who, when, which version and
  content hash, which candidate, the note) and `approved/candidates/`.
- **Candidates** (`candidates/`) hold proposed sections plus screenshots; **rejected** ones move to `rejected/` with
  the reason. Approving a candidate writes its sections as `candidate`, snapshots them with `approveSection` (the
  only place that sets `approved`), logs the decision and copies the screenshots into `assets/golden/`.
- The save path refuses `meta.status: "approved"` unless the body is identical (by hash) to the approved snapshot.
  Editing an approved section in the Studio turns it back into a `candidate` with a higher version on save.
- Approve and reject exist as buttons in the Studio Review workspace; the endpoints are documented as human-only.
- The desktop window can run either channel (`desktop.channel`).

## Consequences

- An agent can create candidates and screenshots but cannot make anything approved.
- After approval, drift between working and approved content is visible in the Review workspace.
- "Do not reinterpret approved standards" is enforceable: the approved snapshot is the reference.
- Every decision is auditable from `approvals.jsonl`.
