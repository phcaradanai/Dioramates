/**
 * R10 / BL-0024 internal Mock Commerce and GM sandbox tests.
 * Test-only fixtures; all tokens here are fake ephemeral strings and never used by shipping code.
 */
import { afterAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  MOCK_CATALOG,
  MOCK_COMMERCE_LIMITS,
  MOCK_COMMERCE_SCHEMA_VERSION,
  MOCK_COMMERCE_STATE_KIND,
  MOCK_CURRENCY,
  MOCK_DEV_CONTEXT,
  MOCK_GENESIS_SANDBOX_BALANCE,
  MOCK_PROFILE_FORMAT,
  MockCommerceActivationError,
  computeMockStateSeal,
  createMockCommerce,
  createMockGmTokenAuthorizer,
  findMockCatalogItem,
  mockCommerceActivationIssues,
  reloadMockCommerce,
  type MockCommerceActivation,
  type MockCommerceCommitHook,
  type MockCommerceOptions,
  type MockCommerceResult,
  type MockCommerceSandbox,
  type MockCommerceState,
  type MockGmAuthorizationContext,
  type MockGmAuthorizer,
  type MockProfileEnvelope,
} from '../src/core/mockCommerce.ts';
import { newSave, parseSave } from '../src/core/economy.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CORE_PATH = path.join(ROOT, 'src', 'core', 'mockCommerce.ts');
const CLI_PATH = path.join(ROOT, 'tools', 'mock-commerce', 'cli.ts');
const CORE_SOURCE = fs.readFileSync(CORE_PATH, 'utf8');
const CLI_SOURCE = fs.readFileSync(CLI_PATH, 'utf8');
const ACTIVATION_TOKEN = 'test-only-ephemeral-activation-7f3a9c2e';
const GM_TOKEN = 'gm-ephemeral-dev-token-injected-for-tests-41';
const GM_TOKEN_ENV = 'DIORAMATES_MOCK_GM_TOKEN';
const PROFILE_ID = 'mock-dev-r10-test';
const T = 1_760_000_000_000;
const SEED = MOCK_CATALOG[0];
const BRIDGE = MOCK_CATALOG[1];
const CRATE = MOCK_CATALOG[2];
const tempDirs: string[] = [];

afterAll(() => {
  for (const dir of tempDirs) fs.rmSync(dir, { recursive: true, force: true });
});

function activation(overrides: Record<string, unknown> = {}): MockCommerceActivation {
  return {
    devOnly: true,
    context: MOCK_DEV_CONTEXT,
    environment: 'test',
    activationToken: ACTIVATION_TOKEN,
    mockProfileId: PROFILE_ID,
    ...overrides,
  } as MockCommerceActivation;
}

function make(extra: Partial<MockCommerceOptions> = {}): MockCommerceSandbox {
  return createMockCommerce({ activation: activation(), gmAuthorize: createMockGmTokenAuthorizer(GM_TOKEN), ...extra });
}

function gm(orderId: string, opId: string, at: number, gmToken: string | undefined = GM_TOKEN) {
  return { orderId, opId, at, gmToken };
}

function reloadOptions(overrides: Partial<MockCommerceOptions> = {}): MockCommerceOptions {
  return { activation: activation(), gmAuthorize: createMockGmTokenAuthorizer(GM_TOKEN), ...overrides };
}

function sealedEnvelope(state: unknown): MockProfileEnvelope {
  return {
    format: MOCK_PROFILE_FORMAT,
    schemaVersion: MOCK_COMMERCE_SCHEMA_VERSION,
    mockOnly: true,
    state: state as MockCommerceState,
    seal: computeMockStateSeal(state),
  };
}

/** Reload a mutated, re-sealed state to exercise deep shape validation beyond the unkeyed seal. */
function reloadState(state: unknown, overrides: Partial<MockCommerceOptions> = {}) {
  return reloadMockCommerce(sealedEnvelope(state), reloadOptions(overrides));
}

function createdOrder(sandbox: MockCommerceSandbox, orderId: string, sku: string, quantity: number, at: number): MockCommerceResult {
  const result = sandbox.createOrder({ orderId, sku, quantity, at });
  if (!result.ok) throw new Error('test setup order failed: ' + result.reason);
  return result;
}

function makeGranted(sandbox: MockCommerceSandbox, orderId: string, sku: string, quantity: number, at: number, prefix: string): void {
  createdOrder(sandbox, orderId, sku, quantity, at);
  const approved = sandbox.approveOrder(gm(orderId, prefix + '-approve', at + 1));
  if (!approved.ok) throw new Error('test setup approve failed: ' + approved.reason);
  const granted = sandbox.grantOrder(gm(orderId, prefix + '-grant', at + 2));
  if (!granted.ok) throw new Error('test setup grant failed: ' + granted.reason);
}

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

function runCli(args: readonly string[], env: Record<string, string | undefined> = {}) {
  const merged: Record<string, string | undefined> = { ...process.env };
  delete merged[GM_TOKEN_ENV];
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined) delete merged[key];
    else merged[key] = value;
  }
  return spawnSync(process.execPath, [CLI_PATH, ...args], { cwd: ROOT, encoding: 'utf8', env: merged as NodeJS.ProcessEnv });
}

