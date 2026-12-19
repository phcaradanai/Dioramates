#!/usr/bin/env node
/**
 * R10 / BL-0024 internal Mock Commerce sandbox CLI - DEVELOPMENT-ONLY, local profiles only.
 *
 * Refuses to run unless BOTH an explicit --dev flag AND a local isolated mock profile path are supplied:
 *   --profile <dir-containing-mock>/<name>.mock.json
 * GM commands additionally need a caller-injected token in the environment variable DIORAMATES_MOCK_GM_TOKEN.
 * No token, credential, real-money price, provider or player-save path is embedded here. Nothing in tools/ is
 * packaged by electron-builder and no shipping entry imports this file or the core module.
 */
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  MOCK_CATALOG,
  MOCK_COMMERCE_LIMITS,
  MOCK_DEV_CONTEXT,
  createMockCommerce,
  createMockGmTokenAuthorizer,
  encodeMockProfile,
  isValidMockProfileId,
  reloadMockCommerce,
  type MockCommerceActivation,
  type MockCommerceOptions,
  type MockCommerceResult,
  type MockCommerceSandbox,
  type MockCommerceState,
  type MockGmAuthorizer,
  type MockOrderStatus,
} from '../../src/core/mockCommerce.ts';

const GM_TOKEN_ENV = 'DIORAMATES_MOCK_GM_TOKEN';
const COMMANDS = ['catalog', 'status', 'pending', 'orders', 'show', 'audit', 'transactions', 'create', 'approve', 'reject', 'grant', 'refund'] as const;
const GM_COMMANDS = ['approve', 'reject', 'grant', 'refund'] as const;
type Command = (typeof COMMANDS)[number];

const USAGE = [
  'Dioramates internal Mock Commerce sandbox CLI (DEVELOPMENT-ONLY; no real money, no network, no real save access).',
  '',
  'Usage:',
  '  node tools/mock-commerce/cli.ts --dev --profile <mock-dir>/<name>.mock.json [--profile-id mock-dev-...] <command> [...args]',
  '',
  'Guards:',
  '  --dev is mandatory. --profile is mandatory, must be a local path (no URL/UNC/..), the file must be named *.mock.json,',
  '  and its directory name must contain "mock". Only that isolated JSON file is read or written. Tokens are never printed.',
  '',
  'Commands (JSON output):',
  '  catalog                                   List the internal mock catalog and sandbox-only prices',
  '  status                                    Show isolated profile summary, counts and wallet play money',
  '  pending | orders | audit | transactions   Read sandbox records (never a player save)',
  '  show <orderId>                            Show one mock order',
  '  create <sku> [--quantity N] [--order-id ID] [--at MS]',
  '                                            Create a pending mock order using sandbox-only play money',
  '  approve <orderId> --op <opId> [--at MS]   GM: pending -> approved',
  '  reject <orderId> --op <opId> [--at MS]    GM: pending -> rejected (releases play money)',
  '  grant <orderId> --op <opId> [--at MS]     GM: approved -> granted (issues mock entitlement only)',
  '  refund <orderId> --op <opId> [--at MS]    GM: granted -> refunded (revokes mock entitlement, releases play money)',
  '',
  'GM commands require an ephemeral token injected by the caller: set ' + GM_TOKEN_ENV + ' in the environment.',
  'No token is embedded in this tool. Non-GM commands do not need the GM token.',
].join('\n');

function refuse(message: string, code: number): never {
  process.stderr.write('[mock-commerce] REFUSED: ' + message + '\n');
  process.exit(code);
}

function emit(value: unknown): void {
  process.stdout.write(JSON.stringify(value, null, 2) + '\n');
}

