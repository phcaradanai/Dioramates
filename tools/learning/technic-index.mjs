#!/usr/bin/env node
/**
 * Incremental video-learning index + evidence extractor for local technique reels.
 *
 * Scans a source directory of short game-development videos WITHOUT modifying the sources.
 * For every video it records SHA-256, size, timestamps, ffmpeg-probed duration/streams, a
 * deterministic technique category + priority, and its relationship to the previous index
 * (new / unchanged / modified, duplicates by content hash). For new or changed videos it
 * extracts timestamped keyframes, detects scene cuts, writes a labelled contact sheet, and
 * preserves the audio track locally for later (authorised) transcription. Embedded subtitle
 * streams are extracted when present.
 *
 * Usage (from the repo root):
 *   node tools/learning/technic-index.mjs --source "C:\path\to\videos" --work "D:\local\evidence" \
 *     --out reports/learning/technic/video-index.json [--frames 12] [--force] [--no-extract]
 *
 * Dependencies: Node 22+, git-bundled ffmpeg path passed with --ffmpeg or env FFMPEG_EXE, and
 * the repo's own `sharp` dependency. No network access, no installs, no media is moved.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const arg = (name, fallback = undefined) => {
  const hit = process.argv.find((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  if (!hit) return fallback;
  if (hit.includes('=')) return hit.slice(hit.indexOf('=') + 1);
  return process.argv[process.argv.indexOf(hit) + 1] ?? fallback;
};
const flag = (name) => process.argv.includes(`--${name}`);

const SOURCE = path.resolve(arg('source', 'C:\\Users\\phcar\\game-learning\\technic'));
const WORK = path.resolve(arg('work', 'C:\\Users\\phcar\\Dioramates-recovery\\20261215-1600-video-learning'));
const OUT = path.resolve(ROOT, arg('out', 'reports/learning/technic/video-index.json'));
const SHEETS = arg('sheets-dir') ? path.resolve(ROOT, arg('sheets-dir')) : null;
const FFMPEG = arg('ffmpeg', process.env.FFMPEG_EXE || 'C:\\Program Files\\AI ExpertMeet\\resources\\bindings\\FFmpeg\\ffmpeg.exe');
const TARGET_FRAMES = Math.max(4, Math.min(24, Number(arg('frames', '12'))));
const FORCE = flag('force');
const NO_EXTRACT = flag('no-extract');
const VIDEO_EXT = new Set(['.mp4', '.mov', '.mkv', '.webm', '.m4v']);

if (!fs.existsSync(SOURCE)) { console.error(`source directory not found: ${SOURCE}`); process.exit(1); }
if (!fs.existsSync(FFMPEG)) { console.error(`ffmpeg not found: ${FFMPEG} (pass --ffmpeg or FFMPEG_EXE)`); process.exit(1); }

const sha256File = (file) => new Promise((resolve, reject) => {
  const h = crypto.createHash('sha256');
  const s = fs.createReadStream(file);
  s.on('data', (d) => h.update(d));
  s.on('end', () => resolve(h.digest('hex')));
  s.on('error', reject);
});

function ffmpegRun(args, options = {}) {
  return spawnSync(FFMPEG, ['-hide_banner', '-nostdin', ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, windowsHide: true, ...options });
}

function probe(file) {
  const r = ffmpegRun(['-i', file]);
  const txt = (r.stderr || '') + (r.stdout || '');
  const dur = txt.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
  const durationSec = dur ? Number(dur[1]) * 3600 + Number(dur[2]) * 60 + Number(dur[3]) : null;
  const streams = [];
  for (const line of txt.split(/\r?\n/)) {
    const m = line.match(/Stream #\d+:(\d+)(?:\[[^\]]+\])?(?:\([^)]*\))?:\s*(Video|Audio|Subtitle|Data):\s*(.*)$/);
    if (!m) continue;
    const kind = m[2];
    const info = m[3];
    const rec = { index: Number(m[1]), kind, raw: info.split(' (')[0].trim() };
    if (kind === 'Video') {
      const dim = info.match(/(\d{2,5})x(\d{2,5})/);
      const fps = info.match(/([\d.]+)\s+fps/);
      if (dim) { rec.width = Number(dim[1]); rec.height = Number(dim[2]); }
      if (fps) rec.fps = Number(fps[1]);
      const codec = info.match(/^([a-zA-Z0-9_]+)/);
      if (codec) rec.codec = codec[1];
    }
    if (kind === 'Audio') {
      const codec = info.match(/^([a-zA-Z0-9_]+)/);
      if (codec) rec.codec = codec[1];
      if (/mono/i.test(info)) rec.channels = 1; else if (/stereo/i.test(info)) rec.channels = 2;
      if (/\d+ Hz/.test(info)) rec.sampleRate = Number(info.match(/(\d+) Hz/)[1]);
    }
    if (kind === 'Subtitle') rec.codec = (info.match(/^([a-zA-Z0-9_]+)/) || [])[1] || 'unknown';
    streams.push(rec);
  }
  const v = streams.find((s) => s.kind === 'Video') || {};
  return { durationSec, width: v.width ?? null, height: v.height ?? null, fps: v.fps ?? null, codec: v.codec ?? null, audioStreams: streams.filter((s) => s.kind === 'Audio').length, subtitleStreams: streams.filter((s) => s.kind === 'Subtitle').length, streams };
}

/** Deterministic category + priority from the filename/title (never claims content analysis). */
function classify(filename) {
  const t = filename.toLowerCase();
  const hay = (re) => re.test(t);
  let priority = 'P3';
  let track = 'combat-game-feel-archive';
  let categories = [];
  if (hay(/sun rays/)) { priority = 'P1'; track = 'sun-ray-rendering'; categories = ['lighting', 'godrays', 'shader']; }
  else if (hay(/sprite has no height|invisible body/)) { priority = 'P0'; track = 'sprite-shadow-proxy'; categories = ['shadow', 'proxy', '2.5d', 'sprite']; }
  else if (hay(/underwater caustics/)) { priority = 'P1'; track = 'underwater-caustics'; categories = ['water', 'caustics', 'shader']; }
  else if (hay(/fluffy trees|procedural.*tree/)) { priority = 'P1'; track = 'procedural-foliage'; categories = ['vegetation', 'trees', 'procedural']; }
  else if (hay(/grass knows|many blades it skips/)) { priority = 'P0'; track = 'grass-optimization'; categories = ['grass', 'instancing', 'culling', 'optimization']; }
  else if (hay(/texture splash/)) { priority = 'P1'; track = 'texture-painting'; categories = ['texture', 'art', 'painting']; }
  else if (hay(/palettes color/)) { priority = 'P1'; track = 'color-palettes'; categories = ['color', 'palette', 'art-direction']; }
  else if (hay(/favourite compositions/)) { priority = 'P1'; track = 'composition-study'; categories = ['composition', 'framing']; }
  else if (hay(/power of light|only used 2 lights/)) { priority = 'P1'; track = 'lighting-lookdev'; categories = ['lighting', 'lookdev', 'color']; }
  else if (hay(/camera lock on/)) { priority = 'P4'; track = 'camera-lockon-archive'; categories = ['combat', 'camera', 'lock-on']; }
  else if (hay(/rare pull|legendary item|card just flips/)) { priority = 'P3'; track = 'gacha-reveal-feedback'; categories = ['gacha', 'reveal', 'anticipation', 'ui-game-feel']; }
  else if (hay(/buy button/)) { priority = 'P3'; track = 'ui-persuasion-archive'; categories = ['ui', 'store', 'persuasion']; }
  else if (hay(/thunder fx/)) { priority = 'P2'; track = 'weather-lightning-vfx'; categories = ['weather', 'lightning', 'vfx']; }
  else if (hay(/beam effects|painterly vfx|scintilla fx|meteor cell fx|firework real|after effects breakdown/)) { priority = 'P2'; track = 'vfx-breakdowns'; categories = ['vfx', 'layering', 'animation']; }
  else if (hay(/quiet tea ritual|round window/)) { priority = 'P2'; track = 'cinematic-framing'; categories = ['cinematography', 'framing', 'ui-framing']; }
  else if (hay(/make easy texture ground|texture ground/)) { priority = 'P0'; track = 'ground-materials'; categories = ['ground-texture', 'materials']; }
  else if (hay(/shrine procedural|niwa/)) { priority = 'P0'; track = 'procedural-architecture'; categories = ['procedural-model', 'architecture', 'vegetation']; }
  else if (hay(/moving water lake|water in my game mirrors|water reflections/)) { priority = 'P0'; track = 'water-simulation-reflection'; categories = ['water', 'reflection', 'animation']; }
  else if (hay(/6 waters, 1 shader|six waters|one shader/)) { priority = 'P0'; track = 'shared-water-shader'; categories = ['water', 'shader', 'parameterization']; }
  else if (hay(/waterfall vfx|waterfall/)) { priority = 'P0'; track = 'layered-waterfall-vfx'; categories = ['vfx', 'water', 'layering']; }
  else if (hay(/instanced rendering/)) { priority = 'P0'; track = 'gpu-instancing'; categories = ['instancing', 'performance', 'repetition']; }
  else if (hay(/winter in my game|same map and the same objects/)) { priority = 'P0'; track = 'seasonal-shared-map'; categories = ['weather', 'seasons', 'shared-materials']; }
  else if (hay(/2d game get dept|2d to 3d|layer face|parallax|2d.*3d/)) { priority = 'P2'; track = '2d-to-3d-depth'; categories = ['depth', 'layering', 'hybrid-2.5d']; }
  else if (hay(/hatching egg/)) { priority = 'P1'; track = 'collection-feedback'; categories = ['egg', 'hatching', 'collection-progression', 'feedback']; }
  else if (hay(/weather effects|rain is just grey/)) { priority = 'P1'; track = 'weather-feedback'; categories = ['weather', 'rain', 'particles', 'feedback']; }
  else if (hay(/dialogue feel alive|shopkeeper/)) { priority = 'P1'; track = 'dialogue-presentation'; categories = ['dialogue', 'ui', 'timing']; }
  else if (hay(/spin wheel/)) { priority = 'P1'; track = 'reward-anticipation'; categories = ['reward', 'anticipation', 'collection-progression']; }
  else if (hay(/level up|level ups/)) { priority = 'P1'; track = 'progression-feedback'; categories = ['progression', 'feedback', 'anticipation']; }
  else if (hay(/in-app purchases|feel worth it/)) { priority = 'P1'; track = 'store-feedback'; categories = ['reward', 'presentation', 'ethics']; }
  else if (hay(/mining feel|feel satisfying.*mining|satisfying.*mining/)) { priority = 'P1'; track = 'interaction-feedback'; categories = ['interaction', 'feedback', 'weight']; }
  else if (hay(/fireball|satisfying.*fireball/)) { priority = 'P3'; track = 'combat-vfx-archive'; categories = ['vfx', 'projectile']; }
  else if (hay(/sword slash|boomerangs|gatling|suiton|headshots|shield break|arcane shield|area attack|enemy spawns|damage numbers|dash|feel fast|getting hit|health bar|boss|six enemies|arrow pokes/)) { priority = 'P3'; track = 'combat-game-feel-archive'; categories = ['combat', 'game-feel', 'feedback']; }
  else if (hay(/ai game is boring|github repos|comment prompt|comment move|photo into a retro|pixel survival|what players see|earth elementalist|ai disclosure/)) { priority = 'P3'; track = 'workflow-marketing-archive'; categories = ['workflow', 'presentation']; }
  else { priority = 'P3'; track = 'unclassified'; categories = ['unclassified']; }
  return { priority, track, categories };
}