describe('R10 mock commerce activation and isolation', () => {
  it('fails closed unless a clearly development/test-only activation is explicitly supplied', () => {
    expect(mockCommerceActivationIssues(activation())).toEqual([]);
    expect(() => createMockCommerce({} as MockCommerceOptions)).toThrow(MockCommerceActivationError);
    expect(() => createMockCommerce(undefined as unknown as MockCommerceOptions)).toThrow(MockCommerceActivationError);

    const rejected: Array<[string, Record<string, unknown>]> = [
      ['devOnly false', { devOnly: false }],
      ['production context', { context: 'production' }],
      ['blank context', { context: '' }],
      ['production environment', { environment: 'production' }],
      ['staging environment', { environment: 'staging' }],
      ['missing environment', { environment: undefined }],
      ['empty activation token', { activationToken: '' }],
      ['short activation token', { activationToken: 'abc123xyz' }],
      ['low-entropy activation token', { activationToken: 'aaaaaaaaaaaaaaaaaaaaaaaa' }],
      ['whitespace activation token', { activationToken: 'has whitespace in this token value' }],
      ['real-looking profile id', { mockProfileId: 'player-save' }],
      ['staging profile id', { mockProfileId: 'prod-dev-main' }],
      ['too-short mock profile id', { mockProfileId: 'mock-dev-a' }],
      ['unexpected activation field', { production: true }],
    ];
    for (const [name, overrides] of rejected) {
      const bad = activation(overrides);
      const issues = mockCommerceActivationIssues(bad);
      expect(issues.length, name).toBeGreaterThan(0);
      let thrown: unknown;
      try { createMockCommerce({ activation: bad, gmAuthorize: createMockGmTokenAuthorizer(GM_TOKEN) }); } catch (error) { thrown = error; }
      expect(thrown, name).toBeInstanceOf(MockCommerceActivationError);
      expect((thrown as MockCommerceActivationError).code, name).toBe('MOCK_COMMERCE_INACTIVE');
      expect((thrown as MockCommerceActivationError).issues.length, name).toBeGreaterThan(0);
    }
    expect(() => reloadMockCommerce('{}', { activation: activation({ environment: 'production' }) })).toThrow(MockCommerceActivationError);
    expect(() => createMockCommerce({ activation: activation(), gmAuthorize: 'not-a-function' as unknown as MockGmAuthorizer })).toThrow(TypeError);
    expect(() => createMockCommerce({ activation: activation(), commit: 'not-a-function' as unknown as MockCommerceCommitHook })).toThrow(TypeError);
    expect(() => createMockGmTokenAuthorizer('')).toThrow();
    expect(() => createMockGmTokenAuthorizer('short')).toThrow();
    expect(() => createMockGmTokenAuthorizer('contains whitespace token')).toThrow();

    // No activation token, GM token or environment-derived secret is embedded in core or CLI source.
    for (const source of [CORE_SOURCE, CLI_SOURCE]) {
      expect(source).not.toContain(ACTIVATION_TOKEN);
      expect(source).not.toContain(GM_TOKEN);
      expect(source).not.toContain('gm-ephemeral-dev-token-injected-for-tests');
    }
    expect(CORE_SOURCE).not.toMatch(/process\.env|import\.meta\.env|randomBytes/);
  });

  it('exposes only frozen, clearly labelled mock items priced in sandbox-only play money', () => {
    expect(MOCK_CATALOG).toHaveLength(3);
    expect(Object.isFrozen(MOCK_CATALOG)).toBe(true);
    expect(Object.isFrozen(MOCK_COMMERCE_LIMITS)).toBe(true);
    const skus = new Set<string>();
    const keys = new Set<string>();
    for (const item of MOCK_CATALOG) {
      expect(Object.isFrozen(item)).toBe(true);
      expect(Object.isFrozen(item.grant)).toBe(true);
      expect(item.mockOnly).toBe(true);
      expect(item.currency).toBe(MOCK_CURRENCY);
      expect(item.currency).toBe('mock-sandbox-shells');
      expect(item.label.startsWith('MOCK ONLY - ')).toBe(true);
      expect(item.label).toContain('not a real product');
      expect(item.summary).toContain('Internal fixture');
      expect(item.summary).toContain('mock entitlement');
      expect(item.sku).toMatch(/^MOCK-SKU-[A-Z0-9-]+$/);
      expect(Number.isSafeInteger(item.sandboxPrice)).toBe(true);
      expect(item.sandboxPrice).toBeGreaterThan(0);
      expect(Number.isSafeInteger(item.grant.quantityPerUnit)).toBe(true);
      expect(item.grant.quantityPerUnit).toBeGreaterThanOrEqual(1);
      expect(item.grant.mockOnly).toBe(true);
      expect(item.grant.entitlementKey).toMatch(/^mock-entitlement\/[a-z0-9-]+$/);
      expect(item.grant.entitlementLabel).toContain('MOCK entitlement');
      skus.add(item.sku);
      keys.add(item.grant.entitlementKey);
    }
    expect(skus.size).toBe(MOCK_CATALOG.length);
    expect(keys.size).toBe(MOCK_CATALOG.length);
    expect(JSON.stringify(MOCK_CATALOG)).not.toMatch(/USD|EUR|GBP|THB|[$€£¥฿]/);
    expect(findMockCatalogItem(SEED.sku)).toBe(SEED);
    expect(findMockCatalogItem('MOCK-SKU-DOES-NOT-EXIST')).toBeUndefined();
    expect(findMockCatalogItem('__proto__')).toBeUndefined();
    expect(findMockCatalogItem('constructor')).toBeUndefined();
    const sandbox = make();
    expect(sandbox.getCatalog()).toBe(MOCK_CATALOG);
  });

  it('operates only on isolated mock state and never touches a player save', () => {
    const realSave = newSave(T);
    realSave.points = 4242;
    const realBefore = JSON.stringify(realSave);
    const sandbox = make();
    expect(sandbox.snapshot()).toEqual({
      schemaVersion: MOCK_COMMERCE_SCHEMA_VERSION,
      kind: MOCK_COMMERCE_STATE_KIND,
      mockOnly: true,
      mockProfileId: PROFILE_ID,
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
    });
    createdOrder(sandbox, 'order-iso-1', SEED.sku, 2, T);
    expect(sandbox.approveOrder(gm('order-iso-1', 'gm-iso-approve', T + 1)).ok).toBe(true);
    expect(sandbox.grantOrder(gm('order-iso-1', 'gm-iso-grant', T + 2)).ok).toBe(true);
    expect(sandbox.refundOrder(gm('order-iso-1', 'gm-iso-refund', T + 3)).ok).toBe(true);
    expect(JSON.stringify(realSave)).toBe(realBefore);
    const snapshot = sandbox.snapshot();
    expect(snapshot.kind).toBe(MOCK_COMMERCE_STATE_KIND);
    expect(snapshot.mockOnly).toBe(true);
    for (const key of ['version', 'points', 'gacha', 'collection', 'creatures', 'incubator', 'onboarding', 'receipts', 'settings']) {
      expect(Object.hasOwn(snapshot, key), key).toBe(false);
    }
    expect(parseSave(JSON.parse(sandbox.serialize()))).toBeNull();
    expect(parseSave(snapshot)).toBeNull();
    const realReload = reloadMockCommerce(JSON.stringify(realSave), reloadOptions());
    expect(realReload.ok).toBe(false);
    if (!realReload.ok) expect(realReload.reason).toBe('invalid-state');
    expect(sandbox.getOrder('__proto__')).toBeNull();
    expect(sandbox.getGrant('constructor')).toBeNull();

    // The pure core has zero imports and no Node/DOM/network/provider capability.
    expect(CORE_SOURCE).not.toMatch(/^\s*import\s/m);
    expect(CORE_SOURCE).not.toMatch(/\brequire\s*\(/);
    expect(CORE_SOURCE).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon/);
    expect(CORE_SOURCE).not.toMatch(/from\s+['"]node:|from\s+['"]three|from\s+['"]\.\.?\//);
    expect(CORE_SOURCE).not.toMatch(/https?:\/\//);
    expect(CORE_SOURCE).not.toMatch(/\b(?:stripe|paypal|paddle|lemonsqueezy|revenuecat|braintree|adyen|squareup)\b/i);
  });
});

describe('R10 mock commerce order lifecycle', () => {
  it('runs pending -> approved -> granted with atomic mock ledger and audit history', () => {
    const sandbox = make();
    const total = SEED.sandboxPrice * 2;
    const create = sandbox.createOrder({ orderId: 'order-life-1', sku: SEED.sku, quantity: 2, at: T });
    expect(create.ok).toBe(true);
    if (!create.ok) return;
    expect(create.replayed).toBe(false);
    expect(create.order).toMatchObject({
      orderId: 'order-life-1', mockProfileId: PROFILE_ID, sku: SEED.sku, label: SEED.label, mockOnly: true,
      currency: MOCK_CURRENCY, unitPrice: SEED.sandboxPrice, quantity: 2, total, status: 'pending', createdAt: T, updatedAt: T, createdSeq: 1,
    });
    expect(create.order.approval).toBeUndefined();
    expect(create.order.grant).toBeUndefined();
    const afterCreate = sandbox.snapshot();
    expect(afterCreate.sandboxBalance).toBe(MOCK_GENESIS_SANDBOX_BALANCE - total);
    expect(afterCreate.nextSeq).toBe(1);
    expect(afterCreate.orderOrder).toEqual(['order-life-1']);
    expect(afterCreate.audit).toEqual([{ seq: 1, at: T, action: 'order-created', actor: 'sandbox-customer', orderId: 'order-life-1', opId: 'order-life-1', fromStatus: null, toStatus: 'pending', mockOnly: true }]);
    expect(afterCreate.transactions).toEqual([{ seq: 1, at: T, kind: 'order-created', orderId: 'order-life-1', opId: 'order-life-1', sandboxDelta: -total, mockEntitlementDelta: 0, sandboxBalanceAfter: MOCK_GENESIS_SANDBOX_BALANCE - total, mockOnly: true }]);

    const approve = sandbox.approveOrder(gm('order-life-1', 'gm-approve-life', T + 10));
    expect(approve.ok).toBe(true);
    if (!approve.ok) return;
    expect(approve.replayed).toBe(false);
    expect(approve.order.status).toBe('approved');
    expect(approve.order.approval).toEqual({ opId: 'gm-approve-life', at: T + 10, seq: 2 });
    expect(approve.order.rejection).toBeUndefined();
    expect(approve.order.grant).toBeUndefined();
    const afterApprove = sandbox.snapshot();
    expect(afterApprove.sandboxBalance).toBe(MOCK_GENESIS_SANDBOX_BALANCE - total);
    expect(afterApprove.mockInventory).toEqual({});
    expect(afterApprove.grants).toEqual({});
    expect(afterApprove.audit[1]).toEqual({ seq: 2, at: T + 10, action: 'order-approved', actor: 'gm', orderId: 'order-life-1', opId: 'gm-approve-life', fromStatus: 'pending', toStatus: 'approved', mockOnly: true });
    expect(afterApprove.transactions[1]).toEqual({ seq: 2, at: T + 10, kind: 'order-approved', orderId: 'order-life-1', opId: 'gm-approve-life', sandboxDelta: 0, mockEntitlementDelta: 0, sandboxBalanceAfter: MOCK_GENESIS_SANDBOX_BALANCE - total, mockOnly: true });

    const grant = sandbox.grantOrder(gm('order-life-1', 'gm-grant-life', T + 20));
    expect(grant.ok).toBe(true);
    if (!grant.ok) return;
    expect(grant.replayed).toBe(false);
    expect(grant.order.status).toBe('granted');
    expect(grant.order.grant).toEqual({ opId: 'gm-grant-life', grantId: 'mock-grant-3', at: T + 20, seq: 3 });
    const afterGrant = sandbox.snapshot();
    expect(afterGrant.sandboxBalance).toBe(MOCK_GENESIS_SANDBOX_BALANCE - total);
    expect(afterGrant.nextSeq).toBe(3);
    expect(afterGrant.mockInventory).toEqual({ [SEED.grant.entitlementKey]: 2 });
    expect(afterGrant.grants['gm-grant-life']).toEqual({
      opId: 'gm-grant-life', grantId: 'mock-grant-3', orderId: 'order-life-1', mockProfileId: PROFILE_ID,
      entitlementKey: SEED.grant.entitlementKey, entitlementLabel: SEED.grant.entitlementLabel, quantity: 2,
      mockOnly: true, status: 'active', issuedAt: T + 20, issuedSeq: 3,
    });
    expect(sandbox.getGrant('gm-grant-life')).toEqual(afterGrant.grants['gm-grant-life']);
    expect(afterGrant.audit.map((entry) => entry.action)).toEqual(['order-created', 'order-approved', 'order-granted']);
    expect(afterGrant.transactions.map((entry) => entry.kind)).toEqual(['order-created', 'order-approved', 'order-granted']);
    expect(afterGrant.transactions[2]).toEqual({ seq: 3, at: T + 20, kind: 'order-granted', orderId: 'order-life-1', opId: 'gm-grant-life', sandboxDelta: 0, mockEntitlementDelta: 2, entitlementKey: SEED.grant.entitlementKey, sandboxBalanceAfter: MOCK_GENESIS_SANDBOX_BALANCE - total, mockOnly: true });
    expect(sandbox.auditLog()).toEqual(afterGrant.audit);
    expect(sandbox.transactionHistory()).toEqual(afterGrant.transactions);

    // Query results are clones: mutating them cannot alter sandbox state.
    const leaked = sandbox.getOrder('order-life-1');
    expect(leaked).not.toBeNull();
    if (leaked) leaked.status = 'refunded';
    const leakedAudit = sandbox.auditLog();
    leakedAudit[0].actor = 'gm';
    expect(sandbox.snapshot()).toEqual(afterGrant);
  });

  it('rejects only pending orders, releases reserved play money and blocks later transitions', () => {
    const sandbox = make();
    createdOrder(sandbox, 'order-reject-1', BRIDGE.sku, 3, T);
    const pending = sandbox.snapshot();
    expect(pending.sandboxBalance).toBe(MOCK_GENESIS_SANDBOX_BALANCE - 750);
    const rejected = sandbox.rejectOrder(gm('order-reject-1', 'gm-reject-1', T + 50));
    expect(rejected.ok).toBe(true);
    if (!rejected.ok) return;
    expect(rejected.order.status).toBe('rejected');
    expect(rejected.order.rejection).toEqual({ opId: 'gm-reject-1', at: T + 50, seq: 2 });
    const afterReject = sandbox.snapshot();
    expect(afterReject.sandboxBalance).toBe(MOCK_GENESIS_SANDBOX_BALANCE);
    expect(afterReject.mockInventory).toEqual({});
    expect(afterReject.grants).toEqual({});
    expect(afterReject.audit[1]).toEqual({ seq: 2, at: T + 50, action: 'order-rejected', actor: 'gm', orderId: 'order-reject-1', opId: 'gm-reject-1', fromStatus: 'pending', toStatus: 'rejected', mockOnly: true });
    expect(afterReject.transactions[1]).toEqual({ seq: 2, at: T + 50, kind: 'order-rejected', orderId: 'order-reject-1', opId: 'gm-reject-1', sandboxDelta: 750, mockEntitlementDelta: 0, sandboxBalanceAfter: MOCK_GENESIS_SANDBOX_BALANCE, mockOnly: true });
    for (const attempt of [
      sandbox.approveOrder(gm('order-reject-1', 'gm-approve-after-reject', T + 60)),
      sandbox.rejectOrder(gm('order-reject-1', 'gm-reject-again', T + 61)),
      sandbox.grantOrder(gm('order-reject-1', 'gm-grant-after-reject', T + 62)),
      sandbox.refundOrder(gm('order-reject-1', 'gm-refund-after-reject', T + 63)),
    ]) {
      expect(attempt).toEqual({ ok: false, reason: 'invalid-transition' });
      expect(sandbox.snapshot()).toEqual(afterReject);
    }

    // Approved orders cannot be rejected or approved twice; granted orders cannot be rejected.
    const second = make();
    createdOrder(second, 'order-approved-only', SEED.sku, 1, T);
    expect(second.approveOrder(gm('order-approved-only', 'gm-approve-only', T + 1)).ok).toBe(true);
    const approved = second.snapshot();
    for (const attempt of [
      second.approveOrder(gm('order-approved-only', 'gm-approve-twice', T + 2)),
      second.rejectOrder(gm('order-approved-only', 'gm-reject-approved', T + 3)),
    ]) {
      expect(attempt).toEqual({ ok: false, reason: 'invalid-transition' });
      expect(second.snapshot()).toEqual(approved);
    }
    expect(second.grantOrder(gm('order-approved-only', 'gm-grant-only', T + 4)).ok).toBe(true);
    const granted = second.snapshot();
    expect(second.rejectOrder(gm('order-approved-only', 'gm-reject-granted', T + 5))).toEqual({ ok: false, reason: 'invalid-transition' });
    expect(second.snapshot()).toEqual(granted);
  });
});

describe('R10 mock commerce idempotency and duplicate protection', () => {
  it('makes order creation idempotent by orderId and rejects conflicting reuse', () => {
    const sandbox = make();
    const first = createdOrder(sandbox, 'order-dup-1', SEED.sku, 1, T);
    const afterCreate = sandbox.snapshot();
    const replay = sandbox.createOrder({ orderId: 'order-dup-1', sku: SEED.sku, quantity: 1, at: T + 999 });
    expect(replay.ok).toBe(true);
    if (!replay.ok || !first.ok) return;
    expect(replay.replayed).toBe(true);
    expect(replay.order).toEqual(first.order);
    expect(sandbox.snapshot()).toEqual(afterCreate);
    expect(sandbox.createOrder({ orderId: 'order-dup-1', sku: SEED.sku, quantity: 2, at: T + 1000 })).toEqual({ ok: false, reason: 'conflict' });
    expect(sandbox.createOrder({ orderId: 'order-dup-1', sku: BRIDGE.sku, quantity: 1, at: T + 1000 })).toEqual({ ok: false, reason: 'conflict' });
    expect(sandbox.snapshot()).toEqual(afterCreate);

    expect(sandbox.approveOrder(gm('order-dup-1', 'gm-approve-dup', T + 10)).ok).toBe(true);
    const afterApprove = sandbox.snapshot();
    const replayAdvanced = sandbox.createOrder({ orderId: 'order-dup-1', sku: SEED.sku, quantity: 1, at: T + 2000 });
    expect(replayAdvanced.ok).toBe(true);
    if (replayAdvanced.ok) {
      expect(replayAdvanced.replayed).toBe(true);
      expect(replayAdvanced.order.status).toBe('approved');
    }
    expect(sandbox.snapshot()).toEqual(afterApprove);

    const auto = make();
    const a1 = auto.createOrder({ sku: SEED.sku, at: T });
    const a2 = auto.createOrder({ sku: SEED.sku, at: T + 1 });
    expect(a1.ok && a1.order.orderId).toBe('mock-order-1');
    expect(a2.ok && a2.order.orderId).toBe('mock-order-2');
    createdOrder(auto, 'mock-order-3', SEED.sku, 1, T + 2);
    const a4 = auto.createOrder({ sku: SEED.sku, at: T + 3 });
    const a5 = auto.createOrder({ sku: SEED.sku, at: T + 4 });
    expect(a4.ok && a4.order.orderId).toBe('mock-order-4');
    expect(a5.ok && a5.order.orderId).toBe('mock-order-5');
    expect(auto.snapshot().orderOrder).toEqual(['mock-order-1', 'mock-order-2', 'mock-order-3', 'mock-order-4', 'mock-order-5']);
    expect(auto.snapshot().nextOrderNonce).toBe(6);
  });

  it('makes approve/reject idempotent by opId and refuses opId reuse for different work', () => {
    const sandbox = make();
    createdOrder(sandbox, 'order-op-a', SEED.sku, 1, T);
    createdOrder(sandbox, 'order-op-b', BRIDGE.sku, 1, T + 1);
    const approved = sandbox.approveOrder(gm('order-op-a', 'gm-op-approve-a', T + 10));
    expect(approved.ok).toBe(true);
    if (approved.ok) expect(approved.replayed).toBe(false);
    const afterApprove = sandbox.snapshot();
    const approveReplay = sandbox.approveOrder(gm('order-op-a', 'gm-op-approve-a', T + 9999));
    expect(approveReplay.ok).toBe(true);
    if (approveReplay.ok && approved.ok) {
      expect(approveReplay.replayed).toBe(true);
      expect(approveReplay.order).toEqual(approved.order);
    }
    expect(sandbox.snapshot()).toEqual(afterApprove);
    for (const attempt of [
      sandbox.approveOrder(gm('order-op-b', 'gm-op-approve-a', T + 20)),
      sandbox.rejectOrder(gm('order-op-b', 'gm-op-approve-a', T + 21)),
      sandbox.grantOrder(gm('order-op-a', 'gm-op-approve-a', T + 22)),
      sandbox.refundOrder(gm('order-op-a', 'gm-op-approve-a', T + 23)),
    ]) {
      expect(attempt).toEqual({ ok: false, reason: 'conflict' });
      expect(sandbox.snapshot()).toEqual(afterApprove);
    }
    const rejected = sandbox.rejectOrder(gm('order-op-b', 'gm-op-reject-b', T + 30));
    expect(rejected.ok).toBe(true);
    if (rejected.ok) {
      expect(rejected.replayed).toBe(false);
      expect(rejected.order.status).toBe('rejected');
    }
    const afterReject = sandbox.snapshot();
    const rejectReplay = sandbox.rejectOrder(gm('order-op-b', 'gm-op-reject-b', T + 5000));
    expect(rejectReplay.ok).toBe(true);
    if (rejectReplay.ok && rejected.ok) {
      expect(rejectReplay.replayed).toBe(true);
      expect(rejectReplay.order).toEqual(rejected.order);
    }
    expect(sandbox.snapshot()).toEqual(afterReject);
    expect(sandbox.approveOrder(gm('order-op-b', 'gm-op-reject-b', T + 40))).toEqual({ ok: false, reason: 'conflict' });
    expect(sandbox.snapshot()).toEqual(afterReject);
    expect(sandbox.grantOrder(gm('order-op-a', 'gm-op-grant-a', T + 41)).ok).toBe(true);
    const afterGrant = sandbox.snapshot();
    expect(sandbox.refundOrder(gm('order-op-a', 'gm-op-reject-b', T + 42))).toEqual({ ok: false, reason: 'conflict' });
    expect(sandbox.snapshot()).toEqual(afterGrant);
  });

  it('makes grant idempotent by opId and blocks duplicate grants with fresh opIds', () => {
    const sandbox = make();
    const total = CRATE.sandboxPrice * 2;
    createdOrder(sandbox, 'order-grant-dup', CRATE.sku, 2, T);
    createdOrder(sandbox, 'order-grant-pending', SEED.sku, 1, T + 1);
    expect(sandbox.grantOrder(gm('order-grant-pending', 'gm-grant-pending', T + 2))).toEqual({ ok: false, reason: 'invalid-transition' });
    expect(sandbox.grantOrder(gm('order-missing', 'gm-grant-missing', T + 3))).toEqual({ ok: false, reason: 'unknown-order' });
    expect(sandbox.snapshot().nextSeq).toBe(2);
    expect(sandbox.approveOrder(gm('order-grant-dup', 'gm-approve-g', T + 10)).ok).toBe(true);
    const granted = sandbox.grantOrder(gm('order-grant-dup', 'gm-grant-g', T + 20));
    expect(granted.ok).toBe(true);
    if (granted.ok) {
      expect(granted.replayed).toBe(false);
      expect(granted.order.status).toBe('granted');
      expect(granted.order.grant).toEqual({ opId: 'gm-grant-g', grantId: 'mock-grant-4', at: T + 20, seq: 4 });
    }
    const afterGrant = sandbox.snapshot();
    expect(afterGrant.mockInventory).toEqual({ [CRATE.grant.entitlementKey]: 4 });
    expect(Object.keys(afterGrant.grants)).toEqual(['gm-grant-g']);
    expect(afterGrant.nextSeq).toBe(4);

    const replay = sandbox.grantOrder(gm('order-grant-dup', 'gm-grant-g', T + 9999));
    expect(replay.ok).toBe(true);
    if (replay.ok && granted.ok) {
      expect(replay.replayed).toBe(true);
      expect(replay.order).toEqual(granted.order);
    }
    expect(sandbox.snapshot()).toEqual(afterGrant);
    expect(sandbox.grantOrder(gm('order-grant-dup', 'gm-grant-g-second', T + 30))).toEqual({ ok: false, reason: 'already-granted' });
    expect(sandbox.snapshot()).toEqual(afterGrant);
    expect(sandbox.grantOrder(gm('order-grant-pending', 'gm-grant-g', T + 31))).toEqual({ ok: false, reason: 'conflict' });
    expect(sandbox.approveOrder(gm('order-grant-dup', 'gm-grant-g', T + 32))).toEqual({ ok: false, reason: 'conflict' });
    expect(sandbox.refundOrder(gm('order-grant-dup', 'gm-grant-g', T + 33))).toEqual({ ok: false, reason: 'conflict' });
    expect(sandbox.snapshot()).toEqual(afterGrant);
    expect(afterGrant.sandboxBalance).toBe(MOCK_GENESIS_SANDBOX_BALANCE - total - SEED.sandboxPrice);
    expect(total).toBe(800);
  });

  it('keeps order ids and GM op ids as separate, reload-consistent idempotency namespaces', () => {
    const first = make();
    createdOrder(first, 'order-alias-1', SEED.sku, 1, T);
    expect(first.approveOrder(gm('order-alias-1', 'order-alias-1', T + 1)).ok).toBe(true);
    expect(first.createOrder({ orderId: 'gm-alias-approve', sku: BRIDGE.sku, quantity: 1, at: T + 2 }).ok).toBe(true);
    expect(first.approveOrder(gm('gm-alias-approve', 'gm-alias-approve', T + 3)).ok).toBe(true);
    expect(first.grantOrder(gm('order-alias-1', 'gm-alias-grant', T + 4)).ok).toBe(true);
    const firstReload = reloadMockCommerce(first.serialize(), reloadOptions());
    expect(firstReload.ok).toBe(true);
    if (firstReload.ok) expect(firstReload.sandbox.snapshot()).toEqual(first.snapshot());

    const second = make();
    createdOrder(second, 'order-alias-2', SEED.sku, 1, T);
    expect(second.approveOrder(gm('order-alias-2', 'shared-gm-op', T + 1)).ok).toBe(true);
    expect(second.createOrder({ orderId: 'shared-gm-op', sku: BRIDGE.sku, quantity: 1, at: T + 2 }).ok).toBe(true);
    expect(second.approveOrder(gm('shared-gm-op', 'shared-gm-op-approve', T + 3)).ok).toBe(true);
    const secondReload = reloadMockCommerce(second.serialize(), reloadOptions());
    expect(secondReload.ok).toBe(true);
    if (secondReload.ok) expect(secondReload.sandbox.snapshot()).toEqual(second.snapshot());
  });
});

describe('R10 mock commerce reload, pending recovery and refunds', () => {
  it('recovers pending and approved orders across serialize/reload with idempotency intact', () => {
    const sandbox = make();
    createdOrder(sandbox, 'order-pending-reload', BRIDGE.sku, 2, T);
    createdOrder(sandbox, 'order-approved-reload', CRATE.sku, 1, T + 1);
    createdOrder(sandbox, 'order-rejected-later', SEED.sku, 1, T + 2);
    expect(sandbox.approveOrder(gm('order-approved-reload', 'gm-approve-pre', T + 10)).ok).toBe(true);
    const beforeReload = sandbox.snapshot();
    const serialized = sandbox.serialize();
    expect(typeof serialized).toBe('string');
    expect(serialized).not.toContain(ACTIVATION_TOKEN);
    expect(serialized).not.toContain(GM_TOKEN);
    expect(beforeReload.sandboxBalance).toBe(MOCK_GENESIS_SANDBOX_BALANCE - 500 - 400 - 120);

    const loaded = reloadMockCommerce(serialized, reloadOptions());
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    const restored = loaded.sandbox;
    expect(restored.snapshot()).toEqual(beforeReload);
    expect(restored.serialize()).toBe(serialized);
    expect(restored.pendingOrders().map((order) => order.orderId)).toEqual(['order-pending-reload', 'order-rejected-later']);
    expect(restored.getOrder('order-approved-reload')).toMatchObject({ status: 'approved', approval: { opId: 'gm-approve-pre', seq: 4 } });
    expect(restored.getOrder('order-approved-reload')?.grant).toBeUndefined();
    expect(restored.snapshot().grants).toEqual({});

    // Raw parsed envelope object is accepted as well as the serialized string.
    const parsedEnvelope = JSON.parse(serialized) as MockProfileEnvelope;
    const parsedBefore = JSON.stringify(parsedEnvelope);
    const fromObject = reloadMockCommerce(parsedEnvelope, reloadOptions());
    expect(fromObject.ok).toBe(true);
    if (fromObject.ok) expect(fromObject.sandbox.snapshot()).toEqual(beforeReload);
    expect(JSON.stringify(parsedEnvelope)).toBe(parsedBefore);

    // Duplicate create/retry still idempotent after reload; conflicting duplicate denied with zero change.
    const replayCreate = restored.createOrder({ orderId: 'order-pending-reload', sku: BRIDGE.sku, quantity: 2, at: T + 999 });
    expect(replayCreate.ok).toBe(true);
    if (replayCreate.ok) {
      expect(replayCreate.replayed).toBe(true);
      expect(replayCreate.order.status).toBe('pending');
    }
    expect(restored.snapshot()).toEqual(beforeReload);
    expect(restored.createOrder({ orderId: 'order-pending-reload', sku: BRIDGE.sku, quantity: 1, at: T + 1000 })).toEqual({ ok: false, reason: 'conflict' });
    expect(restored.snapshot()).toEqual(beforeReload);
    const replayApprove = restored.approveOrder(gm('order-approved-reload', 'gm-approve-pre', T + 1001));
    expect(replayApprove.ok).toBe(true);
    if (replayApprove.ok) expect(replayApprove.replayed).toBe(true);
    expect(restored.snapshot()).toEqual(beforeReload);

    // Pending/approved orders are still actionable with fresh GM operations after reload.
    expect(restored.approveOrder(gm('order-pending-reload', 'gm-approve-post', T + 20)).ok).toBe(true);
    expect(restored.grantOrder(gm('order-approved-reload', 'gm-grant-post-b', T + 21)).ok).toBe(true);
    expect(restored.grantOrder(gm('order-pending-reload', 'gm-grant-post-a', T + 22)).ok).toBe(true);
    expect(restored.rejectOrder(gm('order-rejected-later', 'gm-reject-post-c', T + 23)).ok).toBe(true);
    const afterRecovery = restored.snapshot();
    expect(afterRecovery.nextSeq).toBe(8);
    expect(afterRecovery.orders['order-pending-reload'].status).toBe('granted');
    expect(afterRecovery.orders['order-approved-reload'].status).toBe('granted');
    expect(afterRecovery.orders['order-rejected-later'].status).toBe('rejected');
    expect(afterRecovery.sandboxBalance).toBe(MOCK_GENESIS_SANDBOX_BALANCE - 500 - 400);
    expect(afterRecovery.mockInventory).toEqual({ [CRATE.grant.entitlementKey]: 2, [BRIDGE.grant.entitlementKey]: 2 });
    expect(afterRecovery.audit).toHaveLength(8);
    expect(afterRecovery.transactions).toHaveLength(8);
    const reloadedAgain = reloadMockCommerce(restored.serialize(), reloadOptions());
    expect(reloadedAgain.ok).toBe(true);
    if (reloadedAgain.ok) expect(reloadedAgain.sandbox.snapshot()).toEqual(afterRecovery);

    // A valid profile cannot be opened under another activated mock profile id.
    const wrongProfile = reloadMockCommerce(serialized, reloadOptions({ activation: activation({ mockProfileId: 'mock-dev-other-profile' }) }));
    expect(wrongProfile.ok).toBe(false);
    if (!wrongProfile.ok) {
      expect(wrongProfile.reason).toBe('profile-mismatch');
      expect(wrongProfile.issues.length).toBeGreaterThan(0);
    }
  });

  it('refunds a granted order exactly once, revoking its mock grant and restoring play money', () => {
    const sandbox = make();
    const total = CRATE.sandboxPrice * 2;
    createdOrder(sandbox, 'order-refund-1', CRATE.sku, 2, T);
    expect(sandbox.approveOrder(gm('order-refund-1', 'gm-a-r', T + 10)).ok).toBe(true);
    expect(sandbox.grantOrder(gm('order-refund-1', 'gm-g-r', T + 20)).ok).toBe(true);
    const granted = sandbox.snapshot();
    expect(granted.mockInventory).toEqual({ [CRATE.grant.entitlementKey]: 4 });
    expect(granted.sandboxBalance).toBe(MOCK_GENESIS_SANDBOX_BALANCE - total);

    const refunded = sandbox.refundOrder(gm('order-refund-1', 'gm-refund-1', T + 30));
    expect(refunded.ok).toBe(true);
    if (!refunded.ok) return;
    expect(refunded.replayed).toBe(false);
    expect(refunded.order.status).toBe('refunded');
    expect(refunded.order.refund).toEqual({ opId: 'gm-refund-1', grantOpId: 'gm-g-r', at: T + 30, seq: 4 });
    expect(refunded.order.grant).toEqual({ opId: 'gm-g-r', grantId: 'mock-grant-3', at: T + 20, seq: 3 });
    expect(refunded.order.approval).toEqual({ opId: 'gm-a-r', at: T + 10, seq: 2 });
    const afterRefund = sandbox.snapshot();
    expect(afterRefund.sandboxBalance).toBe(MOCK_GENESIS_SANDBOX_BALANCE);
    expect(afterRefund.mockInventory).toEqual({});
    expect(Object.hasOwn(afterRefund.mockInventory, CRATE.grant.entitlementKey)).toBe(false);
    expect(afterRefund.grants['gm-g-r']).toEqual({
      opId: 'gm-g-r', grantId: 'mock-grant-3', orderId: 'order-refund-1', mockProfileId: PROFILE_ID,
      entitlementKey: CRATE.grant.entitlementKey, entitlementLabel: CRATE.grant.entitlementLabel, quantity: 4,
      mockOnly: true, status: 'revoked', issuedAt: T + 20, issuedSeq: 3, revokedAt: T + 30, revokedSeq: 4, refundOpId: 'gm-refund-1',
    });
    expect(afterRefund.nextSeq).toBe(4);
    expect(afterRefund.audit.map((entry) => entry.action)).toEqual(['order-created', 'order-approved', 'order-granted', 'order-refunded']);
    expect(afterRefund.audit[3]).toEqual({ seq: 4, at: T + 30, action: 'order-refunded', actor: 'gm', orderId: 'order-refund-1', opId: 'gm-refund-1', fromStatus: 'granted', toStatus: 'refunded', mockOnly: true });
    expect(afterRefund.transactions[3]).toEqual({ seq: 4, at: T + 30, kind: 'order-refunded', orderId: 'order-refund-1', opId: 'gm-refund-1', sandboxDelta: total, mockEntitlementDelta: -4, entitlementKey: CRATE.grant.entitlementKey, sandboxBalanceAfter: MOCK_GENESIS_SANDBOX_BALANCE, mockOnly: true });

    // Idempotent refund retry, duplicate refund with fresh opId and all post-refund transitions are zero-change denials.
    const replayRefund = sandbox.refundOrder(gm('order-refund-1', 'gm-refund-1', T + 9999));
    expect(replayRefund.ok).toBe(true);
    if (replayRefund.ok) {
      expect(replayRefund.replayed).toBe(true);
      expect(replayRefund.order).toEqual(refunded.order);
    }
    expect(sandbox.snapshot()).toEqual(afterRefund);
    expect(sandbox.refundOrder(gm('order-refund-1', 'gm-refund-2', T + 40))).toEqual({ ok: false, reason: 'already-refunded' });
    expect(sandbox.snapshot()).toEqual(afterRefund);
    expect(sandbox.grantOrder(gm('order-refund-1', 'gm-grant-after-refund', T + 41))).toEqual({ ok: false, reason: 'already-refunded' });
    expect(sandbox.approveOrder(gm('order-refund-1', 'gm-approve-after-refund', T + 42))).toEqual({ ok: false, reason: 'invalid-transition' });
    expect(sandbox.rejectOrder(gm('order-refund-1', 'gm-reject-after-refund', T + 43))).toEqual({ ok: false, reason: 'invalid-transition' });
    expect(sandbox.grantOrder(gm('order-refund-1', 'gm-g-r', T + 44))).toEqual({ ok: true, replayed: true, order: afterRefund.orders['order-refund-1'] });
    expect(sandbox.snapshot()).toEqual(afterRefund);
    expect(sandbox.getGrant('gm-g-r')?.status).toBe('revoked');
    expect(sandbox.snapshot().mockInventory).toEqual({});

    const reloaded = reloadMockCommerce(sandbox.serialize(), reloadOptions());
    expect(reloaded.ok).toBe(true);
    if (reloaded.ok) expect(reloaded.sandbox.snapshot()).toEqual(afterRefund);
    const next = sandbox.createOrder({ orderId: 'order-after-refund', sku: SEED.sku, quantity: 1, at: T + 50 });
    expect(next.ok).toBe(true);
    expect(sandbox.snapshot().sandboxBalance).toBe(MOCK_GENESIS_SANDBOX_BALANCE - SEED.sandboxPrice);
  });

  it('allows full refunds only after a mock grant', () => {
    const sandbox = make();
    createdOrder(sandbox, 'order-refund-pending', SEED.sku, 1, T);
    let before = sandbox.snapshot();
    expect(sandbox.refundOrder(gm('order-refund-pending', 'gm-refund-pending', T + 1))).toEqual({ ok: false, reason: 'invalid-transition' });
    expect(sandbox.snapshot()).toEqual(before);
    expect(sandbox.approveOrder(gm('order-refund-pending', 'gm-approve-refund-pending', T + 2)).ok).toBe(true);
    before = sandbox.snapshot();
    expect(sandbox.refundOrder(gm('order-refund-pending', 'gm-refund-approved', T + 3))).toEqual({ ok: false, reason: 'invalid-transition' });
    expect(sandbox.snapshot()).toEqual(before);

    createdOrder(sandbox, 'order-refund-rejected', BRIDGE.sku, 1, T + 4);
    expect(sandbox.rejectOrder(gm('order-refund-rejected', 'gm-reject-refund-rejected', T + 5)).ok).toBe(true);
    before = sandbox.snapshot();
    expect(sandbox.refundOrder(gm('order-refund-rejected', 'gm-refund-rejected', T + 6))).toEqual({ ok: false, reason: 'invalid-transition' });
    expect(sandbox.refundOrder(gm('order-does-not-exist', 'gm-refund-missing', T + 7))).toEqual({ ok: false, reason: 'unknown-order' });
    expect(sandbox.snapshot()).toEqual(before);
  });
});

describe('R10 mock commerce GM authorization', () => {
  it('denies GM operations with zero state change when authorization is missing or tokens are wrong', () => {
    const noHook = createMockCommerce({ activation: activation() });
    createdOrder(noHook, 'order-no-hook', SEED.sku, 1, T);
    const noHookBefore = noHook.snapshot();
    for (const attempt of [
      noHook.approveOrder(gm('order-no-hook', 'gm-no-hook-approve', T + 1, GM_TOKEN)),
      noHook.rejectOrder(gm('order-no-hook', 'gm-no-hook-reject', T + 2, GM_TOKEN)),
      noHook.grantOrder(gm('order-no-hook', 'gm-no-hook-grant', T + 3, GM_TOKEN)),
      noHook.refundOrder(gm('order-no-hook', 'gm-no-hook-refund', T + 4, GM_TOKEN)),
    ]) {
      expect(attempt).toEqual({ ok: false, reason: 'unauthorized' });
      expect(noHook.snapshot()).toEqual(noHookBefore);
    }

    const sandbox = make();
    createdOrder(sandbox, 'order-auth-pending', SEED.sku, 1, T);
    createdOrder(sandbox, 'order-auth-approved', SEED.sku, 1, T + 1);
    expect(sandbox.approveOrder(gm('order-auth-approved', 'gm-auth-approved-approve', T + 10)).ok).toBe(true);
    createdOrder(sandbox, 'order-auth-granted', SEED.sku, 1, T + 2);
    expect(sandbox.approveOrder(gm('order-auth-granted', 'gm-auth-granted-approve', T + 10)).ok).toBe(true);
    expect(sandbox.grantOrder(gm('order-auth-granted', 'gm-auth-granted-grant', T + 20)).ok).toBe(true);
    createdOrder(sandbox, 'order-auth-rejected', SEED.sku, 1, T + 3);
    expect(sandbox.rejectOrder(gm('order-auth-rejected', 'gm-auth-rejected-reject', T + 10)).ok).toBe(true);
    const before = sandbox.snapshot();
    const wrongTokens: Array<string | undefined> = [GM_TOKEN + 'x', GM_TOKEN.slice(0, -1), GM_TOKEN.toUpperCase(), '', undefined, 'GM_TOKEN', 'not-the-token'];
    let attemptCounter = 0;
    for (const wrong of wrongTokens) {
      attemptCounter += 1;
      const attempts = [
        sandbox.approveOrder({ orderId: 'order-auth-pending', opId: 'gm-wrong-approve-' + attemptCounter, at: T + 100, gmToken: wrong }),
        sandbox.rejectOrder({ orderId: 'order-auth-pending', opId: 'gm-wrong-reject-' + attemptCounter, at: T + 100, gmToken: wrong }),
        sandbox.grantOrder({ orderId: 'order-auth-approved', opId: 'gm-wrong-grant-' + attemptCounter, at: T + 100, gmToken: wrong }),
        sandbox.refundOrder({ orderId: 'order-auth-granted', opId: 'gm-wrong-refund-' + attemptCounter, at: T + 100, gmToken: wrong }),
      ];
      for (const attempt of attempts) expect(attempt).toEqual({ ok: false, reason: 'unauthorized' });
      expect(sandbox.snapshot()).toEqual(before);
    }
    // An unauthorized attempt does not consume its opId or append audit/history; the correct token can use the same opId.
    const denied = sandbox.approveOrder({ orderId: 'order-auth-pending', opId: 'gm-auth-reused', at: T + 120, gmToken: 'wrong-token-value' });
    expect(denied).toEqual({ ok: false, reason: 'unauthorized' });
    expect(sandbox.snapshot()).toEqual(before);
    const allowed = sandbox.approveOrder({ orderId: 'order-auth-pending', opId: 'gm-auth-reused', at: T + 121, gmToken: GM_TOKEN });
    expect(allowed.ok).toBe(true);
    if (allowed.ok) {
      expect(allowed.replayed).toBe(false);
      expect(allowed.order.status).toBe('approved');
    }
    expect(sandbox.snapshot().nextSeq).toBe(before.nextSeq + 1);
    const serialized = sandbox.serialize();
    expect(serialized).not.toContain(GM_TOKEN);
    expect(serialized).not.toContain('wrong-token-value');
  });

  it('uses caller hooks fail-closed: non-boolean truthy, throwing and selective hooks deny with zero change', () => {
    const calls: MockGmAuthorizationContext[] = [];
    const selective: MockGmAuthorizer = (context) => {
      calls.push({ ...context });
      return context.token === 'hook-only-token-test' && context.action === 'approve';
    };
    const sandbox = createMockCommerce({ activation: activation(), gmAuthorize: selective });
    createdOrder(sandbox, 'order-hook-1', SEED.sku, 1, T);
    const before = sandbox.snapshot();
    expect(sandbox.rejectOrder({ orderId: 'order-hook-1', opId: 'hook-reject', at: T + 1, gmToken: 'hook-only-token-test' })).toEqual({ ok: false, reason: 'unauthorized' });
    expect(sandbox.grantOrder({ orderId: 'order-hook-1', opId: 'hook-grant', at: T + 2, gmToken: 'hook-only-token-test' })).toEqual({ ok: false, reason: 'unauthorized' });
    expect(sandbox.refundOrder({ orderId: 'order-hook-1', opId: 'hook-refund', at: T + 3, gmToken: 'hook-only-token-test' })).toEqual({ ok: false, reason: 'unauthorized' });
    expect(sandbox.approveOrder({ orderId: 'order-hook-1', opId: 'hook-approve-wrong', at: T + 4, gmToken: 'other-token' })).toEqual({ ok: false, reason: 'unauthorized' });
    expect(sandbox.snapshot()).toEqual(before);
    expect(calls).toHaveLength(4);
    expect(calls[0]).toEqual({ action: 'reject', orderId: 'order-hook-1', opId: 'hook-reject', mockProfileId: PROFILE_ID, token: 'hook-only-token-test' });
    expect(calls[3]).toEqual({ action: 'approve', orderId: 'order-hook-1', opId: 'hook-approve-wrong', mockProfileId: PROFILE_ID, token: 'other-token' });
    const approved = sandbox.approveOrder({ orderId: 'order-hook-1', opId: 'hook-approve-ok', at: T + 5, gmToken: 'hook-only-token-test' });
    expect(approved.ok).toBe(true);
    if (approved.ok) expect(approved.order.approval?.opId).toBe('hook-approve-ok');
    expect(calls).toHaveLength(5);

    const throwing = createMockCommerce({ activation: activation(), gmAuthorize: () => { throw new Error('simulated auth backend outage'); } });
    createdOrder(throwing, 'order-throw-1', SEED.sku, 1, T);
    const throwingBefore = throwing.snapshot();
    expect(throwing.approveOrder(gm('order-throw-1', 'gm-throw-approve', T + 1, GM_TOKEN))).toEqual({ ok: false, reason: 'unauthorized' });
    expect(throwing.snapshot()).toEqual(throwingBefore);

    const truthy = createMockCommerce({ activation: activation(), gmAuthorize: (() => 1) as unknown as MockGmAuthorizer });
    createdOrder(truthy, 'order-truthy-1', SEED.sku, 1, T);
    const truthyBefore = truthy.snapshot();
    expect(truthy.approveOrder(gm('order-truthy-1', 'gm-truthy-approve', T + 1, GM_TOKEN))).toEqual({ ok: false, reason: 'unauthorized' });
    expect(truthy.snapshot()).toEqual(truthyBefore);
    expect(throwing.approveOrder(null as never)).toEqual({ ok: false, reason: 'unauthorized' });
    expect(truthy.rejectOrder(undefined as never)).toEqual({ ok: false, reason: 'unauthorized' });
  });
});

describe('R10 mock commerce bounds', () => {
  it('bounds audit log and transaction history as rolling windows while keeping state reloadable', () => {
    const sandbox = make();
    for (let i = 0; i < 50; i += 1) {
      const base = T + i * 10;
      const orderId = 'order-bound-' + i;
      createdOrder(sandbox, orderId, SEED.sku, 1, base);
      expect(sandbox.approveOrder(gm(orderId, 'gm-bound-a-' + i, base + 1)).ok).toBe(true);
      expect(sandbox.grantOrder(gm(orderId, 'gm-bound-g-' + i, base + 2)).ok).toBe(true);
    }
    const at150 = sandbox.snapshot();
    expect(at150.nextSeq).toBe(150);
    expect(at150.audit).toHaveLength(MOCK_COMMERCE_LIMITS.maxAuditEntries);
    expect(at150.audit).toHaveLength(128);
    expect(at150.transactions).toHaveLength(MOCK_COMMERCE_LIMITS.maxTransactionHistory);
    expect(at150.transactions).toHaveLength(64);
    expect(at150.audit[0].seq).toBe(23);
    expect(at150.audit[at150.audit.length - 1].seq).toBe(150);
    expect(at150.transactions[0].seq).toBe(87);
    expect(at150.transactions[at150.transactions.length - 1].seq).toBe(150);
    expect(at150.audit[at150.audit.length - 1]).toMatchObject({ action: 'order-granted', orderId: 'order-bound-49', opId: 'gm-bound-g-49' });
    expect(at150.transactions[at150.transactions.length - 1]).toMatchObject({ kind: 'order-granted', orderId: 'order-bound-49', opId: 'gm-bound-g-49', sandboxDelta: 0, mockEntitlementDelta: 1 });
    for (let i = 1; i < at150.audit.length; i += 1) expect(at150.audit[i].seq).toBe(at150.audit[i - 1].seq + 1);
    for (let i = 1; i < at150.transactions.length; i += 1) expect(at150.transactions[i].seq).toBe(at150.transactions[i - 1].seq + 1);
    expect(at150.sandboxBalance).toBe(MOCK_GENESIS_SANDBOX_BALANCE - 50 * SEED.sandboxPrice);
    expect(at150.mockInventory).toEqual({ [SEED.grant.entitlementKey]: 50 });
    expect(Object.keys(at150.grants)).toHaveLength(50);
    expect(at150.orderOrder).toHaveLength(50);
    expect(reloadMockCommerce(sandbox.serialize(), reloadOptions()).ok).toBe(true);

    expect(sandbox.refundOrder(gm('order-bound-49', 'gm-bound-refund-last', T + 1000)).ok).toBe(true);
    const at151 = sandbox.snapshot();
    expect(at151.nextSeq).toBe(151);
    expect(at151.audit).toHaveLength(128);
    expect(at151.transactions).toHaveLength(64);
    expect(at151.audit[0].seq).toBe(24);
    expect(at151.transactions[0].seq).toBe(88);
    expect(at151.audit[127]).toMatchObject({ seq: 151, action: 'order-refunded', orderId: 'order-bound-49', opId: 'gm-bound-refund-last' });
    expect(at151.transactions[63]).toMatchObject({ seq: 151, kind: 'order-refunded', sandboxDelta: SEED.sandboxPrice, mockEntitlementDelta: -1, sandboxBalanceAfter: MOCK_GENESIS_SANDBOX_BALANCE - 49 * SEED.sandboxPrice });
    expect(at151.sandboxBalance).toBe(MOCK_GENESIS_SANDBOX_BALANCE - 49 * SEED.sandboxPrice);
    expect(at151.mockInventory).toEqual({ [SEED.grant.entitlementKey]: 49 });
    expect(at151.grants['gm-bound-g-49'].status).toBe('revoked');
    const reloaded = reloadMockCommerce(sandbox.serialize(), reloadOptions());
    expect(reloaded.ok).toBe(true);
    if (reloaded.ok) expect(reloaded.sandbox.snapshot()).toEqual(at151);
  });

  it('caps orders fail-closed, still replays existing ids at capacity and rejects insufficient play money', () => {
    const cap = MOCK_COMMERCE_LIMITS.maxOrders;
    expect(cap).toBe(128);
    const sandbox = make();
    for (let i = 0; i < cap; i += 1) createdOrder(sandbox, 'cap-' + i, SEED.sku, 1, T + i);
    const atCap = sandbox.snapshot();
    expect(atCap.orderOrder).toHaveLength(cap);
    expect(atCap.sandboxBalance).toBe(MOCK_GENESIS_SANDBOX_BALANCE - cap * SEED.sandboxPrice);
    expect(sandbox.createOrder({ orderId: 'cap-overflow', sku: SEED.sku, quantity: 1, at: T + 500 })).toEqual({ ok: false, reason: 'capacity-exceeded' });
    expect(sandbox.createOrder({ sku: SEED.sku, quantity: 1, at: T + 501 })).toEqual({ ok: false, reason: 'capacity-exceeded' });
    expect(sandbox.snapshot()).toEqual(atCap);
    const replay = sandbox.createOrder({ orderId: 'cap-0', sku: SEED.sku, quantity: 1, at: T + 999 });
    expect(replay.ok).toBe(true);
    if (replay.ok) {
      expect(replay.replayed).toBe(true);
      expect(replay.order.orderId).toBe('cap-0');
    }
    expect(sandbox.snapshot()).toEqual(atCap);
    expect(reloadMockCommerce(sandbox.serialize(), reloadOptions()).ok).toBe(true);

    const drain = make();
    for (let i = 0; i < 5; i += 1) createdOrder(drain, 'drain-' + i, CRATE.sku, 10, T + i);
    const drained = drain.snapshot();
    expect(drained.sandboxBalance).toBe(0);
    expect(drained.sandboxBalance).toBe(MOCK_GENESIS_SANDBOX_BALANCE - 5 * CRATE.sandboxPrice * 10);
    expect(drain.createOrder({ orderId: 'drain-overflow', sku: SEED.sku, quantity: 1, at: T + 50 })).toEqual({ ok: false, reason: 'insufficient-sandbox-funds' });
    expect(drain.snapshot()).toEqual(drained);
    expect(drain.rejectOrder(gm('drain-0', 'gm-drain-reject', T + 60)).ok).toBe(true);
    expect(drain.snapshot().sandboxBalance).toBe(CRATE.sandboxPrice * 10);
    const afterRelease = drain.createOrder({ orderId: 'after-drain', sku: SEED.sku, quantity: 1, at: T + 61 });
    expect(afterRelease.ok).toBe(true);
    expect(drain.snapshot().sandboxBalance).toBe(CRATE.sandboxPrice * 10 - SEED.sandboxPrice);
    expect(reloadMockCommerce(drain.serialize(), reloadOptions()).ok).toBe(true);
  });

  it('rejects malformed requests, out-of-range quantities and unknown ids without state change', () => {
    const sandbox = make();
    const initial = sandbox.snapshot();
    for (const badQuantity of [0, -1, 11, 1.5, Number.NaN, Number.POSITIVE_INFINITY, '2' as unknown as number]) {
      expect(sandbox.createOrder({ orderId: 'bad-qty', sku: SEED.sku, quantity: badQuantity, at: T })).toEqual({ ok: false, reason: 'invalid-request' });
    }
    for (const badAt of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, '1' as unknown as number]) {
      expect(sandbox.createOrder({ orderId: 'bad-at', sku: SEED.sku, quantity: 1, at: badAt })).toEqual({ ok: false, reason: 'invalid-request' });
    }
    for (const badId of ['__proto__', 'constructor', 'prototype', 'toString', 'hasOwnProperty', '__defineGetter__', '', 'has space', 'x'.repeat(97), 'dot/space', 123 as unknown as string]) {
      expect(sandbox.createOrder({ orderId: badId, sku: SEED.sku, quantity: 1, at: T })).toEqual({ ok: false, reason: 'invalid-request' });
    }
    for (const badSku of ['MOCK-SKU-UNKNOWN', '__proto__', 'constructor', 'prototype']) {
      expect(sandbox.createOrder({ orderId: 'bad-sku', sku: badSku, quantity: 1, at: T })).toEqual({ ok: false, reason: 'unknown-item' });
    }
    for (const badSku of ['', 'x'.repeat(97), 123 as unknown as string]) {
      expect(sandbox.createOrder({ orderId: 'bad-sku', sku: badSku, quantity: 1, at: T })).toEqual({ ok: false, reason: 'invalid-request' });
    }
    for (const badRequest of [null, undefined, 'order', 42, []]) {
      expect(sandbox.createOrder(badRequest as never)).toEqual({ ok: false, reason: 'invalid-request' });
    }
    for (const action of ['approveOrder', 'rejectOrder', 'grantOrder', 'refundOrder'] as const) {
      const call = sandbox[action].bind(sandbox);
      expect(call(gm('order-missing', 'gm-missing-' + action, T + 1))).toEqual({ ok: false, reason: 'unknown-order' });
      expect(call(gm('bad order id', 'gm-bad-id-' + action, T + 1))).toEqual({ ok: false, reason: 'invalid-request' });
      expect(call(gm('order-missing', '__proto__', T + 1))).toEqual({ ok: false, reason: 'invalid-request' });
      expect(call(gm('order-missing', 'gm-bad-time-' + action, -1))).toEqual({ ok: false, reason: 'invalid-request' });
      expect(call(gm('order-missing', 'gm-bad-time-float-' + action, 1.5))).toEqual({ ok: false, reason: 'invalid-request' });
      expect(call(null as never)).toEqual({ ok: false, reason: 'unauthorized' });
    }
    expect(sandbox.snapshot()).toEqual(initial);
    // A valid order still works after all denials, with the first sequence number intact.
    const valid = createdOrder(sandbox, 'order-valid-after-denials', SEED.sku, 10, T);
    if (valid.ok) {
      expect(valid.order.total).toBe(SEED.sandboxPrice * 10);
      expect(valid.order.createdSeq).toBe(1);
    }
    expect(sandbox.snapshot().nextSeq).toBe(1);
    expect(sandbox.snapshot().audit).toHaveLength(1);
    expect(sandbox.snapshot().transactions).toHaveLength(1);
  });
});

describe('R10 mock commerce tamper resistance and prototype safety', () => {
  it('rejects malformed, truncated, misleading or re-sealed-tampered serialized profiles without throwing', () => {
    const sandbox = make();
    createdOrder(sandbox, 'order-mal-1', SEED.sku, 1, T);
    const valid = sandbox.serialize();
    const parsed = JSON.parse(valid) as MockProfileEnvelope;
    const tamperedBalance = valid.replace(/"sandboxBalance":\d+/, '"sandboxBalance":99999');
    const tamperedStatus = valid.replace('"status":"pending"', '"status":"granted"');
    const tamperedSeal = valid.replace(/"seal":"fnv1a64:[0-9a-f]+"/, '"seal":"fnv1a64:0000000000000000"');
    expect(tamperedBalance).not.toBe(valid);
    expect(tamperedStatus).not.toBe(valid);
    expect(tamperedSeal).not.toBe(valid);
    const { seal: _omittedSeal, ...withoutSeal } = parsed;
    void _omittedSeal;
    const badInputs: unknown[] = [
      '{not json', '', 'null', '[]', '42', '{}', 'true', '"text"',
      tamperedBalance, tamperedStatus, tamperedSeal, valid.slice(0, valid.length - 12),
      { ...parsed, extra: true }, withoutSeal,
      undefined, null, 123, [], () => {}, Symbol('mock'),
    ];
    for (const input of badInputs) {
      let result: ReturnType<typeof reloadMockCommerce> | undefined;
      expect(() => { result = reloadMockCommerce(input, reloadOptions()); }).not.toThrow();
      expect(result?.ok).toBe(false);
      if (result && !result.ok) {
        expect(result.reason).toBe('invalid-state');
        expect(result.issues.length).toBeGreaterThan(0);
      }
    }
    const validReload = reloadMockCommerce(valid, reloadOptions());
    expect(validReload.ok).toBe(true);
    if (validReload.ok) expect(validReload.sandbox.snapshot()).toEqual(sandbox.snapshot());
  });

  it('rejects re-sealed structurally tampered states that violate lifecycle, ledger, inventory or window invariants', () => {
    const sandbox = make();
    makeGranted(sandbox, 'order-t-granted', CRATE.sku, 2, T, 'gm-t-g');
    createdOrder(sandbox, 'order-t-pending', BRIDGE.sku, 1, T + 100);
    createdOrder(sandbox, 'order-t-rejected', SEED.sku, 1, T + 200);
    expect(sandbox.rejectOrder(gm('order-t-rejected', 'gm-t-reject', T + 210)).ok).toBe(true);
    const base = sandbox.snapshot();
    expect(base.nextSeq).toBe(6);
    expect(base.sandboxBalance).toBe(MOCK_GENESIS_SANDBOX_BALANCE - CRATE.sandboxPrice * 2 - BRIDGE.sandboxPrice);
    expect(reloadState(JSON.parse(JSON.stringify(base))).ok).toBe(true);

    const clone = (): any => JSON.parse(JSON.stringify(base)) as any;
    const expectRejected = (name: string, mutate: (state: any) => void): void => {
      const state = clone();
      mutate(state);
      const result = reloadState(state);
      expect(result.ok, name).toBe(false);
      if (!result.ok) {
        expect(result.reason, name).toBe('invalid-state');
        expect(result.issues.length, name).toBeGreaterThan(0);
      }
    };

    expectRejected('inflated sandbox balance', (s) => { s.sandboxBalance += 1; });
    expectRejected('negative sandbox balance', (s) => { s.sandboxBalance = -1; });
    expectRejected('pending relabelled granted without evidence', (s) => { s.orders['order-t-pending'].status = 'granted'; });
    expectRejected('pending relabelled approved without evidence', (s) => { s.orders['order-t-pending'].status = 'approved'; });
    expectRejected('granted order missing approval evidence', (s) => { delete s.orders['order-t-granted'].approval; });
    expectRejected('missing grant record', (s) => { delete s.grants['gm-t-g-grant']; });
    expectRejected('active grant marked revoked without refund', (s) => { s.grants['gm-t-g-grant'].status = 'revoked'; });
    expectRejected('grant quantity inflated', (s) => { s.grants['gm-t-g-grant'].quantity = 999; });
    expectRejected('inventory inflated', (s) => { s.mockInventory[CRATE.grant.entitlementKey] = 5; });
    expectRejected('inventory unknown entitlement', (s) => { s.mockInventory['mock-entitlement/not-real'] = 1; });
    expectRejected('inventory missing active key', (s) => { delete s.mockInventory[CRATE.grant.entitlementKey]; });
    expectRejected('transaction popped', (s) => { s.transactions.pop(); });
    expectRejected('transaction delta tampered', (s) => { s.transactions[s.transactions.length - 1].sandboxDelta = 999; });
    expectRejected('transaction balance-after tampered', (s) => { s.transactions[s.transactions.length - 1].sandboxBalanceAfter = MOCK_GENESIS_SANDBOX_BALANCE; });
    expectRejected('audit popped', (s) => { s.audit.shift(); });
    expectRejected('audit forged appended entry', (s) => { s.audit.push({ ...s.audit[s.audit.length - 1], seq: s.nextSeq + 1 }); });
    expectRejected('audit actor tampered', (s) => { s.audit[0].actor = 'gm'; });
    expectRejected('audit action tampered', (s) => { s.audit[0].action = 'order-granted'; });
    expectRejected('unexpected order field', (s) => { s.orders['order-t-pending'].unexpected = true; });
    expectRejected('order label tampered', (s) => { s.orders['order-t-pending'].label = 'MOCK ONLY - tampered'; });
    expectRejected('order price tampered', (s) => { s.orders['order-t-pending'].unitPrice = 1; });
    expectRejected('order fingerprint tampered', (s) => { s.orders['order-t-pending'].requestFingerprint = '["mock-order-v1","tampered",1]'; });
    expectRejected('nextSeq incremented without stage', (s) => { s.nextSeq += 1; });
    expectRejected('duplicate orderOrder entry', (s) => { s.orderOrder.push('order-t-pending'); });
    expectRejected('orderOrder missing order', (s) => { s.orderOrder.pop(); });
    expectRejected('unexpected state field', (s) => { s.polluted = true; });
    expectRejected('wrong state kind', (s) => { s.kind = 'dioramates.save'; });
    expectRejected('wrong currency', (s) => { s.currency = 'USD'; });
    expectRejected('unsafe order key constructor', (s) => { s.orders['constructor'] = JSON.parse(JSON.stringify(s.orders['order-t-pending'])); });
  });

  it('handles prototype-like keys safely in requests, queries and raw state', () => {
    const sandbox = make();
    const initial = sandbox.snapshot();
    for (const id of ['__proto__', 'constructor', 'prototype', 'toString', 'valueOf', 'hasOwnProperty', '__defineGetter__']) {
      expect(sandbox.createOrder({ orderId: id, sku: SEED.sku, quantity: 1, at: T }), id).toEqual({ ok: false, reason: 'invalid-request' });
      expect(sandbox.getOrder(id), id).toBeNull();
      expect(sandbox.getGrant(id), id).toBeNull();
    }
    for (const sku of ['__proto__', 'constructor', 'prototype', 'toString']) {
      expect(sandbox.createOrder({ orderId: 'order-proto-sku', sku, quantity: 1, at: T }), sku).toEqual({ ok: false, reason: 'unknown-item' });
    }
    for (const action of ['approveOrder', 'rejectOrder', 'grantOrder', 'refundOrder'] as const) {
      const call = sandbox[action].bind(sandbox);
      expect(call({ orderId: '__proto__', opId: 'gm-proto-ok', at: T, gmToken: GM_TOKEN })).toEqual({ ok: false, reason: 'invalid-request' });
      expect(call({ orderId: 'order-proto-ok', opId: 'constructor', at: T, gmToken: GM_TOKEN })).toEqual({ ok: false, reason: 'invalid-request' });
      expect(call({ orderId: 'order-proto-ok', opId: 'prototype', at: T, gmToken: GM_TOKEN })).toEqual({ ok: false, reason: 'invalid-request' });
    }
    expect(sandbox.snapshot()).toEqual(initial);
    const valid = createdOrder(sandbox, 'order-proto-ok', SEED.sku, 1, T);
    expect(valid.ok).toBe(true);
    const afterValid = sandbox.snapshot();
    expect(Object.keys(afterValid.orders)).toEqual(['order-proto-ok']);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(({} as Record<string, unknown>).status).toBeUndefined();
    expect(Object.getPrototypeOf(afterValid.orders)).toBe(Object.prototype);
    expect(Object.hasOwn(Object.prototype, 'order-proto-ok')).toBe(false);

    // Raw JSON with an own __proto__ key in orders must be refused even when correctly re-sealed.
    const envelope = JSON.parse(sandbox.serialize()) as any;
    const forgedOrder = JSON.parse(JSON.stringify(afterValid.orders['order-proto-ok']));
    const rawOrders = JSON.parse('{"__proto__":' + JSON.stringify({ ...forgedOrder, orderId: '__proto__' }) + '}');
    expect(Object.hasOwn(rawOrders, '__proto__')).toBe(true);
    envelope.state.orders = rawOrders;
    envelope.state.orderOrder = ['__proto__'];
    envelope.seal = computeMockStateSeal(envelope.state);
    let result: ReturnType<typeof reloadMockCommerce> | undefined;
    expect(() => { result = reloadMockCommerce(envelope, reloadOptions()); }).not.toThrow();
    expect(result?.ok).toBe(false);
    if (result && !result.ok) {
      expect(result.reason).toBe('invalid-state');
      expect(result.issues.join(' ')).toMatch(/unsafe|invalid|unsafe or invalid/);
    }
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.getPrototypeOf(rawOrders)).toBe(Object.prototype);
    expect(sandbox.snapshot()).toEqual(afterValid);
  });
});

