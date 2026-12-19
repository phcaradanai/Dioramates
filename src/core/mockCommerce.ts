/**
 * R10 / BL-0024 - internal Mock Commerce and GM sandbox core.
 *
 * DEVELOPMENT-ONLY, ISOLATED TEST TOOLING. This module is not imported by the shipping runtime, the desktop
 * shell, the Studio, or any Vite entry. It deliberately has zero imports: no Node, DOM, Three.js, storage,
 * network, payment provider, credential, or player-save code is reachable from here.
 *
 * What it is: a deterministic in-memory sandbox for exercising order approval, rejection, mock grants,
 * idempotent retries, pending recovery across a serialize/reload cycle, mock refunds and audit history.
 * What it is not: a payment integration, a wallet, a real storefront, or a trusted verification boundary.
 * It never accepts or models real money. The only balance it knows is play-money "mock sandbox shells"
 * inside its own state object, and its grants are labelled mock entitlements in an isolated mock ledger.
 *
 * Safety model:
 *  - Activation fails closed unless an explicit development/test-only activation object is passed.
 *  - GM operations fail closed unless the caller-injected authorizer accepts the per-call token/claim.
 *  - Every mutation is committed to the optional injected storage hook before it becomes visible; a
 *    throwing or refusing hook rolls the whole mutation back, including audit and history entries.
 *  - Reload validates the envelope integrity seal and every state invariant. It rejects tampering,
 *    malformed shapes, unknown fields and unsafe prototype-like keys instead of repairing them.
 *  - Orders and grants are capacity-bounded (fail closed); audit and transaction history are rolling logs.
 *
 * See docs/production/R10_MOCK_COMMERCE.md for the boundary, state machine and remaining work.
 */

export const MOCK_COMMERCE_SCHEMA_VERSION = 1 as const;
export const MOCK_COMMERCE_STATE_KIND = 'dioramates.mock-commerce/sandbox-state' as const;
export const MOCK_PROFILE_FORMAT = 'dioramates.mock-commerce/mock-profile' as const;
export const MOCK_DEV_CONTEXT = 'dioramates.mock-commerce/development-only' as const;
export const MOCK_CURRENCY = 'mock-sandbox-shells' as const;
/** Starting play-money balance of a fresh isolated mock profile. Not convertible, not real money. */
export const MOCK_GENESIS_SANDBOX_BALANCE = 20_000 as const;

export const MOCK_COMMERCE_LIMITS = Object.freeze({
  maxOrders: 128,
  maxGrants: 128,
  maxAuditEntries: 128,
  maxTransactionHistory: 64,
  maxQuantityPerOrder: 10,
  maxIdentifierLength: 96,
  minActivationTokenLength: 16,
  maxActivationTokenLength: 256,
  minGmTokenLength: 8,
  maxGmTokenLength: 512,
} as const);

export type MockOrderStatus = 'pending' | 'approved' | 'rejected' | 'granted' | 'refunded';
export type MockGmAction = 'approve' | 'reject' | 'grant' | 'refund';
export type MockLedgerEventKind = 'order-created' | 'order-approved' | 'order-rejected' | 'order-granted' | 'order-refunded';
export type MockAuditAction = MockLedgerEventKind;
export type MockGrantStatus = 'active' | 'revoked';

/* --------------------------------------------------------------------------------------------------------- */
/* Internal mock catalog - every item is explicitly labelled mock-only and priced in sandbox play money.      */
/* --------------------------------------------------------------------------------------------------------- */

export interface MockCatalogGrant {
  readonly entitlementKey: string;
  readonly entitlementLabel: string;
  readonly quantityPerUnit: number;
  readonly mockOnly: true;
}

export interface MockCatalogItem {
  readonly sku: string;
  readonly mockOnly: true;
  readonly label: string;
  readonly summary: string;
  /** Integer amount of MOCK_CURRENCY (sandbox-only play money). Never a real-world price. */
  readonly sandboxPrice: number;
  readonly currency: typeof MOCK_CURRENCY;
  readonly grant: MockCatalogGrant;
}

function mockItem(input: MockCatalogItem): MockCatalogItem {
  return Object.freeze({ ...input, grant: Object.freeze({ ...input.grant }) });
}

/** Frozen internal fixture catalog. Three deterministic mock items; none is a real product or real reward. */
export const MOCK_CATALOG: readonly MockCatalogItem[] = Object.freeze([
  mockItem({
    sku: 'MOCK-SKU-SANDBOX-SEED-PACK',
    mockOnly: true,
    label: 'MOCK ONLY - Sandbox Seed Pack (not a real product)',
    summary: 'Internal fixture. Records one mock entitlement in the isolated sandbox ledger; never touches a player save or real inventory.',
    sandboxPrice: 120,
    currency: MOCK_CURRENCY,
    grant: {
      entitlementKey: 'mock-entitlement/sandbox-seed-pack',
      entitlementLabel: 'MOCK entitlement - Sandbox Seed Pack',
      quantityPerUnit: 1,
      mockOnly: true,
    },
  }),
  mockItem({
    sku: 'MOCK-SKU-SANDBOX-BRIDGE-KIT',
    mockOnly: true,
    label: 'MOCK ONLY - Sandbox Bridge Kit (not a real product)',
    summary: 'Internal fixture. Records one mock entitlement in the isolated sandbox ledger; never touches a player save or real inventory.',
    sandboxPrice: 250,
    currency: MOCK_CURRENCY,
    grant: {
      entitlementKey: 'mock-entitlement/sandbox-bridge-kit',
      entitlementLabel: 'MOCK entitlement - Sandbox Bridge Kit',
      quantityPerUnit: 1,
      mockOnly: true,
    },
  }),
  mockItem({
    sku: 'MOCK-SKU-SANDBOX-FESTIVAL-CRATE',
    mockOnly: true,
    label: 'MOCK ONLY - Sandbox Festival Crate (not a real product)',
    summary: 'Internal fixture. Records two mock entitlement units per order unit in the isolated sandbox ledger; never touches a player save or real inventory.',
    sandboxPrice: 400,
    currency: MOCK_CURRENCY,
    grant: {
      entitlementKey: 'mock-entitlement/sandbox-festival-crate',
      entitlementLabel: 'MOCK entitlement - Sandbox Festival Crate',
      quantityPerUnit: 2,
      mockOnly: true,
    },
  }),
]);

const MOCK_CATALOG_BY_SKU: ReadonlyMap<string, MockCatalogItem> = new Map(MOCK_CATALOG.map((item) => [item.sku, item]));
const MOCK_ENTITLEMENT_KEYS: ReadonlySet<string> = new Set(MOCK_CATALOG.map((item) => item.grant.entitlementKey));

/** Frozen internal catalog lookup. Unknown or prototype-like SKUs return undefined. */
export function findMockCatalogItem(sku: string): MockCatalogItem | undefined {
  return typeof sku === 'string' ? MOCK_CATALOG_BY_SKU.get(sku) : undefined;
}

/* --------------------------------------------------------------------------------------------------------- */
/* Activation guard - fails closed. No token or credential is embedded in this module.                        */
/* --------------------------------------------------------------------------------------------------------- */

export interface MockCommerceActivation {
  /** Explicit development-tooling opt-in. Must be literally true. */
  readonly devOnly: true;
  /** Must equal MOCK_DEV_CONTEXT exactly; production/staging/blank contexts are refused. */
  readonly context: typeof MOCK_DEV_CONTEXT;
  /** Only 'development' or 'test'. Any other runtime environment is refused. */
  readonly environment: 'development' | 'test';
  /** Caller-supplied ephemeral per-session activation nonce (>= 16 chars). Never stored, logged or embedded here. */
  readonly activationToken: string;
  /** Clearly non-production mock profile id, e.g. mock-dev-cli. Never a real player profile id. */
  readonly mockProfileId: string;
}

export class MockCommerceActivationError extends Error {
  readonly code = 'MOCK_COMMERCE_INACTIVE' as const;
  readonly issues: readonly string[];
  constructor(issues: readonly string[]) {
    super('Mock commerce refused to activate (development-only guard): ' + issues.join('; '));
    this.name = 'MockCommerceActivationError';
    this.issues = Object.freeze([...issues]);
  }
}

const MOCK_PROFILE_ID_PATTERN = /^mock-dev-[a-z0-9][a-z0-9-]{1,46}$/;
const ACTIVATION_KEYS = ['devOnly', 'context', 'environment', 'activationToken', 'mockProfileId'] as const;

export function isValidMockProfileId(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 56 && MOCK_PROFILE_ID_PATTERN.test(value);
}

function activationTokenIssues(token: unknown): string[] {
  if (typeof token !== 'string') return ['activationToken must be a caller-supplied string'];
  const min = MOCK_COMMERCE_LIMITS.minActivationTokenLength;
  const max = MOCK_COMMERCE_LIMITS.maxActivationTokenLength;
  if (token.length < min || token.length > max) return ['activationToken must be ' + min + '..' + max + ' characters'];
  if (/\s/.test(token)) return ['activationToken must not contain whitespace'];
  if (new Set(token).size < 8) return ['activationToken must be a caller-generated per-session nonce (too few distinct characters)'];
  return [];
}

/** Non-throwing activation check used by create/reload/tests/CLI. Empty list means active. */
export function mockCommerceActivationIssues(activation: unknown): string[] {
  if (!isPlainRecord(activation)) return ['activation must be an explicit object'];
  const issues: string[] = [];
  for (const key of Object.keys(activation)) {
    if (!(ACTIVATION_KEYS as readonly string[]).includes(key)) issues.push('unexpected activation field ' + JSON.stringify(key.slice(0, 80)));
  }
  if (activation.devOnly !== true) issues.push('devOnly must be the boolean true');
  if (activation.context !== MOCK_DEV_CONTEXT) issues.push('context must be exactly ' + MOCK_DEV_CONTEXT);
  if (activation.environment !== 'development' && activation.environment !== 'test') issues.push('environment must be development or test');
  issues.push(...activationTokenIssues(activation.activationToken));
  if (!isValidMockProfileId(activation.mockProfileId)) issues.push('mockProfileId must match mock-dev-<lowercase alphanumeric/hyphen> (isolated mock profiles only)');
  return issues;
}

export function assertMockCommerceActivation(activation: unknown): asserts activation is MockCommerceActivation {
  const issues = mockCommerceActivationIssues(activation);
  if (issues.length) throw new MockCommerceActivationError(issues);
}

/* --------------------------------------------------------------------------------------------------------- */
/* GM authorization - injected token helper or caller hook. No default token and no embedded credential.      */
/* --------------------------------------------------------------------------------------------------------- */

export interface MockGmAuthorizationContext {
  readonly action: MockGmAction;
  readonly orderId: string;
  readonly opId: string;
  readonly mockProfileId: string;
  /** Ephemeral token supplied on the current call. Never persisted, logged or embedded. */
  readonly token: string | undefined;
}

export type MockGmAuthorizer = (context: MockGmAuthorizationContext) => boolean;

