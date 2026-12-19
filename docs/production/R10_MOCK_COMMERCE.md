# R10 / BL-0024 — Internal Mock Commerce and GM Sandbox (development-only)

**Status:** internal development test tooling implemented for the approved actionable part of R10 / BL-0024.
**Not** production commerce, **not** a payment integration, **not** connected to any shipping runtime, player save, UI or real inventory.
**BL-0024 remains open** for its trusted-verification, real-payment, security/legal/platform-review and Human-approval items.

## 1. Scope and isolation

The deliverable is a pure deterministic TypeScript core plus an optional local CLI and tests:

- [src/core/mockCommerce.ts](../../src/core/mockCommerce.ts) — zero imports. No Node, DOM, Three.js, Electron, storage, network, provider, credential or player-save code is reachable from the module.
- [tools/mock-commerce/cli.ts](../../tools/mock-commerce/cli.ts) — development-only local CLI; Node filesystem use is confined to the one explicitly supplied isolated mock profile path. Nothing under `tools/` is packaged by electron-builder.
- [tests/mockCommerce.test.ts](../../tests/mockCommerce.test.ts) — 24 Vitest cases, including negative shipping-runtime proofs.
- Evidence under [reports/production/r10-mock-commerce/](../../reports/production/r10-mock-commerce/).

Isolation properties verified:

- The core owns its own `MockCommerceState` marked `kind: "dioramates.mock-commerce/sandbox-state"` and `mockOnly: true`. It never accepts, reads, mutates or writes a `SaveState`, `Player`, ledger, `content/`, `approved/`, or real user-data location. Passing a serialized player save to `reloadMockCommerce` is rejected as `invalid-state`, and `parseSave` rejects the mock profile envelope.
- No shipping runtime file references mock commerce. The negative test scans every text source file under `src/` (excluding the new module), `electron/`, `vite.config.ts`, `desktop.html` and `index.html` for `mockCommerce`, `mock-commerce`/`mock_commerce`, mock SKUs/currency/markers and the GM environment variable name; all hit lists are empty. It also confirms `build.files` in `package.json` contains only `electron/**`, `dist/**` and `package.json`, so the CLI, tests, docs and reports are not packaged.
- No real-money provider is wired: the same test scans shipping imports, package dependencies/devDependencies and provider endpoint URLs and finds none. The new core itself has zero imports, no network APIs, no provider names and no URLs. No credential or token is embedded in the module or CLI.
- The core never makes a network call, never reads the clock or randomness, and never touches a real provider. All timestamps are caller-supplied logical integers; the CLI defaults them to local wall-clock milliseconds only for convenience. All ordering is deterministic for the same state and inputs.

### Internal mock catalog (not real products)

`MOCK_CATALOG` is frozen and contains three clearly labelled fixtures. All prices are integers in **`mock-sandbox-shells`**, a sandbox-only play currency with no conversion to real money and no real-world price. A fresh mock profile starts with `MOCK_GENESIS_SANDBOX_BALANCE = 20_000` mock shells.

| Mock SKU | Label | Sandbox price | Mock entitlement per order unit |
|---|---|---|---|
| `MOCK-SKU-SANDBOX-SEED-PACK` | MOCK ONLY - Sandbox Seed Pack (not a real product) | 120 mock shells | 1 × `mock-entitlement/sandbox-seed-pack` |
| `MOCK-SKU-SANDBOX-BRIDGE-KIT` | MOCK ONLY - Sandbox Bridge Kit (not a real product) | 250 mock shells | 1 × `mock-entitlement/sandbox-bridge-kit` |
| `MOCK-SKU-SANDBOX-FESTIVAL-CRATE` | MOCK ONLY - Sandbox Festival Crate (not a real product) | 400 mock shells | 2 × `mock-entitlement/sandbox-festival-crate` |

A mock grant records quantity only in the isolated `grants`/`mockInventory` maps inside the mock state. It is not a game reward, creature, tile, Dewdrop, Stardust, ticket or player-save entry. The catalog contains deterministic mock entitlements only (no random rewards).

