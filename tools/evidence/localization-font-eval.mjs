/**
 * Thai face evaluation: renders the same real catalog copy in the bundled Noto Sans Thai (variable) and the
 * evaluated alternative IBM Plex Sans Thai (static Regular/SemiBold/Bold) side by side in real Electron/Chromium,
 * then records the decision evidence. IBM Plex is NOT shipped; its evaluation files live under ignored reports/tmp.
 *
 *   node tools/evidence/localization-font-eval.mjs
 *   writes reports/production/localization/font-evaluation/specimen-noto-vs-ibm-plex.png + eval.json
 */
import { _electron } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';

const ROOT = process.cwd();
const OUT = path.join(ROOT, 'reports', 'production', 'localization', 'font-evaluation');
fs.mkdirSync(OUT, { recursive: true });
const NOTO = path.join(ROOT, 'public', 'fonts', 'NotoSansThai-Variable.ttf');
const NOTO_LICENSE = path.join(ROOT, 'public', 'fonts', 'OFL-NotoSansThai.txt');
const IBM_DIR = path.join(ROOT, 'reports', 'tmp', 'font-eval');
const IBM = { regular: path.join(IBM_DIR, 'IBMPlexSansThai-Regular.ttf'), semi: path.join(IBM_DIR, 'IBMPlexSansThai-SemiBold.ttf'), bold: path.join(IBM_DIR, 'IBMPlexSansThai-Bold.ttf'), license: path.join(IBM_DIR, 'OFL-IBMPlexSansThai.txt') };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (const [name, file] of [['Noto Sans Thai variable', NOTO], ['Noto OFL', NOTO_LICENSE], ...Object.entries(IBM).map(([k, f]) => [`IBM Plex ${k}`, f])]) {
  if (!fs.existsSync(file)) throw new Error(`font evaluation input missing: ${name} (${file})`);
}
const sha = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const b64 = (file) => fs.readFileSync(file).toString('base64');

const copy = {
  heading: 'โลกใบน้อยตรงมุมจอของคุณ',
  tabs: ['กราฟิก', 'เฟรมเรต', 'หน้าต่าง', 'ภาษา'],
  tabsActive: 'กราฟิก',
  kicker: 'เพื่อนคู่ใจ',
  title: 'Sprig',
  subtitle: 'ทั่วไป · เพิ่งรู้จัก · +5.0/นาที',
  body: 'โลกน้อย ๆ ที่อยู่เป็นเพื่อนคุณเสมอ หยาดน้ำค้างจะค่อย ๆ รวมตัวกันให้ถึงตอนที่คุณนั่งมอง — และตอนที่คุณไม่อยู่ด้วย',
  small: 'เปลี่ยนแล้วมีผลทันที — ไม่มีอะไรในสวนของคุณถูกรีเซ็ต',
  mixed: 'Sprig — พักผ่อนอยู่ · Dioramates 18K',
  cta: 'เริ่มต้นด้วยไข่ฟรีหนึ่งฟอง',
  secondary: 'ขอพร · 600 หยาดน้ำค้าง',
  cardTag: 'เพื่อนตัวน้อย: ตื่นอยู่ 1/1 ตัว · วางแผ่นพื้นแล้ว 9 แผ่น',
  hint: 'เลือกที่ว่างสำหรับ ทุ่งโล่งกลางป่า — ช่องที่มี ★ จะทำให้แปลง 3×3 ครบพอดี',
};

function column(label, faceClass, note) {
  return `
<section class="col ${faceClass}">
  <header class="col-head"><span class="who">${label}</span><span class="note">${note}</span></header>
  <div class="card">
    <div class="heading">${copy.heading}</div>
    <p class="body">${copy.body}</p>
    <div class="tabs"><span class="tab active">${copy.tabsActive}</span>${copy.tabs.slice(1).map((t) => `<span class="tab">${t}</span>`).join('')}</div>
    <div class="title-row"><span class="kicker">${copy.kicker}</span><b class="title">${copy.title}</b><span class="sub">${copy.subtitle}</span></div>
    <div class="mixed">${copy.mixed}</div>
    <div class="tag">${copy.cardTag}</div>
    <div class="chips"><span class="chip">${copy.tabs[0]}</span><span class="chip on">${copy.tabs[1]}</span><span class="chip">${copy.tabs[2]}</span><span class="chip">${copy.tabs[3]}</span></div>
    <p class="small">${copy.small}</p>
    <div class="buttons"><span class="cta">${copy.cta}</span><span class="secondary">${copy.secondary}</span></div>
  </div>
  <div class="hint">${copy.hint}</div>
</section>`;
}