/** Validate an explicitly local, dedicated mock profile path. Throws a readable error on refusal. */
function validateMockProfilePath(raw: string): string {
  if (typeof raw !== 'string' || raw.length === 0) throw new Error('missing --profile <local mock profile path>');
  if (raw.length > 400) throw new Error('profile path is too long');
  if (/[\u0000-\u001f]/.test(raw)) throw new Error('profile path contains control characters');
  if (/^[A-Za-z][A-Za-z0-9+.-]*:\/\//.test(raw)) throw new Error('profile path must be a local filesystem path, not a URL');
  if (/^(?:\\\\|\/\/)/.test(raw)) throw new Error('UNC/device paths are not allowed for the mock profile');
  const withoutDrive = raw.replace(/^[A-Za-z]:/, '');
  if (withoutDrive.includes(':')) throw new Error('profile path must not contain alternate-stream or extra drive colons');
  const segments = raw.split(/[\\/]+/).filter((segment) => segment.length > 0 && segment !== '.');
  if (/^[A-Za-z]:$/.test(segments[0] ?? '')) segments.shift();
  if (segments.some((segment) => segment === '..')) throw new Error('profile path must not contain ..');
  if (segments.length < 2) throw new Error('profile path must live inside a dedicated mock profile directory');
  const base = segments[segments.length - 1];
  const dirs = segments.slice(0, -1);
  if (!/^[a-z0-9][a-z0-9._-]*\.mock\.json$/i.test(base)) throw new Error('profile filename must end with .mock.json');
  if (!dirs.some((segment) => /mock/i.test(segment))) throw new Error('profile directory name must contain "mock"');
  const resolved = path.resolve(raw);
  if (resolved.length > 400) throw new Error('resolved profile path is too long');
  return resolved;
}

function writeProfileAtomic(target: string, serialized: string): void {
  const dir = path.dirname(target);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = target + '.tmp-' + process.pid + '-' + randomBytes(4).toString('hex');
  let fd: number | undefined;
  try {
    fd = fs.openSync(tmp, 'wx');
    fs.writeFileSync(fd, serialized + '\n', 'utf8');
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = undefined;
    fs.renameSync(tmp, target);
  } catch (error) {
    if (fd !== undefined) {
      try { fs.closeSync(fd); } catch { /* ignore cleanup failure */ }
    }
    try { fs.rmSync(tmp, { force: true }); } catch { /* ignore cleanup failure */ }
    throw error;
  }
}

interface ParsedArgs {
  dev: boolean;
  help: boolean;
  profile?: string;
  profileId: string;
  at?: string;
  quantity?: string;
  orderId?: string;
  op?: string;
  positionals: string[];
}

function parseArgs(argv: readonly string[]): ParsedArgs {
  const parsed: ParsedArgs = { dev: false, help: false, profileId: 'mock-dev-cli', positionals: [] };
  const valueFlags = ['--profile', '--profile-id', '--at', '--quantity', '--order-id', '--op'];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--') {
      parsed.positionals.push(...argv.slice(i + 1));
      break;
    }
    if (arg === '--dev') { parsed.dev = true; continue; }
    if (arg === '--help' || arg === '-h') { parsed.help = true; continue; }
    if (arg.startsWith('--')) {
      const eq = arg.indexOf('=');
      const name = eq >= 0 ? arg.slice(0, eq) : arg;
      if (!valueFlags.includes(name)) throw new Error('unknown option ' + name);
      let value: string | undefined = eq >= 0 ? arg.slice(eq + 1) : undefined;
      if (value === undefined) {
        const next = argv[i + 1];
        if (next === undefined || next.startsWith('--')) throw new Error('missing value for ' + name);
        value = next;
        i += 1;
      }
      if (name === '--profile') parsed.profile = value;
      else if (name === '--profile-id') parsed.profileId = value;
      else if (name === '--at') parsed.at = value;
      else if (name === '--quantity') parsed.quantity = value;
      else if (name === '--order-id') parsed.orderId = value;
      else if (name === '--op') parsed.op = value;
      continue;
    }
    parsed.positionals.push(arg);
  }
  return parsed;
}

function parseNonNegIntFlag(name: string, raw: string | undefined): number | undefined {
  if (raw === undefined) return undefined;
  if (!/^(?:0|[1-9][0-9]*)$/.test(raw)) refuse(name + ' must be a non-negative base-10 integer', 2);
  const value = Number(raw);
  if (!Number.isSafeInteger(value)) refuse(name + ' must be a safe integer', 2);
  return value;
}