/**
 * Build a GM authorizer around a caller-injected token (for example from an ephemeral local env var).
 * The module embeds no token. Comparison is a best-effort constant-length byte fold, not a cryptographic
 * authentication boundary; real authorization is out of scope for this development sandbox.
 */
export function createMockGmTokenAuthorizer(expectedToken: string): MockGmAuthorizer {
  const min = MOCK_COMMERCE_LIMITS.minGmTokenLength;
  const max = MOCK_COMMERCE_LIMITS.maxGmTokenLength;
  if (typeof expectedToken !== 'string' || expectedToken.length < min || expectedToken.length > max || /\s/.test(expectedToken)) {
    throw new Error('createMockGmTokenAuthorizer requires an injected GM token of ' + min + '..' + max + ' non-whitespace characters');
  }
  const expected = expectedToken;
  return (context: MockGmAuthorizationContext): boolean => {
    if (!context || typeof context.token !== 'string') return false;
    const supplied = context.token;
    let diff = expected.length ^ supplied.length;
    const length = Math.max(expected.length, supplied.length);
    for (let i = 0; i < length; i += 1) {
      const a = i < expected.length ? expected.charCodeAt(i) : 0;
      const b = i < supplied.length ? supplied.charCodeAt(i) : 0;
      diff |= a ^ b;
    }
    return diff === 0;
  };
}

/* --------------------------------------------------------------------------------------------------------- */
/* Isolated state, records and API shapes.                                                                    */
/* --------------------------------------------------------------------------------------------------------- */

export interface MockOrderApproval {
  opId: string;
  at: number;
  seq: number;
}

export interface MockOrderRejection {
  opId: string;
  at: number;
  seq: number;
}

export interface MockOrderGrantRef {
  opId: string;
  grantId: string;
  at: number;
  seq: number;
}

export interface MockOrderRefundRef {
  opId: string;
  grantOpId: string;
  at: number;
  seq: number;
}

export interface MockOrder {
  orderId: string;
  mockProfileId: string;
  sku: string;
  /** Snapshot of the mock catalog label at order creation. */
  label: string;
  mockOnly: true;
  currency: typeof MOCK_CURRENCY;
  unitPrice: number;
  quantity: number;
  total: number;
  status: MockOrderStatus;
  createdAt: number;
  updatedAt: number;
  createdSeq: number;
  requestFingerprint: string;
  approval?: MockOrderApproval;
  rejection?: MockOrderRejection;
  grant?: MockOrderGrantRef;
  refund?: MockOrderRefundRef;
}

/** Isolated mock entitlement record. Keyed by its grant opId. Never a real inventory or save entry. */
export interface MockGrantRecord {
  opId: string;
  grantId: string;
  orderId: string;
  mockProfileId: string;
  entitlementKey: string;
  entitlementLabel: string;
  quantity: number;
  mockOnly: true;
  status: MockGrantStatus;
  issuedAt: number;
  issuedSeq: number;
  revokedAt?: number;
  revokedSeq?: number;
  refundOpId?: string;
}

/** One bounded transaction-history entry. Deltas are in mock-only units, never real money. */
export interface MockTransactionRecord {
  seq: number;
  at: number;
  kind: MockLedgerEventKind;
  orderId: string;
  opId: string;
  /** Change in sandbox-only shells: negative reserves at order creation, positive on reject/refund, 0 otherwise. */
  sandboxDelta: number;
  /** Change in mock entitlement units: + on grant, - on refund, 0 otherwise. */
  mockEntitlementDelta: number;
  entitlementKey?: string;
  sandboxBalanceAfter: number;
  mockOnly: true;
}

/** One bounded audit-log entry. Tokens and other credentials are never recorded here. */
export interface MockAuditEntry {
  seq: number;
  at: number;
  action: MockAuditAction;
  actor: 'sandbox-customer' | 'gm';
  orderId: string;
  opId: string;
  fromStatus: MockOrderStatus | null;
  toStatus: MockOrderStatus;
  mockOnly: true;
}

/** The complete isolated mock profile state. Plain JSON data; never a SaveState and never merged into one. */
export interface MockCommerceState {
  schemaVersion: typeof MOCK_COMMERCE_SCHEMA_VERSION;
  kind: typeof MOCK_COMMERCE_STATE_KIND;
  mockOnly: true;
  mockProfileId: string;
  currency: typeof MOCK_CURRENCY;
  sandboxBalance: number;
  nextSeq: number;
  nextOrderNonce: number;
  orders: Record<string, MockOrder>;
  orderOrder: string[];
  grants: Record<string, MockGrantRecord>;
  mockInventory: Record<string, number>;
  transactions: MockTransactionRecord[];
  audit: MockAuditEntry[];
}

export interface MockProfileEnvelope {
  format: typeof MOCK_PROFILE_FORMAT;
  schemaVersion: typeof MOCK_COMMERCE_SCHEMA_VERSION;
  mockOnly: true;
  state: MockCommerceState;
  seal: string;
}

export type MockCommerceDenialReason =
  | 'unauthorized'
  | 'invalid-request'
  | 'unknown-item'
  | 'unknown-order'
  | 'insufficient-sandbox-funds'
  | 'capacity-exceeded'
  | 'conflict'
  | 'invalid-transition'
  | 'already-granted'
  | 'already-refunded'
  | 'invalid-state'
  | 'storage';

export type MockCommerceResult =
  | { readonly ok: true; readonly replayed: boolean; readonly order: MockOrder }
  | { readonly ok: false; readonly reason: MockCommerceDenialReason };

export interface MockCreateOrderRequest {
  /** Idempotency key. When omitted the core allocates a deterministic mock-order-<n> id; retries then need the id. */
  readonly orderId?: string;
  readonly sku: string;
  readonly quantity?: number;
  /** Caller-supplied logical timestamp in milliseconds (non-negative safe integer). */
  readonly at: number;
}

export interface MockGmOperationRequest {
  readonly orderId: string;
  /** Idempotency key for this GM operation; unique across GM operations in the profile. */
  readonly opId: string;
  readonly at: number;
  /** Ephemeral GM token forwarded to the injected authorizer. Never persisted or logged. */
  readonly gmToken?: string;
}

export interface MockCommerceAck {
  readonly ok: boolean;
  readonly error?: string;
}

/** Injected durable-commit hook. Throw or return {ok:false} to roll the attempted mutation back. */
export type MockCommerceCommitHook = (candidate: MockCommerceState) => MockCommerceAck | void;

export interface MockCommerceOptions {
  readonly activation: MockCommerceActivation;
  /** Injected GM authorization hook. When omitted every GM operation is denied. */
  readonly gmAuthorize?: MockGmAuthorizer;
  /** Injected storage commit hook. When omitted the sandbox is in-memory only. */
  readonly commit?: MockCommerceCommitHook;
}

export type MockReloadResult =
  | { readonly ok: true; readonly sandbox: MockCommerceSandbox }
  | { readonly ok: false; readonly reason: 'invalid-state' | 'profile-mismatch'; readonly issues: readonly string[] };

/* --------------------------------------------------------------------------------------------------------- */
/* Pure helpers: guards, cloning, deterministic integrity seal.                                              */
/* --------------------------------------------------------------------------------------------------------- */

type UnknownRecord = Record<string, unknown>;

function isPlainRecord(value: unknown): value is UnknownRecord {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/** Reject keys that collide with Object.prototype or exceed the identifier budget. */
function isSafeKey(key: unknown): key is string {
  return typeof key === 'string' && key.length > 0 && key.length <= MOCK_COMMERCE_LIMITS.maxIdentifierLength && key !== 'prototype' && !(key in Object.prototype);
}

const IDENTIFIER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/;

/** Order ids, GM op ids and grant ids share one conservative ASCII identifier shape and safe-key rule. */
function isIdentifier(value: unknown): value is string {
  return typeof value === 'string' && value.length <= MOCK_COMMERCE_LIMITS.maxIdentifierLength && IDENTIFIER_PATTERN.test(value) && isSafeKey(value);
}

function isSafeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value);
}

function isNonNegSafeInt(value: unknown): value is number {
  return isSafeInt(value) && value >= 0;
}

function lookup<T>(record: Readonly<Record<string, T>> | null | undefined, key: string): T | undefined {
  return record && Object.hasOwn(record, key) ? record[key] : undefined;
}

function describeKey(value: unknown): string {
  return JSON.stringify(String(value).slice(0, 80));
}

function makeOrderFingerprint(sku: string, quantity: number): string {
  return JSON.stringify(['mock-order-v1', sku, quantity]);
}

const ORDER_STATUSES: readonly MockOrderStatus[] = ['pending', 'approved', 'rejected', 'granted', 'refunded'];
const LEDGER_KINDS: readonly MockLedgerEventKind[] = ['order-created', 'order-approved', 'order-rejected', 'order-granted', 'order-refunded'];
const GM_ACTIONS: readonly MockGmAction[] = ['approve', 'reject', 'grant', 'refund'];

function isMockOrderStatus(value: unknown): value is MockOrderStatus {
  return typeof value === 'string' && (ORDER_STATUSES as readonly string[]).includes(value);
}

function isLedgerKind(value: unknown): value is MockLedgerEventKind {
  return typeof value === 'string' && (LEDGER_KINDS as readonly string[]).includes(value);
}

function cloneOrder(order: MockOrder): MockOrder {
  const copy: MockOrder = {
    orderId: order.orderId,
    mockProfileId: order.mockProfileId,
    sku: order.sku,
    label: order.label,
    mockOnly: true,
    currency: order.currency,
    unitPrice: order.unitPrice,
    quantity: order.quantity,
    total: order.total,
    status: order.status,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    createdSeq: order.createdSeq,
    requestFingerprint: order.requestFingerprint,
  };
  if (order.approval) copy.approval = { ...order.approval };
  if (order.rejection) copy.rejection = { ...order.rejection };
  if (order.grant) copy.grant = { ...order.grant };
  if (order.refund) copy.refund = { ...order.refund };
  return copy;
}

function cloneGrant(grant: MockGrantRecord): MockGrantRecord {
  const copy: MockGrantRecord = {
    opId: grant.opId,
    grantId: grant.grantId,
    orderId: grant.orderId,
    mockProfileId: grant.mockProfileId,
    entitlementKey: grant.entitlementKey,
    entitlementLabel: grant.entitlementLabel,
    quantity: grant.quantity,
    mockOnly: true,
    status: grant.status,
    issuedAt: grant.issuedAt,
    issuedSeq: grant.issuedSeq,
  };
  if (grant.revokedAt !== undefined) copy.revokedAt = grant.revokedAt;
  if (grant.revokedSeq !== undefined) copy.revokedSeq = grant.revokedSeq;
  if (grant.refundOpId !== undefined) copy.refundOpId = grant.refundOpId;
  return copy;
}