## 2. Activation guard (fail closed)

`createMockCommerce`, `reloadMockCommerce` and the CLI require an explicit `MockCommerceActivation` passing `assertMockCommerceActivation`:

- `devOnly: true` literally;
- `context: "dioramates.mock-commerce/development-only"` exactly (exported as `MOCK_DEV_CONTEXT`);
- `environment: "development" | "test"` only;
- caller-supplied ephemeral `activationToken` of 16–256 characters, no whitespace, at least 8 distinct characters; it is never embedded, stored, logged or serialized;
- `mockProfileId` matching `mock-dev-[a-z0-9][a-z0-9-]{1,46}`, clearly separate from any real player profile;
- no unexpected activation fields.

Missing, production/staging, blank, short or low-entropy activation throws `MockCommerceActivationError` with `code: "MOCK_COMMERCE_INACTIVE"`. `mockCommerceActivationIssues` exposes the non-throwing check. The CLI generates a random per-process activation nonce from `node:crypto` and never writes it to the mock profile or logs.

**Honesty about the boundary:** this is a fail-closed accidental-use guard, not a security sandbox against a malicious caller who already controls a development build. The primary production protection is that no shipping entry imports or packages the core/CLI, and that no shipping runtime file is modified by this work. The activation guard adds a second explicit opt-in barrier.

## 3. GM authorization and token handling

All privileged transitions (`approveOrder`, `rejectOrder`, `grantOrder`, `refundOrder`) require an injected authorizer supplied to `createMockCommerce`/`reloadMockCommerce`:

- `gmAuthorize` hook: receives `{ action, orderId, opId, mockProfileId, token }` and must return strictly `true`. Missing hook, `false`, truthy non-boolean values and thrown exceptions all deny.
- `createMockGmTokenAuthorizer(callerInjectedToken)` helper for token mode: the caller injects a non-blank token of at least 8 characters (for the CLI, from the environment variable `DIORAMATES_MOCK_GM_TOKEN`). No default token is embedded anywhere. The helper performs a best-effort constant-length character fold; this is development-grade token matching, not a real authentication system.
- Tokens are provided per call as `gmToken` and forwarded only to the authorizer. They are never written to state, orders, grants, audit, transaction history, serialized profiles, CLI output or evidence.
- Authorization is checked before idempotency lookup or state validation. Every authorization denial returns `{ ok: false, reason: "unauthorized" }` with **zero state change**: no order change, no audit entry, no transaction entry, no consumed opId, no commit call. A retry with the correct token and the same opId can still succeed.

The CLI reads the GM token only from the environment for GM commands. A missing or malformed token refuses the command before loading or mutating the profile.

## 4. Order state machine

```text
                       GM approve
        +-------------------------------------------> approved ---- GM grant ----> granted
        |                                             |                           |
   createOrder                                GM reject                            | GM refund (full, mock)
        |                                             v                           v
        v                                          rejected                    refunded
     pending
```

More precisely:

| Operation | Allowed source status | Result status | Mock value movement |
|---|---|---|---|
| `createOrder` | none (new id) | `pending` | Debits `total = sandboxPrice × quantity` mock shells from the sandbox play-money balance (reservation). No grant/inventory yet. |
| `approveOrder` (GM) | `pending` only | `approved` | No value movement. Records approval `{opId, at, seq}`. |
| `rejectOrder` (GM) | `pending` only | `rejected` | Releases the reservation: credits exactly `total` mock shells back. Terminal state. |
| `grantOrder` (GM) | `approved` only | `granted` | Issues `quantity × quantityPerUnit` mock entitlement units into `grants` and `mockInventory`; sandbox balance unchanged. |
| `refundOrder` (GM) | `granted` only | `refunded` | Full mock refund: credits exactly `total` mock shells and revokes the entire mock grant (inventory decremented/removed, grant marked `revoked` with refund evidence). Terminal state. |

