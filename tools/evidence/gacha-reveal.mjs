/** Visual and interaction checks through the real Wishes buttons in an isolated Electron profile. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { _electron } from 'playwright-core';
import { newSave } from '../../src/core/economy.ts';

const out = path.resolve('reports/screenshots/gacha-reveal');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-wish-visual-'));
const profile = path.join(temp, 'profile');
const runtime = path.join(temp, 'app');
fs.mkdirSync(profile);
fs.mkdirSync(runtime);
for (const name of ['electron', 'content', 'package.json']) {
  fs.cpSync(path.resolve(name), path.join(runtime, name), { recursive: true });
}
fs.symlinkSync(path.resolve('dist'), path.join(runtime, 'dist'), 'junction');
fs.mkdirSync(out, { recursive: true });
const acl = spawnSync('icacls', [temp, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q'], { windowsHide: true });
assert.equal(acl.status, 0, 'Set integrity on the disposable profile');
const save = newSave(Date.now());
save.points = 20000;
save.lifetime = 20000;
save.onboarding = 'done';
save.settings.sound = false;
fs.writeFileSync(path.join(profile, 'save.json'), JSON.stringify(save));
const app = await _electron.launch({ args: ['.', '--no-sandbox', '--trial=gacha'], cwd: runtime, env: { ...process.env, PB_USER_DATA: profile }, timeout: 25000 });
const errors = [];
const checks = [];
try {
  const page = await app.firstWindow({ timeout: 20000 });
  page.setDefaultTimeout(8000);
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
  const dialog = page.locator('.pb-reveal');
  const reward = dialog.locator('.pb-wishcard');
  const stage = dialog.locator('.pb-wish-fx');
  const draw = page.locator('.pb-draw');
  const skip = dialog.getByRole('button', { name: 'Skip to your reward' });
  const done = dialog.getByRole('button', { name: 'Lovely' });
  const state = () => page.evaluate(() => {
    const v = window.pb.world.player.view();
    return { points: v.points, history: v.gacha.history, eggs: v.eggs };
  });
  const chooseRng = (value) => page.evaluate((x) => {
    window.pb.world.player.rng.next = () => x;
  }, value);
  const shot = (name) => page.screenshot({ path: path.join(out, name) });

  await page.getByRole('button', { name: 'Wishes', exact: true }).click();
  await chooseRng(0.999);
  await page.locator('.pb-draw-ticket').click();
  await skip.waitFor();
  assert.equal(await stage.getAttribute('data-tier'), 'standard');
  assert.equal(await skip.evaluate((button) => document.activeElement === button), true);
  await page.keyboard.press('Tab');
  assert.equal(await skip.evaluate((button) => document.activeElement === button), true);
  await skip.press('Enter');
  await done.waitFor();
  assert.equal(await reward.locator('.pb-chip').count(), 0);
  assert.equal(await stage.count(), 0);
  assert.match(await reward.innerText(), /incubator/i);
  const egg = await state();
  assert.equal(egg.eggs.length, 1);
  assert.equal(egg.history[0].rarity, 'legendary');
  assert.equal(egg.history[0].dewSpent, 0);
  await shot('egg-skip.png');
  await done.press('Enter');
  checks.push('Legendary egg ticket concealed rarity, kept focus in the dialog, and skipped directly to the incubator result');

  await page.locator('[role=tab][data-tab=habitat]').click();
  await chooseRng(0);
  await draw.click();
  await done.waitFor();
  assert.equal(await reward.getAttribute('data-tier'), 'standard');
  assert.equal(await reward.locator('.pb-chip').textContent(), 'Common');
  await stage.waitFor({ state: 'detached' });
  await shot('common.png');
  await done.press('Enter');
  assert.equal(await draw.evaluate((button) => document.activeElement === button), true);
  checks.push('Common capsule opened and restored focus to Draw after dismissal');

  await chooseRng(0.999);
  const before = await state();
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 1000));
  // Drive the normal click handler, then sample each brief beat without screenshot latency racing its timer.
  await draw.evaluate((button) => button.click());
  assert.equal(await stage.getAttribute('data-tier'), 'legendary');
  await page.clock.runFor(1040);
  assert.equal(await stage.getAttribute('data-phase'), 'hold');
  const skipBox = await skip.boundingBox();
  const hit = await skip.evaluate((button) => {
    const box = button.getBoundingClientRect();
    return document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2) === button;
  });
  assert.ok(skipBox && hit, 'Skip is visible and unobstructed during the hold');
  await shot('legendary-hold.png');
  await page.clock.runFor(245);
  await done.waitFor();
  assert.equal(await reward.locator('.pb-chip').textContent(), 'Legendary');
  assert.equal(await stage.locator('.pb-shard').count(), 12);
  await shot('legendary-payoff.png');
  const after = await state();
  assert.equal(after.history.length, before.history.length + 1);
  assert.equal(after.history[0].rarity, 'legendary');
  assert.equal(after.history[0].dewSpent, 420);
  await page.clock.runFor(600);
  await stage.waitFor({ state: 'detached' });
  await page.clock.resume();
  await shot('legendary-settled.png');
  await done.press('Enter');
  checks.push('Legendary capsule reached its hold, opened with 12 shards, recorded one purchase, and removed the effects');

  await draw.click();
  await skip.waitFor();
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await draw.click();
  await done.waitFor();
  assert.equal(await stage.count(), 0);
  assert.equal(await reward.evaluate((card) => getComputedStyle(card).animationName), 'none');
  await page.waitForTimeout(1400);
  assert.equal(await stage.count(), 0);
  assert.equal(await reward.count(), 1);
  await shot('reduced-motion.png');
  await done.press('Enter');
  checks.push('Escape cancelled the animation and reduced motion showed a single instant card without leftover effects');

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.locator('[role=tab][data-tab=style]').click();
  await chooseRng(0);
  await draw.click();
  await skip.press('Enter');
  await done.waitFor();
  assert.equal(await reward.getAttribute('data-kind'), 'style');
  await reward.locator('.pb-portrait img').waitFor();
  await shot('style.png');
  await done.press('Enter');
  checks.push('Style Capsule used the same reveal with its own reward');

  assert.deepEqual(errors, []);
} finally {
  await app.close();
  fs.writeFileSync(path.join(out, 'result.json'), JSON.stringify({ checks, errors }, null, 2) + '\n');
  console.log({ checks, errors });
}