const slug = (s) => s.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70) || 'video';

async function extractAudioAndSubs(file, info, dir, id) {
  const out = { audio: null, subtitle: null };
  if (info.audioStreams > 0) {
    const audioPath = path.join(dir, `${id}.audio.m4a`);
    if (!fs.existsSync(audioPath)) {
      const r = ffmpegRun(['-loglevel', 'error', '-y', '-i', file, '-vn', '-c:a', 'aac', '-b:a', '64k', audioPath]);
      if (r.status === 0 && fs.existsSync(audioPath)) out.audio = audioPath;
    } else out.audio = audioPath;
  }
  if (info.subtitleStreams > 0) {
    const subPath = path.join(dir, `${id}.srt`);
    if (!fs.existsSync(subPath)) {
      const r = ffmpegRun(['-loglevel', 'error', '-y', '-i', file, '-map', '0:s:0', '-f', 'srt', subPath]);
      if (r.status === 0 && fs.existsSync(subPath)) out.subtitle = subPath;
    } else out.subtitle = subPath;
  }
  return out;
}

function sceneCuts(file, durationSec) {
  const r = ffmpegRun(['-i', file, '-an', '-sn', '-vf', "select='gt(scene,0.35)',showinfo", '-f', 'null', '-']);
  const txt = (r.stderr || '') + '';
  const cuts = [];
  for (const m of txt.matchAll(/pts_time:([\d.]+)/g)) {
    const t = Number(m[1]);
    if (Number.isFinite(t) && t > 0.15 && t < durationSec - 0.1 && !cuts.some((x) => Math.abs(x - t) < 0.45)) cuts.push(Math.round(t * 100) / 100);
  }
  return cuts.slice(0, 12);
}