function cloneState(state: MockCommerceState): MockCommerceState {
  const orders: Record<string, MockOrder> = {};
  for (const id of state.orderOrder) {
    const order = lookup(state.orders, id);
    if (order) orders[id] = cloneOrder(order);
  }
  const grants: Record<string, MockGrantRecord> = {};
  for (const opId of Object.keys(state.grants)) {
    const grant = lookup(state.grants, opId);
    if (grant) grants[opId] = cloneGrant(grant);
  }
  return {
    schemaVersion: state.schemaVersion,
    kind: state.kind,
    mockOnly: true,
    mockProfileId: state.mockProfileId,
    currency: state.currency,
    sandboxBalance: state.sandboxBalance,
    nextSeq: state.nextSeq,
    nextOrderNonce: state.nextOrderNonce,
    orders,
    orderOrder: [...state.orderOrder],
    grants,
    mockInventory: { ...state.mockInventory },
    transactions: state.transactions.map((entry) => ({ ...entry })),
    audit: state.audit.map((entry) => ({ ...entry })),
  };
}

/** Deterministic, key-sorted canonical JSON used only as seal input. */
function canonicalize(value: unknown): string {
  if (value === null || typeof value === 'boolean' || typeof value === 'number' || typeof value === 'string') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map((item) => (item === undefined ? 'null' : canonicalize(item))).join(',') + ']';
  if (isPlainRecord(value)) {
    const keys = Object.keys(value).filter((key) => value[key] !== undefined).sort();
    return '{' + keys.map((key) => JSON.stringify(key) + ':' + canonicalize(value[key])).join(',') + '}';
  }
  return JSON.stringify(String(value));
}

const FNV64_OFFSET = 0xcbf29ce484222325n;
const FNV64_PRIME = 0x100000001b3n;
const UINT64_MASK = 0xffffffffffffffffn;

function fnv1a64(text: string): string {
  let hash = FNV64_OFFSET;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= BigInt(text.charCodeAt(i));
    hash = (hash * FNV64_PRIME) & UINT64_MASK;
  }
  return hash.toString(16).padStart(16, '0');
}

/**
 * Unkeyed deterministic integrity seal over the canonical state. It detects accidental edits, truncation and
 * naive tampering of a local mock profile; it is NOT a cryptographic signature or a security boundary.
 */
export function computeMockStateSeal(state: unknown): string {
  return 'fnv1a64:' + fnv1a64('dioramates.mock-commerce/mock-profile-seal/v1\n' + canonicalize(state));
}

/** Encode a state snapshot as the sealed mock-profile envelope accepted by reloadMockCommerce. */
export function encodeMockProfile(state: MockCommerceState): string {
  const envelope: MockProfileEnvelope = {
    format: MOCK_PROFILE_FORMAT,
    schemaVersion: MOCK_COMMERCE_SCHEMA_VERSION,
    mockOnly: true,
    state,
    seal: computeMockStateSeal(state),
  };
  return JSON.stringify(envelope);
}

/* --------------------------------------------------------------------------------------------------------- */
/* Strict state validation used by reload. Every check is fail-closed; malformed input never throws here.    */
/* --------------------------------------------------------------------------------------------------------- */

const STATE_KEYS = ['schemaVersion', 'kind', 'mockOnly', 'mockProfileId', 'currency', 'sandboxBalance', 'nextSeq', 'nextOrderNonce', 'orders', 'orderOrder', 'grants', 'mockInventory', 'transactions', 'audit'] as const;
const ENVELOPE_KEYS = ['format', 'schemaVersion', 'mockOnly', 'state', 'seal'] as const;
const ORDER_KEYS = ['orderId', 'mockProfileId', 'sku', 'label', 'mockOnly', 'currency', 'unitPrice', 'quantity', 'total', 'status', 'createdAt', 'updatedAt', 'createdSeq', 'requestFingerprint', 'approval', 'rejection', 'grant', 'refund'] as const;
const EVIDENCE_KEYS = ['opId', 'at', 'seq'] as const;
const GRANT_EVIDENCE_KEYS = ['opId', 'grantId', 'at', 'seq'] as const;
const REFUND_EVIDENCE_KEYS = ['opId', 'grantOpId', 'at', 'seq'] as const;
const GRANT_KEYS = ['opId', 'grantId', 'orderId', 'mockProfileId', 'entitlementKey', 'entitlementLabel', 'quantity', 'mockOnly', 'status', 'issuedAt', 'issuedSeq', 'revokedAt', 'revokedSeq', 'refundOpId'] as const;
const TRANSACTION_KEYS = ['seq', 'at', 'kind', 'orderId', 'opId', 'sandboxDelta', 'mockEntitlementDelta', 'entitlementKey', 'sandboxBalanceAfter', 'mockOnly'] as const;
const AUDIT_KEYS = ['seq', 'at', 'action', 'actor', 'orderId', 'opId', 'fromStatus', 'toStatus', 'mockOnly'] as const;

function rejectUnexpectedKeys(record: UnknownRecord, allowed: readonly string[], label: string, issues: string[]): void {
  for (const key of Object.keys(record)) {
    if (!allowed.includes(key)) issues.push(label + ': unexpected field ' + JSON.stringify(key.slice(0, 80)));
  }
}

interface EvidenceFields {
  opId: string;
  at: number;
  seq: number;
}

function readEvidenceFields(record: UnknownRecord, allowed: readonly string[], label: string, nextSeq: number, issues: string[]): EvidenceFields | null {
  const start = issues.length;
  rejectUnexpectedKeys(record, allowed, label, issues);
  const opId = record.opId;
  const at = record.at;
  const seq = record.seq;
  if (!isIdentifier(opId)) issues.push(label + '.opId: invalid identifier');
  if (!isNonNegSafeInt(at)) issues.push(label + '.at: invalid timestamp');
  if (!isSafeInt(seq) || seq < 1 || seq > nextSeq) issues.push(label + '.seq: must be a positive sequence <= nextSeq');
  if (issues.length !== start || typeof opId !== 'string' || typeof at !== 'number' || typeof seq !== 'number') return null;
  return { opId, at, seq };
}

interface OrderEvidence {
  opId: string;
  at: number;
  seq: number;
}

interface OrderGrantEvidence extends OrderEvidence {
  grantId: string;
}

interface OrderRefundEvidence extends OrderEvidence {
  grantOpId: string;
}

function validateStoredOrder(raw: unknown, key: string, profileId: string, nextSeq: number, issues: string[]): MockOrder | null {
  const label = 'orders[' + JSON.stringify(key.slice(0, 80)) + ']';
  if (!isPlainRecord(raw)) {
    issues.push(label + ': must be a plain object');
    return null;
  }
  const start = issues.length;
  rejectUnexpectedKeys(raw, ORDER_KEYS, label, issues);
  const orderId = raw.orderId;
  const mockProfileId = raw.mockProfileId;
  const sku = raw.sku;
  const item = typeof sku === 'string' ? MOCK_CATALOG_BY_SKU.get(sku) : undefined;
  const quantity = raw.quantity;
  const unitPrice = raw.unitPrice;
  const total = raw.total;
  const status = raw.status;
  const createdAt = raw.createdAt;
  const updatedAt = raw.updatedAt;
  const createdSeq = raw.createdSeq;
  const requestFingerprint = raw.requestFingerprint;
  if (orderId !== key) issues.push(label + '.orderId: must equal its own key');
  if (mockProfileId !== profileId) issues.push(label + '.mockProfileId: must equal state.mockProfileId');
  if (raw.mockOnly !== true) issues.push(label + '.mockOnly: must be true');
  if (raw.currency !== MOCK_CURRENCY) issues.push(label + '.currency: must be ' + MOCK_CURRENCY);
  if (!item) issues.push(label + '.sku: not in the internal mock catalog');
  if (item && raw.label !== item.label) issues.push(label + '.label: must match the mock catalog label');
  if (item && unitPrice !== item.sandboxPrice) issues.push(label + '.unitPrice: must match the mock catalog sandbox price');
  if (!isSafeInt(quantity) || quantity < 1 || quantity > MOCK_COMMERCE_LIMITS.maxQuantityPerOrder) issues.push(label + '.quantity: invalid mock order quantity');
  if (!isNonNegSafeInt(unitPrice)) issues.push(label + '.unitPrice: invalid');
  if (!isNonNegSafeInt(total)) issues.push(label + '.total: invalid');
  if (isSafeInt(quantity) && isNonNegSafeInt(unitPrice) && isNonNegSafeInt(total) && total !== unitPrice * quantity) issues.push(label + '.total: must equal unitPrice * quantity');
  if (!isMockOrderStatus(status)) issues.push(label + '.status: unknown order status');
  if (!isNonNegSafeInt(createdAt)) issues.push(label + '.createdAt: invalid timestamp');
  if (!isNonNegSafeInt(updatedAt)) issues.push(label + '.updatedAt: invalid timestamp');
  if (isNonNegSafeInt(createdAt) && isNonNegSafeInt(updatedAt) && updatedAt < createdAt) issues.push(label + '.updatedAt: must not precede createdAt');
  if (!isSafeInt(createdSeq) || createdSeq < 1 || createdSeq > nextSeq) issues.push(label + '.createdSeq: invalid sequence');
  if (typeof sku === 'string' && isSafeInt(quantity) && requestFingerprint !== makeOrderFingerprint(sku, quantity)) issues.push(label + '.requestFingerprint: does not match sku/quantity');

  let approval: OrderEvidence | null = null;
  if (raw.approval !== undefined) {
    if (!isPlainRecord(raw.approval)) issues.push(label + '.approval: must be a plain object');
    else approval = readEvidenceFields(raw.approval, EVIDENCE_KEYS, label + '.approval', nextSeq, issues);
  }
  let rejection: OrderEvidence | null = null;
  if (raw.rejection !== undefined) {
    if (!isPlainRecord(raw.rejection)) issues.push(label + '.rejection: must be a plain object');
    else rejection = readEvidenceFields(raw.rejection, EVIDENCE_KEYS, label + '.rejection', nextSeq, issues);
  }
  let grant: OrderGrantEvidence | null = null;
  if (raw.grant !== undefined) {
    if (!isPlainRecord(raw.grant)) issues.push(label + '.grant: must be a plain object');
    else {
      const evidence = readEvidenceFields(raw.grant, GRANT_EVIDENCE_KEYS, label + '.grant', nextSeq, issues);
      const grantId = raw.grant.grantId;
      if (!isIdentifier(grantId)) issues.push(label + '.grant.grantId: invalid identifier');
      else if (evidence && grantId !== 'mock-grant-' + evidence.seq) issues.push(label + '.grant.grantId: must be mock-grant-<seq>');
      if (evidence && typeof grantId === 'string' && isIdentifier(grantId)) grant = { ...evidence, grantId };
    }
  }
  let refund: OrderRefundEvidence | null = null;
  if (raw.refund !== undefined) {
    if (!isPlainRecord(raw.refund)) issues.push(label + '.refund: must be a plain object');
    else {
      const evidence = readEvidenceFields(raw.refund, REFUND_EVIDENCE_KEYS, label + '.refund', nextSeq, issues);
      const grantOpId = raw.refund.grantOpId;
      if (!isIdentifier(grantOpId)) issues.push(label + '.refund.grantOpId: invalid identifier');
      if (evidence && typeof grantOpId === 'string' && isIdentifier(grantOpId)) refund = { ...evidence, grantOpId };
    }
  }

  if (isMockOrderStatus(status)) {
    const expectedUpdatedAt = status === 'pending' ? createdAt : status === 'approved' ? approval?.at : status === 'rejected' ? rejection?.at : status === 'granted' ? grant?.at : refund?.at;
    const validShape = status === 'pending'
      ? approval === null && rejection === null && grant === null && refund === null
      : status === 'approved'
        ? approval !== null && rejection === null && grant === null && refund === null
        : status === 'rejected'
          ? approval === null && rejection !== null && grant === null && refund === null
          : status === 'granted'
            ? approval !== null && rejection === null && grant !== null && refund === null
            : approval !== null && rejection === null && grant !== null && refund !== null;
    if (!validShape) issues.push(label + ': status ' + status + ' does not match its lifecycle evidence fields');
    if (typeof updatedAt === 'number' && typeof expectedUpdatedAt === 'number' && updatedAt !== expectedUpdatedAt) issues.push(label + '.updatedAt: must equal the latest lifecycle stage timestamp');
    if (approval && typeof createdAt === 'number' && approval.at < createdAt) issues.push(label + '.approval.at: must not precede createdAt');
    if (rejection && typeof createdAt === 'number' && rejection.at < createdAt) issues.push(label + '.rejection.at: must not precede createdAt');
    if (grant && approval && grant.at < approval.at) issues.push(label + '.grant.at: must not precede approval.at');
    if (refund && grant && refund.at < grant.at) issues.push(label + '.refund.at: must not precede grant.at');
    if (approval && typeof createdSeq === 'number' && approval.seq <= createdSeq) issues.push(label + '.approval.seq: must follow createdSeq');
    if (rejection && typeof createdSeq === 'number' && rejection.seq <= createdSeq) issues.push(label + '.rejection.seq: must follow createdSeq');
    if (grant && approval && grant.seq <= approval.seq) issues.push(label + '.grant.seq: must follow approval.seq');
    if (refund && grant && refund.seq <= grant.seq) issues.push(label + '.refund.seq: must follow grant.seq');
    if (refund && grant && refund.grantOpId !== grant.opId) issues.push(label + '.refund.grantOpId: must equal grant.opId');
  }

  if (issues.length !== start || !item || !isMockOrderStatus(status) || typeof createdAt !== 'number' || typeof updatedAt !== 'number' || typeof createdSeq !== 'number' || typeof quantity !== 'number' || typeof total !== 'number' || typeof unitPrice !== 'number' || typeof requestFingerprint !== 'string') {
    return null;
  }
  const order: MockOrder = {
    orderId: key,
    mockProfileId: profileId,
    sku: item.sku,
    label: item.label,
    mockOnly: true,
    currency: MOCK_CURRENCY,
    unitPrice,
    quantity,
    total,
    status,
    createdAt,
    updatedAt,
    createdSeq,
    requestFingerprint,
  };
  if (approval) order.approval = { opId: approval.opId, at: approval.at, seq: approval.seq };
  if (rejection) order.rejection = { opId: rejection.opId, at: rejection.at, seq: rejection.seq };
  if (grant) order.grant = { opId: grant.opId, grantId: grant.grantId, at: grant.at, seq: grant.seq };
  if (refund) order.refund = { opId: refund.opId, grantOpId: refund.grantOpId, at: refund.at, seq: refund.seq };
  return order;
}

