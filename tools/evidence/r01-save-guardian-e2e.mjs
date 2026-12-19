import { _electron } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
const ROOT = process.cwd();
const OUT = path.join(ROOT, 'reports', 'production', 'r01-save-guardian');
const VIS = path.join(OUT, 'visual');
fs.mkdirSync(VIS, { recursive: true });
const stage = path.join(os.tmpdir(), `pb-r01-stage-${Date.now()}`);
const mk = (name) => { const d = path.join(stage, 'profiles', name); fs.mkdirSync(d, { recursive: true }); return d; };
const setLow = () => { const r = spawnSync('icacls', [stage, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q'], { encoding: 'utf8', windowsHide: true }); if (r.status !== 0) throw new Error('icacls failed: ' + r.stderr); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const report = { at: new Date().toISOString(), stage, runtime: 'Electron 45.7.0 dev runtime on built dist/, --no-sandbox, isolated Low-integrity stage profiles', checks: [], logs: [], shots: [] };
const check = (name, ok, detail) => { report.checks.push({ name, ok: !!ok, detail }); if (!ok) console.error('CHECK FAILED', name, detail); };
fs.mkdirSync(stage, { recursive: true });
setLow();
async function launch(profile) {
  const app = await _electron.launch({ args: ['.', '--no-sandbox'], cwd: ROOT, env: { ...process.env, PB_USER_DATA: profile }, timeout: 90000 });
  const page = await app.firstWindow();
  page.on('console', (m) => { if (m.type() === 'error') report.logs.push({ kind: 'console-error', text: m.text().slice(0, 500) }); });
  page.on('pageerror', (e) => report.logs.push({ kind: 'pageerror', text: String(e).slice(0, 500) }));
  await page.locator('#pb-ui .pb-pill').waitFor({ state: 'visible', timeout: 90000 });
  await sleep(1200);
  return { app, page };
}
async function quit(app) { try { await app.evaluate(({ app: ea }) => ea.quit()); } catch {} await sleep(600); try { await app.close(); } catch {} await sleep(500); }
const files = (profile) => fs.readdirSync(profile).filter((f) => f.startsWith('save') && f.endsWith('.json')).sort();
const json = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const shot = async (page, name) => { const p = path.join(VIS, name + '.png'); await page.screenshot({ path: p }); report.shots.push(path.relative(ROOT, p)); };

// ── Scenario A: backup rotation → truncated primary → silent recovery from the previous good backup
{
  const profile = mk('recovered');
  let { app, page } = await launch(profile);
  const card = page.locator('#pb-ui .pb-card');
  await card.getByRole('button', { name: 'Start with a free egg' }).click(); await sleep(500);
  await card.getByRole('button', { name: 'Take the egg' }).click(); await sleep(700);
  const primaryFile = path.join(profile, 'save.json'); const backupFile = path.join(profile, 'save.backup.json');
  const listing1 = files(profile);
  check('real player actions write a primary and rotate a backup without temp leftovers', listing1.includes('save.json') && listing1.includes('save.backup.json') && !listing1.some((f) => f.includes('.tmp')), listing1);
  const primary1 = json(primaryFile), backup1 = json(backupFile);
  check('primary holds the latest transaction and backup holds the previous good checkpoint', backup1.version === 4 && primary1.version === 4 && primary1.onboarding === 'hatching' && primary1.incubator.eggs.length === 1 && backup1.onboarding === 'first_egg' && backup1.incubator.eggs.length === 0, { backup: { version: backup1.version, onboarding: backup1.onboarding, eggs: backup1.incubator.eggs.length, receipts: backup1.transactions.receipts.length }, primary: { version: primary1.version, onboarding: primary1.onboarding, eggs: primary1.incubator.eggs.length, receipts: primary1.transactions.receipts.length } });
  await quit(app);
  const backupSaved = json(backupFile);
  check('graceful exit checkpoints the completed onboarding progress into backup', backupSaved.version === 4 && backupSaved.onboarding === 'hatching' && backupSaved.incubator.eggs.length === 1 && backupSaved.transactions.receipts.length === 2, { version: backupSaved.version, onboarding: backupSaved.onboarding, eggs: backupSaved.incubator.eggs.length, receipts: backupSaved.transactions.receipts.length });
  const full = fs.readFileSync(primaryFile); const damaged = Buffer.from(full.subarray(0, Math.max(1, Math.floor(full.length / 2))));
  fs.writeFileSync(primaryFile, damaged);
  ({ app, page } = await launch(profile)); await sleep(1200);
  const live = await page.evaluate(() => { const v = window.pb.world.player.view(); return { onboarding: v.onboarding, eggs: v.eggs.length, creatures: v.creatures.length, toast: document.querySelector('#pb-ui .pb-toast')?.textContent ?? '' }; });
  const listing2 = files(profile); const quarantines = listing2.filter((f) => f.startsWith('save.corrupt-'));
  check('corrupt primary is quarantined byte-for-byte', quarantines.length === 1 && fs.readFileSync(path.join(profile, quarantines[0])).equals(damaged), { listing: listing2, quarantinedBytes: quarantines.length ? fs.statSync(path.join(profile, quarantines[0])).size : null, damagedBytes: damaged.length });
  check('backup restored to primary byte-for-byte', fs.readFileSync(primaryFile).equals(fs.readFileSync(backupFile)));
  check('game resumes the guarded backup state instead of a fresh start', live.onboarding === backupSaved.onboarding && live.eggs === backupSaved.incubator.eggs.length && live.creatures === backupSaved.creatures.length && live.onboarding !== 'welcome', live);
  check('player sees a clear recovery notice', live.toast.includes('restored your last good garden'), live.toast);
  await shot(page, '01-recovered-from-backup');
  await quit(app);
  report.recoveryScenario = { backupCheckpointAtVerifiedSaves: { onboarding: backup1.onboarding, eggs: backup1.incubator.eggs.length, receipts: backup1.transactions.receipts.length }, backupState: { onboarding: backupSaved.onboarding, eggs: backupSaved.incubator.eggs.length, receipts: backupSaved.transactions.receipts.length }, live, quarantines };
}

// ── Scenario B: primary and backup unreadable → explicit gate, no automatic write, then player starts fresh
{
  const profile = mk('unreadable');
  let { app, page } = await launch(profile);
  const card = page.locator('#pb-ui .pb-card');
  await card.getByRole('button', { name: 'Start with a free egg' }).click(); await sleep(500);
  await card.getByRole('button', { name: 'Take the egg' }).click(); await sleep(700);
  await quit(app);
  const primaryFile = path.join(profile, 'save.json'); const backupFile = path.join(profile, 'save.backup.json');
  if (fs.existsSync(backupFile)) fs.rmSync(backupFile);
  const full = fs.readFileSync(primaryFile); const damaged = Buffer.from(full.subarray(0, Math.max(1, Math.floor(full.length / 2))));
  fs.writeFileSync(primaryFile, damaged);
  ({ app, page } = await launch(profile)); await sleep(1400);
  const gate = page.locator('#pb-recovery-gate');
  check('explicit recovery dialog appears when no backup can restore the save', await gate.isVisible(), await gate.innerText().catch(() => ''));
  const gateState = await page.evaluate(() => ({ role: document.getElementById('pb-recovery-gate')?.getAttribute('role'), modal: document.getElementById('pb-recovery-gate')?.getAttribute('aria-modal'), inert: document.getElementById('pb-ui')?.hasAttribute('inert'), focused: document.activeElement?.textContent, view: (() => { const v = window.pb.world.player.view(); return { onboarding: v.onboarding, creatures: v.creatures.length }; })() }));
  report.unreadableGate = gateState;
  check('gate is modal, underlying UI is inert, primary button focused', gateState.role === 'alertdialog' && gateState.modal === 'true' && gateState.inert && gateState.focused === 'Start a fresh garden', gateState);
  check('primary is still untouched behind the gate', fs.readFileSync(primaryFile).equals(damaged));
  const q1 = files(profile).filter((f) => f.startsWith('save.corrupt-'));
  check('unreadable primary got a byte-exact quarantine copy', q1.length === 1 && fs.readFileSync(path.join(profile, q1[0])).equals(damaged), { files: files(profile), bytes: damaged.length });
  await shot(page, '02-unreadable-save-gate');
  await sleep(21000); // prove the periodic autosave tick does not overwrite the damaged primary while gated
  check('periodic autosave attempts do not overwrite while gated', fs.readFileSync(primaryFile).equals(damaged) && !fs.existsSync(backupFile) && (await page.locator('#pb-recovery-gate').isVisible()), { files: files(profile) });
  await gate.getByRole('button', { name: 'Start a fresh garden' }).click(); await sleep(1100);
  const after = await page.evaluate(() => { const v = window.pb.world.player.view(); return { gate: !!document.getElementById('pb-recovery-gate'), inert: document.getElementById('pb-ui')?.hasAttribute('inert'), onboarding: v.onboarding, creatures: v.creatures.length, toast: document.querySelector('#pb-ui .pb-toast')?.textContent ?? '' }; });
  const fresh = json(primaryFile);
  report.freshAfterAck = { after, saved: { onboarding: fresh.onboarding, creatures: fresh.creatures.length, points: fresh.points } };
  check('acknowledged fresh garden unlocks UI and writes a valid fresh save', !after.gate && !after.inert && after.onboarding === 'welcome' && fresh.onboarding === 'welcome' && Array.isArray(fresh.creatures) && fresh.creatures.length === 0, after);
  const q2 = files(profile).filter((f) => f.startsWith('save.corrupt-'));
  check('old damaged bytes remain preserved after fresh start and never become the backup', q2.length === 1 && fs.readFileSync(path.join(profile, q2[0])).equals(damaged) && !fs.existsSync(backupFile), { files: files(profile) });
  await shot(page, '03-fresh-garden-after-choice');
  await quit(app);
}
report.passed = report.checks.length > 0 && report.checks.every((c) => c.ok) && report.logs.length === 0;
fs.writeFileSync(path.join(OUT, 'save-guardian-evidence.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
process.exit(report.passed ? 0 : 1);