Disallowed transitions are zero-change denials: `invalid-transition` for generic wrong state, `already-granted` for a fresh grant opId on a granted order, `already-refunded` for a fresh refund opId on a refunded order. Rejected orders cannot be approved, granted or refunded. Refunds are full only (no partial refund, tax, fees, chargeback, proration or real-money semantics). A refunded order cannot be re-granted; its original grant opId remains a safe replay that never re-issues inventory.

### Idempotency and duplicate protection

- **Order IDs:** `createOrder` accepts an optional caller-supplied `orderId` (idempotency key). Repeating the same `orderId` with the same SKU and quantity returns `{ ok: true, replayed: true, order }` in its current status with zero state change, even after later transitions. Reusing it for a different SKU or quantity returns `conflict` and zero state change. Omitting `orderId` allocates deterministic `mock-order-<n>` ids with collision skipping; callers needing retry safety must supply an id.
- **GM op IDs:** each approve/reject/grant/refund requires `opId`. The first successful GM stage consumes it permanently in that profile. Repeating the same `(action, orderId, opId)` returns `{ ok: true, replayed: true, order }` with the current order snapshot and no state change. Reusing an opId for a different action or order returns `conflict` with zero state change. Failed denials do not consume an opId.
- **Duplicate grants:** a second `grantOrder` with a fresh opId against an already granted or refunded order is denied (`already-granted`/`already-refunded`) with no inventory, grant, balance, audit or history change. Repeating the original grant opId only replays.
- **Namespaces:** order IDs and GM op IDs are separate idempotency namespaces. A GM opId may coincidentally equal an order ID; the validator enforces uniqueness only among GM operation IDs. The same order cannot be created twice because orders are keyed by `orderId`.
- **Replay semantics:** replay responses return the order's current state; they are acknowledgements that no work was repeated, not historical snapshots. A replay never calls the storage commit hook.

### Ledger and audit records

Every accepted state-changing operation increments `nextSeq` by one and appends exactly one transaction record and one audit entry with that sequence:

- `transactions`: `{ seq, at, kind, orderId, opId, sandboxDelta, mockEntitlementDelta, entitlementKey?, sandboxBalanceAfter, mockOnly }` — signed mock play-money and mock-entitlement deltas, bounded rolling window.
- `audit`: `{ seq, at, action, actor: "sandbox-customer" | "gm", orderId, opId, fromStatus, toStatus, mockOnly }` — bounded rolling window.

No token, secret or free-text note is recorded. Audit entries and transaction history are cloned on read and are never mutated after commit.

## 5. Persistence, reload and pending recovery

`sandbox.serialize()` emits a deterministic sealed envelope:

```json
{
  "format": "dioramates.mock-commerce/mock-profile",
  "schemaVersion": 1,
  "mockOnly": true,
  "state": { "...": "isolated MockCommerceState only" },
  "seal": "fnv1a64:<16 hex chars>"
}
```

`reloadMockCommerce(raw, options)` accepts the serialized string or a parsed envelope object and returns a typed success or `{ ok: false, reason: "invalid-state" | "profile-mismatch", issues }`. It throws only for an invalid activation/options configuration, never for malformed data.

Pending recovery: `pending` orders (with their reserved play money) and `approved`-but-not-yet-granted orders survive serialize/reload unchanged. After reload they remain visible through `pendingOrders()`, `listOrders()` and `getOrder()`, and can still be approved/rejected/granted/refunded with fresh GM opIds. Duplicate create retries, GM opId retries and conflicts behave identically before and after reload. The reloaded profile must match the activation's `mockProfileId`.

### Tamper-resistant shape validation

Reload is fail-closed and rejects rather than repairs:

