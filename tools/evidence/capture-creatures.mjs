/**
 * Capture evidence for the 44 approved native creatures (Curlet 10 + Pipkin 9 + Puddlim 9) from the
 * ACTUAL runtime: tools/evidence/creature-showcase.ts mounts NativeVariantRig with desktop LightRig.
 *
 * Usage: node tools/evidence/capture-creatures.mjs [--base URL] [--chromium PATH]
 * Writes:
 *   reports/screenshots/creature-integration/contact-sheet-44.png
 *   reports/screenshots/creature-integration/celestip-*.png
 *   reports/screenshots/creature-integration/pearlescent-*.png
 *   reports/screenshots/creature-integration/jellydrop-*.png
 *   reports/screenshots/creature-integration/desktop-curlet-pipkin-puddlim.png
 *   reports/screenshots/creature-integration/studio-collection-44.png
 *   reports/tmp/creature-integration/ (raw tiles + render meta)
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const opts = {
  base: process.env.CREATURE_EVIDENCE_URL ?? 'http://127.0.0.1:5173',
  chromium: process.env.CREATURE_EVIDENCE_CHROMIUM ?? '',
  shots: path.join(ROOT, 'reports/screenshots/creature-integration'),
  tmp: path.join(ROOT, 'reports/tmp/creature-integration'),
};
for (let i = 2; i < process.argv.length; i += 2) {
  const key = { '--base': 'base', '--chromium': 'chromium' }[process.argv[i]];
  if (!key || !process.argv[i + 1]) throw new Error('Usage: --base URL --chromium PATH');
  opts[key] = process.argv[i + 1];
}

const browserErrors = [];
let browser;
let page;

async function executable() {
  let candidate = opts.chromium || chromium.executablePath();
  try {
    await fs.access(candidate);
    return candidate;
  } catch {
    const roots = [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean);
    for (const root of roots) {
      for (const relative of ['Google/Chrome/Application/chrome.exe', 'Microsoft/Edge/Application/msedge.exe']) {
        const name = path.join(root, relative);
        try {
          await fs.access(name);
          return name;
        } catch {
          // try the next installed browser
        }
      }
    }
  }
  throw new Error('No Playwright Chromium, installed Chrome or Edge found; pass --chromium PATH.');
}

async function writeDataUrl(file, dataUrl) {
  await fs.writeFile(file, Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ''), 'base64'));
}

function cardLabel(meta, scaleLabel) {
  return { title: `${meta.variant} · ${meta.label.split(' · ')[1] ?? meta.label}`, sub: `${meta.rarity} · ${Math.round(meta.height * 1000) / 10} cm · ${scaleLabel}` };
}

async function composeContactSheet(tiles, celestipMeta) {
  const W = 1900;
  const pad = 28;
  const cols = 5;
  const gap = 14;
  const cell = Math.floor((W - pad * 2 - gap * (cols - 1)) / cols);
  const labelH = 62;
  const rowH = cell + labelH;
  const headerH = 104;
  const sectionH = 46;
  const footerH = 46;
  const sections = ['desktop', 'larger'];
  const rowCount = Math.ceil((tiles.desktop.length + 1) / cols);
  const H = headerH + sections.length * (sectionH + rowH * rowCount) + footerH + 22;
  const palette = JSON.parse(await fs.readFile(path.join(ROOT, 'content/palette.json'), 'utf8'));
  const economy = JSON.parse(await fs.readFile(path.join(ROOT, 'content/economy.json'), 'utf8'));
  const rarityHex = (rarity) => palette.colors[economy.rarities[rarity]?.color]?.hex ?? '#8d9198';

  const composites = [];
  const text = [];
  const esc = (s) => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  text.push(`<text x="${pad}" y="50" font-family="Segoe UI, Arial, sans-serif" font-size="30" font-weight="600" fill="#f2f3f5">Dioramates · 44 human-approved native creatures</text>`);
  text.push(`<text x="${pad}" y="78" font-family="Segoe UI, Arial, sans-serif" font-size="15" fill="#9aa0aa">Curlet CUR-001…010 · Pipkin PIP-001…009 · Puddlim PUD-001…009 · Cinderpuff CIN-001…008 · Nimbus NIM-001…008 · runtime NativeVariantRig GLBs with desktop LightRig + studio env · 2026-12-14</text>`);
  text.push(`<rect x="${pad}" y="${headerH - 12}" width="${W - pad * 2}" height="1" fill="#2f333b"/>`);

  const heights = {};
  sections.forEach((section, s) => {
    const top = headerH + s * (sectionH + rowH * rowCount);
    const title = section === 'desktop'
      ? 'Desktop gameplay scale · vertical view 1.40 m · identical metres-per-pixel in every cell'
      : 'Larger · vertical view 0.70 m (2× gameplay) · identical metres-per-pixel in every cell';
    text.push(`<text x="${pad}" y="${top + 28}" font-family="Segoe UI, Arial, sans-serif" font-size="17" font-weight="600" fill="#cfd3da">${esc(title)}</text>`);
    tiles[section].forEach((tile, index) => {
      const col = index % cols;
      const row = Math.floor(index / cols);
      const x = pad + col * (cell + gap);
      const y = top + sectionH + row * rowH;
      composites.push({ input: tile.buffer, left: x, top: y });
      const meta = tile.meta;
      heights[meta.variant] ??= meta.height;
      const { title: line1, sub } = cardLabel(meta, section === 'desktop' ? 'approved · idle' : 'approved · 2× view');
      text.push(`<rect x="${x}" y="${y}" width="${cell}" height="3" fill="${rarityHex(meta.rarity)}"/>`);
      text.push(`<rect x="${x}" y="${y}" width="${cell}" height="${cell + labelH}" fill="none" stroke="#2c3038"/>`);
      text.push(`<text x="${x + 10}" y="${y + cell + 26}" font-family="Segoe UI, Arial, sans-serif" font-size="16" font-weight="600" fill="#eef0f3">${esc(line1)}</text>`);
      text.push(`<text x="${x + 10}" y="${y + cell + 47}" font-family="Segoe UI, Arial, sans-serif" font-size="13" fill="#9aa0aa">${esc(sub)}</text>`);
    });
    // Last cell in final row is the legend for the section.
    const col = 4, row = rowCount - 1;
    const x = pad + col * (cell + gap);
    const y = top + sectionH + row * rowH;
    text.push(`<rect x="${x}" y="${y}" width="${cell}" height="${cell + labelH}" fill="#1b1e24" stroke="#2c3038"/>`);
    const legend = section === 'desktop'
      ? [
          'Scale key',
          'floor grid = 0.25 m (nav cell)',
          'view = 1.40 m tall, 2.45 m wide',
          'same GLB as the desktop world',
          'light: 09:30 Morning sample',
          'studio env + sun/fill/hemi',
        ]
      : [
          'Inspection key',
          'view = 0.70 m tall, 1.22 m wide',
          'same camera scale per cell',
          'no impostor or thumbnail',
          'full runtime material upgrades',
          'approval status stays human',
        ];
    legend.forEach((line, i) => {
      text.push(`<text x="${x + 12}" y="${y + 30 + i * 28}" font-family="Segoe UI, Arial, sans-serif" font-size="${i === 0 ? 16 : 13}" font-weight="${i === 0 ? 600 : 400}" fill="${i === 0 ? '#eef0f3' : '#9aa0aa'}">${esc(line)}</text>`);
    });
  });

  const footerY = headerH + sections.length * (sectionH + rowH * rowCount) + 28;
  text.push(`<text x="${pad}" y="${footerY}" font-family="Segoe UI, Arial, sans-serif" font-size="13" fill="#7d838d">Runtime evidence only: nothing in this sheet approves a creature. Hero close-ups: ${esc(celestipMeta)}</text>`);
  text.push(`<text x="${pad}" y="${footerY + 20}" font-family="Segoe UI, Arial, sans-serif" font-size="13" fill="#7d838d">Grid and renderer settings are recorded in reports/tmp/creature-integration/render-meta.json; capture script: tools/evidence/capture-creatures.mjs</text>`);

  const overlay = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${text.join('')}</svg>`);
  const out = path.join(opts.shots, 'contact-sheet-44.png');
  await sharp({ create: { width: W, height: H, channels: 3, background: '#14161b' } })
    .composite([...composites, { input: overlay, left: 0, top: 0 }])
    .png({ compressionLevel: 9 })
    .toFile(out);
  return { out, W, H, heights };
}

try {
  await fs.mkdir(opts.shots, { recursive: true });
  await fs.mkdir(path.join(opts.tmp, 'tiles'), { recursive: true });
  browser = await chromium.launch({ headless: true, executablePath: await executable() });
  const context = await browser.newContext({ viewport: { width: 1400, height: 1000 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  page = await context.newPage();
  page.on('pageerror', (e) => browserErrors.push({ type: 'pageerror', message: String(e) }));
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.location().url.endsWith('/favicon.ico')) browserErrors.push({ type: 'console', message: m.text(), url: m.location().url });
  });
  page.on('response', (r) => {
    if (r.status() >= 400 && !r.url().endsWith('/favicon.ico')) browserErrors.push({ type: 'response', status: r.status(), url: r.url() });
  });

  await page.goto(`${opts.base}/tools/evidence/creature-showcase.html`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.showcase, null, { timeout: 30_000 });
  const info = await page.evaluate(() => window.showcase.init());
  const approved = info.approved;
  if (approved.length !== 44) throw new Error(`expected 44 approved native variants, showcase saw ${approved.length}`);

  const tiles = { desktop: [], larger: [] };
  const meta = [];
  for (const variant of approved) {
    const base = { variant: variant.id, width: 700, height: 700, direction: [0.62, 0.34, 1], hour: 9.5 };
    const desktop = await page.evaluate((request) => window.showcase.render(request), { ...base, metersHigh: 1.4 });
    const larger = await page.evaluate((request) => window.showcase.render(request), { ...base, metersHigh: 0.7 });
    const file = path.join(opts.tmp, 'tiles', `${variant.id}-desktop.png`);
    await writeDataUrl(file, desktop.dataUrl);
    await writeDataUrl(path.join(opts.tmp, 'tiles', `${variant.id}-larger.png`), larger.dataUrl);
    const stats = await sharp(Buffer.from(desktop.dataUrl.replace(/^data:image\/png;base64,/, ''), 'base64')).greyscale().stats();
    if (stats.channels[0].stdev < 1) throw new Error(`${variant.id}: rendered tile is blank (stdev ${stats.channels[0].stdev})`);
    tiles.desktop.push({ buffer: await sharp(file).resize(cellSize(), cellSize()).toBuffer(), meta: desktop });
    tiles.larger.push({ buffer: await sharp(Buffer.from(larger.dataUrl.replace(/^data:image\/png;base64,/, ''), 'base64')).resize(cellSize(), cellSize()).toBuffer(), meta: larger });
    meta.push({ variant: variant.id, species: desktop.family, label: desktop.label, rarity: desktop.rarity, approval: desktop.approval, heightM: desktop.height, bounds: desktop.bounds, light: desktop.lightLabel, hour: desktop.hour, sunDir: desktop.sunDir, snapshot: desktop.materials });
  }

  // Celestip PIP-009 close-ups. The camera is the same orthographic inspection camera;
  // only framing, direction and light sample change.
  const celestip = meta.find((m) => m.variant === 'PIP-009');
  if (!celestip) throw new Error('PIP-009 is not in the approved set');
  const whole = Math.round(celestip.heightM * 1.5 * 1000) / 1000;
  const closeUps = [
    { file: 'celestip-front-3q.png', width: 1200, height: 1400, metersHigh: whole, direction: [0.62, 0.34, 1], hour: 9.5, target: 'bounds' },
    { file: 'celestip-side.png', width: 1200, height: 1400, metersHigh: whole, direction: [1, 0.16, 0.02], hour: 9.5, target: 'bounds' },
    { file: 'celestip-second-light.png', width: 1200, height: 1400, metersHigh: whole, direction: [0.62, 0.34, 1], hour: 18.4, target: 'bounds' },
    { file: 'celestip-face.png', width: 1200, height: 1200, metersHigh: 0.3, direction: [0.45, 0.22, 1], hour: 9.5, target: 'face' },
  ];
  const celestipReport = [];
  for (const shot of closeUps) {
    const result = await page.evaluate((request) => window.showcase.render(request), { variant: 'PIP-009', ...shot });
    await writeDataUrl(path.join(opts.shots, shot.file), result.dataUrl);
    celestipReport.push({ file: shot.file, metersHigh: shot.metersHigh, direction: shot.direction, hour: result.hour, light: result.lightLabel, sunDir: result.sunDir, bounds: result.bounds });
  }

  // Puddlim hero material parity close-ups: PUD-009 Pearlescent R03 + PUD-007 Jellydrop R02.
  const puddlimHeroShots = [
    { variant: 'PUD-009', file: 'pearlescent-front-3q.png', width: 1200, height: 1200, metersHigh: 0.78, direction: [0.78, 0.24, 0.62], hour: 9.5, target: 'bounds' },
    { variant: 'PUD-009', file: 'pearlescent-side.png', width: 1200, height: 1200, metersHigh: 0.78, direction: [0.98, 0.14, -0.18], hour: 9.5, target: 'bounds' },
    { variant: 'PUD-007', file: 'jellydrop-front-3q.png', width: 1200, height: 1200, metersHigh: 0.72, direction: [0.78, 0.24, 0.62], hour: 9.5, target: 'bounds' },
    { variant: 'PUD-007', file: 'jellydrop-side.png', width: 1200, height: 1200, metersHigh: 0.72, direction: [0.98, 0.14, -0.18], hour: 9.5, target: 'bounds' },
  ];
  for (const shot of puddlimHeroShots) {
    const { variant, file, ...rest } = shot;
    const result = await page.evaluate((request) => window.showcase.render(request), { variant, ...rest });
    await writeDataUrl(path.join(opts.shots, file), result.dataUrl);
    celestipReport.push({ file, metersHigh: shot.metersHigh, direction: shot.direction, hour: result.hour, light: result.lightLabel, sunDir: result.sunDir, bounds: result.bounds });
  }

  // Desktop runtime page with approved Curlet, Pipkin, and both hero Puddlim variants.
  const desktopPage = await context.newPage();
  desktopPage.on('pageerror', (e) => browserErrors.push({ type: 'desktop-pageerror', message: String(e) }));
  await desktopPage.goto(`${opts.base}/`, { waitUntil: 'load' });
  const save = {
    version: 3,
    points: 120,
    lifetime: 120,
    lastSeen: Date.now(),
    unlocks: [],
    creatures: [
      { id: 'curlet-1', species: 'curlet', variant: 'CUR-003', rarity: 'common', name: 'Berrybud', spawnTile: 'meadow_west', isNew: false, active: true, skinId: null },
      { id: 'pipkin-1', species: 'pipkin', variant: 'PIP-005', rarity: 'uncommon', name: 'Petalop', spawnTile: 'path_east', isNew: false, active: true, skinId: null },
      { id: 'puddlim-1', species: 'puddlim', variant: 'PUD-009', rarity: 'legendary', name: 'Pearlescent', spawnTile: 'pond_north', isNew: false, active: true, skinId: null },
      { id: 'puddlim-2', species: 'puddlim', variant: 'PUD-007', rarity: 'rare', name: 'Jellydrop', spawnTile: 'forest_clearing', isNew: false, active: true, skinId: null },
    ],
    onboarding: 'done',
    incubator: { slots: 1, eggs: [] },
    collection: { tier: 0, tiles: [], objects: [], skins: [] },
    objectVariants: {},
    settings: { sound: true, clickThrough: true, alwaysOnTop: true },
  };
  await desktopPage.evaluate((state) => {
    localStorage.setItem('pb.desktop.save', JSON.stringify(state));
    localStorage.setItem('pb.desktop.settings', JSON.stringify({ backdrop: 'sky', framing: 'diorama', zoom: 1, cameraRev: 3 }));
  }, save);
  await desktopPage.goto(`${opts.base}/desktop.html`, { waitUntil: 'load' });
  await desktopPage.waitForFunction(() => window.pb?.world?.agents?.length >= 4, null, { timeout: 90_000 });
  await desktopPage.waitForTimeout(1100);
  const agents = await desktopPage.evaluate(() => window.pb.world.agents.map((agent) => ({
    id: agent.id,
    species: agent.species,
    variant: agent.rig.root.userData.variant,
    approval: agent.rig.root.userData.approval,
    meshes: agent.rig.root.getObjectByProperty('type', 'Group') ? agent.rig.root.children.length : 0,
  })));
  await desktopPage.screenshot({ path: path.join(opts.shots, 'desktop-curlet-pipkin-puddlim.png'), fullPage: false });
  await desktopPage.close();

  // Live Studio Collection Library check (open Library -> Creatures -> click NIM-008 for 3D preview)
  const studioPage = await context.newPage();
  studioPage.on('pageerror', (e) => browserErrors.push({ type: 'studio-pageerror', message: String(e) }));
  studioPage.on('console', (m) => {
    if (m.type() === 'error' && !m.location().url.endsWith('/favicon.ico')) browserErrors.push({ type: 'studio-console', message: m.text(), url: m.location().url });
  });
  await studioPage.goto(`${opts.base}/`, { waitUntil: 'load' });
  await studioPage.waitForTimeout(1200);
  await studioPage.evaluate(() => {
    const btns = [...document.querySelectorAll('button')];
    const lib = btns.find((b) => /collection|library/i.test(b.textContent ?? ''));
    lib?.click();
  });
  await studioPage.waitForTimeout(1200);
  await studioPage.evaluate(() => {
    const btns = [...document.querySelectorAll('button')];
    const creatures = btns.find((b) => /^creatures/i.test((b.textContent ?? '').trim()));
    creatures?.click();
  });
  await studioPage.waitForTimeout(1500);
  await studioPage.evaluate(() => {
    const cards = [...document.querySelectorAll('button, [role="button"], .pb-card')];
    const nim08 = cards.find((el) => /NIM-008|Nebuloom/i.test(el.textContent ?? ''));
    nim08?.click();
  });
  await studioPage.waitForTimeout(1500);
  await studioPage.screenshot({ path: path.join(opts.shots, 'studio-collection-44.png'), fullPage: false });
  await studioPage.close();

  const sheet = await composeContactSheet(tiles, celestipReport.map((s) => `${s.file} (${s.light} ${s.hour}h)`).join(', '));
  const report = {
    capturedAt: new Date().toISOString(),
    base: opts.base,
    approvedCount: approved.length,
    heightsM: sheet.heights,
    tiles: meta,
    celestip: celestipReport,
    desktop: { save: save.creatures.map((c) => ({ species: c.species, variant: c.variant })), agents },
    sheet: { file: sheet.out, width: sheet.W, height: sheet.H },
    browserErrors,
  };
  await fs.writeFile(path.join(opts.tmp, 'render-meta.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ sheet: sheet.out, width: sheet.W, height: sheet.H, agents, approvedCount: approved.length, browserErrors }, null, 2));
  if (browserErrors.length) process.exitCode = 1;
} finally {
  await browser?.close();
}

function cellSize() {
  return Math.floor((1900 - 28 * 2 - 14 * 4) / 5);
}