async function renderSheet(id, filename, frames, sheetPath) {
  const CW = 360, CH = 480, LABEL = 30, GAP = 4, COLS = 4;
  const rows = Math.ceil(frames.length / COLS);
  const W = COLS * CW + (COLS + 1) * GAP;
  const H = 54 + rows * (CH + LABEL + GAP) + GAP;
  const composites = [];
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const header = Buffer.from(`<svg width="${W}" height="54" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#181a20"/><text x="14" y="23" fill="#fff3f7" font-family="Segoe UI, Arial, sans-serif" font-size="18" font-weight="700">${esc(id)} · ${esc(filename.slice(0, 72))}</text><text x="14" y="44" fill="#b9c0cf" font-family="Segoe UI, Arial, sans-serif" font-size="12">${esc(filename.slice(72, 170))}</text></svg>`);
  composites.push({ input: header, left: 0, top: 0 });
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    const col = i % COLS, row = Math.floor(i / COLS);
    const x = GAP + col * (CW + GAP), y = 54 + row * (CH + LABEL + GAP);
    const label = Buffer.from(`<svg width="${CW}" height="${LABEL}" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#262a34"/><text x="8" y="20" fill="#ffd9e6" font-family="Segoe UI, Arial, sans-serif" font-size="15" font-weight="700">${f.timestamp.toFixed(1)} s</text><text x="${CW - 8}" y="20" text-anchor="end" fill="#9aa3b2" font-family="Segoe UI, Arial, sans-serif" font-size="11">${f.kind === 'cut' ? 'scene change' : 'uniform sample'}</text></svg>`);
    composites.push({ input: label, left: x, top: y });
    const img = await sharp(f.path).resize({ width: CW, height: CH, fit: 'contain', background: { r: 12, g: 13, b: 17, alpha: 1 } }).jpeg({ quality: 82 }).toBuffer();
    composites.push({ input: img, left: x, top: y + LABEL });
  }
  await sharp({ create: { width: W, height: H, channels: 3, background: { r: 10, g: 11, b: 15 } } })
    .composite(composites).jpeg({ quality: 82, mozjpeg: true }).toFile(sheetPath);
}