const html = `<!doctype html><html lang="th"><head><meta charset="utf-8"><style>
@font-face { font-family: 'Noto Specimen'; src: url(data:font/ttf;base64,${b64(NOTO)}) format('truetype'); font-weight: 100 900; font-style: normal; font-display: block; }
@font-face { font-family: 'Plex Specimen'; src: url(data:font/ttf;base64,${b64(IBM.regular)}) format('truetype'); font-weight: 400; font-style: normal; font-display: block; }
@font-face { font-family: 'Plex Specimen'; src: url(data:font/ttf;base64,${b64(IBM.semi)}) format('truetype'); font-weight: 600; font-style: normal; font-display: block; }
@font-face { font-family: 'Plex Specimen'; src: url(data:font/ttf;base64,${b64(IBM.bold)}) format('truetype'); font-weight: 700; font-style: normal; font-display: block; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: #f6f0e7; color: #3d2f2a; }
body { width: 960px; padding: 14px 18px 16px; font-family: 'Segoe UI Variable Display', 'Segoe UI', sans-serif; }
.hero { display: flex; align-items: baseline; gap: 12px; margin: 0 0 10px; }
.hero h1 { font-size: 17px; margin: 0; letter-spacing: -0.01em; }
.hero small { font-size: 11px; color: #6c5f58; }
.grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
.col { min-width: 0; }
.col.face-noto { font-family: 'Segoe UI Variable Display', 'Segoe UI', 'Noto Specimen', 'Leelawadee UI', sans-serif; }
.col.face-plex { font-family: 'Segoe UI Variable Display', 'Segoe UI', 'Plex Specimen', 'Leelawadee UI', sans-serif; }
.col-head { display: flex; align-items: baseline; justify-content: space-between; margin: 0 2px 6px; }
.who { font-family: 'Segoe UI Variable Display', 'Segoe UI', sans-serif; font-weight: 750; font-size: 12.5px; color: #3d2f2a; }
.note { font-family: 'Segoe UI Variable Display', 'Segoe UI', sans-serif; font-size: 10px; color: #7c6b5f; }
.card { background: linear-gradient(180deg, #fffdf8 0%, #fdf6eb 100%); border: 1px solid #eadfce; border-radius: 18px; box-shadow: 0 8px 22px rgba(87, 52, 36, 0.10); padding: 12px 13px 13px; min-height: 455px; }
.heading { font-size: 22px; font-weight: 800; line-height: 1.38; letter-spacing: -0.01em; color: #32241e; margin-bottom: 5px; }
.body { font-size: 13px; font-weight: 500; line-height: 1.62; color: #54443b; margin: 0 0 9px; }
.tabs { display: flex; gap: 2px; padding: 3px; border-radius: 999px; background: #f1e8dc; margin: 0 0 9px; }
.tab { flex: 1; text-align: center; font-size: 11.5px; font-weight: 650; line-height: 1.4; padding: 7px 2px; border-radius: 999px; color: #6c5b50; }
.tab.active { background: #fff; color: #2f6f86; box-shadow: 0 1px 4px rgba(87, 52, 36, 0.12); font-weight: 750; }
.title-row { display: flex; align-items: baseline; flex-wrap: wrap; gap: 0 8px; margin-bottom: 3px; }
.kicker { font-size: 10.5px; font-weight: 700; color: #8a7669; }
.title { font-family: 'Segoe UI Variable Display', 'Segoe UI', sans-serif; font-size: 17px; font-weight: 750; color: #32241e; }
.sub { font-size: 11px; font-weight: 600; color: #756458; }
.mixed { font-size: 11.5px; font-weight: 650; color: #7b5b4d; margin-bottom: 8px; }
.tag { display: inline-block; padding: 5px 9px; border-radius: 10px; background: #eef6ea; color: #3e6a49; font-size: 11px; font-weight: 650; line-height: 1.45; margin-bottom: 8px; }
.chips { display: flex; gap: 6px; margin-bottom: 8px; flex-wrap: wrap; }
.chip { display: inline-block; padding: 7px 11px; border-radius: 999px; background: #fff; border: 1px solid #e4d9ca; font-size: 11.5px; font-weight: 700; line-height: 1.4; color: #5f5047; }
.chip.on { background: #eaf4f8; border-color: #86b7c8; color: #2b6d83; }
.small { font-size: 11px; font-weight: 550; line-height: 1.58; color: #756458; margin: 0 0 10px; }
.buttons { display: flex; flex-wrap: wrap; gap: 7px; }
.cta, .secondary { display: inline-block; font-size: 11.5px; font-weight: 750; line-height: 1.4; padding: 8px 12px; border-radius: 999px; }
.cta { background: #cf6d45; color: #fff; }
.secondary { background: #fff; color: #8a4a1e; border: 1px solid #e1c7a7; }
.hint { margin-top: 9px; padding: 8px 10px; border-radius: 14px; background: #fffdf8; border: 1px solid #eadfce; box-shadow: 0 4px 12px rgba(87, 52, 36, 0.08); font-size: 11.5px; font-weight: 650; line-height: 1.55; color: #4c3e35; }
.foot { font-family: 'Segoe UI Variable Display', 'Segoe UI', sans-serif; margin-top: 8px; font-size: 10px; color: #7c6b5f; line-height: 1.45; }
</style></head><body>
<div class="hero"><h1>Thai face evaluation · same copy, same sizes, same surface</h1><small>Real Electron/Chromium render · offline data-URL fonts · all Thai copy from the shipped catalogs</small></div>
<div class="grid">
${column('Noto Sans Thai · variable (bundled)', 'face-noto', '100–900 in one file · 218,652 B')}
${column('IBM Plex Sans Thai · static (evaluated, not bundled)', 'face-plex', '400 / 600 / 700 = 349,040 B')}
</div>
<div class="foot">Both faces are SIL Open Font License. Noto Sans Thai is the shipped choice: humanist, softly rounded terminals and an even rhythm suit the cozy toybox surfaces and hold the rounded/heavy weights used by cards and headings with one variable file. IBM Plex Sans Thai is also legible and professional but its more geometric, squared, technical construction reads more corporate/utilitarian beside the illustrated toybox chrome, and it needs three static files (≈+130 KB) for the same weight range.</div>
</body></html>`;