- invalid JSON, non-object envelopes, unknown/missing envelope fields, wrong format/schema/mock markers and seal mismatch;
- unknown fields at state/order/grant/transaction/audit level;
- unsafe or invalid keys (`__proto__`, `constructor`, `prototype`, other `Object.prototype` names, invalid characters/lengths) in records and requests; lookups use own-property checks and a `Map` for the catalog;
- wrong types, non-finite/non-integer/negative amounts, out-of-range balances or quantities, unknown order statuses/kinds/actors/actions;
- lifecycle evidence mismatches: status must match its approval/rejection/grant/refund evidence fields; timestamps and sequence numbers must be ordered; grant ids must equal `mock-grant-<seq>`, refunds must reference the actual grant opId, and stage timestamps must equal `updatedAt`;
- ledger inconsistencies: order totals must equal catalog price × quantity and the stored fingerprint; wallet balance must equal genesis minus the totals still held by pending/approved/granted orders; mock inventory must equal active grant sums; one grant per granted/refunded order; revoked/active grant state must match order refund state; revoked grant evidence must match the refund evidence;
- bounded rolling-window invariants: `nextSeq` must equal the highest lifecycle stage, transactions/audit must be the exact contiguous tail windows, balance-after values must form a chain ending at `state.sandboxBalance`, each entry's deltas/statuses/actors must match the recorded stage, and overlapping audit/transaction entries must agree.

**Seal honesty:** the `fnv1a64` seal is an unkeyed deterministic checksum over canonical state. It detects accidental edits, truncation and naive tampering of a local mock profile. It is **not** a cryptographic signature, MAC, encryption or a security boundary; anyone who can edit the local file can recompute it. The deep structural/invariant validator then still checks the re-sealed shape, but a fully consistent locally forged sandbox profile is possible by design (it is play-money test tooling). Real commerce must never trust client-held state or client proof.

## 6. Bounds and rollback

| Bound | Value | Behavior |
|---|---|---|
| `maxOrders` | 128 | New order denied `capacity-exceeded` with zero change. Existing order duplicates still replay at capacity. Orders/grants are not evicted, preserving idempotency and refund history. |
| `maxGrants` | 128 | Defensive grant capacity check; never exceeded by valid state because each grant needs a distinct order. |
| `maxAuditEntries` | 128 | Rolling window: newest entries kept; older entries dropped. |
| `maxTransactionHistory` | 64 | Rolling window: newest entries kept; older entries dropped. |
| `maxQuantityPerOrder` | 10 | Integer 1–10 only. |
| `maxIdentifierLength` | 96 | Order/op/grant-style identifiers must match `[A-Za-z0-9][A-Za-z0-9._:-]{0,95}` and be safe keys. |
| GM/activation token lengths | GM 8–512 non-whitespace; activation 16–256 | Fail closed outside range/entropy rules. |

Storage rollback: optional injected `commit(candidateState)` hook runs synchronously before a mutation becomes visible. It must return `undefined` or `{ ok: true }`; `{ ok: false }`, any other return value, or a thrown error makes the operation return `{ ok: false, reason: "storage" }` and leaves the prior in-memory state exactly intact, including balance, status, grants, inventory, audit, transaction history, sequence and opId consumption. The hook receives a deep clone, so mutating the hook argument cannot corrupt the candidate. Replays and denials never invoke the hook. The CLI implements the hook with an exclusive temp file, `fsync`, and atomic rename into the guarded mock profile path; a failed write/rename surfaces as `storage` and the CLI exits non-zero without accepting the change in memory.

## 7. CLI usage (optional, development-only)

```text
node tools/mock-commerce/cli.ts --dev --profile <mock-dir>/<name>.mock.json [--profile-id mock-dev-...] <command>
```

Mandatory guards before any profile read/write:

- `--dev` must be present;
- `--profile` must be an explicit local filesystem path (URLs, UNC/device paths, `..` segments, extra colons/alternate streams refused), the filename must end with `.mock.json`, and a directory component must contain "mock" (for example `.mock-profiles/dev.mock.json` or `reports/production/r10-mock-commerce/mock-profiles/mock-profile-evidence.mock.json`);
- `--profile-id` optional, defaults to `mock-dev-cli`, must match the isolated mock id format;
- existing symlinks/non-regular files at the target path are refused; only the supplied isolated JSON file is read/written; read-only commands such as `status`/`catalog` do not create the profile file.