function main(): void {
  let parsed: ParsedArgs;
  try {
    parsed = parseArgs(process.argv.slice(2));
  } catch (error) {
    refuse((error as Error).message + '\n\n' + USAGE, 2);
  }
  if (parsed.help) {
    process.stdout.write(USAGE + '\n');
    return;
  }
  if (!parsed.dev) refuse('missing explicit --dev flag. This development-only sandbox never runs without it.\n\n' + USAGE, 2);
  if (parsed.profile === undefined || parsed.profile.length === 0) refuse('missing --profile <local mock profile path>.\n\n' + USAGE, 2);
  let profilePath: string;
  try {
    profilePath = validateMockProfilePath(parsed.profile);
  } catch (error) {
    refuse((error as Error).message + '\n\n' + USAGE, 2);
  }
  if (!isValidMockProfileId(parsed.profileId)) refuse('--profile-id must be an isolated mock id such as mock-dev-cli', 2);
  const command = parsed.positionals[0];
  if (command === undefined) refuse('missing command. Known commands: ' + COMMANDS.join(', '), 2);
  if (!(COMMANDS as readonly string[]).includes(command)) refuse('unknown command ' + JSON.stringify(command) + '. Known commands: ' + COMMANDS.join(', '), 2);
  const cmd = command as Command;
  const at = parseNonNegIntFlag('--at', parsed.at);
  const quantity = parseNonNegIntFlag('--quantity', parsed.quantity);

  if (cmd === 'catalog') {
    emit({ mockOnly: true, currency: MOCK_CATALOG[0].currency, warning: 'Development-only internal mock catalog. Prices are sandbox-only play money, never real money.', items: MOCK_CATALOG });
    return;
  }

  const isGm = (GM_COMMANDS as readonly string[]).includes(cmd);
  let gmAuthorize: MockGmAuthorizer | undefined;
  let gmToken: string | undefined;
  if (isGm) {
    const injected = process.env[GM_TOKEN_ENV];
    if (typeof injected !== 'string' || injected.length === 0) {
      refuse('GM commands require a caller-injected token in ' + GM_TOKEN_ENV + '. No GM token is embedded in this tool.', 1);
    }
    try {
      gmAuthorize = createMockGmTokenAuthorizer(injected);
    } catch (error) {
      refuse('invalid injected GM token: ' + (error as Error).message, 1);
    }
    gmToken = injected;
  }

  // Ephemeral per-process activation nonce. Never written to the profile, logs or evidence.
  const activation: MockCommerceActivation = {
    devOnly: true,
    context: MOCK_DEV_CONTEXT,
    environment: 'development',
    activationToken: randomBytes(32).toString('hex'),
    mockProfileId: parsed.profileId,
  };
  const commit = (candidate: MockCommerceState): void => {
    writeProfileAtomic(profilePath, encodeMockProfile(candidate));
  };
  const options: MockCommerceOptions = { activation, commit, ...(gmAuthorize ? { gmAuthorize } : {}) };

  let sandbox: MockCommerceSandbox;
  if (fs.existsSync(profilePath)) {
    const stat = fs.lstatSync(profilePath);
    if (stat.isSymbolicLink() || !stat.isFile()) refuse('mock profile path exists but is not a regular file; refusing to follow or overwrite it', 1);
    let rawProfile: string;
    try {
      rawProfile = fs.readFileSync(profilePath, 'utf8');
    } catch (error) {
      refuse('cannot read mock profile: ' + (error as Error).message, 1);
    }
    const loaded = reloadMockCommerce(rawProfile, options);
    if (!loaded.ok) {
      process.stderr.write(JSON.stringify({ ok: false, reason: loaded.reason, issues: loaded.issues }, null, 2) + '\n');
      process.exit(1);
    }
    sandbox = loaded.sandbox;
  } else {
    sandbox = createMockCommerce(options);
  }

  const respond = (result: MockCommerceResult): void => {
    emit(result);
    if (!result.ok) process.exitCode = 1;
  };

  if (cmd === 'status') {
    const state = sandbox.snapshot();
    const counts: Record<MockOrderStatus, number> = { pending: 0, approved: 0, rejected: 0, granted: 0, refunded: 0 };
    const pendingOrderIds: string[] = [];
    for (const id of state.orderOrder) {
      const order = state.orders[id];
      if (!order) continue;
      counts[order.status] += 1;
      if (order.status === 'pending') pendingOrderIds.push(id);
    }
    emit({
      mockOnly: true,
      warning: 'DEVELOPMENT-ONLY isolated mock sandbox profile. Not real money and not a player save.',
      profileId: state.mockProfileId,
      currency: state.currency,
      sandboxBalance: state.sandboxBalance,
      balanceNote: 'Sandbox-only play money (mock shells). Not real money, not convertible.',
      counts,
      pendingOrderIds,
      nextSeq: state.nextSeq,
      grants: Object.keys(state.grants).length,
      auditEntries: state.audit.length,
      transactionEntries: state.transactions.length,
      limits: MOCK_COMMERCE_LIMITS,
    });
    return;
  }
  if (cmd === 'pending') { emit({ ok: true, pending: sandbox.pendingOrders() }); return; }
  if (cmd === 'orders') { emit({ ok: true, orders: sandbox.listOrders() }); return; }
  if (cmd === 'audit') { emit({ ok: true, audit: sandbox.auditLog() }); return; }
  if (cmd === 'transactions') { emit({ ok: true, transactions: sandbox.transactionHistory() }); return; }
  if (cmd === 'show') {
    const orderId = parsed.positionals[1];
    if (orderId === undefined) refuse('show requires <orderId>', 2);
    const order = sandbox.getOrder(orderId);
    if (!order) { emit({ ok: false, reason: 'unknown-order', orderId }); process.exitCode = 1; return; }
    emit({ ok: true, order });
    return;
  }
  if (cmd === 'create') {
    const sku = parsed.positionals[1];
    if (sku === undefined) refuse('create requires <sku>. Run catalog to list mock SKUs.', 2);
    respond(sandbox.createOrder({
      sku,
      at: at ?? Date.now(),
      ...(quantity !== undefined ? { quantity } : {}),
      ...(parsed.orderId !== undefined ? { orderId: parsed.orderId } : {}),
    }));
    return;
  }
  // GM transitions.
  const orderId = parsed.positionals[1];
  if (orderId === undefined) refuse(cmd + ' requires <orderId>', 2);
  if (parsed.op === undefined || parsed.op.length === 0) refuse(cmd + ' requires --op <opId> (idempotency key)', 2);
  if (gmToken === undefined) refuse('GM token was not injected', 1);
  const proof = gmToken;
  const request = { orderId, opId: parsed.op, at: at ?? Date.now(), gmToken: proof };
  if (cmd === 'approve') respond(sandbox.approveOrder(request));
  else if (cmd === 'reject') respond(sandbox.rejectOrder(request));
  else if (cmd === 'grant') respond(sandbox.grantOrder(request));
  else respond(sandbox.refundOrder(request));
}

main();