async function main() {
  fs.mkdirSync(WORK, { recursive: true });
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  let previous = { items: [] };
  if (fs.existsSync(OUT)) {
    try { previous = JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch { previous = { items: [] }; }
  }
  const prevByPath = new Map((previous.items || []).map((i) => [i.relativePath, i]));
  // Stable IDs: an existing relative path keeps its previously assigned Vxx id even when new
  // files sort ahead of it. New paths receive the next unused numeric id. Never renumber.
  const prevIdByPath = new Map((previous.items || []).map((i) => [i.relativePath, i.id]));
  let nextIdNumber = (previous.items || []).reduce((m, i) => Math.max(m, Number(String(i.id || '').replace(/^V/, '')) || 0), 0) + 1;
  const files = [];
  const walk = (dir) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (VIDEO_EXT.has(path.extname(ent.name).toLowerCase())) files.push(full);
    }
  };
  walk(SOURCE);
  console.log(`found ${files.length} videos under ${SOURCE}`);
  const items = [];
  const seen = new Map();
  let extracted = 0, skipped = 0;
  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const st = fs.statSync(file);
    const relativePath = path.relative(SOURCE, file).replace(/\\/g, '/');
    const base = path.basename(file);
    const sha = await sha256File(file);
    const id = prevIdByPath.get(relativePath) || `V${String(nextIdNumber++).padStart(2, '0')}`;
    const prev = prevByPath.get(relativePath);
    const sameContent = prev && prev.sha256 === sha && prev.bytes === st.size;
    const contentStatus = !prev ? 'new' : sameContent ? 'unchanged' : 'modified';
    const duplicateOf = seen.get(sha) || null;
    if (!duplicateOf) seen.set(sha, id);
    const info = probe(file);
    const cls = classify(base);
    const dir = path.join(WORK, id);
    const framesDir = path.join(dir, 'frames');
    fs.mkdirSync(framesDir, { recursive: true });
    const sheetPath = path.join(dir, 'contact-sheet.jpg');
    const audioPath = path.join(dir, `${id}.audio.m4a`);
    let analysis = prev?.analysis || {};
    let needExtract = FORCE || !sameContent || !fs.existsSync(sheetPath) || !fs.existsSync(path.join(dir, 'frames.json'));
    if (duplicateOf && prev?.analysis && sameContent) needExtract = false;
    if (NO_EXTRACT) needExtract = false;
    if (needExtract && info.durationSec && info.durationSec > 0.5) {
      const cuts = sceneCuts(file, info.durationSec);
      const uniform = Array.from({ length: TARGET_FRAMES }, (_, k) => Math.max(0.1, Math.round(((k + 0.5) / TARGET_FRAMES * info.durationSec) * 100) / 100));
      const ts = [...new Set([...uniform, ...cuts])].sort((a, b) => a - b);
      // Extract source frames (720px wide) locally; labelled sheet uses the same frames.
      const frames = [];
      for (let k = 0; k < ts.length; k++) {
        const t = ts[k];
        const framePath = path.join(framesDir, `frame_${String(k).padStart(2, '0')}_${t.toFixed(2).replace('.', '_')}.jpg`);
        if (!fs.existsSync(framePath)) {
          ffmpegRun(['-loglevel', 'error', '-y', '-ss', String(t), '-i', file, '-frames:v', '1', '-vf', 'scale=720:-2:flags=lanczos', '-q:v', '3', framePath]);
        }
        if (fs.existsSync(framePath) && fs.statSync(framePath).size > 500) frames.push({ timestamp: t, kind: cuts.includes(t) ? 'cut' : 'uniform', path: framePath });
      }
      if (frames.length) await renderSheet(id, base, frames, sheetPath);
      const audio = await extractAudioAndSubs(file, info, dir, id);
      fs.writeFileSync(path.join(dir, 'frames.json'), JSON.stringify({ id, filename: base, durationSec: info.durationSec, sceneCuts: cuts, frames: frames.map((f) => ({ timestamp: f.timestamp, kind: f.kind, file: path.relative(dir, f.path).replace(/\\/g, '/') })) }, null, 2));
      analysis = { contactSheet: sheetPath, frames: frames.map((f) => ({ timestamp: f.timestamp, kind: f.kind })), sceneCuts: cuts, frameCount: frames.length, audioExtracted: !!audio.audio, audioChannels: audio.audio ? 1 : 0, embeddedSubtitleExtracted: !!audio.subtitle };
      extracted++;
    } else if (sameContent && fs.existsSync(sheetPath)) {
      skipped++;
    }
    items.push({
      id, filename: base, relativePath, sha256: sha, bytes: st.size, mtime: new Date(st.mtimeMs).toISOString(),
      durationSeconds: info.durationSec, width: info.width, height: info.height, fps: info.fps, codec: info.codec,
      audioStreams: info.audioStreams, subtitleStreams: info.subtitleStreams,
      ...cls,
      existingLearningStatus: prev?.learning?.status ?? prev?.existingLearningStatus ?? 'new-not-studied',
      learning: prev?.learning ?? { status: 'new-not-studied' },
      contentStatus, duplicateOf,
      previousSha256: prev && !sameContent ? prev.sha256 : undefined,
      analysis,
    });
    console.log(`${id} ${contentStatus.padEnd(9)} ${(info.durationSec ?? 0).toFixed(1).padStart(6)}s ${cls.priority} ${relativePath.slice(0, 78)}`);
  }
  const index = {
    meta: {
      id: 'game-learning/technic', title: 'Continuous technique-learning video index', version: 1,
      sourceLabel: 'C:\\Users\\phcar\\game-learning\\technic', sourceDirectory: SOURCE, generatedAt: new Date().toISOString(),
      generator: 'tools/learning/technic-index.mjs', totalVideos: items.length, totalBytes: items.reduce((a, b) => a + b.bytes, 0),
      workDirectory: WORK, extractionTool: 'ffmpeg (local, read-only on sources) + sharp contact sheets',
      recognitionNote: 'Automatic fields are metadata and filename-based routing only; content learning status is assigned after a human/agent inspects the timestamped frames.',
      previousTotal: (previous.items || []).length,
      idPolicy: 'stable: existing relativePath keeps its previous Vxx id; new paths get the next unused numeric id',
      previousRuns: [...(previous.meta?.previousRuns || []), ...(previous.meta?.learningRun ? [previous.meta.learningRun] : [])],
    },
    changes: {
      new: items.filter((i) => i.contentStatus === 'new').length,
      modified: items.filter((i) => i.contentStatus === 'modified').length,
      unchanged: items.filter((i) => i.contentStatus === 'unchanged').length,
      duplicates: items.filter((i) => i.duplicateOf).length,
      extracted, skipped,
    },
    items,
  };
  fs.writeFileSync(OUT, JSON.stringify(index, null, 2) + '\n');
  if (SHEETS) {
    fs.mkdirSync(SHEETS, { recursive: true });
    let copied = 0;
    for (const it of items) if (it.analysis?.contactSheet && fs.existsSync(it.analysis.contactSheet)) { fs.copyFileSync(it.analysis.contactSheet, path.join(SHEETS, `${it.id}.jpg`)); copied++; }
    console.log(`copied ${copied} contact sheets to ${SHEETS}`);
  }
  console.log(`index: ${OUT} (${items.length} videos; new ${index.changes.new}, modified ${index.changes.modified}, unchanged ${index.changes.unchanged}, duplicates ${index.changes.duplicates}; extracted ${extracted}, reused ${skipped})`);
  console.log(`evidence: ${WORK}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