describe('R10 mock commerce storage rollback', () => {
  it('rolls back every mutation when the injected storage hook rejects or throws', () => {
    let mode: 'ok' | 'reject' | 'throw' = 'ok';
    let calls = 0;
    const seen: MockCommerceState[] = [];
    const commit: MockCommerceCommitHook = (candidate) => {
      calls += 1;
      seen.push(candidate);
      if (mode === 'throw') throw new Error('simulated disk failure');
      if (mode === 'reject') return { ok: false, error: 'simulated acknowledgement failure' };
      return { ok: true };
    };
    const sandbox = createMockCommerce({ activation: activation(), gmAuthorize: createMockGmTokenAuthorizer(GM_TOKEN), commit });
    const initial = sandbox.snapshot();
    mode = 'reject';
    expect(sandbox.createOrder({ orderId: 'order-roll-1', sku: SEED.sku, quantity: 1, at: T })).toEqual({ ok: false, reason: 'storage' });
    expect(sandbox.snapshot()).toEqual(initial);
    expect(calls).toBe(1);
    mode = 'throw';
    expect(sandbox.createOrder({ orderId: 'order-roll-1', sku: SEED.sku, quantity: 1, at: T })).toEqual({ ok: false, reason: 'storage' });
    expect(sandbox.snapshot()).toEqual(initial);
    expect(calls).toBe(2);
    mode = 'ok';
    const created = sandbox.createOrder({ orderId: 'order-roll-1', sku: SEED.sku, quantity: 1, at: T });
    expect(created.ok).toBe(true);
    if (created.ok) expect(created.replayed).toBe(false);
    expect(calls).toBe(3);
    const pending = sandbox.snapshot();
    expect(pending.nextSeq).toBe(1);
    expect(pending.audit).toHaveLength(1);
    expect(pending.transactions).toHaveLength(1);

    mode = 'reject';
    expect(sandbox.approveOrder(gm('order-roll-1', 'gm-roll-approve', T + 10))).toEqual({ ok: false, reason: 'storage' });
    expect(sandbox.snapshot()).toEqual(pending);
    expect(calls).toBe(4);
    mode = 'throw';
    expect(sandbox.approveOrder(gm('order-roll-1', 'gm-roll-approve', T + 10))).toEqual({ ok: false, reason: 'storage' });
    expect(sandbox.snapshot()).toEqual(pending);
    expect(calls).toBe(5);
    mode = 'ok';
    const approved = sandbox.approveOrder(gm('order-roll-1', 'gm-roll-approve', T + 10));
    expect(approved.ok).toBe(true);
    if (approved.ok) expect(approved.replayed).toBe(false);
    expect(calls).toBe(6);
    const approvedSnap = sandbox.snapshot();
    expect(approvedSnap.nextSeq).toBe(2);

    mode = 'reject';
    expect(sandbox.grantOrder(gm('order-roll-1', 'gm-roll-grant', T + 20))).toEqual({ ok: false, reason: 'storage' });
    expect(sandbox.snapshot()).toEqual(approvedSnap);
    expect(calls).toBe(7);
    expect(sandbox.snapshot().grants).toEqual({});
    expect(sandbox.snapshot().mockInventory).toEqual({});
    mode = 'ok';
    const granted = sandbox.grantOrder(gm('order-roll-1', 'gm-roll-grant', T + 20));
    expect(granted.ok).toBe(true);
    if (granted.ok) expect(granted.replayed).toBe(false);
    expect(calls).toBe(8);
    const grantedSnap = sandbox.snapshot();
    expect(grantedSnap.nextSeq).toBe(3);

    mode = 'throw';
    expect(sandbox.refundOrder(gm('order-roll-1', 'gm-roll-refund', T + 30))).toEqual({ ok: false, reason: 'storage' });
    expect(sandbox.snapshot()).toEqual(grantedSnap);
    expect(calls).toBe(9);
    mode = 'reject';
    expect(sandbox.refundOrder(gm('order-roll-1', 'gm-roll-refund', T + 30))).toEqual({ ok: false, reason: 'storage' });
    expect(sandbox.snapshot()).toEqual(grantedSnap);
    expect(calls).toBe(10);
    mode = 'ok';
    const refunded = sandbox.refundOrder(gm('order-roll-1', 'gm-roll-refund', T + 30));
    expect(refunded.ok).toBe(true);
    if (refunded.ok) expect(refunded.replayed).toBe(false);
    expect(calls).toBe(11);
    const afterRefund = sandbox.snapshot();
    expect(afterRefund.nextSeq).toBe(4);
    expect(afterRefund.sandboxBalance).toBe(MOCK_GENESIS_SANDBOX_BALANCE);
    expect(afterRefund.mockInventory).toEqual({});
    expect(afterRefund.grants['gm-roll-grant'].status).toBe('revoked');
    expect(seen).toHaveLength(11);
    expect(reloadMockCommerce(sandbox.serialize(), reloadOptions()).ok).toBe(true);

    // No commit is attempted for replays or denials, so call counters and state stay untouched.
    const replay = sandbox.refundOrder(gm('order-roll-1', 'gm-roll-refund', T + 999));
    expect(replay.ok).toBe(true);
    if (replay.ok) expect(replay.replayed).toBe(true);
    expect(sandbox.grantOrder(gm('order-roll-1', 'gm-roll-grant-again', T + 40))).toEqual({ ok: false, reason: 'already-refunded' });
    expect(sandbox.approveOrder(gm('order-roll-1', 'gm-roll-wrong-token', T + 41, 'wrong-token-value'))).toEqual({ ok: false, reason: 'unauthorized' });
    expect(sandbox.snapshot()).toEqual(afterRefund);
    expect(calls).toBe(11);

    // The hook receives a clone: mutating it cannot corrupt the committed in-memory candidate.
    const meddling: MockCommerceCommitHook = (candidate) => {
      candidate.sandboxBalance = 0;
      const target = candidate.orders['order-clone-commit'];
      if (target) target.status = 'refunded';
      candidate.audit.length = 0;
      candidate.nextSeq = 999;
      return { ok: true };
    };
    const isolated = createMockCommerce({ activation: activation(), gmAuthorize: createMockGmTokenAuthorizer(GM_TOKEN), commit: meddling });
    const isolatedCreate = isolated.createOrder({ orderId: 'order-clone-commit', sku: SEED.sku, quantity: 1, at: T });
    expect(isolatedCreate.ok).toBe(true);
    const isolatedSnap = isolated.snapshot();
    expect(isolatedSnap.sandboxBalance).toBe(MOCK_GENESIS_SANDBOX_BALANCE - SEED.sandboxPrice);
    expect(isolatedSnap.orders['order-clone-commit'].status).toBe('pending');
    expect(isolatedSnap.audit).toHaveLength(1);
    expect(isolatedSnap.nextSeq).toBe(1);
    expect(reloadMockCommerce(isolated.serialize(), reloadOptions()).ok).toBe(true);
  });
});