function validateStoredGrant(raw: unknown, key: string, profileId: string, orders: Readonly<Record<string, MockOrder>>, nextSeq: number, issues: string[]): MockGrantRecord | null {
  const label = 'grants[' + JSON.stringify(key.slice(0, 80)) + ']';
  if (!isPlainRecord(raw)) {
    issues.push(label + ': must be a plain object');
    return null;
  }
  const start = issues.length;
  rejectUnexpectedKeys(raw, GRANT_KEYS, label, issues);
  const opId = raw.opId;
  const grantId = raw.grantId;
  const orderId = raw.orderId;
  const grantProfileId = raw.mockProfileId;
  const entitlementKey = raw.entitlementKey;
  const entitlementLabel = raw.entitlementLabel;
  const quantity = raw.quantity;
  const status = raw.status;
  const issuedAt = raw.issuedAt;
  const issuedSeq = raw.issuedSeq;
  if (opId !== key) issues.push(label + '.opId: must equal its own key');
  if (raw.mockOnly !== true) issues.push(label + '.mockOnly: must be true');
  if (grantProfileId !== profileId) issues.push(label + '.mockProfileId: must equal state.mockProfileId');
  if (!isIdentifier(grantId)) issues.push(label + '.grantId: invalid identifier');
  if (!isIdentifier(orderId)) issues.push(label + '.orderId: invalid identifier');
  if (!isNonNegSafeInt(issuedAt)) issues.push(label + '.issuedAt: invalid timestamp');
  if (!isSafeInt(issuedSeq) || issuedSeq < 1 || issuedSeq > nextSeq) issues.push(label + '.issuedSeq: invalid sequence');
  if (status !== 'active' && status !== 'revoked') issues.push(label + '.status: must be active or revoked');
  const order = typeof orderId === 'string' ? lookup(orders, orderId) : undefined;
  if (!order) issues.push(label + '.orderId: unknown order');
  const item = order ? MOCK_CATALOG_BY_SKU.get(order.sku) : undefined;
  const expectedQuantity = order && item ? order.quantity * item.grant.quantityPerUnit : NaN;
  if (!isSafeInt(quantity) || quantity < 1) issues.push(label + '.quantity: invalid mock entitlement quantity');
  if (order && item) {
    if (quantity !== expectedQuantity) issues.push(label + '.quantity: must equal order quantity * mock quantityPerUnit');
    if (entitlementKey !== item.grant.entitlementKey) issues.push(label + '.entitlementKey: must match the mock catalog entitlement');
    if (entitlementLabel !== item.grant.entitlementLabel) issues.push(label + '.entitlementLabel: must match the mock catalog entitlement');
    if (!order.grant) issues.push(label + ': order has no grant evidence');
    else {
      if (order.grant.opId !== key) issues.push(label + ': order.grant.opId must equal grant key');
      if (order.grant.grantId !== grantId) issues.push(label + '.grantId: must equal order.grant.grantId');
      if (order.grant.at !== issuedAt) issues.push(label + '.issuedAt: must equal order.grant.at');
      if (order.grant.seq !== issuedSeq) issues.push(label + '.issuedSeq: must equal order.grant.seq');
      if (grantId !== 'mock-grant-' + issuedSeq) issues.push(label + '.grantId: must be mock-grant-<issuedSeq>');
    }
  }
  if (status === 'active') {
    if (raw.revokedAt !== undefined || raw.revokedSeq !== undefined || raw.refundOpId !== undefined) issues.push(label + ': active grant must not carry revocation fields');
    if (order && order.status !== 'granted') issues.push(label + ': active grant requires a granted order');
  } else if (status === 'revoked') {
    if (!isNonNegSafeInt(raw.revokedAt)) issues.push(label + '.revokedAt: invalid timestamp');
    if (!isSafeInt(raw.revokedSeq) || raw.revokedSeq < 1 || raw.revokedSeq > nextSeq) issues.push(label + '.revokedSeq: invalid sequence');
    if (!isIdentifier(raw.refundOpId)) issues.push(label + '.refundOpId: invalid identifier');
    if (order) {
      if (order.status !== 'refunded' || !order.refund) issues.push(label + ': revoked grant requires a refunded order with refund evidence');
      else {
        if (raw.revokedAt !== order.refund.at) issues.push(label + '.revokedAt: must equal order.refund.at');
        if (raw.revokedSeq !== order.refund.seq) issues.push(label + '.revokedSeq: must equal order.refund.seq');
        if (raw.refundOpId !== order.refund.opId) issues.push(label + '.refundOpId: must equal order.refund.opId');
      }
    }
  }
  if (issues.length !== start || typeof entitlementKey !== 'string' || typeof entitlementLabel !== 'string' || typeof quantity !== 'number' || typeof issuedAt !== 'number' || typeof issuedSeq !== 'number' || typeof grantId !== 'string' || typeof orderId !== 'string') {
    return null;
  }
  const grant: MockGrantRecord = {
    opId: key,
    grantId,
    orderId,
    mockProfileId: profileId,
    entitlementKey,
    entitlementLabel,
    quantity,
    mockOnly: true,
    status: status === 'revoked' ? 'revoked' : 'active',
    issuedAt,
    issuedSeq,
  };
  if (status === 'revoked') {
    grant.revokedAt = raw.revokedAt as number;
    grant.revokedSeq = raw.revokedSeq as number;
    grant.refundOpId = raw.refundOpId as string;
  }
  return grant;
}

interface StateValidation {
  state: MockCommerceState | null;
  issues: string[];
}