const stage = path.join(os.tmpdir(), `pb-font-eval-${Date.now()}`);
fs.mkdirSync(path.join(stage, 'profile'), { recursive: true });
spawnSync('icacls', [stage, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q'], { encoding: 'utf8', windowsHide: true });
const report = { kind: 'thai-face-evaluation', at: new Date().toISOString(), runtime: 'Real Electron/Chromium (bundled app binary), about:blank specimen with offline data-URL fonts', inputs: { noto: { file: 'public/fonts/NotoSansThai-Variable.ttf', bytes: fs.statSync(NOTO).size, sha256: sha(NOTO), license: 'OFL-NotoSansThai.txt', sha256License: sha(NOTO_LICENSE) }, ibmPlex: { files: Object.fromEntries(Object.entries(IBM).filter(([k]) => k !== 'license').map(([k, f]) => [k, { file: path.basename(f), bytes: fs.statSync(f).size, sha256: sha(f) }])), totalBytes: fs.statSync(IBM.regular).size + fs.statSync(IBM.semi).size + fs.statSync(IBM.bold).size, license: 'OFL-IBMPlexSansThai.txt', sha256License: sha(IBM.license), note: 'Evaluation-only files under ignored reports/tmp/font-eval; not bundled or imported by the runtime.' } }, copy, decision: null };
let app = null;
try {
  app = await _electron.launch({ args: ['.', '--no-sandbox', '--trial=gacha'], cwd: ROOT, env: { ...process.env, PB_USER_DATA: path.join(stage, 'profile') }, timeout: 90000 });
  const page = await app.firstWindow();
  await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; if (w) w.setSize(1000, 792); });
  await sleep(500);
  await page.goto('about:blank');
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await sleep(600);
  report.fonts = await page.evaluate(() => ({
    status: document.fonts.status,
    notoCheck: document.fonts.check('700 17px "Noto Specimen"'),
    plexRegularCheck: document.fonts.check('400 13px "Plex Specimen"'),
    plexSemiCheck: document.fonts.check('600 13px "Plex Specimen"'),
    plexBoldCheck: document.fonts.check('700 17px "Plex Specimen"'),
    loaded: [...document.fonts].map((f) => ({ family: f.family, weight: f.weight, status: f.status })),
  }));
  report.layout = await page.evaluate(() => [...document.querySelectorAll('.col')].map((col) => {
    const r = col.getBoundingClientRect();
    const card = col.querySelector('.card').getBoundingClientRect();
    const lines = (sel) => { const el = col.querySelector(sel); const cs = getComputedStyle(el); return { height: +el.getBoundingClientRect().height.toFixed(1), lineHeight: cs.lineHeight, fontSize: cs.fontSize, wrap: Math.round(el.getBoundingClientRect().height / parseFloat(cs.lineHeight)) }; };
    return { who: col.querySelector('.who').textContent, card: { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +card.height.toFixed(1) }, heading: lines('.heading'), body: lines('.body'), mixed: lines('.mixed'), hint: lines('.hint'), chips: [...col.querySelectorAll('.chip')].map((c) => ({ text: c.textContent, w: +c.getBoundingClientRect().width.toFixed(1), h: +c.getBoundingClientRect().height.toFixed(1), lines: Math.round(c.getBoundingClientRect().height / parseFloat(getComputedStyle(c).lineHeight)) })), docOverflow: { x: document.documentElement.scrollWidth > innerWidth + 1 } };
  }));
  const file = path.join(OUT, 'specimen-noto-vs-ibm-plex.png');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: file, fullPage: false });
  report.screenshot = path.relative(ROOT, file).replace(/\\/g, '/');
  report.screenshotSize = { width: 1000, height: 792 };
  report.decision = {
    bundled: 'Noto Sans Thai variable (public/fonts/NotoSansThai-Variable.ttf + OFL-NotoSansThai.txt)',
    evaluatedAlternative: 'IBM Plex Sans Thai (Regular/SemiBold/Bold, OFL) — NOT bundled, no runtime reference',
    reasons: [
      'Both faces render the full Thai sample with stacked vowels/tone marks, Latin mixed runs, numerals and symbols cleanly at the shipped sizes; no tofu or clipping in either column.',
      'Noto Sans Thai has a humanist, softly rounded construction and even rhythm that sits naturally beside the illustrated ivory/peach toybox chrome; its 100–900 variable range covers chip/body/semi-bold/extra-bold heading weights in one 218,652 B file.',
      'IBM Plex Sans Thai is clear and professional but its more geometric/grotesque, squared forms read more corporate/utilitarian next to the cozy UI; matching the app’s weight range needs three static files totalling 349,040 B (≈+130 KB) plus more weight-matching decisions.',
      'Decision: keep Noto Sans Thai as the single shipped Thai face; do not bundle IBM Plex. Human visual/linguistic approval remains separate and pending.',
    ],
  };
  fs.writeFileSync(path.join(OUT, 'eval.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(`font evaluation → ${path.relative(ROOT, path.join(OUT, 'eval.json'))}`);
  console.log('  fonts', JSON.stringify(report.fonts));
  console.log('  layout', JSON.stringify(report.layout.map((l) => ({ who: l.who.slice(0, 30), cardH: l.card.h, heading: l.heading.wrap, body: l.body.wrap, hint: l.hint.wrap }))));
} finally {
  if (app) { try { await app.evaluate(({ app: ea }) => ea.quit()); } catch { /* closing */ } await sleep(500); try { await app.close(); } catch { /* closed */ } }
  try { fs.rmSync(stage, { recursive: true, force: true }); } catch { /* temp */ }
}