describe('R10 mock commerce CLI guards and profile round-trip', () => {
  const CLI_GM_TOKEN = 'cli-ephemeral-gm-token-for-tests-only-73';

  it('refuses to run without explicit --dev and a local dedicated mock profile path', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mock-commerce-cli-'));
    tempDirs.push(dir);
    const profile = path.join(dir, 'dev.mock.json');
    const cases: Array<{ args: string[]; mention: string; label: string }> = [
      { label: 'no args', args: [], mention: '--dev' },
      { label: 'dev only', args: ['--dev'], mention: '--profile' },
      { label: 'missing dev', args: ['--profile', profile, 'status'], mention: '--dev' },
      { label: 'missing flag value', args: ['--dev', '--profile'], mention: 'missing value' },
      { label: 'non-mock filename', args: ['--dev', '--profile', path.join(dir, 'profile.json'), 'status'], mention: '.mock.json' },
      { label: 'parent without mock', args: ['--dev', '--profile', path.join(ROOT, 'save.mock.json'), 'status'], mention: 'mock' },
      { label: 'parent traversal', args: ['--dev', '--profile', dir + path.sep + '..' + path.sep + 'mock-other' + path.sep + 'x.mock.json', 'status'], mention: '..' },
      { label: 'url path', args: ['--dev', '--profile', 'https://example.invalid/mock-profile/x.mock.json', 'status'], mention: 'not a URL' },
      { label: 'unc path', args: ['--dev', '--profile', '\\\\server\\mock-share\\x.mock.json', 'status'], mention: 'UNC' },
      { label: 'unknown command', args: ['--dev', '--profile', profile, 'unknown-command'], mention: 'unknown command' },
      { label: 'bad quantity', args: ['--dev', '--profile', profile, 'create', SEED.sku, '--quantity', 'abc'], mention: '--quantity' },
      { label: 'bad profile id', args: ['--dev', '--profile', profile, '--profile-id', 'player-profile', 'status'], mention: '--profile-id' },
    ];
    for (const item of cases) {
      const result = runCli(item.args, { [GM_TOKEN_ENV]: undefined });
      expect(result.status, item.label).not.toBe(0);
      expect(result.stderr, item.label).toContain(item.mention);
      expect(fs.existsSync(profile), item.label).toBe(false);
    }
    const readOnly = runCli(['--dev', '--profile', profile, 'status'], { [GM_TOKEN_ENV]: undefined });
    expect(readOnly.status, readOnly.stderr).toBe(0);
    const status = JSON.parse(readOnly.stdout);
    expect(status.mockOnly).toBe(true);
    expect(status.profileId).toBe('mock-dev-cli');
    expect(status.currency).toBe(MOCK_CURRENCY);
    expect(status.sandboxBalance).toBe(MOCK_GENESIS_SANDBOX_BALANCE);
    expect(status.counts).toEqual({ pending: 0, approved: 0, rejected: 0, granted: 0, refunded: 0 });
    expect(fs.existsSync(profile)).toBe(false); // read-only status never creates the profile file
    const catalog = runCli(['--dev', '--profile', profile, 'catalog'], { [GM_TOKEN_ENV]: undefined });
    expect(catalog.status, catalog.stderr).toBe(0);
    expect(JSON.parse(catalog.stdout).items).toHaveLength(3);
    expect(fs.existsSync(profile)).toBe(false);
  });

  it('runs the lifecycle only on the given local mock profile and refuses missing/tampered authorization', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mock-commerce-cli-'));
    tempDirs.push(dir);
    const profile = path.join(dir, 'mock-profile-cli.mock.json');
    const base = ['--dev', '--profile', profile];
    const created = runCli([...base, 'create', SEED.sku, '--quantity', '1', '--order-id', 'order-cli-test', '--at', '1750000000000'], { [GM_TOKEN_ENV]: undefined });
    expect(created.status, created.stderr).toBe(0);
    const createdJson = JSON.parse(created.stdout);
    expect(createdJson).toMatchObject({ ok: true, replayed: false, order: { orderId: 'order-cli-test', status: 'pending', sku: SEED.sku, total: SEED.sandboxPrice, mockOnly: true } });
    expect(fs.existsSync(profile)).toBe(true);
    const createdText = fs.readFileSync(profile, 'utf8');
    const envelope = JSON.parse(createdText) as MockProfileEnvelope;
    expect(envelope.format).toBe(MOCK_PROFILE_FORMAT);
    expect(envelope.mockOnly).toBe(true);
    expect(envelope.state.mockProfileId).toBe('mock-dev-cli');
    expect(envelope.state.audit).toHaveLength(1);
    for (const text of [createdText, created.stdout, created.stderr]) {
      expect(text).not.toContain(ACTIVATION_TOKEN);
      expect(text).not.toContain(CLI_GM_TOKEN);
      expect(text).not.toContain('gmToken');
    }

    const approveArgs = [...base, 'approve', 'order-cli-test', '--op', 'gm-cli-approve', '--at', '1750000000010'];
    const noToken = runCli(approveArgs, { [GM_TOKEN_ENV]: undefined });
    expect(noToken.status).not.toBe(0);
    expect(noToken.stderr).toContain(GM_TOKEN_ENV);
    expect(fs.readFileSync(profile, 'utf8')).toBe(createdText);
    const invalidToken = runCli(approveArgs, { [GM_TOKEN_ENV]: 'short' });
    expect(invalidToken.status).not.toBe(0);
    expect(invalidToken.stderr).toContain('invalid injected GM token');
    expect(JSON.parse(invalidToken.stdout || '{}')).toEqual({});
    expect(fs.readFileSync(profile, 'utf8')).toBe(createdText);

    const approved = runCli(approveArgs, { [GM_TOKEN_ENV]: CLI_GM_TOKEN });
    expect(approved.status, approved.stderr).toBe(0);
    expect(JSON.parse(approved.stdout)).toMatchObject({ ok: true, replayed: false, order: { orderId: 'order-cli-test', status: 'approved' } });
    const granted = runCli([...base, 'grant', 'order-cli-test', '--op', 'gm-cli-grant', '--at', '1750000000020'], { [GM_TOKEN_ENV]: CLI_GM_TOKEN });
    expect(granted.status, granted.stderr).toBe(0);
    expect(JSON.parse(granted.stdout)).toMatchObject({ ok: true, replayed: false, order: { orderId: 'order-cli-test', status: 'granted', grant: { opId: 'gm-cli-grant', grantId: 'mock-grant-3', seq: 3 } } });
    const statusResult = runCli([...base, 'status'], { [GM_TOKEN_ENV]: CLI_GM_TOKEN });
    expect(statusResult.status, statusResult.stderr).toBe(0);
    const status = JSON.parse(statusResult.stdout);
    expect(status.sandboxBalance).toBe(MOCK_GENESIS_SANDBOX_BALANCE - SEED.sandboxPrice);
    expect(status.counts).toEqual({ pending: 0, approved: 0, rejected: 0, granted: 1, refunded: 0 });
    expect(status.auditEntries).toBe(3);
    expect(status.transactionEntries).toBe(3);
    expect(status.pendingOrderIds).toEqual([]);
    const persistedText = fs.readFileSync(profile, 'utf8');
    const persisted = JSON.parse(persistedText) as MockProfileEnvelope;
    expect(persisted.state.grants['gm-cli-grant']).toMatchObject({ status: 'active', quantity: 1, entitlementKey: SEED.grant.entitlementKey });
    expect(persisted.state.mockInventory).toEqual({ [SEED.grant.entitlementKey]: 1 });
    expect(persistedText).not.toContain(CLI_GM_TOKEN);
    expect(persistedText).not.toContain('gmToken');
    expect(persistedText).not.toContain(ACTIVATION_TOKEN);

    // Tampered profile is reported and never overwritten or "repaired" by the CLI.
    expect(persistedText).toContain('"status":"granted"');
    const tamperedText = persistedText.replace('"status":"granted"', '"status":"refunded"');
    expect(tamperedText).not.toBe(persistedText);
    fs.writeFileSync(profile, tamperedText, 'utf8');
    const tamperedResult = runCli([...base, 'status'], { [GM_TOKEN_ENV]: CLI_GM_TOKEN });
    expect(tamperedResult.status).not.toBe(0);
    expect(tamperedResult.stderr).toMatch(/invalid-state|integrity seal|modified or corrupted/);
    expect(fs.readFileSync(profile, 'utf8')).toBe(tamperedText);
  });
});