function validateMockState(raw: unknown): StateValidation {
  const issues: string[] = [];
  if (!isPlainRecord(raw)) return { state: null, issues: ['state must be a plain object'] };
  const start = issues.length;
  rejectUnexpectedKeys(raw, STATE_KEYS, 'state', issues);
  if (raw.schemaVersion !== MOCK_COMMERCE_SCHEMA_VERSION) issues.push('state.schemaVersion must be ' + MOCK_COMMERCE_SCHEMA_VERSION);
  if (raw.kind !== MOCK_COMMERCE_STATE_KIND) issues.push('state.kind must be ' + MOCK_COMMERCE_STATE_KIND);
  if (raw.mockOnly !== true) issues.push('state.mockOnly must be true');
  if (raw.currency !== MOCK_CURRENCY) issues.push('state.currency must be ' + MOCK_CURRENCY);
  const profileId = raw.mockProfileId;
  if (!isValidMockProfileId(profileId)) issues.push('state.mockProfileId is not an isolated mock-dev profile id');
  const sandboxBalance = raw.sandboxBalance;
  const nextSeq = raw.nextSeq;
  const nextOrderNonce = raw.nextOrderNonce;
  if (!isSafeInt(sandboxBalance) || sandboxBalance < 0 || sandboxBalance > MOCK_GENESIS_SANDBOX_BALANCE) issues.push('state.sandboxBalance is out of sandbox range');
  if (!isNonNegSafeInt(nextSeq)) issues.push('state.nextSeq must be a non-negative safe integer');
  if (!isSafeInt(nextOrderNonce) || nextOrderNonce < 1) issues.push('state.nextOrderNonce must be a positive safe integer');
  if (issues.length !== start || typeof profileId !== 'string' || typeof sandboxBalance !== 'number' || typeof nextSeq !== 'number' || typeof nextOrderNonce !== 'number') return { state: null, issues };

  // Orders map + creation order.
  const orders: Record<string, MockOrder> = {};
  const rawOrders = raw.orders;
  if (!isPlainRecord(rawOrders)) issues.push('state.orders must be a plain object');
  else {
    if (Object.keys(rawOrders).length > MOCK_COMMERCE_LIMITS.maxOrders) issues.push('state.orders exceeds maxOrders');
    for (const key of Object.keys(rawOrders)) {
      if (!isIdentifier(key)) {
        issues.push('state.orders has an unsafe or invalid order id key ' + describeKey(key));
        continue;
      }
      const order = validateStoredOrder(rawOrders[key], key, profileId, nextSeq, issues);
      if (order) orders[key] = order;
    }
  }
  const orderOrder: string[] = [];
  if (!Array.isArray(raw.orderOrder)) issues.push('state.orderOrder must be an array');
  else {
    const seen = new Set<string>();
    let previousCreatedSeq = 0;
    for (const entry of raw.orderOrder) {
      if (!isIdentifier(entry)) { issues.push('state.orderOrder contains an invalid order id'); continue; }
      if (seen.has(entry)) { issues.push('state.orderOrder contains a duplicate order id'); continue; }
      seen.add(entry);
      const order = lookup(orders, entry);
      if (!order) { issues.push('state.orderOrder references an invalid or missing order'); continue; }
      if (order.createdSeq <= previousCreatedSeq) issues.push('state.orderOrder must be in ascending createdSeq order');
      previousCreatedSeq = order.createdSeq;
      orderOrder.push(entry);
    }
    if (seen.size !== Object.keys(orders).length) issues.push('state.orderOrder must list every order exactly once');
  }

  // Grants map, tied one-to-one with granted/refunded orders.
  const grants: Record<string, MockGrantRecord> = {};
  const rawGrants = raw.grants;
  if (!isPlainRecord(rawGrants)) issues.push('state.grants must be a plain object');
  else {
    if (Object.keys(rawGrants).length > MOCK_COMMERCE_LIMITS.maxGrants) issues.push('state.grants exceeds maxGrants');
    for (const key of Object.keys(rawGrants)) {
      if (!isIdentifier(key)) {
        issues.push('state.grants has an unsafe or invalid opId key ' + describeKey(key));
        continue;
      }
      const grant = validateStoredGrant(rawGrants[key], key, profileId, orders, nextSeq, issues);
      if (grant) grants[key] = grant;
    }
  }
  let expectedGrantCount = 0;
  for (const id of orderOrder) {
    const order = lookup(orders, id);
    if (!order) continue;
    if (order.status === 'granted' || order.status === 'refunded') {
      expectedGrantCount += 1;
      if (!order.grant || !lookup(grants, order.grant.opId)) issues.push('orders[' + JSON.stringify(id) + ']: granted/refunded order lacks its matching grant record');
    }
  }
  if (Object.keys(grants).length !== expectedGrantCount) issues.push('state.grants must contain exactly one grant record per granted/refunded order');

  // Mock inventory must equal the sum of active grants per entitlement key.
  const expectedInventory: Record<string, number> = {};
  for (const id of Object.keys(grants)) {
    const grant = lookup(grants, id);
    if (!grant || grant.status !== 'active') continue;
    if (!MOCK_ENTITLEMENT_KEYS.has(grant.entitlementKey)) { issues.push('grants[' + JSON.stringify(id) + ']: unknown mock entitlement key'); continue; }
    expectedInventory[grant.entitlementKey] = (expectedInventory[grant.entitlementKey] ?? 0) + grant.quantity;
    if (!Number.isSafeInteger(expectedInventory[grant.entitlementKey])) issues.push('state.mockInventory: quantity overflow');
  }
  const mockInventory: Record<string, number> = {};
  if (!isPlainRecord(raw.mockInventory)) issues.push('state.mockInventory must be a plain object');
  else {
    for (const key of Object.keys(raw.mockInventory)) {
      if (!isIdentifier(key) && !/^[a-z0-9][a-z0-9/_-]{1,95}$/.test(key)) { issues.push('state.mockInventory has an unsafe entitlement key'); continue; }
      const value = raw.mockInventory[key];
      if (!isSafeInt(value) || value < 1) { issues.push('state.mockInventory values must be positive integers'); continue; }
      mockInventory[key] = value;
      if (!MOCK_ENTITLEMENT_KEYS.has(key) || expectedInventory[key] !== value) issues.push('state.mockInventory does not match active grants for ' + JSON.stringify(key.slice(0, 80)));
    }
    for (const key of Object.keys(expectedInventory)) if (!Object.hasOwn(raw.mockInventory, key)) issues.push('state.mockInventory is missing active mock entitlement ' + JSON.stringify(key));
  }

  // Wallet consistency: play money starts at genesis; pending/approved/granted orders hold a reservation.
  let expectedBalance = MOCK_GENESIS_SANDBOX_BALANCE;
  let maxStageSeq = 0;
  const stageBySeq = new Map<number, { kind: MockLedgerEventKind; orderId: string; opId: string; at: number }>();
  const seenOperationIds = new Set<string>();
  const registerStage = (seq: number, opId: string, stage: { kind: MockLedgerEventKind; orderId: string; opId: string; at: number }): void => {
    // Order ids (used as creation op ids in the ledger) and GM op ids are separate idempotency namespaces.
    // GM op ids must be unique across every GM stage; a GM op id may coincidentally spell an order id.
    if (stage.kind !== 'order-created') {
      if (seenOperationIds.has(opId)) issues.push('GM operation id ' + JSON.stringify(opId.slice(0, 80)) + ' is reused across lifecycle stages');
      seenOperationIds.add(opId);
    }
    if (stageBySeq.has(seq)) issues.push('lifecycle sequence ' + seq + ' is reused');
    stageBySeq.set(seq, stage);
    if (seq > maxStageSeq) maxStageSeq = seq;
  };
  for (const id of orderOrder) {
    const order = lookup(orders, id);
    if (!order) continue;
    // Pending/approved/granted orders still hold their reservation. Rejected/refunded orders were released back to
    // genesis, so the expected balance is simply genesis minus the totals still held.
    if (order.status === 'pending' || order.status === 'approved' || order.status === 'granted') expectedBalance -= order.total;
    registerStage(order.createdSeq, order.orderId, { kind: 'order-created', orderId: order.orderId, opId: order.orderId, at: order.createdAt });
    if (order.approval) registerStage(order.approval.seq, order.approval.opId, { kind: 'order-approved', orderId: order.orderId, opId: order.approval.opId, at: order.approval.at });
    if (order.rejection) registerStage(order.rejection.seq, order.rejection.opId, { kind: 'order-rejected', orderId: order.orderId, opId: order.rejection.opId, at: order.rejection.at });
    if (order.grant) registerStage(order.grant.seq, order.grant.opId, { kind: 'order-granted', orderId: order.orderId, opId: order.grant.opId, at: order.grant.at });
    if (order.refund) registerStage(order.refund.seq, order.refund.opId, { kind: 'order-refunded', orderId: order.orderId, opId: order.refund.opId, at: order.refund.at });
  }
  if (expectedBalance !== sandboxBalance) issues.push('state.sandboxBalance does not match order reservations and mock refunds');
  if (nextSeq !== maxStageSeq) issues.push('state.nextSeq must equal the highest lifecycle sequence exactly');

  // Transaction history: exact tail window, kind-specific value deltas, balance chain.
  const transactions: MockTransactionRecord[] = [];
  const rawTransactions = raw.transactions;
  if (!Array.isArray(rawTransactions)) issues.push('state.transactions must be an array');
  else {
    if (rawTransactions.length > MOCK_COMMERCE_LIMITS.maxTransactionHistory) issues.push('state.transactions exceeds maxTransactionHistory');
    for (let index = 0; index < rawTransactions.length; index += 1) {
      const entry = rawTransactions[index];
      const label = 'transactions[' + index + ']';
      if (!isPlainRecord(entry)) { issues.push(label + ': must be a plain object'); continue; }
      const before = issues.length;
      rejectUnexpectedKeys(entry, TRANSACTION_KEYS, label, issues);
      const seq = entry.seq;
      const at = entry.at;
      const kind = entry.kind;
      const orderId = entry.orderId;
      const opId = entry.opId;
      const sandboxDelta = entry.sandboxDelta;
      const mockEntitlementDelta = entry.mockEntitlementDelta;
      const sandboxBalanceAfter = entry.sandboxBalanceAfter;
      const entitlementKey = entry.entitlementKey;
      if (!isSafeInt(seq) || seq < 1 || seq > nextSeq) issues.push(label + '.seq: invalid sequence');
      if (!isNonNegSafeInt(at)) issues.push(label + '.at: invalid timestamp');
      if (!isLedgerKind(kind)) issues.push(label + '.kind: unknown transaction kind');
      if (!isIdentifier(orderId)) issues.push(label + '.orderId: invalid identifier');
      if (!isIdentifier(opId)) issues.push(label + '.opId: invalid identifier');
      if (!isSafeInt(sandboxDelta)) issues.push(label + '.sandboxDelta: invalid');
      if (!isSafeInt(mockEntitlementDelta)) issues.push(label + '.mockEntitlementDelta: invalid');
      if (!isSafeInt(sandboxBalanceAfter) || sandboxBalanceAfter < 0 || sandboxBalanceAfter > MOCK_GENESIS_SANDBOX_BALANCE) issues.push(label + '.sandboxBalanceAfter: out of sandbox range');
      if (entry.mockOnly !== true) issues.push(label + '.mockOnly: must be true');
      const order = typeof orderId === 'string' ? lookup(orders, orderId) : undefined;
      if (!order) issues.push(label + '.orderId: unknown order');
      if (isLedgerKind(kind) && order) {
        const stage = typeof seq === 'number' ? stageBySeq.get(seq) : undefined;
        if (!stage || stage.kind !== kind || stage.orderId !== orderId || stage.opId !== opId || stage.at !== at) issues.push(label + ': does not match the recorded lifecycle stage');
        if (kind === 'order-created') {
          if (orderId !== order.orderId || opId !== order.orderId || seq !== order.createdSeq || at !== order.createdAt) issues.push(label + ': mismatch with order creation');
          if (sandboxDelta !== -order.total || mockEntitlementDelta !== 0 || entitlementKey !== undefined) issues.push(label + ': creation must reserve exactly the order total with no mock entitlement');
        } else if (kind === 'order-approved') {
          const evidence = order.approval;
          if (!evidence || opId !== evidence.opId || seq !== evidence.seq || at !== evidence.at) issues.push(label + ': mismatch with approval evidence');
          if (sandboxDelta !== 0 || mockEntitlementDelta !== 0 || entitlementKey !== undefined) issues.push(label + ': approval must not move mock value');
        } else if (kind === 'order-rejected') {
          const evidence = order.rejection;
          if (!evidence || opId !== evidence.opId || seq !== evidence.seq || at !== evidence.at) issues.push(label + ': mismatch with rejection evidence');
          if (sandboxDelta !== order.total || mockEntitlementDelta !== 0 || entitlementKey !== undefined) issues.push(label + ': rejection must release exactly the order total');
        } else if (kind === 'order-granted') {
          const grant = order.grant ? lookup(grants, order.grant.opId) : undefined;
          if (!grant || !order.grant || opId !== order.grant.opId || seq !== grant.issuedSeq || at !== grant.issuedAt) issues.push(label + ': mismatch with mock grant');
          if (sandboxDelta !== 0 || !grant || mockEntitlementDelta !== grant.quantity || entitlementKey !== grant.entitlementKey) issues.push(label + ': grant must issue exactly the mock entitlement units with no sandbox charge');
        } else if (kind === 'order-refunded') {
          const grant = order.grant ? lookup(grants, order.grant.opId) : undefined;
          const evidence = order.refund;
          if (!grant || !evidence || opId !== evidence.opId || seq !== evidence.seq || at !== evidence.at) issues.push(label + ': mismatch with refund evidence');
          if (sandboxDelta !== order.total || !grant || mockEntitlementDelta !== -grant.quantity || entitlementKey !== grant.entitlementKey) issues.push(label + ': refund must return exactly the order total and revoke the mock entitlement');
        }
      }
      if (issues.length !== before || typeof seq !== 'number' || typeof at !== 'number' || !isLedgerKind(kind) || typeof orderId !== 'string' || typeof opId !== 'string' || typeof sandboxDelta !== 'number' || typeof mockEntitlementDelta !== 'number' || typeof sandboxBalanceAfter !== 'number') continue;
      const tx: MockTransactionRecord = { seq, at, kind, orderId, opId, sandboxDelta, mockEntitlementDelta, sandboxBalanceAfter, mockOnly: true };
      if (kind === 'order-granted' || kind === 'order-refunded') tx.entitlementKey = entitlementKey as string;
      transactions.push(tx);
    }
    const expectedLength = Math.min(nextSeq, MOCK_COMMERCE_LIMITS.maxTransactionHistory);
    if (transactions.length !== expectedLength) issues.push('state.transactions must be the exact rolling tail of length min(nextSeq, maxTransactionHistory)');
    const firstExpectedSeq = nextSeq - expectedLength + 1;
    for (let index = 0; index < transactions.length; index += 1) {
      if (transactions[index].seq !== firstExpectedSeq + index) issues.push('state.transactions has a non-contiguous sequence window');
    }
    for (let index = 0; index < transactions.length; index += 1) {
      const tx = transactions[index];
      const previousBalance = index === 0 ? (tx.seq === 1 ? MOCK_GENESIS_SANDBOX_BALANCE : null) : transactions[index - 1].sandboxBalanceAfter;
      if (previousBalance !== null && tx.sandboxBalanceAfter !== previousBalance + tx.sandboxDelta) issues.push('transactions[' + index + '].sandboxBalanceAfter breaks the sandbox balance chain');
    }
    if (transactions.length && transactions[transactions.length - 1].sandboxBalanceAfter !== sandboxBalance) issues.push('state.transactions last balance must equal state.sandboxBalance');
  }

  // Audit log: exact tail window, statuses/actors match lifecycle evidence.
  const audit: MockAuditEntry[] = [];
  const rawAudit = raw.audit;
  if (!Array.isArray(rawAudit)) issues.push('state.audit must be an array');
  else {
    if (rawAudit.length > MOCK_COMMERCE_LIMITS.maxAuditEntries) issues.push('state.audit exceeds maxAuditEntries');
    for (let index = 0; index < rawAudit.length; index += 1) {
      const entry = rawAudit[index];
      const label = 'audit[' + index + ']';
      if (!isPlainRecord(entry)) { issues.push(label + ': must be a plain object'); continue; }
      const before = issues.length;
      rejectUnexpectedKeys(entry, AUDIT_KEYS, label, issues);
      const seq = entry.seq;
      const at = entry.at;
      const action = entry.action;
      const actor = entry.actor;
      const orderId = entry.orderId;
      const opId = entry.opId;
      const fromStatus = entry.fromStatus;
      const toStatus = entry.toStatus;
      if (!isSafeInt(seq) || seq < 1 || seq > nextSeq) issues.push(label + '.seq: invalid sequence');
      if (!isNonNegSafeInt(at)) issues.push(label + '.at: invalid timestamp');
      if (!isLedgerKind(action)) issues.push(label + '.action: unknown audit action');
      if (actor !== 'gm' && actor !== 'sandbox-customer') issues.push(label + '.actor: unknown actor');
      if (!isIdentifier(orderId)) issues.push(label + '.orderId: invalid identifier');
      if (!isIdentifier(opId)) issues.push(label + '.opId: invalid identifier');
      if (fromStatus !== null && !isMockOrderStatus(fromStatus)) issues.push(label + '.fromStatus: invalid status');
      if (!isMockOrderStatus(toStatus)) issues.push(label + '.toStatus: invalid status');
      if (entry.mockOnly !== true) issues.push(label + '.mockOnly: must be true');
      if (isLedgerKind(action) && isMockOrderStatus(toStatus)) {
        const expectedFrom: MockOrderStatus | null = action === 'order-created' ? null : action === 'order-approved' || action === 'order-rejected' ? 'pending' : action === 'order-granted' ? 'approved' : 'granted';
        const expectedTo: MockOrderStatus = action === 'order-created' ? 'pending' : action === 'order-approved' ? 'approved' : action === 'order-rejected' ? 'rejected' : action === 'order-granted' ? 'granted' : 'refunded';
        if (fromStatus !== expectedFrom || toStatus !== expectedTo) issues.push(label + ': status transition does not match the audit action');
        if (actor !== (action === 'order-created' ? 'sandbox-customer' : 'gm')) issues.push(label + ': actor does not match the audit action');
        const stage = typeof seq === 'number' ? stageBySeq.get(seq) : undefined;
        if (!stage || stage.kind !== action || stage.orderId !== orderId || stage.opId !== opId || stage.at !== at) issues.push(label + ': does not match the recorded lifecycle stage');
      }
      if (issues.length !== before || typeof seq !== 'number' || typeof at !== 'number' || !isLedgerKind(action) || typeof orderId !== 'string' || typeof opId !== 'string' || !isMockOrderStatus(toStatus)) continue;
      const normalized: MockAuditEntry = {
        seq, at, action, actor: actor === 'gm' ? 'gm' : 'sandbox-customer', orderId, opId,
        fromStatus: fromStatus === null ? null : (fromStatus as MockOrderStatus), toStatus, mockOnly: true,
      };
      audit.push(normalized);
    }
    const expectedLength = Math.min(nextSeq, MOCK_COMMERCE_LIMITS.maxAuditEntries);
    if (audit.length !== expectedLength) issues.push('state.audit must be the exact rolling tail of length min(nextSeq, maxAuditEntries)');
    const firstExpectedSeq = nextSeq - expectedLength + 1;
    for (let index = 0; index < audit.length; index += 1) {
      if (audit[index].seq !== firstExpectedSeq + index) issues.push('state.audit has a non-contiguous sequence window');
    }
  }
  // Overlapping audit/transaction windows must describe the same operations.
  const txBySeq = new Map<number, MockTransactionRecord>();
  for (const tx of transactions) txBySeq.set(tx.seq, tx);
  for (const record of audit) {
    const tx = txBySeq.get(record.seq);
    if (tx && (tx.kind !== record.action || tx.orderId !== record.orderId || tx.opId !== record.opId || tx.at !== record.at)) issues.push('audit and transaction history disagree at sequence ' + record.seq);
  }
  // Stages referenced by an in-memory transaction/audit tail must exist (stageBySeq was built only from valid orders).
  for (const tx of transactions) if (!stageBySeq.has(tx.seq)) issues.push('transaction history references a missing lifecycle stage at sequence ' + tx.seq);
  for (const record of audit) if (!stageBySeq.has(record.seq)) issues.push('audit log references a missing lifecycle stage at sequence ' + record.seq);

  if (issues.length) return { state: null, issues };
  return {
    state: {
      schemaVersion: MOCK_COMMERCE_SCHEMA_VERSION,
      kind: MOCK_COMMERCE_STATE_KIND,
      mockOnly: true,
      mockProfileId: profileId,
      currency: MOCK_CURRENCY,
      sandboxBalance,
      nextSeq,
      nextOrderNonce,
      orders,
      orderOrder,
      grants,
      mockInventory,
      transactions,
      audit,
    },
    issues: [],
  };
}

