# ADR 0045: Durable save receipts and commit-before-success acknowledgement

Status: accepted (technical)
Date: 2026-12-16

## Context

Value-bearing player commands (buy, hatch, exchange, placement, activation and dressing) used to mutate the
in-memory save and emit UI events immediately; persistence was an asynchronous fire-and-forget snapshot. A crash
or repeated send could therefore acknowledge uncommitted progress or apply the same grant twice. R01/BL-0011
requires idempotent commands and commit-before-success without invalidating existing saves.

## Decision

- Save schema v4 is additive: `transactions: { nextSeq, receipts }` carries up to 128 receipts `{ opId, kind,
  fingerprint, result, at, seq }`. v1/v2/v3 saves migrate into v4 with an empty receipt ledger; all existing fields
  are preserved. The Electron shell plausibility guard validates the same v4 shape and still accepts v3 input.
- `GamePlayer` wraps value-bearing commands in an idempotent transaction. A repeated `opId` with the same command
  and arguments replays the stored success/failure; reuse with different arguments returns `conflict`. A bounded
  auto-key keeps existing callers commit-safe without UI changes.
- The desktop registers a synchronous commit hook. `pb:save-sync` calls the existing atomic fsync/temp/rename
  `SaveStore.save` before `sendSync` returns. Only after acknowledgement are buffered player events released to the
  world and UI. A rejected commit rolls state, roster, scene and presentation back, emits nothing and returns
  `{ ok: false, reason: 'storage' }`.
- Non-value gameplay mutations covered by the hook: onboarding, buy, hatch, exchange, setActive, equipSkin,
  placeTile, pickUpTile, setObjectVariant, placeObject. Rename, acknowledgements, settings and reset remain
  event-driven snapshots; they do not grant or spend value.

## Consequences

- Each covered command blocks its renderer call for one atomic save (milliseconds on normal local storage); this is
  deliberate. A failed write can be retried with the same operation id and applies once.
- Receipt replay returns the stored result but does not replay one-shot success animations or events. Receipts are
  bounded; an operation id evicted after 128 newer commands is no longer deduplicated.
- This is durable local commit ordering, not a distributed consensus protocol or a power-cut hardware guarantee;
  the save store's existing fsync/rename evidence still applies. R02 online commands can adopt explicit op ids and
  extend receipts at the service boundary without changing the local v4 reader.