Commands (JSON output): `catalog`, `status`, `pending`, `orders`, `show <orderId>`, `audit`, `transactions`, `create <sku> [--quantity N] [--order-id ID] [--at MS]`, `approve|reject|grant|refund <orderId> --op <opId> [--at MS]`. GM commands additionally require the caller-injected environment token `DIORAMATES_MOCK_GM_TOKEN`; non-GM commands do not. The CLI never prints or persists the GM token. `--help` prints usage only. No npm script or package.json change was added.

Example (PowerShell, ephemeral token only in the local environment):

```powershell
node tools/mock-commerce/cli.ts --dev --profile .mock-profiles/dev.mock.json create MOCK-SKU-SANDBOX-SEED-PACK --quantity 1 --order-id order-1
$env:DIORAMATES_MOCK_GM_TOKEN = '<caller-injected-ephemeral-local-token>'
node tools/mock-commerce/cli.ts --dev --profile .mock-profiles/dev.mock.json approve order-1 --op gm-approve-1
node tools/mock-commerce/cli.ts --dev --profile .mock-profiles/dev.mock.json grant order-1 --op gm-grant-1
Remove-Item Env:DIORAMATES_MOCK_GM_TOKEN
```

## 8. Tests and observed evidence

Command results on the final files (2026-12-17 +07):

- `npx vitest run tests/mockCommerce.test.ts` — **exit 0, 1 file passed, 24/24 tests passed** (~5 s). Verbose transcript: [vitest-mockCommerce.txt](../../reports/production/r10-mock-commerce/vitest-mockCommerce.txt); structured reporter output: [vitest-results.json](../../reports/production/r10-mock-commerce/vitest-results.json).
- `npx tsc --noEmit -p tsconfig.json` — **exit 0, clean** at final run, including the lead's in-progress files present at that time. An additional isolated strict check of only the three new TypeScript files also exited 0. Record: [typecheck.txt](../../reports/production/r10-mock-commerce/typecheck.txt). (An earlier interim run showed four errors only in the lead-owned `tests/bibleReconciliation18.test.ts`; those were gone on the final run and were not edited here.)
- Deterministic fuzz evidence (`node reports/production/r10-mock-commerce/fuzz-check.mjs`): 700 calls, 153 accepted mutations, 700/700 serialize+reload cycles passed deep-equality validation after every operation, with rolling logs at their bounds. Seed `0x1234abcd`. Result: [fuzz-evidence.json](../../reports/production/r10-mock-commerce/fuzz-evidence.json).
- CLI evidence (`node reports/production/r10-mock-commerce/cli-evidence.mjs`): 14 steps covering no-flag/dev-only/profile-guard refusals, read-only status (no file created), create/approve/grant/reject/refund/replay, missing-GM-token refusal with unchanged profile, refund-of-rejected denial, and a final sealed profile with zero pending orders and restored 20,000 mock-shell sandbox balance. Transcript: [cli-evidence.json](../../reports/production/r10-mock-commerce/cli-evidence.json); final profile: [mock-profile-evidence.mock.json](../../reports/production/r10-mock-commerce/mock-profiles/mock-profile-evidence.mock.json). The GM token was generated per run and is not present in the transcript or profile.

The 24 tests cover:

1. **Activation/isolation:** fail-closed production/staging/missing/malformed activation, no embedded token or environment secret in core/CLI, frozen clearly-labelled mock catalog and sandbox currency, zero-import pure core, real player-save untouched and rejected as mock input, mock envelope rejected by `parseSave`.
2. **Lifecycle:** full `pending → approved → granted` with exact balances, grants, inventory, audit and transaction deltas; rejection releases play money; invalid transitions (approve/approve, reject/approve, reject/granted, post-rejection/post-refund) are zero-change denials.
3. **Idempotency/duplicates:** duplicate order creation replay/conflict including after state advanced; auto-ID allocation collision safety; approve/reject opId replay and cross-action/order conflicts; grant opId replay, fresh-opId duplicate grant denial, no duplicate inventory; order-id/GM-op-id namespace independence.
4. **Reload/pending recovery:** pending and approved orders survive serialize/reload exactly; pending list and balances preserved; duplicate create/op replay still safe after reload; recovery transitions succeed with fresh opIds; profile mismatch rejected; refunded state reloads; object envelope accepted.
5. **Refunds:** full refund restores balance, empties/revokes inventory and grant, records evidence and history; refund replay adds nothing; duplicate fresh-opId refund denied; re-grant/approve/reject after refund denied; refunds only after grant; unknown order denied; new orders work after refund.
6. **GM authorization:** missing hook, wrong/empty/undefined/case-varied tokens for every action, selective/truthy/throwing hooks all deny with zero state change and no consumed opId/audit/transaction/token persistence; correct token/hook authorizes; token never serialized.
7. **Bounds:** 50 orders × 3 stages rolls audit to 128 and transactions to 64 with contiguous seq windows and valid reload; refund beyond the roll remains valid; 128-order capacity fail-closed with existing-id replay at capacity; insufficient play money zero-change, release-and-retry succeeds; malformed quantities/times/ids/SKUs/actions zero-change and prototype-like keys refused.
8. **Tamper resistance:** malformed JSON/truncation/extra or missing fields/tampered balance/status/seal all rejected without throwing; 29 re-sealed structural tamper cases rejected (lifecycle evidence, balances, grants, inventory, logs, sequences, catalog snapshot, unexpected fields, unsafe keys); raw own-`__proto__` order map rejected even when re-sealed; `Object.prototype` remains clean.
9. **Storage rollback:** rejecting and throwing commit hooks roll back create/approve/grant/refund with no audit/transaction/opId side effects and retry with the same opId succeeds; no hook calls for replays/denials; hook receives a clone and cannot corrupt committed state.
10. **CLI:** 12 refusal cases without touching files; read-only commands don't create files; full local lifecycle with atomic file persistence; missing GM token refuses and leaves file unchanged; malformed token refuses; tampered profile detected and never overwritten; tokens absent from file/stdout/stderr.
11. **Negative shipping proof:** all shipping text files/imports/dependencies/build inputs scanned as described in §1; zero mock references, zero provider SDKs/dependencies/imports/endpoints.

## 9. What remains — not done, not claimed

- **Trusted verification boundary: NOT implemented.** This core trusts a local injected GM hook/token and local profile state only. It does not verify platform purchases, backend receipts, webhooks, signed assertions, entitlements or replay protection across machines. Never treat a client "success" or this mock grant as payment proof.
- **Real payment integration: NOT done.** No real-money provider, SDK, network call, webhook, credential, checkout, price, tax, payout, chargeback, refund or real entitlement exists. The sandbox currency is not real money and has no conversion. No real-money or indirect-random-reward product was added; such products require special review.
- **Security / legal / platform review: NOT done.** The activation guard is not a hard security boundary; the unkeyed checksum is not authentication; the GM token helper is not production authentication; the local CLI has no multi-process locking or hostile-user isolation. Real commerce would require a threat model, server-side authority, secure secret management, concurrency/idempotency at the trusted store, audit retention, privacy, consumer-protection and platform-policy review.
- **Human approval: NOT done.** Product Owner Oyl / Human sign-off is required for any real payment integration, public commerce scope, production-safety acceptance, release inclusion or paid/indirect random rewards. No approval was fabricated or written to `approved/`.
- **Shipping integration: NOT done and intentionally excluded.** No UI/Studio GM panel, no HTTP/server/admin endpoint, no player-facing store, no Player/save cash-in or inventory mapping, no packaging change, no build or packaged-executable runtime claim. The negative proof is a static source/config scan plus a passing test, not a rebuild of the portable executable. The runtime remains unchanged and public builds still expose no callable mock/GM grant pathway from this work.
- **BL-0024 is not closed by this document.** It records completion of the isolated development tooling slice only; the backlog/decision registers and release gates remain owned by the lead and the Product Owner.