/* --------------------------------------------------------------------------------------------------------- */
/* Sandbox facade.                                                                                            */
/* --------------------------------------------------------------------------------------------------------- */

interface NormalizedOptions {
  activation: MockCommerceActivation;
  gmAuthorize: MockGmAuthorizer;
  commit: MockCommerceCommitHook | undefined;
}

const denyAllGm: MockGmAuthorizer = () => false;

function normalizeOptions(options: unknown): NormalizedOptions {
  if (!isPlainRecord(options)) throw new MockCommerceActivationError(['options must be an object carrying an explicit development activation']);
  assertMockCommerceActivation(options.activation);
  const gmAuthorize = options.gmAuthorize as MockGmAuthorizer | undefined;
  if (gmAuthorize !== undefined && typeof gmAuthorize !== 'function') throw new TypeError('gmAuthorize must be an injected authorizer function when provided');
  const commit = options.commit as MockCommerceCommitHook | undefined;
  if (commit !== undefined && typeof commit !== 'function') throw new TypeError('commit must be an injected storage hook function when provided');
  return {
    activation: options.activation,
    gmAuthorize: gmAuthorize === undefined ? denyAllGm : gmAuthorize,
    commit: commit === undefined ? undefined : commit,
  };
}

function newMockState(profileId: string): MockCommerceState {
  return {
    schemaVersion: MOCK_COMMERCE_SCHEMA_VERSION,
    kind: MOCK_COMMERCE_STATE_KIND,
    mockOnly: true,
    mockProfileId: profileId,
    currency: MOCK_CURRENCY,
    sandboxBalance: MOCK_GENESIS_SANDBOX_BALANCE,
    nextSeq: 0,
    nextOrderNonce: 1,
    orders: {},
    orderOrder: [],
    grants: {},
    mockInventory: {},
    transactions: [],
    audit: [],
  };
}

function nextLog<T>(entries: readonly T[], entry: T, cap: number): T[] {
  const next = [...entries, entry];
  return next.length > cap ? next.slice(next.length - cap) : next;
}

function findPriorGmOperation(state: MockCommerceState, opId: string): { action: MockGmAction; orderId: string } | null {
  for (const id of state.orderOrder) {
    const order = lookup(state.orders, id);
    if (!order) continue;
    if (order.approval?.opId === opId) return { action: 'approve', orderId: id };
    if (order.rejection?.opId === opId) return { action: 'reject', orderId: id };
    if (order.grant?.opId === opId) return { action: 'grant', orderId: id };
    if (order.refund?.opId === opId) return { action: 'refund', orderId: id };
  }
  return null;
}

export class MockCommerceSandbox {
  readonly #gmAuthorize: MockGmAuthorizer;
  readonly #commit: MockCommerceCommitHook | undefined;
  #state: MockCommerceState;