describe('R10 mock commerce negative shipping proof', () => {
  it('proves no shipping runtime file references mock commerce and no real-money provider is wired', () => {
    const srcFiles = walk(path.join(ROOT, 'src')).filter((file) => file !== CORE_PATH);
    const electronFiles = walk(path.join(ROOT, 'electron'));
    const desktopFiles = walk(path.join(ROOT, 'src', 'desktop'));
    const worldFiles = walk(path.join(ROOT, 'src', 'world'));
    expect(desktopFiles.length).toBeGreaterThan(0);
    expect(worldFiles.length).toBeGreaterThan(0);
    expect(electronFiles.length).toBeGreaterThan(0);
    const textExtensions = /\.(?:[cm]?[jt]sx?|html|css|json)$/i;
    const shippingFiles = [...srcFiles, ...electronFiles, path.join(ROOT, 'vite.config.ts'), path.join(ROOT, 'desktop.html'), path.join(ROOT, 'index.html')].filter((file) => textExtensions.test(file));
    expect(shippingFiles.length).toBeGreaterThan(50);
    for (const required of [path.join(ROOT, 'src', 'desktop', 'main.ts'), path.join(ROOT, 'src', 'world', 'player.ts'), path.join(ROOT, 'electron', 'main.cjs'), path.join(ROOT, 'vite.config.ts')]) {
      expect(shippingFiles, required).toContain(required);
    }

    const referenceRegex = /\bmockCommerce\b|mock-commerce|mock_commerce/i;
    const mockTokenRegex = /MOCK-SKU-|mock-sandbox-shells|dioramates\.mock-commerce|DIORAMATES_MOCK_GM_TOKEN/;
    const providerEndpoints = /(?:api\.stripe\.com|checkout\.stripe\.com|js\.stripe\.com|api\.paypal\.com|api\.paddle\.com|api\.lemonsqueezy\.com|api\.revenuecat\.com|pay\.braintreegateways\.com|checkout\.adyen\.com)/i;
    const providerBases = new Set(['stripe', 'paypal', 'paddle', 'lemonsqueezy', 'revenuecat', 'braintree', 'adyen', 'squareup', 'square', 'in-app-purchase', 'expo-in-app-purchases', 'react-native-purchases', 'google-play-billing']);
    const isProviderSpecifier = (specifier: string): boolean => {
      const normalized = specifier.toLowerCase().replace(/^@/, '');
      return providerBases.has(normalized.split('/')[0]);
    };
    const references: string[] = [];
    const mockTokens: string[] = [];
    const providerImports: string[] = [];
    const providerUrls: string[] = [];
    const importPattern = /(?:from\s+|import\s*\(\s*|require\s*\(\s*)['"]([^'"]+)['"]/g;
    for (const file of shippingFiles) {
      const text = fs.readFileSync(file, 'utf8');
      const rel = path.relative(ROOT, file);
      if (referenceRegex.test(text)) references.push(rel);
      if (mockTokenRegex.test(text)) mockTokens.push(rel);
      if (providerEndpoints.test(text)) providerUrls.push(rel);
      for (const match of text.matchAll(importPattern)) {
        if (isProviderSpecifier(match[1])) providerImports.push(rel + ': ' + match[1]);
      }
    }
    expect(references).toEqual([]);
    expect(mockTokens).toEqual([]);
    expect(providerImports).toEqual([]);
    expect(providerUrls).toEqual([]);

    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
      build?: { files?: string[] };
      scripts?: Record<string, string>;
    };
    const dependencyNames = [...Object.keys(pkg.dependencies ?? {}), ...Object.keys(pkg.devDependencies ?? {})];
    expect(dependencyNames.length).toBeGreaterThan(0);
    expect(dependencyNames.filter(isProviderSpecifier)).toEqual([]);
    expect(JSON.stringify(pkg.scripts ?? {})).not.toMatch(referenceRegex);
    const packaged = pkg.build?.files ?? [];
    expect(packaged.length).toBeGreaterThan(0);
    for (const entry of packaged) {
      expect(['electron/**', 'dist/**', 'package.json']).toContain(entry);
    }
    expect(packaged.join(' ')).not.toMatch(/tools|tests|docs|reports|mock|src/);
    // Static negative evidence on the new module itself: zero imports and no provider/network identifiers.
    expect(CORE_SOURCE).not.toMatch(/^\s*import\s/m);
    expect(CORE_SOURCE).not.toMatch(/node:|from\s+['"]three|from\s+['"]electron/);
    expect(CLI_SOURCE).toMatch(/--dev/);
    expect(CLI_SOURCE).toMatch(/--profile/);
  });
});