  private constructor(options: NormalizedOptions, state: MockCommerceState) {
    this.#gmAuthorize = options.gmAuthorize;
    this.#commit = options.commit;
    this.#state = state;
  }

  /** Create a fresh, empty isolated mock profile. Throws MockCommerceActivationError unless explicitly dev-activated. */
  static create(options: MockCommerceOptions): MockCommerceSandbox {
    const normalized = normalizeOptions(options);
    return new MockCommerceSandbox(normalized, newMockState(normalized.activation.mockProfileId));
  }

  /** Reload a sealed mock profile. Never throws for malformed/tampered payloads; returns a typed failure instead. */
  static reload(raw: unknown, options: MockCommerceOptions): MockReloadResult {
    const normalized = normalizeOptions(options);
    let candidate: unknown = raw;
    if (typeof raw === 'string') {
      try {
        candidate = JSON.parse(raw);
      } catch {
        return { ok: false, reason: 'invalid-state', issues: Object.freeze(['mock profile is not valid JSON']) };
      }
    }
    if (!isPlainRecord(candidate)) return { ok: false, reason: 'invalid-state', issues: Object.freeze(['mock profile envelope must be a plain object']) };
    const problems: string[] = [];
    for (const key of Object.keys(candidate)) {
      if (!(ENVELOPE_KEYS as readonly string[]).includes(key)) problems.push('unexpected envelope field ' + JSON.stringify(key.slice(0, 80)));
    }
    if (candidate.format !== MOCK_PROFILE_FORMAT) problems.push('envelope format must be ' + MOCK_PROFILE_FORMAT);
    if (candidate.schemaVersion !== MOCK_COMMERCE_SCHEMA_VERSION) problems.push('envelope schemaVersion must be ' + MOCK_COMMERCE_SCHEMA_VERSION);
    if (candidate.mockOnly !== true) problems.push('envelope mockOnly must be true');
    if (typeof candidate.seal !== 'string') problems.push('envelope seal must be a string');
    try {
      if (typeof candidate.seal === 'string' && candidate.seal !== computeMockStateSeal(candidate.state)) problems.push('integrity seal mismatch: mock profile was modified or corrupted');
    } catch {
      problems.push('integrity seal could not be computed for the mock profile');
    }
    if (problems.length) return { ok: false, reason: 'invalid-state', issues: Object.freeze(problems) };
    let validation: StateValidation;
    try {
      validation = validateMockState(candidate.state);
    } catch {
      return { ok: false, reason: 'invalid-state', issues: Object.freeze(['mock profile state could not be validated']) };
    }
    if (!validation.state || validation.issues.length) return { ok: false, reason: 'invalid-state', issues: Object.freeze(validation.issues.length ? validation.issues : ['invalid mock profile state']) };
    if (validation.state.mockProfileId !== normalized.activation.mockProfileId) {
      return { ok: false, reason: 'profile-mismatch', issues: Object.freeze(['profile ' + validation.state.mockProfileId + ' does not match activated mock profile ' + normalized.activation.mockProfileId]) };
    }
    return { ok: true, sandbox: new MockCommerceSandbox(normalized, validation.state) };
  }

  get profileId(): string {
    return this.#state.mockProfileId;
  }

  getCatalog(): readonly MockCatalogItem[] {
    return MOCK_CATALOG;
  }

  /** Deep-cloned state snapshot. Mutating it cannot affect the sandbox. */
  snapshot(): MockCommerceState {
    return cloneState(this.#state);
  }

  /** Deterministic sealed JSON for the isolated mock profile file. Never a player save format. */
  serialize(): string {
    return encodeMockProfile(this.#state);
  }

  getOrder(orderId: string): MockOrder | null {
    if (!isIdentifier(orderId)) return null;
    const order = lookup(this.#state.orders, orderId);
    return order ? cloneOrder(order) : null;
  }

  listOrders(): MockOrder[] {
    const out: MockOrder[] = [];
    for (const id of this.#state.orderOrder) {
      const order = lookup(this.#state.orders, id);
      if (order) out.push(cloneOrder(order));
    }
    return out;
  }

  pendingOrders(): MockOrder[] {
    return this.listOrders().filter((order) => order.status === 'pending');
  }

  getGrant(opId: string): MockGrantRecord | null {
    if (!isIdentifier(opId)) return null;
    const grant = lookup(this.#state.grants, opId);
    return grant ? cloneGrant(grant) : null;
  }

  auditLog(): MockAuditEntry[] {
    return this.#state.audit.map((entry) => ({ ...entry }));
  }

  transactionHistory(): MockTransactionRecord[] {
    return this.#state.transactions.map((entry) => ({ ...entry }));
  }

  /** Place a mock order in sandbox play money. Pending order idempotency is keyed by orderId + sku + quantity. */
  createOrder(request: MockCreateOrderRequest): MockCommerceResult {
    if (!isPlainRecord(request)) return { ok: false, reason: 'invalid-request' };
    const at = request.at;
    const sku = request.sku;
    const quantityRaw = request.quantity === undefined ? 1 : request.quantity;
    if (!isNonNegSafeInt(at)) return { ok: false, reason: 'invalid-request' };
    if (typeof sku !== 'string' || sku.length === 0 || sku.length > MOCK_COMMERCE_LIMITS.maxIdentifierLength) return { ok: false, reason: 'invalid-request' };
    if (!isSafeInt(quantityRaw) || quantityRaw < 1 || quantityRaw > MOCK_COMMERCE_LIMITS.maxQuantityPerOrder) return { ok: false, reason: 'invalid-request' };
    const quantity = quantityRaw;
    let orderId = request.orderId;
    if (orderId !== undefined && !isIdentifier(orderId)) return { ok: false, reason: 'invalid-request' };
    const state = this.#state;
    const fingerprint = makeOrderFingerprint(sku, quantity);
    if (typeof orderId === 'string') {
      const existing = lookup(state.orders, orderId);
      if (existing) {
        if (existing.requestFingerprint !== fingerprint) return { ok: false, reason: 'conflict' };
        return { ok: true, replayed: true, order: cloneOrder(existing) };
      }
    }
    const item = MOCK_CATALOG_BY_SKU.get(sku);
    if (!item) return { ok: false, reason: 'unknown-item' };
    if (state.orderOrder.length >= MOCK_COMMERCE_LIMITS.maxOrders) return { ok: false, reason: 'capacity-exceeded' };
    const total = item.sandboxPrice * quantity;
    if (!Number.isSafeInteger(total) || state.sandboxBalance < total) return { ok: false, reason: 'insufficient-sandbox-funds' };
    let nextOrderNonce = state.nextOrderNonce;
    if (orderId === undefined) {
      let nonce = nextOrderNonce;
      let candidateId = 'mock-order-' + nonce;
      while (lookup(state.orders, candidateId)) {
        nonce += 1;
        candidateId = 'mock-order-' + nonce;
        if (!Number.isSafeInteger(nonce)) return { ok: false, reason: 'capacity-exceeded' };
      }
      if (!Number.isSafeInteger(nonce + 1)) return { ok: false, reason: 'capacity-exceeded' };
      orderId = candidateId;
      nextOrderNonce = nonce + 1;
    }
    const seq = state.nextSeq + 1;
    const order: MockOrder = {
      orderId,
      mockProfileId: state.mockProfileId,
      sku: item.sku,
      label: item.label,
      mockOnly: true,
      currency: MOCK_CURRENCY,
      unitPrice: item.sandboxPrice,
      quantity,
      total,
      status: 'pending',
      createdAt: at,
      updatedAt: at,
      createdSeq: seq,
      requestFingerprint: fingerprint,
    };
    const sandboxBalance = state.sandboxBalance - total;
    const transaction: MockTransactionRecord = {
      seq, at, kind: 'order-created', orderId, opId: orderId, sandboxDelta: -total, mockEntitlementDelta: 0, sandboxBalanceAfter: sandboxBalance, mockOnly: true,
    };
    const audit: MockAuditEntry = {
      seq, at, action: 'order-created', actor: 'sandbox-customer', orderId, opId: orderId, fromStatus: null, toStatus: 'pending', mockOnly: true,
    };
    const nextState: MockCommerceState = {
      ...state,
      sandboxBalance,
      nextSeq: seq,
      nextOrderNonce,
      orders: { ...state.orders, [orderId]: order },
      orderOrder: [...state.orderOrder, orderId],
      transactions: nextLog(state.transactions, transaction, MOCK_COMMERCE_LIMITS.maxTransactionHistory),
      audit: nextLog(state.audit, audit, MOCK_COMMERCE_LIMITS.maxAuditEntries),
    };
    if (!this.#tryCommit(nextState)) return { ok: false, reason: 'storage' };
    return { ok: true, replayed: false, order: cloneOrder(order) };
  }

  /** GM: pending -> approved. Requires the injected authorizer. Idempotent by opId. */
  approveOrder(request: MockGmOperationRequest): MockCommerceResult {
    const gate = this.#gateGm('approve', request);
    if (!gate.ok) return { ok: false, reason: gate.reason };
    const { orderId, opId, at } = gate;
    const prior = this.#priorOrConflict('approve', orderId, opId);
    if (prior) return prior;
    const state = this.#state;
    const order = lookup(state.orders, orderId);
    if (!order) return { ok: false, reason: 'unknown-order' };
    if (order.status !== 'pending') return { ok: false, reason: 'invalid-transition' };
    if (at < order.updatedAt) return { ok: false, reason: 'invalid-request' };
    const seq = state.nextSeq + 1;
    const nextOrder: MockOrder = { ...order, status: 'approved', updatedAt: at, approval: { opId, at, seq } };
    const transaction: MockTransactionRecord = {
      seq, at, kind: 'order-approved', orderId, opId, sandboxDelta: 0, mockEntitlementDelta: 0, sandboxBalanceAfter: state.sandboxBalance, mockOnly: true,
    };
    const audit: MockAuditEntry = {
      seq, at, action: 'order-approved', actor: 'gm', orderId, opId, fromStatus: 'pending', toStatus: 'approved', mockOnly: true,
    };
    const nextState: MockCommerceState = {
      ...state,
      nextSeq: seq,
      orders: { ...state.orders, [orderId]: nextOrder },
      transactions: nextLog(state.transactions, transaction, MOCK_COMMERCE_LIMITS.maxTransactionHistory),
      audit: nextLog(state.audit, audit, MOCK_COMMERCE_LIMITS.maxAuditEntries),
    };
    if (!this.#tryCommit(nextState)) return { ok: false, reason: 'storage' };
    return { ok: true, replayed: false, order: cloneOrder(nextOrder) };
  }

  /** GM: pending -> rejected, releasing the reserved sandbox play money. Idempotent by opId. */
  rejectOrder(request: MockGmOperationRequest): MockCommerceResult {
    const gate = this.#gateGm('reject', request);
    if (!gate.ok) return { ok: false, reason: gate.reason };
    const { orderId, opId, at } = gate;
    const prior = this.#priorOrConflict('reject', orderId, opId);
    if (prior) return prior;
    const state = this.#state;
    const order = lookup(state.orders, orderId);
    if (!order) return { ok: false, reason: 'unknown-order' };
    if (order.status !== 'pending') return { ok: false, reason: 'invalid-transition' };
    if (at < order.updatedAt) return { ok: false, reason: 'invalid-request' };
    const sandboxBalance = state.sandboxBalance + order.total;
    if (!Number.isSafeInteger(sandboxBalance) || sandboxBalance > MOCK_GENESIS_SANDBOX_BALANCE) return { ok: false, reason: 'invalid-state' };
    const seq = state.nextSeq + 1;
    const nextOrder: MockOrder = { ...order, status: 'rejected', updatedAt: at, rejection: { opId, at, seq } };
    const transaction: MockTransactionRecord = {
      seq, at, kind: 'order-rejected', orderId, opId, sandboxDelta: order.total, mockEntitlementDelta: 0, sandboxBalanceAfter: sandboxBalance, mockOnly: true,
    };
    const audit: MockAuditEntry = {
      seq, at, action: 'order-rejected', actor: 'gm', orderId, opId, fromStatus: 'pending', toStatus: 'rejected', mockOnly: true,
    };
    const nextState: MockCommerceState = {
      ...state,
      sandboxBalance,
      nextSeq: seq,
      orders: { ...state.orders, [orderId]: nextOrder },
      transactions: nextLog(state.transactions, transaction, MOCK_COMMERCE_LIMITS.maxTransactionHistory),
      audit: nextLog(state.audit, audit, MOCK_COMMERCE_LIMITS.maxAuditEntries),
    };
    if (!this.#tryCommit(nextState)) return { ok: false, reason: 'storage' };
    return { ok: true, replayed: false, order: cloneOrder(nextOrder) };
  }

  /** GM: approved -> granted, issuing mock entitlements into the isolated ledger. Idempotent by opId. */
  grantOrder(request: MockGmOperationRequest): MockCommerceResult {
    const gate = this.#gateGm('grant', request);
    if (!gate.ok) return { ok: false, reason: gate.reason };
    const { orderId, opId, at } = gate;
    const prior = this.#priorOrConflict('grant', orderId, opId);
    if (prior) return prior;
    const state = this.#state;
    const order = lookup(state.orders, orderId);
    if (!order) return { ok: false, reason: 'unknown-order' };
    if (order.status === 'granted') return { ok: false, reason: 'already-granted' };
    if (order.status === 'refunded') return { ok: false, reason: 'already-refunded' };
    if (order.status !== 'approved' || !order.approval) return { ok: false, reason: 'invalid-transition' };
    if (at < order.updatedAt) return { ok: false, reason: 'invalid-request' };
    if (Object.keys(state.grants).length >= MOCK_COMMERCE_LIMITS.maxGrants) return { ok: false, reason: 'capacity-exceeded' };
    const item = MOCK_CATALOG_BY_SKU.get(order.sku);
    if (!item) return { ok: false, reason: 'invalid-state' };
    const quantity = order.quantity * item.grant.quantityPerUnit;
    if (!Number.isSafeInteger(quantity) || quantity < 1) return { ok: false, reason: 'invalid-state' };
    const current = lookup(state.mockInventory, item.grant.entitlementKey) ?? 0;
    const nextQuantity = current + quantity;
    if (!Number.isSafeInteger(nextQuantity)) return { ok: false, reason: 'capacity-exceeded' };
    const seq = state.nextSeq + 1;
    const grantId = 'mock-grant-' + seq;
    const nextOrder: MockOrder = { ...order, status: 'granted', updatedAt: at, grant: { opId, grantId, at, seq } };
    const grant: MockGrantRecord = {
      opId, grantId, orderId, mockProfileId: state.mockProfileId,
      entitlementKey: item.grant.entitlementKey, entitlementLabel: item.grant.entitlementLabel,
      quantity, mockOnly: true, status: 'active', issuedAt: at, issuedSeq: seq,
    };
    const transaction: MockTransactionRecord = {
      seq, at, kind: 'order-granted', orderId, opId, sandboxDelta: 0, mockEntitlementDelta: quantity,
      entitlementKey: grant.entitlementKey, sandboxBalanceAfter: state.sandboxBalance, mockOnly: true,
    };
    const audit: MockAuditEntry = {
      seq, at, action: 'order-granted', actor: 'gm', orderId, opId, fromStatus: 'approved', toStatus: 'granted', mockOnly: true,
    };
    const nextState: MockCommerceState = {
      ...state,
      nextSeq: seq,
      orders: { ...state.orders, [orderId]: nextOrder },
      grants: { ...state.grants, [opId]: grant },
      mockInventory: { ...state.mockInventory, [grant.entitlementKey]: nextQuantity },
      transactions: nextLog(state.transactions, transaction, MOCK_COMMERCE_LIMITS.maxTransactionHistory),
      audit: nextLog(state.audit, audit, MOCK_COMMERCE_LIMITS.maxAuditEntries),
    };
    if (!this.#tryCommit(nextState)) return { ok: false, reason: 'storage' };
    return { ok: true, replayed: false, order: cloneOrder(nextOrder) };
  }

  /** GM: granted -> refunded. Full mock refund only: returns sandbox play money and revokes the mock grant. */
  refundOrder(request: MockGmOperationRequest): MockCommerceResult {
    const gate = this.#gateGm('refund', request);
    if (!gate.ok) return { ok: false, reason: gate.reason };
    const { orderId, opId, at } = gate;
    const prior = this.#priorOrConflict('refund', orderId, opId);
    if (prior) return prior;
    const state = this.#state;
    const order = lookup(state.orders, orderId);
    if (!order) return { ok: false, reason: 'unknown-order' };
    if (order.status === 'refunded') return { ok: false, reason: 'already-refunded' };
    if (order.status !== 'granted' || !order.grant) return { ok: false, reason: 'invalid-transition' };
    if (at < order.updatedAt) return { ok: false, reason: 'invalid-request' };
    const grant = lookup(state.grants, order.grant.opId);
    if (!grant || grant.status !== 'active') return { ok: false, reason: 'invalid-state' };
    const held = lookup(state.mockInventory, grant.entitlementKey) ?? 0;
    if (held < grant.quantity) return { ok: false, reason: 'invalid-state' };
    const remaining = held - grant.quantity;
    const nextInventory: Record<string, number> = { ...state.mockInventory };
    if (remaining === 0) delete nextInventory[grant.entitlementKey];
    else nextInventory[grant.entitlementKey] = remaining;
    const sandboxBalance = state.sandboxBalance + order.total;
    if (!Number.isSafeInteger(sandboxBalance) || sandboxBalance > MOCK_GENESIS_SANDBOX_BALANCE) return { ok: false, reason: 'invalid-state' };
    const seq = state.nextSeq + 1;
    const nextOrder: MockOrder = { ...order, status: 'refunded', updatedAt: at, refund: { opId, grantOpId: grant.opId, at, seq } };
    const nextGrant: MockGrantRecord = { ...grant, status: 'revoked', revokedAt: at, revokedSeq: seq, refundOpId: opId };
    const transaction: MockTransactionRecord = {
      seq, at, kind: 'order-refunded', orderId, opId, sandboxDelta: order.total, mockEntitlementDelta: -grant.quantity,
      entitlementKey: grant.entitlementKey, sandboxBalanceAfter: sandboxBalance, mockOnly: true,
    };
    const audit: MockAuditEntry = {
      seq, at, action: 'order-refunded', actor: 'gm', orderId, opId, fromStatus: 'granted', toStatus: 'refunded', mockOnly: true,
    };
    const nextState: MockCommerceState = {
      ...state,
      sandboxBalance,
      nextSeq: seq,
      orders: { ...state.orders, [orderId]: nextOrder },
      grants: { ...state.grants, [grant.opId]: nextGrant },
      mockInventory: nextInventory,
      transactions: nextLog(state.transactions, transaction, MOCK_COMMERCE_LIMITS.maxTransactionHistory),
      audit: nextLog(state.audit, audit, MOCK_COMMERCE_LIMITS.maxAuditEntries),
    };
    if (!this.#tryCommit(nextState)) return { ok: false, reason: 'storage' };
    return { ok: true, replayed: false, order: cloneOrder(nextOrder) };
  }

  #gateGm(action: MockGmAction, raw: unknown): { ok: true; orderId: string; opId: string; at: number } | { ok: false; reason: 'unauthorized' | 'invalid-request' } {
    if (!GM_ACTIONS.includes(action)) return { ok: false, reason: 'unauthorized' };
    const record = isPlainRecord(raw) ? raw : {};
    const probeOrderId = typeof record.orderId === 'string' ? record.orderId : '';
    const probeOpId = typeof record.opId === 'string' ? record.opId : '';
    const token = typeof record.gmToken === 'string' ? record.gmToken : undefined;
    let authorized = false;
    try {
      authorized = this.#gmAuthorize({ action, orderId: probeOrderId, opId: probeOpId, mockProfileId: this.#state.mockProfileId, token }) === true;
    } catch {
      authorized = false;
    }
    if (!authorized) return { ok: false, reason: 'unauthorized' };
    if (!isPlainRecord(raw)) return { ok: false, reason: 'invalid-request' };
    const orderId = raw.orderId;
    const opId = raw.opId;
    const at = raw.at;
    if (!isIdentifier(orderId) || !isIdentifier(opId) || !isNonNegSafeInt(at)) return { ok: false, reason: 'invalid-request' };
    return { ok: true, orderId, opId, at };
  }

  #priorOrConflict(action: MockGmAction, orderId: string, opId: string): MockCommerceResult | null {
    const prior = findPriorGmOperation(this.#state, opId);
    if (!prior) return null;
    if (prior.action !== action || prior.orderId !== orderId) return { ok: false, reason: 'conflict' };
    const existing = lookup(this.#state.orders, prior.orderId);
    if (!existing) return { ok: false, reason: 'invalid-state' };
    return { ok: true, replayed: true, order: cloneOrder(existing) };
  }

  /** Commit comes before visibility: only a durably acknowledged candidate replaces in-memory state. */
  #tryCommit(candidate: MockCommerceState): boolean {
    if (!this.#commit) {
      this.#state = candidate;
      return true;
    }
    let ack: MockCommerceAck | void;
    try {
      ack = this.#commit(cloneState(candidate));
    } catch {
      return false;
    }
    if (ack === undefined || (isPlainRecord(ack) && ack.ok === true)) {
      this.#state = candidate;
      return true;
    }
    return false;
  }
}

/** Create a fresh isolated mock-commerce sandbox. Fails closed unless the explicit dev activation is valid. */
export function createMockCommerce(options: MockCommerceOptions): MockCommerceSandbox {
  return MockCommerceSandbox.create(options);
}

/** Reload a sealed isolated mock profile, rejecting malformed, tampered or mismatched-profile input. */
export function reloadMockCommerce(raw: unknown, options: MockCommerceOptions): MockReloadResult {
  return MockCommerceSandbox.reload(raw, options);
}
